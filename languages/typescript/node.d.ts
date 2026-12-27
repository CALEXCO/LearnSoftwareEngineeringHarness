// The types of the Node.js modules that the tests use, so that you do not need to install anything.
declare module "node:test" {
  export function test(name: string, verify: () => void | Promise<void>): Promise<void>;
  export function describe(name: string, group: () => void): Promise<void>;
  export const it: typeof test;
  export default test;
}

declare module "node:assert/strict" {
  type ExpectedError = RegExp | (new (...args: any[]) => Error) | { name?: string; message?: string | RegExp };
  interface Assert {
    ok(value: unknown, message?: string): asserts value;
    equal(actual: unknown, expected: unknown, message?: string): void;
    notEqual(actual: unknown, expected: unknown, message?: string): void;
    deepEqual(actual: unknown, expected: unknown, message?: string): void;
    notDeepEqual(actual: unknown, expected: unknown, message?: string): void;
    match(actual: string, pattern: RegExp, message?: string): void;
    throws(code: () => unknown, expected?: ExpectedError, message?: string): void;
    doesNotThrow(code: () => unknown, message?: string): void;
    rejects(code: Promise<unknown> | (() => Promise<unknown>), expected?: ExpectedError, message?: string): Promise<void>;
    fail(message?: string): never;
  }
  const assert: Assert;
  export default assert;
}

declare module "node:util" {
  export function inspect(value: unknown, options?: { depth?: number }): string;
  export function isDeepStrictEqual(a: unknown, b: unknown): boolean;
}
