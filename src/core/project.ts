/** Reads the versions a project uses from its package.json or requirements.txt. */
import type { AppPack } from './types.ts';
import { compareVersions, resolveVersion } from './versions.ts';

export interface ProjectVersion { pack: AppPack; written: string; /** '' means: the newest one. */ version: string; problem?: 'unreadable' | 'unknown' }

/** The text in a file. PowerShell on Windows writes the result of "pip freeze" with two bytes for every character. */
export const textOf = (file: ArrayBuffer): string => {
  const [a, b] = new Uint8Array(file);
  return new TextDecoder(a === 0xff && b === 0xfe ? 'utf-16le' : 'utf-8').decode(file);
};

/** null when the text is not one of those files. Applications that are not in it are left out. */
export function readProject(text: string, packs: AppPack[]): ProjectVersion[] | null {
  const plain = text.replace(/^\uFEFF/, '');
  let file: { dependencies?: Record<string, unknown>; devDependencies?: Record<string, unknown> };
  try { file = JSON.parse(plain); } catch { return readRequirements(plain, packs); }
  if (!file || typeof file !== 'object' || Array.isArray(file) || !(file.dependencies || file.devDependencies)) return null;
  const all = { ...file.devDependencies, ...file.dependencies };
  return packs.flatMap((pack) => {
    const written = pack.app.npm?.map((name) => all[name]).find((v) => typeof v === 'string') as string | undefined;
    return written === undefined ? [] : [{ pack, written, ...fromRange(pack, written) }];
  });
}

type Read = Pick<ProjectVersion, 'version' | 'problem'>;

/** npm installs the newest version that one of the parts allows: "^17 || ^18". */
function fromRange(pack: AppPack, written: string): Read {
  const parts = written.trim().replace(/^npm:.*@/, '').split('||').map((part) => fromPart(pack, part.trim()));
  const good = parts.filter((p) => !p.problem);
  if (!good.length) return parts.at(-1)!;
  // '' is the newest one there is.
  return good.find((p) => !p.version) ?? good.sort((a, b) => compareVersions(pack.app, a.version, b.version)).at(-1)!;
}

function fromPart(pack: AppPack, range: string): Read {
  const { app } = pack;
  // npm installs the newest one for these.
  if (/^(?:\*|x|latest|>=?\s*[\d.]+)?$/i.test(range)) return { version: '' };
  // ">=17 <19", "<=18" and "17 - 18". A last part without a minor version includes all of them.
  const whole = (v: string) => (/^\d+$/.test(v) ? `${v}.*` : v);
  const between = /^v?(\d[\d.]*)\s+-\s+v?(\d[\d.]*)$/.exec(range);
  if (between) return newestThatFits(pack, `>=${between[1]},<=${whole(between[2]!)}`);
  if (/^(?:[<>]=?\s*v?\d[\d.]*(?:\s+|$))+$/.test(range)) return newestThatFits(pack, [...range.matchAll(/([<>]=?)\s*v?(\d[\d.]*)/g)].map(([, sign, v]) => `${sign}${sign === '<=' ? whole(v!) : v}`).join());
  const found = /^[\^~=v\s]*(\d+(?:\.\d+)?)/.exec(range)?.[1];
  // "workspace:*", "catalog:", a folder or a git address.
  if (!found) return { version: '', problem: 'unreadable' };
  const known = resolveVersion(app, found);
  return known ? { version: known.version } : { version: '', problem: 'unknown' };
}

/** "Django[argon2] >=4.2, <5.0 ; python_version >= '3.10'" */
const REQUIREMENT = /^([a-z0-9](?:[\w.-]*[a-z0-9])?)\s*(?:\[[^\]]*\])?\s*(@\s*\S+|\(?\s*(?:(?:={1,3}|~=|!=|<=?|>=?)\s*[\w.*+!-]+\s*,?\s*)*\)?)\s*(?:;.*|--.*)?$/i;

function readRequirements(text: string, packs: AppPack[]): ProjectVersion[] | null {
  const wanted = new Map<string, { line: string; range: string }>();
  for (const raw of text.replace(/\\\r?\n/g, ' ').split(/\r?\n/)) {
    const line = raw.replace(/(?:^|\s)#.*$/, '').trim();
    // Options such as "-r base.txt", and packages from a folder or an address.
    if (!line || /^(?:-|\.|\/|[a-z+]+:\/\/)/i.test(line)) continue;
    const [, name, range] = REQUIREMENT.exec(line) ?? [];
    if (!name) return null;
    wanted.set(name.toLowerCase().replace(/[-_.]+/g, '-'), { line: line.replace(/\s*(?:;|--).*$/, ''), range: range!.replace(/^\(|\)$/g, '').trim() });
  }
  if (!wanted.size) return null;
  return packs.flatMap((pack) => {
    const found = pack.app.pip?.map((name) => wanted.get(name)).find(Boolean);
    return found ? [{ pack, written: found.line, ...newestThatFits(pack, found.range) }] : [];
  });
}

/** The newest version that every rule allows, which is the one that gets installed. */
function newestThatFits({ app }: AppPack, range: string): Read {
  if (range.startsWith('@')) return { version: '', problem: 'unreadable' };
  // Conda writes "pandas=1.5.3=py310h9b08913_0", with the build after the version.
  const rules = [...range.replace(/^(=[^=]+)=.*$/, '$1').matchAll(/(={1,3}|~=|!=|<=?|>=?)\s*v?(\d+)(?:\.(\d+|\*))?(?:\.(\d+|\*))?/g)].map(([, sign, major, minor, patch]) => ({ sign, major: Number(major), minor: minor === '*' ? null : Number(minor ?? 0), patch }));
  if (range && !rules.length) return { version: '', problem: 'unreadable' };
  const fits = ([v]: [string, string]) => {
    const [a = 0, b = 0] = v.split('.').map(Number);
    return rules.every(({ sign, major, minor, patch }) => {
      const compared = a - major || (minor === null ? 0 : b - minor);
      // The list has 4.2 and not 4.2.7, so everything below 4.2.7 includes 4.2.
      if (sign === '<') return compared < 0 || (compared === 0 && Number(patch) > 0);
      if (sign === '<=') return compared <= 0;
      if (sign === '>' || sign === '>=') return compared >= 0;
      if (sign === '~=') return a === major && (patch === undefined ? compared >= 0 : compared === 0);
      return sign === '!=' || compared === 0;
    });
  };
  const newest = app.releases.filter(fits).map(([v]) => v).sort((a, b) => compareVersions(app, a, b)).at(-1);
  if (!newest) return { version: '', problem: 'unknown' };
  return { version: newest === app.latestStable ? '' : newest };
}
