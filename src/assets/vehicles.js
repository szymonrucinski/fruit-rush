// Fruit Rush - vehicles: eight go-karts built out of tropical fruit.
// Procedural only. Units metres, Y up, karts face +Z. No side effects on import.
// Smooth-shaded PBR models: expects sRGB output, tone mapping, a sun with shadows and scene.environment.
import * as THREE from 'three';

export const VEHICLES = [
  { id: 'pineapple', name: 'Pine Rocket', stats: { speed: 4, accel: 2, handling: 3, weight: 4 }, colors: ['#e9a22a', '#f6c341', '#ffe066', '#2f9e3a', '#6b3d10'] },
  { id: 'coconut', name: 'Coco Loco', stats: { speed: 2, accel: 3, handling: 3, weight: 5 }, colors: ['#6e4526', '#fffaf0', '#9c6b3f', '#4a2b14'] },
  { id: 'banana', name: 'Banana Blitz', stats: { speed: 5, accel: 3, handling: 2, weight: 2 }, colors: ['#ffd92e', '#fff6d0', '#e8b81e', '#7a5320'] },
  { id: 'watermelon', name: 'Melon Wedge', stats: { speed: 3, accel: 3, handling: 2, weight: 5 }, colors: ['#f0303f', '#2f9e3a', '#14632a', '#dff0b0', '#1c1014'] },
  { id: 'mango', name: 'Mango Tango', stats: { speed: 3, accel: 4, handling: 4, weight: 2 }, colors: ['#ff8a1e', '#ffc928', '#e8362a', '#7dbb2e'] },
  { id: 'papaya', name: 'Papaya Clipper', stats: { speed: 4, accel: 3, handling: 3, weight: 3 }, colors: ['#ff7a3c', '#f4b32a', '#6fae2e', '#1b1512'] },
  { id: 'dragonfruit', name: 'Dragon Drifter', stats: { speed: 4, accel: 2, handling: 5, weight: 2 }, colors: ['#e8247a', '#fbf7f2', '#b7d63a', '#ff5a9e', '#1b1512'] },
  { id: 'kiwi', name: 'Kiwi Zinger', stats: { speed: 2, accel: 5, handling: 4, weight: 1 }, colors: ['#8b6b3d', '#8fd130', '#f6f3d8', '#b5e655'] },
];

// ---------------------------------------------------------------------------
// caches + small utilities
// ---------------------------------------------------------------------------
const TAU = Math.PI * 2;
const SEAT_Z = -0.3;
const _cache = new Map();
function cached(key, make) {
  let v = _cache.get(key);
  if (v === undefined) { v = make(); _cache.set(key, v); }
  return v;
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];

// ---------------------------------------------------------------------------
// canvas textures (512 px, smooth). Every painter gets (g, rand, B, ...args):
// B = true paints a grey height field instead, which is turned into a normal map.
// ---------------------------------------------------------------------------
const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
function disc(g, c, x, y, r) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function ell(g, c, x, y, rx, ry, rot = 0) { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); }
function poly(g, c, pts) {
  g.fillStyle = c; g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.closePath(); g.fill();
}
function line(g, c, w, x0, y0, x1, y1) {
  g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
}
function rrect(g, c, x, y, w, h, r) {
  g.fillStyle = c; g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath(); g.fill();
}
const stops = (gr, st) => { st.forEach(([t, c]) => gr.addColorStop(t, c)); return gr; };
const lin = (g, x0, y0, x1, y1, st) => stops(g.createLinearGradient(x0, y0, x1, y1), st);
const rad = (g, x, y, r0, r1, st) => stops(g.createRadialGradient(x, y, r0, x, y, r1), st);
const gray = (t) => { const v = Math.round(255 * Math.max(0, Math.min(1, t))); return `rgb(${v},${v},${v})`; };
const mirror = (st) => st.map(([t, c]) => [t / 2, c]).concat(st.slice().reverse().map(([t, c]) => [1 - t / 2, c]));
function dots(g, r, n, w, h, cols, r0, r1) {
  for (let i = 0; i < n; i++) disc(g, pick(r, cols), r() * w, r() * h, r0 + r() * (r1 - r0));
}
function fibres(g, r, B, W, H, n, cols, lenA, lenB, wA, wB) { // tileable hairy strokes running along V
  for (let i = 0; i < n; i++) {
    const x = r() * W, y = r() * H, len = lenA + r() * lenB, sl = (r() - 0.5) * 0.4 * len;
    const c = B ? gray(0.1 + r() * 0.9) : pick(r, cols);
    g.strokeStyle = c; g.lineWidth = wA + r() * wB; g.lineCap = 'round';
    for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) {
      if (x + dx < -len || x + dx > W + len || y + dy < -len || y + dy > H + len) continue;
      g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + sl, y + dy + len); g.stroke();
    }
  }
}
function seed(g, x, y, rx, ry, rot) {
  ell(g, '#1c1014', x, y, rx, ry, rot);
  ell(g, 'rgba(255,255,255,0.5)', x - rx * 0.25, y - ry * 0.3, rx * 0.28, ry * 0.3, rot);
}
// flesh face with a peel border at both u edges; `st` = stops from the edge (0) to the centre (1)
const faceBase = (g, W, H, st) => R(g, lin(g, 0, 0, W, 0, mirror(st)), 0, 0, W, H);

// Each entry: [width, height, draw(g, rand, B, ...args)]. Canvas top row is v = 1.
const DRAW = {
  pineSkin: [512, 512, (g, r, B) => {
    R(g, B ? '#202020' : '#7a3c0a', 0, 0, 512, 512);
    const d = 240;
    for (const [cx, cy] of [[256, 256], [0, 0], [512, 0], [0, 512], [512, 512]]) {
      const fill = B ? rad(g, cx, cy, 10, d, [[0, '#ffffff'], [0.55, '#b8b8b8'], [0.8, '#606060'], [1, '#202020']])
        : rad(g, cx, cy - 40, 10, d * 1.05, [[0, '#ffcf3a'], [0.35, '#f5ac22'], [0.7, '#e08a16'], [1, '#b05a0c']]);
      poly(g, fill, [[cx, cy - d], [cx + d, cy], [cx, cy + d], [cx - d, cy]]);
      if (!B) poly(g, 'rgba(160,80,10,0.28)', [[cx - d, cy], [cx, cy + d], [cx + d, cy], [cx, cy + d * 0.55]]);
      ell(g, B ? '#ffffff' : '#7a4612', cx, cy - 6, 30, 24);
      ell(g, B ? '#ffffff' : '#b9772e', cx - 5, cy - 13, 15, 10);
      if (!B) ell(g, 'rgba(255,246,190,0.8)', cx - 9, cy - 17, 6, 4);
    }
  }],
  pineTop: [512, 512, (g, r) => {
    faceBase(g, 512, 512, [[0, '#c9741a'], [0.05, '#eda02a'], [0.1, '#ffc832'], [0.22, '#ffd84a'], [0.8, '#ffe062'], [1, '#fff0a0']]);
    for (let i = 0; i < 150; i++) { const y = r() * 512, s = r() < 0.5 ? 1 : -1, a = 256 + s * (20 + r() * 40); line(g, 'rgba(236,170,40,0.3)', 2 + r() * 2, a, y, a + s * (90 + r() * 90), y + (r() - 0.5) * 16); }
    dots(g, r, 60, 512, 512, ['rgba(255,250,210,0.6)', 'rgba(240,180,50,0.4)'], 2, 5);
  }],
  leaf: [128, 256, (g, r) => {
    R(g, lin(g, 0, 0, 0, 256, [[0, '#c4f06a'], [0.3, '#62c544'], [0.7, '#2a943a'], [1, '#17692c']]), 0, 0, 128, 256);
    for (let i = 0; i < 9; i++) { const y = 20 + i * 27; line(g, 'rgba(20,90,40,0.25)', 3, 64, y + 18, 6, y - 14); line(g, 'rgba(20,90,40,0.25)', 3, 64, y + 18, 122, y - 14); }
    R(g, lin(g, 52, 0, 76, 0, [[0, 'rgba(210,250,130,0)'], [0.5, 'rgba(214,250,140,0.85)'], [1, 'rgba(210,250,130,0)']]), 52, 0, 24, 256);
  }],
  cocoSkin: [512, 512, (g, r, B) => {
    R(g, B ? '#606060' : '#6a4024', 0, 0, 512, 512);
    fibres(g, r, B, 512, 512, 2600, ['#8a5a33', '#553218', '#9c6b3f', '#4a2b14', '#b08052', '#3d2210', '#7a4c2a'], 30, 90, 1.5, 3);
  }],
  cocoTop: [512, 512, (g, r) => {
    faceBase(g, 512, 512, [[0, '#3d2210'], [0.07, '#6e4526'], [0.12, '#9c6b3f'], [0.15, '#fffdf7'], [1, '#fffaf0']]);
    dots(g, r, 70, 512, 512, ['rgba(232,222,200,0.5)'], 2, 6);
  }],
  bananaSkin: [512, 512, (g, r) => {
    R(g, lin(g, 0, 0, 0, 512, [[0, '#5c4a1c'], [0.02, '#a99a2c'], [0.07, '#ffc81e'], [0.5, '#ffd022'], [0.94, '#ffc81e'], [0.98, '#b9c832'], [1, '#86a02a']]), 0, 0, 512, 512);
    for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const x = u * 512;
      R(g, lin(g, x - 26, 0, x + 26, 0, [[0, 'rgba(214,160,20,0)'], [0.45, 'rgba(196,130,10,0.6)'], [0.55, 'rgba(255,232,110,0.6)'], [1, 'rgba(255,244,150,0)']]), x - 26, 0, 52, 512);
    }
    for (let i = 0; i < 36; i++) ell(g, 'rgba(122,83,32,0.55)', r() * 512, 60 + r() * 400, 1.5 + r() * 3, 2 + r() * 6);
  }],
  bananaTop: [512, 512, (g, r) => {
    faceBase(g, 512, 512, [[0, '#e8b81e'], [0.06, '#ffd92e'], [0.12, '#ffe890'], [0.2, '#ffefb4'], [1, '#ffeaa8']]);
    for (let y = 14; y < 512; y += 30) { ell(g, 'rgba(206,176,110,0.7)', 248, y, 4, 7); ell(g, 'rgba(206,176,110,0.7)', 266, y + 14, 4, 7); }
    dots(g, r, 40, 512, 512, ['rgba(240,222,160,0.6)'], 2, 5);
  }],
  // u runs around the wedge section (0 and 1 at the keel): rind under the belly, flesh up the flanks
  melonSkin: [1024, 512, (g, r) => {
    const W = 1024, H = 512, bw = 0.235 * W;
    R(g, '#e01c30', 0, 0, W, H);
    for (let i = 0; i < 260; i++) ell(g, pick(r, ['rgba(255,96,110,0.5)', 'rgba(214,30,48,0.5)']), r() * W, r() * H, 2 + r() * 4, 3 + r() * 9);
    const st = [[0, '#2f9e3a'], [0.6, '#3bb146'], [0.82, '#86d06c'], [0.87, '#e6f5c0'], [0.92, '#ffc2b4'], [0.96, '#f8606c'], [1, '#e01c30']];
    R(g, lin(g, 0, 0, bw, 0, st), 0, 0, bw, H);
    R(g, lin(g, W, 0, W - bw, 0, st), W - bw, 0, bw, H);
    for (const cx of [0, 38, 76, 114, 152, 188, W - 188, W - 152, W - 114, W - 76, W - 38, W]) {
      const ph = r() * 6, L = [], Rr = [];
      for (let y = -8; y <= H + 8; y += 8) {
        const c = cx + Math.sin(y * 0.045 + ph) * 5 + Math.sin(y * 0.12 + ph * 2) * 3, hw = 8 + Math.sin(y * 0.2 + ph) * 3 + r() * 3;
        L.push([c - hw, y]); Rr.push([c + hw, y]);
      }
      poly(g, '#14632a', L.concat(Rr.reverse()));
    }
    for (const side of [0, 1]) for (let i = 0; i < 30; i++) {
      const u = 0.237 + r() * 0.012, x = (side ? 1 - u : u) * W;
      seed(g, x, 12 + i * 16.6 + r() * 8, 2.5, 8, (r() - 0.5) * 0.3);
    }
  }],
  melonRind: [256, 256, (g, r) => {
    R(g, '#3bb146', 0, 0, 256, 256);
    for (const cx of [32, 96, 160, 224]) {
      const ph = r() * 6, L = [], Rr = [];
      for (let y = -8; y <= 264; y += 8) { const c = cx + Math.sin(y * 0.07 + ph) * 6, hw = 10 + Math.sin(y * 0.3 + ph) * 4; L.push([c - hw, y]); Rr.push([c + hw, y]); }
      poly(g, '#14632a', L.concat(Rr.reverse()));
    }
  }],
  melonTop: [512, 512, (g, r) => {
    R(g, lin(g, 0, 0, 0, 512, mirror([[0, '#14632a'], [0.035, '#3bb146'], [0.055, '#e6f5c0'], [0.09, '#f8707a'], [0.14, '#e01c30'], [1, '#d81428']])), 0, 0, 512, 512);
    for (let i = 0; i < 200; i++) ell(g, pick(r, ['rgba(255,96,110,0.5)', 'rgba(214,30,48,0.5)']), r() * 512, 40 + r() * 432, 3 + r() * 7, 2 + r() * 3);
    for (let i = 0; i < 46; i++) {
      const u = r() < 0.6 ? (r() < 0.5 ? 0.04 + r() * 0.16 : 0.8 + r() * 0.16) : 0.1 + r() * 0.8;
      seed(g, u * 512, 44 + r() * 424, 9, 5, (r() - 0.5) * 0.8);
    }
  }],
  melonRed: [256, 256, (g, r) => {
    R(g, '#e82a3a', 0, 0, 256, 256);
    for (let i = 0; i < 60; i++) ell(g, pick(r, ['rgba(255,96,110,0.5)', 'rgba(200,26,44,0.5)']), r() * 256, r() * 256, 3 + r() * 7, 2 + r() * 4);
    for (let i = 0; i < 7; i++) seed(g, 20 + r() * 216, 20 + r() * 216, 7, 12, r() * 3);
  }],
  mangoSkin: [512, 512, (g, r) => {
    R(g, lin(g, 0, 0, 512, 0, mirror([[0, '#f2b21a'], [0.16, '#ff9a14'], [0.4, '#ff6a12'], [0.7, '#f23a1c'], [1, '#d81e22']])), 0, 0, 512, 512);
    R(g, lin(g, 0, 0, 0, 512, [[0, 'rgba(255,206,50,0.6)'], [0.35, 'rgba(255,206,50,0)'], [0.55, 'rgba(222,30,34,0)'], [1, 'rgba(222,30,34,0.65)']]), 0, 0, 512, 512);
    dots(g, r, 240, 512, 512, ['rgba(255,240,170,0.5)', 'rgba(255,220,120,0.4)'], 1.2, 3);
  }],
  mangoTop: [512, 512, (g, r, B) => {
    if (B) R(g, '#000000', 0, 0, 512, 512);
    else faceBase(g, 512, 512, [[0, '#ea3a2a'], [0.04, '#ff8a1e'], [0.08, '#ffb21a'], [1, '#e8900a']]);
    const nx = 8, ny = 10, cw = 512 / nx, ch = 512 / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = i * cw + 5, y = j * ch + 5, w = cw - 10, h = ch - 10;
      rrect(g, B ? rad(g, x + w / 2, y + h / 2, 2, w * 0.75, [[0, '#ffffff'], [0.6, '#d0d0d0'], [1, '#404040']])
        : rad(g, x + w * 0.42, y + h * 0.38, 2, w * 0.8, [[0, '#ffe07a'], [0.5, '#ffc433'], [1, '#f5a01c']]), x, y, w, h, 11);
    }
  }],
  papayaSkin: [512, 512, (g, r) => {
    R(g, lin(g, 0, 0, 512, 0, mirror([[0, '#78a82a'], [0.14, '#c4c02e'], [0.32, '#f4b428'], [0.65, '#ff9230'], [1, '#ff8434']])), 0, 0, 512, 512);
    for (let i = 0; i < 70; i++) ell(g, pick(r, ['rgba(140,191,50,0.35)', 'rgba(255,208,74,0.35)', 'rgba(255,150,50,0.3)']), r() * 512, r() * 512, 6 + r() * 16, 10 + r() * 30);
    dots(g, r, 120, 512, 512, ['rgba(255,244,190,0.4)'], 1, 2.5);
  }],
  papayaTop: [512, 512, (g, r) => {
    faceBase(g, 512, 512, [[0, '#e9a22a'], [0.05, '#ffd27a'], [0.12, '#ff9a5a'], [0.3, '#ff7a3c'], [1, '#f4632c']]);
    ell(g, rad(g, 256, 256, 10, 250, [[0, '#8c2c0c'], [0.7, '#a83a14'], [0.92, '#c84a1c'], [1, '#e8602a']]), 256, 256, 196, 236);
    dots(g, r, 90, 512, 512, ['rgba(255,170,110,0.35)'], 2, 5);
  }],
  dragonSkin: [512, 512, (g, r, B) => {
    R(g, B ? '#404040' : '#d81a6e', 0, 0, 512, 512);
    for (let row = -1; row <= 4; row++) for (let k = -1; k <= 2; k++) {
      const cx = k * 256 + ((((row % 2) + 2) % 2) ? 128 : 0) + 64, cy = row * 128 + 30;
      ell(g, B ? lin(g, 0, cy - 100, 0, cy + 104, [[0, '#383838'], [0.75, '#c0c0c0'], [0.96, '#ffffff'], [1, '#808080']])
        : lin(g, 0, cy - 100, 0, cy + 104, [[0, '#f0307e'], [0.55, '#ee2a7c'], [0.86, '#ff5a9e'], [0.95, '#ff8cbc'], [1, '#a8104f']]), cx, cy, 150, 104);
      if (!B) { ell(g, 'rgba(183,214,58,0.9)', cx, cy + 92, 26, 10); g.strokeStyle = 'rgba(150,12,74,0.7)'; g.lineWidth = 4; g.beginPath(); g.ellipse(cx, cy, 150, 104, 0, 0.1, Math.PI - 0.1); g.stroke(); }
    }
  }],
  dragonTop: [512, 512, (g, r) => {
    faceBase(g, 512, 512, [[0, '#b5125c'], [0.06, '#e8247a'], [0.1, '#ff9cc6'], [0.14, '#fbf7f2'], [1, '#fffdf8']]);
    for (let i = 0; i < 520; i++) ell(g, '#1b1512', 44 + r() * 424, r() * 512, 1.6 + r() * 1.8, 2.4 + r() * 2.4, r() * 3);
  }],
  dragonScale: [128, 256, (g) => {
    R(g, lin(g, 0, 0, 0, 256, [[0, '#7cc02a'], [0.22, '#c4e04a'], [0.45, '#ff6aa8'], [0.75, '#ee2a7c'], [1, '#c8146a']]), 0, 0, 128, 256);
    R(g, lin(g, 50, 0, 78, 0, [[0, 'rgba(255,170,210,0)'], [0.5, 'rgba(255,180,214,0.7)'], [1, 'rgba(255,170,210,0)']]), 50, 0, 28, 256);
  }],
  kiwiSkin: [512, 512, (g, r, B) => {
    R(g, B ? '#606060' : '#86653a', 0, 0, 512, 512);
    fibres(g, r, B, 512, 512, 5200, ['#a58352', '#6f5330', '#b89a6a', '#7c5d34', '#c4a878', '#94713f'], 6, 16, 1.2, 1.8);
  }],
  kiwiFace: [512, 512, (g, r) => {
    R(g, '#86653a', 0, 0, 512, 512);
    disc(g, '#5f8f1e', 256, 256, 250);
    disc(g, rad(g, 256, 256, 0, 240, [[0, '#fbf8e0'], [0.2, '#f3f2c8'], [0.27, '#cdee70'], [0.5, '#9fdc3c'], [0.85, '#80c82a'], [1, '#62a81e']]), 256, 256, 240);
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * TAU + r() * 0.05, r1 = 200 + r() * 28;
      line(g, 'rgba(214,246,130,0.5)', 3 + r() * 3, 256 + Math.cos(a) * 74, 256 + Math.sin(a) * 74, 256 + Math.cos(a) * r1, 256 + Math.sin(a) * r1);
    }
    disc(g, rad(g, 256, 256, 0, 62, [[0, '#fbf8e0'], [0.7, '#f3f2c8'], [1, 'rgba(240,242,190,0)']]), 256, 256, 62);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU + r() * 0.08, d = 84 + (i % 2) * 24 + r() * 10;
      ell(g, '#16110c', 256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 11, 5.5, a);
    }
  }],
  kiwiTop: [512, 512, (g, r) => {
    faceBase(g, 512, 512, [[0, '#6f5330'], [0.06, '#86653a'], [0.1, '#62a81e'], [0.2, '#8fd130'], [0.7, '#a8de48'], [0.88, '#eef0c8'], [1, '#fbf8e0']]);
    for (let i = 0; i < 110; i++) { const y = r() * 512, s = r() < 0.5 ? 1 : -1; line(g, 'rgba(214,246,130,0.45)', 2 + r() * 3, 256 + s * 50, y, 256 + s * (150 + r() * 70), y + (r() - 0.5) * 10); }
    for (let y = 8; y < 512; y += 22) for (const s of [1, -1]) ell(g, '#16110c', 256 + s * (52 + r() * 26), y + r() * 10, 9, 4.5, 0);
  }],
  bamboo: [128, 256, (g, r) => {
    R(g, '#d9c46a', 0, 0, 128, 256);
    for (let i = 0; i < 40; i++) line(g, pick(r, ['rgba(240,226,160,0.5)', 'rgba(170,150,70,0.4)']), 2, r() * 128, 0, r() * 128, 256);
    for (const y of [60, 190]) { R(g, lin(g, 0, y - 8, 0, y + 10, [[0, 'rgba(110,94,34,0)'], [0.45, '#7a6a26'], [0.6, '#f6eab0'], [1, 'rgba(246,234,176,0)']]), 0, y - 8, 128, 18); }
  }],
  // v: 0.05-0.3 sidewall, 0.3-0.38 shoulder, 0.38-0.62 tread, mirrored above. Repeats 8x around.
  tyre: [512, 512, (g, r, B) => {
    R(g, B ? '#707070' : '#202026', 0, 0, 512, 512);
    const t0 = 0.37 * 512, t1 = 0.63 * 512;
    R(g, B ? '#101010' : '#111116', 0, t0, 512, t1 - t0);
    const P = 512 / 3;
    for (let k = -1; k <= 3; k++) {
      const x = k * P;
      for (const s of [1, -1]) {
        const ya = 256 + s * 4, yb = 256 + s * (t1 - 256 - 4);
        poly(g, B ? '#ffffff' : '#2c2c34', [[x + 70, ya], [x + 70 + P - 34, ya], [x + P - 34, yb], [x, yb]]);
      }
    }
    for (let k = 0; k < 6; k++) for (const y of [0.3 * 512, 0.63 * 512]) rrect(g, B ? '#f0f0f0' : '#2a2a31', k * (512 / 6) + 10, y + 3, 512 / 6 - 26, 0.07 * 512 - 6, 6);
    if (!B) for (const v of [0.2, 0.8]) R(g, '#f2ead0', 0, v * 512 - 7, 512, 14);
    else for (const v of [0.2, 0.8]) R(g, '#a0a0a0', 0, v * 512 - 7, 512, 14);
  }],
  plate: [512, 256, (g, r, B, num, col) => {
    R(g, col, 0, 0, 512, 256);
    rrect(g, '#fffdf2', 18, 18, 476, 220, 34);
    g.strokeStyle = col; g.lineWidth = 6; g.strokeRect(40, 40, 432, 176);
    g.fillStyle = '#20202a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 150px sans-serif'; g.fillText(num, 256, 140);
    g.font = 'bold 26px sans-serif'; g.fillStyle = col; g.fillText('FRUIT RUSH', 256, 62);
  }],
  // wraps twice around the idol: one face per half turn, centred on x = 256
  tiki: [512, 512, (g) => {
    R(g, lin(g, 0, 0, 0, 512, [[0, '#b0692e'], [1, '#8a4f22']]), 0, 0, 512, 512);
    for (let y = 10; y < 512; y += 26) line(g, 'rgba(90,48,18,0.35)', 3, 0, y, 512, y + 6);
    R(g, '#e8362a', 0, 40, 512, 34); R(g, '#ffc928', 0, 74, 512, 14);
    for (let x = 0; x < 512; x += 64) poly(g, '#ffc928', [[x, 74], [x + 32, 44], [x + 64, 74]]);
    R(g, '#2f9e3a', 0, 440, 512, 30);
    for (const s of [1, -1]) {
      const ex = 256 + s * 84;
      poly(g, '#3a1c0a', [[ex - 66 * s, 150], [ex + 70 * s, 120], [ex + 70 * s, 150], [ex - 66 * s, 182]]);
      ell(g, '#3a1c0a', ex, 222, 60, 50); ell(g, '#fffdf2', ex, 222, 50, 40); disc(g, '#16110c', ex - s * 8, 226, 20); disc(g, '#ffffff', ex - s * 14, 218, 6);
    }
    rrect(g, '#3a1c0a', 116, 318, 280, 96, 30);
    for (let i = 0; i < 5; i++) { rrect(g, '#fffdf2', 132 + i * 51, 328, 42, 34, 8); rrect(g, '#fffdf2', 132 + i * 51, 370, 42, 34, 8); }
  }],
  board: [256, 512, (g, r, B, a, b) => {
    R(g, '#fff3d6', 0, 0, 256, 512);
    R(g, a, 0, 0, 256, 96); R(g, b, 0, 96, 256, 26);
    R(g, b, 0, 236, 256, 18); R(g, a, 0, 268, 256, 44); R(g, b, 0, 326, 256, 18);
    R(g, a, 0, 440, 256, 72);
    for (const x of [64, 192]) R(g, 'rgba(120,80,40,0.55)', x - 3, 0, 6, 512);
  }],
  umbrella: [512, 128, (g) => {
    for (let i = 0; i < 8; i++) {
      R(g, i % 2 ? '#fffdf2' : '#ff3d8a', i * 64, 0, 64, 128);
      R(g, lin(g, i * 64, 0, i * 64 + 64, 0, [[0, 'rgba(0,0,0,0.16)'], [0.2, 'rgba(0,0,0,0)'], [0.8, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.16)']]), i * 64, 0, 64, 128);
      disc(g, '#ffc928', i * 64 + 32, 128, 30);
    }
  }],
};

function paint(name, B) {
  const [base, ...args] = name.split('|');
  const [w, h, draw] = DRAW[base];
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: !!B });
  draw(g, rng(hashStr(name)), !!B, ...args);
  return { c, g, w, h };
}
function finishTex(t, srgb) {
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = 4;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function tex(name) {
  return cached('tex:' + name, () => finishTex(new THREE.CanvasTexture(paint(name, false).c), true));
}
function normalTex(name, strength) { // tangent-space normal map from the painter's height field (wraps)
  return cached('ntex:' + name + ':' + strength, () => {
    const { c, g, w, h } = paint(name, true);
    const src = g.getImageData(0, 0, w, h).data, out = g.createImageData(w, h), d = out.data;
    const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength, inv = 1 / Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      d[i] = (0.5 - 0.5 * dx * inv) * 255; d[i + 1] = (0.5 + 0.5 * dy * inv) * 255; d[i + 2] = (0.5 + 0.5 * inv) * 255; d[i + 3] = 255;
    }
    g.putImageData(out, 0, 0);
    return finishTex(new THREE.CanvasTexture(c), false);
  });
}

// ---------------------------------------------------------------------------
// materials (all cached and shared between karts)
// ---------------------------------------------------------------------------
const mat = (key, make) => cached('mat:' + key, make);
const std = (color, rough = 0.5, extra) => mat(`std:${color}:${rough}:${JSON.stringify(extra || 0)}`, () => new THREE.MeshStandardMaterial({ color, roughness: rough, ...(extra || {}) }));
const gloss = (color, extra) => mat(`gloss:${color}:${JSON.stringify(extra || 0)}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.12, ...(extra || {}) }));
const chrome = () => mat('chrome', () => new THREE.MeshStandardMaterial({ color: '#f1f3f8', metalness: 1, roughness: 0.18 }));
const steel = () => mat('steel', () => new THREE.MeshStandardMaterial({ color: '#5b5e6a', metalness: 0.85, roughness: 0.42 }));
const rubber = () => mat('rubber', () => new THREE.MeshStandardMaterial({ map: tex('tyre'), normalMap: normalTex('tyre', 3), roughness: 0.9 }));
const DBL = { side: THREE.DoubleSide };
// textured fruit paint: o = { n: normal strength, ns: normal scale, rough, cc: clearcoat, sheen: colour, ...material props }
function fruit(name, o = {}) {
  return mat('fruit:' + name + JSON.stringify(o), () => {
    const { n, ns, rough, cc, sheen, ...rest } = o;
    const p = { map: tex(name), roughness: rough === undefined ? 0.45 : rough, clearcoat: cc || 0, clearcoatRoughness: 0.2, specularIntensity: 0.6, envMapIntensity: 0.8, ...rest };
    if (n) { p.normalMap = normalTex(name, n); p.normalScale = new THREE.Vector2(ns || 1, ns || 1); }
    if (sheen) { p.sheen = 1; p.sheenColor = new THREE.Color(sheen); p.sheenRoughness = 0.55; }
    return new THREE.MeshPhysicalMaterial(p);
  });
}
const SKIN = {
  pineapple: () => fruit('pineSkin', { n: 3, rough: 0.55, cc: 0.25 }),
  coconut: () => fruit('cocoSkin', { n: 2.5, rough: 0.95, sheen: '#c79a68' }),
  banana: () => fruit('bananaSkin', { rough: 0.45, cc: 0.35 }),
  watermelon: () => fruit('melonSkin', { rough: 0.35, cc: 1 }),
  mango: () => fruit('mangoSkin', { rough: 0.35, cc: 1 }),
  papaya: () => fruit('papayaSkin', { rough: 0.4, cc: 0.7 }),
  dragonfruit: () => fruit('dragonSkin', { n: 2, rough: 0.42, cc: 0.7 }),
  kiwi: () => fruit('kiwiSkin', { n: 2, rough: 1, sheen: '#d9bd8c' }),
};
const FLESH = { rough: 0.6, cc: 0.12 };

// ---------------------------------------------------------------------------
// geometry helpers
// ---------------------------------------------------------------------------
// Smooth normals that stay sharp across edges steeper than `deg` (non-indexed geometry).
function crease(geo, deg = 40) {
  const p = geo.attributes.position, n = p.count, cosT = Math.cos((deg * Math.PI) / 180);
  const F = new Float32Array(n), U = new Float32Array(n), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let f = 0; f < n; f += 3) {
    a.fromBufferAttribute(p, f); b.fromBufferAttribute(p, f + 1); c.fromBufferAttribute(p, f + 2);
    b.sub(a); c.sub(a); b.cross(c);
    const len = b.length() || 1;
    F[f] = b.x; F[f + 1] = b.y; F[f + 2] = b.z;
    U[f] = b.x / len; U[f + 1] = b.y / len; U[f + 2] = b.z / len;
  }
  const map = new Map();
  for (let i = 0; i < n; i++) {
    const k = Math.round(p.getX(i) * 2000) + ',' + Math.round(p.getY(i) * 2000) + ',' + Math.round(p.getZ(i) * 2000);
    let l = map.get(k);
    if (!l) map.set(k, (l = []));
    l.push(i);
  }
  const N = new Float32Array(n * 3);
  for (const l of map.values()) for (const i of l) {
    const fi = i - (i % 3);
    let x = 0, y = 0, z = 0;
    for (const j of l) {
      const fj = j - (j % 3);
      if (U[fi] * U[fj] + U[fi + 1] * U[fj + 1] + U[fi + 2] * U[fj + 2] >= cosT) { x += F[fj]; y += F[fj + 1]; z += F[fj + 2]; }
    }
    const len = Math.hypot(x, y, z);
    if (len > 1e-12) { N[i * 3] = x / len; N[i * 3 + 1] = y / len; N[i * 3 + 2] = z / len; } else N[i * 3 + 1] = 1;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  return geo;
}

class GB { // non-indexed triangle soup with one group per material slot
  constructor() { this.m = []; }
  _b(i) { return this.m[i] || (this.m[i] = { p: [], u: [] }); }
  tri(i, a, b, c, ua, ub, uc) {
    const k = this._b(i);
    k.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    k.u.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  }
  quad(i, a, b, c, d, ua, ub, uc, ud) { this.tri(i, a, b, c, ua, ub, uc); this.tri(i, a, c, d, ua, uc, ud); }
  quadTo(i, out, a, b, c, d, ua, ub, uc, ud) { // wind the quad so it faces `out`
    const nrm = (p, q, s) => {
      const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = s[0] - p[0], vy = s[1] - p[1], vz = s[2] - p[2];
      return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    };
    let n = nrm(a, b, c);
    if (Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) < 1e-9) n = nrm(a, c, d);
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) this.quad(i, a, d, c, b, ua, ud, uc, ub);
    else this.quad(i, a, b, c, d, ua, ub, uc, ud);
  }
  build(deg = 40) {
    const P = [], U = [], g = new THREE.BufferGeometry();
    this.m.forEach((k, i) => {
      if (!k) return;
      g.addGroup(P.length / 3, k.p.length / 3, i);
      for (const v of k.p) P.push(v);
      for (const v of k.u) U.push(v);
    });
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    return crease(g, deg);
  }
}

const _I = new THREE.Matrix4(), _v = new THREE.Vector3(), _nm = new THREE.Matrix3();
function mat4(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}
// Collects transformed parts and bakes them into one mesh with a material group per material.
class Batch {
  constructor() { this.parts = []; this.mats = []; }
  _slot(m) { let i = this.mats.indexOf(m); if (i < 0) i = this.mats.push(m) - 1; return i; }
  add(g, m, mx) {
    mx = mx || _I;
    if (Array.isArray(m)) for (const gr of g.groups) this.parts.push({ g, mx, i: this._slot(m[gr.materialIndex]), s: gr.start, c: gr.count });
    else this.parts.push({ g, mx, i: this._slot(m), s: 0, c: g.index ? g.index.count : g.attributes.position.count });
    return this;
  }
  put(g, m, x, y, z, rx, ry, rz, sx, sy, sz) { return this.add(g, m, mat4(x, y, z, rx, ry, rz, sx, sy, sz)); }
  geometry() {
    const P = [], N = [], U = [], out = new THREE.BufferGeometry();
    for (let k = 0; k < this.mats.length; k++) {
      const start = P.length / 3;
      for (const { g, mx, i, s, c } of this.parts) {
        if (i !== k) continue;
        const p = g.attributes.position, nn = g.attributes.normal, u = g.attributes.uv, ix = g.index, flip = mx.determinant() < 0;
        _nm.getNormalMatrix(mx);
        for (let t = s; t < s + c; t += 3) for (let q = 0; q < 3; q++) {
          const e = t + (flip ? 2 - q : q), a = ix ? ix.getX(e) : e;
          _v.fromBufferAttribute(p, a).applyMatrix4(mx); P.push(_v.x, _v.y, _v.z);
          _v.fromBufferAttribute(nn, a).applyMatrix3(_nm).normalize(); N.push(_v.x, _v.y, _v.z);
          if (u) U.push(u.getX(a), u.getY(a)); else U.push(0, 0);
        }
      }
      out.addGroup(start, P.length / 3 - start, k);
    }
    out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    return out;
  }
  mesh(center) {
    const g = this.geometry();
    if (center) g.center();
    return shade(new THREE.Mesh(g, this.mats.length === 1 ? this.mats[0] : this.mats.slice()));
  }
}
function shade(m, receive) { m.castShadow = true; m.receiveShadow = !!receive; return m; }

// Matrix placing a +Y-pointing part at `pos`, aimed along `dir`, local Z leaning toward `zHint`.
function aim(pos, dir, zHint, sx = 1, sy = 1, sz = 1) {
  const y = new THREE.Vector3(...dir).normalize();
  const z = new THREE.Vector3(...zHint);
  z.addScaledVector(y, -z.dot(y));
  if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(y, -y.x);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return new THREE.Matrix4().makeBasis(x, y, z).scale(new THREE.Vector3(sx, sy, sz)).setPosition(pos[0], pos[1], pos[2]);
}
const cylG = (r, len, seg = 10, r2 = r) => cached(`cyl:${r}:${len}:${seg}:${r2}`, () => new THREE.CylinderGeometry(r2, r, len, seg, 1));
const ballG = (ws = 12, hs = 8) => cached(`ball:${ws}:${hs}`, () => new THREE.SphereGeometry(1, ws, hs));
const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
// Rounded box ("pillow"): a superellipsoid with analytic normals. k: 1 = ellipsoid, towards 0 = box.
function pillowG(w, h, d, k = 0.4, ws = 14, hs = 8) {
  return cached(`pillow:${w}:${h}:${d}:${k}:${ws}:${hs}`, () => {
    const g = new THREE.SphereGeometry(1, ws, hs), p = g.attributes.position, n = g.attributes.normal;
    const f = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      p.setXYZ(i, (f(x, k) * w) / 2, (f(y, k) * h) / 2, (f(z, k) * d) / 2);
      _v.set(f(x, 2 - k) / w, f(y, 2 - k) / h, f(z, 2 - k) / d).normalize();
      n.setXYZ(i, _v.x, _v.y, _v.z);
    }
    return g;
  });
}
// Unit-long leaf blade growing along +Y from the origin, curling toward +Z, folded along its midrib.
function leafG(bend = 0.8, wid = 0.13, fold = 0.35) {
  return cached(`leaf:${bend}:${wid}:${fold}`, () => {
    const segs = 7, P = [], U = [], I = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, a = bend * t, y = Math.sin(a) / bend, z = (1 - Math.cos(a)) / bend;
      const hw = wid * Math.pow(1 - t * t, 0.75) * (0.5 + 0.5 * Math.min(1, t * 3.5)), k = fold * hw;
      P.push(-hw, y + Math.sin(a) * k, z - Math.cos(a) * k, 0, y, z, hw, y + Math.sin(a) * k, z - Math.cos(a) * k);
      U.push(0, t, 0.5, t, 1, t);
      if (i < segs) for (const j of [0, 1]) { const q = i * 3 + j; I.push(q, q + 1, q + 4, q, q + 4, q + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    return g;
  });
}
const leafMat = () => fruit('leaf', { rough: 0.5, cc: 0.3, ...DBL });

/**
 * Lofted fruit hull lying along Z with (super)elliptical cross-sections. The top can be sliced
 * off flat at rim(z) inside `cut` (with a rolled, rounded lip), and hollowed into a cockpit tub
 * inside `tub`. Returns { skin, inner, cap }: skin is smooth, inner has groups 0 = cut face, 1 = tub.
 */
function buildHull(o) {
  const { z0, z1, profile, rim } = o;
  const S = o.side || 14, BV = 3, T = 12, ex = o.ex || 2;
  const c0 = S + BV, c1 = c0 + T, cols = c1 + c0 + 1;
  const cut = o.cut || null, tub = o.tub || null, repU = o.repU || 1, repV = o.repV || 1;
  const sp = (v) => Math.sign(v) * Math.pow(Math.abs(v), 2 / ex);
  const pairs = [];
  const addB = (a, b) => { if (a > z0 + 0.03 && b < z1 - 0.03) pairs.push([a, b]); };
  let tz0 = 0, tz1 = 0;
  if (cut) { addB(cut[0] - 0.07, cut[0]); addB(cut[1], cut[1] + 0.07); }
  if (tub) {
    tz0 = tub.z0; tz1 = tub.z1;
    if (cut && Math.abs(tz0 - cut[0]) < 0.02) tz0 = cut[0] + 0.03;
    if (cut && Math.abs(tz1 - cut[1]) < 0.02) tz1 = cut[1] - 0.03;
    addB(tz0 - 0.03, tz0); addB(tz1, tz1 + 0.03);
  }
  const inCut = (z) => !!cut && z >= cut[0] - 1e-4 && z <= cut[1] + 1e-4;
  const inTub = (z) => !!tub && inCut(z) && z >= tz0 - 1e-4 && z <= tz1 + 1e-4;
  let zs = [];
  const n = o.rings || 40;
  for (let i = 0; i <= n; i++) {
    const z = z0 + (z1 - z0) * (0.5 - 0.5 * Math.cos((Math.PI * i) / n));
    if (!pairs.some(([a, b]) => z > a - 0.025 && z < b + 0.025)) zs.push(z);
  }
  for (const [a, b] of pairs) zs.push(a, b);
  zs.sort((a, b) => a - b);
  const rings = [];
  zs.forEach((z, i) => { if (i === 0 || z - zs[i - 1] > 1e-4) rings.push({ z, pz: z, s: 1 }); });
  rings.unshift({ z: z0 - 0.004, pz: z0, s: 0 }); // close the ends to a point
  if (o.capFront) rings.push({ z: z1 + 0.03, pz: z1, s: 0.9 });
  else rings.push({ z: z1 + 0.004, pz: z1, s: 0 });

  const pos = [], uv = [], iuv = [], info = [];
  for (const rg of rings) {
    const z = rg.z, p0 = profile(rg.pz), p = { cy: p0.cy, w: p0.w * rg.s, h: p0.h * rg.s };
    const c = inCut(z), cc = Math.max(-0.95, Math.min(1, (rim(z) - p.cy) / p.h));
    const te = cc >= 1 ? Math.PI : Math.acos(-Math.sign(cc) * Math.pow(Math.abs(cc), ex / 2));
    const X = (a) => p.w * sp(Math.sin(a)), Y = (a) => p.cy - p.h * sp(Math.cos(a));
    const xe = X(te), ye = Y(te), live = c && xe > 0.08;
    const b = live ? Math.min(0.035, xe * 0.2) : 0, xi = xe - b;
    const da = live ? Math.min(0.3, te * 0.3, (1.3 * b) / Math.max(p.h, 0.08)) : 0;
    let table = null;
    if (live && inTub(z) && xi > 0.2) {
      const fl = Math.max(tub.floor, p.cy - p.h + 0.05), q = Math.max(0, Math.min(1, (p.cy - fl) / p.h));
      const xf = p.w * Math.pow(Math.max(0, 1 - Math.pow(q, ex)), 1 / ex);
      const hw = Math.min(tub.hw, xi - 0.05), hf = Math.max(0.06, Math.min(hw, xf - 0.03)), yw = ye - 0.025;
      const hs = [[xi, ye], [hw + 0.025, ye], [hw, yw], [(hw + hf) / 2, (yw + fl + 0.04) / 2], [hf, fl + 0.04], [hf - 0.04, fl]];
      table = hs.concat([[0, fl]], hs.slice().reverse().map(([x, y]) => [-x, y]));
    }
    const half = [];
    for (let j = 0; j <= c0; j++) {
      if (!live) { const a = (te * j) / c0; half.push([X(a), Y(a), a]); }
      else if (j <= S) { const a = ((te - da) * j) / S; half.push([X(a), Y(a), a]); }
      else { const t = (j - S) / BV, u = 1 - t, a0 = te - da; half.push([u * u * X(a0) + 2 * u * t * xe + t * t * xi, u * u * Y(a0) + (1 - u * u) * ye, te]); }
    }
    const v = (rg.pz - z0) / (z1 - z0);
    for (let j = 0; j < cols; j++) {
      let x, y, a;
      if (j <= c0) [x, y, a] = half[j];
      else if (j >= c1) { [x, y, a] = half[cols - 1 - j]; x = -x; a = TAU - a; }
      else {
        const k = j - c0;
        a = Math.PI;
        if (!c) { a = te + ((TAU - 2 * te) * k) / T; x = X(a); y = Y(a); }
        else if (table) [x, y] = table[k];
        else { x = xi * (1 - (2 * k) / T); y = ye; }
      }
      pos.push(x, y, z);
      uv.push((a / TAU) * repU, v * repV);
      iuv.push(0.5 + 0.5 * Math.max(-1, Math.min(1, x / Math.max(xe, 0.05))), v + Math.max(0, y - ye) / (z1 - z0));
    }
    info.push({ c, table: !!table });
  }
  const P = (k) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]];
  const IU = (k) => [iuv[k * 2], iuv[k * 2 + 1]];
  const idx = [], inner = new GB();
  for (let i = 0; i < rings.length - 1; i++) {
    const A = info[i], B = info[i + 1];
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j, b = a + 1, c = a + cols + 1, d = a + cols;
      if (j >= c0 && j < c1 && (A.c || B.c)) {
        const k = j - c0, isTub = A.c && B.c && (A.table || B.table) && k >= 1 && k <= T - 2;
        inner.quad(isTub ? 1 : 0, P(a), P(b), P(c), P(d), IU(a), IU(b), IU(c), IU(d));
      } else idx.push(a, b, c, a, c, d);
    }
  }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  skin.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  skin.setIndex(idx);
  skin.computeVertexNormals();
  const nr = skin.attributes.normal; // weld the normals along the keel seam
  for (let i = 0; i < rings.length; i++) {
    const a = i * cols, b = a + cols - 1;
    _v.set(nr.getX(a) + nr.getX(b), nr.getY(a) + nr.getY(b), nr.getZ(a) + nr.getZ(b)).normalize();
    nr.setXYZ(a, _v.x, _v.y, _v.z); nr.setXYZ(b, _v.x, _v.y, _v.z);
  }
  let cap = null;
  if (o.capFront) {
    const gb = new GB(), i = rings.length - 1, p = profile(z1), zc = rings[i].z, cen = [0, p.cy, zc];
    const cu = (q) => [0.5 + (0.5 * q[0]) / p.w, 0.5 + (0.5 * (q[1] - p.cy)) / p.h];
    for (let j = 0; j < cols - 1; j++) { const a = P(i * cols + j), b = P(i * cols + j + 1); gb.tri(0, cen, a, b, [0.5, 0.5], cu(a), cu(b)); }
    cap = gb.build();
  }
  return { skin, inner: inner.m.length ? inner.build(50) : null, cap };
}
// point + outward normal on an elliptical hull section; phi measured from the top, + toward +X
function surf(profile, z, phi) {
  const p = profile(z), s = Math.sin(phi), c = Math.cos(phi);
  const n = new THREE.Vector3(s / p.w, c / p.h, 0).normalize();
  return { pos: [p.w * s, p.cy + p.h * c, z], n: [n.x, n.y, n.z] };
}

// ---------------------------------------------------------------------------
// shared kart bits
// ---------------------------------------------------------------------------
function tyreG(r, w) {
  const hw = w / 2, Ri = r * 0.6, co = Math.min(0.07, hw * 0.62), ci = 0.02, pts = [], vs = [];
  const add = (x, y, v) => { pts.push([x, y]); vs.push(v); };
  add(Ri, 0, 0); add(Ri, -hw + ci, 0.03); add(Ri + ci, -hw, 0.05);
  add((Ri + r - co) / 2, -hw - 0.008, 0.18);
  for (let i = 0; i <= 3; i++) { const a = (i / 3) * Math.PI / 2; add(r - co + Math.sin(a) * co, -hw + co - Math.cos(a) * co, 0.3 + (0.08 * i) / 3); }
  add(r, 0, 0.5);
  for (let i = 0; i <= 3; i++) { const a = (i / 3) * Math.PI / 2; add(r - co + Math.cos(a) * co, hw - co + Math.sin(a) * co, 0.62 + (0.08 * i) / 3); }
  add((Ri + r - co) / 2, hw + 0.008, 0.82);
  add(Ri + ci, hw, 0.95); add(Ri, hw - ci, 0.97); add(Ri, 0, 1);
  const seg = 24, g = lathe(pts, seg), uv = g.attributes.uv;
  for (let i = 0; i <= seg; i++) for (let j = 0; j < pts.length; j++) uv.setXY(i * pts.length + j, (i / seg) * 8, vs[j]);
  return g;
}
// One wheel, axle along X. Material slots: 0 tyre, 1 painted rim, 2 chrome.
function wheelGeo(r, w) {
  return cached(`wheel:${r}:${w}`, () => {
    const b = new Batch(), A = 0, B = 1, C = 2, hw = w / 2, Ri = r * 0.6, Rd = Ri * 0.8, y1 = hw * 0.5, y2 = hw * 0.94;
    b.mats.push(A, B, C);
    b.add(tyreG(r, w), A);
    b.add(lathe([[0.001, -y1], [Rd, -y1], [Rd + 0.012, -y1 - 0.006], [Ri + 0.012, -y2], [Ri + 0.012, y2], [Rd + 0.012, y1 + 0.006], [Rd, y1], [0.001, y1]], 20), B);
    const lip = cached(`lip:${Ri}`, () => new THREE.TorusGeometry(Ri + 0.006, 0.017, 5, 20).rotateX(Math.PI / 2));
    for (const s of [1, -1]) {
      b.put(lip, C, 0, s * y2, 0);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        b.put(pillowG(0.075, 0.04, Rd * 1.04, 0.5, 6, 4), C, Math.sin(a) * Rd * 0.54, s * (y1 + 0.012), Math.cos(a) * Rd * 0.54, 0, a, 0);
      }
      b.put(ballG(8, 4), B, 0, s * (y1 + 0.02), 0, 0, 0, 0, 0.07, 0.035, 0.07);
    }
    return b.geometry().rotateZ(Math.PI / 2);
  });
}
function makeWheel(r, w, hub) {
  const m = shade(new THREE.Mesh(wheelGeo(r, w), [rubber(), gloss(hub), chrome()]));
  m.name = 'wheel';
  return m;
}
// Steering wheel in the XY plane with its column running along +Z. Slots: grip, chrome, accent.
function steerGeo(colLen) {
  return cached('steer:' + colLen.toFixed(2), () => {
    const b = new Batch();
    b.mats.push(0, 1, 2);
    b.add(cached('steerRing', () => new THREE.TorusGeometry(0.14, 0.027, 8, 24)), 0);
    b.put(pillowG(0.27, 0.042, 0.026, 0.5, 8, 6), 1, 0, 0, 0);
    b.put(pillowG(0.042, 0.14, 0.026, 0.5, 8, 6), 1, 0, -0.07, 0);
    b.put(ballG(12, 8), 2, 0, 0, -0.004, 0, 0, 0, 0.052, 0.052, 0.03);
    if (colLen > 0) b.put(cylG(0.02, 1, 8), 1, 0, 0, colLen / 2, Math.PI / 2, 0, 0, 1, colLen, 1);
    return b.geometry();
  });
}
function makeSteering(colLen, color) {
  return shade(new THREE.Mesh(steerGeo(colLen), [std('#26262e', 0.75), chrome(), gloss(color)]));
}
// Chrome exhaust running along -Z from the origin, with a flared tip and a sooty inside.
const exhG = (len) => cached('exh:' + len, () => lathe([[0.001, 0], [0.04, 0], [0.046, 0.02], [0.046, len * 0.7], [0.064, len - 0.02], [0.068, len], [0.058, len]], 12).rotateX(-Math.PI / 2));
const exhInG = (len) => cached('exhIn:' + len, () => lathe([[0.058, len], [0.05, len - 0.1], [0.001, len - 0.1]], 12).rotateX(-Math.PI / 2));
const soot = () => std('#16110c', 0.9);
function bumperG(len) { // bar across X bowing toward +Z, with the ends swept back
  return cached('bumper:' + len, () => {
    const h = len / 2, pts = [[-h, -0.12], [-h + 0.07, -0.035], [-h * 0.5, 0], [0, 0.012], [h * 0.5, 0], [h - 0.07, -0.035], [h, -0.12]];
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const b = new Batch();
    b.add(new THREE.TubeGeometry(curve, 22, 0.055, 10), 0);
    for (const s of [1, -1]) b.put(ballG(10, 6), 0, s * h, 0, -0.12, 0, 0, 0, 0.055);
    return b.geometry();
  });
}
// surfboard lying along Z, deck up, nose toward +Z
function boardParts(b, len, ca, cb, mx) {
  const geo = cached('board:' + len, () => {
    const g = new THREE.SphereGeometry(1, 20, 12).rotateX(Math.PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i), t = Math.max(0, z);
      p.setXYZ(i, p.getX(i) * (1 - 0.22 * t * t) * len * 0.14, (p.getY(i) + 0.5 * z * z * z * z) * 0.03, (z * len) / 2);
    }
    g.computeVertexNormals();
    return g;
  });
  b.add(geo, fruit(`board|${ca}|${cb}`, { rough: 0.3, cc: 1 }), mx);
  const fin = cached('fin', () => new THREE.ConeGeometry(0.06, 0.15, 10, 1).scale(0.22, 1, 1).rotateX(Math.PI + 0.35));
  for (const [x, z] of [[0, -0.4], [0.07, -0.33], [-0.07, -0.33]]) b.add(fin, gloss(ca), mx.clone().multiply(mat4(x * len, -0.085, z * len)));
}
// little carved idol standing on its base (y = 0), facing both +Z and -Z
function tikiParts(b, h, mx) {
  const body = cached('tikiBody', () => {
    const r = 0.27, g = lathe([[0.001, 0], [r * 0.86, 0], [r, 0.04], [r * 1.03, 0.5], [r, 0.93], [r * 0.84, 1], [0.001, 1]], 18), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 2 + 0.5);
    return g;
  });
  const wood = mat('tiki', () => new THREE.MeshStandardMaterial({ map: tex('tiki'), roughness: 0.65 })), dark = std('#8a4f22', 0.65);
  const M = (m) => mx.clone().multiply(mat4(0, 0, 0, 0, 0, 0, h)).multiply(m);
  b.add(body, wood, M(_I));
  for (const s of [1, -1]) {
    b.add(pillowG(0.15, 0.24, 0.14, 0.6, 8, 6), dark, M(mat4(0, 0.47, s * 0.27)));
    b.add(pillowG(0.5, 0.09, 0.14, 0.5, 8, 6), dark, M(mat4(0, 0.7, s * 0.23)));
  }
  for (const [x, z, l] of [[0, 0, 0.5], [0.5, 0.2, 0.4], [-0.5, 0.2, 0.4], [0.3, -0.5, 0.36], [-0.3, -0.5, 0.36]]) {
    b.add(leafG(0.9, 0.2), leafMat(), M(aim([x * 0.2, 0.97, z * 0.2], [x, 1, z], [x || 0.01, -0.2, z || 1], l, l, l)));
  }
}
const PETALS = ['#ff4f9a', '#fffdf2', '#ffb02e', '#ff5a4a'];
function flowerParts(b, mx, col, s) { // five-petal hibiscus lying in the local XZ plane
  const petal = ballG(6, 4), pm = gloss(col), cm = std('#ffd92e', 0.5);
  for (let i = 0; i < 5; i++) b.add(petal, pm, mx.clone().multiply(mat4(0, 0, 0, 0, (i / 5) * TAU, 0, s)).multiply(mat4(0, 0, 0.52, -0.25, 0, 0, 0.34, 0.1, 0.5)));
  b.add(petal, cm, mx.clone().multiply(mat4(0, 0.1 * s, 0, 0, 0, 0, 0.2 * s)));
}

// Adds axles, seat, exhaust pipes, bumpers, lights and number plate to the static batch.
function chassisParts(b, c) {
  const wx = c.wx || 0.68, chr = chrome(), st = steel(), acc = gloss(c.accent);
  for (const [r, z] of [[c.rF, c.zF], [c.rR, c.zR]]) {
    b.put(cylG(0.035, wx * 2, 10), st, 0, r, z, 0, 0, Math.PI / 2);
    const topY = c.strutTop ? c.strutTop(z) : 0;
    if (topY > r + 0.06) for (const sx of [1, -1]) b.put(cylG(0.03, 1, 8), st, sx * 0.24, (r + topY) / 2, z, 0, 0, 0, 1, topY - r, 1);
  }
  // bucket seat: the cushion top is the seat point
  const seatM = std(c.seatCol, 0.5), cushH = Math.max(0.1, c.seatY - c.floor + 0.04);
  b.put(pillowG(0.46, 1, 0.46, 0.45), seatM, 0, c.seatY - cushH / 2, SEAT_Z + 0.01, 0, 0, 0, 1, cushH, 1);
  b.put(pillowG(0.46, 0.4, 0.12, 0.45), seatM, 0, c.seatY + 0.16, SEAT_Z - 0.27, -0.18, 0, 0);
  for (const e of c.exh) {
    const len = e.len || 0.42;
    const mx = new THREE.Matrix4().compose(new THREE.Vector3(e.x, e.y, e.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(e.tilt === undefined ? 0.3 : e.tilt, e.yaw || 0, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
    b.add(exhG(len), chr, mx); b.add(exhInG(len), soot(), mx);
  }
  const yF = c.bumpYF || 0.28, yR = c.bumpYR || 0.3;
  for (const [z, dir, len, y] of [[c.zFront, 1, c.bumpF || 1.0, yF], [c.zRear, -1, c.bumpR || 0.9, yR]]) {
    b.put(bumperG(len), acc, 0, y, z, 0, dir > 0 ? 0 : Math.PI, 0);
    for (const sx of [1, -1]) b.put(cylG(0.028, 0.34, 8), chr, sx * 0.26, y, z - dir * 0.17, Math.PI / 2, 0, 0);
  }
  // headlights on the front stays
  const lens = std('#fff6c8', 0.25, { emissive: '#ffe9a0', emissiveIntensity: 0.5 });
  for (const sx of [1, -1]) {
    b.put(ballG(12, 8), chr, sx * 0.26, yF + 0.085, c.zFront - 0.13, 0, 0, 0, 0.07, 0.07, 0.075);
    b.put(ballG(12, 8), lens, sx * 0.26, yF + 0.085, c.zFront - 0.095, 0, 0, 0, 0.055, 0.055, 0.045);
  }
  // rear panel: number plate between two tail lights
  const py = yR + 0.15, pz = c.zRear - 0.045;
  b.put(pillowG(0.42, 0.2, 0.05, 0.4), acc, 0, py, pz);
  b.put(cached('plate', () => new THREE.PlaneGeometry(0.33, 0.165).rotateY(Math.PI)), mat(`plate:${c.plate}:${c.accent}`, () => new THREE.MeshStandardMaterial({ map: tex(`plate|${c.plate}|${c.accent}`), roughness: 0.4 })), 0, py, pz - 0.0265);
  const tail = std('#ff2a34', 0.25, { emissive: '#c00010', emissiveIntensity: 0.7 });
  const tx = (c.bumpR || 0.9) / 2 - 0.1;
  for (const sx of [1, -1]) b.put(ballG(12, 8), tail, sx * tx, yR + 0.05, c.zRear - 0.012, 0, 0, 0, 0.055, 0.05, 0.055);
}

// ---------------------------------------------------------------------------
// the eight karts
// ---------------------------------------------------------------------------
const TUB = { z0: -0.64, z1: 0.62, hw: 0.29, floor: 0.27 };
const pw = (t, p, q) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), p)), q);
const MELON_L = 1.2;
const melonTop = (z) => 0.77 - (0.05 * z) / MELON_L;
const melonS = (z) => Math.sqrt(Math.max(0, 1 - (z / MELON_L) * (z / MELON_L)));
const PROFILES = {
  pineapple: (z) => { const g = pw((z - 0.075) / 1.03, 3.2, 0.5); return { cy: 0.63, w: 0.53 * g + 0.01, h: 0.47 * g + 0.01 }; },
  coconut: (z) => { const g = pw(z / 1.1, 2, 0.5); return { cy: 0.62, w: 0.56 * g + 0.01, h: 0.5 * g + 0.01 }; },
  banana: (z) => { const t = z / 1.2, g = pw(t, 2.6, 0.55); return { cy: 0.5 + 0.42 * t * t, w: 0.46 * g + 0.025, h: 0.34 * g + 0.025 }; },
  // a wedge: half-moon from the side, boxy from the front
  watermelon: (z) => { const s = melonS(z); return { cy: melonTop(z) - 0.105 * s, w: 0.5 * (0.5 + 0.5 * Math.sqrt(s)) + 0.004, h: 0.525 * s + 0.004 }; },
  mango: (z) => { const t = (z - 0.01) / 1.11, g = pw(t, 2.3, 0.5); return { cy: 0.63 + 0.05 * t * t, w: (0.55 - 0.08 * t) * g + 0.01, h: (0.48 - 0.06 * t) * g + 0.01 }; },
  papaya: (z) => { const t = z / 1.2, g = pw(t, 2.4, 0.5); return { cy: 0.6, w: (0.5 - 0.11 * t) * g + 0.01, h: (0.46 - 0.07 * t) * g + 0.01 }; },
  dragonfruit: (z) => { const g = pw((z - 0.02) / 1.1, 2.2, 0.5); return { cy: 0.62, w: 0.52 * g + 0.01, h: 0.46 * g + 0.01 }; },
  kiwi: (z) => { const g = z < 0 ? pw(z / 1.1, 2.4, 0.5) : pw((0.78 * z) / 0.95, 2.6, 0.5); return { cy: 0.62, w: 0.56 * g + 0.01, h: 0.48 * g + 0.01 }; },
};
const HULLS = {
  pineapple: { z0: -0.95, z1: 1.1, rim: () => 0.76, cut: [-2, 0.62], tub: TUB, repU: 8, repV: 5 },
  coconut: { z0: -1.1, z1: 1.1, rim: (z) => 0.7 + 0.3 * smooth(0.4, 0.95, z) + 0.012 * Math.sin(z * 11), cut: [-2, 2], tub: TUB, repU: 3, repV: 2 },
  banana: { z0: -1.19, z1: 1.21, rim: () => 0.655, cut: [-0.64, 0.62], tub: { z0: -0.64, z1: 0.62, hw: 0.28, floor: 0.25 } },
  watermelon: { z0: -MELON_L, z1: MELON_L, rim: melonTop, cut: [-2, 2], tub: { z0: -0.64, z1: 0.62, hw: 0.29, floor: 0.31 }, ex: 5, rings: 48 },
  mango: { z0: -1.1, z1: 1.12, rim: () => 0.76, cut: [-2, 0.62], tub: TUB },
  papaya: { z0: -1.2, z1: 1.2, rim: () => 0.72, cut: [-2, 2], tub: { z0: -0.64, z1: 0.62, hw: 0.29, floor: 0.26 } },
  dragonfruit: { z0: -1.08, z1: 1.12, rim: () => 0.76, cut: [-2, 0.62], tub: TUB, repU: 4, repV: 3 },
  kiwi: { z0: -1.1, z1: 0.95, rim: () => 0.76, cut: [-2, 0.62], tub: TUB, repU: 3, repV: 2, capFront: true },
};
// cut-face texture, tub lining colour, juice colour, shell thickness of the debris shards
const FRUIT = {
  pineapple: { top: 'pineTop', tub: '#c98a1e', juice: '#ffe066', thick: 0.07 },
  coconut: { top: 'cocoTop', tub: '#e9dcc0', juice: '#fffaf0', thick: 0.06 },
  banana: { top: 'bananaTop', tub: '#e6cf86', juice: '#fff6d0', thick: 0.04 },
  watermelon: { top: 'melonTop', tub: '#b81a2c', juice: '#f0303f', thick: 0.07, skin: 'melonRind', flesh: 'melonRed' },
  mango: { top: 'mangoTop', tub: '#d9780a', juice: '#ffc928', thick: 0.05, topOpt: { n: 2.5, rough: 0.4, cc: 0.6 } },
  papaya: { top: 'papayaTop', tub: '#8c2c0c', juice: '#ff7a3c', thick: 0.06 },
  dragonfruit: { top: 'dragonTop', tub: '#d8cfc6', juice: '#fbf7f2', thick: 0.06 },
  kiwi: { top: 'kiwiTop', tub: '#5f9a1c', juice: '#8fd130', thick: 0.04 },
};
const E2 = (x, y, z, tilt, len) => [1, -1].map((s) => ({ x: s * x, y, z, tilt, len }));
const CHASSIS = {
  pineapple: { hub: '#ffd92e', accent: '#1fb5a8', seatCol: '#2f9e3a', rF: 0.27, rR: 0.31, zF: 0.8, zR: -0.76, seatY: 0.42, floor: 0.27, dashY: 0.74, dashZ: 0.62, zFront: 1.17, zRear: -1.0, plate: '07',
    exh: [{ x: 0.36, y: 0.5, z: -0.72, tilt: 0.25, yaw: -0.2 }, { x: -0.36, y: 0.5, z: -0.72, tilt: 0.25, yaw: 0.2 }] },
  coconut: { hub: '#ff3d8a', accent: '#ffc928', seatCol: '#e8362a', rF: 0.29, rR: 0.31, zF: 0.8, zR: -0.8, seatY: 0.42, floor: 0.27, dashY: 0.74, dashZ: 0.64, zFront: 1.17, zRear: -1.16, plate: '88', exh: E2(0.2, 0.42, -0.92, 0.2) },
  banana: { hub: '#3db8ff', accent: '#e8362a', seatCol: '#3db8ff', rF: 0.22, rR: 0.34, tyreW: 0.26, wx: 0.67, zF: 0.86, zR: -0.8, seatY: 0.4, floor: 0.25, dashY: 0.66, dashZ: 0.62, zFront: 1.12, zRear: -1.12, bumpF: 0.8, bumpYF: 0.24, bumpYR: 0.36, bumpR: 0.7, plate: '1',
    strutTop: (z) => PROFILES.banana(z).cy - 0.05, exh: E2(0.3, 0.52, -0.7, 0.45, 0.5) },
  watermelon: { hub: '#3bb146', accent: '#ff3d8a', seatCol: '#14632a', rF: 0.28, rR: 0.31, zF: 0.74, zR: -0.74, seatY: 0.45, floor: 0.31, dashY: 0.74, dashZ: 0.62, zFront: 1.2, zRear: -1.2, bumpYF: 0.3, bumpYR: 0.32, plate: '22',
    strutTop: (z) => melonTop(z) - 0.63 * melonS(z) + 0.1, exh: E2(0.24, 0.835, -0.72, 0.3) },
  mango: { hub: '#1fb5a8', accent: '#7a3df0', seatCol: '#7a3df0', rF: 0.27, rR: 0.3, zF: 0.8, zR: -0.78, seatY: 0.42, floor: 0.27, dashY: 0.74, dashZ: 0.62, zFront: 1.18, zRear: -1.15, plate: '64', exh: E2(0.22, 0.44, -0.9, 0.15) },
  papaya: { hub: '#ff7a3c', accent: '#3db8ff', seatCol: '#2a7ad6', rF: 0.27, rR: 0.3, zF: 0.82, zR: -0.8, seatY: 0.41, floor: 0.26, dashY: 0.7, dashZ: 0.64, zFront: 1.22, zRear: -1.22, bumpF: 0.9, plate: '5', exh: E2(0.24, 0.42, -0.98, 0.2) },
  dragonfruit: { hub: '#b7d63a', accent: '#b7d63a', seatCol: '#16110c', rF: 0.27, rR: 0.3, zF: 0.8, zR: -0.78, seatY: 0.42, floor: 0.27, dashY: 0.74, dashZ: 0.62, zFront: 1.19, zRear: -1.14, plate: '13', exh: E2(0.2, 0.42, -0.9, 0.15) },
  kiwi: { hub: '#8fd130', accent: '#ff7a1e', seatCol: '#f6f3d8', rF: 0.26, rR: 0.28, zF: 0.72, zR: -0.78, seatY: 0.42, floor: 0.27, dashY: 0.74, dashZ: 0.62, zFront: 1.06, zRear: -1.16, bumpYF: 0.2, bumpF: 0.9, plate: '3', exh: E2(0.2, 0.42, -0.9, 0.2) },
};

// ---- ornaments (each adds parts to a Batch) -------------------------------
function crownParts(b, base, axis) { // pineapple leaves fanning out around `axis`
  const A = new THREE.Vector3(...axis).normalize(), U = new THREE.Vector3(1, 0, 0), V = new THREE.Vector3().crossVectors(A, U).normalize();
  const lm = leafMat(), g = leafG(0.95, 0.2, 0.3);
  [[8, 1.05, 0.34], [7, 0.7, 0.42], [5, 0.38, 0.48], [3, 0.12, 0.5]].forEach(([n, spread, len], k) => {
    for (let i = 0; i < n; i++) {
      const phi = (i / n) * TAU + k * 0.5, rx = Math.cos(phi), ry = Math.sin(phi);
      const radial = U.clone().multiplyScalar(rx).addScaledVector(V, ry);
      if (k < 2 && radial.y < -0.15) continue; // keep the number plate visible
      const dir = A.clone().multiplyScalar(Math.cos(spread)).addScaledVector(radial, Math.sin(spread));
      const p = [base[0] + A.x * 0.04 * k + radial.x * 0.05, base[1] + A.y * 0.04 * k + radial.y * 0.05, base[2] + A.z * 0.04 * k + radial.z * 0.05];
      b.add(g, lm, aim(p, [dir.x, dir.y, dir.z], [radial.x, radial.y, radial.z], len, len, len));
    }
  });
  b.add(ballG(10, 6), std('#2a943a', 0.6), mat4(base[0], base[1], base[2], 0, 0, 0, 0.12));
}
function umbrellaParts(b, mx) { // cocktail umbrella, stick along local Y centred on the origin
  b.add(cylG(0.012, 0.6, 6), std('#e9d29a', 0.6), mx);
  const canopy = cached('canopy', () => new THREE.ConeGeometry(0.3, 0.13, 16, 1, true));
  b.add(canopy, fruit('umbrella', { rough: 0.6, ...DBL }), mx.clone().multiply(mat4(0, 0.27, 0)));
  b.add(ballG(8, 6), std('#ffc928', 0.4), mx.clone().multiply(mat4(0, 0.345, 0, 0, 0, 0, 0.022)));
}
function peelG() { // banana peel flap folding out over +X; slot 0 = creamy inside (up), 1 = yellow skin
  return cached('peel', () => {
    const c = new THREE.CatmullRomCurve3([[0.4, 0.655, 0.225], [0.56, 0.7, 0.225], [0.7, 0.62, 0.19], [0.78, 0.44, 0.11], [0.785, 0.4, 0.03]].map((p) => new THREE.Vector3(...p)));
    const gb = new GB(), n = 12, m = 6, P = [];
    for (let i = 0; i <= n; i++) {
      const q = c.getPoint(i / n), t = c.getTangent(i / n), row = [];
      for (let j = 0; j <= m; j++) { const s = (j / m) * 2 - 1, d = 0.035 * s * s; row.push([q.x + t.y * d, q.y - t.x * d, s * q.z]); }
      P.push(row);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = P[i][j], bb = P[i][j + 1], cc = P[i + 1][j + 1], d = P[i + 1][j], u = [0, 0];
      gb.quadTo(0, [0.6, 1, 0], a, bb, cc, d, u, u, u, u);
      gb.quadTo(1, [-0.6, -1, 0], a, bb, cc, d, u, u, u, u);
    }
    return gb.build(80);
  });
}
const peelMats = () => [std('#ffeaa0', 0.6), gloss('#ffc81e')];
function bractG() { // fleshy dragon fruit scale: base at the origin, tip along +Y, curling toward +Z
  return cached('bract', () => {
    const g = new THREE.ConeGeometry(0.2, 1, 10, 6).translate(0, 0.5, 0), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) * (1 + 0.5 * y * (1 - y)), y, p.getZ(i) * 0.4 + 0.4 * y * y); }
    g.computeVertexNormals();
    return g;
  });
}
const bractMat = () => fruit('dragonScale', { rough: 0.4, cc: 0.6 });
function kiwiDiscG() { // slice standing on edge, faces toward +-X. Groups: rim, face, face
  return cached('kiwiDisc', () => new THREE.CylinderGeometry(0.22, 0.22, 0.05, 28).rotateZ(Math.PI / 2));
}
const kiwiDiscMats = () => [SKIN.kiwi(), fruit('kiwiFace', FLESH), fruit('kiwiFace', FLESH)];
function seedParts(b, pts, r) {
  const m = gloss('#1b1512');
  for (const [x, y, z, s] of pts) b.add(ballG(6, 4), m, mat4(x, y, z, 0, 0, 0, r * s, r * s * 0.8, r * s));
}

const PROPS = {
  pineapple(b) {
    crownParts(b, [0, 0.64, -0.86], [0, 0.8, -1]);
    const p = PROFILES.pineapple(0.84);
    tikiParts(b, 0.3, mat4(0, p.cy + p.h - 0.02, 0.84));
  },
  coconut(b) {
    const pr = PROFILES.coconut, eye = std('#2a1608', 0.8);
    for (const [z, phi] of [[0.95, 0.75], [0.95, -0.75], [1.0, Math.PI]]) {
      const s = surf(pr, z, phi);
      b.add(ballG(10, 6), eye, mat4(s.pos[0] * 0.96, 0.62 + (s.pos[1] - 0.62) * 0.96, z, 0, 0, 0, 0.07, 0.07, 0.05));
    }
    umbrellaParts(b, mat4(-0.3, 0.98, -0.8, -0.25, 0, 0.3));
    const sm = mat4(0.33, 0.92, -0.78, -0.3, 0, -0.35), red = gloss('#ff3d8a');
    b.add(cylG(0.022, 0.5, 8), red, sm);
    b.add(ballG(8, 6), red, sm.clone().multiply(mat4(0, 0.25, 0, 0, 0, 0, 0.022)));
    b.add(cylG(0.022, 0.14, 8), red, sm.clone().multiply(mat4(0, 0.25, 0, 0, 0, -1.1)).multiply(mat4(0, 0.07, 0)));
    // flower garland draped around the back of the shell
    let k = 0;
    for (const sx of [1, -1]) for (let i = 0; i < 7; i++) {
      const z = -1.03 + i * 0.2, p = pr(z), phi = sx * Math.acos(Math.max(-1, Math.min(1, (0.615 - p.cy) / p.h))), s = surf(pr, z, phi);
      const n = [s.n[0], s.n[1] + 0.25, s.n[2] - (i === 0 ? 0.8 : 0.15)];
      flowerParts(b, aim(s.pos, n, [0, 0, 1]), PETALS[k++ % PETALS.length], 0.085);
    }
  },
  banana(b) {
    for (const zc of [-0.2, 0.26]) for (const sx of [1, -1]) b.add(peelG(), peelMats(), mat4(0, 0, zc, 0, 0, 0, sx, 1, 1));
    b.add(cylG(0.055, 0.24, 8, 0.04), std('#8a9a2e', 0.6), mat4(0, 0.97, -1.21, -0.9, 0, 0));
    b.add(ballG(8, 6), std('#5c4a1c', 0.7), mat4(0, 0.97, -1.21, -0.9, 0, 0).multiply(mat4(0, 0.12, 0, 0, 0, 0, 0.045, 0.02, 0.045)));
    b.add(cylG(0.04, 0.1, 8, 0.012), std('#3d2c12', 0.7), mat4(0, 0.94, 1.22, 0.9, 0, 0));
  },
  watermelon(b) {
    tikiParts(b, 0.3, mat4(0, melonTop(0.88) - 0.01, 0.88));
  },
  mango(b) {
    const s = surf(PROFILES.mango, 0.84, 0);
    b.add(cylG(0.03, 0.1, 8, 0.022), std('#6b3d10', 0.7), mat4(0, s.pos[1] + 0.03, 0.84));
    b.add(leafG(0.9, 0.24, 0.3), leafMat(), aim([0, s.pos[1] + 0.06, 0.84], [0.5, 0.45, 0.4], [0.3, -1, 0.2], 0.36, 0.36, 0.36));
    b.add(leafG(0.9, 0.24, 0.3), leafMat(), aim([0, s.pos[1] + 0.06, 0.84], [-0.6, 0.4, 0.1], [-0.3, -1, 0], 0.28, 0.28, 0.28));
    boardParts(b, 1.56, '#1fb5a8', '#ff3d8a', mat4(0, 1.04, -0.9, 0, Math.PI / 2, 0));
    const bam = mat('bamboo', () => new THREE.MeshStandardMaterial({ map: tex('bamboo'), roughness: 0.55 }));
    for (const sx of [1, -1]) b.add(cylG(0.03, 0.34, 10), bam, mat4(sx * 0.24, 0.87, -0.88));
  },
  papaya(b) {
    const r = rng(77), pts = [];
    for (let i = 0; i < 44; i++) pts.push([(i % 2 ? 1 : -1) * (0.325 + r() * 0.075), 0.722, -0.6 + r() * 1.2, 0.8 + r() * 0.5]);
    for (let i = 0; i < 12; i++) pts.push([(r() - 0.5) * 0.4, 0.722, 0.68 + r() * 0.22, 0.8 + r() * 0.5]);
    for (let i = 0; i < 12; i++) pts.push([(r() - 0.5) * 0.44, 0.722, -0.7 - r() * 0.22, 0.8 + r() * 0.5]);
    seedParts(b, pts, 0.028);
    const bm = mat4(0.66, 0.78, -0.05, 0, 0, -0.12);
    boardParts(b, 1.7, '#3db8ff', '#ffc928', bm);
    for (const z of [-0.42, 0.34]) {
      b.add(pillowG(0.5, 0.075, 0.05, 0.6, 10, 6), std('#e8362a', 0.6), bm.clone().multiply(mat4(0, 0.005, z)));
      b.add(cylG(0.02, 0.2, 8), chrome(), mat4(0.56, 0.7, z - 0.05, 0, 0, -0.5));
    }
  },
  dragonfruit(b) {
    const pr = PROFILES.dragonfruit, g = bractG(), m = bractMat();
    const put = (z, phi, len) => {
      const s = surf(pr, z, phi);
      b.add(g, m, aim([s.pos[0] * 0.97, 0.62 + (s.pos[1] - 0.62) * 0.97, z], [s.n[0], s.n[1] + 0.15, -0.85], [0, 0, -1], len * 1.1, len, len * 1.1));
    };
    put(1.02, 0, 0.26);
    for (const s of [1, -1]) {
      put(0.88, s * 0.55, 0.28); put(0.74, s * 1.05, 0.3); put(0.95, s * 1.5, 0.26);
      for (const z of [0.38, 0.08, -0.22]) put(z, s * 1.62, 0.32);
      for (const z of [0.22, -0.08]) put(z, s * 2.15, 0.28);
      put(-0.92, s * 1.75, 0.3); put(-1.0, s * 2.6, 0.24);
    }
    put(0.72, 0, 0.3);
    for (const x of [0, 0.26, -0.26]) b.add(g, m, aim([x, 0.72, -0.86 + Math.abs(x) * 0.3], [x * 0.8, 1, -0.75], [0, 0, -1], 0.5, x ? 0.4 : 0.5, 0.5));
  },
  kiwi(b) {
    for (const sx of [1, -1]) b.add(kiwiDiscG(), kiwiDiscMats(), mat4(sx * 0.34, 0.9, -0.84, 0, sx * 0.6, -sx * 0.2));
    const s = surf(PROFILES.kiwi, 0.78, 0.55);
    flowerParts(b, aim(s.pos, [s.n[0], s.n[1], 0.5], [0, 0, 1]), '#ff4f9a', 0.11);
  },
};

function hullOf(id) { return cached('hull:' + id, () => buildHull({ ...HULLS[id], profile: PROFILES[id] })); }
function staticOf(id) { // every non-moving part of the kart baked into one geometry
  return cached('static:' + id, () => {
    const b = new Batch();
    chassisParts(b, CHASSIS[id]);
    PROPS[id](b);
    return { geo: b.geometry(), mats: b.mats.slice() };
  });
}

function buildKart(id, root, body) {
  const c = CHASSIS[id], f = FRUIT[id], h = hullOf(id);
  const skin = shade(new THREE.Mesh(h.skin, SKIN[id]()), true);
  skin.name = 'hull';
  body.add(skin);
  if (h.inner) {
    const inner = shade(new THREE.Mesh(h.inner, [fruit(f.top, f.topOpt || FLESH), std(f.tub, 0.75)]), true);
    inner.name = 'cockpit';
    body.add(inner);
  }
  if (h.cap) body.add(shade(new THREE.Mesh(h.cap, fruit('kiwiFace', FLESH)), true));
  const st = staticOf(id), fixed = shade(new THREE.Mesh(st.geo, st.mats));
  fixed.name = 'fittings';
  body.add(fixed);

  const wx = c.wx || 0.68, tw = c.tyreW || 0.24, wheels = [], steerPivots = [];
  for (const [sx, front] of [[1, true], [-1, true], [1, false], [-1, false]]) {
    const r = front ? c.rF : c.rR, z = front ? c.zF : c.zR, w = makeWheel(r, tw, c.hub);
    if (front) {
      const piv = new THREE.Object3D();
      piv.name = 'steerPivot';
      piv.position.set(sx * wx, r, z);
      piv.add(w); root.add(piv); steerPivots.push(piv);
    } else { w.position.set(sx * wx, r, z); root.add(w); }
    wheels.push(w);
  }
  const seat = new THREE.Object3D();
  seat.name = 'seat';
  seat.position.set(0, c.seatY, SEAT_Z);
  body.add(seat);
  // steering wheel: 0.45 in front of and above the seat point
  const sy = c.seatY + 0.45, sz = SEAT_Z + 0.45, dy = c.dashY - sy, dz = c.dashZ - sz;
  const steer = makeSteering(Math.hypot(dy, dz), c.accent);
  steer.name = 'steeringWheel';
  steer.position.set(0, sy, sz);
  steer.rotation.x = Math.atan2(-dy, dz);
  body.add(steer);
  const exhausts = [];
  for (const e of c.exh) {
    const grp = new THREE.Object3D(), tip = new THREE.Object3D();
    grp.name = 'exhaust'; tip.name = 'exhaustTip';
    grp.position.set(e.x, e.y, e.z);
    grp.rotation.set(e.tilt === undefined ? 0.3 : e.tilt, e.yaw || 0, 0, 'YXZ');
    tip.position.z = -(e.len || 0.42);
    grp.add(tip); body.add(grp); exhausts.push(tip);
  }
  Object.assign(root.userData, { seat, body, wheels, steerPivots, exhausts, steeringWheel: steer, radius: 1.1 });
}

function defOf(id) {
  const def = VEHICLES.find((v) => v.id === id);
  if (!def) throw new Error(`vehicles: unknown vehicle id "${id}"`);
  return def;
}

/**
 * Build a kart. Returns a THREE.Group facing +Z with its wheels on y = 0.
 * userData: { seat, body, wheels[4], steerPivots[2], exhausts[2], def, radius, steeringWheel }
 * wheels are ordered [front +x, front -x, rear +x, rear -x] and spin on rotation.x;
 * steerPivots turn on rotation.y; body is the group to lean/bounce; exhausts are tip Object3Ds.
 */
export function createVehicle(id) {
  const def = defOf(id);
  const root = new THREE.Group();
  root.name = 'vehicle:' + id;
  const body = new THREE.Group();
  body.name = 'body';
  root.add(body);
  buildKart(id, root, body);
  root.userData.def = def;
  return root;
}

// ---------------------------------------------------------------------------
// debris
// ---------------------------------------------------------------------------
// Curved shell shard: slot 0 = skin outside, 1 = flesh inside and on the broken edge.
function shardGeo(key, R, thick, a0, da, b0, db, rep) {
  return cached('shard:' + key, () => {
    const r = rng(hashStr(key)), gb = new GB(), n = 7, O = [], Iq = [];
    for (let i = 0; i <= n; i++) {
      const o = [], q = [];
      for (let j = 0; j <= n; j++) {
        const edge = i === 0 || j === 0 || i === n || j === n, jit = edge ? (r() - 0.5) * 0.12 : 0;
        const a = a0 + da * (i / n) + (i === 0 || i === n ? jit : 0), bt = b0 + db * (j / n) + (j === 0 || j === n ? jit : 0);
        const d = [Math.sin(bt) * Math.cos(a), Math.cos(bt), Math.sin(bt) * Math.sin(a)];
        o.push({ p: d.map((v) => v * R), u: [(i / n) * rep, (j / n) * rep] });
        q.push({ p: d.map((v) => v * (R - thick)), u: [i / n, j / n] });
      }
      O.push(o); Iq.push(q);
    }
    const mid = O[n >> 1][n >> 1].p, out = mid, inn = mid.map((v) => -v);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      gb.quadTo(0, out, O[i][j].p, O[i + 1][j].p, O[i + 1][j + 1].p, O[i][j + 1].p, O[i][j].u, O[i + 1][j].u, O[i + 1][j + 1].u, O[i][j + 1].u);
      gb.quadTo(1, inn, Iq[i][j].p, Iq[i + 1][j].p, Iq[i + 1][j + 1].p, Iq[i][j + 1].p, Iq[i][j].u, Iq[i + 1][j].u, Iq[i + 1][j + 1].u, Iq[i][j + 1].u);
    }
    const wall = (A, B, C, D, dir) => gb.quadTo(1, dir, A.p, B.p, C.p, D.p, [0.5, 0.2], [0.5, 0.25], [0.55, 0.25], [0.55, 0.2]);
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    for (let k = 0; k < n; k++) {
      wall(O[0][k], O[0][k + 1], Iq[0][k + 1], Iq[0][k], sub(O[0][k].p, O[1][k].p));
      wall(O[n][k], O[n][k + 1], Iq[n][k + 1], Iq[n][k], sub(O[n][k].p, O[n - 1][k].p));
      wall(O[k][0], O[k + 1][0], Iq[k + 1][0], Iq[k][0], sub(O[k][0].p, O[k][1].p));
      wall(O[k][n], O[k + 1][n], Iq[k + 1][n], Iq[k][n], sub(O[k][n].p, O[k][n - 1].p));
    }
    const g = gb.build(55);
    g.center();
    return g;
  });
}
function chunkGeo(key, sx, sy, sz) { // juicy blob
  return cached('chunk:' + key, () => {
    const g = new THREE.SphereGeometry(0.5, 14, 10), p = g.attributes.position, s = hashStr(key) % 97;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 1 + 0.16 * Math.sin(x * 9 + s) * Math.sin(y * 8 + s * 2) + 0.12 * Math.sin(z * 11 + s * 3) + 0.1 * Math.sin((x + y) * 6);
      p.setXYZ(i, x * k * sx, y * k * sy, z * k * sz);
    }
    g.computeVertexNormals();
    const nr = g.attributes.normal; // the sphere's seam and poles keep their radial normals
    for (let i = 0; i < p.count; i++) if (g.attributes.uv.getX(i) === 0 || g.attributes.uv.getX(i) === 1 || Math.abs(g.attributes.uv.getY(i) - 0.5) === 0.5) {
      _v.fromBufferAttribute(p, i).normalize(); nr.setXYZ(i, _v.x, _v.y, _v.z);
    }
    return g;
  });
}
const ORNAMENT = {
  pineapple: (b) => crownParts(b, [0, 0, 0], [0, 1, 0]),
  coconut: (b) => umbrellaParts(b, _I),
  banana: (b) => b.add(peelG(), peelMats()),
  watermelon: (b) => tikiParts(b, 0.3, _I),
  mango: (b) => boardParts(b, 1.0, '#1fb5a8', '#ff3d8a', _I),
  papaya: (b) => seedParts(b, [[0, 0, 0, 1.6], [0.07, 0.02, 0.02, 1.4], [-0.05, 0.03, 0.05, 1.5], [0.02, 0.06, -0.05, 1.3], [-0.03, -0.03, -0.06, 1.5], [0.06, -0.04, 0.07, 1.2], [0, 0.03, 0.1, 1.3]], 0.04),
  dragonfruit: (b) => b.add(bractG(), bractMat(), mat4(0, 0, 0, 0, 0, 0, 0.5)),
  kiwi: (b) => b.add(kiwiDiscG(), kiwiDiscMats()),
};

/** Chunks a wrecked kart bursts into: 13 meshes (shell x3, flesh x2, ornament, wheel x4, steering, exhaust). */
export function createDebris(id) {
  defOf(id);
  const c = CHASSIS[id], f = FRUIT[id], out = [];
  const add = (mesh, kind) => { mesh.name = 'debris:' + kind; mesh.userData.kind = kind; out.push(mesh); };
  const skin = f.skin ? fruit(f.skin, { rough: 0.35, cc: 1 }) : SKIN[id]();
  const flesh = fruit(f.flesh || f.top, FLESH), mats = [skin, flesh];
  add(shade(new THREE.Mesh(shardGeo(id + ':a', 0.5, f.thick, 0.2, 1.5, 0.5, 1.2, 1), mats)), 'shell');
  add(shade(new THREE.Mesh(shardGeo(id + ':b', 0.48, f.thick, 2.2, 1.2, 0.9, 1.3, 0.9), mats)), 'shell');
  add(shade(new THREE.Mesh(shardGeo(id + ':c', 0.42, f.thick, 4.0, 1.3, 0.3, 1.1, 1.1), mats)), 'shell');
  add(shade(new THREE.Mesh(chunkGeo('j1', 0.5, 0.36, 0.42), gloss(f.juice))), 'flesh');
  add(shade(new THREE.Mesh(chunkGeo('j2', 0.34, 0.3, 0.4), flesh)), 'flesh');
  const orn = cached('ornament:' + id, () => { const b = new Batch(); ORNAMENT[id](b); const g = b.geometry(); g.center(); return { g, m: b.mats.slice() }; });
  add(shade(new THREE.Mesh(orn.g, orn.m.length === 1 ? orn.m[0] : orn.m)), 'ornament');
  for (const r of [c.rF, c.rF, c.rR, c.rR]) add(makeWheel(r, 0.24, c.hub), 'wheel');
  add(makeSteering(0, c.accent), 'steering');
  const ex = cached('debris:exh', () => { const b = new Batch(); b.add(exhG(0.42), chrome()); b.add(exhInG(0.42), soot()); const g = b.geometry(); g.center(); return { g, m: b.mats.slice() }; });
  add(shade(new THREE.Mesh(ex.g, ex.m)), 'exhaust');
  return out;
}
