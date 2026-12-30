# Proposal

## Why

An exercise can turn green with files that nobody reviewed:

- **README not compared**: `readCode` skips the final project's `README.md`, so it can change after the review.
- **README read late**: it is read after the tests run, separately from the code.
- **No check after the verdict**: files can change while the teacher reads the explanation.
- **Binary files not compared**: the tests can use them, but `readCode` ignores them.

## What Changes

- The green applies only to the exact files that were evaluated, including `README.md`, the statement files and binary files.
- The files are compared twice: before judging the explanation, and again before marking the exercise completed.
- If something changed, the exercise stays yellow and the message names the changed files. Undoing the changes is enough to continue.
- The size limit applies only when evaluating, so it does not hide which file changed.
- **Specify** exercises get the same second check for `SPEC.md`. Today they have only the first one. Their panel also keeps the student's answer if a check fails.
- A solution with symbolic links is not evaluated: the message names the link. Today the tests follow links, but the teacher never sees them.

Out of scope:

- Changes after the green: the exercise stays green.
- **Review** exercises: the answers are not in files.
- The step from the first stage of the project to `CHANGE.md`: it is not the green, and everything is evaluated again after it.

## Capabilities

### New Capabilities

- `exercise-approval`: when an exercise can turn green, and which version of the files that applies to.

### Modified Capabilities

None.

## Impact

- `src/core/teacher.ts`, `src/extension.ts`, `src/direct.ts`.
- `src/test/teacher.test.ts`, `src/test/project.test.ts`, and the callers in `teacher.live.ts` and `project.live.ts`.
- `README.md`.
- No changes to the AI instructions, the stored data or the dependencies.
