/**
 * Everything that depends on how YouTube is built lives here and in page-bridge.ts.
 * When YouTube changes and the extension breaks, this is the place to fix it.
 * Selectors were last checked on 25 December 2026.
 */
import type { Segment, Transcript, ReaderComment, TutorialInfo } from '../core/types.ts';
import { hasSpeech, looksEnglish } from '../core/text.ts';
import { ANSWER, ASK, type Ask, type PlayerFacts } from './protocol.ts';

const SELECT = {
  metadata: 'ytd-watch-metadata',
  title: 'ytd-watch-metadata #title',
  watchPage: 'ytd-watch-flexy',
  transcriptButton: 'ytd-video-description-transcript-section-renderer button',
  panel: 'ytd-engagement-panel-section-list-renderer',
  transcriptPanel: 'ytd-engagement-panel-section-list-renderer[target-id*="transcript" i]',
  /** New layout first, the older one second. */
  segment: 'transcript-segment-view-model, ytd-transcript-segment-renderer',
  segmentTime: '.ytwTranscriptSegmentViewModelTimestamp, .segment-timestamp',
  segmentText: 'span[role="text"], .segment-text',
  comments: 'ytd-comments',
  comment: 'ytd-comment-thread-renderer',
  commentAuthor: '#author-text',
  commentText: '#content-text',
  commentLink: '#published-time-text a',
  searchResult: 'ytd-search ytd-video-renderer',
  resultLink: 'a#video-title',
  resultFacts: '#metadata-line span',
  resultChannel: '#channel-name a',
  resultText: '.metadata-snippet-text',
  /** The line goes after this part. */
  resultMeta: 'ytd-video-meta-block',
} as const;

const isOpen = (panel: Element) => /EXPANDED/.test(panel.getAttribute('visibility') ?? '');
const PANEL_HIDDEN = 'ENGAGEMENT_PANEL_VISIBILITY_HIDDEN';

export const sleep = (ms: number, signal?: AbortSignal): Promise<void> => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(signal.reason);
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
});

async function waitFor<T>(read: () => T | null | undefined | false, ms: number, signal: AbortSignal, every = 100): Promise<T | null> {
  for (const end = Date.now() + ms; ; await sleep(every, signal)) {
    const value = read();
    if (value) return value;
    if (Date.now() > end) return null;
  }
}

/** The video id when this is a normal watch page, otherwise null. A stream that is over keeps its own address, but has the same page. */
export function currentVideoId(): string | null {
  return location.pathname === '/watch' ? new URLSearchParams(location.search).get('v') : /^\/live\/([\w-]{11})\/?$/.exec(location.pathname)?.[1] ?? null;
}

/**
 * YouTube only empties its transcript panel a moment after the next video has opened. Until then it still shows the lines of the
 * previous one, so this remembers which video they belong to.
 */
let ownerOf = new Map<string, string>();
let watching = currentVideoId() ?? '';
let noted = false;
const noteLines = () => { ownerOf = new Map(transcripts().map(({ key }) => [key, ownerOf.get(key) ?? watching])); };

/** Calls back on every navigation inside YouTube: with null when it starts, with the new id when it is done. */
export function onNavigation(callback: (id: string | null) => void): void {
  document.addEventListener('yt-navigate-start', () => { noteLines(); noted = true; callback(null); });
  document.addEventListener('yt-navigate-finish', () => {
    const id = currentVideoId();
    if (!noted && id !== watching) noteLines();
    noted = false;
    watching = id ?? watching;
    callback(id);
  });
}

const tell = (ask: Ask) => document.dispatchEvent(new CustomEvent(ASK, { detail: JSON.stringify(ask) }));

export async function readVideo(id: string, signal: AbortSignal): Promise<(TutorialInfo & { hasCaptions: boolean }) | null> {
  let facts: PlayerFacts | null = null;
  const listen = (event: Event) => {
    try {
      const answer = JSON.parse((event as CustomEvent<string>).detail) as PlayerFacts;
      if (answer.id === id) facts = answer;
    } catch { /* not ours */ }
  };
  document.addEventListener(ANSWER, listen);
  try {
    return await waitFor(() => { if (!facts) tell({ type: 'video', id }); return facts; }, 15000, signal, 200);
  } finally {
    document.removeEventListener(ANSWER, listen);
  }
}

export function seek(seconds: number): void {
  tell({ type: 'seek', seconds });
  document.querySelector('#movie_player')?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

export function parseTimestamp(text: string): number {
  const parts = text.trim().split(':').map(Number);
  return parts.length > 1 && parts.every(Number.isFinite) ? parts.reduce((sum, n) => sum * 60 + n, 0) : NaN;
}

/** The lines on the page, for each panel that has any. `key` is their whole text: two videos never say exactly the same. */
function transcripts(): { panel: Element | null; key: string; segments: Segment[] }[] {
  const panels = new Map<Element | null, Segment[]>();
  for (const el of document.querySelectorAll(SELECT.segment)) {
    const start = parseTimestamp(el.querySelector(SELECT.segmentTime)?.textContent ?? '');
    const text = (el.querySelector(SELECT.segmentText)?.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!text || Number.isNaN(start)) continue;
    const panel = el.closest(SELECT.panel);
    const segments = panels.get(panel);
    if (segments) segments.push({ start, text }); else panels.set(panel, [{ start, text }]);
  }
  return [...panels].map(([panel, segments]) => ({ panel, segments, key: segments.map((s) => s.text).join('\n') }));
}

/** The lines that belong to this video. An open panel goes first, because YouTube has more than one. */
function readSegments(id: string): Segment[] {
  const own = transcripts().filter(({ key }) => (ownerOf.get(key) ?? id) === id);
  return (own.find(({ panel }) => panel && isOpen(panel)) ?? own[0])?.segments ?? [];
}

/**
 * YouTube's caption files can no longer be downloaded directly (they come back empty), so this uses the page's own
 * "Show transcript" button, keeps the panel out of sight while it loads, reads the lines and closes it again.
 * The button and the close button are found by position, not by label, so the interface language does not matter.
 */
export async function readTranscript(id: string, hasCaptions: boolean, lengthSeconds: number, signal: AbortSignal): Promise<Transcript> {
  const result = (state: Transcript['state'], segments: Segment[] = []): Transcript => ({ state, segments });
  const label = (segments: Segment[]) => result(!hasSpeech(segments) ? 'silent' : looksEnglish(segments) ? 'ok' : 'not-english', segments);
  if (!hasCaptions) return result('none');

  // A check that was cut off a moment ago may still be closing the panel.
  tidy?.();
  const alreadyOpen = () => [...document.querySelectorAll(SELECT.transcriptPanel)].some(isOpen);
  const fits = (segments: Segment[]) => segments.length > 0 && segments.at(-1)!.start <= lengthSeconds + 5;
  if (alreadyOpen()) {
    // The user opened it: read along and leave it open. When it still belongs to the previous video, YouTube closes it.
    const segments = await waitForStable(id, signal, () => !alreadyOpen());
    if (segments.length || alreadyOpen()) return fits(segments) ? label(segments) : result('failed');
  }

  const findButton = () => document.querySelector<HTMLElement>(SELECT.transcriptButton);
  if (!(await waitFor(findButton, 8000, signal))) return result('failed');

  const hide = document.createElement('style');
  hide.textContent = `${SELECT.transcriptPanel}{position:fixed!important;left:-9999px!important;opacity:0!important;pointer-events:none!important}`;
  const focused = document.activeElement;
  document.head.append(hide);
  try {
    let segments: Segment[] = [];
    // Just after a click on another video YouTube still redraws the page, and that closes the panel again. Then this has to ask once more.
    for (const end = Date.now() + 10_000; !segments.length && Date.now() < end; ) {
      findButton()?.click();
      const asked = Date.now();
      let opened = false;
      segments = await waitForStable(id, signal, () => {
        const open = alreadyOpen();
        opened ||= open;
        return !open && (opened || Date.now() - asked > 1500);
      });
    }
    if (currentVideoId() !== id) return result('failed');
    return fits(segments) ? label(segments) : result('failed');
  } finally {
    closeTranscriptPanel();
    // Give YouTube a moment to close it before it may become visible again.
    const timer = setTimeout(() => tidy?.(), 400);
    tidy = () => {
      tidy = null;
      clearTimeout(timer);
      for (const panel of document.querySelectorAll(SELECT.transcriptPanel)) if (isOpen(panel)) panel.setAttribute('visibility', PANEL_HIDDEN);
      hide.remove();
    };
    if (focused instanceof HTMLElement && focused !== document.body && document.activeElement !== focused) focused.focus({ preventScroll: true });
  }
}

/** Finishes closing the panel, when that is still to be done. */
let tidy: (() => void) | null = null;

/** Waits until lines of this video appear and their number stops growing. */
async function waitForStable(id: string, signal: AbortSignal, giveUp: () => boolean = () => false): Promise<Segment[]> {
  let last = -1;
  return await waitFor(() => {
    const segments = readSegments(id);
    const stable = segments.length > 0 && segments.length === last;
    last = segments.length;
    return stable || (!segments.length && giveUp()) ? segments : null;
  }, 12000, signal, 300) ?? [];
}

function closeTranscriptPanel(): void {
  for (const panel of document.querySelectorAll(SELECT.transcriptPanel)) {
    if (!isOpen(panel)) continue;
    const first = panel.querySelector(SELECT.segment);
    const buttons = [...panel.querySelectorAll<HTMLElement>('button')];
    // The close button is the last button before the first line.
    const inHeader = first ? buttons.filter((b) => b.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING) : buttons;
    inHeader.at(-1)?.click();
  }
}

/** Reads only comments that are already on the page and belong to this video. */
export function readLoadedComments(id: string): ReaderComment[] {
  const comments: ReaderComment[] = [];
  for (const el of document.querySelectorAll(SELECT.comment)) {
    const href = el.querySelector(SELECT.commentLink)?.getAttribute('href') ?? '';
    let url: URL;
    try { url = new URL(href, 'https://www.youtube.com'); } catch { continue; }
    if (url.origin !== 'https://www.youtube.com' || url.searchParams.get('v') !== id) continue;
    const text = (el.querySelector(SELECT.commentText)?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const author = (el.querySelector(SELECT.commentAuthor)?.textContent ?? '').trim();
    if (text && author) comments.push({ id: url.searchParams.get('lc') ?? href, author, text, url: url.href });
  }
  return comments;
}

/** Calls back whenever YouTube has added comments. Never scrolls or loads anything itself. */
export function watchComments(id: string, callback: (comments: ReaderComment[]) => void, signal: AbortSignal): void {
  let timer = 0;
  let known = -1;
  const check = () => {
    const comments = readLoadedComments(id);
    if (comments.length !== known) { known = comments.length; callback(comments); }
  };
  const observer = new MutationObserver(() => { clearTimeout(timer); timer = window.setTimeout(check, 500); });
  const target = document.querySelector(SELECT.comments) ?? document.querySelector(SELECT.watchPage) ?? document.body;
  observer.observe(target, { childList: true, subtree: true });
  signal.addEventListener('abort', () => { observer.disconnect(); clearTimeout(timer); }, { once: true });
  check();
}

/** Puts the badge under the title and puts it back when YouTube redraws that part of the page. */
export async function keepBelowTitle(host: HTMLElement, signal: AbortSignal): Promise<void> {
  const place = () => {
    const title = document.querySelector(SELECT.title);
    if (title && title.nextElementSibling !== host) title.after(host);
    return Boolean(title);
  };
  if (!(await waitFor(place, 15000, signal))) return;
  const observer = new MutationObserver(place);
  observer.observe(document.querySelector(SELECT.metadata) ?? document.body, { childList: true, subtree: true });
  signal.addEventListener('abort', () => { observer.disconnect(); host.remove(); }, { once: true });
}

/** Follows YouTube's own light or dark appearance. */
export function followTheme(callback: (dark: boolean) => void, signal: AbortSignal): void {
  const read = () => callback(document.documentElement.hasAttribute('dark'));
  const observer = new MutationObserver(read);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['dark'] });
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  read();
}

export interface SearchResult { video: TutorialInfo; /** Everything in the line with the age, in the language of the page. */ facts: string[]; place(line: HTMLElement | null): void }

/** Calls back with search results that were not reported before. Results that YouTube reuses for another video are reported again. */
export function watchSearch(callback: (results: SearchResult[], language: string) => void, signal: AbortSignal): void {
  if (location.pathname !== '/results') return;
  const known = new WeakMap<Element, { key: string; line: HTMLElement | null }>();
  const lines = new Set<HTMLElement>();
  let timer = 0;
  const text = (el: Element, selector: string) => (el.querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const read = () => {
    const fresh: SearchResult[] = [];
    for (const el of document.querySelectorAll(SELECT.searchResult)) {
      const id = new URL(el.querySelector(SELECT.resultLink)?.getAttribute('href') ?? '', location.origin).searchParams.get('v') ?? '';
      const title = text(el, SELECT.resultLink);
      const facts = [...el.querySelectorAll(SELECT.resultFacts)].map((s) => (s.textContent ?? '').trim()).filter(Boolean);
      const key = [id, title, ...facts].join('|');
      const before = known.get(el);
      if (!id || !title || (before?.key === key && (!before.line || before.line.isConnected))) continue;
      before?.line?.remove();
      const entry = { key, line: null as HTMLElement | null };
      known.set(el, entry);
      fresh.push({
        facts,
        video: { id, title, description: text(el, SELECT.resultText), tags: [], channel: text(el, SELECT.resultChannel), category: '', published: '', lengthSeconds: 0 },
        place: (line) => { entry.line = line; if (line) { lines.add(line); el.querySelector(SELECT.resultMeta)?.after(line); } },
      });
    }
    if (fresh.length) callback(fresh, document.documentElement.lang);
  };
  const observer = new MutationObserver(() => { clearTimeout(timer); timer = window.setTimeout(read, 300); });
  observer.observe(document.querySelector('ytd-page-manager') ?? document.body, { childList: true, subtree: true, characterData: true });
  signal.addEventListener('abort', () => { observer.disconnect(); clearTimeout(timer); for (const line of lines) line.remove(); }, { once: true });
  read();
}
