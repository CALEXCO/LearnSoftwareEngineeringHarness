# Learn SE Harness

A VS Code extension to learn software engineering: an interview, a plan with short exercises, an AI teacher and a final project. `README.md` explains how it is used. `AGENTS.md` is a symbolic link to this file: edit only `CLAUDE.md`.

## Rules of the product

- Everything is in **US English**: what the student sees (UI, messages, file names, JSON keys, generated content and `README.md`) and the code (file names, identifiers, comments and tests).
- It must work for any programming language. Do not put language-specific logic in `src/`: it goes in `languages/<language>/`.
- Only the teacher turns an exercise green, and only when the tests pass and the student explains the solution. There are no grades.
- The student never sees hidden tests, reference solutions, client rules or planted mistakes: not in the course folder, not in messages. The teacher does not receive the hidden tests or the reference solution either.
- In the final project, the student's own test cases are evaluated too.
- Nothing that an AI generates reaches the student before it is checked by running it.
- The AI that creates and reviews has no tools and reads only what it is sent.

## Commands

```bash
npm test                 # Compiles and runs all the free tests. Run it after every change
npm run package          # Creates learn-se-harness.vsix
node --test --test-name-pattern="text" "out/test/*.test.js"   # Some tests, after compiling
```

`npm run try-teacher`, `try-creator`, `try-project` and `try-direct` call a real AI and **spend the user's money or quota**: ask before running them. Run them after changing the instructions for the AI. `-- python` limits the last three to one language, and a final `codex` uses Codex instead of Claude.

F5 (fn+F5 on a Mac) opens a window with the extension and the sample courses. The installed extension does not change until you package and install it again.

## Structure

- `src/core/`: the core. It must not import `vscode`.
  - `ai.ts`: the contract of an AI (`AskAI`: instructions, message and JSON Schema in, checked object out). `claude.ts` and `codex.ts` implement it.
  - `interview.ts` interview and plan; `generator.ts`, `projectCreator.ts`, `directCreator.ts` create and check content; `evaluator.ts`, `project.ts`, `direct.ts` evaluate the student; `teacher.ts` the teacher.
  - `store.ts`: courses and progress, one file each in the extension's global storage. `course.json` identifies a course folder even if it moves.
  - `page.ts`, `coursePage.ts`, `directPage.ts`: the HTML of the panels.
- `prompts/<agent>.md`: the instructions for the AI, one file per agent with a `# <task>` section for each task. `prompts.ts` loads the section `<agent>/<task>` and fills in `{name}` and `{common}` (the `common` section of the same file). Do not write instructions in the code. The student can change the three in `TEACHER_PROMPTS`; the `fixed-*` sections have the rules that they cannot change. Never add to `TEACHER_PROMPTS` a prompt that receives hidden data, such as `teacher/judge-correction`.
- `src/*.ts`: the VS Code part. `copilot.ts` is here because it needs the VS Code API.
- `src/test/*.test.ts`: free tests with a fake AI. `*.live.ts`: the paid ones.
- `languages/`, `hidden-tests/`, `examples/`: described in `README.md`.
- `media/`: the icon and the screenshots of `README.md`. `package.mjs` takes the images out of the packaged README, because VS Code would show them broken.

## Conventions

- TypeScript in strict mode, no runtime dependencies. Do not add any without asking.
- Text from the student or an AI is untrusted: escape it in HTML (`escapeHtml`, `richText`), wrap it with `compose` in messages, and check paths before writing files.
- Never overwrite the student's work.
- A new AI goes in `PROVIDERS` (`ai.ts`), `chooseAI.ts` and the settings in `package.json`. If it does not guarantee the format, use `withFormat`.
- Update `README.md` when something visible changes.

## Branches and releases

- `main` is protected: never commit to it or push to it directly. Every change goes through a pull request, and CI must pass.
- Before the first edit, start a short branch from the updated `main`. Name it after the change (`fix-panel`, `add-ruby`), not after a version. If there is uncommitted work that is not yours, ask before you switch branches.
- One change per branch. Commit only the files of that change, and do not reuse a branch that is already merged.
- Merging does not publish anything. Only pushing a `v<version>` tag does: follow "Publish a version" in `README.md`, and wait for CI to pass on `main` before you tag.
- Use a patch version (`0.1.1`) for fixes only, and a minor version (`0.2.0`) for new features or breaking changes.
- Never move, delete or reuse a published tag. To correct a release, publish a higher version.
- Ask the owner before you merge a pull request, push a tag or change a release.
