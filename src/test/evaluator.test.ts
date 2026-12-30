import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readExercise } from '../core/exercise';
import { evaluate, isInstalled, readLanguage } from '../core/evaluator';
import { writeFiles } from '../core/files';

const root = path.join(__dirname, '..', '..');
// The cases do not depend on each other: they run at the same time, four by four
// With a language, the case is skipped if that language is not installed
const suite = (name: string, fn: () => Promise<void>, language?: string) => { cases.push([name, fn, language]); };
const cases: [string, () => Promise<void>, string?][] = [];
const installed = async (language: string) => isInstalled(await readLanguage(path.join(LANGUAGES, language)));
const LANGUAGES = path.join(root, 'languages');
const TESTS = path.join(root, 'hidden-tests');
const EXAMPLES = path.join(root, 'examples');

// The id starts with the language: go-01-slices
const request = (id: string, folder: string, signal?: AbortSignal) => ({
  folder, languageFolder: path.join(LANGUAGES, id.split('-')[0]), testsFolder: path.join(TESTS, id), signal,
});

async function withFiles<T>(files: Record<string, string>, use: (folder: string) => Promise<T>): Promise<T> {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'student-'));
  try {
    for (const [name, text] of Object.entries(files)) {
      await fs.writeFile(path.join(folder, name), text);
    }
    return await use(folder);
  } finally {
    await fs.rm(folder, { recursive: true });
  }
}

const SOLUTION_FILES: Record<string, string> = {
  go: 'solution.go', python: 'dictionaries.py', rust: 'borrowing.rs', java: 'BankAccount.java',
  c: 'trim.c', javascript: 'once.js', typescript: 'payments.ts', elixir: 'commands.ex', kubernetes: 'service.yaml', podman: 'Containerfile',
};

const evaluateCode = (id: string, code: string, extra: Record<string, string> = {}) =>
  withFiles({ [SOLUTION_FILES[id.split('-')[0]]]: code, ...extra }, (folder) => evaluate(request(id, folder)));

async function failures(id: string, code: string) {
  const r = await evaluateCode(id, code);
  assert.equal(r.kind, 'ran', JSON.stringify(r));
  assert.ok(r.kind === 'ran');
  const badOnes = r.cases.filter((c) => !c.passes);
  assert.equal(r.allPass, badOnes.length === 0);
  assert.ok(badOnes.every((c) => c.detail.length > 0), 'each failure must explain why');
  return badOnes.map((c) => c.name);
}

const slices = (body: string) => `package slices\nfunc RemoveDuplicates(numbers []int) []int {\n${body}\n}\n`;
const SLICES_GOOD = slices(`
  seen := map[int]bool{}
  var r []int
  for _, n := range numbers { if !seen[n] { seen[n] = true; r = append(r, n) } }
  return r`);

const maps = (body: string) =>
  `package maps\nimport "strings"\nfunc CountWords(text string) map[string]int {\n${body}\n}\n`;

const interfaces = (total: string) => `package interfaces
import "math"
type Shape interface { Area() float64 }
type Rectangle struct { Width, Height float64 }
type Circle struct { Radius float64 }
func (r Rectangle) Area() float64 { return r.Width * r.Height }
func (c Circle) Area() float64 { return math.Pi * c.Radius * c.Radius }
func TotalArea(shapes []Shape) float64 { t := 0.0
  for _, f := range shapes { ${total} }
  return t }
`;

suite('slices: correct solution', async () => {
  assert.deepEqual(await failures('go-01-slices', SLICES_GOOD), []);
});

suite('slices: catches losing the order and modifying the input', async () => {
  const usingSort = `package slices\nimport "slices"\nfunc RemoveDuplicates(n []int) []int { slices.Sort(n); return slices.Compact(n) }\n`;
  const badOnes = await failures('go-01-slices', usingSort);
  assert.ok(badOnes.includes('removes duplicates and keeps the order'));
  assert.ok(badOnes.includes('does not modify the input slice'));
});

suite('slices: a panic makes only the affected cases fail', async () => {
  const badOnes = await failures('go-01-slices', SLICES_GOOD.replace('seen :=', '_ = numbers[0]\n  seen :='));
  assert.deepEqual(badOnes, ['empty slice', 'nil slice']);
});

suite('maps: correct solution', async () => {
  assert.deepEqual(await failures('go-02-maps', maps(
    'r := map[string]int{}; for _, p := range strings.Fields(strings.ToLower(text)) { r[p]++ }; return r')), []);
});

suite('maps: catches Split, uppercase and nil', async () => {
  assert.deepEqual(await failures('go-02-maps', maps(
    'r := map[string]int{}; for _, p := range strings.Split(strings.ToLower(text), " ") { r[p]++ }; return r')), [
    'ignores repeated spaces',
    'a text with only spaces has no words',
    'returns an empty map, not nil, for an empty text',
  ]);
  assert.deepEqual(await failures('go-02-maps', maps(
    'if text == "" { return nil }; r := map[string]int{}; for _, p := range strings.Fields(text) { r[p]++ }; return r')), [
    'is case-insensitive',
    'returns an empty map, not nil, for an empty text',
  ]);
});

suite('interfaces: correct solution', async () => {
  assert.deepEqual(await failures('go-03-interfaces', interfaces('t += f.Area()')), []);
});

suite('interfaces: catches checking for concrete types', async () => {
  assert.deepEqual(await failures('go-03-interfaces', interfaces(
    'switch v := f.(type) { case Rectangle: t += v.Area(); case Circle: t += v.Area() }')),
  ['TotalArea works with a new shape']);
});

suite('all exercises have a language and tests, and their starter code compiles but does not pass', async () => {
  const exerciseFiles = (await fs.readdir(EXAMPLES, { recursive: true })).filter((f) => path.basename(f) === 'exercise.json');
  assert.ok(exerciseFiles.length >= 13);
  for (const exerciseFile of exerciseFiles) {
    const { id, language } = readExercise(await fs.readFile(path.join(EXAMPLES, exerciseFile), 'utf8'));
    if (!await installed(language)) { continue; }
    const r = await evaluate({
      ...request(id, path.join(EXAMPLES, path.dirname(exerciseFile))), languageFolder: path.join(LANGUAGES, language),
    });
    assert.ok(r.kind === 'ran' && !r.interrupted && !r.allPass, `${id}: ${JSON.stringify(r)}`);
  }
});

suite('tells a compile error from a changed signature', async () => {
  const broken = await evaluateCode('go-01-slices', slices('return numberss'));
  assert.ok(broken.kind === 'does-not-compile' && !broken.signatureChanged);
  assert.match(broken.errors.join('\n'), /solution\.go:3.*numberss/);
  const signature = await evaluateCode('go-01-slices', 'package slices\nfunc RemoveDuplicates(n []string) []string { return n }\n');
  assert.ok(signature.kind === 'does-not-compile' && signature.signatureChanged);
});

suite('an infinite loop and infinite recursion are explained', async () => {
  for (const [body, text] of [['for {}', /infinite loop/], ['return RemoveDuplicates(numbers)', /recursion/]] as const) {
    const r = await evaluateCode('go-01-slices', slices(body));
    assert.ok(r.kind === 'ran' && r.interrupted && !r.allPass, JSON.stringify(r));
    assert.match(r.cases.find((c) => !c.passes)!.detail.join(), text);
  }
});

suite('os.Exit(0) does not count as passing', async () => {
  const r = await evaluateCode('go-01-slices', 'package slices\nimport "os"\nfunc RemoveDuplicates(n []int) []int { os.Exit(0); return n }\n');
  assert.ok(!(r.kind === 'ran' && r.allPass));
});

suite('separates what the student prints and ignores their own tests', async () => {
  const r = await evaluateCode('go-01-slices',
    'package slices\nimport "fmt"\nfunc RemoveDuplicates(n []int) []int { fmt.Println("looking", n); return nil }\n',
    { 'my_test.go': 'package slices\nthis does not compile' });
  assert.ok(r.kind === 'ran');
  assert.deepEqual(r.cases[0].output, ['looking [3 1 3 2 1]']);
  assert.equal(r.cases[0].detail.length, 1);
});

suite('can be canceled', async () => {
  const control = new AbortController();
  const evaluation = evaluate(request('go-01-slices', path.join(EXAMPLES, 'go-course', '01-slices'), control.signal));
  setTimeout(() => control.abort(), 30);
  await assert.rejects(evaluation, /canceled|abort/i);
});

const python = (body: string) => `def group_by_length(words):\n${body}\n`;

suite('python: correct solution, typical mistakes and syntax', async () => {
  const id = 'python-01-dictionaries';
  assert.deepEqual(await failures(id, python('  r = {}\n  for w in words: r.setdefault(len(w), []).append(w)\n  return r')), []);
  assert.deepEqual(await failures(id, python('  r = {}\n  for w in sorted(set(words)): r.setdefault(len(w), []).append(w)\n  return r')),
    ['groups words by length', 'keeps the original order', 'keeps repeated words']);
  // A KeyError makes only the cases with words fail
  assert.deepEqual((await failures(id, python('  r = {}\n  for w in words: r[len(w)].append(w)\n  return r'))).includes('empty list'), false);
  assert.equal((await evaluateCode(id, 'def group_by_length(words)\n  return {}\n')).kind, 'does-not-compile');
  assert.equal((await evaluateCode(id, 'def other(words): return {}\n')).kind, 'does-not-start');
});

const rust = (body: string) => `pub fn longest_word(text: &str) -> Option<&str> {\n${body}\n}\n`;

suite('rust: correct solution, typical mistakes and panic', async () => {
  const id = 'rust-01-borrowing';
  assert.deepEqual(await failures(id, rust('text.split_whitespace().rev().max_by_key(|w| w.chars().count())')), []);
  assert.deepEqual(await failures(id, rust('text.split_whitespace().max_by_key(|w| w.len())')),
    ['returns the first word when there is a tie', 'counts characters, not bytes']);
  assert.deepEqual(await failures(id, rust('Some(text.split_whitespace().rev().max_by_key(|w| w.chars().count()).unwrap())')),
    ['empty text', 'only spaces']);
  assert.equal((await evaluateCode(id, rust('Some(String::from(text).as_str())'))).kind, 'does-not-compile');
});

const java = (field: string, withdraw: string) => `public class BankAccount {
  ${field} long balance;
  private void positive(long c) { if (c <= 0) throw new IllegalArgumentException(); }
  public void deposit(long c) { positive(c); balance += c; }
  public void withdraw(long c) { positive(c); ${withdraw} }
  public long getBalance() { return balance; }
}`;

suite('java: correct solution and typical mistakes', async () => {
  const id = 'java-01-encapsulation';
  const ok = 'if (c > balance) throw new IllegalStateException(); balance -= c;';
  assert.deepEqual(await failures(id, java('private', ok)), []);
  assert.deepEqual(await failures(id, java('public', ok)), ['the state is private']);
  assert.ok((await failures(id, java('private static', ok))).includes('two accounts do not share their balance'));
  assert.deepEqual(await failures(id, java('private', 'balance -= c; if (balance < 0) throw new IllegalStateException();')),
    ['rejects withdrawing more than the balance']);
});

const TRIM_H = { 'trim.h': 'char *trim(const char *text);\n' };
const c = (body: string) => `#include "trim.h"\n#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\nchar *trim(const char *text) {\n${body}\n}\n`;
const C_GOOD = `  while (*text == ' ') text++;
  size_t n = strlen(text);
  while (n > 0 && text[n - 1] == ' ') n--;
  char *r = malloc(n + 1);
  memcpy(r, text, n);
  r[n] = '\\0';
  return r;`;

suite('c: correct solution, memory errors and crashes', async () => {
  const id = 'c-01-memory';
  const run = async (body: string) => {
    const r = await evaluateCode(id, c(body), TRIM_H);
    assert.ok(r.kind === 'ran', JSON.stringify(r));
    return { ...r, bad: r.cases.filter((x) => !x.passes) };
  };
  const good = await run(C_GOOD);
  assert.ok(good.allPass, JSON.stringify(good));
  // One byte too few works by luck without the sanitizers
  const short = await run(C_GOOD.replace('n + 1', 'n'));
  assert.ok(short.bad.some((x) => x.name === 'removes the spaces at both ends'));
  assert.match(short.bad[0].detail.join(), /heap-buffer-overflow.*trim\.c/);
  assert.ok(!short.interrupted, 'a crash must not stop the other cases');
  assert.deepEqual((await run(C_GOOD.replace('n > 0 && ', ''))).bad.map((x) => x.name), ['only spaces', 'empty text']);
  assert.match((await run('  return trim(text);')).bad[0].detail.join(), /recursion/);
  assert.match((await run('  int *p = NULL; *p = strlen(text); return NULL;')).bad[0].detail.join(), /null pointer/);
  assert.match((await run('  (void)text; exit(0);')).bad[0].detail.join(), /ended the program/);
  assert.deepEqual((await run(`  printf("looking");\n${C_GOOD}`)).cases[0].output, ['looking']);
  assert.match((await run('  for (;;) puts(text);')).bad[0].detail.join(), /infinite loop/);
  assert.equal((await evaluateCode(id, c('  return missing(text);'), TRIM_H)).kind, 'does-not-compile');
  // Without time to find the lines, it still says what happened
  await withFiles({}, async (languageFolder) => {
    await fs.cp(path.join(LANGUAGES, 'c'), languageFolder, { recursive: true });
    const harness = path.join(languageFolder, 'harness.h');
    await fs.writeFile(harness, `#define HARNESS_LINES_SECONDS 0\n${await fs.readFile(harness, 'utf8')}`);
    for (const [body, text] of [[C_GOOD.replace('n + 1', 'n'), /heap-buffer-overflow$/], ['  return trim(text);', /recursion/]] as const) {
      const r = await withFiles({ 'trim.c': c(body), ...TRIM_H }, (folder) => evaluate({ ...request(id, folder), languageFolder }));
      assert.ok(r.kind === 'ran' && !r.interrupted, JSON.stringify(r));
      assert.match(r.cases[0].detail.join(), text);
    }
  });
  // Their own main and tests do not get in the way
  const own = 'int main(void) { return 0; }\n';
  assert.ok((await evaluateCode(id, c(C_GOOD), { ...TRIM_H, 'main.c': own, 'tests.c': own })).kind === 'ran');
}, 'c');

// A sandbox can stop AddressSanitizer from finding the lines on a Mac. Without PATH it cannot find them either
if (process.platform === 'darwin') {
  suite('c: finds the line of a memory error when AddressSanitizer cannot', async () => {
    await withFiles({}, async (languageFolder) => {
      await fs.cp(path.join(LANGUAGES, 'c'), languageFolder, { recursive: true });
      const description = path.join(languageFolder, 'language.json');
      const language = JSON.parse(await fs.readFile(description, 'utf8'));
      await fs.writeFile(description, JSON.stringify({ ...language, run: ['env', 'PATH=/nonexistent', ...language.run] }));
      const run = async (body: string) => {
        const r = await withFiles({ 'trim.c': c(body), ...TRIM_H }, (folder) => evaluate({ ...request('c-01-memory', folder), languageFolder }));
        assert.ok(r.kind === 'ran' && !r.interrupted, JSON.stringify(r));
        return r.cases;
      };
      const short = await run(C_GOOD.replace('n + 1', 'n'));
      assert.match(short[0].detail.join(), /heap-buffer-overflow trim\.c:\d+ in trim$/);
      assert.ok(short.slice(1).some((x) => x.passes), 'a crash must not stop the other cases');
      const twice = await run('  char *r = malloc(strlen(text) + 1);\n  free(r);\n  free(r);\n  return NULL;');
      assert.match(twice[0].detail.join(), /double-free trim\.c:\d+ in trim$/);
    });
  }, 'c');
}

const js = (body: string) => `export function once(fn) {\n${body}\n}\n`;

suite('javascript: correct solution, typical mistakes and syntax', async () => {
  const id = 'javascript-01-closures';
  const good = '  let done = false; let r;\n  return (...a) => { if (!done) { done = true; r = fn(...a); } return r; };';
  assert.deepEqual(await failures(id, js(good)), []);
  assert.deepEqual(await failures(id, js('  let r;\n  return (...a) => r ??= fn(...a);')), ['does not call twice a function that returns undefined']);
  assert.deepEqual(await failures(id, `let done = false; let r;\n${js(good.replace('let done = false; let r;', ''))}`),
    ['repeats the first result', 'passes all the arguments', 'does not call twice a function that returns undefined', 'two functions do not share their result']);
  assert.equal((await evaluateCode(id, js('  return (;'))).kind, 'does-not-compile');
  assert.equal((await evaluateCode(id, 'export const other = 1;\n')).kind, 'does-not-start');
  const exits = await evaluateCode(id, js('  process.exit(0);'));
  assert.ok(exits.kind === 'ran' && exits.interrupted && !exits.allPass);
  const own = await evaluateCode(id, js(good), { 'project.test.js': 'this does not compile' });
  assert.ok(own.kind === 'ran' && own.allPass);
});

const ts = (body: string, result = 'number') => `export type Payment =
  | { status: "pending" | "paid"; cents: number }
  | { status: "refunded"; cents: number; returnedCents: number };
export function totalReceived(payments: Payment[]): ${result} {\n${body}\n}\n`;

suite('typescript: correct solution, typical mistakes and type errors', async () => {
  const id = 'typescript-01-unions';
  const good = '  let t = 0;\n  for (const p of payments) {\n    if (p.status === "paid") t += p.cents;\n    if (p.status === "refunded") t += p.cents - p.returnedCents;\n  }\n  return t;';
  assert.deepEqual(await failures(id, ts(good)), []);
  assert.deepEqual(await failures(id, ts('  return payments.reduce((t, p) => t + p.cents, 0);')),
    ['ignores the pending payments', 'subtracts what was returned', 'a full refund adds nothing']);
  const narrow = await evaluateCode(id, ts('  return payments.reduce((t, p) => t + p.returnedCents, 0);'));
  assert.ok(narrow.kind === 'does-not-compile' && !narrow.signatureChanged);
  assert.match(narrow.errors.join('\n'), /payments\.ts.*returnedCents/);
  const signature = await evaluateCode(id, ts('  return String(payments);', 'string'));
  assert.ok(signature.kind === 'does-not-compile' && signature.signatureChanged);
  const own = await evaluateCode(id, ts(good), { 'project.test.ts': 'const x: number = "no";' });
  assert.ok(own.kind === 'ran' && own.allPass);
}, 'typescript');

const elixir = (body: string) => `defmodule Commands do\n${body}\nend\n`;

suite('elixir: correct solution, typical mistakes and recursion', async () => {
  const id = 'elixir-01-pattern-matching';
  const good = `  def parse("list"), do: :list
  def parse("add "), do: {:error, :empty_title}
  def parse("add " <> title), do: {:add, title}
  def parse("done " <> n) do
    case Integer.parse(n) do
      {n, ""} -> {:done, n}
      _ -> {:error, :invalid_number}
    end
  end
  def parse(_), do: {:error, :unknown_command}`;
  assert.deepEqual(await failures(id, elixir(good)), []);
  assert.deepEqual(await failures(id, elixir(good.replace('{n, ""}', '{n, _}'))), ['rejects a number followed by letters']);
  assert.deepEqual(await failures(id, elixir(good.replace('  def parse(_), do: {:error, :unknown_command}', ''))), ['rejects an unknown command']);
  // Without any base case, the compiler turns it into a loop, which ends by time
  const endless = await evaluateCode(id, elixir('  def parse(""), do: []\n  def parse(t), do: [t | parse(t)]'));
  assert.ok(endless.kind === 'ran' && !endless.allPass);
  assert.match(endless.cases[0].detail.join(), /recursion/);
  assert.equal((await evaluateCode(id, elixir('  def parse(t), do: missing(t)'))).kind, 'does-not-compile');
  assert.equal((await evaluateCode(id, elixir('  def parse(t, do: t'))).kind, 'does-not-compile');
  const halts = await evaluateCode(id, elixir('  def parse(_), do: System.halt(0)'));
  assert.ok(!(halts.kind === 'ran' && halts.allPass));
}, 'elixir');

const example = async (course: string, file: string) => fs.readFile(path.join(EXAMPLES, course, file), 'utf8');

suite('kubernetes: correct solution, typical mistakes and wrong types', async () => {
  const id = 'kubernetes-01-services';
  const deployment = { 'deployment.yaml': await example('kubernetes-course/01-services', 'deployment.yaml') };
  const service = (selector: string, port: string, kind = 'Service') =>
    `apiVersion: v1\nkind: ${kind}\nmetadata:\n  name: web\nspec:\n  selector: ${selector}\n  ports:\n    - ${port}\n`;
  const both = '{ app: shop, tier: web }';
  const bad = async (text: string) => {
    const r = await evaluateCode(id, text, deployment);
    assert.ok(r.kind === 'ran', JSON.stringify(r));
    return r.cases.filter((x) => !x.passes).map((x) => x.name);
  };
  assert.deepEqual(await bad(service(both, '{ port: 80, targetPort: http }')), []);
  assert.deepEqual(await bad(service(both, '{ port: 80, targetPort: 8080 }')), []);
  assert.deepEqual(await bad(service(both, '{ port: 80 }')), ['sends them to the port of the container']);
  assert.deepEqual(await bad(service('{ app: shop }', '{ port: 80, targetPort: 8080 }')), ['does not choose the pods of another tier or application']);
  for (const [text, error] of [
    [service(both, '{ port: "80" }'), /cannot unmarshal string.*port/], [service(both, '{ port: 80 }', 'Servce'), /no kind "Servce"/],
    ['kind: [', /yaml/],
  ] as const) {
    const r = await evaluateCode(id, text, deployment);
    assert.ok(r.kind === 'does-not-compile' && !r.signatureChanged, JSON.stringify(r));
    assert.match(r.errors.join('\n'), error);
  }
}, 'kubernetes');

suite('kubernetes: reads what kustomize produces', async () => {
  const objects = { 'base/kustomization.yaml': 'resources: [map.yaml]\n', 'base/map.yaml': 'apiVersion: v1\nkind: ConfigMap\nmetadata: { name: c }\ndata: { a: "1" }\n',
    'prod/kustomization.yaml': 'resources: [../base]\nnamePrefix: prod-\npatches:\n  - path: patch.yaml\n', 'prod/patch.yaml': 'apiVersion: v1\nkind: ConfigMap\nmetadata: { name: c }\ndata: { a: "2" }\n' };
  const tests = { 'hidden.mjs': `import { check, end, expect } from './harness.mjs';\nimport { find, manifests } from './kubernetes.mjs';
    check('overlay', () => expect('a', '2', find(manifests('prod'), 'ConfigMap', 'prod-c')?.data.a));\nend();` };
  await withFiles({}, async (root) => {
    const [folder, testsFolder] = [path.join(root, 'code'), path.join(root, 'tests')];
    await writeFiles(folder, objects);
    await writeFiles(testsFolder, tests);
    const r = await evaluate({ folder, testsFolder, languageFolder: path.join(LANGUAGES, 'kubernetes') });
    assert.ok(r.kind === 'ran' && r.allPass, JSON.stringify(r));
  });
}, 'kubernetes');

suite('helm: correct solution, typical mistakes and syntax', async () => {
  const course = 'helm-course/01-values/chart';
  const starter = await example(course, 'templates/deployment.yaml');
  const run = (template: string) => withFiles({}, async (folder) => {
    await writeFiles(path.join(folder, 'chart'), {
      'Chart.yaml': await example(course, 'Chart.yaml'), 'values.yaml': await example(course, 'values.yaml'), 'templates/deployment.yaml': template,
    });
    return evaluate(request('helm-01-values', folder));
  });
  const good = starter.replace('name: web', 'name: {{ .Release.Name }}-web').replace('replicas: 1', 'replicas: {{ .Values.replicas }}')
    .replace('docker.io/library/nginx:latest', '{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}');
  const bad = async (template: string) => {
    const r = await run(template);
    assert.ok(r.kind === 'ran', JSON.stringify(r));
    return r.cases.filter((x) => !x.passes).map((x) => x.name);
  };
  assert.deepEqual(await bad(good), []);
  assert.deepEqual(await bad(good.replace('.Values.replicas', '.Values.replicas | default 2')), ['accepts zero replicas']);
  const noDefault = good.replace(' | default .Chart.AppVersion', '');
  assert.deepEqual(await bad(noDefault.replace(/image: (.*)/, 'image: "$1"')), ['uses the version of the application when there is no tag']);
  // Without quotes, "nginx:" is not valid YAML, and Helm says why
  const invalid = await run(noDefault);
  assert.ok(invalid.kind === 'does-not-compile');
  assert.match(invalid.errors.join('\n'), /mapping values are not allowed/);
  assert.equal((await run(good.replace('{{ .Values.replicas }}', '{{ .Values.replicas '))).kind, 'does-not-compile');
}, 'helm');

suite('podman: correct solution, typical mistakes and format', async () => {
  const id = 'podman-01-stages';
  const extra = { 'main.go': 'package main\n' };
  const good = `FROM docker.io/library/golang:1.24 AS build
WORKDIR /src
COPY main.go .
RUN CGO_ENABLED=0 go build \\
  # a comment does not end the instruction
  -o /out/server main.go

FROM docker.io/library/alpine:3.22
COPY --from=build /out/server /usr/local/bin/
USER 1000
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/server"]
`;
  const bad = async (text: string) => {
    const r = await evaluateCode(id, text, extra);
    assert.ok(r.kind === 'ran', JSON.stringify(r));
    return r.cases.filter((x) => !x.passes).map((x) => x.name);
  };
  assert.deepEqual(await bad(good), []);
  assert.deepEqual(await bad(good.replace('USER 1000\n', '')), ['does not run as root']);
  assert.deepEqual(await bad(good.replace('["/usr/local/bin/server"]', '/usr/local/bin/server')), ['starts the program without a shell']);
  assert.deepEqual(await bad(good.replace('USER 1000\n', '').replace('WORKDIR /src', 'USER 1000\nWORKDIR /src')), ['does not run as root']);
  for (const [text, error] of [
    [good.replace('EXPOSE', 'EXPOSED'), /Containerfile:\d+: unknown instruction/], [good.replace('COPY main.go', 'COPY other.go'), /Containerfile:3: COPY cannot find "other\.go"/],
    ['# nothing\n', /no FROM/],
  ] as const) {
    const r = await evaluateCode(id, text, extra);
    assert.ok(r.kind === 'does-not-compile', JSON.stringify(r));
    assert.match(r.errors.join('\n'), error);
  }
}, 'podman');

suite('podman: reads variables, inherited stages and Quadlet files', async () => {
  const { containerfile, quadlet } = await import(pathToFileURL(path.join(LANGUAGES, 'podman', 'podman.mjs')).href);
  const [base, final] = containerfile(`ARG VERSION=3.13
FROM python:\${VERSION}-slim AS base
ARG PORT=80
ENV PORT=\${PORT} NAME="a b"
WORKDIR /app
CMD ["old"]
FROM base
WORKDIR data
EXPOSE $PORT/tcp 53/udp
LABEL a=1 b="two words"
RUN <<EOF
FROM nothing
EOF
ENTRYPOINT ["run"]
`);
  assert.equal(base.from, 'python:3.13-slim');
  assert.deepEqual(final.config, { env: { PORT: '80', NAME: 'a b' }, labels: { a: '1', b: 'two words' }, ports: ['80', '53/udp'], volumes: [],
    user: undefined, workdir: '/app/data', entrypoint: ['run'], cmd: undefined });
  await withFiles({ 'web.container': '# web\n[Container]\nImage=nginx\nVolume=a:/a\nVolume=b:/b\n' }, async (folder) =>
    assert.deepEqual(quadlet(path.join(folder, 'web.container')), { Container: { Image: ['nginx'], Volume: ['a:/a', 'b:/b'] } }));
});

test('the languages that are tested with JavaScript share the same harness', async () => {
  const [first, ...others] = await Promise.all(['javascript/harness.js', 'kubernetes/harness.mjs', 'helm/harness.mjs', 'podman/harness.mjs']
    .map((f) => fs.readFile(path.join(LANGUAGES, f), 'utf8')));
  for (const other of others) { assert.equal(other, first); }
});

suite('adding a language only needs a folder', async () => {
  await withFiles({ 'language.json': '{ "name": "JavaScript", "check": ["node", "--version"], "run": ["node", "hidden.js"] }' }, (languageFolder) =>
    withFiles({
      'hidden.js': `const { sum } = require('./sum.js');
        console.log('@@case adds'); console.log(sum(2, 2) === 4 ? '@@pass' : '@@fail expected 4'); console.log('@@end');`,
    }, (testsFolder) =>
      withFiles({ 'sum.js': 'exports.sum = (a, b) => a + b;' }, async (folder) => {
        const r = await evaluate({ folder, languageFolder, testsFolder });
        assert.ok(r.kind === 'ran' && r.allPass && r.cases[0].name === 'adds', JSON.stringify(r));
      })));
});

suite('endless printing is cut off and a missing command is explained', async () => {
  const r = await evaluateCode('python-01-dictionaries', python('  while True: print("x" * 1000)'));
  assert.ok(r.kind === 'ran' && !r.allPass);
  assert.match(r.cases[0].detail.join(), /printed too much/);
  await withFiles({ 'language.json': '{ "name": "X", "check": ["x"], "run": ["does-not-exist-x"] }' }, (languageFolder) =>
    assert.rejects(evaluate({ ...request('go-01-slices', languageFolder), languageFolder }), /does-not-exist-x/));
});

describe('evaluator', { concurrency: 4 }, () => {
  for (const [name, fn, language] of cases) {
    test(name, async (t) => {
      if (language && !await installed(language)) { t.skip(`${language} is not installed`); return; }
      await fn();
    });
  }
});
