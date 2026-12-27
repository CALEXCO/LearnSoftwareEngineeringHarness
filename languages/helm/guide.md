- This is not a programming language: the student writes a Helm chart, and never JavaScript. Where your instructions speak of code, functions and signatures, use values, templates and the objects that they create. "Compile" means that `helm lint` accepts the chart.
- There is no cluster and nothing is installed: the chart is only rendered. Practice only what can be seen in the result: values, defaults, conditions, loops, named templates, `required`, or a `values.schema.json`. Never use dependencies that must be downloaded, the `lookup` function, random values or dates.
- The chart is always in the folder `chart/`: `chart/Chart.yaml`, `chart/values.yaml` and `chart/templates/...`, for example `chart/templates/deployment.yaml` and `chart/templates/_helpers.tpl`.
- `Chart.yaml` is always complete in the starter files. The starter templates are valid, and have a fixed value and the comment "TODO: write your solution" where the student works. Write it as `{{/* TODO: write your solution */}}` or as a YAML comment. A YAML comment must not contain `{{`: Helm runs it.
- The statement gives the exact name of each value, its default, and the exact names of the objects. Explain any part of Kubernetes that the student needs.
- There is exactly one hidden test file: `hidden.mjs`. It is a JavaScript module that imports `check`, `expect`, `fail` and `end` from `./harness.mjs`, and `render` and `find` from `./helm.mjs`. Its last line is `end();`.
- `expect(what, expected, actual)` compares by value, also inside objects and lists, and without converting types: `80` and `"80"` are different. Fail in any other way with `fail("message")`.
- `what` names the field as the student writes it, for example `with replicas=5, Deployment spec.replicas`, not the JavaScript code.
- `render(values, { release, namespace })` returns the objects that the chart creates. Both arguments are optional: the values are added to those in `values.yaml`, the release is `demo` and the namespace is `default`. It throws an error with the message of Helm if the chart cannot be rendered: to test `required` or `fail`, catch it inside the check, and call `fail` outside the `try` if it did not happen.
- `find(objects, kind, name)` returns an object or `undefined`: use `?.` to read its fields.
- Test each value with at least one that is not its default, so that a fixed value does not pass.
- Each `render` starts Helm twice: use 15 at most.

```js
import { check, end, expect } from "./harness.mjs";
import { find, render } from "./helm.mjs";

check("uses the number of replicas from the values", () => {
  expect("with replicas=5, Deployment spec.replicas", 5, find(render({ replicas: 5 }), "Deployment")?.spec?.replicas);
});
end();
```

## Tests that the student writes (final project), or that come with a change to review

The file is `tests.mjs`. The student may not know JavaScript, so its tests are short and all look alike: they use only `test`, `assert.equal`, `assert.deepEqual`, `assert.throws` and the functions of the helper `helm.mjs`, which already exists: do not create it. When your instructions ask for a public interface, list the values with their defaults, and the kind and the name of each object.

```js
import assert from "node:assert/strict";
import { test } from "node:test";

import { find, render } from "./helm.mjs";

test("uses the number of replicas from the values", () => {
  assert.equal(find(render({ replicas: 5 }), "Deployment")?.spec.replicas, 5);
});
```
