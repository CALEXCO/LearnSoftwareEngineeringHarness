import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { Query } from '../core/ai';
import { Evaluation } from '../core/evaluator';
import { teacherPage } from '../core/page';
import {
  Submission, changedFiles, checkSize, checkUnchanged, judgeExplanation, judgeUnchanged, readSolution, reviewSolution,
} from '../core/teacher';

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

async function inFolder(files: Record<string, string | Buffer>, task: (folder: string) => Promise<void>) {
  const d = await fs.mkdtemp(path.join(os.tmpdir(), 'code-'));
  try {
    for (const [f, content] of Object.entries(files)) {
      await fs.mkdir(path.dirname(path.join(d, f)), { recursive: true });
      await fs.writeFile(path.join(d, f), content);
    }
    await task(d);
  } finally { await fs.rm(d, { recursive: true }); }
}
const binary = Buffer.from([1, 0, 2]);

test('reads the solution once: the code, the statement and a fingerprint of what the tests receive', () => inFolder({
  'a.py': 'a', 'sub/b.py': 'b', 'data.bin': binary, 'README.md': 'read me',
  'exercise.json': '{}', '.hidden': 'x', 'target/a.out': 'x',
}, async (d) => {
  const s = await readSolution(d);
  const b = path.join('sub', 'b.py');
  assert.deepEqual(s.code, { 'a.py': 'a', [b]: 'b' });
  assert.deepEqual(s.statements, { 'README.md': 'read me' });
  assert.deepEqual(Object.keys(s.fingerprint).sort(), ['README.md', 'a.py', 'data.bin', b]);
  assert.equal(s.size, 5);
}));

test('a solution with links is not evaluated, and the message names the link', () => inFolder({ 'a.py': 'a', '.real': 'x' }, async (d) => {
  await fs.symlink(path.join(d, '.real'), path.join(d, 'data.txt'));
  await assert.rejects(readSolution(d), /"data\.txt" is a link/);
}));

test('names the files that changed since the review, and undoing the changes is enough', () => inFolder({
  'a.py': 'a', 'gone.py': 'x', 'data.bin': binary, 'README.md': 'read me',
}, async (d) => {
  const { fingerprint } = await readSolution(d);
  const change = (f: string, content: string | Buffer) => fs.writeFile(path.join(d, f), content);
  const changed = async () => changedFiles(fingerprint, (await readSolution(d)).fingerprint);
  await fs.mkdir(path.join(d, '__pycache__'));
  await change(path.join('__pycache__', 'a.pyc'), 'x');
  assert.deepEqual(await changed(), []);
  await checkUnchanged(d, fingerprint);

  await change('README.md', 'other');
  await change('data.bin', Buffer.from([1, 0, 3]));
  await change('new.py', 'x');
  await fs.rm(path.join(d, 'gone.py'));
  assert.deepEqual(await changed(), ['README.md', 'data.bin', 'gone.py', 'new.py']);
  await assert.rejects(checkUnchanged(d, fingerprint), /README\.md, data\.bin, gone\.py, new\.py\. Undo the changes, or ask the teacher again/);

  await change('README.md', 'read me');
  await change('data.bin', binary);
  await fs.rm(path.join(d, 'new.py'));
  await change('gone.py', 'x');
  await checkUnchanged(d, fingerprint);
}));

test('a big program compiled after the review is named, but it cannot be evaluated', () => inFolder({ 'a.go': 'a' }, async (d) => {
  const before = await readSolution(d);
  checkSize(before);
  await fs.writeFile(path.join(d, 'program'), Buffer.alloc(200_000));
  await assert.rejects(checkUnchanged(d, before.fingerprint), /since the review: program\./);
  const after = await readSolution(d);
  assert.throws(() => checkSize(after), /too big/);
}));

test('an explanation is accepted only if nothing changes before or during the judgment', async () => {
  const attempt = async (accepted: boolean, changesAt?: 'before' | 'during') => {
    let changed = changesAt === 'before';
    let judged = 0;
    const verdict = judgeUnchanged(
      async () => { if (changed) { throw new Error('changed'); } },
      async () => { judged++; changed = changesAt === 'during'; return { accepted, comment: 'c' }; },
    );
    return { result: await verdict.catch((error: Error) => error.message), judged };
  };
  assert.deepEqual(await attempt(true), { result: { accepted: true, comment: 'c' }, judged: 1 });
  assert.deepEqual(await attempt(true, 'before'), { result: 'changed', judged: 0 });
  assert.deepEqual(await attempt(true, 'during'), { result: 'changed', judged: 1 });
  assert.deepEqual(await attempt(false, 'during'), { result: { accepted: false, comment: 'c' }, judged: 1 });
  // Canceled
  assert.equal(await judgeUnchanged(async () => {}, async () => undefined), undefined);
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
