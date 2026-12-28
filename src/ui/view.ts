import type { Analysis } from '../core/analyze.ts';
import type { AppConfig, AppPack, Change, ChangeMatch, Medium, VersionFinding } from '../core/types.ts';
import type { Newer } from '../core/newer.ts';
import { hasFindings, overall, type Other } from '../core/report.ts';
import { isStale, LABELS } from '../core/verdict.ts';
import { editionOf, fullName, monthOf, versionLabel } from '../core/versions.ts';
import { WORDS } from '../core/words.ts';
import { clock, h, svg } from './dom.ts';
import { LIVING_LABEL, SEVERITY_LABEL, severityMark, verdictMark } from './marks.ts';
import { ruler } from './ruler.ts';
import { STYLES } from './styles.ts';

export interface Actions {
  /** Jump to a moment in the video, or to a paragraph on the page. */
  seek(start: number): void;
  openOptions(): void;
  /** Address of a moment, for "open in new tab". Only for videos. */
  linkTo?(seconds: number): string;
}

const MAX_COMMENTS = 4;
const MAX_PASSAGES = 2;

/** "React ~16.8 → 19", or only the version when both are the same. */
function span({ app }: AppPack, { verdict, finding, matches }: Analysis): string {
  if (app.living) return `${app.name}${matches.length ? `, ${matches.length} outdated` : ''}`;
  const to = app.continuous ? 'now' : versionLabel(app, verdict.to);
  if (finding.unlisted) return `${app.name} ${finding.unlisted} → ${to}`;
  if (verdict.direction === 'same') return app.continuous ? app.name : fullName(app, verdict.to);
  if (editionOf(app, verdict.from)) return `${fullName(app, verdict.from)} → ${to}`;
  return `${app.name} ${verdict.from ? `${finding.approximate ? '~' : ''}${versionLabel(app, verdict.from)}` : '?'} → ${to}`;
}

/** Keeps keys such as space and arrows from also controlling the video or the website. */
function keepKeys(el: HTMLElement, which: (key: string) => boolean = () => true): void {
  for (const type of ['keydown', 'keypress', 'keyup'] as const) el.addEventListener(type, (event) => { if (which(event.key)) event.stopPropagation(); });
}

/** Gives every control a name, so that the one in use can be found again after an update. */
function nameControls(root: HTMLElement): void {
  const seen = new Map<string, number>();
  for (const el of root.querySelectorAll<HTMLElement>('a,button,summary,[tabindex]')) {
    if (el.dataset.key) continue;
    const name = [el.tagName, el.closest<HTMLElement>('[data-key]')?.dataset.key, el.getAttribute('href'), el.getAttribute('aria-label')].join('|');
    seen.set(name, (seen.get(name) ?? 0) + 1);
    el.dataset.key = `${name}|${seen.get(name)}`;
  }
}

/** The badge and its panel. Shared by the extension and the demo on the website. */
export class View {
  readonly host = document.createElement('div');
  private readonly root = this.host.attachShadow({ mode: 'open' });
  private readonly badge = h('button', { class: 'badge', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'panel' });
  private readonly panel = h('section', { class: 'panel', id: 'panel', 'aria-label': 'Does this tutorial still work?', hidden: true });
  private readonly actions: Actions;
  private readonly medium: Medium;

  constructor(actions: Actions, medium: Medium = 'video') {
    this.actions = actions;
    this.medium = medium;
    this.root.append(h('style', {}, STYLES), this.badge, this.panel);
    this.badge.addEventListener('click', () => this.toggle(Boolean(this.panel.hidden)));
    this.panel.addEventListener('keydown', (event) => { if (event.key === 'Escape') { this.toggle(false); this.badge.focus(); } });
    keepKeys(this.panel);
    keepKeys(this.badge, (key) => key === ' ' || key === 'Enter');
  }

  setDark(dark: boolean): void { this.host.toggleAttribute('data-dark', dark); }

  toggle(open: boolean): void {
    this.panel.hidden = !open;
    this.badge.setAttribute('aria-expanded', String(open));
  }

  /** Shows the result in the corner of the page, for sites without a fixed place for it. */
  float(apps: AppConfig[], current: string, onPick: (id: string) => void, onClose: () => void): void {
    this.host.setAttribute('data-float', '');
    const select = h('select', { id: 'pick' }, !current && h('option', { value: '' }, 'Choose…'), ...apps.map((a) => h('option', { value: a.id }, a.name)));
    select.value = current;
    select.addEventListener('change', () => onPick(select.value));
    const bar = h('div', { class: 'bar' }, ...(apps.length ? [h('label', { for: 'pick' }, 'Check this page for'), select] : [h('span', { class: 'title' }, 'Still Works?')]),
      h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: onClose }, svg('svg', { viewBox: '0 0 10 10', width: 12, height: 12, 'aria-hidden': 'true' }, svg('path', { d: 'M1 1l8 8M9 1L1 9', stroke: 'currentColor', 'stroke-width': 1.4 }))));
    // Typing "f" to find an application in the list must not also make the video full screen.
    keepKeys(bar);
    this.root.querySelector('.bar')?.remove();
    this.badge.before(bar);
  }

  focus(): void { (this.badge.hidden ? this.root.querySelector<HTMLElement>('#pick, .close') : this.badge)?.focus({ preventScroll: true }); }

  /** Only a sentence, when there is nothing to judge. */
  message(text: string, action?: { label: string; run: () => void }): void {
    this.badge.hidden = true;
    this.panel.hidden = false;
    this.panel.className = 'panel unknown';
    this.panel.replaceChildren(h('p', {}, text), ...(action ? [h('p', {}, h('button', { type: 'button', class: 'plain', onclick: action.run }, action.label))] : []));
  }

  busy(text: string): void {
    this.badge.replaceChildren(verdictMark('busy'), h('span', { class: 'soft span' }, text));
    this.badge.className = 'badge busy';
    this.panel.className = 'panel busy';
    this.panel.replaceChildren(h('p', { class: 'soft' }, 'Reading the transcript. This usually takes a few seconds.'));
  }

  render(pack: AppPack, analysis: Analysis, others: Other[] = [], newer: Newer | null = null): void {
    const { verdict, matches, comments, finding } = analysis;
    const kind = overall(verdict.kind, others);
    const found = others.filter(hasFindings);
    // Small changes do not raise the answer, but they are still shown.
    const small = others.filter((o) => !hasFindings(o) && o.analysis.matches.length);
    const clear = others.filter((o) => !hasFindings(o) && !o.analysis.matches.length);
    const opened = new Set([...this.root.querySelectorAll<HTMLElement>('details[open]')].map((d) => d.dataset.key));
    // A late update must not take the focus away from whoever is reading.
    const focused = this.root.activeElement?.getAttribute('data-key');
    const words = WORDS[this.medium];
    const { app } = pack;
    const from = this.versionLine(pack, finding);
    this.badge.hidden = false;
    const chevron = svg('svg', { viewBox: '0 0 10 10', class: 'chev', 'aria-hidden': 'true' }, svg('path', { d: 'M1.5 3.5 5 7l3.5-3.5', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4 }));
    this.badge.className = `badge ${kind}`;
    const more = !found.length ? '' : found.length === 1 ? `, ${found[0]!.pack.app.name}` : `, ${found.length} more`;
    this.badge.replaceChildren(verdictMark(kind), h('strong', {}, LABELS[kind]), h('span', { class: 'span' }, `${span(pack, analysis)}${more}`), chevron);

    this.panel.className = `panel ${kind}`;
    const relevant = [...matches.map((m) => m.change), ...verdict.baseline.filter((b) => !matches.some((m) => m.change.id === b.id))];
    this.panel.replaceChildren(...[
      verdict.from !== '' && verdict.direction !== 'same' && !app.living && !finding.unlisted && ruler(pack.app, verdict.from, verdict.to, relevant),
      ...verdict.reasons.map((r) => h('p', {}, r)),
      ...found.map((o) => h('p', {}, `It also uses ${o.pack.app.name}, where ${o.analysis.matches.length === 1 ? '1 thing' : `${o.analysis.matches.length} things`} ${o.pack.app.living ? (o.analysis.matches.length === 1 ? 'is outdated' : 'are outdated') : 'changed'}. See below.`)),
      // The words are shown, so that nobody sends something to YouTube without knowing what.
      newer && h('p', { class: 'next' }, h('a', { href: newer.url, target: '_blank', rel: 'noopener', 'data-key': 'newer' }, newer.label), h('span', { class: 'soft' }, `Searches YouTube for “${newer.query}”`)),
      h('p', { class: 'soft' }, `Confidence: ${verdict.confidence}. ${verdict.confidenceNotes.join(' ')}`.trim()),
      from !== '' && h('p', { class: 'soft' }, from),
      isStale(app.checked) && h('p', { class: 'soft' }, `The change list was last checked in ${monthOf(app.checked)}. Install a newer version of the extension to update it.`),
      matches.length > 0 && h('h3', {}, verdict.direction === 'newer' ? 'Newer than your version' : `Mentioned in the ${words.it}, ${app.living ? 'outdated now' : 'changed since'}`),
      matches.length > 0 && h('ul', { class: 'changes' }, ...matches.map((m) => this.change(app, m, verdict.direction === 'newer'))),
      ...this.baseline(app, verdict.baseline, matches),
      comments.length > 0 && h('h3', {}, `From the ${words.comments}`),
      ...comments.slice(0, MAX_COMMENTS).map(({ comment, excerpt, kind }) => h('blockquote', {},
        excerpt, h('div', { class: 'where' }, kind === 'confirms' ? 'Says it still works.' : null, comment.url ? h('a', { href: comment.url, target: '_blank', rel: 'noopener' }, comment.author) : comment.author))),
      ...[...found, ...small].map((o) => this.also(o)),
      clear.length > 0 && analysis.transcript === 'ok' && h('p', { class: 'soft also' }, `Also checked: ${clear.map((o) => span(o.pack, o.analysis)).join(', ')}. Nothing on ${clear.length === 1 ? 'its list' : 'their lists'} is mentioned.`),
      h('div', { class: 'foot' },
        h('span', {}, `${app.living ? `Checked against ${app.name} in current browsers` : app.continuous ? `Checked against ${app.name} as of ${versionLabel(app, verdict.to)}` : `Checked against your ${fullName(app, verdict.to)}`}. List from ${monthOf(app.checked)}.`),
        h('button', { type: 'button', class: 'plain', 'data-key': 'options', onclick: () => this.actions.openOptions() }, app.continuous || app.living ? 'Options' : 'Change version')),
    ].filter((n): n is HTMLElement => Boolean(n)));
    nameControls(this.panel);
    for (const d of this.root.querySelectorAll('details')) if (opened.has(d.dataset.key)) d.open = true;
    if (focused) this.root.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  }

  /** The part of the panel about another application in the same tutorial. */
  private also({ pack, analysis }: Other): HTMLElement {
    const { app } = pack;
    const { verdict, matches, finding } = analysis;
    return h('section', { class: 'also', 'aria-label': app.name }, h('h3', {}, `Also uses ${span(pack, analysis)}`),
      h('p', { class: 'soft' }, `Confidence: ${verdict.confidence}. ${this.versionLine(pack, finding)}`.trim()),
      h('ul', { class: 'changes' }, ...matches.map((m) => this.change(app, m, verdict.direction === 'newer'))),
      ...this.baseline(app, verdict.baseline, matches));
  }

  /** Code from the official page, closed until someone wants it. */
  private example({ id, example }: Change, app: AppConfig): HTMLElement | null {
    if (!example) return null;
    const code = h('pre', { tabindex: 0, 'aria-label': 'New code' }, example.after);
    const copy = h('button', { type: 'button', class: 'plain' }, 'Copy');
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(example.after); copy.textContent = 'Copied'; } catch {
        // Not every page allows it. Selecting the code is the next best thing.
        getSelection()?.selectAllChildren(code);
        copy.textContent = 'Selected: press Ctrl+C';
      }
      setTimeout(() => { copy.textContent = 'Copy'; }, 2500);
    });
    return h('details', { class: 'example', 'data-key': `example-${app.id}-${id}` }, h('summary', {}, example.before ? 'Show old and new code' : 'Show new code'),
      ...(example.before ? [h('h4', {}, 'Old'), h('pre', { class: 'old', tabindex: 0, 'aria-label': 'Old code' }, example.before)] : []),
      h('h4', {}, 'New', copy), code,
      example.url ? h('div', { class: 'where' }, h('a', { href: example.url, target: '_blank', rel: 'noopener' }, 'Source of this code')) : null);
  }

  private versionLine(pack: AppPack, finding: VersionFinding): string {
    const list = finding.unlisted ?? finding.versions.map((v) => versionLabel(pack.app, v)).join(', ');
    const { it, text, dated } = WORDS[this.medium];
    const { app } = pack;
    const nowhere = this.medium === 'video' ? 'No version is named in the title, description or transcript.' : `No version is named in the ${it}.`;
    if (app.living) return `${app.name} has no version to choose, so the date does not matter: everything outdated on the list counts.`;
    if (app.continuous) return finding.source === 'date' ? `${app.name} updates itself, so the date takes the place of a version.` : '';
    if (finding.sign) return `Version estimated: “${finding.snippet}” is ${app.name} ${list} code. ${nowhere}`;
    if (finding.approximate && finding.source !== 'date') {
      return `The ${finding.source === 'transcript' ? text : finding.source} names only the series, so the exact version is estimated: ${finding.beforeList ? `${list} is the oldest one on the list` : `${list} was current when this was ${dated}`}.`;
    }
    switch (finding.source) {
      case 'title': return editionOf(app, finding.versions.at(-1) ?? '') ? `${list}, from the title.` : `Version ${list}, from the title.`;
      case 'description': return `Version ${list}, from the description: “${finding.snippet}”`;
      case 'transcript': return this.medium === 'video' ? `Version ${list}, said at ${clock(finding.start ?? 0)}: “${finding.snippet}”` : `Version ${list}, named in the ${it}: “${finding.snippet}”`;
      case 'tag': return `Version ${list}, from the tag “${finding.snippet}”.`;
      case 'date': return finding.beforeList ? `Version estimated: this was ${dated} before ${app.name} ${list}, the oldest version on the list. ${nowhere}` : `Version estimated: ${app.name} ${list} was current when this was ${dated}. ${nowhere}`;
      default: return '';
    }
  }

  private change(app: AppConfig, { change, hits, via }: ChangeMatch, newer: boolean): HTMLElement {
    return h('li', {}, severityMark(change.severity), h('div', {},
      h('div', { class: 'names' }, newer ? `${change.new} (you have: ${change.old})` : h('s', {}, change.old), newer ? null : ` → ${change.new}`),
      h('div', {}, change.change),
      h('div', { class: 'where' },
        ...(this.medium === 'video' ? [] : hits.slice(0, MAX_PASSAGES).map((hit) => h('button', {
          type: 'button', class: 'spot', 'data-key': `${change.id}-${hit.start}`, 'aria-label': `Show on the page: ${hit.text}`, onclick: () => this.actions.seek(hit.start),
        }, hit.text))),
        ...(this.medium !== 'video' ? [] : hits).map((hit) => h('a', {
          class: 'time', href: this.actions.linkTo?.(hit.start), title: hit.text, 'data-key': `${change.id}-${hit.start}`, 'aria-label': `Jump to ${clock(hit.start)}: ${hit.text}`,
          onclick: ((event: MouseEvent) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.button) return;
            event.preventDefault();
            this.actions.seek(hit.start);
          }) as EventListener,
        }, clock(hit.start))),
        h('span', {}, app.living ? LIVING_LABEL[change.severity] : `${SEVERITY_LABEL[change.severity]} in ${versionLabel(app, change.version)}`),
        h('a', { href: change.source, target: '_blank', rel: 'noopener' }, 'Official source'),
        via === 'title' && h('span', {}, 'Named in the title'),
        via === 'ai' && h('span', {}, 'Found by your local AI model')),
      this.example(change, app)));
  }

  private baseline(app: AppConfig, changes: Analysis['verdict']['baseline'], matches: ChangeMatch[]): HTMLElement[] {
    const rest = changes.filter((c) => !matches.some((m) => m.change.id === c.id));
    if (!rest.length) return [];
    return [h('h3', {}, 'Affects every tutorial this old'), h('ul', { class: 'changes' }, ...rest.map((c) => h('li', {}, severityMark(c.severity), h('div', {},
      h('div', { class: 'names' }, h('s', {}, c.old), ` → ${c.new}`),
      h('div', { class: 'where' }, h('span', {}, `Changed in ${versionLabel(app, c.version)}`), h('a', { href: c.source, target: '_blank', rel: 'noopener' }, 'Official source'))))))];
  }
}
