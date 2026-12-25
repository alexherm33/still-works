import type { AppPack, ChangeMatch, CommentEvidence, Transcript, Verdict, VersionFinding, ReaderComment, TutorialInfo } from './types.ts';
import { detectVersion } from './versions.ts';
import { changesBetween, matchTitle, relevantChanges, matchTranscript, sortMatches } from './match.ts';
import { readComments } from './comments.ts';
import { decide, effectiveVersion } from './verdict.ts';
import { compareVersions } from './versions.ts';

export interface Analysis {
  appId: string;
  finding: VersionFinding;
  matches: ChangeMatch[];
  transcript: Transcript['state'];
  comments: CommentEvidence[];
  verdict: Verdict;
}

interface Options { pack: AppPack; video: TutorialInfo; userVersion: string; transcript: Transcript; comments: ReaderComment[]; now?: number }

/** Runs every step on plain data. The extension, the website demo and the tests all use this one function. */
export function analyze({ pack, video, userVersion, transcript, comments, now }: Options): Analysis {
  const finding = detectVersion(pack.app, video, transcript.segments);
  const from = effectiveVersion(pack, finding, userVersion);
  const newer = from !== '' && compareVersions(pack.app, from, userVersion) > 0;
  const written = (video.medium ?? 'video') !== 'video';
  const relevant = relevantChanges(pack, from, userVersion);
  // Code is the same in every language, so it can be found in any transcript. That it is not there proves nothing, though.
  const readable = transcript.state === 'ok' || (transcript.state === 'not-english' && Boolean(pack.app.codeNames));
  const matches = readable ? matchTranscript(relevant, transcript.segments, newer, written) : [];
  // The title of a question or article often names the old way because the text below it explains the new one.
  if (!written && !newer) matches.push(...matchTitle(relevant, video.title, transcript.segments).filter((t) => !matches.some((m) => m.change.id === t.change.id)));
  return finish(pack, { finding, matches: sortMatches(matches), transcript: transcript.state }, userVersion, comments, video, now);
}

/** Second half, used again when comments load later or when the result comes from the cache. */
export function finish(pack: AppPack, base: Pick<Analysis, 'finding' | 'matches' | 'transcript'>, userVersion: string, comments: ReaderComment[], video: Pick<TutorialInfo, 'medium' | 'published' | 'updated'>, now?: number): Analysis {
  const from = effectiveVersion(pack, base.finding, userVersion);
  const evidence = from ? readComments(comments, { app: pack.app, changes: pack.app.living ? pack.changes : changesBetween(pack, from, userVersion), from, to: userVersion }) : [];
  return { appId: pack.app.id, ...base, comments: evidence, verdict: decide({ pack, ...base, userVersion, comments: evidence, medium: video.medium ?? 'video', published: video.published, updated: video.updated, now }) };
}
