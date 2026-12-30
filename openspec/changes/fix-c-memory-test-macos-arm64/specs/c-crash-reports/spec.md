# Spec Delta

## Purpose

Tells students where their C code has a memory error, so that they can find it without reading binary addresses.

## ADDED Requirements

### Requirement: A memory error names the file and line
When AddressSanitizer stops a C case, the failure message MUST name the error, and the file and line where it happened. On a Mac this MUST also work if the system does not let other programs inspect the running program, as long as `atos` can read the compiled program.

#### Scenario: Normal run
- **WHEN** `trim.c` writes past the end of its memory
- **THEN** the message has `heap-buffer-overflow` and the line of `trim.c`

#### Scenario: The running program cannot be inspected on a Mac
- **WHEN** the same error happens and AddressSanitizer reports only a binary address
- **THEN** the message has `heap-buffer-overflow` and the line of `trim.c`, without the address

### Requirement: A missing line does not hide the error
If the line cannot be found, or there is no time left to look for it, the message MUST still name the error, and the other cases MUST still run.

#### Scenario: The line cannot be found
- **WHEN** a memory error happens and no tool can find its line
- **THEN** the message names the error and the next cases run

#### Scenario: No time left
- **WHEN** a memory error happens after the time limit for finding lines
- **THEN** the message names the error without a line and the next cases run
