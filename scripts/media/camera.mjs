// Films a page. The page itself is photographed only when something on it changes; the pointer and the camera are added afterwards.
// That gives sharp, small films, and the same film every time. The movements imitate a hand: see `reach` and `wheel`.
import { mp4 } from './mp4.mjs';

/** How many pixels a photograph has for every pixel of the page. */
export const SHARPNESS = 2;
/** Every film is made twice: on a wide page, and on a narrow one for phones. `page` is the window, `file` the size of the film.
 * The film is exactly SHARPNESS times the stage, so every pixel of a photograph becomes one pixel of the film. Zooming in would enlarge them and blur the text. */
export const SIZES = {
  wide: { page: { width: 960, height: 560 }, file: { width: 1920, height: 1200 } },
  phone: { page: { width: 480, height: 560 }, file: { width: 960, height: 1200 } },
};
/** The height of the drawn browser bar above the page. */
const BAR = 40;
const FPS = 60;

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (t) => Math.min(1, Math.max(0, t));
/** Starts and ends without a jolt, like a movement of the arm. */
const smooth = (t) => { const u = clamp(t); return u ** 3 * (u * (u * 6 - 15) + 10); };
/** Quick start, long gentle end, like a wheel that rolls out. */
const rollOut = (t) => 1 - (1 - clamp(t)) ** 3;

/** The same "random" numbers every time, so a film only changes when the script does. */
function dice(seed) {
  let s = seed;
  return (from, to) => { s = (s * 1664525 + 1013904223) % 4294967296; return from + (to - from) * (s / 4294967296); };
}

/** One film being made. Positions are in pixels of the stage, which is the page with the browser bar above it. */
export class Film {
  pictures = [];
  frames = [];
  chapters = [];
  posterAt = 0;
  /** The picture that is fading away, and how far that is. */
  fade = { from: -1, left: 0, seconds: 1 };
  random = dice(7);

  constructor(page, size, address) {
    this.page = page;
    this.address = address;
    this.size = SIZES[size];
    this.stage = { width: this.size.page.width, height: this.size.page.height + BAR };
    /** Where the extension's icon is in the browser bar. */
    this.icon = { x: this.stage.width - 27, y: BAR / 2 };
    this.pointer = { x: this.stage.width * 0.7, y: 440, press: 0, ring: 0 };
    this.camera = { x: this.stage.width / 2, y: this.stage.height / 2, zoom: 1 };
  }

  get seconds() { return this.frames.length / FPS; }
  chapter(name) { this.chapters.push({ name, at: Number(this.seconds.toFixed(2)) }); }
  /** This moment is shown before the film plays. */
  poster() { this.posterAt = this.frames.length - 1; }

  async photograph() {
    for (let attempt = 0; ; attempt++) {
      try {
        // Not Page.captureScreenshot in a CDP session of our own: that ignores deviceScaleFactor and gives half the pixels.
        const picture = await this.page.screenshot({ animations: 'allow', caret: 'initial' });
        // The width of a PNG is at byte 16.
        const [width, wanted] = [picture.readUInt32BE(16), this.size.page.width * SHARPNESS];
        if (width !== wanted) throw new Error(`The photograph is ${width} pixels wide instead of ${wanted}, so the film would be blurry.`);
        this.pictures.push(picture);
        return;
      } catch (e) {
        // A page that has only just opened has nothing to photograph yet.
        if (attempt === 20) throw e;
        await this.page.waitForTimeout(100);
      }
    }
  }

  /** Takes a new picture and lets it take over softly. */
  async change(seconds = 0.14) {
    const from = this.pictures.length - 1;
    await this.photograph();
    if (from >= 0) this.fade = { from, left: seconds, seconds };
  }

  add() {
    const old = this.fade.left > 0 ? { old: this.fade.from, oldness: smooth(this.fade.left / this.fade.seconds) } : {};
    this.fade.left -= 1 / FPS;
    this.frames.push({ picture: this.pictures.length - 1, ...old, pointer: { ...this.pointer }, camera: { ...this.camera } });
  }

  /** Runs movements next to each other. Each has a delay, a length, and a function that gets the time from 0 to 1. */
  async together(...movements) {
    const all = movements.filter(Boolean);
    const frames = Math.ceil(Math.max(...all.map((m) => (m.delay ?? 0) + m.seconds)) * FPS);
    for (let i = 1; i <= frames; i++) {
      for (const m of all) { const t = (i / FPS - (m.delay ?? 0)) / m.seconds; if (t > 0 && !m.done) { await m.step(clamp(t)); m.done = t >= 1; } }
      this.add();
    }
  }

  hold(seconds) { for (let i = 0; i < Math.round(seconds * FPS); i++) this.add(); }

  /** The camera glides, a moment after the hand has started. */
  look(to, seconds = 1.3, delay = 0.12) {
    if (!to) return null;
    const from = { ...this.camera };
    return { delay, seconds, step: (t) => { for (const k of ['x', 'y', 'zoom']) this.camera[k] = mix(from[k], to[k] ?? from[k], smooth(t)); } };
  }

  /** The hand moves to a spot: a curve, fast in the first half, a little too far, and then a small correction. */
  reach(to, delay = 0, exact = false) {
    const from = { x: this.pointer.x, y: this.pointer.y };
    const aim = exact ? to : { x: to.x + this.random(-2, 2), y: to.y + this.random(-1.5, 1.5) };
    const [dx, dy] = [aim.x - from.x, aim.y - from.y];
    const far = Math.hypot(dx, dy) || 1;
    // The further away, the longer it takes, but not in proportion.
    const seconds = 0.38 + 0.13 * Math.log2(far / 24 + 1) + this.random(0, 0.08);
    const bend = far * this.random(0.05, 0.11) * (dx < 0 ? -1 : 1);
    const over = Math.min(9, far * 0.025);
    const past = { x: aim.x + (dx / far) * over, y: aim.y + (dy / far) * over * 0.6 };
    return {
      delay, seconds,
      step: (t) => {
        const main = smooth(clamp(t / 0.8) ** 0.86);
        const back = smooth((t - 0.76) / 0.24);
        const curve = Math.sin(Math.PI * main) * bend;
        this.pointer.x = mix(mix(from.x, past.x, main), aim.x, back) + (dy / far) * curve;
        this.pointer.y = mix(mix(from.y, past.y, main), aim.y, back) - (dx / far) * curve;
      },
    };
  }

  /** Moves the hand to a spot, and the camera along with it. The page sees the pointer arrive. */
  async move(to, camera) {
    const hand = this.reach(to);
    await this.together(hand, this.look(camera));
    await this.page.mouse.move(this.pointer.x, Math.max(0, this.pointer.y - BAR));
    await this.change(0.1);
  }

  /** Turns the mouse wheel: a few notches with uneven pauses, each of which rolls out. `element` scrolls that instead of the page. */
  async wheel(distance, { camera, element } = {}) {
    const count = Math.max(1, Math.round(Math.abs(distance) / 72));
    const roll = 0.42;
    let at = 0;
    const notches = Array.from({ length: count }, (_x, i) => { const start = at; at += this.random(0.07, 0.12) + ((i + 1) % 4 === 0 ? this.random(0.1, 0.2) : 0); return start; });
    const length = notches.at(-1) + roll;
    const scroll = (y) => (element ? element.evaluate((e, to) => { e.scrollTop = to; }, y) : this.page.evaluate((to) => scrollTo({ top: to, behavior: 'instant' }), y));
    const start = element ? await element.evaluate((e) => e.scrollTop) : await this.page.evaluate(() => scrollY);
    let last = null;
    await this.together({ seconds: length, step: async (t) => {
      const moved = notches.reduce((sum, n) => sum + rollOut((t * length - n) / roll), 0) / count;
      const y = Math.round((start + distance * moved) * 2) / 2;
      if (y === last) return;
      last = y;
      await scroll(y);
      await this.photograph();
    } }, this.look(camera));
    this.fade.left = 0;
  }

  /** Turns the wheel until an element is at this height in the window. */
  async bring(locator, y, options) { await this.wheel((await locator.boundingBox()).y - y, options); }

  /** A spot on an element, in pixels of the stage. Counted from its left side, or from its right side when `x` is negative. */
  async spot(locator, x = 12) {
    const b = await locator.boundingBox();
    return { x: x < 0 ? b.x + b.width + x : b.x + x, y: b.y + b.height / 2 + BAR };
  }

  /** A short hesitation, a press and a release. `act` does what the press should cause, when the browser cannot do that itself. */
  async press(act) {
    this.hold(this.random(0.12, 0.24));
    await this.together({ seconds: 0.08, step: (t) => { this.pointer.press = t; } });
    if (act) await act(); else { await this.page.mouse.down(); await this.page.mouse.up(); }
    await this.page.waitForTimeout(350);
    await this.change(0.16);
    await this.together({ seconds: 0.45, step: (t) => { this.pointer.press = 1 - smooth(t / 0.4); this.pointer.ring = t < 1 ? t : 0; } });
  }

  /** Ends the way it began, so that the film can start again without a jump. */
  async close() {
    const first = structuredClone(this.frames[0]);
    const last = this.pictures.length - 1;
    this.pictures.push(this.pictures[first.picture]);
    this.fade = { from: last, left: 0.55, seconds: 0.55 };
    await this.together(this.look(first.camera, 1.1, 0), this.reach(first.pointer, 0.1, true));
    Object.assign(this.pointer, first.pointer);
    this.hold(0.1);
  }

  async encode(browser, icon) {
    const { width, height } = this.size.file;
    const page = await browser.newPage();
    try {
      await page.route('https://film.test/**', (route) => {
        const file = new URL(route.request().url()).pathname.slice(1);
        return file === '' ? route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><title>film</title>' }) : route.fulfill({ contentType: 'image/png', body: file === 'icon' ? icon : this.pictures[Number(file)] });
      });
      await page.goto('https://film.test/');
      const { config, samples, poster } = await page.evaluate(encodeInBrowser, { frames: this.frames, posterAt: this.posterAt, stage: this.stage, bar: BAR, width, height, fps: FPS, address: this.address, iconAt: this.icon });
      const bytes = (text) => Buffer.from(text, 'base64');
      return { film: mp4({ width, height, scale: FPS, config: bytes(config), samples: samples.map((s) => ({ ...s, data: bytes(s.data) })) }), poster: bytes(poster) };
    } finally { await page.close(); }
  }
}

/** Runs inside Chrome, which has the encoder. */
async function encodeInBrowser({ frames, posterAt, stage, bar, width, height, fps, address, iconAt }) {
  const load = async (name) => createImageBitmap(await (await fetch(`/${name}`)).blob());
  const icon = await load('icon');
  // Only the pictures that are needed now are kept: all of them together would fill the memory.
  const open = new Map();
  const picture = async (n) => {
    if (!open.has(n)) {
      open.set(n, await load(n));
      if (open.size > 4) { const [oldest] = open.keys(); open.get(oldest).close(); open.delete(oldest); }
    }
    return open.get(n);
  };
  const canvas = new OffscreenCanvas(width, height);
  const g = canvas.getContext('2d', { alpha: false });
  g.imageSmoothingQuality = 'high';
  const arrow = new Path2D('M0 0V17.2L4.1 13.4 6.9 19.8 9.8 18.6 7 12.3H12.6Z');

  const draw = async ({ picture: now, old, oldness, pointer, camera }) => {
    const shown = await picture(now);
    const before = old === undefined ? null : await picture(old);
    const k = (width / stage.width) * camera.zoom;
    const half = { x: stage.width / camera.zoom / 2, y: stage.height / camera.zoom / 2 };
    // The camera never looks past the edge of the stage.
    const x = Math.min(Math.max(camera.x, half.x), stage.width - half.x) - half.x;
    const y = Math.min(Math.max(camera.y, half.y), stage.height - half.y) - half.y;
    g.setTransform(k, 0, 0, k, -x * k, -y * k);
    g.fillStyle = '#d4d7d0';
    g.fillRect(0, 0, stage.width, bar);
    g.fillStyle = '#f3f4f1';
    g.beginPath(); g.roundRect(14, 7, stage.width - 70, bar - 14, 3); g.fill();
    g.fillStyle = '#51544e';
    g.font = '13px Arial, sans-serif';
    g.textBaseline = 'middle';
    g.fillText(address, 26, bar / 2 + 0.5);
    g.drawImage(icon, iconAt.x - 10, iconAt.y - 10, 20, 20);
    g.drawImage(shown, 0, bar, stage.width, stage.height - bar);
    if (before) { g.globalAlpha = oldness; g.drawImage(before, 0, bar, stage.width, stage.height - bar); g.globalAlpha = 1; }
    if (pointer.ring) { g.strokeStyle = `rgba(214,150,10,${0.85 * (1 - pointer.ring)})`; g.lineWidth = 2.5; g.beginPath(); g.arc(pointer.x, pointer.y, 5 + 17 * (1 - (1 - pointer.ring) ** 2), 0, 7); g.stroke(); }
    g.translate(pointer.x, pointer.y);
    const s = 1.25 * (1 - 0.13 * pointer.press);
    g.scale(s, s);
    g.fillStyle = '#171916'; g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.lineJoin = 'round';
    g.stroke(arrow); g.fill(arrow);
  };

  let config = null;
  let failure = null;
  const samples = [];
  const base64 = (buffer) => { let s = ''; const b = new Uint8Array(buffer); for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (meta?.decoderConfig?.description && !config) config = base64(meta.decoderConfig.description);
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({ data: base64(data), at: Math.round(chunk.timestamp * fps / 1e6), key: chunk.type === 'key' });
    },
    error: (e) => { failure = e; },
  });
  // With fewer bits than this, light grey boxes fall apart into blocks while the page scrolls.
  encoder.configure({ codec: 'avc1.640033', width, height, framerate: fps, bitrate: width * height * 4, bitrateMode: 'variable', latencyMode: 'quality', hardwareAcceleration: 'prefer-software', avc: { format: 'avc' } });
  await draw(frames[posterAt]);
  const poster = base64(await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 })).arrayBuffer());
  let last = '';
  let still = 0;
  let lastKey = -1e9;
  for (const [i, frame] of frames.entries()) {
    const state = JSON.stringify(frame);
    // The same picture again needs no new one: the last one stays a little longer.
    // Only the first ones after a movement are repeated, because that is when the encoder makes the text sharp again.
    still = state === last ? still + 1 : 0;
    if (still > 14 && i < frames.length - 1) continue;
    last = state;
    await draw(frame);
    const image = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps) });
    // A complete picture at least every two seconds, so jumping to a chapter is quick.
    const keyFrame = i - lastKey >= fps * 2;
    if (keyFrame) lastKey = i;
    encoder.encode(image, { keyFrame });
    image.close();
    while (encoder.encodeQueueSize > 8) await new Promise((r) => { setTimeout(r, 5); });
    if (failure) throw failure;
  }
  await encoder.flush();
  if (failure) throw failure;
  samples.sort((a, b) => a.at - b.at);
  return { config, poster, samples: samples.map((s, i) => ({ data: s.data, key: s.key, duration: (samples[i + 1]?.at ?? frames.length) - s.at })) };
}
