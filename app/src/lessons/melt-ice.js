// Ice rescue: the ice. A block is one closed skin (a cube of points pushed out to a chipped, chamfered block) whose
// every point can sink from the block's face down to just outside whatever is frozen inside. Where her finger warms
// it the skin sinks, turns wet and clear, and at last opens. Drawn in four cheap layers, no transmission:
//   ink   a dark blue outline (back faces, pushed out)
//   core  the back of the ice seen through the front: luminous pale blue (back faces, opaque)
//   (the friend)
//   air   a few bubbles between the friend and the face
//   skin  the front: nearly clear in the middle, denser at glancing angles, frost along the edges, glass streaks
// A gate is the same thing with nothing inside: every point sinks to the middle of the slab, and it has no core.
import * as T from '../three.js';
import { camera } from '../engine/stage.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const OPEN = 0.985;              // past this the skin is a hole
const SEEDS = 13;                // pieces it breaks into

// ---------------------------------------------------------------- shaders
const VERT = `
attribute vec3 ice;            // melted 0..1, edge 0..1, frost 0..1
varying vec3 vN, vP, vE, vO, vV;
uniform float uPush;
void main() {
  vP = position; vE = ice; vO = normal;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 q = position + normal * uPush * clamp(length(mv.xyz) / 15.0, 0.42, 1.25);
  if (uPush > 0.0) q.y = max(q.y, 0.035);  // the line round the foot of the block lies on the snow, not under it
  mv = modelViewMatrix * vec4(q, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const HEAD = `
varying vec3 vN, vP, vE, vO, vV;
uniform vec3 uTint;
float h3(vec3 p) { p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;
const INK_F = `${HEAD}
uniform vec3 uInk;
void main() { if (vE.x > ${OPEN}) discard; gl_FragColor = vec4(uInk * uTint, 1.0);
#include <colorspace_fragment>
}`;
const CORE_F = `${HEAD}
uniform vec3 uHi, uMid, uLow; uniform float uH;
void main() {
  if (vE.x > ${OPEN}) discard;
  vec3 N = -normalize(vN), V = normalize(vV);
  float y = clamp(vP.y / uH, 0.0, 1.0), nv = clamp(dot(N, V), 0.0, 1.0);
  vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.55, y));
  c = mix(c, uHi, smoothstep(0.35, 0.95, y) * 0.75);
  c = mix(c, uHi, smoothstep(0.55, 1.0, nv) * 0.45);               // the far face glows
  c = mix(c, uMid * 0.93, (1.0 - smoothstep(0.1, 0.5, nv)) * 0.6);  // the sides are deeper
  float st = n3(vec3(vP.x * 2.2 + vP.y * 0.7, vP.y * 0.25, 3.0));
  c = mix(c, uHi, smoothstep(0.6, 0.78, st) * 0.35);
  gl_FragColor = vec4(c * uTint, 1.0);
#include <colorspace_fragment>
}`;
const SKIN_F = `${HEAD}
uniform vec3 uHi, uMid, uLow, uC, uSeed[${SEEDS}]; uniform float uCrack, uDense, uH, uRime;
void main() {
  float m = vE.x;
  if (m > ${OPEN}) discard;
  vec3 N = normalize(vN), V = normalize(vV);
  if (!gl_FrontFacing) N = -N;
  float nv = clamp(dot(N, V), 0.0, 1.0);
  float wet = smoothstep(0.03, 0.22, m);
  float up = clamp(vO.y, 0.0, 1.0);
  float lit = dot(N, normalize(vec3(-0.35, 0.75, 0.55)));
  vec3 c = mix(uMid, uHi, smoothstep(0.05, 0.75, lit));
  float a = mix(0.12, 0.66, pow(1.0 - nv, 1.7)) + uDense * (1.0 - 0.7 * wet);
  a += 0.34 * smoothstep(0.5, 0.95, up);
  // frost: thick along the chipped edges and corners, wandering a little way over the faces; warmth clears it first
  float cloud = n3(vP * 1.9 + 4.0) * 0.65 + n3(vP * 4.7) * 0.35;
  float fine = n3(vP * 19.0);
  float fr = smoothstep(0.42, 0.98, vE.y * 0.78 + cloud * 0.52 + (fine - 0.5) * 0.22) * (1.0 - wet);
  float cold = smoothstep(0.12, 0.7, vE.z + (cloud - 0.5) * 0.5 + (fine - 0.5) * 0.3 * step(0.02, vE.z));
  fr = max(fr * 0.8, cold * 0.95);
  c = mix(c, uHi, fr); a = max(a, fr * 0.86);
  // breath-thin rime over the faces she can reach: the first thing her finger wipes away, so every touch shows at once
  float rime = (1.0 - smoothstep(0.012, 0.075, m)) * smoothstep(0.5, 0.9, vO.z) * (0.30 + 0.16 * cloud) * uRime;
  c = mix(c, uHi, rime * 0.8); a = max(a, rime);
  float rim = smoothstep(0.02, 0.05, m) * (1.0 - smoothstep(0.065, 0.12, m)) * uRime * smoothstep(0.4, 0.8, vO.z);
  c = mix(c, vec3(1.0), rim * 0.9); a = max(a, rim * 0.55);
  // two glass streaks across the front
  float face = smoothstep(0.75, 0.95, vO.z) * (1.0 - wet) * (1.0 - cold);
  float s = vP.x * 0.80 + (vP.y / uH) * 1.5;
  float st = (smoothstep(0.02, 0.05, s - 0.30) - smoothstep(0.02, 0.05, s - 0.52)) + (smoothstep(0.02, 0.05, s - 0.60) - smoothstep(0.02, 0.05, s - 0.67));
  a = max(a, st * face * 0.36); c = mix(c, vec3(1.0), st * face * 0.8);
  // wet shine
  vec3 Hv = normalize(normalize(vec3(-0.35, 0.75, 0.6)) + V);
  float sp = smoothstep(0.93, 0.965, dot(N, Hv)) * wet;
  c = mix(c, vec3(1.0), sp); a = max(a, sp * 0.82);
  // where the light comes through from below
  a = mix(a, a * 0.8, wet);
  // the lip of a hole: a bright line a few pixels wide
  float e = (${OPEN} - m) / max(fwidth(m), 1e-4);
  float lip = 1.0 - smoothstep(3.0, 6.5, e);
  c = mix(c, vec3(1.0), lip); a = max(a, lip * 0.95);
  float lip2 = smoothstep(4.5, 6.5, e) * (1.0 - smoothstep(8.0, 11.0, e));
  c = mix(c, uLow, lip2 * 0.7); a = max(a, lip2 * 0.55);
  // cracks run along the seams it will break on
  if (uCrack > 0.0) {
    vec3 d = normalize(vP - uC) + (cloud - 0.5) * 0.22;
    float d1 = 9.0, d2 = 9.0;
    for (int i = 0; i < ${SEEDS}; i++) { float q = distance(d, uSeed[i]); if (q < d1) { d2 = d1; d1 = q; } else if (q < d2) d2 = q; }
    float w = d2 - d1, on = step(n3(d * 2.3 + 9.0) * 0.85, uCrack);
    float ln = (1.0 - smoothstep(0.022, 0.034, w)) * on, sh = (1.0 - smoothstep(0.05, 0.075, w)) * on;
    c = mix(c, uLow, sh * 0.55); a = max(a, sh * 0.5);
    c = mix(c, vec3(1.0), ln); a = max(a, ln * 0.95);
  }
  gl_FragColor = vec4(c * uTint, clamp(a, 0.0, 1.0));
#include <colorspace_fragment>
}`;

const COL = { uInk: 0x2f6187, uHi: 0xf2fcff, uMid: 0x9fdcf5, uLow: 0x4fa9d6 };
const col = (h) => ({ value: new T.Color(h) });
function mat(frag, u, o = {}) { return new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: u, ...o }); }

// ---------------------------------------------------------------- the lattice (shared by every block of one resolution)
const lattices = new Map();
function lattice(N) {
  if (lattices.has(N)) return lattices.get(N);
  const ids = new Map(), Q = [], tri = [], at = (f, u, v) => {
    // six faces of a cube; u, v = 0..N. The same corner or edge point is one vertex.
    const a = (u / N) * 2 - 1, b = (v / N) * 2 - 1;
    const p = f === 0 ? [a, b, 1] : f === 1 ? [-a, b, -1] : f === 2 ? [1, b, -a] : f === 3 ? [-1, b, a] : f === 4 ? [a, 1, -b] : [a, -1, b];
    const k = p.map((x) => Math.round(x * N)).join();
    let i = ids.get(k);
    if (i === undefined) { i = Q.length / 3; ids.set(k, i); Q.push(...p); }
    return i;
  };
  const front = [];
  for (let f = 0; f < 6; f++) for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) {
    const a = at(f, u, v), b = at(f, u + 1, v), c = at(f, u + 1, v + 1), d = at(f, u, v + 1);
    if ((u + v) % 2) tri.push(a, b, c, a, c, d); else tri.push(a, b, d, b, c, d);
  }
  for (let v = 0; v <= N; v++) for (let u = 0; u <= N; u++) front.push(at(0, u, v));
  const n = Q.length / 3, sets = Array.from({ length: n }, () => new Set());
  for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) { sets[tri[i + k]].add(tri[i + (k + 1) % 3]); sets[tri[i + k]].add(tri[i + (k + 2) % 3]); }
  const start = new Uint16Array(n + 1), near = [];
  sets.forEach((s, i) => { start[i] = near.length; near.push(...s); });
  start[n] = near.length;
  const L = { N, n, Q: new Float32Array(Q), index: new Uint16Array(tri), front: new Uint16Array(front), start, near: new Uint16Array(near), at: (f, u, v) => at(f, u, v) };
  lattices.set(N, L);
  return L;
}

const _m = new T.Matrix4(), _v = new T.Vector3(), _cam = new T.Vector3();
let bubGeo = null, bubMat = null;

export class Ice {
  // w, h, d: size. inner: what is frozen inside (standing on y = 0 in the block's own space) or null for a slab.
  constructor({ w = 2.7, h = 2.9, d = 2.1, inner = null, N = 26, seed = 1, tint = 0xffffff, bubbles = 12 } = {}) {
    let sd = seed * 16807 % 2147483647;
    const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const L = (this.L = lattice(N)), n = L.n;
    this.slab = !inner;
    this.inner = inner;
    this.group = new T.Group();
    const C = (this.C = new T.Vector3(0, h / 2, 0));
    if (inner) this.group.add(inner);
    const body = inner ? this.points(inner) : null; // every point of what is frozen, measured from the middle of the block
    const ext = [w / 2, h / 2, d / 2];
    // the block is what is left inside a set of planes: six faces a little out of true, chamfered edges, chipped corners
    const planes = [], add = (x, y, z, off) => { const l = Math.hypot(x, y, z); planes.push([x / l, y / l, z / l, off]); };
    const j = () => (rnd() - 0.5) * (this.slab ? 0 : 0.09);
    const sup = (x, y, z) => { const l = Math.hypot(x, y, z); return (Math.abs(x) * ext[0] + Math.abs(y) * ext[1] + Math.abs(z) * ext[2]) / l; };
    for (const s of [-1, 1]) { add(s, j() + (this.slab ? 0 : 0.05), j(), ext[0]); add(j(), j(), s, ext[2]); }
    add(j(), 1, j(), ext[1]); add(0, -1, 0, ext[1]);
    const ch = this.slab ? 0.02 : 0.1;
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      add(a, b, 0, sup(a, b, 0) - ch - rnd() * ch); add(0, a, b, sup(0, a, b) - ch - rnd() * ch); add(a, 0, b, sup(a, 0, b) - ch * 1.4 - rnd() * ch * 1.6);
      if (!this.slab) for (const c of [-1, 1]) add(a, b, c, sup(a, b, c) - 0.22 - rnd() * (b > 0 ? 0.3 : 0.05));
    }
    // whoever is inside is wholly inside: any face or chamfer they would poke through moves out past them
    if (body) for (const p of planes) { if (p[1] < -0.99) continue; let r = 0; for (let i = 0; i < body.length; i += 3) { const q = p[0] * body[i] + p[1] * body[i + 1] + p[2] * body[i + 2]; if (q > r) r = q; } p[3] = Math.max(p[3], r + 0.1); }
    this.w = Math.max(planes[0][3], planes[2][3]) * 2; this.d = Math.max(planes[1][3], planes[3][3]) * 2; this.h = h / 2 + planes[4][3]; this.front = planes[3][3];
    const P0 = (this.P0 = new Float32Array(n * 3)), dir = (this.dir = new Float32Array(n * 3)), Ro = (this.Ro = new Float32Array(n)), Ri = (this.Ri = new Float32Array(n));
    const ice = (this.ice = new Float32Array(n * 3));
    for (let i = 0; i < n; i++) {
      let x = L.Q[i * 3] * ext[0], y = L.Q[i * 3 + 1] * ext[1], z = L.Q[i * 3 + 2] * ext[2];
      const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l;
      let t1 = 1e9, t2 = 1e9, sum = 0; const k = 0.035;
      for (const p of planes) {
        const q = p[0] * x + p[1] * y + p[2] * z;
        if (q < 0.02) continue;
        const t = p[3] / q; if (t < t1) { t2 = t1; t1 = t; } else if (t < t2) t2 = t;
      }
      for (const p of planes) { const q = p[0] * x + p[1] * y + p[2] * z; if (q >= 0.02) sum += Math.exp(-(p[3] / q - t1) / k); }
      const R = t1 - k * Math.log(sum);
      dir.set([x, y, z], i * 3); Ro[i] = R;
      P0.set([C.x + x * R, C.y + y * R, C.z + z * R], i * 3);
      ice[i * 3 + 1] = 1 - smooth(0.02, 0.34, t2 - t1);
    }
    // the front, and how strongly the parts she cannot rub follow what she does there
    this.lag = new Float32Array(n); this.frontN = 0;
    for (let i = 0; i < n; i++) { const z = L.Q[i * 3 + 2]; const f = z > 0.99; this.lag[i] = this.slab ? 0.0 : f ? 0.3 : 0.74; if (f) this.frontN++; }
    this.bottom = -C.y;
    if (inner) this.wrap(body, ext);
    this.P = new Float32Array(P0);
    const g = (this.geo = new T.BufferGeometry());
    g.setIndex(new T.BufferAttribute(L.index, 1));
    g.setAttribute('position', new T.BufferAttribute(this.P, 3));
    g.setAttribute('ice', new T.BufferAttribute(ice, 3));
    g.computeVertexNormals();
    this.NN = g.attributes.normal.array;
    for (const a of ['position', 'ice', 'normal']) g.attributes[a].setUsage(T.DynamicDrawUsage);
    // seams
    const seeds = (this.seeds = []);
    for (let i = 0; i < SEEDS; i++) { const y = 1 - 2 * (i + 0.5) / SEEDS, a = i * 2.39996 + seed, r = Math.sqrt(1 - y * y); seeds.push(new T.Vector3(Math.cos(a) * r + (rnd() - 0.5) * 0.3, y + (rnd() - 0.5) * 0.25, Math.sin(a) * r + (rnd() - 0.5) * 0.3)); }
    const U = (this.U = { uPush: { value: 0 }, uTint: col(tint), uHi: col(COL.uHi), uMid: col(COL.uMid), uLow: col(COL.uLow), uInk: col(COL.uInk), uC: { value: C }, uSeed: { value: seeds }, uCrack: { value: 0 }, uDense: { value: this.slab ? 0.16 : 0 }, uRime: { value: 1 }, uH: { value: h } });
    const mk = (m, order) => { const o = new T.Mesh(g, m); o.renderOrder = order; o.userData.sh = 1; o.frustumCulled = false; this.group.add(o); return o; };
    if (!this.slab) {
      this.inkM = mk(mat(INK_F, { ...U, uPush: { value: 0.045 } }, { side: T.BackSide }), 0);
      this.inkM.userData.outline = true;
      this.core = mk(mat(CORE_F, U, { side: T.BackSide }), 0);
    }
    this.skin = mk(mat(SKIN_F, U, { transparent: true, side: this.slab ? T.DoubleSide : T.FrontSide, depthWrite: !this.slab }), 3);
    this.mean = 0; this.dirty = false; this.hot = 0; this.stir = 0; // stir: how much she is moving over it (0..1)
    this.hits = { i: -1, d: 1e9, added: 0 };
    if (bubbles) this.addBubbles(bubbles, rnd);
  }

  // every point of the frozen thing, from the middle of the block
  points(inner) {
    const { C, group: W } = this, M = new T.Matrix4(), out = [];
    W.updateMatrixWorld(true);
    _m.copy(W.matrixWorld).invert();
    inner.traverse((o) => {
      if (!o.isMesh || o.userData.outline || o.isInstancedMesh) return;
      for (let p = o; p && p !== W; p = p.parent) if (!p.visible) return;
      if (o.material && o.material.transparent && o.material.opacity < 0.3) return;
      const pos = o.geometry.attributes.position, stepBy = pos.count > 1500 ? 2 : 1;
      M.multiplyMatrices(_m, o.matrixWorld);
      for (let i = 0; i < pos.count; i += stepBy) { o.getVertexPosition(i, _v); _v.applyMatrix4(M).sub(C); out.push(_v.x, _v.y, _v.z); }
    });
    return new Float32Array(out);
  }
  // How far out the frozen thing reaches in every direction, plus a little room: the ice never melts past this.
  wrap(body, ext) {
    const { L, Ri, Ro } = this, N = L.N;
    Ri.fill(0);
    for (let q = 0; q < body.length; q += 3) {
      const r = _v.fromArray(body, q).length();
      const x = _v.x / ext[0], y = _v.y / ext[1], z = _v.z / ext[2], ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z), k = 1 / Math.max(ax, ay, az, 1e-5);
      // back to the lattice point this direction leaves through
      let f, a, b;
      if (az >= ax && az >= ay) { f = z > 0 ? 0 : 1; a = z > 0 ? x * k : -x * k; b = y * k; }
      else if (ax >= ay) { f = x > 0 ? 2 : 3; a = x > 0 ? -z * k : z * k; b = y * k; }
      else { f = y > 0 ? 4 : 5; a = x * k; b = y > 0 ? -z * k : z * k; }
      const id = L.at(f, clamp(Math.round((a + 1) / 2 * N), 0, N), clamp(Math.round((b + 1) / 2 * N), 0, N));
      if (r > Ri[id]) Ri[id] = r;
    }
    const tmp = new Float32Array(Ri.length);
    for (let pass = 0; pass < 7; pass++) {
      for (let i = 0; i < Ri.length; i++) {
        let hi = 0, sum = 0; const a = L.start[i], b = L.start[i + 1];
        for (let k = a; k < b; k++) { const r = Ri[L.near[k]]; if (r > hi) hi = r; sum += r; }
        tmp[i] = pass < 2 ? Math.max(Ri[i], hi * 0.985) : Math.max(Ri[i], sum / (b - a));
      }
      Ri.set(tmp);
    }
    for (let i = 0; i < Ri.length; i++) Ri[i] = Math.min(Math.max(Ri[i] + 0.06, 0.3), Ro[i] - 0.015);
  }

  addBubbles(n, rnd) {
    bubGeo = bubGeo || new T.SphereGeometry(1, 10, 8); bubGeo.userData.shared = true;
    if (!bubMat) { bubMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72, depthWrite: false }); bubMat.userData.shared = true; }
    const b = (this.bub = new T.InstancedMesh(bubGeo, bubMat, n));
    b.renderOrder = 2; b.frustumCulled = false; b.userData.outline = true;
    this.bubs = [];
    const N = this.L.N;
    for (let k = 0; k < n; k++) {
      const side = k % 2 ? 1 : -1; // mostly near the edges, off the friend's face
      const u = Math.round(N * (0.5 + side * (0.2 + rnd() * 0.24))), v = Math.round(N * (0.1 + rnd() * 0.8));
      this.bubs.push({ i: this.L.front[v * (N + 1) + u], f: 0.35 + rnd() * 0.5, r: 0.018 + rnd() * rnd() * 0.055 });
    }
    this.group.add(b); this.placeBubbles();
  }
  placeBubbles() {
    const { dir, Ri, C, P } = this;
    this.bubs.forEach((b, k) => {
      const i = b.i, x = P[i * 3] - C.x, y = P[i * 3 + 1] - C.y, z = P[i * 3 + 2] - C.z, R = Math.hypot(x, y, z), room = this.slab ? R : R - Ri[i];
      const r = this.slab ? R * 0.98 : Ri[i] + room * b.f, s = b.r * smooth(0.02, 0.16, room) * (1 - smooth(0.4, 0.75, this.ice[i * 3]));
      _m.makeScale(s, s * 1.12, s); _m.setPosition(C.x + dir[i * 3] * r, C.y + dir[i * 3 + 1] * r, this.slab ? 0 : C.z + dir[i * 3 + 2] * r);
      this.bub.setMatrixAt(k, _m);
    });
    this.bub.instanceMatrix.needsUpdate = true;
  }

  // Warm the ice along a finger's path on the screen, (x0, y0) to (x1, y1) in pixels, r = the reach in pixels.
  // amt = how much the middle of the path melts. Works from the points as they are drawn right now, so what melts is
  // exactly what is under the finger. frost > 0 (and amt 0) paints cold instead; cap = it never melts further than this.
  // Returns { added, i } (i = nearest point).
  dab(x0, y0, x1, y1, r, amt, frost = 0, cap = 1) {
    const { P, NN, ice, L } = this, n = L.n, W = innerWidth / 2, H = innerHeight / 2, out = this.hits;
    this.group.updateWorldMatrix(true, false);
    _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.group.matrixWorld);
    const e = _m.elements;
    _cam.setFromMatrixPosition(camera.matrixWorld); this.group.worldToLocal(_cam);
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1;
    let best = 1e9, bi = -1, added = 0;
    for (let i = 0; i < n; i++) {
      const a = i * 3, x = P[a], y = P[a + 1], z = P[a + 2];
      if (!this.slab && NN[a] * (_cam.x - x) + NN[a + 1] * (_cam.y - y) + NN[a + 2] * (_cam.z - z) < 0) continue;
      const w = e[3] * x + e[7] * y + e[11] * z + e[15];
      const sx = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w + 1) * W, sy = (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w) * H;
      const t = clamp(((sx - x0) * dx + (sy - y0) * dy) / l2, 0, 1);
      const q = Math.hypot(sx - x0 - dx * t, sy - y0 - dy * t) / r;
      if (q >= 1) continue;
      const end = Math.hypot(sx - x1, sy - y1);
      if (end < best) { best = end; bi = i; }
      const k = 1 - q * q, f = k * k * (0.55 + 0.45 * k);
      if (frost) { ice[a + 2] = Math.min(1, ice[a + 2] + frost * f); added += frost * f; continue; }
      const was = ice[a];
      if (was < cap) { ice[a] = Math.min(cap, was + amt * f); added += ice[a] - was; }
      if (ice[a + 2] > 0) ice[a + 2] = Math.max(0, ice[a + 2] - (amt * 6 + 0.1) * f);
    }
    if (bi >= 0) this.dirty = true;
    out.i = bi; out.d = best; out.added = added;
    return out;
  }
  // is this screen point on the ice (within pad pixels)?
  over(x, y, pad = 0) { return this.dab(x, y, x, y, Math.max(8, pad), 0).i >= 0; }

  // once a frame: let warmth creep, let the whole block follow, move the skin
  update(dt) {
    if (this.fade) for (let i = 0, any = 0; i < this.L.n; i++) { const a = i * 3 + 2; if (this.ice[a] > 0) { this.ice[a] = Math.max(0, this.ice[a] - dt * this.fade); any = 1; } if (i === this.L.n - 1) { this.dirty = true; if (!any) this.fade = 0; } }
    if (!this.dirty) return;
    this.dirty = false;
    const { L, ice, P, P0, dir, Ro, Ri, C } = this, n = L.n;
    let sum = 0;
    for (const i of L.front) sum += Math.min(1, ice[i * 3] / 0.93);
    this.mean = sum / L.front.length;
    // warmth only travels while she moves: a finger that rests melts its own spot and no more
    const go = 0.04 + 0.96 * this.stir, creep = Math.min(0.2, dt * 2.2) * go; this.stir = Math.max(0, this.stir - dt * 1.5);
    for (let i = 0; i < n; i++) {
      const a = i * 3; let s = 0; const k0 = L.start[i], k1 = L.start[i + 1];
      for (let k = k0; k < k1; k++) s += ice[L.near[k] * 3];
      s /= k1 - k0;
      let m = ice[a]; if (s > m) m += (s - m) * creep;
      const fl = this.lag[i] * this.mean; if (fl > m) m += (fl - m) * 0.2 * go;
      ice[a] = m;
      if (this.slab) { P[a] = P0[a]; P[a + 1] = P0[a + 1]; P[a + 2] = P0[a + 2] * (1 - 0.94 * m); continue; }
      const R = Ro[i] + (Ri[i] - Ro[i]) * Math.min(1, m * 1.02);
      P[a] = C.x + dir[a] * R; P[a + 1] = Math.max(0.004, C.y + dir[a + 1] * R); P[a + 2] = C.z + dir[a + 2] * R;
    }
    const g = this.geo;
    g.attributes.position.needsUpdate = g.attributes.ice.needsUpdate = true;
    g.computeVertexNormals();
    if (this.bub) this.placeBubbles();
  }
  set crack(k) { this.U.uCrack.value = k; }
  get crack() { return this.U.uCrack.value; }

  // The skin's point under column u (0..1) at row v (0..1) of the front, in world space (for drips).
  frontPoint(u, v, out) {
    const N = this.L.N, i = this.L.front[Math.round(clamp(v, 0, 1) * N) * (N + 1) + Math.round(clamp(u, 0, 1) * N)] * 3;
    out.set(this.P[i], this.P[i + 1], this.P[i + 2]);
    this.group.localToWorld(out);
    return this.ice[i];
  }
  // column and row of a lattice point on the front face, or null
  frontUV(i) { const a = i * 3, Q = this.L.Q; return Q[a + 2] > 0.99 ? [(Q[a] + 1) / 2, (Q[a + 1] + 1) / 2] : null; }

  // Break along the seams: returns pieces { mesh, dir } in the block's own space, each a closed slab of what is left.
  shatter() {
    const { L, P, ice, dir, C, seeds } = this, T0 = this.slab ? 0.16 : 0.2, cell = new Uint8Array(L.n), out = [];
    for (let i = 0; i < L.n; i++) { let b = 9; for (let k = 0; k < SEEDS; k++) { const s = seeds[k], d = Math.hypot(dir[i * 3] - s.x, dir[i * 3 + 1] - s.y, dir[i * 3 + 2] - s.z); if (d < b) { b = d; cell[i] = k; } } }
    if (!shardMat) { shardMat = new T.ShaderMaterial({ vertexShader: SH_V, fragmentShader: SH_F, transparent: true, uniforms: { uHi: col(COL.uHi), uMid: col(COL.uMid), uLow: col(COL.uLow) } }); shardMat.userData.shared = true; }
    for (let c = 0; c < SEEDS; c++) {
      const tris = [];
      for (let t = 0; t < L.index.length; t += 3) {
        const a = L.index[t], b = L.index[t + 1], d = L.index[t + 2];
        if (cell[a] !== c) continue;
        if (ice[a * 3] > OPEN && ice[b * 3] > OPEN && ice[d * 3] > OPEN && !this.slab) continue;
        tris.push(a, b, d);
      }
      if (tris.length < 60) continue;
      // round off the edge of the piece: the points along its rim are drawn toward their neighbours on the rim
      const rim = new Map(), S = new Map(), link = (x, y) => { if (!rim.has(x)) rim.set(x, []); rim.get(x).push(y); };
      { const E = new Map(); for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) { const x = tris[t + k], y = tris[t + (k + 1) % 3]; if (!E.delete(y + '_' + x)) E.set(x + '_' + y, [x, y]); } for (const [x, y] of E.values()) { link(x, y); link(y, x); } }
      for (const i of tris) if (!S.has(i)) S.set(i, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
      for (let pass = 0; pass < 6; pass++) for (const [i, nb] of rim) { const p = S.get(i); for (let a = 0; a < 3; a++) { let q = 0; for (const j of nb) q += S.get(j)[a]; p[a] += (q / nb.length - p[a]) * 0.55; } }
      const mid = new T.Vector3(); for (const i of tris) mid.add(_v.fromArray(S.get(i))); mid.divideScalar(tris.length);
      // front, back and rim are three sheets of their own points: smooth across each, crisp where they meet
      const edges = new Map(), pos = [], idx = [], ids = new Map();
      const at = (i, sheet, k) => { const key = i * 8 + sheet; let q = ids.get(key); if (q === undefined) { q = pos.length / 3; ids.set(key, q); const p = S.get(i); pos.push(p[0] - dir[i * 3] * k - mid.x, p[1] - dir[i * 3 + 1] * k - mid.y, p[2] - dir[i * 3 + 2] * k - mid.z); } return q; };
      for (let t = 0; t < tris.length; t += 3) {
        const [a, b, d] = [tris[t], tris[t + 1], tris[t + 2]];
        idx.push(at(a, 0, 0), at(b, 0, 0), at(d, 0, 0), at(a, 1, T0), at(d, 1, T0), at(b, 1, T0));
        for (const [x, y] of [[a, b], [b, d], [d, a]]) { const r = y + '_' + x; if (edges.has(r)) edges.delete(r); else edges.set(x + '_' + y, [x, y]); }
      }
      for (const [x, y] of edges.values()) { const x0 = at(x, 2, 0), x1 = at(x, 3, T0), y0 = at(y, 2, 0), y1 = at(y, 3, T0); idx.push(x0, x1, y0, y0, x1, y1); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      const o = new T.Mesh(g, shardMat); o.position.copy(mid); o.renderOrder = 3;
      out.push({ mesh: o, dir: mid.clone().sub(C).normalize(), y: mid.y });
    }
    return out;
  }
  hide() { for (const o of [this.inkM, this.core, this.skin, this.bub]) if (o) o.visible = false; }
  dispose() { this.geo.dispose(); }
}
let shardMat = null;
const SH_V = `varying vec3 vN, vV, vP; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; vP = position; gl_Position = projectionMatrix * mv; }`;
const SH_F = `varying vec3 vN, vV, vP; uniform vec3 uHi, uMid, uLow;
void main() {
  vec3 N = normalize(vN), V = normalize(vV); float nv = clamp(dot(N, V), 0.0, 1.0);
  float l = dot(N, normalize(vec3(-0.35, 0.75, 0.55)));
  vec3 c = mix(uLow, uMid, smoothstep(-0.3, 0.2, l)); c = mix(c, uHi, smoothstep(0.35, 0.6, l));
  gl_FragColor = vec4(c, mix(0.6, 0.95, 1.0 - nv));
#include <colorspace_fragment>
}`;
