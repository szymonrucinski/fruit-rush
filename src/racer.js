// A racer = a fruit kart + its driver. Handles kart physics, AI driving, and the
// on-foot "eject and smash" move.
import * as THREE from 'three';
import { createCharacter, poseCharacter } from './assets/characters.js';
import { createVehicle, createDebris } from './assets/vehicles.js';

const GRAV = 38;
export const POINTS_NEEDED = 120;
export const FOOT_MAX = 10;
const RUN_SPEED = 41;
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const _v = new THREE.Vector3();

export class Racer {
  constructor(game, { charId, vehId, isPlayer = false, slot = 0 }) {
    this.game = game;
    this.isPlayer = isPlayer;
    this.slot = slot;
    this.kart = createVehicle(vehId);
    this.char = createCharacter(charId);
    this.def = this.char.userData.def;
    this.vdef = this.kart.userData.def;
    this.name = this.def.name;
    this.color = this.def.shirtColor;
    this.vehId = vehId;
    game.scene.add(this.kart);
    this.seat = this.kart.userData.seat;
    this.seat.add(this.char);
    this.shadow = game.fx.makeShadow(1.25);
    this.footShadow = game.fx.makeShadow(0.5);
    this.footShadow.visible = false;

    const st = this.vdef.stats;
    this.maxSpeed = 27.5 + st.speed * 0.9;
    this.accel = 10 + st.accel * 1.5;
    this.turn = 1.75 + st.handling * 0.16;
    this.mass = 0.7 + st.weight * 0.15;

    // kart state
    this.x = 0; this.z = 0; this.y = 0; this.yaw = 0; this.vx = 0; this.vz = 0; this.vf = 0;
    this.pitch = 0; this.roll = 0; this.steerVis = 0; this.hop = 0; this.hopV = 0;
    this.onBridge = false; this.offroad = false;
    this.idx = 0; this.lap = -1; this.prog = 0; this.finished = false; this.finishTime = null; this.lapStart = 0; this.bestLap = null;
    this.drifting = false; this.driftDir = 0; this.driftT = 0; this.boostT = 0;
    this.points = 0; this.hp = 1; this.invuln = 0; this.sinkT = 0; this.stuckT = 0; this.wallT = 0;
    this.smashed = 0; this.attacker = null; this.shake = 0; this.ejectCooldown = 6 + Math.random() * 10;
    this.speedMul = 1; this.wheelSpin = 0;
    // on-foot state
    this.mode = 'drive'; // drive | eject | foot | smash | return | wrecked
    this.fx = 0; this.fy = 0; this.fz = 0; this.fyaw = 0; this.fvx = 0; this.fvy = 0; this.fvz = 0;
    this.footT = 0; this.target = null; this.smashSide = 1; this.wreckT = 0; this.punchT = 0;
    // AI personality
    this.ai = { lane: (Math.random() - 0.5) * 5, laneT: 0, skill: 0.92 + Math.random() * 0.1, lookJitter: Math.random() * 3 };
  }

  placeOnGrid(idx, lateral) {
    const tr = this.game.world.track, n = tr.n, i = ((idx % n) + n) % n;
    this.x = tr.px[i] + tr.tz[i] * lateral; this.z = tr.pz[i] - tr.tx[i] * lateral;
    this.yaw = Math.atan2(tr.tx[i], tr.tz[i]);
    this.idx = i; this.vx = this.vz = this.vf = 0;
    this.y = tr.y[i];
    this.onBridge = !!tr.bridge[i];
  }

  get active() { return this.mode !== 'wrecked'; }       // kart exists
  get driving() { return this.mode === 'drive'; }        // driver is in the seat
  get focus() { return this.driving || this.mode === 'wrecked' && !this.isPlayer ? _v.set(this.x, this.y, this.z) : _v.set(this.fx, this.fy, this.fz); }

  // ------------------------------------------------------------ AI driving
  aiInput(dt, away) {
    const g = this.game, tr = g.world.track, n = tr.n, ai = this.ai;
    const out = { throttle: 0, brake: 0, steer: 0, drift: false };
    if (g.state === 'countdown') return out;
    const vf = this.vf;
    const look = Math.round(7 + Math.abs(vf) * 0.5);
    const ti = (this.idx + look) % n;
    // lane wandering
    ai.laneT -= dt;
    if (ai.laneT <= 0) { ai.laneT = 2 + Math.random() * 4; ai.lane = (Math.random() - 0.5) * 6.5; }
    let vTarget = this.maxSpeed * 1.2;
    // slow for the tightest bend coming up
    const scan = Math.round(8 + vf * 1.25);
    let cmax = 0;
    for (let j = 0; j < scan; j += 3) cmax = Math.max(cmax, Math.abs(tr.curv[(this.idx + j) % n]));
    if (cmax > 0.004) vTarget = Math.min(vTarget, Math.sqrt(19 * ai.skill / cmax));
    // other racers ahead: queue on bridges, go round them on land
    let lane = ai.lane;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const narrow = tr.hw[ti] < 4 || tr.hw[this.idx] < 4;
    for (const o of g.racers) {
      if (o === this || !o.active || o.ghost) continue;
      const dx = o.x - this.x, dz = o.z - this.z, ahead = dx * fx + dz * fz;
      if (ahead < 0.5 || ahead > 11) continue;
      const side = dx * fz - dz * fx;
      if (Math.abs(side) > 2.4) continue;
      if (narrow) vTarget = Math.min(vTarget, Math.max(4, o.vf + (ahead - 4.5) * 2.2));
      else lane += side > 0 ? -3.2 : 3.2;
    }
    const maxLat = Math.max(0, tr.hw[ti] - 1.5);
    lane = clamp(lane, -maxLat, maxLat);
    const txp = tr.px[ti] + tr.tz[ti] * lane, tzp = tr.pz[ti] - tr.tx[ti] * lane;
    const diff = wrap(Math.atan2(txp - this.x, tzp - this.z) - this.yaw);
    out.steer = clamp(diff * 2.6, -1, 1);
    if (Math.abs(diff) > 1.2 && vf > 8) vTarget = Math.min(vTarget, 9);
    if (away) vTarget = Math.min(vTarget, this.maxSpeed * 0.72);
    if (vf < vTarget) out.throttle = 1; else if (vf > vTarget + 2.5) out.brake = 1;
    return out;
  }

  aiThink(dt) {
    const g = this.game;
    this.ejectCooldown -= dt;
    if (!g.aiEject || g.state !== 'race' || this.finished || this.mode !== 'drive' || this.points < POINTS_NEEDED || this.ejectCooldown > 0 || this.attacker) return;
    let best = null, bd = 1e9;
    for (const o of g.racers) {
      if (!o.canBeSmashed || o === this) continue;
      const gap = o.prog - this.prog;
      if (gap < -10 || gap > 90) continue;
      if (o.isPlayer && Math.random() > g.aiTargetsPlayer) continue;
      const d = Math.hypot(o.x - this.x, o.z - this.z);
      if (d < bd && d < 80) { bd = d; best = o; }
    }
    this.ejectCooldown = 2;
    if (best) { this.target = best; this.eject(); }
  }

  get ghost() { return this.mode !== 'drive' && this.mode !== 'wrecked'; }   // kart on autopilot, owner away
  get canBeSmashed() { return this.mode === 'drive' && this.invuln <= 0 && !this.attacker && !this.finished && this.sinkT <= 0; }

  // ------------------------------------------------------------ kart physics
  stepKart(dt, inp) {
    const g = this.game, world = g.world, tr = world.track, n = tr.n;
    if (this.sinkT > 0) {
      this.sinkT -= dt; this.y -= dt * 1.2; this.vx *= 0.9; this.vz *= 0.9;
      if (this.sinkT <= 0) this.respawn();
      return;
    }
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let vf = this.vx * fx + this.vz * fz, vr = this.vx * fz - this.vz * fx;

    // drift-hop
    if (inp.drift && !this.drifting && Math.abs(inp.steer) > 0.25 && vf > 11 && this.hop <= 0.01) {
      this.drifting = true; this.driftDir = Math.sign(inp.steer); this.driftT = 0; this.hopV = 5.5;
      if (this.isPlayer) g.audio.sfx('drift', { volume: 0.5 });
    }
    if (this.drifting) {
      this.driftT += dt;
      if (!inp.drift || vf < 7) {
        this.drifting = false;
        if (this.driftT > 0.8 && vf >= 7) {
          this.boostT = this.driftT > 1.7 ? 1.5 : 0.8;
          this.addPoints(this.driftT > 1.7 ? 10 : 5);
          if (this.isPlayer) g.audio.sfx('boost');
        }
      }
    }
    let steer = inp.steer;
    if (this.drifting) steer = this.driftDir * 0.5 + inp.steer * 0.62;

    let maxV = this.maxSpeed * this.speedMul;
    if (this.boostT > 0) { this.boostT -= dt; maxV *= 1.32; }
    if (this.offroad) maxV *= 0.58;
    if (this.attacker) maxV *= 0.5;
    const acc = this.accel * (this.boostT > 0 ? 2.2 : 1);
    if (inp.throttle > 0) {
      if (vf < maxV) vf += acc * inp.throttle * Math.max(0.12, 1 - vf / maxV) * dt * 1.6;
    }
    if (vf > maxV) vf -= (vf - maxV) * Math.min(1, 2.4 * dt);
    if (inp.brake > 0) { if (vf > 0.5) vf -= 30 * dt; else vf = Math.max(-8, vf - 10 * dt); }
    if (!inp.throttle && !inp.brake) vf *= Math.exp(-0.55 * dt);

    const sf = clamp(Math.abs(vf) / 7, 0, 1) * (vf < 0 ? -1 : 1);
    const turn = this.turn * (1 - 0.38 * clamp(Math.abs(vf) / 34, 0, 1)) * (this.drifting ? 1.5 : 1);
    this.yaw += steer * turn * sf * dt;
    vr *= Math.exp(-(this.drifting ? 2.6 : 9.5) * dt);
    const nfx = Math.sin(this.yaw), nfz = Math.cos(this.yaw);
    // keep sideways slide in the old frame so drifts carry
    this.vx = nfx * vf + fz * vr; this.vz = nfz * vf - fx * vr;
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.vf = vf;
    this.steerVis += (steer - this.steerVis) * Math.min(1, 10 * dt);

    // static obstacles (palms, huts, volcano)
    const cols = world.colliders;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i], dx = this.x - c.x, dz = this.z - c.z, rr = c.r + 0.9;
      if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
      const d = Math.hypot(dx, dz);
      if (d < rr && d > 0.001) {
        const nx = dx / d, nz = dz / d, vn = this.vx * nx + this.vz * nz;
        this.x = c.x + nx * rr; this.z = c.z + nz * rr;
        if (vn < 0) { this.vx -= vn * nx * 1.4; this.vz -= vn * nz * 1.4; this.vx *= 0.8; this.vz *= 0.8; if (vn < -6) this.bumpFx(); }
      }
    }

    // track bookkeeping
    const prev = this.idx;
    let idx = tr.nearestLocal(this.x, this.z, this.idx, 30);
    if ((tr.px[idx] - this.x) ** 2 + (tr.pz[idx] - this.z) ** 2 > 45 * 45) {
      const gi = tr.nearestAny(this.x, this.z);
      const fwd = (gi - this.idx + n) % n;
      if (fwd < 200 || fwd > n - 200) idx = gi;
    }
    this.idx = idx;
    const delta = idx - prev;
    if (delta < -n / 2) this.crossLine(1); else if (delta > n / 2) this.lap--;
    this.prog = this.lap * n + idx;
    const lat = tr.lateral(this.x, this.z, idx), hw = tr.hw[idx];

    if (tr.bridge[idx]) { if (!this.onBridge && Math.abs(lat) < hw + 0.5) this.onBridge = true; } else this.onBridge = false;
    let ground;
    if (this.onBridge) {
      const lim = hw - 0.55;
      if (Math.abs(lat) > lim) {
        const s = Math.sign(lat), over = lat - s * lim, sx = tr.tz[idx], sz = -tr.tx[idx];
        this.x -= sx * over; this.z -= sz * over;
        const vs = this.vx * sx + this.vz * sz;
        if (vs * s > 0) { this.vx -= sx * vs * 1.25; this.vz -= sz * vs * 1.25; this.vx *= 0.985; this.vz *= 0.985; }
        this.wallT -= dt;
        if (this.wallT <= 0 && Math.abs(vs) > 1.5) { this.wallT = 0.35; if (this.isPlayer) g.audio.sfx('wall', { volume: 0.5 }); g.fx.burst(this.x + sx * s * 0.8, this.y + 0.5, this.z + sz * s * 0.8, { color: '#ffe9a8', count: 4, speed: 3, up: 2, size: 0.25, life: 0.3 }); }
      }
      // deck height between this sample and its neighbour
      const along = (this.x - tr.px[idx]) * tr.tx[idx] + (this.z - tr.pz[idx]) * tr.tz[idx];
      const j = along >= 0 ? (idx + 1) % n : (idx + n - 1) % n;
      ground = tr.y[idx] + (tr.y[j] - tr.y[idx]) * clamp(Math.abs(along) / tr.step, 0, 1) + 0.1;
      this.offroad = false;
    } else {
      ground = world.heightAt(this.x, this.z);
      this.offroad = Math.abs(lat) > hw + 0.8;
      if (ground < -0.35) { this.splash(); return; }
    }
    this.groundY = ground;
    this.y += (ground - this.y) * Math.min(1, 20 * dt);
    // hop
    if (this.hop > 0 || this.hopV > 0) { this.hopV -= 30 * dt; this.hop += this.hopV * dt; if (this.hop <= 0) { this.hop = 0; this.hopV = 0; } }
    // body attitude from terrain slope
    if (!this.onBridge) {
      const hF = world.heightAt(this.x + nfx * 1.2, this.z + nfz * 1.2), hB = world.heightAt(this.x - nfx * 1.2, this.z - nfz * 1.2);
      const hL = world.heightAt(this.x + nfz * 0.8, this.z - nfx * 0.8), hR = world.heightAt(this.x - nfz * 0.8, this.z + nfx * 0.8);
      this.pitch += (-Math.atan2(hF - hB, 2.4) - this.pitch) * Math.min(1, 8 * dt);
      this.roll += (Math.atan2(hR - hL, 1.6) * -1 - this.roll) * Math.min(1, 8 * dt);
    } else {
      const j2 = (idx + 3) % n, j0 = (idx + n - 3) % n, dir = tr.tx[idx] * nfx + tr.tz[idx] * nfz > 0 ? 1 : -1;
      this.pitch += (-Math.atan2((tr.y[j2] - tr.y[j0]) * dir, 6 * tr.step) - this.pitch) * Math.min(1, 8 * dt);
      this.roll *= 0.8;
    }

    // stuck recovery for AI drivers
    if (!this.isPlayer || this.finished || this.ghost) {
      if (Math.abs(this.vf) < 1.5 && g.state !== 'countdown') { this.stuckT += dt; if (this.stuckT > 2.5) this.respawn(); } else this.stuckT = 0;
    }
    // trail particles
    if (g.frame % 3 === this.slot % 3) {
      const sp = Math.abs(this.vf);
      if (this.boostT > 0) g.fx.emit(this.x - nfx * 1.3, this.y + 0.45, this.z - nfz * 1.3, -nfx * 4, 1.5, -nfz * 4, Math.random() < 0.5 ? '#ffd23a' : '#ff6a1f', 0.7, 0.3, -4, 0.5);
      else if (this.drifting) g.fx.emit(this.x - nfx * 1.0, this.y + 0.15, this.z - nfz * 1.0, (Math.random() - 0.5) * 3, 2.5, (Math.random() - 0.5) * 3, this.driftT > 1.7 ? '#ff7a2a' : this.driftT > 0.8 ? '#6fd8ff' : '#ffffff', 0.4, 0.4, 6, 1);
      else if (sp > 9 && (this.offroad || g.frame % 6 === this.slot % 6) && !this.onBridge) g.fx.emit(this.x - nfx * 1.2, this.y + 0.2, this.z - nfz * 1.2, (Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2, '#fff6df', this.offroad ? 0.8 : 0.45, 0.6, -1, 2, 0.6);
    }
  }

  crossLine(dir) {
    const g = this.game;
    this.lap += dir;
    if (g.state !== 'race' || this.finished) return;
    if (this.lap > 0) {
      const lt = g.raceTime - this.lapStart;
      if (this.bestLap === null || lt < this.bestLap) this.bestLap = lt;
    }
    this.lapStart = g.raceTime;
    if (this.lap >= g.laps) { this.finished = true; this.finishTime = g.raceTime; g.onFinish(this); }
    else if (this.isPlayer && this.lap > 0) g.onLap(this);
  }

  addPoints(p) {
    const before = this.points;
    this.points = Math.min(POINTS_NEEDED, this.points + p);
    if (this.isPlayer && before < POINTS_NEEDED && this.points >= POINTS_NEEDED) this.game.onRageFull();
  }

  bumpFx() {
    if (this.isPlayer) this.game.audio.sfx('bump', { volume: 0.7 });
    this.game.fx.burst(this.x, this.y + 0.6, this.z, { color: '#fff4c2', count: 5, speed: 4, up: 3, size: 0.3, life: 0.35 });
  }

  splash() {
    const g = this.game;
    this.sinkT = 1.0;
    g.fx.burst(this.x, 0.2, this.z, { colors: ['#ffffff', '#c9f6ff', '#7fe3f5'], count: 26, speed: 6, up: 10, size: 0.7, life: 0.9, gravity: 18 });
    if (this.isPlayer || g.nearCamera(this.x, this.z, 60)) g.audio.sfx('splash', { volume: this.isPlayer ? 1 : 0.4 });
  }

  respawn() {
    const g = this.game, tr = g.world.track;
    let i = tr.nearestAny(this.x, this.z);
    // never hand out track positions the racer has not reached
    const fwd = (i - this.idx + tr.n) % tr.n;
    if (fwd > 60 && fwd < tr.n - 200) i = this.idx;
    this.placeOnGrid(i, 0);
    this.sinkT = 0; this.stuckT = 0; this.invuln = 1.6; this.pitch = this.roll = 0; this.drifting = false;
    if (this.isPlayer) g.audio.sfx('respawn');
    g.fx.burst(this.x, this.y + 1, this.z, { colors: ['#fff', '#ffe066', '#7fe3f5'], count: 14, speed: 4, up: 4, size: 0.45, life: 0.5, gravity: 2 });
  }

  // ------------------------------------------------------------ eject & smash
  eject() {
    if (this.mode !== 'drive') return false;
    const g = this.game;
    this.points = 0;
    this.mode = 'eject';
    this.seat.getWorldPosition(_v);
    this.fx = _v.x; this.fy = _v.y + 0.4; this.fz = _v.z; this.fyaw = this.yaw;
    this.fvx = this.vx * 0.9; this.fvz = this.vz * 0.9; this.fvy = 17;
    this.footT = FOOT_MAX;
    g.scene.add(this.char);
    this.char.rotation.set(0, this.fyaw, 0);
    g.fx.burst(this.fx, this.fy, this.fz, { colors: ['#fff', '#ffd23a', '#ff7a2a'], count: 22, speed: 5, up: 9, size: 0.6, life: 0.6 });
    if (this.isPlayer || g.nearCamera(this.x, this.z, 70)) g.audio.sfx('eject', { volume: this.isPlayer ? 1 : 0.5 });
    if (this.isPlayer) g.onPlayerEject();
    return true;
  }

  footGround(x, z) {
    const world = this.game.world, tr = world.track;
    const i = tr.nearestGlobal(x, z, 1);
    if (i >= 0 && tr.bridge[i] && Math.abs(tr.lateral(x, z, i)) < tr.hw[i] + 0.4) return tr.y[i] + 0.1;
    return Math.max(world.heightAt(x, z), 0.02); // sprinting across the water is allowed
  }

  stepFoot(dt, inp) {
    const g = this.game;
    if (this.mode === 'eject') {
      this.fvy -= GRAV * dt;
      this.fx += this.fvx * dt; this.fy += this.fvy * dt; this.fz += this.fvz * dt;
      const gy = this.footGround(this.fx, this.fz);
      if (this.fvy < 0 && this.fy <= gy) { this.fy = gy; this.mode = 'foot'; this.landFx(); }
      return;
    }
    if (this.mode === 'foot') {
      this.footT -= dt;
      // pick / keep a target
      let tgt = null, bd = 1e9;
      const fx = Math.sin(this.fyaw), fz = Math.cos(this.fyaw);
      for (const o of g.racers) {
        if (o === this || !o.canBeSmashed) continue;
        const dx = o.x - this.fx, dz = o.z - this.fz, d = Math.hypot(dx, dz);
        if (d < 3.1) { this.latch(o); return; }
        if (this.isPlayer) {
          const ang = Math.abs(wrap(Math.atan2(dx, dz) - this.fyaw));
          const score = d * (1 + ang * 1.5);
          if (d < 110 && ang < 1.3 && score < bd) { bd = score; tgt = o; }
        }
      }
      if (!this.isPlayer) tgt = this.target && this.target.canBeSmashed ? this.target : null;
      this.aim = tgt;
      let steer = inp ? inp.steer : 0, speed = RUN_SPEED * (inp && inp.brake ? 0.3 : 1);
      if (tgt) {
        // lead the target a little
        const d = Math.hypot(tgt.x - this.fx, tgt.z - this.fz), lead = Math.min(1, d / RUN_SPEED);
        const want = Math.atan2(tgt.x + tgt.vx * lead - this.fx, tgt.z + tgt.vz * lead - this.fz);
        const diff = wrap(want - this.fyaw);
        if (this.isPlayer) this.fyaw += clamp(diff, -1, 1) * 2.2 * dt * (Math.abs(steer) > 0.1 ? 0.35 : 1);
        else this.fyaw += clamp(diff * 6, -5, 5) * dt;
      } else if (!this.isPlayer) { this.mode = 'return'; return; }
      this.fyaw += steer * 3.0 * dt;
      this.fx += Math.sin(this.fyaw) * speed * dt; this.fz += Math.cos(this.fyaw) * speed * dt;
      const gy = this.footGround(this.fx, this.fz);
      this.fy += (gy - this.fy) * Math.min(1, 25 * dt);
      if (g.frame % 2 === 0) {
        const wet = gy < 0.05;
        g.fx.emit(this.fx - fx * 0.5, this.fy + 0.15, this.fz - fz * 0.5, (Math.random() - 0.5) * 3, wet ? 5 : 2, (Math.random() - 0.5) * 3, wet ? '#e9fcff' : '#fff6df', wet ? 0.6 : 0.45, 0.5, wet ? 14 : 0, 1.5, 0.8);
      }
      if (this.footT <= 0 || (inp && inp.ejectPressed)) this.startReturn();
      return;
    }
    if (this.mode === 'smash') {
      const t = this.target;
      if (!t || t.mode !== 'drive' || t.attacker !== this) { if (t && t.attacker === this) t.attacker = null; this.target = null; this.mode = this.isPlayer ? 'foot' : 'return'; return; }
      this.footT -= dt * 0.5;
      const tfx = Math.sin(t.yaw), tfz = Math.cos(t.yaw);
      let ox, oz;
      if (t.onBridge) { ox = -tfx * 1.75; oz = -tfz * 1.75; } else { ox = tfz * 1.4 * this.smashSide; oz = -tfx * 1.4 * this.smashSide; }
      this.fx = t.x + ox; this.fz = t.z + oz; this.fy = t.y + (t.onBridge ? 0.05 : 0);
      this.fyaw = Math.atan2(-ox, -oz);
      let hit = 0;
      if (this.isPlayer) { if (inp && inp.smashPressed) hit = 0.125; }
      else { this.punchT -= dt; if (this.punchT <= 0) { this.punchT = 0.17; hit = 0.058; } }
      if (hit > 0) {
        t.hp -= hit; t.jolt = 1;
        g.fx.burst(t.x, t.y + 0.9, t.z, { colors: t.vdef.colors, count: this.isPlayer ? 9 : 4, speed: 5, up: 5, size: 0.4, life: 0.5, gravity: 16 });
        if (this.isPlayer || t.isPlayer || g.nearCamera(t.x, t.z, 50)) g.audio.sfx(t.hp < 0.45 && Math.random() < 0.4 ? 'crack' : 'punch', { volume: this.isPlayer || t.isPlayer ? 0.9 : 0.35 });
        if (this.isPlayer) { g.shake = 0.25; this.addComboHit(); }
        if (t.isPlayer) g.shake = 0.15;
        if (t.hp <= 0) {
          t.wreck(this);
          this.smashed++;
          this.target = null;
          if (this.isPlayer) { this.mode = 'foot'; this.footT = Math.min(FOOT_MAX, this.footT + 2.5); } else this.startReturn();
          return;
        }
      }
      if (this.footT <= 0 || (inp && inp.ejectPressed)) this.startReturn();
      return;
    }
    if (this.mode === 'return') {
      this.seat.getWorldPosition(_v);
      const dx = _v.x - this.fx, dy = _v.y - this.fy, dz = _v.z - this.fz, d = Math.hypot(dx, dy, dz);
      const hd = Math.hypot(dx, dz);
      const sp = 70 + d * 0.5, stepLen = sp * dt;
      if (d < Math.max(1.6, stepLen)) { this.reseat(); return; }
      const lift = Math.min(6, hd * 0.25);
      this.fx += dx / d * stepLen; this.fz += dz / d * stepLen;
      this.fy += ((_v.y + lift) - this.fy) * Math.min(1, 6 * dt);
      this.fyaw = Math.atan2(dx, dz);
      if (g.frame % 2 === 0) g.fx.emit(this.fx, this.fy + 0.5, this.fz, 0, 0, 0, this.color, 0.5, 0.35, 0, 0.5, 0.7);
    }
  }

  addComboHit() {}

  latch(o) {
    this.mode = 'smash'; this.target = o; o.attacker = this; o.shake = 0; this.punchT = 0.25;
    const tfx = Math.sin(o.yaw), tfz = Math.cos(o.yaw);
    this.smashSide = ((this.fx - o.x) * tfz - (this.fz - o.z) * tfx) >= 0 ? 1 : -1;
    if (o.isPlayer) this.game.onPlayerAttacked(this);
    if (this.isPlayer) this.game.onPlayerLatch(o);
  }

  startReturn() {
    if (this.target && this.target.attacker === this) this.target.attacker = null;
    this.target = null; this.aim = null;
    this.mode = 'return';
  }

  /** Thrown off the kart you were smashing. */
  throwOff() {
    const g = this.game;
    g.fx.burst(this.fx, this.fy + 1, this.fz, { colors: ['#fff', '#ffe066'], count: 12, speed: 6, up: 6, size: 0.5, life: 0.5 });
    this.startReturn();
  }

  reseat() {
    const g = this.game;
    this.mode = 'drive';
    this.seat.add(this.char);
    this.char.position.set(0, 0, 0); this.char.rotation.set(0, 0, 0);
    this.footShadow.visible = false;
    this.boostT = 1.3; this.invuln = 1.2; this.ejectCooldown = 4;
    this.landFx();
    if (this.isPlayer) { g.audio.sfx('boost'); g.onPlayerReseat(); }
  }

  landFx() {
    const g = this.game;
    g.fx.burst(this.fx, this.fy + 0.2, this.fz, { color: this.fy < 0.1 ? '#e9fcff' : '#fff6df', count: 12, speed: 5, up: 3, size: 0.55, life: 0.45 });
    if (this.isPlayer) g.audio.sfx('land');
  }

  /** This racer's kart is smashed to bits; the driver goes flying. */
  wreck(by) {
    const g = this.game;
    this.attacker = null;
    this.mode = 'wrecked';
    this.wreckT = this.isPlayer ? 3.6 : 4.6;
    this.hp = 1; this.drifting = false; this.boostT = 0;
    this.kart.visible = false; this.shadow.visible = false;
    this.fx = this.x; this.fy = this.y + 0.8; this.fz = this.z; this.fyaw = this.yaw;
    this.fvx = this.vx * 0.7 + (Math.random() - 0.5) * 6; this.fvz = this.vz * 0.7 + (Math.random() - 0.5) * 6; this.fvy = 13;
    g.scene.add(this.char);
    g.fx.debris(createDebris(this.vehId), this.x, this.y, this.z, this.vx, this.vz);
    g.fx.burst(this.x, this.y + 0.8, this.z, { colors: this.vdef.colors, count: 46, speed: 11, up: 11, size: 0.75, life: 1.0, gravity: 20 });
    g.fx.burst(this.x, this.y + 0.8, this.z, { colors: ['#ffffff', '#ffe066', '#ff8a2a'], count: 22, speed: 6, up: 6, size: 1.4, life: 0.4, gravity: 0, grow: 1.5 });
    this.vx = this.vz = this.vf = 0;
    g.onWreck(this, by);
  }

  stepWrecked(dt) {
    const g = this.game;
    this.wreckT -= dt;
    const gy = this.footGround(this.fx, this.fz);
    if (this.fy > gy || this.fvy > 0) {
      this.fvy -= GRAV * dt;
      this.fx += this.fvx * dt; this.fy += this.fvy * dt; this.fz += this.fvz * dt;
      if (this.fy <= gy && this.fvy < 0) { this.fy = gy; this.fvy = 0; this.landFx(); }
      this.airborne = true;
    } else { this.fy = gy; this.airborne = false; }
    if (this.wreckT <= 0) {
      // fresh kart, back in the race
      this.mode = 'drive';
      this.kart.visible = true; this.shadow.visible = true;
      this.seat.add(this.char);
      this.char.position.set(0, 0, 0); this.char.rotation.set(0, 0, 0);
      this.footShadow.visible = false;
      this.respawn();
      this.invuln = 3; this.boostT = 1.2;
    }
  }

  // ------------------------------------------------------------ frame
  step(dt, t) {
    const g = this.game;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.mode === 'wrecked') this.stepWrecked(dt);
    else {
      const human = this.isPlayer && this.mode === 'drive' && !this.finished && (g.state === 'race' || g.state === 'countdown');
      let inp;
      if (human) inp = g.state === 'race' ? g.input : { throttle: 0, brake: 0, steer: 0, drift: false };
      else inp = this.aiInput(dt, this.ghost);
      this.stepKart(dt, inp);
      if (this.mode !== 'drive' && this.mode !== 'wrecked') this.stepFoot(dt, this.isPlayer ? g.input : null);
      else if (!this.isPlayer) this.aiThink(dt);
      // shaking off an attacker
      if (this.attacker && this.isPlayer && g.input.smashPressed) {
        this.shake++; this.hopV = 3; g.audio.sfx('bump', { volume: 0.5, pitch: 1.3 });
        if (this.shake >= 7) { const a = this.attacker; this.attacker = null; a.throwOff(); g.onPlayerShookOff(a); this.hp = Math.min(1, this.hp + 0.3); }
      }
      if (!this.attacker && this.hp < 1) this.hp = Math.min(1, this.hp + dt * 0.15);
    }
    this.updateVisual(dt, t);
  }

  updateVisual(dt, t) {
    const k = this.kart, ud = k.userData;
    if (this.mode !== 'wrecked') {
      k.position.set(this.x, this.y + this.hop, this.z);
      k.rotation.set(this.pitch, this.yaw, this.roll, 'YXZ');
      k.visible = this.invuln > 0 ? Math.floor(t * 16) % 2 === 0 : true;
      this.wheelSpin += this.vf * dt / 0.3;
      if (ud.wheels) for (const w of ud.wheels) w.rotation.x = this.wheelSpin;
      if (ud.steerPivots) for (const p of ud.steerPivots) p.rotation.y = this.steerVis * 0.45;
      if (ud.body) {
        this.jolt = (this.jolt || 0) * Math.exp(-12 * dt);
        ud.body.rotation.z = -this.steerVis * 0.07 * clamp(this.vf / 20, 0, 1) + Math.sin(t * 70) * 0.06 * this.jolt;
        ud.body.position.y = Math.sin(t * 31 + this.slot) * 0.012 * clamp(Math.abs(this.vf) / 10, 0.2, 1) - this.jolt * 0.06;
      }
      this.shadow.position.set(this.x, (this.groundY ?? this.y) + 0.09, this.z);
      this.shadow.visible = this.sinkT <= 0;
    }
    const c = this.char;
    if (this.mode === 'drive') poseCharacter(c, 'drive', t, { steer: -this.steerVis });
    else {
      c.position.set(this.fx, this.fy, this.fz);
      c.rotation.set(0, this.fyaw, 0);
      let pose = 'run';
      if (this.mode === 'eject') pose = 'eject';
      else if (this.mode === 'smash') pose = 'smash';
      else if (this.mode === 'return') pose = 'fly';
      else if (this.mode === 'wrecked') pose = this.airborne ? 'tumble' : 'dizzy';
      poseCharacter(c, pose, t, { speed: 1.6 });
      const gy = this.footGround(this.fx, this.fz);
      this.footShadow.visible = true;
      this.footShadow.position.set(this.fx, gy + 0.08, this.fz);
    }
  }

  dispose() {
    const s = this.game.scene;
    this.kart.removeFromParent(); this.char.removeFromParent(); s.remove(this.shadow); s.remove(this.footShadow);
  }
}
