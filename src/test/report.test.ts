import test from 'node:test';
import assert from 'node:assert/strict';
import { report } from '../core/report';

const testCase = (passes: boolean) => ({ name: 'c', passes, detail: passes ? [] : ['just because'], output: [] });

test('the report says that everything passes only when everything passes', () => {
  const ok = report('T', { kind: 'ran', cases: [testCase(true)], allPass: true, interrupted: false, stderr: [] });
  const bad = report('T', { kind: 'ran', cases: [testCase(true), testCase(false)], allPass: false, interrupted: false, stderr: [] });
  assert.match(ok, /All tests pass/);
  assert.doesNotMatch(bad, /All tests pass/);
  assert.match(bad, /✗ c\n    just because/);
});
