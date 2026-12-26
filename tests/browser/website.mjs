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
  visit('your own text', { viewport: { width: 1366, height: 768 }, reducedMotion: 'reduce' }, async (page) => {
    const badge = page.locator('#view button.badge');
    const panel = page.locator('#view section.panel');
    const paste = async (text) => { await page.locator('#own-text').fill(text); await page.waitForTimeout(450); };
    const standing = () => page.locator('.release-block').evaluateAll((all) => all.map((b) => b.dataset.version + (b.classList.contains('up') ? '' : ' down') + (b.classList.contains('made-in') ? ' made' : '') + (b.classList.contains('frame') ? '*' : '')).join(', '));
    await page.waitForLoadState('networkidle');
    await page.getByText('Your own text', { exact: true }).click();
    check('the box starts empty, without an answer', await page.locator('#own-text').isVisible() && !(await page.locator('#result').isVisible()) && !(await page.locator('#scrub').isVisible()));
    // The pictures further down load when they come near, also when an answer makes the page shorter. Those are not what this looks for.
    await page.evaluate(() => Promise.all([...document.images].map((i) => { i.loading = 'eager'; return i.decode().catch(() => {}); })));
    await page.waitForLoadState('networkidle');
    const sent = [];
    page.on('request', (r) => sent.push(r.url()));

    await paste('Hello, how are you today?');
    check('a text about nothing known says so', /not clear which application/.test(await panel.innerText()) && await page.locator('#video-title').innerText() === '');
    await paste('https://example.com/react-tutorial');
    check('a link gets an explanation', /only a link/.test(await panel.innerText()));

    await paste('Build a menu with React Router v5\nPut your pages in a <Switch>.\nCall useHistory to go back.\nSend visitors on with <Redirect to="/home" />.\n<img src=x onerror="document.title=1">');
    check('a pasted article gets an answer', /Mostly outdated\s*React Router 5 → 8/.test(await badge.innerText()), await badge.innerText());
    check('the application is recognized', await page.locator('#own-app').evaluate((s) => s.selectedOptions[0].textContent) === 'Recognized: React Router');
    check('what changed is underlined in the text', (await page.locator('#lines mark').allInnerTexts()).join() === '<Switch,useHistory,<Redirect', (await page.locator('#lines mark').allInnerTexts()).join());
    check('pasted HTML stays text', await page.locator('#lines img').count() === 0 && await page.title() !== '1');
    check('the blocks start before the version of the text', await standing() === '3, 4, 5 made, 6*, 7, 8', await standing());
    await panel.locator('li', { hasText: 'useHistory was replaced' }).locator('button.spot').click();
    check('a finding leads to its line', /useHistory/.test(await page.locator('#lines .now').innerText()));
    await page.locator('#version').focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
    check('someone can use an older version than the text', /newer than your 4/.test(await panel.innerText()), await panel.innerText());
    await page.locator('#own-text').press('End');
    await page.locator('#own-text').pressSequentially(' ok');
    await page.waitForTimeout(450);
    check('and keeps it while typing', await page.locator('#version-out').innerText() === 'React Router 4');

    await paste("ReactDOM.render(<App />, document.getElementById('root'));");
    check('code without a version is honest about that', /React \? → 19/.test(await badge.innerText()) && !(await page.locator('#scrub').isVisible()), await badge.innerText());
    await page.locator('#own-year').selectOption('2019');
    check('the year helps', /React ~16\.8 → 19/.test(await badge.innerText()) && await page.locator('#scrub').isVisible(), await badge.innerText());
    await page.locator('#own-app').selectOption('javascript');
    check('another application can be chosen', /JavaScript/.test(await badge.innerText()) && !(await page.locator('#scrub').isVisible()), await badge.innerText());

    await page.locator('#own-app').selectOption('');
    await page.locator('#own-year').selectOption('');
    await paste('<!doctype html>\n<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@4.6.2/dist/css/bootstrap.min.css">\n<ul class="navbar-nav ml-auto">\n<button class="btn btn-block" data-toggle="modal">Order</button>\n<div class="jumbotron">Welcome</div>');
    check('a whole page with Bootstrap, and the version in its link', /Mostly outdated\s*Bootstrap 4 → 5\.3/.test(await badge.innerText()), await badge.innerText());
    await paste("import Vue from 'vue'\nVue.use(VueRouter)\nnew Vue({ render: h => h(App) }).$mount('#app')");
    check('Vue 2 is known by its code', /Mostly outdated\s*Vue ~2 → 3\.5/.test(await badge.innerText()) && /is Vue 2 code/.test(await panel.innerText()), await panel.innerText());
    await paste("import pandas as pd\ndf = pd.read_csv('train.csv', error_bad_lines=False)\ndf = df.append(extra, ignore_index=True)\nfor name, column in df.iteritems():\n    print(name)");
    check('old pandas code is known by its own names', /Mostly outdated\s*pandas ~1\.5 → 3\.1/.test(await badge.innerText()), await badge.innerText());
    await paste("pip install django==3.2\nfrom django.conf.urls import url\nurlpatterns = [url(r'^about/$', views.about)]\nif request.is_ajax(): return JsonResponse(data)");
    check('Django, with the version from the command', /Some steps probably changed\s*Django 3\.2 → 6\.1/.test(await badge.innerText()), await badge.innerText());
    await paste('Email tips for Outlook 2016\nOpen Outlook, click File > Options and turn on the Developer tab. Paste the macro in ThisOutlookSession.\nThen add voting buttons to your email.');
    check('Outlook starts at the version most people have, not at New Outlook', /Outlook 2016 → 365/.test(await badge.innerText()) && (await page.locator('#version-out').innerText()) === 'Outlook 365', await badge.innerText());
    await page.locator('#version').focus();
    await page.keyboard.press('End');
    check('New Outlook is the last block, and lacks macros and voting', /Outlook 2016 → New Outlook/.test(await badge.innerText()) && (await page.locator('#version-out').innerText()) === 'New Outlook' && !/Still works/.test(await badge.innerText()), await badge.innerText());
    await paste('Getting started with Microsoft Teams\nOpen Microsoft Teams and click the Wiki tab.');
    check('Microsoft Teams is recognized and has no versions to choose', /Microsoft Teams/.test(await badge.innerText()) && !(await page.locator('#scrub').isVisible()), await badge.innerText());
    await paste("import Vue from 'vue'\nVue.use(VueRouter)\nnew Vue({ render: h => h(App) }).$mount('#app')");

    check('nothing is sent or saved', !sent.length && await page.evaluate(() => localStorage.length + sessionStorage.length === 0 && !document.cookie), sent.join(' '));
    await page.getByText('Python answer', { exact: true }).click();
    check('the examples still work after it', /Python 3\.7 → 3\.15/.test(await badge.innerText()) && !(await page.locator('#own').isVisible()), await badge.innerText());
    await page.getByText('Your own text', { exact: true }).click();
    check('and the text is still there', /^import Vue/.test(await page.locator('#own-text').inputValue()) && /Vue ~2/.test(await badge.innerText()));
  }),
  ...[['very wide', 3840, 1930], ['laptop', 1366, 768], ['phone', 360, 740]].map(([name, width, height]) => visit(`your own text, ${name}`, { viewport: { width, height }, reducedMotion: 'reduce' }, async (page) => {
    await page.getByText('Your own text', { exact: true }).click();
    await page.locator('#own-text').fill('TypeScript 3.0 for beginners\n' + 'We open the file and put "target": "es3" in it.\n'.repeat(80));
    await page.waitForTimeout(600);
    const at = await page.evaluate(() => Object.fromEntries(['#own-text', '.watch', '.own-facts', '.captions', '#lines'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [q, { left: Math.round(r.left), right: Math.round(r.right), height: r.height }]; })));
    const same = (a, b) => Math.abs(at[a].left - at[b].left) <= 1 && Math.abs(at[a].right - at[b].right) <= 1;
    check(`the box is as wide as the answer (${name})`, same('#own-text', '.watch') && same('.own-facts', '.captions'), JSON.stringify(at));
    check(`a long text does not make the page endless (${name})`, at['#lines'].height < 1400, JSON.stringify(at));
    check(`nothing sticks out at the side (${name})`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  })),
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
