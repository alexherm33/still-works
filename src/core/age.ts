/** "3 years ago" next to a search result, in the language of the page. */
const UNITS = [['year', 365.25], ['month', 30.44], ['week', 7], ['day', 1], ['hour', 1 / 24], ['minute', 1 / 1440]] as const;
const plain = (s: string) => s.toLowerCase().replace(/[\s\u00a0\u202f]+/g, ' ').replace(/\./g, '').trim();
const DAY = 86_400_000;

/** The earliest and latest day it can mean: "3 years ago" is anything between 3 and 4 years. Null when it is not an age. */
export function readAge(text: string, language: string, now = Date.now()): { from: string; to: string } | null {
  const n = Number(/\d+/.exec(text)?.[0]);
  if (!n) return null;
  const wanted = plain(text);
  for (const [unit, days] of UNITS) {
    for (const style of ['long', 'short', 'narrow'] as const) {
      let phrase: string;
      try { phrase = plain(new Intl.RelativeTimeFormat(language || 'en', { style, numeric: 'always' }).format(-n, unit)); } catch { return null; }
      if (!wanted.includes(phrase)) continue;
      const day = (d: number) => new Date(now - d * days * DAY).toISOString().slice(0, 10);
      return { from: day(n + 1), to: day(n) };
    }
  }
  return null;
}
