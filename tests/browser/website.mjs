// Checks the built website: the films, the example and the change list, on a wide screen and on a phone.
// npm run build && node tests/browser/website.mjs   (SITE=https://... checks a published one)
import fs from 'node:fs';
import http from 'node:http';
import { chromium } from 'playwright-core';

setTimeout(() => { console.log('Stopped: took longer than 60 seconds.'); process.exit(2); }, 60_000).unref();
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `  (${detail})`}`); };

const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp', mp4: 'video/mp4' };
const server = http.createServer((request, response) => {
  const file = `dist/website${request.url.replace(/^\/still-works/, '').split('?')[0]}`.replace(/\/$/, '/index.html');
  if (file.includes('..') || !fs.existsSync(file)) { response.writeHead(404).end(); return; }
  const data = fs.readFileSync(file);
  const type = TYPES[file.split('.').pop()];
  const range = /bytes=(\d+)-(\d*)/.exec(request.headers.range ?? '');
  if (!range) { response.writeHead(200, { 'content-type': type, 'content-length': data.length, 'accept-ranges': 'bytes' }).end(data); return; }
  const [from, to] = [Number(range[1]), range[2] ? Number(range[2]) : data.length - 1];
  response.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${data.length}`, 'content-length': to - from + 1 }).end(data.subarray(from, to + 1));
});
await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
const site = process.env.SITE ?? `http://127.0.0.1:${server.address().port}/still-works/`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });

const visit = async (name, options, run) => {
  const page = await browser.newPage(options);
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  page.setDefaultTimeout(8000);
  try {
    await page.goto(site);
    await run(page);
    // Everything that loads later, too.
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 60)); } });
    await page.waitForTimeout(400);
    check(`${name}: every picture is there`, await page.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0)));
    check(`${name}: pictures have a description and the right shape`, await page.evaluate(() => [...document.querySelectorAll('main img')].every((i) => i.alt.length > 40 && Math.abs(i.naturalWidth / i.naturalHeight - i.width / i.height) < 0.02)));
    check(`${name}: nothing sticks out sideways`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    check(`${name}: no errors`, problems.length === 0, problems.join(', '));
  } catch (e) { check(name, false, e.message.split('\n')[0]); }
  await page.close();
};
const film = (page, id = 'lesson') => page.evaluate((i) => { const v = document.getElementById(i); return { paused: v.paused, at: v.currentTime, file: v.currentSrc.split('/').pop(), length: v.duration }; }, id);

await Promise.all([
  visit('wide', { viewport: { width: 1366, height: 768 } }, async (page) => {
    await page.waitForTimeout(1500);
    const turned = (id) => page.evaluate((i) => Math.abs(new DOMMatrix(getComputedStyle(document.getElementById(i).closest('.slab')).transform).m13), id);
    // Before anything is scrolled into view.
    const before = await turned('article');
    const playing = await film(page);
    check('the film plays by itself', !playing.paused && playing.at > 0.3 && playing.file === 'lesson-desk.mp4', JSON.stringify(playing));
    check('it says that the scene was made with AI', await page.getByText('Scene made with AI.').isVisible());
    check('the films further down wait', (await film(page, 'answers')).paused && (await film(page, 'article')).paused);
    await page.getByRole('button', { name: 'Pause the film: a video lesson' }).click();
    check('it can be paused', (await film(page)).paused);
    await page.mouse.wheel(0, 2600);
    await page.waitForTimeout(400);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(500);
    check('and stays paused after scrolling away and back', (await film(page)).paused);
    await page.getByRole('button', { name: 'Jump to that moment' }).click();
    await page.waitForTimeout(600);
    const jumped = await film(page);
    check('a chapter jumps to its moment and plays', !jumped.paused && jumped.at > 11 && jumped.at < 17, JSON.stringify(jumped));
    check('the timeline follows', await page.locator('.reel li button[aria-current]').innerText() === 'Jump to that moment');
    await page.locator('#answers').scrollIntoViewIfNeeded();
    await page.waitForTimeout(900);
    check('the next film starts when it comes into view', !(await film(page, 'answers')).paused);
    check('the example works', /Mostly outdated/.test(await page.locator('#view button.badge').innerText()));

    const standing = () => page.locator('.release-block').evaluateAll((all) => all.map((b) => (b.classList.contains('up') ? 'up' : 'down') + (b.classList.contains('frame') ? '*' : '')).join(' '));
    check('every release up to yours is a standing block', await standing() === 'up up* up* up up*', await standing());
    await page.locator('#version').focus();
    for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowLeft');
    check('and newer ones fall down', await standing() === 'up up* up* down down*', await standing());
    const numbers = await page.locator('.release-block b').evaluateAll((all) => all.every((b) => b.firstElementChild.getBoundingClientRect().width <= b.getBoundingClientRect().width));
    check('the numbers fit on the blocks', numbers);

    // The page is calm: a screen turns once when it comes into view, and after that nothing moves but one film.
    const place = async (id, y) => { await page.evaluate(([i, to]) => { const r = document.getElementById(i).getBoundingClientRect(); scrollTo({ top: scrollY + r.top + r.height / 2 - innerHeight * to, behavior: 'instant' }); }, [id, y]); };
    const playing2 = () => page.evaluate(() => [...document.querySelectorAll('video.clip')].filter((v) => !v.paused).map((v) => v.id).join());
    await place('article', 0.5);
    await page.waitForTimeout(1300);
    check('a screen turns to the reader once', before > 0.05 && await turned('article') < 0.001, `${before} then ${await turned('article')}`);
    await place('article', 0.95);
    await page.mouse.move(700, 384);
    await page.waitForTimeout(400);
    check('and then stands still', await turned('article') < 0.001);
    for (const y of [1.1, 0.7, 0.3]) { await place('article', y); await page.waitForTimeout(250); check(`one film at a time (${y})`, (await playing2()).split(',').length === 1, await playing2()); }
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(300);
    const first = await turned('lesson');
    await page.mouse.move(200, 700);
    await page.waitForTimeout(300);
    check('the first screen does not follow the mouse', first < 0.001 && await turned('lesson') < 0.001);
  }),
  visit('very wide', { viewport: { width: 3840, height: 2000 } }, async (page) => {
    const wide = await page.evaluate(() => {
      const box = (q) => document.querySelector(q).getBoundingClientRect();
      return {
        filled: (box('.reel').right - box('.show .stage').left) / innerWidth,
        text: parseFloat(getComputedStyle(document.body).fontSize),
        tallest: Math.max(...[...document.querySelectorAll('main img, main video')].map((e) => e.getBoundingClientRect().height)) / innerHeight,
        panel: box('#view').right - document.querySelector('#view > *').shadowRoot.querySelector('.panel').getBoundingClientRect().right,
      };
    });
    check('the page fills a very wide screen', wide.filled > 0.8, JSON.stringify(wide));
    check('and the text grows with it', wide.text > 28, JSON.stringify(wide));
    check('but no picture gets much taller than the window', wide.tallest <= 1.05, JSON.stringify(wide));
    check('the panel is as wide as its column', Math.abs(wide.panel) < 2, JSON.stringify(wide));
    const gaps = await page.evaluate(() => [...document.querySelectorAll('.shot:not(.alone)')].map((s) => Math.round(s.lastElementChild.getBoundingClientRect().top - s.querySelector('p').getBoundingClientRect().bottom)));
    check('every text stands right above its picture', gaps.every((g) => g >= 8 && g <= 90), gaps.join(' '));
    await page.locator('#answers').scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
    const both = () => page.evaluate(() => ['answers', 'article'].map((i) => (document.getElementById(i).paused ? '-' : i)).join(' '));
    const first = await both();
    await page.evaluate(() => { const v = document.getElementById('answers'); v.currentTime = v.duration - 0.2; });
    await page.waitForTimeout(1200);
    check('two films side by side take turns', first === 'answers -' && await both() === '- article', `${first} then ${await both()}`);
  }),
  visit('phone', { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }, async (page) => {
    await page.locator('#lesson').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    const playing = await film(page);
    check('phones get their own film', !playing.paused && playing.file === 'lesson-phone.mp4', JSON.stringify(playing));
    check('and no note about a scene they do not see', await page.getByText('Scene made with AI.').isHidden());
    await page.getByRole('button', { name: 'Copy the new code' }).tap();
    await page.waitForTimeout(1500);
    const [label, first] = await page.evaluate(() => [document.querySelector('#pop').getBoundingClientRect(), document.querySelector('.reel li').getBoundingClientRect()].map((r) => ({ top: r.top, bottom: r.bottom, right: r.right })));
    check('the label in front of the film covers no chapter', label.bottom <= first.top + 4 && label.right <= 360, JSON.stringify([label, first]));
    const top = await page.locator('#lesson').evaluate((v) => v.getBoundingClientRect().top);
    check('a chapter below the film brings the film into view', top >= -1 && !(await film(page)).paused, `${top}`);
  }),
  visit('less motion', { viewport: { width: 1000, height: 800 }, reducedMotion: 'reduce' }, async (page) => {
    await page.waitForTimeout(1200);
    const quiet = await film(page);
    check('nothing plays for people who prefer less motion', quiet.paused && quiet.at === 0);
    const still = () => page.evaluate(() => [...document.querySelectorAll('.slab')].map((e) => getComputedStyle(e).transform).join());
    const before = await still();
    await page.mouse.move(700, 300);
    await page.evaluate(() => scrollTo({ top: 1500, behavior: 'instant' }));
    await page.waitForTimeout(300);
    check('and no screen turns', before === await still());
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    check('they see the result as a picture', await page.locator('#lesson').evaluate((v) => /lesson-wide\.webp/.test(getComputedStyle(v).backgroundImage)));
    await page.getByRole('button', { name: 'Play the film: a video lesson' }).click();
    await page.waitForTimeout(600);
    check('and can still play it', !(await film(page)).paused);
  }),
]);
await browser.close();
server.close();
console.log(failed ? `${failed} website checks failed.` : 'All website checks passed.');
process.exit(failed ? 1 : 0);
