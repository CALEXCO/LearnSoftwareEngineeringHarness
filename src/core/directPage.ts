import { Exchange, withMistakes, Correction, SpecifyExercise, SPEC_FILE, Finding, Attempt, ReviewExercise } from './direct';
import { renderDocument, escapeHtml, richText, list, section } from './page';
import { Verdict } from './teacher';

interface CommonState { notice?: string; answer?: string; verdict?: Verdict }
export interface SpecifyState extends CommonState { kind: 'specify'; conversation: Exchange[]; attempt?: Attempt }
export interface ReviewState extends CommonState {
  kind: 'review';
  findings: Finding[];
  /** Missing if there are findings that have not been sent */
  correction?: Omit<Correction, 'findings'>;
}
export type DirectState = SpecifyState | ReviewState;

const mark = (ok: boolean) => (ok ? '<span class="mark good" title="Right">✓</span>' : '<span class="mark warning" title="Not yet">✗</span>');
const row = (ok: boolean, content: string) => `<div class="row">${mark(ok)}<div>${content}</div></div>`;

export function directPage(
  title: string, d: SpecifyExercise | ReviewExercise, e: DirectState, completed: boolean, nonce: string, ai = 'Claude',
): string {
  const body = d.kind === 'specify'
    ? specifySection(d, e as SpecifyState, completed, ai) : reviewSection(d, e as ReviewState, completed);
  return renderDocument('Direct', `<h1>${escapeHtml(title)}</h1>
${completed ? '<p class="good">✓ Exercise completed</p>' : ''}
${e.notice ? `<p class="warning" role="status">${richText(e.notice)}</p>` : ''}
${body}`, nonce);
}

function explain(question: string | undefined, { answer = '', verdict }: CommonState, completed: boolean): string {
  if (!question) { return ''; }
  const comment = verdict
    ? `<p class="${verdict.accepted ? 'good' : 'warning'}" role="status">${verdict.accepted ? '✓' : 'Not yet.'} ${richText(verdict.comment)}</p>` : '';
  return section('Explain your work', completed
    ? `<p>${richText(question)}</p><blockquote>${escapeHtml(answer)}</blockquote>${comment}`
    : `<form data-action="reply"><label for="answer">${richText(question)}</label>
      <textarea id="answer" name="answer" rows="4" required maxlength="4000">${escapeHtml(answer)}</textarea>
      ${comment}<button data-busy="Checking…">Send answer</button></form>`);
}

function specifySection(d: SpecifyExercise, e: SpecifyState, completed: boolean, ai: string): string {
  const { attempt: i } = e;
  const conversation = `<blockquote>${escapeHtml(d.request)}</blockquote>
${e.conversation.map((c) => `<p><strong>You:</strong> ${escapeHtml(c.question)}</p><p><strong>Client:</strong> ${richText(c.answer)}</p>`).join('')}
${completed ? '' : `<form data-action="ask"><label for="question">Ask the client one thing</label>
  <textarea id="question" name="question" rows="2" required maxlength="500"></textarea>
  <button data-busy="Asking…">Ask</button></form>`}`;
  const buildSection = completed ? '' : `<p>Write what you learn in <code>${SPEC_FILE}</code>. The AI sees only that file and the code in <code>start/</code>.</p>
<button type="button" data-action="build" data-busy="Building…">${i ? 'Build again' : 'Build'}</button>
<p class="muted">${ai} writes the program from your spec, and its code runs on your computer, without isolation. It uses your ${ai} account.</p>`;
  let resultSection = '';
  if (i) {
    const cases = i.cases.map((c) => row(c.passes, `<p>${richText(c.name)}</p>`)).join('');
    const note = !i.compiles ? 'The code that the AI wrote does not compile. Build again.'
      : !i.works && i.gaps.length === 0 ? 'Your spec covers what the client wants, but the AI did not follow it well. Build again, or make the rule that fails clearer.'
        : i.works && i.gaps.length > 0 ? 'Everything passes, but partly by luck: the AI guessed what your spec does not say.' : '';
    resultSection = `${section('What the AI built', `${cases}${note ? `<p class="warning">${note}</p>` : ''}
<button type="button" class="link" data-action="show-code">See the code</button>`)}
${section('What the AI had to assume', list(i.assumptions))}
${section('What your spec does not say', i.gaps.map((h) => `<article><p>${richText(h.problem)}</p><p><strong>Hint:</strong> ${richText(h.hint)}</p></article>`).join(''))}
${section('What works well', list(i.strengths))}
${section('Optional suggestions', list(i.suggestions))}
${explain(i.question, e, completed)}`;
  }
  return `${section('Your client', conversation)}${section('Your spec', buildSection)}${resultSection}`;
}

const JUDGMENT_TEXT: Record<NonNullable<Finding['judgment']>, string> = {
  found: 'Found', other: 'A real problem', incomplete: 'Not clear yet', 'not-a-problem': 'This code is right',
};

function reviewSection(d: ReviewExercise, e: ReviewState, completed: boolean): string {
  const findings = e.findings.map((h, i) => {
    const ok = h.judgment === 'found' || h.judgment === 'other';
    const removeButton = completed || ok ? '' : `<button type="button" class="link" data-action="remove" data-value="${i}">Remove</button>`;
    return `<div class="row">${h.judgment ? mark(ok) : '<span class="mark muted" title="Not sent yet">○</span>'}<div>
      <p><span class="location">${escapeHtml(h.file)}, line ${h.line}</span></p><p>${escapeHtml(h.text)}</p>
      ${h.judgment ? `<p class="muted">${JUDGMENT_TEXT[h.judgment]}. ${richText(h.comment ?? '')}</p>` : ''}${removeButton}</div></div>`;
  }).join('');
  const c = e.correction;
  const summary = !c ? '' : c.remaining > 0
    ? `<p class="warning">There ${c.remaining === 1 ? 'is 1 more mistake' : `are ${c.remaining} more mistakes`}.</p>${c.hint ? `<p><strong>Hint:</strong> ${richText(c.hint)}</p>` : ''}`
    : e.findings.some((h) => h.judgment === 'incomplete' || h.judgment === 'not-a-problem')
      ? '<p class="warning">You found all the mistakes. Now remove the findings that are not right, and send your review again.</p>' : '<p class="good">✓ You found all the mistakes.</p>';
  const files = Object.keys(withMistakes(d).files);
  const form = completed || c?.question ? '' : `<form data-action="finding">
  <label for="file">File</label>
  <select id="file" name="file">${files.map((f) => `<option>${escapeHtml(f)}</option>`).join('')}</select>
  <label for="line">Line</label>
  <input id="line" name="line" type="number" min="1" required>
  <label for="text">What goes wrong?</label>
  <textarea id="text" name="text" rows="3" required maxlength="1000"></textarea>
  <button class="secondary">Add mistake</button>
</form>
${e.findings.length > 0 ? '<p><button type="button" data-action="submit" data-busy="Reading your review…">Send my review</button></p>' : ''}`;
  return `<p>Compare the change with what was asked in <code>README.md</code>. The tests of the AI pass, but the change has mistakes.</p>
<button type="button" class="secondary" data-action="show-change">Show the change</button>
${section('Your review', `${findings}${summary}${form}`)}
${explain(c?.question, e, completed)}`;
}
