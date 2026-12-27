// Music corner: the mixer. Takes the rendered sounds (music-synth.js) and plays them on the audio clock.
// Her fingers and the loops have separate channels per instrument. A loop is hushed by taking its notes back (drop), never by
// closing its channel: nothing can be left shut by mistake.
// It goes to the engine's clean output (audio.js cleanOut), not through the effects compressor, which would pump the
// whole song every time the drum is hit.
import { render, TAKES } from './music-synth.js';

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
// the other takes of each drum (music-synth.js TAKES): made last, and only used once they are ready
export const EXTRA = Object.entries(TAKES).flatMap(([id, n]) => Array.from({ length: n - 1 }, (_, k) => id + '.' + (k + 1)));

// ---- levels (set by measurement, not by ear: loudness in LUFS over the loudest 0.4 s, at the default volume) ----
// The synth hands every note over at a known loudness, so these set the balance of the band and how loud the Music
// corner is against the rest of the game (a full song sits near the voice; one note is softer than a spoken word).
export const REACH = 4, KNEE = 0.75; // the limiter's curve covers peaks up to REACH and is a straight line below KNEE
export const MIX = 1.42 / REACH;      // the band into the limiter (music.js turns this down while a line is spoken)
export const LEVEL = [0.93, 1.5, 1.33, 1.3], PAN = [-0.3, 0.16, 0, 0.32], ROOM = [0.26, 0.26, 0.17, 0.22];
export const BEAT_LEVEL = 0.8, OUT = 1.16, MAX_VOICES = 16; // OUT: after the limiter; at full volume the loudest hit stays just under full scale; never more than 16 sounds at once, the beat's tick included

// How one touch sounds. i: instrument, m: the sound, v: strength 0..1, rnd: a 0..1 random source, n: how many times
// this pad has been played, has(id): is that take rendered yet. A harder touch is louder and also brighter (a
// soft one is rounder), and no two touches are quite alike.
export function voice(i, m, v, rnd = Math.random, n = 0, has = () => true) {
  let id = soundId(i, m), rate = 1;
  const wob = rnd() - 0.5;
  if (i === DRUMS) { const k = TAKES[m] ? n % TAKES[m] : 0; if (k && has(m + '.' + k)) id = m + '.' + k; rate = 1 + wob * (m === 'tomH' || m === 'tomL' ? 0.003 : 0.012); } // (the toms are tuned to the song, so they barely move)
  else if (i === GUITAR) rate = 1 + wob * 0.0012; // within a cent: the finger never lands in quite the same place
  // tone: everything above `f` Hz is turned down by `db` for a softer touch (a shelf, so the whole upper half of the sound mellows,
  // not just its top edge). At a firm touch each instrument is as it was made; softer ones are rounder.
  const [f, full, per] = i === GUITAR ? [900, 0.9, 13] : i === PIANO ? [1000, 0.8, 24] : i === DRUMS ? [m === 'hat' || m === 'cymbal' ? 5000 : 1400, 0.95, 20] : [2000, 0.9, 20];
  return { id, rate, gain: (0.18 + 0.82 * v ** 1.4) * (1 + 0.07 * (rnd() - 0.5)), tone: { f, db: Math.max(-12, Math.min(1.5, per * (v - full))) + (i === PIANO ? 0 : 0.8 * (rnd() - 0.5)) } };
}

const raw = new Map(); // rendered once per sample rate, kept for the next visit
let worker = null;
export function loadSounds(sr, first = 0) {
  const list = [...SOUNDS[first], ...BEAT, ...SOUNDS.filter((_, i) => i !== first).flat(), ...EXTRA].filter((id) => !raw.has(id + sr));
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

// The limiter: a fixed curve, so it can never pump. Straight up to the knee, then it bends over smoothly and never
// passes 1. Only the first instant of loud hits reaches the bend. In: the signal / reach. knee and reach in signal units.
export function softClip(knee = KNEE, reach = REACH) {
  const n = 8193, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = ((i / (n - 1)) * 2 - 1) * reach, a = Math.abs(x); c[i] = Math.sign(x) * (a < knee ? a : knee + (1 - knee) * Math.tanh((a - knee) / (1 - knee))); }
  return c;
}
// One small wooden room for the whole band, as two plain arrays (left, right). Not single echoes and not a burst of
// noise (both make some notes boom and swallow others): the sound is passed through six "all-pass" scatterers in
// a row, which smear it in time into a dense quick wash yet let every pitch through equally. So no note is favoured.
// It starts after 8 ms, is gone in a third of a second, has no deep bass (no mud) and soft highs (warm:
// little above 2.5 kHz comes back).
// Left and right use different spacings, so the band has width. Gain is 1: a send of 0.2 is a room 14 dB under the band.
export function roomIR(sr) {
  const n = Math.floor(sr * 0.45), out = [];
  for (const ms of [[4.3, 7.9, 12.7, 19.1, 27.7, 37.3], [4.9, 8.3, 13.9, 20.3, 26.1, 39.1]]) {
    let d = new Float32Array(n); d[Math.floor(sr * 0.008)] = 1;
    for (const m of ms) { // y[i] = -g x[i] + x[i-D] + g y[i-D]
      const D = Math.round((sr * m) / 1000), g = 0.5, y = new Float32Array(n);
      for (let i = 0; i < n; i++) y[i] = -g * d[i] + (i >= D ? d[i - D] + g * y[i - D] : 0);
      d = y;
    }
    // soft walls: what comes back has lost its top twice over, so a knock or a stick is not smeared into a bright wash
    const kl = 1 - Math.exp((-6.2832 * 2600) / sr), kh = 1 - Math.exp((-6.2832 * 160) / sr); let lp = 0, l2 = 0, hp = 0;
    for (let i = 0; i < n; i++) { lp += kl * (d[i] - lp); l2 += kl * (lp - l2); hp += kh * (l2 - hp); d[i] = (l2 - hp) * (i > n - 2000 ? (n - i) / 2000 : 1); }
    out.push(d);
  }
  return out;
}

// How loud a rendered sound is as it goes by (one number per 2048 samples), and from that, which of the sounding
// voices is the faintest right now: that is the one that can stop without being missed.
export function envelope(x) { const n = Math.ceil(x.length / 2048), e = new Float32Array(n + 1); for (let k = 0; k < n; k++) { let s = 0; const a = k * 2048, b = Math.min(x.length, a + 2048); for (let i = a; i < b; i++) s += x[i] * x[i]; e[k] = Math.sqrt(s / (b - a)); } return e; }
// How much is sounding at time t (the voices' strengths added as power), and how much a new touch gives way to it.
// A band that is already loud leaves less room, so a note that joins a crowd comes in a little softer, the way
// players blend. It is decided once, when the note starts: nothing already sounding is turned down, so nothing pumps.
// (a voice that has been let go, a damped piano key or a string plucked again, counts for what is left of it: q.off, q.tau)
const level = (q, t, sr) => q.lv * (q.env[Math.min(q.env.length - 1, Math.floor(((t - q.t0) * sr) / 2048))] || 0) * (t > q.off ? Math.exp(-(t - q.off) / q.tau) : 1);
export function loudNow(voices, t, sr) { let e = 0; for (const q of voices) { if (!q.env || !sounding(q, t)) continue; const l = level(q, t, sr); e += l * l; } return Math.sqrt(e); }
export const blend = (load) => Math.max(0.75, 1 / (1 + 5 * Math.max(0, load - 0.1))); // (never more than 2.5 dB: her own touch must always be heard)
// Is it sounding at time t? Loop notes wait in the list up to 0.8 s before they begin: those are not in anyone's way yet.
export const sounding = (q, t) => q.t0 <= t && t < q.t1 && !q.cut && !(t > q.off + 6 * q.tau);
export function quietest(voices, t, sr) {
  let best = null, low = Infinity;
  for (const q of voices) { if (t - q.t0 < 0.05 || !q.env) continue; const l = level(q, t, sr); if (l < low) { low = l; best = q; } }
  return best || [...voices].find((q) => q.env) || null; // (all brand new: then the oldest)
}

export class Band {
  constructor(ctx, dest) {
    this.ctx = ctx;
    this.bufs = new Map(); this.envs = new Map();
    this.voices = new Set();
    this.last = new Map(); // channel + pad -> the voice sounding there (a string can only do one thing at a time)
    this.hits = new Map(); // channel + pad -> how often it has been played (drums take turns between their takes)
    const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    this.out = G(1, dest);
    const shape = ctx.createWaveShaper(); shape.curve = softClip(); shape.connect(G(OUT, this.out));
    this.mix = G(MIX, shape);
    const ir = roomIR(ctx.sampleRate), irb = ctx.createBuffer(2, ir[0].length, ctx.sampleRate); irb.copyToChannel(ir[0], 0); irb.copyToChannel(ir[1], 1);
    const room = ctx.createConvolver(); room.normalize = false; room.buffer = irb; room.connect(this.mix);
    this.live = []; this.loop = [];
    for (let i = 0; i < 4; i++) {
      const pan = ctx.createStereoPanner(); pan.pan.value = PAN[i]; pan.connect(this.mix); pan.connect(G(ROOM[i], room));
      const lvl = G(LEVEL[i], pan);
      this.live.push(G(1, lvl)); this.loop.push(G(1, lvl));
    }
    this.beat = G(BEAT_LEVEL, this.mix);
  }
  buffer(id) {
    let b = this.bufs.get(id);
    if (!b) {
      const sr = this.ctx.sampleRate;
      if (!raw.has(id + sr)) raw.set(id + sr, render(id, sr)); // touched before the worker got to it: make it now
      const x = raw.get(id + sr);
      b = this.ctx.createBuffer(1, x.length, sr); b.copyToChannel(x, 0); this.bufs.set(id, b); this.envs.set(id, envelope(x));
    }
    return b;
  }
  // i: instrument; pad: what moves; m: the sound; v: strength 0..1; when: audio time (0 = now)
  play(i, pad, m, v = 0.8, when = 0, { loop = false, hold = 0 } = {}) {
    const c = this.ctx, t = Math.max(when, c.currentTime), key = (loop ? 'l' : 'p') + i + '/' + pad;
    const old = this.last.get(key);
    if (old) this.end(old, t, 0.007);
    const room = blend(loudNow(this.voices, t, c.sampleRate));
    this.makeRoom(t);
    const s = c.createBufferSource(), g = c.createGain(), sr = c.sampleRate;
    const n = (this.hits.get(key) || 0) + 1; this.hits.set(key, n);
    const w = voice(i, m, v, Math.random, n, (id) => raw.has(id + sr));
    s.buffer = this.buffer(w.id);
    s.playbackRate.value = w.rate;
    g.gain.value = w.gain * room;
    let f = null;
    if (i === PIANO || Math.abs(w.tone.db) > 0.4) { f = c.createBiquadFilter(); f.type = 'highshelf'; f.frequency.value = w.tone.f; f.gain.value = w.tone.db; s.connect(f); f.connect(g); } // softer is also mellower (the piano always has one: its damper uses it)
    else s.connect(g);
    g.connect((loop ? this.loop : this.live)[i]);
    s.start(t);
    // t0..t1: when it sounds (loop notes are handed over ahead of time). of: whose loop it belongs to, for drop()
    const q = { s, g, key, f, t0: t, t1: t + s.buffer.duration / w.rate, of: loop ? i : null, lv: w.gain * room, env: this.envs.get(w.id) };
    this.voices.add(q); this.last.set(key, q);
    s.onended = () => { this.voices.delete(q); if (this.last.get(key) === q) this.last.delete(key); g.disconnect(); };
    if (i === PIANO && hold) this.release(q, t + hold);
    return q;
  }
  // too many at once: the faintest one bows out (in 20 ms, so it makes no click)
  // (it stays in the list until it is over, so a loop note that has not begun can still be taken back)
  makeRoom(t) {
    const on = [...this.voices].filter((q) => sounding(q, t));
    if (on.length >= MAX_VOICES) { const o = quietest(on, t, this.ctx.sampleRate); if (o) { this.end(o, t, 0.02); o.cut = true; } }
  }
  end(q, t, tau) { if (!(q.off <= t)) { q.off = t; q.tau = tau; } try { q.g.gain.setTargetAtTime(0, t, tau); q.s.stop(t + tau * 9); } catch (e) { /* already over */ } }
  // a piano key comes up: the felt settles on the strings (a quick poke still sings for a moment)
  release(q, t) { this.end(q, t + 0.16, 0.11); if (q.f) { try { q.f.gain.setTargetAtTime(-24, t + 0.14, 0.09); q.f.frequency.setTargetAtTime(400, t + 0.14, 0.09); } catch (e) { /* */ } } } // the felt takes the brightness first
  tick(id, v, when) {
    const c = this.ctx, t = Math.max(when, c.currentTime), s = c.createBufferSource(), g = c.createGain();
    this.makeRoom(t); // (the beat counts as a voice too)
    s.buffer = this.buffer(id); g.gain.value = v; s.connect(g); g.connect(this.beat); s.start(t);
    const q = { s, g, t0: t, t1: t + s.buffer.duration, of: -1 };
    this.voices.add(q); s.onended = () => { this.voices.delete(q); g.disconnect(); };
  }
  // Take back what was handed out for instrument i's loop (-1: the soft beat) from time `from` on. quiet: what is already
  // ringing fades as well, like a hand laid on the strings.
  drop(i, from, quiet = false) {
    for (const q of this.voices) {
      if (q.of !== i) continue;
      if (q.t0 > from) { try { q.s.stop(0); } catch (e) { /* already over */ } this.voices.delete(q); if (this.last.get(q.key) === q) this.last.delete(q.key); } else if (quiet) this.end(q, this.ctx.currentTime, 0.05);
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
