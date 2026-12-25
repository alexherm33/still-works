// Situations found on real websites. The texts are shortened or written for the test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readDate, visibleDates } from '../src/core/dates.ts';
import { aboutText, detectApp, familyOf, mostNamed } from '../src/core/detect.ts';
import { looksEnglish } from '../src/core/text.ts';
import { detectVersion } from '../src/core/versions.ts';
import { PACKS, packById } from '../src/data.ts';
import { analyze } from '../src/core/analyze.ts';
import type { TutorialInfo } from '../src/core/types.ts';
import { lines, spoken, video } from './helpers.ts';

const page = (o: Partial<TutorialInfo> = {}) => video({ medium: 'page', tags: [''], category: '', channel: '', title: '', ...o });
const which = (o: Partial<TutorialInfo>) => detectApp(PACKS, page(o))?.app.id ?? null;
const app = (id: string) => packById(id)!.app;
const NOW = Date.UTC(2026, 11, 25);

test('the address says what a short title leaves out', () => {
  assert.equal(which({ title: 'getServerSideProps', address: 'get server side props | functions | api reference | pages | docs | nextjs org' }), 'nextjs');
  assert.equal(which({ title: 'Installation - Tailwind CSS', address: 'installation | docs | v2 tailwindcss com' }), 'tailwind');
  assert.equal(which({ title: 'Working with the Keyboard', address: 'keyboard events in javascript | html5 | kirupa com' }), 'javascript');
  assert.equal(which({ title: 'Installation | Laravel PHP 12.x', address: 'installation | 12 x | docs | laravel com' }), null);
});

test('without a name in the title the text itself decides, when it is clear', () => {
  const about = (...text: string[]) => aboutText(PACKS, lines(...text))?.app.id ?? null;
  const react = 'React calls your component again. In React the props and hooks such as useState decide what you see.';
  assert.equal(about(react, react, react), 'react');
  assert.equal(about('React to the news and tell us what you think.', 'Readers react.', 'How did they react?'), null);
  assert.equal(about('We used React once.', 'The rest is about gardens and flowers.'), null);
  assert.equal(about('A python is a snake.', 'Pythons are reptiles.', 'The Python family has many a snake and reptile in captivity, in a terrarium.', 'Python. Python. Python.'), null);
  const both = 'MySQL and PostgreSQL both have tables and queries.';
  assert.equal(about(both, both, both, both, both, both), null);
});

test('a page about something without a list is not called HTML or CSS', () => {
  const html = 'An HTML page has a form. HTML and CSS make the layout of the website.';
  assert.equal(aboutText(PACKS, lines(html, html, html, html), 'PHP: Your first PHP-enabled page - Manual'), null);
  assert.equal(aboutText(PACKS, lines(html, html, html, html), 'How jQuery Works | jQuery Learning Center'), null);
  assert.equal(aboutText(PACKS, lines(html, html, html, html), 'Making a page')?.app.id, 'html');
  const python = 'Python makes a folder for every project. You install packages in it with pip, and Python code uses those.';
  assert.equal(aboutText(PACKS, lines(python, python, python), 'Virtualenv for Beginners (Windows & Linux)')?.app.id, 'python');
  assert.equal(aboutText(PACKS, lines(python, python, python, 'Docker and Docker and Docker and Docker and Docker.'), 'Your first image with Docker'), null);
  assert.equal(which({ title: 'Introduction to Flexbox | The Odin Project' }), 'css');
});

test('databases without a list also count when a page is about SQL in general', () => {
  const three = PACKS.filter((p) => p.app.family);
  assert.equal(mostNamed(three, lines('PostgreSQL does this. PostgreSQL also does that.', 'Oracle and SQLite do it in another way.')), null);
  assert.equal(mostNamed(three, lines('SQL Server has a button for it.', 'In SQL Server it is TOP, in MySQL and PostgreSQL it is LIMIT.')), null);
  assert.equal(mostNamed(three, lines('PostgreSQL does this.', 'PostgreSQL also does that.'))?.app.id, 'postgresql');
});

test('a name from a list in the title is enough when the text agrees', () => {
  const text = lines('In SQL Server this breaks the chain of backups.', 'Do not use it.');
  assert.equal(aboutText(PACKS, text, 'BACKUP LOG WITH NO_LOG - use and abuse')?.app.id, 'sql-server');
  assert.equal(aboutText(PACKS, text, 'Use and abuse'), null);
  const comedy = 'Monty Python wrote a new script. Python code names and software jokes by Monty Python.';
  assert.equal(aboutText(PACKS, lines(comedy, comedy, comedy, comedy)), null);
});

test('CSS and JavaScript are on every page, so they only count when nothing else does', () => {
  const css = 'With CSS you change the layout of a website. CSS has flexbox and grid.';
  assert.equal(aboutText(PACKS, lines(css, css, css))?.app.id, 'css');
  const mixed = 'The Python script writes a CSS file. Python code and pandas make the CSS.';
  assert.equal(aboutText(PACKS, lines(mixed, mixed, mixed, 'More CSS, CSS and CSS.'))?.app.id, 'python');
});

test('SQL in general stays a question on a page too', () => {
  assert.equal(which({ title: 'SQL Joins', address: 'sql join | sql | w3schools com' }), null);
  assert.equal(familyOf(PACKS, page({ title: 'SQL Joins' })).length, 3);
});

test('a remark about one feature is not the version of the article', () => {
  const find = (id: string, published: string, ...text: string[]) => detectVersion(app(id), page({ published }), lines(...text));
  assert.equal(find('nextjs', '2022-10-31', 'It is a newer alternative that was introduced in Next.js 9.3.').source, 'date');
  assert.equal(find('mysql', '2016-01-21', 'InnoDB became the default storage engine starting with MySQL version 5.5.').source, 'date');
  assert.equal(find('excel', '2014-07-17', 'If you have Excel 365, you can also use XLOOKUP.').source, 'date');
  assert.deepEqual(find('nextjs', '2022-10-31', 'In this article we are using Next.js 12.').versions, ['12']);
  // Without a date it is still better than nothing, but a condition never is.
  assert.deepEqual(find('react', '', 'Hooks are a new addition in React 16.8.').versions, ['16.8']);
  assert.deepEqual(find('excel', '', 'If you have Excel 365, you can also use XLOOKUP.').versions, []);
});

test('an old article that was brought up to date counts for the version it names', () => {
  const text = lines('The steps below target Tailwind CSS 4.', 'If you still maintain a Tailwind 1 project, keep the old config.');
  assert.deepEqual(detectVersion(app('tailwind'), page({ published: '2018-06-30', updated: '2026-01-05' }), text).versions, ['4']);
  assert.deepEqual(detectVersion(app('tailwind'), page({ published: '2018-06-30', description: 'How to set up Tailwind CSS 4.' }), text).versions, ['4']);
});

test('a later reaction below an old article does not make it new', () => {
  const old = page({ title: 'SQL Server: shrinking the log', published: '2006-12-30' });
  const text = ['BACKUP LOG shop WITH TRUNCATE_ONLY', 'Microsoft removed it in SQL Server 2008.', 'I use SQL Server 2012 and it fails.'];
  assert.deepEqual(detectVersion(app('sql-server'), old, lines(...text)).versions, ['2005']);
  assert.equal(analyze({ pack: packById('sql-server')!, video: old, userVersion: '2025', transcript: spoken(...text), comments: [] }).verdict.kind, 'some');
});

test('a time in a list of chapters is not a version', () => {
  assert.equal(detectVersion(app('nextjs'), page({ published: '2020-03-01' }), lines('The powers of Next.js 16:00 - When building the site')).source, 'date');
});

test('dates in a text', () => {
  assert.equal(readDate('March 9, 2019', NOW), '2019-03-09');
  assert.equal(readDate('Published on October 4th, 2016', NOW), '2016-10-04');
  assert.equal(readDate('Geplaatst op 3 mei 2021', NOW), '2021-05-03');
  assert.equal(readDate('/blog/2020/04/17/react-hooks', NOW), '2020-04-17');
  assert.equal(readDate('Vrijdag 25 december 2026 | Het laatste nieuws', NOW), '');
  assert.equal(readDate('Python 3.10.12, 2020 rows', NOW), '');
  assert.equal(readDate('2019-45-12', NOW), '');
  assert.deepEqual(visibleDates(['Posted May 2, 2018 by Ann', 'Last updated: 5 June 2023'], NOW), { published: '2018-05-02', updated: '2023-06-05' });
  assert.deepEqual(visibleDates([`${'A long paragraph about the year. '.repeat(8)} May 2, 2018`], NOW), { published: '', updated: '' });
});

test('a menu above an English article does not make it a foreign one', () => {
  const menu = Array.from({ length: 90 }, (_x, i) => `Topic ${i}`);
  const text = Array.from({ length: 6 }, () => 'This is how you make a list in the language that you are going to use.');
  assert.equal(looksEnglish(lines(...menu, ...text)), true);
  assert.equal(looksEnglish(lines(...menu, ...Array.from({ length: 6 }, () => 'Zo maak je een lijst in de taal die je gaat gebruiken voor je project.'))), false);
});

test('names that are only mentioned are not steps', () => {
  const found = (id: string, version: string, ...text: string[]) => analyze({ pack: packById(id)!, video: page({ title: `${app(id).name} ${version} tutorial` }), userVersion: app(id).latestStable, transcript: spoken(...text), comments: [] }).matches.map((m) => m.change.id);
  assert.deepEqual(found('python', '3.8', 'There are other libraries, such as Twisted, Tornado and asyncore.'), []);
  assert.deepEqual(found('python', '3.8', 'import asyncore'), ['asyncore-312']);
  assert.deepEqual(found('excel', '2013', 'You do not need to press Ctrl+Shift+Enter for this formula.'), []);
  assert.deepEqual(found('excel', '2013', 'Finish the formula with Ctrl+Shift+Enter.'), ['array-formulas-2021']);
  assert.deepEqual(found('python', '3.8', 'There is another package manager called easy_install.'), []);
  assert.deepEqual(found('python', '3.8', 'sudo easy_install pip'), ['setuptools-312']);
  assert.deepEqual(found('react-router', '6', 'We render only one fallback element while the page loads.'), []);
});

test('spellings from captions count in a video, not in a text', () => {
  const found = (medium: 'video' | 'page', text: string) => analyze({ pack: packById('html')!, video: video({ medium, title: 'HTML tables tutorial', tags: [] }), userVersion: 'now', transcript: spoken(text), comments: [] }).matches.map((m) => m.change.id);
  assert.deepEqual(found('page', 'Tweak the fonts, colours and cell spacing.'), []);
  assert.deepEqual(found('page', '<table cellspacing="2">'), ['table-attributes']);
  assert.deepEqual(found('video', 'then add cell spacing equals two'), ['table-attributes']);
});
