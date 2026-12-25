// Fruit Rush - driver characters (procedural, smooth modern-cartoon look).
//
//   CHARACTERS                         -> array of 8 definitions
//   POSES                              -> list of pose names
//   createCharacter(id)                -> THREE.Group (1.7 m-ish figure, feet at y=0, facing +Z)
//   poseCharacter(char, pose, t, opts) -> sets every joint, call each frame
//
// Importing this module has no side effects; canvases, geometries and materials
// are created lazily and cached. The first createCharacter(id) for a driver
// builds the model from many small smooth pieces and bakes them into one mesh
// per joint and material (about 35 draw calls, 9-14k triangles); later calls
// for the same driver only build the joint hierarchy and reuse the baked
// geometries, so many characters on screen stay cheap.
//
// Materials are MeshStandardMaterial tuned for sRGB output + ACES tone mapping
// with a hemisphere light, one shadow-casting sun and scene.environment.
// Every mesh has castShadow = true.
import * as THREE from 'three';

export const POSES = ['idle', 'drive', 'run', 'smash', 'eject', 'fly', 'tumble', 'dizzy', 'cheer', 'surf'];

// Extra (optional) fields added by the smooth-look upgrade:
//   shirtStyle: 'camp' (open collar, buttons) | 'open' (worn open over a tee) | 'tee' (round neck)
//   shortsStyle: 'stripe' | 'plain' | 'cargo'      shoes: 'flops' | 'sneakers'
//   face.eyeSize [rx, ry] (px on the 512 face), face.lid 0..1, face.browColor, face.teeth,
//   face.freckles, face.wrinkles, face.lips
export const CHARACTERS = [
  {
    id: 'kai', name: 'Kai', tagline: 'Waxes his hair more than his board.',
    shirtColor: '#cb3221', accentColor: '#ffd23f',
    skin: '#c98a5a', hair: '#ffda52', hairStyle: 'spikes', pattern: 'hibiscus',
    shorts: '#16838b', flops: '#ffd23f', female: false,
    build: { h: 1.0, w: 1.055, limb: 1.08, head: 1.0 },
    face: { eye: '#097f98', mouth: 'grin', brow: 'soft', fringe: 'none', browColor: '#76401d', eyeSize: [46,42], lift: 19, gaze: -5, slant: 5 },
    extras: ['necklace'],
    shirtStyle: 'camp', shortsStyle: 'stripe', shoes: 'flops',
  },
  {
    id: 'momo', name: 'Momo', tagline: 'Peach buns, zero brakes.',
    shirtColor: '#f4be42', accentColor: '#ff4fa3',
    skin: '#ffd9b8', hair: '#ff86b8', hairStyle: 'buns', pattern: 'palms',
    shorts: '#ef5782', flops: '#37d6c0', female: true,
    build: { h: 0.94, w: 0.90, limb: 0.94, head: 1.07 },
    face: { eye: '#593334', mouth: 'laugh', wink: -1, brow: 'soft', browColor: '#91315a', fringe: 'straight', blush: true, eyeSize: [51, 56] },
    extras: [],
    shirtStyle: 'tee', shortsStyle: 'plain', shoes: 'flops',
  },
  {
    id: 'duke', name: 'Duke', tagline: 'The pompadour has its own slipstream.',
    shirtColor: '#28a58c', accentColor: '#ffcf33',
    skin: '#8d5a3b', hair: '#221f27', hairStyle: 'pompadour', pattern: 'pineapple',
    shorts: '#c8ae85', flops: '#e8322d', female: false,
    build: { h: 1.04, w: 1.31, limb: 1.32, head: 1.0, belly: 1.3 },
    face: { eye: '#222222', mouth: 'flash', brow: 'thick', fringe: 'none', shades: true, teeth: true },
    extras: ['shades'],
    shirtStyle: 'open', shortsStyle: 'cargo', shoes: 'flops',
  },
  {
    id: 'rikka', name: 'Rikka', tagline: 'Loud hair, louder engine.',
    shirtColor: '#1b1b2f', accentColor: '#f9f002',
    skin: '#6b4226', hair: '#26bf48', hairStyle: 'mohawk', pattern: 'bolts',
    shorts: '#e6256a', flops: '#26bf48', female: true,
    build: { h: 0.98, w: 0.9, limb: 0.9, head: 1.02 },
    face: { eye: '#f9c802', mouth: 'snarl', slant: 18, gaze: 10, lift: -16, brow: 'angry', fringe: 'none', shadow: '#723541', lid: 0.09, eyeSize: [54, 35], browColor: '#1c0f0a' },
    extras: ['earrings'],
    shirtStyle: 'tee', shortsStyle: 'plain', shoes: 'sneakers',
  },
  {
    id: 'bazza', name: 'Bazza', tagline: "She'll be right, mate. Probably.",
    shirtColor: '#ff7a1a', accentColor: '#2ec4b6',
    skin: '#f0a77e', hair: '#f4d58a', hairStyle: 'capshag', pattern: 'sunset',
    shorts: '#2565a9', flops: '#111111', female: false,
    build: { h: 1.025, w: 1.07, limb: 1.093, head: 0.98 },
    face: { eye: '#367391', mouth: 'gap', brow: 'soft', fringe: 'zigzag', zinc: true, browColor: '#98552a', eyeSize: [49,33], lid: .21, slant: -6, gaze: 7 },
    extras: [],
    shirtStyle: 'camp', shortsStyle: 'stripe', shoes: 'flops',
  },
  {
    id: 'lani', name: 'Lani', tagline: 'Sweet as shave ice, drives like a typhoon.',
    shirtColor: '#863daa', accentColor: '#b6f23a',
    skin: '#b9774a', hair: '#2a1410', hairStyle: 'long', pattern: 'monstera',
    shorts: '#ffffff', flops: '#ff5fa2', female: true,
    build: { h: 0.97, w: 0.94, limb: 0.96, head: 1.03 },
    face: { eye: '#965317', mouth: 'smirk', slant: 12, lift: -14, gaze: -11, eyeSize: [53,43], lips: '#781d3e', brow: 'soft', fringe: 'none', blush: true, browColor: '#2a1410' },
    extras: ['lei', 'flower'],
    shirtStyle: 'tee', shortsStyle: 'plain', shoes: 'flops',
  },
  {
    id: 'tetsu', name: 'Tetsu', tagline: 'Trained under a waterfall. Still gets lost.',
    shirtColor: '#0c3159', accentColor: '#ff3b30',
    skin: '#f2c79c', hair: '#e8f0ff', hairStyle: 'flattop', pattern: 'waves',
    shorts: '#22223b', flops: '#ff3b30', female: false,
    build: { h: 1.03, w: 1.07, limb: 1.09, head: 0.98 },
    face: { eye: '#3b4653', mouth: 'stern', slant: 11, brow: 'thick', fringe: 'none', scar: true, lid: .24, eyeSize: [48, 28], browColor: '#44404c', wrinkles: true },
    extras: [],
    shirtStyle: 'tee', shortsStyle: 'stripe', shoes: 'flops',
  },
  {
    id: 'yuzu', name: 'Yuzu', tagline: 'Small, sour, and already past you.',
    shirtColor: '#82b83c', accentColor: '#eb6719',
    skin: '#ffe0c4', hair: '#eb6719', hairStyle: 'twintails', pattern: 'fruit',
    shorts: '#ffe23f', flops: '#ffffff', female: true,
    build: { h: 0.918, w: 0.92, limb: 0.94, head: 1.08 },
    face: { eye: '#168897', mouth: 'cat', lift: 9, gaze: 3, brow: 'soft', fringe: 'zigzag', glasses: true, blush: true, freckles: true, eyeSize: [48, 58] },
    extras: [],
    shirtStyle: 'tee', shortsStyle: 'plain', shoes: 'sneakers',
  },
];

// ---------------------------------------------------------------------------
// Rig dimensions (rig units = metres before the per-character height scale)
// ---------------------------------------------------------------------------
const FOOT_H = 0.075;   // ankle joint height above the sole
const SHIN = 0.385;
const THIGH = 0.40;
const HIP_Y = FOOT_H + SHIN + THIGH;   // 0.86
const BUTT = 0.10;      // bottom of pelvis below the hip joint
const WAIST = 0.07;     // torso pivot above the hip joint
const SHOULDER_Y = 0.345;
const NECK_Y = 0.48;    // head pivot above the torso pivot
const HEAD_C = 0.15;    // head centre above the head pivot
const HEAD_R = 0.161;
const HEAD_SY = 1.1;
const UPPER = 0.26;
const FORE = 0.24;
const R = HEAD_R;
const HEAD_K = 0.966;    // cartoon proportions: slightly bigger head

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const Y_DOWN = new THREE.Vector3(0, -1, 0);
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _m3 = new THREE.Matrix3();

const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const frac = (v) => v - Math.floor(v);
const smooth = (k) => k * k * (3 - 2 * k);

// ---------------------------------------------------------------------------
// Caches
// ---------------------------------------------------------------------------
const _geo = new Map();
const _mat = new Map();
const _tex = new Map();
const _baked = new Map();       // def.id -> baked parts
const _bakedObj = new WeakMap(); // custom def object -> baked parts

function geo(key, make) {
  let g = _geo.get(key);
  if (!g) { g = make(); _geo.set(key, g); }
  return g;
}

// Shared MeshStandardMaterial. rough: skin 0.6, cloth 0.8, hair 0.5.
function std(color, rough = 0.8, extra) {
  const key = color + '|' + rough + (extra ? '|' + JSON.stringify(extra) : '');
  let m = _mat.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...(extra || {}) });
    _mat.set(key, m);
  }
  return m;
}

function texMat(key, makeTex, rough = 0.8, extra) {
  let m = _mat.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ map: makeTex(), roughness: rough, metalness: 0, ...(extra || {}) });
    _mat.set(key, m);
  }
  return m;
}

function canvasTex(key, w, h, draw, repeat) {
  let t = _tex.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  _tex.set(key, t);
  return t;
}

function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  c.r = Math.min(1, c.r); c.g = Math.min(1, c.g); c.b = Math.min(1, c.b);
  return '#' + c.getHexString();
}

// Albedo tuned for the bright ACES-tone-mapped beach light: a bit deeper and more saturated.
function pop(hex, sat = 1.2, lum = 0.9) {
  const c = new THREE.Color(hex), h = { h: 0, s: 0, l: 0 };
  c.getHSL(h, THREE.SRGBColorSpace);
  c.setHSL(h.h, Math.min(1, h.s * sat), h.l * lum, THREE.SRGBColorSpace);
  return '#' + c.getHexString();
}
const skinOf = (def) => pop(def.skin, 0.98, 0.99);
const hairOf = (def) => pop(def.hair, 1.03, 0.94);

function mix(a, b, k) {
  const c = new THREE.Color(a);
  c.lerp(new THREE.Color(b), k);
  return '#' + c.getHexString();
}

// ---------------------------------------------------------------------------
// Geometry helpers (all smooth shaded; unit geometries are shared)
// ---------------------------------------------------------------------------
function add(parent, g, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

function ball(parent, m, x, y, z, rx, ry = rx, rz = rx, ws = 16, hs = 12) {
  const g = geo(`sph${ws}x${hs}`, () => new THREE.SphereGeometry(1, ws, hs));
  const o = add(parent, g, m, x, y, z);
  o.scale.set(rx, ry, rz);
  return o;
}

function torus(parent, m, x, y, z, r, tube, rs = 8, ts = 24) {
  const g = geo(`tor${r}|${tube}|${rs}|${ts}`, () => new THREE.TorusGeometry(r, tube, rs, ts));
  return add(parent, g, m, x, y, z);
}

// Lathe from [r, y] control points listed bottom to top, smoothed with a spline.
function latheGeo(key, ctrl, n, seg, opts = {}) {
  return geo(key, () => {
    let pts;
    if (n) {
      const c = new THREE.SplineCurve(ctrl.map(([r, y]) => new THREE.Vector2(r, y)));
      pts = c.getSpacedPoints(n);
      for (const p of pts) p.x = Math.max(0, p.x);
    } else pts = ctrl.map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(pts, seg, opts.phiStart || 0, opts.phiLength || TAU);
    if (opts.uv) {
      // remap uv: u -> u0..u1 around, v -> v0..v1 by height
      const [u0, u1, v0, v1] = opts.uv;
      const P = g.attributes.position, U = g.attributes.uv;
      g.computeBoundingBox();
      const y0 = g.boundingBox.min.y, y1 = g.boundingBox.max.y;
      for (let i = 0; i < P.count; i++) U.setXY(i, lerp(u0, u1, U.getX(i)), lerp(v0, v1, (P.getY(i) - y0) / (y1 - y0)));
    }
    return g;
  });
}

// Tapered capsule hanging from its origin: a sphere of radius rt centred on the
// origin, a sphere of radius rb centred on (0,-h,0) and the cone between them.
// The round ends are what keeps elbows, knees and shoulders free of gaps.
function taperGeo(rt, rb, h, seg = 12, rows = 4) {
  return geo(`tap|${rt.toFixed(4)}|${rb.toFixed(4)}|${h.toFixed(4)}|${seg}|${rows}`, () => {
    const pts = [];
    for (let i = 0; i <= rows; i++) { const a = (i / rows) * Math.PI / 2; pts.push(new THREE.Vector2(rb * Math.sin(a), -h - rb * Math.cos(a))); }
    for (let i = 0; i <= rows; i++) { const a = (i / rows) * Math.PI / 2; pts.push(new THREE.Vector2(rt * Math.cos(a), rt * Math.sin(a))); }
    return new THREE.LatheGeometry(pts, seg);
  });
}

function limb(parent, m, rt, rb, h, seg = 12, rows = 4) {
  return add(parent, taperGeo(rt, rb, h, seg, rows), m);
}

// Point a hanging piece (built along -Y) along a direction.
function aimDown(o, dx, dy, dz) {
  o.quaternion.setFromUnitVectors(Y_DOWN, _v.set(dx, dy, dz).normalize());
  return o;
}

// Soft rounded spike with its base at (x,y,z) pointing along (dx,dy,dz).
function spike(parent, m, x, y, z, dx, dy, dz, len, r, flatX = 1) {
  const g = geo('spike', () => {
    const pts = [[0, -0.22], [0.7, -0.16]];
    for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push([Math.pow(1 - t, 0.85) * (1 + 0.3 * Math.sin(Math.PI * t)), t]); }
    return new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 9);
  });
  const o = add(parent, g, m, x, y, z);
  o.scale.set(r * flatX, len, r);
  o.quaternion.setFromUnitVectors(Y_AXIS, _v.set(dx, dy, dz).normalize());
  return o;
}

function finish(pos, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Parametric grid surface. fn(u, v, out) with u, v in 0..1; the surface normal is dP/dv x dP/du.
function surfGeo(key, nu, nv, fn, closeU = false) {
  return geo(key, () => {
    const cols = closeU ? nu : nu + 1;
    const pos = [], uv = [], idx = [];
    const p = new THREE.Vector3();
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i < cols; i++) {
        fn(i / nu, j / nv, p);
        pos.push(p.x, p.y, p.z);
        uv.push(i / nu, 1 - j / nv);
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = j * cols + i, b = j * cols + ((i + 1) % cols), c = a + cols, d = b + cols;
        idx.push(a, c, b, b, c, d);
      }
    }
    return finish(pos, uv, idx);
  });
}

// Tube along a smooth curve through pts with a radius that can vary along it.
function tubeGeo(key, pts, rad, radial = 8, n = 12, capS = true, capE = true) {
  return geo(key, () => {
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(q[0], q[1], q[2])));
    const fr = curve.computeFrenetFrames(n, false);
    const pos = [], uv = [], idx = [];
    const p = new THREE.Vector3();
    const capF = 0.14;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      curve.getPointAt(t, p);
      let cap = 1;
      if (capS && t < capF) { const e = 1 - t / capF; cap = Math.sqrt(1 - e * e); }
      if (capE && 1 - t < capF) { const e = 1 - (1 - t) / capF; cap = Math.sqrt(1 - e * e); }
      const r = (typeof rad === 'function' ? rad(t) : rad) * Math.max(cap, 0.03);
      const N = fr.normals[i], B = fr.binormals[i];
      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r;
        pos.push(p.x + N.x * c + B.x * s, p.y + N.y * c + B.y * s, p.z + N.z * c + B.z * s);
        uv.push(j / radial, t);
      }
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < radial; j++) {
        const a = i * radial + j, b = i * radial + ((j + 1) % radial), c = a + radial, d = b + radial;
        idx.push(a, c, b, b, c, d);
      }
    }
    // make sure the faces point outward (signed volume)
    let vol = 0;
    for (let k = 0; k < idx.length; k += 3) {
      const a = idx[k] * 3, b = idx[k + 1] * 3, c = idx[k + 2] * 3;
      vol += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1])
        - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c])
        + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
    }
    if (vol < 0) for (let k = 0; k < idx.length; k += 3) { const s = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = s; }
    return finish(pos, uv, idx);
  });
}

function tube(parent, m, key, pts, rad, radial, n, capS, capE) {
  return add(parent, tubeGeo(key, pts, rad, radial, n, capS, capE), m);
}

// Rounded disc (unit radius, unit thickness) used for soles; slightly wider at +Z (toes).
function puckGeo() {
  return geo('puck', () => {
    const pts = [[0, -0.5], [0.84, -0.5], [0.96, -0.38], [1, -0.12], [1, 0.12], [0.96, 0.38], [0.84, 0.5], [0, 0.5]];
    const g = new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 16);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) * (1 + 0.2 * P.getZ(i)));
    return g;
  });
}

// ---------------------------------------------------------------------------
// Canvas drawing helpers
// ---------------------------------------------------------------------------
function el(ctx, x, y, rx, ry, rot, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
}

function poly(ctx, pts, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fill();
}

function line(ctx, pts, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
}

function curve(ctx, x0, y0, cx, cy, x1, y1, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.stroke();
}

// Draw a motif at (x,y) and at its wrapped copies so the texture tiles.
function tiled(ctx, S, x, y, fn) {
  for (let ix = -1; ix <= 1; ix++) {
    for (let iy = -1; iy <= 1; iy++) {
      ctx.save();
      ctx.translate(x + ix * S, y + iy * S);
      fn();
      ctx.restore();
    }
  }
}

// Shirt prints are designed on a 128-unit tile and rasterised at 512 px.
const SPOTS = [[20, 22, 1.0], [84, 16, 0.85], [52, 64, 1.1], [112, 70, 0.9], [18, 104, 0.85], [80, 110, 1.0]];

const PATTERNS = {
  hibiscus(ctx, S, base, accent) {
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    SPOTS.forEach(([x, y, k], i) => tiled(ctx, S, x, y, () => {
      const r = 17 * k;
      el(ctx, -r * 0.95, r * 0.75, r * 0.6, r * 0.24, 0.7, '#1f9d55');
      el(ctx, r * 0.95, r * 0.8, r * 0.6, r * 0.24, -0.6, '#28c76f');
      const petal = i % 2 ? '#ffffff' : accent;
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * TAU + i;
        el(ctx, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.54, r * 0.4, a, petal);
      }
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * TAU + i;
        line(ctx, [0, 0, Math.cos(a) * r * 0.75, Math.sin(a) * r * 0.75], i % 2 ? '#ffc2dc' : '#ffb01f', 0.9);
      }
      el(ctx, 0, 0, r * 0.26, r * 0.26, 0, i % 2 ? '#ff4fa3' : '#ff7a1a');
      el(ctx, r * 0.3, -r * 0.3, r * 0.11, r * 0.11, 0, '#fff7ae');
    }));
  },
  palms(ctx, S, base, accent) {
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    SPOTS.forEach(([x, y, k], i) => tiled(ctx, S, x, y, () => {
      const r = 20 * k;
      if (i % 3 === 1) {
        // little plumeria
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * TAU;
          el(ctx, Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, r * 0.34, r * 0.24, a, '#ffffff');
        }
        el(ctx, 0, 0, r * 0.18, r * 0.18, 0, accent);
        return;
      }
      const col = i % 2 ? '#12b5a6' : accent;
      for (let f = -3; f <= 3; f++) {
        const a = -Math.PI / 2 + f * 0.5 + (i % 3) * 0.3;
        el(ctx, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.6, r * 0.15, a, col);
      }
      el(ctx, 0, 0, r * 0.16, r * 0.16, 0, '#ffffff');
    }));
  },
  pineapple(ctx, S, base, accent) {
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    [[50, 22], [104, 44], [22, 62], [66, 100], [112, 108]].forEach(([x, y]) => tiled(ctx, S, x, y, () => {
      el(ctx, 0, 0, 7, 2.6, 0.5, '#0e8f84');
      el(ctx, 0, 0, 7, 2.6, -0.9, '#0e8f84');
    }));
    SPOTS.forEach(([x, y, k], i) => tiled(ctx, S, x, y, () => {
      const r = 15 * k;
      ctx.rotate((i % 2 ? 1 : -1) * 0.3);
      poly(ctx, [-r * 0.5, -r * 0.7, -r * 0.2, -r * 1.7, 0, -r * 0.9], '#1f9d55');
      poly(ctx, [r * 0.5, -r * 0.7, r * 0.2, -r * 1.7, 0, -r * 0.9], '#1f9d55');
      poly(ctx, [-r * 0.25, -r * 0.7, 0, -r * 2.0, r * 0.25, -r * 0.7], '#34d27b');
      el(ctx, 0, 0, r * 0.62, r * 0.85, 0, accent);
      ctx.save();
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.62, r * 0.85, 0, 0, TAU); ctx.clip();
      for (let d = -2; d <= 2; d++) {
        line(ctx, [-r + d * r * 0.42, -r, r + d * r * 0.42, r], '#c9741a', 1.1);
        line(ctx, [r + d * r * 0.42, -r, -r + d * r * 0.42, r], '#c9741a', 1.1);
      }
      ctx.restore();
    }));
  },
  waves(ctx, S, base, accent) {
    // seigaiha: overlapping wave scales, white rings on blue
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    for (let row = -1; row <= 9; row++) {
      for (let col = -1; col <= 4; col++) {
        const x = col * 32 + (row % 2 ? 16 : 0);
        const y = row * 16;
        el(ctx, x, y, 17, 17, 0, '#ffffff');
        el(ctx, x, y, 15.3, 15.3, 0, base);
        el(ctx, x, y, 11, 11, 0, '#ffffff');
        el(ctx, x, y, 9.4, 9.4, 0, base);
        el(ctx, x, y, 5.4, 5.4, 0, row % 4 === 0 && (col + row) % 3 === 0 ? accent : '#ffffff');
        el(ctx, x, y, 2.8, 2.8, 0, base);
      }
    }
  },
  sunset(ctx, S, base, accent) {
    const g = ctx.createLinearGradient(0, 0, 0, S);
    [[0, '#ffd23f'], [0.2, '#ffa726'], [0.36, base], [0.52, '#ff3d6e'], [0.7, '#c2189b'], [1, '#5a189a']].forEach(([o, c]) => g.addColorStop(o, c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    for (const sx of [32, 96]) {
      el(ctx, sx, 60, 19, 19, 0, '#fff3a0');
      ctx.fillStyle = '#ff5a5a';
      ctx.fillRect(sx - 22, 63, 44, 2.5);
      ctx.fillRect(sx - 22, 69, 44, 3.5);
      ctx.fillStyle = '#e0338a';
      ctx.fillRect(sx - 22, 76, 44, 5);
    }
    for (const [px, top] of [[0, 62], [64, 50], [128, 62]]) {
      ctx.strokeStyle = '#2b0a3d'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px - 3, 128); ctx.quadraticCurveTo(px - 4, 95, px + 4, top); ctx.stroke();
      for (let f = -3; f <= 3; f++) {
        const a = -Math.PI / 2 + f * 0.62;
        el(ctx, px + 4 + Math.cos(a) * 12, top + Math.sin(a) * 9 + Math.abs(f) * 3, 13.5, 3.2, a + f * 0.22, '#2b0a3d');
      }
    }
    ctx.fillStyle = accent;
    ctx.fillRect(0, 121, S, 3);
  },
  monstera(ctx, S, base, accent) {
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    SPOTS.forEach(([x, y, k], i) => tiled(ctx, S, x, y, () => {
      const r = 19 * k;
      if (i % 3 === 2) {
        // plumeria blossom
        const pc = i % 2 ? '#ffffff' : '#ff8ac0';
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * TAU + i;
          el(ctx, Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, r * 0.42, r * 0.3, a, pc);
        }
        el(ctx, 0, 0, r * 0.2, r * 0.2, 0, '#ffd23f');
        return;
      }
      ctx.rotate(i * 1.1);
      const col = i % 2 ? '#2fd6a0' : accent;
      el(ctx, 0, 0, r, r * 0.8, 0, col);
      for (let n = 0; n < 4; n++) {
        const a = -0.9 + n * 0.6;
        poly(ctx, [Math.cos(a) * r * 1.1, Math.sin(a) * r, Math.cos(a + 0.22) * r * 1.1, Math.sin(a + 0.22) * r, r * 0.15 * Math.cos(a), r * 0.2 * Math.sin(a)], base);
        poly(ctx, [Math.cos(a) * r * 1.1, -Math.sin(a) * r, Math.cos(a + 0.22) * r * 1.1, -Math.sin(a + 0.22) * r, r * 0.15 * Math.cos(a), -r * 0.2 * Math.sin(a)], base);
      }
      line(ctx, [-r, 0, r * 0.8, 0], base, 1.5);
    }));
    [[50, 22], [100, 44], [26, 62], [60, 98], [112, 106]].forEach(([x, y]) => el(ctx, x, y, 3.5, 3.5, 0, '#ff5fa2'));
  },
  fruit(ctx, S, base, accent) {
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    SPOTS.forEach(([x, y, k], i) => tiled(ctx, S, x, y, () => {
      const r = 17 * k;
      ctx.rotate(i * 0.8);
      if (i % 3 !== 2) {
        // watermelon wedge
        ctx.fillStyle = '#0f8a3c';
        ctx.beginPath(); ctx.arc(0, -r * 0.3, r, 0, Math.PI); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f4ffe0';
        ctx.beginPath(); ctx.arc(0, -r * 0.3, r * 0.86, 0, Math.PI); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ff3b5c';
        ctx.beginPath(); ctx.arc(0, -r * 0.3, r * 0.74, 0, Math.PI); ctx.closePath(); ctx.fill();
        for (const sx of [-0.42, 0, 0.42]) el(ctx, sx * r, -r * 0.04, 1.5, 2.2, 0, '#1b1b1b');
        el(ctx, -0.2 * r, r * 0.2, 1.4, 2, 0, '#1b1b1b');
        el(ctx, 0.2 * r, r * 0.2, 1.4, 2, 0, '#1b1b1b');
      } else {
        // citrus slice
        el(ctx, 0, 0, r * 0.8, r * 0.8, 0, accent);
        el(ctx, 0, 0, r * 0.66, r * 0.66, 0, '#fff3b0');
        for (let s = 0; s < 6; s++) {
          const a = (s / 6) * TAU;
          el(ctx, Math.cos(a) * r * 0.36, Math.sin(a) * r * 0.36, r * 0.24, r * 0.14, a, accent);
        }
      }
    }));
  },
  bolts(ctx, S, base, accent) {
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    const cols = ['#27e0ff', '#e6256a', accent, '#26bf48', '#eb6719', '#b26bff'];
    SPOTS.forEach(([x, y, k], i) => tiled(ctx, S, x, y, () => {
      const r = 17 * k;
      const color = ['#4feaff','#ffdd60','#fffabd'][i%3];
      const glow=ctx.createRadialGradient(0,0,0,0,0,r);
      glow.addColorStop(0,color); glow.addColorStop(1,color+'00');
      ctx.fillStyle=glow; ctx.fillRect(-r,-r,2*r,2*r);
      const pts=[];
      for(let n=0;n<16;n++){
        const a=n*Math.PI/8, d=r*(n%2?.12:n%4?.53:1);
        pts.push(Math.cos(a)*d,Math.sin(a)*d);
      }
      poly(ctx,pts,color);
    }));
    [[50, 30], [104, 40], [28, 60], [84, 84], [48, 118], [118, 110], [66, 8], [8, 70]].forEach(([x, y], i) => {
      const c = cols[(i * 2 + 1) % cols.length];
      poly(ctx, [x, y - 5, x + 1.3, y - 1.3, x + 5, y, x + 1.3, y + 1.3, x, y + 5, x - 1.3, y + 1.3, x - 5, y, x - 1.3, y - 1.3], c);
    });
  },
};

// Shirt texture: 1024 x 512, wraps once around the torso. u = 0 (both canvas
// edges) is the front centre, so neckline, placket and buttons are painted there.
// Canvas y follows torso height linearly (top = neck, bottom = hem).
const SHIRT_Y0 = -0.108, SHIRT_Y1 = 0.45;
const shirtY = (y) => 512 * (1 - (y - SHIRT_Y0) / (SHIRT_Y1 - SHIRT_Y0));

function shirtMaterial(def) {
  return texMat('shirt|' + def.id, () => canvasTex('shirt|' + def.id, 1024, 512, (ctx) => {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 512;
    const tc = tile.getContext('2d');
    tc.scale(4, 4);
    (PATTERNS[def.pattern] || PATTERNS.hibiscus)(tc, 128, def.shirtColor, def.accentColor);
    ctx.filter = 'saturate(1.04) brightness(0.89)';
    ctx.drawImage(tile, 0, 0);
    ctx.drawImage(tile, 512, 0);
    ctx.filter = 'none';
    const style = def.shirtStyle || 'camp';
    const dark = shade(def.shirtColor, 0.62), skin = skinOf(def);
    const front = (fn) => { for (const ox of [0, 1024]) { ctx.save(); ctx.translate(ox, 0); fn(); ctx.restore(); } };
    // hem band
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, 500, 1024, 12);
    if (style === 'tee') {
      // skin above a round neckline + ribbed neckband
      const yN = shirtY(0.434);
      ctx.fillStyle = skin; ctx.fillRect(0, 0, 1024, yN);
      ctx.fillStyle = mix(def.shirtColor, '#ffffff', 0.28); ctx.fillRect(0, yN, 1024, 9);
      front(() => {
        ctx.fillStyle = mix(def.shirtColor, '#ffffff', 0.28);
        ctx.beginPath(); ctx.ellipse(0, yN, 122, 42, 0, 0, Math.PI); ctx.fill();
        ctx.fillStyle = skin;
        ctx.beginPath(); ctx.ellipse(0, yN - 1, 110, 32, 0, 0, Math.PI); ctx.fill();
      });
    } else if (style === 'open') {
      // worn open over a white tee
      front(() => {
        ctx.fillStyle = '#f8f5ec'; ctx.fillRect(-92, 0, 184, 512);
        ctx.fillStyle = 'rgba(0,0,0,0.07)'; ctx.fillRect(-92, 0, 14, 512); ctx.fillRect(78, 0, 14, 512);
        ctx.fillStyle = skin;
        ctx.beginPath(); ctx.ellipse(0, 0, 150, shirtY(0.375), 0, 0, Math.PI); ctx.fill();
        ctx.strokeStyle = '#dcd6c6'; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.ellipse(0, 0, 150, shirtY(0.375), 0, 0, Math.PI); ctx.stroke();
        ctx.fillStyle = dark; ctx.fillRect(-97, 0, 7, 512); ctx.fillRect(90, 0, 7, 512);
        for (let y = 130; y < 500; y += 84) el(ctx, 110, y, 6.5, 6.5, 0, '#fff8e7');
      });
    } else {
      // camp collar: skin V, placket and buttons
      const yV = shirtY(0.275);
      front(() => {
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.moveTo(-150, 0); ctx.quadraticCurveTo(-60, yV * 0.45, 0, yV); ctx.quadraticCurveTo(60, yV * 0.45, 150, 0);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = dark; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-150, 0); ctx.quadraticCurveTo(-60, yV * 0.45, 0, yV); ctx.quadraticCurveTo(60, yV * 0.45, 150, 0);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(-13, yV, 26, 512 - yV);
        ctx.fillStyle = dark; ctx.fillRect(-14, yV, 3, 512 - yV); ctx.fillRect(11, yV, 3, 512 - yV);
        for (let y = yV + 38; y < 495; y += 78) {
          el(ctx, 0, y, 7.5, 7.5, 0, '#fff8e7');
          el(ctx, -2, y, 1.4, 1.4, 0, dark); el(ctx, 2, y, 1.4, 1.4, 0, dark);
        }
      });
    }
  }), 0.8, { side: THREE.DoubleSide });
}

function shortsMaterial(def) {
  return texMat('shorts|' + def.id, () => canvasTex('shorts|' + def.id, 256, 256, (ctx, S) => {
    const style = def.shortsStyle || 'stripe';
    const base = style === 'cargo' ? mix(def.shorts, '#cdb887', 0.6) : pop(def.shorts, 1.15, 0.93);
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    const dark = shade(base, 0.78);
    if (style === 'stripe') {
      // side stripes (u = 0.25 and 0.75 are the +X / -X sides)
      for (const u of [0.25, 0.75]) {
        ctx.fillStyle = def.accentColor; ctx.fillRect(u * S - 15, 0, 30, S);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(u * S - 4, 0, 8, S);
      }
    } else if (style === 'cargo') {
      for (const u of [0.25, 0.75]) {
        ctx.fillStyle = shade(base, 0.9);
        ctx.fillRect(u * S - 30, 120, 60, 82);
        ctx.strokeStyle = dark; ctx.lineWidth = 3;
        ctx.strokeRect(u * S - 30, 120, 60, 82);
        ctx.strokeRect(u * S - 30, 120, 60, 24);
        el(ctx, u * S, 132, 4, 4, 0, dark);
      }
    }
    // seams + hem
    ctx.fillStyle = dark;
    ctx.fillRect(0, S - 12, S, 3);
  }), 0.82, { side: THREE.DoubleSide });
}

function bandanaMaterial(def) {
  return texMat('bandana|' + def.id, () => canvasTex('bandana|' + def.id, 128, 128, (ctx, S) => {
    ctx.fillStyle = def.accentColor; ctx.fillRect(0, 0, S, S);
    const lite = mix(def.accentColor, '#ffffff', 0.75), deep = shade(def.accentColor, 0.62);
    [[32, 32], [96, 96]].forEach(([x, y]) => tiled(ctx, S, x, y, () => {
      for (let p = 0; p < 6; p++) { const a = (p / 6) * TAU; el(ctx, Math.cos(a) * 13, Math.sin(a) * 13, 8, 4.5, a, lite); }
      el(ctx, 0, 0, 5.5, 5.5, 0, '#ffd23f');
    }));
    [[96, 32], [32, 96]].forEach(([x, y]) => tiled(ctx, S, x, y, () => {
      el(ctx, 0, 0, 9, 9, 0, deep); el(ctx, 0, 0, 4, 4, 0, lite);
      for (let p = 0; p < 8; p++) { const a = (p / 8) * TAU; el(ctx, Math.cos(a) * 15, Math.sin(a) * 15, 2, 2, 0, lite); }
    }));
  }, [5, 2]), 0.8, { side: THREE.DoubleSide });
}

// ---------------------------------------------------------------------------
// Face: 512 px opaque skin-coloured canvas mapped on a spherical patch on the
// head front (about +-63 deg wide). Canvas left = viewer's left when looking
// at the character. 233 px/rad across, 263 px/rad down, eye line at y = 250.
// ---------------------------------------------------------------------------
const INK = '#24141a';

function drawEye(ctx, cx, cy, rx, ry, s, def) {
  const f = def.face;
  ctx.save();
  ctx.translate(cx,cy);
  ctx.rotate(-s*(f.slant || 0)/rx);
  if (f.wink === s || f.squint) {
    const arc = f.squint ? -ry : -ry*.64;
    curve(ctx,-rx,10,0,arc,rx,10,INK,13);
    if (def.female) line(ctx,[s*rx*.71,0,s*(rx+12),-14],INK,8);
  } else {
    paintEye(ctx, 0, 0, rx, ry, s, def);
  }
  ctx.restore();
}

function paintEye(ctx, cx, cy, rx, ry, s, def) {
  const f = def.face;
  if (f.shadow) {
    ctx.globalAlpha = 0.85;
    el(ctx, cx + s * 3, cy - ry * 0.3, rx * 1.2, ry * 1.12, 0, f.shadow);
    ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.clip();
  ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);
  const sg = ctx.createLinearGradient(0, cy - ry, 0, cy);
  sg.addColorStop(0, 'rgba(90,100,150,0.5)'); sg.addColorStop(1, 'rgba(90,100,150,0)');
  ctx.fillStyle = sg; ctx.fillRect(cx - rx, cy - ry, rx * 2, ry);
  const ir = Math.min(rx * .84, ry * 1.03);
  const ix = cx - s * rx * 0.09 + (f.gaze || 0), iy = cy + ry * 0.045;
  const ig = ctx.createRadialGradient(ix, iy + ir * 0.5, ir * 0.1, ix, iy, ir * 1.05);
  ig.addColorStop(0, mix(f.eye, '#ffffff', 0.45)); ig.addColorStop(0.6, f.eye); ig.addColorStop(1, shade(f.eye, 0.45));
  ctx.fillStyle = ig;
  ctx.beginPath(); ctx.ellipse(ix, iy, ir * 0.94, ir * 1.08, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = shade(f.eye, 0.3); ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.ellipse(ix, iy, ir * 0.94, ir * 1.08, 0, 0, TAU); ctx.stroke();
  el(ctx, ix, iy, ir * 0.56, ir * 0.62, 0, '#0d0a10');
  el(ctx, ix - ir * 0.4, iy - ir * 0.46, ir * 0.3, ir * 0.3, 0, '#ffffff');
  el(ctx, ix + ir * 0.42, iy + ir * 0.46, ir * 0.14, ir * 0.14, 0, '#ffffff');
  if (f.lid) {
    const ly = cy - ry + ry * 2 * f.lid;
    ctx.fillStyle = f.shadow ? mix(f.shadow, skinOf(def), 0.25) : shade(skinOf(def), 0.88);
    ctx.fillRect(cx - rx, cy - ry, rx * 2, ly - (cy - ry));
    ctx.fillStyle = INK; ctx.fillRect(cx - rx, ly - 3, rx * 2, 6);
  }
  ctx.restore();
  // lashes / outline
  ctx.strokeStyle = INK; ctx.lineCap = 'round';
  ctx.lineWidth = def.female ? 9 : 7;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 1.04, Math.PI * 1.96); ctx.stroke();
  ctx.globalAlpha = 0.45; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
  ctx.globalAlpha = 1;
  if (def.female) {
    line(ctx, [cx + s * rx * 0.9, cy - ry * 0.42, cx + s * (rx + 15), cy - ry * 0.78], INK, 6.5);
    line(ctx, [cx + s * rx * 0.98, cy - ry * 0.12, cx + s * (rx + 13), cy - ry * 0.3], INK, 5);
  }
}

function drawMouth(ctx, def, mx, my) {
  const f = def.face;
  const lip = f.lips || (def.female ? '#a8324e' : INK);
  const open = (w, h, top, teeth, tongue) => {
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(mx - w, my - 6);
      if (top === 'cat') {
        ctx.quadraticCurveTo(mx - w * 0.5, my + 9, mx, my - 3);
        ctx.quadraticCurveTo(mx + w * 0.5, my + 9, mx + w, my - 6);
      } else ctx.quadraticCurveTo(mx, my + top, mx + w, my - 6);
      ctx.bezierCurveTo(mx + w * 0.82, my + h, mx - w * 0.82, my + h, mx - w, my - 6);
      ctx.closePath();
    };
    path(); ctx.fillStyle = '#6e1220'; ctx.fill();
    ctx.save(); path(); ctx.clip();
    if (tongue) el(ctx, mx, my + h * 0.82, w * 0.55, h * 0.34, 0, '#ff7a8a');
    if (teeth) { ctx.fillStyle = '#ffffff'; ctx.fillRect(mx - w, my - 14, w * 2, 14 + teeth); }
    ctx.restore();
    path(); ctx.strokeStyle = lip; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
    // corner dimples
    line(ctx, [mx - w - 5, my - 12, mx - w, my - 5], lip, 4.5);
    line(ctx, [mx + w + 5, my - 12, mx + w, my - 5], lip, 4.5);
  };
  switch (f.mouth) {
    case 'grin':
      open(63, 58, 11, 20, true); break;
    case 'laugh': open(53, 78, 2, 13, true); break;
    case 'flash':
      open(71, 57, 14, 55, false);
      poly(ctx,[mx+28,my+3,mx+44,my,mx+40,my+27,mx+25,my+32],'#ffbc32');
      break;
    case 'gap':
      open(61, 57, 2, 19, true);
      poly(ctx,[mx-12,my+1,mx-3,my+2,mx-3,my+22,mx-15,my+22],'#6e1220');
      break;
    case 'snarl':
      ctx.beginPath(); ctx.moveTo(mx-53,my+5);
      ctx.quadraticCurveTo(mx+12,my+10,mx+61,my-23);
      ctx.bezierCurveTo(mx+50,my+28,mx+5,my+37,mx-53,my+5);
      ctx.fillStyle='#fff5df'; ctx.fill(); ctx.strokeStyle=INK; ctx.lineWidth=6; ctx.stroke();
      line(ctx,[mx+38,my-8,mx+31,my+3,mx+25,my-4],INK,4);
      break;
    case 'open': open(47, 58, 4, 13, true); break;
    case 'cat': open(39, 56, 'cat', 0, true); break;
    case 'smile': open(40, 34, 8, 30, false); break;
    case 'smirk':
      if (f.teeth) {
        open(54, 40, 9, 44, false);
        for (const tx of [-27, 0, 27]) line(ctx, [mx + tx, my - 2, mx + tx, my + 22], '#d8dde6', 2);
      } else {
        curve(ctx, mx - 36, my + 2, mx + 6, my + 20, mx + 42, my - 12, lip, 7.5);
        line(ctx, [mx + 39, my - 19, mx + 46, my - 9], lip, 5);
        line(ctx, [mx - 40, my - 3, mx - 35, my + 3], lip, 4.5);
      }
      break;
    default: // stern
      curve(ctx, mx - 33, my + 6, mx, my - 7, mx + 33, my + 6, lip, 7.5);
      curve(ctx, mx - 16, my + 26, mx, my + 21, mx + 16, my + 26, shade(skinOf(def), 0.72), 4);
  }
}

// Each driver has a signature expression and two smaller, cached reaction maps.
function faceMaterial(driver, mood = 'idle') {
  const key = 'face|' + driver.id + '|' + mood;
  const size = mood === 'idle' ? 512 : 256;
  return texMat(key, () => canvasTex(key, size, size, (ctx) => {
    ctx.scale(size/512,size/512);
    const f = {...driver.face};
    if (mood === 'blink') f.squint=true;
    if (mood === 'focus') {
      const mouth = {kai:'grin',momo:'snarl',duke:'flash',rikka:'snarl',bazza:'gap',lani:'smirk',tetsu:'stern',yuzu:'smile'};
      Object.assign(f, {wink:0, gaze:0, brow:'angry', lift:0, slant:13, lid:.18, mouth:mouth[driver.id] || 'snarl'});
    }
    if (mood === 'reel') Object.assign(f,{squint:true, mouth:'open', lift:0});
    const def = {...driver,face:f};
    const skin = skinOf(def), crease = shade(skin, 0.72);
    ctx.fillStyle = skin; ctx.fillRect(0, 0, 512, 512);
    // cheeks
    for (const s of [-1, 1]) {
      const g = ctx.createRadialGradient(256 + s * 132, 332, 4, 256 + s * 132, 332, 66);
      const a = f.blush ? 0.62 : 0.24;
      g.addColorStop(0, `rgba(255,96,110,${a})`); g.addColorStop(1, 'rgba(255,96,110,0)');
      ctx.fillStyle = g; ctx.fillRect(256 + s * 132 - 70, 260, 140, 140);
    }
    const [rx, ry] = f.eyeSize || (def.female ? [48, 58] : [44, 50]);
    const cy = 251, ex = def.id==='tetsu' ? 81 : def.id==='momo' ? 96 : 89;
    if (f.zinc) {
      curve(ctx,202,316,249,301,310,316,'#fff6da',18);
      curve(ctx,219,325,263,315,287,324,'#fffbe8',9);
    }
    if (def.id==='lani') el(ctx,372,310,6,6,0,INK);
    if (def.id==='rikka') {
      for(const x of [110,132]) line(ctx,[x,303,x-21,336],'#c1f433',10);
    }
    if (def.id==='duke') {
      // Sideburns and a tapered soul patch below the grin.
      for (const side of [-1,1]) {
        ctx.save(); ctx.translate(256,0); ctx.scale(side,1);
        poly(ctx,[218,119,256,141,256,364,189,308],hairOf(def));
        ctx.restore();
      }
      poly(ctx,[226,429,258,434,286,429,269,469,256,478,242,469],hairOf(def));
    }
    if (f.wrinkles) {
      curve(ctx, 196, 118, 256, 110, 316, 118, crease, 4);
      curve(ctx, 206, 142, 256, 135, 306, 142, crease, 4);
      for (const s of [-1, 1]) {
        curve(ctx, 256 + s * 44, 318, 256 + s * 68, 340, 256 + s * 62, 384, crease, 4.5);
        curve(ctx, 256 + s * (ex - 26), cy + ry + 12, 256 + s * ex, cy + ry + 20, 256 + s * (ex + 28), cy + ry + 10, crease, 3.5);
        line(ctx, [256 + s * (ex + rx + 12), cy - 6, 256 + s * (ex + rx + 26), cy - 12], crease, 3);
        line(ctx, [256 + s * (ex + rx + 12), cy + 6, 256 + s * (ex + rx + 26), cy + 10], crease, 3);
      }
      line(ctx, [249, 196, 247, 222], crease, 3.5);
      line(ctx, [263, 196, 265, 222], crease, 3.5);
    }
    if (f.freckles) {
      for (const s of [-1, 1]) {
        [[52, 306], [70, 316], [88, 304], [104, 318], [36, 316]].forEach(([dx, y]) => el(ctx, 256 + s * dx, y, 3.6, 3.2, 0, '#d98a52'));
      }
    }
    for (const s of [-1, 1]) {
      const cx = 256 + s * ex;
      if (!f.shades) drawEye(ctx, cx, cy, rx, ry, s, def);
      // brows
      const by = (f.shades ? 174 : cy - ry - 24) - (f.lift || 0)*s;
      const bc = f.browColor || (f.brow === 'soft' ? shade(def.hair, 0.6) : INK);
      let inY = 0, outY = 4, arch = 13, bw = 12;
      if (f.brow === 'angry') { inY = 25; outY = -10; arch = 7; bw = 19; }
      else if (f.brow === 'thick') { inY = 5; outY = 2; arch = 8; bw = 20; }
      if (f.wrinkles) { inY = 12; outY = -2; }
      ctx.save(); ctx.translate(cx,by); ctx.scale(s,1);
      ctx.beginPath(); ctx.moveTo(-43,inY+bw*.55);
      ctx.quadraticCurveTo(6,-arch+bw*.45,59,outY+5);
      ctx.quadraticCurveTo(18,-arch-bw*1.6,-44,inY-bw*.55);
      ctx.closePath(); ctx.fillStyle=bc; ctx.fill(); ctx.restore();
    }
    if (f.scar) {
      line(ctx, [346, 150, 366, 214], '#c46a52', 5);
      line(ctx, [346, 176, 368, 168], '#c46a52', 4);
      line(ctx, [350, 198, 370, 190], '#c46a52', 4);
    }
    ctx.save();
    ctx.translate(256, def.id==='tetsu' ? 377 : 362);
    ctx.rotate(({grin:-.13,flash:.08,smirk:-.08,gap:.06})[f.mouth] || 0);
    ctx.scale(1.36, 1.16); ctx.translate(-256, -367);
    drawMouth(ctx, def, 256, 367);
    ctx.restore();
  }), 0.6, {vertexColors:true});
}

// ---------------------------------------------------------------------------
// Hair (coordinates relative to the head centre)
// ---------------------------------------------------------------------------
// Hairline from [azimuth deg from the front, polar angle deg from the crown] keys
// (mirrored left/right). zig adds a jagged fringe within zigTo degrees of the front.
function hairline(keys, zig = 0, zigTo = 48) {
  return (a) => {
    let d = a / DEG;
    if (d > 180) d = 360 - d;
    let i = 0;
    while (i < keys.length - 2 && d > keys[i + 1][0]) i++;
    const k0 = keys[i], k1 = keys[i + 1];
    let th = lerp(k0[1], k1[1], smooth(clamp((d - k0[0]) / (k1[0] - k0[0]), 0, 1)));
    if (zig && d < zigTo) th += zig * (1 - Math.abs(((d / 11.25) % 2) - 1)) * Math.min(1, (zigTo - d) / 12);
    return th * DEG;
  };
}

const LINE_SHORT = [[0, 50], [40, 56], [58, 76], [68, 98], [77, 80], [95, 74], [112, 104], [180, 120]];

// Shell of hair hugging the skull from the crown down to a hairline; the rim tucks into the head.
function shell(hd, m, key, lineFn, k = 1.08, puff) {
  const g = surfGeo('shell|' + key, 56, key === 'pompadour' ? 16 : 10, (u, v, p) => {
    const a = u * TAU;
    const th = 0.02 + (lineFn(a) - 0.02) * v;
    let r = k;
    if (v > 0.9) { const e = (v - 0.9) / 0.1; r = lerp(k, 0.985, e * e); }
    if (puff) r *= puff(a, th);
    const st = Math.sin(th);
    p.set(Math.sin(a) * st * R * r, Math.cos(th) * R * HEAD_SY * r, Math.cos(a) * st * R * r);
  }, true);
  return add(hd, g, m);
}

// Sheet of long hair: follows the skull from polar angle th0, then hangs to y = yb.
function curtain(hd, m, key, a0, a1, o) {
  const k = o.k || 1.09, thE = 100 * DEG, split = 0.28;
  const g = surfGeo('curtain|' + key, o.nu || 40, o.nv || 14, (u, v, p) => {
    const a = lerp(a0, a1, u) * DEG;
    const edge = Math.min(u, 1 - u) < 0.1 ? 1 - Math.min(u, 1 - u) / 0.1 : 0;
    let rho, y;
    if (v < split) {
      const th = lerp(o.th0 * DEG, thE, v / split);
      rho = R * k * Math.sin(th); y = R * HEAD_SY * k * Math.cos(th);
    } else {
      const s = (v - split) / (1 - split);
      const yE = R * HEAD_SY * k * Math.cos(thE), rE = R * k * Math.sin(thE);
      const yb = o.yb + (o.jag || 0) * Math.sin(a * 9) + (o.frontDrop || 0) * Math.abs(Math.cos(a / 2));
      y = lerp(yE, yb, s);
      rho = rE * (1 + (o.flare || 0) * Math.sin(s * Math.PI * 0.6)) + (o.wave || 0) * Math.sin(s * Math.PI * (o.waves || 3) + a * 4) * s;
      rho *= 1 - 0.2 * Math.pow(s, 5);
    }
    rho *= 1 - 0.1 * edge * edge;
    p.set(Math.sin(a) * rho, y, Math.cos(a) * rho);
  });
  return add(hd, g, m);
}

function hairMat(color) {
  return texMat('strands:'+color,()=>canvasTex('hair-strands',256,128,(ctx)=>{
    ctx.fillStyle='#fff';ctx.fillRect(0,0,256,128);
    for(let i=0;i<256;i++) {
      const intensity=.08+.034*Math.cos(i*TAU*12/256)+.033*Math.sin(i*TAU*31/256)+.035*Math.sin(i*TAU*61/256);
      ctx.fillStyle='rgba(41,17,8,'+intensity+')';ctx.fillRect(i,0,1,128);
    }
  }),.43,{color});
}

const HAIR = {
  spikes(hd, def, hm) {
    hm = hairMat(mix(def.hair, '#ffed92', 0.25));
    shell(hd, hm, 'short', hairline(LINE_SHORT), 1.08);
    const deep = hairMat(mix(def.hair, '#d9880c', 0.56));
    const S = [
      [0, 1, 0.1, 0.30, 0.085], [0, 0.8, 0.65, 0.24, 0.08], [0.72, 0.72, 0.2, 0.28, 0.08], [-0.72, 0.72, 0.2, 0.28, 0.08],
      [1, 0.22, -0.05, 0.25, 0.075], [-1, 0.22, -0.05, 0.25, 0.075], [0, 0.6, -0.8, 0.28, 0.085],
      [0.68, 0.45, -0.62, 0.25, 0.08], [-0.68, 0.45, -0.62, 0.25, 0.08], [0, -0.05, -1, 0.2, 0.075],
      [0.42, 0.95, -0.3, 0.29, 0.075], [-0.42, 0.95, -0.3, 0.29, 0.075], [0.45, 0.62, 0.7, 0.2, 0.065], [-0.45, 0.62, 0.7, 0.2, 0.065],
      [0.9, -0.2, -0.45, 0.18, 0.07], [-0.9, -0.2, -0.45, 0.18, 0.07], [0.55, -0.15, -0.9, 0.17, 0.07], [-0.55, -0.15, -0.9, 0.17, 0.07],
    ];
    S.forEach(([dx, dy, dz, len, r], i) => {
      const n = Math.hypot(dx, dy, dz);
      spike(hd, i % 4 === 3 ? deep : hm, (dx / n) * 0.12, (dy / n) * 0.125, (dz / n) * 0.12, dx, dy, dz, len*.89, r);
    });
    for (const d of [-1,1]) {
      tube(hd,hm,'part'+d,[[0,.112,.139],[.061*d,.11,.141],[.097*d,.069,.141],[.104*d,-.004,.134]],
        t=>.037*(1-t**2)+.002,12,12);
    }
    // fringe tufts over the forehead
    spike(hd, hm, 0.03, 0.125, 0.12, 0.5, -0.15, 0.75, 0.13, 0.055);
    spike(hd, deep, -0.045, 0.125, 0.115, -0.6, -0.2, 0.7, 0.12, 0.05);
    spike(hd, hm, 0.1, 0.1, 0.08, 0.9, -0.3, 0.4, 0.1, 0.045);
    spike(hd, hm, -0.105, 0.1, 0.075, -0.9, -0.3, 0.4, 0.1, 0.045);
  },
  pompadour(hd, def, hm) {
    // one continuous shell that swells into a big quiff over the forehead
    const gloss = hairMat(def.hair);
    for(let i=0;i<7;i++){
      const x=(i-3)*.032;
      tube(hd,gloss,'quiff'+i,[[x,.117,.087],[x-.022,.158,.15],[x-.032,.207-i*.009,.107],[x,.165,.006]],
        t=>.046+.009*Math.sin(t*Math.PI),9,12);
    }
    const D = new THREE.Vector3(0, Math.cos(52 * DEG), Math.sin(52 * DEG)), d = new THREE.Vector3();
    shell(hd, gloss, 'pompadour', hairline([[0, 60], [40, 62], [58, 78], [68, 98], [77, 80], [95, 74], [112, 104], [180, 120]]), 1.07, (a, th) => {
      d.set(Math.sin(a) * Math.sin(th), Math.cos(th), Math.cos(a) * Math.sin(th));
      const ang = Math.acos(clamp(d.dot(D), -1, 1));
      const side = Math.abs(Math.sin(a)) * Math.sin(th);
      return 1 + 0.64 * Math.exp(-Math.pow(ang / 0.78, 2)) * (1 - 0.2 * side) + 0.07 * Math.exp(-Math.pow((th - 0.4) / 0.7, 2));
    });
  },
  buns(hd, def, hm) {
    shell(hd, hm, 'bangs', hairline([[0, 71], [44, 71], [56, 80], [70, 83], [95, 78], [112, 108], [180, 122]]), 1.09);
    const acc = std(def.accentColor, 0.6);
    for (const d of [-1,1]) tube(hd,hm,'wisps'+d,[[d*.12,.134,0],[d*.19,.116,.02],[d*.24,.059,.023]],
      t=>.024*(1-t*t)+.001,8,10);
    for (const s of [-1, 1]) {
      ball(hd, hm, s * 0.129, 0.196, -0.02, 0.088, 0.081, 0.088, 16, 12);
      const tie = torus(hd, acc, s * 0.098, 0.158, -0.018, 0.04, 0.014, 8, 18);
      tie.rotation.set(Math.PI / 2, s * -0.5, 0);
      tube(hd, hm, 'momoLock' + s, [[s * 0.142, 0.06, 0.085], [s * 0.163, -0.04, 0.085], [s * 0.158, -0.14, 0.075], [s * 0.14, -0.215, 0.07]],
        (t) => 0.03 - 0.016 * t, 10, 12);
    }
  },
  mohawk(hd, def, hm) {
    shell(hd, std(mix(skinOf(def), '#120b0a', 0.5), 0.75), 'buzz', hairline([[0, 48], [55, 62], [78, 76], [95, 74], [118, 100], [180, 116]]), 1.014);
    const deep = std(shade(def.hair, 0.72), 0.5);
    for(const d of [-1,1]) {
      spike(hd,hm,0,.131,.025,.13*d,1,-.08,.235,.05,.45);
    }
    const A = [-52, -30, -8, 14, 36, 58, 80, 102, 122];
    const L = [0.14, 0.21, 0.27, 0.3, 0.3, 0.27, 0.23, 0.18, 0.13];
    A.forEach((deg, i) => {
      const a = deg * DEG;
      const dy = Math.cos(a), dz = -Math.sin(a);
      spike(hd, i % 2 ? deep : hm, 0, dy * 0.135, dz * 0.13, 0, dy, dz, L[i], 0.085, 0.42);
    });
  },
  // Bazza: teal bandana over long blond surfer hair
  capshag(hd, def, hm) {
    shell(hd, hm, 'underBandana', hairline([[0, 66], [44, 70], [58, 62], [180, 62]], 9, 46), 1.045);
    shell(hd, bandanaMaterial(def), 'bandana', hairline([[0, 55], [50, 60], [90, 70], [140, 84], [180, 88]]), 1.1);
    const ban = std(def.accentColor, 0.8);
    ball(hd, ban, 0, 0.0, -0.185, 0.035, 0.03, 0.028, 12, 8);
    for (const s of [-1, 1]) {
      tube(hd, ban, 'banTail' + s, [[0, 0, -0.185], [s * 0.04, -0.035, -0.215], [s * 0.065, -0.1, -0.225], [s * 0.06, -0.15, -0.215]],
        (t) => 0.012 + 0.012 * Math.sin(t * Math.PI), 8, 10);
    }
    curtain(hd, std(def.hair, 0.5, { side: THREE.DoubleSide }), 'bazza', 48, 312, { th0: 58, yb: -0.215, k: 1.07, flare: 0.18, wave: 0.01, waves: 2.5, jag: 0.018, nu: 44 });
    for (const s of [-1, 1]) {
      for (let i=0; i<3; i++) spike(hd,hm,s*.13,-.046-i*.031,.018-i*.04,
        s*(.59+i*.2),-1,.04,.156,.045);
      tube(hd, hm, 'bazLock' + s, [[s * 0.125, 0.07, 0.105], [s * 0.158, -0.02, 0.09], [s * 0.168, -0.12, 0.07], [s * 0.15, -0.2, 0.06]],
        (t) => 0.032 - 0.016 * t, 10, 12);
    }
  },
  long(hd, def, hm) {
    const sheen = hairMat(def.hair);
    shell(hd, sheen, 'parted', hairline([[0, 46], [22, 56], [42, 78], [54, 98], [180, 100]]), 1.09,
      (a, th) => 1 + 0.035 * Math.sin(th) * Math.abs(Math.sin(a)));
    curtain(hd, std(def.hair, 0.42, { side: THREE.DoubleSide }), 'lani', 38, 322,
      { th0: 62, yb: -0.4, k: 1.1, flare: 0.26, wave: 0.014, waves: 3.2, jag: 0.012, nu: 40, nv: 13 });
    for (const s of [-1, 1]) {
      tube(hd, sheen, 'laniLock' + s, [[s * 0.09, 0.115, 0.125], [s * 0.15, 0.02, 0.105], [s * 0.172, -0.12, 0.1], [s * 0.19, -0.22, 0.058], [s * 0.174, -0.317, 0.064]],
        (t) => 0.043 - 0.012 * t + 0.009 * Math.sin(t * 17), 10, 16);
    }
  },
  // Tetsu: tall white chef hat with a red band over short grey hair
  flattop(hd, def, hm) {
    shell(hd, std(mix(def.hair, '#8b8e94', 0.6), 0.5), 'short', hairline(LINE_SHORT), 1.045);
    const hat = new THREE.Group();
    hat.position.set(0, 0.07, -0.008);
    hat.rotation.x = -0.07;
    hd.add(hat);
    const g = geo('toque', () => {
      const c = new THREE.SplineCurve([[0.166, 0.0], [0.168, 0.05], [0.172, 0.15], [0.186, 0.21], [0.2, 0.255], [0.19, 0.295], [0.13, 0.318], [0, 0.322]].map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)));
      const lg = new THREE.LatheGeometry(c.getSpacedPoints(16).map((p) => { p.x = Math.max(0, p.x); return p; }), 48, Math.PI);
      const P = lg.attributes.position;
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
        const w = smooth(clamp((y - 0.04) / 0.08, 0, 1)) * smooth(clamp((0.31 - y) / 0.06, 0, 1));
        const f = 1 + 0.035 * w * Math.cos(Math.atan2(x, z) * 12);
        P.setXYZ(i, x * f, y, z * f);
      }
      lg.computeVertexNormals();
      return lg;
    });
    add(hat, g, std('#ffffff', 0.85));
    const band = latheGeo('toqueBand', [[0.172, -0.004], [0.176, 0.002], [0.177, 0.046], [0.172, 0.052]], 0, 32);
    add(hat, band, std(def.accentColor, 0.7));
  },
  twintails(hd, def, hm) {
    shell(hd, hm, 'zigbangs', hairline([[0, 62], [46, 66], [58, 80], [72, 84], [95, 78], [112, 108], [180, 122]], 11, 50), 1.09);
    const tie = std('#fff6df', 0.5);
    for (const s of [-1, 1]) {
      ball(hd, tie, s * 0.161, 0.106, 0.009, 0.039, 0.039, 0.039, 12, 8);
      tube(hd, hm, 'yuzuTail' + s,
        [[s * 0.122, 0.083, -0.035], [s * 0.218, 0.126, -0.045], [s * 0.335, 0.06, -0.05], [s * 0.37, -0.12, -0.045], [s * 0.4, -0.23, -0.035], [s * 0.46, -0.351, -0.03]],
        (t) => 0.004 + 0.046 * (1-t) + 0.066 * Math.sin(Math.PI * Math.pow(t, 0.76)), 12, 22);
    }

  },
};

// ---------------------------------------------------------------------------
// Character builder
// ---------------------------------------------------------------------------
function findDef(id) {
  if (id && typeof id === 'object') return id;
  return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
}

function torsoGeometry(def) {
  const p = def.female
    ? [[0.162, -0.014], [0.177, -0.018], [0.173, -0.006], [0.154, 0.04], [0.166, 0.19], [0.182, 0.31], [0.170, 0.375], [0.125, 0.425], [0.065, 0.446], [0, 0.45]]
    : [[0.179, -0.086], [0.196, -0.094], [0.195, -0.06], [0.19, 0.03], [0.186, 0.18], [0.2, 0.31], [0.188, 0.375], [0.14, 0.425], [0.07, 0.446], [0, 0.45]];
  return geo('torso|' + (def.female ? 'f' : 'm'), () => {
    const c = new THREE.SplineCurve(p.map(([r, y]) => new THREE.Vector2(r, y)));
    const pts = c.getSpacedPoints(20);
    for (const q of pts) q.x = Math.max(0, q.x);
    const g = new THREE.LatheGeometry(pts, 28);
    const P = g.attributes.position, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) U.setY(i, (P.getY(i) - SHIRT_Y0) / (SHIRT_Y1 - SHIRT_Y0));
    return g;
  });
}

// Folded camp collar around the neck, open at the front, with pointed tips.
function collarGeometry() {
  const a0 = 0.52;
  return geo('collarUv', () => {
    const g = collarRaw(a0);
    const U = g.attributes.uv;   // stay on the printed part of the shirt
    for (let i = 0; i < U.count; i++) U.setXY(i, 0.2 + 0.6 * U.getX(i), 0.74 + 0.2 * U.getY(i));
    return g;
  });
}

function collarRaw(a0) {
  return surfGeo('collar', 30, 6, (u, v, p) => {
    const a = lerp(a0, TAU - a0, u);
    const front = Math.pow(clamp(1 - (Math.min(a, TAU - a) - a0) / 0.75, 0, 1), 1.4);
    const L = 0.076 + 0.024 * front, drop = 0.062 + 0.043 * front;
    let rho, y;
    if (v < 0.3) { const t = v / 0.3; rho = lerp(0.06, 0.08, t); y = lerp(0.435, 0.466, t); }
    else { const t = (v - 0.3) / 0.7; rho = 0.08 + L * t; y = 0.466 + 0.008 * Math.sin(Math.PI * t) - drop * Math.pow(t, 1.3); }
    p.set(Math.sin(a) * rho, y, Math.cos(a) * rho * 0.68);
  });
}

function dressHead(hd, def, skin) {
  // Jaw breadth, cheek fullness, nose width, projection and chin length.
  const [jawWidth, cheek, nose, tip, chin] = ({
    kai:   [.03,.015,.135,.13,  .01],
    momo:  [-.11,.095,.105,.08,-.08],
    duke:  [.31,.075,.195,.16, .015],
    rikka: [-.17,.01,.117,.12, .03],
    bazza: [.13,.02,.155,.145,.055],
    lani:  [-.13,.045,.12,.115,-.01],
    tetsu: [.23,0,.14,.185,.08],
    yuzu:  [-.04,.08,.10,.09,-.06],
  })[def.id] || [0,0,.125,.119,0];
  function sculptHead(g, features) {
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      const jaw = smooth(clamp((-y-.14)/.86,0,1));
      const bridge=features ? tip*Math.exp(-((x/nose)**2+((y+.28)/.12)**2))
        +.039*Math.exp(-((x/.1)**2+((y+.21)/.22)**2)) : 0;
      const cheeks = cheek*Math.exp(-(((y+.34)/.24)**2));
      p.setXYZ(i,x*(1+(jawWidth-.15)*jaw+cheeks),y*(1+chin*jaw),z*(1-.045*jaw)+bridge);
    }
    g.computeVertexNormals();
    return g;
  }
  const skull=add(hd,geo('cranium:'+def.id,()=>sculptHead(new THREE.SphereGeometry(1,36,28),false)),skin);
  skull.scale.set(R,R*HEAD_SY,R);
  skull.name = 'skull';
  const faceG = geo('face:'+def.id, () => sculptHead(new THREE.SphereGeometry(1, 36, 28, Math.PI / 2 - 1.1, 2.2, Math.PI * 0.22, Math.PI * 0.62),true));
  const face = add(hd, faceG, faceMaterial(def));
  face.scale.set(R * 1.008, R * HEAD_SY * 1.008, R * 1.008);
  face.name = 'face';
  // ears + nose
  for (const s of [-1, 1]) {
    const ear = ball(hd, skin, s * R * 0.97, -0.018, -0.008, 0.02, 0.04, 0.03, 12, 8);
    ear.rotation.y = s * -0.35;
  }

  const f = def.face || {};
  (HAIR[def.hairStyle] || HAIR.spikes)(hd, { ...def, hair: hairOf(def) }, hairMat(hairOf(def)));

  if (def.id === 'momo' || def.id === 'yuzu') {
    for (let i=-4; i<=4; i++) {
      const a=i*0.157, x=Math.sin(a), z=Math.cos(a);
      tube(hd, std(shade(hairOf(def), i%2 ? 0.94 : 1),0.44), 'fringe'+i,
        [[x*.084,.161,z*.084],[x*.145,.119,z*.145],[x*.173,.061,z*.173]],
        t=>.015+.006*Math.sin(t*Math.PI), 8, 7);
    }
  }
  const ex = def.extras || [];
  if (ex.includes('shades') || f.shades) {
    const dark = std('#281f38', .22, { metalness: .17 });
    const glint = std('#b7defe', .32);
    const lensG = geo('shadeLens', () => {
      const w = 0.046, h = 0.03, r = 0.016;
      const sh = new THREE.Shape();
      sh.moveTo(-w + r, h); sh.lineTo(w - r, h); sh.quadraticCurveTo(w, h, w, h - r);
      sh.lineTo(w * 0.9, -h + r * 1.3); sh.quadraticCurveTo(w * 0.85, -h, w * 0.6, -h);
      sh.lineTo(-w * 0.6, -h); sh.quadraticCurveTo(-w * 0.85, -h, -w * 0.9, -h + r * 1.3);
      sh.lineTo(-w, h - r); sh.quadraticCurveTo(-w, h, -w + r, h);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.005, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 6 });
      g.translate(0, 0, -0.004);
      return g;
    });
    for (const s of [-1, 1]) {
      const lens = add(hd, lensG, dark, s * 0.063, -0.005, 0.163);
      lens.rotation.y = s * 0.33;
      for (const offset of [-.021,-.008]) {
        const reflection = ball(hd,glint,s*.063+offset,-.001,.17-s*.34*offset,.0025,.017,.0016,8,6);
        reflection.rotation.order='YXZ';
        reflection.rotation.y=s*.33;
        reflection.rotation.z=-.5;
      }
      tube(hd, dark, 'shadeArm' + s, [[s * 0.108, 0.012, 0.145], [s * 0.15, 0.012, 0.08], [s * 0.168, 0.008, 0.0]], 0.006, 6, 6);
    }
    tube(hd, dark, 'shadeBridge', [[-0.022, 0.012, 0.174], [0, 0.016, 0.18], [0.022, 0.012, 0.174]], 0.006, 6, 4);
  }
  if (f.glasses) {
    const rim = std('#ac412d', 0.25);
    const lens = std('#ffffff', 0.05, { transparent: true, opacity: 0.16, depthWrite: false });
    for (const s of [-1, 1]) {
      const t = torus(hd, rim, s * 0.062, -0.009, 0.158, 0.047, 0.005, 8, 28);
      t.rotation.y = s * 0.36;
      const l = add(hd, geo('lensDisc', () => new THREE.CircleGeometry(0.046, 20)), lens, s * 0.062, -0.009, 0.158);
      l.rotation.y = s * 0.36;
      tube(hd, rim, 'glassArm' + s, [[s * 0.106, -0.006, 0.146], [s * 0.15, 0.0, 0.08], [s * 0.168, 0.004, 0.0]], 0.005, 6, 6);
    }
    tube(hd, rim, 'glassBridge', [[-0.018, -0.004, 0.178], [0, 0.002, 0.183], [0.018, -0.004, 0.178]], 0.0055, 6, 4);
  }
  if (ex.includes('earrings')) {
    const gold = std('#ffc531', 0.25, { metalness: 0.85 });
    for (const s of [-1, 1]) torus(hd, gold, s * 0.172, -0.078, -0.004, 0.024, 0.0055, 8, 20);
  }
  if (ex.includes('flower')) {
    const petal = std('#ff4f8b', 0.7);
    const n = new THREE.Vector3(0.78, 0.42, 0.46).normalize();
    const u = new THREE.Vector3().crossVectors(n, Y_AXIS).normalize();
    const w = new THREE.Vector3().crossVectors(n, u);
    const c = n.clone().multiplyScalar(R * 1.16);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      const b = ball(hd, petal, c.x + (u.x * Math.cos(a) + w.x * Math.sin(a)) * 0.04, c.y + (u.y * Math.cos(a) + w.y * Math.sin(a)) * 0.04,
        c.z + (u.z * Math.cos(a) + w.z * Math.sin(a)) * 0.04, 0.036, 0.036, 0.018, 12, 8);
      b.quaternion.setFromUnitVectors(Z_AXIS, n);
    }
    ball(hd, std('#ffe45e', 0.6), c.x + n.x * 0.016, c.y + n.y * 0.016, c.z + n.z * 0.016, 0.018, 0.018, 0.018, 10, 8);
  }
}

function dressHand(fore, skin, s, T) {
  const k = 0.78 + 0.22 * T;
  const y0 = -(FORE - 0.02);
  ball(fore, skin, 0, y0 - 0.045 * k, 0.004, 0.027 * k, 0.047 * k, 0.041 * k, 12, 8);
  const fz = [0.028, 0.0095, -0.009, -0.027], fl = [0.034, 0.04, 0.037, 0.028];
  for (let i = 0; i < 4; i++) {
    const fg = limb(fore, skin, 0.0118 * k, 0.0098 * k, fl[i] * k, 6, 2);
    fg.position.set(-s * 0.003, y0 - 0.074 * k, fz[i] * k);
    fg.rotation.z = -s * 0.42;
  }
  const th = limb(fore, skin, 0.0135 * k, 0.0115 * k, 0.032 * k, 6, 2);
  th.position.set(-s * 0.006, y0 - 0.03 * k, 0.034 * k);
  aimDown(th, -s * 0.35, -0.72, 0.6);
}

// Only the posed arm changes geometry. Driving and action poses retain the grip.
const signs = {kai:'R', momo:'R', bazza:'R', yuzu:'L'};
function greeting(id, skin) {
  const hand=new THREE.Group();
  const side=signs[id]==='R'?-1:1;
  const wave=id==='momo', peace=id==='yuzu', shaka=id==='bazza';
  ball(hand,skin,0,.033,0,.044,.049,.026,14,10);
  for (let i=0;i<4;i++){
    const x=(i-1.5)*.021*side;
    const high=wave || (peace && i<2) || (shaka && i===3);
    const length=high?[.060,.068,.057,.047][i]:.023;
    const finger=limb(hand,skin,.0125,.0095,length,8,3);
    finger.position.set(x,.06,0);
    const fan=peace?(i===0?-.35:.32):shaka?.85:(i-1.5)*.24;
    aimDown(finger,side*fan,high?1:0.12,high?.04:.95);
    if(!high) ball(hand,skin,x,.056,.022,.0125,.018,.013,9,6);
  }
  const thumb=limb(hand,skin,.017,.013,peace?.038:.058,9,3);
  thumb.position.set(-side*.03,.035,.007);
  aimDown(thumb,side*(peace?.82:wave||shaka?-1:-.14),peace?.35:wave||shaka?.6:1,.28);
  hand.updateMatrixWorld(true);
  return mergeParts(hand.children.map(m=>({geometry:m.geometry,matrix:m.matrixWorld})));
}

function dressFoot(foot, def, skin, s, T) {
  const k = 0.75 + 0.25 * T;
  const white = std('#ffffff', 0.7);
  if (def.shoes === 'sneakers') {
    const shoe = std(pop(def.flops), 0.7);
    const upper = def.flops === '#ffffff' ? std('#f4f6fb', 0.7) : shoe;
    const sole = add(foot, puckGeo(), white, 0, -FOOT_H + 0.016, 0.045);
    sole.scale.set(0.068 * k, 0.032, 0.132);
    ball(foot, upper, 0, -FOOT_H + 0.062, 0.05, 0.065 * k, 0.042, 0.116, 14, 10);
    ball(foot, upper, 0, -0.03, -0.02, 0.05 * k, 0.052, 0.058, 12, 8);
    ball(foot, white, 0, -FOOT_H + 0.05, 0.128, 0.043 * k, 0.028, 0.042, 12, 8);
    const cuff = torus(foot, white, 0, 0.012, -0.012, 0.04 * k, 0.014, 8, 16);
    cuff.rotation.x = Math.PI / 2;
    const lace = def.flops === '#ffffff' ? std(def.accentColor, 0.7) : white;
    for (let i = 0; i < 3; i++) {
      tube(foot, lace, 'lace', [[-0.02, 0, 0], [0, 0.004, 0], [0.02, 0, 0]], 0.0045, 6, 4).position.set(0, -FOOT_H + 0.103 - i * 0.008, 0.045 + i * 0.026);
    }
    return;
  }
  const flop = std(def.flops === '#111111' ? '#1c1c22' : pop(def.flops), 0.75);
  const strap = std(shade(def.flops, 0.6) === '#000000' ? '#3a3a44' : shade(def.flops, 0.62), 0.6);
  const sole = add(foot, puckGeo(), flop, 0, -FOOT_H + 0.013, 0.045);
  sole.scale.set(0.066 * k, 0.026, 0.132);
  const top = -FOOT_H + 0.026;
  ball(foot, skin, 0, top + 0.028, 0.055, 0.051 * k, 0.031, 0.1, 12, 8);
  ball(foot, skin, 0, -0.032, -0.02, 0.04 * k, 0.045, 0.047, 10, 8);
  // toes
  const tx = [-0.027, -0.009, 0.008, 0.024], tr = [0.012, 0.0125, 0.013, 0.0155];
  for (let i = 0; i < 4; i++) ball(foot, skin, -s * tx[i] * k, top + 0.014, 0.148 + (i === 3 ? 0.004 : -0.012 + i * 0.006), tr[i], tr[i] * 0.95, tr[i] * 1.3, 6, 4);
  for (const d of [-1, 1]) {
    tube(foot, strap, 'strap' + d, [[-0 + d * 0.004, top + 0.03, 0.125], [d * 0.03 * 1, top + 0.062, 0.075], [d * 0.05, top + 0.03, 0.01], [d * 0.052, top + 0.002, -0.005]], 0.0075, 5, 8)
      .scale.set(k, 1, 1);
  }
}

// Builds the full (unbaked) model into a rig.
function dress(rig, def) {
  const B = def.build || {};
  const W = B.w || 1, T = B.limb || 1;
  const belly = B.belly || 1;
  const skin = std(skinOf(def), 0.6);
  const shirt = shirtMaterial(def);
  const shorts = shortsMaterial(def);
  const style = def.shirtStyle || 'camp';
  const { hips, torso, head } = rig;

  // pelvis (rounded, bottom at -BUTT)
  const pelvisG = latheGeo('pelvis', [[0, -BUTT], [0.07, -BUTT + 0.002], [0.135, -0.08], [0.16, -0.04], [0.15, 0.01], [0.12, 0.06], [0.07, 0.085], [0, 0.09]], 12, 20, { uv: [0, 1, 0.35, 1] });
  const pelvis = add(hips, pelvisG, shorts);
  pelvis.scale.set(W, 1, 0.6 * (belly > 1 ? 1.14 : 1));

  // torso (shirt), collar, neck
  const zs = 0.62 * belly;
  const tm = add(torso, torsoGeometry(def), shirt);
  tm.scale.set(W, 1, zs);
  if (style !== 'tee') {
    const col = add(torso, collarGeometry(), shirt);
    col.scale.set(1, 1, belly > 1 ? 1.2 : 1);
  }
  limb(torso, skin, 0.063 * (0.7 + 0.3 * T), 0.066 * (0.7 + 0.3 * T), 0.1, 14, 3).position.set(0, 0.5, 0);

  const hd = new THREE.Group();
  hd.name = 'headCentre';
  hd.position.set(0, HEAD_C, 0);
  head.add(hd);
  dressHead(hd, def, skin);

  const ex = def.extras || [];
  if (ex.includes('lei')) {
    const cols = ['#ff5fa2', '#ffffff', '#ffd23f', '#ff7a1a', '#b26bff'].map((c) => std(c, 0.75));
    const n = 20;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, ca = Math.cos(a);
      const x=Math.sin(a)*.164*W,y=.395-.069*ca-.052*Math.max(0,ca)**2,z=ca*.138;
      for (let k=0;k<5;k++) {
        const b=k*TAU/5+i;
        ball(torso,cols[i%5],x+Math.cos(b)*.019,y+Math.sin(b)*.019,z,.015,.016,.014,7,5);
      }
      ball(torso,cols[2],x,y,z+.011,.012,.012,.011,7,5);
    }
  }
  if (ex.includes('necklace')) {
    const nk = torus(torso, std('#fff8e7', 0.4), 0, 0.418, 0.012, 0.082, 0.0085, 8, 28);
    nk.rotation.x = Math.PI / 2 + 0.42;
    nk.scale.set(1, 0.8, 1);
  }

  // arms (L = character's left = +X)
  const sleeveG = (r) => latheGeo('sleeve' + r.toFixed(3), [[r * 0.88, -0.15], [r, -0.158], [r * 0.97, -0.1], [r * 0.9, -0.03], [r * 0.82, 0.02], [r * 0.55, 0.062], [0, 0.078]], 9, 14, { uv: [0.3, 0.72, 0.42, 0.8] });
  for (const s of [1, -1]) {
    const side = s > 0 ? 'L' : 'R';
    const arm = rig['arm' + side], fore = rig['forearm' + side];
    add(arm, sleeveG(0.084 * (0.45 + 0.55 * T)), shirt);
    limb(arm, skin, 0.061 * T, 0.046 * T, UPPER);
    add(fore, latheGeo('fore:'+T,[[0,-.25],[.031,-.231],[.033,-.203],[.042,-.137],
      [.052,-.065],[.046,0],[.034,.028],[0,.046]].map(([r,y])=>[r*T,y]),17,14),skin);
    const hand=new THREE.Group();
    fore.add(hand);
    hand.name="regular";
    dressHand(hand, skin, s, T);
  }

  // legs
  const shortsLen = def.female ? 0.202 : 0.317;
  const rt = 0.098, rb = def.female ? 0.096 : 0.098;
  const legG = latheGeo('shortLeg' + shortsLen, [[rb * 0.86, -shortsLen + 0.012], [rb, -shortsLen], [lerp(rt, rb, 0.5), -shortsLen * 0.5], [rt, 0], [rt * 0.8, rt * 0.4], [0, rt * 0.62]], 10, 14, { uv: [0, 1, 0, 1] });
  for (const s of [1, -1]) {
    const side = s > 0 ? 'L' : 'R';
    const leg = rig['leg' + side], shin = rig['shin' + side], foot = rig['foot' + side];
    const sh = add(leg, legG, shorts);
    sh.scale.set(T, 1, T);
    // Continuous silhouettes around the knee and calf.
    add(leg, latheGeo('thigh:'+T,[[0,-.454],[.044,-.432],[.055,-.394],[.056,-.351],
      [.071,-.257],[.082,-.138],[.08,-.05],[.04,0],[0,.02]].map(([r,y])=>[r*T,y]),16,14),skin);
    const calf=add(shin, latheGeo('calf:'+T,[[0,-.406],[.034,-.386],[.033,-.34],
      [.045,-.232],[.056,-.151],[.057,-.101],[.052,-.036],[.054,0],[.038,.031],[0,.046]]
      .map(([r,y])=>[r*T,y]),20,16),skin);
    calf.scale.z=1.08;
    dressFoot(foot, def, skin, s, T);
  }
}

// ---------------------------------------------------------------------------
// Baking: merge every mesh under a joint into one geometry per material
// ---------------------------------------------------------------------------
const JOINTS = ['hips', 'torso', 'head', 'armL', 'armR', 'forearmL', 'forearmR', 'legL', 'legR', 'shinL', 'shinR', 'footL', 'footR'];

function mergeParts(items) {
  let nv = 0, ni = 0;
  for (const it of items) {
    const n = it.geometry.attributes.position.count;
    nv += n; ni += it.geometry.index ? it.geometry.index.count : n;
  }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let vo = 0, io = 0;
  for (const it of items) {
    const g = it.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const e = it.matrix.elements, ne = _m3.getNormalMatrix(it.matrix).elements;
    const flip = it.matrix.determinant() < 0;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const o = (vo + i) * 3;
      pos[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
      pos[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      pos[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      let a = ne[0] * nx + ne[3] * ny + ne[6] * nz, b = ne[1] * nx + ne[4] * ny + ne[7] * nz, c = ne[2] * nx + ne[5] * ny + ne[8] * nz;
      const l = Math.hypot(a, b, c) || 1;
      nor[o] = a / l; nor[o + 1] = b / l; nor[o + 2] = c / l;
      if (U) { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i); }
    }
    const I = g.index, n = I ? I.count : P.count;
    for (let k = 0; k < n; k += 3) {
      const a = I ? I.getX(k) : k, b = I ? I.getX(k + 1) : k + 1, c = I ? I.getX(k + 2) : k + 2;
      idx[io++] = vo + a; idx[io++] = vo + (flip ? c : b); idx[io++] = vo + (flip ? b : c);
    }
    vo += P.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

function bake(rig) {
  const jointSet = new Set(JOINTS.map((j) => rig[j]));
  jointSet.add(rig.root);
  const parts = [];
  let tris = 0;
  const walk = (node, mat, byMat, hand=false) => {
    for (const child of node.children) {
      if (jointSet.has(child)) continue;
      child.updateMatrix();
      const m = new THREE.Matrix4().multiplyMatrices(mat, child.matrix);
      if (child.isMesh) {
        let list = byMat.get(child.material);
        if (!list) { list = []; byMat.set(child.material, list); }
        list.push({ geometry: child.geometry, matrix: m, name: child.name, hand });
      }
      walk(child, m, byMat, hand || child.name==='regular');
    }
  };
  for (const j of JOINTS) {
    const byMat = new Map();
    walk(rig[j], new THREE.Matrix4(), byMat);
    for (const [material, list] of byMat) {
      const geometry = mergeParts(list);
      tris += geometry.index.count / 3;
      // Warm occlusion under hair, hems, sleeves and near the soles.
      const pos=geometry.attributes.position, nor=geometry.attributes.normal;
      const colors=new Float32Array(pos.count*3);
      for(let k=0;k<pos.count;k++){
        const y=pos.getY(k), x=Math.abs(pos.getX(k));
        let ao=1-.15*Math.max(0,-nor.getY(k));
        if (j==='head') {
          ao*=.79+.21*smooth(clamp((y-.11)/.25,0,1));
          if(list[0].name==='face') ao*=1-.21*smooth(clamp((y-.165)/.08,0,1));
        } else if(j==='torso') {
          ao*=1-.36*smooth(clamp((y-.295)/.15,0,1))*(1-smooth(clamp(x/.16,0,1)));
        } else if(j.startsWith('arm')) ao*=1-.3*Math.exp(-(((y+.153)/.06)**2));
        else if(j.startsWith('leg')) ao*=1-.27*Math.exp(-(((y+.086)/.083)**2));
        else if(j.startsWith('foot')) ao*=.67+.33*clamp((y+.07)/.09,0,1);
        colors.set([ao,ao**1.13,ao**1.23],k*3);
      }
      geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
      material.vertexColors=true;
      const named = list.find((it) => it.name);
      const part={ joint: j, geometry, material, name: named ? named.name : '' };
      if (j==='forearm'+signs[rig.id] && list.some(it=>it.hand)) {
        part.bare=mergeParts(list.filter(it=>!it.hand));
        part.sign=greeting(rig.id,material);
        for(const g of [part.sign,part.bare]) g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3));
      }
      parts.push(part);
    }
  }
  parts.triangles = tris;
  return parts;
}

function makeRig(group, def) {
  const B = def.build || {};
  const W = B.w || 1;
  const G = (parent, x, y, z, name) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.name = name;
    parent.add(g);
    return g;
  };
  const root = G(group, 0, 0, 0, 'root');
  root.scale.setScalar(B.h || 1);
  const hips = G(root, 0, HIP_Y, 0, 'hips');
  const torso = G(hips, 0, WAIST, 0, 'torso');
  const head = G(torso, 0, NECK_Y, 0, 'head');
  head.scale.setScalar((B.head || 1) * HEAD_K);
  const rig = { root, hips, torso, head, id: def.id };
  for (const s of [1, -1]) {
    const side = s > 0 ? 'L' : 'R';
    rig['arm' + side] = G(torso, s * 0.2 * W, SHOULDER_Y, 0, 'arm' + side);
    rig['forearm' + side] = G(rig['arm' + side], 0, -UPPER, 0, 'forearm' + side);
    rig['leg' + side] = G(hips, s * 0.09 * W, 0, 0, 'leg' + side);
    rig['shin' + side] = G(rig['leg' + side], 0, -THIGH, 0, 'shin' + side);
    rig['foot' + side] = G(rig['shin' + side], 0, -SHIN, 0, 'foot' + side);
  }
  return rig;
}

function bakedParts(def) {
  const byId = typeof def.id === 'string' && CHARACTERS.includes(def);
  let parts = byId ? _baked.get(def.id) : _bakedObj.get(def);
  if (!parts) {
    const tmp = makeRig(new THREE.Group(), def);
    dress(tmp, def);
    parts = bake(tmp);
    if (byId) _baked.set(def.id, parts); else _bakedObj.set(def, parts);
  }
  return parts;
}

export function createCharacter(id) {
  const def = findDef(id);
  const group = new THREE.Group();
  group.name = 'character:' + def.id;
  const rig = makeRig(group, def);
  const parts = bakedParts(def);
  for (const p of parts) {
    const mesh = new THREE.Mesh(p.geometry, p.material);
    mesh.name = p.name;
    if (p.name==='face') rig.face=mesh;
    mesh.castShadow = true;
    if (p.material.transparent) { mesh.castShadow = false; mesh.renderOrder = 2; }
    rig[p.joint].add(mesh);
    if(p.sign) {
      const hand=new THREE.Mesh(p.sign,p.material);
      hand.castShadow=true;
      hand.position.y=-FORE+.02;
      rig[p.joint].add(hand);
      rig.greeting={hand,mesh,part:p};
    }
  }
  group.userData.rig = rig;
  group.userData.def = def;
  group.userData.phase = Math.max(0, CHARACTERS.indexOf(def)) * 0.83;
  group.userData.triangles = parts.triangles;
  poseCharacter(group, 'idle', 0);
  return group;
}

// ---------------------------------------------------------------------------
// Posing
// ---------------------------------------------------------------------------
function reset(rig) {
  rig.root.position.set(0, 0, 0);
  rig.root.rotation.set(0, 0, 0);
  for (let i = 0; i < JOINTS.length; i++) rig[JOINTS[i]].rotation.set(0, 0, 0);
  rig.hips.position.set(0, HIP_Y, 0);
}


// Vertical distance from hip joint down to the ankle for one leg.
// (leg euler order is XYZ: spread about Z is applied first, then pitch about X.)
function legDrop(leg, shin, hipPitch) {
  const a = hipPitch + leg.rotation.x, b = leg.rotation.z, k = shin.rotation.x;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b);
  return THIGH * cb * ca + SHIN * (Math.cos(k) * cb * ca - Math.sin(k) * sa);
}

// Counter-rotate a foot so its sole is level (relative to the hips' yaw frame).
function flatFoot(foot, leg, shin, hipPitch) {
  _q.copy(leg.quaternion).multiply(shin.quaternion);
  if (hipPitch) _q.premultiply(_q2.setFromAxisAngle(X_AXIS, hipPitch));
  foot.quaternion.copy(_q).invert();
}

// Lowest point of a (possibly pitched) sole below the ankle.
function soleDrop(leg, shin, foot, hipPitch) {
  const p = hipPitch + leg.rotation.x + shin.rotation.x + foot.rotation.x;
  const c = FOOT_H * Math.cos(p), s = Math.sin(p);
  return Math.max(c + 0.175 * s, c - 0.085 * s);
}

// Put the lower foot on y=0 (plus `lift`), optionally levelling the soles.
function plant(rig, lift = 0, flat = true) {
  const hp = rig.hips.rotation.x;
  let dL = legDrop(rig.legL, rig.shinL, hp), dR = legDrop(rig.legR, rig.shinR, hp);
  if (flat) {
    flatFoot(rig.footL, rig.legL, rig.shinL, hp);
    flatFoot(rig.footR, rig.legR, rig.shinR, hp);
    dL += FOOT_H; dR += FOOT_H;
  } else {
    dL += soleDrop(rig.legL, rig.shinL, rig.footL, hp);
    dR += soleDrop(rig.legR, rig.shinR, rig.footR, hp);
  }
  rig.hips.position.y = Math.max(dL, dR) + lift;
}

const POSE_FN = {
  idle(r, t, o, ph) {
    t += ph;
    const b = Math.sin(t * 1.9), s = Math.sin(t * 0.9);
    r.hips.position.x = s * 0.012;
    r.hips.rotation.z = s * 0.02;
    r.hips.rotation.y = Math.sin(t * 0.5) * 0.05;
    r.torso.rotation.set(0.02 + b * 0.018, 0, -s * 0.035);
    r.head.rotation.set(-b * 0.025, Math.sin(t * 0.6) * 0.065, s * 0.03);
    r.armL.rotation.set(Math.sin(t * 0.9 + 1) * 0.05, 0, 0.16 + b * 0.025);
    r.armR.rotation.set(Math.sin(t * 0.9 + 2) * 0.05, 0, -0.16 - b * 0.025);
    r.forearmL.rotation.x = -0.2 - b * 0.03;
    r.forearmR.rotation.x = -0.2 - b * 0.03;
    // Portrait gestures. Set forearm direction in torso space.
    const gesture = (side, spread, pitch, x,y,z) => {
      const upper=r['arm'+side], lower=r['forearm'+side];
      upper.rotation.set(pitch,0,spread);
      _v.set(x,y,z).normalize().applyQuaternion(_q.copy(upper.quaternion).invert());
      lower.quaternion.setFromUnitVectors(Y_DOWN,_v);
    };
    switch(r.id) {
      case 'kai': gesture('R',-.81,-.46,-.55,.47,.71); break;
      case 'momo':
        gesture('R',-.69,-.31,-.22+.17*Math.sin(t*4),.94,.25);
        gesture('L',.43,-.42,-.55,.59,.6); break;
      case 'bazza': gesture('R',-.49,-.56,-.46,.76,.55); break;
      case 'yuzu': gesture('L',.72,-.4,.4+.13*Math.sin(3*t),.87,.3); break;
      case 'rikka':
        gesture('L',.83,-.12,-.69,-.71,.22);
        gesture('R',-.83,-.12,.69,-.71,.22); break;
      case 'tetsu':
        gesture('L',-.1,-.81,-1,.27,.02);
        gesture('R',.1,-.99,1,.17,.06); break;
      case 'lani': r.head.rotation.z+=.095; break;
      case 'duke': r.armL.rotation.z=.25; r.armR.rotation.z=-.25; break;
    }
    if (o.portrait && r.greeting) {
      // Swing the upper arm out and bring the wrist up beside the face.
      const side=signs[r.id], sign=side==='R'?-1:1;
      const wave=Math.sin(o.beat*(r.id==='momo'?4.7:2.8));
      const reach=.27+.65*o.attention;
      gesture(side,sign*(.68+.48*reach),-.62-.8*reach,
        sign*(-.46+.105*wave),.74+.21*reach,.42-.27*reach);
    }
    r.legL.rotation.z = 0.05 - s * 0.02;
    r.legR.rotation.z = -0.05 - s * 0.02;
    plant(r);
    r.footL.rotateY(.24); r.footR.rotateY(-.24);
  },

  // Seated: bottom of the pelvis sits on the group origin.
  // steer > 0 leans / turns toward the character's right (-X), steer < 0 to the left (+X).
  drive(r, t, o) {
    const st = clamp(o.steer || 0, -1, 1);
    const rumble = Math.sin(t * 31) * 0.006;
    r.hips.position.set(0, BUTT, 0);
    r.hips.rotation.x = -0.14;
    r.torso.rotation.set(0.24 + rumble, -st * 0.12, st * 0.2);
    r.head.rotation.set(-0.08 - rumble, -st * 0.3, st * 0.12);
    r.armL.rotation.set(-1.12 - st * 0.34, 0, -0.14 - st * 0.1);
    r.armR.rotation.set(-1.12 + st * 0.34, 0, 0.14 - st * 0.1);
    r.forearmL.rotation.x = -0.42 + st * 0.2;
    r.forearmR.rotation.x = -0.42 - st * 0.2;
    r.legL.rotation.set(-1.3, 0, 0.16);
    r.legR.rotation.set(-1.3, 0, -0.16);
    r.shinL.rotation.x = 0.95;
    r.shinR.rotation.x = 0.95;
    r.footL.rotation.x = 0.25;
    r.footR.rotation.x = 0.25;
  },

  run(r, t, o) {
    const sp = o.speed === undefined ? 1 : o.speed;
    const p = t * TAU * 2.8 * sp;
    const lean = 0.22;
    r.hips.rotation.x = lean;
    r.torso.rotation.set(0.28, Math.sin(p) * 0.28, 0);
    r.head.rotation.set(-0.4, -Math.sin(p) * 0.2, 0);
    const side = (leg, shin, foot, ph) => {
      const w = 0.5 + 0.5 * Math.cos(ph - 2.4);
      leg.rotation.x = -0.3 + Math.sin(ph) * 1.0 - lean;
      shin.rotation.x = 0.2 + 1.6 * w * Math.sqrt(w);
      foot.rotation.x = 0.1 + 0.5 * w;
    };
    side(r.legL, r.shinL, r.footL, p);
    side(r.legR, r.shinR, r.footR, p + Math.PI);
    r.armL.rotation.set(-Math.sin(p) * 1.15 - 0.1, 0, 0.18);
    r.armR.rotation.set(Math.sin(p) * 1.15 - 0.1, 0, -0.18);
    r.forearmL.rotation.x = -1.5;
    r.forearmR.rotation.x = -1.5;
    plant(r, 0, false);
  },

  smash(r, t) {
    const hit = (u) => { u = frac(u); return u < 0.22 ? 1 - (u / 0.22) * (u / 0.22) : smooth((u - 0.22) / 0.78); };
    const hL = hit(t * 3), hR = hit(t * 3 + 0.5);   // 1 = fist raised, 0 = impact
    const bounce = Math.cos(t * TAU * 6);
    r.hips.rotation.y = (hL - hR) * 0.12;
    r.torso.rotation.set(0.46 + bounce * 0.06, (hL - hR) * 0.38, 0);
    r.head.rotation.set(0.12 - bounce * 0.08, -(hL - hR) * 0.2, 0);
    r.armL.rotation.set(lerp(-0.85, -2.75, hL), 0, lerp(-0.22, 0.3, hL));
    r.armR.rotation.set(lerp(-0.85, -2.75, hR), 0, lerp(0.22, -0.3, hR));
    r.forearmL.rotation.x = lerp(-0.15, -1.7, hL);
    r.forearmR.rotation.x = lerp(-0.15, -1.7, hR);
    const bend = 0.5 + bounce * 0.07;
    r.legL.rotation.set(-bend, 0, 0.24);
    r.legR.rotation.set(-bend, 0, -0.24);
    r.shinL.rotation.x = bend * 1.9;
    r.shinR.rotation.x = bend * 1.9;
    plant(r);
  },

  // Airborne poses keep the hips roughly 0.5 m above the group origin.
  eject(r, t) {
    r.root.rotation.set(0, Math.sin(t * 4.1) * 0.4, Math.sin(t * 6.3) * 0.14);
    r.hips.position.set(0, 0.5, 0);
    r.hips.rotation.x = -0.12 + Math.sin(t * 5.2) * 0.1;
    r.torso.rotation.x = -0.12;
    r.head.rotation.set(-0.45, Math.sin(t * 7) * 0.15, 0);
    r.armL.rotation.set(-2.95 + Math.sin(t * 9) * 0.12, 0, 0.38 + Math.sin(t * 8) * 0.1);
    r.armR.rotation.set(-2.95 + Math.cos(t * 9) * 0.12, 0, -0.38 - Math.cos(t * 8) * 0.1);
    r.forearmL.rotation.x = -0.25 + Math.sin(t * 11) * 0.15;
    r.forearmR.rotation.x = -0.25 + Math.cos(t * 11) * 0.15;
    r.legL.rotation.set(-1.75 + Math.sin(t * 7) * 0.1, 0, 0.18);
    r.legR.rotation.set(-1.75 + Math.cos(t * 7) * 0.1, 0, -0.18);
    r.shinL.rotation.x = 2.05;
    r.shinR.rotation.x = 2.05;
    r.footL.rotation.x = 0.5;
    r.footR.rotation.x = 0.5;
  },

  fly(r, t) {
    r.root.rotation.z = Math.sin(t * 2.1) * 0.12;
    r.hips.position.set(0, 0.35 + Math.sin(t * 3) * 0.03, 0);
    r.hips.rotation.x = 1.42 + Math.sin(t * 3) * 0.05;
    r.torso.rotation.x = -0.12;
    r.head.rotation.x = -1.05;
    r.armR.rotation.set(-3.0, 0, -0.1);
    r.forearmR.rotation.x = -0.08;
    r.armL.rotation.set(-2.75 + Math.sin(t * 5) * 0.06, 0, 0.3);
    r.forearmL.rotation.x = -0.45;
    const k = Math.sin(t * 13) * 0.14;
    r.legL.rotation.set(0.12 + k, 0, 0.08);
    r.legR.rotation.set(0.12 - k, 0, -0.08);
    r.shinL.rotation.x = 0.2 + k;
    r.shinR.rotation.x = 0.2 - k;
    r.footL.rotation.x = 0.9;
    r.footR.rotation.x = 0.9;
  },

  tumble(r, t) {
    r.hips.position.set(0, 0.5, 0);
    r.hips.rotation.set(t * 8.5, t * 2.3, Math.sin(t * 3.1) * 0.7);
    r.torso.rotation.set(Math.sin(t * 10) * 0.35, Math.sin(t * 6) * 0.3, 0);
    r.head.rotation.set(Math.sin(t * 15) * 0.4, 0, Math.cos(t * 12) * 0.35);
    r.armL.rotation.set(-1.3 + Math.sin(t * 11) * 1.5, 0, 0.9 + Math.sin(t * 7) * 0.6);
    r.armR.rotation.set(-1.3 + Math.cos(t * 10) * 1.5, 0, -0.9 - Math.cos(t * 8) * 0.6);
    r.forearmL.rotation.x = -0.8 + Math.sin(t * 13) * 0.7;
    r.forearmR.rotation.x = -0.8 + Math.cos(t * 14) * 0.7;
    r.legL.rotation.set(-0.6 + Math.sin(t * 9) * 0.9, 0, 0.35 + Math.sin(t * 6) * 0.25);
    r.legR.rotation.set(-0.6 + Math.cos(t * 9.5) * 0.9, 0, -0.35 - Math.cos(t * 6) * 0.25);
    r.shinL.rotation.x = 0.9 + Math.sin(t * 12) * 0.7;
    r.shinR.rotation.x = 0.9 + Math.cos(t * 11) * 0.7;
    r.footL.rotation.x = 0.4;
    r.footR.rotation.x = 0.4;
  },

  dizzy(r, t, o, ph) {
    t += ph;
    const w = t * 2.3;
    r.hips.position.set(0, BUTT, 0);
    r.hips.rotation.x = -0.12;
    r.torso.rotation.set(0.2 + Math.cos(w) * 0.13, 0, Math.sin(w) * 0.16);
    r.head.rotation.set(0.1 + Math.cos(w - 0.9) * 0.3, Math.sin(t * 1.1) * 0.2, Math.sin(w - 0.9) * 0.36);
    r.armL.rotation.set(0.35, 0, 0.5 + Math.sin(w) * 0.08);
    r.armR.rotation.set(0.35, 0, -0.5 + Math.sin(w) * 0.08);
    r.forearmL.rotation.x = -0.75;
    r.forearmR.rotation.x = -0.75;
    r.legL.rotation.set(-1.5, 0, 0.38);
    r.legR.rotation.set(-1.5, 0, -0.38);
    r.shinL.rotation.x = 0.16;
    r.shinR.rotation.x = 0.16;
    r.footL.rotation.set(-0.15, 0, 0.3 + Math.sin(w * 2) * 0.1);
    r.footR.rotation.set(-0.15, 0, -0.3 + Math.sin(w * 2) * 0.1);
  },

  cheer(r, t, o, ph) {
    const u = frac(t * 1.7 + ph * 0.13);
    let crouch = 0, air = 0, lift = 0;
    if (u < 0.3) crouch = Math.sin((u / 0.3) * Math.PI);
    else { const v = (u - 0.3) / 0.7; air = Math.sin(v * Math.PI); lift = 4 * 0.34 * v * (1 - v); }
    const bend = crouch * 0.7 + air * 0.3;
    r.legL.rotation.set(-bend, 0, 0.1 + air * 0.12);
    r.legR.rotation.set(-bend, 0, -0.1 - air * 0.12);
    r.shinL.rotation.x = bend * 2 + air * 0.25;
    r.shinR.rotation.x = bend * 2 + air * 0.25;
    r.torso.rotation.x = crouch * 0.25 - air * 0.12;
    r.head.rotation.set(-0.3 + crouch * 0.3, 0, Math.sin(t * 6) * 0.08);
    const up = lerp(-2.85, -1.5, crouch);
    r.armL.rotation.set(up + Math.sin(t * 12) * 0.12, 0, 0.35 + Math.sin(t * 11.3) * 0.18);
    r.armR.rotation.set(up + Math.cos(t * 12) * 0.12, 0, -0.35 - Math.cos(t * 11.3) * 0.18);
    r.forearmL.rotation.x = -0.3 - crouch * 0.9;
    r.forearmR.rotation.x = -0.3 - crouch * 0.9;
    plant(r, lift, true);
    if (air > 0) {
      r.footL.rotation.x += air * 0.55;
      r.footR.rotation.x += air * 0.55;
    }
  },

  // Regular stance: body turned so the left foot leads toward +Z, head looks down the line.
  surf(r, t) {
    const w = Math.sin(t * 1.3), pump = Math.sin(t * 2.6);
    r.hips.rotation.y = -1.2 + w * 0.08;
    r.hips.position.z = w * 0.03;
    const bend = 0.6 + pump * 0.07;
    r.legL.rotation.set(-bend, 0, 0.5);
    r.legR.rotation.set(-bend, 0, -0.5);
    r.shinL.rotation.x = bend * 1.75;
    r.shinR.rotation.x = bend * 1.75;
    r.torso.rotation.set(0.3 + pump * 0.04, 0.25, -w * 0.12);
    r.head.rotation.set(-0.12, 0.9, 0);
    r.armL.rotation.set(-0.25, 0, 1.25 + w * 0.18 + Math.sin(t * 4.3) * 0.05);
    r.armR.rotation.set(-0.15, 0, -1.1 + w * 0.18 + Math.cos(t * 3.7) * 0.05);
    r.forearmL.rotation.x = -0.3;
    r.forearmR.rotation.x = -0.45;
    plant(r);
  },
};

export function poseCharacter(char, pose, t = 0, opts = {}) {
  const ud = char && char.userData;
  const rig = ud && ud.rig;
  if (!rig) return;
  if (!Number.isFinite(t)) t = 0;
  reset(rig);
  const blink = opts?.portrait && !ud.def.face.shades && (t+ud.phase*1.66) % (3.5 + .2*ud.phase) < .134;
  const mood = blink ? 'blink' : pose==='smash' || pose==='drive' || pose==='run' ? 'focus'
    : pose==='fly' || pose==='tumble' || pose==='dizzy' || pose==='eject' ? 'reel' : 'idle';
  if (rig.mood !== mood) {
    rig.face.material = faceMaterial(ud.def,mood);
    rig.mood = mood;
  }
  (POSE_FN[pose] || POSE_FN.idle)(rig, t, opts || {}, ud.phase || 0);
  if (rig.greeting) {
    const {mesh,hand,part}=rig.greeting;
    hand.visible=pose==='idle';
    mesh.geometry=hand.visible?part.bare:part.geometry;
    if(hand.visible){
      const side=signs[rig.id];
      hand.quaternion.copy(rig['arm'+side].quaternion).multiply(rig[part.joint].quaternion).invert();
      if (opts?.portrait) {
        const rate=rig.id==='momo'?4.7:2.8;
        hand.rotateZ((.13+.25*opts.attention)*Math.sin(opts.beat*rate));
      }
      hand.rotateZ(({kai:0,momo:.24,bazza:.13,yuzu:-.3})[rig.id]+.08*Math.sin(t*3));
    }
  }
}
