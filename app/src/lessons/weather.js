// Weather maker (Snow Island). Design: docs/design/ISLANDS.md, section 9.
// A little round hill with Monkey, a house, washing, a tree, a thirsty flower and a pond. Big weather friends float above
// it, and each one's weather is made by its own gesture: RUB the cloud, SHAKE the snow cloud, SWIPE the wind, PULL the sun up.
//   Level 1  one weather a round, then all four together (free play)
//   Level 2  the hill needs something, two weathers to choose from
//   Level 3  the weather comes first; Monkey needs the right thing, from three
// Files: weather-friends.js (the four and how they feel), weather-world.js (the hill and its answers), weather-mat.js
// (snow and wet on every surface), weather-fx.js (what falls and flies), weather-pals.js (Monkey, penguin, clothes),
// weather-sound.js.
// Touch: the pointer goes straight to the friend it is on (or nearest to), every sample of it, and the weather is live
// from the moment the hill appears until the sticker: through prompts, payoffs and round changes. A second finger can
// work a second friend. Nothing here waits for input.js's ready / lock; only Level 3's things use its drags.
import * as T from '../three.js';
import { Lesson } from '../engine/lesson.js';
import { input } from '../engine/input.js';
import { camera, setCamera, renderer, scene, project } from '../engine/stage.js';
import { disposeTree, mesh } from '../engine/toon.js';
import { garmentProp } from '../engine/creature.js';
import { fx } from '../engine/fx.js';
import { sfx } from '../engine/audio.js';
import { World, makeKite, KITE_K, KITE_UP } from './weather-world.js';
import { Friend, EXT } from './weather-friends.js';
import { Pals, propModel, scarfProp } from './weather-pals.js';
import { cover, hill, layBeds } from './weather-mat.js';
import { wsound } from './weather-sound.js';

const CAM = [0, 3.9, 12.6], LOOK = [0, 2.12, 0];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const KINDS = ['cloud', 'wind', 'snow', 'sun'];
const ASK = { cloud: 'Rub the cloud!', sun: 'Pull the sun up!', wind: 'Swipe the wind!', snow: 'Shake the snow cloud!', all: 'Make any weather!' };
const MAKE = { cloud: 'Make it rain!', sun: 'Bring the sun!', wind: 'Make it windy!', snow: 'Make it snow!' };
const L1 = [{ want: 'cloud' }, { want: 'sun' }, { want: 'wind' }, { want: 'snow' }, { want: 'all' }];
const L2 = [
  { want: 'cloud', other: 'sun', ask: 'Thirsty flower! Make it rain!' },
  { want: 'wind', other: 'cloud', ask: 'Kite time! Make it windy!' },
  { want: 'snow', other: 'sun', ask: 'Sledge time! Make it snow!' },
  { want: 'sun', other: 'snow', ask: 'Cold monkey! Bring the sun!' },
  { want: 'cloud', other: 'wind', ask: 'Empty pond! Make it rain!' },
];
const L3 = [
  { sky: 'cloud', need: 'umbrella', things: ['sunhat', 'umbrella', 'scarf'], ask: "It's raining! Help Monkey!", tell: 'Give Monkey the umbrella!', act: 'wet', then: 'puddle' },
  { sky: 'sun', need: 'sunhat', things: ['sunhat', 'scarf', 'boots'], ask: "It's hot! Help Monkey!", tell: 'Give Monkey the sun hat!', act: 'hot', then: 'sunny' },
  { sky: 'wind', need: 'kite', things: ['boots', 'scarf', 'kite'], ask: "It's windy! What can fly?", tell: 'Give Monkey the kite!', act: 'blown', then: 'kite' },
  { sky: 'cloud', need: 'boots', things: ['boots', 'sunhat', 'scarf'], ask: 'Puddle time! Find the boots!', tell: 'Give Monkey the boots!', act: 'wet', then: 'puddle' },
  { sky: 'snow', need: 'scarf', things: ['umbrella', 'scarf', 'sunhat'], ask: "It's snowing! Help Monkey!", tell: 'Give Monkey the scarf!', act: 'cold', then: 'sledge' },
];
const ROW = { x: [-4.15, -2.5, -0.85], z: 3.6 }; // Level 3's three things: in front of the house, so Monkey's games stay clear of them
const PACE = { cloud: 0.105, wind: 0.026 }; // how much of a round one second (or one unit of swipe) is worth
const _d = new T.Vector3(), _w = new T.Vector2(), _w2 = new T.Vector2(), _p3 = new T.Vector3();

export default class WeatherLesson extends Lesson {
  get totalRounds() { return 5; }
  build() {
    // the hill is its own world: the island's scenery is not used here
    this.root.remove(this.meadow); disposeTree(this.meadow); this.meadow = new T.Group(); this.root.add(this.meadow);
    this.frame();
    const resize = () => this.frame(); addEventListener('resize', resize); this.offs.push(() => removeEventListener('resize', resize));
    this.plan = [L1, L2, L3][this.level];
    layBeds(this.level); this.W = new World(this); this.P = new Pals(this, this.W);
    this.fr = {}; for (const k of KINDS) this.fr[k] = new Friend(k, this.root);
    this.list = Object.values(this.fr);
    if (this.level === 2) this.W.kite.visible = false; // there is one kite, and it is among the things to choose from
    if (this.level !== 1) this.W.growAt = 0.12;
    if (this.level === 1) { this.W.pondDries = true; this.W.pond.want = this.W.pond.full = 0.8; } else this.W.pond.want = this.W.pond.full = 0.85;
    // every paint this game uses is compiled now, so no first touch ever stutters
    this.list.forEach((f) => { f.g.visible = true; }); this.W.rainbow.visible = true; renderer.compile(scene, camera); this.list.forEach((f) => { f.g.visible = false; }); this.W.rainbow.visible = false;
    this.ptrs = new Map(); this.listen(); this.offs.push(() => wsound.stop());
    this.stat = window.__wx = { touch: [], longest: 0, gap: 0, t0: performance.now() };
    this.setFriends(0, true); // on stage before the first word: she can start at once
  }
  frame() { setCamera(new T.Vector3(...CAM), new T.Vector3(...LOOK)); this.sized = false; }

  // ---------- screen and sky ----------
  // the point under (px, py) on the plane z, into out (no allocation: this runs on every pointer sample)
  onPlane(px, py, z, out) {
    _d.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2, 0.5).unproject(camera).sub(camera.position);
    const k = (z - camera.position.z) / _d.z; return out.set(camera.position.x + _d.x * k, camera.position.y + _d.y * k);
  }
  ndc(nx, ny, z, out = new T.Vector2()) { return this.onPlane(((nx + 1) / 2) * innerWidth, ((1 - ny) / 2) * innerHeight, z, out); }
  edge(z) { return this.ndc(1, 0.5, z, _w2).x; } // half the width of the screen, there
  // how big each friend is with n of them out
  kOf(kind, n) { return (n === 1 ? (kind === 'snow' ? 0.82 : 1) : n === 2 ? { snow: 0.70 }[kind] || 0.86 : 0.62) * Math.min(1, camera.aspect / 1.55); }
  // where each friend may go: all of it on screen, under the caption, above the grass, and the wind never over the kite
  bounds() {
    camera.updateMatrixWorld(); const n = this.active.length, W = this.W, kz = -0.9;
    // the kite has its own patch of sky: high on the right, or (with all four out) below their row
    const p = n > 2 ? this.ndc(0.47, 0.10, kz) : this.ndc(Math.max(0.74, Math.min(0.80, 0.80 - (camera.aspect - 1.333) * 0.22)), 0.42, kz); W.kFly = p.x; W.kTop = p.y;
    const kl = (p.x - 1.0) / this.ndc(1, 0.42, kz).x; // its left side, as a share of the screen
    for (const f of this.list) {
      const s = f.size * (f.kWant || 1), [side, dn, up] = EXT[f.kind], x = f.kind === 'wind' ? 1.12 : side, a = this.ndc(-1, 0.745, f.z), b = this.ndc(1, 0.745, f.z), B = f.bounds;
      B.l = a.x + 0.06; B.r = f.kind === 'wind' && n <= 2 ? this.ndc(kl, 0.42, f.z).x : b.x - 0.06;
      B.x0 = B.l + x * s; B.x1 = B.r - x * s; B.y1 = a.y - up * s - 0.08;
      B.y0 = f.kind === 'sun' ? this.ndc(0, -0.05, f.z).y : f.kind === 'wind' && n > 2 ? this.ndc(0, 0.26, f.z).y - dn * s : this.ndc(0, -0.1, f.z).y - dn * s + 0.3;
    }
    this.sized = true;
  }
  slot(kind, i, n) {
    const f = this.fr[kind], v = new T.Vector2();
    if (kind === 'sun') return this.ndc(n > 2 ? 0.70 : 0.20, n > 2 ? 0.40 : n > 1 ? 0.13 : 0.03, f.z, v);
    if (n === 1) this.ndc(kind === 'wind' ? -0.14 : -0.02, 0.36, f.z, v); else if (n === 2) { this.ndc(i ? 0.21 : -0.44, 0.36, f.z, v); if (!i) v.y = f.bounds.y1; } else this.ndc([-0.69, -0.20, 0.24][i], 0.42, f.z, v); // (of two, the left one goes up high: there is a house under it)
    v.y = Math.min(v.y, f.bounds.y1); return v;
  }
  // who is in the sky this round; the others drift away. Anyone here can be grabbed from this moment.
  setFriends(r, first = false) {
    const R = this.plan[r], W = this.W; let who = R ? (this.level === 2 ? [R.sky] : R.want === 'all' ? ['cloud', 'wind', 'snow', 'sun'] : R.other ? [R.want, R.other] : [R.want]) : KINDS.slice(0, 3).concat('sun');
    if (who.length === 2 && (who[0] === 'sun' || who[0] === 'wind')) who.reverse(); // the sun always comes up on the right, where the hill is open; the wind blows there, beside the kite
    const n = who.length; this.active = who;
    for (const f of this.list) f.kWant = this.kOf(f.kind, n);
    this.bounds(); if (first) W.kX = W.kFly;
    // the new one comes from the other side. (While the kite is up nobody crosses its sky: the wind goes straight up and away, the next one comes from the left.)
    const flying = W.kite.visible && (W.kUp > 0.25 || this.P.act === 'kite'), going = this.list.find((f) => f.on && !who.includes(f.kind)), side = !flying && going && going.pos.x < 0 ? -1 : 1;
    for (const f of this.list) {
      const i = who.indexOf(f.kind);
      if (i < 0) { if (f.on) f.leave(f.kind === 'sun' ? new T.Vector2(f.pos.x, f.bounds.y0 - 5) : flying && f.kind === 'wind' ? new T.Vector2(f.pos.x, this.ndc(0, 2.1, f.z).y) : this.ndc(flying || f.pos.x < 0 ? -1.75 : 1.75, 0.6, f.z)); continue; }
      const home = this.slot(f.kind, i, n), k = f.kWant; f.power = 1;
      if (f.on) { if (f.kind === 'sun') { f.stay = true; if (n <= 2 && this.level === 1 && R.want !== 'sun') f.home.copy(home); else f.home.set(home.x, Math.max(home.y, f.pos.y)); } else f.home.copy(home); f.work = 0; continue; }
      const from = f.kind === 'sun' ? new T.Vector2(home.x, home.y - (n > 2 ? 2.5 : 1.5)) : f.g.visible ? null : first ? new T.Vector2(home.x, home.y + 0.5) : this.ndc(n > 1 ? [-0.42, 0.42][i] ?? 0 : -side * 1.45, n > 1 ? 1.5 : 0.5, f.z);
      f.enter(home, from, k); if (first) f.k = k;
    }
  }

  // ---------- her finger ----------
  listen() {
    const cv = document.getElementById('c'), down = (e) => this.down(e.pointerId, e.clientX, e.clientY, e), up = (e) => this.up(e.pointerId, e.type === 'pointercancel');
    const move = (e) => {
      if (!this.ptrs.has(e.pointerId)) return;
      const c = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      if (c && c.length > 1) for (const q of c) this.drag(e.pointerId, q.clientX, q.clientY); else this.drag(e.pointerId, e.clientX, e.clientY);
    };
    cv.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    this.offs.push(() => { cv.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); });
  }
  // the friend at (px, py): how many of its own sizes away, 1 = its edge
  near(px, py) {
    let best = null, bq = 1e9;
    for (const f of this.list) { if (!f.on) continue; this.onPlane(px, py, f.z, _w); const [a, b] = f.half, q = Math.hypot((_w.x - f.pos.x) / a, (_w.y - f.pos.y) / b); if (q < bq) { bq = q; best = f; } }
    this.nearQ = bq; return best;
  }
  down(id, px, py, e = null) {
    if (this.dead || this.gone || (e && (input.dragging() || (e.width || 0) > 90))) return;
    const f = this.near(px, py); if (!f) return;
    const P = { id, f, sx: px, sy: py, held: false, t: 0 }; this.ptrs.set(id, P); this.idle = 0;
    this.stat.touch.push(performance.now());
    if (this.nearQ < 1.45) this.take(P, px, py); // on it (or nearly): it answers now. Elsewhere it waits to see a drag or a tap.
  }
  take(P, px, py) {
    P.held = true; this.front = P.f; for (const q of this.ptrs.values()) if (q !== P && q.f === P.f && q.held) q.held = false; // the newest finger wins
    this.onPlane(px, py, P.f.z, _w); P.f.grab(_w.x, _w.y);
    if (P.f.kind === 'cloud') wsound.squeeze();
    if (P.f.kind === 'wind') { this.W.trail.cut(); this.W.trail.add(_w.x, _w.y); }
  }
  drag(id, px, py) {
    const P = this.ptrs.get(id); if (!P) return;
    this.idle = 0;
    if (!P.held) { if (P.lost || Math.hypot(px - P.sx, py - P.sy) < 8) return; this.take(P, P.sx, P.sy); }
    const f = P.f; if (!f.on) { P.held = false; P.lost = true; f.held = 0; return; }
    this.onPlane(px, py, f.z, _w); const ox = f.fing.x; f.move(_w.x, _w.y);
    if (f.kind === 'wind') { this.W.trail.add(_w.x, _w.y); this.W.leaves.push(_w.x, _w.y, _w.x - ox); }
  }
  up(id, cancel) {
    const P = this.ptrs.get(id); if (!P) return; this.ptrs.delete(id);
    if (P.held) { P.f.let(); return; }
    if (cancel || P.lost || !P.f.on || this.poked === P.sx + P.sy) return;
    // a tap on open sky: the nearest friend answers it
    if (P.sy < innerHeight * 0.62) { P.f.tap(); }
  }

  // ---------- pokes on the hill ----------
  pokeAt(x, y) {
    if (this.near(x, y) && this.nearQ < 1.0) return false; // that one is for the weather
    const hit = this.hillPoke(x, y) || super.pokeAt(x, y);
    if (hit) this.poked = x + y;
    return hit;
  }
  hillPoke(x, y) {
    const W = this.W, at = (o, h, r, fn) => { const c = project(_p3.copy(o.position).setY(o.position.y + h)); const u = innerHeight / 11; if (Math.hypot(c.x - x, c.y - y) > r * u) return false; fn(); return true; };
    return at(W.flower, 1.2, 0.85, () => { W.nodK = 0.001; W.pulse = 0.08; sfx.tap(); }) || at(W.tree, 2.4, 1.2, () => { W.gust(1.6 * (x < innerWidth / 2 ? 1 : -1)); sfx.rustle?.(); }) || at(W.house, 1.3, 1.1, () => { input.press(W.house, 160); wsound.pat(); });
  }

  // ---------- rounds ----------
  startRound(r) {
    const R = this.R = this.plan[r], W = this.W; this.won = false; this.prog = 0; this.used = new Set(); this.freeT = 0; this.said = false;
    if (!(r === 0)) this.setFriends(r);
    this.phase = 'play'; this.t0 = performance.now(); this.goPending = false; // the weather has been open all along: no Go! badge over the sky
    const kind = this.level === 2 ? 'thing' : R.want; this.shown = this.shown || new Set();
    const both = R.other ? [kind, R.other] : [kind]; this.demoDone = both.every((k) => this.shown.has(k)); both.forEach((k) => this.shown.add(k)); this.demoDur = R.other ? 4.3 : 2.5;
    if (this.level === 0) {
      if (R.want === 'sun') { W.bowReady = true; } 
    } else if (this.level === 1) {
      if (r === 0) { W.growAt = 0; W.sad = 1; }
      if (R.want === 'snow') this.P.play('sledgewait');
      if (R.want === 'sun') { this.P.play('cold'); W.bowReady = false; }
      if (r === 4) { this.P.pondSad = true; }
    } else {
      if (this.laid !== r) this.lay(r); // (usually they came out while Monkey was still playing)
      this.P.play(R.act); if (R.sky === 'snow') this.P.off('shades'); if (this.fr[R.sky]) this.fr[R.sky].rose = false;
    }
    this.cue();
    if (this.pend) { const p = this.pend; this.pend = null; this.give(...p); } // she had already chosen
  }
  promptText() { const R = this.R; if (!R) return ''; if (this.level === 2) return this.errorlessOn || this.ladder >= 1 ? R.tell : R.ask; if (this.level === 1) return this.errorlessOn || this.ladder >= 1 ? MAKE[R.want] : R.ask; return ASK[R.want]; }
  target() { return this.level === 2 ? null : this.R.want === 'all' ? this.fr[['cloud', 'wind', 'sun', 'snow'].find((k) => !this.used.has(k)) || 'cloud'] : this.fr[this.R.want]; }
  // the hand shows the gesture on the real thing. With two to choose from it shows both, left then right, without telling
  // which; only when she is stuck does it go to the one that helps.
  showHint() {
    if (this.level === 2) { const c = this.item(this.R.need); if (c) fx.ghostPath([c.o.position.clone().setY(c.o.position.y + 0.6), this.P.m.position.clone().setY(this.P.m.position.y + 1.2)], { mode: 'drag' }); return; }
    const o = this.R.other && !this.ladder && this.fr[this.R.other]; if (!o) { this.handOn(this.target()); return; }
    const [a, b] = [this.target(), o].sort((p, q) => p.home.x - q.home.x), r = this.round; this.handOn(a, 1.95);
    this.wait(2.1).then(() => { if (this.demoing && !this.won && this.round === r) this.handOn(b, 1.95); });
  }
  handOn(f, maxDur = 2.4) {
    const p = f.kind === 'sun' ? f.home : f.pos, s = f.size * f.k, v = (x, y) => new T.Vector3(clamp(p.x + x * s, f.bounds.x0 - 1, f.bounds.x1 + 1), p.y + y * s, f.z + 0.7);
    if (f.kind === 'sun') fx.ghostPath([v(0, 0.1), new T.Vector3(p.x, f.bounds.y1, f.z + 0.7)], { mode: 'drag', maxDur });
    else if (f.kind === 'wind') { const a = f.dir > 0 ? 1 : -1; fx.ghostPath([v(-1.7 * a, 0), v(1.9 * a, 0.25)], { mode: 'drag', maxDur }); }
    else fx.ghostPath([v(-0.8, -0.1), v(0.8, 0.1), v(-0.8, -0.05), v(0.8, 0.1)], { mode: 'drag', maxDur });
  }
  // Level 3: the hand passes over all three things and on to Monkey (which one is hers to find)
  demoL3() { const v = this.P.m.position; fx.ghostPath([...this.things.map((c) => c.home.clone().setY(c.home.y + 0.6)), v.clone().setY(v.y + 1.2)], { mode: 'scan' }); }
  nudge() { const f = this.target(); if (f) { f.sqV += 3.4; } else { const c = this.item(this.R.need); if (c) input.press(c.o, 220); } }
  makeErrorless() {
    if (this.level === 2) { for (const c of this.things || []) if (c.id !== this.R.need) c.kw = 0.72; return; }
    if (this.R.other) { this.fr[this.R.other].kWant = 0.55 * this.kOf('sun', 1); this.grow(this.fr[this.R.want], 9); }
    this.boost = 1.8;
  }
  // the one that helps swells a little (never past the caption or the screen's edge)
  grow(f, by) { f.kWant = Math.min(this.kOf(f.kind, 1), f.kWant * by); this.bounds(); f.home.y = Math.min(f.home.y, f.bounds.y1); }

  update(dt, t) {
    const W = this.W, P = this.P; if (!this.sized && this.active) this.setFriendsAgain();
    for (const p of this.ptrs.values()) if (!p.held && !p.lost) { p.t += dt; if (p.t > 0.28 && this.nearQ < 3 && p.sy < innerHeight * 0.62) this.take(p, p.sx, p.sy); }
    if (this.phase === 'play' && [...this.ptrs.values()].some((p) => p.held)) this.idle = 0;
    // Level 3: the weather is already here (she can still make more of it)
    const own = this.level === 2 && this.R && !this.finaleOn ? this.fr[this.R.sky] : null;
    if (own && own.on && own.kind !== 'sun') { own.flow = Math.max(own.flow, own.kind === 'snow' ? 0.75 : 0.42); if (own.kind === 'wind' && Math.abs(W.wind) < 0.62) W.wind += dt * 1.3 * (this.windDir = this.windDir || 1); }
    if (own && own.on && own.kind === 'sun' && !own.held && !own.rose) { own.rose = true; own.stay = true; own.home.set(own.home.x, own.bounds.y1); }
    this.makeRoom(dt); for (const f of this.list) f.update(dt, t);
    this.weather(dt, t); if (this.finaleOn) this.playAlong();
    W.update(dt, t); P.update(dt, t); this.poseThings(dt, t);
    if (this.deep > 0) { this.deep -= dt; const S = cover.snow; for (let i = 0; i < S.length; i++) S[i] += (0.92 - S[i]) * Math.min(1, dt * 1.6); } // it snows on, so there is something to slide on
    if (this.phase === 'play') this.judge(dt);
    // how long she has ever had nothing to touch (read by the QA scripts)
    const open = this.list.some((f) => f.on) && !this.gone; this.stat.gap = open ? 0 : this.stat.gap + dt; this.stat.longest = Math.max(this.stat.longest, this.stat.gap);
  }
  // the friend she is moving passes in front of the others: they step back while it goes by, so no two ever run into each other
  makeRoom(dt) {
    const a = this.front;
    for (const f of this.list) {
      if (f.kind === 'sun') continue; let by = 0;
      if (a && a !== f && a.kind !== 'sun' && a.g.visible && f.g.visible) { const dx = f.pos.x - a.pos.x, w = (a.side(Math.sign(dx)) + f.side(-Math.sign(dx))) * 1.12 + 0.35, h = a.half[1] + f.half[1] + 0.5; if (Math.abs(dx) < w && Math.abs(f.pos.y - a.pos.y) < h) by = 1.0 * (a.size * a.k + f.size * f.k); }
      f.back = (f.back || 0) + (by - (f.back || 0)) * Math.min(1, dt * (by ? 16 : 5));
    }
  }
  setFriendsAgain() { const a = this.active; if (!a) return; this.bounds(); const n = a.length; a.forEach((k, i) => { const f = this.fr[k], h = this.slot(k, i, n); if (k !== 'sun' || !f.stay) f.home.copy(h); }); }

  // what each friend's working does to the hill
  weather(dt) {
    const W = this.W, F = this.fr, boost = this.boost || 1; let rain = 0, snow = 0;
    const c = F.cloud, s = F.snow, w = F.wind, u = F.sun;
    if (c.g.visible && c.eff > 0.02) {
      const [a, b] = c.half; rain = c.eff; W.rainFx.pour(210 * Math.min(1.35, c.eff), dt, c.pos.x, c.pos.y - b * 0.55, a * 0.82, c.held ? c.fing.x : c.pos.x);
      const am = dt * c.eff * PACE.cloud * boost; W.water(am, c.pos.x);
      if (!(this.level === 1 && this.R && this.R.want !== 'cloud' && !this.finaleOn)) { const near = Math.exp(-(((c.pos.x + 2.6) / 4.2) ** 2)); W.growAt = Math.min(1, W.growAt + am * (0.65 + 0.6 * near)); W.sad = Math.max(0, W.sad - am * 2.5); }
      if (Math.random() < c.eff * dt * 1.5) W.pulse = 0.03;
    }
    if (s.g.visible && s.eff > 0.02) { const [a, b] = s.half; snow = s.eff; W.snowFx.shed(62 * Math.min(1.4, s.eff) * boost, dt, s.pos.x, s.pos.y - b * 0.5, a * 0.95); }
    if (w.gust) { W.gust(w.gust * (0.6 + 0.4 * w.power)); this.bank = Math.min(3.4, (this.bank || 0) + Math.abs(w.gust)); w.gust = 0; }
    if (w.on && w.held && w.live > 0) { this.bank = Math.max(this.bank || 0, dt * 3.2); if (W.wind * w.dir < 0.42) W.wind += w.dir * dt * 1.4 * w.power; } // a slow swipe is a real breeze too
    if (this.bank > 0) { const go = Math.min(this.bank, dt * 5.5); this.bank -= go; this.blown = (this.blown || 0) + go; } // (and a wild one does not rush the round)
    W.rain = rain; W.snowing = snow;
    W.sunOut = u.on; W.calm = this.active.length > 2 ? 0 : this.active.length > 1 ? 0.3 : 1; W.heat += ((u.on ? u.heat || 0 : 0) - W.heat) * Math.min(1, dt * (u.held ? 40 : 6));
    // In the sun's own round its warmth takes a while: more while she pulls, and left alone it sinks slowly back down the sky.
    const own = u.on && this.phase === 'play' && !this.won && this.R && this.R.want === 'sun'; W.dryK = own ? (0.26 + 0.34 * Math.min(1, u.held ? u.fv.length() * 0.22 : 0)) * boost : 1;
    if (own && !u.held && u.stay) { const B = u.bounds, mid = B.y0 + (B.y1 - B.y0) * 0.42; if (u.home.y > mid) u.home.y = Math.max(mid, u.home.y - (B.y1 - B.y0) * 0.16 * dt); }
    // (with all four out, the sun leaves her snow and puddles alone while another one is working)
    if (u.on) { if (this.active.length < 3) W.shine(W.heat, dt); else if (u.held ? u.moved > 0.6 : performance.now() < (this.sunT || 0)) { if (u.held) this.sunT = performance.now() + 3000; W.shine(W.heat, dt * 0.8); } }
    if (u.g.visible) { _p3.set(u.pos.x, u.pos.y, u.z).project(camera); W.sunAt(_p3, Math.min(1, 0.35 + W.heat) * (u.gone ? 0.5 : 1)); } else W.skyU.uSun.value.z *= Math.exp(-dt * 4);
    // rain and then sun: a rainbow, every time
    this.wetT = rain > 0.2 ? 40 : Math.max(0, (this.wetT || 0) - dt);
    if (W.heat > 0.6 && u.on && this.wetT > 0 && !W.bowWant) W.showRainbow(); if (W.bowWant && (W.heat < 0.3 || !u.on) && !this.keepBow) W.bowWant = 0;
    const moving = u.held && u.g.visible ? Math.min(1, u.fv.length() * 0.25) : 0;
    wsound.rain(Math.min(1, rain), dt); wsound.snow(Math.min(1, snow), dt); wsound.wind(Math.min(1, Math.abs(W.wind)) * (this.level === 2 && !w.held ? 0.5 : 1)); wsound.sun(W.heat, moving);
  }

  // has she done it? (read from the hill itself, so anything she does counts, whenever she does it)
  judge(dt) {
    if (this.won || this.busy) return;
    const W = this.W, R = this.R, want = this.level === 2 ? null : R.want, F = this.fr;
    if (this.level === 2) return;
    if (want === 'all') return this.freePlay(dt);
    let k = 0;
    if (want === 'cloud') k = this.level === 1 && this.round === 4 ? W.pond.want / 0.9 : Math.min(W.growAt / 0.97, W.puddle.want / 0.7);
    if (want === 'sun') k = this.level === 1 ? Math.min(W.heat / 0.8, 1 - Math.max(0, W.mean('snow') - 0.06)) : Math.min(W.heat / 0.72, 1 - Math.max(0, W.puddle.want - 0.12));
    if (want === 'wind') { const b0 = this.blown0 ?? (this.blown0 = this.blown || 0); k = ((this.blown || 0) - b0) * PACE.wind * (this.boost || 1); W.kHold = Math.min(0.55, k * 0.55); }
    if (want === 'snow') k = Math.max(W.mean('snow') / 0.74, F.snow.work * 0.075 * (this.boost || 1));
    this.prog = k;
    if (k >= 1) { this.win(); return; }
    // the hill answers along the way
    if (want === 'cloud' && this.level === 0 && k > 0.12) this.P.play('sunny');
    if (R.other && !this.said) this.checkOther(F[R.other], F[want]);
  }
  // the wrong weather does its thing for a moment, then whoever needed something shakes its head
  checkOther(o, want) {
    const used = o.kind === 'sun' ? (o.heat || 0) > 0.42 && !o.held : o.work > 0.85 || (o.kind === 'wind' && Math.abs(this.W.wind) > 0.75);
    if (!used) return;
    this.said = true; o.power = 0.3; o.work = 0; const W = this.W;
    if (this.R.want === 'cloud' && this.round === 0) { W.nodK = 0.001; W.sad = 1; } else if (this.round === 4) { /* the penguin just keeps looking */ } else this.P.nope = 1;
    if (o.kind === 'sun') { o.home.set(o.home.x, this.slot('sun', 1, 2, o.kWant).y); o.stay = true; }
    o.kWant = Math.max(0.5 * this.kOf('sun', 1), o.kWant * 0.8); this.grow(want, 1.1); want.sqV += 3; this.redirect(MAKE[this.R.want]);
    this.wait(3).then(() => { this.said = false; });
  }
  freePlay(dt) {
    const F = this.fr; if (F.cloud.work > 0.9) this.used.add('cloud'); if (F.snow.work > 0.9) this.used.add('snow'); if ((this.blown || 0) - (this.blown0 ?? (this.blown0 = this.blown || 0)) > 7) this.used.add('wind'); if (F.sun.moved > 1 || F.sun.tapped) this.used.add('sun');
    if ([...this.ptrs.values()].some((p) => p.held) || this.list.some((f) => f.flow > 0.2)) this.freeT += dt;
    this.playAlong();
    if (this.freeT > 16 || (this.used.size >= 4 && this.freeT > 9)) { this.won = true; this.success(null, '', { payoff: this.wait(0.3), still: 0, watch: false }); }
  }
  // Monkey plays in whatever she made last
  playAlong() {
    const W = this.W, P = this.P, F = this.fr; let k = null, best = 0.25;
    for (const f of this.list) { const v = f.kind === 'sun' ? (f.held && f.moved > 0.8 && W.heat > 0.5 ? 1 : 0) : f.flow * (f.kind === 'wind' ? 1.3 : 1); if (v > best) { best = v; k = f.kind; } }
    if (!k || k === this.along || performance.now() - (this.alongT || 0) < 1600) return;
    if ((k === 'cloud' && W.puddle.want < 0.25) || (k === 'snow' && F.snow.work < 1.2)) return;
    if (P.act === 'sledge' && P.step > 0 && P.step < 4) return; // (she finishes her slide first)
    this.along = k; this.alongT = performance.now();
    if (k === 'snow') { P.thenSledge = W.mean('snow') > 0.35; P.loop = !P.thenSledge; } else P.loop = false;
    P.play({ cloud: 'puddle', wind: 'kite', snow: 'flake', sun: 'sunny' }[k]); this.dress({ cloud: 'puddle', snow: 'snow', sun: 'sunny' }[k]);
  }
  // what she wears for each weather: the wrong things come off, the right thing flies on
  dress(mode) {
    const P = this.P, on = { puddle: 'wellies', sunny: 'shades', snow: 'beanie', sledge: 'beanie' }[mode]; if (!on) return;
    for (const n of ['wellies', 'shades', 'beanie']) if (n !== on && !(n === 'wellies' && on === 'shades')) P.off(n);
    P.wear(on);
  }
  async win() {
    this.won = true; const W = this.W, P = this.P, R = this.R, kind = R.want, F = this.fr[kind]; this.boost = 1; this.blown0 = null;
    let pay = 2.4, at = P.m.position;
    if (kind === 'cloud' && !(this.level === 1 && this.round === 4)) { W.growAt = 1; W.pulse = 0.14; W.nodK = 0.001; wsound.sip(); at = W.flower.position; P.play('puddle'); this.dress('puddle'); pay = 2.6; }
    else if (kind === 'cloud') { W.pond.want = 1; P.pondSad = false; P.play('puddle'); this.dress('puddle'); at = P.p.position; }
    else if (kind === 'sun') { P.play('sunny'); this.dress('sunny'); pay = 2.5; }
    else if (kind === 'wind') { P.play('kite'); pay = 2.6; }
    else if (kind === 'snow') { this.dress('snow'); if (this.level === 0) { P.thenSledge = true; P.play('flake'); } else P.play('sledge'); pay = 2.8; }
    // whoever comes next is already on the way while Monkey plays
    const next = this.round + 1; this.wait(1.3).then(() => { if (next < this.plan.length) this.setFriends(next); });
    this.success(at, '', { payoff: this.wait(pay), still: 0.2 });
    F.mood('joy');
  }

  // ---------- Level 3: three things to choose from ----------
  // Each lies or stands as the real thing would: the hat on its brim, the scarf round a little wooden stand, the umbrella tipped on its side.
  // rest: how it waits on the grass; held: how she carries it.
  makeThing(id) {
    const o = new T.Group(), g = new T.Group(), at = (x, y, z, rx, ry, rz) => ({ p: new T.Vector3(x, y, z), q: new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')) }); let m, k = 1, rest, held, stand = null, tail = null;
    if (id === 'umbrella') { m = propModel('prop_word_umbrella'); k = 0.62; rest = at(-0.56, 0.13, 0, 0.10, -0.12, -1.03); held = at(0, 0, 0, 0.12, 0, 0.16); }
    else if (id === 'scarf') { m = scarfProp(); k = 0.62; rest = at(0, 0.13, 0, -0.04, 0.12, 0.03); held = at(0, 0.02, 0, -0.1, 0.1, 0.08); stand = makeStand(1.34); }
    else if (id === 'kite') { ({ g: m, tail } = makeKite()); k = KITE_K; rest = at(0, 0.36, -0.38, -1.18, 0, 0.10); held = at(0, 0.72, 0, KITE_UP, 0, 0); }
    else if (id === 'sunhat') { m = garmentProp('monkey', 'cloth_head_sunhat'); k = 0.74; rest = at(0, 0.10, 0, 0.13, 0.1, 0.03); held = at(0, 0.40, 0, 0.75, 0, 0); }
    else { m = garmentProp('monkey', 'cloth_feet_wellies'); k = 1.35; rest = held = at(0, 0, 0, 0.12, 0, 0); }
    m.scale.setScalar(k); g.add(m); g.position.copy(rest.p); g.quaternion.copy(rest.q); o.add(g); return { id, o, g, m, tail, stand, rest, held, k, kw: 1, ks: 1, up: 0 };
  }
  // the three things of round r, out on the grass and hers to pick up at once
  lay(r) {
    const R = this.plan[r], old = this.things || []; this.things = []; this.laid = r;
    for (const c of old) { if (c.tap) input.remove(c.tap); for (const x of [c.stand, c.taken ? null : c.o]) if (x && x.parent === this.root) { this.root.remove(x); disposeTree(x); } }
    R.things.forEach((id, i) => {
      const c = this.makeThing(id), x = ROW.x[i] * Math.min(1, camera.aspect / 1.5), home = new T.Vector3(x, hill(x, ROW.z) + 0.02, ROW.z); c.home = home; c.r = r;
      for (const q of [c.o, c.stand]) if (q) { q.position.copy(home); q.scale.setScalar(0.01); this.root.add(q); }
      c.ph = i * 1.7; c.ks = 0; this.wait(i * 0.07).then(() => this.s.anim(0.38, (e) => { c.ks = e; }));
      c.tap = input.addDrag(c.o, { radius: 0.85, offset: new T.Vector3(0, 0.5, 0), autoHome: false, minY: home.y, onMove: () => { const p = c.o.position, e = this.edge(home.z) - 0.75; p.x = clamp(p.x, -e, e); p.y = clamp(p.y - 0.62, home.y, 4.6); }, // held by the middle, not by its foot, and always whole on screen
        zones: () => [{ pos: this.P.m.position.clone().setY(this.P.m.position.y + 1.1), radius: 1.7, monkey: true }], onDrop: (zone, info) => this.give(c, zone, info) });
      this.things.push(c);
    });
  }
  item(id) { return (this.things || []).find((c) => c.id === id); }
  poseThings(dt, t) { for (const c of this.things || []) { c.kk = (c.kk ?? 1) + ((c.kw - (c.kk ?? 1)) * Math.min(1, dt * 5)); const k = Math.max(0.01, c.ks * c.kk * (1 + Math.sin(t * 2 + c.ph) * 0.015)); if (!c.taken && !c.fading) c.o.scale.setScalar(k); if (c.stand && !c.gone) c.stand.scale.setScalar(k);
    // picked up it turns the way she carries it, and lies down again at home
    const up = c.taken || c.o.userData.dragging || c.o.position.distanceToSquared(c.home) > 0.09 ? 1 : 0; if (c.up !== up) { c.up += (up - c.up) * Math.min(1, dt * 11); if (Math.abs(up - c.up) < 0.004) c.up = up; c.g.position.lerpVectors(c.rest.p, c.held.p, c.up); c.g.quaternion.slerpQuaternions(c.rest.q, c.held.q, c.up); }
    if (c.tail) { c.tail.rotation.x = 0.30 * (1 - c.up); c.tail.rotation.z = 0.06 + Math.sin(t * 3 + c.ph) * 0.12 * c.up; }
  } }
  // onto Monkey, or a tap: either way she chose it
  give(c, zone, info) {
    if (c.taken) return;
    // the next things are already out while Monkey plays: if she chooses now, the game goes straight on with it
    if (this.busy && !this.finaleOn && c.r === this.round && (zone || info.tapped)) { if (this.pend && this.pend[0] !== c) input.sendHome(this.pend[0].tap, { to: this.pend[0].home }); this.pend = [c, zone, info]; this.skip?.(); return; }
    if (this.won || this.busy) { input.sendHome(c.tap, { to: c.home }); return; }
    if (!zone && !info.tapped) { input.sendHome(c.tap, { to: c.home }); return; }
    if (c.id !== this.R.need) { this.P.nope = 1; input.sendHome(c.tap, { to: c.home }); this.redirect('Try another one!', { obj: c.g }); return; }
    this.won = true; c.taken = true; input.remove(c.tap);
    const P = this.P, R = this.R, from = c.o.position.clone(), W = this.W; let on = null; if (R.sky === 'cloud') { W.puddle.want = Math.max(W.puddle.want, 0.85); W.puddle2.want = 0.7; } // it has rained enough to jump in
    if (c.id === 'umbrella') { on = P.takeBrolly(c.o); on.then(() => P.play('puddle')); }
    else if (c.id === 'kite') { W.kBase = from.clone().add(c.held.p); W.kP.copy(W.kBase); W.kUp = 0; W.kUpV = 0; W.kNew = 1; W.kite.visible = true; this.root.remove(c.o); P.play('kite'); }
    else { const name = { sunhat: 'sunhat', scarf: 'scarf', boots: 'wellies' }[c.id]; const g = c.m; from.add(c.g.position); g.quaternion.copy(c.g.quaternion); this.root.remove(c.o); g.position.copy(from); this.root.add(g); on = P.wear(name, from, g, c.id === 'scarf' ? { k: 0.6, y: 1.37 } : null); on.then(() => { P.play(R.then); if (c.id === 'scarf') { P.wear('mittens'); this.deep = 2.4; } if (c.id === 'sunhat') P.wear('shades'); if (c.id === 'boots') P.wear('raincoat'); }); }
    for (const o of this.things) { if (o !== c) { o.fading = true; input.remove(o.tap); this.fadeAway(o.o, 0.4); } if (o.stand) { o.gone = true; this.fadeAway(o.stand, 0.4); } }
    const next = this.round + 1;
    // the next task is on the grass, ready, while Monkey is still playing with this one
    if (next < this.plan.length) { this.wait(0.85).then(() => this.lay(next)); this.wait(1.2).then(() => this.setFriends(next)); }
    this.success(P.m.position, '', { payoff: Promise.race([this.wait(2.7), new Promise((go) => { this.skip = go; })]), still: 0.1 });
  }
  // what she wore goes by the house and stays there
  async afterSuccess() {
    if (this.level !== 2) return;
    const P = this.P, n = this.R.need;
    if (n === 'umbrella' && P.brolly) { const b = P.brolly; P.brolly = null; P.stow(null, { x: -1.7, z: -0.45, y: 0.06, rx: 0.15, rz: -0.75, s: 0.62 }, b); }
    if (n === 'sunhat') { P.off('shades'); P.stow('sunhat', { x: -5.0, z: -0.75, y: 0.02, rx: 0.2, s: 0.7 }); }
    if (n === 'boots') { P.off('raincoat'); P.stow('wellies', { x: -3.75, z: -0.3, y: 0.02, ry: 0.3, s: 0.66, arc: 0.7 }); }
    if (n === 'kite') this.W.kHome = true;
  }

  // ---------- the end: all her weathers, hers to play with ----------
  creationView() { return { pos: [0, 4.0, 13.4], look: [0, 2.2, 0], dur: 1.1 }; }
  creationObjects() { return []; }
  get admireTime() { return this.level === 0 ? 5 : 9; }
  onFinale() {
    this.finaleOn = true; this.phase = 'end'; this.R = { want: 'all' }; this.keepBow = true; this.W.showRainbow(); this.used = new Set(); 
    this.plan = this.plan.concat([{ want: 'all' }]); const lv = this.level; if (lv === 0) return; const r = this.plan.length - 1; this.setFriendsAll(r);
  }
  setFriendsAll() { const p = this.plan, lv = this.level; this.level = 0; this.plan = [{ want: 'all' }]; this.setFriends(0); this.plan = p; this.level = lv; }
  async takePhoto() { this.photo = true; return super.takePhoto(); }

  // ---------- plays itself (tests) ----------
  autoStep(wrongFirst = false) {
    if (this.dead || this.sim || this.won) return;
    if (this.level === 2) { const c = wrongFirst ? this.things.find((x) => x.id !== this.R.need) : this.item(this.R.need); if (c && !c.taken) { this.autoN = (this.autoN || 0) + 1; if (this.autoN % 3 === 0 || !wrongFirst) this.give(c, { monkey: true }, { tapped: false }); } return; }
    const f = wrongFirst && this.R.other && !this.said ? this.fr[this.R.other] : this.target(); if (f && f.on) this.play(f);
  }
  // one gesture with a make-believe finger, through the same code as a real one
  play(f, dur = 0.88) {
    this.sim = true; const to = (x, y) => project(_p3.set(x, y, f.z)), p = f.pos.clone(), a = f.half[0], id = 'auto'; let q = to(p.x, p.y); const sx = this.simDir = -(this.simDir || -1); this.down(id, q.x, q.y);
    return this.s.anim(dur, (_, k) => {
      if (f.kind === 'sun') q = to(p.x + Math.sin(k * 3) * 0.2, p.y + (f.bounds.y1 - p.y) * k * 0.62 + 0.4 * k);
      else if (f.kind === 'wind') q = to(clamp(p.x + sx * k * 4.6, f.bounds.x0, f.bounds.x1), p.y + Math.sin(k * 5) * 0.3);
      else q = to(p.x + Math.sin(k * Math.PI * 4) * a * 0.6 + (this.simX ?? 0) * k, p.y + Math.sin(k * Math.PI * 6) * 0.2);
      this.drag(id, q.x, q.y);
    }).then(() => { this.up(id); this.sim = false; if (f.kind === 'snow') this.simX = p.x > 2 ? -2.4 : p.x < -2 ? 2.4 : this.simX || 2.4; else this.simX = 0; });
  }
}
// a little turned wooden stand, h high, with a round top to hang things on
function makeStand(h) {
  const g = new T.Group(), P = [[0, 0], [0.30, 0], [0.32, 0.035], [0.29, 0.075], [0.12, 0.10], [0.062, 0.17], [0.055, h * 0.55], [0.062, h - 0.17], [0.05, h - 0.12]].map(([x, y]) => new T.Vector2(x, y));
  const top = mesh(new T.SphereGeometry(0.10, 16, 12), 0xa86d3c, { outline: 0.018 }); top.position.y = h - 0.06; g.add(mesh(new T.LatheGeometry(P, 18), 0xc98a52, { outline: 0.02 }), top);
  g.traverse((o) => { if (o.isMesh && !o.userData.outline) { o.castShadow = true; o.receiveShadow = true; } }); return g;
}
