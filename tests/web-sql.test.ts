/** TypeScript, the languages without versions (JavaScript, HTML, CSS) and the databases. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/core/analyze.ts';
import { detectApp } from '../src/core/detect.ts';
import { searchHint } from '../src/core/hint.ts';
import { readProject } from '../src/core/project.ts';
import { analyzeOthers } from '../src/core/report.ts';
import type { AppPack, TutorialInfo } from '../src/core/types.ts';
import { detectVersion } from '../src/core/versions.ts';
import { PACKS, packById } from '../src/data.ts';
import { comment, none, spoken, video } from './helpers.ts';

const app = (id: string) => packById(id) as AppPack;
const info = (o: Partial<TutorialInfo> = {}) => video({ medium: 'answer', tags: [], category: '', channel: '', title: '', ...o });
const check = (id: string, o: Partial<TutorialInfo>, text: string[], comments: string[] = [], userVersion = app(id).app.latestStable) =>
  analyze({ pack: app(id), video: info(o), userVersion, transcript: spoken(...text), comments: comments.map((c) => comment(c)) });
const found = (r: ReturnType<typeof check>) => r.matches.map((m) => m.change.id).sort();
const which = (o: Partial<TutorialInfo>) => detectApp(PACKS, info(o))?.app.id ?? null;
const video_ = (title: string, o: Partial<TutorialInfo> = {}) => which({ medium: 'video', title, category: 'Education', ...o });

test('questions about the web languages and databases are recognised', () => {
  assert.equal(which({ title: 'How does this work in a callback?', topics: ['javascript', 'callback', 'this'] }), 'javascript');
  assert.equal(which({ title: 'How do I center a div?', topics: ['css', 'alignment'] }), 'css');
  assert.equal(which({ title: 'What is the point of this attribute?', topics: ['html'] }), 'html');
  assert.equal(which({ title: 'Index signature of a type', topics: ['typescript'] }), 'typescript');
  assert.equal(which({ title: 'Duplicate rows', topics: ['mysql', 'sql'] }), 'mysql');
  assert.equal(which({ title: 'Duplicate rows', topics: ['sql', 'postgresql'] }), 'postgresql');
  assert.equal(which({ title: 'Duplicate rows', topics: ['sql', 'sql-server', 't-sql'] }), 'sql-server');
  assert.equal(which({ title: 'Duplicate rows', topics: ['sql'] }), null, 'every database is different');
});

test('the application goes before the language it is written in', () => {
  assert.equal(which({ title: 'Update an array in state', topics: ['javascript', 'reactjs'] }), 'react');
  assert.equal(which({ title: 'Read a file', topics: ['javascript', 'node.js'] }), 'node');
  assert.equal(which({ title: 'Read a file', topics: ['javascript', 'typescript'] }), 'typescript');
  assert.equal(video_('Build a chat with JavaScript and React'), 'react');
  assert.equal(video_('Tailwind CSS Crash Course'), 'tailwind');
  assert.equal(video_('JavaScript Tutorial for Beginners', { description: 'We write the code in VS Code. Also see my React course.', tags: ['javascript', 'react', 'coding'] }), 'javascript');
  assert.equal(video_('HTML & CSS Full Course for Beginners'), 'html');
  assert.equal(video_('CSS Grid Tutorial'), 'css');
});

test('frameworks with versions of their own are not judged as the bare language', () => {
  assert.equal(which({ title: 'Hide an element', topics: ['javascript', 'jquery'] }), null);
  assert.equal(which({ title: 'Column width', topics: ['css', 'twitter-bootstrap'] }), 'bootstrap');
  assert.equal(which({ title: 'Inject a service', topics: ['angular', 'typescript'] }), null);
  assert.equal(video_('Vue JavaScript Tutorial for Beginners', { tags: ['javascript'] }), 'vue');
  assert.equal(video_('Svelte JavaScript Tutorial for Beginners', { tags: ['javascript'] }), null);
  assert.equal(video_('Java Tutorial for Beginners', { tags: ['java', 'coding'] }), null, 'Java is not JavaScript');
});

test('outdated JavaScript that browsers still accept does not change the answer', () => {
  const r = check('javascript', { published: '2013-05-01' }, ['if (event.keyCode === 13) {', 'text.substr(0, 3)', 'document.write(text)', 'el.__proto__']);
  assert.equal(r.verdict.kind, 'works');
  assert.deepEqual(found(r), ['document-write', 'keycode', 'proto', 'substr']);
});

test('JavaScript that was removed does, whatever the date of the answer', () => {
  for (const published of ['2012-01-01', '2026-01-01', '']) {
    const r = check('javascript', { published }, ["el.addEventListener('DOMNodeInserted', add)"]);
    assert.equal(r.verdict.kind, 'some', published);
    assert.deepEqual(found(r), ['mutation-events']);
  }
  const all = check('javascript', { published: '2012-01-01' }, ["el.addEventListener('DOMNodeInserted', add)", "openDatabase('x', '1.0', '', 1)", 'Object.observe(list, show)']);
  assert.equal(all.verdict.kind, 'outdated');
});

test('an answer without anything outdated still works, never with high confidence', () => {
  const r = check('css', { published: '2024-05-01' }, ['.box { display: grid; gap: 1rem; }']);
  assert.equal(r.verdict.kind, 'works');
  assert.equal(r.verdict.confidence, 'medium');
  assert.doesNotMatch(r.verdict.reasons.join(' '), /now|estimated/);
});

test('without text there is nothing to say about a language', () => {
  const r = analyze({ pack: app('javascript'), video: info({ medium: 'video', title: 'JavaScript Tutorial', published: '2015-01-01' }), userVersion: 'now', transcript: none, comments: [] });
  assert.equal(r.verdict.kind, 'unknown');
  assert.doesNotMatch(r.verdict.reasons.join(' '), /now/);
});

test('an answer that already shows the new way is not outdated', () => {
  assert.deepEqual(found(check('javascript', {}, ['Do not use event.keyCode.', 'Compare event.key with "Enter".'])), []);
  assert.deepEqual(found(check('css', {}, ['word-wrap: break-word;', 'overflow-wrap: break-word;'])), []);
  assert.deepEqual(found(check('javascript', {}, ['const id = CSS.escape(name)'])), []);
});

test('names that look alike', () => {
  assert.deepEqual(found(check('javascript', {}, ['text.substring(0, 3)', 'the user should escape this'])), []);
  assert.deepEqual(found(check('html', {}, ['<main> has a <footer>', '<fontisto>'])), []);
  assert.deepEqual(found(check('css', {}, ['grid-gap: 1rem'])), ['grid-gap']);
  assert.deepEqual(found(check('css', {}, ['page-break-inside: avoid'])), ['page-break']);
});

test('comments count for a language too', () => {
  const r = check('javascript', { published: '2015-01-01' }, ['document.execCommand("copy")'], ['execCommand is not working anymore in new versions', 'document.execCommand has been removed for me']);
  assert.equal(r.verdict.kind, 'some');
});

test('CSS and HTML are checked next to a framework, but Tailwind CSS is not CSS', () => {
  const list = (title: string, ...text: string[]) => analyzeOthers(PACKS, app('react'), { video: video({ title, tags: [], description: '' , published: '2021-05-01' }), transcript: spoken(...text), versionOf: (p) => p.app.latestStable }).map((o) => o.pack.app.id);
  assert.deepEqual(list('React and Tailwind CSS'), ['tailwind']);
  assert.deepEqual(list('React and CSS'), ['css']);
});

test('no version next to a search result for a language', () => {
  assert.equal(searchHint(PACKS, info({ medium: 'video', title: 'JavaScript Tutorial for Beginners' }), { from: '2020-01-01', to: '2021-01-01' }, (p) => p.app.latestStable), null);
  assert.equal(searchHint(PACKS, info({ medium: 'video', title: 'TypeScript 5 Tutorial for Beginners' }), { from: '2024-01-01', to: '2025-01-01' }, (p) => p.app.latestStable)?.text.endsWith('→ 7.1'), true);
});

test('TypeScript versions and settings', () => {
  const v = (o: Partial<TutorialInfo>, ...text: string[]) => detectVersion(app('typescript').app, info(o), spoken(...text).segments).versions;
  assert.deepEqual(v({ title: 'TypeScript 4.9 satisfies' }), ['4.9']);
  assert.deepEqual(v({ title: 'Setup' }, 'this works since TS 2.8', 'I am using TypeScript 3.7'), ['3.7']);
  const r = check('typescript', { title: 'Set up TypeScript 4.9', published: '2023-01-01' }, ['in tsconfig.json', '"target": "es5",', '"moduleResolution": "node",', '"baseUrl": "./src",', '"outDir": "dist"']);
  assert.equal(r.verdict.kind, 'outdated');
  assert.deepEqual(found(r), ['baseurl-6-0', 'es5-6-0', 'resolution-node-6-0', 'rootdir-6-0']);
  assert.deepEqual(found(check('typescript', { title: 'TypeScript 4.9' }, ['"moduleResolution": "node16"', '"target": "es2015"'])), [], 'newer values are fine');
  assert.deepEqual(found(check('typescript', { title: 'TypeScript 4.9' }, ['axios.create({ baseURL: url })'])), [], 'not the setting');
  assert.deepEqual(found(check('typescript', { title: 'TypeScript 4.9' }, ['"target": "es5"'], [], '5.9')), [], 'still fine for someone on 5.9');
});

test('package.json also sets TypeScript', () => {
  const list = readProject(JSON.stringify({ devDependencies: { typescript: '^5.4.2' } }), PACKS);
  assert.deepEqual(list?.map((f) => [f.pack.app.id, f.version]), [['typescript', '5.4']]);
});

test('MySQL: users, reserved words and versions', () => {
  const at = (text: string[], published = '2014-01-01', yours?: string) => found(check('mysql', { published }, text, [], yours));
  assert.deepEqual(at(["GRANT ALL PRIVILEGES ON shop.* TO 'me'@'localhost' IDENTIFIED BY 'secret';"]), ['grant-create-8-0']);
  assert.deepEqual(at(["CREATE USER 'me'@'localhost' IDENTIFIED BY 'secret';", "GRANT ALL PRIVILEGES ON shop.* TO 'me'@'localhost';"]), []);
  assert.deepEqual(at(['SELECT name, @r := @r + 1 AS rank FROM players']), ['reserved-8-0']);
  assert.deepEqual(at(['the players are ranked in groups, returned as rows']), []);
  assert.deepEqual(at(['$text = base64_decode($x); if ($a && $b) { mysql }']), []);
  assert.deepEqual(at(["ALTER USER 'root'@'localhost' IDENTIFIED WITH mysql_native_password BY 'x';"], '2019-01-01', '8.0'), [], 'still there in 8.0');
  assert.deepEqual(at(["ALTER USER 'root'@'localhost' IDENTIFIED WITH mysql_native_password BY 'x';"], '2019-01-01'), ['native-password-8-4']);
  assert.deepEqual(detectVersion(app('mysql').app, info({ title: 'MySQL 8.0.30 on Windows' }), []).versions, ['8.0']);
  assert.deepEqual(detectVersion(app('mysql').app, info({ title: 'MySQL 9.3 on Windows' }), []).versions, ['9.0'], 'counts as the closest one on the list');
});

test('PostgreSQL: rights on the public schema, and versions with one or two numbers', () => {
  const grant = 'GRANT ALL PRIVILEGES ON DATABASE shop TO me;';
  assert.deepEqual(found(check('postgresql', { published: '2020-01-01' }, [grant])), ['public-schema-15']);
  assert.deepEqual(found(check('postgresql', { published: '2020-01-01' }, [grant, 'GRANT ALL ON SCHEMA public TO me;'])), []);
  assert.deepEqual(found(check('postgresql', { published: '2024-01-01' }, [grant])), [], 'written after the change');
  const v = (title: string) => detectVersion(app('postgresql').app, info({ title, published: '2024-10-01' }), []).versions;
  assert.deepEqual([v('PostgreSQL 9.6 setup'), v('PostgreSQL 14.5 setup'), v('Postgres 16 setup')], [['9.6'], ['14'], ['16']]);
});

test('SQL Server years are versions', () => {
  assert.deepEqual(detectVersion(app('sql-server').app, info({ title: 'SQL Server 2008 R2: rename a database' }), []).versions, ['2008']);
  const r = check('sql-server', { published: '2010-01-01' }, ["EXEC sp_dboption 'shop', 'single user', true"]);
  assert.deepEqual(found(r), ['dboption-2012']);
  assert.deepEqual(found(check('sql-server', { published: '2010-01-01' }, ['SET @id *= 2'])), []);
});
