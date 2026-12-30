// Tries the final project with the real Claude: creates it, a simulated student solves it
// seeing only the statement, and the teacher reviews it.
// Uses your account: npm run try-project [-- language] [model]
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { AskAI } from '../core/ai';
import { liveAI } from './liveAI';
import { createProject } from '../core/projectCreator';
import { Plan } from '../core/interview';
import { readLanguage } from '../core/evaluator';
import { toFiles, writeFiles, Files, FileList, formatFiles } from '../core/files';
import { projectReport } from '../core/report';
import { compose, object, text } from '../core/messages';
import { judgeExplanation, readSolution, reviewProject } from '../core/teacher';
import { statement, changeStatement, Stage, evaluateProject, logicOk, STARTER_README, testsOk, versionsOf } from '../core/project';

const plan = (language: string, title: string, exercises: [string, string][], project: [string, string]): Plan => ({
  title, summary: '', language, weeks: 3, skipped: [],
  units: [{ title: 'All', exercises: exercises.map(([t, o]) => ({ title: t, goals: [o], minutes: 35, mode: 'you-code' })) }],
  project: { title: project[0], description: project[1], hours: 4 },
});
const cases = [
  { topic: 'I want to learn Rust', plan: plan('rust', 'Rust for Go developers', [['Borrowing: longest word', 'Return a borrowed slice'], ['Enums: order status', 'Model states with an enum and match'], ['Result: parse a price', 'Return errors with Result'], ['Option: find a contact', 'Handle a missing value']], ['Terminal To-Do List', 'A to-do list with tasks that move between states']) },
  { topic: 'I want to learn OOP', plan: plan('java', 'OOP with Java', [['Encapsulation: bank account', 'Protect the state of an object'], ['Interfaces: payment methods', 'Depend on an interface'], ['Composition: shopping cart', 'Build objects from other objects'], ['Exceptions: stock', 'Reject invalid operations']], ['Small Shop', 'A shop with products, stock, a cart and discounts']) },
  { topic: 'I want to learn Python from zero', plan: plan('python', 'Python from Zero', [['Functions: clean a file name', 'Write a function that returns a value'], ['Decisions: file type', 'Use if'], ['Dictionaries: choose a folder', 'Match a key with a value'], ['Loops: a folder for every file', 'Build a list with a loop']], ['Downloads Organizer Planner', 'Take a list of file names and plan the clean name and folder for each one']) },
  { topic: 'I want to learn concurrency in Go', plan: plan('go', 'Concurrency in Go', [['Goroutines: sum in parallel', 'Start goroutines and wait for them'], ['Mutex: safe counter', 'Protect shared data'], ['Worker pool: limited work', 'Limit how many tasks run at once'], ['Context: stop early', 'Cancel work']], ['Crawler Engine', 'The engine of a web crawler that visits pages through a fetch function']) },
  { topic: 'I want to learn C', plan: plan('c', 'C from Python', [['Memory: trim a text', 'Reserve exact memory'], ['Structs: a contact', 'Group data'], ['Arrays: a growing list', 'Use realloc'], ['Errors: parse a number', 'Report an error with a return value']], ['Contact Book', 'A list of contacts in memory, with search and removal']) },
  { topic: 'I want to learn JavaScript', plan: plan('javascript', 'JavaScript for Python developers', [['Closures: run only once', 'Remember a value'], ['Objects: update without changing', 'Copy objects'], ['Arrays: group orders', 'Use reduce and map'], ['Promises: try again', 'Handle a rejected promise']], ['Small Shop', 'A shop with products, stock, a cart and discounts']) },
  { topic: 'I want to learn TypeScript', plan: plan('typescript', 'TypeScript for JavaScript developers', [['Unions: add up payments', 'Narrow a union'], ['Generics: group by key', 'Write a generic function'], ['Readonly: safe updates', 'Protect data'], ['Unknown: check data', 'Write a type guard']], ['Order Rules', 'Orders that move between states, with payments and refunds']) },
  { topic: 'I want to learn Elixir', plan: plan('elixir', 'Elixir for Ruby developers', [['Pattern matching: read commands', 'Match in function heads'], ['Enum: count words', 'Transform lists'], ['With: check an order', 'Chain steps that can fail'], ['Structs: a task', 'Model data']], ['To-Do List', 'A to-do list with commands and states']) },
  { topic: 'I want to learn Kubernetes', plan: plan('kubernetes', 'Kubernetes from Docker', [['Deployments: run copies', 'Describe pods with a template'], ['Services: reach the pods', 'Use a selector'], ['ConfigMaps: configure', 'Pass configuration to a container'], ['Probes: is it ready', 'Check the health of a container']], ['Web Shop', 'The manifests of a web shop with a web server, an API and a database']) },
  { topic: 'I want to learn Helm', plan: plan('helm', 'Helm for Kubernetes users', [['Values: configure a deployment', 'Read values'], ['Conditions: an optional Ingress', 'Use if'], ['Loops: environment variables', 'Use range'], ['Named templates: shared labels', 'Use include']], ['Web Application Chart', 'A chart for a web application that each customer configures']) },
  { topic: 'I want to learn Podman', plan: plan('podman', 'Containers with Podman', [['Containerfile: package a program', 'Write the first instructions'], ['Layers: reuse the cache', 'Order the instructions'], ['Stages: a safe final image', 'Copy only the result'], ['Quadlet: run a service', 'Describe a container']], ['Packaged Web Application', 'The Containerfile of a web application, and the Quadlet files that run it with its database']) },
];

async function tryOut({ topic, plan: p }: (typeof cases)[number], model: string) {
  let spent = 0;
  const { create, unit } = liveAI(model);
  const ai: AskAI = create((d) => { spent += d; });
  const transcript: string[] = [];
  const say = (t: string) => transcript.push(t);
  const languageFolder = path.join(__dirname, '..', '..', 'languages', p.language);
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'project-'));
  let ok = true;
  const expect = (condition: boolean, what: string) => { if (!condition) { ok = false; } say(`${condition ? '✓' : '✗'} ${what}`); };
  try {
    const { name, studentTests } = await readLanguage(languageFolder);
    const startedAt = Date.now();
    const project = await createProject(ai, { profile: { topic, turns: [] }, plan: p, languageFolder }, undefined, (a) => say(`NOTICE ${a.slice(0, 1500)}`));
    say(`CREATED in ${Math.round((Date.now() - startedAt) / 1000)} s, ${spent.toFixed(3)} ${unit}`);
    const md = statement(p.project.title, p.project.hours, project, { plan: p }, studentTests!);
    say(md); say(`--- starter\n${formatFiles(project.starter)}`);
    say(`--- mistakes\n${project.versions.map((v) => `${v.rule}. ${v.error}`).join('\n')}\n--- change: ${project.change.text}`);
    say(`--- solution: ${Object.values(project.solution).join('\n').split('\n').length} lines`);

    const folder = path.join(root, 'student');
    const evaluate = (stage: Stage) => evaluateProject({ folder, languageFolder, project, stage });
    await writeFiles(folder, { ...project.starter, 'README.md': STARTER_README });
    const helpers = Object.fromEntries(await Promise.all(studentTests!.helpers.map(async (f) => [f, await fs.readFile(path.join(languageFolder, f), 'utf8')])));
    const untouched = await evaluate('initial');
    expect(!logicOk(untouched) && !testsOk(untouched), 'the starter code is not right');

    const submission = async (stage: Stage) => {
      const { code, statements } = await readSolution(folder);
      return {
        exercise: { id: 'p', title: p.project.title, language: p.language, mode: 'you-code' as const, minutes: 240, goals: ['x'], criteria: project.rules.map((r) => r.text) },
        language: name, statement: stage === 'change' ? `${md}\n${changeStatement(project)}` : md,
        code, readme: statements['README.md'],
      };
    };
    const work = async (stage: Stage, hint = '') => {
      const e = await submission(stage);
      const r = await ai({
        system: 'You are a good software engineering student. Do the project: write the code, thorough test cases for every rule and its edge cases, and the README. Return every file that you change, complete, with the same paths. Use only what the project says.',
        message: compose({ project: e.statement, files: formatFiles({ ...e.code, ...helpers, 'README.md': e.readme }), ...(hint ? { feedback: hint } : {}) }),
        schema: object({ files: { type: 'array', items: object({ path: text, content: text }) } }), timeout: 400_000,
      }) as { files: FileList };
      await writeFiles(folder, toFiles(r.files) as Files);
    };
    for (const stage of ['initial', 'change'] as const) {
      if (stage === 'change') {
        const before = await evaluate('change');
        expect(!logicOk(before) || !testsOk(before), 'it is not right without making the change');
      }
      await work(stage);
      let r = await evaluate(stage);
      if (!logicOk(r) || !testsOk(r)) {
        say(`First attempt (${stage}):\n${projectReport('', r)}`);
        await work(stage, projectReport('', r));
        r = await evaluate(stage);
      }
      expect(logicOk(r) && testsOk(r), `the student succeeds (${stage}) against ${versionsOf(project, stage).length} versions`);
      if (!logicOk(r) || !testsOk(r)) { say(projectReport('', r)); }
      const e = await submission(stage);
      const review = await reviewProject(ai, e, r, stage);
      say(`REVIEW (${stage}) ${JSON.stringify(review, null, 1)}`);
      expect(review.readme!.length === 0, `README accepted (${stage})`);
      if (stage === 'change' && review.question) {
        expect(!(await judgeExplanation(ai, e, review.question, 'Because it works better this way.')).accepted, 'rejects an empty explanation');
      }
    }

    // Only the example test and a README that lies
    await writeFiles(folder, { [studentTests!.file]: project.starter[studentTests!.file], 'README.md': '# My project\n\nIt is a chess game. Run `play` to start.\n' });
    const weak = await evaluate('change');
    expect(!testsOk(weak) && weak.tests.kind === 'ran', 'the example tests are not enough');
    const bad = await reviewProject(ai, await submission('change'), weak, 'change');
    say(`REVIEW (bad tests and README) ${JSON.stringify(bad, null, 1)}`);
    expect(bad.readme!.length > 0 && bad.question === undefined, 'the false README is not accepted and there is no question');
  } catch (error) {
    expect(false, `ERROR ${(error as Error).stack}`);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
  say(`TOTAL COST ${spent.toFixed(3)} ${unit}`);
  return { ok, text: transcript };
}

async function main() {
  const [filter, model = 'sonnet'] = process.argv.slice(2);
  await Promise.all(cases.filter((c) => !filter || c.plan.language === filter).map(async (c) => {
    const { ok, text: t } = await tryOut(c, model);
    console.log(`\n===== ${ok ? '✓' : '✗'} ${c.plan.language}\n${t.join('\n\n')}`);
    if (!ok) { process.exitCode = 1; }
  }));
}

void main();
