// Fruit Rush render pipeline: modern HDR scene render (MSAA, soft shadows) with a retro CRT screen filter on top.
import * as THREE from 'three';

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `
precision highp float;
uniform sampler2D tScene; uniform vec2 uSrc; uniform vec2 uOut; uniform float uRetro; uniform float uLines; uniform float uTime; uniform float uExposure; uniform vec3 uTint; uniform float uDream; uniform float uSpeed;
varying vec2 vUv;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float bayer(vec2 p) {
  ivec2 i = ivec2(mod(p, 4.0));
  int idx = i.x + i.y * 4;
  float m[16];
  m[0]=0.0; m[1]=8.0; m[2]=2.0; m[3]=10.0; m[4]=12.0; m[5]=4.0; m[6]=14.0; m[7]=6.0;
  m[8]=3.0; m[9]=11.0; m[10]=1.0; m[11]=9.0; m[12]=15.0; m[13]=7.0; m[14]=13.0; m[15]=5.0;
  float v = 0.0;
  for (int k = 0; k < 16; k++) if (k == idx) v = m[k];
  return (v + 0.5) / 16.0 - 0.5;
}
// chunky virtual pixels with smooth edges (no shimmer)
vec2 snapUv(vec2 uv, vec2 grid) {
  vec2 p = uv * grid, f = fract(p);
  vec2 w = max(fwidth(p), vec2(1e-4));
  return (floor(p) + clamp((f - 0.5) / w + 0.5, 0.0, 1.0)) / grid;
}
vec3 tap(vec2 uv) { return texture2D(tScene, uv).rgb; }
void main() {
  vec2 uv = vUv;
  vec2 c = uv - 0.5;
  float r2 = dot(c, c);
  vec2 grid = vec2(uLines * uOut.x / uOut.y, uLines);
  vec3 col;
  float edge = 1.0;
  if (uRetro > 0.5) {
    // gentle tube curvature
    uv = 0.5 + c * (1.0 + 0.045 * r2) * 0.985;
    c = uv - 0.5;
    vec2 e = smoothstep(vec2(0.0), vec2(0.004, 0.006), uv) * smoothstep(vec2(0.0), vec2(0.004, 0.006), 1.0 - uv);
    edge = e.x * e.y;
    vec2 su = snapUv(uv, grid);
    vec2 ca = c * r2 * 0.012 + vec2(0.6 / grid.x, 0.0) * 0.5;       // colour fringing, stronger in the corners
    col = vec3(tap(su + ca).r, tap(su).g, tap(su - ca).b);
  } else {
    col = tap(uv);
  }
  // speed lines: the edges of the picture smear when you go fast
  if (uSpeed > 0.01) {
    vec3 acc = col; float k = uSpeed * 0.05 * smoothstep(0.02, 0.30, r2);
    for (int i = 1; i <= 4; i++) acc += tap(uv - c * k * float(i));
    col = acc / 5.0;
  }
  // glow: bright things bleed a little
  vec3 glow = vec3(0.0), haze = vec3(0.0);
  vec2 px = (uRetro > 0.5 ? 2.2 : 1.6) / vec2(grid.x, grid.y);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7853982 + 0.4;
    vec3 s = tap(uv + vec2(cos(a), sin(a)) * px * (mod(float(i), 2.0) + 1.0));
    glow += max(s - 1.0, 0.0);
    haze += min(tap(uv + vec2(cos(a), sin(a)) * px * (mod(float(i), 2.0) * 1.6 + 1.6)), vec3(4.0));
  }
  // dreamy evening haze: light bleeds softly over dark shapes, like an old console's glow pass
  haze /= 8.0;
  col = mix(col, max(col, haze), 0.45 * uDream);
  col += glow / 8.0 * (uRetro > 0.5 ? 0.55 : 0.35);
  col *= uExposure * uTint;
  col = aces(col);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = clamp(mix(vec3(l), col, 1.22), 0.0, 1.0);                 // keep it juicy
  col = toSRGB(col);
  if (uRetro > 0.5) {
    vec2 vp = uv * grid;
    col = floor(col * 31.0 + 0.5 + bayer(floor(vp)) * 0.9) / 31.0; // 15-bit colour with ordered dither
    float sl = 0.5 + 0.5 * cos(6.2831853 * vp.y);
    col *= mix(1.0, 0.80, sl * (1.0 - 0.5 * l)) * 1.09;            // scanlines, softer on bright areas
    float mask = mod(floor(gl_FragCoord.x), 3.0);
    col *= 1.0 + 0.035 * vec3(mask == 0.0 ? 1.0 : -0.5, mask == 1.0 ? 1.0 : -0.5, mask == 2.0 ? 1.0 : -0.5);
    col += (hash(floor(vp) + uTime) - 0.5) * 0.022;               // a pinch of tape noise
    col *= 1.0 - 1.1 * r2 * r2 - 0.14 * r2;                  // vignette
    col *= edge;
  } else {
    col *= 1.0 - 0.22 * r2;
    col += (hash(gl_FragCoord.xy + uTime) - 0.5) / 255.0;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export function createPipeline(renderer) {
  let rt = null;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { tScene: { value: null }, uSrc: { value: new THREE.Vector2(1, 1) }, uOut: { value: new THREE.Vector2(1, 1) }, uRetro: { value: 1 }, uLines: { value: 448 }, uTime: { value: 0 }, uExposure: { value: 1.0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uDream: { value: 0 }, uSpeed: { value: 0 } },
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const qscene = new THREE.Scene(); qscene.add(quad);
  const qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const gl = renderer.getContext();
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0);
  const pipe = {
    retro: true, lines: 448, sceneHeight: 448, material: mat,
    // outW/outH: canvas pixels. Scene is rendered at 2x the virtual line count in retro mode (clean edges under the filter).
    setSize(outW, outH) {
      const sh = Math.round(pipe.retro ? Math.min(outH, pipe.lines * 2) : outH), sw = Math.round(sh * outW / outH);
      pipe.sceneHeight = sh;
      if (!rt) rt = new THREE.WebGLRenderTarget(sw, sh, { type: THREE.HalfFloatType, samples, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      else rt.setSize(sw, sh);
      mat.uniforms.tScene.value = rt.texture;
      mat.uniforms.uSrc.value.set(sw, sh); mat.uniforms.uOut.value.set(outW, outH);
      mat.uniforms.uRetro.value = pipe.retro ? 1 : 0; mat.uniforms.uLines.value = pipe.lines;
    },
    render(scene, camera, time = 0) {
      mat.uniforms.uTime.value = time % 100;
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(qscene, qcam);
    },
  };
  return pipe;
}

// soft image-based light from the game's own sky dome
export function makeEnvironment(renderer, sky) {
  const s = new THREE.Scene();
  const parent = sky.parent, pos = sky.position.clone();
  sky.position.set(0, 0, 0); s.add(sky);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.02, 1, 5000).texture;
  pm.dispose();
  sky.position.copy(pos);
  if (parent) parent.add(sky); else s.remove(sky);
  return tex;
}
