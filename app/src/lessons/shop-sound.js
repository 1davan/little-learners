// Penguin shop sounds the engine doesn't have: the scanner's beep (a soft two-partial tone, a step higher for each
// thing), a coin dropping through the slot, the drawer's bell, the paper bag and a soft "not that one". Played through
// the engine's own context (volume, mute and the finale's hush all apply).
import { sharedCtx, cueOut, effectsHushed } from '../engine/audio.js';

let out = null, buf = null;
function ac() {
  const c = sharedCtx();
  if (!out) { out = c.createGain(); out.gain.value = 0.62; out.connect(cueOut()); }
  return c;
}
function env(g, t, vol, a, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function tone(f, { type = 'sine', t = 0, vol = 0.1, a = 0.003, d = 0.12, f1 = 0 } = {}) {
  const c = ac(), now = c.currentTime + t, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, now); if (f1) o.frequency.exponentialRampToValueAtTime(f1, now + a + d);
  env(g, now, vol, a, d); o.connect(g); g.connect(out); o.start(now); o.stop(now + a + d + 0.03);
}
function hiss({ t = 0, vol = 0.1, a = 0.004, d = 0.08, type = 'bandpass', f = 2000, f1 = 0, q = 0.9 } = {}) {
  const c = ac(), now = c.currentTime + t;
  if (!buf) { buf = c.createBuffer(1, c.sampleRate, c.sampleRate); const x = buf.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; }
  const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = buf; fl.type = type; fl.frequency.setValueAtTime(f, now); fl.Q.value = q; if (f1) fl.frequency.exponentialRampToValueAtTime(f1, now + a + d);
  env(g, now, vol, a, d); s.connect(fl); fl.connect(g); g.connect(out); s.start(now, Math.random() * 0.8); s.stop(now + a + d + 0.03);
}
const wob = () => 1 + (Math.random() * 2 - 1) * 0.012;
const safe = (fn) => (...x) => { if (effectsHushed()) return; try { fn(...x); } catch (e) { /* no audio */ } };

const NOTES = [880, 987.77, 1174.66, 1318.51]; // A B D E: always friendly with the music
export const snd = {
  // held flat like a real till's beep, but rounded at both ends
  beep: safe((i = 0) => {
    const c = ac(), now = c.currentTime, f = NOTES[Math.min(i, 3)], g = c.createGain();
    g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(0.13, now + 0.008); g.gain.setValueAtTime(0.13, now + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    g.connect(out);
    for (const [k, v] of [[1, 1], [2, 0.22], [3, 0.06]]) { const o = c.createOscillator(), m = c.createGain(); o.frequency.value = f * k; m.gain.value = v; o.connect(m); m.connect(g); o.start(now); o.stop(now + 0.28); }
  }),
  // metal on metal, then the coin settling among the others
  clink: safe((i = 0) => {
    const k = wob() * (1 + i * 0.03);
    hiss({ vol: 0.05, d: 0.02, type: 'highpass', f: 5200 });
    for (const [f, v, d] of [[2093, 0.075, 0.34], [3322, 0.05, 0.26], [4710, 0.028, 0.18], [6240, 0.014, 0.1]]) tone(f * k, { vol: v, a: 0.0015, d });
    for (const [t, v] of [[0.13, 0.03], [0.2, 0.018]]) for (const f of [2637, 3951]) tone(f * k * wob(), { t, vol: v, a: 0.0015, d: 0.12 });
  }),
  // a wooden slide, a stop, and one small bell
  drawer: safe(() => {
    hiss({ vol: 0.07, a: 0.08, d: 0.14, f: 500, f1: 900, q: 0.7 });
    tone(150, { t: 0.2, vol: 0.12, d: 0.08, f1: 90 });
    for (const [f, v, d] of [[1567.98, 0.1, 0.9], [3135.96, 0.035, 0.5], [4704, 0.012, 0.25]]) tone(f, { t: 0.02, vol: v, a: 0.002, d });
  }),
  // paper: a few crackles
  rustle: safe((v = 1) => { for (let i = 0; i < 5; i++) hiss({ t: i * 0.035 + Math.random() * 0.02, vol: (0.035 + Math.random() * 0.045) * v, a: 0.003, d: 0.03 + Math.random() * 0.03, f: 2600 + Math.random() * 2600, q: 0.8 }); }),
  // a thing set down on the band
  set: safe(() => { tone(190 * wob(), { vol: 0.1, d: 0.07, f1: 110 }); hiss({ vol: 0.025, d: 0.03, type: 'lowpass', f: 900 }); }),
  // coins rolling along the wooden rail
  roll: safe((d = 0.6) => { hiss({ vol: 0.02, a: 0.1, d, f: 1500, f1: 900, q: 1.5 }); }),
  // the scanner says "not this one": two soft low notes
  no: safe(() => { tone(329.6, { type: 'triangle', vol: 0.055, a: 0.012, d: 0.1 }); tone(277.2, { type: 'triangle', t: 0.13, vol: 0.055, a: 0.012, d: 0.16 }); }),
  card: safe(() => { hiss({ vol: 0.04, a: 0.01, d: 0.07, f: 1800, f1: 3000, q: 0.8 }); tone(420 * wob(), { t: 0.05, vol: 0.03, d: 0.04 }); }),
};
