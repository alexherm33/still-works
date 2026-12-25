// Screenshots of the built website: node scripts/shots.mjs OUTPUT_FOLDER
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
const out = process.argv[2];
const url = pathToFileURL('dist/website/index.html').href;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
await Promise.all([['desktop', 1360, 'light'], ['dark', 1360, 'dark'], ['phone', 360, 'light']].map(async ([name, width, colorScheme]) => {
  const page = await browser.newPage({ viewport: { width, height: 860 }, colorScheme });
  page.on('pageerror', (e) => console.log(name, 'ERROR', e.message));
  page.on('console', (m) => m.type() === 'error' && console.log(name, m.text()));
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${out}/${name}-top.png` });
  await page.screenshot({ path: `${out}/${name}-full.png`, fullPage: true });
  console.log(name, 'sideways scroll:', await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'font:', await page.evaluate(() => document.fonts.check('16px Archivo')));
  if (name === 'desktop') {
    for (let v = Number(await page.locator('#version').getAttribute('max')); v >= 0; v--) {
      await page.locator('#version').fill(String(v));
      console.log((await page.locator('#version-out').innerText()).padEnd(14), await page.locator('.badge strong').innerText());
    }
  }
}));
await browser.close();
