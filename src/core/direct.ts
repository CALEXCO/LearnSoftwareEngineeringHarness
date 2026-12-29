import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { AskAI } from './ai';
import { Files, FileList, formatFiles } from './files';
import { files } from './generator';
import { compose, object, optional, text, texts } from './messages';
import { Code } from './teacher';
import { Change, withWorkshop, Version } from './project';
import { prompt } from './prompts';

// Exercises in which an AI writes the code and the student is responsible for it.
// - Specify: the student asks a client, writes SPEC.md, and another AI programs seeing only that.
// - Review: the student finds the mistakes in a change made by an AI, planted on purpose.

export interface SpecifyExercise {
  kind: 'specify';
  /** What the client asks for, incomplete on purpose */
  request: string;
  /** What already exists and what it is called, in Markdown */
  context: string;
  /** What the client knows and the student has to find out */
  rules: string[];
  starter: Files;
  solution: Files;
  tests: Files;
  versions: Version[];
}

export interface PlantedMistake { error: string; changes: Change[] }

export interface ReviewExercise {
  kind: 'review';
  /** What the AI was asked to do, complete, in Markdown */
  request: string;
  /** What the AI says about its change */
  summary: string;
  before: Files;
  correct: Files;
  /** The tests that come with the change: they pass, but do not catch the mistakes */
  visibleTests: Files;
  tests: Files;
  errors: PlantedMistake[];
}

export type DirectExercise = SpecifyExercise | ReviewExercise;

export const DIRECT_DATA_FILE = 'direct.json';
export const SPEC_FILE = 'SPEC.md';
/** Where the AI's build is saved, so that the student can read it */
export const BUILD_FOLDER = 'build';
export const BEFORE = 'before';
export const AFTER = 'after';

export const STARTER_SPEC = `# Spec

## Goal

## Rules

## Examples
`;

export const readDirect = async (folder: string) =>
  JSON.parse(await fs.readFile(path.join(folder, DIRECT_DATA_FILE), 'utf8')) as DirectExercise;

/** What the student receives in their folder. */
export function starterFolder(title: string, d: DirectExercise): Files {
  const inFolder = (name: string, f: Files) => Object.fromEntries(Object.entries(f).map(([filePath, c]) => [`${name}/${filePath}`, c]));
  if (d.kind === 'specify') {
    return { 'README.md': specifyStatement(title, d), [SPEC_FILE]: STARTER_SPEC, ...inFolder('start', d.starter) };
  }
  return {
    'README.md': reviewStatement(title, d), ...inFolder(BEFORE, d.before),
    ...inFolder(AFTER, { ...withMistakes(d).files, ...d.visibleTests }),
  };
}

const specifyStatement = (title: string, d: SpecifyExercise) => `# ${title}

## Your client says

${d.request.split('\n').map((l) => `> ${l}`).join('\n')}

## What already exists

${d.context}

The code is in \`start/\`. Do not write the solution: an AI will do it.

## What you do

1. Ask the client about everything that the request does not say. The client answers only what you ask.
2. Write the spec in \`${SPEC_FILE}\`.
3. Press **Build**. An AI writes the code. It sees only your spec and the code in \`start/\`.
4. If something is wrong, fix the spec, not the code, and build again.

You do not need to say how to write the code. Say what it must do, so that nobody has to guess.
`;

const reviewStatement = (title: string, d: ReviewExercise) => `# ${title}

## What was asked

${d.request}

## What the AI says about its change

${d.summary.split('\n').map((l) => `> ${l}`).join('\n')}

## What you do

The code before the change is in \`${BEFORE}/\`, and the code after it is in \`${AFTER}/\`. The AI's tests pass, but the change has mistakes.

1. Read the change and compare it with what was asked.
2. For each mistake, write the file, the line, and what goes wrong.
3. Send your review.

Do not edit the code: the line numbers must stay the same. You can run it.
`;

/** Applies changes at once. Also returns the lines where each one ends up. Throws an error if they do not fit. */
export function applyWithLines(base: Files, groups: Change[][]): { files: Files; lines: { file: string; from: number; to: number }[][] } {
  const r = { ...base };
  const lines: { file: string; from: number; to: number }[][] = groups.map(() => []);
  const all = groups.flatMap((g, group) => g.map((c) => ({ ...c, group })));
  for (const filePath of new Set(all.map((c) => c.filePath))) {
    if (!Object.hasOwn(base, filePath)) { throw new Error(`the file "${filePath}" does not exist`); }
    const original = base[filePath];
    const own = all.filter((c) => c.filePath === filePath).map((c) => {
      const times = c.find ? original.split(c.find).length - 1 : 0;
      if (times !== 1) { throw new Error(`"find" must appear exactly once in ${filePath}, but it appears ${times} times:\n${c.find}`); }
      return { ...c, start: original.indexOf(c.find) };
    }).sort((a, b) => a.start - b.start);
    let result = '';
    let consumed = 0;
    for (const c of own) {
      if (c.start < consumed) { throw new Error(`two edits touch the same place in ${filePath}`); }
      result += original.slice(consumed, c.start);
      const from = result.split('\n').length;
      result += c.replace;
      lines[c.group].push({ file: filePath, from, to: Math.max(from, result.split('\n').length - (c.replace.endsWith('\n') ? 1 : 0)) });
      consumed = c.start + c.find.length;
    }
    r[filePath] = result + original.slice(consumed);
  }
  return { files: r, lines };
}

/** The change as the student receives it, with all the mistakes. */
export const withMistakes = (d: Pick<ReviewExercise, 'correct' | 'errors'>) => applyWithLines(d.correct, d.errors.map((e) => e.changes));

// ── Specify ─────────────────────────────────────────────────────────────────

export interface Exchange { question: string; answer: string }

export async function askClient(
  ask: AskAI, d: SpecifyExercise, conversation: Exchange[], question: string, signal?: AbortSignal,
): Promise<string> {
  const r = await ask({
    system: prompt('client/answer'), schema: object({ answer: text }), signal,
    message: compose({
      your_request: d.request, what_exists: d.context, your_rules: d.rules.map((x) => `- ${x}`).join('\n'),
      conversation: showConversation(conversation), new_question: question,
    }),
  }) as { answer: string };
  return r.answer;
}

const showConversation = (c: Exchange[]) => c.map((x) => `Student: ${x.question}\nClient: ${x.answer}`).join('\n\n') || '(nothing yet)';

/** An AI programs seeing only the spec and the starter code. */
export async function buildFromSpec(
  ask: AskAI, spec: string, starter: Files, language: string, signal?: AbortSignal,
): Promise<{ code: Files; assumptions: string[] }> {
  const r = await ask({
    system: prompt('builder/build', { language }), signal, timeout: 300_000,
    schema: object({ files, assumptions: texts }),
    message: compose({ spec, existing_files: formatFiles(starter) }),
  }) as { files: FileList; assumptions: string[] };
  // Only the files that already existed count
  const own = Object.fromEntries(r.files.filter((f) => Object.hasOwn(starter, f.path)).map((f) => [f.path, f.content]));
  return { code: { ...starter, ...own }, assumptions: r.assumptions };
}

export interface Gap { problem: string; hint: string }

export interface Attempt {
  /** The spec that was built */
  spec: string;
  assumptions: string[];
  compiles: boolean;
  cases: { name: string; passes: boolean }[];
  works: boolean;
  strengths: string[];
  gaps: Gap[];
  suggestions: string[];
  /** Only if everything is right */
  question?: string;
}

const SPEC_REVIEW_SCHEMA = object({
  strengths: texts, suggestions: texts, question: text,
  gaps: { type: 'array', items: object({ rule: { type: 'integer' }, problem: text, hint: text }) },
});

/** Builds from the spec, runs the hidden tests and compares the spec with what the client wanted. */
export async function tryBuild(
  ask: AskAI, d: SpecifyExercise, spec: string, conversation: Exchange[],
  language: { name: string; folder: string }, signal?: AbortSignal,
): Promise<{ attempt: Attempt; code: Files }> {
  if (!spec.trim() || spec.trim() === STARTER_SPEC.trim()) { throw new Error(`Write your spec in ${SPEC_FILE} first.`); }
  const { code, assumptions } = await buildFromSpec(ask, spec, d.starter, language.name, signal);
  const e = await withWorkshop(language.folder, signal, ({ withHiddenTests }) => withHiddenTests(code, d.tests));
  const cases = e.kind === 'ran' ? e.cases.map(({ name, passes }) => ({ name, passes })) : [];
  const works = e.kind === 'ran' && e.allPass;
  const r = await ask({
    system: prompt('teacher/review-spec'), schema: SPEC_REVIEW_SCHEMA, signal,
    message: compose({
      client_request: d.request, what_exists: d.context,
      client_rules: d.rules.map((x, i) => `${i + 1}. ${x}`).join('\n'),
      conversation: showConversation(conversation), student_spec: spec,
      ai_assumptions: assumptions.map((s) => `- ${s}`).join('\n') || '(none)',
      test_results: cases.map((c) => `${c.passes ? 'PASS' : 'FAIL'} ${c.name}`).join('\n') || 'The code of the AI did not run.',
    }),
  }) as { strengths: string[]; suggestions: string[]; question: string; gaps: { rule: number; problem: string; hint: string }[] };
  const gaps = r.gaps.filter((g) => d.rules[g.rule - 1]).map((g) => ({ problem: g.problem, hint: g.hint }));
  return {
    code,
    attempt: {
      spec, assumptions, cases, works, compiles: e.kind !== 'does-not-compile', gaps,
      strengths: r.strengths, suggestions: r.suggestions,
      question: works && gaps.length === 0 ? r.question : undefined,
    },
  };
}

// ── Review ──────────────────────────────────────────────────────────────────

/** found: it is a planted mistake. other: it is a real problem that was not planned */
export type Judgment = 'found' | 'other' | 'incomplete' | 'not-a-problem';

export interface Finding {
  file: string;
  line: number;
  text: string;
  judgment?: Judgment;
  /** The planted mistake that it found */
  error?: number;
  comment?: string;
}

export interface Correction {
  findings: Finding[];
  remaining: number;
  /** Help to find what is missing */
  hint?: string;
  question?: string;
}

const CORRECTION_SCHEMA = object({
  findings: {
    type: 'array',
    items: object({
      number: { type: 'integer' }, mistake: optional({ type: 'integer' }), comment: text,
      verdict: { type: 'string', enum: ['planted', 'incomplete', 'other_real_problem', 'not_a_problem'] },
    }),
  },
  hint: optional(text), question: text,
});
const JUDGMENTS: Record<string, Judgment> = {
  planted: 'found', incomplete: 'incomplete', other_real_problem: 'other', not_a_problem: 'not-a-problem',
};

export const isRight = (h: Finding) => h.judgment === 'found' || h.judgment === 'other';

/** Judges the new findings. Those already accepted are not judged again. */
export async function judgeReview(
  ask: AskAI, d: ReviewExercise, findings: Finding[], language: string, previousHint?: string, signal?: AbortSignal,
): Promise<Correction> {
  const { files: code, lines } = withMistakes(d);
  const newFindings = findings.filter((h) => !isRight(h));
  const alreadyFound = findings.filter(isRight);
  const r = await ask({
    system: prompt('teacher/judge-correction', { language }), schema: CORRECTION_SCHEMA, signal,
    message: compose({
      what_was_asked: d.request, changed_code: withLineNumbers(code),
      planted_mistakes: d.errors.map((e, i) => `${i + 1}. ${e.error} (${lines[i].map((l) => `${l.file}, lines ${l.from}-${l.to}`).join('; ')})`).join('\n'),
      already_found: alreadyFound.flatMap((h) => (h.error === undefined ? [] : [h.error + 1])).join(', ') || '(none)',
      new_findings: newFindings.map((h, i) => `${i + 1}. ${h.file}, line ${h.line}: ${h.text}`).join('\n') || '(none)',
      previous_hint: previousHint ?? '(none)',
    }),
  }) as { findings: { number: number; verdict: string; mistake: number | null; comment: string }[]; hint: string | null; question: string };

  const judged = new Map(newFindings.map((h, i) => {
    const x = r.findings.find((f) => f.number === i + 1);
    if (!x) { throw new Error('The teacher did not read all your findings. Try again.'); }
    const error = x.verdict === 'planted' && x.mistake !== null && d.errors[x.mistake - 1] ? x.mistake - 1 : undefined;
    // A hit that does not say which mistake it found cannot be counted
    const judgment = x.verdict === 'planted' && error === undefined ? 'other' : JUDGMENTS[x.verdict];
    return [h, { file: h.file, line: h.line, text: h.text, judgment, error, comment: x.comment } satisfies Finding] as const;
  }));
  const all = findings.map((h) => judged.get(h) ?? h);
  const foundItems = new Set(all.flatMap((h) => (h.error === undefined ? [] : [h.error])));
  const remaining = d.errors.length - foundItems.size;
  return {
    findings: all, remaining,
    hint: remaining > 0 ? r.hint ?? undefined : undefined,
    question: remaining === 0 && all.every(isRight) ? r.question : undefined,
  };
}

const withLineNumbers = (f: Files) => Object.entries(f).map(([filePath, c]) =>
  `File: ${filePath}\n${c.split('\n').map((l, i) => `${i + 1} | ${l}`).join('\n')}`).join('\n\n');

/** Checks a finding before accepting it. Returns the problem, in English. */
export function findingProblem(d: ReviewExercise, { file, line, text: t }: Finding): string | undefined {
  const code = withMistakes(d).files;
  if (!Object.hasOwn(code, file)) { return 'Choose one of the changed files.'; }
  const total = code[file].trimEnd().split('\n').length;
  if (!Number.isInteger(line) || line < 1 || line > total) { return `Write a line number from 1 to ${total}.`; }
  return t.trim() ? undefined : 'Say what goes wrong there.';
}

/** What the teacher is shown when it judges the final explanation. */
export function forExplanation(d: DirectExercise, attempt?: Attempt): { context: string; statement: string; code: Code } {
  return d.kind === 'specify'
    ? {
      context: 'A student wrote a spec, and an AI built a correct program from it.', statement: `${d.request}\n\n${d.context}`,
      code: { [SPEC_FILE]: attempt?.spec ?? '' },
    }
    : {
      context: `A student reviewed a change made by an AI in {language} and found all its mistakes: ${d.errors.map((e) => e.error).join('; ')}.`,
      statement: d.request, code: withMistakes(d).files,
    };
}
