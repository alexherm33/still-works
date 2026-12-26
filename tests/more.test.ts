/** Several applications in one tutorial, package.json, search results, other languages and old change lists. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readAge } from '../src/core/age.ts';
import { analyze } from '../src/core/analyze.ts';
import { fingerprints, readCache, writeCache, type Store } from '../src/core/cache.ts';
import { searchHint } from '../src/core/hint.ts';
import { readProject } from '../src/core/project.ts';
import { analyzeOthers, hasFindings, overall } from '../src/core/report.ts';
import type { AppPack, Transcript } from '../src/core/types.ts';
import { PACKS, packById } from '../src/data.ts';
import { lines, spoken, video } from './helpers.ts';

const app = (id: string) => packById(id) as AppPack;
const latest = (p: AppPack) => p.app.latestStable;
const others = (id: string, o: Parameters<typeof video>[0], transcript: Transcript, versionOf = latest) =>
  analyzeOthers(PACKS, app(id), { video: video({ tags: [], description: '', ...o }), transcript, versionOf });
const names = (list: ReturnType<typeof others>) => list.map((o) => o.pack.app.id).sort();

test('a React video that also uses Tailwind and React Router is checked on all three', () => {
  const talk = spoken('we build it in React', 'install tailwind', 'open tailwind.config.js', 'then react router', 'react router gives us the switch component');
  const list = others('react', { title: 'React project', published: '2021-05-01' }, talk);
  assert.deepEqual(names(list), ['react-router', 'tailwind']);
  assert.ok(list.every(hasFindings));
});

test('naming another application once in passing is not using it', () => {
  assert.deepEqual(names(others('react', { title: 'React hooks', published: '2021-05-01' }, spoken('you could also use Next.js for this'))), []);
  assert.deepEqual(names(others('react', { title: 'React hooks', description: 'My Next.js course: https://example.com', published: '2021-05-01' }, spoken('hooks'))), []);
  assert.deepEqual(names(others('react', { title: 'React and Tailwind CSS', published: '2021-05-01' }, spoken('hello'))), ['tailwind']);
});

test('applications that are not used together are not mixed', () => {
  assert.deepEqual(names(others('python', { title: 'Python for Excel users', published: '2021-05-01' }, spoken('excel excel excel'))), []);
  assert.deepEqual(names(others('excel', { title: 'Mail merge from Excel to Microsoft Word', published: '2021-05-01' }, spoken('open it'))), ['word']);
});

test('another application can raise the answer, but never to mostly outdated', () => {
  const list = others('react', { title: 'React 19 with Tailwind CSS v3', published: '2025-01-05' }, spoken('npx tailwindcss init', 'open tailwind.config.js', 'write @tailwind base', 'and bg-opacity-50'));
  assert.equal(list[0]!.analysis.verdict.kind, 'outdated');
  assert.equal(overall('works', list), 'some');
  assert.equal(overall('unknown', list), 'some');
  assert.equal(overall('outdated', list), 'outdated');
  assert.equal(overall('works', []), 'works');
});

test('the cache keeps the other applications and notices when one of their versions changes', async () => {
  const data: Record<string, unknown> = {};
  const store: Store = { get: async (k) => (k === null ? { ...data } : { [k]: data[k] }), set: async (i) => { Object.assign(data, structuredClone(i)); }, remove: async (k) => { for (const x of k) delete data[x]; } };
  const info = video({ title: 'React and Tailwind CSS v3', tags: [], published: '2023-01-01' });
  const talk = spoken('open tailwind.config.js');
  const packs = [app('react'), app('tailwind')];
  const base = analyze({ pack: app('react'), video: info, userVersion: '19', transcript: talk, comments: [] });
  const print = fingerprints(packs, latest, '');
  await writeCache(store, 'v', app('react'), print, base, 1, analyzeOthers(packs, app('react'), { video: info, transcript: talk, versionOf: latest }));
  const hit = await readCache(store, 'v', app('react'), print, packs);
  assert.deepEqual(hit!.others.map((o) => [o.pack.app.id, o.matches.map((m) => m.change.id)]), [['tailwind', ['js-config-4']]]);
  assert.notEqual(fingerprints(packs, (p) => (p.app.id === 'tailwind' ? '3' : latest(p)), ''), print);
});

test('package.json gives the versions of a project', () => {
  const read = (o: object) => readProject(JSON.stringify(o), PACKS)?.map((r) => [r.pack.app.id, r.problem ?? r.version]);
  assert.deepEqual(read({ dependencies: { react: '^18.2.0', 'react-router-dom': '~6.4.1', next: '13.5.6' }, devDependencies: { tailwindcss: '^3.4.0' } }), [['react', '18'], ['react-router', '6'], ['nextjs', '13'], ['tailwind', '3']]);
  assert.deepEqual(read({ dependencies: { react: '16.14.0' } }), [['react', '16.8']]);
  assert.deepEqual(read({ dependencies: { react: 'latest', next: '>=14.0.0' } }), [['react', ''], ['nextjs', '']]);
  assert.deepEqual(read({ dependencies: { react: '^17 || ^18' } }), [['react', '18']]);
  assert.deepEqual(read({ dependencies: { react: 'workspace:*', next: 'github:vercel/next.js' } }), [['react', 'unreadable'], ['nextjs', 'unreadable']]);
  assert.deepEqual(read({ dependencies: { react: '^99.0.0' } }), [['react', 'unknown']], 'a version that is not on the list is never guessed');
  assert.deepEqual(read({ dependencies: { vue: '^2.6.14', bootstrap: '~5.1.3' } }), [['vue', '2'], ['bootstrap', '5']]);
  assert.deepEqual(read({ dependencies: { vue: '^3.5.0', bootstrap: '^5.3.8' } }), [['vue', '3.5'], ['bootstrap', '5.3']]);
  assert.deepEqual(read({ dependencies: { svelte: '^5' } }), []);
  for (const text of ['', 'react 18', '[]', 'null', '{"name":"x"}', '"text"']) assert.equal(readProject(text, PACKS), null);
  assert.equal(readProject('\uFEFF{"dependencies":{"react":"18"}}', PACKS)![0]!.version, '18');
});

const NOW = Date.parse('2026-12-25');
test('the age of a search result is read in several languages', () => {
  assert.deepEqual(readAge('3 years ago', 'en', NOW), { from: '2022-12-25', to: '2023-12-25' });
  for (const [text, language] of [['3y ago', 'en'], ['3 jaar geleden', 'nl-NL'], ['vor 3 Jahren', 'de-DE'], ['il y a 3 ans', 'fr-FR'], ['Streamed 3 years ago', 'en-US']] as const) {
    assert.equal(readAge(text, language, NOW)?.to, '2023-12-25', `${text} (${language})`);
  }
  assert.equal(readAge('8 maanden geleden', 'nl-NL', NOW)?.to.slice(0, 7), '2026-04');
  for (const text of ['1.7M views', '693K', '', 'Live']) assert.equal(readAge(text, 'en', NOW), null, text);
});

test('search results show versions, and say when they are estimated', () => {
  const hint = (title: string, age: string | null, description = '', yours = latest) => searchHint(PACKS, video({ title, description, tags: [], published: '', category: '' }), age ? readAge(age, 'en', NOW) : null, yours);
  assert.equal(hint('React Tutorial for Beginners', '3 years ago')?.text, 'React ~18 → 19');
  assert.equal(hint('React Tutorial for Beginners', '2 years ago')?.text, 'React ~18–19 → 19', 'the release fell in that year');
  assert.match(hint('React Tutorial for Beginners', '3 years ago')!.explanation, /estimated/);
  assert.equal(hint('Next.js 13 Tutorial', '2 years ago')?.text, 'Next.js 13 → 16');
  assert.equal(hint('React Tutorial', '3 years ago', 'Master React 18 with TypeScript!')?.text, 'React 18 → 19');
  assert.equal(hint('Tailwind CSS v4 Tutorial', '1 year ago')?.text, 'Tailwind CSS 4');
  assert.equal(hint('React Tutorial for Beginners', '1 month ago')?.text, 'React ~19');
  assert.equal(hint('React Tutorial for Beginners', null), null, 'no age, no estimate');
  assert.equal(hint('Notion Tutorial for Beginners notion template', '3 years ago'), null, 'the date is already there');
  assert.equal(hint('How to react to criticism', '3 years ago'), null);
});

const german = ['heute bauen wir eine kleine Webseite', 'zuerst rufen wir useHistory auf', 'dann kommt der nächste Schritt'];
test('names from code are found in other languages, but silence proves nothing', () => {
  const run = (text: string[], id = 'react-router', title = 'React Router v5 Tutorial') => analyze({ pack: app(id), video: video({ title, tags: [], description: '' }), userVersion: latest(app(id)), transcript: { state: 'not-english', segments: lines(...text) }, comments: [] });
  const found = run(german);
  assert.deepEqual(found.matches.map((m) => m.change.id), ['use-history-6']);
  assert.equal(found.verdict.kind, 'some');
  assert.match(found.verdict.confidenceNotes.join(' '), /only names from code/);
  const silent = run(['heute bauen wir eine kleine Webseite']);
  assert.equal(silent.verdict.kind, 'unknown');
  assert.match(silent.verdict.reasons.join(' '), /another language/);
  // Menu names are translated in other languages, so Excel stays unchecked.
  assert.deepEqual(run(['clip art clip art'], 'excel', 'Excel 2010 Tutorial').matches, []);
});

test('an old change list lowers what "still works" is worth, not what was found', () => {
  const run = (text: string, now: string, title = 'React 18 tutorial') => analyze({ pack: app('react'), video: video({ title, tags: [], description: '' }), userVersion: '19', transcript: spoken(text), comments: [], now: Date.parse(now) }).verdict;
  assert.equal(run('write a component', '2027-01-10').confidence, 'medium');
  const old = run('write a component', '2027-09-01');
  assert.equal(old.confidence, 'low');
  assert.match(old.confidenceNotes.join(' '), /last checked in Dec 2026/);
  assert.equal(run('hello', '2027-09-01', 'React 19 tutorial').confidence, 'medium');
  assert.equal(run('npx create-react-app my-app', '2027-09-01').confidence, 'high');
});

test('every application has a date on which its list was checked, and examples are complete', () => {
  for (const { app: a, changes } of PACKS) {
    assert.match(a.checked, /^20\d\d-\d\d-\d\d$/, a.id);
    for (const { id, example } of changes) if (example) {
      assert.ok(example.after.trim(), id);
      if (example.url) assert.match(example.url, /^https:\/\/(react\.dev|reactrouter\.com|nextjs\.org|tailwindcss\.com|getbootstrap\.com|v3-migration\.vuejs\.org|pandas\.pydata\.org|docs\.djangoproject\.com)\//, id);
    }
  }
});
