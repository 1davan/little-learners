// Ice rescue, level 3: warm and cold both ways, on one snowy yard at night.
//   1 pour    three jugs, three clear moulds: she tips juice in (the level rises; red, yellow and blue mix to orange,
//             green and purple, so any two lollies are either the same colour or plainly different ones)
//   2 snow    the snow cloud freezes the juice into ice lollies
//   3 gate    three friends wait behind a gate of ice: the hot one of three things melts it
//   4 hand    each friend thinks of a colour: hand out the lollies
//   5 block   a baby seal is still frozen: the hot one of three again
// Rounds 3 and 5 are the ordinary ice of melt.js; this file only says where. Rounds 1, 2 and 4 are played here.
import * as T from '../three.js';
import { propModel } from '../engine/prop-models.js';
import { setFace, hop, poke } from '../engine/actors.js';
import { mesh, toonUnique, geo } from '../engine/toon.js';
import { scInstances } from '../engine/scenery.js';
import { sfx } from '../engine/audio.js';
import { fx } from '../engine/fx.js';
import { setCamera, project, screenToPlaneZ, screenRadius } from '../engine/stage.js';
import { Ease } from '../engine/tween.js';
import { Ice } from './melt-ice.js';
import { LOOKS, makeSnow, Puddle, pool, fitView, corners } from './melt-stage.js';
import { play } from './melt.js';

const V3 = (x, y, z) => new T.Vector3(x, y, z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const _a = new T.Vector3(), _b = new T.Vector3(), _q = new T.Quaternion(), UPV = new T.Vector3(0, 1, 0);

const GX = 4.9, GZ = -1.9, RIM = 1.33, MX = [-1, 0, 1];
const JUICE = [{ c: 0xf03a52, fruit: 'berry' }, { c: 0xffd530, fruit: 'lemon' }, { c: 0x3b82f0, fruit: 'blueberry' }];
// What the three make together. A full mould always settles on one of these six, never on something in between.
const PURE = JUICE.map((j) => new T.Color(j.c)), PAIR = [[0, 1, new T.Color(0xff8a1f)], [0, 2, new T.Color(0x9a52dc)], [1, 2, new T.Color(0x4fc04f)]];
function mix(part, out) { const n = part[0] + part[1] + part[2] || 1; out.setRGB(0, 0, 0); part.forEach((a, i) => add(out, PURE[i], (a / n) ** 2)); for (const [i, j, c] of PAIR) add(out, c, (2 * part[i] * part[j]) / (n * n)); return out; }
const add = (o, c, k) => { o.r += c.r * k; o.g += c.g * k; o.b += c.b * k; };
function settle(part) { const n = part[0] + part[1] + part[2], o = [0, 1, 2].sort((a, b) => part[b] - part[a]); if (part[o[0]] / n > 0.74) return { id: 'j' + o[0], c: PURE[o[0]] }; const q = PAIR.findIndex((p) => p.includes(o[0]) && p.includes(o[1])); return { id: 'p' + q, c: PAIR[q][2] }; }
const POUR_T = 1.75, SNOW_T = 1.5, TILT = 1.12;
const HW = 0.29, HD = 0.145, TIP = 0.28; // the inside of a mould

// ---------------------------------------------------------------- the moulds
const wid = (y) => { const k = (-1 + TIP - y) / TIP; return k <= 0 ? 1 : Math.sqrt(Math.max(0, 1 - k * k)); }; // how wide a lolly is at y (-1 tip .. 0)
const ringPt = (a, out) => { const c = Math.cos(a), s = Math.sin(a), p = 0.5; return out.set(Math.sign(c) * Math.abs(c) ** p, 0, Math.sign(s) * Math.abs(s) ** p); };
function bodyGeo(grow, top = 0, rows = 16, seg = 28) {
  const pos = [], idx = [], v = V3(0, 0, 0);
  for (let r = 0; r <= rows; r++) { const t = r / rows, y = -1 + (t < 0.5 ? TIP * (1 - Math.cos(t * Math.PI)) : TIP + (1 - TIP + top) * (t - 0.5) * 2), w = r === 0 ? 0.001 : wid(y); for (let s = 0; s < seg; s++) { ringPt((s / seg) * Math.PI * 2, v); pos.push(v.x * (HW * w + grow * Math.min(1, w * 2)), y - (r === 0 ? grow : grow * (1 - w)), v.z * (HD * w + grow * Math.min(1, w * 2))); } }
  for (let r = 0; r < rows; r++) for (let s = 0; s < seg; s++) { const a = r * seg + s, b = r * seg + (s + 1) % seg; idx.push(a, a + seg, b, b, a + seg, b + seg); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// the drawn line round the glass: down one side, round the bottom and up the other
function rimGeo() {
  const pts = [], R = 14; for (let i = 0; i <= R; i++) { const t = i / R, y = t < 0.35 ? 0.05 - (t / 0.35) * 0.77 : -1 + TIP * (1 - Math.sin(((t - 0.35) / 0.65) * Math.PI / 2)); pts.push([HW * wid(y) + 0.045, y - 0.045 * Math.max(0, (t - 0.35) / 0.65)]); }
  return new T.TubeGeometry(new T.CatmullRomCurve3([...pts.map((p) => V3(-p[0], p[1], 0)), ...pts.reverse().slice(1).map((p) => V3(p[0], p[1], 0))]), 60, 0.013, 6);
}
function capGeo(seg = 28) { const pos = [0, 0, 0], idx = [], v = V3(0, 0, 0); for (let s = 0; s < seg; s++) { ringPt((s / seg) * Math.PI * 2, v); pos.push(v.x * HW, 0, v.z * HD); idx.push(0, 1 + (s + 1) % seg, 1 + s); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
const SHELL_V = 'varying vec3 vN, vV, vP; void main() { vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }';
const SHELL_F = `varying vec3 vN, vV, vP; uniform float uFz;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 N = normalize(vN), V = normalize(vV); float nv = abs(dot(N, V));
  float a = mix(0.2, 0.8, pow(1.0 - nv, 1.6)); vec3 c = mix(vec3(0.70, 0.90, 1.0), vec3(0.80, 0.95, 1.0), 1.0 - nv);
  float s = smoothstep(0.02, 0.05, vP.x + 0.21) - smoothstep(0.02, 0.05, vP.x + 0.12); s *= smoothstep(-0.86, -0.8, vP.y) * (1.0 - smoothstep(-0.2, -0.12, vP.y)) * step(0.0, vP.z);
  c = mix(c, vec3(1.0), s); a = max(a, s * 0.7);
  float f = smoothstep(1.02 - uFz * 1.15, 1.25 - uFz * 1.15, n(vP.xy * 7.0) * 0.6 + n(vP.xy * 21.0) * 0.4); // frost creeping over the glass
  c = mix(c, vec3(0.97, 0.99, 1.0), f); a = max(a, f * 0.62 * uFz);
  gl_FragColor = vec4(c, a);
#include <colorspace_fragment>
}`;
let G = null;
const RIM_MAT = new T.MeshBasicMaterial({ color: 0x24476b }); RIM_MAT.userData.shared = true;
const geos = () => G || (G = { shell: bodyGeo(0.04, 0.07), juice: bodyGeo(0), cap: capGeo(), rim: rimGeo() }, Object.values(G).forEach((g) => { g.userData.shared = true; }), G);

class Mould {
  constructor(x, parent) {
    const S = geos(); this.x = x; this.amt = 0; this.fz = 0; this.part = [0, 0, 0]; this.id = ''; this.col = new T.Color(0xffffff); this.full = false; this.frozen = false;
    const g = (this.g = new T.Group()); g.position.set(x, RIM, 0); parent.add(g);
    this.u = { uFz: { value: 0 } };
    const sh = (this.shell = new T.Mesh(S.shell, new T.ShaderMaterial({ vertexShader: SHELL_V, fragmentShader: SHELL_F, uniforms: this.u, transparent: true, depthWrite: false, side: T.DoubleSide }))); sh.renderOrder = 3; sh.userData.sh = 1; g.add(sh);
    const rim = new T.Mesh(S.rim, RIM_MAT); rim.userData.sh = 1; rim.userData.outline = true; g.add(rim);
    this.jg = S.juice.clone(); this.base = S.juice.attributes.position.array;
    this.juice = new T.Mesh(this.jg, toonUnique(0xffffff)); this.juice.userData.sh = 1; this.juice.visible = false; g.add(this.juice);
    this.cap = new T.Mesh(S.cap, toonUnique(0xffffff)); this.cap.userData.sh = 1; this.cap.visible = false; g.add(this.cap);
    this.mound = mesh(geo.sphere(1, 18, 12), 0xf6faff, { outline: 0.02 }); this.mound.position.y = 0.03; this.mound.visible = false; g.add(this.mound);
  }
  get level() { return -0.97 + 0.9 * this.amt; }
  pour(i, a, t) {
    a = Math.min(a, 1 - this.amt); if (a <= 0) return 0;
    this.part[i] += a; mix(this.part, this.col); this.amt += a; this.draw(t); return a;
  }
  draw(t = 0) {
    const L = this.level, P = this.jg.attributes.position, B = this.base, w = wid(L);
    for (let i = 0; i < P.count; i++) { const y = B[i * 3 + 1]; if (y <= L) P.setXYZ(i, B[i * 3], y, B[i * 3 + 2]); else { const w0 = Math.max(0.05, wid(y)); P.setXYZ(i, B[i * 3] / w0 * w, L, B[i * 3 + 2] / w0 * w); } }
    P.needsUpdate = true; this.juice.visible = this.cap.visible = this.amt > 0.01;
    this.cap.position.y = L + 0.004; this.cap.scale.set(w, 1, w);
    this.juice.material.color.copy(this.col); this.cap.material.color.copy(this.col).lerp(_white, 0.3);
  }
}
const _white = new T.Color(0xffffff);

// The juice on its way down: out over the lip, bending into a fall, thinner as it speeds up. It starts at the lip and runs
// down (head), and lets go of the lip and drops in when she stops (tail).
const ROWS = 18, SEG = 9;
class Stream {
  constructor(root) {
    const g = (this.geo = new T.BufferGeometry()), n = (ROWS + 1) * SEG, idx = [], N = new Float32Array(n * 3); this.P = new Float32Array(n * 3);
    for (let r = 0; r <= ROWS; r++) for (let i = 0; i < SEG; i++) { const a = (i / SEG) * Math.PI * 2, q = (r * SEG + i) * 3; N[q] = Math.cos(a); N[q + 2] = Math.sin(a); if (r < ROWS) { const x = r * SEG + i, y = r * SEG + (i + 1) % SEG; idx.push(x, y, x + SEG, y, y + SEG, x + SEG); } }
    g.setAttribute('position', new T.BufferAttribute(this.P, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setIndex(idx);
    const m = (this.m = new T.Mesh(g, toonUnique(0xffffff))); m.frustumCulled = false; m.visible = false; m.userData.sh = 1; root.add(m);
    this.foam = new T.Mesh(geo.sphere(1, 14, 10), toonUnique(0xffffff)); this.foam.visible = false; this.foam.userData.sh = 1; root.add(this.foam);
    this.head = this.tail = 0; this.on = false; this.a = V3(0, 0, 0); this.x = this.y = 0;
  }
  // from = the lip; (x, y) = where it lands
  run(from, x, y, col) { if (!this.on) { this.on = true; if (this.tail > 0) this.head = this.tail = 0; } this.a.copy(from); this.x = x; this.y = y; this.m.material.color.copy(col); this.foam.material.color.copy(col).lerp(_white, 0.35); }
  update(dt, t, want) {
    if (!want) this.on = false;
    if (this.on) this.head = Math.min(1, this.head + dt / 0.16); else if (this.head > 0) { this.head = Math.min(1, this.head + dt / 0.16); this.tail += dt / 0.2; if (this.tail >= 1) this.head = this.tail = 0; }
    const show = (this.m.visible = this.head > 0.02); this.foam.visible = show && this.head >= 1; if (!show) return;
    const { a, P } = this, h = a.y - this.y;
    for (let r = 0; r <= ROWS; r++) {
      const k = r / ROWS, s = this.tail + (this.head - this.tail) * k * k * (1.6 - 0.6 * k), q = 1 - Math.min(1, Math.sqrt(s) * 1.45), x = this.x + (a.x - this.x) * q * q, y = a.y - h * s;
      const w = (0.036 + 0.03 * smooth(0, 0.12, s) - 0.02 * s + 0.004 * Math.sin(t * 24 - s * 9) + (this.head >= 1 ? 0.03 * smooth(0.9, 1, s) : 0)) * Math.sqrt(Math.min(1, k * 9)) * (this.head < 1 ? Math.sqrt(Math.min(1, (1 - k) * 6)) : 1);
      for (let i = 0; i < SEG; i++) { const c = (i / SEG) * Math.PI * 2, j = (r * SEG + i) * 3; P[j] = x + Math.cos(c) * w; P[j + 1] = y; P[j + 2] = a.z + Math.sin(c) * w; }
    }
    this.geo.attributes.position.needsUpdate = true;
    const p = 0.11 + 0.02 * Math.sin(t * 19); this.foam.position.set(this.x, this.y + 0.006, a.z); this.foam.scale.set(p, 0.026 + 0.008 * Math.sin(t * 27), p * 0.72);
  }
}

export function party(game) {
  const P = { game };
  const s = game.s, stage = game.stage, L = LOOKS[2];
  let phase = '', moulds = [], jugs = [], friends = [], lollies = [], stream, cloud, rack, gate, seal, sel = null, scene = 'pour';

  // ---------------------------------------------------------------- cameras
  // Each is the closest one that shows all she needs, whatever the shape of the screen (fitView).
  const narrow = innerWidth / innerHeight < 1.5, PIP = V3(-2.75, 0, -0.9), PIP2 = V3(1.6, 0, -1.2), SPOT = narrow ? [2.65, 3.85, 5.05] : [2.75, 4.1, 5.45], BZ = 1.15;
  const GATE = [-1.9, 1.8, 3.0], HOT = [2.1, 3.25, 4.4]; // where the three things stand, by the gate and by the last block
  const pip = (p = PIP) => corners(p.x, p.z, 0.95, 1.3), rackAt = [...corners(0, 0.4, 3.5, 1.5)], pals = () => SPOT.flatMap((x) => corners(x + 0.16, 0.05, 1.35, 1.8));
  const VIEWS = {
    pour: () => fitView([...rackAt, ...pip(), ...jugs.flatMap((j) => corners(j.home.x, j.home.z, 1.05, 0.75)), ...corners(0.45, 0, 2.9, 2.75)], { y: 2.35 }),
    snow: () => fitView([...rackAt, ...pip(), ...corners(0.6, 0.5, 3.9, 3.35)], { y: 2.45 }),
    gate: () => fitView([...corners(GX, GZ, 4.4, 3.45), ...GATE.flatMap((x) => corners(GX + x, 1.35, 1.35, 1.1))]),
    hand: () => fitView([...rackAt, ...pip(), ...pals(), ...SPOT.flatMap((x) => corners(x + 0.34, 0.05, 1.1, 3.2))], { y: 2.6 }),
    block: () => fitView([...corners(0, BZ + 1, 2.9, 2.5), ...pals(), ...HOT.flatMap((x) => corners(x, 2.7, 1.05, 1.0))]),
  };
  game.view = () => VIEWS[scene]();
  P.view = () => { const at = (g, w, h) => corners(g.position.x, g.position.z, w, h); return fitView([...pals(), ...at(seal.obj, 2.2, 1.9), ...pip(PIP2), ...corners(P.aside.x - 1.3, P.aside.z, 0.8, 2.3)], { y: 2.6, side: 0.9, top: 0.66 }); };
  const see = (k, dur = 0.9) => { scene = k; const v = game.view(); game.busyCam = true; Promise.resolve(game.glideCamera(v.pos, v.look, dur)).then(() => { game.busyCam = false; }); };

  // ---------------------------------------------------------------- the yard
  P.build = () => {
    const snow = makeSnow(2, { back: -8.6, n: 5 }); snow.children[0].position.x = 2; stage.add(snow);
    const onSize = () => { if (!game.busyCam && game.view) { const q = game.view(); setCamera(q.pos, q.look); } };
    addEventListener('resize', onSize); game.offs.push(() => removeEventListener('resize', onSize));
    if (game.pip) { game.pip.position.copy(PIP); game.pip.rotation.y = 0.5; game.pip.scale.setScalar(0.56); game.pip.userData.baseScale = 0.56; }
    const walls = [GX - 2.95, GX - 5.6, GX - 8.25, GX - 10.9, GX + 2.95, GX + 5.6].map((x, i) => ({ x, z: GZ - 0.1, ry: i % 2 ? Math.PI : 0, s: [1, 0.85, 1] }));
    const w = scInstances('prop_melt_wall', 'prop_melt_wall', walls, { tint: 0xeaf1ff, ink: 0.02 }); if (w) stage.add(w);
    gate = propModel('prop_melt_gate'); gate.position.set(GX, 0, GZ); stage.add(gate);
    // the rack, its moulds and the jugs
    rack = new T.Group(); rack.add(propModel('prop_melt_rack')); stage.add(rack);
    moulds = MX.map((x) => new Mould(x, rack)); moulds.forEach(layStick);
    JUICE.forEach((j, i) => {
      const o = new T.Group(), m = propModel('prop_melt_jug', { tint: j.c }), k = 0.66, mm = m.userData.model;
      for (const f of ['berry', 'lemon', 'blueberry']) mm.userData.wear(f, f === j.fruit);
      m.scale.setScalar(k); m.position.set(-0.08 * k, -0.51 * k, 0); o.add(m); stage.add(o);
      const home = V3([-1.55, 0, 1.55][i], 0.51 * k, 2.3); o.position.copy(home);
      jugs.push({ o, mm, home, col: new T.Color(j.c), amt: 1, e: 0, k: -1, held: null, up: 0.82, spout: V3((-0.6 - 0.08) * k, (1.06 - 0.51) * k, 0), wait: 0, hopT: -1, hit: 0.62, i });
    });
    stream = new Stream(stage);
    { const v = game.view(); setCamera(v.pos, v.look); }
    // three friends behind the gate
    [['penguin', 1.6, -1.05, -3.35], ['bear', 1.65, 0, -3.95], ['bunny', 1.85, 1.05, -3.35]].forEach(([who, h, x, z], i) => {
      const g = game.friend(who, h); g.position.set(GX + x, 0, z); g.rotation.y = -x * 0.12; stage.add(g); g.updateMatrixWorld(true);
      const a = g.userData.anchors, b = (g.userData.arms || g.userData.wings)[1], hand = b.worldToLocal(V3(...a.handR).applyMatrix4(g.matrixWorld));
      friends.push({ g, hand, i, spot: V3(SPOT[i], 0, [0.05, -0.1, 0.05][i]), via: V3(GX + x * 0.55, 0, GZ), lolly: null }); game.friends.push(g);
    });
    // the gate's sheet of ice, and the last frozen one, already waiting in the corner
    const ice = new Ice({ w: 2.86, h: 2.68, d: 0.42, inner: null, N: 20, seed: 5, bubbles: 14, tint: L.tint }); ice.group.position.set(GX, 0, GZ); ice.zf = ice.front; ice.spec = {}; ice.obj = null;
    stage.add(ice.group); ice.shade = pool(L.contact, 3.2, 1.6, 0.35); ice.group.add(ice.shade);
    seal = game.makeBlock({ who: 'seal', h: 1.8 }, 11, V3(-7.8, 0, BZ));
    game.blocks = [ice, seal]; game.plan = [];
    game.puddle.mesh.position.set(0, 0.02, BZ + 0.3);
    const p2 = (P.puddle2 = new Puddle(2)); p2.mesh.position.set(GX, 0.02, GZ + 0.55); stage.add(p2.mesh); game.puddles.push(p2);
  };

  // ---------------------------------------------------------------- rounds
  P.start = (r) => {
    phase = ['pour', 'snow', 'gate', 'hand', 'block'][r]; sel = null; P.keep = false; P.owns = phase !== 'gate' && phase !== 'block';
    game.ice = null; game.phase = 'party';
    if (r < 4) game.demoDone = false; // a new thing to do: show it once
    if (phase === 'snow') {
      see('snow'); cloud = game.addTool('cloud', V3(1.95, 2.95, 0.55)); cloud.small = 1; cloud.big = 0.01; cloud.size = 0.01; s.anim(0.45, (_, p) => { cloud.size = Math.max(0.01, Ease.back(p)); });
    }
    if (phase === 'gate') { game.puddle0 = game.puddle; game.puddle = P.puddle2; see('gate'); offer(['snowball', 'sun', 'icecream'], GATE.map((x) => GX + x), 1.35); game.begin(game.blocks[0]); }
    if (phase === 'hand') wishes();
    if (phase === 'block') {
      see('block'); game.puddle = game.puddle0; game.fadeAway(rack, 0.4); // the empty rack is done with: the last block needs the room
      if (game.pip) game.walk(game.pip, [PIP2], 2.6).then(() => turn(game.pip, 0));
      const g = seal.group.position, a = g.clone(); game.snd.slide();
      s.anim(1.3, (_, p) => { const u = p < 0.2 ? p * p * 2.5 : p - 0.1, e = 1 - (1 - u / 0.9) ** 2; g.x = a.x * (1 - e); });
      offer(['ice', 'cloud', 'cocoa'], HOT, 2.7); game.begin(seal);
    }
    game.cue();
  };
  function offer(ids, xs, z) {
    ids.forEach((id, i) => { const heap = id === 'icecream', t = game.addTool(id, V3(xs[i], 0, z), heap, id === 'cloud' ? 0.68 : 0.82); if (heap) s.anim(0.38, (_, p) => { t.stand.scale.setScalar(Math.max(0.01, Ease.back(p))); }); if (t.floats) t.home.y = t.half + 0.16; t.pos.copy(t.home); t.size = t.big = 0.01; s.wait(0.05 * i).then(() => s.anim(0.38, (_, p) => { t.size = Math.max(0.01, Ease.back(p)); })); });
    game.tool = null;
  }
  P.prompt = () => ({ pour: 'Pour the juice!', snow: 'Make it snow!', hand: 'Match the colours!' })[phase] || ((game.tool && game.tool.hot) ? (phase === 'gate' ? 'Melt the gate!' : 'Rub the ice!') : 'Find the hot one!');

  // ---------------------------------------------------------------- pouring
  const nextMould = () => moulds.find((m) => !m.full), nextJug = () => jugs.find((j) => j.amt > 0.02);
  const jugAt = (x, y) => { let best = null, bd = 1; for (const j of jugs) { if (j.amt <= 0.02) continue; const c = project(j.o.position), d = Math.hypot(c.x - x, c.y - y) / Math.max(screenRadius(j.o.position, j.hit), Math.min(innerWidth, innerHeight) * 0.085); if (d < bd) { bd = d; best = j; } } return best; };
  // the mould nearest a screen point, if the point is on or near the rack
  const mouldAt = (x, y, ok, far = 0.85) => { const p = screenToPlaneZ(x, y, 0); if (!p || p.y < 0.1 || p.y > 2.4) return -1; let b = -1, bd = far; moulds.forEach((m, i) => { const d = Math.abs(p.x - m.x); if (ok(m) && d < bd) { bd = d; b = i; } }); return b; };
  function pourStep(dt, t) {
    let run = null;
    for (const j of jugs) {
      const p = j.held; let want = 0, k = j.k;
      if (p) {
        const f = screenToPlaneZ(p.x, p.y, 0);
        if (p.mould) { const q = mouldAt(p.x, p.y, (m) => !m.full); if (q >= 0) k = q; want = k >= 0 && !moulds[k].full ? 1 : 0; }
        else { // carried: near a mould, above its rim, it tips by itself
          // (anywhere on the rack counts: over the rim, or right on the glass, where the jug rises out of the way to tip in)
          let b = -1, bd = 1.15; const off = 0.42 * smooth(0.9, 1.5, f.y); if (f.y > 0.12 && f.y < 3.2 && p.far > 24) moulds.forEach((m, i) => { const d = Math.abs(f.x - m.x - off) - (i === k ? 0.12 : 0); if (!m.full && d < bd) { bd = d; b = i; } });
          if (b >= 0) k = b; want = b >= 0 ? 1 : 0; j.up += ((f.y < 1.5 ? 1 : 0.82) - j.up) * Math.min(1, dt * 8);
        }
      } else if (j.gulp > 0) { j.gulp -= dt; want = k >= 0 && !moulds[k].full ? 1 : 0; }
      if (j.amt <= 0.004) want = 0;
      j.k = k; j.e += clamp(want - j.e, -dt * 5, dt * 5.5);
      const e = smooth(0, 1, j.e), th = TILT * e + (want && j.e > 0.9 ? Math.sin(t * 9) * 0.015 : 0);
      // where it is: under her finger, and drawn over the mould as it tips
      const z = 1.05 * (1 - smooth(0.35, 0.9, j.e));
      if (p && !p.mould) { const f = screenToPlaneZ(p.x, p.y, z); _a.set(f.x, Math.max(0.34, f.y), z); }
      else if (p || j.gulp > 0) _a.copy(j.at || (j.at = j.o.position.clone())).lerp(_b.set(MX[Math.max(0, k)] + 0.6, 2.05, 0), Math.min(1, dt * 12));
      else { j.wait -= dt; _a.copy(j.o.position); if (j.wait <= 0) { const h = j.home, low = Math.abs(_a.x - h.x) + Math.abs(_a.z - h.z) > 0.25 && _a.z < 1.4 ? 0.6 : 0; _a.x += (h.x - _a.x) * Math.min(1, dt * 7); _a.z += (h.z - _a.z) * Math.min(1, dt * 9); _a.y += (h.y + low - _a.y) * Math.min(1, dt * (low ? 5 : 8)); } }
      if (j.at) j.at.copy(_a);
      if (e > 0 && k >= 0) { // the spout over the middle of the mould
        const c = Math.cos(th), sn = Math.sin(th), px = MX[k] + 0.05 - (j.spout.x * c - j.spout.y * sn), py = RIM + 0.34 - (j.spout.x * sn + j.spout.y * c);
        const w = e * (p && !p.mould ? j.up : 1); _a.x += (px - _a.x) * w; _a.y += (py - _a.y) * w; _a.z += (0 - _a.z) * w;
      }
      if (j.hopT >= 0) { j.hopT += dt / 0.6; if (j.hopT >= 1) j.hopT = -1; else _a.y = Math.max(_a.y, j.home.y + 0.3 * Math.sin(j.hopT * Math.PI)); }
      j.o.position.copy(_a); j.o.rotation.z = th;
      if (want && j.e > 0.8 && k >= 0) {
        const m = moulds[k], a = m.pour(j.i, dt / POUR_T, t);
        if (a > 0) { j.amt = Math.max(0, j.amt - a); run = { j, m, k }; if (p) p.did = true; }
        if (m.amt > 0.9 && !m.full) { filled(m); if (j.amt < 0.16) j.amt = 0; } // near enough is full: she never has to go back for a drop
        if (j.amt <= 0.012) { j.amt = 0; j.mm.userData.wear('juice', false); if (p) { p.jug = null; j.held = null; } j.gulp = 0; j.wait = 0.15; }
      }
    }
    if (run) {
      const { j, m } = run, c = Math.cos(j.o.rotation.z), sn = Math.sin(j.o.rotation.z);
      const sx = j.o.position.x + j.spout.x * c - j.spout.y * sn, sy = j.o.position.y + j.spout.x * sn + j.spout.y * c;
      stream.run(_a.set(sx + 0.1, sy + 0.045, j.o.position.z), // (from a little way back in the lip)
        m.x, RIM + m.level, j.col);
      game.snd.rub(0.8, 'pour');
    }
    stream.update(dt, t, !!run);
    if (moulds.every((m) => m.full) && phase === 'pour') { phase = 'poured'; for (const j of jugs) { j.held = null; j.gulp = 0; } game.payoffP = Promise.all(moulds.map((m) => m.sticking)); game.success(V3(0, 1.2, 0), '', { still: 0 }); }
  }
  // the stick for each mould lies ready on the rack in front of it
  function layStick(m) { stickFor(m, 0xffffff); m.lo.position.set(m.x - 0.17, 1.41, 0.33); m.lo.quaternion.copy(LYING); }
  function stickFor(m, col) { const l = propModel('prop_melt_lolly', { tint: col }), o = new T.Group(); body(l.userData.model, false); o.add(l); rack.add(o); if (m.lo) { o.position.copy(m.lo.position); o.quaternion.copy(m.lo.quaternion); rack.remove(m.lo); } m.lolly = l; m.lo = o; }
  function filled(m) {
    m.full = true; const a0 = m.amt, c0 = m.col.clone(), end = settle(m.part), c = V3(0, 0, 0); m.id = end.id;
    s.anim(0.35, (e) => { m.amt = a0 + (1 - a0) * e; m.col.copy(c0).lerp(end.c, e); m.draw(); }); game.snd.clink();
    stickFor(m, end.c.getHex());
    // once the jug is out of the way the stick hops up off the rack and in
    m.sticking = (async () => {
      const k = moulds.indexOf(m); for (let i = 0; i < 60 && jugs.some((j) => (j.k === k || j.k === k - 1) && j.e > 0.25); i++) await s.wait(0.05);
      const o = m.lo, a = o.position.clone(), q = o.quaternion.clone(), up = c.set(m.x, RIM + 0.5, 0);
      await s.anim(0.4, (_, p) => { const e = Ease.inOut(p); o.position.lerpVectors(a, up, e); o.position.z += 0.12 * Math.sin(p * Math.PI); o.quaternion.slerpQuaternions(q, UPRIGHT, smooth(0, 0.8, p)); });
      await s.anim(0.2, (_, p) => { o.position.y = up.y + (RIM - 0.05 - up.y) * p * p; }); sfx.tick && sfx.tick();
    })();
  }
  const body = (mm, on) => { mm.traverse((q) => { if (q.isMesh && !isStick(mm, q)) q.visible = on; }); };
  const isStick = (mm, q) => { const l = mm.userData.layers.stick; return l && (q === l.mesh || q === l.outline); };

  // ---------------------------------------------------------------- snowing
  function snowStep(dt) {
    let on = false;
    for (const p of game.ptr.values()) {
      if (!p.cloud) continue; on = true;
      const f = screenToPlaneZ(p.x, p.y, 0.05); const x = clamp(f.x, -4.2, 4.2);
      cloud.lean = clamp(cloud.lean + (x - cloud.pos.x) * -0.3, -0.35, 0.35);
      const y = Math.max(2.42, f.y); cloud.pos.x = x; cloud.pos.z += (0.05 - cloud.pos.z) * Math.min(1, dt * 14); cloud.pos.y += (y - cloud.pos.y) * Math.min(1, dt * 24); cloud.vel.set(0, 0, 0); cloud.wait = 0.8;
    }
    if (on) P.blow = 0.35; else P.blow = Math.max(0, (P.blow || 0) - dt);
    if (P.blow > 0) {
      game.snd.rub(0.8, 'snow');
      P.fl = (P.fl || 0) - dt; while (P.fl < 0) { P.fl += 0.028; game.flakes.add(cloud.pos.x + (Math.random() - 0.5) * 1.0, cloud.pos.y - 0.38, cloud.pos.z + (Math.random() - 0.4) * 0.6, { vy: -2.1, s: 0.12 + Math.random() * 0.09, life: 1.3, a: 1, floor: RIM + 0.05 }); }
      for (const m of moulds) {
        const d = Math.abs(cloud.pos.x - m.x); if (m.frozen || d > 0.72) continue;
        m.fz = Math.min(1, m.fz + (dt / SNOW_T) * (1 - 0.4 * d)); m.u.uFz.value = m.fz;
        m.juice.material.color.copy(m.col).lerp(_white, 0.22 * m.fz); m.cap.material.color.copy(m.col).lerp(_white, 0.3 + 0.5 * m.fz);
        m.mound.visible = true; m.mound.scale.set(0.2 + 0.24 * m.fz, 0.02 + 0.1 * m.fz, 0.16 + 0.17 * m.fz);
        if (m.fz >= 1) freeze(m);
      }
    }
    if (phase === 'snow' && moulds.every((m) => m.frozen)) {
      phase = 'frozen'; cloud.glad = 2; for (const p of game.ptr.values()) p.cloud = false;
      game.payoffP = show(); game.success(V3(0, 1.2, 0), '', { still: 0 });
    }
  }
  function freeze(m) {
    m.frozen = true; m.fz = 1; game.snd.clink(); body(m.lolly.userData.model, true); m.juice.visible = m.cap.visible = false;
    s.anim(0.3, (_, p) => { const k = 1 + 0.06 * Math.sin(p * Math.PI); m.g.scale.set(k, 1, k); });
    s.anim(1.2, (_, p) => { m.u.uFz.value = 1 - 0.75 * p; });
    for (let i = 0; i < 8; i++) game.flakes.add(m.x + (Math.random() - 0.5) * 0.9, RIM - Math.random() * 0.9, 0.35, { vy: 0.3, s: 0.16, life: 0.9, a: 1 });
  }
  async function show() { // the three ice lollies, one after another, a little way out of their moulds
    await s.wait(0.25);
    moulds.forEach((m, i) => s.wait(i * 0.13).then(() => s.anim(0.75, (_, p) => { m.lo.position.y = RIM - 0.05 + 0.42 * Math.sin(p * Math.PI); }).then(() => { m.lo.position.y = RIM - 0.05; })));
    await s.wait(1.05);
  }

  // ---------------------------------------------------------------- the gate opens
  P.opened = (ice) => { game.clearTools(); game.payoffP = come(); game.success(V3(GX, 1.2, GZ), '', { still: 0 }); };
  async function come() {
    for (const f of friends) setFace(f.g.userData.face, 'joy');
    play('penguin');
    [1, 0, 2].forEach((i, n) => { const f = friends[i]; f.p = s.wait(0.1 + n * 0.2).then(() => game.walk(f.g, [f.via, f.spot], 3.6)).then(() => turn(f.g, [0.12, 0, -0.12][i])); });
    await s.wait(1.15);
  }
  const turn = (g, y) => { const a = g.rotation.y, d = Math.atan2(Math.sin(y - a), Math.cos(y - a)); return s.anim(0.3, (e) => { g.rotation.y = a + d * e; }, Ease.inOut); };

  // ---------------------------------------------------------------- handing out
  function wishes() {
    see('hand'); const order = [1, 2, 0];
    lollies = moulds.map((m, i) => ({ o: m.lo, m, i, col: m.col, home: V3(m.x, RIM - 0.05, 0), given: false, flip: 0, held: null, up: 0 }));
    friends.forEach((f, i) => {
      f.want = order[i]; f.lolly = null; const w = (f.wish = new T.Group()), c = moulds[f.want].col.getHex();
      const b = mesh(geo.sphere(1, 24, 16), 0xffffff, { outline: 0.025 }); b.scale.set(0.5, 0.56, 0.12); w.add(b);
      const l = propModel('prop_melt_lolly', { tint: c }); l.scale.setScalar(0.56); l.rotation.z = Math.PI - 0.18; l.position.set(-0.04, -0.13, 0.17); w.add(l);
      for (const [x, y, r] of [[-0.3, -0.62, 0.1], [-0.42, -0.8, 0.06]]) { const q = mesh(geo.sphere(1, 12, 10), 0xffffff, { outline: 0.02 }); q.scale.set(r, r, r * 0.5); q.position.set(x, y, 0); w.add(q); }
      w.traverse((q) => { if (q.isMesh) { q.castShadow = false; q.userData.sh = 1; q.receiveShadow = false; } });
      w.position.set(f.spot.x + 0.34, f.g.userData.tall + 0.95, f.spot.z); w.scale.setScalar(0.001); stage.add(w); f.t0 = 0;
      s.wait(0.25 + i * 0.12).then(() => s.anim(0.35, (_, p) => { w.scale.setScalar(Math.max(0.001, Ease.back(p))); }));
    });
  }
  const lollyAt = (x, y) => { let b = null, bd = 1; for (const l of lollies) { if (l.given || l.busy) continue; l.o.getWorldPosition(_a); _a.y += l.flip > 0.5 ? 0.35 : -0.25; const c = project(_a), d = Math.hypot(c.x - x, (c.y - y) * 0.75) / Math.max(screenRadius(_a, 0.62), Math.min(innerWidth, innerHeight) * 0.075); if (d < bd) { bd = d; b = l; } } return b; };
  const friendAt = (x, y, pad = 1) => { let b = null, bd = pad; for (const f of friends) { if (f.lolly) continue; _a.copy(f.g.position).setY(f.g.userData.tall * 0.62); const c = project(_a), d = Math.hypot(c.x - x, (c.y - y) * 0.7) / Math.max(screenRadius(_a, 0.95), Math.min(innerWidth, innerHeight) * 0.11); if (d < bd) { bd = d; b = f; } } return b; };
  function lollyStep(dt, t) {
    for (const l of lollies) {
      if (l.given || l.busy) continue;
      const p = l.held, want = p || sel === l ? 1 : 0; l.flip += clamp(want - l.flip, -dt * 5, dt * 5);
      if (p) { const f = screenToPlaneZ(p.x, p.y, 1.0); l.o.position.set(f.x, Math.max(0.3, f.y), 1.0); l.o.rotation.z = Math.PI * smooth(0, 1, l.flip); }
      else if (sel === l) { l.o.position.lerp(_a.set(l.home.x, RIM + 0.55 + Math.sin(t * 3) * 0.03, 0.75), Math.min(1, dt * 10)); l.o.rotation.z = Math.PI * smooth(0, 1, l.flip); }
      else if (l.call) l.o.position.lerp(_a.copy(l.home).setY(l.home.y + 0.3 + 0.09 * Math.sin(t * 4)), Math.min(1, dt * 6)); // "take me"
    }
    for (const f of friends) if (f.holds) { const o = f.g.userData.pose; o.fwd = 1.15; o.upR = Math.max(o.upR, 0.32); inHand(f, f.holds.position, f.holds.quaternion); }
    for (const f of friends) if (f.wish) { f.wish.position.y = f.g.userData.tall + 0.95 + Math.sin(t * 1.8 + f.i) * 0.03; f.wish.position.x = f.g.position.x + 0.34; }
  }
  async function goBack(l) { // out of her hand and into its mould again, from above
    l.busy = true; if (sel === l) sel = null; const a = l.o.position.clone(), r0 = l.o.rotation.z, up = l.home.clone().setY(RIM + 1.12);
    await s.anim(0.38, (_, p) => { const e = Ease.inOut(p); l.o.position.lerpVectors(a, up, e); l.o.rotation.z = r0 * (1 - e); });
    await s.anim(0.22, (_, p) => { l.o.position.lerpVectors(up, l.home, p * p); }); l.flip = 0; l.o.rotation.z = 0; l.busy = false; game.snd.clink();
  }
  function offerTo(l, f) {
    if (sel === l) sel = null;
    if (l.i !== f.want && l.m.id === moulds[f.want].id) { const o = friends.find((q) => q.want === l.i && !q.lolly); if (o) o.want = f.want; f.want = l.i; } // the same colour is the same colour
    if (l.i !== f.want) { goBack(l); pulse(f); game.redirect('Match the colours!', { obj: f.g }); return; }
    give(l, f);
  }
  const pulse = (f) => f.wish && s.anim(0.5, (_, p) => { f.wish.scale.setScalar(1 + 0.22 * Math.sin(p * Math.PI)); });
  // the lolly stays upright in the friend's paw, whatever the arm does
  const inHand = (f, at, q) => { const g = f.g, b = (g.userData.arms || g.userData.wings)[1]; b.updateWorldMatrix(true, false); at.copy(f.hand).applyMatrix4(b.matrixWorld); q.setFromEuler(_e.set(0.1, g.rotation.y, Math.PI + 0.12, 'YXZ')); at.y += 0.2; at.x += Math.sin(g.rotation.y) * 0.1; at.z += Math.cos(g.rotation.y) * 0.1; };
  async function give(l, f) {
    l.given = true; l.call = false; l.held = null; f.lolly = l; const g = f.g, u = g.userData, o = u.pose, hand = V3(0, 0, 0);
    stage.attach(l.o); const a = l.o.position.clone(), k0 = l.o.scale.x, q0 = l.o.quaternion.clone(), q1 = new T.Quaternion(), k1 = 0.62; setFace(u.face, 'joy'); sfx.pup();
    s.anim(0.3, (e) => { f.wish.scale.setScalar(Math.max(0.001, 1 - e)); }, Ease.in).then(() => { stage.remove(f.wish); f.wish = null; });
    await s.anim(0.42, (_, p) => {
      const e = Ease.inOut(p); f.arm = e; o.upR = 0.32 * e; o.fwd = 1.15 * e; inHand(f, hand, q1);
      l.o.position.lerpVectors(a, hand, e); l.o.quaternion.slerpQuaternions(q0, q1, e); l.o.scale.setScalar(k0 + (k1 - k0) * e);
    });
    f.holds = l.o; play(u.kind); lick(f);
    if (friends.every((q) => q.lolly) && phase === 'hand') { phase = 'handed'; game.payoffP = s.wait(1.15); game.success(f.g.position.clone().setY(1.2), '', { still: 0 }); }
  }
  async function lick(f) { const o = f.g.userData.pose; for (let i = 0; i < 3; i++) await s.anim(0.5, (_, p) => { const e = Math.sin(p * Math.PI); o.hx = 0.14 * e; o.hy = -0.22 * e; o.k = -0.02 * e; }); o.hx = o.hy = o.k = 0; setFace(f.g.userData.face, 'happy'); }

  // ---------------------------------------------------------------- her fingers
  P.down = (id, x, y) => {
    if (phase === 'gate' || phase === 'block') return false;
    if (game.busy) return true;
    const p = { x, y, t: 0, far: 0, tool: null };
    if (phase === 'pour') {
      const j = jugAt(x, y);
      if (j) { p.jug = j; sel = j; sfx.pup(); }
      else { const k = mouldAt(x, y, (m) => !m.full); if (k >= 0) { const q = sel && sel.amt > 0.02 ? sel : jugs.filter((n) => n.amt > 0.02).sort((n, m) => Math.abs(n.home.x - MX[k]) - Math.abs(m.home.x - MX[k]))[0]; if (q) { p.jug = q; p.mould = true; q.k = k; q.at = q.o.position.clone(); q.gulp = 0; sel = q; sfx.pup(); } } }
      if (!p.jug) return true;
      if (p.jug.held) p.jug.held.jug = null; p.jug.held = p; p.jug.wait = 0;
    } else if (phase === 'snow') {
      if (cloud.hit(x, y) < 1 || mouldAt(x, y, () => true, 1.4) >= 0) { p.cloud = true; sfx.pup(); } else return true;
    } else if (phase === 'hand') {
      const l = lollyAt(x, y);
      if (l) { p.lolly = l; if (l.held) l.held.lolly = null; p.was = sel === l; l.held = p; rack.attach(l.o); sfx.pup(); }
      else { const f = friendAt(x, y); if (f && sel) { offerTo(sel, f); return true; } if (f) { pulse(f); poke(s, f.g); } return true; }
    } else return true;
    game.ptr.set(id, p); return true;
  };
  P.move = (p, x, y) => { if (!(p.jug || p.cloud || p.lolly)) return phase !== 'gate' && phase !== 'block'; p.far += Math.hypot(x - p.x, y - p.y); p.x = x; p.y = y; if (p.jug) pourStep(0, game.t); else if (p.lolly) lollyStep(0, game.t); return true; };
  P.up = (p) => {
    if (p.jug) { const j = p.jug; j.held = null; j.wait = p.mould ? 0.7 : 0.25; if (p.mould) j.gulp = p.t < 0.5 ? 0.55 : 0; if (!p.mould && p.far < 14) j.hopT = 0; return true; }
    if (p.cloud) { P.blow = p.t < 0.4 ? 0.8 : 0.1; cloud.wait = 1.1; return true; }
    if (p.lolly) {
      const l = p.lolly; l.held = null; if (l.given || phase !== 'hand') return true;
      const f = p.far < 14 ? null : friendAt(p.x, p.y, 1.25);
      if (f) offerTo(l, f); else if (p.far < 14 && !p.was) { if (sel && sel !== l) goBack(sel); sel = l; } else goBack(l);
      return true;
    }
    return phase !== 'gate' && phase !== 'block';
  };
  P.hold = (p, dt) => phase !== 'gate' && phase !== 'block';
  P.touches = (x, y) => phase === 'pour' ? !!jugAt(x, y) || mouldAt(x, y, () => true) >= 0 : phase === 'snow' ? cloud.hit(x, y) < 1 || mouldAt(x, y, () => true, 1.4) >= 0 : phase === 'hand' ? !!lollyAt(x, y) || !!friendAt(x, y) : false;

  P.update = (dt, t) => {
    if (phase === 'pour' || phase === 'poured' || jugs.some((j) => j.e > 0)) pourStep(dt, t);
    if (phase === 'snow') snowStep(dt);
    if (lollies.length) lollyStep(dt, t);
  };

  // ---------------------------------------------------------------- help
  P.hint = () => {
    if (phase === 'pour') { const j = nextJug(), m = nextMould(); if (j && m) fx.ghostPath([j.o.position.clone(), V3(m.x + 0.3, 1.75, 0.2)], { mode: 'drag', maxDur: 2.45 }); return true; }
    if (phase === 'snow') { const m = moulds.find((q) => !q.frozen); fx.ghostPath([cloud.pos.clone(), V3(m ? m.x : 0, 2.5, 0.2)], { mode: 'drag', maxDur: 2.45 }); return true; }
    if (phase === 'hand') { const f = friends.find((q) => !q.lolly), l = f && lollies[f.want]; if (l) fx.ghostPath([l.o.getWorldPosition(V3(0, 0, 0)), f.g.position.clone().setY(1.0)], { mode: 'drag', maxDur: 2.45 }); return true; }
    return phase !== 'gate' && phase !== 'block';
  };
  P.nudge = (step) => {
    if (phase === 'pour') { const j = nextJug(); if (j) { j.hopT = 0; if (step >= 2) s.wait(0.9).then(() => { if (!j.held) j.hopT = 0; }); } return true; }
    if (phase === 'snow') { cloud.hop(); return true; }
    if (phase === 'hand') { const f = friends.find((q) => !q.lolly); if (f) { pulse(f); hop(s, f.g, 0.25, 0.4); } return true; }
    return phase !== 'gate' && phase !== 'block';
  };
  P.errorless = () => { if (phase === 'hand') { const f = friends.find((q) => !q.lolly), l = f && lollies[f.want]; if (l) l.call = true; return true; } return P.owns; };

  P.after = async () => {
    if (phase === 'poured') for (const j of jugs) game.fadeAway(j.o, 0.5); // empty: out of the way
    if (phase === 'frozen') { const c = cloud; c.away = true; game.tools = game.tools.filter((q) => q !== c); game.tool = null; s.anim(1.6, (_, p) => { c.goal = null; c.home.set(1.95 + p * 0.5, 2.95 + p * 3.4, -0.5 - p * 2); c.pos.copy(c.home); c.update(0.016, game.puffs, game.flakes); }).then(() => stage.remove(c.obj)); }
    if (phase === 'gate') { game.clearTools(); }
    if (phase === 'block') { game.clearTools(); setFace(seal.obj.userData.face, 'happy'); seal.obj.userData.noLook = false; }
  };
  P.aside = V3(0.1, 0, BZ + 0.1);
  P.finale = () => { phase = 'end'; };

  // ---------------------------------------------------------------- playing by itself
  P.auto = (wrongFirst) => {
    if (phase === 'gate' || phase === 'block') return false;
    if (game.autoBusy || game.busy) return true;
    const go = async (from, to, hold) => { game.autoBusy = true; const a = project(from), id = 'auto'; game.down(id, a.x, a.y); await s.anim(0.5, (_, p) => { const b = project(to), e = smooth(0, 1, p); game.move(id, a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e); }); await s.wait(hold); game.up(id); game.autoBusy = false; };
    if (phase === 'pour') { const j = nextJug(), m = nextMould(); if (j && m) go(j.o.position.clone(), V3(m.x + 0.5, 1.95, 0), 1.95); }
    else if (phase === 'snow') { const m = moulds.find((q) => !q.frozen); if (m) go(cloud.pos.clone(), V3(m.x, 2.6, 0.05), 1.35); }
    else if (phase === 'hand') { const f = friends.find((q) => !q.lolly); if (!f) return true; const l = lollies.find((q) => !q.given && !q.busy && (q.i === f.want) !== !!(wrongFirst || (game.cur && game.cur.wrong === 0 && !P.erred && (P.erred = 1)))); if (l) go(l.o.getWorldPosition(V3(0, 0, 0)), f.g.position.clone().setY(1.0), 0.05); }
    return true;
  };
  return P;
}
const _e = new T.Euler(), UPRIGHT = new T.Quaternion(), LYING = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(V3(0, 0, 1), V3(1, 0, 0), V3(0, 1, 0)));
