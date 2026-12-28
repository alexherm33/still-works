/** Tutorials for a version that came out after the lists were made. Nothing is known about those, and the answer has to say so. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyze } from '../src/core/analyze.ts';
import { searchHint } from '../src/core/hint.ts';
import { newerTutorial } from '../src/core/newer.ts';
import { readProject } from '../src/core/project.ts';
import type { AppPack, Medium, TutorialInfo } from '../src/core/types.ts';
import { beyondList, detectVersion } from '../src/core/versions.ts';
import { PACKS, packById } from '../src/data.ts';

/** The examples count from the newest version on each list, so they stay right when the lists get newer ones. */
const next = (id: string): string => {
  const [major, minor] = packById(id)!.app.latestStable.split('.').map(Number);
  return minor === undefined ? String(major! + 1) : `${major}.${minor + 1}`;
};
const after = (id: string): string => new Date(Date.parse(packById(id)!.app.checked) + 300 * 86_400_000).toISOString();
const info = (id: string, over: Partial<TutorialInfo>): TutorialInfo => ({ id: 'https://example.com/a', title: 'A lesson', description: '', tags: [], channel: '', category: '', published: after(id), lengthSeconds: 600, ...over });
const found = (id: string, over: Partial<TutorialInfo>, ...said: string[]) => detectVersion(packById(id)!.app, info(id, over), said.map((text, start) => ({ start, text })));
const judge = (pack: AppPack, over: Partial<TutorialInfo>, said: string[] = ['welcome to this lesson and thank you for watching it'], userVersion = pack.app.latestStable) =>
  analyze({ pack, video: info(pack.app.id, over), userVersion, transcript: { state: 'ok', segments: said.map((text, start) => ({ start, text })) }, comments: [] });

test('the next version of every application with version numbers is recognised in a title', () => {
  const tested = PACKS.filter(({ app }) => !app.continuous && !app.living && !app.rolling && Number(app.latestStable.split('.')[0]) < 1000);
  assert.ok(tested.length >= 17, String(tested.length));
  for (const { app } of tested) {
    for (const title of [`${app.name} ${next(app.id)} tutorial for beginners`, `What's new in ${app.name} ${next(app.id)}`, `${app.name} ${next(app.id)} full course`]) {
      assert.equal(found(app.id, { title }).unlisted, next(app.id), title);
    }
  }
});

test('the answer says that nothing is known about that version', () => {
  const python = packById('python')!;
  const newest = python.app.latestStable;
  const { verdict, finding } = judge(python, { title: `Python ${next('python')} tutorial` });
  assert.equal(verdict.kind, 'unknown');
  assert.equal(verdict.confidence, 'low');
  assert.equal(finding.unlisted, next('python'));
  assert.deepEqual(verdict.reasons, [`It was made for Python ${next('python')}. That is newer than the list of changes, which goes up to ${newest}.`, `What changed in ${next('python')} is not known here yet.`]);
  assert.equal(newerTutorial(python, judge(python, { title: `Python ${next('python')} tutorial` }), [], info('python', {}), PACKS), null, 'no search for something newer');
  // For someone with an old version, the list still knows what they miss.
  const old = judge(python, { title: `Python ${next('python')} tutorial` }, ['here we use a match statement', 'match command: case "go":'], '3.8');
  assert.equal(old.verdict.direction, 'newer');
  assert.ok(['some', 'unknown'].includes(old.verdict.kind));
});

test('it is also found in a description, in what is said, in a link and in a package', () => {
  const v = next('python');
  assert.equal(found('python', { title: 'Learn to program', description: `In this video we use Python ${v}.` }).unlisted, v);
  assert.equal(found('python', { title: 'Learn to program' }, 'hello and welcome', `I am using python ${v} for this`).unlisted, v);
  const django = next('django');
  assert.equal(found('django', { title: 'Writing your first app', medium: 'page', id: `https://docs.djangoproject.com/en/${django}/intro/tutorial01/` }).unlisted, django);
  assert.equal(found('django', { title: 'Writing your first app', medium: 'page' }, `pip install django==${django}`).unlisted, django);
});

test('without a date an exact number is enough, and a whole number is not', () => {
  assert.equal(found('python', { title: `What's New In Python ${next('python')}`, medium: 'page', published: '' }).unlisted, next('python'));
  assert.equal(found('react', { title: `React ${next('react')} guide`, medium: 'page', published: '' }).unlisted, undefined);
});

test('other numbers are not a new version', () => {
  const r = next('react');
  for (const title of [`React ${r} interview questions`, `React ${r} best projects to build`, `React ${r} minutes crash course`, `React ${r} real world projects`, 'React 101', 'React 2027 full course', `React ${r}:00 chapter`]) assert.equal(found('react', { title }).unlisted, undefined, title);
  for (const title of ['Python 101 for beginners', 'Python 4 beginners', 'Python 4 Everybody', 'Python 100 days of code', 'Python 2027 course', 'Python 5 hour course', 'Python 3 tutorial']) assert.equal(found('python', { title }).unlisted, undefined, title);
  for (const id of ['excel', 'word', 'powerpoint', 'outlook', 'sql-server', 'notion', 'css', 'vscode']) assert.equal(found(id, { title: `${packById(id)!.app.name} 2027 full course` }).unlisted, undefined, id);
  assert.equal(found('react', { title: `React ${r} tutorial`, published: '2021-05-01' }).unlisted, undefined, 'a video from years before the list was made');
});

test('a warning about a later version does not make the tutorial one for that version', () => {
  const v = next('python');
  const quiet = (over: Partial<TutorialInfo>, ...said: string[]) => assert.equal(found('python', over, ...said).unlisted, undefined, JSON.stringify([over, said]));
  for (const line of [`this will be removed in Python ${v}`, `it is deprecated and gone in python ${v}`, `that is coming in python ${v}`, `new in python ${v}`, `if you are using python ${v} you can skip this`, `the next one is python ${v}`]) quiet({ title: 'Learn to program' }, line);
  for (const medium of ['answer', 'post'] as Medium[]) quiet({ medium, title: `DeprecationWarning: this will be removed in Python ${v}` });
  quiet({ title: 'Learn to program', description: `The old way will be removed in Python ${v}.` });
});

test('known versions still win', () => {
  const { latestStable } = packById('python')!.app;
  assert.deepEqual([found('python', { title: `Python ${latestStable} tutorial` }).versions, found('python', { title: `Python ${latestStable} tutorial` }).unlisted], [[latestStable], undefined]);
  assert.equal(found('python', { title: 'Python 3.12 tutorial', description: `Also works in Python ${next('python')}` }).versions[0], '3.12');
  assert.equal(beyondList(packById('vue')!.app, '3.3'), '', 'in between two versions on the list');
  assert.equal(beyondList(packById('unity')!.app, '2022.3'), '');
  assert.equal(beyondList(packById('blender')!.app, '2.8'), '');
});

test('search results name it, and a project file with it is not guessed', () => {
  const v = next('python');
  const hint = searchHint(PACKS, info('python', { title: `Python ${v} Tutorial for Beginners`, published: '' }), { from: '2027-09-01', to: '2027-10-01' }, (p) => p.app.latestStable);
  assert.equal(hint?.text, `Python ${v} → ${packById('python')!.app.latestStable}`);
  assert.match(hint!.explanation, /nothing is known about that version yet/);
  assert.equal(readProject(JSON.stringify({ dependencies: { react: `^${next('react')}.0.0` } }), PACKS)![0]!.problem, 'unknown');
});

test('a loose number has to belong to this application', () => {
  const v = next('blender');
  assert.equal(found('blender', { title: `Blender Beginner Tutorial ${v}` }).unlisted, v);
  assert.equal(found('blender', { title: `From Blender to Unreal Engine ${v}` }).unlisted, undefined);
  assert.equal(found('blender', { title: `Django ${v} admin, and a logo made in Blender` }).unlisted, undefined);
});

test('a very long text stays quick', () => {
  const start = performance.now();
  found('python', { medium: 'page' }, 'python 3 and '.repeat(60_000), `python ${next('python')} will `.repeat(40_000));
  assert.ok(performance.now() - start < 4000, `${Math.round(performance.now() - start)} ms`);
});
