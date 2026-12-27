- This is not a programming language: the student writes a `Containerfile` and Quadlet files, and never JavaScript. Where your instructions speak of code, functions and signatures, use instructions, stages and the configuration of the image. "Compile" means that the files have a valid format and `COPY` finds its files.
- The files are read, but no image is built and no container is started. Practice only what can be seen in the files: stages, order of the layers, users, configuration, ports, volumes, health checks, secrets that must not stay in the image, or how containers, networks and volumes are connected with Quadlet. Never test the size of an image, the result of a `RUN` or `podman` commands.
- The student's files are in the root folder: `Containerfile`, or Quadlet files such as `web.container`, `data.volume`, `app.network` and `app.pod`. Other files, such as `app.py`, exist only so that `COPY` can use them: they are complete in the starter files, very short, and the student does not change them.
- Never use a file whose name starts with a dot, such as `.containerignore`.
- Use full names for the images, with a fixed version: `docker.io/library/python:3.13-slim`.
- The starter files are valid, and have the comment "TODO: write your solution" on its own line where the student works. A `Containerfile` has at least a `FROM`, and a `.container` file has at least `Image=`.
- The statement says everything that the tests need: names of the stages, users, paths, ports and keys.
- There is exactly one hidden test file: `hidden.mjs`. It is a JavaScript module that imports `check`, `expect`, `fail` and `end` from `./harness.mjs`, and `containerfile` and `quadlet` from `./podman.mjs`. Its last line is `end();`.
- `expect(what, expected, actual)` compares by value, also inside objects and lists, and without converting types: `80` and `"80"` are different. Fail in any other way with `fail("message")`.
- `what` names the field as the student writes it, for example `USER in the final image`, not the JavaScript code.
- `containerfile()` returns the list of stages: `{ from, as, instructions, config }`. The final image is `containerfile().at(-1)`.
  - `config` is what the image ends up with: `{ env, labels, ports, volumes, user, workdir, entrypoint, cmd }`. `ports` is a list of strings, such as `["8080"]`. `entrypoint` and `cmd` are a list in the exec form and a string in the shell form.
  - Each instruction is `{ line, name, flags, value, args }`. `COPY` and `ADD` also have `sources` and `destination`: `COPY --from=build /app .` is `{ name: "COPY", flags: { from: "build" }, sources: ["/app"], destination: "." }`.
- `quadlet("web.container")` returns `{ Container: { Image: ["docker.io/library/nginx:1.29"] } }`: every value is a list, because a key can be repeated.
- Accept every correct way to write the same thing: a relative or an absolute destination, one `RUN` or several, `USER app` or its number if the statement gives both.

```js
import { check, end, expect } from "./harness.mjs";
import { containerfile } from "./podman.mjs";

check("does not run as root", () => {
  expect("USER in the final image", "app", containerfile().at(-1).config.user);
});
end();
```

## Tests that the student writes (final project), or that come with a change to review

The file is `tests.mjs`. The student may not know JavaScript, so its tests are short and all look alike: they use only `test`, `assert.equal`, `assert.deepEqual` and the functions of the helper `podman.mjs`, which already exists: do not create it. When your instructions ask for a public interface, list the files, the names of the stages, and the users, paths and ports.

```js
import assert from "node:assert/strict";
import { test } from "node:test";

import { containerfile } from "./podman.mjs";

const image = containerfile().at(-1);

test("does not run as root", () => {
  assert.equal(image.config.user, "app");
});
```
