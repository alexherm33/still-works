// Checks the extension outside YouTube: one live Stack Overflow question, live articles, and copies of the page structure of Stack Overflow and Reddit.
// npm run build && node tests/browser/sites.mjs   (SHOTS=folder saves screenshots)
import fs from 'node:fs';
import { launch } from './lib.mjs';
import { answer, questionPage } from './stackoverflow.mjs';

setTimeout(() => { console.log('Stopped: took longer than 60 seconds.'); process.exit(2); }, 60_000).unref();
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `  (${detail})`}`); };
const text = async (locator) => (await locator.innerText()).replace(/\s+/g, ' ');
const scenario = (name, run) => run().catch((e) => check(name, false, e.message.split('\n')[0]));
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };

const { context, close, clickIcon } = await launch();
const badges = (page) => page.locator('[data-still-works] button.badge');
const floating = (page) => page.locator('[data-still-works][data-float]');
const open = async (url) => { const page = await context.newPage(); await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 }); return page; };

await Promise.all([
  scenario('Stack Overflow', async () => {
    const page = await open('https://stackoverflow.com/questions/71668256/deprecation-notice-reactdom-render-is-no-longer-supported-in-react-18');
    // Stack Overflow sometimes asks automated browsers to prove they are human. That is its choice, so the check is skipped then.
    if (!(await page.locator('.answer').first().waitFor({ timeout: 8000 }).then(() => true, () => false))) { console.log(`skip Stack Overflow: no answers shown to an automated browser ("${await page.title()}")`); return; }
    await badges(page).first().waitFor({ timeout: 10000 });
    const answers = await page.locator('.answer').count();
    check('every Stack Overflow answer gets one badge', (await badges(page).count()) === answers, `${await badges(page).count()} for ${answers}`);
    const all = (await badges(page).allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
    check('the badge compares with React 19', all.every((t) => /React .+ → 19|React 19/.test(t)), all.join(' | '));
    if (process.env.SHOTS) console.log(all.join('\n'));
    await badges(page).first().click();
    check('its panel uses the word answer', /answer/i.test(await text(page.locator('[data-still-works] section.panel').first())));
    await shot(page, 'stackoverflow');
  }),
  scenario('Reddit copy', async () => {
    const url = 'https://www.reddit.com/r/reactjs/comments/test1/how_i_set_up_my_react_apps/';
    await context.route(url, (route) => route.fulfill({ contentType: 'text/html', body: fs.readFileSync('tests/browser/reddit.html', 'utf8') }));
    const page = await open(url);
    await badges(page).first().waitFor({ timeout: 10000 });
    await page.waitForTimeout(1200);
    const all = await badges(page).allInnerTexts();
    check('Reddit: the post and the one outdated reply get a badge', all.length === 2, all.join(' | '));
    check('Reddit: dark page gives a dark badge', await page.locator('[data-still-works]').first().evaluate((e) => e.hasAttribute('data-dark')));
    await badges(page).first().click();
    const panel = await text(page.locator('[data-still-works] section.panel').first());
    check('Reddit: replies are used as evidence', /u\/reader1/.test(panel), panel.slice(0, 300));
    await page.locator('[data-still-works] .spot').first().click();
    check('Reddit: a passage can be clicked', await page.locator('[data-still-works] section.panel').first().isVisible());
    await shot(page, 'reddit');
  }),
]);

// Copies of Stack Overflow, because the real one often refuses automated browsers.
const question = async (n, options) => {
  const url = `https://stackoverflow.com/questions/${n}/first-component`;
  await context.route(url, (route) => route.fulfill({ contentType: 'text/html', body: questionPage(options) }));
  return open(url);
};
await Promise.all([['copy', 1, {}], ['copy with another layout', 2, { layout: 'other' }], ['copy with late answers', 3, { late: true }]].map(([name, n, options]) => scenario(`Stack Overflow ${name}`, async () => {
  const page = await question(n, options);
  await badges(page).nth(1).waitFor({ timeout: 10000 });
  const all = (await badges(page).allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
  check(`Stack Overflow ${name}: each answer has its own verdict and date`, all.length === 2 && /changed|outdated/i.test(all[0]) && /16\.8 → 19/.test(all[0]) && /Still works/i.test(all[1]), all.join(' | '));
  await badges(page).first().click();
  const panel = await text(page.locator('[data-still-works] section.panel').first());
  check(`Stack Overflow ${name}: the panel names the change`, /createRoot/.test(panel), panel.slice(0, 300));
  const search = page.locator('[data-still-works] .next').first();
  const words = /“(.+)”/.exec(await text(search))?.[1] ?? '';
  check(`Stack Overflow ${name}: a link to newer tutorials opens a search with the words beside it`, /^React 19 /.test(words) && await search.locator('a').getAttribute('href') === `https://www.youtube.com/results?search_query=${encodeURIComponent(words)}`, await text(search));
  if (options.layout !== 'other') check(`Stack Overflow ${name}: the comment is used`, /reader1/.test(panel), panel.slice(0, 300));
  await shot(page, `so-${n}`);
})));


// Languages and databases. Tags, answers, and what each badge should say.
const LANGUAGES = [
  ['javascript', { tags: ['javascript', 'string'], title: 'How do I cut the end off a text?', answers: [answer(1, 2010, 'Take the part you want and press the key to test it:', 'if (event.keyCode === 13) text = text.substr(0, 5);'), answer(2, 2021, 'Use slice, it also counts from the end:', 'text = text.slice(0, -3);')] }, [/Still works JavaScript, 2 outdated/, /^Still works JavaScript$/], /slice|substring/],
  ['html', { tags: ['html'], title: 'How do I put a title in the middle?', answers: [answer(1, 2009, 'Put it in a center element:', '&lt;center&gt;&lt;h1&gt;Hello&lt;/h1&gt;&lt;/center&gt;')] }, [/HTML, 1 outdated/], /text-align/],
  ['mysql', { tags: ['mysql', 'sql'], title: 'How do I add a user for one database?', answers: [answer(1, 2014, 'Make the user and give the rights in one line:', 'GRANT ALL ON shop.* TO \'anna\'@\'localhost\' IDENTIFIED BY \'secret\';')] }, [/(changed|outdated).*MySQL ~?5\.6 → 9\.7/], /CREATE USER/],
  ['typescript', { tags: ['typescript', 'tsconfig'], title: 'Which options do I need in tsconfig.json?', answers: [answer(1, 2018, 'These are enough to start with:', '"target": "ES5", "moduleResolution": "node"')] }, [/(changed|outdated).*TypeScript ~?[23]\.\d → /], /bundler|nodenext/i],
];
await Promise.all(LANGUAGES.map(([name, options, expected, inPanel], i) => scenario(`Stack Overflow ${name}`, async () => {
  const page = await question(10 + i, options);
  await badges(page).nth(expected.length - 1).waitFor({ timeout: 10000 });
  const all = (await badges(page).allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
  check(`${name}: the badge says what it should`, all.length === expected.length && expected.every((e, n) => e.test(all[n])), all.join(' | '));
  await badges(page).first().click();
  const panel = await text(page.locator('[data-still-works] section.panel').first());
  check(`${name}: the panel says what to use now`, inPanel.test(panel), panel.slice(0, 400));
  await shot(page, `lang-${name}`);
})));

// The icon belongs to the tab in front, so these run one after another.
await scenario('Stack Overflow without a badge', async () => {
  const tabs = context.pages().length;
  const page = await question(4, { tags: ['php', 'laravel'] });
  await page.waitForTimeout(800);
  check('a question about something else gets no badge', (await badges(page).count()) === 0);
  await clickIcon(page);
  await floating(page).waitFor({ timeout: 6000 });
  const said = await text(floating(page).locator('section.panel'));
  check('the icon says why there is no badge', /php, laravel\. There is no list of changes/.test(said), said);
  check('the options page stays closed', context.pages().length === tabs + 1, `${context.pages().length - tabs} new tabs`);
  await shot(page, 'so-why');
  await page.keyboard.press('Escape');
  check('Escape closes the explanation', (await floating(page).count()) === 0);
  await clickIcon(page);
  await floating(page).locator('#pick').selectOption('react');
  await badges(page).nth(1).waitFor({ timeout: 6000 });
  check('after choosing React every answer gets a badge', (await badges(page).count()) === 2 && (await floating(page).count()) === 0);
  check('and the first one opens', await page.locator('[data-still-works] section.panel').first().isVisible());
  await shot(page, 'so-chosen');
});
await scenario('Stack Overflow with only SQL', async () => {
  const page = await question(5, { tags: ['sql', 'join'], title: 'How do I join two tables?', answers: [answer(1, 2015, 'Join them on the shared column:', 'SELECT * FROM a JOIN b ON a.id = b.a_id')] });
  await page.waitForTimeout(800);
  check('a question about SQL in general gets no badge', (await badges(page).count()) === 0);
  await clickIcon(page);
  await floating(page).waitFor({ timeout: 6000 });
  const said = await text(floating(page).locator('section.panel'));
  check('the icon asks which database', /about SQL, which is different in every database.*MySQL, PostgreSQL, SQL Server/.test(said), said);
  await shot(page, 'so-sql');
  await floating(page).locator('#pick').selectOption('postgresql');
  await badges(page).first().waitFor({ timeout: 6000 });
  check('after choosing PostgreSQL the answer gets a badge', /PostgreSQL/.test(await text(badges(page).first())), await text(badges(page).first()));
});
await scenario('Stack Overflow without answers', async () => {
  const url = 'https://stackoverflow.com/questions/5/nothing-yet';
  await context.route(url, (route) => route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><title>python - Nothing yet - Stack Overflow</title><h1>Nothing yet</h1>' }));
  const page = await open(url);
  await clickIcon(page);
  await floating(page).waitFor({ timeout: 6000 });
  const said = await text(floating(page).locator('section.panel'));
  check('a question without answers is explained', /No answers were found/.test(said), said);
  check('and offers no useless choice', (await floating(page).locator('#pick').count()) === 0);
  await shot(page, 'so-none');
});
const articles = [
  ['freeCodeCamp', 'https://www.freecodecamp.org/news/react-router-tutorial/', /React Router/],
  ['DigitalOcean', 'https://www.digitalocean.com/community/tutorials/how-to-install-python-3-and-set-up-a-programming-environment-on-an-ubuntu-20-04-server', /Python/],
  ['Exceljet', 'https://exceljet.net/articles/dynamic-array-formulas-in-excel', /Excel/],
];
const opened = await Promise.all(articles.map(([, url]) => open(url).catch(() => null)));
for (const [i, [name, , app]] of articles.entries()) {
  await scenario(name, async () => {
    const page = opened[i];
    if (!page) throw new Error('page did not open');
    check(`${name}: nothing happens before the click`, (await floating(page).count()) === 0);
    await clickIcon(page);
    await floating(page).waitFor({ timeout: 6000 });
    const shown = await text(floating(page).locator('button.badge'));
    check(`${name}: click gives a verdict`, app.test(shown), shown);
    if (process.env.SHOTS) console.log(`${name}: ${shown}\n   ${(await text(floating(page).locator('section.panel'))).slice(0, 700)}`);
    await shot(page, name);
  });
}
await scenario('picker and closing', async () => {
  const page = opened[1];
  await page.bringToFront();
  await floating(page).locator('#pick').selectOption('node');
  check('another application can be chosen', /Node\.js/.test(await text(floating(page).locator('button.badge'))));
  await page.keyboard.press('Escape');
  check('Escape closes it', (await floating(page).count()) === 0);
  await clickIcon(page);
  await floating(page).waitFor({ timeout: 6000 });
  await clickIcon(page);
  check('a second click closes it', await floating(page).waitFor({ state: 'detached', timeout: 4000 }).then(() => true, () => false));
});
await scenario('strict styles', async () => {
  const url = 'https://blog.example.org/tailwind-setup';
  await context.route(url, (route) => route.fulfill({ contentType: 'text/html', body: fs.readFileSync('tests/browser/article.html', 'utf8') }));
  const page = await open(url);
  await clickIcon(page);
  await floating(page).waitFor({ timeout: 6000 });
  const look = await floating(page).evaluate((e) => { const s = getComputedStyle(e); return [s.fontSize, s.paddingLeft, getComputedStyle(e.shadowRoot.querySelector('.panel')).fontSize].join(' '); });
  check('the website cannot change how the panel looks', look === '14px 14px 14px', look);
  check('highlighted code keeps its spaces', /npx tailwindcss init npm run dev/.test(await text(floating(page).locator('section.panel'))));
  await shot(page, 'strict');
});
await scenario('unrelated page', async () => {
  const page = await open('https://example.com/');
  await clickIcon(page);
  await floating(page).waitFor({ timeout: 6000 });
  check('an unrelated page gets a question, not a verdict', !(await floating(page).locator('button.badge').isVisible()) && /not clear which|no readable text/i.test(await text(floating(page).locator('section.panel'))));
});
await close();
console.log(failed ? `${failed} checks failed.` : 'All site checks passed.');
process.exit(failed ? 1 : 0);
