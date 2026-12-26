/** After a bad answer: the words for a YouTube search that finds a tutorial about the same subject, for the version the user has. */
import type { Analysis } from './analyze.ts';
import { relevantChanges } from './match.ts';
import { hasFindings, type Other } from './report.ts';
import { escapeRegExp, findPhrase } from './text.ts';
import type { AppPack, TutorialInfo } from './types.ts';
import { fullName } from './versions.ts';

export interface Newer { label: string; query: string; url: string }

const NUMBER = String.raw`\d+(?:\.(?:\d+|x))*\+?`;
/** Words that say how something is taught, not what. */
const TEACHING = [
  /\[[^\]]*\]|\([^)]*\)|#\w+/g,
  /\b(?:in|under)\s+(?:just\s+|only\s+|under\s+)?(?:\d+\+?|one|an?|één)\s*(?:seconds?|seconden|minutes?|mins?|minuten|minuut|hours?|uur)\b/gi,
  /\b(?:part|episode|ep\.?|lesson|chapter|day|video|deel|les)\s*\d+\b/gi,
  /\b(?:19|20)\d\d\b/g,
  /\bfor\s+(?:absolute\s+|complete\s+|total\s+)?(?:beginners?|dummies|newbies|everyone)\b|\bvoor\s+beginners\b|\bbeginners?(?:['’]s)?(?:\s+to\s+(?:advanced|pro))?\b/gi,
  /\b(?:from\s+)?(?:zero\s+to\s+hero|scratch)\b|\bstep[- ]by[- ]step\b|\bstap\s+voor\s+stap\b|\beverything\s+you\s+need\s+to\s+know(?:\s+about)?\b/gi,
  /\b(?:(?:full|crash|complete|free|online|quick|ultimate|definitive|practical|easy|video)\s+)*(?:tutorials?|courses?|masterclass|bootcamp|walkthrough|guides?|training|handleiding|cursus|uitleg)\b/gi,
  /\b(?:documentation|docs|handbook|overview|cheat\s*sheet|quick\s+reference|beginnershandleiding)\b/gi,
  /\b(?:learn|leer|leren)\b|\bhow\s+(?:to|do\s+(?:i|you|we)|can\s+(?:i|you|we)|i|we)\b|\bhoe\s+(?:maak|gebruik|werkt|kun|kan|moet|werk)?\s*(?:je|ik|jij|u)?\b/gi,
  /\b(?:an?\s+)?(?:introduction|intro|inleiding|introductie|sneak\s+peek)(?:\s+(?:to|at|tot|in))?\b|\bgetting\s+started(?:\s+with)?\b|\bexplained\b/gi,
];
/** Words that mean nothing at the start or the end: "add a shadow to text in". */
const LOOSE = new Set(['a', 'an', 'the', 'in', 'on', 'with', 'using', 'use', 'for', 'to', 'of', 'and', 'or', 'by', 'from', 'at', 'via', 'is', 'are', 'do', 'does', 'your', 'my', 'our', 'we', 'i', 'you', 'it', 'its', 'this', 'that', 'be', 'about', 'all', 'vs', 'complete', 'comprehensive', 'ultimate', 'simple', 'easy', 'quick', 'understanding', 'basics', 'get', 'started', 'first', 'new', 'what', 'mastering', 'how-to',
  'een', 'het', 'de', 'met', 'voor', 'van', 'en', 'je', 'naar', 'op', 'om', 'te', 'dat', 'bij']);
const MAX_WORDS = 7;
const MAX_LENGTH = 60;

/** The new name of something old in the title: a search for "useHistory" only finds old tutorials again. Without a known new name the old one stays. */
function renew(text: string, pack: AppPack, { verdict }: Analysis): string {
  if (verdict.direction === 'newer') return text;
  for (const change of relevantChanges(pack, verdict.from, verdict.to)) {
    const written = change.newKeywords?.find((k) => /^<?[a-z][\w ./-]*$/i.test(k))?.replace('<', '');
    if (!written) continue;
    // The list has its keywords in small letters: "usenavigate" is useNavigate.
    const name = new RegExp(escapeRegExp(written), 'i').exec(change.new)?.[0] ?? written;
    let first = true;
    for (const old of change.keywords) {
      const [found] = findPhrase(text, old);
      if (!found) continue;
      text = `${text.slice(0, found.index)}${first ? name : ' '}${text.slice(found.index + found[0].length)}`;
      first = false;
    }
  }
  return text;
}

/** What a tutorial is about, without the application, its version and the words that every tutorial has: "add a shadow to text". */
export function topicOf({ title, address = '', channel }: Pick<TutorialInfo, 'title' | 'address' | 'channel'>, pack: AppPack, analysis: Analysis, packs: AppPack[] = []): string {
  // "HOW TO MAKE A TABLE IN WORD", but not "VLOOKUP in Excel".
  const calm = /[a-z]/.test(title) ? title : title.toLowerCase();
  // Only the names that a version can follow: "flexbox" tells that it is about CSS, but it is the subject too.
  // "Office 2016" is a version of Excel, while "out of office" is about something else.
  const shared = (name: string) => packs.filter((p) => p.app.detect.mentions.includes(name)).length > 1;
  const names = (p: AppPack) => [...new Set([p.app.name.toLowerCase(), ...p.app.detect.mentions])].sort((a, b) => b.length - a.length).map((n) => `${escapeRegExp(n)}${shared(n) ? '(?=\\s*v?\\d)' : ''}`).join('|');
  const kept = packs.map((p) => p.app.name).filter((n) => !n.includes(' '));
  // "GeeksforGeeks" and the name of the channel are no subject.
  const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const places = [letters(address.split(' | ').at(-1)!), letters(channel)];
  for (const part of calm.split(/\s+[-–—]\s+|\s*[|•·:：?!]+(?:\s+|$)/)) {
    if (letters(part).length > 3 && places.some((place) => place.includes(letters(part)))) continue;
    let text = part;
    // "Netflix clone with React 17": the version of another application is old too.
    for (const other of packs) if (other !== pack) text = text.replace(new RegExp(`(?<![\\w])(${names(other)})\\s*v?${NUMBER}(?![\\w])`, 'gi'), '$1');
    const named = `(?<![\\w])(?:microsoft\\s+|ms\\s+)?(?:${names(pack)})(?:\\s*(?:version\\s*)?v?${NUMBER})?(?:['’]s)?(?![\\w])`;
    // "with Django and React" becomes "with React", and "a pivot table in Excel" becomes "a pivot table".
    text = text.replace(new RegExp(`${named}\\s+(?:and|&|en)\\s+`, 'gi'), ' ').replace(new RegExp(`(?:\\b(?:in|with|using|for|to|of|about|met|voor|van)\\s+)?${named}`, 'gi'), ' ');
    for (const words of TEACHING) text = text.replace(words, ' ');
    text = renew(text.replace(new RegExp(`\\b(?:v|version\\s*)${NUMBER}(?![\\w])`, 'gi'), ' '), pack, analysis);
    const words = text.replace(/\p{Extended_Pictographic}|["“”*¶`]/gu, ' ')
      .replace(/\b(?:in|with|using|and|for)\s+(?=(?:in|with|using|and|for|&)\s)/gi, '').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w) || w === '&');
    const trim = () => {
      while (words.length && (/^(?:[\d.)+]+|&)$/.test(words[0]!) || LOOSE.has(words[0]!.toLowerCase().replace(/\W+$/, '')))) words.shift();
      while (words.length && (words.at(-1) === '&' || LOOSE.has(words.at(-1)!.toLowerCase().replace(/\W+$/, '')))) words.pop();
    };
    trim();
    while (words.length > MAX_WORDS || words.join(' ').length > MAX_LENGTH) words.pop();
    trim();
    // "Mail Merge" becomes "mail merge", while "TypeScript" and "VLOOKUP" stay as they are.
    const topic = words.map((w) => (/^[A-Z][a-z]+\W*$/.test(w) && !kept.includes(w.replace(/\W+$/, '')) ? w.toLowerCase() : w)).join(' ').replace(/[,.;、]+$/, '');
    if (/\p{L}{2}/u.test(topic)) return topic;
  }
  return '';
}

/** In January there is hardly anything from the new year yet. */
const yearOf = (now: number): number => new Date(now - 60 * 86_400_000).getUTCFullYear();

/** null when the tutorial is fine as it is, or when too little is known to send someone away from it. */
export function newerTutorial(pack: AppPack, analysis: Analysis, others: Other[], info: TutorialInfo, packs: AppPack[], now = Date.now()): Newer | null {
  const main = { pack, analysis };
  const { verdict, finding } = analysis;
  // Nothing could be read, but the tutorial itself says that it is for an older version.
  const older = verdict.kind === 'unknown' && verdict.direction === 'older' && !['date', 'none'].includes(finding.source) && !pack.app.living && !pack.app.continuous;
  const about = hasFindings(main) || older ? main : others.find(hasFindings);
  if (!about) return null;
  const { app } = about.pack;
  const unversioned = Boolean(app.living || app.continuous);
  const version = about.analysis.verdict.to;
  const name = unversioned ? app.name : fullName(app, version);
  // The year brings recent videos to the top. Not for someone with an older version: those would be about the newest one.
  const recent = unversioned || version === app.latestStable;
  // Posts have titles such as "Help please". What someone pasted stays on their own computer.
  const medium = info.medium ?? 'video';
  const topic = medium === 'post' || medium === 'text' ? '' : topicOf(info, about.pack, about.analysis, packs);
  const query = [name, topic || 'tutorial', recent && yearOf(now)].filter(Boolean).join(' ');
  return { label: `Find ${unversioned ? `newer ${name}` : name} tutorials`, query, url: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}` };
}
