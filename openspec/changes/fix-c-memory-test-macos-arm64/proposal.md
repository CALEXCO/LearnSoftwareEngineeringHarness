# Proposal

## Why

The cause is the **symbols step**, not the test: on a Mac, AddressSanitizer runs `atos` to turn an address into a file and line, and a sandbox can block it.

- **When it fails**: `atos` must inspect the running process. Codex's sandbox does not let it, so the report falls back to `(target/hidden:arm64+0x100002adc) in trim+0x3b0`.
- **When it works**: outside a sandbox, on the same ARM64 Mac, `npm test` passes.
- **Not the symbols themselves**: the program has them. `atos -o target/hidden` finds `trim.c:10` even inside the sandbox.
- **Not the processing**: `harness.h` copies the report as it is.
- **Not the expectation**: the student needs the file and line, so the test is right to ask for `trim.c`.

The review does not say how it ran the tests. That it used a sandbox is an inference: the message is the same.

## What Changes

- If the report of a memory error on a Mac has an address instead of a line, the C harness finds the line in the compiled program.
- A new free test blocks `atos` in the report, so the failure is checked without a sandbox.
- The existing test does not change.

Out of scope:

- Linux: it does not use `atos`.
- Making the whole `npm test` pass inside a sandbox.

## Capabilities

### New Capabilities

- `c-crash-reports`: what the student is told when their C code has a memory error.

### Modified Capabilities

None.

## Impact

- `languages/c/harness.h` and `src/test/evaluator.test.ts`.
- No changes in `src/core/`, the dependencies or `README.md`.
