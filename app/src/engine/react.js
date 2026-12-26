// Tap reactions: poking a character (that isn't the answer) or a bit of scenery makes it react.
// Each reaction is a small piece of acting: it gathers itself, does the thing, and settles, with the eyes and mouth
// leading and the arms a beat behind. They are chosen at random without repeating the last few and get sillier the
// more you tap (taps 1-5 small, 6-10 medium, 11-14 big). On the 15th tap the character gets sleepy: it yawns and naps
// for a while (taps then only make it stir), then wakes with a stretch.
// The tap count drains away if the child leaves it alone for a few seconds.
//
// Reactions write offsets into userData.pose, which the motion layer (creature.js) adds just before each render: the
// game's own position, rotation and scale are never touched, so a character can be poked while it is walking.
import * as T from '../three.js';
import { sfx } from './audio.js';
import { fx } from './fx.js';
import { setFace, talk, blink } from './faces.js';
import { enliven, newPose } from './creature.js';

const LIMIT = 15;          // taps before the nap
const NAP = 4.5;           // seconds asleep (3 taps wake it early)
const DRAIN = 6;           // seconds of no taps before the count starts dropping

// the animal's own call, if it has one: a sound, or [sound, how much higher or lower (1 = two semitones)]
const CALL = {
  pip: 'cheep', bear: 'mmm', bunny: 'squeak', cat: 'meow', frog: 'ribbit', elephant: 'trumpet', hedgehog: 'squeak',
  crab: 'tap', gull: 'gull', duck: 'quack', cow: 'moo', pig: 'oink', sheep: 'baa', hen: 'cluck', horse: 'neigh', chick: 'cheep',
  monkey: 'ooh',
  // nobody roars: the dinosaurs hum, each at its own pitch
  rex: 'mmm', trike: ['mmm', 1.5], stego: ['mmm', -1.5], longneck: ['ooh', -3], dinobaby: ['cheep', -1],
  penguin: ['squeak', -2], polarbear: ['mmm', -2.5], seal: ['bubble', -0.5], fox: ['squeak', -0.5], owl: ['ooh', -2],
};
const play = (n, ...a) => { const f = sfx[n]; if (f) { f(...a); return true; } return false; };
const call = (g, sec = 0.5) => { play(...[CALL[g.userData.kind]].flat()) || play('hello'); if (g.userData.face) talk(g.userData.face, sec); };

const _p = new T.Vector3();
function top(g, k = 1) { g.getWorldPosition(_p); const s = g.getWorldScale(new T.Vector3()).y; _p.y += (g.userData.height || 2.3) * s * k; return _p.clone(); }

// ---------- acting helpers ----------
// A curve through [time, value] keys, easing in and out of each one.
function curve(keys, p) {
  let i = 1;
  while (i < keys.length - 1 && p > keys[i][0]) i++;
  const [t0, a] = keys[i - 1], [t1, b] = keys[i];
  const q = Math.max(0, Math.min(1, (p - t0) / (t1 - t0 || 1)));
  return a + (b - a) * q * q * (3 - 2 * q);
}
const bell = (p, i = 0.25, o = 0.3) => curve([[0, 0], [i, 1], [1 - o, 1], [1, 0]], p);
const arc = (a, b, p) => { const q = (p - a) / (b - a); return q <= 0 || q >= 1 ? 0 : 4 * q * (1 - q); }; // a jump: up and down under gravity
const swing = (p, n) => Math.sin(p * Math.PI * 2 * n);
// Perform: tracks = { poseKey: keys | (p) => value }. Every offset is back at zero when it ends.
async function act(s, g, dur, tracks) {
  const o = g.userData.pose, ks = Object.keys(tracks);
  await s.anim(dur, (_, p) => { for (const k of ks) o[k] = typeof tracks[k] === 'function' ? tracks[k](p) : curve(tracks[k], p); });
  for (const k of ks) o[k] = 0;
}
function face(g, emo) { const f = g.userData.face; if (f) setFace(f, emo); }
function kick(g, x = 0, y = 3, z = 0) { g.userData.kick && g.userData.kick(new T.Vector3(x, y, z)); }
const side = () => (Math.random() < 0.5 ? -1 : 1);

// ---------- the reactions ----------
// each: (s, g, big) => Promise ; big is 0..1 (grows with the tap count)
const R = {
  // a happy jump: crouch, spring, arms up at the top, soft landing
  giggleHop: async (s, g, big) => {
    play('giggle'); face(g, 'joy');
    const H = 0.42 + big * 0.45;
    await act(s, g, 0.78 + big * 0.1, {
      k: [[0, 0], [0.18, -0.15], [0.3, 0.09], [0.52, 0.03], [0.7, 0.05], [0.79, -0.13], [0.9, 0.035], [1, 0]],
      y: (p) => arc(0.24, 0.74, p) * H,
      up: [[0, 0], [0.18, -0.12], [0.4, 1.0], [0.62, 0.8], [0.84, -0.08], [1, 0]],
      hx: [[0, 0], [0.18, 0.16], [0.4, -0.16], [0.8, 0.1], [1, 0]],
    });
    face(g, 'happy');
  },
  // winds up the other way, then a twirl
  spin: async (s, g, big) => {
    play('swoosh'); face(g, 'joy');
    const d = side(), n = big > 0.6 ? 2 : 1;
    await act(s, g, 0.95 + (n - 1) * 0.3, {
      ry: (p) => d * (p < 0.2 ? -0.4 * curve([[0, 0], [0.2, 1]], p) : -0.4 + (Math.PI * 2 * n + 0.4) * curve([[0.2, 0], [0.86, 1]], p)),
      k: [[0, 0], [0.2, -0.1], [0.42, 0.07], [0.78, 0.04], [0.88, -0.07], [1, 0]],
      y: (p) => arc(0.26, 0.82, p) * 0.16,
      up: [[0, 0], [0.2, -0.1], [0.5, 0.95], [0.8, 0.6], [1, 0]],
      hy: (p) => d * 0.35 * Math.sin(p * Math.PI),
    });
  },
  // jelly: a push that wobbles out
  wobble: async (s, g, big) => {
    face(g, 'surprise'); kick(g, 2.5 * side(), 0);
    const d = side();
    s.wait(0.28).then(() => { if (g.userData.poking) face(g, 'joy'); });
    await act(s, g, 0.95, {
      k: (p) => -0.13 * (1 + big * 0.4) * Math.cos(p * Math.PI * 5) * (1 - p) ** 2 * curve([[0, 0], [0.1, 1], [1, 1]], p),
      rz: (p) => d * 0.13 * swing(p, 2) * (1 - p) ** 1.5,
      hz: (p) => -d * 0.16 * swing(p - 0.06, 2) * (1 - p) ** 1.4 * curve([[0, 0], [0.12, 1], [1, 1]], p),
      up: [[0, 0], [0.2, 0.45], [0.55, 0.2], [1, 0]],
    });
  },
  // turns its face away, cheeks glowing, then a peek back
  shy: async (s, g) => {
    play('aww'); face(g, 'shy');
    const d = side();
    await act(s, g, 1.5, {
      hy: [[0, 0], [0.22, 0.5 * d], [0.55, 0.52 * d], [0.72, 0.16 * d], [0.86, 0.1 * d], [1, 0]],
      hx: [[0, 0], [0.22, 0.2], [0.55, 0.22], [0.75, 0.04], [1, 0]],
      hz: [[0, 0], [0.25, 0.14 * d], [0.6, 0.12 * d], [1, 0]],
      byaw: (p) => 0.09 * swing(p, 2) * bell(p),
      fwd: [[0, 0], [0.3, 0.7], [0.65, 0.7], [1, 0]],
      up: [[0, 0], [0.3, -0.12], [0.65, -0.12], [1, 0]],
    });
    face(g, 'happy');
  },
  // jumps out of its skin, then sees it's only you
  surprise: async (s, g, big) => {
    play('gasp'); face(g, 'surprise'); kick(g, 0, -4);
    await act(s, g, 0.62, {
      k: [[0, 0], [0.1, -0.1], [0.26, 0.13], [0.6, 0.04], [0.72, -0.1], [0.88, 0.03], [1, 0]],
      y: (p) => arc(0.12, 0.66, p) * (0.4 + big * 0.35),
      up: [[0, 0], [0.24, 1.15], [0.6, 0.9], [1, 0]],
      hx: [[0, 0], [0.25, -0.2], [1, 0]],
    });
    face(g, 'joy'); play('giggle');
    await act(s, g, 0.6, { bx: (p) => 0.05 * swing(p, 3) * bell(p), hx: (p) => -0.1 * bell(p) + 0.05 * swing(p, 3) * bell(p) });
  },
  dance: async (s, g) => {
    play('twinkle'); face(g, 'joy');
    const d = side();
    await act(s, g, 1.5, {
      rz: (p) => d * 0.1 * swing(p, 2) * bell(p, 0.15, 0.2),
      bz: (p) => -d * 0.07 * swing(p - 0.05, 2) * bell(p, 0.15, 0.2),
      hz: (p) => d * 0.16 * swing(p - 0.09, 2) * bell(p, 0.15, 0.2),
      y: (p) => 0.13 * Math.abs(swing(p, 2)) * bell(p, 0.12, 0.18),
      k: (p) => (0.05 * Math.abs(swing(p, 2)) - 0.06 * (1 - Math.abs(swing(p, 2))) ** 3) * bell(p, 0.12, 0.18),
      upL: (p) => (0.75 + 0.45 * swing(p - 0.07, 2) * d) * bell(p, 0.18, 0.24),
      upR: (p) => (0.75 - 0.45 * swing(p - 0.07, 2) * d) * bell(p, 0.18, 0.24),
    });
    face(g, 'happy');
  },
  wave: async (s, g) => {
    call(g); face(g, 'happy');
    await act(s, g, 1.3, {
      upR: (p) => curve([[0, 0], [0.1, -0.12], [0.28, 1.2], [0.78, 1.15], [1, 0]], p) + 0.27 * swing(p, 3.4) * bell(p, 0.32, 0.28),
      upL: [[0, 0], [0.3, 0.12], [0.8, 0.1], [1, 0]],
      hz: [[0, 0], [0.28, -0.15], [0.75, -0.13], [1, 0]],
      bz: [[0, 0], [0.3, 0.06], [0.75, 0.05], [1, 0]],
      k: [[0, 0], [0.12, -0.05], [0.3, 0.035], [0.8, 0.02], [1, 0]],
    });
  },
  tickle: async (s, g, big) => {
    play('giggle'); face(g, 'joy');
    const d = side();
    await act(s, g, 1.1, {
      bz: (p) => 0.12 * d * bell(p, 0.15, 0.35) + 0.035 * swing(p, 6) * bell(p),
      by: (p) => 0.015 * swing(p, 7) * bell(p),
      bk: (p) => (-0.05 + 0.022 * swing(p, 7) * (1 + big)) * bell(p, 0.12, 0.3),
      hz: (p) => -0.14 * d * bell(p, 0.2, 0.3), hx: (p) => (-0.12 + 0.05 * swing(p, 3.5)) * bell(p),
      fwd: (p) => 0.55 * bell(p, 0.15, 0.3), up: (p) => 0.12 * swing(p, 5) * bell(p),
    });
    face(g, 'happy');
  },
  // ah... ah... CHOO
  sneeze: async (s, g) => {
    face(g, 'yawn');
    s.wait(0.62).then(() => { if (g.userData.poking) { play('sneeze') || play('pop'); kick(g, 0, 1, 5); face(g, 'sleep'); } });
    s.wait(1.0).then(() => { if (g.userData.poking) face(g, 'surprise'); });
    await act(s, g, 1.45, {
      hx: [[0, 0], [0.16, -0.16], [0.22, -0.12], [0.4, -0.32], [0.47, 0.34], [0.6, 0.12], [0.72, -0.04], [1, 0]],
      bx: [[0, 0], [0.4, -0.1], [0.47, 0.24], [0.62, 0.02], [1, 0]],
      k: [[0, 0], [0.4, 0.07], [0.47, -0.13], [0.6, 0.03], [0.72, 0], [1, 0]],
      up: [[0, 0], [0.4, 0.5], [0.48, -0.1], [0.62, 0.25], [1, 0]],
    });
    if (g.userData.face) blink(g.userData.face, 2);
  },
  // teeters... and flops over, lies there laughing, rolls back up
  flop: async (s, g) => {
    face(g, 'surprise');
    const d = side();
    s.wait(0.5).then(() => { if (g.userData.poking) { play('land'); kick(g, -4 * d, 2); face(g, 'joy'); play('giggle'); } });
    await act(s, g, 1.75, {
      rz: [[0, 0], [0.12, -0.12 * d], [0.29, 1.12 * d], [0.35, 1.02 * d], [0.4, 1.08 * d], [0.66, 1.08 * d], [0.86, -0.1 * d], [0.94, 0.03 * d], [1, 0]],
      k: [[0, 0], [0.12, 0.04], [0.29, -0.08], [0.38, 0.02], [0.66, -0.05], [0.84, 0.05], [1, 0]],
      // the upper arm flails; the one it lands on tucks in under it
      [d > 0 ? 'upR' : 'upL']: (p) => curve([[0, 0], [0.2, 1.1], [0.32, 0.7], [0.6, 0.7], [0.86, 0.3], [1, 0]], p) + 0.12 * swing(p, 8) * bell(p, 0.4, 0.35),
      [d > 0 ? 'upL' : 'upR']: [[0, 0], [0.14, 0.9], [0.27, -0.2], [0.7, -0.2], [0.86, 0.3], [1, 0]],
      hz: [[0, 0], [0.2, -0.2 * d], [0.32, 0.12 * d], [0.6, 0], [0.8, -0.15 * d], [1, 0]],
    });
    face(g, 'happy');
  },
  // one ear, the other ear, a little shake of the head
  earWiggle: async (s, g) => {
    const d = side();
    for (let i = 0; i < 3; i++) s.wait(0.1 + i * 0.17).then(() => kick(g, (i % 2 ? -1 : 1) * 5 * d, 1.5));
    await act(s, g, 0.95, {
      hz: (p) => 0.16 * d * swing(p, 2) * bell(p, 0.15, 0.4),
      hy: (p) => 0.1 * d * swing(p - 0.1, 2) * bell(p, 0.2, 0.4),
      bk: [[0, 0], [0.2, -0.04], [0.5, 0.025], [1, 0]],
    });
  },
  sing: async (s, g) => {
    call(g, 1.1); face(g, 'happy');
    const d = side();
    await act(s, g, 1.4, {
      hz: (p) => 0.15 * d * swing(p, 1.5) * bell(p, 0.15, 0.25),
      hx: (p) => -0.14 * bell(p, 0.2, 0.3),
      bz: (p) => 0.05 * d * swing(p - 0.06, 1.5) * bell(p, 0.15, 0.25),
      bk: (p) => 0.03 * Math.abs(swing(p, 1.5)) * bell(p),
      up: (p) => 0.35 * bell(p, 0.25, 0.3),
    });
  },
  // leans right in for a good look at you
  peer: async (s, g) => {
    play('mmm'); face(g, 'surprise');
    s.wait(0.75).then(() => { if (g.userData.poking) face(g, 'joy'); });
    await act(s, g, 1.35, {
      bx: [[0, 0], [0.12, -0.05], [0.36, 0.2], [0.6, 0.2], [0.82, -0.02], [1, 0]],
      hx: [[0, 0], [0.12, 0.05], [0.36, -0.22], [0.6, -0.2], [1, 0]],
      hz: [[0, 0], [0.36, 0], [0.5, 0.18], [0.66, 0.16], [0.9, 0], [1, 0]],
      fwd: [[0, 0], [0.36, -0.35], [0.62, -0.3], [1, 0]],
    });
    face(g, 'happy');
  },
  trampoline: async (s, g, big) => {
    play('bloop'); face(g, 'joy');
    for (let i = 0; i < 3; i++) {
      const H = 0.24 + i * 0.13 + big * 0.12;
      await act(s, g, 0.4 + i * 0.05, {
        y: (p) => arc(0.16, 0.96, p) * H,
        k: [[0, i ? -0.1 : 0], [0.14, -0.13], [0.32, 0.07], [0.85, 0.05], [1, i < 2 ? -0.1 : 0]],
        up: [[0, 0.2], [0.45, 0.95], [1, 0.2]],
        ry: (p) => (i === 2 ? 0 : 0.12 * (i ? -1 : 1) * Math.sin(p * Math.PI)),
      });
    }
    await act(s, g, 0.36, { k: [[0, 0], [0.25, -0.1], [0.65, 0.03], [1, 0]], up: [[0, 0.2], [1, 0]] });
    face(g, 'happy');
  },
  // hides its eyes, waits... boo!
  peekaboo: async (s, g) => {
    face(g, 'sleep');
    s.wait(0.86).then(() => { if (g.userData.poking) { face(g, 'joy'); play('pop'); } });
    await act(s, g, 1.6, {
      upL: [[0, 0], [0.22, 1.35], [0.48, 1.38], [0.6, 1.1], [0.8, 0.95], [1, 0]],
      upR: [[0, 0], [0.22, 1.35], [0.48, 1.38], [0.6, 1.1], [0.8, 0.95], [1, 0]],
      hx: [[0, 0], [0.22, 0.26], [0.5, 0.28], [0.6, -0.16], [0.8, -0.1], [1, 0]],
      bk: [[0, 0], [0.24, -0.07], [0.5, -0.09], [0.6, 0.07], [0.74, -0.02], [1, 0]],
      y: (p) => arc(0.53, 0.76, p) * 0.2,
    });
    face(g, 'happy');
  },
};
const SMALL = ['giggleHop', 'wobble', 'wave', 'sing', 'shy', 'earWiggle', 'peer'];
const MED = ['spin', 'tickle', 'dance', 'surprise', 'peekaboo', 'sneeze', 'giggleHop', 'peer'];
const NO_FLOP = new Set(['elephant', 'crab', 'hedgehog']); // too wide to lie on their sides
const BIG = ['flop', 'trampoline', 'spin', 'dance', 'surprise', 'sneeze'];

// ---------- the nap ----------
async function nap(s, g) {
  const u = g.userData, o = u.pose;
  u.napping = true;
  play('yawn'); face(g, 'yawn');
  await act(s, g, 1.5, {
    up: [[0, 0], [0.45, 1.25], [0.65, 1.2], [1, 0]], hx: [[0, 0], [0.4, -0.3], [0.65, -0.28], [1, 0]],
    bk: [[0, 0], [0.45, 0.08], [0.68, 0.07], [1, 0]],
  });
  // the head sinks, catches itself once, and goes
  face(g, 'sleepy');
  await s.anim(1.0, (_, p) => { o.hx = curve([[0, 0], [0.4, 0.2], [0.52, 0.02], [1, 0.27]], p); o.hz = curve([[0, 0], [1, 0.14]], p); o.bk = curve([[0, 0], [1, -0.05]], p); });
  face(g, 'sleep');
  u.napUntil = performance.now() + NAP * 1000;
  let zz = 0;
  while (performance.now() < u.napUntil && g.parent && !s.dead) {
    // slow breaths: in... and out
    await s.anim(1.7, (_, p) => { const e = Math.sin(p * Math.PI) ** 2; o.bk = -0.05 + 0.055 * e; o.hx = 0.27 - 0.05 * e; });
    if (++zz % 2) fx.float(top(g), 'z', { color: '#7b8cff', size: 5 });
  }
  face(g, 'surprise'); play('twinkle');
  await s.anim(0.3, (_, p) => { const e = 1 - p * p * (3 - 2 * p); o.hx = 0.27 * e; o.hz = 0.14 * e; o.bk = -0.05 * e; });
  o.hx = o.hz = o.bk = 0;
  face(g, 'happy');
  await act(s, g, 0.95, { up: [[0, 0], [0.4, 1.4], [0.6, 1.35], [1, 0]], bk: [[0, 0], [0.4, 0.1], [0.62, 0.08], [0.82, -0.04], [1, 0]], hx: [[0, 0], [0.42, -0.2], [1, 0]] });
  u.taps = 0;
}

// ---------- public ----------
export function canPoke(g) {
  const u = g && g.userData;
  // only living characters: props (tables, rugs, platforms, buckets...) never breathe, sway or react
  if (!u || u.still || (typeof u.kind === 'string' && u.kind.startsWith('prop_'))) return false;
  return !!(u.creature || (u.kind && CALL[u.kind]));
}

export async function poke(s, g) {
  const u = g.userData;
  enliven(g); // (gives code-built characters a pose too)
  const now = performance.now() / 1000;
  // drain the counter if left alone for a while
  if (u.lastTap && now - u.lastTap > DRAIN) u.taps = Math.max(0, (u.taps || 0) - Math.floor((now - u.lastTap) / 1.5));
  u.lastTap = now;
  if (u.napping) {
    // asleep: it stirs; three taps wake it up early with a stretch
    u.wakeTaps = (u.wakeTaps || 0) + 1;
    if (u.wakeTaps >= 3) { u.napUntil = 0; u.wakeTaps = 0; return; }
    play('snore') || play('mmm');
    kick(g, 2, 1);
    return;
  }
  if (u.poking) {
    // mid-reaction: still answer the tap instantly (a soft sound, a blink, a jiggle of the floppy bits)
    play('pup');
    kick(g, (Math.random() - 0.5) * 5, 2);
    if (u.face) blink(u.face);
    u.taps = (u.taps || 0) + 0.5; // fast tapping still tires it out eventually
    return;
  }
  u.poking = true;
  u.taps = (u.taps || 0) + 1;
  // whatever face the game gave this character (e.g. 'sad' in the Feelings game) comes back afterwards
  const prevEmo = u.face?.userData?.emotion;
  try {
    if (u.taps >= LIMIT) { u.wakeTaps = 0; await nap(s, g); return; }
    const pool = u.taps <= 5 ? SMALL : u.taps <= 10 ? MED : BIG;
    const recent = u.recent || (u.recent = []);
    const opts = pool.filter((k) => !recent.includes(k) && !(k === 'flop' && NO_FLOP.has(u.kind)));
    const pick = opts[(Math.random() * opts.length) | 0] || pool[0];
    recent.push(pick); if (recent.length > 3) recent.shift();
    const big = Math.min(1, (u.taps - 1) / (LIMIT - 2));
    // the character's own voice on a good share of the quiet ones
    if (Math.random() < 0.5 && ['wobble', 'earWiggle'].includes(pick)) s.wait(0.12).then(() => call(g));
    await R[pick](s, g, big);
  } catch (e) { console.warn('poke', e); }
  finally {
    Object.assign(u.pose, newPose());
    if (u.face && prevEmo) setFace(u.face, prevEmo);
    u.napping = false;
    u.poking = false;
  }
}

// ---------- scenery: trees, flowers, clouds, sun, barn, palm... ----------
// Any top-level piece of scenery under `root` that the tap ray hits gives a springy nod: it dips, stretches and settles.
const ray = new T.Raycaster();
export function pokeScenery(s, root, camera, x, y) {
  if (!root) return false;
  const nx = (x / innerWidth) * 2 - 1, ny = -(y / innerHeight) * 2 + 1;
  ray.setFromCamera({ x: nx, y: ny }, camera);
  const hits = ray.intersectObjects(root.children, true);
  for (const h of hits) {
    if (h.object.userData.outline) continue;
    let o = h.object;
    while (o.parent && o.parent !== root) o = o.parent;
    if (o.parent !== root) continue;
    const r = new T.Box3().setFromObject(o).getSize(new T.Vector3()).length();
    if (r > 14 || o.userData.noPoke) continue; // ground, sea, hills
    boing(s, o);
    return true;
  }
  return false;
}
async function boing(s, o) {
  const u = o.userData;
  if (u.boinging) return;
  u.boinging = true;
  u.sTaps = (u.sTaps || 0) + 1;
  const sc = o.scale.clone(), rz = o.rotation.z, ry = o.rotation.y;
  const kind = u.cloud ? 'cloud' : u.flower ? 'flower' : 'thing', d = side();
  const tired = u.sTaps > LIMIT;
  if (!tired) play(kind === 'cloud' ? 'puff' : kind === 'flower' ? 'twinkle' : 'rustle') || play('bloop');
  const amp = tired ? 0.25 : 1;
  await s.anim(0.8, (_, p) => {
    const k = 1 + curve([[0, 0], [0.16, -0.12], [0.38, 0.09], [0.6, -0.035], [0.8, 0.012], [1, 0]], p) * amp;
    o.scale.set(sc.x / Math.sqrt(k), sc.y * k, sc.z / Math.sqrt(k));
    o.rotation.z = rz + d * curve([[0, 0], [0.2, 0.07], [0.45, -0.05], [0.7, 0.02], [1, 0]], p) * amp;
    if (kind === 'flower') o.rotation.y = ry + curve([[0, 0], [0.14, -0.25], [0.85, Math.PI * 2], [1, Math.PI * 2]], p);
  });
  o.scale.copy(sc); o.rotation.z = rz; o.rotation.y = ry;
  if (u.sTaps > LIMIT) setTimeout(() => (u.sTaps = 0), NAP * 1000);
  u.boinging = false;
}
