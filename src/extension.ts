import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { Learn } from './learn';
import { withNotice, createTurn, messageOf } from './notices';
import { copilot, copilotModels } from './copilot';
import { Direct } from './direct';
import { askAI } from './chooseAI';
import { customizeTeacher } from './customizeTeacher';
import { CustomPrompts, useCustomPrompts } from './core/prompts';
import { Store, COURSE_FILE } from './core/store';
import { BEFORE, BUILD_FOLDER, AFTER } from './core/direct';
import { Exercise, readExercise } from './core/exercise';
import { evaluate as evaluateSolution, readLanguage } from './core/evaluator';
import { report, testsReport, projectReport } from './core/report';
import { PageState, teacherPage } from './core/page';
import { Fingerprint, Submission, checkSize, checkUnchanged, judgeExplanation, judgeUnchanged, readSolution, reviewSolution, reviewProject } from './core/teacher';
import { Status, Progress } from './core/progress';
import { CHANGE_FILE, STATEMENT_FILE, changeStatement, evaluateProject, PROJECT_DATA_FILE, readProject, logicOk, testsOk } from './core/project';
import { Panel } from './panel';

const appearance: Record<Status, { badge: string; color: string; text: string }> = {
  pending: { badge: '●', color: 'charts.red', text: 'Not started' },
  'in-progress': { badge: '●', color: 'charts.yellow', text: 'In progress' },
  completed: { badge: '✓', color: 'charts.green', text: 'Completed' },
};

export async function activate(context: vscode.ExtensionContext) {
  const store = new Store(context.globalStorageUri.fsPath);
  const prompts = new CustomPrompts(path.join(context.globalStorageUri.fsPath, 'prompts'));
  useCustomPrompts(prompts);
  const progress = new Progress({
    read: (id) => store.exercise(id).status,
    save: (id, status) => store.updateExercise(id, { status }),
  });
  const log = vscode.window.createOutputChannel('Learn SE Harness');
  const results = vscode.window.createOutputChannel('Learn SE Harness: Evaluation');
  const changes = new vscode.EventEmitter<undefined>();
  // The tests of the exercises that the AI creates, outside the student's folder
  const hiddenTestsFolder = path.join(context.globalStorageUri.fsPath, 'hidden-tests');
  // Exercise folder (as a URI) → exercise
  let exercises = new Map<string, Exercise>();

  async function findExercises() {
    const foundItems = new Map<string, Exercise>();
    for (const uri of await vscode.workspace.findFiles('**/exercise.json', '**/node_modules/**')) {
      try {
        const json = new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
        foundItems.set(vscode.Uri.joinPath(uri, '..').toString(), readExercise(json));
      } catch (error) {
        log.appendLine(`${uri.fsPath}: ${error instanceof Error ? error.message : error}`);
      }
    }
    exercises = foundItems;
    // The menus use this list to know where to show "Evaluate"
    void vscode.commands.executeCommand('setContext', 'learnSE.folders',
      [...foundItems].flatMap(([folder, { kind }]) => {
        const { fsPath } = vscode.Uri.parse(folder);
        return [fsPath, ...(kind ? ['start', BUILD_FOLDER, BEFORE, AFTER].map((c) => path.join(fsPath, c)) : [])];
      }));
    changes.fire(undefined);
  }

  /** An exercise has changed its status: the colors and the plan are updated. */
  function onChange(id: string) {
    changes.fire(undefined);
    void learn.onChange(id);
  }

  /** The exercise that a folder, or a file inside it, belongs to. */
  function exerciseAt(uri: vscode.Uri): { folder: vscode.Uri; exercise: Exercise } | undefined {
    for (const [folder, exercise] of exercises) {
      if (`${uri.toString()}/`.startsWith(`${folder}/`)) {
        return { folder: vscode.Uri.parse(folder), exercise };
      }
    }
    return undefined;
  }

  const exclusively = createTurn();

  /** Saves pending changes and runs the hidden tests. undefined if it is not possible or it is canceled. */
  async function evaluateFile(uri = vscode.window.activeTextEditor?.document.uri) {
    const found = uri && exerciseAt(uri);
    if (!found) {
      void vscode.window.showInformationMessage('Open a file from the exercise you want to evaluate.');
      return undefined;
    }
    const { folder, exercise } = found;
    const tests = [path.join(context.extensionPath, 'hidden-tests'), hiddenTestsFolder]
      .map((c) => path.join(c, exercise.id)).find((c) => existsSync(c));
    if (!tests) {
      void vscode.window.showWarningMessage(`"${exercise.title}" has no tests yet.`);
      return undefined;
    }
    const language = vscode.Uri.joinPath(context.extensionUri, 'languages', exercise.language).fsPath;
    if (!existsSync(language)) {
      void vscode.window.showWarningMessage(`The language "${exercise.language}" is not supported yet.`);
      return undefined;
    }
    if (exercise.kind) {
      // There is nothing to evaluate for free here: everything is done from its panel
      await direct.open({ folder: folder.fsPath, testsFolder: tests, exercise, language: { name: (await readLanguage(language)).name, folder: language } });
      return undefined;
    }
    // What is on disk is evaluated, so pending changes are saved first
    for (const doc of vscode.workspace.textDocuments) {
      if (doc.isDirty && exerciseAt(doc.uri)?.exercise === exercise && !await doc.save()) {
        throw new Error(`Could not save ${vscode.workspace.asRelativePath(doc.uri)}`);
      }
    }
    if (await progress.start(exercise.id)) { onChange(exercise.id); }

    // Read once and before the tests run: the green is only for these files
    const solution = await readSolution(folder.fsPath);
    checkSize(solution);
    const { code, statements, fingerprint } = solution;
    // In the project, the student writes README.md
    const statementFile = exercise.project ? STATEMENT_FILE : 'README.md';
    if (statements[statementFile] === undefined) { throw new Error(`${statementFile} is missing.`); }
    const submission: Submission = {
      exercise,
      language: (await readLanguage(language)).name,
      statement: statements[statementFile],
      code,
    };
    if (exercise.project) {
      if (!existsSync(path.join(tests, PROJECT_DATA_FILE))) { throw new Error('The data of this project is missing.'); }
      const project = await readProject(tests);
      const stage = store.exercise(exercise.id).stage ?? 'initial';
      if (stage === 'change') { submission.statement += `\n\n${changeStatement(project)}`; }
      const evaluation = await withNotice(`Evaluating "${exercise.title}"`, (signal) =>
        evaluateProject({ folder: folder.fsPath, languageFolder: language, project, stage, signal }));
      if (!evaluation) { return undefined; }
      results.replace(projectReport(exercise.title, evaluation));
      results.show(true);
      return {
        kind: 'project' as const, folder: folder.fsPath, submission, fingerprint, evaluation, project, stage,
        readme: statements['README.md'] ?? '',
      };
    }
    const evaluation = await withNotice(`Evaluating "${exercise.title}"`, (signal) => evaluateSolution({
      folder: folder.fsPath, languageFolder: language, testsFolder: tests, signal,
    }));
    if (!evaluation) { return undefined; }
    results.replace(report(exercise.title, evaluation));
    results.show(true);
    return { kind: 'exercise' as const, folder: folder.fsPath, submission, fingerprint, evaluation };
  }

  const ai = askAI;

  /** Records a review, to adapt the next exercises. */
  function record(id: string, newProblems: string[]) {
    const { reviews = 0, problems = [] } = store.exercise(id);
    store.updateExercise(id, { reviews: reviews + 1, problems: [...problems, ...newProblems].slice(-6) });
  }

  const direct = new Direct({ store, progress, log, ai, onChange, record });

  /** What the teacher's panel shows */
  let session: { folder: string; submission: Submission; fingerprint: Fingerprint; page: PageState } | undefined;

  async function ask(uri?: vscode.Uri) {
    const r = await evaluateFile(uri);
    if (!r) { return; }
    const { id, title } = r.submission.exercise;
    const { review: previous } = store.exercise(id);
    const review = await withNotice(`The teacher is reading your ${r.kind === 'project' ? 'project' : 'solution'}`, (signal) => (r.kind === 'project'
      ? reviewProject(ai(), { ...r.submission, readme: r.readme }, r.evaluation, r.stage, previous, signal)
      : reviewSolution(ai(), r.submission, r.evaluation, previous, signal)));
    if (!review) { return; }
    store.updateExercise(id, { review });
    record(id, review.problems.map((p) => p.cause));
    session = { ...r, page: { title, review, completed: false } };
    if (r.kind === 'project') {
      const parts = [
        { name: 'Business logic', ok: logicOk(r.evaluation) },
        { name: 'Your test cases', ok: testsOk(r.evaluation) },
        { name: 'README', ok: review.readme!.length === 0 },
      ];
      let { stage } = r;
      if (stage === 'initial' && parts.every((p) => p.ok)) {
        // Everything is right: the teacher asks for the last change
        await writeFile(path.join(r.folder, CHANGE_FILE), changeStatement(r.project));
        stage = 'change';
        store.updateExercise(id, { stage });
      }
      session.page.project = {
        parts, tests: testsReport(r.evaluation.tests), change: stage === 'change' ? r.project.change.text : undefined,
      };
    }
    show(session.page);
  }

  async function reply(answer: string) {
    if (!session?.page.review.question || session.page.completed) { return; }
    const current = session;
    current.page = { ...current.page, answer, verdict: undefined };
    try {
      const verdict = await judgeUnchanged(
        () => checkUnchanged(current.folder, current.fingerprint),
        () => withNotice('The teacher is reading your answer', (signal) =>
          judgeExplanation(ai(), current.submission, current.page.review.question!, answer, signal)));
      if (verdict?.accepted) {
        await progress.set(current.submission.exercise.id, 'completed');
        onChange(current.submission.exercise.id);
      }
      current.page = { ...current.page, verdict, completed: verdict?.accepted === true };
    } finally {
      show(current.page); // Also if it fails, to enable the button again
    }
  }

  const panel = new Panel('learnSE.teacher', 'Teacher', vscode.ViewColumn.Beside,
    ({ action, answer }) => { if (action === 'reply') { void exclusively(() => reply(answer ?? '')); } });
  const show = (p: PageState) => panel.show((nonce) => teacherPage(p, nonce));

  const learn = new Learn({
    context, store, progress, log, hiddenTestsFolder, ai,
    openDirect: async (folder) => {
      // It may have just been created and not been seen yet
      if (!exercises.has(vscode.Uri.file(folder).toString())) { await findExercises(); }
      await evaluateFile(vscode.Uri.file(folder)).catch((error: unknown) => void vscode.window.showErrorMessage(messageOf(error)));
    },
  });

  const decorator: vscode.FileDecorationProvider = {
    onDidChangeFileDecorations: changes.event,
    provideFileDecoration(uri) {
      const exercise = exercises.get(uri.toString());
      if (!exercise) { return undefined; }
      const { badge, color, text } = appearance[progress.status(exercise.id)];
      return new vscode.FileDecoration(badge, text, new vscode.ThemeColor(color));
    },
  };

  const watcher = vscode.workspace.createFileSystemWatcher('**/exercise.json');
  const courseWatcher = vscode.workspace.createFileSystemWatcher(`**/${COURSE_FILE}`);
  const findCourses = () => learn.findCourses();
  const inDevelopment = context.extensionMode !== vscode.ExtensionMode.Production;
  void vscode.commands.executeCommand('setContext', 'learnSE.development', inDevelopment);

  context.subscriptions.push(
    log,
    results,
    panel,
    learn,
    direct,
    changes,
    watcher,
    courseWatcher,
    courseWatcher.onDidCreate(findCourses),
    courseWatcher.onDidChange(findCourses),
    courseWatcher.onDidDelete(findCourses),
    vscode.workspace.onDidChangeWorkspaceFolders(() => Promise.all([findExercises(), findCourses()])),
    // The progress may have changed in another window
    vscode.window.onDidChangeWindowState(({ focused }) => { if (focused) { changes.fire(undefined); learn.refresh(); } }),
    watcher.onDidCreate(findExercises),
    watcher.onDidChange(findExercises),
    watcher.onDidDelete(findExercises),
    vscode.window.registerFileDecorationProvider(decorator),
    // When a file of the exercise is saved, it goes from red to yellow
    vscode.workspace.onDidSaveTextDocument(async ({ uri }) => {
      const exercise = exerciseAt(uri)?.exercise;
      if (exercise && !uri.path.endsWith('/exercise.json') && await progress.start(exercise.id)) {
        onChange(exercise.id);
      }
    }),
    vscode.commands.registerCommand('learnSE.learn', () => learn.open()),
    vscode.commands.registerCommand('learnSE.learnHere', (uri?: vscode.Uri) => learn.openHere(uri)),
    vscode.commands.registerCommand('learnSE.evaluate', (uri?: vscode.Uri) =>
      exclusively(async () => { await evaluateFile(uri); })),
    vscode.commands.registerCommand('learnSE.askTeacher', (uri?: vscode.Uri) => exclusively(() => ask(uri))),
    vscode.commands.registerCommand('learnSE.chooseAI', () => learn.changeAI()),
    vscode.commands.registerCommand('learnSE.customizeTeacher', () => customizeTeacher(prompts)),
    // Only for development: shows the three colors without spending anything
    vscode.commands.registerCommand('learnSE.changeStatus', async (id?: string, status?: Status) => {
      if (!inDevelopment) { return; }
      id ??= (await vscode.window.showQuickPick(
        [...exercises.values()].map((e) => ({ label: e.title, id: e.id })),
        { placeHolder: 'Which exercise?' },
      ))?.id;
      if (!id) { return; }
      status ??= (await vscode.window.showQuickPick(
        (Object.keys(appearance) as Status[]).map((e) => ({ label: appearance[e].text, status: e })),
        { placeHolder: 'Which status?' },
      ))?.status;
      if (!status) { return; }
      await progress.set(id, status);
      onChange(id);
    }),
  );

  await Promise.all([findExercises(), findCourses()]);
  // For the tests
  return { copilot, copilotModels, decorator, learn, direct, reply: (answer: string) => exclusively(() => reply(answer)), currentPage: () => session?.page };
}
