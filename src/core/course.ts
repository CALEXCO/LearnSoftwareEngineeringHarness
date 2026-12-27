import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { writeExercise } from './exercise';
import { starterFolder, AFTER, DirectExercise, DIRECT_DATA_FILE } from './direct';
import { exercisesOf, Profile, Plan, canCreate } from './interview';
import { readLanguage } from './evaluator';
import { writeFiles, Files } from './files';
import { GeneratedExercise } from './generator';
import { saveProject, Project } from './project';

/** An accepted plan and the exercises that have already been created */
export interface Course {
  /** Course folder, on disk */
  folder: string;
  profile: Profile;
  plan: Plan;
  /** Position in the plan → created exercise */
  created: Record<number, { id: string; folder: string }>;
  project?: { id: string; folder: string };
}

/** "Trees & more!" → "trees-more". Accents are removed. If it is long, it is cut between words. */
export function folderNameFor(t: string): string {
  const words = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) ?? ['course'];
  let name = words[0].slice(0, 40);
  for (const word of words.slice(1)) {
    if (name.length + 1 + word.length > 40) { break; }
    name += `-${word}`;
  }
  return name;
}

/** The positions of the next exercises that can be created. */
export function nextPositions({ plan, created }: Course, count: number): number[] {
  return exercisesOf(plan).flatMap((e, i) => (canCreate(e) && !created[i] ? [i] : [])).slice(0, count);
}

export async function createFolder(parent: string, plan: Plan, files: Record<string, string> = {}): Promise<string> {
  const folder = await newFolder(parent, folderNameFor(plan.title));
  await writeFiles(folder, files);
  return folder;
}

/** Creates a folder with that name or, if it already exists, with a number after it. The student's work is never overwritten. */
async function newFolder(parent: string, name: string): Promise<string> {
  for (let n = 1; ; n++) {
    const folder = path.join(parent, n === 1 ? name : `${name}-${n}`);
    try {
      await fs.mkdir(folder);
      return folder;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') { throw error; }
    }
  }
}

/** Writes a checked exercise. The hidden part goes elsewhere, where the student does not see it. */
export function saveExercise(course: Course, position: number, g: GeneratedExercise, hiddenTestsFolder: string) {
  return save(course, position, hiddenTestsFolder, g.tests, { ...g.starter, 'README.md': g.statement }, g.criteria);
}

const CRITERIA: Record<DirectExercise['kind'], string[]> = {
  specify: ['The spec says everything that the client needs', 'An AI that sees only the spec builds a correct program'],
  review: ['The review finds all the mistakes and says what goes wrong', 'The review does not report code that is right'],
};

/** Writes an exercise about directing an AI. */
export async function saveDirect(course: Course, position: number, d: DirectExercise, languageFolder: string, hiddenTestsFolder: string) {
  const { title } = exercisesOf(course.plan)[position];
  const starter = starterFolder(title.replaceAll('`', ''), d);
  if (d.kind === 'review') {
    // So that the student can run the tests that come with the change
    for (const f of (await readLanguage(languageFolder)).studentTests!.helpers) {
      starter[`${AFTER}/${f}`] = await fs.readFile(path.join(languageFolder, f), 'utf8');
    }
  }
  return save(course, position, hiddenTestsFolder, { [DIRECT_DATA_FILE]: JSON.stringify(d) }, starter, CRITERIA[d.kind]);
}

async function save(
  course: Course, position: number, hiddenTestsFolder: string, hidden: Files, visible: Files, criteria: string[],
): Promise<{ id: string; folder: string }> {
  const e = exercisesOf(course.plan)[position];
  const name = `${String(position + 1).padStart(2, '0')}-${folderNameFor(e.title)}`;
  const id = `${course.plan.language}-${name}-${randomBytes(4).toString('hex')}`;
  const folder = await newFolder(course.folder, name);
  await writeFiles(path.join(hiddenTestsFolder, id), hidden);
  await writeFiles(folder, visible);
  // Last, because this is what makes the folder count as an exercise
  await writeFiles(folder, {
    'exercise.json': writeExercise({
      id, title: e.title.replaceAll('`', ''), language: course.plan.language, mode: e.mode, kind: e.kind, minutes: e.minutes,
      goals: e.goals, criteria,
    }),
  });
  return { id, folder };
}

/** The project can be created when there are no exercises left to create or complete. */
export function projectReady(course: Course, completed: (id: string) => boolean): boolean {
  const created = Object.values(course.created);
  return created.length > 0 && nextPositions(course, 1).length === 0 && created.every((c) => completed(c.id));
}

export function saveFinalProject(course: Course, p: Project, languageFolder: string, hiddenTestsFolder: string) {
  const id = `${course.plan.language}-final-project-${randomBytes(4).toString('hex')}`;
  return saveProject(course, p, languageFolder, hiddenTestsFolder, newFolder, id);
}
