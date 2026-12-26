// The link to a newer tutorial: which words it searches for, and when it is there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/core/analyze.ts';
import { detectApp } from '../src/core/detect.ts';
import { newerTutorial } from '../src/core/newer.ts';
import { analyzeOthers } from '../src/core/report.ts';
import type { TutorialInfo } from '../src/core/types.ts';
import { PACKS, packById } from '../src/data.ts';
import { spoken, video } from './helpers.ts';

const NOW = Date.parse('2026-12-26');
/** Judges a tutorial like the extension does and returns the link below the answer. */
function link(o: Partial<TutorialInfo>, said: string[], yours: Record<string, string> = {}, now = NOW) {
  const info = video({ tags: [], ...o });
  const pack = detectApp(PACKS, info)!;
  const versionOf = (p: typeof pack) => yours[p.app.id] ?? p.app.latestStable;
  const transcript = spoken(...said);
  const analysis = analyze({ pack, video: info, userVersion: versionOf(pack), transcript, comments: [], now });
  const others = analyzeOthers(PACKS, pack, { video: info, transcript, versionOf });
  return { kind: analysis.verdict.kind, newer: newerTutorial(pack, analysis, others, info, PACKS, now) };
}
const OLD_ROUTER = ['put your pages in a <Switch>', 'then call useHistory to go back', 'and <Redirect to="/home"> sends people on'];
const query = (title: string, said = OLD_ROUTER, o: Partial<TutorialInfo> = {}, yours = {}) => link({ title, ...o }, said, yours).newer?.query;

test('an outdated tutorial gets a link to newer ones about the same subject', () => {
  const { kind, newer } = link({ title: 'Build a menu with React Router v5' }, OLD_ROUTER);
  assert.equal(kind, 'outdated');
  assert.equal(newer?.label, 'Find React Router 8 tutorials');
  assert.equal(newer?.query, 'React Router 8 build a menu 2026');
  assert.equal(newer?.url, 'https://www.youtube.com/results?search_query=React%20Router%208%20build%20a%20menu%202026');
});

test('a tutorial that still works needs no other one, and without a version there is no reason to leave', () => {
  assert.equal(link({ title: 'React Router v8 tutorial' }, ['<Routes>']).newer, null);
  assert.equal(link({ title: 'React Router tutorial' }, ['hello and welcome to this video about pages']).newer, null);
});

test('without a transcript, a named older version is enough for the link, but an estimated one is not', () => {
  const pack = packById('react-router')!;
  const read = (title: string) => {
    const info = video({ title, tags: [], published: '2020-05-01' });
    const analysis = analyze({ pack, video: info, userVersion: '8', transcript: { state: 'none', segments: [] }, comments: [] });
    return [analysis.verdict.kind, newerTutorial(pack, analysis, [], info, PACKS, NOW)?.query];
  };
  assert.deepEqual(read('React Router v5 | Nested routes'), ['unknown', 'React Router 8 nested routes 2026']);
  assert.deepEqual(read('React Router | Nested routes'), ['unknown', undefined]);
});

test('words about teaching are left out, the subject stays', () => {
  assert.equal(query('React Router v5 Tutorial for Beginners [2020] | Full Course in 2 hours'), 'React Router 8 tutorial 2026');
  assert.equal(query('React Router 5 Tutorial #7 - Nested Routes'), 'React Router 8 nested routes 2026');
  assert.equal(query('HOW TO BUILD A MENU WITH REACT ROUTER V5'), 'React Router 8 build a menu 2026');
  assert.equal(query('Build a CRUD App with React Router 5 & Django 3 tutorial'), 'React Router 8 build a CRUD app with Django 2026');
});

test('the old name in a title makes place for the new one', () => {
  assert.equal(query('useHistory hook in React JS'), 'React Router 8 useNavigate hook in React JS 2026');
});

test('someone with an older version is not sent to the newest one', () => {
  const { newer } = link({ title: 'React Router v5: build a menu' }, OLD_ROUTER, { 'react-router': '6' });
  assert.deepEqual([newer?.label, newer?.query], ['Find React Router 6 tutorials', 'React Router 6 build a menu']);
});

test('for an application without versions the year takes their place', () => {
  const pack = packById('google-docs')!;
  const info = video({ title: 'Google Docs: how to make a table of contents', tags: [], published: '2016-01-01' });
  const analysis = analyze({ pack, video: info, userVersion: pack.app.latestStable, transcript: spoken('hello'), comments: [] });
  analysis.verdict.kind = 'outdated';
  const at = (now: string) => newerTutorial(pack, analysis, [], info, PACKS, Date.parse(now));
  assert.equal(at('2026-12-26')?.label, 'Find newer Google Docs tutorials');
  assert.equal(at('2026-12-26')?.query, 'Google Docs make a table of contents 2026');
  assert.equal(at('2027-01-10')?.query, 'Google Docs make a table of contents 2026', 'nobody has made much in the new year yet');
  assert.equal(at('2027-04-01')?.query, 'Google Docs make a table of contents 2027');
});

test('when only another application in the tutorial is outdated, the link is about that one', () => {
  const { kind, newer } = link({ title: 'Build a shop with React 19 and Tailwind CSS 3' }, ['npx tailwindcss init', 'add @tailwind base to the file', 'change tailwind.config.js', 'tailwind makes it pretty']);
  assert.equal(kind, 'works');
  assert.equal(newer?.label, 'Find Tailwind CSS 4 tutorials');
  assert.equal(newer?.query, 'Tailwind CSS 4 build a shop with React 2026');
});

test('what someone pasted, or the title of a post, is not put in the search', () => {
  for (const medium of ['text', 'post'] as const) assert.equal(query('Our secret plan with React Router v5', OLD_ROUTER, { medium }), 'React Router 8 tutorial 2026', medium);
});

test('the name of a website or channel is not the subject', () => {
  assert.equal(query('React Router v5 Tutorial - GeeksforGeeks', OLD_ROUTER, { medium: 'page', address: 'react router | www.geeksforgeeks org' }), 'React Router 8 tutorial 2026');
  assert.equal(query('Coding Channel | Nested routes with React Router v5', OLD_ROUTER, { channel: 'Coding Channel' }), 'React Router 8 nested routes 2026');
});
