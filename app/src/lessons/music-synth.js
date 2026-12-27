// Music corner: the instruments themselves, computed sample by sample into plain arrays (no WebAudio in here, so the
// same code runs in a worker, in the page and in tests). render(id, sampleRate) -> Float32Array, mono.
//
// Every sound is built the way the real thing makes it: as the sum of the ways the object can ring (its modes), each
// with its own pitch, strength and dying-away time, set going by the finger, hammer, mallet or stick.
//
//  g<midi>   nylon guitar string plucked by a fingertip a fifth of the way along: bright for a moment, then mellow;
//            two directions of swing that beat slowly; wound bass strings and plain treble strings; a wooden body
//  p<midi>   felt-hammer piano: three strings a hair apart per note, slightly stiff (stretched partials), a quick
//            and a slow decay, and the knock of the hammer through the soundboard
//  x<midi>   xylophone: a rosewood bar tuned 1 : 3 : 6, a hard mallet, and the tube underneath that warms the note
//  kick snare tomH tomL hat cymbal   skins as the modes of a round membrane; metal as dense clouds of modes
//            "snare.1", "hat.2"...   the same drum hit again, a little differently (so repeats are not copies)
//  tok tokHi brush                   the soft beat: a felt tap on wood, and a brush
export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// a decaying sine to be added into out. attack: seconds of soft start. glide: starts sharp by this fraction and
// settles in glideT (a stretched string or skin). Partials are only noted here; ring(out) then plays them all, a
// few hundred samples at a time across every partial, which keeps the work in the processor's fastest memory.
const Q = [];
function partial(out, sr, f, amp, t60, phase = 0, { attack = 0, from = 0, glide = 0, glideT = 0.03 } = {}) {
  if (f > sr * 0.45 || amp === 0) return;
  const end = Math.min(out.length, from + Math.ceil(sr * t60 * 1.2));   // stops when it is inaudible
  if (end > from) Q.push({ f, amp, t60, phase, at: Math.min(end - from, Math.floor(attack * sr)), from, end, glide, glideT });
}
function ring(out, sr) {
  const n = Q.length, B = 32, X = new Float64Array(n), Y = new Float64Array(n), C = new Float64Array(n), S = new Float64Array(n);
  let len = 0, first = 0, top = 0;
  for (const q of Q) top = Math.max(top, Math.abs(q.amp));
  // a faint partial is not worth carrying to its very end: it stops once it is 80 dB under the strongest one's start
  for (const q of Q) q.end = Math.min(q.end, q.from + Math.max(64, Math.ceil(sr * q.t60 * (80 + 20 * Math.log10(Math.abs(q.amp) / top)) / 60)));
  Q.sort((a, b) => a.end - b.end);
  for (let p = 0; p < n; p++) {
    const q = Q[p], w = (TAU * q.f) / sr; q.k = Math.exp(-6.9078 / (q.t60 * sr));
    X[p] = Math.cos(q.phase) * q.amp; Y[p] = Math.sin(q.phase) * q.amp; C[p] = Math.cos(w) * q.k; S[p] = Math.sin(w) * q.k;
    q.gEnd = q.glide ? q.from + Math.ceil(sr * q.glideT * Math.log(Math.abs(q.glide) / 2e-5)) : 0;
    if (q.end > len) len = q.end;
  }
  for (let b0 = 0; b0 < len; b0 += B) {
    const b1 = Math.min(len, b0 + B);
    while (first < n && Q[first].end <= b0) first++;
    for (let p = first; p < n; p++) {
      const q = Q[p]; if (q.from >= b1) continue;
      let i = Math.max(b0, q.from), x = X[p], y = Y[p];
      const e = Math.min(b1, q.end);
      if (q.gEnd) { // the pitch is re-set every block while it settles
        const g = i < q.gEnd ? q.glide * Math.exp(-(i - q.from) / (sr * q.glideT)) : 0, w = (TAU * q.f * (1 + g)) / sr;
        C[p] = Math.cos(w) * q.k; S[p] = Math.sin(w) * q.k; if (!g) q.gEnd = 0;
      }
      const c = C[p], s = S[p];
      if (i - q.from < q.at) for (; i < e; i++) { const d = i - q.from; out[i] += d < q.at ? y * (0.5 - 0.5 * Math.cos((Math.PI * d) / q.at)) : y; const nx = x * c - y * s; y = x * s + y * c; x = nx; }
      else for (; i < e; i++) { out[i] += y; const nx = x * c - y * s; y = x * s + y * c; x = nx; }
      X[p] = x; Y[p] = y;
    }
  }
  Q.length = 0;
}
// band-limited noise with an attack and an exponential decay (kept as it was for the soft beat)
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
// the same, but amp is the loudness (rms) the noise really has at its peak, whatever the band; shake(t) can
// modulate it (snare wires rattling in time with the skin)
function burst(out, sr, rnd, { lo = 200, hi = 8000, amp = 0.2, t60 = 0.1, attack = 0.0008, from = 0, shake = null }) {
  const n = Math.min(out.length - from, Math.ceil(sr * (t60 * 1.2 + attack))), tmp = new Float32Array(n);
  const a = 1 - Math.exp((-TAU * Math.min(hi, sr * 0.45)) / sr), b = 1 - Math.exp((-TAU * lo) / sr), k = Math.exp(-6.9078 / (t60 * sr)), at = Math.max(1, attack * sr);
  let l1 = 0, l2 = 0, h1 = 0, h2 = 0, e2 = 0;
  for (let i = 0; i < n; i++) {
    l1 += a * (rnd() * 2 - 1 - l1); l2 += a * (l1 - l2);
    h1 += b * (l2 - h1); const x = l2 - h1; h2 += b * (x - h2);
    tmp[i] = x - h2; e2 += tmp[i] * tmp[i];
  }
  let e = amp / Math.sqrt(e2 / n + 1e-20);
  for (let i = 0; i < n; i++) { out[from + i] += tmp[i] * e * (i < at ? i / at : 1) * (shake ? shake(i / sr) : 1); e *= k; }
}
// loudness as the ear weighs it (the K curve of broadcast meters), with the deep bass that a tablet cannot play
// counted for less when small > 0. Returns the loudest tenth of a second (or `win` seconds) in the first 0.6 s (mean square).
function heard(x, sr, small = 0, win = 0.1, cut = 0) {
  const n = Math.min(x.length, Math.floor(sr * 0.6)), y = new Float64Array(n);
  const bi = (f, q, shelf) => {
    const K = Math.tan((Math.PI * f) / sr), a0 = 1 + K / q + K * K; let b0, b1, b2;
    if (shelf) { const Vh = 10 ** (shelf / 20), Vb = Vh ** 0.4997; b0 = (Vh + (Vb * K) / q + K * K) / a0; b1 = (2 * (K * K - Vh)) / a0; b2 = (Vh - (Vb * K) / q + K * K) / a0; } else { b0 = 1 / a0; b1 = -2 / a0; b2 = 1 / a0; }
    const a1 = (2 * (K * K - 1)) / a0, a2 = (1 - K / q + K * K) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < n; i++) { const v = y[i], o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; }
  };
  for (let i = 0; i < n; i++) y[i] = x[i];
  bi(1681.97, 0.7072, 4); bi(38.135, 0.5003, 0);
  if (cut) { bi(cut, 0.7, 0); bi(cut, 0.7, 0); } // (what is left on a speaker the size of a coin)
  else if (small) { const z = Float64Array.from(y); bi(170, 0.6, 0); for (let i = 0; i < n; i++) y[i] = y[i] * small + z[i] * (1 - small); }
  const w = Math.floor(sr * win); let best = 1e-12, e = 0;
  for (let i = 0; i < n; i++) { e += y[i] * y[i]; if (i >= w) e -= y[i - w] * y[i - w]; if (i >= w - 1 && e > best) best = e; }
  return (n < w ? e : best) / w;
}
// Sets the level by ear (lufs: how loud its loudest tenth of a second is), cuts the silent tail off, softens the ends.
// peak: the first instant of a hit may not rise above this; what would is rounded over (it lasts a few thousandths of
// a second, too short to hear as anything but the hit), so one drum cannot use up the whole band's headroom.
function finish(out, sr, lufs, { fade = 0.12, headFade = 0.0003, small = 0, peak = 0, win = 0.1, even = 0 } = {}) {
  ring(out, sr);
  const g = Math.sqrt(10 ** ((lufs + 0.691) / 10) / (even ? heard(out, sr, 0, win) ** (1 - even) * heard(out, sr, 0, win, 250) ** even : heard(out, sr, small, win)));
  let pk = 0; for (let i = 0; i < out.length; i++) { const a = Math.abs(out[i]); if (a > pk) pk = a; }
  let end = out.length - 1; const floor = pk * 0.0006; while (end > 0 && Math.abs(out[end]) < floor) end--;
  const len = Math.min(out.length, end + 1 + Math.floor(sr * 0.02)), f = Math.min(len >> 1, Math.floor(sr * fade)), h = Math.max(1, Math.floor(sr * headFade)), o = new Float32Array(len);
  for (let i = 0; i < len; i++) { let k = g; if (i < h) k *= i / h; const r = len - 1 - i; if (r < f) k *= 0.5 - 0.5 * Math.cos((Math.PI * r) / f); o[i] = out[i] * k; }
  if (peak) { const kn = peak * 0.55, w = peak - kn; for (let i = 0; i < len; i++) { const a = Math.abs(o[i]); if (a > kn) o[i] = Math.sign(o[i]) * (kn + w * Math.tanh((a - kn) / w)); } }
  return o;
}

// ---------- guitar ----------
// The wooden body: the air inside (the low hum of a guitar), the top plate, and the smaller plate modes above. A
// string partial that falls near one of these comes out stronger, which is why each note has its own colour.
// (none of them sits on a note of the song's scale: a mode that did would make that one note boom on every string)
const BODY = [[102, 11, 0.6], [204, 15, 1], [277, 12, 0.24], [407, 14, 0.34], [548, 13, 0.3], [705, 12, 0.28], [905, 11, 0.27], [1180, 9, 0.27], [1750, 6, 0.24], [2550, 4, 0.28]];
// Below about 250 Hz the whole box breathes and gives the sound away easily: that is the warmth of the low strings.
function bodyGain(f) { let re = 0.65 + 0.35 / (1 + (f / 230) ** 2), im = 0; for (const [bf, q, g] of BODY) { const x = q * (f / bf - bf / f), d = 1 + x * x; re += g / d; im -= (g * x) / d; } return Math.hypot(re, im); }
const OPEN = [40, 45, 50, 55, 59, 64]; // the six open strings: the ones not being played hum along very quietly
function guitar(m, sr) {
  const f0 = mtof(m), wound = m < 54, k = clamp((m - 40) / 28), rnd = rng(m * 77 + 5);
  const out = new Float64Array(Math.ceil(sr * (3.3 - k * 0.9)));
  // the string: stiffness stretches the upper partials a hair; nylon loses its highs quickly, wound strings keep them
  const B = wound ? 5e-5 : 2.5e-5 + 3e-5 * k, norm = Math.sqrt(1 + B);
  const T1 = 6 - 1.5 * k, F1 = wound ? 4800 : 4200, F2 = wound ? 6800 : 6000; // 1/t60 = 1/T1 + f/F1 + (f/F2)^2
  // the fingertip: lets go between a fifth and a sixth of the way along, at the edge of the sound hole (so the fifth or
  // sixth partial is the weak one and the first four are all there); flesh and a little
  // nail round the corner of the string (so the highs fall away above 3 to 4 kHz, gently: it is a clear pluck)
  const beta = (wound ? 0.185 : 0.16) + (wound ? 0.04 : 0.03) * rnd(), soft = wound ? 3800 : 3000 + 900 * k;
  const N = Math.min(48, Math.floor(Math.min(wound ? 7500 : 6500, sr * 0.42) / f0)), det = 2 ** ((0.12 + 0.16 * rnd()) / 1200);
  const amps = [], FAST = 0.34;
  for (let n = 1; n <= N; n++) {
    const f = (f0 * n * Math.sqrt(1 + B * n * n)) / norm;
    const a = (Math.abs(Math.sin(Math.PI * n * beta)) + 0.03) / n / Math.sqrt(1 + (f / soft) ** 3) * bodyGain(f) * (0.9 + 0.2 * rnd());
    const t60 = 1 / (1 / T1 + f / F1 + (f / F2) ** 2);
    amps.push([f, a]);
    // two directions of swing. Up-and-down pushes the top plate hard: that is the loud front of a pluck, and the top
    // takes it out of the string within a fifth of a second. Side-to-side barely moves the top, so it is quieter and
    // sings on, a hair off in pitch (a fifth of a cent: more would make notes wobble). Together: a pluck that stands
    // clear of its own ring, a long tail, and a note that never stands quite still.
    if (n > 14) { partial(out, sr, f, a * 1.15, t60 * 0.45, 0, { glide: 0.0022, glideT: 0.05 }); continue; } // (too high and short-lived to tell the two apart)
    partial(out, sr, f, a * 0.55, Math.min(t60, FAST), 0, { glide: 0.0022, glideT: 0.05 });
    partial(out, sr, f * det, a * 0.6, t60 * (1.5 + 0.3 * k), 0, { attack: 0.004, glide: 0.0022, glideT: 0.05 });
  }
  // the other strings hum in sympathy wherever one of their own partials matches one of this note's
  for (const s of OPEN) {
    if (s === m) continue;
    const fs = mtof(s); let left = 2;
    for (let h = 1; h <= 8 && left; h++) for (let n = 1; n <= amps.length && n <= 8; n++) {
      if (Math.abs(1200 * Math.log2((fs * h) / amps[n - 1][0])) < 22) { partial(out, sr, fs * h, amps[n - 1][1] * 0.045, 1.7, rnd() * TAU, { attack: 0.14 }); left--; break; }
    }
  }
  // the pluck knocks on the body: its low modes ring for a moment by themselves
  let top = 0; for (const [, a] of amps) top = Math.max(top, a);
  for (const [bf, q, g] of BODY.slice(0, 6)) partial(out, sr, bf * (1 + 0.004 * (rnd() - 0.5)), top * g * 0.075, (2.2 * q) / bf, rnd() * 0.6, { attack: 0.0015 });
  // skin on string: a breath of noise as the finger slides off
  burst(out, sr, rnd, { lo: 1300, hi: 6500, amp: top * (wound ? 0.16 : 0.14), t60: 0.03, attack: 0.002 });
  if (wound) burst(out, sr, rnd, { lo: 2500, hi: 7000, amp: top * 0.03, t60: 0.06, attack: 0.006 }); // the winding under the fingertip
  return finish(out, sr, -23.7, { fade: 0.35, even: 0.45, win: 0.4 });
}

// ---------- piano ----------
// The soundboard and case answer every hammer blow with the same short wooden knock (one piano, so one set of modes).
const BOARD = (() => { const r = rng(4242), a = []; for (let i = 0; i < 22; i++) { const f = 62 * 17 ** ((i + r()) / 22); a.push([f, (0.5 + r()) * (140 / f) ** 0.35, clamp(0.2 * Math.sqrt(90 / f), 0.035, 0.2), r() * TAU]); } return a; })();
// and it does not answer every pitch equally: a gentle fixed ripple of a couple of dB
const ripple = (f) => 1 + 0.16 * Math.sin(f / 97 + 1) + 0.12 * Math.sin(f / 31.7 + 2) + 0.08 * Math.sin(f / 263);
function piano(m, sr) {
  const f0 = mtof(m), k = (m - 60) / 24, rnd = rng(m * 131 + 9), out = new Float64Array(Math.ceil(sr * 3.6));
  const B = 0.00034 * 2 ** (k * 1.6), norm = Math.sqrt(1 + B), strike = 0.112 + 0.004 * rnd(), fall = 1.45 + 0.5 * k;
  const N = Math.min(36, Math.floor(Math.min(10500, sr * 0.42) / f0)), felt = 5400 * 2 ** (1.3 * k); // the hammers are harder up the keyboard
  // the three strings of this note: tuned a fraction of a cent apart, never quite the same on any two notes
  const d1 = 2 ** ((0.35 + 0.5 * rnd()) / 1200), d2 = 2 ** (-(0.3 + 0.6 * rnd()) / 1200);
  let top = 0;
  for (let n = 1; n <= N; n++) {
    const f = (f0 * n * Math.sqrt(1 + B * n * n)) / norm;
    // the felt hammer: hits a ninth of the way along (so partials 3 to 6 stand level and the ninth is weak),
    // stays on the string long enough to give most to the low partials (its hard core keeps the middle ones alive),
    // and is too soft to wake the very high ones
    const a = (Math.abs(Math.sin(Math.PI * n * strike)) + 0.45) / n ** fall * Math.sqrt(1 + (n / 5) ** 2) * (Math.exp(-((f / felt) ** 1.6)) + 0.004) * ripple(f) * (0.85 + 0.3 * rnd());
    if (a > top) top = a;
    const slow = (8.6 - k * 2) / (1 + 0.08 * (n - 1) + (f / 5000) ** 2), fast = slow * (0.16 - 0.07 * k + 0.04 * rnd());
    // together the strings push the bridge hard and that sound dies quickly; out of step they barely move it, and
    // that part lingers and beats slowly: the strong start and long singing tail of a piano note
    partial(out, sr, f, a * 0.6, fast, 0, { attack: 0.002 });
    if (n <= 10) {
      const j = 1 + 0.25 * (rnd() - 0.5), ph = rnd() * 1.2;
      partial(out, sr, f * d1 ** j, a * (0.36 + 0.08 * rnd()), slow, ph, { attack: 0.004 });
      partial(out, sr, f * d2 ** j, a * (0.05 + 0.04 * rnd()), slow * 0.82, -ph, { attack: 0.004 });
    } else partial(out, sr, f * d1, a * 0.42, slow, rnd(), { attack: 0.003 });
  }
  // the knock of hammer and key through the soundboard: stronger against the note the higher it is
  const kn = top * (0.2 + 0.16 * clamp(k * 2));
  for (const [f, a, t, ph] of BOARD) partial(out, sr, f, a * kn * (f < 220 ? 0.21 : 0.42), t, ph, { attack: 0.0012 });
  burst(out, sr, rnd, { lo: 350, hi: 2800, amp: kn * 0.4, t60: 0.03, attack: 0.0012 });
  burst(out, sr, rnd, { lo: 1800, hi: 4800, amp: kn * 0.17, t60: 0.014, attack: 0.0008 });
  return finish(out, sr, -20.5, { fade: 0.5, small: 0.3 });
}

// ---------- xylophone ----------
function xylo(m, sr) {
  const f = mtof(m), k = (m - 72) / 12, rnd = rng(m * 17 + 3), out = new Float64Array(Math.ceil(sr * 1.2));
  const T = 1.0 - k * 0.22;
  // the bar: its maker carves the underside until the second mode is exactly three times the first; the third lands
  // near six. The high ones are over in a blink: that is the "tock".
  partial(out, sr, f, 0.3, T, 0, { attack: 0.0005 });
  partial(out, sr, f * 3.0, 0.07, T * 0.62, 0.4, { attack: 0.0004 });   // (about 20 dB under the note: more, and the ring turns hollow)
  partial(out, sr, f * (6.12 + 0.1 * rnd()), 1.5, 0.075 - 0.02 * k, 0.9, { attack: 0.0003 });
  partial(out, sr, f * (9.9 + 0.3 * rnd()), 0.6, 0.036 - 0.008 * k, 0.2, { attack: 0.0002 });
  partial(out, sr, f * (14.1 + 0.5 * rnd()), 0.2, 0.015, 1.2, { attack: 0.0002 });
  partial(out, sr, f * (1.92 + 0.06 * rnd()), 0.06, 0.09, 2, { attack: 0.0004 });   // the bar also twists a little
  partial(out, sr, f * (3.86 + 0.1 * rnd()), 0.1, 0.05, 1, { attack: 0.0004 });
  // the tube under the bar is tuned to it: it takes a few thousandths of a second to fill, then sings the note
  // warmly and gives it away faster than the bare wood would
  partial(out, sr, f * 0.9995, 0.3, T * 0.62, 0.3, { attack: 0.011 });
  partial(out, sr, f * 2.985, 0.012, T * 0.2, 0.3, { attack: 0.006 });
  // a hard mallet on wood: a very short knock (most of what says "xylophone"), and a little of the frame below.
  // (the knock sits where small ears are keenest, so it is kept just under the snare's stick: see peak, below)
  burst(out, sr, rnd, { lo: 1500, hi: 6500, amp: 0.8, t60: 0.011, attack: 0.0003 });
  burst(out, sr, rnd, { lo: 500, hi: 2400, amp: 0.6, t60: 0.022, attack: 0.0004 });
  partial(out, sr, 335, 0.1, 0.05, 0, { attack: 0.0005 }); partial(out, sr, 610, 0.08, 0.035, 0, { attack: 0.0005 });
  return finish(out, sr, -21, { fade: 0.1, headFade: 0.0002, peak: 0.36 });
}

// ---------- drums ----------
const DPEAK = 0.36; // no drum's first instant rises above this (see finish): the band's limiter is left for the band
// how the modes of a round skin sit above its lowest one (the air inside the drum pulls the low ones together a
// little), with how strongly a stick near the middle wakes each, and how long each rings
const SKIN = [[1, 1, 1], [1.56, 0.6, 0.62], [2.09, 0.42, 0.5], [2.28, 0.42, 0.46], [2.62, 0.24, 0.4], [2.9, 0.2, 0.32], [3.5, 0.14, 0.26], [3.6, 0.1, 0.2], [4.05, 0.08, 0.16]];
function skin(out, sr, f, amp, t60, glide, glideT, r, spread = 0) { for (const [q, a, t] of SKIN) partial(out, sr, f * q * (1 + (q > 1 ? spread : 0) * (r() - 0.5)), amp * a * (1 + 4 * spread * (r() - 0.5)), t60 * t, 0.1 * q, { attack: 0.0008, glide, glideT }); }
// v: which take of the hit this is (0, 1, 2...). A drummer never lands in the same place twice.
function kick(sr, v) {
  const o = new Float64Array(Math.ceil(sr * 0.5)), b = new Float64Array(o.length), r = rng(1 + v * 101), f = 61 * (1 + 0.012 * v);
  // the head: a deep note that starts high under the beater and drops as the skin relaxes
  partial(b, sr, f, 0.62, 0.3, 0, { attack: 0.0015, glide: 1.1, glideT: 0.015 });
  // its higher modes and the shell: the part of a kick a small speaker can play (enough of them to carry on a tablet;
  // more, and the drum sounds like a box on a good speaker)
  for (const [q, a, t] of [[1.59, 0.6, 0.17], [2.14, 0.56, 0.14], [2.3, 0.52, 0.13], [2.65, 0.4, 0.11], [2.92, 0.36, 0.1], [3.5, 0.26, 0.085], [4.06, 0.24, 0.07], [4.9, 0.2, 0.065], [5.8, 0.15, 0.055]]) partial(b, sr, f * q * (1 + 0.02 * (r() - 0.5)), a * (0.85 + 0.3 * r()), t, r(), { attack: 0.001, glide: 0.45, glideT: 0.012 });
  // the skin is pushed hard enough to bend its note: that adds the octave above the deep note
  ring(b, sr);
  let dc = 0; for (let i = 0; i < o.length; i++) { const x = b[i] * 0.8, y = Math.tanh(x + 0.3 * x * x); dc += 0.002 * (y - dc); o[i] = y - dc; }
  // the felt beater: a soft slap and a short click
  burst(o, sr, r, { lo: 250, hi: 1200, amp: 0.3, t60: 0.035 });
  burst(o, sr, r, { lo: 1700, hi: 5000, amp: 0.32 * (1 + 0.2 * (r() - 0.5)), t60: 0.014, attack: 0.0004 });
  return finish(o, sr, -19.5, { fade: 0.06, small: 0.5, peak: DPEAK });
}
function snare(sr, v) {
  const o = new Float64Array(Math.ceil(sr * 0.6)), r = rng(2 + v * 101), f = 187 * (1 + 0.01 * (r() - 0.5));
  for (const [q, a, t] of [[1, 1, 0.17], [1.59, 0.6, 0.12], [2.14, 0.2, 0.09], [2.3, 0.2, 0.08], [2.65, 0.12, 0.07], [2.92, 0.1, 0.06], [3.5, 0.07, 0.05], [4.06, 0.05, 0.04]]) partial(o, sr, f * q, a * (0.8 + 0.4 * r()), t, 0.2 * q, { attack: 0.0006, glide: 0.12, glideT: 0.012 });
  // the wires under the drum: they are thrown off the bottom skin and slap back in time with it, so their hiss
  // comes in pulses at first, then smooths out as the skin calms
  const ph = r() * TAU, shake = (t) => 1 - 0.55 * Math.exp(-t / 0.045) * (0.5 + 0.5 * Math.cos(TAU * f * t + ph));
  burst(o, sr, r, { lo: 900, hi: 5000, amp: 0.3, t60: 0.3, attack: 0.0015, shake });
  burst(o, sr, r, { lo: 3500, hi: 9000, amp: 0.06, t60: 0.2, attack: 0.004, shake });
  burst(o, sr, r, { lo: 300, hi: 1100, amp: 0.28, t60: 0.05, attack: 0.001 });
  burst(o, sr, r, { lo: 1000, hi: 4500, amp: 0.26, t60: 0.009, attack: 0.0003 });   // the stick
  return finish(o, sr, -17.2, { fade: 0.08, peak: DPEAK });
}
function tom(sr, f, seed, v, lufs) {
  const o = new Float64Array(Math.ceil(sr * 1.0)), r = rng(seed + v * 101);
  skin(o, sr, f * (1 + 0.001 * v), 1, 0.8, 0.07, 0.045, r, v ? 0.012 : 0); // (the toms are notes of the song: they stay in tune)
  burst(o, sr, r, { lo: 250, hi: 1100, amp: 0.5, t60: 0.045 });
  burst(o, sr, r, { lo: 900, hi: 6500, amp: 1.1, t60: 0.016, attack: 0.0004 });   // the stick on the skin
  burst(o, sr, r, { lo: 700, hi: 3500, amp: 0.2, t60: 0.09, attack: 0.002 });      // and the skin's own rattle after it
  return finish(o, sr, lufs, { fade: 0.1, small: 0.5, peak: DPEAK });
}
// metal: a dense cloud of unrelated modes; the bright ones take a few milliseconds to wake and die away first
function metal(o, sr, r, { n, lo, hi, amp, t60, wake = 0, tilt = 0.8, bend = 11000, low = 1 }) {
  for (let i = 0; i < n; i++) {
    const u = (i + r()) / n, f = lo * (hi / lo) ** (u ** 0.8);
    partial(o, sr, f, (amp * (0.35 + r()) * Math.min(1, (f / 2600) ** tilt)) / Math.sqrt(n), t60 * (0.55 + 0.6 * r()) * Math.min(1, (f / low) ** 0.5) / (1 + (f / bend) ** 1.3), r() * TAU, { attack: 0.0006 + wake * u });
  }
}
function hat(sr, v) {
  const o = new Float64Array(Math.ceil(sr * 0.3)), r = rng(4 + v * 101);
  // two small cymbals held shut: the bright modes build for a few thousandths of a second, then the pair chokes itself
  metal(o, sr, r, { n: 72, lo: 2800, hi: 14500, amp: 0.8, t60: 0.2, wake: 0.018, tilt: 1, bend: 18000 });
  metal(o, sr, r, { n: 12, lo: 420, hi: 2600, amp: 0.2, t60: 0.05, tilt: 0 });
  burst(o, sr, r, { lo: 5000, hi: 12000, amp: 0.2, t60: 0.1 });
  burst(o, sr, r, { lo: 3000, hi: 10000, amp: 0.35, t60: 0.008, attack: 0.0003 });
  return finish(o, sr, -25, { fade: 0.05 });
}
function cymbal(sr) {
  const o = new Float64Array(Math.ceil(sr * 3.0)), r = rng(5);
  metal(o, sr, r, { n: 150, lo: 330, hi: 13500, amp: 1, t60: 3.4, wake: 0.02, bend: 15000, low: 3000 }); // (the clang goes first, the shimmer stays)
  burst(o, sr, r, { lo: 3600, hi: 14000, amp: 0.16, t60: 1.5, attack: 0.012 });
  burst(o, sr, r, { lo: 2000, hi: 8000, amp: 0.3, t60: 0.012, attack: 0.0004 });   // the stick on the bow
  return finish(o, sr, -22, { fade: 0.6 });
}
// ---------- the soft beat ----------
function tok(sr, f) {
  const o = new Float64Array(Math.ceil(sr * 0.16)), r = rng(6);
  partial(o, sr, f, 1, 0.09, 0, { attack: 0.0015 }); partial(o, sr, f * 2.7, 0.25, 0.035, 0, { attack: 0.001 });
  hiss(o, sr, r, { lo: 400, hi: 2400, amp: 0.25, t60: 0.015 });
  return finish(o, sr, -28, { fade: 0.04 });
}
function brush(sr) { const o = new Float64Array(Math.ceil(sr * 0.2)); hiss(o, sr, rng(7), { lo: 2600, hi: 9000, amp: 0.5, t60: 0.12, attack: 0.02 }); return finish(o, sr, -34, { fade: 0.05 }); }

export const TAKES = { kick: 2, snare: 3, tomH: 2, tomL: 2, hat: 3 }; // how many different takes of each drum there are
export function render(id, sr) {
  const [name, take] = id.split('.'), v = +take || 0, m = +name.slice(1);
  if (name === 'kick') return kick(sr, v);
  if (name === 'snare') return snare(sr, v);
  if (name === 'tomH') return tom(sr, 146.83, 11, v, -19);   // D3 and G2: the toms sit in the song's key
  if (name === 'tomL') return tom(sr, 98.0, 12, v, -20);
  if (name === 'hat') return hat(sr, v);
  if (name === 'cymbal') return cymbal(sr);
  if (name === 'tok') return tok(sr, 523.25);
  if (name === 'tokHi') return tok(sr, 783.99);
  if (name === 'brush') return brush(sr);
  if (name[0] === 'g') return guitar(m, sr);
  if (name[0] === 'p') return piano(m, sr);
  if (name[0] === 'x') return xylo(m, sr);
  throw new Error('no sound ' + id);
}
