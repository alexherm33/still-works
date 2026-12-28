import { analyze } from '../src/core/analyze.ts';
import { newerTutorial } from '../src/core/newer.ts';
import { analyzeOthers, overall } from '../src/core/report.ts';
import type { AppPack, Medium, Transcript, TutorialInfo, VerdictKind } from '../src/core/types.ts';
import { LABELS } from '../src/core/verdict.ts';
import { detectVersion, fullName, versionIndex, versionLabel } from '../src/core/versions.ts';
import { PACKS, packById } from '../src/data.ts';
import { clock, h, svg } from '../src/ui/dom.ts';
import { severityMark, verdictMark } from '../src/ui/marks.ts';
import { View } from '../src/ui/view.ts';
import { Board } from './board.ts';
import { EXAMPLES, type Example } from './examples.ts';
import { kindLabels, kindOf, KINDS, PLUS, type Kind } from './kinds.ts';
import { isLink, readPasted, recognize, transcriptOf } from './paste.ts';
import './films.ts';

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const range = get<HTMLInputElement>('version');

/* ---------- try it ---------- */

/** What is checked: one of the examples, or a text that someone pasted. */
interface Tutorial { pack: AppPack; info: TutorialInfo; transcript: Transcript; /** '' when unknown. */ from: string }

const actions = {
  seek: (seconds: number) => {
    for (const li of get('lines').children) li.classList.toggle('now', (li as HTMLElement).dataset.start === String(seconds));
    get('lines').querySelector('.now')?.scrollIntoView({ block: 'nearest' });
  },
  openOptions: () => (!get('scrub').hidden ? range : tutorial.from ? ownApp : ownYear).focus(),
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
  view.setDark(true);
}

/** The sizes in the panel are in pixels, so it is enlarged as much as the text around it. */
const enlarge = () => get('view').style.setProperty('zoom', String(parseFloat(getComputedStyle(document.documentElement).fontSize) / 16));
addEventListener('resize', enlarge);
enlarge();

const SAID: Record<Medium, string> = { video: 'What is said in the video', page: 'What the article says', answer: 'What the answer says', post: 'What the post says', text: 'Your text' };
/** Someone can use an older version than the one a pasted text was made for, so there are always a few to choose from. */
const LEAST = 6;

let tutorial: Tutorial;
let shown: string[] = [];

const check = (userVersion: string) => analyze({ pack: tutorial.pack, userVersion, comments: [], transcript: tutorial.transcript, video: tutorial.info });

const board = new Board(get('board'), get('answer'));
/** The answer in large letters. Its colour lights the section, and says the same as its words. */
function answer(kind: VerdictKind, origin = 0.5): void {
  get('demo').dataset.answer = kind;
  get('answer').textContent = LABELS[kind];
  board.show(kind, origin);
}

/** The stage at one version: everything up to it stands and is switched on. */
function stand(at: number, kind: VerdictKind): void {
  const place = shown.length > 1 ? at / (shown.length - 1) : 0.5;
  get('timeline').style.setProperty('--at', String(place));
  for (const part of get('timeline').querySelectorAll<HTMLElement>('[data-version]')) part.classList.toggle('up', shown.indexOf(part.dataset.version!) <= at);
  get('version-out').textContent = fullName(tutorial.pack.app, shown[at]!);
  answer(kind, place);
}

function show(next: Tutorial, version = ''): void {
  tutorial = next;
  const { pack: { app }, info, from } = next;
  const pasted = info.medium === 'text';
  // Without a version, or for an application that updates itself, there is nothing to drag to.
  const drag = from !== '' && !app.living && !app.continuous;
  get('scrub').hidden = !drag;
  const made = versionIndex(app, from);
  const start = pasted ? Math.max(0, Math.min(made, app.releases.length - LEAST)) : made;
  shown = drag ? app.releases.slice(start).map(([v]) => v) : [app.latestStable];
  if (drag) timeline(made - start);
  range.max = String(shown.length - 1);
  // Not always the last block: New Outlook comes after the Outlook that most tutorials are about.
  range.value = String(shown.includes(version) ? shown.indexOf(version) : shown.includes(app.latestStable) ? shown.indexOf(app.latestStable) : shown.length - 1);
  if (!pasted) get('video-title').textContent = info.title;
  get('said').textContent = SAID[info.medium!];
  update();
}

/** The four sides of a block. They are behind its front, so only the ones that are turned to you can be seen. */
const sides = () => ['l', 'r', 't', 'b'].map((s) => h('i', { class: `side side-${s}` }));

/** Every release is a block. The ones with something from this tutorial are keyframes. */
function timeline(made: number): void {
  const place = (i: number) => (i / (shown.length - 1)) * 100;
  const rail = h('div', { class: 'rail', 'aria-hidden': 'true' });
  const floor = h('i', { class: 'floor' });
  rail.append(floor);
  rail.append(h('span', { class: `made${place(made) > 50 ? ' before' : ''}`, style: `left:${place(made)}%` }, 'tutorial made'));
  const versions = new Set([shown.at(-1)!, ...(made ? [shown[0]!] : [])].flatMap((v) => check(v).matches.map((m) => m.change.version)));
  get('timeline').style.setProperty('--count', String(shown.length));
  get('timeline').classList.toggle('many', shown.length > 8);
  get('timeline').style.setProperty('--from', String(Math.max(0, made) / (shown.length - 1)));
  // What is switched on throws its light on the ground, and a line runs from the tutorial to you.
  floor.append(...shown.map((v, i) => h('i', { class: `pool${i === made ? ' made-in' : versions.has(v) ? ' frame' : ''}`, style: `left:${place(i)}%`, 'data-version': v })), h('i', { class: 'beam' }));
  shown.forEach((v, i) => rail.append(h('div', { class: `release-block${i === made ? ' made-in' : ''}${versions.has(v) && i !== made ? ' frame' : ''}`, style: `left:${place(i)}%`, 'data-version': v }, h('b', {}, h('span', {}, v)), ...sides())));
  let last = -100;
  shown.forEach((v, i) => {
    if (place(i) - last < 7 || (i !== shown.length - 1 && 100 - place(i) < 7)) return;
    last = place(i);
    rail.append(h('span', { class: 'num', style: `left:${place(i)}%`, 'data-version': v }, v));
  });
  rail.append(h('i', { class: 'playhead' }));
  get('timeline').querySelector('.rail')?.remove();
  get('timeline').prepend(rail);
}

/** The line with everything that was found in it underlined. */
function marked(text: string, phrases: string[]): (Node | string)[] {
  const parts: (Node | string)[] = [];
  let end = 0;
  for (const { at, phrase } of phrases.map((phrase) => ({ at: text.indexOf(phrase), phrase })).sort((a, b) => a.at - b.at || b.phrase.length - a.phrase.length)) {
    if (at < end) continue;
    parts.push(text.slice(end, at), h('mark', {}, phrase));
    end = at + phrase.length;
  }
  return [...parts, text.slice(end)];
}

function update(): void {
  const { pack, info, transcript } = tutorial;
  const version = shown[Number(range.value)]!;
  const label = fullName(pack.app, version);
  range.setAttribute('aria-valuetext', label);
  const analysis = check(version);
  const others = info.medium === 'text' ? analyzeOthers(PACKS, pack, { video: info, transcript, versionOf: (p) => p.app.latestStable }) : [];
  view.render(pack, analysis, others, newerTutorial(pack, analysis, others, info, PACKS));
  const hits = [analysis, ...others.map((o) => o.analysis)].flatMap((a) => a.matches.flatMap((m) => m.hits));
  get('lines').replaceChildren(...transcript.segments.map((line) => {
    const timed = info.medium === 'video';
    return h('li', { id: `line-${line.start}`, 'data-start': line.start, class: timed ? 'timed' : '' }, timed && h('time', {}, clock(line.start)),
      h('span', {}, ...marked(line.text, hits.filter((x) => x.start === line.start).map((x) => x.phrase))));
  }));
  const kind = overall(analysis.verdict.kind, others);
  stand(Number(range.value), kind);
  get('status').textContent = `${LABELS[kind]}, ${label}`;
}
range.addEventListener('input', () => { clearInterval(passing); update(); });

/**
 * Once, when the blocks first come into view: time passes, from the version of the tutorial to the newest, and the answer changes on the way.
 * Only the stage moves. The panel and the slider already show the end, so nothing on the page shifts.
 */
let passing = 0;
function passTime(): void {
  let at = 0;
  const end = Number(range.value);
  const kinds = shown.map((v) => check(v).verdict.kind);
  stand(at, kinds[at]!);
  passing = window.setInterval(() => { at++; stand(at, kinds[at]!); if (at >= end) clearInterval(passing); }, 520);
}
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const arrive = new IntersectionObserver(([entry]) => {
    if (!entry!.isIntersecting) return;
    arrive.disconnect();
    if (untouched) passTime();
  }, { threshold: 0.9 });
  arrive.observe(get('timeline'));
}
/** Until someone chooses a tutorial or a version. */
let untouched = true;
range.addEventListener('input', () => { untouched = false; });

function load({ app, medium, title, from, lines }: Example): void {
  newView(medium);
  show({
    pack: packById(app)!, from, transcript: { state: 'ok', segments: lines },
    info: { id: 'example', medium, title, description: '', tags: [], channel: '', category: '', published: '', lengthSeconds: 600 },
  });
}

/* ---------- a text of your own ---------- */

const own = get<HTMLTextAreaElement>('own-text');
const ownApp = get<HTMLSelectElement>('own-app');
const ownYear = get<HTMLSelectElement>('own-year');
const recognized = ownApp.options[0]!;

function checkOwn(): void {
  const pasted = readPasted(own.value, ownYear.value);
  const found = recognize(PACKS, pasted);
  const pack = packById(ownApp.value) ?? found.pack;
  const link = isLink(own.value);
  const empty = !pasted.segments.length;
  recognized.textContent = empty || link ? 'Recognize it' : found.pack ? `Recognized: ${found.pack.app.name}` : 'Not recognized, choose one';
  get('result').hidden = get('board').hidden = empty;
  get('captions').hidden = link || !pack;
  if (pack && !link && !empty) {
    const transcript = transcriptOf(pack, pasted.segments);
    const { versions, unlisted } = detectVersion(pack.app, pasted.info, pasted.segments);
    // A version after the ones on the list has no place on the timeline.
    show({ pack, transcript, info: pasted.info, from: unlisted ? '' : versions.at(-1) ?? '' }, tutorial.pack === pack ? shown[Number(range.value)] : '');
    return;
  }
  get('scrub').hidden = true;
  const why = empty ? '' : link ? 'This is only a link, and a website cannot open other pages. Paste the text of the page here. The extension can check the page itself.'
    : found.family.length ? `This is about ${found.family[0]!.app.family!.name}, which is different in every database. Choose the one you use: ${found.family.map((p) => p.app.name).join(', ')}.`
      : 'It is not clear which application this is about, or there is no list for it yet. If it is one of the applications above, choose it.';
  if (why) view.message(why);
  answer('unknown');
  get('status').textContent = why;
}

let typing = 0;
own.addEventListener('input', () => { clearTimeout(typing); typing = window.setTimeout(checkOwn, 250); });
ownApp.addEventListener('change', checkOwn);
ownYear.addEventListener('change', checkOwn);
for (let year = new Date().getFullYear(); year >= 2008; year--) ownYear.append(h('option', {}, String(year)));

/** An example, or null for the box. */
function choose(example: Example | null): void {
  clearTimeout(typing);
  get('own').hidden = Boolean(example);
  get('about-examples').hidden = !example;
  get('result').classList.toggle('pasted', !example);
  get('lines').classList.toggle('long', !example);
  get('lines').scrollTop = 0;
  get('video-title').textContent = '';
  if (example) { get('result').hidden = get('captions').hidden = get('board').hidden = false; load(example); } else { newView('text'); checkOwn(); }
}
for (const example of [null, ...EXAMPLES]) {
  const input = h('input', { type: 'radio', name: 'example', checked: example === EXAMPLES[0], autocomplete: 'off' });
  input.addEventListener('change', () => { untouched = false; clearInterval(passing); choose(example); });
  get('demo-apps').append(h('label', {}, input, example?.name ?? 'Your own text'));
}
choose(EXAMPLES[0]!);

/* ---------- rules ---------- */

for (const tag of document.querySelectorAll<HTMLElement>('.tag')) tag.prepend(verdictMark(tag.dataset.answer as VerdictKind));

/* ---------- change list ---------- */

const FIRST = 4;
const CODING = ['react', 'react-router', 'nextjs', 'vue', 'tailwind', 'bootstrap', 'typescript', 'javascript', 'html', 'css', 'python', 'pandas', 'django', 'node', 'vscode', 'mysql', 'postgresql', 'sql-server'];
const picker = get<HTMLSelectElement>('ledger-app');
const more = get<HTMLButtonElement>('more');
const GROUPS: [string, (p: AppPack) => boolean][] = [
  ['Coding and databases', ({ app }) => CODING.includes(app.id)],
  ['Office', ({ app }) => !CODING.includes(app.id) && !app.offByDefault],
  ['3D and games (off until you switch them on)', ({ app }) => Boolean(app.offByDefault)],
];
const groups = (name: (p: AppPack) => string) => GROUPS.map(([label, belongs]) => h('optgroup', { label }, ...PACKS.filter(belongs).map((p) => h('option', { value: p.app.id }, name(p)))));
picker.append(...groups(({ app, changes }) => `${app.name} (${changes.length})`));
ownApp.append(...groups(({ app }) => app.name));

const kindMark = (kind: Kind) => (kind === 'new' ? svg('svg', { viewBox: '0 0 14 14', width: 11, height: 11, 'aria-hidden': 'true', class: 'mark' }, svg('path', { d: PLUS, class: 'line' })) : severityMark(kind));

function ledger(all: boolean): void {
  const { app, changes } = packById(picker.value)!;
  // The same marks and words as in the panel, so someone who knows one can read the other.
  const labels = kindLabels(app);
  get('ledger-key').replaceChildren(...KINDS.map((kind) => ({ kind, count: changes.filter((c) => kindOf(c) === kind).length })).filter(({ count }) => count)
    .map(({ kind, count }) => h('li', {}, kindMark(kind), h('span', {}, `${labels[kind]} (${count})`))));
  const versions = [...new Set(changes.map((c) => c.version))].sort((a, b) => versionIndex(app, b) - versionIndex(app, a));
  const heading = (v: string) => (app.living ? 'Outdated now' : versionLabel(app, v));
  get('ledger').replaceChildren(...versions.slice(0, all ? undefined : FIRST).map((v) => h('section', { class: 'release', 'aria-label': app.living ? `Outdated in ${app.name}` : `${app.name} ${versionLabel(app, v)}` },
    h('h3', {}, heading(v)),
    h('ul', {}, ...changes.filter((c) => c.version === v).map((c) => h('li', {}, h('span', { class: 'area' }, kindMark(kindOf(c)), h('span', { class: 'hidden' }, `${labels[kindOf(c)]}: `), h('span', {}, c.area)), h('span', {}, c.change), h('a', { href: c.source, 'aria-label': `Source: ${c.change}` }, 'Source')))))));
  more.hidden = all || versions.length <= FIRST;
  more.textContent = `Show all ${changes.length} changes in ${app.name}`;
}
picker.addEventListener('change', () => ledger(false));
for (const name of document.querySelectorAll<HTMLElement>('[data-app]')) {
  name.append(h('small', {}, String(packById(name.dataset.app!)!.changes.length)));
}
more.addEventListener('click', () => { ledger(true); get('ledger').children[FIRST]?.querySelector('a')?.focus(); });
ledger(false);
