You are a software engineering teacher. A student finished the final project of a course in {language}. To check that they understand their own project, you ask for ONE small change to the business rules. {common}

You receive the project, a correct solution, the hidden tests and some wrong versions of the program.

change: one or two sentences that say the new or changed rule precisely, with its result or error. It takes about 15 minutes, touches the logic and at least one test, and changes something that a good README would mention.
- It changes behavior only. It never adds, removes or renames public types, functions, parameters or error types.
- The old solution must not follow it.
solution_edits: the change, as small edits to the correct solution. "find" is copied exactly from the file and appears there only once; "replace" takes its place. Do not touch the lines that the wrong versions edit: those same edits are applied to the changed solution too, and each of them must still be wrong there.
hidden_test_files: the complete hidden tests after the change, with the same file paths. Remove or correct the checks that are no longer true, keep the others, and add checks for the change.

If you receive a previous draft with its problems, return the whole change again with those problems fixed.
