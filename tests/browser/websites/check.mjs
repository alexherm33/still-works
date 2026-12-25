// Opens the real pages in list.txt, clicks the extension's icon, and checks the panel and the application it names.
// npm run build && npm run test:websites            all pages, a few minutes
// PART=1/4 npm run test:websites                    only the first of four parts
// Each line of the list is: application page. "none" means that nothing should be claimed, "sql" that it should ask which database.
// Websites change and some refuse automated browsers, so a page that cannot be opened is skipped. Do not run this more often than needed.
import fs from 'node:fs';
import { launch } from '../lib.mjs';

const [part, parts] = (process.env.PART ?? '1/1').split('/').map(Number);
const pages = fs.readFileSync('tests/browser/websites/list.txt', 'utf8').trim().split(/\r?\n/).map((l) => l.split(' ')).filter((_p, i) => i % parts === part - 1);
const REFUSED = /just a moment|attention required|access denied|captcha|security check|blocked|request could not be|not found|\b40[34]\b/i;
const short = (url) => url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 80);
const queue = [...pages];
const done = { checked: 0, skipped: 0, wrong: [], broken: [] };

async function check(browser, [expected, url]) {
  // A new tab comes in front, so none may open while another page gets its click.
  let page;
  await (browser.turn = browser.turn.then(async () => { page = await browser.context.newPage(); }));
  try {
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForLoadState('load', { timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(1000);
    if (response.status() >= 400 || REFUSED.test(await page.title())) { done.skipped++; console.log(`skip ${short(url)}  (${response.status()})`); return; }
    // The icon belongs to the tab in front, so within one browser this happens one page at a time.
    await (browser.turn = browser.turn.then(async () => {
      const problems = [];
      const panel = page.locator('[data-still-works][data-float]');
      if (await panel.count()) problems.push('there before the click');
      await browser.clickIcon(page);
      await panel.locator('section.panel').waitFor({ timeout: 9000 });
      const place = await panel.evaluate((host) => {
        const r = host.getBoundingClientRect();
        return { fits: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, onTop: document.elementFromPoint(r.right - 28, r.top + 26) === host };
      });
      if (!place.fits) problems.push('does not fit in the window');
      if (!place.onTop) problems.push('covered by the page');
      const text = (await panel.locator('section.panel').innerText()).replace(/\s+/g, ' ');
      const app = await panel.locator('#pick').inputValue().catch(() => '');
      const right = expected === 'none' ? !app : expected === 'sql' ? !app && /about SQL/.test(text) : app === expected;
      if (!right) done.wrong.push(`${expected} -> ${app || 'nothing'}  ${short(url)}`);
      await browser.clickIcon(page);
      if (!(await panel.waitFor({ state: 'detached', timeout: 2000 }).then(() => true, () => false))) problems.push('does not close');
      if (problems.length) done.broken.push(`${short(url)}  ${problems.join(', ')}`);
      done.checked++;
    }).catch((e) => { done.broken.push(`${short(url)}  ${e.message.split('\n')[0]}`); }));
  } catch (e) { done.skipped++; console.log(`skip ${short(url)}  (${e.message.split('\n')[0].slice(0, 70)})`); } finally { await page.close().catch(() => {}); }
}

await Promise.all(Array.from({ length: 4 }, async () => {
  const browser = { ...(await launch()), turn: Promise.resolve() };
  await Promise.all(Array.from({ length: 4 }, async () => { for (let p; (p = queue.shift());) await check(browser, p); }));
  await browser.close();
}));
for (const w of done.wrong) console.log(`WRONG  ${w}`);
for (const b of done.broken) console.log(`BROKEN ${b}`);
console.log(`${done.checked} pages checked, ${done.skipped} skipped, ${done.wrong.length} with another application than expected, ${done.broken.length} with a problem in the panel.`);
// A few websites are always being rebuilt.
process.exit(done.broken.length > 2 || done.wrong.length > done.checked * 0.05 ? 1 : 0);
