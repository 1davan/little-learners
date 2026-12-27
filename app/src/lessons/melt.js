// Ice rescue (Snow Island). Topics: "States of Matter Vocabulary", "Sunlight warms things up", "Temperature".
// Design: docs/design/ISLANDS.md section 7. Someone is frozen in a block of clear ice; she warms it with a finger.
//   Level 1  rub: a little sun follows her finger over the ice. A duck, a ball, the fox's mitten, a fish, a baby seal.
//   Level 2  which one is hot? Two things to pick up: the hot one melts, the cold one only makes frost.
//   Level 3  both ways (melt-party.js): pour juice, snow on it until it is ice lollies, melt the gate to let three friends
//            in, hand the lollies out by colour, then free a baby seal with the right one of three things.
// How it feels: every pointer event melts the ice in that same event, along the whole path since the last one, so a fast
// finger leaves no gaps; a finger that rests melts only its own spot; a tap melts a dab; any number of fingers work;
// lifting never undoes anything. Touch the ice anywhere and the sun comes to her finger.
// The ice itself is melt-ice.js, the place and its water melt-stage.js, the things she holds melt-tools.js.
import * as T from '../three.js';
import { Lesson } from '../engine/lesson.js';
import { makeAnimal, setFace, poke, hop } from '../engine/actors.js';
import { makeDuck } from '../engine/beach.js';
import { propModel } from '../engine/prop-models.js';
import { sfx } from '../engine/audio.js';
import { fx } from '../engine/fx.js';
import { cursor } from '../engine/cursor.js';
import { inkOutline } from '../engine/toon.js';
import { setCamera, project, screenRadius } from '../engine/stage.js';
import { Ease } from '../engine/tween.js';
import { Ice } from './melt-ice.js';
import { LOOKS, makeSnow, makeFire, Puddle, Water, Puffs, groundAt, pool, tanV, fitView, corners } from './melt-stage.js';
import { Tool, boxOf } from './melt-tools.js';
import { MeltSound } from './melt-sound.js';
import { party } from './melt-party.js';

const V3 = (x, y, z) => new T.Vector3(x, y, z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const DONE = 0.72;       // how much of the front is gone when it breaks
const HOLD = 0.3, MOVE = 0.085; // melting under a resting finger (a second), and for each unit she rubs
const REACH = 0.62;             // the finger's warmth, in world units
const HOLD_Z = 0.72;            // how far in front of the ice she holds things

// what is frozen: who (a friend) or model (a toy), h = how tall it is made, seat = where it goes afterwards
const FROZEN = [
  [{ who: 'duck', h: 1.75, seat: 1 }, { model: 'prop_word_ball', h: 1.55, spot: 'ball' }, { model: 'prop_melt_mitten', h: 1.7, spot: 'fox' }, { model: 'prop_fish', h: 1.35, spot: 'fish', ry: -0.35 }, { who: 'seal', h: 1.75, seat: 4 }],
  [{ who: 'penguin', h: 1.95, seat: 0, hot: 'sun', cold: 'ice' }, { who: 'bunny', h: 2.3, seat: 1, hot: 'cocoa', cold: 'snowball' }, { who: 'owl', h: 1.95, seat: 2, hot: 'candle', cold: 'icecream' }, { who: 'cat', h: 2.05, seat: 3, hot: 'soup', cold: 'lolly' }, { who: 'polarbear', h: 2.1, seat: 4, hot: 'kettle', cold: 'cloud' }],
  [],
];
const P3 = (x, z) => new T.Vector3(x, 0, z);
const narrow = () => innerWidth / innerHeight < 1.5;
const CAM = [() => (narrow() ? 8.7 : innerWidth / innerHeight < 1.7 ? 8.3 : 7.9), () => (narrow() ? 8.4 : innerWidth / innerHeight < 1.7 ? 8.3 : 7.9)];
// a place on the snow by where it is seen: u = -1..1 across her screen, z = how far back
const seen = (L, u, z) => P3(u * (CAM[L]() - z) * tanV() * (innerWidth / innerHeight), z);
// Where everyone goes, for each level. One hand's width of clear snow round each; the way there never crosses anyone.
// Level 1: duck, fire and fox in a row at the back; the two toys lie in front of them, lower in the picture.
const LAY = [
  () => { const n = narrow(), z = n ? 1.5 : 1.15; return { fire: seen(0, n ? 0.6 : 0.555, -3.4), freed: P3(n ? 2.0 : 2.35, -0.75), pip: seen(0, -0.82, 1.0), pipK: 0.62, ball: seen(0, n ? 0.82 : 0.85, z), fish: seen(0, n ? 0.5 : 0.56, z), next: P3(-3.6, -4.2), side: 2.45,
    seats: { 0: { at: seen(0, n ? 0.81 : 0.745, -3.2), via: [] }, 1: { at: seen(0, n ? 0.41 : 0.385, -4.2), via: [] }, 4: { at: P3(0.25, -2.7), via: [] } } }; },
  () => ({ fire: P3(4.0, -3.2), freed: P3(2.35, -0.75), pip: seen(1, -0.85, -1.3), pipK: 0.62, next: seen(1, narrow() ? -0.53 : -0.46, -4.2), side: narrow() ? 1.85 : 1.95,
    seats: [{ at: P3(6.05, -3.3), via: [P3(4.4, -1.4)] }, { at: P3(2.4, -3.4), via: [] }, { at: P3(4.05, -5.6), via: [P3(1.0, -2.6), P3(1.0, -5.3)] },
      { at: P3(5.5, -5.6), via: [P3(1.0, -2.6), P3(1.0, -5.4), P3(2.6, -7.0), P3(4.7, -7.0)] }, { at: P3(0.25, -2.7), via: [] }] }),
];
// a squarer window sees less to the sides: everything moves in a little
function layFor(L) {
  const k = clamp((innerWidth / innerHeight / 1.75) ** 0.65, 0.78, 1), go = (o) => { if (o && o.isVector3) return new T.Vector3(o.x * k, 0, o.z); if (Array.isArray(o)) return o.map(go); if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([a, b]) => [a, go(b)])); return o; };
  const lay = LAY[L](); return L ? { ...lay, fire: go(lay.fire), freed: go(lay.freed), seats: go(lay.seats) } : lay;
}
const HERE = P3(0, 0), FAR = P3(-10.8, -6); // hers, and the one after next (out of sight)

export default class MeltLesson extends Lesson {
  get totalRounds() { return 5; }

  // ================================================================ the scene
  build() {
    const L = this.level;
    this.goSide = 'left';
    this.snd = new MeltSound(); this.offs.push(() => this.snd.close());
    this.stage = new T.Group(); this.root.add(this.stage);
    for (const o of this.meadow.children) if (o.userData.sun) o.visible = false; // one sun is enough: hers
    this.look = LOOKS[L];
    this.puffs = new Puffs(this.stage, 'steam', 36); this.flakes = new Puffs(this.stage, 'flake', 90);
    this.puddle = new Puddle(L); this.puddles = [this.puddle]; this.stage.add(this.puddle.mesh);
    this.water = new Water(this.stage, this.puddles, () => this.snd.plink());
    this.shards = []; this.tools = []; this.tool = null; this.blocks = []; this.friends = []; this.made = []; this.frozen = new Set(); this.seated = new Set();
    this.ptr = new Map(); this.active = 0; this.worked = 0; this.phase = 'wait'; this.dripT = 0; this.coldT = 0;
    this.listen();
    if (L === 2) { this.party = party(this); this.party.build(); return; }

    this.lay = layFor(L);
    this.stage.add(makeSnow(L));
    const fire = (this.fire = makeFire(L)); fire.position.copy(this.lay.fire); this.stage.add(fire);
    this.view = () => ({ pos: V3(0, 2.5, CAM[L]()), look: V3(0, 1.45, 0) });
    const v = this.view(); setCamera(v.pos, v.look);
    const onSize = () => { if (!this.busyCam && this.view) { const q = this.view(); setCamera(q.pos, q.look); } };
    addEventListener('resize', onSize); this.offs.push(() => removeEventListener('resize', onSize));
    if (this.pip) { this.pip.position.copy(this.lay.pip); this.pip.rotation.y = 0.7; this.pip.scale.setScalar(this.lay.pipK); this.pip.userData.baseScale = this.lay.pipK; }
    if (L === 0) {
      const fox = (this.fox = this.friend('fox', 2.1)); this.sit(fox, 0);
      this.addTool('sun', V3(2.75, 3.05, 1.0)); this.tool = this.tools[0];
    }
    this.plan = FROZEN[L];
    for (let i = 0; i < this.plan.length; i++) { this.addBlock(i); this.blocks[i].group.visible = i < 2; } // all made now, so no round starts with a hitch
  }
  addTool(id, home, stand = false, k = 1) {
    let st = null;
    if (stand) {
      st = propModel('prop_melt_stand', { size: [0.82, 0.62, 0.82] });
      st.position.copy(home); this.stage.add(st); chill(st, this.look.cold); st.updateMatrixWorld(true);
      home = home.clone(); home.y += id === 'icecream' ? 0.1 : id === 'lolly' ? 0.07 : 0.255; // (a cone or a stick is pushed into the snow, not balanced on its tip)
    }
    const t = new Tool(id, home, this, k); t.stand = st; if (id === 'snowball') chill(t.obj, this.look.cold); this.stage.add(t.obj); this.tools.push(t); return t;
  }
  friend(who, h) {
    const g = who === 'duck' ? makeDuck(1) : makeAnimal(who), b = boxOf(g), kk = g.scale.x, k = h / (b.max.y - Math.max(0, b.min.y)) * kk;
    g.scale.setScalar(k); g.userData.baseScale = k; g.userData.tall = h; g.userData.half = Math.min(h * 0.5, ((b.max.x - b.min.x) / 2) * (k / kk));
    return g;
  }
  sit(g, i) { const p = this.lay.seats[i].at; g.position.copy(p); g.rotation.y = this.faceFire(p); this.stage.add(g); this.friends.push(g); this.seated.add(g); }
  faceFire(p) { const f = this.lay.fire, a = Math.atan2(f.x - p.x, f.z - p.z); return clamp(Math.atan2(Math.sin(a), Math.cos(a)), -0.75, 0.75); } // half to the fire, half to her

  // ---------------------------------------------------------------- a block with someone in it
  makeBlock(spec, seed, at) {
    let o;
    if (spec.who) { o = this.friend(spec.who, spec.h); o.userData.noLook = true; }
    else {
      const m = propModel(spec.model), b = boxOf(m), s = spec.h / (b.max.y - b.min.y), c = b.getCenter(V3(0, 0, 0)).multiplyScalar(s);
      m.scale.setScalar(s); m.position.copy(c).negate(); // turns and rolls about its middle
      o = new T.Group(); const mid = new T.Group(); mid.add(m); mid.rotation.y = spec.ry || 0; o.add(mid); o.userData.mid = mid; o.userData.half = spec.h / 2; mid.position.y = spec.h / 2;
      o.userData.toy = true;
    }
    const b = boxOf(o), w = Math.max(spec.h < 1.6 && spec.who ? 1.9 : 2.35, Math.min(3.0, (b.max.x - b.min.x) + 0.62)), h = Math.min(2.95, spec.h + 0.62), d = clamp((b.max.z - b.min.z) + 0.5, 1.7, 2.3);
    o.position.set(-(b.max.x + b.min.x) / 2 * (spec.who ? 0.5 : 1), spec.who ? 0.05 : 0.26, 0);
    if (spec.who && -b.min.z > d / 2) o.position.z = -b.min.z - d / 2 + 0.12;
    const ice = new Ice({ w, h, d, inner: o, seed: seed + 3, N: 20, tint: this.look.tint });
    ice.group.position.copy(at); ice.spec = spec; ice.obj = o; ice.zf = ice.front; ice.gain = ice.d > 2.6 ? 1.6 : 1; // (the widest block is not a longer job)
    const c = pool(this.look.contact, ice.w * 1.7, ice.d * 1.7, 0.55); ice.shade = c; ice.group.add(c);
    this.stage.add(ice.group); this.shadeFrozen(o, false);
    if (spec.who) { this.frozen.add(o); setFace(o.userData.face, 'surprise'); }
    return ice;
  }
  shadeFrozen(o, on) { o.traverse((m) => { if (m.isMesh && !m.userData.outline) { m.userData.sh = 1; m.receiveShadow = on; } }); }
  addBlock(i) { const s = this.plan[i]; if (!s) return; this.blocks[i] = this.makeBlock(s, i * 7 + this.level * 3, [HERE, this.lay.next][i] || FAR); }
  // slides over the snow: a slow push, a long glide, a small settle
  slide(ice, to, dur) { const p = ice.group.position, a = p.clone(); return this.s.anim(dur, (_, q) => { const u = q < 0.2 ? q * q * 2.5 : q - 0.1, e = 1 - (1 - u / 0.9) ** 2; p.lerpVectors(a, to, e); ice.group.rotation.z = Math.sin(Math.min(1, q * 1.15) * Math.PI * 2) * 0.012 * (1 - q); }); }

  // ================================================================ a round
  startRound(r) {
    this.worked = 0; this.coldT = 0; this.chosen = false; this.showing = null;
    if (this.party) { this.party.start(r); return; }
    const ice = this.blocks[r];
    if (r > 0) { // the next one comes from the queue, ready to rub while it is still gliding; another takes its place
      for (const q of this.shards) q.quick = true; // the last of the old ice is gone before the new one glides over it
      this.slide(ice, HERE, 1.2); this.snd.slide();
      const next = this.blocks[r + 1]; if (next) { next.group.visible = true; this.slide(next, this.lay.next, 1.9); }
    }
    this.begin(ice);
    if (this.level === 1) { if (r) this.s.wait(0.3).then(() => this.offer(ice.spec)); else this.offer(ice.spec); }
    this.cue();
  }
  begin(ice) { this.ice = ice; this.phase = 'melt'; this.ticks = 0; this.base = this.puddle.want; if (this.chars) this.scanChars(); }
  // Level 2: one hot, one cold, on heaps of snow either side (which side changes)
  offer(spec) {
    const r = this.round, left = r % 2 === 1, x = this.lay.side, spots = [V3(-x, 0, 2.6), V3(x, 0, 2.6)]; // low in front, clear of the block and of the next one
    for (const [id, k] of [[spec.hot, left ? 0 : 1], [spec.cold, left ? 1 : 0]]) {
      const t = this.addTool(id, spots[k], true);
      if (t.floats) { t.home.y = 0.262 + t.r * 1.02; t.pos.copy(t.home); }
      const s1 = t.stand.scale.clone(); t.size = 0.001; t.big = 0.001;
      this.s.anim(0.4, (_, p) => { const k = 0.05 + 0.95 * Ease.back(p); t.stand.scale.set(s1.x * k, s1.y * k, s1.z * k); t.size = Math.max(0.001, k); }).then(() => { t.size = 1; });
    }
    this.tool = null;
  }
  clearTools(which = () => true) {
    for (const t of this.tools.filter((q) => !q.away && which(q))) { t.away = true; t.held = 0; this.s.anim(0.35, (e) => { const k = Math.max(0.001, 1 - e); t.size = k; t.big = k; if (t.stand) t.stand.scale.setScalar(k * 0.8 + 0.001); }, Ease.in).then(() => { this.stage.remove(t.obj); if (t.stand) this.stage.remove(t.stand); t.obj.visible = false; this.tools = this.tools.filter((q) => q !== t); }); }
    this.tools = this.tools.filter((t) => !t.away || t.obj.visible); if (this.tool && this.tool.away) this.tool = null;
  }

  promptText() {
    if (this.party) return this.party.prompt();
    if (this.level === 1 && !(this.tool && this.tool.hot)) return 'Find the hot one!';
    return 'Rub the ice!';
  }
  get choices() { return this.tools.filter((t) => !t.away); }
  showHint() {
    this.demoDur = undefined;
    if (this.party && this.party.hint()) return;
    const ice = this.ice; if (!ice || this.phase !== 'melt') return;
    const c = ice.group.position, z = c.z + ice.zf + 0.1, w = ice.w * 0.3, h = ice.h;
    const rub = [V3(c.x - w, h * 0.72, z), V3(c.x + w, h * 0.62, z), V3(c.x - w, h * 0.46, z), V3(c.x + w, h * 0.34, z)];
    if (this.tool && this.tool.hot) { fx.ghostPath([this.tool.pos.clone(), ...rub], { mode: 'drag', maxDur: 2.45 }); return; }
    if (this.errorlessOn) { fx.ghostPath([this.choices.find((t) => t.hot).pos.clone(), ...rub], { mode: 'drag', maxDur: 2.45 }); return; }
    // a choice: the hand carries each thing to the ice in turn, left to right. It shows what to do, not which one.
    const all = this.choices.sort((a, b) => a.home.x - b.home.x), n = all.length, each = n > 2 ? 1.5 : 1.7, tok = (this.showing = {}); this.demoDur = each * n;
    all.forEach((t, i) => this.s.wait(i * each).then(() => { if (this.showing === tok && ice === this.ice && this.phase === 'melt' && !this.tool && !t.away) fx.ghostPath([t.pos.clone(), rub[0], rub[1]], { mode: 'drag', maxDur: each - 0.08 }); }));
  }
  nudge(step) {
    if (this.party && this.party.nudge(step)) return;
    const hot = this.choices.filter((t) => t.hot);
    for (const t of (this.errorlessOn || this.tool ? hot : this.choices)) t.hop();
    if (step >= 2 && (this.tool || this.errorlessOn) && hot[0]) hot[0].shine = 3;
  }
  // easier: the cold thing shuffles back and the hot one glows
  makeErrorless() {
    if (this.party && this.party.errorless && this.party.errorless()) return;
    for (const t of this.choices) { if (t.hot) t.shine = 60; else { t.size = 0.72; t.dull = true; } }
  }
  mash() {} // quick little taps are melting, not mashing

  // ================================================================ her fingers
  listen() {
    const cv = document.getElementById('c');
    const down = (e) => this.down(e.pointerId, e.clientX, e.clientY), up = (e) => this.up(e.pointerId);
    const move = (e) => { if (!this.ptr.has(e.pointerId)) return; const ev = e.getCoalescedEvents ? e.getCoalescedEvents() : null; if (ev && ev.length > 1) for (const q of ev) this.move(e.pointerId, q.clientX, q.clientY); this.move(e.pointerId, e.clientX, e.clientY); };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    this.offs.push(() => { cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); });
  }
  toolAt(x, y) { let best = null, bd = 1; for (const t of this.choices) { const d = t.hit(x, y); if (d < bd) { bd = d; best = t; } } return best; }
  get reach() { return this.ice.slab ? REACH * 1.35 : REACH; } // (the gate is wide, and farther off)
  get px() { const g = this.ice.group.position; return Math.max(screenRadius(_a.set(g.x, 1.4, g.z + this.ice.zf), this.reach), Math.min(innerWidth, innerHeight) * 0.07); }
  onIce(x, y) { return this.phase === 'melt' && this.ice && this.ice.over(x, y, this.px * 0.6); }

  down(id, x, y) {
    if (this.dead) return;
    this.showing = null; if (this.demoing) { fx.clearHands(); this.demoing = false; }
    if (this.party && this.party.down(id, x, y)) return;
    if (this.phase === 'done') return;
    const p = { x, y, t: 0, far: 0, still: 0, tool: null };
    const t = this.toolAt(x, y), hot = this.tool && this.tool.hot;
    if (t && !(hot && t !== this.tool && this.onIce(x, y))) this.take(p, t, x, y); // (once she has the hot one, touching the ice is always rubbing it)
    else this.reachFor(p, x, y);
    this.ptr.set(id, p); cursor.setGrab?.(true);
    if (this.ice) this.ice.stir = Math.max(this.ice.stir, 0.55);
    this.warm(p, x, y, x, y, 0.13); // a touch alone melts a dab
  }
  // a finger that comes to the ice brings the warm thing along, wherever it went down
  reachFor(p, x, y) { if (this.tool && !this.tool.held && (this.onIce(x, y) || this.onNext(x, y))) this.take(p, this.tool, x, y); }
  get next() { const b = !this.party && this.phase === 'melt' ? this.blocks[this.round + 1] : null; return b && b.group.visible ? b : null; }
  onNext(x, y) { const b = this.next; return !!b && b.over(x, y, 8); }
  take(p, t, x, y) {
    p.tool = t; t.held++; t.goal = null; sfx.pup(); this.place(t, x, y);
    if (t !== this.tool) { const first = !this.tool; this.tool = t; if (first && t.hot && this.level > 0) { this.clearHints(); this.prompt(); } }
  }
  place(t, x, y) { const z = this.ice ? this.ice.group.position.z + this.ice.zf + HOLD_Z : 1.6; t.to(x, y, z); }
  move(id, x, y) {
    const p = this.ptr.get(id); if (!p || this.dead) return;
    if (this.party && this.party.move(p, x, y)) return;
    const x0 = p.x, y0 = p.y; p.x = x; p.y = y;
    const d = Math.hypot(x - x0, y - y0); if (d < 0.5) return;
    p.far += d; if (d > 2.5) p.still = 0;
    if (p.tool) this.place(p.tool, x, y); else this.reachFor(p, x, y);
    if (!this.ice) return;
    const units = d / (this.px / this.reach); this.ice.stir = Math.min(1, this.ice.stir + units * 0.9);
    p.speed = Math.max(p.speed || 0, units);
    this.warm(p, x0, y0, x, y, Math.min(0.3, units * MOVE * (units > 1 ? 1 / units + 0.35 : 1) + 0.0)); // (a long stroke is spread along its path)
  }
  up(id) {
    const p = this.ptr.get(id); if (!p) return;
    this.ptr.delete(id); if (!this.ptr.size) cursor.setGrab?.(false);
    if (this.party && this.party.up(p)) return;
    if (p.tool) { p.tool.held = Math.max(0, p.tool.held - 1); p.tool.wait = p.far < 14 ? 1.2 : 0.6; }
  }

  // Warm (or chill) the ice from one point of her path to the next.
  warm(p, x0, y0, x1, y1, amt) {
    const ice = this.ice; if (this.phase !== 'melt' || !ice) return;
    const t = p.tool, r = this.px;
    if (t && !t.hot) { // cold on ice: only frost
      const h = ice.dab(x0, y0, x1, y1, r * 1.25, 0, amt * 2.4 + 0.02); if (h.i < 0) this.tease(p, x0, y0, x1, y1, amt);
      if (h.i >= 0) { p.cold = true; if (Math.random() < 0.4) this.flakeAt(h.i); }
      return;
    }
    let k = t ? 1 : 0.85;
    if (!t && this.level > 0) k = ice.mean < 0.05 ? 0.35 : 0; // a bare finger wipes the frost off; the rest needs something hot
    const h = ice.dab(x0, y0, x1, y1, r, amt * k * this.help() * (ice.slab ? 1.5 : ice.gain || 1));
    if (h.i < 0) { this.tease(p, x0, y0, x1, y1, amt); return; }
    if (t && this.level > 0 && !this.chosen && ice.mean > 0.04) { this.chosen = true; this.clearTools((q) => !q.hot); } // she has found it: the cold ones are done
    p.on = 0.12; p.hit = h.i; ice.hot = 0.15;
    if (!t && this.level > 0 && !k) p.bare = true;
  }
  // The next block, waiting beside hers: rubbing it wipes the frost off and it drips and rubs like ice, and its friend
  // looks up; then the one in front wriggles (me first!) and the hand shows the way there.
  tease(p, x0, y0, x1, y1, amt) {
    const b = this.next; if (!b) return;
    const h = b.dab(x0, y0, x1, y1, this.px * 0.75, amt * 1.4, 0, 0.085); if (h.i < 0) return;
    p.next = 0.12; p.nextHit = h.i;
  }
  teased(p, dt) {
    const b = this.next; p.next -= dt; if (!b) return;
    this.snd.rub(0.4); this.dripT -= dt; this.nextT = (this.nextT || 0) + dt; b.awake = 0.6;
    if (this.dripT <= 0) { this.dripT = 0.26; this.drip(p.nextHit, b); }
    if (this.nextT > 1.0) {
      this.nextT = -3.2; const o = this.ice, g = o.group; this.snd.tick(); this.prompt();
      this.s.anim(0.8, (_, q) => { const e = Math.sin(q * Math.PI); g.rotation.z = Math.sin(q * Math.PI * 6) * 0.035 * e; g.scale.set(1 + 0.03 * e, 1 + 0.03 * e, 1); }).then(() => { g.rotation.z = 0; g.scale.setScalar(1); });
      const c = g.position, f = b.group.position; fx.ghostPath([V3(f.x + 0.4, b.h * 0.45, f.z + b.zf), V3(c.x - 0.6, o.h * 0.6, c.z + o.zf), V3(c.x + 0.6, o.h * 0.45, c.z + o.zf)], { mode: 'drag', maxDur: 2.2 });
    }
  }
  help() { return 1 + clamp((this.worked - 9) / 9, 0, 1.4); } // the longer she has rubbed, the more each rub does
  flakeAt(i) { const P = this.ice.P; _a.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); this.ice.group.localToWorld(_a); this.flakes.add(_a.x + (Math.random() - 0.5) * 0.7, _a.y + (Math.random() - 0.3) * 0.5, _a.z + 0.15, { vy: 0.15, s: 0.16 + Math.random() * 0.1, life: 0.9, a: 1 }); }

  // ================================================================ every frame
  update(dt, t) {
    this.t = t;
    this.fire?.userData.anim?.(dt, t);
    let busy = false;
    for (const p of this.ptr.values()) {
      p.t += dt; p.still += dt; if (p.still < 2.5) busy = true; // a finger left lying there is stuck too: the hints still come
      if (this.party && this.party.hold(p, dt)) continue;
      this.warm(p, p.x, p.y, p.x, p.y, HOLD * dt);
      if (p.on > 0) {
        p.on -= dt; this.worked += dt;
        const v = Math.min(1, (p.speed || 0) / (dt * 7)); this.snd.rub(0.22 + 0.78 * v);
        if (p.tool) p.tool.glad = 0.25;
        this.dripT -= dt * (0.6 + v);
        if (this.dripT <= 0) { this.dripT = 0.16 + Math.random() * 0.14; this.drip(p.hit); }
      }
      if (p.next > 0) this.teased(p, dt);
      if (p.cold && this.phase === 'melt') { p.cold = false; this.coldT += dt; this.shiver(dt); if (this.coldT > 0.75) this.tooCold(p); }
      if (p.bare) { p.bare = false; this.bareT = (this.bareT || 0) + dt; if (this.bareT > 0.7) { this.bareT = -2.2; for (const q of this.choices) q.hop(); this.prompt(); } }
      p.speed = 0;
    }
    if (busy) { this.idle = 0; this.ladder = 0; }
    for (const b of this.blocks) if (b && !b.dead && b.group.visible) this.tend(b, dt, t);
    if (this.ice && this.phase === 'melt' && !this.party?.owns) this.watch(this.ice);
    for (const q of this.tools) q.update(dt, this.puffs, this.flakes);
    this.breakUp(dt);
    this.party?.update(dt, t);
    for (const p of this.puddles) p.update(dt, t);
    this.water.update(dt); this.puffs.update(dt); this.flakes.update(dt); this.snd.update(dt);
  }
  tend(ice, dt, t) {
    ice.update(dt);
    const o = ice.obj, f = o?.userData.face; if (!f) return;
    // whoever is inside turns a little toward her finger, and cheers up as the ice goes
    const m = ice === this.ice ? ice.mean : 0, h = o.userData.head;
    let want = Math.sin(t * 0.7 + ice.group.id) * 0.08; if (ice.awake > 0) { ice.awake -= dt; want = 0.2; }
    if (ice === this.ice) for (const p of this.ptr.values()) { const c = project(_a.setFromMatrixPosition(o.matrixWorld)); want = clamp((p.x - c.x) / innerWidth * 2.2, -0.24, 0.24); }
    if (h) { h.rotation.y += (want - h.rotation.y) * Math.min(1, dt * 5); }
    const e = this.shiv > 0 && ice === this.ice ? 'scared' : m > 0.42 ? 'joy' : m > 0.12 || ice.awake > 0 ? 'happy' : 'surprise';
    if (f.userData.emotion !== e) setFace(f, e);
    if (this.shiv > 0 && ice === this.ice) { this.shiv -= dt; o.userData.pose.byaw = Math.sin(t * 46) * 0.025; } else if (o.userData.pose.byaw) o.userData.pose.byaw = 0;
  }
  shiver() { if (!(this.shiv > 0)) this.snd.brr(); this.shiv = 0.3; }
  drip(i, ice = this.ice) {
    const uv = ice.frontUV(i);
    if (uv) this.water.run(ice, clamp(uv[0] + (Math.random() - 0.5) * 0.12, 0.05, 0.95), uv[1] - 0.02, 0.036 + Math.random() * 0.03);
    if (Math.random() < 0.45) { const P = ice.P; _a.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); ice.group.localToWorld(_a); this.puffs.add(_a.x + (Math.random() - 0.5) * 0.3, _a.y + 0.25, _a.z + 0.2, { vy: 0.7, s: 0.36, life: 1.0, a: 0.5 }); }
  }
  // the block thins, cracks, and lets go
  watch(ice) {
    const m = ice.mean;
    ice.crack = smooth(DONE * 0.5, DONE * 0.98, m) * 1.02;
    if (this.ticks < 2 && m > DONE * [0.6, 0.82][this.ticks]) { this.ticks++; this.snd.tick(); }
    this.pudWant(m);
    ice.shade.scale.setScalar(1 - 0.2 * m);
    if (m >= DONE) this.open(ice);
  }
  pudWant(m) { this.puddle.want = Math.max(this.puddle.want, Math.min(2.6, this.base + (this.base < 0.4 ? 1.7 : 0.25) * Math.sqrt(smooth(0.005, 0.85, m)))); }

  tooCold(p) {
    const t = p.tool; this.coldT = 0; if (!t) return;
    p.tool = null; t.held = 0; t.wait = 0; this.tool = null; this.ice.fade = 0.3;
    this.ptr.forEach((q, k) => { if (q === p) this.ptr.delete(k); });
    this.shiv = 0.9; this.redirect('Brr! Find the hot one!', { obj: t.sway });
  }

  // ================================================================ free!
  open(ice) {
    this.phase = 'open'; ice.dead = true; ice.crack = 0; this.dripT = 0;
    const gp = ice.group.position;
    this.snd.crack(); if (this.level > 0) this.clearTools((t) => !t.hot);
    for (const q of ice.shatter()) {
      const m = q.mesh; m.position.applyMatrix4(ice.group.matrixWorld); this.stage.add(m);
      const v = q.dir.clone().multiplyScalar(1.5 + Math.random() * 0.7); v.y = Math.max(0.4, v.y) + 1.1 + Math.random() * 0.8; v.z = clamp(v.z, -1.2, 1.0);
      const go = this.party ? this.party.aside : this.lay.freed, gl = Math.hypot(go.x, go.z), k = (v.x * go.x + v.z * go.z) / gl; // the way out is kept clear
      if (k > -0.3 && !ice.slab) { v.x -= (go.x / gl) * (k + 0.3); v.z -= (go.z / gl) * (k + 0.3); }
      this.shards.push({ m, v, w: V3(Math.random() - 0.5, Math.random() - 0.5, (Math.random() - 0.5) * 1.4).multiplyScalar(4), t: 0, down: 0, r: 0.12 });
    }
    ice.hide(); ice.shade.visible = false;
    this.water.spray(V3(gp.x, ice.h * 0.55, gp.z + ice.zf * 0.6), 14, { up: 2.4, out: 1.9, r: 0.06 });
    for (const p of this.ptr.values()) p.hit = -1;
    this.pudWant(1); this.puddle.ring(gp.x - 0.5, gp.z + 0.6); this.puddle.ring(gp.x + 0.6, gp.z + 0.4);
    if (ice.slab) { this.party.opened(ice); return; }
    if (this.tool) this.tool.goal = V3(gp.x - 0.7, 1.9, gp.z + 1.0); // it hovers where the ice was, out of the friend's way
    const o = ice.obj; this.stage.attach(o); this.frozen.delete(o); this.shadeFrozen(o, true); this.made.push(o);
    const pos = V3(gp.x, 1.2, gp.z);
    this.payoffP = ice.spec.who ? this.hug(o) : this.dropToy(o);
    this.success(pos, ice.spec.who ? '' : '', { still: 0 });
  }
  breakUp(dt) {
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const q = this.shards[i], m = q.m; q.t += dt;
      if (!q.down) {
        q.v.y -= 8.5 * dt; m.position.addScaledVector(q.v, dt); m.rotation.x += q.w.x * dt; m.rotation.y += q.w.y * dt; m.rotation.z += q.w.z * dt;
        if (m.position.y < q.r + 0.05 && q.v.y < 0) { if (q.v.y < -1.6) { q.v.y *= -0.22; q.v.x *= 0.6; q.v.z *= 0.6; q.w.multiplyScalar(0.35); m.position.y = q.r + 0.05; if (this.puddles.some((p) => p.has(m.position.x, m.position.z))) this.puddles.forEach((p) => p.has(m.position.x, m.position.z) && p.ring(m.position.x, m.position.z)); } else q.down = q.t; }
      } else { // it lies there and melts away into the snow
        q.gone = Math.min(1, (q.gone || 0) + dt / (q.quick ? 0.25 : 0.8)); const k = q.gone, e = 1 - k * k;
        q.v.multiplyScalar(Math.exp(-6 * dt)); m.position.x += q.v.x * dt; m.position.z += q.v.z * dt; m.position.y = (q.r + 0.05) * e;
        m.scale.set(Math.max(0.01, e), Math.max(0.01, e * (1 - k * 0.5)), Math.max(0.01, e));
        if (k >= 1) { this.stage.remove(m); m.geometry.dispose(); this.shards.splice(i, 1); }
      }
    }
  }

  // A friend is out: a jump for joy, a good shake that sends the drops flying, and a hug for the sun.
  async hug(g) {
    const ASIDE = this.party ? this.party.aside : this.lay.freed;
    const s = this.s, u = g.userData, o = u.pose, k = u.baseScale, x0 = g.position.x, z0 = g.position.z, y0 = g.position.y;
    setFace(u.face, 'joy'); u.noLook = true; if (u.head) u.head.rotation.y = 0;
    await s.anim(0.57, (_, p) => {
      const a = p < 0.2 ? 0 : (p - 0.2) / 0.8; const e = a * a * (3 - 2 * a) * 0.35 + a * 0.65; g.position.set(x0 + (ASIDE.x - x0) * e, y0 * (1 - p) + 4 * a * (1 - a) * 1.0, z0 + (ASIDE.z - z0) * e);
      const q = p < 0.2 ? -0.14 * Math.sin((p / 0.2) * Math.PI * 0.5) : -0.14 * (1 - a) ** 3 + 0.06 * Math.sin(a * Math.PI); o.k = q; o.up = 1.0 * Math.sin(Math.min(1, p * 1.3) * Math.PI);
    });
    g.position.y = 0; o.up = 0;
    const top = u.tall || 1.9; let burst = 0;
    this.snd.splash();
    await s.anim(0.42, (_, p) => {
      const e = Math.sin(p * Math.PI) ** 0.6; o.byaw = Math.sin(p * Math.PI * 9) * 0.22 * e; o.hy = -Math.sin(p * Math.PI * 9 - 0.7) * 0.2 * e; o.k = -0.05 * e; o.up = 0.25 * e;
      if (p > burst) { burst += 0.17; this.water.spray(V3(g.position.x, top * (0.5 + 0.35 * Math.random()), g.position.z + 0.2), 7, { up: 1.7, out: 2.1, r: 0.045, front: 0.3 }); }
    });
    o.byaw = o.hy = o.k = o.up = 0;
    this.thank(g); await s.wait(0.46); // (the next block is ready within a second and a half)
  }
  // cuddles the warm thing: it comes to the friend's cheek, on the side the ice was (so it never crosses the face), unless she is holding it (then the friend leans to it)
  async thank(g) {
    const s = this.s, u = g.userData, o = u.pose, top = u.tall || 1.9, t = this.tool, side = -1, base = g.rotation.y;
    if (t && !t.held) t.goal = V3(g.position.x + side * ((u.half || top * 0.36) + t.r * 0.86), top * 0.66, g.position.z + 0.3);
    if (t) t.glad = 1.4;
    s.wait(0.32).then(() => { fx.float(V3(g.position.x - 0.1, top + 0.45, g.position.z), '♥', { color: '#ff6b8a', size: 6 }); play(u.kind); });
    await s.anim(1.0, (_, p) => { const e = smooth(0, 0.3, p) * (1 - smooth(0.75, 1, p)); g.rotation.y = base + side * 0.42 * e; o.hz = -side * 0.2 * e; o.bz = -side * 0.07 * e; o.fwd = 0.8 * e; o.by = 0.03 * Math.abs(Math.sin(p * Math.PI * 3)) * e; });
    o.hz = o.bz = o.fwd = o.by = 0; if (t) t.goal = null;
  }
  async dropToy(o) {
    const s = this.s, m = o.userData.mid, y0 = o.position.y, t = this.tool;
    if (t) t.glad = 1.5;
    this.fox && s.wait(0.2).then(() => { setFace(this.fox.userData.face, 'joy'); hop(s, this.fox, 0.35, 0.4); });
    await s.anim(0.5, (_, p) => { o.position.y = y0 * (1 - p) + 4 * p * (1 - p) * 0.55; o.position.z = p * 0.35; const k = 1 - 0.1 * Math.sin(p * Math.PI * 2) * (1 - p); m.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k)); });
    this.water.spray(V3(o.position.x, 0.6, o.position.z + 0.2), 9, { up: 1.8, out: 1.8, r: 0.05 }); this.snd.splash(); m.scale.setScalar(1);
    await s.anim(0.34, (_, p) => { o.position.y = 4 * p * (1 - p) * 0.13; const k = 1 - 0.13 * Math.sin(p * Math.PI) * (1 - p); m.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k)); });
    await s.wait(0.3); if (t) t.goal = null;
  }
  async afterSuccess() {
    if (this.party) return this.party.after();
    const ice = this.blocks[this.round - 1], o = ice.obj;
    if (this.level === 1) this.clearTools();
    if (ice.spec.who) this.toFire(o, ice.spec.seat); else this.toyHome(o, ice.spec.spot);
  }
  async walk(g, pts, speed = 2.5) {
    const s = this.s;
    for (const to of pts) {
      const a = g.position.clone(), d = Math.hypot(to.x - a.x, to.z - a.z), yaw = Math.atan2(to.x - a.x, to.z - a.z), r0 = g.rotation.y, dr = Math.atan2(Math.sin(yaw - r0), Math.cos(yaw - r0));
      await s.anim(Math.max(0.2, d / speed), (_, p) => { g.position.lerpVectors(a, to, p); g.rotation.y = r0 + dr * smooth(0, 0.35, p); });
    }
  }
  async toFire(g, i) {
    const seat = this.lay.seats[i]; this.friends.push(g); setFace(g.userData.face, 'happy');
    await this.walk(g, [...seat.via, seat.at]);
    const a = g.rotation.y, d = this.faceFire(seat.at) - a, dr = Math.atan2(Math.sin(d), Math.cos(d));
    await this.s.anim(0.4, (e) => { g.rotation.y = a + dr * e; }, Ease.inOut);
    this.seated.add(g); g.userData.noLook = false;
  }
  async toyHome(o, spot) {
    const s = this.s, m = o.userData.mid, a = o.position.clone();
    if (spot === 'fox') { // back on the cold paw: low over the snow in front of everyone, turning to fit, and on in one move
      const f = this.fox, arm = f.userData.bones.armR, r = f.userData.pose; setFace(f.userData.face, 'joy');
      f.updateMatrixWorld(true); const w = arm.worldToLocal(V3(...f.userData.anchors.handR).applyMatrix4(f.matrixWorld)), tip = w.clone().normalize();
      const q1 = new T.Quaternion().setFromUnitVectors(_up, tip), p1 = w.clone().addScaledVector(tip, -0.34), to = V3(0, 0, 0), qa = o.quaternion.clone(), qb = new T.Quaternion(), k0 = o.scale.x, low = V3(0, 0, 0);
      await s.anim(1.35, (_, p) => {
        r.upR = 0.45 * smooth(0.35, 0.85, p); r.fwd = 0.35 * smooth(0.35, 0.85, p);
        arm.updateWorldMatrix(true, false); to.copy(p1).applyMatrix4(arm.matrixWorld); arm.getWorldQuaternion(qb).multiply(q1);
        const e = Ease.inOut(p), n = 1 - e; low.set(a.x + (to.x - a.x) * 0.75, 0.1, 1.5);
        o.position.set(n * n * a.x + 2 * n * e * low.x + e * e * to.x, n * n * a.y + 2 * n * e * low.y + e * e * to.y, n * n * a.z + 2 * n * e * low.z + e * e * to.z);
        o.quaternion.slerpQuaternions(qa, qb, smooth(0.25, 0.95, p)); o.scale.setScalar(k0 + (0.36 - k0) * smooth(0, 0.55, p));
      });
      arm.attach(o); this.worn = o; sfx.pup();
      await s.anim(1.3, (_, p) => { const e = 1 - smooth(0.7, 1, p); r.upR = (0.45 + 0.6 * smooth(0, 0.2, p) + 0.22 * Math.sin(p * Math.PI * 6) * smooth(0.1, 0.25, p)) * e; r.fwd = 0.35 * e; });
      r.upR = r.fwd = 0; setFace(f.userData.face, 'happy'); return;
    }
    const to = this.lay[spot], d = a.distanceTo(to), k1 = 0.64, roll = d / (o.userData.half || 0.6) / 0.8, size = (e) => o.scale.setScalar(1 + (k1 - 1) * e); // (it was big because the ice was: on the bank it is a toy again)
    if (spot === 'ball') await s.anim(1.35, (_, p) => { const e = 1 - (1 - p) ** 2.2; o.position.lerpVectors(a, to, e); o.position.y = Math.abs(Math.sin(e * Math.PI * 2.5)) * 0.35 * (1 - e) ** 1.5; m.rotation.z = -e * roll; m.rotation.x = -e * 0.8; size(e); });
    else { // the fish flops over the snow, three springy hops
      const r0 = m.rotation.z;
      for (let i = 0; i < 3; i++) { const b = o.position.clone(), c = a.clone().lerp(to, (i + 1) / 3); await s.anim(0.38, (_, p) => { o.position.lerpVectors(b, c, p); o.position.y = 4 * p * (1 - p) * 0.42; m.rotation.z = r0 + Math.sin(p * Math.PI * 2) * 0.3; size((i + p) / 3); }); if (i < 2) sfx.land(); }
      m.rotation.z = r0;
    }
  }

  // ================================================================ pokes
  scanChars() { super.scanChars(); this.chars = this.chars.filter((c) => !this.frozen.has(c)); }
  pokeAt(x, y) {
    if (this.dead) return false;
    if (this.toolAt(x, y) || this.onIce(x, y) || this.party?.touches(x, y)) return true; // hers: the game answers that itself
    const g = groundAt(x, y, _b);
    if (super.pokeAt(x, y)) return true;
    if (g) for (const p of this.puddles) if (p.has(g.x, g.z)) { p.ring(g.x, g.z); this.water.spray(_b.setY(0.05), 9, { up: 2.7, out: 1.1, r: 0.055, front: 0 }); this.snd.splash(); return true; }
    return false;
  }

  // ================================================================ the end
  onFinale() { this.phase = 'done'; this.ptr.clear(); this.busyCam = true; for (const t of this.tools) { t.held = 0; t.glad = 8; } if (this.level === 1) this.clearTools(); if (this.party) this.party.finale(); }
  creationView() {
    if (this.party) return this.party.view();
    // everyone where they will be (the last friend is still on the way to the fire), the toys, and the pool they came out of
    const pts = [...corners(-0.2, 0.3, 4.2, 0.1), ...Object.values(this.lay.seats).flatMap((q) => corners(q.at.x, q.at.z, 1.9, 2.1)), ...this.made.filter((o) => o.userData.toy && o.parent === this.stage).flatMap((o) => corners(o.position.x, o.position.z, 1.3, 1.0))];
    const { pos, look } = fitView(pts, { y: 2.8, side: 0.93, top: this.level ? 0.5 : 0.3, min: 6.5 }), sun = this.tools[0];
    if (sun && sun.id === 'sun') { // up on the right of the picture, whole, clear of the buttons and the caption
      const f = look.clone().sub(pos).normalize(), r = V3(0, 0, 0).crossVectors(f, _up).normalize(), u = V3(0, 0, 0).crossVectors(r, f), D = pos.z, tv = tanV();
      sun.home.copy(pos).addScaledVector(f, D).addScaledVector(r, 0.6 * tv * (innerWidth / innerHeight) * D).addScaledVector(u, 0.6 * tv * D); sun.wait = 0;
    }
    return { pos, look };
  }
  creationObjects() { return [...new Set([...this.friends, ...this.made])]; }
  onAdmirePoke(o, i, n) { if (o.userData.face) { poke(this.s, o); return; } sfx.step(i, n || 6, { soft: true }); hop(this.s, o.parent === this.stage ? o : this.fox, 0.3, 0.36); }

  // ================================================================ playing by itself (tools/autoplay.js)
  autoStep(wrongFirst) {
    if (this.autoBusy || this.phase === 'done') return;
    if (this.party && this.party.auto(wrongFirst)) return;
    if (this.phase !== 'melt') return;
    const cold = this.choices.find((t) => !t.hot), hot = this.choices.find((t) => t.hot);
    const use = this.level > 0 ? (wrongFirst && cold ? cold : hot) : null;
    this.stroke(use, wrongFirst ? 0.95 : 0.9);
  }
  // one second of rubbing, through the same three calls her finger makes
  async stroke(tool, sec) {
    this.autoBusy = true; const id = 'auto', ice = this.ice, g = ice.group.position, z = g.z + ice.zf;
    const at = (u, v) => project(_a.set(g.x + u * ice.w * 0.42, ice.h * v, z)), rows = [0.82, 0.62, 0.42, 0.24], k = (this.strokeN = (this.strokeN || 0) + 1);
    const from = tool ? project(tool.pos) : at(-1, rows[k % 4]);
    this.down(id, from.x, from.y);
    await this.s.anim(sec, (_, p) => {
      const q = tool ? smooth(0, 0.18, p) : 1, w = Math.max(0, (p - 0.15) / 0.85), row = (k + Math.floor(w * 3)) % 4, s = (w * 3) % 1, dir = Math.floor(w * 3) % 2 ? -1 : 1;
      const b = at(dir * (s * 2 - 1), rows[row]); this.move(id, from.x + (b.x - from.x) * q, from.y + (b.y - from.y) * q);
    });
    this.up(id); this.autoBusy = false;
  }
}
const _a = new T.Vector3(), _b = new T.Vector3(), _up = new T.Vector3(0, 1, 0);
// Snow stays white in any light: a cool lift takes out the warm sun's cream, and the line round it is soft blue (an ink line made stones of it).
let snowInk = null;
const chill = (o, c) => o.traverse((m) => {
  if (!m.isMesh) return;
  if (m.userData.outline) { if (!snowInk) { snowInk = inkOutline(0.02); snowInk.color.set(0x7f93d2); snowInk.userData.shared = true; } m.material = snowInk; return; }
  m.material = m.material.clone(); m.material.color.set(c); m.material.emissive.set(0x9fb4ff); m.material.emissiveIntensity = 0.3;
});
const CALLS = { penguin: 'squeak', seal: 'bark', duck: 'quack', bunny: 'squeak', cat: 'meow', polarbear: 'mmm', owl: 'hoot', fox: 'giggle', bear: 'mmm' };
export function play(kind) { const f = sfx[CALLS[kind]] || sfx.mmm; f(); }
export { V3, clamp, smooth };
