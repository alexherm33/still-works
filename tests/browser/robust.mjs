// Strange pages, full storage, busy websites and quick clicking: everything that once went wrong, or easily could.
// npm run build && node tests/browser/robust.mjs   (EXTENSION=folder tests another build)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { badge, launch, settled } from './lib.mjs';
import { questionPage } from './stackoverflow.mjs';
import { copyOfYouTube } from './youtube.mjs';

setTimeout(() => { console.log('Stopped: took longer than 80 seconds.'); process.exit(2); }, 80_000).unref();
const EXTENSION = process.env.EXTENSION ?? 'dist/extension';
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `  (${typeof detail === 'string' ? detail : JSON.stringify(detail)})`}`); };
const scenario = (name, run) => run().catch((e) => check(name, false, e.message.split('\n')[0]));
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const quota = 10_485_760;

/** Chrome opens the options page after installing. That has to be over before the first click on the icon. */
async function start(folder = EXTENSION) {
  const chrome = await launch(folder);
  await wait(1200);
  for (const page of chrome.context.pages()) if (page.url().endsWith('/options.html')) await page.close();
  const options = async () => { const page = await chrome.context.newPage(); await page.goto(`chrome-extension://${chrome.extensionId}/options.html`); return page; };
  return { ...chrome, options };
}

const WORDS = 'The quick guide says that you should first install the program and then you open it to see that it is working for you in this app. ';
const ARTICLE = `<main><article><h1>React tutorial: your first component</h1><p>${WORDS.repeat(4)}</p><pre>ReactDOM.render(&lt;App /&gt;)</pre><p>${WORDS.repeat(4)}</p></article></main>`;
const html = (body = ARTICLE, { head = '', attributes = 'lang="en"' } = {}) => `<!DOCTYPE html><html ${attributes}><head><meta charset="utf-8"><title>React tutorial: your first component</title>${head}</head><body>${body}</body></html>`;
const PANEL = '[data-still-works][data-float]';

async function websites() {
  const { context, close, clickIcon } = await start();
  const files = new Map();
  await context.route('https://pages.example/**', (route) => { const file = files.get(route.request().url()); return route.fulfill(file ?? { status: 404, body: '' }); });
  const visit = async (body, type = 'text/html; charset=utf-8', headers = {}) => {
    const url = `https://pages.example/${files.size + 1}`;
    files.set(url, { status: 200, headers: { 'content-type': type, ...headers }, body });
    const page = await context.newPage();
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    await page.goto(url);
    return page;
  };
  const click = async (page) => { await clickIcon(page); await page.locator(PANEL).first().waitFor({ timeout: 4000 }); };
  const inside = (page, run) => page.evaluate(([selector, code]) => { const host = document.querySelector(selector); return new Function('host', 'root', `return (${code})`)(host, host.shadowRoot); }, [PANEL, run]);

  await scenario('strict security rules', async () => {
    const page = await visit(html(), undefined, { 'content-security-policy': "default-src 'none'; style-src 'none'; script-src 'none'; require-trusted-types-for 'script'; trusted-types 'none'" });
    await click(page);
    // Playwright may look inside although the page itself may run nothing, but only without new Function.
    const look = await page.evaluate((selector) => { const host = document.querySelector(selector); const key = host.shadowRoot.querySelector('.key'); return [getComputedStyle(host).position, getComputedStyle(host.shadowRoot.querySelector('.panel')).borderTopWidth, Boolean(key), host.shadowRoot.querySelector('.badge').innerText.length > 5]; }, PANEL);
    check('a page with the strictest security rules gets the panel, with its colours and lines', look[0] === 'fixed' && look[1] === '2px' && look[3], look);
  });
  await scenario('right to left', async () => {
    const page = await visit(html(ARTICLE, { attributes: 'lang="ar" dir="rtl"' }));
    await click(page);
    const found = await inside(page, "[getComputedStyle(root.querySelector('.panel')).direction, getComputedStyle(root.querySelector('.badge')).direction, getComputedStyle(root.querySelector('.bar')).direction]");
    check('English text stays in order on an Arabic page', found.join() === 'ltr,ltr,ltr', found);
  });
  await scenario('dates that mean nothing', async () => {
    const seen = [];
    for (const date of ['0001-01-01T00:00:00Z', '1970-01-01', '1']) {
      const page = await visit(html(ARTICLE, { head: `<meta property="article:published_time" content="${date}">` }));
      await click(page);
      seen.push(await page.locator(`${PANEL} .badge`).innerText());
      await page.close();
    }
    check('"0001-01-01" and 1970 are not seen as the date of an article', seen.every((t) => t.includes('React ?')), seen);
  });
  await scenario('no web page', async () => {
    const results = [];
    for (const [type, body] of [['image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"><text y="20">React</text></svg>'], ['text/xml', '<?xml version="1.0"?><rss><channel><title>React</title></channel></rss>']]) {
      const page = await visit(body, type);
      await clickIcon(page);
      await wait(900);
      const options = context.pages().filter((p) => p.url().endsWith('/options.html'));
      results.push([type, options.length, page.errors.length, await page.locator(PANEL).count()]);
      for (const p of options) await p.close();
      await page.close();
    }
    check('a click on a picture or data file opens the options instead of doing nothing', results.every(([, options, errors, panels]) => options === 1 && !errors && !panels), results);
  });
  await scenario('two quick clicks', async () => {
    const page = await visit(html('<main><h1>React</h1></main>'));
    await clickIcon(page);
    await clickIcon(page);
    await wait(2800);
    check('two quick clicks open one panel', (await page.locator(PANEL).count()) === 1, String(await page.locator(PANEL).count()));
  });
  await scenario('code without spaces', async () => {
    const code = 'a=1;b(2);'.repeat(8000);
    const page = await visit(html(`<main><article><h1>React tutorial</h1><p>${WORDS.repeat(6)}</p><pre>${code}ReactDOM.render(x);${code}</pre></article></main>`));
    await click(page);
    const height = await inside(page, "root.querySelector('.spot').offsetHeight");
    check('a quote from minified code stays short', height > 10 && height < 200, `${height} px`);
  });
  await scenario('keys', async () => {
    const page = await visit(html(`<main><h1>Garden</h1><p>${'Plants need water and light and you give it to them each day. '.repeat(20)}</p></main><script>window.keys=[];for(const t of ['keydown','keypress','keyup'])document.addEventListener(t,(e)=>keys.push(t+' '+e.key))</script>`));
    await click(page);
    await page.locator(`${PANEL} #pick`).focus();
    await page.evaluate(() => { window.keys.length = 0; });
    await page.keyboard.press('f');
    const leaked = await page.evaluate(() => window.keys);
    check('typing in the list does not reach the website', leaked.length === 0, leaked);
    await page.keyboard.press('Escape');
    check('Escape still closes the panel', (await page.locator(PANEL).count()) === 0);
  });
  await scenario('page text is only text', async () => {
    const page = await visit(`<!DOCTYPE html><html lang="en"><head><title>React 16 &lt;img src=x onerror=window.hacked=1&gt;</title></head><body><article><h1>React 16 &lt;img src=x onerror=window.hacked=1&gt;</h1><p>${WORDS.repeat(4)}&lt;img src=x onerror=window.hacked=1&gt; ReactDOM.render &lt;script&gt;window.hacked=1&lt;/script&gt; ${WORDS}</p></article></body></html>`);
    await click(page);
    await wait(300);
    check('HTML in the text of a page is shown as text', !(await page.evaluate(() => window.hacked)) && (await inside(page, "root.querySelectorAll('img,script').length")) === 0);
  });
  await scenario('large and small', async () => {
    const page = await visit(html(`<main><article><h1>React tutorial</h1>${`<p>${WORDS}</p>`.repeat(30_000)}</article></main>`));
    const began = Date.now();
    await click(page);
    check('a page with 4 MB of text is read within three seconds', Date.now() - began < 3000, `${Date.now() - began} ms`);
    const small = await visit(html());
    await small.setViewportSize({ width: 320, height: 480 });
    await click(small);
    const box = await inside(small, '[host.getBoundingClientRect().left, host.getBoundingClientRect().right, host.scrollWidth - host.clientWidth]');
    check('the panel fits in a window of 320 pixels', box[0] >= 0 && box[1] <= 320 && box[2] === 0, box);
  });
  await scenario('a version after the list', async () => {
    const { latestStable } = JSON.parse(fs.readFileSync('data/python/app.json', 'utf8'));
    const [major, minor] = latestStable.split('.').map(Number);
    const newer = `${major}.${minor + 1}`;
    const page = await visit(html(`<main><article><h1>Python ${newer} tutorial for beginners</h1><p>${WORDS.repeat(4)}</p></article></main>`));
    await click(page);
    if (process.env.PICTURE) await page.screenshot({ path: process.env.PICTURE });
    const [badge, panel, lines] = await inside(page, "[root.querySelector('.badge').innerText, root.querySelector('.panel').innerText, root.querySelectorAll('.track').length]");
    check('a tutorial for a version that is newer than the list is not called fine', badge.includes(`Python ${newer} → ${latestStable}`) && /Not enough information/.test(badge) && panel.includes(`goes up to ${latestStable}`) && !lines, [badge, lines]);
  });
  await scenario('busy question', async () => {
    const url = 'https://stackoverflow.com/questions/77/first-component';
    await context.route(url, (route) => route.fulfill({ contentType: 'text/html', body: questionPage().replace('</body>', '<div id="clock"></div><script>setInterval(() => { document.getElementById("clock").innerHTML = "<b>" + Date.now() + "</b>"; }, 200);</script></body>') }));
    const page = await context.newPage();
    await page.goto(url);
    const badges = page.locator('[data-still-works] button.badge');
    await badges.nth(1).waitFor({ timeout: 6000 });
    await page.evaluate(() => { const first = document.querySelector('.answer'); const copy = first.cloneNode(true); copy.id = 'answer-999'; copy.dataset.answerid = '999'; for (const old of copy.querySelectorAll('[data-still-works]')) old.remove(); first.parentElement.append(copy); });
    await badges.nth(2).waitFor({ timeout: 6000 }).catch(() => {});
    check('a new answer is checked on a page where something always moves', (await badges.count()) === 3, String(await badges.count()));
  });
  await close();
}

async function videos() {
  const { context, close, clickIcon, options, configure } = await start();
  await copyOfYouTube(context);
  const open = async (address) => { const page = await context.newPage(); await page.goto(`https://www.youtube.com/${address}`); return page; };
  const answer = async (page) => { await settled(page, 9000).catch(() => {}); return (await badge(page).allInnerTexts()).join(' + ').replace(/\s+/g, ' ') || 'no badge'; };
  const kept = async () => { const page = await options(); const all = await page.evaluate(() => chrome.storage.local.get(null)); await page.close(); return all; };

  await Promise.all([
    scenario('next video', async () => {
      const page = await open('watch?v=copyReact16');
      const first = await answer(page);
      await wait(700);
      await page.evaluate(() => window.goTo('copyReact00'));
      await wait(200);
      const second = await answer(page);
      check('the next video is not judged by the transcript of the previous one', /probably changed/.test(first) && /Still works/.test(second), [first, second]);
      await page.evaluate(() => window.goTo('copyReact16'));
      await wait(200);
      check('and going back gives the first answer again', (await answer(page)) === first, await answer(page));
    }),
    scenario('fast hopping', async () => {
      const page = await open('watch?v=copyDutch00');
      await page.evaluate(async () => { for (let i = 0; i < 30; i++) { window.goTo(['copyReact16', 'copySqlSrvr', 'copyDutch00'][i % 3]); await new Promise((r) => { setTimeout(r, 40); }); } window.goTo('copySqlSrvr'); });
      const text = await answer(page);
      check('after thirty quick clicks there is one badge, for the right video', /SQL Server/.test(text) && !text.includes(' + '), text);
    }),
    scenario('address of a stream', async () => { const text = await answer(await open('live/copyReact16')); check('a stream that is over is checked at its own address', /React/.test(text), text); }),
    scenario('Arabic YouTube', async () => {
      const page = await open('watch?v=copyMusic00');
      await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
      await answer(page);
      const direction = await badge(page).evaluate((b) => getComputedStyle(b).direction);
      check('the badge stays in order on an Arabic YouTube', direction === 'ltr', direction);
    }),
  ]);
  await scenario('late comments', async () => {
    const page = await open('watch?v=copyReact16');
    await answer(page);
    await badge(page).click();
    const panel = page.locator('ytd-watch-metadata section.panel');
    await panel.locator('summary').first().click();
    const lost = [];
    for (const [i, part] of ['summary', '.example button', '.example pre', '.where a[target]', '.foot button'].entries()) {
      await panel.locator(part).first().focus();
      await page.evaluate((n) => document.querySelector('ytd-comments').insertAdjacentHTML('beforeend', `<ytd-comment-thread-renderer><span id="author-text">@reader${n}</span><span id="published-time-text"><a href="/watch?v=copyReact16&lc=${n}">1 year ago</a></span><span id="content-text">ReactDOM.render doesn't work anymore in React 18, you have to use createRoot now</span></ytd-comment-thread-renderer>`), i);
      await panel.locator('blockquote').nth(Math.min(i, 3)).waitFor();
      await wait(i > 3 ? 900 : 50);
      if (!(await panel.locator(part).first().evaluate((el) => el === el.getRootNode().activeElement))) lost.push(part);
    }
    check('a comment that loads late does not take the keyboard away from what you were doing', !lost.length, lost);
  });
  await scenario('keys on YouTube', async () => {
    const page = await open('watch?v=copySqlBoth');
    await page.evaluate(() => { window.keys = []; document.addEventListener('keydown', (e) => window.keys.push(e.key)); });
    await wait(2500);
    await clickIcon(page);
    await page.locator(`${PANEL} #pick`).focus();
    await page.evaluate(() => { window.keys.length = 0; });
    for (const key of ['f', 'm', 'k']) await page.keyboard.press(key);
    check('choosing an application by typing does not switch YouTube to full screen', (await page.evaluate(() => window.keys)).length === 0);
  });
  await scenario('damaged memory', async () => {
    const entry = (await kept())['video:copyReact16'];
    const page = await options();
    const seen = [];
    for (const broken of [{ ...entry, matches: undefined }, { ...entry, finding: undefined }]) {
      await page.evaluate((value) => chrome.storage.local.set({ 'video:copyReact16': value }), broken);
      seen.push(await answer(await open('watch?v=copyReact16')));
    }
    check('a damaged stored result is replaced, and the badge still appears', entry && seen.every((t) => /probably changed/.test(t)), seen);
    await page.evaluate(async (size) => { const used = await chrome.storage.local.getBytesInUse(null); await chrome.storage.local.set({ filler: 'x'.repeat(size - used - 40) }); }, quota);
    const text = await answer(await open('watch?v=copyReact00'));
    check('with full storage the badge still appears', /Still works/.test(text), text);
    await page.evaluate(() => chrome.storage.local.clear());
    await page.close();
  });
  await scenario('options', async () => {
    const [a, b] = [await options(), await options()];
    await a.locator('#on-react').uncheck();
    await wait(250);
    check('the other options tab shows the same', !(await b.locator('#on-react').isChecked()) && await b.locator('#version-react').isDisabled());
    await b.locator('#site-reddit').uncheck();
    await wait(250);
    const { settings } = await b.evaluate(() => chrome.storage.local.get('settings'));
    check('two options tabs do not undo each other', settings.disabled.includes('react') && settings.sites.reddit === false, settings.disabled);
    await configure({ versions: { react: '1.2' }, disabled: null, sites: null });
    const c = await options();
    const shown = await c.locator('#version-react').evaluate((s) => s.selectedOptions[0]?.textContent ?? 'nothing');
    check('a version that is gone from the list shows as the latest one', /^Latest/.test(shown), shown);
    const text = await answer(await open('watch?v=copyReact00'));
    check('damaged settings do not stop a check', /React/.test(text), text);
  });
  await close();
}

/** The permission for this computer cannot be given by a test, so this copy of the extension has it built in. */
async function localModel() {
  const got = [];
  const listen = (address, answer) => new Promise((ready) => { const server = http.createServer((request, response) => { let body = ''; request.on('data', (d) => { body += d; }); request.on('end', () => answer(request, response, body)); }); server.listen(0, address, () => ready(server)); });
  const other = await listen('127.0.0.2', (request, response, body) => { got.push(`${request.method} ${body.length}`); response.writeHead(200, { 'access-control-allow-origin': '*' }).end('{}'); });
  let asked = 0;
  const local = await listen('127.0.0.1', (_request, response) => { asked++; response.writeHead(307, { location: `http://127.0.0.2:${other.address().port}/`, 'access-control-allow-origin': '*' }).end(); });
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'still-works-ext-'));
  fs.cpSync(EXTENSION, copy, { recursive: true });
  const manifest = JSON.parse(fs.readFileSync(`${copy}/manifest.json`, 'utf8'));
  delete manifest.optional_host_permissions;
  fs.writeFileSync(`${copy}/manifest.json`, JSON.stringify({ ...manifest, host_permissions: ['http://127.0.0.1/*', 'http://localhost/*'] }));
  const { context, close, configure } = await start(copy);
  await copyOfYouTube(context);
  await scenario('local model', async () => {
    await configure({ ai: { enabled: true, url: `http://127.0.0.1:${local.address().port}/v1`, model: 'test' } });
    const visit = async () => { const page = await context.newPage(); await page.goto('https://www.youtube.com/watch?v=copyReact16'); await settled(page, 9000); await wait(900); await page.close(); };
    await visit();
    check('a local model that points to another address never gets the transcript there', asked > 0 && got.length === 0, `asked ${asked}, elsewhere: ${got}`);
    const before = asked;
    await visit();
    check('a model that did not answer is asked again next time', asked > before);
  });
  await close();
  other.close(); local.close();
  fs.rmSync(copy, { recursive: true, force: true, maxRetries: 5 });
}

const PARTS = { websites, videos, model: localModel };
if (process.env.PART) await PARTS[process.env.PART]();
else { await Promise.all([websites(), videos()]); await localModel(); }
console.log(failed ? `${failed} failed` : 'All good');
process.exit(failed ? 1 : 0);
