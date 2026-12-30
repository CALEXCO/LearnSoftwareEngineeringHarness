# exercise-approval Specification

## Purpose

Makes sure that a completed exercise means that the teacher approved exactly the files that were evaluated, and not a later version.

## Requirements

### Requirement: The green applies to the evaluated files
The system MUST NOT mark an exercise completed if any evaluated file was changed, added or deleted since the evaluation started. Evaluated files are all those that the tests receive, including `README.md`, the statement files and binary files.

#### Scenario: Nothing changed
- **WHEN** the teacher accepts the explanation and the files are the evaluated ones
- **THEN** the exercise turns green

#### Scenario: The project's README changed after the review
- **WHEN** the student changes the final project's `README.md` after the review and sends an answer
- **THEN** the answer is not judged and the project does not turn green

#### Scenario: A file changed while the tests ran
- **WHEN** a file changes during the evaluation, stays changed, and the student later sends an answer
- **THEN** the answer is not judged and the exercise does not turn green

#### Scenario: A file was added or deleted
- **WHEN** the student adds or deletes a file of the solution after the review and sends an answer
- **THEN** the answer is not judged and the exercise does not turn green

#### Scenario: Files that are not evaluated
- **WHEN** only files that the tests do not receive change, such as those in `target/` or `__pycache__/`
- **THEN** the exercise can turn green

### Requirement: The files are checked again after the verdict
When the teacher accepts an explanation, the system MUST compare the files again before marking the exercise completed.

#### Scenario: A file changed while the teacher was reading
- **WHEN** an evaluated file changes while the explanation is judged, and the teacher accepts it
- **THEN** the exercise does not turn green and the verdict is not shown as accepted

#### Scenario: The explanation is rejected
- **WHEN** the teacher rejects the explanation
- **THEN** the student sees the teacher's comment, even if a file changed meanwhile

### Requirement: The student knows what changed
When a change stops the approval, the system SHALL name the changed files and say to undo the changes or ask the teacher again.

#### Scenario: One file changed
- **WHEN** `README.md` changed after the review and the student sends an answer
- **THEN** the message names `README.md` and says to undo the changes or ask the teacher again
- **AND** the answer that the student wrote stays in the panel

#### Scenario: A big compiled program was added
- **WHEN** the student compiles a program over the size limit into the solution after the review and sends an answer
- **THEN** the message names that program, and does not say that the solution is too big

#### Scenario: The change is undone
- **WHEN** the student gives the files their reviewed content again and sends an answer
- **THEN** the answer is judged without a new review

### Requirement: Specify exercises follow the same rule
The system MUST NOT mark a Specify exercise completed if `SPEC.md` is different from the spec that was built, before or after the explanation is judged.

#### Scenario: The spec changed while the teacher was reading
- **WHEN** `SPEC.md` changes while the explanation is judged, and the teacher accepts it
- **THEN** the exercise does not turn green and the message says to undo the changes or build again
- **AND** the answer that the student wrote stays in the panel

### Requirement: Solutions with symbolic links are not evaluated
The system MUST NOT evaluate a solution that contains a symbolic link among the files that the tests would receive.

#### Scenario: A linked file
- **WHEN** the student evaluates a solution that contains a symbolic link
- **THEN** no tests run, and the message names the link and says to replace it with the file
