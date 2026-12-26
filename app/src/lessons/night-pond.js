// Goodnight animals, Level 3: the frozen pond where the wide-awake friends play, round and round on the ice.
//   makePond(root, at, light) -> { at, list, join(f) -> j, spot(j), start(j), hop(j), update(dt, t), near }
import * as T from '../three.js';
import { propModel } from '../engine/prop-models.js';
import { glow } from '../engine/scenery.js';
import { night } from './night-light.js';

const OUT = new T.Color(0x8d95c4), LIT = new T.Color(0xffd98a);

const R = 1.12, SPEED = 0.62;                   // the circle they run in, and how fast (radians a second)
export function makePond(root, at, light) {
  const g = propModel('prop_night_pond');
  if (g) { night(g); g.position.copy(at); root.add(g); }
  const pool = light.pool({ p: at.clone().add(new T.Vector3(0, 1.5, 0.5)), r: 2.6, col: 0xffc27a });
  // its lantern: lit from the first friend on
  const M = g && g.userData.model && g.userData.model.userData, bulb = M && M.layers.bulb && M.layers.bulb.mesh, halo = glow(0xffc070, 1.5, 0);
  if (bulb) { bulb.material = new T.MeshBasicMaterial({ color: OUT }); bulb.castShadow = false; if (M.anchors.lamp) halo.position.set(...M.anchors.lamp); halo.position.z += 0.16; g.add(halo); }
  let lit = 0;
  const list = [], v = new T.Vector3();
  let turn = 0;
  return {
    at, list, near: 0,
    join(f) { const j = { f, i: list.length, on: false, up: 0 }; list.push(j); return j; },
    spot(j) { const a = turn + j.i * Math.PI * 2 / 3; return v.set(at.x + Math.sin(a) * R, at.y + 0.1, at.z + Math.cos(a) * R); },
    start(j) { j.on = true; },
    hop(j) { j.up = 1; },
    update(dt) {
      turn += dt * SPEED;
      for (const j of list) {
        if (!j.on) continue;
        const p = this.spot(j), a = turn + j.i * Math.PI * 2 / 3, o = j.f.g;
        j.up = Math.max(0, j.up - dt * 2.2);
        o.position.copy(p); o.position.y += Math.sin(j.up * Math.PI) * 0.4;
        const want = a + Math.PI / 2; let d = want - o.rotation.y; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
        o.rotation.y += d * Math.min(1, dt * 7);
      }
      lit += ((list.some((j) => j.on) ? 1 : 0) - lit) * Math.min(1, dt * 3);
      if (bulb) { bulb.material.color.lerpColors(OUT, LIT, lit); halo.material.opacity = 0.7 * lit; }
      pool.want = this.near ? 0.95 : list.length ? 0.78 : 0.4;
    },
  };
}
