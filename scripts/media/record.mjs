// Makes the films and pictures for the website with the real extension: npm run build && npm run media
// ONLY=lesson,answers,article,desk,pictures makes only those; desk belongs to lesson and is made again with it. The results go to website/media and belong in Git.
import fs from 'node:fs';
import { launch } from '../../tests/browser/lib.mjs';
import { Film, SHARPNESS, SIZES } from './camera.mjs';
import { atDesk } from './desk.mjs';
import { articlePage, lessonPage, questionPage, searchPage } from './pages.mjs';

const OUT = 'website/media';
const only = process.env.ONLY?.split(',');
const icon = fs.readFileSync('icons/128.png');
fs.mkdirSync(OUT, { recursive: true });
const kb = (b) => `${Math.round(b.length / 1024)} kB`;

/** A Chrome with the extension, and with our own pages at the addresses where the extension works. */
async function studio(viewport, run) {
  const chrome = await launch('dist/extension', { viewport, deviceScaleFactor: SHARPNESS, reducedMotion: 'reduce' });
  const { context } = chrome;
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // The options open by themselves after installing. Wait for that, or they take the place of the first page.
  for (let i = 0; i < 50 && !context.pages().some((p) => /options\.html/.test(p.url())); i++) await new Promise((r) => setTimeout(r, 100));
  for (const p of context.pages()) if (/options\.html/.test(p.url())) await p.close();
  const open = async (url, body) => {
    await context.route(url, (route) => route.fulfill({ contentType: 'text/html', body }));
    const page = await context.newPage();
    await page.goto(url);
    // Only the tab in front can be photographed.
    await page.bringToFront();
    return page;
  };
  try { return await run({ ...chrome, open }); } finally { await chrome.close(); }
}

const scenes = {
  /** A video: the badge, the panel, a jump to the step, and the new code. */
  async lesson({ open }, size) {
    const wide = size === 'wide';
    const page = await open('https://www.youtube.com/watch?v=router', lessonPage('router'));
    const film = new Film(page, size, 'A video lesson from 2020');
    const badge = page.locator('ytd-watch-metadata button.badge');
    const panel = page.locator('ytd-watch-metadata section.panel');
    const step = panel.locator('li', { hasText: 'useHistory' });
    // The video stays at the top while the page scrolls. Everything stops just below it, so no line is cut in half.
    const below = wide ? 264 : 238;
    await badge.waitFor();
    await film.photograph();
    film.chapter('It reads the transcript');
    film.hold(1.1);
    await page.locator('ytd-watch-metadata button.badge:not(.busy)').waitFor();
    await film.change(0.3);
    film.chapter('The answer appears');
    film.hold(0.9);
    await film.move(await film.spot(badge, -16));
    film.hold(0.35);
    await film.press();
    film.chapter('Open it to see why');
    film.hold(0.9);
    // The answer stays in view above its panel.
    await film.bring(badge, below + 6);
    film.hold(0.4);
    film.poster();
    film.hold(1.5);
    await film.wheel(wide ? 170 : 150);
    film.hold(0.9);
    await film.bring(step, below + 4);
    film.hold(0.35);
    await film.move(await film.spot(step.locator('a.time'), 16));
    await film.press();
    film.chapter('Jump to that moment');
    film.hold(1.7);
    await film.move(await film.spot(step.locator('summary'), -14));
    await film.press();
    film.chapter('Copy the new code');
    film.hold(0.7);
    const copy = step.locator('details[open] button');
    // The old and the new code fit below the video together.
    await film.bring(step.locator('summary'), below + 6);
    film.hold(0.6);
    await film.move(await film.spot(copy, -12));
    await film.press();
    film.hold(1.7);
    return film;
  },

  /** Two answers to the same question, five years apart. */
  async answers({ open }, size) {
    const wide = size === 'wide';
    const page = await open('https://stackoverflow.com/questions/1/first-component', questionPage());
    const film = new Film(page, size, 'A question with two answers');
    const badges = page.locator('[data-still-works] button.badge');
    await badges.nth(1).waitFor();
    await film.photograph();
    film.hold(1.3);
    await film.bring(badges.first(), 60);
    film.hold(0.4);
    await film.move(await film.spot(badges.first(), -14));
    film.hold(0.25);
    await film.press();
    film.hold(0.2);
    film.poster();
    film.hold(2.5);
    await film.press();
    film.hold(0.35);
    // Both answers are in view, with the verdict above each.
    await film.bring(badges.nth(1), 280);
    film.hold(0.3);
    await film.move(await film.spot(badges.nth(1), -14));
    film.hold(0.2);
    await film.press();
    film.hold(2.3);
    return film;
  },

  /** Any other page: a click on the icon, and then to the step in the text. */
  async article({ open, clickIcon }, size) {
    const wide = size === 'wide';
    const page = await open('https://example.com/blog/style-a-contact-form-with-tailwind-css', articlePage());
    const film = new Film(page, size, 'A blog article from 2021');
    const panel = page.locator('[data-float]');
    await film.photograph();
    film.hold(0.7);
    // Reading along first, and wondering whether this still works.
    await film.wheel(144);
    film.hold(0.8);
    await film.wheel(-144);
    film.hold(0.2);
    await film.move(film.icon);
    film.hold(0.15);
    await film.press(() => clickIcon(page));
    film.hold(0.5);
    film.poster();
    film.hold(1);
    // The wheel only turns the panel while the pointer is on it.
    await film.move({ x: film.stage.width - (wide ? 90 : 60), y: 360 });
    film.hold(0.7);
    const spot = panel.locator('.spot', { hasText: 'bg-opacity' }).first();
    const far = (await spot.boundingBox()).y - 430;
    await film.wheel(far * 0.55, { element: panel });
    film.hold(0.7);
    await film.wheel(far * 0.45, { element: panel });
    film.hold(0.45);
    await film.move(await film.spot(spot, wide ? -60 : -40));
    await film.press();
    // The outline around the step fades after a moment, but photographing takes longer than the film lasts.
    await page.evaluate(() => { for (const a of document.getAnimations()) a.pause(); });
    if (!wide) {
      // The panel covers a narrow page completely, so close it to see the step.
      film.hold(0.5);
      await film.bring(panel.locator('.bar'), 60, { element: panel });
      await film.move(await film.spot(panel.locator('.close'), 16));
      await film.press();
    }
    film.hold(2);
    return film;
  },
};

async function pictures() {
  await studio(SIZES.wide.page, async ({ open, context, extensionId, clickIcon }) => {
    const shot = async (page, name, clip) => {
      const { data } = await (await context.newCDPSession(page)).send('Page.captureScreenshot', { format: 'webp', quality: 88, clip: { ...clip, scale: 2 } });
      const b = Buffer.from(data, 'base64');
      fs.writeFileSync(`${OUT}/${name}.webp`, b);
      console.log(`${name}: ${kb(b)}`);
    };
    const search = await open('https://www.youtube.com/results?search_query=react+router+tutorial', searchPage());
    await search.locator('[data-still-works-hint]').nth(2).waitFor();
    await shot(search, 'search', { x: 0, y: 0, width: 680, height: 526 });

    const excel = await open('https://www.youtube.com/watch?v=excel', lessonPage('excel'));
    await excel.locator('ytd-watch-metadata button.badge:not(.busy)').waitFor();
    await excel.locator('ytd-watch-metadata button.badge').click();
    await excel.mouse.move(900, 540);
    await shot(excel, 'excel', { x: 0, y: 0, width: 680, height: 486 });

    const sql = await open('https://stackoverflow.com/questions/2/join-two-tables', questionPage({ title: 'How do I join two tables?', words: 'I have a table with customers and one with orders.', tags: ['sql', 'join'], answers: [{ id: 201, votes: 58, at: '2015-02-10 10:00:00Z', shown: 'Answered on 10 February 2015', html: '<p>Join them on the column they share:</p><pre><code>SELECT * FROM customers\nJOIN orders ON orders.customer_id = customers.id;</code></pre>' }] }));
    await sql.setViewportSize({ width: 820, height: 410 });
    await clickIcon(sql);
    await sql.locator('[data-float] section.panel').waitFor();
    await shot(sql, 'sql', { x: 0, y: 0, width: 820, height: 410 });

    const options = await context.newPage();
    await options.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await options.setViewportSize({ width: 640, height: 900 });
    await options.goto(`chrome-extension://${extensionId}/options.html`);
    await options.locator('#project').setInputFiles({ name: 'package.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ dependencies: { react: '^18.3.1', 'react-router-dom': '^6.22.0', next: '14.2.3' }, devDependencies: { tailwindcss: '^3.4.0', typescript: '~5.4.5' } })) });
    await options.locator('#project-result li').nth(4).waitFor();
    const top = (await options.locator('#project-help').boundingBox()).y - 50;
    const end = await options.locator('#project-result').boundingBox();
    await options.setViewportSize({ width: 640, height: Math.ceil(end.y + end.height + 40) });
    await shot(options, 'options', { x: 20, y: top, width: 600, height: end.y + end.height - top + 26 });
  });
}

const wanted = (name) => !only || only.includes(name);
const info = fs.existsSync(`${OUT}/films.json`) ? JSON.parse(fs.readFileSync(`${OUT}/films.json`, 'utf8')) : {};
await Promise.all([
  ...Object.entries(scenes).filter(([name]) => wanted(name)).flatMap(([name, scene]) => Object.entries(SIZES).map(([size, { page }]) => studio(page, async (tools) => {
    const film = await scene(tools, size);
    await film.close();
    if (process.env.PATHS) fs.writeFileSync(`${process.env.PATHS}/${name}-${size}.json`, JSON.stringify(film.frames.map((f) => [f.pointer.x, f.pointer.y, f.camera.x, f.camera.y, f.camera.zoom, f.picture])));
    const { film: file, poster } = await film.encode(tools.context, icon);
    fs.writeFileSync(`${OUT}/${name}-${size}.mp4`, file);
    fs.writeFileSync(`${OUT}/${name}-${size}.webp`, poster);
    info[name] = { ...info[name], [size]: { seconds: Number(film.seconds.toFixed(2)), chapters: film.chapters } };
    console.log(`${name} ${size}: ${film.seconds.toFixed(1)} s, ${film.pictures.length} photographs, ${kb(file)}, first picture ${kb(poster)}`);
  }))),
  ...(wanted('pictures') ? [pictures()] : []),
]);
if (wanted('lesson') || wanted('desk')) {
  const { film, poster, still } = await atDesk(fs.readFileSync(`${OUT}/lesson-wide.mp4`), info.lesson.wide.seconds);
  fs.writeFileSync(`${OUT}/lesson-desk.mp4`, film);
  fs.writeFileSync(`${OUT}/lesson-desk.webp`, poster);
  info.lesson.desk = still;
  console.log(`lesson at the desk: ${kb(film)}, first picture ${kb(poster)}`);
}
fs.writeFileSync(`${OUT}/films.json`, `${JSON.stringify(Object.fromEntries(Object.entries(info).sort()), null, 1)}\n`);
