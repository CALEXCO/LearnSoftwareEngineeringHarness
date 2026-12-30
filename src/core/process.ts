import { spawn } from 'node:child_process';
import * as path from 'node:path';

export type Cutoff = 'time' | 'output';

export interface RunResult {
  code: number | null;
  stdout: string;
  stderr: string;
  cutoff?: Cutoff;
  /** What killed it. After a cutoff, it was us */
  signal?: NodeJS.Signals;
}

export interface RunOptions {
  cwd: string;
  env: NodeJS.ProcessEnv;
  timeout: number;
  /** What it receives through standard input */
  input?: string;
  signal?: AbortSignal;
}

const MAX_OUTPUT = 1_000_000;

/** Runs a command with time and output limits. */
export function run([program, ...args]: string[], { cwd, env, timeout, input = '', signal }: RunOptions) {
  return new Promise<RunResult>((resolve, reject) => {
    signal?.throwIfAborted();
    const inGroup = process.platform !== 'win32';
    const child = spawn(
      program.startsWith('./') ? path.join(cwd, program) : program, args,
      { cwd, env, detached: inGroup, stdio: 'pipe' },
    );
    let stdout = '';
    let stderr = '';
    let cutoff: Cutoff | undefined;

    // The command may have started other processes: all of them must be stopped
    const stop = () => {
      if (inGroup && child.pid) {
        try { process.kill(-child.pid, 'SIGKILL'); } catch { /* it had already finished */ }
      } else {
        child.kill();
      }
    };
    const cutOff = (reason: Cutoff) => { cutoff ??= reason; stop(); };
    const timer = setTimeout(() => cutOff('time'), timeout);
    const cleanUp = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
    };
    signal?.addEventListener('abort', stop);

    child.stdin.on('error', () => { /* it finished without reading its input */ });
    child.stdin.end(input);
    child.stdout.setEncoding('utf8').on('data', (d: string) => {
      if (stdout.length < MAX_OUTPUT) { stdout += d; } else { cutOff('output'); }
    });
    child.stderr.setEncoding('utf8').on('data', (d: string) => {
      if (stderr.length < MAX_OUTPUT) { stderr += d; } else { cutOff('output'); }
    });
    child.on('error', (error: NodeJS.ErrnoException) => {
      cleanUp();
      reject(error.code === 'ENOENT' ? new Error(`Could not find the "${program}" command. Is it installed?`) : error);
    });
    child.on('close', (code, killedBy) => {
      cleanUp();
      if (signal?.aborted) { reject(new Error('Canceled')); return; }
      // The paths of the temporary folder mean nothing to the student
      const withoutPaths = (text: string) => text.replaceAll(`${cwd}${path.sep}`, '');
      resolve({ code, stdout: withoutPaths(stdout), stderr: withoutPaths(stderr), cutoff, signal: killedBy ?? undefined });
    });
  });
}
