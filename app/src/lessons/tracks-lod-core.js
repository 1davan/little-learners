// Follow the footprints: fewer triangles for the same shape (see tracks-lod.js). Numbers in, numbers out, so that it can
// run in a worker. Quadric edge collapse: the edges whose loss changes the shape least go first, an edge between two
// painted colours keeps its place, and a triangle never turns over. The vertices are not touched.
//   P, N, C   position, normal, colour (or null) of every vertex, three numbers each;  ix  the triangles;  radius  of it all
export function shorter({ P, N, C, ix, radius }, most) {
  const n = P.length / 3;
  // copies of a vertex (a crease, a colour edge) are one point
  const pt = new Int32Array(n), seen = new Map(); let m = 0;
  const fine = 2e4 / radius;
  for (let i = 0; i < n; i++) {
    const k = Math.round(P[i * 3] * fine) + ',' + Math.round(P[i * 3 + 1] * fine) + ',' + Math.round(P[i * 3 + 2] * fine);
    let q = seen.get(k); if (q === undefined) seen.set(k, q = m++);
    pt[i] = q;
  }
  const X = new Float64Array(m * 3), S = 1 / radius;
  for (let i = 0; i < n; i++) { const q = pt[i] * 3; X[q] = P[i * 3] * S; X[q + 1] = P[i * 3 + 1] * S; X[q + 2] = P[i * 3 + 2] * S; }
  let tri = new Int32Array(ix.length), nt = 0;
  for (let i = 0; i < ix.length; i += 3) { const a = ix[i], b = ix[i + 1], c = ix[i + 2]; if (pt[a] !== pt[b] && pt[b] !== pt[c] && pt[a] !== pt[c]) { tri[nt++] = a; tri[nt++] = b; tri[nt++] = c; } }
  nt /= 3;
  // how far a place is from the planes of the triangles that met here
  const Q = new Float64Array(m * 10);
  const plane = (v, a, b, c, d, w) => { const q = v * 10; Q[q] += w * a * a; Q[q + 1] += w * a * b; Q[q + 2] += w * a * c; Q[q + 3] += w * a * d; Q[q + 4] += w * b * b; Q[q + 5] += w * b * c; Q[q + 6] += w * b * d; Q[q + 7] += w * c * c; Q[q + 8] += w * c * d; Q[q + 9] += w * d * d; };
  const err = (u, v, x) => {
    const p = x * 3, x0 = X[p], y0 = X[p + 1], z0 = X[p + 2], a = u * 10, b = v * 10, q = (k) => Q[a + k] + Q[b + k];
    return x0 * x0 * q(0) + y0 * y0 * q(4) + z0 * z0 * q(7) + q(9) + 2 * (x0 * y0 * q(1) + x0 * z0 * q(2) + y0 * z0 * q(5) + x0 * q(3) + y0 * q(6) + z0 * q(8));
  };
  const nor = new Float64Array(3);
  const normal = (a, b, c) => {
    const p = a * 3, q = b * 3, r = c * 3, ux = X[q] - X[p], uy = X[q + 1] - X[p + 1], uz = X[q + 2] - X[p + 2], vx = X[r] - X[p], vy = X[r + 1] - X[p + 1], vz = X[r + 2] - X[p + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    nor[0] = nx / (l || 1); nor[1] = ny / (l || 1); nor[2] = nz / (l || 1); return l / 2;
  };
  const edges = new Map(), ek = (a, b) => (a < b ? a * m + b : b * m + a);
  for (let t = 0; t < nt; t++) {
    const a = pt[tri[t * 3]], b = pt[tri[t * 3 + 1]], c = pt[tri[t * 3 + 2]], w = normal(a, b, c), [nx, ny, nz] = nor, d = -(nx * X[a * 3] + ny * X[a * 3 + 1] + nz * X[a * 3 + 2]);
    for (const v of [a, b, c]) plane(v, nx, ny, nz, d, w);
    for (const k of [ek(a, b), ek(b, c), ek(c, a)]) edges.set(k, (edges.get(k) || 0) + 1);
  }
  // an open edge holds its line
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
    const a = pt[tri[t * 3 + e]], b = pt[tri[t * 3 + ((e + 1) % 3)]];
    if (edges.get(ek(a, b)) !== 1) continue;
    normal(pt[tri[t * 3]], pt[tri[t * 3 + 1]], pt[tri[t * 3 + 2]]);
    const [nx, ny, nz] = nor, ux = X[b * 3] - X[a * 3], uy = X[b * 3 + 1] - X[a * 3 + 1], uz = X[b * 3 + 2] - X[a * 3 + 2];
    let px = ny * uz - nz * uy, py = nz * ux - nx * uz, pz = nx * uy - ny * ux; const l = Math.hypot(px, py, pz) || 1; px /= l; py /= l; pz /= l;
    const d = -(px * X[a * 3] + py * X[a * 3 + 1] + pz * X[a * 3 + 2]);
    plane(a, px, py, pz, d, l * l * 4); plane(b, px, py, pz, d, l * l * 4);
  }
  const away = (i, j) => (C ? Math.abs(C[i * 3] - C[j * 3]) + Math.abs(C[i * 3 + 1] - C[j * 3 + 1]) + Math.abs(C[i * 3 + 2] - C[j * 3 + 2]) : 0);
  // the copy of point q that is most like vertex i (its colour, then its direction)
  const like = (i, ring) => {
    let best = -1, bd = 1e9;
    for (const j of ring) { const d = away(i, j) * 8 + (N ? 1 - (N[i * 3] * N[j * 3] + N[i * 3 + 1] * N[j * 3 + 1] + N[i * 3 + 2] * N[j * 3 + 2]) : 0); if (d < bd) { bd = d; best = j; } }
    return best >= 0 && away(i, best) < 0.06 ? best : -1;
  };
  const start = new Int32Array(m + 1), used = new Uint8Array(m);
  for (let pass = 0; pass < 40 && nt > most; pass++) {
    // triangles round each point
    start.fill(0);
    for (let i = 0; i < nt * 3; i++) start[pt[tri[i]] + 1]++;
    for (let i = 0; i < m; i++) start[i + 1] += start[i];
    const at = start.slice(), round = new Int32Array(nt * 3);
    for (let i = 0; i < nt * 3; i++) round[at[pt[tri[i]]]++] = (i / 3) | 0;
    const copies = (v) => { const r = []; for (let i = start[v]; i < start[v + 1]; i++) for (let e = 0; e < 3; e++) { const q = tri[round[i] * 3 + e]; if (pt[q] === v && !r.includes(q)) r.push(q); } return r; };
    const A = [], B = [], E = [];
    const been = new Set();
    for (let i = 0; i < nt * 3; i++) {
      const a = pt[tri[i]], b = pt[tri[i % 3 === 2 ? i - 2 : i + 1]], k = ek(a, b);
      if (been.has(k)) continue;
      been.add(k);
      const len = ((X[a * 3] - X[b * 3]) ** 2 + (X[a * 3 + 1] - X[b * 3 + 1]) ** 2 + (X[a * 3 + 2] - X[b * 3 + 2]) ** 2) * 1e-6;
      A.push(a, b); B.push(b, a); E.push(err(a, b, b) + len, err(a, b, a) + len);
    }
    const order = Array.from(E.keys()).sort((i, j) => E[i] - E[j]), stop = E[order[Math.floor(order.length * 0.6)]];
    const to = new Int32Array(n).fill(-1);
    used.fill(0);
    let gone = 0;
    for (const o of order) {
      if (nt - gone <= most || E[o] > stop) break;
      const a = A[o], b = B[o];
      if (used[a] || used[b]) continue;
      // the points round a: none of them may have moved in this pass
      const ring = new Set(); let ok = true, shared = 0;
      for (let i = start[a]; i < start[a + 1] && ok; i++) for (let e = 0; e < 3; e++) { const v = pt[tri[round[i] * 3 + e]]; if (used[v]) { ok = false; break; } ring.add(v); }
      if (!ok) continue;
      const rb = new Set(); let lost = 0;
      for (let i = start[b]; i < start[b + 1]; i++) for (let e = 0; e < 3; e++) rb.add(pt[tri[round[i] * 3 + e]]);
      for (const v of ring) if (v !== a && v !== b && rb.has(v)) shared++;
      for (let i = start[a]; i < start[a + 1] && ok; i++) {
        const t = round[i] * 3, v = [pt[tri[t]], pt[tri[t + 1]], pt[tri[t + 2]]];
        if (v.includes(b)) { lost++; continue; }
        normal(...v); const x = nor[0], y = nor[1], z = nor[2];
        const w = normal(...v.map((q) => (q === a ? b : q)));
        if (w < 1e-9 || x * nor[0] + y * nor[1] + z * nor[2] < 0.35) ok = false;
      }
      if (!ok || shared !== lost) continue;
      const cb = copies(b), ca = copies(a), map = ca.map((i) => like(i, cb));
      if (map.includes(-1)) continue;
      ca.forEach((i, j) => { to[i] = map[j]; });
      for (let k = 0; k < 10; k++) Q[b * 10 + k] += Q[a * 10 + k];
      for (const v of ring) used[v] = 1;
      gone += lost;
    }
    if (!gone) break;
    let w = 0;
    for (let t = 0; t < nt; t++) {
      const v = [0, 1, 2].map((e) => { const q = tri[t * 3 + e]; return to[q] < 0 ? q : to[q]; });
      if (pt[v[0]] === pt[v[1]] || pt[v[1]] === pt[v[2]] || pt[v[0]] === pt[v[2]]) continue;
      tri[w++] = v[0]; tri[w++] = v[1]; tri[w++] = v[2];
    }
    nt = w / 3;
  }
  const out = n < 65536 ? new Uint16Array(nt * 3) : new Uint32Array(nt * 3);
  out.set(tri.subarray(0, nt * 3));
  return out;
}
