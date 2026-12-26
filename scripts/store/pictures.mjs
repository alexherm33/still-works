// Makes the pictures for the Chrome Web Store with the real extension: npm run store:pictures
// Five screenshots of 1280 x 800 and two promotional pictures. ONLY=answer,small makes only those. The results go to store/ and belong in Git.
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { lessonPage, questionPage, searchPage } from '../media/pages.mjs';
import { studio } from '../media/studio.mjs';

const OUT = 'store';
const only = process.env.ONLY?.split(',');
const wanted = (name) => !only || only.includes(name);
/** The store shows screenshots at half their size, so the extension is enlarged until its letters are still readable then. At this size the panel is exactly as wide as the page. */
const ZOOM = 16 / 9;
const BAND = 128;
const PAGE = { width: 1280 / ZOOM, height: (800 - BAND) / ZOOM };
const data = (file, type) => `data:${type};base64,${fs.readFileSync(file).toString('base64')}`;
const FONT = data('website/fonts/archivo.woff2', 'font/woff2');
const LOGO = data('icons/icon.svg', 'image/svg+xml');

const video = (page) => ({ badge: page.locator('ytd-watch-metadata button.badge:not(.busy)'), panel: page.locator('ytd-watch-metadata section.panel') });
/** Scrolls until `spot` is `top` pixels below the top of the window. */
const bring = async (spot, top) => { await spot.evaluate((e, y) => window.scrollBy({ top: e.getBoundingClientRect().top - y, behavior: 'instant' }), top); };

/** The example pages are made for a high window. Here the video is lower, so the answer below it is in the picture too. */
const LOW = 'ytd-watch-flexy{grid-template-columns:1fr!important}#movie_player{height:154px!important}#movie_player .bar{background:#131413!important}#movie_player pre span:nth-child(n+5),#movie_player tr:nth-child(n+4){display:none}.stick{padding:12px 20px 6px!important}.stick h2{margin:0 0 3px!important}.stick li{padding:2px 10px!important}';
/** Shorter than in the film, so both answers fit in one picture. */
const ANSWERS = [
  { id: 101, votes: 214, at: '2019-03-04 10:00:00Z', shown: 'Answered on 4 March 2019', html: '<p>Call <code>ReactDOM.render</code> once, in index.js:</p><pre><code>import ReactDOM from "react-dom";\nReactDOM.render(&lt;App /&gt;, document.getElementById("root"));</code></pre>' },
  { id: 102, votes: 96, at: '2024-06-01 10:00:00Z', shown: 'Answered on 1 June 2024', html: '<p>With React 19 you make a root first, and then render into it:</p><pre><code>import { createRoot } from "react-dom/client";\ncreateRoot(document.getElementById("root")).render(&lt;App /&gt;);</code></pre>' },
];

const shots = {
  answer: {
    says: 'Does this tutorial still work in your version?',
    async take({ open }) {
      const page = await open('https://www.youtube.com/watch?v=router', lessonPage('router'));
      await page.addStyleTag({ content: LOW });
      const { badge } = video(page);
      await badge.waitFor();
      await badge.click();
      return page;
    },
  },
  step: {
    says: 'See what changed and copy the new code',
    async take({ open }) {
      const page = await open('https://www.youtube.com/watch?v=router', lessonPage('router'));
      // The video scrolls away, so the old and the new code are in the picture together.
      await page.addStyleTag({ content: `${LOW}.stick{position:static!important}` });
      const { badge, panel } = video(page);
      await badge.waitFor();
      await badge.click();
      const step = panel.locator('li', { hasText: 'useHistory' });
      await step.locator('summary').click();
      await bring(step, 14);
      return page;
    },
  },
  search: {
    says: 'See the version before you open a video',
    async take({ open }) {
      const page = await open('https://www.youtube.com/results?search_query=react+router+tutorial', searchPage());
      await page.addStyleTag({ content: 'ytd-search{padding-top:14px!important}.ask{margin-bottom:14px!important}ytd-video-renderer{grid-template-columns:220px 1fr!important;margin-bottom:10px!important}.thumb{height:92px!important}.thumb pre{margin:8px 12px!important;font-size:10px!important}' });
      await page.locator('[data-still-works-hint]').nth(2).waitFor();
      return page;
    },
  },
  answers: {
    says: 'Find the answer that still works',
    async take({ open }) {
      const page = await open('https://stackoverflow.com/questions/1/first-component', questionPage({ answers: ANSWERS }));
      await page.addStyleTag({ content: '.answer{padding:10px 0!important}.s-prose pre{margin:8px 0!important}.user-info{margin-top:4px!important}' });
      const badges = page.locator('[data-still-works] button.badge');
      await badges.nth(1).waitFor();
      await bring(badges.first(), 12);
      return page;
    },
  },
  office: {
    says: 'For office apps too, such as Excel and Word',
    async take({ open }) {
      const page = await open('https://www.youtube.com/watch?v=excel', lessonPage('excel'));
      await page.addStyleTag({ content: LOW });
      const { badge } = video(page);
      await badge.waitFor();
      await badge.click();
      return page;
    },
  },
};

const taken = {};
await Promise.all(Object.entries(shots).filter(([name]) => wanted(name)).map(([name, { take }]) => studio(PAGE, ZOOM, async (tools) => {
  const page = await take(tools);
  await page.mouse.move(2, 2);
  await page.waitForTimeout(400);
  taken[name] = (await page.screenshot({ animations: 'disabled', caret: 'initial' })).toString('base64');
})));

const STYLE = `@font-face{font-family:Archivo;src:url(${FONT}) format("woff2");font-weight:100 900;font-stretch:62% 125%}
*{box-sizing:border-box}body{margin:0;width:100vw;height:100vh;overflow:hidden;background:#000;color:#f2f3f1;font-family:Archivo}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const picture = async (name, width, height, body) => {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(body);
  await page.evaluate(() => Promise.all([document.fonts.load('600 40px Archivo'), document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  await page.evaluate(() => window.draw?.());
  await page.screenshot({ path: `${OUT}/${name}.png` });
  await page.close();
  console.log(`${name}: ${width} x ${height}, ${Math.round(fs.statSync(`${OUT}/${name}.png`).size / 1024)} kB`);
};

fs.mkdirSync(OUT, { recursive: true });
fs.copyFileSync('icons/128.png', `${OUT}/icon-128.png`);
await Promise.all(Object.entries(shots).map(([name, { says }], i) => taken[name] && picture(`screenshot-${i + 1}-${name}`, 1280, 800, `<!DOCTYPE html><meta charset="utf-8"><style>${STYLE}
header{display:flex;align-items:center;gap:20px;height:${BAND}px;padding:0 32px}
header img{width:60px}h1{margin:0;font-size:50px;line-height:1;font-weight:560;font-stretch:112%;letter-spacing:-.03em;white-space:nowrap}
.shot{display:block;width:1280px;height:${800 - BAND}px}</style>
<header><img src="${LOGO}" alt=""><h1>${says}</h1></header><img class="shot" src="data:image/png;base64,${taken[name]}" alt="">`)));

// The two promotional pictures: the logo on a wall of small lights, like the answer on the website. The store asks for pictures without text.
/** Runs in the page. Every light is a diamond; how large it is says how much of the logo is there. */
const wall = ({ width, height, pitch, size, x: middle, field }) => {
  const [canvas, plan] = [document.querySelector('canvas'), new OffscreenCanvas(width, height)];
  const [pen, draft] = [canvas.getContext('2d'), plan.getContext('2d', { willReadFrequently: true })];
  draft.setTransform(size / 128, 0, 0, size / 128, middle - size / 2, height / 2 - size / 2);
  draft.fill(new Path2D('M64 4 124 64 64 124 4 64Z'));
  draft.globalCompositeOperation = 'destination-out';
  draft.lineWidth = 15;
  draft.stroke(new Path2D('M38 65 56 83 90 46'));
  const { data } = draft.getImageData(0, 0, width, height);
  const half = pitch / 2;
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, width, height);
  for (let row = 0, y = 0; y <= height + half; row++, y += half) {
    for (let x = row % 2 ? half : 0; x <= width + half; x += pitch) {
      let [sum, n] = [0, 0];
      for (let b = -half + 1; b < half; b += 2) for (let a = -half + 1; a < half; a += 2) if (Math.abs(a) + Math.abs(b) < half) { n++; const [px, py] = [Math.round(x + a), Math.round(y + b)]; if (px >= 0 && py >= 0 && px < width && py < height) sum += data[(py * width + px) * 4 + 3] / 255; }
      const on = sum / n;
      // Around the logo the lights go out slowly, so the light seems to spread over the wall.
      const away = Math.max(0, (Math.abs(x - middle) + Math.abs(y - height / 2)) / (size / 2) - 1);
      const inside = Math.abs(x - middle) + Math.abs(y - height / 2) < size / 2 * 0.97;
      const glow = inside ? 0 : Math.max(0, 1 - away / field) ** 2;
      const r = half * (on > 0.12 ? 0.5 + 0.42 * on : 0.3 + 0.3 * glow);
      pen.globalAlpha = on > 0.12 ? 1 : 0.16 + 0.6 * glow;
      pen.fillStyle = '#ffc233';
      pen.beginPath();
      pen.moveTo(x, y - r); pen.lineTo(x + r, y); pen.lineTo(x, y + r); pen.lineTo(x - r, y);
      pen.fill();
    }
  }
};
await Promise.all([
  ['promo-small', { width: 440, height: 280, pitch: 14, size: 262, x: 220, field: 1.1 }],
  ['promo-marquee', { width: 1400, height: 560, pitch: 20, size: 520, x: 700, field: 1.9 }],
].filter(([name]) => wanted(name)).map(([name, look]) => picture(name, look.width, look.height, `<!DOCTYPE html><meta charset="utf-8"><style>${STYLE}canvas{display:block}</style><canvas width="${look.width}" height="${look.height}"></canvas><script>window.draw=()=>(${wall})(${JSON.stringify(look)})</script>`)));
await browser.close();
