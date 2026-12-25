/**
 * Optional. A local model may only point at things in the transcript: interface terms that captions misheard, and version mentions.
 * Everything it returns is checked against the transcript and the data file, so it cannot add changes of its own.
 */
import type { AppPack, Change, ChangeMatch, Segment } from '../core/types.ts';
import { resolveVersion } from '../core/versions.ts';
import { findChangeIn, sortMatches } from '../core/match.ts';
import { digitsFromWords } from '../core/text.ts';

export const LINES_PER_REQUEST = 60;
export const MAX_REQUESTS = 12;

export interface Extracted { steps: { line: number; term: string }[]; versions: { line: number; version: string }[] }

export function prompt(appName: string, segments: Segment[], offset: number): { role: string; content: string }[] {
  return [
    { role: 'system', content: `You read auto-generated captions of a ${appName} tutorial. Captions often mishear interface names. List every ${appName} menu, button, node, tool or setting that is mentioned, with its correct spelling, and every ${appName} version number. Use only what is in the captions. Do not say what changed or give advice. Reply with JSON only: {"steps":[{"line":12,"term":"Name"}],"versions":[{"line":3,"version":"2.8"}]}` },
    { role: 'user', content: segments.map((s, i) => `${offset + i}: ${s.text}`).join('\n') },
  ];
}

/** Accepts plain JSON or JSON inside a code block. Anything malformed becomes "nothing found". */
export function parseReply(reply: string): Extracted {
  const empty: Extracted = { steps: [], versions: [] };
  const a = reply.indexOf('{');
  const b = reply.lastIndexOf('}');
  if (a < 0 || b <= a) return empty;
  try {
    const data = JSON.parse(reply.slice(a, b + 1)) as Record<string, unknown>;
    const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null) : []);
    return {
      steps: list(data.steps).filter((s) => Number.isInteger(s.line) && typeof s.term === 'string').map((s) => ({ line: s.line as number, term: (s.term as string).slice(0, 80) })),
      versions: list(data.versions).filter((s) => Number.isInteger(s.line) && /^(string|number)$/.test(typeof s.version)).map((s) => ({ line: s.line as number, version: String(s.version).slice(0, 12) })),
    };
  } catch { return empty; }
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
}

/** Whether something in the text could have been misheard from the term: "must grave" for "musgrave". */
export function soundsLike(term: string, text: string): boolean {
  const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const goal = squash(term);
  if (goal.length < 4) return false;
  const words = text.split(/\s+/).map(squash).filter(Boolean);
  const size = term.trim().split(/\s+/).length;
  for (let n = Math.max(1, size - 1); n <= size + 2; n++) {
    for (let i = 0; i + n <= words.length; i++) {
      const candidate = words.slice(i, i + n).join('');
      if (Math.abs(candidate.length - goal.length) <= goal.length * 0.35 && distance(candidate, goal) <= goal.length * 0.3) return true;
    }
  }
  return false;
}

const around = (segments: Segment[], line: number) => segments.slice(Math.max(0, line - 1), line + 2).map((s) => s.text).join(' ');

/** Turns confirmed terms into matches. Changes the normal rules already found are left alone. */
export function confirmSteps(extracted: Extracted, relevant: Change[], segments: Segment[], found: ChangeMatch[], reverse: boolean): ChangeMatch[] {
  const extra = new Map<string, ChangeMatch>();
  for (const { line, term } of extracted.steps) {
    const segment = segments[line];
    if (!segment) continue;
    const context = around(segments, line);
    for (const change of relevant) {
      if (found.some((m) => m.change.id === change.id)) continue;
      if (!findChangeIn({ ...change, requires: undefined }, term, reverse).length || !soundsLike(term, context)) continue;
      if (change.requires && !change.requires.some((w) => `${context} ${term}`.toLowerCase().includes(w))) continue;
      if (change.excludes?.some((w) => context.toLowerCase().includes(w))) continue;
      const match = extra.get(change.id) ?? { change, hits: [], via: 'ai' as const };
      if (!match.hits.some((h) => h.start === segment.start)) match.hits.push({ start: segment.start, text: segment.text, phrase: term });
      extra.set(change.id, match);
    }
  }
  return sortMatches([...found, ...extra.values()]);
}

/** A version only counts when its digits are really in the captions at that spot. */
export function confirmVersion({ app }: AppPack, extracted: Extracted, segments: Segment[], published: string): { version: string; start: number; snippet: string } | null {
  for (const { line, version } of extracted.versions) {
    const segment = segments[line];
    const written = version.replace(/^[^\d]+/, '');
    if (!segment || !/^\d{1,4}\.\d{1,2}/.test(written)) continue;
    const inText = new RegExp(`(?<![\\d.])${written.replace(/\./g, '\\.')}(?![\\d])`).test(digitsFromWords(around(segments, line)));
    const resolved = inText ? resolveVersion(app, written, published) : null;
    if (resolved) return { version: resolved.version, start: segment.start, snippet: segment.text };
  }
  return null;
}
