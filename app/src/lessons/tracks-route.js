// Follow the footprints: the way on foot from a to b round circles ({ x, z, r }) that must not be walked through.
// Straight if nothing is in between; else the shortest way over points set round the circles. Returns the points to
// walk to, b last. A circle that a or b itself lies in counts only as far as that.
const N = 10, OUT = 1.07;
export function route(a, b, circles) {
  const C = circles.map((c) => ({ x: c.x, z: c.z, r: Math.min(c.r, Math.hypot(a.x - c.x, a.z - c.z) - 0.02, Math.hypot(b.x - c.x, b.z - c.z) - 0.02) })).filter((c) => c.r > 0.2);
  const free = (p, q) => {
    const dx = q.x - p.x, dz = q.z - p.z, l = dx * dx + dz * dz || 1;
    for (const c of C) {
      const t = Math.max(0, Math.min(1, ((c.x - p.x) * dx + (c.z - p.z) * dz) / l));
      if (Math.hypot(p.x + dx * t - c.x, p.z + dz * t - c.z) < c.r) return false;
    }
    return true;
  };
  const end = { x: b.x, z: b.z };
  if (free(a, b)) return [end];
  const P = [{ x: a.x, z: a.z }, end];
  for (const c of C) for (let k = 0; k < N; k++) {
    const w = ((k + 0.5) / N) * Math.PI * 2, x = c.x + Math.sin(w) * c.r * OUT, z = c.z + Math.cos(w) * c.r * OUT;
    if (C.every((q) => Math.hypot(q.x - x, q.z - z) >= q.r)) P.push({ x, z });
  }
  const far = P.map(() => 1e9), from = P.map(() => -1), done = P.map(() => false);
  far[0] = 0;
  for (;;) {
    let i = -1;
    for (let k = 0; k < P.length; k++) if (!done[k] && far[k] < 1e9 && (i < 0 || far[k] < far[i])) i = k;
    if (i < 0) return [end];                              // (shut in: straight on)
    if (i === 1) break;
    done[i] = true;
    for (let k = 1; k < P.length; k++) {
      const d = far[i] + Math.hypot(P[k].x - P[i].x, P[k].z - P[i].z);
      if (!done[k] && d < far[k] && free(P[i], P[k])) { far[k] = d; from[k] = i; }
    }
  }
  const out = [];
  for (let i = 1; i > 0; i = from[i]) out.unshift(P[i]);
  return out;
}
