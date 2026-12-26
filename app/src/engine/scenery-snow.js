// Snow Island (world 'snow'): soft snow shaded blue and violet, rounded white mountains, snowy pines, an igloo with a
// lamp by its door, chunks of ice round a frozen pond, and gently falling snow.
//   level 0: sunny snow · 1: pink sunset, the lamps lit · 2: night, northern lights rippling over the mountains
// The stage (x -6..6, z -2..4) stays clear. All models are layers of prop_snowland (tools/blender/creatures).
import * as T from '../three.js';
import { blobShadow } from './toon.js';
import { paintGround, paintPool } from './scenery-paint.js';
import { world, place, scMesh, scInstances, glow, natPart, makeSun, makeMoon, addStars, addHills, addCopse, addClouds, addSnowfall, finishWorld } from './scenery.js';

const KIND = 'prop_snowland';
const layer = (name, o = {}) => scMesh(KIND, name === 'igloo' ? KIND : name, { ink: 0.02, ...o });
const WARM = 0xffcf86;

// lit: 0 = by day (a cool shady doorway), 1 = lamplight inside
export function makeIgloo(s = 1, { snow = 0xffffff, joint = 0xffffff, lit = 0 } = {}) {
  const g = new T.Group();
  g.add(layer('igloo', { tint: snow }), layer('joints', { tint: joint, ink: 0.012 }), layer('doorway', { tint: lit ? WARM : 0x7683c6, glow: true, ink: 0 }), blobShadow(3));
  if (lit) { const gl = glow(0xffb85c, 2.6, 0.5 * lit); gl.position.set(0, 0.62, 3.75); g.add(gl); }
  g.scale.setScalar(s);
  return g;
}
export function makeSnowLamp(s = 1, { snow = 0xffffff, lit = 0 } = {}) {
  const g = new T.Group();
  g.add(layer('lamp', { tint: snow, ink: 0.016 }), layer('lampglass', { tint: lit ? 0xffd27a : 0xe9eefc, glow: true, ink: 0 }), blobShadow(0.5));
  if (lit) {
    const a = glow(0xff9430, 2.7, 0.55 * lit), b = glow(0xffc870, 0.9, 0.6 * lit);
    a.position.set(0.66, 1.88, 0.1); b.position.set(0.66, 1.88, 0.2); g.add(a, b);
    g.userData.glow = a;
    // and its warm pool of light on the snow
    const pool = glow(0xff9f45, 1, 0.4 * lit), flat = new T.Mesh(new T.PlaneGeometry(4.6, 3.2), new T.MeshBasicMaterial({ map: pool.material.map, color: 0xffa650, transparent: true, opacity: 0.42 * lit, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
    flat.rotation.x = -Math.PI / 2; flat.position.set(0.66, 0.05, 0.5); flat.userData.noPoke = true; g.add(flat);
  }
  g.scale.setScalar(s);
  return g;
}
export function makeIce(s = 1, tint = 0xffffff) {
  const g = new T.Group();
  g.add(layer('ice', { tint }), blobShadow(0.9));
  g.scale.setScalar(s);
  return g;
}
// A pine with its snow in the look's own snow colour.
export function makeSnowPine(s = 1, { pine = 0xffffff, snow = 0xf1f5ff } = {}) {
  const t = new T.Group();
  const body = natPart('prop_scene_pine', 'skin', { tint: pine, outline: 0.03 });
  t.add(body, natPart('prop_scene_pine', 'snow', { tint: snow, outline: 0.02 }), blobShadow(1));
  t.scale.setScalar(s);
  t.userData.top = body; // games that ask for a calm backdrop find the trees by this
  return t;
}

// The northern lights: two long curtains of light far behind the mountains, folding slowly. One small shader.
export function makeAurora() {
  const g = new T.Group(), mats = [];
  for (const [y, h, z, ph, a, b, k] of [[7.4, 10.5, -58, 0, 0x3df58a, 0x5f7cf0, 0.7], [11.6, 8.5, -60, 2.4, 0xf478cf, 0x7a6cf2, 0.45]]) {
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uPh: { value: ph }, uA: { value: new T.Color(a) }, uB: { value: new T.Color(b) }, uK: { value: k } },
      vertexShader: `uniform float uT, uPh; varying vec2 vP;
void main() {
  vP = uv; vec3 p = position;
  p.y += sin(p.x * 0.085 + uT * 0.16 + uPh) * 2.1 + sin(p.x * 0.19 - uT * 0.11 + uPh * 2.0) * 0.8;
  p.x += uv.y * 3.0 * sin(p.x * 0.07 + uT * 0.1 + uPh);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`,
      fragmentShader: `uniform float uT, uPh, uK; uniform vec3 uA, uB; varying vec2 vP;
void main() {
  float x = vP.x * 60.0;
  float folds = 0.62 + 0.2 * sin(x * 0.55 + uT * 0.35 + uPh) + 0.18 * sin(x * 1.35 - uT * 0.5 + uPh * 3.0);
  float up = smoothstep(0.0, 0.16, vP.y) * pow(1.0 - vP.y, 1.35);
  float ends = smoothstep(0.0, 0.22, vP.x) * smoothstep(1.0, 0.78, vP.x);
  float swell = 0.8 + 0.2 * sin(uT * 0.22 + vP.x * 5.0 + uPh);
  gl_FragColor = vec4(mix(uA, uB, smoothstep(0.1, 0.75, vP.y)), folds * up * ends * swell * uK * 1.7);
  #include <colorspace_fragment>
}` });
    const c = new T.Mesh(new T.PlaneGeometry(96, h, 72, 6), m);
    c.position.set(0, y + h / 2, z); c.frustumCulled = false; c.userData.noPoke = true; c.renderOrder = -1;
    g.add(c); mats.push(m);
  }
  g.userData.anim = (dt, t) => { for (const m of mats) m.uniforms.uT.value = t; };
  return g;
}

const LOOKS = [
  { ground: { base: 0xe0e8f8, light: 0xf6f9ff, shade: 0xc2cdee, far: 0xcdd9f3, shadow: 0x9fafe0 }, lit: 0,
    hills: { near: [0xd5e0f6, 0xf3f7ff, 0xaebeea], mid: [0xc3d1f0, 0xe2ebfb, 0xa2b3e4], far: [0xb8caec, 0xd2dff6, 0xa0b4e2], haze: 0xe2ebfb },
    snow: 0xf6f9ff, pine: 0xf2ffff, peak: 0xffffff, ice: 0xffffff, pond: { shallow: 0xcdeefb, deep: 0x8ecbec, bank: 0xf4f8ff } },
  { ground: { base: 0xf0d6e4, light: 0xfdeae8, shade: 0xccb2e0, far: 0xe3bcd8, shadow: 0xb294d6 }, lit: 0.75,
    hills: { near: [0xe9c6de, 0xfde2e2, 0xba9cdc], mid: [0xdcb2d8, 0xf6d0da, 0xaa8fd4], far: [0xd8b0d8, 0xf0c8d6, 0xb298d8], haze: 0xf8d3da },
    snow: 0xffecee, pine: 0xe6d8e8, peak: 0xffd8e6, ice: 0xf2dcfa, pond: { shallow: 0xe6d8f6, deep: 0xb3aee6, bank: 0xfbe8ec } },
  { ground: { base: 0x8d9fd6, light: 0xa6b6e4, shade: 0x7284c6, far: 0x6b80c2, shadow: 0x8a94d0 }, lit: 1,
    hills: { near: [0x7a8fcd, 0x9aacdf, 0x5f75ba], mid: [0x6780c2, 0x8299d4, 0x5169b0], far: [0x5f7ac0, 0x7790cf, 0x4d66b0], haze: 0x7390cc },
    snow: 0xbccaf4, pine: 0x9fb4d8, peak: 0x98a8e4, ice: 0xb4c4f2, pond: { shallow: 0x9fd0ee, deep: 0x5c8cd0, bank: 0xa9b9e6 } },
];

// (a drift lying on the snow needs no thrown shadow)
const quiet = (g) => { g.traverse((o) => { o.userData.flat = true; o.castShadow = false; }); return g; };

export function snowLook(level) {
  const L = LOOKS[level], g = world(), night = level === 2;
  g.add(paintGround('snow', L.ground));
  const ridge = addHills(g, L.hills, { near: [[-22, 12, 2.6], [23, 12, 2.9]], mid: [[-4, 17, 2.6], [34, 14, 2.8], [-38, 12, 2.6]], far: [[-30, 14, 2.8], [40, 14, 2.8]], detail: 0.5 });
  quiet(addCopse(g, ridge.near, [[-21, 0.78, 0.5], [-19.4, 0.7, 0.38], [16.4, 0.74, 0.42], [18, 0.84, 0.52], [21, 0.76, 0.42]], 0xffffff, 0xffffff, 'prop_scene_pine'));
  quiet(addCopse(g, ridge.mid, [[-2.6, 0.84, 0.46], [-1.0, 0.78, 0.38]], 0xffffff, 0xffffff, 'prop_scene_pine'));
  // rounded mountains on the skyline, low behind the middle so heads keep calm hills behind them
  const peaks = [[-17.5, -34, 1.2, 0.3], [-8.6, -36, 0.85, 2.1], [11.5, -35, 1.05, 1.1], [23.5, -34, 1.4, 4.0]].map(([x, z, s, ry]) => ({ x, y: 0, z, s, ry }));
  g.add(quiet(scInstances(KIND, 'peak', peaks, { tint: L.peak, ink: 0.03 })), quiet(scInstances(KIND, 'peaksnow', peaks, { tint: L.snow, ink: 0.022 })));
  // the igloo at the left, its lamp beside the door
  place(g, makeIgloo(1.2, { snow: L.snow, joint: L.peak, lit: L.lit }), -11.9, 0, -9.6, 0.3);
  const lamps = [place(g, makeSnowLamp(1.15, { snow: L.snow, lit: L.lit }), -6.35, 0, -5.0), place(g, makeSnowLamp(1.05, { snow: L.snow, lit: L.lit }), 9.2, 0, -4.7, Math.PI)];
  if (L.lit) g.userData.anim.push((dt, t) => lamps.forEach((l, i) => { l.userData.glow.material.opacity = L.lit * (0.55 + Math.sin(t * 2.1 + i * 2) * 0.05); }));
  // the frozen pond, with ice standing at its back and flat plates round its edge
  const PX = 4.6, PZ = -9.0;
  const ice = paintPool(7.6, 3.7, { ...L.pond, ice: true }); ice.position.set(PX, 0.02, PZ); g.add(ice);
  place(g, makeIce(1.15, L.ice), PX + 3.9, 0, PZ - 0.9, -0.3);
  place(g, makeIce(0.75, L.ice), PX - 3.6, 0, PZ - 1.1, 0.7);
  g.add(quiet(scInstances(KIND, 'slab', [[PX - 2.7, PZ + 1.3, 0.62, 0.4], [PX + 2.9, PZ + 1.35, 0.75, 1.9], [PX + 0.4, PZ - 1.75, 0.6, 3.2]].map(([x, z, s, ry]) => ({ x, y: 0, z, s, ry })), { tint: L.ice, ink: 0.02 })));
  // pines at the sides and soft drifts at their feet
  for (const [x, z, s, ry] of [[-16.4, -11.6, 1.4, 0], [-8.0, -14.6, 0.95, 1], [12.6, -5.2, 1.18, 2], [15.4, -8.8, 1.4, 3], [10.8, -10.6, 0.85, 4], [-4.2, -13.2, 0.7, 5]]) place(g, makeSnowPine(s, { pine: L.pine, snow: L.snow }), x, 0, z, ry);
  g.add(quiet(scInstances(KIND, 'drift', [[-10.4, -3.2, 0.9, 0.2], [11.0, -3.2, 1.05, 2.9], [14.4, -4.2, 1.3, 0.3], [-14.6, -2.2, 1.1, 3.3], [-0.6, -12.2, 0.95, 0.1], [9.4, -12.4, 1.2, 3.0]].map(([x, z, s, ry]) => ({ x, y: 0, z, s, ry })), { tint: L.snow, ink: 0.018 })));
  if (level === 0) {
    addClouds(g, [[-16, 11, -26, 1], [-3, 12, -28, 1.15], [8.6, 11.8, -27, 0.85]], 0xf6f9ff);
    g.add(makeSun(19.2, 12.0, -44, 0xfff1a8));
    addSnowfall(g, 60);
  } else if (level === 1) {
    addClouds(g, [[-17, 11.4, -26, 1], [16, 11.8, -26, 0.95]], 0xffdbe2);
    g.add(makeSun(3.5, 7.4, -47, 0xffbe78, { halo: 0xffa892, haloSize: 22, size: 1.3 }));
    addSnowfall(g, 60);
  } else {
    addStars(g, 60, { y: [14, 42] });
    const au = makeAurora(); g.add(au); g.userData.anim.push(au.userData.anim);
    g.add(makeMoon(-20.2, 14.0, -44, 0.85));
    addSnowfall(g, 70);
  }
  return finishWorld(g);
}
