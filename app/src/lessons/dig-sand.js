// Dino dig: the sand. A height field she really pushes about: the finger ploughs a furrow exactly where it touches, some
// of the sand heaps up in front of it and along the sides, steep edges crumble and run, and grains tumble off.
//
// Local space (the tray's): x right, y straight up out of the sand, z toward the player; the smooth sand lies at y = 0 and
// the damp floor at y = -DEPTH. Heights H are 0 (floor) .. 1 (smooth sand), a little more where it is heaped up.
// The mesh is one plane: the vertex shader lifts it, the fragment shader lights it from the slopes, both read from one
// small picture (slope x, slope z, height) that is rewritten only where the sand moved.
import * as T from '../three.js';
import { toonUnique, toon } from '../engine/toon.js';
import { camera } from '../engine/stage.js';

export const W = 6.4, D = 3.0, DEPTH = 0.5;
const NX = 256, NZ = 120, N = NX * NZ, CX = W / NX, CZ = D / NZ;
const TOP = 1.3;                        // the height the picture's full brightness stands for
const TALUS = (0.86 * CX) / DEPTH;      // steepest slope that stays put, per cell
const PASS = 0.42;                      // one pass of the finger takes this much of the loose top layer (less further down)
const PAT = 0.3;                        // and one pat this much; a finger that only rests takes nothing more
const WASTE = 0.3;                      // the share of her rubbing that falls on sand which still covers something
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const toX = (i) => (i + 0.5) * CX - W / 2, toZ = (j) => (j + 0.5) * CZ - D / 2;

export function makeSand({ top = 0xeabf78, deep = 0xb9844c, floor = 0x9c6a3f } = {}) {
  const H = new Float32Array(N).fill(1);        // now
  const G = new Float32Array(N).fill(1);        // what a refill flows back to
  const T1 = new Float32Array(N).fill(-9);      // when it was last touched
  const K = new Float32Array(N).fill(1);        // how firm the sand is (1 = loose): over small things it is firmer
  const B = new Float32Array(N);                // the top of whatever is buried here (0 = nothing)
  const E = new Float32Array(N);                // the same, spread out a little: where it stands clear, the sand at its foot is dark
  const own = new Uint8Array(N);                // which buried thing it is (1, 2...)
  const R = new Float32Array(N);                // a fixed roughness: edges crumble unevenly
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const h = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453, r = h - Math.floor(h);
    R[j * NX + i] = 0.62 * r + 0.38 * (0.5 + 0.5 * Math.sin(i * 0.47 + Math.sin(j * 0.31) * 2) * Math.cos(j * 0.53 + Math.sin(i * 0.23)));
  }
  const px = new Uint8Array(N * 4);
  const tex = new T.DataTexture(px, NX, NZ, T.RGBAFormat);
  tex.magFilter = tex.minFilter = T.LinearFilter;
  tex.generateMipmaps = false;

  const u = { sandTex: { value: tex }, cTop: { value: new T.Color(top) }, cDeep: { value: new T.Color(deep) }, cFloor: { value: new T.Color(floor) } };
  const mat = toonUnique(0xffffff);
  const finish = mat.onBeforeCompile;
  mat.onBeforeCompile = (s) => {
    finish(s);
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D sandTex;\nvarying vec2 vSand; varying vec3 vSx, vSy, vSz;')
      .replace('#include <begin_vertex>', `vSand = uv;
vec3 transformed = vec3(position.x, ${(-DEPTH).toFixed(3)} + texture2D(sandTex, uv).b * ${(DEPTH * TOP).toFixed(4)}, position.z);
vSx = normalMatrix * vec3(1.0, 0.0, 0.0); vSy = normalMatrix * vec3(0.0, 1.0, 0.0); vSz = normalMatrix * vec3(0.0, 0.0, 1.0);
vPaint = position;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D sandTex; uniform vec3 cTop, cDeep, cFloor;\nvarying vec2 vSand; varying vec3 vSx, vSy, vSz;')
      .replace('#include <color_fragment>', `vec4 sd = texture2D(sandTex, vSand);
float sh = sd.b * ${TOP.toFixed(2)};
float grit = pNoise(vPaint * 46.0) * 0.6 + pNoise(vPaint * 95.0) * 0.4;
float dug = 1.0 - smoothstep(0.12, 0.94, sh + (grit - 0.5) * 0.12);
diffuseColor.rgb = mix(mix(cTop, cDeep, dug), cFloor, 1.0 - smoothstep(0.03, 0.2, sh));
diffuseColor.rgb *= 0.95 + 0.10 * grit - 0.13 * step(0.80, pNoise(vPaint * 31.0 + 7.0)) + 0.10 * step(0.83, pNoise(vPaint * 37.0 + 19.0));
diffuseColor.rgb = mix(diffuseColor.rgb, cTop * 1.07, 0.6 * smoothstep(1.02, 1.14, sh));
diffuseColor.rgb *= mix(vec3(0.50, 0.38, 0.33), vec3(1.0), sd.a);`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
{ vec2 sl = (sd.rg - 0.50196) * 5.0; normal = normalize(vSx * -sl.x + vSy + vSz * -sl.y); }`);
  };
  mat.customProgramCacheKey = () => 'll-dig-sand';
  const geo = new T.PlaneGeometry(W, D, 88, 42);
  geo.rotateX(-Math.PI / 2);
  // the picture's row 0 is the back of the tray (v = 0 there)
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  const mesh = new T.Mesh(geo, mat);
  mesh.receiveShadow = true; mesh.castShadow = false; mesh.frustumCulled = false;

  // ---------- loose grains ----------
  const MAXG = 90, gr = [];
  const gGeo = new T.IcosahedronGeometry(0.036, 0);
  const grains = new T.InstancedMesh(gGeo, toon(new T.Color(top).multiplyScalar(0.97).getHex()), MAXG);
  grains.frustumCulled = false; grains.castShadow = false; grains.receiveShadow = false;
  const m4 = new T.Matrix4(), q4 = new T.Quaternion(), e3 = new T.Euler(), p3 = new T.Vector3(), s3 = new T.Vector3(), none = new T.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAXG; i++) { gr.push({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, s: 1, on: false }); grains.setMatrixAt(i, none); }
  let gi = 0;
  function grain(x, y, z, vx, vy, vz, s = 1) {
    const g = gr[gi]; gi = (gi + 1) % MAXG;
    g.on = true; g.life = 0.7 + Math.random() * 0.6; g.x = x; g.y = y; g.z = z; g.vx = vx; g.vy = vy; g.vz = vz; g.a = Math.random() * 6; g.s = s * (0.55 + Math.random() * 0.8);
  }

  // ---------- what has moved ----------
  let x0 = 0, x1 = NX - 1, z0 = 0, z1 = NZ - 1, dirty = true, active = 0, refill = null, now = 0;
  const grow = (a, b, c, d) => {
    if (!dirty) { x0 = a; x1 = b; z0 = c; z1 = d; dirty = true; } else { x0 = Math.min(x0, a); x1 = Math.max(x1, b); z0 = Math.min(z0, c); z1 = Math.max(z1, d); }
  };
  // the part of the tray that is still running (it widens as sand slides)
  const box = { a: NX, b: -1, c: NZ, d: -1 };
  const wake = (a, b, c, d, sec = 0.55) => {
    if (active <= 0) { box.a = a; box.b = b; box.c = c; box.d = d; } else { box.a = Math.min(box.a, a); box.b = Math.max(box.b, b); box.c = Math.min(box.c, c); box.d = Math.max(box.d, d); }
    active = Math.max(active, sec);
  };
  const at = (x, z) => clamp(((z + D / 2) / CZ) | 0, 0, NZ - 1) * NX + clamp(((x + W / 2) / CX) | 0, 0, NX - 1);

  function write() {
    const a = Math.max(0, x0 - 1), b = Math.min(NX - 1, x1 + 1), c = Math.max(0, z0 - 1), d = Math.min(NZ - 1, z1 + 1);
    const kx = (DEPTH / (2 * CX)) * 51, kz = (DEPTH / (2 * CZ)) * 51; // slope 1 = 51 steps (the shader's * 5)
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
      const k = j * NX + i, o = k * 4;
      px[o] = clamp(128 + (H[i < NX - 1 ? k + 1 : k] - H[i > 0 ? k - 1 : k]) * kx, 0, 255);
      px[o + 1] = clamp(128 + (H[j < NZ - 1 ? k + NX : k] - H[j > 0 ? k - NX : k]) * kz, 0, 255);
      px[o + 2] = clamp((H[k] / TOP) * 255, 0, 255);
      const e = E[k] > 0 ? clamp((E[k] - H[k]) * 11 + 0.75, 0, 1) : 0;
      px[o + 3] = 255 * (1 - e * e * (3 - 2 * e));
    }
    tex.needsUpdate = true;
    dirty = false;
  }

  // one touch of the finger at (x, z), moving along (dx, dz) (unit length, or 0 0 for a plain press), taking `dose` of the depth
  function press(x, z, r, dx, dz, dose) {
    const rx = Math.ceil((r * 1.5) / CX), rz = Math.ceil((r * 1.5) / CZ);
    const ci = (x + W / 2) / CX - 0.5, cj = (z + D / 2) / CZ - 0.5;
    const a = Math.max(0, Math.floor(ci - rx)), b = Math.min(NX - 1, Math.ceil(ci + rx)), c = Math.max(0, Math.floor(cj - rz)), d = Math.min(NZ - 1, Math.ceil(cj + rz));
    let moved = 0;
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
      const k = j * NX + i, q = Math.hypot(toX(i) - x, toZ(j) - z) / (r * (0.9 + 0.2 * R[k]));
      if (q >= 1) continue;
      T1[k] = now;
      const want = Math.max(0.02 * R[k], H[k] - dose * K[k] * (1 - q * q * q * q) * (0.45 + 0.75 * Math.min(1, H[k])));
      if (want < H[k]) { moved += H[k] - want; H[k] = want; }
    }
    // some of it heaps up: mostly in front of the finger, a little at the sides; never over a bone she has cleared
    if (moved > 0.2) {
      let sum = 0;
      for (let pass = 0; pass < 2; pass++) {
        const give = pass ? Math.min(0.2, (moved * 0.42) / Math.max(1, sum)) : 0;
        for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
          const ex = (toX(i) - x) / r, ez = (toZ(j) - z) / r, q = Math.hypot(ex, ez);
          if (q < 0.94 || q > 1.5) continue;
          const k = j * NX + i;
          if (B[k] > 0 && H[k] <= B[k] + 0.02) continue;
          const lead = dx || dz ? Math.max(0, (ex * dx + ez * dz) / q) : 0.3, w = (0.18 + lead * lead) * (1 - Math.abs(q - 1.17) / 0.34);
          if (w <= 0) continue;
          if (!pass) sum += w; else H[k] = Math.max(H[k], Math.min(1.2, H[k] + give * w));
        }
      }
    }
    grow(a, b, c, d); wake(a, b, c, d);
    return moved;
  }

  const api = {
    mesh, grains, W, D,
    get moving() { return active > 0; },
    height(x, z) { return -DEPTH + H[at(x, z)] * DEPTH; },
    // Drag the finger from (ax, az) to (bx, bz); pat = it has just come down. Returns how much sand it moved. What it takes
    // depends only on the way it goes, so a fast finger leaves the same clean furrow as a slow one, and a still one none.
    dig(ax, az, bx, bz, r, pat = false) {
      const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / (r * 0.22))), dx = len > 1e-4 ? (bx - ax) / len : 0, dz = len > 1e-4 ? (bz - az) / len : 0;
      const dose = pat ? PAT : (len / n / (2 * r)) * PASS;
      let moved = 0;
      if (dose > 0) for (let i = 1; i <= n; i++) moved += press(ax + (bx - ax) * (i / n), az + (bz - az) * (i / n), r, dx, dz, dose);
      // grains roll off, forward and to the sides
      const many = Math.min(5, moved * 0.03 + (Math.random() < moved * 0.05 ? 1 : 0)) | 0;
      for (let i = 0; i < many; i++) {
        const s = Math.random() * 2 - 1, f = Math.random() * 0.7 + 0.3, sp = 0.5 + Math.random() * 1.1;
        const gx = bx + (dx * f - dz * s) * r, gz = bz + (dz * f + dx * s) * r;
        grain(gx, api.height(gx, gz) + 0.05, gz, (dx * 0.8 - dz * s) * sp, 0.7 + Math.random() * 1.2, (dz * 0.8 + dx * s) * sp);
      }
      return moved;
    },
    // a puff of grains out of the sand (a bone popping up)
    burst(x, z, r, n = 22) {
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = 0.5 + Math.random() * 0.6; grain(x + Math.cos(a) * r * q, 0.02, z + Math.sin(a) * r * q * 0.7, Math.cos(a) * (0.6 + Math.random()), 1.5 + Math.random() * 1.6, Math.sin(a) * (0.6 + Math.random()), 1.2); }
    },
    // loose grains falling off something lifted at (x, y, z)
    shed(x, y, z, spread) { grain(x + (Math.random() - 0.5) * spread, y, z + (Math.random() - 0.5) * spread * 0.4, (Math.random() - 0.5) * 0.4, 0, 0.1, 0.9); },

    // Bury an object: note how high it reaches in every cell (inv: the tray's inverse world matrix).
    clearBuried() { B.fill(0); own.fill(0); E.fill(0); K.fill(1); },
    bury(obj, id, inv) {
      const m = new T.Matrix4(), va = new T.Vector3(), vb = new T.Vector3(), vc = new T.Vector3();
      obj.updateWorldMatrix(true, true);
      let cells = 0, sx = 0, sz = 0;
      obj.traverse((o) => {
        if (!o.isMesh || o.userData.outline) return;
        m.multiplyMatrices(inv, o.matrixWorld);
        const P = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : P.count;
        for (let t = 0; t < n; t += 3) {
          va.fromBufferAttribute(P, ix ? ix.getX(t) : t).applyMatrix4(m); vb.fromBufferAttribute(P, ix ? ix.getX(t + 1) : t + 1).applyMatrix4(m); vc.fromBufferAttribute(P, ix ? ix.getX(t + 2) : t + 2).applyMatrix4(m);
          const ax = (va.x + W / 2) / CX - 0.5, az = (va.z + D / 2) / CZ - 0.5, bx = (vb.x + W / 2) / CX - 0.5, bz = (vb.z + D / 2) / CZ - 0.5, cx = (vc.x + W / 2) / CX - 0.5, cz = (vc.z + D / 2) / CZ - 0.5;
          const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
          if (Math.abs(den) < 1e-6) continue;
          const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), i1 = Math.min(NX - 1, Math.floor(Math.max(ax, bx, cx))), j0 = Math.max(0, Math.ceil(Math.min(az, bz, cz))), j1 = Math.min(NZ - 1, Math.floor(Math.max(az, bz, cz)));
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const p = ((bz - cz) * (i - cx) + (cx - bx) * (j - cz)) / den, q = ((cz - az) * (i - cx) + (ax - cx) * (j - cz)) / den;
            if (p < -0.001 || q < -0.001 || p + q > 1.001) continue;
            const h = 1 + (p * va.y + q * vb.y + (1 - p - q) * vc.y) / DEPTH, k = j * NX + i;
            if (h > B[k]) { if (!own[k]) { cells++; sx += toX(i); sz += toZ(j); } B[k] = h; own[k] = id; }
          }
        }
      });
      return { cells, x: sx / Math.max(1, cells), z: sz / Math.max(1, cells) };
    },
    // the digging is over: every other row and every fourth column are enough (the shading comes from the picture)
    rest() {
      const ix = [], w = 89;
      for (let j = 0; j < 42; j += 2) for (let i = 0; i < 88; i += 4) { const p = j * w + i, q = p + 2 * w; ix.push(p, q, p + 4, q, q + 4, p + 4); }
      geo.setIndex(ix);
    },
    unbury(id) { for (let k = 0; k < N; k++) if (own[k] === id) { own[k] = 0; B[k] = 0; } },
    // Everything lies where it should: mark the sand round each thing, and make it as firm as it takes for her to rub
    // about `way` along (in tray units) before the thing comes free, whatever its size. list: [{ n, x, z, r, way }]
    settle(list, r, share) {
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const k = j * NX + i;
        if (!own[k]) continue;
        for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) {
          const jj = j + b, ii = i + a, d = Math.hypot(a, b);
          if (d > 4 || jj < 0 || ii < 0 || jj >= NZ || ii >= NX) continue;
          const o = jj * NX + ii; E[o] = Math.max(E[o], B[k] - 0.02 * d);
        }
      }
      const perWay = ((PASS / (2 * r)) * Math.PI * r * r * 0.667) / (CX * CZ);
      for (const m of list) {
        let v = 0;
        for (let k = 0; k < N; k++) if (own[k] === m.n && B[k] > 0.16) v += Math.max(0, G[k] - B[k] * 0.72);
        const firm = clamp((v * share) / (m.way * perWay * WASTE), 0.16, 1.4);
        for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
          const q = clamp((Math.hypot(toX(i) - m.x, toZ(j) - m.z) / m.r - 1.05) / 0.5, 0, 1), k = j * NX + i;
          if (q < 1) K[k] = firm + (K[k] - firm) * q * q * (3 - 2 * q);
        }
      }
      grow(0, NX - 1, 0, NZ - 1);
    },
    // the height that only `part` of its cells rise above (to set how much of it peeks out)
    reach(id, part = 0.04) {
      const h = []; for (let k = 0; k < N; k++) if (own[k] === id) h.push(B[k]);
      h.sort((a, b) => b - a);
      return h[Math.min(h.length - 1, (h.length * part) | 0)] ?? 1;
    },
    // how much of buried thing `id` stands clear of the sand, 0..1 (its low skirts don't count)
    seen(id) {
      let all = 0, on = 0;
      for (let k = 0; k < N; k++) if (own[k] === id && B[k] > 0.16) { all++; if (H[k] < B[k] * 0.72) on++; }
      return all ? on / all : 0;
    },
    // the middle of the part still under sand (for hints); null when it is all clear
    hidden(id) {
      let n = 0, x = 0, z = 0;
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; if (own[k] === id && B[k] > 0.16 && H[k] >= B[k] * 0.72) { n++; x += toX(i); z += toZ(j); } }
      return n ? { x: x / n, z: z / n, n } : null;
    },
    // the thing works itself loose: the last sand runs off it into a hollow a little wider than itself, and it is no
    // longer part of the ground
    release(id) {
      const M = 6; // cells of hollow round it
      let a = NX, b = -1, c = NZ, d = -1;
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (own[j * NX + i] === id) { a = Math.min(a, i); b = Math.max(b, i); c = Math.min(c, j); d = Math.max(d, j); }
      if (b < 0) return;
      for (let j = Math.max(0, c - M); j <= Math.min(NZ - 1, d + M); j++) for (let i = Math.max(0, a - M); i <= Math.min(NX - 1, b + M); i++) {
        let q = 99;
        for (let jj = Math.max(0, j - M); jj <= Math.min(NZ - 1, j + M); jj++) for (let ii = Math.max(0, i - M); ii <= Math.min(NX - 1, i + M); ii++) if (own[jj * NX + ii] === id) q = Math.min(q, (ii - i) ** 2 + (jj - j) ** 2);
        if (q > M * M) continue;
        const k = j * NX + i, h = 0.05 + 0.05 * R[k] + 0.75 * (Math.sqrt(q) / M) ** 2;
        if (own[k] !== id && own[k]) continue;
        if (h < H[k]) { H[k] = h; T1[k] = now; }
      }
      for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const k = j * NX + i; if (own[k] === id) { own[k] = 0; B[k] = 0; } }
      for (let j = Math.max(0, c - 5); j <= Math.min(NZ - 1, d + 5); j++) for (let i = Math.max(0, a - 5); i <= Math.min(NX - 1, b + 5); i++) E[j * NX + i] = 0;
      a = Math.max(0, a - M - 2); b = Math.min(NX - 1, b + M + 2); c = Math.max(0, c - M - 2); d = Math.min(NZ - 1, d + M + 2);
      grow(a, b, c, d); wake(a, b, c, d, 0.7);
    },
    // Smooth sand for the next dig: raked ripples, with a low mound and a dimple of bone wherever something lies.
    // sec 0 = at once (the first round is ready before she sees it).
    rake(sec = 0.9, mounds = []) {
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const x = toX(i), z = toZ(j), k = j * NX + i;
        let h = 0.985 + 0.034 * Math.sin((z + 0.16 * Math.sin(x * 1.15)) * 20) + 0.012 * (R[k] - 0.5);
        for (const m of mounds) h += 0.06 * Math.exp(-(((x - m.x) / m.r) ** 2 + ((z - m.z) / (m.r * 0.8)) ** 2) * 1.6);
        const e = Math.min(x + W / 2, W / 2 - x, z + D / 2, D / 2 - z);  // it dips a little at the boards
        G[k] = h - 0.12 * Math.max(0, 1 - e / 0.22) ** 2;
      }
      if (sec <= 0) { H.set(G); T1.fill(-9); grow(0, NX - 1, 0, NZ - 1); refill = null; return; }
      refill = { t0: now, sec };
    },
    get raking() { return !!refill; },

    tick(dt) {
      now += dt;
      if (refill) {
        const p = clamp((now - refill.t0) / refill.sec, 0, 1), k0 = 1 - Math.exp(-dt * (4 + 10 * p));
        for (let k = 0; k < N; k++) {
          if (T1[k] > refill.t0 && refill.t0 > 0) continue;                 // where she has already dug again, her hole stays
          const d = G[k] - H[k];
          H[k] = p >= 1 ? G[k] : H[k] + d * k0 * (0.55 + 0.9 * R[k]);
        }
        if (p >= 1) refill = null;
        grow(0, NX - 1, 0, NZ - 1);
      }
      if (active > 0) {
        active -= dt;
        const a = Math.max(1, box.a - 2), b = Math.min(NX - 2, box.b + 2), c = Math.max(1, box.c - 2), d = Math.min(NZ - 2, box.d + 2);
        for (let pass = 0; pass < 2; pass++) for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
          const k = j * NX + i, h = H[k], t = TALUS * (0.75 + 0.7 * R[k]);
          let e = h - H[k + 1] - t; if (e > 0) { e *= 0.24; H[k] -= e; H[k + 1] += e; }
          e = h - H[k - 1] - t; if (e > 0) { e *= 0.24; H[k] -= e; H[k - 1] += e; }
          e = h - H[k + NX] - t * 1.1; if (e > 0) { e *= 0.27; H[k] -= e; H[k + NX] += e; }  // the tray slopes toward her: it runs that way first
          e = h - H[k - NX] - t; if (e > 0) { e *= 0.2; H[k] -= e; H[k - NX] += e; }
        }
        box.a = a; box.b = b; box.c = c; box.d = d;
        grow(a, b, c, d);
      }
      if (dirty) write();
      let live = false;
      for (let i = 0; i < MAXG; i++) {
        const g = gr[i];
        if (!g.on) continue;
        live = true;
        g.life -= dt; g.vy -= 9 * dt;
        g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.a += (Math.abs(g.vx) + Math.abs(g.vz)) * dt * 8;
        const inside = Math.abs(g.x) < W / 2 - 0.05 && Math.abs(g.z) < D / 2 - 0.05, y = inside ? api.height(g.x, g.z) + 0.022 * g.s : -9;
        if (g.y < y) { g.y = y; g.vy = 0; g.vx *= 1 - Math.min(1, dt * 7); g.vz = g.vz * (1 - Math.min(1, dt * 6)) + dt * 0.9; }
        if (g.life <= 0 || !inside) { g.on = false; grains.setMatrixAt(i, none); continue; }
        const s = g.s * Math.min(1, g.life * 5);
        grains.setMatrixAt(i, m4.compose(p3.set(g.x, g.y, g.z), q4.setFromEuler(e3.set(g.a, g.a * 0.7, i)), s3.setScalar(s)));
      }
      grains.visible = live;
      if (live) grains.instanceMatrix.needsUpdate = true;
    },
    dispose() { tex.dispose(); gGeo.dispose(); },
  };
  return api;
}

// Where the finger meets the sand: screen point -> tray space { x, z } (null if the ray misses). A finger that slips a
// little past the boards still digs along the edge.
const _ray = new T.Raycaster(), _ndc = new T.Vector2(), _inv = new T.Matrix4(), _o = new T.Vector3(), _d = new T.Vector3();
export function fingerOnSand(tray, sx, sy, slip = 0.45) {
  _ndc.set((sx / innerWidth) * 2 - 1, -(sy / innerHeight) * 2 + 1);
  _ray.setFromCamera(_ndc, camera);
  _inv.copy(tray.matrixWorld).invert();
  _o.copy(_ray.ray.origin).applyMatrix4(_inv);
  _d.copy(_ray.ray.direction).transformDirection(_inv);
  if (_d.y > -1e-4) return null;
  const t = (-0.06 - _o.y) / _d.y, x = _o.x + _d.x * t, z = _o.z + _d.z * t;
  if (Math.abs(x) > W / 2 + slip || Math.abs(z) > D / 2 + slip) return null;
  return { x: clamp(x, -W / 2 + 0.06, W / 2 - 0.06), z: clamp(z, -D / 2 + 0.06, D / 2 - 0.06) };
}
