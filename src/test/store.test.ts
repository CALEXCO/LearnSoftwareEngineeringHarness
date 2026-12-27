import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { after, before, test } from 'node:test';
import { Store, courseContaining, isInside, COURSE_FILE, courseIdOf, courseMarker, newCourseId, courseSummary } from '../core/store';
import { Course } from '../core/course';
import { Plan } from '../core/interview';
import { coursePage } from '../core/coursePage';
import { Progress } from '../core/progress';

let root: string;
before(async () => { root = await fs.mkdtemp(path.join(os.tmpdir(), 'store-test-')); });
after(() => fs.rm(root, { recursive: true, force: true }));

const e = (title: string) => ({ title, minutes: 30, goals: ['o'], mode: 'you-code' as const });
const plan: Plan = {
  title: 'T', summary: '', language: 'python', weeks: 1, skipped: [],
  units: [{ title: 'U', exercises: [e('one'), e('two')] }], project: { title: 'P', description: 'd', hours: 2 },
};
const newCourse = (folder: string): Course => ({
  folder, profile: { topic: 't', turns: [] }, plan,
  created: { 0: { id: 'a', folder: path.join(folder, '01-one') } }, project: { id: 'p', folder: path.join(folder, 'final') },
});

test('two windows share the progress and do not overwrite different data', async () => {
  const [one, other] = [new Store(root), new Store(root)];
  const progress = (a: Store) => new Progress({ read: (id) => a.exercise(id).status, save: (id, status) => a.updateExercise(id, { status }) });
  await progress(one).start('x');
  other.updateExercise('x', { problems: ['p'] });
  await progress(one).set('x', 'completed');
  assert.deepEqual(other.exercise('x'), { status: 'completed', problems: ['p'] });
  assert.equal(progress(other).status('y'), 'pending');
  assert.deepEqual(await fs.readdir(path.join(root, 'exercises')), ['x.json']); // No temporary leftovers
});

test('a course is found from inside, and even if it is moved', async () => {
  const store = new Store(root);
  const before = path.join(root, 'course');
  const id = newCourseId();
  await fs.mkdir(path.join(before, '01-one'), { recursive: true });
  await fs.writeFile(path.join(before, COURSE_FILE), courseMarker(id, 'T'));
  store.saveCourse(id, newCourse(before));
  assert.deepEqual(courseContaining(path.join(before, '01-one')), { id, folder: before });
  assert.equal(courseContaining(root), undefined);

  const after = path.join(root, 'another place');
  await fs.rename(before, after);
  const c = store.course(courseContaining(after)!.id, after)!;
  assert.deepEqual([c.folder, c.created[0].folder, c.project!.folder], [after, path.join(after, '01-one'), path.join(after, 'final')]);
  // Two changes in a row, each on top of the last one saved
  store.updateCourse(id, after, (x) => { x.created[1] = { id: 'b', folder: path.join(after, '02-two') }; });
  assert.deepEqual(Object.keys(new Store(root).course(id, after)!.created), ['0', '1']);
  assert.throws(() => store.updateCourse('course-0', after, () => {}), /missing/);
});

test('does not trust a foreign course.json', async () => {
  const folder = path.join(root, 'foreign');
  await fs.mkdir(folder);
  for (const bad of ['{"id":"../../x"}', '{"id":7}', '{"name":"Moodle"}', 'null', 'broken']) {
    await fs.writeFile(path.join(folder, COURSE_FILE), bad);
    assert.equal(courseIdOf(folder), undefined, bad);
  }
});

test('isInside does not confuse folders with similar names', () => {
  assert.ok(isInside('/a/b', '/a/b') && isInside('/a/b/c', '/a/b') && isInside('/a', '/'));
  assert.ok(!isInside('/a/bc', '/a/b'));
});

test('summarizes the course and says where the next one will be created', () => {
  const c = newCourse('/x');
  assert.equal(courseSummary(c, (id) => (id === 'a' ? 'completed' : 'pending')), '1 of 2 exercises completed');
  assert.equal(courseSummary(c, () => 'completed'), 'Completed');
  const html = coursePage({ kind: 'start', destination: 'a <b>', hasCourse: true }, 'n');
  assert.match(html, /inside <code>a &lt;b&gt;<\/code>/);
  assert.match(html, /does not change/);
});
