// One more egg: the sounds the engine doesn't have. A soft warm rub that follows her finger, knocks on a shell, the shell
// cracking and popping, an egg settling in straw, and the babies' squeaks. Synthesized on the engine's own audio context.
import { sharedCtx, cueOut, effectsHushed } from '../engine/audio.js';

let ctx = null, out = null, buf = null, rubber = null;
function ac() {
  if (!ctx) { ctx = sharedCtx(); out = ctx.createGain(); out.gain.value = 0.62; out.connect(cueOut()); }
  if (ctx.state === 'suspended') ctx.resume();
  if (!buf) { buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  return ctx;
}
function env(g, now, vol, attack, dur) {
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), now + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
}
function tone({ type = 'sine', path, dur = 0.2, vol = 0.2, t = 0, attack = 0.005, vib = 0, depth = 0 }) {
  const c = ac(), now = c.currentTime + t, o = c.createOscillator(), g = c.createGain();
  o.type = type;
  path.forEach(([at, f], i) => (i ? o.frequency.exponentialRampToValueAtTime(f, now + at) : o.frequency.setValueAtTime(f, now)));
  if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vib; lg.gain.value = depth; l.connect(lg); lg.connect(o.frequency); l.start(now); l.stop(now + dur + 0.05); }
  env(g, now, vol, attack, dur);
  o.connect(g); g.connect(out); o.start(now); o.stop(now + dur + 0.05);
}
function noise({ dur = 0.1, vol = 0.2, type = 'bandpass', f = 1000, f1 = null, q = 1, t = 0, attack = 0.002 }) {
  const c = ac(), now = c.currentTime + t, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = buf; fl.type = type; fl.frequency.setValueAtTime(f, now); fl.Q.value = q;
  if (f1) fl.frequency.exponentialRampToValueAtTime(f1, now + dur);
  env(g, now, vol, attack, dur);
  s.connect(fl); fl.connect(g); g.connect(out);
  s.start(now, Math.random() * 0.5); s.stop(now + dur + 0.05);
}
const safe = (fn) => (...a) => { if (effectsHushed()) return; try { fn(...a); } catch (e) { /* audio unavailable */ } };
const R = (k = 0.04) => 1 + (Math.random() * 2 - 1) * k;

export const hsfx = {
  // called on every move of the finger over a shell: how fast (0..1) and how warm the egg is (0..1). It fades by itself.
  rub: safe((speed, warm) => {
    const c = ac(), now = c.currentTime;
    if (!rubber) {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = buf; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.8; g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(out); s.start();
      rubber = { s, f, g };
    }
    const p = rubber.g.gain, v = 0.02 + 0.11 * Math.min(1, speed);
    p.cancelScheduledValues(now); p.setTargetAtTime(v, now, 0.02); p.setTargetAtTime(0.0001, now + 0.07, 0.07);
    rubber.f.frequency.setTargetAtTime(520 + 520 * warm + 260 * speed, now, 0.04);
  }),
  // a fingertip on a hollow shell; k = 0 whole .. 3 nearly through
  tok: safe((k = 0) => {
    const v = R();
    tone({ path: [[0, (760 + k * 90) * v], [0.05, (430 + k * 50) * v]], dur: 0.09, vol: 0.26, attack: 0.002 });
    noise({ dur: 0.03, vol: 0.12, f: 2600 * v, q: 1.4 });
  }),
  // shell giving way: a few dry snaps, more of them each time
  crack: safe((n = 1) => {
    for (let i = 0; i < 2 + n; i++) noise({ dur: 0.022 + Math.random() * 0.02, vol: 0.24 - i * 0.025, type: 'highpass', f: 2300 + Math.random() * 2200, q: 0.8, t: 0.012 + i * (0.024 + Math.random() * 0.018) });
    noise({ dur: 0.06, vol: 0.16, f: 1300, q: 1.2 });
  }),
  // and out: the shell lifts off with a round soft pop
  pop: safe(() => {
    tone({ path: [[0, 240], [0.09, 640]], dur: 0.13, vol: 0.3, attack: 0.004 });
    noise({ dur: 0.05, vol: 0.12, type: 'lowpass', f: 1800 });
    for (let i = 0; i < 4; i++) noise({ dur: 0.02, vol: 0.09, type: 'highpass', f: 3200 + i * 500, t: 0.1 + i * 0.05 * R(0.4) });
  }),
  // a hatchling's squeak; who = its own pitch (0..4), mood: 'hi' | 'yawn' | 'soft'
  peep: safe((who = 0, mood = 'hi') => {
    const f = 1180 * 2 ** (([0, 4, 7, 2, 9][who % 5] - 4) / 12);
    if (mood === 'yawn') { tone({ path: [[0, f * 0.8], [0.25, f * 1.15], [0.7, f * 0.5]], dur: 0.72, vol: 0.13, attack: 0.08, vib: 7, depth: 14 }); return; }
    const v = mood === 'soft' ? 0.1 : 0.17;
    tone({ path: [[0, f], [0.07, f * 1.5], [0.17, f * 1.2]], dur: 0.19, vol: v, attack: 0.012, vib: 22, depth: 30 });
    tone({ type: 'triangle', path: [[0, f * 2], [0.07, f * 3], [0.17, f * 2.4]], dur: 0.14, vol: v * 0.13, attack: 0.012 });
    if (mood === 'hi') tone({ path: [[0, f * 1.15], [0.06, f * 1.75], [0.16, f * 1.55]], dur: 0.2, vol: v * 0.8, attack: 0.012, t: 0.19, vib: 22, depth: 34 });
  }),
  // an egg settling into straw, or small feet landing on grass
  nestle: safe(() => {
    noise({ dur: 0.16, vol: 0.16, f: 1700 * R(), f1: 900, q: 0.7, attack: 0.012 });
    tone({ path: [[0, 170], [0.08, 105]], dur: 0.11, vol: 0.2, attack: 0.004 });
  }),
  // the number card spinning round on its pegs
  flip: safe(() => { for (let i = 0; i < 3; i++) noise({ dur: 0.03, vol: 0.1, f: 900 + i * 160, q: 2, t: i * 0.085 }); tone({ path: [[0, 300], [0.06, 210]], dur: 0.08, vol: 0.12, t: 0.3 }); }),
};
export function stopHatchSound() { if (rubber) { try { rubber.s.stop(); } catch (e) { /* */ } rubber = null; } }
