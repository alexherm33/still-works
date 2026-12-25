/** One tutorial can teach several applications at once. This puts their results together. */
import { analyze, type Analysis } from './analyze.ts';
import { detectOthers } from './detect.ts';
import type { AppPack, Transcript, TutorialInfo, VerdictKind } from './types.ts';

export interface Other { pack: AppPack; analysis: Analysis }

const FOUND: VerdictKind[] = ['some', 'outdated'];
export const hasFindings = ({ analysis }: Other): boolean => FOUND.includes(analysis.verdict.kind);

/** Checks the other applications of a tutorial. Those without any version or date are left out: there is nothing to compare. */
export function analyzeOthers(packs: AppPack[], main: AppPack, { video, transcript, versionOf }: { video: TutorialInfo; transcript: Transcript; versionOf: (pack: AppPack) => string }): Other[] {
  return detectOthers(packs, main, video, transcript.segments)
    // Comments are about the main application, so they are not counted twice.
    .map((pack) => ({ pack, analysis: analyze({ pack, video, userVersion: versionOf(pack), transcript, comments: [] }) }))
    .filter(({ analysis }) => analysis.verdict.from !== '');
}

/** Another application can raise the answer to "some steps", never to "mostly outdated": the main subject may be fine. */
export const overall = (main: VerdictKind, others: Other[]): VerdictKind => (!FOUND.includes(main) && others.some(hasFindings) ? 'some' : main);
