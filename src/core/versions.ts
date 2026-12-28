import type { AppConfig, Segment, VersionFinding, TutorialInfo } from './types.ts';
import { isLinkLine } from './detect.ts';
import { digitsFromWords, escapeRegExp, excerpt, findPhrase, hasPhrase } from './text.ts';

const DAY = 86_400_000;
/** A version in the description or transcript may be this much newer than the video (alphas and betas). */
const BETA_WINDOW_DAYS = 365;

export const versionIndex = (app: AppConfig, version: string): number => app.releases.findIndex(([v]) => v === version);

/** Negative when a is older than b. Order comes from the release list, because "2023.2" is older than "6.0" in Unity. */
export const compareVersions = (app: AppConfig, a: string, b: string): number => versionIndex(app, a) - versionIndex(app, b);

export const releaseDate = (app: AppConfig, version: string): string => app.releases[versionIndex(app, version)]?.[1] ?? '';

/** "2026-12-25" becomes "Dec 2026". */
export const monthOf = (iso: string): string => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** The version with a name instead of a number, if it is one: New Outlook. */
export const editionOf = (app: AppConfig, version: string) => app.editions?.find((e) => e.version === version);

/** How a version is shown: "3.10", or "Oct 2021" for applications without version numbers. */
export function versionLabel(app: AppConfig, version: string): string {
  const [year, month] = version.split('-');
  return app.continuous && month ? `${MONTHS[Number(month) - 1]} ${year}` : editionOf(app, version)?.label ?? version;
}

/** With the name of the application: "Outlook 2016", but "New Outlook". */
export const fullName = (app: AppConfig, version: string): string => editionOf(app, version)?.label ?? `${app.name} ${versionLabel(app, version)}`;

/** True for videos from before the first release in the data file. */
export const isBeforeList = (app: AppConfig, iso: string): boolean => Date.parse(iso) < Date.parse(app.releases[0]![1]);

/** The newest release that existed on a date. Older videos get the first release in the list. */
export function versionAtDate(app: AppConfig, iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  if (isBeforeList(app, iso)) return app.releases[0]![0];
  let best = '';
  let bestDate = -Infinity;
  for (const [v, d] of app.releases) {
    const released = Date.parse(d);
    if (released <= t && released >= bestDate) { best = v; bestDate = released; }
  }
  return best;
}

/** A list that was checked on some day has every version up to then, so a tutorial from long before that is not about a later one. */
const AHEAD_DAYS = 183;

/**
 * "3.16" when that comes after everything on the list, else ''. Only what can be one of the next versions: "Python 101" is a course,
 * and "Excel 2027" can just as well be a course from 2027 as a new version.
 */
export function beyondList(app: AppConfig, written: string): string {
  if (app.continuous || app.living || app.rolling) return '';
  const newest = app.latestStable.split('.');
  const [newMajor = 0, newMinor] = newest.map(Number);
  const parts = written.toLowerCase().replace(/^v/, '').split('.').map((p) => p.replace(/[a-cx]$/, ''));
  const [major = 0, minor = 0] = parts.map(Number);
  if (newMajor > 1000) return '';
  const next = major > newMajor && major <= newMajor + 3;
  const nextMinor = newMinor !== undefined && major === newMajor && minor > newMinor && minor <= newMinor + 10;
  return next || nextMinor ? parts.filter(Boolean).slice(0, newest.length).join('.') : '';
}

interface Resolved { version: string; approximate: boolean }

/** Turns a written version ("2.8", "3.4.1", "Godot 4", "6000.0") into a known release. */
export function resolveVersion(app: AppConfig, written: string, published = ''): Resolved | null {
  const raw = written.toLowerCase().replace(/^v/, '').replace(/(?<=\d)[a-c]$/, '').replace(/\.x$/, '').replace(/(?<=\.\d)x$/, '');
  const parts = raw.split('.');
  const minor = parts.slice(0, 2).join('.');
  const known = (v: string) => versionIndex(app, v) >= 0;
  if (app.continuous) return null;

  if (raw === app.rolling) {
    const then = published ? versionAtDate(app, published) : raw;
    return { version: then, approximate: then !== raw };
  }
  if (known(raw)) return { version: raw, approximate: false };

  if (parts.length > 1) {
    if (app.seriesPrefixes?.includes(minor)) return fromSeries(app, (v) => v.startsWith(minor), published);
    if (known(minor)) return { version: minor, approximate: false };
    const alias = app.aliases[minor];
    if (alias) return { version: alias, approximate: false };
    const closest = app.floor ? app.releases.filter(([v]) => { const [a, b = '0'] = v.split('.'); return a === parts[0] && Number(b) <= Number(parts[1]); }).at(-1) : undefined;
    return closest ? { version: closest[0], approximate: false } : null;
  }
  return fromSeries(app, (v) => v.split('.')[0] === raw, published);
}

function fromSeries(app: AppConfig, inSeries: (v: string) => boolean, published: string): Resolved | null {
  const members = app.releases.filter(([v]) => inSeries(v));
  if (!members.length) return null;
  const t = Date.parse(published);
  const available = Number.isNaN(t) ? [] : members.filter(([, d]) => Date.parse(d) <= t);
  if (available.length) return { version: available.at(-1)![0], approximate: true };
  if (Number.isNaN(t)) return { version: members.at(-1)![0], approximate: true };
  // Nothing of this series existed yet: accept a beta, but not "Blender 4 Beginners" from 2021.
  const first = members[0]!;
  if (first === app.releases[0] && t < Date.parse(first[1])) return { version: first[0], approximate: true };
  return Date.parse(first[1]) <= t + BETA_WINDOW_DAYS * DAY ? { version: first[0], approximate: true } : null;
}

export interface Mention { version: string; approximate: boolean; index: number; length: number; group: number }

const NUMBER = String.raw`\d{1,4}(?:\.\d{1,2}){0,2}(?:\.?x)?[a-c]?`;
/** Measurements: "4.5 minutes", "2.8 million". */
const MEASURE = String.raw`(?!\s*(?:%|(?:k|m|mb|gb|cm|mm|km|meters?|metres?|units?|sec(?:ond)?s?|min(?:ute)?s?|hours?|hrs?|days?|weeks?|months?|years?|million|thousand|percent|dollars?|euros?|times|fps|px)\b))`;
/** Countable things: "Blender 5 tips". Only for whole numbers with a space before them, so "UE5 tips" and "Blender 2.8 tips" stay versions. */
const COUNTED = String.raw`(?:(?<=\.\d{1,2}(?:\.?x|[a-c])?)|(?<=[a-z]\d{1,2})|(?!\s*(?:tips|tricks|things|ways|steps|secrets|(?:\w+\s+)?mistakes|questions|exercises|functions|formulas|programs|models|projects|tutorials|add-?ons|assets|shortcuts|tools|modifiers|examples|free)\b))`;
/** "Next.js 16:00" is a time in a list of chapters. */
const CLOCK = String.raw`(?!:\d\d)`;
const UNIT = CLOCK + MEASURE + COUNTED;

const namesOf = (app: AppConfig): string => [...app.detect.mentions].sort((a, b) => b.length - a.length).map((n) => escapeRegExp(n).replace(/ /g, '\\s+')).join('|');
/** The name of the application with a number right after it. */
const leadOf = (app: AppConfig): RegExp => new RegExp(`(?<![\\w@/.])(?:${namesOf(app)})(?:\\s+3d)?(?:\\s*[(\\[]?\\s*\\b(?:version|ver\\.?|release|lts|beta|alpha))?\\s*[-–:(\\[|@]?\\s*v?(${NUMBER})(?![\\w])(?!\\.\\d)${UNIT}`, 'gi');
/** "react-bootstrap@2.0.0" is not a version of Bootstrap. */
const isOther = (app: AppConfig, text: string, m: RegExpExecArray): boolean => Boolean(app.detect.notWith?.some((n) => findPhrase(text, n).some((o) => o.index < m.index && o.index + o[0].length > m.index)));

/** Finds versions that are clearly tied to the application's name, plus lists and ranges that follow ("Blender 2.8, 2.9 and 3.0"). */
export function findMentions(app: AppConfig, text: string, published = ''): Mention[] {
  const names = namesOf(app);
  const lead = leadOf(app);
  const next = new RegExp(`^\\s*(?:\\+|lts)?\\s*(,|/|&|\\+|and|or|to|through|until|up to|-|–|—)\\s*(?:(?:${names})\\s*)?v?(\\d{1,4}\\.\\d{1,2}(?:\\.\\d{1,2})?(?:\\.?x)?)(?![\\w])(?!\\.\\d)${UNIT}`, 'i');
  const found: Mention[] = [];
  let group = 0;
  for (const m of text.matchAll(lead)) {
    const written = m[1]!;
    const at = m.index + m[0].lastIndexOf(written);
    const first = resolveVersion(app, written, published);
    if (!first || beyondList(app, written) || isOther(app, text, m as RegExpExecArray)) continue;
    group++;
    found.push({ ...first, index: at, length: written.length, group });
    let end = at + written.length;
    let previous = first.version;
    for (let n: RegExpExecArray | null; (n = next.exec(text.slice(end))); ) {
      const more = resolveVersion(app, n[2]!, published);
      if (!more) break;
      const span = { index: end, length: n[0].length, group };
      if (/^(to|through|until|up to|-|–|—)$/i.test(n[1]!)) {
        for (let i = versionIndex(app, previous) + 1; i < versionIndex(app, more.version); i++) found.push({ version: app.releases[i]![0], approximate: false, ...span });
      }
      found.push({ ...more, ...span });
      previous = more.version;
      end += n[0].length;
    }
  }
  return found;
}

/** The last words before a place in the text. Enough for every rule below, and it keeps a very long text fast. */
const wordsBefore = (text: string, index: number): string => text.slice(Math.max(0, index - 160), index);

/** "20 best interview questions", "Python 4 everybody": a number that says how many, or that means "for". */
const NOT_NEXT = /^\s+(?:(?:[\w-]+\s+){0,2}(?:tips|tricks|things|ways|steps|secrets|mistakes|questions|exercises|functions|programs|models|projects|apps|tutorials|lessons|videos|add-?ons|libraries|packages|tools|examples|days|hours|minutes)|(?:absolute\s+|complete\s+|total\s+)?(?:beginners?|every(?:body|one)|dummies|kids|noobs|newbies|developers?|devs|data)(?!\s+(?:tutorial|course|guide)))\b/i;

/** A version after the ones on the list: "Python 3.16" while the list ends at 3.15. `dated` is false when nothing says how old the text is; then a whole number is not enough. */
function findBeyond(app: AppConfig, text: string, dated: boolean, bare = false): { version: string; index: number; length: number }[] {
  const leads = [...text.matchAll(leadOf(app))].filter((m) => !isOther(app, text, m as RegExpExecArray));
  // "Blender Beginner Tutorial 6.1", but not "From Blender to Unreal Engine 6.1".
  const loose = bare && app.detect.bareVersions ? [...text.matchAll(BARE)].filter((m) => /\b(?:tutorial|course|guide|lesson|basics|version|release|update)\W{0,3}$/i.test(wordsBefore(text, m.index))) : [];
  return [...leads, ...loose].flatMap((m) => {
    const version = beyondList(app, m[1]!);
    const whole = !m[1]!.includes('.');
    if (!version || (whole && (!dated || NOT_NEXT.test(text.slice(m.index + m[0].length))))) return [];
    return [{ version, index: m.index + m[0].lastIndexOf(m[1]!), length: m[1]!.length }];
  });
}

const BARE = new RegExp(`(?<![\\w.:$€#])v?(\\d{1,4}\\.\\d{1,2}(?:\\.\\d{1,2})?(?:\\.?x)?)(?![\\w:])(?!\\.\\d)${UNIT}`, 'gi');

/** "Blender Beginner Tutorial 2.8": in a title a decimal that is a real release counts without the name right before it. */
function bareInTitle(app: AppConfig, title: string, published: string): Mention[] {
  return [...title.matchAll(BARE)].flatMap((m, group) => {
    const r = resolveVersion(app, m[1]!, published);
    return r ? [{ ...r, index: m.index, length: m[0].length, group }] : [];
  });
}

/** Talking about another version than the one in use: "unlike Blender 2.7", "in older versions like ...". */
const COMPARISON = /\b(unlike|before|prior to|older?|previous(?:ly)?|used to|earlier|back in|since|than|instead of|coming from|not|upgrade from|switched from|was in|until)\b(?:[^.!?]|\.(?=[a-z])){0,40}$/i;
/** In a text: "introduced in Next.js 9.3" or "new in Python 3.14". That is about one feature, not about the version the text was written for. */
const FEATURE = /\b(?:introduced|added|available|new|new features?|(?:new )?addition|starting|became|deprecated|removed|supported|as)(?:\s+(?:it|this|that|them|only|support))?\s+(?:in|with|from|since|of)\b(?:[^.!?]|\.(?=[a-z])){0,25}$/i;
/** "If you have Excel 365, you can also ..." */
const CONDITION = /\b(?:if|when|unless|in case|for those)\b(?:[^.!?]|\.(?=[a-z])){0,25}\b(?:have|has|use|using|on|run|running|still|with|own)\b(?:[^.!?]|\.(?=[a-z])){0,30}$/i;
/** "Will be removed in Python 3.16" is a warning in a tutorial for an older version. */
const AHEAD = /\b(?:removed?|removal|deprecated?|deprecation|dropped|gone|unsupported|coming|planned|expected|scheduled|chang(?:es?|ed)|will|warning|error|next|upcoming|future)\b[^!?]{0,60}$/i;
const IN_USE = /\b(using|use|i'm in|i am in|we're in|we are in|running|recorded in|recorded with|made in|made with|made for|working in|works? (?:in|with)|for|this is|version|welcome to|in)\b(?:[^.!?]|\.(?=[a-z])){0,25}$/i;

export function detectVersion(app: AppConfig, video: TutorialInfo, segments: Segment[]): VersionFinding {
  const { published } = video;
  if (app.living) return { source: 'date', versions: ['now'], approximate: false, snippet: published.slice(0, 10) };
  if (app.continuous) return fromDate(app, published);
  const uploaded = Date.parse(published);
  const written = (video.medium ?? 'video') !== 'video';
  // The text of a page can be edited later, and its title and description say what it is about now.
  const edited = written ? Date.parse(video.updated ?? '') : NaN;
  const latest = edited > uploaded ? edited : uploaded;
  const plausible = (m: Mention) => Number.isNaN(uploaded) || Date.parse(releaseDate(app, m.version)) <= latest + BETA_WINDOW_DAYS * DAY;
  const passing = (before: string) => written && (FEATURE.test(before) || CONDITION.test(before));
  const finding = (source: VersionFinding['source'], mentions: Mention[], snippet: string, start?: number): VersionFinding => ({
    source, snippet, ...(start === undefined ? {} : { start }),
    versions: [...new Set(mentions.map((m) => m.version))].sort((a, b) => compareVersions(app, a, b)),
    approximate: mentions.every((m) => m.approximate),
    ...(mentions.every((m) => m.approximate) && isBeforeList(app, published) ? { beforeList: true } : {}),
  });

  // Without a date only an exact number such as 3.16 is enough.
  const dated = !Number.isNaN(latest);
  const recent = !dated || latest >= Date.parse(app.checked) - AHEAD_DAYS * DAY;
  const beyond = (source: VersionFinding['source'], version: string, snippet: string, start?: number): VersionFinding => ({
    source, versions: [app.latestStable], unlisted: version, approximate: false, snippet, ...(start === undefined ? {} : { start }),
  });

  const named = findMentions(app, video.title, published);
  const inTitle = named.length || !app.detect.bareVersions ? named : bareInTitle(app, video.title, published).filter(plausible);
  if (inTitle.length) return refine(app, finding('title', inTitle, video.title), video, segments);
  // The title of a question can be a warning about a later version. The title of a video or an article says what it is about.
  const nextInTitle = recent ? findBeyond(app, video.title, dated, true).find((m) => !['answer', 'post'].includes(video.medium ?? '') || !AHEAD.test(wordsBefore(video.title, m.index))) : undefined;
  if (nextInTitle) return beyond('title', nextInTitle.version, video.title);
  const edition = app.editions?.find((e) => e.phrases.some((p) => hasPhrase(video.title, p)) && !e.unless?.some((p) => hasPhrase(video.title, p)));
  const asMention = edition && { version: edition.version, approximate: false, index: 0, length: 0, group: 0 };
  if (asMention && plausible(asMention)) return finding('title', [asMention], video.title);

  // The documentation of an older version: docs.djangoproject.com/en/3.2/intro/.
  const link = video.medium === 'page' ? app.versionLinks?.find((l) => video.id.includes(`://${l}`)) : undefined;
  const inLink = (link && /^\d+(?:\.\d+)?(?=\/|$)/.exec(video.id.split(link)[1]!)?.[0]) ?? '';
  if (beyondList(app, inLink)) return beyond('transcript', beyondList(app, inLink), video.id.replace(/^https?:\/\//, ''));
  const own = link && resolveVersion(app, inLink, published);
  if (own) return finding('transcript', [{ ...own, index: 0, length: 0, group: 0 }], video.id.replace(/^https?:\/\//, ''));

  for (const line of video.description.split('\n')) {
    if (isLinkLine(line)) continue;
    const mentions = findMentions(app, line, published).filter((m) => (written || plausible(m)) && !COMPARISON.test(wordsBefore(line, m.index)) && !passing(wordsBefore(line, m.index)));
    if (mentions.length) return finding('description', mentions, line.trim());
  }

  if (recent) for (const line of video.description.split('\n')) {
    if (isLinkLine(line)) continue;
    const next = findBeyond(app, line, dated).find((m) => ![COMPARISON, FEATURE, CONDITION, AHEAD].some((r) => r.test(wordsBefore(line, m.index))));
    if (next) return beyond('description', next.version, line.trim());
  }

  const estimate = fromDate(app, published);
  const spoken = spokenVersion(app, segments, published, plausible, passing)
    // Without a date, a remark such as "new in React 16.8" is still better than nothing.
    ?? (written && !estimate.versions.length ? spokenVersion(app, segments, published, plausible, (before) => CONDITION.test(before)) : null);
  if (spoken) return finding('transcript', [spoken.mention], spoken.snippet, spoken.start);
  const saidNext = recent ? spokenBeyond(app, segments, dated) : null;
  if (saidNext) return beyond('transcript', saidNext.version, saidNext.snippet, saidNext.start);

  const linked = linkedVersion(app, segments, published);
  if (linked) return linked.unlisted ? beyond('transcript', linked.unlisted, linked.snippet, linked.start) : finding('transcript', [linked.mention], linked.snippet, linked.start);
  for (const topic of video.topics ?? []) {
    const exact = findMentions(app, topic, published).filter((m) => !m.approximate);
    if (exact.length) return finding('tag', exact, topic);
  }

  const old = legacyVersion(app, estimate.versions[0] ?? '', published, segments);
  return old ?? estimate;
}

/** The version in the address or the installed package that the code uses: "npm/bootstrap@4.5.2/dist", "vue": "^2.6.11" or "django==4.2". Two different ones say nothing. */
function linkedVersion(app: AppConfig, segments: Segment[], published: string): { mention: Mention; unlisted: string; snippet: string; start: number } | null {
  const any = (names: string[]) => [...new Set(names)].map(escapeRegExp).join('|');
  const npm = app.npm && any([...app.npm, ...app.detect.mentions.filter((m) => !/\s/.test(m))]);
  const ways = [
    ...(npm ? [`/(?:twitter-)?(?:${npm})[@/]v?`, `["'](?:${npm})["']\\s*:\\s*["'][\\^~]?v?`] : []),
    ...(app.pip ? [`(?<![\\w.-])(?:${any(app.pip)})(?:\\[[^\\]]*\\])?\\s*[=~]=\\s*`] : []),
    ...(app.versionLinks ? [any(app.versionLinks)] : []),
  ];
  if (!ways.length) return null;
  const re = new RegExp(`(?:${ways.join('|')})(\\d+(?:\\.\\d+){0,2})(?![\\w])`, 'gi');
  const found = segments.flatMap(({ text, start }) => [...text.matchAll(re)].flatMap((m) => {
    const unlisted = beyondList(app, m[1]!);
    const known = unlisted ? { version: app.latestStable, approximate: false } : resolveVersion(app, m[1]!, published);
    return known ? [{ mention: { ...known, index: m.index, length: m[0].length, group: 0 }, unlisted, snippet: excerpt(text, m.index, m[0].length, 20), start }] : [];
  }));
  return found[0] && found.every((f) => f.mention.version === found[0]!.mention.version && f.unlisted === found[0]!.unlisted) ? found[0] : null;
}

function fromDate(app: AppConfig, published: string): VersionFinding {
  const estimate = versionAtDate(app, published);
  if (!estimate) return { source: 'none', versions: [], approximate: false, snippet: '' };
  return { source: 'date', versions: [estimate], approximate: !app.continuous, snippet: published.slice(0, 10), ...(isBeforeList(app, published) ? { beforeList: true } : {}) };
}

/** Python 2 was still taught years after Python 3 came out, so for such tutorials the code itself is the better witness. `estimate` is the version by date, or ''. */
function legacyVersion(app: AppConfig, estimate: string, published: string, segments: Segment[]): VersionFinding | null {
  for (const { version, until, signs, unless } of app.legacy ?? []) {
    // Code that still worked in version 4 can just as well be from version 3, when the date says so.
    if (Date.parse(published) >= Date.parse(until ?? '') || (estimate && compareVersions(app, estimate, version) < 0)) continue;
    // "data-toggle is now data-bs-toggle": a text that knows the new name is not old.
    if (unless && segments.some(({ text }) => unless.some((u) => hasPhrase(text, u)))) continue;
    for (const { text, start } of segments) {
      const sign = signs.map((s) => findPhrase(text, s)[0]).find(Boolean);
      if (sign) return { source: 'date', versions: [version], approximate: true, sign: sign[0], snippet: excerpt(text, sign.index, sign[0].length), start };
    }
  }
  return null;
}

/** "Godot 4" in the title and "Godot 4.2" in the description: keep the exact one. */
function refine(app: AppConfig, finding: VersionFinding, video: TutorialInfo, segments: Segment[]): VersionFinding {
  if (!finding.approximate) return finding;
  const series = finding.versions[0]!.split('.')[0];
  const exact = detectVersion(app, { ...video, title: '' }, segments);
  const usable = !exact.approximate && exact.versions.length > 0 && exact.versions.every((v) => v.split('.')[0] === series);
  return usable ? exact : finding;
}

/** Only when someone says that they use it, because many tutorials warn about what a later version will change. */
function spokenBeyond(app: AppConfig, segments: Segment[], dated: boolean): { version: string; snippet: string; start: number } | null {
  for (const [i, { text: line, start }] of segments.entries()) {
    const own = digitsFromWords(line);
    const text = `${own} ${digitsFromWords(segments[i + 1]?.text ?? '')}`;
    for (const { version, index, length } of findBeyond(app, text, dated)) {
      if (index > own.length + 12) continue;
      const before = `${digitsFromWords(segments[i - 1]?.text.slice(-200) ?? '')} ${wordsBefore(text, index)}`;
      if (/\b(?:using|use|running|installed|installing|recorded (?:in|with)|written (?:in|for|with)|this is|i'm on|we're on)\b[^.!?]{0,30}$/i.test(before) && ![COMPARISON, FEATURE, CONDITION, AHEAD].some((r) => r.test(before))) return { version, snippet: excerpt(text, index, length), start };
    }
  }
  return null;
}

function spokenVersion(app: AppConfig, segments: Segment[], published: string, plausible: (m: Mention) => boolean, passing: (before: string) => boolean) {
  if (!segments.length) return null;
  const tally = new Map<string, { score: number; mention: Mention; snippet: string; start: number }>();
  segments.forEach((seg, i) => {
    // Join with the next line: captions often break between "blender" and "2.8".
    const own = digitsFromWords(seg.text);
    const text = `${own} ${digitsFromWords(segments[i + 1]?.text ?? '')}`;
    for (const mention of findMentions(app, text, published)) {
      if (mention.index > own.length + 12 || !plausible(mention)) continue;
      if (mention.index > own.length && findMentions(app, digitsFromWords(segments[i + 1]!.text), published).length) continue;
      const before = `${digitsFromWords(segments[i - 1]?.text.slice(-200) ?? '')} ${wordsBefore(text, mention.index)}`;
      if (COMPARISON.test(before) || passing(before)) continue;
      const score = (IN_USE.test(before) ? 3 : 1) - (mention.approximate ? 0.5 : 0);
      const entry = tally.get(mention.version);
      if (entry) entry.score += score;
      else tally.set(mention.version, { score, mention, snippet: excerpt(text, mention.index, mention.length), start: seg.start });
    }
  });
  const ranked = [...tally.values()].sort((a, b) => b.score - a.score || compareVersions(app, b.mention.version, a.mention.version));
  return ranked[0] ?? null;
}
