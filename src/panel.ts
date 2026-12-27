import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';

/** What the forms and buttons of a page send */
export type Message = { action: string } & Record<string, string | undefined>;

/** A panel with its own page. There is one of each kind, and it is reused. */
export class Panel implements vscode.Disposable {
  private panel?: vscode.WebviewPanel;

  constructor(
    private readonly kind: string, private readonly title: string, private readonly viewColumn: vscode.ViewColumn,
    private readonly onMessage: (message: Message) => void,
  ) {}

  get opened() { return this.panel !== undefined; }

  /** render receives the nonce. reveal: whether the panel must come to the front. */
  show(render: (nonce: string) => string, reveal = true) {
    if (!this.panel) {
      this.panel = vscode.window.createWebviewPanel(
        this.kind, this.title, { viewColumn: this.viewColumn, preserveFocus: true },
        // A half-written answer is not lost when switching tabs
        { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [] },
      );
      this.panel.onDidDispose(() => { this.panel = undefined; });
      this.panel.webview.onDidReceiveMessage((m: unknown) => {
        if (typeof m !== 'object' || m === null) { return; }
        const texts = Object.entries(m).filter((e): e is [string, string] => typeof e[1] === 'string');
        const message = Object.fromEntries(texts);
        if (message.action) { this.onMessage(message as Message); }
      });
    }
    this.panel.webview.html = render(randomBytes(16).toString('hex'));
    if (reveal) { this.panel.reveal(undefined, true); }
  }

  dispose() { this.panel?.dispose(); }
}
