// Checks search results on live YouTube, the project file in the options, and pages about several applications.
// npm run build && node tests/browser/more.mjs   (SHOTS=folder saves screenshots)
import fs from 'node:fs';
import { launch } from './lib.mjs';

setTimeout(() => { console.log('Stopped: took longer than 60 seconds.'); process.exit(2); }, 60_000).unref();
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `  (${detail})`}`); };
const text = async (locator) => (await locator.innerText()).replace(/\s+/g, ' ');
const scenario = (name, run) => run().catch((e) => check(name, false, e.message.split('\n')[0]));
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const hints = (page) => page.locator('ytd-search ytd-video-renderer:visible [data-still-works-hint] span');

const { context, extensionId, close, clickIcon } = await launch();

await Promise.all([
  scenario('search results', async () => {
    const page = await context.newPage();
    await page.goto('https://www.youtube.com/results?search_query=react+tutorial', { waitUntil: 'domcontentloaded' });
    await hints(page).nth(2).waitFor({ timeout: 20000 });
    await page.waitForTimeout(800);
    const shown = await hints(page).allInnerTexts();
    if (process.env.SHOTS) console.log(shown.join('\n'));
    check('search results show versions', shown.length >= 3 && shown.every((t) => /^[\w. ]+ (?:~?[\d.–]+ → )?~?\d[\d.]*$/.test(t)), shown.join(' | '));
    check('one line per result', await page.evaluate(() => [...document.querySelectorAll('ytd-video-renderer')].every((e) => e.querySelectorAll('[data-still-works-hint]').length <= 1)));
    await shot(page, 'search');
    // A new search in the same page. YouTube keeps old results in the page for a while, hidden, so only visible ones count.
    await page.locator('input[name="search_query"]').fill('sourdough bread recipe');
    await page.keyboard.press('Enter');
    await page.waitForURL(/sourdough/);
    await page.waitForTimeout(4500);
    check('results about something else show nothing', (await hints(page).count()) === 0, (await hints(page).allInnerTexts()).join(' | '));
  }),
  scenario('options', async () => {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/options.html`);
    await page.locator('#on-react').uncheck();
    const give = (name, content) => page.locator('#project').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(content) });
    await give('package.json', JSON.stringify({ dependencies: { react: '^18.2.0', next: '14.1.0' }, devDependencies: { tailwindcss: 'workspace:*' } }));
    await page.locator('#project-result li').nth(2).waitFor();
    check('package.json sets the versions', (await page.locator('#version-react').inputValue()) === '18' && (await page.locator('#version-nextjs').inputValue()) === '14' && await page.locator('#on-react').isChecked());
    check('an unreadable version is reported, not guessed', /Tailwind CSS: the version “workspace:\*” could not be read/.test(await text(page.locator('#project-result'))));
    const saved = await page.evaluate(() => chrome.storage.local.get('settings').then((s) => s.settings.versions));
    check('the versions are saved', saved.react === '18' && saved.nextjs === '14', JSON.stringify(saved));
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/options.png`, fullPage: true });
    await give('requirements.txt', 'Django>=4.2,<5.0\npandas==2.1.3\nnumpy==1.26.2\n');
    await page.locator('#project-result li', { hasText: 'Django' }).waitFor();
    check('requirements.txt sets the versions too', (await page.locator('#version-django').inputValue()) === '4.2' && (await page.locator('#version-pandas').inputValue()) === '2.1' && (await page.locator('#version-react').inputValue()) === '18', await text(page.locator('#project-result')));
    await give('package.json', '<b>no</b>');
    await page.locator('#project-result li.bad').waitFor();
    check('another file changes nothing', (await page.locator('#version-react').inputValue()) === '18');
    await page.evaluate(() => chrome.storage.local.clear());
  }),
]);

await scenario('video without a badge', async () => {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/watch?v=jNQXAC9IVRw', { waitUntil: 'domcontentloaded' });
  await page.locator('ytd-watch-metadata h1').first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500);
  const floating = page.locator('[data-still-works][data-float]');
  check('a video about something else gets no badge', (await page.locator('ytd-watch-metadata button.badge').count()) === 0);
  await clickIcon(page);
  await floating.waitFor({ timeout: 6000 });
  check('the icon says why there is no badge', /not recognised as a tutorial/.test(await text(floating.locator('section.panel'))));
  await floating.locator('#pick').selectOption('node');
  await page.locator('ytd-watch-metadata button.badge:not(.busy)').waitFor({ timeout: 20000 });
  check('a chosen application is checked anyway', /Node\.js/.test(await text(page.locator('ytd-watch-metadata button.badge'))) && (await floating.count()) === 0);
  await page.close();
});
await scenario('several applications', async () => {
  const url = 'https://blog.example.org/small-shop';
  await context.route(url, (route) => route.fulfill({ contentType: 'text/html', body: fs.readFileSync('tests/browser/stack.html', 'utf8') }));
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://blog.example.org' });
  const page = await context.newPage();
  await page.goto(url);
  await clickIcon(page);
  const panel = page.locator('[data-still-works][data-float] section.panel');
  await panel.waitFor({ timeout: 6000 });
  const shown = await text(panel);
  check('one article is checked on three applications', /Also uses React Router ~5 → 8/.test(shown) && /Also uses Tailwind CSS ~2 → 4/.test(shown), shown.slice(0, 400));
  check('the badge names the main one and counts the others', /React 17 → 19, 2 more/.test(await text(page.locator('[data-still-works] button.badge'))), await text(page.locator('[data-still-works] button.badge')));
  const example = panel.locator('details').first();
  check('code is closed at first', !(await example.locator('pre').first().isVisible()));
  await example.locator('summary').focus();
  await page.keyboard.press('Enter');
  await example.getByRole('button', { name: 'Copy' }).click();
  await example.getByRole('button', { name: 'Copied' }).waitFor({ timeout: 2000 });
  check('the new code can be copied', /createRoot\(document\.getElementById\('root'\)\)/.test(await page.evaluate(() => navigator.clipboard.readText())));
  await shot(page, 'stack');
});
await close();
console.log(failed ? `${failed} checks failed.` : 'All new checks passed.');
process.exit(failed ? 1 : 0);
