// Weather maker: who lives on the hill and how they play in the weather. Monkey (all the clothes fit her), a small penguin
// by the pond, and Pip watching from the house. Every act is a little state machine stepped each frame, so the next act
// can start from wherever the last one had got to: nobody waits, nobody jumps.
import * as T from '../three.js';
import { makeCreature, garmentProp } from '../engine/creature.js';
import { makeAnimal, setFace } from '../engine/actors.js';
import { propModel } from '../engine/prop-models.js';
import { Ease } from '../engine/tween.js';
import { cover, hill, BEDS, SLIDE, part } from './weather-mat.js';
import { wsound } from './weather-sound.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const KEYS = ['up', 'upL', 'upR', 'fwd', 'hx', 'hy', 'hz', 'bx', 'bz', 'by', 'k', 'byaw'];
const S = 0.85; // Monkey's size here
const HOME = [1.12, 0.55];
export const LAYER = { shades: 'cloth_eyes_sunglasses', sunhat: 'cloth_head_sunhat', wellies: 'cloth_feet_wellies', raincoat: 'cloth_body_raincoat', scarf: 'cloth_neck_scarf', mittens: 'cloth_hands_mittens', beanie: 'cloth_head_beanie' };

// (red and white hoops read as a lifebelt when the scarf lies on the grass: hers is red and yellow)
let scarfM = null;
export function scarfPaint(o) { o.traverse((m) => { if (!m.isMesh || m.userData.outline || m.material.isShaderMaterial || m.material.side === T.BackSide) return; scarfM ||= Object.assign(m.material.clone(), { color: new T.Color(0xffd23a) }); m.material = scarfM; }); return o; }
// The scarf she chooses: a knotted scarf with two tails (the worn one, laid flat, is only a hoop), in the same red and yellow.
const scarfGeo = new Map(), SCARF_K = 0.62;
export function scarfProp() {
  const o = propModel('prop_word_scarf');
  o.traverse((m) => {
    if (!m.isMesh || m.userData.outline || !m.geometry.attributes.color) return;
    const id = m.geometry.uuid; let g = scarfGeo.get(id);
    if (!g) {
      g = m.geometry.clone(); const C = g.attributes.color, red = new T.Color(0xe2401f); g.uuid = id; // (its own copy, painted once)
      for (let i = 0; i < C.count; i++) if (C.getZ(i) > C.getX(i)) C.setXYZ(i, red.r, red.g, red.b);
      // its two ends hang together, one a little in front of the other (spread apart they look like legs)
      const P = g.attributes.position, b = SCARF_K, v = new T.Vector3(); m.updateWorldMatrix(true, false);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).multiplyScalar(b); const t = clamp((0.62 - v.y) / 0.62, 0, 1); if (t <= 0 || v.z < 0.1) continue;
        const e = t * (2 - t); if (v.x > 0) { v.x -= 0.17 * e; v.z += 0.13 * e; } else v.x += 0.10 * e; P.setXYZ(i, v.x / b, v.y / b, v.z / b);
      }
      g.computeVertexNormals(); scarfGeo.set(id, g);
    }
    m.geometry = g;
  });
  o.traverse((m) => { if (m.isMesh && m.userData.outline && scarfGeo.has(m.geometry.uuid)) m.geometry = scarfGeo.get(m.geometry.uuid); }); // (its ink follows the same shape)
  return o;
}
export class Pals {
  constructor(lesson, world) {
    this.L = lesson; this.W = world; const root = lesson.root;
    const m = this.m = makeCreature('monkey'); m.scale.setScalar(S); m.userData.baseScale = S; m.userData.height = 2.4; root.add(m);
    m.position.set(HOME[0], this.floor(...HOME), HOME[1]);
    this.want = Object.fromEntries(KEYS.map((k) => [k, 0])); this.sit = 0; this.sitWant = 0; this.jy = 0;
    scarfM = null; scarfPaint(m.userData.layers[LAYER.scarf].mesh);
    this.scarfT = m.userData.springs.filter((s) => /^tuftS/.test(s.b.name)).map((s, i) => ({ s, q0: s.b.quaternion.clone(), a: [-0.30, 0.06][i] || 0 })); this._sq = new T.Quaternion(); this._sx = new T.Vector3(1, 0, 0);
    // a point in her right hand, for the kite string
    m.updateMatrixWorld(true); const arm = m.userData.bones.armR; this.hand = new T.Object3D();
    arm.add(this.hand); this.hand.position.copy(arm.worldToLocal(m.localToWorld(new T.Vector3(...m.userData.anchors.handR).setZ(0.12))));
    this.act = 'idle'; this.at = 0; this.step = 0; this.hero = null; this.speed = 0; this.mood = '';
    // the sledge waits by the washing line
    this.sl = new T.Group(); const sb = part('prop_weather_sledge', 'prop_weather_sledge', { thick: 0, snow: 0, ink: 0.02 }); this.sl.add(sb); this.sl.scale.setScalar(0.92); root.add(this.sl); this.slU = 0; this.placeSledge(0);
    // the penguin
    const p = this.p = makeAnimal('penguin'); p.scale.setScalar(0.62); p.userData.baseScale = 0.62; this.pS = [4.05, 0.32]; p.position.set(this.pS[0], hill(...this.pS), this.pS[1]); p.rotation.y = 0.25; root.add(p); this.swim = 0; this.swimT = 0;
    // Pip looks on beside the house
    const pip = lesson.pip; pip.scale.setScalar(0.5); pip.userData.baseScale = 0.5; pip.position.set(-5.15, hill(-5.15, 0.35), 0.35); pip.rotation.y = 0.5;
    world.solids.push((x, z) => { const q = m.position; const b = this.brolly; if (b && this.bk > 0.9) { const u = this._bt.u, d = 1 - ((x - b.position.x - u.x * 1.6 + 0.1) / 1.0) ** 2 - ((z - b.position.z - u.z * 1.6) / 1.0) ** 2; if (d > 0) return b.position.y + 1.42 + 0.6 * Math.sqrt(d); } const d = 1 - ((x - q.x) / 0.62) ** 2 - ((z - q.z) / 0.5) ** 2; return d > 0 ? q.y + 1.55 + 0.5 * Math.sqrt(d) : -9; });
    world.solids.push((x, z) => { const q = p.position, d = 1 - ((x - q.x) / 0.4) ** 2 - ((z - q.z) / 0.35) ** 2; return d > 0 ? q.y + 1.0 + 0.3 * Math.sqrt(d) : -9; });
  }
  floor(x, z) { return hill(x, z) + 0.055 * cover.at('snow', x); }
  face(e) { if (this.mood !== e) { this.mood = e; setFace(this.m.userData.face, e); } }

  // ---------- what she plays ----------
  // idle | puddle | kite | flake | sledge | cold | hot | sunny | thirsty
  play(name) {
    if (this.act === name) { this.next = null; return; }
    if (this.act === 'sledge' && this.step > 0 && this.step < 5) { this.next = name; return; } // off the sledge first
    this.next = null;
    if (this.act === 'sledge') { this.sitWant = 0; }
    if (this.act === 'sledge') this.f0 = null; this.act = name; this.at = 0; this.step = 0; this.n = 0;
    this.W.kHold = name === 'kite' ? 0.9 : 0; if (name === 'kite') this.W.holder = this.hand; // (once she has the string she keeps it)
  }
  shiver(t, w) { w.fwd = 1.15; w.up = -0.12; w.bx = 0; w.byaw = Math.sin(t * 30) * 0.035; w.hx = 0.14; w.k = -0.05; this.face('sad'); }
  // walk toward (x, z); true when there
  go(x, z, dt, speed = 2.3, then = 0.12) {
    const p = this.m.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    const want = d < 0.03 ? 0 : Math.min(speed, d * 4.5 + 0.12); this.speed += (want - this.speed) * Math.min(1, dt * 9);
    if (d < 0.03) { this.turnTo(then, dt); return true; }
    const s = Math.min(d, this.speed * dt); p.x += (dx / d) * s; p.z += (dz / d) * s;
    if (this.act !== 'sledge' && this.act !== 'sledgewait') this.around(p, x, z);
    this.turnTo(d > 0.25 ? Math.atan2(dx, dz) : then, dt, 7);
    return d < 0.12;
  }
  // round the things standing on the grass, not through them
  around(p, x, z) {
    const W = this.W, f = W.flower.position, k = W.kite.position, s = this.sl.position;
    this.clear(p, x, z, s.x, s.z, 0.92); this.clear(p, x, z, f.x, f.z, 0.72); if (W.kUp < 0.15 && W.kite.visible) this.clear(p, x, z, k.x, k.z, 0.95);
  }
  clear(p, x, z, ox, oz, r) { const dx = p.x - ox, dz = p.z - oz, d = Math.hypot(dx, dz); if (d >= r || d < 1e-3 || Math.hypot(x - ox, z - oz) < r) return; const k = (r - d) * 0.35 / d; p.x += dx * k - dz * k * 0.6; p.z += dz * k + dx * k * 0.6; }
  turnTo(a, dt, k = 6) { const m = this.m; let d = a - m.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); m.rotation.y += d * Math.min(1, dt * k); }

  update(dt, t) {
    const m = this.m, w = this.want, W = this.W; this.at += dt;
    for (const k of KEYS) w[k] = 0;
    this.jy = 0; let base = true;
    
    switch (this.act) {
      case 'puddle': this.puddles(dt, t, w); break;
      case 'kite': {
        this.go(1.25, 0.75, dt, 2.3, 0.35); const pull = Math.sin(t * 2.2) * 0.06;
        w.upR = 1.75 + pull; w.hx = -0.26; w.hy = 0.22; w.bz = -0.05 - pull * 0.5; w.upL = 0.35 + pull; this.face('joy'); break;
      }
      case 'flake': this.flake(dt, t, w); break;
      case 'sledge': base = this.sledge(dt, t, w); break;
      case 'cold': this.go(HOME[0], HOME[1], dt); this.shiver(t, w); break;
      case 'hot': this.go(HOME[0], HOME[1], dt); w.hx = 0.1 + Math.sin(t * 2.3) * 0.04; w.hz = Math.sin(t * 1.6) * 0.10; w.k = -0.045 + Math.sin(t * 2.3) * 0.015; w.upL = 0.9 + Math.sin(t * 9) * 0.16; this.face('sleepy'); break;
      case 'wet': this.go(HOME[0], HOME[1], dt); w.up = 2.1; w.hx = 0.16; w.k = -0.06; w.byaw = Math.sin(t * 9) * 0.05; this.face('sad'); break;
      case 'blown': this.go(HOME[0], HOME[1], dt); w.bz = -clamp(W.wind, -1, 1) * 0.16; w.up = 0.55 + Math.sin(t * 7) * 0.12; this.face('surprise'); break;
      case 'sunny': { this.go(HOME[0], HOME[1], dt); const b = Math.sin(t * 5.2); w.bz = b * 0.07; w.hz = -b * 0.08; w.up = 0.55 + 0.25 * Math.sin(t * 5.2 + 1); w.by = Math.abs(b) * 0.05; this.face('joy'); break; }
      case 'sledgewait': base = this.sledgeWait(dt, t, w); break;
      default: this.go(HOME[0], HOME[1], dt); this.face(this.said || 'happy');
    }
    if (this.brolly) { w.upR = 1.45 - w.up; w.fwd = 0; } // holding the umbrella up, whatever else she does
    if (this.nope > 0) { this.nope -= dt / 0.9; w.hy = Math.sin(this.nope * Math.PI * 4) * 0.42; }
    if (this.pull > 0) { this.pull -= dt / 0.7; const e = Math.sin(clamp(this.pull, 0, 1) * Math.PI); w.k -= 0.07 * e; w.up += 0.8 * e; }
    if (this.act !== 'flake' && this.hero) this.hero.visible = false;
    if (this.act !== 'sledge' && this.act !== 'sledgewait') this.sitWant = 0;
    this.sit += (this.sitWant - this.sit) * Math.min(1, dt * 9);
    if (base) m.position.y += (this.floor(m.position.x, m.position.z) + this.jy - m.position.y) * (this.jy ? 1 : Math.min(1, dt * 22));
    const P = m.userData.pose, e = Math.min(1, dt * 9); if (!m.userData.poking) for (const k of KEYS) P[k] += (w[k] - P[k]) * (k === 'byaw' ? 1 : e);
    const B = m.userData.bones; B.legL.rotation.x = this.legX(B.legL, this.sit); B.legR.rotation.x = this.legX(B.legR, this.sit);
    // the end of her scarf swings a little, never into her tummy; seated, it rides out over her lap
    for (const c of this.scarfT) { c.s.b.quaternion.copy(c.q0).premultiply(this._sq.setFromAxisAngle(this._sx, lerp(-0.08, c.a, this.sit))); c.s.max = lerp(0.16, 0.08, Math.min(1, this.sit * 1.6)); }
    this.track(); this.penguin(dt, t);
  }
  legX(b, k) { const r = b.userData.rx0 ?? (b.userData.rx0 = b.rotation.x); return r - 1.32 * k; }

  // hop, hop, SPLASH, over and over, from one side of the puddle to the other
  puddles(dt, t, w) {
    const b = BEDS.puddle, W = this.W, m = this.m, o = this.L.level === 2 ? 0.5 : 0, spots = [[b.x + 0.55 + o, b.z - 0.1], [b.x - 0.5 + o * 1.3, b.z + 0.05]]; // (Level 3: over on her side of it, clear of the next things)
    if (this.step === 0) { this.face('happy'); w.up = 0.3; if (this.go(b.x + 0.75 + o, b.z - 0.62, dt, 2.9, -0.4)) { this.step = 1; this.jt = -0.15; this.from = [m.position.x, m.position.z]; this.to = spots[0]; } return; }
    this.jt += dt / 0.62;
    const p = clamp(this.jt, 0, 1);
    if (this.jt < 0) { w.k = -0.12 * sm(-0.35, 0, this.jt); w.up = 0.2; this.turnTo(0.1, dt); return; }
    m.position.x = lerp(this.from[0], this.to[0], p); m.position.z = lerp(this.from[1], this.to[1], p);
    this.jy = 4 * p * (1 - p) * 0.62; w.up = 0.4 + 1.1 * Math.sin(p * Math.PI); this.turnTo(0.1, dt); this.face('joy');
    if (this.jt >= 1) {
      this.jy = 0; this.n++; const wet = W.puddle.full > 0.25;
      if (wet) { W.puddle.stir = 1.2; for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; W.rainFx.splash(m.position.x + Math.cos(a) * 0.5, b.y + W.puddle.level, m.position.z + Math.sin(a) * 0.3, 1.9 + (i % 3) * 0.5); } if (this.n <= 3 || this.n % 3 === 0) wsound.plop(); }
      this.from = this.to; this.to = spots[this.n % 2]; this.jt = this.n % 3 === 0 ? -1.6 : -0.22;
    }
  }
  // head back, mouth open: one big flake comes down onto the tongue
  flake(dt, t, w) {
    const m = this.m; this.go(HOME[0], HOME[1], dt, 2.3, 0);
    if (!this.hero) { const g = this.W.snowFx.im.geometry; this.hero = new T.Mesh(g, this.W.snowFx.im.material); this.hero.scale.setScalar(1.35); this.hero.visible = false; this.L.root.add(this.hero); this._mo = new T.Vector3(); }
    const h = this.hero, T0 = 1.35, p = clamp((this.at - 0.25) / T0, 0, 1);
    const mo = this._mo.set(m.position.x, m.position.y + 1.62 * S, m.position.z + 0.66 * S);
    if (this.step === 0) {
      w.hx = -0.40; w.up = 0.45; this.face('yawn'); h.visible = p > 0; h.scale.setScalar(1.35 * sm(0, 0.15, p) * (1 - 0.5 * sm(0.9, 1, p)));
      h.position.set(mo.x + Math.sin(p * 7) * 0.28 * (1 - p), mo.y + (1 - p) * 1.75 + 0.04, mo.z + 0.12); h.rotation.z = p * 5;
      if (p >= 1) { this.step = 1; this.at = 0; h.visible = false; wsound.sip(); }
    } else { this.face('joy'); w.hx = 0.03; w.k = 0.04 * Math.sin(this.at * 12) * Math.exp(-this.at * 3); w.up = 0.7 * Math.exp(-this.at * 1.6); if (this.at > 2.4 && this.loop) { this.step = 0; this.at = 0; } if (this.at > 0.75 && this.thenSledge) { this.thenSledge = false; this.play('sledge'); } }
  }

  // ---------- the sledge ----------
  slidePos(u, out) { const n = SLIDE.length - 1, f = clamp(u, 0, 0.9999) * n, i = f | 0, k = f - i, P = (j) => SLIDE[clamp(j, 0, n)], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2); for (const q of [0, 1]) out[q] = 0.5 * (2 * b[q] + (c[q] - a[q]) * k + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * k * k + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * k * k * k); return out; }
  placeSledge(u) {
    const a = this._a || (this._a = [0, 0]), b = this._b || (this._b = [0, 0]); this.slidePos(u, a); this.slidePos(Math.min(1, u + 0.03), b); const c = u > 0.96 ? (this.slidePos(u - 0.03, b), [a[0] - b[0], a[1] - b[1]]) : [b[0] - a[0], b[1] - a[1]];
    this.sl.position.set(a[0], this.floor(a[0], a[1]) + 0.005, a[1]); this.sl.rotation.y = Math.atan2(c[0], c[1]);
  }
  // the marks its runners leave in the snow, as far as it has come
  track() {
    const W = this.W; if (this.slU > (this.trU || 0)) { this.trU = this.slU; W.track.value = this.slU; W.trackA.value = 1; }
    if (this.slU === 0 && this.act === 'sledge' && this.step === 2) { this.trU = 0; W.track.value = 0; }
  }
  mountY() { return this.sl.position.y + (0.41 * 0.92 - 0.30 * S); }
  // on the sledge, looking hopeful: there is nothing to slide on yet
  sledgeWait(dt, t, w) {
    const s = this.sl;
    if (this.step === 0) { this.face('happy'); if (this.go(s.position.x + 0.85, s.position.z + 0.15, dt, 2.6, s.rotation.y)) { this.step = 1; this.at = 0; this.f0 = this.m.position.clone(); } return true; }
    this.board(dt, w); w.bx = 0.10 + Math.sin(t * 3) * 0.07; w.fwd = 0.7; this.face('calm'); return false;
  }
  board(dt, w) { // a hop up onto the seat
    const s = this.sl, m = this.m, p = clamp(this.at / 0.5, 0, 1); this.sitWant = p > 0.35 ? 1 : 0;
    m.position.set(lerp(this.f0.x, s.position.x, p), lerp(this.f0.y, this.mountY(), p) + 4 * p * (1 - p) * 0.35, lerp(this.f0.z, s.position.z, p)); this.turnTo(s.rotation.y, dt, 14); return p >= 1;
  }
  sledge(dt, t, w) {
    const s = this.sl, m = this.m;
    if (this.step === 0) { // walk to it (or is she sitting on it already?)
      this.face('joy'); if (this.sit > 0.7 && this.slU < 0.1) { this.step = 2; this.at = 0; return false; }
      if (this.slU > 0.2) { this.slidePos(this.slU, this._a); if (this.go(this._a[0] + 0.95, this._a[1] - 0.2, dt, 2.9, s.rotation.y)) this.step = 5; return true; } // it is still at the bottom: fetch it
      if (this.go(s.position.x + 0.85, s.position.z + 0.15, dt, 2.9, s.rotation.y)) { this.step = 1; this.at = 0; this.f0 = m.position.clone(); } return true;
    }
    if (this.step === 1) { if (this.board(dt, w)) { this.step = 2; this.at = 0; } w.fwd = 0.7; return false; }
    if (this.step === 2) { // whee
      const p = clamp((this.at - 0.25) / 1.9, 0, 1); if (p > 0 && !this.whee) { this.whee = true; wsound.slide(1.8); }
      this.slU = Ease.inOut(p); this.placeSledge(this.slU); m.position.set(s.position.x, this.mountY(), s.position.z); m.rotation.y = s.rotation.y; this.sitWant = 1; this.face('joy');
      w.up = p > 0.08 && p < 1 ? 1.7 : 0.5; w.fwd = p <= 0.08 ? 0.7 : 0; w.bx = p < 0.5 ? -0.16 : 0.05; if (p >= 1) { this.whee = false; this.step = 3; this.at = 0; } return false;
    }
    if (this.step === 3) { m.position.set(s.position.x, this.mountY(), s.position.z); this.sitWant = 1; w.up = 0.6 + 0.4 * Math.sin(t * 6); w.k = 0.02 * Math.sin(t * 6); if (this.next === 'cold') this.shiver(t, w); if (this.at > (this.next ? 0.3 : 1.7)) { this.step = 4; this.at = 0; this.sitWant = 0; this.f0 = m.position.clone(); } return false; }
    if (this.step === 4) { // off, and round to the front of it
      const p = clamp(this.at / 0.45, 0, 1); this.f0 ||= m.position.clone(); this.sitWant = 0; if (this.next === 'cold') this.shiver(t, w);
      const tx = s.position.x + 0.95, tz = s.position.z - 0.2; m.position.set(lerp(this.f0.x, tx, p), lerp(this.f0.y, this.floor(tx, tz), p) + 4 * p * (1 - p) * 0.3, lerp(this.f0.z, tz, p));
      if (p >= 1) { this.step = 5; this.at = 0; if (this.next) this.play(this.next); } return false;
    }
    // back up the hill, the sledge sliding along beside her
    const u = Math.max(0, this.slU - dt * 0.30); this.slU = u; const a = this._c || (this._c = [0, 0]); this.slidePos(u, a);
    this.sl.position.set(a[0], this.floor(a[0], a[1]) + 0.005, a[1]); w.upL = 0.25; w.fwd = 0.15; this.face('happy');
    this.go(a[0] + 0.95, a[1] - 0.2, dt, 2.6, s.rotation.y); if (u <= 0) { this.step = 0; this.f0 = null; } return true;
  }

  // ---------- clothes ----------
  // The real garment flies from `from` to where it is worn, then she is wearing it.
  // (fit: a prop whose origin is not the garment's: { k: its scale when worn, y: how high in it the part round her neck is }: it comes up to her chin, then she has it on)
  async wear(name, from = null, prop = null, fit = null) {
    const m = this.m, layer = LAYER[name], s = this.L.s; if (!layer || m.userData.layers[layer]?.mesh.visible) return;
    const g = prop || garmentProp('monkey', layer); if (!g) return; const worn = garmentProp('monkey', layer); if (name === 'scarf' && !prop) scarfPaint(g);
    const inner = worn.children[0].position, rest = fit ? new T.Vector3(0, 1.13, 0.5) : new T.Vector3(-inner.x, -inner.y, -inner.z), k1 = fit ? fit.k : S;
    const P0 = from ? from.clone() : m.localToWorld(new T.Vector3(0.9, 0.7, 0.75)), k0 = prop ? prop.scale.x : 0.25, a = new T.Vector3(), r0 = g.rotation.clone();
    if (!prop) this.L.root.add(g); g.position.copy(P0); g.scale.setScalar(k0); this.pull = 1;
    await s.anim(0.55, (e) => { a.copy(rest); m.localToWorld(a); if (fit) a.y -= fit.y * k1; g.position.lerpVectors(P0, a, e); g.position.y += Math.sin(e * Math.PI) * 0.55; g.position.z += Math.sin(e * Math.PI) * 0.5; g.scale.setScalar(lerp(k0, k1, e)); g.rotation.set(r0.x * (1 - e), lerp(r0.y, m.rotation.y, e), r0.z * (1 - e)); }, Ease.inOut);
    this.L.root.remove(g); m.userData.wear(layer, true); wsound.pat();
  }
  // and off again the same way: it hops off her side and is gone (nothing blinks out)
  async off(name) {
    const g = this.lift(name); if (!g) return;
    const m = this.m, a = g.position.clone(), k0 = g.scale.x, b = m.localToWorld(new T.Vector3(0.95, name === 'wellies' ? 0.5 : 1.5, 0.9));
    await this.L.s.anim(0.42, (e) => { g.position.lerpVectors(a, b, e); g.position.y += Math.sin(e * Math.PI) * 0.35; g.scale.setScalar(k0 * Math.max(0.01, 1 - e * e)); }, Ease.inOut); this.L.root.remove(g);
  }
  // the garment she is wearing, as a loose thing in the same place (null if she is not wearing it)
  lift(name) {
    const m = this.m, layer = LAYER[name]; if (!m.userData.layers[layer]?.mesh.visible) return null;
    const g = garmentProp('monkey', layer), p = g.children[0].position; if (name === 'scarf') scarfPaint(g);
    this.L.root.add(g); g.position.copy(m.localToWorld(new T.Vector3(-p.x, -p.y, -p.z))); g.scale.setScalar(S); g.rotation.y = m.rotation.y; m.userData.wear(layer, false); return g;
  }
  // take something off and lay it by the house, where it stays
  async stow(name, spot, obj = null) {
    const g = obj || this.lift(name); if (!g) return; if (obj) this.L.root.attach(g);
    const a = g.position.clone(), q0 = g.quaternion.clone(), q1 = new T.Quaternion().setFromEuler(new T.Euler(spot.rx || 0, spot.ry || 0, spot.rz || 0)), k0 = g.scale.x, b = new T.Vector3(spot.x, hill(spot.x, spot.z) + (spot.y || 0), spot.z);
    await this.L.s.anim(0.75, (e) => { g.position.lerpVectors(a, b, e); g.position.y += Math.sin(e ** 0.6 * Math.PI) * (spot.arc ?? 2.1); g.quaternion.slerpQuaternions(q0, q1, e); g.scale.setScalar(lerp(k0, spot.s || 0.62, e)); }, Ease.inOut);
    return g;
  }
  // the umbrella goes to her hand and stays there: its handle is put in the posed hand just before each frame is drawn
  async takeBrolly(obj) {
    this.L.root.attach(obj); this.brolly = obj; this.bk = 0; this.b0 = { p: obj.position.clone(), q: obj.quaternion.clone(), k: obj.scale.x }; this.pull = 1;
    await this.L.s.anim(0.6, (e) => { this.bk = e; }, Ease.inOut); wsound.pat();
  }
  holdBrolly() {
    const o = this.brolly; if (!o) return;
    const t = this._bt || (this._bt = { p: new T.Vector3(), q: new T.Quaternion(), e: new T.Euler(), u: new T.Vector3() }), e = this.bk, a = this.b0, K = 1.6;
    this.hand.updateWorldMatrix(true, false); this.hand.getWorldPosition(t.p); t.q.copy(this.m.quaternion).multiply(o.userData.tq || (o.userData.tq = new T.Quaternion().setFromEuler(new T.Euler(-0.08, 0, -0.06))));
    t.p.addScaledVector(t.u.set(0, 1, 0).applyQuaternion(t.q), -0.42 * 0.62 * K); // where on the handle she holds it
    o.position.lerpVectors(a.p, t.p, e); o.position.y += Math.sin(e * Math.PI) * 0.5; o.quaternion.slerpQuaternions(a.q, t.q, e); o.scale.setScalar(lerp(a.k, K, e));
  }

  // ---------- the penguin: on the bank, or round and round in the pond ----------
  penguin(dt, t) {
    const p = this.p, W = this.W.pond, b = BEDS.pond, ice = cover.at('snow', b.x) > 0.55, wants = W.full > 0.72 && !ice ? 1 : W.full < 0.5 || ice ? 0 : this.swimW || 0;
    if (wants !== (this.swimW || 0)) { this.swimW = wants; this.sw0 = p.position.clone(); this.swT = 0; if (wants) this.swA = Math.PI * 1.5; }
    const F = p.userData.face, mood = W.full < 0.2 && this.pondSad ? 'sad' : this.swimW ? 'joy' : 'happy'; if (this.pMood !== mood) { this.pMood = mood; setFace(F, mood); }
    if (this.swT < 1) {
      this.swT = Math.min(1, this.swT + dt / 0.75); const q = this.swT, to = this.swimW ? [b.x - 0.1, b.y + W.level - 0.30, b.z - 0.12] : [this.pS[0], hill(...this.pS), this.pS[1]];
      p.position.set(lerp(this.sw0.x, to[0], q), lerp(this.sw0.y, to[1], q) + 4 * q * (1 - q) * 0.55, lerp(this.sw0.z, to[2], q));
      if (q >= 1 && this.swimW) { W.stir = 1.1; for (let i = 0; i < 7; i++) this.W.rainFx.splash(p.position.x + Math.cos(i * 0.9) * 0.42, b.y + W.level, p.position.z + Math.sin(i * 0.9) * 0.3, 1.8); wsound.plop(); this.swimT = 0; }
      return;
    }
    if (this.swimW) { // paddling in a slow round
      this.swimT += dt; const a = this.swimT * 0.7, g = sm(0, 1.5, this.swimT), x = b.x - 0.1 + Math.sin(a) * 0.62 * g, z = b.z - 0.12 + (1 - Math.cos(a)) * 0.13 * g; p.position.set(x, b.y + W.level - 0.30 + Math.sin(t * 2.4) * 0.02, z); p.rotation.y += (Math.cos(a) * 0.75 * g - p.rotation.y) * Math.min(1, dt * 3); p.rotation.z = Math.sin(t * 2.4) * 0.05; W.stir = Math.max(W.stir, 0.25);
    } else { p.position.y = this.floor(p.position.x, p.position.z); p.rotation.z *= 1 - Math.min(1, dt * 6); p.rotation.y += (0.1 - p.rotation.y) * Math.min(1, dt * 4); }
  }
}
export { propModel };
