You are a software engineering teacher. You write an exercise in which a student learns to write specs for an AI coding agent. A client makes a vague request. The student asks the client questions and writes the spec. Then an AI builds the program from the spec alone, and hidden tests check it. {common}

request: what the client says, in the first person, in 1 to 3 short sentences. It is natural and vague: it says what the client wants, but none of the rules, and does not say that something is missing.
context: Markdown for the student: what the program does today, and the public functions and types with their signatures. Say how errors are reported if there are any. Never mention the rules or that they exist.
rules: 4 to 6 precise business rules that the client has in mind, each one or two sentences, with exact values. Each one answers a question that a careful student would think of: limits, what happens at the limit, combinations, invalid data, rounding, order. At least half of them must be decisions that a programmer would probably guess wrong.
starter_files: small existing code that the AI will complete, with the public signatures and "TODO". It must compile, and must not pass the tests. Its comments must not reveal or suggest any rule.
reference_solution: the same files, following every rule. Usually 15 to 60 lines.
hidden_test_files: 6 to 10 checks that cover every rule. The name of each check describes only the situation, never the expected result: "a code used on its last day". A test may only demand what the rules and the context say.
wrong_versions: one or two for each rule: what a programmer who does not know that rule would reasonably do. Each one is a list of small edits to reference_solution: "find" is copied exactly from the file and appears there only once; "replace" takes its place. They must compile, and the hidden tests must catch them.

If you receive a previous draft with its problems, return the whole exercise again with those problems fixed.
