import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { AskAI } from './ai';
import { describePlan, PlannedExercise, Profile, profileParts, Plan } from './interview';
import { isPartOfSolution, evaluate, Evaluation, GUIDE_FILE, readLanguage, NOT_TESTS } from './evaluator';
import { toFiles, writeFiles, Files, FileList, formatFiles } from './files';
import { report } from './report';
import { compose, object, text, texts } from './messages';
import { prompt } from './prompts';

export interface GeneratedExercise {
  statement: string;
  criteria: string[];
  /** What the student receives */
  starter: Files;
  tests: Files;
  solution: Files;
  wrongSolutions: { error: string; files: Files }[];
}

/** How the student did in an earlier exercise */
export interface EarlierExercise {
  title: string;
  completed: boolean;
  reviews: number;
  problems: string[];
}

export interface Assignment {
  profile: Profile;
  plan: Plan;
  /** Position in the plan, from 0 */
  position: number;
  exercise: PlannedExercise;
  earlierExercises: EarlierExercise[];
  languageFolder: string;
}

const TIMEOUT_MS = 300_000;
const MAX_CORRECTIONS = 2;
const MAX_DRAFTS = 2;
const WRONG_SOLUTIONS = 3;

export const files = { type: 'array', items: object({ path: text, content: text }) };
const EXERCISE_SCHEMA = object({
  statement: text,
  criteria: texts,
  starter_files: files,
  hidden_test_files: files,
  reference_solution: files,
  wrong_solutions: { type: 'array', items: object({ mistake: text, files }) },
});
const GAPS_SCHEMA = object({
  unstated: { type: 'array', items: object({ check_name: text, problem: text }) },
});

/** What the AI receives to create any exercise. */
export async function prepareAssignment({ languageFolder, plan, exercise, position, earlierExercises, profile }: Assignment) {
  const { name } = await readLanguage(languageFolder);
  const languageFiles = await readFolder(languageFolder);
  const guide = await fs.readFile(path.join(languageFolder, GUIDE_FILE), 'utf8');
  const base: Record<string, string> = {
    ...profileParts(profile),
    learning_plan: describePlan(plan),
    exercise_to_write: `Number ${position + 1}: ${exercise.title}\nMinutes: ${exercise.minutes}\nGoals:\n${exercise.goals.map((o) => `- ${o}`).join('\n')}`,
    earlier_exercises: earlierExercises.map((a) =>
      `${a.title}: ${a.completed ? 'completed' : 'not completed yet'}, ${a.reviews} reviews${a.problems.length > 0 ? `. Problems found: ${a.problems.join(' / ')}` : ''}`,
    ).join('\n') || '(none yet)',
    language_guide: guide,
    language_harness: formatFiles(languageFiles),
  };
  return { name, base, languageFiles };
}

/** Creates an exercise and does not return it until it passes all the checks. */
export async function createExercise(
  ask: AskAI, assignment: Assignment, signal?: AbortSignal, notify: (message: string) => void = () => {},
): Promise<GeneratedExercise> {
  const { languageFolder, exercise } = assignment;
  const { name, base, languageFiles } = await prepareAssignment(assignment);

  let problems: string[] = [];
  for (let draftNumber = 0; draftNumber < MAX_DRAFTS; draftNumber++) {
    let previous: string | undefined;
    for (let attempt = 0; attempt <= MAX_CORRECTIONS; attempt++) {
      const r = await ask({
        system: prompt('create-exercise/create', { language: name, wrong_solutions: WRONG_SOLUTIONS }), schema: EXERCISE_SCHEMA, timeout: TIMEOUT_MS, signal,
        message: compose({
          ...base, ...(previous ? { previous_draft: previous, problems_to_fix: problems.map((p) => `- ${p}`).join('\n') } : {}),
        }),
      }) as {
        statement: string; criteria: string[]; starter_files: FileList; hidden_test_files: FileList; reference_solution: FileList;
        wrong_solutions: { mistake: string; files: FileList }[];
      };
      const starter = toFiles(r.starter_files);
      const generated: GeneratedExercise = {
        statement: r.statement, criteria: r.criteria, starter, tests: toFiles(r.hidden_test_files),
        // What a solution does not repeat stays as in the starter code
        solution: { ...starter, ...toFiles(r.reference_solution) },
        wrongSolutions: r.wrong_solutions.map((w) => ({ error: w.mistake, files: { ...starter, ...toFiles(w.files) } })),
      };
      problems = await checkExercise(ask, generated, languageFolder, name, Object.keys(languageFiles), signal);
      if (problems.length === 0) { return generated; }
      notify(`"${exercise.title}", draft ${draftNumber + 1}, attempt ${attempt + 1}:\n${problems.join('\n')}`);
      previous = JSON.stringify(r);
    }
  }
  throw new Error(`Could not create a reliable exercise for "${exercise.title}". Try again.`);
}

/** Returns what is wrong with an exercise, in English, for the AI to correct it. Empty if it can be shown. */
export async function checkExercise(
  ask: AskAI, g: GeneratedExercise, languageFolder: string, language: string,
  reserved: string[], signal?: AbortSignal,
): Promise<string[]> {
  const shape = checkShape(g, reserved);
  if (shape.length > 0) { return shape; }

  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'learn-se-new-'));
  try {
    const testsFolder = path.join(root, 'tests');
    await writeFiles(testsFolder, g.tests);
    let n = 0;
    const tryOut = async (code: Files): Promise<Evaluation> => {
      const folder = path.join(root, `solution-${n++}`);
      await writeFiles(folder, code);
      return evaluate({ folder, languageFolder, testsFolder, signal });
    };

    // The correct one runs twice, to catch tests that pass only sometimes
    const [good, repeated, starter] = await Promise.all([tryOut(g.solution), tryOut(g.solution), tryOut(g.starter)]);
    const problems: string[] = [];
    const passes = (e: Evaluation) => e.kind === 'ran' && e.allPass;
    if (!passes(good) || !passes(repeated)) {
      problems.push(`The reference solution does not pass the tests:\n${report('', passes(good) ? repeated : good).trim()}`);
    }
    if (starter.kind !== 'ran') {
      problems.push(`The starter files do not compile or start:\n${report('', starter).trim()}`);
    } else if (starter.allPass) {
      problems.push('The starter files already pass all the tests.');
    }
    if (problems.length > 0) { return problems; }

    const wrongSolutions = await Promise.all(g.wrongSolutions.map(async ({ error, files: f }) => ({ error, e: await tryOut(f) })));
    for (const { error, e } of wrongSolutions) {
      if (e.kind === 'does-not-compile') {
        problems.push(`This wrong solution must compile, but it does not (${error}):\n${report('', e).trim()}`);
      } else if (passes(e)) {
        problems.push(`The tests do not catch this wrong solution: ${error}`);
      }
    }
    if (problems.length > 0) { return problems; }

    return await findGaps(ask, language, g.statement, g.starter, g.tests, signal);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

/** What the tests demand and the statement does not say. */
export async function findGaps(
  ask: AskAI, language: string, statement: string, starter: Files, tests: Files, signal?: AbortSignal,
): Promise<string[]> {
  const r = await ask({
    system: prompt('create-exercise/find-gaps', { language }), schema: GAPS_SCHEMA, signal,
    message: compose({ statement, starter_files: formatFiles(starter), hidden_tests: formatFiles(tests) }),
  }) as { unstated: { check_name: string; problem: string }[] };
  return r.unstated.map((u) => `The check "${u.check_name}" needs something that the statement does not say: ${u.problem}`);
}

/** The paths that cannot be used, among those that the AI proposes: none may leave its folder. */
export const forbiddenPaths = (filePaths: string[], reserved: string[]) => [...new Set(filePaths)]
  .filter((filePath) => !PATH_PATTERN.test(filePath) || !filePath.split('/').every(isPartOfSolution) || /\.md$/i.test(filePath) || reserved.includes(filePath))
  .map((filePath) => `The file path "${filePath}" is not allowed.`);

const PATH_PATTERN = /^[A-Za-z0-9_][\w-]*(\.[\w-]+)*(\/[A-Za-z0-9_][\w-]*(\.[\w-]+)*)*$/;

/** What can be checked without running anything. */
function checkShape(g: GeneratedExercise, reserved: string[]): string[] {
  const problems = forbiddenPaths(
    [g.starter, g.tests, g.solution, ...g.wrongSolutions.map((e) => e.files)].flatMap((f) => Object.keys(f)), reserved);
  const studentPaths = Object.keys(g.starter);
  if (studentPaths.length === 0) { problems.push('There are no starter files.'); }
  if (Object.keys(g.tests).length === 0) { problems.push('There are no hidden test files.'); }
  if (studentPaths.some((filePath) => filePath in g.tests)) { problems.push('A starter file and a hidden test file have the same path.'); }
  for (const f of [g.solution, ...g.wrongSolutions.map((e) => e.files)]) {
    if (Object.keys(f).length !== studentPaths.length) {
      problems.push('Every solution must use exactly the same file paths as starter_files.');
      break;
    }
  }
  if (g.wrongSolutions.length !== WRONG_SOLUTIONS) { problems.push(`There must be exactly ${WRONG_SOLUTIONS} wrong solutions.`); }
  if (g.criteria.length === 0 || !g.statement.trim()) { problems.push('The statement or the criteria are empty.'); }
  return problems;
}

export async function readFolder(folder: string): Promise<Files> {
  const r: Files = {};
  for (const e of await fs.readdir(folder, { recursive: true, withFileTypes: true })) {
    if (!e.isFile() || NOT_TESTS.has(e.name)) { continue; }
    const fullPath = path.join(e.parentPath, e.name);
    r[path.relative(folder, fullPath).split(path.sep).join('/')] = await fs.readFile(fullPath, 'utf8');
  }
  return r;
}
