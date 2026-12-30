import { Evaluation } from './evaluator';
import { Inconclusive, ProjectEvaluation, logicOk, StudentTestsResult, testsOk } from './project';

const WHEN_PASSING = 'All tests pass. Now ask the teacher: the exercise turns green when you can explain your solution.';

/** Writes an evaluation as text for the student. */
export function report(title: string, evaluation: Evaluation, whenPassing = WHEN_PASSING): string {
  const text = [title, ''];
  if (evaluation.kind === 'does-not-compile') {
    text.push('Your code does not compile:', '', ...evaluation.errors.map((e) => `  ${e}`));
    if (evaluation.signatureChanged) {
      text.push('', 'Check that you have not changed the names, parameters or return types that the exercise asks for.');
    }
  } else if (evaluation.kind === 'does-not-start') {
    text.push('Your code stopped before it could be tested:', '', ...evaluation.output.map((l) => `  ${l}`));
  } else {
    for (const testCase of evaluation.cases) {
      text.push(`${testCase.passes ? '✓' : '✗'} ${testCase.name}`);
      if (testCase.passes) { continue; }
      text.push(...testCase.detail.map((l) => `    ${l}`));
      if (testCase.output.length > 0) {
        text.push('    Your code printed:', ...testCase.output.map((l) => `      ${l}`));
      }
    }
    if (evaluation.allPass) {
      // Tests alone do not give the green: the teacher's approval is still needed
      text.push('', whenPassing);
    }
    if (evaluation.interrupted) {
      text.push('', 'The run stopped there: some cases may not have been tested.');
    }
    if (!evaluation.allPass && evaluation.stderr.length > 0) {
      text.push('', 'Error output of your program:', ...evaluation.stderr.slice(0, 20).map((l) => `  ${l}`));
    }
  }
  return text.join('\n');
}

const wrongPrograms = (n: number) => `${n} wrong ${n === 1 ? 'program' : 'programs'}`;

/** They say what to do, but nothing about the mistake. */
const INCONCLUSIVE: Record<Inconclusive, (n: number) => string> = {
  'do-not-compile': (n) => `? They do not compile with ${wrongPrograms(n)}, so ${n === 1 ? 'it was' : 'they were'} not checked. Use only what is listed in "What must exist".`,
  'too-slow': (n) => `? They are too slow to check ${wrongPrograms(n)}. Make them faster.`,
  'could-not-run': (n) => `? ${wrongPrograms(n)} could not be checked because of a problem on this computer. Evaluate again.`,
};

const ON_THEIRS: Record<Extract<StudentTestsResult, { kind: 'ran' }>['onTheirs'], string[]> = {
  pass: [],
  fail: ['✗ They fail with your own code'],
  'do-not-compile': ['✗ They do not compile with your own code'],
  'did-not-finish': ['✗ They do not finish with your own code'],
  'could-not-run': ['? They could not run with your own code because of a problem on this computer. Evaluate again.'],
};

/** What the student's own tests have achieved. */
export function testsReport(t: StudentTestsResult): string[] {
  const indent = (l: string[]) => l.map((x) => `    ${x}`);
  switch (t.kind) {
    case 'missing': return [`✗ The file ${t.file} does not exist. Write your test cases there.`];
    case 'do-not-compile': return [
      '✗ They do not compile with a correct program. Use only what is listed in "What must exist".', ...indent(t.output)];
    case 'reject-correct': return [
      '✗ They reject a correct program. A test expects a wrong result, or checks something that the project does not say, such as an extreme value:',
      ...indent(t.output)];
    case 'do-not-finish': return [
      '✗ They do not finish with a correct program. Look for a loop that never ends, or a very slow test.'];
    case 'ran': return [
      '✓ They accept a correct program',
      ...t.caught.map((e) => `✓ They catch: ${e}`),
      ...t.missed.map((e) => `✗ They miss: ${e}`),
      ...Object.entries(t.inconclusive).map(([reason, n]) => INCONCLUSIVE[reason as Inconclusive](n)),
      ...ON_THEIRS[t.onTheirs],
    ];
  }
}

export function projectReport(title: string, e: ProjectEvaluation): string {
  const ok = logicOk(e) && testsOk(e);
  return [
    title, '', 'BUSINESS LOGIC', report('', e.logic, 'Your logic follows all the rules.').trim(),
    '', 'YOUR TEST CASES', ...testsReport(e.tests),
    '', ok ? 'Now ask the teacher to review your project and its README.' : 'You can ask the teacher for a hint.',
  ].join('\n');
}
