// Tries the interview, the plan and the creation of exercises with the real Claude.
// Uses your account: npm run try-creator [-- language] [model]
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { AskAI } from '../core/ai';
import { liveAI } from './liveAI';
import { exercisesOf, describePlan, AvailableLanguage, Profile, proposePlan, nextStep } from '../core/interview';
import { evaluate } from '../core/evaluator';
import { createExercise } from '../core/generator';
import { writeFiles } from '../core/files';
import { report } from '../core/report';
import { compose, object, text } from '../core/messages';

const LANGUAGES = path.join(__dirname, '..', '..', 'languages');
const available: AvailableLanguage[] = [['go', 'Go'], ['python', 'Python'], ['rust', 'Rust'], ['java', 'Java'], ['c', 'C'], ['javascript', 'JavaScript'],
  ['typescript', 'TypeScript'], ['elixir', 'Elixir'], ['kubernetes', 'Kubernetes'], ['helm', 'Helm'], ['podman', 'Podman']]
  .map(([id, name]) => ({ id, name, installed: true }));

const students = [
  { language: 'rust', topic: 'Quiero aprender a programar en Rust', persona: 'You know Go well, have never used Rust, want to build terminal tools and have 3 hours per week.' },
  { language: 'java', topic: 'I want to learn OOP', persona: 'You know basic Python functions, no classes. You want to use Java, build a small shop system and have 2 hours per week.' },
  { language: 'python', topic: 'Quiero aprender Python desde cero', persona: 'You have never programmed. You want to automate boring tasks and have 5 hours per week.' },
  { language: 'go', topic: 'I want to learn concurrency in Go', persona: 'You know Go syntax and slices well, but have never used goroutines. You want to build a web crawler and have 4 hours per week.' },
  { language: 'c', topic: 'I want to learn C', persona: 'You know Python well, have never managed memory. You want to understand pointers, build a small text tool and have 3 hours per week.' },
  { language: 'javascript', topic: 'Quiero aprender JavaScript', persona: 'You know basic Python. You want to build the logic of a small web shop and have 3 hours per week.' },
  { language: 'typescript', topic: 'I want to learn TypeScript', persona: 'You know JavaScript well, but have never used types. You want to model orders and payments and have 2 hours per week.' },
  { language: 'elixir', topic: 'I want to learn Elixir', persona: 'You know Ruby well, have never done functional programming. You want to build a chat server and have 3 hours per week.' },
  { language: 'kubernetes', topic: 'Quiero aprender Kubernetes', persona: 'You know Docker and basic YAML, have never used Kubernetes. You want to deploy a web shop and have 3 hours per week.' },
  { language: 'helm', topic: 'I want to learn Helm', persona: 'You know Kubernetes manifests well, have never written a chart. You want to package a web application for several customers and have 2 hours per week.' },
  { language: 'podman', topic: 'I want to learn Podman', persona: 'You know Linux and Python, have never written a Containerfile. You want to package a web application with its database and have 2 hours per week.' },
];

async function tryOut({ language, topic, persona }: (typeof students)[number], model: string) {
  let spent = 0;
  const { create, unit } = liveAI(model);
  const ai: AskAI = create((d) => { spent += d; });
  const transcript: string[] = [];
  const say = (t: string) => transcript.push(t);
  const startedAt = Date.now();
  try {
    const profile: Profile = { topic, turns: [] };
    for (;;) {
      const step = await nextStep(ai, profile, available);
      if (step.kind === 'impossible') { throw new Error(step.reason); }
      if (step.kind === 'ready') { break; }
      const { answer } = await ai({
        system: `You are a student. ${persona} Answer the question truthfully, in one short sentence. If your background does not let you know something, say so.`,
        message: JSON.stringify(step.question), schema: object({ answer: text }),
      }) as { answer: string };
      profile.turns.push({ question: step.question, answer });
      say(`Q: ${step.question.text}${step.question.code ? `\n${step.question.code}` : ''}\n   [${step.question.options.join(' | ')}]\nA: ${answer}`);
    }
    const plan = await proposePlan(ai, profile, available);
    say(describePlan(plan));
    const planCost = spent;
    if (plan.language !== language) { throw new Error(`Expected ${language}, not ${plan.language}`); }

    // The first one and one from the end, which is usually the hardest
    const all = exercisesOf(plan);
    const results = await Promise.all([0, all.length - 1].map(async (position) => {
      const languageFolder = path.join(LANGUAGES, language);
      const startedOn = Date.now();
      const g = await createExercise(ai, { profile, plan, position, exercise: all[position], earlierExercises: [], languageFolder }, undefined,
        (a) => say(`NOTICE ${a.slice(0, 700)}`));
      const seconds = Math.round((Date.now() - startedOn) / 1000);
      // Independent test: someone who sees only the statement must be able to solve it
      const r = await ai({
        system: 'Solve this programming exercise. Return every starter file, completed. Use only what the statement says.',
        message: compose({ statement: g.statement, files: JSON.stringify(g.starter) }),
        schema: object({ files: { type: 'array', items: object({ path: text, content: text }) } }), timeout: 200_000,
      }) as { files: { path: string; content: string }[] };
      const root = await fs.mkdtemp(path.join(os.tmpdir(), 'creator-'));
      try {
        await writeFiles(path.join(root, 's'), { ...g.starter, ...Object.fromEntries(r.files.filter((f) => f.path in g.starter).map((f) => [f.path, f.content])) });
        await writeFiles(path.join(root, 't'), g.tests);
        const e = await evaluate({ folder: path.join(root, 's'), languageFolder, testsFolder: path.join(root, 't') });
        const ok = e.kind === 'ran' && e.allPass;
        say(`${ok ? '✓' : '✗'} EXERCISE ${position + 1} (${seconds} s): ${all[position].title}\n${g.statement}\n--- starter\n${Object.values(g.starter).join('\n')}\n--- mistakes: ${g.wrongSolutions.map((x) => x.error).join(' / ')}${ok ? '' : `\n--- another student cannot do it:\n${report('', e)}`}`);
        return ok;
      } finally { await fs.rm(root, { recursive: true }); }
    }));
    say(`COST interview and plan ${planCost.toFixed(3)} ${unit}, total ${spent.toFixed(3)} ${unit} · ${Math.round((Date.now() - startedAt) / 1000)} s`);
    return { ok: results.every(Boolean), text: transcript };
  } catch (error) {
    say(`✗ ERROR ${(error as Error).message} (${spent.toFixed(3)} ${unit})`);
    return { ok: false, text: transcript };
  }
}

async function main() {
  const [filter, model = 'sonnet'] = process.argv.slice(2);
  const chosen = students.filter((a) => !filter || a.language === filter);
  const r = await Promise.all(chosen.map((a) => tryOut(a, model)));
  r.forEach(({ ok, text: t }, i) => console.log(`\n===== ${ok ? '✓' : '✗'} ${chosen[i].language}\n${t.join('\n\n')}`));
  process.exitCode = r.every((x) => x.ok) ? 0 : 1;
}

void main();
