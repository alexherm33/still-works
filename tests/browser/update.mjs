// Pages that were open while the extension was reloaded or updated, and videos that are hard to recognise. Uses copies of the page structure.
// npm run build && node tests/browser/update.mjs   (SHOTS=folder saves screenshots)
import fs from 'node:fs';
import path from 'node:path';
import { badge, launch, settled } from './lib.mjs';
import { questionPage } from './stackoverflow.mjs';
import { copyOfYouTube } from './youtube.mjs';

setTimeout(() => { console.log('Stopped: took longer than 60 seconds.'); process.exit(2); }, 60_000).unref();
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `  (${detail})`}`); };
const text = async (locator) => (await locator.innerText()).replace(/\s+/g, ' ');
const scenario = (name, run) => run().catch((e) => check(name, false, e.message.split('\n')[0]));
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };

const { context, close, clickIcon, extensionId } = await launch();
await copyOfYouTube(context);
const video = async (id) => { const page = await context.newPage(); await page.goto(`https://www.youtube.com/watch?v=${id}`, { waitUntil: 'domcontentloaded' }); return page; };
const verdict = async (page) => { await settled(page, 12000); await badge(page).click(); return [await text(badge(page)), await text(page.locator('ytd-watch-metadata section.panel'))]; };

await Promise.all([
  scenario('SQL course', async () => {
    const page = await video('copySqlSrvr');
    const [shown] = await verdict(page);
    check('an SQL course is judged on the database that is said in it', /SQL Server/.test(shown), shown);
    await shot(page, 'sql-course');
    await page.evaluate(() => goTo('copyDutch00'));
    const [next, panel] = await verdict(page);
    check('a Dutch Excel video gets a badge that says what was not checked', /Not enough information Excel/.test(next) && /not in English/.test(panel), `${next} ${panel}`);
  }),
  scenario('music only', async () => {
    const page = await video('copyMusic00');
    const [shown, panel] = await verdict(page);
    check('a video without speech is explained as that', /Not enough information/.test(shown) && /Nobody speaks/.test(panel) && !/not in English/.test(panel), panel);
    await shot(page, 'music');
  }),
]);
await scenario('SQL in general', async () => {
  const page = await video('copySqlBoth');
  await page.waitForTimeout(4000);
  check('SQL without a clear database gets no guess', (await badge(page).count()) === 0);
  await clickIcon(page);
  const panel = page.locator('[data-still-works][data-float] section.panel');
  await panel.waitFor({ timeout: 6000 });
  check('the icon asks which database', /about SQL.*MySQL, PostgreSQL, SQL Server/.test(await text(panel)), await text(panel));
  await shot(page, 'sql-general');
  await page.locator('[data-float] #pick').selectOption('postgresql');
  await settled(page, 12000);
  check('and after a choice the video is checked', /PostgreSQL/.test(await text(badge(page))), await text(badge(page)));
});

// The rest happens after the extension was loaded again, like the reload arrow on chrome://extensions.
const so = 'https://stackoverflow.com/questions/1/first-component';
const reddit = 'https://www.reddit.com/r/reactjs/comments/test1/how_i_set_up_my_react_apps/';
await context.route(so, (route) => route.fulfill({ contentType: 'text/html', body: questionPage() }));
await context.route(reddit, (route) => route.fulfill({ contentType: 'text/html', body: fs.readFileSync('tests/browser/reddit.html', 'utf8') }));
const pages = await Promise.all(['https://www.youtube.com/watch?v=copySqlSrvr', so, reddit].map(async (url) => { const page = await context.newPage(); await page.goto(url, { waitUntil: 'domcontentloaded' }); return page; }));
const [yt, question, post] = pages;
await settled(yt, 12000);
await Promise.all([question, post].map((p) => p.locator('[data-still-works] button.badge').first().waitFor()));
const cdp = await context.browser().newBrowserCDPSession();
const again = await cdp.send('Extensions.loadUnpacked', { path: path.resolve('dist/extension') });
check('the extension was loaded again', again.id === extensionId);
await question.waitForTimeout(800);

const asks = /installed or updated after this page was opened\. Reload the page/;
await scenario('old YouTube tab', async () => {
  await yt.bringToFront();
  await yt.evaluate(() => goTo('copyReact16'));
  const notice = yt.locator('ytd-watch-metadata #title + div section.panel');
  await notice.waitFor({ timeout: 8000 });
  check('the next video in an old tab says that the page must be reloaded', asks.test(await text(notice)), await text(notice));
  await shot(yt, 'old-youtube');
  await clickIcon(yt);
  const floating = yt.locator('[data-float] section.panel');
  await floating.waitFor({ timeout: 6000 });
  check('and so does the icon', asks.test(await text(floating)), (await text(floating)).slice(0, 200));
  await floating.locator('button').click();
  await settled(yt, 12000);
  check('after "Reload page" the video has a verdict', /React/.test(await text(badge(yt))), await text(badge(yt)));
});
await scenario('old Stack Overflow tab', async () => {
  await clickIcon(question);
  const floating = question.locator('[data-float] section.panel');
  await floating.waitFor({ timeout: 6000 });
  check('Stack Overflow: the icon asks to reload', asks.test(await text(floating)), (await text(floating)).slice(0, 200));
  await shot(question, 'old-stackoverflow');
});
await scenario('old Reddit tab', async () => {
  await post.bringToFront();
  // Reddit opens the next post without loading a page.
  await post.evaluate(() => { for (const e of document.querySelectorAll('[data-still-works]')) e.remove(); document.body.append(document.createElement('p')); });
  const notice = post.locator('[data-still-works] section.panel');
  await notice.waitFor({ timeout: 6000 });
  check('Reddit: the next post asks to reload, once', asks.test(await text(notice.first())) && (await notice.count()) === 1, `${await notice.count()}`);
});

await scenario('difficult pages', async () => {
  const words = '<p>In React you make a component. React shows it again when its state changes, with hooks such as useState.</p>'.repeat(12);
  const difficult = async (name, extra) => {
    const url = `https://example.com/${name}`;
    await context.route(url, (route) => route.fulfill({ contentType: 'text/html', body: `<!DOCTYPE html><html lang="en"><title>React tutorial</title><body><main><h1>React tutorial</h1>${words}</main>${extra}</body></html>` }));
    const page = await context.newPage();
    await page.goto(url);
    await clickIcon(page);
    const host = page.locator('[data-still-works][data-float]');
    await host.locator('button.badge').waitFor({ timeout: 6000 });
    return { page, host };
  };
  const dialog = await difficult('dialog', '<dialog><p>We use cookies.</p><button onclick="this.closest(`dialog`).close()">Allow all</button></dialog><script>document.querySelector(`dialog`).showModal()</script>');
  await dialog.host.locator('button.badge').click({ timeout: 3000 });
  check('the panel can be used while a cookie dialog is open', !(await dialog.host.locator('section.panel').isVisible()));
  await shot(dialog.page, 'dialog');
  await dialog.page.getByText('Allow all').click();
  await dialog.page.waitForTimeout(300);
  check('and stays when that dialog closes', await dialog.host.locator('button.badge').isVisible());
  const layer = await difficult('layer', '<div style="position:fixed;inset:0;z-index:2147483647;background:#0008"></div>');
  await layer.host.locator('button.badge').click({ timeout: 3000 });
  check('nothing on the page can cover it', !(await layer.host.locator('section.panel').isVisible()));
  const rebuilt = await difficult('rebuilt', '');
  await rebuilt.page.evaluate(() => { const copy = document.body.innerHTML; document.documentElement.replaceChildren(document.createElement('body')); document.body.innerHTML = copy; });
  await rebuilt.page.waitForTimeout(300);
  check('it comes back when a website builds its page again', (await rebuilt.host.count()) === 1 && await rebuilt.host.locator('button.badge').isVisible());
  await rebuilt.page.keyboard.press('Escape');
  await rebuilt.page.waitForTimeout(200);
  check('and closes for good with Escape', (await rebuilt.host.count()) === 0);
  const small = await context.newPage();
  await small.setViewportSize({ width: 360, height: 420 });
  await small.goto('https://example.com/rebuilt').catch(() => {});
  await clickIcon(small);
  const host = small.locator('[data-still-works][data-float]');
  await host.locator('button.badge').waitFor({ timeout: 6000 });
  check('it fits in a small window', await host.evaluate((h) => { const r = h.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
});

await close();
console.log(failed ? `${failed} update checks failed.` : 'All update checks passed.');
process.exit(failed ? 1 : 0);
