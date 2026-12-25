// Opens the 3D scene in Chrome. The film and the pointer movements come from the film script.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
export const ROOT = 'C:/Users/Gebruiker/Desktop/extension', HERE = import.meta.dirname.replaceAll('\\', '/');
export function parse(name) {
  const b = fs.readFileSync(`${HERE}/film/${name}.mp4`), box = (t) => b.indexOf(Buffer.from(t, 'latin1')) + 4;
  const c = box('avcC'), config = b.subarray(c, c - 8 + b.readUInt32BE(c - 8)).toString('base64');
  const z = box('stsz') + 8, count = b.readUInt32BE(z), sizes = Array.from({ length: count }, (_, i) => b.readUInt32BE(z + 4 + i * 4));
  const s = box('stts') + 4, durations = []; for (let i = 0; i < b.readUInt32BE(s); i++) for (let n = b.readUInt32BE(s + 4 + i * 8); n > 0; n--) durations.push(b.readUInt32BE(s + 8 + i * 8));
  const k = box('stss') + 4, keys = new Set(Array.from({ length: b.readUInt32BE(k) }, (_, i) => b.readUInt32BE(k + 4 + i * 4) - 1));
  let offset = b.readUInt32BE(box('stco') + 8), at = 0; const samples = sizes.map((size, i) => { const r = { offset, size, at, key: keys.has(i) }; offset += size; at += durations[i]; return r; });
  return { config, samples, path: JSON.parse(fs.readFileSync(`${HERE}/film/${name}.json`, 'utf8')) };
}
export async function studio(name = 'lesson-wide') {
  const { chromium } = await import(pathToFileURL(ROOT + '/node_modules/playwright-core/index.mjs'));
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const info = JSON.stringify(parse(name)), three = `${HERE}/three/node_modules/three`;
  const page = async () => { const p = await browser.newPage({ viewport: { width: 800, height: 500 } }); p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('page:', m.text().slice(0, 600)); }); p.on('pageerror', (e) => console.log('page error:', e.message, e.stack?.split('\n')[1]));
    await p.route('https://desk.test/**', (r) => { const u = new URL(r.request().url()).pathname; const js = (f) => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(f) });
      if (u === '/') return r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><body><script type="module" src="/scene.js"></script>' });
      if (u === '/scene.js') return js(`${HERE}/${process.env.SCENE ?? "scene.js"}`); if (u.startsWith('/three/')) return js(three + u.slice(6)); if (u === '/info') return r.fulfill({ contentType: 'application/json', body: info }); if (u === '/film') return r.fulfill({ contentType: 'video/mp4', body: fs.readFileSync(`${HERE}/film/${name}.mp4`) }); return r.fulfill({ status: 404, body: '' }); });
    await p.goto('https://desk.test/'); await p.waitForFunction(() => window.ready, null, { timeout: 60000 }); return p; };
  return { browser, page, frames: JSON.parse(info).path.length };
}
