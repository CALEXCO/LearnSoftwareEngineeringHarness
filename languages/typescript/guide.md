- Student files are ES modules in the root folder, named after the topic, for example `sums.ts`. They use named exports, and imports with the `.ts` extension: `import { add } from "./sums.ts"`. Never `require`. Import types with `import type` or `type`.
- `tsc` checks and compiles everything in strict mode, with `noUncheckedIndexedAccess`: `list[0]` may be `undefined`. A type error means that the exercise does not compile, so the starter code and every solution must have correct types.
- The compiled code runs in Node.js: there is no browser and no DOM. The types of Node.js are not installed: do not use its modules or `process` in the student's code.
- There is exactly one hidden test file: `hidden.ts`. It imports the student's module and `check`, `expect`, `fail` and `end` from `./harness.ts`, and its last line is `end();`.
- `expect(what, expected, actual)` compares by value, also inside objects and arrays. Fail in any other way with `fail("message")`. A `Map` or `Set` is compared with another `Map` or `Set`.
- Types do not exist when the program runs, so a check cannot fail because of a type: a wrong solution must compile and give a wrong result. To practice types, make `hidden.ts` use them, for example by assigning a result to a variable with its exact type.
- To test that an error is thrown, catch it inside the check, and call `fail` outside the `try` if it did not happen.
- The function of a check can be `async`. Await every promise inside it.
- The starter functions return a dummy value or throw `new Error("TODO")`, so that they compile.
- Never name a student file `harness.ts`, `hidden.ts` or `node.d.ts`. The `package.json` and `tsconfig.json` already exist: do not create them.

```ts
import { check, end, expect } from "./harness.ts";
import { add } from "./sums.ts";

check("adds two positive numbers", () => {
  expect("add(2, 3)", 5, add(2, 3));
});
end();
```

## Tests that the student writes (final project), or that come with a change to review

The file is `project.test.ts` and uses the standard `node:test` and `node:assert/strict` modules. It uses exported names only. A helper, `node.d.ts`, already exists with their types: do not create it. It has only `test`, `describe` and `it`, and the usual functions of `assert`: `ok`, `equal`, `notEqual`, `deepEqual`, `notDeepEqual`, `match`, `throws`, `doesNotThrow`, `rejects` and `fail`.

```ts
import assert from "node:assert/strict";
import { test } from "node:test";

import { add } from "./sums.ts";

test("adds two numbers", () => {
  assert.equal(add(2, 3), 5);
});
```
