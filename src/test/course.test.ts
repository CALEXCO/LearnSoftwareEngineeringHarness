import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { Query } from '../core/ai';
import { Course, createFolder, saveExercise, folderNameFor, nextPositions } from '../core/course';
import { AvailableLanguage, MAX_QUESTIONS, Profile, Plan, proposePlan, nextStep } from '../core/interview';
import { evaluate } from '../core/evaluator';
import { createExercise, Assignment } from '../core/generator';
import { readExercise } from '../core/exercise';
import { coursePage } from '../core/coursePage';

const PYTHON = path.join(__dirname, '..', '..', 'languages', 'python');
const languages: AvailableLanguage[] = [{ id: 'python', name: 'Python', installed: true }];
const turn = { question: { text: 'q', options: ['a'] }, answer: 'a' };
const profile: Profile = { topic: 'Python', turns: [turn] };
const exercise = (title: string, mode: 'you-code' | 'you-direct' = 'you-code') => ({ title, minutes: 30, goals: ['o'], mode });
const plan: Plan = {
  title: 'Python: ¡Funciones!', summary: 'r', language: 'python', weeks: 2, skipped: ['loops'],
  units: [{ title: 'u1', exercises: [exercise('Doubling'), exercise('Specs', 'you-direct')] }, { title: 'u2', exercises: [exercise('Three'), exercise('Four')] }],
  project: { title: 'p', description: 'd', hours: 4 },
};
const assignment: Assignment = {
  profile, plan, position: 0, exercise: plan.units[0].exercises[0], languageFolder: PYTHON,
  earlierExercises: [{ title: 'Zero', completed: true, reviews: 3, problems: ['mutable default'] }],
};

const f = (content: string, filePath = 'doubling.py') => [{ path: filePath, content }];
const double = (expression: string) => f(`def double(n):\n    return ${expression}\n`);
const good = {
  statement: '# Doubling\n\nComplete `double`.', criteria: ['Doubles the number'], starter_files: double('None'),
  hidden_test_files: f(`from harness import check, end
from doubling import double

def expects(n, expected):
    def run():
        got = double(n)
        if got != expected:
            raise AssertionError(f"double({n}): expected {expected}, got {got}")
    return run

check("doubles", expects(3, 6))
check("negative", expects(-1, -2))
end()
`, 'hidden.py'),
  reference_solution: double('n * 2'),
  wrong_solutions: [
    { mistake: 'square', files: double('n * n') }, { mistake: 'plus', files: double('n + 2') }, { mistake: 'abs', files: double('abs(n) * 2') },
  ],
};

/** Answers in order. The checks of the statement are answered separately. */
function fakeAI(answers: unknown[], gaps: { check_name: string; problem: string }[][] = []) {
  const queries: Query[] = [];
  return {
    queries,
    ask: async (c: Query) => {
      if (JSON.stringify(c.schema).includes('unstated')) { return { unstated: gaps.shift() ?? [] }; }
      queries.push(c);
      return answers.length > 1 ? answers.shift() : answers[0];
    },
  };
}

async function withFolder(use: (c: string) => Promise<void>) {
  const c = await fs.mkdtemp(path.join(os.tmpdir(), 'course-test-'));
  try { await use(c); } finally { await fs.rm(c, { recursive: true }); }
}

describe('course', { concurrency: 4 }, () => {
  test('the interview ends by itself at the maximum number of questions, without spending', async () => {
    const ai = fakeAI([{ impossible: null, done: false, question: { text: 'Q?', code: null, options: [] } }]);
    const full = { ...profile, turns: Array(MAX_QUESTIONS).fill(turn) };
    assert.equal((await nextStep(ai.ask, full, languages)).kind, 'ready');
    assert.equal(ai.queries.length, 0);
    assert.equal((await nextStep(ai.ask, profile, languages)).kind, 'question');
    assert.equal((await nextStep(fakeAI([{ impossible: 'no', done: true, question: null }]).ask, profile, languages)).kind, 'impossible');
  });

  test('the plan is kept within reasonable limits and receives the requested changes', async () => {
    const r = {
      title: 't', summary: 's', language: 'python', weeks: 0, skipped: [], final_project: { title: 'p', description: 'd', hours: 3 },
      units: [{ title: 'empty', exercises: [] }, { title: 'u', exercises: [{ title: 'e', minutes: 500, goals: [], mode: 'review' }] }],
    };
    const ai = fakeAI([r]);
    const p = await proposePlan(ai.ask, profile, languages, { plan, request: 'more loops' });
    assert.deepEqual(p.units, [{ title: 'u', exercises: [{ title: 'e', minutes: 60, goals: ['e'], mode: 'you-direct', kind: 'review' }] }]);
    assert.ok(ai.queries[0].message.includes('more loops') && ai.queries[0].message.includes('1. Doubling'));
    await assert.rejects(proposePlan(fakeAI([{ ...r, units: [] }]).ask, profile, languages), /empty/);
  });

  test('creates a good exercise on the first try, with the student\'s history', async () => {
    const ai = fakeAI([good]);
    assert.equal((await createExercise(ai.ask, assignment)).criteria[0], 'Doubles the number');
    assert.equal(ai.queries.length, 1);
    assert.ok(ai.queries[0].message.includes('Zero: completed, 3 reviews. Problems found: mutable default'));
  });

  const defects: [string, object, RegExp][] = [
    ['the solution does not pass', { reference_solution: double('n') }, /reference solution does not pass[\s\S]*expected 6, got 3/],
    ['the starter code already passes', { starter_files: double('n + n') }, /already pass/],
    ['the starter code does not compile', { starter_files: f('def double(n)\n') }, /starter files do not compile/],
    ['the tests do not catch a mistake', { wrong_solutions: [...good.wrong_solutions.slice(1), { mistake: 'invisible', files: double('2 * n') }] }, /do not catch this wrong solution: invisible/],
    ['wrong solutions are missing', { wrong_solutions: [] }, /exactly 3/],
    ['a path leaves the folder', { starter_files: f('x', '../outside.py') }, /"\.\.\/outside\.py" is not allowed/],
    ['the test helper is replaced', { hidden_test_files: f('x', 'harness.py') }, /"harness\.py" is not allowed/],
    ['the solution uses another file', { reference_solution: f('x = 1', 'other.py') }, /same file paths/],
  ];
  for (const [name, change, problem] of defects) {
    test(`asks for a correction if ${name}`, async () => {
      const ai = fakeAI([{ ...good, ...change }, good]);
      await createExercise(ai.ask, assignment);
      assert.equal(ai.queries.length, 2);
      assert.match(ai.queries[1].message, problem);
    });
  }

  test('asks for a correction if the statement leaves something out', async () => {
    const ai = fakeAI([good], [[{ check_name: 'negative', problem: 'sign' }], []]);
    await createExercise(ai.ask, assignment);
    assert.ok(ai.queries[1].message.includes('"negative" needs something that the statement does not say: sign'));
  });

  test('starts from scratch after two corrections, and gives up in the end', async () => {
    const ai = fakeAI([{ ...good, wrong_solutions: [] }]);
    await assert.rejects(createExercise(ai.ask, assignment), /Could not create a reliable exercise/);
    assert.deepEqual(ai.queries.map((c) => c.message.includes('<previous_draft')), [false, true, true, false, true, true]);
  });

  test('saves the exercise, with the tests elsewhere and without overwriting anything', () => withFolder(async (root) => {
    const generated = await createExercise(fakeAI([good]).ask, assignment);
    const folder = await createFolder(root, plan, { 'go.mod': 'module x' });
    assert.equal(path.basename(folder), 'python-funciones');
    assert.equal(path.basename(await createFolder(root, plan)), 'python-funciones-2');
    const course: Course = { folder, profile, plan, created: {} };
    const tests = path.join(root, 'tests');
    const one = await saveExercise(course, 0, generated, tests);
    const other = await saveExercise(course, 0, generated, tests);
    assert.notEqual(one.folder, other.folder);
    assert.notEqual(one.id, other.id);
    assert.deepEqual((await fs.readdir(one.folder)).sort(), ['README.md', 'doubling.py', 'exercise.json']);
    assert.equal(readExercise(await fs.readFile(path.join(one.folder, 'exercise.json'), 'utf8')).id, one.id);
    await fs.writeFile(path.join(one.folder, 'doubling.py'), 'def double(n):\n    return n * 2\n');
    const e = await evaluate({ folder: one.folder, languageFolder: PYTHON, testsFolder: path.join(tests, one.id) });
    assert.ok(e.kind === 'ran' && e.allPass);
  }));

  test('the next ones skip those already created and those not available yet', () => {
    const course: Course = { folder: '', profile, plan, created: { 0: { id: 'a', folder: '' } } };
    assert.deepEqual(nextPositions(course, 2), [2, 3]);
    assert.equal(folderNameFor('¿?'), 'course');
    assert.equal(folderNameFor('Python from Zero: Tidy Your Downloads Folder'), 'python-from-zero-tidy-your-downloads');
    assert.ok(folderNameFor('x'.repeat(99)).length === 40);
  });

  test('the pages escape what the AI and the student write', () => {
    const bad = '<img src=x onerror=1>';
    const p2: Plan = { ...plan, title: bad, summary: bad, skipped: [bad], units: [{ title: bad, exercises: [{ ...exercise(bad), goals: [bad] }] }] };
    for (const html of [
      coursePage({ kind: 'start', topic: bad, notice: bad }, 'n'),
      coursePage({ kind: 'question', profile, question: { text: bad, code: bad, options: [`"${bad}`] } }, 'n'),
      coursePage({ kind: 'proposal', profile, plan: p2 }, 'n'),
      coursePage({ kind: 'course', plan: p2, created: { 0: 'completed' }, upcoming: 0 }, 'n'),
    ]) { assert.ok(!html.includes('<img') && html.includes('&lt;img')); }
  });
});
