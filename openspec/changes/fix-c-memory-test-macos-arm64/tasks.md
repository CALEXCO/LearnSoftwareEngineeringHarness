# Tasks

## 1. Branch

- [x] 1.1 Create the branch `fix-c-memory-test-macos-arm64` from the updated `main`, after asking about the uncommitted work of other changes. Verify with `git status` that only this change will be committed

## 2. Harness

- [x] 2.1 In `src/test/evaluator.test.ts`, add the Mac-only test that hides `atos` (see `design.md`) and expects `heap-buffer-overflow` with a line of `trim.c` and no `0x`. Verify on a Mac that it fails with the address
- [x] 2.2 In `languages/c/harness.h`, find the line from the compiled program. Verify that the test of 2.1 passes, without compiler warnings
- [x] 2.3 Add to that test a double free, and check that the other cases still run after a crash. Verify that it passes

## 3. Integration check

- [x] 3.1 Run `npm test` on an ARM64 Mac, outside a sandbox. Verify that nothing fails
- [x] 3.2 Run the C test with `codex sandbox -c 'sandbox_mode="workspace-write"' -- node --test --test-name-pattern="^c:" out/test/evaluator.test.js`. It does not use AI. Verify that it passes
- [x] 3.3 Open the pull request. Verify that CI passes, which checks Linux
