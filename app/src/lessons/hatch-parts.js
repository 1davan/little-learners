// One more egg: its models. The bank, nest, basket and card come from prop_hatch_set / prop_hatch_nest; the babies and
// Mummy are lighter copies of the Dino Island cast (prop_hatch_baby, prop_hatch_mummy), so a whole family fits on screen.
import * as T from '../three.js';
import { orCreature, addCast } from '../engine/creature.js';
import { makeDinoBaby, makeAnimal } from '../engine/actors.js';
import { scMesh, glow } from '../engine/scenery.js';
import { toon, toonUnique, blobShadow, inkOutline, basic, geo } from '../engine/toon.js';

const SET = 'prop_hatch_set';
// five families of colour: the baby, and the pale egg it comes out of (so a blue egg always holds a blue baby)
export const COLS = [
  { baby: 0x9ad75f, egg: 0xe2f6b4 }, { baby: 0xff9a86, egg: 0xffd2c4 }, { baby: 0x74c6f4, egg: 0xc6ebff },
  { baby: 0xffcf52, egg: 0xffeeaa }, { baby: 0xb99cf2, egg: 0xe3d6ff },
];
const LIME = 0x9ad75f;
// The ink line and the shadow of a model come from its layer of the same shape in far fewer triangles.
const plain = (kind, layer, ink, cast = true, tint) => {
  const m = scMesh(kind, layer, { ink, tint }), g = new T.Group();
  if (!m) return g;
  const o = m.children[0]; o.castShadow = cast;
  g.applyMatrix4(m.matrix); g.add(o);
  return g;
};
const add = (g, kind, layer, o, cast = true) => { const m = scMesh(kind, layer, o); if (m) { m.castShadow = cast; g.add(m); } return m; };

// ---------- recolouring (as models/dinos.js does it): the skin and its even darker spots change, cream and shell stay ----------
const recoloured = new Map();
function recolour(geo, color, hat = 0) {
  const key = geo.uuid + color + ',' + hat, h = new T.Color(hat || 0xffffff), py = geo.attributes.position;
  if (recoloured.has(key)) return recoloured.get(key);
  const was = geo.attributes.color, col = was.clone(), b = new T.Color(LIME), c = new T.Color(color);
  for (let i = 0; i < was.count; i++) {
    const r = was.getX(i) / b.r, g = was.getY(i) / b.g, l = was.getZ(i) / b.b, k = (r + g + l) / 3;
    if (Math.max(r, g, l) - Math.min(r, g, l) < 0.03 + 0.03 * k) col.setXYZ(i, Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k));
    else if (hat && py.getY(i) > 0.42) col.setXYZ(i, was.getX(i) * h.r, was.getY(i) * h.g, was.getZ(i) * h.b); // the shell on its head, in its own egg's colour
  }
  const out = new T.BufferGeometry();
  for (const [k, a] of Object.entries(geo.attributes)) out.setAttribute(k, a);
  out.setAttribute('color', col);
  out.setIndex(geo.index);
  out.boundingSphere = geo.boundingSphere;
  out.userData.shared = true;
  recoloured.set(key, out);
  return out;
}

// ---------- the family ----------
const inks = new Map();
const inkOf = (th) => { if (!inks.has(th)) { const m = inkOutline(th, true); m.userData.shared = true; inks.set(th, m); } return inks.get(th); };
// a rigged one: only its plain layer is outlined and casts the shadow
function lighten(g, ink) {
  const u = g.userData, lod = u.layers && u.layers.lod, lines = [];
  if (!lod) return;
  g.traverse((o) => { if (o.isSkinnedMesh) { o.castShadow = false; if (o.userData.outline && o !== lod.outline) lines.push(o); } });
  for (const o of lines) o.removeFromParent();
  for (const l of Object.values(u.layers)) if (l !== lod) l.outline = l.mesh;
  lod.mesh.removeFromParent(); delete u.layers.lod;
  lod.outline.castShadow = true; lod.outline.material = inkOf(ink);
}
export function makeBaby(color, shell) {
  const g = orCreature('prop_hatch_baby', () => makeDinoBaby(color))(), u = g.userData;
  if (u.kind !== 'prop_hatch_baby') return g;
  u.kind = 'dinobaby'; // moves, breathes and acts like the hatchling it is
  u.height = 1.3;
  lighten(g, 0.024);
  if (u.face) for (const b of u.face.userData.brows.splice(0)) b.removeFromParent(); // (its forehead is under the shell: a raised brow would be cut to shreds by the rim)
  g.traverse((o) => { if (o.isSkinnedMesh && o.geometry.attributes.color) o.geometry = recolour(o.geometry, color); });
  const hat = u.layers.shellhat;
  if (hat) { hat.mesh.material = hat.mesh.material.clone(); hat.mesh.material.color.set(shell); } // the top of its own egg
  return g;
}
// (a longneck in everything but one habit: she doesn't graze, with babies sitting where her head would come down)
addCast('hatchmum', { who: { gait: 'stomp', tempo: 0.55, stride: 1.12, swish: 0.15, neck: 1, acts: ['reach', 'swish', 'tilt'] } });
export function makeMummy() {
  const g = orCreature('prop_hatch_mummy', () => makeAnimal('longneck'))();
  g.userData.kind = 'hatchmum';
  g.userData.height = 3.35;
  lighten(g, 0.03);
  return g;
}
// The same baby fast asleep: one still piece. userData.puff is the part that breathes and gets squashed.
// flip: curled the other way round
export function makeSnooze(color, shell, flip = false) {
  const g = new T.Group(), puff = new T.Group(), way = new T.Group();
  g.add(puff); puff.add(way); way.scale.x = flip ? -1 : 1;
  const src = scMesh('prop_hatch_snooze', undefined, { ink: 0 }), lash = scMesh('prop_hatch_snooze', 'lash', { ink: 0 }), line = scMesh('prop_hatch_snooze', 'lod', { ink: 0 }) || src;
  if (src) {
    const body = new T.Mesh(recolour(src.geometry, color, shell), toon(0xffffff, { vertexColors: true })), ol = new T.Mesh(recolour(line.geometry, color, shell), inkOf(0.024));
    ol.userData.outline = true;
    for (const m of [body, ol]) { m.applyMatrix4(src.matrix); way.add(m); }
    if (lash) way.add(lash);
  }
  const sh = blobShadow(0.52); sh.scale.z *= 0.9; g.add(sh);
  g.userData.puff = puff;
  return g;
}

// ---------- the egg ----------
// 1.0 tall, standing on its own origin, scaled by the game. Warmth is painted by the shader: a glow all over (uHeat) and
// brighter prints exactly where her finger has been (uSpots, in the shell's own space).
const SPOTS = 7;
function warmShell(color) {
  const m = toonUnique(color, { vertexColors: true }), was = m.onBeforeCompile;
  const u = { uHeat: { value: 0 }, uHit: { value: 0 }, uSpots: { value: Array.from({ length: SPOTS }, () => new T.Vector4(0, -9, 0, 0)) } };
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    Object.assign(s.uniforms, u);
    s.fragmentShader = `uniform float uHeat; uniform float uHit; uniform vec4 uSpots[${SPOTS}];\n` + s.fragmentShader.replace('#include <opaque_fragment>', `{
  float w = 0.0;
  for (int i = 0; i < ${SPOTS}; i++) { vec3 d = vPaint - uSpots[i].xyz; w += uSpots[i].w * exp(-dot(d, d) * 26.0); }
  w = clamp(uHeat * 0.72 + min(w, 1.0) * 0.6, 0.0, 1.0);
  outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.10, 0.90, 0.70) + vec3(0.17, 0.075, 0.0), w * 0.9);
  outgoingLight += vec3(1.0, 0.9, 0.7) * uHit * 0.1;
}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'hatch-warm';
  m.userData.u = u;
  return m;
}
const EGG = 'prop_hatch_egg';
export function makeEgg() {
  const g = new T.Group(), body = new T.Group(); // body turns about the egg's own middle when it rolls
  g.add(body);
  const mat = warmShell(0xffffff), part = {};
  const put = (name, layer, ink) => { const m = scMesh(EGG, layer, { ink }); if (m) { body.add(m); part[name] = m; } return m; };
  put('whole', undefined, 0); body.add((part.line = plain(EGG, 'lod', 0.026))); put('bottom', 'shell_bottom', 0.02);
  for (let i = 1; i <= 3; i++) put('crack' + i, 'crack' + i, 0);
  for (const k of ['whole', 'bottom']) if (part[k]) part[k].material = mat;
  const halo = glow(0xffb95a, 1.7, 0); halo.position.set(0, 0.52, -0.42); halo.visible = false; g.add(halo);
  const show = (whole, cracks, halves) => {
    if (part.whole) part.whole.visible = whole;
    part.line.visible = whole;
    for (let i = 1; i <= 3; i++) if (part['crack' + i]) part['crack' + i].visible = whole && i <= cracks;
    if (part.bottom) part.bottom.visible = halves; // (its top is what the baby wears: the shell hat takes over the moment the egg opens)
  };
  Object.assign(g.userData, { body, part, halo, mat, u: mat.userData.u, spotI: 0,
    color(c) { mat.color.set(c); },
    crack(n) { show(true, n, false); },
    open() { show(false, 0, true); },
  });
  g.userData.crack(0);
  return g;
}
export const EGG_R = 0.395;

// ---------- the set ----------
export const TURF = 1.06; // the top of the grass on the bank, before it is scaled
export function makeBank(level) {
  const g = new T.Group(), turf = [0x9fd06a, 0xbcc868, 0x5c97a0][level], fern = [0x6cb557, 0x9cb84e, 0x4f9a88][level], earth = [0xffffff, 0xfff0dc, 0xaab4d8][level];
  add(g, SET, undefined, { tint: earth, ink: 0 }, false); add(g, SET, 'stones', { tint: earth, ink: 0.016 }, false);
  add(g, SET, 'turf', { tint: turf, ink: 0.02 }, false); add(g, SET, 'sprout', { tint: fern, ink: 0 }, false);
  return g;
}
export function makeNest() {
  const g = new T.Group();
  add(g, 'prop_hatch_nest', undefined, { ink: 0 }, false); g.add(plain('prop_hatch_nest', 'lod', 0.018, false)); add(g, SET, 'straws', { ink: 0 }, false);
  const ring = new T.Mesh(geo.torus(1.17, 0.2, Math.PI * 2, 5, 16), basic(0, { colorWrite: false, depthWrite: false })); // (seen only by the sun: the shadow of all those twigs)
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.2; ring.castShadow = true; g.add(ring);
  return g;
}
export function makeBasket() { const g = new T.Group(); add(g, SET, 'basket', { ink: 0 }, false); g.add(plain(SET, 'basketlod', 0.019)); add(g, SET, 'bed', { ink: 0 }, false); return g; }
// a hollow for one egg, on its own material, so it can glow when an egg comes near
export function makeCup() {
  const g = new T.Group(), m = scMesh(SET, 'cup', { ink: 0 });
  if (m) { m.material = toonUnique(0xffffff, { vertexColors: true }); g.add(m); }
  g.userData.lit = (k) => { if (m) { m.material.emissive.setRGB(0.5 * k, 0.36 * k, 0.08 * k); } };
  return g;
}

// ---------- the number card ----------
// dots as on a dice, or in a row of five that fills up (L1)
const DICE = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]] };
export const dice = (n) => DICE[n];
export function makeSign() {
  const g = new T.Group(), spin = new T.Group();
  add(g, SET, 'sign', { ink: 0.018 }); add(g, SET, 'signleaf', { ink: 0.012 }, false);
  spin.position.y = 0.92; g.add(spin);
  add(spin, SET, 'card', { ink: 0.016 }, false); add(spin, SET, 'cardface', { ink: 0 }, false);
  const c = document.createElement('canvas'); c.width = 384; c.height = 360;
  const x = c.getContext('2d'), tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  const face = new T.Mesh(new T.PlaneGeometry(1.22, 1.22 * 360 / 384), new T.MeshBasicMaterial({ map: tex, transparent: true, fog: false }));
  face.position.z = 0.068; spin.add(face);
  const S = { n: 0, lit: 0, row: false, pop: 0 }; // pop: the newest dot swells for a moment
  const dot = (px, py, r, on) => {
    x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2);
    x.fillStyle = on ? '#ff8a3c' : '#f1e3c3'; x.fill();
    x.lineWidth = 7; x.strokeStyle = on ? '#8a3d1c' : '#a98e63'; x.stroke();
    if (on) { x.beginPath(); x.ellipse(px - r * 0.3, py - r * 0.38, r * 0.3, r * 0.2, -0.6, 0, Math.PI * 2); x.fillStyle = 'rgba(255,240,210,.85)'; x.fill(); }
  };
  const draw = () => {
    x.clearRect(0, 0, 384, 360);
    x.fillStyle = '#3a2838'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    const num = (px, py, size) => { x.font = `800 ${size}px "Baloo 2", "Arial Rounded MT Bold", "Nunito", sans-serif`; x.fillText(S.n ? String(S.n) : '', px, py); };
    if (S.row) {
      num(192, 236, 250);
      for (let i = 0; i < 5; i++) dot(48 + i * 72, 306, 25 * (i === S.lit - 1 ? 1 + S.pop * 0.35 : 1), i < S.lit);
    } else {
      num(86, 258, 235);
      (DICE[S.n] || []).forEach(([a, b], i) => dot(286 + a * 55, 180 + b * 74, 31 * (i === S.lit - 1 ? 1 + S.pop * 0.3 : 1), i < S.lit));
    }
    tex.needsUpdate = true;
  };
  draw();
  Object.assign(g.userData, { spin, S, draw });
  return g;
}

// ---------- shell chips: a handful of curved flakes that hop, land and melt into the straw ----------
export function makeChips(n = 18) {
  const p = new T.CircleGeometry(0.075, 5); p.scale(1.15, 0.8, 1);
  const A = p.attributes.position; for (let i = 0; i < A.count; i++) A.setZ(i, -4 * (A.getX(i) ** 2 + A.getY(i) ** 2));
  p.computeVertexNormals();
  const im = new T.InstancedMesh(p, toonUnique(0xffffff, { side: T.DoubleSide }), n), L = [];
  im.frustumCulled = false;
  const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), s = new T.Vector3(), zero = new T.Matrix4().makeScale(0, 0, 0), col = new T.Color();
  for (let i = 0; i < n; i++) { L.push({ on: false, p: new T.Vector3(), v: new T.Vector3(), r: new T.Vector3(), w: new T.Vector3(), t: 0, y: 0, k: 1 }); im.setMatrixAt(i, zero); im.setColorAt(i, col.set(0xffffff)); }
  let next = 0, any = false;
  im.userData.burst = (at, count, size, color, floor) => {
    for (let i = 0; i < count; i++) {
      const c = L[next], a = Math.random() * Math.PI * 2, sp = (0.5 + Math.random() * 0.9) * size;
      im.setColorAt(next, col.set(color)); next = (next + 1) % n;
      c.on = any = true; c.t = 0; c.y = floor; c.k = size * (0.7 + Math.random() * 0.6);
      c.p.set(at.x + Math.cos(a) * 0.3 * size, at.y, at.z + Math.sin(a) * 0.3 * size + 0.1 * size);
      c.v.set(Math.cos(a) * sp, (1.5 + Math.random() * 1.2) * Math.sqrt(size), Math.sin(a) * sp * 0.7 + 0.4 * size);
      c.r.set(a, a * 2, 0); c.w.set(Math.random() * 12 - 6, Math.random() * 12 - 6, 0);
    }
    im.instanceColor.needsUpdate = true;
  };
  im.userData.tick = (dt) => {
    if (!any) return;
    any = false;
    for (let i = 0; i < n; i++) {
      const c = L[i];
      if (!c.on) continue;
      c.t += dt;
      if (c.t > 1.1) { c.on = false; im.setMatrixAt(i, zero); any = true; continue; }
      any = true;
      c.v.y -= 9 * dt; c.p.addScaledVector(c.v, dt);
      if (c.p.y < c.y) { c.p.y = c.y; c.v.set(0, 0, 0); c.w.multiplyScalar(0.5); c.r.x = -Math.PI / 2; }
      c.r.addScaledVector(c.w, dt);
      m.compose(c.p, q.setFromEuler(e.set(c.r.x, c.r.y, c.r.z)), s.setScalar(c.k * Math.min(1, (1.1 - c.t) * 3)));
      im.setMatrixAt(i, m);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  return im;
}
