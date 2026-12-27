- Student files are ES modules in the root folder, named after the topic, for example `sums.js`. They use named exports, and imports with the extension: `import { add } from "./sums.js"`. Never `require` or `module.exports`.
- The code runs in Node.js: there is no browser and no DOM.
- There is exactly one hidden test file: `hidden.js`. It imports the student's module and `check`, `expect`, `fail` and `end` from `./harness.js`, and its last line is `end();`.
- `expect(what, expected, actual)` compares by value, also inside objects and arrays, and without converting types. Fail in any other way with `fail("message")`. A `Map` or `Set` is compared with another `Map` or `Set`.
- To test that an error is thrown, catch it inside the check, and call `fail` outside the `try` if it did not happen.
- The function of a check can be `async`. Await every promise inside it.
- Never name a student file `harness.js`, `syntax.js` or `hidden.js`. The `package.json` already exists: do not create it.

```js
import { check, end, expect } from "./harness.js";
import { add } from "./sums.js";

check("adds two positive numbers", () => {
  expect("add(2, 3)", 5, add(2, 3));
});
end();
```

## Tests that the student writes (final project), or that come with a change to review

The file is `project.test.js` and uses the standard `node:test` and `node:assert/strict` modules. It uses exported names only.

```js
import assert from "node:assert/strict";
import { test } from "node:test";

import { add } from "./sums.js";

test("adds two numbers", () => {
  assert.equal(add(2, 3), 5);
});
```
