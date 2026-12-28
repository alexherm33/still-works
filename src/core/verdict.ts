import type { AppPack, ChangeMatch, CommentEvidence, Confidence, Medium, TranscriptState, Verdict, VerdictKind, VersionFinding } from './types.ts';
import { compareVersions, editionOf, fullName, monthOf, versionLabel } from './versions.ts';
import { WORDS } from './words.ts';
import { changesBetween } from './match.ts';
import { peopleReportingProblems } from './comments.ts';

/** Raise this when the rules change, so cached results are thrown away. */
export const RULES_VERSION = 13;

export const LABELS: Record<VerdictKind, string> = {
  works: 'Still works',
  some: 'Some steps probably changed',
  outdated: 'Mostly outdated',
  unknown: 'Not enough information',
};

interface Input {
  pack: AppPack;
  finding: VersionFinding;
  userVersion: string;
  transcript: TranscriptState;
  matches: ChangeMatch[];
  comments: CommentEvidence[];
  medium?: Medium;
  published?: string;
  updated?: string;
  now?: number;
}

/** After this many days without a check, new releases are probably missing from the list. */
const FRESH_DAYS = 183;
export const isStale = (checked: string, now = Date.now()): boolean => now - Date.parse(checked) > FRESH_DAYS * 86_400_000;
const down: Record<Confidence, Confidence> = { high: 'medium', medium: 'low', low: 'low' };

/** The tutorial version to compare with: the user's own if it is covered, else the closest older one, else the oldest newer one. */
export function effectiveVersion({ app }: AppPack, finding: VersionFinding, userVersion: string): string {
  if (finding.versions.includes(userVersion)) return userVersion;
  const older = finding.versions.filter((v) => compareVersions(app, v, userVersion) < 0);
  return older.at(-1) ?? finding.versions[0] ?? '';
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The first rule that fits wins. The same rules are written out in README.md; keep them in step. */
export function decide({ pack, finding, userVersion, transcript, matches, comments, medium = 'video', published = '', updated = '', now }: Input): Verdict {
  const { app } = pack;
  const words = WORDS[medium];
  const label = (v: string) => versionLabel(app, v);
  const from = effectiveVersion(pack, finding, userVersion);
  const stale = isStale(app.checked, now);
  const base = { from, to: userVersion, baseline: [], reasons: [], confidenceNotes: [] };

  // Rule 1: without a version or date there is no gap to look at. Old names in the text still count, but never for more than "some".
  if (!from) {
    const reasons = [`No ${app.name} version or ${words.date} was found.`];
    const telling = matches.some((m) => m.change.severity !== 'minor');
    if (telling) reasons.push(`The ${matches.every((m) => m.via === 'title') ? 'title' : words.text} does mention ${plural(matches.length, 'thing')} that changed in ${app.name} at some point.`);
    return { ...base, kind: telling ? 'some' : 'unknown', confidence: 'low', direction: 'unknown', reasons };
  }

  const order = compareVersions(app, from, userVersion);
  const { unlisted } = finding;
  const direction = unlisted ? 'newer' : app.living ? 'older' : order === 0 ? 'same' : order < 0 ? 'older' : 'newer';
  const { confidence, notes } = rate(pack, finding, transcript, medium, published, updated);
  const result = (kind: VerdictKind, reasons: string[], baseline = [] as Verdict['baseline']): Verdict =>
    ({ kind, confidence, from, to: userVersion, direction, reasons, confidenceNotes: notes, baseline });

  const estimated = finding.source === 'date' && !app.continuous ? ' (estimated)' : '';
  const madeFor = unlisted ? `It was made for ${app.name} ${unlisted}` : app.continuous ? `It is from ${label(from)}` : `It was made for ${fullName(app, from)}${estimated}`;
  const gap = app.continuous ? `since ${label(from)}` : `between ${label(from)}${estimated} and ${label(userVersion)}`;
  // An old list can miss changes, so it can say less about what still works. What it does find stays true.
  const outdatedList = () => { if (stale) notes.push(`The change list was last checked in ${monthOf(app.checked)}, so newer changes are missing.`); };
  if (direction === 'same') {
    outdatedList();
    const same = result('works', [app.continuous ? `${madeFor}, so it is about ${app.name} as it is now.` : `${madeFor}, the version you use.`]);
    return stale ? { ...same, confidence: down[same.confidence] } : same;
  }

  const certain = matches.filter((m) => m.via !== 'ai');
  const breaking = certain.filter((m) => m.change.severity === 'breaking').length;
  const noticeable = matches.filter((m) => m.change.severity !== 'minor').length;
  const minor = matches.length - noticeable;
  const people = direction === 'older' ? peopleReportingProblems(comments) : 0;
  const baseline = direction === 'older' ? changesBetween(pack, from, userVersion).filter((c) => c.baseline) : [];

  const titles = matches.filter((m) => m.via === 'title').length;
  const where = !titles ? `${words.text} mentions` : titles === matches.length ? 'title mentions' : `title and ${words.text} mention`;

  const reasons: string[] = [];
  if (unlisted) reasons.push(`${madeFor}. That is newer than the list of changes, which goes up to ${label(app.latestStable)}.`);
  else if (direction === 'newer') reasons.push(editionOf(app, from) ? `${madeFor} and you use ${fullName(app, userVersion)}.` : `${madeFor}, which is newer than your ${label(userVersion)}.`);
  if (matches.length) {
    reasons.push(direction === 'newer'
      ? `The ${words.text} mentions ${plural(matches.length, 'thing')} your version may not have.`
      : `The ${where} ${plural(matches.length, 'thing')} ${app.living ? `on the list of outdated ${app.name}` : `that changed ${gap}`}.`);
  }
  if (people) reasons.push(`${plural(people, 'commenter')} ${people === 1 ? 'reports' : 'report'} a difference in a newer version.`);
  for (const c of baseline) reasons.push(`${c.change} That affects almost every older tutorial.`);

  // Rule 2: needs changes that the tutorial itself names. A version gap alone can never get here.
  if (direction === 'older' && (breaking >= 3 || (breaking >= 2 && people >= 2))) return result('outdated', reasons, baseline);

  // Rule 3.
  // An outdated part of HTML, CSS or JavaScript that browsers still accept is no reason to doubt the tutorial, however many there are.
  if (noticeable >= 1 || (minor >= 3 && !app.living) || people >= 2 || baseline.length) return result('some', reasons, baseline);

  // Nothing is known about a version that came out after the list was made, so "still works" would be a guess.
  if (unlisted) {
    reasons.push(`What changed in ${unlisted} is not known here yet.`);
    return { ...result('unknown', reasons), confidence: 'low' };
  }

  // Rule 4: silence only means something if the transcript was actually read, and never proves it completely.
  if (transcript === 'ok' && finding.beforeList && !matches.length) {
    reasons.push(`It is older than ${app.name} ${label(from)}, where the change list starts, so changes from before that are unknown.`);
    return result('unknown', reasons);
  }
  if (transcript === 'ok') {
    notes.push('Only changes on the list were checked, so small differences are possible.');
    if (!matches.length) reasons.push(app.living ? `The ${words.text} mentions nothing on the list of outdated ${app.name}.` : `The ${words.text} mentions none of the known changes ${gap}.`);
    else reasons.push(app.living ? 'Browsers still accept that, but there is a better way now.' : 'Those are small: something was renamed or is on its way out.');
    outdatedList();
    const limited = confidence === 'high' ? 'medium' : confidence;
    return { ...result('works', reasons), confidence: stale ? down[limited] : limited };
  }

  // Rule 5.
  if (transcript === 'not-english' && app.codeNames) reasons.push(`${app.living ? '' : `${madeFor} and you use ${label(userVersion)}. `}${matches.length ? 'Only small changes were found' : 'None of the changed code names were found'}, but in another language that is not enough to say that it still works.`);
  else if (app.living) reasons.push(`Without a readable ${words.text} there is nothing to check.`);
  else reasons.push(`${madeFor}${app.continuous ? '' : ` and you use ${label(userVersion)}`}, but without a readable ${words.text} there is nothing to check the steps against.`);
  return result('unknown', reasons);
}

function rate({ app }: AppPack, finding: VersionFinding, transcript: TranscriptState, medium: Medium, published: string, updated: string): { confidence: Confidence; notes: string[] } {
  const notes: string[] = [];
  let level = 2;
  const words = WORDS[medium];
  // For an application without versions the date is not an estimate: it is exactly what is compared.
  if (finding.source === 'date' && !app.continuous && !app.living) { level = 0; notes.push(finding.sign ? 'The version is estimated from the code that is used.' : `The version is estimated from the ${words.date}.`); }
  // Without versions only the text itself counts, and that is the edited one.
  if (!app.living && Date.parse(updated) - Date.parse(published) > 180 * 86_400_000) { level--; notes.push(`The ${words.it} was edited later, in ${updated.slice(0, 4)}, so it may be more current than this.`); }
  if (finding.source !== 'date' && finding.approximate) { level--; notes.push('Only the version series was named, not the exact release.'); }
  if (finding.versions.length > 1) { level--; notes.push(`The ${words.it} names several versions.`); }
  if (transcript === 'none') { level--; notes.push(`This ${words.it} has no ${medium === 'video' ? 'transcript' : 'readable text'}.`); }
  if (transcript === 'silent') { level--; notes.push('Nobody speaks in this video, so there was nothing to read.'); }
  if (transcript === 'failed') { level--; notes.push('The transcript could not be read.'); }
  if (transcript === 'not-english') { level--; notes.push(`The ${words.text} is not in English, ${app.codeNames ? 'so only names from code were checked' : 'so its steps were not checked'}.`); }
  if (transcript === 'pending') { level--; notes.push('The transcript is still being read.'); }
  return { confidence: (['low', 'medium', 'high'] as const)[Math.max(0, level)]!, notes };
}
