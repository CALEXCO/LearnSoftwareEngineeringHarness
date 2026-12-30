# Tasks

## 1. Core

- [x] 1.1 In `src/core/teacher.ts`, replace `readCode` with `readSolution`, and update its callers, including the `*.live.ts` files. Verify that `npm run compile` passes
- [x] 1.2 Update the `readCode` tests in `teacher.test.ts` and `project.test.ts`: same `code`, README in `statements`, and `fingerprint` with the README and a binary file but not `exercise.json`, `target/` or hidden files. Verify that they pass
- [x] 1.3 Make `readSolution` reject symbolic links. Verify with a test that the error names the link
- [x] 1.4 Replace `sameCode` with `changedFiles`. Verify with a test for a changed README, a changed binary, an added file, a deleted file and no changes
- [x] 1.5 Move the size limit from `readSolution` to `checkSize`. Verify with a test that a big binary added later is named by `checkUnchanged`, and that `checkSize` rejects it
- [x] 1.6 Add `judgeUnchanged`. Verify with tests: a change before does not call the AI, a change during an accepted verdict throws, a rejected verdict is returned, and no change returns the accepted verdict

## 2. Teacher's panel

- [x] 2.1 In `evaluateFile` and `ask`, take the statement, the README and the fingerprint from the one `readSolution` call. Verify with grep that `src/extension.ts` does not read `README.md` or `PROJECT.md` anywhere else
- [x] 2.2 In `reply`, use `judgeUnchanged` with the message in `design.md`, before `progress.set`. Verify that it compiles and that the green is set only after it returns
- [x] 2.3 In "The teacher" in `README.md`, say that changing any file after the review, also the README, means undoing the change or asking again. Verify by reading it

## 3. Specify exercises

- [x] 3.1 In `src/direct.ts`, use `judgeUnchanged` for `SPEC.md`, and save the verdict only after it returns. Verify that it compiles and that Review exercises work as before (`npm test`)
- [x] 3.2 In `explain`, save the answer without a verdict before the first check. Verify by reading that no failure after that loses it

## 4. Integration check

- [x] 4.1 Run `npm test`. Verify that there are no failures that did not happen before the change
- [x] 4.2 Ask the user before this one, because it spends AI quota. With F5, change the README of a final project after the review, and then a file while an answer is judged. Verify that neither turns green, that the messages name the file, and that undoing the change lets the answer be judged
