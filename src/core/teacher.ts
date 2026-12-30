import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { AskAI } from './ai';
import { Exercise } from './exercise';
import { isPartOfSolution, Evaluation } from './evaluator';
import { Files } from './files';
import { compose, object, optional, text, texts } from './messages';
import { report, testsReport } from './report';
import { CHANGE_FILE, STATEMENT_FILE, Stage, ProjectEvaluation, logicOk, STARTER_README, testsOk } from './project';
import { prompt, teacherPrompt } from './prompts';

export interface Problem {
  cause: string;
  file?: string;
  line?: number;
  cases: string[];
  hint: string;
}

export interface Review {
  strengths: string[];
  problems: Problem[];
  suggestions: string[];
  /** The same concept in another problem */
  example?: { explanation: string; code: string };
  /** Only if all the tests pass */
  question?: string;
  /** Only in the project: what the README lacks. Empty if it is right */
  readme?: string[];
}

export interface Verdict {
  accepted: boolean;
  comment: string;
}

/** Relative path → content */
export type Code = Record<string, string>;

export interface Submission {
  exercise: Exercise;
  /** Name of the language for people: "Go" */
  language: string;
  statement: string;
  code: Code;
  /** What the student did, if it was not programming an exercise */
  context?: string;
}

const MAX_CODE_SIZE = 100_000;
const STATEMENT_FILES = new Set(['README.md', STATEMENT_FILE, CHANGE_FILE]);

const DEFAULT_CONTEXT = 'A student solved an exercise in {language} and all the tests pass.';

const REVIEW_FIELDS = {
  strengths: texts,
  problems: {
    type: 'array',
    items: object({
      cause: text,
      file: optional(text),
      line: optional({ type: 'integer' }),
      failed_cases: { ...texts, description: 'Exact names of the failed cases that this cause explains' },
      hint: text,
    }),
  },
  suggestions: texts,
  example: optional(object({ explanation: text, code: { ...text, description: 'Plain code, without Markdown fences' } })),
  question: optional(text),
};
const REVIEW_SCHEMA = object(REVIEW_FIELDS);
const PROJECT_SCHEMA = object({ ...REVIEW_FIELDS, readme_problems: texts });

const EXPLANATION_SCHEMA = object({ feedback: text, accepted: { type: 'boolean' } });

/** Relative path → SHA-256 of its bytes */
export type Fingerprint = Record<string, string>;

/** The student's folder, read once: what the teacher sees and what is compared later are the same. */
export interface Solution {
  /** The text files, without the statement */
  code: Code;
  /** README.md, PROJECT.md and CHANGE.md, if they exist */
  statements: Files;
  /** Every file that the tests receive, also the statement and the binary files */
  fingerprint: Fingerprint;
  /** Bytes, without the statement */
  size: number;
}

export async function readSolution(folder: string): Promise<Solution> {
  const solution: Solution = { code: {}, statements: {}, fingerprint: {}, size: 0 };
  const walk = async (relative: string) => {
    const entries = await fs.readdir(path.join(folder, relative), { withFileTypes: true });
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const filePath = path.join(relative, e.name);
      if (!isPartOfSolution(e.name)) { continue; }
      // The tests would follow it, but the teacher would not see what it points to
      if (e.isSymbolicLink()) { throw new Error(`"${filePath}" is a link. Replace it with the file to evaluate your solution.`); }
      if (e.isDirectory()) { await walk(filePath); continue; }
      if (!e.isFile()) { continue; }
      const bytes = await fs.readFile(path.join(folder, filePath));
      solution.fingerprint[filePath] = createHash('sha256').update(bytes).digest('hex');
      if (STATEMENT_FILES.has(filePath)) { solution.statements[filePath] = bytes.toString('utf8'); continue; }
      solution.size += bytes.length;
      if (!bytes.includes(0)) { solution.code[filePath] = bytes.toString('utf8'); }
    }
  };
  await walk('');
  return solution;
}

export function checkSize({ size }: Solution) {
  if (size > MAX_CODE_SIZE) { throw new Error('The solution is too big for the teacher to review.'); }
}

/** The files that were changed, added or deleted. */
export const changedFiles = (before: Fingerprint, now: Fingerprint) =>
  [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((f) => before[f] !== now[f]).sort();

/** Throws an error, for the student, if the folder is not the one that was reviewed. */
export async function checkUnchanged(folder: string, reviewed: Fingerprint) {
  const changed = changedFiles(reviewed, (await readSolution(folder)).fingerprint);
  if (changed.length > 0) {
    throw new Error(`These files have changed since the review: ${changed.join(', ')}. Undo the changes, or ask the teacher again.`);
  }
}

/**
 * Judges an explanation, which is valid only for the reviewed files. check throws an error if they changed:
 * before judging, to spend nothing, and again before accepting, because they may change meanwhile.
 */
export async function judgeUnchanged(
  check: () => Promise<void>, judge: () => Promise<Verdict | undefined>,
): Promise<Verdict | undefined> {
  await check();
  const verdict = await judge();
  if (verdict?.accepted) { await check(); }
  return verdict;
}

interface TeacherAnswer {
  strengths: string[]; suggestions: string[]; question: string | null;
  problems: { cause: string; file: string | null; line: number | null; failed_cases: string[]; hint: string }[];
  example: { explanation: string; code: string } | null;
}

const previousReview = (previous?: Review): Record<string, string> => (previous && previous.problems.length > 0
  ? { your_previous_review: JSON.stringify(previous.problems.map(({ cause, hint }) => ({ cause, hint }))) }
  : {});

/** Reviews a solution. previous is the last review, to give more specific hints. */
export async function reviewSolution(
  ask: AskAI, submission: Submission, evaluation: Evaluation, previous?: Review, signal?: AbortSignal,
): Promise<Review> {
  const allPass = evaluation.kind === 'ran' && evaluation.allPass;
  const parts = {
    ...submissionParts(submission),
    test_results: `${allPass ? 'ALL TESTS PASS' : 'NOT ALL TESTS PASS'}\n${results(evaluation)}`,
    ...previousReview(previous),
  };
  const r = await ask({
    system: teacherPrompt('review-exercise', { language: submission.language }),
    message: compose(parts), schema: REVIEW_SCHEMA, check: missingExample, signal,
  }) as TeacherAnswer;

  const failed = failedNames(evaluation);
  const review = verified(r, submission.code, failed);
  if (allPass && !review.question) { throw new Error('The teacher did not ask a question. Try again.'); }
  return { ...review, question: allPass ? review.question : undefined };
}

const missingExample = (r: unknown) => ((r as TeacherAnswer).problems.length > 0 && !(r as TeacherAnswer).example
  ? 'There are problems, so "example" cannot be null' : undefined);

const failedNames = (e: Evaluation) => (e.kind === 'ran' ? e.cases.filter((c) => !c.passes).map((c) => c.name) : []);

/** What can be checked is not taken for granted: the cases, the files and the lines. */
function verified(r: TeacherAnswer, code: Code, failed: string[]): Review {
  return {
    strengths: r.strengths,
    problems: r.problems.map((p) => {
      const file = p.file && Object.hasOwn(code, p.file) ? p.file : undefined;
      const exists = file && p.line && p.line >= 1 && p.line <= code[file].split('\n').length;
      return {
        cause: p.cause, hint: p.hint, file, line: exists ? p.line! : undefined,
        cases: p.failed_cases.filter((c) => failed.includes(c)),
      };
    }),
    suggestions: r.suggestions,
    example: r.example ? { explanation: r.example.explanation, code: r.example.code } : undefined,
    question: r.question?.trim() || undefined,
  };
}

/** Reviews the final project. There is a question only in the change stage and if everything is right. */
export async function reviewProject(
  ask: AskAI, submission: Submission & { readme: string }, evaluation: ProjectEvaluation, stage: Stage,
  previous?: Review, signal?: AbortSignal,
): Promise<Review> {
  const { tests, logic } = evaluation;
  const ok = logicOk(evaluation) && testsOk(evaluation);
  const r = await ask({
    system: teacherPrompt('review-project', {
      language: submission.language, question: stage === 'change' ? prompt('teacher/change-question') : 'always null.',
    }),
    message: compose({
      ...submissionParts(submission),
      student_readme: submission.readme,
      hidden_test_results: `${logicOk(evaluation) ? 'ALL TESTS PASS' : 'NOT ALL TESTS PASS'}\n${results(logic)}`,
      student_test_case_results: testsReport(tests).join('\n'),
      ...previousReview(previous),
    }),
    schema: PROJECT_SCHEMA, check: missingExample, signal,
  }) as TeacherAnswer & { readme_problems: string[] };
  const failed = [...failedNames(logic), ...(tests.kind === 'ran' ? tests.missed : [])];
  const unwritten = submission.readme.trim() === '' || submission.readme.trim() === STARTER_README.trim();
  const readme = unwritten ? ['Your README is still empty: fill in its three sections.'] : r.readme_problems;
  const review = verified(r, submission.code, failed);
  const shouldAsk = stage === 'change' && ok && readme.length === 0;
  if (shouldAsk && !review.question) { throw new Error('The teacher did not ask a question. Try again.'); }
  return { ...review, readme, question: shouldAsk ? review.question : undefined };
}

/** Decides whether the student's answer shows that they understand their solution. */
export async function judgeExplanation(
  ask: AskAI, submission: Submission, question: string, answer: string, signal?: AbortSignal,
): Promise<Verdict> {
  if (!answer.trim()) { return { accepted: false, comment: 'Write your answer first.' }; }
  const r = await ask({
    system: teacherPrompt('judge-explanation', {
      context: (submission.context ?? DEFAULT_CONTEXT).replaceAll('{language}', submission.language), language: submission.language,
    }),
    message: compose({ ...submissionParts(submission), your_question: question, student_answer: answer }),
    schema: EXPLANATION_SCHEMA, signal,
  }) as { feedback: string; accepted: boolean };
  return { accepted: r.accepted === true, comment: r.feedback };
}

function submissionParts({ exercise, statement, code }: Submission) {
  return {
    exercise: statement,
    criteria: exercise.criteria.map((c) => `- ${c}`).join('\n'),
    student_code: Object.entries(code).map(([filePath, content]) =>
      `File: ${filePath}\n${content.split('\n').map((l, i) => `${i + 1} | ${l}`).join('\n')}`).join('\n\n'),
  };
}

function results(evaluation: Evaluation): string {
  const clean = evaluation.kind === 'ran' ? { ...evaluation, allPass: false } : evaluation;
  return report('', clean).trim().slice(0, 20_000);
}
