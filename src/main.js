// Fruit Rush: Island Grand Prix. Game loop, states, camera, race rules.
import * as THREE from 'three';
import { buildWorld, mulberry32, HW_LAND } from './world.js';
import { createFX } from './fx.js';
import { Racer, POINTS_NEEDED, FOOT_MAX } from './racer.js';
import { CHARACTERS, createCharacter, poseCharacter } from './assets/characters.js';
import { VEHICLES, createVehicle } from './assets/vehicles.js';
import * as S from './assets/scenery.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js?v=crew8';
import { createCastStage } from './portraits.js';
import { createPipeline, makeEnvironment } from './post.js';

const LAPS = 3;
const DIFF = {
  chill: { speed: 0.86, eject: false, targetsPlayer: 0 },
  spicy: { speed: 0.94, eject: true, targetsPlayer: 0.35 },
  volcano: { speed: 1.0, eject: true, targetsPlayer: 0.7 },
};
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;   // only used for direct-to-canvas renders (thumbnails); the game goes through post.js
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const pipe = createPipeline(renderer);
let retro = true;
try { retro = localStorage.getItem('fruitrush.retro') !== '0'; } catch (e) { /* private mode */ }
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.3, 4000);
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const ih = Math.round(Math.min(h * Math.min(window.devicePixelRatio, 2), 1440));
  const iw = Math.round(ih * w / h);
  renderer.setPixelRatio(1);
  renderer.setSize(iw, ih, false);
  canvas.style.imageRendering = 'auto';
  pipe.retro = retro;
  pipe.setSize(iw, ih);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  if (game.fx) game.fx.setPixelScale(pipe.sceneHeight);
}

// ---------------------------------------------------------------- game object
const game = {
  scene, racers: [], state: 'title', frame: 0, laps: LAPS, raceTime: 0, shake: 0, slowmo: 0,
  aiEject: false, aiTargetsPlayer: 0, player: null, time: 0,
  input: { throttle: 0, brake: 0, steer: 0, drift: false, ejectPressed: false, smashPressed: false },
  nearCamera(x, z, r) { return (camera.position.x - x) ** 2 + (camera.position.z - z) ** 2 < r * r; },
};
window.__game = game;

const world = buildWorld(scene);
world.groundAt = world.heightAt;
game.world = world;
scene.fog = new THREE.Fog(world.fog.color, world.fog.near, world.fog.far);
scene.add(new THREE.HemisphereLight(0xcfefff, 0xf6e2b8, 1.15));
const sun = new THREE.DirectionalLight(0xfff0d0, 2.9);
sun.position.copy(world.sunDir).multiplyScalar(100);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
{
  const sc = sun.shadow.camera, R = 62;
  sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 1; sc.far = 420;
  sc.updateProjectionMatrix();
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2.5;
}
scene.add(sun, sun.target);
// keep the shadow box around the action, snapped to whole texels so shadows do not swim
const _sf = new THREE.Vector3(), _sr = new THREE.Vector3(), _su = new THREE.Vector3(), _sd = new THREE.Vector3();
function updateSun() {
  camera.getWorldDirection(_sd); _sd.y = 0; if (_sd.lengthSq() < 1e-6) _sd.set(0, 0, 1); _sd.normalize();
  _sf.copy(camera.position).addScaledVector(_sd, 38); _sf.y = 0;
  _sr.crossVectors(world.sunDir, _su.set(0, 1, 0)).normalize(); _su.crossVectors(_sr, world.sunDir).normalize();
  const tex = 124 / 2048, a = Math.round(_sf.dot(_sr) / tex) * tex, b = Math.round(_sf.dot(_su) / tex) * tex, c = _sf.dot(world.sunDir);
  _sf.set(0, 0, 0).addScaledVector(_sr, a).addScaledVector(_su, b).addScaledVector(world.sunDir, c);
  sun.target.position.copy(_sf);
  sun.position.copy(_sf).addScaledVector(world.sunDir, 220);
  sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
}
const envTex = world.sky ? makeEnvironment(renderer, world.sky) : null;
if (envTex) { scene.environment = envTex; scene.environmentIntensity = 0.55; }

// ---------------------------------------------------------------- time of day
// Every race is dealt one of two evenings: a thick orange SUNSET, or the BLUE HOUR (sun just gone, moon out, pink and purple afterglow).
const hemi = scene.children.find((o) => o.isHemisphereLight);
const C = (r, g, b) => new THREE.Color(r, g, b);
const lowSun = (y) => new THREE.Vector3(world.sunDir.x, 0, world.sunDir.z).normalize().setY(y).normalize();
const DAY = { sunDir: world.sunDir.clone(), sun: new THREE.Color(0xfff0d0), sunI: 2.9, sky: new THREE.Color(0xcfefff), ground: new THREE.Color(0xf6e2b8), hemiI: 1.15, env: 0.55,
  fog: world.fog.color.clone(), fogNear: 260, fogFar: 1500, lit: C(1.04, 1.01, 0.95), shade: C(0.50, 0.58, 0.74), ref: C(0.72, 0.9, 1.0), glit: C(1.0, 0.97, 0.85), waterMul: C(1, 1, 1), tint: C(1, 1, 1), cloud: C(1, 1, 1), dream: 0.25,
  top: C(0.62, 0.17, 0.008), mid: C(0.80, 0.26, 0.012), hor: C(0.70, 0.11, 0.006), glow: C(1.5, 0.75, 0.12), disc: 1, night: 0 };
const SUNSET = { sunDir: lowSun(0.17), sun: new THREE.Color(0xff8a2e), sunI: 2.0, sky: new THREE.Color(0xff8a30), ground: new THREE.Color(0x5a2c14), hemiI: 0.38, env: 0.12,
  fog: C(0.74, 0.215, 0.011), fogNear: 25, fogFar: 620, lit: C(0.95, 0.46, 0.16), shade: C(0.26, 0.115, 0.06), ref: C(0.80, 0.26, 0.02), glit: C(1.8, 0.85, 0.2), waterMul: C(0.30, 0.16, 0.14), tint: C(1.0, 0.96, 0.9), cloud: C(0.60, 0.17, 0.035), dream: 1,
  top: C(0.62, 0.17, 0.008), mid: C(0.80, 0.26, 0.012), hor: C(0.70, 0.11, 0.006), glow: C(1.5, 0.75, 0.12), disc: 1, night: 0 };
const BLUE = { sunDir: lowSun(0.085), sun: new THREE.Color(0xff5fa8), sunI: 1.25, sky: new THREE.Color(0x5560ff), ground: new THREE.Color(0x3a1c58), hemiI: 0.62, env: 0.10,
  fog: C(0.115, 0.075, 0.30), fogNear: 40, fogFar: 900, lit: C(0.34, 0.14, 0.28), shade: C(0.045, 0.038, 0.13), ref: C(0.20, 0.08, 0.34), glit: C(2.4, 0.70, 1.25), waterMul: C(0.10, 0.12, 0.36), tint: C(0.96, 0.95, 1.08), cloud: C(0.17, 0.06, 0.17), dream: 0.9,
  top: C(0.012, 0.020, 0.16), mid: C(0.12, 0.05, 0.36), hor: C(0.95, 0.20, 0.30), glow: C(1.5, 0.42, 0.55), disc: 0, night: 1 };
const NOW = { sunDir: new THREE.Vector3(), sun: C(1, 1, 1), sky: C(1, 1, 1), ground: C(1, 1, 1), fog: C(1, 1, 1), lit: C(1, 1, 1), shade: C(1, 1, 1), ref: C(1, 1, 1), glit: C(1, 1, 1), waterMul: C(1, 1, 1), tint: C(1, 1, 1), cloud: C(1, 1, 1), top: C(1, 1, 1), mid: C(1, 1, 1), hor: C(1, 1, 1), glow: C(1, 1, 1) };
const EVE = { ...NOW, sunDir: new THREE.Vector3(), sun: C(1, 1, 1), sky: C(1, 1, 1), ground: C(1, 1, 1), fog: C(1, 1, 1), lit: C(1, 1, 1), shade: C(1, 1, 1), ref: C(1, 1, 1), glit: C(1, 1, 1), waterMul: C(1, 1, 1), tint: C(1, 1, 1), cloud: C(1, 1, 1), top: C(1, 1, 1), mid: C(1, 1, 1), hor: C(1, 1, 1), glow: C(1, 1, 1) };
function blend(out, a, b, k) {
  for (const key in a) {
    const x = a[key];
    if (typeof x === 'number') out[key] = x + (b[key] - x) * k;
    else if (x.isColor) out[key].copy(x).lerp(b[key], k);
    else { out[key].copy(x).lerp(b[key], k).normalize(); }
  }
  return out;
}
const moonDir = new THREE.Vector3(-world.sunDir.x * 0.55 + world.sunDir.z * 0.45, 0, -world.sunDir.z * 0.55 - world.sunDir.x * 0.45).normalize().setY(0.42).normalize();
const duskSky = new THREE.Mesh(new THREE.SphereGeometry(1400, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
  uniforms: { uMood: { value: 0 }, uSun: { value: world.sunDir }, uMoon: { value: moonDir }, uTop: { value: NOW.top }, uMid: { value: NOW.mid }, uHor: { value: NOW.hor }, uGlow: { value: NOW.glow }, uDisc: { value: 1 }, uNight: { value: 0 }, uTime: { value: 0 } },
  vertexShader: `varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform float uMood; uniform vec3 uSun; uniform vec3 uMoon; uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHor; uniform vec3 uGlow; uniform float uDisc; uniform float uNight; uniform float uTime;
    varying vec3 vD;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      vec3 d = normalize(vD);
      float h = clamp(d.y, -0.2, 1.0);
      vec3 sd = normalize(uSun);
      float s = max(dot(d, sd), 0.0);
      float az = max(dot(normalize(d.xz + 1e-5), normalize(sd.xz)), 0.0);     // how much we look toward where the sun is / was
      vec3 col = mix(uMid, uTop, smoothstep(0.05, 0.75, h));
      // sunset: a red band all round the horizon. blue hour: the afterglow hugs the horizon and gathers where the sun went down
      float band = 1.0 - smoothstep(-0.02, 0.10, h);
      float after = exp(-max(h, 0.0) * 7.0) * (0.25 + 0.75 * pow(az, 3.0));
      col = mix(col, uHor, mix(band, clamp(after, 0.0, 1.0), uNight));
      col += uGlow * (pow(s, 10.0) * 0.45 + pow(s, 60.0) * 0.5) * mix(1.0, 0.8, uNight);
      col += uGlow * pow(s, 900.0) * 6.0 * uDisc;
      if (uNight > 0.01) {
        // stars
        vec2 sp = vec2(atan(d.z, d.x) * 90.0, asin(clamp(d.y, -1.0, 1.0)) * 140.0);
        vec2 cell = floor(sp), f = fract(sp) - 0.5;
        float r = hash(cell);
        float star = step(0.955, r) * smoothstep(0.22, 0.0, length(f + (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.5));
        star *= 0.6 + 0.4 * sin(uTime * (2.0 + r * 5.0) + r * 40.0);
        col += vec3(0.9, 0.92, 1.3) * star * smoothstep(0.08, 0.45, h) * 1.6 * uNight;
        // crescent moon with a soft halo
        vec3 md = normalize(uMoon);
        float m = dot(d, md);
        vec3 side = normalize(cross(md, vec3(0.0, 1.0, 0.0)));
        float disc = smoothstep(0.99925, 0.99945, m);
        float bite = smoothstep(0.99915, 0.99940, dot(d, normalize(md + side * 0.016 + vec3(0.0, 0.006, 0.0))));
        col += vec3(1.9, 1.85, 1.6) * disc * (1.0 - bite * 0.93) * uNight;
        col += vec3(0.35, 0.38, 0.75) * (pow(max(m, 0.0), 220.0) * 0.5 + pow(max(m, 0.0), 30.0) * 0.12) * uNight;
      }
      gl_FragColor = vec4(col, uMood);
      #include <colorspace_fragment>
    }`,
}));
const cloudMats = new Set();
for (const c of world.clouds || []) c.traverse((o) => { if (o.material && o.material.color) cloudMats.add(o.material); });
duskSky.renderOrder = -500; duskSky.frustumCulled = false;
scene.add(duskSky);
// mode: auto (follows the race), sunset, blue, day. Key T cycles. eve: which evening this race was dealt (0 sunset, 1 blue hour).
const mood = { v: 1, target: 1, mode: 'auto', eve: Math.random() < 0.5 ? 1 : 0, eveV: 0 };
mood.eveV = mood.eve;
function dealEvening(announce) {
  mood.eve = Math.random() < 0.5 ? 1 : 0;
  if (announce && mood.mode === 'auto') setTimeout(() => ui.toast(mood.eve ? 'TONIGHT: BLUE HOUR' : 'TONIGHT: SUNSET', { color: mood.eve ? '#b48cff' : '#ffb347', duration: 2.2 }), 600);
}
function applyMood(m) {
  const k = m * m * (3 - 2 * m);
  blend(EVE, SUNSET, BLUE, mood.eveV * mood.eveV * (3 - 2 * mood.eveV));
  blend(NOW, DAY, EVE, k);
  world.sunDir.copy(NOW.sunDir);
  sun.color.copy(NOW.sun); sun.intensity = NOW.sunI;
  if (hemi) { hemi.color.copy(NOW.sky); hemi.groundColor.copy(NOW.ground); hemi.intensity = NOW.hemiI; }
  scene.environmentIntensity = NOW.env;
  world.fog.color.copy(NOW.fog); scene.fog.color.copy(NOW.fog);
  scene.fog.near = NOW.fogNear; scene.fog.far = NOW.fogFar; world.setFogRange(NOW.fogNear, NOW.fogFar);
  world.terrainUniforms.uLitCol.value.copy(NOW.lit); world.terrainUniforms.uShadeCol.value.copy(NOW.shade);
  const wu = world.waterUniforms;
  wu.uSkyRef.value.copy(NOW.ref); wu.uSunCol.value.copy(NOW.glit); wu.uDusk.value = k; wu.uWaterMul.value.copy(NOW.waterMul); wu.uMoon.value.copy(moonDir); wu.uNight.value = EVE.night;
  for (const m of cloudMats) m.color.copy(NOW.cloud);
  if (game.fx) game.fx.tint.copy(NOW.lit).lerp(NOW.shade, 0.4).multiplyScalar(1.05 - k * (0.6 - 0.25 * mood.eveV));
  const pu = pipe.material.uniforms;
  pu.uTint.value.copy(NOW.tint); pu.uDream.value = NOW.dream;
  const su = duskSky.material.uniforms;
  su.uMood.value = k; su.uDisc.value = EVE.disc; su.uNight.value = EVE.night; su.uTop.value.copy(EVE.top); su.uMid.value.copy(EVE.mid); su.uHor.value.copy(EVE.hor); su.uGlow.value.copy(EVE.glow);
  duskSky.visible = k > 0.002;
}
function updateMood(dt, t) {
  let tg = 0, eve = mood.eve;
  if (mood.mode === 'day') tg = 0;
  else if (mood.mode === 'sunset') { tg = 1; eve = 0; }
  else if (mood.mode === 'blue') { tg = 1; eve = 1; }
  else if (game.state === 'title') { tg = 1; eve = 0; }               // the title screen lives in the evening
  else if (game.state === 'select') tg = 0.3;
  else if (game.player) tg = clamp(0.3 + Math.max(0, game.player.prog) / world.track.n * 0.9, 0.3, 1);   // late afternoon on the grid, full evening before lap 1 ends
  mood.target = tg;
  mood.v += (tg - mood.v) * Math.min(1, dt * (mood.mode === 'auto' && game.state !== 'select' ? 0.6 : 2.5));
  mood.eveV += (eve - mood.eveV) * Math.min(1, dt * 1.2);
  applyMood(mood.v);
  duskSky.material.uniforms.uTime.value = t;
  duskSky.position.copy(camera.position);
}

game.fx = createFX(scene, world);
const audio = game.audio = createAudio();
const ui = createUI(document.getElementById('ui'));
ui.onSound = (n) => audio.sfx(n);
resize();
window.addEventListener('resize', resize);

// ---------------------------------------------------------------- pickups (tiki coins)
const pickups = world.pickupSpots.map((s, i) => {
  const m = S.createPickup();
  m.position.set(s.x, s.y, s.z);
  scene.add(m);
  return { m, x: s.x, y: s.y, z: s.z, t: 0, ph: i * 0.7 };
});
let combo = 0, comboT = 0;

// ---------------------------------------------------------------- extras: surfers and spectators
const rng = mulberry32(77);
const surfers = [];
for (let tries = 0; tries < 3000 && surfers.length < 7; tries++) {
  const x = world.bounds.X0 + 40 + rng() * (world.bounds.X1 - world.bounds.X0 - 80), z = world.bounds.Z0 + 40 + rng() * (world.bounds.Z1 - world.bounds.Z0 - 80);
  const d = world.sdf(x, z);
  if (d < 32 || d > 75) continue;
  if (world.track.nearestGlobal(x, z, 2) >= 0) continue;
  if (surfers.some((s) => Math.hypot(s.cx - x, s.cz - z) < 60)) continue;
  const grp = new THREE.Group();
  const board = S.createSurfboard(surfers.length * 13 + 5);
  const ch = createCharacter(CHARACTERS[(surfers.length * 3 + 1) % CHARACTERS.length].id);
  ch.position.y = 0.1;
  grp.add(board, ch);
  scene.add(grp);
  surfers.push({ grp, ch, cx: x, cz: z, rx: 12 + rng() * 10, rz: 7 + rng() * 8, sp: (0.35 + rng() * 0.25) * (rng() < 0.5 ? -1 : 1), ph: rng() * 6.28 });
}
const fans = [];
{
  const tr = world.track;
  for (let k = 0; k < 10; k++) {
    const i = (world.startIdx + tr.n - 14 + k * 5 + (k % 2) * 2) % tr.n, side = k % 2 ? 1 : -1;
    const x = tr.px[i] + tr.tz[i] * side * (HW_LAND + 3 + (k % 3) * 0.7), z = tr.pz[i] - tr.tx[i] * side * (HW_LAND + 3 + (k % 3) * 0.7);
    const ch = createCharacter(CHARACTERS[(k * 5 + 2) % CHARACTERS.length].id);
    ch.position.set(x, world.heightAt(x, z), z);
    ch.rotation.y = Math.atan2(tr.px[i] - x, tr.pz[i] - z);
    scene.add(ch);
    fans.push({ ch, ph: k * 1.3 });
  }
}
// arrow above the kart you are chasing on foot
const marker = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.4, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xff2a4a }));
marker.visible = false;
scene.add(marker);

// ---------------------------------------------------------------- thumbnails for the select screen
function makeThumbs() {
  const ts = new THREE.Scene();
  ts.add(new THREE.HemisphereLight(0xffffff, 0xbba888, 1.9));
  const dl = new THREE.DirectionalLight(0xffffff, 2.6); dl.position.set(2, 4, 3); ts.add(dl);
  if (envTex) { ts.environment = envTex; ts.environmentIntensity = 0.6; }
  renderer.setRenderTarget(null);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  renderer.setSize(320, 320, false);
  const shoot = (obj, bg, from, at) => {
    ts.background = new THREE.Color(bg);
    ts.add(obj);
    cam.position.set(...from); cam.lookAt(...at);
    renderer.render(ts, cam);
    const url = canvas.toDataURL('image/png');
    ts.remove(obj);
    return url;
  };
  const chars = CHARACTERS.map(c=>({...c,liveDriver:true}));
  const vehs = VEHICLES.map((v) => ({ ...v, thumb: shoot(createVehicle(v.id), '#8fdcf0', [3.4, 2.3, 4.2], [0, 0.55, 0]) }));
  return { chars, vehs };
}
const thumbs = makeThumbs();
const stage = createCastStage(renderer);
resize();

// ---------------------------------------------------------------- showroom (select screen preview)
const SHOW = { x: -79, z: 28 };
const showroom = new THREE.Group();
showroom.position.set(SHOW.x, world.heightAt(SHOW.x, SHOW.z) + 0.05, SHOW.z);
showroom.visible = false;
scene.add(showroom);
let showKey = '';
function setShowroom(charId, vehId) {
  const key = charId + '/' + vehId;
  if (key === showKey) return;
  showKey = key;
  showroom.clear();
  const k = createVehicle(vehId || VEHICLES[0].id), c = createCharacter(charId || CHARACTERS[0].id);
  k.userData.seat.add(c);
  showroom.add(k);
  showroom.userData = { c };
}

// ---------------------------------------------------------------- race setup
function clearRacers() { for (const r of game.racers) r.dispose(); game.racers = []; game.player = null; }

function setupRace({ characterId, vehicleId, difficulty }, attract = false) {
  clearRacers();
  const diff = DIFF[difficulty] || DIFF.spicy;
  game.diff = diff; game.aiEject = diff.eject && !attract; game.aiTargetsPlayer = diff.targetsPlayer;
  const others = CHARACTERS.filter((c) => c.id !== characterId).sort(() => Math.random() - 0.5);
  const vehPool = VEHICLES.filter((v) => v.id !== vehicleId).sort(() => Math.random() - 0.5);
  const playerSlot = attract ? -1 : 6;
  const tr = world.track;
  for (let k = 0; k < 8; k++) {
    const isPlayer = k === playerSlot;
    const r = new Racer(game, isPlayer ? { charId: characterId, vehId: vehicleId, isPlayer: true, slot: k } : { charId: (others.pop() || CHARACTERS[k]).id, vehId: (vehPool.pop() || VEHICLES[k]).id, slot: k });
    r.placeOnGrid(tr.n - 5 - 7 * Math.floor(k / 2) - (k % 2) * 3, k % 2 ? -2.6 : 2.6);
    r.speedMul = diff.speed;
    game.racers.push(r);
    if (isPlayer) game.player = r;
  }
  for (const p of pickups) { p.t = 0; p.m.visible = true; }
  game.raceTime = 0; game.resultsT = -1; game.lastPos = 0; combo = 0;
  camYaw = game.racers[0].yaw;
}

function startAttract() {
  setupRace({ characterId: null, vehicleId: null, difficulty: 'spicy' }, true);
  game.state = 'title';
}

function startCountdown(choice) {
  game.choice = choice;
  setupRace(choice);
  dealEvening(true);
  game.state = 'countdown'; game.countT = 3.999; game.countShown = -1; game.introT = INTRO_T;
  showroom.visible = false;
  ui.hideAll();
  ui.showHUD(false); game.hudOn = false;
  audio.music(null);
  pushRanking();
}

let titleStarted, hiddenAt;
let previewSurf = new URLSearchParams(location.search).has('surf');
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = performance.now();
  else if (hiddenAt != null) {
    if (titleStarted != null) titleStarted += performance.now() - hiddenAt;
    hiddenAt = null;
  }
});
function gotoTitle() {
  titleStarted = null;
  ui.hideAll(); ui.showHUD(false);
  startAttract();
  audio.music('menu'); audio.engine(false);
  ui.showTitle({ onStart: gotoSelect });
}
function gotoSelect() {
  game.state = 'select';
  showroom.visible = true;
  setShowroom(CHARACTERS[0].id, VEHICLES[0].id);
  ui.onPreview = ({ characterId, vehicleId }) => setShowroom(characterId || CHARACTERS[0].id, vehicleId || VEHICLES[0].id);
  ui.showSelect({ characters: thumbs.chars, vehicles: thumbs.vehs, onConfirm: startCountdown, onBack: gotoTitle });
}

// ---------------------------------------------------------------- race events
function ordered() {
  return game.racers.slice().sort((a, b) => (a.finished && b.finished ? a.finishTime - b.finishTime : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog));
}
function pushRanking() {
  ui.hud.setRanking(ordered().map((r) => ({ name: r.name, color: r.color, isPlayer: r.isPlayer, wrecked: r.mode === 'wrecked' })));
}
game.onRageFull = () => { audio.sfx('ejectReady'); ui.toast('RAGE FULL! PRESS E', { color: '#ff3b6b', duration: 1.8 }); };
game.onPlayerEject = () => { ui.flash('#ffffff', 0.25); game.slowmo = 0.45; ui.toast('EJECT!', { color: '#ffd23a', duration: 1.0 }); };
game.onPlayerLatch = (o) => { ui.toast('MASH SPACE!', { color: '#ff7a2a', duration: 1.0 }); };
game.onPlayerReseat = () => { ui.toast('BACK IN THE SEAT!', { color: '#58e06a', duration: 1.0 }); };
game.onPlayerAttacked = (a) => { ui.toast(`${a.name.toUpperCase()} IS ON YOUR KART! MASH SPACE!`, { color: '#ff3b6b', duration: 2.0 }); };
game.onPlayerShookOff = () => { ui.toast('SHAKEN OFF!', { color: '#58e06a', duration: 1.2 }); };
game.onWreck = (victim, by) => {
  const near = victim.isPlayer || by.isPlayer || game.nearCamera(victim.x, victim.z, 90);
  if (near) { audio.sfx('explode', { volume: victim.isPlayer || by.isPlayer ? 1 : 0.5 }); setTimeout(() => audio.sfx('ko', { volume: 0.6 }), 250); }
  if (by.isPlayer) { ui.flash('#fff3b0', 0.3); game.shake = 0.9; ui.toast(`${victim.name.toUpperCase()}'S KART SMASHED!`, { color: '#ffd23a', duration: 1.8 }); }
  else if (victim.isPlayer) { ui.flash('#ff5a5a', 0.4); game.shake = 1; ui.toast('YOUR KART GOT SMASHED!', { color: '#ff3b6b', duration: 2.2 }); }
};
game.onLap = (r) => {
  if (r.lap === LAPS - 1) { audio.sfx('finalLap'); ui.toast('FINAL LAP!', { color: '#ff3b6b', duration: 2 }); audio.setMusicIntensity(1); }
  else { audio.sfx('lap'); ui.toast(`LAP ${r.lap + 1}`, { color: '#ffd23a' }); }
};
game.onFinish = (r) => {
  if (!r.isPlayer) return;
  const place = ordered().indexOf(r) + 1;
  audio.sfx(place <= 3 ? 'finish' : 'lose');
  ui.toast(place === 1 ? 'YOU WIN!' : 'FINISH!', { color: '#ffd23a', duration: 2.5 });
  game.resultsT = 3.2;
  audio.engine(false);
};
function showResults() {
  game.state = 'results';
  const tr = world.track;
  const list = ordered().map((r, i) => ({
    place: i + 1, name: r.name, color: r.color, isPlayer: r.isPlayer, smashed: r.smashed,
    time: r.finished ? r.finishTime : game.raceTime + Math.max(1, (LAPS * tr.n - r.prog) * tr.step / 25),
  }));
  ui.showHUD(false);
  audio.music('results'); audio.setMusicIntensity(0);
  ui.showResults({ results: list, onRestart: () => startCountdown(game.choice), onMenu: gotoTitle });
}

// ---------------------------------------------------------------- input
const keys = new Set();
let paused = false;
function togglePause() {
  if (game.state !== 'race') return;
  paused = !paused;
  if (paused) { audio.engine(false); ui.showPause({ onResume: togglePause, onRestart: () => { paused = false; ui.hidePause(); startCountdown(game.choice); }, onQuit: () => { paused = false; ui.hidePause(); gotoTitle(); } }); }
  else ui.hidePause();
}
window.addEventListener('keydown', (e) => {
  audio.resume();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && game.state !== 'title' && game.state !== 'select') e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (game.state === 'title' && e.code === 'KeyB' && !e.metaKey && !e.ctrlKey) {
    previewSurf = true;
    titleStarted = null;
  }
  if (e.code === 'KeyM') audio.toggleMute();
  if (e.code === 'KeyT') { const order = ['auto', 'sunset', 'blue', 'day']; mood.mode = order[(order.indexOf(mood.mode) + 1) % order.length]; ui.toast({ auto: 'SKY: SURPRISE ME', sunset: 'SKY: SUNSET', blue: 'SKY: BLUE HOUR', day: 'SKY: SUNNY DAY' }[mood.mode], { color: '#ffb347', duration: 1.2 }); }
  if (e.code === 'KeyG') { retro = !retro; try { localStorage.setItem('fruitrush.retro', retro ? '1' : '0'); } catch (err) { /* ignore */ } resize(); ui.toast(retro ? 'RETRO TV: ON' : 'RETRO TV: OFF', { color: '#7df9ff', duration: 1.2 }); }
  if (game.state === 'race' || game.state === 'countdown') {
    if (e.code === 'KeyE') game.input.ejectPressed = true;
    if (e.code === 'Space' || e.code === 'KeyJ' || e.code === 'Enter') game.input.smashPressed = true;
    if ((e.code === 'KeyP' || e.code === 'Escape') && !(paused && e.code === 'Escape')) togglePause();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
window.addEventListener('pointerdown', () => audio.resume());
// car radio: show what is playing, N skips to the next song
audio.onTrackChange = (info) => { if (info && info.role === 'race' && (game.state === 'race' || game.state === 'countdown')) ui.toast(`\u266a ${info.title.toUpperCase()}`, { color: '#ffe066', duration: 2.4 }); };
window.addEventListener('keydown', (e) => { if (e.code === 'KeyN' && game.state === 'race') audio.nextTrack(); });
const creditEl = document.createElement('div');
creditEl.textContent = 'Music: Kevin MacLeod (incompetech.com), CC BY 4.0';
creditEl.style.cssText = 'position:fixed;left:0;right:0;bottom:1.2vh;text-align:center;font:500 1.3vh system-ui,sans-serif;letter-spacing:.08em;color:#fff;opacity:.5;text-shadow:0 1px 3px #000;pointer-events:none;z-index:5;display:none';
document.body.appendChild(creditEl);
setInterval(() => { creditEl.style.display = game.state === 'title' || game.state === 'results' || paused ? 'block' : 'none'; }, 300);
function readInput() {
  const i = game.input, k = (c) => keys.has(c);
  i.throttle = k('KeyW') || k('ArrowUp') ? 1 : 0;
  i.brake = k('KeyS') || k('ArrowDown') ? 1 : 0;
  i.steer = (k('KeyA') || k('ArrowLeft') ? 1 : 0) - (k('KeyD') || k('ArrowRight') ? 1 : 0);
  i.drift = k('ShiftLeft') || k('ShiftRight') || k('Space');
}

// ---------------------------------------------------------------- simulation
function collideKarts() {
  const rs = game.racers;
  for (let a = 0; a < rs.length; a++) for (let b = a + 1; b < rs.length; b++) {
    const A = rs[a], B = rs[b];
    if (!A.active || !B.active || A.ghost || B.ghost || A.sinkT > 0 || B.sinkT > 0) continue;
    const dx = B.x - A.x, dz = B.z - A.z, d2 = dx * dx + dz * dz, R = 2.05;
    if (d2 >= R * R || d2 < 1e-6) continue;
    const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = R - d, mt = A.mass + B.mass;
    A.x -= nx * pen * (B.mass / mt); A.z -= nz * pen * (B.mass / mt);
    B.x += nx * pen * (A.mass / mt); B.z += nz * pen * (A.mass / mt);
    const rv = (B.vx - A.vx) * nx + (B.vz - A.vz) * nz;
    if (rv < 0) {
      const j = -rv * 1.25 / mt;
      A.vx -= j * B.mass * nx; A.vz -= j * B.mass * nz; B.vx += j * A.mass * nx; B.vz += j * A.mass * nz;
      if (rv < -4 && (A.isPlayer || B.isPlayer)) { audio.sfx('bump', { volume: clamp(-rv / 14, 0.3, 1) }); game.shake = Math.max(game.shake, 0.2); }
    }
  }
}

function stepPickups(dt, t) {
  comboT -= dt; if (comboT <= 0) combo = 0;
  for (const p of pickups) {
    if (p.t > 0) { p.t -= dt; if (p.t <= 0) p.m.visible = true; continue; }
    p.m.rotation.y = t * 2.6 + p.ph;
    p.m.position.y = p.y + Math.sin(t * 3 + p.ph) * 0.18;
    for (const r of game.racers) {
      if (!r.active || r.ghost) continue;
      const dx = r.x - p.x, dz = r.z - p.z;
      if (dx * dx + dz * dz < 3.6 && Math.abs(r.y - p.y) < 3) {
        p.t = 7; p.m.visible = false;
        r.addPoints(10);
        if (r.isPlayer) { combo = Math.min(8, combo + 1); comboT = 2.5; audio.sfx('pickup', { pitch: 1 + combo * 0.06 }); }
        game.fx.burst(p.x, p.y, p.z, { colors: ['#ffe066', '#fff7c2', '#ffb52a'], count: 8, speed: 4, up: 4, size: 0.35, life: 0.45, gravity: 8 });
        break;
      }
    }
  }
}

let rankT = 0, dotsT = 0;
function stepRace(dt, t) {
  const p = game.player;
  if (game.state === 'countdown') {
    if (game.introT > 0) { game.introT -= dt; if (game.input.smashPressed) game.introT = 0; }
    else {
      if (!game.hudOn) { game.hudOn = true; ui.showHUD(true); ui.hud.setMinimap(world.minimap); pushRanking(); }
      game.countT -= dt;
    }
    const n = Math.floor(game.countT);
    if (game.introT <= 0 && n !== game.countShown) {
      game.countShown = n;
      if (n >= 1) { ui.showCountdown(n); audio.sfx('countdown'); }
      else { ui.showCountdown(0); audio.sfx('go'); audio.music('race'); audio.setMusicIntensity(0); game.state = 'race'; for (const r of game.racers) r.lapStart = 0; }
    }
  } else if (game.state === 'race') game.raceTime += dt;

  // gentle rubber banding so the pack stays a race
  if (p) for (const r of game.racers) {
    if (r.isPlayer) { r.speedMul = 1; continue; }
    const gap = (p.prog - r.prog) * world.track.step;
    r.speedMul = game.diff.speed * (1 + clamp(gap / 900, -0.07, 0.09));
  }
  for (const r of game.racers) r.step(dt, t);
  collideKarts();
  stepPickups(dt, t);

  if (p && (game.state === 'race' || game.state === 'results')) {
    if (game.state === 'race' && p.mode === 'drive' && !p.finished && game.input.ejectPressed && p.points >= POINTS_NEEDED) p.eject();
    if (game.resultsT > 0) { game.resultsT -= dt; if (game.resultsT <= 0) showResults(); }
  }
  // everyone done or far too long after the player: AI just keeps cruising
  rankT -= dt;
  if (rankT <= 0 && p && game.state !== 'results') {
    rankT = 0.25; pushRanking();
    const pos = ordered().indexOf(p) + 1;
    if (game.lastPos && pos < game.lastPos && game.state === 'race' && p.mode === 'drive') { audio.sfx('overtake'); p.addPoints(5); }
    game.lastPos = pos;
  }
}

function updateHUD() {
  const p = game.player;
  if (!p || (game.state !== 'race' && game.state !== 'countdown')) return;
  const pos = ordered().indexOf(p) + 1;
  const onfoot = p.mode !== 'drive' && p.mode !== 'wrecked';
  const tgt = p.mode === 'smash' ? p.target : null;
  const tr = world.track;
  const wrongWay = p.mode === 'drive' && p.vf > 4 && (Math.sin(p.yaw) * tr.tx[p.idx] + Math.cos(p.yaw) * tr.tz[p.idx]) < -0.4;
  ui.hud.update({
    position: pos, total: game.racers.length, lap: clamp(p.lap + 1, 1, LAPS), laps: LAPS, time: game.raceTime, bestLap: p.bestLap,
    speed: Math.round(Math.abs(p.vf) * 4.6), points: p.points, pointsNeeded: POINTS_NEEDED, ejectReady: p.mode === 'drive' && p.points >= POINTS_NEEDED,
    mode: p.mode === 'wrecked' ? 'wrecked' : onfoot ? 'onfoot' : 'drive', onFootTime: Math.max(0, p.footT), onFootMax: FOOT_MAX,
    targetName: tgt ? tgt.name : p.attacker ? 'YOUR KART' : null, targetHealth: tgt ? Math.max(0, tgt.hp) : p.attacker ? Math.max(0, p.hp) : null,
    wrongWay, boost: clamp(p.boostT / 1.5, 0, 1),
  });
  if (--dotsT <= 0) {
    dotsT = 3;
    ui.hud.setMinimapDots(game.racers.map((r) => ({ x: r.x, z: r.z, color: r.color, isPlayer: r.isPlayer })));
  }
}

// ---------------------------------------------------------------- camera
let camYaw = 0, camDist = 7.5, camH = 3.2;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3();
// cinema bars for the title, the pre-race fly-around and the results
const bars = ['top', 'bottom'].map((side) => {
  const b = document.createElement('div');
  b.style.cssText = `position:fixed;left:0;right:0;${side}:0;height:0;background:#000;transition:height .6s cubic-bezier(.2,.8,.2,1);pointer-events:none;z-index:0`;
  document.body.insertBefore(b, document.getElementById('ui'));
  return b;
});
let barsOn = null;
function setBars(on) { on = false;   // black bars switched off: full-screen picture everywhere
  if (on === barsOn) return; barsOn = on; for (const b of bars) b.style.height = on ? '9.5vh' : '0'; }
const INTRO_T = 5.2;
// where the title camera floats: open water, with an island of palms between it and the sun
const titleSpot = (() => {
  const sx0 = SUNSET.sunDir.x, sz0 = SUNSET.sunDir.z, l = Math.hypot(sx0, sz0), sx = sx0 / l, sz = sz0 / l, b = world.bounds;
  let best = { x: b.X0 - 40 * sx, z: b.Z0 - 40 * sz, sx, sz }, bs = -1e9;
  for (let x = b.X0 - 60; x <= b.X1 + 60; x += 12) for (let z = b.Z0 - 60; z <= b.Z1 + 60; z += 12) {
    const hAt = (d, o) => { const px = x + sx * d - sz * o, pz = z + sz * d + sx * o; return px > b.X0 && px < b.X1 && pz > b.Z0 && pz < b.Z1 ? world.heightAt(px, pz) : -7; };
    let ok = true;
    for (let o = -12; o <= 12 && ok; o += 6) for (let d = -6; d <= 42; d += 6) if (hAt(d, o) > -0.8) { ok = false; break; }
    if (!ok) continue;
    let sc = 0;
    for (let o = -90; o <= 90; o += 15) for (let d = 60; d <= 200; d += 14) { const h = hAt(d, o); if (h > 0.4) sc += (Math.abs(o) > 25 ? 1.4 : 0.5) * (d < 130 ? 1.3 : 1); }
    for (let d = 48; d <= 400; d += 16) if (hAt(d, 0) > 0.3) sc -= 1.2;      // keep the sun's path on the water mostly clear
    if (sc > bs) { bs = sc; best = { x, z, sx, sz }; }
  }
  return best;
})();
// Repeat the crossing every 30 seconds of visible menu time.
const titleSurfer = new THREE.Group();
const kai = createCharacter('kai');
kai.position.y = 0.1;
titleSurfer.add(S.createSurfboard(5), kai);
titleSurfer.visible = false;
scene.add(titleSurfer);
const foamGeo = new THREE.SphereGeometry(1, 8, 5);
const foamMat = new THREE.MeshBasicMaterial({ color: 0xffeee0, transparent: true, opacity: 0.68, depthWrite: false });
const foam = Array.from({length: 36}, () => {
  const drop = new THREE.Mesh(foamGeo, foamMat);
  titleSurfer.add(drop);
  return drop;
});
function updateTitleSurfer() {
  titleSurfer.visible = false;
  if (game.state !== 'title' || document.hidden) return;
  const now = performance.now();
  if (titleStarted == null) {
    titleStarted = now - (previewSurf ? 33000 : 0);
    previewSurf = false;
  }
  const seconds = (now - titleStarted) / 1000;
  if (seconds < 30) return;
  const elapsed = seconds % 30;
  if (elapsed >= 10) return;
  titleSurfer.visible = true;
  const {sx, sz} = titleSpot;
  const phase = elapsed * 2.8;
  const depth = 7.4 + 0.38 * Math.sin(phase);
  const halfWidth = 7.4 * camera.aspect * Math.tan(camera.fov * Math.PI / 360);
  const u = elapsed / 5 - 1;
  const side = (halfWidth + 1.6) * u + 3 * Math.max(0, u) ** 3;
  titleSurfer.position.set(camera.position.x + sx * depth - sz * side,
    0.08 + 0.045 * Math.sin(phase), camera.position.z + sz * depth + sx * side);
  titleSurfer.rotation.set(-0.04 * Math.cos(phase), Math.atan2(-sz, sx) - 0.12 * Math.cos(phase),
    0.14 * Math.sin(phase), 'YXZ');
  poseCharacter(kai, 'surf', elapsed);
  foam.forEach((drop, i) => {
    const age = (elapsed * 1.6 + i * 0.618) % 1;
    const size = (1 - age) * 0.085;
    drop.position.set((i % 2 ? 1 : -1) * (0.18 + age * 0.62),
      Math.sin(age * Math.PI) * (0.13 + 0.06 * (i % 4)) - 0.04, -0.48 - age * 2.6);
    drop.scale.set(size, size, size * 2.4);
  });
}

function updateCamera(dt, t) {
  let fov = 68;
  setBars(game.state === 'title' || game.state === 'results' || (game.state === 'countdown' && game.introT > 0));
  if (game.state === 'countdown' && game.introT > 0 && game.player) {
    // fly-around: start low in front of the grid, swing round the side and settle behind your kart
    const p = game.player, u = 1 - game.introT / INTRO_T, e = u * u * (3 - 2 * u);
    const ang = p.yaw + Math.PI * (1 - e) * 0.92, dist = 15 - 7.6 * e, h = 1.3 + 1.8 * e;
    camera.position.set(p.x - Math.sin(ang) * dist, p.y + h, p.z - Math.cos(ang) * dist);
    camLook.set(p.x + Math.sin(p.yaw) * 5 * e, p.y + 1.3, p.z + Math.cos(p.yaw) * 5 * e);
    camera.lookAt(camLook);
    camYaw = p.yaw; camDist = 7.4; camH = 3.1;
    camera.fov += (48 + 18 * e - camera.fov) * Math.min(1, 5 * dt);
    camera.updateProjectionMatrix();
    return;
  }
  if (game.state === 'select') {
    const base = showroom.position;
    camPos.set(base.x + 7.2, base.y + 2.3, base.z - 1.0);
    camLook.set(base.x, base.y + 1.0, base.z + 2.7);
    camera.position.copy(camPos); camera.lookAt(camLook);
    showroom.rotation.y = t * 0.6;
    if (showroom.userData.c) poseCharacter(showroom.userData.c, 'drive', t, { steer: Math.sin(t * 1.3) * 0.5 });
    fov = 52;
  } else if (game.state === 'title') {
    // postcard shot: low over the sea, facing the sunset, drifting slowly sideways while the swell rolls in
    const s = titleSpot, drift = Math.sin(t * 0.05) * 7;
    camera.position.set(s.x - s.sz * drift, 1.5 + Math.sin(t * 0.7) * 0.22, s.z + s.sx * drift);
    camLook.set(camera.position.x + s.sx * 100, 7 + Math.sin(t * 0.31) * 1.2, camera.position.z + s.sz * 100);
    camera.lookAt(camLook);
    camera.rotation.z += Math.sin(t * 0.45) * 0.012;
    fov = 58;
  } else if (!game.player) {
    // attract mode: lazy helicopter shot of the leader
    const lead = ordered()[0];
    if (lead) {
      const a = t * 0.12;
      camPos.set(lead.x + Math.cos(a) * 34, 15 + Math.sin(t * 0.2) * 5, lead.z + Math.sin(a) * 34);
      camera.position.lerp(camPos, 1 - Math.exp(-2 * dt));
      camLook.lerp(tmp.set(lead.x, lead.y + 1, lead.z), 1 - Math.exp(-4 * dt));
      camera.lookAt(camLook);
    }
    fov = 60;
  } else {
    const p = game.player, drive = p.mode === 'drive';
    const fpos = drive ? tmp.set(p.x, p.y + p.hop * 0.5, p.z) : tmp.set(p.fx, p.fy, p.fz);
    let wantYaw = drive ? p.yaw : p.fyaw, dist = 7.4, h = 3.1, look = 5;
    if (p.mode === 'eject') { dist = 9; h = 4.5; look = 2; }
    else if (p.mode === 'foot') { dist = 6.2; h = 2.7; }
    else if (p.mode === 'smash') { dist = 6.5; h = 3.3; look = 0.5; wantYaw = p.target ? p.target.yaw : wantYaw; }
    else if (p.mode === 'return') { dist = 8; h = 3.5; look = 3; wantYaw = camYaw; }
    else if (p.mode === 'wrecked' || p.finished) { wantYaw = camYaw + dt * 0.5; dist = 7; h = 3; look = 0; }
    if (drive && p.drifting) wantYaw -= p.driftDir * 0.25;
    camYaw += wrap(wantYaw - camYaw) * Math.min(1, (p.mode === 'smash' ? 3 : 6.5) * dt);
    camDist += (dist - camDist) * Math.min(1, 4 * dt); camH += (h - camH) * Math.min(1, 4 * dt);
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    camPos.set(fpos.x - fx * camDist, fpos.y + camH, fpos.z - fz * camDist);
    const gy = Math.max(world.heightAt(camPos.x, camPos.z), 0) + 1.1;
    if (camPos.y < gy) camPos.y = gy;
    camera.position.copy(camPos);
    if (game.shake > 0) {
      camera.position.x += (Math.random() - 0.5) * game.shake * 0.7; camera.position.y += (Math.random() - 0.5) * game.shake * 0.7;
      game.shake = Math.max(0, game.shake - dt * 2.2);
    }
    camLook.set(fpos.x + fx * look, fpos.y + 1.3, fpos.z + fz * look);
    camera.lookAt(camLook);
    const sp = drive ? Math.abs(p.vf) : 38;
    fov = 66 + clamp(sp / 34, 0, 1.3) * 13 + (p.boostT > 0 && drive ? 7 : 0);
  }
  camera.fov += (fov - camera.fov) * Math.min(1, 5 * dt);
  camera.updateProjectionMatrix();
  const pl = game.player, sp = pl && pl.mode === 'drive' && game.state === 'race' ? clamp((Math.abs(pl.vf) - 22) / 14, 0, 1) * 0.45 + (pl.boostT > 0 ? 0.55 : 0) : pl && (pl.mode === 'foot' || pl.mode === 'eject') ? 0.8 : 0;
  const us = pipe.material.uniforms.uSpeed; us.value += (sp - us.value) * Math.min(1, 4 * dt);
}

// ---------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  stage.draw(now,ui);
  if (document.hidden || (game.state==='select' && ui.pickingDriver)) {
    last=now;
    return;
  }
  const rdt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (paused) { draw(); return; }
  tick(rdt);
  draw();
}
function draw() { updateSun(); pipe.render(scene, camera, game.time); }
function tick(rdt) {
  let dt = rdt;
  if (game.slowmo > 0) { game.slowmo -= rdt; dt *= 0.3; }
  game.time += dt; game.frame++;
  const t = game.time;
  readInput();
  stepRace(dt, t);
  const p = game.player;
  if (p && game.state === 'race' && !p.finished) audio.engine(p.mode === 'drive', clamp(Math.abs(p.vf) / 34, 0, 1), game.input.throttle);
  else if (game.state === 'countdown') audio.engine(true, 0, game.input.throttle);
  else audio.engine(false);
  if (game.frame % 30 === 0) audio.surf(clamp(1 - world.sdf(camera.position.x, camera.position.z) / -40, 0.25, 1) * 0.6);

  for (const s of surfers) {
    const a = s.ph + t * s.sp, x = s.cx + Math.cos(a) * s.rx, z = s.cz + Math.sin(a) * s.rz;
    s.grp.position.set(x, 0.12 + Math.sin(t * 1.7 + s.ph) * 0.12, z);
    s.grp.rotation.set(Math.sin(t * 1.7 + s.ph) * 0.08, Math.atan2(-Math.sin(a) * s.rx * s.sp, Math.cos(a) * s.rz * s.sp), Math.sin(t * 1.1 + s.ph) * 0.12);
    poseCharacter(s.ch, 'surf', t + s.ph);
    if (game.frame % 4 === 0 && game.nearCamera(x, z, 160)) game.fx.emit(x, 0.15, z, (Math.random() - 0.5) * 2, 2.5, (Math.random() - 0.5) * 2, '#f2fdff', 0.6, 0.6, 7, 1, 0.8);
  }
  for (const f of fans) poseCharacter(f.ch, 'cheer', t + f.ph);
  // chase marker
  const aim = p && p.mode === 'foot' ? p.aim : null;
  marker.visible = !!aim;
  if (aim) { marker.position.set(aim.x, aim.y + 3.6 + Math.sin(t * 9) * 0.3, aim.z); marker.rotation.y = t * 4; }

  game.fx.update(dt);
  updateCamera(dt, t);
  updateTitleSurfer();
  updateMood(dt, t);
  world.update(t, dt, camera.position);
  updateHUD();
  game.input.ejectPressed = false; game.input.smashPressed = false;
}

window.__shot = (q = 0.85) => { draw(); return canvas.toDataURL('image/jpeg', q); };
document.getElementById('loading')?.remove();
gotoTitle();
requestAnimationFrame(frame);

// test hooks (harmless in normal play)
window.__dbg = { start: (c = {}, intro = false) => { startCountdown({ characterId: CHARACTERS[0].id, vehicleId: VEHICLES[0].id, difficulty: 'spicy', ...c }); if (!intro) game.introT = 0; }, keys, camera, ordered, showResults, renderer, scene, pipe, sun, draw, mood, step: (n = 60, dt = 1 / 60) => { for (let i = 0; i < n; i++) tick(dt); } };
