// Rigged creatures built in Blender (tools/blender) and loaded from app/assets/models/*.glb.
// Each one is a single smooth skinned mesh with a skeleton. On top of the skeleton the game adds:
//  - toon shading from the painted vertex colours, plus an inked outline that bends with the skin
//  - the expressive code face (eyes, brows, mouth, tears) mounted on the head bone, so setFace() works
//  - life: gaits, look-at, breathing, idle acts, tap reactions and spring physics on floppy chains (ears, tails, trunks).
//    All of it is a visual layer put on just before each render and taken off right after (see the motion layer below).
import * as T from '../three.js';
import { GLTFLoader } from '../../vendor/addons/GLTFLoader.js';
import { clone as skClone } from '../../vendor/addons/SkeletonUtils.js';
import { toon, toonUnique, inkOutline } from './toon.js';
import { makeFace, updateFaces, attention, talk } from './faces.js';
import { voiceBusy } from './speech.js';
import { scene, onFrame, onBeforeRender, onAfterRender, camera } from './stage.js';

const templates = new Map();
const SPRING_RE = /^(ear|tail|trunk|antenna|mane|comb|wattle|tuft|forelock|cheek|wing|bell|hat|plate)/;
const HIDDEN = /^(cloth|crack|print_|shell_)/; // layers that wait to be shown (clothes, cracks in an egg, footprints)

export async function loadCreatures() {
  let list = [];
  try { list = await (await fetch('assets/models/index.json')).json(); } catch (e) { console.warn('no creature models', e); return; }
  const loader = new GLTFLoader();
  await Promise.all(list.map(async (kind) => {
    try {
      const gltf = await loader.loadAsync(`assets/models/${kind}.glb`);
      templates.set(kind, prepare(gltf.scene, kind));
    } catch (e) { console.error('model failed', kind, e); }
  }));
}
export function hasCreature(kind) { return templates.has(kind); }
export function creatureKinds() { return [...templates.keys()]; }

// ---------- materials ----------
const skinMat = toon(0xffffff, { vertexColors: true });
const outlineMats = new Map();
function outlineMat(th) {
  if (!outlineMats.has(th)) { const m = inkOutline(th, true); m.userData.shared = true; outlineMats.set(th, m); }
  return outlineMats.get(th);
}

// Outlines are pushed out along normals. At a hard edge a vertex is split into copies with different normals, so
// the push tears the ink open there. Give those few models an outline geometry whose normals are averaged.
function outlineGeo(geo) {
  if (geo.userData.ink) return geo.userData.ink;
  const P = geo.attributes.position, N = geo.attributes.normal, sum = new Map(), keys = new Array(P.count);
  let split = false;
  for (let i = 0; i < P.count; i++) {
    const k = Math.round(P.getX(i) * 5e3) + ',' + Math.round(P.getY(i) * 5e3) + ',' + Math.round(P.getZ(i) * 5e3);
    keys[i] = k;
    const a = sum.get(k);
    if (!a) sum.set(k, [N.getX(i), N.getY(i), N.getZ(i)]);
    else { if (a[0] * N.getX(i) + a[1] * N.getY(i) + a[2] * N.getZ(i) < 0.97 * Math.hypot(...a)) split = true; a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i); }
  }
  if (!split) return (geo.userData.ink = geo);
  const g = new T.BufferGeometry();
  for (const [k, v] of Object.entries(geo.attributes)) if (k !== 'normal') g.setAttribute(k, v);
  g.setIndex(geo.index);
  const n = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const a = sum.get(keys[i]), l = Math.hypot(...a) || 1; n[i * 3] = a[0] / l; n[i * 3 + 1] = a[1] / l; n[i * 3 + 2] = a[2] / l; }
  g.setAttribute('normal', new T.BufferAttribute(n, 3));
  g.userData.shared = true;
  return (geo.userData.ink = g);
}

function prepare(root, kind) {
  // creature settings saved on the armature in Blender (extras) -> root.userData
  root.traverse((o) => { if (o !== root && o.userData && o.userData.kind) Object.assign(root.userData, o.userData); });
  root.traverse((o) => {
    if (o.isMesh) {
      o.material = skinMat;
      o.castShadow = o.receiveShadow = true;
      o.geometry.userData.shared = true;
      o.frustumCulled = false; // skinned bounds don't follow bones
    }
  });
  return root;
}

// ---------- making one ----------
export function makeCreature(kind) {
  const tpl = templates.get(kind);
  const inner = skClone(tpl);
  const g = new T.Group();
  g.add(inner);
  const bones = {}, anchors = {};
  let skin = null, faceNode = null;
  const skins = [];
  inner.traverse((o) => {
    if (o.isBone) bones[o.name.replace(/[._]/g, '')] = o; // ear.L.1 -> earL1
    if (o.isSkinnedMesh) skins.push(o);
    if (o.name === 'face_anchor') faceNode = o;
  });
  skin = skins.find((m) => m.name === kind) || skins.find((m) => !/^cloth/.test(m.name)) || skins[0];
  // outline: a second skinned mesh on the same skeleton, pushed out along normals, back faces only
  const layers = {};
  const th = (tpl.userData.outline ?? 0.028);
  for (const m of skins) {
    const ol = new T.SkinnedMesh(outlineGeo(m.geometry), outlineMat(m === skin ? th : th * 0.8));
    ol.bind(m.skeleton, m.bindMatrix);
    ol.frustumCulled = false;
    ol.userData.outline = true;
    m.parent.add(ol);
    ol.position.copy(m.position); ol.quaternion.copy(m.quaternion); ol.scale.copy(m.scale);
    if (m !== skin) {
      const name = m.name.replace(/\.\d+$/, '');
      layers[name] = { mesh: m, outline: ol };
      if (HIDDEN.test(name)) { m.visible = false; ol.visible = false; }
    }
  }
  g.updateMatrixWorld(true);
  // anchors as model-space points (rest pose) for the body-part game
  inner.traverse((o) => {
    if (o.name.startsWith('anchor_')) { const p = o.getWorldPosition(new T.Vector3()); anchors[o.name.slice(7)] = [p.x, p.y, p.z]; }
  });
  const u = g.userData;
  u.kind = kind;
  u.creature = true;
  if (!faceNode && !u.kind.startsWith('prop_')) u.still = true; // faceless models (wardrobe...) are furniture
  u.bones = bones;
  u.skin = skin;
  u.layers = layers; // garments / accessories modelled on the same skeleton
  u.wear = (name, on = true) => { const l = layers[name]; if (l) { l.mesh.visible = on; l.outline.visible = on; } return !!l; };
  u.body = bones.body || inner;
  u.head = bones.head || u.body;
  u.anchors = anchors;
  const pair = (a, b) => (bones[a] && bones[b] ? [bones[a], bones[b]] : undefined);
  u.arms = pair('armL', 'armR');
  u.wings = pair('wingL', 'wingR');
  u.claws = pair('clawL', 'clawR');
  const trunk = Object.keys(bones).filter((n) => /^trunk\d/.test(n)).sort().map((n) => bones[n]);
  if (trunk.length) u.trunk = trunk;
  if (bones.tail1) u.tail = bones.tail1;
  if (faceNode) {
    const x = faceNode.userData || {};
    const R = x.R || 0.6;
    const fo = { mouth: x.mouth !== 0 && x.mouth !== false, noseColor: x.noseColor ?? null };
    for (const k of ['eyeX', 'eyeY', 'eyeSize', 'browY', 'cheekColor']) if (typeof x[k] === 'number') fo[k] = x[k];
    if (x.cheeks === 0 || x.cheeks === false) fo.cheeks = false;
    fo.mouthY = x.mouthY || 0; fo.mouthZ = 0;
    if (!tpl.userData.field) tpl.userData.field = faceField(tpl, R, x.faceScale || 1);
    fo.surface = tpl.userData.field;
    const face = makeFace(R, fo);
    if (x.faceScale) face.scale.setScalar(x.faceScale);
    faceNode.add(face);
    u.face = face;
    u.eyes = face.userData.eyes;
  }
  // rest pose for every bone, so reactions can blend back to it
  for (const b of Object.values(bones)) b.userData.q0 = b.quaternion.clone();
  u.springs = makeSprings(bones);
  u.talk = (sec = 0.6) => { if (u.face) talk(u.face, sec); }; // open the mouth or beak as if calling
  u.kick = (dir, amt = 1) => kick(u.springs, dir, amt);
  enliven(g);
  CAST.get(kind)?.setup?.(g);
  return g;
}

// The front surface of a model's head, as a height map in face space, so the eyes, mouth and cheeks lie on the head
// whatever shape it was sculpted. Trunks, ears, arms and hair are left out: the face goes on the skin under them.
const NOT_FACE = /^(trunk|ear|arm|leg|wing|claw|tail|tuft|mane|forelock|comb|wattle|beak|hat|horn|frill|plate)/;
function faceField(tpl, R, scale) {
  const N = 48, W = 1.05 * R, z = new Float32Array(N * N).fill(-1);
  let node = null;
  tpl.traverse((o) => { if (o.name === 'face_anchor') node = o; });
  tpl.updateMatrixWorld(true);
  const inv = node.matrixWorld.clone().invert(), m = new T.Matrix4(), v = new T.Vector3();
  tpl.traverse((o) => {
    if (!o.isSkinnedMesh || /^(cloth|whisker)/.test(o.name)) return;
    const P = o.geometry.attributes.position, SI = o.geometry.attributes.skinIndex, SW = o.geometry.attributes.skinWeight, ix = o.geometry.index;
    const skip = o.skeleton.bones.map((b) => NOT_FACE.test(b.name));
    m.multiplyMatrices(inv, o.matrixWorld);
    const X = new Float32Array(P.count), Y = new Float32Array(P.count), Z = new Float32Array(P.count), off = new Uint8Array(P.count);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m).divideScalar(scale);
      X[i] = ((v.x / W) * 0.5 + 0.5) * (N - 1); Y[i] = ((v.y / W) * 0.5 + 0.5) * (N - 1); Z[i] = v.z;
      let w = 0;
      for (let k = 0; k < 4; k++) if (skip[SI.getComponent(i, k)]) w += SW.getComponent(i, k);
      off[i] = w > 0.45 ? 1 : 0;
    }
    const n = ix ? ix.count : P.count;
    for (let i = 0; i < n; i += 3) {
      const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2;
      if (off[a] || off[b] || off[c]) continue;
      const den = (Y[b] - Y[c]) * (X[a] - X[c]) + (X[c] - X[b]) * (Y[a] - Y[c]);
      if (Math.abs(den) < 1e-9) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(X[a], X[b], X[c]))), x1 = Math.min(N - 1, Math.floor(Math.max(X[a], X[b], X[c])));
      const y0 = Math.max(0, Math.ceil(Math.min(Y[a], Y[b], Y[c]))), y1 = Math.min(N - 1, Math.floor(Math.max(Y[a], Y[b], Y[c])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const p = ((Y[b] - Y[c]) * (x - X[c]) + (X[c] - X[b]) * (y - Y[c])) / den, q = ((Y[c] - Y[a]) * (x - X[c]) + (X[a] - X[c]) * (y - Y[c])) / den;
        if (p < -0.001 || q < -0.001 || p + q > 1.001) continue;
        const h = p * Z[a] + q * Z[b] + (1 - p - q) * Z[c];
        if (h > z[y * N + x]) z[y * N + x] = h;
      }
    }
  });
  const real = z.map((h) => (h > 0 ? 1 : 0));
  // past the edge of the head the surface just keeps curving away
  for (let pass = 0; pass < N; pass++) {
    let gaps = 0;
    const was = z.slice();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (was[y * N + x] > 0) continue;
      let best = -1;
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < N && Y < N) best = Math.max(best, was[Y * N + X]); }
      if (best > 0) z[y * N + x] = Math.max(0.001, best - 0.05 * R); else gaps++;
    }
    if (!gaps) break;
  }
  const field = (x, y) => {
    const fx = Math.max(0, Math.min(N - 1.001, ((x / W) * 0.5 + 0.5) * (N - 1))), fy = Math.max(0, Math.min(N - 1.001, ((y / W) * 0.5 + 0.5) * (N - 1)));
    const i = fx | 0, j = fy | 0, u = fx - i, w = fy - j, k = j * N + i;
    return (z[k] * (1 - u) + z[k + 1] * u) * (1 - w) + (z[k + N] * (1 - u) + z[k + N + 1] * u) * w;
  };
  field.on = (x, y) => { const i = Math.round(((x / W) * 0.5 + 0.5) * (N - 1)), j = Math.round(((y / W) * 0.5 + 0.5) * (N - 1)); return i >= 0 && j >= 0 && i < N && j < N && real[j * N + i] > 0; };
  return field;
}

// ---------- spring bones ----------
// Each floppy bone keeps a simulated tip point. Every frame the tip is pulled toward where the bone's pose would put
// it, with momentum and damping, plus a little gravity; then the bone is turned to point at it. This runs after the
// character has been posed for the frame, so ears and tails answer every step, nod and turn by themselves.
const MAX_SWING = 0.9, _qi = new T.Quaternion(), _turn = new T.Quaternion();
const _v = new T.Vector3(), _w = new T.Vector3(), _q = new T.Quaternion(), _pq = new T.Quaternion(), _d = new T.Vector3(), Y = new T.Vector3(0, 1, 0);
function makeSprings(bones) {
  const list = [];
  for (const [name, b] of Object.entries(bones)) {
    if (!SPRING_RE.test(name)) continue;
    if (/^wing/.test(name)) continue; // wings are driven by games
    const child = b.children.find((c) => c.isBone);
    const len = child ? child.position.length() : 0.35;
    const depth = (name.match(/(\d)$/) || [0, 1])[1] | 0;
    const part = /^trunk/.test(name) ? 'trunk' : /^tail/.test(name) ? 'tail' : /^ear/.test(name) ? 'ear' : '';
    const stiff = part === 'trunk' ? 1.7 : part === 'tail' ? 0.9 : /^hat/.test(name) ? 3 : 1;
    // ears swing less (about 30°), so long bunny ears never flop into the face
    // (a shell worn as a hat only shuffles)
    const hat = /^hat/.test(name), max = part === 'ear' ? 0.55 : hat ? 0.16 : MAX_SWING;
    // no two springs are quite alike, so a pair of ears never moves as one
    const own = 0.92 + Math.random() * 0.16;
    list.push({ b, max, len: Math.max(0.1, len), tip: null, vel: new T.Vector3(), k: (90 - depth * 18) * stiff * own, damp: part === 'trunk' ? 10 : 7.5, grav: 1.2, part, depth });
  }
  // parents first
  list.sort((a, c) => depthOf(a.b) - depthOf(c.b));
  return list;
}
function depthOf(o) { let d = 0; while (o.parent) { d++; o = o.parent; } return d; }
function kick(springs, dir, amt) {
  for (const s of springs) { if (!s.tip) continue; s.vel.addScaledVector(dir, amt * (0.8 + Math.random() * 0.5)); }
}
function stepSprings(springs, dt, wag = 0, wagT = 0, g = null) {
  for (const s of springs) {
    const b = s.b;
    save(b);
    b.parent.getWorldQuaternion(_pq);
    // an idle swish: tails swing about the body's up axis, trunks from side to side, each joint a beat behind the last
    if (wag && (s.part === 'tail' || s.part === 'trunk')) {
      const a = Math.sin(wagT - s.depth * 0.8) * wag * (s.part === 'trunk' ? 0.5 : 1);
      _d.set(0, s.part === 'tail' ? 1 : 0, s.part === 'tail' ? 0 : 1).applyQuaternion(g.getWorldQuaternion(_q)).applyQuaternion(_turn.copy(_pq).invert());
      b.quaternion.premultiply(_turn.setFromAxisAngle(_d, a));
    }
    b.updateMatrixWorld(true);
    const head = b.getWorldPosition(_v);
    b.getWorldQuaternion(_q);
    const rest = _w.copy(Y).applyQuaternion(_q).multiplyScalar(s.len).add(head); // rest tip (world)
    // brand new, or its owner was put somewhere else: start from rest instead of whipping across
    if (!s.tip || s.tip.distanceToSquared(rest) > (s.len + 1.2) ** 2) { s.tip = (s.tip || new T.Vector3()).copy(rest); s.vel.set(0, 0, 0); continue; }
    // spring toward rest + damping + gravity
    _d.copy(rest).sub(s.tip).multiplyScalar(s.k);
    _d.y -= s.grav;
    s.vel.addScaledVector(_d, dt);
    s.vel.multiplyScalar(Math.exp(-s.damp * dt));
    s.tip.addScaledVector(s.vel, dt);
    // keep length
    _d.copy(s.tip).sub(head);
    const L = _d.length() || 1;
    s.tip.copy(head).addScaledVector(_d, s.len / L);
    // turn the bone toward the tip: rotation from rest dir to tip dir, in parent space
    _pq.invert();
    const restDir = _w.copy(rest).sub(head).normalize().applyQuaternion(_pq);
    const tipDir = _d.normalize().applyQuaternion(_pq);
    const turn = _turn.setFromUnitVectors(restDir, tipDir);
    // never swing further than ~50° from the pose (stops ears smearing into the head on a hard shove)
    const ang = 2 * Math.acos(Math.min(1, Math.abs(turn.w)));
    if (ang > s.max) {
      turn.slerp(_qi, 1 - s.max / ang);
      s.vel.multiplyScalar(0.5);
      s.tip.copy(head).add(_w.copy(restDir).applyQuaternion(turn).applyQuaternion(_pq.invert()).multiplyScalar(s.len));
    }
    b.quaternion.premultiply(turn);
    b.updateMatrixWorld(true);
  }
}

// ---------- who is alive ----------
const live = new Set();
function inScene(o) { while (o.parent) o = o.parent; return o === scene; }
// Give anything with a body the motion layer. (A character that leaves the scene is dropped after a few seconds and
// picked up again the moment it is drawn.)
export function enliven(g) {
  live.add(g);
  const u = g.userData;
  if (!u.pose) u.pose = newPose();
  if (u.skin && !u.skin.userData.wake) { u.skin.userData.wake = 1; u.skin.onBeforeRender = () => { live.add(g); }; }
  return g;
}
// games read bone positions during their tick: give them this frame's true matrices, without the visual layer
onFrame(() => {
  for (const g of live) {
    const u = g.userData;
    if (!inScene(g)) { u._gone = (u._gone || 0) + 1; if (u._gone > 240) { live.delete(g); u.motion = null; } continue; }
    u._gone = 0;
    if (g.visible) g.updateMatrixWorld(true);
  }
});

// Use the Blender model when one has been built for this kind, else the older code-built model.
export function orCreature(kind, fallback) {
  return (...args) => {
    if (!templates.has(kind)) return fallback(...args);
    const g = makeCreature(kind);
    const opts = templates.get(kind).userData;
    // optional first argument, as the older makers took: a scale (chick, duck) or a body colour (crab)
    const arg = typeof args[0] === 'number' ? args[0] : opts.argDefault;
    if (typeof arg === 'number') {
      if (opts.argMode === 'scale') { g.scale.setScalar(arg * (opts.argScale || 1)); g.userData.baseScale = g.scale.x; }
      if (opts.argMode === 'tint' && g.userData.skin) {
        // vertex colours painted white/grey in the tint zones get multiplied by the material colour
        g.userData.skin.material = toonUnique(arg, { vertexColors: true });
      }
    }
    return g;
  };
}

// A garment layer as a free-standing prop (rest shape, centred on its own bounds, bottom at y=0) for wardrobes,
// shelves and dragging. kind = the creature that owns it, name = the layer name (e.g. 'cloth_hat_party').
export function garmentProp(kind, name) {
  const tpl = templates.get(kind);
  if (!tpl) return null;
  let src = null;
  tpl.traverse((o) => { if (o.isSkinnedMesh && o.name.replace(/\.\d+$/, '') === name) src = o; });
  if (!src) return null;
  tpl.updateMatrixWorld(true);
  const g = new T.Group();
  const m = new T.Mesh(src.geometry, skinMat);
  m.castShadow = m.receiveShadow = true;
  m.applyMatrix4(src.matrixWorld); // bind pose = rest pose
  const ol = new T.Mesh(outlineGeo(src.geometry), outlineMat(0.02));
  ol.applyMatrix4(src.matrixWorld);
  ol.userData.outline = true;
  const inner = new T.Group(); inner.add(m, ol);
  const box = new T.Box3().setFromObject(m);
  const c = box.getCenter(new T.Vector3());
  inner.position.set(-c.x, -box.min.y, -c.z);
  g.add(inner);
  g.userData.garment = name;
  g.userData.size = box.getSize(new T.Vector3());
  return g;
}

// ---------- motion layer ----------
// Purely visual offsets applied just before each render and undone right after, so games keep full control of
// positions/rotations and never fight these. Characters that a game slides around automatically walk with their
// own gait; heads follow the child's finger; standing characters breathe, shift their weight and find things to do.
// (Beaks: rest closed; a positive turn about x drops the lower half. The most each can open without tearing.)
// Order: whole body (root) -> body -> head -> arms -> legs (which stay planted under the moving body) -> springs -> face.

// How each one carries itself. gait; tempo (1 = average, less = heavier and slower); stride = ground covered per
// cycle; swish = how much the tail / trunk moves at rest; acts = the little things it does when nothing is going on.
const WHO = {
  bear: { gait: 'walk', tempo: 0.82, stride: 1.7, acts: ['rock', 'tilt', 'stretch', 'lookUp'] },
  bunny: { gait: 'hop', tempo: 1.2, stride: 1.5, swish: 0.06, acts: ['sniff', 'earFlick', 'tilt', 'toeTap', 'lookUp'] },
  cat: { gait: 'walk', tempo: 1, stride: 1.5, swish: 0.24, acts: ['tilt', 'stretch', 'earFlick', 'swish', 'preen'] },
  frog: { gait: 'hop', tempo: 0.95, stride: 1.7, acts: ['puff', 'puff', 'lookUp', 'bounce'] },
  elephant: { gait: 'stomp', tempo: 0.62, stride: 2.1, swish: 0.16, acts: ['earFlick', 'trunkUp', 'swish', 'tilt'] },
  hedgehog: { gait: 'walk', tempo: 1.25, stride: 1.0, acts: ['sniff', 'shake', 'bounce'] },
  cow: { gait: 'walk', tempo: 0.72, stride: 1.7, swish: 0.2, acts: ['earFlick', 'swish', 'tilt', 'rock'] },
  pig: { gait: 'waddle', tempo: 0.95, stride: 1.3, swish: 0.12, acts: ['sniff', 'earFlick', 'bounce', 'tilt'] },
  sheep: { gait: 'walk', tempo: 0.88, stride: 1.4, acts: ['shake', 'earFlick', 'tilt', 'toeTap'] },
  horse: { gait: 'walk', tempo: 0.95, stride: 1.9, swish: 0.2, acts: ['toeTap', 'swish', 'nod', 'earFlick'] },
  monkey: { gait: 'walk', tempo: 1.1, stride: 1.5, swish: 0.14, acts: ['tilt', 'bounce', 'stretch', 'lookUp', 'swish'] },
  pip: { gait: 'hop', tempo: 1.1, stride: 1.4, swish: 0.05, acts: ['wings', 'tilt', 'bounce', 'lookUp'] },
  chick: { gait: 'hop', tempo: 1.4, stride: 0.9, swish: 0.08, acts: ['wings', 'peck', 'bounce'] },
  hen: { gait: 'waddle', tempo: 1.05, stride: 1.2, swish: 0.05, acts: ['peck', 'wings', 'nod', 'tilt'] },
  duck: { gait: 'waddle', tempo: 0.95, stride: 1.2, swish: 0.14, acts: ['swish', 'wings', 'preen', 'shake'] },
  gull: { gait: 'waddle', tempo: 1.15, stride: 1.0, acts: ['nod', 'preen', 'wings', 'tilt'] },
  crab: { gait: 'scuttle', tempo: 1.1, stride: 0.9, acts: ['snip', 'bounce', 'snip'] },
  rex: { gait: 'waddle', tempo: 0.85, stride: 0.86, swish: 0.13, acts: ['clap', 'roar', 'swish', 'tilt', 'lookUp'] },
  trike: { gait: 'walk', tempo: 0.75, stride: 1.12, swish: 0.16, acts: ['toss', 'frill', 'toeTap', 'sniff', 'frill'] },
  stego: { gait: 'stomp', tempo: 0.7, stride: 1.15, swish: 0.17, acts: ['ripple', 'swish', 'sniff', 'ripple', 'rock'] },
  longneck: { gait: 'stomp', tempo: 0.55, stride: 1.12, swish: 0.15, neck: 1, acts: ['graze', 'reach', 'swish', 'graze', 'tilt'] },
  dinobaby: { gait: 'waddle', tempo: 1.4, stride: 0.26, quick: 1, swish: 0.2, acts: ['peep', 'hatTip', 'tilt', 'shake', 'peep', 'lookUp'] },
};
const GAPE = { pip: 0.55, duck: 0.55, chick: 0.4, hen: 0.35, gull: 0.35 };
// Casts that live in a file of their own (models/snowpals.js) join here. who = how it carries itself, as in WHO above;
// gape = how far its beak opens; acts = idle habits of its own; setup(g) runs on each new one; after(g, motion, now)
// runs last each frame, once the pose is on the bones and before the springs. `now` = { dt, t, w, idle, breath, P }.
const CAST = new Map(), NOW = { dt: 0, t: 0, w: 0, idle: 0, breath: 0, P: null };
export function addCast(kind, c) { CAST.set(kind, c); WHO[kind] = c.who; if (c.gape) GAPE[kind] = c.gape; Object.assign(ACTS, c.acts); }
const ANYONE = { gait: 'walk', tempo: 1, stride: 1.5, acts: ['tilt', 'bounce'] };

// A pose is a set of offsets that add up: tap reactions write one (userData.pose), idle acts another.
//   x y z: move the whole character; k: stretch (+) or squash (-), keeping its volume; rx ry rz: turn it about its feet
//   by bx byaw bz bk: lift, bow, twist, lean and swell the body over planted feet; hx hy hz: nod, turn and tilt the head
//   up upL upR: raise both / one arm, wing or claw outward; fwd: arms forward; leg: lift the right foot; trunk: curl it; beak: open it (0..1)
//   neck: bow a long neck (radians, shared by its joints; the head stays level); frill: tip a frill forward
export function newPose() { return { x: 0, y: 0, z: 0, k: 0, rx: 0, ry: 0, rz: 0, by: 0, bx: 0, byaw: 0, bz: 0, bk: 0, hx: 0, hy: 0, hz: 0, up: 0, upL: 0, upR: 0, fwd: 0, leg: 0, trunk: 0, beak: 0, neck: 0, frill: 0 }; }
const ZERO = newPose(), KEYS = Object.keys(ZERO), P = newPose(), A = newPose();

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hold = (p, i, o) => smooth(0, i, p) * (1 - smooth(1 - o, 1, p)); // ease in, hold, ease out
const NECKS = ['neck1', 'neck2', 'neck3'];
const TAU = Math.PI * 2, wave = (p, n) => Math.sin(p * TAU * n);

// [seconds, (p 0..1, pose, side ±1, motion state, userData)]
const ACTS = {
  tilt: [2.0, (p, o, s) => { const e = hold(p, 0.22, 0.28); o.hz += 0.19 * s * e; o.bz += 0.025 * s * e; }],
  lookUp: [2.4, (p, o, s) => { const e = hold(p, 0.22, 0.25); o.hx -= 0.2 * e; o.hy += 0.3 * s * e * Math.sin(p * 4.6); }],
  nod: [1.1, (p, o) => { const e = hold(p, 0.2, 0.3); o.hx += 0.13 * wave(p, 2) * e; }],
  rock: [2.8, (p, o) => { const e = hold(p, 0.2, 0.3); o.bx += 0.05 * wave(p, 2) * e; o.hx -= 0.04 * wave(p - 0.05, 2) * e; o.fwd += 0.12 * wave(p - 0.08, 2) * e; }],
  stretch: [2.2, (p, o) => { const e = hold(p, 0.35, 0.3); o.up += 1.0 * e; o.hx -= 0.2 * e; o.bk += 0.045 * e; o.by += 0.02 * e; }],
  bounce: [0.9, (p, o) => { const e = hold(p, 0.2, 0.3); o.bk -= 0.03 * (1 - Math.cos(p * TAU * 2)) * e; o.up += 0.12 * (1 - Math.cos(p * TAU * 2)) * e; }],
  shake: [0.75, (p, o) => { const e = hold(p, 0.2, 0.55); o.byaw += 0.13 * wave(p, 3.5) * e; o.hy -= 0.1 * wave(p - 0.06, 3.5) * e; o.up += 0.18 * e; }],
  sniff: [1.2, (p, o, s) => { const e = hold(p, 0.2, 0.25); o.hx += (-0.08 + 0.035 * wave(p, 4)) * e; o.hy += 0.12 * s * e; o.bx -= 0.02 * wave(p, 4) * e; }],
  toeTap: [1.5, (p, o) => { const e = hold(p, 0.15, 0.2); o.leg += 0.34 * Math.max(0, wave(p, 3)) * e; o.bz += 0.03 * e; }],
  peck: [1.5, (p, o) => { const e = Math.max(0, wave(p, 1)) ** 2 + Math.max(0, -wave(p, 1)) ** 2 * 0.8; o.bx += 0.3 * e; o.hx += 0.2 * e; o.up += 0.12 * e; o.beak += 0.7 * Math.max(0, Math.sin(p * TAU * 6)) * smooth(0.35, 0.8, e); }],
  preen: [2.2, (p, o, s) => { const e = hold(p, 0.25, 0.25); o.hy += 0.62 * s * e; o.hx += (0.22 + 0.05 * wave(p, 4)) * e; o[s > 0 ? 'upR' : 'upL'] += 0.28 * e; o.beak += 0.4 * Math.max(0, wave(p, 7)) * smooth(0.8, 1, e); }],
  wings: [0.95, (p, o) => { const e = hold(p, 0.12, 0.35); o.up += (0.32 + 0.3 * wave(p, 2.5)) * e; o.by += 0.012 * wave(p - 0.1, 2.5) * e; o.hx -= 0.06 * e; }],
  snip: [1.3, (p, o, s) => { const e = hold(p, 0.15, 0.3); o[s > 0 ? 'upR' : 'upL'] += (0.3 + 0.12 * wave(p, 3)) * e; o.bz += 0.025 * s * e; }],
  puff: [1.6, (p, o) => { const e = hold(p, 0.4, 0.35); o.bk -= 0.045 * e; o.hx -= 0.05 * e; }],
  trunkUp: [2.4, (p, o) => { const e = hold(p, 0.3, 0.3); o.trunk += 0.55 * e; o.hx -= 0.08 * e; }],
  earFlick: [0.6, (p, o, s, m, u) => { if (!m.flicked) { m.flicked = 1; flick(u.springs, s); } o.hz += 0.04 * s * Math.sin(p * Math.PI); }],
  swish: [2.2, (p, o, s, m) => { m.swish = 1 + 1.6 * hold(p, 0.2, 0.3); }],
  // dinosaurs
  clap: [1.7, (p, o) => { const e = hold(p, 0.22, 0.25), c = Math.abs(wave(p, 2.5)); o.fwd += 0.55 * e; o.up += (0.15 - 0.45 * c) * e; o.bk -= 0.015 * c * e; o.hx += 0.06 * e; }],
  roar: [1.7, (p, o, s, m, u) => { const e = hold(p, 0.28, 0.35); if (p > 0.2 && !m.flicked) { m.flicked = 1; talk(u.face, 0.45); } o.bx -= 0.09 * e; o.hx -= 0.26 * e; o.up += 0.7 * e; o.bk += 0.035 * e; }],
  toss: [1.5, (p, o, s) => { const e = Math.sin(p * Math.PI); o.hx += (0.3 * smooth(0, 0.3, p) - 0.52 * smooth(0.3, 0.55, p) + 0.22 * smooth(0.65, 1, p)); o.hz += 0.09 * s * e; o.frill -= 0.12 * wave(p - 0.1, 1.5) * e; o.bx += 0.03 * e; }],
  frill: [1.4, (p, o, s) => { const e = hold(p, 0.2, 0.4); o.frill += 0.13 * wave(p, 3) * e; o.hz += 0.06 * s * e; }],
  ripple: [1.5, (p, o, s, m, u) => { const n = Math.floor(p / 0.16); if (n > m.flicked && n < 4) { m.flicked = n; for (const q of u.springs) if (q.b.name === 'plate' + 'ABC'[n - 1] && q.tip) q.vel.x += 2.4 * s; } o.byaw += 0.05 * wave(p, 2) * hold(p, 0.2, 0.5); o.hz -= 0.05 * s * hold(p, 0.3, 0.4); }],
  graze: [4.2, (p, o, s) => { const e = hold(p, 0.34, 0.34); o.neck += 1.05 * e; o.hy += 0.4 * s * e * Math.sin(p * 5.5); o.hx += 0.05 * wave(p, 5) * smooth(0.8, 1, e); }],
  reach: [3.0, (p, o, s) => { const e = hold(p, 0.35, 0.35); o.neck -= 0.24 * e; o.hx -= 0.12 * e; o.hy += 0.3 * s * e; }],
  peep: [0.8, (p, o, s, m, u) => { if (!m.flicked) { m.flicked = 1; talk(u.face, 0.35); } const e = Math.max(0, wave(p, 1)); o.by += 0.05 * e; o.bk += 0.05 * wave(p, 1.5) * (1 - p); o.up += 0.6 * e; o.hx -= 0.12 * e; }],
  hatTip: [1.5, (p, o, s) => { const e = hold(p, 0.12, 0.3); o.hz += 0.24 * s * e; o.hx += 0.07 * wave(p, 2) * e; o[s > 0 ? 'upL' : 'upR'] += 0.8 * e; }],
};
function flick(springs, side) {
  const n = side < 0 ? 'L' : 'R';
  for (const s of springs || []) if (s.part === 'ear' && s.b.name.includes(n) && s.tip) s.vel.add(_w.set(side * 3.2 * s.len * 3, 1.5, -3.5 * s.len * 3));
}

// ---- saving and restoring what the layer touches ----
const touched = [];
let frameNo = 0;
export function save(o) {
  const v = o._pose0 || (o._pose0 = { n: -1, p: new T.Vector3(), q: new T.Quaternion(), s: new T.Vector3() });
  if (v.n === frameNo) return v;
  v.n = frameNo; v.p.copy(o.position); v.q.copy(o.quaternion); v.s.copy(o.scale);
  touched.push(o);
  return v;
}
const _e = new T.Euler(), _tq = new T.Quaternion();
// turn a bone about its parent's axes (x = nod, y = turn, z = tilt), whatever way the bone itself points
export function turn(b, x, y, z) { b.quaternion.premultiply(_tq.setFromEuler(_e.set(x, y, z, 'YXZ'))); }

const _wp = new T.Vector3(), _wq = new T.Quaternion(), _inv = new T.Quaternion(), _sc = new T.Vector3(), _lv = new T.Vector3(), _dir = new T.Vector3(), _bq = new T.Quaternion(), _lp = new T.Vector3();
const angleTo0 = (b) => (b.userData.q0 ? b.quaternion.angleTo(b.userData.q0) : 0);
const wrap = (a) => a - Math.round(a / TAU) * TAU;

let lastAct = 0;                              // only one character starts something at a time
let mover = null, moverV = 0;                 // whoever is moving fastest: the others watch it

function newMotion(g) {
  const r = Math.random;
  return {
    n: -9, prev: new T.Vector3(), v: new T.Vector3(), acc: new T.Vector3(), yawW: 0, yawV: 0, yawOff: 0, seen: 0,
    walk: 0, step: 0, phase: r() * TAU, air: 0, vyMin: 0, sq: 0, sqV: 0, held: 0,
    tx: 0, txV: 0, tz: 0, tzV: 0,                 // body tilt from starting, stopping and turning (springs)
    yaw: 0, yawS: 0, pitch: 0, pitchS: 0, look: 0, // head turn (springs)
    tgt: new T.Vector3(0, 2, 12), glance: 0, notice: 0, who: null,
    shift: 0, shiftV: 0, shiftTo: r() < 0.5 ? -1 : 1, shiftAt: 1 + r() * 4,
    act: null, at: 0, side: 1, nextAct: 2 + r() * 7, last: '', swish: 1, wagT: r() * TAU, flicked: 0,
    free: 1, wing: [0, 0], wingV: [0, 0], ph: r() * 20, ex: 0.92 + r() * 0.16, sad: 0, fear: 0, glad: 0,
  };
}
// damped spring step: returns the new value, velocity kept in m[kv]
function spring(m, k, kv, to, w, z, h) { m[kv] += ((to - m[k]) * w * w - 2 * z * w * m[kv]) * h; m[k] += m[kv] * h; return m[k]; }

function chooseTarget(g, m, u, now) {
  if (now - attention.t < 2.5) {
    // each one takes its own moment to notice the finger
    if (!m.notice) m.notice = now + 0.03 + Math.random() * 0.22;
    if (now >= m.notice) { m.tgt.copy(attention.p); m.glance = now + 0.4 + Math.random(); m.who = null; return; }
  } else m.notice = 0;
  if (now > m.glance) {
    m.glance = now + 1.4 + Math.random() * 3.4;
    const r = Math.random();
    m.who = null;
    if (mover && mover !== g && moverV > 1.1 && r < 0.75) m.who = mover;
    else if (r < 0.5) m.tgt.copy(camera.position);                       // at the child
    else if (r < 0.72) {                                                 // at a friend
      const others = [...live].filter((o) => o !== g && o.userData.face && o.visible && !o.userData._gone && !o.userData.still);
      m.who = others[(Math.random() * others.length) | 0] || null;
      if (!m.who) m.tgt.copy(camera.position);
    } else m.tgt.set(_wp.x + (Math.random() - 0.5) * 12, 0.5 + Math.random() * 3, _wp.z + 3 + Math.random() * 5);
  }
  if (m.who) { if (!m.who.visible || m.who.userData._gone) m.who = null; else { m.who.getWorldPosition(m.tgt); m.tgt.y += (m.who.userData.height || 1.7) * m.who.scale.y; } }
}

function animate(g, dt, t, now) {
  const u = g.userData, b = u.bones || {}, h = Math.min(dt, 1 / 30);
  const who = WHO[u.kind] || ANYONE, gait = u.gait || who.gait;
  const m = u.motion || (u.motion = newMotion(g));
  g.getWorldPosition(_wp); g.getWorldQuaternion(_wq); g.getWorldScale(_sc);
  const sc = Math.abs(_sc.y) || 1;
  const yawW = Math.atan2(2 * (_wq.w * _wq.y + _wq.x * _wq.z), 1 - 2 * (_wq.y * _wq.y + _wq.x * _wq.x));
  const jump = m.n !== frameNo - 1 || _wp.distanceTo(m.prev) / sc > Math.max(0.6, 24 * dt);
  if (jump) { m.prev.copy(_wp); m.v.set(0, 0, 0); m.yawW = yawW; m.yawV = 0; m.seen = 0; m.vyMin = 0; }
  m.n = frameNo; m.seen += dt;

  // ---- what the game is doing with it: speed, turning, in the air, in her hand ----
  _dir.copy(_wp).sub(m.prev).divideScalar(dt * sc); // model units per second
  m.prev.copy(_wp);
  _lv.copy(m.v);
  m.v.lerp(_dir, Math.min(1, dt * 11));
  m.acc.lerp(_lv.sub(m.v).divideScalar(-dt), Math.min(1, dt * 9));
  const speed = Math.hypot(m.v.x, m.v.z), held = !!(u.dragging || g.parent?.userData.dragging);
  if (speed > moverV && !held) { nextMover = g; moverV = speed; }
  const busy = u.poking || u.busyAnim;
  m.held += ((held ? 1 : 0) - m.held) * Math.min(1, dt * 9);
  const flying = Math.abs(m.v.y) > 1.2 || held;
  m.air += ((flying && !u.noAir ? 1 : 0) - m.air) * Math.min(1, dt * (flying ? 14 : 9));
  m.vyMin = m.v.y < -0.4 ? Math.min(m.vyMin, m.v.y) : m.vyMin;
  if (m.vyMin < -1.6 && _dir.y > -0.3) { if (!u.busyAnim && !held) m.sqV -= Math.min(1.6, -m.vyMin * 0.28); m.vyMin = 0; } // touched down
  let dy = wrap(yawW - m.yawW);
  m.yawW = yawW;
  // turned in a single frame: let it be seen turning round instead of flipping
  if (Math.abs(dy) > 0.4 && m.seen > 0.4 && !busy && !held && b.root) { m.yawOff = wrap(m.yawOff - dy); dy = 0; }
  m.yawV += (dy / dt - m.yawV) * Math.min(1, dt * 10);
  const eased = m.yawOff * Math.min(1, dt * 9);
  m.yawOff -= eased;
  if (Math.abs(m.yawOff) < 0.002) m.yawOff = 0;
  const turning = m.yawV + eased / dt;
  const goes = speed > 0.35 && !flying && !u.noWalk && !u.asleep;
  m.walk += ((goes ? 1 : 0) - m.walk) * Math.min(1, dt * (goes ? 9 : 6));
  m.step += ((!goes && Math.abs(turning) > 0.7 && !flying && !busy && !u.noWalk ? 1 : 0) - m.step) * Math.min(1, dt * 9);
  if (m.walk < 0.004) m.walk = 0;
  if (m.step < 0.004) m.step = 0;
  const w = m.walk, idle = (1 - w) * (1 - m.air);

  // ---- mood: a feeling is worn by the whole body ----
  const emo = u.face?.userData.emotion;
  m.sad += ((emo === 'sad' ? 1 : 0) - m.sad) * Math.min(1, dt * 4);
  m.fear += ((emo === 'scared' ? 1 : 0) - m.fear) * Math.min(1, dt * 8);
  m.glad += ((emo === 'joy' ? 1 : 0) - m.glad) * Math.min(1, dt * 5);

  // ---- pose: reactions + idle acts ----
  const free = !u.noLook && !busy && idle > 0.95 && m.step < 0.05 && m.held < 0.05;
  if (m.act) {
    m.at += dt / m.act[0];
    if (!free) m.fade = Math.max(0, (m.fade ?? 1) - dt * 6); // called away: let it go gently
    if (m.at >= 1 || m.fade === 0) { m.act = null; m.swish = 1; m.nextAct = (3.5 + Math.random() * 6.5) / who.tempo; }
  } else if (free && m.seen > 1.2 && emo !== 'sad' && emo !== 'scared') {
    m.nextAct -= dt;
    if (m.nextAct <= 0 && now - lastAct > 0.9) {
      const pick = who.acts.filter((a) => a !== m.last), a = pick[(Math.random() * pick.length) | 0] || who.acts[0];
      m.last = a; m.act = ACTS[a]; m.at = 0; m.fade = 1; m.flicked = 0; m.side = Math.random() < 0.5 ? -1 : 1; lastAct = now;
    }
  }
  const R = u.pose || ZERO;
  if (m.act) { Object.assign(A, ZERO); m.act[1](m.at, A, m.side, m, u); }
  for (const k of KEYS) P[k] = R[k] + (m.act ? A[k] * m.fade : 0);

  // ---- where we are in the stride ----
  const hop = gait === 'hop' && w > 0;
  const rate = clamp(speed / who.stride, gait === 'stomp' ? 0.7 : 0.95, gait === 'scuttle' || who.quick ? 3.2 : gait === 'stomp' ? 1.5 : hop ? 2.1 : 2.3);
  if (w > 0.03) m.phase += dt * TAU * rate;
  else if (m.step > 0.03) m.phase += dt * TAU * 1.7;
  else m.phase = Math.round(m.phase / Math.PI) * Math.PI; // rest on a planted foot
  const s1 = Math.sin(m.phase), c1 = Math.cos(m.phase);
  _inv.copy(_wq).invert();
  _lv.copy(m.v).applyQuaternion(_inv);                        // travel in its own frame
  _dir.copy(m.acc).applyQuaternion(_inv);
  const ax = clamp(_dir.x, -30, 30), az = clamp(_dir.z, -30, 30);

  // the body is a weight on springy legs: it lags as they set off, tips forward as they stop, then settles
  const lean = clamp(_lv.z * 0.03, -0.13, 0.15) * w, bank = clamp(-_lv.x * 0.014, -0.06, 0.06) * w + clamp(turning * 0.012, -0.05, 0.05);
  spring(m, 'tx', 'txV', lean - az * 0.0055, 13 * who.tempo ** 0.5, 0.42, h);
  spring(m, 'tz', 'tzV', bank + ax * 0.0055, 13 * who.tempo ** 0.5, 0.42, h);
  spring(m, 'sq', 'sqV', 0, 17 * who.tempo ** 0.5, 0.36, h);
  m.sq = clamp(m.sq, -0.12, 0.1);

  let bx = 0, by = 0, rx = clamp(m.tx, -0.22, 0.22), ry = 0, rz = clamp(m.tz, -0.2, 0.2), stretch = m.sq, fz = 0;
  let hx = 0, hy = 0, hz = 0, armSwing = 0, armOut = 0, legA = 0, lift = 0, plant = 1, hopK = 0, hopLeg = 0;
  if (w > 0) {
    const amp = clamp(0.24 + speed * 0.11, 0.24, gait === 'waddle' ? 0.42 : 0.58);
    if (hop) {
      // a real hop: gather on the ground, push off, float, reach for the landing, sink into it
      const q = m.phase / TAU - Math.floor(m.phase / TAU), G = 0.36, T1 = who.stride * clamp(speed / (who.stride * rate), 0.4, 1.6);
      const H = clamp(0.13 + speed * 0.05, 0.13, 0.34);
      if (q < G) { const g1 = q / G; hopK = -Math.sin(g1 * Math.PI) * 0.13 + smooth(0.75, 1, g1) * 0.05; hopLeg = 0; rx += 0.09 * Math.cos(g1 * Math.PI) * w; }
      else {
        const a = (q - G) / (1 - G); by += 4 * a * (1 - a) * H * w; plant = 1 - w; hopK = 0.05 * (1 - a) - 0.01;
        hopLeg = mix3(0.75, 0.25, -0.45, a) * smooth(0, 0.12, a) * (1 - smooth(0.9, 1, a)); rx += mix3(-0.16, -0.02, 0.09, a) * w; armOut += Math.sin(a * Math.PI) * 0.55 * w;
      }
      // feet stay put on the ground, and all the distance is covered in the air
      const run = q < G ? 0 : (q - G) / (1 - G);
      fz = (run - q + G * 0.5) * T1 * w;
      stretch += hopK * w; hx += -hopK * 0.7 * w;
    } else if (gait === 'scuttle') {
      by += Math.abs(Math.sin(m.phase * 2)) * 0.03 * w; rz += s1 * 0.045 * w; legA = 0.28; lift = 0.05; armOut += (0.16 + 0.06 * s1) * w;
    } else {
      const wad = gait === 'waddle', sto = gait === 'stomp';
      legA = amp; lift = wad ? 0.07 : 0.085;
      by += (c1 * c1 - 0.38) * (sto ? 0.045 : wad ? 0.04 : 0.06) * w;              // up over the planted foot, down between steps
      bx = -c1 * (wad ? 0.06 : sto ? 0.03 : 0.035) * w;                            // weight goes over that foot
      rz += c1 * (wad ? 0.13 : sto ? 0.045 : 0.05) * w;
      ry = -s1 * (wad ? 0.12 : 0.09) * w;                                           // hips and shoulders twist
      armSwing = wad ? 0.3 : 0.2 + amp * 0.75;
      hy = s1 * 0.07 * w; hz = -c1 * (wad ? 0.07 : 0.03) * w;                       // the head stays level...
      hx = Math.sin(m.phase * 2 - 1.1) * (sto ? 0.05 : 0.032) * w;                  // ...and nods a beat late
      if (u.kind === 'hen' || u.kind === 'gull') hx += Math.sin(m.phase * 2) * 0.09 * w;
    }
  } else if (m.step > 0) { legA = 0.1; lift = 0.07; bx = -c1 * 0.025 * m.step; rz += c1 * 0.035 * m.step; }
  const legW = Math.max(w, m.step);

  // ---- standing still is never still ----
  const calm = idle * (u.poking ? 0.3 : 1), T0 = (t * who.tempo * m.ex + m.ph);
  const breath = Math.sin(T0 * (1.9 + m.glad * 0.8 + m.fear * 2.5));
  if (idle > 0) {
    m.shiftAt -= dt;
    if (m.shiftAt < 0) { m.shiftAt = (3 + Math.random() * 5) / who.tempo; m.shiftTo = Math.random() < 0.25 ? 0 : -Math.sign(m.shiftTo || (Math.random() - 0.5)); }
  }
  spring(m, 'shift', 'shiftV', calm > 0.5 ? m.shiftTo : 0, 3.6 * who.tempo, 0.8, h);
  const sway = u.kind === 'crab' || u.noLook ? 0.35 : 1;
  bx += m.shift * 0.032 * sway; rz += (m.shift * 0.022 + Math.sin(T0 * 0.83) * 0.012) * sway * calm; hz -= m.shift * 0.045 * sway * calm;
  rx += m.sad * 0.07 - m.fear * 0.06; hx += m.sad * 0.17 - m.fear * 0.04; armOut -= m.sad * 0.1; armOut += m.fear * 0.22;
  bx += m.fear * Math.sin(t * 41 + m.ph) * 0.006;

  // ---- in the air / in her hand: arms float, legs trail ----
  if (m.air > 0.01) {
    const vy = clamp(m.v.y, -6, 6);
    armOut += (0.45 - vy * 0.05 + m.held * 0.1 * Math.sin(t * 7 + m.ph)) * m.air;
    hopLeg += clamp(vy * 0.09, -0.35, 0.45) * m.air; plant *= 1 - m.air;
    hx -= clamp(vy * 0.02, -0.1, 0.1) * m.air;
  }
  if (u.face?.userData.speak) { hx -= u.face.userData.gape * 0.05; hz += Math.sin(t * 2.3 + m.ph) * 0.05; } // a talker's head is never still
  if (plant > 1 - m.air) plant = 1 - m.air;

  // ================ apply ================
  // the whole character (root bone; characters without a rig are moved as one piece)
  const root = b.root || g, whole = P.x || P.y || P.z || P.k || P.rx || P.ry || P.rz || fz || m.yawOff;
  if (whole) {
    save(root);
    const k = Math.max(0.4, 1 + P.k), side = 1 / Math.sqrt(k), th = fz ? Math.atan2(_lv.x, _lv.z) : 0;
    // tipping over, it rolls onto its side: up by its own half-width, never into the floor
    const roll = Math.max(0, Math.abs(Math.sin(P.rz)) - 0.12) * (m.wide ?? (m.wide = halfWidth(b)));
    root.position.x += P.x + Math.sin(th) * fz; root.position.y += P.y + roll; root.position.z += P.z + Math.cos(th) * fz;
    root.quaternion.multiply(_tq.setFromEuler(_e.set(P.rx, P.ry + m.yawOff, P.rz, 'YXZ')));
    root.scale.set(root.scale.x * side, root.scale.y * k, root.scale.z * side);
  }
  if (!b.root) return;

  // the look: eyes go first (faces.js), then the head, and the chest a little
  chooseTarget(g, m, u, now);
  if (u.face) u.face.userData.look = m.tgt;
  const body = u.body !== g && u.body?.isBone ? u.body : null;
  const head = u.head !== g && u.head?.isBone && u.head !== u.body ? u.head : null;
  const turner = head || body;
  m.look += ((u.noLook || u.napping ? 0 : 1) - m.look) * Math.min(1, dt * 5);
  if (turner && m.look > 0.003) {
    turner.getWorldPosition(_dir);
    _dir.y += 0.35 * sc;
    _dir.subVectors(m.tgt, _dir).applyQuaternion(_inv);
    let yaw = Math.atan2(_dir.x, Math.max(0.3, _dir.z)), pitch = -Math.atan2(_dir.y, Math.max(0.3, Math.hypot(_dir.x, _dir.z))) * 0.55;
    if (_dir.z < 0) yaw *= clamp(1 + _dir.z / (Math.abs(_dir.x) + 0.5), 0, 1);
    // small glances are for the eyes alone
    yaw = Math.sign(yaw) * Math.max(0, Math.abs(yaw) - 0.1);
    yaw = clamp(yaw, -0.5, 0.5) * 0.8; pitch = clamp(pitch, -0.24, 0.18);
    const om = 8.5 * who.tempo ** 0.5;
    spring(m, 'yaw', 'yawS', yaw + clamp(turning * 0.07, -0.3, 0.3), om, 0.88, h);
    spring(m, 'pitch', 'pitchS', pitch, om, 0.9, h);
  }
  const lookY = m.yaw * m.look, lookX = u.kind === 'crab' ? 0 : m.pitch * m.look;

  const B = body && save(body);
  if (body) {
    const chest = head ? 0.16 : 0.45, lag = clamp(-turning * 0.022, -0.1, 0.1);
    body.position.x += bx; body.position.y += by + P.by;
    turn(body, rx + P.bx + (head ? 0 : lookX * 0.4 + P.hx * 0.4), ry + P.byaw + lag + lookY * chest + (head ? 0 : P.hy * 0.4), rz + P.bz + (head ? 0 : P.hz * 0.4));
    const k = clamp(1 + stretch + P.bk + breath * 0.011 * (1 + m.glad * 0.4) - m.sad * 0.02, 0.78, 1.25);
    // breath fills the chest: wider as it rises, not thinner
    const side = (1 / Math.sqrt(clamp(1 + stretch + P.bk, 0.78, 1.25))) * (1 + breath * 0.006);
    body.scale.set(body.scale.x * side, body.scale.y * k, body.scale.z * side);
  }
  if (head) {
    save(head);
    if (u.kind === 'crab') turn(head, 0, (lookY + P.hy) * 0.6, P.hz * 0.4);
    else {
      turn(head, hx + lookX + P.hx + breath * 0.008 * calm - rx * 0.45, hy + lookY * 0.84 + P.hy, hz + P.hz - rz * 0.5 - lookY * 0.1 + Math.sin(T0 * 0.61) * 0.018 * calm);
      head.position.y += breath * 0.004 * calm - hopK * 0.05 * w;
    }
  }

  // a long neck: every joint takes a share of the look and answers a beat after the one below it
  if (who.neck && b.neck1) {
    for (let i = 0; i < 3; i++) {
      const n = b[NECKS[i]], lag = i * 0.6;
      if (!n) break;
      save(n);
      turn(n, P.neck * (0.5 - i * 0.17) + lookX * 0.14 + P.hx * 0.22 + m.sad * 0.13 - rx * 0.2 + Math.sin(T0 * 1.3 - lag) * 0.014 * calm + Math.sin(m.phase * 2 - 0.9 - lag) * 0.028 * w,
        lookY * 0.16 + P.hy * 0.2 - clamp(turning * 0.02, -0.08, 0.08), P.hz * 0.22 - rz * 0.25 + Math.sin(T0 * 0.8 - lag) * 0.026 * calm + Math.sin(m.phase - 0.5 - lag) * 0.03 * w);
    }
    if (head) turn(head, -P.neck * 0.8 - m.sad * 0.12, 0, 0);
  }
  if (P.frill && b.frill) { save(b.frill); turn(b.frill, P.frill, 0, 0); }

  // arms, wings, claws: swing against the legs a beat late, hang easy at rest. Arms a game has posed are its own.
  const limbs = u.arms || u.wings || u.claws;
  if (limbs) {
    const posed = Math.max(angleTo0(limbs[0]), angleTo0(limbs[1]));
    m.free += ((posed < 0.09 && !(u.noLook && u.arms) ? 1 : 0) - m.free) * Math.min(1, dt * 7);
    const al = Math.sin(m.phase - 0.45) * armSwing * w, f = 0.25 + 0.75 * m.free;
    const ease = u.arms ? -0.26 * m.free * (1 - m.air) : 0;
    const wingy = !u.arms;
    for (let i = 0; i < 2; i++) {
      const a = limbs[i], s = i ? 1 : -1;
      save(a);
      const drift = Math.sin(T0 * 1.9 - 0.7 - i * 0.5) * 0.028 * calm * m.free;
      const flap = wingy && u.wings ? w * (gait === 'waddle' ? 0.16 + 0.16 * (0.5 + 0.5 * Math.sin(m.phase * 2 - 0.6 + i * 0.5)) : 0.08) : 0;
      const raise = (armOut * f + ease + drift + flap) + P.up + (i ? P.upR : P.upL);
      if (u.wings) feather(a, i, m, dt, u.kind === 'duck' || u.kind === 'gull' ? 0.4 : 1); // (their wings fold back: less twist, or they go edge-on)
      turn(a, (i ? al : -al) * f * (wingy ? 0.5 : 1) - P.fwd, 0, s * raise);
    }
    // a wing beat carries the body: down goes the wing, up goes the bird
    if (u.wings && body) body.position.y += clamp((m.wingV[0] + m.wingV[1]) * -0.0035, -0.03, 0.035);
  }

  // legs: planted feet stay where they are while the body moves over them; the other foot lifts and reaches
  const legs = m.legs || (m.legs = [['legL', 0], ['legR', 1], ['legFL', 0], ['legFR', 1], ['legBL', 1, 0.55], ['legBR', 0, 0.55]].filter((l) => b[l[0]]));
  for (const [name, odd, late = 0] of legs) {
    const L = b[name], ph = m.phase - late + (odd ? Math.PI : 0);
    save(L);
    if (body && L.parent === body && plant > 0.01) {
      _bq.copy(body.quaternion).invert();
      _lp.copy(L.position).multiply(B.s).applyQuaternion(B.q).add(B.p).sub(body.position).applyQuaternion(_bq).divide(body.scale);
      L.position.lerp(_lp, plant);
      _tq.copy(_bq).multiply(B.q).multiply(L.quaternion);
      L.quaternion.slerp(_tq, plant);
    }
    const up = Math.max(0, -Math.cos(ph));
    let sw = hop ? hopLeg * w + (m.air > 0.01 ? hopLeg * (1 - w) : 0) : Math.sin(ph) * legA * legW + hopLeg * (odd ? 1 : 0.75);
    if (m.held > 0.02) sw += Math.sin(t * 5.5 + m.ph + (odd ? 1.9 : 0)) * 0.16 * m.held;
    if (P.leg && odd) sw -= P.leg;
    if (sw) turn(L, sw, 0, 0);
    L.position.y += (hop ? 0 : up * lift * legW) + (P.leg && odd ? P.leg * 0.1 : 0);
  }

  // beak: feelings, calls and speech (Pip is the narrator, so Pip's beak follows the recorded voice)
  if (b.beak) {
    const F = u.face?.userData;
    if (F) F.speak = u.kind === 'pip' && !u.napping && voiceBusy();
    const open = clamp((F?.gape || 0) + P.beak, 0, 1);
    if (open > 0.005) { save(b.beak); b.beak.rotation.x += open * (GAPE[u.kind] || 0.35); }
  }

  // trunk curl
  if (P.trunk && u.trunk) u.trunk.forEach((s, i) => { save(s); s.rotation.x -= P.trunk * (0.35 + i * 0.25); });

  const more = CAST.get(u.kind)?.after;
  if (more) { NOW.dt = dt; NOW.t = t; NOW.w = w; NOW.idle = idle; NOW.breath = breath; NOW.P = P; more(g, m, NOW); }
}
// how far the hips reach to the side (for lying down)
function halfWidth(b) { const L = b.legL || b.legFL || b.legBL; return L ? Math.min(0.75, Math.abs(L.position.x) + 0.22) : 0.45; }
const mix3 = (a, b, c, t) => (t < 0.5 ? a + (b - a) * smooth(0, 1, t * 2) : b + (c - b) * smooth(0, 1, t * 2 - 1));

// A wing is not a plank: as it beats it twists, cups air on the way down and trails on the way up. The game only
// raises and lowers it (rotation.z); the rest is added here from how fast it is moving.
const _rel = new T.Quaternion();
function feather(a, i, m, dt, twist) {
  const q0 = a.userData.q0;
  if (!q0) return;
  _rel.copy(q0).invert().multiply(a.quaternion);
  const ang = wrap(2 * Math.atan2(_rel.z, _rel.w)) * (i ? -1 : 1);
  const vel = (ang - m.wing[i]) / dt;
  m.wing[i] = ang;
  m.wingV[i] += (clamp(vel, -14, 14) - m.wingV[i]) * Math.min(1, dt * 16);
  const v = m.wingV[i], s = i ? 1 : -1;
  if (Math.abs(v) < 0.02 && Math.abs(ang) < 0.02) return;
  a.quaternion.multiply(_tq.setFromEuler(_e.set(0, clamp(v * 0.05, -0.5, 0.5) * -s * twist, 0, 'XYZ')));
  turn(a, clamp(v * -0.018, -0.18, 0.18), s * clamp(ang, 0, 1.4) * 0.16, 0);
  a.scale.y *= 1 + clamp(-v * 0.012, -0.05, 0.1);
}

let nextMover = null;
onBeforeRender((dt, t) => {
  if (dt <= 0) return;
  frameNo++;
  const now = performance.now() / 1000;
  mover = nextMover; nextMover = null; moverV *= Math.max(0, 1 - dt * 3);
  for (const g of live) {
    const u = g.userData;
    if (!g.visible || u._gone) continue;
    const prop = u.still || (typeof u.kind === 'string' && u.kind.startsWith('prop_')); // props don't walk, sway or look around
    if (!prop) animate(g, dt, t, now);
    if (u.springs?.length) {
      const m = u.motion, who = WHO[u.kind];
      let wag = 0;
      if (m && !prop && who?.swish) { m.wagT += dt * (1.5 + m.glad * 4 + (m.swish - 1) * 1.6) * who.tempo * m.ex; wag = who.swish * m.swish * (1 + m.glad * 0.5) * (1 - m.sad * 0.8) * (u.noLook ? 0.4 : 1); }
      g.updateMatrixWorld(true);
      stepSprings(u.springs, Math.min(dt, 1 / 30), wag, m ? m.wagT : 0, g);
    }
  }
  updateFaces(dt, t);
});
onAfterRender(() => {
  for (const o of touched) { const v = o._pose0; o.position.copy(v.p); o.quaternion.copy(v.q); o.scale.copy(v.s); }
  touched.length = 0;
});

// (An automatic render-time 'personal space' push was tried here and removed: it made walking characters
// stall and then snap through furniture. Clipping is solved by staging/animation in each game instead.)
