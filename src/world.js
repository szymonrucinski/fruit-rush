// World: fruit-shaped islands, heightfield, water, track spline, bridges, scenery.
import * as THREE from 'three';
import * as S from './assets/scenery.js';

export const LAND_Y = 1.4;
export const HW_LAND = 5.5;
export const HW_BRIDGE = 1.75;
const X0 = -240, X1 = 420, Z0 = -270, Z1 = 480, CELL = 2.5;

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- islands
// Each island is a union of simple shapes that together draw a fruit from above.
const prims = [];
const C = (island, x, z, r) => prims.push({ t: 0, island, x, z, r });
const CAP = (island, ax, az, bx, bz, ra, rb) => prims.push({ t: 1, island, ax, az, bx, bz, ra, rb });
const ELL = (island, x, z, rx, rz, rot = 0) => prims.push({ t: 2, island, x, z, rx, rz, c: Math.cos(rot), s: Math.sin(rot) });

// Pineapple (main island): oval body + spiky crown to the north
ELL('pineapple', 0, 0, 90, 120);
C('pineapple', 0, -118, 42);
CAP('pineapple', 0, -130, 0, -218, 22, 6);
CAP('pineapple', -10, -125, -58, -198, 18, 5);
CAP('pineapple', 10, -125, 58, -205, 18, 5);
CAP('pineapple', -20, -115, -98, -160, 15, 5);
CAP('pineapple', 20, -115, 90, -150, 20, 12);
// Apple: two lobes, stem and a leaf
C('apple', 203, -150, 56); C('apple', 257, -150, 56); C('apple', 230, -143, 50);
CAP('apple', 230, -190, 243, -240, 7, 6);
ELL('apple', 264, -234, 22, 10, -0.4);
// Banana: crescent bulging east
for (let i = 0; i <= 14; i++) {
  const t = i / 14, th = (-50 + 100 * t) * Math.PI / 180;
  C('banana', 170 + 170 * Math.cos(th), 105 + 170 * Math.sin(th), 12 + 25 * Math.sin(Math.PI * t));
}
// Palm tree: trunk with a root ball, crown and fronds
C('palm', 140, 300, 24);
CAP('palm', 140, 300, 127, 415, 15, 19);
C('palm', 124, 412, 31);
for (const [fx, fz] of [[215, 275], [192, 232], [136, 218], [80, 243], [60, 300], [202, 338], [82, 342]]) CAP('palm', 140, 300, fx, fz, 14, 9);
// Cherries: two round fruit, two stems meeting at a leaf
C('cherry', -50, 360, 46); C('cherry', -140, 330, 50);
CAP('cherry', -50, 316, -100, 210, 11, 11);
CAP('cherry', -140, 282, -100, 210, 11, 11);
C('cherry', -100, 210, 16);
ELL('cherry', -70, 194, 26, 11, 0.5);

function primD(p, x, z) {
  if (p.t === 0) return Math.hypot(x - p.x, z - p.z) - p.r;
  if (p.t === 1) {
    const dx = p.bx - p.ax, dz = p.bz - p.az;
    let t = ((x - p.ax) * dx + (z - p.az) * dz) / (dx * dx + dz * dz);
    t = Math.min(1, Math.max(0, t));
    return Math.hypot(x - p.ax - dx * t, z - p.az - dz * t) - (p.ra + (p.rb - p.ra) * t);
  }
  const lx = (x - p.x) * p.c + (z - p.z) * p.s, lz = -(x - p.x) * p.s + (z - p.z) * p.c;
  const k0 = Math.hypot(lx / p.rx, lz / p.rz);
  if (k0 < 1e-4) return -Math.min(p.rx, p.rz);
  const k1 = Math.hypot(lx / (p.rx * p.rx), lz / (p.rz * p.rz));
  return k0 * (k0 - 1) / k1;
}
/** Signed distance to the natural coastline: negative on land. */
export function sdfIslands(x, z) {
  let d = 1e9;
  const k = 7;
  for (let i = 0; i < prims.length; i++) {
    const b = primD(prims[i], x, z);
    const h = Math.max(k - Math.abs(d - b), 0) / k;
    d = Math.min(d, b) - h * h * k * 0.25;
  }
  return d;
}

// ---------------------------------------------------------------- track
// Control points in driving order. Bridges are simply where the track crosses water.
const CTRL = [
  [-37, 10], [-36, -55], [-30, -105], [-5, -138], [40, -140], [80, -149],
  [92, -150], [147, -151], [159, -151.5],                        // bridge: pineapple -> apple
  [185, -178], [230, -187], [275, -168], [290, -135], [273.2, -109],
  [274, -97], [278, -36], [278.8, -24],                          // bridge: apple -> banana
  [309, 7.5], [331.7, 52.5], [340, 105], [331.7, 157.5], [309, 202.5], [281, 234],
  [271, 244], [222, 273], [211, 279],                            // bridge: banana -> palm
  [172, 291], [143, 306], [133, 345], [133, 388], [131, 411], [121, 424], [110.9, 421],
  [100, 416], [-3, 368], [-14, 363],                             // bridge: palm -> cherries
  [-55, 372], [-100, 355], [-150, 362], [-180, 330], [-166, 292], [-140, 277], [-121, 245], [-102, 213],
  [-98, 206], [-40, 105], [-34, 94.6],                           // bridge: cherries -> pineapple
  [-36, 60],
];

function buildTrack() {
  const curve = new THREE.CatmullRomCurve3(CTRL.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
  const total = curve.getLength();
  const n = Math.round(total);
  curve.arcLengthDivisions = n * 4;
  curve.updateArcLengths();
  const pts = curve.getSpacedPoints(n).slice(0, n);
  const tr = {
    n, len: total, step: total / n,
    px: new Float32Array(n), pz: new Float32Array(n), tx: new Float32Array(n), tz: new Float32Array(n),
    hw: new Float32Array(n), y: new Float32Array(n), curv: new Float32Array(n), bridge: new Uint8Array(n),
    bridgeU: new Float32Array(n), bridges: [],
  };
  for (let i = 0; i < n; i++) { tr.px[i] = pts[i].x; tr.pz[i] = pts[i].z; }
  for (let i = 0; i < n; i++) {
    const a = (i + n - 1) % n, b = (i + 1) % n;
    const dx = tr.px[b] - tr.px[a], dz = tr.pz[b] - tr.pz[a], l = Math.hypot(dx, dz);
    tr.tx[i] = dx / l; tr.tz[i] = dz / l;
  }
  for (let i = 0; i < n; i++) {
    const a = (i + n - 4) % n, b = (i + 4) % n;
    tr.curv[i] = (tr.tx[a] * tr.tz[b] - tr.tz[a] * tr.tx[b]) / (8 * tr.step); // signed, + = turning toward -X when heading +Z
    tr.bridge[i] = sdfIslands(tr.px[i], tr.pz[i]) > -1.5 ? 1 : 0;
  }
  // short dips near a shoreline are not bridges
  for (let i = 0; i < n; i++) {
    if (tr.bridge[i] && !tr.bridge[(i + n - 1) % n]) {
      let m = 0;
      while (tr.bridge[(i + m) % n] && m < n) m++;
      if (m < 20) for (let j = 0; j < m; j++) tr.bridge[(i + j) % n] = 0;
    }
  }
  // contiguous bridge runs
  let start = 0;
  while (tr.bridge[start]) start++;
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    if (tr.bridge[i] && !tr.bridge[(i + n - 1) % n]) {
      let m = 0;
      while (tr.bridge[(i + m) % n]) m++;
      tr.bridges.push({ start: i, count: m });
      for (let j = 0; j < m; j++) tr.bridgeU[(i + j) % n] = (j + 0.5) / m;
    }
  }
  // half width: narrow on bridges, funnel in over 18 m on either side
  const distToBridge = new Float32Array(n).fill(1e9);
  for (const b of tr.bridges) {
    for (let j = -40; j < b.count + 40; j++) {
      const i = (b.start + j + n) % n;
      const d = j < 0 ? -j : j >= b.count ? j - b.count + 1 : 0;
      distToBridge[i] = Math.min(distToBridge[i], d * tr.step);
    }
  }
  for (let i = 0; i < n; i++) {
    tr.hw[i] = HW_BRIDGE + (HW_LAND - HW_BRIDGE) * smooth(1, 18, distToBridge[i]);
    tr.y[i] = LAND_Y + (tr.bridge[i] ? 1.7 * Math.pow(Math.sin(Math.PI * tr.bridgeU[i]), 2) : 0);
  }
  // spatial hash for nearest-sample lookups
  const HC = 16, hash = new Map();
  const key = (cx, cz) => cx * 4096 + cz;
  for (let i = 0; i < n; i++) {
    const k = key(Math.floor(tr.px[i] / HC), Math.floor(tr.pz[i] / HC));
    if (!hash.has(k)) hash.set(k, []);
    hash.get(k).push(i);
  }
  /** Nearest sample index anywhere (within ~rings*16 m), or -1. */
  tr.nearestGlobal = (x, z, rings = 2) => {
    const cx = Math.floor(x / HC), cz = Math.floor(z / HC);
    let best = -1, bd = 1e18;
    for (let a = -rings; a <= rings; a++) for (let b = -rings; b <= rings; b++) {
      const list = hash.get(key(cx + a, cz + b));
      if (!list) continue;
      for (const i of list) {
        const d = (tr.px[i] - x) ** 2 + (tr.pz[i] - z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
    }
    return best;
  };
  tr.nearestAny = (x, z) => {
    let i = tr.nearestGlobal(x, z, 3);
    if (i >= 0) return i;
    let bd = 1e18;
    for (let j = 0; j < n; j += 4) {
      const d = (tr.px[j] - x) ** 2 + (tr.pz[j] - z) ** 2;
      if (d < bd) { bd = d; i = j; }
    }
    return i;
  };
  /** Nearest sample near a previous index (cheap, keeps racers from skipping track). */
  tr.nearestLocal = (x, z, hint, win = 30) => {
    let best = hint, bd = 1e18;
    for (let j = -win; j <= win; j++) {
      const i = (hint + j + n) % n;
      const d = (tr.px[i] - x) ** 2 + (tr.pz[i] - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  };
  /** Signed sideways offset from the centre line at sample i (+ = toward side vector (tz,-tx)). */
  tr.lateral = (x, z, i) => (x - tr.px[i]) * tr.tz[i] - (z - tr.pz[i]) * tr.tx[i];
  return tr;
}

// ---------------------------------------------------------------- terrain
function buildHeightfield(track) {
  const nx = Math.round((X1 - X0) / CELL) + 1, nz = Math.round((Z1 - Z0) / CELL) + 1;
  const h = new Float32Array(nx * nz), grass = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = X0 + i * CELL, z = Z0 + j * CELL;
      let d = sdfIslands(x, z);
      // land is guaranteed under the road
      let dTrack = 1e9, tHw = HW_LAND;
      const ti = d < 40 ? track.nearestGlobal(x, z, 2) : -1;
      if (ti >= 0 && !track.bridge[ti]) {
        dTrack = Math.hypot(track.px[ti] - x, track.pz[ti] - z);
        tHw = track.hw[ti];
        const b = dTrack - (tHw + 6), k = 7, hh = Math.max(k - Math.abs(d - b), 0) / k;
        d = Math.min(d, b) - hh * hh * k * 0.25;
      }
      let y;
      if (d < 0) {
        const e = -d;
        y = 2.3 * (1 - Math.exp(-e / 8));
        y += smooth(10, 34, e) * (vnoise(x * 0.045, z * 0.045) * 3.2 + vnoise(x * 0.13 + 7, z * 0.13) * 0.9);
        y += (vnoise(x * 0.4, z * 0.4) - 0.5) * 0.12 * smooth(2, 6, e);
      } else {
        y = -Math.min(7, d * 0.16 + d * d * 0.0035);
        y -= (vnoise(x * 0.1, z * 0.1) - 0.5) * 0.5 * smooth(4, 14, d);
      }
      const w = smooth(tHw + 8, tHw + 2, dTrack);
      y = y + (LAND_Y - y) * w;
      h[j * nx + i] = y;
      const g = smooth(13, 24, -d + (vnoise(x * 0.08, z * 0.08) - 0.5) * 12) * (1 - smooth(tHw + 9, tHw + 3, dTrack));
      grass[j * nx + i] = g;
    }
  }
  const heightAt = (x, z) => {
    const fx = (x - X0) / CELL, fz = (z - Z0) / CELL;
    if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return -7;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * nx + i;
    return (h[o] * (1 - u) + h[o + 1] * u) * (1 - v) + (h[o + nx] * (1 - u) + h[o + nx + 1] * u) * v;
  };
  return { nx, nz, h, grass, heightAt };
}

const FOG_PARS = `uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;`;

function buildTerrainMesh(hf, sunDir, fog) {
  const { nx, nz, h, grass } = hf;
  const pos = new Float32Array(nx * nz * 3);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const o = (j * nx + i) * 3;
    pos[o] = X0 + i * CELL; pos[o + 1] = h[j * nx + i]; pos[o + 2] = Z0 + j * CELL;
  }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
  let q = 0;
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    // skip deep sea-floor cells nobody can see
    if (h[a] < -6.5 && h[b] < -6.5 && h[c] < -6.5 && h[d] < -6.5) continue;
    idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aGrass', new THREE.BufferAttribute(grass, 1));
  geo.setIndex(new THREE.BufferAttribute(idx.subarray(0, q), 1));
  geo.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    lights: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      tSand: { value: S.sandTexture() }, tGrass: { value: S.grassTexture() }, tWet: { value: S.wetSandTexture() },
      uSun: { value: sunDir }, uFogColor: { value: fog.color }, uFogNear: { value: fog.near }, uFogFar: { value: fog.far },
      uLitCol: { value: new THREE.Color(1.04, 1.01, 0.95) }, uShadeCol: { value: new THREE.Color(0.50, 0.58, 0.74) },
    },
    vertexShader: `
      #include <common>
      #include <shadowmap_pars_vertex>
      attribute float aGrass;
      varying vec3 vW; varying vec3 vN; varying float vGrass; varying float vDepth;
      void main() {
        vW = position; vN = normal; vGrass = aGrass;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
        vec3 transformedNormal = normalMatrix * normal;
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        #include <shadowmap_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <packing>
      #include <bsdfs>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      uniform sampler2D tSand; uniform sampler2D tGrass; uniform sampler2D tWet; uniform vec3 uSun; uniform vec3 uLitCol; uniform vec3 uShadeCol; ${FOG_PARS}
      varying vec3 vW; varying vec3 vN; varying float vGrass; varying float vDepth;
      void main() {
        vec2 uv = vW.xz * 0.11;
        vec3 sand = texture2D(tSand, uv).rgb * 1.12;
        vec3 wet = texture2D(tWet, uv).rgb;
        vec3 grass = texture2D(tGrass, uv * 0.8).rgb;
        vec3 col = mix(wet, sand, smoothstep(0.05, 0.75, vW.y));
        col = mix(col, grass, smoothstep(0.35, 0.65, vGrass));
        // sea floor: pale sand fading to blue with depth
        col = mix(col, vec3(0.55, 0.85, 0.82), smoothstep(0.0, -2.5, vW.y) * 0.6);
        col = mix(col, vec3(0.05, 0.32, 0.5), smoothstep(-2.0, -7.0, vW.y));
        float ndl = max(dot(normalize(vN), uSun), 0.0);
        float lit = ndl * mix(1.0, getShadowMask(), smoothstep(-1.0, 0.2, vW.y));
        // sunlit: warm and bright. shade: cool blue bounce from the sky
        col *= mix(uShadeCol, uLitCol, lit);
        col = mix(col, uFogColor, smoothstep(uFogNear, uFogFar, vDepth));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function buildWater(hf, sunDir, fog) {
  const { nx, nz, h } = hf;
  const data = new Uint16Array(nx * nz);
  for (let i = 0; i < nx * nz; i++) data[i] = THREE.DataUtils.toHalfFloat(h[i]);
  const tex = new THREE.DataTexture(data, nx, nz, THREE.RedFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      tH: { value: tex }, uTime: { value: 0 }, uSun: { value: sunDir },
      uSkyRef: { value: new THREE.Color(0.72, 0.9, 1.0) }, uSunCol: { value: new THREE.Color(1.0, 0.97, 0.85) }, uDusk: { value: 0 }, uWaterMul: { value: new THREE.Color(1, 1, 1) }, uMoon: { value: new THREE.Vector3(0, 1, 0) }, uNight: { value: 0 }, uSwell: { value: 0.35 },
      uOrigin: { value: new THREE.Vector2(X0, Z0) }, uSize: { value: new THREE.Vector2(X1 - X0, Z1 - Z0) },
      uFogColor: { value: fog.color }, uFogNear: { value: fog.near }, uFogFar: { value: fog.far },
    },
    vertexShader: `
      varying vec3 vW; varying float vDepth;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vec4 mv = viewMatrix * w;
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D tH; uniform float uTime; uniform vec3 uSun; uniform vec3 uSkyRef; uniform vec3 uSunCol; uniform float uDusk; uniform vec3 uWaterMul; uniform vec3 uMoon; uniform float uNight; uniform float uSwell; uniform vec2 uOrigin; uniform vec2 uSize; ${FOG_PARS}
      varying vec3 vW; varying float vDepth;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float waves(vec2 p) {
        // long rolling swell (two crossing trains, bent a little by noise) under the small ripples
        float bend = noise(p * 0.05 + 3.0) * 2.5;
        float sw = sin(dot(p, vec2(0.21, 0.13)) + uTime * 1.05 + bend) * 0.9 + sin(dot(p, vec2(-0.09, 0.27)) + uTime * 0.8 - bend * 0.7) * 0.55;
        return noise(p * 0.35 + vec2(uTime * 0.5, uTime * 0.2)) * 0.6 + noise(p * 0.9 - vec2(uTime * 0.4, -uTime * 0.6)) * 0.4 + sw * uSwell;
      }
      void main() {
        vec2 huv = (vW.xz - uOrigin) / uSize;
        float inside = step(0.0, huv.x) * step(huv.x, 1.0) * step(0.0, huv.y) * step(huv.y, 1.0);
        float hgt = mix(-7.0, texture2D(tH, huv).r, inside);
        float depth = max(0.0, -hgt);
        // ripple normal from a tiny noise height field
        float e = 0.6;
        float w0 = waves(vW.xz), wx = waves(vW.xz + vec2(e, 0.0)), wz = waves(vW.xz + vec2(0.0, e));
        vec3 n = normalize(vec3((w0 - wx) * 0.9, 1.0, (w0 - wz) * 0.9));
        vec3 V = normalize(cameraPosition - vW);
        // colour by depth: glassy turquoise shallows, rich blue deep water
        vec3 shallow = vec3(0.30, 0.98, 0.86);
        vec3 lagoon = vec3(0.02, 0.70, 0.80);
        vec3 deep = vec3(0.02, 0.27, 0.62);
        vec3 col = mix(shallow, lagoon, smoothstep(0.1, 2.2, depth));
        col = mix(col, deep, smoothstep(2.0, 6.5, depth));
        float alpha = mix(0.28, 0.93, smoothstep(0.0, 3.2, depth));
        // dancing light net in the shallows
        float c1 = noise(vW.xz * 0.8 + n.xz * 3.0 + uTime * 0.3), c2 = noise(vW.xz * 0.8 - uTime * 0.25 + 9.0);
        float caust = pow(1.0 - abs(c1 - c2), 8.0);
        col += vec3(0.75, 1.0, 0.9) * caust * 0.35 * (1.0 - smoothstep(0.3, 4.0, depth));
        // sky reflection + sun glitter
        col *= uWaterMul;   // evening: the sea goes dark and warm
        float fres = pow(1.0 - max(dot(V, n), 0.0), mix(3.0, 2.2, uDusk));
        col = mix(col, uSkyRef, fres * mix(0.55, 0.75, uDusk));
        vec3 R = reflect(-V, n);
        float spec = pow(max(dot(R, uSun), 0.0), mix(180.0, 110.0, uDusk)) * mix(1.0, 0.55, uDusk);
        float glit = step(0.985, noise(vW.xz * 2.5 + uTime * 1.5)) * pow(max(dot(R, uSun), 0.0), 12.0);
        col += uSunCol * (spec * 1.2 + glit * 0.9);
        // evening: a long broken path of light toward the low sun, and a thin silver one under the moon
        float rs = max(dot(normalize(R * vec3(1.0, 0.35, 1.0)), normalize(uSun * vec3(1.0, 0.35, 1.0))), 0.0);
        float chop = 0.12 + 0.88 * smoothstep(0.4, 0.72, noise(vW.xz * vec2(0.9, 0.9) + n.xz * 6.0 + uTime * 0.8));
        col += uSunCol * (pow(rs, 90.0) * 0.5 + pow(rs, 400.0) * 0.5) * chop * uDusk;
        float rm = max(dot(normalize(R * vec3(1.0, 0.3, 1.0)), normalize(uMoon * vec3(1.0, 0.3, 1.0))), 0.0);
        col += vec3(0.75, 0.82, 1.25) * pow(rm, 160.0) * chop * 0.9 * uNight * uDusk;
        // surf: foam bands rolling onto the beach
        float shore = 1.0 - smoothstep(0.0, 1.1, depth);
        float band = sin(depth * 7.0 + uTime * 1.6 + noise(vW.xz * 0.25) * 6.0);
        float foam = smoothstep(0.55, 0.95, band) * shore + smoothstep(0.22, 0.0, depth) * 0.9;
        foam *= 0.55 + 0.45 * noise(vW.xz * 3.0 + uTime * 0.4);
        col = mix(col, mix(vec3(1.0), uSkyRef * 0.9, uDusk * 0.8), clamp(foam, 0.0, 1.0));
        alpha = max(alpha, clamp(foam, 0.0, 1.0) * 0.9);
        alpha = mix(alpha, max(alpha, 0.8), uNight * uDusk);   // blue hour: do not let pale sand glow through the shallows
        alpha *= smoothstep(-0.03, 0.02, depth);
        col = mix(col, uFogColor, smoothstep(uFogNear, uFogFar, vDepth) * 0.9);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000, 1, 1).rotateX(-Math.PI / 2), mat);
  mesh.position.set((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
  mesh.renderOrder = 2;
  return mesh;
}

function buildRoad(track) {
  const { n } = track;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const k = i % n, sx = track.tz[k], sz = -track.tx[k], hw = track.hw[k];
    pos.push(track.px[k] + sx * hw, track.y[k] + 0.07, track.pz[k] + sz * hw, track.px[k] - sx * hw, track.y[k] + 0.07, track.pz[k] - sz * hw);
    uv.push(0, i * track.step / 9, 1, i * track.step / 9);
    if (i < n) {
      const b0 = track.bridge[k] && track.bridge[(k + n - 2) % n] && track.bridge[(k + 3) % n];
      if (!b0) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const tex = S.trackTexture();
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}

function freeze(obj) {
  obj.updateMatrixWorld(true);
  obj.traverse((o) => { o.matrixAutoUpdate = false; });
}

// ---------------------------------------------------------------- build
export function buildWorld(scene) {
  const rng = mulberry32(20260);
  const track = buildTrack();
  const hf = buildHeightfield(track);
  const fog = { color: new THREE.Color(0xbfe9f5), near: 260, far: 1500 };

  const sky = S.createSky();
  scene.add(sky);
  const sunDir = (sky.userData.sunDirection ? sky.userData.sunDirection.clone() : new THREE.Vector3(0.4, 0.8, 0.3)).normalize();

  const terrain = buildTerrainMesh(hf, sunDir, fog);
  scene.add(terrain);
  const water = buildWater(hf, sunDir, fog);
  scene.add(water);
  scene.add(buildRoad(track));

  const colliders = [];   // static circles: { x, z, r }
  const swaying = [];     // palm crowns
  const flames = [];
  const statics = new THREE.Group();
  scene.add(statics);
  const place = (o, x, z, yaw = 0, y = null, scale = 1) => {
    o.position.set(x, y === null ? hf.heightAt(x, z) : y, z);
    o.rotation.y = yaw;
    if (scale !== 1) o.scale.setScalar(scale);
    statics.add(o);
    return o;
  };
  const trackDist = (x, z) => {
    const i = track.nearestGlobal(x, z, 3);
    if (i < 0) return { d: 1e9, i: -1 };
    return { d: Math.hypot(track.px[i] - x, track.pz[i] - z) - track.hw[i], i };
  };

  // bridges
  for (const b of track.bridges) {
    const a0 = b.start - 3, a1 = b.start + b.count + 2, span = a1 - a0;
    const segs = Math.max(1, Math.round(span * track.step / 6));
    for (let s = 0; s < segs; s++) {
      const i0 = (a0 + Math.round(s * span / segs) + track.n) % track.n, i1 = (a0 + Math.round((s + 1) * span / segs) + track.n) % track.n;
      const ax = track.px[i0], az = track.pz[i0], ay = track.y[i0], bx = track.px[i1], bz = track.pz[i1], by = track.y[i1];
      const len = Math.hypot(bx - ax, bz - az, by - ay);
      const seg = S.createBridgeSegment(len + 0.02, HW_BRIDGE * 2 + 0.5);
      seg.position.set((ax + bx) / 2, (ay + by) / 2 + 0.03, (az + bz) / 2);
      seg.rotation.set(-Math.atan2(by - ay, Math.hypot(bx - ax, bz - az)), Math.atan2(bx - ax, bz - az), 0, 'YXZ');
      statics.add(seg);
    }
    // torches and buoys at both ends
    for (const end of [b.start - 6, b.start + b.count + 5]) {
      const i = (end + track.n) % track.n, sx = track.tz[i], sz = -track.tx[i];
      for (const side of [-1, 1]) {
        const t = S.createTorch();
        place(t, track.px[i] + sx * side * (track.hw[i] + 1.2), track.pz[i] + sz * side * (track.hw[i] + 1.2));
        if (t.userData.flame) flames.push(t.userData.flame);
      }
    }
    for (let j = 12; j < b.count - 8; j += 26) {
      const i = (b.start + j) % track.n, side = (j / 26) % 2 ? 1 : -1;
      place(S.createBuoy(), track.px[i] + track.tz[i] * side * 9, track.pz[i] - track.tx[i] * side * 9, 0, 0);
    }
  }

  // start gate
  const startIdx = 0;
  {
    const yaw = Math.atan2(track.tx[startIdx], track.tz[startIdx]);
    place(S.createStartGate(HW_LAND * 2 + 2.5), track.px[startIdx], track.pz[startIdx], yaw, LAND_Y);
    const sx = track.tz[startIdx], sz = -track.tx[startIdx];
    for (const side of [-1, 1]) colliders.push({ x: track.px[startIdx] + sx * side * (HW_LAND + 1.25), z: track.pz[startIdx] + sz * side * (HW_LAND + 1.25), r: 0.6 });
  }

  // volcano on the pineapple
  const volcano = S.createVolcano();
  place(volcano, 42, 12, 0.6, 1.2, 0.5);
  colliders.push({ x: 42, z: 12, r: 30 });

  // arrow boards on the outside of sharp bends
  {
    let last = -100;
    for (let i = 0; i < track.n; i++) {
      const c = track.curv[i];
      if (Math.abs(c) < 0.022 || i - last < 45 || track.bridge[i]) continue;
      // find the entry of this bend a little earlier
      const at = (i + 6) % track.n, out = c > 0 ? -1 : 1; // outside of the bend along side vector
      const x = track.px[at] + track.tz[at] * out * (track.hw[at] + 3), z = track.pz[at] - track.tx[at] * out * (track.hw[at] + 3);
      if (sdfIslands(x, z) > -2) continue;
      const sign = S.createArrowSign(c > 0 ? -1 : 1);
      place(sign, x, z, Math.atan2(-track.tx[i], -track.tz[i]));
      colliders.push({ x, z, r: 1.0 });
      last = i;
    }
  }

  // huts
  const huts = [];
  for (let tries = 0; tries < 4000 && huts.length < 22; tries++) {
    const x = X0 + rng() * (X1 - X0), z = Z0 + rng() * (Z1 - Z0);
    if (sdfIslands(x, z) > -11) continue;
    const td = trackDist(x, z);
    if (td.d < 7 || td.d > 45) continue;
    if (Math.hypot(x - 42, z - 12) < 36) continue;
    if (huts.some((h) => Math.hypot(h.x - x, h.z - z) < 13)) continue;
    const yaw = td.i >= 0 ? Math.atan2(track.px[td.i] - x, track.pz[td.i] - z) : rng() * 6.28;
    place(S.createHut(huts.length * 7 + 1), x, z, yaw);
    huts.push({ x, z });
    colliders.push({ x, z, r: 3.0 });
  }

  // palms (lots), bushes, tikis, umbrellas, rocks
  const palms = [];
  for (let tries = 0; tries < 30000 && palms.length < 260; tries++) {
    const x = X0 + rng() * (X1 - X0), z = Z0 + rng() * (Z1 - Z0);
    const d = sdfIslands(x, z);
    if (d > -3.5) continue;
    if (-d > 28 && rng() > 0.3) continue;
    if (trackDist(x, z).d < 3.2) continue;
    if (Math.hypot(x - 42, z - 12) < 27) continue;
    if (huts.some((h) => Math.hypot(h.x - x, h.z - z) < 5)) continue;
    if (palms.some((p) => Math.hypot(p.x - x, p.z - z) < 4.5)) continue;
    const p = place(S.createPalm(Math.floor(rng() * 1e6)), x, z, rng() * 6.28, null, 0.85 + rng() * 0.4);
    palms.push({ x, z });
    colliders.push({ x, z, r: 0.5 });
    if (p.userData.crown) swaying.push({ o: p.userData.crown, base: p.userData.crown.rotation.z, basex: p.userData.crown.rotation.x, ph: rng() * 6.28 });
  }
  const scatter = (count, test, make) => {
    for (let tries = 0, made = 0; tries < count * 60 && made < count; tries++) {
      const x = X0 + rng() * (X1 - X0), z = Z0 + rng() * (Z1 - Z0);
      const d = sdfIslands(x, z), td = trackDist(x, z);
      if (!test(d, td.d, x, z)) continue;
      if (Math.hypot(x - 42, z - 12) < 30) continue;
      make(x, z, td, made);
      made++;
    }
  };
  scatter(140, (d, t) => d < -8 && t > 2.5, (x, z) => place(S.createBush(Math.floor(rng() * 1e6)), x, z, rng() * 6.28));
  scatter(14, (d, t) => d < -5 && t > 2.5 && t < 9, (x, z, td) => {
    place(S.createTiki(Math.floor(rng() * 1e6)), x, z, Math.atan2(track.px[td.i] - x, track.pz[td.i] - z));
    colliders.push({ x, z, r: 0.8 });
  });
  scatter(26, (d, t) => d < -3.5 && d > -11 && t > 5, (x, z) => place(S.createUmbrella(Math.floor(rng() * 1e6)), x, z, rng() * 6.28));
  scatter(60, (d, t) => d > -1 && d < 16 && t > 6, (x, z) => place(S.createRock(Math.floor(rng() * 1e6)), x, z, rng() * 6.28, hf.heightAt(x, z) - 0.15));
  scatter(18, (d, t) => d < -4 && d > -9 && t > 4, (x, z) => {
    const sb = S.createSurfboard(Math.floor(rng() * 1e6));
    place(sb, x, z, rng() * 6.28);
    sb.rotation.x = -1.25; sb.position.y += 0.95; // stuck upright in the sand
  });
  scatter(9, (d, t) => d > 28 && d < 70 && t > 25, (x, z) => place(S.createBoat(Math.floor(rng() * 1e6)), x, z, rng() * 6.28, 0));

  freeze(statics);

  // clouds and gulls (animated, not frozen)
  const clouds = [];
  for (let i = 0; i < 16; i++) {
    const c = S.createCloud(i + 3);
    const a = rng() * 6.28, r = 250 + rng() * 800;
    c.position.set(90 + Math.cos(a) * r, 130 + rng() * 110, 100 + Math.sin(a) * r);
    c.rotation.y = rng() * 6.28;
    scene.add(c); clouds.push(c);
  }
  const gulls = [];
  for (let i = 0; i < 12; i++) {
    const g = S.createSeagull();
    g.scale.setScalar(1.6);
    scene.add(g);
    gulls.push({ o: g, cx: X0 + 80 + rng() * (X1 - X0 - 160), cz: Z0 + 80 + rng() * (Z1 - Z0 - 160), r: 14 + rng() * 30, y: 13 + rng() * 16, sp: (0.25 + rng() * 0.3) * (rng() < 0.5 ? -1 : 1), ph: rng() * 6.28 });
  }

  // tiki coin spots: rows across the road on land, single file on bridges
  const pickupSpots = [];
  for (let i = 40; i < track.n - 20; i += 46) {
    const sx = track.tz[i], sz = -track.tx[i];
    const lanes = track.hw[i] > 4 ? [-3, 0, 3] : [0];
    const wob = Math.sin(i * 0.37) * 1.2;
    for (const l of lanes) pickupSpots.push({ x: track.px[i] + sx * (l + (lanes.length > 1 ? wob : 0)), z: track.pz[i] + sz * (l + (lanes.length > 1 ? wob : 0)), y: track.y[i] + 1.0 });
  }

  // minimap shapes
  const islandPolys = prims.map((p) => {
    const out = [];
    if (p.t === 1) {
      const ang = Math.atan2(p.bz - p.az, p.bx - p.ax);
      for (let k = 0; k <= 8; k++) { const a = ang + Math.PI / 2 + (k / 8) * Math.PI; out.push([p.ax + Math.cos(a) * p.ra, p.az + Math.sin(a) * p.ra]); }
      for (let k = 0; k <= 8; k++) { const a = ang - Math.PI / 2 + (k / 8) * Math.PI; out.push([p.bx + Math.cos(a) * p.rb, p.bz + Math.sin(a) * p.rb]); }
    } else {
      for (let k = 0; k < 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        if (p.t === 0) out.push([p.x + Math.cos(a) * p.r, p.z + Math.sin(a) * p.r]);
        else { const lx = Math.cos(a) * p.rx, lz = Math.sin(a) * p.rz; out.push([p.x + lx * p.c - lz * p.s, p.z + lx * p.s + lz * p.c]); }
      }
    }
    return out;
  });
  const outline = [];
  for (let i = 0; i < track.n; i += 6) outline.push([track.px[i], track.pz[i]]);

  const world = {
    sky, track, heightAt: hf.heightAt, sdf: sdfIslands, colliders, startIdx, sunDir, fog, pickupSpots,
    minimap: { outline, islands: islandPolys }, bounds: { X0, X1, Z0, Z1 },
    clouds, terrainUniforms: terrain.material.uniforms, waterUniforms: water.material.uniforms,
    setFogRange(near, far) {
      for (const u of [terrain.material.uniforms, water.material.uniforms]) { u.uFogNear.value = near; u.uFogFar.value = far; }
    },
    update(t, dt, camPos) {
      water.material.uniforms.uTime.value = t;
      sky.position.copy(camPos);
      for (const s of swaying) { s.o.rotation.z = s.base + Math.sin(t * 1.1 + s.ph) * 0.045; s.o.rotation.x = s.basex + Math.sin(t * 0.8 + s.ph * 1.7) * 0.035; }
      for (let i = 0; i < flames.length; i++) { const f = flames[i], k = 0.85 + 0.3 * Math.abs(Math.sin(t * 11 + i * 2.3)); f.scale.set(k, 0.8 + 0.5 * Math.abs(Math.sin(t * 8 + i)), k); }
      for (const c of clouds) { c.position.x += dt * 2.2; if (c.position.x > 1200) c.position.x = -1000; }
      for (const g of gulls) {
        const a = g.ph + t * g.sp;
        g.o.position.set(g.cx + Math.cos(a) * g.r, g.y + Math.sin(t * 0.7 + g.ph) * 1.5, g.cz + Math.sin(a) * g.r);
        g.o.rotation.y = Math.atan2(-Math.sin(a) * g.sp, Math.cos(a) * g.sp);
        const flap = Math.sin(t * 7 + g.ph) * 0.6;
        if (g.o.userData.wingL) g.o.userData.wingL.rotation.z = flap;
        if (g.o.userData.wingR) g.o.userData.wingR.rotation.z = -flap;
      }
    },
  };
  return world;
}
