import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { writeExercise } from './exercise';
import { Course } from './course';
import { exercisesOf } from './interview';
import { evaluate, Evaluation, readLanguage, runStudentTests, STUDENT_TESTS_TIMEOUT_MS, TestRun } from './evaluator';
import { writeFiles, Files } from './files';

// The final project. The student writes the logic, their own tests and a README.
// Their tests run against a correct solution and against versions with one mistake
// each: what matters is not how many tests there are, but whether they catch the mistakes.

export interface Change { filePath: string; find: string; replace: string }

/** A program with a single mistake. It is saved as differences from the correct solution. */
export interface Version {
  /** What is wrong, said for the student: "empty titles are allowed" */
  error: string;
  /** The rule that it breaks, from 1 */
  rule: number;
  changes: Change[];
}

export interface Rule {
  text: string;
  /** The exercises of the plan that it practices, from 1 */
  exercises: number[];
}

/** Everything needed to show and evaluate a project. The student does not see the solution, the tests or the versions. */
export interface Project {
  introduction: string;
  rules: Rule[];
  /** What must exist with that name, in Markdown */
  publicInterface: string;
  steps: string[];
  /** The code that the student receives, with the file for their tests */
  starter: Files;
  solution: Files;
  tests: Files;
  versions: Version[];
  /** The new rule that is requested when everything else is right */
  change: { text: string; solution: Files; tests: Files };
}

export type Stage = 'initial' | 'change';

/** Why a run against a wrong program proves nothing about the tests */
export type Inconclusive = 'do-not-compile' | 'too-slow' | 'could-not-run';

export type StudentTestsResult =
  | { kind: 'missing'; file: string }
  /** They use something that only exists in the student's code, or have a mistake */
  | { kind: 'do-not-compile'; output: string[] }
  | { kind: 'reject-correct'; output: string[] }
  | { kind: 'do-not-finish' }
  | {
    kind: 'ran'; caught: string[]; missed: string[];
    /** Only how many: which mistakes they were must not reach the student or the teacher */
    inconclusive: Partial<Record<Inconclusive, number>>;
    /** With the student's code */
    onTheirs: Attempt;
  };
type Attempt = TestRun['result'] | 'could-not-run';

export interface ProjectEvaluation {
  logic: Evaluation;
  tests: StudentTestsResult;
}

export const PROJECT_DATA_FILE = 'project.json';
export const STATEMENT_FILE = 'PROJECT.md';
export const CHANGE_FILE = 'CHANGE.md';
const NEW_RULE_MISSING = 'the new rule is missing';

export const STARTER_README = `# My project

## What it does

## How to use it

## A decision I made, and why
`;

export const logicOk = ({ logic }: ProjectEvaluation) => logic.kind === 'ran' && logic.allPass;
export const testsOk = ({ tests }: ProjectEvaluation) =>
  tests.kind === 'ran' && tests.missed.length === 0 && Object.keys(tests.inconclusive).length === 0 && tests.onTheirs === 'pass';

/** Applies some changes. Throws an error, in English, if any does not fit in exactly one place. */
export function applyChanges(files: Files, changes: Change[]): Files {
  const r = { ...files };
  for (const { filePath, find, replace } of changes) {
    if (!Object.hasOwn(r, filePath)) { throw new Error(`the file "${filePath}" does not exist`); }
    const times = find ? r[filePath].split(find).length - 1 : 0;
    if (times !== 1) { throw new Error(`"find" must appear exactly once in ${filePath}, but it appears ${times} times:\n${find}`); }
    r[filePath] = r[filePath].replace(find, () => replace);
  }
  return r;
}

/** Does several tasks without starting more than a few at a time: each one compiles a program. */
export async function inBatches<T, R>(items: T[], task: (e: T) => Promise<R>, concurrency = 4): Promise<R[]> {
  const r: R[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < items.length) {
      const i = next++;
      r[i] = await task(items[i]);
    }
  }));
  return r;
}

/** The wrong programs that the student's tests must catch in each stage. */
export function versionsOf(p: Project, stage: Stage): { error: string; files: Files }[] {
  const base = stage === 'change' ? p.change.solution : p.solution;
  return [
    ...p.versions.map((v) => ({ error: v.error, files: applyChanges(base, v.changes) })),
    // After the change, the earlier program is no longer correct
    ...(stage === 'change' ? [{ error: NEW_RULE_MISSING, files: p.solution }] : []),
  ];
}

/** Prepares a temporary folder in which to try programs. */
export async function withWorkshop<T>(
  languageFolder: string, signal: AbortSignal | undefined,
  task: (workshop: {
    withHiddenTests: (code: Files | string, tests: Files) => Promise<Evaluation>;
    withStudentTests: (code: Files | string, tests: Files) => ReturnType<typeof runStudentTests>;
  }) => Promise<T>,
): Promise<T> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'learn-se-project-'));
  let n = 0;
  const save = async (f: Files) => {
    const folder = path.join(root, String(n++));
    await writeFiles(folder, f);
    return folder;
  };
  const onDisk = (code: Files | string) => (typeof code === 'string' ? code : save(code));
  try {
    return await task({
      withHiddenTests: async (code, tests) =>
        evaluate({ folder: await onDisk(code), testsFolder: await save(tests), languageFolder, signal }),
      withStudentTests: async (code, tests) => runStudentTests({
        folder: typeof code === 'string' ? code : await save({ ...code, ...tests }), languageFolder, signal,
      }),
    });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

/** Runs the tests once. A problem on the computer is one more result, but canceling is not. */
async function attempt(runTests: () => Promise<TestRun>, signal?: AbortSignal): Promise<Attempt> {
  try {
    return (await runTests()).result;
  } catch (error) {
    if (signal?.aborted) { throw error; }
    return 'could-not-run';
  }
}

/** Decides what the student's tests prove about each wrong program. "correctMs" is how long they ran with the correct one. */
export async function judgeWrongPrograms<T>(
  programs: T[], runTests: (program: T) => Promise<TestRun>, correctMs: number, signal?: AbortSignal,
): Promise<('caught' | 'missed' | Inconclusive)[]> {
  const tooSlow = correctMs > STUDENT_TESTS_TIMEOUT_MS / 2;
  const first = await inBatches(programs, (p) => attempt(() => runTests(p), signal));
  const verdicts: ('caught' | 'missed' | Inconclusive)[] = [];
  for (const [i, before] of first.entries()) {
    let now = before;
    if (before === 'could-not-run' || (before === 'did-not-finish' && !tooSlow)) {
      // The first time it shared the computer with the others: now it runs alone
      now = await attempt(() => runTests(programs[i]), signal);
    }
    if (now === 'did-not-finish') {
      // Only a mistake with an infinite loop stops fast tests twice
      verdicts.push(tooSlow ? 'too-slow' : before === 'did-not-finish' ? 'caught' : 'could-not-run');
    } else {
      verdicts.push(now === 'pass' ? 'missed' : now === 'fail' ? 'caught' : now);
    }
  }
  return verdicts;
}

/** Evaluates the student's logic and tests. The teacher looks at the README. */
export async function evaluateProject({ folder, languageFolder, project, stage, signal }: {
  folder: string; languageFolder: string; project: Project; stage: Stage; signal?: AbortSignal;
}): Promise<ProjectEvaluation> {
  const { studentTests } = await readLanguage(languageFolder);
  const file = studentTests!.file;
  const correct = stage === 'change' ? project.change : project;
  return withWorkshop(languageFolder, signal, async ({ withHiddenTests, withStudentTests }) => {
    const own = await fs.readFile(path.join(folder, file), 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') { return undefined; }
      throw error;
    });
    const evaluateTests = async (): Promise<StudentTestsResult> => {
      if (own === undefined) { return { kind: 'missing', file }; }
      const tests = { [file]: own };
      const good = await withStudentTests(correct.solution, tests);
      const output = withoutSolution(good.output, correct.solution);
      if (good.result === 'do-not-compile') { return { kind: 'do-not-compile', output }; }
      if (good.result === 'fail') { return { kind: 'reject-correct', output }; }
      if (good.result === 'did-not-finish') { return { kind: 'do-not-finish' }; }
      const versions = versionsOf(project, stage);
      const [onTheirs, verdicts] = await Promise.all([
        attempt(() => withStudentTests(folder, tests), signal),
        judgeWrongPrograms(versions, (v) => withStudentTests(v.files, tests), good.milliseconds, signal),
      ]);
      const inconclusive: Partial<Record<Inconclusive, number>> = {};
      for (const v of verdicts) {
        if (v !== 'caught' && v !== 'missed') { inconclusive[v] = (inconclusive[v] ?? 0) + 1; }
      }
      const errorsThatAre = (verdict: string) => versions.filter((_, i) => verdicts[i] === verdict).map((v) => v.error);
      return { kind: 'ran', onTheirs, caught: errorsThatAre('caught'), missed: errorsThatAre('missed'), inconclusive };
    };
    const [logic, tests] = await Promise.all([withHiddenTests(folder, correct.tests), evaluateTests()]);
    return { logic, tests };
  });
}

/** An error may quote lines of the correct solution, which the student must not see. */
function withoutSolution(output: string[], solution: Files): string[] {
  const solutionLines = new Set(Object.values(solution).join('\n').split('\n').map((l) => l.trim()).filter((l) => l.length > 3));
  return output.filter((l) => !solutionLines.has(l.trim().replace(/^\d*\s*\|\s*/, ''))).slice(0, 30);
}

/** The statement, in Markdown. */
export function statement(title: string, hours: number, p: Project, course: Pick<Course, 'plan'>, tests: { file: string; command: string }): string {
  const exercises = exercisesOf(course.plan);
  return `# ${title}

About ${hours} ${hours === 1 ? 'hour' : 'hours'}. Work in small steps, and evaluate whenever you want.

${p.introduction}

## Business rules

${p.rules.map((r, i) => `${i + 1}. ${r.text} *(${r.exercises.map((n) => exercises[n - 1].title).join(', ')})*`).join('\n')}

## What must exist

You decide how to organize everything else.

${p.publicInterface}

## What you write

- **The business logic**, following the rules above.
- **Your own test cases**, in \`${tests.file}\`. They must accept a correct program and catch a program that breaks any of the rules. Use only what is listed in "What must exist". The number of tests does not matter.
- **A README**, in \`README.md\`: what your project does, how to use it, and one decision you made and why.

## Run your tests

In a terminal, inside this folder:

\`\`\`
${tests.command}
\`\`\`

## Steps

${p.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}
`;
}

export const changeStatement = (p: Project) => `# One last change

${p.change.text}

Change the code, your tests and the README. Try to do it without AI: it shows that you understand your own project.
`;

/** Writes the project. What the student must not see goes elsewhere. */
export async function saveProject(
  course: Course, p: Project, languageFolder: string, hiddenTestsFolder: string,
  createFolder: (parent: string, name: string) => Promise<string>, id: string,
): Promise<{ id: string; folder: string }> {
  const { title, hours } = course.plan.project;
  const { studentTests } = await readLanguage(languageFolder);
  const helpers = Object.fromEntries(await Promise.all(studentTests!.helpers.map(async (f) =>
    [f, await fs.readFile(path.join(languageFolder, f), 'utf8')])));
  const clean = title.replaceAll('`', '');
  await writeFiles(path.join(hiddenTestsFolder, id), { [PROJECT_DATA_FILE]: JSON.stringify(p) });
  const folder = await createFolder(course.folder, 'final-project');
  await writeFiles(folder, {
    ...p.starter, ...helpers, 'README.md': STARTER_README, [STATEMENT_FILE]: statement(clean, hours, p, course, studentTests!),
  });
  await writeFiles(folder, {
    'exercise.json': writeExercise({
      id, title: clean, language: course.plan.language, mode: 'you-code', minutes: Math.max(1, hours) * 60,
      goals: [course.plan.project.description || clean], criteria: p.rules.map((r) => r.text), project: true,
    }),
  });
  return { id, folder };
}

export const readProject = async (folder: string) =>
  JSON.parse(await fs.readFile(path.join(folder, PROJECT_DATA_FILE), 'utf8')) as Project;
