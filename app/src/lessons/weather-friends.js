// Weather maker: the four weather friends and how each one feels under her finger.
//   cloud  RUB it: a dimple follows the finger exactly and the puff smears and wobbles with it; past the edge it comes
//          along. Every bit of rubbing is rain. A tap squeezes some out.
//   snow   SHAKE it: it goes exactly where the finger goes, and every bit of shaking is snow.
//   wind   SWIPE it: it flies with the finger, and the speed and direction of the finger ARE the wind.
//   sun    PULL it up: it goes exactly where the finger goes, and its height is the warmth.
// All of them: grab(x, y) / move(x, y) / let() in world units on their own plane, called straight from the pointer event,
// so the next frame already shows it. `flow` (0..~1.6) is how hard it is working; it dies away in about a second.
// A gentle finger works too: any movement at all keeps it going at a good steady rate (GENTLE), and faster gives more.
import * as T from '../three.js';
import { makeCreature } from '../engine/creature.js';
import { setFace } from '../engine/faces.js';
import { toonUnique, inkOutline } from '../engine/toon.js';
import { glow } from '../engine/scenery.js';
import { U } from './weather-mat.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const ZPLANE = { cloud: 1.3, snow: 1.3, wind: 1.3, sun: -6.5 };
const SIZE = { cloud: 1.22, snow: 1.2, wind: 1.05, sun: 1.5 };
const HALF = { cloud: [2.05, 1.0], snow: [1.6, 1.15], wind: [1.95, 0.95], sun: [1.45, 1.45] }; // the solid part, unscaled
export const EXT = { cloud: [2.12, -1.29, 1.24], snow: [1.6, -1.35, 1.76], wind: [2.21, -1.21, 1.29], sun: [1.8, -1.56, 1.57] }; // how far it really reaches: sideways, down, up (hat, curl and all), unscaled

const GENTLE = 0.6, REST = 0.26;

const DEFORM = `
uniform vec3 uP; uniform float uK, uJig, uT; uniform vec2 uSm;`;
const SHAPE = `
{ vec2 d = transformed.xy - uP.xy; float r2 = dot(d, d), w = exp(-r2 / 0.30), wide = exp(-r2 / 1.5), front = smoothstep(-0.25, 0.45, position.z), r = sqrt(r2);
  transformed.z -= w * uK * 0.34 * front;
  transformed.xy += (d / max(r, 0.05)) * uK * 0.12 * exp(-(r - 0.72) * (r - 0.72) / 0.09);
  transformed.xy += uSm * wide * (0.55 + 0.45 * front);
  transformed += normal * sin(r * 5.0 - uT * 15.0) * uJig * 0.045 * exp(-r * 0.6); }`;

export class Friend {
  constructor(kind, root) {
    this.kind = kind; this.z = ZPLANE[kind];
    const g = this.g = new T.Group(), m = this.m = makeCreature('prop_weather_' + kind);
    g.add(m); root.add(g);
    const u = this.u = { uP: { value: new T.Vector3(0, 0, 0.7) }, uK: { value: 0 }, uJig: { value: 0 }, uSm: { value: new T.Vector2() }, uT: U.uT, uDark: { value: 0 } };
    const skins = []; m.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
    for (const o of skins) {
      if (o.userData.outline) {
        o.material = inkOutline(o.material.userData.ink || 0.028, true, { key: 'll-wx-friend', head: DEFORM, pass: SHAPE.replace('position.z', 'transformed.z'), uniforms: u });
        continue;
      }
      const mat = toonUnique(0xffffff, { vertexColors: true }), prev = mat.onBeforeCompile;
      mat.onBeforeCompile = (s) => {
        prev(s); Object.assign(s.uniforms, u);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + DEFORM)
          .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ vec2 d = position.xy - uP.xy; objectNormal = normalize(objectNormal - vec3(d * exp(-dot(d, d) / 0.30) * uK * 1.9 * smoothstep(-0.1, 0.4, position.z), 0.0)); }')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SHAPE);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uDark;')
          .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(1.0), ${kind === 'sun' ? 'vec3(1.0, 0.74, 0.62)' : 'vec3(0.60, 0.70, 0.88)'}, uDark);`);
      };
      mat.customProgramCacheKey = () => 'll-wx-friend-' + (kind === 'sun' ? 's' : 'c');
      o.material = mat; o.castShadow = false; o.receiveShadow = false;
    }
    this.face = m.userData.face; this.face0 = this.face.position.clone(); this.faceAt = new T.Vector3();
    m.updateMatrixWorld(true); this.face.getWorldPosition(this.faceAt); this.faceAt.sub(m.getWorldPosition(new T.Vector3()));
    if (kind === 'sun') { this.rays = m.userData.layers.rays; this.halo = glow(0xffdf8a, 9, 0.5); this.halo.position.z = -0.6; g.add(this.halo); }
    this.pos = new T.Vector2(); this.home = new T.Vector2(); this.vel = new T.Vector2(); this.fing = new T.Vector2(); this.off = new T.Vector2(); this.last = new T.Vector2();
    this.sm = new T.Vector2(); this.smV = new T.Vector2(); this.fv = new T.Vector2();
    this.size = SIZE[kind]; this.k = 1; this.kv = 0; this.kWant = 1; this.pk = 0; this.sq = 0; this.sqV = 0; this.tilt = 0;
    this.flow = 0; this.work = 0; this.held = 0; this.slip = 0; this.power = 1; this.dir = 1; this.turn = 0; this.reach = 0;
    this.on = false; this.stay = false; this.said = ''; this.bounds = { l: -7, r: 7, x0: -5, x1: 5, y0: 2.5, y1: 6 };
    g.visible = false;
  }
  // how far it reaches to one side (the wind's curl trails behind it, so its front is short)
  side(d) { const s = this.size * this.k; if (this.kind !== 'wind') return EXT[this.kind][0] * s; return Math.max(1.12, 2.21 * Math.cos(this.turn) * d) * s; }
  // keep all of it between the edges of its sky
  hem() { const B = this.bounds, a = B.l + this.side(-1), b = B.r - this.side(1); this.pos.x = clamp(this.pos.x, a, Math.max(a, b)); this.pos.y = clamp(this.pos.y, B.y0, B.y1); }
  get half() { const h = HALF[this.kind], s = this.size * this.k; return [h[0] * s, h[1] * s]; }
  // appear at `from` and drift to its place; it can be grabbed on the way
  enter(home, from, k = 1) { this.on = true; this.g.visible = true; this.home.copy(home); if (from) this.pos.copy(from); this.kWant = k; if (from) this.k = k * 0.8; this.vel.set(0, 0); this.gone = false; this.bye = null; this.settled = false; this.stay = false; this.power = 1; this.flow = 0; this.work = 0; this.mood('happy'); }
  // (if she is holding it, it waits until she lets go, two seconds at most)
  leave(to, now = false) { if (this.held && !now) { this.bye = to; this.byeT = 2; return; } this.bye = null; this.on = false; this.held = 0; this.stay = false; this.home.copy(to); this.gone = true; }
  mood(e) { if (this.said !== e) { this.said = e; setFace(this.face, e); } }

  // ---- her finger ----
  grab(x, y) {
    this.held = 1; this.settled = true; this.stay = false; this.fing.set(x, y); this.last.set(x, y); this.fv.set(0, 0);
    this.off.set(this.pos.x - x, this.pos.y - y);
    const [a, b] = this.half, q = Math.hypot(this.off.x / a, this.off.y / b);
    this.reach = Math.max(1, q); // how far outside she started (1 = on it): it comes to her finger over the next moment
    this.moved = 0; this.heldT = 0;
    this.touch();
  }
  move(x, y) {
    if (!this.held) return;
    const dx = x - this.fing.x, dy = y - this.fing.y, d = Math.hypot(dx, dy);
    this.fing.set(x, y); this.moved += d; if (d > 0.004) this.live = 0.35;
    if (this.kind === 'cloud') { this.flow = Math.min(1.7, this.flow + d * 0.34); this.smV.x += dx * 5.5; this.smV.y += dy * 5.5; }
    else if (this.kind === 'snow') this.flow = Math.min(1.7, this.flow + d * 0.30);
    else if (this.kind === 'wind') { this.flow = Math.min(1.7, this.flow + Math.abs(dx) * 0.22 + Math.abs(dy) * 0.07); if (Math.abs(dx) > 0.02) this.dir = Math.sign(dx); this.gust = (this.gust || 0) + dx; }
    this.touch();
  }
  let() { this.held = 0; if (this.bye) { this.leave(this.bye, true); return; } this.stay = this.kind === 'sun'; if (this.stay) this.home.copy(this.pos); if (this.moved < 0.25 && this.heldT < 0.5) this.tap(); }
  // a tap is a small squeeze (or a hop up, for the sun): it always does something
  tap() {
    this.sqV -= 3.2;
    if (this.kind === 'sun') { this.home.set(this.pos.x, Math.min(this.bounds.y1, this.pos.y + (this.bounds.y1 - this.bounds.y0) * 0.24)); this.stay = true; }
    else { this.flow = Math.min(1.7, this.flow + 1.6); if (this.kind === 'wind') this.gust = (this.gust || 0) + this.dir * 3.4; }
    this.tapped = true;
  }
  // put the body where the finger says, now (called from the pointer event and again each frame)
  touch() {
    const f = this.fing, [a, b] = this.half;
    if (this.kind === 'cloud') {
      // the finger moves over the puff; at the rim it takes the cloud along
      const ox = this.pos.x - f.x, oy = this.pos.y - f.y, q = Math.hypot(ox / (a * 0.62), oy / (b * 0.55)), lim = Math.max(1, this.reach);
      if (q > lim) { this.pos.x = f.x + (ox * lim) / q; this.pos.y = f.y + (oy * lim) / q; }
      this.u.uP.value.set(clamp((f.x - this.pos.x) / (this.size * this.k), -1.8, 1.8), clamp((f.y - this.pos.y) / (this.size * this.k), -0.7, 1.0), 0.7);
    } else {
      const s = this.kind === 'sun' ? 1 : 1 / this.reach;
      this.pos.set(f.x + this.off.x * s, f.y + this.off.y * s);
      this.u.uP.value.set(clamp((-this.off.x * s) / (this.size * this.k), -1.4, 1.4), clamp((-this.off.y * s) / (this.size * this.k), -0.8, 0.8), 0.7);
    }
    this.hem();
  }

  update(dt, t) {
    if (!this.g.visible) return;
    const B = this.bounds;
    if (this.bye && (this.byeT -= dt) < 0) this.leave(this.bye, true);
    if (this.held) {
      this.heldT += dt;
      if (this.reach > 1) { this.reach = Math.max(1, this.reach + (0.97 - this.reach) * (1 - Math.exp(-dt * 16))); this.touch(); }
      this.live = Math.max(0, (this.live || 0) - dt); // a resting finger still squeezes a little out; a slow one, plenty
      if (this.kind !== 'sun') { const lo = this.live > 0 ? GENTLE : REST; if (this.flow < lo) this.flow = Math.min(lo, this.flow + dt * 3); }
      this.vel.set((this.pos.x - this.last.x) / dt, (this.pos.y - this.last.y) / dt).multiplyScalar(0.25);
    } else {
      // home again on a soft spring, with a lazy bob
      const bob = this.gone ? 0 : Math.sin(t * 1.25 + this.z + this.kind.length) * 0.07, w = this.gone ? 2.6 : this.kind === 'sun' && this.stay ? 7 : 3.6;
      const ax = (this.home.x - this.pos.x) * w * w - this.vel.x * 2 * w * 0.86, ay = (this.home.y + bob - this.pos.y) * w * w - this.vel.y * 2 * w * 0.86;
      this.vel.x += ax * dt; this.vel.y += ay * dt; this.pos.x += this.vel.x * dt; this.pos.y += this.vel.y * dt;
      if (!this.gone && this.settled) { if (this.pos.x < B.x0 || this.pos.x > B.x1) { this.pos.x = clamp(this.pos.x, B.x0, B.x1); this.vel.x = 0; } if (this.pos.y > B.y1) { this.pos.y = B.y1; this.vel.y = 0; } } else this.settled = !this.gone && this.pos.x > B.x0 && this.pos.x < B.x1 && this.pos.y < B.y1 + 0.1;
      if (this.gone && Math.hypot(this.home.x - this.pos.x, this.home.y - this.pos.y) < 0.25) { this.g.visible = false; this.flow = 0; return; }
    }
    const vx = (this.pos.x - this.last.x) / Math.max(dt, 0.004), vy = (this.pos.y - this.last.y) / Math.max(dt, 0.004);
    this.last.copy(this.pos);
    this.fv.x += (vx - this.fv.x) * Math.min(1, dt * 12); this.fv.y += (vy - this.fv.y) * Math.min(1, dt * 12);
    this.flow *= Math.exp(-dt / 0.6); if (this.flow < 0.01) this.flow = 0;
    const eff = this.eff = Math.min(1.3, this.flow ** 0.75) * this.power;
    this.work += eff * dt;

    // ---- the soft body ----
    this.pk += ((this.held ? 1 : 0) - this.pk) * Math.min(1, dt * (this.held ? 30 : 9));
    this.u.uK.value = this.pk * (this.kind === 'cloud' ? 1 : 0.55);
    this.smV.x += (-this.sm.x * 260 - this.smV.x * 15) * dt; this.smV.y += (-this.sm.y * 260 - this.smV.y * 15) * dt;
    this.sm.x = clamp(this.sm.x + this.smV.x * dt, -0.34, 0.34); this.sm.y = clamp(this.sm.y + this.smV.y * dt, -0.26, 0.26);
    this.u.uSm.value.copy(this.sm);
    this.u.uJig.value += (Math.min(1, this.flow) * (this.kind === 'sun' ? 0 : 0.8) - this.u.uJig.value) * Math.min(1, dt * 8);
    const P = this.u.uP.value, dx = this.faceAt.x - P.x, dy = this.faceAt.y - P.y, r2 = dx * dx + dy * dy, wd = Math.exp(-r2 / 1.5);
    this.face.position.set(this.face0.x + this.sm.x * wd, this.face0.y + this.sm.y * wd, this.face0.z + 0.05 * this.u.uJig.value);
    // ---- the whole of it: squash from taps, stretch and lean from speed ----
    this.sqV += (-this.sq * 170 - this.sqV * 13) * dt; this.sq = clamp(this.sq + this.sqV * dt, -0.22, 0.22);
    this.kv += ((this.kWant - this.k) * 60 - this.kv * 12) * dt; this.k += this.kv * dt;
    const sp = clamp(Math.abs(this.fv.x) * 0.008, 0, 0.1), up = clamp(Math.abs(this.fv.y) * 0.008, 0, 0.1), s = this.size * this.k, y = 1 + this.sq + up - sp, x = 1 - this.sq * 0.6 + sp - up * 0.6;
    this.m.scale.set(s * x, s * y, s);
    const lean = this.kind === 'cloud' ? 0.006 : this.kind === 'sun' ? 0 : 0.016;
    this.tilt += (clamp(-this.fv.x * lean, -0.3, 0.3) - this.tilt) * Math.min(1, dt * 10);
    this.g.rotation.z = this.tilt;
    this.g.position.set(this.pos.x, this.pos.y, this.z - (this.back || 0));
    if (this.kind === 'wind') { // the curl streams out behind it
      this.turn += ((this.dir > 0 ? Math.PI : 0) - this.turn) * Math.min(1, dt * 6);
      this.m.userData.bones.swirl.rotation.y = this.turn; if (this.held) this.hem();
      this.m.userData.bones.swirl.rotation.z = Math.sin(t * 2.4) * 0.04 * (1 + this.flow * 2);
    }
    if (this.kind === 'sun') {
      const h = this.heat = clamp((this.pos.y - B.y0) / (B.y1 - B.y0), 0, 1);
      this.spin = (this.spin || 0) + dt * (0.12 + h * 0.5 + Math.min(1.2, Math.abs(this.fv.y) * 0.12)); this.m.userData.bones.spin.rotation.z = this.spin;
      this.u.uDark.value = (1 - h) * 0.75;
      this.halo.scale.setScalar(s * (4.6 + h * 1.2 + Math.sin(t * 1.7) * 0.12)); this.halo.material.opacity = 0.22 + 0.24 * h;
      if (!this.held && !this.gone) this.mood(h > 0.72 ? 'joy' : 'happy'); else if (this.held) this.mood('happy');
    } else {
      this.u.uDark.value += ((this.kind === 'cloud' ? 0.18 + Math.min(0.82, eff * 0.8) : this.kind === 'snow' ? Math.min(0.25, eff * 0.2) : 0) - this.u.uDark.value) * Math.min(1, dt * 4);
      if (this.kind === 'wind') this.mood(this.flow > 0.25 ? 'surprise' : 'happy'); // puffed cheeks and a round mouth: blowing
      else this.mood(this.flow > 0.55 ? 'joy' : 'happy');
    }
  }
}
