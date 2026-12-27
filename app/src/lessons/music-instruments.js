// Music corner: the four instruments she can touch. Each one knows its own shape (numbers shared with
// tools/blender/creatures/prop_music.py), turns a finger into notes, and moves the way the real thing does.
//
//   inst.down(p) / inst.move(p) / inst.up(p)   a finger. p is one pointer's own record { x, y, px.., speed }, so any
//                                              number of fingers play at once.
//   inst.strike(pad, v, delay)                 the look of one note (her fingers and the loops both use it)
//   sing(pad, m, v, delay)                     given by the game: makes the sound and records it
import * as T from '../three.js';
import { propModel } from '../engine/prop-models.js';
import { camera } from '../engine/stage.js';
import { CHORDS, WHITES, BLACKS, BARS, PADS } from './music-sound.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const _inv = new T.Matrix4(), _o = new T.Vector3(), _d = new T.Vector3(), _hit = new T.Vector3(), _v = new T.Vector3();
// the finger as a line in an object's own space (kept in _o, _d)
function aim(obj, x, y) {
  _inv.copy(obj.matrixWorld).invert();
  _o.setFromMatrixPosition(camera.matrixWorld);
  _d.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(camera).sub(_o);
  _o.applyMatrix4(_inv); _d.transformDirection(_inv);
}
// where that line meets the plane through p with normal n
function meet(nx, ny, nz, px, py, pz) {
  const den = _d.x * nx + _d.y * ny + _d.z * nz;
  if (Math.abs(den) < 1e-5) return null;
  const t = ((px - _o.x) * nx + (py - _o.y) * ny + (pz - _o.z) * nz) / den;
  return t > 0 ? _hit.copy(_d).multiplyScalar(t).add(_o) : null;
}

class Instrument {
  constructor(kind, box, sing) {
    this.kind = kind; this.box = box; this.sing = sing; // box: [x0, x1, y0, y1, z0, z1] in its own units
    this.g = new T.Group();
    this.model = propModel(kind);
    this.g.add(this.model);
    this.bones = this.model.userData.bones;
    this.rest = {};
    for (const [k, b] of Object.entries(this.bones)) this.rest[k] = { p: b.position.clone(), q: b.quaternion.clone() };
  }
  springs(names) { return names.map((n) => ({ b: this.bones[n], r: this.rest[n], x: 0, v: 0, hold: 0 })); }
  up(p) { p.pad = -1; }
}
// a damped spring toward want; returns true while it is still moving
function spring(s, want, w, z, dt) {
  const n = dt > 0.02 ? 3 : 2, h = dt / n;
  for (let i = 0; i < n; i++) { s.v += (w * w * (want - s.x) - 2 * z * w * s.v) * h; s.x += s.v * h; }
  return Math.abs(s.x - want) > 1e-4 || Math.abs(s.v) > 1e-3;
}

// A soft tint on whatever is sounding (a key, a skin, a bar), so she sees which one it was, also when a loop plays it.
// One draw for all of an instrument's pads. ring: a ripple running out over a drum skin instead of a filled shape.
class Glow {
  constructor(g, n, ring) {
    const geo = new T.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    this.k = new T.InstancedBufferAttribute(new Float32Array(n), 1); this.k.setUsage(T.DynamicDrawUsage); geo.setAttribute('k', this.k);
    this.tint = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3); geo.setAttribute('tint', this.tint);
    this.m = new T.InstancedMesh(geo, new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'attribute float k; attribute vec3 tint; varying float vK; varying vec3 vT; varying vec2 vP; void main() { vK = k; vT = tint; vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position * step(0.004, k), 1.0); }',
      fragmentShader: `varying float vK; varying vec3 vT; varying vec2 vP; void main() {
        ${ring ? 'float d = length(vP), at = 1.0 - vK * vK; float a = (smoothstep(at - 0.42, at, d) * (1.0 - smoothstep(at, at + 0.10, d)) * 0.75 + (1.0 - smoothstep(0.0, 0.9, d)) * 0.35) * vK * (1.0 - smoothstep(0.93, 1.0, d));'
    : 'vec2 q = smoothstep(vec2(1.0), vec2(0.72, 0.86), abs(vP)); float a = q.x * q.y * vK * 0.62;'}
        gl_FragColor = vec4(vT, a);
        #include <colorspace_fragment>
      }`,
    }), n);
    this.m.frustumCulled = false; this.m.userData.outline = true; this.m.renderOrder = 0.2; g.add(this.m);
    this.c = new T.Color(); this.dirty = true;
  }
  color(i, hex) { this.c.setHex(hex); this.tint.setXYZ(i, this.c.r, this.c.g, this.c.b); }
  // lies on a surface through (x, y, z) tipped by `lean` toward her; w x l big; up off the surface by d, along it (toward her) by z1
  lay(i, x, y, z, lean, w, l, d, z1 = 0) { const c = Math.cos(lean), s = Math.sin(lean); _m4.set(w, 0, 0, x, 0, c, -s * l, y + c * d - s * z1, 0, s, c * l, z + s * d + c * z1, 0, 0, 0, 1); this.m.setMatrixAt(i, _m4); this.m.instanceMatrix.needsUpdate = true; }
  set(i, v) { this.k.array[i] = v; this.k.needsUpdate = true; }
  fade(i, dt, rate) { const v = this.k.array[i]; if (v > 0) this.set(i, Math.max(0, v - dt * rate)); }
}
const _m4 = new T.Matrix4();

// ---------------------------------------------------------------- guitar
// (icon() in music-icon.js draws the strings too)
export const NUT = -2.5, SADDLE = 2.35, GY = 2.2, GZ = 0.46;
const SPOTS = [-2.05, -1.19, -0.33], HOLE = 1.1;
export const gapAt = (x) => 0.432 + clamp((x - NUT) / (SADDLE - NUT), 0, 1) * 0.073; // wide apart, one small finger each; they fan out toward the bridge
export class Guitar extends Instrument {
  constructor(sing) {
    super('prop_music_guitar', [-3.62, 3.42, 0, 4.18, -0.42, 0.5], sing);
    this.chord = 0;
    this.pads = this.springs(['pad1', 'pad2', 'pad3']);
    this.time = { value: 0 };
    // six strings, one draw: thick wound ones at the top, thin ones at the bottom. Each remembers where and when it was
    // last touched; the shader pulls it aside there and lets it ring.
    const g = new T.CylinderGeometry(1, 1, 1, 7, 44, true); g.rotateZ(Math.PI / 2);
    const ig = new T.InstancedBufferGeometry(); ig.index = g.index; ig.attributes.position = g.attributes.position; ig.attributes.normal = g.attributes.normal; ig.instanceCount = 6;
    this.touch = new T.InstancedBufferAttribute(new Float32Array(24), 4); // where along it (0..1), when, how hard, order
    this.touch.setUsage(T.DynamicDrawUsage);
    for (let i = 0; i < 6; i++) this.touch.setXYZW(i, 0.6, -99, 0, i);
    ig.setAttribute('touch', this.touch);
    const vert = (shadow) => `
      attribute vec4 touch; uniform float time; varying vec3 vN; varying float vI;
      void main() {
        float u = position.x + 0.5, i = touch.w, age = max(0.0, time - touch.y), w = i - 2.5;
        float wide = mix(${gapAt(NUT).toFixed(4)}, ${gapAt(SADDLE).toFixed(4)}, u), thick = mix(0.052, 0.032, i / 5.0);
        float peak = clamp(touch.x, 0.08, 0.95), plucked = u < peak ? u / peak : (1.0 - u) / (1.0 - peak);   // a corner where the finger was...
        float shape = mix(plucked, sin(3.14159 * u), clamp(age * 7.0, 0.0, 1.0));                            // ...rounds into a hum
        float swing = touch.z * exp(-age * mix(2.0, 2.9, i / 5.0)) * cos(age * mix(74.0, 104.0, i / 5.0)) * step(time, touch.y + 6.0);
        vec3 p = vec3(mix(${NUT.toFixed(2)}, ${SADDLE.toFixed(2)}, u), ${GY.toFixed(2)} - w * wide, ${GZ.toFixed(2)});
        p.yz += position.yz * thick * ${shadow ? '1.5' : '1.0'};
        p.y += swing * shape * 0.2; p.z += swing * shape * 0.04;
        ${shadow ? 'p.y -= 0.045; p.z -= 0.075;' : ''}
        vN = normal; vI = i; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`;
    const mk = (shadow) => new T.Mesh(ig, new T.ShaderMaterial({
      uniforms: { time: this.time }, vertexShader: vert(shadow), transparent: shadow, depthWrite: !shadow,
      fragmentShader: shadow ? 'void main() { gl_FragColor = vec4(0.18, 0.08, 0.10, 0.38); }' : `
        varying vec3 vN; varying float vI;
        void main() { float l = 0.62 + 0.38 * smoothstep(-0.5, 0.75, vN.y * 0.75 + vN.z * 0.5); vec3 c = mix(vec3(0.98, 0.80, 0.50), vec3(1.0, 0.985, 0.95), smoothstep(1.5, 3.5, vI)); gl_FragColor = vec4(c * l, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    for (const m of [mk(true), mk(false)]) { m.frustumCulled = false; m.userData.outline = true; m.renderOrder = 0.1; this.g.add(m); }
    this.setChord(0);
  }
  setChord(c) { this.chord = c; this.pads.forEach((s, k) => { s.hold = k === c ? 1 : 0; }); }
  note(i) { return CHORDS[this.chord][i]; }
  // screen point -> { x, u } on the strings: u = 0 at the thickest string, 5 at the thinnest
  at(x, y) { aim(this.g, x, y); const h = meet(0, 0, 1, 0, 0, GZ); if (!h) return null; return { x: h.x, y: h.y, u: (GY - h.y) / gapAt(h.x) + 2.5 }; }
  inside(x, y) { const h = this.at(x, y); return !!h && h.x > -3.7 && h.x < 3.5 && Math.abs(h.y - GY) < (h.x > -0.4 ? 1.95 : 1.5); }
  pluck(i, v, delay, x) { this.where = clamp((x - NUT) / (SADDLE - NUT), 0.1, 0.94); this.sing(i, this.note(i), v, delay); }
  down(p) {
    const h = this.at(p.x, p.y); if (!h) return;
    p.u = h.u; p.last = -1;
    for (let k = 0; k < 3; k++) if (Math.hypot((h.x - SPOTS[k]) / 0.44, (h.y - GY) / 0.56) < 1) { // a chord spot: press it and hear it, softly
      this.setChord(k);
      for (let i = 0; i < 6; i++) this.pluck(i, 0.55, i * 0.028, 1.0);
      p.pad = 10 + k;
      return;
    }
    const i = clamp(Math.round(h.u), 0, 5);
    p.last = i; p.downT = p.t; p.far = false; p.gate = Math.max(0.35, Math.abs(h.u - i) + 0.25);
    this.pluck(i, 0.72, 0, h.x);
  }
  move(p, dt) {
    const h = this.at(p.x, p.y); if (!h) return;
    const a = p.u, b = h.u; p.u = b;
    if (h.x > NUT - 0.3 && h.x < SADDLE + 1.1) this.cross(p, a, b, h.x, dt);
    if (Math.abs(b - p.last) > p.gate) p.far = true;
  }
  // The finger went from a to b across the strings. The string it is already sounding (the one she touched first, even from
  // beside the strings, or one her finger trembles on) rings again only once she has left it, or has rested a while.
  cross(p, a, b, x, dt) {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    if (hi - lo < 1e-6) return;
    const s0 = Math.max(0, Math.ceil(lo + 1e-6)), s1 = Math.min(5, Math.floor(hi)), n = s1 - s0 + 1;
    if (n <= 0) return;
    const v = 0.42 + 0.58 * clamp((hi - lo) / Math.max(dt, 0.004) / 45, 0, 1); // a quicker strum is a louder strum
    const gap = Math.min(0.016, Math.max(dt, 0.012) / n);
    for (let k = 0, j = 0; k < n; k++) {
      const i = b > a ? s0 + k : s1 - k;
      if (i === p.last && !p.far && p.t - p.downT < 1.2) continue;
      p.last = i; p.far = false; p.gate = 0.35; p.downT = p.t;
      this.pluck(i, v, gap * j++, x);
    }
  }
  // where a hand would strum: across the sound hole, from beside one end of the strings to beside the other
  hand() { return [this.g.localToWorld(new T.Vector3(HOLE + 0.05, GY + gapAt(HOLE) * 3.1, GZ)), this.g.localToWorld(new T.Vector3(HOLE - 0.05, GY - gapAt(HOLE) * 3.1, GZ))]; }
  spot(k) { return this.g.localToWorld(new T.Vector3(SPOTS[k], GY, GZ)); }
  strike(i, v, now, x) { this.touch.setXYZW(i, x ?? this.where ?? 0.7, now, 0.35 + 0.65 * v, i); this.touch.needsUpdate = true; }
  update(dt, t) {
    this.time.value = t;
    for (const s of this.pads) { spring(s, s.hold, 26, 0.7, dt); s.b.position.z = s.r.p.z - s.x * 0.014; const k = 1 + s.x * 0.14; s.b.scale.set(k, k, 1); }
  }
}

// ---------------------------------------------------------------- piano
const KW = 0.76, KL = 2.25, PS = (36 * Math.PI) / 180, PY = 1.06, PZ = 1.72, BX = [0, 1, 3, 4, 5].map((i) => (i - 3) * KW);
const pn = [0, Math.cos(PS), Math.sin(PS)];
export class Piano extends Instrument {
  constructor(sing) {
    super('prop_music_piano', [-3.45, 3.45, 0, 4.15, -1.2, 2.0], sing);
    this.keys = this.springs(['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8', 'b1', 'b2', 'b3', 'b4', 'b5']);
    this.auto = new Float32Array(13); // a loop is holding this key until then
    this.glow = new Glow(this.g, 13, false);
    for (let k = 0; k < 13; k++) { this.glow.color(k, k < 8 ? 0x7fa6ff : 0x9db8ff); this.layGlow(k, 0); }
  }
  layGlow(k, a) { const y = PY + KL * Math.sin(PS), z = PZ - KL * Math.cos(PS); if (k < 8) this.glow.lay(k, (k - 3.5) * KW, y, z, PS + a, 0.68, 0.84, 0.135, KL - 0.45); else this.glow.lay(k, BX[k - 8], y, z, PS + a, 0.36, 1.1, 0.345, 0.78); }
  plane(d) { const h = meet(0, pn[1], pn[2], 0, PY + pn[1] * d, PZ + pn[2] * d); if (h) this.u = (h.y - PY) * Math.sin(PS) - (h.z - PZ) * Math.cos(PS); return h; }
  key(x, y) {
    aim(this.g, x, y);
    let h = this.plane(0.3);
    if (h && this.u > KL - 1.36 && this.u < KL + 0.16) for (let k = 0; k < 5; k++) if (Math.abs(h.x - BX[k]) < 0.27) return 8 + k;
    h = this.plane(0.11);
    if (!h || Math.abs(h.x) > KW * 4 + 0.2 || this.u < -0.5 || this.u > KL + 0.6) return -1;
    return clamp(Math.floor(h.x / KW + 4), 0, 7);
  }
  inside(x, y) { return this.key(x, y) >= 0; }
  press(p, k, v) { p.pad = k; p.n = (p.n || 0) + 1; this.keys[k].hold++; p.note = this.sing(k, k < 8 ? WHITES[k] : BLACKS[k - 8], v, 0, true); }
  lift(p) { if (p.pad >= 0) { this.keys[p.pad].hold = Math.max(0, this.keys[p.pad].hold - 1); if (p.note) p.note(); } p.pad = -1; p.note = null; }
  down(p) { const k = this.key(p.x, p.y); if (k >= 0) this.press(p, k, 0.8); }
  move(p) { const k = this.key(p.x, p.y); if (k === p.pad) return; this.lift(p); if (k >= 0) this.press(p, k, 0.66); } // sliding along the keys plays them
  up(p) { this.lift(p); }
  strike(k, v, now, hold = 0) { if (hold) this.auto[k] = now + Math.max(0.12, hold); else this.keys[k].v += 4 * v; }
  update(dt, t) {
    for (let k = 0; k < 13; k++) { const s = this.keys[k]; spring(s, s.hold > 0 || this.auto[k] > t ? 1 : 0, s.hold > 0 ? 60 : 34, 0.8, dt); const a = clamp(s.x, -0.1, 1.15) * (k < 8 ? 0.13 : 0.11);
      if (Math.abs(a - s.b.rotation.x) > 1e-4) { s.b.rotation.x = a; this.layGlow(k, a); }
      if (s.x > 0.4) this.glow.set(k, 1); else this.glow.fade(k, dt, 4); }
  }
}

// ---------------------------------------------------------------- drums
// [bone, x, y, z, radius, lean] of each playing surface, in the order of PADS
const DRUM = [['kick', 0, 1.36, 0.75, 1.2, 90], ['snare', -2.42, 1.62, 0.95, 1.02, 52], ['tomH', 0, 3.32, 0.25, 0.92, 56], ['tomL', 2.42, 1.62, 0.95, 1.08, 52], ['hat', -2.36, 3.62, 0.1, 0.98, 48], ['cymbal', 2.42, 3.72, 0, 1.16, 48]];
export class Drums extends Instrument {
  constructor(sing) {
    super('prop_music_drums', [-3.6, 3.65, 0, 4.6, -1.3, 1.6], sing);
    this.skins = this.springs(DRUM.map((d) => d[0]));
    this.pads = DRUM.map((d) => { const a = (d[5] * Math.PI) / 180; return { x: d[1], y: d[2], z: d[3], r: d[4], ny: Math.cos(a), nz: Math.sin(a) }; });
    this.tip = new T.Vector2();
    this.glow = new Glow(this.g, 4, true);
    this.pads.slice(0, 4).forEach((q, k) => { this.glow.color(k, [0xffb02e, 0x5aa9ff, 0xff8a4c, 0xff8a4c][k]); this.glow.lay(k, q.x, q.y, q.z, Math.atan2(q.nz, q.ny), q.r * 1.86, q.r * 1.86, 0.06); });
    this.lean = [0, 0]; // which way each cymbal was last knocked
  }
  pad(x, y, reach) {
    aim(this.g, x, y);
    let best = -1, bd = reach;
    for (let i = 0; i < 6; i++) { const q = this.pads[i], h = meet(0, q.ny, q.nz, q.x, q.y, q.z); if (!h) continue; const d = Math.hypot(h.x - q.x, h.y - q.y, h.z - q.z) / q.r; if (d < bd) { bd = d; best = i; if (i > 3) this.lean[i - 4] = clamp((h.x - q.x) / q.r, -1, 1); } }
    this.off = bd;
    return best;
  }
  inside(x, y) { return this.pad(x, y, 1.18) >= 0; }
  hit(p, k, v) { p.pad = k; if (k >= 0) this.sing(k, PADS[k], v * (1 - 0.22 * Math.min(1, this.off)), 0); }
  down(p) { this.hit(p, this.pad(p.x, p.y, 1.9), 0.95); }
  move(p) { const k = this.pad(p.x, p.y, 1.0); if (k === p.pad || (k < 0 && this.pad(p.x, p.y, 1.2) === p.pad)) return; this.hit(p, k, 0.8); }
  strike(k, v) { const s = this.skins[k]; if (k < 4) { s.v = 26 * v; this.glow.set(k, 0.55 + 0.45 * v); } else s.v += (this.lean[k - 4] >= 0 ? 1 : -1) * (k === 4 ? 3.2 : 4.4) * v; }
  update(dt) {
    for (let k = 0; k < 6; k++) {
      const s = this.skins[k], q = this.pads[k];
      if (k < 4) { this.glow.fade(k, dt, 2.6); spring(s, 0, 46, 0.32, dt); const d = clamp(s.x, -0.5, 1) * 0.3; s.b.position.y = s.r.p.y - q.ny * d; s.b.position.z = s.r.p.z - q.nz * d; } // the skin gives where it is hit, and shivers
      else { spring(s, 0, k === 4 ? 13 : 7.5, 0.14, dt); _v.set(0, 0, 1); s.b.quaternion.setFromAxisAngle(_v, -s.x * 0.9).multiply(s.r.q); }   // cymbals rock on their stands
    }
  }
}

// ---------------------------------------------------------------- xylophone
const XS = (38 * Math.PI) / 180, XY = 1.5, XZ = 0.55, STEP = 0.8;
const barLen = (i) => 2.75 - i * 0.165;
export class Xylo extends Instrument {
  constructor(sing) {
    super('prop_music_xylo', [-3.6, 3.6, 0, 2.5, -0.7, 2.15], sing);
    this.bars = this.springs(['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8']);
    // two mallets lie on the floor in front until a finger wants one
    this.mallets = [0, 1].map((i) => {
      const m = propModel('prop_music_mallet'), home = new T.Vector3(i ? 0.5 : -0.5, 0.18, XZ + 1.45);
      this.g.add(m); m.position.copy(home);
      return { m, home, at: home.clone(), p: null, dip: 0, dipV: 0, x: 0, v: 0, held: 0, yaw: i ? 0.12 : -0.12 };
    });
    this.glow = new Glow(this.g, 8, false);
    for (let i = 0; i < 8; i++) { this.glow.color(i, 0xffffff); this.layBar(i); }
  }
  layBar(i) { this.glow.lay(i, (i - 3.5) * STEP, XY, XZ, XS, 0.64, barLen(i) * 0.94, 0.115 + this.bars[i].x); }
  bar(x, y) {
    aim(this.g, x, y);
    const c = Math.cos(XS), s = Math.sin(XS), h = meet(0, c, s, 0, XY + c * 0.085, XZ + s * 0.085);
    if (!h) return -1;
    const u = (h.y - XY) * s - (h.z - XZ) * c, i = clamp(Math.round(h.x / STEP + 3.5), 0, 7);
    if (Math.abs(h.x) > 3.55 || Math.abs(u) > barLen(i) / 2 + 0.42) return -1;
    this.u = clamp(u, -barLen(i) * 0.42, barLen(i) * 0.42); this.hx = h.x;
    return i;
  }
  inside(x, y) { return this.bar(x, y) >= 0; }
  put(p, k) { // the mallet's ball sits on the bar under the finger
    let m = this.mallets.find((q) => q.p === p) || this.mallets.find((q) => !q.p);
    if (!m) return;
    m.p = p;
    const c = Math.cos(XS), s = Math.sin(XS);
    m.at.set(this.hx, XY + this.u * s + c * 0.27, XZ - this.u * c + s * 0.27);
    if (k) { m.m.position.copy(m.at); m.v = 1.6; m.x = 0; }
  }
  down(p) { const k = this.bar(p.x, p.y); if (k < 0) return; p.pad = k; this.put(p, true); this.sing(k, BARS[k], 0.9, 0); }
  move(p) { const k = this.bar(p.x, p.y); if (k < 0) return; const was = p.pad; p.pad = k; this.put(p, k !== was); if (k !== was) this.sing(k, BARS[k], 0.76, 0); }
  up(p) { p.pad = -1; for (const m of this.mallets) if (m.p === p) m.p = null; }
  strike(k, v) { this.bars[k].v = -3.4 * v; this.glow.set(k, 0.3 + 0.35 * v); }
  update(dt) {
    for (let i = 0; i < 8; i++) if (this.glow.k.array[i] > 0) { this.glow.fade(i, dt, 1.9); this.layBar(i); }
    for (const s of this.bars) { spring(s, 0, 30, 0.2, dt); s.b.position.y = s.r.p.y + s.x * Math.cos(XS); s.b.position.z = s.r.p.z + s.x * Math.sin(XS); }
    for (const q of this.mallets) {
      const to = q.p ? q.at : q.home, k = 1 - Math.exp(-dt * (q.p ? 40 : 9));
      q.m.position.lerp(to, k);
      q.held += ((q.p ? 1 : 0) - q.held) * Math.min(1, dt * 12);
      q.v += (-900 * q.x - 34 * q.v) * dt; q.x += q.v * dt;
      q.m.rotation.set(1.5 - q.held * 0.7 + q.x * 1.4, 0, q.yaw * (q.held - (1 - q.held) * 13)); // handle toward her; it rocks back off each strike
      q.m.position.y += Math.max(0, q.x) * 0.6 * q.held;
    }
  }
}
