// Snow friends (Snow Island, design: docs/design/ISLANDS.md no. 6). Topics mt_NtJYlJdUe9 (measurable attributes: big,
// middle, small), mt_KaF0SQvaiu (height: taller, shorter), mt_SrmHaJXKrX (ice and snow).
//
// Roll a snowball and watch it grow, sit it on the stack, then give the snowman a face and clothes: he wakes and does
// what she does.
//   Level 1  two snowmen, three rounds each: roll the big and the middle ball / roll his head and give him a face / clothes
//   Level 2  three snowmen: stack three finished balls, big one first (the wrong one wobbles and rolls back) / dress him,
//            choosing his scarf and his hat
//   Level 3  a snow family: heads, eyes, noses, scarves and hats in three sizes, each to the one it fits (she sees why a
//            wrong one doesn't: Daddy's hat drops over Baby's eyes)
//
// The gesture (this file, "her finger"): whatever she holds stays exactly under her fingertip, moved in the same frame as
// the touch. A snowball rolls on the snow, turning by the distance it covers, presses a track and grows with every
// centimetre; once big enough it can be lifted, and slides up and over the balls it touches (never through them). In
// Level 1 there is only ever one ball to roll, so she can't start a second one that he has no use for. A ball goes only
// where her finger takes it: a tap beside it puts a dent in the snow and the ball gives a wobble ("here I am"), no more.
// A finger that slides onto a ball picks it up, a falling ball can be caught, a lifted finger never loses anything.
//
// Autoplay / QA hooks: autoStep(wrongFirst) drags a virtual finger through the same code; canTouch(); want().
import * as T from '../three.js';
import { Lesson, shuffle } from '../engine/lesson.js';
import { makeScenery } from '../engine/scenery.js';
import { THEMES } from '../engine/theme.js';
import { camera, project, screenRadius } from '../engine/stage.js';
import { input } from '../engine/input.js';
import { cursor } from '../engine/cursor.js';
import { sfx } from '../engine/audio.js';
import { fx } from '../engine/fx.js';
import { Ease } from '../engine/tween.js';
import { blobShadow } from '../engine/toon.js';
import { makeTracks, makePuffs, makeBubble, makeSled, DECK } from './snowman-snow.js';
import { Snowman, makeBall, makePart } from './snowman-body.js';
import { snd } from './snowman-sound.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LINE = -1.2;                       // the snowmen stand in a row here (z)
const START_R = 0.45;                    // a new snowball
const SINK = 0.95;                       // a ball sits this deep in the snow (its centre is 0.95 r up)
const ROLL = [11, 8, 6];                 // how far she rolls the big, the middle and the small ball until it is ready
const BACK = -2.6;                       // the snow she can roll on goes back to here (z); its front edge is the picture's (viewOf)
const SLED_Z = 0.78;
const STUCK_TAU = 0.05;                  // how quickly a ball touched off-centre comes to her finger (s)

const RED = 0xff5d68, BLUE = 0x4aa3e8, GREEN = 0x58b98a, YELLOW = 0xffc94a, PURPLE = 0xa981f0, PLUM = 0x4b4478, PINK = 0xff8fc0, ORANGE = 0xff9a3d;
const FACE = [['eyeL'], ['eyeR'], ['nose']];
// what each snowman may wear: [kind, model, colour]
const L1 = [
  { x: -1.75, things: [['armL'], ['scarf', 1, RED], ['hat', 2, BLUE], ['armR']] },
  { x: 1.75, things: [['armL'], ['scarf', 3, PURPLE], ['hat', 1, PLUM], ['armR']] },
];
const L2 = [
  { x: -3.25, things: [['hat', 2, RED], ['scarf', 1, BLUE], ['scarf', 3, YELLOW], ['hat', 3, YELLOW]] },
  { x: 0, things: [['hat', 1, PLUM], ['scarf', 2, GREEN], ['scarf', 3, PINK], ['hat', 2, PURPLE]] },
  { x: 3.25, things: [['hat', 3, ORANGE], ['scarf', 3, RED], ['scarf', 1, GREEN], ['hat', 2, BLUE]] },
];
const FAMILY = [['Daddy', 1, -2.75], ['Mummy', 0.8, 0.1], ['Baby', 0.6, 2.5]];
const SIZE = ['Big', 'Middle', 'Little'];

export default class SnowmanLesson extends Lesson {
  get totalRounds() { return this.level === 2 ? 5 : 6; }

  // ================================================================ building the place
  build() {
    const lv = this.level;
    // until the Snow Island scenery exists, play in the snowy meadow (delete with the placeholder)
    if (!THEMES.snow) { this.root.remove(this.meadow); this.meadow = makeScenery('meadow', 2); this.root.add(this.meadow); }
    this.clearStage();
    this.finaleRain = lv === 0;
    this.admireTime = 6;
    this.tracks = makeTracks(lv); this.puffs = makePuffs(lv); this.root.add(this.tracks.mesh, this.puffs.mesh);
    this.bubbles = [0, 1, 2].map(() => { const b = makeBubble(lv); this.root.add(b.mesh); return b; });
    this.balls = []; this.items = []; this.men = [];
    this.hold = null; this.sel = null; this.taught = new Set(); this.steps = []; this.step = null;
    this.ptr = { x: innerWidth / 2, y: innerHeight / 2, t: -99 };
    this.pip.scale.setScalar(0.62); this.pip.userData.baseScale = 0.62;
    if (lv === 2) {
      for (const [, k, x] of FAMILY) {
        const m = this.addMan(k, x);
        for (const i of [0, 1]) m.setBall(i, makeBall(lv));
        for (const a of ['armL', 'armR']) m.fit(a, makePart(a));
      }
      this.pip.position.set(4.2, 0, -1.6); this.pip.rotation.y = -0.4;      // (beside Baby, out of everybody's shadow)
    } else {
      this.plan = lv === 0 ? L1 : L2;
      for (const p of this.plan) this.addMan(1, p.x);
      this.pip.position.set(lv === 0 ? 0 : -1.85, 0, -3.5); this.pip.rotation.y = 0;
    }
    this.sleds = [];
    this.setView('roll', 0.01);
    if (lv === 0) this.layStarter(this.men[0], true); else if (lv === 1) this.layBalls(this.men[0], true); else this.layHeads(true);
    const cv = document.getElementById('c');
    const on = (n, f) => { cv.addEventListener(n, f); this.offs.push(() => cv.removeEventListener(n, f)); };
    on('pointerdown', (e) => this.onDown(e)); on('pointermove', (e) => this.onMove(e));
    on('pointerup', (e) => this.onUp(e)); on('pointercancel', (e) => this.onUp(e)); on('lostpointercapture', (e) => this.onUp(e));
    this.press = null;               // a finger that is down but holds nothing yet: { id, x, y }
    const rs = () => this.setView(this.viewName, 0.01);
    window.addEventListener('resize', rs); this.offs.push(() => window.removeEventListener('resize', rs));
    this.offs.push(() => cursor.setGrab(false));
  }
  // small scenery standing where she plays would poke up through the game: put it away
  clearStage() {
    const b = new T.Box3(), s = V(), w = THEMES.snow ? 6.4 : 11;
    this.meadow.updateMatrixWorld(true);
    for (const o of this.meadow.children) {
      b.setFromObject(o); if (b.isEmpty()) continue;
      b.getSize(s);
      if (Math.max(s.x, s.z) < 7 && b.max.x > -w && b.min.x < w && b.max.z > -4.6 && b.min.z < 8 && b.min.y < 1.5) o.visible = false;
    }
  }
  addMan(k, x) {
    const m = new Snowman({ k, level: this.level, x, z: LINE });
    this.root.add(m.g); this.men.push(m);
    m.claim = {}; m.item = {};       // what is just landing on him, which thing of hers he wears (by place)
    return m;
  }

  // ================================================================ the camera
  // roll: the whole row and the snow in front · dress: one snowman, close · all: everybody, for the family and the photo
  viewOf(name) {
    const tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2)), asp = camera.aspect;
    // Level 1 comes in as near as the work allows: his big balls, then his head, then the second one beside the first
    if (name === 'roll' && this.level === 0) {
      const [a] = this.men;
      return a.alive ? { pos: V(0, 3.9, 10.4), look: V(0, 1.75, 0) } : a.balls[1] ? { pos: V(-0.4, 3.75, 9.2), look: V(-0.4, 1.6, 0) } : { pos: V(-0.4, 3.5, 8.3), look: V(-0.4, 0.95, 0) };
    }
    if (name === 'roll') return this.level === 2 ? { pos: V(0, 4.1, 10.9), look: V(0, 1.35, 0) } : { pos: V(0, 4.1, 11.6), look: V(0, 2.0, 0) };     // (room for the hats under the words)
    if (name.startsWith('dress')) {
      const m = this.men[+name.slice(5)];
      const half = Math.hypot(8.0 - LINE, 1.4) * tan * asp;
      let x = m.g.position.x * 0.97;
      for (const q of this.men) {            // a neighbour is wholly in the picture or wholly out of it, never cut in half
        if (q === m || !q.balls[0]) continue;
        const a = q.g.position.x - 1.74 * q.k, b = q.g.position.x + 1.74 * q.k, L = x - half, R = x + half;
        if (a < L && b > L) x += a - L > L - b ? a - L : b - L; else if (a < R && b > R) x += b - R < R - a ? b - R : a - R;
      }
      return { pos: V(x, 3.5, 8.0), look: V(x, 2.12, LINE) };
    }
    const xs = this.men.map((m) => [m.g.position.x - m.R[0] - 0.75 * m.pk, m.g.position.x + m.R[0] + 0.75 * m.pk]);
    const a = Math.min(...xs.map((q) => q[0])), b = Math.max(...xs.map((q) => q[1]), this.level === 2 ? 4.65 : -9), mid = (a + b) / 2;
    const family = name === 'family';
    const d = Math.max((b - a) / (2 * tan * asp * (family ? 0.93 : 0.86)), (this.men[0].h + (family ? 1.15 : 0.7)) / (2 * tan * 0.8));
    return family ? { pos: V(mid, 3.6, LINE + d), look: V(mid, 1.95, LINE) } : { pos: V(mid, 3.2, LINE + d), look: V(mid, 2.25, LINE) };
  }
  setView(name, dur = 0.9) {
    this.viewName = name; this.viewT = this.clock || 0; this.viewDur = dur;
    const v = this.viewOf(name), low = Math.atan2(v.pos.y - v.look.y, v.pos.z - v.look.z) + T.MathUtils.degToRad(camera.fov * 0.49);
    this.edge = { y: v.pos.y, z: v.pos.z, sin: Math.sin(low), cos: Math.cos(low) };     // the bottom edge of the picture (frontOf)
    return this.glideCamera(v.pos, v.look, dur);
  }

  viewGone() { return ((this.clock || 0) - this.viewT) / this.viewDur; }      // how far the camera has turned (1 = it is there)
  // is a ball of radius r at p wholly in the picture just now?
  whole(p, r) { const q = project(p), k = screenRadius(p, r); return q.x > k && q.x < innerWidth - k && q.y > k && q.y < innerHeight - k; }

  // ================================================================ the rounds
  startRound(r) {
    this.payoffP = null;
    if (this.level === 0) {
      const m = this.men[r / 3 | 0], q = r % 3;
      if (q === 0) this.steps = [{ do: 'roll', m, i: 0 }, { do: 'roll', m, i: 1 }];
      else if (q === 1) this.steps = [{ do: 'roll', m, i: 2 }, { do: 'dress', m, things: FACE }];
      else this.steps = [{ do: 'dress', m, things: this.plan[r / 3 | 0].things }];
    } else if (this.level === 1) {
      const m = this.men[r / 2 | 0];
      this.steps = r % 2 === 0 ? [{ do: 'stack', m }] : [{ do: 'dress', m, things: [['armL'], ...FACE, ['armR']] }, { do: 'dress', m, things: this.plan[r / 2 | 0].things }];
    } else this.steps = [[{ do: 'heads' }], ...['eye', 'nose', 'scarf', 'hat'].map((kind) => [{ do: 'family', kind }])][r];
    this.nextStep();
  }
  nextStep() {
    const s = this.step = this.steps.shift();
    this.sel = null; this.idle = 0; this.ladder = 0;
    this.stepT = performance.now();
    if (s.do === 'roll') {
      this.setView('roll');
      if (!this.balls.length) this.layStarter(s.m);
      this.ask(s.i === 0 ? 'Roll the snowball!' : s.i === 1 ? 'Roll another one!' : 'Now roll his head!');
      this.teach('roll');
    } else if (s.do === 'stack') {
      this.setView('roll');
      if (!this.balls.length) this.layBalls(s.m);
      this.askStack();
      this.teach('stack');
    } else if (s.do === 'heads') {
      this.askFamily(); this.teach('stack');
    } else if (s.do === 'dress') {
      this.setView('dress' + this.men.indexOf(s.m));
      const face = s.things.some((t) => t[0] === 'nose');
      if (face) this.pipBeside(s.m);
      this.bringSled(s.m.g.position.x, s.things.map(([key, look, tint]) => ({ key, look, tint, k: 1 })), face ? 1 : 1.18);
      this.ask(face ? 'Put on his face!' : 'Now dress him up!');
      this.teach('dress');
    } else {
      this.setView('family');
      const n = s.kind === 'eye' ? [0, 1, 2, 0, 1, 2] : shuffle([0, 1, 2]);
      const look = { hat: 2, scarf: 1 }[s.kind], tint = { hat: [BLUE, PURPLE, YELLOW], scarf: [RED, ORANGE, GREEN] }[s.kind];
      this.bringSled(-0.1, n.map((i, j) => ({ key: s.kind === 'eye' ? (j < 3 ? 'eyeL' : 'eyeR') : s.kind, look, tint: tint && tint[i], k: FAMILY[i][1], own: i, any: s.kind === 'eye' })), 1.25);
      this.askFamily(); this.teach('dress');
    }
  }
  async stepDone(line = '') {
    if (this.steps.length) { this.nextStep(); return; }
    const s = this.step;
    this.step = null;
    for (const b of this.bubbles) b.show(false);
    this.endTime = performance.now();
    if (s.do === 'dress' || s.do === 'family') this.sledAway();
    // the finished work is what she looks at; whoever is awake keeps answering her finger all the while
    this.success(s.m ? s.m.slot(1) : V(0, 2, LINE), line, { still: 0.15 });
  }
  async afterSuccess() {
    if (this.round < this.totalRounds) this.tracks.soften(1.4);
  }
  // He is finished and lifts his hat: meanwhile the camera draws back to the snow, and the next snowballs come up there
  async nextMan() {
    await this.s.wait(0.3);
    if (this.round >= this.totalRounds || this.balls.length) return;
    this.setView('roll');
    if (this.level === 0) this.layStarter(this.men[1]);
    else this.layBalls(this.men[this.round / 2]);
  }
  // Pip strolls into the gap beside the snowman she is about to dress (round behind the one in the way): there he is in
  // the picture, whole, and no shadow falls across his face
  pipBeside(m) {
    if (m === this.men[0]) return;
    const o = this.pip, a = o.position.clone(), x = m.g.position.x - (this.level ? 1.78 : 1.97), z = -2.2, r0 = o.rotation.y, far = Math.min(1, Math.abs(x - a.x) / 2), S = (k) => k * k * (3 - 2 * k);
    this.s.anim(0.9 + 0.9 * far, (_, k) => {
      const e = S(k);
      o.position.set(a.x + (x - a.x) * e, 0, a.z + (z - a.z) * e - Math.sin(e * Math.PI) * far);
      o.rotation.y = r0 + 1.1 * far * Math.sign(x - a.x) * S(Math.min(1, k / 0.18)) * (1 - S(clamp((k - 0.8) / 0.2, 0, 1)));
    });
  }
  ask(line) { this.line = line; this.say(line); }
  promptText() { return this.line || ''; }
  askStack() { const n = this.step.m.next(); this.ask(['Big one first!', 'Now the middle one!', 'Now the small one!'][n]); }
  familyKind() { return this.step.do === 'heads' ? 'head' : this.step.kind; }
  familyNext() { const k = this.familyKind(); return this.men.findIndex((m) => (k === 'head' ? !m.balls[2] : m.wants(k))); }
  askFamily() {
    const k = this.familyKind();
    if (k === 'eye') { this.ask('Give them all eyes!'); return; }
    const i = this.familyNext();
    if (i >= 0) this.ask(`${SIZE[i]} ${k} for ${FAMILY[i][0]}!`);
  }

  // ================================================================ snowballs
  newBall(r, x, z, now) {
    const b = { o: makeBall(this.level), r, home: V(x, r * SINK, z), grown: false, state: 'rest', v: V(), roll: 0, wob: 0, rise: now ? 1 : 0, seen: !!now, wait: now ? 0 : 0.08 * this.balls.length };
    b.o.position.copy(b.home); b.o.scale.setScalar(now ? r : 0.001);
    b.o.quaternion.setFromEuler(new T.Euler(Math.random() * 6, Math.random() * 6, 0));
    this.root.add(b.o); this.balls.push(b);
    if (now) this.hollow(b);
    return b;
  }
  // It swells up out of the snow, pushing crumbs aside, once the camera shows its place whole. Only then can she touch it.
  comeUp(b, dt) {
    if (b.wait !== null) {
      const g = this.viewGone();
      if (g < 0.5 || (g < 1.2 && !this.whole(b.home, b.r)) || (b.wait -= dt) > 0) return;
      b.wait = null;
      this.puffs.burst(b.home.x, 0.05, b.home.z, 7, { ring: b.r * 0.8, size: 0.06, speed: 0.7, up: 1.2 });
      const put = (e) => { b.o.scale.setScalar(Math.max(0.001, b.r * e)); if (b.state === 'rest') b.o.position.y = b.r * SINK * e; };      // (it stands on the snow all the while)
      this.s.anim(0.38, (e) => { b.rise = Math.min(0.999, e); put(e); }, Ease.back).then(() => { b.rise = 1; put(1); });
    }
    if (b.rise > 0.4 && (this.viewGone() >= 1 || this.whole(b.home, b.r))) b.seen = true;
  }
  // a ball that lies there has a hollow in the snow round it: it is grounded, and stands out white on blue
  hollow(b) { const p = b.o.position; this.tracks.press(p.x, p.z, p.x, p.z, b.r * 0.82); }
  // Level 1: one ball at a time, in the middle of the snow, right in front of her
  layStarter(m, now) { this.newBall(START_R, m === this.men[0] ? 0.55 : -0.15, m === this.men[0] ? 2.5 : 2.9, now); }
  // Level 2: three finished balls in front of the row, clear of the place where he will stand. The big one never lies in
  // front of a snowman she has finished: it would hide him
  layBalls(m, now) {
    const x = m.g.position.x, R = m.R;
    let at;
    if (Math.abs(x) < 1) at = Math.random() < 0.5 ? [2.75, -1.95, -3.45] : [2.75, -3.3, -1.75];
    else if (x > 0) at = Math.random() < 0.5 ? [-1.2, 0.95, -3.15] : [-1.2, -3.35, 0.75];      // (the big one in the gap between the other two)
    else {
      const order = shuffle([0, 1, 2]), w = R.reduce((a, r) => a + 2 * r, 0) + 0.7;
      let c = 1.15 - w / 2; at = [];
      for (const i of order) { at[i] = c + R[i]; c += 2 * R[i] + 0.35; }
    }
    R.forEach((r, i) => { const b = this.newBall(r, at[i], 2.2, now); b.i = i; b.grown = true; });
  }
  layHeads(now) {
    const xs = shuffle([-2.1, 0.1, 2.2]);
    this.men.forEach((m, j) => { const b = this.newBall(m.R[2], xs[j], 1.9, now); b.own = j; b.i = 2; b.grown = true; });
  }
  // put a ball somewhere: it turns by the way it went, and presses the snow if it lies on it
  moveBall(b, p) {
    const o = b.o, dx = p.x - o.position.x, dz = p.z - o.position.z, d = Math.hypot(dx, dz);
    const ground = p.y < b.r * SINK + 0.02 && o.position.y < b.r * SINK + 0.05;
    if (d > 1e-5) {
      _ax.set(dz / d, 0, -dx / d);
      o.quaternion.premultiply(_q.setFromAxisAngle(_ax, (d / b.r) * (ground ? 1 : 0.7)));
      if (ground) {
        this.tracks.press(o.position.x, o.position.z, p.x, p.z, b.r * 0.55);
        b.roll += d;
        if (b.roll > 0.42 + 0.2 * b.r) { b.roll = 0; snd.roll(b.speed || 3, b.r); this.puffs.burst(p.x - dx / d * b.r * 0.5, 0.06, p.z + b.r * 0.35, 2, { ring: b.r * 0.5, size: 0.045 + 0.03 * b.r, speed: 0.7, up: 1.1 }); }
      }
    }
    o.position.copy(p);
    return ground ? d : 0;
  }
  // the size it should grow to: whatever he needs next
  goalR() { const s = this.step; return s && s.do === 'roll' ? s.m.R[s.i] : 0; }
  grow(b, d) {
    if (b.grown || d <= 0 || !this.step || this.step.do !== 'roll') return;
    const to = this.goalR();
    b.r = Math.min(to, b.r + (d * (to - START_R)) / ROLL[this.step.i]);
    b.o.scale.setScalar(b.r);
    if (b.r < to - 1e-4) return;
    b.grown = true; b.i = this.step.i;
    this.idle = 0; this.ladder = 0;
    snd.ready();
    b.pulse = 0;
    if (this.hold && this.hold.b === b) this.hold.fresh = true;     // from now on she can lift it: no jump on the way
    this.ask(this.step.i === 0 ? 'Put it here!' : 'Put it on top!');
    this.teach('stack');
  }

  // ---------------------------------------------------------------- where a ball is, for a finger at (x, y)
  ray(x, y) {
    const t = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
    _d.set(((x / innerWidth) * 2 - 1) * t * camera.aspect, (1 - (y / innerHeight) * 2) * t, -1).applyQuaternion(camera.quaternion).normalize();
    return _d;
  }
  // how far left and right a ball may go and still be wholly in the picture
  halfW(z, r, y = r) { _a.set(0, y, z).applyMatrix4(camera.matrixWorldInverse); return Math.max(0.5, -_a.z * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect - r * 1.2); }
  onGround(b, x, y, out) {
    const d = this.ray(x, y), h = b.r * SINK, back = this.men.some((m) => m.balls[0]) ? LINE : BACK, o = camera.position;
    let t = d.y < -0.02 ? (h - o.y) / d.y : 1e3;
    t = Math.min(t, (back - o.z) / d.z);
    out.copy(d).multiplyScalar(t).add(o); out.y = h;
    return this.keepIn(b, out);
  }
  // how near a ball may come and still show whole above the bottom edge of the picture
  frontOf(b) { const e = this.edge; return e.z - (b.r + (e.y - b.r * SINK) * e.cos) / e.sin; }
  keepIn(b, p) {
    p.z = clamp(p.z, BACK, this.frontOf(b));
    // round the front of whoever stands there
    for (const m of this.men) {
      if (!m.balls[0]) continue;
      const need = 2 * Math.sqrt(m.R[0] * b.r) + 0.05, dx = p.x - m.g.position.x;
      if (Math.abs(dx) < need) p.z = Math.max(p.z, LINE + Math.sqrt(need * need - dx * dx));
    }
    const w = this.halfW(p.z, b.r);
    p.x = clamp(p.x, camera.position.x - w, camera.position.x + w);
    return p;
  }
  // A ball in the air, too: never nearer than the front edge of the snow, never past the sides
  inView(b, p) {
    p.z = Math.min(p.z, this.frontOf(b));
    const w = this.halfW(p.z, b.r, p.y);
    p.x = clamp(p.x, camera.position.x - w, camera.position.x + w);
    return p;
  }
  // A finished ball: along her line of sight as far as it goes, until it meets the snow, the row's own upright plane, or
  // one of the snowmen's balls. So it is always under her finger, and it climbs over what it touches.
  inHand(b, x, y, out, dt = 0) {
    const mx = screenRadius(b.o.position, b.r) * 1.02;
    x = clamp(x, mx, innerWidth - mx); y = clamp(y, mx * 0.6, innerHeight - mx * 0.8);
    const d = this.ray(x, y), o = camera.position, h = b.r * SINK;
    const floor = d.y < -0.01 ? (h - o.y) / d.y : 1e3;
    let t = Math.min((LINE - o.z) / d.z, floor);
    for (const m of this.men) for (let i = 0; i < 3; i++) {
      if (!m.balls[i]) continue;
      m.slot(i, _c); _c.sub(o);
      const R = m.R[i] + b.r * 0.985, p = _c.dot(d), q = _c.lengthSq() - p * p;
      if (q < R * R) t = Math.min(t, p - Math.sqrt(R * R - q));
    }
    for (const n of this.balls) {        // and over the other snowballs lying about
      if (n === b || !(n.state === 'rest' || n.going)) continue;
      _c.subVectors(n.o.position, o);
      const R = n.r + b.r * 0.985, p = _c.dot(d), q = _c.lengthSq() - p * p;
      if (q < R * R) t = Math.min(t, p - Math.sqrt(R * R - q));
    }
    const H = this.hold;
    if (H && H.b === b) {                 // nearer at once (never into anything), farther gently, so its size doesn't pop
      H.t = H.t === undefined ? t : Math.min(floor, H.t + (t - H.t) * (1 - Math.exp(-dt / (t < H.t ? 0.022 : 0.07))));
      t = H.t;
    }
    out.copy(d).multiplyScalar(t).add(o);
    if (out.y < h) out.y = h;
    return out;
  }

  // ================================================================ her finger
  playing() { return !this.dead && !!this.step && !this.busy; }
  canTouch() { return this.playing() && (this.hold || (this.step.do === 'roll' || this.step.do === 'stack' || this.step.do === 'heads' ? this.balls.some((b) => b.seen && (b.state === 'rest' || b.loose)) : this.items.some((i) => i.ready && i.state === 'rest'))); }
  // what a touch at (x, y) would pick up
  grabAt(x, y) {
    if (!this.playing()) return null;
    const near = Math.min(innerWidth, innerHeight), S = this.step;
    let best = null, bd = 1;
    const list = S.do === 'roll' || S.do === 'stack' || S.do === 'heads' ? this.balls : this.items;
    for (const q of list) {
      if ((q.state !== 'rest' && !q.loose) || q.seen === false || q.ready === false) continue;
      const c = q.o.getWorldPosition(_a), r = q.key ? screenRadius(c, q.size) + near * 0.045 : screenRadius(c, q.r) + near * (S.do === 'roll' ? 0.09 : 0.05);
      const p = project(q.key ? q.centre(_a) : c), d = Math.hypot(p.x - x, p.y - y) / Math.max(r, near * 0.085);
      if (d < bd) { bd = d; best = q; }
    }
    // something she tapped before follows her next touch (tap the hat, tap his head)
    if (!best && this.sel && this.sel.state === 'rest') best = this.sel;
    return best;
  }

  onDown(e) {
    if (this.hold || this.ghost || (e.width || 0) > 70 || (e.height || 0) > 70) return;
    // (nothing under her finger yet: if it slides onto something, or something comes up there, she has it)
    this.press = this.down(e.clientX, e.clientY, e.pointerId) ? null : { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  late() { const q = this.press; if (q && !this.hold && !this.ghost && this.grabAt(q.x, q.y) && this.down(q.x, q.y, q.id)) this.press = null; }
  onMove(e) {
    if (e.buttons || e.pointerType === 'mouse') { this.ptr.x = e.clientX; this.ptr.y = e.clientY; this.ptr.t = this.clock || 0; }
    if (this.press && this.press.id === e.pointerId) {
      if (e.pointerType === 'mouse' && !e.buttons) this.press = null; else { this.press.x = e.clientX; this.press.y = e.clientY; this.late(); }
    }
    const H = this.hold;
    if (!H) { if (e.pointerType === 'mouse') cursor.setOver(!!this.grabAt(e.clientX, e.clientY)); return; }
    if (e.pointerId !== H.id) return;
    const all = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    if (all.length > 1 && H.b && !H.b.grown) for (const q of all) this.move(q.clientX, q.clientY); // (a fast curve keeps its shape in the snow)
    this.move(e.clientX, e.clientY);
  }
  onUp(e) { if (this.press && e.pointerId === this.press.id) this.press = null; if (this.hold && e.pointerId === this.hold.id) this.up(e.type === 'pointercancel' || e.type === 'lostpointercapture'); }

  down(x, y, id = 1) {
    const q = this.grabAt(x, y);
    this.ptr.x = x; this.ptr.y = y; this.ptr.t = this.clock || 0;
    if (!q) return false;
    this.idle = 0; this.ladder = 0; this.clearHints();
    for (const o of [...this.balls, ...this.items]) if (o !== q) { if (o.trying) o.trying(); else if (o.state === 'busy') o.hurry = true; }     // whatever doesn't fit makes room at once
    const H = this.hold = { id, x, y, x0: x, y0: y, t0: performance.now(), moved: false, q };
    cursor.setGrab(true);
    if (q.key) {
      H.i = q; q.state = 'held'; this.sel = null;
      snd.lift();
      q.grabFrom(this.root);
      H.off = V().copy(q.o.position).sub(this.partAt(q, x, y, _p)); H.tau = H.off.length() > 1.2 ? 0.13 : 0.06;
      this.markSpots(q);
    } else {
      H.b = q; q.state = 'held'; q.v.set(0, 0, 0); q.speed = 0; q.tok = null; q.loose = q.going = false;
      const P = q.grown ? this.inHand(q, x, y, _p) : this.onGround(q, x, y, _p);
      H.off = V().copy(q.o.position).sub(P); H.tau = STUCK_TAU;
      if (q.grown) { snd.lift(); this.markSlots(); }
    }
    return true;
  }
  move(x, y) {
    const H = this.hold;
    if (Math.hypot(x - H.x0, y - H.y0) > 10) H.moved = true;
    H.x = x; H.y = y;
    this.follow(0);
  }
  follow(dt) {
    const H = this.hold;
    if (H.i) { this.followPart(H, dt); return; }
    const b = H.b;
    if (H.fresh) {                 // it has just grown big enough: carry on from exactly where it is
      H.fresh = false; H.t = undefined;
      this.inHand(b, H.x, H.y, _p); H.off.copy(b.o.position).sub(_p); H.tau = 0.09;
      this.markSlots();
    }
    if (dt) closeIn(H.off, dt, H.tau);
    if (b.grown) this.inHand(b, H.x, H.y, _p, dt); else this.onGround(b, H.x, H.y, _p);
    _p.add(H.off);
    if (b.grown) { if (_p.y < b.r * SINK) _p.y = b.r * SINK; this.pushOut(b, _p); if (this.inView(b, _w.copy(_p)).distanceTo(_p) > 0.005) { _p.copy(_w); this.over(b, _p); } } else this.keepIn(b, _p);
    const was = _w.copy(b.o.position), d = this.moveBall(b, _p);
    H.gone = (H.gone || 0) + d;
    if (H.moved) this.grow(b, d);        // (her rolling makes it grow, not a tap)
    if (dt) {
      _w.subVectors(b.o.position, H.last || was).divideScalar(dt); H.last = (H.last || V()).copy(b.o.position);
      b.v.lerp(_w, Math.min(1, dt * 14)); b.speed = b.v.length();
    }
  }
  // out of any ball it has slid into (only ever a hair)
  pushOut(b, p) {
    for (const m of this.men) for (let i = 0; i < 3; i++) {
      if (!m.balls[i]) continue;
      m.slot(i, _c); const R = m.R[i] + b.r * 0.985; _c.subVectors(p, _c); const d = _c.length();
      if (d < R && d > 1e-4) p.addScaledVector(_c, (R - d) / d);
    }
    this.clear(b, p);
  }
  clear(b, p) {
    for (const n of this.balls) {
      if (n === b || !(n.state === 'rest' || n.going)) continue;
      const R = n.r + b.r * 0.985; _c.subVectors(p, n.o.position); const d = _c.length();
      if (d < R && d > 1e-4) p.addScaledVector(_c, (R - d) / d);
    }
    if (p.y < b.r * SINK) p.y = b.r * SINK;
  }
  // up and over any snowball on the way (rolling round it, as on a bump)
  over(b, p) {
    for (const n of this.balls) {
      if (n === b || n.state !== 'rest') continue;
      const q = n.o.position, R = n.r + b.r, h = R * R - (p.x - q.x) ** 2 - (p.z - q.z) ** 2;
      if (h > 0) p.y = Math.max(p.y, q.y + Math.sqrt(h));
    }
  }
  // other snowballs in the way are nudged along, rolling
  shove(b) {
    for (const o of this.balls) {
      if (o === b || o.state !== 'rest') continue;
      const need = 2 * Math.sqrt(o.r * b.r) + 0.01;
      let dx = o.o.position.x - b.o.position.x, dz = o.o.position.z - b.o.position.z, d = Math.hypot(dx, dz);
      if (d >= need) continue;
      if (d < 1e-3) { dx = 1; dz = 0; d = 1; }
      for (let n = 0; n < 6; n++) {        // against the edge of the picture it slips round
        const a = (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 0.55, c = Math.cos(a), s = Math.sin(a);
        _g.set(b.o.position.x + (dx * c - dz * s) / d * need, o.r * SINK, b.o.position.z + (dx * s + dz * c) / d * need);
        const x = _g.x, z = _g.z; this.keepIn(o, _g);
        if (Math.hypot(x - _g.x, z - _g.z) < 0.02 || n === 5) break;
      }
      _c.subVectors(_g, o.o.position); const far = _c.length();
      if (far > 0.2) _g.copy(o.o.position).addScaledVector(_c, 0.2 / far);        // (it slips aside, it doesn't jump)
      o.speed = 2; this.moveBall(o, _g);
      o.v.set(dx / d, 0, dz / d).multiplyScalar(Math.min(1.6, (b.speed || 0) * 0.3));
    }
  }

  up(cancel = false) {
    const H = this.hold;
    this.hold = null; cursor.setGrab(false);
    this.idle = 0;
    if (H.i) { this.dropPart(H, cancel); return; }
    const b = H.b;
    b.state = 'rest';
    if (b.grown) { this.dropBall(b, H); return; }
    if (H.moved) { b.v.clampLength(0, 4.5); b.v.y = 0; } else b.v.set(0, 0, 0);
  }

  // ---------------------------------------------------------------- a finished ball let go
  slots() {            // the places it could go: [snowman, which ball]
    const S = this.step;
    if (S.do === 'heads') return this.men.filter((m) => !m.balls[2] && this.free(m)).map((m) => [m, 2]);
    return S.m && S.m.next() >= 0 && this.free(S.m) ? [[S.m, S.m.next()]] : [];
  }
  free(m) { const c = m.claim.ball; return !c || !!c.trying; }
  markSlots() {
    this.slots().forEach(([m, i], j) => this.bubbles[j].show(true, m.slot(i, _a), m.R[i] * 0.99));
  }
  hideMarks() { for (const b of this.bubbles) b.show(false); }
  dropBall(b, H) {
    let to = null, bd = 1;
    const pos = project(b.o.position);
    for (const [m, i] of this.slots()) {
      const c = m.slot(i, _a), p = project(c), r = Math.max(screenRadius(c, m.R[i]) * 1.35, Math.min(innerWidth, innerHeight) * 0.17);
      const d = Math.min(Math.hypot(p.x - H.x, p.y - H.y), Math.hypot(p.x - pos.x, p.y - pos.y)) / r;
      if (d < bd) { bd = d; to = [m, i]; }
      // resting anywhere on the pile counts too
      else if (i > 0 && !to && Math.abs(b.o.position.x - m.g.position.x) < m.R[i - 1] + b.r * 0.6 && b.o.position.y > m.R[0] * 1.3) to = [m, i];
    }
    if (to) { this.sitBall(b, to[0], to[1]); return; }
    if (b.o.position.y > b.r * SINK + 0.05) this.fallBall(b);
    else if (H.moved) { b.v.clampLength(0, 3); b.v.y = 0; } else b.v.set(0, 0, 0);
    if (this.step.do !== 'roll') this.hideMarks();
  }
  async sitBall(b, m, i) {
    const right = this.step.do === 'heads' ? b.own === this.men.indexOf(m) : b.i === i;
    b.state = 'busy'; b.v.set(0, 0, 0);          // (the swing of her hand is used up: it must not roll on later)
    if (m.claim.ball) m.claim.ball.trying();
    m.claim.ball = b;
    const from = b.o.position.clone(), q0 = b.o.quaternion.clone(), to = m.slot(i, V());
    // a ball that is too big or too small sits on top, not in his place
    if (!right && i > 0) { m.slot(i - 1, _c); const lo = m.R[i - 1]; to.y = _c.y + Math.sqrt(Math.max(0.01, (lo + b.r) ** 2 * 0.86)); }
    if (!right && i === 0) to.y = b.r * SINK;
    const up = Math.max(0, 0.3 - (from.y - to.y)) * (i ? 1 : 0.2), dur = clamp(0.2 + from.distanceTo(to) * 0.07, 0.22, 0.42);
    const Q = right ? _qi : q0;
    this.hideMarks();
    // a snowball lying where he is going to stand rolls back to where it came from
    if (!i) for (const o of this.balls) if (o !== b && o.state === 'rest' && Math.hypot(o.o.position.x - to.x, o.o.position.z - to.z) < 2 * Math.sqrt(o.r * b.r) + 0.05) { o.state = 'busy'; o.v.set(0, 0, 0); this.goHome(o); }
    await this.s.anim(dur, (_, p) => {
      const e = p * p * (3 - 2 * p), f = p * p;
      b.o.position.set(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * f + Math.sin(p * Math.PI) * up, from.z + (to.z - from.z) * e);
      this.over(b, b.o.position);
      b.o.quaternion.slerpQuaternions(q0, Q, e);
    });
    snd.pomf(b.r);
    this.puffs.burst(to.x, i ? to.y - b.r * 0.75 : 0.06, to.z + b.r * 0.3, i ? 12 : 18, { ring: b.r * 0.75, size: 0.075, speed: 1.3, up: 1.3 });
    if (right) this.ballSits(b, m, i); else this.ballSaysNo(b, m, i);
  }
  ballSits(b, m, i) {
    this.balls.splice(this.balls.indexOf(b), 1);
    m.claim.ball = null; m.setBall(i, b.o);
    b.state = 'gone';
    m.bump(2.1);
    if (i > 0) m.nod[1] += 0.5;
    const S = this.step;
    if (S.do === 'heads') {
      if (this.familyNext() < 0) this.stepDone('Tall, middle, short!'); else this.askFamily();
      return;
    }
    if (S.do === 'roll') { if (i < 2) this.layStarter(m); this.stepDone(i === 0 ? '' : i === 1 ? 'He is getting taller!' : ''); return; }
    if (m.next() < 0) this.stepDone('Big, middle, small!');
    else { this.askStack(); this.errorlessOn = false; }
  }
  // the wrong one: it wobbles there, everyone can see it doesn't fit, and it rolls home
  async ballSaysNo(b, m, i) {
    const want = m.R[i];
    if (this.step.do === 'heads') this.wrong(b.r > want ? 'Too big!' : 'Too small!');
    else this.wrong(['Big one first!', 'The middle one!', 'The small one!'][i], true);
    m.bump(1.0);
    const p0 = b.o.position.clone(), q0 = b.o.quaternion.clone();
    sfx.nope();
    const off = new Promise((res) => { b.trying = res; }), sec = b.hurry ? 0.16 : 0.62; b.hurry = false;
    await Promise.race([off, this.s.anim(sec, (_, p) => {
      if (!b.trying) return;
      const a = Math.sin(p * Math.PI * 4) * 0.2 * (1 - p * 0.4);
      b.o.quaternion.copy(q0).premultiply(_q.setFromAxisAngle(_z, a)); b.o.position.x = p0.x - a * b.r * 0.55;
    })]);
    b.trying = null; if (m.claim.ball === b) m.claim.ball = null;
    await this.goHome(b);
  }
  // down onto the snow, along the lane between the snowmen and the other balls, and forward to where it lay
  async goHome(b) {
    const from = b.o.position.clone(), to = this.freeHome(b), h = b.r * SINK, high = from.y > h + 0.3, p = V(), S = (k) => k * k * (3 - 2 * k);
    const lane = Math.max(from.z, LINE + 1.3);
    const tok = b.tok = {};              // (she can catch it on its way: then her hand has it)
    b.going = b.loose = true;
    await this.s.anim(high ? 0.95 : 0.85, (_, k) => {
      if (b.tok !== tok) return;
      const ex = S(Math.min(1, k / 0.72)), ez = S(clamp((k - 0.4) / 0.6, 0, 1)), z = from.z + (lane - from.z) * S(Math.min(1, k / 0.3)), f = Math.min(1, k / 0.55);
      p.set(from.x + (to.x - from.x) * ex, high ? Math.max(h, from.y + (h - from.y) * f * f + Math.sin(f * Math.PI) * 0.3) : h, z + (to.z - z) * ez);
      this.pushOut(b, p); if (p.y < h) p.y = h;
      for (const o of this.balls) {
        if (o === b || (o.state !== 'rest' && o.state !== 'held')) continue;
        const dx = p.x - o.o.position.x, dz = p.z - o.o.position.z, dy = p.y - o.o.position.y, need = Math.sqrt(Math.max(0, (o.r + b.r) ** 2 - dy * dy)), d = Math.hypot(dx, dz);
        if (d < need && d > 1e-3) { p.x += dx / d * (need - d); p.z += dz / d * (need - d); }
      }
      b.speed = 3;
      this.moveBall(b, p);
    });
    if (b.tok !== tok) return;
    b.v.set(0, 0, 0); b.going = b.loose = false; b.state = 'rest'; b.hurry = false;
  }
  freeHome(b) {        // its old place, unless another ball has rolled there
    const p = b.home.clone(); p.y = b.r * SINK;
    for (let n = 0; n < 12; n++) {
      const o = this.balls.find((q) => q !== b && Math.hypot(q.o.position.x - p.x, q.o.position.z - p.z) < 2 * Math.sqrt(q.r * b.r));
      if (!o) break;
      p.x += (p.x >= o.o.position.x ? 0.4 : -0.4) * (n > 5 ? -1 : 1); this.keepIn(b, p);
    }
    return p;
  }
  async fallBall(b) {
    b.state = 'busy'; b.loose = true; b.v.set(0, 0, 0);
    const tok = b.tok = {}, p = b.o.position.clone(), to = this.keepIn(b, p.clone()); to.y = b.r * SINK;
    for (const o of this.balls) if (o !== b && o.state === 'rest') { const need = 2 * Math.sqrt(o.r * b.r); const d = to.x - o.o.position.x; if (Math.abs(d) < need && Math.abs(to.z - o.o.position.z) < need) {
      const side = d < 0 ? -need : need, x = o.o.position.x;        // (beside it, on the side where there is room in the picture)
      _g.copy(to); _g.x = x + side; this.keepIn(b, _g);
      to.x = Math.abs(_g.x - x - side) < 0.02 ? x + side : x - side;
    } }
    const from = p.clone();
    await this.s.anim(clamp(Math.sqrt((from.y - to.y) / 6), 0.14, 0.5), (_, k) => { if (b.tok !== tok) return; p.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k * k, from.z + (to.z - from.z) * k); this.over(b, p); this.moveBall(b, p); });
    if (b.tok !== tok) return;
    this.moveBall(b, to);
    snd.pomf(b.r * 0.8); this.puffs.burst(to.x, 0.05, to.z + b.r * 0.4, 9, { ring: b.r * 0.7, size: 0.06, speed: 1, up: 1.1 });
    b.loose = false; b.state = 'rest';
  }

  // ================================================================ the sledge and what lies on it
  bringSled(x, list, size) {
    this.sledAway();
    const g = new T.Group(), sled = makeSled(size), sh = blobShadow(1);
    sh.scale.set(1.75 * size, 0.62 * size, 1); g.add(sh); if (sled) g.add(sled);
    this.root.add(g);
    const S = { g, items: [] }, top = DECK * size, n = list.length;
    this.sleds.push(S);
    // widths, so that nothing on the deck touches its neighbour
    const wide = { eyeL: 0.36, eyeR: 0.36, nose: 0.75, armL: 0.72, armR: 0.72, scarf: 1.06, hat: 1.24 };
    const W = list.map((t) => wide[t.key] * (0.25 + 0.75 * t.k)), room = 3.3 * size, full = W.reduce((a, b) => a + b, 0) + 0.05 * (n - 1), tight = Math.min(1, room / full);
    for (let j = 0; j < n; j++) W[j] *= tight;
    const sum = W.reduce((a, b) => a + b, 0), gap = Math.min(0.42, (room - sum) / Math.max(1, n - 1));
    let c = -(sum + gap * (n - 1)) / 2;
    list.forEach((t, j) => {
      const it = this.newItem(t, S);
      it.lie(c + W[j] / 2, top, W[j], tight);
      c += W[j] + gap;
    });
    // it glides in along its runners from the left of the picture, front first
    const x0 = x - this.halfW(SLED_Z, 0) - 1.95 * size, puffs = this.puffs;
    g.position.set(x0, 0, SLED_Z);
    this.s.anim(0.8, (e, p) => {
      g.position.x = x0 + (x - x0) * e;
      for (const it of S.items) if (it.state === 'rest') it.o.rotation.z = it.rz - 0.1 * Math.sin(p * Math.PI) * (1 - p);
      if (p > 0.42) for (const it of S.items) it.ready = true;
      if (p < 0.6 && Math.random() < 0.3) puffs.burst(g.position.x + 1.6 * size, 0.05, SLED_Z + 0.4 * size, 1, { ring: 0.1, size: 0.05, speed: 0.5, up: 0.9 });
    }, (k) => 1 - (1 - k) ** 2).then(() => { for (const it of S.items) { it.ready = true; if (it.state === 'rest') it.o.rotation.z = it.rz; } });
    snd.roll(5, 0.6);
    this.items = S.items;
  }
  // The empty sledge goes on its way to the right, with whatever she didn't choose
  sledAway() {
    for (const S of this.sleds.splice(0)) {
      // (out of the picture, also out of the wider one the camera may be turning to)
      const v = this.viewOf('roll').pos, half = Math.hypot(v.z - SLED_Z, v.y) * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
      const x0 = S.g.position.x, far = Math.max(camera.position.x + this.halfW(SLED_Z, 0), v.x + half) + 3.2 - x0;
      this.s.anim(0.9, (e) => { S.g.position.x = x0 + far * e; }, (k) => k ** 1.6).then(() => { this.root.remove(S.g); });
    }
    this.items = [];
  }
  newItem({ key, look, tint, k, own, any }, S) {
    const o = makePart(key, { look, tint }), pk = (this.men[own ?? 0].R[2] / 0.5);
    const it = {
      key, o, own, any, state: 'rest', ready: false, pk, rz: 0, S,
      worn: pk * (key.startsWith('eye') ? 1.28 : 1),
      // how it lies on the deck (x = middle of its place there)
      lie(x, top, w, tight) {
        const s = pk * tight;
        if (key.startsWith('eye')) { it.s = s * 2.05; it.p = V(x, top + 0.083 * it.s, 0.2); it.r = [-0.15, 0, 0]; it.size = 0.16; }
        else if (key === 'nose') { it.s = s * 1.42; it.p = V(x - w * 0.36, top + 0.1 * it.s, 0.16); it.r = [0, Math.PI / 2 - 0.35, 0]; it.size = 0.34 * k + 0.1; it.mid = [0, 0, 0.24]; }
        else if (key.startsWith('arm')) { const d = key === 'armL' ? -1 : 1; it.s = s * 0.92; it.p = V(x - d * w * 0.42, top + 0.09, 0.1); it.r = [-0.62, 0, d * 0.34]; it.size = 0.46; it.mid = [d * 0.4, 0.2, 0]; }
        else if (key === 'scarf') { it.s = s * 0.9; it.p = V(x, top + 0.115 * it.s, 0.13); it.r = [0, 0, 0]; it.size = 0.5 * k + 0.08; it.mid = [0, -0.1, 0.3]; }
        else { it.s = s * 0.9; it.p = V(x, top + 0.012, 0.02); it.r = [0, 0, 0]; it.size = 0.52 * k + 0.08; it.mid = [0, 0.32, 0]; }
        it.rz = it.r[2];
        S.g.add(o); it.settle();
      },
      settle() { o.position.copy(it.p); o.rotation.set(...it.r); o.scale.setScalar(it.s); },
      centre(out) { const m = it.mid || [0, 0, 0]; return o.localToWorld(out.set(...m)); },
      grabFrom(root) {
        o.updateWorldMatrix(true, false);
        it.q0 = o.getWorldQuaternion(new T.Quaternion());
        root.attach(o); it.carry = 0;
      },
    };
    S.items.push(it);
    return it;
  }
  // Where a part is for a finger at (x, y): on a slope from the sledge up to his face, so it is under her finger all the
  // way and never passes through his tummy. It rides a little above the fingertip, so she can see it.
  partAt(it, x, y, out) {
    const s = Math.min(innerWidth, innerHeight), pad = s * 0.05;
    x = clamp(x, pad, innerWidth - pad); y = clamp(y - s * 0.045, pad, innerHeight - pad);
    const d = this.ray(x, y), o = camera.position;
    // the plane through (y 0.55, z SLED_Z + 0.25) and (y 3.4, z LINE + 1.05), level in x
    const y0 = 0.55, z0 = SLED_Z + 0.3, ty = 2.85, tz = LINE + 1.05 - z0, ny = -tz, nz = ty;
    const t = ((y0 - o.y) * ny + (z0 - o.z) * nz) / (d.y * ny + d.z * nz);
    out.copy(d).multiplyScalar(t).add(o);
    const m = it.mid || [0, 0, 0];
    out.x -= m[0] * it.worn; out.y -= m[1] * it.worn;
    return out;
  }
  followPart(H, dt) {
    const it = H.i, o = it.o;
    if (dt) { closeIn(H.off, dt, H.tau); it.carry = Math.min(1, it.carry + dt / 0.18); }
    this.partAt(it, H.x, H.y, _p).add(H.off);
    if (dt) { const vx = (_p.x - (H.px ?? _p.x)) / dt; H.px = _p.x; H.lean = (H.lean || 0) + (clamp(-vx * 0.035, -0.3, 0.3) - (H.lean || 0)) * Math.min(1, dt * 9); }
    o.position.copy(_p);
    // upright and at its true size in her hand, leaning a touch into the move
    const near = this.nearestMan(it, H.x), e = it.carry * it.carry * (3 - 2 * it.carry);
    const a = near.place(it.key);
    _qb.setFromEuler(_e.set(...a.r));
    o.quaternion.slerpQuaternions(it.q0, _qb, e).premultiply(_q.setFromAxisAngle(_z, H.lean || 0));
    o.scale.setScalar(it.s + (it.worn * (it.key.startsWith('eye') ? 1.25 : 1.04) - it.s) * e);
  }
  nearestMan(it, x) {
    if (this.step?.m) return this.step.m;
    let best = this.men[0], bd = 1e9;
    for (const m of this.men) { const d = Math.abs(project(_g.copy(m.g.position)).x - x); if (d < bd) { bd = d; best = m; } }
    return best;
  }
  // which of his places this part would take: an eye goes to the empty eye nearest her finger
  keyFor(it, m, x) {
    if (!it.key.startsWith('eye')) return this.takes(m, it.key) ? it.key : null;
    const open = ['eyeL', 'eyeR'].filter((k) => this.takes(m, k));
    if (open.length < 2) return open[0] || null;
    return x < project(m.slot(2, _g)).x ? 'eyeL' : 'eyeR';
  }
  // he takes it if that place is empty and nothing is just landing there. A scarf or hat he already wears is swapped for
  // the one she brings (the old one goes back to the sledge), until he is finished
  takes(m, key) { const c = m.claim[key]; return (!c || c.trying) && (m.wants(key) || (this.step?.do === 'dress' && !!m.item[key])); }
  markSpots(it) {
    const list = this.step.m ? [this.step.m] : this.men;
    let j = 0;
    const r = { eyeL: 0.13, eyeR: 0.13, nose: 0.14, armL: 0.15, armR: 0.15, scarf: 0.3, hat: 0.36 }[it.key];
    for (const m of list) {
      const k = it.key.startsWith('eye') ? (m.wants('eyeL') ? 'eyeL' : 'eyeR') : it.key;
      if (!this.takes(m, k) || j > 2) continue;
      if (this.errorlessOn && it.own !== undefined && !it.any && this.men.indexOf(m) !== it.own) continue;
      m.spot(k, _a); if (k === 'hat') _a.y += 0.12 * m.pk; if (k === 'scarf') _a.z += 0.36 * m.pk;
      this.bubbles[j++].show(true, _a, r * m.pk);
    }
  }
  dropPart(H, cancel) {
    const it = H.i, far = Math.min(innerWidth, innerHeight);
    this.hideMarks();
    if (!H.moved && !cancel && H.off.length() < 0.9) {      // a tap: it hops, and waits for her to show where
      this.sel = it; it.state = 'busy';
      this.markSpots(it); this.s.wait(3).then(() => { if (this.sel === it && !this.hold) this.hideMarks(); });
      this.backToSled(it, 0.45, 0.5); return;
    }
    const m = this.nearestMan(it, H.x), key = this.keyFor(it, m, H.x);
    let ok = false;
    if (key) {
      const sp = project(m.spot(key, _a)), top = project(_a.copy(m.g.position).setY(m.top + 0.5 * m.pk)), foot = project(_a.copy(m.g.position).setY(0.7 * m.k)), cx = project(m.slot(0, _a));
      const w = screenRadius(m.slot(0, _a), m.R[0]);
      ok = Math.hypot(sp.x - H.x, sp.y - H.y) < Math.max(far * 0.17, screenRadius(m.spot(key, _a), 0.8 * m.pk))     // near its place
        || (Math.abs(H.x - cx.x) < w * 1.15 && H.y > top.y - far * 0.06 && H.y < foot.y);                               // or anywhere on him
    }
    if (!ok || cancel) { it.state = 'busy'; this.backToSled(it); return; }
    this.giveTo(it, m, key);
  }
  async giveTo(it, m, key) {
    it.state = 'busy';
    const before = m.claim[key]; if (before) before.trying();        // the one he was trying on goes home at once
    m.claim[key] = it;
    const right = it.own === undefined || it.any || this.men.indexOf(m) === it.own;
    const o = it.o, p0 = o.position.clone(), q0 = o.quaternion.clone(), s0 = o.scale.x, p = V(), q = new T.Quaternion();
    const drop = key === 'hat' ? 0.35 : 0, s1 = right ? m.place(key).s : it.worn;
    const fits = right ? 0 : it.pk / m.pk;                     // > 1 too big, < 1 too small
    const land = () => {
      m.pose(key, p, q);
      if (fits && key === 'hat') p.y += fits > 1 ? -0.34 * m.pk * Math.min(1, fits - 1) - 0.1 * m.pk : 0.13 * m.pk;     // over his eyes / perched on top
      if (fits && key === 'scarf') p.y += fits > 1 ? -0.16 * m.pk : 0.02;
    };
    await this.s.anim(clamp(0.16 + p0.distanceTo(m.spot(key, _a)) * 0.07, 0.18, 0.34), (_, k) => {
      land();
      const e = k * k * (3 - 2 * k);
      o.position.lerpVectors(p0, p, e); o.position.y += Math.sin(e * Math.PI) * drop * 0.5;
      o.quaternion.slerpQuaternions(q0, q, e); o.scale.setScalar(s0 + (s1 - s0) * e);
    });
    snd.pat();
    if (right) {
      m.claim[key] = null;
      const old = m.item[key];
      if (old) { this.items.push(old); old.state = 'busy'; this.backToSled(old, 0.55, 0.5); }
      m.fit(key, o); m.item[key] = it; it.state = 'gone';
      if (this.items.includes(it)) this.items.splice(this.items.indexOf(it), 1);
      this.puffs.burst(o.getWorldPosition(_a).x, _a.y, _a.z + 0.1, 4, { ring: 0.08, size: 0.035, speed: 0.6, up: 0.7 });
      m.bump(key === 'hat' ? 1.3 : 0.8); if (key.startsWith('arm')) m.bend[1] += key === 'armL' ? 0.5 : -0.5; else m.nod[1] += 0.5;
      this.errorlessOn = false;
      this.partOn(it, m, key);
      return;
    }
    // it doesn't fit, and she can see it; a small shake of the head, and it goes back to the sledge
    this.wrong(fits > 1 ? 'Too big!' : 'Too small!');
    m.shake(); m.bump(fits > 1 ? 1.2 : 0.4); m.feel('surprise', this.s, 0.9); sfx.nope();
    const off = new Promise((res) => { it.trying = res; }), sec = it.hurry ? 0.25 : 0.85; it.hurry = false;
    await Promise.race([off, this.s.anim(sec, () => { if (!it.trying) return; land(); o.position.copy(p); o.quaternion.copy(q); })]);
    it.trying = null; if (m.claim[key] === it) m.claim[key] = null;
    m.feel('joy', this.s, 0.8);
    await this.backToSled(it, 0.55, 0.7);
  }
  async backToSled(it, dur = 0.42, arc = 0.35) {
    const o = it.o, S = it.S;
    S.g.attach(o);
    const p0 = o.position.clone(), q0 = o.quaternion.clone(), s0 = o.scale.x;
    _qb.setFromEuler(_e.set(...it.r)); const q1 = _qb.clone();
    await this.s.anim(dur, (_, k) => {
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      o.position.lerpVectors(p0, it.p, e); o.position.y += Math.sin(k * Math.PI) * arc; o.position.z += Math.sin(k * Math.PI) * arc * 0.5;
      o.quaternion.slerpQuaternions(q0, q1, e); o.scale.setScalar(s0 + (it.s - s0) * e);
    });
    it.settle(); it.state = 'rest'; it.hurry = false; snd.lift();
    if (this.dressed && !this.hold) this.dressed();
  }
  partOn(it, m, key) {
    const S = this.step;
    this.dressed = null;
    if (!S) return;
    if (m.hasFace() && !m.alive) { this.payoffP = Promise.race([m.wake(this.s), this.s.wait(0.6)]); }     // (he goes on laughing while the next things arrive)
    else if (m.alive) { if (key === 'hat') m.feel('joy', this.s, 1); else m.tickle(this.s); }
    if (S.do === 'dress') {
      const more = S.things.some(([k]) => m.wants(k));
      if (more) return;
      if (!S.things.some(([k]) => k === 'nose')) {
        const done = () => { this.dressed = null; this.payoffP = this.showOffNew(m); this.stepDone(''); this.nextMan(); };
        if (this.hold || Object.values(m.claim).some(Boolean)) this.dressed = done; else done();       // (she is still holding the other hat: wait for her)
      } else this.s.wait(this.steps.length ? 0.7 : 0).then(() => this.stepDone('Hello!'));
      return;
    }
    const left = this.men.some((q) => (S.kind === 'eye' ? q.wants('eyeL') || q.wants('eyeR') : q.wants(S.kind)));
    if (left) { if (S.kind !== 'eye') this.askFamily(); return; }
    const line = { eye: 'They can see!', nose: 'Hello, family!', scarf: 'Nice and warm!', hat: 'Daddy is tall. Baby is short!' }[S.kind];
    if (S.kind === 'hat') this.payoffP = Promise.all(this.men.map((q, i) => this.s.wait(0.25 + i * 0.16).then(() => this.showOffNew(q))));
    this.stepDone(line);
  }
  // dressed: he lifts his hat to her and waves
  async showOffNew(m) {
    m.feel('joy', this.s, 1.6); m.liftHat();
    await this.s.wait(0.35); m.copy(1); m.copy(0, 0.12);
    await this.s.wait(0.65);
  }

  // ================================================================ not that one (never a failure)
  wrong(line, speak = false) {
    this.cur.wrong++; this.cur.miss = (this.cur.miss || 0) + 1;
    this.say(line, { voice: speak });
    if (this.cur.miss >= 2) { this.cur.miss = 0; this.errorlessOn = true; this.s.wait(0.9).then(() => { if (this.playing()) this.glowRight(); }); }
  }
  want() {              // the next right thing: { q: ball or part, to: world point, m, key }
    const S = this.step;
    if (!S) return null;
    if (S.do === 'roll') { const b = this.balls[0]; return b && { q: b, to: b.grown ? S.m.slot(S.i, V()) : null, m: S.m }; }
    if (S.do === 'stack') { const i = S.m.next(), b = this.balls.find((q) => q.i === i); return b && { q: b, to: S.m.slot(i, V()), m: S.m }; }
    if (S.do === 'heads') { const j = this.familyNext(), b = this.balls.find((q) => q.own === j); return b && { q: b, to: this.men[j].slot(2, V()), m: this.men[j] }; }
    const list = this.items.filter((i) => i.state === 'rest' && i.ready);
    if (S.do === 'dress') { const it = list.find((i) => S.m.wants(i.key) || (i.key.startsWith('eye') && (S.m.wants('eyeL') || S.m.wants('eyeR')))); if (!it) return null; const key = S.m.wants(it.key) ? it.key : S.m.wants('eyeL') ? 'eyeL' : 'eyeR'; return { q: it, m: S.m, key, to: S.m.spot(key, V()) }; }
    if (S.kind === 'eye') { const m = this.men.find((q) => q.wants('eyeL') || q.wants('eyeR')), it = list[0]; if (!m || !it) return null; const key = m.wants('eyeL') ? 'eyeL' : 'eyeR'; return { q: it, m, key, to: m.spot(key, V()) }; }
    const j = this.familyNext(), it = list.find((i) => i.own === j);
    return it ? { q: it, m: this.men[j], key: S.kind, to: this.men[j].spot(S.kind, V()) } : null;
  }
  glowRight() { this.clearHints(); const w = this.want(); if (w) this.addHalo(w.q.o, w.q.key ? 0.62 : w.q.r * 1.55); }
  makeErrorless() { this.glowRight(); }

  // ================================================================ showing how (only ever the hand)
  teach(what) {
    if (this.taught.has(what)) return;
    this.taught.add(what);
    this.demoing = true;
    const st = this.step;
    this.s.wait(what === 'dress' ? 0.8 : 0.35).then(() => {
      if (this.hold || this.step !== st || !this.playing()) { this.demoing = false; return; }
      this.playDemo();
    });
  }
  demoL3() { this.showHint(false); }
  showHint() {
    const w = this.want();
    if (!w) return;
    const a = w.q.key ? w.q.centre(V()) : w.q.o.position.clone();
    if (w.to) { fx.ghostPath([a, a.clone().lerp(w.to, 0.5), w.to], { mode: 'drag', maxDur: 2.4 }); if (!w.q.key) this.markSlots(); return; }
    const s = a.x > 0 ? -1 : 1, y = 0.3;
    fx.ghostPath([a, V(a.x + s * 2.6, y, 2.6), V(a.x + s * 3.4, y, 1.2), V(a.x + s * 0.7, y, 1.5)], { mode: 'drag', maxDur: 2.5 });
  }
  nudge(step) {
    const w = this.want();
    if (!w) return;
    if (w.q.key) { const it = w.q; this.s.anim(0.55, (_, p) => { if (it.state === 'rest') it.o.position.y = it.p.y + Math.sin(p * Math.PI) * 0.22; }).then(() => { if (it.state === 'rest') it.o.position.y = it.p.y; }); }
    else w.q.wob = 1;
    if (step >= 2) { const stop = fx.halo(w.q.o, w.q.key ? 0.62 : w.q.r * 1.5); this.stopHints.push(stop); this.s.wait(3).then(stop); }
  }

  // ================================================================ his answers: he does what she does
  pokeAt(x, y) {
    if (this.dead) return false;
    if (this.grabAt(x, y)) return true;                       // (her finger is picking something up: that is the answer)
    let hit = null, bd = 1;
    for (const m of this.men) {
      if (!m.balls[0]) continue;
      const n = m.balls.filter(Boolean).length;
      for (let i = 0; i < n; i++) {
        const c = m.slot(i, _a), p = project(c), r = screenRadius(c, m.R[i] * (i === 2 && m.parts.hat ? 1.35 : 1.12));
        const d = Math.hypot(p.x - x, p.y - y) / r;
        if (d < bd) { bd = d; hit = [m, i, x < p.x ? 0 : 1]; }
      }
    }
    if (hit) {
      const [m, i, side] = hit;
      if (i === 2 && m.parts.hat && y < project(m.slot(2, _a)).y) { m.liftHat(); m.feel('joy', this.s, 0.9); snd.pat(); }
      else if (i === 1 && Math.abs(x - project(m.slot(1, _a)).x) < screenRadius(_a, m.R[1] * 0.45)) { m.tickle(this.s); snd.pat(); }
      else { if (i === 2) { m.nod[1] += 2.2; m.feel('joy', this.s, 0.9); } m.bump(1.2); snd.pat(); }
      m.copy(side);
      this.men.forEach((q, j) => { if (q !== m && q.alive) q.copy(side, 0.14 + 0.1 * Math.abs(j - this.men.indexOf(m))); });   // the others join in, a moment later
      return true;
    }
    if (super.pokeAt(x, y)) return true;
    let any = this.pokeSnow(x, y);
    for (const m of this.men) if (m.alive) { m.copy(x < project(m.slot(1, _a)).x ? 0 : 1); any = true; }
    return any;
  }

  // The snow under her finger gives, and the ball she could roll wobbles: "here I am". It stays where it is.
  pokeSnow(x, y) {
    const d = this.ray(x, y), o = camera.position;
    if (d.y > -0.02) return false;
    const t = -o.y / d.y, px = o.x + d.x * t, pz = o.z + d.z * t;
    if (pz < BACK - 1 || pz > 6) return false;
    this.tracks.press(px, pz, px, pz, 0.15); this.puffs.burst(px, 0.04, pz, 4, { ring: 0.12, size: 0.045, speed: 0.6, up: 1.1 });
    snd.pat();
    const w = this.playing() && !this.hold && this.want();
    if (w && w.q.r && w.q.state === 'rest' && !(w.q.wob > 0)) { w.q.wob = 1; w.q.pulse = 0; }
    return true;
  }

  // ================================================================ every frame
  update(dt, t) {
    this.clock = t;
    if (this.press) this.late();
    if (this.hold) { this.idle = 0; this.follow(dt); }
    const still = this.viewGone() > 1.1, soft = this.tracks.filling();
    for (const b of this.balls) {
      if (!b.seen) this.comeUp(b, dt);
      if (b.state !== 'rest' || b.rise < 1) continue;
      if (soft) this.hollow(b);
      if (b.v.lengthSq() > 0.004) {    // let go while moving: it rolls on a little
        _p.copy(b.o.position).addScaledVector(b.v, dt); _p.y = b.r * SINK;
        const x = _p.x, z = _p.z; this.keepIn(b, _p);
        if (Math.abs(x - _p.x) > 1e-4) b.v.x = 0; if (Math.abs(z - _p.z) > 1e-4) b.v.z = 0;
        b.speed = b.v.length();
        const d = this.moveBall(b, _p); this.grow(b, d); this.shove(b);
        b.v.multiplyScalar(Math.exp(-dt / 0.28));
      } else if (still && b.seen) {    // it may never lie half out of the picture (a smaller window, a push from its neighbour)
        const q = b.o.position; this.keepIn(b, _p.copy(q)); _p.y = q.y;
        if (_p.distanceTo(q) > 0.01) { _p.lerpVectors(q, _p, 1 - Math.exp(-dt / 0.12)); b.speed = 2; this.moveBall(b, _p); }
        else { b.speed = 0; this.shove(b); }          // (and never half inside its neighbour)
      }
      if (b.wob > 0) { const k = b.wob; b.wob = Math.max(0, k - dt / 0.8); b.o.quaternion.premultiply(_q.setFromAxisAngle(_z, (Math.sin((1 - b.wob) * 12.56) - Math.sin((1 - k) * 12.56)) * 0.16)); }
    }
    for (const b of this.balls) if (b.pulse !== undefined && b.pulse < 1) { b.pulse += dt / 0.45; const k = Math.sin(Math.min(1, b.pulse) * Math.PI); b.o.scale.setScalar(b.r * (1 + 0.05 * k)); }
    // the bubble answers when her ball comes near it
    const near = this.hold && this.hold.b ? clamp(1.6 - this.hold.b.o.position.distanceTo(this.bubbles[0].mesh.position) / 1.4, 0, 1) : 0;
    for (const b of this.bubbles) b.update(dt, t, near);
    this.tracks.update(dt); this.puffs.update(dt);
    // whoever is awake follows her finger
    const fresh = t - this.ptr.t < 3;
    for (const m of this.men) {
      const x = fresh && m.alive ? clamp((this.ptr.x - project(m.slot(1, _a)).x) / (innerWidth * 0.42), -1, 1) : 0;
      m.update(dt, t, x);
    }
  }

  // ================================================================ the ending: everybody together, just as she made them
  onFinale() { this.step = null; this.hold = null; this.hideMarks(); this.sledAway(); this.men.forEach((m, i) => this.s.wait(0.9 + i * 0.18).then(() => { m.feel('joy', this.s, 1.4); m.copy(1); m.copy(0, 0.1); })); }
  creationView() { return { ...this.viewOf('all'), dur: 0.9 }; }
  creationObjects() { return this.men.map((m) => m.g); }
  async admire() {       // (the snowmen answer pokes themselves: pokeAt above)
    this.pokeables = [];
    const list = this.creationObjects; this.creationObjects = () => [];
    await super.admire();
    this.creationObjects = list;
  }

  // ================================================================ autoplay: a virtual finger through the same code
  drag(pts, sec) {
    this.ghost = true;
    const n = pts.length - 1;
    this.down(pts[0].x, pts[0].y, 'auto');
    if (!this.hold) { this.ghost = false; return Promise.resolve(); }
    return this.s.anim(sec, (_, p) => {
      if (!this.hold) return;
      const f = Math.min(n - 1e-6, p * n), i = f | 0, k = f - i;
      this.move(pts[i].x + (pts[i + 1].x - pts[i].x) * k, pts[i].y + (pts[i + 1].y - pts[i].y) * k);
    }).then(() => { if (this.hold) this.up(); this.ghost = false; });
  }
  autoStep(wrongFirst) {
    if (this.ghost || this.hold || !this.canTouch() || this.items.some((i) => i.state === 'busy')) return;
    const w = this.want();
    if (!w || w.q.state !== 'rest') return;
    const at = (v) => project(v), from = at(w.q.key ? w.q.centre(V()) : w.q.o.position);
    if (!w.to) {
      const H = innerHeight, W = innerWidth, y = [0.86, 0.72, 0.8];
      const s = from.x > W / 2 ? -1 : 1, c = W / 2;
      this.drag([from, { x: c + s * W * 0.28, y: H * y[0] }, { x: c + s * W * 0.3, y: H * y[1] }, { x: c - s * W * 0.28, y: H * y[1] }, { x: c - s * W * 0.3, y: H * y[2] }], 1.5);
      return;
    }
    let to = at(w.to), start = from;
    if (wrongFirst) {
      const bad = (w.q.key ? this.items : this.balls).find((q) => q !== w.q && q.state === 'rest' && (q.own !== undefined && !q.any ? q.own !== w.q.own : q.i !== w.q.i));
      if (bad) start = at(bad.key ? bad.centre(V()) : bad.o.position);
    }
    if (w.q.key) to = { x: to.x, y: to.y + Math.min(innerWidth, innerHeight) * 0.045 };
    this.drag([start, { x: (start.x + to.x) / 2, y: Math.min(start.y, to.y) + Math.abs(start.y - to.y) * 0.35 }, to, to], 0.75);
  }
}
// the gap between a thing and her finger closes quickly, but never so fast that it would seem to jump
function closeIn(off, dt, tau) { const d = off.length(); if (d > 1e-6) off.multiplyScalar(Math.max(Math.exp(-dt / tau), 1 - (18 * dt) / d, 0)); }
const _a = V(), _c = V(), _d = V(), _p = V(), _g = V(), _w = V(), _ax = V(), _z = V(0, 0, 1);
const _q = new T.Quaternion(), _qb = new T.Quaternion(), _qi = new T.Quaternion(), _e = new T.Euler();
