import { AskAI } from './ai';
import { edits, Edits, toChanges, refine, passes, undetected } from './projectCreator';
import { applyWithLines, withMistakes, buildFromSpec, DirectExercise, SpecifyExercise, ReviewExercise } from './direct';
import { Evaluation, readLanguage } from './evaluator';
import { toFiles, Files, FileList } from './files';
import { findGaps, Assignment, files, prepareAssignment, forbiddenPaths } from './generator';
import { report } from './report';
import { compose, object, text, texts } from './messages';
import { applyChanges, withWorkshop } from './project';
import { prompt } from './prompts';

const TIMEOUT_MS = 600_000;

const SPECIFY_SCHEMA = object({
  request: text, context: text, rules: texts, starter_files: files, reference_solution: files, hidden_test_files: files,
  wrong_versions: { type: 'array', items: object({ mistake: text, rule: { type: 'integer' }, edits }) },
});
const REVIEW_EXERCISE_SCHEMA = object({
  request: text, ai_summary: text, original_files: files, changed_files: files,
  mistakes: { type: 'array', items: object({ description: text, edits }) },
  visible_tests: text, hidden_test_files: files,
});

/** Creates a direct exercise and does not return it until it passes all the checks. */
export function createDirect(
  ask: AskAI, assignment: Assignment, signal?: AbortSignal, notify: (message: string) => void = () => {},
): Promise<DirectExercise> {
  return assignment.exercise.kind === 'review'
    ? createReview(ask, assignment, signal, notify) : createSpecify(ask, assignment, signal, notify);
}

async function createSpecify(
  ask: AskAI, assignment: Assignment, signal: AbortSignal | undefined, notify: (m: string) => void,
): Promise<SpecifyExercise> {
  const { name, base, languageFiles } = await prepareAssignment(assignment);
  return refine(`exercise "${assignment.exercise.title}"`, notify, async (correction) => {
    const r = await ask({
      system: prompt('direct-creator/specify', { language: name }), schema: SPECIFY_SCHEMA, timeout: TIMEOUT_MS, signal,
      message: compose({ ...base, ...correction }),
    }) as {
      request: string; context: string; rules: string[]; starter_files: FileList; reference_solution: FileList; hidden_test_files: FileList;
      wrong_versions: { mistake: string; rule: number; edits: Edits }[];
    };
    const starter = toFiles(r.starter_files);
    const d: SpecifyExercise = {
      kind: 'specify', request: r.request, context: r.context, rules: r.rules, starter,
      solution: { ...starter, ...toFiles(r.reference_solution) }, tests: toFiles(r.hidden_test_files),
      versions: r.wrong_versions.map((v) => ({ error: v.mistake, rule: v.rule, changes: toChanges(v.edits) })),
    };
    let problems = forbiddenPaths([d.solution, d.tests].flatMap((f) => Object.keys(f)), Object.keys(languageFiles));
    if (d.rules.length < 3) { problems.push('There must be 4 to 6 rules.'); }
    if (Object.keys(starter).length === 0 || Object.keys(d.solution).length !== Object.keys(starter).length) {
      problems.push('reference_solution must use exactly the same file paths as starter_files.');
    }
    d.rules.forEach((_, i) => {
      if (!d.versions.some((v) => v.rule === i + 1)) { problems.push(`There is no wrong version for rule ${i + 1}.`); }
    });
    const versions = d.versions.flatMap((v) => {
      try {
        return [{ error: v.error, files: applyChanges(d.solution, v.changes) }];
      } catch (error) {
        problems.push(`In the wrong version "${v.error}", ${(error as Error).message}`);
        return [];
      }
    });
    const fullSpec = `${d.context}\n\n${d.rules.map((x, i) => `${i + 1}. ${x}`).join('\n')}`;
    if (problems.length === 0) {
      problems = await withWorkshop(assignment.languageFolder, signal, async ({ withHiddenTests }) => {
        const [good, repeated, untouched] = await Promise.all([d.solution, d.solution, starter].map((c) => withHiddenTests(c, d.tests)));
        if (!passes(good) || !passes(repeated)) {
          return [`The reference solution does not pass the tests:\n${report('', passes(good) ? repeated : good).trim()}`];
        }
        if (untouched.kind !== 'ran') { return [`The starter files do not compile or start:\n${report('', untouched).trim()}`]; }
        if (untouched.allPass) { return ['The starter files already pass all the tests.']; }
        return undetected(versions, (f) => withHiddenTests(f, d.tests));
      });
    }
    if (problems.length === 0) { problems = await findGaps(ask, name, fullSpec, starter, d.tests, signal); }
    if (problems.length === 0) {
      // The real test: it can be built with all the rules, and cannot be built with the request alone
      const [withRules, withoutRules] = await Promise.all([fullSpec, `${d.request}\n\n${d.context}`].map((s) => buildFromSpec(ask, s, starter, name, signal)));
      const [ok, guessed] = await withWorkshop(assignment.languageFolder, signal, ({ withHiddenTests }) =>
        Promise.all([withHiddenTests(withRules.code, d.tests), withHiddenTests(withoutRules.code, d.tests)]));
      if (!passes(ok)) { problems.push(`An AI that received all the rules did not pass the tests, so a rule or a test is not clear:\n${report('', ok).trim()}`); }
      if (passes(guessed)) { problems.push('An AI that received only the request guessed every rule. Choose rules that cannot be guessed.'); }
    }
    return { value: d, problems, draft: r };
  });
}

/**
 * The mistakes that go unnoticed because another one hides them: the student could not see them fail.
 * Correcting only one must fix some case.
 */
async function masked(d: ReviewExercise, tryOut: (f: Files) => Promise<Evaluation>): Promise<string[]> {
  const failed = (e: Evaluation) => (e.kind === 'ran' ? e.cases.filter((c) => !c.passes).map((c) => c.name) : []);
  const [all, ...withoutOne] = await Promise.all([
    d.errors, ...d.errors.map((e) => d.errors.filter((x) => x !== e)),
  ].map(async (errors) => failed(await tryOut(withMistakes({ correct: d.correct, errors }).files))));
  return d.errors.flatMap(({ error }, i) => (all.some((c) => !withoutOne[i].includes(c)) ? []
    : [`Another mistake hides this one, so the student cannot see it fail: ${error}. Correcting only this mistake must make at least one more hidden test pass. Choose mistakes that are independent.`]));
}

async function createReview(
  ask: AskAI, assignment: Assignment, signal: AbortSignal | undefined, notify: (m: string) => void,
): Promise<ReviewExercise> {
  const { name, base, languageFiles } = await prepareAssignment(assignment);
  const { studentTests } = await readLanguage(assignment.languageFolder);
  if (!studentTests) { throw new Error(`Review exercises in ${name} are not supported yet.`); }
  const { file } = studentTests;
  return refine(`exercise "${assignment.exercise.title}"`, notify, async (correction) => {
    const r = await ask({
      system: prompt('direct-creator/review', { language: name, tests_file: file }),
      schema: REVIEW_EXERCISE_SCHEMA, timeout: TIMEOUT_MS, signal, message: compose({ ...base, ...correction }),
    }) as {
      request: string; ai_summary: string; original_files: FileList; changed_files: FileList; hidden_test_files: FileList; visible_tests: string;
      mistakes: { description: string; edits: Edits }[];
    };
    const d: ReviewExercise = {
      kind: 'review', request: r.request, summary: r.ai_summary, before: toFiles(r.original_files), correct: toFiles(r.changed_files),
      visibleTests: { [file]: r.visible_tests }, tests: toFiles(r.hidden_test_files),
      errors: r.mistakes.map((m) => ({ error: m.description, changes: toChanges(m.edits) })),
    };
    let problems = forbiddenPaths([d.before, d.correct, d.tests].flatMap((f) => Object.keys(f)), [...Object.keys(languageFiles), file]);
    if (d.errors.length < 2 || d.errors.length > 3) { problems.push('There must be 2 or 3 mistakes.'); }
    try {
      withMistakes(d);
      if (d.errors.some((e) => e.changes.length === 0)) { problems.push('Every mistake needs at least one edit.'); }
    } catch (error) {
      problems.push(`The mistakes cannot be applied together: ${(error as Error).message}`);
    }
    if (problems.length === 0) {
      problems = await withWorkshop(assignment.languageFolder, signal, async ({ withHiddenTests, withStudentTests }) => {
        const [good, repeated, before] = await Promise.all([d.correct, d.correct, d.before].map((c) => withHiddenTests(c, d.tests)));
        if (!passes(good) || !passes(repeated)) {
          return [`The correct change does not pass the hidden tests:\n${report('', passes(good) ? repeated : good).trim()}`];
        }
        if (passes(before)) { return ['The original program already passes the hidden tests: the change is not needed.']; }
        const [withCorrect, withWrong] = await Promise.all([d.correct, withMistakes(d).files].map((c) => withStudentTests(c, d.visibleTests)));
        const badOnes: string[] = [];
        if (withCorrect.result !== 'pass') { badOnes.push(`visible_tests must pass with the correct program:\n${withCorrect.output.slice(0, 30).join('\n')}`); }
        if (withWrong.result !== 'pass') { badOnes.push(`visible_tests must also pass with all the mistakes, and everything must compile:\n${withWrong.output.slice(0, 30).join('\n')}`); }
        const single = d.errors.map((e) => ({ error: e.error, files: applyWithLines(d.correct, [e.changes]).files }));
        badOnes.push(...await undetected(single, (f) => withHiddenTests(f, d.tests)));
        return badOnes.length > 0 ? badOnes : masked(d, (f) => withHiddenTests(f, d.tests));
      });
    }
    if (problems.length === 0) { problems = await findGaps(ask, name, d.request, d.correct, d.tests, signal); }
    return { value: d, problems, draft: r };
  });
}
