import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { after, before, test } from 'node:test';
import { Query } from '../core/ai';
import { createDirect } from '../core/directCreator';
import { Course, saveDirect, projectReady, nextPositions } from '../core/course';
import {
  applyWithLines, withMistakes, judgeReview, SpecifyExercise, STARTER_SPEC, Finding, findingProblem, tryBuild,
  readDirect, forExplanation, ReviewExercise,
} from '../core/direct';
import { readExercise, Kind } from '../core/exercise';
import { Plan } from '../core/interview';
import { Assignment } from '../core/generator';
import { coursePage } from '../core/coursePage';
import { directPage } from '../core/directPage';
import { judgeExplanation } from '../core/teacher';

const PYTHON = path.join(__dirname, '..', '..', 'languages', 'python');
let root: string;
before(async () => { root = await fs.mkdtemp(path.join(os.tmpdir(), 'direct-test-')); });
after(() => fs.rm(root, { recursive: true, force: true }));

const exercise = (kind: Kind) => ({ title: `Do: ${kind}`, minutes: 30, goals: ['o'], mode: 'you-direct' as const, kind });
const plan: Plan = {
  title: 'T', summary: '', language: 'python', weeks: 1, skipped: [],
  units: [{ title: 'U', exercises: [exercise('specify'), exercise('review')] }], project: { title: 'P', description: 'd', hours: 2 },
};
const assignment = (position: number): Assignment => ({
  profile: { topic: 't', turns: [] }, plan, position, exercise: plan.units[0].exercises[position], earlierExercises: [], languageFolder: PYTHON,
});

const f = (content: string, filePath = 'shop.py') => [{ path: filePath, content }];
const STARTER = 'def price(total, code):\n    # TODO\n    return None\n';
const CORRECT = `def price(total, code):
    if code == "OLD":
        raise ValueError("expired")
    if total < 20:
        return total
    if code == "TEN":
        return total - total // 10
    return total
`;
const hidden = `from harness import check, end
from shop import price

def eq(a, b, want):
    def k():
        got = price(a, b)
        if got != want: raise AssertionError(f"price({a}, {b!r}): expected {want}, got {got}")
    return k

def old():
    try: price(100, "OLD")
    except ValueError: return
    raise AssertionError("expected ValueError")

check("a valid code", eq(100, "TEN", 90))
check("an expired code", old)
check("a total of exactly 20", eq(20, "TEN", 18))
check("a total below 20", eq(19, "TEN", 19))
check("no code", eq(50, "", 50))
end()
`;
const change = (find: string, replace: string) => [{ path: 'shop.py', find, replace }];
const specifyAnswer = () => ({
  request: 'I need discount codes.', context: '`price(total, code)`', rules: ['TEN takes 10% off', 'OLD is expired: ValueError', 'Totals below 20 get no discount'],
  starter_files: f(STARTER), reference_solution: f(CORRECT), hidden_test_files: f(hidden, 'hidden.py'),
  wrong_versions: [
    { mistake: 'takes 20% off', rule: 1, edits: change('total // 10', 'total // 5') },
    { mistake: 'accepts expired codes', rule: 2, edits: change('raise ValueError("expired")', 'return total') },
    { mistake: 'no minimum', rule: 3, edits: change('total < 20', 'total < 0') },
  ],
});
const reviewAnswer = () => ({
  request: '1. TEN takes 10% off\n2. OLD fails\n3. Totals below 20 pay all', ai_summary: 'Done. All tests pass.',
  original_files: f('def price(total, code):\n    return total\n'), changed_files: f(CORRECT), hidden_test_files: f(hidden, 'hidden.py'),
  visible_tests: 'import unittest\nfrom shop import price\n\nclass T(unittest.TestCase):\n    def test_ten(self):\n        self.assertEqual(price(100, "TEN"), 90)\n',
  mistakes: [
    { description: 'expired codes are ignored', edits: change('raise ValueError("expired")', 'return total') },
    { description: 'a total of 20 gets no discount', edits: change('total < 20', 'total <= 20') },
  ],
});

interface FakeAnswers { specifyAnswers?: object[]; reviewAnswers?: object[]; build?: (spec: string) => string; review?: object; correction?: object }
/** A fake AI. The one that builds is only right if the spec mentions "expired". */
function fakeAI({ specifyAnswers = [], reviewAnswers = [], build, review, correction }: FakeAnswers = {}) {
  const queries: Query[] = [];
  return {
    queries,
    ask: async (c: Query) => {
      queries.push(c);
      const e = JSON.stringify(c.schema);
      if (e.includes('unstated')) { return { unstated: [] }; }
      if (e.includes('ai_summary')) { return reviewAnswers.shift() ?? reviewAnswer(); }
      if (e.includes('wrong_versions')) { return specifyAnswers.shift() ?? specifyAnswer(); }
      if (e.includes('assumptions')) {
        const code = build?.(c.message) ?? (c.message.includes('expired') ? CORRECT : CORRECT.replace('raise ValueError("expired")', 'return total'));
        return { files: [...f(code), { path: '../outside.py', content: 'x' }], assumptions: ['Codes never expire'] };
      }
      if (e.includes('gaps')) { return review ?? { strengths: [], suggestions: [], gaps: [], question: 'Why?' }; }
      return correction;
    },
  };
}

test('creates a specify exercise and proves that the request alone is not enough', async () => {
  const ai = fakeAI();
  const d = await createDirect(ai.ask, assignment(0)) as SpecifyExercise;
  assert.equal(d.kind, 'specify');
  assert.equal(ai.queries.filter((c) => JSON.stringify(c.schema).includes('assumptions')).length, 2);
});

test('sends specify exercises with problems back to the AI', async () => {
  const withPatch = (c: object) => ({ ...specifyAnswer(), ...c });
  const cases: [object, RegExp][] = [
    [withPatch({ wrong_versions: specifyAnswer().wrong_versions.slice(1) }), /no wrong version for rule 1/],
    [withPatch({ wrong_versions: specifyAnswer().wrong_versions.map((v) => ({ ...v, edits: change('nothing', '') })) }), /exactly once/],
    [withPatch({ starter_files: f(CORRECT) }), /already pass all/],
    [withPatch({ reference_solution: f(CORRECT.replace('"TEN"', '"ONE"')) }), /reference solution does not pass/],
    [withPatch({ hidden_test_files: f(hidden, 'harness.py') }), /not allowed/],
  ];
  await Promise.all(cases.map(async ([bad, problem]) => {
    const ai = fakeAI({ specifyAnswers: [bad] });
    await createDirect(ai.ask, assignment(0));
    assert.match(ai.queries[1].message, problem);
  }));
  let times = 0;
  const guesser = fakeAI({ build: () => (times++ < 2 ? CORRECT : undefined!) });
  await createDirect(guesser.ask, assignment(0));
  assert.ok(guesser.queries.some((c) => /guessed every rule/.test(c.message)));
  await assert.rejects(createDirect(fakeAI({ build: () => STARTER }).ask, assignment(0)), /Try again/);
});

test('creates review exercises and sends back those with problems', async () => {
  const d = await createDirect(fakeAI().ask, assignment(1)) as ReviewExercise;
  assert.equal(d.errors.length, 2);
  const withPatch = (c: object) => ({ ...reviewAnswer(), ...c });
  const [one, two] = reviewAnswer().mistakes;
  const cases: [object, RegExp][] = [
    [withPatch({ mistakes: [one] }), /2 or 3 mistakes/],
    [withPatch({ mistakes: [one, one] }), /cannot be applied together/],
    [withPatch({ mistakes: [one, { description: 'harmless', edits: change('total // 10', 'total // 10 + 0') }] }), /do not catch this wrong version: harmless/],
    [withPatch({ mistakes: [{ description: 'visible', edits: change('total // 10', 'total // 5') }, two] }), /must also pass with all the mistakes/],
    [withPatch({ original_files: f(CORRECT) }), /change is not needed/],
    [withPatch({ mistakes: [two, { description: 'masked', edits: change('total // 10', '(total // 10 if total > 50 else 0)') }] }), /Another mistake hides this one.*masked/],
    [withPatch({ hidden_test_files: f(hidden, 'test_project.py') }), /not allowed/],
  ];
  await Promise.all(cases.map(async ([bad, problem]) => {
    const ai = fakeAI({ reviewAnswers: [bad] });
    await createDirect(ai.ask, assignment(1));
    assert.match(ai.queries[1].message, problem);
  }));
});

test('knows on which lines the changes end up', () => {
  const c = (find: string, replace: string) => ({ filePath: 'a', find, replace });
  const r = applyWithLines({ a: '1\n2\n3\n4\n' }, [[c('4', 'x')], [c('2\n', 'a\nb\nc\n')], [c('3', '')]]);
  assert.equal(r.files.a, '1\na\nb\nc\n\nx\n');
  assert.deepEqual(r.lines.map((l) => [l[0].from, l[0].to]), [[6, 6], [2, 4], [5, 5]]);
  assert.throws(() => applyWithLines({ a: 'abc' }, [[c('ab', '')], [c('bc', '')]]), /same place/);
});

const language = { name: 'Python', folder: PYTHON };
test('builds only from the spec and tells luck from success', async () => {
  const d = await createDirect(fakeAI().ask, assignment(0)) as SpecifyExercise;
  await assert.rejects(tryBuild(fakeAI().ask, d, STARTER_SPEC, [], language), /Write your spec/);

  const ai = fakeAI();
  const ok = await tryBuild(ai.ask, d, 'expired codes fail', [], language);
  assert.ok(ok.attempt.works && ok.attempt.question);
  assert.deepEqual(Object.keys(ok.code), ['shop.py']);
  // The one that builds does not see the rules, the tests or the conversation
  assert.doesNotMatch(ai.queries[0].message, /10% off|harness|discount codes/);

  const bad = (await tryBuild(fakeAI().ask, d, 'codes', [], language)).attempt;
  assert.deepEqual(bad.cases.filter((c) => !c.passes), [{ name: 'an expired code', passes: false }]);
  assert.equal(bad.question, undefined);

  const review = { strengths: [], suggestions: [], question: 'Why?', gaps: [{ rule: 2, problem: 'p', hint: 'h' }, { rule: 9, problem: 'invented', hint: '' }] };
  const luck = (await tryBuild(fakeAI({ review }).ask, d, 'expired', [], language)).attempt;
  assert.ok(luck.works);
  assert.deepEqual([luck.gaps.length, luck.question], [1, undefined]);
  const broken = (await tryBuild(fakeAI({ build: () => 'def (' }).ask, d, 'x', [], language)).attempt;
  assert.deepEqual([broken.compiles, broken.works, broken.question], [false, false, undefined]);
});

test('judges a review: counts what was found and does not judge accepted findings again', async () => {
  const d = await createDirect(fakeAI().ask, assignment(1)) as ReviewExercise;
  const h = (text: string): Finding => ({ file: 'shop.py', line: 3, text });
  const judgmentFor = (...v: [string, number | null][]) => ({ findings: v.map(([verdict, mistake], i) => ({ number: i + 1, verdict, mistake, comment: 'c' })), hint: 'hint', question: 'q?' });
  const one = await judgeReview(fakeAI({ correction: judgmentFor(['planted', 1], ['not_a_problem', null]) }).ask, d, [h('a'), h('b')], 'Python');
  assert.deepEqual([one.remaining, one.hint, one.question], [1, 'hint', undefined]);
  assert.deepEqual(one.findings.map((x) => x.judgment), ['found', 'not-a-problem']);

  const ai = fakeAI({ correction: judgmentFor(['planted', 2]) });
  const all = await judgeReview(ai.ask, d, [one.findings[0], h('c')], 'Python');
  assert.deepEqual([all.remaining, all.question], [0, 'q?']);
  assert.match(ai.queries[0].message, /1\. shop\.py, line 3: c/);
  assert.match(ai.queries[0].message, /expired codes are ignored \(shop\.py, lines 3-3\)/);

  // Even with everything found, a false claim is still not valid
  const falseClaim = await judgeReview(fakeAI({ correction: judgmentFor(['not_a_problem', null]) }).ask, d, [...all.findings, h('d')], 'Python');
  assert.deepEqual([falseClaim.remaining, falseClaim.question], [0, undefined]);
  await assert.rejects(judgeReview(fakeAI({ correction: judgmentFor() }).ask, d, [h('a')], 'Python'), /did not read all/);

  assert.match(findingProblem(d, { ...h('x'), line: 99 })!, /from 1 to 8/);
  assert.match(findingProblem(d, { ...h('x'), file: '../x' })!, /changed files/);
  assert.match(findingProblem(d, h(' '))!, /what goes wrong/);
  assert.equal(findingProblem(d, h('x')), undefined);
});

test('saves the exercises without showing what is hidden', async () => {
  const course: Course = { folder: await fs.mkdtemp(path.join(root, 'c-')), profile: { topic: 't', turns: [] }, plan, created: {} };
  assert.deepEqual(nextPositions(course, 5), [0, 1]);
  const tests = await fs.mkdtemp(path.join(root, 't-'));
  for (const n of [0, 1]) {
    course.created[n] = await saveDirect(course, n, await createDirect(fakeAI().ask, assignment(n)), PYTHON, tests);
  }
  assert.equal(projectReady(course, () => true), true);
  const listFiles = async (n: number) => (await fs.readdir(course.created[n].folder, { recursive: true })).sort();
  assert.deepEqual(await listFiles(0), ['README.md', 'SPEC.md', 'exercise.json', 'start', 'start/shop.py']);
  assert.deepEqual(await listFiles(1), ['README.md', 'after', 'after/shop.py', 'after/test_project.py', 'before', 'before/shop.py', 'exercise.json']);
  const read = (n: number, filePath: string) => fs.readFile(path.join(course.created[n].folder, filePath), 'utf8');
  assert.doesNotMatch(await read(0, 'README.md') + await read(0, 'exercise.json'), /expired|10%/);
  assert.doesNotMatch(await read(1, 'README.md') + await read(1, 'exercise.json'), /are ignored|gets no discount/);
  assert.match(await read(1, 'after/shop.py'), /total <= 20/);
  assert.equal(readExercise(await read(1, 'exercise.json')).kind, 'review');
  assert.throws(() => readExercise(JSON.stringify({ ...JSON.parse('{"id":"x","title":"X","language":"go","minutes":1,"goals":["a"],"criteria":["b"]}'), mode: 'you-direct' })), /kind/);
  assert.equal((await readDirect(path.join(tests, course.created[0].id))).kind, 'specify');
});

test('the pages escape the texts and show each moment', async () => {
  const e = await createDirect(fakeAI().ask, assignment(0)) as SpecifyExercise;
  const r = await createDirect(fakeAI().ask, assignment(1)) as ReviewExercise;
  const attempt = { spec: 's', assumptions: ['<i>'], compiles: true, cases: [{ name: 'a <b>', passes: true }], works: true, strengths: [], gaps: [{ problem: 'p', hint: 'h' }], suggestions: [] };
  const lucky = directPage('X', e, { kind: 'specify', conversation: [{ question: '<script>', answer: 'No `x`' }], attempt }, false, 'n');
  assert.match(lucky, /partly by luck/);
  assert.match(lucky, /&lt;script&gt;/);
  assert.doesNotMatch(lucky, /10% off|data-action="reply"/);
  const h: Finding = { file: 'shop.py', line: 3, text: '<x>' };
  const incomplete = directPage('X', r, { kind: 'review', findings: [{ ...h, judgment: 'found', error: 0, comment: 'c' }, h], correction: { remaining: 1, hint: 'look' } }, false, 'n');
  assert.match(incomplete, /is 1 more mistake/);
  assert.equal(incomplete.split('data-action="remove"').length, 2);
  assert.doesNotMatch(incomplete, /expired codes are ignored|gets no discount/);
  const finished = directPage('X', r, { kind: 'review', findings: [{ ...h, judgment: 'found' }], correction: { remaining: 0, question: 'q' }, answer: 'r', verdict: { accepted: true, comment: 'ok' } }, true, 'n');
  assert.match(finished, /Exercise completed/);
  assert.doesNotMatch(finished, /<form/);
  assert.match(coursePage({ kind: 'course', plan, created: {}, upcoming: 2 }, 'n'), /you direct an AI/);
});

test('the final explanation knows that the student did not program', async () => {
  const d = await createDirect(fakeAI().ask, assignment(1)) as ReviewExercise;
  let system = '';
  await judgeExplanation(async (c) => { system = c.system; return { accepted: true, feedback: '' }; }, {
    exercise: { id: 'x', title: 'X', language: 'python', mode: 'you-direct', kind: 'review', minutes: 1, goals: ['a'], criteria: ['b'] },
    language: 'Python', ...forExplanation(d),
  }, 'q', 'a');
  assert.match(system, /reviewed a change made by an AI in Python/);
  assert.doesNotMatch(system, /solved an exercise|\{language\}/);
  assert.match(withMistakes(d).files['shop.py'], /<= 20/);
});
