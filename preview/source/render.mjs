// node render.mjs <out.mp4> <samples> <parts>
import fs from 'node:fs'; import { studio, ROOT } from './studio.mjs';
const { mp4 } = await import(`file:///${ROOT}/scripts/media/mp4.mjs`);
const [out, samples, parts] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4])];
const { browser, page, frames } = await studio(); const t0 = Date.now();
const cut = (i) => (i === parts ? frames : Math.round(frames * i / parts / 120) * 120);
const done = await Promise.all(Array.from({ length: parts }, async (_, i) => { const p = await page(); const r = await p.evaluate(([a, b, s]) => window.segment(a, b, s, 1), [cut(i), cut(i + 1), samples]); console.log(`part ${i + 1}: frames ${cut(i)}-${cut(i + 1)} after ${((Date.now() - t0) / 1000).toFixed(0)} s`); return r; }));
await browser.close();
if (new Set(done.map((d) => d.config)).size !== 1) throw new Error('The parts do not fit together.');
const all = done.flatMap((d) => d.out).sort((a, b) => a.at - b.at); if (all.length !== frames) throw new Error(`${all.length} frames instead of ${frames}`);
const file = mp4({ width: 1920, height: 1200, scale: 60, config: Buffer.from(done[0].config, 'base64'), samples: all.map((s) => ({ key: s.key, duration: 1, data: Buffer.from(s.data, 'base64') })) });
fs.writeFileSync(out, file); console.log(`${(file.length / 1e6).toFixed(1)} MB, ${(frames / 60).toFixed(2)} s`);
