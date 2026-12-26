// Compares the newest version in the data files with the newest release of the makers.
// Usage: npm run check-releases   Then update "releases", "latestStable" and "checked" in data/<app>/app.json.
import fs from 'node:fs';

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

let behind = 0;
await Promise.all(fs.readdirSync('data').map(async (id) => {
  const app = JSON.parse(fs.readFileSync(`data/${id}/app.json`, 'utf8'));
  const ask = app.npm ? () => npm(app.npm[0]) : app.pip ? () => pip(app.pip[0]) : newest[id];
  if (!ask) { console.log(`by hand  ${app.name}: list checked on ${app.checked}${app.releasesSource ? `, see ${app.releasesSource}` : ''}`); return; }
  const found = await ask().catch((e) => `unknown (${e.message})`);
  // "19.3.1" belongs to "19", and "3.15.3" to "3.15".
  const ok = `${found}.`.startsWith(`${app.latestStable}.`);
  if (!ok) behind++;
  console.log(`${ok ? 'ok      ' : 'CHECK   '} ${app.name}: list has ${app.latestStable}, newest is ${found}`);
}));
process.exit(behind ? 1 : 0);
