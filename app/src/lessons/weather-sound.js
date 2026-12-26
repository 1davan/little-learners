// Weather maker: one soft material sound per weather, each following her finger, synthesised on the engine's context.
//   rain(k)   a patter bed (0..1) with single round drops on top;  wind(k, dir)  a breath that rises with the speed
//   snow(k)   a hush with a few far-off glassy ticks;              sun(h, moving) a warm hum that climbs with the sun
//   plop()    a jump into a puddle;  pat()  something soft put on or set down;  sip()  the flower's one happy note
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
function tone(f0, f1, dur, vol, { t = 0, type = 'sine', attack = 0.004 } = {}) {
  const c = ac(), now = c.currentTime + t, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, now); if (f1) o.frequency.exponentialRampToValueAtTime(f1, now + dur);
  g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), now + attack); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  o.connect(g); g.connect(out); o.start(now); o.stop(now + dur + 0.05);
}
function puff(dur, vol, type, f, { t = 0, attack = 0.01, q = 0.8 } = {}) {
  const c = ac(), now = c.currentTime + t, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf(c); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), now + attack); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  s.connect(fl); fl.connect(g); g.connect(out); s.start(now, Math.random()); s.stop(now + dur + 0.05);
}
// a looping bed of filtered noise whose level and colour are eased toward what she is doing
function bed(type, f0, q, max) {
  let b = null;
  return (k, f = f0) => {
    if (!b && k < 0.01) return;
    const c = ac();
    if (!b) {
      const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
      s.buffer = noiseBuf(c); s.loop = true; fl.type = type; fl.frequency.value = f0; fl.Q.value = q; g.gain.value = 0.0001;
      s.connect(fl); fl.connect(g); g.connect(out); s.start();
      b = { g, fl, v: 0, f: f0 };
    }
    const v = effectsHushed() ? 0 : Math.max(0, Math.min(1, k)) * max;
    if (Math.abs(v - b.v) > 0.0015 || (v === 0 && b.v !== 0)) { b.g.gain.setTargetAtTime(Math.max(0.0001, v), c.currentTime, 0.07); b.v = v; }
    if (Math.abs(f - b.f) > 12) { b.fl.frequency.setTargetAtTime(f, c.currentTime, 0.09); b.f = f; }
  };
}
const rainHi = bed('bandpass', 5200, 0.5, 0.055), rainLo = bed('lowpass', 750, 0.4, 0.05), windBed = bed('bandpass', 420, 1.6, 0.16), snowBed = bed('highpass', 6500, 0.4, 0.02);
let hum = null, dropAt = 0, tickAt = 0;
const quiet = (fn) => (...a) => { try { fn(...a); } catch (e) { /* audio unavailable */ } };
const shot = (fn) => (...a) => { try { if (!effectsHushed()) fn(...a); } catch (e) { /* audio unavailable */ } };
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];

export const wsound = {
  rain: quiet((k, dt) => {
    rainHi(k); rainLo(k);
    if (k < 0.06 || effectsHushed()) return;
    dropAt -= dt * (0.4 + k);
    if (dropAt < 0) { dropAt = 0.09 + Math.random() * 0.16; const f = 620 + Math.random() * 760; tone(f, f * 1.5, 0.05, 0.018 + 0.016 * Math.random()); }
  }),
  wind: quiet((k) => windBed(k ** 1.2, 260 + 620 * Math.min(1, k))),
  snow: quiet((k, dt) => {
    snowBed(k);
    if (k < 0.1 || effectsHushed()) return;
    tickAt -= dt * (0.3 + k);
    if (tickAt < 0) { tickAt = 0.22 + Math.random() * 0.3; const f = 2093 * 2 ** (PENTA[(Math.random() * 6) | 0] / 12); tone(f, f, 0.35, 0.010, { attack: 0.006 }); }
  }),
  sun: quiet((h, moving) => {
    if (!hum && moving < 0.02) return;
    const c = ac();
    if (!hum) {
      const g = c.createGain(), lp = c.createBiquadFilter(); g.gain.value = 0.0001; lp.type = 'lowpass'; lp.frequency.value = 900;
      const os = [1, 1.5, 2.004].map((m, i) => { const o = c.createOscillator(), og = c.createGain(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = 130 * m; og.gain.value = [0.6, 0.4, 0.2][i]; o.connect(og); og.connect(lp); o.start(); return [o, m]; });
      lp.connect(g); g.connect(out); hum = { g, os, v: 0 };
    }
    const f = 130.8 * 2 ** (h * 12 / 12), v = effectsHushed() ? 0 : Math.min(1, moving) * 0.075;
    for (const [o, m] of hum.os) o.frequency.setTargetAtTime(f * m, c.currentTime, 0.05);
    if (Math.abs(v - hum.v) > 0.002 || (v === 0 && hum.v)) { hum.g.gain.setTargetAtTime(Math.max(0.0001, v), c.currentTime, 0.12); hum.v = v; }
  }),
  stop: quiet(() => { rainHi(0); rainLo(0); windBed(0); snowBed(0); wsound.sun(0, 0); }),
  plop: shot(() => { tone(210, 420, 0.13, 0.12, { attack: 0.01 }); puff(0.32, 0.10, 'lowpass', 1300, { attack: 0.012 }); puff(0.2, 0.03, 'highpass', 3800, { t: 0.05 }); }),
  pat: shot(() => { puff(0.09, 0.12, 'lowpass', 800); tone(170, 110, 0.09, 0.06); }),
  slide: shot((sec = 1) => { puff(sec, 0.05, 'bandpass', 2100, { attack: sec * 0.35, q: 0.5 }); }),
  squeeze: shot(() => { tone(300, 210, 0.11, 0.05, { attack: 0.02 }); puff(0.1, 0.025, 'lowpass', 600); }),
  sip: shot(() => { tone(659, 659, 0.35, 0.05, { attack: 0.02 }); tone(988, 988, 0.6, 0.045, { t: 0.13, attack: 0.02 }); }),
};
