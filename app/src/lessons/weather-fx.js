// Weather maker: everything that falls or flies. Fixed pools, one or two draw calls each, nothing allocated per frame.
//   Rain   fat toy drops that start inside the cloud, fall slanted by the wind and burst where they really land
//   Snow   big soft crystals that drift down; each one that lands adds to the snow just there (cover.dab)
//   Trail  the ribbon of air behind her finger
//   Gusts  long pale streaks carried across the hill by the wind
//   Leaves lie on the grass, lift off when the wind blows and come down somewhere new
//   Rope   a thin round line between two moving points (washing line, kite string)
import * as T from '../three.js';
import { basic, toonUnique } from '../engine/toon.js';
import { U, cover, hill } from './weather-mat.js';

const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3(), ZERO = new T.Matrix4().makeScale(0, 0, 0);
const rnd = (a, b) => a + Math.random() * (b - a);
function paintGeo(g, fn) { const P = g.attributes.position, c = new Float32Array(P.count * 3), k = new T.Color(); for (let i = 0; i < P.count; i++) { k.setHex(fn(P.getX(i), P.getY(i), P.getZ(i))); c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b; } g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; }
function pool(geo, mat, n) { const im = new T.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.instanceMatrix.setUsage(T.DynamicDrawUsage); for (let i = 0; i < n; i++) im.setMatrixAt(i, ZERO); return im; }

function beads() {
  const pos = [], idx = [], b = new T.IcosahedronGeometry(0.036, 0), P = b.attributes.position;
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.3, s = k % 2 ? 0.75 : 1.1, o = pos.length / 3; for (let i = 0; i < P.count; i++) { pos.push(P.getX(i) * s + Math.cos(a) * 0.17, P.getY(i) * s + (k % 2 ? 0.09 : 0.15), P.getZ(i) * s + Math.sin(a) * 0.17); idx.push(o + i); } }
  const o = pos.length / 3, n = 18; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(c * 0.2, 0.012, s * 0.2, c * 0.165, 0.012, s * 0.165); const j = (i + 1) % n; idx.push(o + i * 2, o + i * 2 + 1, o + j * 2, o + j * 2, o + i * 2 + 1, o + j * 2 + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
export class Rain {
  constructor(root, top, n = 260) {
    this.top = top; this.n = n;
    const pts = []; for (let i = 0; i <= 9; i++) { const a = (i / 9) * Math.PI; pts.push(new T.Vector2(Math.max(0, Math.sin(a) * Math.sin(a / 2) ** 1.0) * 0.082, -0.13 + (1 - Math.cos(Math.PI - a)) * 0.22)); }
    const g = new T.LatheGeometry(pts.reverse(), 7);
    this.im = pool(paintGeo(g, (x, y) => { const k = Math.max(0, Math.min(1, (y + 0.1) / 0.3)); return new T.Color(0x86c6f6).lerp(new T.Color(0xd4eeff), k).getHex(); }), new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide }), n);
    this.d = Array.from({ length: n }, () => ({ on: false, x: 0, y: 0, z: 0, v: 0, k: 1, age: 0 }));
    // the burst: a crown of round beads jumping up and out, over a thin ring on the ground
    const c = beads();
    this.sn = 110; this.sm = pool(c, new T.MeshBasicMaterial({ color: 0xd6f0ff, fog: false, side: T.DoubleSide }), this.sn);
    this.sp = Array.from({ length: this.sn }, () => ({ t: 1, x: 0, y: 0, z: 0, k: 1 })); this.si = 0; this.i = 0; this.acc = 0;
    root.add(this.im, this.sm);
  }
  splash(x, y, z, k = 1) { const s = this.sp[this.si = (this.si + 1) % this.sn]; s.t = 0; s.x = x; s.y = y; s.z = z; s.k = k; }
  // rate drops a second from a cloud (centre x, base y, half width w), most of them under her finger (fx)
  pour(rate, dt, x, y, w, fx) {
    this.acc += rate * dt;
    while (this.acc >= 1) {
      this.acc -= 1;
      const d = this.d[this.i = (this.i + 1) % this.n];
      if (d.on) continue;
      const near = Math.random() < 0.5;
      d.on = true; d.x = near ? Math.max(x - w, Math.min(x + w, fx + (Math.random() + Math.random() - 1) * 0.8)) : rnd(x - w, x + w);
      d.y = y - Math.random() * 0.5; d.z = rnd(-1.9, 3.9); d.v = rnd(7.5, 9.5); d.k = rnd(1.0, 1.6); d.age = 0;
    }
  }
  update(dt, land) {
    const wind = U.uWind.value, slant = wind * 2.6;
    let live = 0; // (idle pools are not drawn at all)
    _e.set(0, 0, Math.atan2(slant, 9)); _q.setFromEuler(_e);
    for (let i = 0; i < this.n; i++) {
      const d = this.d[i];
      if (!d.on) continue;
      d.age += dt; d.x += slant * dt; d.y -= d.v * dt;
      const floor = this.top(d.x, d.z);
      live++;
      if (d.y <= floor) { d.on = false; this.im.setMatrixAt(i, ZERO); this.splash(d.x, floor + 0.01, d.z, d.k); if (land) land(d.x, d.z); continue; }
      const k = d.k * Math.min(1, d.age * 9);
      this.im.setMatrixAt(i, _m.compose(_p.set(d.x, d.y, d.z), _q, _s.set(k, k, k)));
    }
    this.im.visible = live > 0; if (live) this.im.instanceMatrix.needsUpdate = true;
    _q.identity(); live = 0;
    for (let i = 0; i < this.sn; i++) {
      const s = this.sp[i];
      if (s.t >= 1) continue;
      live++; s.t = Math.min(1, s.t + dt / 0.26);
      if (s.t >= 1) { this.sm.setMatrixAt(i, ZERO); continue; }
      const up = Math.sin(s.t * Math.PI), wide = 0.5 + s.t * 0.9;
      this.sm.setMatrixAt(i, _m.compose(_p.set(s.x, s.y, s.z), _q, _s.set(wide * s.k, up * s.k, wide * s.k)));
    }
    this.sm.visible = live > 0; if (live) this.sm.instanceMatrix.needsUpdate = true;
  }
}

// one crystal: six arms, each with a pair of twigs, thick enough to read from across the room
function flakeGeo() {
  const pos = [], idx = [];
  const bar = (ax, ay, bx, by, w) => { const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy), nx = (-dy / l) * w, ny = (dx / l) * w, o = pos.length / 3; pos.push(ax + nx, ay + ny, 0, ax - nx, ay - ny, 0, bx - nx * 0.7, by - ny * 0.7, 0, bx + nx * 0.7, by + ny * 0.7, 0, bx + (dx / l) * w, by + (dy / l) * w, 0); idx.push(o, o + 1, o + 2, o, o + 2, o + 3, o + 3, o + 2, o + 4); };
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    bar(0, 0, c * 0.19, s * 0.19, 0.024);
    for (const k of [-1, 1]) { const b = a + k * 0.85; bar(c * 0.1, s * 0.1, c * 0.1 + Math.cos(b) * 0.075, s * 0.1 + Math.sin(b) * 0.075, 0.02); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
export class Snow {
  constructor(root, top, n = 150) {
    this.top = top; this.n = n; this.i = 0; this.acc = 0;
    this.im = pool(flakeGeo(), new T.MeshBasicMaterial({ color: 0xffffff, fog: false, side: T.DoubleSide }), n);
    this.d = Array.from({ length: n }, () => ({ on: false, x: 0, y: 0, z: 0, v: 0, k: 1, ph: 0, r: 0, w: 0, age: 0 }));
    root.add(this.im);
  }
  shed(rate, dt, x, y, w) {
    this.acc += rate * dt;
    while (this.acc >= 1) {
      this.acc -= 1;
      const d = this.d[this.i = (this.i + 1) % this.n];
      if (d.on) continue;
      d.on = true; d.x = rnd(x - w, x + w); d.y = y - Math.random() * 0.4; const near = Math.random() < 0.22; d.z = near ? rnd(1.6, 3.8) : rnd(-3.4, 0.1); d.v = rnd(2.7, 3.7); d.k = near ? rnd(0.6, 0.95) : rnd(0.8, 1.5); // (most fall behind the friends: their faces stay clear)
      d.ph = rnd(0, 6.3); d.r = rnd(0, 3); d.w = rnd(-1.6, 1.6); d.age = 0;
    }
  }
  update(dt, land) {
    const wind = U.uWind.value; let live = 0;
    for (let i = 0; i < this.n; i++) {
      const d = this.d[i];
      if (!d.on) continue;
      live++; d.age += dt; d.ph += dt * 2.2; d.r += d.w * dt;
      d.x += (Math.sin(d.ph) * 0.55 + wind * 3.4) * dt; d.y -= d.v * dt;
      const floor = this.top(d.x, d.z);
      if (d.y <= floor) { d.on = false; this.im.setMatrixAt(i, ZERO); land(d.x, d.z); continue; }
      const k = d.k * Math.min(1, d.age * 7);
      _q.setFromEuler(_e.set(Math.sin(d.ph * 0.7) * 0.5, Math.cos(d.ph * 0.5) * 0.6, d.r));
      this.im.setMatrixAt(i, _m.compose(_p.set(d.x, d.y, d.z), _q, _s.set(k, k, k)));
    }
    this.im.visible = live > 0; if (live) this.im.instanceMatrix.needsUpdate = true;
  }
}

export class Trail {
  constructor(root, n = 30) {
    this.n = n; this.p = Array.from({ length: n }, () => ({ x: 0, y: 0, age: 9 })); this.head = -1; this.z = 1.6;
    const g = new T.BufferGeometry();
    this.pos = new Float32Array(n * 2 * 3); this.uv = new Float32Array(n * 2 * 3);
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); g.setAttribute('aU', new T.BufferAttribute(this.uv, 3));
    const ix = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    g.setIndex(ix);
    this.m = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uT: U.uT },
      vertexShader: 'attribute vec3 aU; varying vec3 vU; void main() { vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vU; uniform float uT;
void main() {
  float y = vU.x + sin(vU.z * 1.6 + uT * 2.0) * 0.10;
  float a = smoothstep(0.17, 0.09, abs(y)) + smoothstep(0.10, 0.04, abs(y - 0.52)) * 0.8 + smoothstep(0.08, 0.03, abs(y + 0.55)) * 0.7;
  gl_FragColor = vec4(1.0, 1.0, 1.0, clamp(a, 0.0, 1.0) * vU.y * 0.85);
  #include <colorspace_fragment>
}` }));
    this.m.frustumCulled = false; this.m.renderOrder = 5; this.dist = 0; this.last = -1;
    root.add(this.m);
  }
  cut() { this.last = -1; }
  add(x, y) {
    const q = this.last >= 0 ? this.p[this.last] : null;
    if (q && Math.hypot(q.x - x, q.y - y) < 0.12) return;
    this.head = (this.head + 1) % this.n;
    const a = this.p[this.head]; a.x = x; a.y = y; a.age = 0; a.start = !q; this.last = this.head;
  }
  update(dt) {
    let u = 0;
    for (let i = 0; i < this.n; i++) {
      const j = (this.head - i + this.n * 2) % this.n, a = this.p[j], b = this.p[(j - 1 + this.n) % this.n], f = this.p[(j + 1) % this.n];
      a.age += dt;
      const nx0 = i === 0 ? a.x - b.x : f.x - a.x, ny0 = i === 0 ? a.y - b.y : f.y - a.y, l = Math.hypot(nx0, ny0) || 1;
      u += l;
      const life = Math.max(0, 1 - a.age / 0.75), w = 0.42 * Math.sin(Math.min(1, (i + 1) / 6) * Math.PI / 2) * (0.35 + 0.65 * life);
      const nx = (-ny0 / l) * w, ny = (nx0 / l) * w, k = i * 6;
      this.pos[k] = a.x + nx; this.pos[k + 1] = a.y + ny; this.pos[k + 2] = this.z; this.pos[k + 3] = a.x - nx; this.pos[k + 4] = a.y - ny; this.pos[k + 5] = this.z;
      const al = a.start || i === this.n - 1 ? 0 : life;
      this.uv[k] = 1; this.uv[k + 1] = al; this.uv[k + 2] = u; this.uv[k + 3] = -1; this.uv[k + 4] = al; this.uv[k + 5] = u;
    }
    this.m.visible = this.p[this.head < 0 ? 0 : this.head].age < 0.8;
    this.m.geometry.attributes.position.needsUpdate = this.m.geometry.attributes.aU.needsUpdate = true;
  }
}

export class Gusts {
  constructor(root, n = 9) {
    this.n = n; const g = new T.PlaneGeometry(2.6, 0.5, 26, 1);
    this.im = pool(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uT: U.uT, uA: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying float vS; uniform float uT; void main() { vUv = uv; vec4 w = instanceMatrix * vec4(position, 1.0); vS = instanceMatrix[3].x; w.y += sin(uv.x * 7.0 + instanceMatrix[3].y * 3.0 + uT * 2.0) * 0.12; gl_Position = projectionMatrix * modelViewMatrix * w; }',
      fragmentShader: `varying vec2 vUv; varying float vS; uniform float uA;
void main() {
  // a line that rolls up into a curl at the front end
  vec2 p = vec2((vUv.x - 0.82) * 2.6, (vUv.y - 0.5) * 0.5 - 0.09);
  float line = smoothstep(0.034, 0.012, abs(vUv.y - 0.82) * 0.5) * step(vUv.x, 0.82) * smoothstep(0.0, 0.35, vUv.x);
  float r = length(p + vec2(0.0, 0.07)), a = atan(p.y + 0.07, p.x), spiral = 0.16 - 0.028 * (1.57 - a);
  float curl = smoothstep(0.034, 0.012, abs(r - spiral)) * step(a, 1.62) * step(-2.6, a);
  gl_FragColor = vec4(1.0, 1.0, 1.0, max(line, curl) * uA);
  #include <colorspace_fragment>
}` }), n);
    this.im.renderOrder = 4;
    this.d = Array.from({ length: n }, (_, i) => ({ x: rnd(-8, 8), y: 0.6 + ((i * 0.618) % 1) * 4.6, z: rnd(-3, 1.8), k: rnd(0.75, 1.25) }));
    root.add(this.im);
  }
  update(dt) {
    const w = U.uWind.value, a = Math.min(1, Math.abs(w) * 1.3) ** 1.3 * 0.62;
    this.im.visible = a > 0.02; this.im.material.uniforms.uA.value = a;
    if (!this.im.visible) return;
    const dir = Math.sign(w) || 1;
    for (let i = 0; i < this.n; i++) {
      const d = this.d[i];
      d.x += w * (5.5 + (i % 3)) * dt;
      if (d.x > 9.5) d.x = -9.5; else if (d.x < -9.5) d.x = 9.5;
      this.im.setMatrixAt(i, _m.compose(_p.set(d.x, d.y, d.z), _q.identity(), _s.set(dir * d.k, d.k, 1)));
    }
    this.im.instanceMatrix.needsUpdate = true;
  }
}

export class Leaves {
  constructor(root, cols, n = 26, tree = { x: 4.6, y: 2.4, z: -2 }) {
    this.n = n; this.tree = tree;
    const sh = new T.Shape(); sh.moveTo(0, -0.17); sh.quadraticCurveTo(0.12, -0.05, 0.09, 0.06); sh.quadraticCurveTo(0.05, 0.14, 0, 0.19); sh.quadraticCurveTo(-0.05, 0.14, -0.09, 0.06); sh.quadraticCurveTo(-0.12, -0.05, 0, -0.17);
    const g = new T.ShapeGeometry(sh, 6), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, Math.abs(P.getX(i)) * 0.45 - P.getY(i) ** 2 * 0.8); g.computeVertexNormals();
    this.im = pool(g, toonUnique(0xffffff, { side: T.DoubleSide }), n); this.im.castShadow = true;
    this.d = Array.from({ length: n }, (_, i) => {
      const x = rnd(-5.6, 5.6), z = rnd(-0.6, 4.4), c = new T.Color(cols[i % cols.length]); this.im.setColorAt(i, c);
      return { x, z, y: hill(x, z) + 0.05, vx: 0, vy: 0, a: rnd(0, 6), b: -1.45, s: rnd(0, 6), fly: false, k: rnd(0.8, 1.25), lag: 0.3 + 0.5 * ((i * 0.618) % 1) };
    });
    root.add(this.im); this.moved = true;
  }
  // a push at a point (her finger passing close by)
  push(x, y, dx) { for (const d of this.d) { const q = Math.hypot(d.x - x, d.y - y); if (q < 1.3) { d.fly = true; d.vx += dx * 1.6 * (1 - q / 1.3); d.vy += Math.abs(dx) * 0.7 * (1 - q / 1.3); } } }
  update(dt, t) {
    const w = U.uWind.value, aw = Math.abs(w);
    for (let i = 0; i < this.n; i++) {
      const d = this.d[i];
      if (!d.fly) {
        if (aw > d.lag) { d.fly = true; d.vy = rnd(1.4, 2.8); d.vx = w * rnd(1.5, 3); }
      } else {
        d.vx += (w * (4.2 + (i % 4) * 0.7) - d.vx) * Math.min(1, dt * 2.4);
        d.vy += (-1.5 + aw * 2.6 * (0.6 + 0.5 * Math.sin(t * 1.9 + d.s * 2)) - (d.y > 5 ? 1.6 : 0) - d.vy * 0.5) * dt * 2.2;
        d.x += (d.vx + Math.sin(t * 2.6 + d.s) * 0.5) * dt; d.y += d.vy * dt; d.a += (d.vx * 1.1 + 1.2) * dt; d.b += Math.sin(t * 3 + d.s) * 2.2 * dt;
        // blown off one side, a new one comes from behind the tree or the far side
        if (d.x > 8.6) d.x = -8.6; else if (d.x < -8.6) d.x = 8.6;
        const g = hill(d.x, d.z) + 0.05;
        if (d.y < g) { d.y = g; if (aw < 0.3) { d.fly = false; d.b = -1.45 + rnd(-0.12, 0.12); } else d.vy = Math.abs(d.vy) * 0.3 + aw; }
      }
      const k = d.k * (d.fly ? 1 : 1 - Math.min(1, cover.at('snow', d.x) * 1.6));
      _q.setFromEuler(_e.set(d.b, 0, d.a, 'XYZ'));
      this.im.setMatrixAt(i, k <= 0.01 ? ZERO : _m.compose(_p.set(d.x, d.y, d.z), _q, _s.set(k, k, k)));
    }
    this.im.instanceMatrix.needsUpdate = true;
  }
}

export class Rope {
  constructor(root, r, color, segs = 18) {
    this.r = r; this.n = segs; const R = 5, g = new T.BufferGeometry();
    this.R = R; this.pos = new Float32Array((segs + 1) * R * 3); g.setAttribute('position', new T.BufferAttribute(this.pos, 3));
    const ix = []; for (let i = 0; i < segs; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + ((j + 1) % R); ix.push(a, b, a + R, b, b + R, a + R); }
    g.setIndex(ix); this.m = new T.Mesh(g, basic(color, { side: T.DoubleSide })); this.m.frustumCulled = false; root.add(this.m);
  }
  // a line from a to b that sags by `sag`, bowed sideways by the wind
  set(a, b, sag, bow = 0) {
    const n = this.n;
    for (let i = 0; i <= n; i++) {
      const u = i / n, s = 4 * u * (1 - u), x = a.x + (b.x - a.x) * u + bow * s, y = a.y + (b.y - a.y) * u - sag * s, z = a.z + (b.z - a.z) * u;
      const u2 = (i + (i < n ? 1 : -1)) / n, s2 = 4 * u2 * (1 - u2), dx = (a.x + (b.x - a.x) * u2 + bow * s2 - x) * (i < n ? 1 : -1), dy = (a.y + (b.y - a.y) * u2 - sag * s2 - y) * (i < n ? 1 : -1), l = Math.hypot(dx, dy) || 1;
      for (let j = 0; j < this.R; j++) { const t = (j / this.R) * Math.PI * 2, c = Math.cos(t) * this.r, k = (i * this.R + j) * 3; this.pos[k] = x - (dy / l) * c; this.pos[k + 1] = y + (dx / l) * c; this.pos[k + 2] = z + Math.sin(t) * this.r; }
    }
    this.m.geometry.attributes.position.needsUpdate = true;
  }
}
