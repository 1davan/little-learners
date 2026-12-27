// Ice rescue's own sounds, played through the engine's mixer: one wet, glassy rub that follows her hand (louder and
// brighter the faster she goes, silent when she stops), soft plinks as drops land, the crack, the slide.
import { sharedCtx, cueOut, effectsHushed } from '../engine/audio.js';

let noiseBuf = null;
function noise(c) {
  if (noiseBuf) return noiseBuf;
  noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = noiseBuf.getChannelData(0); let b = 0;
  for (let i = 0; i < d.length; i++) { b = b * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = b * 1.6; }
  return noiseBuf;
}
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
export class MeltSound {
  constructor() { this.level = 0; this.want = 0; this.last = 0; this.kind = 'melt'; }
  open() {
    if (this.g) return;
    try {
      const c = (this.c = sharedCtx()), s = (this.s = c.createBufferSource()); s.buffer = noise(c); s.loop = true;
      const f = (this.f = c.createBiquadFilter()); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 0.9;
      const g = (this.g = c.createGain()); g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(cueOut()); s.start();
    } catch (e) { this.g = null; }
  }
  // v = how fast her hand is moving over the ice, 0..1. kind: 'melt', 'pour' or 'snow'.
  rub(v, kind = 'melt') { this.want = v; this.kind = kind; if (v > 0) this.open(); }
  update(dt) {
    if (!this.g) return;
    this.level += (this.want - this.level) * Math.min(1, dt * (this.want > this.level ? 16 : 7));
    const k = this.kind, vol = effectsHushed() ? 0 : k === 'pour' ? 0.075 : k === 'snow' ? 0.03 : 0.05, t = this.c.currentTime;
    this.g.gain.setTargetAtTime(this.level * vol, t, 0.03);
    this.f.frequency.setTargetAtTime(k === 'pour' ? 700 + this.level * 500 : k === 'snow' ? 3400 : 900 + this.level * 900, t, 0.05);
    this.want = 0;
  }
  tone(f, dur, vol, at = 0, f1 = f, type = 'sine') {
    if (effectsHushed()) return;
    try {
      const c = sharedCtx(), n = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type;
      o.frequency.setValueAtTime(f, n); if (f1 !== f) o.frequency.exponentialRampToValueAtTime(f1, n + dur * 0.6);
      g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(vol, n + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, n + dur);
      o.connect(g); g.connect(cueOut()); o.start(n); o.stop(n + dur + 0.02);
    } catch (e) { /* no audio */ }
  }
  hiss(dur, vol, f0, f1, at = 0, q = 0.8, type = 'bandpass') {
    if (effectsHushed()) return;
    try {
      const c = sharedCtx(), n = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise(c);
      f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, n); f.frequency.exponentialRampToValueAtTime(f1, n + dur);
      g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(vol, n + Math.min(0.02, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, n + dur);
      s.connect(f); f.connect(g); g.connect(cueOut()); s.start(n, Math.random()); s.stop(n + dur + 0.02);
    } catch (e) { /* no audio */ }
  }
  plink() { const n = performance.now(); if (n - this.last < 170) return; this.last = n; const f = 1046.5 * 2 ** (PENTA[(Math.random() * 6) | 0] / 12); this.tone(f * 0.8, 0.16, 0.022, 0, f); }
  tick() { this.hiss(0.05, 0.09, 3200, 1800, 0, 2.5); this.tone(2300, 0.07, 0.018, 0.01, 1700); }              // a first small crack
  crack() { this.hiss(0.09, 0.26, 2600, 900, 0, 1.2); this.hiss(0.22, 0.12, 5200, 2600, 0.05, 1.5); [2093, 2637, 3136, 2349].forEach((f, i) => this.tone(f, 0.35, 0.028, 0.05 + i * 0.055)); this.tone(170, 0.14, 0.14, 0, 90); }
  clink() { [1568, 2349].forEach((f, i) => this.tone(f, 0.3, 0.035, i * 0.05)); }
  slide() { this.hiss(0.85, 0.07, 500, 1500, 0, 0.8); }
  sizzle() { this.hiss(0.3, 0.05, 4200, 2600); }
  splash() { this.hiss(0.32, 0.16, 1500, 420); this.tone(420, 0.13, 0.05, 0.01, 880); }
  brr() { for (let i = 0; i < 5; i++) this.tone(330 - i * 6, 0.05, 0.03, i * 0.07, 300, 'triangle'); }
  close() { try { this.g?.gain.setTargetAtTime(0, this.c.currentTime, 0.05); this.s?.stop(this.c.currentTime + 0.3); } catch (e) { /* */ } this.g = null; }
}
