import test from 'node:test';
import assert from 'node:assert/strict';
import { writeExercise, readExercise } from '../core/exercise';
import { Status, Progress } from '../core/progress';

function inMemoryProgress() {
  const data: Record<string, Status> = {};
  return new Progress({ read: (id) => data[id], save: (id, status) => { data[id] = status; } });
}

const valid = {
  id: 'x', title: 'X', language: 'go', mode: 'you-code', minutes: 30, goals: ['a'], criteria: ['b'],
};

test('a new exercise is pending', () => {
  assert.equal(inMemoryProgress().status('x'), 'pending');
});

test('start goes from pending to in progress, only once and only for that exercise', async () => {
  const p = inMemoryProgress();
  assert.equal(await p.start('x'), true);
  assert.equal(await p.start('x'), false);
  assert.equal(p.status('x'), 'in-progress');
  assert.equal(p.status('y'), 'pending');
});

test('editing a completed exercise does not remove its green', async () => {
  const p = inMemoryProgress();
  await p.set('x', 'completed');
  assert.equal(await p.start('x'), false);
  assert.equal(p.status('x'), 'completed');
});

test('reads a valid exercise', () => {
  const e = readExercise(JSON.stringify(valid));
  assert.deepEqual([e.title, e.mode, e.criteria], ['X', 'you-code', ['b']]);
  assert.deepEqual(JSON.parse(writeExercise(e)), valid);
});

test('rejects exercises that are incomplete or have an unknown mode', () => {
  assert.throws(() => readExercise(JSON.stringify({ ...valid, mode: 'other' })), /mode/);
  assert.throws(() => readExercise(JSON.stringify({ ...valid, goals: [] })), /goals/);
  assert.throws(() => readExercise(JSON.stringify({ ...valid, language: '../go' })), /language/);
  assert.throws(() => readExercise('null'), /object/);
});
