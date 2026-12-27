import * as fs from 'node:fs/promises';
import * as path from 'node:path';

/** Relative path → content */
export type Files = Record<string, string>;

export type FileList = { path: string; content: string }[];
export const toFiles = (l: FileList): Files => Object.fromEntries(l.map((f) => [f.path, f.content]));
export const formatFiles = (f: Files) => Object.entries(f).map(([filePath, content]) => `File: ${filePath}\n${content}`).join('\n\n');

export async function writeFiles(folder: string, content: Files) {
  await fs.mkdir(folder, { recursive: true });
  for (const [filePath, t] of Object.entries(content)) {
    const destination = path.join(folder, filePath);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.writeFile(destination, t.endsWith('\n') ? t : `${t}\n`);
  }
}
