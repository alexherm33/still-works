/** The answer on a wall of small lights. Every light is a diamond, the sign that the extension uses for a change; how large it is says how much of a letter is there. */
import type { VerdictKind } from '../src/core/types.ts';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 700px)');
/** How wide the letters are set, so that a long answer fills the line just like a short one, and where it breaks on a phone. */
const SET: Record<VerdictKind, { stretch: CanvasFontStretch; lines: [string, string] }> = {
  works: { stretch: 'expanded', lines: ['Still', 'works'] },
  outdated: { stretch: 'expanded', lines: ['Mostly', 'outdated'] },
  unknown: { stretch: 'semi-condensed', lines: ['Not enough', 'information'] },
  some: { stretch: 'extra-condensed', lines: ['Some steps', 'probably changed'] },
};
const TURN = 300;
const SPREAD = 260;
/** In how many steps a light goes from off to on. */
const STEPS = 16;

export class Board {
  private canvas = document.createElement('canvas');
  private kind: VerdictKind | null = null;
  /** Of every light: where it is, how bright it was, and how bright it gets. */
  private lights: { x: number; y: number }[] = [];
  private was: number[] = [];
  private next: number[] = [];
  private pitch = 8;
  /** One light in every size, side by side, the first one for a light that is off. Drawing thousands of ready-made ones is much faster than thousands of shapes. */
  private sizes = document.createElement('canvas');
  private began = -Infinity;
  private origin = 0.5;
  private frame = 0;

  private host: HTMLElement;
  private text: HTMLElement;

  /** The text itself stays on the page below the lights, so its size decides how large the wall is. */
  constructor(host: HTMLElement, text: HTMLElement) {
    this.host = host;
    this.text = text;
    host.append(this.canvas);
    host.classList.add('lit');
    new ResizeObserver(() => this.build()).observe(host);
    void document.fonts.ready.then(() => this.build());
  }

  /** `origin` is where the light comes from: the version that was chosen, from 0 (left) to 1 (right). */
  show(kind: VerdictKind, origin: number): void {
    if (kind === this.kind) return;
    this.was = this.now();
    this.kind = kind;
    this.origin = origin;
    this.next = this.read();
    this.began = calm.matches || !this.lights.length ? -Infinity : performance.now();
    this.draw();
  }

  private build(): void {
    const { width, height } = this.host.getBoundingClientRect();
    if (!width || !this.kind) return;
    const sharp = Math.min(devicePixelRatio, 3);
    this.canvas.width = Math.round(width * sharp);
    this.canvas.height = Math.round(height * sharp);
    // An even number of pixels, so every light is equally sharp.
    const wanted = this.canvas.width / (narrow.matches ? 100 : 168) / 2;
    this.pitch = 2 * Math.max(2, Math.round(wanted));
    this.make();
    this.lights = [];
    const half = this.pitch / 2;
    for (let row = 0, y = half; y <= this.canvas.height - half + 1; row++, y += half) {
      for (let x = row % 2 ? this.pitch : half; x <= this.canvas.width - half + 1; x += this.pitch) this.lights.push({ x, y });
    }
    this.next = this.read();
    this.was = this.next;
    this.began = -Infinity;
    this.draw();
  }

  private make(): void {
    const [pitch, half] = [this.pitch, this.pitch / 2];
    this.sizes.width = pitch * (STEPS + 1);
    this.sizes.height = pitch;
    const pen = this.sizes.getContext('2d')!;
    pen.fillStyle = '#fff';
    for (let step = 0; step <= STEPS; step++) {
      const [x, r] = [pitch * step + half, (step ? 0.34 + 0.56 * (step / STEPS) : 0.3) * half];
      pen.beginPath();
      pen.moveTo(x, half - r); pen.lineTo(x + r, half); pen.lineTo(x, half + r); pen.lineTo(x - r, half);
      pen.fill();
    }
  }

  /** How much of a letter there is at every light, from 0 to 1. */
  private read(): number[] {
    const result: number[] = this.lights.map(() => 0);
    if (!this.kind || !this.lights.length) return result;
    const { stretch, lines } = SET[this.kind];
    const shown = narrow.matches ? lines : [lines.join(' ')];
    const small = 4 / this.pitch;
    const page = new OffscreenCanvas(Math.ceil(this.canvas.width * small), Math.ceil(this.canvas.height * small));
    const pen = page.getContext('2d', { willReadFrequently: true })!;
    const style = getComputedStyle(this.text);
    const scale = (this.canvas.width / this.host.getBoundingClientRect().width) * small;
    const size = parseFloat(style.fontSize) * scale;
    const high = page.height / shown.length;
    pen.fontStretch = stretch;
    pen.font = `800 ${size}px Archivo, Arial, sans-serif`;
    pen.fontStretch = stretch;
    pen.letterSpacing = `${-0.01 * size}px`;
    const widest = Math.max(...shown.map((line) => pen.measureText(line).width));
    pen.setTransform(this.kind === 'works' ? Math.min(1, page.width / widest) : (page.width * 0.99) / widest, 0, 0, 1, 0, 0);
    shown.forEach((line, i) => pen.fillText(line, 0, high * (i + 0.5) + size * 0.343));
    const { data } = pen.getImageData(0, 0, page.width, page.height);
    this.lights.forEach(({ x, y }, n) => {
      const [left, top] = [Math.round(x * small) - 1, Math.round(y * small) - 1];
      let sum = 0;
      for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) sum += data[((top + b) * page.width + left + a) * 4 + 3] ?? 0;
      result[n] = Math.min(1, Math.max(0, (sum / (9 * 255) - 0.12) / 0.6));
    });
    return result;
  }

  private now(): number[] {
    const passed = performance.now() - this.began;
    return this.next.map((to, n) => {
      const from = this.was[n] ?? 0;
      const start = Math.abs(this.lights[n]!.x / this.canvas.width - this.origin) * SPREAD;
      const at = Math.min(1, Math.max(0, (passed - start) / TURN));
      return from + (to - from) * at * at * (3 - 2 * at);
    });
  }

  private draw = (): void => {
    cancelAnimationFrame(this.frame);
    const pen = this.canvas.getContext('2d')!;
    const [pitch, half] = [this.pitch, this.pitch / 2];
    const steps = this.now().map((value) => (value < 0.12 ? 0 : Math.ceil(value * STEPS)));
    const lamps = (on: boolean) => this.lights.forEach(({ x, y }, n) => {
      const step = steps[n]!;
      if (step > 0 === on) pen.drawImage(this.sizes, step * pitch, 0, pitch, pitch, x - half, y - half, pitch, pitch);
    });
    pen.clearRect(0, 0, this.canvas.width, this.canvas.height);
    lamps(true);
    pen.globalCompositeOperation = 'source-in';
    pen.fillStyle = getComputedStyle(this.host).getPropertyValue('--field');
    pen.fillRect(0, 0, this.canvas.width, this.canvas.height);
    pen.globalCompositeOperation = 'source-over';
    pen.globalAlpha = 0.11;
    lamps(false);
    pen.globalAlpha = 1;
    // The colour takes a little longer than the lights.
    if (performance.now() - this.began < TURN + SPREAD + 200) this.frame = requestAnimationFrame(this.draw);
  };
}
