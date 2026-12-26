// Penguin shop: what is for sale, how each friend enjoys it, and the shopping lists.
// Every good is an existing word model, baked into one mesh (see bake) and stood on its own middle, so a good can be
// held, laid on the belt and drawn on the list the same way.
import * as T from '../three.js';
import { toon, inkOutline } from '../engine/toon.js';
import { propModel } from '../engine/prop-models.js';
import { renderer } from '../engine/stage.js';

// ---------- one model -> one mesh (plus its ink) ----------
// Word models come as many small skinned layers (the teddy is 21 draw calls). None of them moves here, so all layers
// are joined at rest into a single geometry. apart: layers kept as meshes of their own (lights that change colour).
const baked = new Map();
const _v = new T.Vector3(), _n = new T.Matrix3(), _white = new T.Color(1, 1, 1);
function join(meshes) {
  let nv = 0, ni = 0;
  for (const m of meshes) { nv += m.geometry.attributes.position.count; ni += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), I = new Uint32Array(ni);
  let v0 = 0, i0 = 0;
  for (const m of meshes) {
    const g = m.geometry, p = g.attributes.position, c = g.attributes.color;
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.normal, q = m.material.color || _white;
    _n.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray(P, (v0 + i) * 3);
      _v.fromBufferAttribute(n, i).applyMatrix3(_n).normalize().toArray(N, (v0 + i) * 3);
      if (c) { C[(v0 + i) * 3] = c.getX(i) * q.r; C[(v0 + i) * 3 + 1] = c.getY(i) * q.g; C[(v0 + i) * 3 + 2] = c.getZ(i) * q.b; } else q.toArray(C, (v0 + i) * 3);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) I[i0++] = g.index.getX(i) + v0;
    else for (let i = 0; i < p.count; i++) I[i0++] = i + v0;
    v0 += p.count;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(P, 3));
  g.setAttribute('normal', new T.BufferAttribute(N, 3));
  g.setAttribute('color', new T.BufferAttribute(C, 3));
  g.setIndex(new T.BufferAttribute(I, 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData.shared = true;
  // the ink is pushed along normals averaged at every corner, so it never tears at a hard edge
  const sum = new Map(), key = new Array(nv), S = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    const k = (key[i] = Math.round(P[i * 3] * 4e3) + ',' + Math.round(P[i * 3 + 1] * 4e3) + ',' + Math.round(P[i * 3 + 2] * 4e3));
    const a = sum.get(k);
    if (a) { a[0] += N[i * 3]; a[1] += N[i * 3 + 1]; a[2] += N[i * 3 + 2]; } else sum.set(k, [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]);
  }
  for (let i = 0; i < nv; i++) { const a = sum.get(key[i]), l = Math.hypot(a[0], a[1], a[2]) || 1; S[i * 3] = a[0] / l; S[i * 3 + 1] = a[1] / l; S[i * 3 + 2] = a[2] / l; }
  const ink = new T.BufferGeometry();
  ink.setAttribute('position', g.attributes.position);
  ink.setAttribute('normal', new T.BufferAttribute(S, 3));
  ink.setAttribute('color', g.attributes.color);
  ink.setIndex(g.index);
  ink.boundingBox = g.boundingBox; ink.boundingSphere = g.boundingSphere;
  ink.userData.shared = true;
  return { g, ink };
}
function bakeParts(kind, apart) {
  const id = kind + '|' + apart.join();
  if (baked.has(id)) return baked.get(id);
  const w = propModel(kind);
  if (!w) { baked.set(id, null); return null; }
  w.updateMatrixWorld(true);
  const main = [], own = {};
  w.traverse((o) => {
    if (!o.isMesh || o.userData.outline || !o.visible || !o.geometry.attributes.position) return;
    const name = o.name.replace(/\.\d+$/, '');
    if (apart.includes(name)) (own[name] = own[name] || []).push(o); else main.push(o);
  });
  const out = { main: join(main), own: {} };
  for (const [k, l] of Object.entries(own)) out.own[k] = join(l);
  baked.set(id, out);
  return out;
}
const inks = new Map();
export function inkMat(th) {
  const k = th.toFixed(4);
  if (!inks.has(k)) { const m = inkOutline(th, true); m.userData.shared = true; inks.set(k, m); }
  return inks.get(k);
}
const painted = toon(0xffffff, { vertexColors: true });
export function bake(kind, { ink = 0.02, scale = 1, apart = [] } = {}) {
  const b = bakeParts(kind, apart), g = new T.Group();
  if (!b) return g;
  const add = (q) => {
    const m = new T.Mesh(q.g, painted);
    m.castShadow = m.receiveShadow = true;
    if (ink) { const o = new T.Mesh(q.ink, inkMat(ink / scale)); o.userData.outline = true; m.add(o); }
    m.scale.setScalar(scale);
    g.add(m);
    return m;
  };
  g.userData.main = add(b.main);
  g.userData.parts = {};
  for (const [k, q] of Object.entries(b.own)) g.userData.parts[k] = add(q);
  g.userData.box = b.main.g.boundingBox.clone();
  g.userData.box.min.multiplyScalar(scale); g.userData.box.max.multiplyScalar(scale);
  return g;
}

// ---------- the goods ----------
// w, h: the biggest it may be on the shelf; ry: which way it looks best; use: what a friend does with it.
export const GOODS = {
  apple: { kind: 'prop_word_apple', say: 'apple', w: 1.02, h: 1.1, use: 'bite' },
  bread: { kind: 'prop_word_bread', say: 'bread', w: 1.3, h: 1.1, use: 'bite' },
  milk: { kind: 'prop_k_milk', say: 'milk', w: 1.0, h: 1.18, use: 'drink' },
  banana: { kind: 'prop_m_banana', say: 'banana', w: 1.25, h: 1.1, use: 'bite' },
  cake: { kind: 'prop_word_cake', say: 'cake', w: 1.15, h: 1.2, use: 'bite' },
  ball: { kind: 'prop_word_ball', say: 'ball', w: 1.06, h: 1.06, use: 'toss' },
  teddy: { kind: 'prop_word_teddy', say: 'teddy', w: 1.1, h: 1.24, use: 'hug' },
  fish: { kind: 'prop_fish', say: 'fish', w: 1.28, h: 1.0, use: 'toss' },
  book: { kind: 'prop_word_book', say: 'book', w: 1.2, h: 1.12, use: 'read' },
  hat: { kind: 'prop_word_hat', say: 'hat', w: 1.0, h: 1.18, use: 'wear' },
  scarf: { kind: 'prop_word_scarf', say: 'scarf', w: 1.0, h: 1.22, use: 'wear' },
  car: { kind: 'prop_word_car', say: 'car', w: 1.3, h: 1.05, use: 'toss' },
};
// A good, standing on its own middle: userData.hh / hw / hd are its half height, width and depth.
export function makeGood(id, k = 1) {
  const G = GOODS[id];
  const probe = bake(G.kind, { ink: 0 }).userData.box, sz = probe.getSize(new T.Vector3());
  const s = Math.min(G.w / sz.x, G.h / sz.y) * k;
  const inner = bake(G.kind, { ink: 0.022, scale: s });
  const c = probe.getCenter(new T.Vector3()).multiplyScalar(s);
  inner.position.set(-c.x, -c.y, -c.z);
  const turn = new T.Group(); turn.add(inner);       // leans and pulses live here; the group itself is the place
  const g = new T.Group(); g.add(turn);
  Object.assign(g.userData, { id, good: G, turn, hw: (sz.x * s) / 2, hh: (sz.y * s) / 2, hd: (sz.z * s) / 2, size: s });
  return g;
}

// ---------- the picture list's pictures: a photo of the real thing, taken once ----------
const photos = new Map();
export function photoOf(id) {
  if (photos.has(id)) return photos.get(id);
  const g = makeGood(id), u = g.userData;
  const sc = new T.Scene();
  sc.add(g, new T.HemisphereLight(0xfffaf2, 0xd9cfe0, 1.5));
  const sun = new T.DirectionalLight(0xfff3de, 2.3); sun.position.set(5, 12, 9); sc.add(sun);
  const r = Math.max(u.hw, u.hh) * 1.07, d = 7;
  const cam = new T.PerspectiveCamera((2 * Math.atan(r / d) * 180) / Math.PI, 1, 1, 20);
  cam.position.set(0, d * 0.13, d); cam.lookAt(0, 0, 0);
  const rt = new T.WebGLRenderTarget(288, 288, { type: T.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
  const was = renderer.getRenderTarget(), col = renderer.getClearColor(new T.Color()), al = renderer.getClearAlpha(), sh = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = false;
  renderer.setRenderTarget(rt); renderer.setClearColor(0xffffff, 0); renderer.clear(); renderer.render(sc, cam);
  renderer.setRenderTarget(was); renderer.setClearColor(col, al); renderer.shadowMap.enabled = sh;
  rt.texture.userData.shared = true;
  photos.set(id, rt.texture);
  return rt.texture;
}

// ---------- the rounds ----------
// who: the customer; list: what is on it (the first one is what the friend uses at once); pay: coins.
// shelf: what stands on the shelf besides the list (Level 1: nothing else).
const pick = (a, n) => { const b = a.slice(), out = []; while (out.length < n && b.length) out.push(b.splice(Math.floor(Math.random() * b.length), 1)[0]); return out; };
export function plan(level) {
  if (level === 0) {
    return [
      { who: 'polarbear', list: pick(['apple', 'cake'], 1), pay: 1 },
      { who: 'seal', list: ['hat'], pay: 1 },
      { who: 'fox', list: ['ball', ...pick(['banana', 'milk'], 1)], pay: 1 },
      { who: 'owl', list: ['book', ...pick(['apple', 'cake'], 1)], pay: 1 },
      { who: 'bunny', list: ['teddy', ...pick(['milk', 'bread'], 1)], pay: 1 },
    ];
  }
  if (level === 1) {
    return [
      { who: 'bear', list: ['banana', 'milk'], shelf: ['teddy', 'hat', 'ball', 'book'] },
      { who: 'seal', list: ['hat', 'fish'], shelf: ['apple', 'teddy', 'bread', 'book'] },
      { who: 'owl', list: ['book', 'apple', 'ball'], shelf: ['milk', 'teddy', 'cake'] },
      { who: 'fox', list: ['cake', 'milk', 'car'], shelf: ['ball', 'banana', 'fish'] },
      { who: 'polarbear', list: ['teddy', 'bread', 'apple'], shelf: ['car', 'hat', 'banana'] },
    ].map((r) => ({ ...r, pay: r.list.length }));
  }
  return [
    { who: 'fox', list: ['apple', 'ball'], shelf: ['hat', 'milk', 'book', 'car'], pay: 1 },
    { who: 'seal', list: ['hat', 'milk'], shelf: ['fish', 'cake', 'teddy', 'banana'], pay: 2 },
    { who: 'owl', list: ['book', 'cake'], shelf: ['ball', 'bread', 'fish', 'apple'], pay: 3 },
    { who: 'cat', list: ['fish', 'milk', 'hat'], shelf: ['banana', 'car', 'teddy'], pay: 4 },
    { who: 'polarbear', list: ['teddy', 'cake', 'banana'], shelf: ['book', 'ball', 'bread'], pay: 5 },
  ];
}

// ---------- a bite ----------
// Leaves a scoop out of a good: fragments inside a ball near its top corner are dropped, and its insides show pale.
export function biteOut(good) {
  const u = good.userData, inner = u.turn.children[0], m = inner.userData.main, k = m.scale.x;
  const c = new T.Vector3(u.hw * 0.62, u.hh * 0.62, u.hd * 0.55).sub(inner.position).divideScalar(k);
  if (u.id === 'apple') c.set(u.hw * 0.92, -u.hh * 0.02, u.hd * 0.5).sub(inner.position).divideScalar(k);   // clear of the leaf
  if (u.id === 'banana') c.set(u.hw * 0.98, u.hh * 0.7, 0).sub(inner.position).divideScalar(k);
  const r = (Math.min(u.hw, u.hh) * 0.62) / k;
  const at = (u.bite = { value: new T.Vector4(c.x, c.y, c.z, r), max: r * 1.7 });
  const uni = { uBite: at };
  const body = painted.clone(), was = body.onBeforeCompile;
  body.onBeforeCompile = (s, q) => {
    was(s, q); Object.assign(s.uniforms, uni);
    s.fragmentShader = 'uniform vec4 uBite;\n' + s.fragmentShader.replace('void main() {', 'void main() {\nif (distance(vPaint, uBite.xyz) < uBite.w) discard;');
  };
  body.customProgramCacheKey = () => 'll-finish-bite';
  m.material = body;
  const head = 'varying vec3 vR; uniform vec4 uBite;', cut = 'if (distance(vR, uBite.xyz) < uBite.w) discard;';
  for (const o of m.children) if (o.userData.outline) o.material = inkOutline(0.022 / k, true, { key: 'shop-bite', head, pass: 'vR = position;', cut, uniforms: uni });
  const flesh = new T.MeshBasicMaterial({ color: { apple: 0xfff3cf, bread: 0xffeec8, banana: 0xfff4c4, cake: 0xffe2b4 }[u.id] || 0xfff0d0, side: T.BackSide });
  flesh.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = 'varying vec3 vR;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position;');
    s.fragmentShader = head + '\n' + s.fragmentShader.replace('void main() {', 'void main() {\n' + cut);
  };
  flesh.customProgramCacheKey = () => 'shop-flesh';
  m.add(new T.Mesh(m.geometry, flesh));
}
