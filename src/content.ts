import { analyze, finish, type Analysis } from './core/analyze.ts';
import { fingerprints, readCache, writeCache, type OtherBase, type Store } from './core/cache.ts';
import { readAge } from './core/age.ts';
import { searchHint } from './core/hint.ts';
import { newerTutorial } from './core/newer.ts';
import { analyzeOthers, type Other } from './core/report.ts';
import { detectApp, familyOf, mostNamed } from './core/detect.ts';
import { relevantChanges } from './core/match.ts';
import type { AppPack, Transcript, ReaderComment, TutorialInfo } from './core/types.ts';
import { compareVersions } from './core/versions.ts';
import { effectiveVersion } from './core/verdict.ts';
import { confirmSteps, confirmVersion, type Extracted } from './ai/extract.ts';
import type { Message } from './background.ts';
import { PACKS } from './data.ts';
import { DEFAULTS, loadSettings, userVersion, type Settings } from './settings.ts';
import { closeFloating, openFloating } from './ui/floating.ts';
import { hintLine } from './ui/hint.ts';
import { alive, askReload } from './ui/stale.ts';
import { View } from './ui/view.ts';
import * as youtube from './youtube/youtube.ts';

const store = chrome.storage.local as unknown as Store;
const send = (message: Message): Promise<unknown> => chrome.runtime.sendMessage(message);

let running: AbortController | null = null;
let current: View | null = null;
/** Why the open video got no badge, when there is more to say than "not recognised". */
let reason = '';

function stop(): void {
  closeFloating();
  running?.abort();
  running = null;
}

function start(id: string | null, chosen = ''): void {
  // Aborting removes the old badge and every observer that belonged to the previous video.
  stop();
  reason = '';
  if (!id) return;
  const run = new AbortController();
  running = run;
  check(id, run.signal, chosen).catch((error: unknown) => {
    if (!run.signal.aborted) { run.abort(); console.debug('[Still Works?]', error); }
  });
}

async function check(id: string, signal: AbortSignal, chosen: string): Promise<void> {
  const video = await youtube.readVideo(id, signal);
  if (!video) return;
  const settings = alive() ? await loadSettings() : DEFAULTS;
  if (!settings.sites.youtube && !chosen) return;
  const packs = PACKS.filter((p) => !settings.disabled.includes(p.app.id));
  let transcript: Transcript | null = null;
  let pack = packs.find((p) => p.app.id === chosen) ?? detectApp(packs, video);
  const family = pack ? [] : familyOf(packs, video);
  if (family.length && alive()) {
    // "SQL Tutorial" does not say which database it is about. What is said in it often does.
    transcript = await youtube.readTranscript(id, video.hasCaptions, video.lengthSeconds, signal);
    pack = mostNamed(family, transcript.segments);
    if (!pack) reason = `This is about ${family[0]!.app.family!.name}, which is different in every database, and the video does not clearly say which one it uses. Choose yours to check it: ${family.map((p) => p.app.name).join(', ')}.`;
  }
  if (!pack || signal.aborted) return;
  await show(id, video, pack, packs, settings, transcript, signal, Boolean(chosen));
}

async function show(id: string, video: TutorialInfo & { hasCaptions: boolean }, pack: AppPack, packs: AppPack[], settings: Settings, read: Transcript | null, signal: AbortSignal, open: boolean): Promise<void> {
  const version = userVersion(settings, pack.app);
  const versionOf = (p: AppPack) => userVersion(settings, p.app);
  const together = packs.filter((p) => p === pack || (p.app.detect.stack && p.app.detect.stack === pack.app.detect.stack));
  const print = fingerprints(together, versionOf, settings.ai.enabled ? settings.ai.model : '');
  const view: View = new View({
    seek: youtube.seek,
    openOptions: () => { if (alive()) void send({ type: 'open-options' }); else askReload(view); },
    linkTo: (s) => `/watch?v=${encodeURIComponent(id)}&t=${s}s`,
  });
  current = view;
  signal.addEventListener('abort', () => { if (current === view) current = null; }, { once: true });
  youtube.followTheme((dark) => view.setDark(dark), signal);
  if (open) view.toggle(true);
  if (!alive()) {
    askReload(view);
    return youtube.keepBelowTitle(view.host, signal);
  }

  const cached = await readCache(store, id, pack, print, packs);
  let base: Pick<Analysis, 'finding' | 'matches' | 'transcript'> | null = cached;
  let others: Other[] = (cached?.others ?? []).map((o: OtherBase) => ({ pack: o.pack, analysis: finish(o.pack, o, versionOf(o.pack), [], video) }));
  signal.throwIfAborted();
  if (!base) view.busy(`Checking this ${pack.app.name} tutorial`);
  await youtube.keepBelowTitle(view.host, signal);

  let transcript = read;
  const askAi = () => settings.ai.enabled && transcript?.state === 'ok';
  if (!base) {
    transcript ??= await youtube.readTranscript(id, video.hasCaptions, video.lengthSeconds, signal);
    signal.throwIfAborted();
    base = analyze({ pack, video, userVersion: version, transcript, comments: [] });
    others = analyzeOthers(packs, pack, { video, transcript, versionOf });
    // Not before the local model has answered, or it would never be asked again after one time that it was switched off.
    if (!askAi()) await writeCache(store, id, pack, print, base, Date.now(), others);
    signal.throwIfAborted();
  }

  let comments: ReaderComment[] = [];
  let shown = '';
  const update = () => {
    const analysis = finish(pack, base!, version, comments, video);
    const state = JSON.stringify(analysis);
    if (state === shown) return;
    shown = state;
    view.render(pack, analysis, others, newerTutorial(pack, analysis, others, video, PACKS));
  };
  update();
  youtube.watchComments(id, (loaded) => { comments = loaded; update(); }, signal);

  if (askAi()) {
    const improved = await addAi(pack, video, version, transcript!, base);
    if (improved && !signal.aborted) {
      base = improved;
      await writeCache(store, id, pack, print, base, Date.now(), others);
      update();
    }
  }
}

/** Optional extra. Returns null when it is unavailable or adds nothing. */
async function addAi(pack: AppPack, video: TutorialInfo, version: string, transcript: Transcript, base: Pick<Analysis, 'finding' | 'matches' | 'transcript'>) {
  const extracted = await send({ type: 'ai-extract', appName: pack.app.name, segments: transcript.segments }).catch(() => null) as Extracted | null;
  if (!extracted) return null;
  let result = base;
  if (base.finding.source === 'date' || base.finding.source === 'none') {
    const heard = confirmVersion(pack, extracted, transcript.segments, video.published);
    if (heard) {
      const named = { ...video, title: `${pack.app.name} ${heard.version}` };
      result = { ...analyze({ pack, video: named, userVersion: version, transcript, comments: [] }), finding: { source: 'transcript', versions: [heard.version], approximate: false, snippet: heard.snippet, start: heard.start } };
    }
  }
  const from = effectiveVersion(pack, result.finding, version);
  const newer = from !== '' && compareVersions(pack.app, from, version) > 0;
  return { ...result, matches: confirmSteps(extracted, relevantChanges(pack, from, version), transcript.segments, result.matches, newer) };
}

/** Versions next to the search results. Uses only what is already on the page. */
let searching: AbortController | null = null;
async function search(): Promise<void> {
  searching?.abort();
  if (!alive()) return;
  const run = searching = new AbortController();
  const settings = await loadSettings();
  if (!settings.sites.search || run.signal.aborted) return;
  const packs = PACKS.filter((p) => !settings.disabled.includes(p.app.id));
  const lines = new Set<HTMLElement>();
  let dark = false;
  youtube.watchSearch((results, language) => {
    for (const { video, facts, place } of results) {
      const age = facts.map((f) => readAge(f, language)).find(Boolean) ?? null;
      const hint = searchHint(packs, video, age, (p) => userVersion(settings, p.app));
      const line = hint && hintLine(hint);
      if (line) { lines.add(line); line.toggleAttribute('data-dark', dark); }
      place(line);
    }
  }, run.signal);
  youtube.followTheme((now) => { dark = now; for (const line of lines) line.toggleAttribute('data-dark', dark); }, run.signal);
}

youtube.onNavigation((id) => { start(id); void search(); });
start(youtube.currentVideoId());
void search();

/** No badge under this video: say why, and let the user choose an application. */
async function explain(id: string): Promise<void> {
  if (closeFloating()) return;
  const settings = await loadSettings();
  const view = new View({ seek: youtube.seek, openOptions: () => void send({ type: 'open-options' }) });
  view.host.setAttribute('data-still-works', '');
  const close = openFloating(view, PACKS.filter((p) => !settings.disabled.includes(p.app.id)).map((p) => p.app), '', (chosen) => {
    if (!chosen) return;
    close();
    start(id, chosen);
  });
  view.message(settings.sites.youtube ? reason || 'This video was not recognised as a tutorial for one of your applications. Choose one to check it anyway.' : 'YouTube videos are switched off in the options. Choose an application to check this video anyway.');
  view.focus();
}

// A click on the icon opens the panel, or explains why there is none.
chrome.runtime.onMessage.addListener((message: Message, _sender, reply) => {
  if (message.type !== 'icon-clicked') return false;
  const id = youtube.currentVideoId();
  if (current) { current.toggle(true); current.focus(); } else if (id) void explain(id);
  reply(Boolean(current ?? id));
  return false;
});

chrome.storage.onChanged.addListener((changes, area) => {
  const before = changes.settings?.oldValue as Settings | undefined;
  const after = changes.settings?.newValue as Settings | undefined;
  if (area === 'local' && changes.settings && JSON.stringify(before) !== JSON.stringify(after)) { start(youtube.currentVideoId()); void search(); }
});
