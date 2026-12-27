// Sleepy volcano (dino island, docs/design/ISLANDS.md). A round little volcano is grumpy and she calms him down.
// The bubble is his breath: she holds it and they both fill up, she lets go and it all comes out in one long sigh.
//   Level 1  breathe with him, then stroke the last of the red off him until he yawns
//   Level 2  something is the matter (hot, lonely, thirsty, cold, sleepy): she picks what helps, gives it, then one breath
//   Level 3  bedtime: breathe, a drink, his friend, the leaf blanket, seven stars that sing a lullaby, one last breath
// Every breath grows flowers round him that stay, and each round the light goes a little softer. He ends fast asleep,
// puffing hearts for her to pop. Everything answers to one finger (down / move / up below); nothing happens by itself.
import * as T from '../three.js';
import { Lesson } from '../engine/lesson.js';
import { camera, setCamera, project, screenRadius, screenToPlaneZ } from '../engine/stage.js';
import { fx } from '../engine/fx.js';
import { setMusicVolume, getMusicVolume } from '../engine/audio.js';
import { toonUnique } from '../engine/toon.js';
import { Ease } from '../engine/tween.js';
import { setFace } from '../engine/faces.js';
import { makeVolcanoGuy } from './volcano-model.js';
import { makeBubble } from './volcano-bubble.js';
import { makePuffs, makeBreath, makeSweat, makeHearts, makeBlooms, makeRain, makeThing, makeBlanket, makeThought, makeStars, makeDusk } from './volcano-things.js';
import { vsfx } from './volcano-sound.js';

const HIM = -1.35;                                  // he sits a little left, so the bubble has the right side to itself
const CAM = { pos: new T.Vector3(0, 2.9, 8.8), look: new T.Vector3(0, 1.75, 0) }, BACK = 0.75;      // (BACK: how much further off on a nearly square screen)
const CARRY = 1.95;                                 // things in her hand move on this plane, just in front of his tummy
const SIDE = -0.78, SNUG = 2.26, PATH = 2.08, ROOM = 2.6, FRIEND = 0.84;      // his friend: which side (angle from the front), how close he sits, how close he walks past, how far off while the blanket goes round, his size there
const CUP = [-0.4, 2.98], CUPK = 0.68;              // where the empty cup stays (x from him, z), and how big: outside the way his friend walks
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);

// Level 2: what is the matter, what helps, and the other thing on offer
const NEEDS = [
  { say: "He's hot! What helps?", stain: 'hot', heat: 0.95, right: 'rain', other: 'sun' },
  { say: "He's lonely! What helps?", stain: 'cold', heat: 0.35, right: 'friend', other: 'rain' },
  { say: "He's thirsty! What helps?", stain: 'hot', heat: 0.45, right: 'drink', other: 'ball' },
  { say: "He's cold! What helps?", stain: 'cold', heat: 0.95, right: 'sun', other: 'drink' },
  { say: "He's sleepy! What helps?", stain: 'hot', heat: 0, right: 'blanket', other: 'ball' },
];
// How big each thing is when she chooses (about the same share of the picture each), and where: g on the grass, a in the air
const SIZE = { drink: 1.32, ball: 1.2, sun: 1.02, rain: 0.98, friend: 1.12, blanket: 1.1 };
const PLACE = { 2: { g: [1.16, 2.66], y: 1.85 }, 3: { g: [1.4, 2.95], y: 2.32 } };
// Level 3: his bedtime, step by step (three things to choose from; the thought cloud shows his wish)
const NIGHT = [
  { step: 'breathe', need: 1.5, heat: 0.8 },
  { step: 'wish', right: 'drink', others: ['ball', 'sun'] },
  { step: 'wish', right: 'friend', others: ['rain', 'sun'] },
  { step: 'wish', right: 'blanket', others: ['ball', 'rain'] },
  { step: 'stars' },
  { step: 'breathe', need: 1.2 },
];
const FLIES = { rain: true, sun: true };
const LATE = { smog: 0.6, stars: 0.45, choose: 0.35 };      // (the hand waits until the things it points at are there)
const JOB = { rain: 'Rain on him!', sun: 'Hold the sun close!', drink: 'Give him a drink!', blanket: 'Pull the blanket up!', friend: '' };

export default class VolcanoLesson extends Lesson {
  get totalRounds() { return this.level === 2 ? NIGHT.length : 5; }

  build() {
    const tall = camera.aspect < 1.5; this.back = tall ? BACK : 0;
    setCamera(CAM.pos.clone().add(new T.Vector3(0, 0.1 * this.back, this.back)), CAM.look);
    // the far volcano on the skyline would look like his twin
    const far = this.meadow.children.find((o) => Math.abs(o.position.z + 28.5) < 0.01 && Math.abs(o.position.x - 8.6) < 0.01);
    if (far) far.visible = false;
    // (Pip watches from behind on the right: clear of the bubble's lights, whole on a narrow screen and on a wide one)
    const pz = tall ? -6 : -4, halfW = (CAM.pos.z + this.back - pz) * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect; this.pip.position.set(Math.min(6.9, halfW - (tall ? 0.78 : 1.15)), 0, pz); if (tall) this.pip.scale.multiplyScalar(0.76); this.pip.rotation.y = -0.4; this.pip.scale.multiplyScalar(0.85);
    this.guy = makeVolcanoGuy(); this.guy.g.position.set(HIM, 0, 0);
    this.bubble = makeBubble(); this.puffs = makePuffs(); this.air = makeBreath(); this.sweat = makeSweat(this.guy); this.hearts = makeHearts(); this.blooms = makeBlooms(this.level === 0); this.rain = makeRain(); this.dusk = makeDusk();
    this.root.add(this.guy.g, this.bubble.g, this.bubble.ring, this.puffs.g, this.air.g, this.sweat.g, this.hearts.g, this.blooms.g, this.rain.g, this.dusk.m);
    if (this.level === 2) { this.dusk.k = this.dusk.to = 0.12; }
    this.things = []; this.kept = []; this.smogs = []; this.phase = 'rest';
    this.f = { on: false, id: null, x: 0, y: 0, x0: 0, y0: 0, t: 0, far: 0, what: null, thing: null, ox: 0, oy: 0, come: false };
    this.music0 = getMusicVolume(); this.smoke = 0; this.exhale = 0; this.popN = 0; this.starN = 0; this.need = 1; this.calm0 = 0; this.sinceHeart = 0; this.auto = null;
    this.idleT = 0; this.tmp = new T.Vector3(); this.tmp2 = new T.Vector3();
    this.listen();
  }

  // ---------------- her finger ----------------
  // Raw pointer events: down, every move the screen saw, up. The newest finger leads; a second one takes over.
  listen() {
    const c = document.getElementById('c'), f = this.f;
    const down = (e) => { if (this.dead) return; if (f.on) this.up(true); f.id = e.pointerId; this.down(e.clientX, e.clientY); };
    const move = (e) => { if (this.dead || !f.on || e.pointerId !== f.id) return; const all = e.getCoalescedEvents ? e.getCoalescedEvents() : []; if (all.length > 1) for (const q of all) this.move(q.clientX, q.clientY); else this.move(e.clientX, e.clientY); };
    const up = (e) => { if (this.dead || e.pointerId !== f.id) return; this.up(e.type === 'pointercancel'); };
    const gone = () => { if (f.on) this.up(true); };
    c.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); window.addEventListener('blur', gone);
    this.offs.push(() => { c.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); window.removeEventListener('blur', gone); });
  }
  // a poke the engine sees goes to Pip and the scenery only when it was not already hers for something here
  pokeAt(x, y) { return this.f.what && this.f.what !== 'none' ? true : super.pokeAt(x, y); }
  mash() {}                                        // (quick taps are just quick little breaths)

  down(x, y) {
    const f = this.f; f.on = true; f.x = f.x0 = x; f.y = f.y0 = y; f.t = 0; f.far = 0; f.thing = null; f.what = 'none'; this.idle = 0; this.idleT = 0;
    const onHim = this.guy.near(x, y, 34);
    if (this.stars && this.touchStar(x, y)) { f.what = 'stars'; return; }
    if (this.hearts.count() && this.popHeart(x, y)) { f.what = 'heart'; return; }
    if (this.phase === 'breathe') {
      const b = project(this.bubble.g.position), d = Math.hypot(b.x - x, b.y - y), r = screenRadius(this.bubble.g.position, 1.2);
      if (d < r + 110 || onHim || !this.overPip(x, y)) { f.what = 'breath'; if (this.sighK && this.sighK - this.bubble.air > 0.25) this.breathOut(this.sighK - this.bubble.air, 0); this.bubble.press(this.plane(x, y, this.bubble.home.z)); this.breathed = true; return; }
    }
    if (this.phase === 'choose' || this.phase === 'job') { const th = this.thingAt(x, y); if (th) { this.grab(th, x, y); return; } }
    if (this.phase === 'job' && onHim && this.job.th && this.job.th.kind !== 'friend') { const th = this.job.th; this.grab(th, x, y, true); return; }
    if (this.phase === 'tuck' && (onHim || this.nearEdge(x, y))) { f.what = 'tuck'; f.oy = project(this.blanket.edge(this.tmp, this.blanket.now)).y - y; this.move(x, y); return; }
    if (this.phase === 'smog') { f.what = 'smog'; this.sweep(x, y, x, y); return; }
    if (this.phase === 'stars') { f.what = 'stars'; if (onHim) this.patHim(x, y); return; }
    if (this.phase === 'stroke' && this.guy.near(x, y, 70)) { f.what = 'stroke'; this.rub(x, y, x, y, true); return; }
    if (onHim) { f.what = this.phase === 'stroke' ? 'stroke' : 'pat'; this.patHim(x, y); return; }
    if (this.blooms.poke(x, y, project) >= 0) { f.what = 'flower'; vsfx.bloom(this.popN++); return; }
    if (this.phase === 'stroke') f.what = 'stroke';     // (she may start beside him and slide on)
  }
  move(x, y) {
    const f = this.f; if (!f.on) return;
    const px = f.x, py = f.y; f.x = x; f.y = y; f.far = Math.max(f.far, Math.hypot(x - f.x0, y - f.y0)); this.idle = 0;
    if (f.what === 'breath') this.bubble.moveTo(this.plane(x, y, this.bubble.home.z));
    else if (f.what === 'stroke') this.rub(px, py, x, y);
    else if (f.what === 'smog') this.sweep(px, py, x, y);
    else if (f.what === 'stars') this.touchStar(x, y, px, py);
    else if (f.what === 'thing') this.carry();
    else if (f.what === 'tuck') { const b = this.blanket; b.want = b.now = this.pullTo(y + f.oy); this.drawBlanket(); }
    else if (this.hearts.count() && this.popHeart(x, y)) { /* sweeping through hearts pops them */ }
  }
  up(cancelled = false) {
    const f = this.f; if (!f.on) return; f.on = false;
    const tap = !cancelled && f.far < 16 && f.t < 0.4;
    if (f.what === 'breath') this.bubble.release();
    else if (f.what === 'thing') this.letGo(tap);
    else if (f.what === 'tuck' && tap) this.blanket.want = Math.min(1, this.blanket.want + 0.24);     // a tap tugs it up a little
    this.guy.pull.k = 0; vsfx.stroke(0);
  }
  plane(x, y, z) { return screenToPlaneZ(x, y, z) || this.tmp.set(0, 1, z).clone(); }
  overPip(x, y) { const p = project(this.tmp.copy(this.pip.position).setY(0.9)); return Math.hypot(p.x - x, p.y - y) < screenRadius(this.tmp, 0.9); }

  // ---------------- rounds ----------------
  startRound(r) {
    this.goPending = false;                         // (no "Go!" badge here: he is trying to calm down)
    this.fin = false;
    const n = this.totalRounds;
    this.dusk.to = this.level === 2 ? 0.12 + 0.45 * (r / (n - 1)) : 0.55 * (r / (n - 1));
    setMusicVolume(this.music0 * (1 - 0.45 * (r / (n - 1))));
    this.guy.feel(null);
    if (this.level === 0) this.breatheRound(r);
    else if (this.level === 1) this.needRound(r);
    else this.nightRound(r);
  }
  // Something is the matter again. It comes over him slowly and she can see where from: his lava hair flares up and the
  // heat runs down him (cold creeps up from the ground), and his face follows. Only the very first round starts that way.
  upset(heat, kind = 'hot', mood = 0, { to = -0.2, huff = true, then = null } = {}) {
    const g = this.guy, first = this.round === 0; this.heat0 = heat; this.mood0 = mood; this.hearts.thin();
    const come = () => { if (heat) g.reheat(heat, kind, first ? {} : { sec: 1.7, to }); if (heat > 0.5 && huff) { g.huff(first ? 1 : 0.6); vsfx.huff(first ? 1 : 0.6); this.grumpPuff(5); } if (then) then(); };
    if (first) { g.mood = mood; come(); return; }
    g.heat = 0; this.s.wait(0.5).then(() => { this.sour = { to: mood, v: Math.max(0, g.mood - mood) / 1.6 }; come(); });
  }
  souring(dt) { const q = this.sour, g = this.guy; if (!q) return; if (this.fin || g.mood <= q.to || (this.phase === 'breathe' && this.bubble.given - this.given0 > 0.05)) { this.sour = null; return; } g.mood = Math.max(q.to, g.mood - q.v * dt); }
  breathe(need, { cue = true } = {}) { this.phase = 'breathe'; this.need = need; this.given0 = this.bubble.given; this.bubble.show(true); this.breathed = false; if (cue) this.cue(); }

  // Level 1. Rounds 2 and 4 have smoke clouds to sweep away before the stroking.
  breatheRound(r) { this.upset([1, 0.88, 0.78, 0.7, 0.62][r], 'hot', [0, 0.2, 0.32, 0.42, 0.5][r], { to: this.redTo = [-0.2, 0.2, 0.32, 0.42, 0.5][r] }); this.breathe([2.0, 1.4, 1.7, 1.3, 1.5][r]); }      // (a little less cross every time, and the red does not get so far down)
  needRound(r) {
    const q = this.wish = NEEDS[r], k = q.right;
    this.offer([k, q.other], k);
    this.upset(q.heat, q.stain, k === 'blanket' ? 0.6 : 0.12, { huff: false, then: () => this.ails(k) });
  }
  // how each trouble shows on him
  ails(k) {
    const g = this.guy; if (this.phase !== 'choose') return;
    g.boiling = k === 'rain' ? 1 : 0; g.worry = k === 'drink' || k === 'sun' || k === 'friend' ? 1 : 0; g.pant = k === 'drink'; g.shiver = k === 'sun' ? 1 : 0;
    if (k === 'friend' && this.level === 1) g.feel('sad'); if (k === 'blanket') g.feel('sleepy');
  }
  nightRound(r) {
    const q = this.wish = NIGHT[r];
    if (q.step === 'breathe') { if (r === 0) this.upset(q.heat, 'hot', 0.1); else { this.heat0 = 0; this.mood0 = 0.85; } this.breathe(q.need); }
    else if (q.step === 'wish') { this.offer([q.right, ...q.others], q.right); this.upset(0, 'hot', q.right === 'blanket' ? 0.7 : 0.3, { then: () => this.ails(q.right) }); this.think(q.right); }
    else { this.phase = 'stars'; this.guy.mood = 1; this.hearts.thin(); this.stars = makeStars(); this.root.add(this.stars.g); this.cue(); }
  }
  promptText() {
    if (this.phase === 'breathe') return 'Hold the bubble. Let go!';
    if (this.phase === 'stroke') return 'Stroke him gently!';
    if (this.phase === 'smog') return 'Wipe the smoke away!';
    if (this.phase === 'choose') return this.level === 2 ? 'What does he want?' : this.wish.say;
    if (this.phase === 'job' || this.phase === 'tuck') return JOB[this.job.th.kind];
    if (this.phase === 'stars') return 'Turn on the stars!';
    return '';
  }
  // the next thing to do inside a round: new words, and the hand shows the move the first time it comes up
  step(phase) {
    this.phase = phase; this.idle = 0; this.ladder = 0; const t = this.promptText(); if (t) this.say(t);
    this.showOnce();
  }
  // the start of a round: the words, and the hand too when what she does here is new
  cue() { if (this.dead || this.busy) return; this.prompt(); this.showOnce(); }
  showOnce() {
    const phase = this.phase, key = phase === 'job' ? 'job' + this.job.th.kind : phase, late = LATE[phase] || 0; this.shown ||= new Set(); if (this.shown.has(key)) return;
    // (a finger that is already on the screen needs no showing; if she lets go without having done it, the hand comes then)
    const go = () => { if (this.phase !== phase || this.shown.has(key)) return; if (this.f.on) { if (this.f.what === 'none') this.s.wait(0.3).then(go); return; } this.shown.add(key); this.playDemo(); };
    if (late) this.s.wait(late).then(go); else go();
  }
  showHint() {
    const him = (x, y, z = 1.3) => new T.Vector3(HIM + x, y, z);
    if (this.phase === 'breathe') { this.bubble.tease = 0; const p = this.bubble.home.clone(); fx.ghostPath([p, p.clone().add(new T.Vector3(0.02, 0.02, 0)), p.clone().add(new T.Vector3(0.02, 0, 0))], { mode: 'drag' }); }
    else if (this.phase === 'stroke') { const lo = 0.8 + 2.0 * Math.max(0, this.redTo || 0), hi = Math.max(1.85, lo + 0.75), x = (y) => 1.12 - 0.36 * y; fx.ghostPath([him(x(hi), hi), him(x(lo), lo), him(x(hi) - 0.15, hi), him(x(lo) - 0.15, lo)], { mode: 'drag' }); }
    else if (this.phase === 'smog') { const q = this.smogs.filter((s) => !s.gone).map((s) => s.g.position); if (q.length) fx.ghostPath(q.slice(-3), { mode: 'drag' }); }
    else if (this.phase === 'choose') { const a = this.things.filter((x) => !x.gone); if (this.errorlessOn) { const w = a.find((x) => x.kind === this.right); if (w) fx.ghostPath([w.g.position, him(0, 1.4)], { mode: 'drag' }); } else fx.ghostPath(a.map((x) => x.g.position), { mode: 'scan' }); }
    else if (this.phase === 'job') { const th = this.job.th, p = th.g.position; fx.ghostPath(th.kind === 'rain' ? [p, him(-0.9, 3.35, CARRY), him(0.9, 3.35, CARRY)] : [p, p.clone().add(new T.Vector3(0.02, 0.02, 0)), p.clone().add(new T.Vector3(0, 0.02, 0))], { mode: 'drag' }); }
    else if (this.phase === 'tuck') fx.ghostPath([this.blanket.edge(new T.Vector3()), him(0, 1.1, 1.4)], { mode: 'drag' });
    else if (this.phase === 'stars') { const s = this.stars.list.find((q) => !q.on); if (s) fx.ghostPath([s.h.position], { mode: 'tap' }); }
  }
  nudgeTarget() { return this.phase === 'choose' && this.errorlessOn ? this.things.find((x) => x.kind === this.right)?.g : null; }
  makeErrorless() { if (this.phase !== 'choose') return; const w = this.things.find((x) => x.kind === this.right); if (w) this.lightUp(w); for (const x of this.things) if (x !== w && !x.gone) this.away(x); }

  // a small warm light just round the right thing, and it swells a little to be noticed
  lightUp(th) { this.clearHints(); this.stopHints.push(fx.halo(th.g, Math.max(th.half, th.lift) * 1.08, { opacity: 0.42 })); th.pulse = 1.6; }

  // ---------------- breathing ----------------
  breathing(dt) {
    const b = this.bubble, g = this.guy, F = b.flow;
    b.update(dt, this.now);
    g.breath += (b.air - g.breath) * Math.min(1, dt * 14);
    const out = F < -0.03 && b.air > 0.015 ? clamp(-F * 1.6, 0, 1) : 0; g.blow += (out - g.blow) * Math.min(1, dt * 9);
    vsfx.breath(Math.abs(F) > 0.04 ? F : 0);
    if (b.held) { this.idle = 0; if (g.special === 'happy') g.feel(null); }
    if (b.brim > 1.4 && this.phase === 'breathe') { b.brim = -8; this.say('Let go!'); }      // (she is holding on and on: he is full)
    if (F > 0.1) this.exhale = 0;
    else if (out > 0.2) {
      if (!this.exhale) { this.exhale = 0.001; this.sighK = b.peak; vsfx.sigh(b.peak); }
      this.exhale += dt; this.puffT = (this.puffT || 0) + dt;
      // (soft air from his mouth all the way over to her bubble, out in front of his cheek and his paw)
      if (this.puffT > 0.075) { this.puffT = 0; const m = g.at('mouth', this.tmp), k = 0.45 + 0.55 * this.sighK; m.x += 0.08; m.z += 0.14; this.air.color.set(g.mood > 0.55 ? 0xfff0f4 : 0xffffff); this.air.add(m, rnd(3.0, 3.7) * (0.7 + 0.3 * k), rnd(0.15, 0.75), rnd(1.0, 1.5), rnd(0.3, 0.5) * (0.65 + 0.5 * k), rnd(1.0, 1.4)); }
    }
    if (this.phase !== 'breathe') return;
    const done = clamp((b.given - this.given0) / this.need);
    const keep = this.level === 0 ? 0.58 : 0;       // (Level 1 leaves some red for her to stroke away)
    g.heat = this.heat0 * (1 - (1 - keep) * done); if (!g.special) g.mood = Math.max(g.mood, this.mood0 + (0.9 - this.mood0) * done * (this.level === 0 ? 0.75 : 1));
    // each breath that is all out grows flowers, as big as the breath was
    // (she may press again before he has finished: what came out so far still counts)
    if (this.sighK && !b.held && b.air < 0.02) this.breathOut(this.sighK, done);
    if (done >= 0.97 && !b.held) { if (this.sighK) this.breathOut(this.sighK, done); this.breathed3(); }
  }
  breathOut(k, done) {
    this.sighK = 0; this.exhale = 0; this.flowers(k > 0.75 ? 2 : 1, k); if (done > 0.5 && k > 0.4) this.heart(0.34);
  }
  breathed3() {
    this.bubble.show(false);
    if (this.level === 0) { if (this.round % 2 === 1) this.makeSmog(); else this.step('stroke'); this.guy.clearWipe(); return; }
    this.allCalm();
  }
  flowers(n, k) { for (let i = 0; i < n; i++) this.s.wait(i * 0.16).then(() => { const j = this.blooms.grow(k); vsfx.bloom(j < 0 ? 0 : j); }); }
  heart(s, dx = rnd(-1.3, 1.5)) { return this.hearts.add(this.crater(), s, { dx: this.thought ? Math.min(dx, 0.5) : dx, top: rnd(3.3, 3.85), life: this.phase === 'sleep' ? 14 : 4.5, slot: this.phase === 'sleep' || this.stars ? this.hearts.free() : -1 }); }
  // smoke and hearts leave from behind his curl, never through it
  crater() { const p = this.guy.at('crater', this.tmp); p.x += 0.1; p.z -= 0.34; return p; }
  grumpPuff(n) { for (let i = 0; i < n; i++) this.puffs.add(this.crater(), rnd(-0.6, 0.6), rnd(0.8, 1.5), rnd(-0.1, 0.3), rnd(0.14, 0.26), rnd(0.8, 1.3), 0xb6a3ad); }
  popHeart(x, y) {
    for (const q of this.hearts.list) {
      if (!q.on || q.pop >= 0 || q.t < 0.35) continue;
      const c = project(q.p); if (Math.hypot(c.x - x, c.y - y) > screenRadius(q.p, q.s * 0.55) + 26) continue;
      q.pop = 0; vsfx.pop(this.popN++); for (let i = 0; i < 5; i++) { const a = i * 1.256 + 0.4; this.puffs.add(q.p, Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.2, 0.09, 0.5, 0xffd3df); }
      return true;
    }
    return false;
  }

  // ---------------- stroking (and patting him, any time) ----------------
  rub(x0, y0, x1, y1, first = false) {
    const g = this.guy, R = Math.max(46, innerHeight * 0.088), d = Math.hypot(x1 - x0, y1 - y0);
    const got = g.wipe(x0, y0, x1, y1, R, first ? 0.6 : 1);
    const c = project(this.tmp.set(HIM, 1.4, 0.8)); g.pull.x = clamp((x1 - c.x) / (innerHeight * 0.25), -1, 1); g.pull.y = clamp((y1 - c.y) / (innerHeight * 0.25), -1, 1);
    g.pull.k = g.near(x1, y1, 40) ? 1 : 0; this.rubV = Math.min(1, (this.rubV || 0) + d / 260);
    if (first && g.pull.k) { g.pat(0.6); vsfx.purr(); }
    // (patting or rubbing one spot over and over still soothes all of him, so she is never stuck looking for the last bit)
    if (this.phase === 'stroke' && g.pull.k) g.coolAll(first ? 0.13 : Math.min(0.05, (d / innerHeight) * 0.09));
    if (got > 0) { this.stroked = (this.stroked || 0) + got; if (Math.random() < 0.3) vsfx.purr(); }
  }
  patHim(x, y) { const g = this.guy, c = project(this.tmp.set(HIM, 1.4, 0.8)); g.pull.x = clamp((x - c.x) / (innerHeight * 0.25), -1, 1); g.pull.y = clamp((y - c.y) / (innerHeight * 0.25), -1, 1); g.pull.k = 0.8; g.pat(1); vsfx.hum(); if (this.phase === 'sleep' && this.hearts.count() < 6) this.heart(0.44); }
  stroking(dt) {
    const g = this.guy; this.rubV = Math.max(0, (this.rubV || 0) - dt * 3.2);
    if (this.f.on && this.f.what === 'stroke') vsfx.stroke(this.rubV);
    if (this.phase !== 'stroke') return;
    const c = g.cooled(); g.mood = Math.max(g.mood, 0.62 + 0.36 * clamp(c / 0.68));
    if (c > 0.68) this.allCalm();
  }

  // ---------------- smoke clouds to sweep away (Level 1, every second round) ----------------
  makeSmog() {
    const at = [[-1.5, 2.75], [-0.75, 3.55], [0.75, 3.5], [1.6, 2.55], [1.75, 1.35]];
    this.smogs = at.map(([x, y], i) => {
      const th = makeThing('smog', 0.72); th.g.traverse((o) => { if (o.isMesh && !o.userData.outline) { o.material = this.smogMat ||= toonUnique(0xb5a6bd, { vertexColors: true }); } });
      const from = this.guy.at('crater'); th.g.position.copy(from); th.g.scale.setScalar(0.01); this.root.add(th.g);
      return { g: th.g, th, to: new T.Vector3(HIM + x, y, 1.35), k: 0, i, gone: false, life: 1 };
    });
    this.guy.huff(0.8); vsfx.huff(0.7); this.step('smog');
  }
  sweep(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1e-6;
    for (const s of this.smogs) {
      if (s.gone || s.k < 0.35) continue;
      const c = project(s.g.position), t = clamp(((c.x - x0) * dx + (c.y - y0) * dy) / L), r = screenRadius(s.g.position, 0.62) + 22;
      if (Math.hypot(c.x - x0 - dx * t, c.y - y0 - dy * t) > r) continue;
      s.gone = true; s.vx = clamp(dx / 30, -2, 2); vsfx.puff(this.popN++); this.guy.pat(0.3);
      for (let i = 0; i < 9; i++) this.puffs.add(this.tmp.copy(s.g.position).add(this.tmp2.set(rnd(-0.4, 0.4), rnd(-0.2, 0.25), 0.1)), rnd(-0.8, 0.8) + s.vx, rnd(-0.2, 0.9), rnd(0, 0.5), rnd(0.14, 0.27), rnd(0.6, 1.0), i % 2 ? 0xe9dfec : 0xc9bccf);
    }
  }
  smogging(dt) {
    let left = 0;
    for (const s of this.smogs) {
      if (s.gone) { if (s.g.visible) { s.life -= dt * 7; if (s.life <= 0) s.g.visible = false; else s.g.scale.setScalar(0.6 + 0.4 * s.life); } continue; }
      left++; s.k += (1 - s.k) * Math.min(1, dt * 5); const w = Math.sin(this.now * 1.1 + s.i * 1.7);
      s.g.position.lerp(this.tmp.copy(s.to).add(this.tmp2.set(w * 0.08, Math.cos(this.now * 0.9 + s.i) * 0.07, 0)), Math.min(1, dt * 4.5)); s.g.scale.setScalar(s.k);
    }
    if (this.phase === 'smog') { this.guy.mood = Math.max(this.guy.mood, 0.62 + 0.06 * (this.smogs.length - left)); if (!left) this.step('stroke'); }
  }

  // ---------------- things to give him (Levels 2 and 3) ----------------
  offer(kinds, right) {
    this.right = right; this.phase = 'choose';
    // (the right one is not always in the same place)
    const list = kinds.slice(), turn = (this.round * 2 + 1) % kinds.length; for (let i = 0; i < turn; i++) list.push(list.shift());
    // (what flies hangs in the air over the grass, clear of what stands on it)
    const at = PLACE[kinds.length], air = list.filter((k) => FLIES[k]), land = list.filter((k) => !FLIES[k]);
    this.things = list.map((kind, i) => {
      const fly = FLIES[kind], j = (fly ? air : land).indexOf(kind), th = makeThing(kind, SIZE[kind]); let x;
      if (kinds.length === 2) x = at.g[i]; else if (fly) x = air.length === 1 ? 2.2 : [1.62, 3.0][j]; else x = land.length === 1 ? 1.5 : at.g[j];
      th.home.set(x, fly ? at.y + (j ? 0.6 : 0) : th.lift, 1.25); th.g.position.copy(th.home); th.scale = 0.01; th.g.scale.setScalar(0.01); this.root.add(th.g); th.wait = i * 0.1; th.front = kind === 'friend' ? 2.2 : CARRY; return th;
    });
    this.cue();
  }
  think(kind) { const g = this.thought = makeThought(kind); g.position.set(HIM + 2.05, 3.25, 0.2); g.scale.setScalar(0.01); g.userData.to = 0.72; this.root.add(g); }
  thingAt(x, y) {
    let best = null, bd = 1;
    for (const th of this.things) { if (th.gone || th.busy || th.scale < 0.4) continue; const c = project(th.g.position), d = Math.hypot(c.x - x, c.y - y) / (screenRadius(th.g.position, Math.max(th.half, th.lift, 0.5)) + 34); if (d < bd) { bd = d; best = th; } }
    return best;
  }
  grab(th, x, y, come = false) {
    th.off = new T.Vector3(); th.snap = 0;
    const f = this.f; f.what = 'thing'; f.thing = th; th.held = true; th.moving = null;
    const c = project(th.g.position); f.ox = c.x - x; f.oy = c.y - y; f.come = come; vsfx.lift(); this.carry();
  }
  // The thing goes exactly where her finger goes. It stays under the finger while it comes forward to the plane in
  // front of him (the depth eases in working(), her finger's place on the screen does not). While it is helping him it
  // also finds its own best spot near her finger: the straw his mouth, the cloud and the sun beside his face, not on it.
  carry(dt = 0) {
    const f = this.f, th = f.thing; if (!th || f.come) return;      // (she pressed on him: it comes to him, see working())
    th.z = (th.z ?? th.g.position.z) + (th.front - (th.z ?? th.g.position.z)) * Math.min(1, dt * 12);
    const p = this.plane(f.x + f.ox, f.y + f.oy, th.z), low = th.lift + 0.02, job = this.job && this.job.th === th;
    if (p.y < low) p.y = low;
    if (job && th.kind === 'drink') {
      const v = this.sipSpot(th, this.tmp2); if (dt) { const near = this.phase === 'job' && Math.hypot(p.x - v.x, p.y - v.y) < (th.snap > 0.3 ? 1.75 : 1.35); th.snap += ((near ? 1 : 0) - th.snap) * Math.min(1, dt * 9); if (near && th.snap > 0.985) th.snap = 1; }
      p.lerp(v, th.snap);
    } else if (job) { if (dt) th.off.lerp(this.beside(th, this.tmp2.copy(p)).sub(p), Math.min(1, dt * 8)); p.add(th.off); }
    th.g.position.copy(p);
    if (this.phase === 'choose' && f.far > 12) { if (this.reaches(th)) { if (th.kind === this.right) this.accept(th); else this.refuse(th); } }
  }
  // where the cloud or the sun may be so that his face stays in full view: the cloud over his head, the sun round his cheeks
  beside(th, p) {
    if (th.kind === 'rain') { p.y = Math.max(p.y, 3.3); return p; }
    if (th.kind !== 'sun') return p;
    const cx = HIM, cy = 1.55, rx = 1.08 + th.half, ry = 0.95 + th.lift; let dx = (p.x - cx) / rx, dy = (p.y - cy) / ry, d = Math.hypot(dx, dy); if (d >= 1) return p;
    const side = dx < -0.12 ? -1 : 1; let a = Math.atan2(dy, Math.abs(dx) + 0.25); a = clamp(a, -0.1, 1.25); p.x = cx + side * Math.cos(a) * rx; p.y = cy + Math.sin(a) * ry; return p;
  }
  reaches(th) {
    const c = project(th.g.position), h = project(this.tmp.set(HIM, 1.5, 1.2)), k = screenRadius(this.tmp, 1);
    return Math.abs(c.x - h.x) < k * 1.75 && c.y < h.y + k * 2.0;
  }
  letGo(tap) {
    const f = this.f, th = f.thing; f.thing = null; if (!th) return; th.held = false;
    if (this.phase === 'choose') { if (tap || this.reaches(th)) { if (th.kind === this.right) this.accept(th, true); else this.refuse(th, tap); } else { th.moving = th.home; vsfx.set(); } return; }
    if (this.phase === 'lead') { this.cuddle(th); return; }
    if (this.phase === 'job' && tap && th.kind === 'drink') this.sips(0.2);
    if (this.phase === 'job' && tap && (th.kind === 'rain' || th.kind === 'sun')) th.linger = 0.45;
  }
  refuse(th) {
    const f = this.f; if (f.thing === th) { f.thing = null; f.what = 'none'; } th.held = false; this.guy.shake(); this.guy.pat(0.4);
    this.wrongN = (this.wrongN || 0) + 1; th.moving = th.home; this.redirect('Try another one!', {}); vsfx.hum();
    const w = this.things.find((x) => x.kind === this.right); if (w) this.lightUp(w);
  }
  accept(th, glide = false) {
    this.clearHints(); fx.clearHands(); this.job = { th, done: 0 }; this.guy.pant = false; this.guy.shiver = 0; vsfx.hum();
    this.dropThought(); for (const x of this.things) if (x !== th && !x.gone) this.away(x);
    const k = th.kind;
    if (k === 'friend') { this.phase = 'lead'; if (!this.f.on || this.f.thing !== th) { th.held = false; this.cuddle(th); } return; }      // (she carries him all the way; when she lets go, or he is there, he walks)
    if (k === 'blanket') { if (this.f.thing === th) { this.f.thing = null; } th.held = false; this.layBlanket(th); return; }
    if (!glide) this.shown?.add('job' + k); this.step('job');      // (she is already doing it: no hand needed)
  }
  dropThought() { if (this.thought) this.thought.userData.to = 0; }
  away(x) { x.gone = true; x.busy = true; x.leaving = 0; }
  // where a thing waits while she is not holding it
  resting(th) { const v = this.tmp2; if (th.kind === 'rain') return v.set(HIM + 0.1, 3.62, CARRY); if (th.kind === 'sun') return v.set(HIM + 1.75, 2.6, CARRY); return this.sipSpot(th, v); }
  sipSpot(th, v) { const m = this.guy.at('mouth', v), s = th.s; v.set(m.x - 0.02 * s, m.y - 1.0 * s, m.z + 0.62 * s).sub(th.offset); return v; }

  working(dt) {
    const f = this.f, g = this.guy, j = this.job; let raining = false, sun = 0;
    if (j && this.phase === 'job') {
      const th = j.th, held = th.held && f.on; th.linger = Math.max(0, (th.linger || 0) - dt);
      if (!held || f.come) { const v = this.resting(th); if (f.come && held && th.kind === 'rain') { v.x = clamp(this.plane(f.x, f.y, CARRY).x, HIM - 1.4, HIM + 1.4); } this.drift(th.g.position, v, dt, 9); th.z = th.g.position.z; }
      if (held) this.idle = 0;
      const p = th.g.position, on = held || th.linger > 0;
      if (th.kind === 'rain') {
        raining = on && this.reaches(th);
        if (raining) { const c = project(p); g.column(c.x, c.y - 10, screenRadius(p, 1.05), dt * 0.95); g.coolAll(dt * 0.12); this.tss = (this.tss || 0) + dt; if (this.tss > 0.5) { this.tss = 0; vsfx.tss(); this.air.add(this.tmp.set(p.x + rnd(-0.6, 0.6), rnd(1.9, 2.5), 1.3), rnd(-0.2, 0.2), 0.9, 0.1, 0.34, 1.3); } }
        j.done = g.cooled() / 0.86;
      } else if (th.kind === 'sun') {
        const c = project(p), h = project(this.tmp.set(HIM, 1.4, 1)), near = clamp(1.6 - Math.hypot(c.x - h.x, c.y - h.y) / screenRadius(this.tmp, 1.9), 0, 1);
        if (on && near > 0) { sun = near; g.wipe(c.x, c.y, c.x + 1, c.y, screenRadius(p, 1.5), dt * 2.6 * near); g.coolAll(dt * 0.5 * near); }
        j.done = g.cooled() / 0.9; g.shiver = (1 - clamp(j.done)) * (on ? 0.5 : 1);
      } else if (th.kind === 'drink') {
        const near = p.distanceTo(this.sipSpot(th, this.tmp2)) < 0.16;       // (the straw is at his mouth)
        const sip = held && near && f.t > 0.15; g.sip += ((sip || th.gulp > 0 ? 0.5 + 0.5 * Math.sin(this.now * 13) : 0) - g.sip) * Math.min(1, dt * 14); th.gulp = Math.max(0, (th.gulp || 0) - dt);
        if (sip) this.sips(dt * 0.36);
        const d = th.g.userData.model.userData.parts?.drink; if (d) { d.userData.y0 ??= d.position.y + 0.045; const q = 1 - clamp(j.done); d.position.y += (d.userData.y0 - 0.27 * (1 - q) - d.position.y) * Math.min(1, dt * 8); const w = 0.55 + 0.45 * Math.sqrt(q); d.scale.set(w, 1, w); }
      }
      if (this.phase === 'job' && !g.special) { const d = clamp(j.done); g.mood = Math.max(g.mood, this.mood0 + (0.85 - this.mood0) * d); if (g.worry) g.worry = Math.max(0.01, 1 - d); if (g.boiling) g.boiling = Math.max(0.01, 1 - d); }      // (she sees it help)
      if (j.done >= 1) this.jobDone(th);
    }
    vsfx.rain(raining ? 1 : 0); vsfx.warm(sun);
    if (j && j.th.kind === 'rain') { const p = j.th.g.position; this.rain.update(dt, raining, this.tmp.set(p.x, p.y - 0.3, 1.75), 0.7, (x) => Math.abs(x - HIM) < 1.5 ? 0.42 + rnd(0, 0.3) : 0.03, () => { if (Math.random() < 0.3) vsfx.drop(this.popN++); }); }
    // props: come in, bob, go home, leave
    this.sweat.update(dt, g.boiling && (this.phase === 'choose' || (this.phase === 'job' && j.done < 0.3)));
    for (const th of this.things) {
      if (th.wait > 0) { th.wait -= dt; continue; }
      // (the cloud and the sun have helped: they stay with her finger a little longer, then drift up and away)
      if (th.spent !== undefined && !th.gone) { th.spent += dt; if (!(th.held && f.on && f.thing === th) || th.spent > 1.3) { if (f.thing === th) { f.thing = null; f.what = 'none'; } th.held = false; this.away(th); } }
      if (th.drizzle) th.drizzle.update(dt, !raining && !th.gone && th.spent === undefined);
      if (th.gone) { if (th.leaving !== undefined && th.g.visible) { th.leaving += dt; const long = th.spent === undefined ? 0.55 : 0.9, k = 1 - clamp(th.leaving / long); if (th.spent !== undefined) th.g.position.y += dt * 1.3 * (1 - k + 0.2); th.g.scale.setScalar(Math.max(0.001, k * k * (3 - 2 * k))); th.g.visible = k > 0; } continue; }
      th.scale += ((th.held && !(this.job && this.job.th === th) ? 1.06 : 1) - th.scale) * Math.min(1, dt * 10); th.pulse = Math.max(0, (th.pulse || 0) - dt); th.g.scale.setScalar(th.scale * (1 + 0.1 * Math.abs(Math.sin((th.pulse / 1.6) * Math.PI * 2))));
      if (th.held && f.on && f.thing === th && !f.come) { this.carry(dt); if (this.phase === 'lead' && th.g.position.x < HIM + 0.7) { f.thing = null; f.what = 'none'; th.held = false; this.cuddle(th); continue; } }
      if (th.moving) { this.drift(th.g.position, th.moving, dt, 7); if (th.g.position.distanceTo(th.moving) < 0.01) { th.g.position.copy(th.moving); th.moving = null; } }
      else if (!th.held && th.floats && this.phase === 'choose') th.g.position.y = th.home.y + Math.sin(this.now * 1.6 + th.bob) * 0.06;
      if (th.floats) th.g.rotation.z = Math.sin(this.now * 1.2 + th.bob) * 0.05;
    }
    const q = this.thought; if (q) { const s = q.scale.x + (q.userData.to - q.scale.x) * Math.min(1, dt * 8); q.scale.setScalar(Math.max(0.001, s)); q.position.y = 3.25 + Math.sin(this.now * 1.3) * 0.04; q.userData.icon.rotation.y = Math.sin(this.now * 1.1) * 0.35; if (q.userData.to === 0 && s < 0.02) { this.root.remove(q); this.thought = null; } }
  }
  // eases p toward `to`, never faster than 9 units a second
  drift(p, to, dt, k) { const d = p.distanceTo(to); if (d > 1e-4) p.lerp(to, Math.min(1, dt * k, (9 * dt) / d)); }
  sips(k) { const j = this.job; j.done = Math.min(1, j.done + k); j.th.gulp = Math.max(j.th.gulp || 0, 0.16); if (this.guy.heat) this.guy.coolAll(k * 0.8); vsfx.sip(j.done); }
  jobDone(th) {
    const sky = th.kind === 'rain' || th.kind === 'sun'; if (!sky) { if (this.f.thing === th) { this.f.thing = null; this.f.what = 'none'; } th.held = false; } this.guy.shiver = 0; this.guy.boiling = 0; this.guy.pant = false; this.guy.sip = 0; this.guy.worry = 0; this.guy.heat = 0; this.heat0 = 0; th.busy = true; vsfx.hum();
    if (sky) th.spent = 0;
    else if (th.kind === 'drink') { vsfx.gulp(); this.keep(th, new T.Vector3(HIM + CUP[0], th.lift * CUPK, CUP[1]), CUPK); }
    this.afterJob();
  }
  // things that stay with him: they glide to their place by his side
  // (the straw is turned to the side, out of his friend's way)
  keep(th, to, size = 1) { th.gone = true; delete th.leaving; this.kept.push(th); const a = th.g.position.clone(); this.s.anim(0.8, (e, p) => { th.g.position.lerpVectors(a, to, e); th.g.position.y += Math.sin(p * Math.PI) * 0.35; th.g.position.z += Math.sin(p * Math.PI) * 0.8; th.g.scale.setScalar(1 + (size - 1) * e); th.g.rotation.y = (-Math.PI / 2) * e; }, Ease.inOut).then(() => vsfx.set()); }
  afterJob() { if (this.level === 1) { this.mood0 = this.guy.mood; this.breathe(0.75, { cue: false }); this.step('breathe'); this.sour = null; } else this.allCalm(); }

  // His friend goes down onto the grass and walks round the front of him, feet and all, to sit close; they lean on each
  // other. He keeps to a path between his paws and the cup. The next thing is there for her while he is on his way.
  cuddle(th) {
    if (this.friend === th) return; this.phase = 'rest'; const g = this.guy, o = th.g, face = o.userData.model.userData.face, turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
    if (this.f.thing === th) { this.f.thing = null; this.f.what = 'none'; } th.held = false; th.gone = true; delete th.leaving; this.kept.push(th); this.friend = th; this.friendD = SNUG;
    const a0 = Math.atan2(o.position.x - HIM, o.position.z), d0 = Math.max(PATH, Math.hypot(o.position.x - HIM, o.position.z)), way = [], len = [0];
    for (let i = 0; i <= 48; i++) { const k = i / 48, q = a0 + (SIDE - a0) * k, near = clamp(k * 4), d = d0 + (PATH - d0) * near * near * (3 - 2 * near) + (SNUG - PATH) * clamp((k - 0.8) / 0.2); way.push([HIM + Math.sin(q) * d, Math.cos(q) * d]); if (i) len.push(len[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1])); }
    const L = len[48], y0 = o.position.y, y1 = th.lift * FRIEND, k0 = o.scale.x, fall = y0 > y1 + 0.05 ? clamp(Math.sqrt((y0 - y1) / 3.2), 0.16, 0.5) : 0, dur = Math.max(0.7, L / 1.5), from = th.home.y > 0 ? o.position.clone() : null;
    this.s.wait(this.level === 2 ? 0.45 : Math.min(0.9, fall + dur * 0.5)).then(() => { g.worry = 0; g.heat = 0; this.heat0 = 0; g.mood = Math.max(g.mood, 0.8); g.feel('happy'); this.afterJob(); this.s.wait(2.2).then(() => { if (g.special === 'happy') g.feel(null); }); });
    (async () => {
      if (fall) await this.s.anim(fall, (e, p) => { o.position.set(from.x + (way[0][0] - from.x) * p, y0 + (y1 - y0) * p * p, from.z + (way[0][1] - from.z) * p); }, (p) => p);
      let r0 = o.rotation.y; o.rotation.z = 0;
      await this.s.anim(dur, (e, p) => {
        // (sets off and stops softly, one even pace between)
        const R = 0.14, m = 1 / (1 - R), q = p < R ? (m * p * p) / (2 * R) : p > 1 - R ? 1 - (m * (1 - p) * (1 - p)) / (2 * R) : m * (p - R / 2), want = q * L; let i = 0; while (i < 47 && len[i + 1] < want) i++;
        const u = clamp((want - len[i]) / Math.max(1e-6, len[i + 1] - len[i])), A = way[i], B = way[i + 1], ahead = Math.atan2(B[0] - A[0], B[1] - A[1]);
        o.position.set(A[0] + (B[0] - A[0]) * u, y0 + (y1 - y0) * (fall ? 1 : clamp(p * 4)), A[1] + (B[1] - A[1]) * u);
        // (he looks where he walks, but never turns his back to her)
        const side = clamp(turn(0, ahead), -1.25, 1.25), look = side + (0.4 - side) * clamp((p - 0.8) / 0.2); r0 += turn(r0, look) * 0.16; o.rotation.y = r0; o.scale.setScalar(k0 + (FRIEND - k0) * clamp(p * 1.6));
      }, (p) => p);
      this.snug = true; const r1 = o.rotation.y; this.s.anim(0.5, (e) => { o.rotation.y = r1 + turn(r1, 0.4) * e; o.rotation.z = -0.13 * e; }, Ease.out);
      if (face) setFace(face, 'joy'); g.lean = -0.09; g.pat(0.8); vsfx.purr(); this.heart(0.42, -0.9); this.heart(0.36, -0.3);
      this.s.wait(1.4).then(() => { if (face && this.phase !== 'sleep') setFace(face, 'happy'); });
    })();
  }

  // he sits close and is nudged along when the volcano fills with air; while the blanket goes round he makes room for it
  snuggling(dt) {
    if (!this.snug) return; const w = this.phase === 'tuck' || (this.blanket && this.blanket.now < 0.9) ? ROOM : (this.blanket ? SNUG + 0.14 : SNUG) + 0.2 * this.guy.breath;
    this.friendD += (w - this.friendD) * Math.min(1, dt * (w === ROOM ? 7 : 12)); const p = this.friend.g.position; p.x = HIM + Math.sin(SIDE) * this.friendD; p.z = Math.cos(SIDE) * this.friendD; p.y = this.friend.lift * FRIEND;
  }

  // ---------------- the leaf blanket ----------------
  // The rolled leaf is set down against him, then rolls out to both sides round his foot: the roll gets thinner as the
  // leaf leaves it, until only the leaf is there. She can pull it up as soon as it lies down.
  layBlanket(th) {
    const g = this.guy; g.tucked = true; g.lean = 0; g.out[0] = g.out[1] = 0; g.feel('sleepy'); th.gone = true; delete th.leaving; this.phase = 'rest';
    const b = this.blanket = makeBlanket(g); b.want = 0; b.now = 0; b.wide = 0.02; b.set(0); b.mesh.visible = false; const half = th.half / 2.1 / 1.95;      // (half the roll, as a share of the leaf's full wrap)
    const to = b.edge(new T.Vector3()); to.y = th.lift; to.z += 0.04; const a = th.g.position.clone(), k0 = th.g.scale.x, r0 = th.g.rotation.z;
    this.s.anim(Math.max(0.42, a.distanceTo(to) / 5.5), (e, p) => { th.g.position.lerpVectors(a, to, e); th.g.position.z += Math.sin(p * Math.PI) * 0.45; th.g.scale.setScalar(k0 + (1 - k0) * e); th.g.rotation.z = r0 * (1 - e); }, Ease.inOut).then(() => {
      b.mesh.visible = true; vsfx.leaf(); this.job = { th, done: 0 }; this.step('tuck');
      this.s.anim(1.15, (e, p) => {
        b.wide = 0.6 * half + (1 - 0.6 * half) * e; b.dirty = true; const thin = 1 - 0.62 * clamp(p / 0.62); th.g.scale.set(1 - 0.35 * clamp(p / 0.62), thin, thin); th.g.position.y = th.lift * thin + 0.02; th.g.visible = p < 0.62 && b.now < 0.12;
      }, Ease.inOut).then(() => { b.wide = 1; b.dirty = true; th.g.visible = false; });
    });
  }
  nearEdge(x, y) { const c = project(this.blanket.edge(this.tmp)); return Math.abs(c.y - y) < 130 && Math.abs(c.x - x) < screenRadius(this.tmp, 2.4); }
  // how far up the blanket must be for its edge to lie at this height on the screen (so it keeps to her finger)
  pullTo(y) { let a = 0, b = 1; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (project(this.blanket.edge(this.tmp, m)).y > y) a = m; else b = m; } return (a + b) / 2; }
  drawBlanket() { const b = this.blanket; if (b.dirty || Math.abs(b.now - b.p) > 0.0015) { b.dirty = false; if (Math.abs(b.now - (this.leafAt ?? 0)) > 0.12) { this.leafAt = b.now; vsfx.leaf(); } b.set(b.now); } }
  tucking(dt) {
    const b = this.blanket; if (!b) return;
    if (this.f.on && this.f.what === 'tuck') this.idle = 0; else b.now += (b.want - b.now) * Math.min(1, dt * 8);
    this.drawBlanket();
    if (this.phase === 'tuck' && b.now > 0.93) { b.want = 1; if (this.f.what === 'tuck') this.f.what = 'none'; this.guy.heat = 0; this.heat0 = 0; this.guy.coolAll(1); this.guy.feel(null); this.guy.mood = 0.9; this.guy.pat(0.5); vsfx.purr(); this.afterJob(); }
  }

  // ---------------- the lullaby stars ----------------
  touchStar(x, y, px = x, py = y) {
    const s = this.stars && this.stars.hit((x + px) / 2, (y + py) / 2, project, Math.max(58, innerHeight * 0.085)); if (!s || (s === this.lastStar && s.ring > 0.35)) return false;
    this.lastStar = s; s.ring = 1; const left = this.stars.list.filter((q) => !q.on).length;
    if (!s.on) { s.on = true; vsfx.star(this.starN++); this.dusk.to = Math.min(0.7, this.dusk.to + 0.015); if (left === 1 && this.phase === 'stars') { this.phase = 'rest'; this.lullaby(); } } else vsfx.star(this.starN + s.i);
    return true;
  }
  lullaby() {
    // the seven notes come back once, star by star, while he listens (she can still tap them, and his last breath is already there to hold)
    (async () => { await this.s.wait(0.6); for (let i = 0; i < 7; i++) { const s = this.stars.list[i]; s.ring = 1; vsfx.star(7 + i); await this.s.wait(0.42); } })();
    this.guy.feel('yawn'); this.s.wait(0.35).then(() => vsfx.yawn()); this.s.wait(1.5).then(() => { if (this.phase !== 'sleep') this.guy.feel(null); });
    this.fin = true; this.success(this.guy.at('top'), '', { payoff: this.s.wait(1.0), still: 0.1, watch: false });
  }

  // ---------------- a round is done ----------------
  allCalm() {
    if (this.fin) return; this.fin = true; this.phase = 'rest'; const g = this.guy, last = this.round >= this.totalRounds - 1; vsfx.stroke(0); this.bubble.show(false);
    g.mood = 1; g.pull.k = 0; const t0 = this.now;
    // the last of the stain fades and he sighs (Level 1 and the end of the night: one big yawn)
    const fade = this.s.anim(0.6, () => g.coolAll(0.06)).then(() => { g.coolAll(9); g.heat = 0; });
    if (this.level === 0 || last) { g.feel('yawn'); vsfx.yawn(); this.s.wait(1.15).then(() => { if (!last) g.feel(null); else g.feel('sleep'); }); } else vsfx.hum();
    for (let i = 0; i < 3; i++) this.s.wait(0.25 + i * 0.22).then(() => this.heart(rnd(0.34, 0.46), (i - 1) * 1.15));
    if (this.level === 0) this.flowers(1, 0.8); void t0;
    if (last) g.sleep = Math.max(g.sleep, 0.3);
    this.success(g.at('top'), '', { payoff: Promise.all([fade, this.s.wait(this.level === 0 || last ? 1.25 : 0.7)]), still: 0.15, watch: false });
  }

  // ---------------- the end: he sleeps, and puffs hearts for her ----------------
  get quietEnding() { return true; }
  get admireTime() { return 6; }
  creationView() { return { pos: new T.Vector3(-0.35, 3.0, 9.9 + this.back), look: new T.Vector3(-0.35, 1.95, 0), dur: 2.2 }; }
  creationObjects() { return []; }
  onFinale() {
    this.phase = 'sleep'; this.guy.feel('sleep'); this.dusk.to = Math.max(this.dusk.to, this.level === 2 ? 0.6 : 0.66); setMusicVolume(this.music0 * 0.4); this.sinceHeart = 9;
    this.say('Pop the hearts!'); if (this.friend) { const fc = this.friend.g.userData.model.userData.face; if (fc) setFace(fc, 'sleep'); }
    const pf = this.pip.userData.face; if (pf && this.level === 2) setFace(pf, 'sleep');
  }
  async showOff() { const v = this.creationView(); await this.glideCamera(v.pos, v.look, v.dur); }
  async admire() { await this.wait(this.admireTime); }

  // ---------------- every frame ----------------
  update(dt, t) {
    this.now = t; const f = this.f, g = this.guy; if (!g) return;
    if (this.auto) this.playAuto(dt);
    this.souring(dt);
    if (f.on) f.t += dt;
    this.breathing(dt); this.stroking(dt); this.smogging(dt); this.working(dt); this.tucking(dt); this.snuggling(dt);
    // crater smoke: dark little puffs while he is cross, pale ones as he settles, hearts when he sleeps
    this.smoke += dt; const m = g.special === 'sleep' ? 1 : g.mood;
    if (this.phase === 'sleep') { g.sleep = Math.min(1, g.sleep + dt * 0.8); this.sinceHeart += dt; if (this.sinceHeart > 0.85 && this.hearts.count() < 6 && this.hearts.free() >= 0) { this.sinceHeart = 0; this.heart(rnd(0.5, 0.62), rnd(-1.9, 1.9)); this.snoreN = (this.snoreN || 0) + 1; if (this.snoreN % 4 === 1) vsfx.snore(); } }
    else if (this.smoke > 0.32 + m * 1.3) { this.smoke = 0; this.puffs.add(this.crater(), rnd(-0.15, 0.15), rnd(0.5, 0.9) * (1.3 - 0.5 * m), rnd(0, 0.15), rnd(0.12, 0.2), rnd(1, 1.6), m > 0.6 ? 0xfff0f3 : m > 0.3 ? 0xd9cdd4 : 0xb6a3ad); }
    if (m < 0.25 && !g.special && !g.worry && !g.boiling && !this.bubble.held && this.bubble.air < 0.05 && !this.busy) { this.huffT = (this.huffT || 0) + dt; if (this.huffT > 2.6) { this.huffT = 0; g.huff(0.7); vsfx.huff(0.55); this.grumpPuff(3); } }
    g.update(dt, t); this.puffs.update(dt); this.air.update(dt); this.hearts.update(dt); this.blooms.update(dt, t); if (this.stars) this.stars.update(dt, t); this.dusk.update(dt);
  }

  // ---------------- a pretend finger for the test runs (tools/autoplay.js calls this once a second) ----------------
  autoStep(wrongFirst = false) {
    wrongFirst = !!wrongFirst;
    if (this.auto || this.dead) return; if (this.f.on && this.f.what === 'none') { this.up(); return; } const go = (pts, dur = 0.7, hold = false) => { this.auto = { pts, dur, t: 0, hold }; }, sc = (v) => { const q = project(v); return [q.x, q.y]; }, him = (x, y, z = 1.3) => sc(new T.Vector3(HIM + x, y, z));
    if (this.phase === 'breathe') { if (!this.f.on) { if (this.bubble.air < 0.06) go([sc(this.bubble.g.position), sc(this.bubble.g.position)], 0.1, true); } else if (this.bubble.air > 0.9) this.up(); return; }
    if (this.phase === 'job' || this.phase === 'choose') {
      if (this.f.on) return;
      const th = this.phase === 'job' ? this.job.th : this.things.find((x) => !x.gone && (x.kind === this.right) !== (wrongFirst && !this.wrongN)); if (!th) return;
      const to = th.kind === 'rain' ? [him(-0.8, 3.5, CARRY), him(0.8, 3.5, CARRY)] : th.kind === 'sun' ? [him(0.9, 2.3, CARRY)] : [him(0, 0.95, CARRY)];
      go([sc(th.g.position), ...to], 0.85, th.kind !== 'friend' && th.kind === this.right); return;
    }
    if (this.f.on) { this.up(); return; }
    if (this.phase === 'stroke') { const s = this.strokeN = (this.strokeN || 0) + 1, x = [-0.9, 0.9, 0, -0.45, 0.45][s % 5]; go([him(x * 0.6, 2.1), him(x, 0.75), him(x * 0.8 + 0.2, 1.9)], 0.75); }
    else if (this.phase === 'smog') { const q = this.smogs.filter((s) => !s.gone).slice(0, 2).map((s) => sc(s.g.position)); if (q.length) go([q[0], ...q], 0.5); }
    else if (this.phase === 'tuck') { const e = sc(this.blanket.edge(new T.Vector3())); go([e, [e[0], e[1] - innerHeight * 0.07]], 0.8); }
    else if (this.phase === 'stars') { const s = this.stars.list.find((q) => !q.on); if (s) go([sc(s.h.position), sc(s.h.position)], 0.1); }
  }
  playAuto(dt) {
    const a = this.auto; if (!a.t) this.down(a.pts[0][0], a.pts[0][1]); a.t += dt;
    const k = clamp(a.t / a.dur) * (a.pts.length - 1), i = Math.min(a.pts.length - 2, k | 0), q = k - i; this.move(a.pts[i][0] + (a.pts[i + 1][0] - a.pts[i][0]) * q, a.pts[i][1] + (a.pts[i + 1][1] - a.pts[i][1]) * q);
    if (a.t >= a.dur) { this.auto = null; if (!a.hold) this.up(); }
  }

  dispose() { setMusicVolume(this.music0 ?? 1); vsfx.quiet(); super.dispose(); }
}
