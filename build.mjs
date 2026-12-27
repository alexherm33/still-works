// Bundles the extension into dist/extension and the website into dist/website. Add --watch to rebuild on change.
import { build, context } from 'esbuild';
import fs from 'node:fs';
import { PACKS } from './src/data.ts';
import { appPages, ROBOTS, sitemap } from './website/app-pages.ts';

// Counts the visits, at dash.cloudflare.com under Web analytics. Only doesitstillwork.eu is counted. website/policies.html says what this sends, so change that too.
const COUNTER = `<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "7e01195fd1a84c478e33f53204097945"}'></script>\n`;
const counted = (html) => html.replace('</body>', () => `${COUNTER}</body>`);

const watch = process.argv.includes('--watch');
const common = { bundle: true, target: 'chrome116', format: 'iife', legalComments: 'none', logLevel: 'warning' };

fs.rmSync('dist', { recursive: true, force: true });
const out = 'dist/extension';
fs.mkdirSync(`${out}/icons`, { recursive: true });
fs.copyFileSync('manifest.json', `${out}/manifest.json`);
fs.copyFileSync('src/options/options.html', `${out}/options.html`);
fs.copyFileSync('src/options/options.css', `${out}/options.css`);
for (const size of [16, 48, 128]) fs.copyFileSync(`icons/${size}.png`, `${out}/icons/${size}.png`);

const jobs = [{
  ...common, outdir: out,
  entryPoints: { content: 'src/content.ts', posts: 'src/posts.ts', page: 'src/page.ts', 'page-bridge': 'src/youtube/page-bridge.ts', background: 'src/background.ts', options: 'src/options/options.ts' },
}];
if (fs.existsSync('website/site.ts')) {
  fs.mkdirSync('dist/website', { recursive: true });
  for (const file of ['site.css', 'favicon.svg']) fs.copyFileSync(`website/${file}`, `dist/website/${file}`);
  for (const file of ['index.html', 'policies.html']) fs.writeFileSync(`dist/website/${file}`, counted(fs.readFileSync(`website/${file}`, 'utf8')));
  // A page for every application, and what search engines need to find them.
  const footer = /<footer>[\s\S]*<\/footer>/.exec(fs.readFileSync('website/policies.html', 'utf8'))[0].replaceAll('href="#', 'href="policies.html#');
  const pages = appPages(PACKS, footer);
  for (const { file, html } of pages) fs.writeFileSync(`dist/website/${file}`, counted(html));
  fs.writeFileSync('dist/website/sitemap.xml', sitemap(pages));
  fs.writeFileSync('dist/website/robots.txt', ROBOTS);
  fs.cpSync('website/fonts', 'dist/website/fonts', { recursive: true });
  // The page does not play these: lesson-wide.mp4 is only used to make lesson-desk.mp4, and the other two films are always shown as a close-up.
  fs.cpSync('website/media', 'dist/website/media', { recursive: true, filter: (file) => !/\.json$|(lesson|answers|article)-wide\.mp4$/.test(file) });
  jobs.push({ ...common, minify: true, target: 'es2022', outdir: 'dist/website', entryPoints: { site: 'website/site.ts' } });
}
for (const job of jobs) {
  if (watch) await (await context(job)).watch(); else await build(job);
}
console.log(watch ? 'Watching for changes…' : 'Built dist/extension' + (jobs[1] ? ' and dist/website' : ''));
