# Spec Delta

## Purpose

Makes sure that the student's own tests in the final project get credit only for the mistakes that they really find, and that the student knows when a run proved nothing.

## ADDED Requirements

### Requirement: A failing test catches the mistake
The system SHALL count a mistake as caught when the student's tests compile with the wrong program, finish and fail. A crash of the program during the tests is a failure. If the tests pass, the mistake is missed.

#### Scenario: An assertion fails
- **WHEN** a test expects an error for an empty title and the wrong program accepts it
- **THEN** the mistake is caught

#### Scenario: The wrong program crashes
- **WHEN** the mistake makes the program crash during a test
- **THEN** the mistake is caught

#### Scenario: All the tests pass
- **WHEN** all the student's tests pass with the wrong program
- **THEN** the mistake is missed

### Requirement: A repeated timeout can catch the mistake
When the tests do not finish with a wrong program, the system SHALL run them again with no other wrong program running. The mistake is caught only if they do not finish again and they took at most half of the time limit with the correct program. Not finishing means running out of time, printing too much, or being killed by the operating system.

#### Scenario: The mistake causes an infinite loop
- **WHEN** the tests are fast with the correct program and do not finish twice with the wrong one
- **THEN** the mistake is caught

#### Scenario: The computer was busy
- **WHEN** the tests do not finish the first time and pass the second time
- **THEN** the mistake is missed

#### Scenario: Slow tests
- **WHEN** the tests need more than half of the time limit with the correct program and do not finish with a wrong one
- **THEN** that run is inconclusive

### Requirement: A run that proves nothing is inconclusive
The system MUST NOT count a mistake as caught or missed when the tests do not compile with the wrong program, or cannot be run because of a problem on the computer. The other wrong programs SHALL still be checked.

#### Scenario: The tests do not compile with a wrong program
- **WHEN** the tests compile with the correct program but not with a wrong one
- **THEN** that run is inconclusive

#### Scenario: A problem on the computer
- **WHEN** a wrong program cannot be compiled in time or its tests cannot start, twice
- **THEN** that run is inconclusive, and the results of the other wrong programs are shown

#### Scenario: The student cancels
- **WHEN** the student cancels the evaluation
- **THEN** it stops and no result is shown

### Requirement: Inconclusive runs stop the green
The system MUST NOT accept the student's tests while any run is inconclusive.

#### Scenario: Everything else is right
- **WHEN** all the other mistakes are caught and one run is inconclusive
- **THEN** the part "Your test cases" is not done, and the project does not go to the next step

### Requirement: Inconclusive runs do not reveal the mistake
The system SHALL show how many runs were inconclusive, the reason and what to do. It MUST NOT show the mistake, its rule or any output of those runs, neither to the student nor to the teacher.

#### Scenario: One inconclusive run
- **WHEN** the tests do not compile with one wrong program
- **THEN** the report says that it happened with 1 wrong program and to use only what is listed in "What must exist"
- **AND** it does not contain the text of that mistake or the compiler's message

#### Scenario: The teacher's review
- **WHEN** the student asks the teacher with an inconclusive run
- **THEN** the teacher receives only the same lines that the student sees

### Requirement: The report says why the tests are not valid
The system SHALL tell apart tests that fail, do not compile and do not finish, both with the correct program and with the student's own code.

#### Scenario: Endless tests
- **WHEN** the student's tests do not finish with the correct program
- **THEN** the report says that they do not finish, and not that they reject a correct program

#### Scenario: The student's own code
- **WHEN** the tests accept the correct program but do not compile with the student's code
- **THEN** the report says that they do not compile with the student's code

### Requirement: New projects have wrong programs that can be tested
The system MUST NOT deliver a final project if its example tests do not compile with any of its wrong programs, before or after the last change.

#### Scenario: A wrong program breaks the public interface
- **WHEN** the example tests do not compile with a wrong program
- **THEN** the project is sent back to be corrected, and the student does not receive it
