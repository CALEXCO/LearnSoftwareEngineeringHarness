# Tasks

## 1. Run the student's tests

- [x] 1.1 Add `signal` to `RunResult` in `src/core/process.ts`. Verify with a test that a program that kills itself with `SIGKILL` reports it, without `cutoff`
- [x] 1.2 Add `did-not-finish` and `milliseconds` to `TestRun` in `src/core/evaluator.ts`. Verify with Python tests: an infinite loop, too much output and a `SIGKILL` give `did-not-finish`, and a crash gives `fail`
- [x] 1.3 Run the tests of every language in `project.test.ts`. Verify that a failed assertion is still `fail`, also in C

## 2. Judge the wrong programs

- [x] 2.1 In `src/core/project.ts`, write the function that turns the runs of one wrong program into caught, missed or inconclusive, with the second try. It receives the function that runs the tests. Verify with a fake one: every row of the table in `design.md`, a second try that passes, and slow tests with no second try
- [x] 2.2 Make that function throw again if the evaluation was canceled. Verify with a test
- [x] 2.3 Use it in `evaluateProject`, with the second tries after the batch and one at a time. Verify with a test that a mistake with an infinite loop is caught
- [x] 2.4 Add `do-not-finish`, `inconclusive` and `onTheirs` to `StudentTestsResult`, and update `testsOk`. Verify with a test that one inconclusive run is enough to not accept the tests
- [x] 2.5 Test `evaluateProject` with a wrong program that does not compile. Verify that the others are still checked and that the result does not contain the text of that mistake

## 3. Show the results

- [x] 3.1 Write the messages of `design.md` in `testsReport`. Verify with a test for each one, with 1 and 2 programs
- [x] 3.2 Show the `?` lines as rows in `src/core/page.ts`. Verify with a test that the mark is there and the text is escaped
- [x] 3.3 Add the rule about `?` lines to `review-project` in `prompts/teacher.md`. Verify with a test that the message to the teacher has the `?` line and not the text of the mistake
- [x] 3.4 In "The final project" in `README.md`, explain when a mistake is caught and what an inconclusive run is. Verify by reading it

## 4. Create projects

- [x] 4.1 In `checkBase`, reject a wrong program that does not compile with the example tests, and do not count it as "already caught". Verify with a test that the problem goes back to the AI
- [x] 4.2 Do the same in `checkChange`. Verify with a test

## 5. Integration check

- [x] 5.1 Run `npm test`. Verify that there are no failures that did not happen before the change
- [ ] 5.2 Ask the user before this one, because it spends AI quota: run `npm run try-project -- python`. Verify that the project is created and that a good student still completes it
