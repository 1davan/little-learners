// Sounds for the sleepy volcano, all soft and round, made on the engine's audio context (cueOut bus):
//   vsfx.breath(v)     the breath itself, called every frame: v > 0 breathing in, v < 0 breathing out, 0 = still (-1..1)
//   vsfx.stroke(v)     a warm brushing under her finger, v = how fast it moves (0..1), and vsfx.purr(k) his purr beneath it
//   vsfx.rain(v)       a gentle patter; vsfx.warm(v) a low warm glow of sound
//   one-shots:         huff, puff, sip, yawn, sigh, tss, pop(i), star(n), leaf, snore, hum
// Air is noise with everything above about 1 kHz taken off, so it is a breath and never a hiss.
import { sharedCtx, cueOut, effectsHushed } from '../engine/audio.js';

let ctx = null, out = null, nbuf = null;
function ac() {
  if (!ctx) { ctx = sharedCtx(); out = ctx.createGain(); out.connect(cueOut()); }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
// softened noise: white noise through two gentle one-pole filters, so it starts out dull
function noiseBuf(c) {
  if (nbuf) return nbuf;
  const n = c.sampleRate * 4, x = c.sampleRate * 0.25; nbuf = c.createBuffer(1, n, c.sampleRate);
  const raw = new Float32Array(n + x), d = nbuf.getChannelData(0), k = 1 - Math.exp((-2 * Math.PI * 2200) / c.sampleRate);
  let a = 0, b = 0, top = 1e-6;
  for (let i = 0; i < raw.length; i++) { a += (Math.random() * 2 - 1 - a) * k; b += (a - b) * k; raw[i] = b; }
  for (let i = 0; i < n; i++) { const q = Math.min(1, i / x); d[i] = q < 1 ? raw[i] * Math.sin(q * Math.PI / 2) + raw[n + i] * Math.cos(q * Math.PI / 2) : raw[i]; top = Math.max(top, Math.abs(d[i])); }
  for (let i = 0; i < n; i++) d[i] /= top;
  return nbuf;
}
const beds = new Map();
// a looping bed of air whose loudness and colour glide after what the game asks for
function bed(name, vol, freq, { q = 0.5, type = 'bandpass', slow = 0.07, top = 1500 } = {}) {
  try {
    const c = ac(); let b = beds.get(name);
    const v = effectsHushed() ? 0 : vol;
    if (!b) {
      if (v < 0.001) return;
      const s = c.createBufferSource(); s.buffer = noiseBuf(c); s.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = top; l.Q.value = 0.3;
      const g = c.createGain(); g.gain.value = 0.0001;
      s.connect(f); f.connect(l); l.connect(g); g.connect(out); s.start(0, Math.random() * 3);
      beds.set(name, (b = { s, f, g, v: 0, q: 0 }));
    }
    const now = c.currentTime;
    if (Math.abs(v - b.v) > 0.002 || (v === 0 && b.v !== 0)) { b.g.gain.setTargetAtTime(Math.max(0.0001, v), now, slow); b.v = v; }
    if (Math.abs(freq - b.q) > 6) { b.f.frequency.setTargetAtTime(freq, now, 0.09); b.q = freq; }
  } catch (e) { /* audio unavailable */ }
}
function env(g, now, vol, attack, dur) {
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), now + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
}
function tone({ type = 'sine', path, f0, f1 = null, dur = 0.2, vol = 0.1, t = 0, attack = 0.01, low = 0, vib = 0 }) {
  const c = ac(), now = c.currentTime + t, o = c.createOscillator(), g = c.createGain();
  o.type = type;
  if (path) path.forEach(([p, f], i) => (i ? o.frequency.exponentialRampToValueAtTime(f, now + p * dur) : o.frequency.setValueAtTime(f, now)));
  else { o.frequency.setValueAtTime(f0, now); if (f1) o.frequency.exponentialRampToValueAtTime(f1, now + dur); }
  if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 4.6; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(now); l.stop(now + dur + 0.05); }
  env(g, now, vol, attack, dur);
  if (low) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low; o.connect(f); f.connect(g); } else o.connect(g);
  g.connect(out); o.start(now); o.stop(now + dur + 0.05);
}
function air({ f0 = 500, f1 = null, dur = 0.4, vol = 0.1, t = 0, attack = 0.05, q = 0.6 }) {
  const c = ac(), now = c.currentTime + t, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf(c); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, now); if (f1) f.frequency.exponentialRampToValueAtTime(f1, now + dur);
  env(g, now, vol, attack, dur);
  s.connect(f); f.connect(g); g.connect(out); s.start(now, Math.random() * 3); s.stop(now + dur + 0.05);
}
const safe = (fn, gap = 0) => { let last = -1e9; return (...a) => { const n = performance.now(); if (n - last < gap) return; last = n; try { if (!effectsHushed()) fn(...a); } catch (e) { /* audio unavailable */ } }; };
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
// a music-box note: a clear tone, its octave and a tiny wooden tick
const bell = (f, vol = 0.13, dur = 1.7) => { tone({ f0: f, dur, vol, attack: 0.004 }); tone({ f0: f * 2, dur: dur * 0.55, vol: vol * 0.3, attack: 0.003 }); tone({ f0: f * 4.02, dur: 0.16, vol: vol * 0.1, attack: 0.002 }); };
// "Twinkle, twinkle, little star" (traditional), one note for each star, two lines of seven, in C
const LULLABY = [0, 0, 7, 7, 9, 9, 7, 5, 5, 4, 4, 2, 2, 0];

export const vsfx = {
  // in: a rising, slightly brighter breath; out: longer, lower and softer
  breath(v) { bed('breath', v > 0 ? 0.13 * Math.min(1, v) : 0.17 * Math.min(1, -v), v > 0 ? 420 + 330 * v : 300 + 260 * -v, { q: 0.55, top: 1250 }); },
  stroke(v) { bed('stroke', 0.1 * Math.min(1, v), 330 + 200 * Math.min(1, v), { q: 0.5, slow: 0.05, top: 1000 }); },
  rain(v) { bed('rain', 0.075 * v, 1500, { q: 0.4, slow: 0.18, top: 2600 }); },
  warm(v) { bed('warm', 0.1 * v, 170, { q: 0.9, slow: 0.25, top: 420 }); },
  quiet() { for (const [n, b] of beds) { try { b.g.gain.setTargetAtTime(0.0001, ac().currentTime, 0.08); b.v = 0; } catch (e) { /* */ } void n; } },
  // grumpy: a round little "hmf"
  huff: safe((k = 1) => { air({ f0: 330, f1: 190, dur: 0.3, vol: 0.2 * k, attack: 0.03 }); tone({ type: 'triangle', path: [[0, 150], [0.3, 172], [1, 112]], dur: 0.3, vol: 0.12 * k, attack: 0.03, low: 480 }); }, 500),
  // the long "haaa" under a breath out
  sigh: safe((k = 1) => tone({ type: 'triangle', path: [[0, 205], [0.25, 222], [1, 128]], dur: 0.7 + 1.5 * k, vol: 0.045 + 0.02 * k, attack: 0.16, low: 520 }), 300),
  hum: safe(() => tone({ type: 'triangle', path: [[0, 196], [0.4, 233], [1, 208]], dur: 0.55, vol: 0.085, attack: 0.07, low: 620 }), 500),
  yawn: safe(() => { tone({ type: 'sawtooth', path: [[0, 175], [0.35, 262], [0.6, 240], [1, 118]], dur: 1.35, vol: 0.075, attack: 0.25, low: 560, vib: 2 }); air({ f0: 380, f1: 300, dur: 1.4, vol: 0.09, attack: 0.4 }); }, 900),
  snore: safe(() => { air({ f0: 260, f1: 380, dur: 1.0, vol: 0.09, attack: 0.5 }); air({ f0: 340, f1: 220, dur: 1.2, vol: 0.07, attack: 0.3, t: 1.2 }); }, 1500),
  purr: safe(() => tone({ type: 'triangle', path: [[0, 98], [0.5, 110], [1, 98]], dur: 0.6, vol: 0.06, attack: 0.15, low: 340, vib: 9 }), 520),
  puff: safe((i = 0) => { air({ f0: 620, f1: 330, dur: 0.24, vol: 0.2, attack: 0.012 }); bell(523.25 * 2 ** (PENTA[i % 8] / 12), 0.05, 0.6); }, 50),
  sip: safe((k = 0.5) => { const p = 1 + k * 0.45; tone({ f0: 300 * p, f1: 540 * p, dur: 0.09, vol: 0.075, attack: 0.012 }); }, 130),
  gulp: safe(() => tone({ path: [[0, 210], [0.4, 130], [1, 260]], dur: 0.24, vol: 0.12, attack: 0.02, low: 700 }), 200),
  tss: safe(() => air({ f0: 900, f1: 420, dur: 0.6, vol: 0.09, attack: 0.05 }), 420),
  drop: safe((i = 0) => tone({ f0: 720 + (i * 137) % 420, f1: 980 + (i * 91) % 300, dur: 0.05, vol: 0.022, attack: 0.006 }), 60),
  pop: safe((i = 0) => bell(392 * 2 ** (PENTA[i % 8] / 12), 0.085, 0.9), 50),
  bloom: safe((i = 0) => bell(523.25 * 2 ** (PENTA[i % 6] / 12), 0.04, 0.8), 60),
  star: safe((n = 0) => bell(523.25 * 2 ** (LULLABY[n % 14] / 12), 0.15, 2.0), 40),
  leaf: safe(() => air({ f0: 620, f1: 460, dur: 0.4, vol: 0.13, attack: 0.09, q: 0.4 }), 260),
  lift: safe(() => air({ f0: 420, f1: 640, dur: 0.16, vol: 0.08, attack: 0.03 }), 120),
  set: safe(() => { tone({ f0: 200, f1: 120, dur: 0.12, vol: 0.1, attack: 0.006 }); }, 120),
};
