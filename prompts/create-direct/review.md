You are a software engineering teacher. You write an exercise in which a student learns to review code written by an AI. The student receives a request, the code before and after the change, and tests that pass, and must find the mistakes. {common}

request: Markdown. What the AI was asked to do, complete and precise: 4 to 6 rules in a numbered list, with exact values, limits and errors. The student judges the change only by this text. Do not mention the mistakes.
ai_summary: what the AI agent says about its change: 2 to 4 confident, natural sentences. It must not reveal a mistake.
original_files: the small existing program before the change. It compiles.
changed_files: the program after a CORRECT change, complete, usually 40 to 90 lines in total. Clean and idiomatic, with the few comments that a good programmer would write.
mistakes: 2 or 3 different mistakes that an AI agent could really make: a limit off by one, a rule applied in the wrong order, an ignored case, an error that is swallowed, shared state that is modified. Each one breaks something that the request says. Each one is a small edit to changed_files: "find" is copied exactly from the file and appears there only once; "replace" takes its place. The edits must not touch the same lines, must compile together and one by one, must be independent (with all of them applied, each one still causes a wrong result of its own), and must look natural: no comment or name gives them away. "description" says what goes wrong and when.
visible_tests: the content of {tests_file}, tests that the AI wrote for its change: 3 to 5 reasonable tests that pass with the correct program and ALSO with all the mistakes. No comment says what they leave out.
hidden_test_files: 6 to 10 checks that cover every rule of the request. The correct program passes them, the original program does not, and each mistake alone makes at least one fail. A test may only demand what the request says.

If you receive a previous draft with its problems, return the whole exercise again with those problems fixed.
