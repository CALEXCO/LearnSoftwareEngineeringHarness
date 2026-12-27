- This is not a programming language: the student writes YAML manifests, and never JavaScript. Where your instructions speak of code, functions and signatures, use objects, their names and their fields. "Compile" means that `kubectl` can read the files, the kinds exist and the fields have the right types.
- There is no cluster and nothing is deployed. Practice only what can be seen in the manifests: how objects refer to each other, labels and selectors, ports, probes, resources, configuration, security, or Kustomize overlays. Never plan or test the status of an object, logs or `kubectl` commands.
- The student's files are in the root folder, one object per file, named after its kind, for example `deployment.yaml` and `service.yaml`. With Kustomize, use folders such as `base/` and `overlays/prod/`, each one with its `kustomization.yaml`.
- Use only the kinds that come with Kubernetes, with their stable API version. No custom resources.
- The starter files are valid objects with their `apiVersion`, `kind` and `metadata.name`, and the comment "TODO: write your solution" where the fields are missing. The statement gives the exact names of the objects, containers and ports.
- A misspelled field is not an error for `kubectl` here, so the tests must check that each required field has its value.
- There is exactly one hidden test file: `hidden.mjs`. It is a JavaScript module that imports `check`, `expect`, `fail` and `end` from `./harness.mjs`, and `manifests`, `find` and `selects` from `./kubernetes.mjs`. Its last line is `end();`.
- `expect(what, expected, actual)` compares by value, also inside objects and lists, and without converting types: `80` and `"80"` are different. Fail in any other way with `fail("message")`.
- `what` names the field as the student writes it, for example `Service/web spec.ports`, not the JavaScript code.
- `manifests()` returns the objects in the root folder, and `manifests("overlays/prod")` what Kustomize produces in that one. `find(objects, kind, name)` returns an object or `undefined`: use `?.` to read its fields. `selects(selector, labels)` says whether a selector chooses some labels.
- Accept every correct way to write the same thing: a `targetPort` can be the number or the name of the port, and the order of a list usually does not matter.

```js
import { check, end, expect } from "./harness.mjs";
import { find, manifests } from "./kubernetes.mjs";

check("runs three copies", () => {
  expect("Deployment/web spec.replicas", 3, find(manifests(), "Deployment", "web")?.spec?.replicas);
});
end();
```

## Tests that the student writes (final project), or that come with a change to review

The file is `tests.mjs`. The student may not know JavaScript, so its tests are short and all look alike: they use only `test`, `assert.equal`, `assert.deepEqual` and the functions of the helper `kubernetes.mjs`, which already exists: do not create it. When your instructions ask for a public interface, list the kind and the name of each object, and the names of its containers and ports.

```js
import assert from "node:assert/strict";
import { test } from "node:test";

import { find, manifests } from "./kubernetes.mjs";

const objects = manifests();

test("runs three copies", () => {
  assert.equal(find(objects, "Deployment", "web")?.spec.replicas, 3);
});
```
