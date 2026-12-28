import type { Segment } from './types.ts';

export const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const SMALL: Record<string, string> = {
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
};

/** Captions sometimes spell versions out: "two point eight" becomes "2.8". Length may change, so use for reading only. */
export function digitsFromWords(text: string): string {
  const num = Object.keys(SMALL).join('|');
  return text.replace(new RegExp(`\\b(${num}|\\d)\\s+point\\s+(${num}|\\d{1,2})(?:\\s+(${num}))?\\b`, 'gi'), (_m, a: string, b: string, c?: string) =>
    `${SMALL[a.toLowerCase()] ?? a}.${SMALL[b.toLowerCase()] ?? b}${c ? SMALL[c.toLowerCase()] : ''}`);
}

/** What "…" stands for in a phrase: anything within the same brackets, so that "resample(…how=" does not run on into the next call. */
const WITHIN = String.raw`(?:[^()[\]]|\([^()]*\)|\[[^[\]]*\]){0,200}?`;

/** A regex that finds the phrase as whole words, with flexible white space and an optional plural s. */
export function phraseRegExp(phrase: string): RegExp {
  const body = phrase.trim().split(/\s+/).map(escapeRegExp).join('[\\s,]+').replaceAll('…', () => WITHIN);
  const before = /^\w/.test(phrase) ? '(?<![\\w])' : '';
  // Setting a value is something else than comparing with it.
  const after = /\w$/.test(phrase) ? '(?:s)?(?![\\w])' : /=$/.test(phrase) ? '(?!=)' : '';
  return new RegExp(before + body + after, 'gi');
}

const cache = new Map<string, RegExp>();
export function findPhrase(text: string, phrase: string): RegExpExecArray[] {
  let re = cache.get(phrase);
  if (!re) cache.set(phrase, (re = phraseRegExp(phrase)));
  return [...text.matchAll(re)] as RegExpExecArray[];
}
export const hasPhrase = (text: string, phrase: string): boolean => findPhrase(text, phrase).length > 0;

/** Longer than any word. Code without spaces and languages such as Chinese have no place to stop. */
const LONGEST_WORD = 40;

/** Cuts a readable excerpt around a position without breaking words. */
export function excerpt(text: string, index: number, length: number, room = 70): string {
  const from = Math.max(0, index - room);
  const to = Math.min(text.length, index + length + room);
  let a = from;
  let b = to;
  while (a > 0 && from - a < LONGEST_WORD && /\S/.test(text[a - 1]!)) a--;
  while (b < text.length && b - to < LONGEST_WORD && /\S/.test(text[b]!)) b++;
  // Not through the middle of an emoji.
  if (/[\uDC00-\uDFFF]/.test(text[a] ?? '')) a++;
  if (/[\uD800-\uDBFF]/.test(text[b - 1] ?? '')) b--;
  const body = text.slice(a, b).replace(/\s+/g, ' ').trim();
  return `${a > 0 ? '… ' : ''}${body}${b < text.length ? ' …' : ''}`;
}

/** Captions of a video without speech only have lines such as "[Music]". */
export const hasSpeech = (segments: Segment[]): boolean => segments.map((s) => s.text.replace(/\[[^\]]*\]|[♪♫]/g, ' ')).join(' ').split(/\s+/).filter(Boolean).length >= 5;

const ENGLISH = new Set(['the', 'and', 'to', 'you', 'of', 'a', 'is', 'it', 'this', 'that', 'in', 'so', 'we', "it's", "i'm", 'going', 'your']);
export function looksEnglish(segments: Segment[]): boolean {
  // The menu above an article says little about its language, so whole sentences go first.
  const sentences = segments.filter((s) => s.text.split(/\s+/).length >= 6);
  const words = (sentences.length >= 5 ? sentences : segments).slice(0, 80).map((s) => s.text).join(' ').toLowerCase().split(/\s+/);
  return words.filter((w) => ENGLISH.has(w)).length / Math.max(1, words.length) >= 0.12;
}
