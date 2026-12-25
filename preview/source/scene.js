import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mix = (a, b, t) => a + (b - a) * t, clamp = (t) => Math.min(1, Math.max(0, t));
const smooth = (t) => { const u = clamp(t); return u ** 3 * (u * (u * 6 - 15) + 10); };
let seed = 5; const rnd = (a = 0, b = 1) => { seed = (seed * 1664525 + 1013904223) % 4294967296; return a + (b - a) * seed / 4294967296; };

/* ---------- shapes described by a distance, turned into a smooth mesh ---------- */
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); const f = (t) => t * t * (3 - 2 * t); const u = f(x - i), v = f(y - j), w = f(z - k); const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w) - 0.5; };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
const cap = (x, y, z, a, b, r1, r2) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2]; const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - mix(r1, r2, t); };
const ell = (x, y, z, c, r) => { const px = (x - c[0]) / r[0], py = (y - c[1]) / r[1], pz = (z - c[2]) / r[2]; const k = Math.hypot(px, py, pz); return (k - 1) * Math.min(r[0], r[1], r[2]) * (k < 1 ? 1 : 1); };
function net(f, lo, hi, s) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / s) + 1), [nx, ny, nz] = n;
  const d = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) d[id(i, j, k)] = f(lo[0] + i * s, lo[1] + j * s, lo[2] + k * s);
  const at = new Int32Array(nx * ny * nz).fill(-1), pos = [], ind = [];
  const E = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = []; let m = 0; for (let a = 0; a < 8; a++) { const v = d[id(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2))]; c.push(v); if (v < 0) m |= 1 << a; }
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, q = 0; for (const [a, b] of E) if ((c[a] < 0) !== (c[b] < 0)) { const t = c[a] / (c[a] - c[b]); x += mix(a & 1, b & 1, t); y += mix(a >> 1 & 1, b >> 1 & 1, t); z += mix(a >> 2, b >> 2, t); q++; }
    at[id(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / q) * s, lo[1] + (j + y / q) * s, lo[2] + (k + z / q) * s);
  }
  const quad = (a, b, c, e, flip) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; if (flip) ind.push(a, c, b, a, e, c); else ind.push(a, b, c, a, c, e); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const v = d[id(i, j, k)] < 0;
    if (v !== d[id(i + 1, j, k)] < 0) quad(at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], at[id(i, j, k)], at[id(i, j - 1, k)], !v);
    if (v !== d[id(i, j + 1, k)] < 0) quad(at[id(i - 1, j, k - 1)], at[id(i - 1, j, k)], at[id(i, j, k)], at[id(i, j, k - 1)], !v);
    if (v !== d[id(i, j, k + 1)] < 0) quad(at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], at[id(i, j, k)], at[id(i - 1, j, k)], !v); }
  const nor = new Float32Array(pos.length), e = s * 0.7;
  for (let p = 0; p < pos.length; p += 3) { const [x, y, z] = [pos[p], pos[p + 1], pos[p + 2]]; const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1; nor[p] = a / l; nor[p + 1] = b / l; nor[p + 2] = c / l; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(ind); return g;
}

/* ---------- the room ---------- */
const W = 1920, H = 1200;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setSize(W, H, false); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.autoClear = true;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#b9beb4');
const std = (color, roughness = 0.6, more = {}) => new THREE.MeshPhysicalMaterial({ color, roughness, ...more });
const add = (geometry, material, place, parent = scene) => { const m = new THREE.Mesh(geometry, material); if (place) m.position.set(...place); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };

const env = (() => { const s = new THREE.Scene(); const room = new THREE.Mesh(new THREE.BoxGeometry(400, 260, 400), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.62, 0.62, 0.59), side: THREE.BackSide })); s.add(room);
  const lamp = (w, h, p, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); };
  lamp(170, 130, [-195, 40, 20], [7, 7.4, 8]); lamp(260, 150, [20, 125, -20], [2.4, 2.35, 2.2]); lamp(60, 120, [195, 20, -60], [0.9, 0.8, 0.7]);
  const p = new THREE.PMREMGenerator(renderer); return p.fromScene(s, 0.02).texture; })();
scene.environment = env; scene.environmentIntensity = 0.95;

const wood = canvas(4096, 2048, (g, w, h) => {
  const planks = 4; for (let p = 0; p < planks; p++) { const y0 = p * h / planks, hh = h / planks; const l = rnd(-3, 3); g.fillStyle = `hsl(${31 + rnd(-1, 1)} 38% ${61 + l}%)`; g.fillRect(0, y0, w, hh); g.save(); g.beginPath(); g.rect(0, y0, w, hh); g.clip();
    const ph = rnd(0, 9); for (let i = 0; i < 420; i++) { const y = y0 + rnd(0, hh); g.strokeStyle = `hsla(${26 + rnd(-3, 4)} ${rnd(30, 45)}% ${rnd(34, 52)}% / ${rnd(0.04, 0.2)})`; g.lineWidth = rnd(0.6, 3.4); g.beginPath(); for (let x = 0; x <= w; x += 64) { const yy = y + Math.sin(x / 900 + ph + y / 260) * 22 + Math.sin(x / 260 + ph * 2 + y / 90) * 4; x ? g.lineTo(x, yy) : g.moveTo(x, yy); } g.stroke(); }
    for (let i = 0; i < 2600; i++) { g.fillStyle = `hsla(26 40% 30% / ${rnd(0.05, 0.22)})`; g.fillRect(rnd(0, w), y0 + rnd(0, hh), rnd(8, 60), 1.2); } g.restore(); g.fillStyle = 'hsla(26 40% 22% / .55)'; g.fillRect(0, y0, w, 2.5); } });
add(new RoundedBoxGeometry(190, 3, 78, 4, 0.7), [std('#c49a6a', 0.55), std('#c49a6a', 0.55), std('#ffffff', 0.5, { map: wood }), std('#a87f52', 0.6), std('#c49a6a', 0.55), std('#c49a6a', 0.55)], [0, -1.5, -9]);
const wall = add(new THREE.PlaneGeometry(700, 320), std('#d3d8cd', 0.95), [0, 40, -88]); wall.castShadow = false;
add(new THREE.PlaneGeometry(700, 500), std('#6d6458', 0.9), [0, -74, 60]).rotation.x = -Math.PI / 2;

/* ---------- the laptop: 34 cm wide ---------- */
const metal = std('#c5c8ca', 0.36, { metalness: 0.95 }), dark = std('#17181a', 0.5), glass = std('#050506', 0.16);
const laptop = new THREE.Group(); scene.add(laptop); laptop.position.set(2, 0, -3); laptop.rotation.y = 0.1;
add(new RoundedBoxGeometry(34.4, 1.15, 23.6, 5, 0.5), metal, [0, 0.72, 0], laptop);
for (const x of [-14, 14]) for (const z of [-9, 9]) add(new THREE.CylinderGeometry(0.7, 0.7, 0.16, 20), dark, [x, 0.08, z], laptop);
const rows = [[['esc', 1.2], ...Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, 1.05]), ['', 1.2]], [...'`1234567890-='].map((c) => [c, 1]).concat([['delete', 2]]), [['tab', 1.5], ...[...'QWERTYUIOP[]'].map((c) => [c, 1]), ['\\', 1.5]], [['caps', 1.8], ...[...'ASDFGHJKL;\''].map((c) => [c, 1]), ['return', 2.2]], [['shift', 2.3], ...[...'ZXCVBNM,./'].map((c) => [c, 1]), ['shift', 2.7]], [['fn', 1], ['ctrl', 1], ['alt', 1], ['cmd', 1.25], ['', 5.5], ['cmd', 1.25], ['alt', 1], ['<', 1], ['^', 1], ['>', 1]]];
const U = 1.9, KZ = -8.7; add(new RoundedBoxGeometry(29.2, 0.1, 11.6, 3, 0.05), std('#0e0f10', 0.7), [0, 1.27, -3.25], laptop);
const legend = [];
{ let z = KZ; for (const [r, row] of rows.entries()) { const depth = r ? U : 1.15; const total = row.reduce((s, k) => s + k[1], 0); let x = -14.4; const unit = 28.8 / total; for (const [name, w] of row) { const kw = w * unit; add(new RoundedBoxGeometry(kw - 0.26, 0.2, depth - 0.26, 3, 0.09), dark, [x + kw / 2, 1.38, z + depth / 2 - 0.25], laptop); legend.push([name, x + kw / 2, z + depth / 2 - 0.25, name.length > 1]); x += kw; } z += depth; } }
const letters = canvas(2920, 1160, (g) => { g.fillStyle = '#d5d8da'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [n, x, z, small] of legend) { g.font = `${small ? 36 : 62}px Arial`; g.fillText(n, (x + 14.6) * 100, (z + 3.25 + 5.8) * 100); } });
const print = add(new THREE.PlaneGeometry(29.2, 11.6), new THREE.MeshStandardMaterial({ map: letters, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }), [0, 1.487, -3.25], laptop); print.rotation.x = -Math.PI / 2; print.castShadow = false;
add(new RoundedBoxGeometry(12.9, 0.04, 7.7, 2, 0.02), std('#6f7274', 0.5, { metalness: 0.6 }), [0, 1.29, 7], laptop).castShadow = false; add(new RoundedBoxGeometry(12.7, 0.1, 7.5, 3, 0.05), std('#c2c5c7', 0.3, { metalness: 0.9 }), [0, 1.3, 7], laptop).castShadow = false;
const lid = new THREE.Group(); lid.position.set(0, 1.15, -11.7); lid.rotation.x = -0.33; laptop.add(lid);
add(new THREE.CylinderGeometry(0.42, 0.42, 26, 20), dark, [0, 0, 0], lid).rotation.z = Math.PI / 2;
add(new RoundedBoxGeometry(34.4, 22.4, 0.55, 5, 0.27), metal, [0, 11.5, -0.1], lid);
add(new RoundedBoxGeometry(33.9, 21.9, 0.1, 4, 0.05), glass, [0, 11.5, 0.19], lid);
const film = document.createElement('canvas'); film.width = 1920; film.height = 1200; const fg = film.getContext('2d', { alpha: false });
const filmTexture = new THREE.CanvasTexture(film); filmTexture.colorSpace = THREE.SRGBColorSpace; filmTexture.anisotropy = 16; filmTexture.generateMipmaps = true; filmTexture.minFilter = THREE.LinearMipmapLinearFilter;
// The picture on the screen leaves the tone curve with its own colours: this is the inverse of the curve at the end.
const lit = new THREE.ShaderMaterial({ uniforms: { t: { value: filmTexture } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D t;varying vec2 u;void main(){vec3 c=min(texture2D(t,u,-.6).rgb,vec3(.955));gl_FragColor=vec4(-log(1.-c)/1.6,1.);}' });
const display = add(new THREE.PlaneGeometry(32.8, 20.5), lit, [0, 11.65, 0.247], lid); display.castShadow = display.receiveShadow = false;
add(new THREE.CircleGeometry(0.16, 20), std('#1b2430', 0.1), [0, 22.15, 0.247], lid);
const glow = new THREE.PointLight('#eef2ff', 30, 90, 2); glow.position.set(0, 11.6, 9); lid.add(glow);

/* ---------- things on the desk ---------- */
const lathe = (pts, material, place, parent) => add(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 72), material, place, parent);
const mug = new THREE.Group(); scene.add(mug); mug.position.set(-31, 0, -17); mug.rotation.y = 2.5; const glaze = std('#e8ab27', 0.32, { clearcoat: 0.6, clearcoatRoughness: 0.2, side: THREE.DoubleSide });
lathe([[0, 0.05], [3.3, 0.05], [3.75, 0.3], [4, 1], [4.05, 8.8], [3.95, 9.05], [3.78, 9.05], [3.7, 8.8], [3.65, 1.2], [0, 0.9]], glaze, [0, 0, 0], mug);
const ear = add(new THREE.TorusGeometry(2.5, 0.52, 20, 48, Math.PI * 1.15), glaze, [3.9, 4.7, 0], mug); ear.rotation.z = -Math.PI * 0.575;
add(new THREE.CircleGeometry(3.68, 48), std('#2c1509', 0.12), [0, 7.9, 0], mug).rotation.x = -Math.PI / 2;
const plant = new THREE.Group(); scene.add(plant); plant.position.set(-52, 0, -30); lathe([[0, 0], [5.6, 0], [6, 0.4], [7.2, 11], [7.2, 12], [6.5, 12], [6.3, 10.6], [0, 10.6]], std('#e7e5de', 0.7), [0, 0, 0], plant); add(new THREE.CircleGeometry(6.4, 40), std('#33261c', 1), [0, 10.8, 0], plant).rotation.x = -Math.PI / 2;
for (let i = 0; i < 30; i++) { const L = rnd(15, 29), w = rnd(1.8, 3), bend = rnd(0.5, 1.35), pos = [], ind = []; const n = 16; for (let a = 0; a <= n; a++) { const t = a / n, r = Math.sin(t * bend) / bend * L, y = L * t - (1 - Math.cos(t * bend)) / bend * L * 0.35, hw = w * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.05)) ** 0.8; for (const s of [-1, 0, 1]) pos.push(s * hw, y - (s === 0 ? 0.35 : 0), r * 0.62); if (a < n) for (const s of [0, 1]) { const q = a * 3 + s; ind.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ind); g.computeVertexNormals(); const m = add(g, std(new THREE.Color().setHSL(rnd(0.27, 0.34), rnd(0.28, 0.42), rnd(0.2, 0.32)), 0.55, { side: THREE.DoubleSide }), [rnd(-2.5, 2.5), 10.5, rnd(-2.5, 2.5)], plant); m.rotation.y = i * 2.4 + rnd(-0.3, 0.3); }
const pad = new THREE.Group(); scene.add(pad); pad.position.set(46, 0, -14); pad.rotation.y = -0.22; add(new RoundedBoxGeometry(15, 1.5, 21, 3, 0.25), std('#23372f', 0.7), [0, 0.77, 0], pad); add(new RoundedBoxGeometry(14.6, 1.2, 20.8, 2, 0.1), std('#efece3', 0.9), [0.35, 0.77, 0], pad); add(new RoundedBoxGeometry(14, 1.3, 19.6, 3, 0.22), std('#a4442f', 0.65), [0.4, 2.2, 0.3], pad).rotation.y = 0.09;
const pen = add(new THREE.CylinderGeometry(0.42, 0.42, 14, 24), std('#1c1d1f', 0.3, { metalness: 0.3 }), [1, 3.27, 0.5], pad); pen.rotation.set(Math.PI / 2, 0, 0.5);
const frame = new THREE.Group(); scene.add(frame); frame.position.set(30, 62, -87); add(new RoundedBoxGeometry(50, 64, 2.4, 3, 0.4), std('#2a2c28', 0.5), [0, 0, 0], frame); add(new THREE.PlaneGeometry(46, 60), std('#ffffff', 0.9, { map: canvas(460, 600, (g) => { g.fillStyle = '#eceae1'; g.fillRect(0, 0, 460, 600); g.fillStyle = '#e8ab27'; g.beginPath(); g.arc(270, 210, 92, 0, 7); g.fill(); g.fillStyle = '#3c5548'; g.beginPath(); g.moveTo(0, 600); g.lineTo(0, 400); g.quadraticCurveTo(140, 270, 280, 410); g.quadraticCurveTo(360, 480, 460, 390); g.lineTo(460, 600); g.fill(); g.fillStyle = '#26382f'; g.beginPath(); g.moveTo(0, 600); g.lineTo(0, 500); g.quadraticCurveTo(200, 410, 460, 540); g.lineTo(460, 600); g.fill(); }) }), [0, 0, 1.25], frame);

/* ---------- the mouse, and the hand on it ---------- */
const mouse = new THREE.Group(); scene.add(mouse);
const shell = (x, y, z) => { const t = (z + 6.1) / 12.2, h = 1.2 + 2.5 * Math.sin(Math.PI * clamp(t * 0.86 + 0.09)) ** 0.9; const px = Math.abs(x) / (3.05 + 0.3 * t), pz = Math.abs(z) / 6.2, py = Math.max(0, y) / h; return Math.max(((px ** 3 + pz ** 3 + py ** 2.4) ** (1 / 2.7) - 1) * 2.4, 0.12 - y); };
add(net(shell, [-4.2, -0.2, -7], [4.2, 4.6, 7], 0.16), std('#2b2d2f', 0.4), [0, 0, 0], mouse);
const wheel = add(new THREE.CylinderGeometry(0.75, 0.75, 0.55, 32), std('#e8ab27', 0.6), [0, 2.15, -3.9], mouse); wheel.rotation.z = Math.PI / 2;
const F = { index: [[-1.9, 4.6, -0.4], [-1.75, 4.65, -3.5], [-1.6, 3.85, -5.6], [-1.5, 2.95, -6.9]], middle: [[0.1, 4.75, -0.8], [0.65, 4.8, -4.2], [0.9, 3.85, -6.4], [0.95, 2.85, -7.6]], ring: [[2, 4.6, -0.3], [3.1, 4.2, -3], [3.5, 2.8, -4.4], [3.5, 1.5, -5]], little: [[3.4, 3.9, 0.7], [4.3, 3.2, -1.2], [4.5, 2, -2.3], [4.35, 1, -2.9]], thumb: [[-2.2, 3.4, 5], [-3.7, 2.9, 2.2], [-4, 1.9, -0.4], [-3.7, 1.35, -2.1]] };
const hand = (x, y, z) => { let d = cap(x, y, z, [0.7, 3.1, 11.5], [0.6, 3.6, 7.4], 2.55, 2.5); const px = x - 0.5, t = clamp((z + 0.6) / 8); const yy = y - mix(4.5, 3.75, t); d = smin(d, (Math.hypot(px / mix(3.45, 2.7, t), yy / 1.45, (z - 3.6) / 5) - 1) * 1.45, 2.2);
  for (const [n, p] of Object.entries(F)) { const r = n === 'thumb' ? [1.35, 1.05, 0.9, 0.72] : n === 'little' ? [0.85, 0.72, 0.62, 0.55] : [0.98, 0.84, 0.75, 0.64]; let q = 9; for (let i = 0; i < 3; i++) q = smin(q, cap(x, y, z, p[i], p[i + 1], r[i], r[i + 1]), 0.25); d = smin(d, q, n === 'thumb' ? 1.5 : 0.9); } return d; };
const handGeometry = net(hand, [-5.8, -0.2, -9], [6, 7, 14.6], 0.17);
const skin = std('#c98a68', 0.52, { sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ff9a76') });
const right = add(handGeometry, skin, [0.1, 0.15, 3.3], mouse); right.scale.setScalar(0.86); const rest = handGeometry.attributes.position.array.slice();
const near = Float32Array.from({ length: rest.length / 3 }, (_, i) => { const [x, y, z] = rest.subarray(i * 3, i * 3 + 3); if (z > 0) return 0; const q = Math.min(cap(x, y, z, F.index[0], F.index[1], 1, 0.85), cap(x, y, z, F.index[1], F.index[2], 0.85, 0.75), cap(x, y, z, F.index[2], F.index[3], 0.75, 0.64)); return clamp(1 - q / 0.5) * clamp(-z / 5); });

/* ---------- the person ---------- */
const PX = -15, wool = std('#3f5a63', 0.95, { sheen: 0.8, sheenRoughness: 0.6, sheenColor: new THREE.Color('#9fb7bd') });
const fold = (x, y, z, a = 1) => a * (0.9 * noise(x / 7, y / 4.2, z / 7) + 0.4 * noise(x / 2.6 + 9, y / 1.9, z / 2.6) + 0.07 * Math.sin(x * 9) * Math.sin(y * 9));
const S = V(PX + 16.5, 22.5, 45), SL = V(PX - 16.5, 22.5, 45), SHR = [S.x, S.y, S.z], SHL = [SL.x, SL.y, SL.z];
const torso = (x, y, z) => { let d = ell(x, y, z, [PX, -16, 50], [17.5, 30, 12.5]); d = smin(d, ell(x, y, z, [PX, 9, 47], [17, 19, 11.5]), 8); d = smin(d, cap(x, y, z, [PX, 27, 44.5], SHR, 5.6, 6.3), 5); d = smin(d, cap(x, y, z, [PX, 27, 44.5], SHL, 5.6, 6.3), 5); d = smin(d, cap(x, y, z, [PX, 27, 44.2], [PX, 33, 42.4], 7.2, 6.5), 3.5); return (d + fold(x, y, z)) * 0.8; };
add(net(torso, [PX - 27, -46, 30], [PX + 27, 37, 66], 0.55), wool);
const head = new THREE.Group(); scene.add(head); head.position.set(PX, 36, 42);
add(net((x, y, z) => { let d = cap(x, y, z, [PX, 28, 43.5], [PX, 41, 40.5], 5.9, 5.5); d = smin(d, ell(x, y, z, [PX, 50.5, 37], [7.4, 11, 9.4]), 3); d = smin(d, ell(x, y, z, [PX, 43.5, 33.5], [5.2, 5.5, 6.2]), 3); for (const s of [-1, 1]) d = smin(d, ell(x, y, z, [PX + s * 7.9, 49, 38.6], [1.1, 3.1, 2]), 0.8); return d; }, [PX - 11, 25, 24], [PX + 11, 64, 52], 0.42).translate(-PX, -36, -42), skin, null, head);
const hair = (x, y, z) => { const c = [PX, 52.6, 38.6]; let d = ell(x, y, z, c, [9.1, 11.4, 10.7]); const a = Math.atan2(x - PX, z - 38), strand = noise(a * 9, y / 5.5, 3) * 1.1 + noise(a * 26, y / 7, 8) * 0.55 + noise(x / 3.4, y / 3.4, z / 3.4) * 1.5; d += strand; const line = 46.6 - (z - 40) * 0.36 + noise(x * 1.4, 1, z * 1.4) * 1.6; d = Math.max(d, (line - y) * 0.7); const face = (30.5 + (y - 52) * -0.18) - z; return Math.max(d, face * 0.8) * 0.75; };
add(net(hair, [PX - 12.5, 38, 24], [PX + 12.5, 67, 53], 0.26).translate(-PX, -36, -42), std('#3a2417', 0.62, { sheen: 0.5, sheenRoughness: 0.35, sheenColor: new THREE.Color('#a8764c') }), null, head);
// The bones keep their length, so the sleeves can be fixed shapes that only turn.
const UP = 28, LOW = 25.5, sleeve = (len, r1, r2, k) => net((x, y, z) => (cap(x, y, z, [0, 0, 0], [0, 0, len], r1, r2) + fold(x + k, z * 0.9, y, 0.8)) * 0.8, [-9, -9, -8], [9, 9, len + 7], 0.42);
const upG = sleeve(UP, 5.8, 4.7, 3), lowG = sleeve(LOW - 2, 4.7, 3.5, 31);
const cuff = new THREE.TorusGeometry(3, 0.75, 20, 60);
const arm = () => ({ up: add(upG, wool), low: add(lowG, wool), cuff: add(cuff, wool) });
const bend = (a, from, wrist, out) => { const d = wrist.clone().sub(from), L = Math.min(d.length(), UP + LOW - 0.1); d.normalize(); const x = (UP * UP - LOW * LOW + L * L) / (2 * L), h = Math.sqrt(Math.max(0, UP * UP - x * x)); const side = out.clone().sub(d.clone().multiplyScalar(out.dot(d))).normalize(); const elbow = from.clone().addScaledVector(d, x).addScaledVector(side, h);
  a.up.position.copy(from); a.up.lookAt(elbow); a.low.position.copy(elbow); a.low.lookAt(wrist); const f = wrist.clone().sub(elbow).normalize(); a.cuff.position.copy(wrist).addScaledVector(f, -0.6); a.cuff.lookAt(wrist.clone().addScaledVector(f, 9)); };
const armR = arm(), armL = arm();
const left = new THREE.Group(); scene.add(left); left.position.set(-26, -1.05, 14); left.rotation.y = -0.45; left.scale.set(-1, 0.92, 1); add(handGeometry.clone(), skin, null, left).geometry.attributes.position.array.set(rest);
for (const m of left.children) m.material = Object.assign(skin.clone(), { side: THREE.DoubleSide });

/* ---------- light ---------- */
const area = (color, power, size) => { const l = new THREE.DirectionalLight(color, power); l.castShadow = true; l.shadow.mapSize.set(size, size); Object.assign(l.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 10, far: 520 }); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.12; l.shadow.radius = 2.5; l.target.position.set(0, 5, 0); scene.add(l, l.target); return l; };
const key = area('#fff1dd', 4.4, 4096), dome = area('#eaf0f3', 2.1, 512); key.shadow.normalBias = 0.05; key.shadow.bias = -0.0004; dome.shadow.radius = 5; dome.shadow.normalBias = 0.35;

/* ---------- everything that never moves becomes one mesh for each material: far fewer things to draw ---------- */
scene.updateMatrixWorld(true);
{ const moving = new Set([display, print]); for (const g of [mouse, head]) g.traverse((o) => moving.add(o)); for (const a of [armR, armL]) for (const m of Object.values(a)) moving.add(m);
  const groups = new Map(); scene.traverse((m) => { if (!m.isMesh || moving.has(m) || Array.isArray(m.material) || m.material.map) return; const k = m.material; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); });
  for (const [material, all] of groups) { if (all.length < 2) continue; const list = all.map((m) => { let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n); g.clearGroups(); g.applyMatrix4(m.matrixWorld); if (m.matrixWorld.determinant() < 0) { for (const a of [g.attributes.position, g.attributes.normal]) for (let i = 0; i < a.count; i += 3) { const t = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)]; a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)); a.setXYZ(i + 2, ...t); } } return g; });
    const m = add(mergeGeometries(list), material); m.castShadow = all[0].castShadow; for (const o of all) o.removeFromParent(); } }

/* ---------- camera ---------- */
const camera = new THREE.PerspectiveCamera(32, W / H, 5, 900);
scene.updateMatrixWorld(true);
const C = display.getWorldPosition(V()), N = V(0, 0, 1).transformDirection(display.matrixWorld), R = V(1, 0, 0).transformDirection(display.matrixWorld), UPV = V(0, 1, 0).transformDirection(display.matrixWorld);
const on = (r, u, n) => C.clone().addScaledVector(R, r).addScaledVector(UPV, u).addScaledVector(N, n);
const SHOTS = {
  room: { at: V(53, 57, 119), to: V(-1.5, 20, 0), fov: 34, lens: 1.3 },
  near: { at: on(1, 0.8, 50), to: on(0.1, -0.7, 0), fov: 27.5, lens: 0.2, still: 1 },
  hand: { at: V(34, 35, 54), to: V(12.5, 6.8, -7), fov: 34, lens: 0.35 },
};
// [second, shot]: it stands still between two of the same.
let PLAN = [[0, 'room'], [1.5, 'room'], [3.3, 'near'], [10.6, 'near'], [11.9, 'hand'], [13.6, 'hand'], [14.9, 'near'], [19.2, 'near'], [21.1, 'room']];
const arc = V(9, 5, 6);
function shoot(t) {
  let i = PLAN.findLastIndex(([s]) => s <= t); i = Math.max(0, Math.min(PLAN.length - 2, i)); const [[t0, a], [t1, b]] = [PLAN[i], PLAN[i + 1]]; const A = SHOTS[a], B = SHOTS[b], k = a === b ? 0 : smooth((t - t0) / (t1 - t0)); const over = a === b ? 0 : Math.sin(Math.PI * k);
  const at = A.at.clone().lerp(B.at, k).addScaledVector(arc, over), to = A.to.clone().lerp(B.to, k);
  // Hardly visible, but a camera that is held is never completely still.
  const sway = 1 - mix(A.still ?? 0, B.still ?? 0, k); at.x += Math.sin(t * 2 * Math.PI / 21.15) * 0.9 * sway; at.y += Math.sin(t * 4 * Math.PI / 21.15) * 0.4 * sway;
  camera.position.copy(at); camera.lookAt(to); camera.fov = mix(A.fov, B.fov, k); camera.updateMatrixWorld(true); return { lens: mix(A.lens, B.lens, k), focus: C.clone().sub(at).dot(camera.getWorldDirection(V())) };
}

/* ---------- many slightly different pictures become one: soft shadows, soft edges, depth ---------- */
const target = (type) => new THREE.WebGLRenderTarget(W, H, { type, depthBuffer: type === THREE.HalfFloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
const one = target(THREE.HalfFloatType), sum = target(THREE.FloatType);
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), VERT = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (fragmentShader, uniforms, more) => { const s = new THREE.Scene(); const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...more }); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); return { s, m }; };
const plus = pass('uniform sampler2D t;uniform float k;varying vec2 u;void main(){gl_FragColor=vec4(min(texture2D(t,u).rgb,vec3(8.))*k,1.);}', { t: { value: one.texture }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
const end = pass('uniform sampler2D t;varying vec2 u;void main(){vec3 c=1.-exp(-1.6*texture2D(t,u).rgb);vec2 q=u-.5;c*=1.-.32*smoothstep(.25,.95,dot(q,q)*2.);c=mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));gl_FragColor=vec4(c,1.);}', { t: { value: sum.texture } });
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
function render(t, samples) {
  const { lens, focus } = shoot(t); const home = camera.position.clone(), rx = V(1, 0, 0).applyQuaternion(camera.quaternion), ry = V(0, 1, 0).applyQuaternion(camera.quaternion), px = H / 2 / Math.tan(camera.fov * Math.PI / 360);
  renderer.setRenderTarget(sum); renderer.setClearColor(0, 0); renderer.clear(); plus.m.uniforms.k.value = 1 / samples;
  for (let i = 0; i < samples; i++) {
    const a = halton(i + 1, 5) * 2 * Math.PI, r = Math.sqrt(halton(i + 1, 7)) * lens, dx = Math.cos(a) * r, dy = Math.sin(a) * r;
    camera.position.copy(home).addScaledVector(rx, dx).addScaledVector(ry, dy); camera.updateMatrixWorld(true);
    camera.setViewOffset(W, H, halton(i + 1, 2) - 0.5 - dx * px / focus, halton(i + 1, 3) - 0.5 + dy * px / focus, W, H);
    key.position.set(-185, 105 + (halton(i + 1, 3) - 0.5) * 95, 85 + (halton(i + 1, 2) - 0.5) * 130);
    const az = 2 * Math.PI * halton(i + 1, 11), up = Math.sqrt(0.06 + 0.94 * halton(i + 1, 13)), fl = Math.sqrt(1 - up * up); dome.position.set(Math.cos(az) * fl * 230, up * 230, Math.sin(az) * fl * 230 + 10);
    renderer.autoClear = true; renderer.setRenderTarget(one); renderer.render(scene, camera);
    renderer.autoClear = false; renderer.setRenderTarget(sum); renderer.render(plus.s, flat);
  }
  camera.position.copy(home); renderer.setRenderTarget(null); renderer.render(end.s, flat);
}

/* ---------- the film on the screen, and the hand that belongs to it ---------- */
let info, decoder, waiting = [], last = -1, shown = -1, want = -1;
async function load() { info = await (await fetch('/info')).json(); info.bytes = new Uint8Array(await (await fetch('/film')).arrayBuffer()); }
const open = () => { decoder?.close(); decoder = new VideoDecoder({ output: (f) => { if (f.timestamp === want) waiting.push(f); else f.close(); }, error: (e) => { throw e; } }); decoder.configure({ codec: 'avc1.640033', codedWidth: 1920, codedHeight: 1200, description: Uint8Array.from(atob(info.config), (c) => c.charCodeAt(0)), optimizeForLatency: true }); };
async function picture(frame) {
  let n = info.samples.findLastIndex((s) => s.at <= frame); if (n === shown) return; want = n;
  if (n < last || !decoder || info.samples.slice(last + 1, n + 1).some((s) => s.key)) { const k = info.samples.findLastIndex((s, i) => i <= n && s.key); if (k > last || n < last || !decoder) { open(); last = k - 1; } }
  for (let i = last + 1; i <= n; i++) { const s = info.samples[i]; decoder.decode(new EncodedVideoChunk({ type: s.key ? 'key' : 'delta', timestamp: i, data: info.bytes.subarray(s.offset, s.offset + s.size) })); } last = n;
  for (let i = 0; !waiting.some((f) => f.timestamp === n); i++) { if (i > 4000) throw new Error(`no picture ${n}`); await new Promise((r) => setTimeout(r, 1)); }
  for (const f of waiting) { if (f.timestamp === n) fg.drawImage(f, 0, 0); f.close(); } waiting = []; shown = n; filmTexture.needsUpdate = true;
}
function pose(frame) {
  const p = info.path[Math.min(info.path.length - 1, frame)], [x, y] = p, press = p[6] ?? 0;
  mouse.position.set(29 + (x - 480) / 960 * 10, 0, 6 + (y - 300) / 600 * 7); mouse.rotation.y = 0.1 - (x - 480) / 960 * 0.12;
  const a = handGeometry.attributes.position; for (let i = 0; i < near.length; i++) a.array[i * 3 + 1] = rest[i * 3 + 1] - near[i] * (press * 0.42 - 0.12); a.needsUpdate = true;
  mouse.updateMatrixWorld(true); bend(armR, S, mouse.localToWorld(V(0.7, 3, 11.6)), V(0.75, -0.75, 0.35));
  const s = frame / 60 * 2 * Math.PI / 21.15; head.rotation.set(-(y - 300) / 600 * 0.05 + Math.sin(s * 5) * 0.008, -(x - 480) / 960 * 0.09 - 0.16, Math.sin(s * 3) * 0.012);
  left.updateMatrixWorld(true); bend(armL, SL, left.localToWorld(V(0.7, 3.3, 9.6)), V(-0.8, -0.7, 0.3));
}
window.still = async (t, samples, shot) => { const keep = PLAN; if (shot) PLAN = [[0, shot], [99, shot]]; const f = Math.round(t * 60); await picture(f); pose(f); const t0 = performance.now(); render(t, samples); const px = new Uint8Array(4); renderer.getContext().readPixels(0, 0, 1, 1, 6408, 5121, px); const ms = performance.now() - t0; PLAN = keep; const b = await new Promise((r) => renderer.domElement.toBlob(r, 'image/jpeg', 0.93)); const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { jpg: btoa(s), ms }; };
window.segment = async (from, to, samples, step) => {
  let config = null, failure = null; const out = []; const b64 = (b) => { let s = ''; const u = new Uint8Array(b); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const enc = new VideoEncoder({ output: (c, m) => { if (m?.decoderConfig?.description && !config) config = b64(m.decoderConfig.description); const d = new Uint8Array(c.byteLength); c.copyTo(d); out.push({ data: b64(d), at: Math.round(c.timestamp * 60 / 1e6), key: c.type === 'key' }); }, error: (e) => { failure = e; } });
  enc.configure({ codec: 'avc1.640033', width: W, height: H, framerate: 60 / step, bitrate: W * H * 3.5, bitrateMode: 'variable', latencyMode: 'quality', hardwareAcceleration: 'prefer-software', avc: { format: 'avc' } });
  for (let f = from; f < to; f += step) { await picture(f); pose(f); render(f / 60, samples); const v = new VideoFrame(renderer.domElement, { timestamp: Math.round(f * 1e6 / 60) }); enc.encode(v, { keyFrame: (f - from) % 120 === 0 }); v.close(); while (enc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 3)); if (failure) throw failure; }
  await enc.flush(); if (failure) throw failure; return { config, out };
};
await load(); window.ready = true;
