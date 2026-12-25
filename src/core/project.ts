/** Reads the versions a project uses from its package.json. */
import type { AppPack } from './types.ts';
import { resolveVersion } from './versions.ts';

export interface ProjectVersion { pack: AppPack; written: string; /** '' means: the newest one. */ version: string; problem?: 'unreadable' | 'unknown' }

/** null when the text is not a package.json. Applications that are not in it are left out. */
export function readProject(text: string, packs: AppPack[]): ProjectVersion[] | null {
  let file: { dependencies?: Record<string, unknown>; devDependencies?: Record<string, unknown> };
  try { file = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { return null; }
  if (!file || typeof file !== 'object' || Array.isArray(file) || !(file.dependencies || file.devDependencies)) return null;
  const all = { ...file.devDependencies, ...file.dependencies };
  return packs.flatMap((pack) => {
    const written = pack.app.npm?.map((name) => all[name]).find((v) => typeof v === 'string') as string | undefined;
    return written === undefined ? [] : [{ pack, written, ...fromRange(pack, written) }];
  });
}

function fromRange({ app }: AppPack, written: string): Pick<ProjectVersion, 'version' | 'problem'> {
  const range = written.trim().replace(/^npm:.*@/, '').split('||').at(-1)!.trim();
  // npm installs the newest one for these.
  if (range === '' || range === '*' || range === 'latest' || /^>=?\s*[\d.]+$/.test(range)) return { version: '' };
  const found = /^[\^~=v\s]*(\d+(?:\.\d+)?)/.exec(range)?.[1];
  // "workspace:*", "catalog:", a folder or a git address.
  if (!found) return { version: '', problem: 'unreadable' };
  const known = resolveVersion(app, found);
  return known ? { version: known.version } : { version: '', problem: 'unknown' };
}
