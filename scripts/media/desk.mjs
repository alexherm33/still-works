// The top film on wide screens: someone at a desk, and then the film of the extension on their laptop.
// The room is one still picture, desk.png, made with AI, so the website says so. Here it starts to breathe a little.
// The camera flies slowly into the laptop until the film fills the picture, and back at the end, so the film can start again without a jump.
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { mp4, read } from './mp4.mjs';

const FPS = 60;
const SIZE = { width: 1920, height: 1200 };
/** Bits per second. With 4 million, the wall breaks up into blocks, and with 5 white gets a tint. */
const RATE = 6e6;
/** When the camera flies in, in seconds after the start, and when it flies back, in seconds before the end. */
const IN = [1, 3.4];
const OUT = [2.3, 0.1];

/** `film`: the MP4 of the lesson, `seconds`: its length. Returns the film at the desk, its first picture, and between which seconds the camera stands still at the laptop. */
export async function atDesk(film, seconds) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  try {
    const frames = Math.round(seconds * FPS);
    const files = { '/desk.png': ['image/png', fs.readFileSync(new URL('./desk.png', import.meta.url))], '/film.mp4': ['video/mp4', film] };
    const part = async ([from, to]) => {
      const page = await browser.newPage();
      await page.route('https://desk.test/**', (route) => {
        const [contentType, body] = files[new URL(route.request().url()).pathname] ?? ['text/html', '<!DOCTYPE html>'];
        return route.fulfill({ contentType, body });
      });
      await page.goto('https://desk.test/');
      return page.evaluate(drawInBrowser, { ...SIZE, fps: FPS, frames, from, to, rate: RATE, flyIn: IN, flyOut: OUT.map((s) => seconds - s) });
    };
    // While the film fills the picture, its own pictures are used: compressing them again would leave marks around the text.
    // That can only begin at a complete picture, so everything before it is drawn.
    const original = read(film);
    const end = Math.floor((seconds - OUT[0]) * FPS);
    let start = 0;
    let first = 0;
    while (!original.samples[first].key || start < IN[1] * FPS) start += original.samples[first++].duration;
    const middle = [];
    for (let at = start, i = first; at < end; at += original.samples[i++].duration) middle.push({ ...original.samples[i], duration: Math.min(original.samples[i].duration, end - at) });
    const [before, after] = await Promise.all([[0, start], [end, frames]].map(part));
    if ([before, after].some((p) => p.config !== original.config.toString('base64'))) throw new Error('The film and the desk do not fit together.');
    const drawn = (p) => p.samples.map((s) => ({ data: Buffer.from(s.data, 'base64'), key: s.key, duration: 1 }));
    const samples = [...drawn(before), ...middle, ...drawn(after)];
    const length = samples.reduce((n, s) => n + s.duration, 0);
    if (length !== frames) throw new Error(`The film at the desk has ${length} pictures, not ${frames}.`);
    return { film: mp4({ ...SIZE, scale: FPS, config: original.config, samples }), poster: Buffer.from(before.poster, 'base64'), still: { from: IN[1], to: Number((seconds - OUT[0]).toFixed(2)) } };
  } finally { await browser.close(); }
}

/** Runs inside Chrome: draws the pictures `from` up to `to`, and turns them into video. */
async function drawInBrowser({ width: W, height: H, fps, frames, from, to, rate, flyIn, flyOut }) {
  const SECONDS = frames / fps;
  // Everything about desk.png, in its own pixels: its size, the corners of the laptop's screen, and the outline of the person.
  const ROOM = { w: 1920, h: 1080 };
  const SCREEN = [[872.3, 408.7], [1274.4, 440.8], [1247.9, 707.2], [847.3, 658.6]];
  const BODY = 'M125 0L120 60L150 140L190 220L235 300L240 330L215 420L140 460L0 510L-90 520L-90 1170L1330 1170L1330 1080L1390 1000L1450 950L1455 900L1400 845L1340 850L1285 915L1270 930L1120 985L1000 940L900 850L800 740L740 660L640 590L520 540L480 470L475 400L480 360L530 340L560 250L570 110L610 50L590 0L590 -90L125 -90Z';
  const HEAD = 'M125 -90L120 60L150 140L190 220L235 300L240 400L470 400L480 360L530 340L560 250L570 110L610 50L590 -90Z';
  /** Every picture is the average of this many, spread over a pixel and over the time a camera would take: smooth edges and motion blur. */
  const LOOKS = 16;
  const SHUTTER = 0.4 / fps;

  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => { const u = Math.min(1, Math.max(0, t)); return u ** 3 * (u * (u * 6 - 15) + 10); };
  /** Goes up and down a whole number of times per film, so the end fits the start. */
  const wave = (times, t, shift = 0) => Math.sin(2 * Math.PI * (times * t / SECONDS + shift));

  // Flat pictures in space: 3 by 3 matrices, row by row.
  const times = (m, n) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => m[i * 3] * n[j] + m[i * 3 + 1] * n[3 + j] + m[i * 3 + 2] * n[6 + j]));
  const inverse = ([a, b, c, d, e, f, g, h, i]) => {
    const k = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
    return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map((v) => v / k);
  };
  /** Puts a square of 1 by 1 on four corners. */
  const onCorners = ([a, b, c, d]) => {
    const [x1, x2, x3] = [b[0] - c[0], d[0] - c[0], a[0] - b[0] + c[0] - d[0]];
    const [y1, y2, y3] = [b[1] - c[1], d[1] - c[1], a[1] - b[1] + c[1] - d[1]];
    const q = x1 * y2 - x2 * y1;
    const [g, h] = [(x3 * y2 - x2 * y3) / q, (x1 * y3 - x3 * y1) / q];
    return [b[0] - a[0] + g * b[0], d[0] - a[0] + h * d[0], a[0], b[1] - a[1] + g * b[1], d[1] - a[1] + h * d[1], a[1], g, h, 1];
  };

  // The room fills the picture, with a little left over at the edges for the breathing.
  const scale = Math.max(W / ROOM.w, H / ROOM.h) * 1.01;
  const [left, top] = [(W - ROOM.w * scale) / 2, (H - ROOM.h * scale) / 2];
  const middle = [0, 1].map((k) => SCREEN.reduce((sum, c) => sum + c[k], 0) / 4);
  // Slightly larger than the green, or its edge would show.
  const atRest = SCREEN.map((c) => c.map((v, k) => (middle[k] + (v - middle[k]) * 1.007) * scale + (k ? top : left)));
  const filling = [[0, 0], [W, 0], [W, H], [0, H]];
  const small = (atRest[1][0] - atRest[0][0] + atRest[2][0] - atRest[3][0]) / 2;
  const roomFromPicture = [1 / (ROOM.w * scale), 0, -left / (ROOM.w * scale), 0, 1 / (ROOM.h * scale), -top / (ROOM.h * scale), 0, 0, 1];

  /** Where the camera is: `near` is 0 in the room and 1 when the film fills the picture. */
  const look = (t) => {
    const flown = t > SECONDS / 2 ? 1 - smooth((t - flyOut[0]) / (flyOut[1] - flyOut[0])) : smooth((t - flyIn[0]) / (flyIn[1] - flyIn[0]));
    const near = flown <= 0 ? 0 : flown >= 1 ? 1 : (small * (W / small) ** flown - small) / (W - small);
    const toFilm = inverse(onCorners(atRest.map((c, i) => c.map((v, k) => mix(v, filling[i][k], near)))));
    return { near, toFilm, toRoom: times(roomFromPicture, times(onCorners(atRest), toFilm)) };
  };

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, `#version 300 es
    void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`], [gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    uniform sampler2D room, film, parts;
    uniform mat3 toRoom[${LOOKS}], toFilm[${LOOKS}];
    uniform float near, depth, breath, nod;
    uniform vec2 edge;
    out vec4 color;
    const vec2 SIZE = vec2(${ROOM.w}., ${ROOM.h}.);

    // Enlarges the photo without the blocks of ordinary enlarging (Catmull-Rom).
    vec3 photo(vec2 at) {
      vec2 c = floor(at - .5) + .5, f = at - c;
      vec2 a = f * (-.5 + f * (1. - .5 * f)), b = 1. + f * f * (-2.5 + 1.5 * f), d = f * (.5 + f * (2. - 1.5 * f)), e = f * f * (-.5 + .5 * f), m = b + d;
      vec2 x = (c - 1.) / SIZE, y = (c + d / m) / SIZE, z = (c + 2.) / SIZE;
      vec3 sum = texture(room, vec2(y.x, x.y)).rgb * m.x * a.y + texture(room, vec2(x.x, y.y)).rgb * a.x * m.y + texture(room, y).rgb * m.x * m.y
        + texture(room, vec2(z.x, y.y)).rgb * e.x * m.y + texture(room, vec2(y.x, z.y)).rgb * m.x * e.y;
      return max(vec3(0.), sum / (m.x * a.y + a.x * m.y + m.x * m.y + e.x * m.y + m.x * e.y));
    }

    void main() {
      vec3 sum = vec3(0.);
      for (int i = 0; i < ${LOOKS}; i++) {
        int n = (i * 7 + 3) % ${LOOKS};
        vec3 p = vec3(vec2(gl_FragCoord.x, ${H}. - gl_FragCoord.y) + (vec2(i % 4, i / 4) + .5) / 4. - .5, 1.);

        vec3 r = toRoom[n] * p;
        vec2 at = r.xy / r.z * SIZE;
        vec3 part = texture(parts, at / SIZE).rgb;
        vec2 neck = at - vec2(375., 440.);
        at -= depth * (at - vec2(1060., 560.)) * part.r + breath * part.g * vec2(.25, -1.) + nod * part.b * vec2(-neck.y, neck.x);
        vec3 c = photo(clamp(at, SIZE * .001, SIZE * .999));

        vec3 s = toFilm[n] * p;
        if (s.z > 0.) {
          vec2 on = s.xy / s.z, inside = min(on, 1. - on), pixels = inside / edge;
          // The green shines on the edge of the laptop. Only there, because the plant has to stay green.
          float most = max(c.r, c.b), green = max(0., c.g - most);
          vec3 clean = mix(vec3(c.r, min(c.g, most), c.b), vec3(.03), smoothstep(.02, .18, green));
          c = mix(c, clean, smoothstep(-.09, -.05, min(inside.x, inside.y)));
          // In the room the screen is a little darker than white.
          vec3 shown = texture(film, clamp(on, .0006, .9994), -.7).rgb * mix(.93, 1., near);
          c = mix(c, shown, smoothstep(-1.4, -.6, min(pixels.x, pixels.y)));
        }
        c = min(c, 1.);
        sum += c * c;
      }
      color = vec4(sqrt(sum / ${LOOKS}.), 1.);
    }`]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());
  gl.viewport(0, 0, W, H);
  const uniform = (name) => gl.getUniformLocation(program, name);

  /** Returns a function that puts a picture in this place. `shrinks`: it is also shown much smaller than it is. */
  const picture = (name, unit, shrinks) => {
    const texture = gl.createTexture();
    const use = () => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture); };
    use();
    gl.uniform1i(uniform(name), unit);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, shrinks ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    const slanted = gl.getExtension('EXT_texture_filter_anisotropic');
    if (shrinks && slanted) gl.texParameterf(gl.TEXTURE_2D, slanted.TEXTURE_MAX_ANISOTROPY_EXT, 16);
    return (source) => { use(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); if (shrinks) gl.generateMipmap(gl.TEXTURE_2D); };
  };

  const photo = await createImageBitmap(await (await fetch('/desk.png')).blob());
  if (photo.width !== ROOM.w || photo.height !== ROOM.h) throw new Error('desk.png has another size.');
  picture('room', 0, false)(photo);

  // Which parts of the photo move. Red comes closer when the camera moves, green breathes, blue is the head. The laptop does not move.
  const parts = document.createElement('canvas');
  parts.width = ROOM.w;
  parts.height = ROOM.h;
  const draw2d = parts.getContext('2d');
  const paint = (outline, color, blur, ...line) => {
    let fill = color;
    if (line.length) { fill = draw2d.createLinearGradient(...line); fill.addColorStop(0, color); fill.addColorStop(1, '#000'); }
    draw2d.filter = `blur(${blur}px)`;
    draw2d.fillStyle = fill;
    draw2d.fill(new Path2D(outline));
  };
  draw2d.fillRect(0, 0, ROOM.w, ROOM.h);
  draw2d.globalCompositeOperation = 'lighter';
  paint(BODY, '#f00', 20, 430, 470, 600, 600);
  paint(BODY, '#0f0', 20, 560, 640, 1240, 960);
  paint(HEAD, '#00f', 26);
  picture('parts', 2, false)(parts);

  const film = document.createElement('video');
  film.muted = true;
  film.src = URL.createObjectURL(await (await fetch('/film.mp4')).blob());
  await new Promise((resolve, reject) => { film.onloadeddata = resolve; film.onerror = reject; });
  const showFilm = picture('film', 1, true);
  let shown = -1;
  const draw = async (frame) => {
    if (frame !== shown) {
      const at = (frame + 0.5) / fps;
      if (Math.abs(film.currentTime - at) > 1e-4) {
        await new Promise((resolve) => {
          let ready = 0;
          const one = () => { if (++ready === 2) resolve(); };
          film.requestVideoFrameCallback(one);
          film.onseeked = one;
          setTimeout(resolve, 400);
          film.currentTime = at;
        });
      }
      showFilm(film);
      shown = frame;
    }
    const t = frame / fps;
    const { near } = look(t);
    const width = mix(small, W, near);
    const looks = Array.from({ length: LOOKS }, (_, i) => look(Math.min(SECONDS, Math.max(0, t + ((i + 0.5) / LOOKS - 0.5) * SHUTTER))));
    gl.uniformMatrix3fv(uniform('toRoom'), true, looks.flatMap((l) => l.toRoom));
    gl.uniformMatrix3fv(uniform('toFilm'), true, looks.flatMap((l) => l.toFilm));
    gl.uniform1f(uniform('near'), near);
    gl.uniform2f(uniform('edge'), 1 / width, W / H / width);
    gl.uniform1f(uniform('depth'), Math.min(0.07, (width / small) ** 0.09 - 1));
    gl.uniform1f(uniform('breath'), 2.6 * wave(5, t, 0.55));
    gl.uniform1f(uniform('nod'), 0.0055 * wave(3, t, 0.2) + 0.002 * wave(8, t));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const base64 = (buffer) => { let s = ''; const bytes = new Uint8Array(buffer); for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
  let config = null;
  let failed = null;
  const samples = [];
  const encoder = new VideoEncoder({
    output(chunk, extra) {
      if (extra?.decoderConfig?.description) config ??= base64(extra.decoderConfig.description);
      if (chunk.timestamp < 0) return;
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({ data: base64(data), key: chunk.type === 'key' });
    },
    error(e) { failed = e; },
  });
  encoder.configure({ codec: 'avc1.640033', width: W, height: H, framerate: fps, bitrate: rate, bitrateMode: 'variable', latencyMode: 'quality', hardwareAcceleration: 'prefer-software', avc: { format: 'avc' } });
  // The film is repeated, so its first picture has to be as sharp as its last. The encoder needs a few pictures for that, which are not kept.
  const early = from === 0 ? 20 : 0;
  for (let i = from - early; i < to; i++) {
    await draw((i + frames) % frames);
    const image = new VideoFrame(canvas, { timestamp: Math.round((i < from ? i - from - 1 : i) * 1e6 / fps) });
    encoder.encode(image, { keyFrame: i === from - early || (i >= from && (i - from) % (fps * 2) === 0) });
    image.close();
    while (encoder.encodeQueueSize > 6) await new Promise((r) => { setTimeout(r, 3); });
    if (failed) throw failed;
  }
  await encoder.flush();
  if (failed) throw failed;
  let poster = '';
  if (from === 0) {
    await draw(0);
    poster = base64(await (await new Promise((resolve) => { canvas.toBlob(resolve, 'image/webp', 0.84); })).arrayBuffer());
  }
  return { config, samples, poster };
}
