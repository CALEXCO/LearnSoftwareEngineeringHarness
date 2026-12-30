import * as assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { after, before, test } from 'node:test';
import { createProject } from '../core/projectCreator';
import { Course, saveFinalProject, projectReady } from '../core/course';
import { readExercise } from '../core/exercise';
import { Plan } from '../core/interview';
import { isInstalled, readLanguage, runStudentTests, STUDENT_TESTS_TIMEOUT_MS, TestRun } from '../core/evaluator';
import { run } from '../core/process';
import { writeFiles, Files } from '../core/files';
import { projectReport, testsReport } from '../core/report';
import { teacherPage } from '../core/page';
import { coursePage } from '../core/coursePage';
import { readSolution, reviewProject } from '../core/teacher';
import { applyChanges, Stage, evaluateProject, readProject, logicOk, inBatches, judgeWrongPrograms, Project, STARTER_README, StudentTestsResult, testsOk } from '../core/project';

const LANGUAGES = path.join(__dirname, '..', '..', 'languages');
const PYTHON = path.join(LANGUAGES, 'python');
let root: string;
before(async () => { root = await fs.mkdtemp(path.join(os.tmpdir(), 'project-test-')); });
after(() => fs.rm(root, { recursive: true, force: true }));
const folderWith = async (f: Files) => {
  const c = await fs.mkdtemp(path.join(root, 'c-'));
  await writeFiles(c, f);
  return c;
};

// The student's tests, in every language: they pass, fail and do not compile
const sums: Record<string, { code: string; ok: string; tests: Files; test: string; error: [string, string] }> = {
  python: { code: 'sums.py', ok: 'def add(a, b):\n    return a + b\n', test: 'test_project.py', error: ['assertEqual', '(('],
    tests: { 'test_project.py': 'import unittest\nfrom sums import add\nclass T(unittest.TestCase):\n    def test_a(self):\n        self.assertEqual(add(2, 3), 5)\n' } },
  go: { code: 'sums.go', ok: 'package sums\n\nfunc Add(a, b int) int { return a + b }\n', test: 'project_test.go', error: ['Add(2, 3)', 'Missing(2, 3)'],
    tests: { 'project_test.go': 'package sums\n\nimport "testing"\n\nfunc TestA(t *testing.T) {\n\tif got := Add(2, 3); got != 5 {\n\t\tt.Errorf("got %d", got)\n\t}\n}\n' } },
  rust: { code: 'sums.rs', ok: 'pub fn add(a: i32, b: i32) -> i32 { a + b }\n', test: 'tests.rs', error: ['sums::add', 'sums::missing'],
    tests: { 'tests.rs': 'mod sums;\n\n#[test]\nfn a() { assert_eq!(sums::add(2, 3), 5); }\n' } },
  java: { code: 'Sums.java', ok: 'public class Sums { static int add(int a, int b) { return a + b; } }\n', test: 'Tests.java', error: ['Sums.add', 'Sums.missing'],
    tests: { 'Tests.java': 'public class Tests {\n  public static void main(String[] args) {\n    Check.test("a", () -> Check.equal(5, Sums.add(2, 3)));\n  }\n}\n' } },
  c: { code: 'sums.c', ok: 'int add(int a, int b) { return a + b; }\n', test: 'tests.c', error: ['add(2, 3)', 'missing(2, 3)'],
    tests: { 'sums.h': 'int add(int a, int b);\n', 'tests.c': '#include <assert.h>\n#include "sums.h"\n\nint main(void) { assert(add(2, 3) == 5); }\n' } },
  javascript: { code: 'sums.js', ok: 'export const add = (a, b) => a + b;\n', test: 'project.test.js', error: ['equal', '(('],
    tests: { 'project.test.js': 'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { add } from "./sums.js";\n\ntest("a", () => assert.equal(add(2, 3), 5));\n' } },
  typescript: { code: 'sums.ts', ok: 'export const add = (a: number, b: number): number => a + b;\n', test: 'project.test.ts', error: ['add(2, 3)', 'add("2", 3)'],
    tests: { 'project.test.ts': 'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { add } from "./sums.ts";\n\ntest("a", () => assert.equal(add(2, 3), 5));\n' } },
  kubernetes: { code: 'map.yaml', ok: 'apiVersion: v1\nkind: ConfigMap\nmetadata: { name: c }\ndata: { sum: "a + b" }\n', test: 'tests.mjs', error: ['equal', '(('],
    tests: { 'tests.mjs': 'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { find, manifests } from "./kubernetes.mjs";\n\ntest("a", () => assert.equal(find(manifests(), "ConfigMap", "c")?.data.sum, "a + b"));\n' } },
  helm: { code: 'chart/templates/map.yaml', ok: 'apiVersion: v1\nkind: ConfigMap\nmetadata: { name: c }\ndata: { sum: "a + b{{ .Values.x }}" }\n', test: 'tests.mjs', error: ['equal', '(('],
    tests: { 'chart/Chart.yaml': 'apiVersion: v2\nname: c\nversion: 0.1.0\n', 'tests.mjs': 'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { find, render } from "./helm.mjs";\n\ntest("a", () => assert.equal(find(render({ x: 1 }), "ConfigMap", "c")?.data.sum, "a + b1"));\n' } },
  podman: { code: 'Containerfile', ok: 'FROM alpine:3.22\nCMD ["a + b"]\n', test: 'tests.mjs', error: ['deepEqual', '(('],
    tests: { 'tests.mjs': 'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { containerfile } from "./podman.mjs";\n\ntest("a", () => assert.deepEqual(containerfile().at(-1)?.config.cmd, ["a + b"]));\n' } },
  elixir: { code: 'sums.ex', ok: 'defmodule Sums do\n  def add(a, b), do: a + b\nend\n', test: 'project_test.exs', error: ['assert ', 'assert (('],
    tests: { 'project_test.exs': 'ExUnit.start()\n\ndefmodule ProjectTest do\n  use ExUnit.Case\n\n  test "a" do\n    assert Sums.add(2, 3) == 5\n  end\nend\n' } },
};
for (const [language, s] of Object.entries(sums)) {
  test(`${language}: runs the student's tests`, async (t) => {
    if (!await isInstalled(await readLanguage(path.join(LANGUAGES, language)))) { t.skip(`${language} is not installed`); return; }
    const runTests = async (f: Files) => runStudentTests({ folder: await folderWith(f), languageFolder: path.join(LANGUAGES, language) });
    const [ok, bad, broken] = await Promise.all([
      runTests({ [s.code]: s.ok, ...s.tests }),
      runTests({ [s.code]: s.ok.replace('a + b', 'a - b'), ...s.tests }),
      runTests({ [s.code]: s.ok, [s.test]: s.tests[s.test].replace(...s.error) }),
    ]);
    assert.deepEqual([ok.result, bad.result, broken.result], ['pass', 'fail', 'do-not-compile'], JSON.stringify([ok, bad, broken]));
  });
}

test('tells tests that fail from tests that do not finish', async () => {
  const killed = await run(['python3', '-c', 'import os; os.kill(os.getpid(), 9)'], { cwd: root, env: process.env, timeout: 10_000 });
  assert.deepEqual([killed.signal, killed.cutoff], ['SIGKILL', undefined]);

  const runTests = async (body: string) => (await runStudentTests({
    languageFolder: PYTHON, folder: await folderWith({ 'test_project.py': `import os\n${body}\n` }),
  }));
  const runs = await Promise.all([
    'while True: pass', 'while True: print("x" * 1000)', 'os.kill(os.getpid(), 9)', 'os.abort()', 'raise ValueError()',
  ].map(runTests));
  assert.deepEqual(runs.map((r) => r.result), ['did-not-finish', 'did-not-finish', 'did-not-finish', 'fail', 'fail']);
  assert.ok(runs[0].milliseconds >= STUDENT_TESTS_TIMEOUT_MS - 100 && runs[4].milliseconds < STUDENT_TESTS_TIMEOUT_MS);
});

test('judges what the tests prove about each wrong program', async () => {
  type Step = TestRun['result'] | 'error';
  const FAST = 100;
  const SLOW = STUDENT_TESTS_TIMEOUT_MS / 2 + 1;
  // What each try gives, the time with the correct program, the verdict and how many tries there are
  const cases: [Step[], number, string, number][] = [
    [['pass'], FAST, 'missed', 1],
    [['fail'], FAST, 'caught', 1],
    [['do-not-compile'], FAST, 'do-not-compile', 1],
    [['did-not-finish', 'did-not-finish'], FAST, 'caught', 2],
    [['did-not-finish', 'pass'], FAST, 'missed', 2],
    [['did-not-finish', 'fail'], FAST, 'caught', 2],
    [['did-not-finish', 'error'], FAST, 'could-not-run', 2],
    [['did-not-finish'], SLOW, 'too-slow', 1],
    [['fail'], SLOW, 'caught', 1],
    [['error', 'error'], FAST, 'could-not-run', 2],
    [['error', 'pass'], FAST, 'missed', 2],
    [['error', 'did-not-finish'], FAST, 'could-not-run', 2],
    [['error', 'did-not-finish'], SLOW, 'too-slow', 2],
  ];
  for (const [steps, correctMs, verdict, tries] of cases) {
    let n = 0;
    const verdicts = await judgeWrongPrograms(['x'], async () => {
      const result = steps[n++];
      if (result === 'error') { throw new Error('Compiling took too long'); }
      return { result, output: [], milliseconds: 1 };
    }, correctMs);
    assert.deepEqual([verdicts, n], [[verdict], tries], steps.join());
  }
});

test('runs the second tries one at a time and after the others, and stops when it is canceled', async () => {
  const log: string[] = [];
  let running = 0;
  const verdicts = await judgeWrongPrograms(['a', 'b', 'c'], async (p) => {
    const second = log.includes(p);
    log.push(p);
    running++;
    if (second) { assert.equal(running, 1); }
    await new Promise((resolve) => { setTimeout(resolve, 5); });
    running--;
    return { result: p === 'c' ? 'pass' : 'did-not-finish', output: [], milliseconds: 1 };
  }, 1);
  assert.deepEqual([verdicts, log], [['caught', 'caught', 'missed'], ['a', 'b', 'c', 'a', 'b']]);

  const cancel = new AbortController();
  await assert.rejects(judgeWrongPrograms(['a'], async () => {
    cancel.abort();
    throw new Error('Canceled');
  }, 1, cancel.signal), /Canceled/);
});

test('java: the test helper fails when it should', async () => {
  const runTests = async (body: string) => (await runStudentTests({
    languageFolder: path.join(LANGUAGES, 'java'),
    folder: await folderWith({ 'Tests.java': `public class Tests { public static void main(String[] a) { Check.test("x", () -> ${body}); } }` }),
  })).result;
  assert.deepEqual(await Promise.all([
    runTests('Check.fails(IllegalStateException.class, () -> { throw new IllegalStateException(); })'),
    runTests('Check.fails(IllegalStateException.class, () -> { throw new RuntimeException(); })'),
    runTests('Check.fails(IllegalStateException.class, () -> {})'),
    runTests('Check.isTrue("x", false)'),
  ]), ['pass', 'fail', 'fail', 'fail']);
});

// A small project, just as the AI would write it
const plan: Plan = {
  title: 'T', summary: '', language: 'python', weeks: 1, skipped: [],
  units: [{ title: 'U', exercises: [{ title: 'Lists', minutes: 30, goals: ['o'], mode: 'you-code' }, { title: 'Errors', minutes: 30, goals: ['o'], mode: 'you-code' }] }],
  project: { title: 'To-do list', description: 'Tasks', hours: 2 },
};
const SOLUTION = `class Tasks:
    def __init__(self):
        self.titles = []

    def add(self, title):
        if not title:
            raise ValueError("empty")
        if title in self.titles:
            raise ValueError("repeated")
        self.titles.append(title)

    def all(self):
        return list(self.titles)
`;
const STARTER = `class Tasks:
    # TODO: write your solution
    def add(self, title):
        pass

    def all(self):
        pass
`;
const hidden = (extra = '') => `from harness import check, end
from tasks import Tasks


def fails(*titles):
    t = Tasks()
    for x in titles[:-1]:
        t.add(x)
    try:
        t.add(titles[-1])
    except ValueError:
        return
    raise AssertionError(f"add({titles[-1]!r}): expected ValueError")


def adds():
    t = Tasks()
    t.add("b")
    t.add("a")
    if t.all() != ["b", "a"]:
        raise AssertionError(f"expected ['b', 'a'], got {t.all()}")


check("adds in order", adds)
check("rejects empty", lambda: fails(""))
check("rejects repeated", lambda: fails("a", "a"))
${extra}end()
`;
const EXAMPLE = `import unittest

from tasks import Tasks


class ProjectTest(unittest.TestCase):
    def test_starts_empty(self):
        self.assertEqual(Tasks().all(), [])

    # TODO: write your own tests
`;
const f = (content: string, filePath = 'tasks.py') => [{ path: filePath, content }];
const projectAnswer = () => ({
  introduction: 'A list.', public_interface: '`Tasks`', steps: ['Add', 'Tests'],
  rules: [{ text: 'Keeps order.', exercises: [1] }, { text: 'Not empty.', exercises: [2] }, { text: 'Not repeated.', exercises: [1, 2] }],
  starter_files: f(STARTER), starter_tests: EXAMPLE, reference_solution: f(SOLUTION), hidden_test_files: f(hidden(), 'hidden.py'),
  wrong_versions: [
    { mistake: 'new tasks go first', rule: 1, edits: [{ path: 'tasks.py', find: 'self.titles.append(title)', replace: 'self.titles.insert(0, title)' }] },
    { mistake: 'empty titles are allowed', rule: 2, edits: [{ path: 'tasks.py', find: 'if not title:', replace: 'if title is None:' }] },
    { mistake: 'repeated titles are allowed', rule: 3, edits: [{ path: 'tasks.py', find: 'raise ValueError("repeated")', replace: 'pass' }] },
  ],
});
const changeAnswer = () => ({
  change: 'A title of only spaces is also empty.',
  solution_edits: [{ path: 'tasks.py', find: '    def add(self, title):\n', replace: '    def add(self, title):\n        if title.isspace():\n            raise ValueError("empty")\n' }],
  hidden_test_files: f(hidden('check("rejects spaces", lambda: fails("  "))\n'), 'hidden.py'),
});
type FakeAnswers = { project?: object[]; change?: object[]; gaps?: object[] };
function fakeAI({ project = [], change = [], gaps = [] }: FakeAnswers = {}) {
  const messages: string[] = [];
  return {
    messages,
    ask: async ({ schema, message }: { schema: object; message: string }) => {
      messages.push(message);
      const e = JSON.stringify(schema);
      if (e.includes('unstated')) { return gaps.shift() ?? { unstated: [] }; }
      if (e.includes('solution_edits')) { return change.shift() ?? changeAnswer(); }
      return project.shift() ?? projectAnswer();
    },
  };
}
const assignment = { profile: { topic: 't', turns: [] }, plan, languageFolder: PYTHON };

const GOOD_TESTS = `import unittest

from tasks import Tasks


class ProjectTest(unittest.TestCase):
    def rejects(self, *titles):
        t = Tasks()
        for x in titles[:-1]:
            t.add(x)
        with self.assertRaises(ValueError):
            t.add(titles[-1])

    def test_order(self):
        t = Tasks()
        t.add("b")
        t.add("a")
        self.assertEqual(t.all(), ["b", "a"])

    def test_empty(self):
        self.rejects("")

    def test_repeated(self):
        self.rejects("a", "a")
`;

test('creates a checked project', async () => {
  const p = await createProject(fakeAI().ask, assignment);
  assert.deepEqual(Object.keys(p.starter).sort(), ['tasks.py', 'test_project.py']);
  assert.match(p.change.solution['tasks.py'], /isspace/);
});

test('sends projects with problems back to the AI', async () => {
  const withPatch = (c: object) => ({ ...projectAnswer(), ...c });
  const cases: [object, RegExp][] = [
    [withPatch({ rules: projectAnswer().rules.map((r) => ({ ...r, exercises: [1] })) }), /No rule practices exercise 2/],
    [withPatch({ wrong_versions: projectAnswer().wrong_versions.slice(1) }), /no wrong version for rule 1/],
    [withPatch({ wrong_versions: projectAnswer().wrong_versions.map((v) => ({ ...v, edits: [{ path: 'tasks.py', find: 'title', replace: 'x' }] })) }), /exactly once/],
    [withPatch({ wrong_versions: projectAnswer().wrong_versions.map((v) => ({ ...v, edits: [{ path: 'tasks.py', find: 'return list(self.titles)', replace: 'return self.titles[:]' }] })) }), /do not catch this wrong version/],
    [withPatch({ starter_tests: EXAMPLE.replace('[])', '[1])') }), /starter_tests must compile and pass/],
    [withPatch({ starter_tests: GOOD_TESTS }), /already catches most/],
    [withPatch({ wrong_versions: projectAnswer().wrong_versions.map((v) => ({ ...v, edits: [{ path: 'tasks.py', find: 'if not title:', replace: 'if ((:' }] })) }), /starter_tests do not compile with this wrong version/],
    [withPatch({ starter_files: f(SOLUTION) }), /already pass all/],
    [withPatch({ hidden_test_files: f(hidden(), '../hidden.py') }), /not allowed/],
  ];
  await Promise.all(cases.map(async ([bad, problem]) => {
    const ai = fakeAI({ project: [bad] });
    await createProject(ai.ask, assignment);
    assert.match(ai.messages[1], problem);
  }));
});

test('sends changes with problems back to the AI', async () => {
  const withPatch = (c: object) => ({ ...changeAnswer(), ...c });
  const cases: [object, RegExp][] = [
    // The earlier program already follows the new rule
    [withPatch({ hidden_test_files: f(hidden(), 'hidden.py') }), /the new rule is missing/],
    [withPatch({ solution_edits: [] }), /changed solution does not pass/],
    [withPatch({ solution_edits: [{ path: 'tasks.py', find: 'if not title:', replace: 'if not title.strip():' }] }), /cannot be applied/],
  ];
  await Promise.all(cases.map(async ([bad, problem]) => {
    const ai = fakeAI({ change: [bad] });
    await createProject(ai.ask, assignment);
    assert.ok(ai.messages.some((m) => problem.test(m)), String(problem));
  }));
});

test('sends back a change that breaks a wrong version for the example tests', async () => {
  // The line that ends with a backslash is right until the change adds another one after it
  const [first, ...others] = projectAnswer().wrong_versions;
  const project = { ...projectAnswer(), wrong_versions: [
    { ...first, edits: [{ ...first.edits[0], replace: `${first.edits[0].replace} \\` }] }, ...others,
  ] };
  const change = { ...changeAnswer(), solution_edits: [
    ...changeAnswer().solution_edits, { path: 'tasks.py', find: 'append(title)\n', replace: 'append(title)\n        pass\n' },
  ] };
  const ai = fakeAI({ project: [project], change: [change] });
  await createProject(ai.ask, assignment);
  assert.ok(ai.messages.some((m) => /starter_tests do not compile with this wrong version[^]*new tasks go first/.test(m)));
});

test('gives up if it cannot get a reliable project', async () => {
  const bad = Array.from({ length: 9 }, () => ({ ...projectAnswer(), starter_files: f(SOLUTION) }));
  await assert.rejects(createProject(fakeAI({ project: bad }).ask, assignment), /Try again/);
});

test('evaluates the student\'s logic and tests, also after the change', async () => {
  const project = await createProject(fakeAI().ask, assignment);
  const evaluate = async (code: string, tests: string | undefined, stage: Stage = 'initial') => evaluateProject({
    folder: await folderWith({ 'tasks.py': code, ...(tests ? { 'test_project.py': tests } : {}) }), languageFolder: PYTHON, project, stage,
  });
  const CHANGED = project.change.solution['tasks.py'];
  const [ok, weak, noTests, rejecting, usesInternals, broken, badCode, oldTests, newTests] = await Promise.all([
    evaluate(SOLUTION, GOOD_TESTS),
    evaluate(SOLUTION, EXAMPLE),
    evaluate(SOLUTION, undefined),
    evaluate(SOLUTION, GOOD_TESTS.replace('["b", "a"])', '["a", "b"])')),
    evaluate(`${SOLUTION}\n\ndef helper():\n    pass\n`, `from tasks import helper\n${GOOD_TESTS}`),
    evaluate(SOLUTION, 'def ((\n'),
    evaluate(STARTER, GOOD_TESTS),
    evaluate(CHANGED, GOOD_TESTS, 'change'),
    evaluate(CHANGED, `${GOOD_TESTS}\n    def test_spaces(self):\n        self.rejects("  ")\n`, 'change'),
  ]);
  assert.ok(logicOk(ok) && testsOk(ok), projectReport('', ok));
  assert.ok(logicOk(weak) && !testsOk(weak));
  assert.equal(weak.tests.kind === 'ran' && weak.tests.missed.length, 3);
  assert.match(projectReport('', weak), /✗ They miss: empty titles are allowed/);
  assert.equal(noTests.tests.kind, 'missing');
  assert.equal(rejecting.tests.kind, 'reject-correct');
  assert.equal(usesInternals.tests.kind, 'reject-correct');
  assert.equal(broken.tests.kind, 'do-not-compile');
  assert.ok(!logicOk(badCode) && !testsOk(badCode));
  assert.match(projectReport('', badCode), /fail with your own code/);
  assert.deepEqual(oldTests.tests.kind === 'ran' && oldTests.tests.missed, ['the new rule is missing']);
  assert.ok(logicOk(newTests) && testsOk(newTests), projectReport('', newTests));
});

test('catches infinite loops, and does not count or reveal what it could not check', async () => {
  const project = await createProject(fakeAI().ask, assignment);
  const withMistake = (error: string, find: string, replace: string): Project => ({
    ...project, versions: [...project.versions.slice(1), { error, rule: 1, changes: [{ filePath: 'tasks.py', find, replace }] }],
  });
  const evaluate = async (p: Project, code = SOLUTION, tests = GOOD_TESTS) => evaluateProject({
    folder: await folderWith({ 'tasks.py': code, 'test_project.py': tests }), languageFolder: PYTHON, project: p, stage: 'initial',
  });
  const [loop, broken, ownBroken, ownLoop, endless] = await Promise.all([
    evaluate(withMistake('it never ends', 'self.titles.append(title)', 'while True: print("x" * 1000)')),
    evaluate(withMistake('SECRET', 'self.titles.append(title)', 'SECRET_CODE((')),
    evaluate(project, 'def ((\n'),
    evaluate(project, SOLUTION.replace('self.titles.append(title)', 'while True: print("x" * 1000)')),
    evaluate(project, SOLUTION, `${GOOD_TESTS}\n    def test_x(self):\n        while True: print("x" * 1000)\n`),
  ]);
  assert.ok(testsOk(loop), projectReport('', loop));
  assert.match(projectReport('', loop), /✓ They catch: it never ends/);

  assert.deepEqual(broken.tests, {
    kind: 'ran', onTheirs: 'pass', missed: [], inconclusive: { 'do-not-compile': 1 },
    caught: ['empty titles are allowed', 'repeated titles are allowed'],
  });
  assert.ok(logicOk(broken) && !testsOk(broken));
  const messages: string[] = [];
  await reviewProject(async ({ message }) => {
    messages.push(message);
    return { strengths: [], problems: [], suggestions: [], example: null, readme_problems: [], question: null };
  }, {
    exercise: { id: 'x', title: 'X', language: 'python', mode: 'you-code', minutes: 1, goals: ['a'], criteria: ['b'] },
    language: 'Python', statement: 'e', code: { 'tasks.py': SOLUTION }, readme: 'Good',
  }, broken, 'initial');
  for (const text of [projectReport('', broken), messages[0]]) {
    assert.match(text, /\? They do not compile with 1 wrong program/);
    assert.doesNotMatch(text, /SECRET/);
  }

  assert.match(projectReport('', ownBroken), /✗ They do not compile with your own code/);
  assert.match(projectReport('', ownLoop), /✗ They do not finish with your own code/);
  assert.equal(endless.tests.kind, 'do-not-finish');
  assert.match(projectReport('', endless), /do not finish with a correct program/);
  assert.doesNotMatch(projectReport('', endless), /reject a correct program/);
});

test('says why the tests could not be checked, and does not accept them', () => {
  const ran = { kind: 'ran' as const, caught: ['a'], missed: [], inconclusive: {}, onTheirs: 'pass' as const };
  const cases: [StudentTestsResult, string][] = [
    [{ ...ran, inconclusive: { 'do-not-compile': 1 } }, '? They do not compile with 1 wrong program, so it was not checked. Use only what is listed in "What must exist".'],
    [{ ...ran, inconclusive: { 'do-not-compile': 2 } }, '? They do not compile with 2 wrong programs, so they were not checked. Use only what is listed in "What must exist".'],
    [{ ...ran, inconclusive: { 'too-slow': 1 } }, '? They are too slow to check 1 wrong program. Make them faster.'],
    [{ ...ran, inconclusive: { 'too-slow': 2 } }, '? They are too slow to check 2 wrong programs. Make them faster.'],
    [{ ...ran, inconclusive: { 'could-not-run': 1 } }, '? 1 wrong program could not be checked because of a problem on this computer. Evaluate again.'],
    [{ ...ran, inconclusive: { 'could-not-run': 2 } }, '? 2 wrong programs could not be checked because of a problem on this computer. Evaluate again.'],
    [{ ...ran, onTheirs: 'fail' }, '✗ They fail with your own code'],
    [{ ...ran, onTheirs: 'do-not-compile' }, '✗ They do not compile with your own code'],
    [{ ...ran, onTheirs: 'did-not-finish' }, '✗ They do not finish with your own code'],
    [{ ...ran, onTheirs: 'could-not-run' }, '? They could not run with your own code because of a problem on this computer. Evaluate again.'],
    [{ kind: 'do-not-finish' }, '✗ They do not finish with a correct program. Look for a loop that never ends, or a very slow test.'],
  ];
  const logic = { kind: 'ran' as const, cases: [], allPass: true, interrupted: false, stderr: [] };
  assert.ok(testsOk({ logic, tests: ran }));
  for (const [tests, line] of cases) {
    assert.equal(testsReport(tests).at(-1), line);
    assert.ok(!testsOk({ logic, tests }), line);
  }
});

test('does not show lines of the correct solution', async () => {
  const project = await createProject(fakeAI().ask, assignment);
  const r = await evaluateProject({
    folder: await folderWith({ 'tasks.py': SOLUTION, 'test_project.py': `${GOOD_TESTS}\n    def test_x(self):\n        Tasks().add("")\n` }),
    languageFolder: PYTHON, project, stage: 'initial',
  });
  assert.equal(r.tests.kind, 'reject-correct');
  assert.doesNotMatch(projectReport('', r), /raise ValueError\("empty"\)/);
});

test('saves the project without showing what is hidden, and unlocks it at the end', async () => {
  const course: Course = { folder: await folderWith({}), profile: { topic: 't', turns: [] }, plan, created: { 0: { id: 'a', folder: '' } } };
  assert.equal(projectReady(course, () => true), false);
  course.created[1] = { id: 'b', folder: '' };
  assert.equal(projectReady(course, (id) => id === 'a'), false);
  assert.equal(projectReady(course, () => true), true);

  const hiddenIn = await folderWith({});
  const { id, folder } = await saveFinalProject(course, await createProject(fakeAI().ask, assignment), PYTHON, hiddenIn);
  assert.deepEqual((await fs.readdir(folder)).sort(), ['PROJECT.md', 'README.md', 'exercise.json', 'tasks.py', 'test_project.py']);
  const exerciseFile = readExercise(await fs.readFile(path.join(folder, 'exercise.json'), 'utf8'));
  assert.deepEqual([exerciseFile.id, exerciseFile.project], [id, true]);
  const md = await fs.readFile(path.join(folder, 'PROJECT.md'), 'utf8');
  assert.match(md, /1\. Keeps order\. \*\(Lists\)\*/);
  assert.match(md, /python3 -m unittest/);
  assert.doesNotMatch(md, /spaces|empty titles are allowed/);
  assert.equal((await readProject(path.join(hiddenIn, id))).versions.length, 3);
  const solution = await readSolution(folder);
  assert.deepEqual(Object.keys(solution.code), ['tasks.py', 'test_project.py']);
  assert.deepEqual(solution.statements, { 'PROJECT.md': md, 'README.md': STARTER_README });
  assert.deepEqual(Object.keys(solution.fingerprint).sort(), ['PROJECT.md', 'README.md', 'tasks.py', 'test_project.py']);
});

test('the teacher requires the three parts and asks only after the change', async () => {
  const project = await createProject(fakeAI().ask, assignment);
  const evaluation = await evaluateProject({ folder: await folderWith({ 'tasks.py': SOLUTION, 'test_project.py': GOOD_TESTS }), languageFolder: PYTHON, project, stage: 'initial' });
  const submission = { exercise: { id: 'x', title: 'X', language: 'python', mode: 'you-code' as const, minutes: 1, goals: ['a'], criteria: ['b'] }, language: 'Python', statement: 'e', code: { 'tasks.py': SOLUTION } };
  const ai = (readme_problems: string[], question: string | null) => async () =>
    ({ strengths: [], problems: [], suggestions: [], example: null, readme_problems, question });
  const reviewWith = (readme: string, stage: Stage, problems: string[] = [], q: string | null = 'Why?') =>
    reviewProject(ai(problems, q), { ...submission, readme }, evaluation, stage);
  assert.equal((await reviewWith('Good', 'initial')).question, undefined);
  assert.equal((await reviewWith('Good', 'change')).question, 'Why?');
  assert.equal((await reviewWith('Bad', 'change', ['It lies'])).question, undefined);
  assert.equal((await reviewWith(STARTER_README, 'change')).readme!.length, 1);
  await assert.rejects(reviewWith('Good', 'change', [], null), /did not ask/);
});

test('the pages show the project', () => {
  const course = (project: 'locked' | 'ready' | 'completed') => coursePage({ kind: 'course', plan, created: {}, upcoming: 0, project }, 'n');
  assert.match(course('locked'), /Complete all the exercises/);
  assert.doesNotMatch(course('locked'), /data-action="create-project"/);
  assert.match(course('ready'), /data-action="create-project"/);
  assert.match(course('completed'), /data-action="open-project"/);
  const html = teacherPage({
    title: 'P', completed: false, review: { strengths: [], problems: [], suggestions: [], readme: ['Say <how>'] },
    project: { parts: [{ name: 'README', ok: false }], tests: ['✓ They accept a correct program', '✗ They miss: a <b>', '? Not <i>', '    line'], change: 'New `rule`' },
  }, 'n');
  assert.match(html, /One last change/);
  assert.match(html, /a &lt;b&gt;/);
  assert.match(html, /title="Not checked">\?<\/span><p>Not &lt;i&gt;/);
  assert.match(html, /Say &lt;how&gt;/);
});

test('applies changes without interpreting special characters, and in batches', async () => {
  assert.deepEqual(applyChanges({ a: 'x + y' }, [{ filePath: 'a', find: 'x', replace: '$& $1' }]), { a: '$& $1 + y' });
  assert.throws(() => applyChanges({ a: 'xx' }, [{ filePath: 'a', find: 'x', replace: '' }]), /2 times/);
  assert.throws(() => applyChanges({}, [{ filePath: 'toString', find: 'x', replace: '' }]), /does not exist/);
  assert.deepEqual(await inBatches([3, 1, 2], async (n) => n * 2, 2), [6, 2, 4]);
});

test('all languages can run student tests', async () => {
  for (const l of await fs.readdir(LANGUAGES)) { assert.ok((await readLanguage(path.join(LANGUAGES, l))).studentTests, l); }
});
