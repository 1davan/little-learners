// Follow the footprints: the big sheet of soft mud and everything that is marked on it.
//   makeSheet(look)          the mud itself: one painted mesh with a wandering grass edge
//   new Prints(kind, n)      a row of footprints (2 draw calls): pressed in the mud, each fills with colour as she passes
//   new Ribbon(path, color)  her line: it runs exactly where her finger ran, as wobbly as she drew it
//   new MudMarks(look)       bare mud under her finger: a groove that slowly closes again
import * as T from '../three.js';
import { toonUnique, basic } from '../engine/toon.js';
import { scMesh } from '../engine/scenery.js';
import { STEP, SHEET } from './tracks-paths.js';
import { lightGeo } from './tracks-lod.js';

const NOISE = `
varying vec3 vW;
float wHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y);
}
`;
const col = (c) => ({ value: new T.Color(c) });
// A flat painted thing on the ground. body writes vec3 c and float a; it takes the sun's shadow from the lights (uShadow)
// and nothing else, so its colours are the colours given.
function painted(key, uniforms, body, head = '') {
  const m = toonUnique(0xffffff, { transparent: true, depthWrite: false }), prev = m.onBeforeCompile;
  const decl = Object.entries(uniforms).map(([k, u]) => `uniform ${u.value.isColor ? 'vec3' : 'float'} ${k};`).join('\n');
  m.onBeforeCompile = (s, r) => {
    prev.call(m, s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;\nvarying vec2 vP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz; vP = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}varying vec2 vP;\n${decl}\n${head}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
float shadeAmt = 0.0;
#if NUM_DIR_LIGHTS > 0 && NUM_HEMI_LIGHTS > 0
{
  vec3 e = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * 3.14159;
  float sunL = directionalLights[0].color.g * 0.98;
  float full = sunL + hemisphereLights[0].skyColor.g;
  #if NUM_DIR_LIGHTS > 1
  full += directionalLights[1].color.g * 0.8;
  #endif
  shadeAmt = clamp((full - e.g) / (0.6 * sunL), 0.0, 1.0);
}
#endif`)
      .replace('#include <opaque_fragment>', `{
  vec3 c = vec3(1.0); float a = 1.0;
  ${body}
  c *= mix(vec3(1.0), uShadow, smoothstep(0.12, 0.9, shadeAmt));
  outgoingLight = c; diffuseColor.a = a;
}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'tracks-' + key;
  return m;
}

// ---------- the mud ----------
export function makeSheet(look) {
  const u = { uBase: col(look.mud), uLight: col(look.light), uShade: col(look.shade), uWet: col(look.wet), uStone: col(look.stone), uShadow: col(look.shadow) };
  const hw = (SHEET.w / 2 + 0.7).toFixed(2), hd = (SHEET.d / 2 + 0.3).toFixed(2);
  const m = painted('sheet', u, `
  vec2 w = vW.xz;
  float big = wNoise(w * vec2(0.17, 0.24) + 3.0) * 0.65 + wNoise(w * vec2(0.4, 0.6) + 9.0) * 0.35;
  c = mix(uBase, uLight, smoothstep(0.5, 0.78, big));
  c = mix(c, uShade, (1.0 - smoothstep(0.22, 0.46, big)) * 0.55);
  // long soft strokes, as if smoothed by water
  float br = wNoise(w * vec2(0.7, 3.1) + big * 2.0);
  c = mix(c, uLight, smoothstep(0.64, 0.86, br) * 0.35);
  c = mix(c, uShade, smoothstep(0.68, 0.88, 1.0 - br) * 0.22);
  // a few small flat pebbles
  vec2 g = floor(w * 1.1), f = fract(w * 1.1) - 0.5;
  float h = wHash(g + 17.0);
  vec2 o = (vec2(wHash(g + 3.0), wHash(g + 8.0)) - 0.5) * 0.6;
  float pr = length((f - o) * vec2(1.0, 1.35)) - 0.035 - 0.05 * wHash(g + 5.0);
  if (h > 0.86) { c = mix(c, uShade, (1.0 - smoothstep(0.0, 0.035, pr - 0.02)) * 0.6); c = mix(c, uStone, 1.0 - smoothstep(-0.008, 0.012, pr)); }
  // the edge: rounded corners, a wandering line, damp just inside it
  vec2 q = abs(w - vec2(${SHEET.x.toFixed(2)}, ${SHEET.z.toFixed(2)})) - vec2(${hw}, ${hd}) + 3.2;
  float d = 3.2 - length(max(q, 0.0)) - min(max(q.x, q.y), 0.0);
  d += (wNoise(w * 0.42 + 5.0) - 0.5) * 2.3 + (wNoise(w * 1.7) - 0.5) * 0.5;
  c = mix(uWet, c, smoothstep(0.1, 0.9, d + (big - 0.5) * 0.6));
  a = smoothstep(0.0, 0.07, d);`);
  const g = new T.PlaneGeometry(SHEET.w + 6, SHEET.d + 6);
  g.rotateX(-Math.PI / 2);
  const s = new T.Mesh(g, m);
  s.position.set(SHEET.x, 0.012, SHEET.z);
  s.receiveShadow = true; s.renderOrder = -4;
  s.userData.noPoke = true;
  return s;
}

// ---------- footprints ----------
export const PRINT_SIZE = { rex: 1.25, trike: 1.3, stego: 1.22, longneck: 1.0, dinobaby: 2.0, bear: 1.3, bunny: 1.3, duck: 1.35 };
const _m = new T.Matrix4(), _q = new T.Quaternion(), _p = new T.Vector3(), _s = new T.Vector3(), _c = new T.Color(), UP = new T.Vector3(0, 1, 0);
let printMat = null;
// only the upper face of a print, without its bevelled edge: a third of the triangles, for the pale one that lies under it
const ups = new Map();
function faceUp(geo, local) {
  if (ups.has(geo)) return ups.get(geo);
  const P = geo.attributes.position, ix = geo.index.array, keep = [], a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (let i = 0; i < ix.length; i += 3) {
    a.fromBufferAttribute(P, ix[i]).applyMatrix4(local); b.fromBufferAttribute(P, ix[i + 1]).applyMatrix4(local).sub(a); c.fromBufferAttribute(P, ix[i + 2]).applyMatrix4(local).sub(a);
    if (b.cross(c).normalize().y > 0.9) keep.push(ix[i], ix[i + 1], ix[i + 2]);
  }
  const g = new T.BufferGeometry();
  for (const [k, v] of Object.entries(geo.attributes)) g.setAttribute(k, v);
  g.setIndex(keep); g.userData.shared = true;
  ups.set(geo, g);
  return g;
}
export class Prints {
  // items: [{ x, z, ry, size }]
  constructor(kind, items, look, color) {
    const mesh = scMesh('prop_tracks', 'foot_' + kind, { ink: 0 }); // toes toward +z
    mesh?.updateMatrixWorld(true);
    this.local = mesh ? mesh.matrixWorld.clone() : new T.Matrix4();
    const geometry = mesh ? mesh.geometry : new T.CircleGeometry(0.3, 16);
    if (!printMat) { printMat = toonUnique(0xffffff, { vertexColors: true }); printMat.userData.shared = true; }
    const n = items.length;
    this.grow = 1;
    this.items = items.map((it) => ({ ...it, fill: 0, pop: 0, on: false, glow: 0 }));
    this.top = new T.InstancedMesh(geometry, printMat, n);
    this.lip = new T.InstancedMesh(mesh ? faceUp(geometry, this.local) : geometry, printMat, n);
    for (const m of [this.top, this.lip]) { m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; }
    this.group = new T.Group(); this.group.add(this.lip, this.top);
    this.dark = new T.Color(look.print); this.rim = new T.Color(look.lip); this.color = new T.Color(color).multiplyScalar(0.86);
    this.bright = new T.Color(look.printLit);
    this.items.forEach((_, i) => this.draw(i));
    this.dirty = false;
  }
  draw(i) {
    const it = this.items[i], k = it.size * this.grow * (1 + 0.2 * it.pop);
    _q.setFromAxisAngle(UP, it.ry);
    _m.compose(_p.set(it.x, 0.026 + 0.05 * Math.max(0, it.pop), it.z), _q, _s.set(k, 1, k)).multiply(this.local);
    this.top.setMatrixAt(i, _m);
    _c.copy(this.dark).lerp(this.bright, it.glow).lerp(this.color, it.fill);
    this.top.setColorAt(i, _c);
    // the mud pushed up round it: a paler, slightly bigger print just under it
    _m.compose(_p.set(it.x + 0.012, 0.016, it.z + 0.035), _q, _s.set(k * 1.18, 0.55, k * 1.18)).multiply(this.local);
    this.lip.setMatrixAt(i, _m);
    this.lip.setColorAt(i, this.rim);
    this.dirty = true;
  }
  fill(i, amount = 0.6) { const it = this.items[i]; it.on = true; it.fill = Math.max(it.fill, amount); it.pop = Math.max(it.pop, 0.35); it.v = 5; this.draw(i); }
  bounce(i) { this.items[i].v = 6.5; }
  // every frame: colour runs in, the little jump settles; wave = where the light that shows the way is now (s, or null)
  update(dt, wave) {
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      const want = !it.on && wave !== null ? Math.exp(-(((it.s - wave) / 0.75) ** 2)) : 0;
      let ch = false;
      if (it.on && it.fill < 1) { it.fill = Math.min(1, it.fill + dt * 5); ch = true; }
      if (it.v || it.pop) {
        it.v = (it.v || 0) + (-it.pop * 260 - (it.v || 0) * 15) * dt; it.pop += it.v * dt; ch = true;
        if (Math.abs(it.pop) < 0.004 && Math.abs(it.v) < 0.08) { it.pop = 0; it.v = 0; }
      }
      if (Math.abs(want - it.glow) > 0.01) { it.glow = want; ch = true; }
      if (ch) this.draw(i);
    }
    this.commit();
  }
  commit() {
    if (!this.dirty) return;
    this.dirty = false;
    for (const m of [this.top, this.lip]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
  // a line that is small in the picture (another round's) is drawn with fewer triangles
  far(on) { this.full = this.full || this.top.geometry; this.top.geometry = on ? lightGeo(this.full, 110) : this.full; }
  bold(k) { this.grow = 1 + 0.12 * k; for (let i = 0; i < this.items.length; i++) this.draw(i); }
  dispose() { this.top.dispose(); this.lip.dispose(); }
}

// ---------- her line ----------
const HALF = 0.29, BOLD = 0.4, WIDE = 0.48; // half its width (and in the last picture), half the strip it is painted on
const OFF = 1.0, STEEP = 1.3;              // how far it can follow her off the middle of the prints; how sharply it may turn to do so
export { HALF };
export class Ribbon {
  constructor(path, color, look) {
    this.path = path;
    const n = this.n = path.n, V = this.pos = new Float32Array(n * 6), U = new Float32Array(n * 4), idx = [];
    this.off = new Float32Array(n); this.set = 0;
    this.cx = new Float32Array(n); this.cz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      U.set([-1, i * STEP, 1, i * STEP], i * 4);
      if (i < n - 1) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    }
    const g = this.geo = new T.BufferGeometry();
    g.setAttribute('position', this.attr = new T.BufferAttribute(V, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('uv', new T.BufferAttribute(U, 2));
    const N = new Float32Array(n * 6); for (let i = 1; i < N.length; i += 3) N[i] = 1;
    g.setAttribute('normal', new T.BufferAttribute(N, 3));
    g.setIndex(idx);
    const c = new T.Color(color);
    this.u = { uColor: { value: c.clone().lerp(new T.Color(look.light), look.pale) }, uDeep: { value: c.clone().lerp(new T.Color(look.mud), 0.12) }, uHalf: { value: HALF }, uHead: { value: -1 }, uShine: { value: -9 }, uShadow: col(look.shadow) };
    // soft paint: a round end at her finger, an edge that is a little uneven, a deeper line along it
    const m = painted('ribbon', this.u, `
  float s = vP.y, v = abs(vP.x);
  float back = uHead - s, front = 0.0;
  float half_ = uHalf;
  float d = v * ${WIDE.toFixed(2)};
  if (back < half_) d = length(vec2(d, half_ - back));
  if (s < half_) d = max(d, length(vec2(v * ${WIDE.toFixed(2)}, half_ - s)));
  d += (wNoise(vW.xz * 4.5) - 0.5) * 0.05;
  a = 1.0 - smoothstep(half_ - 0.07, half_ - 0.035, d);
  c = mix(uColor, uDeep, smoothstep(half_ - 0.13, half_ - 0.05, d) * 0.6);
  c = mix(c, vec3(1.0), smoothstep(0.6, 0.85, wNoise(vW.xz * vec2(1.3, 5.0))) * 0.12);
  c = mix(c, vec3(1.0), exp(-pow((s - uShine) / 0.7, 2.0)) * 0.6);
  if (back < 0.0) a = 0.0;`);
    this.mesh = new T.Mesh(g, m);
    this.mesh.position.y = 0.019; this.mesh.renderOrder = -3; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false;
    this.place(0, n - 1);
  }
  // lay the strip along the middle line between samples a and b
  place(a, b) {
    const p = this.path, n = this.n, X = this.cx, Z = this.cz, V = this.pos;
    for (let i = a; i <= b; i++) { X[i] = p.x[i] - p.tz[i] * this.off[i]; Z[i] = p.z[i] + p.tx[i] * this.off[i]; }
    for (let i = Math.max(0, a - 3), e = Math.min(n - 1, b + 3); i <= e; i++) {
      const j = Math.max(0, i - 3), k = Math.min(n - 1, i + 3), dx = X[k] - X[j], dz = Z[k] - Z[j], l = Math.hypot(dx, dz) || 1, nx = -dz / l * WIDE, nz = dx / l * WIDE, q = i * 6;
      V[q] = X[i] - nx; V[q + 2] = Z[i] - nz; V[q + 3] = X[i] + nx; V[q + 5] = Z[i] + nz;
    }
  }
  // Her finger is at (x, z), which is s along the path: the line's tip goes exactly there, and what was drawn just before
  // it bends only as much as it must to reach.
  drawTo(s, x, z) {
    const p = this.path, off = this.off, i1 = Math.min(this.n - 1, Math.round(s / STEP)), i0 = Math.min(this.set, i1);
    const o = Math.max(-OFF, Math.min(OFF, (x - p.x[i1]) * -p.tz[i1] + (z - p.z[i1]) * p.tx[i1]));
    const was = off[i0], span = Math.max(1, i1 - i0), give = STEEP * STEP;
    for (let i = i0 + 1; i <= i1; i++) off[i] = was + ((o - was) * (i - i0)) / span;
    off[i1] = o;
    let a = i1;
    for (let i = i1 - 1, k = give; i >= 0; i--, k += give) {
      const v = Math.max(o - k, Math.min(o + k, off[i]));
      if (v === off[i] && i < i0) break;
      off[i] = v; a = i;
    }
    // the way ahead starts from where she is now and eases back to the prints
    const ahead = Math.min(this.n - 1, i1 + 16);
    for (let i = i1 + 1; i <= ahead; i++) off[i] = o * (1 - (i - i1) / 16);
    // round the wobble off a little, well behind her finger, where nobody sees it change
    const r = Math.max(1, i0 - 14);
    for (let i = r; i < i1 - 6; i++) off[i] = (off[i - 1] + off[i] * 2 + off[i + 1]) / 4;
    this.place(Math.max(0, Math.min(a, r) - 1), ahead);
    this.set = i1;
    this.attr.needsUpdate = true;
  }
  // seen from high up: a bold stroke
  bold(k) { this.u.uHalf.value = HALF + (BOLD - HALF) * k; }
  head(s) { this.mesh.visible = s > 0.02; this.u.uHead.value = s; }
  offsetAt(s) { return this.off[Math.max(0, Math.min(this.n - 1, Math.round(s / STEP)))]; }
  dispose() { this.geo.dispose(); }
}

// ---------- bare mud under her finger ----------
const MARKS = 70;
export class MudMarks {
  constructor(look) {
    const g = new T.CircleGeometry(1, 16); g.rotateX(-Math.PI / 2);
    this.list = Array.from({ length: MARKS }, () => ({ x: 0, z: 0, r: 0, age: 99 }));
    this.next = 0;
    this.lip = new T.InstancedMesh(g, basic(look.lip), MARKS);
    this.in = new T.InstancedMesh(g, basic(look.groove), MARKS);
    this.group = new T.Group();
    for (const m of [this.lip, this.in]) { m.frustumCulled = false; for (let i = 0; i < MARKS; i++) m.setMatrixAt(i, _m.makeScale(0, 0, 0)); this.group.add(m); }
    this.lx = 1e9; this.lz = 0;
  }
  lift() { this.lx = 1e9; }
  press(x, z) {
    if (Math.hypot(x - this.lx, z - this.lz) < 0.13) return false;
    const fresh = this.lx > 1e8;
    this.lx = x; this.lz = z;
    const o = this.list[this.next]; this.next = (this.next + 1) % MARKS;
    o.x = x; o.z = z; o.r = 0.2 + Math.random() * 0.03; o.age = 0;
    return fresh;
  }
  update(dt) {
    let any = false;
    for (let i = 0; i < MARKS; i++) {
      const o = this.list[i];
      if (o.age > 3.2) continue;
      o.age += dt; any = true;
      const k = Math.max(0, o.r * Math.min(1, 0.75 + o.age * 3) * (1 - Math.max(0, (o.age - 1.8) / 1.4) ** 2));
      this.lip.setMatrixAt(i, _m.makeScale(k * 1.3, 1, k * 1.3).setPosition(o.x + 0.01, 0.0142, o.z + 0.02));
      this.in.setMatrixAt(i, _m.makeScale(k, 1, k).setPosition(o.x, 0.0168, o.z));
    }
    if (any) { this.lip.instanceMatrix.needsUpdate = true; this.in.instanceMatrix.needsUpdate = true; }
  }
}
