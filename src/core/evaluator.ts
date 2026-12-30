import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { Cutoff, run, RunResult } from './process';

// This file knows nothing about any language. Each one is described in
// languages/<id>/language.json, and its tests report by printing these lines:
//
//   @@case <name>       a case starts
//   @@pass              the case passes
//   @@fail <message>    the case fails
//   @@end               all of them have run
//
// Anything else in the output was printed by the student's code.

export interface Language {
  name: string;
  /** Succeeds if the language is installed */
  check: string[];
  /** Optional: interpreted languages may not have this step */
  build?: string[];
  run: string[];
  env?: Record<string, string>;
  /** What a course folder needs, such as go.mod: path → content */
  courseFiles?: Record<string, string>;
  studentTests?: StudentTests;
}

/** How to run the tests that the student writes in the final project */
export interface StudentTests {
  file: string;
  build?: string[];
  /** Exits with a code other than 0 if any test fails */
  run: string[];
  /** What the student types in their terminal to run them */
  command: string;
  /** Files of the language that the student also receives */
  helpers: string[];
}

export interface TestCase {
  name: string;
  passes: boolean;
  /** Why it failed, line by line */
  detail: string[];
  /** What the student's code printed during this case */
  output: string[];
}

export type Evaluation =
  | { kind: 'does-not-compile'; errors: string[]; signatureChanged: boolean }
  | { kind: 'does-not-start'; output: string[] }
  /** interrupted: the program died halfway and some cases may not have run */
  | { kind: 'ran'; cases: TestCase[]; allPass: boolean; interrupted: boolean; stderr: string[] };

export interface EvaluationRequest {
  /** The student's solution */
  folder: string;
  languageFolder: string;
  testsFolder: string;
  signal?: AbortSignal;
}

const DESCRIPTION_FILE = 'language.json';
/** Tells the AI how to write exercises in that language */
export const GUIDE_FILE = 'guide.md';
/** They describe the language: they are not part of the tests */
export const NOT_TESTS = new Set([DESCRIPTION_FILE, GUIDE_FILE]);
const BUILD_TIMEOUT_MS = 120_000;
const RUN_TIMEOUT_MS = 5_000;
export const STUDENT_TESTS_TIMEOUT_MS = 10_000;
const NOT_COPIED = new Set(['exercise.json', 'node_modules', 'target', '__pycache__']);

/** Whether a file or folder is part of the student's solution. */
export const isPartOfSolution = (name: string) => !NOT_COPIED.has(name) && !name.startsWith('.');

const nonEmptyLines = (text: string) => text.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.trim());

export async function readLanguage(folder: string): Promise<Language> {
  const { name, check, build, run, env, courseFiles, studentTests } = JSON.parse(await fs.readFile(path.join(folder, DESCRIPTION_FILE), 'utf8')) as Record<string, any>;
  const d: Language = {
    name, check, build, run, env, courseFiles,
    studentTests: studentTests && {
      file: studentTests.file, build: studentTests.build, run: studentTests.run,
      command: studentTests.command, helpers: studentTests.helpers ?? [],
    },
  };
  const isCommand = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every((p) => typeof p === 'string');
  if (typeof d.name !== 'string' || !isCommand(d.run) || !isCommand(d.check) || (d.build && !isCommand(d.build))) {
    throw new Error(`${path.join(folder, DESCRIPTION_FILE)} is not valid`);
  }
  return d;
}

export async function isInstalled({ check }: Language): Promise<boolean> {
  try {
    return (await run(check, { cwd: os.tmpdir(), env: process.env, timeout: 10_000 })).code === 0;
  } catch {
    return false;
  }
}

type Launch = (command: string[], timeout: number) => Promise<RunResult>;

/** Copies the solution and what the language needs to a temporary folder, which is deleted at the end. */
async function inCopy<T>(
  { folder, languageFolder, signal }: Omit<EvaluationRequest, 'testsFolder'>,
  task: (launch: Launch, language: Language, tempFolder: string) => Promise<T>,
): Promise<T> {
  const language = await readLanguage(languageFolder);
  const tempFolder = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'learn-se-')));
  try {
    await fs.cp(folder, tempFolder, {
      recursive: true,
      filter: (source) => source === folder || isPartOfSolution(path.basename(source)),
    });
    // After the solution, so that the student cannot replace them
    await fs.cp(languageFolder, tempFolder, {
      recursive: true, filter: (source) => !NOT_TESTS.has(path.basename(source)),
    });
    return await task((command, timeout) => run(command, {
      cwd: tempFolder, env: { ...process.env, NO_COLOR: '1', ...language.env }, timeout, signal,
    }), language, tempFolder);
  } finally {
    await fs.rm(tempFolder, { recursive: true, force: true });
  }
}

const buildErrors = (r: RunResult) => nonEmptyLines(`${r.stdout}\n${r.stderr}`).filter((l) => !/^# \S+/.test(l));

/** Runs the hidden tests against a solution. */
export function evaluate(request: EvaluationRequest): Promise<Evaluation> {
  return inCopy(request, async (launch, language, tempFolder) => {
    const { testsFolder } = request;
    await fs.cp(testsFolder, tempFolder, { recursive: true });
    if (language.build) {
      const r = await launch(language.build, BUILD_TIMEOUT_MS);
      if (r.cutoff) { throw new Error('Compiling took too long'); }
      if (r.code !== 0) {
        const errors = buildErrors(r);
        const hidden = (await fs.readdir(testsFolder, { recursive: true })).map((f) => path.basename(f));
        return {
          kind: 'does-not-compile',
          errors,
          signatureChanged: errors.some((l) => hidden.some((f) => f.includes('.') && l.includes(f))),
        };
      }
    }
    return parseOutput(await launch(language.run, RUN_TIMEOUT_MS));
  });
}

export interface TestRun {
  /** did-not-finish: it ran out of time, printed too much or the system killed it */
  result: 'pass' | 'fail' | 'do-not-compile' | 'did-not-finish';
  output: string[];
  /** How long the tests ran, without compiling */
  milliseconds: number;
}

/** Runs the tests that the student wrote, which are already in the folder, against the code next to them. */
export function runStudentTests(request: Omit<EvaluationRequest, 'testsFolder'>): Promise<TestRun> {
  return inCopy(request, async (launch, { studentTests: t }): Promise<TestRun> => {
    if (!t) { throw new Error('This language does not support student tests yet.'); }
    if (t.build) {
      const r = await launch(t.build, BUILD_TIMEOUT_MS);
      if (r.cutoff) { throw new Error('Compiling took too long'); }
      if (r.code !== 0) { return { result: 'do-not-compile', output: buildErrors(r), milliseconds: 0 }; }
    }
    const start = performance.now();
    const r = await launch(t.run, STUDENT_TESTS_TIMEOUT_MS);
    const milliseconds = performance.now() - start;
    // The system sends SIGKILL when the memory runs out. A crash or a failed assert sends other signals
    const unfinished = r.cutoff !== undefined || r.signal === 'SIGKILL';
    const output = [...(unfinished ? ['the tests did not finish'] : []), ...nonEmptyLines(`${r.stdout}\n${r.stderr}`)];
    return { result: unfinished ? 'did-not-finish' : r.code === 0 ? 'pass' : 'fail', output, milliseconds };
  });
}

/** Turns the @@ lines into an evaluation. */
export function parseOutput({ code, stdout, stderr, cutoff }: RunResult): Evaluation {
  const cases: TestCase[] = [];
  let opened: TestCase | undefined;
  let finished = false;
  const stray: string[] = [];

  for (const line of nonEmptyLines(stdout)) {
    const [, keyword, rest] = /^@@(case|pass|fail|end)(?: (.*))?$/.exec(line) ?? [];
    if (keyword === 'case') {
      opened = { name: rest ?? '', passes: false, detail: [], output: [] };
      cases.push(opened);
    } else if (keyword === 'pass' && opened) {
      opened.passes = true;
      opened = undefined;
    } else if (keyword === 'fail' && opened) {
      opened.detail.push(rest ?? '');
      opened = undefined;
    } else if (keyword === 'end') {
      finished = true;
    } else if (!keyword) {
      // After a failure, the lines up to the next case belong to no one
      (opened?.output ?? stray).push(line);
    }
  }

  const cause = cutoffCause(stderr, cutoff);
  const errors = nonEmptyLines(stderr);
  if (cases.length === 0) {
    return { kind: 'does-not-start', output: [...(cause ? [cause] : []), ...stray, ...errors] };
  }
  opened?.detail.push(cause ?? 'your program stopped during this case');
  const interrupted = !finished || code !== 0;
  return {
    kind: 'ran', cases, interrupted, stderr: errors,
    allPass: !interrupted && cases.every((c) => c.passes),
  };
}

function cutoffCause(stderr: string, cutoff?: Cutoff): string | undefined {
  if (cutoff === 'time') {
    return `your code did not finish within ${RUN_TIMEOUT_MS / 1000} seconds. Is there an infinite loop?`;
  }
  if (cutoff === 'output') { return 'your code printed too much. Is there an infinite loop?'; }
  if (/stack overflow|overflowed its stack|goroutine stack exceeds/i.test(stderr)) {
    return 'your code keeps calling itself. Is the base case of the recursion missing?';
  }
  return undefined;
}
