import { exercisesOf, MAX_QUESTIONS, Profile, Plan, Question, canCreate } from './interview';
import { renderDocument, escapeHtml, richText, list, section } from './page';
import { Status } from './progress';

/** What the learning panel shows at each moment */
export type Screen =
  | { kind: 'start'; topic?: string; notice?: string; /** There is a course to go back to */ hasCourse?: boolean; /** Folder where the course will be created */ destination?: string }
  | { kind: 'question'; profile: Profile; question: Question; notice?: string }
  | { kind: 'proposal'; profile: Profile; plan: Plan; notice?: string }
  /** created: position in the plan → status. upcoming: how many will be created when more are requested */
  | { kind: 'course'; plan: Plan; created: Record<number, Status>; upcoming: number; project?: ProjectStatus; notice?: string };

/** locked: there are exercises left. ready: it can be created. If it is already created, its status */
export type ProjectStatus = 'locked' | 'ready' | Status;

const MARK: Record<Status, string> = {
  pending: '<span class="mark pending" title="Not started">●</span>',
  'in-progress': '<span class="mark warning" title="In progress">●</span>',
  completed: '<span class="mark good" title="Completed">✓</span>',
};
const NOT_CREATED = '<span class="mark muted" title="Not created yet">○</span>';

const plural = (n: number, thing: string) => `${n} ${thing}${n === 1 ? '' : 's'}`;

/** ai: the one that creates and corrects. */
export function coursePage(p: Screen, nonce: string, ai = { name: 'Claude', model: '' }): string {
  const notice = p.notice ? `<p class="warning" role="status">${richText(p.notice)}</p>` : '';
  // The notice is next to the buttons: if there is one, the page does not move
  return renderDocument('Learn', `${body(p, notice, ai.name)}
<p class="muted">AI: ${escapeHtml(ai.name)}${ai.model ? ` (${escapeHtml(ai.model)})` : ''} · <button type="button" class="link" data-action="choose-ai">Change</button> · <button type="button" class="link" data-action="customize-teacher">Customize the teacher</button></p>`, nonce, !p.notice);
}

function body(p: Screen, notice: string, ai: string): string {
  switch (p.kind) {
    case 'start':
      return `<h1>What do you want to learn?</h1>
<p>Any software engineering topic works: a language, object-oriented programming, systems programming… You will answer a few questions and get a plan with short exercises.</p>
<form data-action="start">
  <label for="topic">I want to learn…</label>
  <textarea id="topic" name="topic" rows="3" required maxlength="1000">${escapeHtml(p.topic ?? '')}</textarea>
  ${p.destination ? `<p class="muted">Your course will be created inside <code>${escapeHtml(p.destination)}</code>.</p>` : ''}
  ${notice}
  <div class="actions">
    <button data-busy="Thinking…">Start</button>
    ${p.hasCourse ? '<button type="button" class="secondary" data-action="back">Back to my plan</button>' : ''}
  </div>
  ${p.hasCourse ? '<p class="muted">Your current course does not change. To switch between courses, press Learn in the status bar.</p>' : ''}
</form>`;

    case 'question': {
      const { text, code, options } = p.question;
      return `<p class="muted">Question ${p.profile.turns.length + 1} of up to ${MAX_QUESTIONS}</p>
<form data-action="answer">
  <fieldset>
    <legend><h1>${richText(text)}</h1></legend>
    ${code ? `<pre>${escapeHtml(code)}</pre>` : ''}
    ${options.map((o) => `<label class="option"><input type="radio" name="option" value="${escapeHtml(o)}"><span>${richText(o)}</span></label>`).join('')}
  </fieldset>
  <label for="text">${options.length > 0 ? 'Or answer in your own words' : 'Your answer'}</label>
  <textarea id="text" name="text" rows="3" maxlength="2000"></textarea>
  ${notice}
  <div class="actions">
    <button data-busy="Thinking…">Next</button>
    <button type="button" class="secondary" data-action="restart">Start over</button>
  </div>
</form>`;
    }

    case 'proposal': {
      const creatable = exercisesOf(p.plan).filter(canCreate).length;
      const firstOnes = Math.min(2, creatable);
      return `${plan(p.plan)}
${notice}
<form data-action="change">
  <label for="changes">Do you want to change anything?</label>
  <textarea id="changes" name="changes" rows="2" required maxlength="1000"></textarea>
  <button class="secondary" data-busy="Changing the plan…">Change the plan</button>
</form>
${firstOnes > 0 ? `<p class="muted">When you accept, ${ai} writes the first ${plural(firstOnes, 'exercise')}. To check them, their code runs on your computer, without isolation. It takes a few minutes and uses your ${ai} account.</p>` : ''}
<div class="actions">
  ${firstOnes > 0
    ? `<button type="button" data-action="accept" data-busy="Creating exercises…">Accept and create ${plural(firstOnes, 'exercise')}</button>`
    : '<p>These exercises are coming soon, so there is nothing to create yet.</p>'}
  <button type="button" class="secondary" data-action="restart">Start over</button>
</div>`;
    }

    case 'course':
      return `${plan(p.plan, p.created, p.project ?? 'locked')}
${notice}
<div class="actions">
  ${p.upcoming > 0 ? `<button type="button" data-action="create" data-busy="Creating exercises…">Create the next ${plural(p.upcoming, 'exercise')}</button>` : ''}
  ${p.project === 'ready' ? '<button type="button" data-action="create-project" data-busy="Creating your project…">Create the final project</button>' : ''}
  <button type="button" class="secondary" data-action="restart">Learn something else</button>
</div>
${p.project === 'ready' ? `<p class="muted">${ai} writes a project that uses everything you practiced. To check it, its code runs on your computer, without isolation. It takes several minutes and uses your ${ai} account.</p>` : ''}
${p.upcoming > 0 ? '<p class="muted">New exercises take into account how you did in the previous ones.</p>' : ''}`;
  }
}

/** created is only given when the plan is already accepted */
function plan(p: Plan, created?: Record<number, Status>, project?: ProjectStatus): string {
  let n = -1;
  const all = exercisesOf(p);
  const units = p.units.map((b) => section(richText(b.title), b.exercises.map((e) => {
    n++;
    const status = created?.[n];
    const title = status ? `<button type="button" class="link" data-action="open" data-value="${n}">${richText(e.title)}</button>` : richText(e.title);
    const suffix = !canCreate(e) ? ' · coming soon' : e.mode === 'you-direct' ? ' · you direct an AI' : '';
    return `<div class="row">${created ? (status ? MARK[status] : NOT_CREATED) : ''}<div>
      <p>${title} <span class="muted">${e.minutes} min${suffix}</span></p>
      <p class="muted">${e.goals.map(richText).join(' · ')}</p></div></div>`;
  }).join(''))).join('');
  return `<h1>${richText(p.title)}</h1>
<p>${richText(p.summary)}</p>
<p class="muted">${plural(all.length, 'exercise')} · about ${plural(p.weeks, 'week')}</p>
${units}
${section('Final project', projectSection(p, project))}
${section('Left out of this plan', list(p.skipped))}`;
}

function projectSection({ project: { title, description, hours } }: Plan, status?: ProjectStatus): string {
  const created = status && status !== 'locked' && status !== 'ready';
  const name = created
    ? `<button type="button" class="link" data-action="open-project">${richText(title)}</button>` : `<strong>${richText(title)}</strong>`;
  const note = status === 'locked' ? '<p class="muted">Complete all the exercises to unlock it.</p>' : '';
  return `<div class="row">${status ? (created ? MARK[status] : NOT_CREATED) : ''}<div>
    <p>${name} <span class="muted">${hours} h</span></p><p>${richText(description)}</p>
    <p class="muted">You write the business logic, your own test cases and a README.</p>${note}</div></div>`;
}
