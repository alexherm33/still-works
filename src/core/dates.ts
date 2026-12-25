/** Dates that are written on a page as text, in English or Dutch. */
const MONTHS = ['jan', 'feb', 'mar|maa', 'apr', 'may|mei', 'jun', 'jul', 'aug', 'sep', 'oct|okt', 'nov', 'dec'];
const NAMED = '(jan|feb|mar|maa|apr|may|mei|jun|jul|aug|sep|oct|okt|nov|dec)[a-z]*\\.?';
const PATTERNS: [RegExp, (m: RegExpExecArray) => [string, string, string]][] = [
  [new RegExp(`\\b${NAMED}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d\\d)\\b`, 'i'), (m) => [m[3]!, m[1]!, m[2]!]],
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${NAMED},?\\s+(20\\d\\d)\\b`, 'i'), (m) => [m[3]!, m[2]!, m[1]!]],
  [/\b(20\d\d)[-/](\d{1,2})[-/](\d{1,2})\b/, (m) => [m[1]!, m[2]!, m[3]!]],
];

/** "March 9th, 2019" becomes "2019-03-09". Empty when there is no date, or when it is today or later. */
export function readDate(text: string, now = Date.now()): string {
  for (const [pattern, parts] of PATTERNS) {
    const m = pattern.exec(text);
    if (!m) continue;
    const [year, month, day] = parts(m);
    const number = /^\d/.test(month) ? Number(month) : MONTHS.findIndex((names) => names.split('|').includes(month.slice(0, 3).toLowerCase())) + 1;
    const date = Date.UTC(Number(year), number - 1, Number(day));
    // News sites show today's date above every page.
    if (number < 1 || number > 12 || Number(day) > 31 || Number.isNaN(date) || date > now - 86_400_000) continue;
    return new Date(date).toISOString().slice(0, 10);
  }
  return '';
}

/** Looks for a date in the lines around the title, and tells "Updated on" apart. */
export function visibleDates(lines: string[], now = Date.now()): { published: string; updated: string } {
  const found = { published: '', updated: '' };
  for (const line of lines) {
    if (line.length > 160) continue;
    const date = readDate(line, now);
    if (!date) continue;
    const kind = /\b(?:updated|modified|edited|revised|reviewed|bijgewerkt|gewijzigd|laatst)\b/i.test(line) ? 'updated' : 'published';
    found[kind] ||= date;
  }
  return found;
}
