/** The page per application on the website, which people find with a search engine. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PACKS } from '../src/data.ts';
import { appPages, ROBOTS, SITE, sitemap, STORE } from '../website/app-pages.ts';
import { kindOf } from '../website/kinds.ts';

const pages = appPages(PACKS, '<footer>the footer</footer>');
const plain = (html: string) => html.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const pageOf = (id: string) => pages.find((p) => p.id === id)!;

test('every application has its own page, with every change and its source', () => {
  assert.equal(new Set(pages.map((p) => p.file)).size, PACKS.length);
  for (const { app, changes } of PACKS) {
    const { file, html } = pageOf(app.id);
    assert.match(file, /^[a-z0-9-]+\.html$/);
    const text = plain(html);
    for (const c of changes) {
      assert.ok(html.includes(`<li id="${c.id}">`), `${file} misses ${c.id}`);
      for (const part of [c.change, c.old, c.new, c.source]) assert.ok(text.includes(part), `${file} misses "${part}"`);
    }
    assert.equal(html.split('<h1>').length, 2, file);
    assert.ok(html.includes('<footer>the footer</footer>'), file);
  }
});

test('titles and descriptions are different, and short enough to be shown whole', () => {
  assert.equal(new Set(pages.map((p) => p.title)).size, pages.length);
  assert.equal(new Set(pages.map((p) => p.description)).size, pages.length);
  for (const p of pages) {
    assert.ok(`${p.title} | Still Works?`.length <= 65, p.title);
    assert.ok(p.description.length <= 160, p.description);
    assert.ok(p.html.includes(`<link rel="canonical" href="${SITE}${p.file}">`), p.file);
  }
});

test('every page leads to the extension in the Chrome Web Store', () => {
  const home = fs.readFileSync('website/index.html', 'utf8');
  assert.equal(home.split(`<a class="button" href="${STORE}">Add to Chrome</a>`).length, 3);
  for (const text of [home, ...pages.map((p) => p.html)]) {
    assert.ok(text.includes(`href="${STORE}">Add to Chrome</a>`));
    // The only other page there is the one of the maker.
    for (const [url] of text.matchAll(/https:\/\/chromewebstore[^"]*/g)) assert.ok([STORE, 'https://chromewebstore.google.com/search/tenvane'].includes(url), url);
    assert.doesNotMatch(text, /not in the Chrome Web Store|Load unpacked/);
  }
});

test('names from code are shown as text, not used as HTML', () => {
  const { html } = pageOf('html');
  assert.ok(html.includes('&lt;marquee&gt;'));
  assert.ok(!/<(marquee|center|font)\b/.test(html));
});

test('something new is not called removed', () => {
  const excel = PACKS.find((p) => p.app.id === 'excel')!;
  const xlookup = excel.changes.find((c) => c.new === 'XLOOKUP')!;
  assert.equal(kindOf(xlookup), 'new');
  const at = pageOf('excel').html.split(`<li id="${xlookup.id}">`)[1]!.split('</li>')[0]!;
  assert.match(at, /New in this version/);
  assert.doesNotMatch(at, /<del>/);
  // A change that concerns every older tutorial has no words to look for either, but it is a real change.
  for (const { changes } of PACKS) for (const c of changes) if (c.baseline) assert.notEqual(kindOf(c), 'new');
});

test('the home page and the sitemap lead to every page', () => {
  const home = fs.readFileSync('website/index.html', 'utf8');
  const map = sitemap(pages);
  for (const { id, file } of pages) {
    assert.ok(home.includes(`href="${file}" data-app="${id}"`), `website/index.html has no link to ${file}`);
    assert.ok(map.includes(`<loc>${SITE}${file}</loc>`), file);
  }
  assert.ok(map.includes(`<loc>${SITE}</loc>`));
  assert.ok(ROBOTS.includes(`Sitemap: ${SITE}sitemap.xml`));
});
