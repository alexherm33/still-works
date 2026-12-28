// Checks the built extension in real Chrome on real YouTube pages: npm run build && npm run test:browser
// Needs internet. Set CHROME_PATH if Chrome is somewhere else, and HEADED=1 to watch.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { badge, EVERYTHING, launch, settled } from './lib.mjs';

const VIDEO = { blender28: 'TPrnSACiTJ4', blender30: 'nIoXOplUvAw', noCaptions: 'h4RTtG5p3VU', music: 'dQw4w9WgXcQ', godot3: 'MMsMtPVUtUE' };
const watch = (id) => `https://www.youtube.com/watch?v=${id}`;
setTimeout(() => { console.log('Stopped: took longer than 100 seconds.'); process.exit(2); }, 100_000).unref();

let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `  (${detail})`}`); };
const text = async (locator) => (await locator.innerText()).replace(/\s+/g, ' ');
const panel = (page) => page.locator('ytd-watch-metadata section.panel');
const open = async (context, id) => { const page = await context.newPage(); await page.goto(watch(id), { waitUntil: 'domcontentloaded' }); return page; };
const scenario = (name, run) => run().catch((e) => check(name, false, e.message.split('\n')[0]));

async function pages() {
  const { context, close, configure } = await launch();
  await configure(EVERYTHING);
  await Promise.all([
    scenario('verdict, panel and seeking', async () => {
      const page = await open(context, VIDEO.blender28);
      await settled(page);
      check('2.80 tutorial: some steps probably changed', /Some steps probably changed Blender 2.80 → 5.3/.test(await text(badge(page))), await text(badge(page)));
      await page.waitForTimeout(1200);
      const state = await page.evaluate(() => [...document.querySelectorAll('ytd-engagement-panel-section-list-renderer[target-id*="transcript" i]')].map((p) => p.getAttribute('visibility')));
      check('transcript panel is closed again', state.every((v) => !/EXPANDED/.test(v ?? '')), state.join());

      await badge(page).focus();
      await page.keyboard.press('Enter');
      check('Enter opens the panel', await panel(page).isVisible());
      check('panel shows a source link', await panel(page).locator('a[href^="https://developer.blender.org/"]').count() > 0);
      await panel(page).locator('.time').first().focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(1500);
      const [time, now] = [await panel(page).locator('.time').first().innerText(), await page.evaluate(() => document.querySelector('#movie_player').getCurrentTime())];
      const wanted = time.split(':').reduce((s, n) => s * 60 + Number(n), 0);
      check('timestamp jumps to that moment', Math.abs(now - wanted) < 6, `${now} instead of ${wanted}`);
      check('jumping does not reload the page', page.url().includes(VIDEO.blender28) && await panel(page).isVisible());
      await page.keyboard.press('Escape');
      check('Escape closes the panel', !(await panel(page).isVisible()));

      const colour = () => badge(page).evaluate((b) => getComputedStyle(b).color);
      const light = await colour();
      await page.evaluate(() => document.documentElement.setAttribute('dark', ''));
      await page.waitForTimeout(200);
      check('follows dark mode', light === 'rgb(15, 15, 15)' && (await colour()) === 'rgb(241, 241, 241)', `${light} ${await colour()}`);
      await page.close();
    }),
    scenario('navigation without reload', async () => {
      const page = await open(context, VIDEO.blender30);
      await settled(page);
      await page.evaluate(() => { window.__same = true; });
      const first = await text(badge(page));
      // Like a person: type in the search box and click a result. Neither reloads the page.
      const go = async (query, id) => {
        await page.locator('input[name="search_query"]').fill(query);
        await page.keyboard.press('Enter');
        const result = page.locator(`ytd-search a[href*="${id}"]`).first();
        await result.waitFor({ state: 'attached', timeout: 12000 });
        check(`no badge on the search page (${id})`, (await badge(page).locator('visible=true').count()) === 0);
        await result.evaluate((a) => a.click());
        await page.waitForURL((u) => u.href.includes(id));
      };
      await go('Godot 3 Platformer Tutorial Part 1 Getting Started', VIDEO.godot3);
      check('old badge is gone after navigating', !(await badge(page).allInnerTexts()).join(' ').includes('Blender'));
      await settled(page);
      const second = await text(badge(page));
      check('second video gets its own verdict', /Godot ~3\.\d → 4\.8/.test(second) && first.includes('Blender 3.0'), second);
      await go('Rick Astley Never Gonna Give You Up official', VIDEO.music);
      await page.waitForTimeout(4000);
      check('music video shows nothing', (await badge(page).count()) === 0);
      await page.evaluate(() => history.go(-2));
      await page.waitForURL((u) => u.href.includes(VIDEO.godot3));
      await settled(page);
      check('going back shows the verdict again, once', (await badge(page).count()) === 1 && (await text(badge(page))).includes('Godot'));
      check('all of this without a page reload', await page.evaluate(() => window.__same === true));
      await page.close();
    }),
    scenario('straight from one video to the next', async () => {
      const page = await open(context, VIDEO.blender30);
      await settled(page);
      await page.waitForTimeout(1000);
      // The same as a click on a video next to the one that is playing. YouTube still shows the old transcript for a moment then.
      await page.evaluate((id) => document.querySelector('ytd-app').dispatchEvent(new CustomEvent('yt-navigate', { bubbles: true, composed: true, detail: { endpoint: { commandMetadata: { webCommandMetadata: { url: `/watch?v=${id}`, webPageType: 'WEB_PAGE_TYPE_WATCH', rootVe: 3832 } }, watchEndpoint: { videoId: id } } } })), VIDEO.blender28);
      await page.waitForURL((u) => u.href.includes(VIDEO.blender28));
      await badge(page).filter({ hasText: '2.80' }).waitFor({ timeout: 15000 });
      check('the next video is judged by its own transcript', /Some steps probably changed Blender 2.80/.test(await text(badge(page))), await text(badge(page)));
      await page.close();
    }),
    scenario('no transcript', async () => {
      const page = await open(context, VIDEO.noCaptions);
      await settled(page);
      await badge(page).click();
      check('missing transcript is reported', /has no transcript/.test(await text(panel(page))));
      await page.close();
    }),
  ]);
  await close();
}

async function settings() {
  // The permission question for localhost cannot be answered automatically, so this copy has the permission built in.
  const calls = [];
  const server = http.createServer((request, response) => {
    let body = '';
    request.on('data', (d) => { body += d; });
    request.on('end', () => {
      calls.push({ url: request.url, body });
      const answer = JSON.stringify({ steps: [{ line: 0, term: 'Auto Smooth' }, { line: 1, term: 'Musgrave Texture' }], versions: [{ line: 0, version: '1.23' }] });
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      response.end(`data: ${JSON.stringify({ choices: [{ delta: { content: answer } }] })}\n\ndata: [DONE]\n\n`);
    });
  });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'still-works-ext-'));
  fs.cpSync('dist/extension', copy, { recursive: true });
  const manifest = JSON.parse(fs.readFileSync(`${copy}/manifest.json`, 'utf8'));
  manifest.host_permissions = manifest.optional_host_permissions;
  delete manifest.optional_host_permissions;
  fs.writeFileSync(`${copy}/manifest.json`, JSON.stringify(manifest));

  const { context, extensionId, close, configure } = await launch(copy);
  await configure(EVERYTHING);
  await scenario('options', async () => {
    const options = await context.newPage();
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await options.locator('#apps tr').nth(27).waitFor();
    check('options list all 30 applications', (await options.locator('#apps tr').count()) === 30);
    const page = await open(context, VIDEO.blender28);
    await settled(page);
    await options.locator('#version-blender').selectOption('2.80');
    await page.bringToFront();
    await page.locator('ytd-watch-metadata button.badge.works').waitFor({ timeout: 15000 });
    check('changing the version updates an open video', /Still works Blender 2.80/.test(await text(badge(page))), await text(badge(page)));
    await options.locator('#version-blender').selectOption('');
    await page.locator('ytd-watch-metadata button.badge.some').waitFor({ timeout: 15000 });

    const setAi = (url) => options.evaluate((u) => chrome.storage.local.get('settings').then(({ settings }) => chrome.storage.local.set({ settings: { ...settings, ai: { enabled: true, url: u, model: 'test' } } })), url);
    await setAi(`http://127.0.0.1:${server.address().port}/v1`);
    for (let i = 0; i < 60 && !calls.length; i++) await page.waitForTimeout(250);
    await page.waitForTimeout(1000);
    check('local model is asked when switched on', calls[0]?.url === '/v1/chat/completions' && calls.some((c) => c.body.includes('smoke')));
    await badge(page).click();
    const shown = await text(panel(page));
    check('invented answers from the model are ignored', !/Auto Smooth|Musgrave|1\.23/.test(shown) && /2\.82/.test(shown), shown.slice(0, 200));
    await setAi('http://127.0.0.1:9/v1');
    await page.waitForTimeout(1500);
    await settled(page);
    check('unreachable model: normal verdict, no error shown', /Some steps probably changed/.test(await text(badge(page))) && !/AI|error/i.test(await text(badge(page))));

    await options.locator('#on-blender').uncheck();
    await page.waitForTimeout(3000);
    check('switched-off application shows nothing', (await badge(page).count()) === 0);
  });
  await close();
  server.close();
  fs.rmSync(copy, { recursive: true, force: true });
}

await Promise.all([pages(), settings()]);
console.log(failed ? `${failed} checks failed.` : 'All browser checks passed.');
process.exit(failed ? 1 : 0);
