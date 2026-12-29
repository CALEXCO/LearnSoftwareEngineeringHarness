# Tasks

## 1. Baseline

- [x] 1.1 Copy `prompts/` to a temporary folder outside the repository (it is not in git), and verify with `diff -r` that the copy is identical
- [x] 1.2 Compile, and with a temporary script outside the repository save as JSON the output of `prompt()` for the 15 tasks and `teacher/change-question`, and of `teacherPrompt()` for the three customizable tasks with and without a customized copy, using fixed values for every placeholder. Verify that the JSON has 22 non-empty texts

## 2. One file per agent

- [x] 2.1 Create the 8 files in `prompts/` with the sections in `design.md`, moving the text without rewording it. In `teacher.md` include `change-question`, `fixed-review` and `fixed-explanation`. Verify that every old file is in a section, or placed directly in `client.md` in the case of `direct/common.md`
- [x] 2.2 In `src/core/prompts.ts`, read a section of `prompts/<agent>.md`, take `{common}` from the same file, throw an error that names a missing section, and update the comment at the top. Keep `TEACHER_PROMPTS` and the storage paths. Verify that it compiles
- [x] 2.3 Change the names passed to `prompt()` in `interview.ts`, `generator.ts`, `projectCreator.ts`, `directCreator.ts` and `direct.ts` as in the table of `design.md`. Verify with grep that no old name is left in `src/`
- [x] 2.4 Run the script of 1.2 with the new names, and verify that the 22 texts are identical to the baseline
- [x] 2.5 Delete the 6 old folders in `prompts/`, and verify that only the 8 files are left
- [x] 2.6 Update `src/test/prompts.test.ts`: `prompts/` has only `.md` files and no folders; the code uses every section; no section name is repeated in a file; every placeholder is known, and `{common}` has its section; a missing section throws. Verify that `npm test` passes, except for failures that already happened before the change
- [x] 2.7 Add a test that the customizable tasks are exactly `review-exercise`, `review-project` and `judge-explanation`, and that opening each one writes only its section, with no heading and no text from `judge-correction`, `review-spec` or `fixed-*`. Verify that it passes
- [x] 2.8 Update "Change the instructions for the AI" in `README.md` (one file per agent, sections, `common`, `fixed-*`, and no other line with only `# name`) and the `prompts/` item in `CLAUDE.md`, including `teacher/judge-correction` as the example of a prompt that must not be customizable. Verify with grep that neither file mentions the old paths

## 3. Integration check

- [x] 3.1 Run `npm run package`, and verify with `unzip -l learn-se-harness.vsix` that it contains the 8 prompt files and none of the old ones
