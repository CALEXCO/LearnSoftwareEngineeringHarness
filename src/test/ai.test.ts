import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readEvents } from '../core/codex';
import { withFormat, readJson, formatProblem } from '../core/ai';
import { object, optional, text, texts } from '../core/messages';
import { coursePage } from '../core/coursePage';

const schema = object({
  note: optional(text), list: { type: 'array', items: object({ n: { type: 'integer' }, of: { type: 'string', enum: ['a', 'b'] } }) }, yes: { type: 'boolean' }, t: texts,
});
const good = { note: null, list: [{ n: 1, of: 'a' }], yes: true, t: [] };

test('says which part of the answer does not match the format', () => {
  assert.equal(formatProblem(good, schema), undefined);
  assert.equal(formatProblem({ ...good, note: 'x' }, schema), undefined);
  const badOnes: [unknown, RegExp][] = [
    [null, /"answer" must be of type object/], [[], /type object/], ['{}', /type object/],
    [{ ...good, note: 3 }, /answer\.note/], [{ ...good, list: {} }, /answer\.list" must be of type array/],
    [{ ...good, list: [{ n: 1.5, of: 'a' }] }, /list\[0\]\.n" must be an integer/],
    [{ ...good, list: [{ n: 1, of: 'c' }] }, /one of: a, b/], [{ ...good, list: [{ n: 1 }] }, /list\[0\]\.of" is missing/],
    [{ ...good, yes: 'true' }, /type boolean/], [{ ...good, t: [1] }, /t\[0\]/],
  ];
  for (const [bad, problem] of badOnes) { assert.match(formatProblem(bad, schema)!, problem); }
});

test('asks again for a malformed answer, saying what is wrong, and does not insist forever', async () => {
  const problems: (string | undefined)[] = [];
  const answers = [undefined, { ...good, yes: 1 }, good];
  assert.equal(await withFormat('X', { schema }, async (p) => { problems.push(p); return answers.shift(); }), good);
  assert.equal(problems[0], undefined);
  assert.match(problems[1]!, /not valid JSON/);
  assert.match(problems[2]!, /answer\.yes/);
  let times = 0;
  await assert.rejects(withFormat('X', { schema }, async () => { times++; return {}; }), /X did not answer in the right format/);
  assert.equal(times, 3);
  await assert.rejects(withFormat('X', { schema }, async () => { throw new Error('network'); }), /network/);
});

test('insists if something is missing, but accepts the last well-formed answer', async () => {
  const problems: (string | undefined)[] = [];
  const check = () => 'the example is missing';
  assert.equal(await withFormat('X', { schema, check }, async (p) => { problems.push(p); return good; }), good);
  assert.deepEqual(problems, [undefined, 'the example is missing', 'the example is missing']);
});

test('reads JSON on its own or in a code block', () => {
  assert.deepEqual(readJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(readJson(' {"a":"```"} '), { a: '```' });
  assert.equal(readJson('Sure!'), undefined);
});

test('reads the usage and the errors of Codex', () => {
  assert.deepEqual(readEvents('notice\n{"type":"turn.completed","usage":{"input_tokens":10,"output_tokens":5}}\n'), { error: undefined, tokens: 15 });
  assert.equal(readEvents('{"type":"turn.failed","error":{"message":"no"}}').error, 'no');
  assert.equal(readEvents('null\n3').error, undefined);
});

test('the pages name the chosen AI', () => {
  const html = coursePage({ kind: 'start' }, 'n', { name: 'Codex', model: '<m>' });
  assert.match(html, /AI: Codex \(&lt;m&gt;\)/);
  assert.match(html, /data-action="choose-ai"/);
});
