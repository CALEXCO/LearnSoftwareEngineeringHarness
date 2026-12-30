import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { AskAI } from './ai';
import { describePlan, exercisesOf, Profile, profileParts, Plan } from './interview';
import { Evaluation, GUIDE_FILE, readLanguage, StudentTests, TestRun } from './evaluator';
import { toFiles, Files, FileList, formatFiles } from './files';
import { findGaps, files, readFolder, forbiddenPaths } from './generator';
import { report } from './report';
import { compose, object, text, texts } from './messages';
import { applyChanges, Change, withWorkshop, statement, inBatches, Project, versionsOf } from './project';
import { prompt } from './prompts';

export interface ProjectAssignment {
  profile: Profile;
  plan: Plan;
  languageFolder: string;
}

const TIMEOUT_MS = 600_000;
const MAX_CORRECTIONS = 3;
const MAX_VERSIONS = 8;

export const edits = { type: 'array', items: object({ path: text, find: text, replace: text }) };
const PROJECT_SCHEMA = object({
  introduction: text,
  rules: { type: 'array', items: object({ text, exercises: { type: 'array', items: { type: 'integer' } } }) },
  public_interface: text,
  steps: texts,
  starter_files: files,
  starter_tests: text,
  reference_solution: files,
  hidden_test_files: files,
  wrong_versions: { type: 'array', items: object({ mistake: text, rule: { type: 'integer' }, edits }) },
});
const CHANGE_SCHEMA = object({ change: text, solution_edits: edits, hidden_test_files: files });

export type Edits = { path: string; find: string; replace: string }[];
export const toChanges = (l: Edits): Change[] => l.map((c) => ({ filePath: c.path, find: c.find, replace: c.replace }));
export const passes = (e: Evaluation) => e.kind === 'ran' && e.allPass;
type Base = Omit<Project, 'change'>;

/** Creates the final project and the change that is requested later. Does not return it until it passes the checks. */
export async function createProject(
  ask: AskAI, { profile, plan, languageFolder }: ProjectAssignment, signal?: AbortSignal,
  notify: (message: string) => void = () => {},
): Promise<Project> {
  const { name, studentTests } = await readLanguage(languageFolder);
  if (!studentTests) { throw new Error(`Projects in ${name} are not supported yet.`); }
  const languageFiles = await readFolder(languageFolder);
  const reserved = [...Object.keys(languageFiles), studentTests.file];
  const values = { language: name, tests_file: studentTests.file, max_versions: MAX_VERSIONS };
  const commonParts = {
    language_guide: await fs.readFile(path.join(languageFolder, GUIDE_FILE), 'utf8'), language_harness: formatFiles(languageFiles),
  };
  const statementOf = (p: Base) => statement(plan.project.title, plan.project.hours, { ...p, change: undefined! }, { plan }, studentTests);

  const base = await refine<Base>('final project', notify, async (correction) => {
    const r = await ask({
      system: prompt('project-creator/project', values), schema: PROJECT_SCHEMA, timeout: TIMEOUT_MS, signal,
      message: compose({ ...profileParts(profile), learning_plan: describePlan(plan), ...commonParts, ...correction }),
    }) as {
      introduction: string; rules: { text: string; exercises: number[] }[]; public_interface: string; steps: string[];
      starter_files: FileList; starter_tests: string; reference_solution: FileList; hidden_test_files: FileList;
      wrong_versions: { mistake: string; rule: number; edits: Edits }[];
    };
    const code = toFiles(r.starter_files);
    const p: Base = {
      introduction: r.introduction, rules: r.rules.map((x) => ({ text: x.text, exercises: x.exercises })),
      publicInterface: r.public_interface, steps: r.steps,
      starter: { ...code, [studentTests.file]: r.starter_tests },
      solution: { ...code, ...toFiles(r.reference_solution) }, tests: toFiles(r.hidden_test_files),
      versions: r.wrong_versions.map((v) => ({ error: v.mistake, rule: v.rule, changes: toChanges(v.edits) })),
    };
    let problems = [
      ...forbiddenPaths([...Object.keys(code), ...Object.keys(p.solution), ...Object.keys(p.tests)], reserved),
      ...checkShape(p, plan),
    ];
    if (problems.length === 0) { problems = await checkBase(p, code, studentTests, languageFolder, signal); }
    if (problems.length === 0) { problems = await findGaps(ask, name, statementOf(p), code, p.tests, signal); }
    return { value: p, problems, draft: r };
  });

  const change = await refine<Project['change']>('change to the final project', notify, async (correction) => {
    const r = await ask({
      system: prompt('project-creator/change', values), schema: CHANGE_SCHEMA, timeout: TIMEOUT_MS, signal,
      message: compose({
        project: statementOf(base), correct_solution: formatFiles(base.solution), hidden_tests: formatFiles(base.tests),
        wrong_versions: JSON.stringify(base.versions.map((v) => ({ mistake: v.error, edits: v.changes.map((c) => ({ path: c.filePath, find: c.find, replace: c.replace })) }))),
        ...commonParts, ...correction,
      }),
    }) as { change: string; solution_edits: Edits; hidden_test_files: FileList };
    const tests = toFiles(r.hidden_test_files);
    let c: Project['change'] = { text: r.change, solution: {}, tests };
    let problems = forbiddenPaths(Object.keys(tests), reserved);
    if (Object.keys(tests).sort().join() !== Object.keys(base.tests).sort().join()) {
      problems.push('hidden_test_files must have the same file paths as before.');
    }
    try {
      c = { ...c, solution: applyChanges(base.solution, toChanges(r.solution_edits)) };
    } catch (error) {
      problems.push(`In solution_edits, ${(error as Error).message}`);
    }
    if (problems.length === 0) { problems = await checkChange({ ...base, change: c }, languageFolder, signal); }
    if (problems.length === 0) {
      problems = await findGaps(ask, name,
        `${statementOf(base)}\n\n# Later change to the rules\n\nIt replaces anything above that contradicts it.\n\n${c.text}`, base.starter, tests, signal);
    }
    return { value: c, problems, draft: r };
  });
  return { ...base, change };
}

/** Asks the AI for something and sends the problems back for it to correct, a few times. */
export async function refine<T>(
  what: string, notify: (message: string) => void,
  generate: (correction: Record<string, string>) => Promise<{ value: T; problems: string[]; draft: unknown }>,
): Promise<T> {
  let correction: Record<string, string> = {};
  for (let i = 0; i <= MAX_CORRECTIONS; i++) {
    const { value, problems, draft } = await generate(correction);
    if (problems.length === 0) { return value; }
    notify(`${what}, attempt ${i + 1}:\n${problems.join('\n')}`);
    correction = { previous_draft: JSON.stringify(draft), problems_to_fix: problems.map((p) => `- ${p}`).join('\n') };
  }
  throw new Error(`Could not create a reliable ${what}. Try again.`);
}

function checkShape(p: Base, plan: Plan): string[] {
  const problems: string[] = [];
  const all = exercisesOf(plan);
  if (Object.keys(p.solution).length !== Object.keys(p.starter).length - 1 || Object.keys(p.solution).length === 0) {
    problems.push('reference_solution must use exactly the same file paths as starter_files.');
  }
  if (Object.keys(p.tests).length === 0) { problems.push('There are no hidden test files.'); }
  if (Object.keys(p.tests).some((r) => r in p.starter)) { problems.push('A starter file and a hidden test file have the same path.'); }
  if (p.rules.length < 3 || p.steps.length === 0 || !p.publicInterface.trim()) { problems.push('There must be 4 to 6 rules, a public interface and some steps.'); }
  p.rules.forEach((r, i) => {
    if (r.exercises.length === 0 || r.exercises.some((n) => !all[n - 1])) { problems.push(`Rule ${i + 1} must list existing exercise numbers.`); }
    if (!p.versions.some((v) => v.rule === i + 1)) { problems.push(`There is no wrong version for rule ${i + 1}.`); }
  });
  all.forEach((e, i) => {
    if (e.mode === 'you-code' && !p.rules.some((r) => r.exercises.includes(i + 1))) {
      problems.push(`No rule practices exercise ${i + 1}, "${e.title}".`);
    }
  });
  if (p.versions.length > MAX_VERSIONS) { problems.push(`There can be at most ${MAX_VERSIONS} wrong versions.`); }
  for (const v of p.versions) {
    try {
      applyChanges(p.solution, v.changes);
    } catch (error) {
      problems.push(`In the wrong version "${v.error}", ${(error as Error).message}`);
    }
  }
  return problems;
}

const checkBase = (p: Base, code: Files, { file }: StudentTests, languageFolder: string, signal?: AbortSignal) =>
  withWorkshop(languageFolder, signal, async ({ withHiddenTests, withStudentTests }) => {
    const problems: string[] = [];
    const own = { [file]: p.starter[file] };
    const [good, repeated, starter] = await Promise.all([p.solution, p.solution, code].map((c) => withHiddenTests(c, p.tests)));
    if (!passes(good) || !passes(repeated)) {
      problems.push(`The reference solution does not pass the tests:\n${report('', passes(good) ? repeated : good).trim()}`);
    }
    if (starter.kind !== 'ran') {
      problems.push(`The starter files do not compile or start:\n${report('', starter).trim()}`);
    } else if (starter.allPass) {
      problems.push('The starter files already pass all the tests.');
    }
    const [example, onStarter] = await Promise.all([withStudentTests(p.solution, own), withStudentTests(code, own)]);
    if (example.result !== 'pass') { problems.push(`starter_tests must compile and pass with the reference solution:\n${example.output.join('\n')}`); }
    if (onStarter.result === 'do-not-compile') { problems.push(`starter_tests do not compile with the starter files:\n${onStarter.output.join('\n')}`); }
    if (problems.length > 0) { return problems; }

    const versions = versionsOf({ ...p, change: undefined! }, 'initial');
    problems.push(...await undetected(versions, (f) => withHiddenTests(f, p.tests)));
    const withExample = await inBatches(versions, (v) => withStudentTests(v.files, own));
    problems.push(...untestable(versions, withExample));
    if (withExample.filter((r) => r.result === 'fail' || r.result === 'did-not-finish').length > versions.length / 2) {
      problems.push('The example test in starter_tests already catches most of the wrong versions: make it simpler.');
    }
    return problems;
  });

const checkChange = (p: Project, languageFolder: string, signal?: AbortSignal) =>
  withWorkshop(languageFolder, signal, async ({ withHiddenTests, withStudentTests }) => {
    const { solution, tests } = p.change;
    const [good, repeated] = await Promise.all([withHiddenTests(solution, tests), withHiddenTests(solution, tests)]);
    if (!passes(good) || !passes(repeated)) {
      return [`The changed solution does not pass the new tests:\n${report('', passes(good) ? repeated : good).trim()}`];
    }
    try {
      const { file } = (await readLanguage(languageFolder)).studentTests!;
      const versions = versionsOf(p, 'change');
      return [
        ...await undetected(versions, (f) => withHiddenTests(f, tests)),
        ...untestable(versions, await inBatches(versions, (v) => withStudentTests(v.files, { [file]: p.starter[file] }))),
      ];
    } catch (error) {
      return [`A wrong version cannot be applied to the changed solution: ${(error as Error).message}`];
    }
  });

/** The wrong versions that the student's tests could never check, because not even the example test compiles with them. */
const untestable = (versions: { error: string }[], runs: TestRun[]) => versions.flatMap(({ error }, i) => (runs[i].result === 'do-not-compile'
  ? [`starter_tests do not compile with this wrong version, which must keep the public interface (${error}):\n${runs[i].output.join('\n')}`] : []));

/** The wrong versions that are not useful, because they do not compile or the hidden tests do not catch them. */
export async function undetected(versions: { error: string; files: Files }[], tryOut: (f: Files) => Promise<Evaluation>) {
  const r = await inBatches(versions, async ({ error, files: f }) => {
    const e = await tryOut(f);
    if (e.kind === 'does-not-compile') { return `This wrong version must compile, but it does not (${error}):\n${report('', e).trim()}`; }
    return passes(e) ? `The hidden tests do not catch this wrong version: ${error}` : undefined;
  });
  return r.filter((x) => x !== undefined);
}
