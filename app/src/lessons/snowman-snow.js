// Snow friends: the snow she works in. The tracks her snowballs press into it, the puffs they kick up, the pale
// "put it here" bubble, and the sledge.
//   makeTracks(level)        a clear sheet over the ground that shows only the grooves: .press(x0,z0,x1,z1,w) .soften(sec) .filling()
//   makePuffs(level)         a fixed pool of snow crumbs: .burst(pos, n, size, speed) .update(dt)
//   makeBubble()             the pale shape of the ball that belongs here: .show(on) .update(dt, t)
//   SNOW[level]              the colour of new snow in this level's light
import * as T from '../three.js';
import { propModel } from '../engine/prop-models.js';
import { toonUnique } from '../engine/toon.js';

export const SNOW = [0xe6edff, 0xe8ecff, 0xd3ddfb];
export const GLOW = [0, 0x181848, 0];                   // sunset light is so yellow that snow needs a little sky blue of its own
const LIP = [0xffffff, 0xfff6f2, 0xc6d2f8], DEEP = [0x8fa4de, 0xa983cf, 0x4d62b0];

// ---------------------------------------------------------------- tracks
// A canvas holds "how deep inside a track am I" (0 at its outer lip .. 1 on its middle line), joined with 'lighten' so
// crossing tracks merge cleanly. The shader turns that into a groove with a raised lip, lit from the sun's side.
export const FIELD = { x0: -8, x1: 8, z0: -4, z1: 6 };
const CW = 512, CH = 320;
export function makeTracks(level = 0) {
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const g = c.getContext('2d', { willReadFrequently: false });
  g.fillStyle = '#000'; g.fillRect(0, 0, CW, CH);
  const stamp = document.createElement('canvas'); stamp.width = stamp.height = 96;
  const q = stamp.getContext('2d'), r = q.createRadialGradient(48, 48, 0, 48, 48, 48);
  r.addColorStop(0, '#fff'); r.addColorStop(1, '#000');
  q.fillStyle = '#000'; q.fillRect(0, 0, 96, 96); q.fillStyle = r; q.fillRect(0, 0, 96, 96);
  const tex = new T.CanvasTexture(c);
  tex.minFilter = tex.magFilter = T.LinearFilter; tex.generateMipmaps = false;
  const w = FIELD.x1 - FIELD.x0, d = FIELD.z1 - FIELD.z0;
  const m = new T.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    uniforms: { map: { value: tex }, uPx: { value: new T.Vector2(1 / CW, 1 / CH) }, uLip: { value: new T.Color(LIP[level]) }, uDeep: { value: new T.Color(DEEP[level]) } },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform vec2 uPx; uniform vec3 uLip, uDeep; varying vec2 vUv; varying vec3 vW;
float hsh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float nse(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hsh(i), hsh(i + vec2(1, 0)), f.x), mix(hsh(i + vec2(0, 1)), hsh(i + vec2(1, 1)), f.x), f.y); }
float dist(vec2 u) { return texture2D(map, u).r; }
// the shape of pressed snow across a track: flat, up over a soft crumbly lip, down to a level floor
float rise(float s, float n) { s += (n - 0.5) * 0.16 * smoothstep(0.02, 0.2, s); return 0.30 * smoothstep(0.03, 0.26, s) * (1.0 - smoothstep(0.26, 0.46, s)) - smoothstep(0.24, 0.58, s); }
void main() {
  float s = dist(vUv);
  if (s < 0.012) discard;
  float n = nse(vW.xz * 7.0) * 0.6 + nse(vW.xz * 17.0) * 0.4;
  vec2 e = uPx * 1.6;
  float hx = rise(dist(vUv + vec2(e.x, 0.0)), n) - rise(dist(vUv - vec2(e.x, 0.0)), n);
  float hz = rise(dist(vUv - vec2(0.0, e.y)), n) - rise(dist(vUv + vec2(0.0, e.y)), n);
  float lit = -(hx * 0.62 + hz * 0.78) * 1.15;                 // facing the sun (it stands front right)
  float deep = smoothstep(0.24, 0.6, s);
  float crumbs = smoothstep(0.62, 0.86, nse(vW.xz * 11.0 + 4.0)) * deep;
  float dark = deep * 0.30 + max(0.0, -lit) * 0.75 - crumbs * 0.12;
  float light = max(0.0, lit) * 0.95 + smoothstep(0.05, 0.2, s) * (1.0 - smoothstep(0.24, 0.42, s)) * 0.55;
  float a = clamp(max(dark, 0.0) + light, 0.0, 0.92);
  vec3 col = mix(uDeep, uLip, light / max(0.001, light + max(dark, 0.0)));
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}` });
  const pg = new T.PlaneGeometry(w, d); pg.rotateX(-Math.PI / 2);
  const mesh = new T.Mesh(pg, m);
  mesh.position.set((FIELD.x0 + FIELD.x1) / 2, 0.022, (FIELD.z0 + FIELD.z1) / 2);
  mesh.renderOrder = -2; mesh.userData.noPoke = true;
  const kx = CW / w, kz = CH / d;
  let filling = 0;
  mesh.userData.tex = tex;
  return {
    mesh,
    // press a track of half-width w from one point to the next (no gaps, however fast)
    press(x0, z0, x1, z1, half) {
      const R = half * 1.72, L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / Math.max(0.035, half * 0.12)));
      g.globalCompositeOperation = 'lighten';
      for (let i = L > 0 ? 1 : 0; i <= n; i++) {
        const k = i / n, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k;
        g.drawImage(stamp, (x - R - FIELD.x0) * kx, (z - R - FIELD.z0) * kz, 2 * R * kx, 2 * R * kz);
      }
      tex.needsUpdate = true;
    },
    // new snow slowly fills the old tracks (called when a round is over)
    soften(sec = 1.2) { filling = sec; },
    filling() { return filling > 0; },
    update(dt) {
      if (filling <= 0) return;
      filling -= dt;
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = 'rgba(0,0,0,0.035)'; g.fillRect(0, 0, CW, CH);
      tex.needsUpdate = true;
    },
    wipe() { g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, CW, CH); tex.needsUpdate = true; },
  };
}

// ---------------------------------------------------------------- puffs of snow
const N = 72;
export function makePuffs(level = 0) {
  const g = new T.IcosahedronGeometry(1, 1);
  const m = new T.InstancedMesh(g, toonUnique(SNOW[level], { emissive: GLOW[level] }), N);
  m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false; m.userData.noPoke = true;
  const P = Array.from({ length: N }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, r: 0, t: 9, life: 1 }));
  const M = new T.Matrix4();
  let next = 0, awake = true;
  return {
    mesh: m,
    // crumbs thrown up and out from a ring of radius `ring` round (x, y, z)
    burst(x, y, z, n, { size = 0.07, speed = 1.6, ring = 0.2, up = 1.6 } = {}) {
      for (let i = 0; i < n; i++) {
        const p = P[next = (next + 1) % N], a = Math.random() * 6.283, v = speed * (0.5 + Math.random() * 0.7);
        p.x = x + Math.cos(a) * ring; p.y = y; p.z = z + Math.sin(a) * ring * 0.8;
        p.vx = Math.cos(a) * v; p.vz = Math.sin(a) * v * 0.8; p.vy = up * (0.5 + Math.random() * 0.8);
        p.r = size * (0.55 + Math.random() * 0.8); p.t = 0; p.life = 0.5 + Math.random() * 0.45;
      }
      awake = true;
    },
    update(dt) {
      if (!awake) return;
      awake = false;
      for (let i = 0; i < N; i++) {
        const p = P[i];
        let s = 0;
        if (p.t < p.life) {
          awake = true;
          p.t += dt; p.vy -= 7.5 * dt;
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          p.vx *= 1 - 1.8 * dt; p.vz *= 1 - 1.8 * dt;
          if (p.y < p.r * 0.5) { p.y = p.r * 0.5; p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; }
          const k = p.t / p.life;
          s = p.r * Math.min(1, k * 8) * (1 - k * k);
        }
        M.makeScale(s, s, s); M.setPosition(p.x, p.y, p.z);
        m.setMatrixAt(i, M);
      }
      m.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------- the pale bubble: "it goes here"
let bubbleGeo = null;
export function makeBubble(level = 0) {
  bubbleGeo = bubbleGeo || new T.SphereGeometry(1, 40, 28);
  bubbleGeo.userData.shared = true;
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { uK: { value: 0 }, uC: { value: new T.Color(level === 2 ? 0xbdf3ff : 0x2f86ea) } },
    vertexShader: 'varying vec3 vN, vV; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float uK; uniform vec3 uC; varying vec3 vN, vV;
void main() {
  float r = 1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
  gl_FragColor = vec4(mix(uC, vec3(1.0), 0.1 + 0.6 * (1.0 - r)), (0.2 + 0.8 * smoothstep(0.4, 0.86, r)) * uK);
  #include <colorspace_fragment>
}` });
  const b = new T.Mesh(bubbleGeo, m);
  b.visible = false; b.renderOrder = 2; b.userData.noPoke = true;
  let want = 0, k = 0, R = 1;
  return {
    mesh: b,
    show(on, pos = null, r = R) { want = on ? 1 : 0; if (pos) { b.position.copy(pos); } R = r; },
    // near: 0..1, how close the ball in her hand is (the bubble answers by brightening)
    update(dt, t, near = 0) {
      k += (want - k) * Math.min(1, dt * 9);
      b.visible = k > 0.02;
      if (!b.visible) return;
      const br = Math.sin(t * 3.1);
      m.uniforms.uK.value = k * (0.74 + 0.12 * br + 0.14 * near);
      b.scale.setScalar(R * (1.0 + 0.018 * br + 0.03 * near) * (0.9 + 0.1 * k));
    },
  };
}

// ---------------------------------------------------------------- the sledge (3.4 long, the deck's top at 0.40)
export const DECK = 0.402;
export function makeSled(size = 1) { return propModel('prop_snowman_sled', { size }); }
