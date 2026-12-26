import type { AppPack, Change, ChangeMatch, Segment } from './types.ts';
import { versionIndex } from './versions.ts';
import { excerpt, findPhrase, hasPhrase } from './text.ts';

/** How many characters around a keyword count as "near" it. */
const NEAR = 110;
const MAX_HITS = 12;

/** Changes released after `from`, up to and including `to`. */
export function changesBetween({ app, changes }: AppPack, from: string, to: string): Change[] {
  const a = versionIndex(app, from);
  const b = versionIndex(app, to);
  if (a < 0 || b < 0) return [];
  return changes.filter((c) => { const i = versionIndex(app, c.version); return i > a && i <= b; });
}

/** What can be different for this user. `from` may be newer than the user's version, or empty when unknown. */
export function relevantChanges(pack: AppPack, from: string, userVersion: string): Change[] {
  if (pack.app.living) return pack.changes;
  if (!from) return changesUpTo(pack, userVersion);
  return versionIndex(pack.app, from) > versionIndex(pack.app, userVersion) ? changesBetween(pack, userVersion, from) : changesBetween(pack, from, userVersion);
}

/** Every change the user's version already has, for tutorials without any date or version. */
export const changesUpTo = ({ app, changes }: AppPack, to: string): Change[] => changes.filter((c) => versionIndex(app, c.version) <= versionIndex(app, to));

/** Whether `excludes` are the new names themselves: "useNavigate" next to useHistory means that the text is up to date. */
export const excludesNew = ({ excludes, newKeywords }: Change): boolean => Boolean(excludes?.some((e) => newKeywords?.some((n) => n.includes(e) || e.includes(n))));

/** True when the phrase at this position passes the change's requires/excludes rules. */
function contextAllows(change: Change, text: string, index: number, length: number, reverse: boolean, wholeText: boolean): boolean {
  const around = text.slice(Math.max(0, index - NEAR), index + length + NEAR);
  // A written explanation that shows the old and the new way is already up to date, however far apart the two are.
  // A tutorial for a newer version is full of new names, so there they are no reason to skip the change.
  if (!(reverse && excludesNew(change)) && change.excludes?.some((w) => hasPhrase(wholeText ? text : around, w))) return false;
  return !change.requires || change.requires.some((w) => hasPhrase(around, w));
}

export function findChangeIn(change: Change, text: string, reverse = false, wholeText = false): { index: number; length: number; phrase: string }[] {
  const phrases = reverse ? change.newKeywords ?? [] : wholeText ? change.keywords : [...change.keywords, ...(change.spoken ?? [])];
  const hits = phrases.flatMap((phrase) => findPhrase(text, phrase).map((m) => ({ index: m.index, length: m[0].length, phrase: m[0] })));
  hits.sort((a, b) => a.index - b.index || b.length - a.length);
  // "auto smooth" and "auto smoothing" at the same spot are one mention.
  const distinct = hits.filter((h, i) => i === 0 || h.index >= hits[i - 1]!.index + hits[i - 1]!.length);
  return distinct.filter((h) => contextAllows(change, text, h.index, h.length, reverse, wholeText));
}

/** Matches changes against the transcript. Phrases may run across caption lines. */
export function matchTranscript(changes: Change[], segments: Segment[], reverse = false, wholeText = false): ChangeMatch[] {
  if (!segments.length) return [];
  const offsets: number[] = [];
  let text = '';
  for (const s of segments) { offsets.push(text.length); text += `${s.text} `; }
  const startAt = (index: number) => {
    let lo = 0;
    let hi = offsets.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (offsets[mid]! <= index) lo = mid; else hi = mid - 1; }
    return segments[lo]!.start;
  };
  const matches: ChangeMatch[] = [];
  for (const change of changes) {
    const seen = new Set<number>();
    const hits: ChangeMatch['hits'] = [];
    for (const h of findChangeIn(change, text, reverse, wholeText)) {
      const start = startAt(h.index);
      if (seen.has(start) || hits.length >= MAX_HITS) continue;
      seen.add(start);
      hits.push({ start, phrase: h.phrase, text: excerpt(text, h.index, h.length, 45) });
    }
    if (hits.length) matches.push({ change, hits, via: 'transcript' });
  }
  return sortMatches(matches);
}

/** "How to use useHistory" is about useHistory, even when the captions misheard it or are missing. */
export function matchTitle(changes: Change[], title: string, segments: Segment[]): ChangeMatch[] {
  const said = segments.map((s) => s.text).join(' ');
  return changes.filter((c) => findChangeIn(c, title, false, true).length && !c.excludes?.some((w) => hasPhrase(said, w)))
    .map((change) => ({ change, hits: [], via: 'title' as const }));
}

const RANK = { breaking: 0, moved: 1, minor: 2 } as const;
export const sortMatches = (matches: ChangeMatch[]): ChangeMatch[] =>
  matches.sort((a, b) => RANK[a.change.severity] - RANK[b.change.severity] || (a.hits[0]?.start ?? 0) - (b.hits[0]?.start ?? 0));
