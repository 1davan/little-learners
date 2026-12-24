// Shared colour palette and the expressive face used by every character: eyes that blink, dart and squint, brows,
// a mouth that changes shape, blushing cheeks and running tears.
//
// Nothing here is swapped in and out. Each part is one small patch of geometry that is re-shaped and laid onto the
// head's own surface, so a smile melts into an "oh" and a blink is a lid coming down, not a squash.
//
// What games may touch (it keeps working as it always did):
//   setFace(face, 'happy' | 'calm' | 'joy' | 'sad' | 'angry' | 'scared' | ...)   the feeling; eases over about 0.25 s
//   face.userData.eyes[i].scale.y      1 = open, ~0.1 = closed (drawn as a soft lash line, not a flattened dot)
//   face.userData.eyes[i].rotation     where the eye looks
//   face.userData.smile                an object that sits at the mouth (for "where is the mouth")
import * as T from '../three.js';
import { toon, basic, mesh, geo, INK } from './toon.js';
import { scene, camera } from './stage.js';

export const C = {
  red: 0xff5a5a, blue: 0x4a90ff, yellow: 0xffd23f, green: 0x5fd068, orange: 0xff9f3f, purple: 0xa77bff,
  pink: 0xff8fc0, brown: 0xa8754d, lightBrown: 0xe0b98c, white: 0xfaf6ee, grey: 0xa4abbd, darkGrey: 0x7b8398,
  leaf: 0x58c45e, trunk: 0x8a5a3b, sky: 0x9ad8ff, tear: 0x7fd0ff, cheek: 0xff9eb5,
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;

// ---------- patches ----------
// A patch is a grid of columns (a = -1..1, left to right) and rows (b = -1..1, bottom to top) whose vertices are
// placed by a function each time its shape changes.
const patchIndex = new Map();
function indexFor(nu, nv) {
  const key = nu + ',' + nv;
  if (!patchIndex.has(key)) {
    const ix = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const p = j * (nu + 1) + i, q = p + nu + 1;
      ix.push(p, p + 1, q + 1, p, q + 1, q);
    }
    patchIndex.set(key, new Uint16Array(ix));
  }
  return new T.BufferAttribute(patchIndex.get(key), 1); // each patch owns its buffer, so disposing one never touches another
}
function patch(nu, nv, mat, { colors = false, normals = false } = {}) {
  const g = new T.BufferGeometry(), n = (nu + 1) * (nv + 1);
  g.setIndex(indexFor(nu, nv));
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
  if (colors) g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3), 3));
  if (normals) g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3));
  const m = new T.Mesh(g, mat);
  m.frustumCulled = false;
  m.userData.nu = nu; m.userData.nv = nv;
  return m;
}
const _p = [0, 0, 0], _c = [0, 0, 0];
function shape(m, fn) {
  const { nu, nv } = m.userData, P = m.geometry.attributes.position, K = m.geometry.attributes.color;
  let k = 0;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) {
    // columns bunch up toward the ends, where the outline curves most
    fn(Math.sin((i / nu - 0.5) * Math.PI), (j / nv) * 2 - 1, _p, _c);
    P.array[k * 3] = _p[0]; P.array[k * 3 + 1] = _p[1]; P.array[k * 3 + 2] = _p[2];
    if (K) { K.array[k * 3] = _c[0]; K.array[k * 3 + 1] = _c[1]; K.array[k * 3 + 2] = _c[2]; }
  }
  P.needsUpdate = true;
  if (K) K.needsUpdate = true;
  m.geometry.boundingSphere = m.geometry.boundingBox = null;
}
const rgb = (h) => new T.Color(h).toArray();
const INK3 = rgb(INK), GLOW3 = rgb(0x7a5670), WINE3 = rgb(0x8a3049);
const paint = () => basic(0xffffff, { vertexColors: true });

// a real teardrop (round below, drawn up to a point)
let tearGeoC = null;
function tearGeo() {
  if (!tearGeoC) {
    const pts = [];
    for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI; pts.push(new T.Vector2(Math.sin(a) * Math.pow(Math.sin(a / 2 + 0.0001), 1.6), -Math.cos(Math.PI - a) * 1.25)); }
    tearGeoC = new T.LatheGeometry(pts.map((p) => new T.Vector2(Math.max(0, p.x), p.y)), 18);
    tearGeoC.computeVertexNormals();
    tearGeoC.userData.shared = true;
  }
  return tearGeoC;
}

// ---------- feelings ----------
// mouth: w half width, c how far the corners turn up (- = down), up / dn how far it opens above / below the lip line
// brow: rot (+ = inner ends down, cross; - = inner ends up, worried), y height, bend (arched), on (0 = no brows)
// eye: [w, h] size, lid (1.2 = wide open, lower = the lid rests on the eye), tilt (+ = inner corner down, cross)
// arc: 1 = eyes shut in happy arcs. All as fractions of the face radius (eyes: of the eye).
const FACE = {
  happy: { w: 0.205, c: 0.15, up: 0, dn: 0, eye: [1, 1], cheeks: 1 },
  calm: { w: 0.165, c: 0.095, up: 0, dn: 0, eye: [1, 1], cheeks: 0 },
  joy: { w: 0.25, c: 0.085, up: 0, dn: 0.235, eye: [1, 1], arc: 1, cheeks: 1.1 },
  sad: { w: 0.15, c: -0.11, up: 0, dn: 0, rot: -0.46, y: 0.02, bend: 0.5, on: 1, eye: [1, 0.96], lid: 0.86, tilt: -0.34, cheeks: 0, tears: 1, quiver: 1 },
  angry: { w: 0.15, c: -0.06, up: 0, dn: 0, rot: 0.52, y: -0.05, bend: -0.45, on: 1.15, eye: [1.04, 1], lid: 0.52, tilt: 0.5, cheeks: 0 },
  scared: { w: 0.085, c: -0.01, up: 0.05, dn: 0.085, rot: -0.3, y: 0.15, bend: 0.7, on: 0.9, eye: [1.28, 1.3], cheeks: 0, quiver: 0.6 },
  // small acting beats used by the tap reactions
  surprise: { w: 0.09, c: 0, up: 0.075, dn: 0.1, rot: -0.08, y: 0.17, bend: 1, on: 0.8, eye: [1.2, 1.24], cheeks: 1 },
  shy: { w: 0.11, c: 0.07, up: 0, dn: 0, rot: -0.2, y: 0.1, bend: 0.8, on: 0, eye: [1, 1], lid: 0.78, tilt: -0.35, cheeks: 1.6 },
  yawn: { w: 0.13, c: 0, up: 0.1, dn: 0.17, rot: -0.2, y: 0.12, bend: 0.8, on: 0.7, eye: [1, 0.05], cheeks: 1 },
  sleepy: { w: 0.11, c: 0.045, up: 0, dn: 0, eye: [1, 1], lid: 0.3, tilt: -0.4, cheeks: 1 },
  sleep: { w: 0.085, c: 0.05, up: 0, dn: 0, eye: [1, 0.05], cheeks: 1 },
};
const PARAMS = ['w', 'c', 'up', 'dn', 'rot', 'y', 'bend', 'on', 'lid', 'tilt', 'arc', 'cheeks'];
const REST = { rot: 0, y: 0.08, bend: 0.6, on: 0, lid: 1.2, tilt: 0, arc: 0 };
const val = (d, k) => d[k] ?? REST[k] ?? 0;

export function setFace(face, emo) {
  const p = face.userData, d = FACE[emo] || FACE.happy;
  const was = p.emotion;
  p.emotion = emo;
  p.want = d;
  if (was !== emo) p.since = 0;
  for (const e of p.eyes) { e.scale.set(d.eye[0], d.eye[1], 1); e.visible = true; }
  // a change of heart often comes with a blink
  if (p.live && was !== emo && !d.arc && Math.random() < 0.6) blink(face);
}
// Close and open the eyes once (n times). Purely visual, so it never disturbs what a game is doing with them.
export function blink(face, n = 1) { const p = face.userData; if (!p.blinkQ) { p.blinkQ = n; p.bt = 0; } }
// The mouth opens and closes for a moment, as if it were speaking or calling.
export function talk(face, sec = 0.6) { face.userData.talk = Math.max(face.userData.talk || 0, sec); }

// ---------- making one ----------
// Options (all optional, set from Blender via c.face(..., key=value)):
//   mouth (false = no mouth, e.g. beaks), noseColor, eyeX / eyeY (eye spacing and height as a fraction of R),
//   eyeSize (multiplier), browY (brow height above the eyes, fraction of R), cheeks (false = none), cheekColor,
//   mouthY / mouthZ (move the mouth), surface(x, y) = the head's own front surface (else a sphere of radius R)
export function makeFace(R, { mouth = true, noseColor = null, eyeX = 0.36, eyeY = 0.12, eyeSize = 1, browY = 0.31, cheeks: showCheeks = true, cheekColor = null, mouthY = 0, mouthZ = 0, surface = null } = {}) {
  const f = new T.Group();
  const ball = (x, y) => Math.sqrt(Math.max(0.09 * R * R, R * R - x * x - y * y));
  const surf = surface || ball;
  const eyeR = 0.14 * R * eyeSize;
  // faces on things (letters, puzzle pieces, the sun) are small on screen: a bolder line and a wider mouth
  const p = { eyes: [], brows: [], tears: [], cheeks: [], R, eyeR, surf, bold: surface ? 1 : 1.32 };
  for (const s of [-1, 1]) {
    const x = s * eyeX * R, y = eyeY * R;
    // the socket is what games scale and turn; the drawn eye inside reads that as "how open" and "looking where"
    const e = new T.Group();
    e.position.set(x, y, surf(x, y));
    const d = patch(22, 12, paint(), { colors: true });
    const hi = patch(10, 8, basic(0xffffff)), hi2 = patch(8, 6, basic(0xffffff));
    d.add(hi, hi2);
    e.add(d);
    e.userData = { s, d, hi, hi2 };
    f.add(e); p.eyes.push(e);

    const b = patch(14, 4, paint(), { colors: true });
    b.userData.s = s; b.userData.x = x; b.userData.y = y + browY * R;
    // brows stay on the head: no higher than its edge (a crab's eye stalk, a frog's bump)
    b.userData.top = Infinity;
    if (surf.on) {
      let top = y;
      while (top < R && surf.on(x, top)) top += 0.02 * R;
      p.room = Math.min(1, (top - y) / (eyeR * 2.3)); // little room above the eye (eyes on stalks): it can't widen as far
      b.userData.top = top + (p.room < 0.95 ? 0.45 : -0.34) * eyeR; // ...and its brow rides on the rim, clear of the pupil
    }
    f.add(b); p.brows.push(b);

    const t = new T.Mesh(tearGeo(), toon(C.tear));
    const glint = new T.Mesh(geo.sphere(0.22, 8, 6), basic(0xffffff));
    glint.position.set(-0.28, -0.25, 0.72);
    t.add(glint);
    t.visible = false;
    t.userData.s = s;
    f.add(t); p.tears.push(t);

    const ch = patch(14, 6, toon(cheekColor ?? C.cheek), { normals: true });
    ch.userData.s = s;
    if (!showCheeks) ch.userData.off = true;
    f.add(ch); p.cheeks.push(ch);
  }
  if (noseColor !== null) {
    const n = mesh(noseGeo(), noseColor, { outline: 0 });
    n.scale.setScalar(0.105 * R);
    n.position.set(0, -0.06 * R, surf(0, -0.06 * R) + 0.01 * R);
    f.add(n);
  }
  if (mouth) {
    const my = -0.3 * R + mouthY;
    const m = new T.Group();
    m.position.set(0, my, surf(0, my) + mouthZ);
    p.lips = patch(30, 8, paint(), { colors: true });
    p.tongue = patch(14, 4, toon(0xff8299), { normals: true });
    const N = p.tongue.geometry.attributes.normal;
    for (let i = 0; i < N.count; i++) N.setXYZ(i, 0, 0.35, 0.94);
    m.add(p.lips, p.tongue);
    p.smile = m;
    f.add(m);
  }
  // live state: every parameter is a little spring chasing the current feeling
  p.v = {}; p.dv = {};
  p.gx = p.gy = 0; p.open = [1, 1]; p.wide = [1, 1];
  p.room ??= 1; p.since = 9; p.speak = false; p.gape = 0; p.syl = { t: 0, dur: 0, amp: 0 };
  p.nextBlink = 0.6 + Math.random() * 4; p.bt = 0; p.blinkQ = 0; p.lids = 1;
  p.dart = { t: 0, next: Math.random() * 2, x: 0, y: 0 };
  p.ph = Math.random() * 10; p.key = {};
  p.look = null;
  f.userData = p;
  setFace(f, 'happy');
  pose(f, 0, 0);
  track(f);
  return f;
}
let noseC = null;
function noseGeo() { // a soft rounded triangle, wider on top
  if (!noseC) {
    noseC = new T.SphereGeometry(1, 28, 20);
    const P = noseC.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i);
      P.setXYZ(i, P.getX(i) * (1.18 + y * 0.34), y * 0.84, P.getZ(i) * 0.72);
    }
    noseC.computeVertexNormals();
    noseC.userData.shared = true;
  }
  return noseC;
}

// ---------- what characters look at ----------
// The child's finger, for a couple of seconds after each touch (world space).
export const attention = { p: new T.Vector3(0, 1.5, 8), t: -99 };
const _ray = new T.Raycaster(), _pl = new T.Plane(new T.Vector3(0, 0, 1), -1), _hit = new T.Vector3();
function noteAttention(e) {
  _ray.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 }, camera);
  if (_ray.ray.intersectPlane(_pl, _hit)) { attention.p.copy(_hit); attention.t = performance.now() / 1000; }
}
window.addEventListener('pointerdown', noteAttention, true);
window.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'mouse') noteAttention(e); }, true);

// ---------- every frame ----------
const faces = new Set();
function track(f) {
  faces.add(f);
  // drawn again after a long time out of the scene: pick it up again
  f.userData.eyes[0].userData.d.onBeforeRender = () => { if (!f.userData.live) faces.add(f); };
}
function shown(o) { while (o.parent) { if (!o.visible) return false; o = o.parent; } return o === scene; }
function inScene(o) { while (o.parent) o = o.parent; return o === scene; }
// Called by the motion layer (creature.js) once heads are posed, just before each render.
export function updateFaces(dt, t) {
  for (const f of faces) {
    const p = f.userData;
    if (!shown(f)) {
      if (inScene(f)) { p.live = false; continue; }
      p.gone = (p.gone || 0) + 1;
      p.live = false;
      if (p.gone > 240) faces.delete(f);
      continue;
    }
    p.gone = 0;
    pose(f, dt, t);
    p.live = true;
  }
}

const _fw = new T.Vector3(), _fq = new T.Quaternion(), _d = new T.Vector3(), _iq = new T.Quaternion();
const BLINK = 0.21; // lid down in a third of it, up in the rest

function pose(f, dt, t) {
  const p = f.userData, D = p.want, snap = !p.live;
  const h = Math.min(dt, 1 / 30);
  // feelings: springs with a touch of overshoot, so a smile arrives instead of appearing
  for (const k of PARAMS) {
    const to = val(D, k);
    if (snap || p.v[k] === undefined) { p.v[k] = to; p.dv[k] = 0; continue; }
    const w = k === 'arc' || k === 'lid' ? 22 : k === 'cheeks' ? 9 : 17, z = k === 'arc' || k === 'lid' ? 1 : 0.68;
    p.dv[k] += ((to - p.v[k]) * w * w - 2 * z * w * p.dv[k]) * h;
    p.v[k] += p.dv[k] * h;
  }
  const v = p.v;

  // blinks: every few seconds, sometimes a half-blink or a quick double
  const asleep = p.eyes[0].scale.y < 0.3 && p.eyes[1].scale.y < 0.3;
  if (!p.blinkQ && !asleep && v.arc < 0.5) {
    p.nextBlink -= dt;
    if (p.nextBlink <= 0) { const r = Math.random(); p.blinkQ = r < 0.16 ? 2 : 1; p.half = r > 0.84; p.bt = 0; p.nextBlink = 1.8 + Math.random() * 3.6; }
  }
  p.lids = 1;
  if (p.blinkQ) {
    p.bt += dt / BLINK;
    const q = p.bt;
    if (q >= 1) { p.blinkQ--; p.bt = 0; if (!p.blinkQ) p.half = false; } else p.lids = 1 - (q < 0.34 ? smooth(0, 0.34, q) : 1 - smooth(0.42, 1, q)) * (p.half ? 0.5 : 1);
  }

  // the gaze: quick darts to the thing of interest, small restless ones in between; the head follows later
  if (snap || dt > 0) gaze(f, p, dt, snap);

  // eyes
  for (let i = 0; i < 2; i++) {
    const e = p.eyes[i], u = e.userData, d = u.d;
    const sx = Math.max(0.05, Math.abs(e.scale.x)), sy = Math.max(0.02, Math.abs(e.scale.y)), room = (v) => (v > 1 ? 1 + (v - 1) * p.room ** 2 : v);
    const k = snap ? 1 : Math.min(1, dt * 24);
    p.wide[i] += (room(sx) - p.wide[i]) * k; p.open[i] += (room(sy) - p.open[i]) * k;
    // undo the socket's own scale and turn: they are instructions, not transforms
    d.scale.set(1 / sx, 1 / sy, 1 / (e.scale.z || 1));
    let tx = 0, ty = 0;
    if (Math.abs(e.quaternion.w) < 0.99999) {
      _iq.copy(e.quaternion).invert(); d.quaternion.copy(_iq);
      _d.set(0, 0, 1).applyQuaternion(e.quaternion); tx = _d.x * 1.3; ty = _d.y * 1.3;
    } else d.quaternion.identity();
    drawEye(p, e, i, p.wide[i], p.open[i] * p.lids, clamp(p.gx + tx, -1.1, 1.1), clamp(p.gy + ty, -1.1, 1.1));
  }

  // brows
  for (const b of p.brows) {
    const on = clamp(v.on, 0, 1.3);
    b.visible = on > 0.04;
    if (!b.visible || !changed(p, 'b' + b.userData.s, on, v.rot, v.y, v.bend)) continue;
    drawBrow(p, b, on, v);
  }

  // speaking: syllables of uneven length and size, with little stops between words
  p.since += dt;
  let say = 0;
  if (p.talk > 0 || p.speak || p.syl.amp) {
    const y = p.syl;
    y.t += dt;
    if (y.t >= y.dur) {
      const more = p.talk > 0.1 || p.speak, stop = more && y.amp && Math.random() < 0.16;
      y.t = 0; y.dur = 0.1 + Math.random() * 0.09; y.amp = !more ? 0 : stop ? 0.001 : 0.5 + Math.random() * 0.5;
    }
    say = y.amp * Math.sin(Math.min(1, y.t / y.dur) * Math.PI) ** 0.8;
    if (p.talk > 0) p.talk -= dt;
  }
  // how far a beak should gape (0..1): the same feelings a mouth shows, and a laugh that chatters and dies down
  const laugh = v.arc > 0.5 ? 0.22 * Math.sin(p.since * 24) * Math.max(0, 1 - p.since / 0.9) : 0;
  p.gape = clamp(Math.max((Math.max(0, v.up) + Math.max(0, v.dn)) / 0.3 + laugh, say * 0.8), 0, 1);

  // mouth
  if (p.lips) {
    let { w, c, up, dn } = v;
    if (say) { dn += say * 0.12 * (1 - clamp(dn / 0.24, 0, 0.7)); up += say * 0.02; w *= 1 - say * 0.12; }
    const q = D.quiver && dt ? Math.sin(t * 21 + p.ph) * 0.006 * D.quiver * Math.max(0, Math.sin(t * 1.9 + p.ph)) : 0;
    c += q;
    if (changed(p, 'm', w, c, up, dn)) drawMouth(p, Math.max(0.03, w), c, Math.max(0, up), Math.max(0, dn));
  }

  // cheeks: they swell in with a smile
  for (const ch of p.cheeks) {
    const k = ch.userData.off ? 0 : clamp(v.cheeks, 0, 2) * (ch.userData.blush || 1);
    ch.visible = k > 0.06;
    if (ch.visible && changed(p, 'c' + ch.userData.s, k)) drawCheek(p, ch, k);
  }

  // tears well up at the eye, run down the cheek and fall, one side then the other
  p.wet = snap ? (D.tears ? 1 : 0) : clamp((p.wet || 0) + (D.tears ? dt * 3 : -dt * 4), 0, 1);
  if (D.tears && dt) p.tt = (p.tt || 0) + dt;
  for (const r of p.tears) {
    r.visible = p.wet > 0.02;
    if (!r.visible) continue;
    const s = r.userData.s, R = p.R, q = ((p.tt || 0) / 2.8 + (s > 0 ? 0.52 : 0.12)) % 1;
    const grow = smooth(0, 0.3, q) * (1 - smooth(0.88, 1, q)), run = smooth(0.24, 1, q);
    const ex = p.eyes[s < 0 ? 0 : 1].position;
    const x = ex.x + s * (p.eyeR * 0.55 + run * 0.05 * R), y = ex.y - p.eyeR * 0.95 - run * 0.3 * R;
    const k = 0.85 * p.eyeR * Math.max(0.001, grow * p.wet);
    r.scale.set(k, k * (1 + 0.25 * Math.sin(run * Math.PI)), k * 0.7);
    r.position.set(x, y, p.surf(x, y) + k * 0.35);
  }
}

// has this part's shape changed enough to redraw it?
function changed(p, key, ...n) {
  const o = p.key[key];
  if (o) { let d = 0; for (let i = 0; i < n.length; i++) d = Math.max(d, Math.abs(n[i] - o[i])); if (d < 0.0012) return false; }
  p.key[key] = n;
  return true;
}

function gaze(f, p, dt, snap) {
  const now = performance.now() / 1000;
  let tgt = p.look; // set by the motion layer for whole characters
  const chase = now - attention.t < 2.5;
  if (!tgt) tgt = chase ? attention.p : camera.position;
  f.getWorldPosition(_fw); f.getWorldQuaternion(_fq);
  _d.copy(tgt).sub(_fw).applyQuaternion(_fq.invert());
  let gx = clamp(Math.atan2(_d.x, Math.max(0.3, _d.z)) * 1.25, -1, 1);
  let gy = clamp(Math.atan2(_d.y, Math.max(0.3, Math.hypot(_d.x, _d.z))) * 1.25, -1, 0.8);
  // turned right away from it: look ahead instead of straining sideways
  if (_d.z < 0) { const k = clamp(1 + _d.z / (Math.abs(_d.x) + 0.5), 0, 1); gx *= k; gy *= k; }
  const m = p.dart;
  m.t += dt;
  if (m.t > m.next) { m.t = 0; m.next = 0.5 + Math.random() * 1.9; const r = Math.random() < 0.3 ? 0 : 0.2; m.x = (Math.random() - 0.5) * 2 * r; m.y = (Math.random() - 0.5) * 1.2 * r; }
  if (!chase) { gx = clamp(gx + m.x, -1, 1); gy = clamp(gy + m.y, -1, 1); }
  // eyes hold still, then jump: small drifts of the target don't pull them along
  if (p.tx === undefined || Math.hypot(gx - p.tx, gy - p.ty) > 0.09) {
    if (p.tx !== undefined && Math.abs(gx - p.tx) > 0.75 && Math.random() < 0.5) blink(f);
    p.tx = gx; p.ty = gy;
  }
  const k = snap ? 1 : Math.min(1, dt * 26);
  p.gx += (p.tx - p.gx) * k; p.gy += (p.ty - p.gy) * k;
}

// One eye: a glossy dome lying on the head. The upper lid comes down over it; nearly shut, it becomes a soft lash
// line that curves down (a blink, sleep) or up (a laugh).
function drawEye(p, e, i, wide, open, gx, gy) {
  const v = p.v, u = e.userData, r = p.eyeR, s = u.s;
  const arc = clamp(v.arc, 0, 1);
  const o = clamp(open, 0, 1), tall = Math.max(1, open);
  const shut = Math.max(1 - smooth(0.08, 0.36, o), smooth(0.45, 0.85, arc));
  if (!changed(p, 'e' + i, wide, o, tall, shut, gx * 0.4, gy * 0.4, v.lid, v.tilt, arc)) return;
  const bend = mix(-0.75, 1, arc);
  const W = r * wide * mix(0.97, 1.1, shut), H = r * tall * 1.06;
  const cx = e.position.x + gx * r * 0.3 * (1 - shut * 0.6), cy = e.position.y + gy * r * 0.24 * (1 - shut);
  const lidAt = (a) => Math.min(-1 + 2 * o + 0.42 * (1 - a * a), v.lid + v.tilt * a * s + 0.08 * (1 - a * a));
  const line = (a) => shut * (bend * 0.46 * (1 - a * a) - bend * 0.2 - (1 - arc) * 0.2) * r;
  shape(u.d, (a, b, P, K) => {
    const round = Math.sqrt(Math.max(0, 1 - a * a));
    let y = b * round;
    y = Math.min(y, Math.max(lidAt(a), -round));
    if (arc > 0) y = Math.max(y, Math.min(-1 + 1.7 * arc + 0.3 * (1 - a * a) - 0.2, round)); // a smile pushes the cheek up from below
    const lash = b * 0.23 * p.bold * Math.pow(Math.max(0, 1 - a ** 6), 0.5) * (0.72 + 0.28 * round);
    const Y = mix(y * H, lash * r + line(a), shut);
    const dome = Math.sqrt(Math.max(0, 1 - b * b)) * mix(round, Math.max(0, 1 - a ** 8), shut) * mix(0.42, 0.16, shut) * r;
    const x = cx + a * W, yy = cy + Y;
    P[0] = x - e.position.x; P[1] = yy - e.position.y; P[2] = p.surf(x, yy) - e.position.z + dome + 0.012 * p.R;
    // a warm glow low in the eye, like light through a marble
    const g = (1 - shut) * smooth(0.15, -0.75, b) * smooth(1, 0.35, Math.hypot(a, b)) * 0.75;
    K[0] = mix(INK3[0], GLOW3[0], g); K[1] = mix(INK3[1], GLOW3[1], g); K[2] = mix(INK3[2], GLOW3[2], g);
  });
  // catch-lights stay with the light, so they slide a little the other way across the eye. They are painted on the
  // dome itself (never a bead on top of it), so from the side they don't stand out past the eye.
  const place = (m, ax, ay, size) => {
    let A = ax - gx * 0.14, B = ay - gy * 0.12;
    const far = Math.hypot(A, B), most = 0.88 - size;
    if (far > most) { A *= most / far; B *= most / far; }
    const top = lidAt(A);
    B = Math.min(B, top - size * 1.1);
    const k = (1 - smooth(0.02, 0.3, shut)) * smooth(-0.75, -0.2, top - size) * (1 - smooth(0.05, 0.4, arc));
    m.visible = k > 0.05;
    if (!m.visible) return;
    shape(m, (a, b, P) => {
      const u1 = A + a * size * k, v1 = B + b * Math.sqrt(Math.max(0, 1 - a * a)) * size * k;
      const x = cx + u1 * W, y = cy + v1 * H;
      P[0] = x - e.position.x; P[1] = y - e.position.y;
      P[2] = p.surf(x, y) - e.position.z + Math.sqrt(Math.max(0, 1 - u1 * u1 - v1 * v1)) * 0.42 * r + 0.012 * p.R + 0.025 * r;
    });
  };
  place(u.hi, 0.3, 0.38, 0.33);
  place(u.hi2, -0.34, -0.34, 0.15);
}

function drawBrow(p, b, on, v) {
  const { s, x, y } = b.userData, R = p.R, k = Math.min(1, on);
  const len = 1.4 * p.eyeR * (0.45 + 0.55 * k), th = 0.31 * p.eyeR * on, rim = b.userData.top - len * Math.abs(Math.sin(v.rot)) * 0.5, Yb = p.room < 0.95 ? rim : Math.min(y + v.y * R, rim);
  const cos = Math.cos(v.rot * s), sin = Math.sin(v.rot * s);
  shape(b, (a, c, P, K) => {
    const out = a * s; // + = the outer end: finer there, fuller at the inner end
    const half = th * Math.pow(Math.max(0, 1 - Math.abs(a) ** 5), 0.5) * (1 - 0.32 * out);
    const lx = a * len, ly = c * half + v.bend * 0.5 * p.eyeR * (0.55 - a * a);
    const X = x + lx * cos - ly * sin, Y = Yb + lx * sin + ly * cos;
    P[0] = X; P[1] = Y; P[2] = p.surf(X, Y) + 0.012 * R + 0.2 * p.eyeR * Math.sqrt(Math.max(0, 1 - c * c)) * k;
    K[0] = INK3[0]; K[1] = INK3[1]; K[2] = INK3[2];
  });
}

function drawMouth(p, w, c, up, dn) {
  const R = p.R, M = p.smile.position, open = smooth(0.02, 0.12, up + dn);
  const t = mix(0.042, 0.025, open) * p.bold;
  w *= 1 + (p.bold - 1) * 0.4 * (1 - open); c *= p.bold;
  const mid = (a) => c * Math.abs(a) ** 2.2 - c * 0.35;
  const base = (x, y) => p.surf(M.x + x, M.y + y) - p.surf(M.x, M.y);
  const upper = (a) => mid(a) + up * Math.sqrt(Math.max(0, 1 - a * a)), lower = (a) => mid(a) - dn * Math.sqrt(Math.max(0, 1 - a * a));
  shape(p.lips, (a, b, P, K) => {
    const th = t * Math.pow(Math.max(0, 1 - Math.abs(a) ** 9), 0.5) * (0.82 + 0.18 * (1 - a * a));
    const x = a * w * R, y = mix(lower(a) - th, upper(a) + th, b * 0.5 + 0.5) * R;
    P[0] = x; P[1] = y; P[2] = base(x, y) + 0.012 * R + 0.02 * R * (1 - b * b) * (1 - open * 0.7);
    const g = open * smooth(1, 0.72, Math.abs(b)) * smooth(1, 0.8, Math.abs(a));
    K[0] = mix(INK3[0], WINE3[0], g); K[1] = mix(INK3[1], WINE3[1], g); K[2] = mix(INK3[2], WINE3[2], g);
  });
  const show = smooth(0.06, 0.16, dn);
  p.tongue.visible = show > 0.02;
  if (!p.tongue.visible) return;
  shape(p.tongue, (a, b, P) => {
    const A = a * 0.68, lo = lower(A) + 0.004, hump = dn * 0.5 * show * Math.sqrt(Math.max(0, 1 - a * a)) * (1 - 0.1 * Math.exp(-a * a * 18));
    const x = A * w * R, y = (lo + hump * (b * 0.5 + 0.5)) * R;
    P[0] = x; P[1] = y; P[2] = base(x, y) + 0.03 * R + 0.012 * R * (1 - b * b);
  });
}

function drawCheek(p, ch, k) {
  const R = p.R, s = ch.userData.s, cx = s * 0.58 * R, cy = -0.12 * R, N = ch.geometry.attributes.normal;
  const g = k < 1 ? k * (2 - k) : 1 + (k - 1) * 0.45;
  let i = 0;
  shape(ch, (a, b, P) => {
    const x = cx + a * 0.135 * R * g, y = cy + b * 0.085 * R * g * Math.sqrt(Math.max(0, 1 - a * a));
    const z = p.surf(x, y);
    P[0] = x; P[1] = y; P[2] = z + 0.007 * R + 0.012 * R * (1 - a * a) * (1 - b * b);
    const l = Math.hypot(x, y, R) || 1;
    N.setXYZ(i++, x / l, y / l, R / l);
  });
  N.needsUpdate = true;
}
