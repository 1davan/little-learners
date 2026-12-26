// Snow friends: its own few snow sounds, made on the engine's shared audio context (the same way as paint-sound.js).
//   roll(speed, r)   one soft crunch of packed snow, played every so many centimetres rolled; a bigger ball is deeper
//   pomf(r)          a snowball sits down on another (soft, low, a little crunch)
//   pat              a part pressed into the snow
//   lift             something picked up out of the snow
//   ready            the ball is big enough: two quiet notes
import { sharedCtx, cueOut, effectsHushed } from '../engine/audio.js';

let ctx = null, out = null, buf = null;
function ac() {
  if (!ctx) {
    ctx = sharedCtx(); out = ctx.createGain(); out.connect(cueOut());
    // snow crackle: sparse grains over soft noise
    buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let grain = 0;
    for (let i = 0; i < d.length; i++) {
      if (Math.random() < 0.004) grain = 0.5 + Math.random() * 0.5;
      grain *= 0.985;
      d[i] = (Math.random() * 2 - 1) * (0.22 + grain);
    }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function env(g, now, vol, attack, dur) {
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), now + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
}
function snow({ dur, vol, f, q = 0.8, type = 'bandpass', t = 0, attack = 0.012 }) {
  const c = ac(), now = c.currentTime + t;
  const s = c.createBufferSource(); s.buffer = buf; s.playbackRate.value = 0.9 + Math.random() * 0.2;
  const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = c.createGain(); env(g, now, vol, attack, dur);
  s.connect(fl); fl.connect(g); g.connect(out);
  s.start(now, Math.random() * 1.4); s.stop(now + dur + 0.05);
}
function tone({ f0, f1 = null, dur, vol, t = 0, attack = 0.006, type = 'sine' }) {
  const c = ac(), now = c.currentTime + t, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, now);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, now + dur);
  env(g, now, vol, attack, dur);
  o.connect(g); g.connect(out); o.start(now); o.stop(now + dur + 0.05);
}
const vary = () => 1 + (Math.random() * 2 - 1) * 0.08;
const safe = (fn) => (...a) => { try { if (!effectsHushed()) fn(...a); } catch (e) { /* audio unavailable */ } };

export const snd = {
  roll: safe((speed = 1, r = 0.5) => {
    const k = Math.min(1, speed / 9);
    snow({ dur: 0.15 + 0.06 * r, vol: (0.1 + 0.16 * k) * vary(), f: (1500 - 780 * Math.min(1, r)) * vary(), q: 0.9, attack: 0.022 });
  }),
  pomf: safe((r = 0.7) => {
    tone({ f0: 170 - 70 * r, f1: 62, dur: 0.17, vol: 0.3 });
    snow({ dur: 0.24, vol: 0.34, f: 900, type: 'lowpass', q: 0.5, attack: 0.006 });
  }),
  pat: safe(() => { snow({ dur: 0.1, vol: 0.32, f: 1700 * vary(), q: 0.8, attack: 0.004 }); tone({ f0: 210 * vary(), f1: 120, dur: 0.07, vol: 0.14 }); }),
  lift: safe(() => { snow({ dur: 0.11, vol: 0.12, f: 2600 * vary(), q: 0.9, attack: 0.02 }); }),
  ready: safe(() => { tone({ f0: 659.3, dur: 0.3, vol: 0.085, type: 'triangle' }); tone({ f0: 880, dur: 0.5, vol: 0.085, t: 0.11, type: 'triangle' }); }),
};
