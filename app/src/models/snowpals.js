// The Snow Island friends: penguin, polarbear, seal, fox, owl. Their bodies are Blender models
// (tools/blender/creatures/<kind>.py); this file is how they behave: gait, idle habits, the seal's belly-hop, and sleep.
//
//   g.userData.sleep(true)         lies down and falls asleep (about 1.5 s); sleep(false) wakes it (about 1 s)
//   g.userData.sleep(true, true)   already asleep, for a scene that opens that way
//   g.userData.asleep              true from the moment it starts to lie down
// Sleep is part of the visual layer: position, rotation and scale stay the game's, and the lowest point of the body
// rests on y = 0 all the way down. A poke while asleep only makes it stir (react.js); the game decides when it wakes.
import * as T from '../three.js';
import { addCast, save, turn } from '../engine/creature.js';
import { setFace } from '../engine/faces.js';

export const SNOWPALS = ['penguin', 'polarbear', 'seal', 'fox', 'owl'];

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hold = (p, i, o) => smooth(0, i, p) * (1 - smooth(1 - o, 1, p));
const wave = (p, n) => Math.sin(p * TAU * n);

// ---------- sleeping poses ----------
// bone: [turn x, y, z in degrees about its parent's axes, then move x, y, z], added to the rest pose.
// floor: how far to lift the body at each tenth of the way down so its lowest point just rests on the ground
// (measured from the skinned model; measure again after changing a model or a pose).
const SLEEP = {
  penguin: { pose: { body: [82, 0, 0, 0, 0.2, -0.5], head: [-66, 0, 12, 0, 0.02, -0.06], wingL: [0, 0, -14], wingR: [0, 0, 14], legL: [30, 0, 0], legR: [30, 0, 0], beak: [] }, floor: [0, 0.023, 0.09, 0.16, 0.192, 0.183, 0.129, 0.173, 0.184, 0.181, 0.177] },
  polarbear: { pose: { body: [84, 0, 0, 0, 0.2, -0.75], head: [-78, 14, 12, 0, -0.08, 0], armL: [-150, 0, 26, 0, 0.1, 0.1], armR: [-150, 0, -26, 0, 0.1, 0.1], legL: [-40, 0, -50], legR: [-40, 0, 50] }, floor: [0, 0, 0.027, 0.058, 0.078, 0.087, 0.088, 0.088, 0.087, 0.088, 0.089] },
  seal: { pose: { body: [0, 0, 5], head: [16, 20, 14, 0, -0.37, 0.1], rump: [0, 16, 0], tail1: [10, 20, 0], armL: [0, 0, -5], armR: [0, 0, -5] }, floor: [0, 0, 0.001, 0.007, 0.013, 0.019, 0.023, 0.025, 0.025, 0.025, 0.024] },
  fox: { pose: { body: [84, 0, 0, 0, 0.2, -0.65], head: [-78, 14, 12, 0, -0.06, 0], armL: [-150, 0, 26, 0, 0.08, 0.1], armR: [-150, 0, -26, 0, 0.08, 0.1], legL: [-40, 0, -50], legR: [-40, 0, 50], tail1: [0, -50, 0], tail2: [], tail3: [], tail4: [] }, floor: [0, 0, 0.006, 0.023, 0.029, 0.028, 0.013, 0, 0, 0, 0] },
  owl: { pose: { body: [5, 0, 0, 0, -0.15, 0], head: [20, 26, 13, 0, -0.17, 0.03], legL: [0, 0, 0, 0, 0.14, 0.08], legR: [0, 0, 0, 0, 0.14, 0.08], wingL: [0, 8, 0], wingR: [0, -8, 0] }, floor: [0, 0.003, 0.013, 0.023, 0.032, 0.04, 0.046, 0.049, 0.048, 0.048, 0.048] },
};
const DOWN = 1.5, UP = 1.0;
// when each part moves, as a share of the way down: the body leads, the head sinks last
const WHEN = { body: [0, 0.78], head: [0.2, 1], beak: [0, 0.4] }, LIMB = [0.05, 0.8];

const _e = new T.Euler(), _q = new T.Quaternion(), _v = new T.Vector3();
const RAD = Math.PI / 180;

function setup(g) {
  const u = g.userData, S = SLEEP[u.kind], b = u.bones;
  // every bone the motion layer moves gets a place to be when asleep; tails and ears only if the pose names them
  const goals = [];
  for (const [name, o] of Object.entries(b)) {
    const p = S.pose[name];
    if (name === 'root' || (!p && /^(tail|ear)/.test(name))) continue;
    const [x = 0, y = 0, z = 0, dx = 0, dy = 0, dz = 0] = p || [];
    goals.push({
      o, when: WHEN[name] || LIMB, body: name === 'body',
      q: new T.Quaternion().setFromEuler(_e.set(x * RAD, y * RAD, z * RAD, 'YXZ')).multiply(o.quaternion),
      p: o.position.clone().add(_v.set(dx, dy, dz)),
    });
  }
  const legs = [b.legL, b.legR].filter(Boolean);
  for (const L of legs) { L.userData.p0 = L.position.clone(); L.userData.x0 = L.position.x + b.body.position.x; }
  u.nap = { at: 0, goals, legs, body0: b.body.position.clone(), was: 'happy', stir: 0, tap: 0 };
  u.asleep = false;
  u.sleep = (on = true, atOnce = false) => {
    const n = u.nap;
    on = !!on;
    if (on !== u.asleep) {
      u.asleep = on;
      if (on) { const now = u.face.userData.emotion; n.was = /^sleep|yawn/.test(now) ? 'happy' : now; n.tap = u.lastTap || 0; }
      else { u.napping = false; u.wakeTaps = 0; }
      setFace(u.face, atOnce ? (on ? 'sleep' : n.was) : on ? 'sleepy' : 'yawn');
    }
    if (atOnce) n.at = on ? 1 : 0;
    return on ? DOWN : UP; // seconds it takes
  };
}

function asleep(g, m, now) {
  const u = g.userData, n = u.nap, face = u.face, b = u.bones;
  if (!u.asleep && n.at === 0) return;
  const before = n.at;
  n.at = clamp(n.at + (u.asleep ? now.dt / DOWN : -now.dt / UP), 0, 1);
  const s = n.at;
  // the eyes: heavy, then shut; on waking a yawn, then whatever it felt before
  if (u.asleep) {
    u.napping = true; m.nextAct = 4;
    if (s > 0.55 && face.userData.emotion !== 'sleep') setFace(face, 'sleep');
    if ((u.lastTap || 0) !== n.tap) { n.tap = u.lastTap; n.stir = 1; }
  } else if (before > 0.35 && s <= 0.35) setFace(face, n.was);
  n.stir = Math.max(0, n.stir - now.dt / 0.7);

  const floor = SLEEP[u.kind].floor || [0, 0], f = s * (floor.length - 1), i = Math.min(floor.length - 2, f | 0);
  const lift = floor[i] + (floor[i + 1] - floor[i]) * (f - i);
  const deep = smooth(0.5, 1, s), breath = Math.sin(now.t * 1.7 + m.ph) * deep, stir = Math.sin(n.stir * Math.PI * 3) * n.stir;
  for (const { o, when, body, q, p } of n.goals) {
    const k = smooth(when[0], when[1], s);
    if (!k) continue;
    save(o);
    o.quaternion.slerp(q, k); o.position.lerp(p, k);
    if (!body) continue;
    // long slow breaths lift the back; the belly stays on the ground
    o.scale.lerp(_v.set(1, 1, 1), k);
    const swell = 0.022 * breath + 0.02 * stir;
    if (u.kind === 'owl' || u.kind === 'seal') o.scale.y *= 1 + swell;
    else { o.scale.z *= 1 + swell; o.position.y += 0.4 * Math.abs(swell); }
  }
  b.body.position.y += lift;
  if (deep) { save(b.head); turn(b.head, -0.02 * breath, 0, 0.05 * stir); }
  m.swish = 1 - 0.85 * smooth(0, 0.6, s);
  if (s === 0) m.swish = 1;
}

// ---------- wings that open ----------
// Folded, a wing lies flat to the side. As it lifts it turns about its own length, so what opens toward her is the
// broad pale inside of the wing, not its edge.
function wings(g) {
  const w = g.userData.wings;
  for (let i = 0; i < 2; i++) {
    const a = w[i];
    _q.copy(a.userData.q0).invert().multiply(a.quaternion);
    const up = Math.atan2(_q.z, _q.w) * 2 * (i ? -1 : 1), open = 1.05 * smooth(0.12, 1.1, up - TAU * Math.round(up / TAU));
    if (open > 0.01) { save(a); a.quaternion.multiply(_q.setFromEuler(_e.set(0, i ? -open : open, 0))); }
  }
}

// ---------- feet ----------
// A leg swings from the hip in one piece, so at the ends of a stride its toe or heel would dip into the snow. Lift the
// leg just enough that the sole's lowest edge rests on it.
const SOLE = { penguin: [-0.06, 0.48], owl: [-0.02, 0.46], polarbear: [-0.12, 0.56], fox: [-0.08, 0.47] }; // heel and toe (z)
function feet(g) {
  const u = g.userData, B = u.body, z = SOLE[u.kind];
  if (u.nap.at > 0) return;
  for (const L of u.nap.legs) {
    let low = 0;
    for (const at of L.userData.sole || (L.userData.sole = z.map((d) => new T.Vector3(L.userData.x0, 0, d).sub(u.nap.body0).sub(L.userData.p0).applyQuaternion(L.userData.q0.clone().invert())))) {
      low = Math.min(low, _v.copy(at).applyQuaternion(L.quaternion).add(L.position).multiply(B.scale).applyQuaternion(B.quaternion).y + B.position.y);
    }
    if (low < 0) { save(L); L.position.y -= low / B.scale.y; }
  }
}

// ---------- the seal: flat flippers and a belly-hop ----------
const TOUCH = [[0, 0, 0.62], [0.42, 0, 0.1], [-0.42, 0, 0.1]].map((p) => new T.Vector3(...p));
function seal(g, m, now) {
  const u = g.userData, b = u.bones, { P, w, breath } = now;
  // the hump: tail drawn up under it on the ground, thrown out behind in the air
  const q = m.phase / TAU - Math.floor(m.phase / TAU);
  const hump = q < 0.36 ? Math.sin((q / 0.36) * Math.PI) : -0.7 * Math.sin(((q - 0.36) / 0.64) * Math.PI);
  const banana = m.banana || 0; m.banana = 0;
  save(b.rump);
  const curl = 0.3 * hump * w + 0.42 * banana + 0.012 * breath + (P.bk > 0 ? P.bk : 0);
  turn(b.rump, Math.max(0, curl), 0.1 * Math.sin(m.phase * 0.5) * w, 0);
  save(b.tail1); turn(b.tail1, 0.35 * hump * w + 0.35 * banana, 0, 0);
  // however it leans, nothing goes under the ice
  const B = b.body;
  let low = 1;
  for (const p of TOUCH) low = Math.min(low, _v.copy(p).multiply(B.scale).applyQuaternion(B.quaternion).y);
  _v.set(0, 0.02, -0.8).applyQuaternion(B.quaternion); low = Math.min(low, _v.y + 0.5 * Math.sin(Math.max(0, curl)));
  if (B.position.y + low < B._pose0.p.y) B.position.y = B._pose0.p.y - low;
  // front flippers lie where they are while the chest moves over them; they lift when it waves, hops or is carried
  for (let i = 0; i < 2; i++) {
    const a = u.arms[i], s = i ? 1 : -1;
    save(a);
    const up = Math.max(0, P.up + (i ? P.upR : P.upL)) + 0.5 * m.air + w * 0.35 * Math.max(0, -hump) + P.fwd * 0.15;
    const free = Math.min(1, up * 4 + w + m.air);
    a.position.copy(a._pose0.p); a.quaternion.copy(a._pose0.q); a.scale.copy(a._pose0.s);
    if (free < 1) {
      const S = B._pose0;
      _q.copy(B.quaternion).invert();
      _v.copy(a.position).multiply(S.s).applyQuaternion(S.q).add(S.p).sub(B.position).applyQuaternion(_q).divide(B.scale);
      a.position.lerp(_v, 1 - free);
      _qb.copy(_q).multiply(S.q).multiply(a.quaternion);
      a.quaternion.slerp(_qb, 1 - free);
    }
    if (up > 0) turn(a, 0, -s * 0.25 * up, s * up);
  }
}
const _qb = new T.Quaternion();

// ---------- habits of their own ----------
// [seconds, (p 0..1, pose, side, motion, userData)], as in creature.js
const ACTS = {
  // stands tall, beak to the sky, flippers fluttering
  penguinProud: [1.9, (p, o) => { const e = hold(p, 0.25, 0.3); o.hx -= 0.34 * e; o.bk += 0.05 * e; o.up += (0.62 + 0.3 * wave(p, 6)) * e; o.beak += 0.6 * hold(p, 0.4, 0.4); }],
  // looks down at its own feet and lifts one
  penguinFeet: [2.0, (p, o, s) => { const e = hold(p, 0.25, 0.25); o.bx += 0.13 * e; o.hx += 0.32 * e; o.hz += 0.1 * s * e; o.up += 0.25 * e; o.leg += 0.3 * Math.max(0, wave(p, 3)) * e; }],
  // the head goes right round to one side, stops, and comes back the other way
  owlTurn: [3.0, (p, o, s) => { const a = smooth(0.04, 0.22, p) * (1 - smooth(0.42, 0.64, p)), c = smooth(0.42, 0.64, p) * (1 - smooth(0.82, 1, p)); o.hy += s * (1.15 * a - 0.85 * c); o.hz += s * 0.1 * (a - c); }],
  // puffs every feather out, shakes, and settles
  owlRuffle: [1.5, (p, o) => { const e = hold(p, 0.3, 0.35); o.bk -= 0.05 * e; o.up += 0.3 * e; o.byaw += 0.1 * wave(p, 5) * e; o.hy -= 0.08 * wave(p - 0.05, 5) * e; o.hx += 0.08 * e; }],
  // nose high, tasting the wind from side to side
  bearNose: [2.8, (p, o, s) => { const e = hold(p, 0.22, 0.25); o.hx += (-0.3 + 0.035 * wave(p, 7)) * e; o.hy += 0.38 * s * Math.sin(p * TAU) * e; o.bk += 0.02 * e; }],
  // rubs its back on nothing at all
  bearScratch: [2.2, (p, o, s) => { const e = hold(p, 0.2, 0.3); o.bz += 0.06 * wave(p, 3) * e; o.byaw += 0.1 * wave(p - 0.06, 3) * e; o.by -= 0.025 * (1 - Math.cos(p * TAU * 3)) * e; o.hz += 0.12 * s * e; o.up += 0.2 * e; }],
  // head and tail both up, like a banana
  sealBanana: [2.4, (p, o, s, m) => { const e = hold(p, 0.3, 0.3); o.hx -= 0.3 * e; o.bx -= 0.1 * e; m.banana = e; }],
  // slaps the ice with its flippers
  sealSlap: [1.5, (p, o, s) => { const e = hold(p, 0.15, 0.2); o.upL += 0.5 * Math.max(0, wave(p, 3)) * e; o.upR += 0.5 * Math.max(0, wave(p, 3)) * e; o.hx -= 0.1 * e; }],
  // hears something: head cocked, one ear twitching
  foxListen: [2.2, (p, o, s, m, u) => { const e = hold(p, 0.12, 0.2); o.hz += 0.24 * s * e; o.hy += 0.22 * s * e; o.hx -= 0.06 * e; if (!m.flicked && p > 0.35) { m.flicked = 1; u.kick(_v.set(1.6 * s, 0.6, -1.2)); } }],
  // chest down, bottom wiggling, and up again: come and play
  foxBow: [2.0, (p, o) => { const e = hold(p, 0.25, 0.22); o.bx += 0.2 * e; o.hx -= 0.24 * e; o.by -= 0.03 * e; o.fwd += 0.7 * e; o.byaw += 0.09 * wave(p, 5) * e; }],
};

const CASTS = {
  penguin: { gait: 'waddle', tempo: 1.05, stride: 0.95, acts: ['penguinProud', 'penguinFeet', 'preen', 'wings', 'tilt'] },
  polarbear: { gait: 'walk', tempo: 0.74, stride: 1.8, acts: ['bearNose', 'bearScratch', 'rock', 'stretch', 'lookUp'] },
  seal: { gait: 'hop', tempo: 0.95, stride: 1.15, swish: 0.1, acts: ['sealBanana', 'sealSlap', 'sniff', 'tilt', 'lookUp'] },
  fox: { gait: 'walk', tempo: 1.1, stride: 1.5, swish: 0.2, acts: ['foxListen', 'foxBow', 'swish', 'sniff', 'earFlick'] },
  owl: { gait: 'waddle', tempo: 0.8, stride: 0.85, acts: ['owlTurn', 'owlRuffle', 'tilt', 'wings', 'owlTurn'] },
};
const GAPE = { penguin: 0.55, owl: 0.85 };
const EXTRA = { penguin: (g) => { wings(g); feet(g); }, owl: (g) => { wings(g); feet(g); }, polarbear: feet, fox: feet, seal };
for (const k of SNOWPALS) addCast(k, { who: CASTS[k], gape: GAPE[k], acts: ACTS, setup, after: (g, m, now) => { EXTRA[k]?.(g, m, now); asleep(g, m, now); } });
