// Ice rescue: the warm and cold things she can hold. Each is a small actor: it rests at its home (floating, or on a
// heap of snow), sits exactly under her finger while she holds it, and drifts back when she lets go.
import * as T from '../three.js';
import { propModel } from '../engine/prop-models.js';
import { camera, screenToPlaneZ, project, screenRadius } from '../engine/stage.js';
import { setFace } from '../engine/faces.js';
import { glow } from '../engine/scenery.js';
import { softLight } from './melt-stage.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// kind: model, how tall it is made, hot or cold, floats or stands, turn (so its best side shows)
const KIND = {
  sun: { model: 'prop_melt_sun', h: 1.5, hot: true, floats: true },
  cloud: { model: 'prop_cloud', h: 1.12, hot: false, floats: true },
  cocoa: { model: 'prop_melt_cocoa', h: 1.05, hot: true, ry: -0.35 },
  soup: { model: 'prop_word_soup', h: 1.0, hot: true, ry: 0.2 },
  candle: { model: 'prop_word_candle', h: 1.2, hot: true, ry: -0.3 },
  kettle: { model: 'prop_word_kettle', h: 1.2, hot: true, ry: -0.2 },
  ice: { model: 'prop_word_ice', h: 1.0, hot: false, ry: -0.25 },
  snowball: { model: 'prop_melt_snowball', h: 1.05, hot: false, ry: 0.2 },
  icecream: { model: 'prop_word_icecream', h: 1.4, hot: false, ry: 0 },
  lolly: { model: 'prop_word_lolly', h: 1.3, hot: false, ry: -0.3 },
};
const _v = new T.Vector3();

export class Tool {
  constructor(id, home, game, scale = 1) {
    const k = { ...KIND[id] }; k.h *= scale;
    this.id = id; this.hot = k.hot; this.floats = !!k.floats; this.game = game;
    const g = (this.obj = new T.Group()), sway = (this.sway = new T.Group()), m = propModel(k.model);
    g.add(sway);
    if (m) {
      this.model = m.userData.model;
      const b = boxOf(m), s = Math.min(k.h / (b.max.y - b.min.y), (id === 'sun' ? 9 : scale < 1 ? 1.3 : 1.6) / (b.max.x - b.min.x)); k.h = s * (b.max.y - b.min.y); // (the face's own parts don't count)
      m.scale.setScalar(s); b.min.multiplyScalar(s); b.max.multiplyScalar(s);
      const c = b.getCenter(new T.Vector3());
      const turn = new T.Group(); turn.rotation.y = k.ry || 0; m.position.copy(c).negate(); turn.add(m); sway.add(turn);
      this.r = Math.max(b.max.x - b.min.x, b.max.y - b.min.y) / 2; this.half = k.h / 2;
      this.face = this.model.userData.face || null; this.rays = this.model.userData.bones?.rays || null;
    }
    if (id === 'sun') { this.gl = glow(0xffa63d, 3.4, 0.42); this.gl.position.z = -0.35; this.gl.renderOrder = 4; g.add(this.gl); }
    this.home = home.clone(); if (!this.floats) this.home.y += this.half;
    this.pos = this.home.clone(); this.vel = new T.Vector3(); this.lean = 0; this.big = 1; this.size = 1; this.spin = 0; this.glad = 0;
    this.held = 0; this.wait = 0; this.t = Math.random() * 9; this.puffT = 0; this.hopT = -1; this.goal = null; this.lx = 0;
    this.small = Math.min(1, (id === 'sun' ? 0.48 : 0.42) / this.r); this.near = 1; this.shine = 0; // near: smaller as it comes closer, so it keeps its size on the screen
    g.position.copy(this.pos);
  }
  // is a screen point on it? (generous: a finger is wide)
  hit(x, y) { if (!this.obj.visible || this.away) return 9; const c = project(this.pos); return Math.hypot(c.x - x, c.y - y) / Math.max(screenRadius(this.pos, this.r) * 1.2, Math.min(innerWidth, innerHeight) * 0.085); }
  // put it exactly under the finger, on the plane in front of what she is working on
  to(x, y, z) {
    const p = screenToPlaneZ(x, y, z); if (!p) return;
    const low = (this.floats ? this.r : this.half) * this.small * 0.9 + 0.04, c = camera.position; let near = 1;
    if (p.y < low) { // down by the snow it comes toward her instead of sinking in, and is still under her finger
      const k = (low - c.y) / (p.y - c.y), z0 = z; z = Math.min(c.z - 2.6, c.z + (p.z - c.z) * k); p.set(c.x + (p.x - c.x) * k, low, z); near = (c.z - z) / (c.z - z0);
    }
    this.lean = clamp(this.lean + (p.x - this.pos.x) * -0.35, -0.4, 0.4);
    this.near = near; this.pos.set(p.x, p.y, z); this.vel.set(0, 0, 0); this.obj.position.copy(this.pos); this.wait = 0.55;
  }
  hop() { if (this.hopT < 0) this.hopT = 0; }
  update(dt, puffs, flakes) {
    this.t += dt;
    if (!this.held) {
      this.wait -= dt;
      const to = this.goal || (this.wait <= 0 ? this.home : null);
      if (to) { // a soft spring: no snap, no overshoot
        const w = this.goal ? 9 : 5.2;
        for (const a of ['x', 'y', 'z']) { const x = this.pos[a] - to[a], e = Math.exp(-w * dt), k = this.vel[a] + w * x; this.pos[a] = to[a] + (x + k * dt) * e; this.vel[a] = (this.vel[a] - w * k * dt) * e; }
      }
    }
    this.lean *= Math.exp(-7 * dt);
    if (!this.held) this.near += (1 - this.near) * Math.min(1, dt * 6);
    const near = this.held ? 1 : this.wait > 0 && !this.goal ? 1 : 0, want = (near ? this.small : 1) * this.size * this.near; this.big += (want - this.big) * Math.min(1, dt * 14);
    let up = this.floats && !this.held ? Math.sin(this.t * 1.7) * 0.05 : 0, sq = 0;
    if (this.hopT >= 0) { this.hopT += dt / 0.7; const p = this.hopT; if (p >= 1) this.hopT = -1; else { up += p > 0.2 && p < 0.8 ? 0.34 * Math.sin(((p - 0.2) / 0.6) * Math.PI) : 0; sq = p < 0.2 ? -0.1 * Math.sin((p / 0.2) * Math.PI) : p > 0.8 ? -0.09 * Math.sin(((p - 0.8) / 0.2) * Math.PI) : 0.04; } }
    this.obj.position.copy(this.pos); this.obj.position.y += up + (this.floats ? 0 : sq * this.half);
    // "this one": a warm light close round it (never over anyone else) and a slow swell
    this.shine = Math.max(0, this.shine - dt); const sh = this.shine > 0 && !near && !this.away ? 1 : 0; this.sh = (this.sh || 0) + (sh - (this.sh || 0)) * Math.min(1, dt * 5);
    if (this.sh > 0.01 && !this.ring) { this.ring = softLight(0xffb42e, 1); this.ring.position.z = -Math.min(0.5, this.r * 0.7); this.obj.add(this.ring); }
    if (this.ring) { const s = this.r * this.big * (2.75 + 0.2 * Math.sin(this.t * 4)); this.ring.scale.set(s, s, 1); this.ring.material.opacity = 0.9 * this.sh; this.ring.visible = this.sh > 0.01; }
    const b = this.big * (1 + 0.05 * this.sh * Math.sin(this.t * 4));
    this.sway.rotation.z = this.lean; this.sway.scale.set(b * (1 - sq * 0.5), b * (1 + sq), b * (1 - sq * 0.5));
    this.glad = Math.max(0, this.glad - dt);
    if (this.rays) { this.spin += dt * (0.25 + (this.held ? 0.9 : 0) + (this.glad > 0 ? 1.6 : 0)); this.rays.rotation.z = Math.sin(this.spin * 1.0) * 0.26; const s = 1 + Math.sin(this.t * 3.1) * 0.03; this.rays.scale.set(s, s, 1); }
    if (this.gl) { this.gl.material.opacity = (near ? 0.16 : 0.34) + Math.sin(this.t * 2.3) * 0.03; const s = 3.4 * this.big * this.big; this.gl.scale.set(s, s, 1); }
    if (this.face) { const e = this.glad > 0 ? 'joy' : 'happy'; if (this.face.userData.emotion !== e) setFace(this.face, e); }
    // hot things steam, cold things drop frost: the difference she can see without a word
    if (this.obj.visible && !this.away) {
      this.puffT -= dt;
      if (this.puffT <= 0) {
        const p = this.obj.position;
        if (this.hot && !this.floats) { this.puffT = 0.3; puffs.add(p.x + (Math.random() - 0.5) * this.r * 0.7, p.y + this.half * 0.85, p.z + 0.1, { vy: 0.5, s: 0.34, life: 1.3, a: 0.6 }); }
        else if (!this.hot) { this.puffT = 0.24; flakes.add(p.x + (Math.random() - 0.5) * this.r * 1.7, p.y - this.half * (this.floats ? 0.6 : -0.3), p.z + 0.25, { vy: -0.55, s: 0.13 + Math.random() * 0.06, life: 1.2, a: 0.95, floor: p.y - this.half * 3 }); }
        else this.puffT = 9;
      }
    }
  }
}

// the box round what is really drawn (hidden layers and the code face's helpers left out)
export function boxOf(o) {
  const b = new T.Box3(); o.updateMatrixWorld(true);
  o.traverse((m) => {
    if (!m.isMesh || m.userData.outline || !m.visible || !m.geometry.attributes.position) return;
    if (!m.isSkinnedMesh) { for (let p = m; p; p = p.parent) if (p.name === 'face_anchor') return; }
    const P = m.geometry.attributes.position, st = P.count > 1200 ? 2 : 1;
    for (let i = 0; i < P.count; i += st) { m.getVertexPosition(i, _v); b.expandByPoint(_v.applyMatrix4(m.matrixWorld)); }
  });
  return b;
}
