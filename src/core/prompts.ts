import * as fs from 'node:fs';
import * as path from 'node:path';

// The instructions for the AI are in prompts/<agent>.md, with a section for each task that starts with "# <task>".
// Only the section of the task is sent. It can contain:
// - {name}: a value that the code provides, for example {language}.
// - {common}: the "common" section of the same file.

const FOLDER = path.join(__dirname, '..', '..', 'prompts');

/** The instructions that the student can change. The others see hidden data or decide what is valid content. */
export const TEACHER_PROMPTS = {
  'review-exercise': { title: 'Review an exercise', detail: 'How the teacher comments on your solution', fixed: 'fixed-review' },
  'review-project': { title: 'Review the final project', detail: 'How the teacher comments on your code, tests and README', fixed: 'fixed-review' },
  'judge-explanation': { title: 'Check your explanation', detail: 'How the teacher replies to your answer to the question', fixed: 'fixed-explanation' },
} as const;
export type TeacherPrompt = keyof typeof TEACHER_PROMPTS;

const REVIEW_QUESTION = 'if all tests pass, one short question about a decision in this code that can only be answered by understanding it. Do not include the answer anywhere in the review. If any test fails, null.';

type Values = Record<string, string | number>;

/** The section of a task, without its heading. The name is <agent>/<task>. */
function read(name: string): string {
  const [agent, task] = name.split('/');
  // The text before the first heading, and then the name and the text of each section
  const parts = fs.readFileSync(path.join(FOLDER, `${agent}.md`), 'utf8').split(/^# ([a-z][a-z-]*)\r?$/m);
  const i = parts.findIndex((part, n) => n % 2 === 1 && part === task);
  const text = i < 0 ? '' : parts[i + 1].trim();
  if (!text) { throw new Error(`prompts/${agent}.md has no instructions for "${task}".`); }
  return text;
}

/** Only known names are replaced, and only once: other braces, and those inside a value, stay as they are. */
const fill = (text: string, values: Values) =>
  text.replace(/\{(\w+)\}/g, (all, name: string) => (Object.hasOwn(values, name) ? String(values[name]) : all));

export function prompt(name: string, values: Values = {}): string {
  const text = read(name).replaceAll('{common}', () => read(`${name.split('/')[0]}/common`));
  return fill(text, values);
}

/** The student's versions of the teacher's instructions: a file for each one that they open. */
export class CustomPrompts {
  constructor(private readonly folder: string) {}

  file(name: TeacherPrompt): string { return path.join(this.folder, `${name}.md`); }

  /** The copy as it was created, to know whether the student has changed it */
  private original(name: TeacherPrompt): string { return path.join(this.folder, 'originals', `${name}.md`); }

  /** The student's text, or undefined if they have not changed it or it is empty. */
  text(name: TeacherPrompt): string | undefined {
    const text = readIfExists(this.file(name))?.trim();
    return !text || text === readIfExists(this.original(name))?.trim() ? undefined : text;
  }

  /** Creates the student's copy if they have not changed it yet, and returns its path. */
  open(name: TeacherPrompt): string {
    if (this.text(name) === undefined) {
      const text = `${read(`teacher/${name}`)}\n`;
      for (const file of [this.original(name), this.file(name)]) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, text);
      }
    }
    return this.file(name);
  }
}

function readIfExists(file: string): string | undefined {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') { return undefined; }
    throw error;
  }
}

let custom: CustomPrompts | undefined;
/** From now on, the teacher uses the student's versions. */
export function useCustomPrompts(prompts: CustomPrompts | undefined) { custom = prompts; }

/** The teacher's instructions. If the student has changed them, the rules that they cannot change go at the end. */
export function teacherPrompt(name: TeacherPrompt, values: Values): string {
  const text = custom?.text(name);
  if (text === undefined) { return prompt(`teacher/${name}`, values); }
  const fixed = prompt(`teacher/${TEACHER_PROMPTS[name].fixed}`, { question: REVIEW_QUESTION, ...values });
  return `${fill(text, values)}\n\n${fixed}`;
}
