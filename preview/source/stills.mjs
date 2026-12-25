// node stills.mjs <samples> <name:second[:shot]> ...
import fs from 'node:fs'; import { studio, HERE } from './studio.mjs';
const [samples, ...wanted] = process.argv.slice(2); const { browser, page } = await studio(); const t0 = Date.now(); const p = await page(); console.log(`scene ready in ${Date.now() - t0} ms`);
for (const w of wanted) { const [name, t, shot] = w.split(':'); const { jpg, ms } = await p.evaluate(([a, b, c]) => window.still(a, b, c), [Number(t), Number(samples), shot]); fs.writeFileSync(`${HERE}/${name}.jpg`, Buffer.from(jpg, 'base64')); console.log(name, `${Math.round(ms)} ms`); }
await browser.close();
