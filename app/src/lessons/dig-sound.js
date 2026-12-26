// Dino dig sounds, all soft and dry (no boings, no chimes), on the engine's shared audio context:
//   dsfx.sand(speed)   the hush of sand under her finger: one quiet bed whose loudness and brightness follow the finger
//                      (speed 0..1; 0 fades it out within a tenth of a second)
//   dsfx.free()        a bone works loose: a dry pop and a trickle of grains
//   dsfx.lift()        a hollow little tock as she picks a bone up
//   dsfx.click(i, n)   bone meets bone on the frame: a woody clack, a step higher with every bone, home on the last
//   dsfx.drop()        something lands in the bucket
//   dsfx.pat()         a thing is laid back on the sand
//   dsfx.rattle()      the finished skeleton shakes itself
//   dsfx.purr(k)       the stroked dinosaur hums (k 0..1; 0 stops)
import { sharedCtx, cueOut, effectsHushed } from '../engine/audio.js';

let ctx = null, out = null, nbuf = null;
function ac() {
  if (!ctx) { ctx = sharedCtx(); out = ctx.createGain(); out.connect(cueOut()); }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function noiseBuf(c) {
  if (!nbuf) { nbuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  return nbuf;
}
function env(g, now, vol, attack, dur) {
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), now + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
}
function tone({ type = 'sine', f0, f1 = null, dur = 0.1, vol = 0.1, t = 0, attack = 0.003 }) {
  const c = ac(), now = c.currentTime + t, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, now);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, now + dur);
  env(g, now, vol, attack, dur);
  o.connect(g); g.connect(out); o.start(now); o.stop(now + dur + 0.05);
}
function noise({ dur = 0.1, vol = 0.1, type = 'bandpass', f = 800, q = 1, t = 0, attack = 0.003 }) {
  const c = ac(), now = c.currentTime + t, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf(c); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  env(g, now, vol, attack, dur);
  s.connect(fl); fl.connect(g); g.connect(out); s.start(now, Math.random()); s.stop(now + dur + 0.05);
}
const safe = (fn) => (...a) => { try { if (!effectsHushed()) fn(...a); } catch (e) { /* no audio */ } };
const quiet = (fn) => (...a) => { try { fn(...a); } catch (e) { /* no audio */ } };
// hollow bone: two inharmonic partials with a fast knock on top
const bone = (f, vol, t = 0) => { tone({ type: 'triangle', f0: f, f1: f * 0.97, dur: 0.13, vol, t, attack: 0.002 }); tone({ f0: f * 2.71, dur: 0.06, vol: vol * 0.45, t, attack: 0.001 }); noise({ dur: 0.02, vol: vol * 0.35, f: 2600, q: 0.8, t, attack: 0.001 }); };

let bed = null, hum = null;
const STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // pentatonic, in semitones
export const dsfx = {
  sand: quiet((speed) => {
    if (!bed) {
      if (speed <= 0) return;
      const c = ac(), s = c.createBufferSource(), lo = c.createBiquadFilter(), hi = c.createBiquadFilter(), g = c.createGain();
      s.buffer = noiseBuf(c); s.loop = true; lo.type = 'bandpass'; lo.Q.value = 0.55; lo.frequency.value = 1500; hi.type = 'lowpass'; hi.frequency.value = 5200; g.gain.value = 0;
      s.connect(lo); lo.connect(hi); hi.connect(g); g.connect(out); s.start();
      bed = { s, lo, g };
    }
    const c = ctx, k = effectsHushed() ? 0 : Math.max(0, Math.min(1, speed));
    bed.g.gain.setTargetAtTime(k > 0 ? 0.03 + 0.11 * k : 0, c.currentTime, k > 0 ? 0.02 : 0.05);
    bed.lo.frequency.setTargetAtTime(1000 + 1700 * k, c.currentTime, 0.04);
  }),
  free: safe(() => { tone({ f0: 240, f1: 420, dur: 0.09, vol: 0.2 }); noise({ dur: 0.3, vol: 0.07, f: 3200, q: 0.6, t: 0.04, attack: 0.04 }); }),
  lift: safe(() => bone(520, 0.12)),
  click: safe((i = 0, n = 5) => { const f = 392 * 2 ** (STEPS[Math.min(STEPS.length - 1, i >= n - 1 ? 5 : i)] / 12); bone(f, 0.3); bone(f * 1.5, 0.1, 0.055); }),
  drop: safe(() => { tone({ f0: 210, f1: 110, dur: 0.12, vol: 0.24 }); noise({ dur: 0.06, vol: 0.1, type: 'lowpass', f: 900 }); }),
  pat: safe(() => { noise({ dur: 0.12, vol: 0.12, type: 'lowpass', f: 1400, attack: 0.008 }); tone({ f0: 130, f1: 80, dur: 0.09, vol: 0.12 }); }),
  rattle: safe(() => { [0, 0.09, 0.17, 0.27, 0.35, 0.46].forEach((t, i) => bone([440, 590, 495, 660, 520, 392][i], 0.13 - i * 0.012, t)); }),
  purr: quiet((k) => {
    if (!hum) {
      if (k <= 0) return;
      const c = ac(), o = c.createOscillator(), o2 = c.createOscillator(), am = c.createOscillator(), ag = c.createGain(), mid = c.createGain(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = 'triangle'; o.frequency.value = 98; o2.frequency.value = 147; am.frequency.value = 17; ag.gain.value = 0.42; mid.gain.value = 0.58; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0;
      am.connect(ag); ag.connect(mid.gain); o.connect(mid); o2.connect(mid); mid.connect(f); f.connect(g); g.connect(out);
      o.start(); o2.start(); am.start();
      hum = { list: [o, o2, am], g, o, o2 };
    }
    hum.g.gain.setTargetAtTime(k > 0 ? 0.2 * k : 0, ctx.currentTime, k > 0 ? 0.12 : 0.18);
  }),
  stop: quiet(() => {
    if (bed) { bed.s.stop(); bed.g.disconnect(); bed = null; }
    if (hum) { hum.list.forEach((o) => o.stop()); hum.g.disconnect(); hum = null; }
  }),
};
