// The cast (Pip and the animal friends) and the animations every game shares.
import { Ease } from './tween.js';
import { sfx } from './audio.js';

import { makePip } from '../models/pip.js';
import { makeBear } from '../models/bear.js';
import { makeBunny } from '../models/bunny.js';
import { makeCat } from '../models/cat.js';
import { makeFrog } from '../models/frog.js';
import { makeElephant } from '../models/elephant.js';
import { makeHedgehog } from '../models/hedgehog.js';
import { makeCow } from '../models/cow.js';
import { makePig } from '../models/pig.js';
import { makeSheep } from '../models/sheep.js';
import { makeHorse } from '../models/horse.js';
import { SNOWPALS } from '../models/snowpals.js';
import { makeDino, makeDinoBaby, makeDinoEgg, makeDinoNest, makeDinoPrint, DINOS } from '../models/dinos.js';
import { C, makeFace, setFace } from './faces.js';
import { orCreature } from './creature.js';
const makePipAny = orCreature('pip', makePip);
export { C, makeFace, setFace, makePipAny as makePip, makeDinoBaby, makeDinoEgg, makeDinoNest, makeDinoPrint };
const MAKERS = Object.fromEntries(Object.entries({ bear: makeBear, bunny: makeBunny, cat: makeCat, frog: makeFrog, elephant: makeElephant, hedgehog: makeHedgehog, cow: makeCow, pig: makePig, sheep: makeSheep, horse: makeHorse }).map(([k, f]) => [k, orCreature(k, f)]));
for (const k of SNOWPALS) MAKERS[k] = orCreature(k, () => MAKERS.bear()); // penguin, polarbear, seal, fox, owl
for (const k of DINOS) MAKERS[k] = () => makeDino(k);
MAKERS.dinobaby = () => makeDinoBaby();
// (a kind nobody has modelled yet is a bear)
export function makeAnimal(kind = 'bear') { return (MAKERS[kind] || MAKERS.bear)(); }

// ---------- reusable animations (all take a tween scope) ----------
// These move the character itself (games wait for them); the motion layer in creature.js adds the arms, legs, ears
// and settling on top.
// Hop: gathers itself, springs, hangs a moment at the top, sinks into the landing and comes to rest.
export async function hop(s, g, h = 0.6, dur = 0.42, { sound = false } = {}) {
  if (g.userData.busyAnim) return;
  g.userData.busyAnim = true;
  const y0 = g.position.y;
  const base = g.userData.baseScale ?? g.scale.y;
  const pre = 0.11, land = 0.26, air = Math.max(0.16, dur - pre * 0.6);
  const deep = Math.min(0.2, 0.1 + h * 0.1); // a bigger jump needs a deeper crouch
  const sq = (k) => g.scale.set(base / Math.sqrt(k), base * k, base / Math.sqrt(k));
  await s.anim(pre, (e) => sq(1 - deep * e), Ease.inOut);
  await s.anim(air, (_, p) => {
    g.position.y = y0 + 4 * p * (1 - p) * h;
    // long on the way up and down, round at the top
    const v = Math.abs(1 - 2 * p);
    sq(p < 0.14 ? 1 - deep + (deep + 0.1) * (p / 0.14) : 1 + 0.1 * v * v);
  });
  g.position.y = y0;
  if (sound) sfx.land();
  await s.anim(land, (_, p) => sq(1 - Math.exp(-p * 3.6) * Math.cos(p * 7.6 - 1.25) * deep * 1.05 * Math.min(1, p * 9) + (p < 0.111 ? 0.1 * (1 - p * 9) : 0)));
  g.scale.setScalar(base);
  g.userData.busyAnim = false;
}

export async function dance(s, g) {
  if (g.userData.busyAnim) return;
  g.userData.busyAnim = true;
  const base = g.userData.baseScale ?? 1;
  const y0 = g.position.y;
  const r0 = g.rotation.y;
  await s.anim(1.2, (_, p) => {
    g.rotation.y = r0 + Ease.inOut(p) * Math.PI * 2;
    const up = Math.abs(Math.sin(p * Math.PI * 3)), k = 1 + (0.07 * up - 0.13 * (1 - up) ** 3) * Math.min(1, p * 8, (1 - p) * 8);
    g.position.y = y0 + up * 0.36;
    g.scale.set(base / Math.sqrt(k), base * k, base / Math.sqrt(k));
  });
  g.rotation.y = r0; g.position.y = y0; g.scale.setScalar(base);
  g.userData.busyAnim = false;
}

export async function wiggle(s, g, amt = 0.25, dur = 0.5) {
  const r0 = g.rotation.z;
  await s.anim(dur, (_, p) => { g.rotation.z = r0 + Math.sin(p * Math.PI * 4) * amt * (1 - p) * Math.min(1, p * 6); });
  g.rotation.z = r0;
}

export async function shake(s, g, amt = 0.15, dur = 0.45) {
  const x0 = g.position.x;
  await s.anim(dur, (_, p) => { g.position.x = x0 + Math.sin(p * Math.PI * 6) * amt * (1 - p) * Math.min(1, p * 6); });
  g.position.x = x0;
}

// Appearance: grows a little past full size, sinks back and settles. A soft bloop plays as it lands.
export async function popIn(s, g, scale = 1, dur = 0.45, { sound = true } = {}) {
  g.scale.setScalar(0.001);
  g.visible = true;
  if (sound) s.wait(dur * 0.35).then(() => sfx.bloop(Math.random() * 3));
  await s.anim(dur, (_, p) => {
    const grow = p < 0.5 ? Ease.out(p / 0.5) * 1.07 : 1 + 0.07 * Math.cos((p - 0.5) * Math.PI * 3) * (1 - (p - 0.5) * 2);
    const k = Math.max(0.001, grow * scale);
    // stretched while it shoots up, a touch squat as it settles
    const st = 1 + (p < 0.5 ? 0.14 * Math.sin((p / 0.5) * Math.PI) : -0.05 * Math.sin((p - 0.5) * 2 * Math.PI));
    g.scale.set(k / Math.sqrt(st), k * st, k / Math.sqrt(st));
  });
  g.scale.setScalar(scale);
}

export async function popOut(s, g, dur = 0.22) {
  const k0 = g.scale.x;
  await s.anim(dur, (_, p) => g.scale.setScalar(Math.max(0.001, k0 * (p < 0.3 ? 1 + p * 0.27 : 1.08 * (1 - Ease.in((p - 0.3) / 0.7))))));
  g.visible = false;
}

// A friendly hello: the wing swings up, waves from the shoulder and comes down again, the head tipped toward it.
export function wave(s, pip) {
  const o = pip.userData.pose;
  if (!o) return Promise.resolve();
  const e = (a, b, p) => { const q = Math.max(0, Math.min(1, (p - a) / (b - a))); return q * q * (3 - 2 * q); };
  return s.anim(1.3, (_, p) => {
    const k = e(0.06, 0.26, p) * (1 - e(0.78, 1, p));
    o.upR = 1.3 * k - 0.15 * Math.sin(Math.min(1, p / 0.12) * Math.PI) + Math.sin(p * Math.PI * 6.5) * 0.3 * k;
    o.upL = 0.15 * k; o.hz = -0.13 * k; o.bz = 0.05 * k;
  }).then(() => { o.upR = o.upL = o.hz = o.bz = 0; });
}

// Idle life. Rigged characters get all of theirs (breath, blinks, glances, fidgets) from the motion layer; games still
// call this every frame, and it puts back the two values they count on being reset. Code-built ones simply breathe.
export function breathe(g, t, phase = 0) {
  const u = g.userData;
  if (u.still || (typeof u.kind === 'string' && u.kind.startsWith('prop_'))) return;
  const b = u.body, h = u.head;
  if (b) b.scale.y = (b.userData.sy ?? (b.userData.sy = b.scale.y)) * (u.creature ? 1 : 1 + Math.sin(t * 2.2 + phase) * 0.025);
  if (h) h.rotation.z = u.creature ? 0 : Math.sin(t * 1.3 + phase) * 0.05;
}

// ---------- poke reactions live in react.js (varied, escalating, naps after 15 taps) ----------
export { poke, canPoke } from './react.js';
