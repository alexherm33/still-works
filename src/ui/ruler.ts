import type { AppConfig, Change, Severity } from '../core/types.ts';
import { versionIndex, versionLabel } from '../core/versions.ts';
import { h } from './dom.ts';
import { severityMark } from './marks.ts';

/** A small timeline from the tutorial's version to the user's, with a keyframe at every release that affects the video. */
export function ruler(app: AppConfig, tutorial: string, yours: string, changes: Change[]): HTMLElement {
  const t = versionIndex(app, tutorial);
  const y = versionIndex(app, yours);
  const first = Math.min(t, y);
  const span = Math.max(1, Math.abs(y - t));
  const at = (i: number) => ((i - first) / span) * 100;

  const worst = new Map<string, { severity: Severity; count: number }>();
  const rank: Severity[] = ['minor', 'moved', 'breaking'];
  for (const c of changes) {
    const seen = worst.get(c.version);
    worst.set(c.version, { count: (seen?.count ?? 0) + 1, severity: seen && rank.indexOf(seen.severity) > rank.indexOf(c.severity) ? seen.severity : c.severity });
  }

  const track = h('div', { class: 'track', 'aria-hidden': 'true' });
  // A line per release, or per year for applications that are compared by month.
  for (let i = first; i <= first + span; i++) if (!app.continuous || app.releases[i]![0].endsWith('-01')) track.append(h('i', { class: 'tick', style: `left:${at(i)}%` }));
  let lastLabel = 0;
  let lastSmall = 0;
  for (const [version, { severity }] of [...worst].sort((a, b) => versionIndex(app, a[0]) - versionIndex(app, b[0]))) {
    const x = at(versionIndex(app, version));
    // Labels at both ends are fixed; leave out the ones that would run into each other.
    const space = app.continuous ? 16 : 9;
    const room = x - lastLabel >= space && x <= 100 - space;
    if (room) lastLabel = x;
    // In a narrow panel the same distance has less space, so there some of them are left out.
    const small = room && x - lastSmall >= space * 1.8 && x <= 100 - space * 1.8;
    if (small) lastSmall = x;
    track.append(h('span', { class: 'key', style: `left:${x}%` }, severityMark(severity), room && h('b', { class: small ? undefined : 'roomy' }, versionLabel(app, version))));
  }

  const [made, used] = [`Tutorial ${versionLabel(app, tutorial)}`, app.continuous ? 'Now' : `You ${versionLabel(app, yours)}`];
  const [left, right] = t <= y ? [made, used] : [used, made];
  const spokenList = [...worst].map(([v, { count }]) => `${count} in ${versionLabel(app, v)}`).join(', ');
  return h('div', { class: 'ruler', role: 'img', 'aria-label': `Timeline from ${left} to ${right}. Changes that affect it: ${spokenList || 'none found'}.` },
    track, h('div', { class: 'ends', 'aria-hidden': 'true' }, h('span', {}, left), h('span', {}, right)));
}
