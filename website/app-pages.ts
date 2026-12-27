/** One page per application with its whole change list, for people who search for something that changed. Made while building, so search engines and visitors without JavaScript can read them. */
import type { AppPack, Change } from '../src/core/types.ts';
import { fullName, monthOf, releaseDate, versionIndex, versionLabel } from '../src/core/versions.ts';
import { DIAMOND } from '../src/ui/marks.ts';
import { kindLabels, kindOf, KINDS, PLUS, type Kind } from './kinds.ts';

export const SITE = 'https://doesitstillwork.eu/';
export const STORE = 'https://chromewebstore.google.com/detail/jpdeifekajlklmojembghoneedaoacod';
export interface AppPage { id: string; file: string; title: string; description: string; checked: string; html: string }

const OFFICE = ['excel', 'word', 'powerpoint', 'outlook', 'teams', 'google-sheets', 'google-docs', 'notion'];
const esc = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const day = (iso: string) => `${Number(iso.slice(8, 10))} ${monthOf(iso)}`;
/** "React Router" is at react-router.html. */
export const fileOf = ({ app }: AppPack): string => `${app.name.toLowerCase().replace(/\./g, '').replace(/[^a-z0-9]+/g, '-')}.html`;

const MARKS: Record<Kind, string> = {
  breaking: `<path d="${DIAMOND}" class="fill"/>`,
  moved: `<path d="${DIAMOND}" class="line"/><path d="M7 1.2V12.8L1.2 7Z" class="fill"/>`,
  minor: `<path d="${DIAMOND}" class="line"/>`,
  new: `<path d="${PLUS}" class="line"/>`,
};
const mark = (kind: Kind) => `<svg viewBox="0 0 14 14" width="11" height="11" aria-hidden="true" class="mark">${MARKS[kind]}</svg>`;

/** What the page is called, and its first sentence. */
function words({ app, changes }: AppPack): { title: string; lead: string } {
  const many = `${changes.length} things`;
  if (app.living) return { title: `Outdated ${app.name} and what to use now`, lead: `Browsers keep running most old ${app.name}, so an older tutorial often still works. These ${many} are outdated, with what you use now.` };
  const places = changes.map((c) => versionIndex(app, c.version));
  const [first, last] = [Math.min(...places), Math.max(...places, versionIndex(app, app.latestStable))];
  if (app.continuous) return { title: `${app.name} changes since ${releaseDate(app, app.releases[first]![0]).slice(0, 4)}`, lead: `${app.name} updates itself, so an older tutorial can show menus and names that are gone. These ${many} changed, with what you use now.` };
  const [from, to] = [app.releases[Math.max(0, first - 1)]![0], app.releases[last]![0]];
  const year = /^\d{4}$/.test(versionLabel(app, from));
  const goal = to === app.rolling ? app.rollingLabel ?? versionLabel(app, to) : fullName(app, to).startsWith(app.name) ? versionLabel(app, to) : `the ${fullName(app, to)}`;
  return { title: `${app.name} changes from ${year ? '' : 'version '}${versionLabel(app, from)} to ${goal}`, lead: `Are you following an older ${app.name} tutorial? These ${many} changed after ${fullName(app, from)}, with what you use now.` };
}

function item(change: Change, code: boolean, labels: Record<Kind, string>): string {
  const name = (text: string) => (code ? `<code>${esc(text)}</code>` : esc(text));
  const { example } = change;
  const kind = kindOf(change);
  // Something new did not remove the older way, so that is not crossed out.
  const [old, then] = kind === 'new' ? [`<span class="was">${name(change.old)}</span>`, 'can now also be'] : [`<del>${name(change.old)}</del>`, 'is now'];
  const sample = example && `<details><summary>Show ${example.before ? 'old and new' : 'the new'} code</summary>${example.before ? `<p>Old</p><pre>${esc(example.before)}</pre><p>New</p>` : ''}<pre>${esc(example.after)}</pre></details>`;
  return `<li id="${esc(change.id)}"><h3>${mark(kind)}<span><span class="hidden">${labels[kind]}: </span>${old} <span class="hidden">${then}</span><span aria-hidden="true">→</span> ${name(change.new)}</span></h3>
<div><p>${esc(change.change)}</p><p class="more"><span>${esc(change.area)}</span> <a href="${esc(change.source)}" aria-label="Official source: ${esc(change.change)}">Official source</a></p>${sample ?? ''}</div></li>`;
}

/** `footer` is the one of the other pages. */
export function appPages(packs: AppPack[], footer: string): AppPage[] {
  return packs.map((pack) => {
    const { app, changes } = pack;
    const { title, lead } = words(pack);
    const labels = kindLabels(app);
    const file = fileOf(pack);
    const versions = [...new Set(changes.map((c) => c.version))].sort((a, b) => versionIndex(app, b) - versionIndex(app, a));
    // As many examples as fit in the two lines that Google shows.
    let description = `${changes.length} checked changes in ${app.name}`;
    const samples = changes.filter((c) => kindOf(c) !== 'new').sort((a, b) => KINDS.indexOf(kindOf(a)) - KINDS.indexOf(kindOf(b))).map((c) => `${c.old} → ${c.new}`).filter((s) => s.length < 48);
    const end = '. Each with the official source.';
    let shown = '';
    for (const sample of samples) if (`${description}, such as ${shown}, ${sample}${end}`.length <= 158) shown += `${shown ? ', ' : ''}${sample}`;
    description += `${shown ? `, such as ${shown}` : ''}${end}`;
    const others = (office: boolean) => packs.filter((p) => p !== pack && OFFICE.includes(p.app.id) === office).map((p) => `<li><a href="${fileOf(p)}">${esc(p.app.name)}</a></li>`).join('');
    const path = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Still Works?', item: SITE }, { '@type': 'ListItem', position: 2, name: app.name }] };
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | Still Works?</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}media/lesson-wide.webp">
<meta property="og:url" content="${SITE}${file}">
<meta property="og:type" content="article">
<link rel="canonical" href="${SITE}${file}">
<meta name="author" content="Tenvane">
<meta name="theme-color" content="#000000">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="site.css">
<script type="application/ld+json">${JSON.stringify(path).replace(/</g, '\\u003c')}</script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <a class="name" href="index.html"><img src="favicon.svg" alt="" width="22" height="22">Still Works?</a>
  <nav aria-label="Website">
    <a href="index.html#demo">Try it</a>
    <a href="index.html#apps">All apps</a>
    <a href="${STORE}">Add to Chrome</a>
  </nav>
</header>

<main id="main" class="list">
  <section class="opening">
    <h1>${esc(title)}</h1>
    <p>${esc(lead)}</p>
    <p class="note">Checked on the official pages on <time datetime="${app.checked}">${day(app.checked)}</time>.</p>
  </section>

  <div class="versions">
    <ul class="key">${KINDS.map((kind) => [kind, changes.filter((c) => kindOf(c) === kind).length] as const).filter(([, n]) => n).map(([kind, n]) => `<li>${mark(kind)}<span>${labels[kind]} (${n})</span></li>`).join('')}</ul>
${versions.map((v) => `    <section class="release"><h2>${app.living ? 'Outdated now' : `<span class="hidden">${esc(app.name)} </span>${esc(versionLabel(app, v))}`}${app.living || app.continuous || v === app.rolling || !releaseDate(app, v) ? '' : ` <small>${monthOf(releaseDate(app, v))}</small>`}</h2>
<ul>${changes.filter((c) => c.version === v).map((c) => item(c, Boolean(app.codeNames), labels)).join('\n')}</ul></section>`).join('\n')}
  </div>

  <section class="known">
    <h2>Which of these are in your tutorial?</h2>
    <div class="lead">
      <p>Still Works? is a free Chrome extension that looks for these changes in the video, article or answer you have open. <a href="index.html#demo">Paste a piece of a tutorial to try it</a> without installing anything.</p>
      <a class="button" href="${STORE}">Add to Chrome</a>
    </div>
    <div class="families">
      <h3>Coding, databases and 3D</h3><div><ul class="names">${others(false)}</ul></div>
      <h3>Office</h3><div><ul class="names">${others(true)}</ul></div>
    </div>
  </section>
</main>

${footer}
</body>
</html>
`;
    return { id: app.id, file, title, description, checked: app.checked, html };
  });
}

export function sitemap(pages: AppPage[]): string {
  const all: [string, string][] = [['', ''], ...pages.map((p): [string, string] => [p.file, p.checked])];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${all.map(([file, date]) => `  <url><loc>${SITE}${file}</loc>${date && `<lastmod>${date}</lastmod>`}</url>`).join('\n')}\n</urlset>\n`;
}
export const ROBOTS = `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`;
