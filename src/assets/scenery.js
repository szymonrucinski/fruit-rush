// Fruit Rush - scenery asset module.
// Procedural tropical props, ground textures and sky: smooth, modern stylised look
// (MeshStandardMaterial, smooth normals, filtered high-res procedural textures).
// Plain ES module, no side effects on import, canvases are created lazily.
// Units: metres, Y up. Props have their origin on the ground at base centre
// unless noted. Geometries, materials and textures are cached and shared.
// Intended renderer: sRGB output, ACES filmic tone mapping, hemisphere + one
// shadow-casting directional sun, scene.environment taken from the sky.
import * as THREE from 'three';

const TAU = Math.PI * 2;

// ---------------------------------------------------------------- PRNG / noise
function rng(seed) {
  let a = (seed | 0) ^ 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const uint = (s) => Math.floor(Number(s) || 0) >>> 0;

function hash2(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const wrap = (i, p) => ((i % p) + p) % p;
// Tileable value noise: x,y in lattice units, repeating every px,py cells.
function tnoise(x, y, px, py, s) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = wrap(xi, px), x1 = wrap(xi + 1, px), y0 = wrap(yi, py), y1 = wrap(yi + 1, py);
  const a = hash2(x0, y0, s), b = hash2(x1, y0, s), c = hash2(x0, y1, s), d = hash2(x1, y1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
// u,v in 0..1, tiles seamlessly.
function fbm(u, v, f, oct, s) {
  let sum = 0, amp = 0.5, tot = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * tnoise(u * f, v * f, f, f, s + i * 17);
    tot += amp; amp *= 0.5; f *= 2;
  }
  return sum / tot;
}
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- canvas utils
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
// Fill a rect of a canvas per pixel. fn(x, y, out) writes out[0..3] (0..255).
function paint(canvas, x0, y0, w, h, fn) {
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data, o = [0, 0, 0, 255];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      o[0] = o[1] = o[2] = 0; o[3] = 255;
      fn(x, y, o);
      const i = (y * w + x) * 4;
      d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2]; d[i + 3] = o[3];
    }
  }
  ctx.putImageData(img, x0, y0);
  return ctx;
}
// Run draw(ox, oy) for every wrapped copy of a stamp of radius m at (x, y) on an S px tile.
function wrapped(S, x, y, m, draw) {
  const xs = [0], ys = [0];
  if (x < m) xs.push(S); else if (x > S - m) xs.push(-S);
  if (y < m) ys.push(S); else if (y > S - m) ys.push(-S);
  for (const ox of xs) for (const oy of ys) draw(ox, oy);
}
const rgba = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a.toFixed(3)})`;
function makeTexture(canvas, repeat, mip = true) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.generateMipmaps = mip;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

const cache = new Map();
function cached(key, make) {
  let v = cache.get(key);
  if (v === undefined) { v = make(); cache.set(key, v); }
  return v;
}

// ---------------------------------------------------------------- ground textures
const GROUND_SIZE = { sand: 1024, wetSand: 512, grass: 512, track: 1024, plank: 512, rock: 512 };
const GROUND = {
  sand(x, y, o, S) {
    const u = x / S, v = y / S;
    const n = fbm(u, v, 4, 3, 11), n2 = tnoise(u * 18, v * 18, 18, 18, 13);
    const rip = Math.sin((v * 13 + n * 1.7 + Math.sin(u * TAU) * 0.14 + n2 * 0.2) * TAU);
    const rip2 = Math.sin((v * 41 + u * 3 + n2 * 1.6 + n * 3) * TAU);
    const g = hash2(x, y, 5), g2 = hash2(x >> 1, y >> 1, 7);
    let b = 244.5 + rip * 3 + rip2 * 1.1 + (n - 0.5) * 11 + (n2 - 0.5) * 4 + (g - 0.5) * 4.5 + (g2 - 0.5) * 3;
    const h = hash2(x, y, 9);
    if (h > 0.9972) { o[0] = o[1] = o[2] = 255; return; }                  // sparkle
    if (h < 0.0035) b -= 20 + g * 12;                                       // dark grain
    else if (g2 > 0.992) b += 6;                                            // pale shell fleck
    o[0] = b + 5; o[1] = b + 3; o[2] = b - 6;
  },
  wetSand(x, y, o, S) {
    const u = x / S, v = y / S;
    const n = fbm(u, v, 3, 4, 41), n2 = fbm(u, v, 8, 3, 43);
    const rip = Math.sin((v * 9 + n * 1.8 + Math.sin(u * TAU) * 0.1) * TAU);
    let r = 206 + (n - 0.5) * 30 + rip * 3.5, g = 187 + (n - 0.5) * 28 + rip * 3.5, b = 150 + (n - 0.5) * 22 + rip * 3.5;
    const sheen = sstep(0.5, 0.85, n2) * 0.42;                               // glassy water film
    r = lerp(r, 196, sheen * 0.6); g = lerp(g, 208, sheen * 0.6); b = lerp(b, 204, sheen * 0.6);
    const h = hash2(x, y, 6);
    const k = (h - 0.5) * 5 + (hash2(x >> 1, y >> 1, 8) - 0.5) * 4 - (h < 0.006 ? 22 : 0) + (h > 0.9965 ? 38 : 0);
    o[0] = r + k; o[1] = g + k; o[2] = b + k;
  },
  grass(x, y, o, S) {
    const u = x / S, v = y / S;
    const n = fbm(u, v, 4, 4, 21), n2 = fbm(u, v, 24, 2, 23);
    const t = clamp01(n * 0.8 + n2 * 0.25 - 0.02);
    const k = (hash2(x, y, 3) - 0.5) * 10;
    o[0] = lerp(34, 104, t) + k * 0.6; o[1] = lerp(138, 204, t) + k; o[2] = lerp(46, 62, t) + k * 0.4;
  },
  track(x, y, o, S) {
    const u = x / S, v = y / S;
    const n = fbm(u, v, 4, 4, 31), n2 = fbm(u, v, 20, 2, 35);
    const streak = tnoise(u * 56, v * 3, 56, 3, 33) - 0.5;                  // long scuffs along V
    let r = 226 + (n - 0.5) * 34 + streak * 14 + (n2 - 0.5) * 12;
    let g = 152 + (n - 0.5) * 30 + streak * 12 + (n2 - 0.5) * 10;
    let b = 86 + (n - 0.5) * 24 + streak * 9 + (n2 - 0.5) * 8;
    const lanes = [0.2, 0.34, 0.66, 0.8];
    for (let i = 0; i < 4; i++) {
      let d = Math.abs(u - lanes[i]); d = Math.min(d, 1 - d);
      const m = sstep(0, 1, 1 - d / 0.05);
      if (m > 0) {
        // soft chevron tread
        const ph = v * 64 + d * 60 + i * 0.37;
        const tread = 0.62 + 0.38 * sstep(-0.3, 0.3, Math.sin(ph * TAU));
        const dk = m * 25 * tread * (0.45 + 0.55 * tnoise(i * 3.3, v * 10, 16, 10, 37));
        r -= dk; g -= dk * 0.85; b -= dk * 0.6;
      }
    }
    const h = hash2(x, y, 8), gr = (h - 0.5) * 7 + (hash2(x >> 1, y >> 1, 4) - 0.5) * 5;
    o[0] = r + gr; o[1] = g + gr * 0.9; o[2] = b + gr * 0.7;
  },
  plank(x, y, o, S) {
    const PH = S / 4, pl = Math.floor(y / PH), ly = (y - pl * PH + 0.5) / PH, u = x / S;   // 4 planks, long axis along U
    const tone = (hash2(pl, 0, 51) - 0.5) * 30;
    const joint = pl === 3 ? 0.965 : 0.18 + hash2(pl, 1, 57) * 0.64;
    // wood grain: stretched, gently warped rings with one knot per plank
    const ku = hash2(pl, 2, 59), kl = 0.3 + hash2(pl, 3, 59) * 0.4;
    let du = u - ku; du -= Math.round(du);
    const kd = Math.hypot(du * 4, (ly - kl) * 0.9), knot = Math.exp(-kd * kd / 0.006);
    const wv = tnoise(u * 5 + pl * 3.1, ly * 1.5 + pl * 9, 5, 64, 53);
    const gph = ly * 9 + wv * 3.2 + knot * 2.4 + pl * 0.37;
    const grain = Math.sin(gph * TAU) * 0.5 + Math.sin(gph * TAU * 2.7 + 1.3) * 0.25;
    const fine = (tnoise(u * 128, ly * 20 + pl * 7, 128, 64, 55) - 0.5) * 14 + (hash2(x, y, 56) - 0.5) * 5;
    let k = tone + grain * 11 + fine - knot * 46;
    let r = 184 + k, g = 158 + k, b = 124 + k * 0.9;
    // rounded plank edges and the dark gap between planks
    const e = Math.min(ly, 1 - ly);
    if (e < 0.11) { const s = ly < 0.5 ? 16 : -24, f = 1 - sstep(0.03, 0.11, e); r += s * f; g += s * f; b += s * f * 0.9; }
    const gap = 1 - sstep(0.012, 0.04, e);
    r = lerp(r, 52, gap); g = lerp(g, 38, gap); b = lerp(b, 28, gap);
    let dj = u - joint; dj -= Math.round(dj);
    const jg = 1 - sstep(0.0015, 0.005, Math.abs(dj));
    r = lerp(r, 62, jg * 0.9); g = lerp(g, 46, jg * 0.9); b = lerp(b, 34, jg * 0.9);
    // nails
    for (const nu of [0.035, joint - 0.03, joint + 0.03]) {
      let dx = u - nu; dx -= Math.round(dx); dx *= S;
      if (dx < -5 || dx > 5) continue;
      for (const nl of [0.27, 0.73]) {
        const dy = (ly - nl) * PH, d = Math.hypot(dx, dy);
        if (d < 4.2) {
          const a = 1 - sstep(3.0, 4.2, d), hl = sstep(2.6, 0, Math.hypot(dx + 1.1, dy + 1.1));
          r = lerp(r, 74 + hl * 130, a); g = lerp(g, 70 + hl * 130, a); b = lerp(b, 74 + hl * 132, a);
        } else if (d < 6) { r -= 10; g -= 12; b -= 12; }
      }
    }
    o[0] = r; o[1] = g; o[2] = b;
  },
  rock(x, y, o, S) {
    const u = x / S, v = y / S;
    const n = fbm(u, v, 4, 5, 71), n2 = fbm(u, v, 14, 3, 73);
    const crack = Math.abs(fbm(u, v, 3, 4, 77) - 0.5) * 2, crack2 = Math.abs(fbm(u, v, 7, 3, 81) - 0.5) * 2;
    const t = clamp01(n * 0.75 + n2 * 0.3 - 0.02);
    let r = lerp(80, 142, t), g = lerp(70, 124, t), b = lerp(64, 108, t);
    const dark = Math.max(1 - sstep(0.012, 0.05, crack), (1 - sstep(0.008, 0.03, crack2)) * 0.6);
    const lite = sstep(0.05, 0.075, crack) * (1 - sstep(0.075, 0.12, crack)) * 12;
    r = r * (1 - dark * 0.45) + lite; g = g * (1 - dark * 0.45) + lite; b = b * (1 - dark * 0.45) + lite;
    const h = hash2(x, y, 79);
    const k = (h - 0.5) * 9 + (hash2(x >> 1, y >> 1, 83) - 0.5) * 6 - (h < 0.012 ? 24 : 0) + (h > 0.994 ? 22 : 0);
    o[0] = r + k; o[1] = g + k; o[2] = b + k;
  },
};
// vector details stamped on top of the per-pixel base (all wrapped, so tiles stay seamless)
const GROUND_DRAW = {
  grass(ctx, S) {
    const r = rng(2024);
    ctx.lineCap = 'round';
    for (let i = 0; i < 3400; i++) {                                        // blades
      const x = r() * S, y = r() * S, len = 5 + r() * 10, a = -Math.PI / 2 + (r() - 0.5) * 1.7, t = r();
      const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len, bx = x + (r() - 0.5) * 4, by = y - len * 0.5;
      ctx.strokeStyle = rgba(lerp(22, 150, t), lerp(104, 228, t), lerp(40, 84, t), 0.3 + r() * 0.4);
      ctx.lineWidth = 1 + r() * 1.5;
      wrapped(S, x, y, len + 4, (ox, oy) => {
        ctx.beginPath(); ctx.moveTo(x + ox, y + oy); ctx.quadraticCurveTo(bx + ox, by + oy, ex + ox, ey + oy); ctx.stroke();
      });
    }
    for (let i = 0; i < 16; i++) {                                          // clover-like leaf clumps
      const x = r() * S, y = r() * S, rad = 5 + r() * 5;
      for (let k = 0; k < 5; k++) {
        const a = k / 5 * TAU + r(), px = x + Math.cos(a) * rad * 0.7, py = y + Math.sin(a) * rad * 0.7;
        ctx.fillStyle = rgba(30 + r() * 30, 124 + r() * 50, 48, 0.55);
        wrapped(S, px, py, rad + 2, (ox, oy) => { ctx.beginPath(); ctx.ellipse(px + ox, py + oy, rad * 0.62, rad * 0.36, a, 0, TAU); ctx.fill(); });
      }
    }
    const cols = [[255, 255, 255], [255, 226, 70], [255, 120, 180], [255, 84, 70], [255, 255, 255], [250, 160, 240]];
    for (let i = 0; i < 12; i++) {                                          // tiny flowers
      const x = r() * S, y = r() * S, c = cols[i % cols.length], pr = 2.2 + r() * 1.4;
      wrapped(S, x, y, 10, (ox, oy) => {
        ctx.fillStyle = rgba(c[0], c[1], c[2], 0.95);
        for (let k = 0; k < 5; k++) {
          const a = k / 5 * TAU + i;
          ctx.beginPath(); ctx.arc(x + ox + Math.cos(a) * pr * 1.1, y + oy + Math.sin(a) * pr * 1.1, pr, 0, TAU); ctx.fill();
        }
        ctx.fillStyle = 'rgb(255,176,30)';
        ctx.beginPath(); ctx.arc(x + ox, y + oy, pr * 0.8, 0, TAU); ctx.fill();
      });
    }
  },
  track(ctx, S) {
    const r = rng(4242);
    for (let i = 0; i < 520; i++) {                                         // pebbles with a soft shadow and highlight
      const x = r() * S, y = r() * S, rad = 1.2 + r() * r() * 4.5, a = r() * TAU, lightStone = r() > 0.45;
      wrapped(S, x, y, rad + 4, (ox, oy) => {
        ctx.fillStyle = 'rgba(96,52,24,0.35)';
        ctx.beginPath(); ctx.ellipse(x + ox + rad * 0.35, y + oy + rad * 0.4, rad * 1.1, rad * 0.8, a, 0, TAU); ctx.fill();
        ctx.fillStyle = lightStone ? rgba(246, 214, 170, 0.9) : rgba(168, 104, 60, 0.9);
        ctx.beginPath(); ctx.ellipse(x + ox, y + oy, rad, rad * 0.72, a, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,244,222,0.55)';
        ctx.beginPath(); ctx.ellipse(x + ox - rad * 0.25, y + oy - rad * 0.25, rad * 0.45, rad * 0.3, a, 0, TAU); ctx.fill();
      });
    }
  },
  sand(ctx, S) {
    const r = rng(77001);
    for (let i = 0; i < 70; i++) {                                          // tiny shell chips
      const x = r() * S, y = r() * S, rad = 1.2 + r() * 1.8, a = r() * TAU;
      wrapped(S, x, y, rad + 3, (ox, oy) => {
        ctx.fillStyle = 'rgba(206,188,160,0.5)';
        ctx.beginPath(); ctx.ellipse(x + ox + 0.8, y + oy + 0.9, rad, rad * 0.65, a, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,253,246,0.95)';
        ctx.beginPath(); ctx.ellipse(x + ox, y + oy, rad, rad * 0.65, a, 0, TAU); ctx.fill();
      });
    }
  },
};
function groundCanvas(name) {
  return cached('gc:' + name, () => {
    const S = GROUND_SIZE[name], c = makeCanvas(S, S), fn = GROUND[name];
    const ctx = paint(c, 0, 0, S, S, (x, y, o) => fn(x, y, o, S));
    if (GROUND_DRAW[name]) GROUND_DRAW[name](ctx, S);
    return c;
  });
}
const groundTex = (name) => cached('gt:' + name, () => makeTexture(groundCanvas(name), true));

/** Very pale warm-white fine sand with wind ripples and sparkles. 1024 px, RepeatWrapping, seamless. Shared instance. */
export function sandTexture() { return groundTex('sand'); }
/** Damp, slightly darker sand with a glassy sheen. 512 px. */
export function wetSandTexture() { return groundTex('wetSand'); }
/** Lush tropical grass with blades and small flowers. 512 px. */
export function grassTexture() { return groundTex('grass'); }
/** Packed sandy-orange dirt with pebbles, faint tyre marks running along V. 1024 px. */
export function trackTexture() { return groundTex('track'); }
/** Weathered planks with long axis along U (4 planks per tile along V), nails and grain. 512 px. */
export function plankTexture() { return groundTex('plank'); }
/** Volcanic grey-brown rock. 512 px. */
export function rockTexture() { return groundTex('rock'); }

// ---------------------------------------------------------------- prop atlas (4x4 cells of 256 px)
const CELL = 256, ATLAS_N = 4, ATLAS_PX = CELL * ATLAS_N, PADPX = 3;
function cellRect(cx, cy) {
  return [
    (cx * CELL + PADPX) / ATLAS_PX, 1 - (cy * CELL + CELL - PADPX) / ATLAS_PX,
    (cx * CELL + CELL - PADPX) / ATLAS_PX, 1 - (cy * CELL + PADPX) / ATLAS_PX,
  ];
}
const A = {
  planks: cellRect(0, 0), thatch: cellRect(1, 0), bark: cellRect(2, 0), bamboo: cellRect(3, 0),
  door: cellRect(0, 1), window: cellRect(1, 1), surf: cellRect(2, 1), aloha: cellRect(3, 1),
  wood: cellRect(0, 2), weave: cellRect(1, 2), checker: cellRect(2, 2), white: cellRect(3, 2),
};
// sub-rectangle of a cell (fractions of the cell)
function sub(c, a0, b0, a1, b1) {
  return [lerp(c[0], c[2], a0), lerp(c[1], c[3], b0), lerp(c[0], c[2], a1), lerp(c[1], c[3], b1)];
}
const ATLAS_PAINT = [
  // row 0
  function planks(x, y, o) { // vertical boards, light so vertex colour can paint them
    const bd = x >> 5, bx = ((x & 31) + 0.5) / 32;
    let v = 233 + (hash2(bd, 0, 101) - 0.5) * 16 + (tnoise(x / 5 + bd * 9, y / 50, 64, 8, 103) - 0.5) * 13 + (hash2(x, y, 104) - 0.5) * 4;
    const e = Math.min(bx, 1 - bx);
    v -= (1 - sstep(0.0, 0.07, e)) * 80;                                     // groove
    v += (bx < 0.5 ? 9 : -9) * (1 - sstep(0.07, 0.2, e));                    // rounded board edges
    const kn = hash2(bd, y >> 6, 105);
    if (kn > 0.8) {                                                          // soft knot
      const d = Math.hypot((bx - 0.5) * 32, (y & 63) - 20 - kn * 20);
      v -= (1 - sstep(1.5, 5, d)) * 34;
    }
    if (y > 222) v -= (y - 222) * 0.9;
    if (y < 8) v -= (8 - y) * 3;
    o[0] = v; o[1] = v; o[2] = v * 0.97;
  },
  function thatch(x, y, o) { // 4 overlapping layers of straw, tiles in x and y
    const layer = y >> 6, ly = ((y & 63) + 0.5) / 64;
    const strand = tnoise(x / 2, layer * 7.3 + ly * 1.2, 128, 64, 111), bundle = tnoise(x / 8, layer * 3.1, 32, 64, 117);
    let k = 0.7 + 0.3 * ly + (strand - 0.5) * 0.34 + (bundle - 0.5) * 0.16 + (hash2(x, y, 113) - 0.5) * 0.06;
    k *= 0.6 + 0.4 * sstep(0, 0.16, ly);                                     // shadow under the layer above
    const cut = 0.8 + 0.2 * tnoise(x / 4, layer * 5.7, 64, 64, 115);        // ragged lower edge
    if (ly > cut) k *= 0.5;
    o[0] = 214 * k; o[1] = 174 * k; o[2] = 92 * k;
  },
  function bark(x, y, o) { // palm trunk rings, tiles in x and y
    const yy = y + Math.sin(x / 256 * TAU * 2) * 5 + (tnoise(x / 16, 0.5, 16, 4, 125) - 0.5) * 12;
    const ly = wrap(yy, 64) / 64;
    const fib = tnoise(x / 2, y / 32, 128, 8, 121) - 0.5, tone = tnoise(x / 32, y / 32, 8, 8, 123) - 0.5;
    let k = 0.84 + 0.18 * ly + fib * 0.16 + tone * 0.14 + (hash2(x, y, 122) - 0.5) * 0.04;
    k *= 0.55 + 0.45 * sstep(0.0, 0.12, ly);                                 // ring groove
    k += (1 - sstep(0.02, 0.1, Math.abs(ly - 0.17))) * 0.1;                  // ring lip highlight
    o[0] = 178 * k; o[1] = 150 * k; o[2] = 112 * k;
  },
  function bamboo(x, y, o) { // 4 vertical stalks
    const st = x >> 6, sx = ((x & 63) + 0.5) / 64;
    let k = 0.5 + 0.56 * Math.pow(Math.sin(sx * Math.PI), 0.8);
    const node = wrap(y + st * 37, 84);
    k *= 1 - (1 - sstep(0, 3, Math.abs(node - 4))) * 0.5;
    k += (1 - sstep(0, 4, Math.abs(node - 10))) * 0.14;
    k += (tnoise(x / 3, y / 60, 256, 8, 131) - 0.5) * 0.1;
    o[0] = 224 * k; o[1] = 198 * k; o[2] = 98 * k;
  },
  // row 1
  function door(x, y, o) {
    let v = 236;
    const frame = x < 16 || x > 239 || y < 16;
    if (frame) v = 255;
    else {
      if (x < 19 || x > 236 || y < 19) v = 120;
      else if ((x - 20) % 36 < 2) v = 180;                                   // board lines
      const inPanel = (px0, py0, px1, py1) => x >= px0 && x <= px1 && y >= py0 && y <= py1;
      if (inPanel(48, 40, 207, 107)) {                                       // glass
        const t = (y - 40) / 67;
        o[0] = lerp(170, 120, t); o[1] = lerp(226, 200, t); o[2] = lerp(244, 232, t);
        const dg = (x - y) - 50;
        if ((dg > 0 && dg < 14) || (dg > 22 && dg < 27)) { o[0] = 232; o[1] = 250; o[2] = 255; }
        if (Math.abs(x - 127.5) < 3.5 || Math.abs(y - 73.5) < 3) { o[0] = o[1] = o[2] = 250; }
        if (x < 51 || x > 204 || y < 43 || y > 104) { o[0] = o[1] = o[2] = 118; }
        return;
      }
      if (inPanel(48, 128, 207, 235)) {                                      // inset lower panel
        v = 228;
        if (x < 52 || y < 132) v = 160; else if (x > 203 || y > 231) v = 250;
      }
      const kd = Math.hypot(x - 222, y - 124);
      if (kd < 9) { const hl = 1 - sstep(0, 6, Math.hypot(x - 219, y - 121)); o[0] = 226 + hl * 29; o[1] = 172 + hl * 70; o[2] = 40 + hl * 150; return; }
    }
    o[0] = o[1] = o[2] = v;
  },
  function window(x, y, o) { // two louvred shutters
    let v;
    if (x < 12 || x > 243 || y < 12 || y > 243) v = 255;
    else if (x < 15 || x > 240 || y < 15 || y > 240 || Math.abs(x - 127.5) < 2.5) v = 100;
    else if (x < 30 || x > 225 || (x > 110 && x < 145) || y < 30 || y > 225) v = 228;
    else { const l = ((y - 30) % 16) / 16; v = l < 0.16 ? 112 : lerp(246, 172, sstep(0.16, 1, l)); }
    o[0] = o[1] = o[2] = v;
  },
  function surf(x, y, o) { // sign board, text drawn afterwards
    if (y < 44 || y > 211) { o[0] = o[1] = o[2] = 255; return; }
    if (x < 12 || x > 243 || y < 56 || y > 199) { o[0] = 230; o[1] = 60; o[2] = 50; return; }
    if (x < 16 || x > 239 || y < 60 || y > 195) { o[0] = o[1] = o[2] = 255; return; }
    const k = (tnoise(x / 40, y / 3, 8, 64, 141) - 0.5) * 12;
    o[0] = 255 + k; o[1] = 244 + k; o[2] = 202 + k;
  },
  function aloha(x, y, o) {
    if (y < 44 || y > 211) { o[0] = o[1] = o[2] = 255; return; }
    const k = (tnoise(x / 50, y / 4, 8, 64, 151) - 0.5) * 34 + (hash2(x, y, 152) - 0.5) * 6;
    const border = x < 9 || x > 246 || y < 53 || y > 202;
    o[0] = (border ? 70 : 126) + k; o[1] = (border ? 40 : 80) + k; o[2] = (border ? 22 : 46) + k;
  },
  // row 2
  function wood(x, y, o) {
    const k = (tnoise(x / 5, y / 70, 64, 4, 161) - 0.5) * 40 + (tnoise(x / 1.6, y / 30, 160, 8, 165) - 0.5) * 16 + (hash2(x, y, 163) - 0.5) * 5;
    o[0] = 160 + k; o[1] = 114 + k; o[2] = 72 + k * 0.8;
  },
  function weave(x, y, o) { // lauhala basket weave
    const cx = x >> 5, cy = y >> 5, horiz = (cx + cy) & 1;
    const t = (((horiz ? y : x) & 31) + 0.5) / 32, l = (((horiz ? x : y) & 31) + 0.5) / 32;
    let k = 0.72 + 0.28 * Math.pow(Math.sin(t * Math.PI), 0.7);
    k *= 0.86 + 0.14 * Math.sin(l * Math.PI);
    k += (tnoise((horiz ? x : y) / 30, (horiz ? y : x) / 1.5, 64, 256, 171) - 0.5) * 0.1;
    o[0] = 228 * k; o[1] = 192 * k; o[2] = 122 * k;
  },
  function checker(x, y, o) {
    const v = ((x >> 5) + (y >> 5)) & 1 ? 250 : 24;
    o[0] = o[1] = o[2] = v;
  },
  function white(x, y, o) { o[0] = o[1] = o[2] = 255; },
];
function atlasTexture() {
  return cached('atlasTex', () => {
    const c = makeCanvas(ATLAS_PX, ATLAS_PX);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, ATLAS_PX, ATLAS_PX);
    ATLAS_PAINT.forEach((fn, i) => paint(c, (i % ATLAS_N) * CELL, Math.floor(i / ATLAS_N) * CELL, CELL, CELL, fn));
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    // SURF sign (cell 2,1)
    ctx.font = 'italic 900 88px Impact, "Arial Black", sans-serif';
    ctx.fillStyle = '#0aa6b4'; ctx.fillText('SURF', 2 * CELL + 131, CELL + 135);
    ctx.fillStyle = '#e8402a'; ctx.fillText('SURF', 2 * CELL + 127, CELL + 131);
    // ALOHA sign (cell 3,1)
    ctx.font = '900 68px Impact, "Arial Black", sans-serif';
    ctx.fillStyle = '#3a1c08'; ctx.fillText('ALOHA', 3 * CELL + 131, CELL + 134);
    ctx.fillStyle = '#ffd84a'; ctx.fillText('ALOHA', 3 * CELL + 128, CELL + 130);
    return makeTexture(c, false);
  });
}

// ---------------------------------------------------------------- materials (shared)
// Self-lit material whose glow is the vertex colour (flames, lava): emissive * vColor.
function emitMaterial(intensity) {
  const m = new THREE.MeshStandardMaterial({
    color: 0x000000, vertexColors: true, emissive: 0xffffff, emissiveIntensity: intensity, roughness: 1, metalness: 0,
  });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor.rgb;');
  };
  m.customProgramCacheKey = () => 'fruitrush-emit';
  return m;
}
const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.8, ...o });
const mat = {
  /** smooth shaded, vertex coloured, untextured */
  solid: () => cached('m:solid', () => std({ roughness: 0.72 })),
  /** glossy painted things (buoy, beach ball, boat paint) */
  gloss: () => cached('m:gloss', () => std({ roughness: 0.38 })),
  /** prop atlas * vertex colour */
  atlas: () => cached('m:atlas', () => std({ map: atlasTexture(), roughness: 0.86 })),
  frond: () => cached('m:frond', () => std({
    map: frondTexture(), alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.58,
  })),
  board: () => cached('m:board', () => std({ map: boardTexture(), roughness: 0.28 })),
  plank: () => cached('m:plank', () => std({ map: makeTexture(groundCanvas('plank'), true), roughness: 0.9 })),
  rock: () => cached('m:rock', () => std({ map: makeTexture(groundCanvas('rock'), true), roughness: 0.92 })),
  /** golden pickups: metallic and softly self-lit */
  glow: () => cached('m:glow', () => std({ roughness: 0.3, metalness: 0.45, emissive: 0xff9a00, emissiveIntensity: 0.5 })),
  /** self-lit vertex colours (flames, lava) */
  flame: () => cached('m:flame', () => emitMaterial(1.05)),
  lava: () => cached('m:lava', () => emitMaterial(1.2)),
};

// ---------------------------------------------------------------- geometry builder
const _c = new THREE.Color(), _c2 = new THREE.Color();
const _ca = new THREE.Color(), _cb = new THREE.Color(), _cc = new THREE.Color();
const _ab = new THREE.Vector3(), _ac = new THREE.Vector3(), _nn = new THREE.Vector3(), _cen = new THREE.Vector3();
const _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _vc = new THREE.Vector3();
const _na = new THREE.Vector3(), _nb = new THREE.Vector3(), _nc = new THREE.Vector3();
const _nm = new THREE.Matrix3();
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _t = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const colOf = (x, tmp) => (typeof x === 'number' ? tmp.set(x) : x);

/** Matrix = T * R(euler XYZ) * S */
function M(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(_t.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
}
function prim(key, make) {
  return cached('p:' + key, () => { const g = make(); return g.index ? g.toNonIndexed() : g; });
}
const gBox = () => prim('box', () => new THREE.BoxGeometry(1, 1, 1));
const gCyl = (rt, rb, seg, open = false) => prim(`c${rt}|${rb}|${seg}|${open}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg, 1, open));
const gIco = (d) => prim('i' + d, () => new THREE.IcosahedronGeometry(1, d));
const gSph = (w, h) => prim(`s${w}|${h}`, () => new THREE.SphereGeometry(1, w, h));
const SPH = { '-1': [6, 4], 0: [8, 6], 1: [12, 8], 2: [18, 12] };

/**
 * Triangle soup builder. Normals are either supplied (primitives) or left "auto": build()
 * then smooths them across faces that share a position and meet at less than `crease` degrees.
 */
class Builder {
  /** defCell: atlas rect used (at its centre) for parts without a cell, i.e. plain vertex colour. */
  constructor(defCell = null, crease = 42) {
    this.p = []; this.n = []; this.u = []; this.c = [];
    this.du = defCell ? (defCell[0] + defCell[2]) / 2 : 0;
    this.dv = defCell ? (defCell[1] + defCell[3]) / 2 : 0;
    this.cos = Math.cos(crease * Math.PI / 180);
    this.ref = null; // when set, triangles from tri()/quad() are wound to face away from this point
  }
  _push(a, b, c, na, nb, nc, ca, cb, cc, ua, va, ub, vb, uc, vc) {
    this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    if (na) this.n.push(na.x, na.y, na.z, nb.x, nb.y, nb.z, nc.x, nc.y, nc.z);
    else this.n.push(0, 0, 0, 0, 0, 0, 0, 0, 0);
    this.c.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    this.u.push(ua, va, ub, vb, uc, vc);
  }
  /** triangle with auto normals. color: hex | Color | [3 of them]. uvs optional [u,v] pairs. */
  tri(a, b, c, color = 0xffffff, ta, tb, tc) {
    let ca, cb, cc;
    if (Array.isArray(color)) { ca = colOf(color[0], _ca); cb = colOf(color[1], _cb); cc = colOf(color[2], _cc); } else ca = cb = cc = colOf(color, _ca);
    if (this.ref) {
      _ab.subVectors(b, a); _ac.subVectors(c, a); _nn.crossVectors(_ab, _ac);
      if (_nn.dot(_ab.subVectors(a, this.ref)) < 0) {
        let x = b; b = c; c = x; x = tb; tb = tc; tc = x; x = cb; cb = cc; cc = x;
      }
    }
    const du = this.du, dv = this.dv;
    this._push(a, b, c, null, null, null, ca, cb, cc,
      ta ? ta[0] : du, ta ? ta[1] : dv, tb ? tb[0] : du, tb ? tb[1] : dv, tc ? tc[0] : du, tc ? tc[1] : dv);
    return this;
  }
  /** quad a,b,c,d (CCW seen from the front: bottom-left, bottom-right, top-right, top-left). color may be [4]. */
  quad(a, b, c, d, color = 0xffffff, rect = null, twoSided = false) {
    let ta, tb, tc, td;
    if (rect) { ta = [rect[0], rect[1]]; tb = [rect[2], rect[1]]; tc = [rect[2], rect[3]]; td = [rect[0], rect[3]]; }
    const arr = Array.isArray(color);
    const c1 = arr ? [color[0], color[1], color[2]] : color, c2 = arr ? [color[0], color[2], color[3]] : color;
    this.tri(a, b, c, c1, ta, tb, tc); this.tri(a, c, d, c2, ta, tc, td);
    if (twoSided) {
      const r = this.ref; this.ref = null;
      this.tri(a, c, b, arr ? [color[0], color[2], color[1]] : color, ta, tc, tb);
      this.tri(a, d, c, arr ? [color[0], color[3], color[2]] : color, ta, td, tc);
      this.ref = r;
    }
    return this;
  }
  tri2(a, b, c, color) { const r = this.ref; this.ref = null; this.tri(a, b, c, color); this.tri(a, c, b, color); this.ref = r; return this; }
  /**
   * Add a (non-indexed) geometry. color: hex | null (use the geometry's own colours) |
   * fn(vertexNormal, vertexPos, faceCentroid) -> hex|Color. cell: atlas rect the geometry's 0..1 UVs
   * are mapped into. warp(v): local-space vertex displacement (normals are then re-smoothed).
   */
  add(geo, m = null, color = 0xffffff, cell = null, warp = null) {
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, C = geo.attributes.color;
    const flip = m ? m.determinant() < 0 : false;
    if (m) _nm.getNormalMatrix(m);
    const colFn = typeof color === 'function' ? color : null;
    const vs = [_va, _vb, _vc], ns = [_na, _nb, _nc], cs = [_ca, _cb, _cc], ix = [0, 0, 0];
    const uvs = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < P.count; i += 3) {
      ix[0] = i; ix[1] = flip ? i + 2 : i + 1; ix[2] = flip ? i + 1 : i + 2;
      for (let k = 0; k < 3; k++) {
        vs[k].fromBufferAttribute(P, ix[k]);
        if (warp) warp(vs[k]);
        if (m) vs[k].applyMatrix4(m);
      }
      _ab.subVectors(_vb, _va); _ac.subVectors(_vc, _va); _nn.crossVectors(_ab, _ac).normalize();
      _cen.copy(_va).add(_vb).add(_vc).multiplyScalar(1 / 3);
      for (let k = 0; k < 3; k++) {
        if (N) { ns[k].fromBufferAttribute(N, ix[k]); if (m) ns[k].applyMatrix3(_nm); ns[k].normalize(); } else ns[k].copy(_nn);
        if (colFn) { const r = colFn(ns[k], vs[k], _cen); if (typeof r === 'number') cs[k].set(r); else cs[k].copy(r); }
        else if (color === null && C) cs[k].fromBufferAttribute(C, ix[k]);
        else cs[k].set(color === null ? 0xffffff : color);
      }
      if (cell && U) {
        const w = cell[2] - cell[0], h = cell[3] - cell[1];
        for (let k = 0; k < 3; k++) { uvs[k * 2] = cell[0] + U.getX(ix[k]) * w; uvs[k * 2 + 1] = cell[1] + U.getY(ix[k]) * h; }
      } else { uvs[0] = uvs[2] = uvs[4] = this.du; uvs[1] = uvs[3] = uvs[5] = this.dv; }
      const auto = !!warp || !N;
      if (!auto && _nn.dot(_ab.copy(_na).add(_nb).add(_nc)) < 0) { // keep front faces on the side the normals point to
        this._push(_va, _vc, _vb, _na, _nc, _nb, _ca, _cc, _cb, uvs[0], uvs[1], uvs[4], uvs[5], uvs[2], uvs[3]);
      } else this._push(_va, _vb, _vc, auto ? null : _na, _nb, _nc, _ca, _cb, _cc, uvs[0], uvs[1], uvs[2], uvs[3], uvs[4], uvs[5]);
    }
    return this;
  }
  /** axis-aligned box, (x,y,z) = centre of its bottom face, optional yaw. */
  box(w, h, d, x, y, z, color, cell = null, ry = 0) {
    return this.add(gBox(), M(x, y + h / 2, z, 0, ry, 0, w, h, d), color, cell);
  }
  /** box with rounded edges (radius r), (x,y,z) = centre of its bottom face, optional euler [rx,ry,rz]. 108 triangles. */
  rbox(w, h, d, x, y, z, color = 0xffffff, r = 0.04, rot = null) {
    const H = [w / 2, h / 2, d / 2];
    r = Math.min(r, H[0] * 0.95, H[1] * 0.95, H[2] * 0.95);
    const ax = H.map((hh) => [-hh, -hh + r, hh - r, hh]);
    const m = rot ? M(x, y + h / 2, z, rot[0], rot[1], rot[2]) : M(x, y + h / 2, z);
    _nm.getNormalMatrix(m);
    const col = colOf(color, _ca), q = [0, 0, 0];
    const vert = (a, s, b, i, c, j) => {
      q[a] = s * H[a]; q[b] = ax[b][i]; q[c] = ax[c][j];
      const inn = V(Math.max(-H[0] + r, Math.min(H[0] - r, q[0])), Math.max(-H[1] + r, Math.min(H[1] - r, q[1])), Math.max(-H[2] + r, Math.min(H[2] - r, q[2])));
      const nrm = V(q[0] - inn.x, q[1] - inn.y, q[2] - inn.z).normalize();
      const pos = inn.addScaledVector(nrm, r).applyMatrix4(m);
      return [pos, nrm.applyMatrix3(_nm).normalize()];
    };
    const du = this.du, dv = this.dv;
    const emit = (A0, B0, C0) => {
      _ab.subVectors(B0[0], A0[0]); _ac.subVectors(C0[0], A0[0]); _nn.crossVectors(_ab, _ac);
      if (_nn.lengthSq() < 1e-14) return;
      if (_nn.dot(_ab.copy(A0[1]).add(B0[1]).add(C0[1])) < 0) { const x = B0; B0 = C0; C0 = x; }
      this._push(A0[0], B0[0], C0[0], A0[1], B0[1], C0[1], col, col, col, du, dv, du, dv, du, dv);
    };
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3, c = (a + 2) % 3;
      for (const s of [-1, 1]) {
        const g = [];
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.push(vert(a, s, b, i, c, j));
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          const v00 = g[i * 4 + j], v10 = g[(i + 1) * 4 + j], v11 = g[(i + 1) * 4 + j + 1], v01 = g[i * 4 + j + 1];
          emit(v00, v10, v11); emit(v00, v11, v01);
        }
      }
    }
    return this;
  }
  /** vertical cylinder / frustum, (x,y,z) = centre of its base. */
  cyl(rt, rb, h, seg, x, y, z, color, cell = null, open = false) {
    const r = Math.max(rt, rb);
    return this.add(gCyl(rt / r, rb / r, seg, open), M(x, y + h / 2, z, 0, 0, 0, r, h, r), color, cell);
  }
  /** cylinder between two points. */
  beam(p0, p1, r, seg, color, cell = null, open = false) {
    _ab.subVectors(p1, p0);
    const len = _ab.length();
    _q.setFromUnitVectors(_up, _ab.multiplyScalar(1 / len));
    const m = new THREE.Matrix4().compose(_t.addVectors(p0, p1).multiplyScalar(0.5), _q, _s.set(r, len, r));
    return this.add(gCyl(1, 1, seg, open), m, color, cell);
  }
  /** sphere / ellipsoid. detail -1..2 = 36, 80, 168, 396 triangles. */
  ball(r, x, y, z, color, detail = 0, sy = 1) {
    const d = SPH[detail] || SPH[0];
    return this.add(gSph(d[0], d[1]), M(x, y, z, 0, 0, 0, r, r * sy, r), color);
  }
  /** disc/cylinder whose axis is Z (faces +Z / -Z). */
  discZ(r, t, seg, x, y, z, color) {
    return this.add(gCyl(1, 1, seg), M(x, y, z, Math.PI / 2, 0, 0, r, t, r), color);
  }
  /** surface of revolution about Y from a [radius, y] profile listed bottom to top. */
  lathe(pts, seg, x, y, z, color, m = null) {
    const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(p[0], 1e-4), p[1])), seg).toNonIndexed();
    const mm = M(x, y, z);
    return this.add(g, m ? mm.multiply(m) : mm, color);
  }
  /**
   * Thatched roof with rounded corners and a gentle swoop: w*d at y0 rising h to a top rect tw*td
   * (td = 0 gives a ridge along X). Hanging fringe below the eave; `under` (or null) closes the bottom.
   */
  roof(w, d, y0, h, tw, td, x, z, color, cell, under = 0x6a5030) {
    const SEG = 24, ST = 3, PW = 2 / 5.5;
    const ring = (s, grow = 0, dy = 0) => {
      const e = 1 - Math.pow(1 - s, 1.45);
      const hw = lerp(w / 2, tw / 2, e) + grow, hd = lerp(d / 2, td / 2, e) + grow, pts = [];
      for (let j = 0; j <= SEG; j++) {
        const a = (j % SEG) / SEG * TAU + Math.PI / SEG, cx = Math.cos(a), sz = Math.sin(a);
        pts.push(V(x + Math.sign(cx) * Math.pow(Math.abs(cx), PW) * hw, y0 + h * s + dy, z + Math.sign(sz) * Math.pow(Math.abs(sz), PW) * hd));
      }
      return pts;
    };
    const rings = [];
    for (let i = 0; i <= ST; i++) rings.push(ring(i / ST));
    const fr = ring(0, 0.05, -0.17);
    const r0 = this.ref;
    this.ref = V(x, y0 - 3, z);
    const cu = (cell[0] + cell[2]) / 2, cv = (cell[1] + cell[3]) / 2;
    const dark = _c2.set(color).multiplyScalar(0.8).getHex();
    for (let j = 0; j < SEG; j++) {
      const u0 = j % 2 ? cu : cell[0], u1 = j % 2 ? cell[2] : cu;
      for (let i = 0; i < ST; i++) {
        const v0 = i % 2 ? cv : cell[1], v1 = i % 2 ? cell[3] : cv;
        this.quad(rings[i][j], rings[i][j + 1], rings[i + 1][j + 1], rings[i + 1][j], color, [u0, v0, u1, v1]);
      }
      this.quad(fr[j], fr[j + 1], rings[0][j + 1], rings[0][j], dark, [u0, cv, u1, cell[3]]);
    }
    if (tw > 0 && td > 0) {
      const top = V(x, y0 + h + 0.04, z), tr = rings[ST];
      for (let j = 0; j < SEG; j++) this.tri(tr[j], tr[j + 1], top, color, [cell[0], cell[1]], [cu, cell[1]], [cell[0], cv]);
    }
    if (under !== null) {
      this.ref = V(x, y0 + 5, z);
      const cen = V(x, y0 + 0.12, z);
      for (let j = 0; j < SEG; j++) this.tri(fr[j], fr[j + 1], cen, under);
    }
    this.ref = r0;
    return this;
  }
  get triangles() { return this.p.length / 9; }
  build() {
    const p = this.p, n = this.n, cnt = p.length / 3, tris = cnt / 3;
    let anyAuto = false;
    for (let i = 0; i < n.length && !anyAuto; i += 3) if (n[i] === 0 && n[i + 1] === 0 && n[i + 2] === 0) anyAuto = true;
    if (anyAuto) {
      const fn = new Float32Array(tris * 3), fu = new Float32Array(tris * 3);
      for (let t = 0; t < tris; t++) {
        const i = t * 9;
        const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2];
        const bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
        const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz) || 1;
        fn[t * 3] = nx; fn[t * 3 + 1] = ny; fn[t * 3 + 2] = nz;
        fu[t * 3] = nx / l; fu[t * 3 + 1] = ny / l; fu[t * 3 + 2] = nz / l;
      }
      const map = new Map(), lists = new Array(cnt);
      for (let v = 0; v < cnt; v++) {
        const key = Math.round(p[v * 3] * 2000) + '_' + Math.round(p[v * 3 + 1] * 2000) + '_' + Math.round(p[v * 3 + 2] * 2000);
        let l = map.get(key);
        if (!l) map.set(key, l = []);
        l.push((v / 3) | 0);
        lists[v] = l;
      }
      for (let v = 0; v < cnt; v++) {
        const i = v * 3;
        if (n[i] !== 0 || n[i + 1] !== 0 || n[i + 2] !== 0) continue;
        const t = ((v / 3) | 0) * 3, l = lists[v];
        let sx = 0, sy = 0, sz = 0;
        for (let k = 0; k < l.length; k++) {
          const o = l[k] * 3;
          if (fu[o] * fu[t] + fu[o + 1] * fu[t + 1] + fu[o + 2] * fu[t + 2] >= this.cos) { sx += fn[o]; sy += fn[o + 1]; sz += fn[o + 2]; }
        }
        const len = Math.hypot(sx, sy, sz);
        if (len > 0) { n[i] = sx / len; n[i + 1] = sy / len; n[i + 2] = sz / len; } else { n[i] = fu[t]; n[i + 1] = fu[t + 1] || 1; n[i + 2] = fu[t + 2]; }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}
const atlasBuilder = (crease) => new Builder(A.white, crease);

function mesh(geo, material, name) {
  const m = new THREE.Mesh(geo, material);
  if (name) m.name = name;
  return m;
}
function group(name, ...children) {
  const g = new THREE.Group();
  g.name = name;
  for (const c of children) g.add(c);
  return g;
}
/** set shadow flags on every mesh below o */
function shadows(o, cast = true, receive = true) {
  o.traverse((m) => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = receive; } });
  return o;
}
const shade = (hex, k) => _c2.set(hex).multiplyScalar(k).getHex();
const mix = (h0, h1, t) => _c2.set(h0).lerp(_c.set(h1), t).getHex();

// ---------------------------------------------------------------- palm
function frondTexture() {
  return cached('frondTex', () => {
    const W = 256, H = 512, K = 27, SLANT = 0.17;
    const c = makeCanvas(W, H);
    paint(c, 0, 0, W, H, (x, y, o) => {
      const v = 1 - (y + 0.5) / H, sx = (x + 0.5 - W / 2) / (W / 2), dx = Math.abs(sx);
      o[0] = 62; o[1] = 150; o[2] = 54; o[3] = 0;
      // central rib
      const ribW = 0.034 * (1 - v * 0.7);
      if (dx < ribW + 0.012 && v < 0.985) {
        const a = 1 - sstep(ribW, ribW + 0.012, dx), k = 1 - dx / (ribW + 0.012) * 0.25;
        o[0] = 176 * k; o[1] = 192 * k; o[2] = 92 * k; o[3] = 255 * a;
        if (a >= 1) return;
      }
      // leaflets: slanted toward the tip, tapering to points along a leaf-shaped envelope
      const v0 = v - dx * SLANT;
      if (v0 < 0.055) return;
      const env = 0.98 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp01((v0 - 0.03) / 0.97), 0.62))), 0.5) + 0.05 * (1 - v0);
      const e = dx / env;
      if (e >= 1) return;
      const s = v0 * K + (sx < 0 ? 0.5 : 0), id = Math.floor(s), g = Math.abs(s - id - 0.5) * 2;   // 0 leaflet centre .. 1 gap
      const len = 0.86 + 0.14 * hash2(id, sx < 0 ? 1 : 2, 187);
      const el = e / len;
      if (el >= 1) return;
      const thr = 0.94 * Math.pow(1 - Math.pow(el, 1.7), 0.75);
      const a = clamp01((thr - g) * 3.5 + 0.5);
      if (a <= 0) return;
      const tone = 0.9 + 0.2 * hash2(id, sx < 0 ? 3 : 4, 181);
      const k = tone * (1 - 0.3 * g * g) * (g < 0.13 ? 1.13 : 1);
      const t = Math.pow(el, 1.3);
      const al = Math.max(o[3], a * 255);
      o[0] = lerp(28, 122, t) * k; o[1] = lerp(112, 194, t) * k; o[2] = lerp(44, 62, t) * k; o[3] = al;
    });
    return makeTexture(c, false);
  });
}
const PALM_VARIANTS = 6;
function palmGeo(v) {
  return cached('palm:' + v, () => {
    const r = rng(1000 + v * 7919);
    const H = 6.2 + (v / (PALM_VARIANTS - 1)) * 3.2 + r() * 0.5; // 6.2 .. 9.9
    const leanDir = r() * TAU, lean = 0.7 + r() * 1.9;
    const lx = Math.cos(leanDir) * lean, lz = Math.sin(leanDir) * lean;
    const bend = (0.18 + r() * 0.3) * (r() < 0.5 ? -1 : 1);
    const SEG = 11, SIDES = 8;
    const bt = atlasBuilder(80);
    const centre = (t) => {
      const k = Math.pow(t, 1.8), s = Math.sin(t * Math.PI) * bend;
      return V(lx * k - (lz / lean) * s, H * t, lz * k + (lx / lean) * s);
    };
    const radius = (t) => 0.15 + 0.1 * (1 - t) + 0.16 * Math.pow(Math.max(0, 1 - t * 5), 2) + 0.05 * sstep(0.9, 1, t);
    const rings = [];
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG, c = centre(t), c2 = centre(Math.min(1, t + 0.02)), c1 = centre(Math.max(0, t - 0.02));
      // ring perpendicular to the trunk direction
      const tan = c2.sub(c1).normalize(), ex = V(1, 0, 0).addScaledVector(tan, -tan.x).normalize(), ez = V(0, 0, 0).crossVectors(tan, ex);
      const rad = radius(t), ring = [];
      for (let j = 0; j <= SIDES; j++) {
        const a = ((j % SIDES) / SIDES) * TAU;
        ring.push(V(c.x, c.y, c.z).addScaledVector(ex, Math.cos(a) * rad).addScaledVector(ez, -Math.sin(a) * rad));
      }
      rings.push(ring);
    }
    for (let i = 0; i < SEG; i++) {
      bt.ref = centre((i + 0.5) / SEG);
      const tint = mix(0xcfc0aa, 0xffffff, sstep(0, 0.5, (i + 0.5) / SEG));
      for (let j = 0; j < SIDES; j++) {
        bt.quad(rings[i][j], rings[i][j + 1], rings[i + 1][j + 1], rings[i + 1][j], tint, sub(A.bark, j / SIDES, 0, (j + 1) / SIDES, 1));
      }
    }
    bt.ref = null;
    const top = centre(1);
    bt.ball(0.3, top.x, top.y - 0.02, top.z, (n) => _c.set(0x7f9440).multiplyScalar(0.75 + 0.3 * clamp01(n.y * 0.5 + 0.5)), 0, 1.25);
    const nuts = 4, a0 = r() * TAU;
    for (let i = 0; i < nuts; i++) {
      const a = a0 + i * (TAU / nuts) + (r() - 0.5) * 0.5, d = 0.3 + r() * 0.05;
      const base = i === 1 ? 0xa9b540 : i === 3 ? 0x8a6a34 : 0x6b4423;
      bt.add(gSph(6, 4), M(top.x + Math.cos(a) * d, top.y - 0.4 - r() * 0.14, top.z + Math.sin(a) * d, r(), r() * 3, 0, 0.17, 0.2, 0.17),
        (n) => _c.set(base).multiplyScalar(0.7 + 0.45 * clamp01(n.y * 0.6 + 0.5)));
    }
    // crown (local to trunk top): three tiers of arching fronds
    const bf = new Builder(null, 88);
    const nF = 15 + (v % 2);
    const tints = [0xffffff, 0xe4f4cc, 0xd0eabc, 0xf2ffd6];
    for (let k = 0; k < nF; k++) {
      const tier = k % 3;                                                    // 0 young & upright, 1 arching, 2 old & drooping
      const az = k * 2.39996 + (r() - 0.5) * 0.3;
      const e0 = [0.95, 0.5, 0.08][tier] + r() * 0.3;
      const L = [2.7, 3.35, 3.1][tier] + r() * 0.6, droop = [1.5, 1.85, 1.7][tier] + r() * 0.4;
      const dx = Math.cos(az), dz = Math.sin(az);
      const side = V(-dz, 0, dx);
      const N = 6, sp = [], le = [], ri = [];
      let p = V(dx * 0.06, 0.1, dz * 0.06);
      for (let i = 0; i <= N; i++) {
        const ang = e0 - droop * Math.pow(i / N, 1.35);
        if (i > 0) {
          const am = e0 - droop * Math.pow((i - 0.5) / N, 1.35);
          p = V(p.x + dx * Math.cos(am) * L / N, p.y + Math.sin(am) * L / N, p.z + dz * Math.cos(am) * L / N);
        }
        const hw = i === 0 ? 0.36 : 0.68, fold = hw * (0.34 + 0.14 * (i / N));
        const nrm = V(-dx * Math.sin(ang), Math.cos(ang), -dz * Math.sin(ang));
        sp.push(p);
        le.push(V(p.x + side.x * hw - nrm.x * fold, p.y - nrm.y * fold, p.z + side.z * hw - nrm.z * fold));
        ri.push(V(p.x - side.x * hw - nrm.x * fold, p.y - nrm.y * fold, p.z - side.z * hw - nrm.z * fold));
      }
      const tint = shade(tints[k % tints.length], tier === 2 ? 0.86 : 1);
      // wind the top side to face up / away from the trunk
      for (let i = 0; i < N; i++) {
        const v0 = i / N, v1 = (i + 1) / N;
        const ang = e0 - droop * Math.pow((i + 0.5) / N, 1.35);
        bf.ref = V(sp[i].x + dx * Math.sin(ang) * 30, sp[i].y - Math.cos(ang) * 30, sp[i].z + dz * Math.sin(ang) * 30);
        bf.quad(le[i], sp[i], sp[i + 1], le[i + 1], tint, [0.004, v0, 0.5, v1]);
        bf.quad(sp[i], ri[i], ri[i + 1], sp[i + 1], tint, [0.5, v0, 0.996, v1]);
      }
    }
    return { trunk: bt.build(), crown: bf.build(), top, height: H };
  });
}
/**
 * Coconut palm, 6 to 10 m: curved ringed trunk, coconuts, a full crown of arching fronds.
 * 6 shared variants picked by seed. 2 draw calls, about 780 triangles.
 * userData.crown = Object3D holding the fronds (pivot at the trunk top) for sway.
 * @param {number} seed
 */
export function createPalm(seed = 0) {
  const s = uint(seed), g = palmGeo(s % PALM_VARIANTS);
  const trunk = mesh(g.trunk, mat.atlas(), 'palmTrunk');
  const fronds = mesh(g.crown, mat.frond(), 'palmFronds');
  trunk.castShadow = fronds.castShadow = true;
  trunk.receiveShadow = true;
  const crown = new THREE.Group();
  crown.name = 'palmCrown';
  crown.position.copy(g.top);
  crown.add(fronds);
  const palm = group('palm', trunk, crown);
  const r = rng(s * 31 + 7);
  palm.rotation.y = r() * TAU;          // free variety on top of the shared variants
  palm.scale.setScalar(0.94 + r() * 0.12);
  palm.userData.crown = crown;
  palm.userData.height = g.height * palm.scale.y;
  return palm;
}

// ---------------------------------------------------------------- bush
const FLOWERS = [0xff3b4e, 0xff7ab8, 0xffd21e, 0xff8a1e, 0xffffff, 0xe04be0];
function bushGeo(v) {
  return cached('bush:' + v, () => {
    const r = rng(300 + v * 104729);
    const b = new Builder(null, 100);
    const size = 0.6 + (v % 3) * 0.3; // 0.6, 0.9, 1.2 m tall
    const greens = [0x2f9e3f, 0x3fb548, 0x268a3a, 0x58c44a];
    const blobs = [];
    const n = 4 + (v % 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + r(), d = i === 0 ? 0 : size * (0.32 + r() * 0.16);
      const rad = size * (i === 0 ? 0.6 : 0.36 + r() * 0.12);
      const x = Math.cos(a) * d, z = Math.sin(a) * d, y = i === 0 ? size - rad * 0.95 : rad * 0.55;
      blobs.push([x, y, z, rad]);
      const base = greens[i % greens.length], ph = r() * TAU, top = y + rad;
      b.add(gIco(1), M(x, y, z, r() * 3, r() * 3, 0, rad, rad * 0.95, rad),
        (nn, p) => _c.set(base).multiplyScalar(0.5 + 0.34 * clamp01(nn.y * 0.5 + 0.5) + 0.32 * clamp01(p.y / top)),
        null, (p) => p.multiplyScalar(1 + 0.1 * Math.sin(p.x * 5 + ph) * Math.sin(p.y * 4.3 + ph * 2) + 0.07 * Math.sin(p.z * 6 + ph * 3)));
    }
    const fc = FLOWERS[v % FLOWERS.length], fcd = shade(fc, 0.78);
    const nf = 6 + (v % 3);
    for (let i = 0; i < nf; i++) {
      const bl = blobs[i % blobs.length];
      const a = r() * TAU, el = 0.25 + r() * 0.9;
      const d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
      const fr = 0.13 + r() * 0.05;
      const q = new THREE.Quaternion().setFromUnitVectors(_up, d);
      const pos = V(bl[0] + d.x * (bl[3] * 1.0 + 0.03), bl[1] + d.y * (bl[3] * 0.96 + 0.03), bl[2] + d.z * (bl[3] * 1.0 + 0.03));
      const m = new THREE.Matrix4().compose(pos, q, _s.set(1, 1, 1));
      // five-petal hibiscus: star fan facing along d, with a yellow stamen
      const cen = V(0, -0.02, 0).applyMatrix4(m), ring = [], spin = r() * TAU;
      for (let k = 0; k <= 10; k++) {
        const ka = (k % 10) / 10 * TAU + spin, rr = k % 2 ? fr * 0.55 : fr;
        ring.push(V(Math.cos(ka) * rr, k % 2 ? 0.015 : 0.05, Math.sin(ka) * rr).applyMatrix4(m));
      }
      b.ref = V(0, -5, 0).applyMatrix4(m);
      for (let k = 0; k < 10; k++) b.tri(cen, ring[k], ring[k + 1], [fcd, k % 2 ? fcd : fc, k % 2 ? fc : fcd]);
      b.ref = null;
      b.add(gCyl(0.5, 1, 5), new THREE.Matrix4().compose(V(0, 0.04, 0).applyMatrix4(m), q, _s.set(0.022, 0.12, 0.022)), 0xffe04a);
    }
    return b.build();
  });
}
/** Low tropical shrub with hibiscus flowers, 0.6 to 1.2 m. 18 shared variants. 1 draw call. */
export function createBush(seed = 0) {
  const s = uint(seed);
  const m = mesh(bushGeo(s % 18), mat.solid(), 'bush');
  m.castShadow = true; m.receiveShadow = true;
  m.rotation.y = rng(s + 99)() * TAU;
  return m;
}

// ---------------------------------------------------------------- surfboard
const BOARD_N = 6, BOARD_W = 160, BOARD_TW = 1024, BOARD_TH = 512, BOARD_BLANK = [992 / 1024, 0.4, 992 / 1024, 0.6];
const BOARD_RAIL = [0xf6ecd0, 0x20242e, 0x18b8b8, 0xff8a3c, 0xffffff, 0xff4f9a];
function boardTexture() {
  return cached('boardTex', () => {
    const c = makeCanvas(BOARD_TW, BOARD_TH);
    // cx -1..1 across the deck, t 0 tail .. 1 nose, (mx, my) the same in metres
    const designs = [
      (cx, t, mx, my, o) => { // classic stringer
        o[0] = 250; o[1] = 240; o[2] = 212;
        if (Math.abs(cx) < 0.1) { o[0] = 214; o[1] = 48; o[2] = 40; }
        else if (Math.abs(Math.abs(cx) - 0.42) < 0.09) { o[0] = 30; o[1] = 110; o[2] = 200; }
        if (t > 0.72 && t < 0.8) { o[0] = 214; o[1] = 48; o[2] = 40; }
        if (t > 0.82 && t < 0.85) { o[0] = 30; o[1] = 110; o[2] = 200; }
      },
      (cx, t, mx, my, o) => { // flames
        o[0] = 28; o[1] = 30; o[2] = 46;
        const f = 0.42 + 0.16 * Math.sin(cx * 7.5 + 1) + 0.1 * Math.sin(cx * 17) - Math.abs(cx) * 0.12;
        const k = t / Math.max(0.05, f);
        if (k < 1) {
          if (k < 0.45) { o[0] = 255; o[1] = 236; o[2] = 80; } else if (k < 0.78) { o[0] = 255; o[1] = 150; o[2] = 30; } else { o[0] = 232; o[1] = 50; o[2] = 30; }
        }
      },
      (cx, t, mx, my, o) => { // hibiscus
        o[0] = 34; o[1] = 196; o[2] = 200;
        if (Math.abs(cx) < 0.07) { o[0] = o[1] = o[2] = 245; }
        for (const [fx, fy, fr] of [[-0.08, 0.45, 0.1], [0.07, 1.0, 0.11], [-0.06, 1.52, 0.095]]) {
          const dx = mx - fx, dy = my - fy, d = Math.hypot(dx, dy);
          const pet = fr * (0.7 + 0.3 * Math.cos(Math.atan2(dy, dx) * 5));
          if (d < 0.022) { o[0] = 255; o[1] = 224; o[2] = 60; } else if (d < pet) { o[0] = 255; o[1] = d < pet * 0.55 ? 60 : 110; o[2] = 150; }
        }
      },
      (cx, t, mx, my, o) => { // sunset bands
        const bands = [[92, 40, 140], [190, 50, 140], [255, 84, 100], [255, 140, 50], [255, 200, 60], [255, 240, 150]];
        const bnd = bands[Math.min(5, Math.floor(t * 6))];
        o[0] = bnd[0]; o[1] = bnd[1]; o[2] = bnd[2];
        if (Math.hypot(mx, my - 1.0) < 0.11 && t > 0.5) { o[0] = 255; o[1] = 250; o[2] = 230; }
      },
      (cx, t, mx, my, o) => { // rasta chevrons
        const k = wrap(Math.floor((my + Math.abs(mx) * 0.75) / 0.125), 6);
        const cols = [[250, 250, 244], [36, 160, 70], [250, 250, 244], [255, 214, 40], [250, 250, 244], [226, 50, 44]];
        o[0] = cols[k][0]; o[1] = cols[k][1]; o[2] = cols[k][2];
      },
      (cx, t, mx, my, o) => { // pink wave + dots
        o[0] = 255; o[1] = 82; o[2] = 156;
        const w = cx - Math.sin(t * 9) * 0.5;
        if (Math.abs(w) < 0.22) { o[0] = 255; o[1] = 255; o[2] = 255; } else if (Math.abs(w) < 0.34) { o[0] = 60; o[1] = 220; o[2] = 230; }
        else if (Math.hypot(wrap(mx + 0.4, 0.13) - 0.065, wrap(my, 0.13) - 0.065) < 0.022) { o[0] = 255; o[1] = 230; o[2] = 80; }
      },
    ];
    paint(c, 0, 0, BOARD_TW, BOARD_TH, (x, y, o) => {
      const d = Math.floor(x / BOARD_W);
      o[0] = o[1] = o[2] = 255;
      if (d < BOARD_N) {
        const cx = ((x - d * BOARD_W + 0.5) / BOARD_W) * 2 - 1, t = 1 - (y + 0.5) / BOARD_TH;
        designs[d](cx, t, cx * 0.27, t * 2, o);
      }
    });
    return makeTexture(c, false);
  });
}
function boardGeo(design) {
  return cached('board:' + design, () => {
    const b = new Builder(BOARD_BLANK, 115);
    const ts = [-1, -0.97, -0.9, -0.76, -0.56, -0.34, -0.1, 0.14, 0.36, 0.55, 0.7, 0.81, 0.89, 0.945, 0.98, 0.995];
    const W = 0.27;
    const half = (t) => (t >= 0 ? W * Math.pow(Math.max(0, 1 - Math.pow(t, 2.3)), 0.8) : W * Math.max(0.2, Math.pow(1 - Math.pow(-t, 3.2), 0.55)));
    const rocker = (t) => 0.1 * Math.pow(Math.max(0, t - 0.45) / 0.55, 2);
    const u0 = (design * BOARD_W + 3) / BOARD_TW, u1 = (design * BOARD_W + BOARD_W - 3) / BOARD_TW;
    const uvOf = (x, z) => [lerp(u0, u1, clamp01(x / (2 * W) + 0.5)), lerp(2 / BOARD_TH, 1 - 2 / BOARD_TH, z * 0.5 + 0.5)];
    const rail = BOARD_RAIL[design], bot = 0xf4f0e4;
    // closed 8-point cross-section: rounded rails, slightly domed deck (top at y = 0.06)
    const sec = ts.map((t) => {
      const w = Math.max(half(t), 0.012), y = rocker(t);
      return [V(-w, 0.032 + y, t), V(-w * 0.86, 0.054 + y, t), V(0, 0.06 + y, t), V(w * 0.86, 0.054 + y, t), V(w, 0.032 + y, t),
        V(w * 0.84, 0.006 + y, t), V(0, y, t), V(-w * 0.84, 0.006 + y, t)];
    });
    for (let i = 0; i < sec.length - 1; i++) {
      const a = sec[i], c = sec[i + 1];
      b.ref = V(0, 0.03 + (a[6].y + c[6].y) / 2, (ts[i] + ts[i + 1]) / 2);
      for (let j = 0; j < 8; j++) {
        const k = (j + 1) % 8;
        if (j < 4) {
          b.tri(a[j], a[k], c[k], 0xffffff, uvOf(a[j].x, a[j].z), uvOf(a[k].x, a[k].z), uvOf(c[k].x, c[k].z));
          b.tri(a[j], c[k], c[j], 0xffffff, uvOf(a[j].x, a[j].z), uvOf(c[k].x, c[k].z), uvOf(c[j].x, c[j].z));
        } else b.quad(a[j], a[k], c[k], c[j], j === 4 || j === 7 ? rail : bot);
      }
    }
    // tail + nose caps
    for (const s of [sec[0], sec[sec.length - 1]]) {
      const z = s[0].z + (s === sec[0] ? -0.012 : 0.01), cen = V(0, s[6].y + 0.03, z);
      b.ref = V(0, cen.y, 0);
      for (let j = 0; j < 8; j++) b.tri(s[j], s[(j + 1) % 8], cen, rail);
    }
    // fin (below the board, near the tail)
    b.ref = null;
    const f0 = V(0, 0.004, -0.6), f1 = V(0, 0.004, -0.86), f2 = V(0, -0.14, -0.92), f3 = V(0, -0.1, -0.8);
    b.tri2(f0, f1, f3, 0x2a2e3a); b.tri2(f1, f2, f3, 0x2a2e3a);
    return b.build();
  });
}
/**
 * Surfboard, 2 m along Z (nose at +Z), 0.54 m wide, top surface y = 0.06, origin centre bottom.
 * A small fin pokes 0.14 m below y = 0 near the tail. 6 deck designs by seed. 1 draw call.
 */
export function createSurfboard(seed = 0) {
  const m = mesh(boardGeo(uint(seed) % BOARD_N), mat.board(), 'surfboard');
  m.castShadow = true;
  return m;
}
// matrix that leans a board (tail on the ground at pos) against something behind it (-Z of facing)
function leanBoard(x, y, z, facing, lean, roll = 0) {
  return M(x, y, z, 0, facing, 0)
    .multiply(M(0, 0, 0, -lean, 0, roll))
    .multiply(M(0, 0, 0, 0, Math.PI, 0))
    .multiply(M(0, 0, 0, -Math.PI / 2, 0, 0))
    .multiply(M(0, 0, 1));
}

// ---------------------------------------------------------------- hut
const PAINT = [0x1ec8c8, 0xff6f59, 0xffd23f, 0x7fe3b0, 0xff8fc0];
const TRIM = 0xfff8ea, WOOD = 0xffffff, DARKWOOD = 0xb89878;
function hutGeo(layout, ci) {
  return cached(`hut:${layout}:${ci}`, () => {
    const b = atlasBuilder();
    const paintCol = PAINT[ci], accent = PAINT[(ci + 2) % PAINT.length], thatch = 0xffffff;
    const flower = (x, y, z, col, rad = 0.09) => b.ball(rad, x, y, z, (n) => _c.set(col).multiplyScalar(0.8 + 0.25 * clamp01(n.y * 0.5 + 0.5)), -1);
    let boards = null;
    if (layout === 0) {
      // ---- plain hut on stilts with a front porch
      const fy = 0.62;
      for (const [x, z] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 0.6], [1.8, 0.6], [-1.8, 1.85], [1.8, 1.85], [0, -1.8]]) {
        b.cyl(0.09, 0.11, fy, 10, x, 0, z, 0xc8a888, A.wood);
      }
      b.box(4.0, 0.12, 4.0, 0, fy, 0, DARKWOOD, A.planks);
      b.box(4.06, 0.07, 4.06, 0, fy + 0.02, 0, 0xa88868);              // deck edge trim
      const y0 = fy + 0.12, wh = 2.1;
      b.box(3.5, wh, 2.6, 0, y0, -0.6, paintCol, A.planks);                 // cabin z -1.9 .. 0.7
      for (const [x, z] of [[-1.75, 0.7], [1.75, 0.7], [-1.75, -1.9], [1.75, -1.9]]) b.box(0.15, wh, 0.15, x, y0, z, TRIM);
      b.box(3.64, 0.12, 2.74, 0, y0 + wh - 0.06, -0.6, TRIM);
      b.box(3.6, 0.1, 2.7, 0, y0, -0.6, TRIM);                         // skirting
      const zf = 0.7 + 0.015;
      b.rbox(0.97, 1.83, 0.05, -0.775, y0, 0.7, TRIM, 0.02);                  // door + window frames
      b.rbox(1.02, 0.97, 0.05, 0.85, y0 + 0.74, 0.7, TRIM, 0.02);
      b.quad(V(-1.2, y0, zf + 0.02), V(-0.35, y0, zf + 0.02), V(-0.35, y0 + 1.75, zf + 0.02), V(-1.2, y0 + 1.75, zf + 0.02), accent, A.door);
      b.quad(V(0.4, y0 + 0.8, zf + 0.02), V(1.3, y0 + 0.8, zf + 0.02), V(1.3, y0 + 1.65, zf + 0.02), V(0.4, y0 + 1.65, zf + 0.02), TRIM, A.window);
      b.rbox(1.0, 0.16, 0.2, 0.85, y0 + 0.6, 0.82, accent, 0.03);           // flower box
      for (let i = 0; i < 5; i++) {
        flower(0.46 + i * 0.195, y0 + 0.83, 0.83, FLOWERS[(ci + i) % 4]);
        flower(0.55 + i * 0.16, y0 + 0.78, 0.9, 0x3fa848, 0.07);
      }
      for (const sx of [-1, 1]) {                                            // side windows
        const x = sx * 1.765;
        b.quad(V(x, y0 + 0.8, -0.6 + sx * 0.45), V(x, y0 + 0.8, -0.6 - sx * 0.45), V(x, y0 + 1.65, -0.6 - sx * 0.45), V(x, y0 + 1.65, -0.6 + sx * 0.45), TRIM, A.window);
      }
      // porch posts + rails
      for (const x of [-1.85, 1.85]) b.cyl(0.07, 0.07, wh, 10, x, y0, 1.85, 0xffffff, A.bamboo);
      for (const sx of [-1, 1]) {
        b.beam(V(sx * 1.85, y0 + 0.8, 0.7), V(sx * 1.85, y0 + 0.8, 1.85), 0.04, 8, TRIM);
        b.beam(V(sx * 1.85, y0 + 0.4, 0.7), V(sx * 1.85, y0 + 0.4, 1.85), 0.03, 6, TRIM);
        for (let k = 1; k < 4; k++) b.beam(V(sx * 1.85, y0, 0.7 + k * 0.29), V(sx * 1.85, y0 + 0.8, 0.7 + k * 0.29), 0.022, 5, TRIM, null, true);
      }
      b.beam(V(0.0, y0 + 0.8, 1.85), V(1.85, y0 + 0.8, 1.85), 0.04, 8, TRIM);
      b.beam(V(0.0, y0 + 0.4, 1.85), V(1.85, y0 + 0.4, 1.85), 0.03, 6, TRIM);
      for (let k = 1; k < 6; k++) b.beam(V(k * 0.308, y0, 1.85), V(k * 0.308, y0 + 0.8, 1.85), 0.022, 5, TRIM, null, true);
      b.box(0.09, 0.84, 0.09, 0.0, y0, 1.85, TRIM);
      // steps
      b.rbox(1.1, 0.2, 0.4, -0.95, 0.42, 2.0, DARKWOOD, 0.035);
      b.rbox(1.1, 0.2, 0.4, -0.95, 0.16, 2.4, DARKWOOD, 0.035);
      b.box(0.08, 0.36, 0.3, -1.45, 0, 2.4, 0xc8a888); b.box(0.08, 0.36, 0.3, -0.45, 0, 2.4, 0xc8a888);
      // two-tier thatched hip roof
      const ry = y0 + wh;
      b.roof(5.0, 5.0, ry - 0.15, 0.75, 3.2, 3.0, 0, 0, thatch, A.thatch);
      b.roof(3.5, 3.3, ry + 0.5, 1.35, 0.6, 0, 0, 0, 0xf0e0c8, A.thatch, null);
      b.beam(V(-0.42, ry + 1.86, 0), V(0.42, ry + 1.86, 0), 0.08, 8, 0xc8a888, A.wood);
    } else if (layout === 1) {
      // ---- surf shack: thatched roof, striped awning, serving hatch, boards
      b.box(4.2, 0.16, 4.0, 0, 0, 0.1, DARKWOOD, A.planks);
      const y0 = 0.16, wh = 2.3;
      b.box(3.6, wh, 2.8, 0, y0, -0.5, paintCol, A.planks);                 // z -1.9 .. 0.9
      for (const [x, z] of [[-1.8, 0.9], [1.8, 0.9], [-1.8, -1.9], [1.8, -1.9]]) b.box(0.15, wh, 0.15, x, y0, z, TRIM);
      b.box(3.7, 0.1, 2.9, 0, y0, -0.5, TRIM);
      const zf = 0.9 + 0.015;
      b.rbox(0.92, 1.88, 0.05, -1.2, y0, 0.9, TRIM, 0.02);
      b.quad(V(-1.6, y0, zf + 0.02), V(-0.8, y0, zf + 0.02), V(-0.8, y0 + 1.8, zf + 0.02), V(-1.6, y0 + 1.8, zf + 0.02), accent, A.door);
      // serving hatch: dark opening, counter shelf, treats
      b.rbox(2.04, 0.94, 0.05, 0.55, y0 + 0.88, 0.9, TRIM, 0.02);
      b.quad(V(-0.4, y0 + 0.95, zf + 0.02), V(1.5, y0 + 0.95, zf + 0.02), V(1.5, y0 + 1.75, zf + 0.02), V(-0.4, y0 + 1.75, zf + 0.02), 0x2a2030);
      b.rbox(2.1, 0.07, 0.4, 0.55, y0 + 0.9, 1.05, 0xd8b890, 0.025);
      b.ball(0.11, 0.0, y0 + 1.08, 1.08, 0x8a5a2b); b.ball(0.1, 1.1, y0 + 1.07, 1.1, 0xffa020);
      b.cyl(0.07, 0.05, 0.2, 10, 0.6, y0 + 0.97, 1.1, 0xff5a8a);
      // roof (half-hipped so the gable ends stay thatched)
      b.roof(4.7, 4.1, y0 + wh - 0.1, 1.35, 3.6, 0, 0, -0.5, thatch, A.thatch);
      b.beam(V(-1.9, y0 + wh + 1.27, -0.5), V(1.9, y0 + wh + 1.27, -0.5), 0.08, 8, 0xc8a888, A.wood);
      // sign on the gable
      b.rbox(1.9, 0.72, 0.08, 0, y0 + wh + 0.28, 1.6, TRIM, 0.03);
      b.quad(V(-0.95, y0 + wh + 0.22, 1.645), V(0.95, y0 + wh + 0.22, 1.645), V(0.95, y0 + wh + 1.06, 1.645), V(-0.95, y0 + wh + 1.06, 1.645), 0xffffff, sub(A.surf, 0, 0.2, 1, 0.82));
      for (const sx of [-1, 1]) b.beam(V(sx * 0.8, y0 + wh + 0.3, 1.58), V(sx * 0.8, y0 + wh + 0.2, 0.95), 0.03, 6, 0xc8a888, A.wood);
      // striped awning over the hatch
      const ay0 = y0 + 2.05, ay1 = y0 + 1.72, az0 = 0.9, az1 = 2.15, ax0 = -0.7, ax1 = 1.8, ns = 6;
      for (let i = 0; i < ns; i++) {
        const xa = lerp(ax0, ax1, i / ns), xb = lerp(ax0, ax1, (i + 1) / ns), col = i % 2 ? 0xffffff : accent, xm = (xa + xb) / 2;
        b.quad(V(xa, ay1, az1), V(xb, ay1, az1), V(xb, ay0, az0), V(xa, ay0, az0), col, null, true);
        // scalloped valance
        b.quad(V(xa, ay1 - 0.1, az1), V(xb, ay1 - 0.1, az1), V(xb, ay1, az1), V(xa, ay1, az1), col, null, true);
        b.tri2(V(xa, ay1 - 0.1, az1), V(xm, ay1 - 0.2, az1), V(xb, ay1 - 0.1, az1), col);
      }
      b.cyl(0.04, 0.04, ay1 - y0, 8, ax0 + 0.06, y0, az1 - 0.05, 0xffffff, A.bamboo);
      b.cyl(0.04, 0.04, ay1 - y0, 8, ax1 - 0.06, y0, az1 - 0.05, 0xffffff, A.bamboo);
      // board rack on the +X wall, plus boards (separate mesh, board atlas)
      b.beam(V(1.85, 1.35, -1.6), V(1.85, 1.35, 0.6), 0.04, 8, 0xc8a888, A.wood);
      const bb = new Builder(BOARD_BLANK);
      const pick = [ci % BOARD_N, (ci + 2) % BOARD_N, (ci + 3) % BOARD_N, (ci + 5) % BOARD_N];
      bb.add(boardGeo(pick[0]), leanBoard(2.32, 0, -1.3, Math.PI / 2, 0.2, 0.05), null, [0, 0, 1, 1]);
      bb.add(boardGeo(pick[1]), leanBoard(2.36, 0, -0.6, Math.PI / 2, 0.22, -0.04), null, [0, 0, 1, 1]);
      bb.add(boardGeo(pick[2]), leanBoard(2.3, 0, 0.15, Math.PI / 2, 0.19, 0.02), null, [0, 0, 1, 1]);
      bb.add(boardGeo(pick[3]), leanBoard(-2.33, 0, -0.4, -Math.PI / 2, 0.2, 0.03), null, [0, 0, 1, 1]);
      boards = bb.build();
    } else {
      // ---- tiki bar: open sided, counter, stools, big thatched roof
      b.box(4.2, 0.12, 3.6, 0, 0, -0.1, DARKWOOD, A.planks);
      const y0 = 0.12, ph = 2.35;
      for (const [x, z] of [[-1.8, -1.6], [1.8, -1.6], [-1.8, 1.4], [1.8, 1.4]]) {
        b.cyl(0.1, 0.11, ph, 12, x, y0, z, 0xffffff, A.bamboo);
        b.cyl(0.125, 0.125, 0.1, 8, x, y0 + 1.5, z, 0x5a3a20);
      }
      // back wall with shelves and bottles
      b.box(3.6, 1.9, 0.1, 0, y0, -1.6, paintCol, A.planks);
      b.box(3.0, 0.06, 0.28, 0, y0 + 1.15, -1.45, 0xd8b890);
      b.box(3.0, 0.06, 0.28, 0, y0 + 1.6, -1.45, 0xd8b890);
      const bottle = [0x30c060, 0xff5a3c, 0xffd23f, 0x3090ff, 0xff8fc0, 0xa0f0e0, 0xff9a20];
      for (let i = 0; i < 9; i++) {
        const x = -1.3 + i * 0.32, yy = y0 + (i % 2 ? 1.21 : 1.66);
        b.lathe([[0.06, 0], [0.065, 0.14], [0.03, 0.2], [0.026, 0.3]], 6, x, yy, -1.45, bottle[(i + ci) % bottle.length]);
      }
      // U-shaped counter, woven front, wooden top
      b.box(3.4, 1.0, 0.5, 0, y0, 1.15, paintCol, A.weave);
      b.box(0.5, 1.0, 1.9, -1.45, y0, -0.05, paintCol, A.weave);
      b.box(0.5, 1.0, 1.9, 1.45, y0, -0.05, paintCol, A.weave);
      b.rbox(3.7, 0.08, 0.72, 0, y0 + 1.0, 1.18, 0xd8b088, 0.03);
      b.box(0.66, 0.08, 2.0, -1.5, y0 + 1.0, -0.1, 0xd8b088);
      b.box(0.66, 0.08, 2.0, 1.5, y0 + 1.0, -0.1, 0xd8b088);
      b.box(3.4, 0.1, 0.03, 0, y0 + 0.82, 1.41, accent);
      // drinks: coconut, pineapple-ish, cocktail
      b.ball(0.12, -0.9, y0 + 1.19, 1.2, 0x7a4a24); b.beam(V(-0.88, y0 + 1.25, 1.2), V(-0.8, y0 + 1.46, 1.2), 0.012, 5, 0xff4060);
      b.lathe([[0.05, 0], [0.085, 0.07], [0.08, 0.15], [0.05, 0.2]], 8, 0.3, y0 + 1.08, 1.25, 0xffb020);
      b.cyl(0.0, 0.07, 0.16, 6, 0.3, y0 + 1.28, 1.25, 0x30a040);
      b.cyl(0.07, 0.03, 0.16, 10, 1.0, y0 + 1.08, 1.15, 0x40d8e8);
      // stools
      for (const x of [-1.1, 0, 1.1]) {
        b.cyl(0.05, 0.07, 0.7, 8, x, 0, 2.0, 0xffffff, A.bamboo);
        b.lathe([[0.2, 0], [0.245, 0.04], [0.245, 0.09], [0.18, 0.125], [0.001, 0.13]], 10, x, 0.7, 2.0, accent);
        b.cyl(0.16, 0.2, 0.05, 10, x, 0, 2.0, 0x8a6a48);
      }
      // roof
      const ry = y0 + ph;
      b.roof(5.4, 4.8, ry - 0.2, 0.8, 3.4, 2.8, 0, -0.1, thatch, A.thatch);
      b.roof(3.7, 3.1, ry + 0.5, 1.3, 0.9, 0, 0, -0.1, 0xf0e0c8, A.thatch, null);
      b.beam(V(-0.55, ry + 1.8, -0.1), V(0.55, ry + 1.8, -0.1), 0.08, 8, 0xc8a888, A.wood);
      // hanging sign
      b.box(1.7, 0.62, 0.07, 0, ry - 0.95, 1.9, 0x6a4020);
      b.quad(V(-0.85, ry - 1.0, 1.94), V(0.85, ry - 1.0, 1.94), V(0.85, ry - 0.28, 1.94), V(-0.85, ry - 0.28, 1.94), 0xffffff, sub(A.aloha, 0, 0.2, 1, 0.82));
      b.beam(V(-0.7, ry - 0.33, 1.9), V(-0.7, ry + 0.0, 1.9), 0.015, 4, 0xe8d8b0);
      b.beam(V(0.7, ry - 0.33, 1.9), V(0.7, ry + 0.0, 1.9), 0.015, 4, 0xe8d8b0);
      // string of paper lanterns along the front eave
      for (let i = 0; i < 7; i++) {
        const x = -2.1 + i * 0.7;
        if (Math.abs(x) < 1.0) continue;
        b.ball(0.11, x, ry - 0.34, 2.2, FLOWERS[(i + ci) % FLOWERS.length], -1, 1.2);
        b.cyl(0.04, 0.04, 0.04, 6, x, ry - 0.22, 2.2, 0x5a3a20);
      }
    }
    return { main: b.build(), boards };
  });
}
/**
 * Hawaiian beach house, footprint about 4 x 4 m (roof overhang to 5.4 m), door faces +Z.
 * layout = seed % 3: 0 stilt hut with porch, 1 surf shack (awning, boards), 2 tiki bar.
 * paint colour = floor(seed / 3) % 5 (turquoise, coral, yellow, mint, pink).
 * 1 draw call (2 for the surf shack). userData.layout / userData.color.
 */
export function createHut(seed = 0) {
  const s = uint(seed), layout = s % 3, ci = Math.floor(s / 3) % PAINT.length;
  const g = hutGeo(layout, ci);
  const hut = group('hut', mesh(g.main, mat.atlas(), 'hutBody'));
  if (g.boards) hut.add(mesh(g.boards, mat.board(), 'hutBoards'));
  shadows(hut);
  hut.userData.layout = ['hut', 'surfShack', 'tikiBar'][layout];
  hut.userData.color = PAINT[ci];
  return hut;
}

// ---------------------------------------------------------------- tiki statue
function tikiGeo(v) {
  return cached('tiki:' + v, () => {
    const face = v % 3, pal = Math.floor(v / 3) % 2;
    const H = [2.3, 2.9, 2.0][face] + pal * 0.1;
    const wood = [0x9a622e, 0x74421f][pal], dark = shade(wood, 0.55), light = shade(wood, 1.3);
    const accent = [0xff5a3c, 0x20c8c0, 0xffd23f][face], cream = 0xfff2c8;
    const b = new Builder();
    b.rbox(0.95, 0.22, 0.95, 0, 0, 0, 0x8a8078, 0.05);
    const U = H - 0.22 - 0.28, bodyH = U * 0.38, headH = U * 0.62, by = 0.22, hy = by + bodyH;
    b.lathe([[0.4, 0], [0.45, bodyH * 0.3], [0.43, bodyH * 0.7], [0.36, bodyH]], 16, 0, by, 0, wood);
    b.lathe([[0.44, 0], [0.475, 0.045], [0.44, 0.09]], 16, 0, by + bodyH * 0.12, 0, accent);
    for (const sx of [-1, 1]) {                                             // arms folded on belly
      b.rbox(0.19, bodyH * 0.6, 0.24, sx * 0.44, by + bodyH * 0.35, 0.02, light, 0.07);
      b.rbox(0.32, 0.16, 0.18, sx * 0.24, by + bodyH * 0.38, 0.36, light, 0.06);
    }
    b.ball(0.05, 0, by + bodyH * 0.7, 0.41, dark, -1);
    const hw = 0.94, hd = 0.8, fz = hd / 2;
    b.rbox(hw, headH, hd, 0, hy, 0, wood, 0.11);
    b.rbox(hw + 0.05, 0.07, hd + 0.05, 0, hy + headH * 0.5, 0, dark, 0.03); // carved groove band (behind the face parts)
    for (const sx of [-1, 1]) {                                             // ears
      b.rbox(0.16, headH * 0.34, 0.28, sx * (hw / 2 + 0.05), hy + headH * 0.42, 0, light, 0.06);
      b.rbox(0.07, headH * 0.14, 0.11, sx * (hw / 2 + 0.14), hy + headH * 0.46, 0, accent, 0.03);
    }
    const eyeY = hy + headH * 0.64, noseY = hy + headH * 0.36, mouthY = hy + headH * 0.1;
    b.rbox(0.2, headH * 0.26, 0.22, 0, noseY, fz, light, 0.07);
    b.rbox(0.34, 0.12, 0.26, 0, noseY, fz, light, 0.05);
    if (face === 0) { // toothy grin, angry brows
      for (const sx of [-1, 1]) {
        b.rbox(0.46, 0.13, 0.18, sx * 0.24, eyeY + 0.135, fz + 0.06, dark, 0.04, [0, 0, -sx * 0.32]);
        b.discZ(0.14, 0.08, 18, sx * 0.23, eyeY, fz + 0.02, cream);
        b.discZ(0.06, 0.05, 12, sx * 0.2, eyeY - 0.02, fz + 0.07, 0x18100c);
      }
      b.rbox(0.76, headH * 0.21, 0.1, 0, mouthY, fz, 0x2a140c, 0.03);
      for (let i = 0; i < 5; i++) {
        b.rbox(0.115, headH * 0.085, 0.08, -0.28 + i * 0.14, mouthY + headH * 0.115, fz + 0.04, cream, 0.022);
        b.rbox(0.115, headH * 0.085, 0.08, -0.21 + i * 0.14 - (i === 4 ? 0.56 : 0), mouthY, fz + 0.04, cream, 0.022);
      }
    } else if (face === 1) { // surprised, cross-eyed, tongue out
      b.rbox(0.86, 0.12, 0.2, 0, eyeY + 0.26, fz, dark, 0.04);
      for (const sx of [-1, 1]) {
        b.discZ(0.19, 0.08, 20, sx * 0.24, eyeY, fz + 0.02, cream);
        b.discZ(0.2, 0.04, 20, sx * 0.24, eyeY, fz + 0.0, accent);
        b.discZ(0.07, 0.05, 12, sx * 0.16, eyeY - 0.05 * sx, fz + 0.07, 0x18100c);
      }
      b.discZ(0.2, 0.1, 20, 0, mouthY + 0.2, fz, 0x2a140c);
      b.rbox(0.2, 0.36, 0.07, 0, mouthY - 0.1, fz + 0.05, 0xff4a5a, 0.035);
      b.box(0.02, 0.3, 0.02, 0, mouthY - 0.06, fz + 0.08, 0xc02a3a);
    } else { // grumpy underbite with tusks
      b.rbox(0.9, 0.18, 0.24, 0, eyeY + 0.1, fz, dark, 0.05);
      for (const sx of [-1, 1]) {
        b.rbox(0.26, 0.07, 0.08, sx * 0.24, eyeY - 0.02, fz + 0.01, cream, 0.02);
        b.rbox(0.08, 0.07, 0.06, sx * 0.2, eyeY - 0.02, fz + 0.05, 0x18100c, 0.02);
        b.add(gCyl(0, 1, 10), M(sx * 0.3, mouthY + headH * 0.2 + 0.12, fz + 0.12, 0, 0, 0, 0.07, 0.24, 0.07), cream);
      }
      b.rbox(0.6, 0.07, 0.08, 0, mouthY + headH * 0.2, fz, 0x2a140c, 0.02);
      b.rbox(0.88, headH * 0.17, 0.26, 0, mouthY - 0.02, fz, light, 0.06);
    }
    // headdress
    const ty = hy + headH;
    b.rbox(hw + 0.12, 0.1, hd + 0.12, 0, ty, 0, accent, 0.04);
    for (let i = 0; i < 5; i++) {
      b.add(gCyl(0, 1, 8), M(-0.36 + i * 0.18, ty + 0.1 + 0.09, 0, 0, 0, (i - 2) * -0.14, 0.09, 0.18 + (i === 2 ? 0.06 : 0), 0.09), i % 2 ? accent : cream);
    }
    return b.build();
  });
}
/** Carved wooden tiki statue, 2 to 3 m, face toward +Z. 6 variants (3 faces x 2 woods). 1 draw call. */
export function createTiki(seed = 0) {
  return shadows(mesh(tikiGeo(uint(seed) % 6), mat.solid(), 'tiki'));
}

// ---------------------------------------------------------------- torch
/** Bamboo tiki torch, pole 1.7 m + flame (about 2.2 m overall). userData.flame = self-lit flame mesh, origin at its base. 2 draw calls. */
export function createTorch() {
  const g = cached('torch', () => {
    const b = new Builder();
    for (let i = 0; i < 4; i++) {
      b.cyl(0.04, 0.045, 0.37, 10, 0, i * 0.37, 0, i % 2 ? 0xd8c060 : 0xc8b050);
      b.lathe([[0.044, 0], [0.054, 0.015], [0.044, 0.03]], 10, 0, i * 0.37 + 0.35, 0, 0x8a7a30);
    }
    // woven basket bowl with a dark rim
    b.lathe([[0.05, 0], [0.09, 0.1], [0.135, 0.2], [0.155, 0.28], [0.165, 0.3], [0.15, 0.315], [0.1, 0.3]], 14, 0, 1.4, 0,
      (n, p) => _c.set(p.y > 1.67 ? 0x5a3a20 : 0xb08040).multiplyScalar(0.85 + 0.2 * (Math.sin(p.y * 160) > 0 ? 1 : 0)));
    b.cyl(0.1, 0.1, 0.02, 12, 0, 1.69, 0, 0x2a1a10);
    const f = new Builder(null, 180);
    const cy = new THREE.Color(0xffe870), co = new THREE.Color(0xff8a08), cr = new THREE.Color(0xf03a04);
    const fcol = (n, p) => (p.y < 0.2 ? _c.copy(cy).lerp(co, sstep(0.04, 0.2, p.y)) : _c.copy(co).lerp(cr, sstep(0.2, 0.52, p.y)));
    f.lathe([[0, 0], [0.085, 0.035], [0.13, 0.13], [0.118, 0.25], [0.075, 0.39], [0.03, 0.51], [0, 0.6]], 12, 0, 0, 0, fcol);
    f.lathe([[0, 0.02], [0.05, 0.05], [0.07, 0.12], [0.05, 0.24], [0, 0.36]], 8, 0, 0, 0, cy);
    return { pole: b.build(), flame: f.build() };
  });
  const flame = mesh(g.flame, mat.flame(), 'torchFlame');
  flame.position.y = 1.7;
  const pole = mesh(g.pole, mat.solid(), 'torchPole');
  pole.castShadow = true;
  const torch = group('torch', pole, flame);
  torch.userData.flame = flame;
  return torch;
}

// ---------------------------------------------------------------- umbrella
const STRIPES = [[0xff3b4e, 0xffffff], [0x1ea8e8, 0xffffff], [0xffd21e, 0xff7a1e], [0xff7ab8, 0xffffff], [0x20c8a0, 0xfff07a], [0xff6f3c, 0x1ec8c8]];
function umbrellaGeo(v) {
  return cached('umb:' + v, () => {
    const [ca, cb] = STRIPES[v % STRIPES.length], [ta, tb] = STRIPES[(v + 2) % STRIPES.length];
    const b = new Builder(null, 60);
    const tilt = 0.16, top = V(Math.sin(tilt) * 2.3, Math.cos(tilt) * 2.3, 0);
    b.beam(V(0, 0, 0), top, 0.035, 8, 0xf4f0e8);
    // canopy: smooth dome of 8 gores in alternating colours, scalloped rim, darker underside
    const R = 1.45, drop = 0.5, m = M(top.x, top.y, top.z, 0, 0, -tilt), SEG = 16;
    const prof = [[0.36, 0.07], [0.7, 0.3], [1, 1]];
    const rings = prof.map(([rr, dd], k) => {
      const ring = [];
      for (let i = 0; i <= SEG; i++) {
        const a = (i % SEG) / SEG * TAU, lift = k === 2 && i % 2 ? 0.07 : 0;
        ring.push(V(Math.cos(a) * R * rr, -drop * dd + lift, Math.sin(a) * R * rr).applyMatrix4(m));
      }
      return ring;
    });
    const apex = V(0, 0.05, 0).applyMatrix4(m), rim = rings[2];
    const gore = (i) => ((i >> 1) % 2 ? cb : ca);
    for (const underSide of [false, true]) {
      b.ref = V(0, underSide ? 4 : -4, 0).applyMatrix4(m);
      const k = underSide ? 0.66 : 1;
      for (let i = 0; i < SEG; i++) {
        const col = shade(gore(i), k);
        b.tri(apex, rings[0][i], rings[0][i + 1], col);
        for (let j = 0; j < 2; j++) b.quad(rings[j][i], rings[j][i + 1], rings[j + 1][i + 1], rings[j + 1][i], col);
      }
    }
    b.ref = null;
    for (let i = 0; i < SEG; i++) {                                           // little valance flap
      const d0 = rim[i].clone().add(V(0, -0.13, 0)), d1 = rim[i + 1].clone().add(V(0, -0.13, 0));
      b.quad(rim[i], rim[i + 1], d1, d0, (i >> 1) % 2 ? ca : cb, null, true);
    }
    for (let i = 0; i < SEG; i += 2) b.beam(top.clone().add(V(0, -0.12, 0)), rim[i], 0.012, 4, 0xe8e4dc, null, true);   // ribs
    b.ball(0.07, apex.x, apex.y + 0.05, apex.z, 0xffd21e);
    // towel
    for (let i = 0; i < 6; i++) b.box(0.85, 0.03, 0.3, 1.45, 0, -0.75 + i * 0.3 + 0.0, i % 2 ? tb : ta);
    b.rbox(0.42, 0.11, 0.3, 1.45, 0.03, -0.72, 0xffffff, 0.05);              // pillow
    // deck chair at -X
    const cx = -1.25, cz = 0.3, wd = 0.32, wc = 0xf0e4c8;
    for (const sx of [-1, 1]) {
      b.beam(V(cx + sx * wd, 0, cz + 0.55), V(cx + sx * wd, 0.98, cz - 0.5), 0.03, 8, wc);
      b.beam(V(cx + sx * wd, 0, cz - 0.35), V(cx + sx * wd, 0.5, cz + 0.62), 0.03, 8, wc);
    }
    b.beam(V(cx - wd, 0.98, cz - 0.5), V(cx + wd, 0.98, cz - 0.5), 0.03, 8, wc);
    b.beam(V(cx - wd, 0.5, cz + 0.62), V(cx + wd, 0.5, cz + 0.62), 0.03, 8, wc);
    const fab = [[0.96, -0.48], [0.6, -0.2], [0.34, 0.1], [0.36, 0.38], [0.5, 0.6]];   // sagging canvas sling
    for (let s = 0; s < 3; s++) {
      const x0 = cx - wd + 0.03 + s * (2 * wd - 0.06) / 3, x1 = x0 + (2 * wd - 0.06) / 3, col = s === 1 ? cb : ca;
      for (let i = 0; i < fab.length - 1; i++) {
        b.quad(V(x0, fab[i + 1][0], cz + fab[i + 1][1]), V(x1, fab[i + 1][0], cz + fab[i + 1][1]), V(x1, fab[i][0], cz + fab[i][1]), V(x0, fab[i][0], cz + fab[i][1]), col, null, true);
      }
    }
    // beach ball
    b.add(gSph(12, 8), M(0.75, 0.2, 0.95, 0.5, 0, 0.3, 0.2), (n, p, c) => {
      const d = V(c.x - 0.75, c.y - 0.2, c.z - 0.95).applyEuler(new THREE.Euler(-0.5, 0, -0.3, 'ZYX'));
      return Math.floor((Math.atan2(d.z, d.x) + Math.PI) / TAU * 6 - 1e-6) % 2 ? 0xffffff : ca;
    });
    return b.build();
  });
}
/** Striped beach umbrella (2.3 m) with towel (+X), deck chair (-X) and a beach ball. 6 colourways. 1 draw call. */
export function createUmbrella(seed = 0) {
  return shadows(mesh(umbrellaGeo(uint(seed) % STRIPES.length), mat.solid(), 'umbrella'));
}

// ---------------------------------------------------------------- rock
const ROCK_VARIANTS = 8;
function rockGeo(v) {
  return cached('rock:' + v, () => {
    const r = rng(500 + v * 15485863);
    const size = 0.5 + (v / (ROCK_VARIANTS - 1)) * 1.5;                      // largest dimension 0.5 .. 2 m
    const ph = [r() * TAU, r() * TAU, r() * TAU, r() * TAU, r() * TAU, r() * TAU];
    const sx = 0.5 * size, sz = sx * (0.6 + r() * 0.35), sy = sx * (0.5 + r() * 0.4);
    const tone = 0.95 + r() * 0.35, warm = r();
    const b = new Builder(null, 62);
    const warp = (p) => {
      let k = 1 + 0.2 * Math.sin(p.x * 3.1 + ph[0]) * Math.sin(p.z * 2.7 + ph[1]) + 0.16 * Math.sin(p.y * 4.3 + ph[2]) + 0.1 * Math.sin(p.x * 6.1 + p.z * 5.3 + ph[3]);
      // a few chiselled planes keep it reading as rock rather than a blob
      for (let i = 0; i < 3; i++) {
        const a = ph[i + 3] + i * 2.1, nx = Math.cos(a) * 0.8, nz = Math.sin(a) * 0.8, ny = 0.6;
        const d = (p.x * nx + p.y * ny + p.z * nz) * k;
        if (d > 0.78) k *= 0.78 / d;
      }
      p.multiplyScalar(k);
      if (p.y < -0.45) p.y = -0.45;
    };
    b.add(gIco(3), M(0, sy * 0.4, 0, 0, r() * TAU, 0, sx, sy, sz), (n, p) => {
      let k = tone * (0.72 + 0.62 * clamp01(n.y * 0.6 + 0.45));
      k *= 0.62 + 0.38 * sstep(-sy * 0.1, sy * 0.45, p.y);                   // grounded, darker base
      return _c.setRGB(k * 1.16, k * lerp(1.1, 1.04, warm), k * lerp(1.06, 0.88, warm));
    }, null, warp);
    const g = b.build(), P = g.attributes.position, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i) * 0.55 + P.getY(i) * 0.3, P.getZ(i) * 0.55 + P.getY(i) * 0.3);
    return g;
  });
}
/** Beach / sea rock, 0.5 to 2 m across by seed (8 variants), slightly sunk into the ground. 320 triangles, 1 draw call. */
export function createRock(seed = 0) {
  const s = uint(seed);
  const m = mesh(rockGeo(s % ROCK_VARIANTS), mat.rock(), 'rock');
  m.castShadow = true; m.receiveShadow = true;
  m.rotation.y = rng(s + 5)() * TAU;
  return m;
}

// ---------------------------------------------------------------- bridge
/**
 * Wooden plank bridge section along Z, centred on the origin, deck top at y = 0.
 * Deck is `width` wide and stays clear: posts and ropes sit just outside it (overall width + 0.3).
 * Rope rails 0.9 m, pilings 5.2 m down at both ends. Tiles end to end. 1 draw call.
 */
export function createBridgeSegment(length = 8, width = 3.2) {
  const L = Math.max(1, +length || 8), W = Math.max(1, +width || 3.2);
  const geo = cached(`bridge:${L}:${W}`, () => {
    const b = new Builder();
    const hw = W / 2, hl = L / 2, th = 0.14;
    const vrep = Math.max(1, Math.round(L / 1.6));
    const inPlank = [0.08, 0.04, 0.92, 0.2];
    b.quad(V(-hw, 0, hl), V(hw, 0, hl), V(hw, 0, -hl), V(-hw, 0, -hl), 0xffffff, [0, 0, 1, vrep]);
    b.quad(V(-hw, -th, -hl), V(hw, -th, -hl), V(hw, -th, hl), V(-hw, -th, hl), 0xb8a080, [0, 0, 1, vrep]);
    b.quad(V(hw, -th, hl), V(hw, -th, -hl), V(hw, 0, -hl), V(hw, 0, hl), 0xd0b890, [0, 0.0, vrep * 0.25, 0.02]);
    b.quad(V(-hw, -th, -hl), V(-hw, -th, hl), V(-hw, 0, hl), V(-hw, 0, -hl), 0xd0b890, [0, 0.0, vrep * 0.25, 0.02]);
    // stringers
    for (const sx of [-1, 1]) b.box(0.18, 0.22, L, sx * (hw - 0.45), -th - 0.22, 0, 0xc8b088, inPlank);
    // posts + ropes
    const n = Math.max(1, Math.round(L / 2.6)), span = L / n, px = hw + 0.08;
    const ropeCol = 0xfff0c8, ropeUV = [0.3, 0.06, 0.6, 0.16], PIECES = 6;
    for (const sx of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const z = -hl + (i + 0.5) * span;
        b.cyl(0.068, 0.078, 1.3, 10, sx * px, -0.36, z, 0xe8d0a8, [0.1, 0.3, 0.3, 0.7]);
        b.cyl(0.1, 0.1, 0.06, 10, sx * px, 0.94, z, 0xc8b088, inPlank);
        for (const y of [0.86, 0.46]) b.cyl(0.084, 0.084, 0.07, 8, sx * px, y - 0.035, z, ropeCol, ropeUV, true);   // rope lashings
      }
      for (const [yPost, sag, rad] of [[0.86, 0.16, 0.028], [0.46, 0.1, 0.022]]) {
        let prev = null;
        for (let k = 0; k <= n * PIECES; k++) {
          const z = -hl + (k / PIECES) * span;
          const f = (k / PIECES) % 1, d = Math.abs(f - 0.5) * 2;
          const p = V(sx * px, yPost - sag * (1 - (1 - d) * (1 - d)), z);
          if (prev) b.beam(prev, p, rad, 5, ropeCol, ropeUV, true);
          prev = p;
        }
      }
    }
    // pilings + cap beams at both ends (inset so neighbouring segments do not coincide)
    for (const sz of [-1, 1]) {
      const z = sz * Math.max(0, hl - 0.3);
      b.box(W + 0.36, 0.2, 0.24, 0, -th - 0.42, z, 0xc8b088, inPlank);
      for (const sx of [-1, 1]) {
        b.add(gCyl(1, 1, 10), M(sx * (hw - 0.2), -th - 2.55, z, 0, 0, 0, 0.14, 5.1, 0.14), 0xb8a080, [0, 0, 1, 3]);
      }
      b.beam(V(-(hw - 0.2), -0.7, z), V(hw - 0.2, -2.6, z), 0.05, 6, 0xb8a080, inPlank, true);
    }
    return b.build();
  });
  const m = mesh(geo, mat.plank(), 'bridgeSegment');
  m.castShadow = true; m.receiveShadow = true;
  m.userData.length = L; m.userData.width = W;
  return m;
}

// ---------------------------------------------------------------- start gate
function bannerTexture() {
  return cached('bannerTex', () => {
    const K = 4, TW = 256 * K, TH = 64 * K;
    const c = makeCanvas(TW, TH);
    const ctx = paint(c, 0, 0, TW, TH, (px, py, o) => {
      const x = (px + 0.5) / K, y = (py + 0.5) / K;
      if (y >= 48) { const v = ((Math.floor(x / 8) + Math.floor(y / 8)) & 1) ? 250 : 20; o[0] = o[1] = o[2] = v; return; }
      const t = y / 47;
      o[0] = 255; o[1] = lerp(226, 120, t); o[2] = lerp(60, 30, t);
      const ray = Math.floor((Math.atan2(y - 52, x - 128) + Math.PI) / Math.PI * 22) & 1;
      if (ray) { o[1] += 16; o[2] += 20; }
      if (x < 3 || x > 253 || y < 3 || y > 45) { o[0] = 255; o[1] = 255; o[2] = 255; }
      if (x < 1.25 || x > 254.75 || y < 1.25 || y > 46.75) { o[0] = 200; o[1] = 40; o[2] = 60; }
      for (const [fx, fy, fr, col] of [[20, 24, 11, [255, 150, 20]], [236, 24, 11, [255, 60, 90]]]) {
        const d = Math.hypot(x - fx, y - fy);
        if (d < fr) {
          const hl = Math.max(0, 1 - Math.hypot(x - fx + 3.5, y - fy + 3.5) / 7);          // soft highlight
          const k = (d < fr - 1.2 ? 1 : 0.62) * (1 - 0.25 * sstep(0.3, 1, d / fr)) + hl * 0.3;
          o[0] = Math.min(255, col[0] * k + hl * 60); o[1] = Math.min(255, col[1] * k + hl * 60); o[2] = Math.min(255, col[2] * k + hl * 60);
        }
        const lx = x - fx - 3, ly = y - fy + fr + 0.5;                                      // leaf
        if ((lx * lx) / 20 + (ly * ly) / 5 + lx * ly * 0.12 < 1) { o[0] = 40; o[1] = 170; o[2] = 60; }
      }
    });
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `italic 900 ${31 * K}px Impact, "Arial Black", sans-serif`;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6 * K; ctx.strokeStyle = '#8a1030'; ctx.strokeText('FRUIT RUSH', 129 * K, 27 * K);
    ctx.lineWidth = 3 * K; ctx.strokeStyle = '#d0203a'; ctx.strokeText('FRUIT RUSH', 128 * K, 26 * K);
    ctx.fillStyle = '#ffffff'; ctx.fillText('FRUIT RUSH', 128 * K, 25 * K);
    return makeTexture(c, false);
  });
}
/**
 * Start / finish arch across X, opening `width` m between the pillars, 4.5 m clearance
 * (pennants hang down to 4.5), 6 m to the top of the title board / pillar caps. Text reads from both sides.
 * 2 draw calls.
 */
export function createStartGate(width = 10) {
  const W = Math.max(3, +width || 10);
  const g = cached('gate:' + W, () => {
    const b = atlasBuilder();
    const px = W / 2 + 0.42, PH = 5.3;
    for (const sx of [-1, 1]) {
      const x = sx * px;
      b.rbox(1.0, 0.3, 1.0, x, 0, 0, 0xb0a498, 0.07);
      for (let k = 0; k < 3; k++) {
        const a = k / 3 * TAU + 0.5, ox = Math.cos(a) * 0.17, oz = Math.sin(a) * 0.17;
        for (let j = 0; j < 3; j++) b.cyl(0.17, 0.17, (PH - 0.3) / 3, 12, x + ox, 0.3 + j * (PH - 0.3) / 3, oz, 0xffffff, sub(A.bamboo, 0, 0, 0.5, 1), true);
      }
      for (const y of [1.2, 2.9, 4.4]) b.lathe([[0.35, 0], [0.385, 0.035], [0.385, 0.105], [0.35, 0.14]], 16, x, y, 0, 0x6a3a1a);
      // tiki mask cap
      b.rbox(0.8, 0.7, 0.6, x, PH - 0.35, 0, 0x9a622e, 0.09);
      for (const fz of [-1, 1]) {
        for (const ex of [-1, 1]) {
          b.discZ(0.1, 0.07, 14, x + ex * 0.2, PH + 0.07, fz * 0.3, 0xfff2c8);
          b.discZ(0.04, 0.09, 10, x + ex * 0.19, PH + 0.06, fz * 0.3, 0x18100c);
        }
        b.rbox(0.5, 0.12, 0.08, x, PH - 0.27, fz * 0.3, 0xff5a3c, 0.03);
        b.rbox(0.14, 0.2, 0.12, x, PH - 0.16, fz * 0.3, 0xc8864a, 0.04);
      }
      b.add(gCyl(0, 1, 12), M(x, PH + 0.55, 0, 0, 0, 0, 0.52, 0.42, 0.42), 0xffffff, A.thatch);
    }
    // beam + boards (bodies in the atlas mesh, faces in the banner mesh)
    const bandY = 4.75, bandH = 0.3, len = 2 * px - 0.5;
    b.box(len, bandH, 0.12, 0, bandY, 0, 0x4a2c16);
    const bw = Math.min(4.6, W * 0.95), bh = bw * 48 / 256, by = bandY + bandH;
    b.box(bw + 0.16, bh + 0.08, 0.1, 0, by, 0, 0x6a3a1a);
    // pennants under the beam (down to y = 4.5)
    const cols = [0xff3b4e, 0xffd21e, 0x1ec8c8, 0xffffff, 0xff7ab8, 0x58c44a];
    const nf = Math.max(4, Math.round(len / 0.42)), fw = len / nf;
    for (let i = 0; i < nf; i++) {
      const x0 = -len / 2 + i * fw;
      b.tri2(V(x0 + 0.03, bandY, 0), V(x0 + fw - 0.03, bandY, 0), V(x0 + fw / 2, 4.5, 0), cols[i % cols.length]);
    }
    const f = new Builder();
    const np = Math.max(1, Math.round(len / bandH)), pw = len / np, ck = [0, 0.01, 16 / 256, 0.24];
    for (let i = 0; i < np; i++) {
      const x0 = -len / 2 + i * pw, x1 = x0 + pw;
      f.quad(V(x0, bandY, 0.065), V(x1, bandY, 0.065), V(x1, bandY + bandH, 0.065), V(x0, bandY + bandH, 0.065), 0xffffff, ck);
      f.quad(V(x1, bandY, -0.065), V(x0, bandY, -0.065), V(x0, bandY + bandH, -0.065), V(x1, bandY + bandH, -0.065), 0xffffff, ck);
    }
    const tr = [0.002, 0.26, 0.998, 0.995], y1 = by + 0.04 + bh, y0 = by + 0.04;
    f.quad(V(-bw / 2, y0, 0.056), V(bw / 2, y0, 0.056), V(bw / 2, y1, 0.056), V(-bw / 2, y1, 0.056), 0xffffff, tr);
    f.quad(V(bw / 2, y0, -0.056), V(-bw / 2, y0, -0.056), V(-bw / 2, y1, -0.056), V(bw / 2, y1, -0.056), 0xffffff, tr);
    return { frame: b.build(), banner: f.build() };
  });
  const bannerMat = cached('m:banner', () => std({ map: bannerTexture(), roughness: 0.6 }));
  const gate = shadows(group('startGate', mesh(g.frame, mat.atlas(), 'gateFrame'), mesh(g.banner, bannerMat, 'gateBanner')));
  gate.userData.width = W;
  gate.userData.clearance = 4.5;
  return gate;
}

// ---------------------------------------------------------------- arrow sign
/** Trackside chevron board 2.5 x 1.2 m on two posts (top at 2.0 m), facing +Z. dir -1 = left, 1 = right. 1 draw call. */
export function createArrowSign(dir = 1) {
  const d = dir < 0 ? -1 : 1;
  const geo = cached('arrow:' + d, () => {
    const b = new Builder();
    for (const x of [-1.0, 1.0]) b.cyl(0.055, 0.06, 2.0, 10, x, 0, -0.085, 0xe8e0d0);
    b.rbox(2.6, 1.3, 0.05, 0, 0.75, -0.02, 0xb01818, 0.024);
    b.rbox(2.5, 1.2, 0.06, 0, 0.8, 0, 0xffd21e, 0.02);
    b.ref = V(0, 1.4, -10);
    const yT = 1.9, yB = 0.9, yM = 1.4, tw = 0.3, k = 0.4, z = 0.034;
    for (let i = 0; i < 3; i++) {
      const x0 = -1.1 + i * 0.76;
      const P = (x, y) => V(x * d, y, z);
      b.quad(P(x0, yT), P(x0 + tw, yT), P(x0 + tw + k, yM), P(x0 + k, yM), 0xe81e1e);
      b.quad(P(x0 + k, yM), P(x0 + tw + k, yM), P(x0 + tw, yB), P(x0, yB), 0xc01010);
    }
    return b.build();
  });
  const m = mesh(geo, mat.solid(), 'arrowSign');
  m.castShadow = true; m.receiveShadow = true;
  m.userData.dir = d;
  return m;
}

// ---------------------------------------------------------------- pickup
/** Golden star-fruit tiki coin, 0.9 m, origin at its centre, faces +/-Z (spin it about Y). Self-lit. 1 draw call. */
export function createPickup() {
  const geo = cached('pickup', () => {
    const b = new Builder(null, 30);
    const toZ = M(0, 0, 0, Math.PI / 2, 0, 0);
    // bevelled rim + raised inner disc
    b.lathe([[0, -0.065], [0.405, -0.065], [0.438, -0.05], [0.45, -0.02], [0.45, 0.02], [0.438, 0.05], [0.405, 0.065], [0, 0.065]], 28, 0, 0, 0,
      (n) => (Math.abs(n.z) > 0.6 ? 0xffc21a : 0xe08a00), toZ);
    b.lathe([[0, -0.085], [0.345, -0.085], [0.37, -0.066], [0.37, 0.066], [0.345, 0.085], [0, 0.085]], 28, 0, 0, 0,
      (n) => (Math.abs(n.z) > 0.6 ? 0xffd84a : 0xffa800), toZ);
    for (const s of [-1, 1]) {
      const apex = V(0, 0, s * 0.17), pts = [];
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * TAU + Math.PI / 2, r = i % 2 ? 0.13 : 0.31;
        pts.push(V(Math.cos(a) * r, Math.sin(a) * r, s * 0.088));
      }
      b.ref = V(0, 0, 0);
      for (let i = 0; i < 10; i++) b.tri(apex, pts[i], pts[(i + 1) % 10], i % 2 ? 0xfff8c0 : 0xffb400);
      b.ref = null;
    }
    return b.build();
  });
  return mesh(geo, mat.glow(), 'pickup');
}

// ---------------------------------------------------------------- boat
function boatGeo(v) {
  return cached('boat:' + v, () => {
    const [ca, cb] = STRIPES[v % STRIPES.length];
    const hullCol = [0xfff4e0, 0x1ec8c8, 0xff6f59, 0xffd23f, 0x7a4a24, 0xfff4e0][v % 6];
    const b = new Builder(null, 50);
    const ts = [-1, -0.96, -0.86, -0.7, -0.5, -0.25, 0, 0.25, 0.5, 0.7, 0.86, 0.96, 1];
    const HL = 2.5;
    const sec = ts.map((t) => {
      const a = Math.abs(t);
      const w = 0.46 * Math.pow(1 - Math.pow(a, 2.4), 0.7) + 0.02;
      const dpt = 0.3 * (1 - Math.pow(a, 3)) + 0.02, sheer = 0.32 + 0.4 * Math.pow(a, 2.6);
      const z = t * HL;
      return [V(-w, sheer, z), V(-w * 0.99, sheer - 0.12, z), V(-w * 0.9, (sheer - 0.12) * 0.45 - dpt * 0.25, z), V(-w * 0.62, -dpt * 0.72, z), V(0, -dpt, z),
        V(w * 0.62, -dpt * 0.72, z), V(w * 0.9, (sheer - 0.12) * 0.45 - dpt * 0.25, z), V(w * 0.99, sheer - 0.12, z), V(w, sheer, z)];
    });
    for (let i = 0; i < sec.length - 1; i++) {
      const s0 = sec[i], s1 = sec[i + 1];
      b.ref = V(0, 0.1, (ts[i] + ts[i + 1]) / 2 * HL);
      for (let j = 0; j < 8; j++) b.quad(s0[j], s1[j], s1[j + 1], s0[j + 1], j === 0 || j === 7 ? ca : hullCol);
      b.ref = V(0, -5, 0);
      const d0 = 0.1, a = V(s0[0].x * 0.9, s0[0].y - d0, s0[0].z), c = V(s0[8].x * 0.9, s0[8].y - d0, s0[8].z);
      const a1 = V(s1[0].x * 0.9, s1[0].y - d0, s1[0].z), c1 = V(s1[8].x * 0.9, s1[8].y - d0, s1[8].z);
      b.quad(a, c, c1, a1, 0xc89a64);
      b.quad(s0[0], a, a1, s1[0], 0x8a6238); b.quad(s0[8], c, c1, s1[8], 0x8a6238);
    }
    b.ref = null;
    for (const z of [-0.9, 0.9]) b.rbox(0.8, 0.05, 0.22, 0, 0.24, z, 0xe8d0a0, 0.02);       // seats
    // outrigger
    const ax = 1.7;
    b.add(gCyl(1, 1, 10), M(ax, 0.05, 0, Math.PI / 2, 0, 0, 0.14, 3.4, 0.14), hullCol, null, (p) => { const k = 1 - Math.pow(Math.abs(p.y) * 2, 3) * 0.7; p.x *= k; p.z *= k; });
    for (const z of [-0.95, 0.95]) {
      b.beam(V(-0.42, 0.42, z), V(ax, 0.3, z), 0.045, 8, 0xc8a070);
      b.beam(V(ax, 0.3, z), V(ax, 0.1, z), 0.04, 8, 0xc8a070);
    }
    // mast + crab-claw sail (in the YZ plane, slightly bellied to +X)
    const mz = 0.45;
    b.beam(V(0, 0.2, mz), V(0, 4.3, mz - 0.25), 0.05, 8, 0xc8a070);
    const tack = V(0, 0.95, mz - 0.03), head = V(0, 4.2, mz - 0.26), clew = V(0.0, 1.15, -2.3);
    b.beam(tack, clew, 0.035, 6, 0xc8a070);
    const NB = 10, NC = 4;
    const belly = (f) => 0.28 * Math.sin(Math.PI * Math.min(1, f + 0.15));
    const sailPt = (f, g) => {
      const m0 = tack.clone().lerp(head, f), l0 = clew.clone().lerp(head, f);
      l0.x += belly(f) * (1 - f);
      const p = m0.lerp(l0, g);
      p.x += belly(f) * 0.8 * Math.sin(g * Math.PI) * (1 - f * 0.6);
      return p;
    };
    for (let i = 0; i < NB; i++) {
      const col = (i >> 1) % 2 ? cb : ca;
      for (let j = 0; j < NC; j++) {
        b.quad(sailPt(i / NB, j / NC), sailPt(i / NB, (j + 1) / NC), sailPt((i + 1) / NB, (j + 1) / NC), sailPt((i + 1) / NB, j / NC), col, null, true);
      }
    }
    b.tri2(V(0, 4.3, mz - 0.25), V(0, 4.75, mz - 0.27), V(0, 4.5, mz - 0.85), 0xff3b4e);
    b.beam(V(0, 4.2, mz - 0.25), V(0, 4.78, mz - 0.27), 0.02, 5, 0xc8a070);
    return b.build();
  });
}
/** Outrigger sailing canoe, 5 m along Z (bow +Z), float at +X, sail to 4.8 m, origin at waterline. 6 colourways. 1 draw call. */
export function createBoat(seed = 0) {
  const m = mesh(boatGeo(uint(seed) % 6), cached('m:boat', () => std({ roughness: 0.6, side: THREE.DoubleSide })), 'boat');
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- buoy
/** Red-white channel buoy, 2 m above the waterline (origin), 0.45 m below. 1 draw call. */
export function createBuoy() {
  const geo = cached('buoy', () => {
    const b = new Builder(), R = 0xe82020, Wh = 0xffffff;
    b.lathe([[0.3, -0.45], [0.46, -0.4], [0.58, -0.15], [0.6, 0], [0.6, 0.24], [0.57, 0.3]], 18, 0, 0, 0, R);
    b.lathe([[0.57, 0.3], [0.48, 0.42], [0.3, 0.66], [0.22, 0.8]], 18, 0, 0, 0, Wh);
    for (let i = 0; i < 3; i++) b.cyl(0.19, 0.19, 0.3, 14, 0, 0.8 + i * 0.3, 0, i % 2 ? Wh : R);
    b.lathe([[0.2, 0], [0.26, 0.012], [0.26, 0.04], [0.2, 0.052]], 14, 0, 1.7, 0, 0x404850);
    b.ball(0.13, 0, 1.87, 0, 0xfff07a, 1);
    return b.build();
  });
  const m = mesh(geo, mat.gloss(), 'buoy');
  m.castShadow = true;
  return m;
}

// ---------------------------------------------------------------- seagull
/**
 * Tiny gull facing +Z, wingspan 1.3 m, origin at body centre.
 * userData.wingL (+X side) / userData.wingR (-X side): wing meshes pivoting at the shoulder,
 * flap with rotation.z (wingL positive = up, wingR negative = up). 3 draw calls.
 */
export function createSeagull() {
  const g = cached('gull', () => {
    const b = new Builder();
    const body = (n) => _c.set(0xdfe6ee).lerp(_c2.set(0xffffff), clamp01(n.y * 0.8 + 0.6));
    b.add(gSph(10, 8), M(0, 0, 0, 0, 0, 0, 0.1, 0.085, 0.27), body);
    b.add(gSph(10, 8), M(0, 0.06, 0.25, 0, 0, 0, 0.065, 0.06, 0.08), 0xffffff);
    b.add(gCyl(0, 1, 8), M(0, 0.05, 0.35, Math.PI / 2, 0, 0, 0.025, 0.09, 0.025), 0xffb020);
    b.ball(0.012, 0.045, 0.08, 0.29, 0x101010, -1); b.ball(0.012, -0.045, 0.08, 0.29, 0x101010, -1);
    b.tri2(V(0, 0.01, -0.2), V(0.08, 0.02, -0.4), V(-0.08, 0.02, -0.4), 0xc8d0d8);
    const wing = (s) => {
      const w = new Builder(null, 80);
      // arched wing: 4 spans, leading edge slightly swept, dark tips
      const xs = [0, 0.16, 0.34, 0.5, 0.62], lead = [0.1, 0.12, 0.11, 0.06, -0.06], trail = [-0.1, -0.09, -0.07, -0.07, -0.07], ys = [0, 0.025, 0.03, 0.018, 0];
      for (let i = 0; i < 4; i++) {
        const c0 = i >= 2 ? (i === 3 ? 0x4a5058 : 0x9aa2aa) : 0xf4f6f8;
        w.quad(V(s * xs[i], ys[i], lead[i]), V(s * xs[i], ys[i], trail[i]), V(s * xs[i + 1], ys[i + 1], trail[i + 1]), V(s * xs[i + 1], ys[i + 1], lead[i + 1]), c0, null, true);
      }
      return w.build();
    };
    return { body: b.build(), l: wing(1), r: wing(-1) };
  });
  const wingL = mesh(g.l, mat.solid(), 'wingL'), wingR = mesh(g.r, mat.solid(), 'wingR');
  wingL.position.set(0.06, 0.03, 0.02); wingR.position.set(-0.06, 0.03, 0.02);
  const gull = group('seagull', mesh(g.body, mat.solid(), 'gullBody'), wingL, wingR);
  gull.userData.wingL = wingL; gull.userData.wingR = wingR;
  return gull;
}

// ---------------------------------------------------------------- volcano
/**
 * Backdrop volcano: base radius about 70 m, 45 m tall, jungle green fading to dark rock,
 * crater with a self-lit glowing lava rim and pool. Origin at base centre (a skirt goes 3 m
 * below y = 0 so it can sink into terrain). About 1800 triangles, 2 draw calls.
 * userData.lava = the self-lit lava mesh (pulse its material/scale if you like).
 */
export function createVolcano() {
  const g = cached('volcano', () => {
    const b = new Builder(null, 75), lava = new Builder(null, 75);
    const SEG = 48, RINGS = 16, H = 45, R0 = 70, RT = 9.5;
    const r = rng(77);
    const ph = [r() * TAU, r() * TAU, r() * TAU];
    const jungle = [new THREE.Color(0x1f8a3a), new THREE.Color(0x35a845), new THREE.Color(0x17702f)];
    const rockC = new THREE.Color(0x4a3c36), rockD = new THREE.Color(0x2e2624), hot = new THREE.Color(0x7a2a16);
    const rings = [], cols = [];
    for (let i = 0; i <= RINGS; i++) {
      const t = i / RINGS;                                   // 0 base .. 1 rim
      const ring = [], cr = [];
      for (let j = 0; j <= SEG; j++) {
        const a = (j % SEG) / SEG * TAU;
        // radial gullies deepen toward the base, ridges stay crisp
        const gully = Math.pow(Math.abs(Math.sin(a * 6.5 + ph[2] + Math.sin(a * 3 + ph[0]) * 0.8)), 0.7);
        const rough = 1 + (0.1 * Math.sin(a * 3 + ph[0]) + 0.07 * Math.sin(a * 7 + ph[1]) + 0.05 * Math.sin(a * 11 + ph[2] + t * 4) + 0.05 * (gully - 0.6)) * (1 - t * 0.6);
        const rad = lerp(R0, RT, Math.pow(t, 0.62)) * rough;
        let y = H * Math.pow(t, 1.25);
        if (i === 0) y = -3;
        else if (i < RINGS) y += Math.sin(a * 5 + i * 0.95 + ph[1]) * 1.3 * Math.sin(t * Math.PI) + (gully - 0.6) * 2.2 * (1 - t);
        else y += Math.sin(a * 4 + ph[0]) * 1.4;
        ring.push(V(Math.cos(a) * rad, y, Math.sin(a) * rad));
        const nz = tnoise(j * 0.5, i * 0.7, SEG / 2, 64, 91), tt = y / H + (nz - 0.5) * 0.14;
        const c = new THREE.Color().copy(jungle[0]).lerp(jungle[1], sstep(0.3, 0.75, nz)).lerp(jungle[2], sstep(0.5, 1, 1 - gully) * 0.6);
        c.lerp(_c.copy(rockD).lerp(rockC, gully), sstep(0.3, 0.6, tt));
        c.lerp(hot, sstep(0.84, 1.04, y / H));
        cr.push(c);
      }
      rings.push(ring); cols.push(cr);
    }
    b.ref = V(0, -400, 0);
    for (let i = 0; i < RINGS; i++) {
      for (let j = 0; j < SEG; j++) {
        b.quad(rings[i][j], rings[i][j + 1], rings[i + 1][j + 1], rings[i + 1][j], [cols[i][j], cols[i][j + 1], cols[i + 1][j + 1], cols[i + 1][j]]);
      }
    }
    // crater wall + lava
    const rim = rings[RINGS], inner = [], pool = [], glowO = [], glowI = [];
    for (let j = 0; j <= SEG; j++) {
      const p = rim[j];
      inner.push(V(p.x * 0.62, H - 5.5, p.z * 0.62));
      pool.push(V(p.x * 0.64, H - 5.2, p.z * 0.64));
      glowO.push(V(p.x * 1.0, p.y + 0.25, p.z * 1.0));
      glowI.push(V(p.x * 0.8, p.y - 1.6, p.z * 0.8));
    }
    const wallC = new THREE.Color(0x3a1c14), wallH = new THREE.Color(0x8a2c12);
    lava.ref = V(0, -400, 0);
    const lo = new THREE.Color(0xff5a10), li = new THREE.Color(0xffc030), lc = new THREE.Color(0xfff080), ld = new THREE.Color(0xc02808);
    const centre = V(0, H - 5.0, 0);
    for (let j = 0; j < SEG; j++) {
      b.quad(rim[j], rim[j + 1], inner[j + 1], inner[j], [wallC, wallC, wallH, wallH]);
      const k0 = j % 4 < 2 ? lo : ld, k1 = (j + 1) % 4 < 2 ? lo : ld;
      lava.quad(glowO[j], glowO[j + 1], glowI[j + 1], glowI[j], [k0, k1, li, li]);
      lava.tri(pool[j], pool[j + 1], centre, [j % 3 ? li : lo, (j + 1) % 3 ? li : lo, lc]);
    }
    return { body: b.build(), lava: lava.build() };
  });
  const lava = mesh(g.lava, mat.lava(), 'volcanoLava');
  const body = mesh(g.body, mat.solid(), 'volcanoBody');
  body.receiveShadow = true;
  const v = group('volcano', body, lava);
  v.userData.lava = lava;
  return v;
}

// ---------------------------------------------------------------- cloud
const CLOUD_VARIANTS = 5;
function cloudGeo(v) {
  return cached('cloud:' + v, () => {
    const r = rng(900 + v * 2654435);
    const b = new Builder();
    const width = 30 + (v / (CLOUD_VARIANTS - 1)) * 28;
    const n = 4 + (v % 3);
    const top = new THREE.Color(0xffffff), warm = new THREE.Color(0xfff6e4), under = new THREE.Color(0xa9c8ea), sun = V(0.5, 0.7, 0.4).normalize();
    const puffs = [];
    for (let i = 0; i < n; i++) {
      const f = n === 1 ? 0.5 : i / (n - 1);
      const rad = width * (0.16 + 0.1 * Math.sin(f * Math.PI) + r() * 0.04);
      const x = (f - 0.5) * (width - 2 * rad * 0.8), z = (r() - 0.5) * width * 0.16;
      const sy = 0.62 + r() * 0.2;
      puffs.push([x, rad * sy * 0.3, z, rad, rad * sy, rad * (0.75 + r() * 0.2), 2]);
      // smaller puffs riding on the shoulders of the big one
      const m = 2 + (i % 2);
      for (let k = 0; k < m; k++) {
        const a = r() * TAU, rr = rad * (0.42 + r() * 0.2);
        puffs.push([x + Math.cos(a) * rad * 0.62, rad * sy * (0.42 + r() * 0.42), z + Math.sin(a) * rad * 0.5, rr, rr * 0.82, rr, 1]);
      }
    }
    let yTop = 1;
    for (const p of puffs) yTop = Math.max(yTop, p[1] + p[4]);
    for (const [x, y, z, rx, ry, rz, det] of puffs) {
      const yFlat = y - ry * 0.3;
      b.add(gIco(det), M(x, y, z, 0, r() * TAU, 0, rx, ry, rz), (nn, p) => {
        // soft: mostly height + sky-facing, a touch of warm sun side; no hard per-puff shading
        const h = clamp01((p.y - yFlat) / (yTop - yFlat + 1e-3));
        const k = clamp01(0.3 + 0.5 * sstep(0, 0.6, h) + 0.34 * clamp01(nn.y * 0.6 + 0.4));
        _c.copy(under).lerp(top, sstep(0.1, 0.95, k));
        return _c.lerp(warm, clamp01(nn.dot(sun)) * 0.5 * k);
      }, null, (p) => { if (p.y < -0.3) p.y = -0.3 - (p.y + 0.3) * -0.12; });
    }
    return b.build();
  });
}
/** Soft puffy cloud, 30 to 58 m wide by seed (5 variants), unlit, fog disabled. Origin near its flat base. 1 draw call. */
export function createCloud(seed = 0) {
  const s = uint(seed);
  const m = mesh(cloudGeo(s % CLOUD_VARIANTS), cached('m:cloud', () => new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false })), 'cloud');
  if ((s / CLOUD_VARIANTS) & 1) m.rotation.y = Math.PI;
  return m;
}

// ---------------------------------------------------------------- sky
/**
 * Sky dome (radius 1500, BackSide, unlit, no fog, no depth write, not tone mapped) with a smooth
 * gradient, horizon haze and a wide sun glow, plus a sun disc and halo as children. Keep it centred
 * on the camera. Suitable as the source for scene.environment (PMREMGenerator.fromScene).
 * userData.sunDirection = normalized Vector3 pointing toward the sun.
 * 3 draw calls.
 */
export function createSky() {
  const R = 1500;
  const sunDir = new THREE.Vector3(0.42, 0.66, 0.34).normalize();
  const g = cached('sky', () => {
    const geo = new THREE.SphereGeometry(R, 96, 64);
    const P = geo.attributes.position, cols = new Float32Array(P.count * 3);
    const zen = new THREE.Color(0x1668d6), mid = new THREE.Color(0x3fa4ee), low = new THREE.Color(0x8fd2f4), hor = new THREE.Color(0xd6f4f2);
    const glow = new THREE.Color(0xfffbe6), sea = new THREE.Color(0x9adbe8);
    const c = new THREE.Color(), d = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      d.fromBufferAttribute(P, i).normalize();
      const h = d.y;
      if (h < 0) c.copy(hor).lerp(sea, sstep(0, 0.25, -h));
      else if (h < 0.1) c.copy(hor).lerp(low, sstep(0, 1, h / 0.1));
      else if (h < 0.36) c.copy(low).lerp(mid, sstep(0, 1, (h - 0.1) / 0.26));
      else c.copy(mid).lerp(zen, sstep(0, 1, Math.pow((h - 0.36) / 0.64, 0.85)));
      const s = Math.max(0, d.dot(sunDir));
      c.lerp(glow, clamp01(Math.pow(s, 90) * 0.5 + Math.pow(s, 22) * 0.4 + Math.pow(s, 4) * 0.16));
      // warm haze along the horizon under the sun
      const az = Math.max(0, d.x * sunDir.x + d.z * sunDir.z) / Math.hypot(sunDir.x, sunDir.z);
      c.lerp(glow, Math.pow(az, 3) * 0.3 * (1 - sstep(0, 0.22, Math.abs(h))));
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.deleteAttribute('normal'); geo.deleteAttribute('uv');
    const HS = 256, haloC = makeCanvas(HS, HS);
    paint(haloC, 0, 0, HS, HS, (x, y, o) => {
      const dd = Math.hypot(x - (HS - 1) / 2, y - (HS - 1) / 2) / ((HS - 1) / 2);
      const a = Math.pow(clamp01(1 - dd), 2.6) * 0.85 + Math.pow(clamp01(1 - dd * 3.2), 2) * 0.5;
      o[0] = 255; o[1] = 250; o[2] = 222; o[3] = clamp01(a) * 255;
    });
    const haloTex = makeTexture(haloC, false, false);
    const flat = { fog: false, depthWrite: false, toneMapped: false };
    return {
      dome: geo,
      domeMat: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, ...flat }),
      disc: new THREE.CircleGeometry(48, 48),
      discMat: new THREE.MeshBasicMaterial({ color: 0xfffdf0, ...flat }),
      halo: new THREE.PlaneGeometry(520, 520),
      haloMat: new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, blending: THREE.AdditiveBlending, ...flat }),
    };
  });
  const sky = mesh(g.dome, g.domeMat, 'sky');
  sky.renderOrder = -1000;
  sky.frustumCulled = false;
  const disc = mesh(g.disc, g.discMat, 'sunDisc'), halo = mesh(g.halo, g.haloMat, 'sunHalo');
  for (const m of [disc, halo]) {
    m.position.copy(sunDir).multiplyScalar(R * 0.93);
    m.lookAt(0, 0, 0);
    m.frustumCulled = false;
    sky.add(m);
  }
  disc.renderOrder = -999; halo.renderOrder = -998;
  sky.userData.sunDirection = sunDir.clone();
  sky.userData.sun = disc;
  return sky;
}
