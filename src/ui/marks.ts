import type { Severity, VerdictKind } from '../core/types.ts';
import { svg } from './dom.ts';

/**
 * All four applications draw keyframes as small diamonds on a timeline. The extension borrows that sign:
 * how much of the diamond is filled tells the verdict, so colour is never needed to read it.
 */
export const DIAMOND = 'M7 1.2 12.8 7 7 12.8 1.2 7Z';

export function verdictMark(kind: VerdictKind | 'busy'): SVGElement {
  const parts: Record<string, SVGElement[]> = {
    works: [svg('path', { d: DIAMOND, class: 'fill' }), svg('path', { d: 'M4.6 7.1 6.4 8.9 9.5 5.3', class: 'cut' })],
    some: [svg('path', { d: DIAMOND, class: 'line' }), svg('path', { d: 'M7 1.2V12.8L1.2 7Z', class: 'fill' })],
    outdated: [svg('path', { d: DIAMOND, class: 'line' }), svg('path', { d: 'M4.9 4.9 9.1 9.1M9.1 4.9 4.9 9.1', class: 'line' })],
    unknown: [svg('path', { d: DIAMOND, class: 'line dash' })],
    busy: [svg('path', { d: DIAMOND, class: 'line dash' })],
  };
  return svg('svg', { viewBox: '0 0 14 14', width: 14, height: 14, 'aria-hidden': 'true', class: `mark ${kind}` }, ...parts[kind]!);
}

export function severityMark(severity: Severity): SVGElement {
  const inner = { breaking: [svg('path', { d: DIAMOND, class: 'fill' })], moved: [svg('path', { d: DIAMOND, class: 'line' }), svg('path', { d: 'M7 1.2V12.8L1.2 7Z', class: 'fill' })], minor: [svg('path', { d: DIAMOND, class: 'line' })] }[severity];
  return svg('svg', { viewBox: '0 0 14 14', width: 11, height: 11, 'aria-hidden': 'true', class: 'mark' }, ...inner);
}

export const SEVERITY_LABEL: Record<Severity, string> = { breaking: 'Removed or replaced', moved: 'Moved or works differently', minor: 'Renamed or being phased out' };
/** For a language without versions there is no "in version X". */
export const LIVING_LABEL: Record<Severity, string> = { breaking: 'No longer works in current browsers', moved: 'Works differently now', minor: 'Still works, but outdated' };
