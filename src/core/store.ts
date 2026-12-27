import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Course } from './course';
import { exercisesOf } from './interview';
import type { DirectState } from './directPage';
import type { Review } from './teacher';
import type { Status } from './progress';
import type { Stage } from './project';

/** Identifies the folder of a course, even if it is moved or renamed */
export const COURSE_FILE = 'course.json';

/** What is remembered about an exercise */
export interface ExerciseRecord {
  status?: Status;
  review?: Review;
  /** To adapt the next exercises */
  reviews?: number;
  problems?: string[];
  /** Of the final project */
  stage?: Stage;
  /** Of the direct exercises */
  directState?: DirectState;
}

export const newCourseId = () => `course-${randomBytes(8).toString('hex')}`;
export const courseMarker = (id: string, title: string) => JSON.stringify({ id, title }, null, 2);

/** The id of the course in a folder, if there is one. */
export function courseIdOf(folder: string): string | undefined {
  try {
    const { id } = JSON.parse(fs.readFileSync(path.join(folder, COURSE_FILE), 'utf8')) as { id?: unknown };
    // It names a file: it cannot contain a path
    return typeof id === 'string' && /^course-[a-z0-9]+$/.test(id) ? id : undefined;
  } catch {
    return undefined; // It does not exist, or it is another tool's course.json
  }
}

/**
 * The courses and the progress, one file for each. They are outside the student's folder, so
 * they work whichever folder is opened, and the green status cannot be set by hand.
 */
export class Store {
  constructor(private readonly root: string) {}

  exercise(id: string): ExerciseRecord { return this.read<ExerciseRecord>('exercises', id) ?? {}; }

  updateExercise(id: string, changes: ExerciseRecord) {
    this.write('exercises', id, { ...this.exercise(id), ...changes });
  }

  /** A course, with the paths of where its folder is now. */
  course(id: string, folder: string): Course | undefined {
    const course = this.read<Course>('courses', id);
    return course && relocate(course, folder);
  }

  saveCourse(id: string, course: Course) { this.write('courses', id, course); }

  /** Starts from what is saved, in case it has changed in the meantime. */
  updateCourse(id: string, folder: string, change: (course: Course) => void): Course {
    const course = this.course(id, folder);
    if (!course) { throw new Error('The data of this course is missing.'); }
    change(course);
    this.saveCourse(id, course);
    return course;
  }

  private filePath(kind: string, id: string) { return path.join(this.root, kind, `${id}.json`); }

  private read<T>(kind: string, id: string): T | undefined {
    try {
      return JSON.parse(fs.readFileSync(this.filePath(kind, id), 'utf8')) as T;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') { return undefined; }
      throw error;
    }
  }

  private write(kind: string, id: string, value: object) {
    const filePath = this.filePath(kind, id);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    // Replaced in one step: another window never reads a half-written file
    const tempPath = `${filePath}.${randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(value));
    fs.renameSync(tempPath, filePath);
  }
}

function relocate(course: Course, folder: string): Course {
  if (course.folder === folder) { return course; }
  const move = <T extends { folder: string }>(x: T): T => ({ ...x, folder: path.join(folder, path.relative(course.folder, x.folder)) });
  return {
    ...move(course),
    created: Object.fromEntries(Object.entries(course.created).map(([n, c]) => [n, move(c)])),
    ...(course.project ? { project: move(course.project) } : {}),
  };
}

/** The folder of the course that a path belongs to: the path itself or the closest folder that contains it. */
export function courseContaining(filePath: string): { id: string; folder: string } | undefined {
  for (let folder = filePath; ; folder = path.dirname(folder)) {
    const id = courseIdOf(folder);
    if (id) { return { id, folder }; }
    if (path.dirname(folder) === folder) { return undefined; }
  }
}

/** Whether a path is a folder or is inside it. */
export const isInside = (filePath: string, folder: string) => filePath === folder || filePath.startsWith(folder.endsWith(path.sep) ? folder : folder + path.sep);

/** "3 of 8 exercises completed" */
export function courseSummary(course: Course, status: (id: string) => Status): string {
  if (course.project && status(course.project.id) === 'completed') { return 'Completed'; }
  const done = Object.values(course.created).filter((c) => status(c.id) === 'completed').length;
  const total = exercisesOf(course.plan).length;
  return `${done} of ${total} exercise${total === 1 ? '' : 's'} completed`;
}
