/** The short line next to a search result. It names versions only: a verdict needs the transcript. */
import { detectApp } from './detect.ts';
import type { AppPack, TutorialInfo } from './types.ts';
import { compareVersions, detectVersion, versionAtDate } from './versions.ts';

export interface Hint { text: string; explanation: string }

export function searchHint(packs: AppPack[], video: TutorialInfo, age: { from: string; to: string } | null, versionOf: (pack: AppPack) => string): Hint | null {
  const pack = detectApp(packs, video);
  // CSS has no version to show, and an application that updates itself has only a date, and that is already next to the video.
  if (!pack || pack.app.continuous || pack.app.living) return null;
  const { app } = pack;
  const yours = versionOf(pack);
  const named = detectVersion(app, { ...video, published: age?.to ?? '' }, []);
  const estimated = named.source === 'date' || named.source === 'none';
  if (estimated && !age) return null;
  if (named.unlisted) return {
    text: `${app.name} ${named.unlisted} → ${yours}`,
    explanation: `Made for ${app.name} ${named.unlisted}, from the ${named.source}. The list of changes goes up to ${app.latestStable}, so nothing is known about that version yet. You use ${yours}.`,
  };
  const range = estimated ? [...new Set([versionAtDate(app, age!.from), versionAtDate(app, age!.to)])].filter(Boolean) : named.versions.length > 2 ? [named.versions[0]!, named.versions.at(-1)!] : named.versions;
  if (!range.length) return null;
  const about = estimated || named.approximate;
  const made = `${about ? '~' : ''}${range.join('–')}`;
  const same = range.every((v) => compareVersions(app, v, yours) === 0) || (!about && range.includes(yours));
  return {
    text: same ? `${app.name} ${about ? '~' : ''}${yours}` : `${app.name} ${made} → ${yours}`,
    explanation: `${about ? `Probably made for ${app.name} ${range.join(' to ')}, estimated from the age of the video.` : `Made for ${app.name} ${range.join(' and ')}, from the ${named.source}.`} You use ${yours}. Open the video for the full check.`,
  };
}
