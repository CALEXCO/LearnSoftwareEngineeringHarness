/** What is asked of an AI, whichever it is */
export interface Query {
  system: string;
  message: string;
  /** JSON Schema of the answer */
  schema: object;
  /** Says what is missing from an answer that matches the schema. Only used by the AIs that need to be asked again. */
  check?: (answer: unknown) => string | undefined;
  /** Milliseconds. Creating an exercise takes longer than reviewing it. */
  timeout?: number;
  signal?: AbortSignal;
}

/** Sends a query to an AI and returns its answer, already parsed from JSON. */
export type AskAI = (query: Query) => Promise<unknown>;

export const TIMEOUT_MS = 120_000;

/** Waits for a task, but stops waiting if the signal is aborted, even if the task ignores it. */
export async function untilAborted<T>(signal: AbortSignal, task: Promise<T>): Promise<T> {
  let stop = () => {};
  const aborted = new Promise<never>((_, reject) => {
    stop = () => reject(signal.reason);
    if (signal.aborted) { stop(); } else { signal.addEventListener('abort', stop, { once: true }); }
  });
  try { return await Promise.race([task, aborted]); } finally { signal.removeEventListener('abort', stop); }
}

export type Provider = 'claude' | 'codex' | 'copilot';

/** model: the one used if no other is chosen. Empty: the tool decides. */
export const PROVIDERS: Record<Provider, { name: string; model: string }> = {
  claude: { name: 'Claude', model: 'sonnet' },
  codex: { name: 'Codex', model: 'gpt-6.2-sol' },
  copilot: { name: 'GitHub Copilot', model: '' },
};

export const isProvider = (v: unknown): v is Provider => typeof v === 'string' && Object.hasOwn(PROVIDERS, v);

interface Schema {
  type?: string; enum?: unknown[]; anyOf?: Schema[];
  properties?: Record<string, Schema>; required?: string[]; items?: Schema;
}

const typeOf = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);

/** Says which part of a value does not match the schema, or undefined if it is right. Only understands what we use here. */
export function formatProblem(value: unknown, schema: object, filePath = 'answer'): string | undefined {
  const e = schema as Schema;
  if (e.anyOf) {
    const problems = e.anyOf.map((x) => formatProblem(value, x, filePath));
    return problems.includes(undefined) ? undefined : problems[0];
  }
  if (e.enum && !e.enum.includes(value)) { return `"${filePath}" must be one of: ${e.enum.join(', ')}`; }
  if (e.type === 'integer') { return Number.isInteger(value) ? undefined : `"${filePath}" must be an integer`; }
  if (e.type && typeOf(value) !== e.type) { return `"${filePath}" must be of type ${e.type}`; }
  if (Array.isArray(value) && e.items) {
    for (const [i, x] of value.entries()) {
      const p = formatProblem(x, e.items, `${filePath}[${i}]`);
      if (p) { return p; }
    }
  } else if (e.properties) {
    const object = value as Record<string, unknown>;
    for (const [n, x] of Object.entries(e.properties)) {
      if (!Object.hasOwn(object, n)) {
        if (e.required?.includes(n)) { return `"${filePath}.${n}" is missing`; }
        continue;
      }
      const p = formatProblem(object[n], x, `${filePath}.${n}`);
      if (p) { return p; }
    }
  }
  return undefined;
}

/** Reads JSON even if it comes inside a code block. */
export function readJson(t: string): unknown {
  const clean = t.trim().replace(/^```(?:json)?\s*\n([\s\S]*)\n```$/, '$1');
  try { return JSON.parse(clean); } catch { return undefined; }
}

/**
 * For the AIs that do not guarantee the format: checks it and, if it is wrong, asks again.
 * send receives the problem of the previous answer.
 */
export async function withFormat(
  name: string, { schema, check }: Pick<Query, 'schema' | 'check'>,
  send: (problem?: string) => Promise<unknown>, attempts = 3,
): Promise<unknown> {
  let problem: string | undefined;
  for (let i = 0; i < attempts; i++) {
    const answer = await send(problem);
    problem = answer === undefined ? 'The answer was empty or was not valid JSON' : formatProblem(answer, schema);
    if (problem) { continue; }
    problem = check?.(answer);
    // If in the end only a detail is missing, the answer is good enough
    if (!problem || i === attempts - 1) { return answer; }
  }
  throw new Error(`${name} did not answer in the right format. Try again, or choose another model. ${problem}`);
}
