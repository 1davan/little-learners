// Goodnight animals, Level 3: the frozen pond where the wide-awake friends play, round and round on the ice.
//   makePond(root, at, light) -> { at, list, join(f, around) -> j, way(j, p, out), start(j), hop(j), update(dt, t), near }
//     join()   plans how a new friend comes on: where on the ring it lands, how long it takes, and how the ones already
//              skating move up to make room (they scoot on or dawdle a little, never backwards). j.T is the time it needs.
//     way()    the place at p = 0..1 of that walk, hops not included; j.n is how many hops
import * as T from '../three.js';
import { propModel } from '../engine/prop-models.js';
import { glow } from '../engine/scenery.js';
import { night } from './night-light.js';
import { ground } from './night-world.js';

const OUT = new T.Color(0x8d95c4), LIT = new T.Color(0xffd98a);

const R = 1.12, SPEED = 0.62;                   // the circle they run in, and how fast (radians a second)
const RIM = 0.17;                               // the height of the snow rim they step over
export function makePond(root, at, light) {
  const g = propModel('prop_night_pond');
  if (g) { night(g); g.position.copy(at); root.add(g); }
  const pool = light.pool({ p: at.clone().add(new T.Vector3(0, 1.5, 0.5)), r: 2.6, col: 0xffc27a });
  // its lantern: lit from the first friend on
  const M = g && g.userData.model && g.userData.model.userData, bulb = M && M.layers.bulb && M.layers.bulb.mesh, halo = glow(0xffc070, 1.5, 0);
  if (bulb) { bulb.material = new T.MeshBasicMaterial({ color: OUT }); bulb.castShadow = false; if (M.anchors.lamp) halo.position.set(...M.anchors.lamp); halo.position.z += 0.16; g.add(halo); }
  let lit = 0;
  const list = [], v = new T.Vector3(), w = new T.Vector3(), q = new T.Vector3();
  const TAU = Math.PI * 2, ease = (p) => p * p * (3 - 2 * p);
  const wrap = (a) => a - Math.round(a / TAU) * TAU;
  const bez = (a, b, c, d, p) => { const i = 1 - p; return a * i * i * i + 3 * b * i * i * p + 3 * c * i * p * p + d * p * p * p; };
  // the walk of a newcomer: from where it stands (a), swinging `bow` toward her first, then in over the rim at angle th
  const walk = (a, th, bow, lead, p, out) => {
    const s = Math.sin(th), c = Math.cos(th), bx = at.x + s * R, bz = at.z + c * R;
    return out.set(bez(a.x, a.x + (bx - a.x) * lead, at.x + s * (R + 1.5), bx, p), 0, bez(a.z, a.z + bow, at.z + c * (R + 1.5), bz, p));
  };
  // how good a way on is: nobody closer than CLEAR, no wading through the drifts, not off the bottom of the picture
  const CLEAR = 1.45, ROUTES = [[0, 0.35], [0.7, 0.35], [1.4, 0.3], [1.4, 0], [2.1, 0.3], [2.1, 0], [2.8, 0.3], [2.8, 0], [2.8, -0.2]];   // [bow, how soon it sets off sideways]
  function plan(f, around) {
    const a = f.g.position, n = list.length;
    let best = null;
    for (const T of [1.5, 1.8, 2.1]) for (let th = -1.05; th <= 0.75; th += 0.15) for (const [bow, lead] of ROUTES) for (let o = 0; o < (n ? 2 : 1); o++) {
      let cost = 0.4 * T + 0.12 * bow + 0.15 * Math.abs(th + 0.3), len = 0;
      const move = [], lo = SPEED * T / 1.6;
      for (let i = 0; i < n; i++) {
        const end = th + ((i + o) % 2 + 1) * TAU / 3;     // one third of the ring for each
        let d = wrap(end - list[i].a - SPEED * T); if (d < -lo) d += TAU;
        move.push(d); cost += 0.9 * d * d / T;
      }
      let near = 9;
      for (let k = 0; k <= 16; k++) {
        const p = k / 16, x = w.x, z = w.z; walk(a, th, bow, lead, p, w);
        if (k) len += Math.hypot(w.x - x, w.z - z);
        for (let i = 0; i < n; i++) { const b = list[i].a + SPEED * T * p + move[i] * ease(p); near = Math.min(near, Math.hypot(at.x + Math.sin(b) * R - w.x, at.z + Math.cos(b) * R - w.z)); }
        for (const o2 of around) near = Math.min(near, Math.hypot(o2.x - w.x, o2.z - w.z));
        cost += 0.8 * Math.max(0, ground(w.x, w.z) - 0.12) + 0.6 * Math.max(0, w.z - 3.45);
      }
      cost += 0.1 * len + 25 * Math.max(0, CLEAR - near);
      if (!best || cost < best.cost) best = { cost, T, th, bow, lead, move, len, near };
    }
    return best;
  }
  return {
    at, list, near: 0,
    join(f, around = []) {
      const b = plan(f, around);
      list.forEach((j, i) => { j.t = 0; j.T = b.T; j.d = b.move[i]; });
      const j = { f, on: false, up: 0, a: b.th - SPEED * b.T, t: 0, T: b.T, d: 0, th: b.th, bow: b.bow, lead: b.lead, near: b.near, from: f.g.position.clone(), n: Math.max(2, Math.min(5, Math.round(b.len / 1.3))) };
      list.push(j); return j;
    },
    way(j, p, out) { walk(j.from, j.th, j.bow, j.lead, p, out); q.set(out.x - at.x, 0, out.z - at.z); const r = q.length(); out.y = Math.max(ground(out.x, out.z), 0.1 * Math.max(0, Math.min(1, (2 - r) / 0.4)) + RIM * Math.exp(-(((r - 1.75) / 0.32) ** 2))); return out; },
    spot(j) { return v.set(at.x + Math.sin(j.a) * R, at.y + 0.1, at.z + Math.cos(j.a) * R); },
    start(j) { j.on = true; },
    hop(j) { j.up = 1; },
    update(dt) {
      for (const j of list) {
        const k0 = ease(Math.min(1, j.t / j.T)); j.t += dt;
        j.a += dt * SPEED + j.d * (ease(Math.min(1, j.t / j.T)) - k0);      // (making room for someone new)
        if (!j.on) continue;
        const p = this.spot(j), o = j.f.g;
        j.up = Math.max(0, j.up - dt * 2.2);
        o.position.copy(p); o.position.y += Math.sin(j.up * Math.PI) * 0.4;
        o.rotation.y += wrap(j.a + Math.PI / 2 - o.rotation.y) * Math.min(1, dt * 7);
      }
      lit += ((list.some((j) => j.on) ? 1 : 0) - lit) * Math.min(1, dt * 3);
      if (bulb) { bulb.material.color.lerpColors(OUT, LIT, lit); halo.material.opacity = 0.7 * lit; }
      pool.want = this.near ? 0.95 : list.length ? 0.78 : 0.4;
    },
  };
}
