// Checks the built website: the films, the example and the change list, on a wide screen and on a phone.
// npm run build && node tests/browser/website.mjs   (SITE=https://... checks a published one, ONLY=phone only the visits with that in their name)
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
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  // These visits must not be counted: the address that the counter sends to does not exist here.
  args: ['--host-resolver-rules=MAP cloudflareinsights.com ~NOTFOUND'] });

// A few visits at a time: with all of them at once the films stutter, and that is what some checks look at.
let busy = 0;
const queue = [];
const visit = async (name, options, run) => {
  if (!new RegExp(process.env.ONLY ?? '').test(name)) return;
  if (busy >= 6) await new Promise((r) => { queue.push(r); });
  busy++;
  const began = Date.now();
  try { await look(name, options, run); } finally { busy--; queue.shift()?.(); }
  if (process.env.TIMES) console.log(`time ${name} ${((Date.now() - began) / 1000).toFixed(1)}`);
};
const look = async (name, options, run) => {
  const page = await browser.newPage(options);
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  page.setDefaultTimeout(8000);
  // Only the visit about privacy loads the real counter, to see what it wants to send.
  if (name !== 'privacy') await page.route('https://static.cloudflareinsights.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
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
    // A white page in a film would outshine the answer.
    const bright = await page.evaluate(async () => {
      const files = [...[...document.querySelectorAll('main img')].map((i) => i.src), ...['lesson-wide', 'answers-phone', 'article-phone'].map((film) => new URL(`media/${film}.webp`, location.href).href)];
      return Promise.all(files.map(async (file) => {
        const image = new Image(); image.src = file; await image.decode();
        const small = new OffscreenCanvas(40, 40); const pen = small.getContext('2d'); pen.drawImage(image, 0, 0, 40, 40);
        const { data } = pen.getImageData(0, 0, 40, 40); let sum = 0;
        for (let i = 0; i < data.length; i += 4) sum += data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
        return [file.split('/').pop(), Math.round(sum / 1600)];
      }));
    });
    check('the films and pictures are as dark as the page', bright.length === 7 && bright.every(([, light]) => light < 90), JSON.stringify(bright));
    check('the example works', /Mostly outdated/.test(await page.locator('#view button.badge').innerText()));

    const standing = () => page.locator('.release-block').evaluateAll((all) => all.map((b) => (b.classList.contains('up') ? 'up' : 'down') + (b.classList.contains('frame') ? '*' : '')).join(' '));
    check('every release up to yours is a standing block', await standing() === 'up up* up* up up*', await standing());
    await page.locator('#version').focus();
    for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowLeft');
    check('and newer ones fall down', await standing() === 'up up* up* down down*', await standing());
    const numbers = await page.locator('.release-block b').evaluateAll((all) => all.every((b) => b.firstElementChild.getBoundingClientRect().width <= b.getBoundingClientRect().width));
    check('the numbers fit on the blocks', numbers);

    // The page is calm: nothing moves by itself but one film, and the square around it takes the colour of the answer in it.
    const place = async (id, y) => { await page.evaluate(([i, to]) => { const r = document.getElementById(i).getBoundingClientRect(); scrollTo({ top: scrollY + r.top + r.height / 2 - innerHeight * to, behavior: 'instant' }); }, [id, y]); };
    const playing2 = () => page.evaluate(() => [...document.querySelectorAll('video.clip')].filter((v) => !v.paused).map((v) => v.id).join());
    await place('article', 0.5);
    const colour = (id, at) => page.evaluate(async ([i, to]) => { const v = document.getElementById(i); v.pause(); await new Promise((r) => { v.addEventListener('seeked', () => setTimeout(r, 450), { once: true }); v.currentTime = to; }); return `${v.closest('.shot').dataset.answer} ${getComputedStyle(v.closest('.shot')).getPropertyValue('--field')}`; }, [id, at]);
    const seen = [await colour('article', 2), await colour('article', 6), await colour('answers', 6), await colour('answers', 11.5)].join(', ');
    check('the square around a film has the colour of the answer in it', seen === 'none rgb(169, 172, 167), outdated rgb(255, 91, 62), some rgb(255, 194, 51), works rgb(53, 214, 143)', seen);
    for (const y of [1.1, 0.7, 0.3]) { await place('article', y); await page.waitForTimeout(250); check(`one film at a time (${y})`, (await playing2()).split(',').length === 1, await playing2()); }

    // The words stay beside the panel, which is much longer.
    await page.evaluate(() => { const r = document.querySelector('.watch').getBoundingClientRect(); scrollTo({ top: scrollY + r.bottom - innerHeight, behavior: 'instant' }); });
    await page.waitForTimeout(200);
    const words = await page.locator('.captions').evaluate((e) => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
    check('the words stay beside a long answer', words.top >= 0 && words.bottom <= 768, JSON.stringify(words));

    const names = await page.evaluate(() => { const a = [...document.querySelectorAll('[data-app]')].map((n) => `${n.dataset.app} ${n.querySelector('small').textContent}`).sort(); const b = [...document.querySelectorAll('#ledger-app option')].map((o) => `${o.value} ${/\((\d+)\)/.exec(o.textContent)[1]}`).sort(); return { same: a.join() === b.join(), count: a.length, missing: b.filter((x) => !a.includes(x)).join() }; });
    check('every app is on the page, with the length of its list', names.same && names.count >= 30, JSON.stringify(names));
    await page.locator('#ledger-app').selectOption('django');
    const list = await page.evaluate(() => ({ first: document.querySelector('#ledger section').getAttribute('aria-label'), kinds: [...document.querySelectorAll('#ledger-key li')].reduce((n, li) => n + Number(/\((\d+)\)/.exec(li.textContent)[1]), 0) }));
    const many = Number(await page.locator('[data-app=django] small').innerText());
    check('the list shows the changes of the chosen app', /^Django /.test(list.first) && list.kinds === many, JSON.stringify(list));
    await page.locator('[data-app=django]').click();
    await page.waitForURL(/django\.html$/);
    check('a name leads to the page with its whole list', await page.locator('.release li').count() === many && /^Django /.test(await page.locator('h1').innerText()));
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
    const search = page.locator('.next');
    check('a link to newer tutorials, without words from the pasted text', /React Router 8 tutorial 20\d\d”$/.test(await search.innerText()) && !/menu/i.test(await search.locator('a').getAttribute('href')), await search.innerText());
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
  // Once, when the blocks come into view, time passes from the version of the tutorial to yours. Whoever drags takes over.
  ...[false, true].map((drag) => visit(drag ? 'time passes, and someone drags' : 'time passes', { viewport: { width: 1366, height: 768 } }, async (page) => {
    await page.evaluate(() => {
      window.seen = []; window.panel = 0;
      const note = () => { const now = `${document.querySelector('#version-out').textContent} ${document.querySelector('#demo').dataset.answer} ${document.querySelectorAll('.release-block.up').length}`; if (window.seen.at(-1) !== now) window.seen.push(now); };
      note();
      new MutationObserver(note).observe(document.querySelector('#demo'), { subtree: true, childList: true, attributes: true });
      new MutationObserver(() => { window.panel++; }).observe(document.querySelector('#view > *').shadowRoot, { subtree: true, childList: true });
      document.querySelector('#timeline').scrollIntoView({ block: 'center', behavior: 'instant' });
    });
    await page.waitForTimeout(drag ? 700 : 3000);
    if (drag) {
      await page.locator('#version').focus();
      await page.keyboard.press('Home');
      await page.waitForTimeout(1500);
      check('someone who drags is not overruled', await page.evaluate(() => window.seen.at(-1)) === 'Next.js 12 works 1', JSON.stringify(await page.evaluate(() => window.seen)));
      return;
    }
    const { seen, panel } = await page.evaluate(() => ({ seen: window.seen, panel: window.panel }));
    const settled = seen.filter((s, i) => Number(s.split(' ').at(-1)) === Number(/\d+/.exec(s)[0]) - 11 && s !== seen[i - 1]);
    check('the answer changes on the way from 12 to 16', ['12 works 1', '13 some 2', '16 outdated 5'].every((s) => settled.includes(`Next.js ${s}`)) && seen.at(-1) === 'Next.js 16 outdated 5', JSON.stringify(seen));
    check('and the panel below stays as it is', panel === 0, String(panel));
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(200);
    await page.evaluate(() => document.querySelector('#timeline').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForTimeout(900);
    check('it happens only once', await page.evaluate((n) => window.seen.length === n, seen.length));
  })),
  // The answer in large letters: on one line, or two on a phone, and as high for every answer, so nothing moves while someone drags.
  ...[['very wide', 3840, 1930], ['laptop', 1366, 768], ['narrow window', 760, 800], ['phone', 360, 740]].map(([name, width, height]) => visit(`the answer, ${name}`, { viewport: { width, height }, reducedMotion: 'reduce' }, async (page) => {
    await page.evaluate(() => document.fonts.ready);
    const look = () => page.evaluate(() => {
      const [demo, answer, field] = ['#demo', '#answer', '.field'].map((q) => document.querySelector(q));
      const range = document.createRange(); range.selectNodeContents(answer);
      const light = (c) => { const [r, g, b] = c.match(/[\d.]+/g).map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const colour = getComputedStyle(field).getPropertyValue('--field');
      const [a, b] = [light(colour), 0];
      // The lights: how much of the wall is lit, how far to the right, and in which colour.
      const wall = document.querySelector('#board canvas');
      const { data } = wall.getContext('2d').getImageData(0, 0, wall.width, wall.height);
      const [r, g, b0] = colour.match(/\d+/g).map(Number);
      let [lit, right] = [0, 0];
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 250 && Math.abs(r - data[i]) < 3 && Math.abs(g - data[i + 1]) < 3 && Math.abs(b0 - data[i + 2]) < 3) { lit++; right = Math.max(right, (i / 4) % wall.width); }
      const badge = document.querySelector('#view > *').shadowRoot.querySelector('.badge strong')?.textContent;
      return { kind: demo.dataset.answer, text: answer.textContent, badge, wide: range.getBoundingClientRect().width / answer.clientWidth, high: Math.round(answer.getBoundingClientRect().height), top: Math.round(document.querySelector('#timeline').getBoundingClientRect().top + scrollY), contrast: (a + 0.05) / (b + 0.05), colour, lit: lit / (wall.width * wall.height), right: right / wall.width };
    });
    const all = [];
    await page.locator('#version').focus();
    for (const key of ['Home', 'ArrowRight', 'End']) { await page.keyboard.press(key); all.push(await look()); }
    check(`the answer changes with the version (${name})`, all.map((a) => a.kind).join() === 'works,some,outdated' && all.every((a) => a.text === a.badge) && new Set(all.map((a) => a.colour)).size === 3, JSON.stringify(all));
    check(`and nothing else moves (${name})`, new Set(all.map((a) => `${a.high} ${a.top}`)).size === 1, JSON.stringify(all.map((a) => [a.high, a.top])));
    await page.getByText('Your own text', { exact: true }).click();
    await page.locator('#own-text').fill('Hello, how are you today?');
    await page.waitForTimeout(450);
    all.push(await look());
    check(`a long answer fills the line and none is wider (${name})`, all.every((a) => a.wide <= 1) && all.filter((a) => a.kind !== 'works').every((a) => a.wide > 0.9), all.map((a) => `${a.kind} ${a.wide.toFixed(2)}`).join());
    check(`the lights show the same answer, as wide as its text (${name})`, all.every((a) => a.lit > 0.05 && a.lit < 0.6 && Math.abs(a.right - a.wide) < 0.06), all.map((a) => `${a.kind} ${a.lit.toFixed(2)} ${a.right.toFixed(2)} ${a.wide.toFixed(2)}`).join());
    check(`every colour can be read on black (${name})`, all.every((a) => a.contrast >= 4.5), all.map((a) => `${a.kind} ${a.contrast.toFixed(1)}`).join());
    check(`the box for your own text is found without scrolling sideways (${name})`, await page.locator('#demo-apps label').first().evaluate((l) => l.textContent === 'Your own text' && l.getBoundingClientRect().right <= innerWidth));
    const title = await page.evaluate(() => { const h = document.querySelector('h1'); const r = document.createRange(); r.selectNodeContents(h); return r.getBoundingClientRect().width / h.clientWidth; });
    check(`the question is as wide as the page (${name})`, title > 0.95 && title <= 1, String(title));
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
  ...[['laptop', 1366, 768], ['phone', 360, 740], ['very wide', 3840, 1930]].map(([name, width, height]) => visit(`policies, ${name}`, { viewport: { width, height } }, async (page) => {
    const footer = () => page.evaluate(() => ({ owner: /Made and owned by @Tenvane/.test(document.querySelector('footer').innerText) && document.querySelector('footer a').href === 'https://chromewebstore.google.com/search/tenvane', links: [...document.querySelectorAll('footer li a')].map((a) => a.getAttribute('href')),
      mail: [...new Set(document.documentElement.outerHTML.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi))].join(), shown: document.querySelector('footer a[href="mailto:info@doesitstillwork.eu"]')?.innerText }));
    const home = await footer();
    await page.locator('footer').getByRole('link', { name: 'Cookies' }).click();
    await page.waitForURL(/policies\.html#cookies$/);
    await page.waitForTimeout(700);
    check(`the footer leads to the right policy (${name})`, await page.locator('#cookies h2').evaluate((h) => { const r = h.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }));
    const here = await footer();
    check(`both pages name the owner and link to every policy (${name})`, home.owner && here.owner && home.links.length === 4 && home.links.every((l, i) => l === `policies.html${here.links[i]}`), JSON.stringify([home, here]));
    check(`both pages show the address for visitors and no other (${name})`, [home, here].every((p) => p.mail === 'info@doesitstillwork.eu' && p.shown === p.mail), JSON.stringify([home.mail, here.mail]));
    check(`every link on the page has a target (${name})`, await page.evaluate(() => [...document.querySelectorAll('a[href^="#"]')].every((a) => document.querySelector(a.getAttribute('href')))));
    const text = await page.locator('main').innerText();
    const limit = /const LIMIT = (\d+)/.exec(fs.readFileSync('src/core/cache.ts', 'utf8'))[1];
    check(`the policy says how many results are kept (${name})`, text.includes(`the last ${limit} videos`));
    check(`nothing sticks out on the page with policies (${name})`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('link', { name: 'Still Works?' }).first().click();
    await page.waitForURL(/index\.html$/);
  })),
  ...[['laptop', 1366, 768], ['phone', 360, 740], ['very wide', 3840, 1930]].map(([name, width, height]) => visit(`install, ${name}`, { viewport: { width, height } }, async (page) => {
    const button = page.getByRole('link', { name: 'Add to Chrome' });
    const box = await button.first().boundingBox();
    check(`the button to install is in view at once (${name})`, box.y + box.height <= height && box.x >= 0 && box.height >= 44, JSON.stringify(box));
    const place = await page.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); return { line: Math.round(r('.pitch .button').left - r('.pitch p').left), under: Math.round(r('.reel').bottom - r('.show .stage').bottom) }; });
    check(`the button starts on the line of the text (${name})`, place.line === 0, JSON.stringify(place));
    if (width > 1000) check(`the words beside the film end about where it ends (${name})`, Math.abs(place.under) < 48, JSON.stringify(place));
    // The page scrolls there smoothly: look when the browser says that it is there.
    const there = page.evaluate(() => new Promise((r) => { document.addEventListener('scrollend', () => r(), { once: true }); setTimeout(r, 7000); }));
    await page.locator('header').getByRole('link', { name: 'Install' }).click();
    await there;
    const last = await button.last().boundingBox();
    check(`the menu leads to the button and the steps (${name})`, last.y >= 0 && last.y + last.height <= height && await page.locator('#install li').count() === 4, JSON.stringify(last));
    await page.goto(new URL('#contact', site).href);
    await page.waitForTimeout(300);
    check(`the support link in the store leads to the address (${name})`, await page.locator('#contact a[href="mailto:info@doesitstillwork.eu"]').evaluate((a) => { a.scrollIntoViewIfNeeded(); return a.closest('footer').id === 'contact'; }));
  })),
  // The page of one application, where people arrive from a search engine.
  ...[['laptop', 1366, 768], ['phone', 360, 740], ['very wide', 3840, 1930]].map(([name, width, height]) => visit(`app pages, ${name}`, { viewport: { width, height } }, async (page) => {
    const files = await page.evaluate(() => [...document.querySelectorAll('[data-app]')].map((a) => a.getAttribute('href')));
    const wrong = { sideways: [], small: [], links: [], mail: [], left: [], counted: [], store: [] };
    for (const file of files) {
      await page.goto(new URL(file, site).href);
      const seen = await page.evaluate(() => {
        const left = (q) => Math.round(document.querySelector(q).getBoundingClientRect().left);
        return {
          sideways: document.documentElement.scrollWidth > innerWidth,
          small: [...document.querySelectorAll('main li, main p')].some((e) => e.textContent && parseFloat(getComputedStyle(e).fontSize) < 13),
          links: [...document.querySelectorAll('header a, .known a, footer a')].map((a) => a.getAttribute('href')).filter((l) => !/^(https|mailto):/.test(l)),
          mail: [...new Set(document.documentElement.outerHTML.replace(/<main[\s\S]*<\/main>/, '').match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi))].join(),
          counted: document.querySelectorAll('body > script[data-cf-beacon*="token"]').length === 1,
          button: (() => { const [b, p] = ['.lead .button', '.lead p'].map((q) => document.querySelector(q).getBoundingClientRect()); return Math.round(b.left) === Math.round(p.left) && b.width < p.width && b.top > p.bottom; })(),
          left: new Set(['.top .name', 'h1', '.key', '.release h2', '.known h2'].map(left)).size,
        };
      });
      if (seen.sideways) wrong.sideways.push(file);
      if (seen.small) wrong.small.push(file);
      if (seen.mail !== 'info@doesitstillwork.eu') wrong.mail.push(file);
      if (seen.left !== 1) wrong.left.push(file);
      if (!seen.counted) wrong.counted.push(file);
      if (await page.locator('main a.button').getAttribute('href') !== 'https://chromewebstore.google.com/detail/jpdeifekajlklmojembghoneedaoacod' || !seen.button) wrong.store.push(file);
      wrong.links.push(...seen.links.map((l) => l.split('#')[0]).filter((l) => !['index.html', 'policies.html', ...files].includes(l)));
    }
    check(`nothing sticks out on the ${files.length} app pages (${name})`, files.length >= 30 && !wrong.sideways.length, wrong.sideways.join());
    check(`the app pages start on one line and are readable (${name})`, !wrong.left.length && !wrong.small.length, JSON.stringify(wrong));
    check(`the app pages lead to pages that exist, and show one address (${name})`, !wrong.store.length && !wrong.counted.length && !wrong.links.length && !wrong.mail.length, JSON.stringify(wrong));
    await page.goto(new URL('react-router.html', site).href);
    const item = page.locator('#' + await page.locator('.release li:has(details)').first().getAttribute('id'));
    await item.locator('summary').click();
    check(`the old and new code open on the page (${name})`, await item.locator('pre').last().isVisible() && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator('main').getByRole('link', { name: 'Paste a piece of a tutorial to try it' }).click();
    await page.waitForURL(/index\.html#demo$/);
  })),
  // What the privacy policy promises.
  visit('privacy', { viewport: { width: 1366, height: 768 } }, async (page) => {
    const asked = [];
    page.on('request', (r) => asked.push([r.method(), r.url(), r.postDataBuffer()?.toString() ?? '']));
    await page.reload();
    await page.getByText('Your own text', { exact: true }).click();
    await page.locator('#own-text').fill('My secret text about React 16 and ReactDOM.render');
    await page.waitForTimeout(800);
    await page.goto(new URL('policies.html', site).href);
    await page.waitForTimeout(1500);
    const outside = asked.filter(([, url]) => !url.startsWith(new URL(site).origin) && !url.startsWith('data:'));
    const counter = ['https://static.cloudflareinsights.com/beacon.min.js', 'https://cloudflareinsights.com/cdn-cgi/rum'];
    check('the website asks nothing from other websites, except for the counter', asked.length > 5 && outside.every(([, url]) => counter.includes(url)), JSON.stringify(outside.map(([, url]) => url)));
    const counts = asked.filter(([, url]) => url === counter[1]).map(([, , body]) => body);
    if (process.env.SHOW) console.log(counts.join('\n'));
    check('the counter tells which page was opened', counts.some((c) => c.includes(new URL(site).pathname)) && counts.some((c) => c.includes('policies.html')), counts.join(' ').slice(0, 300));
    check('a pasted text is not sent', asked.every(([method, url, body]) => !/secret|ReactDOM/i.test(url + body) && (url === counter[1] || (method === 'GET' && !body))));
    const kept = await page.evaluate(async () => ({ local: localStorage.length, session: sessionStorage.length, cookie: document.cookie, databases: (await indexedDB.databases()).length, caches: (await caches?.keys?.())?.length ?? 0 }));
    check('there are no cookies, and nothing is kept', !(await page.context().cookies()).length && !kept.local && !kept.session && !kept.cookie && !kept.databases && !kept.caches, JSON.stringify([kept, await page.context().cookies()]));
  }),
  visit('less motion', { viewport: { width: 1000, height: 800 }, reducedMotion: 'reduce' }, async (page) => {
    await page.waitForTimeout(1200);
    const quiet = await film(page);
    check('nothing plays for people who prefer less motion', quiet.paused && quiet.at === 0);
    const still = () => page.evaluate(() => [...document.querySelectorAll('.shot')].map((e) => getComputedStyle(e).getPropertyValue('--field')).join());
    const before = await still();
    await page.mouse.move(700, 300);
    await page.evaluate(() => scrollTo({ top: 1500, behavior: 'instant' }));
    await page.waitForTimeout(300);
    check('and no colour changes by itself', before === await still());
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
