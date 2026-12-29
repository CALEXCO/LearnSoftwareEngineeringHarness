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

test('the code uses every file in prompts/, and every placeholder has a value', () => {
  const core = path.join(root, 'src', 'core');
  const code = fs.readdirSync(core).map((f) => fs.readFileSync(path.join(core, f), 'utf8')).join('\n');
  const known = ['common', 'language', 'tests_file', 'max_questions', 'wrong_solutions', 'max_versions', 'context', 'question'];
  const files = fs.readdirSync(path.join(root, 'prompts'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md'));
  assert.ok(files.length > 15);
  for (const file of files) {
    const name = file.slice(0, -3).split(path.sep).join('/');
    const used = name.endsWith('/common') || code.includes(`'${name}'`) || (name.startsWith('teacher/') && code.includes(`'${name.slice(8)}'`));
    assert.ok(used, `${file} is not used`);
    for (const [, placeholder] of fs.readFileSync(path.join(root, 'prompts', file), 'utf8').matchAll(/\{(\w+)\}/g)) {
      assert.ok(known.includes(placeholder), `${file}: {${placeholder}}`);
    }
  }
});

test('fills in the values and the common part, and leaves other braces alone', () => {
  const text = prompt('create-direct/review', { language: 'Go {tests_file} $&', tests_file: 'x_test.go' });
  assert.ok(text.includes(prompt('create-direct/common', { language: 'Go {tests_file} $&' })));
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
