import test, { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { CustomPrompts, prompt, teacherPrompt, TEACHER_PROMPTS, TeacherPrompt, useCustomPrompts } from '../core/prompts';

const root = path.join(__dirname, '..', '..');

function customize(t: TestContext) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'prompts-'));
  const custom = new CustomPrompts(folder);
  useCustomPrompts(custom);
  t.after(() => { useCustomPrompts(undefined); fs.rmSync(folder, { recursive: true, force: true }); });
  return custom;
}

test('there is one file for each agent, the code uses every section, and every placeholder has a value', () => {
  const core = path.join(root, 'src', 'core');
  const code = fs.readdirSync(core).map((f) => fs.readFileSync(path.join(core, f), 'utf8')).join('\n');
  const known = ['language', 'tests_file', 'max_questions', 'wrong_solutions', 'max_versions', 'context', 'question'];
  const files = fs.readdirSync(path.join(root, 'prompts'), { withFileTypes: true }).filter((f) => f.name !== '.DS_Store');
  assert.ok(files.length > 5);
  for (const file of files) {
    assert.ok(file.isFile() && file.name.endsWith('.md'), `${file.name} is not the file of an agent`);
    const agent = file.name.slice(0, -3);
    const text = fs.readFileSync(path.join(root, 'prompts', file.name), 'utf8');
    const tasks = [...text.matchAll(/^# ([a-z][a-z-]*)\r?$/gm)].map(([, task]) => task);
    assert.ok(text.startsWith(`# ${tasks[0]}`), `${file.name} does not start with a section`);
    assert.equal(new Set(tasks).size, tasks.length, `${file.name} repeats a section`);
    assert.equal(tasks.includes('common'), text.includes('{common}'), `${file.name}: common`);
    for (const task of tasks) {
      const used = task === 'common' || code.includes(`'${agent}/${task}'`) || (agent === 'teacher' && code.includes(`'${task}'`));
      assert.ok(used, `${agent}/${task} is not used`);
      for (const [, placeholder] of prompt(`${agent}/${task}`).matchAll(/\{(\w+)\}/g)) {
        assert.ok(known.includes(placeholder), `${agent}/${task}: {${placeholder}}`);
      }
    }
  }
});

test('a task without instructions is an error', () => {
  assert.throws(() => prompt('teacher/sing'), /prompts\/teacher\.md has no instructions for "sing"/);
});

test('the student can open only the three instructions of the teacher without hidden data, one at a time', (t) => {
  const custom = customize(t);
  const names = Object.keys(TEACHER_PROMPTS) as TeacherPrompt[];
  assert.deepEqual([...names].sort(), ['judge-explanation', 'review-exercise', 'review-project']);
  const all = [...names, 'judge-correction', 'review-spec', 'change-question', 'fixed-review', 'fixed-explanation'];
  for (const name of names) {
    const opened = fs.readFileSync(custom.open(name), 'utf8');
    assert.equal(opened, `${prompt(`teacher/${name}`)}\n`);
    assert.doesNotMatch(opened, /^# /m);
    for (const other of all.filter((o) => o !== name)) {
      assert.ok(!opened.includes(prompt(`teacher/${other}`).slice(0, 100)), `${name} shows ${other}`);
    }
  }
});

test('fills in the values and the common part, and leaves other braces alone', () => {
  const text = prompt('direct-creator/review', { language: 'Go {tests_file} $&', tests_file: 'x_test.go' });
  assert.ok(text.includes(prompt('direct-creator/common', { language: 'Go {tests_file} $&' })));
  assert.ok(text.includes('x_test.go') && !text.includes('{common}'));
});

test('without changes the teacher uses the original instructions, even if the student opened them', (t) => {
  const original = teacherPrompt('review-exercise', { language: 'Go' });
  const custom = customize(t);
  assert.equal(teacherPrompt('review-exercise', { language: 'Go' }), original);
  custom.open('review-exercise');
  assert.equal(custom.text('review-exercise'), undefined);
  assert.equal(teacherPrompt('review-exercise', { language: 'Go' }), original);
  fs.writeFileSync(custom.file('review-exercise'), ' \n');
  assert.equal(teacherPrompt('review-exercise', { language: 'Go' }), original);
});

test('uses the changes of the student, followed by the rules that cannot be changed', (t) => {
  const custom = customize(t);
  for (const name of Object.keys(TEACHER_PROMPTS) as TeacherPrompt[]) {
    fs.writeFileSync(custom.open(name), 'Talk like a pirate about {language} and {this}.');
    const text = teacherPrompt(name, { language: 'Go', ...(name === 'review-project' ? { question: 'always null.' } : {}) });
    assert.ok(text.startsWith('Talk like a pirate about Go and {this}.\n\n'), name);
    assert.match(text, /these rules, which always win:[^]*Never give a grade/);
    assert.doesNotMatch(text, /\{question\}/);
  }
  assert.match(teacherPrompt('review-exercise', { language: 'Go' }), /question: if all tests pass/);
  assert.match(teacherPrompt('review-project', { language: 'Go', question: 'always null.' }), /question: always null/);
  assert.match(teacherPrompt('judge-explanation', {}), /Accept only an answer that is correct/);
});

test('opening the instructions again never overwrites the changes', (t) => {
  const custom = customize(t);
  fs.writeFileSync(custom.open('review-project'), 'Mine');
  assert.equal(fs.readFileSync(custom.open('review-project'), 'utf8'), 'Mine');
});
