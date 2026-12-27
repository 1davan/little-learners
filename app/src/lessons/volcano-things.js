// Everything around the sleepy volcano: smoke and hearts, the flowers her breaths grow, rain, the things she can give him
// (rain cloud, sun, drink, friend, leaf blanket), the thought cloud, the seven lullaby stars and the soft dusk.
import * as T from '../three.js';
import { toonUnique, inkOutline } from '../engine/toon.js';
import { makeCreature, hasCreature } from '../engine/creature.js';
import { setFace } from '../engine/faces.js';
import { makeDinoBaby } from '../models/dinos.js';
import { scMesh, scInstances, scProp, glow } from '../engine/scenery.js';
import { camera } from '../engine/stage.js';

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a);
const M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), S = new T.Vector3(), E = new T.Euler(), HIDE = new T.Matrix4().makeScale(0, 0, 0);

// ---------- smoke: soft round puffs, all in one draw ----------
export function makePuffs(n = 44) {
  const m = new T.InstancedMesh(new T.SphereGeometry(1, 12, 9), toonUnique(0xffffff, { transparent: true, opacity: 0.86 }), n);
  m.frustumCulled = false; m.castShadow = false; m.renderOrder = 40;
  const list = Array.from({ length: n }, () => ({ on: false, p: new T.Vector3(), v: new T.Vector3(), t: 0, life: 1, r: 0.1, sq: 1, open: 0.3 }));
  const C = new T.Color(); let next = 0;
  for (let i = 0; i < n; i++) { m.setMatrixAt(i, HIDE); m.setColorAt(i, C.set(0xffffff)); }
  return {
    g: m,
    // from: where, vel: how it leaves, r: its full size, life in seconds, open: how much of its life it goes on swelling
    add(from, vx, vy, vz, r, life, color = 0xffffff, open = 0.3) {
      const i = next = (next + 1) % n, q = list[i]; q.on = true; q.p.copy(from); q.v.set(vx, vy, vz); q.r = r; q.life = life; q.t = 0; q.sq = rnd(0.85, 1); q.open = open;
      m.setColorAt(i, C.set(color)); m.instanceColor.needsUpdate = true;
    },
    update(dt) {
      let any = false;
      for (let i = 0; i < n; i++) {
        const q = list[i]; if (!q.on) continue;
        any = true; q.t += dt; const k = q.t / q.life;
        if (k >= 1) { q.on = false; m.setMatrixAt(i, HIDE); continue; }
        q.v.multiplyScalar(Math.max(0, 1 - dt * 1.3)); q.v.y += dt * 0.35; q.p.addScaledVector(q.v, dt);
        const s = q.r * smooth(0, q.open, k) * (1 - smooth(Math.max(0.55, q.open), 1, k));
        m.setMatrixAt(i, M.compose(q.p, Q.identity(), S.set(s, s * q.sq, s)));
      }
      m.visible = any;
      m.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------- his breath: soft see-through air, never a solid ball, blown toward her bubble ----------
export function makeBreath(n = 30) {
  const geo = new T.InstancedBufferGeometry(), quad = new T.PlaneGeometry(2, 2); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.instanceCount = n;
  const at = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4), look = new T.InstancedBufferAttribute(new Float32Array(n * 2), 2); geo.setAttribute('at', at); geo.setAttribute('look', look);
  const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uCol: { value: new T.Color(1, 1, 1) } },
    vertexShader: 'attribute vec4 at; attribute vec2 look; varying vec2 vQ; varying float vA; void main() { float c = cos(look.y), s = sin(look.y); vec2 q = mat2(c, s, -s, c) * (position.xy * vec2(1.0, 0.78)); vQ = position.xy; vA = look.x; vec4 mv = modelViewMatrix * vec4(at.xyz, 1.0); mv.xy += q * at.w; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uCol; varying vec2 vQ; varying float vA; void main() { float r = length(vQ); float a = smoothstep(1.0, 0.1, r); gl_FragColor = vec4(uCol, a * a * vA); }' });
  const m = new T.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 57; m.visible = false;
  const list = Array.from({ length: n }, () => ({ on: false, p: new T.Vector3(), v: new T.Vector3(), t: 0, life: 1, r: 0.3, a: 0 })); let next = 0;
  return {
    g: m, color: mat.uniforms.uCol.value,
    add(from, vx, vy, vz, r, life) { const q = list[next = (next + 1) % n]; q.on = true; q.p.copy(from); q.v.set(vx, vy, vz); q.r = r; q.life = life; q.t = 0; q.a = rnd(-0.6, 0.6); },
    update(dt) {
      let any = false;
      for (let i = 0; i < n; i++) {
        const q = list[i]; let s = 0, a = 0;
        if (q.on) { q.t += dt; const k = q.t / q.life; if (k >= 1) q.on = false; else { any = true; q.v.multiplyScalar(Math.max(0, 1 - dt * 1.1)); q.p.addScaledVector(q.v, dt); s = q.r * (0.22 + 0.78 * Math.sqrt(k)); a = 0.62 * smooth(0, 0.12, k) * (1 - smooth(0.35, 1, k)); } }
        at.setXYZW(i, q.p.x, q.p.y, q.p.z, s); look.setXY(i, a, q.a + q.t * 0.4);
      }
      m.visible = any; at.needsUpdate = look.needsUpdate = true;
    },
  };
}

// ---------- smoke hearts: they float up out of his crater and she can pop them ----------
export const HEART = [0xffc2d1, 0xffd3bd, 0xf7c5ec, 0xffb3c0, 0xffe0c9];
const PLACES = [[-1.2, 3.78], [0.42, 2.85], [2.4, 2.72], [-2.7, 2.78], [1.45, 2.12], [3.25, 1.95], [-3.5, 2.12]];
export function makeHearts(n = 9) {
  const g = scInstances('prop_volcano_heart', 'prop_volcano_heart', Array.from({ length: n }, (_, i) => ({ s: 0, col: HEART[i % HEART.length] })), { ink: 0.02 });
  // (drawn after the dusk, in their own paint, so they stay bright at night)
  g.traverse((o) => { o.frustumCulled = false; o.renderOrder = o.userData.outline ? 57 : 58; if (o.isMesh) { const was = o.material, m = o.material = was.clone(); m.onBeforeCompile = was.onBeforeCompile; m.customProgramCacheKey = was.customProgramCacheKey; m.userData = {}; m.transparent = true; } });
  const list = Array.from({ length: n }, () => ({ on: false, p: new T.Vector3(), t: 0, s: 0.4, x0: 0, ph: 0, pop: -1, top: 4, life: 10, slot: -1, from: new T.Vector3() })), it = { x: 0, y: 0, z: 0, s: 1, rz: 0, ry: 0 };
  let next = 0;
  const h = {
    g, list,
    add(from, s = 0.42, { top = 4.3, dx = 0, life = 10, slot = -1 } = {}) { const q = list[next = (next + 1) % n]; q.slot = slot; q.from.copy(from); q.on = true; q.p.copy(from); q.x0 = from.x + dx; q.t = 0; q.s = s; q.ph = rnd(0, 6); q.pop = -1; q.top = top; q.life = life; return q; },
    // at the end each heart has a place of its own in the sky, apart from the others and from the stars
    free() { const f = []; for (let i = 0; i < PLACES.length; i++) if (!list.some((q) => q.on && q.slot === i)) f.push(i); return f.length ? f[Math.floor(rnd(0, f.length))] : -1; },
    thin() { for (const q of list) if (q.on) q.life = Math.min(q.life, q.t + 0.6); },      // (they fade, to clear the sky)
    count() { let c = 0; for (const q of list) if (q.on && q.pop < 0) c++; return c; },
    update(dt) {
      for (let i = 0; i < n; i++) {
        const q = list[i]; let s = 0;
        if (q.on) {
          q.t += dt;
          if (q.pop >= 0) { q.pop += dt / 0.16; s = q.s * (1 + 0.35 * q.pop); if (q.pop >= 1) { q.on = false; s = 0; } }
          else if (q.slot >= 0) {
            // (out of the crater, up, and over to its place)
            const k = smooth(0, 2.6, q.t), [px, py] = PLACES[q.slot], up = Math.max(q.from.y, py) + 0.35, u = 1 - k;
            q.p.set(u * u * q.from.x + 2 * u * k * (q.from.x * 0.6 + px * 0.4) + k * k * px + Math.sin(q.t * 1.1 + q.ph) * 0.07 * k, u * u * q.from.y + 2 * u * k * up + k * k * py + Math.sin(q.t * 0.9 + q.ph) * 0.06 * k, q.from.z);
            s = q.s * smooth(0, 0.7, q.t) * (1 - smooth(q.life - 0.6, q.life + 0.4, q.t)); if (q.t > q.life + 0.4) q.on = false;
          } else {
            // (rises, then hangs swaying where she can reach it before it thins away)
            q.p.y += dt * 0.75 * (1 - smooth(q.top - 0.8, q.top, q.p.y)) + dt * 0.03; q.p.x += (q.x0 + Math.sin(q.t * 1.1 + q.ph) * 0.24 - q.p.x) * Math.min(1, dt * 1.6);
            s = q.s * smooth(0, 0.7, q.t) * (1 - smooth(q.life - 0.6, q.life + 0.4, q.t)); if (q.t > q.life + 0.4) q.on = false;
          }
        }
        it.x = q.p.x; it.z = q.p.z; it.s = s; it.y = q.p.y - 0.6 * s; it.rz = Math.sin(q.t * 1.4 + q.ph) * 0.16; it.ry = Math.sin(q.t * 0.9 + q.ph) * 0.35;
        g.userData.place(i, it);
      }
      g.userData.commit(); g.visible = list.some((q) => q.on);
    },
  };
  return h;
}

// ---------- the flowers her breaths grow round him; they stay ----------
// (whole inside the picture from 4:3 to wide. In Levels 2 and 3 they are a small bed at his feet, clear
// of the way his friend walks and of the cup, and much smaller than the things she can pick up)
const RING = [[-0.15, 2.85], [-2.0, 2.95], [1.05, -1.0], [-1.08, 3.0], [2.0, -1.25], [-3.9, -1.1], [2.95, -1.05], [0.8, 2.25], [1.67, -2.2], [-2.85, 2.6], [4.05, -1.3], [2.73, -2.2], [-4.45, -1.9], [3.8, -2.2], [-3.65, 0.75]];
const SHARED = [[-0.5, 3.08], [0.05, 3.08], [-0.22, 2.9], [0.6, 3.06], [0.33, 2.88], [0.88, 2.86], [-0.98, 3.08], [-0.74, 2.9]];
const PETAL = [0xff9fb8, 0xffd66b, 0xffffff, 0xc9a5f2, 0xffb48a, 0x9fd8f5];
export function makeBlooms(all = true) {
  const SPOTS = all ? RING : SHARED, n = SPOTS.length, items = SPOTS.map(([x, z], i) => ({ x, y: 0, z, s: 0, ry: rnd(-0.5, 0.5), col: PETAL[i % PETAL.length] }));
  const plain = items.map(({ x, y, z, s, ry }) => ({ x, y, z, s, ry }));
  const g = new T.Group(), K = 'prop_volcano_bloom', parts = [scInstances(K, K, items, { ink: 0.014 }), scInstances(K, 'eye', plain, { ink: 0 }), scInstances(K, 'stem', plain, { ink: 0.012 })].filter(Boolean);
  for (const p of parts) { p.traverse((o) => { o.frustumCulled = false; if (o.isInstancedMesh && !o.userData.outline) o.castShadow = true; }); g.add(p); }
  const st = items.map(() => ({ big: 0, s: 0, v: 0, nod: 0 })); let count = 0;
  const show = (c) => { for (const p of parts) { p.visible = c > 0; p.traverse((o) => { if (o.isInstancedMesh) o.count = Math.max(1, c); }); } }; show(0);
  return {
    g, get count() { return count; }, spots: SPOTS,
    // the next flower opens, its size is the size of her breath (0..1). Returns its number, or -1 when the ring is full
    grow(k) { if (count >= n) { const i = Math.floor(rnd(0, n)); st[i].nod = 1; return -1; } st[count].big = (0.8 + 0.75 * k) * (all ? 1 : 0.68); st[count].v = 1.5; show(++count); return count - 1; },
    poke(x, y, project) { let hit = -1, bd = 46; for (let i = 0; i < count; i++) { const q = project(P.set(SPOTS[i][0], 0.36 * st[i].big, SPOTS[i][1])), d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; hit = i; } } if (hit >= 0) st[hit].nod = 1; return hit; },
    update(dt, t) {
      const h = Math.min(dt, 1 / 30);
      for (let i = 0; i < count; i++) {
        const q = st[i], a = items[i];
        q.v += ((q.big - q.s) * 70 - q.v * 9) * h; q.s = Math.max(0, q.s + q.v * h); q.nod = Math.max(0, q.nod - dt * 1.4);
        a.s = q.s; a.rz = Math.sin(t * 1.3 + i * 1.7) * 0.05 + Math.sin(q.nod * 14) * 0.3 * q.nod; a.rx = Math.sin(t * 0.9 + i) * 0.03;
        for (const p of parts) p.userData.place(i, a);
      }
      for (const p of parts) p.userData.commit();
    },
  };
}

// ---------- rain under her cloud ----------
export function makeRain(n = 46) {
  const geo = new T.SphereGeometry(0.055, 8, 6); geo.scale(0.72, 1.7, 0.72);
  const m = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ color: 0x6fbdf2 }), n); m.frustumCulled = false; m.visible = false;
  const list = Array.from({ length: n }, () => ({ on: false, x: 0, y: 0, z: 0, v: 0, end: 0 })); let acc = 0, next = 0;
  for (let i = 0; i < n; i++) m.setMatrixAt(i, HIDE);
  return {
    g: m, drops: 0,
    // on: raining from `from`, w wide; stop(x) says how low a drop falls there
    update(dt, on, from, w, stop, land) {
      if (on) for (acc += dt * 34; acc >= 1; acc--) { const q = list[next = (next + 1) % n]; q.on = true; q.x = from.x + rnd(-w, w); q.y = from.y; q.z = from.z + rnd(-0.25, 0.25); q.v = 2.4; q.end = stop(q.x); }
      m.visible = on;
      for (let i = 0; i < n; i++) {
        const q = list[i]; if (!q.on) continue;
        m.visible = true; q.v += dt * 7; q.y -= q.v * dt;
        if (q.y <= q.end) { q.on = false; m.setMatrixAt(i, HIDE); land(q); continue; }
        m.setMatrixAt(i, M.makeTranslation(q.x, q.y, q.z));
      }
      m.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------- a drizzle that always falls from her rain cloud, so it can only be a rain cloud ----------
function makeDrizzle(w, n = 11) {
  const geo = new T.SphereGeometry(0.06, 8, 6); geo.scale(0.75, 1.6, 0.75);
  const m = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ color: 0x4fa9ee }), n); m.frustumCulled = false;
  const X = Array.from({ length: n }, (_, i) => ({ x: (((i * 0.618) % 1) - 0.5) * w, z: ((i * 0.37) % 1 - 0.5) * 0.3, t: (i * 0.77) % 1 })); let k = 0;
  return { g: m, update(dt, on) {
    k += ((on ? 1 : 0) - k) * Math.min(1, dt * 7); m.visible = k > 0.02;
    for (let i = 0; i < n; i++) { const q = X[i]; q.t = (q.t + dt * 1.15) % 1; const s = k * smooth(0, 0.18, q.t) * (1 - smooth(0.75, 1, q.t)); m.setMatrixAt(i, M.compose(P.set(q.x, -0.26 - 0.85 * q.t * (0.6 + 0.4 * q.t), q.z), Q.identity(), S.setScalar(s))); }
    m.instanceMatrix.needsUpdate = true;
  } };
}

// ---------- sweat: beads that well up on his brow, run down his skin and drip off ----------
export function makeSweat(guy) {
  const geo = new T.SphereGeometry(0.085, 12, 9), a = geo.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i) / 0.085; if (y > 0) { const q = 1 - 0.55 * y * y; a.setXYZ(i, a.getX(i) * q, a.getY(i) * 1.7, a.getZ(i) * q); } } geo.computeVertexNormals();
  // (down the temples and the cheeks, round his eyes)
  const LINES = [[[-0.5, 2.12], [-0.72, 1.7], [-0.92, 1.3], [-1.0, 1.12]], [[0.52, 2.1], [0.74, 1.7], [0.94, 1.3], [1.02, 1.12]], [[0.06, 2.12], [0.05, 1.96], [0.05, 1.82]], [[-0.36, 2.2], [-0.62, 1.86], [-0.74, 1.5], [-0.78, 1.2]], [[0.4, 2.18], [0.66, 1.84], [0.76, 1.5], [0.8, 1.2]]];
  const paths = LINES.map((l) => guy.trail(l)), n = LINES.length, m = new T.InstancedMesh(geo, toonUnique(0x8fd8ff, { emissive: 0x3f9ee0, emissiveIntensity: 0.25 }), n), ink = new T.InstancedMesh(geo, inkOutline(0.012), n);
  ink.instanceMatrix = m.instanceMatrix; ink.userData.outline = true; m.add(ink); m.frustumCulled = ink.frustumCulled = false; m.visible = false;
  const T0 = LINES.map((_, i) => (i * 0.43) % 1), A = new T.Vector3(), B = new T.Vector3(); let k = 0;
  return { g: m, k: 0, update(dt, on) {
    k += ((on ? 1 : 0) - k) * Math.min(1, dt * 4); m.visible = k > 0.03; if (!m.visible) return;
    for (let i = 0; i < n; i++) {
      T0[i] += dt / (1.9 + 0.25 * i); if (T0[i] >= 1) T0[i] -= 1; const t = T0[i], L = paths[i], g = smooth(0.32, 1, t) * 0.999 * (L.length - 1), j = Math.min(L.length - 2, g | 0);
      guy.spot(L[j], A); guy.spot(L[j + 1], B); A.lerp(B, g - j); A.z += 0.05;
      m.setMatrixAt(i, M.compose(A, Q.identity(), S.setScalar(k * smooth(0, 0.3, t) * (1 - smooth(0.88, 1, t)))));
    }
    m.instanceMatrix.needsUpdate = true;
  } };
}

// ---------- the things she can give him: a holder whose origin is the middle of the thing ----------
const still = (kind, layers) => scProp(kind, layers) || new T.Group();
const MAKE = {
  rain: () => { const g = scMesh('prop_cloud', 'prop_cloud', { tint: 0xc9def5 }) ? still('prop_cloud') : new T.Group(); g.traverse((o) => { if (o.isMesh && !o.userData.outline) o.material = RAINY(); }); return g; },
  smog: () => still('prop_word_cloud'),
  sun: () => { const g = hasCreature('prop_word_sun') ? makeCreature('prop_word_sun') : new T.Group(); if (g.userData.face) setFace(g.userData.face, 'happy'); return g; },
  drink: () => still('prop_volcano_cup', { drink: { ink: 0 } }),
  friend: () => { const g = makeDinoBaby(0xffc95e); g.userData.wear?.('shellhat', false); return g; },
  blanket: () => still('prop_volcano_roll'),
  ball: () => (hasCreature('prop_word_ball') ? makeCreature('prop_word_ball') : new T.Group()),
};
let rainy = null; const RAINY = () => rainy || (rainy = Object.assign(toonUnique(0x9cc6ff, { vertexColors: true, emissive: 0x3f74c8, emissiveIntensity: 0.16 }), { userData: { shared: true } }));
const WIDE = { rain: 1.45, smog: 1.5, sun: 1.3, drink: 0.8, friend: 1.0, blanket: 1.2, ball: 0.95 };
export function makeThing(kind, k = 1) {
  const g = new T.Group(), m = MAKE[kind](); g.add(m); m.updateMatrixWorld(true);
  const b = new T.Box3(); m.traverse((o) => { if (o.isMesh && !o.userData.outline && o.visible) { if (o.isSkinnedMesh) o.computeBoundingBox?.(); b.expandByObject(o); } });
  const size = b.getSize(new T.Vector3()), mid = b.getCenter(new T.Vector3()), s = (WIDE[kind] / Math.max(size.x, 0.1)) * k;
  m.scale.setScalar(s); m.position.set(-mid.x * s, -mid.y * s, -mid.z * s);
  if (kind === 'sun' || kind === 'rain' || kind === 'smog') m.traverse((o) => { o.castShadow = false; });     // (no dark patch on his face)
  if (kind === 'drink' || kind === 'blanket') m.traverse((o) => { if (o.isMesh && !o.userData.outline) o.castShadow = true; });      // (they stand on the ground)
  g.userData.thing = kind; g.userData.model = m;
  const lift = size.y * s / 2, floats = kind === 'rain' || kind === 'sun';
  let drizzle = null; if (kind === 'rain') { drizzle = makeDrizzle(size.x * s * 0.62); g.add(drizzle.g); }
  return { kind, g, m, s, drizzle, lift, half: size.x * s / 2, floats, home: new T.Vector3(), scale: 1, bob: rnd(0, 6), busy: false, gone: false, offset: new T.Vector3(-mid.x * s, -mid.y * s, -mid.z * s) };
}

// ---------- the leaf blanket: it unrolls up over him, following her finger ----------
// How far out his body, paws and moss reach at height y in direction a: marched once from the same shapes Blender used.
const ell = (cx, cy, cz, rx, ry, rz) => (x, y, z) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = Math.hypot(a, b, c), k1 = Math.hypot(a / rx, b / ry, c / rz); return k0 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
const cap = (a, b, r) => (x, y, z) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - r; };
const SHAPE = [ell(0, 0.55, 0, 1.55, 1.02, 1.4), ell(0, 1.32, 0, 1.3, 1.0, 1.18), cap([1.2, 1.02, 0.55], [1.3, 0.8, 0.98], 0.25), cap([1.3, 0.8, 0.98], [0.82, 0.73, 1.3], 0.25), cap([-1.2, 1.02, 0.55], [-1.3, 0.8, 0.98], 0.25), cap([-1.3, 0.8, 0.98], [-0.82, 0.73, 1.3], 0.25), ell(0.74, 0.72, 1.31, 0.27, 0.23, 0.21), ell(-0.74, 0.72, 1.31, 0.27, 0.23, 0.21),
  (x, y, z) => { const r = Math.hypot(x / 1.5, z / 1.33), d = Math.hypot((r - 1) * 1.42, (y - 0.1) * 1.05); return d - 0.5; }];
// (the two halves of the hill melt into each other more than the paws do, as in Blender)
const union = (x, y, z) => { let d = SHAPE[0](x, y, z); for (let i = 1; i < SHAPE.length; i++) { const k = i === 1 ? 0.5 : 0.2, e = SHAPE[i](x, y, z), h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; } return d; };
const Y0 = 0.1, Y1 = 0.91, NU = 48, NV = 22, NR = 10, WIDTH = 1.95;
let table = null;
function reach(a, y) {
  const TA = 40, TY = 24;
  if (!table) {
    table = new Float32Array((TA + 1) * (TY + 1));
    for (let i = 0; i <= TA; i++) for (let j = 0; j <= TY; j++) { const q = (i / TA) * 2.1, yy = Y0 + (j / TY) * (Y1 + 0.3 - Y0); let r = 2.8; for (let s = 0; s < 40; s++) { const d = union(Math.sin(q) * r, yy, Math.cos(q) * r); if (d < 0.004) break; r -= d * 0.85; } table[i * (TY + 1) + j] = r; }
  }
  const u = clamp(Math.abs(a) / 2.1) * TA, v = clamp((y - Y0) / (Y1 + 0.3 - Y0)) * TY, i = Math.min(TA - 1, u | 0), j = Math.min(TY - 1, v | 0), p = u - i, q = v - j, W = TY + 1;
  return (table[i * W + j] * (1 - p) + table[(i + 1) * W + j] * p) * (1 - q) + (table[i * W + j + 1] * (1 - p) + table[(i + 1) * W + j + 1] * p) * q;
}
let leafTex = null;
function leaf() {
  if (leafTex) return leafTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#8ed06e'); gr.addColorStop(1, '#6cbb5c'); x.fillStyle = gr; x.fillRect(0, 0, 512, 256);
  x.lineCap = 'round';
  for (let s = -1; s <= 1; s += 2) for (let i = 0; i < 9; i++) { const x0 = 256 + s * (14 + i * 30), g = x.createLinearGradient(x0, 256, x0 + s * 90, 0); g.addColorStop(0, 'rgba(79,160,78,.0)'); g.addColorStop(1, 'rgba(79,160,78,.28)'); x.strokeStyle = g; x.lineWidth = 26; x.beginPath(); x.moveTo(x0, 256); x.quadraticCurveTo(x0 + s * 30, 120, x0 + s * 90, 0); x.stroke(); x.strokeStyle = '#a9e08a'; x.lineWidth = 4.5; x.beginPath(); x.moveTo(x0 - s * 14, 256); x.quadraticCurveTo(x0 + s * 16, 120, x0 + s * 76, 0); x.stroke(); }
  x.strokeStyle = '#c0ea9c'; x.lineWidth = 10; x.beginPath(); x.moveTo(256, 256); x.lineTo(256, 0); x.stroke();
  leafTex = new T.CanvasTexture(c); leafTex.colorSpace = T.SRGBColorSpace; leafTex.anisotropy = 4; leafTex.userData.shared = true;
  return leafTex;
}
export function makeBlanket(guy) {
  const rows = NV + NR + 1, n = (NU + 1) * (rows + 1), geo = new T.BufferGeometry(), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + NU + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setIndex(idx);
  const mesh = new T.Mesh(geo, toonUnique(0xffffff, { map: leaf(), side: T.DoubleSide })), ink = new T.Mesh(geo, inkOutline(0.02)); ink.userData.outline = true;
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = ink.frustumCulled = false; mesh.add(ink);
  // it rides on his body, so it rises and falls with every breath
  const B = guy.g.userData.bones.body; guy.toRest();
  mesh.matrix.copy(B.matrixWorld).invert().multiply(guy.g.matrixWorld); mesh.matrixAutoUpdate = false; B.add(mesh);
  const b = {
    mesh, p: 0, wide: 1, rho: 0.18,      // wide: how much of it has rolled out to either side
    edge(out, p = b.p) { return out.set(0, Y0 + (Y1 - Y0) * p, reach(0, Y0 + (Y1 - Y0) * p) + 0.1).applyMatrix4(guy.g.matrixWorld); },
    set(p) {
      b.p = p; const yt = Y0 + 0.03 + (Y1 - Y0 - 0.03) * p, rho = 0.06 + 0.12 * Math.sqrt(1 - p);
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= NU; i++) {
        const u = i / NU * 2 - 1, a = u * WIDTH * b.wide, k = (j * (NU + 1) + i), end = 1 - Math.pow(Math.abs(u), 10) * 0.5; let y, r, v;
        const top = yt + 0.25 * smooth(0.45, 1.15, Math.abs(a)) * p;     // (tucked up over his shoulders)
        if (j <= NV) { y = Y0 + (top - Y0) * (j / NV); r = reach(a, y) + 0.09; v = ((y - Y0) / (Y1 - Y0)); }
        else { const f = Math.PI * (1 - 2.05 * (j - NV) / (NR + 1)), R = rho * end; y = top + Math.sin(f) * R; r = reach(a, top) + 0.09 + R + Math.cos(f) * R; v = (top - Y0) / (Y1 - Y0) + (j - NV) * 0.02; }
        pos[k * 3] = Math.sin(a) * r; pos[k * 3 + 1] = y; pos[k * 3 + 2] = Math.cos(a) * r; uv[k * 2] = 0.5 + u * b.wide * 0.5; uv[k * 2 + 1] = v;
      }
      geo.attributes.position.needsUpdate = geo.attributes.uv.needsUpdate = true; geo.computeVertexNormals();
    },
  };
  b.set(0);
  return b;
}

// ---------- the thought cloud: what he is wishing for ----------
export function makeThought(kind) {
  const g = new T.Group(), c = still('prop_volcano_think', { dot1: {}, dot2: {} }); g.add(c); c.position.y = -1.2;
  const th = makeThing(kind, 1); th.g.scale.setScalar(0.95 / Math.max(th.half, th.lift) * 0.5); th.g.position.set(0, 0, 0.42); g.add(th.g);
  g.userData.icon = th.g;
  g.traverse((o) => { o.castShadow = false; });      // (a thought throws no shadow)
  return g;
}

// ---------- the seven stars of the lullaby ----------
const SKY = [[-4.4, 2.3], [-3.5, 3.15], [-2.45, 3.75], [0.05, 3.8], [1.2, 3.15], [2.4, 3.75], [3.6, 2.95]];
export function makeStars() {
  const g = new T.Group(), DIM = new T.Color(0x8f97c4), LIT = new T.Color(0xffc93c);
  const list = SKY.map(([x, y], i) => {
    const h = new T.Group(); h.position.set(x, y, -0.6);
    const m = scMesh('prop_volcano_star', 'prop_volcano_star', { ink: 0.024 }) || new T.Mesh(new T.SphereGeometry(0.4, 12, 8));
    m.material = toonUnique(DIM.getHex(), { vertexColors: true, emissive: 0xffb020, emissiveIntensity: 0 }); m.position.y -= 0.6; h.add(m);
    const gl = glow(0xffd070, 2.2, 0); gl.renderOrder = 62; gl.position.z = 0.25; h.add(gl);
    g.add(h);
    return { h, m, gl, i, on: false, k: 0, ring: 0, in: 0, wait: i * 0.09, x, y };
  });
  return {
    g, list,
    hit(x, y, project, r) { let best = null, bd = r; for (const s of list) { if (s.in < 0.3) continue; const q = project(s.h.position), d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; best = s; } } return best; },
    update(dt, t) {
      for (const s of list) {
        if (s.wait > 0) s.wait -= dt; else s.in += (1 - s.in) * Math.min(1, dt * 7);
        s.k += ((s.on ? 1 : 0) - s.k) * Math.min(1, dt * 12); s.ring = Math.max(0, s.ring - dt * 1.7);
        const tw = s.on ? 0.5 + 0.5 * Math.sin(t * 2.2 + s.i * 1.9) : 0;
        s.m.material.color.copy(DIM).lerp(LIT, s.k); s.m.material.emissiveIntensity = s.k * (0.26 + 0.1 * tw + 0.45 * s.ring);
        s.gl.material.opacity = s.k * (0.26 + 0.1 * tw + 0.4 * s.ring);
        const z = 0.92 * s.in * (1 + 0.22 * Math.sin(s.ring * Math.PI)); s.h.scale.setScalar(Math.max(0.001, z));
        s.h.rotation.z = Math.sin(t * 0.8 + s.i) * 0.07 + Math.sin(s.ring * 12) * 0.22 * s.ring;
        s.h.position.y = s.y + (1 - s.in) * 0.8 + Math.sin(t * 0.7 + s.i * 1.3) * 0.05;
      }
    },
  };
}

// ---------- dusk: a veil of colour over the whole picture (the bubble, stars' glow and hearts shine through) ----------
export function makeDusk() {
  const mat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, depthWrite: false, fog: false, blending: T.MultiplyBlending, premultipliedAlpha: true, toneMapped: false });
  const m = new T.Mesh(new T.PlaneGeometry(1, 1), mat); m.renderOrder = 55; m.frustumCulled = false;
  const DAY = new T.Color(1, 1, 1), NIGHT = new T.Color(0.56, 0.47, 0.76), d = { m, k: 0, to: 0 };
  d.update = (dt) => {
    d.k += (d.to - d.k) * Math.min(1, dt * 0.9); mat.color.copy(DAY).lerp(NIGHT, d.k); m.visible = d.k > 0.004;
    const z = 0.6, h = 2 * z * Math.tan((camera.fov * Math.PI) / 360) * 1.05; m.scale.set(h * camera.aspect, h, 1);
    m.position.set(0, 0, -z).applyMatrix4(camera.matrixWorld); m.quaternion.copy(camera.quaternion);
  };
  return d;
}
