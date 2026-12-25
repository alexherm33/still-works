// Writes H.264 pictures into an MP4 file with the index at the front, so a browser can start playing at once.
// Small on purpose: one video track, no sound, pictures in the order in which they are shown.

const u8 = (...n) => Buffer.from(n);
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const box = (type, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length + 8), Buffer.from(type, 'latin1'), body]); };
const full = (type, version, flags, ...parts) => box(type, u8(version, flags >> 16 & 255, flags >> 8 & 255, flags & 255), ...parts);
const MATRIX = Buffer.concat([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32));

/** `samples`: { data: Buffer, duration: number, key: boolean }[], durations in 1/`scale` seconds. `config`: the avcC bytes from the encoder. */
export function mp4({ width, height, scale, config, samples }) {
  const duration = samples.reduce((n, s) => n + s.duration, 0);
  const runs = [];
  for (const { duration: d } of samples) { if (runs.at(-1)?.[1] === d) runs.at(-1)[0]++; else runs.push([1, d]); }
  const keys = samples.flatMap((s, i) => (s.key ? [i + 1] : []));

  const index = (at) => box('moov',
    full('mvhd', 0, 0, u32(0), u32(0), u32(scale), u32(duration), u32(0x10000), u16(0x100), Buffer.alloc(10), MATRIX, Buffer.alloc(24), u32(2)),
    box('trak',
      full('tkhd', 0, 3, u32(0), u32(0), u32(1), u32(0), u32(duration), Buffer.alloc(16), MATRIX, u32(width << 16), u32(height << 16)),
      box('mdia',
        full('mdhd', 0, 0, u32(0), u32(0), u32(scale), u32(duration), u16(0x55c4), u16(0)),
        full('hdlr', 0, 0, u32(0), Buffer.from('vide'), Buffer.alloc(12), Buffer.from('Video\0')),
        box('minf', full('vmhd', 0, 1, Buffer.alloc(8)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
          box('stbl',
            full('stsd', 0, 0, u32(1), box('avc1', Buffer.alloc(6), u16(1), Buffer.alloc(16), u16(width), u16(height), u32(0x480000), u32(0x480000), u32(0), u16(1), Buffer.alloc(32), u16(24), u16(0xffff), box('avcC', config))),
            full('stts', 0, 0, u32(runs.length), ...runs.flatMap(([n, d]) => [u32(n), u32(d)])),
            full('stss', 0, 0, u32(keys.length), ...keys.map(u32)),
            full('stsc', 0, 0, u32(1), u32(1), u32(samples.length), u32(1)),
            full('stsz', 0, 0, u32(0), u32(samples.length), ...samples.map((s) => u32(s.data.length))),
            full('stco', 0, 0, u32(1), u32(at)))))));

  const type = box('ftyp', Buffer.from('isom'), u32(512), Buffer.from('isomiso2avc1mp41'));
  const start = type.length + index(0).length + 8;
  return Buffer.concat([type, index(start), box('mdat', ...samples.map((s) => s.data))]);
}

/** The encoder settings and the pictures of a film that was written above, so they can be used again without a second loss of quality. */
export function read(film) {
  // The index is at the front, before any picture, so the first match is the right one.
  const table = (type) => { const at = film.indexOf(type, 0, 'latin1') + 8; return (i) => film.readUInt32BE(at + i * 4); };
  const [times, keys, sizes, chunks] = ['stts', 'stss', 'stsz', 'stco'].map(table);
  const durations = Array.from({ length: times(0) }, (_, i) => Array(times(1 + i * 2)).fill(times(2 + i * 2))).flat();
  const first = new Set(Array.from({ length: keys(0) }, (_, i) => keys(1 + i) - 1));
  let at = chunks(1);
  const samples = durations.map((duration, i) => { const data = film.subarray(at, at += sizes(2 + i)); return { data, duration, key: first.has(i) }; });
  const settings = film.indexOf('avcC', 0, 'latin1');
  return { config: film.subarray(settings + 4, settings - 4 + film.readUInt32BE(settings - 4)), samples };
}
