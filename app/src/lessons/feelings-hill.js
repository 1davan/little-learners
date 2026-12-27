// The picnic hill of Feelings, Level 1: a grassy knoll that grows out of the meadow. It is painted with the meadow's
// own ground paint (so its foot melts into the lawn), has two low shoulders where the friends who comforted Pip sit,
// grass and daisies on its slopes, and a gingham blanket laid over the top that hangs down the front.
// hillY(x, z) is the height of the grass at a spot (measured from the hill's centre): everything that stands, walks or
// hops on the hill asks it, so nobody ever sinks in or floats.
import * as T from '../three.js';
import { toonUnique } from '../engine/toon.js';
import { paintGround } from '../engine/scenery-paint.js';
import { makeFlower } from '../engine/scenery.js';
import { physics } from '../engine/physics.js';

const CLOTH = 0.05;               // blanket thickness: the grass top lies this far under the stage's top
const FLAT = 3.05;                // radius of the level top
const SHOULDER = { x: 7.2, z: -1.9, rx: 3.3, rz: 2.7, h: 1.0 };
const foot = (a) => 6.35 - 0.85 * Math.cos(a) + 0.16 * Math.sin(a * 3 + 1); // short in front, long behind (a: 0 = front)
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => v * v * (3 - 2 * v);

export function hillY(x, z, top = 3) {
  const r = Math.hypot(x, z), H = top - CLOTH, R1 = foot(Math.atan2(x, z));
  const main = smooth(clamp01((R1 - r) / (R1 - FLAT)) ** 0.92);
  const S = SHOULDER, d = ((Math.abs(x) - S.x) / S.rx) ** 2 + ((z - S.z) / S.rz) ** 2;
  return H * main + S.h * clamp01(1 - d) ** 1.5 * (1 - main);
}

// the lawn's paint, plus: strokes of grass combed down the slope, a sunny crown, deeper green low on the sides
function hillPaint(c) {
  const m = paintGround('grass', { base: 0xa3cf77, light: 0xc0df90, shade: 0x86ba66, far: 0x97c97c }).material; // (as in meadowSpring)
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    prev.call(m, s, r);
    s.fragmentShader = s.fragmentShader.replace('outgoingLight = c; diffuseColor.a = a;', `
  vec2 hp = vW.xz - vec2(${c.x.toFixed(2)}, ${c.z.toFixed(2)});
  float hr = length(hp), ha = atan(hp.x, hp.y);
  float up = clamp(vW.y / 2.9, 0.0, 1.0), steep = smoothstep(0.03, 0.4, 1.0 - vWN.y);
  float comb = wNoise(vec2(ha * 17.0 + wNoise(vec2(ha * 5.0, hr)) * 1.4, hr * 1.5));
  float fine = wNoise(vec2(ha * 46.0, hr * 2.6));
  c = mix(c, c * vec3(0.84, 0.92, 0.82), steep * (0.45 + 0.55 * smoothstep(0.45, 0.8, comb)));
  c = mix(c, uLight * 1.04, steep * smoothstep(0.62, 0.9, fine) * 0.2);
  c = mix(c, uLight * 1.03, smoothstep(0.80, 1.0, up) * 0.6);
  c *= mix(vec3(1.0), vec3(0.90, 0.95, 0.88), steep * (1.0 - up));
  outgoingLight = c; diffuseColor.a = a;`);
  };
  m.customProgramCacheKey = () => 'world-picnic-hill';
  return m;
}

function hillMesh(c, top) {
  const NA = 112, R = [];
  for (let r = 0; r < 2.7; r += 0.9) R.push(r);
  for (let r = 2.7; r < 7.2; r += 0.16) R.push(r);
  for (let r = 7.2; r < 11.6; r += 0.4) R.push(r);
  const pos = [], idx = [];
  for (const r of R) for (let i = 0; i < NA; i++) {
    const a = (i / NA) * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r, h = hillY(x, z, top);
    pos.push(x, h - 0.03 * (1 - clamp01(h / 0.15)), z); // (it dives just under the lawn at its foot)
  }
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < NA; i++) {
    const a = j * NA + i, b = j * NA + ((i + 1) % NA), d = a + NA, e = b + NA;
    if (Math.max(pos[a * 3 + 1], pos[b * 3 + 1], pos[d * 3 + 1], pos[e * 3 + 1]) <= -0.029) continue; // under the lawn
    if (j > 0) idx.push(a, d, b);
    idx.push(b, d, e);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new T.Mesh(g, hillPaint(c));
  m.castShadow = m.receiveShadow = true;
  return m;
}

// Tufts of soft curved blades, lit like the lawn they grow from (their normals point up). spots: [x, z, size]...
function grass(spots, top) {
  const pos = [], col = [], nor = [], idx = [];
  for (const [x0, lean, yaw, h, w] of [[-0.13, -0.75, 0.3, 0.27, 0.05], [-0.06, -0.3, -0.5, 0.4, 0.055], [0.01, 0.12, 0.2, 0.46, 0.06], [0.08, 0.45, -0.2, 0.36, 0.055], [0.15, 0.85, 0.5, 0.25, 0.05]]) {
    const b0 = pos.length / 3, N = 4;
    for (let i = 0; i <= N; i++) {
      const t = i / N, cx = x0 + Math.sin(lean) * h * t * t, cy = h * t * (1 - 0.12 * t), hw = w * (1 - t) ** 0.7;
      for (const s of [-1, 1]) { pos.push(cx + s * hw * Math.cos(yaw), cy, s * hw * Math.sin(yaw)); nor.push(0.1, 0.95, 0.3); const k = 0.72 + 0.28 * t; col.push(k, k, k); }
      if (i < N) { const a = b0 + i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const im = new T.InstancedMesh(g, toonUnique(0x78b257, { vertexColors: true, side: T.DoubleSide }), spots.length);
  const o = new T.Object3D();
  spots.forEach(([x, z, s], i) => {
    o.position.set(x, hillY(x, z, top) - 0.03, z);
    o.rotation.set(0, Math.sin(i * 7.3) * 0.9, 0);
    o.scale.set(s, s * (0.85 + 0.3 * Math.abs(Math.sin(i * 3.1))), s);
    o.updateMatrix(); im.setMatrixAt(i, o.matrix);
  });
  im.receiveShadow = true;
  im.userData.noPoke = true;
  return im;
}

// The gingham blanket: a square of cloth laid on the top and let down the slope by arc length, with soft folds where it
// hangs. Three tones (cream, rose, red) as in real gingham, and a red hem.
const CELL = 0.44, NU = 11, NV = 11, SUB = 2, V0 = -1.15;
const GING = [0xfff8ee, 0xf6a79f, 0xe85a50].map((h) => new T.Color(h)), HEM = new T.Color(0xd9483f);
function blanket(top) {
  const yaw = 0.05, W = NU * CELL;
  const place = (u, v, off) => {
    const uu = u * Math.cos(yaw) + v * Math.sin(yaw), vv = v * Math.cos(yaw) - u * Math.sin(yaw);
    const rho = Math.hypot(uu, vv), dx = rho ? uu / rho : 0, dz = rho ? vv / rho : 1;
    // walk down the hill along this direction until the cloth's length is used up
    let r = 0, y = hillY(0, 0, top), s = 0, ny = 1, nr = 0;
    const st = 0.04;
    while (s < rho) {
      const r2 = r + st, y2 = hillY(dx * r2, dz * r2, top), l = Math.hypot(st, y2 - y), k = Math.min(1, (rho - s) / l);
      nr = -(y2 - y) / l; ny = st / l;
      r += st * k; y += (y2 - y) * k; s += l;
    }
    const hang = clamp01((rho - FLAT + 0.1) / 1.2), side = clamp01((Math.abs(u) - W * 0.36) / 0.6);
    const fold = hang * (0.055 + 0.055 * Math.sin(u * 4.4 + 0.6)) + side * 0.02 * (1 + Math.sin(v * 5));
    const o = off + fold;
    return [dx * (r + nr * o), y + ny * o, dz * (r + nr * o)];
  };
  const pos = [], col = [], shell = [], sidx = [];
  const nu = NU * SUB, nv = NV * SUB, U = (i) => -W / 2 + (W * i) / nu, V = (j) => V0 + (NV * CELL * j) / nv;
  const P = [], Q = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { P.push(place(U(i), V(j), CLOTH)); Q.push(place(U(i), V(j), 0.004)); }
  const at = (i, j) => i * (nv + 1) + j;
  const quad = (a, b, c, d, k) => { for (const p of [a, b, c, a, c, d]) { pos.push(...p); col.push(k.r, k.g, k.b); } };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const k = GING[((i / SUB | 0) % 2) + ((j / SUB | 0) % 2)];
    quad(P[at(i, j)], P[at(i, j + 1)], P[at(i + 1, j + 1)], P[at(i + 1, j)], k);
  }
  const ring = [];
  for (let j = 0; j < nv; j++) ring.push(at(0, j));
  for (let i = 0; i < nu; i++) ring.push(at(i, nv));
  for (let j = nv; j > 0; j--) ring.push(at(nu, j));
  for (let i = nu; i > 0; i--) ring.push(at(i, 0));
  ring.forEach((a, k) => { const b = ring[(k + 1) % ring.length]; quad(P[a], Q[a], Q[b], P[b], HEM); });
  // smooth normals across the checks: average the face normals of each place
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const n = g.attributes.normal, sum = new Map(), key = (i) => `${pos[i * 3].toFixed(3)},${pos[i * 3 + 1].toFixed(3)},${pos[i * 3 + 2].toFixed(3)}`;
  const topN = nu * nv * 6;
  for (let i = 0; i < topN; i++) { const k = key(i), v = sum.get(k) || new T.Vector3(); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); sum.set(k, v); }
  for (let i = 0; i < topN; i++) { const v = sum.get(key(i)).clone().normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  const m = new T.Mesh(g, toonUnique(0xffffff, { vertexColors: true }));
  m.castShadow = m.receiveShadow = true;
  // the ink line round the cloth: a welded shell of its rim, pushed outward
  ring.forEach((a, k) => {
    const p = P[a], q = Q[a], prev = P[ring[(k + ring.length - 1) % ring.length]], next = P[ring[(k + 1) % ring.length]];
    const t = new T.Vector3(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]).normalize();
    const v = sum.get(`${p[0].toFixed(3)},${p[1].toFixed(3)},${p[2].toFixed(3)}`)?.clone().normalize() || new T.Vector3(0, 1, 0);
    const out = t.cross(v).normalize().multiplyScalar(-0.022);
    shell.push(p[0], p[1], p[2], p[0] + out.x, p[1] + out.y, p[2] + out.z, q[0] + out.x, q[1] + out.y, q[2] + out.z);
    const b = k * 3, d = ((k + 1) % ring.length) * 3;
    sidx.push(b, b + 1, d + 1, b, d + 1, d, b + 1, b + 2, d + 2, b + 1, d + 2, d + 1);
  });
  const sg = new T.BufferGeometry();
  sg.setAttribute('position', new T.Float32BufferAttribute(shell, 3));
  sg.setIndex(sidx);
  const line = new T.Mesh(sg, new T.MeshBasicMaterial({ color: 0x7a2c33, side: T.DoubleSide }));
  line.userData.outline = true;
  m.add(line);
  return m;
}

export function makeHill(c, top) {
  const g = new T.Group();
  g.add(hillMesh(c, top), blanket(top));
  // grass: a loose fringe round the crest (never under the blanket or the friend's feet) and drifts down the slopes
  const tufts = [];
  for (let i = 0; i < 34; i++) {
    const a = 0.98 + (i / 33) * (Math.PI * 2 - 1.96) + Math.sin(i * 5.1) * 0.05;
    const r = FLAT + 0.12 + 0.16 * Math.sin(i * 2.7);
    tufts.push([Math.sin(a) * r, Math.cos(a) * r, 0.85 + 0.25 * Math.sin(i * 1.9)]);
  }
  for (const [a, r, n] of [[-0.95, 4.3, 5], [-0.42, 4.95, 6], [0.2, 5.15, 6], [0.66, 4.7, 6], [1.15, 4.2, 5], [1.5, 5.4, 5], [-1.5, 5.3, 5], [-0.75, 5.7, 5], [0.92, 5.75, 5]]) {
    for (let i = 0; i < n; i++) { const t = i * 2.4, d = 0.42 * Math.sqrt(i); tufts.push([Math.sin(a) * r + Math.cos(t) * d * 1.2, Math.cos(a) * r + Math.sin(t) * d * 0.7, 0.8 + 0.3 * Math.abs(Math.sin(i * 2.2 + a))]); }
  }
  g.add(grass(tufts, top));
  // daisies and buttercups in two loose drifts either side of the blanket, a few strays
  for (const [x, z, col, s] of [[-2.55, 4.15, 0xf58fb4, 1.05], [-3.0, 3.85, 0xfff6e8, 0.95], [-2.2, 4.75, 0xfff6e8, 0.9], [-3.35, 4.5, 0xf7cf62, 0.95], [-3.75, 3.2, 0xf58fb4, 0.9],
    [2.75, 4.0, 0xf7cf62, 1.05], [3.2, 3.6, 0xfff6e8, 0.95], [2.45, 4.7, 0xfff6e8, 0.9], [3.3, 4.35, 0xf58fb4, 1.0], [3.95, 2.9, 0xf7cf62, 0.9]]) {
    const f = makeFlower(col); f.position.set(x, hillY(x, z, top) - 0.02, z); f.scale.setScalar(s); f.rotation.y = x * 0.4; g.add(f);
  }
  return g;
}

// Solid ground for the story props: a round level top and slopes made of tilted slabs, so a ball that leaves the top
// rolls down the grass (it used to drop through the slope).
export function hillPhysics(c, top) {
  for (let i = 0; i < 6; i++) physics.box(new T.Vector3(c.x, top - 0.25, c.z), new T.Vector3(FLAT * 1.94, 0.5, FLAT * 0.54), (i * Math.PI) / 6);
  const N = 20, q = new T.Quaternion(), up = new T.Vector3(), t = new T.Vector3(), out = new T.Vector3(), mt = new T.Matrix4();
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, R1 = foot(a), sx = Math.sin(a), cz = Math.cos(a);
    for (const [k0, k1] of [[0, 0.22], [0.22, 0.5], [0.5, 0.78], [0.78, 1]]) {
      const r0 = FLAT + (R1 - FLAT) * k0, r1 = FLAT + (R1 - FLAT) * k1;
      const y0 = hillY(sx * r0, cz * r0, top), y1 = hillY(sx * r1, cz * r1, top), len = Math.hypot(r1 - r0, y1 - y0);
      out.set(sx * (r1 - r0), y1 - y0, cz * (r1 - r0)).normalize();
      t.set(cz, 0, -sx); up.crossVectors(out, t); // t x: along the hill, up: off the slope, out: downhill
      if (up.y < 0) up.negate();
      mt.makeBasis(new T.Vector3().crossVectors(up, out), up, out); q.setFromRotationMatrix(mt);
      const rm = (r0 + r1) / 2;
      physics.slab(new T.Vector3(c.x + sx * rm, (y0 + y1) / 2, c.z + cz * rm).addScaledVector(up, -0.15), new T.Vector3((2 * Math.PI * r1) / N * 1.04, 0.3, len * 1.03), q, { friction: 0.8, bounce: 0.2 });
    }
  }
}
