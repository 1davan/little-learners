// The leafy hiding place at the end of a trail: nine big leaves that close into a bud (prop_tracks). The three in front
// are hers to pull aside: a leaf she holds stays under her finger, and stays where she leaves it.
import * as T from '../three.js';
import { scInstances, scMesh } from '../engine/scenery.js';
import { project } from '../engine/stage.js';
import { basic } from '../engine/toon.js';
import { lightGeo } from './tracks-lod.js';

const RING = 0.86, OPEN = 1.36;                 // where the leaves grow, how far one folds down (radians)
const LAP = 0.27;                               // each leaf is turned a little, so its left edge lies over the next one's right edge
// How far a leaf that folds down (this many radians) has to rise at its foot so that no part of it goes into the ground:
// it grows leaning outward, so its foot turns under first. Measured on the model once.
const STEPS = 32, FAR = 1.6;
let rise = null;
function riseOf(open) {
  if (!rise) {
    rise = new Float32Array(STEPS + 1);
    const m = scMesh('prop_tracks', 'leaf', { ink: 0 });
    if (m) {
      m.updateMatrixWorld(true);
      const P = m.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) {
        _v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
        for (let k = 0; k <= STEPS; k++) { const a = (k / STEPS) * FAR; rise[k] = Math.max(rise[k], 0.025 - (_v.y * Math.cos(a) - _v.z * Math.sin(a)) * 1.04); }
      }
      const at0 = rise[0]; for (let k = 0; k <= STEPS; k++) rise[k] = Math.max(0, rise[k] - at0);
    }
  }
  const k = Math.max(0, Math.min(STEPS - 0.001, (open / FAR) * STEPS)), i = Math.floor(k);
  return rise[i] + (rise[i + 1] - rise[i]) * (k - i);
}
const _v = new T.Vector3(), _q = new T.Quaternion(), _e = new T.Euler();

export class Bush {
  constructor(x, z, look, i, out = -1, scale = 1) { // out: the side (-1 left, 1 right) her line ends on
    this.pos = new T.Vector3(x, 0, z); this.k = scale;
    const g = this.group = new T.Group();
    g.position.copy(this.pos); g.scale.setScalar(scale);
    // 0, ±40: hers. When the friend comes out, by the front, one of ±80 leans away; the one beside her line and the
    // rest stay up, clear of it.
    this.leaves = [0, 40, -40, 80, -80, 120, -120, 160, -160].map((d, j) => ({
      az: (d * Math.PI) / 180 + Math.sin(j * 4.1 + i) * 0.03, mine: j < 3, max: j < 3 ? OPEN + (j ? 0.04 : -0.05) : j < 5 && Math.sign(d) !== out ? 0.62 : 0.26,
      open: 0, v: 0, tug: 0, want: 0, sway: 0, sv: 0, held: false, s: (j < 3 ? 1 : 1.04) + 0.03 * Math.sin(j * 2.7 + i), col: look.leaves[(j * 2 + i) % look.leaves.length],
      item: { x: 0, y: 0.02, z: 0, ry: 0, rx: 0, rz: 0, s: 1 },
    }));
    // (the ring in order of angle; +ry turns a leaf's +x edge back and its -x edge out, over the next one on that side)
    const ring = [...this.leaves].sort((a, b) => a.az - b.az);
    ring.forEach((l, j) => { l.over = ring[(j + 8) % 9]; });
    for (const l of this.leaves) this.pose(l);
    this.im = scInstances('prop_tracks', 'leaf', this.leaves.map((l) => ({ ...l.item, col: l.col })), { ink: 0.024 });
    this.veins = scInstances('prop_tracks', 'vein', this.leaves.map((l) => l.item), { tint: look.vein, ink: 0 });
    for (const m of [this.im, this.veins]) if (m) { m.traverse((o) => { if (o.isInstancedMesh) { o.frustumCulled = false; o.receiveShadow = false; if (m === this.veins) o.castShadow = false; } }); g.add(m); }
    const collar = scMesh('prop_tracks', 'collar', { tint: look.collar, ink: 0.016 });
    if (collar) { collar.castShadow = false; g.add(collar); }
    // the snug hollow the friend sits in
    const pit = new T.CircleGeometry(0.98, 28), shade = new Float32Array(pit.attributes.position.count * 3).fill(1);
    shade.fill(0.42, 0, 3); // (deepest in the middle)
    pit.setAttribute('color', new T.BufferAttribute(shade, 3));
    const nest = new T.Mesh(pit, basic(new T.Color(look.leaves[2]).multiplyScalar(0.62).getHex(), { vertexColors: true }));
    nest.rotation.x = -Math.PI / 2; nest.position.y = 0.021; nest.renderOrder = -2; g.add(nest);
    const blooms = [[1.3, 0.66], [1.36, -0.95]].map(([r, a], j) => ({ x: Math.sin(a) * r, y: 0.24, z: Math.cos(a) * r, rx: 0.35 * Math.cos(a), ry: j * 1.3, rz: -0.35 * Math.sin(a), s: 0.95, col: look.bloom[(i + j) % look.bloom.length] }));
    for (const f of [scInstances('prop_tracks', 'bloom', blooms, { ink: 0.012 }), scInstances('prop_tracks', 'bloomeye', blooms.map((b) => ({ ...b, col: undefined })), { ink: 0 })]) if (f) { f.traverse((o) => { o.castShadow = false; }); g.add(f); }
    g.traverse((o) => { if (o.isMesh && o.geometry !== pit) o.geometry = lightGeo(o.geometry, o.geometry.index?.count > 2400 ? 420 : 300); });
    this.shake = 0;
  }
  pose(l) {
    const it = l.item, flat = Math.max(0, Math.min(1, l.open / OPEN)), sway = l.sway * (1 - 0.8 * flat); // (one that lies down hardly rocks)
    it.y = 0.02 + riseOf(l.open + l.tug);
    it.x = Math.sin(l.az) * RING; it.z = Math.cos(l.az) * RING;
    it.ry = l.az + LAP * (1 - l.open / OPEN) + sway * 0.35; it.rx = l.open + l.tug; it.rz = -sway * 0.55; it.s = l.s;
  }
  // where her hold on a leaf is in the world when it is this far open
  grip(l, open, out, part = 0.72) {
    _e.set(open, l.az + LAP * (1 - open / OPEN), 0, 'YXZ'); _q.setFromEuler(_e);
    out.set(0, 1.55 * part + 0.45, 0.24 - 0.35 * part).multiplyScalar(l.s).applyQuaternion(_q);
    out.x += Math.sin(l.az) * RING; out.z += Math.cos(l.az) * RING; out.y += 0.02 + riseOf(open);
    return out.multiplyScalar(this.k).add(this.pos);
  }
  get parted() { let n = 0; for (const l of this.leaves) if (l.mine && l.open > l.max * 0.55) n++; return n; }
  get peek() { let n = 0; for (const l of this.leaves) if (l.mine) n += Math.min(1, l.open / l.max); return n / 3; }
  // the closed leaf nearest to her finger (screen px), if she is on the bush at all
  leafAt(x, y, reach) {
    let best = null, bd = reach;
    for (const l of this.leaves) {
      if (!l.mine || l.open > l.max * 0.8) continue;
      const p = project(this.grip(l, l.open, _v)), d = Math.hypot(p.x - x, (p.y - y) * 0.75);
      if (d < bd) { bd = d; best = l; }
    }
    return best;
  }
  // She has moved while holding leaf l: it opens until the place she holds is under her finger. Pulling it sideways
  // works as well: any way she pulls, it gives.
  follow(l, h, x, y, px) {
    let best = l.open, bd = 1e9;
    for (let k = 0; k <= 26; k++) {
      const a = (l.max * k) / 26, p = project(this.grip(l, a, _v)), d = Math.hypot(p.x + h.dx - x, p.y + h.dy - y);
      if (d < bd) { bd = d; best = a; }
    }
    const pulled = h.open0 + (h.travel / px) * 1.0;
    l.open = Math.max(l.open, Math.min(l.max, Math.max(best > l.open + 0.02 ? best : 0, pulled)));
    l.want = l.open; l.v = 0;
    l.sway = Math.max(-0.5, Math.min(0.5, l.sway + ((x - h.x) / px) * 0.5));
  }
  let_go(l, more = 0) { l.held = false; l.want = Math.min(l.max, l.open > l.max * 0.4 || more > l.max * 0.9 ? l.max : l.open + more); }
  burst() { for (const l of this.leaves) { l.want = l.max; l.held = false; } }
  rustle(amt = 1) { this.shake = amt; }
  update(dt, t) {
    let ch = false;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    for (let j = 0; j < this.leaves.length; j++) {
      const l = this.leaves[j];
      if (!l.held && (Math.abs(l.want - l.open) > 0.002 || Math.abs(l.v) > 0.01)) {
        l.v += ((l.want - l.open) * 62 - l.v * 9.5) * dt; l.open += l.v * dt;
        if (l.open > l.max + 0.07) { l.open = l.max + 0.07; l.v *= -0.3; }
        ch = true;
      }
      if (!l.held && (Math.abs(l.sway) > 0.002 || Math.abs(l.sv) > 0.01)) { l.sv += (-l.sway * 70 - l.sv * 7) * dt; l.sway += l.sv * dt; ch = true; }
      if (l.held) ch = true;
      // a leaf whose edge lies over one that is being pulled is lifted by it
      if (l.over) { const o = l.over.open, k = Math.max(0, Math.min(0.3, o * 0.55, (OPEN - o) * 0.4) - l.open); if (Math.abs(k - l.tug) > 0.001) { l.tug = k; ch = true; } }
      const breeze = Math.sin(t * 1.3 + j * 1.7) * 0.012 + this.shake * Math.sin(t * 26 + j * 2.1) * 0.055;
      if (ch || this.shake > 0 || (j + this.tick) % 3 === 0) {
        this.pose(l); l.item.rx += breeze; l.item.rz += breeze * 0.8;
        this.im?.userData.place(j, l.item); this.veins?.userData.place(j, l.item);
      }
    }
    this.tick = (this.tick + 1) % 3;
    this.im?.userData.commit(); this.veins?.userData.commit();
  }
  tick = 0;
  // from high up: no ink, no shadow (six bushes at once)
  light() { this.group.traverse((o) => { if (!o.isMesh) return; o.castShadow = false; if (o.material.side === T.BackSide) o.visible = false; }); }
}
