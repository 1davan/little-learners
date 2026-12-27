// Music corner: who goes where when two instruments change places. Numbers only, no scene, so it can be tested on its own.
//
// Two instruments and their two friends cross a busy stage at once, past two more of each, Pip, the animals who choose the
// beat, the shelf, the button and the star. Nobody may pass through anybody, and she may change her mind half way. So
// nothing is left to chance: each one's whole way is worked out as a curve in time and checked against everything else's
// before anybody sets off. A friend may wait a moment for an instrument to be out of the way. tools/music-check.js
// (swaps) measures the result on the real models.
//
// A body is { box, x, y, z, s }: box = [x0, x1, y0, y1, z0, z1] in its own units, where it stands now, and its size.
// A way (see `along`) runs from there to { x, y, z, s }: straight up or down the step at the back, else along the floor.
export const STEP_Y = 2.2, EDGE = -2.62; // the step at the back: its height, and where it ends (z)
// the ways are checked at these times: every frame for the first second, when the instruments fly, then every other one
const TIMES = []; for (let t = 0; t < 2.2; t += t < 1 ? 1 / 60 : 1 / 30) TIMES.push(t);
const N = TIMES.length;
const AIR = 0.05;                        // leave at least this much air
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => x * x * (3 - 2 * x);
export const ease = (p) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, p));

// An instrument glides: level with the step until its back (this far behind its middle) is off the edge, then gently down.
const slope = (z, back) => STEP_Y * (1 - smooth(clamp((z - EDGE - back) / 2.6)));
// A friend jumps: a real jump, up a little and down (or the same backwards), over the edge at the moment `a` (off) or `b` (on).
const G = 36; // units per second per second: a jump off the step takes half a second
const off = (m, t) => { const k = t - m.a + 2 * m.up; return k <= 0 ? STEP_Y : Math.max(0, STEP_Y + G * k * (m.up - k / 2)); };
const on = (m, t) => { const k = m.b + 2 * m.up2 - t; return k <= 0 ? STEP_Y : Math.max(0, STEP_Y + G * k * (m.up2 - k / 2)); };

function way(body, to, o) {
  const m = { wait: 0, dur: 0.7, grow: 0, jump: 0, up: 0, up2: 0, a: -9, b: 99, lift: 0, back: -body.box[4], x0: body.x, z0: body.z, s0: body.s, x3: to.x, z3: to.z, s3: to.s, x1: 0, z1: 0, x2: 0, z2: 0, off0: 0, off3: 0, ...o };
  if (m.jump) { // when does it cross the edge?
    let was = true;
    for (let k = 0; k <= 60; k++) {
      const t = m.wait + (m.dur * k) / 60; flat(m, t, _o); const up = _o.z < EDGE + m.back * _o.s * 0.75;
      if (!k && !up) was = false; else if (was && !up) { if (m.a < 0) m.a = t; was = false; } else if (!was && up) { m.b = t; was = true; }
    }
    if (m.a > 0) m.up = Math.min(m.jump, (m.a - m.wait) / 2);
    if (m.b < 99) m.up2 = Math.min(m.jump, (m.wait + m.dur - m.b) / 2);
  }
  along(m, 0, _o); m.off0 = body.y - _o.y; // (caught in the air by a change of mind: a friend drops, an instrument comes down gently)
  along(m, 9, _o); m.off3 = to.y - _o.y;
  return m;
}
// straight there (the screen has changed shape and everything shifts a little)
export const shift = (f, to, dur) => way(f, to, { dur, x1: f.x + (to.x - f.x) / 3, x2: f.x + ((to.x - f.x) * 2) / 3, z1: f.z + (to.z - f.z) / 3, z2: f.z + ((to.z - f.z) * 2) / 3 });
const _o = { x: 0, y: 0, z: 0, s: 1 };
// seen from above: where it is and how big. Returns how far along it is, 0..1
function flat(m, t, out) {
  const u = clamp((t - m.wait) / m.dur), p = m.jump ? 0.45 * u + 0.55 * ease(u) : ease(u), q = 1 - p;
  const a = q * q * q, b = 3 * q * q * p, c = 3 * q * p * p, d = p * p * p;
  // one that is coming grows late and one that is leaving shrinks early: small while it is among the others
  const g = m.grow > 0 ? p ** 3 : m.grow < 0 ? 1 - q ** 3 : p;
  out.x = a * m.x0 + b * m.x1 + c * m.x2 + d * m.x3; out.z = a * m.z0 + b * m.z1 + c * m.z2 + d * m.z3; out.s = m.s0 + (m.s3 - m.s0) * g;
  return p;
}
// Where it is t seconds after she tapped, into out: x, y, z, s. Returns true when it has arrived.
export function along(m, t, out) {
  const p = flat(m, t, out), q = 1 - p;
  if (m.jump) out.y = Math.max(m.a > 0 ? off(m, t) : 0, m.b < 99 ? on(m, t) : 0) + (m.off0 > 0 ? Math.max(0, m.off0 - (G * t * t) / 2) : m.off0 * q * q);
  else out.y = slope(out.z, m.back * out.s) + m.off0 * q * q + m.lift * Math.sin(Math.PI * p);
  out.y += m.off3 * p * p;
  return t >= m.wait + m.dur;
}

// ---------- checking ----------
const put = (tr, i, b, o) => { const k = i * 6, s = o.s; tr[k] = o.x + b[0] * s; tr[k + 1] = o.x + b[1] * s; tr[k + 2] = o.y + b[2] * s; tr[k + 3] = o.y + b[3] * s; tr[k + 4] = o.z + b[4] * s; tr[k + 5] = o.z + b[5] * s; };
// a track: the box around it at each of those times, and last the box around them all. One that stands still: only that.
export const still = (b) => { const tr = new Float32Array(6); put(tr, 0, b.box, b); return tr; };
function track(body, m) {
  const tr = new Float32Array(N * 6 + 6), e = N * 6;
  for (let i = 0; i < N; i++) {
    along(m, TIMES[i], _o); put(tr, i, body.box, _o);
    for (let k = 0; k < 6; k += 2) { const a = tr[i * 6 + k], b = tr[i * 6 + k + 1]; if (!i || a < tr[e + k]) tr[e + k] = a; if (!i || b > tr[e + k + 1]) tr[e + k + 1] = b; }
  }
  return tr;
}
// how deep two tracks go into each other, added up over time (0 = never)
function meet(a, b, stop = Infinity) {
  const ea = a.length - 6, eb = b.length - 6;
  for (let k = 0; k < 6; k += 2) if (a[ea + k + 1] + AIR <= b[eb + k] || b[eb + k + 1] + AIR <= a[ea + k]) return 0; // never near each other
  let sum = 0; const sa = a.length > 6 ? 6 : 0, sb = b.length > 6 ? 6 : 0, n = sa || sb ? N : 1;
  for (let i = 0, j = 0, k = 0; k < n; k++, i += sa, j += sb) {
    const x = Math.min(a[i + 1] - b[j], b[j + 1] - a[i]) + AIR; if (x <= 0) continue;
    const z = Math.min(a[i + 5] - b[j + 4], b[j + 5] - a[i + 4]) + AIR; if (z <= 0) continue;
    const y = Math.min(a[i + 3] - b[j + 2], b[j + 3] - a[i + 2]); if (y <= 0) continue;
    sum += Math.min(x, y, z); if (sum >= stop) return sum;
  }
  return sum;
}

// ---------- choosing ----------
// Every kind of mover has simple ways to begin with, and numbers that can be nudged.
// An instrument: [to one side near the front, straight out of (or into) its place this far, lift, wait, time, and this
// far straight into (or out of) the front]
const GLIDE = { lo: [-8, 1, 0.2, 0, 0.62, 0], hi: [8, 9, 0, 0.2, 0.9, 8], first: [] };
for (const lift of [0.4, 1]) for (const k of [2, 0, -2, 4, -4, 6, -6]) for (const deep of [4, 6.5]) for (const front of [1, 5]) GLIDE.first.push([k, deep, lift, 0, 0.7, front]);
const LEAVE = { ...GLIDE, hi: [8, 9, 0, 0.3, 1.1, 8] }; // (the one going back may take its time: nobody is waiting for it)
// A friend: off the step, along the open floor between the step and the instrument in front, and up again.
// [wait, time, lane (z, half way), how soon it sets off sideways, how long it goes up when it jumps, a bow to one side]
const WALK = { lo: [0, 1.2, -1.6, 0, 0.1, -4], hi: [0.6, 1.5, 3, 0.4, 0.2, 4], first: [] };
for (const wait of [0, 0.15, 0.3, 0.45, 0.6]) for (const dur of [1.3, 1.2]) for (const lane of [-0.6, 0.6, -1.6, 1.8]) for (const bow of [0, 2, -2]) WALK.first.push([wait, dur, lane, 0.2, 0.14, bow]);

function make(q, v) {
  const f = q.body, to = q.to, dx = to.x - f.x; let o;
  if (q.kind === WALK) { const zc = (v[2] - 0.125 * (f.z + to.z)) / 0.75; o = { wait: v[0], dur: v[1], jump: v[4], x1: f.x + dx * v[3] + v[5], x2: to.x - dx * v[3] + v[5], z1: zc, z2: zc }; } else if (q.come) o = { grow: 1, lift: v[2], wait: v[3], dur: v[4], x1: f.x, z1: f.z + v[1], x2: to.x - v[0], z2: to.z - v[5] };
  else o = { grow: -1, lift: v[2], wait: v[3], dur: v[4], x1: f.x + v[0], z1: f.z - v[5], x2: to.x, z2: to.z + v[1] };
  const m = way(f, to, o); return { v, m, tr: track(f, m) };
}
const STARTS = 14, TRIES = 260;
// movers: [{ body, to, walks, come }], the instrument coming forward first, then the one going back, then whoever else
// is on the way (instruments before friends).
// others: tracks of everything that stands still. Gives each mover its way in .way, as
// clear of the others as could be found (nearly always: nobody meets anybody). It pauses every few milliseconds, so the game can do it between frames, before she taps.
export function* planning(movers, others) {
  const n = movers.length;
  const cost = (q, tr, upTo, stop) => { // against the rest of the stage, and the movers before upTo
    let s = 0;
    for (const o of others) if ((s += meet(tr, o, stop - s)) >= stop) return s;
    for (let j = 0; j < upTo; j++) if (movers[j] !== q && (s += meet(tr, movers[j].tr, stop - s)) >= stop) return s;
    return s;
  };
  const take = (q, c, s) => { q.v = c.v; q.m = c.m; q.tr = c.tr; q.cost = s; };
  const total = () => { let s = 0; for (const q of movers) s += q.cost = cost(q, q.tr, n, Infinity); return s; };
  for (const q of movers) q.kind = q.walks ? WALK : q.come ? GLIDE : LEAVE;
  // the two instruments: every simple way of one with every simple way of the other, best pairs first
  const [a, b] = movers, all = (q) => GLIDE.first.map((v) => { const c = make(q, v); c.cost = cost(q, c.tr, 0, Infinity); return c; });
  const pairs = [], as = all(a), bs = all(b);
  yield;
  for (const p of as) for (const q of bs) pairs.push({ p, q, cost: p.cost + q.cost + meet(p.tr, q.tr) });
  pairs.sort((x, y) => x.cost - y.cost);
  yield;
  let least = Infinity, best = [], seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < STARTS && least > 0; k++) {
    GLIDE.hi[2] = LEAVE.hi[2] = n > 4 ? (k < 4 ? 1.4 : 2.4) : k < 7 ? 1 : 1.4; // lifted high only when nothing else will do
    const { p, q } = pairs[k * k]; take(a, p, 0); take(b, q, 0);
    for (let i = 2; i < n; i++) { const f = movers[i]; f.cost = Infinity; for (const v of f.kind.first) { const c = make(f, v), s = cost(f, c.tr, i, f.cost); if (s < f.cost) take(f, c, s); if (!s) break; } }
    yield;
    // nudge whoever still touches (the same nudges every time) until nobody does
    let left = total(), stale = 0;
    for (let i = 0; i < TRIES && left > 0; i++) {
      if (i % 50 === 49) yield;
      const f = movers[i % n], { lo, hi } = f.kind; if (stale & (1 << (i % n))) { f.cost = cost(f, f.tr, n, Infinity); stale &= ~(1 << (i % n)); }
      if (!f.cost) { if (!stale && movers.every((q) => !q.cost)) break; continue; }
      const w = 0.7 * (1 - (0.85 * i) / TRIES), c = make(f, f.v.map((x, j) => (rnd() < 0.5 ? x : Math.max(lo[j], Math.min(hi[j], x + (rnd() - 0.5) * (hi[j] - lo[j]) * w))))), s = cost(f, c.tr, n, f.cost);
      if (s < f.cost) { take(f, c, s); stale = 255 & ~(1 << (i % n)); } // (the others may be free of it now)
    }
    left = total();
    if (left < least) { least = left; best = movers.map((f) => f.m); }
    movers.forEach((f, i) => { f.way = best[i]; }); // (what there is so far: good enough to set off with)
    movers.ready = true; yield;
  }
}
