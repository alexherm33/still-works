// Titles, tags and descriptions are shortened versions of real videos that were judged wrongly before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/core/analyze.ts';
import { detectApp, familyOf, mostNamed } from '../src/core/detect.ts';
import { hasSpeech } from '../src/core/text.ts';
import { PACKS, packById } from '../src/data.ts';
import { lines, video } from './helpers.ts';

const which = (o: Parameters<typeof video>[0]) => detectApp(PACKS, video({ tags: [], ...o }))?.app.id ?? null;
const family = (o: Parameters<typeof video>[0]) => familyOf(PACKS, video({ tags: [], ...o })).map((p) => p.app.id);

test('a link to another course in the description says nothing about this video', () => {
  const o = { title: 'SQL Full Course for Beginners (30 Hours) – From Zero to Hero', tags: ['sql course', 'SQL Server', 'MySQL', 'data analysis'], description: 'My other courses:\n- Python https://example.com/python\nLearn coding and data analysis' };
  assert.equal(which(o), null);
  assert.equal(which({ title: 'Cooking for beginners', description: 'I also teach Python programming and coding.' }), null);
});

test('a video about SQL in general is not called MySQL just because that is the first on the list', () => {
  assert.equal(which({ title: 'SQL Explained in 100 Seconds', tags: ['sql', 'mysql', 'postgres'], description: 'learn the basics of the database language' }), null);
  assert.deepEqual(family({ title: 'SQL Explained in 100 Seconds' }), ['mysql', 'postgresql', 'sql-server']);
});

test('one database that clearly stands out is used', () => {
  assert.equal(which({ title: 'SQL Course for Beginners', tags: ['mysql', 'sql', 'database'], description: 'Learn MySQL queries' }), 'mysql');
  assert.equal(which({ title: 'SQL joins in PostgreSQL explained' }), 'postgresql');
});

test('otherwise what is said in the video decides, and only when it is clear', () => {
  const three = PACKS.filter((p) => p.app.family);
  assert.equal(mostNamed(three, lines('open sql server management studio', 'in sql server you write top', 'mysql uses limit'))?.app.id, 'sql-server');
  assert.equal(mostNamed(three, lines('it works in mysql and in postgres', 'mysql and postgres both have it')), null);
  assert.equal(mostNamed(three, lines('i once used mysql')), null);
  assert.equal(mostNamed(three, []), null);
});

test('a title that names another application is not about SQL in general', () => {
  assert.deepEqual(family({ title: 'SQL and Python tutorial' }), []);
  assert.deepEqual(family({ title: 'NoSQL tutorial' }), []);
  assert.deepEqual(family({ title: 'SQL database documentary' }), []);
});

test('"in 100 Seconds" is a lesson, an opinion is not', () => {
  assert.equal(which({ title: 'PostgreSQL in 100 Seconds', category: 'Science & Technology' }), 'postgresql');
  assert.equal(which({ title: 'TypeScript in 100 Seconds', category: 'Science & Technology' }), 'typescript');
  assert.equal(which({ title: 'Python Decorators in 1 Minute!', tags: ['python'], category: '' , description: 'python code' }), 'python');
  assert.equal(which({ title: 'Tailwind CSS is the worst…', category: 'Science & Technology' }), null);
  assert.equal(which({ title: 'TypeScript Origins: The Documentary', category: 'Science & Technology' }), null);
});

test('Dutch titles are recognised', () => {
  assert.equal(which({ title: 'Hoe maak je een draaitabel in Excel?' }), 'excel');
  assert.equal(which({ title: 'Hoe maak je een automatische inhoudsopgave in Word?' }), 'word');
  assert.equal(which({ title: 'Word voor Beginners Deel 3 - Sjablonen gebruiken en maken' }), 'word');
  assert.equal(which({ title: 'Python cursus voor beginners: 1. inleiding' }), 'python');
  assert.equal(which({ title: 'Hoe maak je een taart?' }), null);
});

test('a video with only music is not called a foreign language', () => {
  assert.equal(hasSpeech(lines('[Music]', '♪ ♪', '[Applause]')), false);
  assert.equal(hasSpeech(lines('[Music]', 'click on insert and choose table')), true);
  const { verdict } = analyze({ pack: packById('excel')!, video: video({ title: 'How to use VLOOKUP in Excel', tags: [], published: '2019-11-25' }), userVersion: '365', transcript: { state: 'silent', segments: lines('[Music]') }, comments: [] });
  assert.equal(verdict.kind, 'unknown');
  assert.match(verdict.confidenceNotes.join(' '), /Nobody speaks/);
  assert.doesNotMatch(verdict.confidenceNotes.join(' '), /English/);
});
