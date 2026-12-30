# Design

## Context

- `runStudentTests` (`src/core/evaluator.ts`) returns `pass`, `fail` or `do-not-compile`. A timeout is a `fail`. A slow compilation or a command that cannot start throws an error.
- `evaluateProject` (`src/core/project.ts`) runs the wrong programs 4 at a time, and counts everything except `pass` as caught.
- `src/` cannot have language-specific logic, so only the build step, the exit code, the signal and the time are available.

## Goals / Non-Goals

**Goals:**
- The mistake's text never enters the data of an inconclusive run, so no later code can show it.

**Non-Goals:**
- Telling a failed assertion from a crash. Both catch the mistake, and the exit codes are different in each language.
- Knowing in advance which mistakes cause infinite loops. A mistake may loop only with some tests.

## Decisions

### `runStudentTests` returns `did-not-finish` and the time

- New result `did-not-finish`: a cutoff (`time` or `output`), or a `SIGKILL` that we did not send. The system sends it when the memory runs out, which an infinite loop can cause.
- Other signals are a `fail`: `assert` in C ends with `SIGABRT`.
- `RunResult` gets the `signal`, and `TestRun` gets `milliseconds`: the time of the run step only, without compiling.
- Infrastructure errors still throw. The caller decides what they mean.

### What each result means

| Result | Correct program | Wrong program |
|---|---|---|
| `pass` | Continue | Missed |
| `fail` | `reject-correct` | Caught |
| `do-not-compile` | `do-not-compile` | Inconclusive: `do-not-compile` |
| `did-not-finish` | New kind `do-not-finish` | Try again, then caught, or inconclusive: `too-slow` |
| Error | The evaluation stops with the error, as today | Try again, then inconclusive: `could-not-run` |

- Only an error with the correct program stops everything: nothing can be checked without it.
- If `signal` is aborted, the error is always thrown again. Canceling is not an inconclusive run.

### The second try runs after the batch, one at a time

- The first try shares the computer with other compilations, so a timeout there proves little.
- The result of the second try is the one that counts.
- If the correct program took more than half of `STUDENT_TESTS_TIMEOUT_MS` (5 of 10 seconds), a timeout is `too-slow` with no second try.
- Printing too much does not depend on the speed, but follows the same rule to keep only one.
- The student's own code and the correct program get one try. No credit depends on them.

### Inconclusive runs are only counts

`StudentTestsResult` of kind `ran` changes:

- `inconclusive: Partial<Record<'do-not-compile' | 'too-slow' | 'could-not-run', number>>`. No texts, no output.
- `onTheirs: TestRun['result'] | 'could-not-run'` replaces `passOnTheirs`.
- `testsOk` needs nothing missed, nothing inconclusive and `onTheirs === 'pass'`.

The student could still guess: the named mistakes minus the ones they know. Accepted, because the other mistakes are named as today.

### Messages

`?` marks an inconclusive run. `page.ts` shows it as a row with its own mark.

- `? They do not compile with 1 wrong program, so it was not checked. Use only what is listed in "What must exist".`
- `? They are too slow to check 1 wrong program. Make them faster.`
- `? 1 wrong program could not be checked because of a problem on this computer. Evaluate again.`
- `✗ They do not finish with a correct program. Look for a loop that never ends, or a very slow test.`
- `✗ They do not compile with your own code`, `✗ They do not finish with your own code`, `? They could not run with your own code because of a problem on this computer. Evaluate again.`

### The teacher does not explain inconclusive runs

`teacher.md` (`review-project`) says that a `?` line proves nothing about the tests: repeat its advice and never guess the mistake. A student who customized that prompt keeps the old text, but the lines explain themselves.

### New projects are checked with the example tests

- `checkBase` and `checkChange` (`src/core/projectCreator.ts`) report a problem if the example tests do not compile with a wrong program.
- So, in an evaluation, a compile error points to the student's tests, and the advice is right.
- In `checkBase`, only `fail` and `did-not-finish` count as "already caught".

## Risks / Trade-offs

- [An existing project has a wrong program that never compiles with any tests] → It would stay inconclusive and block the green. Unlikely: every wrong program already compiled with the hidden tests.
- [Each infinite loop adds up to 10 seconds] → Accepted. Few mistakes cause one, and a false catch is worse.
- [A computer that is slow both times] → It can still count as a catch. The half-limit rule makes it unlikely.
- [In Python or JavaScript, a missing name fails when it runs, not when it compiles] → It counts as a failure. Telling them apart needs language-specific logic.
