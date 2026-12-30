import { Review, Verdict } from './teacher';

export interface PageState {
  title: string;
  review: Review;
  answer?: string;
  verdict?: Verdict;
  completed: boolean;
  /** Only in the project */
  project?: {
    /** The parts needed for the green */
    parts: { name: string; ok: boolean }[];
    /** What the student's tests achieve, line by line */
    tests: string[];
    /** The last change, if it has already been requested */
    change?: string;
  };
}

export const escapeHtml = (t: string) => t
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

/** Text from the AI: all escaped, except `code` */
export const richText = (t: string) => escapeHtml(t).replace(/`([^`\n]+)`/g, '<code>$1</code>');

export const section = (title: string, content: string) => (content ? `<section><h2>${title}</h2>${content}</section>` : '');
export const list = (items: string[]) =>
  (items.length > 0 ? `<ul>${items.map((e) => `<li>${richText(e)}</li>`).join('')}</ul>` : '');

const STYLE = `
  body { max-width: 68ch; padding: 8px 20px 32px; line-height: 1.55; color: var(--vscode-foreground); }
  h1 { font-size: 1.4em; font-weight: 600; margin: 12px 0 4px; }
  h2 { font-size: 1.1em; font-weight: 600; margin: 28px 0 8px; }
  p { margin: 6px 0; }
  ul { margin: 0; padding-left: 20px; }
  li { margin: 4px 0; }
  article { margin: 0 0 20px; }
  .location { font-family: var(--vscode-editor-font-family); color: var(--vscode-charts-yellow); }
  .muted { color: var(--vscode-descriptionForeground); }
  code, pre { font-family: var(--vscode-editor-font-family); font-size: var(--vscode-editor-font-size); }
  pre { padding: 12px; overflow-x: auto; background: var(--vscode-textCodeBlock-background); border-radius: 4px; }
  label { display: block; margin-bottom: 8px; }
  form > label:not(:first-child) { margin-top: 10px; }
  input[type=number], select, textarea { box-sizing: border-box; padding: 8px; font: inherit;
    color: var(--vscode-input-foreground); background: var(--vscode-input-background);
    border: 1px solid var(--vscode-input-border, var(--vscode-descriptionForeground)); border-radius: 4px; }
  textarea { width: 100%; resize: vertical; }
  form > button { display: block; }
  textarea:focus, input:focus, select:focus, button:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 1px; }
  blockquote { margin: 8px 0; padding: 0 0 0 16px; white-space: pre-wrap; color: var(--vscode-descriptionForeground); }
  button { margin-top: 8px; padding: 6px 14px; font: inherit; cursor: pointer; border: 0; border-radius: 4px;
    color: var(--vscode-button-foreground); background: var(--vscode-button-background); }
  button:hover { background: var(--vscode-button-hoverBackground); }
  button:disabled { opacity: .6; cursor: default; }
  button.secondary { color: var(--vscode-button-secondaryForeground); background: var(--vscode-button-secondaryBackground); }
  button.secondary:hover { background: var(--vscode-button-secondaryHoverBackground); }
  button.link { margin: 0; padding: 0; text-align: left; color: var(--vscode-textLink-foreground); background: none; }
  button.link:hover { text-decoration: underline; background: none; }
  fieldset { margin: 0; padding: 0; border: 0; }
  legend { padding: 0; margin-bottom: 8px; }
  .option { display: flex; gap: 8px; align-items: baseline; margin: 6px 0; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .row { display: flex; gap: 10px; align-items: baseline; margin: 8px 0; }
  .row p { margin: 0; }
  .mark { flex: none; width: 1em; text-align: center; }
  .warning { color: var(--vscode-charts-yellow); }
  .pending { color: var(--vscode-charts-red); }
  .good { color: var(--vscode-charts-green); }
`;

// The forms and buttons with data-action are sent to the extension, which renders the page again
const SCRIPT = `
  const vscode = acquireVsCodeApi();
  const send = (message, button) => {
    if (button.dataset.busy) {
      document.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      button.textContent = button.dataset.busy;
    }
    vscode.postMessage(message);
  };
  // VS Code restores the scroll position of the previous page after loading
  if ('fromTop' in document.body.dataset) {
    addEventListener('load', () => setTimeout(() => scrollTo(0, 0), 50));
  }
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    send({ ...data, action: e.target.dataset.action }, e.target.querySelector('button:not([type=button])'));
  });
  document.addEventListener('click', (e) => {
    const button = e.target.closest('button[type=button]');
    if (button) { send({ action: button.dataset.action, value: button.dataset.value }, button); }
  });
`;

/** A complete page. nonce allows only our style and our script. fromTop: does not keep the scroll position. */
export function renderDocument(title: string, body: string, nonce: string, fromTop = false): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'">
<title>${escapeHtml(title)}</title>
<style nonce="${nonce}">${STYLE}</style>
</head>
<body${fromTop ? ' data-from-top' : ''}>
${body}
<script nonce="${nonce}">${SCRIPT}</script>
</body>
</html>`;
}

/** The page of the teacher's panel */
export function teacherPage({ title, review, answer = '', verdict, completed, project }: PageState, nonce: string): string {
  const { strengths, problems, suggestions, example, question } = review;

  const failures = problems.map((p) => {
    const location = p.file ? `${p.file}${p.line ? `, line ${p.line}` : ''}` : '';
    return `<article>
      ${location ? `<p class="location">${escapeHtml(location)}</p>` : ''}
      <p>${richText(p.cause)}</p>
      <p><strong>Hint:</strong> ${richText(p.hint)}</p>
      ${p.cases.length > 0 ? `<p class="muted">Failed cases: ${p.cases.map(escapeHtml).join(' · ')}</p>` : ''}
    </article>`;
  }).join('');

  const comment = verdict
    ? `<p class="verdict ${verdict.accepted ? 'good' : 'warning'}" role="status">${verdict.accepted ? '✓' : 'Not yet.'} ${richText(verdict.comment)}</p>`
    : '';
  const form = question && !completed
    ? `<form data-action="reply"><label for="answer">${richText(question)}</label>
        <textarea id="answer" name="answer" rows="5" required>${escapeHtml(answer)}</textarea>
        ${comment}<button data-busy="Checking…">Send answer</button></form>`
    : question ? `<p>${richText(question)}</p><blockquote>${escapeHtml(answer)}</blockquote>${comment}` : '';

  return renderDocument('Teacher', `<h1>${escapeHtml(title)}</h1>
${completed ? `<p class="good">✓ ${project ? 'Project' : 'Exercise'} completed</p>` : ''}
${project ? parts(project) : ''}
${section('What works well', list(strengths))}
${section('What to fix', failures)}
${section('Your README', list(review.readme ?? []))}
${section('Same idea, different problem', example ? `<p>${richText(example.explanation)}</p><pre>${escapeHtml(example.code)}</pre>` : '')}
${section('Optional suggestions', list(suggestions))}
${section('Explain your solution', form)}`, nonce);
}

function parts({ parts: p, tests, change }: NonNullable<PageState['project']>): string {
  // Without a value, it could not be checked
  const mark = (ok?: boolean) => (ok === undefined ? '<span class="mark warning" title="Not checked">?</span>' : ok ? '<span class="mark good" title="Done">✓</span>' : '<span class="mark warning" title="Not yet">✗</span>');
  const row = (ok: boolean | undefined, t: string) => `<div class="row">${mark(ok)}<p>${richText(t)}</p></div>`;
  return `${p.map((x) => row(x.ok, x.name)).join('')}
${change ? section('One last change', `<p>${richText(change)}</p><p class="muted">Change the code, your tests and the README. Try to do it without AI, then ask the teacher again.</p>`) : ''}
${section('Your test cases', tests.map((t) => (/^[✓✗?] /.test(t) ? row(t.startsWith('?') ? undefined : t.startsWith('✓'), t.slice(2)) : `<pre>${escapeHtml(t.trim())}</pre>`)).join(''))}`;
}
