// Prints what the extension says about real videos: node tests/browser/try.mjs VIDEO_ID [VIDEO_ID...]
import { badge, EVERYTHING, launch, settled } from './lib.mjs';
const { context, close, configure } = await launch();
if (process.env.ALL_APPS) await configure(EVERYTHING);
setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 58000).unref();
const queue = process.argv.slice(2);
const worker = async () => {
  for (let id; (id = queue.shift());) {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 120)));
    await page.goto(`https://www.youtube.com/watch?v=${id}`, { waitUntil: 'domcontentloaded' });
    const ok = await settled(page, 14000).then(() => true, () => false);
    const title = await page.locator('ytd-watch-metadata #title h1').innerText().catch(() => '?');
    if (!ok) { console.log(`\n## ${id} ${title}\nNO BADGE (${await badge(page).count()})`); await page.close(); continue; }
    await page.waitForTimeout(2500);
    await badge(page).click();
    const text = await page.locator('ytd-watch-metadata section.panel').innerText();
    await badge(page).locator('..').first().scrollIntoViewIfNeeded().catch(() => {});
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${id}.png` });
    console.log(`\n## ${id} ${title}\n[${(await badge(page).innerText()).replace(/\n/g, ' ')}]\n${text.replace(/\n+/g, '\n')}`);
    await page.close();
  }
};
await Promise.all([worker(), worker(), worker()]);
await close();
