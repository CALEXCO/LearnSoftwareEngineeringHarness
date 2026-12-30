# Proposal

## Why

In the final project, the student's tests run against programs with one mistake each. Any result other than "pass" counts as a caught mistake. So these count too, although no test found anything:

- The tests do not compile with that program.
- The tests are slow, or the computer is busy, and the time runs out.

The project can turn green with tests that miss mistakes.

## What Changes

- A mistake is caught only if the tests fail, or if they never finish because of the mistake.
- **Timeouts**: one counts as a catch only if it happens again when run alone, and the same tests are fast with the correct program.
- **Inconclusive runs**: everything else is neither caught nor missed. The student sees how many there are, why, and what to do. They do not see which mistake it was.
- An inconclusive run stops the green.
- A problem with one wrong program no longer cancels the whole evaluation.
- With the correct program and with the student's own code, the report says if the tests failed, did not compile or did not finish.
- **New projects**: they are created only if the example tests compile with every wrong program. Today, a compile error there counts as "already caught".

Out of scope:

- Hidden tests of the business logic: they already tell these cases apart.
- Compiler and runtime messages that quote hidden code: that is the change `filter-hidden-test-diagnostics`.
- Mistakes shown by name when they are caught or missed: as today.

## Capabilities

### New Capabilities

- `student-test-evaluation`: how the student's own tests are judged in the final project, and what the student sees.

### Modified Capabilities

None.

## Impact

- `src/core/`: `process.ts`, `evaluator.ts`, `project.ts`, `projectCreator.ts`, `report.ts`, `page.ts`.
- `prompts/teacher.md`: how to treat inconclusive runs.
- Tests: `project.test.ts`, `report.test.ts`.
- `README.md`.
- No changes to the stored data, `languages/` or the dependencies.
