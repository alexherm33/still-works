/** Runs by itself on Stack Overflow questions and Reddit posts. */
import type { Message } from './background.ts';
import type { AppPack } from './core/types.ts';
import { loadSettings, type Settings } from './settings.ts';
import { enabledPacks, newView, showPieces, whyNothing } from './sites/check.ts';
import { detectApp } from './core/detect.ts';
import { PACKS } from './data.ts';
import * as reddit from './sites/reddit.ts';
import * as stackoverflow from './sites/stackoverflow.ts';
import { closeFloating, openFloating } from './ui/floating.ts';
import { alive, askReload } from './ui/stale.ts';
import type { View } from './ui/view.ts';

const site = location.hostname.endsWith('reddit.com') ? 'reddit' as const : 'stackoverflow' as const;
const reader = site === 'reddit' ? reddit : stackoverflow;
let views: View[] = [];
let timer = 0;
let shown = '';
/** The application that the user chose for this page, when it was not recognised. */
let chosen: { path: string; pack: AppPack } | null = null;

/** Checks again only when there is something new: another post, or more replies. */
async function check(force = false): Promise<void> {
  if (!alive()) return retire();
  const settings = await loadSettings();
  if (chosen?.path !== location.pathname) chosen = null;
  const pieces = settings.sites[site] || chosen ? reader.read() : [];
  const state = `${location.pathname}|${pieces.map((p) => p.info.id).join()}`;
  const gone = views.some((v) => !v.host.isConnected);
  if (state === shown && !force && !gone) return;
  shown = state;
  closeFloating();
  views = showPieces(pieces, settings, chosen?.pack);
}

/** This copy of the extension can do nothing any more. Says so once, and only where a badge would have been. */
function retire(): void {
  observer.disconnect();
  const packs = PACKS.filter((p) => !p.app.offByDefault);
  const piece = reader.read().find((p) => detectApp(packs, p.info));
  if (!piece || views.some((v) => v.host.isConnected)) return;
  const view = newView(piece);
  askReload(view);
  piece.place(view.host);
}

let latest = 0;
/** Waits until the page is quiet, but never longer than three seconds: some pages have something that moves all the time. */
const later = () => {
  latest ||= Date.now() + 3000;
  clearTimeout(timer);
  timer = window.setTimeout(() => { latest = 0; void check(); }, Math.max(0, Math.min(600, latest - Date.now())));
};
// Reddit switches posts and adds replies without loading a new page.
const observer = new MutationObserver((records) => {
  if (records.some((r) => [...r.addedNodes].some((n) => n instanceof Element && !n.matches('[data-still-works]')))) later();
});
observer.observe(document.body, { childList: true, subtree: true });
// Stack Overflow does not, but parts of the page can arrive a little later.
if (site === 'stackoverflow') setTimeout(() => observer.disconnect(), 15_000);

chrome.storage.onChanged.addListener((changes, area) => {
  const { oldValue, newValue } = (changes.settings ?? {}) as { oldValue?: Settings; newValue?: Settings };
  if (area === 'local' && changes.settings && JSON.stringify(oldValue) !== JSON.stringify(newValue)) void check(true);
});

function goToFirst(): void {
  const first = views[0];
  first?.host.scrollIntoView({ block: 'center' });
  first?.toggle(true);
  first?.focus();
}

/** Nothing was shown by itself: say why, and let the user choose an application. */
async function explain(): Promise<void> {
  if (closeFloating()) return;
  const settings = await loadSettings();
  const pieces = reader.read();
  const packs = pieces.length ? enabledPacks(settings) : [];
  const view = newView(pieces[0]);
  const close = openFloating(view, packs.map((p) => p.app), '', (id) => {
    const pack = packs.find((p) => p.app.id === id);
    if (!pack) return;
    close();
    chosen = { path: location.pathname, pack };
    void check(true).then(goToFirst);
  });
  view.message(settings.sites[site] ? pieces.length ? whyNothing(pieces, settings) : reader.whyUnread() : `This site is switched off in the options.${pieces.length ? ' Choose an application to check this page anyway.' : ''}`);
  view.focus();
}

// A click on the icon goes to the first badge, or explains why there is none.
chrome.runtime.onMessage.addListener((message: Message, _sender, reply) => {
  if (message.type !== 'icon-clicked') return false;
  if (views.length) goToFirst(); else void explain();
  reply(true);
  return false;
});

void check();
