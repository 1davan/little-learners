// The sleepy volcano himself: the Blender model (prop_volcano) brought to life. The game says how he feels; everything
// else (breath, huffs, trembles, blinks, the lean toward her finger) is worked out here every frame.
//   guy = makeVolcanoGuy(); scene.add(guy.g); guy.update(dt, t) every frame
//   guy.heat 0..1      how much of the stain (red with temper, blue with cold) is still on him
//   guy.reheat(...)    the stain comes: temper runs down from his lava hair, cold creeps up from the ground
//   guy.wipe(...)      her finger wipes the stain off exactly where it passes on screen (guy.cooled() = how much is gone)
//   guy.breath 0..1    how full of air he is
//   guy.mood 0..1      0 grumpy, 1 calm; guy.feel(name) plays one of the engine's faces instead, guy.feel(null) goes back
import * as T from '../three.js';
import { makeCreature, hasCreature } from '../engine/creature.js';
import { setFace } from '../engine/faces.js';
import { toonUnique } from '../engine/toon.js';
import { camera } from '../engine/stage.js';

const PINK = new T.Color(0xeeaaac);           // his calm colour, as painted in Blender (every shade of it can be stained)
const STAIN = { hot: new T.Color(0xe4553c), cold: new T.Color(0x86b3e6) };
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;

// ---------- his own faces (same numbers as engine/faces.js, so its springs, blinks and gaze carry on working) ----------
const GRUMPY = { w: 0.15, c: -0.075, up: 0, dn: 0, rot: 0.34, y: 0.0, bend: -0.2, on: 1, lid: 0.7, tilt: 0.34, arc: 0, cheeks: 1.5 };
const CALM = { w: 0.17, c: 0.11, up: 0, dn: 0, rot: 0, y: 0.1, bend: 0.6, on: 0, lid: 0.86, tilt: -0.12, arc: 0, cheeks: 1.1 };
const WORRIED = { w: 0.13, c: -0.07, up: 0, dn: 0, rot: -0.38, y: 0.07, bend: 0.6, on: 1, lid: 0.9, tilt: -0.3, arc: 0, cheeks: 1.4 };
// too hot: flushed, eyes half shut, brows up in the middle, mouth hanging open to pant
const BOILING = { w: 0.13, c: -0.02, up: 0.015, dn: 0.09, rot: -0.42, y: 0.06, bend: 0.6, on: 1, lid: 0.58, tilt: -0.3, arc: 0, cheeks: 2.1 };
const KEYS = Object.keys(GRUMPY);

let own = null;                                // his repaintable geometry, made once and reused (only one of him plays at a time)
function repaintable(u) {
  if (own) return own;
  const mesh = u.skin, ink = mesh.parent.children.find((o) => o.userData.outline && o.skeleton === mesh.skeleton && o.geometry.attributes.position.count === mesh.geometry.attributes.position.count);
  const copy = (g, color) => { const n = new T.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) n.setAttribute(k, a); n.setAttribute('color', color); n.setIndex(g.index); n.userData.shared = true; return n; };
  const src = mesh.geometry.attributes.color, N = src.count, P = mesh.geometry.attributes.position, NR = mesh.geometry.attributes.normal, SI = mesh.geometry.attributes.skinIndex, SW = mesh.geometry.attributes.skinWeight;
  const calm = new Float32Array(N * 3), k = new Float32Array(N), pos = new Float32Array(N * 3), bone = new Uint8Array(N), front = [];
  const v = new T.Vector3(), names = mesh.skeleton.bones.map((b) => b.name.replace(/[._]/g, ''));
  mesh.updateWorldMatrix(true, false);
  for (let i = 0; i < N; i++) {
    const r = src.getX(i), g = src.getY(i), b = src.getZ(i);
    calm[i * 3] = r; calm[i * 3 + 1] = g; calm[i * 3 + 2] = b;
    const a = r / PINK.r, c = g / PINK.g, d = b / PINK.b, m = (a + c + d) / 3;
    k[i] = Math.max(a, c, d) - Math.min(a, c, d) < 0.06 + 0.05 * m ? m : 0;       // (moss keeps its green)
    v.fromBufferAttribute(P, i);
    pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
    let best = 0, w = -1; for (let q = 0; q < 4; q++) if (SW.getComponent(i, q) > w) { w = SW.getComponent(i, q); best = SI.getComponent(i, q); }
    bone[i] = best;
    if (k[i] && NR.getZ(i) > 0.05) front.push(i);
  }
  // how high up him each spot is, 0 at the ground, 1 at the crater
  let lo = 1e9, hi = -1e9; for (let i = 0; i < N; i++) if (k[i]) { lo = Math.min(lo, pos[i * 3 + 1]); hi = Math.max(hi, pos[i * 3 + 1]); }
  const high = new Float32Array(N); for (let i = 0; i < N; i++) high[i] = clamp((pos[i * 3 + 1] - lo) / (hi - lo));
  const attr = new T.BufferAttribute(new Float32Array(calm), 3); attr.setUsage(T.DynamicDrawUsage);
  own = { skin: copy(mesh.geometry, attr), ink: ink ? copy(ink.geometry, attr) : null, attr, calm, k, pos, high, bone, names, front, N };
  return own;
}

export function makeVolcanoGuy() {
  const g = makeCreature('prop_volcano'), u = g.userData, B = u.bones, face = u.face, F = face.userData;
  const R = repaintable(u);
  const inkMesh = u.skin.parent.children.find((o) => o.userData.outline && o.skeleton === u.skin.skeleton && o !== u.layers.lava?.outline);
  u.skin.geometry = R.skin; if (inkMesh && R.ink) inkMesh.geometry = R.ink;
  const lava = u.layers.lava;
  if (lava) { lava.mesh.material = toonUnique(0xffffff, { vertexColors: true, emissive: 0xff5a18, emissiveIntensity: 0.3 }); lava.mesh.castShadow = false; }
  const cool = new Float32Array(R.N), mask = new Float32Array(R.N).fill(1), scr = new Float32Array(R.N * 3);
  const rest = {}; for (const [n, b] of Object.entries(B)) rest[n] = { p: b.position.clone(), q: b.quaternion.clone() };
  // named points on him, kept in the space of the bone that carries them
  const spots = {}; g.updateMatrixWorld(true);
  for (const n of ['mouth', 'crater', 'top', 'handL', 'handR']) spots[n] = (/hand/.test(n) ? B.body : B.head).worldToLocal(new T.Vector3(u.anchors[n][0], u.anchors[n][1], u.anchors[n][2] ?? 1.24));
  const mats = u.skin.skeleton.bones.map(() => new T.Matrix4());
  const want = { ...GRUMPY, quiver: 0 };
  let worry = 0, dirty = true, scrAt = -1, frame = 0, stain = STAIN.hot, tint = 1, boil = 0, flow = 1, flowV = 0, flowTo = -0.2, flowUp = false, flare = 0;
  // little springs: [value, speed]
  const sp = { leanX: [0, 0], leanY: [0, 0], turn: [0, 0], sq: [0, 0], armL: [0, 0], armR: [0, 0], nod: [0, 0] };
  const spring = (s, to, w, z, h) => { s[1] += ((to - s[0]) * w * w - 2 * z * w * s[1]) * h; s[0] += s[1] * h; return s[0]; };
  // how far the stain has run: a soft edge that moves down from the crater (or up from the ground)
  const spread = () => {
    const e = flowUp ? mix(-0.15, 1.15, flow) : mix(1.15, flowTo, flow);
    for (let i = 0; i < R.N; i++) { const q = smooth(e - 0.13, e + 0.13, R.high[i]); mask[i] = flowUp ? 1 - q : q; }
    dirty = true;
  };
  const _q = new T.Quaternion(), _e = new T.Euler(), _m = new T.Matrix4(), _v = new T.Vector3();

  const guy = {
    g, face, heat: 1, breath: 0, mood: 0, sleep: 0, blow: 0, shiver: 0, sip: 0,
    pull: { x: 0, y: 0, k: 0 },     // where her finger is on him (-1..1) and how firmly he leans into it
    arms: [0, 0], out: [0, 0],       // how far each paw lifts and spreads (radians); breathing and huffs add to it
    nod: 0, special: null, tucked: false, lean: 0, no: 0, worry: 0, pant: false, boiling: 0,
    feel(name) { guy.special = name; if (name) setFace(face, name); },
    huff(k = 1) { sp.sq[1] += 1.6 * k; u.kick(new T.Vector3((Math.random() - 0.5) * 2, 2.4 * k, 0), 1); },
    pat(k = 1) { sp.sq[1] -= 1.1 * k; },
    // a new worry: the stain runs over him in `sec` seconds (he is clean before, so nothing jumps). Temper stops at
    // height `to` (0 the ground, 1 the crater; below 0 = all of him)
    reheat(h, kind = 'hot', { sec = 0, to = -0.2 } = {}) { stain = STAIN[kind] || STAIN.hot; flowUp = kind === 'cold'; flowTo = to; cool.fill(0); tint = guy.heat = h; flow = sec ? 0 : 1; flowV = sec ? 1 / sec : 0; if (sec && !flowUp) flare = 1; spread(); },
    // rain (or sunshine) reaches every spot in this column of the screen, from y0 down, half px wide
    column(x, y0, half, amount) {
      guy.toScreen(); let got = 0;
      for (const i of R.front) {
        if (cool[i] >= 1 || scr[i * 3 + 1] < y0) continue;
        const d = Math.abs(scr[i * 3] - x) / half; if (d >= 1) continue;
        const was = cool[i]; cool[i] = Math.min(1, was + amount * smooth(1, 0.4, d)); got += cool[i] - was;
      }
      if (got) dirty = true; return got / R.front.length;
    },
    shake() { guy.no = 1; },
    // his body as Blender made it, for this moment only (the blanket is fitted to it; update() poses him again)
    toRest() { B.body.position.copy(rest.body.p); B.body.quaternion.copy(rest.body.q); B.body.scale.set(1, 1, 1); g.updateMatrixWorld(true); },
    clearWipe() { cool.fill(0); dirty = true; },
    // how much of the front she has wiped clean (0..1)
    cooled() { let s = 0, a = 1e-6; for (const i of R.front) { s += cool[i] * mask[i]; a += mask[i]; } return s / a; },
    // let the rest of the stain follow: every spot eases toward clean at this speed (per second)
    coolAll(amount) { for (let i = 0; i < R.N; i++) if (cool[i] < 1) cool[i] = Math.min(1, cool[i] + amount * (0.35 + cool[i])); dirty = true; },
    // Wipe along a line on the screen (px), r px wide. Returns how much new stain came off (share of his front).
    wipe(x0, y0, x1, y1, r, amount = 1) {
      guy.toScreen();
      const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1e-6; let got = 0;
      for (const i of R.front) {
        if (cool[i] >= 1) continue;
        const px = scr[i * 3] - x0, py = scr[i * 3 + 1] - y0, t = clamp((px * dx + py * dy) / L2), d = Math.hypot(px - dx * t, py - dy * t) / r;
        if (d >= 1) continue;
        const was = cool[i]; cool[i] = Math.max(was, Math.min(1, was + amount * smooth(1, 0.55, d))); got += cool[i] - was;
      }
      if (got) dirty = true;
      return got / R.front.length;
    },
    // Is this screen point on him (or within r px of him)?
    near(x, y, r = 30) { guy.toScreen(); for (let j = 0; j < R.front.length; j += 3) { const i = R.front[j]; if (Math.abs(scr[i * 3] - x) < r && Math.abs(scr[i * 3 + 1] - y) < r) return true; } return false; },
    // a line of spots down his front, for things that run over his skin: [sx, y] pairs (sx = share of his half width there)
    trail(line) { return line.map(([x, y]) => { let best = 0, bd = 1e9; for (const i of R.front) { const d = Math.hypot(R.pos[i * 3] - x, R.pos[i * 3 + 1] - y) - R.pos[i * 3 + 2] * 0.15; if (d < bd) { bd = d; best = i; } } return best; }); },
    spot(i, out) { const b = u.skin.skeleton.bones[R.bone[i]]; return out.set(R.pos[i * 3], R.pos[i * 3 + 1], R.pos[i * 3 + 2]).applyMatrix4(u.skin.bindMatrix).applyMatrix4(u.skin.skeleton.boneInverses[R.bone[i]]).applyMatrix4(b.matrixWorld); },
    toScreen() {
      if (scrAt === frame) return; scrAt = frame;
      g.updateMatrixWorld(true);
      const sk = u.skin.skeleton, vp = _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), b0 = u.skin.bindMatrix;
      sk.bones.forEach((b, i) => mats[i].multiplyMatrices(vp, b.matrixWorld).multiply(sk.boneInverses[i]).multiply(b0));
      const W = innerWidth / 2, H = innerHeight / 2;
      for (const i of R.front) {
        const e = mats[R.bone[i]].elements, x = R.pos[i * 3], y = R.pos[i * 3 + 1], z = R.pos[i * 3 + 2], w = e[3] * x + e[7] * y + e[11] * z + e[15];
        scr[i * 3] = W + W * (e[0] * x + e[4] * y + e[8] * z + e[12]) / w; scr[i * 3 + 1] = H - H * (e[1] * x + e[5] * y + e[9] * z + e[13]) / w;
      }
    },
    // a point on him in the world: 'mouth', 'crater', 'handL', 'handR', 'top'
    at(name, out = new T.Vector3()) {
      return (/hand/.test(name) ? B.body : B.head).localToWorld(out.copy(spots[name]));
    },
    update(dt, t) {
      frame++;
      const h = Math.min(dt, 1 / 30), hot = guy.heat, up = guy.breath, zz = guy.sleep;
      // ---- paint ----
      if (flow < 1) { flow = Math.min(1, flow + dt * flowV); spread(); }
      if (Math.abs(tint - hot) > 0.002) { tint = Math.abs(hot - tint) < 0.01 ? hot : mix(tint, hot, Math.min(1, dt * 7)); dirty = true; }
      if (dirty) {
        const A = R.attr.array, C = R.calm;
        for (let i = 0; i < R.N; i++) {
          const m = R.k[i]; if (!m) continue;
          const s = tint * (1 - cool[i]) * mask[i], j = i * 3;
          A[j] = C[j] + (stain.r * m - C[j]) * s; A[j + 1] = C[j + 1] + (stain.g * m - C[j + 1]) * s; A[j + 2] = C[j + 2] + (stain.b * m - C[j + 2]) * s;
        }
        R.attr.needsUpdate = true; dirty = false;
      }
      // ---- body: he fills with air, trembles while he is cross, leans into her finger ----
      const cross = (1 - guy.mood) * (1 - zz) * (1 - 0.85 * Math.max(worry, boil)) * (guy.special && guy.special !== 'angry' ? 0 : 1);
      const idle = Math.sin(t * (1.5 + cross * 1.6) * (1 - zz * 0.35)) * (0.012 + zz * 0.02);
      const sq = spring(sp.sq, 0, 15, 0.32, h);
      guy.no = Math.max(0, guy.no - h * 1.5); const noYaw = Math.sin(guy.no * 15) * 0.16 * guy.no;
      const lx = spring(sp.leanX, -guy.pull.x * guy.pull.k * 0.11 - guy.lean, 9, 0.75, h), ly = spring(sp.leanY, guy.pull.y * guy.pull.k * 0.07, 9, 0.75, h);
      const nod = spring(sp.nod, guy.nod + zz * 0.09 - up * 0.09 + guy.blow * 0.08, 7, 0.9, h);
      const jit = cross * (0.006 + 0.009 * up) * Math.sin(t * 34) + guy.shiver * 0.016 * Math.sin(t * 46);
      const wide = 1 + up * 0.1 + idle * 0.6 - sq * 0.22, tall = 1 + up * 0.055 + idle + sq * 0.4;
      const b = B.body, hd = B.head;
      b.position.copy(rest.body.p); b.position.x += jit;
      b.quaternion.copy(_q.setFromEuler(_e.set(ly * 0.4, 0, lx * 0.6 + Math.sin(t * 0.9) * 0.008))).multiply(rest.body.q);
      b.scale.set(wide, tall, wide);
      hd.position.copy(rest.head.p);
      hd.quaternion.copy(_q.setFromEuler(_e.set(nod + ly * 0.6, lx * -0.5 + noYaw, lx + Math.sin(t * 0.7 + 1) * 0.014 * (1 - zz) + jit * 0.8))).multiply(rest.head.q);
      const hs = 1 - up * 0.02; hd.scale.set(hs, hs, hs);
      for (const [i, n] of [[0, 'armL'], [1, 'armR']]) {
        // (turned about his own axes: x lifts the paw up in front of him, y swings it out to the side)
        const free = guy.tucked ? 0 : 1, a = spring(sp[n], free * (guy.arms[i] + up * 0.22 + cross * 0.16 * Math.max(0, Math.sin(t * 3.1 + i * 0.5)) + sq * 0.4), 9, 0.6, h);
        B[n].quaternion.copy(_q.setFromEuler(_e.set(-a, (i ? 1 : -1) * free * (guy.out[i] + up * 0.12), 0, 'YXZ'))).multiply(rest[n].q);
      }
      // ---- hair of lava: tall and flickering when hot, a small sleepy curl when calm ----
      flare = Math.max(0, flare - dt * 0.6); const up1 = Math.sin(Math.min(1, flare) * Math.PI);
      const fl = 0.86 + 0.34 * up1 + 0.22 * hot * (stain === STAIN.hot ? 1 : 0) + 0.12 * up - 0.12 * zz, wob = 0.03 + 0.05 * cross;
      B.tuft1.scale.set(fl * (1 - wob * 0.6 * Math.sin(t * 5.3)), fl * (1 + wob * Math.sin(t * 6.1)), fl);
      if (lava) { const m = lava.mesh.material, k = (0.16 + 0.3 * hot + 0.1 * up + 0.35 * up1) * (1 + 0.12 * Math.sin(t * 4.7)); m.emissiveIntensity = Math.max(0.1, k - zz * 0.08); }
      // ---- face ----
      if (guy.special) { want.quiver = 0; return; }
      const m = smooth(0, 1, guy.mood), inn = smooth(0.02, 0.4, up) * (1 - guy.blow), out = guy.blow;
      worry += (guy.worry - worry) * Math.min(1, dt * 3); boil += (guy.boiling - boil) * Math.min(1, dt * 3);
      for (const k of KEYS) want[k] = mix(mix(mix(GRUMPY[k], WORRIED[k], worry), BOILING[k], boil), CALM[k], m);
      want.dn += boil * (1 - m) * 0.035 * Math.sin(t * 7);
      if (guy.pant) guy.sip = 0.55 + 0.45 * Math.sin(t * 6);
      want.lid = mix(want.lid, 0.55, Math.max(inn, out) * 0.7) - zz * 0.7;
      want.w = mix(mix(want.w, 0.07, inn), 0.085, out) - guy.sip * 0.08; want.c = mix(want.c, 0, Math.max(inn, out, guy.sip));
      want.up = 0.022 * inn + 0.055 * out + 0.03 * guy.sip; want.dn = 0.028 * inn + 0.085 * out + 0.035 * guy.sip;
      want.cheeks = want.cheeks + up * 0.7;
      want.quiver = cross * 0.7;
      F.want = want;
      if (F.emotion !== 'own') { F.emotion = 'own'; F.since = 0; }
      const shut = zz > 0.6 ? 0.05 : 1; for (const e of F.eyes) e.scale.set(1, shut, 1);
    },
  };
  return guy;
}
export const hasVolcano = () => hasCreature('prop_volcano');
