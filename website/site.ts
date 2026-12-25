import { analyze } from '../src/core/analyze.ts';
import { changesBetween, findChangeIn } from '../src/core/match.ts';
import type { AppPack, Medium, VerdictKind } from '../src/core/types.ts';
import { versionIndex, versionLabel } from '../src/core/versions.ts';
import { PACKS, packById } from '../src/data.ts';
import { clock, h } from '../src/ui/dom.ts';
import { verdictMark } from '../src/ui/marks.ts';
import { View } from '../src/ui/view.ts';
import { EXAMPLES, type Example } from './examples.ts';
import { sides } from './depth.ts';
import './films.ts';

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const range = get<HTMLInputElement>('version');

/* ---------- the example ---------- */

const dark = matchMedia('(prefers-color-scheme: dark)');
const actions = {
  seek: (seconds: number) => {
    for (const li of get('lines').children) li.classList.toggle('now', (li as HTMLElement).dataset.start === String(seconds));
    get('lines').querySelector('.now')?.scrollIntoView({ block: 'nearest' });
  },
  openOptions: () => range.focus(),
  linkTo: (seconds: number) => `#line-${seconds}`,
};
let view: View;
/** The wording depends on the kind of tutorial, so every example gets its own panel. */
function newView(medium: Medium): void {
  view = new View(actions, medium);
  // On this page the panel is as wide as the film above it.
  view.host.shadowRoot!.append(h('style', {}, '.panel{max-width:none}'));
  get('view').replaceChildren(view.host);
  view.toggle(true);
  view.setDark(dark.matches);
}
dark.addEventListener('change', () => view.setDark(dark.matches));

/** The sizes in the panel are in pixels, so it is enlarged as much as the text around it. */
const enlarge = () => get('view').style.setProperty('zoom', String(parseFloat(getComputedStyle(document.documentElement).fontSize) / 16));
addEventListener('resize', enlarge);
enlarge();

const SAID: Record<Medium, string> = { video: 'What is said in the video', page: 'What the article says', answer: 'What the answer says', post: 'What the post says' };

let example: Example = EXAMPLES[0]!;
let pack: AppPack = packById(example.app)!;
let shown: string[] = [];

function load(next: Example): void {
  example = next;
  pack = packById(next.app)!;
  const { app } = pack;
  const start = versionIndex(app, example.from);
  shown = app.releases.slice(start).map(([v]) => v);
  const place = (i: number) => (i / (shown.length - 1)) * 100;

  const rail = h('div', { class: 'rail', 'aria-hidden': 'true' });
  rail.append(h('i', { class: 'floor' }));
  rail.append(h('span', { class: 'made', style: 'left:0' }, 'tutorial made'));
  const hits = changesBetween(pack, example.from, shown.at(-1)!).filter((c) => example.lines.some((l) => findChangeIn(c, l.text).length));
  const versions = [...new Set(hits.map((c) => c.version))];
  // Every release is a block. The ones with something from this tutorial are keyframes.
  get('timeline').style.setProperty('--count', String(shown.length));
  shown.forEach((v, i) => rail.append(h('div', { class: `release-block${i === 0 ? ' made-in' : ''}${versions.includes(v) ? ' frame' : ''}`, style: `left:${place(i)}%`, 'data-version': v }, h('b', {}, h('span', {}, v)), ...sides())));
  let last = -100;
  shown.forEach((v, i) => {
    const wanted = i === 0 || i === shown.length - 1 || versions.includes(v);
    if (!wanted || place(i) - last < 7 || (i !== shown.length - 1 && 100 - place(i) < 7)) return;
    last = place(i);
    rail.append(h('span', { class: 'num', style: `left:${place(i)}%` }, v));
  });
  get('timeline').querySelector('.rail')?.remove();
  get('timeline').prepend(rail);

  range.max = String(shown.length - 1);
  range.value = range.max;
  get('video-title').textContent = example.title;
  get('said').textContent = SAID[example.medium];
  newView(example.medium);
  update();
}

function update(): void {
  const version = shown[Number(range.value)]!;
  const label = `${pack.app.name} ${version}`;
  get('version-out').textContent = label;
  range.setAttribute('aria-valuetext', label);
  const analysis = analyze({
    pack, userVersion: version, comments: [], transcript: { state: 'ok', segments: example.lines },
    video: { id: 'example', medium: example.medium, title: example.title, description: '', tags: [], channel: '', category: '', published: '', lengthSeconds: 600 },
  });
  view.render(pack, analysis);
  for (const block of get('timeline').querySelectorAll<HTMLElement>('.release-block')) {
    block.classList.toggle('up', versionIndex(pack.app, block.dataset.version!) <= versionIndex(pack.app, version));
  }
  const active = analysis.matches.map((m) => m.change);
  get('lines').replaceChildren(...example.lines.map((line) => {
    const hit = active.flatMap((c) => (analysis.matches.find((m) => m.change === c)!.hits.some((x) => x.start === line.start) ? findChangeIn({ ...c, requires: undefined }, line.text) : []))[0];
    const words = hit ? [line.text.slice(0, hit.index), h('mark', {}, line.text.slice(hit.index, hit.index + hit.length)), line.text.slice(hit.index + hit.length)] : [line.text];
    const timed = example.medium === 'video';
    return h('li', { id: `line-${line.start}`, 'data-start': line.start, class: timed ? 'timed' : '' }, timed && h('time', {}, clock(line.start)), h('span', {}, ...words));
  }));
}

for (const [i, e] of EXAMPLES.entries()) {
  const input = h('input', { type: 'radio', name: 'example', checked: i === 0 });
  input.addEventListener('change', () => load(e));
  get('demo-apps').append(h('label', {}, input, e.name));
}
range.addEventListener('input', update);
load(example);

/* ---------- rules ---------- */

for (const th of document.querySelectorAll<HTMLElement>('[data-mark]')) th.prepend(verdictMark(th.dataset.mark as VerdictKind));

/* ---------- change list ---------- */

const FIRST = 4;
const CODING = ['react', 'react-router', 'nextjs', 'tailwind', 'typescript', 'javascript', 'html', 'css', 'python', 'node', 'vscode', 'mysql', 'postgresql', 'sql-server'];
const picker = get<HTMLSelectElement>('ledger-app');
const more = get<HTMLButtonElement>('more');
const GROUPS: [string, (p: AppPack) => boolean][] = [
  ['Coding and databases', ({ app }) => CODING.includes(app.id)],
  ['Office', ({ app }) => !CODING.includes(app.id) && !app.offByDefault],
  ['3D and games (off until you switch them on)', ({ app }) => Boolean(app.offByDefault)],
];
picker.append(...GROUPS.map(([label, belongs]) => h('optgroup', { label }, ...PACKS.filter(belongs).map(({ app, changes }) => h('option', { value: app.id }, `${app.name} (${changes.length})`)))));

function ledger(all: boolean): void {
  const { app, changes } = packById(picker.value)!;
  const versions = [...new Set(changes.map((c) => c.version))].sort((a, b) => versionIndex(app, b) - versionIndex(app, a));
  const heading = (v: string) => (app.living ? 'Outdated now' : versionLabel(app, v));
  get('ledger').replaceChildren(...versions.slice(0, all ? undefined : FIRST).map((v) => h('section', { class: 'release', 'aria-label': app.living ? `Outdated in ${app.name}` : `${app.name} ${versionLabel(app, v)}` },
    h('h3', {}, heading(v)),
    h('ul', {}, ...changes.filter((c) => c.version === v).map((c) => h('li', {}, h('span', { class: 'area' }, c.area), h('span', {}, c.change), h('a', { href: c.source, 'aria-label': `Source: ${c.change}` }, 'Source')))))));
  more.hidden = all || versions.length <= FIRST;
  more.textContent = `Show all ${changes.length} changes in ${app.name}`;
}
picker.addEventListener('change', () => ledger(false));
more.addEventListener('click', () => { ledger(true); get('ledger').children[FIRST]?.querySelector('a')?.focus(); });
ledger(false);
