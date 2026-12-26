// Downloads every source page in data/*/changes.json and confirms that the quoted sentence and the example code are really on it.
// Usage: npm run check-sources [-- blender unity]
import fs from 'node:fs';

const only = process.argv.slice(2);
const apps = fs.readdirSync('data').filter((a) => !only.length || only.includes(a));

const decode = (s) => s
  .replace(/&#(x?)([0-9a-f]+);/gi, (_m, hex, n) => String.fromCodePoint(parseInt(n, hex ? 16 : 10)))
  .replace(/&(?:rsquo|lsquo|apos);/gi, "'").replace(/&(?:quot|ldquo|rdquo);/gi, '"')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;|\u00a0/g, ' ').replace(/&amp;/g, '&');
export const normalise = (s) => decode(s).replace(/[’‘]/g, "'").replace(/[“”]/g, '"')
  .replace(/\s+/g, ' ').replace(/\s+([.,;:)])/g, '$1').replace(/\(\s+/g, '(').toLowerCase().trim();
const toText = (html) => normalise(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' '));

/** Code without any white space, because pages split it over many elements. The second form drops the - and + of comparisons. */
const bare = (s) => decode(s).replace(/\s+/g, '');
const toCode = (html) => { const text = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<br[^>]*>/gi, '\n').replace(/<[^>]+>/g, ''); return `${bare(text)}\n${bare(text.replace(/(^|\n)[-+](?![-+])/g, '$1'))}`; };

const wanted = new Map(); // url -> [{id, quote or code}]
for (const app of apps) {
  for (const c of JSON.parse(fs.readFileSync(`data/${app}/changes.json`, 'utf8'))) {
    const { url = c.source, before, after } = c.example ?? {};
    for (const ref of [{ url: c.source, quote: c.quote }, ...(c.also ? [c.also] : []), ...[before, after].filter(Boolean).map((code) => ({ url, code }))]) {
      if (!wanted.has(ref.url)) wanted.set(ref.url, []);
      wanted.get(ref.url).push({ id: `${app}/${c.id}`, quote: ref.quote, code: ref.code });
    }
  }
}

let bad = 0, good = 0;
const pause = (seconds) => new Promise((r) => setTimeout(r, seconds * 1000));
// One page at a time from each site, several sites at once.
const sites = Object.values(Object.groupBy(wanted, ([url]) => new URL(url).host)).sort((a, b) => a.length - b.length);
const worker = async () => {
  for (let site; (site = sites.pop());) for (const [url, refs] of site) {
    let text = '';
    let code = '';
    let wait = 0;
    for (let attempt = 1; attempt <= 3 && !text; attempt++) {
      if (attempt > 1) await pause(wait || 1.5 * attempt);
      try {
        const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (source check)', 'accept-language': 'en-US,en' }, signal: AbortSignal.timeout(20000) });
        if (res.ok) { const html = await res.text(); text = toText(html); code = toCode(html); } else if (res.status === 429 && attempt < 3) {
          // Too many requests: the site can say how many seconds to wait.
          wait = Math.min(Number(res.headers.get('retry-after')) || 15 * attempt, 60);
        } else if (attempt === 3 || res.status < 500) { console.log(`HTTP ${res.status}  ${url}`); break; }
      } catch (e) { if (attempt === 3) console.log(`UNREACHABLE  ${url}  (${e.message})`); }
    }
    for (const r of refs) {
      if (r.code ? code.includes(bare(r.code)) : text.includes(normalise(r.quote))) good++;
      else { bad++; console.log(`NOT FOUND  ${r.id}\n    "${r.quote ?? r.code}"\n    ${url}`); }
    }
  }
};
await Promise.all(Array.from({ length: 6 }, worker));
console.log(`${good} quotes and examples confirmed on ${wanted.size} pages, ${bad} not found.`);
process.exit(bad ? 1 : 0);
