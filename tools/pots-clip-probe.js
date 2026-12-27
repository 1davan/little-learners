// Peekaboo clipping probe (runs inside the page; see tools/pots-clip.js for the command and what it prints).
// It plays one level of the pots game on a made-up clock (exactly 60 frames a second, however slow the computer), and
// on every frame, at the moment of drawing, takes the real skinned vertices of every friend and surprise and checks
// them against: the solid wall of every cover, the bench, the plants and boards of the set, and each other. Covers
// are checked against each other, the bench and the plants too.
//
// How deep: for a cover it is the shortest way out (all of the body back inside the hollow, all of it outside the
// wall, or down under the rim). For everything else it is how far a vertex lies beneath the other thing's surface.
window.__potsClip = async function ({ mode = 'right', seed = 1, shots = 0, shotAt = [], rounds = 6, limit = 0.02 } = {}) {
  const T = await import('app://local/src/three.js');
  const stage = await import('app://local/src/engine/stage.js');
  const { renderer, scene, camera, project } = stage;
  // ---------- a repeatable dice roll and a clock we step ourselves ----------
  let a = (seed * 0x9e3779b9) >>> 0;
  Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const realTimeout = window.setTimeout.bind(window), realClear = window.clearTimeout.bind(window);
  let now = performance.now(), rafs = [], timers = [], tid = 1e6;
  performance.now = () => now;
  window.requestAnimationFrame = (f) => { rafs.push(f); return rafs.length; };
  window.setTimeout = (f, ms = 0, ...r) => { timers.push({ id: ++tid, at: now + ms, f: () => (typeof f === 'function' ? f(...r) : 0) }); return tid; };
  window.clearTimeout = (id) => { if (id >= 1e6) timers = timers.filter((t) => t.id !== id); else realClear(id); };
  const chan = new MessageChannel(); let wake = null; chan.port1.onmessage = () => wake && wake();
  const breathe = () => new Promise((r) => { wake = r; chan.port2.postMessage(0); });
  await new Promise((r) => realTimeout(r, 60)); // the real loop's last frame hands over to ours

  const c = __ll.current;
  const t0 = now, clock = () => (now - t0) / 1000;

  // ---------- geometry ----------
  const meshes = (o, list = []) => { if (!o.visible) return list; if (o.isMesh && !o.userData.outline && !o.userData.face && o.geometry.attributes.normal && !(o.material.transparent && o.material.map) && !o.isSprite && !(o.material.isMeshBasicMaterial && o.material.depthWrite === false)) list.push(o); for (const ch of o.children) if (!ch.userData.eyes && !(ch.userData.emotion)) meshes(ch, list); return list; };
  const ink = (o) => o.material && o.material.side === T.BackSide;
  function worldOf(o) { // { p, n, count, box } of everything solid in o, in world space, as drawn this frame
    const ms = meshes(o).filter((m) => !ink(m));
    let N = 0; for (const m of ms) N += m.geometry.attributes.position.count;
    const p = new Float32Array(N * 3), n = new Float32Array(N * 3), box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    let k = 0;
    const M = new T.Matrix4();
    for (const m of ms) {
      const P = m.geometry.attributes.position, Q = m.geometry.attributes.normal, cnt = P.count;
      let S = null, W = null, B = null;
      if (m.isSkinnedMesh) {
        S = m.geometry.attributes.skinIndex; W = m.geometry.attributes.skinWeight;
        B = m.skeleton.bones.map((b, i) => M.multiplyMatrices(b.matrixWorld, m.skeleton.boneInverses[i]).multiply(m.bindMatrix).elements.slice());
      }
      const E = m.matrixWorld.elements;
      for (let i = 0; i < cnt; i++, k += 3) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = Q.getX(i), ny = Q.getY(i), nz = Q.getZ(i);
        let X = 0, Y = 0, Z = 0, A = 0, C = 0, D = 0;
        if (B) for (let j = 0; j < 4; j++) {
          const w = W.getComponent(i, j); if (!w) continue;
          const e = B[S.getComponent(i, j)];
          X += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); Y += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); Z += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
          A += w * (e[0] * nx + e[4] * ny + e[8] * nz); C += w * (e[1] * nx + e[5] * ny + e[9] * nz); D += w * (e[2] * nx + e[6] * ny + e[10] * nz);
        } else {
          X = E[0] * x + E[4] * y + E[8] * z + E[12]; Y = E[1] * x + E[5] * y + E[9] * z + E[13]; Z = E[2] * x + E[6] * y + E[10] * z + E[14];
          A = E[0] * nx + E[4] * ny + E[8] * nz; C = E[1] * nx + E[5] * ny + E[9] * nz; D = E[2] * nx + E[6] * ny + E[10] * nz;
        }
        const l = Math.hypot(A, C, D) || 1;
        p[k] = X; p[k + 1] = Y; p[k + 2] = Z; n[k] = A / l; n[k + 1] = C / l; n[k + 2] = D / l;
        if (X < box[0]) box[0] = X; if (Y < box[1]) box[1] = Y; if (Z < box[2]) box[2] = Z; if (X > box[3]) box[3] = X; if (Y > box[4]) box[4] = Y; if (Z > box[5]) box[5] = Z;
      }
    }
    return { p, n, count: N, box };
  }
  const near = (A, B, m = 0) => A[0] - m < B[3] && B[0] - m < A[3] && A[1] - m < B[4] && B[1] - m < A[4] && A[2] - m < B[5] && B[2] - m < A[5];

  // the shape of a cover: at every height and direction, where its hollow ends (Ri) and where its wall ends (Ro),
  // measured from the cover's own triangles in its own space. The swinging bail is left out (checked by itself).
  const NA = 120, NY = 60, shapes = new Map();
  const bailOf = (p) => { const l = []; p.traverse((o) => { if (o.isMesh && /^handle/.test(o.name) && !ink(o)) l.push(o); }); return l; };
  const row = (R, j, f) => { let v = f === Math.min ? 1e9 : 0; for (let i = 0; i < NA; i++) v = f(v, R[j * NA + i]); return v; };
  function shapeOf(p) {
    const kind = p.userData.cover;
    if (shapes.has(kind)) return shapes.get(kind);
    const inv = p.matrixWorld.clone().invert(), bails = new Set(bailOf(p));
    const tris = []; let top = 0;
    for (const m of meshes(p).filter((m) => !ink(m) && !bails.has(m))) {
      const one = worldMesh(m), ix = m.geometry.index, v = new T.Vector3(), L = [];
      for (let i = 0; i < one.count; i++) { v.set(one.p[i * 3], one.p[i * 3 + 1], one.p[i * 3 + 2]).applyMatrix4(inv); L.push([v.x, v.y, v.z]); top = Math.max(top, v.y); }
      const n = ix ? ix.count : one.count;
      for (let i = 0; i < n; i += 3) tris.push([L[ix ? ix.getX(i) : i], L[ix ? ix.getX(i + 1) : i + 1], L[ix ? ix.getX(i + 2) : i + 2]]);
    }
    const Ri = new Float32Array(NA * NY).fill(1e9), Ro = new Float32Array(NA * NY).fill(0);
    for (const [A, B, C] of tris) {
      const lo = Math.min(A[1], B[1], C[1]), hi = Math.max(A[1], B[1], C[1]);
      for (let j = Math.max(0, Math.ceil((lo / top) * NY - 0.5)); j < NY && ((j + 0.5) / NY) * top <= hi; j++) {
        const y = ((j + 0.5) / NY) * top, q = [];
        for (const [u, w] of [[A, B], [B, C], [C, A]]) if ((u[1] - y) * (w[1] - y) < 0) { const k = (y - u[1]) / (w[1] - u[1]); q.push([u[0] + (w[0] - u[0]) * k, u[2] + (w[2] - u[2]) * k]); }
        if (q.length < 2) continue;
        let t1 = Math.atan2(q[0][1], q[0][0]), t2 = Math.atan2(q[1][1], q[1][0]), d = t2 - t1;
        while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        if (d < 0) { t1 += d; d = -d; }
        const s = (t1 / (2 * Math.PI)) * NA, e = s + (d / (2 * Math.PI)) * NA;
        for (let i = Math.ceil(s - 0.5); i + 0.5 <= e; i++) {
          const th = ((i + 0.5) / NA) * 2 * Math.PI, dx = Math.cos(th), dz = Math.sin(th), ex = q[1][0] - q[0][0], ez = q[1][1] - q[0][1], den = dx * ez - dz * ex;
          if (Math.abs(den) < 1e-9) continue;
          const r = (q[0][0] * ez - q[0][1] * ex) / den; if (r < 0) continue;
          const id = j * NA + (((i % NA) + NA) % NA); if (r < Ri[id]) Ri[id] = r; if (r > Ro[id]) Ro[id] = r;
        }
      }
    }
    // the ceiling: the lowest surface over the middle of the hollow
    let ceil = top;
    for (const [A, B, C] of tris) for (const [x, z] of [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2], [0.4, 0.1], [-0.4, 0.1], [0.1, 0.4], [0.1, -0.4]]) {
      const den = (B[2] - C[2]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[2] - C[2]); if (Math.abs(den) < 1e-9) continue;
      const u = ((B[2] - C[2]) * (x - C[0]) + (C[0] - B[0]) * (z - C[2])) / den, w = ((C[2] - A[2]) * (x - C[0]) + (A[0] - C[0]) * (z - C[2])) / den;
      if (u < 0 || w < 0 || u + w > 1) continue;
      const y = u * A[1] + w * B[1] + (1 - u - w) * C[1]; if (y > top * 0.5 && y < ceil) ceil = y;
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) if (Ri[j * NA + i] > 1e8) { let best = 1e9, bo = 0; for (let k = 1; k < 8 && best > 1e8; k++) for (const h of [-k, k]) { const id = j * NA + ((i + h + NA) % NA); if (Ri[id] < 1e8) { best = Ri[id]; bo = Ro[id]; } } Ri[j * NA + i] = best; Ro[j * NA + i] = bo; }
    let reach = 0; for (const r of Ro) reach = Math.max(reach, r);
    const sh = { Ri, Ro, top, ceil, reach, rim: [row(Ri, 1, Math.min), row(Ro, 1, Math.max)], mid: [row(Ri, NY >> 1, Math.min), row(Ro, NY >> 1, Math.max)] };
    shapes.set(kind, sh);
    return sh;
  }
  function worldMesh(m) { const kids = m.children; m.children = []; const v = m.visible; m.visible = true; const r = worldOf(m); m.children = kids; m.visible = v; return r; }
  const _m = new T.Matrix4();
  function wallDepth(body, p) { // how deep a body is in a cover's wall
    const sh = shapeOf(p), e = _m.copy(p.matrixWorld).invert().elements, s = p.scale.y, P = body.p;
    let inn = 0, out = 0, down = 0, at = null;
    for (let k = 0; k < body.count * 3; k += 3) {
      const X = P[k], Y = P[k + 1], Z = P[k + 2];
      const y = e[1] * X + e[5] * Y + e[9] * Z + e[13]; if (y <= 0 || y >= sh.top) continue;
      const x = e[0] * X + e[4] * Y + e[8] * Z + e[12], z = e[2] * X + e[6] * Y + e[10] * Z + e[14];
      const r = Math.hypot(x, z); if (r > sh.reach + 3) continue;
      const id = Math.min(NY - 1, (y / sh.top) * NY | 0) * NA + (((Math.atan2(z, x) / (2 * Math.PI)) * NA + NA) % NA | 0), ri = sh.Ri[id], ro = sh.Ro[id];
      let d = 0;
      if (y > sh.ceil && r < ro) d = y - sh.ceil; else if (r > ri) d = r < ro ? Math.min(r - ri, y) : r - ri;
      if (d > inn) { inn = d; at = [X, Y, Z]; }
      if (r < ro) { out = Math.max(out, Math.min(ro - r, sh.top - y)); down = Math.max(down, y); }
    }
    return { d: Math.min(inn, out, down) * s, at };
  }
  // how far the points of A lie beneath the skin of B (nearest vertex of B and its normal; the models are dense)
  const CELL = 0.2;
  const key = (x, y, z) => (Math.floor(x / CELL) + 500) * 1e6 + (Math.floor(y / CELL) + 500) * 1e3 + Math.floor(z / CELL) + 500;
  function hash(B) { if (B.h) return B.h; const h = new Map(); for (let k = 0; k < B.count * 3; k += 3) { const q = key(B.p[k], B.p[k + 1], B.p[k + 2]); let l = h.get(q); if (!l) h.set(q, (l = [])); l.push(k); } return (B.h = h); }
  function skinDepth(A, B) {
    if (!near(A.box, B.box)) return { d: 0 };
    const h = hash(B), b = B.box, P = A.p; let best = 0, at = null;
    for (let k = 0; k < A.count * 3; k += 3) {
      const x = P[k], y = P[k + 1], z = P[k + 2];
      if (x < b[0] || y < b[1] || z < b[2] || x > b[3] || y > b[4] || z > b[5]) continue;
      let m = 1e9, q = -1;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let l = -1; l < 2; l++) { const L = h.get(key(x + i * CELL, y + j * CELL, z + l * CELL)); if (L) for (const w of L) { const d = (B.p[w] - x) ** 2 + (B.p[w + 1] - y) ** 2 + (B.p[w + 2] - z) ** 2; if (d < m) { m = d; q = w; } } }
      if (q < 0) continue;
      const d = -((x - B.p[q]) * B.n[q] + (y - B.p[q + 1]) * B.n[q + 1] + (z - B.p[q + 2]) * B.n[q + 2]);
      if (d > best && d > 0.6 * Math.sqrt(m)) { best = d; at = [x, y, z]; } // (straight beneath it, not off to one side of an edge)
    }
    return { d: best, at };
  }
  // things that never move: triangles in a grid, nearest point and which side of it
  function solid(name, o) {
    const g = new Map(), tris = [], W = []; let box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], C = 0.25;
    const k3 = (i, j, k) => (i + 500) * 1e6 + (j + 500) * 1e3 + k + 500;
    for (const m of meshes(o).filter((m) => !ink(m))) {
      const w = worldMesh(m), ix = m.geometry.index, n = ix ? ix.count : w.count; W.push(w);
      for (let i = 0; i < 3; i++) { box[i] = Math.min(box[i], w.box[i]); box[i + 3] = Math.max(box[i + 3], w.box[i + 3]); }
      for (let i = 0; i < n; i += 3) {
        const t = [0, 1, 2].map((j) => { const v = (ix ? ix.getX(i + j) : i + j) * 3; return new T.Vector3(w.p[v], w.p[v + 1], w.p[v + 2]); });
        const tr = new T.Triangle(...t); tr.nn = tr.getNormal(new T.Vector3()); const id = tris.push(tr) - 1;
        const lo = [0, 1, 2].map((a) => Math.floor((Math.min(...t.map((v) => v.getComponent(a))) - 0.08) / C)), hi = [0, 1, 2].map((a) => Math.floor((Math.max(...t.map((v) => v.getComponent(a))) + 0.08) / C));
        for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const q = k3(x, y, z); let l = g.get(q); if (!l) g.set(q, (l = [])); l.push(id); }
      }
    }
    const N = W.reduce((s, w) => s + w.count, 0), p = new Float32Array(N * 3), nn = new Float32Array(N * 3); let q = 0; for (const w of W) { p.set(w.p, q); nn.set(w.n, q); q += w.p.length; }
    const v = new T.Vector3(), near1 = new T.Vector3(), bestP = new T.Vector3();
    return { name, box, p, n: nn, count: N, depth(A) {
      if (!near(A.box, box)) return { d: 0 };
      let best = 0, at = null;
      for (let k = 0; k < A.count * 3; k += 3) {
        const x = A.p[k], y = A.p[k + 1], z = A.p[k + 2];
        if (x < box[0] || y < box[1] || z < box[2] || x > box[3] || y > box[4] || z > box[5]) continue;
        const L = g.get(k3(Math.floor(x / C), Math.floor(y / C), Math.floor(z / C))); if (!L) continue;
        v.set(x, y, z); let m = 1e9, side = 0;
        for (const id of L) { const t = tris[id]; t.closestPointToPoint(v, near1); const d = near1.distanceTo(v), s = near1.sub(v).negate().dot(t.nn); if (d < m - 1e-5 || (d < m + 1e-5 && Math.abs(s) > Math.abs(side))) { m = Math.min(m, d); side = s; } }
        if (side < 0 && m > best) { best = m; at = [x, y, z]; }
      }
      return { d: best, at };
    } };
  }

  // ---------- what there is to check ----------
  scene.updateMatrixWorld(true);
  const statics = [solid('bench', c.bench)];
  let nPlant = 0;
  for (const o of c.set.children) {
    const k = o.userData.model?.userData.kind || o.userData.kind || 'thing';
    // of the ground models only what stands up counts (not the soil, its clods or the loose straw)
    if (/bed$|straw$|veg$/.test(k)) { o.traverse((m) => { if (m.isMesh && !ink(m) && /timber|posts|ridges/.test(m.name)) statics.push(solid(m.name, m)); }); continue; }
    if (!meshes(o).length) continue;
    statics.push(solid(k.replace('prop_', '').replace('pots_', '').replace('farm', '') + ' ' + (++nPlant), o));
  }
  const gname = (g) => 'surprise ' + g.userData.gag;
  const log = new Map(), all = []; let wants = [], frame = 0;
  const pics = [];
  const note = (pair, r) => {
    if (!r || r.d <= limit) return;
    let e = log.get(pair);
    if (!e || clock() - e.t1 > 0.25 || e.round !== c.round) { e = { round: c.round, pair, t: clock(), into: cur ? clock() - cur.start : 0, live: isLive, found: c.walker === c.chick && !!c.chick, t1: 0, d: 0, at: null, frames: 0, }; log.set(pair, e); all.push(e); }
    e.t1 = clock(); e.frames++;
    if (r.d > e.d) { e.d = r.d; e.at = r.at; if (shots && !e.shot) { e.shot = 1; wants.push(pair); } }
  };
  // (the lowest it ever sits: a poked friend hops, one that floats never comes down)
  const floating = new Map(), BENCH = c.tray.spot(0).y;
  function check() {
    if (__ll.current !== c || c.dead) return;
    const covers = c.pots.filter((p) => p.visible && p.parent && p.scale.y > 0.05).map((p) => ({ p, name: `${p.userData.cover} ${c.pots.indexOf(p) + 1}` }));
    const movers = [];
    const add = (o, name) => { if (o && o.visible && o.parent && o.scale.y > 0.05 && !movers.some((m) => m.o === o)) movers.push({ o, name }); };
    add(c.walker, (c.walker?.userData.hider || '') + ' (found)'); add(c.chick, c.chick?.userData.hider);
    for (const g of c.gags) add(g, gname(g)); add(c.tail, 'peeking bit'); add(c.pip, 'Pip');
    const sit = c.tray.items().map((o, i) => ({ o, name: `${o.userData.hider} (seat ${i + 1})` })).filter((x) => !movers.some((m) => m.o === x.o));
    for (const m of movers) m.w = worldOf(m.o);
    const every = frame % 6 === 0;
    for (const s of sit) if (every || movers.some((m) => near(m.w.box, [s.o.getWorldPosition(_p).x - 1.2, _p.y - 0.2, _p.z - 1.2, _p.x + 1.2, _p.y + 2, _p.z + 1.2]))) s.w = worldOf(s.o);
    if (every) for (const s of sit) if (s.w && !s.o.userData.busyAnim && c.tray.slots().every((q) => !q.userData.landing)) floating.set(s.name, Math.min(floating.get(s.name) ?? 9, s.w.box[1] - BENCH));
    const bodies = [...movers, ...sit.filter((s) => s.w)];
    for (const v of covers) { v.w = worldOf(v.p); v.bail = bailOf(v.p).map(worldMesh); }
    for (const b of bodies) {
      for (const v of covers) {
        if (!near(b.w.box, v.w.box)) continue;
        note(`${b.name} x ${v.name}`, wallDepth(b.w, v.p));
        for (const h of v.bail) if (near(h.box, b.w.box)) note(`${b.name} x ${v.name}'s handle`, skinDepth(h, b.w));
      }
      for (const s of statics) if (near(b.w.box, s.box)) { note(`${b.name} x ${s.name}`, s.depth(b.w)); note(`${b.name} x ${s.name}`, skinDepth(s, b.w)); }
    }
    for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) if (near(bodies[i].w.box, bodies[j].w.box)) { note(`${bodies[i].name} x ${bodies[j].name}`, skinDepth(bodies[i].w, bodies[j].w)); note(`${bodies[i].name} x ${bodies[j].name}`, skinDepth(bodies[j].w, bodies[i].w)); }
    if (frame % 2 === 0) for (let i = 0; i < covers.length; i++) {
      for (let j = 0; j < covers.length; j++) if (i !== j && near(covers[i].w.box, covers[j].w.box)) note(`${covers[Math.min(i, j)].name} x ${covers[Math.max(i, j)].name}`, wallDepth(covers[i].w, covers[j].p));
      for (const s of statics) if (near(covers[i].w.box, s.box)) note(`${covers[i].name} x ${s.name}`, wallDepth(s, covers[i].p));
    }
  }
  const _p = new T.Vector3();
  const draw = renderer.render.bind(renderer);
  let shotList = shotAt.slice().sort((p, q) => p - q);
  renderer.render = (sc, cam) => {
    sc.updateMatrixWorld(true);
    check();
    const due = shotList.length && clock() >= shotList[0];
    if (due || (wants.length && pics.length < shots)) {
      draw(sc, cam);
      const k = document.createElement('canvas'), src = renderer.domElement; k.width = 960; k.height = Math.round((960 * src.height) / src.width);
      k.getContext('2d').drawImage(src, 0, 0, k.width, k.height);
      pics.push({ t: clock(), what: due ? '' : wants.join(', '), url: k.toDataURL('image/jpeg', 0.8) });
      if (due) shotList.shift();
    }
    wants = [];
  };

  // ---------- the clockwork of each round, for the waiting times ----------
  const times = []; let cur = null, lastTap = null;
  const start = c.startRound.bind(c), live = c.setLive.bind(c);
  let isLive = false, since = clock(), gaps = [];
  c.startRound = (r) => { cur = { round: r + 1, start: clock(), live: null }; times.push(cur); return start(r); };
  c.setLive = (on) => { live(on); if (on && !isLive) { if (cur && cur.live === null) cur.live = clock(); gaps.push({ round: c.round + 1, from: since, dur: clock() - since, why: lastTap }); } if (!on && isLive) since = clock(); isLive = on; };

  // is there anything that answers a touch right now?
  const onScreen = (o) => { if (!o.visible || !o.parent) return false; o.getWorldPosition(_p); _p.y += 0.6; const q = project(_p); return q.x > 20 && q.x < innerWidth - 20 && q.y > 20 && q.y < innerHeight - 20; };
  const ray = new T.Raycaster(); let sceneryN = -1;
  function scenery() { // counted once: how many different things in the scenery answer a poke (react.js pokeScenery)
    if (sceneryN >= 0) return sceneryN;
    const set = new Set();
    for (let i = 1; i < 24; i++) for (let j = 1; j < 14; j++) { ray.setFromCamera({ x: i / 12 - 1, y: j / 7 - 1 }, camera); for (const h of ray.intersectObjects(c.meadow.children, true)) { if (h.object.userData.outline) continue; let o = h.object; while (o.parent && o.parent !== c.meadow) o = o.parent; if (new T.Box3().setFromObject(o).getSize(new T.Vector3()).length() > 14 || o.userData.noPoke) continue; set.add(o); break; } }
    return (sceneryN = set.size);
  }
  // two waits: with no live cover and no found friend to touch, and with no cover or friend that answers a finger at all
  // (a cover that is not live yet still presses in). Pip and the ducks and other animals in the scenery never count, nor
  // the friend and the surprises under the covers.
  const waits = { friend: [0, 0, 0], any: [0, 0, 0] };
  const wait = (w, yes) => { w[0] = yes ? 0 : w[0] + 1 / 60; if (w[0] > w[1]) { w[1] = w[0]; w[2] = c.round + 1; } };
  function touchable() {
    const friend = isLive || c.pokeables.some((p) => onScreen(p.obj));
    wait(waits.friend, friend);
    wait(waits.any, friend || !!(c.coverAt && c.pots.some((p) => { if (!p.visible || p.scale.y < 0.3) return false; const q = at(p); return c.coverAt(q.x, q.y); })));
  }
  // every finger that goes down: did a cover, a friend or the scenery answer it?
  const touches = { n: 0, none: [] }; let answered = true;
  const pokeAt = c.pokeAt.bind(c), pick = c.pickPot.bind(c);
  c.pokeAt = (x, y) => { const r = pokeAt(x, y); if (r) answered = true; return r; };
  c.pickPot = (p) => { answered = true; return pick(p); };

  // ---------- her hands ----------
  const cv = renderer.domElement;
  const ev = (type, x, y) => cv.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true }));
  const at = (p, up = 0.9) => { p.getWorldPosition(_p); return project(new T.Vector3(_p.x, _p.y + up, _p.z + 0.6)); };
  let queue = []; // finger moves still to make: [frame, type, x, y]
  const tapAt = (q) => { queue.push([frame + 1, 'pointerdown', q.x, q.y], [frame + 5, 'pointerup', q.x, q.y]); };
  const dragUp = (p, px, n = 18) => { const q = at(p); queue.push([frame + 1, 'pointerdown', q.x, q.y]); for (let i = 1; i <= n; i++) queue.push([frame + 1 + i, 'pointermove', q.x, q.y - (px * i) / n]); queue.push([frame + n + 8, 'pointerup', q.x, q.y - px]); };
  let done = new Set(), doneRound = -1, next = 0, liveAt = 0, peeked = 0;
  function play() {
    if (doneRound !== c.round) { doneRound = c.round; done = new Set(); peeked = 0; }
    for (const q of queue.filter((q) => q[0] <= frame)) {
      if (q[1] === 'pointerdown') { answered = false; touches.n++; }
      ev(q[1], q[2], q[3]);
      if (q[1] === 'pointerdown' && !answered) touches.none.push(clock());
    }
    queue = queue.filter((q) => q[0] > frame);
    if (queue.length || !c.pots.length) return;
    const ok = isLive && !c.busy;
    if (!ok) liveAt = clock();
    const wrong = c.pots.filter((p) => p !== c.hidePot && !p.userData.off && !done.has(p)), right = c.hidePot;
    if (mode === 'quick') { // tap, tap, tap: anywhere there is something, three times a second, live or not
      if (clock() < next) return; next = clock() + 0.3 + Math.random() * 0.15;
      const things = [...c.pots, ...c.pots, c.chick, c.walker, ...c.tray.items()].filter((o) => o && o.parent && o.visible); // (never the bare ground a cover has left)
      tapAt(at(things[Math.random() * things.length | 0], 0.6)); return;
    }
    if (mode === 'mash' && c.chick && c.walker === c.chick) { if (clock() >= next) { next = clock() + 0.2; tapAt(at(c.walker, 0.5)); } return; } // (then the friend itself)
    if (mode === 'mash') { // hammers the friend's own cover five times a second, live or not; every other round it lets the covers be for 2.5 s once they are live
      if (!c.chick || (ok && c.round % 2 === 0)) { if (ok && clock() - liveAt > 2.5) { lastTap = 'right'; c.tapPot(right); } return; }
      if (clock() >= next) { next = clock() + 0.2; lastTap = 'right'; tapAt(at(right, 0.6)); }
      return;
    }
    if (!ok) return;
    if (mode === 'wrong' && wrong.length) { done.add(wrong[0]); lastTap = 'wrong'; c.tapPot(wrong[0]); return; }
    if (mode === 'drag') { // peeks and lets go, on each in turn, then pulls the right one all the way up
      if (peeked < c.pots.length) { dragUp(c.pots[peeked++], innerHeight * 0.07); lastTap = 'peek'; return; }
      dragUp(right, innerHeight * 0.3); lastTap = 'right'; return;
    }
    if (mode === 'late' && clock() - liveAt < (c.round % 2 ? 22 : 9.5)) return; // sits through the hints first
    lastTap = 'right'; c.tapPot(right);
  }

  // ---------- go ----------
  let end = 0;
  for (frame = 0; frame < 60 * 400; frame++) {
    now += 1000 / 60;
    for (const t of timers.filter((t) => t.at <= now).sort((p, q) => p.at - q.at)) { timers = timers.filter((x) => x !== t); t.f(); }
    const f = rafs; rafs = []; for (const g of f) g(now);
    await breathe();
    if (c.dead || __ll.current !== c) break;
    if (c.round >= rounds) { if (!end) end = clock(); if (clock() - end > 9) break; } else { play(); touchable(); }
  }
  return { level: c.level + 1, mode, seed, rounds: c.round, seconds: clock(), shapes: Object.fromEntries([...shapes].map(([k, s]) => [k, { rimIn: s.rim[0], rimOut: s.rim[1], midIn: s.mid[0], midOut: s.mid[1], top: s.top, ceil: s.ceil, reach: s.reach, halfX: Math.max(...[0, 1, 119].map((i) => Math.max(...Array.from({ length: NY }, (_, j) => s.Ro[j * NA + i])))), halfZ: Math.max(...[29, 30, 31].map((i) => Math.max(...Array.from({ length: NY }, (_, j) => s.Ro[j * NA + i])))) }])), overlaps: all.map(({ shot, ...e }) => e), times, gaps, floating: [...floating], waits, touches, scenery: scenery(), pics };
};
