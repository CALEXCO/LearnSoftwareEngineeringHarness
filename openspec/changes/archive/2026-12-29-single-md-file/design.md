# Design

## Context

See `proposal.md` for the motivation. What shapes the approach:

- `prompt('<folder>/<name>', values)` in `src/core/prompts.ts` reads one file, replaces `{common}` with the `common.md` of its folder and then fills in the known `{name}` values.
- `teacherPrompt` uses the student's copy if they changed it, and adds the matching `fixed-*` rules at the end. The copies are in the extension's global storage as `prompts/<task>.md`, with the text as first opened in `prompts/originals/<task>.md`.
- Some prompts receive hidden data (`judge-correction` gets the planted mistakes, `review-spec` the client's rules). The student must never be able to customize them.
- `prompts/` is not committed yet, so git cannot recover a deleted file.

## Goals / Non-Goals

**Goals:**
- One file per agent, readable from top to bottom.
- The text sent to the AI is byte for byte the same as before.

**Non-Goals:**
- Moving into `prompts/` the short texts that are still in the code (`REVIEW_QUESTION`, `'always null.'`).
- Removing repeated wording between agents.

## Decisions

### Sections marked by a level 1 heading

A section starts at a line that is only `# ` and a kebab-case name, and ends at the next one or at the end of the file:

```markdown
# common

Write everything in simple, clear US English...

# project

You are a software engineering teacher. ... {common}
```

The heading is not sent, and the section is trimmed. The pattern is `^# ([a-z][a-z-]*)\r?$` per line. No current instruction has such a line: the `"# "` in the exercise creator is in the middle of a sentence. Every file uses sections, also those with one task, so there is only one rule.

*Alternatives:* YAML or front matter needs a parser and makes the text harder to edit. HTML comments as markers are invisible in a preview. Sending the whole file would spend more tokens and mix the output rules of different tasks.

### Keep names as `<agent>/<task>`

`prompt()` keeps its signature. The part before the slash is now the file and the rest is the section:

| Today | New name |
|---|---|
| `interview/interview`, `interview/plan` | `interviewer/interview`, `interviewer/plan` |
| `create-exercise/create` | `exercise-creator/create` |
| `create-exercise/find-gaps` | `gap-checker/find-gaps` |
| `create-project/project`, `create-project/change` | `project-creator/project`, `project-creator/change` |
| `create-direct/specify`, `create-direct/review` | `direct-creator/specify`, `direct-creator/review` |
| `direct/client` | `client/answer` |
| `direct/build` | `builder/build` |
| `direct/review-spec`, `direct/judge-correction` | `teacher/review-spec`, `teacher/judge-correction` |
| `teacher/*` | the same names |

`gap-checker` is its own agent because it reviews the work of both creators independently.

### `{common}` is the `common` section of the same file

`interviewer.md`, `project-creator.md`, `direct-creator.md` and `teacher.md` have one. In `teacher.md` only `review-spec` and `judge-correction` use it, as today. `client.md` has one task, so the text of `direct/common.md` goes directly in its place.

### A missing section is an error

`prompt()` throws an error that names the agent and the task. An empty instruction would otherwise reach the AI unnoticed.

### The student's copies do not change

`TEACHER_PROMPTS`, its keys and the storage paths stay the same, so there is nothing to migrate. `CustomPrompts.open` writes only the chosen section, without its heading. It must never write the whole `teacher.md`, which now also has the instructions about hidden data. A test fixes the list of customizable tasks and checks what is opened.

## Risks / Trade-offs

- [Text changes by accident while moving it] → Save the output of every prompt before the change and compare it afterwards. As the text is identical, the paid `try-*` scripts are not needed.
- [Deleted files cannot be recovered from git] → Copy `prompts/` outside the repository first, and delete the old files only after the comparison passes.
- [A future `# word` line inside an instruction would cut it] → The test fails for any section that the code does not use and for repeated names. The README explains the rule.
- [`teacher.md` is long, about 110 lines] → Accepted: it is the cost of one file per agent.
