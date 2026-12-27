// Who says moo? helpers: the farm spots animals stand in, the sound bubble, and each animal's signature move.
import * as T from '../three.js';
import { scene, onBeforeRender } from '../engine/stage.js';
import { mesh, geo, toon, toonUnique, basic } from '../engine/toon.js';
import { physics } from '../engine/physics.js';
import { makeHay, makeTree, makeFlower, makePumpkin, makeLanternPost } from '../engine/scenery.js';
import { sfx } from '../engine/audio.js';
import { fx } from '../engine/fx.js';
import { Ease } from '../engine/tween.js';
import { makeCarrot, stillProp } from '../engine/farm.js';
import { makeApple, makeCorn } from './share-props.js';
import { propModel } from '../engine/prop-models.js';
import { photoCanvas } from './words-scene.js';

export const SPOTS = ['pen', 'hay', 'barn', 'pond', 'mud', 'tree', 'flowers', 'trough', 'hedge', 'pumpkins', 'cart'];
// each level has its own kind of places: a sunny meadow, the barnyard, and the garden with hedges and pumpkins
export const SPOT_POOLS = [
  ['flowers', 'tree', 'pond', 'hay'],
  ['pen', 'trough', 'barn', 'mud', 'hay', 'pond'],
  ['pumpkins', 'cart', 'flowers', 'pond', 'barn', 'trough'], // (no hedge spot: it vanished against the garden hedge; no tree: its crown reached into the next spot)
];

// a still Blender prop placed in a spot (null when it isn't built: the caller keeps its code version)
function prop(kind, x, y, z, size, ry = 0) {
  const pm = propModel(kind, size !== undefined ? { size } : {});
  if (!pm) return null;
  stillProp(pm); pm.position.set(x, y, z); pm.rotation.y = ry;
  return pm;
}
function box(w, h, d, col, x, y, z) { const m = mesh(geo.box(w, h, d), col, { hull: 1.04, outline: 0 }); m.position.set(x, y, z); return m; }
function disc(r, col, y = 0.03, sx = 1.3, sz = 0.85) {
  const m = new T.Mesh(geo.circle(r, 28), toon(col));
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.scale.set(sx, sz, 1);
  return m;
}

// A sculpted ground patch (pond, mud, straw), or null when its Blender model isn't built.
function ground(kind, size, ry = 0) { return prop(kind, 0, 0, 0, size, ry); }
// straw strewn under the animal (the sculpted straw patch; the old flat disc only as a fallback)
// (the loose straws draw without ink: thin ink round thin sticks reads as scribble)
function noInk(pm, layer) { const l = pm && pm.userData.model?.userData.layers?.[layer]; if (l) l.outline.visible = false; return pm; }
function straw(g, sx = 1, sz = 1, col = 0xf0d070) {
  const st = noInk(ground('prop_strawpatch', [sx, 1, sz]), 'straw');
  g.add(st || disc(1.05, col, 0.025, 1.35 * sx, 0.8 * sz));
}

// A farm spot centred on the animal's feet. Props stay low in front and tall behind, so the animal is never hidden;
// everything stays within |x| <= 1.84 of the animal (rows of 3 and 4) so neighbouring spots never touch, and nothing reaches further back
// than z -1.95 (behind the row is the lane the found animal walks along to the hay stack).
// opts.side: which side tall things (the tree) go: +1 right (the last slot), -1 left.
// back: how much further behind the animal its standing things go (a row of four draws the spots smaller, but the
// animals keep their size: without it the barn door and the cart cut into their backs)
export function makeSpot(kind, { side = -1, back = 0 } = {}) {
  const g = new T.Group();
  const pen = kind === 'pen' && prop('prop_penfence', 0, 0, -0.27, [0.94, 1, 1]);
  if (pen) { straw(g, 1.05, 1.1, 0xd9b27a); g.add(pen); }
  else if (kind === 'pen') {
    const wood = 0xc98a50;
    g.add(disc(1.25, 0xc9a06a, 0.025, 1.25, 0.9));
    for (const [x, z] of [[-1.85, -0.9], [0, -0.95], [1.85, -0.9], [-1.85, 0.6], [1.85, 0.6]]) g.add(box(0.16, 1.0, 0.16, wood, x, 0.5, z));
    g.add(box(3.8, 0.12, 0.08, wood, 0, 0.75, -0.92), box(3.8, 0.12, 0.08, wood, 0, 0.4, -0.92));
    for (const x of [-1.85, 1.85]) { g.add(box(0.08, 0.12, 1.5, wood, x, 0.75, -0.15), box(0.08, 0.12, 1.5, wood, x, 0.4, -0.15)); }
  } else if (kind === 'hay') {
    // two round bales behind and to the sides: the animal stands clear between them, hooves never on a bale
    const h = makeHay(0.85); h.position.set(1.15, 0, -1.3); h.rotation.y = 0.5;
    const h2 = makeHay(0.7); h2.position.set(-1.2, 0, -1.35); h2.rotation.y = -0.4;
    g.add(h, h2);
    straw(g);
  } else if (kind === 'barn' && propModel('prop_barnwall')) {
    g.add(prop('prop_barnwall', 0, 0, -1.25, [0.94, 1, 1]));
    straw(g, 1.1, 0.95);
  } else if (kind === 'barn') {
    const wall = box(2.8, 2.6, 0.2, 0xd94f3d, 0, 1.3, -1.2);
    const door = box(1.4, 1.8, 0.06, 0x8a3b2e, 0, 0.9, -1.07);
    for (const k of [-1, 1]) { const r = box(1.75, 0.18, 0.5, 0x8a3b2e, k * 0.72, 2.95, -1.2); r.rotation.z = -k * 0.6; g.add(r); }
    for (const s of [-1, 1]) { const b = box(1.9, 0.1, 0.04, 0xfff6e6, 0, 0.9, -1.03); b.rotation.z = s * 0.9; g.add(b); }
    g.add(wall, door, disc(1.1, 0xf0d070, 0.025, 1.4, 0.7));
  } else if (kind === 'pond') {
    const pd = ground('prop_farmpond', 1, 0);
    if (pd) g.add(pd);
    else {
      g.add(disc(1.25, 0xb9e98a, 0.02, 1.4, 0.8), disc(1.05, 0x6fd0f0, 0.03, 1.4, 0.8));
      const pad = disc(0.25, 0x58b43a, 0.04, 1, 1); pad.position.set(1.1, 0.04, 0.3); g.add(pad);
    }
    // a soft ripple spreading round the feet
    const ring = new T.Mesh(geo.ring(0.5, 0.58, 28), basic(0xffffff, { transparent: true, opacity: 0.5, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.07, 0.25); g.add(ring);
    g.userData.ring = ring;
  } else if (kind === 'mud') {
    const md = ground('prop_mud', 0.82, 0.1);
    if (md) g.add(md);
    else {
      g.add(disc(1.2, 0xb08050, 0.02, 1.35, 0.8), disc(1.0, 0x9a6a40, 0.03, 1.35, 0.8));
      for (const [x, z] of [[-1.2, 0.25], [1.2, -0.15], [1.05, 0.6]]) { const b = mesh(geo.sphere(0.13, 10, 8), 0x80562f, { outline: 0.01 }); b.scale.y = 0.45; b.position.set(x, 0.05, z); g.add(b); }
    }
  } else if (kind === 'tree') {
    // a proper tree, taller than the animal, off to one side and back, its canopy clear of the animal's head
    const t = makeTree(0.62); t.position.set(side * 2.3, 0, -0.95); g.add(t); // (low enough that the chorus on the stack shows over it)
    const apple = makeApple(0.45); apple.position.set(side * 1.25, 0.13, 0.55); apple.rotation.set(0.2, 0.6, -0.3); g.add(apple);
  } else if (kind === 'flowers') {
    const cols = [0xff8fc0, 0xffd23f, 0xffffff, 0xa77bff, 0xff5a5a];
    for (let i = 0; i < 7; i++) { const f = makeFlower(cols[i % 5]); const a = Math.PI * (0.05 + i * 0.15); f.position.set(-Math.cos(a) * 1.6, 0, -Math.sin(a) * 0.7 - 0.6); f.scale.setScalar(1.15); g.add(f); } // behind the feet, never in front
  } else if (kind === 'trough' && propModel('prop_trough')) {
    // the trough stands behind, to one side (nothing else beside it to bump into a neighbour)
    g.add(prop('prop_trough', side * 0.7, 0, -1.45));
  } else if (kind === 'trough') {
    const t = box(1.6, 0.55, 0.6, 0xa0623a, 0.95, 0.3, -1.45);
    const w = new T.Mesh(geo.box(1.45, 0.05, 0.45), toon(0x6fd0f0)); w.position.set(0.95, 0.56, -1.45);
    for (const x of [0.3, 1.6]) g.add(box(0.12, 0.3, 0.7, 0x7a4a26, x, 0.15, -1.45));
    g.add(t, w);
  }
  else if (kind === 'hedge' && propModel('prop_farmhedge')) {
    g.add(prop('prop_farmhedge', 0, 0, -1.3, [1, 0.95, 0.95]), prop('prop_farmbush', -1.5, 0, -0.3, 0.95), prop('prop_farmbush', 1.5, 0, -0.3, 0.95, 2.1));
  }
  else if (kind === 'hedge') {
    // a tall trimmed hedge behind, round bushes either side
    const h = mesh(geo.box(3.0, 2.2, 0.9), 0x4f9e3a, { hull: 1.03 }); h.position.set(0, 1.1, -1.3);
    for (let i = 0; i < 5; i++) { const b = mesh(geo.sphere(0.42, 12, 10), 0x58b43a, { outline: 0.015 }); b.position.set(-1.2 + i * 0.6, 2.25, -1.3); g.add(b); }
    for (const x of [-1.5, 1.5]) { const b = mesh(geo.sphere(0.45, 12, 10), 0x5cc45a, { outline: 0.016 }); b.position.set(x, 0.35, -0.3); g.add(b); }
    g.add(h);
  } else if (kind === 'pumpkins') {
    for (const [x, z, r] of [[-1.25, -1.3, 0.42], [1.22, -1.4, 0.5], [side * 1.3, 0.85, 0.3]]) { // clear of the animal's arms and hooves (the front one inward at the end of the row: never cut by the frame)
      const big = makePumpkin(r / 0.45); // the farm's pumpkin
      if (big) { big.position.set(x, 0, z); big.rotation.y = x * 1.3; g.add(big); continue; }
      const pk = new T.Group(); pk.position.set(x, 0, z);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const l = mesh(geo.sphere(r * 0.6, 12, 10), i % 2 ? 0xff8a2a : 0xff9a3a, { outline: 0.016 }); l.scale.set(0.8, 1, 0.8); l.position.set(Math.cos(a) * r * 0.45, r * 0.62, Math.sin(a) * r * 0.45); pk.add(l); }
      const st = mesh(geo.cyl(0.05, 0.07, 0.2, 6), 0x58a03a, { outline: 0.01 }); st.position.y = r * 1.25; pk.add(st);
      g.add(pk);
    }
  } else if (kind === 'cart' && propModel('prop_haycart')) {
    // the hay cart stands right behind, its shafts pointing away to the back
    g.add(prop('prop_haycart', -0.3, 0, -1.68, 0.85, 0.25));
    straw(g, 0.9, 0.9, 0xe8c878);
  } else if (kind === 'cart') {
    // a hay cart behind
    const bed = box(2.4, 0.5, 1.2, 0xc98a50, 0, 0.95, -1.3);
    const hay = mesh(geo.box(2.2, 0.6, 1.0), 0xf0c648, { hull: 1.03 }); hay.position.set(0, 1.45, -1.3);
    for (const x of [-0.9, 0.9]) { const w = mesh(geo.cyl(0.55, 0.55, 0.12, 16), 0x8a5228, { outline: 0.02 }); w.rotation.x = Math.PI / 2; w.position.set(x, 0.55, -0.68); g.add(w); const hub = mesh(geo.sphere(0.12, 8, 6), 0xffd23f, { outline: 0.01 }); hub.position.set(x, 0.55, -0.6); g.add(hub); }
    g.add(bed, hay, disc(1.0, 0xd9b27a, 0.025, 1.4, 0.8));
  }
  if (back) for (const o of g.children) if (o.position.z < -0.2) o.position.z -= back;   // (the ground patches stay under the feet)
  g.userData.kind = kind;
  return g;
}

// Pip's feed bowl at the front: a low wooden bowl the treat pops up in. userData.seat = where a treat sits.
export function makeFeedBowl() {
  const pm = propModel('prop_woodbowl', { tint: 0x7fc24a });
  const g = new T.Group();
  if (pm) { stillProp(pm); pm.scale.setScalar(0.62); g.add(pm); g.userData.seat = new T.Vector3(0, 0.62 * 0.24, 0); }
  else {
    const b = mesh(geo.cyl(0.62, 0.42, 0.3, 24), 0xa86f3a, { outline: 0.02 }); b.position.y = 0.15; g.add(b);
    g.userData.seat = new T.Vector3(0, 0.3, 0);
  }
  return g;
}
// The hay stack the farm chorus stands on (in front of the farm fence): a front step one bale high and a back row two
// bales high, square bales (prop_moo_bale) laid end to end. Origin on the ground at the centre of its front face; it reaches
// back to z -1.52. HAY_STACK = { w, step: { y, z }, top: { y, z } } (top = where the chorus stands, step = the hop up).
export const HAY_STACK = { w: 9.0, step: { y: 1.08, z: -0.39 }, top: { y: 2.16, z: -1.15 } };
export function makeHayStack() {
  const g = new T.Group();
  const STRAW = [0xffffff, 0xfff1d8, 0xf6ead0];   // neighbouring bales differ a little
  let n = 0;
  const bale = (x, y, z, ry) => {
    const pm = propModel('prop_moo_bale', { tint: STRAW[n++ % 3] });
    if (!pm) { const b = mesh(geo.box(1.48, 1.08, 0.74), 0xf0c648, { hull: 1.03 }); b.position.set(x, y + 0.54, z); return b; }
    stillProp(pm);
    pm.position.set(x, y, z); pm.rotation.y = ry;
    return pm;
  };
  for (let i = 0; i < 6; i++) {
    const x = -3.75 + i * 1.5;
    g.add(bale(x + Math.sin(i * 2.3) * 0.03, 0, -0.39, Math.sin(i * 1.7) * 0.02));   // the step
    g.add(bale(x - Math.sin(i * 1.9) * 0.03, 1.08, -1.15, Math.sin(i * 2.9) * 0.02)); // the top row (on the hidden lower row)
    g.add(bale(x, 0, -1.15, 0));
  }
  return g;
}
// The long straw bed by the fence where the farm chorus stands (null when not built: the tray's own rug shows).
export function makeStrawBed(width) {
  const pm = propModel('prop_strawbed');
  if (!pm) return null;
  stillProp(pm);
  pm.scale.set(width / 9, 1, 1);
  return noInk(pm, 'straw');
}

// ---- treats: Pip gives the right animal its favourite food, and it falls and piles up with real physics ----
// [colour(s), shape, size, how many]
const TREATS = {
  cow: { cols: [0x58b43a, 0x7fc24a], shape: 'clover', n: 4 },
  sheep: { cols: [0x7fc24a, 0xb6e07a], shape: 'clover', n: 4 },
  pig: { cols: [0xf0453a, 0x8fd14f], shape: 'apple', n: 4 },
  hen: { cols: [0xffd23f, 0xf2b51d], shape: 'corn', n: 4 },
  horse: { cols: [0xff8a2a], shape: 'carrot', n: 3 },
  duck: { cols: [0xe8c38a, 0xd9a86a], shape: 'bread', n: 5 },
};
export function treatCount(kind) { return TREATS[kind]?.n || 4; }
export function makeTreat(kind, i) {
  const t = TREATS[kind] || TREATS.cow, col = t.cols[i % t.cols.length];
  // the Blender treats (hull colliders: a carrot rolls like a carrot, a cob like a cob)
  let pm = null;
  if (t.shape === 'apple') pm = makeApple(0.82, col);
  else if (t.shape === 'carrot') pm = makeCarrot(0.56);
  else if (t.shape === 'corn') pm = makeCorn(0.55);
  else if (t.shape === 'bread') { pm = propModel('prop_bread', { size: 1.1 }); if (pm) stillProp(pm); }
  else { pm = propModel('prop_clover', { size: 1.05 }); if (pm) stillProp(pm); }
  if (pm) {
    pm.userData.phys = { bounce: 0.3, friction: 0.9, mass: 0.4, ...(t.shape === 'apple' ? { shape: 'ball', r: 0.26 } : {}) };
    pm.userData.treat = t.shape;
    return seated(pm, t.shape);
  }
  const g = new T.Group();
  let phys;
  if (t.shape === 'apple') {
    const a = mesh(geo.sphere(0.24, 14, 10), col, { outline: 0.016 }); g.add(a);
    const st = mesh(geo.cyl(0.02, 0.03, 0.12, 5), 0x7a4a26, { outline: 0 }); st.position.y = 0.25; g.add(st);
    phys = { shape: 'ball', r: 0.24 };
  } else if (t.shape === 'corn') {
    const k = mesh(geo.sphere(0.12, 10, 8), col, { outline: 0.012 }); k.scale.set(1, 0.8, 0.9); g.add(k);
    phys = { shape: 'ball', r: 0.11 };
  } else if (t.shape === 'carrot') {
    const c = mesh(geo.cone(0.14, 0.7, 10), col, { outline: 0.016 }); c.rotation.x = Math.PI; g.add(c);
    for (const s of [-1, 0, 1]) { const l = mesh(geo.sphere(0.07, 6, 5), 0x4fb84a, { outline: 0.008 }); l.scale.set(0.6, 2, 0.6); l.position.set(s * 0.05, 0.45, 0); l.rotation.z = -s * 0.4; g.add(l); }
    phys = { shape: 'box', size: { x: 0.3, y: 0.85, z: 0.3 } };
  } else if (t.shape === 'bread') {
    const b = mesh(geo.box(0.3, 0.2, 0.26), col, { hull: 1.06 }); g.add(b);
    phys = { shape: 'box', size: { x: 0.3, y: 0.2, z: 0.26 } };
  } else {
    // a little clover bunch: three leaves on a stalk
    for (let j = 0; j < 3; j++) { const l = mesh(geo.sphere(0.13, 10, 8), col, { outline: 0.012 }); const a = (j / 3) * Math.PI * 2; l.position.set(Math.cos(a) * 0.12, 0.05, Math.sin(a) * 0.12); l.scale.y = 0.5; g.add(l); }
    const f = mesh(geo.sphere(0.08, 8, 6), i % 2 ? 0xffffff : 0xff8fc0, { outline: 0.008 }); f.position.y = 0.12; g.add(f);
    phys = { shape: 'ball', r: 0.22 };
  }
  g.userData.phys = { bounce: 0.35, friction: 0.9, mass: 0.4, ...phys };
  return seated(g, t.shape);
}
// wrap a treat so its wrapper origin is the bottom of the treat (it sits in the bowl; a carrot lies down)
function seated(o, shape) {
  const w = new T.Group();
  if (shape === 'carrot') o.rotation.z = Math.PI / 2;
  w.add(o);
  w.updateMatrixWorld(true);
  const bb = new T.Box3().setFromObject(o);
  o.position.y -= bb.min.y;
  o.position.x -= (bb.min.x + bb.max.x) / 2;
  o.position.z -= (bb.min.z + bb.max.z) / 2;
  w.userData.treat = shape;
  return w;
}

// ---- a backdrop for each level, behind the animals ----
export function makeBackdrop(level) {
  const g = new T.Group();
  if (level === 0) {
    // a sunny meadow: a rainbow over the far field and a carpet of little flowers
    const cols = [0xff5a5a, 0xff9f3f, 0xffd23f, 0x5fd068, 0x4a90ff, 0xa77bff];
    cols.forEach((c, i) => { const r = new T.Mesh(geo.torus(5.2 - i * 0.3, 0.16, Math.PI, 6, 40), basic(c, { fog: false })); r.position.set(6.5, -0.5, -18); g.add(r); });
    const cc = [0xffffff, 0xffd23f, 0xff8fc0, 0xa77bff];
    for (let i = 0; i < 14; i++) {
      const x = -6.5 + ((i * 2.71) % 14), z = -2.6 + ((i * 1.37) % 1.4) + (i % 2 ? 4.6 : 0);
      if (Math.abs(x) < 6.8) continue; // keep the play band clear: the animals, and the straw bed by the fence behind them
      const f = makeFlower(cc[i % 4]); f.position.set(x, 0, z); f.scale.setScalar(1.2); g.add(f);
    }
  } else if (level === 1) {
    // the barnyard: a packed-dirt yard with a few stones round its edge
    const yard = new T.Mesh(geo.circle(1, 48), toon(0xd9b27a)); yard.rotation.x = -Math.PI / 2; yard.scale.set(8.2, 2.9, 1); yard.position.set(0, 0.012, 0.2); g.add(yard);
    for (let i = 0; i < 30; i++) { const p = mesh(geo.sphere(0.12, 6, 5), i % 2 ? 0xc9a06a : 0xb88f5a, { outline: 0 }); p.scale.y = 0.35; const a = i * 2.4, r = 0.85 + (i % 3) * 0.05; p.position.set(Math.cos(a) * 8.2 * r, 0.03, 0.2 + Math.sin(a) * 2.9 * r); g.add(p); }
  } else {
    // the garden: a long trimmed hedge behind the fence (clear of the straw bed by the fence at z -3.3 and of Pip's
    // hay bale), with glowing lanterns on posts in front of it
    for (let i = 1; i < 6; i++) {
      const hb = prop('prop_farmhedge', -6.5 + i * 2.6, 0, -5.0, [0.88, 1.18, 0.85]);
      if (hb) { g.add(hb); continue; }
      const h = mesh(geo.box(2.6, 2.6, 0.8), i % 2 ? 0x4f9e3a : 0x58a640, { hull: 1.02 }); h.position.set(-6.5 + i * 2.6, 1.3, -5.0); g.add(h); const top = mesh(geo.sphere(0.5, 12, 10), 0x5cc45a, { outline: 0.015 }); top.position.set(-6.5 + i * 2.6, 2.75, -5.0); g.add(top);
    }
    for (const x of [-4.4, 7.6]) { // (either side of the hay stack, never behind the chorus)
      const lp = makeLanternPost(0xffb04a, 0.45, 2.6);
      lp.position.set(x, 0, -4.55); lp.rotation.y = -0.2;
      g.add(lp);
    }
  }
  return g;
}

// ---- the sound bubble: a speech bubble by Pip with a picture of the animal (or just a note, on Levels 2-3) ----
const SKY = 0xbfe3f5;     // the pictures' soft blue: white wool and hide stand out from it
const pics = new Map();   // kind → a photo of our own model's head on SKY
// takes the photo once per kind, from the animal standing ready for the round
export function takePicture(kind, a) {
  if (pics.has(kind)) return;
  const an = a.userData.anchors || {}, h = a.userData.head;
  a.updateMatrixWorld(true);
  const c = h && h !== a ? h.getWorldPosition(new T.Vector3()) : a.localToWorld(new T.Vector3(0, 1.6, 0));
  const box = new T.Box3().setFromObject(a), top = box.max.y;
  if (an.mouth) c.y = a.localToWorld(new T.Vector3(...an.mouth)).y;
  const half = ((top - c.y) * 0.5 + 0.28) * 1.5;       // from the chest to the top of the ears
  c.y = top - half + 0.06; c.x = a.position.x;
  const cv = photoCanvas(a, { bg: SKY, size: 256, focus: c, radius: half * 1.12 });
  if (cv) pics.set(kind, cv);
}
const texCache = new Map();
function drawNote(x, col) {
  x.strokeStyle = x.fillStyle = col; x.lineWidth = 11; x.lineCap = x.lineJoin = 'round';
  x.beginPath(); x.moveTo(110, 146); x.lineTo(110, 72); x.lineTo(158, 60); x.lineTo(158, 134); x.stroke();
  x.lineWidth = 20; x.beginPath(); x.moveTo(111, 78); x.lineTo(157, 66); x.stroke();
  for (const [cx, cy] of [[97, 148], [145, 136]]) { x.beginPath(); x.ellipse(cx, cy, 19, 14, -0.35, 0, Math.PI * 2); x.fill(); }
}
// sound waves either side
function waves(x, col) {
  x.strokeStyle = col; x.lineWidth = 8; x.lineCap = 'round';
  for (const s of [-1, 1]) for (const r of [14, 30]) { x.beginPath(); x.arc(128 + s * 58, 112, r, s < 0 ? Math.PI * 0.75 : -Math.PI * 0.25, s < 0 ? Math.PI * 1.25 : Math.PI * 0.25); x.stroke(); }
}
function bubbleTex(kind, col) {
  const pic = kind && pics.get(kind), key = (pic ? kind : 'note') + col;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.lineWidth = 10; x.lineJoin = 'round'; x.strokeStyle = '#3a2838'; x.fillStyle = '#ffffff';
  x.beginPath(); x.ellipse(128, 112, 104, 88, 0, 0, Math.PI * 2); x.fill(); x.stroke();
  // tail towards Pip (bottom-left)
  x.beginPath(); x.moveTo(52, 170); x.lineTo(22, 240); x.lineTo(96, 192); x.closePath(); x.fill(); x.stroke();
  x.fillStyle = '#ffffff'; x.beginPath(); x.ellipse(128, 112, 98, 82, 0, 0, Math.PI * 2); x.fill();
  if (pic) {
    // the animal's head fills a soft blue window, its ears just under the top edge and the neck running out at the bottom
    const px = pic.getContext('2d').getImageData(0, 0, pic.width, pic.height), D = px.data, [r, gr, b] = D;
    let top = pic.height;
    for (let i = 0; i < D.length; i += 4) {
      const off = Math.abs(D[i] - r) + Math.abs(D[i + 1] - gr) + Math.abs(D[i + 2] - b);
      if (off < 10) D[i + 3] = 0; else if (off > 40) top = Math.min(top, Math.floor(i / 4 / pic.width));
    }
    const cut = document.createElement('canvas'); cut.width = pic.width; cut.height = pic.height;
    cut.getContext('2d').putImageData(px, 0, 0);
    x.save(); x.beginPath(); x.ellipse(128, 112, 91, 75, 0, 0, Math.PI * 2); x.clip();
    x.fillStyle = `rgb(${r},${gr},${b})`; x.fillRect(0, 0, 256, 256);
    waves(x, col);                                      // (the call rings out from behind its head)
    const z = 250; x.drawImage(cut, 128 - z / 2, 45 - (top / pic.height) * z, z, z); x.restore();
  }
  else { drawNote(x, col); waves(x, col); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}
export function makeSoundBubble() {
  const mat = new T.SpriteMaterial({ transparent: true, depthTest: false, fog: false });
  const sp = new T.Sprite(mat);
  sp.renderOrder = 10;
  sp.visible = false;
  sp.userData.size = 2.6;
  return sp;
}
export function setBubble(sp, kind, col, soundOnly) {
  sp.material.map = bubbleTex(soundOnly ? null : kind, col);
  sp.material.needsUpdate = true;
}

// ---- signature moves (each about 0.8 s). s = tween scope, root = where temporary bits go ----
function bits(s, root, pos, col, n, { up = 3, spread = 2.5, r = 0.1, life = 0.6 } = {}) {
  for (let i = 0; i < n; i++) {
    const d = mesh(geo.sphere(r, 8, 6), col, { outline: 0 });
    d.position.copy(pos); root.add(d);
    const a = Math.random() * Math.PI * 2, sp = spread * (0.5 + Math.random() * 0.6);
    const v = new T.Vector3(Math.cos(a) * sp, up * (0.6 + Math.random() * 0.6), Math.sin(a) * sp * 0.4 + 0.6);
    const p0 = pos.clone();
    s.anim(life + Math.random() * 0.2, (_, q) => {
      const t = q * 0.7;
      d.position.set(p0.x + v.x * t, Math.max(0.05, p0.y + v.y * t - 6 * t * t), p0.z + v.z * t);
      d.scale.setScalar(1 - q * 0.5);
    }).then(() => root.remove(d));
  }
}
// a puddle grows under the animal (the sculpted mud / pond prop); none when it already stands in mud or water
function puddle(s, root, a, kind) {
  if (a.userData.spot === 'pond' || a.userData.spot === 'mud') return null;
  const pos = a.position;
  // (lifted a little so it lies on top of a straw patch too)
  const p = prop(kind === 'mud' ? 'prop_mud' : 'prop_farmpond', pos.x, 0.035, pos.z + 0.15, kind === 'mud' ? 0.55 : 0.6, 0.15);
  const q = p || disc(0.9, kind === 'mud' ? 0x9a6a40 : 0x6fd0f0, 0.05, 1.3, 0.8);
  if (!p) { q.position.x = pos.x; q.position.z = pos.z + 0.2; }
  root.add(q);
  const k = q.scale.clone();
  q.scale.set(k.x * 0.01, k.y, k.z * 0.01);
  s.anim(0.35, (e) => q.scale.set(k.x * e, k.y, k.z * e), Ease.back);
  return q;
}

// A tilted or rolling animal must rest on the ground, never go through it: groundPts samples its skin once (standing,
// in its own space); rest() then sets its height so its lowest point is at y.
function groundPts(a) {
  const pts = [], v = new T.Vector3();
  a.updateMatrixWorld(true);
  a.traverse((m) => {
    if (!m.isMesh || !m.visible || m.userData.outline || !m.geometry.attributes.position) return;
    const n = m.geometry.attributes.position.count, step = Math.max(1, Math.floor(n / 260));
    for (let i = 0; i < n; i += step) { m.getVertexPosition(i, v); pts.push(a.worldToLocal(m.localToWorld(v.clone()))); }
  });
  return pts;
}
const _m = new T.Matrix4(), _v = new T.Vector3();
function rest(a, pts, y) {
  _m.compose(_v.set(0, 0, 0), a.quaternion, a.scale);
  const e = _m.elements;
  let lo = Infinity;
  for (const p of pts) lo = Math.min(lo, e[1] * p.x + e[5] * p.y + e[9] * p.z);
  a.position.y = y - lo;
}
// Keeps an animal that lies down exactly on the ground as it is drawn: each frame, after the body has been posed (arms,
// breathing) and just before the render, its lowest skin is put at y. Ears and tail are soft: they don't prop it up.
const SOFT = /^(ear|tail)/;
function lieOn(a, y) {
  const list = [], v = new T.Vector3();
  a.traverse((m) => {
    if (!m.isSkinnedMesh || !m.visible || m.userData.outline) return;
    const at = m.geometry.attributes, n = at.position.count, step = Math.max(1, Math.floor(n / 420));
    const soft = m.skeleton.bones.map((b) => SOFT.test(b.name));
    for (let i = 0; i < n; i += step) {
      let w = 0;
      for (let k = 0; k < 4; k++) if (soft[at.skinIndex.getComponent(i, k)]) w += at.skinWeight.getComponent(i, k);
      if (w < 0.3) list.push([m, i]);
    }
  });
  const off = onBeforeRender(() => {
    let top = a; while (top.parent) top = top.parent;
    if (top !== scene) { off(); return; }                 // (the game was closed)
    a.updateMatrixWorld(true);
    let lo = Infinity;
    for (const [m, i] of list) { m.getVertexPosition(i, v); lo = Math.min(lo, v.applyMatrix4(m.matrixWorld).y); }
    a.position.y += y - 0.02 - lo;                        // (a touch into the soft mud)
  });
  return off;
}
const ramp = (p, a, b) => Ease.inOut(Math.max(0, Math.min(1, (p - a) / (b - a))));

export const SIGNATURE = {
  // the cow munches a mouthful of grass
  async cow(s, a, root) {
    const h = a.userData.head;
    const tuft = new T.Group();
    for (let i = -2; i <= 2; i++) { const b = mesh(geo.cone(0.07, 0.6, 5), i % 2 ? 0x58b43a : 0x7fc24a, { outline: 0.01 }); b.position.set(0.25, i * 0.05, 0); b.rotation.z = -Math.PI / 2 + i * 0.25; tuft.add(b); }
    const fl = mesh(geo.sphere(0.07, 8, 6), 0xffd23f, { outline: 0.008 }); fl.position.set(0.55, 0.12, 0); tuft.add(fl);
    const mo = a.userData.anchors?.mouth;   // (the stalks are held in the mouth)
    if (mo) { a.updateMatrixWorld(true); tuft.position.copy(h.worldToLocal(a.localToWorld(new T.Vector3(mo[0] + 0.02, mo[1] - 0.03, mo[2] + 0.06)))); } else tuft.position.set(0.1, -0.42, 0.8);
    h.add(tuft);
    const r0 = h.rotation.z, x0 = h.rotation.x;
    sfx.crunch();
    await s.anim(1.3, (_, p) => {
      h.rotation.z = r0 + Math.sin(p * Math.PI * 6) * 0.12;
      h.rotation.x = x0 + Math.abs(Math.sin(p * Math.PI * 3)) * 0.08;
      tuft.scale.setScalar(Math.max(0.01, 1.5 * (1 - p)));
      tuft.rotation.z = Math.sin(p * Math.PI * 6) * 0.3;
    });
    h.remove(tuft); h.rotation.z = r0; h.rotation.x = x0;
  },
  // the pig flops onto its side in a mud puddle, rolls onto its back for a good wriggle with its feet in the air, and
  // gets up muddy (and stays muddy). Its face is in view all the way, and its back lies in the mud.
  async pig(s, a, root) {
    const u = a.userData, home = a.position.clone(), yaw = a.rotation.y, order = a.rotation.order, wet = u.spot === 'pond';
    const pts = groundPts(a), tall = pts.reduce((h, p) => Math.max(h, p.y), 0) * a.scale.y;
    const side = home.x > 0.3 ? 1 : -1;                  // it lies with its head toward the middle of the row
    puddle(s, root, a, 'mud');
    a.rotation.order = 'ZYX';                             // (turns about its own length first, then tips over)
    const was = { noWalk: u.noWalk, noAir: u.noAir, noLook: u.noLook }, tail = u.bones?.tail1, t0 = tail && tail.scale.clone();
    Object.assign(u, { noWalk: true, noAir: true, noLook: true });   // (no steps, no looking about while it lies down)
    const offs = lieOn(a, home.y);
    let down = false, dirty = false;
    await s.anim(2.1, (_, p) => {
      const tip = ramp(p, 0.07, 0.27) - ramp(p, 0.78, 1), back = ramp(p, 0.2, 0.42) - ramp(p, 0.66, 0.84);
      const wriggle = Math.sin((p - 0.38) * 34) * ramp(p, 0.36, 0.44) * (1 - ramp(p, 0.62, 0.7));
      const z = side * (tip * 1.5 - 0.14 * Math.sin(Math.min(1, p / 0.1) * Math.PI) + wriggle * 0.05);
      a.rotation.z = z;
      a.rotation.y = yaw + side * (back * 1.2 + wriggle * 0.24);
      a.position.x = home.x + Math.sin(z) * tall * 0.5;  // (it stays over the puddle)
      if (u.pose) { u.pose.up = -0.42 * tip + 0.35 * back; u.pose.leg = 0.3 * Math.max(0, wriggle); }   // arms in at its sides, then waving
      if (tail) tail.scale.copy(t0).multiplyScalar(1 - 0.75 * tip);   // (the curly tail squashes flat under it)
      if (!down && p > 0.24) { down = true; sfx.splash(); bits(s, root, new T.Vector3(home.x, home.y + 0.25, home.z + 0.5), wet ? 0x7fd0ff : 0x6b4423, 9, { up: 2.6, spread: 2.0, r: 0.1 }); }
      // the mud stays on: soft painted splats on its skin (the model's hidden 'cloth_mud' layer), all level
      if (!dirty && !wet && p > 0.5) { dirty = true; u.wear?.('cloth_mud', true); }
    });
    offs();
    Object.assign(u, was);
    if (u.pose) { u.pose.up = 0; u.pose.leg = 0; }
    if (tail) tail.scale.copy(t0);
    a.rotation.order = order;
    a.rotation.set(0, yaw, 0); a.position.copy(home);
  },
  // the sheep's wool goes POOF
  async sheep(s, a, root) {
    const base = a.userData.baseScale ?? 1;
    await s.anim(0.3, (_, p) => { const k = 1 - 0.15 * p; a.scale.set(base / k, base * k, base / k); });
    sfx.pop();
    const c = a.position.clone().add(new T.Vector3(0, 1.0 * base, 0.2));
    for (let i = 0; i < 10; i++) {
      const w = mesh(geo.sphere(0.24, 10, 8), 0xfffaf0, { outline: 0.015 });
      w.position.copy(c); root.add(w);
      const ang = (i / 10) * Math.PI * 2, v = new T.Vector3(Math.cos(ang) * 1.6, Math.sin(ang) * 1.3 + 0.6, 0.5);
      s.anim(0.9, (_, q) => { w.position.copy(c).addScaledVector(v, Ease.out(q)); w.scale.setScalar(Math.max(0.01, 1.2 - q)); }).then(() => root.remove(w));
    }
    await s.anim(0.9, (_, p) => { const k = 1 + 0.35 * Math.sin(p * Math.PI) * (1 - p * 0.3); a.scale.set(base * k, base * (1 + (k - 1) * 0.6), base * k); }, Ease.out);
    a.scale.setScalar(base);
  },
  // the hen squats and lays an egg, which rolls out in front
  async hen(s, a, root) {
    const base = a.userData.baseScale ?? 1;
    const r0 = a.rotation.z;
    await s.anim(0.7, (_, p) => { const k = 1 - 0.2 * Math.sin(p * Math.PI / 2); a.scale.set(base / Math.sqrt(k), base * k, base / Math.sqrt(k)); a.rotation.z = r0 + Math.sin(p * Math.PI * 4) * 0.08; });
    a.rotation.z = r0;
    const em = propModel('prop_farmegg', { tint: 0xfff3dc, size: 1.05 });
    const egg = em ? stillProp(em) : mesh(geo.sphere(0.22, 14, 10), 0xfff3dc, { outline: 0.02 });
    if (!em) egg.scale.set(0.85, 1.1, 0.85);
    egg.position.copy(a.position).add(new T.Vector3(0, 0.25, -0.2)); root.add(egg);
    sfx.pop();
    s.anim(0.2, (_, p) => { const k = 1 + 0.25 * Math.sin(p * Math.PI); a.scale.set(base / Math.sqrt(k), base * k, base / Math.sqrt(k)); }).then(() => a.scale.setScalar(base));
    // the egg pops out and rolls away with real physics
    physics.add(egg, { shape: 'ball', r: 0.21, bounce: 0.3, friction: 0.6, mass: 0.4 });
    const eb = physics.body(egg); if (eb) { eb.setLinearDamping(1.2); eb.setAngularDamping(1.2); }
    physics.impulse(egg, { x: (Math.random() - 0.5) * 0.5, y: 1.6, z: 1.1 }, { x: 0.3, y: 0, z: 0.1 }); // (a short roll, stopped by the kerb in front of the row)
    await s.wait(0.7);
    return egg; // stays until the round ends
  },
  // the horse trots clip-clop on the spot, then rears
  async horse(s, a, root) {
    const y0 = a.position.y, r0 = a.rotation.z, x0 = a.rotation.x;
    for (let i = 0; i < 4; i++) {
      (i % 2 ? sfx.tick : sfx.tap)();
      bits(s, root, a.position.clone().add(new T.Vector3((i % 2 ? 0.35 : -0.35), 0.1, 0.3)), 0xd9b27a, 3, { up: 1.2, spread: 0.8, r: 0.08, life: 0.35 });
      await s.anim(0.24, (_, p) => { a.position.y = y0 + Math.sin(p * Math.PI) * 0.18; a.rotation.z = r0 + (i % 2 ? 1 : -1) * Math.sin(p * Math.PI) * 0.08; });
    }
    a.position.y = y0; a.rotation.z = r0;
    const pts = groundPts(a);
    await s.anim(0.7, (_, p) => { a.rotation.x = x0 - Math.sin(p * Math.PI) * 0.32; rest(a, pts, y0); }, Ease.inOut);
    a.rotation.x = x0; a.position.y = y0;
  },
  // the duck sits down in the water like a boat, dips its bill, and shakes the drops off
  async duck(s, a, root) {
    const home = a.position.clone(), h = a.userData.head && a.userData.head !== a ? a.userData.head : null;
    const hx = h ? h.rotation.x : 0, rz = a.rotation.z;
    puddle(s, root, a, 'water');
    await s.anim(0.5, (e) => { a.position.y = home.y - 0.2 * e; if (h) h.rotation.x = hx + 0.45 * e; }, Ease.inOut);
    sfx.splash();
    bits(s, root, home.clone().add(new T.Vector3(0, 0.3, 0.7)), 0x7fd0ff, 12, { up: 3.4, spread: 2.0, r: 0.09 });
    await s.anim(0.8, (e, p) => {
      a.position.y = home.y - 0.2 * (1 - e);
      a.rotation.z = rz + Math.sin(p * Math.PI * 5) * 0.09 * (1 - p);
      if (h) h.rotation.x = hx + 0.45 * (1 - Math.min(1, e * 1.6));
    }, Ease.inOut);
    a.position.copy(home); a.rotation.z = rz; if (h) h.rotation.x = hx;
  },
};
