// Music corner: the mixer. Takes the rendered sounds (music-synth.js) and plays them on the audio clock.
// Her fingers and the loops have separate channels per instrument. A loop is hushed by taking its notes back (drop), never by
// closing its channel: nothing can be left shut by mistake.
// It goes to the engine's clean output (audio.js cleanOut), not through the effects compressor, which would pump the
// whole song every time the drum is hit.
import { render } from './music-synth.js';

export const GUITAR = 0, PIANO = 1, DRUMS = 2, XYLO = 3;
export const PADS = ['kick', 'snare', 'tomH', 'tomL', 'hat', 'cymbal'];
// real open guitar chords, thick string to thin (C, F, G)
export const CHORDS = [[43, 48, 52, 55, 60, 64], [41, 48, 53, 57, 60, 65], [43, 47, 50, 55, 59, 67]];
export const WHITES = [60, 62, 64, 65, 67, 69, 71, 72];
export const BLACKS = [62, 64, 67, 69, 72]; // the black keys sing the nearest notes of the song's five-note scale
export const BARS = [72, 74, 76, 77, 79, 81, 83, 84];
const SET = ['g', 'p', '', 'x'];
export const soundId = (i, m) => (i === DRUMS ? m : SET[i] + m);
const uniq = (a) => [...new Set(a)];
export const SOUNDS = [uniq(CHORDS.flat()).map((m) => 'g' + m), WHITES.map((m) => 'p' + m), PADS, BARS.map((m) => 'x' + m)];
const BEAT = ['tok', 'tokHi', 'brush'];
export const MIX = 0.85; // into the soft clip: a full song just reaches its knee
const LEVEL = [0.62, 0.74, 0.6, 0.5], PAN = [-0.22, 0.14, 0, 0.26], ROOM = [0.2, 0.22, 0.14, 0.24];

const raw = new Map(); // rendered once per sample rate, kept for the next visit
let worker = null;
export function loadSounds(sr, first = 0) {
  const list = [...SOUNDS[first], ...BEAT, ...SOUNDS.filter((_, i) => i !== first).flat()].filter((id) => !raw.has(id + sr));
  if (!list.length) return Promise.resolve();
  return new Promise((res) => {
    let left = list.length;
    const got = (id, x) => { if (!raw.has(id + sr)) raw.set(id + sr, x); if (--left === 0) { if (worker) worker.terminate(); worker = null; res(); } };
    const here = () => { const id = list.find((q) => !raw.has(q + sr)); if (!id) { res(); return; } raw.set(id + sr, render(id, sr)); setTimeout(here, 12); }; // no worker: one sound at a time between frames
    try {
      if (worker) worker.terminate();
      worker = new Worker(new URL('./music-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => got(e.data.id, e.data.x);
      worker.onerror = () => { worker = null; here(); };
      for (const id of list) worker.postMessage({ id, sr });
    } catch (e) { here(); }
  });
}

function softClip() { // straight up to 0.72, then eases to just under 1; the input is halved first so peaks up to 2 are caught
  const n = 4097, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = ((i / (n - 1)) * 2 - 1) * 2, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.72 ? a : 0.72 + 0.26 * Math.tanh((a - 0.72) / 0.26)); }
  return c;
}
function roomImpulse(ctx) { // a small wooden room: a few early reflections, then a soft tail that darkens.
  // Kept low: a stronger one cancels some notes and swells others (it did, by up to 16 dB); now every note is within 2 dB.
  const sr = ctx.sampleRate, n = Math.floor(sr * 0.75), b = ctx.createBuffer(2, n, sr);
  let a = 9; const rnd = () => ((a = (a * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let lp = 0, hp = 0;
    for (let i = Math.floor(sr * 0.011); i < n; i++) { const t = i / sr, k = 0.55 - 0.45 * Math.min(1, t / 0.5); lp += k * (rnd() - lp); hp += 0.03 * (lp - hp); d[i] = (lp - hp) * Math.exp(-t * 8.5) * 0.022; }
    for (const [ms, g] of c ? [[13, 0.3], [21, 0.22], [34, 0.15]] : [[11, 0.3], [24, 0.2], [31, 0.16]]) d[Math.floor((sr * ms) / 1000)] += g * 0.6;
  }
  return b;
}

export class Band {
  constructor(ctx, dest) {
    this.ctx = ctx;
    this.bufs = new Map();
    this.voices = new Set();
    this.last = new Map(); // channel + pad -> the voice sounding there (a string can only do one thing at a time)
    const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    this.out = G(1, dest);
    const shape = ctx.createWaveShaper(); shape.curve = softClip(); shape.connect(this.out);
    this.mix = G(MIX, shape);
    const room = ctx.createConvolver(); room.normalize = false; room.buffer = roomImpulse(ctx); room.connect(this.mix);
    this.live = []; this.loop = [];
    for (let i = 0; i < 4; i++) {
      const pan = ctx.createStereoPanner(); pan.pan.value = PAN[i]; pan.connect(this.mix); pan.connect(G(ROOM[i], room));
      const lvl = G(LEVEL[i], pan);
      this.live.push(G(1, lvl)); this.loop.push(G(1, lvl));
    }
    this.beat = G(0.5, this.mix);
  }
  buffer(id) {
    let b = this.bufs.get(id);
    if (!b) {
      const sr = this.ctx.sampleRate;
      if (!raw.has(id + sr)) raw.set(id + sr, render(id, sr)); // touched before the worker got to it: make it now
      const x = raw.get(id + sr);
      b = this.ctx.createBuffer(1, x.length, sr); b.copyToChannel(x, 0); this.bufs.set(id, b);
    }
    return b;
  }
  // i: instrument; pad: what moves; m: the sound; v: strength 0..1; when: audio time (0 = now)
  play(i, pad, m, v = 0.8, when = 0, { loop = false, hold = 0 } = {}) {
    const c = this.ctx, t = Math.max(when, c.currentTime), key = (loop ? 'l' : 'p') + i + '/' + pad;
    const old = this.last.get(key);
    if (old) this.end(old, t, 0.007);
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = this.buffer(soundId(i, m));
    if (i === DRUMS) s.playbackRate.value = 1 + (Math.random() - 0.5) * 0.012; // no two hits quite alike
    g.gain.value = 0.18 + 0.82 * v ** 1.4;
    if (v < 0.85 && i !== XYLO) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.value = 900 + 13000 * v * v; s.connect(f); f.connect(g); } // softer is also mellower
    else s.connect(g);
    g.connect((loop ? this.loop : this.live)[i]);
    s.start(t);
    const q = { s, g, key, when: t, of: loop ? i : null };
    this.voices.add(q); this.last.set(key, q);
    s.onended = () => { this.voices.delete(q); if (this.last.get(key) === q) this.last.delete(key); g.disconnect(); };
    if (i === PIANO && hold) this.release(q, t + hold);
    return q;
  }
  end(q, t, tau) { try { q.g.gain.setTargetAtTime(0, t, tau); q.s.stop(t + tau * 9); } catch (e) { /* already over */ } }
  // a piano key comes up: the felt settles on the strings (a quick poke still sings for a moment)
  release(q, t) { this.end(q, t + 0.16, 0.11); }
  tick(id, v, when) {
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), q = { s, g, when, of: -1 };
    s.buffer = this.buffer(id); g.gain.value = v; s.connect(g); g.connect(this.beat); s.start(Math.max(when, c.currentTime));
    this.voices.add(q); s.onended = () => { this.voices.delete(q); g.disconnect(); };
  }
  // Take back what was handed out for instrument i's loop (-1: the soft beat) from time `from` on. quiet: what is already
  // ringing fades as well, like a hand laid on the strings.
  drop(i, from, quiet = false) {
    for (const q of this.voices) {
      if (q.of !== i) continue;
      if (q.when > from) { try { q.s.stop(0); } catch (e) { /* already over */ } this.voices.delete(q); if (this.last.get(q.key) === q) this.last.delete(q.key); } else if (quiet) this.end(q, this.ctx.currentTime, 0.05);
    }
  }
  fade(node, v, tau = 0.03) { const g = node.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, tau); }
  // Everything stops, at once (10 ms, so there is no click). open(): sound may flow again.
  silence() {
    const t = this.ctx.currentTime, g = this.out.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.01);
    for (const q of this.voices) { try { q.s.stop(t + 0.012); } catch (e) { /* */ } }
    this.voices.clear(); this.last.clear();
    this.shut = true;
  }
  open() { if (!this.shut) return; this.shut = false; const t = this.ctx.currentTime, g = this.out.gain; g.cancelScheduledValues(t); g.setValueAtTime(0, t); g.linearRampToValueAtTime(1, t + 0.01); }
  dispose() { this.silence(); setTimeout(() => this.out.disconnect(), 80); }
}

// ---------- nothing she presses sounds wrong ----------
// Everything is in C. Two neighbours a semitone apart (E and F, B and C) still rub when they sound together, so if a note
// would rub against one that is sounding now, it becomes the nearest note of the five-note scale that doesn't.
const FIVE = [0, 2, 4, 7, 9];
const rubs = (a, b) => { const d = Math.abs(a - b); return d < 15 && (d % 12 === 1 || d % 12 === 11); };
export function fit(m, sounding) {
  const bad = (x) => sounding.some((y) => rubs(x, y));
  if (!bad(m)) return m;
  for (let d = 1; d < 6; d++) for (const x of [m + d, m - d]) if (FIVE.includes(((x % 12) + 12) % 12) && !bad(x)) return x;
  return m;
}
