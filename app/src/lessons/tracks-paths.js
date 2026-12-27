// Follow the footprints: the strokes she traces, and where each one lies on the big sheet of mud.
// A stroke is written down as she sees it on the screen (x right, y up); on the ground that is x and -z, stretched so
// that a circle looks like a circle from the tracing camera. Six strokes a level, laid out 3 across and 2 down, so that
// at the end the whole sheet is one picture of her six lines.
import * as T from '../three.js';

export const STEP = 0.05;            // path samples, in ground units
const TALL = 1.24;                   // the ground's depth is seen foreshortened: 1 up on the screen = this much away
export const CELL = [12.4, 9.8];     // one stroke's share of the sheet
const ORDER = [[0, 0], [0, 1], [1, 1], [1, 0], [2, 0], [2, 1]]; // each new stroke lies beside the last one
export const cellAt = (i) => new T.Vector3((ORDER[i][0] - 1) * CELL[0], 0, 5.6 + ORDER[i][1] * CELL[1]);
export const SHEET = { x: 0, z: 5.6 + CELL[1] / 2, w: CELL[0] * 3, d: CELL[1] * 2 };

const fn = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const line = (x0, y0, x1, y1) => fn(24, (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
const arch = (x0, x1, y0, h, n = 1) => fn(60, (t) => [x0 + (x1 - x0) * t, y0 + h * Math.sin(t * Math.PI * n)]);
// a pen that loops as it runs along: n loops, wide and tall each, `run` further on each time, with a straight way in and out
const loops = (x0, y0, n, wide, tall, run, { under = 1, lead = 0.7, tail = 0.8 } = {}) => {
  const a = run / (Math.PI * 2), pts = fn(n * 48, (t) => { const w = t * n * Math.PI * 2; return [x0 + lead + a * w + wide * Math.sin(w), y0 - under * (tall / 2) * (Math.cos(w) - 1)]; });
  const e = pts[pts.length - 1];
  return [...fn(5, (t) => [x0 + lead * t * 0.9, y0]), ...pts, ...fn(5, (t) => [e[0] + 0.15 + tail * t, y0])];
};
// from the middle outward, leaving along the bottom to the right
const spiral = (cx, cy, r0, r1, turns, x1) => {
  const pts = fn(90, (t) => { const w = -Math.PI * 0.5 - (1 - t) * turns * Math.PI * 2, r = r0 + (r1 - r0) * t; return [cx + r * Math.cos(w), cy + r * Math.sin(w)]; });
  const e = pts[pts.length - 1];
  return [...pts, ...fn(12, (t) => [e[0] + 0.12 + (x1 - e[0] - 0.12) * t, e[1]])];
};
// straight strokes with soft corners
const corners = (pts, r = 3) => {
  let p = pts;
  for (let k = 0; k < r; k++) {
    const q = [p[0]];
    for (let i = 0; i < p.length - 1; i++) { const [a, b] = [p[i], p[i + 1]]; q.push([a[0] * 0.78 + b[0] * 0.22, a[1] * 0.78 + b[1] * 0.22], [a[0] * 0.22 + b[0] * 0.78, a[1] * 0.22 + b[1] * 0.78]); }
    q.push(p[p.length - 1]); p = q;
  }
  return p;
};
const curve = (pts) => new T.CatmullRomCurve3(pts.map(([x, y]) => new T.Vector3(x, y, 0)), false, 'centripetal').getPoints(90).map((v) => [v.x, v.y]);

// say: the round's words. who: whose prints they are. bush: which way on from the last print its hiding place is (x, y as
// seen); or among: she finds the owner of the big last print among these. round: where a spiral lies (middle x, y, and how
// far out on the ground): Pip walks round it, not over the prints.
export const LEVELS = [
  [
    { say: 'Follow the feet!', who: 'bear', pts: line(-4.2, 0, 2.3, 0), bush: [1, 0] },
    { say: 'Now go down!', who: 'duck', pts: line(-1.6, 2.6, -1.6, -2.3), bush: [1, 0.1] },
    { say: 'Go over the hill!', who: 'rex', pts: arch(-4.2, 2.3, -1.3, 2.7), bush: [1, 0] },
    { say: 'Go down and up!', who: 'bunny', pts: arch(-4.2, 2.3, 1.2, -2.7), bush: [1, 0] },
    { say: 'Slide down!', who: 'dinobaby', pts: line(-4.1, 1.9, 2.1, -1.1), bush: [1, -0.25] },
    { say: 'Climb up high!', who: 'trike', pts: line(-4.1, -1.7, 2.1, 1.1), bush: [1, 0.2] },
  ],
  [
    { say: 'Zig, zag, zig!', who: 'rex', pts: corners([[-5.0, -2.0], [-3.5, 0.5], [-2.0, -2.0], [-0.5, 0.5], [1.1, -1.7]]), among: ['longneck'], at: 1 },
    { say: 'Go up and down!', who: 'longneck', pts: arch(-4.4, 2.4, 0, 1.45, 3), bush: [1, 0] },
    { say: 'Over two hills!', who: 'duck', pts: curve([[-5.1, -2.1], [-4.5, -0.6], [-3.5, 0.2], [-2.5, -0.6], [-2.0, -1.9], [-1.5, -0.6], [-0.5, 0.2], [0.5, -0.6], [1.0, -1.9]]), among: ['bear'], at: 0 },
    { say: 'Go round and over!', who: 'bunny', pts: fn(60, (t) => [-1.1 - 3.0 * Math.cos(t * Math.PI), -1.6 + 3.1 * Math.sin(t * Math.PI)]), bush: [1, 0] },
    { say: 'Go down, up, down!', who: 'trike', pts: corners([[-5.1, 0.5], [-4.0, -2.2], [-2.7, 0.5], [-1.4, -2.2], [-0.2, 0.5], [1.1, -2.0]]), among: ['duck'], at: 1 },
    { say: 'Round, then round!', who: 'dinobaby', pts: curve([[3.0, 1.5], [1.9, 2.2], [0.4, 2.0], [-0.1, 1.0], [0.9, 0.2], [2.1, -0.3], [2.6, -1.3], [1.7, -2.2], [0.2, -2.2], [-1.2, -1.9]]), bush: [-1, 0] },
  ],
  [
    { say: 'Go round the loop!', who: 'rex', pts: loops(-4.9, -1.7, 1, 2.15, 3.5, 3.0, { tail: 1.7 }), among: ['longneck', 'bunny'], at: 1 },
    { say: 'Loop under!', who: 'stego', pts: loops(-4.4, 1.7, 1, 2.1, 3.4, 3.0, { under: -1, lead: 1.0, tail: 1.1 }), bush: [1, 0] },
    { say: 'Round and round!', who: 'longneck', pts: spiral(-2.7, 0.2, 0.5, 2.2, 1.5, 1.0), round: [-2.7, 0, 3.1], among: ['duck', 'trike'], at: 2 },
    { say: 'Two big loops!', who: 'bear', pts: loops(-4.6, -1.6, 2, 1.8, 3.1, 2.75, { lead: 0.8, tail: 0.6 }), bush: [1, 0] },
    { say: 'Make a big eight!', who: 'trike', pts: curve([[-5.1, -2.1], [-3.9, -2.2], [-2.3, -2.25], [-1.2, -1.9], [-0.85, -1.15], [-1.3, -0.4], [-2.3, 0.15], [-3.25, 0.7], [-3.55, 1.4], [-3.15, 2.05], [-2.3, 2.3], [-1.45, 2.05], [-1.05, 1.4], [-1.35, 0.7], [-2.3, 0.15], [-3.3, -0.4], [-3.75, -1.15], [-3.4, -1.9], [-2.3, -2.25], [-0.9, -2.2], [1.0, -2.1]]), among: ['rex', 'bear'], at: 0 },
    { say: 'Start in the middle, Pip!', who: 'dinobaby', pts: spiral(-1.5, 0.3, 0.45, 2.75, 2, 2.2), round: [-1.5, 0.1, 3.8], bush: [1, 0] },
  ],
];

// The stroke on the ground: evenly spaced samples with their directions, in world space.
//   x z   the line; tx tz   the way it runs; L   its length;  at(s, out)  any point, also a little before and after the ends
export class Path {
  constructor(pts, origin) {
    const P = pts.map(([x, y]) => [origin.x + x, origin.z - y * TALL]);
    const X = [P[0][0]], Z = [P[0][1]];
    let left = STEP, [px, pz] = P[0];
    for (let i = 1; i < P.length; i++) {
      let [qx, qz] = P[i], d = Math.hypot(qx - px, qz - pz);
      while (d >= left) { const k = left / d; px += (qx - px) * k; pz += (qz - pz) * k; X.push(px); Z.push(pz); d -= left; left = STEP; }
      left -= d; px = qx; pz = qz;
    }
    const n = this.n = X.length;
    this.L = (n - 1) * STEP;
    this.x = Float32Array.from(X); this.z = Float32Array.from(Z);
    this.tx = new Float32Array(n); this.tz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 4), b = Math.min(n - 1, i + 4), dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / l; this.tz[i] = dz / l;
    }
  }
  at(s, out) {
    const n = this.n, i = Math.max(0, Math.min(n - 1, Math.round(s / STEP))), over = s - i * STEP;
    out.set(this.x[i] + this.tx[i] * over, 0, this.z[i] + this.tz[i] * over);
    return out;
  }
  heading(s) { const i = Math.max(0, Math.min(this.n - 1, Math.round(s / STEP))); return Math.atan2(this.tx[i], this.tz[i]); }
  // The place on the line nearest to (x, z) between s0 and s1; places further on count as a little further away, so a
  // finger near a corner or a crossing never skips ahead. Returns s; this.far = how far off the line she is.
  near(x, z, s0, s1, from) {
    let best = -1, bd = 1e9;
    const a = Math.max(0, Math.floor(s0 / STEP)), b = Math.min(this.n - 1, Math.ceil(s1 / STEP));
    for (let i = a; i <= b; i++) {
      const d = Math.hypot(this.x[i] - x, this.z[i] - z), c = d + 0.1 * Math.max(0, i * STEP - from);
      if (c < bd) { bd = c; best = i; this.far = d; }
    }
    return best * STEP;
  }
}
