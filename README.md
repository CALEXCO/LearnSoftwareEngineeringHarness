# Learn SE Harness

A VS Code extension to learn software engineering: a short interview, a plan with small practical exercises, an AI teacher, and a final project. It teaches in US English and works with any programming language that has a folder in `languages/`.

## Install it

You need what you want to learn (see the next table) and one of these AIs, signed in: the `claude` CLI, the `codex` CLI, or GitHub Copilot in VS Code.

1. Download [`learn-se-harness.vsix`](https://github.com/CALEXCO/LearnSoftwareEngineeringHarness/releases/latest/download/learn-se-harness.vsix). This link always has the latest version.
2. In VS Code, open the Command Palette (Cmd+Shift+P), run **Extensions: Install from VSIX...** and choose that file.

| To learn | Install |
|---|---|
| Go, Python, Rust or Java | Go 1.24 or later, Python 3, `rustc` or a JDK |
| C | A C compiler and `make`. On a Mac: `xcode-select --install` |
| JavaScript | Node.js 22 or later |
| TypeScript | Node.js 22 or later, and TypeScript 5.7 or later: `npm install -g typescript` |
| Elixir | Elixir 1.15 or later. On a Mac: `brew install elixir` |
| Kubernetes, Helm or Podman | `kubectl`, `helm` or `podman`, and Node.js 22 or later, which runs the tests |

Kubernetes, Helm and Podman exercises need no cluster and no Podman machine: the tests read your files, but deploy nothing and build no images.

It then works in any folder. VS Code does not update it by itself: to get a new version, repeat both steps and reload the window. You keep your courses and your progress.

## Choose the AI

Press **Change** at the bottom of the **Learn** panel, or run **Learn SE Harness: Choose the AI** from the Command Palette. The AI creates your exercises and reviews your work, and you can change it at any time without losing your progress.

| AI | What it uses | Setting for the model |
|---|---|---|
| Claude (default) | The `claude` command and your Claude account | `learnSE.claudeModel` |
| Codex | The `codex` command and your ChatGPT account | `learnSE.codexModel` |
| GitHub Copilot | The GitHub account that is signed in to VS Code | `learnSE.copilotModel` |

The first time you use Copilot, VS Code may ask for your permission. Some Copilot models cannot be used by extensions: if you see that message, choose **Auto**.

## Customize the teacher

Press **Customize the teacher** at the bottom of the **Learn** panel, or run **Learn SE Harness: Customize the Teacher** from the Command Palette. Choose what to change: how it reviews an exercise, how it reviews the final project, or how it checks your explanation. Your copy opens as a Markdown file. Edit it and save it: the teacher uses it from the next review, in all your courses.

- Write `{language}` where you want the name of the language.
- Some rules always apply, whatever you write: the teacher does not give you the solution or a grade, trusts the tests, accepts only an explanation that shows understanding, and answers in US English.
- To go back, open the same list and press the arrow next to a customized item. Your version goes to the trash.
- When you update the extension, your version stays as it is.

## Use it in several projects

Right-click a folder in the Explorer and choose **Learn Here**:

- If the folder is part of a course, its plan opens and it becomes the current course.
- If it is not, a new course is created inside it. If it already contains courses, you choose one or start another.

The status bar shows the current course, for example **Learn: Go Basics**. When the window has several courses, press it to switch.

Your progress belongs to the course, not to the folder that you open: you can open the course folder directly, move it or rename it. Do not delete its `course.json`, which identifies it. The progress is kept in the extension's storage on this computer.

## Develop it

You need [Node.js](https://nodejs.org) 22 or later and a copy of this repository.

1. Run `npm install`.
2. Open this folder in VS Code and press **F5** (on a Mac, usually **fn+F5**), or choose **Run > Start Debugging** from the menu. Another window opens with the sample courses.
3. Save a change in `go-course/02-maps/maps.go`: the folder turns from red to yellow.
4. Press **Evaluate** (the flask, at the top right of the editor), or right-click the exercise folder. The result appears in the output panel. It is free.
5. Press **Ask the Teacher** (the mortarboard, next to the flask). When all the tests pass, the teacher asks you a question. When your answer shows that you understand your solution, the folder turns green.

To see the colors for free, run **Learn SE Harness: Change exercise status (development only)** from the Command Palette (Cmd+Shift+P).

`npm test` checks everything without using the AI.

### Install it from the source code

This creates `learn-se-harness.vsix` with your changes and installs it. Then reload the window.

```bash
npm install
npm run package
code --install-extension learn-se-harness.vsix
```

### Publish a version

1. Change the version, for example to 0.2.0: `npm version 0.2.0 --no-git-tag-version`.
2. Commit the change and merge it into `main`.
3. Tag that commit of `main` with `v` and the same version, and push the tag:

   ```bash
   git switch main
   git pull
   git tag v0.2.0
   git push origin v0.2.0
   ```

GitHub Actions runs the tests, creates the file and publishes it as a release. If the tag does not match the version in `package.json`, or a test fails, it publishes nothing. A published version is never replaced: to correct it, publish a higher one.

## Learn a topic

Press **Learn** in the status bar, at the bottom left, or right-click a folder and choose **Learn Here**. Say what you want to learn, answer up to 5 questions and review the plan. When you accept it, a folder with the first two exercises is created inside the open folder, or the one you chose. You ask for the next ones from the plan, two at a time, and they take into account how you did before.

You only receive an exercise if:

1. The reference solution passes all the tests, twice.
2. Three solutions with typical mistakes do not pass.
3. The starter code compiles, but does not pass.
4. The statement says everything that the tests demand (the AI checks this).

If something fails, it is corrected up to twice. After that it is thrown away and a new one is started.

## Learn to direct an AI

If you know a language and want to learn to develop with AI, the plan can include exercises in which you write no code. They open in the **Direct** panel.

| Exercise | What you do | What must be right |
|---|---|---|
| **Specify** | A client makes a vague request. You ask questions, write `SPEC.md` and press **Build**. An AI programs it, and it sees only your spec and the code in `start/`. | The program passes the hidden tests, and your spec covers all the rules of the client. If the AI guessed a missing rule, it does not count. |
| **Review** | An AI made a change, and its tests pass, but it has 2 or 3 mistakes. You give the line of each one and say what goes wrong. | You find all the mistakes and do not report code that is right. |

If the program is wrong, you correct the spec, not the code. When everything is right, you answer one question and the folder turns green.

The client answers only what you ask. **Build** uses your AI account each time, and saves the program in `build/`.

These exercises are also checked before you receive them. In a Specify exercise, an AI must be able to build the program with all the rules, and must fail with the request alone. In a Review exercise, the tests that you see do not find the mistakes, but the hidden tests find each one.

## The final project

It unlocks when all the exercises of the plan are complete. You write three things, and all three are required:

| Part | How it is checked |
|---|---|
| Business logic | Hidden tests for every business rule |
| **Your own test cases** | They run against a correct program, which they must accept, and against programs with one mistake each, which they must catch |
| README | The teacher compares it with your code |

When the three are right, the teacher asks for one small change to the rules (`CHANGE.md`), and your code, tests and README must follow it. Then you answer one question about it, and the project turns green.

There is no grade, and the number of tests does not matter: only whether they find mistakes.

## The teacher

It uses the AI that you choose, with your account: each review and each answer counts toward your usage or costs money. It has no tools to read your files, and never receives the hidden tests or the reference solution.

The instructions for the AI are in `prompts/`, in one Markdown file for each agent: `interviewer.md`, `exercise-creator.md`, `gap-checker.md`, `project-creator.md`, `direct-creator.md`, `client.md`, `builder.md` and `teacher.md`.

- Each task of the agent is a section that starts with a line such as `# review-exercise`. The AI receives only the section of its task, without that line. Do not write another line with only `# ` and a name in lowercase: it would start a new section.
- The code fills in the names in braces, such as `{language}`. `{common}` is the `common` section of the same file.
- The `fixed-*` sections of `teacher.md` are the rules that a student cannot change: they are added only to customized instructions.

If you change the instructions, these scripts try them with the real Claude, and use your account. To try them with Codex, add `codex` at the end, for example `npm run try-direct -- python codex`:

| Script | What it does |
|---|---|
| `npm run try-teacher` | Reviews 14 solutions and 6 explanations |
| `npm run try-creator -- python` | Interview, plan and two exercises with a simulated student |
| `npm run try-project -- python` | Creates a final project, and a simulated student solves it |
| `npm run try-direct -- python` | Creates a Specify and a Review exercise, and a simulated student does them |

Leave out the language to try all of them.

## Structure

- `src/core/`: the core. It does not depend on VS Code.
  - `interview.ts` interview and plan, `generator.ts` exercises, `projectCreator.ts` and `project.ts` final project, `evaluator.ts` running tests, `store.ts` courses and progress, `ai.ts`, `claude.ts` and `codex.ts` the AIs, `teacher.ts` teacher, `directCreator.ts` and `direct.ts` exercises to direct an AI.
- `src/extension.ts`, `src/learn.ts`, `src/direct.ts`, `src/chooseAI.ts`, `src/customizeTeacher.ts` and `src/copilot.ts`: connect the core with VS Code.
- `prompts/`: the instructions for the AI.
- `languages/<language>/`: how to build and run each language.
- `examples/`: sample exercises. A folder is an exercise if it has a valid `exercise.json`.
- `hidden-tests/<id>/`: the tests of the sample exercises. Those of the exercises and projects that the AI creates are in the extension's storage: if you copy a course to another computer, you cannot evaluate it there.

## Add a language

You do not need to change the code. Create `languages/<language>/` with:

- `language.json`:
  - `name`, `check` (a command that succeeds if the language is installed), `run` and, if needed, `build`, `env` and `courseFiles`.
  - `studentTests`, for the final project and the Review exercises: the `file` with the tests, how to `build` and `run` them (it must exit with an error code when a test fails), the `command` that students type, and optional `helpers`.
- `guide.md`: tells the AI how to write exercises and tests in that language.
- A harness that prints the result of each case, each order at the start of a line:

```text
@@case name of the case
@@pass
@@case another case
@@fail why it failed
@@end
```

The student's solution, the language folder and the hidden tests are copied together to a temporary folder, and the commands run there. See `languages/python/` for an example.

## Warning

Evaluating runs the student's code on your computer, without isolation. Creating exercises and projects, and pressing **Build**, also run code written by the AI. Only open courses that you trust.

## Not done yet

- More ways to direct an AI: vibe coding, delegating a task to an agent, and the full OpenSpec cycle.
- A final project in which the AI writes the code. For now, you write it yourself in every course.
- Exercises that build images or use a real cluster.
- More languages, and more AIs: the OpenAI API and OpenCode.
- Learning from inside Claude Code, Codex or OpenCode, without VS Code.
