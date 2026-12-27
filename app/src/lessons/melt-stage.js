// Ice rescue: the place (snow, a puddle that grows, a fire to dry by) and the small wet and cold things that move in
// it (drips that run down the ice, drops, steam, snowflakes). Each kind is one draw call from a fixed pool.
import * as T from '../three.js';
import { camera, renderer } from '../engine/stage.js';
import { toon, inkOutline } from '../engine/toon.js';
import { paintPatch } from '../engine/scenery-paint.js';
import { makeBonfire, glow } from '../engine/scenery.js';

// the snow in each light: sunny, pink sunset, night
export const LOOKS = [
  { base: 0xe6eef9, light: 0xfafcff, shade: 0xc9d8f0, edge: 0xdfe9f7, shadow: 0xa9b9e2, bank: 0xf4f7fd, cold: 0xffffff, tint: 0xffffff, contact: 0x5f86c4, fire: 0.0 },
  { base: 0xf6e2ec, light: 0xfff3ee, shade: 0xdcc3e2, edge: 0xf0d8e8, shadow: 0xb79fd6, bank: 0xe4dafb, cold: 0xf3f4ff, tint: 0xfff0f2, contact: 0x8268b8, fire: 0.02 },
  { base: 0x9fb2e4, light: 0xc3d2f6, shade: 0x7f92d0, edge: 0x93a6dc, shadow: 0x6a78bc, bank: 0xcfdaf8, cold: 0xeaf0ff, tint: 0xdce8ff, contact: 0x3c4a96, fire: 0.4 },
];

// A long, soft bank of snow along the back, in one piece: whatever scenery is behind it, the play is in snow.
function bank(L, back, n) {
  const X = 120, A = 12, pos = [], idx = [], hills = Array.from({ length: n + 2 }, (_, i) => ({ x: ((i + 0.5) / (n + 2)) * 2 * 17 - 17 + Math.sin(i * 4.1) * 0.8, w: 2.1 + 0.7 * Math.sin(i * 2.7), h: 0.85 + 0.45 * Math.sin(i * 1.9 + 0.6) }));
  for (let i = 0; i <= X; i++) {
    const x = (i / X) * 34 - 17, k = x / 17; let h = 0.42;
    for (const q of hills) h += q.h * Math.exp(-(((x - q.x) / q.w) ** 2)) * 0.8;
    const z = back - 1.4 * (1 - k * k) + Math.sin(x * 0.9) * 0.3, d = 1.3 + h * 0.5;
    for (let a = 0; a <= A; a++) { const t = (a / A) * Math.PI; pos.push(x + Math.cos(t) * 0.12, h * Math.sin(t) ** 1.25 - 0.02, z + Math.cos(t) * d); }
  }
  for (let i = 0; i < X; i++) for (let a = 0; a < A; a++) { const q = i * (A + 1) + a, r = q + A + 1; idx.push(q, r, q + 1, q + 1, r, r + 1); }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const g = new T.Group(), m = new T.Mesh(geo, toon(L.bank)); m.receiveShadow = true; m.userData.noPoke = true; g.add(m);
  const ink = inkOutline(0.03); ink.color.set(new T.Color(L.shadow).multiplyScalar(0.72)); // snow against snow: a soft violet line, not a black one
  const o = new T.Mesh(geo, ink); o.userData.outline = true; g.add(o);
  return g;
}

export function makeSnow(level, { back = -8.2, n = 7 } = {}) {
  const L = LOOKS[level], g = new T.Group();
  const p = paintPatch('pit', 34, 25, { base: L.base, light: L.light, shade: L.shade, edge: L.edge, shadow: L.shadow });
  p.position.set(0, 0.006, -3.2); p.renderOrder = -6; g.add(p);
  g.add(bank(L, back, n));
  return g;
}

// ---------------------------------------------------------------- the fire
const discTex = (() => { let t = null; return () => { if (t) return t; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); t = new T.CanvasTexture(c); t.userData.shared = true; return t; }; })();
export function pool(col, w, d, a, blend = T.NormalBlending) { // a soft patch of light or shade on the snow
  const geo = new T.PlaneGeometry(w, d); geo.rotateX(-Math.PI / 2);
  const m = new T.Mesh(geo, new T.MeshBasicMaterial({ map: discTex(), color: col, transparent: true, opacity: a, depthWrite: false, fog: false, blending: blend }));
  m.position.y = 0.012; m.renderOrder = -4; m.userData.noPoke = true;
  return m;
}
export function softLight(col, s) { // a soft round light that faces the camera, plainly visible on white snow
  const m = new T.Sprite(new T.SpriteMaterial({ map: discTex(), color: col, transparent: true, opacity: 0, depthWrite: false, fog: false })); m.scale.setScalar(s); m.renderOrder = 1; m.userData.noPoke = true; return m;
}
// The closest camera that shows all of these [x, y, z] points clear of the edges and the caption, level with her work.
export const tanV = () => Math.max(Math.tan((20 * Math.PI) / 180), 8.4 / (16 * (innerWidth / innerHeight)));
export function fitView(pts, { y = 2.5, side = 0.94, top = 0.74, bottom = 0.92, min = 5 } = {}) {
  const tv = tanV(), th = (tv * innerWidth) / innerHeight;
  for (let d = min; d < 20; d += 0.1) {
    let best = null;
    for (let ly = 0.7; ly < 2.4; ly += 0.1) {
      const l = Math.hypot(d, y - ly), c = d / l, s = (y - ly) / l; let lo = -1e9, hi = 1e9, up = -9, dn = 9;
      for (const p of pts) { const z = d - p[2], w = z * c + (y - p[1]) * s; if (w < 1) { up = 9; break; } const v = ((p[1] - y) * c + z * s) / (w * tv), q = side * th * w; if (v > up) up = v; if (v < dn) dn = v; lo = Math.max(lo, p[0] - q); hi = Math.min(hi, p[0] + q); }
      if (lo > hi || up > top || dn < -bottom) continue;
      const off = Math.abs(top - up - (dn + bottom)); if (!best || off < best.off) best = { off, x: (lo + hi) / 2, ly };
    }
    if (best) return { pos: new T.Vector3(best.x, y, d), look: new T.Vector3(best.x, best.ly, 0) };
  }
  return { pos: new T.Vector3(0, y, 9), look: new T.Vector3(0, 1.3, 0) };
}
// the four corners of something w wide and h tall standing at (x, z)
export const corners = (x, z, w, h, y = 0) => [[x - w / 2, y, z], [x + w / 2, y, z], [x - w / 2, y + h, z], [x + w / 2, y + h, z]];

export function makeFire(level) {
  const g = new T.Group(), f = makeBonfire();
  f.traverse((o) => { if (o.isSprite) { o.material.opacity = 0.3; o.visible = level === 2; } });
  g.add(f, pool(0xffb25e, 6.4, 4.4, LOOKS[level].fire + 0.12));
  g.userData.anim = f.userData.anim;
  return g;
}

// ---------------------------------------------------------------- the puddle
const RIP = 6;
export class Puddle {
  constructor(level) {
    const u = (this.u = { uR: { value: 0 }, uT: { value: 0 }, uRip: { value: Array.from({ length: RIP }, () => new T.Vector3(0, 0, 9)) }, uA: { value: new T.Color(0xc4effb) }, uB: { value: new T.Color(0x66bfe6) }, uC: { value: new T.Color(0x3f93c6) }, uTint: { value: new T.Color(LOOKS[level].tint) } });
    const g = new T.PlaneGeometry(9, 6); g.rotateX(-Math.PI / 2);
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vP; uniform float uR, uT; uniform vec3 uRip[${RIP}], uA, uB, uC, uTint;
void main() {
  vec2 p = vP * vec2(1.0, 1.55); float a = atan(p.y, p.x), r = length(p);
  // a lazy, lobed edge, like water finding its way over snow
  float edge = uR * (1.0 + 0.10 * sin(a * 3.0 + 0.6) + 0.055 * sin(a * 5.0 + 2.1) + 0.03 * sin(a * 9.0));
  float d = (edge - r);
  if (d < 0.0) discard;
  vec3 c = mix(uA, uB, smoothstep(0.05, 0.75, d));
  c = mix(uC, c, smoothstep(0.02, 0.075, d));                 // a dark wet line where it meets the snow
  c = mix(c, vec3(1.0), (smoothstep(0.075, 0.095, d) - smoothstep(0.125, 0.15, d)) * 0.75);
  // still water: two long soft glints that drift
  float gl = sin(p.x * 1.7 + sin(p.y * 1.3 + uT * 0.4) * 0.8 + uT * 0.25) * sin(p.y * 3.1 + 0.8);
  c = mix(c, vec3(1.0), smoothstep(0.72, 0.8, gl) * 0.5 * smoothstep(0.2, 0.4, d));
  for (int i = 0; i < ${RIP}; i++) { float t = uRip[i].z; if (t < 1.0) { float q = distance(vP * vec2(1.0, 1.35), uRip[i].xy * vec2(1.0, 1.35)), R = 0.08 + t * 0.75; c = mix(c, vec3(1.0), (1.0 - smoothstep(0.018, 0.04, abs(q - R))) * (1.0 - t) * 0.95); } }
  gl_FragColor = vec4(c * uTint, 0.93);
#include <colorspace_fragment>
}` }));
    this.mesh.renderOrder = -3; this.mesh.position.y = 0.02; this.mesh.userData.noPoke = true;
    this.r = 0; this.want = 0; this.k = 0;
  }
  get radius() { return this.r; }
  // is this ground point in the water?
  has(x, z, pad = 0) { const p = this.mesh.position; return Math.hypot(x - p.x, (z - p.z) * 1.55) < this.r * 0.93 + pad; }
  ring(x, z) { const p = this.mesh.position; this.u.uRip.value[this.k = (this.k + 1) % RIP].set(x - p.x, z - p.z, 0); }
  update(dt, t) {
    this.r += (this.want - this.r) * Math.min(1, dt * 2.2);
    this.u.uR.value = this.r; this.u.uT.value = t; this.mesh.visible = this.r > 0.05;
    for (const v of this.u.uRip.value) if (v.z < 1) v.z = Math.min(1, v.z + dt / 0.9);
  }
}

// ---------------------------------------------------------------- water that moves
const dropGeo = (() => {
  const pts = [];
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; pts.push(new T.Vector2(Math.max(0, Math.sin(a) * (a < Math.PI / 2 ? 1 : 1 - 0.5 * ((a / Math.PI - 0.5) * 2) ** 1.5)), -Math.cos(a) * (a < Math.PI / 2 ? 1 : 1.7))); }
  const g = new T.LatheGeometry(pts, 10); g.userData.shared = true; return g;
})();
const _m = new T.Matrix4(), _q = new T.Quaternion(), _s = new T.Vector3(), _p = new T.Vector3(), _u = new T.Vector3(), UP = new T.Vector3(0, 1, 0), ZERO = new T.Matrix4().makeScale(0, 0, 0);

export class Water {
  constructor(root, puddles, onPlink = () => {}) {
    this.puddles = puddles; this.onPlink = onPlink;
    const mat = toon(0x9bd8ff, { emissive: 0x2f8fe0, emissiveIntensity: 0.3 });
    this.max = 96;
    const im = (this.im = new T.InstancedMesh(dropGeo, mat, this.max));
    im.frustumCulled = false; im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.renderOrder = 4; im.userData.sh = 1;
    this.p = Array.from({ length: this.max }, () => ({ on: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.05, t: 0, u: 0, v: 0, sp: 0, ice: null, floor: 0 }));
    for (let i = 0; i < this.max; i++) im.setMatrixAt(i, ZERO);
    this.k = 0; root.add(im);
  }
  next() { this.k = (this.k + 1) % this.max; return this.p[this.k]; }
  // a drip that runs down the face of the ice from (u, v) on its front, then falls
  run(ice, u, v, r = 0.05) { const q = this.next(); q.on = 1; q.ice = ice; q.u = u; q.v = v; q.t = 0; q.r = r; q.sp = 0.1 + Math.random() * 0.12; ice.frontPoint(u, v, _p); q.x = _p.x; q.y = _p.y; q.z = _p.z + 0.02; }
  // drops thrown from a point
  spray(at, n = 8, { up = 2.6, out = 1.6, r = 0.05, front = 0.5, floor = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const q = this.next(), a = (i / n) * Math.PI * 2 + Math.random() * 0.6, k = 0.55 + Math.random() * 0.6;
      q.on = 2; q.t = 0; q.x = at.x; q.y = at.y; q.z = at.z; q.vx = Math.cos(a) * out * k; q.vz = Math.sin(a) * out * k * 0.7 + front; q.vy = up * (0.7 + Math.random() * 0.5); q.r = r * (0.6 + Math.random() * 0.7); q.floor = floor;
    }
  }
  fall(x, y, z, r = 0.05, floor = 0) { const q = this.next(); q.on = 2; q.t = 0; q.x = x; q.y = y; q.z = z; q.vx = q.vz = 0; q.vy = -0.4; q.r = r; q.floor = floor; }
  update(dt) {
    let live = 0;
    for (let i = 0; i < this.max; i++) {
      const q = this.p[i];
      if (!q.on) continue;
      live++; q.t += dt;
      let st = 1, w = 1;
      if (q.on === 1) {
        // gathers, then runs: quicker as it goes
        q.sp += dt * (0.25 + Math.random() * 0.5); q.v -= Math.min(0.75, q.sp) * dt;
        const m = q.ice.dead ? 1 : q.ice.frontPoint(q.u, Math.max(0, q.v), _p);
        if (q.v <= 0.02 || q.ice.dead || m > 0.98) { q.on = 2; q.vx = 0; q.vz = 0.12; q.vy = -0.5; q.floor = 0; }
        else { const k = Math.min(1, dt * 14); q.x += (_p.x - q.x) * k; q.y += (_p.y - q.y) * k; q.z += (_p.z + 0.03 - q.z) * k; }
        st = 1 + Math.min(0.8, q.sp); w = Math.min(1, q.t * 6);
      } else {
        q.vy -= 9.5 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        st = 1.15;
        if (q.y <= q.floor + 0.02) {
          q.on = 0; this.im.setMatrixAt(i, ZERO);
          for (const p of this.puddles) if (q.floor === 0 && p.has(q.x, q.z)) { p.ring(q.x, q.z); this.onPlink(q.r); break; }
          continue;
        }
        _u.set(q.vx, q.vy, q.vz);
      }
      if (q.on === 2 && _u.lengthSq() > 0.4) _q.setFromUnitVectors(UP, _u.normalize().negate()); else _q.identity();
      _m.compose(_p.set(q.x, q.y, q.z), _q, _s.set(q.r * w, q.r * w * st, q.r * w));
      this.im.setMatrixAt(i, _m);
    }
    if (live || this.was) this.im.instanceMatrix.needsUpdate = true;
    this.im.visible = live > 0;
    this.was = live;
  }
}

// ---------------------------------------------------------------- steam and snowflakes: soft points
function pointTex(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  if (kind === 'steam') { const r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,0.95)'); r.addColorStop(0.55, 'rgba(255,255,255,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }
  else {
    g.translate(32, 32); g.lineCap = 'round';
    for (const [w, s] of [[11, '#7fb6e8'], [6, '#ffffff']]) { g.lineWidth = w; g.strokeStyle = s; for (let i = 0; i < 3; i++) { g.save(); g.rotate((i * Math.PI) / 3); g.beginPath(); g.moveTo(0, -24); g.lineTo(0, 24); for (const k of [-1, 1]) { g.moveTo(-8, k * 22); g.lineTo(0, k * 13); g.lineTo(8, k * 22); } g.stroke(); g.restore(); } }
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
export class Puffs {
  constructor(root, kind, n = 40) {
    this.kind = kind; this.n = n; this.k = 0;
    const g = new T.BufferGeometry();
    this.pos = new Float32Array(n * 3).fill(-99); this.dat = new Float32Array(n * 2); // size, alpha
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('dat', new T.BufferAttribute(this.dat, 2).setUsage(T.DynamicDrawUsage));
    this.u = { map: { value: pointTex(kind) }, uH: { value: 800 } };
    this.pts = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: 'attribute vec2 dat; varying float vA; uniform float uH; void main() { vA = dat.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = dat.x * uH * projectionMatrix[1][1] * 0.5 / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; varying float vA; void main() { vec4 c = texture2D(map, gl_PointCoord); if (c.a * vA < 0.01) discard; gl_FragColor = vec4(c.rgb, c.a * vA);\n#include <colorspace_fragment>\n}' }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 5; root.add(this.pts);
    this.p = Array.from({ length: n }, () => ({ t: 1, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, s: 0.2, a: 1, ph: 0, floor: -9 }));
  }
  add(x, y, z, { vy = 0.6, vx = 0, s = 0.3, life = 1.2, a = 0.6, floor = -9 } = {}) { const q = this.p[(this.k = (this.k + 1) % this.n)]; q.t = 0; q.life = life; q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.s = s; q.a = a; q.ph = Math.random() * 6; q.floor = floor; }
  update(dt) {
    this.u.uH.value = renderer.domElement.height;
    let live = 0;
    for (let i = 0; i < this.n; i++) {
      const q = this.p[i]; if (q.t >= 1) { this.dat[i * 2 + 1] = 0; continue; }
      live++; q.t = Math.min(1, q.t + dt / q.life);
      q.y += q.vy * dt; q.x += (q.vx + Math.sin(q.ph + q.t * 5) * 0.12) * dt;
      if (q.y < q.floor) { q.y = q.floor; q.t = Math.min(1, q.t + dt * 2); }
      const e = this.kind === 'steam' ? Math.sin(Math.min(1, q.t * 1.05) * Math.PI) : Math.min(1, q.t * 8, (1 - q.t) * 5);
      this.pos[i * 3] = q.x; this.pos[i * 3 + 1] = q.y; this.pos[i * 3 + 2] = q.z;
      this.dat[i * 2] = q.s * (this.kind === 'steam' ? 0.6 + q.t * 0.9 : 1); this.dat[i * 2 + 1] = e * q.a;
    }
    if (live || this.was) { const a = this.pts.geometry.attributes; a.position.needsUpdate = a.dat.needsUpdate = true; }
    this.was = live;
  }
}

// where a screen point meets the ground (y = 0), or null
const _ray = new T.Raycaster(), _n = new T.Vector2(), _g = new T.Plane(new T.Vector3(0, 1, 0), 0);
export function groundAt(x, y, out) { _n.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2); _ray.setFromCamera(_n, camera); return _ray.ray.intersectPlane(_g, out); }
