// Game 7 — Where's Crab? Topics mt_qeZYF6HZ4o "Positional language" and mt_VY3rBq8RyP "Prepositions".
// Drag a beach friend IN, ON or UNDER a beach thing. Every round is a tiny story ("Rain!", "Sleepy!") with its own
// place: bucket, sandcastle, swim ring, towel, picnic basket, deck chair, umbrella, boat, treasure chest, box, sun hat.
// She hears the word as it happens ("Under the umbrella!"); a wrong place is named back to her ("Oops, that's ON!")
// before the instruction again. Her work stays: after each round the place she used glides to the back of the beach
// with the friend still in, on or under it, so the beach fills up all level; the finale is 10 s of free play (drag the
// friend anywhere: every place says its word), then the photo of the whole beach.
import * as T from '../three.js';
import { Lesson } from '../engine/lesson.js';
import { popIn, popOut, hop, setFace } from '../engine/actors.js';
import { makeCrab, makeDuck, makeGull } from '../engine/beach.js';
import { makeSailboat } from '../engine/scenery.js';
import { input } from '../engine/input.js';
import { sfx } from '../engine/audio.js';
import { fx } from '../engine/fx.js';
import { Ease } from '../engine/tween.js';
import { physics } from '../engine/physics.js';
import { project, screenRadius, screenToPlaneZ, setCamera, camera } from '../engine/stage.js';
import { geo, basic } from '../engine/toon.js';
import { makeProp, makeBit, PROP_NAME, splashCrown, zoneIds, makeRainCloud, makeRainbow, makeSoftDrop } from './where-props.js';

const SPAWN = new T.Vector3(0.6, 0, 4.6);   // the friend's home spot: in front, clear of both props
const L = -2.7, R = 3.2;   // L leaves Pip (x -6.5) room: an open box's flap or the umbrella canopy never reach him
// the places she has used wait at the back of the beach, small, with their friend still in / on / under them
const KEEP_Z = -4.4, KEEP_S = 0.42, KEEP_X = [-4.9, -2.8, -0.7, 1.4, 3.5, 5.6];   // six spots, well behind the play area

const HOLD_Z = 3.6;   // in the free play a friend she picks up comes out here, in front of every place, so it never passes through one
const LANE_Z = -2.8, LANE_S = { hat: 0.45, boat: 0.6 }, KEEP_SMALL = { hat: 0.37, boat: 0.38 };   // where a finished place steps back to, and how small (the wide ones smaller, so neighbours never touch)

// Who can be placed or can watch. size = scale; call = their sound.
const CAST = {
  crab: { name: 'Crab', say: 'the crab', make: () => makeCrab(), size: 1, call: 'squeak' },
  baby: { name: 'Baby Crab', say: 'the baby crab', make: () => { const g = makeCrab(0xff9f3f); g.scale.multiplyScalar(0.72); return g; }, size: 0.7, call: 'cheep' },
  duck: { name: 'Duck', say: 'the duck', make: () => makeDuck(1.6), size: 1.6, call: 'quack' },
  gull: { name: 'Gull', say: 'the gull', make: () => makeGull(), size: 1, call: 'gull' },
};

// The little story of each round: the caption line shown with the round (caption only).
const STORY = {
  swim: { line: 'Swim time!' }, look: { line: 'Sea view!' }, sleep: { line: 'Sleepy!' }, picnic: { line: 'Picnic!' },
  sun: { line: 'So hot!' }, rain: { line: 'Rain!' }, hide: { line: 'Hide!' }, treasure: { line: 'Treasure!' },
  sail: { line: 'Sail away!' }, ball: { line: 'Ball game!' }, float: { line: 'Splash!' },
};

// Each round: want, story, props [[kind, mode, x]], who (placed), pal (the seeker in a hide story), bits (loose things),
// twist. Every round's zones have unique ids (in/on/under), so zones() never offers two "on"s.
// Level 1: the crab family on the sand, one place at a time. Level 2: Duck and Gull's beach day, two places.
// Level 3: the treasure cove, two places that each offer two spots (exact place counts), and a swap at the end.
const PLANS = [
  [
    { want: 'in', story: 'swim', props: [['bucket', 'up', 2.6]], bits: ['shell', 'shell', 'star'] },
    { want: 'on', story: 'look', props: [['castle', null, -2.4]], bits: ['shell', 'star'] },
    { want: 'in', story: 'float', props: [['ring', null, 2.4]], who: 'baby', bits: ['ball'] },
    { want: 'on', story: 'sleep', props: [['towel', null, -2.2]], bits: ['shell', 'shell'] },
    { want: 'in', story: 'picnic', props: [['basket', null, 2.4]], bits: ['melon'] },
    { want: 'on', story: 'sun', props: [['chair', null, -2.2]], bits: ['ball', 'star'] },
  ],
  [
    { want: 'under', story: 'rain', props: [['umbrella', null, L], ['bucket', 'up', R]], who: 'duck', bits: ['ball'] },
    { want: 'in', story: 'sail', props: [['castle', null, L], ['boat', null, R]], bits: ['shell', 'star'] },
    { want: 'on', story: 'look', props: [['box', 'open', L], ['chest', 'shut', R]], who: 'gull', bits: ['shell', 'shell'] },
    { want: 'under', story: 'sun', props: [['ring', null, L], ['chair', null, R]], bits: ['ball'] },
    { want: 'in', story: 'sleep', props: [['box', 'open', L], ['towel', null, R]], who: 'duck', bits: ['star', 'shell'] },
    { want: 'under', story: 'hide', props: [['basket', null, L], ['hat', null, R]], pal: 'gull', bits: ['melon', 'shell'] },
  ],
  [
    { want: 'under', story: 'hide', props: [['bucket', 'down', L], ['ring', null, R]], pal: 'gull', bits: ['coin', 'shell'] },
    { want: 'on', story: 'look', props: [['umbrella', null, L], ['basket', null, R]], who: 'gull', bits: ['star', 'coin'] },
    { want: 'in', story: 'treasure', props: [['chair', null, L], ['chest', 'open', R]], who: 'baby', bits: ['coin', 'coin'] },
    { want: 'under', story: 'rain', props: [['boat', null, -2.6], ['box', 'shut', R]], who: 'duck', bits: ['shell', 'ball'] },
    { want: 'on', story: 'ball', props: [['hat', null, L], ['bucket', 'up', R]], bits: ['ball', 'coin'] },
    { want: 'in', story: 'sail', props: [['boat', null, -2.6], ['bucket', 'down', R]], twist: 'swap', bits: ['shell', 'coin'] },
  ],
];
const GLIDE = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);   // an even walk: no dash in the middle
const WORD = { in: 'In', on: 'On', under: 'Under' };
const placeLine = (id, kind) => `${WORD[id]} the ${PROP_NAME[kind]}!`;

// the thought bubble: a soft pill (a rounder corner than an oval has, so the friend's start spot fits inside), radius 1
const PILL = 2.8;
const pillGeo = (() => {
  const pts = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a);
    pts.push(new T.Vector2(Math.sign(c) * Math.abs(c) ** (2 / PILL), Math.sign(d) * Math.abs(d) ** (2 / PILL)));
  }
  const g = new T.ShapeGeometry(new T.Shape(pts));
  g.userData.shared = true;
  return g;
})();

export default class WhereLesson extends Lesson {
  build() {
    // closer in: the props and the friend are big, the sand in front is used
    // (on a narrow screen, 4:3, a little further back: Pip and the watching gull are whole there too)
    const wide = Math.max(1, 0.582 / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect));
    setCamera(new T.Vector3(0, 3.2, 12.6 * wide), new T.Vector3(0, 1.8, 0));
    this.pip.position.set(-6.5, 0, -0.8);
    this.plan = PLANS[this.level];
    this.props = [];
    this.kept = [];      // the places she used, waiting at the back with their friend
    this.zoneList = [];
    this.bits = [];
    this.drops = [];
    this.statics = []; // this round's static colliders (props' surfaces); swapped per round, never physics.clear()
  }

  zones() {
    return this.zoneList.filter((z) => z.enabled !== false).map((z) => ({ ...z, pos: z.pos() }));
  }

  nudgeTarget() { return this.drag && !this.busy ? this.char : null; }
  target() { return this.plan[this.round]?.want; }
  wantZone() { return this.zoneList.find((q) => q.id === this.target()); }

  // ---- physics helpers ----
  // Loose bit thrown in from the sky so it lands at `to`, bouncing and tumbling.
  tossBit(kind, to, { from = null, delay = 0, arc = 1.5, time = 0.75 } = {}) {
    const b = makeBit(kind);
    b.position.copy(from || new T.Vector3(to.x + (Math.random() - 0.5) * 3, 8.5 + Math.random(), to.z - 1));
    b.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    this.root.add(b);
    this.bits.push(b);
    b.visible = false;
    this.s.wait(delay).then(() => {
      if (!b.parent) return;
      b.visible = true;
      physics.toss(b, to, { arc, time, shape: b.userData.shape, r: b.userData.r ?? undefined, bounce: kind === 'ball' ? 0.7 : 0.4 });
    });
    return b;
  }

  // a bit that landed in a bobbing boat stops simulating and rides on the deck (a child of the boat's bob group)
  stow(b, cont) {
    const ride = cont.userData.ride;
    if (!b.parent || !physics.has(b) || b.userData.inside !== cont || !ride) return;
    const lp = ride.worldToLocal(b.getWorldPosition(new T.Vector3()));
    if (Math.abs(lp.x) > 0.9 || Math.abs(lp.z) > 0.5 || lp.y > 1.2) return;   // bounced out: it stays a loose bit
    const lift = b.position.y - (cont.position.y + cont.userData.deckY);   // how high it rests above the deck collider
    physics.remove(b);
    ride.attach(b);
    b.position.y = cont.userData.zones.in.seat.y + lift;   // the same height above the moving deck
  }
  // a friend IN something that moves by itself (the bobbing boat) becomes its child, so it rides along
  board(ch, z) {
    const ride = z.obj.userData.ride;
    if (!ride || !z.def.seat) return false;
    ride.attach(ch);
    return true;
  }
  unboard(ch) {
    if (!ch || !ch.parent || ch.parent === this.root) return;
    this.root.attach(ch);
    ch.rotation.x = 0; ch.rotation.z = 0;
  }

  clearBits() {
    for (const b of this.bits) { physics.remove(b); popOut(this.s, b, 0.35).then(() => b.parent?.remove(b)); }
    this.bits = [];
  }

  // Static shapes for the props, so bits land on and in them. Each round removes the last round's shapes one by one
  // (never physics.clear(): that would freeze anything still flying).
  addStatics(p) {
    for (const d of p.userData.phys || []) {
      if (d.box) this.statics.push(physics.box(p.localToWorld(new T.Vector3(...d.box)), new T.Vector3(...d.size), p.rotation.y));
      else if (d.cont) this.statics.push(physics.container(p.localToWorld(new T.Vector3(...d.cont)), { r: d.r, h: d.h }));
    }
  }
  dropStatics() { for (const b of this.statics) physics.removeStatic(b); this.statics = []; }

  // The round's places grow in place on the sand (nothing falls from the sky or hovers). They wait for `after` (the
  // last round's place stepping back out of the way); resolves when they are all there.
  setProps(spec, after = null) {
    for (const p of this.props) if (!this.kept.includes(p)) this.fadeAway(p, 0.4).then(() => this.root.remove(p));
    this.props = [];
    this.zoneList = [];
    const grows = [];
    spec.props.forEach(([kind, mode, x], i) => {
      const p = makeProp(kind, mode);
      // the umbrella is a little smaller when a friend must stand ON it, so its head stays clear of the caption
      const k = kind === 'umbrella' && spec.want === 'on' ? 0.8 : 1;
      p.userData.baseS = k;
      p.position.set(x, 0, 0);
      p.rotation.y = x < 0 ? 0.12 : -0.12;
      p.scale.setScalar(k);
      p.updateMatrixWorld(true);
      p.scale.setScalar(0.001);
      p.visible = false;
      this.root.add(p);
      this.props.push(p);
      grows.push(Promise.resolve(after).then(() => this.wait(i * 0.05)).then(() => {
        if (!p.parent || this.dead) return;
        p.visible = true;
        return this.s.anim(0.28, (_, q) => p.scale.setScalar(Math.max(0.001, k * Ease.back(q))));
      }).then(() => { p.scale.setScalar(k); p.updateMatrixWorld(true); }));
      this.addZones(p);
    });
    return Promise.all(grows);
  }
  addZones(p) {
    for (const [id, z] of Object.entries(p.userData.zones)) {
      this.zoneList.push({
        id, prop: p.userData.prop, obj: p, def: z, radius: z.radius,
        pos: () => p.localToWorld(z.pos.clone()),
        rest: () => p.localToWorld(z.rest.clone()),
        onNear: (k) => this.near(p, k),
      });
    }
  }

  // after the drop: freeze the props exactly on the sand and give them static colliders
  settleProps() { for (const p of this.props) p.updateMatrixWorld(true); }

  spawnChar(who, at) {
    const c = CAST[who];
    const g = c.make();
    g.userData.baseScale = g.scale.x;
    g.userData.who = who;
    g.position.copy(at);
    this.root.add(g);
    const ud = g.userData;
    const box = new T.Box3().setFromObject(g);
    ud.tall = box.max.y - box.min.y;
    // crab legs aren't in the model contract: use them if published, else find the thin low cylinders
    ud.legs = ud.legs || (ud.kind === 'crab' ? g.children.filter((m) => m.isMesh && m.geometry?.type === 'CylinderGeometry' && m.position.y < 0.4) : []);
    for (const l of ud.legs) l.userData.rx0 = l.rotation.x;
    ud.eyeQ = (ud.eyes || []).map((e) => e.quaternion.clone());
    ud.eyeY = (ud.eyes || []).map((e) => e.scale.y);
    for (const w of [...(ud.wings || []), ...(ud.claws || [])]) w.userData.r0 = w.rotation.clone();
    return g;
  }

  async startRound(r) {
    this.busy = true;
    const spec = this.plan[r];
    this.spec = spec;
    this.clearBits();
    this.stopStory();
    this.dropStatics();
    const propsP = this.setProps(spec, this.clearP);
    this.clearP = null;
    const want = spec.want;
    // Level 1: only the place we want is live
    for (const z of this.zoneList) z.enabled = this.level > 0 || z.id === want;
    // the seeker of a hide-and-seek story watches from the back of the beach
    if (this.pal) { const o = this.pal; this.pal = null; this.fadeAway(o, 0.4).then(() => this.root.remove(o)); }
    if (spec.pal) {
      const night = this.level === 2;
      const pal = this.spawnChar(spec.pal, night ? new T.Vector3(5.8, 0, 0.6) : new T.Vector3(6.4, 0, -1.9));   // clear of the campfire at night
      pal.rotation.y = -0.4;
      this.pal = pal;
      popIn(this.s, pal, pal.userData.baseScale, 0.6, { sound: false });
    }
    // the one to place walks (crabs scuttle) in along the sand from the right while the props land
    const who = spec.who || 'crab';
    // home spot: in front, beside a lone prop (never covering it), centred between two
    this.home = SPAWN.clone();
    if (spec.props.length === 1) {
      const px = spec.props[0][2];
      this.home.x = px - Math.sign(px) * (spec.props[0][0] === 'chair' ? 3.45 : 2.6);   // clear of the prop's side (the big chair is 4 wide)
    }
    const X0 = 6.4;   // just off the right edge at the front of the beach
    const ch = this.spawnChar(who, new T.Vector3(X0, 0, this.home.z));
    ch.rotation.y = who === 'crab' || who === 'baby' ? 0 : -0.9;
    this.char = this.crab = ch;
    const hx = this.home.x;
    // a swap round: the two things swap places while the friend walks in — watch carefully!
    let swapP = null;
    if (spec.twist === 'swap') {
      const [a, b] = this.props;
      const xa = a.position.x, xb = b.position.x;
      swapP = propsP.then(() => {
        sfx.whoosh();
        return this.s.anim(0.9, (e) => { a.position.x = xa + (xb - xa) * e; b.position.x = xb + (xa - xb) * e; a.position.z = Math.sin(e * Math.PI) * 1.2; b.position.z = -Math.sin(e * Math.PI) * 1.2; }, GLIDE);
      });
    }
    // walks / scuttles in at an easy pace (under 5 units/s; the motion layer adds the gait); about 1.35 s
    await this.s.anim(Math.max(0.95, (X0 - hx) / 5.2), (e) => { ch.position.x = X0 + (hx - X0) * e; }, Ease.inOut);
    if (!swapP) await propsP;   // (normally already there; a swap round lets her start while they swap)
    if (this.dead) return;
    this.s.tween(ch.rotation, { y: 0 }, 0.4, Ease.inOut);
    sfx[CAST[who].call]();
    // the picture instruction appears over the friend once it has arrived (Level 3: only when she needs it)
    if (this.level < 2) this.showThought(spec);
    this.settleProps();
    const settled = () => { for (const p of this.props) { p.updateMatrixWorld(true); this.addStatics(p); } this.dropBits(spec); };
    if (swapP) swapP.then(() => { if (!this.dead && this.spec === spec) settled(); }); else settled();
    this.startStory(spec);
    this.makeDraggable(ch);
    this.busy = false;
    if (window.__qa) console.log('QA round-ready', this.level, r, Math.round(performance.now() - this.cur.t0), 'since-answer', this.qaAct ? Math.round(performance.now() - this.qaAct) : -1);
    this.cue();
  }

  makeDraggable(ch, { free = false } = {}) {
    this.drag = input.addDrag(ch, {
      radius: 1.1 * CAST[ch.userData.who].size, minY: 0, offset: new T.Vector3(0, 0.6, 0),
      zones: () => this.zones(),
      magnet: free ? 0.15 : 0.3,   // (in the free play ON and UNDER sit close together: a strong pull flicked the friend from one to the other)
      onPick: () => this.onPick(),
      onMove: (_t, z) => { ch.position.y = Math.min(ch.position.y, this.lid(ch, ch.position.z)); this.onHover(z); },
      onDrop: (z, info) => (free ? this.freeDrop(z, info) : this.drop(z, info)),
    });
  }

  // how high she can lift the friend at depth z: its head stays on screen, just under the caption
  lid(ch, z) { return Math.max(0.5, screenToPlaneZ(innerWidth / 2, innerHeight * 0.115, z).y - ch.userData.tall * 1.16 - 0.15); }

  // loose bits rain in: onto the sand, or into a container that is NOT the one the friend goes into
  // (so the friend never lands on top of a shell, and nothing needs knocking out of its way)
  dropBits(spec) {
    const want = this.wantZone()?.obj;
    const cont = this.props.find((p) => p !== want && p.userData.phys?.some((d) => d.cont));
    (spec.bits || []).forEach((kind, i) => {
      let to;
      if (cont && i < 2 && kind !== 'ball') {
        to = cont.localToWorld(new T.Vector3((i - 0.5) * 0.5, 0.6, 0));
        const b = this.tossBit(kind, to, { delay: 0.1 + i * 0.3 });
        b.userData.inside = cont;
        if (cont.userData.ride) this.s.wait(1.5 + i * 0.3).then(() => this.stow(b, cont));
      } else {
        // on open sand only: never on a prop's footprint (a starfish landed in the boat's pool, in front of the sailor)
        const half = { boat: 3.0, chair: 2.2, umbrella: 2.1, hat: 2.5, castle: 1.9 };
        const free = (x) => this.props.every((p) => Math.abs(x - p.position.x) > (half[p.userData.prop] || 1.5) + 0.35);
        const xs = [-0.9, 0.9, 0, -1.8, 1.8, -5.2, 5.4].filter(free);
        const x = xs.length ? xs[(i + this.round) % xs.length] : 0;
        to = new T.Vector3(x + (Math.random() - 0.5) * 0.3, 0.3, 2.3 + (i % 2) * 0.5);
        this.tossBit(kind, to, { delay: 0.1 + i * 0.3 });
      }
    });
  }

  onPick() {
    const fromUnder = this.freeOn && this.freeAt?.id === 'under' && this.freeAt.obj.userData.cover?.hides;
    const ch = this.char, base = ch.userData.baseScale;
    this.endGag(ch);
    if (this.freeOn && this.freeAt) this.leaveSpot();
    if (this.homeTok) this.homeTok.dead = true;   // grabbed again while hopping home: the finger wins
    ch.rotation.set(0, 0, 0);
    this.nudgeOff = true;
    this.carrying = true;
    sfx[CAST[ch.userData.who].call]();
    const grow = (dur) => this.s.tween(ch.scale, { x: base * 1.12, y: base * 1.12, z: base * 1.12 }, dur, Ease.back);
    if (fromUnder) this.s.wait(0.26).then(() => { if (this.carrying) grow(0.22); });   // full size again only once the cover is up out of its way
    else grow(0.15);
  }

  // A gag plays on a friend only until she picks it up: live(ch) gives a check that turns false at that moment.
  live(ch) { const n = ch.userData.gagN || 0; return () => !this.dead && (ch.userData.gagN || 0) === n; }
  endGag(ch) {
    const ud = ch.userData;
    ud.gagN = (ud.gagN || 0) + 1;
    (ud.eyes || []).forEach((e, i) => { e.scale.y = ud.eyeY[i]; });
  }

  // a little hello from the prop when the friend is carried over it (a soft lean; no sound per hover)
  onHover(z) {
    const id = z ? z.obj.uuid : null;
    if (id === this.hoverId) return;
    this.hoverId = id;
  }
  near(p, k) {
    const w = p.userData.wobble;
    if (!w) return;
    const u = w.userData;
    if (u.nearK === undefined) u.nearK = 0;
    u.nearK = k;
    w.scale.set(1 + k * 0.05, 1 - k * 0.04, 1 + k * 0.05);   // it leans up to meet the friend
  }

  promptText() {
    const spec = this.plan[this.round];
    if (!spec) return '';
    const p = spec.props.find(([k, m]) => zoneIds(k, m).includes(spec.want));
    // one plain spoken-style instruction: "Put the crab ON the bucket!"
    return `Put ${CAST[spec.who || 'crab'].say} ${spec.want.toUpperCase()} the ${PROP_NAME[p[0]]}!`;
  }

  goHome() {
    const ch = this.char, base = ch.userData.baseScale;
    this.carrying = false;
    const tok = (this.homeTok = {});
    this.pullDone().then(() => this.arc(ch, this.home || SPAWN, 0.8, 0.6, tok)).then((done) => { if (done) sfx.land(); });
    this.s.tween(ch.scale, { x: base, y: base, z: base }, 0.3);
  }

  // A ballistic hop (constant gravity), its top `apex` above where it lands. Let go of higher up than that, it simply
  // falls: it never rises above her finger (it went off the top of the screen, behind the caption).
  // tok: picking the friend up again mid-hop cancels it (tok.dead), so the hop never fights the finger
  // over: the share of the time in which it has travelled all the way across (< 1 = it then comes straight down, so its
  // feet clear the wall or edge in front of the spot instead of passing through it)
  async arc(obj, to, apex = 1, dur = 0.4, tok = null, over = 1) {
    if (tok?.dead) return false;
    const from = obj.position.clone();
    const top = Math.max(from.y, to.y + apex), up = Math.sqrt(top - from.y), k = up + Math.sqrt(top - to.y), t0 = up / k;
    await this.s.anim(dur, (_, t) => {
      if (tok?.dead) return;
      const h = over < 1 ? 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, t / over)) : t;
      obj.position.set(from.x + (to.x - from.x) * h, top - (k * (t - t0)) ** 2, from.z + (to.z - from.z) * h);
    });
    if (tok?.dead) return false;
    obj.position.copy(to);
    return true;
  }
  // an arc whose length sets its time (never faster than about 5 units/s: a hop, not a throw)
  hopDur(obj, to, min = 0.6) { return Math.max(min, obj.getWorldPosition(new T.Vector3()).distanceTo(to) / 5); }
  async squash(obj, amt = 0.25, dur = 0.16, fit = 1) {
    const base = (obj.userData.baseScale ?? 1) * fit, live = this.live(obj);
    await this.s.anim(dur, (_, p) => { if (!live()) return; const k = 1 - Math.sin(p * Math.PI) * amt; obj.scale.set(base / Math.sqrt(k), base * k, base / Math.sqrt(k)); });
    if (live()) obj.scale.setScalar(base);
  }

  async drop(zone, { tapped }) {
    const ch = this.char;
    this.hoverId = null;
    if (!zone) { this.goHome(); if (tapped) { sfx[CAST[ch.userData.who].call](); this.squash(ch, 0.12, 0.25); } return; }
    const want = this.target();
    const wz = this.wantZone();
    // the exact place at every level (praising ON when we asked for UNDER would teach the wrong word)
    if (zone.id !== want) {
      this.goHome();
      const w = zone.obj.userData.wobble;
      if (w) this.sayNo(w);
      if (this.thought) this.pulseThought(); else this.showThought(this.spec);
      // she hears where she put it, then the instruction again (voiced even if it was said a moment ago)
      this.redirecting = true;
      this.redirect(null);
      this.redirecting = false;
      const tok = (this.wrongTok = {});
      this.say(`Oops, that's ${zone.id.toUpperCase()}!`).then(() => { if (this.wrongTok === tok && !this.busy && !this.dead) this.say(this.promptText(), { repeat: true }); });
      return;
    }
    // Right. Rule 0: the next round begins while this one pays off. Everything this round still does works on its
    // own copies (ctx), never on this.char / this.spec, which the next round takes over.
    this.nudgeOff = true;
    this.qaAct = performance.now();
    this.wrongTok = null;
    fx.clearHands();
    input.remove(this.drag);
    this.drag = null;
    this.busy = true;
    this.carrying = false;
    if (this.homeTok) this.homeTok.dead = true;
    this.hideThought();
    const last = this.round >= this.totalRounds - 1;
    const ctx = { ch, spec: this.spec, wz, pal: this.pal, hadRain: !!this.rain, last };
    this.pal = null;
    this.stopStory();   // the rain stops now (the next round may bring its own cloud)
    // the other place fades now (it was only a choice), except at the end: the finale's free play uses both
    if (!last) {
      for (const p of this.props) if (p !== wz.obj) { const o = p; this.fadeAway(o, 0.4).then(() => this.root.remove(o)); }
      this.props = [];          // (the next round's setProps must not touch this round's place: it is hers now)
      this.kept.push(wz.obj);
    }
    let clear;
    this.clearP = last ? null : new Promise((res) => { clear = res; });
    const placed = (this.placed = this.placeIn(ch, wz));
    this.station = placed.then((rest) => this.afterPlaced(ctx, rest, clear));
    await Promise.race([placed, this.wait(0.3)]);
    if (this.dead) return;
    this.busy = false;
    this.success(wz.rest().add(new T.Vector3(0, 1.6, 0)), '', { payoff: this.wait(0.01), still: 0 });
  }

  // The friend is in its place: the word, the friend's gag and the story; the place (with the friend in, on or under
  // it) then steps back out of the front row at once and glides to its keepsake spot at the back of the beach.
  async afterPlaced(ctx, rest, clear) {
    const { ch, wz, last } = ctx, prop = wz.obj;
    if (this.dead) return;
    this.say(placeLine(wz.id, wz.prop), { voice: true });   // the word, at the moment it happens
    if (!last && ch.parent === this.root) prop.attach(ch);   // (a boat's sailor already rides on its deck)
    const gag = this.gag(ch, wz, rest, ctx.spec);
    const story = this.storyPayoff(ctx, rest);
    if (last) { await Promise.all([gag, story]); return; }   // the last place stays in front for the free play
    // one step back (0.48 s), so the next round's places can grow where it stood, then the slow glide along the back
    const s0 = prop.scale.x;
    const p0 = prop.position.clone(), p1 = new T.Vector3(p0.x, 0, LANE_Z);
    this.s.wait(0.3).then(() => clear?.());   // the next places start growing once it is out of their way (sooner, they grew through it)
    const s1 = LANE_S[wz.prop] ?? 0.7;
    await this.s.anim(0.48, (e) => { prop.position.lerpVectors(p0, p1, e); prop.scale.setScalar(s0 + (s1 - s0) * e); }, GLIDE);
    await this.toKeep(prop);
    await Promise.all([gag, story]);
    if (ch.userData.claws && wz.id !== 'in') this.clawsUp(ch, 0, 0.3);
    this.pokeable(prop, { fn: () => { input.press(prop, 140); sfx.tap(); } });
  }

  // Along the lane in front of the keepsake row, then back into its own spot (never through a place already standing there).
  toKeep(prop) {
    const p1 = prop.position.clone(), s1 = prop.scale.x, s2 = KEEP_SMALL[prop.userData.prop] ?? KEEP_S, tx = KEEP_X[Math.min(this.kept.indexOf(prop), KEEP_X.length - 1)];
    const soft = (t) => t * t * (3 - 2 * t);   // a slow glide, never a dash
    return this.s.anim(Math.min(2.6, 0.9 + Math.abs(tx - p1.x) / 4), (_, t) => {
      const ex = soft(Math.min(1, t / 0.75)), ez = soft(Math.max(0, (t - 0.35) / 0.65));
      prop.position.set(p1.x + (tx - p1.x) * ex, 0, p1.z + (KEEP_Z - p1.z) * ez);
      prop.scale.setScalar(s1 + (s2 - s1) * ez);
    });
  }

  // The friend goes into its place (it is still in the beach's own space). Resolves with the spot (world) when it is
  // really there: in, on, or hidden under with the cover down.
  async placeIn(ch, wz) {
    const want = wz.id;
    const rest = wz.rest();
    const fit = wz.def.fit ?? 1;   // a container's friend shrinks a little to sit inside cleanly
    const base = ch.userData.baseScale;
    if (want === 'in') {
      this.s.tween(ch.scale, { x: base * fit, y: base * fit, z: base * fit }, 0.4);
      const rimY = wz.obj.position.y + (wz.def.rim ?? 1) * wz.obj.scale.y;
      wz.obj.userData.flop?.(this.s);
      for (const c of wz.obj.userData.coins || []) this.s.wait(0.3).then(() => popOut(this.s, c, 0.3));
      // a boat: hop aboard (the arc runs in the bobbing boat's own space, so it lands right on the moving deck)
      const aboard = this.board(ch, wz);
      const to = aboard ? wz.def.seat : rest, top = aboard ? wz.def.seat.y + (rimY - rest.y) : rimY;
      await this.arc(ch, to, Math.max(0.6, top + 0.8 - to.y), this.hopDur(ch, aboard ? wz.obj.userData.ride.localToWorld(to.clone()) : to, 0.75), null, 0.72);
      sfx.thunk();
      this.squash(ch, 0.3, 0.16, fit);
      this.clawsUp(ch, 1);   // claws wave up out of the top instead of poking through the walls
    } else if (want === 'on') {
      this.s.tween(ch.scale, { x: base * fit, y: base * fit, z: base * fit }, 0.4);
      await this.arc(ch, rest, rest.y > 2.5 ? 0.5 : 0.9, this.hopDur(ch, rest, 0.7), null, 0.78);   // (up on the umbrella there is less room above)
      sfx.land();
    } else {
      await this.hideUnder(ch, wz, rest);
    }
    return rest;
  }

  // the friend's little gag in its place, in whatever space the friend now lives in (the beach, the place, a deck)
  gag(ch, wz, rest, spec) {
    const restL = ch.parent ? ch.parent.worldToLocal(rest.clone()) : rest.clone();
    if (wz.id === 'in') return this.gagIn(ch, wz, rest, spec);
    if (wz.id === 'on') return this.gagOn(ch, restL, wz.def.fit ?? 1);
    return this.peek(ch, wz, restL);
  }

  // ---- gags (each ≤ ~1.4 s) ----
  gagIn(ch, z, rest, spec) {
    const s = this.s, base = ch.userData.baseScale * (z.def.fit ?? 1);
    const rimY = z.obj.position.y + (z.def.rim ?? 1) * z.obj.scale.y;
    const wet = ['swim', 'float', 'sail'].includes(spec?.story);
    if (wet) splashCrown(s, this.root, new T.Vector3(rest.x, rimY, rest.z), 1.0);
    if (z.obj.userData.spin) { // the swim ring spins round with the friend in it (the friend rides along on it)
      const r0 = z.obj.rotation.y, own = ch.parent === this.root;
      s.anim(1.4, (e) => { z.obj.rotation.y = r0 + e * Math.PI * 2; if (own) ch.rotation.y = e * Math.PI * 2; }, Ease.inOut).then(() => { z.obj.rotation.y = r0; if (own) ch.rotation.y = 0; });
    }
    // bob up, blink, settle back (from where it landed, in its own space)
    const y0 = ch.position.y, live = this.live(ch);
    return s.anim(1.2, (_, p) => {
      if (!live()) return;
      ch.position.y = y0 + Math.sin(p * Math.PI * 2) * 0.25 * (1 - p);
      const k = 1 + Math.sin(p * Math.PI * 3) * 0.1 * (1 - p);
      ch.scale.set(base / Math.sqrt(k), base * k, base / Math.sqrt(k));
    }).then(() => { if (live()) { ch.scale.setScalar(base); ch.position.y = y0; } });
  }

  // claws (crab) lifted by `amt` (0 = rest pose), tweened; they stay up until reset with amt 0
  clawsUp(ch, amt, dur = 0.4) {
    for (const [i, c] of (ch.userData.claws || []).entries()) {
      const r0 = c.userData.r0;
      if (r0) this.s.tween(c.rotation, { z: r0.z + (i ? -1 : 1) * amt }, dur, Ease.out);
    }
  }

  gagOn(ch, rest, fit = 1) {
    const s = this.s, base = ch.userData.baseScale * fit, ud = ch.userData;
    // land squash, wobble wobble (balancing!)… then claws up: ta-da!
    const claws = ud.claws || ud.wings || [];
    const c0 = claws.map((c) => c.rotation.z);
    const live = this.live(ch);
    const foot = ud.claws ? 1.0 * fit : 0.4;   // how far out its outer foot is
    return s.anim(1.4, (_, p) => {
      if (!live()) return;
      const sq = p < 0.15 ? 1 - Math.sin((p / 0.15) * Math.PI) * 0.25 : 1;
      ch.scale.set(base / Math.sqrt(sq), base * sq, base / Math.sqrt(sq));
      ch.rotation.z = p < 0.6 ? Math.sin(p * Math.PI * 3) * 0.2 * (1 - p / 0.6) : 0;
      ch.position.x = rest.x - ch.rotation.z * 0.3;
      ch.position.y = rest.y + Math.abs(Math.sin(ch.rotation.z)) * foot;   // it rocks on its lower foot, which never sinks in
      const up = p > 0.55 ? Ease.back(Math.min(1, (p - 0.55) / 0.2)) : 0;
      claws.forEach((c, i) => { c.rotation.z = c0[i] + (i ? -1 : 1) * up * 0.8; });
      if (p > 0.55) ch.position.y = rest.y + Math.sin(Math.min(1, (p - 0.55) / 0.3) * Math.PI) * 0.3;
    }).then(() => { if (live()) { ch.rotation.z = 0; ch.scale.setScalar(base); ch.position.copy(rest); } claws.forEach((c, i) => (c.rotation.z = c0[i])); });
  }

  // UNDER, part 1: the friend shrinks to fit and tucks its claws in, the cover lifts, it walks under at walking pace,
  // crouches as the cover comes down (thump). Resolves with the cover down.
  async hideUnder(ch, z, rest) {
    const s = this.s, base = ch.userData.baseScale;
    const cover = z.obj.userData.cover;
    const fit = z.def.fit ?? 1;
    this.clawsUp(ch, 1, 0.3);
    s.tween(ch.scale, { x: base * fit, y: base * fit * (cover.low ? 0.62 : 1), z: base * fit }, 0.3, Ease.inOut);
    const lifted = cover.lift(s, 0.25);
    const from = ch.position.clone();
    if (from.y > 0.05) await this.arc(ch, new T.Vector3(from.x, 0, from.z), 0.2, 0.3 + 0.08 * Math.max(0, from.y - 0.5));   // down onto the sand first
    const d = Math.hypot(rest.x - ch.position.x, rest.z - ch.position.z);
    await Promise.all([lifted, s.tween(ch.position, { x: rest.x, y: rest.y, z: rest.z }, Math.max(0.4, d / 6.5), GLIDE)]);
    s.tween(ch.scale, { x: base * fit, y: base * 0.62 * fit, z: base * fit }, 0.25, Ease.inOut);
    await cover.drop(s, 0.25);
    for (const b of this.bits) if (physics.has(b) && b.position.distanceTo(z.obj.position) < 3) physics.poke(b, 0.6);
  }
  // UNDER, part 2: it nudges forward and peeks out, blinks and glances left and right; the cover settles back down
  async peek(ch, z, rest) {
    const s = this.s, ud = ch.userData;
    const cover = z.obj.userData.cover, live = this.live(ch);   // (she may pick it up at any moment: then the peek is over)
    const z0 = ch.position.z, z1 = cover.hides ? cover.fwd : rest.z + 0.12;
    const step = () => s.anim(0.35, (e) => { if (live()) ch.position.z = z0 + (z1 - z0) * e; }, Ease.inOut);
    if (cover.hides) { await cover.tip(s); if (!live()) return; await step(); } else { step(); await cover.tip(s); }   // the front goes up first, then it looks out
    if (!live()) return;
    const eyes = ud.eyes || [];
    const ey = eyes.map((e) => e.scale.y);
    await s.anim(1.0, (_, p) => {
      if (!live()) return;
      const b = Math.abs(Math.sin(p * Math.PI * 2));
      eyes.forEach((e, i) => { e.scale.y = ey[i] * (p < 0.4 ? Math.max(0.15, 1 - b * 0.9) : 1); e.rotation.y = p > 0.4 ? Math.sin((p - 0.4) / 0.6 * Math.PI * 2) * 0.6 : 0; });
      if (ud.head && !eyes.length) ud.head.rotation.y = Math.sin(p * Math.PI * 2) * (cover.hides ? 0.22 : 0.5);   // (a bill has little room under a box)
    });
    if (!live()) return;
    eyes.forEach((e, i) => { e.scale.y = ey[i]; e.rotation.y = 0; });
    await cover.settle?.(s);   // the cover comes to rest leaning on its head, face showing, never left hovering
  }

  // ---- the round's little story: a set-up beat when the round starts, a payoff after the right answer ----
  // Every payoff is a model or the friend itself reacting (no emoji floats).
  startStory(spec) {
    const k = spec.story;
    if (k === 'rain') {
      // a grumpy little cloud drizzles over the beach until everyone is under cover
      const cloud = makeRainCloud();
      if (cloud.userData.model?.userData.face) setFace(cloud.userData.model.userData.face, 'angry');
      cloud.position.set(0, 4.9, -3.0);
      this.root.add(cloud);
      popIn(this.s, cloud, 1.2, 0.4, { sound: false });
      sfx.thunder?.();
      this.rain = { cloud, acc: 0 };
    } else if (k === 'hide' && this.pal) {
      // the seeker turns three-quarters away and covers its eyes with its wings to count
      const pal = this.pal, w = pal.userData.wings || [];
      this.s.tween(pal.rotation, { y: 2.2 }, 0.6, Ease.inOut);
      w.forEach((x, i) => this.s.tween(x.rotation, { z: x.userData.r0.z + (i ? -1 : 1) * 1.1 }, 0.5, Ease.inOut));
    } else if (k === 'sleep') {
      // a big slow yawn-stretch
      const ch = this.char, b = ch.userData.baseScale, live = this.live(ch);
      sfx.aww();
      this.s.wait(0.3).then(() => this.s.anim(1.2, (_, p) => { if (!live()) return; const k2 = 1 + Math.sin(p * Math.PI) * 0.1; ch.scale.set(b / Math.sqrt(k2), b * k2, b / Math.sqrt(k2)); })).then(() => { if (live()) ch.scale.setScalar(b); });
    }
  }

  stopStory() {
    if (this.storyTimer) { this.storyTimer(); this.storyTimer = null; }
    if (this.rain) {
      const c = this.rain.cloud;
      this.rain = null;
      const face = c.userData.model?.userData.face;
      if (face) setFace(face, 'happy');   // all done raining: it cheers up and floats away
      this.s.tween(c.position, { x: c.position.x + 12, y: c.position.y + 0.8 }, 3.0, Ease.inOut).then(() => this.root.remove(c));
    }
  }

  // the story pays off because of what she did; resolves when it has been seen. Works only on its own ctx.
  storyPayoff(ctx, rest) {
    const { ch, spec, wz: z } = ctx, k = spec.story, s = this.s;
    const face = ch.userData.face;
    const joy = (sec = 1.4) => { if (face) { setFace(face, 'joy'); s.wait(sec).then(() => setFace(face, 'happy')); } };
    if (k === 'rain' && ctx.hadRain) {
      // the cloud drifts off and a small rainbow comes up far behind the beach, then fades
      const bow = makeRainbow();
      bow.position.set(0, 0.9, -7);
      this.root.add(bow);
      joy();
      return popIn(s, bow, 0.55, 0.9, { sound: false }).then(() => s.wait(1.2)).then(() => this.fadeAway(bow, 0.6)).then(() => this.root.remove(bow));
    }
    if (k === 'sun') {   // in the shade at last: a long happy sigh
      joy(1.6);
      sfx.aww();
      const b = ch.scale.clone(), live = this.live(ch);
      return s.anim(1.2, (_, p) => { if (!live()) return; const k2 = 1 - Math.sin(p * Math.PI) * 0.08; ch.scale.set(b.x / Math.sqrt(k2), b.y * k2, b.z / Math.sqrt(k2)); }).then(() => { if (live()) ch.scale.copy(b); });
    }
    if (k === 'hide' && ctx.pal) {
      const pal = ctx.pal, w = pal.userData.wings || [];
      w.forEach((x) => s.tween(x.rotation, { z: x.userData.r0.z }, 0.4, Ease.inOut));
      return s.tween(pal.rotation, { y: -0.4 }, 0.6, Ease.inOut).then(() => {
        sfx.gasp();
        const h = pal.userData.head;
        return h ? s.anim(1.0, (_, p) => { h.rotation.y = Math.sin(p * Math.PI * 2) * 0.5; }).then(() => (h.rotation.y = 0)) : s.wait(0.8);
      }).then(() => this.fadeAway(pal, 0.5)).then(() => this.root.remove(pal));   // the seeker goes (it was only watching)
    }
    if (k === 'sleep') {
      const eyes = ch.userData.eyes || [];
      const ey = eyes.map((e) => e.scale.y);
      return s.wait(0.25).then(() => {
        eyes.forEach((e) => (e.scale.y *= 0.15));
        [0, 0.5, 1.0].forEach((d, i) => s.wait(d).then(() => { if (!i) sfx.mmm(); fx.float(rest.clone().add(new T.Vector3(0.4 + i * 0.3, 1.2 + i * 0.3, 0)), 'z', { color: '#6a7bff', size: 4 + i * 1.5 }); }));
        return s.wait(1.4);
      }).then(() => eyes.forEach((e, i) => (e.scale.y = ey[i])));
    }
    if (k === 'picnic') { joy(1.6); sfx.mmm?.(); return s.wait(1.2); }   // a happy "mmm" in the picnic basket
    if (k === 'treasure') {
      // gold coins jump up out of the chest in a little fountain and drop back in
      sfx.twinkle();
      const coins = [];
      for (let i = 0; i < 5; i++) {
        const c = makeBit('coin');
        const x = (i - 2) * 0.32;
        c.position.set(x, 0.9, 0.1);
        c.userData.x = x;
        z.obj.add(c);
        coins.push(c);
      }
      return s.anim(1.1, (_, p) => coins.forEach((c, i) => {
        const q = Math.max(0, Math.min(1, (p - i * 0.08) / 0.7));
        c.position.set(c.userData.x * (1 + q * 0.6), 0.9 + Math.sin(q * Math.PI) * 1.3, 0.1);
        c.rotation.y = q * 6;
      })).then(() => { coins.forEach((c) => z.obj.remove(c)); joy(1.2); });
    }
    if (k === 'ball') {
      // a beach ball bounces onto the hat's brim beside the friend (never through it) and rolls off, then goes
      const ball = makeBit('ball');
      const brim = z.obj.localToWorld(new T.Vector3(1.8, 0.45, 0.9));
      const a = new T.Vector3(-8, 3, 2), off = brim.clone().add(new T.Vector3(1.8, -0.1, 1.2));
      off.y = 0.38;
      ball.position.copy(a);
      this.root.add(ball);
      sfx.bloop?.(1);
      return s.anim(1.0, (_, p) => { ball.position.lerpVectors(a, brim, p); ball.position.y += Math.sin(p * Math.PI) * 2.2; })
        .then(() => s.anim(0.7, (_, p) => { ball.position.lerpVectors(brim, off, p); ball.position.y += Math.sin(p * Math.PI) * 0.6; ball.rotation.z -= 0.15; }))
        .then(() => s.wait(0.6)).then(() => this.fadeAway(ball, 0.5)).then(() => this.root.remove(ball));
    }
    if (k === 'sail') {
      sfx.trumpetHi?.();
      if (z.obj.userData.sail) return z.obj.userData.sail(s);   // rocks and drifts in its pool; the sailor rides along
      return s.wait(1.2);
    }
    if (k === 'look') {
      // up high, the friend shades its eyes and looks: a real little sailboat glides past out at sea
      const boat = makeSailboat(0xffffff, 0xff8fb0);
      boat.position.set(-14, 0, -12);
      boat.scale.setScalar(0.9);
      this.root.add(boat);
      s.tween(boat.position, { x: 14 }, 9, (t) => t).then(() => { if (boat.parent) this.root.remove(boat); });
      const h = ch.userData.head;
      joy(1.6);
      if (h) return s.anim(1.6, (_, p) => { h.rotation.y = Math.sin(p * Math.PI * 2) * 0.45; }).then(() => (h.rotation.y = 0));
      return s.wait(1.4);
    }
    joy();
    return s.wait(0.6);
  }

  // (the round change happens during the payoff: see drop() and afterPlaced())
  async afterSuccess() {}

  // tapping a loose shell / ball / coin makes it jump
  pokeAtBits(x, y) {
    if (super.pokeAt(x, y)) return true;
    let best = null, bd = Infinity;
    const wp = new T.Vector3();
    for (const b of this.bits) {
      if (!physics.has(b)) continue;
      b.getWorldPosition(wp);
      const c = project(wp);
      const r = Math.max(screenRadius(wp, 0.5), Math.min(innerWidth, innerHeight) * 0.06);
      const d = Math.hypot(c.x - x, c.y - y) / r;
      if (d < 1 && d < bd) { bd = d; best = b; }
    }
    if (!best) return false;
    physics.poke(best, 1);
    if (best.userData.bit === 'ball') sfx.bloop(1); else if (best.userData.bit === 'coin') sfx.twinkle(); else sfx.bloop(Math.floor(Math.random() * 4));
    return true;
  }

  // ---- alive while carried: legs paddle, claws snap, eyes look at the nearest thing ----
  update(dt, t) {
    for (const p of this.props) p.userData.tick?.(dt, t);   // the boat bobs on its pool
    for (const p of this.kept) p.userData.tick?.(dt, t);
    // rain from the story cloud: soft drops across the beach
    if (this.rain) {
      const c = this.rain.cloud;
      c.position.x = Math.sin(t * 0.5) * 4.5;
      this.rain.acc += dt;
      while (this.rain.acc > 0.05) {
        this.rain.acc -= 0.05;
        const d = makeSoftDrop(0.07, 0x9cc8ff);
        d.position.set((Math.random() - 0.5) * 10, 5.2, -2 + Math.random() * 5);
        this.root.add(d);
        this.drops.push(d);
      }
    }
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.position.y -= dt * 9;
      if (d.position.y < 0.05) { this.root.remove(d); this.drops.splice(i, 1); }
    }
    const ch = this.char;
    if (!ch || !ch.parent) return;
    const ud = ch.userData;
    if (this.pull) this.pullOut(dt);
    const carrying = this.carrying && input.dragging();
    for (const l of ud.legs || []) l.rotation.x = l.userData.rx0 + (carrying ? Math.sin(t * 22 + l.position.z * 9) * 0.6 : 0);
    if (carrying) {
      for (const [i, c] of (ud.claws || []).entries()) c.rotation.x = c.userData.r0.x + Math.sin(t * 14 + i * 2) * 0.3;
      if (ud.wings) ud.wings.forEach((w, i) => { w.rotation.z = w.userData.r0.z + (i ? -1 : 1) * Math.sin(t * 18) * 0.5; });
      this.wasCarrying = true;
    } else if (this.wasCarrying) {
      this.wasCarrying = false;
      for (const w of [...(ud.wings || []), ...(ud.claws || [])]) { w.rotation.x = w.userData.r0.x; w.rotation.z = w.userData.r0.z; }
    }
    // look at the nearest prop
    let near = null, nd = Infinity;
    if (carrying) for (const p of this.props) { const d = p.position.distanceTo(ch.position); if (d < nd) { nd = d; near = p; } }
    const look = near ? near.localToWorld(new T.Vector3(0, 1.2, 0)) : null;
    const k = Math.min(1, dt * 10);
    (ud.eyes || []).forEach((e, i) => {
      if (look) {
        const q0 = e.quaternion.clone();
        e.lookAt(look);
        const q1 = e.quaternion.clone();
        e.quaternion.copy(q0).slerp(q1, k);
      } else if (ud.eyeQ?.[i]) e.quaternion.slerp(ud.eyeQ[i], k);
    });
    if (!ud.eyes && ud.head) {
      const yaw = look ? Math.atan2(look.x - ch.position.x, 3) : 0;
      ud.head.rotation.y += (yaw - ud.head.rotation.y) * k;
    }
    this.animThought(dt);
  }

  // ---- the picture instruction: a thought bubble over the friend with a tiny looping demo of the goal ----
  // (a mini friend hops IN the mini bucket / onto it / scoots UNDER it), so the goal reads without words.
  showThought(spec) {
    this.hideThought(true);
    const want = spec.want;
    const pk = spec.props.find(([k, m]) => zoneIds(k, m).includes(want));
    const who = spec.who || 'crab';
    const g = new T.Group();
    // the bubble: a white cloud-pill with a dark edge, and two little puffs trailing down to the friend
    const W = 1.7, H = 1.2;
    const edge = new T.Mesh(pillGeo, basic(0x3a2838));
    edge.scale.set(W + 0.07, H + 0.07, 1);
    edge.position.z = -1.0;
    const fill = new T.Mesh(pillGeo, basic(0xffffff));
    fill.scale.set(W, H, 1);
    fill.position.z = -0.98;
    g.add(edge, fill);
    for (const [x, y, r] of [[-0.62, -1.45, 0.21], [-0.95, -1.82, 0.13]]) {
      const e2 = new T.Mesh(geo.circle(r + 0.05, 20), basic(0x3a2838));
      const f2 = new T.Mesh(geo.circle(r, 20), basic(0xffffff));
      e2.position.set(x, y, -1.0); f2.position.set(x, y, -0.98);
      g.add(e2, f2);
    }
    // the mini scene, tipped toward the camera so you can see into containers
    const scene = new T.Group();
    scene.rotation.x = 0.28;
    g.add(scene);
    const prop = makeProp(pk[0], pk[1]);
    const z = prop.userData.zones[want];
    const fr = CAST[who].make();
    fr.userData.noLook = true; fr.userData.noWalk = true; fr.userData.mini = true;
    // size everything to fit the bubble (tall umbrella vs. a flat towel)
    const pb = new T.Box3().setFromObject(prop), fb = new T.Box3().setFromObject(fr);
    const cover = prop.userData.cover;
    const hides = want === 'under' && cover?.hides;
    const fh = (fb.max.y - fb.min.y) * (z.fit ?? 1);   // the friend's height as it sits there
    const lift0 = hides ? fh * 0.92 : 0;               // a covering prop hovers so the friend shows beneath it
    const tall = want === 'on' ? Math.max(pb.max.y, z.rest.y + fh) : Math.max(pb.max.y + lift0, z.rest.y + fh);
    const fw = fb.max.x - fb.min.x;
    const tilt = scene.rotation.x, fr0 = fr.scale.x, at0 = scene.position;
    // is a point of the mini scene inside the white? (the scene is nearer to her than the white, so it looks a little bigger)
    const inside = (x, y, z1) => {
      const near = 1.09 + z1 / 9.6;
      const px = (at0.x + x) * near, py = (at0.y + y * Math.cos(tilt) - z1 * Math.sin(tilt)) * near;
      return Math.abs(px / (W - 0.08)) ** PILL + Math.abs(py / (H - 0.05)) ** PILL < 1;
    };
    // Lay it out: the friend starts beside the thing, or in front of it where the bubble is too narrow. If anything would
    // cross the edge (the friend at its start or up on top, the thing's head or foot), it all moves up a touch, then gets a little smaller.
    let k = Math.min(0.7, 1.8 / Math.max(1.2, tall), 2.5 / Math.max(1, pb.max.x - pb.min.x + fw * 0.6)), sz, hw;
    const start = new T.Vector3();
    const layout = () => {
      sz = fr0 * k * (z.fit ?? 1) * (want === 'in' ? 0.85 : 1);   // inside: a touch smaller, claws clear of the walls
      hw = (fw / 2) * sz / fr0;
      const hh = (fb.max.y - fb.min.y) * sz / fr0, left = pb.min.x * k, right = pb.max.x * k, front = pb.max.z * k;
      for (let up = 0; up < 0.3; up += 0.05) {
        at0.y = -tall * k / 2 - 0.02 + up;
        at0.x = Math.min(-(left - 0.12 - 2 * hw + right) / 2, W * 0.8 - right);   // both in the middle, the thing never over the right edge
        if (![left, right].every((x) => inside(x * 0.85, 0, front * 0.85))) continue;
        if (!inside(0, Math.max(pb.max.y, want === 'on' ? z.rest.y : 0) * k, 0) || (want === 'on' && ![-hw, hw].every((dx) => inside(z.rest.x * k + dx * 0.6, z.rest.y * k + hh, 0)))) continue;   // its top; the friend on it
        if (lift0 && ![left, right].every((x) => inside(x * 0.7, pb.max.y * k + lift0 * k, 0))) continue;
        for (start.x = left - 0.12 - hw; start.x < 0; start.x += 0.03) {
          start.z = start.x + hw > left ? Math.min(front + 0.25, 0.9) : 0.3 * k;
          if ([-hw, hw].every((dx) => inside(start.x + dx, 0, start.z) && inside(start.x + dx, hh, start.z))) return true;
        }
      }
      return false;
    };
    while (!layout() && k > 0.2) k *= 0.95;
    prop.scale.setScalar(k);
    scene.add(prop, fr);
    const lift = lift0 * k;
    fr.scale.setScalar(0.001);
    const rest = z.rest.clone().multiplyScalar(k);
    if (hides) rest.z += 0.18;   // nudged forward a touch so it peeks out
    fr.position.copy(start);   // it is made where it will appear
    g.userData = { t: 0.3, back: rest.clone(), up: 0, out: null, prop, fr, sz, rest, start, lift, want, k, rim: (z.rim ?? 1) * k };
    if (want === 'in' && fr.userData.claws) for (const [i, c] of fr.userData.claws.entries()) c.rotation.z += (i ? -1 : 1) * 1;   // mini claws up too
    const at = this.char ? this.char.position : (this.home || SPAWN);
    g.position.set(Math.max(-2.2, Math.min(2.6, at.x + 0.9)), 3.45, 3.0);
    g.scale.setScalar(0.5);
    this.root.add(g);
    this.thought = g;
    this.s.tween(g.scale, { x: 0.88, y: 0.88, z: 0.88 }, 0.4, Ease.out);
  }

  // One loop: the friend pops in beside the thing, hops / scoots to the spot, holds with a happy bounce, shrinks away.
  // Then, too small to see, it slides back to the start (0-0.3) while a lifted cover comes down again: nothing ever jumps.
  animThought(dt) {
    const g = this.thought;
    if (!g) return;
    const u = g.userData, fr = u.fr, P = 3.3;
    u.t += dt;
    const lifted = u.lift && u.out === null && u.t > 0.5 && u.t < 2.95;
    u.up = Math.max(0, Math.min(1, u.up + (lifted ? dt : -dt) / 0.28));
    if (u.lift) u.prop.position.y = u.lift * Ease.inOut(u.up);
    if (u.pulse > 0) { u.pulse = Math.max(0, u.pulse - dt * 2.5); const s2 = 0.88 * (1 + Math.sin(u.pulse * Math.PI) * 0.18); g.scale.setScalar(s2); }
    if (u.out !== null) {   // sent back to the start (pulseThought): it shrinks away right where it is
      u.out += dt / 0.3;
      fr.scale.setScalar(Math.max(0.001, u.outS * (1 - u.out)));
      if (u.out >= 1) this.rewindThought();
      return;
    }
    if (u.t >= P) this.rewindThought();
    const t = u.t;
    if (t < 0.3) { fr.scale.setScalar(0.001); fr.position.lerpVectors(u.back, u.start, Ease.inOut(t / 0.3)); return; }
    if (t < 0.6) fr.scale.setScalar(Math.max(0.001, u.sz * Ease.back((t - 0.3) / 0.3)));
    else if (t < 2.95) fr.scale.setScalar(u.sz);
    else fr.scale.setScalar(u.sz * Math.max(0.001, 1 - (t - 2.95) / 0.35));
    const e = Math.min(1, Math.max(0, (t - 0.8) / 0.5));
    fr.position.lerpVectors(u.start, u.rest, Ease.inOut(e));
    if (u.want !== 'under') {
      const top = (u.want === 'on' ? u.rest.y : u.rim) + 0.25;
      fr.position.y += 4 * Math.max(0, top - (u.start.y + u.rest.y) / 2) * e * (1 - e);
    }
    if (t > 1.4 && t < 2.9) fr.position.y = u.rest.y + Math.abs(Math.sin((t - 1.4) * Math.PI * 2)) * 0.06;
  }
  rewindThought() { const u = this.thought.userData; u.t = 0; u.out = null; u.back = u.fr.position.clone(); }

  // a wrong place: the bubble gives a throb and the little demo plays again from the beginning
  pulseThought() {
    if (!this.thought) return;
    const u = this.thought.userData;
    u.pulse = 1;
    if (u.out === null && u.t > 0.3 && u.t < 2.95) { u.out = 0; u.outS = u.fr.scale.x; }
  }

  hideThought(now = false) {
    const g = this.thought;
    if (!g) return;
    this.thought = null;
    if (now) { this.root.remove(g); return; }
    // pops like a soap bubble (a quick swell, then gone) rather than shrinking through a tiny unreadable dot
    g.userData.pulse = 0;
    this.s.tween(g.scale, { x: 1.0, y: 1.0, z: 1.0 }, 0.15, Ease.out).then(() => { this.root.remove(g); });
  }

  // the friend to place (it's the drag target; a tap on it already wiggles), and the tiny friend in the bubble never
  // take a poke: a poke's squash restores the height and scale captured mid-hop
  pokeAt(x, y) {
    const all = this.chars;
    this.chars = (all || []).filter((c) => !c.userData.mini && c !== this.char && !(this.busy && c === this.pal));
    try { return this.pokeAtBits(x, y); } finally { this.chars = all; }
  }

  // the idle nudge hops the friend, but never while a finger has it (the hop would yank it back down);
  // Level 3 shows the picture only now, when she seems unsure
  nudge(step) {
    const o = this.nudgeTarget();
    if (!o || this.carrying || input.dragging()) { super.nudge(step); return; }
    const y0 = o.position.y;
    const mine = () => !this.nudgeOff && this.char === o && !this.busy;   // it lets go for good the moment she takes the friend
    this.nudgeOff = false;
    this.s.anim(0.5, (_, p) => { if (mine()) o.position.y = y0 + Math.sin(p * Math.PI) * 0.45; }).then(() => { if (mine()) o.position.y = y0; });
    if (this.thought) this.pulseThought(); else if (this.spec) this.showThought(this.spec);
    if (step >= 2) { const stop = fx.halo(o, 1.3); this.s.wait(3).then(stop); }
  }

  showHint(glow = true) {
    const z = this.wantZone();
    if (!z || !this.char) return;
    const at = z.pos();
    if (glow) {
      const anchor = new T.Object3D();
      anchor.position.copy(at);
      this.root.add(anchor);
      this.addHalo(anchor, 1.2);
    }
    fx.ghostPath([this.char.position.clone().add(new T.Vector3(0, 0.6, 0)), at], { mode: 'drag' });
  }

  // Level 3 demo: show "pick it up and move", without showing where
  demoL3() {
    if (!this.char) return;
    const p = this.char.position.clone().add(new T.Vector3(0, 0.6, 0));
    fx.ghostPath([p, p.clone().add(new T.Vector3(0, 1.8, 0))], { mode: 'drag' });
  }

  // the errorless step after a 2nd wrong drop: the repeated instruction is already on its way (no prompt on top)
  errorless() {
    if (this.errorlessOn) return;
    this.errorlessOn = true;
    this.makeErrorless();
    if (!this.redirecting) this.prompt();
  }

  makeErrorless() {
    const want = this.wantZone();
    for (const z of this.zoneList) if (z !== want) z.enabled = false;
    for (const p of this.props) if (p !== want.obj) this.s.tween(p.scale, { x: 0.6, y: 0.6, z: 0.6 }, 0.4);
  }

  // ---- finale: 10 s of free play, then the last place joins the keepsake row and the photo frames the whole row ----
  onFinale() { this.stopStory(); }
  async showOff() {
    if (this.placed) await this.alive(Promise.race([this.placed, this.wait(4)]));   // the last friend is in its place: hers to play with at once, its little gag goes on until she takes it
    await this.freePlay(10);
    await this.finalKeep();
    await super.showOff();
  }
  async freePlay(sec) {
    const ch = this.char;
    if (!ch || !ch.parent || this.dead) return;
    // every place on the front props is open now; she can pick the friend up from where it is
    for (const z of this.zoneList) z.enabled = true;
    for (const p of this.props) this.s.tween(p.scale, { x: p.userData.baseS ?? 1, y: p.userData.baseS ?? 1, z: p.userData.baseS ?? 1 }, 0.3);
    this.freeAt = this.lastZone();
    this.home = new T.Vector3(ch.getWorldPosition(new T.Vector3()).x, 0, HOLD_Z);
    this.gagP = this.station;
    input.unlock();
    this.freeOn = true;
    this.makeDraggable(ch, { free: true });
    const stop = fx.halo(ch, 1.2);
    this.s.wait(2).then(stop);
    let t = 0;
    while (t < sec && !this.dead) {
      await this.wait(0.25);
      t += 0.25;
      if (t >= sec && this.carrying) t -= 0.25;   // never out of her hand
    }
    this.freeOn = false;
    if (this.drag) { input.remove(this.drag); this.drag = null; }
    input.lock(100000);
    while (this.freeBusy && !this.dead) await this.wait(0.05);   // the last move finishes, and its gag
    await this.gagP;
    await this.pullDone();
  }
  // The friend's place joins the keepsake row: the other prop fades; if the friend ended on the sand it hops back into
  // the round's place first; then the place (friend and all) glides to the last spot in the row.
  async finalKeep() {
    const ch = this.char;
    if (!ch || this.dead) return;
    let z = this.freeAt;
    if (this.homeTok) this.homeTok.dead = true;   // (if it was still hopping home, it goes straight to its place)
    if (!z) { z = this.lastZone(); const rest = await this.placeIn(ch, z); await this.gag(ch, z, rest, this.spec); }
    const prop = z.obj;
    for (const p of this.props) if (p !== prop) { const o = p; this.fadeAway(o, 0.4).then(() => this.root.remove(o)); }
    if (ch.parent === this.root) prop.attach(ch);
    this.props = [];
    this.kept.push(prop);
    const p0 = prop.position.clone(), p1 = new T.Vector3(p0.x, 0, LANE_Z), s0 = prop.scale.x, s1 = LANE_S[z.prop] ?? 0.7;
    await this.s.anim(0.6, (e) => { prop.position.lerpVectors(p0, p1, e); prop.scale.setScalar(s0 + (s1 - s0) * e); }, GLIDE);
    await this.toKeep(prop);
  }
  // Picked up from its place: out from under a cover (it lifts clear), over the rim, off the top, and forward to the
  // open sand in front of everything, under her finger all the way (pullOut). The cover comes down behind it.
  leaveSpot() {
    const ch = this.char, wz = this.freeAt;
    this.freeAt = null;
    this.unboard(ch);
    this.clawsUp(ch, 0, 0.3);
    const cover = wz.id === 'under' ? wz.obj.userData.cover : null;
    this.pull = {
      t: 0, from: ch.position.clone(), wait: cover?.hides ? 0.12 : 0, dur: { in: 0.55, on: 0.42, under: 0.5 }[wz.id], low: wz.id === 'under',
      rim: wz.id === 'in' ? wz.obj.position.y + (wz.def.rim ?? 1) * wz.obj.scale.y + 0.15 : null,
    };
    if (cover?.open) this.coverP = cover.open(this.s).then(async (job) => { await this.pullDone(); return cover.reset(this.s, job); });
  }
  // One frame of the way out: from its place to where her finger's line of sight meets the plane in front of the places
  // (on screen it stays under the finger while it comes toward her).
  pullOut(dt) {
    const u = this.pull, p = this.char.position, smooth = (t) => t * t * (3 - 2 * t);
    if (!u.at || p.x !== u.at.x || p.y !== u.at.y) u.eye = p.clone();   // the finger has moved it: a new line of sight
    const c = camera.position, q = u.eye.clone().sub(c);
    q.multiplyScalar((HOLD_Z - c.z) / q.z).add(c);
    q.y = Math.max(0, Math.min(q.y, this.lid(this.char, HOLD_Z)));
    u.t += dt;
    const b = Math.max(0, Math.min(1, (u.t - u.wait) / u.dur));
    if (u.low) {   // out from under first, then up to the finger (never up through the brim)
      p.lerpVectors(u.from, q, smooth(Math.min(1, b / 0.75)));
      p.y = u.from.y + (q.y - u.from.y) * smooth(Math.max(0, (b - 0.45) / 0.55));
    } else if (u.rim === null) p.lerpVectors(u.from, q, smooth(b));
    else {   // up and over the rim first
      const h = smooth(Math.max(0, (b - 0.3) / 0.7)), y1 = Math.max(u.rim, q.y);
      p.lerpVectors(u.from, q, h);
      p.y = b < 0.45 ? u.from.y + (y1 - u.from.y) * smooth(b / 0.45) : y1 + (q.y - y1) * smooth((b - 0.45) / 0.55);
    }
    u.at = p.clone();
    if (b >= 1) this.pull = null;
  }
  async pullDone() { while (this.pull && !this.dead) await this.wait(0.01); }
  lastZone() { const d = this.plan[this.totalRounds - 1]; return this.zoneList.find((z) => z.id === d.want); }
  async freeDrop(z, { tapped }) {
    if (!this.freeOn || this.freeBusy) return;
    if (!z) { this.goHome(); if (tapped) sfx[CAST[this.char.userData.who].call](); return; }
    this.freeBusy = true;
    this.carrying = false;
    input.remove(this.drag); this.drag = null;
    this.say(placeLine(z.id, z.prop), { repeat: true });   // every place says its word
    const ch = this.char;
    await this.pullDone();
    if (z.id !== 'under') await this.coverP;   // (the cover it just left is down again before it lands on top)
    const rest = await this.placeIn(ch, z);
    this.gagP = this.gag(ch, z, rest, this.spec);   // not waited for: she can take the friend again at once
    this.freeAt = z;
    this.home = new T.Vector3(z.obj.position.x - Math.sign(z.obj.position.x || 1) * 0.4, 0, HOLD_Z);
    if (this.freeOn && !this.dead) this.makeDraggable(ch, { free: true });
    this.freeBusy = false;
  }
  // the photo frames the whole keepsake row (from its real bounds and the camera's field of view)
  creationView() {
    const box = new T.Box3();
    for (const p of this.kept) if (p.parent) box.expandByObject(p);
    if (box.isEmpty()) return { pos: [0, 5.6, 13.2], look: [0, 0.9, -1.4] };
    const c = box.getCenter(new T.Vector3()), sz = box.getSize(new T.Vector3());
    const vf = (camera.fov * Math.PI) / 180, asp = innerWidth / innerHeight;
    const halfW = sz.x / 2 + 0.9, halfH = Math.max(sz.y, 1.2) / 2 + 0.9;
    const d = Math.max(halfW / (Math.tan(vf / 2) * asp), halfH / Math.tan(vf / 2)) * 1.05;
    const look = new T.Vector3(c.x, Math.max(0.5, c.y * 0.8), c.z);
    const dir = new T.Vector3(0, 0.36, 1).normalize();   // a little from above, so nothing in front hides the row
    return { pos: look.clone().addScaledVector(dir, d), look };
  }
  creationObjects() { return [...this.kept]; }
}
