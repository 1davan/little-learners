// Music corner: the instruments themselves, computed sample by sample into plain arrays (no WebAudio in here, so the
// same code runs in a worker, in the page and in tests). render(id, sampleRate) -> Float32Array, mono.
//
//  g<midi>   nylon guitar string: a digital waveguide (Karplus-Strong family) plucked by a soft fingertip near the
//            sound hole, two polarisations with their own decay, through the resonances of a wooden body
//  p<midi>   felt-hammer piano: three strings per note, slightly stiff (stretched partials), each partial with a
//            quick and a slow decay, plus the knock of hammer and case
//  x<midi>   xylophone: a struck wooden bar tuned 1 : 3 : 6, with the click of the mallet
//  kick snare tomH tomL hat cymbal   drum heads as sums of the real modes of a round skin; metal as clouds of modes
//  tok tokHi brush                   the soft beat: a felt tap on wood, and a brush
export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
const TAU = Math.PI * 2;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// a decaying sine added into out: the rotation form costs two multiplies a sample; stops when it is inaudible
function partial(out, sr, f, amp, t60, phase = 0, { attack = 0, from = 0, glide = 0, glideT = 0.03 } = {}) {
  if (f > sr * 0.45 || amp === 0) return;
  const k = Math.exp(-6.9078 / (t60 * sr)), n = Math.min(out.length, from + Math.ceil(sr * t60 * 1.35));
  if (glide) { // a skin starts a little sharp and relaxes
    let ph = phase, a = amp;
    for (let i = from; i < n; i++) { const t = (i - from) / sr; ph += (TAU * f * (1 + glide * Math.exp(-t / glideT))) / sr; out[i] += Math.sin(ph) * a * (attack ? Math.min(1, t / attack) : 1); a *= k; }
    return;
  }
  const w = (TAU * f) / sr, c = Math.cos(w) * k, s = Math.sin(w) * k;
  let x = Math.cos(phase) * amp, y = Math.sin(phase) * amp;
  const at = Math.floor(attack * sr);
  for (let i = from; i < n; i++) {
    out[i] += at && i - from < at ? y * (0.5 - 0.5 * Math.cos((Math.PI * (i - from)) / at)) : y;
    const nx = x * c - y * s; y = x * s + y * c; x = nx;
  }
}
// band-limited noise with an attack and an exponential decay
function hiss(out, sr, rnd, { lo = 200, hi = 8000, amp = 0.2, t60 = 0.1, attack = 0.0008, from = 0 }) {
  const n = Math.min(out.length, from + Math.ceil(sr * (t60 * 1.3 + attack)));
  const a = 1 - Math.exp((-TAU * hi) / sr), b = 1 - Math.exp((-TAU * lo) / sr), k = Math.exp(-6.9078 / (t60 * sr));
  let l1 = 0, l2 = 0, h1 = 0, h2 = 0, e = amp;
  for (let i = from; i < n; i++) {
    l1 += a * (rnd() * 2 - 1 - l1); l2 += a * (l1 - l2);
    h1 += b * (l2 - h1); const x = l2 - h1; h2 += b * (x - h2);
    out[i] += (x - h2) * e * Math.min(1, (i - from) / (attack * sr)); e *= k;
  }
}
function resonator(inp, out, sr, f, q, gain) {
  const w = (TAU * f) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = (-2 * Math.cos(w)) / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < inp.length; i++) { const x = inp[i], y = b0 * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] += y * gain; }
}
// level = the loudest 60 ms (rms), so every note of an instrument speaks at the same strength; soft ends
function finish(out, sr, level, { fade = 0.12, headFade = 0.0004 } = {}) {
  const n = Math.floor(sr * 0.06); let best = 1e-9;
  for (let s = 0; s + n < Math.min(out.length, sr * 0.4); s += n >> 1) { let e = 0; for (let i = s; i < s + n; i++) e += out[i] * out[i]; if (e > best) best = e; }
  const g = level / Math.sqrt(best / n), f = Math.floor(sr * fade), h = Math.max(1, Math.floor(sr * headFade));
  for (let i = 0; i < out.length; i++) { let k = g; if (i < h) k *= i / h; const r = out.length - 1 - i; if (r < f) k *= 0.5 - 0.5 * Math.cos((Math.PI * r) / f); out[i] = out[i] * k; }
  return out;
}

// ---------- guitar ----------
// One polarisation of a string: a delay line one period long, with a loop filter that takes the highs away faster
// than the lows, tuned exactly at the fundamental with an all-pass (so every string is dead in tune).
function string(out, sr, f, t60, t60hi, exc, gain) {
  const per = sr / f, w = TAU * f / sr, wr = TAU * 4000 / sr;
  const want = 10 ** (-3 / (f * t60hi)) / 10 ** (-3 / (f * t60));
  let lo = 0, hi = 0.9;
  for (let i = 0; i < 40; i++) { const p = (lo + hi) / 2, m = (1 - p) / Math.hypot(1 - p * Math.cos(wr), p * Math.sin(wr)); if (m > want) lo = p; else hi = p; }
  const p = (lo + hi) / 2;
  const mag = (1 - p) / Math.hypot(1 - p * Math.cos(w), p * Math.sin(w)), pd = Math.atan2(p * Math.sin(w), 1 - p * Math.cos(w)) / w;
  const g = 10 ** (-3 / (f * t60)) / mag;
  let N = Math.floor(per - pd - 0.3); const d = per - pd - N;
  const a = Math.sin(((1 - d) * w) / 2) / Math.sin(((1 + d) * w) / 2);
  const line = new Float64Array(N); let ix = 0, lp = 0, ax = 0, ay = 0;
  for (let i = 0; i < out.length; i++) {
    const y = line[ix] + (i < exc.length ? exc[i] : 0);   // (the pluck is heard at once, not one trip round the string later)
    lp = (1 - p) * y + p * lp;
    const ap = a * lp + ax - a * ay; ax = lp; ay = ap;
    line[ix] = ap * g;
    if (++ix === N) ix = 0;
    out[i] += y * gain;
  }
}
function guitar(m, sr) {
  const f = mtof(m), k = Math.max(0, Math.min(1, (m - 40) / 30)), rnd = rng(m * 77 + 5);
  const out = new Float32Array(Math.ceil(sr * (3.4 - k * 0.9))), raw = new Float32Array(out.length);
  // fingertip: the string is pulled aside and let go at about a sixth of its length, so the force at the bridge is a
  // soft pulse and its inverted echo; the flesh of the finger rounds it (about 0.35 ms)
  const per = sr / f, wid = Math.max(6, sr * 0.00042), len = Math.ceil(per), exc = new Float64Array(len + Math.ceil(wid * 2) + 2);
  const beta = 0.17 + 0.05 * (1 - k);
  const pulse = (c, s) => { for (let i = Math.max(0, Math.floor(c - wid)); i <= c + wid && i < exc.length; i++) exc[i] += s * (0.5 + 0.5 * Math.cos((Math.PI * (i - c)) / wid)); };
  pulse(wid + 1, 1); pulse(wid + 1 + per * beta, -1);
  let nz = 0; for (let i = 0; i < len; i++) { nz += 0.3 * (rnd() * 2 - 1 - nz); exc[i] += nz * 0.05; }
  // ...and nylon is mellow: the strength falls away above the first partial or two, with a little snap left on top
  const lpf = 1 - Math.exp((-TAU * (f * 1.15 + 60)) / sr); let q1 = 0, q2 = 0;
  for (let i = 0; i < exc.length; i++) { q1 += lpf * (exc[i] - q1); q2 += lpf * 1.6 * (q1 - q2); exc[i] = q1 * 0.36 + q2 * 0.64 + exc[i] * (0.035 + 0.075 * k); }
  let dc = 0; for (const v of exc) dc += v; dc /= exc.length; for (let i = 0; i < exc.length; i++) exc[i] -= dc;
  const t60 = 7 - k * 2.4, hiT = 1.15 - k * 0.3;
  string(raw, sr, f, t60, hiT, exc, 0.62);
  string(raw, sr, f * 2 ** (0.5 / 1200), t60 * 0.36, hiT * 0.8, exc, 0.38);
  // the wooden body: the air inside, the top plate, and a few smaller plate modes, over the direct string
  for (let i = 0; i < out.length; i++) out[i] = raw[i] * 0.55;
  for (const [bf, q, bg] of [[103, 9, 0.55], [207, 14, 0.6], [268, 14, 0.14], [415, 14, 0.4], [540, 18, 0.25], [780, 12, 0.25], [1250, 8, 0.2], [2300, 4, 0.18]]) resonator(raw, out, sr, bf, q, bg);
  hiss(out, sr, rnd, { lo: 1500, hi: 5000, amp: 0.09, t60: 0.022 });
  partial(out, sr, 103, 0.03, 0.12); partial(out, sr, 212, 0.025, 0.08);
  return finish(out, sr, 0.11, { fade: 0.35 });
}

// ---------- piano ----------
function piano(m, sr) {
  const f0 = mtof(m), k = (m - 60) / 24, rnd = rng(m * 131 + 9), out = new Float32Array(Math.ceil(sr * 3.6));
  const B = 0.00032 * 2 ** (k * 1.6), norm = Math.sqrt(1 + B), strike = 0.118;
  const N = Math.min(34, Math.floor(9000 / f0));
  for (let n = 1; n <= N; n++) {
    const f = (f0 * n * Math.sqrt(1 + B * n * n)) / norm;
    // the felt hammer: hits an eighth of the way along, and is too soft to excite the very high partials
    const a = Math.abs(Math.sin(Math.PI * n * strike)) / n ** 1.32 * Math.exp(-((f / 4200) ** 1.3)) * (0.85 + 0.3 * rnd());
    const slow = (12 - k * 3) / (1 + 0.32 * (n - 1) + (f / 3200) ** 2), fast = slow * 0.2;
    // three strings a hair apart beat slowly against each other: that is the bloom in a piano note
    const ph = (rnd() - 0.5) * 0.5;
    partial(out, sr, f, a * 0.66, fast, ph, { attack: 0.0022 });
    for (const c of n <= 6 ? [0.55, -0.55] : [0]) partial(out, sr, f * 2 ** (c / 1200), a * (n <= 6 ? 0.21 : 0.42), slow, ph, { attack: 0.0022 });
  }
  // the knock of the hammer and key on the wooden case
  for (const [f, a, t] of [[92, 0.16, 0.13], [148, 0.11, 0.1], [233, 0.08, 0.07], [410, 0.05, 0.045]]) partial(out, sr, f, a, t, 0, { attack: 0.001 });
  hiss(out, sr, rnd, { lo: 500, hi: 2600, amp: 0.16, t60: 0.035 });
  return finish(out, sr, 0.12, { fade: 0.5 });
}

// ---------- xylophone ----------
function xylo(m, sr) {
  const f = mtof(m), k = (m - 72) / 12, rnd = rng(m * 17 + 3), out = new Float32Array(Math.ceil(sr * 1.25));
  const T = 1.05 - k * 0.25;
  partial(out, sr, f, 1, T, 0, { attack: 0.0006 });
  partial(out, sr, f * 1.0009, 0.22, T * 0.5, 1, { attack: 0.0006 });
  partial(out, sr, f * 3.0, 0.3, T * 0.42, 0.4, { attack: 0.0004 });
  partial(out, sr, f * 6.05, 0.55, T * 0.09, 0.9);
  partial(out, sr, f * 9.9, 0.3, T * 0.06, 0.2);
  // a wooden mallet on a wooden bar: a very short bright knock, and a little of the hollow frame below
  hiss(out, sr, rnd, { lo: 1700, hi: 6000, amp: 3, t60: 0.034, attack: 0.0003 });
  partial(out, sr, 335, 0.1, 0.05); partial(out, sr, 610, 0.07, 0.035);
  return finish(out, sr, 0.13, { fade: 0.1, headFade: 0.0002 });
}

// ---------- drums ----------
// frequencies of a round skin relative to its lowest, as heard on air-loaded drums, with how strongly a hit wakes them
const SKIN = [[1, 1, 1], [1.5, 0.55, 0.62], [1.98, 0.36, 0.5], [2.14, 0.28, 0.45], [2.44, 0.2, 0.4], [2.89, 0.15, 0.32], [3.42, 0.1, 0.26], [3.9, 0.07, 0.2]];
function skin(out, sr, f, amp, t60, glide, glideT) { for (const [r, a, t] of SKIN) partial(out, sr, f * r, amp * a, t60 * t, 0.1 * r, { attack: 0.0008, glide, glideT }); }
function kick(sr) {
  const o = new Float32Array(Math.ceil(sr * 0.6)), r = rng(1);
  partial(o, sr, 58, 1, 0.42, 0, { attack: 0.0012, glide: 1.25, glideT: 0.022 });
  partial(o, sr, 97, 0.34, 0.2, 0, { attack: 0.001, glide: 0.5, glideT: 0.02 });
  partial(o, sr, 171, 0.14, 0.1); partial(o, sr, 262, 0.08, 0.07);
  hiss(o, sr, r, { lo: 60, hi: 420, amp: 0.7, t60: 0.09 });
  hiss(o, sr, r, { lo: 1500, hi: 4500, amp: 3.4, t60: 0.026 });   // the beater
  return finish(o, sr, 0.25, { fade: 0.08 });
}
function snare(sr) {
  const o = new Float32Array(Math.ceil(sr * 0.5)), r = rng(2);
  partial(o, sr, 192, 0.6, 0.17, 0, { attack: 0.0006, glide: 0.16, glideT: 0.012 });
  partial(o, sr, 288, 0.36, 0.13, 0, { glide: 0.1 }); partial(o, sr, 381, 0.2, 0.1); partial(o, sr, 468, 0.13, 0.08); partial(o, sr, 655, 0.08, 0.06);
  hiss(o, sr, r, { lo: 900, hi: 7500, amp: 0.85, t60: 0.21, attack: 0.0012 });   // the wires under the drum
  hiss(o, sr, r, { lo: 3000, hi: 9500, amp: 0.35, t60: 0.1, attack: 0.004 });
  hiss(o, sr, r, { lo: 1200, hi: 6000, amp: 0.4, t60: 0.012, attack: 0.0004 });
  return finish(o, sr, 0.15, { fade: 0.08 });
}
function tom(sr, f, seed) {
  const o = new Float32Array(Math.ceil(sr * 1.1)), r = rng(seed);
  skin(o, sr, f, 1, 0.85, 0.06, 0.05);
  hiss(o, sr, r, { lo: 150, hi: 900, amp: 0.4, t60: 0.05 });
  hiss(o, sr, r, { lo: 1000, hi: 4400, amp: 4, t60: 0.03 });
  return finish(o, sr, 0.21, { fade: 0.1 });
}
// metal: a dense cloud of unrelated modes; the bright ones take a few milliseconds to wake and die away first
function metal(o, sr, r, { n, lo, hi, amp, t60, wake = 0 }) {
  for (let i = 0; i < n; i++) {
    const u = (i + r()) / n, f = lo * (hi / lo) ** (u ** 0.8);
    partial(o, sr, f, (amp * (0.35 + r()) * Math.min(1, (f / 2600) ** 0.8)) / Math.sqrt(n), t60 * (0.55 + 0.6 * r()) / (1 + (f / 11000) ** 1.3), r() * TAU, { attack: 0.0006 + wake * u });
  }
}
function hat(sr) {
  const o = new Float32Array(Math.ceil(sr * 0.28)), r = rng(4);
  metal(o, sr, r, { n: 46, lo: 2600, hi: 13500, amp: 0.8, t60: 0.13 });
  hiss(o, sr, r, { lo: 5200, hi: 14000, amp: 0.55, t60: 0.085 });
  hiss(o, sr, r, { lo: 3500, hi: 12000, amp: 0.5, t60: 0.01 });
  return finish(o, sr, 0.055, { fade: 0.05 });
}
function cymbal(sr) {
  const o = new Float32Array(Math.ceil(sr * 2.6)), r = rng(5);
  metal(o, sr, r, { n: 150, lo: 330, hi: 13000, amp: 1, t60: 2.6, wake: 0.018 });
  hiss(o, sr, r, { lo: 3600, hi: 14000, amp: 0.6, t60: 1.5, attack: 0.012 });
  hiss(o, sr, r, { lo: 2500, hi: 9000, amp: 0.7, t60: 0.03 });
  return finish(o, sr, 0.075, { fade: 0.6 });
}
// ---------- the soft beat ----------
function tok(sr, f) {
  const o = new Float32Array(Math.ceil(sr * 0.16)), r = rng(6);
  partial(o, sr, f, 1, 0.09, 0, { attack: 0.0015 }); partial(o, sr, f * 2.7, 0.25, 0.035, 0, { attack: 0.001 });
  hiss(o, sr, r, { lo: 400, hi: 2400, amp: 0.25, t60: 0.015 });
  return finish(o, sr, 0.05, { fade: 0.04 });
}
function brush(sr) { const o = new Float32Array(Math.ceil(sr * 0.2)); hiss(o, sr, rng(7), { lo: 2600, hi: 9000, amp: 0.5, t60: 0.12, attack: 0.02 }); return finish(o, sr, 0.02, { fade: 0.05 }); }

export function render(id, sr) {
  const m = +id.slice(1);
  if (id === 'kick') return kick(sr);
  if (id === 'snare') return snare(sr);
  if (id === 'tomH') return tom(sr, 146.83, 11);   // D3 and G2: the toms sit in the song's key
  if (id === 'tomL') return tom(sr, 98.0, 12);
  if (id === 'hat') return hat(sr);
  if (id === 'cymbal') return cymbal(sr);
  if (id === 'tok') return tok(sr, 523.25);
  if (id === 'tokHi') return tok(sr, 783.99);
  if (id === 'brush') return brush(sr);
  if (id[0] === 'g') return guitar(m, sr);
  if (id[0] === 'p') return piano(m, sr);
  if (id[0] === 'x') return xylo(m, sr);
  throw new Error('no sound ' + id);
}
