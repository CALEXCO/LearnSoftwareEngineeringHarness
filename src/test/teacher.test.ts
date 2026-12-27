import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { Query } from '../core/ai';
import { Evaluation } from '../core/evaluator';
import { teacherPage } from '../core/page';
import { Submission, judgeExplanation, readCode, sameCode, reviewSolution } from '../core/teacher';

const submission: Submission = {
  exercise: { id: 'x', title: 'X', language: 'go', mode: 'you-code', minutes: 30, goals: ['o'], criteria: ['criterion one'] },
  language: 'Go', statement: 'Do something', code: { 'a.go': 'package a\nfunc A() {}\n' },
};
const ran = (passes: boolean): Evaluation => ({
  kind: 'ran', allPass: passes, interrupted: false, stderr: [],
  cases: [{ name: 'real case', passes, detail: passes ? [] : ['expected 1'], output: [] }],
});
const answer = {
  strengths: ['s'], suggestions: [], question: 'Why?', example: { explanation: 'e', code: 'c' },
  problems: [
    { cause: 'c1', file: 'a.go', line: 2, failed_cases: ['real case', 'invented'], hint: 'h' },
    { cause: 'c2', file: 'does-not-exist.go', line: 1, failed_cases: [], hint: 'h' },
    { cause: 'c3', file: 'a.go', line: 99, failed_cases: [], hint: 'h' },
  ],
};
function fakeAI(r: unknown) {
  const queries: Query[] = [];
  return { queries, ask: async (c: Query) => { queries.push(c); return r; } };
}

test('discards cases, files and lines that do not exist, and the question if any test fails', async () => {
  const r = await reviewSolution(fakeAI(answer).ask, submission, ran(false));
  assert.equal(r.question, undefined);
  assert.deepEqual(r.problems.map(({ file, line, cases }) => [file, line, cases]),
    [['a.go', 2, ['real case']], [undefined, undefined, []], ['a.go', undefined, []]]);
});

test('requires a question when everything passes', async () => {
  assert.equal((await reviewSolution(fakeAI(answer).ask, submission, ran(true))).question, 'Why?');
  await assert.rejects(reviewSolution(fakeAI({ ...answer, question: null }).ask, submission, ran(true)), /question/);
});

test('sends the statement, the criteria, the numbered code, the results and the previous review', async () => {
  const ai = fakeAI(answer);
  const previous = await reviewSolution(ai.ask, submission, ran(false));
  await reviewSolution(ai.ask, submission, ran(false), previous);
  const [first, second] = ai.queries.map((c) => c.message);
  for (const part of ['Do something', '- criterion one', '2 | func A() {}', 'NOT ALL TESTS PASS', '✗ real case', 'expected 1']) {
    assert.ok(first.includes(part), part);
  }
  assert.ok(!first.includes('your_previous_review') && second.includes('"cause":"c1"'));
  assert.ok(ai.queries[0].system.includes('written in Go') && !ai.queries[0].system.includes('{language}'));
});

test('an empty answer costs nothing and is not accepted', async () => {
  const ai = fakeAI({ feedback: 'ok', accepted: true });
  assert.equal((await judgeExplanation(ai.ask, submission, 'Why?', '  \n')).accepted, false);
  assert.equal(ai.queries.length, 0);
  assert.equal((await judgeExplanation(ai.ask, submission, 'Why?', 'because')).accepted, true);
});

test('reads only the solution and detects changes', async () => {
  const d = await fs.mkdtemp(path.join(os.tmpdir(), 'code-'));
  try {
    await fs.mkdir(path.join(d, 'sub'));
    for (const f of ['a.py', 'sub/b.py', 'README.md', 'exercise.json', '.hidden']) { await fs.writeFile(path.join(d, f), f); }
    const code = await readCode(d);
    assert.deepEqual(Object.keys(code), ['a.py', path.join('sub', 'b.py')]);
    await fs.writeFile(path.join(d, 'a.py'), 'other');
    assert.equal(sameCode(code, await readCode(d)), false);
  } finally { await fs.rm(d, { recursive: true }); }
});

test('the page escapes what the AI and the student write', () => {
  const html = teacherPage({
    title: 'T', completed: false, answer: '</textarea><script>x</script>',
    verdict: { accepted: false, comment: '<img src=x>' },
    review: { strengths: ['uses `<b>`'], problems: [], suggestions: [], example: { explanation: 'e', code: '<i>' }, question: 'P?' },
  }, 'n');
  assert.ok(html.includes('<code>&lt;b&gt;</code>') && html.includes('<pre>&lt;i&gt;</pre>'));
  assert.ok(!html.includes('<img') && !html.includes('<script>x') && html.includes('<form data-action="reply">'));
});
