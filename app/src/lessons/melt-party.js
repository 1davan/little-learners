// Ice rescue, level 3: warm and cold both ways, on one snowy yard at night.
//   1 pour    three jugs, three clear moulds: she tips juice in (the level rises, two juices in one mould mix)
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
import { LOOKS, makeSnow, makeFire, Puddle, pool } from './melt-stage.js';
import { play } from './melt.js';

const V3 = (x, y, z) => new T.Vector3(x, y, z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const _a = new T.Vector3(), _b = new T.Vector3(), _q = new T.Quaternion(), UPV = new T.Vector3(0, 1, 0);

const GX = 4.9, GZ = -1.9, RIM = 1.33, MX = [-1, 0, 1];
const JUICE = [{ c: 0xf4435e, fruit: 'berry' }, { c: 0xff9a2e, fruit: 'orange' }, { c: 0x9b5de0, fruit: 'grape' }];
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
function capGeo(seg = 28) { const pos = [0, 0, 0], idx = [], v = V3(0, 0, 0); for (let s = 0; s < seg; s++) { ringPt((s / seg) * Math.PI * 2, v); pos.push(v.x * HW, 0, v.z * HD); idx.push(0, 1 + (s + 1) % seg, 1 + s); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
const SHELL_V = 'varying vec3 vN, vV, vP; void main() { vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }';
const SHELL_F = `varying vec3 vN, vV, vP; uniform float uFz;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 N = normalize(vN), V = normalize(vV); float nv = abs(dot(N, V));
  float a = mix(0.14, 0.85, pow(1.0 - nv, 1.6)); vec3 c = mix(vec3(0.86, 0.95, 1.0), vec3(0.62, 0.84, 0.97), 1.0 - nv);
  float s = smoothstep(0.02, 0.05, vP.x + 0.21) - smoothstep(0.02, 0.05, vP.x + 0.12); s *= smoothstep(-0.86, -0.8, vP.y) * (1.0 - smoothstep(-0.2, -0.12, vP.y)) * step(0.0, vP.z);
  c = mix(c, vec3(1.0), s); a = max(a, s * 0.7);
  float f = smoothstep(1.02 - uFz * 1.15, 1.25 - uFz * 1.15, n(vP.xy * 7.0) * 0.6 + n(vP.xy * 21.0) * 0.4); // frost creeping over the glass
  c = mix(c, vec3(0.97, 0.99, 1.0), f); a = max(a, f * 0.62 * uFz);
  gl_FragColor = vec4(c, a);
#include <colorspace_fragment>
}`;
let G = null;
const geos = () => G || (G = { shell: bodyGeo(0.04, 0.07), juice: bodyGeo(0), cap: capGeo(), stream: (() => { const g = new T.CylinderGeometry(1, 0.8, 1, 10); g.translate(0, -0.5, 0); return g; })() }, Object.values(G).forEach((g) => { g.userData.shared = true; }), G);

class Mould {
  constructor(x, parent) {
    const S = geos(); this.x = x; this.amt = 0; this.fz = 0; this.col = new T.Color(0xffffff); this.full = false; this.frozen = false;
    const g = (this.g = new T.Group()); g.position.set(x, RIM, 0); parent.add(g);
    this.u = { uFz: { value: 0 } };
    const sh = (this.shell = new T.Mesh(S.shell, new T.ShaderMaterial({ vertexShader: SHELL_V, fragmentShader: SHELL_F, uniforms: this.u, transparent: true, depthWrite: false, side: T.DoubleSide }))); sh.renderOrder = 3; sh.userData.sh = 1; g.add(sh);
    this.jg = S.juice.clone(); this.base = S.juice.attributes.position.array;
    this.juice = new T.Mesh(this.jg, toonUnique(0xffffff)); this.juice.userData.sh = 1; this.juice.visible = false; g.add(this.juice);
    this.cap = new T.Mesh(S.cap, toonUnique(0xffffff)); this.cap.userData.sh = 1; this.cap.visible = false; g.add(this.cap);
    this.mound = mesh(geo.sphere(1, 18, 12), 0xf6faff, { outline: 0.02 }); this.mound.position.y = 0.03; this.mound.visible = false; g.add(this.mound);
  }
  get level() { return -0.97 + 0.9 * this.amt; }
  pour(col, a, t) {
    a = Math.min(a, 1 - this.amt); if (a <= 0) return 0;
    this.col.lerp(col, this.amt ? a / (this.amt + a) : 1); this.amt += a; this.draw(t); return a;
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

export function party(game) {
  const P = { game };
  const s = game.s, stage = game.stage, L = LOOKS[2];
  let phase = '', moulds = [], jugs = [], friends = [], lollies = [], stream, cloud, rack, gate, seal, sel = null, scene = 'A';

  // ---------------------------------------------------------------- cameras
  const VIEWS = {
    A: (n) => ({ pos: V3(-0.1, 2.5, n ? 9.2 : 7.5), look: V3(-0.1, n ? 1.35 : 1.25, 0) }),
    B: (n) => ({ pos: V3(GX, 2.45, n ? 8.0 : 7.0), look: V3(GX, 1.35, -1) }),
    C: (n) => ({ pos: V3(2.75, 2.6, n ? 10.4 : 8.4), look: V3(2.75, 1.35, 0) }),
    D: (n) => ({ pos: V3(n ? 1.7 : 1.9, 2.5, n ? 10.4 : 8.3), look: V3(n ? 1.7 : 1.9, 1.35, 0) }),
  };
  game.view = () => VIEWS[scene](innerWidth / innerHeight < 1.5);
  const see = (k, dur = 0.9) => { scene = k; const v = game.view(); game.busyCam = true; Promise.resolve(game.glideCamera(v.pos, v.look, dur)).then(() => { game.busyCam = false; }); };

  // ---------------------------------------------------------------- the yard
  P.build = () => {
    const snow = makeSnow(2, { back: -8.6, n: 5 }); snow.children[0].position.x = 2; stage.add(snow);
    const v = game.view(); setCamera(v.pos, v.look);
    const onSize = () => { if (!game.busyCam && game.view) { const q = game.view(); setCamera(q.pos, q.look); } };
    addEventListener('resize', onSize); game.offs.push(() => removeEventListener('resize', onSize));
    if (game.pip) { game.pip.position.set(-2.95, 0, 1.6); game.pip.rotation.y = 0.6; game.pip.scale.setScalar(0.56); game.pip.userData.baseScale = 0.56; }
    const walls = [GX - 2.95, GX - 5.6, GX - 8.25, GX - 10.9, GX + 2.95, GX + 5.6].map((x, i) => ({ x, z: GZ - 0.1, ry: i % 2 ? Math.PI : 0, s: [1, 0.85, 1] }));
    const w = scInstances('prop_melt_wall', 'prop_melt_wall', walls, { tint: 0xeaf1ff, ink: 0.02 }); if (w) stage.add(w);
    gate = propModel('prop_melt_gate'); gate.position.set(GX, 0, GZ); stage.add(gate);
    const fire = (game.fire = makeFire(2)); fire.scale.setScalar(0.72); fire.position.set(2.15, 0, -0.95); stage.add(fire);
    // the rack, its moulds and the jugs
    rack = new T.Group(); rack.add(propModel('prop_melt_rack')); stage.add(rack);
    moulds = MX.map((x) => new Mould(x, rack));
    JUICE.forEach((j, i) => {
      const o = new T.Group(), m = propModel('prop_melt_jug', { tint: j.c }), k = 0.66, mm = m.userData.model;
      for (const f of ['berry', 'orange', 'grape']) mm.userData.wear(f, f === j.fruit);
      m.scale.setScalar(k); m.position.set(-0.08 * k, -0.51 * k, 0); o.add(m); stage.add(o);
      const home = V3([-1.55, 0, 1.55][i], 0.51 * k, 2.3); o.position.copy(home);
      jugs.push({ o, mm, home, col: new T.Color(j.c), amt: 1, e: 0, k: -1, held: null, spout: V3((-0.6 - 0.08) * k, (1.06 - 0.51) * k, 0), wait: 0, hopT: -1, hit: 0.62, i });
    });
    stream = new T.Mesh(geos().stream, toonUnique(0xffffff)); stream.visible = false; stream.userData.sh = 1; stage.add(stream);
    // three friends behind the gate
    [['penguin', 1.6, -1.05, -3.35], ['bear', 1.65, 0, -3.95], ['bunny', 1.85, 1.05, -3.35]].forEach(([who, h, x, z], i) => {
      const g = game.friend(who, h); g.position.set(GX + x, 0, z); g.rotation.y = -x * 0.12; stage.add(g); g.updateMatrixWorld(true);
      const a = g.userData.anchors, b = (g.userData.arms || g.userData.wings)[1], hand = b.worldToLocal(V3(...a.handR).applyMatrix4(g.matrixWorld));
      friends.push({ g, hand, i, spot: V3([3.45, 4.95, 6.4][i], 0, [0.05, -0.1, 0.05][i]), via: V3(GX + x * 0.55, 0, GZ), lolly: null }); game.friends.push(g);
    });
    // the gate's sheet of ice, and the last frozen one, already waiting in the corner
    const ice = new Ice({ w: 2.86, h: 2.68, d: 0.42, inner: null, N: 20, seed: 5, bubbles: 14, tint: L.tint }); ice.group.position.set(GX, 0, GZ); ice.zf = 0.21; ice.spec = {}; ice.obj = null;
    stage.add(ice.group); ice.shade = pool(L.contact, 3.2, 1.6, 0.35); ice.group.add(ice.shade);
    seal = game.makeBlock({ who: 'seal', h: 1.7 }, 11, V3(-7.8, 0, 0.75));
    game.blocks = [ice, seal]; game.plan = [];
    game.puddle.mesh.position.set(0, 0.02, 0.35);
    const p2 = (P.puddle2 = new Puddle(2)); p2.mesh.position.set(GX, 0.02, GZ + 0.55); stage.add(p2.mesh); game.puddles.push(p2);
  };

  // ---------------------------------------------------------------- rounds
  P.start = (r) => {
    phase = ['pour', 'snow', 'gate', 'hand', 'block'][r]; sel = null; P.keep = false; P.owns = phase !== 'gate' && phase !== 'block';
    game.ice = null; game.phase = 'party';
    if (r < 4) game.demoDone = false; // a new thing to do: show it once
    if (phase === 'snow') {
      cloud = game.addTool('cloud', V3(1.95, 2.95, 0.55)); cloud.small = 1; cloud.big = 0.01; cloud.size = 0.01; s.anim(0.45, (_, p) => { cloud.size = Math.max(0.01, Ease.back(p)); });
    }
    if (phase === 'gate') { game.puddle0 = game.puddle; game.puddle = P.puddle2; see('B'); offer(['sun', 'snowball', 'icecream'], [2, 0, 1], GX, 1.35); game.begin(game.blocks[0]);
      if (game.pip) game.walk(game.pip, [V3(innerWidth / innerHeight < 1.5 ? -2.45 : -2.8, 0, -1.2)]).then(() => turn(game.pip, 0.45)); } // out of the way of the last block, by the wall
    if (phase === 'hand') wishes();
    if (phase === 'block') {
      see('D'); game.puddle = game.puddle0;
      s.anim(0.45, (e) => { rack.position.z = -1.3 * e; }, Ease.inOut);
      const g = seal.group.position, a = g.clone(); game.snd.slide();
      s.anim(1.5, (_, p) => { const u = p < 0.2 ? p * p * 2.5 : p - 0.1, e = 1 - (1 - u / 0.9) ** 2; g.x = a.x * (1 - e); });
      offer(['cocoa', 'ice', 'cloud'], [1, 2, 0], 0.62, 2.35, 1.62); game.begin(seal);
    }
    game.cue();
  };
  function offer(ids, order, x, z, gap = 1.75) {
    ids.forEach((id, i) => { const heap = id === 'icecream', t = game.addTool(id, V3(x + (order[i] - 1) * gap, 0, z), heap, 0.82); if (heap) s.anim(0.38, (_, p) => { t.stand.scale.setScalar(Math.max(0.01, Ease.back(p))); }); if (t.floats) t.home.y = t.r + 0.16; t.pos.copy(t.home); t.size = t.big = 0.01; s.wait(0.05 * order[i]).then(() => s.anim(0.38, (_, p) => { t.size = Math.max(0.01, Ease.back(p)); })); });
    game.tool = null;
  }
  P.prompt = () => ({ pour: 'Pour the juice!', snow: 'Make it snow!', hand: 'Match the colours!' })[phase] || ((game.tool && game.tool.hot) ? (phase === 'gate' ? 'Melt the gate!' : 'Rub the ice!') : 'Find the hot one!');
  P.minY = () => 0.34;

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
          let b = -1, bd = 0.62; if (f.y > 1.22) moulds.forEach((m, i) => { const d = Math.abs(f.x - m.x - 0.42) - (i === k ? 0.12 : 0); if (!m.full && d < bd) { bd = d; b = i; } });
          if (b >= 0) k = b; want = b >= 0 ? 1 : 0;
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
        const w = e * (p && !p.mould ? 0.82 : 1); _a.x += (px - _a.x) * w; _a.y += (py - _a.y) * w; _a.z += (0 - _a.z) * w;
      }
      if (j.hopT >= 0) { j.hopT += dt / 0.6; if (j.hopT >= 1) j.hopT = -1; else _a.y = Math.max(_a.y, j.home.y + 0.3 * Math.sin(j.hopT * Math.PI)); }
      j.o.position.copy(_a); j.o.rotation.z = th;
      if (want && j.e > 0.8 && k >= 0) {
        const m = moulds[k], a = m.pour(j.col, dt / POUR_T, t);
        if (a > 0) { j.amt = Math.max(0, j.amt - a); run = { j, m, k }; if (p) p.did = true; }
        if (m.amt > 0.9 && !m.full) { filled(m); if (j.amt < 0.16) j.amt = 0; } // near enough is full: she never has to go back for a drop
        if (j.amt <= 0.012) { j.amt = 0; j.mm.userData.wear('juice', false); if (p) { p.jug = null; j.held = null; } j.gulp = 0; j.wait = 0.15; }
      }
    }
    // the last drops: what is left in the jugs always fills what is left in the moulds
    stream.visible = !!run;
    if (run) {
      const { j, m } = run, c = Math.cos(j.o.rotation.z), sn = Math.sin(j.o.rotation.z);
      const sx = j.o.position.x + j.spout.x * c - j.spout.y * sn, sy = j.o.position.y + j.spout.x * sn + j.spout.y * c, y1 = RIM + m.level, r = 0.052 + Math.sin(t * 21) * 0.005;
      stream.position.set(sx + (m.x - sx) * 0.5, sy - 0.02, 0); stream.scale.set(r, Math.max(0.02, sy - y1 - 0.02), r); stream.rotation.z = Math.atan2(m.x - sx, sy - y1) * 0.5; stream.material.color.copy(j.col);
      game.snd.rub(0.8, 'pour');
    }
    if (moulds.every((m) => m.full) && phase === 'pour') { phase = 'poured'; for (const j of jugs) { j.held = null; j.gulp = 0; } game.payoffP = s.wait(0.75); game.success(V3(0, 1.2, 0), '', { still: 0 }); }
  }
  function filled(m) {
    m.full = true; const a0 = m.amt; s.anim(0.25, (e) => { m.amt = a0 + (1 - a0) * e; m.draw(); }); game.snd.clink();
    const l = (m.lolly = propModel('prop_melt_lolly', { tint: m.col.getHex() })), mm = l.userData.model; body(mm, false);
    const o = new T.Group(); o.add(l); rack.add(o); o.position.set(m.x, RIM + 1.0, 0); m.stick = o; m.lo = o;
    s.anim(0.34, (_, p) => { o.position.y = RIM - 0.05 + 1.0 * (1 - p * p); }).then(() => sfx.tick && sfx.tick());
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
    see('C'); const order = [1, 2, 0];
    lollies = moulds.map((m, i) => ({ o: m.lo, m, i, col: m.col, home: V3(m.x, RIM - 0.05, 0), given: false, flip: 0, held: null, up: 0 }));
    friends.forEach((f, i) => {
      f.want = order[i]; f.lolly = null; const w = (f.wish = new T.Group()), c = moulds[f.want].col.getHex();
      const b = mesh(geo.sphere(1, 24, 16), 0xffffff, { outline: 0.025 }); b.scale.set(0.5, 0.56, 0.12); w.add(b);
      const l = propModel('prop_melt_lolly', { tint: c }); l.scale.setScalar(0.56); l.rotation.z = Math.PI - 0.18; l.position.set(-0.04, -0.13, 0.17); w.add(l);
      for (const [x, y, r] of [[-0.3, -0.62, 0.1], [-0.42, -0.8, 0.06]]) { const q = mesh(geo.sphere(1, 12, 10), 0xffffff, { outline: 0.02 }); q.scale.set(r, r, r * 0.5); q.position.set(x, y, 0); w.add(q); }
      w.traverse((q) => { if (q.isMesh) { q.castShadow = false; q.userData.sh = 1; q.receiveShadow = false; } });
      w.position.set(f.spot.x + 0.42, f.g.userData.tall + 0.95, f.spot.z); w.scale.setScalar(0.001); stage.add(w); f.t0 = 0;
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
    }
    for (const f of friends) if (f.holds) { const o = f.g.userData.pose; o.fwd = 1.15; o.upR = Math.max(o.upR, 0.32); inHand(f, f.holds.position, f.holds.quaternion); }
    for (const f of friends) if (f.wish) { f.wish.position.y = f.g.userData.tall + 0.95 + Math.sin(t * 1.8 + f.i) * 0.03; f.wish.position.x = f.g.position.x + 0.42; }
  }
  async function goBack(l) { // out of her hand and into its mould again, from above
    l.busy = true; if (sel === l) sel = null; const a = l.o.position.clone(), r0 = l.o.rotation.z, up = l.home.clone().setY(RIM + 1.12);
    await s.anim(0.38, (_, p) => { const e = Ease.inOut(p); l.o.position.lerpVectors(a, up, e); l.o.rotation.z = r0 * (1 - e); });
    await s.anim(0.22, (_, p) => { l.o.position.lerpVectors(up, l.home, p * p); }); l.flip = 0; l.o.rotation.z = 0; l.busy = false; game.snd.clink();
  }
  function offerTo(l, f) {
    if (sel === l) sel = null;
    const c = moulds[f.want].col, d = Math.abs(c.r - l.col.r) + Math.abs(c.g - l.col.g) + Math.abs(c.b - l.col.b);
    if (l.i !== f.want && d < 0.12) { const o = friends.find((q) => q.want === l.i && !q.lolly); if (o) o.want = f.want; f.want = l.i; } // the same colour is the same colour
    if (l.i !== f.want) { goBack(l); pulse(f); game.redirect('Match the colours!', { obj: f.g }); return; }
    give(l, f);
  }
  const pulse = (f) => f.wish && s.anim(0.5, (_, p) => { f.wish.scale.setScalar(1 + 0.22 * Math.sin(p * Math.PI)); });
  // the lolly stays upright in the friend's paw, whatever the arm does
  const inHand = (f, at, q) => { const g = f.g, b = (g.userData.arms || g.userData.wings)[1]; b.updateWorldMatrix(true, false); at.copy(f.hand).applyMatrix4(b.matrixWorld); q.setFromEuler(_e.set(0.1, g.rotation.y, Math.PI + 0.12, 'YXZ')); at.y += 0.2; at.x += Math.sin(g.rotation.y) * 0.1; at.z += Math.cos(g.rotation.y) * 0.1; };
  async function give(l, f) {
    l.given = true; l.held = null; f.lolly = l; const g = f.g, u = g.userData, o = u.pose, hand = V3(0, 0, 0);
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
    if (phase === 'pour') { const j = nextJug(), m = nextMould(); if (j && m) fx.ghostPath([j.o.position.clone(), V3(m.x + 0.5, 1.95, 0.2)], { mode: 'drag', maxDur: 2.45 }); return true; }
    if (phase === 'snow') { const m = moulds.find((q) => !q.frozen); fx.ghostPath([cloud.pos.clone(), V3(m ? m.x : 0, 2.5, 0.2)], { mode: 'drag', maxDur: 2.45 }); return true; }
    if (phase === 'hand') { const f = friends.find((q) => !q.lolly), l = f && lollies[f.want]; if (l) fx.ghostPath([l.o.getWorldPosition(V3(0, 0, 0)), f.g.position.clone().setY(1.0)], { mode: 'drag', maxDur: 2.45 }); return true; }
    return phase !== 'gate' && phase !== 'block';
  };
  P.nudge = (step) => {
    if (phase === 'pour') { const j = nextJug(); if (j) { j.hopT = 0; if (step >= 2) { const q = fx.halo(j.o, 0.9); s.wait(3).then(q); } } return true; }
    if (phase === 'snow') { cloud.hop(); return true; }
    if (phase === 'hand') { const f = friends.find((q) => !q.lolly); if (f) { pulse(f); hop(s, f.g, 0.25, 0.4); } return true; }
    return phase !== 'gate' && phase !== 'block';
  };
  P.errorless = () => { if (phase === 'hand') { const f = friends.find((q) => !q.lolly), l = f && lollies[f.want]; if (l) game.addHalo(l.o, 0.7); return true; } return P.owns; };

  P.after = async () => {
    if (phase === 'poured') for (const j of jugs) game.fadeAway(j.o, 0.5); // empty: out of the way
    if (phase === 'frozen') { const c = cloud; c.away = true; game.tools = game.tools.filter((q) => q !== c); game.tool = null; s.anim(1.6, (_, p) => { c.goal = null; c.home.set(1.95 + p * 0.5, 2.95 + p * 3.4, -0.5 - p * 2); c.pos.copy(c.home); c.update(0.016, game.puffs, game.flakes); }).then(() => stage.remove(c.obj)); }
    if (phase === 'gate') { game.clearTools(); }
    if (phase === 'block') game.clearTools();
  };
  P.aside = V3(0.35, 0, 1.0);
  P.finale = () => { phase = 'end'; };
  P.objects = () => [...friends.map((f) => f.g)];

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
const _e = new T.Euler();
