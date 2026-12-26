import { analyze, type Analysis } from '../core/analyze.ts';
import { detectApp } from '../core/detect.ts';
import { looksEnglish } from '../core/text.ts';
import { newerTutorial } from '../core/newer.ts';
import { analyzeOthers, overall, type Other } from '../core/report.ts';
import type { AppPack } from '../core/types.ts';
import type { Message } from '../background.ts';
import { PACKS } from '../data.ts';
import { userVersion, type Settings } from '../settings.ts';
import { alive, askReload } from '../ui/stale.ts';
import { View } from '../ui/view.ts';
import { isDark, showBlock, type Piece } from './piece.ts';

export const enabledPacks = (settings: Settings): AppPack[] => PACKS.filter((p) => !settings.disabled.includes(p.app.id));

export function newView(piece?: Piece): View {
  const view: View = new View({
    seek: (start) => showBlock(piece?.blocks[start]),
    openOptions: () => { if (alive()) void chrome.runtime.sendMessage({ type: 'open-options' } satisfies Message); else askReload(view); },
  }, piece?.info.medium);
  view.host.setAttribute('data-still-works', '');
  return view;
}

/** Code is the same in every language, so a page with code can be read even when the text around it is not English. */
const hasCode = (piece: Piece): boolean => piece.blocks.some((b) => b.matches('pre') || b.querySelector('code'));

export function judge(piece: Piece, pack: AppPack, settings: Settings): { analysis: Analysis; others: Other[] } {
  const state = !piece.segments.length ? 'none' as const : looksEnglish(piece.segments) || hasCode(piece) ? 'ok' as const : 'not-english' as const;
  const transcript = { state, segments: piece.segments };
  const versionOf = (p: AppPack) => userVersion(settings, p.app);
  return {
    analysis: analyze({ pack, video: piece.info, userVersion: versionOf(pack), transcript, comments: piece.comments }),
    others: analyzeOthers(enabledPacks(settings), pack, { video: piece.info, transcript, versionOf }),
  };
}

/** Gives every piece its own badge. Returns the views, first one first. */
export function showPieces(pieces: Piece[], settings: Settings, chosen?: AppPack): View[] {
  for (const old of document.querySelectorAll('[data-still-works]')) old.remove();
  const packs = enabledPacks(settings);
  return pieces.flatMap((piece) => {
    const pack = chosen ?? detectApp(packs, piece.info);
    if (!pack || !piece.segments.length) return [];
    const { analysis, others } = judge(piece, pack, settings);
    if (piece.quiet && !chosen && !['some', 'outdated'].includes(overall(analysis.verdict.kind, others))) return [];
    const view = newView(piece);
    view.render(pack, analysis, others, newerTutorial(pack, analysis, others, piece.info, PACKS));
    piece.place(view.host);
    view.setDark(isDark(view.host));
    return [view];
  });
}

/** Why a page with readable text got no badge at all. */
export function whyNothing(pieces: Piece[], settings: Settings): string {
  const { info } = pieces[0]!;
  const found = pieces.map((p) => detectApp(enabledPacks(settings), p.info)).find(Boolean);
  if (found) return `This was checked for ${found.app.name}. Nothing on its list of changes is mentioned. Choose an application to see the details.`;
  const off = detectApp(PACKS, info);
  if (off) return `This is about ${off.app.name}, which is switched off in the options.`;
  const topics = (info.topics ?? []).map((t) => t.toLowerCase());
  const family = PACKS.filter(({ app }) => app.family?.topics.some((t) => topics.includes(t)));
  if (family.length) return `This is about ${family[0]!.app.family!.name}, which is different in every database, so it was not checked. Choose the one you use: ${family.map((p) => p.app.name).join(', ')}.`;
  // "css, bootstrap": there is a list for CSS, so the other one is the reason.
  const known = topics.filter((t) => PACKS.some((p) => p.app.detect.topics?.includes(t)));
  const about = topics.filter((t) => !known.includes(t)).slice(0, 4).join(', ');
  return `${about ? `This is ${known.length ? 'also ' : ''}about ${about}. There is no list of changes for that, so it was not checked.` : 'It is not clear which application this is about, so it was not checked.'} If it uses one of the applications above, choose it.`;
}
