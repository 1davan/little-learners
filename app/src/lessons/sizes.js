// Lesson 5 — Big and small. Topics mt_NtJYlJdUe9 "Measurable attributes" and mt_uhuxX8sg9f "Comparing lengths & heights".
// Two (later three) of the same thing stand on one ground line; tap the big one or the small one. With three things
// it is always odd-one-out by size (two small and one big, or two big and one small), so "big" and "small" stay
// unambiguous. Each level is its own world: L1 meadow animals, L2 a toy room, L3 a garden.
// The right one: a held breath, then the big one stomps once (one thud, the little props on the grass jump) or the
// small one hops once with a squeak. Then the one she found walks (or hops) to its place in a line on the rug in front,
// sorted by size; the line is what the level builds and the finale shows. The next ones arrive meanwhile, each as soon
// as its own spot is empty.
import * as T from '../three.js';
import { Lesson, shuffle } from '../engine/lesson.js';
import { C, setFace, hop, wiggle } from '../engine/actors.js';
import { input } from '../engine/input.js';
import { sfx } from '../engine/audio.js';
import { fx } from '../engine/fx.js';
import { Ease } from '../engine/tween.js';
import { project, onFrame } from '../engine/stage.js';
import { physics } from '../engine/physics.js';
import { makeThing, makeScatter, makeStage, makeBush, NOUN, ANIMALS } from './sizes-things.js';
import { calmBackdrop, isTree } from './view-tools.js';
import { frameWithPip, halfWidthAt } from './fit-view.js';
import { playMat, matTop } from './play-mat.js';
import { disposeTree } from '../engine/toon.js';

// [kind, ask, sizes, theme] — the ask and sizes are the level's difficulty; the theme is the round's look and twist.
// theme.arrive: how the things come in, two calm styles per level (walk | peek | pop | grow)
// theme.scatter: three little physics props behind the line (they jump when something big stomps)
// theme.swap: a magic puff swaps big and small (Level 3 only, once)
const PLANS = [
  // Level 1 — meadow animals
  [
    ['elephant', 'big', [1.5, 0.6], { arrive: 'walk', scatter: 'apples' }],
    ['bunny', 'small', [1.5, 0.6], { arrive: 'peek', scatter: 'acorns' }],
    ['bear', 'big', [1.5, 0.6], { arrive: 'walk', scatter: 'balls' }],
    ['hedgehog', 'big', [1.4, 0.85], { arrive: 'peek', scatter: 'acorns' }],
    ['frog', 'small', [1.4, 0.7], { arrive: 'walk', scatter: 'berries' }],
    ['cat', 'big', [1.45, 0.65, 0.55], { arrive: 'peek', scatter: 'balls' }],
  ],
  // Level 2 — toy room
  [
    ['ball', 'small', [1.4, 0.7], { arrive: 'pop', col: C.blue, band: 0xffffff, scatter: 'marbles' }],
    ['tower', 'big', [1.35, 0.85], { arrive: 'peek', scatter: 'blocks' }],
    ['gift', 'small', [1.3, 0.8], { arrive: 'pop', scatter: 'marbles' }],
    ['duck', 'big', [1.5, 0.9], { arrive: 'peek', scatter: 'balls' }],
    ['drum', 'small', [1.35, 1.2, 0.5], { arrive: 'pop', scatter: 'blocks' }],
    ['beachball', 'big', [1.45, 0.65, 0.55], { arrive: 'peek', scatter: 'marbles' }],
  ],
  // Level 3 — garden
  [
    ['tree', 'small', [1.12, 0.72], { arrive: 'grow', snow: true, scatter: 'snowballs' }],
    ['pumpkin', 'big', [1.4, 0.65, 0.55], { arrive: 'peek', scatter: 'snowballs' }],
    ['mushroom', 'small', [1.4, 1.25, 0.55], { arrive: 'grow', scatter: 'berries' }],
    ['watermelon', 'big', [1.35, 0.65, 0.55], { arrive: 'peek', swap: true, scatter: 'apples' }],
    ['sunflower', 'small', [1.2, 1.06, 0.55], { arrive: 'grow', scatter: 'berries' }],
    ['carrot', 'small', [1.5, 1.3, 0.6], { arrive: 'grow', scatter: 'acorns' }],
  ],
];
export { PLANS };
const XS2 = [-3.0, 3.5], XS3 = [-3.2, 0.8, 4.8];
const XS_TREE = [-2.2, 3.7]; // (its wide crown clear of Pip)
// The size line lies along the FRONT of the picture on its own long rug. The camera looks down a little, so the tallest
// friend in the line ends below the next choices' feet. Every one the level will find has its own place from the start,
// biggest at the left to smallest at the right, as wide as it needs: nobody shuffles, nobody stands in front of anybody.
const LINE = { x: 0, z: 3.95, d: 1.75, scale: 0.4, tall: 1.3, gap: 0.62, wide: 9.0 };
const CLEAR_Z = 1.5; // in front of this the next round's bushes have room
const LANE_Z = 2.2; // the free lane between the choices and the line, where the found one walks to its place
const LINE_LOOK = [
  { field: 0xf3e6cd, bands: [0xe58f86, 0xf7e3c4, 0xeaa79a], edge: 0xcf7a74 },
  { field: 0xf3e6cd, bands: [0x7fa9b8, 0xf0dfc0, 0x9dbfc6], edge: 0x5f8c9c },
  { field: 0xf6ead6, bands: [0xc9635c, 0xf7ead8, 0xd98379], edge: 0xa94b48 },
];

const flat = (o) => o.geometry && (o.geometry.type === 'CircleGeometry' || o.geometry.type === 'PlaneGeometry'); // painted ground shadows

export default class SizesLesson extends Lesson {
  build() {
    this.plan = PLANS[this.level];
    this.pip.position.set(-8.3, 0, -4.6); // back-left, clear of the biggest thing
    frameWithPip(this.pip, [0, 4.6, 12.6], [0, 2.2, 0]);
    // where Pip ends on the screen, as a distance to the left at the depth of the choices
    this.pip.updateMatrixWorld(true);
    this.pipEdge = -new T.Box3().setFromObject(this.pip).max.x * halfWidthAt(0) / halfWidthAt(this.pip.position.z);
    calmBackdrop(this.meadow, { hide: (o) => Math.abs(o.position.x) > 8.6 && o.position.z > -9 && !isTree(o) });
    this.things = [];
    this.props = [];
    this.gone = []; // last round's things still on their way out: { x, w, p } (p: resolves when that spot is empty)
    const stage = makeStage(this.level);
    if (stage) this.root.add(stage);
    this.buildLine();
    // tapping a loose prop on the grass makes it hop (never counts as an answer)
    this.offs.push(input.onMiss((x, y) => this.pokeProp(x, y)));
  }

  // The rug and one place per round, measured from the real things: [sorted biggest to smallest].
  buildLine() {
    const box = new T.Box3(), size = new T.Vector3();
    const all = this.plan.map(([kind, ask, sizes, th = {}], round) => {
      const s = ask === 'big' ? Math.max(...sizes) : Math.min(...sizes);
      const t = makeThing(kind, th, 0);
      t.scale.setScalar(s); t.updateMatrixWorld(true);
      box.makeEmpty();
      t.traverse((o) => { if (o.isMesh && !flat(o)) box.expandByObject(o); });
      box.getSize(size);
      disposeTree(t);
      return { round, w: size.x, h: size.y };
    });
    const k = Math.min(LINE.scale, LINE.tall / Math.max(...all.map((p) => p.h)));
    all.sort((a, b) => b.h * b.w - a.h * a.w);
    const sum = all.reduce((a, p) => a + p.w * k, 0), gap = Math.min(LINE.gap, (LINE.wide - sum) / (all.length - 1));
    const total = sum + gap * (all.length - 1);
    let x = -total / 2;
    this.lineK = k;
    this.places = [];
    for (const p of all) { p.x = x + (p.w * k) / 2; x += p.w * k + gap; this.places[p.round] = p; }
    this.lineW = total + 1.7;
    const rug = playMat(this.lineW, LINE.d, { ...LINE_LOOK[this.level], band: 0.17, spots: all.map((p) => [p.x, 0, Math.min(0.5, Math.max(0.2, p.w * k * 0.5))]) });
    rug.position.set(LINE.x, 0, LINE.z);
    this.root.add(rug);
    all.forEach((p, i) => { p.mark = rug.userData.spots[i]; });
    this.line = []; // the found things, in the order they were found
  }

  // ---- helpers ----
  // visual bounds of a thing at a given size (for tap areas, halos and confetti)
  measure(t, s) {
    const s0 = t.scale.clone();
    t.scale.setScalar(s);
    t.updateMatrixWorld(true);
    const box = new T.Box3();
    // ignore flat ground shadows so the centre sits on the thing itself
    t.traverse((o) => { if (o.isMesh && !flat(o)) box.expandByObject(o); });
    t.scale.copy(s0);
    t.updateMatrixWorld(true);
    const c = box.getCenter(new T.Vector3()).sub(t.getWorldPosition(new T.Vector3()));
    const size = box.getSize(new T.Vector3());
    t.userData.hit = { offset: c, r: Math.max(size.x, size.y) / 2, w: size.x / 2 };
    return t.userData.hit;
  }
  centre(t) { return t.getWorldPosition(new T.Vector3()).add(t.userData.hit.offset); }

  fitTap(t) {
    const h = this.measure(t, t.userData.size);
    if (t.userData.tap) { t.userData.tap.radius = h.r * 0.85; t.userData.tap.offset = h.offset; return t.userData.tap; }
    return input.addTap(t, { radius: h.r * 0.85, offset: h.offset, onTap: () => this.tapThing(t) });
  }

  // the answer is the biggest (ask big) or the smallest (ask small); every other thing has the OPPOSITE role, so with
  // three things "big" and "small" stay unambiguous (two small and one big, or two big and one small)
  setRoles() {
    const sizes = this.things.map((t) => t.userData.size);
    const maxS = Math.max(...sizes), minS = Math.min(...sizes);
    const want = this.ask === 'big' ? maxS : minS, other = this.ask === 'big' ? 'small' : 'big';
    for (const t of this.things) t.userData.role = t.userData.size === want ? this.ask : other;
  }

  // a hop for anything: physics things get an impulse, the rest the squashy tween hop
  // (a planted carrot hops on its own: its soil mound and shadow stay put, its leafy tuft is not squashed)
  jump(t, h = 0.6, dur = 0.4) {
    if (physics.has(t)) { physics.poke(t, Math.min(1.4, 0.45 + h * 0.6)); return this.wait(0.3); }
    const c = t.userData.carrot;
    if (c) { const y0 = c.position.y; return this.s.anim(dur, (_, p) => { c.position.y = y0 + Math.sin(p * Math.PI) * h; }).then(() => { c.position.y = y0; }); }
    return hop(this.s, t, h, dur);
  }

  pokeProp(x, y) {
    if (this.dead) return;
    let best = null, bd = Infinity;
    const wp = new T.Vector3();
    for (const p of this.props) {
      if (!p.parent) continue;
      p.getWorldPosition(wp);
      const c = project(wp);
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < Math.min(innerWidth, innerHeight) * 0.06 && d < bd) { bd = d; best = p; }
    }
    if (!best) return;
    physics.poke(best, 0.6);
    sfx.pop();
  }

  // everything loose on the grass jumps (the ground shook)
  jolt(k = 1) {
    for (const p of this.props) physics.poke(p, (0.5 + Math.random() * 0.4) * k);
    for (const t of this.things) if (physics.has(t) && t.userData.role !== 'big') physics.poke(t, 0.5 * k);
  }

  // A static body round a thing that isn't simulated itself (animals, plants, a tower...), so the little props that
  // roll and jump on the grass bump into it instead of passing through it.
  collide(t) {
    if (physics.has(t) || t.userData.col || this.dead) return;
    const h = this.measure(t, t.userData.size), c = this.centre(t);
    const w = Math.min(h.r * 1.5, 3.2);
    t.userData.col = physics.box(new T.Vector3(c.x, c.y, c.z), new T.Vector3(w, Math.max(0.4, (c.y - t.position.y) * 2), Math.min(w, 2.2) * 0.7));
  }
  uncollide(t) { if (t.userData.col) { physics.removeStatic(t.userData.col); t.userData.col = null; } }

  // ---- the round ----
  async startRound(r) {
    const [kind, ask, sizes, th = {}] = this.plan[r];
    this.kind = kind; this.ask = ask; this.th = th;
    // when the things are trees, the scenery's own trees must not stand between them
    for (const o of this.meadow.children) if (isTree(o) && Math.abs(o.position.x) < 12) o.visible = kind !== 'tree';
    const order = shuffle(sizes.map((s, i) => i));
    const xs = kind === 'tree' ? XS_TREE : sizes.length === 2 ? XS2 : XS3;
    order.forEach((idx, slot) => {
      const s = sizes[idx];
      const t = makeThing(kind, th, slot);
      const ball = t.userData.phys === 'ball';
      t.position.set(xs[slot], ball ? s * t.userData.r : 0, 0);
      t.rotation.y = ball ? 0 : -xs[slot] * 0.05;
      t.userData.size = s;
      t.userData.baseScale = s;
      t.userData.slotX = xs[slot];
      t.scale.setScalar(s);
      t.userData.tap = this.fitTap(t);
      t.userData.tap.enabled = false; // (opens as soon as it starts to arrive)
      if (th.arrive === 'walk') t.position.x = Math.sign(xs[slot]) * (halfWidthAt(0) + t.userData.hit.r + 0.2); // (waits just outside the picture)
      t.scale.setScalar(0.001);
      this.root.add(t);
      this.things.push(t);
    });
    this.setRoles();
    this.spawnProps(th);
    // the Go! badge keeps clear of the tallest one's top
    const tall = this.things.reduce((m, t) => (t.position.y + t.userData.hit.r > m.position.y + m.userData.hit.r ? t : m));
    this.goSide = tall.userData.slotX > 1.5 ? 'left' : 'right';
    // each comes in as soon as its own spot is empty (last round's found one steps forward out of it, the others settle
    // away), and can be tapped from that moment (rule 0); a tap on a peekaboo bush counts as the thing hiding behind it
    this.hurry = false;
    const things = this.things, gone = this.gone;
    this.gone = [];
    this.arriveP = Promise.all(things.map(async (t, i) => {
      await Promise.all(gone.filter((g) => (th.arrive === 'walk' ? g.x * t.userData.slotX > 0 : Math.abs(g.x - t.userData.slotX) < g.w + t.userData.hit.w + 0.3)).map((g) => g.p));
      if (this.dead || !things.includes(t) || this.things !== things) return;
      t.userData.tap.enabled = !this.errorlessOn || t.userData.role === this.ask;
      await this.arrive(t, th.arrive || 'pop', i);
      t.userData.out = true;
    }));
    this.busy = false;
    await this.arriveP;
    if (this.dead || this.things !== things || this.busy) return; // (she has already answered)
    for (const t of this.things) this.fitTap(t);
    for (const t of this.things) this.collide(t);
    // the magic swap plays while taps are already open (its roles count from the moment it starts)
    this.swapP = th.swap ? this.magicSwap() : null;
    this.cue();
  }

  // three little props sit on the grass BEHIND the line (never in front of the things, never a reason to look away)
  spawnProps(th) {
    if (!th.scatter) return;
    const xs = shuffle([-6.2, -1.2, 2.8, 6.6]).slice(0, 3);
    xs.forEach((x) => {
      const p = makeScatter(th.scatter);
      const { r, shape } = p.userData.scatter;
      p.position.set(x, r + 0.01, -2.0 - Math.random() * 0.6);
      p.rotation.y = Math.random() * 6;
      this.root.add(p);
      this.props.push(p);
      physics.add(p, { shape, r, bounce: 0.5 }); // (its body is measured at full size)
      const k = p.scale.x;
      p.scale.setScalar(0.001); // (it grows in softly)
      this.s.anim(0.4, (e) => p.scale.setScalar(k * Math.max(0.001, e)), Ease.out);
    });
  }

  // An animation that finishes quickly (`fast` times as fast) once she has answered: she never waits for it.
  run(dur, fn, fast = 3) {
    return new Promise((res) => {
      let p = 0;
      const off = onFrame((dt) => {
        if (this.dead) { off(); return; }
        p = Math.min(1, p + (dt / dur) * (this.hurry ? fast : 1));
        fn(p);
        if (p >= 1) { off(); res(); }
      });
      this.offs.push(off);
    });
  }

  // How one thing comes in: two calm styles per level, about a second.
  async arrive(t, mode, i) {
    const s = t.userData.size;
    if (mode === 'walk') {
      // it walks in from just outside the picture at walking pace (the motion layer adds steps); found on the way in,
      // it stops where it is (once it is well inside the picture)
      const x1 = t.userData.slotX, x0 = t.position.x, inside = x1 < 0 ? Math.max(-x1, this.pipEdge - t.userData.hit.w) : halfWidthAt(0) - t.userData.hit.r - 0.3; // (on the left: past Pip, never in front of him)
      t.scale.setScalar(s);
      const dur = Math.abs(x1 - x0) / 4.6;
      await new Promise((res) => {
        let p = 0;
        const off = onFrame((dt) => {
          if (this.dead) { off(); return; }
          if (t.userData.stay || (this.found === t && Math.abs(t.position.x) <= inside)) { off(); res(); return; }
          p = Math.min(1, p + (dt / dur) * (this.found === t ? 1.9 : 1));
          t.position.x = x0 + (x1 - x0) * (1 - (1 - p) ** 2 * (1 + 0.6 * p)); // (at walking pace from the edge, then a soft stop)
          if (p >= 1) { off(); res(); }
        });
        this.offs.push(off);
      });
      return;
    }
    if (mode === 'peek') {
      // a small bush rustles, then - peekaboo! - out it pops
      const b = t.userData.bush = makeBush(0.45 + s * 0.4), k = b.scale.x;
      b.position.set(t.position.x, 0, 0.5);
      this.root.add(b);
      if (i === 0) this.s.wait(0.25).then(() => sfx.rustle());
      await this.run(0.25, (p) => b.scale.setScalar(k * Math.max(0.001, Ease.back(p))));
      await this.run(0.4, (p) => { b.rotation.z = Math.sin(p * Math.PI * 4) * 0.2 * (1 - p); });
      this.run(0.3, (p) => b.scale.setScalar(k * Math.max(0.001, 1 - Ease.in(p)))).then(() => { this.root.remove(b); t.userData.bush = null; });
    } else if (i) await this.run(i * 0.15, () => {});
    if (mode === 'grow') {
      // sprouts from the soil: stretches up, then settles wide
      if (i === 0) sfx.rustle();
      await this.run(0.9, (p) => { const y = s * Math.max(0.001, Ease.out(p)), x = s * Math.max(0.001, Ease.out(Math.min(1, p * 1.4))); t.scale.set(x, y, x); }, 2);
    } else {
      if (i === 0 && mode === 'pop') sfx.bloop(1);
      await this.run(0.5, (p) => {
        const grow = p < 0.5 ? Ease.out(p * 2) * 1.06 : 1 + 0.06 * Math.cos((p - 0.5) * Math.PI * 3) * (2 - p * 2);
        t.scale.setScalar(s * Math.max(0.001, grow));
      }, 1.6); // (still a growing, never a pop)
    }
    t.scale.setScalar(s);
  }

  // Level 3, once: a sparkle puff swaps the biggest and the smallest, so the child has to look again.
  async magicSwap() {
    const big = this.things.find((t) => t.userData.size === Math.max(...this.things.map((x) => x.userData.size)));
    const small = this.things.find((t) => t.userData.size === Math.min(...this.things.map((x) => x.userData.size)));
    sfx.twinkle();
    for (const t of [big, small]) fx.float(this.centre(t).add(new T.Vector3(0, (t.userData.hit?.r || 1) + 0.4, 0)), '✨', { color: '#ffd23f', size: 7 });
    const a = big.userData.size, b = small.userData.size;
    big.userData.size = big.userData.baseScale = b;
    small.userData.size = small.userData.baseScale = a;
    this.setRoles();
    for (const t of [big, small]) { this.uncollide(t); this.fitTap(t); } // (tap areas at the new sizes)
    big.scale.setScalar(a); small.scale.setScalar(b);
    await this.run(0.9, (p) => { const e = Ease.inOut(p); big.scale.setScalar(a + (b - a) * e); small.scale.setScalar(b + (a - b) * e); });
    big.scale.setScalar(b); small.scale.setScalar(a);
    for (const t of [big, small]) this.collide(t);
  }

  // stuck child: the right one hops
  nudgeTarget() { return this.busy ? null : this.things.find((t) => t.userData.role === this.ask) || null; }

  // a simulated thing gets a real physics hop, never a tween that fights the body
  nudge(step) {
    const o = this.nudgeTarget();
    if (!o || !physics.has(o)) return super.nudge(step);
    physics.poke(o, 0.6);
    if (step >= 2) { const stop = fx.halo(o, (o.userData.hit?.r || 1) + 0.3); this.s.wait(3).then(stop); }
  }

  promptText() {
    const n = NOUN[this.kind];
    return this.ask === 'big' ? `Find the BIG ${n}!` : `Find the small ${n}!`;
  }
  prompt(opts = {}) {
    this.say(this.promptText(), { ...opts, ...(this.ask === 'big' ? { pitch: 0.75, rate: 0.85 } : { pitch: 1.6, rate: 1.0 }) });
  }

  // each thing's own sound, low and deep for big, high for small (role: 'big' | 'small')
  voiceOf(k, big) {
    if (k === 'elephant') big ? sfx.trumpet() : sfx.trumpetHi();
    else if (k === 'ball' || k === 'beachball' || k === 'bunny') big ? sfx.lowBoing() : sfx.highBoing();
    else if (k === 'tree' || k === 'tower') sfx.note(big ? 0 : 7);
    else if (k === 'sunflower' || k === 'carrot' || k === 'mushroom') sfx.note(big ? 0 : 9);
    else if (k === 'bear' || k === 'hedgehog') big ? sfx.grr() : sfx.squeak();
    else if (k === 'cat') big ? sfx.meow() : sfx.squeak();
    else if (k === 'frog') sfx.ribbit();
    else if (k === 'duck') big ? sfx.quack() : sfx.squeak();
    else if (k === 'drum') big ? sfx.drumLoud() : sfx.drumSoft();
    else if (k === 'gift') sfx.note(big ? 2 : 9);
    else big ? sfx.lowBoing() : sfx.highBoing();
  }
  voice(t) { this.voiceOf(this.kind, t.userData.role === 'big'); }

  async tapThing(t) {
    if (this.busy || !this.things.includes(t) || !t.userData.tap.enabled) return;
    const role = t.userData.role;
    if (role !== this.ask) {
      this.voice(t);
      // still behind its bush or growing in: the bush shakes, and it hops once it is out
      if (t.userData.out || this.th.arrive === 'walk') this.jump(t, 0.3 / t.userData.size + 0.2);
      else {
        if (t.userData.bush) wiggle(this.s, t.userData.bush, 0.15, 0.4);
        const now = this.things;
        this.arriveP.then(() => { if (this.things === now && !this.found) this.jump(t, 0.3 / t.userData.size + 0.2); });
      }
      this.redirect(this.ask === 'big' ? 'That one is small. Find the BIG one!' : 'That one is big. Find the small one!');
      return;
    }
    for (const x of this.things) x.userData.tap.enabled = false;
    this.found = t;
    this.hurry = true; // (whatever is still arriving finishes quickly)
    this.payoffP = this.payoff(t);
    const n = NOUN[this.kind];
    this.success(this.centre(t), role === 'big' ? `BIG ${n}!` : `Small ${n}!`, { still: 0 });
  }

  // one payoff with a held breath: the big one stomps once (one thud, the props behind jump a little),
  // the small one hops once with a squeak
  async payoff(t) {
    while (!t.userData.out && !this.dead) await this.wait(0.02); // (tapped while it was still coming in)
    if (this.swapP) await this.swapP; // (tapped mid-swap: it hurries to its end first)
    await this.beat(t.userData.carrot || t, 0.2);
    if (this.dead) return;
    if (t.userData.role === 'big') await this.stomp(t, 0.4);
    else await this.bounce(t, 0.4);
  }
  async stomp(t, h = 0.5) {
    const big = t.userData.size;
    if (physics.has(t)) { physics.poke(t, 0.7); await this.wait(0.35); }
    else { t.userData.hopP = this.jump(t, h, 0.42); await this.wait(0.46); } // (the thud is at the landing, not after the settle)
    sfx.thunk();
    this.jolt(0.4);
    if (t.userData.drum) this.voiceOf('drum', true);
    // the others feel the ground move: a little sway, no fright
    for (const o of this.things) if (o !== t && o.parent && !physics.has(o)) wiggle(this.s, o, 0.06 / Math.max(0.5, o.userData.size), 0.4);
    return big;
  }
  async bounce(t, h = 0.5) {
    this.voiceOf(this.kind, false);
    if (physics.has(t)) { physics.poke(t, 0.5); await this.wait(0.3); }
    else { t.userData.hopP = this.jump(t, h, 0.36); await this.wait(0.4); }
  }

  // After the payoff the one she found walks to its place on the rug line and the others settle away; nobody waits for it.
  async afterSuccess() {
    const t = this.found;
    this.found = null;
    this.toLine(t, this.places[this.round - 1]);
  }

  // the found one goes to its own place in the rug line; the others settle away
  async toLine(t, place) {
    for (const x of this.things) {
      if (x.userData.tap) input.remove(x.userData.tap);
      this.uncollide(x);
      if (x === t) continue;
      physics.remove(x);
      for (const b of x.userData.blocks || []) physics.remove(b);
      x.userData.stay = true; // (still walking in: it stops there)
      // (they settle away on the spot: walking off they would cross the next round's things walking in)
      this.gone.push({ x: x.position.x, w: x.userData.hit.w, p: this.fadeAway(x, 0.35).then(() => this.root.remove(x)) });
    }
    for (const p of this.props) { physics.remove(p); this.fadeAway(p, 0.35).then(() => this.root.remove(p)); }
    this.props = [];
    this.things = [];
    if (!t) return;
    // (its spot is empty once it has stepped forward, clear of the next round's bushes)
    this.gone.push({ x: t.position.x, w: t.userData.hit.w, p: new Promise((ok) => { t.userData.isClear = ok; }) });
    physics.remove(t);
    for (const b of t.userData.blocks || []) physics.remove(b);
    if (t.userData.lid) physics.remove(t.userData.lid);
    t.rotation.x = t.rotation.z = 0;
    if (t.userData.phys === 'ball') t.position.y = t.userData.size * (t.userData.r || 1);
    t.userData.lineKind = this.kind; t.userData.lineBig = t.userData.role === 'big';
    if (t.userData.face) setFace(t.userData.face, 'happy');
    this.line.push({ t, x: place.x });
    await t.userData.hopP; // (its landing settles first)
    if (this.dead) return;
    await this.takePlace(t, place, ANIMALS.has(this.kind));
    if (this.dead) return;
    // a poke on a thing in the line: its own big or small sound and a little press
    this.pokeable(t, { fn: (o) => { input.press(o, 140); this.voiceOf(o.userData.lineKind, o.userData.lineBig); } });
  }
  // From the row of choices to its place on the rug, growing small on the way. Friends step forward into the free lane,
  // walk along it and turn into their place; toys and vegetables sail over in one high soft arc
  // (forward first, so they are clear of the next round's bushes before those grow).
  async takePlace(t, place, walks) {
    const s0 = t.scale.x, s1 = t.userData.size * this.lineK, p0 = t.position.clone();
    const rest = t.userData.phys === 'ball' ? t.userData.r || 1 : 0; // (a ball's origin is its middle)
    const X = LINE.x + place.x, Z = LINE.z;
    const quiet = () => { place.mark.visible = false; };
    if (walks) {
      const curve = new T.CatmullRomCurve3([[p0.x, p0.z], [p0.x + (X - p0.x) * 0.1, LANE_Z * 0.8], [p0.x + (X - p0.x) * 0.5, LANE_Z + 0.1], [X - (X - p0.x) * 0.05, LANE_Z + 0.2], [X, Z]].map(([x, z]) => new T.Vector3(x, 0, z)), false, 'centripetal');
      const len = curve.getLength(), d = new T.Vector3(), q = new T.Vector3(), yaw0 = t.rotation.y, dur = Math.max(1.5, len / 3.1);
      await this.s.anim(dur, (_, p) => {
        const e = p < 0.2 ? p * p * 2.7778 : p > 0.8 ? 1 - (1 - p) ** 2 * 2.7778 : 0.1111 + (p - 0.2) * 1.2963; // off gently, an even walk, a soft stop
        curve.getPointAt(Math.min(1, e), q); curve.getTangentAt(Math.min(0.999, e), d);
        const k = Ease.inOut(Math.min(1, p * dur / 0.8));
        t.position.set(q.x, matTop * Math.min(1, Math.max(0, (q.z - Z + LINE.d / 2) / 0.35)), q.z);
        t.scale.setScalar(s0 + (s1 - s0) * k);
        const k2 = 1 + (s1 / s0 - 1) * k; // (how much smaller it is already)
        const to = Math.atan2(d.x, d.z), turn = Math.min(1, p * dur / 0.35);
        t.rotation.y = yaw0 + (to - yaw0) * turn;
        if (q.z - t.userData.hit.w * 0.8 * k2 > CLEAR_Z) t.userData.isClear();
      });
      t.userData.isClear();
      quiet();
      await this.s.tween(t.rotation, { y: 0 }, 0.3, Ease.inOut);
    } else {
      const top = Math.max(1.9, s1 * 2.2), yaw0 = t.rotation.y;
      await this.s.anim(1.15, (_, p) => {
        const e = p * p * (3 - 2 * p), z = 1 - (1 - p) ** 2, k = Ease.inOut(Math.min(1, p * 1.5));
        const s = s0 + (s1 - s0) * k, y1 = matTop + rest * s1;
        t.position.set(p0.x + (X - p0.x) * e, p0.y + (y1 - p0.y) * e + Math.sin(e * Math.PI) * top, p0.z + (Z - p0.z) * z);
        t.scale.setScalar(s);
        t.rotation.y = yaw0 * (1 - e);
        if (t.position.z - t.userData.hit.w * 0.8 * (s / s0) > CLEAR_Z) t.userData.isClear();
      });
      t.userData.isClear();
      quiet();
    }
    t.position.set(X, matTop + rest * s1, Z);
    t.scale.setScalar(s1); t.rotation.set(0, 0, 0);
    t.userData.baseScale = s1;
    sfx.step(this.line.length - 1, this.totalRounds, { soft: true });
    await this.s.anim(0.3, (_, p) => { const q = Math.sin(p * Math.PI) * (1 - p * 0.4) * 0.1; t.scale.set(s1 * (1 + q * 0.5), s1 * (1 - q), s1 * (1 + q * 0.5)); });
    t.scale.setScalar(s1);
  }

  showHint(glow = true) {
    const t = this.things.find((x) => x.userData.role === this.ask);
    if (!t) return;
    const c = this.centre(t);
    if (glow) {
      const anchor = new T.Object3D();
      anchor.position.copy(c);
      this.root.add(anchor);
      this.addHalo(anchor, t.userData.hit.r + 0.3);
    }
    if (!physics.has(t)) wiggle(this.s, t, 0.15, 0.8);
    fx.ghostHand(c);
  }

  choicePoints() { return this.things.map((t) => this.centre(t)); }

  makeErrorless() {
    for (const t of this.things) if (t.userData.role !== this.ask) t.userData.tap.enabled = false;
  }

  // ---- the ending: the rug line, biggest to smallest, each hopping with its own sound ----
  creationView() {
    const d = Math.max(8.6, this.lineW * 0.95); // the whole rug, side to side
    return { pos: [LINE.x, 1.5 + d * 0.2, LINE.z + d], look: [LINE.x, 1.5, LINE.z] };
  }
  creationObjects() { return []; } // (the line's things are already pokeable: each makes its own sound)
  onFinale() {
    // falling leaves would cover the photo
    for (const o of this.meadow.children) if (o.isInstancedMesh && !o.frustumCulled) o.visible = false;
    const line = this.line.slice().sort((a, b) => a.x - b.x).map((l) => l.t);
    line.forEach((o, i) => this.s.wait(2.4 + i * 0.5).then(() => {
      if (this.dead || !o.parent) return;
      this.voiceOf(o.userData.lineKind, o.userData.lineBig);
      const c = o.userData.carrot;
      const tgt = c || o, y0 = tgt.position.y;
      this.s.anim(0.45, (_, p) => { tgt.position.y = y0 + Math.sin(p * Math.PI) * 0.35; }).then(() => { tgt.position.y = y0; });
    }));
    this.admireTime = 2.4 + line.length * 0.5 + 0.8;
  }
}
