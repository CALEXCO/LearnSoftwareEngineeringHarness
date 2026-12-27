import { inspect, isDeepStrictEqual } from 'node:util';

class Failure extends Error {}

const cases: [string, () => void | Promise<void>][] = [];

/** Adds one case. verify can be async, and fails by calling expect or fail. */
export function check(name: string, verify: () => void | Promise<void>): void {
  cases.push([name, verify]);
}

/** Makes the case fail and explains why. */
export function fail(message: string): never {
  throw new Failure(message);
}

/** Compares by value, also inside objects and arrays, and without converting types. */
export function expect(what: string, expected: unknown, actual: unknown): void {
  if (!isDeepStrictEqual(actual, expected)) {
    fail(`${what}: expected ${inspect(expected, { depth: 5 })}, got ${inspect(actual, { depth: 5 })}`);
  }
}

/** Runs the cases in order. */
export async function end(): Promise<void> {
  for (const [name, verify] of cases) {
    console.log(`\n@@case ${name}`);
    try {
      await verify();
      console.log('\n@@pass');
    } catch (e) {
      const message = e instanceof Failure ? e.message
        : `your code threw ${e instanceof Error ? `${e.name}: ${e.message}` : inspect(e)}`;
      console.log(`\n@@fail ${message.replace(/\s*\n\s*/g, ' ')}`);
    }
  }
  console.log('\n@@end');
}
