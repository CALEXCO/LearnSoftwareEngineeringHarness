// The core imports nothing from VS Code: this way it also works for another interface.

export type Mode = 'you-code' | 'you-direct';
/** The exercises about directing an AI */
export type Kind = 'specify' | 'review';

export interface Exercise {
  id: string;
  title: string;
  /** Name of its folder in languages/ */
  language: string;
  mode: Mode;
  minutes: number;
  goals: string[];
  criteria: string[];
  /** The final project, which is evaluated differently */
  project?: boolean;
  /** Only if the student directs */
  kind?: Kind;
}

// These values also name folders of the extension: they cannot contain paths
const isName = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]+$/.test(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
const isTextList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length > 0 && v.every(isText);

const isKind = (v: unknown): v is Kind => v === 'specify' || v === 'review';
const isMode = (v: unknown): v is Mode => v === 'you-code' || v === 'you-direct';

/** Reads the content of an exercise.json. Throws an error if anything is missing. */
export function readExercise(json: string): Exercise {
  const d = JSON.parse(json) as Record<string, unknown> | null;
  if (typeof d !== 'object' || d === null) { throw new Error('exercise.json must contain an object'); }
  const { id, title, language, mode, minutes, goals, criteria, project, kind } = d;
  if (!isName(id)) { throw new Error('"id" can only have lowercase letters, numbers and hyphens'); }
  if (!isText(title)) { throw new Error('"title" is missing'); }
  if (!isName(language)) { throw new Error('"language" can only have lowercase letters, numbers and hyphens'); }
  if (!isMode(mode)) { throw new Error('"mode" must be "you-code" or "you-direct"'); }
  if (mode === 'you-direct' && !isKind(kind)) { throw new Error('"kind" must be "specify" or "review"'); }
  if (typeof minutes !== 'number' || minutes <= 0) { throw new Error('"minutes" must be greater than 0'); }
  if (!isTextList(goals)) { throw new Error('"goals" is missing'); }
  if (!isTextList(criteria)) { throw new Error('"criteria" is missing'); }
  return {
    id, title, language, mode, minutes, goals, criteria,
    ...(project === true ? { project: true } : {}),
    ...(mode === 'you-direct' ? { kind: kind as Kind } : {}),
  };
}

/** The content of exercise.json. */
export function writeExercise(e: Exercise): string {
  return JSON.stringify({
    id: e.id, title: e.title, language: e.language, mode: e.mode, minutes: e.minutes, goals: e.goals, criteria: e.criteria,
    project: e.project, kind: e.kind,
  }, null, 2);
}
