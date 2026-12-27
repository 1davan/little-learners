// Goodnight animals: the place. A snowy hollow at night with a village of animal homes around it: two homes on the floor
// of the hollow (left and right), three on a ledge above, a hill with pines behind, stars and a moon over it.
//   makeWorld(root, level)   -> { update(dt, t), hang() }: hang() puts the moon in the open sky once the camera is set
//   frame(points, opts)      -> { pos, look }: the closest camera that shows every point clear of the caption and buttons
import * as T from '../three.js';
import { scene, camera } from '../engine/stage.js';
import { toon } from '../engine/toon.js';
import { propModel } from '../engine/prop-models.js';
import { scInstances, addStars, makeMoon } from '../engine/scenery.js';
import { night, nightMat } from './night-light.js';

const st = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const LEDGE = 2.1;
// where the homes stand: front left, front right, then the ledge: left, middle, right
export const PLACES = [[-4.15, 0, 0.2, 0.2], [4.15, 0, 0.2, -0.2], [-3.95, LEDGE, -3.25, 0.12], [0, LEDGE, -3.45, 0], [3.95, LEDGE, -3.25, -0.12]];
// the snowdrifts they hide behind (x, z of the drift) and where they come out to
export const SPOTS = [{ x: -1.5, z: 0.95 }, { x: 1.6, z: 0.85 }, { x: 0, z: 1.1 }];
export const DRIFT = 0.72;
export const CARRY_Z = 3.4;   // in her hand, an animal is in front of everything, even of a friend standing on the snow
// how far out in front an animal stands: close to the drifts in the middle, clear of the ice hole, den and pond at the sides
export const standZ = (x) => 2.3 + 0.7 * st(2.1, 2.9, Math.abs(x));

const edge = (x) => -1.46 + 0.16 * Math.sin(x * 1.35 + 0.6) + 0.10 * Math.sin(x * 2.9 + 1) + 3.4 * st(6.3, 9.6, Math.abs(x));
function height(x, z) {
  const e = edge(x), up = st(e + 0.42, e - 0.36, z);
  let y = LEDGE * up + 0.13 * Math.exp(-(((z - e + 0.55) / 0.35) ** 2)) * st(1.0, 1.9, Math.abs(x)) * (1 - st(5.6, 6.6, Math.abs(x))) * 0.8;   // a soft lip of blown snow
  // the hill behind the ledge
  const k = st(-4.6, -10.5, z);
  y += k * (3.0 + 0.55 * Math.sin(x * 0.42 + 1.1) + 0.25 * Math.sin(x * 1.05)) - 5 * st(-11.5, -16, z);
  y += 1.6 * st(6.6, 11, Math.abs(x)) * up;
  // the floor is not a table: long low waves
  y += (1 - up) * (0.045 * Math.sin(x * 1.3 + z * 0.8) + 0.03 * Math.sin(x * 2.6 - z * 1.7)) * st(0.2, 1.2, Math.abs(z - 3.6) + Math.abs(x) * 0.2);
  // the snowdrifts: round-shouldered, steep behind and long in front, their ends blown forward
  let d = 0;
  for (const s of SPOTS) {
    const dx = (x - s.x) / 0.98, dz = z - s.z - 0.16 * dx * dx;
    if (Math.abs(dx) > 2.4 || dz < -1.2 || dz > 2) continue;
    d = Math.max(d, DRIFT * Math.exp(-(Math.abs(dx) ** 3)) * Math.exp(-((dz / (dz < 0 ? 0.3 : 0.62)) ** 2)));
  }
  y += d * (1 + 0.05 * Math.sin(x * 5.1 + 1)) * (1 - up);
  return y;
}

const C = { snow: new T.Color(0xdfe7ff), high: new T.Color(0xf6f8ff), low: new T.Color(0xaab8ee), path: new T.Color(0xb9c5f2), band: new T.Color(0x86a4ee) };
function terrain() {
  const xs = [], zs = [];
  for (let x = -15; x <= 15.001;) { xs.push(x); x += Math.abs(x) < 7 ? 0.16 : 0.5; }
  for (let z = 7.5; z >= -16.001;) { zs.push(z); z -= z > 4.6 ? 0.4 : z > -2.4 ? 0.115 : z > -5 ? 0.2 : 0.55; }
  const nx = xs.length, nz = zs.length, P = new Float32Array(nx * nz * 3), N = new Float32Array(P.length), K = new Float32Array(P.length), ix = [];
  const n = new T.Vector3(), c = new T.Color(), h = 0.06;
  for (let j = 0, i = 0; j < nz; j++) for (let a = 0; a < nx; a++, i++) {
    const x = xs[a], z = zs[j], y = height(x, z);
    P.set([x, y, z], i * 3);
    n.set(height(x - h, z) - height(x + h, z), 2 * h, height(x, z - h) - height(x, z + h)).normalize();
    N.set([n.x, n.y, n.z], i * 3);
    // painted snow: bluer where it hollows and on the faces, brighter on the crests; trodden paths to every door
    const lap = height(x + 0.35, z) + height(x - 0.35, z) + height(x, z + 0.35) + height(x, z - 0.35) - 4 * y;
    c.copy(C.snow).lerp(C.high, st(0.0, -0.35, lap)).lerp(C.low, 0.75 * st(0.0, 0.5, lap) + 0.35 * st(0.75, 0.3, n.y));
    // the cut face of the bank shows its winters: wavy bands of older, bluer snow
    const face = st(0.85, 0.55, n.y) * st(0.15, 0.5, y) * (1 - st(2.0, 2.3, y)), wav = y + 0.09 * Math.sin(x * 1.7) + 0.05 * Math.sin(x * 4.3 + 1);
    c.lerp(C.band, face * (0.75 * Math.exp(-(((wav - 0.62) / 0.13) ** 2)) + 0.6 * Math.exp(-(((wav - 1.32) / 0.09) ** 2))));
    let path = 0;
    for (const [hx, hy, hz] of PLACES) {
      if (Math.abs(y - hy) > 0.5) continue;
      const ax = hx, az = hz + 1.2, bx = hy ? hx * 0.94 : hx * 0.25, bz = hy ? hz + 1.9 : 2.0;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
      const d = Math.hypot(x - ax - (bx - ax) * t + 0.12 * Math.sin(z * 3), z - az - (bz - az) * t + 0.1 * Math.sin(x * 2.4));
      path = Math.max(path, st(0.62, 0.3, d));
    }
    c.lerp(C.path, path * 0.8 * st(0.8, 0.95, n.y));
    K.set([c.r, c.g, c.b], i * 3);
  }
  for (let j = 0; j < nz - 1; j++) for (let a = 0; a < nx - 1; a++) { const i = j * nx + a; ix.push(i, i + 1, i + nx, i + 1, i + nx + 1, i + nx); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('color', new T.BufferAttribute(K, 3));
  g.setIndex(ix);
  const m = new T.Mesh(g, nightMat(toon(0xffffff, { vertexColors: true }), { snow: true }));
  m.receiveShadow = true;
  return m;
}

// The three nights: a violet dusk, deep blue, and the northern lights
const NIGHT = [
  { sky: ['#1d2460', '#4a4a9c', '#a184c0', '#d8a6bc'], fog: 0x4a4790, hemi: [0x8490ff, 0x4448a8, 0.33], sun: [0xb9c4ff, 0.42], rim: [0xffb0d8, 0.45] },
  { sky: ['#0e1a4e', '#22378a', '#4560b8', '#7590d6'], fog: 0x283a80, hemi: [0x809cff, 0x3a48a4, 0.32], sun: [0xaec8ff, 0.42], rim: [0x9dbcff, 0.5] },
  { sky: ['#0b1645', '#17317a', '#2b5a9c', '#57a0b4'], fog: 0x213b7a, hemi: [0x7ca8ff, 0x34509c, 0.31], sun: [0xa8d4ff, 0.40], rim: [0x8df0d8, 0.6] },
];
function sky(level) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256), k = NIGHT[level].sky;
  // the hills cover the lower half, so the whole glow of the horizon sits in the top of the picture
  g.addColorStop(0, k[0]); g.addColorStop(0.14, k[1]); g.addColorStop(0.27, k[2]); g.addColorStop(0.4, k[3]); g.addColorStop(1, k[3]);
  x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
function setNight(level) {
  const n = NIGHT[level], dirs = scene.children.filter((o) => o.isDirectionalLight), hemi = scene.children.find((o) => o.isHemisphereLight);
  hemi.color.setHex(n.hemi[0]); hemi.groundColor.setHex(n.hemi[1]); hemi.intensity = n.hemi[2];
  const [moon, rim] = dirs; // stage.js adds the key light first; it sets every one again for the next screen
  moon.color.setHex(n.sun[0]); moon.intensity = n.sun[1]; rim.color.setHex(n.rim[0]); rim.intensity = n.rim[1];
  scene.fog = new T.Fog(n.fog, 15, 42);
  const old = sky(level); scene.background = old;
  return () => { if (scene.background === old) scene.background = null; old.dispose(); };
}
// northern lights: two slow curtains
function aurora() {
  const m = new T.ShaderMaterial({ uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    vertexShader: 'varying vec2 u; uniform float t; void main() { u = uv; vec3 p = position; p.z += sin(p.x * 0.09 + t * 0.12) * 5.0; p.y += sin(p.x * 0.13 - t * 0.09) * 1.8; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: `varying vec2 u; uniform float t;
void main() { float x = u.x * 26.0;
  float ray = 0.55 + 0.25 * sin(x * 2.1 + t * 0.35) + 0.2 * sin(x * 5.3 - t * 0.5) * sin(x * 0.7 + t * 0.2);
  float a = smoothstep(0.0, 0.10, u.y) * pow(1.0 - u.y, 1.7) * ray * smoothstep(0.0, 0.2, u.x) * smoothstep(1.0, 0.8, u.x);
  gl_FragColor = vec4(mix(vec3(0.25, 1.0, 0.68), vec3(0.52, 0.42, 1.0), smoothstep(0.1, 0.8, u.y)) * a * 0.62, 1.0); }` });
  const g = new T.Group();
  for (const [x, y, z, r, w, h] of [[-8, 11, -46, 0.12, 78, 17], [12, 14, -52, -0.16, 70, 15]]) {
    const p = new T.Mesh(new T.PlaneGeometry(w, h, 60, 1), m); p.position.set(x, y, z); p.rotation.y = r; g.add(p);
  }
  g.userData.m = m; return g;
}

export function makeWorld(root, level) {
  const g = new T.Group(); root.add(g);
  const off = setNight(level);
  g.add(terrain());
  g.userData.anim = [];
  addStars(g, 110, { x: 60, y: [5, 34], z: [-62, -52] });
  // pines along the hill, none behind a doorway
  const pines = [[-9.6, -1.2, 1.25], [-7.6, -4.4, 1.0], [-10.8, -4.6, 1.5], [-6.1, -7.0, 0.95], [-8.4, -8.2, 1.35], [-2.1, -8.2, 0.9], [2.4, -8.6, 1.1], [6.4, -6.9, 1.0], [8.7, -8.1, 1.4], [7.8, -4.3, 1.05], [10.6, -4.4, 1.5], [9.9, -1.0, 1.2]]
    .map(([x, z, s], i) => ({ x, z, s, y: height(x, z) - 0.3 * s, ry: i * 1.9 }));
  for (const [layer, tint] of [['prop_scene_pine', 0x9fc0d8], ['snow', 0xf2f5ff]]) { const p = scInstances('prop_scene_pine', layer, pines, { tint, ink: layer === 'snow' ? 0 : 0.03 }); if (p) g.add(night(p)); }
  const steps = propModel('prop_night_steps');
  if (steps) { steps.position.set(0, 0, edge(0) + 0.95); night(steps); g.add(steps); }
  const moon = makeMoon(0, 0, -50, 0.62); g.add(moon);
  let aur = null; if (level === 2) { aur = aurora(); g.add(aur); }
  // a few slow flakes; they brighten as they cross the beam (the shaft is drawn over them)
  const n = 46, pos = new Float32Array(n * 3), sp = [];
  for (let i = 0; i < n; i++) { pos.set([(Math.random() - 0.5) * 15, Math.random() * 8, -4 + Math.random() * 9], i * 3); sp.push([0.22 + Math.random() * 0.2, Math.random() * 6.3]); }
  const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.BufferAttribute(pos, 3));
  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  const dx = dot.getContext('2d'), rg = dx.createRadialGradient(16, 16, 0, 16, 16, 16); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.45, 'rgba(255,255,255,.8)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  dx.fillStyle = rg; dx.fillRect(0, 0, 32, 32);
  const flakes = new T.Points(fg, new T.PointsMaterial({ map: new T.CanvasTexture(dot), size: 0.085, color: 0xc4d0ff, transparent: true, opacity: 0.75, depthWrite: false }));
  flakes.frustumCulled = false; g.add(flakes);
  return {
    group: g, off,
    // the moon hangs in the open sky beside the caption, whole, whatever the shape of the screen
    hang() {
      camera.updateMatrixWorld(true);
      const x = camera.aspect > 1.5 ? 0.715 : 0.79;
      moon.position.set(x * 2 - 1, 1 - 0.075 * 2, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(62).add(camera.position);
    },
    update(dt, t) {
      for (const f of g.userData.anim) f(dt, t);
      if (aur) aur.userData.m.uniforms.t.value = t;
      for (let i = 0; i < n; i++) {
        pos[i * 3 + 1] -= sp[i][0] * dt; pos[i * 3] += Math.sin(t * 0.7 + sp[i][1]) * 0.12 * dt;
        if (pos[i * 3 + 1] < 0) pos[i * 3 + 1] = 8;
      }
      fg.attributes.position.needsUpdate = true;
    },
  };
}
export { height as ground };

// The closest view, from a fixed gentle angle, in which every point is on the picture with room for the caption above.
// Room to spare goes to the sky, not to bare snow in front.
const PITCH = 0.235;
export function frame(points, { top = 0.70, bottom = 0.93, side = 0.95, min = 7 } = {}) {
  const ty = Math.tan(T.MathUtils.degToRad(camera.fov / 2)), tx = ty * camera.aspect, cs = Math.cos(PITCH), sn = Math.sin(PITCH);
  const q = points.map((p) => [p.x, p.y * cs - p.z * sn, p.y * sn + p.z * cs]); // right, up, toward the camera
  const at = (D) => {
    let x0 = -1e9, x1 = 1e9, y0 = -1e9, y1 = 1e9;
    for (const [u, v, w] of q) { const d = D - w; x0 = Math.max(x0, u - tx * side * d); x1 = Math.min(x1, u + tx * side * d); y0 = Math.max(y0, v - ty * top * d); y1 = Math.min(y1, v + ty * bottom * d); }
    return x0 <= x1 && y0 <= y1 ? [(x0 + x1) / 2, y0 + (y1 - y0) * 0.72] : null;
  };
  let a = 4, b = 60;
  for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (at(m)) b = m; else a = m; }
  const D = Math.max(b, min), [u, v] = at(D + 0.001);
  // back to the world: right = x, up = (0, cs, -sn), toward = (0, sn, cs)
  return { pos: new T.Vector3(u, v * cs + D * sn, -v * sn + D * cs), look: new T.Vector3(u, v * cs, -v * sn) };
}
