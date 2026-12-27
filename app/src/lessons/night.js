// Goodnight animals (Snow Island). Design: docs/design/ISLANDS.md, section 10. Topics: Animal Homes, Nocturnal Animals,
// Polar Animals. A snowy hollow at night. Her finger is the torch: a warm pool of light that is always exactly under it.
// Two eyes shine behind a snowdrift; when the light finds them the animal hops out, yawning. She carries it (it stays
// lit) to its own home, it snuggles in and falls asleep, and the lamp over its door comes on and stays on.
//   Level 1: one animal, one home glowing.   Level 2: two or three homes glow, she picks the right one.
//   Level 3: who is awake? Sleepy ones go to bed, wide-awake ones (owl, fox, hedgehog) are tapped and run off to play.
// How it is built:
//   night-light.js  the torch and the lamps (extra lines in the toon materials, no real lights)
//   night-world.js  the snow, the ledge, the sky, and the camera that frames all of it
//   night-cast.js   the animals: shining eyes, sleep       night-pond.js  the frozen pond where the awake ones play
//   night-sound.js  yawns and tiny snores
// Touch is handled here, straight from the pointer, because the light has to answer in the same frame and never stop
// answering: it works during every hop, every payoff and in the finale. One finger, four things it can do:
//   sweep = move the light (and find)   press an animal and move = carry it   sweep onto a found animal and wait = pick
//   it up without lifting   tap = the light goes there, and a found animal hops one hop toward it
import * as T from '../three.js';
import { Lesson } from '../engine/lesson.js';
import { camera, project, screenRadius, screenToPlaneZ, setCamera } from '../engine/stage.js';
import { sfx } from '../engine/audio.js';
import { fx } from '../engine/fx.js';
import { setFace } from '../engine/actors.js';
import { glow } from '../engine/scenery.js';
import { propModel } from '../engine/prop-models.js';
import { snowHome } from '../models/snowhomes.js';
import { makeLight, night } from './night-light.js';
import { makeWorld, frame, ground, PLACES, SPOTS, DRIFT, CARRY_Z } from './night-world.js';
import { makeFriend, castUpdate, castLayer, castClear, SIZE, NAME } from './night-cast.js';
import { makePond } from './night-pond.js';
import { nsfx } from './night-sound.js';

// homes: front left, front right, ledge left, ledge middle, ledge right
// rounds: who hides where ([kind, spot]) and which homes glow (Level 1: just its own)
const PLAN = [
  { homes: ['seal', 'fox', 'penguin', 'bear', 'bunny'],
    rounds: [{ who: [['fox', 0]] }, { who: [['seal', 1]] }, { who: [['penguin', 2]] }, { who: [['bunny', 0]] }, { who: [['bear', 1]] }] },
  { homes: ['seal', 'bunny', 'penguin', 'owl', 'bear'],
    rounds: [{ who: [['bunny', 0]], homes: ['bunny', 'seal'] }, { who: [['penguin', 1]], homes: ['penguin', 'owl'] }, { who: [['seal', 2]], homes: ['seal', 'owl', 'bear'] },
      { who: [['bear', 0]], homes: ['owl', 'bear'] }, { who: [['owl', 1]], homes: ['penguin', 'owl', 'bear'] }] },
  { homes: ['seal', null, 'penguin', 'bunny', 'bear'],
    rounds: [{ who: [['owl', 0]] }, { who: [['penguin', 0], ['fox', 1]] }, { who: [['bunny', 2]] }, { who: [['hedgehog', 0], ['seal', 1]] }, { who: [['bear', 2]] }] },
];
const AWAKE = new Set(['owl', 'fox', 'hedgehog']);
const HOME = { penguin: [1.8, 2.5], fox: [1.8, 2.55], bear: [1.9, 2.7], seal: [1.75, 2.15], bunny: [1.95, 2.6], owl: [1.7, 3.45] }; // half width, height
const MID = 0.72;                       // the middle of an animal above its feet
const V = (x, y, z) => new T.Vector3(x, y, z);
const io = (p) => (p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2);
const _a = new T.Vector3(), _b = new T.Vector3();

export default class NightLesson extends Lesson {
  get totalRounds() { return 5; }
  get plan() { return PLAN[this.level]; }

  build() {
    this.quietEnding = true; this.finaleRain = false;
    this.meadow.visible = false; this.pip.visible = false;    // the night has its own place, and Pip is long in bed
    this.world = makeWorld(this.root, this.level); this.offs.push(this.world.off);
    this.light = makeLight(this.root); this.torch = this.light.torch;
    this.offs.push(castLayer(), castClear);
    this.homes = [];
    this.plan.homes.forEach((who, i) => {
      const [x, y, z, ry] = PLACES[i];
      if (!who) { this.pond = makePond(this.root, V(x, y, z + 0.35), this.light); return; }
      const g = night(snowHome(who)); g.position.set(x, y, z); g.rotation.y = ry; this.root.add(g); g.updateMatrixWorld(true);
      const h = { who, g, x, y, z, lampK: 0, busy: null, glow: 0, near: 0,
        inside: g.localToWorld(g.userData.inside.clone()), door: g.localToWorld(V(0, who === 'owl' ? 1.35 : 0.85, 1.0)), way: g.localToWorld(V(0, (who === 'seal' ? 1.35 : who === 'owl' ? 1.0 : 0.3), who === 'seal' ? 1.5 : 2.0)) };
      // its owner's face on a little board beside the door
      // (Level 1 has one home glowing and needs no boards)
      const sign = this.level > 0 && propModel('prop_night_sign_' + who, { size: 0.95 });
      if (sign) { night(sign); sign.traverse((o) => { o.castShadow = false; }); const q = g.localToWorld(V(i === 0 ? 1.55 : -1.55, 0, 1.35)); q.y = y + ground(q.x, q.z) * (y ? 0 : 1); sign.position.copy(q); sign.rotation.y = ry; this.root.add(sign); h.sign = sign; }
      h.pool = this.light.pool({ p: g.localToWorld(V(0, who === 'owl' ? 1.6 : 1.0, who === 'seal' ? 0.2 : 0.7)), r: 1.9, col: 0xffb868 });
      h.hearth = glow(0xff9d4a, who === 'owl' ? 1.9 : 2.3, 0); h.hearth.position.copy(g.localToWorld(V(0, who === 'owl' ? 1.35 : who === 'seal' ? 1.0 : 0.75, who === 'seal' ? -0.75 : -0.3))); this.root.add(h.hearth);
      this.homes.push(h);
    });
    const kinds = this.plan.rounds.flatMap((r) => r.who.map((w) => w[0]));
    const slots = [0, 1, 2].map(() => this.light.pool({ r: 1.5, col: 0xffd9ae }));
    this.slots = slots;
    this.friends = kinds.map((k) => { const f = makeFriend(k, this.level === 2 && AWAKE.has(k)); f.g.visible = false; f.g.position.y = -3; this.root.add(f.g); return f; });
    this.acts = [];          // the animals of this round that are not settled yet
    this.shown = {};         // which moves she has been shown
    this.finger = null; this.hold = null; this.bedded = 0;
    this.wire();
    this.look();
    // the light is already on, resting on the snow, before she touches anything
    const p = project(V(this.plan.rounds[0].who[0][1] === 0 ? 1.5 : -1.5, 0.2, 2.6));
    this.torch.to(p.x, p.y); this.torch.want = 1;
  }

  // ---------- the camera ----------
  // the whole village and every hiding place, all evening long: nothing half off the picture, no camera to wait for
  view() {
    const pts = [];
    for (const { x, z } of SPOTS) pts.push(V(x - 0.9, 0, 3.15), V(x + 0.9, 0, 3.15), V(x, 1.75, z - 0.4));
    for (const h of this.homes) { const [w, t] = HOME[h.who]; pts.push(V(h.x - w, h.y, h.z + 1.3), V(h.x + w, h.y, h.z + 1.3), V(h.x - w * 0.8, h.y + t, h.z), V(h.x + w * 0.8, h.y + t, h.z)); }
    if (this.pond) { const q = this.pond.at; pts.push(V(q.x + 1.9, 0, q.z + 1.6), V(q.x - 1.9, 1.7, q.z)); }
    return frame(pts);
  }
  look() { const v = this.view(); setCamera(v.pos, v.look); this.world.hang(); this.shape = camera.aspect; }
  creationView() { return { ...this.view(), dur: 1.4 }; }
  asked(R) { return this.level === 0 ? R.who.map((w) => w[0]) : R.homes || this.homes.filter((h) => !h.busy).map((h) => h.who); }

  // ---------- a round ----------
  startRound(r) {
    this.goPending = false;  // no Go! badge at bedtime: the light has been hers all along
    const R = this.plan.rounds[r];
    this.want = this.asked(R);
    this.acts = R.who.map(([k, s]) => { const f = this.friends.find((q) => q.kind === k); f.spot = SPOTS[s]; return f; });
    this.acts.forEach((f, i) => this.peek(f, i * 0.35));
    this.s.wait(r ? 0.9 : 0.15).then(() => { if (this.round === r) this.cue(); });
  }
  // up from behind the drift, until only its two eyes show in the dark
  peek(f, wait) {
    const { x, z } = f.spot, top = Math.min(DRIFT + 0.36 - f.eyeY, 0.26);   // (a low one keeps its feet behind the snow)
    f.state = 'peek'; f.g.rotation.set(0, 0, 0);
    this.s.wait(wait).then(() => {
      f.g.position.set(x, top - 1.35, z - 0.55); f.g.visible = true;
      this.move(f, 0.55, (p) => { f.g.position.set(x, top - 1.35 * (1 - io(p)), z - 0.55); f.k = Math.min(1, p * 1.6); });
      setFace(f.g.userData.face, f.awake ? 'happy' : 'sleepy');
    });
  }
  // every movement of an animal goes through here; a newer one (or her hand) simply takes over
  move(f, dur, fn) {
    const tok = (f.tok = (f.tok || 0) + 1);
    return new Promise((res) => this.s.anim(dur, (_, p) => { if (f.tok === tok) fn(p); }).then(() => { if (f.tok === tok) res(); }));
  }
  // a hop (or n little ones) to a place
  hopTo(f, to, { dur = 0.5, up = 0.7, n = 1, turn = 0, fwd = 0 } = {}) {
    const a = f.g.position.clone(), r0 = f.g.rotation.y;
    const dest = typeof to === 'function' ? to : () => to;
    return this.move(f, dur, (p) => {
      const b = dest(), q = p * n, i = Math.min(n - 1, Math.floor(q)), e = io(q - i), k = (i + e) / n;
      f.g.position.lerpVectors(a, b, k); f.g.position.y += 4 * (q - i) * (1 - q + i) * up;
      // (a longer way round, in front of the drifts and the boards)
      if (fwd) { const o = f.g.position; o.z += fwd * Math.sin(k * Math.PI); o.y = Math.max(o.y, ground(o.x, o.z) + 0.02); }
      f.g.rotation.y = r0 + (turn - r0) * Math.min(1, p * 3) * Math.min(1, (1 - p) * 5) ; if (p === 1) f.g.rotation.y = 0;
    });
  }

  found(f) {
    if (f.state !== 'peek') return;
    f.state = 'out'; f.foundAt = performance.now(); this.idle = 0;
    f.pool = this.slots.reduce((a, b) => (b.want < a.want || (b.want === a.want && b.k < a.k) ? b : a)); f.pool.want = 0.85; f.pool.speed = 9;
    const face = f.g.userData.face;
    setFace(face, f.awake ? 'surprise' : 'yawn');
    this.s.anim(0.16, (_, p) => { f.k = Math.min(f.k, 1 - p); }).then(() => { f.k = 0; });
    if (!f.awake) nsfx.yawn(f.kind === 'bear' ? 0.8 : f.kind === 'seal' ? 0.9 : 1.1); else if (f.kind === 'owl') nsfx.hoot(); else sfx.squeak();
    // over the crest of its drift and down in front, where all of it can be seen
    const to = V(f.spot.x * 0.95, 0, f.spot.z + 1.45); to.y = ground(to.x, to.z);
    this.hopTo(f, to, { dur: 0.62, up: 0.85 }).then(() => { if (f.awake) this.bounce(f); });
    this.s.wait(1.1).then(() => { if (f.state === 'out' || f.state === 'held') setFace(face, f.awake ? 'happy' : 'sleepy'); });
    if (!f.awake) { const o = f.g.userData.pose; this.s.anim(1.1, (_, p) => { const k = Math.sin(p * Math.PI) ** 0.7; o.up = 0.9 * k; o.hx = -0.22 * k; o.bk = 0.05 * k; }).then(() => { o.up = o.hx = o.bk = 0; }); }
    this.prompt();
    const kind = f.awake ? 'tap' : 'carry';
    if (!this.shown[kind]) this.s.wait(0.9).then(() => { if (!this.shown[kind] && f.state === 'out' && !this.finger) { this.shown[kind] = true; this.playDemo(); } });
  }
  // wide awake: it cannot stand still
  bounce(f) {
    if (f.state !== 'out') return;
    const p = f.g.position.clone();
    this.hopTo(f, p, { dur: 0.42, up: 0.22 }).then(() => this.s.wait(0.9)).then(() => { if (f.state === 'out') this.bounce(f); });
  }

  // ---------- her finger ----------
  wire() {
    const cv = document.getElementById('c');
    const down = (e) => { if ((e.width || 0) > 70 || (e.height || 0) > 70 || e.button > 0) return; this.down(e.clientX, e.clientY, e.pointerId); try { cv.setPointerCapture(e.pointerId); } catch { /* a test's own event */ } };
    const move = (e) => {
      if (!this.finger || e.pointerId === this.finger.id) this.moveTo(e.clientX, e.clientY);
    };
    const up = (e) => { if (this.finger && e.pointerId === this.finger.id) this.up(e.type === 'pointercancel'); };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    this.offs.push(() => { cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); });
  }
  down(x, y, id = 1) {
    if (this.dead || this.hold) return;               // carrying: other fingers are just resting on the glass
    this.idle = 0; this.ladder = 0;
    this.finger = { id, x, y, sx: x, sy: y, far: 0, t0: performance.now(), rest: 0 };
    this.torch.jump(x, y);
    if (this.closing) return;
    const f = this.friendAt(x, y);
    if (f) this.grab(f); else this.search(x, y, x, y);
  }
  moveTo(x, y) {
    const F = this.finger, px = F ? F.x : this.torch.x, py = F ? F.y : this.torch.y;
    this.torch.to(x, y);
    if (F) {
      F.x = x; F.y = y; F.far = Math.max(F.far, Math.hypot(x - F.sx, y - F.sy)); F.rest = 0; this.idle = 0;
      if (this.hold) { this.carry(); return; }
    }
    if (!this.closing) this.search(px, py, x, y);
  }
  up(cancelled = false) {
    const F = this.finger, H = this.hold;
    this.finger = null; this.idle = 0;
    if (!F || this.closing) return;
    const tapped = F.far < Math.min(innerWidth, innerHeight) * 0.035 && performance.now() - F.t0 < 700;
    if (H) {
      this.hold = null; H.f.g.userData.dragging = false; this.dim();
      if (tapped) this.tapped(H.f, this.placeAt(F.x, F.y)); else this.letGo(H.f, cancelled ? null : this.placeAt(F.x, F.y, H.f));
    } else if (tapped && !cancelled) this.beckon(F.x, F.y);
  }
  // the light swept from (x0, y0) to (x1, y1): did it cross a pair of eyes? (a quick swipe counts)
  search(x0, y0, x1, y1) {
    const r = this.torch.px() * 0.92, dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy;
    for (const f of this.acts) {
      if (f.state !== 'peek' || f.k < 0.5) continue;
      const p = project(_a.copy(f.g.position).setY(f.g.position.y + f.eyeY));
      const t = L ? Math.max(0, Math.min(1, ((p.x - x0) * dx + (p.y - y0) * dy) / L)) : 0;
      if (Math.hypot(p.x - x0 - dx * t, p.y - y0 - dy * t) < r) this.found(f);
    }
  }
  friendAt(x, y, k = 1.2) {
    let best = null, bd = k;
    for (const f of this.acts) {
      if (f.state !== 'out') continue;
      const p = project(_a.copy(f.g.position).setY(f.g.position.y + MID)), r = Math.max(screenRadius(_a, 0.85), Math.min(innerWidth, innerHeight) * 0.09);
      const d = Math.hypot(p.x - x, p.y - y) / r;
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }
  grab(f) {
    f.tok = (f.tok || 0) + 1; f.state = 'held';
    const F = this.finger, p = project(_a.copy(f.g.position).setY(f.g.position.y + MID));
    // it stays where she took hold of it; its middle never further from her finger than its own size
    const lim = screenRadius(_a, 0.6); let ox = p.x - F.x, oy = p.y - F.y; const d = Math.hypot(ox, oy); if (d > lim) { ox *= lim / d; oy *= lim / d; }
    this.hold = { f, ox, oy, z: f.g.position.z, y0: f.g.position.y, t: 0, still: 0, vx: 0, lx: F.x };
    f.g.userData.dragging = true; f.g.rotation.y = 0; F.sx = F.x; F.sy = F.y; F.far = 0; F.t0 = performance.now();
    sfx.pup(); fx.clearHands(); this.demoing = false;
    this.shown[f.awake ? 'tap' : 'carry'] = true;
    this.reword();
    this.carry();
  }
  // exactly under her finger, in the same frame; it comes toward her as she lifts it, out in front of everything
  carry() {
    const H = this.hold, F = this.finger, k = io(Math.min(1, H.t / 0.22)), z = H.z + (CARRY_Z - H.z) * k;
    const p = screenToPlaneZ(F.x + H.ox, F.y + H.oy, z);
    if (!p) return;
    const low = ground(p.x, z) + 0.06 * k;
    H.f.g.position.set(p.x, Math.max(low, p.y - MID), z);
    // picked up off the snow: whatever the snow took of the distance is given back, so it rises with her finger at once
    if (H.t < 0.3 && p.y - MID < low) H.oy = project(_a.set(p.x, low + MID, z)).y - F.y;
    const place = this.placeAt(F.x, F.y, H.f);
    for (const h of this.homes) h.near = h === place ? 1 : 0;
    if (this.pond) this.pond.near = place === this.pond ? 1 : 0;
    H.place = place;
  }
  dim() { for (const h of this.homes) h.near = 0; if (this.pond) this.pond.near = 0; }
  // the home (or pond) she means: judged by her finger and by the animal, whichever is nearer
  placeAt(x, y, f = null) {
    let best = null, bd = 1;
    const c = f && f.state === 'held' ? project(_b.copy(f.g.position).setY(f.g.position.y + MID)) : null;
    const test = (o, at, r) => {
      const p = project(at), R = Math.max(screenRadius(at, r), Math.min(innerWidth, innerHeight) * 0.13);
      const d = Math.min(Math.hypot(p.x - x, p.y - y), c ? Math.hypot(p.x - c.x, p.y - c.y) : 1e9) / R;
      if (d < bd) { bd = d; best = o; }
    };
    for (const h of this.homes) if (this.level > 0 || this.want.includes(h.who)) test(h, h.door, 1.75);
    if (this.pond) test(this.pond, this.pond.at, 1.7);
    return best;
  }

  // ---------- what happens when she lets go ----------
  letGo(f, place) {
    f.state = 'out';
    if (!place) return this.setDown(f);
    if (place === this.pond) return f.awake ? this.play(f) : this.notHere(f, place);
    if (place.who === f.kind && !f.awake) return this.bed(f, place);
    return this.notHere(f, place);
  }
  // down onto the snow where she left it, all of it on the picture, clear of the drifts
  setDown(f) {
    const p = f.g.position, e0 = screenToPlaneZ(0, innerHeight / 2, CARRY_Z), e1 = screenToPlaneZ(innerWidth, innerHeight / 2, CARRY_Z);
    const to = V(Math.max(e0.x + 0.75, Math.min(e1.x - 0.75, p.x)), 0, CARRY_Z); to.y = ground(to.x, to.z);
    const a = p.clone(), h = Math.max(0, a.y - to.y), dur = Math.min(0.45, 0.14 + 0.16 * Math.sqrt(h));
    return this.move(f, dur, (q) => { p.lerpVectors(a, to, io(q)); p.y = a.y + (to.y - a.y) * q * q; }).then(() => { sfx.land(); });
  }
  tapped(f, place = null) {
    if (f.awake) return this.play(f);
    f.state = 'out';
    if (place && place.who === f.kind && Math.abs(place.x * 0.86 - f.g.position.x) < 1.5) return this.bed(f, place);   // it stands at its own door: in it goes
    // anywhere else a sleepy one only yawns and gives a hop on the spot: it needs carrying
    this.setDown(f).then(() => { if (f.state === 'out') { setFace(f.g.userData.face, 'yawn'); nsfx.yawn(1.2); this.nod(f); this.prompt(); this.s.wait(0.9).then(() => { if (f.state !== 'in') setFace(f.g.userData.face, 'sleepy'); }); } });
  }
  nod(f) { const o = f.g.userData.pose; this.s.anim(0.9, (_, p) => { const k = Math.sin(p * Math.PI); o.up = 0.7 * k; o.hx = -0.2 * k; }).then(() => { o.up = o.hx = 0; }); }
  // a tap on the snow or a home while someone sleepy is out: it hops one hop toward the light
  beckon(x, y) {
    const f = this.acts.find((q) => q.state === 'out' && performance.now() - q.foundAt > 700);
    if (!f || f.awake) return;
    const place = this.placeAt(x, y), p = f.g.position, aim = place ? _a.set(place === this.pond ? this.pond.at.x : place.x * 0.86, 0, CARRY_Z) : screenToPlaneZ(x, y, CARRY_Z);
    if (!aim) return;
    const d = aim.x - p.x, near = Math.abs(d) < 1.5;
    if (place && near && Math.abs(p.z - CARRY_Z) < 0.6) { this.letGo(f, place); return; }
    const to = V(p.x + Math.max(-1.6, Math.min(1.6, d)), 0, CARRY_Z); to.y = ground(to.x, to.z);
    this.hopTo(f, to, { dur: 0.5, up: 0.45, turn: Math.sign(d) * 0.5 }).then(() => sfx.land());
  }

  // home: over the doorstep, head down under the lintel, round once and down
  async bed(f, h) {
    f.state = 'in'; h.busy = f; h.near = 0; f.home = h;
    const u = f.g.userData, p = f.g.position, a = p.clone(), n = this.bedded++;
    const low = a.y < h.y + 0.4, tall = f.kind === 'bunny' || f.kind === 'owl';   // (ears that reach the lintel)
    const c1 = V(a.x + (h.way.x - a.x) * (low ? 0.2 : 0.5), Math.max(a.y, h.way.y) + (low ? 1.5 : 0.55), a.z - 0.3), c2 = h.way, b = h.inside;
    f.pool.want = 0.55;
    const dur = (low ? 0.65 : 0.5) + 0.055 * a.distanceTo(h.inside);     // further is longer: a hop, never a zip
    this.settled(f, dur);
    await this.move(f, dur, (q) => {
      const e = io(q), i = 1 - e;
      p.set(0, 0, 0).addScaledVector(a, i * i * i).addScaledVector(c1, 3 * i * i * e).addScaledVector(c2, 3 * i * e * e).addScaledVector(b, e * e * e);
      const duck = Math.sin(Math.max(0, Math.min(1, (e - (tall ? 0.3 : 0.45)) / (tall ? 0.7 : 0.55))) * Math.PI);
      f.g.scale.setScalar(SIZE * (1 - (tall ? 0.25 : 0.17) * duck));
      f.g.rotation.y = h.g.rotation.y * e;
    });
    p.copy(b); f.g.scale.setScalar(SIZE);
    if (h.who === 'seal') nsfx.plip(); else nsfx.flump();
    setFace(u.face, 'sleepy'); u.sleep(true); u.noLook = true;
    this.s.wait(0.55).then(() => { h.lampOn = true; f.pool.want = 0; f.pool = null; sfx.step(n, Math.max(4, this.level === 2 ? 4 : 5), { soft: true }); });
  }
  // off to the pond, hop by hop
  async play(f) {
    f.state = 'in'; this.settled(f);
    setFace(f.g.userData.face, 'joy'); if (f.kind === 'owl') nsfx.hoot(); else sfx.squeak();
    const j = this.pond.join(f), dir = Math.sign(this.pond.at.x - f.g.position.x);
    if (f.pool) { const P = f.pool; this.s.wait(1.2).then(() => { P.want = 0; if (f.pool === P) f.pool = null; }); }
    await this.hopTo(f, () => this.pond.spot(j), { dur: 1.5, up: 0.5, n: 3, turn: dir * 1.2, fwd: Math.max(0.5, 2.7 - (f.g.position.z + this.pond.at.z) / 2) });
    this.pond.start(j); setFace(f.g.userData.face, 'happy');
    sfx.step(this.pond.list.length - 1, 4, { soft: true });
  }
  // the wrong place: it looks in, shakes its head and hops back to her
  async notHere(f, place) {
    const at = place === this.pond ? this.pond.at.clone().add(V(-1.0, 0, 1.4)) : place.way.clone();
    const p = f.g.position.clone(), back = V(Math.max(-1.9, Math.min(1.9, at.x * 0.45)), 0, CARRY_Z); back.y = ground(back.x, back.z);
    at.lerp(p, 0.35);
    this.redirect(f.awake ? this.askLine(f) : place === this.pond ? this.askLine(f) : 'Not here! Try another!', { obj: f.g });
    this.stale = !f.awake;                              // 'Not here!' goes again when she picks it up, or after 2.4 s
    this.s.wait(2.4).then(() => this.reword());
    if (f.awake) setFace(f.g.userData.face, 'joy');
    await this.move(f, 0.7, (q) => { const e = io(Math.min(1, q / 0.45)); f.g.position.lerpVectors(p, at, e); });
    await this.hopTo(f, back, { dur: 0.6, up: 0.4 });
    sfx.land();
    if (f.awake) this.bounce(f);
  }
  // this animal is where it belongs: the round ends with the last one, and the next eyes are already on their way up
  settled(f, dur = 0.7) {
    this.acts = this.acts.filter((q) => q !== f);
    if (this.acts.length) { this.want = this.asked(this.plan.rounds[this.round]); return; }
    this.payoffP = this.wait(this.round === this.totalRounds - 1 ? dur + 0.9 : dur + 0.2);   // (the last lamp comes on before the ending)
    this.success(f.g.position.clone(), '', { watch: false, still: 0.05 });
  }

  // ---------- words and hints ----------
  reword() {
    if (!this.stale) return;
    this.stale = false;
    const f = this.current(); if (f && !this.closing && !this.dead) this.say(this.promptText(), { voice: false });
  }
  current() { return this.acts.find((f) => f.state === 'held') || this.acts.filter((f) => f.state === 'out').pop() || this.acts.find((f) => f.state === 'peek'); }
  askLine(f) {
    const n = NAME[f.kind];
    if (f.awake) return `The ${n}'s awake! Tap it!`;
    return this.level === 1 ? `Find the ${n}'s home!` : `Put the ${n} to bed!`;
  }
  promptText() {
    const f = this.current();
    if (!f) return '';
    if (f.state === 'peek') return this.round === 0 ? 'Shine the light!' : 'Find the eyes!';
    return this.askLine(f);
  }
  showHint() {
    const f = this.current(); if (!f || f.state === 'held') return;
    const eyes = V(f.g.position.x, f.g.position.y + f.eyeY, f.g.position.z), mid = V(f.g.position.x, f.g.position.y + MID, f.g.position.z + 0.4);
    if (f.state === 'peek') { const a = screenToPlaneZ(this.torch.x, this.torch.y, eyes.z); fx.ghostPath([a || eyes, eyes], { mode: 'drag' }); }
    else if (f.awake) fx.ghostPath([mid], { mode: 'tap' });
    else { const h = this.homes.find((q) => q.who === f.kind); fx.ghostPath([mid, h.door], { mode: 'drag' }); }
  }
  nudge(step) {
    const f = this.current(); if (!f) return;
    if (f.state === 'peek') { f.blink = 1; const y = f.g.position.y; this.move(f, 0.6, (p) => { f.g.position.y = y + Math.sin(p * Math.PI) * 0.16; }); }
    else if (f.state === 'out' && !f.awake) { const p = f.g.position.clone(); this.hopTo(f, p, { dur: 0.45, up: 0.28 }); }
    if (step >= 2 && f.state !== 'peek' && !f.awake) { const h = this.homes.find((q) => q.who === f.kind); h.near = 1; this.s.wait(1.6).then(() => { if (!this.hold) h.near = 0; }); }
  }
  // easier: only its own home still glows
  makeErrorless() { const f = this.current(); if (f && !f.awake) this.want = [f.kind]; }
  mash() {}
  // a touch on nothing in particular only moves the light; asleep ones and pond players still answer
  pokeAt(x, y) {
    if (this.dead) return false;
    if (this.closing) return this.pokeAtPokeable(x, y);
    const asleep = this.placeAt(x, y);
    if (asleep && asleep.busy && !this.hold && !this.acts.some((f) => f.state === 'out')) this.hush(asleep);
    return true;
  }
  // a sleeping house: the lamp swells, the sleeper stirs, one tiny snore
  hush(h) {
    if (performance.now() - (h.hushT || 0) < 900 || !h.lampOn) return;
    h.hushT = performance.now(); h.swell = 1; h.busy.g.userData.lastTap = performance.now() / 1000;
    nsfx.snore({ bear: 0.75, seal: 0.9, penguin: 1.15, fox: 1.1, bunny: 1.35, owl: 1.2 }[h.who]);
  }

  // ---------- the end: the whole village, a lamp for every friend ----------
  onFinale() { this.closing = true; this.hold = null; this.finger = null; this.say('Goodnight, everyone!', { voice: false }); this.wakeable(); }
  creationObjects() { return this.homes.filter((h) => h.busy).map((h) => h.g); }
  onAdmirePoke(obj) { const h = this.homes.find((q) => q.g === obj); if (h) this.hush(h); }
  // from the moment the last one is in bed every house and every friend on the ice answers a touch
  wakeable() {
    for (const h of this.homes) if (h.busy) this.pokeable(h.g, { admire: true });
    if (this.pond) for (const j of this.pond.list) this.pokeable(j.f.g, { fn: () => { j.f.g.userData.kind === 'owl' ? nsfx.hoot() : sfx.squeak(); this.pond.hop(j); } });
  }
  async admire() {
    this.wakeable();
    await this.wait(1.2);
    this.say('Tap the houses! Shh!');
    await this.wait(7);
  }

  // ---------- every frame ----------
  update(dt, t) {
    if (camera.aspect !== this.shape) this.look();     // the window changed shape
    const F = this.finger, H = this.hold;
    if (H) {
      H.t += dt; H.still = F.rest > 0 ? H.still + dt : 0; F.rest += dt; this.carry();
      // held still at the right door: it climbs in by itself, no need to know about letting go
      if (H.place && H.place.who === H.f.kind && !H.f.awake && H.still > 0.8) { this.up(); if (!this.closing) this.finger = { ...F, far: 1e4, rest: 0, on: 0 }; }   // (her finger is still down: it is the light again)
    } else if (F && !this.closing) {
      this.search(F.x, F.y, F.x, F.y);     // eyes that come up under a resting finger are found too
      // a sweep that stops on someone she has found picks it up
      const f = this.friendAt(F.x, F.y, 0.9); F.rest += dt;
      F.on = f && performance.now() - f.foundAt > 450 ? (F.on || 0) + dt : 0;
      if (F.on > 0.22) { F.on = 0; this.grab(f); }
    }
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.1), out = this.acts.some((f) => f.state === 'out' || f.state === 'held');
    for (const h of this.homes) {
      const lit = !h.busy && this.want && this.want.includes(h.who) && (this.level === 0 || out) && this.acts.some((f) => !f.awake || f.state === 'peek');
      h.lampK += ((h.lampOn ? 1 : 0) - h.lampK) * Math.min(1, dt * 3);
      h.swell = Math.max(0, (h.swell || 0) - dt * 0.9);
      h.g.userData.lamp(Math.min(1, h.lampK));
      h.pool.want = h.lampOn ? 0.86 + 0.45 * h.swell : h.near ? 1.05 : lit ? 0.55 + 0.2 * pulse : 0;
      h.hearth.material.opacity = h.pool.k * (h.lampOn ? 0.28 : 0.62);
      h.pool.r = h.lampOn ? 2.35 : 2.0;
    }
    this.torch.want = this.closing && !this.finger ? 0.12 : 1;   // at the end the lamps are the light
    for (const f of this.friends) if (f.home && f.state === 'in' && f.home.lampOn) f.g.userData.napping = true;
    if (this.pond) this.pond.update(dt, t);
    castUpdate(dt, t, this.friends);
    this.world.update(dt, t);
    this.light.update(dt);
  }

  // ---------- plays by itself (tools/autoplay.js) with the same finger she has ----------
  autoStep(wrongFirst = false) {
    if (this.auto || this.closing || this.hold) return;
    const f = this.current(); if (!f || (f.state === 'peek' && f.k < 0.9) || (f.state === 'out' && performance.now() - f.foundAt < 700)) return;
    const mid = () => project(_a.copy(f.g.position).setY(f.g.position.y + (f.state === 'peek' ? f.eyeY : MID)));
    const drag = async (from, to, dur) => {
      this.auto = true; this.down(from.x, from.y);
      await this.s.anim(dur, (_, p) => { const e = io(p), q = to(); if (this.finger) this.moveTo(from.x + (q.x - from.x) * e, from.y + (q.y - from.y) * e - Math.sin(p * Math.PI) * 24); });
      this.up(); this.auto = false;
    };
    if (f.state === 'peek') return drag({ x: this.torch.x, y: this.torch.y }, mid, 0.5);
    const right = this.homes.find((h) => h.who === f.kind);
    const wrong = this.level && wrongFirst ? this.homes.find((h) => h !== right && (f.awake || this.want.includes(h.who))) : null;
    if (f.awake && !wrong) { const p = mid(); this.down(p.x, p.y); this.up(); return undefined; }
    const h = wrong || right;
    return drag(mid(), () => project(h.door), 1.1);
  }
}
