// Goodnight animals: hushed sounds the engine does not have. All quiet, all on the engine's audio context.
//   yawn(k)   a small breathy yawn (k = pitch, 1 = penguin-sized)     snore(k)  in... and out
//   flump()   settling into straw or snow      plip()   into the ice hole      hoot()   the owl says hello
import { sharedCtx, cueOut, effectsHushed } from '../engine/audio.js';

let ctx = null, out = null, nbuf = null;
function ac() {
  if (!ctx) {
    ctx = sharedCtx(); out = ctx.createGain(); out.connect(cueOut());
    nbuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return ctx;
}
// path: [[t, value]...] glides a parameter
const glide = (p, now, path) => path.forEach(([t, v], i) => (i ? p.exponentialRampToValueAtTime(v, now + t) : p.setValueAtTime(v, now + t)));
const swell = (g, now, vol, rise, dur) => { g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(vol, now + rise); g.gain.exponentialRampToValueAtTime(0.0001, now + dur); };
function voiced({ pitch, formant, dur, vol, rise = 0.1, t = 0, type = 'triangle', q = 1.6 }) {
  const c = ac(), now = c.currentTime + t, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
  o.type = type; glide(o.frequency, now, pitch); f.type = 'lowpass'; f.Q.value = q; glide(f.frequency, now, formant); swell(g, now, vol, rise, dur);
  o.connect(f); f.connect(g); g.connect(out); o.start(now); o.stop(now + dur + 0.05);
}
function air({ freq, dur, vol, rise = 0.08, t = 0, type = 'bandpass', q = 0.8 }) {
  const c = ac(), now = c.currentTime + t, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = nbuf; f.type = type; f.Q.value = q; glide(f.frequency, now, freq); swell(g, now, vol, rise, dur);
  s.connect(f); f.connect(g); g.connect(out); s.start(now, Math.random()); s.stop(now + dur + 0.05);
}
const safe = (fn) => (...a) => { try { if (!effectsHushed()) fn(...a); } catch (e) { /* no audio */ } };
export const nsfx = {
  yawn: safe((k = 1) => {
    voiced({ pitch: [[0, 330 * k], [0.28, 520 * k], [0.95, 235 * k]], formant: [[0, 500], [0.3, 1500], [0.95, 420]], dur: 0.98, vol: 0.075, rise: 0.22 });
    air({ freq: [[0, 700], [0.3, 1700], [0.95, 600]], dur: 1.0, vol: 0.035, rise: 0.25 });
  }),
  snore: safe((k = 1) => {
    air({ freq: [[0, 260 * k], [0.55, 620 * k]], dur: 0.62, vol: 0.05, rise: 0.4, q: 2.2 });
    voiced({ pitch: [[0, 92 * k], [0.55, 128 * k]], formant: [[0, 260], [0.55, 520]], dur: 0.6, vol: 0.05, rise: 0.4 });
    voiced({ pitch: [[0, 760 * k], [0.6, 480 * k]], formant: [[0, 1400], [0.6, 800]], dur: 0.62, vol: 0.022, rise: 0.12, t: 0.8, type: 'sine' });
    air({ freq: [[0, 900], [0.6, 380]], dur: 0.7, vol: 0.03, rise: 0.12, t: 0.8 });
  }),
  flump: safe(() => { air({ freq: [[0, 900], [0.22, 240]], dur: 0.3, vol: 0.12, rise: 0.02, type: 'lowpass', q: 0.5 }); air({ freq: [[0, 2600], [0.3, 1500]], dur: 0.34, vol: 0.03, rise: 0.05, t: 0.05 }); }),
  plip: safe(() => {
    air({ freq: [[0, 1300], [0.3, 420]], dur: 0.42, vol: 0.09, rise: 0.02 });
    for (const [t, f, v] of [[0.02, 420, 0.07], [0.13, 620, 0.045], [0.24, 540, 0.03]]) voiced({ pitch: [[0, f], [0.08, f * 1.7]], formant: [[0, 3000], [0.1, 3000]], dur: 0.12, vol: v, rise: 0.012, t, type: 'sine' });
  }),
  hoot: safe(() => { for (const [t, d] of [[0, 0.2], [0.27, 0.42]]) voiced({ pitch: [[0, 330], [d * 0.35, 392], [d, 340]], formant: [[0, 700], [d, 520]], dur: d, vol: 0.11, rise: 0.05, t, type: 'sine' }); }),
};
