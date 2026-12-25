import type { AppConfig, Change, CommentEvidence, ReaderComment } from './types.ts';
import { compareVersions, findMentions, resolveVersion } from './versions.ts';
import { findChangeIn } from './match.ts';
import { escapeRegExp, excerpt } from './text.ts';

const PROBLEM = /\b(?:can(?:'|’)?t (?:find|see|locate)|cannot (?:find|see)|couldn(?:'|’)?t find|where(?:'|’)?s? (?:is|are|did|do i find|the)|(?:doesn|don|isn|didn)(?:'|’)?t (?:work|exist|show|appear|have|there)|not working|no longer|(?:was|were|been|got|is now|are now|it(?:'|’)?s now|has|have) (?:removed|moved|renamed|replaced|changed|called|gone|under|in the)|(?:is|are) (?:gone|missing)|outdated|out of date|different now|for anyone (?:using|on|in|with|wondering)|if (?:you(?:'|’)?re|you are) (?:using|on|in)|instead of)\b/i;
const CONFIRMS = /\b(?:still (?:works?|valid|relevant|holds up|useful)|works? (?:fine|perfectly|great|well|the same) in)\b/i;
const NEWER = /\b(?:newer|new|latest|current|recent) (?:version|versions|update|release)s?\b/i;

interface Options { app: AppConfig; changes: Change[]; from: string; to: string }

/** Bare "in 4.1" is accepted here because comments under a tutorial are about its application. */
function newerVersionIn(text: string, { app, from, to }: Options): string | null {
  const named = findMentions(app, text).map((m) => m.version);
  for (const m of text.matchAll(/\b(?:in|on|for|since|from|with|using|version|v)\s*v?(\d{1,4}\.\d{1,2}(?:\.\d{1,2})?(?:\.?x)?|\d\.x)(?![\w%])(?!\s*(?:seconds?|minutes?|cm|mm|meters?|gb|%))/gi)) {
    const v = resolveVersion(app, m[1]!);
    if (v) named.push(v.version);
  }
  for (const m of text.matchAll(/\b(?:version |v)(\d{1,4})(?![\w.%])/gi)) {
    const v = resolveVersion(app, m[1]!);
    if (v) named.push(v.version);
  }
  // Applications without version numbers: "in 2025 this is under Extensions".
  if (app.continuous) for (const m of text.matchAll(/\b(?:in|since|as of|from) (20\d\d)\b/gi)) named.push(...app.releases.filter(([v]) => v.startsWith(m[1]!)).slice(-1).map(([v]) => v));
  return named.find((v) => compareVersions(app, v, from) > 0 && compareVersions(app, v, to) <= 0) ?? null;
}

/**
 * A comment only counts when it is specific: it reports a problem AND names a newer version, or a change from the data file.
 * "I can't find my cat" is not evidence.
 */
export function readComments(comments: ReaderComment[], options: Options): CommentEvidence[] {
  const evidence: (CommentEvidence & { score: number })[] = [];
  for (const comment of comments) {
    const { text } = comment;
    const newer = newerVersionIn(text, options);
    const confirms = CONFIRMS.exec(text);
    const problem = PROBLEM.exec(text);
    if (confirms && newer && !/\b(?:doesn|don|not|no longer)\b/i.test(text.slice(Math.max(0, confirms.index - 20), confirms.index))) {
      evidence.push({ comment, kind: 'confirms', excerpt: excerpt(text, confirms.index, confirms[0].length, 110), score: 1 });
      continue;
    }
    if (!problem) continue;
    const change = options.changes.find((c) => findChangeIn(c, text).length > 0);
    if (!newer && !change && !NEWER.test(text) && !new RegExp(`\\b(?:newer|new|latest|current|recent) ${escapeRegExp(options.app.name)}\\b`, 'i').test(text)) continue;
    evidence.push({ comment, kind: 'problem', excerpt: excerpt(text, problem.index, problem[0].length, 110), score: (newer ? 2 : 0) + (change ? 2 : 0) + 1 });
  }
  return evidence.sort((a, b) => b.score - a.score).map(({ score: _score, ...e }) => e);
}

export const peopleReportingProblems = (evidence: CommentEvidence[]): number =>
  new Set(evidence.filter((e) => e.kind === 'problem').map((e) => e.comment.author)).size;
