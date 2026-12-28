// Compares the newest version in the data files with the newest release of the makers.
// Usage: npm run check-releases   Then update "releases", "latestStable" and "checked" in data/<app>/app.json.
// With --issues it also makes an issue on GitHub for every new version, once. .github/workflows/releases.yml does that every week.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const get = (url) => fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (release check)', 'accept-language': 'en-US,en' }, signal: AbortSignal.timeout(20000) })
  .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r; });
const npm = (name) => get(`https://registry.npmjs.org/${name}/latest`).then((r) => r.json()).then((j) => j.version);
const pip = (name) => get(`https://pypi.org/pypi/${name}/json`).then((r) => r.json()).then((j) => j.info.version);
const newest = {
  node: () => get('https://nodejs.org/dist/index.json').then((r) => r.json()).then((list) => list.find((v) => /^v\d+\.\d+\.\d+$/.test(v.version)).version.slice(1)),
  python: () => get('https://www.python.org/downloads/').then((r) => r.text()).then((t) => /Download Python (\d+\.\d+\.\d+)/.exec(t)?.[1]),
  postgresql: () => get('https://www.postgresql.org/versions.json').then((r) => r.json()).then((list) => list.find((v) => v.current).major),
  godot: () => get('https://godotengine.org/download/archive/').then((r) => r.text()).then((t) => /(\d+\.\d+(?:\.\d+)?)-stable/.exec(t)?.[1]),
};

/** The number of the newest release. A website that does not answer is asked twice more. */
async function ask(read) {
  for (let left = 2; ; left--) {
    try {
      const version = String(await read());
      if (!/^\d+(\.\d+)*$/.test(version)) throw new Error(`no version found, but “${version.slice(0, 40)}”`);
      return { version };
    } catch (e) {
      if (!left) return { error: e.message };
      await sleep(3000);
    }
  }
}

/** Above 0 when a is newer than b, counted in as many numbers as b has: "19.3.1" is as new as "19". */
function compare(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  return y.map((n, i) => (x[i] ?? 0) - n).find((d) => d) ?? 0;
}

const results = await Promise.all(fs.readdirSync('data').filter((id) => fs.existsSync(`data/${id}/app.json`)).map(async (id) => {
  const app = JSON.parse(fs.readFileSync(`data/${id}/app.json`, 'utf8'));
  const read = app.npm ? () => npm(app.npm[0]) : app.pip ? () => pip(app.pip[0]) : newest[id];
  if (!read) return { id, app, state: 'by hand' };
  const { version, error } = await ask(read);
  if (error) return { id, app, state: 'failed', error };
  const difference = compare(version, app.latestStable);
  // Older than the list: the page has changed, or this read the wrong number on it.
  return difference < 0 ? { id, app, state: 'failed', error: `found ${version}, which is older than the list` } : { id, app, version, state: difference ? 'new' : 'ok' };
}));

for (const { app, version, state, error } of results) {
  if (state === 'by hand') console.log(`by hand  ${app.name}: list checked on ${app.checked}${app.releasesSource ? `, see ${app.releasesSource}` : ''}`);
  else if (state === 'failed') console.log(`FAILED   ${app.name}: ${error}`);
  else console.log(`${state === 'new' ? 'NEW     ' : 'ok      '} ${app.name}: list has ${app.latestStable}, newest is ${version}`);
}
const found = results.filter((r) => r.state === 'new');
const failed = results.filter((r) => r.state === 'failed');

if (process.argv.includes('--issues')) {
  const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' });
  // Closed ones count too: someone may have decided to skip a version.
  const known = found.length ? new Set(JSON.parse(gh('issue', 'list', '--state', 'all', '--limit', '1000', '--json', 'title')).map((i) => i.title)) : new Set();
  const owner = process.env.GITHUB_REPOSITORY_OWNER;
  for (const { id, app, version } of found) {
    // "3.16" and not "3.16.0", so that a small update does not make a second issue.
    const short = version.split('.').slice(0, app.latestStable.split('.').length).join('.');
    const title = `${app.name} ${short} is out`;
    if (known.has(title)) { console.log(`There is an issue already: ${title}`); continue; }
    const body = `${owner ? `@${owner} ` : ''}The newest ${app.name} is ${version}. The list in the extension stops at ${app.latestStable}.

Until the list has ${short}, the extension answers "Not enough information" for tutorials that name it, and compares other tutorials with ${app.latestStable}.

To do:

1. Look up what changed in the official release notes of ${app.name} ${short}.
2. Add ${short} to \`data/${id}/app.json\` and the changes to \`data/${id}/changes.json\`. The readme explains how.
3. Raise the version of the extension, run \`npm run store\` and upload the ZIP file to the Chrome Web Store.
4. Close this issue.

Found by the weekly check. All versions: ${app.releasesSource}`;
    const address = gh('issue', 'create', '--title', title, '--body', body, ...(owner ? ['--assignee', owner] : [])).trim();
    console.log(`Made an issue: ${title}, ${address}`);
  }
  // A new version is not a mistake, so only a check that could not be done turns the run red. GitHub mails about that too.
  process.exit(failed.length ? 1 : 0);
}
process.exit(found.length || failed.length ? 1 : 0);
