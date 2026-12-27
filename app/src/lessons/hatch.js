// One more egg (Dino Island). Design: docs/design/ISLANDS.md section 3; topics mt_sYpKWbq5ra "One More Each Time",
// mt_t9BICauBSI "Subitising to 5", mt_pAcaehday5 "Representing numbers with objects".
// She rubs an egg until it is warm, knocks on it, and a baby dinosaur pops out wearing its shell.
//   Level 1  one big egg at a time. Five wait in a row on the bank; each baby hops back up to where its egg was, so the
//            row turns from eggs into babies and the number card turns to one more each time.
//   Level 2  Mummy's card asks for 2, 3 or 4: she carries that many from the basket into the straw cups, rubs, knocks.
//   Level 3  two nests, their eggs laid out like the dots on a dice: she finds the one with Mummy's number and hatches it.
//            The nest she leaves is always asked for later, so no egg is ever taken away.
// The touch is all here (raw pointer events, any number of fingers): a rub warms the shell exactly where her finger is
// and tips the egg with it; a slow finger, a still one and little taps all warm it too; once it is hot a tap knocks, and
// so does going on rubbing. Lifting never loses anything.
// Babies in Levels 2 and 3 fall asleep around Mummy as one still model each (light enough for fifteen); a poke wakes them.
import * as T from '../three.js';
import { Lesson } from '../engine/lesson.js';
import { setFace } from '../engine/actors.js';
import { poke } from '../engine/react.js';
import { newPose } from '../engine/creature.js';
import { sfx } from '../engine/audio.js';
import { fx } from '../engine/fx.js';
import { setCamera, camera, project, screenToPlaneZ } from '../engine/stage.js';
import { scMesh } from '../engine/scenery.js';
import { Ease } from '../engine/tween.js';
import { COLS, TURF, EGG_R, makeBaby, makeMummy, makeSnooze, makeEgg, makeBank, makeNest, makeBasket, makeCup, makeSign, makeChips, dice } from './hatch-parts.js';
import { hsfx, stopHatchSound } from './hatch-sound.js';

const NUM = ['', 'One', 'Two', 'Three', 'Four', 'Five'], num = ['', 'one', 'two', 'three', 'four', 'five'];
const ASKS = [null, [2, 3, 2, 4, 3], [2, 3, 1, 5, 4]];
const START = [2, 3], REFILL = [[0, 1], [1, 5], [0, 4], [1, 1], null]; // Level 3: what is in the two nests, and what comes after each round
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k;
const V = (x, y, z) => new T.Vector3(x, y, z);
const minSide = () => Math.min(innerWidth, innerHeight);
const _a = new T.Vector3(), _b = new T.Vector3(), _q = new T.Quaternion(), _inv = new T.Matrix4(), _ray = new T.Raycaster(), _ndc = new T.Vector2();

export default class HatchLesson extends Lesson {
  get totalRounds() { return 5; }

  // ================================================================ the scene
  build() {
    const L = this.level, big = L === 0;
    this.goSide = big ? 'left' : 'right'; // clear of Mummy's face and of the card
    this.demoDur = 2.6;
    this.pip.visible = false; // Mummy is the audience here; Pip speaks from the caption
    this.eggS = big ? 1.45 : 0.85;
    this.babyS = big ? 1.08 : 0.64;
    this.stats = { dead: 0, worst: 0, rounds: [] };
    this.eggs = []; this.pool = []; this.family = []; this.ptrs = new Map(); this.phase = 'start';
    this.layout();

    // the bank at the back: the card, the row, Mummy
    this.bank = makeBank(L); this.bank.position.z = this.bankZ; this.bank.scale.set(1, this.bankS, 1);
    this.sign = makeSign(); this.sign.scale.setScalar(0.86); this.sign.position.set(-4.05, this.top, this.bankZ + 0.55); this.sign.rotation.y = 0.16;
    const mum = (this.mum = makeMummy());
    mum.scale.setScalar(big ? 0.8 : 0.75); mum.userData.baseScale = mum.scale.x;
    mum.position.set(this.mumX, this.top, this.bankZ + 0.1); mum.rotation.y = big ? -0.3 : -0.42;
    this.root.add(this.bank, this.sign, mum);

    this.setVolcano();
    this.live = []; // every baby that has hatched
    this.chips = makeChips(); this.root.add(this.chips);

    if (big) {
      const n = makeNest(); n.scale.setScalar(0.95); this.root.add(n);
      this.nests = [{ g: n, x: 0, z: 0, y: 0.125, s: 0.95, slots: [[0, 0]], eggs: [] }];
      this.row = [0, 1, 2, 3, 4].map((i) => V(-2.52 + i * 1.21, this.top, this.bankZ + 0.78));
      this.sign.userData.S.row = true; this.sign.userData.draw();
      this.wait5 = this.row.map((p, i) => { const e = this.newEgg(i); this.setEgg(e, p); e.state = 'row'; e.g.rotation.y = i * 1.1; return e; });
      this.toNest(this.wait5[0], this.nests[0], 0, null);
    } else if (L === 1) {
      const n = makeNest(); n.position.set(-1.52, 0, 0.2); this.root.add(n);
      this.nests = [{ g: n, x: -1.52, z: 0.2, y: 0.125, s: 1, slots: [], eggs: [] }];
      const b = (this.basket = makeBasket()); b.position.set(1.72, 0, 0.3); b.scale.setScalar(0.94); this.root.add(b);
      this.spots = [[-0.75, 0.28], [0, 0.42], [0.75, 0.28], [-0.37, -0.38], [0.37, -0.38]].map(([x, z]) => ({ p: V(1.72 + x * 0.96, 0.19, 0.3 + z * 0.94), egg: null }));
      this.cups = [0, 1, 2, 3].map(() => { const c = makeCup(); c.visible = false; c.scale.setScalar(0.86); this.root.add(c); return c; });
      this.ci = 0;
      this.spots.forEach((s) => { const e = this.newEgg(this.ci++); this.setEgg(e, s.p); e.state = 'basket'; e.spot = s; s.egg = e; e.g.rotation.y = this.ci * 1.3; });
      this.setCups(ASKS[1][0], true);
    } else {
      this.nests = [-1.62, 1.62].map((x) => { const n = makeNest(); n.position.set(x, 0, 0.1); n.rotation.y = x; this.root.add(n); return { g: n, x, z: 0.1, y: 0.125, s: 1, slots: [], eggs: [] }; });
      this.ci = 0;
      START.forEach((c, i) => this.fill(this.nests[i], c, true));
    }
    // where the sleepers lie: closest to Mummy first
    if (!big) {
      const M = this.mumX, f = this.bankZ + 0.98, b = this.bankZ - 0.12;
      this.beds = [[0, f + 0.3], [-0.92, f], [0.92, f], [-1.68, f], [1.68, f], [-1.3, b], [1.32, b], [-2.44, f], [-2.06, b], [2.08, b], [-3.2, f], [-2.82, b], [-3.96, f], [-3.58, b], [-4.72, f]].map(([x, z]) => V(M + x, this.top, z));
    }
    this.cam = this.view('play');
    setCamera(this.cam.pos, this.cam.look);
    // touch: raw events, so nothing stands between her finger and the shell
    const cv = document.getElementById('c'), on = (n, f) => { cv.addEventListener(n, f); this.offs.push(() => cv.removeEventListener(n, f)); };
    on('pointerdown', (e) => this.down(e)); on('pointermove', (e) => this.move(e)); on('pointerup', (e) => this.up(e)); on('pointercancel', (e) => this.up(e));
    const rs = () => { this.cam = this.view(this.viewName || 'play'); setCamera(this.cam.pos, this.cam.look); };
    window.addEventListener('resize', rs); this.offs.push(() => window.removeEventListener('resize', rs));
    this.offs.push(stopHatchSound);
  }

  // The far volcano is seen between the card and Mummy, not growing out of her head or cut in half by the caption.
  setVolcano() {
    const v = this.meadow.children.find((o) => o.position.z < -28 && o.position.z > -29 && Math.abs(o.position.x - 8.6) < 0.5);
    if (v) v.position.x = this.level ? -7 : 5.6;
  }

  // How far back the bank stands depends on the window: far enough for its whole length to be in the picture.
  layout() {
    this.bankS = 0.78;
    this.top = TURF * this.bankS;
    this.mumX = this.level ? 2.75 : 3.92; // (Level 1: far enough from the last egg to nod without touching it)
    const tv = Math.tan(T.MathUtils.degToRad(camera.fov / 2)), th = tv * camera.aspect, L = this.level;
    this.shot = [{ x: 0, y: 1.5, h: 4.5, w: 4.2, tilt: 0.2 }, { x: 0.08, y: 1.42, h: 4.35, w: 6.6, tilt: 0.3 }, { x: 0, y: 1.42, h: 4.35, w: 6.6, tilt: 0.33 }][L];
    this.dist = Math.max(this.shot.h / 2 / tv, this.shot.w / 2 / th);
    this.bankZ = -Math.max(3.95, 5.35 / th - this.dist * Math.cos(this.shot.tilt) + 0.75);
  }
  view(name) {
    this.viewName = name;
    const tv = Math.tan(T.MathUtils.degToRad(camera.fov / 2)), th = tv * camera.aspect;
    const at = (x, y, z, h, w, tilt) => { const d = Math.max(h / 2 / tv, w / 2 / th); return { pos: V(x, y + d * Math.sin(tilt), z + d * Math.cos(tilt)), look: V(x, y, z) }; };
    const lift = (h, w) => Math.max(0, w / 2 / th * tv - h / 2) * 0.85; // (a squarer window shows more sky, not more ground)
    if (name === 'end') return this.level === 0 ? at(this.mumX - 0.55, this.top + 1.18 + lift(4.2, 6), this.bankZ + 0.4, 4.2, 6, 0.24) : at(1.42, this.top + 1.3 + lift(4.4, 8.9), this.bankZ + 0.6, 4.4, 8.9, 0.16);
    const s = this.shot;
    return at(s.x, s.y, 0, s.h, s.w, s.tilt);
  }
  look(name, dur = 0.8) { this.cam = this.view(name); return this.glideCamera(this.cam.pos, this.cam.look, dur); }

  // ================================================================ eggs
  newEgg(ci) {
    let e = this.pool.pop();
    if (!e) { const g = makeEgg(); g.scale.setScalar(this.eggS); this.root.add(g); e = { g, u: g.userData }; }
    Object.assign(e, { ci: ci % 5, state: 'wait', heat: 0, shown: 0, cracks: 0, hot: false, budget: 0.2, tokn: 0, lx: 0, lz: 0, vx: 0, vz: 0, px: 0, pz: 0, sq: 0, sv: 0, hit: 0, touchT: 0, hop: Math.random() * 1.2, ph: Math.random() * 6, nest: null, spot: null, path: 0, knockT: 0, rubbed: 0 });
    e.g.visible = true; e.g.scale.setScalar(this.eggS); e.g.rotation.set(0, 0, 0);
    e.u.body.position.set(0, 0, 0); e.u.body.quaternion.identity();
    e.u.color(COLS[e.ci].egg); e.u.crack(0);
    for (const s of e.u.u.uSpots.value) s.set(0, -9, 0, 0);
    e.u.u.uHeat.value = 0; e.u.u.uHit.value = 0;
    this.eggs.push(e);
    return e;
  }
  freeEgg(e) { e.g.visible = false; e.state = 'gone'; this.eggs = this.eggs.filter((x) => x !== e); this.pool.push(e); }
  setEgg(e, p) { e.g.position.copy(p); }
  slotPos(n, i) { const [x, z] = n.slots[i]; return V(n.x + x * n.s, n.y * n.s, n.z + z * n.s); }

  // Roll through the air to a place: it turns about its own middle, end over end, the way it travels.
  async fly(e, to, { h = 0.7, dur = 0.7, turns = 1, delay = 0, quiet = false, over = false } = {}) {
    const tok = (e.fly = {}), from = e.g.position.clone(), body = e.u.body;
    const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1, axis = V(dz / l, 0, -dx / l).applyQuaternion(_q.copy(e.g.quaternion).invert());
    const q = new T.Quaternion();
    if (delay) await this.wait(delay);
    if (e.fly !== tok) return false;
    await this.s.anim(dur, (_, p) => {
      if (e.fly !== tok) return;
      const m = over ? p * p * (3 - 2 * p) : p * (1.25 - 0.25 * p); // (over: up first and down last, clear of the eggs in between)
      e.g.position.lerpVectors(from, to, m); e.g.position.y += 4 * p * (1 - p) * h;
      this.roll(e, q.setFromAxisAngle(axis, Ease.inOut(p) * turns * Math.PI * 2));
    });
    if (e.fly !== tok) return false;
    e.fly = null; e.g.position.copy(to); this.roll(e, q.identity());
    if (quiet) return true; // (rolling on)
    e.sv = -2.6; e.vz += (dx > 0 ? -1 : 1) * 0.9; // sinks into the straw and rocks to rest
    hsfx.nestle();
    return true;
  }
  roll(e, q) { const b = e.u.body; b.quaternion.copy(q); b.position.set(0, 0.5, 0).sub(_a.set(0, 0.5, 0).applyQuaternion(q)); }

  toNest(e, n, slot, fly, put = true) {
    e.nest = n; e.slot = slot; e.state = 'nest'; e.spot = null;
    if (!n.eggs.includes(e)) n.eggs.push(e);
    const p = this.slotPos(n, slot);
    if (!fly) { if (put) this.setEgg(e, p); return Promise.resolve(true); }
    return this.fly(e, p, fly);
  }
  // Level 3: n eggs roll in from the side, into the pattern on a dice
  fill(nest, n, now = false) {
    nest.slots = dice(n).map(([a, b]) => [a * 0.49, b * 0.48 + 0.02]);
    const side = Math.sign(nest.x);
    // (they come in one behind the other, the far places first, so no egg rolls through another)
    const order = nest.slots.map((p, i) => i).sort((a, b) => side * (nest.slots[a][0] - nest.slots[b][0]) || a - b);
    order.forEach((i, k) => {
      const e = this.newEgg(this.ci++);
      e.g.rotation.y = i * 1.4;
      if (!now) this.setEgg(e, V(side * (6.2 + k * 0.8), 0.02, nest.z + 0.4 + nest.slots[i][1] * 0.5));
      this.toNest(e, nest, i, now ? null : { h: 0.9, dur: 0.85, turns: 2 });
    });
  }
  // Level 2: the nest gets as many straw cups as Mummy asks for
  setCups(n, now = false) {
    const N = this.nests[0], old = N.slots.length;
    N.slots = { 2: [[-0.42, 0.06], [0.42, 0.06]], 3: [[-0.42, 0.26], [0.42, 0.26], [0, -0.42]], 4: [[-0.42, 0.34], [0.42, 0.34], [-0.42, -0.42], [0.42, -0.42]] }[n];
    this.cups.forEach((c, i) => {
      if (i >= n) { if (c.visible) this.s.anim(0.4, (e) => { c.position.y = mix(0.1, -0.12, e); }, Ease.inOut).then(() => { c.visible = false; }); return; }
      const to = this.slotPos(N, i); to.y = 0.1;
      if (now) { c.position.copy(to); c.visible = true; return; }
      if (i >= old || !c.visible) { c.position.set(to.x, -0.12, to.z); c.visible = true; }
      this.s.tween(c.position, { x: to.x, y: to.y, z: to.z }, 0.5, Ease.inOut);
    });
  }

  // ================================================================ rounds
  startRound(r) {
    this.stats.rounds.push(0); this.roundT = performance.now();
    this.done = this.opened = this.taps = 0; this.easy = false;
    if (this.level === 0) {
      this.ask = r + 1; this.phase = 'egg'; this.nest = this.nests[0];
      if (r === 0) this.cue();
      else this.s.wait(1.5).then(() => { if (this.round === r && !this.busy) { const e = this.egg(); if (e && !e.hot) this.prompt(); } });
      return;
    }
    this.ask = ASKS[this.level][r];
    this.sign.userData.S.lit = this.level === 2 ? this.ask : 0;
    this.turnCard(this.ask);
    if (this.level === 1) {
      this.phase = 'put'; this.nest = this.nests[0];
      if (r > 0) { this.setCups(this.ask); this.restock(); }
    } else {
      this.phase = 'pick'; this.nest = null;
      if (r > 0) { const f = REFILL[r - 1]; if (f) this.fill(this.nests[f[0]], f[1]); }
      this.right = this.nests.findIndex((n) => n.slots.length === this.ask);
    }
    this.cue();
  }
  restock() {
    let k = 0;
    const delay = this.eggs.some((e) => e.state === 'basket' && e.fly) ? 0.45 : 0; // (one she let go of is still on its way home: let it land)
    for (const s of [...this.spots].sort((a, b) => a.p.x - b.p.x)) if (!s.egg) {
      const e = this.newEgg(this.ci++);
      e.g.rotation.y = this.ci * 1.3; e.spot = s; s.egg = e; e.state = 'basket';
      this.setEgg(e, V(6.2 + k * 0.8, 0.02, s.p.z + 0.2));
      this.fly(e, s.p, { h: 1.55, dur: 0.85, turns: 2, over: true, delay }); k++;
    }
  }
  egg() { return this.nests[0].eggs.find((e) => e.state === 'nest'); }
  nestEggs() { return this.phase === 'pick' ? [] : this.nest ? this.nest.eggs.filter((e) => e.state === 'nest') : []; }

  promptText() {
    if (this.phase === 'put') return `Put in ${num[this.ask]} eggs!`;
    if (this.phase === 'pick') return `Tap the nest with ${num[this.ask]}!`;
    const L = this.nestEggs(), hot = L.length && L.every((e) => e.hot), many = L.length > 1;
    if (this.phase === 'start') return '';
    return hot ? (many ? 'Tap the eggs!' : 'Tap the egg!') : many ? 'Rub the eggs!' : 'Rub the egg!';
  }
  // the hand has done its job the moment she does the thing herself
  stopHand() { this.taps = 0; if (this.hand) { this.hand = ''; fx.clearHands(); this.demoing = false; } }
  // three little touches that are not the move that helps (tapping a cold egg, tapping beside things): the hand shows how
  astray() {
    if (this.busy || this.phase === 'start' || this.phase === 'end' || ++this.taps < 3) return;
    this.taps = -4; const ph = this.phase, r = this.round;
    this.s.wait(0.3).then(() => { if (this.phase === ph && this.round === r && this.taps < 0) { fx.clearHands(); this.prompt(); this.showHint(); } });
  }
  // The hand shows the move on the real thing (never does it)
  showHint() {
    this.hand = this.phase;
    const mid = (e) => V(e.g.position.x, e.g.position.y + 0.5 * this.eggS, e.g.position.z + 0.3 * this.eggS);
    if (this.phase === 'put') {
      const s = this.spots.find((q) => q.egg && !q.egg.fly) , i = this.freeSlot();
      if (s && i >= 0) { const to = this.slotPos(this.nest, i); to.y += 0.4; fx.ghostPath([mid(s.egg), to], { mode: 'drag' }); }
      return;
    }
    if (this.phase === 'pick') { fx.ghostPath(this.choicePoints(), { mode: 'scan' }); return; }
    const L = this.nestEggs(), e = L.find((q) => q.hot) || (L.includes(this.lastEgg) ? this.lastEgg : L[0]); // (the one she is busy with)
    if (!e) return;
    const m = mid(e), r = 0.32 * this.eggS;
    this.hand = e.hot ? 'tap' : 'rub';
    if (e.hot) fx.ghostPath([m], { mode: 'tap' });
    else fx.ghostPath([V(m.x - r, m.y, m.z), V(m.x + r, m.y + 0.05, m.z), V(m.x - r, m.y - 0.08, m.z), V(m.x + r * 0.6, m.y, m.z)], { mode: 'drag' });
  }
  choicePoints() { return this.nests.map((n) => V(n.x, 0.55, n.z + 0.3)); }
  // stuck: the eggs themselves hop and glow (their own spring, so one in her hand is never moved)
  nudge() {
    const L = this.phase === 'put' ? this.spots.filter((s) => s.egg && !s.egg.fly).map((s) => s.egg) : this.phase === 'pick' ? this.nests.flatMap((n) => n.eggs) : this.nestEggs();
    L.forEach((e, k) => this.s.wait(k * 0.09).then(() => { e.sv += 3; e.vz += k % 2 ? 1.2 : -1.2; e.hit = 1; }));
  }
  makeErrorless() {
    this.easy = true; // (Level 3: the right nest's eggs glow and rock by themselves until she taps it; see eggLife)
  }
  // the first time each move is needed: if she hasn't found it herself within a second, the hand shows it
  teach(what, line = true) {
    if (line) this.prompt();
    this.taught = this.taught || {};
    if (this.taught[what]) return;
    const r = this.round, ph = this.phase, t = performance.now();
    this.s.wait(1.1).then(() => {
      if (this.taught[what] || this.round !== r || this.phase !== ph || this.ptrs.size || (this.lastDown || 0) > t || this.hand && document.querySelector('.ghost-hand')) return;
      this.taught[what] = true; this.showHint();
    });
  }

  // ================================================================ touch
  // how near a screen point is to an egg: 0 = its middle, 1 = its outline (plus a little for a wobbly finger)
  near(e, x, y) {
    const p = e.g.position, S = this.eggS, c = project(_a.set(p.x, p.y + 0.48 * S, p.z)), cx = c.x, cy = c.y, t = project(_a.set(p.x, p.y + S, p.z));
    const ry = Math.abs(t.y - cy) + 1, pad = minSide() * 0.03;
    e.cx = cx; e.cy = cy; e.ry = ry;
    return Math.hypot((x - cx) / (ry * 0.8 + pad), (y - cy) / (ry + pad));
  }
  closest(list, x, y, reach) {
    let best = null, bd = reach;
    for (const e of list) { const d = this.near(e, x, y); if (d < bd) { bd = d; best = e; } }
    return best;
  }
  nestAt(x, y, k = 1) {
    let best = null, bd = 1;
    for (const n of this.nests) {
      const c = project(_a.set(n.x, 0.35 * n.s, n.z)), cx = c.x, cy = c.y, w = Math.abs(project(_a.set(n.x + 1.5 * n.s, 0.35 * n.s, n.z)).x - cx);
      const d = Math.hypot((x - cx) / (w * k), (y - (cy - w * 0.12)) / (w * 0.62 * k));
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  down(e) {
    if (this.dead || e.button > 0 || (e.width || 0) > 90) return;
    const x = e.clientX, y = e.clientY, p = { x, y, t: performance.now(), egg: null, drag: null, own: false };
    this.idle = 0; this.lastDown = p.t;
    if (this.phase === 'start' || this.phase === 'end') return;
    this.ptrs.set(e.pointerId, p);
    try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (this.phase === 'pick') {
      const n = this.nestAt(x, y);
      if (n) { p.own = true; this.pick(n); }
      return;
    }
    // an egg in the basket is picked up; an egg in the nest is rubbed or knocked on
    const inNest = this.closest(this.nestEggs(), x, y, 1.12), dn = inNest ? this.near(inNest, x, y) : 9;
    if (this.level === 1) {
      const b = this.closest(this.eggs.filter((q) => q.state === 'basket'), x, y, 1.15);
      if (b && this.near(b, x, y) < dn) { this.grab(p, b, x, y); return; }
    }
    if (!inNest) return;
    p.own = true; p.egg = this.lastEgg = inNest;
    if (inNest.hot) this.knock(inNest); else { this.rub(inNest, x, y, 0, p); this.warmAll(inNest, 0.11, 0.55); this.astray(); inNest.sv -= 1.1; inNest.hit = Math.max(inNest.hit, 0.5); hsfx.tok(0); }
  }
  move(ev) {
    const p = this.ptrs.get(ev.pointerId);
    if (!p || this.dead) return;
    this.idle = 0;
    if (p.drag) { this.carry(p, ev.clientX, ev.clientY); return; }
    if (this.phase === 'pick') return;
    const pts = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [], list = pts.length ? pts : [ev];
    for (const q of list) {
      const dx = q.clientX - p.x, dy = q.clientY - p.y, d = Math.hypot(dx, dy);
      if (d < 0.5) continue;
      p.x = q.clientX; p.y = q.clientY; p.t = performance.now(); p.moved = true;
      const e = this.closest(this.nestEggs(), p.x, p.y, 1.45);
      p.egg = e;
      if (e) { p.own = true; this.rub(e, p.x, p.y, d, p, dx, dy); }
    }
  }
  up(ev) {
    const p = this.ptrs.get(ev.pointerId);
    if (!p) return;
    this.ptrs.delete(ev.pointerId);
    if (p.egg) p.egg.path = 0;
    if (p.drag && !this.dead) this.drop(p);
  }

  // Her finger on the shell: the print goes where it touches, the egg tips with it, and it gets warmer the more she rubs.
  rub(e, x, y, dist, p, dx = 0, dy = 0) {
    const S = this.eggS, len = dist / (e.ry * 2 || 1); // in egg heights
    this.print(e, x, y);
    e.touchT = performance.now();
    e.pz = clamp((x - e.cx) / (e.ry || 1), -1, 1); e.px = clamp((y - e.cy) / (e.ry || 1), -1, 1);
    e.vz -= clamp(dx / (e.ry || 1), -0.6, 0.6) * 1.6; e.vx += clamp(dy / (e.ry || 1), -0.6, 0.6) * 0.8;
    if (!dist) return;
    e.rubbed += len; p.run = (p.run || 0) + len;
    if (p.run > 0.3 && !e.hot) this.stopHand();
    hsfx.rub(clamp(len * 7, 0.1, 1), e.heat);
    if (e.hot) {
      // still rubbing: the baby answers that too, a knock for every good stroke
      e.path += len;
      if (e.path > 1.5 && performance.now() - e.knockT > 520 && !e.fly) { e.path = 0; this.knock(e); }
      return;
    }
    const now = performance.now(), slow = Math.min(0.1, (now - (p.g || now)) / 1000) * 0.2; p.g = now; // (a slow finger warms by time, a quick one by distance)
    const g = Math.min(Math.max(len * 0.2, slow), e.budget);
    e.budget -= g;
    this.warmAll(e, g, 0.6, true);
  }
  // (the eggs lying round it get some of the warmth too)
  warmAll(e, k, share, spend = false) {
    this.warm(e, k);
    for (const o of this.nestEggs()) if (o !== e && !o.hot) { const h = spend ? Math.min(k * share, o.budget) : k * share; if (spend) o.budget -= h; this.warm(o, h); }
  }
  print(e, x, y) {
    _ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); _ray.setFromCamera(_ndc, camera);
    const w = e.u.part.whole;
    if (!w) return;
    w.updateWorldMatrix(true, false);
    const r = _ray.ray.applyMatrix4(_inv.copy(w.matrixWorld).invert());
    // where the ray meets the shell, as an ellipsoid; off its edge, the nearest point of the rim
    const o = _a.copy(r.origin), d = _b.copy(r.direction); o.y -= 0.5; o.x /= EGG_R; o.z /= EGG_R; o.y /= 0.5; d.x /= EGG_R; d.z /= EGG_R; d.y /= 0.5;
    const A = d.dot(d), B = o.dot(d), C = o.dot(o) - 1, D = B * B - A * C;
    o.addScaledVector(d, D > 0 ? (-B - Math.sqrt(D)) / A : -B / A);
    if (D <= 0) o.normalize();
    o.set(o.x * EGG_R, o.y * 0.5 + 0.5, o.z * EGG_R);
    const S = e.u.u.uSpots.value; let s = S[e.u.spotI];
    if (s.w < 0.25 || Math.hypot(s.x - o.x, s.y - o.y, s.z - o.z) > 0.13) { e.u.spotI = (e.u.spotI + 1) % S.length; s = S[e.u.spotI]; }
    s.set(o.x, o.y, o.z, 1);
  }
  warm(e, k) {
    if (e.hot || e.state !== 'nest') return;
    // (while the nest is still filling an egg gets nearly warm and waits for the others)
    e.heat = Math.max(e.heat, Math.min(this.phase === 'put' ? 0.7 : 1, e.heat + k * (this.easy ? 1.6 : 1)));
    if (this.level) for (const [at, n] of [[0.5, 1], [0.8, 2]]) if (e.heat >= at && e.cracks < n) { e.cracks = n; e.u.crack(n); hsfx.crack(n); e.sv -= 1.6; }
    if (e.heat < 1) return;
    e.hot = true; e.path = 0; e.knockT = performance.now(); e.hop = 0; e.sv = 3.2; hsfx.tok(1);
    if (this.nestEggs().every((q) => q.hot)) this.teach('tap', !this.opened); // (once she is hatching, the caption belongs to the counting)
  }
  knock(e) {
    const now = performance.now();
    if (!e.hot || e.state !== 'nest' || now - e.knockT < 110) return;
    this.stopHand();
    e.knockT = now; e.hit = 1; e.sv -= 3.4; e.vz += (Math.random() < 0.5 ? -1 : 1) * 1.5;
    (this.taught = this.taught || {}).tap = true;
    e.tokn++;
    hsfx.tok(e.tokn);
    if (this.level === 0 && e.tokn < 3) {
      e.cracks = e.tokn; e.u.crack(e.cracks); hsfx.crack(e.tokn);
      this.puff(e, 3);
    } else this.hatch(e);
  }
  puff(e, n) { const p = e.g.position; this.chips.userData.burst(_a.set(p.x, p.y + 0.62 * this.eggS, p.z + 0.1), n, this.eggS, COLS[e.ci].egg, p.y + 0.02); }

  // ================================================================ out it comes
  async hatch(e) {
    const n = e.nest, L1 = this.level === 0, last = L1 || n.eggs.filter((q) => q.state === 'nest').length === 1, i = this.family.length;
    this.stopHand();
    e.state = 'going'; e.u.crack(3); hsfx.crack(3); this.opened++;
    const count = L1 ? this.ask : ++this.done, five = L1 && this.ask === 5;
    const baby = this.newBaby(e.ci), S = this.babyS, f = baby.userData.face, home = e.g.position.clone();
    this.family.push({ ci: e.ci, i, baby, snooze: null, spot: L1 ? this.row[this.ask - 1].clone() : this.beds[i].clone(), awake: true });
    const me = this.family[i];
    let go; const next = new Promise((r) => { go = r; });
    if (last) this.success(null, '', { payoff: next, still: 0, watch: false }); // (the next eggs are touchable from `go` on)
    // eggs knocked all at once still open one after another, so each one is seen and counted
    const now = performance.now(), turn = Math.max(130, (this.openT || 0) + 250 - now);
    this.openT = now + turn;
    await this.wait(turn / 1000);
    // the shell gives way: its top is the baby's hat, its bottom holds it like a cup
    e.state = 'open';
    hsfx.pop(); e.u.open(); this.puff(e, this.level ? 5 : 8); e.lx = e.lz = e.vx = e.vz = 0; e.g.rotation.x = e.g.rotation.z = 0;
    // it stands up in there with its whole face over the rim, and stays like that for a good look
    const y0 = home.y + 0.1 * S, y1 = home.y + 0.37 * S, pose = baby.userData.pose;
    baby.position.set(home.x, y0, home.z); baby.rotation.y = 0;
    this.s.anim(0.5, (k) => { e.u.u.uHeat.value = mix(0.8, 0.12, k); }); baby.visible = true; baby.userData.poking = true;
    if (e.ci === 3) this.boot(baby);
    this.tuck(baby, 0.45);
    if (f) setFace(f, 'surprise');
    hsfx.peep(e.ci);
    this.count(count);
    this.mumJoy();
    this.s.wait(0.3).then(() => { if (f) setFace(f, 'happy'); });
    await this.s.anim(five ? 0.72 : L1 ? 0.8 : 0.85, (_, p) => {
      const t = p * 0.85, rise = Ease.out(Math.min(1, t / 0.18)), sway = Math.max(0, t - 0.18), k = mix(0.72, 1, rise) + 0.09 * Math.sin(Math.min(1, t / 0.36) * Math.PI) + 0.03 * Math.exp(-sway * 6) * Math.sin(sway * 22);
      baby.scale.set(S * 0.97 / Math.sqrt(k), S * k, S * 0.97 / Math.sqrt(k)); baby.position.y = mix(y0, y1, rise);
      if (pose) { pose.up = 1.0 * Math.sin(Math.min(1, t / 0.7) * Math.PI); pose.hz = 0.1 * Math.sin(sway * 9) * Math.min(1, sway * 5); }
    });
    if (f) setFace(f, 'joy'); if (pose) pose.hz = 0;
    // up onto the bank, and one more egg rolls down
    if (last && !five) this.s.wait(L1 ? 0.45 : 0.05).then(() => { if (L1) this.nextEgg(); go(); });
    this.sink(e);
    await this.leap(baby, me.spot, { h: L1 ? 1.2 : me.spot.z < this.bankZ ? 1.75 : 1.35, dur: L1 ? 0.72 : 0.78, // (well clear of whoever sits or stands on the way)
      spin: me.spot.x < home.x ? -1 : 1, shell: true, down: five ? go : null });
    baby.userData.poking = false;
    if (pose) Object.assign(pose, newPose());
    if (f) setFace(f, 'happy');
    if (five) return; // (straight on to the cuddle)
    if (!L1) { const was = this.newest; this.newest = me; if (was) this.doze(was, this.family.filter((q) => q.awake).length < 4); } // the newest one stays up until the next is here
    await this.quirk(baby, e.ci);
    if (!L1 && e.ci === 2) this.doze(me, false); // (all but the sleepyhead)
  }
  newBaby(ci) {
    const b = makeBaby(COLS[ci].baby, COLS[ci].egg);
    b.scale.setScalar(this.babyS); b.userData.baseScale = this.babyS; b.userData.ci = ci; b.visible = false;
    this.root.add(b); this.live.push(b);
    return b;
  }
  count(n) {
    if (this.level === 0) { this.turnCard(n, n); this.say(n === 1 ? 'One!' : `One more... ${num[n]}!`, { voice: false }); }
    else { if (this.level === 2) this.turnCard(this.ask, n); this.say(`${NUM[n]}!`, { voice: false }); sfx.step(n - 1, this.ask, { soft: true, vol: 0.13 }); }
  }
  // The eggs on the far side come round by the front, low over the grass, so none of them hides the baby landing next to it.
  async nextEgg() {
    const e = this.wait5[this.ask], n = this.nests[0];
    if (!e) return;
    if (this.ask < 3) { this.toNest(e, n, 0, { h: 0.4, dur: 0.66, turns: 1 }); return; }
    this.toNest(e, n, 0, null, false);
    if (await this.fly(e, V(2.08, 0.02, 0.5), { h: 0.2, dur: 0.5, turns: 1, quiet: true })) this.fly(e, this.slotPos(n, 0), { h: 0.34, dur: 0.46, turns: 1 });
  }
  // the empty shell crumbles down into the straw
  async sink(e) {
    const n = e.nest, y = e.g.position.y, s = this.eggS;
    await this.wait(0.16);
    await this.s.anim(0.38, (k) => { e.g.scale.set(s * (1 - 0.35 * k), s * (1 - 0.9 * k), s * (1 - 0.35 * k)); e.g.position.y = y - 0.05 * k; }, Ease.inOut);
    if (n) n.eggs = n.eggs.filter((q) => q !== e);
    this.freeEgg(e);
  }
  // A jump with weight: gathers, springs, looks where it is going, sinks into the landing (her face never turns away).
  async leap(b, to, { h = 1, dur = 0.7, spin = 0, shell = false, down = null } = {}) {
    this.s.anim(0.3, (k) => this.tuck(b, mix(b.userData.bones && b.userData.bones.legL ? b.userData.bones.legL.scale.x : 1, 1, k))).then(() => this.tuck(b, 1));
    to = to.clone();
    dur *= clamp(b.position.distanceTo(to) / 4.6, 1, 1.4); // (a long way takes longer)
    const S = this.babyS, from = b.position.clone(), r0 = b.rotation.y, turn = spin * 0.75, pose = b.userData.pose;
    const sq = (k) => b.scale.set(S / Math.sqrt(k), S * k, S / Math.sqrt(k));
    const dip = shell ? 0.07 : 0.16, off = shell ? 0.12 : 0; // (out of a shell: up over the rim first, then away)
    await this.s.anim(0.13, (k) => { sq(1 - dip * k); if (pose) pose.up = -0.2 * k; }, Ease.inOut);
    hsfx.peep(b.userData.ci, 'soft');
    await this.s.anim(dur, (_, p) => {
      const q = Math.max(0, p - off) / (1 - off);
      b.position.lerpVectors(from, to, q); b.position.y += 4 * p * (1 - p) * h;
      b.position.x = mix(from.x, to.x, 1 - (1 - q) ** (this.level ? 1.3 : 2)); // (sideways first, so it comes down clear of whoever stands next to its place)
      b.rotation.y = r0 + turn * Math.sin(p * Math.PI) ** 0.8; b.rotation.z = -spin * 0.1 * Math.sin(p * Math.PI * 2);
      sq(p < 0.16 ? 1 - dip + (0.1 + dip) * (p / 0.16) : 1 + 0.1 * (1 - 2 * p) ** 2);
      if (pose) pose.up = 1.0 * Math.sin(Math.min(1, p * 1.15) * Math.PI);
    });
    b.position.copy(to); b.rotation.y = r0; b.rotation.z = 0;
    hsfx.nestle(); if (down) down();
    await this.s.anim(0.3, (_, p) => sq(1 - 0.2 * Math.exp(-p * 3.5) * Math.cos(p * 7.5 - 1.1) * Math.min(1, p * 8)));
    b.scale.setScalar(S);
  }
  // feet pulled up while it still sits in its shell
  tuck(b, k) { const o = b.userData.bones; for (const l of ['legL', 'legR']) if (o && o[l]) o[l].scale.setScalar(k); }
  mumJoy() {
    const m = this.mum, f = m.userData.face, o = m.userData.pose;
    if (f) { setFace(f, 'joy'); this.s.wait(1.1).then(() => setFace(f, 'happy')); }
    if (o && !m.userData.poking) this.s.anim(1.2, (_, p) => { if (!m.userData.poking) { o.neck = (this.level ? 0.34 : 0.2) * Math.sin(p * Math.PI) ** 2; o.hx = 0.12 * Math.sin(p * Math.PI * 2); } }).then(() => { if (!m.userData.poking) { o.neck = o.hx = 0; } });
  }

  // ---- each baby is a little different (they do it on the bank, while the next egg is already hers) ----
  async quirk(b, who) {
    const u = b.userData, o = u.pose, f = u.face;
    if (!o || u.poking) return;
    u.poking = true;
    const act = (dur, fn) => this.s.anim(dur, (_, p) => fn(p, Math.sin(p * Math.PI)));
    if (who === 0) { await act(0.9, (p) => { o.y = 0.2 * Math.abs(Math.sin(p * Math.PI * 2)); o.up = 0.9 * Math.abs(Math.sin(p * Math.PI * 2)); }); }
    else if (who === 1) { // ah... choo! and the hat hops
      if (f) setFace(f, 'yawn');
      await act(0.55, (p) => { o.hx = -0.34 * Ease.inOut(p); o.up = 0.4 * p; });
      sfx.sneeze ? sfx.sneeze() : hsfx.peep(who); if (f) setFace(f, 'sleep'); u.kick && u.kick(V(0, 6, 4));
      await act(0.5, (p) => { o.hx = mix(0.32, 0, Ease.out(p)); o.bx = 0.2 * (1 - p); o.up = 0.4 * (1 - p); });
      if (f) setFace(f, 'surprise'); await this.wait(0.5);
    } else if (who === 2) { // a sleepy one
      if (f) setFace(f, 'yawn'); hsfx.peep(who, 'yawn');
      await act(1.3, (p, s) => { o.up = 1.2 * s; o.hx = -0.26 * s; o.bk = 0.07 * s; });
      if (f) setFace(f, 'sleepy'); await this.wait(this.level ? 0.5 : 1.6);
    } else if (who === 3 && u.boot) { // shell stuck on its foot: shake, shake, off it goes
      if (f) setFace(f, 'surprise');
      if (!this.level) await this.wait(0.35); // (the next egg has just rolled by)
      await act(1.1, (p, s) => { o.leg = (0.5 + 0.35 * Math.sin(p * Math.PI * 8)) * Math.min(1, s * 2.4); o.bz = 0.08 * s; o.up = 0.5 * s; });
      const at = u.boot.getWorldPosition(V(0, 0, 0)); u.boot.removeFromParent(); u.boot = null;
      hsfx.pop(); this.chips.userData.burst(at, 6, 0.75 * this.babyS, COLS[3].egg, this.top + 0.02);
    } else await act(1.0, (p, s) => { o.ry = Ease.inOut(p) * Math.PI * 2; o.y = 0.12 * s; o.up = 0.8 * s; });
    Object.assign(o, newPose()); u.poking = false;
    if (f) setFace(f, 'happy');
  }
  boot(b) {
    const m = scMesh('prop_hatch_egg', 'shell_bottom', { ink: 0.014 }), leg = b.userData.bones.legR;
    if (!m || !leg) return;
    m.material = m.material.clone(); m.material.color.set(COLS[3].egg);
    const h = new T.Group(); h.add(m); h.scale.setScalar(0.36); h.position.set(0.165, -0.012, 0.085); h.rotation.y = 0.5;
    b.add(h); b.updateMatrixWorld(true); leg.attach(h);
    b.userData.boot = h;
  }

  // ---- fast asleep beside Mummy ----
  async doze(me, yawn = true) {
    const u = me.baby.userData, o = u.pose;
    if (!me.awake || me.off) return;
    me.off = true;
    while (u.poking) await this.wait(0.1);
    if (yawn && o) {
      u.poking = true; if (u.face) setFace(u.face, 'yawn');
      await this.s.anim(0.6, (_, p) => { const s = Math.sin(p * Math.PI); o.up = 0.8 * s; o.hx = -0.2 * s; });
      Object.assign(o, newPose()); u.poking = false;
    }
    await this.sleep(me); me.off = false;
  }
  async sleep(me) {
    const b = me.baby, S = this.babyS;
    if (!me.snooze) { me.snooze = makeSnooze(COLS[me.ci].baby, COLS[me.ci].egg, me.i % 2 === 1); me.snooze.visible = false; me.snooze.scale.setScalar(S * 1.06); me.snooze.rotation.y = me.turn ?? clamp((this.mumX - me.spot.x) * 0.16, -0.4, 0.4) + (me.i % 3 - 1) * 0.14; this.root.add(me.snooze); }
    me.snooze.position.copy(me.spot);
    if (b.userData.face) setFace(b.userData.face, 'sleep');
    await this.s.anim(0.12, (k) => b.scale.set(S * (1 + 0.12 * k), S * (1 - 0.5 * k), S * (1 + 0.12 * k)), Ease.in);
    b.visible = false; b.scale.setScalar(S); me.awake = false; me.snooze.visible = true; me.flop = 0;
    if (b.userData.face) setFace(b.userData.face, 'happy');
  }
  async wake(me) {
    const b = me.baby, S = this.babyS, u = b.userData;
    if (me.awake) return;
    me.awake = true; me.flop = -1;
    hsfx.peep(me.ci);
    const pf = me.snooze.userData.puff;
    await this.s.anim(0.1, (k) => pf.scale.set(1 + 0.1 * k, 1 - 0.4 * k, 1 + 0.1 * k), Ease.in);
    me.snooze.visible = false; pf.scale.setScalar(1);
    b.position.copy(me.spot); b.rotation.y = 0; b.visible = true; u.poking = true;
    if (u.face) setFace(u.face, 'joy');
    const o = u.pose;
    await this.s.anim(0.7, (_, p) => {
      const k = 1 + 0.22 * Math.exp(-p * 4) * -Math.cos(p * 9); b.scale.set(S / Math.sqrt(k), S * k, S / Math.sqrt(k));
      if (o) { o.y = 0.5 * Math.sin(Math.min(1, p * 1.4) * Math.PI) * (p < 0.715 ? 1 : 0); o.up = 1.1 * Math.sin(p * Math.PI); }
    });
    if (o) Object.assign(o, newPose());
    b.scale.setScalar(S); u.poking = false;
    await this.wait(1.5);
    while (u.poking) await this.wait(0.3);
    this.sleep(me);
  }

  // ================================================================ Level 2: carrying eggs
  freeSlot() { const n = this.nest; return n ? n.slots.findIndex((_, i) => !n.eggs.some((e) => e.slot === i)) : -1; }
  grab(p, e, x, y) {
    this.stopHand();
    p.drag = e; p.own = true; p.moved = false; e.fly = null; e.state = 'carry'; this.roll(e, _q.identity());
    p.sx = x; p.sy = y; p.lx = x;
    // keep the very spot she touched under her finger
    const at = screenToPlaneZ(x, y, e.g.position.z);
    p.off = at ? V(e.g.position.x - at.x, e.g.position.y - at.y, 0) : V(0, 0, 0);
    p.z0 = e.g.position.z; p.from = e.g.position.clone(); p.lift = 0;
    e.sv = 2.4; hsfx.nestle();
  }
  carry(p, x, y) {
    if (Math.hypot(x - p.sx, y - p.sy) > minSide() * 0.012) p.moved = true;
    p.x = x; p.y = y; p.t = performance.now();
    this.place(p);
  }
  // exactly under her finger, on an upright plane just in front of all the other eggs
  place(p) {
    const e = p.drag;
    e.g.position.z = mix(p.z0, 1.25, p.lift);
    const at = screenToPlaneZ(p.x, p.y, e.g.position.z);
    if (!at) return;
    e.g.position.x = at.x + p.off.x; e.g.position.y = Math.max(mix(p.from.y, 0.5, p.lift), at.y + p.off.y);
    e.vz -= clamp((p.x - p.lx) / minSide(), -0.05, 0.05) * 26; p.lx = p.x; // it swings a little behind the finger
    this.cupOn = this.overNest(e);
  }
  // the free cup nearest to a carried egg, when it is anywhere over the nest (or -1); 9 = over a full nest
  overNest(e) {
    const c = project(_a.set(e.g.position.x, e.g.position.y + 0.3 * this.eggS, e.g.position.z)), x = c.x, y = c.y;
    if (!this.nestAt(x, y, 1.25)) return -1;
    let best = 9, bd = 1e9;
    this.nest.slots.forEach((_, i) => {
      if (this.nest.eggs.some((q) => q.slot === i)) return;
      const q = this.slotPos(this.nest, i), s = project(_a.set(q.x, q.y + 0.35 * this.eggS, q.z)), d = Math.hypot(s.x - x, s.y - y);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  drop(p) {
    const e = p.drag;
    this.cupOn = -1;
    const free = this.phase === 'put' ? this.freeSlot() : -1;
    let i = p.moved ? this.overNest(e) : free >= 0 ? free : -1; // a tap on an egg: it hops in by itself, one egg for one tap
    if (i === 9 || (i >= 0 && free < 0)) { this.tooMany(e); return; }
    if (i < 0) { this.home(e, !p.moved); return; }
    this.putIn(e, i);
  }
  putIn(e, i) {
    if (e.spot) e.spot.egg = null;
    const a = e.g.position, b = this.slotPos(this.nest, i), d = a.distanceTo(b), far = d > 1.6, way = this.inWay(a, b);
    this.toNest(e, this.nest, i, { h: far ? 1.25 : way ? 1.05 : 0.12, dur: Math.max(way ? 0.46 : 0, clamp(0.16 + d * 0.17, 0.2, 0.62)), turns: far ? 1 : 0, over: far || way, delay: far && this.eggs.some((q) => q.state === 'basket' && q.fly) ? 0.3 : 0 }); // (let one on its way home pass first)
    const n = this.nest.eggs.length;
    this.turnCard(this.ask, n);
    this.say(`${NUM[n]}!`, { voice: false }); sfx.step(n - 1, this.ask, { soft: true, vol: 0.13 });
    if (n < this.ask) return;
    this.phase = 'warm'; this.mumJoy();
    this.s.wait(0.55).then(() => { if (this.phase === 'warm') this.teach('rub'); });
  }
  // does another egg stand between here and there?
  inWay(a, b) {
    const x = b.x - a.x, z = b.z - a.z, l = x * x + z * z || 1;
    return this.eggs.some((q) => {
      if (q.state !== 'nest' && q.state !== 'basket') return false;
      const p = q.g.position, k = clamp(((p.x - a.x) * x + (p.z - a.z) * z) / l, 0, 1);
      return Math.hypot(a.x + x * k - p.x, a.z + z * k - p.z) < 0.66 && Math.hypot(p.x - b.x, p.z - b.z) > 0.1;
    });
  }
  home(e, tapped) {
    e.state = 'basket';
    if (tapped) { e.sv = -2; e.vz += 1; }
    this.fly(e, e.spot.p, { h: tapped ? 0.05 : 1.05, dur: tapped ? 0.2 : 0.55, turns: 0, over: !tapped });
  }
  // the nest is full: the extra one bumps against the others and rolls gently back
  async tooMany(e) {
    e.state = 'basket'; this.cur.wrong++;
    for (const q of this.nestEggs()) q.vz += 1.3;
    sfx.nope();
    const rim = V(this.nest.x + 1.12, 0.62, this.nest.z + 0.85);
    if (!(await this.fly(e, rim, { h: 0.05, dur: 0.16, turns: 0 }))) return;
    this.fly(e, e.spot.p, { h: 1.1, dur: 0.75, turns: 1, over: true });
    this.prompt();
  }

  // ================================================================ Level 3: which nest?
  pick(n) {
    const i = this.nests.indexOf(n), c = n.slots.length;
    if (i !== this.right) {
      // they say no themselves: each of her eggs bobs, so the number can be seen again
      this.cur.wrong++;
      n.eggs.forEach((e, k) => this.s.wait(k * 0.12).then(() => { e.sv = 2.6; e.vz += k % 2 ? 1.6 : -1.6; }));
      sfx.nope();
      const m = this.mum.userData.pose; if (m && !this.mum.userData.poking) this.s.anim(0.7, (_, p) => { m.hy = 0.34 * Math.sin(p * Math.PI * 4) * (1 - p); }).then(() => { m.hy = 0; });
      this.say(`That's ${num[c]}. Find ${num[this.ask]}!`, { voice: false });
      this.errorless();
      return;
    }
    this.clearHints(); this.stopHand(); fx.clearHands(); this.easy = this.errorlessOn = false;
    this.phase = 'warm'; this.nest = n;
    n.eggs.forEach((e, k) => { e.sv = 3 - k * 0.2; });
    this.sign.userData.S.lit = 0; this.sign.userData.draw();
    hsfx.nestle(); this.mumJoy();
    this.teach('rub');
  }
  errorless() { if (this.errorlessOn) return; this.errorlessOn = true; this.makeErrorless(); if (this.phase !== 'pick') this.prompt(); }

  // ================================================================ the number card
  turnCard(n, lit = null) {
    const u = this.sign.userData, S = u.S;
    if (lit !== null && lit !== S.lit) { S.lit = lit; if (S.n === n) { this.s.anim(0.35, (_, p) => { S.pop = Math.sin(p * Math.PI); u.draw(); }).then(() => { S.pop = 0; u.draw(); }); return; } }
    if (S.n === n) { u.draw(); return; }
    hsfx.flip();
    let put = false;
    this.s.anim(0.62, (_, p) => {
      u.spin.rotation.x = Ease.inOut(Math.min(1, p / 0.8)) * Math.PI * 2 + (p > 0.8 ? 0.14 * Math.sin((p - 0.8) / 0.2 * Math.PI * 2) * (1 - p) * 5 : 0);
      if (!put && u.spin.rotation.x > Math.PI / 2) { put = true; S.n = n; u.draw(); }
    }).then(() => { u.spin.rotation.x = 0; });
  }

  // ================================================================ every frame
  update(dt, t) {
    const now = performance.now();
    for (const p of this.ptrs.values()) {
      if (p.drag) { if (p.lift < 1) { p.lift = Math.min(1, p.lift + dt * 32); if (p.moved) this.place(p); else p.drag.g.position.y = p.from.y + 0.1 * p.lift; } this.idle = 0; }
      else if (p.egg && p.egg.state === 'nest' && now - p.t > 220) { this.idle = 0; p.egg.touchT = now; this.warm(p.egg, dt * 0.16); this.print(p.egg, p.x, p.y); } // a still, warm hand
    }
    for (const e of this.eggs) this.eggLife(e, dt, t, now);
    for (const m of this.family) if (m.snooze && m.snooze.visible && m.flop >= 0) {
      m.flop += dt; const pf = m.snooze.userData.puff, k = 1 + 0.03 * Math.sin(t * 1.7 + m.i) + (m.flop < 0.7 ? -0.42 * Math.exp(-m.flop * 7) * Math.cos(m.flop * 15) : 0);
      pf.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k));
    }
    this.chips.userData.tick(dt);
    // the hollows still waiting for an egg breathe softly; the one under the egg she carries lights up
    if (this.cups) this.cups.forEach((c, i) => { if (c.visible) c.userData.lit(this.phase !== 'put' || this.nest.eggs.some((q) => q.slot === i) ? 0 : i === this.cupOn ? 1 : 0.2 + 0.14 * Math.sin(t * 3.2)); });
    // (how long there has been nothing to do: tools read this.stats)
    const S = this.stats;
    if (this.phase === 'end') return;
    if (this.canTouch()) { if (S.rounds.length && !S.rounds[S.rounds.length - 1]) S.rounds[S.rounds.length - 1] = Math.max(1, Math.round(now - this.roundT)); S.dead = 0; } else { S.dead += dt; if (S.dead > S.worst) S.worst = S.dead; }
  }
  canTouch() { return this.phase === 'pick' || (this.phase === 'put' && this.spots.some((s) => s.egg)) || this.nestEggs().length > 0; }
  eggLife(e, dt, t, now) {
    if (e.state === 'gone' || e.state === 'open') { if (e.u.halo.visible) e.u.halo.visible = false; return; }
    e.budget = Math.min(0.12, e.budget + dt * (this.level ? 0.44 : 0.36));
    const u = e.u.u, touch = now - e.touchT < 160, at = e.state === 'nest' || e.state === 'going', call = this.easy && this.phase === 'pick' && e.nest === this.nests[this.right];
    if (call && Math.sin(t * 5 - e.slot) > 0.985) e.sv += 0.5;
    e.shown += ((call ? 0.5 + 0.35 * Math.sin(t * 5) : e.heat) - e.shown) * Math.min(1, dt * 8);
    u.uHeat.value = e.shown;
    e.hit = Math.max(0, e.hit - dt * 5); u.uHit.value = e.hit;
    for (const s of u.uSpots.value) if (s.w > 0) s.w = Math.max(0, s.w - dt * (touch ? 0.35 : 0.7));
    // the tip of the egg follows her finger; the warmer it is the more the baby inside answers
    const h = Math.min(dt, 1 / 40), warm = at ? e.heat : 0, lim = this.level ? 0.075 : 0.17;
    const wob = warm * warm * (e.hot ? 1.5 : 1) * (this.level ? 0.5 : 1);
    const tz = (touch ? -e.pz * 0.13 : 0) + wob * 0.045 * Math.sin(t * 8.5 + e.ph), tx = (touch ? e.px * 0.05 : 0) + wob * 0.02 * Math.sin(t * 7.1 + e.ph * 2);
    e.vz += ((tz - e.lz) * 190 - e.vz * 11) * h; e.lz = clamp(e.lz + e.vz * h, -lim, lim);
    e.vx += ((tx - e.lx) * 190 - e.vx * 11) * h; e.lx = clamp(e.lx + e.vx * h, -lim * 0.6, lim * 0.6);
    if (e.hot && !e.fly) { e.hop += dt; if (e.hop > 1.25) { e.hop = Math.random() * 0.3; e.sv += 2.1; e.vz += (Math.random() < 0.5 ? -1 : 1) * 1.3; } }
    e.sv += (-e.sq * 330 - e.sv * 13) * h; e.sq = clamp(e.sq + e.sv * h, -0.2, 0.2);
    const k = 1 + e.sq, S = this.eggS;
    e.g.scale.set(S / Math.sqrt(k), S * k, S / Math.sqrt(k));
    // lean toward the camera's own left and right, whichever way the speckles face
    const ry = e.g.rotation.y; e.g.rotation.order = 'ZXY'; e.g.rotation.set(e.lx, ry, e.lz);
    const glow = e.u.halo, go = at ? e.shown * e.shown * (e.hot ? 0.5 + 0.1 * Math.sin(t * 5 + e.ph) : 0.34) * (this.level ? 0.62 / Math.sqrt(e.nest.slots.length) : 1) : 0; // (many warm eggs together share one glow)
    glow.position.set(0.42 * Math.sin(ry), 0.52, -0.42 * Math.cos(ry)); // always right behind it, whichever way it is turned
    glow.visible = go > 0.02; glow.material.opacity = go;
  }

  // ================================================================ pokes: every baby squeaks, Mummy nuzzles
  pokeAt(x, y) {
    if (this.dead) return false;
    if (this.phase !== 'end' && this.phase !== 'start') {
      if (this.phase === 'pick' ? this.nestAt(x, y) : this.closest(this.nestEggs(), x, y, 1.12)) return true;
      if (this.level === 1 && this.closest(this.eggs.filter((q) => q.state === 'basket' || q.state === 'carry'), x, y, 1.15)) return true;
    }
    let best = null, bd = 1;
    const tryAt = (p, up, r, hit) => { const c = project(_a.set(p.x, p.y + up, p.z)), cx = c.x, cy = c.y, rr = Math.max(Math.abs(project(_a.set(p.x + r, p.y + up, p.z)).x - cx), minSide() * 0.05), d = Math.hypot(cx - x, cy - y) / rr; if (d < bd) { bd = d; best = hit; } };
    for (const m of this.family) {
      if (m.awake) { if (m.baby.visible) tryAt(m.baby.position, 0.62 * this.babyS, 0.62 * this.babyS, () => this.pokeBaby(m)); } else tryAt(m.spot, 0.42 * this.babyS, 0.66 * this.babyS, () => this.wake(m));
    }
    const mp = this.mum.position, ms = this.mum.scale.y;
    tryAt(mp, 1.0 * ms, 0.85 * ms, () => this.pokeMum()); tryAt(V(mp.x - 0.15, mp.y, mp.z + 0.3), 2.85 * ms, 0.7 * ms, () => this.pokeMum());
    for (const e of this.eggs) if (e.state === 'row' || (e.state === 'nest' && e.nest !== this.nest)) tryAt(e.g.position, 0.5 * this.eggS, 0.5 * this.eggS, () => { e.sv -= 2.6; e.vz += 1.6; hsfx.tok(0); });
    if (best) { best(); return true; }
    const hit = super.pokeAt(x, y);
    if (!hit) this.astray();
    return hit;
  }
  pokeBaby(m) { hsfx.peep(m.ci); if (!m.baby.userData.poking || m.baby.userData.taps) poke(this.s, m.baby); }
  pokeMum() { sfx.mmm(); if (!this.mum.userData.poking) this.nuzzle(); }
  async nuzzle() {
    const u = this.mum.userData, o = u.pose;
    if (!o) return;
    u.poking = true; if (u.face) setFace(u.face, 'joy');
    await this.s.anim(1.5, (_, p) => { const e = Math.sin(p * Math.PI) ** 1.5; o.neck = 0.6 * e; o.hy = -0.3 * e; o.hz = 0.16 * Math.sin(p * Math.PI * 4) * e; });
    o.neck = o.hy = o.hz = 0; u.poking = false; if (u.face) setFace(u.face, 'happy');
  }
  mash() {} // (fast tapping is just what an egg needs)

  // ================================================================ the end: everyone round Mummy
  onFinale() {
    this.phase = 'end'; this.ptrs.clear();
    if (this.level === 0) this.cuddle();
    else if (this.newest) this.s.wait(2.4).then(() => this.doze(this.newest));
    this.s.wait(this.level ? 1.2 : 3).then(() => this.nuzzle());
  }
  // Level 1: all five cheer together, then hop over to Mummy one after another, the nearest first, so nobody ever lands
  // where another still stands. The two at her sides lean on her, the others fall asleep at her feet.
  async cuddle() {
    const M = this.mumX, z = this.bankZ;
    const nook = [[-2.35, 0.14, 0.35, 1], [-1.04, 0.02, 0.5, 0], [-1.55, 1.0, 0.3, 1], [0.5, 0.95, -0.2, 1], [1.28, 0.02, -0.5, 0]];
    for (const m of this.family) {
      const o = m.baby.userData.pose, u = m.baby.userData;
      if (!u.poking && o) { if (u.face) setFace(u.face, 'joy'); this.s.anim(0.45, (_, p) => { if (!u.poking) { o.up = 1.1 * Math.sin(p * Math.PI); o.y = 0.14 * Math.sin(p * Math.PI) ** 2; } }).then(() => { if (!u.poking) o.up = o.y = 0; }); }
    }
    await this.wait(0.5);
    for (let i = this.family.length - 1; i >= 0; i--) {
      const m = this.family[i], u = m.baby.userData, [x, dz, turn, nap] = nook[i];
      for (let k = 0; u.poking && k < 10; k++) await this.wait(0.05);
      u.poking = true; m.spot.set(M + x, this.top, z + dz); m.turn = turn;
      // (the first one has to get round to Mummy's far side: a hop in front of her, then one more)
      const hop1 = i === 4 ? this.leap(m.baby, V(M + 0.35, this.top, z + 1.05), { h: 0.45, dur: 0.5 }) : Promise.resolve();
      hop1.then(() => this.leap(m.baby, m.spot, { h: i === 4 ? 0.35 : 0.55 + 0.1 * (i % 2), dur: i === 4 ? 0.45 : 0.62 })).then(async () => {
        Object.assign(u.pose, newPose()); u.poking = false;
        if (u.face) setFace(u.face, 'happy');
        this.s.tween(m.baby.rotation, { y: turn }, 0.4, Ease.inOut);
        if (nap) { await this.wait(0.2); this.doze(m); } else this.s.anim(0.7, (k) => { m.baby.rotation.z = Math.sign(turn) * -0.13 * k; }, Ease.inOut);
      });
      await this.wait(i === 4 ? 0.85 : 0.3);
    }
  }
  creationView() { return this.view('end'); }
  creationObjects() { return this.family.map((m) => (m.awake ? m.baby : m.snooze)).filter(Boolean); }
  pokeAtPokeable() { return false; } // (pokeAt above knows every one of them)

  // ================================================================ autoplay: the next right thing, once a second
  autoStep(wrongFirst = false) {
    if (this.phase === 'pick') { this.pick(this.nests[wrongFirst ? 1 - this.right : this.right]); return; }
    if (this.phase === 'put') { const s = this.spots.find((q) => q.egg && !q.egg.fly), i = this.freeSlot(); if (s && i >= 0) { s.egg.fly = null; this.putIn(s.egg, i); } return; }
    if (this.phase === 'warm' && this.level === 1 && wrongFirst) { const s = this.spots.find((q) => q.egg && !q.egg.fly); if (s) { this.tooMany(s.egg); return; } }
    const L = this.nestEggs(), hot = L.find((e) => e.hot);
    if (hot) { this.knock(hot); return; }
    for (const e of L) if (!e.fly) { const c = (this.near(e, 0, 0), e); this.print(e, c.cx, c.cy); e.touchT = performance.now(); this.warm(e, 0.45); }
  }
}
