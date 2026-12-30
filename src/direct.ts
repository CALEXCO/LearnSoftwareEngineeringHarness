import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { withNotice, createTurn, messageOf } from './notices';
import { Store } from './core/store';
import { chosenAI } from './chooseAI';
import { AskAI } from './core/ai';
import {
  BEFORE, withMistakes, BUILD_FOLDER, judgeReview, AFTER, DirectExercise, SPEC_FILE, isRight, findingProblem, tryBuild,
  readDirect, forExplanation, askClient,
} from './core/direct';
import { Exercise } from './core/exercise';
import { writeFiles } from './core/files';
import { DirectState, SpecifyState, ReviewState, directPage } from './core/directPage';
import { judgeExplanation, judgeUnchanged } from './core/teacher';
import { Progress } from './core/progress';
import { Message, Panel } from './panel';

const MAX_FINDINGS = 8;

interface Dependencies {
  store: Store;
  progress: Progress;
  log: vscode.OutputChannel;
  ai: () => AskAI;
  onChange: (id: string) => void;
  /** Records what was hard for the student, for the next exercises */
  record: (id: string, problems: string[]) => void;
}

export interface OpenExercise {
  folder: string;
  testsFolder: string;
  exercise: Exercise;
  language: { name: string; folder: string };
}

/** The exercises in which the student directs an AI: specify and review. */
export class Direct implements vscode.Disposable {
  private readonly inTurn = createTurn();
  private readonly panel = new Panel('learnSE.direct', 'Direct', vscode.ViewColumn.Two, (m) => void this.receive(m));
  private opened?: OpenExercise & { d: DirectExercise };

  constructor(private readonly d: Dependencies) {}

  dispose() { this.panel.dispose(); }

  /** For the tests */
  get current() { return this.opened && this.state(); }

  async open(a: OpenExercise) {
    this.opened = { ...a, d: await readDirect(a.testsFolder) };
    this.render();
  }

  private state(): DirectState {
    const { exercise, d } = this.opened!;
    return this.d.store.exercise(exercise.id).directState
      ?? (d.kind === 'specify' ? { kind: 'specify', conversation: [] } : { kind: 'review', findings: [] });
  }

  private completed() { return this.d.progress.status(this.opened!.exercise.id) === 'completed'; }

  private render(notice?: string) {
    const { exercise, d } = this.opened!;
    const state = { ...this.state(), notice };
    this.panel.show((nonce) => directPage(exercise.title, d, state, this.completed(), nonce, chosenAI().name));
  }

  private save(state: DirectState) {
    this.d.store.updateExercise(this.opened!.exercise.id, { directState: state });
  }

  async receive(m: Message) {
    if (!this.opened) { return; }
    if (m.action === 'show-change') { await this.showChange(); return; }
    if (m.action === 'show-code') { await this.showCode(); return; }
    await this.inTurn(async () => {
      let notice: string | undefined;
      try {
        if (!this.completed()) {
          const { id } = this.opened!.exercise;
          if (await this.d.progress.start(id)) { this.d.onChange(id); }
          const state = this.state();
          notice = state.kind === 'specify' ? await this.specify(state, m) : await this.reviewChange(state, m);
        }
      } catch (error) {
        notice = messageOf(error);
        this.d.log.appendLine(notice);
      }
      this.render(notice); // Also if it is canceled, to enable the buttons again
    });
  }

  private async specify(state: SpecifyState, m: Message): Promise<string | undefined> {
    const { d, folder, language, exercise } = this.opened!;
    if (d.kind !== 'specify') { return undefined; }
    const question = m.question?.trim();
    if (m.action === 'ask' && question) {
      const answer = await withNotice('The client is reading your question', (signal) =>
        askClient(this.d.ai(), d, state.conversation, question, signal));
      if (answer) { this.save({ ...state, conversation: [...state.conversation, { question, answer }] }); }
    } else if (m.action === 'build') {
      const spec = await this.readSpec();
      const r = await withNotice('An AI is building your spec, and the teacher will review it', (signal) =>
        tryBuild(this.d.ai(), d, spec, state.conversation, language, signal));
      if (r) {
        await writeFiles(path.join(folder, BUILD_FOLDER), r.code);
        this.save({ kind: 'specify', conversation: state.conversation, attempt: r.attempt });
        this.d.record(exercise.id, r.attempt.gaps.map((h) => h.problem));
      }
    } else if (m.action === 'reply' && state.attempt?.question) {
      const { spec, question: asked } = state.attempt;
      await this.explain(state, asked, m.answer ?? '', async () => {
        if (await this.readSpec() !== spec) {
          throw new Error('Your spec has changed since the last build. Undo the changes, or build again.');
        }
      });
    }
    return undefined;
  }

  private async reviewChange(state: ReviewState, m: Message): Promise<string | undefined> {
    const { d, language, exercise } = this.opened!;
    if (d.kind !== 'review') { return undefined; }
    const { findings } = state;
    if (m.action === 'finding') {
      const newFinding = { file: m.file ?? '', line: Number(m.line), text: m.text?.trim() ?? '' };
      const problem = findingProblem(d, newFinding);
      if (problem) { return problem; }
      if (findings.length >= MAX_FINDINGS) { return `You can add up to ${MAX_FINDINGS} mistakes. Remove one first.`; }
      this.save({ kind: 'review', findings: [...findings, newFinding], correction: state.correction });
    } else if (m.action === 'remove') {
      this.save({ ...state, findings: findings.filter((h, i) => i !== Number(m.value) || isRight(h)) });
    } else if (m.action === 'submit' && findings.length > 0) {
      const r = await withNotice('The teacher is reading your review', (signal) =>
        judgeReview(this.d.ai(), d, findings, language.name, state.correction?.hint, signal));
      if (r) {
        const { findings: judged, ...correction } = r;
        this.save({ kind: 'review', findings: judged, correction });
        this.d.record(exercise.id, judged.filter((h) => !isRight(h)).map((h) => h.comment ?? h.text));
      }
    } else if (m.action === 'reply' && state.correction?.question) {
      await this.explain(state, state.correction.question, m.answer ?? '');
    }
    return undefined;
  }

  /** check throws an error if what the student explains has changed. In a review, nothing can change. */
  private async explain(state: DirectState, question: string, answer: string, check = async () => {}) {
    const { d, exercise, language } = this.opened!;
    this.save({ ...state, answer, verdict: undefined }); // So that it is not lost if something fails
    const verdict = await judgeUnchanged(check, () => withNotice('The teacher is reading your answer', (signal) => judgeExplanation(
      this.d.ai(), { exercise, language: language.name, ...forExplanation(d, state.kind === 'specify' ? state.attempt : undefined) },
      question, answer, signal)));
    this.save({ ...state, answer, verdict });
    if (verdict?.accepted) {
      await this.d.progress.set(exercise.id, 'completed');
      this.d.onChange(exercise.id);
    }
  }

  /** Reads the spec, after saving any unsaved changes. */
  private async readSpec() {
    const filePath = path.join(this.opened!.folder, SPEC_FILE);
    const doc = vscode.workspace.textDocuments.find((x) => x.uri.fsPath === filePath);
    if (doc?.isDirty && !await doc.save()) { throw new Error(`Could not save ${SPEC_FILE}`); }
    return fs.readFile(filePath, 'utf8').catch(() => '');
  }

  private async showChange() {
    const { d, folder } = this.opened!;
    if (d.kind !== 'review') { return; }
    for (const filePath of Object.keys(withMistakes(d).files)) {
      const after = vscode.Uri.file(path.join(folder, AFTER, filePath));
      const options = { viewColumn: vscode.ViewColumn.One, preview: false };
      if (Object.hasOwn(d.before, filePath)) {
        await vscode.commands.executeCommand('vscode.diff', vscode.Uri.file(path.join(folder, BEFORE, filePath)), after, `${filePath}: before and after`, options);
      } else {
        await vscode.window.showTextDocument(after, options);
      }
    }
  }

  private async showCode() {
    const { d, folder } = this.opened!;
    if (d.kind !== 'specify') { return; }
    for (const filePath of Object.keys(d.starter)) {
      await vscode.window.showTextDocument(vscode.Uri.file(path.join(folder, BUILD_FOLDER, filePath)), { viewColumn: vscode.ViewColumn.One, preview: false });
    }
  }
}
