// Puts the built extension in one ZIP for the Chrome Web Store: npm run store
import fs from 'node:fs';
import path from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

const FROM = 'dist/extension';
const { version, name, description } = JSON.parse(fs.readFileSync(`${FROM}/manifest.json`, 'utf8'));
if (description.length > 132) throw new Error(`The description has ${description.length} characters. The store allows 132.`);
if (name.length > 75) throw new Error(`The name has ${name.length} characters. The store allows 75.`);

// The manifest has to be at the top level, and folders need a forward slash, also on Windows.
const files = fs.readdirSync(FROM, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
  .map((f) => path.relative(FROM, path.join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
/** 1 January 2026: always the same day, so the same extension gives the same ZIP. */
const DAY = ((2026 - 1980) << 9) | (1 << 5) | 1;
const parts = [];
const list = [];
let at = 0;
for (const file of files) {
  const data = fs.readFileSync(`${FROM}/${file}`);
  const packed = deflateRawSync(data, { level: 9 });
  const title = Buffer.from(file, 'utf8');
  const facts = Buffer.alloc(26);
  facts.writeUInt16LE(20, 0); // needs ZIP 2.0
  facts.writeUInt16LE(0x0800, 2); // names in UTF-8
  facts.writeUInt16LE(8, 4); // deflate
  facts.writeUInt16LE(DAY, 8);
  facts.writeUInt32LE(crc32(data), 10);
  facts.writeUInt32LE(packed.length, 14);
  facts.writeUInt32LE(data.length, 18);
  facts.writeUInt16LE(title.length, 22);
  parts.push(Buffer.from('PK\x03\x04', 'latin1'), facts, title, packed);
  const where = Buffer.alloc(14);
  where.writeUInt32LE(at, 10);
  list.push(Buffer.from('PK\x01\x02', 'latin1'), Buffer.from([20, 0]), facts, where, title);
  at += 30 + title.length + packed.length;
}
const index = Buffer.concat(list);
const end = Buffer.alloc(22);
end.write('PK\x05\x06', 0, 'latin1');
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(index.length, 12);
end.writeUInt32LE(at, 16);

fs.mkdirSync('store', { recursive: true });
for (const old of fs.readdirSync('store')) if (/^still-works-.*\.zip$/.test(old)) fs.rmSync(`store/${old}`);
const out = `store/still-works-${version}.zip`;
fs.writeFileSync(out, Buffer.concat([...parts, index, end]));
console.log(`${out}: ${files.length} files, ${Math.round(fs.statSync(out).size / 1024)} kB`);
