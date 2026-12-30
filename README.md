<p align="center"><img src="media/icon.png" width="128" alt="Learn SE Harness icon"></p>

# Learn SE Harness

A VS Code extension to learn software engineering by doing it. You say what you want to learn, and an AI prepares a course for you: a short interview, a plan with small practical exercises, a teacher that reviews your work, and a final project.

The teacher gives you hints, not solutions. An exercise is complete only when its tests pass **and** you can explain your solution.

It teaches in US English, inside your own editor, and works with any programming language that has a folder in `languages/`: today C, Elixir, Go, Java, JavaScript, Python, Rust and TypeScript, and also Kubernetes, Helm and Podman.

## Contents

- [What it does](#what-it-does)
  - [The teacher](#the-teacher)
  - [How exercises are checked](#how-exercises-are-checked)
  - [Exercises to direct an AI](#exercises-to-direct-an-ai)
  - [The final project](#the-final-project)
- [Examples](#examples)
  - [Start a course](#start-a-course)
  - [Review the plan](#review-the-plan)
  - [Solve an exercise](#solve-an-exercise)
  - [Evaluate your code](#evaluate-your-code)
  - [Ask the teacher](#ask-the-teacher)
  - [Direct an AI](#direct-an-ai)
- [Install it in VS Code](#install-it-in-vs-code)
  - [What each topic needs](#what-each-topic-needs)
- [Choose the AI](#choose-the-ai)
- [Customize the teacher](#customize-the-teacher)
- [Use it in several projects](#use-it-in-several-projects)
- [Warning](#warning)
- [Develop it](#develop-it)
  - [Install it from the source code](#install-it-from-the-source-code)
  - [Publish a version](#publish-a-version)
  - [Change the instructions for the AI](#change-the-instructions-for-the-ai)
  - [Add a language](#add-a-language)
  - [Structure](#structure)
- [Not done yet](#not-done-yet)
- [License](#license)

## What it does

| Step | What happens |
|---|---|
| **Interview** | You say what you want to learn and answer up to 5 questions, so that the plan starts at your level. |
| **Plan** | You get units with short exercises and a final project. You can ask for changes before you accept it. |
| **Exercises** | They are created two at a time, as folders with a statement and starter code. The next ones take into account how you did before. |
| **Evaluation** | Hidden tests run your code and show which cases fail. It is free and does not use the AI. |
| **Teacher** | It reads your code and the test results, explains what fails and gives you a hint. When all the tests pass, it asks you a question. |
| **Final project** | You write the code, your own test cases and a README, and then adapt them to a change. |

The color of each exercise folder shows your progress:

| Color | Meaning |
|---|---|
| Red ● | Not started |
| Yellow ● | In progress |
| Green ✓ | Completed: the tests pass and you explained your solution |

There are no grades.

### The teacher

It uses the AI that you choose, with your account: each review and each answer counts toward your usage or costs money. It has no tools to read your files, and never receives the hidden tests or the reference solution.

The green is only for the files that the teacher reviewed. If you change, add or delete any file after the review, also the README, undo the change or ask the teacher again.

### How exercises are checked

You only receive an exercise if:

1. The reference solution passes all the tests, twice.
2. Three solutions with typical mistakes do not pass.
3. The starter code compiles, but does not pass.
4. The statement says everything that the tests demand (the AI checks this).

If something fails, it is corrected up to twice. After that it is thrown away and a new one is started.

### Exercises to direct an AI

If you know a language and want to learn to develop with AI, the plan can include exercises in which you write no code. They open in the **Direct** panel.

| Exercise | What you do | What must be right |
|---|---|---|
| **Specify** | A client makes a vague request. You ask questions, write `SPEC.md` and press **Build**. An AI programs it, and it sees only your spec and the code in `start/`. | The program passes the hidden tests, and your spec covers all the rules of the client. If the AI guessed a missing rule, it does not count. |
| **Review** | An AI made a change, and its tests pass, but it has 2 or 3 mistakes. You give the line of each one and say what goes wrong. | You find all the mistakes and do not report code that is right. |

If the program is wrong, you correct the spec, not the code. When everything is right, you answer one question and the folder turns green.

The client answers only what you ask. **Build** uses your AI account each time, and saves the program in `build/`.

These exercises are also checked before you receive them. In a Specify exercise, an AI must be able to build the program with all the rules, and must fail with the request alone. In a Review exercise, the tests that you see do not find the mistakes, but the hidden tests find each one.

### The final project

It unlocks when all the exercises of the plan are complete. You write three things, and all three are required:

| Part | How it is checked |
|---|---|
| Business logic | Hidden tests for every business rule |
| **Your own test cases** | They run against a correct program, which they must accept, and against programs with one mistake each, which they must catch |
| README | The teacher compares it with your code |

When the three are right, the teacher asks for one small change to the rules (`CHANGE.md`), and your code, tests and README must follow it. Then you answer one question about it, and the project turns green.

Your test cases catch a mistake when a test fails, or when the mistake keeps them from finishing, as with an infinite loop. If they do not finish, they run again to make sure that the computer was not just busy.

A line with `?` means that a run proved nothing, for example because your tests did not compile with that program. It says what to do, and the project cannot go on until it is solved.

There is no grade, and the number of tests does not matter: only whether they find mistakes.

## Examples

This is a sample course, from the first question to the first completed exercise. The AI writes each course, so yours will be different.

### Start a course

Open a folder and press **Learn** in the status bar, at the bottom left, or right-click a folder and choose **Learn Here**. Say what you want to learn and press **Start**.

![The Learn panel asks what you want to learn](media/screenshots/start.png)

Some questions include a short program, to find out what you already know. Choose an option or answer in your own words.

![An interview question about a short Go program](media/screenshots/interview.png)

### Review the plan

Read the plan and, if something does not fit, say what to change at the bottom of the panel. When you accept it, a folder with the first two exercises is created inside the open folder, or the one you chose.

![A plan with units, exercises and a final project](media/screenshots/plan.png)

### Solve an exercise

The statement opens next to the file that you have to complete. When you save a change, the folder turns from red to yellow.

![The statement of an exercise next to its starter code](media/screenshots/exercise.png)

### Evaluate your code

Press **Evaluate** (the flask, at the top right of the editor), or right-click the exercise folder. Here, one of the five cases fails.

![The result of the tests, with one failed case](media/screenshots/evaluate.png)

### Ask the teacher

Press **Ask the Teacher** (the mortarboard, next to the flask). The teacher says where the problem is and gives you a hint, and may show the same idea in a different problem.

![The teacher explains a problem and gives a hint](media/screenshots/teacher.png)

Fix your code and ask again. When all the tests pass, the teacher asks you a question. When your answer shows that you understand your solution, the folder turns green.

![An accepted explanation and a completed exercise](media/screenshots/completed.png)

When you complete the exercises that you have, open the plan and ask for the next ones.

### Direct an AI

In a Specify exercise, you write `SPEC.md` instead of code. Here, the AI built the program from the spec, but one case fails because the spec does not say what happens when two rules apply to the same order.

![A spec, what the AI built from it, and what the spec does not say](media/screenshots/specify.png)

## Install it in VS Code

The extension is not in the Marketplace: you download its file and install it.

1. Check that you have [VS Code](https://code.visualstudio.com) 1.100 or later, and one of these AIs, signed in: the `claude` CLI, the `codex` CLI, or GitHub Copilot in VS Code.
2. Install [what you want to learn](#what-each-topic-needs).
3. Download [`learn-se-harness.vsix`](https://github.com/CALEXCO/LearnSoftwareEngineeringHarness/releases/latest/download/learn-se-harness.vsix). This link always has the latest version.
4. In VS Code, open the Command Palette (Cmd+Shift+P on a Mac, Ctrl+Shift+P on Windows and Linux), run **Extensions: Install from VSIX...** and choose that file.
5. Open the folder where you want your courses and press **Learn** in the status bar.

If you prefer the terminal, this replaces step 4, in the folder of the download: `code --install-extension learn-se-harness.vsix`.

It works in any folder. VS Code does not update it by itself: to get a new version, repeat steps 3 and 4 and reload the window. You keep your courses and your progress.

### What each topic needs

| To learn | Install |
|---|---|
| Go, Python, Rust or Java | Go 1.24 or later, Python 3, `rustc` or a JDK |
| C | A C compiler and `make`. On a Mac: `xcode-select --install` |
| JavaScript | Node.js 22 or later |
| TypeScript | Node.js 22 or later, and TypeScript 5.7 or later: `npm install -g typescript` |
| Elixir | Elixir 1.15 or later. On a Mac: `brew install elixir` |
| Kubernetes, Helm or Podman | `kubectl`, `helm` or `podman`, and Node.js 22 or later, which runs the tests |

Kubernetes, Helm and Podman exercises need no cluster and no Podman machine: the tests read your files, but deploy nothing and build no images.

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

## Warning

Evaluating runs the student's code on your computer, without isolation. Creating exercises and projects, and pressing **Build**, also run code written by the AI. Only open courses that you trust.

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

### Change the instructions for the AI

They are in `prompts/`, in one Markdown file for each agent: `interviewer.md`, `exercise-creator.md`, `gap-checker.md`, `project-creator.md`, `direct-creator.md`, `client.md`, `builder.md` and `teacher.md`.

- Each task of the agent is a section that starts with a line such as `# review-exercise`. The AI receives only the section of its task, without that line. Do not write another line with only `# ` and a name in lowercase: it would start a new section.
- The code fills in the names in braces, such as `{language}`. `{common}` is the `common` section of the same file.
- The `fixed-*` sections of `teacher.md` are the rules that a student cannot change: they are added only to customized instructions.

Package and install the extension again to use your changes. These scripts try them with the real Claude, and use your account. To try them with Codex, add `codex` at the end, for example `npm run try-direct -- python codex`:

| Script | What it does |
|---|---|
| `npm run try-teacher` | Reviews 14 solutions and 6 explanations |
| `npm run try-creator -- python` | Interview, plan and two exercises with a simulated student |
| `npm run try-project -- python` | Creates a final project, and a simulated student solves it |
| `npm run try-direct -- python` | Creates a Specify and a Review exercise, and a simulated student does them |

Leave out the language to try all of them.

### Add a language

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

### Structure

- `src/core/`: the core. It does not depend on VS Code.
  - `interview.ts` interview and plan, `generator.ts` exercises, `projectCreator.ts` and `project.ts` final project, `evaluator.ts` running tests, `store.ts` courses and progress, `ai.ts`, `claude.ts` and `codex.ts` the AIs, `teacher.ts` teacher, `directCreator.ts` and `direct.ts` exercises to direct an AI.
- `src/extension.ts`, `src/learn.ts`, `src/direct.ts`, `src/chooseAI.ts`, `src/customizeTeacher.ts` and `src/copilot.ts`: connect the core with VS Code.
- `prompts/`: the instructions for the AI.
- `languages/<language>/`: how to build and run each language.
- `examples/`: sample exercises. A folder is an exercise if it has a valid `exercise.json`.
- `hidden-tests/<id>/`: the tests of the sample exercises. Those of the exercises and projects that the AI creates are in the extension's storage: if you copy a course to another computer, you cannot evaluate it there.
- `media/`: the icon (`icon.png` is made from `icon.svg`) and the screenshots of this file.

## Not done yet

- More ways to direct an AI: vibe coding, delegating a task to an agent, and the full OpenSpec cycle.
- A final project in which the AI writes the code. For now, you write it yourself in every course.
- Exercises that build images or use a real cluster.
- More languages, and more AIs: the OpenAI API and OpenCode.
- Learning from inside Claude Code, Codex or OpenCode, without VS Code.

## License

[MIT](LICENSE): you can use, change and share the code if you keep the copyright notice.
