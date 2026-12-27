// Snow friends: the snowman himself. Three balls, one on the other, each leaning on the one below; everything she gives
// him hangs on the ball it belongs to, so he can bend, bounce, wave and lift his hat without anything coming apart.
//   const m = new Snowman({ k, level, x, z });      k = 1 a grown one, 0.8, 0.6 (all his sizes and things scale with it)
//   m.R [big, middle, small]   m.slot(i, out)       world centre of ball i
//   m.setBall(i, ball)         m.spot(key, out)     where a part goes: eyeL eyeR nose armL armR scarf hat (world)
//   m.fit(key, obj)            the part becomes his    m.wake()   with a face on, he comes alive
//   m.copy(side) m.tickle() m.liftHat() m.bump(v)     m.update(dt, t, lookX)
// Angles are radians; model facts: eyes, nose point +z; arms reach +x (the left one is the mirror image).
import * as T from '../three.js';
import { propModel } from '../engine/prop-models.js';
import { makeFace, setFace, blink } from '../engine/faces.js';
import { SNOW, GLOW } from './snowman-snow.js';

const SIZES = [1.0, 0.77, 0.6];                         // big, middle, small for k = 1
const SIT = 0.93;                                        // how much of its radius the big ball stands above the snow
export const KEYS = ['eyeL', 'eyeR', 'nose', 'armL', 'armR', 'scarf', 'hat'];
const ARM = 0.35;                                        // his arms are held up this much, so neighbours' twigs stay apart
const EYE = 1.28;                                        // his eyes are a little bigger than plain coal: cuter, easier to see

export function makeBall(level = 0) {
  const b = propModel('prop_snowman_ball', { tint: SNOW[level] });
  b.userData.snowball = true;
  if (GLOW[level]) b.traverse((o) => { if (o.isMesh && o.material.isMeshToonMaterial) o.material.emissive.setHex(GLOW[level]); });      // (the material is this tint's own)
  return b;
}
export function makePart(kind, { look = 1, tint } = {}) {
  const n = kind.startsWith('eye') ? 'eye' : kind === 'nose' ? 'carrot' : kind.startsWith('arm') ? 'arm' : kind + look;
  const w = new T.Group(), m = propModel('prop_snowman_' + n, { tint });
  if (kind === 'armL') m.scale.x = -1;
  w.add(m);
  w.userData.inner = m;
  return w;
}

export class Snowman {
  constructor({ k = 1, level = 0, x = 0, z = 0, yaw = 0 } = {}) {
    this.k = k; this.level = level;
    this.R = SIZES.map((r) => r * k);
    const [R0, R1, R2] = this.R;
    this.pk = R2 / 0.5;                                   // the parts are made for a head of radius 0.5
    const n1 = R1 * 0.66, n2 = R2 * 0.72;                // how wide the balls melt together
    this.y0 = R0 * SIT;
    const c1 = this.y0 + Math.sqrt(R0 * R0 - n1 * n1), u1 = Math.sqrt(R1 * R1 - n1 * n1);
    const u2 = Math.sqrt(R1 * R1 - n2 * n2), u3 = Math.sqrt(R2 * R2 - n2 * n2);
    this.g = new T.Group(); this.g.position.set(x, 0, z); this.g.rotation.y = yaw;
    this.waist = new T.Group(); this.waist.position.y = c1;                 // bends here
    this.neck = new T.Group(); this.neck.position.y = u1 + u2;              // and here
    this.waist.add(this.neck); this.g.add(this.waist);
    this.mids = [[this.g, this.y0], [this.waist, u1], [this.neck, u3]];
    this.headY = u3;
    this.balls = [null, null, null];
    this.parts = {};
    this.alive = false;
    this.top = c1 + u1 + u2 + u3 + R2;
    this.h = this.top + 0.75 * this.pk;                   // with a hat on
    // moving bits: springs (value, speed)
    this.sq = [0, 0]; this.bend = [0, 0]; this.nod = [0, 0]; this.hatUp = [0, 0];
    this.wave = [null, null]; this.lookX = 0; this.ph = x * 1.7 + z;
    this.g.userData.snowman = this;
  }
  slot(i, out = new T.Vector3()) { const [p, y] = this.mids[i]; p.updateWorldMatrix(true, false); return out.set(0, y, 0).applyMatrix4(p.matrixWorld); }
  setBall(i, ball) {
    const [p, y] = this.mids[i];
    p.add(ball); ball.position.set(0, y, 0); ball.quaternion.identity(); ball.scale.setScalar(this.R[i]);
    this.balls[i] = ball;
    if (i === 2) this.head = ball;
  }
  next() { return this.balls.findIndex((b) => !b); }     // the ball he is waiting for (-1 = he has all three)

  // ---------------------------------------------------------------- where things go
  place(key) {
    const s = this.pk, R = this.R[2], Rm = this.R[1], h = this.headY;
    if (key === 'eyeL' || key === 'eyeR') {
      const x = (key === 'eyeL' ? -1 : 1) * 0.36 * R, y = 0.15 * R, z = Math.sqrt(R * R - x * x - y * y);
      return { on: this.neck, p: [x, h + y, z * 0.985], r: [-0.1, x / R * 0.9, 0], s: s * EYE };
    }
    if (key === 'nose') return { on: this.neck, p: [0, h - 0.045 * R, R * 0.965], r: [0, 0, 0], s };
    if (key === 'armL' || key === 'armR') {
      const d = key === 'armL' ? -1 : 1, a = 0.16;
      return { on: this.waist, p: [d * Math.cos(a) * Rm * 0.985, this.mids[1][1] + Math.sin(a) * Rm, 0.12 * Rm], r: [0, d * -0.16, d * ARM], s };
    }
    if (key === 'scarf') return { on: this.waist, p: [0, this.neck.position.y - 0.075 * s, 0.01 * s], r: [0.07, 0, 0], s };
    return { on: this.neck, p: [0, h + 0.3 * s, 0], r: [-0.05, 0, 0.05], s };
  }
  spot(key, out = new T.Vector3()) { const q = this.place(key); q.on.updateWorldMatrix(true, false); return out.set(...q.p).applyMatrix4(q.on.matrixWorld); }
  // the whole pose of a part once it is his (world): fills p, q; returns the scale
  pose(key, p, q) {
    const a = this.place(key);
    a.on.updateWorldMatrix(true, false);
    p.set(...a.p).applyMatrix4(a.on.matrixWorld);
    a.on.getWorldQuaternion(q).multiply(_q.setFromEuler(_e.set(...a.r)));
    return a.s;
  }
  fit(key, obj) {
    const a = this.place(key);
    a.on.add(obj); obj.position.set(...a.p); obj.rotation.set(...a.r); obj.scale.setScalar(a.s);
    this.parts[key] = obj;
    if (key === 'hat') this.hatY = obj.position.y;
  }
  wants(key) { return !this.parts[key]; }
  hasFace() { return !!(this.parts.eyeL && this.parts.eyeR && this.parts.nose); }

  // ---------------------------------------------------------------- alive
  makeFace() {
    const R = this.R[2];
    const f = this.face = makeFace(R, { eyeX: 0.36, eyeY: 0.15, eyeSize: 0.98 * EYE, mouthY: -0.15 * R, cheekColor: 0xffa9b8 });
    f.position.y = this.headY; f.visible = false;
    this.neck.add(f);
  }
  // The coal eyes close, and open again as real ones; the smile grows between them. s = the lesson's scope.
  async wake(s) {
    if (this.alive || this.waking || !this.hasFace()) return;
    this.waking = true;
    if (!this.face) this.makeFace();
    const f = this.face, e = [this.parts.eyeL, this.parts.eyeR], y0 = e[0].scale.y, lips = f.userData.smile;
    setFace(f, 'sleep');
    lips.scale.setScalar(0.01);
    this.bump(1.6);
    await s.anim(0.13, (k) => e.forEach((o) => { o.scale.y = y0 * (1 - 0.92 * k); }));
    e.forEach((o) => { o.visible = false; }); f.visible = true;
    await s.wait(0.12);
    this.alive = true;
    setFace(f, 'surprise');
    await s.anim(0.22, (k) => lips.scale.setScalar(Math.max(0.01, k)));
    await s.wait(0.28);
    setFace(f, 'joy');
    this.nod[1] += 1.5; this.bump(-1.4);
    for (const i of [0, 1]) this.copy(i, i * 0.08);
    await s.wait(1.1);
    if (f.userData.emotion === 'joy') setFace(f, 'happy');
  }
  feel(emo, s, sec = 0.9) {
    if (!this.alive) return;
    setFace(this.face, emo);
    const n = (this.feels = (this.feels || 0) + 1);
    s.wait(sec).then(() => { if (this.feels === n) setFace(this.face, 'happy'); });
  }
  // she pokes his left, he waves his left (side 0 = the left of the screen)
  copy(side, delay = 0) { if (this.parts[side ? 'armR' : 'armL']) this.wave[side] = -delay; this.bend[1] += (side ? -1 : 1) * 0.55; }
  tickle(s) { this.bump(-1.7); this.nod[1] += 1.6; this.feel('joy', s, 1.0); }
  liftHat() { if (this.parts.hat) this.hatUp[1] = 2.9 * this.pk; this.nod[1] += 1.4; if (this.face) blink(this.face); }
  bump(v) { this.sq[1] += v; }                            // + squash down, - stretch up
  shake() { this.no = 0; }                                // a small "no" with the head

  update(dt, t, lookX = 0) {
    const h = Math.min(dt, 1 / 30);
    const spring = (a, w, z, to = 0) => { a[1] += ((to - a[0]) * w * w - 2 * z * w * a[1]) * h; a[0] += a[1] * h; };
    spring(this.sq, 15, 0.32); spring(this.bend, 10, 0.3); spring(this.nod, 11, 0.32);
    const live = this.alive ? 1 : 0;
    this.lookX += (lookX * live - this.lookX) * Math.min(1, dt * 5);
    const q = Math.max(-0.12, Math.min(0.16, this.sq[0])), b = this.bend[0] + this.lookX * -0.075 + Math.sin(t * 1.25 + this.ph) * 0.013 * live;
    // each ball gives a little; the ones above ride down on it
    this.g.scale.set(1 + q * 0.5, 1 - q, 1 + q * 0.5);
    this.waist.rotation.z = b;
    this.neck.rotation.z = b * 0.9 + Math.sin(t * 1.25 + this.ph - 0.6) * 0.016 * live;
    let ry = this.lookX * 0.32;
    if (this.no !== undefined && this.no < 1) { this.no += dt / 0.7; ry += Math.sin(this.no * Math.PI * 4) * 0.24 * (1 - this.no); }
    this.neck.rotation.y = ry;
    this.neck.rotation.x = this.nod[0] * 0.5;
    // arms: raised and waved, eased in and out, the twig tip trailing
    for (let i = 0; i < 2; i++) {
      const a = this.parts[i ? 'armR' : 'armL'];
      if (!a) continue;
      let r = ARM + Math.sin(t * 1.25 + this.ph + i) * 0.03 * live;
      if (this.wave[i] !== null) {
        this.wave[i] += dt;
        const p = this.wave[i] / 1.25;
        if (p >= 1) this.wave[i] = null;
        else if (p > 0) { const e = Math.min(1, p / 0.2) * Math.min(1, (1 - p) / 0.25), k = e * e * (3 - 2 * e); r += k * (0.36 + Math.sin(p * Math.PI * 5.2) * 0.28); }
      }
      a.rotation.z = (i ? 1 : -1) * r;
    }
    if (this.parts.hat) {                                  // the hat jumps up and drops back on
      const u = this.hatUp;
      if (u[1] !== 0 || u[0] > 0) { u[1] -= 13 * this.pk * h; u[0] += u[1] * h; if (u[0] <= 0) { u[0] = 0; if (u[1] < -0.8) this.bump(0.5); u[1] = 0; } }
      this.parts.hat.position.y = this.hatY + u[0];
    }
  }
}
const _q = new T.Quaternion(), _e = new T.Euler();
