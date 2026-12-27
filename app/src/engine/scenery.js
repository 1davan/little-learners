// Shared scenery pieces and the three world sceneries, each in three looks (Level 1/2/3):
//   meadow: spring · autumn (falling leaves, pumpkins) · winter (snow, snowman, snowflakes)
//   beach:  noon · sunset (sailboat, lanterns) · starry night (smiling moon, fireflies, jellyfish, bonfire)
//   farm:   spring · harvest (pumpkins, scarecrow, apple tree) · rainy day (rainbow, rain, puddles)
//   dressup (Home): sunny front garden (the house, picket fence, washing line) · bedroom (bed, star lights, toy shelf)
//            · cosy room on a rainy evening (coat pegs, wellies, armchair, lamp)
//   build:  sunny sandpit site (crane, digger, sand heaps) · brick yard at golden hour (pallets, cement mixer)
//            · night site (stars, moon, tall work lights, blinking lamps)
//   dino, snow: the two islands live in scenery-dino.js and scenery-snow.js and are built from the helpers here
// Play areas (x -6..6, z -2..4) are kept clear; animated extras are instanced / Points so they stay cheap.
// Grounds, hills, water and paths are painted by scenery-paint.js; everything standing on them is a Blender model.
// Depth: colours soften toward the sky and ink lines melt into the paint with distance, so the characters at the
// front carry the darkest lines and the strongest colour.
import * as T from '../three.js';
import { mesh, geo, toon, toonUnique, blobShadow, basic, inkOutline } from './toon.js';
import { C } from './actors.js';
import { makeDuck, makeBeachBall } from './beach.js';
import { stillProp } from './farm.js';
import { paintGround, paintPatch, paintHills, paintSea, paintPool, paintedCloth } from './scenery-paint.js';
import { garmentProp, hasCreature, makeCreature } from './creature.js';
import { propModel } from './prop-models.js';
import { dinoLook } from './scenery-dino.js';
import { snowLook } from './scenery-snow.js';

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + rnd() * (b - a);
const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _v = new T.Vector3(), _s = new T.Vector3();

// ---------- textures (made once, shared) ----------
function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.userData.shared = true;
  return t;
}
let _glow = null, _star = null;
function glowTex() {
  return _glow || (_glow = canvasTex(64, (x, n) => {
    const r = x.createRadialGradient(n / 2, n / 2, 1, n / 2, n / 2, n / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = r; x.fillRect(0, 0, n, n);
  }));
}
function starTex() {
  return _star || (_star = canvasTex(64, (x, n) => {
    const r = x.createRadialGradient(32, 32, 1, 32, 32, 30);
    r.addColorStop(0, 'rgba(255,250,210,0.9)'); r.addColorStop(1, 'rgba(255,250,210,0)');
    x.fillStyle = r; x.fillRect(0, 0, n, n);
    x.fillStyle = '#fffbe0'; x.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, d = i % 2 ? 9 : 22; x.lineTo(32 + Math.cos(a) * d, 32 + Math.sin(a) * d); }
    x.closePath(); x.fill();
  }));
}
// A soft additive glow sprite (lanterns, fire, jellyfish, moon).
export function glow(col, s = 1, opacity = 0.8) {
  const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: col, transparent: true, opacity, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
  sp.scale.setScalar(s);
  return sp;
}
const glowMat = (col, o = {}) => new T.MeshBasicMaterial({ color: col, fog: false, ...o });

// ---------- Blender-built nature scenery (tools/blender/creatures/prop_*.py) ----------
// Scenery is on screen all the time and in dozens, so each model layer becomes a plain static mesh that shares the
// loaded geometry (no skeleton, no per-frame cost): one toon draw + one ink outline per layer. Colour variants tint a
// layer (its white vertex paint multiplied by the material colour).
// Toon paint that pales toward the sky colour with distance (on top of the fog, which only starts at 30).
const _far = new Map();
function farToon(tint) {
  if (!_far.has(tint)) {
    const m = toonUnique(tint, { vertexColors: true }), prev = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      prev.call(m, s, r);
      s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', `
#ifdef USE_FOG
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(19.0, 46.0, vFogDepth) * 0.42);
#endif
#include <fog_fragment>`);
    };
    m.customProgramCacheKey = () => 'scenery-far';
    m.userData.far = true;
    m.userData.shared = true;
    _far.set(tint, m);
  }
  return _far.get(tint);
}
// The house ink line for scenery: a deep shade of the paint under it, melting into that paint with distance.
// merged: push along the merged normals (attribute inkN) of hard-edged models.
const _farInk = new Map();
function farInk(th, tint, merged) {
  const key = th + '|' + tint + '|' + merged;
  if (!_farInk.has(key)) {
    const uTint = { value: new T.Color(tint) };
    const m = inkOutline(th, true, { key: 'scenery-ink' + merged, uniforms: { uTint },
      ...(merged ? { head: 'attribute vec3 inkN;', push: '0.0', pass: `transformed += inkN * ${th.toFixed(4)} * clamp(inkD / 15.0, 0.42, 1.25);` } : {}) });
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      prev.call(m, s, r);
      s.fragmentShader = 'uniform vec3 uTint;\n' + s.fragmentShader.replace('#include <fog_fragment>', `
#ifdef USE_FOG
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(19.0, 46.0, vFogDepth) * 0.42);
#endif
#include <fog_fragment>`).replace('#include <alphamap_fragment>', `{
  vec3 pt = vColor.rgb * uTint;
#ifdef USE_FOG
  diffuseColor.rgb = mix(mix(diffuseColor.rgb, pt * pt * 0.17, 0.3), pt * 0.4, smoothstep(17.0, 32.0, vFogDepth) * 0.9);
#endif
}`);
    };
    m.userData.shared = true;
    m.userData.far = { tint, merged };
    _farInk.set(key, m);
  }
  return _farInk.get(key);
}
// Lighter copies of the models (tools/blender/lite.py) for what is far away or small: everything built inside
// lite(() => ...) is drawn from <kind>_lite where that exists.
let useLite = false;
export function lite(make) { const was = useLite; useLite = true; try { return make(); } finally { useLite = was; } }
const modelOf = (kind) => (useLite && hasCreature(kind + '_lite') ? kind + '_lite' : kind);
const _parts = new Map();
function propPart(kind, layer) {
  const from = modelOf(kind), key = from + '/' + layer;
  if (!_parts.has(key) && hasCreature(from)) {
    const gp = garmentProp(from, layer === 'skin' ? kind : layer);
    const m = gp && gp.children[0].children.find((o) => o.isMesh && !o.userData.outline);
    _parts.set(key, m ? { geometry: m.geometry, pos: m.position.clone(), quat: m.quaternion.clone(), scale: m.scale.clone() } : null);
  }
  return _parts.get(key) || null;
}
// unlit: for the sky (sun, moon, rainbow): flat glowing colour and an ink line the fog doesn't wash out
const _skyInk = new Map();
function skyInk(th) {
  if (!_skyInk.has(th)) {
    const m = new T.MeshBasicMaterial({ color: 0x7d7aa6, side: T.BackSide, fog: false });
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${th.toFixed(4)};`); };
    m.customProgramCacheKey = () => 'sky-ink' + th;
    m.userData.shared = true;
    _skyInk.set(th, m);
  }
  return _skyInk.get(th);
}
function natPart(kind, layer = 'skin', { tint = 0xffffff, outline = 0.03, unlit = false, sky = false } = {}) {
  const p = propPart(kind, layer);
  if (!p) return null;
  let m;
  if (unlit) {
    m = new T.Mesh(p.geometry, basic(tint, { vertexColors: true, fog: false }));
    if (outline) { const o = new T.Mesh(p.geometry, skyInk(outline)); o.userData.outline = true; m.add(o); }
  } else if (sky) { // clouds: lit, but no fog, no cast shadow and a soft sky-coloured line
    m = new T.Mesh(p.geometry, toon(tint, { vertexColors: true, fog: false }));
    if (outline) { const o = new T.Mesh(p.geometry, skyInk(outline)); o.userData.outline = true; m.add(o); }
  } else {
    m = new T.Mesh(p.geometry, farToon(tint));
    m.castShadow = m.receiveShadow = true;
    if (outline) { const o = new T.Mesh(p.geometry, farInk(outline, tint, false)); o.userData.outline = true; m.add(o); }
  }
  m.position.copy(p.pos); m.quaternion.copy(p.quat); m.scale.copy(p.scale);
  return m;
}
// stable pseudo-random variant pick from a position, so a scene looks the same every visit
const natPick = (n, ...k) => Math.abs(Math.round(k.reduce((a, v, i) => a + v * (3.7 + i * 5.3), 0))) % n;

// ---------- grass ----------
// Grass: soft tufts of three curved, tapering blades, darker at the root (vertex colour), one instanced draw call.
// Tufts grow in clumps: spots = [[x, z, radius, count]...].
let _tuft = null;
function tuftGeom() {
  if (_tuft) return _tuft;
  const pos = [], col = [], idx = [];
  const S = 3; // rings per blade, then the tip
  for (const [x0, z0, lean, yaw, h, w] of [[-0.08, 0.015, -0.6, 0.5, 0.32, 0.08], [0.0, -0.01, 0.1, 1.4, 0.42, 0.09], [0.085, 0.01, 0.65, -0.5, 0.3, 0.075]]) {
    const b0 = pos.length / 3;
    const ux = Math.cos(yaw), uz = Math.sin(yaw), vx = -uz, vz = ux;
    const axis = [];
    for (let i = 0; i < S; i++) {
      const t = i / S, cx = x0 + Math.sin(lean) * h * t * t, cy = h * t, hw = w * (1 - t * 0.75), th = hw * 0.45;
      axis.push([cx, cy, z0]);
      for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        pos.push(cx + a * hw * ux + b * th * vx, cy, z0 + a * hw * uz + b * th * vz);
        const c = 0.6 + 0.4 * t; col.push(c, c, c);
      }
    }
    pos.push(x0 + Math.sin(lean) * h, h, z0); col.push(1, 1, 1);
    axis.push([x0 + Math.sin(lean) * h, h, z0]);
    const tip = b0 + S * 4;
    const tri = (a, b, c, ring) => {
      // wind every face outward from the blade's axis
      const P = (k) => pos.slice(k * 3, k * 3 + 3);
      const [pa, pb, pc] = [P(a), P(b), P(c)];
      const n = new T.Vector3(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]).cross(new T.Vector3(pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]));
      const ax = axis[ring], out = new T.Vector3((pa[0] + pb[0] + pc[0]) / 3 - ax[0], 0, (pa[2] + pb[2] + pc[2]) / 3 - ax[2]);
      if (n.dot(out) < 0) idx.push(a, c, b); else idx.push(a, b, c);
    };
    for (let i = 0; i < S; i++) for (let k = 0; k < 4; k++) {
      const a = b0 + i * 4 + k, b = b0 + i * 4 + ((k + 1) % 4);
      if (i < S - 1) { tri(a, b, b + 4, i); tri(a, b + 4, a + 4, i); } else tri(a, b, tip, i);
    }
  }
  _tuft = new T.BufferGeometry();
  _tuft.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  _tuft.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  _tuft.setIndex(idx);
  _tuft.computeVertexNormals();
  _tuft.userData.shared = true;
  return _tuft;
}

function addGrass(g, color, spots) {
  const at = [];
  spots.forEach(([x, z, r, n], k) => { for (let i = 0; i < n; i++) { const a = i * 2.4 + k, d = r * Math.sqrt((i + 0.5) / n); at.push([x + Math.cos(a) * d * 1.5, z + Math.sin(a) * d * 0.7]); } });
  const im = new T.InstancedMesh(tuftGeom(), farToon(color), at.length);
  at.forEach(([x, z], i) => {
    _e.set(rr(-0.12, 0.12), rnd() * 6.28, rr(-0.1, 0.1)); _q.setFromEuler(_e);
    const w = rr(0.9, 1.35);
    im.setMatrixAt(i, _m.compose(_v.set(x, 0, z), _q, _s.set(w, rr(0.75, 1.4), w)));
  });
  g.add(im);
  return im;
}

// Sun with a soft glowing halo.
let haloTex = null;
export function makeSun(x, y, z, col = 0xfff1a0, { halo: hcol = 0xffffff, haloSize = 13, size = 1 } = {}) {
  const g = new T.Group();
  if (!haloTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x2 = c.getContext('2d');
    const r = x2.createRadialGradient(64, 64, 10, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,246,205,0.95)'); r.addColorStop(0.3, 'rgba(255,240,190,0.55)'); r.addColorStop(0.62, 'rgba(255,240,200,0.18)'); r.addColorStop(1, 'rgba(255,240,200,0)');
    x2.fillStyle = r; x2.fillRect(0, 0, 128, 128);
    haloTex = new T.CanvasTexture(c);
    haloTex.userData.shared = true;
  }
  const halo = new T.Sprite(new T.SpriteMaterial({ map: haloTex, color: hcol, transparent: true, depthWrite: false, fog: false }));
  halo.scale.setScalar(haloSize);
  const toy = natPart('prop_scene_sun', 'skin', { tint: col, unlit: true, outline: 0.09 });
  // the Blender sun: a puffy disc with a happy face and a ring of soft rays that turns very slowly
  const rays = natPart('prop_scene_sun', 'rays', { tint: col, unlit: true, outline: 0.08 });
  const spin = new T.Group();
  spin.add(rays);
  rays.onBeforeRender = () => { spin.rotation.z = performance.now() * 0.00006; };
  const body = new T.Group();
  body.add(spin, toy, natPart('prop_scene_sun', 'face', { unlit: true, outline: 0 }));
  body.scale.setScalar(size * 0.86);
  halo.position.z = -1.2; // behind the disc, so the additive glow never washes over its ink line
  g.add(halo, body);
  g.position.set(x, y, z);
  g.userData.sun = halo;
  return g;
}

// A big, friendly full moon with a sleepy smile.
export function makeMoon(x, y, z, s = 1) {
  const g = new T.Group();
  const toy = natPart('prop_scene_moon', 'skin', { unlit: true, outline: 0.09 });
  const glows = [glow(0xbfd0ff, 16, 0.55), glow(0xfff2c0, 8, 0.5)];
  for (const gl of glows) gl.position.z = -1.2; // behind the disc, so they never wash over its ink line
  g.add(...glows, toy, natPart('prop_scene_moon', 'face', { unlit: true, outline: 0 }));
  g.position.set(x, y, z);
  g.scale.setScalar(s);
  g.userData.moon = true;
  return g;
}

export function makeCloud(x, y, z, s = 1, col = 0xffffff) {
  const c = new T.Group();
  const pm = natPart('prop_scene_cloud', ['skin', 'b', 'c'][natPick(3, x, y)], { tint: col, outline: 0.032, sky: true });
  c.add(pm);
  // Same place in the picture, but far behind the sun (z -44), so a drifting cloud never covers its smiling face.
  const far = z < -30 ? -51 : -49 + (z + 24) * 0.12, k = (16 - far) / (16 - z);
  c.position.set(x * k, 3.6 + (y - 3.6) * k, far);
  c.scale.setScalar(s * k);
  c.userData.cloud = true;
  c.userData.k = k;
  return c;
}

// Round tree. opts.snow puts white caps on the leaves; opts.apples hangs red apples.
export function makeTree(s = 1, leaf = C.leaf, { snow = false, apples = 0 } = {}) {
  const t = new T.Group();
  const crown = natPart('prop_scene_tree', 'leaves', { tint: leaf, outline: 0.035 });
  t.add(natPart('prop_scene_tree', 'skin'), crown, blobShadow(1.2));
  if (snow) t.add(natPart('prop_scene_tree', 'snow', { outline: 0.025 }));
  if (apples) t.add(natPart('prop_scene_tree', 'apples', { outline: 0.02 }));
  t.scale.setScalar(s);
  t.userData.top = crown;
  return t;
}

// Stacked-cone pine, optionally with snow on every tier.
export function makePine(s = 1, snow = false) {
  const t = new T.Group();
  const body = natPart('prop_scene_pine', 'skin', { outline: 0.032 });
  t.add(body, blobShadow(1));
  if (snow) t.add(natPart('prop_scene_pine', 'snow', { outline: 0.022 }));
  t.scale.setScalar(s);
  t.userData.top = body; // isTree() (lessons' calm backdrops) recognises it
  return t;
}

const FLOWER_KINDS = [['skin', 'daisy_p'], ['tulip', 'tulip_p'], ['prim', 'prim_p']];
let flowerN = 0;
export function makeFlower(col) {
  const f = new T.Group();
  const [sl, pl] = FLOWER_KINDS[flowerN++ % 3];
  const petals = natPart('prop_scene_flower', pl, { tint: col, outline: 0.012 });
  f.add(natPart('prop_scene_flower', sl, { outline: 0.01 }), petals);
  f.userData.flower = true;
  f.userData.ph = Math.random() * 6;
  return f;
}

// ---------- seasonal props ----------
export function makePumpkin(s = 1, col = 0xff8a1f) {
  const g = new T.Group();
  const body = natPart('prop_scene_pumpkin', 'body', { tint: col, outline: 0.025 });
  const k = new T.Group();
  k.add(body, natPart('prop_scene_pumpkin', 'skin', { outline: 0.014 }));
  k.scale.set(0.88, 1, 0.88); k.position.y = -0.03;
  g.add(k, blobShadow(0.5));
  g.scale.setScalar(s);
  return g;
}

export function makeSnowman(s = 1) {
  const g = new T.Group();
  const snow = natPart('prop_scene_snowman', 'skin', { outline: 0.03 });
  snow.position.y -= 0.05; // the bottom snowball is pressed into the ground, not balanced on a point
  const bits = natPart('prop_scene_snowman', 'bits', { outline: 0.02 }); bits.position.y -= 0.05;
  g.add(snow, bits, blobShadow(0.9));
  g.scale.setScalar(s);
  return g;
}

// A post with a glowing paper lantern hanging from it.
export function makeLanternPost(col = 0xffb04a, glowAmt = 0.6, h = 2.4) {
  const post = scProp('prop_lanternpost', { arm: { ink: 0.016 } }, { ink: 0.02 });
  const g = new T.Group();
  post.scale.y = h / 2.4;
  const lan = makeLantern(col, glowAmt); lan.position.set(0.48, h - 0.73, 0);
  g.add(post, lan, blobShadow(0.3));
  g.userData.lantern = lan;
  return g;
}
// A ribbed paper lantern drawn unlit (it glows), dark caps and a tassel; centre at the origin, loop top at y 0.49.
export function makeLantern(col = 0xffb04a, glowAmt = 0.6) {
  const body = scMesh('prop_lantern', 'prop_lantern', { tint: col, glow: true, ink: 0.02 });
  const g = new T.Group();
  g.add(body, scMesh('prop_lantern', 'caps', { ink: 0.014 }));
  if (glowAmt > 0) { const gl = glow(col, 1.8, glowAmt); g.add(gl); g.userData.glow = gl; }
  return g;
}

// Stones, crossed logs and two unlit flame layers that flicker out of step (userData.anim).
export function makeBonfire() {
  const g = scProp('prop_bonfire', { logs: {} }, { ink: 0.024 });
  const flames = ['flame', 'flame2'].map((name) => {
    const piv = new T.Group(); piv.position.y = 0.2;
    const f = scMesh('prop_bonfire', name, { glow: true, ink: 0.012 }); f.position.y -= 0.2;
    piv.add(f); g.add(piv);
    return piv;
  });
  const gl = glow(0xff9a40, 4.5, 0.75); gl.position.y = 0.8;
  g.add(gl, blobShadow(0.9));
  g.userData.anim = (dt, t) => {
    flames.forEach((f, i) => {
      const k = 1 + Math.sin(t * (9 + i * 4) + i) * 0.1 + Math.sin(t * 23 + i * 2) * 0.05;
      f.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k));
      f.rotation.y = Math.sin(t * 3 + i * 2) * 0.25;
      f.rotation.z = Math.sin(t * 5.3 + i) * 0.05;
    });
    gl.material.opacity = 0.65 + Math.sin(t * 7) * 0.08 + Math.sin(t * 17) * 0.05;
  };
  return g;
}

// A glowing scalloped bell with a happy face and wavy tentacles (rim at y 0; tentacles hang to y -0.72).
export function makeJellyfish(col = 0xff9ad8) {
  const bell = scMesh('prop_jellyfish', 'prop_jellyfish', { tint: col, glow: true, ink: 0.02 });
  const g = new T.Group();
  const light = new T.Color(col).lerp(new T.Color(0xffffff), 0.35).getHex();
  g.add(bell, scMesh('prop_jellyfish', 'face', { glow: true, ink: 0 }), scMesh('prop_jellyfish', 'tentacles', { tint: light, glow: true, ink: 0.014 }));
  g.add(glow(col, 2.6, 0.55));
  return g;
}

// Hull (bow +x), white gunwale, wooden deck and mast, mainsail and jib; each colour is a tinted layer.
export function makeSailboat(sail = 0xffffff, sail2 = 0xff8fb0, hull = 0xd94f3d) {
  const g = scProp('prop_sailboat', { prop_sailboat: { tint: hull }, trim: {}, sail: { tint: sail }, sail2: { tint: sail2 } }, { ink: 0.024 });
  return g;
}

// The sculpted Peekaboo-pots scarecrow (prop_scarecrow, with a code face that looks around), at scenery size.
export function makeScarecrow() {
  const m = propModel('prop_scarecrow');
  const g = new T.Group();
  m.scale.setScalar(0.85);
  g.add(m, blobShadow(0.7));
  return g;
}

// A pastel rainbow arc far behind the scene.
export function makeRainbow(r = 22) {
  const g = new T.Group();
  const arch = natPart('prop_scene_rainbow', 'skin', { unlit: true, outline: 0.11 / r });
  arch.scale.setScalar(r + 0.48); // the model's outer edge sits where the old outer band's edge was
  arch.position.y = -0.01 * r;
  g.add(arch);
  return g;
}

// ---------- animated weather (one draw call each) ----------
// Things that fall and drift: leaves, snowflakes, rain. Respawn at the top when they reach the ground.
function addFalling(g, { n, geom, mat, colors = null, x = [-16, 16], y = [0, 10], z = [-14, 4], fall = 1, sway = 0.5, spin = 1, size = [1, 1], tilt = null }) {
  const im = new T.InstancedMesh(geom, mat, n);
  const st = [];
  for (let i = 0; i < n; i++) {
    st.push({ x: rr(...x), y: rr(...y), z: rr(...z), ph: rnd() * 6.3, sp: fall * rr(0.7, 1.3), s: rr(...size), rx: rnd() * 6, ry: rnd() * 6 });
    if (colors) im.setColorAt(i, new T.Color(colors[i % colors.length]));
  }
  im.frustumCulled = false;
  const update = (dt, t) => {
    for (let i = 0; i < n; i++) {
      const p = st[i];
      p.y -= p.sp * dt;
      if (p.y < y[0]) { p.y = y[1]; p.x = rr(...x); p.z = rr(...z); }
      const sw = Math.sin(t * 1.3 + p.ph) * sway;
      if (tilt) _e.set(tilt[0], 0, tilt[1]);
      else _e.set(p.rx + t * spin * 0.7, p.ry + t * spin, Math.sin(t * 2 + p.ph) * 0.8);
      _q.setFromEuler(_e);
      _m.compose(_v.set(p.x + sw, p.y, p.z + sw * 0.3), _q, _s.setScalar(p.s));
      im.setMatrixAt(i, _m);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  update(0, 0);
  g.add(im);
  g.userData.anim.push(update);
  return im;
}
function leafGeom() { const gg = new T.SphereGeometry(0.16, 6, 4); gg.scale(1, 0.18, 0.6); return gg; }
const LEAF_COLS = [0xe8944a, 0xcf6144, 0xefbd58, 0xd57f42];
function addFallingLeaves(g, n = 45) {
  addFalling(g, { n, geom: leafGeom(), mat: toonUnique(0xffffff, { side: T.DoubleSide }), colors: LEAF_COLS, y: [0.05, 9], z: [-14, 2], fall: 0.9, sway: 0.8, spin: 1.6, size: [0.9, 1.4] });
}
// Static fallen leaves on the ground: one instanced draw call.
function addFallenLeaves(g, n = 50, area = 17) {
  const im = new T.InstancedMesh(leafGeom(), toonUnique(0xffffff), n);
  for (let i = 0; i < n; i++) {
    let x = rr(-area, area); const z = rr(-12, 6);
    if (z > -5 && Math.abs(x) < 7.5) x = Math.sign(x) * rr(7.5, area); // never where she plays
    _e.set(0, rnd() * 6, 0); _q.setFromEuler(_e);
    _m.compose(_v.set(x, 0.03 + i * 0.0002, z), _q, _s.setScalar(rr(1, 1.6)));
    im.setMatrixAt(i, _m); im.setColorAt(i, new T.Color(LEAF_COLS[i % LEAF_COLS.length]));
  }
  g.add(im);
}
function addSnowfall(g, n = 140) {
  addFalling(g, { n, geom: new T.SphereGeometry(0.07, 6, 4), mat: glowMat(0xffffff), y: [0, 11], z: [-16, 5], x: [-18, 18], fall: 0.8, sway: 0.5, spin: 0, size: [0.7, 1.5] });
}
function addRain(g, n = 150) {
  addFalling(g, { n, geom: new T.CylinderGeometry(0.018, 0.018, 0.55, 4), mat: glowMat(0xeaf4ff, { transparent: true, opacity: 0.55, depthWrite: false }), y: [0, 12], z: [-16, 5], x: [-18, 18], fall: 11, sway: 0, size: [0.8, 1.3], tilt: [0, 0.18] });
}
// Twinkling stars: three Points groups that pulse out of step.
export function addStars(g, n = 90, { x = 75, y = [9, 42], z = [-62, -50] } = {}) {
  const groups = [];
  g.userData.anim ||= [];
  for (let k = 0; k < 3; k++) {
    const pos = [];
    for (let i = 0; i < n / 3; i++) pos.push(rr(-x, x), rr(y[0], y[1]), rr(z[0], z[1]));
    const geom = new T.BufferGeometry(); geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    const p = new T.Points(geom, new T.PointsMaterial({ map: starTex(), size: 3.2 + k * 0.8, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
    p.frustumCulled = false;
    g.add(p); groups.push(p);
  }
  g.userData.anim.push((dt, t) => groups.forEach((p, k) => { p.material.opacity = 0.55 + 0.45 * Math.sin(t * (1.6 + k * 0.5) + k * 2.1); }));
}
// Fireflies: soft glowing dots that wander, all in one Points object.
function addFireflies(g, n = 26, col = 0xfff27a, area = { x: 15, y: [0.6, 3.6], z: [-11, -3] }) {
  const base = [], pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) base.push([rr(-area.x, area.x), rr(...area.y), rr(...area.z), rnd() * 6.3, rr(0.3, 0.7)]);
  const geom = new T.BufferGeometry(); geom.setAttribute('position', new T.BufferAttribute(pos, 3));
  const p = new T.Points(geom, new T.PointsMaterial({ map: glowTex(), color: col, size: 0.75, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
  p.frustumCulled = false;
  g.add(p);
  const upd = (dt, t) => {
    base.forEach(([x, y, z, ph, sp], i) => { pos[i * 3] = x + Math.sin(t * sp + ph) * 1.2; pos[i * 3 + 1] = y + Math.sin(t * sp * 1.7 + ph * 2) * 0.4; pos[i * 3 + 2] = z + Math.cos(t * sp * 0.8 + ph) * 0.8; });
    geom.attributes.position.needsUpdate = true;
    p.material.opacity = 0.75 + Math.sin(t * 3) * 0.2;
  };
  upd(0, 0);
  g.userData.anim.push(upd);
}
function bob(g, obj, amp = 0.15, sp = 1.2, rock = 0.05) {
  const y0 = obj.position.y, ph = rnd() * 6;
  g.userData.anim.push((dt, t) => { obj.position.y = y0 + Math.sin(t * sp + ph) * amp; obj.rotation.z = Math.sin(t * sp * 0.8 + ph) * rock; });
}
function place(g, obj, x, y, z, ry = 0) { obj.position.set(x, y, z); obj.rotation.y = ry; g.add(obj); return obj; }

export function driftClouds(meadow, dt) {
  for (const c of meadow.userData.clouds || []) {
    const k = c.userData.k || 1;
    c.position.x += dt * 0.25 * k;
    if (c.position.x > 26 * k) c.position.x = -26 * k;
  }
}

// Ringed trunk leaning to +x, coconuts, and fronds tinted leafCol on their own pivot at the crown (userData.top),
// so the beach can flutter them; animateScenery sways the whole palm by userData.ph.
export function makePalm(s = 1, ph = 0, leafCol = 0x3fbf5a) {
  const p = scProp('prop_palm', { nuts: {} }, { ink: 0.025 });
  const top = new T.Group(); top.position.set(1.07, 4.44, 0);
  const fr = scMesh('prop_palm', 'fronds', { tint: leafCol, ink: 0.024 }); fr.position.sub(top.position);
  top.add(fr);
  p.add(top, blobShadow(1.1));
  p.scale.setScalar(s);
  p.userData.ph = ph; p.userData.top = top;
  return p;
}


// A puffy starfish of radius r standing in the XY plane facing +z (lay it flat with rotation.x = -PI / 2).
export function makeStarfish(col = 0xff8a5c, r = 0.35) {
  const ink = +(0.013 / r).toFixed(3);
  const m = scProp('prop_starfish', { prop_starfish: { tint: col }, dots: { ink: ink * 0.6 } }, { ink });
  m.scale.setScalar(r);
  const g = new T.Group();
  g.add(m);
  return g;
}

// ---------- Blender-built buildings, beach, farm and room props (tools/blender/creatures/prop_*.py) ----------
// Each layer of a model is one static Mesh sharing the loaded geometry (no skeleton, no per-frame cost); pieces that
// repeat a lot (fence, wheat, shells) are one InstancedMesh per layer. These hard-surface models keep crisp flat faces
// with split normals, so their ink is pushed along merged smooth normals (attribute inkN) and never cracks at edges.
const _scParts = new Map();
function scInkNormals(g) {
  if (g.attributes.inkN) return;
  const p = g.attributes.position, nr = g.attributes.normal, n = p.count, out = new Float32Array(n * 3), at = new Map();
  for (let i = 0; i < n; i++) {
    const k = Math.round(p.getX(i) * 2e3) + ',' + Math.round(p.getY(i) * 2e3) + ',' + Math.round(p.getZ(i) * 2e3);
    let a = at.get(k);
    if (!a) at.set(k, (a = [0, 0, 0, []]));
    a[0] += nr.getX(i); a[1] += nr.getY(i); a[2] += nr.getZ(i); a[3].push(i);
  }
  for (const a of at.values()) { const l = Math.hypot(a[0], a[1], a[2]) || 1; for (const i of a[3]) out.set([a[0] / l, a[1] / l, a[2] / l], i * 3); }
  g.setAttribute('inkN', new T.BufferAttribute(out, 3));
}
function scPart(kind, layer) {
  const from = modelOf(kind), key = from + '/' + layer;
  if (!_scParts.has(key)) {
    const gp = hasCreature(from) ? garmentProp(from, layer) : null;
    const m = gp && gp.children[0].children.find((o) => o.isMesh && !o.userData.outline);
    if (m) scInkNormals(m.geometry);
    _scParts.set(key, m ? { geometry: m.geometry, matrix: m.matrix.clone() } : null);
  }
  return _scParts.get(key);
}
const scMat = (tint, glowing, opacity) => (glowing ? basic(tint, { vertexColors: true, fog: false, ...(opacity < 1 ? { transparent: true, opacity, depthWrite: false } : {}) }) : farToon(tint));
// One layer (default: the model's skin) as a static mesh with ink. tint multiplies the vertex paint; glow = unlit.
export function scMesh(kind, layer = kind, { tint = 0xffffff, ink = 0.025, glow = false, opacity = 1 } = {}) {
  const pt = scPart(kind, layer);
  if (!pt) return null;
  const m = new T.Mesh(pt.geometry, scMat(tint, glow, opacity));
  m.applyMatrix4(pt.matrix);
  if (ink) { const o = new T.Mesh(pt.geometry, farInk(ink, glow ? 0xffffff : tint, true)); o.userData.outline = true; m.add(o); }
  return m;
}
// A whole model: layers = { layerName: opts | false } (missing layers are skipped). The skin is the model's own name.
export function scProp(kind, layers = {}, base = {}) {
  if (!scPart(kind, kind)) return null;
  const g = new T.Group();
  g.userData.parts = {};
  for (const [name, o] of Object.entries({ [kind]: {}, ...layers })) {
    if (o === false) continue;
    const m = scMesh(kind, name, { ...base, ...o });
    if (m) { g.add(m); g.userData.parts[name === kind ? 'skin' : name] = m; }
  }
  return g;
}
// Many copies of one layer in one draw call (+ one for the ink). items: [{ x, y, z, ry, rx, rz, s (number | [x, y, z]),
// col }]. userData.place(i, item) re-poses one copy (for swaying wheat); call userData.commit() after.
const _sm = new T.Matrix4(), _sq = new T.Quaternion(), _se = new T.Euler(), _sv = new T.Vector3(), _ss = new T.Vector3();
export function scInstances(kind, layer, items, { tint = 0xffffff, ink = 0.025 } = {}) {
  const pt = scPart(kind, layer);
  if (!pt || !items.length) return null;
  const im = new T.InstancedMesh(pt.geometry, scMat(tint, false, 1), items.length);
  const place = (i, it) => {
    _se.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ'); _sq.setFromEuler(_se);
    const s = it.s ?? 1;
    if (Array.isArray(s)) _ss.set(s[0], s[1], s[2]); else _ss.setScalar(s);
    _sm.compose(_sv.set(it.x || 0, it.y || 0, it.z || 0), _sq, _ss).multiply(pt.matrix);
    im.setMatrixAt(i, _sm);
  };
  const cols = items.some((q) => q.col !== undefined);
  items.forEach((it, i) => { place(i, it); if (cols) im.setColorAt(i, new T.Color(it.col ?? 0xffffff)); });
  const g = new T.Group();
  g.add(im);
  if (ink) {
    const ol = new T.InstancedMesh(pt.geometry, farInk(ink, tint, true), items.length);
    ol.instanceMatrix = im.instanceMatrix; ol.userData.outline = true;
    g.add(ol);
    g.userData.ink = ol;
  }
  g.userData.mesh = im;
  g.userData.place = place;
  g.userData.commit = () => { im.instanceMatrix.needsUpdate = true; };
  return g;
}

// ---------- World 3: the farm ----------

export function makeBarn() {
  const g = scProp('prop_barn', { trim: {}, roof: {}, hay: {} }, { ink: 0.03 });
  g.add(blobShadow(3.4));
  return g;
}

export function makeSilo() {
  const g = scProp('prop_silo', { metal: {} }, { ink: 0.028 });
  g.add(blobShadow(1.4));
  return g;
}

// The sails are their own layer, built around the hub (0, 6.1, 0.7): they turn on userData.blades (animateScenery).
export function makeWindmill() {
  const g = scProp('prop_windmill', { trim: {}, cap: {} }, { ink: 0.028 });
  const hub = new T.Group();
  hub.position.set(0, 6.1, 0.7);
  const sails = scMesh('prop_windmill', 'blades', { ink: 0.025 });
  sails.position.sub(hub.position);
  hub.add(sails);
  g.add(hub, blobShadow(1.3));
  g.userData.blades = hub;
  return g;
}

// Picket sections (1.7 long) and posts, each one instanced draw for the whole fence. Tinted by col.
export function makeFence(len = 20, col = 0xfff6e6) {
  const n = Math.max(1, Math.round(len / 1.7)), step = len / n;
  const secs = [], posts = [];
  for (let i = 0; i < n; i++) secs.push({ x: -len / 2 + i * step, s: [step / 1.7, 1, 1] });
  for (let i = 0; i <= n; i++) posts.push({ x: -len / 2 + i * step });
  const a = scInstances('prop_fence', 'prop_fence', secs, { tint: col, ink: 0.022 });
  const b = scInstances('prop_fence', 'post', posts, { tint: col, ink: 0.022 });
  const g = new T.Group();
  g.add(a, b);
  return g;
}

// A round hay bale lying on its side (radius 0.7, 1.1 long), scaled by s.
export function makeHay(s = 1) {
  const g = scProp('prop_hayroll', { spiral: { ink: 0.02 }, twine: { ink: 0.018 } }, { ink: 0.025 });
  g.add(blobShadow(0.9));
  g.scale.setScalar(s);
  return g;
}

// Head (seed disc + petals, facing +z) at height h on a stem with two leaves (no stem when h is tiny: a lone head).
export function makeSunflower(h = 2.2) {
  const head = scProp('prop_sunflower', { petals: { ink: 0.018 } }, { ink: 0.02 });
  const f = new T.Group();
  head.position.set(0, h, 0.05);
  f.add(head);
  if (h > 0.3) { const st = scMesh('prop_sunflower', 'stem', { ink: 0.02 }); st.scale.y *= h / 2.2; f.add(st); }
  f.userData.flower = true; f.userData.ph = Math.random() * 6;
  f.userData.head = head;
  return f;
}

function makeButterfly(col, cx, cy, cz) {
  const b = new T.Group();
  const wl = new T.Group(), wr = new T.Group();
  const toy = natPart('prop_scene_butterfly', 'skin', { outline: 0.012 });
  // one modelled (right) wing, mirrored for the left; the game flaps them about the body axis
  for (const [w, s] of [[wl, -1], [wr, 1]]) {
    for (const [layer, o] of [['wing', { tint: col, outline: 0.012 }], ['dots', { outline: 0 }]]) {
      const m = natPart('prop_scene_butterfly', layer, o);
      m.position.x *= s; m.scale.x *= s;
      w.add(m);
    }
    b.add(w);
  }
  b.add(toy);
  b.scale.setScalar(1.15);
  b.userData = { wl, wr, cx, cy, cz, rx: 3 + Math.random() * 2, rz: 1.5, sp: 0.35 + Math.random() * 0.2, ph: Math.random() * 6 };
  return b;
}


// ---------- shared by the outdoor worlds ----------
// Three ridges, one behind the other, each paler than the last. c: { near, mid, far } → [base, light, shade], haze.
function addHills(g, c, { near = [[-20, 13, 2.6], [15, 12, 2.9]], mid = [[-4, 17, 3.4], [30, 14, 3.0], [-38, 12, 2.6]], far = [[-24, 15, 3.6], [12, 19, 4.2], [46, 14, 3.4]], rows = [0, 0], detail } = {}) {
  const [n, m, f] = [c.near, c.mid, c.far].map(([base, light, shade]) => ({ base, light, shade, haze: c.haze }));
  const ridge = { near: paintHills({ z: -17.5, depth: 8, hills: near, ...n, detail, fade: 0.06, rows: rows[0], low: 0.6 }),
    mid: paintHills({ z: -26, depth: 9, hills: mid, ...m, detail, fade: 0.24, rows: rows[1], low: 1.4 }),
    far: paintHills({ z: -36, depth: 7, hills: far, ...f, detail, fade: 0.5, low: 1.9 }) };
  g.add(ridge.far, ridge.mid, ridge.near);
  return ridge;
}
// Little round copses far up on a ridge: spots = [[x, s, size]...] (one instanced draw per layer).
function addCopse(g, ridge, spots, col, col2 = col, kind = 'prop_scene_tree') {
  const items = spots.map(([x, s, k], i) => { const [px, py, pz] = ridge.userData.at(x, s); return { x: px, y: py - 0.12, z: pz, s: k, ry: i * 1.9, col: i % 2 ? col2 : col }; });
  const pine = kind === 'prop_scene_pine';
  const c = new T.Group();
  c.add(scInstances(kind, kind, pine ? items.map(({ col: _, ...q }) => q) : items.map((q) => ({ ...q, col: 0xffffff })), { ink: 0 }));
  if (pine) c.add(scInstances(kind, 'snow', items.map((q) => ({ ...q, col: 0xffffff })), { ink: 0 }));
  else c.add(scInstances(kind, 'leaves', items, { ink: 0 }));
  c.userData.noPoke = true;
  c.userData.top = c; // counts as trees: games that ask for "no trees behind" hide it too
  g.add(c);
  return c;
}
// A loose drift of flowers: cols in one family, thinning toward its edge.
function addFlowers(g, x, z, n, cols, r = 1.5) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + x, d = r * Math.sqrt(i / n);
    const f = makeFlower(cols[i % cols.length]);
    f.position.set(x + Math.cos(a) * d * 1.5, 0, z + Math.sin(a) * d * 0.7);
    f.scale.setScalar(0.85 + ((i * 7) % 5) * 0.08);
    g.add(f);
  }
}
function finishWorld(g) {
  g.userData.clouds = g.children.filter((c) => c.userData.cloud);
  g.userData.sway = g.children.filter((c) => c.userData.flower);
  g.userData.flies = g.children.filter((c) => c.userData.wl);
  return g;
}
function addClouds(g, list, col) { for (const [x, y, z, s] of list) g.add(makeCloud(x, y, z, s, col)); }
function world() { const g = new T.Group(); g.userData.anim = []; return g; }

// ---------- World 2: the beach ----------
// Sand, a breathing shoreline, one tiny palm island far out. light: the sun or moon whose path glitters on the water.
function makeBeach({ sand, sea, palmLeaf = 0x46b56a, clouds, cloud = 0xffffff, light, islandX = 13, shells = [0xf7bfcf, 0xfff6ea, 0xf6cfa0] }) {
  const g = world();
  g.add(paintGround('sand', { ...sand, wet: true }));
  const seaM = paintSea(sea);
  g.add(seaM, light);
  g.userData.anim.push((dt, t) => seaM.userData.tick(t, light));
  // the island (games may slide it along the horizon, so it is one group)
  const isl = new T.Group(); isl.position.set(islandX, 0, -30);
  const mound = new T.Mesh(geo.sphere(1, 28, 14), toon(sand.light)); mound.scale.set(3.6, 0.62, 1.6);
  const bush = new T.Mesh(geo.sphere(1, 20, 12), toon(palmLeaf)); bush.scale.set(1.5, 0.55, 0.8); bush.position.set(-0.7, 0.5, 0.1);
  const ip1 = makePalm(0.72, 2, palmLeaf); ip1.position.set(0.3, 0.45, 0);
  const ip2 = makePalm(0.52, 4, palmLeaf); ip2.position.set(-0.5, 0.45, -0.2); ip2.rotation.y = Math.PI * 0.9;
  isl.add(mound, bush, ip1, ip2);
  g.add(isl);
  const palms = [];
  for (const [x, z, s, ph] of [[-9.5, -3, 1.3, 0], [10, -2.5, 1.15, 1.5], [-12, -5, 1, 3]]) {
    const p = makePalm(s, ph, palmLeaf); p.position.set(x, 0, z);
    g.add(p); palms.push(p);
  }
  addClouds(g, clouds, cloud);
  // a few shells and a starfish washed up at the sides, never in the middle where she plays
  const fans = [[-7.9, -3.9, 0.5, 1.1, 0], [-10.6, -0.6, 2.1, 1, 2], [8.3, -4.2, 1.2, 1.05, 1], [12.2, 0.4, 2.8, 1, 0]].map(([x, z, ry, s, c]) => ({ x, z, ry, s, col: shells[c] }));
  const stars = [[11.4, -0.9, 0.4, 0xf4936b], [-8.7, -4.5, 1.7, 0xf6b562]].map(([x, z, ry, col]) => ({ x, y: 0.04, z, rx: -Math.PI / 2, ry, s: 0.32, col }));
  g.add(scInstances('prop_shell', 'prop_shell', fans, { ink: 0.016 }), scInstances('prop_starfish', 'prop_starfish', stars, { ink: 0.045 }),
    scInstances('prop_starfish', 'dots', stars.map((q) => ({ ...q, col: 0xfff4e0 })), { ink: 0.03 }));
  g.userData.palms = palms;
  // fronds flutter in the sea breeze
  const tops = [...palms, ip1, ip2].map((q) => q.userData.top);
  g.userData.anim.push((dt, t) => tops.forEach((u, i) => { u.rotation.x = Math.sin(t * 1.7 + i * 1.9) * 0.035; u.rotation.z = Math.sin(t * 1.25 + i * 2.6) * 0.045; }));
  return finishWorld(g);
}
function beachNoon() {
  return makeBeach({ sand: { base: 0xf1d9a8, light: 0xfae8c1, shade: 0xe3c48f, far: 0xcdab7a },
    sea: { shallow: 0x9be3da, mid: 0x52c2d6, deep: 0x2f97c8, horizon: 0xc4e9ee, glint: 0xf2ffff },
    clouds: [[-17, 10.5, -26, 0.9], [-3, 11.5, -26, 1.1], [13, 10.2, -26, 0.8]], light: makeSun(21, 10.4, -45) });
}

function beachSunset() {
  // a big low sun sitting on the sea, with a glittering path of light
  const g = makeBeach({ sand: { base: 0xedc4a2, light: 0xf8d8b6, shade: 0xd9a68f, far: 0xb98288, shadow: 0xb59ac0 },
    sea: { shallow: 0xf0bfc8, mid: 0xb39ad6, deep: 0x7f80c8, horizon: 0xf7c0b6, foam: 0xfff0ea, glint: 0xffe2a4 },
    palmLeaf: 0x4a9d72, islandX: -14, cloud: 0xffd2d2, clouds: [[-19, 10.5, -26, 0.9], [3, 12, -26, 1.1], [17, 10.4, -26, 0.8]],
    light: makeSun(-4, 3.6, -48, 0xffbd6b, { halo: 0xffa585, haloSize: 24, size: 1.4 }) });
  const boat = place(g, makeSailboat(0xfff8ee, 0xf490a8, 0xc9604f), 8.5, 0, -24, -0.2); boat.scale.setScalar(1.2);
  bob(g, boat, 0.12, 1.1, 0.06);
  // paper lanterns on posts, and a string of lanterns between the two left palms
  for (const [x, z, col] of [[-7.8, -4.8, 0xff8fb0], [8.4, -4.6, 0xffb04a]]) place(g, makeLanternPost(col, 0.45), x, 0, z, x < 0 ? 0 : Math.PI);
  const cols = [0xf58aa0, 0xffbd62, 0xffe08a, 0xffbd62, 0xf58aa0];
  // the string is tied to the two trunks at y 4.2 (under the fronds) and sags; the lanterns hang from it
  const A = new T.Vector3(-8.79, 4.2, -3), B = new T.Vector3(-11.01, 4.2, -5);
  const at = (k) => A.clone().lerp(B, k).setY(4.2 - Math.sin(k * Math.PI) * 0.7);
  g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => at(i / 8))), 24, 0.018, 4), basic(0x6a4a6a)));
  for (let i = 0; i < 5; i++) {
    const l = makeLantern(cols[i], 0.35); l.scale.setScalar(0.7);
    l.position.copy(at((i + 1) / 6)).y -= 0.34;
    g.add(l); bob(g, l, 0.03, 2, 0.06);
  }
  return g;
}

function beachNight() {
  const g = makeBeach({ sand: { base: 0x9a9bcb, light: 0xb1b1db, shade: 0x8082b8, far: 0x6468a8, shadow: 0x8f90c4 },
    sea: { shallow: 0x6f9ade, mid: 0x4470bf, deep: 0x2d4a98, horizon: 0x5468b8, foam: 0xd3e0ff, glint: 0xfff0c4 },
    palmLeaf: 0x3f8f7c, cloud: 0x8490d4, clouds: [[-15, 11, -26, 0.9], [2, 12.4, -26, 0.9]], shells: [0xd8b8dc, 0xe4e2f6, 0xd9c8dc],
    light: makeMoon(23, 10, -44, 1.2) });
  addStars(g, 72);
  addFireflies(g, 14, 0xfff27a);
  // glowing jellyfish bobbing out in the sea
  [[-3, -11, 0xff9ad8], [4.5, -13, 0x7fe8ff], [-11, -14, 0xb9a0ff]].forEach(([x, z, c]) => {
    const j = place(g, makeJellyfish(c), x, 0.35, z); bob(g, j, 0.18, 1.4, 0.1);
  });
  // a fire with a log to sit on
  const fire = place(g, makeBonfire(), 8.6, 0, -5.2);
  g.userData.anim.push(fire.userData.anim);
  place(g, scMesh('prop_bonfire', 'seat', { ink: 0.024 }), 10.2, 0, -4.5, 0.4);
  const lp = place(g, makeLanternPost(0xffd27a, 0.85), -7.8, 0, -4.8);
  bob(g, lp.userData.lantern, 0.03, 1.8, 0.1);
  return g;
}

// ---------- World 3: the farm ----------
function makeFarm({ grass, hills, copse, path, wheat, tuft, pond, cloud = 0xffffff, clouds, fence = 0xfaf0dc, bales = true, mid }) {
  const g = world();
  g.add(paintGround('grass', grass));
  const ridge = addHills(g, hills, { near: [[-24, 12, 2.4], [24, 11, 2.7]], mid: [[2, 19, 3.2], [38, 12, 2.6], [-36, 12, 2.6]], rows: mid });
  if (copse) addCopse(g, ridge.near, [[-27, 0.7, 0.55], [-25.6, 0.8, 0.45], [25, 0.75, 0.6], [26.8, 0.68, 0.45]], ...copse);
  // dirt track across the front
  const track = paintPatch('path', 78, 2.5, path); track.position.set(0, 0.01, 4.4); g.add(track);
  place(g, makeBarn(), -9.5, 0, -9, 0.3);
  place(g, makeSilo(), -5.6, 0, -11);
  const mill = place(g, makeWindmill(), 11, 0, -12, -0.3);
  place(g, makeFence(34, fence), 0, 0, -4.2);
  // two round bales side by side (axes along z, clear of the fence at z -4.2) and a smaller one resting on top
  if (bales) for (const [x, y, z, s] of [[8.9, 0, -3.4, 1], [10.35, 0, -3.4, 1], [9.63, 1.178, -3.35, 0.85]]) {
    const h = place(g, makeHay(s), x, y, z, Math.PI / 2);
    if (y) h.children.filter((c) => c.geometry === BLOB).forEach((c) => (c.visible = false));
  }
  // wheat on the far field, left of the pond and beyond it (clumps of three ears, one instanced draw, swaying)
  const wheatAt = [];
  for (let i = 0; i < 18; i++) {
    const row = Math.floor(i / 6), k = i % 6;
    const x = i < 12 ? -4.2 + k * 1.0 + row * 0.5 : 9.6 + k * 0.9 + (k % 2) * 0.2, z = i < 12 ? -6.6 - row * 1.1 : -6.4 - (k % 3) * 0.9;
    wheatAt.push({ x, z, ry: i * 2.1, s: 0.95 + ((i * 7) % 4) * 0.08, ph: i * 0.7 });
  }
  const wf = scInstances('prop_wheat', 'prop_wheat', wheatAt, { tint: wheat, ink: 0.018 });
  g.add(wf);
  g.userData.anim.push((dt, t) => { wheatAt.forEach((w, i) => { w.rz = Math.sin(t * 1.1 + w.ph) * 0.07; wf.userData.place(i, w); }); wf.userData.commit(); });
  // the pond, with reeds and lily pads
  const water = paintPool(7.8, 4.3, pond); water.position.set(5.5, 0.02, -7); g.add(water);
  g.userData.anim.push((dt, t) => water.userData.tick(t));
  place(g, scProp('prop_pond', { reeds: {}, lily: {} }, { ink: 0.022 }), 5.5, 0, -7);
  addGrass(g, tuft, [[-12, -5.6, 1.6, 9], [12.4, -5.4, 1.6, 8], [2.2, -5.4, 1, 5], [-13.4, -1.6, 1.3, 6], [13.6, -0.6, 1.2, 6], [-1.5, -11, 2.4, 7], [16, -9, 2, 6]]);
  addClouds(g, clouds, cloud);
  g.userData.blades = mill.userData.blades;
  return g;
}

function farmSpring() {
  const g = makeFarm({ grass: { base: 0xa6cf74, light: 0xc2de8d, shade: 0x8aba64, far: 0x9ccb79 },
    hills: { near: [0x92c56c, 0xb4da88, 0x74ab5e], mid: [0xe3cb7c, 0xf1e0a2, 0xc9ad62], far: [0x9ccab0, 0xb7dcc4, 0x86b8a4], haze: 0xe6f1dc },
    copse: [0x6fae62, 0x84bd6a], path: { base: 0xdcb88c, light: 0xeacba4, shade: 0xc29a70, edge: 0xa9b26c }, wheat: 0xe8cb72, tuft: 0x7fb35c, mid: [0, 0.3],
    pond: { shallow: 0x9fdde6, deep: 0x58b4d8, bank: 0xb7cf8b },
    clouds: [[-17, 10, -24, 1], [-1, 11.2, -26, 1.3], [14, 9.8, -24, 0.9], [23, 11, -28, 1]] });
  for (const [x, z, h] of [[-12.5, -2.5, 2.1], [-11.4, -3.1, 1.8], [12.9, -2.2, 2.0]]) place(g, makeSunflower(h), x, 0, z);
  g.add(makeSun(-19, 12.5, -44)); // up between the barn and the silo, clear of the turning windmill sails
  g.add(makeButterfly(0xf5a3c4, -9.5, 3.4, -5));
  return finishWorld(g);
}

function farmHarvest() {
  const g = makeFarm({ grass: { base: 0xd4c878, light: 0xe5da96, shade: 0xbcb062, far: 0xd8bf78 },
    hills: { near: [0xd9ac58, 0xebc97c, 0xb98a48], mid: [0xe0aa6c, 0xefc48c, 0xc68e58], far: [0xe2c1a0, 0xf0d6b8, 0xcfa98c], haze: 0xfbe8c8 },
    copse: [0xcf7148, 0xe0a24e], path: { base: 0xcd9f72, light: 0xdfb78c, shade: 0xb0825a, edge: 0xb39a58 }, wheat: 0xdcaa52, tuft: 0xaba04c, mid: [0.3, 0.25],
    pond: { shallow: 0xa6d6da, deep: 0x6aaec8, bank: 0xc6b571 }, cloud: 0xfff0dc,
    clouds: [[-17, 10, -24, 1], [-1, 11.2, -26, 1.3], [14, 9.8, -24, 0.9]] });
  // pumpkins ripening behind the fence and a little heap at the left
  [[-2.4, -5.6, 0.9], [-0.6, -5.4, 1.1], [1.4, -5.7, 0.85], [-12.6, -1.6, 1.1], [-11.4, -2.4, 0.8]].forEach(([x, z, s], i) => place(g, makePumpkin(s, i % 3 === 2 ? 0xf4a84a : 0xf08a38), x, 0, z, i));
  place(g, makeScarecrow(), 13, 0, -2.6, -0.3);
  place(g, makeTree(1.1, 0x86a856, { apples: 7 }), 15.5, 0, -7);
  // autumn trees behind the barn
  [[-17, -13, 0xe59a4c, 1.2], [-1.6, -15.4, 0xcf6a4c, 0.95], [2.2, -16, 0xeabb5c, 0.75], [19, -14.5, 0xe59a4c, 1.1]].forEach(([x, z, c, s]) => place(g, makeTree(s, c), x, 0, z, x));
  addFallenLeaves(g, 26, 16);
  addFallingLeaves(g, 16);
  g.add(makeSun(-19, 12.5, -44, 0xffe2a0));
  g.userData.bladeSpeed = 0.9;
  return finishWorld(g);
}

function farmRain() {
  const g = makeFarm({ grass: { base: 0x9acb7e, light: 0xb2da96, shade: 0x80b56e, far: 0x97c68c },
    hills: { near: [0x7db56a, 0x9ccb84, 0x649c60], mid: [0x8cb992, 0xa8cfaa, 0x76a588], far: [0xa5bfce, 0xbdd2dc, 0x92aec2], haze: 0xdde7ee },
    copse: [0x5f9f64, 0x76b072], path: { base: 0xb98f6e, light: 0xcba685, shade: 0x9a7459, edge: 0x86965f }, wheat: 0xb3cf78, tuft: 0x6ba456, mid: [0, 0.18],
    pond: { shallow: 0x9ccfe2, deep: 0x5f9fcb, bank: 0x9dbd86 }, cloud: 0xe9eef5,
    clouds: [[-17, 10, -24, 1], [-1, 11.2, -26, 1.2], [14, 9.8, -24, 0.9], [-9, 12, -33, 1.7]] });
  const rb = makeRainbow(24); rb.position.set(-2, -3, -52); g.add(rb);
  // far-off light, not a painted board: see-through and without an ink line
  const arch = rb.children[0]; arch.children[0].visible = false;
  arch.material = basic(0xffffff, { vertexColors: true, fog: false, transparent: true, opacity: 0.62, depthWrite: false });
  for (const [x, z, s] of [[-12, -0.8, 1], [12.4, 0.4, 0.9], [-9.6, 4.5, 1.1]]) {
    const p = paintPool(3 * s, 1.5 * s, { shallow: 0xa9d2e4, deep: 0x7fb4d6, bank: z > 3 ? 0x9a7459 : 0x72a864 }); p.position.set(x, 0.025, z); g.add(p);
    g.userData.anim.push((dt, t) => p.userData.tick(t * 2.4 + x));
  }
  // yellow rain boots and a red umbrella by the fence
  place(g, scProp('prop_wellies', { prop_wellies: { tint: 0xffd23f }, trim: { ink: 0.018 } }, { ink: 0.02 }), -10.3, 0, -2.6, 0.3).add(blobShadow(0.45));
  const umb = scProp('prop_umbrella', { prop_umbrella: { tint: 0xf26d62 }, stick: { ink: 0.018 } }, { ink: 0.024 });
  umb.add(blobShadow(0.8)); umb.rotation.z = -0.2; place(g, umb, 15.6, 0, -3.0, 0.4);
  // ducks enjoying the pond
  for (const [dx, ph] of [[-1, 0], [1, 2.5]]) {
    const d = makeDuck(0.45); g.add(d);
    g.userData.anim.push((dt, t) => { const k = t * 0.35 + ph; d.position.set(5.5 + Math.cos(k) * 1.9 * dx, 0.05 + Math.sin(t * 3 + ph) * 0.03, -7 + Math.sin(k) * 0.9); d.rotation.y = Math.atan2(-Math.sin(k) * dx, Math.cos(k) * 0.5); });
  }
  addRain(g, 110);
  return finishWorld(g);
}

// ---------- World 4: Home (id 'dressup') ----------
// L1 the sunny front garden of a cosy house · L2 a child's bedroom · L3 the cosy room on a rainy evening.
// Home games stand at x -6..6, z -2..4 (three of them across, or Dress Monkey's own room over the top), so the
// house, fences, beds and shelves keep to the back (z < -4) and the far sides (|x| > 7).
function propHat(kind, col, s = 1) {
  const trim = { top: 'topband', party: 'partypom', sun: 'sunflower' }[kind];
  const g = new T.Group();
  for (const m of [scMesh('prop_hatstand', kind, { tint: col, ink: 0.018 }), scMesh('prop_hatstand', trim, { ink: 0.014 })]) { m.position.y -= 1.02; g.add(m); }
  g.scale.setScalar(s);
  return g;
}
const curtainProp = (col, tie = 0xffc93a) => scProp('prop_curtain', { prop_curtain: { tint: col }, tie: { tint: tie, ink: 0.016 } }, { ink: 0.022 });



// A woven rug: rings of braid with a stitched edge (colours from the outside in), w x d, a finger thick.
function addRug(g, w, d, z, cols) {
  const tex = roomTex('rug' + cols.join(), 1024, 1024, (x, n) => {
    const c = n / 2;
    x.fillStyle = cols[0]; x.fillRect(0, 0, n, n);
    const bands = [[1, 0], [0.955, 2], [0.93, 0], [0.87, 2], [0.84, 1], [0.58, 2], [0.55, 3], [0.44, 2], [0.41, 1], [0.14, 3]];
    for (const [r, k] of bands) { x.fillStyle = cols[k]; x.beginPath(); x.arc(c, c, c * r, 0, 7); x.fill(); }
    // the braid: short slanted stitches along every ring
    x.lineCap = 'round';
    for (let r = 0.05, i = 0; r < 0.98; r += 0.034, i++) {
      const m = Math.max(8, Math.round(r * 150));
      for (let k = 0; k < m; k++) {
        const a = ((k + (i % 2) * 0.5) / m) * Math.PI * 2, b = a + 2.1 / m;
        x.strokeStyle = k % 2 ? 'rgba(255,255,255,0.16)' : 'rgba(90,50,60,0.10)'; x.lineWidth = n * 0.006;
        x.beginPath(); x.moveTo(c + Math.cos(a) * c * (r + 0.011), c + Math.sin(a) * c * (r + 0.011)); x.lineTo(c + Math.cos(b) * c * (r - 0.011), c + Math.sin(b) * c * (r - 0.011)); x.stroke();
      }
    }
  });
  const side = toon(new T.Color(cols[0]).multiplyScalar(0.7).getHex()), top = paintedCloth(tex);
  const rug = new T.Mesh(new T.CylinderGeometry(1, 1.005, 0.035, 72), [side, top, side]);
  rug.scale.set(w / 2, 1, d / 2); rug.position.set(0, 0.0175, z); rug.receiveShadow = true;
  rug.userData.flat = true;
  g.add(rug);
}

// L1: the front garden. The house (prop_house) at the back with a stone path to its door, a white picket fence with a
// gap for the path, flower beds, an apple tree, a washing line with little clothes on hangers, the cat on the lawn.
function homeGarden() {
  const g = world();
  g.add(paintGround('grass', { base: 0xa9d27a, light: 0xc5e192, shade: 0x8dbe69, far: 0x9fcd7f }));
  const ridge = addHills(g, { near: [0x94c872, 0xb6dc8e, 0x78b064], mid: [0x8cc292, 0xa9d6ac, 0x74ae86], far: [0xa3cdca, 0xbddfd8, 0x8cbcc0], haze: 0xe4f1e2 },
    { near: [[-26, 13, 2.8], [22, 12, 3.0]], mid: [[-6, 18, 3.2], [34, 13, 3.0]] });
  addCopse(g, ridge.near, [[-24, 0.75, 0.6], [-22.4, 0.68, 0.45], [24, 0.8, 0.5], [30, 0.7, 0.6]], 0x74b266, 0x8ac070);
  const house = scProp('prop_house', { trim: {}, glass: { ink: 0.012 }, roof: {}, flowers: { ink: 0.016 } }, { ink: 0.026 });
  house.scale.setScalar(2.0); place(g, house, 0, 0, -11.2);
  // stepping stones from the doorstep down the lawn
  for (let i = 0; i < 6; i++) {
    const st = mesh(geo.cyl(0.55, 0.6, 0.08, 18), i % 3 ? 0xd9cdb8 : 0xcdbfa8, { outline: 0.012 }); st.scale.set(1 - (i % 2) * 0.12, 1, 0.7 + (i % 3) * 0.06);
    place(g, st, i % 2 ? 0.35 : -0.35, 0.03, -7.4 + i * 1.05, i * 1.3);
  }
  // the picket fence along the front of the garden, open where the path goes through, with a flower bed along it
  for (const sx of [-1, 1]) place(g, makeFence(12.6, 0xfdf5e4), sx * 8.6, 0, -5.8);
  const cols = [0xf58fb4, 0xfff6e8, 0xf7cf62];
  for (const sx of [-1, 1]) for (let i = 0; i < 7; i++) {
    const fl = makeFlower(cols[(i + (sx > 0 ? 1 : 0)) % 3]);
    fl.scale.setScalar(0.9 + ((i * 5) % 4) * 0.09);
    place(g, fl, sx * (7.4 + i * 0.95 + (i % 3) * 0.2), 0, -5.05 + (i % 2) * 0.4, i);
  }
  addGrass(g, 0x7fb760, [[-9.5, -5.3, 2.2, 10], [10, -5.3, 2.2, 10], [-14, -8, 1.8, 7], [13, -8, 1.8, 7]]);
  place(g, makeTree(1.0, 0x63b45c, { apples: 5 }), 12.6, 0, -9.0);
  place(g, makeTree(0.75, 0x7bbf66), -14.5, 0, -9.5, 1);
  // washing line on the left: two posts, a sagging line, clothes on wooden hangers swaying a little
  const L0 = -11.2, L1 = -6.6, LY = 3.8, LZ = -4.6;
  for (const x of [L0, L1]) {
    place(g, mesh(geo.cyl(0.08, 0.1, LY + 0.1, 10), 0xb98353, { outline: 0.014 }), x, (LY + 0.1) / 2, LZ);
    place(g, mesh(geo.sphere(0.13, 12, 8), 0xb98353, { outline: 0.012 }), x, LY + 0.12, LZ);
  }
  const line = [];
  for (let i = 0; i <= 12; i++) { const k = i / 12; line.push(new T.Vector3(L0 + (L1 - L0) * k, LY - Math.sin(k * Math.PI) * 0.25, LZ)); }
  g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(line), 24, 0.025, 4), basic(0x6a5a7a)));
  const clothes = [['top', 0x8cc4ea], ['dress', 0xf7cf62], ['top', 0xf5a3c0]].map(([k, c], i) => {
    const x = L0 + 1.1 + i * 1.2, k2 = (x - L0) / (L1 - L0);
    const h = new T.Group();
    h.add(scMesh('prop_clothesrail', 'hanger', { ink: 0.014 }), scMesh('prop_clothesrail', k, { tint: c, ink: 0.02 }));
    h.scale.setScalar(0.62);
    return place(g, h, x, LY - Math.sin(k2 * Math.PI) * 0.25, LZ);
  });
  g.userData.anim.push((dt, t) => clothes.forEach((h, i) => { h.rotation.z = Math.sin(t * 1.3 + i * 1.7) * 0.06; }));
  // the cat, snoozing in the sun beside the path
  const cat = makeCreature('cat'); cat.scale.setScalar(0.55); place(g, cat, -2.9, 0, -4.9, 0.4);
  const ball = makeBeachBall(0.42); ball.position.set(9.6, 0.42, 1.8); ball.rotation.set(0.3, 0.8, 0.2); g.add(ball);
  g.add(makeSun(-23, 10.5, -44));
  addClouds(g, [[-17, 10.4, -24, 0.9], [-6, 11.4, -28, 1.1], [14, 10.6, -24, 1.1], [24, 11.4, -28, 0.9]]);
  g.add(makeButterfly(0xf5a3c4, -9, 3.6, -5));
  return finishWorld(g);
}

// L2: the bedroom. A sky-blue striped wall with a window (sunny sky, curtains), a garland of glowing star lights,
// the bed against the wall on the right (a teddy on the duvet, a picture above), a shelf of toys and a toy box on the
// left, a woven rug in the middle where the games stand.
function homeBedroom() {
  const g = new T.Group();
  makeRoomShell(g, { wall: 0xc3dbf2, stripe: 0xd3e6f6, floor: 0xecc294 });
  addRug(g, 14.5, 7.2, 0.4, ['#f0b9c6', '#fbe3a6', '#fffaf0', '#f2a3b8']);
  // the window: a painted sunny view (sky, a hill, a tree), the white frame, curtains on a rail
  const WX = 0, WY = 5.0, WW = 3.0, WH = 2.1;
  const view = roomTex('bedroomview', 512, 360, (x, w, h) => {
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#7cc3ee'); gr.addColorStop(1, '#e2f4f4'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    const ell = (cx, cy, rx, ry, c) => { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.fill(); };
    ell(120, 84, 60, 60, 'rgba(255,246,205,0.5)'); ell(120, 84, 42, 42, '#fff1b4');
    ell(330, 100, 56, 22, '#ffffff'); ell(368, 86, 38, 24, '#ffffff'); ell(300, 94, 30, 18, '#ffffff');
    ell(400, h - 10, 330, 130, '#b3d6bd'); ell(90, h + 50, 330, 150, '#a4d183'); ell(440, h + 70, 300, 150, '#8dc26f');
    x.fillStyle = '#8f6444'; x.fillRect(396, h - 104, 14, 50); ell(403, h - 140, 48, 46, '#6db061'); ell(390, h - 152, 26, 22, '#86c474');
  });
  const sky = new T.Mesh(new T.PlaneGeometry(WW, WH), new T.MeshBasicMaterial({ map: view, fog: false }));
  sky.position.set(WX, WY, -6.76); g.add(sky);
  place(g, scMesh('prop_window', 'prop_window', { ink: 0.022 }), WX, WY, -6.75);
  for (const sx of [-1, 1]) { const c = curtainProp(0xf7b3c4, 0xfff6ec); c.scale.set(-sx * 1.25, 3.1, 1); place(g, c, WX + sx * (WW / 2 + 0.75), 3.35, -6.3); }
  const crail = mesh(geo.cyl(0.06, 0.06, WW + 3.4, 8), 0xfff6ec, { outline: 0.01 }); crail.rotation.z = Math.PI / 2; crail.position.set(WX, 6.5, -6.15); g.add(crail);
  // a garland of lights on a cord either side of the window, twinkling
  const bulbs = [];
  for (const sx of [-1, 1]) {
    const at = (k) => new T.Vector3(sx * (3.2 + k * 5.6), 7.6 - Math.sin(k * Math.PI) * 0.5, -6.85);
    g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => at(i / 8))), 24, 0.02, 4), basic(0x8a96b8)));
    for (let i = 0; i < 6; i++) {
      const p = at(i / 5), col = [0xffe08a, 0xf9b3d2][i % 2];
      const b = new T.Mesh(geo.sphere(0.13, 12, 8), glowMat(col)); b.position.set(p.x, p.y - 0.12, -6.8); g.add(b);
      const gl = glow(col, 0.9, 0.5); gl.position.copy(b.position); g.add(gl); bulbs.push(gl);
    }
  }
  g.userData.anim.push((dt, t) => bulbs.forEach((gl, i) => { gl.material.opacity = 0.35 + 0.3 * Math.sin(t * 2.2 + i * 1.3); }));
  // right: the bed along the wall, a teddy by the pillow, a picture above
  const bx = 9.3, bz = -5.75;
  const bed = scProp('prop_bed', { mattress: {}, duvet: { tint: 0x9cc4f0 }, pillow: {} }, { ink: 0.024 });
  bed.scale.setScalar(1.15); place(g, bed, bx, 0, bz);
  const ted = makeCreature('bear'); ted.scale.setScalar(0.42); place(g, ted, bx - 1.15, 1.18, bz + 0.2, 0.35);
  const pic = scProp('prop_frame', { canvas: { tint: 0xffe6a8, ink: 0 }, art: { ink: 0.012 } }, { ink: 0.02 }); pic.scale.setScalar(1.2); place(g, pic, bx + 0.4, 4.4, -7.0);
  // left: a shelf of toys on the wall, a toy box with a ball on top, a plant
  const shelf = scProp('prop_shelf', { toys: { ink: 0.016 } }, { ink: 0.022 }); shelf.scale.setScalar(1.25); place(g, shelf, -9.4, 4.6, -6.7);
  const box = scProp('prop_box', { deco: {} }, { ink: 0.022 }); box.scale.setScalar(0.72); place(g, box, -9.6, 0, -5.4, 0.12);
  place(g, makeBeachBall(0.42), -9.4, 0.98 + 0.42, -5.3);
  place(g, scProp('prop_plant', { leaves: { ink: 0.016 } }, { ink: 0.02 }), -13.4, 0, -5.2);
  return g;
}

function dressRainy() {
  const g = new T.Group();
  makeRoomShell(g, { wall: 0xf7d9b4, stripe: null, floor: 0xdda878 }); // lamp-warm evening walls
  // wood panelling on the lower wall
  const pan = mesh(geo.box(80, 2.6, 0.2), 0x9fcbe6, { hull: 0, outline: 0 }); pan.position.set(0, 1.3, -6.95); g.add(pan);
  const railW = mesh(geo.box(80, 0.18, 0.35), 0xffffff, { hull: 0, outline: 0 }); railW.position.set(0, 2.65, -6.85); g.add(railW);
  const lines = new T.InstancedMesh(geo.box(0.06, 2.3, 0.02), toon(0x8ab9d8), 40);
  for (let i = 0; i < 40; i++) { _m.makeTranslation(-39 + i * 2, 1.3, -6.84); lines.setMatrixAt(i, _m); }
  g.add(lines);
  addRug(g, 13.5, 7, 0, ['#6fb2e2', '#a6d6f0', '#fffaf0', '#f8d677']);
  // the big window: an evening sky, dark hills, the neighbours' lit windows, drifting clouds and rain outside
  const WX = 0, WY = 5.3, WW = 7.0, WH = 3.6, WZ = -6.95;
  // the view outside is painted into the sky texture, so hills and houses never spill past the window frame
  const view = roomTex('rainyevening', 512, 264, (x, w, h) => {
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3e4a80'); gr.addColorStop(0.7, '#8a86b4'); gr.addColorStop(1, '#d8b0a8'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    const ell = (cx, cy, rx, ry, c) => { x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.fill(); };
    for (const [hx, c] of [[110, '#ff8a8a'], [440, '#ffd27a']]) {
      x.fillStyle = c; x.fillRect(hx - 26, h - 120, 52, 40);
      x.fillStyle = '#8a5a5a'; x.beginPath(); x.moveTo(hx - 34, h - 118); x.lineTo(hx, h - 148); x.lineTo(hx + 34, h - 118); x.fill();
      x.fillStyle = '#ffd86a'; x.fillRect(hx - 8, h - 108, 14, 14);
    }
    ell(140, h + 20, 230, 95, '#4f7a5a');
    ell(390, h + 30, 260, 100, '#5f8a62');
  }, 1, 1);
  const sky = new T.Mesh(new T.PlaneGeometry(WW, WH), new T.MeshBasicMaterial({ map: view, fog: false }));
  sky.position.set(WX, WY, WZ + 0.2); g.add(sky);
  const outClouds = [];
  for (const [cx, cy, s] of [[-2.2, 1.25, 0.55], [1.2, 1.15, 0.7], [2.8, 0.75, 0.45]]) {
    const c = new T.Group();
    for (const [dx, dy, r] of [[0, 0, 0.6], [0.6, -0.1, 0.45], [-0.6, -0.12, 0.42]]) { const q = new T.Mesh(geo.circle(r, 16), glowMat(0xa8acd0)); q.position.set(dx, dy, 0); c.add(q); }
    c.scale.setScalar(s); c.position.set(WX + cx, WY + cy, WZ + 0.25); g.add(c); outClouds.push(c);
  }
  const drops = new T.InstancedMesh(new T.PlaneGeometry(0.035, 0.32), glowMat(0x4a7ab8, { transparent: true, opacity: 0.7, side: T.DoubleSide }), 46);
  const ds = [];
  for (let i = 0; i < 46; i++) ds.push({ x: rr(-WW / 2 + 0.2, WW / 2 - 0.2), y: rr(-WH / 2, WH / 2), sp: rr(3, 4.5) });
  drops.frustumCulled = false; g.add(drops);
  g.userData.anim.push((dt, t) => {
    ds.forEach((d, i) => {
      d.y -= d.sp * dt; if (d.y < -WH / 2 + 0.15) { d.y = WH / 2 - 0.2; d.x = rr(-WW / 2 + 0.2, WW / 2 - 0.2); }
      _q.setFromEuler(_e.set(0, 0, 0.15)); _m.compose(_v.set(WX + d.x, WY + d.y, WZ + 0.27), _q, _s.setScalar(1)); drops.setMatrixAt(i, _m);
    });
    drops.instanceMatrix.needsUpdate = true;
    outClouds.forEach((c, i) => { c.position.x = WX + [-2.2, 1.2, 2.8][i] + Math.sin(t * 0.25 + i * 2) * 0.12; });
  });
  const win = scMesh('prop_window', 'big', { ink: 0.024 }); win.position.set(WX, WY, -6.75); g.add(win);
  const glassDrops = [];
  for (let i = 0; i < 6; i++) { const d = new T.Mesh(geo.sphere(0.07, 8, 6), glowMat(0xffffff, { transparent: true, opacity: 0.8 })); d.scale.y = 1.4; d.userData = { x: rr(-3.2, 3.2), ph: rnd() }; g.add(d); glassDrops.push(d); }
  g.userData.anim.push((dt, t) => glassDrops.forEach((d) => { const k = (t * 0.12 + d.userData.ph) % 1; d.position.set(WX + d.userData.x, WY + WH / 2 - 0.3 - k * (WH - 0.6), WZ + 0.45); }));
  // sill-length curtains on a wooden rail, and a little plant on the sill (sill top y 3.19)
  for (const sx of [-1, 1]) { const c = curtainProp(0xffb6c9, 0xffffff); c.scale.set(-sx * 1.9, 4.4, 1); c.position.set(WX + sx * (WW / 2 + 0.9), 3.25, -6.3); g.add(c); }
  const crail = mesh(geo.cyl(0.06, 0.06, WW + 3.6, 8), 0x9a7a5a, { outline: 0.01 }); crail.rotation.z = Math.PI / 2; crail.position.set(WX, WY + WH / 2 + 0.55, WZ + 0.6); g.add(crail);
  const sp = scProp('prop_plant', { leaves: { ink: 0.016 } }, { ink: 0.02 }); sp.scale.setScalar(0.55); sp.position.set(WX + 2.4, 3.19, -6.2); g.add(sp);
  // left: coat pegs with a yellow raincoat, a stripy scarf and a sun hat; an umbrella stand; wellies on a mat
  const px = -9.2;
  const pegs = scProp('prop_coatpegs', { coat: {}, scarf: { ink: 0.016 } }, { ink: 0.022 }); pegs.position.set(px, 5.4, -7.0); g.add(pegs);
  const hat = propHat('sun', 0x74c0fc); hat.rotation.x = 1.3; hat.position.set(px + 1.3, 5.05, -6.45); g.add(hat);
  const stand = scProp('prop_umbrellastand', { brollies: { ink: 0.018 } }, { ink: 0.022 }); stand.position.set(px + 2.2, 0, -5.8); g.add(stand);
  const mat = mesh(geo.box(3.0, 0.06, 1.4), 0x8a6a4a, { hull: 1.02 }); mat.position.set(px - 0.6, 0.03, -4.4); g.add(mat);
  for (const [dx, c, ry] of [[-1.2, 0xff4b4b, 0.15], [0.3, 0x3fae4a, -0.2]]) {
    const b = scProp('prop_wellies', { prop_wellies: { tint: c }, trim: { ink: 0.016 } }, { ink: 0.02 }); b.position.set(px + dx, 0.06, -4.45); b.rotation.y = ry; g.add(b);
  }
  // right: a cosy armchair with a cushion and a blanket, a glowing floor lamp, a picture of a sunny day
  const ax = 9.4, az = -4.6;
  const chair = scProp('prop_armchair', { prop_armchair: { tint: 0x9a6ae0 }, feet: { ink: 0.016 }, cushion: {}, blanket: { ink: 0.018 } }, { ink: 0.024 });
  chair.position.set(ax, 0, az); g.add(chair);
  const lx = ax + 2.4;
  const lamp = scProp('prop_floorlamp', { shade: { glow: true, ink: 0.018 }, cord: { ink: 0.01 } }, { ink: 0.02 }); lamp.position.set(lx, 0, az - 0.6); g.add(lamp);
  const lg = glow(0xffe0a0, 3.2, 0.55); lg.position.set(lx, 4.25, az - 0.6); g.add(lg);
  const pic = scProp('prop_frame', { canvas: { tint: 0x9fd8ff, ink: 0 }, art: { ink: 0.012 } }, { ink: 0.02 }); pic.scale.setScalar(1.4); pic.position.set(ax, 5.6, -7.0); g.add(pic);
  return g;
}

// Indoor rooms: a boarded floor and a papered back wall that fills the whole view (wall front at z -7.0, skirting
// front at -6.775). Boards and stripes are canvas textures: a couple of draws instead of fifty.
const _roomTex = new Map();
function roomTex(key, w, h, draw) {
  if (!_roomTex.has(key)) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 8; t.userData.shared = true;
    _roomTex.set(key, t);
  }
  return _roomTex.get(key);
}
const css = (hex, k = 0) => { const c = new T.Color(hex); if (k) c.offsetHSL(0, 0, k); return '#' + c.getHexString(); };
function makeRoomShell(g, { wall, stripe, floor, skirting = 0xfff8ee }) {
  g.userData.anim = [];
  // 8 boards per tile, each its own tone, with grain, a lit front edge, a dark seam, staggered ends and pegs
  const ft = roomTex('boards' + floor, 1024, 1024, (x, n) => {
    let sd = 11; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const H = n / 8;
    for (let i = 0; i < 8; i++) {
      const cut = Math.floor(r() * n), y = i * H;
      for (const [x0, x1] of [[cut - n, cut - n / 2], [cut - n / 2, cut], [cut, cut + n / 2], [cut + n / 2, cut + n]]) {
        const half = Math.abs(Math.round((x0 - cut) / (n / 2))) % 2;
        x.save(); x.beginPath(); x.rect(x0, y, x1 - x0, H); x.clip();
        x.fillStyle = css(floor, [0.012, -0.022, 0.0, 0.026, -0.012][(i * 2 + half * 3) % 5]); x.fillRect(x0, y, x1 - x0, H);
        x.strokeStyle = css(floor, -0.055); x.globalAlpha = 0.4;
        for (let k = 0; k < 4; k++) {
          const yy = y + H * (0.18 + k * 0.21) + half * 6; x.lineWidth = 1.5 + (k % 2);
          x.beginPath(); x.moveTo(x0 + 24 + k * 34, yy); x.bezierCurveTo(x0 + 150, yy - 10, x0 + 290, yy + 12, x1 - 40 - k * 30, yy); x.stroke();
        }
        x.globalAlpha = 1; x.fillStyle = css(floor, 0.045); x.fillRect(x0, y + 5, x1 - x0, 5);
        x.fillStyle = css(floor, -0.13); x.fillRect(x0, y, 5, H);
        for (const px of [x0 + 26, x1 - 22]) for (const py of [0.28, 0.72]) { x.beginPath(); x.arc(px, y + H * py, 5, 0, 7); x.fill(); }
        x.restore();
      }
      x.fillStyle = css(floor, -0.13); x.fillRect(0, y, n, 5);
    }
  });
  const fl = new T.Mesh(new T.CylinderGeometry(40, 40, 1, 48), paintedCloth(ft, { scale: 1 / 13 })); fl.position.y = -0.5; fl.receiveShadow = true; g.add(fl);
  let mat = toon(wall);
  if (stripe) {
    const wt = roomTex('paper' + wall + stripe, 128, 128, (x, w, h) => {
      x.fillStyle = css(wall); x.fillRect(0, 0, w, h); x.fillStyle = css(stripe); x.fillRect(0, 0, 58, h);
      x.fillStyle = 'rgba(255,255,255,0.55)'; x.fillRect(58, 0, 3, h); x.fillRect(125, 0, 3, h);
      // a tiny sprig on the wide stripe
      for (const [cx, cy] of [[93, 34], [93, 98]]) for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(cx + Math.cos(i * 1.57) * 5, cy + Math.sin(i * 1.57) * 5, 4, 0, 7); x.fill(); }
    });
    wt.repeat.set(40, 15);
    mat = toonUnique(0xffffff, { map: wt });
  }
  const w = new T.Mesh(geo.box(80, 30, 0.4), mat); w.position.set(0, 15, -7.2); w.userData.flat = true; g.add(w);
  const sk = mesh(geo.box(80, 0.45, 0.25), skirting, { hull: 0, outline: 0 }); sk.position.set(0, 0.22, -6.9); g.add(sk);
}

// ---------- World 1: the meadow ----------
// A clearing: three rolling ridges, a broken tree line at their foot (low in the middle, taller at the sides, so heads
// have calm hills behind them), flowers and grass in drifts at the edges.
function makeMeadow({ ground = 'grass', grass, hills, copse, trees, treeKind = null, flowers, tuft, sun = 0xfff1a0, cloud = 0xffffff }) {
  const g = world();
  g.add(paintGround(ground, grass));
  const ridge = addHills(g, hills);
  addCopse(g, ridge.near, [[-19.5, 0.8, 0.5], [-18, 0.72, 0.38], [15, 0.82, 0.5], [16.6, 0.74, 0.4], [20, 0.86, 0.45]], ...copse);
  addCopse(g, ridge.mid, [[-3, 0.86, 0.5], [-1.4, 0.8, 0.42], [28, 0.84, 0.5]], ...copse);
  [[-25, -14, 1.25], [-19.6, -14.6, 1.35], [-14.6, -13.4, 1.05], [-9.2, -15.8, 0.7], [13.4, -15.6, 0.8], [16.6, -13.6, 1.3], [21.4, -14.6, 1.1], [26, -14, 1.3]].forEach(([x, z, s], i) => {
    const t = treeKind && i % 2 ? makePine(s * 1.05, true) : makeTree(s, trees[i % trees.length], { snow: !!treeKind });
    place(g, t, x, 0, z, x * 0.7);
  });
  if (flowers) {
    addFlowers(g, -10.4, -4.6, 6, flowers[0]); addFlowers(g, 10.8, -5, 6, flowers[1]);
    addFlowers(g, -5.5, -11, 4, flowers[1], 1.2); addFlowers(g, 6.8, -11.4, 4, flowers[0], 1.2);
  }
  if (tuft) addGrass(g, tuft, [[-10.4, -4.8, 2, 11], [10.8, -5.2, 2, 11], [-5.5, -11.2, 1.7, 7], [6.8, -11.6, 1.7, 7], [-14, -9, 2.2, 8], [14.4, -9.6, 2.2, 8], [-13, 0.6, 1.2, 5], [13, 0.4, 1.2, 5]]);
  addClouds(g, [[-16, 9.6, -20, 1], [-6, 10.8, -24, 1.35], [10, 9.8, -20, 0.9], [18, 11, -24, 1.2]], cloud);
  g.add(makeSun(-23, 10.5, -44, sun));
  return finishWorld(g);
}
function meadowSpring() {
  return makeMeadow({ grass: { base: 0xa3cf77, light: 0xc0df90, shade: 0x86ba66, far: 0x97c97c },
    hills: { near: [0x8dc470, 0xaed98c, 0x6fac62], mid: [0x8bc398, 0xa8d7b0, 0x72ad8a], far: [0xa2cccf, 0xbcdfdc, 0x8bbac4], haze: 0xe2f0e4 },
    copse: [0x6cad64, 0x82bc6e], trees: [0x5fae62, 0x78bb62], flowers: [[0xf58fb4, 0xfff6e8], [0xf7cf62, 0xfff6e8]], tuft: 0x7cb560 });
}
function meadowAutumn() {
  const g = makeMeadow({ grass: { base: 0xdec981, light: 0xeddca0, shade: 0xcab46a, far: 0xe0c07e },
    hills: { near: [0xd8a860, 0xe9c484, 0xb98a50], mid: [0xe2ae78, 0xf0c998, 0xca9266], far: [0xe3c3a6, 0xf0d9c0, 0xd0ac96], haze: 0xfbead0 },
    copse: [0xcf7450, 0xe2ab5a], trees: [0xe69a4e, 0xcf6a4e, 0xecbf62], flowers: [[0xe8944a, 0xf3cf7a], [0xcf6a4e, 0xf3cf7a]], tuft: 0xc0ab5e, sun: 0xffe6a6, cloud: 0xfff4e4 });
  // a heap of pumpkins and a leaf pile each side
  [[-11.6, -2.4, 1.15], [-10.5, -1.7, 0.75], [11.4, -2.6, 1.0]].forEach(([x, z, s], i) => place(g, makePumpkin(s, 0xf08a38), x, 0, z, i));
  for (const [x, z, s] of [[-13.6, -4, 1], [13.6, -1.4, 0.95]]) {
    const heap = natPart('prop_scene_leafpile', 'skin', { outline: 0.022 });
    heap.scale.setScalar(s); place(g, heap, x, 0, z, x * 0.7);
  }
  // a big toadstool with a little one beside it (apart, so the caps never touch)
  for (const [x, z, k] of [[9.2, -6.6, 1.15], [9.85, -6.25, 0.7]]) {
    const t = new T.Group(); t.add(natPart('prop_scene_mushroom', 'skin', { outline: 0.016 }), natPart('prop_scene_mushroom', 'cap', { outline: 0.018 }));
    t.scale.setScalar(k); place(g, t, x, 0, z, x);
  }
  addFallenLeaves(g);
  addFallingLeaves(g, 24);
  return g;
}
function meadowWinter() {
  const g = makeMeadow({ ground: 'snow', grass: { base: 0xe6eef8, light: 0xf8fbff, shade: 0xcbdaee, far: 0xd6e3f3, shadow: 0xa9bbdf },
    hills: { near: [0xdbe7f5, 0xf6faff, 0xb6cbe8], mid: [0xcfdff1, 0xe9f2fc, 0xaec5e4], far: [0xbfd3ea, 0xd6e5f5, 0xa6c0e0], haze: 0xe8f1fb },
    copse: [0xffffff, 0xffffff, 'prop_scene_pine'], trees: [0x5d9f7a, 0x6fae84], treeKind: 'snowy' });
  place(g, makeSnowman(1.15), -10.6, 0, -5.4, 0.35);
  for (const [x, z, s] of [[-14, -3.4, 1.0], [13.4, -3.4, 1.0], [11.4, -6.4, 0.7]]) place(g, makePine(s, true), x, 0, z);
  // a frozen pond
  const ice = paintPool(6.6, 3.2, { shallow: 0xd3ebf8, deep: 0xa9d3ee, bank: 0xf6faff, ice: true }); ice.position.set(5.6, 0.02, -8.4); g.add(ice);
  addSnowfall(g, 90);
  return g;
}

// ---------- world themes ----------
// level: 0/1/2 (store.level()). Each world gets a different season or time of day per level.
// Things near the play throw a real shadow, so their old painted blob shrinks to a soft contact patch.
function settle(g) {
  g.updateMatrixWorld(true);
  const v = new T.Vector3();
  g.traverse((o) => {
    if (!o.isMesh || o.userData.outline) return;
    v.setFromMatrixPosition(o.matrixWorld);
    if (v.z < -11 || Math.abs(v.x) > 15) return;
    if (o.geometry === BLOB) o.scale.multiplyScalar(0.72);
    else if (o.material.isMeshToonMaterial && !o.material.transparent && !o.userData.noPoke && !o.userData.flat) o.castShadow = true;
  });
}
const BLOB = blobShadow(1).geometry;

export function makeScenery(theme = 'meadow', level = 0) {
  seed = 7 + level * 101 + (theme === 'beach' ? 13 : theme === 'farm' ? 29 : theme === 'dressup' ? 41 : theme === 'build' ? 53 : theme === 'dino' ? 67 : theme === 'snow' ? 79 : 0);
  let g;
  if (theme === 'build') g = buildSite(level);
  else if (theme === 'dino') g = lite(() => dinoLook(level));
  else if (theme === 'snow') g = lite(() => snowLook(level));
  else g = (WORLD[theme] || WORLD.meadow)[level]();
  settle(g);
  g.userData.theme = theme; g.userData.level = level;
  return g;
}
export function animateScenery(g, dt, t) {
  driftClouds(g, dt);
  for (const f of g.userData.sway || []) f.rotation.z = Math.sin(t * 1.1 + f.userData.ph) * 0.07;
  if (g.userData.blades) g.userData.blades.rotation.z += dt * (g.userData.bladeSpeed || 0.6);
  for (const b of g.userData.flies || []) {
    const u = b.userData, k = t * u.sp + u.ph;
    b.position.set(u.cx + Math.sin(k) * u.rx, u.cy + Math.sin(k * 2.3) * 0.5, u.cz + Math.cos(k * 0.7) * u.rz);
    b.rotation.y = Math.atan2(Math.cos(k) * u.rx, -Math.sin(k * 0.7) * u.rz);
    u.wl.rotation.z = Math.sin(t * 16 + u.ph) * 0.9; u.wr.rotation.z = -u.wl.rotation.z;
  }
  for (const p of g.userData.palms || []) p.rotation.z = Math.sin(t * 0.8 + p.userData.ph) * 0.03;
  for (const f of g.userData.anim || []) f(dt, t);
}

const WORLD = { meadow: [meadowSpring, meadowAutumn, meadowWinter], beach: [beachNoon, beachSunset, beachNight],
  farm: [farmSpring, farmHarvest, farmRain], dressup: [homeGarden, homeBedroom, dressRainy] };

// ---------- World 5: the building site ----------
// Brick letters keeps the middle clear (heap x -6..-2, letter board x -0.7..6.3, picture x 6..8, all z -2..2);
// machines, cones and barriers stand at the back (z < -4) and far sides (|x| > 9). The machines are the layers of one
// model file (tools/blender/creatures/prop_site.py); the digger is the Words game's excavator.
//   level 0: sunny sandpit site (crane, digger, sand heaps) · 1: brick yard at golden hour (pallets of bricks, cement
//   mixer, wheelbarrow) · 2: the site at night (stars, moon, tall work lights with soft beams, blinking lamps)
const site = (layer, o = {}) => scMesh('prop_site', layer, { ink: 0.022, ...o });
function siteGroup(shadow, ...layers) {
  const g = new T.Group();
  g.add(...layers, blobShadow(shadow));
  return g;
}
const trafficCone = (s) => { const g = siteGroup(0.42, site('cone')); g.scale.setScalar(s); return g; };
const sandHeap = (s, tint) => { const g = siteGroup(1.4, site('heap', { tint })); g.scale.setScalar(s); return g; };
const brickPallet = (s) => { const g = siteGroup(1.3, site('pallet'), site('bricks')); g.scale.setScalar(s); return g; };
// userData.top slews about the mast head; userData.hook swings from the jib
function towerCrane(glow) {
  const g = siteGroup(1.3, site('mast'), site('foot'));
  const top = new T.Group(); top.position.y = 7.05;
  const hook = new T.Group(); hook.position.set(3.7, 0.42, 0); hook.add(site('hook', { ink: 0.018 }));
  top.add(site('top'), site('topmetal', { ink: 0.018 }), site('topglass', { ink: 0.012, glow, tint: glow ? 0xffb866 : 0xffffff }), hook);
  g.add(top);
  g.userData.top = top; g.userData.hook = hook;
  return g;
}
// userData.arm = the boom's bone
function digger() {
  const g = stillProp(propModel('prop_word_digger'));
  g.add(blobShadow(1.5));
  g.userData.arm = g.userData.bones.boom;
  return g;
}
function cementMixer() {
  const g = siteGroup(1, site('mixer'));
  const tilt = new T.Group(); tilt.position.set(0.12, 1.3, 0); tilt.rotation.z = -0.65;
  const drum = new T.Group(); drum.add(site('drum'));
  tilt.add(drum); g.add(tilt);
  g.userData.drum = drum;
  return g;
}
function siteCabin(tint, lit = false) {
  return siteGroup(2.2, site('cabin', { tint }), site('cabintrim'), site('cabinglass', { ink: 0, glow: lit, tint: lit ? 0xffb866 : 0xffffff }));
}
function workLight(aim) {
  const h = 6.4, g = siteGroup(0.7, site('lamp'));
  for (const x of [-0.5, 0.5]) {
    const hd = new T.Group(); hd.position.set(x, h - 0.4, 0.12); hd.rotation.set(0.6, 0, aim);
    hd.add(site('lamphead', { ink: 0.018 }));
    const lens = new T.Mesh(geo.circle(0.27, 24), glowMat(0xfffbe6)); lens.position.z = 0.115; hd.add(lens);
    const gl = glow(0xfff0b0, 2.4, 0.8); gl.position.z = 0.35; hd.add(gl);
    g.add(hd);
  }
  // the soft beam: a tall faint cone of light down onto the ground
  const beam = new T.Mesh(new T.ConeGeometry(2.6, h, 32, 1, true), new T.MeshBasicMaterial({ map: beamTex(), color: 0xfff2c0, transparent: true, opacity: 0.2, depthWrite: false, side: T.DoubleSide, fog: false, blending: T.AdditiveBlending }));
  beam.position.set(0, h / 2 - 0.3, 1.2); beam.rotation.x = -0.2;
  const pool = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: glowTex(), color: 0xffe9b0, transparent: true, opacity: 0.5, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.03, 2.2); pool.scale.set(8.5, 5.5, 1);
  g.add(beam, pool);
  g.userData.beam = beam;
  return g;
}
let _beam = null;
const beamTex = () => _beam || (_beam = canvasTex(64, (x, n) => { const r = x.createLinearGradient(0, 0, 0, n); r.addColorStop(0, '#ffffff'); r.addColorStop(0.35, '#777777'); r.addColorStop(1, '#000000'); x.fillStyle = r; x.fillRect(0, 0, n, n); }));
function blinkLamp(col = 0xff9a2a) {
  const g = new T.Group(), gl = glow(col, 1.4, 0.8);
  g.add(mesh(geo.sphere(0.13, 12, 8), col, { outline: 0.012 }), gl);
  g.userData.gl = gl;
  return g;
}
const SITES = [
  { floor: { base: 0xafd180, light: 0xc8e096, shade: 0x93bf6e, far: 0xa5cd83 }, pit: { base: 0xf0d8a6, light: 0xf9e7bf, shade: 0xe0c28e, edge: 0xc9a672 },
    hills: { near: [0x98c974, 0xb8dc90, 0x7bb166], mid: [0x90c496, 0xacd7b0, 0x78b08a], far: [0xa6cecc, 0xc0e0da, 0x8fbec2], haze: 0xe6f1e0 }, copse: [0x74b266, 0x8ac070] },
  { floor: { base: 0xdcb98a, light: 0xebcda2, shade: 0xc49e72, far: 0xdcb487 }, pit: { base: 0xeccda0, light: 0xf6dfb8, shade: 0xd7b184, edge: 0xb98f66 },
    hills: { near: [0xd9a874, 0xeac496, 0xba8a62], mid: [0xe4ab82, 0xf1c6a0, 0xcb8f70], far: [0xe6bfae, 0xf3d6c6, 0xd2a69c], haze: 0xfde6cc }, copse: [0xb98a52, 0xc99c5c] },
  { floor: { base: 0x68749f, light: 0x7a86b0, shade: 0x58648f, far: 0x5a6798, shadow: 0x8f90c4 }, pit: { base: 0xa39bb4, light: 0xbab0c2, shade: 0x8a83a4, edge: 0x6f6a90, shadow: 0x8f90c4 },
    hills: { near: [0x4d5c96, 0x6271aa, 0x3f4d85], mid: [0x465590, 0x5866a0, 0x3a487f], far: [0x4c5c9c, 0x5c6cac, 0x42518f], haze: 0x5565a6 }, copse: [0x44588c, 0x4c6294] },
];
function buildSite(level) {
  const g = world();
  const night = level === 2, S = SITES[level];
  g.add(paintGround('grass', S.floor));
  // the big sandpit the game is played in, edged with chunky timbers
  const pit = paintPatch('pit', 23, 12.4, S.pit); pit.position.set(0.3, 0.012, 0.2); g.add(pit);
  const beams = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2, x = 0.3 + Math.cos(a) * 11.7, z = 0.2 + Math.sin(a) * 6.4;
    if (z < -3 && Math.abs(x) < 9) continue; // open at the back, where the machines drive in
    const n = Math.hypot(Math.sin(a) * 11.7, Math.cos(a) * 6.4);
    beams.push({ x, z, ry: -Math.atan2(Math.cos(a) * 6.4, -Math.sin(a) * 11.7), s: [(n * 2 * Math.PI) / 22 / 3.4 * 0.985, 1, 1.25] });
  }
  g.add(scInstances('prop_site', 'prop_site', beams, { tint: night ? 0x9a90b8 : level ? 0xf0d0b0 : 0xffffff, ink: 0.022 }));
  const ridge = addHills(g, S.hills, { near: [[-26, 12, 2.6], [25, 12, 2.8]], mid: [[0, 18, 3.4], [36, 13, 2.8], [-38, 12, 2.6]] });
  addCopse(g, ridge.near, [[-25, 0.8, 0.55], [-23.4, 0.72, 0.42], [21, 0.74, 0.5], [22.6, 0.82, 0.42]], ...S.copse);
  addGrass(g, night ? 0x55648f : level ? 0xb89a5c : 0x86b965, [[-14, -4, 1.4, 7], [14.6, -4.6, 1.4, 7], [-6.8, -8.6, 1.4, 5], [9.6, -8.8, 1.3, 5]]);
  // the crane at the back left, slowly turning (its whole jib in view under the caption); the digger at the back right
  const crane = place(g, towerCrane(night), -10.8, 0, -19.5, Math.PI);
  const { top, hook } = crane.userData, swing = night ? -1.15 : -0.2; // at night the jib turns away behind the work light
  g.userData.anim.push((dt, t) => { top.rotation.y = swing + Math.sin(t * 0.12) * 0.45; hook.rotation.z = Math.sin(t * 0.9) * 0.04; });
  const dig = place(g, digger(), 15, 0, -13.4, -0.35); dig.scale.setScalar(1.5);
  const arm = dig.userData.arm, a0 = arm.rotation.z;
  g.userData.anim.push((dt, t) => { arm.rotation.z = a0 + Math.sin(t * 0.6) * 0.1; });
  // striped barriers and cones out at the sides
  const bars = [[-13.2, -5.4, 0.3], [13, -5.6, -0.25]].map(([x, z, ry]) => place(g, siteGroup(0.8, site('barrier')), x, 0, z, ry));
  [[-11.4, -4.2, 1.1], [11.2, -4.4, 1.1]].forEach(([x, z, s]) => place(g, trafficCone(s), x, 0, z, x));
  if (level === 0) {
    // sunny sandpit: sand heaps, a blue site hut, sun and clouds
    place(g, sandHeap(1.25, 0xffffff), -6.6, 0, -9.6, 0.4);
    place(g, sandHeap(0.8, 0xffffff), 9.2, 0, -11.6, 1.2);
    place(g, siteCabin(0x7fb4e4), 4.5, 0, -13, -0.12);
    g.add(makeSun(21, 10.8, -44));
    addClouds(g, [[-18, 10.4, -24, 0.9], [-5, 11.6, -28, 1.1], [9, 10.4, -24, 0.9]]);
  } else if (level === 1) {
    // brick yard: pallets of bricks, a cement mixer and a wheelbarrow, a warm late sun
    place(g, brickPallet(1.15), -6.8, 0, -9, 0.3);
    place(g, brickPallet(1), 8.6, 0, -11, -0.2);
    const mix = place(g, cementMixer(), 11.2, 0, 0.4, -0.5);
    const drum = mix.userData.drum;
    g.userData.anim.push((dt, t) => { drum.rotation.y = t * 1.3; });
    place(g, stillProp(propModel('prop_wheelbarrow')), -11.2, 0, 0.8, 0.5).add(blobShadow(0.9));
    place(g, siteCabin(0x9cc48a), 4.5, 0, -13, -0.12);
    g.add(makeSun(25, 10.6, -44, 0xffcf7c, { halo: 0xffd29a, haloSize: 17, size: 1.15 }));
    addClouds(g, [[-14, 11, -26, 1.1], [0, 12, -26, 1.1], [27, 11, -26, 0.9]], 0xffe8d2);
  } else {
    // night: stars, the moon, big work lights pouring warm light over the sandpit, blinking amber lamps
    addStars(g, 66);
    g.add(makeMoon(21.5, 11, -46, 0.95));
    place(g, siteCabin(0x6d86c4, true), 4.5, 0, -13, -0.12);
    const lights = [place(g, workLight(0.25), -9.2, 0, -5.3, 0.55), place(g, workLight(-0.25), 10.4, 0, -4.4, -0.5)];
    bars.forEach((b) => { b.position.z -= 2.4; });
    const lamps = bars.map((b) => { const l = blinkLamp(); l.position.set(0, 1.2, 0); b.add(l); return l; });
    const red = blinkLamp(0xff4a4a); red.position.set(0, 2.72, 0); top.add(red); lamps.push(red);
    g.userData.anim.push((dt, t) => {
      lamps.forEach((l, i) => { l.userData.gl.material.opacity = 0.08 + 0.75 * Math.max(0, Math.sin(t * 2.4 + i * 1.9)); });
      lights.forEach((w, i) => { w.userData.beam.material.opacity = 0.19 + Math.sin(t * 7 + i) * 0.01; });
    });
    addClouds(g, [[-17, 12, -28, 1], [2, 13, -28, 1]], 0x6b7abb);
  }
  return finishWorld(g);
}

// for the island files
export { world, place, bob, rr, natPart, addHills, addCopse, addGrass, addFlowers, addClouds, addFireflies, addSnowfall, addFallingLeaves, makeButterfly, finishWorld };
