# Design

## Context

- `evaluateFile` (`src/extension.ts`) reads the code first and then runs the tests on the live folder. `ask` reads the README later.
- `isPartOfSolution` (`src/core/evaluator.ts`) decides what the tests receive.
- The free tests cannot import `vscode`, so the logic to test must be in `src/core/`.

## Goals / Non-Goals

**Goals:**
- One reading of the folder gives what the teacher sees and what is compared.
- The order of the checks has free tests.

**Non-Goals:**
- Running the tests on a frozen copy of the folder.

## Decisions

### One reading: `readSolution` replaces `readCode`

`readSolution(folder)` in `src/core/teacher.ts` reads each file once and returns:

| Field | Content |
|---|---|
| `code` | The same as `readCode` today |
| `statements` | The text of `README.md`, `PROJECT.md` and `CHANGE.md`, if they exist |
| `fingerprint` | Path → SHA-256 of the bytes, for every file that passes `isPartOfSolution` |
| `size` | The bytes of the files that count toward the limit: all except the statement files, as today |

- `evaluateFile` takes the statement and the project's README from `statements`. A missing statement is still an error; a missing project README is still `''`.
- The teacher receives the same as today. The README does not go into `code`, because it is already sent as `student_readme`.
- `readSolution` does not apply the size limit: `checkSize` does, and only `evaluateFile` calls it. So a big program that appears after the review is named, instead of giving the size error.
- A symbolic link throws an error, so nothing runs.

### The fingerprint is taken before the tests run

The comparison before the green uses that first fingerprint. So it also detects changes made during the tests or the review, without more checks.

### `changedFiles(before, now)` replaces `sameCode`

- It returns the sorted paths that were changed, added or deleted. The message needs the names.
- `checkUnchanged(folder, fingerprint)` reads the folder again and throws the message with those names.

### One function sets the order: `judgeUnchanged(check, judge)`

- In `src/core/teacher.ts`: runs `check`, then `judge`, and `check` again only if the verdict is accepted.
- `check` throws an error with the message for the student.
- A rejected verdict skips the second check: the student already paid for that comment.
- `reply` (`src/extension.ts`) and the Specify exercises (`src/direct.ts`) use it, and save the verdict and the green only after it returns.
- The Specify exercises save the answer without a verdict before the first check. Their panel is drawn from what is saved, so the answer is not lost.

### Messages

- Teacher: `These files have changed since the review: README.md. Undo the changes, or ask the teacher again.`
- Specify: `Your spec has changed since the last build. Undo the changes, or build again.`
- Undoing works because the content is compared, and it is free: a new review costs quota.
- Link: `"data.txt" is a link. Replace it with the file to evaluate your solution.`

## Risks / Trade-offs

- [A file changes and goes back to the same content during the tests] → Accepted. The approved files are still the ones that were read first.
- [A program compiled outside `target/` counts as an added file] → The message names it. The test commands that we give the student write only to ignored folders.
- [Unsaved changes in the editor are not detected in the teacher's panel] → Accepted, as today: what is on disk is what was evaluated.
