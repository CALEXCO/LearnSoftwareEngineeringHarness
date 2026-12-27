import * as os from 'node:os';
import { TIMEOUT_MS, AskAI } from './ai';
import { run } from './process';

/** Uses the installed Claude CLI, with the user's account. */
export function claude(model: string, onSpend?: (dollars: number) => void): AskAI {
  return async ({ system, message, schema, timeout = TIMEOUT_MS, signal }) => {
    const { stdout, stderr, cutoff } = await run([
      'claude', '--print', '--output-format=json', `--model=${model}`,
      // The teacher reads only what it is sent: no tools, plugins or outside configuration
      '--tools=', '--safe-mode', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence',
      `--system-prompt=${system}`, `--json-schema=${JSON.stringify(schema)}`,
    ], { cwd: os.tmpdir(), env: process.env, timeout, input: message, signal });
    if (cutoff) { throw new Error('Claude took too long to answer. Try again.'); }

    let r: { is_error?: boolean; result?: string; structured_output?: unknown; total_cost_usd?: number };
    try {
      r = JSON.parse(stdout) as typeof r;
    } catch {
      throw new Error(`Claude did not answer: ${(stderr || stdout).trim().slice(0, 300) || 'no output'}`);
    }
    onSpend?.(r.total_cost_usd ?? 0);
    if (r.is_error || r.structured_output === undefined) {
      throw new Error(`Claude did not answer: ${r.result?.slice(0, 300) || 'unknown error'}`);
    }
    return r.structured_output;
  };
}
