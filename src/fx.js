// Particles (one Points draw call), flying debris, blob shadows.
import * as THREE from 'three';

const MAX = 700;
const GRAV = 30;

export function createFX(scene, world) {
  const pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 4), size = new Float32Array(MAX);
  const vel = new Float32Array(MAX * 3), life = new Float32Array(MAX), maxLife = new Float32Array(MAX), grav = new Float32Array(MAX), size0 = new Float32Array(MAX), grow = new Float32Array(MAX);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uScale: { value: 400 }, uTint: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: `
      attribute vec4 aColor; attribute float aSize; uniform float uScale; varying vec4 vC;
      void main() { vC = aColor; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      varying vec4 vC; uniform vec3 uTint;
      void main() { vec2 d = gl_PointCoord - 0.5; float r = dot(d, d); if (r > 0.25 || vC.a < 0.01) discard; gl_FragColor = vec4(vC.rgb * uTint, vC.a * smoothstep(0.25, 0.12, r));
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 5;
  scene.add(points);
  let cursor = 0;
  const tmpC = new THREE.Color();

  function emit(x, y, z, vx, vy, vz, color, s, l, g = 0, gr = 0, alpha = 1) {
    const i = cursor; cursor = (cursor + 1) % MAX;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    tmpC.set(color);
    col[i * 4] = tmpC.r; col[i * 4 + 1] = tmpC.g; col[i * 4 + 2] = tmpC.b; col[i * 4 + 3] = alpha;
    size0[i] = s; size[i] = s; life[i] = l; maxLife[i] = l; grav[i] = g; grow[i] = gr;
  }

  /** Burst of particles. o: { color | colors[], count, speed, up, size, life, gravity, grow, spread, alpha } */
  function burst(x, y, z, o = {}) {
    const n = o.count ?? 10, sp = o.speed ?? 4, up = o.up ?? 3, colors = o.colors || [o.color ?? '#ffffff'], spread = o.spread ?? 0.3;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283, r = sp * (0.3 + Math.random() * 0.7);
      emit(x + (Math.random() - 0.5) * spread, y + (Math.random() - 0.5) * spread, z + (Math.random() - 0.5) * spread,
        Math.cos(a) * r + (o.vx ?? 0), up * (0.4 + Math.random() * 0.8), Math.sin(a) * r + (o.vz ?? 0),
        colors[(Math.random() * colors.length) | 0], (o.size ?? 0.5) * (0.6 + Math.random() * 0.8), (o.life ?? 0.7) * (0.6 + Math.random() * 0.8), o.gravity ?? 12, o.grow ?? 0, o.alpha ?? 1);
    }
  }

  // debris chunks
  const chunks = [];
  function debris(meshes, x, y, z, vx, vz, power = 9) {
    for (const m of meshes) {
      m.position.set(x + (Math.random() - 0.5) * 1.2, y + 0.5 + Math.random() * 0.6, z + (Math.random() - 0.5) * 1.2);
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      scene.add(m);
      const a = Math.random() * 6.283, r = power * (0.3 + Math.random() * 0.8);
      chunks.push({ m, vx: vx * 0.6 + Math.cos(a) * r, vy: 7 + Math.random() * 9, vz: vz * 0.6 + Math.sin(a) * r, rx: (Math.random() - 0.5) * 14, rz: (Math.random() - 0.5) * 14, t: 4 + Math.random() * 1.5, wet: false });
    }
  }

  function makeShadow(radius = 1.2) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.renderOrder = 3;
    scene.add(m);
    return m;
  }

  function update(dt) {
    for (let i = 0; i < MAX; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) { col[i * 4 + 3] = 0; size[i] = 0; continue; }
      vel[i * 3 + 1] -= grav[i] * dt;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      const k = life[i] / maxLife[i];
      size[i] = size0[i] * (1 + grow[i] * (1 - k)) * Math.min(1, k * 3);
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.aColor.needsUpdate = true; geo.attributes.aSize.needsUpdate = true;
    for (let i = chunks.length - 1; i >= 0; i--) {
      const c = chunks[i];
      c.t -= dt;
      c.vy -= GRAV * dt;
      c.m.position.x += c.vx * dt; c.m.position.y += c.vy * dt; c.m.position.z += c.vz * dt;
      c.m.rotation.x += c.rx * dt; c.m.rotation.z += c.rz * dt;
      const gy = world.groundAt(c.m.position.x, c.m.position.z);
      if (gy < -0.2 && c.m.position.y < 0 && !c.wet) {
        c.wet = true; c.vx *= 0.3; c.vz *= 0.3;
        burst(c.m.position.x, 0.1, c.m.position.z, { color: '#e8fbff', count: 5, speed: 2.5, up: 5, size: 0.5 });
      }
      const floor = Math.max(gy, -0.6) + 0.2;
      if (c.m.position.y < floor) {
        c.m.position.y = floor;
        if (c.vy < -3) { c.vy *= -0.4; c.vx *= 0.6; c.vz *= 0.6; c.rx *= 0.5; c.rz *= 0.5; } else { c.vy = 0; c.vx *= 0.9; c.vz *= 0.9; c.rx *= 0.85; c.rz *= 0.85; }
      }
      if (c.t < 0.5) c.m.scale.setScalar(Math.max(0.01, c.t * 2));
      if (c.t <= 0) { scene.remove(c.m); chunks.splice(i, 1); }
    }
  }
  function setPixelScale(h) { mat.uniforms.uScale.value = h * 0.55; }
  return { burst, emit, debris, makeShadow, update, setPixelScale, tint: mat.uniforms.uTint.value };
}
