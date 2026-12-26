// Colour tubes helpers: containers with faces that gulp (barrel buddy / wicker basket / toy bucket, one style per level),
// and the themed things that get sorted (bouncy toys / fruit / craft things).
// Every item is built so its colour dominates (only white / ink details), because colour is the one thing to match.
// Each item carries userData.phys: the rigid-body options it is simulated with when it falls into a container.
import * as T from '../three.js';
import { mesh, geo, toon, basic, ink } from '../engine/toon.js';
import { C } from '../engine/actors.js';
import { prop } from './view-tools.js';

export const COL = { red: C.red, blue: C.blue, yellow: C.yellow, green: C.green };
const tint = (c, k) => new T.Color(c).lerp(new T.Color(0xffffff), k).getHex();
const shade = (c, k) => new T.Color(c).lerp(new T.Color(0x000000), k).getHex();

// ---------------- containers with a face ----------------
// style: 'tube' (barrel buddy, L1), 'basket' (short wicker, L2), 'bucket' (tapered toy bucket with a handle, L3)
// Blender models tinted to the container's colour. r / rb: wall radius at the top / bottom, h: height, faceY: the eyes'
// height, size + hide: how the model is fitted, inner: the radius things fall into, floor: a raised false floor (physics
// + a dark disc) so the pile shows over the rim from the low camera, faceZ: how far the face stands off the wall.
const STYLE = {
  tube: { kind: 'prop_m_ctube', r: 1.0, rb: 1.0, h: 3.1, faceY: 2.05, inner: 0.84, floor: 2.2, faceZ: 0.045 },
  basket: { kind: 'prop_m_cbasket', r: 1.25, rb: 1.0, h: 1.5, faceY: 0.95, size: 0.94, inner: 0.8, floor: 0.85, faceZ: 0.03 }, // 0.94: four in a row never touch
  bucket: { kind: 'prop_bucket', r: 1.15, rb: 0.88, h: 1.9, faceY: 1.15, size: [1.15, 1.9 / 1.3, 1.15], hide: ['deco'], inner: 0.85, floor: 1.45, faceZ: 0.05 },
};
// the barrel's belly (as modelled in prop_meadow_pots.py)
const belly = (y) => 0.95 + 0.115 * Math.sin(Math.PI * Math.min(1, Math.max(0, (y - 0.3) / 2.5))) ** 1.2;

export function makeTube(color, style = 'tube') {
  const S = STYLE[style] || STYLE.tube, c = COL[color];
  const g = new T.Group();
  const body = new T.Group(); // squash/stretch happens on this, so layout tweens on g stay clean
  g.add(body);
  // (the bucket's handle stays upright: its bone also carries the top of the rim, which would bulge if it turned)
  body.add(prop(S.kind, { tint: c, size: S.size, hide: S.hide, gloss: false }));
  const ins = new T.Mesh(geo.circle(S.inner + (style === 'tube' ? 0.02 : 0.04), 28), toon(shade(c, 0.35)));
  ins.rotation.x = -Math.PI / 2; ins.position.y = S.floor;
  const glass = new T.Object3D(); // tap / hint / halo target in the middle of the wall
  glass.position.y = S.h / 2 + 0.1;
  body.add(ins, glass);
  const mouthY = style === 'tube' ? 3.15 : S.h + 0.05;
  const wallR = (y) => (style === 'tube' ? belly(y) + 0.02 : S.rb + (S.r - S.rb) * Math.min(1, y / S.h) + (style === 'basket' ? 0.04 : 0.02));

  // face: every part lies on the round wall, turned to face the way the wall does there
  const face = new T.Group();
  const fr = style === 'tube' ? belly(S.faceY) : S.rb + (S.r - S.rb) * (S.faceY / S.h);
  face.position.set(0, S.faceY, fr + S.faceZ);
  face.rotation.x = -Math.atan2(S.r - S.rb, S.h); // lean back with a tapered wall
  body.add(face);
  const onWall = (o, x, y, z = 0) => { const a = x / fr; o.position.set((fr + z) * Math.sin(a), y, (fr + z) * Math.cos(a) - fr); o.rotation.y = a * 0.7; face.add(o); return o; };
  const eyes = [], whites = [];
  for (const s of [-1, 1]) {
    const w = onWall(mesh(geo.sphere(0.26, 20, 14), 0xffffff, { outline: 0.03 }), s * 0.33, 0.3);
    w.rotation.y = 0; // (the pupils look straight out at her)
    const p = ink(geo.sphere(0.155, 16, 10));
    p.position.set(0, 0, 0.17);
    for (const [x, y, r] of [[0.05, 0.06, 0.045], [-0.045, -0.055, 0.022]]) {
      const shine = new T.Mesh(geo.sphere(r, 8, 6), basic(0xffffff));
      shine.position.set(x, y, 0.13);
      p.add(shine);
    }
    w.add(p);
    eyes.push(p); whites.push(w);
    const ch = onWall(new T.Mesh(geo.sphere(0.13, 12, 8), basic(C.cheek)), s * 0.6, -0.05);
    ch.scale.set(1, 0.66, 0.3);
  }
  const smile = ink(geo.torus(0.2, 0.045, Math.PI, 8, 22));
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.06, 0.0);
  const mouth = ink(geo.sphere(0.26, 20, 14)); // open "ooh / gulp" mouth, scaled by the lesson
  mouth.position.set(0, -0.14, 0);
  mouth.scale.set(1, 0.001, 0.25);
  mouth.visible = false; // shown only while it opens (a closed one drew a hairline over the smile)
  const tongue = new T.Mesh(geo.sphere(0.14, 12, 8), basic(0xff7a8a)); // inside the mouth, along its lower lip
  tongue.position.set(0, -0.125, 0.17);
  tongue.scale.set(1, 0.62, 0.75);
  mouth.add(tongue);
  face.add(smile, mouth);
  // a ring that slides down the wall when it swallows ("gulp")
  const bulge = mesh(geo.torus(1, 0.07, Math.PI * 2, 8, 36), c, { outline: 0.02 }); // radius set per height (wallR)
  bulge.rotation.x = Math.PI / 2;
  bulge.visible = false;
  body.add(bulge);
  g.userData = { color, style, dims: S, phys: null, physDims: { r: S.inner, floor: S.floor }, wallR, mouthY, count: 0, items: [], eyes, whites, glass, body, face, smile, mouth, bulge, open: 0, forceOpen: null };
  return g;
}

// ---------------- items ----------------
const BALL = { shape: 'ball', r: 0.44, bounce: 0.62 };
// Blender models for the items (tinted to the item's colour). [kind, scale, options, extra rotation].
// PHYS: the simple solid each one tumbles and piles up as.
const PROP = {
  ball: ['prop_m_toyball', 1, { hide: ['dots'], face: false }],
  beachball: ['prop_m_beachball', 1, {}, [0.35, 0, 0]],
  smiley: ['prop_m_toyball', 1, { hide: ['band', 'dots', 'star'] }],
  pompom: ['prop_m_pompom', 1.02, {}],
  dotty: ['prop_m_toyball', 1, { hide: ['band', 'star'], face: false }],
  star: ['prop_m_puffstar', 1.0, {}],
  apple: ['prop_m_apple', 0.9, {}],
  blueberry: ['prop_m_blueberry', 0.98, {}],
  banana: ['prop_m_banana', 0.95, {}, [0, 0, -0.1]],
  pear: ['prop_m_pear', 0.92, {}],
  grapes: ['prop_m_grapes', 0.95, {}],
  block: ['prop_m_block', 1.0, {}, [0, 0.35, 0]],
  crayon: ['prop_m_crayon', 1.0, {}, [0, 0, 0.1]],
  paintpot: ['prop_m_paintpot', 1.0, {}],
  car: ['prop_m_car', 1.0, {}, [0, -0.25, 0]],
  brush: ['prop_m_brush', 0.95, {}, [0, 0, -1.42]],
  button: ['prop_m_button', 1.0, {}],
};
const PHYS = {
  ball: BALL, beachball: { ...BALL, bounce: 0.7 }, smiley: { ...BALL, bounce: 0.6 }, pompom: { shape: 'ball', r: 0.45, bounce: 0.25, friction: 1 },
  dotty: BALL, star: { shape: 'ball', r: 0.42, bounce: 0.5 },
  apple: { shape: 'ball', r: 0.42, bounce: 0.38 }, blueberry: { shape: 'ball', r: 0.42, bounce: 0.45 }, banana: { shape: 'ball', r: 0.4, bounce: 0.3 },
  pear: { shape: 'ball', r: 0.44, bounce: 0.3 }, grapes: { shape: 'ball', r: 0.4, bounce: 0.25, friction: 1 },
  block: { shape: 'box', size: new T.Vector3(0.82, 0.82, 0.82), bounce: 0.3, friction: 0.9 },
  crayon: { shape: 'box', size: new T.Vector3(1.2, 0.38, 0.38), bounce: 0.25, friction: 0.8 },
  paintpot: { shape: 'box', size: new T.Vector3(0.8, 0.6, 0.8), bounce: 0.2, friction: 0.9 },
  car: { shape: 'box', size: new T.Vector3(1.0, 0.62, 0.7), bounce: 0.25, friction: 0.9 },
  brush: { shape: 'box', size: new T.Vector3(1.2, 0.34, 0.24), bounce: 0.25 },
  button: { shape: 'box', size: new T.Vector3(0.92, 0.92, 0.2), bounce: 0.4, friction: 0.7 },
};

// An item: outer group (dragged / simulated, carries userData.color) with an inner body that idles / flips.
export function makeItem(color, theme) {
  const g = new T.Group();
  const b = new T.Group();
  g.add(b);
  const [kind, scale, opts, rot] = PROP[theme];
  const pm = prop(kind, { tint: COL[color], gloss: false, ...opts });
  pm.scale.setScalar(scale);
  if (rot) pm.rotation.set(...rot);
  b.add(pm);
  g.userData = { color, theme, body: b, phys: PHYS[theme] };
  return g;
}
