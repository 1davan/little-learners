// Penguin shop: the customers. They walk in, take their bag, use the first thing in it at once, and go and sit in the
// cosy corner with it. Everything a friend keeps is attached to the friend, so it walks, hops and sways along.
import * as T from '../three.js';
import { makeAnimal, setFace, hop } from '../engine/actors.js';
import { Ease } from '../engine/tween.js';
import { sfx } from '../engine/audio.js';
import { fx } from '../engine/fx.js';
import { snd } from './shop-sound.js';
import { CUSTOMER, SEATS } from './shop-stage.js';

export const K = 0.85;                                   // customers' scale
const V = (x, y, z) => new T.Vector3(x, y, z);
const _p = new T.Vector3(), _q = new T.Quaternion(), _e = new T.Euler(), _b = new T.Box3();
// Where things go on each friend, in the friend's own units (feet at 0, facing +z).
//   hold: a thing held against the tummy: [y of its middle, z of its back]; arm: how far the arms come forward / in
//   hat: [y, z, tilt, size]; neck: [y, z, size]
const FIT = {
  polarbear: { hold: [1.12, 0.74], arm: [0.95, 0.2], hat: [2.62, -0.02, -0.08, 1.0], neck: [1.42, 0.05, 1] },
  bear: { hold: [1.05, 0.7], arm: [0.95, 0.2], hat: [2.6, 0, -0.08, 1.0], neck: [1.35, 0.05, 1] },
  seal: { hold: [0.98, 0.98], arm: [0.7, 0.1], hat: [2.0, 0.1, -0.1, 1.0], neck: [1.3, 0.1, 1] },
  fox: { hold: [1.02, 0.66], arm: [0.95, 0.2], hat: [2.2, 0, 0, 0.9], neck: [1.3, 0.05, 1] },
  owl: { hold: [1.0, 0.82], arm: [0.8, 0.15], hat: [2.3, 0, 0, 0.9], neck: [1.3, 0.05, 1] },
  bunny: { hold: [0.95, 0.66], arm: [0.95, 0.2], hat: [2.1, 0, 0, 0.9], neck: [1.2, 0.05, 1] },
  cat: { hold: [1.0, 0.66], arm: [0.95, 0.2], hat: [2.2, 0, 0, 0.9], neck: [1.25, 0.05, 1] },
};
const BAG_K = 0.6, BAG_AT = V(0.86, 0, 0.98);           // the bag by the friend's foot (friend's units, bag scale there)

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
    const z = this.seat.z;
    return this.walk([V(-5.3, 0, -0.9), V(-7.2, 0, z), this.seat], { speed: 2.7, face: this.seat.x < -11 ? 0.18 : this.seat.x > -10 ? -0.16 : 0 }).then(() => { this.state = 'seated'; });
  }
  // ---- arms: brought forward round whatever is held
  reach(k, dur = 0.3) {
    if (!this.arms) return Promise.resolve();
    const k0 = this.armK, [f, inn] = this.fit.arm;
    return this.s.anim(dur, (e) => {
      this.armK = k0 + (k - k0) * e;
      this.arms.forEach((a, i) => { a.quaternion.copy(this.rest[i]).premultiply(_q.setFromEuler(_e.set(-f * this.armK, 0, (i ? 1 : -1) * -inn * this.armK, 'YXZ'))); });
    }, Ease.inOut);
  }
  at(x, y, z) { return this.g.localToWorld(V(x, y, z)); }                 // a point on the friend, in the world
  mouth() { const f = this.g.userData.face; const p = f ? f.localToWorld(V(0, -0.16, 0.0)) : this.at(0, 1.7, 0.7); return p; }
  holdAt(o) { const [y, z] = this.fit.hold; return V(0, y, z + (o.userData.hd * o.scale.x) / K); }

  // ---- the bag is hers to give; the friend takes it from here on
  async take(bag, goods) {
    const s = this.s, g = this.g;
    this.bag = bag;
    setFace(g.userData.face, 'joy');
    g.attach(bag);
    const p0 = bag.position.clone(), k0 = bag.scale.x, k1 = BAG_K / K, y0 = bag.rotation.y;
    const down = s.anim(0.42, (e, p) => { bag.position.lerpVectors(p0, BAG_AT, e); bag.position.y += Math.sin(p * Math.PI) * 0.16; bag.scale.setScalar(k0 + (k1 - k0) * e); bag.rotation.set(0, y0 * (1 - e) - 0.2 * e, 0); }, Ease.inOut);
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
    const from = V(BAG_AT.x, 0.12 + u.hh * small, BAG_AT.z), over = V(BAG_AT.x, 1.18 + u.hh * small, BAG_AT.z);
    o.scale.setScalar(small);
    const kind = u.good.use, hold = this.holdAtK(o, k);
    const face = g.userData.face;
    await s.anim(0.26, (e) => { o.position.lerpVectors(from, over, e); }, Ease.out);
    this.reach(kind === 'wear' ? 0.9 : 1, 0.3);
    if (kind === 'wear') return this.wear(o, over, small);
    const go = (a, b, dur, arc = 0, k0 = null, k1 = null) => s.anim(dur, (e, p) => { o.position.lerpVectors(a, b, e); o.position.y += Math.sin(p * Math.PI) * arc; if (k0 !== null) o.scale.setScalar(k0 + (k1 - k0) * e); }, Ease.inOut);
    if (kind === 'bite' || kind === 'drink') {
      const m = g.worldToLocal(this.mouth());
      const near = V(m.x, m.y - (kind === 'drink' ? u.hh * k / K * 0.55 : 0.05), m.z + (u.hd * k) / K * 0.9 + (kind === 'drink' ? 0.2 : 0.04));
      await go(over, near, 0.34, 0.05, small, k / K);
      if (kind === 'drink') { await s.anim(0.5, (_, p) => { o.rotation.x = -0.75 * Math.sin(p * Math.PI) ** 0.7; }); sfx.mmm(); } else {
        sfx.crunch(); this.crumbs(near); this.bitten(o);
        await s.anim(0.34, (_, p) => { o.position.z = near.z - Math.sin(p * Math.PI) * 0.08; });
      }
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
    const o = this.item, p0 = o.position.clone(), t = o.userData.turn;
    return this.s.anim(0.72, (_, p) => { o.position.y = p0.y + 4 * p * (1 - p) * 0.95; o.position.z = p0.z + Math.sin(p * Math.PI) * 0.25; t.rotation.z = -Ease.inOut(p) * Math.PI * 2; }).then(() => { o.position.copy(p0); t.rotation.z = 0; sfx.pup(); });
  }
  async wear(o, from, k0) {
    const g = this.g, u = o.userData, hat = u.id === 'hat', head = hat ? g.userData.head : g.userData.body, k1 = (hat ? this.fit.hat[3] : this.fit.neck[2]) * (hat ? 1.12 : 1.0) / K;
    const at = hat ? V(0, this.fit.hat[0] + (u.hh * k1) * 0.62, this.fit.hat[1]) : V(0, this.fit.neck[0] - u.hh * k1 * 0.42, this.fit.neck[1]);
    const up = V(at.x, at.y + 0.55, at.z + (hat ? 0.25 : 0.5));
    await this.s.anim(0.34, (e, p) => { o.position.lerpVectors(from, up, e); o.position.z += Math.sin(p * Math.PI) * 0.35; o.scale.setScalar(k0 + (k1 - k0) * e); }, Ease.inOut);
    await this.s.anim(0.24, (e) => { o.position.lerpVectors(up, at, e); o.rotation.x = (hat ? this.fit.hat[2] : 0) * e; }, Ease.in);
    sfx.pup();
    head.attach(o);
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
      if (use === 'bite') { const p0 = o.position.clone(), m = this.g.worldToLocal(this.mouth()), n = V(m.x, m.y - 0.05, m.z + u.hd * o.scale.x * 0.9);
        await s.anim(0.28, (e) => o.position.lerpVectors(p0, n, e), Ease.inOut); sfx.crunch(); this.crumbs(n); this.bitten(o); if (this.g.userData.talk) this.g.userData.talk(0.6);
        await s.wait(0.2); await s.anim(0.3, (e) => o.position.lerpVectors(n, p0, e), Ease.inOut);
      } else if (use === 'toss') await this.toss();
      else if (use === 'hug') { fx.float(this.at(0.75, 2.3, 0.6), '♥', { color: '#ff7a9a', size: 6 }); await this.rock(); }
      else { sfx.pup(); await hop(s, this.g, 0.35, 0.4); }
    } finally { this.busy = false; if (f) setFace(f, 'happy'); }
  }
}
