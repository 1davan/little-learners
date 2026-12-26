// World map: the overview the app opens on. Seven toy islands in a calm sea under a soft curved horizon, one per world,
// joined by stepping stones in play order. Each has its landmark (a flower meadow, a palm beach, the red barn, a cosy
// house, a tower crane, a volcano among ferns, an igloo among pines), a friend who lives there, and a little sign with its name.
// Tap an island (or its sign): the camera flies down to it and that world's page opens. The island button (top left)
// on a world page comes back here. Level 1/2/3 changes the map's look too: sunny day · golden sunset · starry night,
// and each island wears its own world's level look (autumn meadow, snowy meadow, harvest farm...).
// Every landmark and island is a Blender model (tools/blender/creatures/prop_map_island, prop_house, prop_crane, prop_dinoland, prop_snowland, plus
// the shared scenery props).
import * as T from './three.js';
import { scene, onFrame, camera, getLook, setSky, setCamera, project } from './engine/stage.js';
import { scope, Ease } from './engine/tween.js';
import { input } from './engine/input.js';
import { speech } from './engine/speech.js';
import { sfx, setAmbience } from './engine/audio.js';
import { store } from './engine/store.js';
import { mesh, geo, toonUnique, disposeTree } from './engine/toon.js';
import { makePip, makeAnimal, hop, dance, breathe } from './engine/actors.js';
import { bakeStill } from './engine/bake.js';
import {
  makeTree, makeFlower, makePalm, makeBarn, makeSilo, makeHay, makeSunflower, makeStarfish, makePumpkin, makeSnowman,
  makeCloud, makeSun, makeMoon, scProp, scInstances, glow, addStars, driftClouds, lite,
} from './engine/scenery.js';
import { makeVolcano, makeTreeFern, makeFern, makeCycad } from './engine/scenery-dino.js';
import { makeIgloo, makeSnowLamp, makeSnowPine, makeIce } from './engine/scenery-snow.js';
import { theme } from './engine/theme.js';
import { physics } from './engine/physics.js';
import { setLevelHandler, setUiWorld, renderShelf, renderPages, nextWash } from './engine/ui.js';
import { WORLDS } from './lessons/meta.js';
import { makeBrick } from './lessons/bricks-pieces.js';
import { makeBeachBall, makeCrab } from './engine/beach.js';
const ARRIVE = { meadow: 'The meadow!', beach: 'The beach!', farm: 'The farm!', dressup: 'Home!', build: 'The building site!', dino: 'Dino Island!', snow: 'Snow Island!' };

let greeted = false;
const CAM = { pos: new T.Vector3(0, 14.2, 20.4), look: new T.Vector3(0, 0.6, -1.2) };
// island centres (x, z) and radius, in play order: the path weaves from the back left to the back right, four islands at
// the back and three in front of the gaps between them, so nobody's landmark hides a neighbour
const SPOTS = [[-14.6, -7.8, 3.2], [-8.4, 2.7, 3.2], [-5.2, -8.8, 3.2], [0, 2.7, 3.2], [5.2, -8.8, 3.2], [8.4, 2.7, 3.2], [14.6, -7.8, 3.2]];
const HALF_W = 17.4; // half the width that must fit on screen at the middle of the map (the camera backs off on narrow screens)
const OVAL = 0.86; // the island model is a little oval (z radius = 0.86 x)
const RISE = 0.85; // island top above the water
const LAND_K = 1.3; // the landmarks are drawn for a smaller island; this is how much bigger they stand
// The sea is a huge disc whose far edge is the horizon: it curves gently, like a toy globe.
const SEA_R = 46, SEA_Z = 26.5;
// who lives on each island: [maker, x, z, scale, turn]
const FRIENDS = {
  meadow: [() => makeAnimal('bunny'), 0.25, 1.35, 0.5, 0.1], beach: [() => makeCrab(), 0.35, 1.3, 0.5, 0], farm: [() => makeAnimal('cow'), 0.95, 1.3, 0.5, -0.15],
  dressup: [() => makeAnimal('cat'), 1.15, 1.2, 0.46, -0.2], build: [() => makeAnimal('bear'), 0.1, 1.25, 0.46, 0.1],
  dino: [() => makeAnimal('longneck'), 0.95, 1.45, 0.46, -0.25], snow: [() => makeAnimal('penguin'), 1.05, 1.45, 0.46, -0.2],
};
// island cap colour per world and level
const TOP = {
  meadow: [0x8fdc6c, 0xe2c062, 0xf4f8ff], beach: [0xf6dc9b, 0xf6d49b, 0xd8c8a8], farm: [0x9bd45a, 0xe0c45e, 0x8fcc5a],
  dressup: [0xa6e07a, 0xa6e07a, 0x8fc86a], build: [0xf3d79a, 0xe8c48e, 0xb8ad9e],
  dino: [0xa9d268, 0xcfcb62, 0x7fb596], snow: [0xe6edff, 0xffe2ee, 0xc4d0f8],
};
// deep water, the shallows round the islands, the far haze, wave marks
const SEA = [['#3fb4e6', '#8fe3ee', '#9fdcf4', '#e6fbff'], ['#8a8fd6', '#f7b3c0', '#ffc9a8', '#ffe9dc'], ['#22357f', '#3f62b8', '#3a4f9f', '#a9bdf5']];

// ---- landmarks: built around (0, 0, 0) = the island's top centre, front toward +z, about 5 x 4 units ----
function meadowLand(g, level) {
  const tint = [0x5cc45a, 0xf7953a, 0x5cc45a][level];
  const t = makeTree(0.6, tint, { snow: level === 2 }); t.position.set(-0.9, 0, -0.9); g.add(t);
  const t2 = makeTree(0.42, level === 1 ? 0xffc23a : 0x6fcf5a, { snow: level === 2 }); t2.position.set(1.4, 0, -1.2); g.add(t2);
  if (level === 2) { const s = makeSnowman(0.55); s.position.set(1.1, 0, 0.1); g.add(s); return; }
  const cols = level === 1 ? [0xff8a1f, 0xe8503a, 0xffc23a, 0xffffff] : [0xff6fa8, 0xffd23f, 0xffffff, 0xb197fc, 0xff5a5a];
  [[0.2, -0.2], [0.75, 0.25], [1.45, -0.15], [-0.4, 0.45], [1.9, 0.5], [0.3, 0.75], [-1.7, 0.15], [-2.1, -0.4], [1.0, -0.6]].forEach(([x, z], i) => {
    const f = makeFlower(cols[i % cols.length]); f.position.set(x, 0, z); f.rotation.y = i; f.scale.setScalar(0.9); g.add(f);
  });
  if (level === 1) { const p = makePumpkin(0.4); p.position.set(-1.6, 0, 0.6); g.add(p); }
}
function beachLand(g, level) {
  const palm = makePalm(0.42, 0.3, level === 1 ? 0x5fb84a : 0x3fbf5a); palm.position.set(0.6, 0, -0.4); g.add(palm);
  g.userData.palm = palm;
  const castle = scProp('prop_castle', { door: {}, flag: {}, roof: {}, shells: { ink: 0.014 } }, { ink: 0.024 });
  if (castle) { castle.scale.setScalar(0.44); castle.position.set(-0.95, 0, -0.4); castle.rotation.y = 0.3; g.add(castle); }
  const ball = makeBeachBall(0.3); ball.position.set(1.9, 0.3, 0.15); ball.rotation.set(0.4, 0.6, 0.2); g.add(ball);
  const st = makeStarfish(0xff8a5c, 0.22); st.position.set(0.1, 0.03, 0.45); st.rotation.y = 0.5; g.add(st);
}
function farmLand(g, level) {
  const barn = makeBarn(); barn.scale.setScalar(0.42); barn.position.set(-0.45, 0, -0.75); g.add(barn);
  const silo = makeSilo(); silo.scale.setScalar(0.42); silo.position.set(1.35, 0, -1.05); g.add(silo);
  const hay = makeHay(0.42); hay.position.set(1.7, 0, 0.1); hay.rotation.y = -0.5; g.add(hay);
  if (level === 1) [[-2.0, 0.3], [-1.6, 0.75]].forEach(([x, z], i) => { const p = makePumpkin(0.38 - i * 0.06); p.position.set(x, 0, z); g.add(p); });
  else { const f = makeSunflower(1.1); f.scale.setScalar(0.7); f.position.set(-2.0, 0, 0.0); g.add(f); }
}
function homeLand(g, level) {
  const night = level === 2;
  const house = scProp('prop_house', { trim: {}, glass: night ? { glow: true, tint: 0xffd68a } : {}, roof: {}, flowers: { ink: 0.014 } }, { ink: 0.026 });
  if (house) { house.scale.setScalar(0.55); house.position.set(-0.12, 0, -0.65); g.add(house); }
  if (night) for (const x of [-0.72, 0.48]) { const gl = glow(0xffd68a, 1.2, 0.55); gl.position.set(x, 0.8, 0.2); g.add(gl); }
  const t = makeTree(0.33, 0x5cc45a); t.position.set(-1.9, 0, -0.5); g.add(t);
  // a stepping-stone path to the door
  for (let i = 0; i < 3; i++) { const s = mesh(geo.cyl(0.17, 0.19, 0.05, 14), 0xe2d6c4, { outline: 0.012 }); s.position.set((i % 2 ? 0.08 : -0.08), 0.03, 0.35 + i * 0.36); g.add(s); }
  [[-1.2, 0.2, 0xff6fa8], [1.25, 0.2, 0xffd23f], [1.6, -0.1, 0xb197fc], [-1.55, -0.05, 0xffffff]].forEach(([x, z, c], i) => {
    const f = makeFlower(c); f.position.set(x, 0, z); f.rotation.y = i; f.scale.setScalar(0.8); g.add(f);
  });
}
function buildLand(g, level) {
  const crane = scProp('prop_crane', { metal: {}, glass: level === 2 ? { glow: true, tint: 0xffe39a } : {}, load: {} }, { ink: 0.03 });
  if (crane) {
    crane.scale.setScalar(0.5); crane.position.set(-0.9, 0, -0.85); g.add(crane);
    g.userData.crane = crane;
    if (level === 2) { const l = glow(0xff3a3a, 1.2, 0.8); l.position.set(-0.9, 3.72, -0.85); g.add(l); g.userData.lamp = l; }
  }
  const pile = scProp('prop_sandpile', { shells: {}, handle: {}, blade: {} }, { ink: 0.022 });
  if (pile) { pile.scale.setScalar(0.62); pile.position.set(1.45, 0, -0.6); g.add(pile); }
  const k = 0.3, cols = [0xff4f4f, 0x3f8cff, 0xffd23a, 0x4cc75a];
  [[0, 0], [0.62, 0], [0.31, 0.19]].forEach(([x, y], i) => {
    const b = makeBrick(cols[i], 0.55, k); b.rotation.set(-Math.PI / 2, 0, 0.1); // studs up, lying on the ground
    b.position.set(1.15 + x * 1.1, 0.08 + y * 0.6, 0.55 - y * 0.3); g.add(b);
  });
}
function dinoLand(g, level) {
  const leaf = [0x5cb058, 0x8fb04c, 0x4f9c80][level], fern = [0x72bd58, 0xa8bc50, 0x5aa886][level], night = level === 2;
  const vol = makeVolcano({ green: [0x86c063, 0xb0b85a, 0x5f9c84][level], rock: night ? 0xc4b4dc : 0xffffff, smoke: [0xffffff, 0xfff0de, 0xb4c4ea][level], lit: night, size: 1, puffs: 5, ink: 0.06 });
  vol.scale.set(0.28, 0.28, 0.28); vol.position.set(-0.35, -0.02, -0.8); g.add(vol); g.userData.anim = vol.userData.anim;
  const t = makeTreeFern(0.33, leaf); t.position.set(-1.9, 0, 0.1); g.add(t);
  const t2 = makeTreeFern(0.25, leaf); t2.position.set(1.8, 0, -0.1); t2.rotation.y = 1; g.add(t2);
  for (const [x, z, s] of [[-1.95, 0.55, 0.42], [1.95, 0.5, 0.36], [-0.35, 0.85, 0.3]]) { const f = makeFern(s, fern); f.position.set(x, 0, z); f.rotation.y = x * 2; g.add(f); }
  const c = makeCycad(0.36, [0x4c9f74, 0x6a9c5c, 0x458c90][level]); c.position.set(-1.05, 0, 0.5); g.add(c);
}
function snowLand(g, level) {
  const snow = [0xf4f7ff, 0xffe6ee, 0xc6d2f8][level], lit = [0, 0.8, 1][level];
  const ig = makeIgloo(0.5, { snow, joint: [0xffffff, 0xffd8e6, 0xb4c0ec][level], lit }); ig.position.set(-0.45, 0, -0.65); ig.rotation.y = 0.18; g.add(ig);
  const pine = [0xffffff, 0xe6d8e8, 0xb4c4e4][level];
  for (const [x, z, s] of [[-1.85, -0.85, 0.46], [1.25, -1.25, 0.56], [1.95, -0.55, 0.4]]) { const p = makeSnowPine(s, { pine, snow }); p.position.set(x, 0, z); g.add(p); }
  const lamp = makeSnowLamp(0.62, { snow, lit }); lamp.position.set(-2.05, 0, 0.35); g.add(lamp);
  const ice = makeIce(0.34, [0xffffff, 0xf2dcfa, 0xb4c4f2][level]); ice.position.set(2.0, 0, 0.1); g.add(ice);
}
const WASH = { meadow: '#d9f2c4', beach: '#fdebbd', farm: '#ffd9cc', dressup: '#ffe3d3', build: '#ffe6b0', dino: '#e2efb8', snow: '#e3f1ff' };
const LANDS = { meadow: meadowLand, beach: beachLand, farm: farmLand, dressup: homeLand, build: buildLand, dino: dinoLand, snow: snowLand };

const M = new T.Matrix4(), P = new T.Vector3(), K = new T.Vector3(), FLAT = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0)); // scratch

export class WorldMap {
  constructor(router, opts = {}) {
    this.router = router;
    this.opts = opts;
    this.root = new T.Group();
    this.s = scope();
    this.offs = [];
    this.anims = [];
    this.idle = 0;
    this.dead = false;
  }

  async start() {
    physics.clear();
    this.level = store.level();
    const lv = this.level;
    scene.add(this.root);
    setSky('map', lv);
    setAmbience('meadow');
    // back the camera off along its line of sight until the whole archipelago fits the screen's width
    const hHalf = Math.atan(Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    const dist = CAM.pos.distanceTo(CAM.look), k = Math.max(1, HALF_W / (Math.tan(hHalf) * dist));
    this.cam = CAM.pos.clone().sub(CAM.look).multiplyScalar(k).add(CAM.look);
    setCamera(this.cam, CAM.look);
    this.buildSea(lv);
    // the islands are small here, so they are drawn from the light models; all that stands still on them is one mesh
    const land = new T.Group(); this.root.add(land);
    lite(() => {
      this.islands = WORLDS.map((w, i) => this.buildIsland(w, i, lv, land));
      bakeStill(land);
      this.buildPaths();
      this.buildSky(lv);
    });
    // Pip bobs in a swim ring in the bay at the front (the sea hides the bottom half)
    const boat = new T.Group(); boat.position.set(4.1, 0, 6.2); this.root.add(boat);
    const ring = scProp('prop_ring', { white: {} }, { ink: 0.03 });
    if (ring) { ring.scale.setScalar(0.6); ring.position.y = 0.02; boat.add(ring); }
    this.boat = boat;
    this.pip = makePip(); this.pip.scale.setScalar(0.5); this.pip.userData.baseScale = 0.5;
    this.pip.position.set(0, -0.12, 0); this.pip.rotation.y = -0.2;
    boat.add(this.pip);
    input.addTap(this.pip, { radius: 0.9, offset: new T.Vector3(0, 0.5, 0), onTap: () => this.tapPip(), onRelease: true });
    this.makeLabels();
    this.offs.push(input.onAny(() => { this.idle = 0; }));
    this.offs.push(onFrame((dt, t) => this.tick(dt, t)));
    setUiWorld('map');
    setLevelHandler(() => { if (!this.dead && !this.picking) this.router.go('map', { relevel: true }); });
    renderShelf([]);
    renderPages(-1);

    // coming back from a world page: start low over that island and pull back to the whole map
    const from = this.opts.from && WORLDS.findIndex((w) => w.id === this.opts.from);
    if (from >= 0) {
      const [x, z] = SPOTS[from];
      camera.position.set(x * 0.9, 6, z + 8.5); getLook().set(x, 1.2, z);
      this.picking = true;
      this.s.tween(getLook(), { x: CAM.look.x, y: CAM.look.y, z: CAM.look.z }, 0.9, Ease.inOut);
      await this.s.tween(camera.position, { x: this.cam.x, y: this.cam.y, z: this.cam.z }, 0.9, Ease.inOut);
      this.picking = false;
    } else await this.s.wait(0.4);
    if (this.dead) return;
    if (this.opts.relevel) { sfx.sparkle(); dance(this.s, this.pip); speech.say(`Level ${lv + 1}! ${theme('map', lv).name}!`); }
    else if (!greeted) { greeted = true; dance(this.s, this.pip); speech.say("Hi! I'm Pip! Where shall we play? Tap a world!"); }
    else speech.say('Tap a world!');
  }

  buildSea(lv) {
    const [deep, shallow, haze, mark] = SEA[lv];
    // painted once: deep water, pale shallows that melt out from every shore, haze toward the horizon
    const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), k = S / (2 * SEA_R);
    const px = (x) => (x + SEA_R) * k, py = (z) => (z - SEA_Z + SEA_R) * k;
    g.fillStyle = deep; g.fillRect(0, 0, S, S);
    const far = g.createLinearGradient(0, py(-20), 0, py(-3));
    far.addColorStop(0, haze); far.addColorStop(1, haze + '00');
    g.fillStyle = far; g.fillRect(0, 0, S, S);
    for (const [grow, blur, a] of [[1.75, 16, 0.5], [1.42, 7, 0.65], [1.2, 3, 0.8]]) {
      g.filter = `blur(${blur}px)`; g.globalAlpha = a; g.fillStyle = shallow;
      for (const [x, z, r] of SPOTS) { g.beginPath(); g.ellipse(px(x), py(z), r * grow * k, r * grow * OVAL * k, 0, 0, 7); g.fill(); }
    }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const sea = new T.Mesh(new T.CircleGeometry(SEA_R, 128), toonUnique(0xffffff, { map: tex })); // (its own: disposed with the map)
    sea.rotation.x = -Math.PI / 2; sea.position.z = SEA_Z; sea.receiveShadow = true; this.root.add(sea);
    // foam that laps out from every shore and melts away
    const rings = SPOTS.flatMap(([x, z, r], i) => [0, 0.5].map((off) => ({ x, y: 0.02 + off * 0.01, z, r, ph: off + i * 0.21 })));
    const ring = new T.RingGeometry(0.965, 1, 64), strength = new T.InstancedBufferAttribute(new Float32Array(rings.length), 1);
    ring.rotateX(-Math.PI / 2); ring.setAttribute('aK', strength);
    const fm = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
    fm.onBeforeCompile = (s) => {
      s.vertexShader = 'attribute float aK; varying float vK;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = aK;');
      s.fragmentShader = 'varying float vK;\n' + s.fragmentShader.replace('#include <alphamap_fragment>', 'diffuseColor.a *= vK;');
    };
    fm.customProgramCacheKey = () => 'map-foam';
    this.foam = new T.InstancedMesh(ring, fm, rings.length);
    this.foam.userData = { rings, strength }; this.foam.frustumCulled = false;
    this.root.add(this.foam);
    // little wave marks, like a storybook sea; they drift a touch
    const w = document.createElement('canvas'); w.width = 128; w.height = 48;
    const q = w.getContext('2d'); q.strokeStyle = '#fff'; q.lineWidth = 9; q.lineCap = 'round';
    q.beginPath(); q.moveTo(10, 30); q.quadraticCurveTo(28, 8, 46, 30); q.quadraticCurveTo(64, 8, 82, 30); q.quadraticCurveTo(100, 8, 118, 30); q.stroke();
    const wt = new T.CanvasTexture(w);
    // (only in open water: none under an island or its sign)
    const at = [[-9.6, -4.4], [-10, -11.4], [0, -11.6], [10, -11.4], [9.6, -4.4], [-13.6, 0.6], [13.6, 0.6], [-3.9, -2.8], [3.9, -2.8], [0, -4.6], [-12.4, 7.4], [-4.3, 7.8], [4.2, 5.4], [9.8, 8.2], [13.8, 5.6], [0.6, 8.6], [-18, -11.6], [18, -11.6], [-17.4, -2.6], [17.4, -2.6]]
      .filter(([x, z]) => SPOTS.every(([a, b, r]) => Math.hypot(x - a, (z - b) / OVAL) > r * 1.3));
    this.waves = new T.InstancedMesh(new T.PlaneGeometry(1.5, 0.56), new T.MeshBasicMaterial({ map: wt, color: mark, transparent: true, opacity: lv === 2 ? 0.5 : 0.8, depthWrite: false }), at.length);
    this.waves.userData.at = at; this.waves.frustumCulled = false;
    this.root.add(this.waves);
  }
  lapFoam(t) {
    const { rings, strength } = this.foam.userData;
    rings.forEach(({ x, y, z, r, ph }, i) => {
      const p = (t * 0.16 + ph) % 1, k = r * (1.07 + p * 0.17);
      this.foam.setMatrixAt(i, M.makeScale(k, 1, OVAL * k).setPosition(x, y, z));
      strength.array[i] = 0.75 * Math.sin(p * Math.PI) ** 0.8;
    });
    this.foam.instanceMatrix.needsUpdate = strength.needsUpdate = true;
  }
  driftWaves(t) {
    this.waves.userData.at.forEach(([x, z], i) => {
      const k = (0.75 + (i % 3) * 0.16) * (1 + Math.sin(t * 0.9 + i * 1.7) * 0.1);
      this.waves.setMatrixAt(i, M.compose(P.set(x + Math.sin(t * 0.35 + i) * 0.35, 0.03, z), FLAT, K.set(k, k, 1)));
    });
    this.waves.instanceMatrix.needsUpdate = true;
  }

  buildIsland(w, i, lv, parent) {
    const [x, z, r] = SPOTS[i];
    const g = new T.Group(); g.position.set(x, 0, z); parent.add(g);
    const isl = scProp('prop_map_island', { top: { tint: TOP[w.id][lv] }, sand: {} }, { ink: 0.02 });
    if (isl) { isl.scale.set(r, RISE / 0.6, r); isl.position.y = 0.55 * (RISE / 0.6) - 0.02; g.add(isl); }
    else { const c = mesh(geo.cyl(r, r * 1.05, RISE, 40), TOP[w.id][lv], { outline: 0.03 }); c.scale.z = OVAL; c.position.y = RISE / 2; g.add(c); }
    const land = new T.Group(); land.position.set(0, RISE + 0.06, 0.3); land.scale.setScalar(LAND_K); g.add(land);
    (LANDS[w.id] || (() => {}))(land, lv);
    const [make, fx, fz, fk, turn] = FRIENDS[w.id];
    const pal = make(); // stands on the island itself, in front of the landmark
    pal.scale.setScalar(fk); pal.userData.baseScale = fk; pal.position.set(fx, RISE + 0.06, fz); pal.rotation.y = turn;
    pal.userData.live = true; g.add(pal); g.userData.pal = pal;
    g.userData.world = w; g.userData.index = i; g.userData.land = land;
    input.addTap(g, { radius: r * 0.95, offset: new T.Vector3(0, 1.4, 0), onTap: () => this.pick(i), onRelease: true });
    return g;
  }

  // stepping stones across the water from each island to the next, in play order
  buildPaths() {
    const items = [];
    for (let i = 0; i + 1 < SPOTS.length; i++) {
      const [x0, z0, r0] = SPOTS[i], [x1, z1, r1] = SPOTS[i + 1];
      const d = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / d, uz = (z1 - z0) / d;
      const a = r0 * 1.16, b = d - r1 * 1.16, n = Math.max(1, Math.round((b - a) / 0.85));
      for (let k = 0; k <= n; k++) {
        const t = a + ((b - a) * k) / n, side = Math.sin(k * 2.1) * 0.18;
        items.push({ x: x0 + ux * t - uz * side, y: 0.02, z: z0 + uz * t + ux * side, ry: k * 1.7, s: [0.2, 0.13, 0.17] });
      }
    }
    const stones = scInstances('prop_rock', 'prop_rock', items, { tint: [0xe8d6b0, 0xe8c8b8, 0x9aa0c0][this.level], ink: 0.06 });
    if (stones) this.root.add(stones);
  }

  buildSky(lv) {
    // sky things stand in the strip of sky above the horizon
    if (lv === 2) {
      const stars = new T.Group(); addStars(stars, 60, { x: 34, y: [-4, 6], z: [-38, -30] }); this.root.add(stars);
      this.anims.push(...stars.userData.anim);
      this.root.add(makeMoon(12.5, 1.6, -26, 0.5));
    } else if (lv === 1) this.root.add(makeSun(-13, 0.6, -27, 0xffb45a, { halo: 0xffc080, haloSize: 13, size: 0.95 }));
    else this.root.add(makeSun(-13, 1.4, -26, 0xfff1a0, { haloSize: 10, size: 0.6 }));
    const col = [0xffffff, 0xffe0c8, 0x6070b0][lv];
    for (const [x, y, z, s] of [[-5.5, 0.2, -31, 0.75], [4.5, 1.6, -33, 0.95], [17, 0.4, -31, 0.7], [-23, 1.8, -33, 0.8]]) {
      const c = makeCloud(0, 0, 0, 1, col);
      c.position.set(x, y, z); c.scale.setScalar(s); c.userData.k = 1; this.root.add(c); (this.root.userData.clouds ||= []).push(c);
    }
  }

  // DOM signs: each world's name, pinned to the water in front of its island
  makeLabels() {
    const box = document.createElement('div');
    box.id = 'map-labels';
    this.labels = WORLDS.map((w, i) => {
      const el = document.createElement('div');
      el.className = 'map-label';
      el.textContent = w.name;
      el.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.idle = 0; this.pick(i); });
      box.appendChild(el);
      return el;
    });
    document.getElementById('ui').appendChild(box);
    this.labelBox = box;
  }

  tick(dt, t) {
    driftClouds(this.root, dt);
    this.lapFoam(t);
    this.driftWaves(t);
    this.boat.position.y = Math.sin(t * 1.3) * 0.05; this.boat.rotation.z = Math.sin(t * 1.1) * 0.05;
    this.boat.position.x = 4.1 + Math.sin(t * 0.25) * 0.6;
    for (const f of this.anims) f(dt, t);
    breathe(this.pip, t);
    for (const g of this.islands) {
      if (!g.userData.pal.userData.busyAnim) breathe(g.userData.pal, t, g.userData.index * 1.7);
      const lamp = g.userData.land.userData.lamp;
      if (lamp) lamp.material.opacity = Math.sin(t * 3) > 0 ? 0.85 : 0.1;
      g.userData.land.userData.anim?.(dt, t);
    }
    // labels follow their islands (and hide while the camera flies)
    this.islands.forEach((g, i) => {
      const [x, z, r] = SPOTS[i];
      const p = project(P.set(x, 0, z + r * OVAL * 1.05));
      this.labels[i].style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, 0)`;
    });
    this.idle += dt;
    if (this.idle > 10 && !this.picking) {
      this.idle = 0;
      this.islands.forEach((g, i) => this.s.wait(i * 0.18).then(() => { if (!this.dead) hop(this.s, g.userData.pal, 0.5, 0.46); }));
      speech.say('Tap a world!');
    }
  }

  tapPip() {
    sfx.giggle();
    dance(this.s, this.pip);
    speech.say(['Ahoy! Tap a world!', 'Hee hee! Where shall we go?', 'Pick an island!'][Math.floor(Math.random() * 3)]);
  }

  async pick(i) {
    if (this.picking || this.dead) return;
    this.picking = true;
    input.lock(5000);
    const g = this.islands[i], w = WORLDS[i];
    sfx.pop();
    hop(this.s, g.userData.pal, 0.7, 0.5);
    speech.say(ARRIVE[w.id] || `${w.name}!`);
    this.labelBox.classList.add('gone');
    // fly down to the island; the screen washes over to the new world during the last of the flight
    const [x, z] = SPOTS[i];
    this.s.tween(getLook(), { x, y: 1.4, z }, 1.0, Ease.inOut);
    this.s.tween(camera.position, { x: x * 0.9, y: 5.4, z: z + 8.2 }, 1.05, Ease.inOut);
    await this.s.wait(0.62);
    input.unlock();
    nextWash({ color: WASH[w.id] });
    this.router.go('home', { page: i, fromMap: true });
  }

  dispose() {
    physics.clear();
    this.dead = true;
    setLevelHandler(null);
    this.s.kill();
    input.clear();
    for (const f of this.offs) f();
    this.labelBox?.remove();
    scene.remove(this.root);
    disposeTree(this.root);
  }
}
