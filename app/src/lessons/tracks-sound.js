// Follow the footprints: three soft material sounds, made on the engine's shared audio context (its cue bus, so the mix
// and the hush apply). The footprints themselves sing: sfx.step().
//   leaf(k)   a big leaf brushed aside: a papery swish, brighter when it goes fast
//   stamp()   a foot set down in the mud: a round thump and a small wet pat
//   pat()     a finger pressed into bare mud: very quiet
import { sharedCtx, cueOut, effectsHushed } from '../engine/audio.js';

let ctx = null, out = null, buf = null;
function ac() {
  if (!ctx) { ctx = sharedCtx(); out = ctx.createGain(); out.connect(cueOut()); }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function env(g, now, vol, attack, dur) {
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(vol, now + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
}
function noise(type, f0, f1, q, vol, dur, attack) {
  const c = ac(), now = c.currentTime;
  if (!buf) { buf = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = buf; fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f0, now); fl.frequency.exponentialRampToValueAtTime(f1, now + dur);
  env(g, now, vol, attack, dur);
  s.connect(fl); fl.connect(g); g.connect(out);
  s.start(now, Math.random() * 0.5); s.stop(now + dur + 0.05);
}
function thump(f0, f1, vol, dur) {
  const c = ac(), now = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(f0, now); o.frequency.exponentialRampToValueAtTime(f1, now + dur);
  env(g, now, vol, 0.005, dur);
  o.connect(g); g.connect(out); o.start(now); o.stop(now + dur + 0.05);
}
const safe = (fn) => (...a) => { try { if (!effectsHushed()) fn(...a); } catch (e) { /* no audio */ } };
const vary = () => 0.94 + Math.random() * 0.12;
export const tsfx = {
  leaf: safe((k = 0.5) => { const v = vary(); noise('bandpass', 1700 * v, (2600 + 1600 * k) * v, 0.8, 0.1 + 0.07 * k, 0.26, 0.05); }),
  stamp: safe(() => { const v = vary(); thump(150 * v, 62, 0.3, 0.16); noise('lowpass', 900 * v, 300, 0.7, 0.12, 0.09, 0.004); }),
  pat: safe(() => { const v = vary(); thump(170 * v, 95, 0.08, 0.08); noise('lowpass', 700 * v, 350, 0.7, 0.06, 0.06, 0.004); }),
};
