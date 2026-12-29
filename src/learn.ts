import { existsSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { withNotice, createTurn, messageOf } from './notices';
import {
  Store, courseContaining, isInside, COURSE_FILE, courseIdOf, courseMarker, newCourseId, courseSummary,
} from './core/store';
import { chooseAI, chosenAI } from './chooseAI';
import { AskAI } from './core/ai';
import { createDirect } from './core/directCreator';
import { createProject } from './core/projectCreator';
import { Course, createFolder, saveDirect, saveExercise, saveFinalProject, projectReady, nextPositions } from './core/course';
import { exercisesOf, AvailableLanguage, Profile, Plan, proposePlan, nextStep } from './core/interview';
import { SPEC_FILE } from './core/direct';
import { Kind } from './core/exercise';
import { isInstalled, readLanguage } from './core/evaluator';
import { EarlierExercise, createExercise, Assignment } from './core/generator';
import { ProjectStatus, coursePage, Screen } from './core/coursePage';
import { Status, Progress } from './core/progress';
import { CHANGE_FILE, STATEMENT_FILE } from './core/project';
import { Message, Panel } from './panel';

const ACTIVE = 'active';
const DRAFT = 'draft';
const BATCH_SIZE = 2;
const OPEN_BUTTON = 'Open Folder';

/** An unfinished interview */
interface Draft { screen: Screen; destination: string }
interface FoundCourse { id: string; folder: string; course: Course }

const chooseFolder = () => vscode.commands.executeCommand('workbench.action.files.openFolder');
const isInterviewing = ({ kind }: Screen) => kind === 'question' || kind === 'proposal';

interface Dependencies {
  context: vscode.ExtensionContext;
  store: Store;
  progress: Progress;
  log: vscode.OutputChannel;
  /** The hidden tests of the created exercises */
  hiddenTestsFolder: string;
  ai: () => AskAI;
  /** Opens the panel of a direct exercise */
  openDirect: (folder: string) => Promise<void>;
}

/** The interview, the plan and the creation of exercises. */
export class Learn implements vscode.Disposable {
  private busy = false;
  private readonly turn = createTurn(() => void vscode.window.showInformationMessage('Wait until the AI finishes, or cancel it first.'));
  private readonly panel = new Panel('learnSE.learn', 'Learn', vscode.ViewColumn.One,
    (m) => void this.receive(m));
  private readonly statusBarItem = vscode.window.createStatusBarItem('learnSE.learn', vscode.StatusBarAlignment.Left);
  private screen: Screen = { kind: 'start' };
  /** Where the next course will be created */
  private destination?: string;
  /** The courses in this window: id → folder */
  private foundCourses = new Map<string, string>();

  constructor(private readonly d: Dependencies) {
    const draft = this.draft;
    if (draft) { ({ screen: this.screen, destination: this.destination } = draft); }
    this.statusBarItem.name = 'Learn SE Harness';
    this.statusBarItem.command = 'learnSE.learn';
    this.statusBarItem.show();
    this.refresh();
  }

  get current(): Screen {
    if (this.screen.kind !== 'course') { return this.screen; }
    return this.active ? this.courseScreen() : this.startScreen(); // Its folder may have been deleted
  }

  private get draft() { return this.d.context.workspaceState.get<Draft>(DRAFT); }

  /** The courses that are still in this window. */
  get courses(): FoundCourse[] {
    return [...this.foundCourses].flatMap(([id, folder]) => {
      const course = courseIdOf(folder) === id ? this.d.store.course(id, folder) : undefined;
      return course ? [{ id, folder, course }] : [];
    }).sort((a, b) => a.course.plan.title.localeCompare(b.course.plan.title));
  }

  /** The chosen course or, if none has been chosen, the first one. */
  private get active(): FoundCourse | undefined {
    const { courses } = this;
    const id = this.d.context.workspaceState.get<string>(ACTIVE);
    return courses.find((c) => c.id === id) ?? courses[0];
  }

  /** Finds the courses inside the open folders, and the one that contains each of them. */
  async findCourses() {
    const files = await vscode.workspace.findFiles(`**/${COURSE_FILE}`, '**/node_modules/**');
    const openFolders = (vscode.workspace.workspaceFolders ?? []).map((c) => c.uri.fsPath);
    const createdPositions = new Map(this.foundCourses); // Those that are gone are discarded when they are read
    for (const filePath of [...openFolders, ...files.map((f) => path.dirname(f.fsPath))]) {
      const c = courseContaining(filePath);
      if (c && courseIdOf(createdPositions.get(c.id) ?? '') !== c.id) { createdPositions.set(c.id, c.folder); }
    }
    this.foundCourses = createdPositions;
    if (this.screen.kind === 'start' && !this.panel.opened && this.active) {
      this.screen = this.courseScreen();
    }
    this.refresh();
  }

  /** Shows the active course and its progress again. */
  refresh() {
    const title = this.active?.course.plan.title.replaceAll('`', '');
    this.statusBarItem.text = `$(mortar-board) Learn${title ? `: ${title.length > 30 ? `${title.slice(0, 29)}…` : title}` : ''}`;
    this.statusBarItem.tooltip = this.courses.length > 1 ? 'See your plan, or switch to another course' : 'Choose what to learn, or see your plan';
    if (this.panel.opened && this.screen.kind === 'course' && !this.busy) { this.render(this.current, false); }
  }

  /** For the tests */
  get statusBarText() { return this.statusBarItem.text; }

  /** Opens the plan. If there are several courses, it first asks which one. */
  async open() {
    if (!vscode.workspace.workspaceFolders) {
      void vscode.window.showInformationMessage('Open a folder first: your exercises will be created inside it.', OPEN_BUTTON)
        .then((r) => r && chooseFolder());
      return;
    }
    this.destination ??= vscode.workspace.workspaceFolders[0].uri.fsPath;
    if (this.busy || this.courses.length < 2) {
      const { current } = this;
      this.render(current.kind === 'start' ? this.startScreen(current.topic) : current);
      return;
    }
    await this.choose(this.courses, 'Which course do you want to work on?', () => this.startAnother());
  }

  /** "Learn Here": opens the course of a folder or, if it has none, starts one inside it. */
  async openHere(uri = vscode.workspace.workspaceFolders?.[0].uri) {
    if (!uri) { await this.open(); return; }
    if (this.busy) { await this.inTurn(async () => {}); return; }
    await this.findCourses();
    const own = courseContaining(uri.fsPath);
    if (own) {
      if (!this.courses.some((c) => c.id === own.id)) {
        void vscode.window.showWarningMessage('The data of this course is not on this computer, so it cannot be opened.');
        return;
      }
      await this.activate(own.id);
      return;
    }
    const inside = this.courses.filter((c) => isInside(c.folder, uri.fsPath));
    if (inside.length > 0) {
      await this.choose(inside, 'This folder already has courses', () => this.start(uri.fsPath));
    } else {
      this.start(uri.fsPath);
    }
  }

  private async choose(courses: FoundCourse[], placeHolder: string, other: () => void) {
    const active = this.active?.id;
    const options = courses.map(({ id, folder, course }) => ({
      id: id as string | undefined,
      label: `$(${id === active ? 'check' : 'book'}) ${course.plan.title.replaceAll('`', '')}`,
      description: courseSummary(course, (e) => this.d.progress.status(e)),
      detail: this.name(folder),
    }));
    const startNew = { id: undefined, label: '$(add) Start a new course', description: '', detail: '' };
    const chosen = await vscode.window.showQuickPick([...options, startNew], { placeHolder });
    if (!chosen || this.busy) { return; }
    if (chosen.id) { await this.activate(chosen.id); } else { other(); }
  }

  /** Switches to another course. The unfinished interview is kept. */
  async activate(id: string) {
    await this.d.context.workspaceState.update(ACTIVE, id);
    this.render(this.courseScreen());
    this.refresh();
    const { folder } = this.active!;
    // If the open folder is inside the course, the course does not appear in the Explorer
    if (vscode.workspace.getWorkspaceFolder(vscode.Uri.file(folder))) {
      await vscode.commands.executeCommand('revealInExplorer', vscode.Uri.file(folder));
    }
  }

  /** Starts a course in a folder, or continues the interview that was left unfinished there. */
  private start(destination: string) {
    const { draft } = this;
    this.destination = destination;
    this.render(draft?.destination === destination ? draft.screen : this.startScreen());
  }

  /** Starts another course next to the existing ones. */
  private startAnother() {
    const folder = this.draft?.destination ?? vscode.workspace.workspaceFolders?.[0].uri.fsPath;
    if (!folder) { return; }
    if (courseContaining(folder)) {
      // A course is not created inside another one
      void vscode.window.showInformationMessage('This window shows only one course. Open another folder to start a new one.', OPEN_BUTTON)
        .then((r) => r && chooseFolder());
      return;
    }
    this.start(folder);
  }

  /** A folder as it looks in the Explorer, without the whole path. */
  private name(folder: string) {
    const isOpen = vscode.workspace.workspaceFolders?.some((c) => c.uri.fsPath === folder);
    return isOpen ? path.basename(folder) : vscode.workspace.asRelativePath(folder);
  }

  private startScreen(topic?: string, notice?: string): Screen {
    return {
      kind: 'start', topic, notice, hasCourse: this.active !== undefined,
      destination: this.destination && this.name(this.destination),
    };
  }

  private async inTurn(task: () => Promise<void>) {
    await this.turn(async () => {
      this.busy = true;
      try { await task(); } finally { this.busy = false; }
    });
  }

  /** An exercise has changed its status. */
  async onChange(id: string) {
    this.refresh();
    if (this.d.progress.status(id) !== 'completed') { return; }
    // It may belong to a course that is not the active one
    const own = this.courses.find(({ course }) => course.project?.id === id || Object.values(course.created).some((c) => c.id === id));
    if (!own) { return; }
    const { course } = own;
    if (course.project?.id === id) {
      void vscode.window.showInformationMessage('Congratulations! You finished the course.');
      return;
    }
    const remaining = nextPositions(course, BATCH_SIZE).length;
    if (!course.project && Object.values(course.created).every((c) => this.completed(c.id))) {
      const button = 'Show My Plan';
      if (await vscode.window.showInformationMessage(`Well done! You can create your ${remaining > 0 ? 'next exercises' : 'final project'}.`, button) === button
        && !this.busy) { await this.activate(own.id); }
    }
  }

  dispose() {
    this.panel.dispose();
    this.statusBarItem.dispose();
  }

  /** Renders a screen. If it belongs to an interview, saves it to continue there if VS Code is closed. */
  private render(screen: Screen, reveal = true) {
    this.screen = screen;
    if (isInterviewing(screen)) { this.remember({ screen: { ...screen, notice: undefined }, destination: this.destination! }); }
    this.panel.show((nonce) => coursePage(screen, nonce, chosenAI()), reveal);
  }

  private remember(draft?: Draft) { void this.d.context.workspaceState.update(DRAFT, draft); }

  private readonly completed = (id: string) => this.d.progress.status(id) === 'completed';

  private projectStatus(course: Course): ProjectStatus {
    if (course.project) { return this.d.progress.status(course.project.id); }
    return projectReady(course, this.completed) ? 'ready' : 'locked';
  }

  private courseScreen(notice?: string): Screen {
    const { course } = this.active!;
    const created: Record<number, Status> = {};
    for (const [n, { id }] of Object.entries(course.created)) { created[Number(n)] = this.d.progress.status(id); }
    return { kind: 'course', plan: course.plan, created, upcoming: nextPositions(course, BATCH_SIZE).length, project: this.projectStatus(course), notice };
  }

  /** Chooses the AI and renders again, to show which one it is. */
  async changeAI() {
    await chooseAI();
    if (this.panel.opened) { this.render(this.current, false); }
  }

  async receive(m: Message) {
    if (m.action === 'open') { await this.openExercise(Number(m.value)); return; }
    if (m.action === 'choose-ai') { await this.changeAI(); return; }
    if (m.action === 'customize-teacher') { await vscode.commands.executeCommand('learnSE.customizeTeacher'); return; }
    if (m.action === 'open-project') { await this.openProject(); return; }
    await this.inTurn(async () => {
      const before = this.current;
      try {
        const after = await this.nextScreen(before, m);
        // If it is canceled, the same screen is rendered again to enable the buttons
        // Without coming to the front: an exercise may have been opened
        this.render(after ?? { ...before, notice: undefined }, false);
      } catch (error) {
        this.d.log.appendLine(messageOf(error));
        // It may have changed halfway, for example if the plan was already accepted
        this.render({ ...(this.screen.kind === 'course' ? this.current : before), notice: messageOf(error) }, false);
      }
    });
  }

  /** The screen that follows an action, or undefined if it is canceled or does not apply. */
  private async nextScreen(p: Screen, m: Message): Promise<Screen | undefined> {
    if (m.action === 'restart') {
      if (p.kind === 'course') {
        this.startAnother();
        return this.current;
      }
      this.remember(undefined);
      return this.startScreen();
    }
    if (m.action === 'back' && this.active) { return this.courseScreen(); }
    if (p.kind === 'start' && m.action === 'start') {
      const topic = m.topic?.trim();
      return topic ? this.advance({ topic, turns: [] }) : undefined;
    }
    if (p.kind === 'question' && m.action === 'answer') {
      const answer = [m.option, m.text].map((t) => t?.trim()).filter(Boolean).join('. ');
      if (!answer) { return { ...p, notice: 'Choose an option or write your answer.' }; }
      return this.advance({ ...p.profile, turns: [...p.profile.turns, { question: p.question, answer }] });
    }
    if (p.kind === 'proposal' && m.action === 'change' && m.changes?.trim()) {
      return this.propose(p.profile, { plan: p.plan, request: m.changes.trim() });
    }
    if (p.kind === 'proposal' && m.action === 'accept') { return this.accept(p.profile, p.plan); }
    if (p.kind === 'course' && m.action === 'create') { return this.create(); }
    if (p.kind === 'course' && m.action === 'create-project') { return this.createFinalProject(); }
    return undefined;
  }

  private async languages(): Promise<AvailableLanguage[]> {
    const root = this.languageFolder('');
    const ids = (await fs.readdir(root, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name);
    return Promise.all(ids.map(async (id) => {
      const language = await readLanguage(path.join(root, id));
      return { id, name: language.name, installed: await isInstalled(language) };
    }));
  }

  private languageFolder(id: string) { return path.join(this.d.context.extensionPath, 'languages', id); }

  private async advance(profile: Profile): Promise<Screen | undefined> {
    const languages = await this.languages();
    const step = await withNotice('Thinking about your next question', (signal) =>
      nextStep(this.d.ai(), profile, languages, signal));
    if (!step) { return undefined; }
    if (step.kind === 'impossible') { return this.startScreen(profile.topic, step.reason); }
    if (step.kind === 'question') { return { kind: 'question', profile, question: step.question }; }
    return this.propose(profile, undefined, languages);
  }

  private async propose(
    profile: Profile, change?: { plan: Plan; request: string }, knownLanguages?: AvailableLanguage[],
  ): Promise<Screen | undefined> {
    const languages = knownLanguages ?? await this.languages();
    const plan = await withNotice('Preparing your plan', (signal) =>
      proposePlan(this.d.ai(), profile, languages, change, signal));
    if (!plan) { return undefined; }
    const l = languages.find((x) => x.id === plan.language)!;
    return {
      kind: 'proposal', profile, plan,
      notice: l.installed ? undefined : `${l.name} is not installed on this computer. Install it before you accept the plan.`,
    };
  }

  private async accept(profile: Profile, plan: Plan): Promise<Screen | undefined> {
    const parent = this.destination;
    if (!parent || !existsSync(parent)) { throw new Error('The folder for this course no longer exists. Right-click another folder and choose Learn Here.'); }
    const language = await readLanguage(this.languageFolder(plan.language));
    if (!await isInstalled(language)) { throw new Error(`Install ${language.name} first, then accept the plan again.`); }
    const id = newCourseId();
    const folder = await createFolder(parent, plan, { ...language.courseFiles, [COURSE_FILE]: courseMarker(id, plan.title) });
    this.d.store.saveCourse(id, { folder, profile, plan, created: {} });
    this.foundCourses.set(id, folder);
    await this.d.context.workspaceState.update(ACTIVE, id);
    this.remember(undefined);
    this.refresh();
    // The plan is already accepted: if the creation fails, it is retried from the course screen
    this.render(this.courseScreen());
    return this.create();
  }

  /** Creates the next exercises at the same time. Those that turn out well are kept, even if another one fails. */
  private async create(): Promise<Screen> {
    const { id, folder, course } = this.active!;
    const positions = nextPositions(course, BATCH_SIZE);
    const earlierExercises = this.earlierExercises(course);
    const createdPositions: number[] = [];
    const failures: string[] = [];
    const finished = await withNotice(`Creating and checking ${positions.length === 1 ? 'your next exercise' : `${positions.length} exercises`}. This takes a few minutes`, async (signal) => {
      await Promise.all(positions.map(async (position) => {
        try {
          const assignment: Assignment = {
            profile: course.profile, plan: course.plan, position, exercise: exercisesOf(course.plan)[position],
            earlierExercises, languageFolder: this.languageFolder(course.plan.language),
          };
          const record = (notice: string) => this.d.log.appendLine(notice);
          const created = assignment.exercise.kind
            ? await saveDirect(course, position, await createDirect(this.d.ai(), assignment, signal, record), assignment.languageFolder, this.d.hiddenTestsFolder)
            : await saveExercise(course, position, await createExercise(this.d.ai(), assignment, signal, record), this.d.hiddenTestsFolder);
          this.d.store.updateCourse(id, folder, (c) => { c.created[position] = created; });
          createdPositions.push(position);
        } catch (error) {
          failures.push(messageOf(error));
        }
      }));
      signal.throwIfAborted();
      return true;
    });
    if (createdPositions.length > 0) { await this.openExercise(Math.min(...createdPositions)); }
    return this.courseScreen(finished && failures.length > 0 ? failures.join(' ') : undefined);
  }

  private async createFinalProject(): Promise<Screen | undefined> {
    const { id, folder, course } = this.active!;
    if (this.projectStatus(course) !== 'ready') { return undefined; }
    const languageFolder = this.languageFolder(course.plan.language);
    const project = await withNotice('Creating and checking your final project. This takes several minutes', (signal) =>
      createProject(this.d.ai(), { profile: course.profile, plan: course.plan, languageFolder }, signal,
        (notice) => this.d.log.appendLine(notice)));
    if (!project) { return undefined; }
    const created = await saveFinalProject(course, project, languageFolder, this.d.hiddenTestsFolder);
    this.d.store.updateCourse(id, folder, (c) => { c.project = created; });
    await this.openProject();
    return this.courseScreen();
  }

  private earlierExercises(course: Course): EarlierExercise[] {
    const all = exercisesOf(course.plan);
    return Object.entries(course.created).map(([n, { id }]) => {
      const { reviews = 0, problems = [] } = this.d.store.exercise(id);
      return { title: all[Number(n)].title, completed: this.completed(id), reviews, problems };
    });
  }

  /** Opens the statement and, next to it, the student's first file. */
  private async openExercise(position: number) {
    const course = this.active?.course;
    const created = course?.created[position];
    if (!course || !created) { return; }
    const { kind } = exercisesOf(course.plan)[position];
    await this.openFolder(created.folder, 'README.md', kind);
  }

  private async openProject() {
    const folder = this.active?.course.project?.folder;
    if (folder) { await this.openFolder(folder, existsSync(path.join(folder, CHANGE_FILE)) ? CHANGE_FILE : STATEMENT_FILE); }
  }

  private async openFolder(folder: string, statement: string, kind?: Kind) {
    if (!existsSync(folder)) {
      void vscode.window.showWarningMessage('The folder of this exercise no longer exists.');
      return;
    }
    const name = (await fs.readdir(folder)).sort().find((f) => !f.endsWith('.md') && f !== 'exercise.json' && f.includes('.'));
    // Locked, because otherwise it would switch to the next Markdown file that is opened
    await vscode.commands.executeCommand('markdown.showPreview', vscode.Uri.file(path.join(folder, statement)), undefined, { locked: true });
    if (kind) {
      if (kind === 'specify') {
        await vscode.window.showTextDocument(vscode.Uri.file(path.join(folder, SPEC_FILE)), { viewColumn: vscode.ViewColumn.One, preview: false });
      }
      await this.d.openDirect(folder);
    } else if (name) {
      await vscode.window.showTextDocument(vscode.Uri.file(path.join(folder, name)), { viewColumn: vscode.ViewColumn.Beside });
    }
  }
}
