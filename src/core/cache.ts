import type { Analysis } from './analyze.ts';
import type { AppPack, ChangeMatch } from './types.ts';
import type { Other } from './report.ts';
import { RULES_VERSION } from './verdict.ts';

const PREFIX = 'video:';
const LIMIT = 200;

type Base = Pick<Analysis, 'finding' | 'matches' | 'transcript'>;
type Kept = { id: string; hits: ChangeMatch['hits']; via: ChangeMatch['via'] }[];
interface Entry { app: string; fingerprint: string; saved: number; finding: Base['finding']; transcript: Base['transcript']; matches: Kept; others?: { app: string; finding: Base['finding']; matches: Kept }[] }
/** A result without its verdict, for the main application or another one. */
export type OtherBase = Base & { pack: AppPack };

const keep = (matches: ChangeMatch[]): Kept => matches.map((m) => ({ id: m.change.id, hits: m.hits, via: m.via }));
const restore = (pack: AppPack, kept: Kept): ChangeMatch[] => kept.flatMap(({ id, hits, via }) => {
  const change = pack.changes.find((c) => c.id === id);
  return change ? [{ change, hits, via }] : [];
});

export interface Store {
  get(keys: string | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string[]): Promise<void>;
}

/** For a tutorial about several applications: the results depend on the version and data of each of them. */
export const fingerprints = (packs: AppPack[], versionOf: (pack: AppPack) => string, ai: string): string => packs.map((p) => fingerprint(p, versionOf(p), ai)).join('+');

/** Changes when the user's version, the data file, the rules or the AI setting change, which makes old results unusable. */
export function fingerprint(pack: AppPack, userVersion: string, ai: string): string {
  const text = JSON.stringify(pack);
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return [userVersion, hash.toString(36), RULES_VERSION, ai].join('|');
}

/** null when there is nothing useful. A damaged result counts as nothing: the tutorial is simply checked again. */
export async function readCache(store: Store, id: string, pack: AppPack, print: string, packs: AppPack[] = []): Promise<(Base & { others: OtherBase[] }) | null> {
  try {
    const entry = (await store.get(PREFIX + id))[PREFIX + id] as Entry | undefined;
    if (!entry || entry.app !== pack.app.id || entry.fingerprint !== print || !Array.isArray(entry.finding.versions)) return null;
    const others = (entry.others ?? []).flatMap((o) => {
      const other = packs.find((p) => p.app.id === o.app);
      return other ? [{ pack: other, finding: o.finding, transcript: entry.transcript, matches: restore(other, o.matches) }] : [];
    });
    return { finding: entry.finding, transcript: entry.transcript, matches: restore(pack, entry.matches), others };
  } catch { return null; }
}

export async function writeCache(store: Store, id: string, pack: AppPack, print: string, base: Base, now = Date.now(), others: Other[] = []): Promise<void> {
  // A failed read may work next time, and a new video often gets its captions later, so those are not worth remembering.
  if (base.transcript === 'failed' || base.transcript === 'pending' || base.transcript === 'none') return;
  const entry: Entry = { app: pack.app.id, fingerprint: print, saved: now, finding: base.finding, transcript: base.transcript, matches: keep(base.matches),
    others: others.map(({ pack: p, analysis }) => ({ app: p.app.id, finding: analysis.finding, matches: keep(analysis.matches) })) };
  const kept = async () => Object.entries(await store.get(null)).filter(([k]) => k.startsWith(PREFIX)) as [string, Entry | null][];
  try {
    await store.set({ [PREFIX + id]: entry });
    const all = await kept();
    if (all.length > LIMIT) await store.remove(all.sort((a, b) => (a[1]?.saved ?? 0) - (b[1]?.saved ?? 0)).slice(0, all.length - LIMIT).map(([k]) => k));
  } catch {
    // No room left. Remembering only saves time, so it must never cost someone the answer.
    try { await store.remove((await kept()).map(([k]) => k)); } catch { /* nothing more to do */ }
  }
}
