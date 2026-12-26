// The box on the website where someone pastes a text. The texts were written for these tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/core/analyze.ts';
import { PACKS, packById } from '../src/data.ts';
import { EXAMPLES } from '../website/examples.ts';
import { isLink, readPasted, recognize, transcriptOf } from '../website/paste.ts';

const NOW = Date.UTC(2026, 11, 26);
const about = (raw: string) => recognize(PACKS, readPasted(raw)).pack?.app.id ?? null;
/** The whole way, as the website does it. */
const check = (raw: string, { app = about(raw), year = '', version = '' } = {}) => {
  const pack = packById(app!)!;
  const { info, segments } = readPasted(raw, year, NOW);
  return analyze({ pack, video: info, transcript: transcriptOf(pack, segments), userVersion: version || pack.app.latestStable, comments: [], now: NOW });
};

const ARTICLE = `Build a menu with React Router v5
Most websites need more than one page.
Install it with npm install react-router-dom.
Put your pages in a <Switch> and use useHistory to go back.
Send visitors on with <Redirect to="/home" />.`;

test('an article with a title gives the application, the version and the answer', () => {
  assert.equal(about(ARTICLE), 'react-router');
  const { verdict, finding, matches } = check(ARTICLE);
  assert.equal(finding.source, 'title');
  assert.equal(verdict.from, '5');
  assert.equal(verdict.kind, 'outdated');
  // A finding points to the line it is in.
  assert.ok(matches.some((m) => m.hits.some((x) => x.start === 3 && /useHistory/.test(x.phrase))));
});

test('the examples on the website are recognized when someone pastes them', () => {
  for (const { app, title, from, lines } of EXAMPLES) {
    const raw = [title, ...lines.map((l) => l.text)].join('\n');
    assert.equal(about(raw), app, title);
    if (/\d/.test(title)) assert.equal(check(raw).verdict.from, from, title);
  }
});

test('a few lines of code are enough, when they can only be about one application', () => {
  assert.equal(about("import { useHistory } from 'react-router-dom';\nconst history = useHistory();\nhistory.push('/home');"), 'react-router');
  assert.equal(about("import React from 'react';\nimport { Link } from 'react-router-dom';"), 'react-router');
  assert.equal(about("ReactDOM.render(<App />, document.getElementById('root'));"), 'react');
  assert.equal(about('export async function getServerSideProps() { return { props: {} }; }'), 'nextjs');
  assert.equal(about('@tailwind base;\n@tailwind components;'), 'tailwind');
  assert.equal(about('from distutils.core import setup'), 'python');
  assert.equal(about('GRANT ALL ON shop.* TO shop@localhost IDENTIFIED BY "secret";'), 'mysql');
  assert.equal(about('How do I join two cells in Excel 2013?'), 'excel');
  assert.equal(about('<center><font color="red">Hello</font></center>'), 'html');
});

test('and otherwise it does not guess', () => {
  for (const text of ['', 'Hello, how are you today?', 'const total = price * amount;', 'SELECT name FROM customers;', 'Preheat the oven to 180 degrees and mix the flour with the eggs.',
    'Use $("#menu").hide() from jQuery to close the menu.', 'You react to the word when you hear it.']) assert.equal(about(text), null, text);
});

test('SQL without a database asks which one it is', () => {
  const { pack, family } = recognize(PACKS, readPasted('SQL tutorial for beginners\nWe make a table with customers.\nThen we join it with the orders.'));
  assert.equal(pack, null);
  assert.deepEqual(family.map((p) => p.app.id), ['mysql', 'postgresql', 'sql-server']);
});

test('the times in a copied transcript are not part of the text', () => {
  const { info, segments } = readPasted("0:00\nwe're building a blog in Next.js 12\n1:06\neach post gets a file\n2:31\nwe load the text with\n2:35\ngetServerSideProps");
  assert.deepEqual(segments.map((s) => s.text), ["we're building a blog in Next.js 12", 'each post gets a file', 'we load the text with', 'getServerSideProps']);
  assert.equal(info.title, '');
  assert.equal(readPasted('[0:00] one\n[0:05] two\n(1:02:03) three').segments.map((s) => s.text).join(' '), 'one two three');
  assert.equal(readPasted('The shop opens\n9:30 on Monday').segments[1]!.text, '9:30 on Monday');
});

test('only a real title counts as one', () => {
  assert.equal(readPasted(ARTICLE).info.title, 'Build a menu with React Router v5');
  assert.equal(readPasted('This is a sentence.\nThis too.').info.title, '');
  assert.equal(readPasted("import React from 'react'\nfunction App() {}").info.title, '');
  assert.equal(readPasted('One line').info.title, '');
});

test('a long paragraph is cut into sentences', () => {
  const { segments } = readPasted(`${'We open the file and look at it again. '.repeat(20)}`);
  assert.equal(segments.length, 20);
});

test('the year takes the place of a version that is not named', () => {
  const text = 'ReactDOM.render(<App />, root);';
  assert.equal(check(text).verdict.from, '');
  assert.equal(check(text, { year: '2019' }).verdict.from, '16.8');
  assert.match(check(text).verdict.reasons[0]!, /^No React version or year was found\.$/);
  // This year is not over yet, so the middle of it can still have to come.
  assert.equal(readPasted('x', '2026', Date.UTC(2026, 1, 1)).info.published.slice(0, 10), '2026-02-01');
  assert.equal(readPasted('x', '2026', NOW).info.published.slice(0, 10), '2026-07-01');
  assert.equal(check('Click the gear icon in VS Code.', { app: 'vscode', year: '2021' }).verdict.from, '2021-07');
});

test('someone can use an older version than the text was made for', () => {
  const { verdict } = check('Start with React 19\nWe call createRoot and then the use hook.', { app: 'react', version: '17' });
  assert.equal(verdict.direction, 'newer');
});

test('code can be checked in any language, other texts only in English', () => {
  const state = (app: string, raw: string) => transcriptOf(packById(app)!, readPasted(raw).segments).state;
  assert.equal(state('excel', 'Klik met de rechtermuisknop op de cel, kies daarna een opmerking en typ wat je baas moet weten.'), 'not-english');
  assert.equal(state('excel', '=CONCATENATE(A1,B1)'), 'ok');
  assert.equal(state('react', "Zet deze regel onderaan het bestand en sla het daarna op, dan zie je meteen je pagina.\nReactDOM.render(<App />, root);"), 'ok');
});

test('a link is not a text', () => {
  for (const link of ['https://example.com/post?id=1', ' www.example.com ']) assert.ok(isLink(link));
  for (const text of ['See https://example.com', '', 'react.dev is the website']) assert.ok(!isLink(text));
});
