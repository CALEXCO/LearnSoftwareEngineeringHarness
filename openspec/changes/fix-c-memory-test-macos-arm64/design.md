# Design

## Context

- `harness_explain` (`languages/c/harness.h`) takes the message from the `SUMMARY: AddressSanitizer:` line.
- A prototype of this design gave `trim.c:11` in Codex's sandbox, through the real `evaluate`. The current harness gave the address there.

## Goals / Non-Goals

**Goals:**
- The same message with and without a sandbox.

**Non-Goals:**
- Changing the message when `atos` cannot run at all: it keeps the address, as today.

## Decisions

### Find the line in `harness.h`, from the compiled program

- After reading the report, if `cause` has `(<program>:<arch>+0x<address>)`, run `/usr/bin/atos -o <program> -arch <arch> <address>`.
- It reads the file on disk, so it needs no permission to inspect a process.
- From `trim (in hidden) (trim.c:10)`, write `heap-buffer-overflow trim.c:10 in trim`, the same format as a normal report.
- `<program>` can be a relative path (`target/hidden`) or an absolute one.
- If `atos` fails or its output has no line, `cause` stays as it was.

### Only on a Mac, and only when needed

- The code goes inside `#ifdef __APPLE__`.
- A normal report has no address, so it starts no extra program.
- It is skipped if `harness_late()`, like the other searches for lines.

### Run `atos` with `fork` and `execl`, not `popen`

The path of the program goes as an argument. With a shell, a strange folder name could break the command.

### The test hides `atos` with `PATH`

- The test copies `languages/c` and changes `run` in `language.json` to `env PATH=/nonexistent ./target/hidden`.
- AddressSanitizer looks for `atos` in `PATH`, so it gives the same message as the sandbox. The harness uses the full path, so it still finds it.
- The test runs only on a Mac (`process.platform === 'darwin'`).

## Risks / Trade-offs

- [CI runs on Linux, so it never runs this code] → Run `npm test` on a Mac when `harness.h` changes.
- [A future `atos` or AddressSanitizer changes its format] → The message keeps the address, and the new test fails on a Mac.
- [`atos` is slow on a busy computer] → `harness_late()` stops new searches, and the 5-second limit of the tests still applies.
