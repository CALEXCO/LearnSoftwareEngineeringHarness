import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { TIMEOUT_MS, readJson, AskAI, formatProblem } from './ai';
import { run } from './process';

// The teacher reads only what it is sent: no tools
const TOOLS = [
  'shell_tool', 'unified_exec', 'shell_snapshot', 'code_mode_host', 'apps', 'plugins', 'hooks', 'goals', 'tool_suggest',
  'browser_use', 'in_app_browser', 'computer_use', 'image_generation', 'view_image', 'sleep_tool', 'defer_async_user_messaging',
];

let knownTools: Promise<string[]> | undefined;

/** The tools that this version of Codex has. Disabling one that it does not know would be an error. */
function supportedTools(): Promise<string[]> {
  knownTools ??= run(['codex', 'features', 'list'], { cwd: os.tmpdir(), env: process.env, timeout: 15_000 }).then(({ stdout }) => {
    const names = new Set(stdout.split('\n').map((l) => l.split(/\s/)[0]));
    if (!names.has('shell_tool')) { throw new Error('This version of Codex is not supported. Update it, or choose another AI.'); }
    return TOOLS.filter((h) => names.has(h));
  });
  knownTools.catch(() => { knownTools = undefined; }); // It may be installed or updated without closing VS Code
  return knownTools;
}

/** Uses the installed Codex CLI, with the user's account. */
export function codex(model: string, onSpend?: (tokens: number) => void): AskAI {
  return async ({ system, message, schema, timeout = TIMEOUT_MS, signal }) => {
    const disabledTools = (await supportedTools()).map((h) => `--disable=${h}`);
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'learn-se-codex-'));
    try {
      await fs.writeFile(path.join(folder, 'system.md'), `${system}\n\nYou have no tools. Answer directly, in the requested JSON format.`);
      await fs.writeFile(path.join(folder, 'schema.json'), JSON.stringify(schema));
      const { stdout, stderr, cutoff } = await run([
        'codex', 'exec', '--json', '--ephemeral', '--skip-git-repo-check', '--sandbox=read-only',
        // Without the user's configuration, servers or rules
        '--ignore-user-config', '--ignore-rules',
        ...(model ? [`--model=${model}`] : []),
        ...[
          'model_instructions_file="system.md"', 'model_reasoning_effort="low"', 'approval_policy="never"', 'web_search="disabled"',
          'project_doc_max_bytes=0',
        ].flatMap((c) => ['-c', c]),
        ...disabledTools,
        '--output-schema=schema.json', '--output-last-message=answer.json', '-',
      ], { cwd: folder, env: process.env, timeout, input: message, signal });
      if (cutoff) { throw new Error('Codex took too long to answer. Try again.'); }

      const { error, tokens } = readEvents(stdout);
      onSpend?.(tokens);
      const answer = readJson(await fs.readFile(path.join(folder, 'answer.json'), 'utf8').catch(() => ''));
      const problem = error ?? (answer === undefined ? lastLine(stderr) : formatProblem(answer, schema));
      if (problem) { throw new Error(`Codex did not answer: ${problem.slice(0, 300)}`); }
      return answer;
    } finally {
      await fs.rm(folder, { recursive: true, force: true });
    }
  };
}

const lastLine = (t: string) => t.trim().split('\n').at(-1) || 'no output';

/** The models that the account offers. Empty if they cannot be known. */
export async function codexModels(): Promise<string[]> {
  try {
    const { stdout } = await run(['codex', 'debug', 'models'], { cwd: os.tmpdir(), env: process.env, timeout: 15_000 });
    const { models } = JSON.parse(stdout) as { models: { slug: string; visibility: string }[] };
    return models.filter((m) => m.visibility === 'list').map((m) => m.slug);
  } catch {
    return [];
  }
}

/** Reads what Codex reports while it works, one JSON per line. */
export function readEvents(stdout: string): { error?: string; tokens: number } {
  let error: string | undefined;
  let tokens = 0;
  for (const line of stdout.split('\n')) {
    const e = readJson(line) as { type?: string; error?: { message?: string }; usage?: { input_tokens?: number; output_tokens?: number } } | undefined;
    if (e?.type === 'turn.failed') { error = e.error?.message ?? 'unknown error'; }
    if (e?.type === 'turn.completed') { tokens += (e.usage?.input_tokens ?? 0) + (e.usage?.output_tokens ?? 0); }
  }
  return { error, tokens };
}
