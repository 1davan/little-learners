// Penguin shop: the customers. They walk in, take their bag, use the first thing in it at once, and go and sit in the
// cosy corner with it. Everything a friend keeps is attached to the friend, so it walks, hops and sways along.
import * as T from '../three.js';
import { makeAnimal, setFace, hop } from '../engine/actors.js';
import { Ease } from '../engine/tween.js';
import { sfx } from '../engine/audio.js';
import { fx } from '../engine/fx.js';
import { snd } from './shop-sound.js';
import { CT, CORNER_X, CUSTOMER, SEATS } from './shop-stage.js';

export const K = 0.85;                                   // customers' scale
const V = (x, y, z) => new T.Vector3(x, y, z);
const _p = new T.Vector3(), _q = new T.Quaternion(), _e = new T.Euler();
// Where things go on each friend, in the friend's own units (feet at 0, facing +z).
//   hold: a thing held against the tummy: [y of its middle, z of its back]; arm: how far the arms come forward / in
//   hat: [y of its rim, z, tilt, size]; bag: where the bag stands, [x, z] (never on the counter's side)
const FIT = {
  polarbear: { hold: [1.12, 0.74], arm: [0.95, 0.2] },
  bear: { hold: [1.05, 0.7], arm: [0.95, 0.2] },
  seal: { hold: [0.98, 0.98], arm: [0.7, 0.1], hat: [1.34, 0.08, -0.1, 1.3], bag: [-1.0, 1.15] },
  fox: { hold: [1.02, 0.66], arm: [0.95, 0.2] },
  owl: { hold: [1.0, 0.78], arm: [0.8, 0.15] },
  bunny: { hold: [0.95, 0.66], arm: [0.95, 0.2] },
  cat: { hold: [1.0, 0.66], arm: [0.95, 0.2] },
};
const BAG_K = 0.6;                                      // the bag's size by the friend's foot

export class Friend {
  constructor(L, kind, i) {
    this.L = L; this.s = L.s; this.kind = kind; this.i = i; this.fit = FIT[kind] || FIT.bear;
    const g = (this.g = makeAnimal(kind));
    g.scale.setScalar(K); g.userData.baseScale = K;
    g.position.set(-7.6, 0, 2.3); g.rotation.y = 0.9; g.visible = false;
    L.root.add(g);
    this.path = null; this.item = null; this.bag = null; this.state = 'away';
    this.arms = g.userData.arms || g.userData.wings || null;
    this.armK = 0;
    this.rest = this.arms ? this.arms.map((a) => a.quaternion.clone()) : [];
    this.seat = V(SEATS[i][0], 0, SEATS[i][1]);
    const [bx, bz] = this.fit.bag || [-1.02, 0.95]; this.bagAt = V(bx, 0, bz);
  }
  // Every point of the friend's skin, once, in the friend's own units: used to keep things in front of the snout.
  skin() {
    if (this.pts) return this.pts;
    const g = this.g, out = [], v = V(0, 0, 0);
    g.updateMatrixWorld(true);
    g.traverse((o) => {
      if (!o.isMesh || o.userData.outline || !o.geometry.attributes.position) return;
      if (o.skeleton) o.skeleton.update();
      for (let i = 0, n = o.geometry.attributes.position.count; i < n; i++) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); g.worldToLocal(v); if (Math.abs(v.x) < 0.75 && v.z > 0) out.push(v.x, v.y, v.z); }
    });
    return (this.pts = new Float32Array(out));
  }
  // How far forward a roundish thing (half sizes w, h, d) must be, at x, y, to just touch the friend without going in.
  clear(x, y, w, h, d) {
    const P = this.skin(); let z = 0;
    for (let i = 0; i < P.length; i += 3) { const a = Math.abs(P[i] - x) / w, b = Math.abs(P[i + 1] - y) / h, q = 1 - Math.pow(a, 2.4) - Math.pow(b, 2.4); if (q > 0) z = Math.max(z, P[i + 2] + d * Math.sqrt(q)); }
    return z + 0.04;
  }
  // where a snack is held to be bitten: just below the mouth and a little to one side, so the face stays in view
  biteAt(o, k) {
    const u = o.userData, m = this.g.worldToLocal(this.mouth()), w = (u.hw * k) / K, h = (u.hh * k) / K, x = m.x - w * 0.3, y = m.y - h * 0.9;
    return V(x, y, this.clear(x, y, w, h, (u.hd * k) / K));
  }
  // ---- walking: along way points at an even pace, turning smoothly, and turning back to us on arrival
  walk(pts, { speed = 2.5, face = 0 } = {}) {
    return new Promise((res) => { this.path = { pts: pts.map((p) => p.clone()), speed, face, v: 0, res }; });
  }
  update(dt) {
    const g = this.g, P = this.path;
    if (P) {
      const to = P.pts[0];
      _p.set(to.x - g.position.x, 0, to.z - g.position.z);
      const d = _p.length();
      let left = d; for (let i = 1; i < P.pts.length; i++) left += P.pts[i].distanceTo(P.pts[i - 1]);
      P.v = Math.min(P.v + dt * 7, P.speed, 0.35 + left * 2.6);
      const step = Math.min(d, P.v * dt);
      if (d > 0.001) g.position.addScaledVector(_p, step / d);
      if (d - step < (P.pts.length > 1 ? 0.35 : 0.01)) { P.pts.shift(); if (!P.pts.length) { this.path = null; this.face = P.face; P.res(true); } }
      if (d > 0.12) this.turn(Math.atan2(_p.x, _p.z), dt, 7);
    } else if (this.face !== undefined) this.turn(this.face, dt, 6);
    // the bag is lifted a little while they walk
    if (this.bag && this.bag.parent === g) { const up = P ? 0.22 : 0; this.bag.position.y += (up - this.bag.position.y) * Math.min(1, dt * 7); }
  }
  turn(a, dt, w) { const g = this.g; let d = a - g.rotation.y; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; g.rotation.y += d * Math.min(1, dt * w); }
  arrive() {
    this.g.visible = true; this.state = 'in';
    return this.walk([CUSTOMER], { speed: 3.1, face: 0.42 }).then(() => { this.state = 'here'; });
  }
  leave() {
    this.state = 'going';
    // round behind whoever is coming in, then along the front or the back of the rug
    const dx = this.seat.x - CORNER_X;
    return this.walk([V(-5.3, 0, -0.9), V(-7.2, 0, this.seat.z > 0 ? -0.2 : -0.9), this.seat], { speed: 2.7, face: -0.06 * dx }).then(() => { this.state = 'seated'; });
  }
  // ---- arms: brought forward round whatever is held
  reach(k, dur = 0.3) {
    if (!this.arms) return Promise.resolve();
    const k0 = this.armK, [f, inn] = this.fit.arm, tok = (this.armTok = {});
    return this.s.anim(dur, (e) => {
      if (this.armTok !== tok) return;
      this.armK = k0 + (k - k0) * e;
      this.arms.forEach((a, i) => { a.quaternion.copy(this.rest[i]).premultiply(_q.setFromEuler(_e.set(-f * this.armK, 0, (i ? 1 : -1) * -inn * this.armK, 'YXZ'))); });
    }, Ease.inOut);
  }
  at(x, y, z) { return this.g.localToWorld(V(x, y, z)); }                 // a point on the friend, in the world
  mouth() { const f = this.g.userData.face; const p = f ? f.localToWorld(V(0, -0.16, 0.0)) : this.at(0, 1.7, 0.7); return p; }

  // ---- the bag is hers to give; the friend takes it from here on
  async take(bag, goods) {
    const s = this.s, g = this.g;
    this.bag = bag;
    setFace(g.userData.face, 'joy');
    g.attach(bag);
    // first across, above the counter's top and in front of the tummy, then down to the floor on the clear side
    const p0 = bag.position.clone(), k0 = bag.scale.x, k1 = BAG_K / K, y0 = bag.rotation.y, at = this.bagAt;
    const hi = Math.max(p0.y, (CT + 0.12) / K), cut = p0.y < 0.7 ? 0 : 0.5, out = Math.max(p0.z, 1.35);
    const down = s.anim(0.46, (_, p) => {
      const q = cut ? Ease.inOut(Math.min(1, p / 0.62)) : Ease.inOut(p), d = cut ? Ease.inOut(Math.max(0, (p - 0.4) / 0.6)) : q;
      bag.position.x = p0.x + (at.x - p0.x) * q;
      bag.position.z = p0.z + (out - p0.z) * Math.min(1, q * 2) + (at.z - out) * Math.max(0, q * 2 - 1);
      bag.position.y = cut ? (p0.y + (hi - p0.y) * Math.min(1, p / 0.25)) * (1 - d) : p0.y * (1 - q) + Math.sin(p * Math.PI) * 0.16;
      bag.scale.setScalar(k0 + (k1 - k0) * q); bag.rotation.set(0, y0 * (1 - q) + 0.12 * q, 0);
    });
    this.reach(0.5, 0.35);
    await down;
    snd.rustle(0.7);
    await this.use(goods);
  }
  // the first thing comes up out of the bag and is used straight away; the rest stays in the bag
  async use(goods) {
    const s = this.s, g = this.g, o = goods[0], u = o.userData;
    this.item = o; this.goods = goods;
    const k = Math.min(0.68, 0.42 / u.hw, 0.4 / u.hh);
    this.k = k;
    g.add(o); o.visible = true; o.rotation.set(0, 0, 0); u.turn.rotation.set(0, 0, 0); u.turn.scale.setScalar(1);
    const small = Math.min(k, 0.4 / (2 * u.hd), 0.64 / (2 * u.hw)) / K;            // it fits through the bag's mouth
    const at = this.bagAt, from = V(at.x, 0.12 + u.hh * small, at.z), over = V(at.x, 1.18 + u.hh * small, at.z);
    o.scale.setScalar(small);
    const kind = u.good.use, hold = this.holdAtK(o, k);
    const face = g.userData.face;
    await s.anim(0.26, (e) => { o.position.lerpVectors(from, over, e); }, Ease.out);
    if (kind !== 'bite') this.reach(kind === 'wear' ? 0.9 : 1, 0.3);
    if (kind === 'wear') return this.wear(o, over, small);
    const go = (a, b, dur, arc = 0, k0 = null, k1 = null) => s.anim(dur, (e, p) => { o.position.lerpVectors(a, b, e); o.position.y += Math.sin(p * Math.PI) * arc; if (k0 !== null) o.scale.setScalar(k0 + (k1 - k0) * e); }, Ease.inOut);
    if (kind === 'bite') {
      const near = this.biteAt(o, k);
      this.reach(1.35, 0.34);
      await go(over, near, 0.34, 0.05, small, k / K);
      sfx.crunch(); this.crumbs(near); this.bitten(o);
      await s.anim(0.3, (_, p) => { o.position.y = near.y + Math.sin(p * Math.PI) * 0.04; });
      this.reach(1, 0.34);
      if (g.userData.talk) g.userData.talk(0.7);
      await go(near, hold, 0.34);
    } else if (kind === 'toss') {
      await go(over, hold, 0.3, 0.05, small, k / K);
      await this.toss();
    } else {
      await go(over, hold, 0.36, 0.05, small, k / K);
      if (kind === 'hug') { fx.float(this.at(0.75, 2.3, 0.6), '♥', { color: '#ff7a9a', size: 6 }); this.rock(); }
    }
    o.position.copy(hold); o.scale.setScalar(k / K); o.rotation.set(0, 0, 0);
    if (face) setFace(face, 'happy');
  }
  holdAtK(o, k) { const [y, z] = this.fit.hold; return V(0, y, z + (o.userData.hd * k) / K); }
  rock() { const g = this.g; return this.s.anim(0.9, (_, p) => { g.rotation.z = Math.sin(p * Math.PI * 4) * 0.055 * Math.sin(p * Math.PI); }).then(() => { g.rotation.z = 0; }); }
  toss() {
    const o = this.item, u = o.userData, k = o.scale.x, p0 = o.position.clone(), t = u.turn, top = p0.y + 0.95;
    let out = 0.1; for (let y = p0.y; y <= top; y += 0.19) out = Math.max(out, this.clear(0, y, u.hw * k, u.hh * k, u.hd * k) - p0.z);
    return this.s.anim(0.72, (_, p) => { o.position.y = p0.y + 4 * p * (1 - p) * 0.95; o.position.z = p0.z + Math.min(1, Math.sin(p * Math.PI) * 1.8) * out; t.rotation.z = -Ease.inOut(p) * Math.PI * 2; }).then(() => { o.position.copy(p0); t.rotation.z = 0; sfx.pup(); });
  }
  async wear(o, from, k0) {
    const g = this.g, u = o.userData, [y, z, tilt, size] = this.fit.hat, k1 = size / K, at = V(0, y + u.hh * k1, z);
    const up = V(at.x, at.y + 0.55, at.z + 0.25);
    await this.s.anim(0.34, (e, p) => { o.position.lerpVectors(from, up, e); o.position.z += Math.sin(p * Math.PI) * 0.35; o.scale.setScalar(k0 + (k1 - k0) * e); }, Ease.inOut);
    await this.s.anim(0.24, (e) => { o.position.lerpVectors(up, at, e); o.rotation.x = tilt * e; }, Ease.in);
    sfx.pup();
    g.userData.head.attach(o);
    this.reach(0.25, 0.3);
    const z0 = o.scale.clone();
    this.s.anim(0.3, (_, p) => { const q = Math.sin(p * Math.PI) * (1 - p) * 0.12; o.scale.set(z0.x * (1 + q * 0.5), z0.y * (1 - q), z0.z * (1 + q * 0.5)); }).then(() => o.scale.copy(z0));
  }
  // a real bite out of it: a scoop is left out of the drawing, with the pale inside showing
  bitten(o) {
    const u = o.userData;
    if (u.bite) { u.bite.value.w = Math.min(u.bite.max, u.bite.value.w * 1.18); return; }
    this.L.bite(o);
  }
  crumbs(at) {
    const w = this.g.localToWorld(at.clone()); w.z += 0.25; w.y -= 0.1;
    this.L.crumbs(w);
  }
  // poked in the cosy corner: enjoy it again
  async again() {
    if (this.busy) return; this.busy = true;
    const s = this.s, o = this.item, u = o && o.userData, use = u && u.good.use;
    const f = this.g.userData.face; if (f) setFace(f, 'joy');
    try {
      if (use === 'bite') { const p0 = o.position.clone(), n = this.biteAt(o, o.scale.x * K);
        this.reach(1.35, 0.28); await s.anim(0.28, (e) => o.position.lerpVectors(p0, n, e), Ease.inOut); sfx.crunch(); this.crumbs(n); this.bitten(o); if (this.g.userData.talk) this.g.userData.talk(0.6);
        await s.wait(0.2); this.reach(1, 0.3); await s.anim(0.3, (e) => o.position.lerpVectors(n, p0, e), Ease.inOut);
      } else if (use === 'toss') await this.toss();
      else if (use === 'hug') { fx.float(this.at(0.75, 2.3, 0.6), '♥', { color: '#ff7a9a', size: 6 }); await this.rock(); }
      else { sfx.pup(); await hop(s, this.g, 0.35, 0.4); }
    } finally { this.busy = false; if (f) setFace(f, 'happy'); }
  }
}
