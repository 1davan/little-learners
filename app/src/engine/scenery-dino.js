// Dino Island (world 'dino'): warm, leafy and soft. A friendly volcano puffs far away behind round green hills; tree
// ferns, cycads, giant leaves and mossy boulders stand round the sides, and a warm pool steams at the back.
//   level 0: bright morning · 1: golden afternoon · 2: blue evening with fireflies, the volcano's mouth glowing
// The stage (x -6..6, z -2..4) stays clear. All models are layers of prop_dinoland (tools/blender/creatures).
import * as T from '../three.js';
import { blobShadow, basic } from './toon.js';
import { paintGround, paintPool } from './scenery-paint.js';
import { world, place, scMesh, scInstances, glow, makeSun, makeMoon, addStars, addHills, addCopse, addGrass, addFlowers, addClouds, addFireflies, makeButterfly, finishWorld } from './scenery.js';

const KIND = 'prop_dinoland';
const layer = (name, o = {}) => scMesh(KIND, name === 'rock' ? KIND : name, { ink: 0.02, ...o });

// A tree fern, 5 tall: the fronds sway on their own pivot (userData.top).
// line: false leaves out the ink line (for the ones further back: half the drawing)
export function makeTreeFern(s = 1, leaf = 0x5fae5a, line = true) {
  const g = new T.Group(), top = new T.Group();
  top.position.y = 3.86; top.add(layer('crown', { tint: leaf, ink: line ? 0.02 : 0 }));
  g.add(layer('trunk', { ink: line ? 0.013 : 0 }), top, blobShadow(0.9));
  g.scale.setScalar(s);
  g.userData.top = top;
  return g;
}
export function makeCycad(s = 1, leaf = 0x4f9f72) {
  const g = new T.Group();
  g.add(layer('cycad', { ink: 0.014 }), layer('cycadleaf', { tint: leaf, ink: 0.016 }), blobShadow(0.9));
  g.scale.setScalar(s);
  return g;
}
export function makeGiantLeaves(s = 1, leaf = 0x57ab62) {
  const g = new T.Group();
  g.add(layer('bigleaf', { tint: leaf }), blobShadow(1.2));
  g.scale.setScalar(s);
  return g;
}
export function makeFern(s = 1, leaf = 0x6fb85c) {
  const g = new T.Group();
  g.add(layer('fern', { tint: leaf, ink: 0.015 }));
  g.scale.setScalar(s);
  return g;
}
export function makeMossRock(s = 1, moss = 0x8cc05c, stone = 0xffffff) {
  const g = new T.Group();
  g.add(layer('rock', { tint: stone }), layer('moss', { tint: moss, ink: 0.016 }), blobShadow(1.3));
  g.scale.setScalar(s);
  return g;
}
// The volcano, 6 tall and 11 wide, with a wisp of smoke: soft balls that swell out of its mouth, lean with the breeze
// and shrink away (one draw call). lit: its mouth glows. userData.anim(dt, t) moves the smoke.
export function makeVolcano({ green = 0x86c063, rock = 0xffffff, smoke = 0xffffff, lit = false, puffs = 6, size = 1, ink = 0.03 } = {}) {
  const g = new T.Group();
  g.add(layer('volcano', { tint: rock, ink }), layer('foothill', { tint: green, ink }), layer('lava', { ink: ink * 0.7, glow: lit, tint: lit ? 0xffe0b0 : 0xffffff }));
  const src = layer('puff', { ink: 0 });
  const im = new T.InstancedMesh(src.geometry, basic(smoke, { fog: false, transparent: true, opacity: 0.9 }), puffs);
  im.frustumCulled = false;
  const m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(), up = new T.Vector3(0, 0, 1);
  const tick = (t) => {
    for (let i = 0; i < puffs; i++) {
      const k = (t * 0.055 + i / puffs) % 1, e = 1 - (1 - k) ** 1.6;
      const size = (0.45 + 1.05 * e) * Math.min(1, k * 7) * (1 - Math.max(0, (k - 0.55) / 0.45) ** 1.5);
      p.set(1.7 * k * k + Math.sin(k * 7 + i) * 0.16, 5.6 + e * 3.3, 0);
      q.setFromAxisAngle(up, i * 1.3 + k * 0.6);
      im.setMatrixAt(i, m.compose(p, q, s.setScalar(Math.max(0.001, size))));
    }
    im.instanceMatrix.needsUpdate = true;
  };
  tick(0);
  g.add(im);
  if (lit) {
    const a = glow(0xffa040, 6.5, 0.55), b = glow(0xffd080, 3, 0.5);
    a.position.set(0, 6.0, 0.9); b.position.set(0, 5.9, 1.2); g.add(a, b);
    g.userData.glow = a;
  }
  g.scale.setScalar(size);
  g.userData.anim = (dt, t) => { tick(t); if (lit) g.userData.glow.material.opacity = 0.5 + Math.sin(t * 1.3) * 0.08; };
  return g;
}

const LOOKS = [
  { grass: { base: 0xa9cf72, light: 0xc6e08c, shade: 0x86b85f, far: 0x9cc977 },
    hills: { near: [0x7fbb63, 0xa4d381, 0x5fa05a], mid: [0x85bf90, 0xa6d4a8, 0x6aa884], far: [0x9ccac6, 0xb9ded8, 0x86b8bc], haze: 0xe2f1de }, copse: [0x5fa45c, 0x77b567],
    leaf: 0x5cab58, leaf2: 0x74b85a, cycad: 0x4c9f74, big: 0x55aa66, fern: 0x6cb557, moss: 0x93c55e, stone: 0xffffff, tuft: 0x79b356,
    pool: { shallow: 0xa8e6dc, deep: 0x55bccb, bank: 0xb7d189 }, steam: 0.5, volcano: { green: 0x86bf70, rock: 0xffffff, smoke: 0xffffff }, bloom: [0xf59ab0, 0xfff4e0] },
  { grass: { base: 0xc3cc72, light: 0xe6de8c, shade: 0x9fb45c, far: 0xd2c070 },
    hills: { near: [0xa3b55c, 0xd3cc78, 0x7f9c54], mid: [0xc4b468, 0xe8d08c, 0x9fa062], far: [0xd9b7a4, 0xf0d2b8, 0xbd9ea0], haze: 0xfdeac2 }, copse: [0x8fa552, 0xc2ae52],
    leaf: 0x79a94e, leaf2: 0xa3b550, cycad: 0x5f9a66, big: 0x74a854, fern: 0x9cb84e, moss: 0xb4bf58, stone: 0xfff0dc, tuft: 0x98ab4c,
    pool: { shallow: 0xbfe0c8, deep: 0x6db3b6, bank: 0xccbb6c }, steam: 0.45, volcano: { green: 0xa6b25e, rock: 0xffe4d4, smoke: 0xfff2dc }, bloom: [0xf08a5a, 0xffe09a] },
  { grass: { base: 0x5f93a0, light: 0x78aab0, shade: 0x4b7c90, far: 0x4f8098, shadow: 0x8fa4cc },
    hills: { near: [0x44768a, 0x5a8e9c, 0x36647c], mid: [0x41708f, 0x5584a0, 0x365f80], far: [0x4f80a6, 0x6293b4, 0x427098], haze: 0x5f92b0 }, copse: [0x3f7580, 0x4a828a],
    leaf: 0x4b9484, leaf2: 0x569c86, cycad: 0x458c90, big: 0x4c9a8c, fern: 0x529c86, moss: 0x5ea08c, stone: 0xa9b4d8, tuft: 0x4d8a8c,
    pool: { shallow: 0x8fd8d8, deep: 0x3f8fb4, bank: 0x5f93a0 }, steam: 0.34, volcano: { green: 0x4a8088, rock: 0xa89cc4, smoke: 0xa9bfe0, lit: true }, bloom: [0xc98fd0, 0xd6d8f4] },
];

// Far or low things whose shadow nobody would see: leaving them out of the shadow pass saves drawing them twice.
const quiet = (g) => { g.traverse((o) => { o.userData.flat = true; o.castShadow = false; }); return g; };

export function dinoLook(level) {
  const L = LOOKS[level], g = world(), night = level === 2;
  g.add(paintGround('grass', L.grass));
  const ridge = addHills(g, L.hills, { near: [[-23, 13, 2.9], [24, 12, 2.7]], mid: [[-6, 15, 2.6], [34, 13, 3.0], [-38, 12, 2.8]], far: [[-26, 15, 3.4], [44, 14, 3.4]], detail: 0.5 });
  quiet(addCopse(g, ridge.near, [[-24, 0.78, 0.55], [-22.4, 0.7, 0.42], [21, 0.76, 0.5], [22.6, 0.84, 0.42]], ...L.copse));
  // the volcano, behind the middle ridge
  const vol = place(g, quiet(makeVolcano({ ...L.volcano, size: 1.18, ink: 0.034 })), 8.6, 0, -28.5, 0.1);
  g.userData.anim.push(vol.userData.anim);
  // tree ferns: a pair each side, tall outside, small inside
  const ferns = [[-9.9, -4.6, 1.05, L.leaf], [-13.2, -8.4, 1.25, L.leaf2], [10.6, -5.4, 1.1, L.leaf], [14.2, -9.6, 1.3, L.leaf2]].map(([x, z, s, c], i) => place(g, makeTreeFern(s, c, i % 2 === 0), x, 0, z, i * 1.3));
  const tops = ferns.map((f) => f.userData.top);
  g.userData.anim.push((dt, t) => tops.forEach((o, i) => { o.rotation.x = Math.sin(t * 0.9 + i * 1.9) * 0.022; o.rotation.z = Math.sin(t * 0.7 + i * 2.6) * 0.03; }));
  place(g, makeCycad(1.0, L.cycad), -7.6, 0, -6.4, 0.3);
  place(g, quiet(makeCycad(0.85, L.cycad)), 8.6, 0, -8.6, 1.1);
  place(g, makeGiantLeaves(1.0, L.big), -12.0, 0, -2.4, 0.35);
  place(g, makeGiantLeaves(0.95, L.big), 12.9, 0, -3.4, -0.35);
  // mossy boulders, sunk a little into the grass
  const rocks = [[-9.0, -2.9, 0.62, 0.5], [8.9, -3.6, 0.72, 2.2], [10.3, -2.9, 0.42, 4.0], [-3.4, -10.6, 0.55, 1.2]];
  // stones round the warm pool
  const PX = 3.6, PZ = -9.2;
  for (const [a, s] of [[0.2, 0.3], [0.75, 0.42], [1.25, 0.27], [2.0, 0.36], [2.6, 0.48], [3.15, 0.3], [3.9, 0.4], [4.6, 0.32], [5.4, 0.44], [5.95, 0.28]]) rocks.push([PX + Math.cos(a) * 3.55, PZ + Math.sin(a) * 1.75, s, a * 2]);
  const at = rocks.map(([x, z, s, ry]) => ({ x, y: -0.05 * s, z, ry, s }));
  g.add(scInstances(KIND, KIND, at.slice(0, 3), { tint: L.stone, ink: 0.022 }), quiet(scInstances(KIND, KIND, at.slice(3), { tint: L.stone, ink: 0.022 })), quiet(scInstances(KIND, 'moss', at, { tint: L.moss, ink: 0 })));
  const water = paintPool(7, 3.6, L.pool); water.position.set(PX, 0.02, PZ); g.add(water);
  g.userData.anim.push((dt, t) => water.userData.tick(t));
  addSteam(g, PX, PZ, L.steam);
  // ground ferns in drifts, and a few low flowers
  const fern = [[-10.9, -3.4, 0.9], [-8.3, -4.3, 0.7], [-14.6, -5.6, 1.1], [-5.8, -8.2, 0.75], [9.6, -4.6, 0.75], [11.9, -4.6, 0.95], [7.6, -10.6, 0.8], [15.6, -6.4, 1.1], [-0.6, -11.2, 0.7]].map(([x, z, s], i) => ({ x, y: 0, z, s, ry: i * 1.7 }));
  g.add(quiet(scInstances(KIND, 'fern', fern, { tint: L.fern, ink: 0 })));
  addFlowers(g, -7.0, -4.7, 3, L.bloom, 0.7); addFlowers(g, 7.6, -5.0, 3, L.bloom, 0.7);
  quiet(addGrass(g, L.tuft, [[-11.6, -5.4, 2, 9], [12.2, -6.6, 2, 9], [-2.4, -9.6, 1.4, 5], [-13.4, 0.4, 1.2, 5], [13.4, 0.2, 1.2, 5]]));
  if (level === 0) {
    addClouds(g, [[-7.5, 11.6, -26, 0.9], [2.4, 11.0, -29, 1.05], [21, 10.6, -24, 0.9]]);
    g.add(makeSun(-22, 10.6, -44));
    g.add(makeButterfly(0xf5b05a, -8.6, 3.2, -5));
  } else if (level === 1) {
    addClouds(g, [[-16, 11, -26, 1], [-1, 12, -28, 1.1], [23, 11, -26, 0.85]], 0xffecd0);
    g.add(makeSun(-20, 8.2, -46, 0xffcd72, { halo: 0xffcf8a, haloSize: 19, size: 1.25 }));
    g.add(makeButterfly(0xf0785a, -8.6, 3.2, -5));
  } else {
    addStars(g, 48);
    g.add(makeMoon(-20.5, 10.4, -46, 0.95));
    addClouds(g, [[-3, 12.2, -28, 1], [20, 12.6, -28, 0.9]], 0x6f93c2);
    addFireflies(g, 26, 0xfff27a, { x: 14, y: [0.7, 3.8], z: [-9.5, -3] });
  }
  g.children.forEach((c) => { if (c.userData.flower || c.userData.wl) quiet(c); });
  quiet(ferns[1]); quiet(ferns[3]); // the two at the back stand on their soft ground shadow alone
  return finishWorld(g);
}

// Warm air over the pool: a few soft sprites that rise and melt away.
function addSteam(g, x, z, amount) {
  const list = Array.from({ length: 5 }, (_, i) => { const s = glow(0xffffff, 1.6, 0); s.material.blending = T.NormalBlending; g.add(s); return { s, ph: i / 5, dx: (i - 2) * 1.05 }; });
  g.userData.anim.push((dt, t) => list.forEach(({ s, ph, dx }, i) => {
    const k = (t * 0.1 + ph) % 1;
    s.position.set(x + dx + Math.sin(t * 0.5 + i * 2) * 0.25, 0.4 + k * 2.1, z + 0.2);
    s.scale.set(1.5 + k * 1.3, 1.3 + k * 1.5, 1);
    s.material.opacity = amount * Math.sin(k * Math.PI);
  }));
}
