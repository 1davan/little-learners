// Music corner: the bandstand around the instruments: floor and curtain, the loop button and its eight lamps, the record
// shelf, the star, and where everything stands. Places are worked out from the real camera and each thing's real size, so
// the instrument in front and everything she needs is whole on any screen from 4:3 to wide.
import * as T from '../three.js';
import { propModel } from '../engine/prop-models.js';
import { toonUnique } from '../engine/toon.js';
import { camera, setCamera, project } from '../engine/stage.js';
import { STEP_Y } from './music-paths.js';

export const CAM = { pos: new T.Vector3(0, 8, 15.5), look: new T.Vector3(0, 2.36, 0) };
export const COL = [0xff9a3c, 0x6f86ff, 0xf2554c, 0x35bfae]; // guitar, piano, drums, xylophone
const CURTAIN = [0x58b7b0, 0xd9705f, 0x4a5aa8];
const _p = new T.Vector3();

export function makeStage(level) {
  const g = new T.Group(), m = propModel('prop_music_stage');
  g.add(m);
  const c = m.userData.model.userData.layers.curtain;
  c.mesh.material = toonUnique(CURTAIN[level], { vertexColors: true, side: T.DoubleSide });
  c.outline.visible = false;
  c.mesh.castShadow = false;
  return g;
}

// ---------- fitting things to the screen ----------
const corner = (b, i, s, pos) => _p.set(b[i & 1] * s + pos.x, b[2 + ((i >> 1) & 1)] * s + pos.y, b[4 + ((i >> 2) & 1)] * s + pos.z);
function bounds(b, s, pos) {
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (let i = 0; i < 8; i++) { const q = project(corner(b, i, s, pos)), x = q.x / innerWidth, y = q.y / innerHeight; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, x1, y0, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2 };
}
// Stand a box on height y (z fixed, or found so that its lowest edge is at `bottom`), centred at cx, as big as w x h allows.
// All in fractions of the screen.
export function place(box, { cx, w, h, y = 0, z = null, bottom = 0.965 }) {
  const pos = new T.Vector3(0, y, z ?? 3);
  let lo = 0.1, hi = 2.6, b;
  for (let i = 0; i < 22; i++) {
    const s = (lo + hi) / 2;
    for (let k = 0; k < 5; k++) {
      if (z === null) { let a = -4, c = 11; for (let j = 0; j < 16; j++) { pos.z = (a + c) / 2; b = bounds(box, s, pos); if (b.y1 < bottom) a = pos.z; else c = pos.z; } }
      b = bounds(box, s, pos);
      const px = project(_p.copy(pos)).x / innerWidth, px1 = project(_p.copy(pos).setX(pos.x + 1)).x / innerWidth;
      pos.x += (cx - b.cx) / (px1 - px);
    }
    if (b.w > w || b.h > h) hi = s; else lo = s;
  }
  return { pos, s: lo, b: bounds(box, lo, pos) };
}
// The room a friend takes up: its solid parts as a box in its own units (no outline, no soft shadow).
export function solidBox(o) {
  const all = new T.Box3(), b = new T.Box3(), s = o.scale.x, p = o.position;
  o.updateWorldMatrix(true, true);
  o.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && !m.userData.outline && !m.material.transparent && m.material.side !== T.BackSide) all.union(b.setFromObject(m)); });
  return [all.min.x - p.x, all.max.x - p.x, all.min.y - p.y, all.max.y - p.y, all.min.z - p.z, all.max.z - p.z].map((v) => v / s);
}
export function aimCamera() { setCamera(CAM.pos, CAM.look); camera.updateProjectionMatrix(); }

// ---------- the loop button ----------
// States: 'off' (a red dot: tap to record), 'armed' (the dot breathes: it is waiting for her first note),
// 'rec' (eight red lamps fill up), 'loop' (a turning arrow in the instrument's colour; one lamp runs round with the beat)
const LEAN = (64 * Math.PI) / 180, LY = 1.5, LZ = 0.35;
export class LoopButton {
  constructor() {
    this.g = propModel('prop_music_loop');
    this.box = [-1.25, 1.25, 0, 2.7, -0.75, 1.1];
    const m = this.g.userData.model, L = m.userData.layers;
    this.cap = m.userData.bones.cap; this.capY = this.cap.position.clone();
    this.dot = L.dot; this.arrow = L.arrow;
    this.dot.mesh.material = toonUnique(0xf23c38, { vertexColors: true });
    this.arrow.mesh.material = toonUnique(0xffffff, { vertexColors: true });
    this.lamps = new T.InstancedMesh(new T.SphereGeometry(0.135, 14, 10), new T.MeshBasicMaterial({ color: 0xffffff }), 8);
    this.glow = new T.InstancedMesh(new T.PlaneGeometry(0.95, 0.95), new T.MeshBasicMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: T.AdditiveBlending }), 8);
    const M = new T.Matrix4(), R = new T.Matrix4().makeRotationX(LEAN), F = new T.Matrix4().makeRotationX(LEAN - Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const a = Math.PI - (i * Math.PI) / 4; // the first lamp is at the top, then clockwise
      _p.set(Math.sin(a) * 0.93, 0.0, Math.cos(a) * 0.93).applyMatrix4(R).add(new T.Vector3(0, LY, LZ));
      this.lamps.setMatrixAt(i, M.makeTranslation(_p.x, _p.y, _p.z));
      this.glow.setMatrixAt(i, M.makeTranslation(_p.x, _p.y + 0.08, _p.z + 0.16).multiply(F));
      this.lamps.setColorAt(i, new T.Color(0x7a6a90)); this.glow.setColorAt(i, new T.Color(0));
    }
    this.lamps.frustumCulled = this.glow.frustumCulled = false; this.glow.renderOrder = 2;
    this.g.add(this.lamps, this.glow);
    this.dim = new T.Color(0x75658c); this.warm = new T.Color(0xffe58a); this.red = new T.Color(0xff5148); this.own = new T.Color(); this.c = new T.Color();
    this.level = new Float32Array(8); this.key = -1;
    this.pressX = 0; this.pressV = 0; this.state = '';
    this.set('off', 0);
  }
  set(state, inst) {
    if (state === this.state && inst === this.inst) return;
    this.state = state; this.inst = inst;
    const loop = state === 'loop';
    this.arrow.mesh.visible = this.arrow.outline.visible = loop; this.dot.mesh.visible = this.dot.outline.visible = !loop;
    this.own.setHex(COL[inst]); this.arrow.mesh.material.color.setHex(COL[inst]);
  }
  press() { this.pressV = 14; }
  // lap: 0..8 beats into the lap she is hearing (or recording)
  update(dt, t, lap, on) {
    this.pressV += (-700 * this.pressX - 30 * this.pressV) * dt; this.pressX += this.pressV * dt;
    const breathe = this.state === 'armed' ? 0.5 + 0.5 * Math.sin(t * 6) : 0, push = Math.max(-0.04, this.pressX) * 0.35;
    const k = 1 + breathe * 0.09;
    this.cap.position.set(this.capY.x, this.capY.y - push * Math.cos(LEAN) * 1, this.capY.z - push * Math.sin(LEAN));
    this.cap.scale.set(k, 1, k);
    if (this.state === 'loop' && on) this.spin = (this.spin || 0) - dt * 1.1;
    this.cap.rotation.y = this.state === 'loop' ? this.spin || 0 : 0;
    if (this.dot.mesh.visible) this.dot.mesh.material.color.setHex(0xf23c38).lerp(_white, this.state === 'armed' ? breathe * 0.35 : 0);
    const b = Math.floor(lap), f = lap - b;
    for (let i = 0; i < 8; i++) {
      let want = 0;
      if (this.state === 'rec') want = i < b ? 0.8 : i === b ? 1 : 0;
      else if (this.state === 'armed') want = 0.12 + 0.2 * breathe;
      else if (on) want = i === b ? 1 - f * 0.45 : 0;
      this.level[i] += (want - this.level[i]) * Math.min(1, dt * (want > this.level[i] ? 40 : 9));
      const col = this.state === 'rec' || this.state === 'armed' ? this.red : this.state === 'loop' ? this.own : this.warm;
      this.lamps.setColorAt(i, this.c.copy(this.dim).lerp(col, Math.min(1, this.level[i] * 1.2)).lerp(_white, this.level[i] * 0.3));
      this.glow.setColorAt(i, this.c.copy(col).multiplyScalar(this.level[i] * 0.55));
    }
    this.lamps.instanceColor.needsUpdate = this.glow.instanceColor.needsUpdate = true;
  }
}
const _white = new T.Color(0xffffff);
let gtex = null;
function glowTex() {
  if (gtex) return gtex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = r; x.fillRect(0, 0, 64, 64);
  gtex = new T.CanvasTexture(c); gtex.userData.shared = true;
  return gtex;
}

// ---------- records ----------
// The label shows which instruments are on it: little pictures drawn in each one's colour.
const DRAW = [
  (x) => { x.rotate(-0.7); x.beginPath(); x.ellipse(0, 9, 10, 9, 0, 0, 7); x.ellipse(0, -2, 7.5, 7, 0, 0, 7); x.fill(); x.fillRect(-2.2, -24, 4.4, 22); x.fillRect(-4, -27, 8, 6); x.fillStyle = '#fff3dc'; x.beginPath(); x.arc(0, 2, 3.4, 0, 7); x.fill(); },
  (x) => { x.fillRect(-17, -13, 34, 26); x.fillStyle = '#fffaf0'; for (let i = 0; i < 4; i++) x.fillRect(-14.5 + i * 7.4, -5, 6.4, 15); x.fillStyle = '#35304a'; for (const i of [0, 1, 2]) x.fillRect(-10 + i * 7.4, -5, 4.4, 8); },
  (x) => { x.beginPath(); x.ellipse(0, 8, 15, 6.5, 0, 0, 7); x.fill(); x.fillRect(-15, -7, 30, 15); x.fillStyle = '#fff3dc'; x.beginPath(); x.ellipse(0, -7, 15, 6.5, 0, 0, 7); x.fill(); x.lineWidth = 2.4; x.strokeStyle = '#c98a50'; x.beginPath(); x.moveTo(4, -9); x.lineTo(16, -21); x.moveTo(-4, -9); x.lineTo(-16, -21); x.stroke(); },
  (x) => { ['#f4524d', '#ffb52f', '#64c85a', '#3f9cf0'].forEach((c, i) => { x.fillStyle = c; x.fillRect(-16 + i * 8.4, -14 + i * 2.6, 6.8, 28 - i * 5.2); }); },
];
function labelTex(song) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), parts = [0, 1, 2, 3].filter((i) => song.p[i]), n = parts.length;
  x.fillStyle = ['#ffe9b8', '#cfe9ff', '#ffd6cf', '#d7f2d0'][(song.id || 0) % 4]; x.fillRect(0, 0, 128, 128);
  const spots = [[[64, 64]], [[37, 64], [91, 64]], [[64, 34], [37, 84], [91, 84]], [[41, 39], [87, 39], [41, 88], [87, 88]]][n - 1], k = [2.1, 1.45, 1.26, 1.18][n - 1];
  parts.forEach((i, j) => { x.save(); x.translate(spots[j][0], spots[j][1]); x.scale(k, k); x.fillStyle = '#' + COL[i].toString(16).padStart(6, '0'); DRAW[i](x); x.restore(); });
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function makeRecord(song) {
  const r = propModel('prop_music_record');
  const l = new T.Mesh(new T.CircleGeometry(0.4, 36), new T.MeshBasicMaterial({ map: labelTex(song) }));
  l.position.z = 0.043;
  r.add(l);
  r.userData.song = song;
  return r;
}
export const rackSpot = (k, out) => out.set((k % 2 ? 0.5 : -0.5) * 1.12, 0.42 + 1.8 + (1 - Math.floor(k / 2)) * 1.12, 0.17);
export const RACK_BOX = [-1.28, 1.28, 0, 4.05, -0.4, 0.42];
export const STAR_BODY = [-0.6, 0.6, -0.8, 0.85, -0.2, 0.2]; // (its points, without the empty corners)
export const STAR_BOX = [-0.85, 0.85, -0.8, 0.85, -0.2, 0.2];
