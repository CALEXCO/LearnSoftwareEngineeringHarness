# Proposal

## Why

The instructions for the AI are spread over 22 files in 6 folders. To understand one agent you must open several files and follow shared fragments (`common.md`, `fixed-*.md`, `change-question.md`), and the folders do not match the agents: `direct/` mixes the client, the coding AI and the teacher.

## What Changes

- `prompts/` has exactly one Markdown file for each agent, with no subfolders:

  | File | Tasks |
  |---|---|
  | `interviewer.md` | interview, plan |
  | `exercise-creator.md` | create an exercise |
  | `gap-checker.md` | find what an exercise or project does not state |
  | `project-creator.md` | create the final project, create its change |
  | `direct-creator.md` | create a Specify exercise, create a Review exercise |
  | `client.md` | answer the student as the client |
  | `builder.md` | build the program from the student's spec |
  | `teacher.md` | review an exercise, the final project and a spec; judge an explanation and a correction |

- Each file has one section per task. Text shared by an agent's tasks is a section of the same file.
- Only the section of the current task is sent to the AI, with exactly the same text as today.
- The 22 current files are removed.
- The student sees no change. **Customize the Teacher** keeps its three choices, each one opens only its own instructions, and existing customized copies keep working.
- `README.md` and `CLAUDE.md` describe the new layout.

Out of scope: rewording any instruction, and changing which instructions the student can customize.

## Capabilities

### New Capabilities

None. This is a refactor: what the AI receives and what the student sees stay the same, so the change sets `skip_specs: true`.

### Modified Capabilities

None.

## Impact

- `prompts/`: all the files.
- `src/core/prompts.ts`: reads a section of a file instead of a whole file.
- The names passed to `prompt()` in `interview.ts`, `generator.ts`, `projectCreator.ts`, `directCreator.ts` and `direct.ts` (all in `src/core/`).
- `src/test/prompts.test.ts`, `README.md`, `CLAUDE.md`.
- No new dependencies. `scripts/package.mjs` already copies all of `prompts/`.
