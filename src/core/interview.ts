import { AskAI } from './ai';
import { compose, object, optional, text, texts } from './messages';
import { Mode, Kind } from './exercise';
import { prompt } from './prompts';

export const MAX_QUESTIONS = 5;

export interface Question {
  text: string;
  /** A short program that the question is about */
  code?: string;
  options: string[];
}

export interface Turn {
  question: Question;
  answer: string;
}

/** What is known about the student */
export interface Profile {
  topic: string;
  turns: Turn[];
}

export interface AvailableLanguage {
  id: string;
  name: string;
  installed: boolean;
}

export type Step =
  | { kind: 'question'; question: Question }
  | { kind: 'ready' }
  | { kind: 'impossible'; reason: string };

export interface PlannedExercise {
  title: string;
  minutes: number;
  goals: string[];
  mode: Mode;
  /** Only if the student directs an AI. Without a kind, it cannot be created yet */
  kind?: Kind;
}

export interface Plan {
  title: string;
  summary: string;
  language: string;
  weeks: number;
  units: { title: string; exercises: PlannedExercise[] }[];
  project: { title: string; description: string; hours: number };
  skipped: string[];
}

export const exercisesOf = (plan: Plan) => plan.units.flatMap((b) => b.exercises);

const STEP_SCHEMA = object({
  impossible: optional(text),
  done: { type: 'boolean' },
  question: optional(object({ text, code: optional(text), options: texts })),
});

const planSchema = (languages: string[]) => object({
  title: text,
  summary: text,
  language: { type: 'string', enum: languages },
  weeks: { type: 'integer' },
  units: {
    type: 'array',
    items: object({
      title: text,
      exercises: {
        type: 'array',
        items: object({
          title: text, minutes: { type: 'integer' }, goals: texts,
          mode: { type: 'string', enum: ['you_code', 'specify', 'review'] },
        }),
      },
    }),
  },
  final_project: object({ title: text, description: text, hours: { type: 'integer' } }),
  skipped: texts,
});

function modeOf(mode: string): Pick<PlannedExercise, 'mode' | 'kind'> {
  if (mode === 'specify') { return { mode: 'you-direct', kind: 'specify' }; }
  if (mode === 'review') { return { mode: 'you-direct', kind: 'review' }; }
  return { mode: 'you-code' };
}

/** Whether an exercise like this can be created already. */
export const canCreate = (e: PlannedExercise) => e.mode === 'you-code' || e.kind !== undefined;

/** Turns what is known about the student into parts of a message. */
export function profileParts({ topic, turns }: Profile) {
  return {
    student_wants_to_learn: topic,
    interview: turns.length === 0 ? '(no questions yet)' : turns.map(({ question, answer }, i) => [
      `Question ${i + 1}: ${question.text}`,
      ...(question.code ? [question.code] : []),
      ...(question.options.length > 0 ? [`Options: ${question.options.join(' | ')}`] : []),
      `Answer: ${answer}`,
    ].join('\n')).join('\n\n'),
  };
}

const list = (languages: AvailableLanguage[]) =>
  languages.map((l) => `- ${l.id} (${l.name})${l.installed ? ', installed' : ', not installed'}`).join('\n');

export async function nextStep(
  ask: AskAI, profile: Profile, languages: AvailableLanguage[], signal?: AbortSignal,
): Promise<Step> {
  if (profile.turns.length >= MAX_QUESTIONS) { return { kind: 'ready' }; }
  const r = await ask({
    system: prompt('interviewer/interview', { max_questions: MAX_QUESTIONS }), schema: STEP_SCHEMA, signal,
    message: compose({
      available_languages: list(languages), ...profileParts(profile),
      questions_left: String(MAX_QUESTIONS - profile.turns.length),
    }),
  }) as { impossible: string | null; done: boolean; question: { text: string; code: string | null; options: string[] } | null };
  if (r.impossible) { return { kind: 'impossible', reason: r.impossible }; }
  if (r.done || !r.question) { return { kind: 'ready' }; }
  return {
    kind: 'question',
    question: { text: r.question.text, code: r.question.code ?? undefined, options: r.question.options },
  };
}

/** Proposes a plan, or changes the previous one as the student requests. */
export async function proposePlan(
  ask: AskAI, profile: Profile, languages: AvailableLanguage[],
  change?: { plan: Plan; request: string }, signal?: AbortSignal,
): Promise<Plan> {
  const r = await ask({
    system: prompt('interviewer/plan'), schema: planSchema(languages.map((l) => l.id)), signal,
    message: compose({
      available_languages: list(languages), ...profileParts(profile),
      ...(change ? { previous_plan: describePlan(change.plan), requested_changes: change.request } : {}),
    }),
  }) as {
    title: string; summary: string; language: string; weeks: number; skipped: string[];
    units: { title: string; exercises: { title: string; minutes: number; goals: string[]; mode: string }[] }[];
    final_project: { title: string; description: string; hours: number };
  };
  const plan: Plan = {
    title: r.title, summary: r.summary, language: r.language, weeks: Math.max(1, r.weeks), skipped: r.skipped,
    units: r.units.filter((u) => u.exercises.length > 0).map((u) => ({
      title: u.title,
      exercises: u.exercises.map((e) => ({
        title: e.title, goals: e.goals.length > 0 ? e.goals : [e.title],
        minutes: Math.min(60, Math.max(10, e.minutes)), ...modeOf(e.mode),
      })),
    })),
    project: { title: r.final_project.title, description: r.final_project.description, hours: r.final_project.hours },
  };
  if (exercisesOf(plan).length === 0) { throw new Error('The plan came back empty. Try again.'); }
  return plan;
}

export function describePlan(plan: Plan): string {
  let n = 0;
  return [
    `${plan.title} (language: ${plan.language}, ${plan.weeks} weeks)`,
    ...plan.units.flatMap((b) => [
      `Unit: ${b.title}`,
      ...b.exercises.map((e) => `  ${++n}. ${e.title} (${e.minutes} min, ${e.mode === 'you-code' ? 'you_code' : e.kind === 'review' ? 'review' : 'specify'}): ${e.goals.join('; ')}`),
    ]),
    `Final project: ${plan.project.title}. ${plan.project.description}`,
    `Skipped: ${plan.skipped.join('; ') || 'nothing'}`,
  ].join('\n');
}
