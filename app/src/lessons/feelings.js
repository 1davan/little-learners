// Lesson 4 — Feelings. Topic mt_LhkP_KKIRS "Naming basic emotions".
// A short story shows Pip feeling something, and at that moment the feeling is named ("Pip is sad.").
// The child finds a friend whose face shows the same feeling ("Find a sad friend!"). The friend walks over and
// hops up beside Pip, and then SHE does the comforting: press and hold Pip for a hug (sad, scared: his face
// goes sad, calm, happy under her finger), press and hold for a big breath (angry: they puff up, let go and
// they breathe out), or tap Pip for a happy dance (happy). Then the story gets put right (a new balloon, the
// tower rebuilt…) and the friend goes to sit beside the hill, where it stays for the level (the finale's crowd).
// A friend found before the story is over: the comforting starts all the same, and the story finishes round it.
// Each level has its own stage and story set: L1 a picnic hill, L2 a toy table, L3 a tree stump in the garden.
// Falling, tumbling and bouncing props use real physics; tapping a loose prop makes it hop.
import * as T from '../three.js';
import { Lesson, shuffle } from '../engine/lesson.js';
import { makeAnimal, setFace, hop, poke } from '../engine/actors.js';
import { input } from '../engine/input.js';
import { sfx } from '../engine/audio.js';
import { fx } from '../engine/fx.js';
import { Ease } from '../engine/tween.js';
import { physics } from '../engine/physics.js';
import { project, screenRadius } from '../engine/stage.js';
import { STORIES } from './feelings-stories.js';
import { TOP, makeStage, stagePhysics, makeBasket, groundY } from './feelings-props.js';
import { frame, calmBackdrop } from './view-tools.js';
import { fitBoxes } from './fit-view.js';
import { touchDist, besideSpin } from './touch.js';

// Per level: the stage Pip stands on, the friends who visit, and one round per row:
// [Pip's feeling, the other friends' feelings, the story that makes Pip feel it].
const PLANS = [
  {
    stage: 'picnic', kinds: ['bear', 'bunny', 'cat', 'hedgehog'],
    rounds: [
      ['happy', ['sad'], 'giftDrop'],
      ['sad', ['happy'], 'iceDrop'],
      ['angry', ['happy'], 'cupTower'],
      ['sad', ['angry'], 'balloonAway'],
      ['scared', ['happy', 'sad'], 'thunder'],
      ['happy', ['angry', 'scared'], 'cupcake'],
    ],
  },
  {
    stage: 'toytable', kinds: ['frog', 'cat', 'pig', 'bunny'],
    rounds: [
      ['sad', ['happy'], 'ballRoll'],
      ['angry', ['sad'], 'blockTower'],
      ['scared', ['happy', 'angry'], 'jackBox'],
      ['happy', ['sad', 'angry'], 'ballsBurst'],
      ['angry', ['scared', 'happy'], 'frogTakes'],
      ['scared', ['sad', 'angry'], 'spider'],
    ],
  },
  {
    stage: 'stump', kinds: ['hedgehog', 'sheep', 'bear', 'bunny'],
    rounds: [
      ['sad', ['happy', 'scared'], 'petals'],
      ['angry', ['sad', 'happy'], 'acorns'],
      ['scared', ['sad', 'angry'], 'mole'],
      ['happy', ['scared', 'sad'], 'butterfly'],
      ['angry', ['scared', 'happy'], 'potTower'],
      ['scared', ['angry', 'sad'], 'bee'],
    ],
  },
];

const KIND_NAME = { bear: 'Bear', bunny: 'Bunny', cat: 'Kitty', frog: 'Froggy', hedgehog: 'Hedgehog', pig: 'Piggy', sheep: 'Sheep' };
const SAY_FEEL = { happy: 'happy', sad: 'sad', angry: 'angry', scared: 'scared' };
const A = (e) => (e === 'angry' ? 'an' : 'a');
const FACE_ICON = { happy: '😊', sad: '😢', angry: '😠', scared: '😨' };
// her comforting gesture per feeling, and the instruction (voiced)
const GESTURE = { sad: 'hug', scared: 'hug', angry: 'breath', happy: 'tap' };
const GESTURE_LINE = { hug: 'Give Pip a hug!', breath: 'Big breath with Pip!', tap: 'Tap Pip! Happy dance!' };
const SOUND = { happy: 'giggle', sad: 'aww', angry: 'grr', scared: 'gasp' };
const STAGE_C = new T.Vector3(0, 0, -3.2);
const PIP_POS = new T.Vector3(0, TOP, -3.2);
const HEAD_S = 1.22; // bigger heads → bigger, easier-to-read faces
// where the chosen friend stands on the stage (Pip's left; the story props are on his right), and where it steps up
// from (the stage's front foot)
const ON_STAGE = { picnic: [-2.4, 1.0], toytable: [-1.9, 0.2], stump: [-2.2, 0.5] }; // (picnic: clear of the basket)
const SWAY = 0.55; // how far the friend sways in the happy dance
const FOOT_Z = { picnic: 2.5, toytable: -0.6, stump: 0.9 };
// where a friend lands when it hops down (at the front left of the stage, clear of every seat)
const DOWN = { picnic: [-5.4, -1.0], toytable: [-5.0, -2.6], stump: [-5.0, -2.6] };
// The friends who stayed each have a place of their own, further back, where they show past the friends to choose from
// (on the hill's grassy shoulders, behind the table's legs, either side of the stump). In this order the ones who walk
// round the back come first, so nobody ever has to pass through somebody who is sitting.
const SEATS = {
  picnic: [[8.6, -5.4], [6.5, -6.9], [4.2, -5.3], [-8.6, -5.4], [-6.5, -6.9]],
  toytable: [[8.9, -7.6], [2.5, -8.4], [-2.5, -8.4], [-9.1, -7.0], [-7.0, -9.2]],
  stump: [[8.9, -7.6], [5.1, -9.2], [-9.1, -7.0], [-4.9, -9.4], [-7.0, -9.4]],
};
// the finale: they all walk into one row in front of the stage, facing the child
const ROW_Z = 2.6;
const CAM_WIDE = [[0, 4.7, 13.2], [0, 2.6, 0]];
const CAM_STORY = [[0, 4.3, 9.6], [0, 3.1, -1.5]]; // Pip and the story big while it plays and while she comforts
const CAM_STORY_HAT = [[0, 4.8, 10.2], [0, 3.55, -1.5]]; // (his winter hat clear of the caption, even when he hops)

export default class FeelingsLesson extends Lesson {
  build() {
    const L = this.level;
    this.lv = PLANS[L];
    this.plan = this.lv.rounds;
    const stage = (this.stage = makeStage(this.lv.stage, STAGE_C));
    this.root.add(stage);
    stagePhysics(this.lv.stage, STAGE_C);
    // Pip's body is solid for the story props: rain, a flying lid or a ball bounce off him, never pass through
    physics.box(new T.Vector3(PIP_POS.x, TOP + 1.2, PIP_POS.z), new T.Vector3(2.28, 2.4, 1.1));
    if (this.lv.stage === 'stump') {
      // a basket on the grass (a real physics container: acorns can be thrown in)
      const b = makeBasket(0xd9a066, 0.75, 0.6);
      this.basketPos = new T.Vector3(3.4, 0, -0.4);
      b.position.copy(this.basketPos);
      this.root.add(b);
      // a tight cup of static boxes (physics.container's walls leave gaps): floor on the straw bed, walls at the rim
      const bp = this.basketPos, bed = b.userData.bed ?? 0.1, r = 0.62, n = 12, seg = (2 * Math.PI * (r + 0.1)) / n;
      physics.box(new T.Vector3(bp.x, bed - 0.1, bp.z), new T.Vector3(r * 2, 0.2, r * 2));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        physics.box(new T.Vector3(bp.x + Math.sin(a) * (r + 0.1), 0.45, bp.z + Math.cos(a) * (r + 0.1)), new T.Vector3(seg * 1.15, 0.9, 0.2), a);
      }
    }
    this.pip.position.copy(PIP_POS);
    this.pip.rotation.y = 0;
    this.pip.scale.setScalar(1.2);
    this.pip.userData.baseScale = 1.2;
    this.friends = [];
    this.dynProps = [];
    this.props = new T.Group();
    this.root.add(this.props);
    this.kindTurn = Math.floor(Math.random() * this.lv.kinds.length);
    this.stayed = []; // friends who comforted Pip and stay beside the stage
    this.shown = {};  // which comforting gestures have had their slow hand demo
    // a higher camera looks down over the friends in front, so nobody ever hides Pip's face or the hug payoff
    frame(...CAM_WIDE[0], ...CAM_WIDE[1]);
    // (no snowman / pumpkins at the near flanks: they were cut by the frame edge or hid behind a friend)
    calmBackdrop(this.meadow, { hide: (o) => Math.abs(o.position.x) > 6 && o.position.z > -9 });
    this.offs.push(this.listenPip());
  }

  // the height of the stage's top under a friend's feet (the highest point under its footprint), never below TOP
  standY(x, z) {
    if (!this.stage) return TOP;
    this.stage.updateMatrixWorld(true);
    const rc = new T.Raycaster(), dn = new T.Vector3(0, -1, 0);
    let y = TOP;
    for (const [dx, dz] of [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]]) {
      rc.set(new T.Vector3(x + dx, TOP + 2, z + dz), dn);
      const h = rc.intersectObject(this.stage, true).find((q) => q.object.material?.side !== T.BackSide && q.point.y < TOP + 0.5);
      if (h) y = Math.max(y, h.point.y);
    }
    return y;
  }
  groundY(x, z) { return groundY(this.lv.stage, STAGE_C, x, z); }
  // An unhurried walk along a smooth curve through the given [x, z] points, feet on the grass, looking where it goes.
  // front: it turns to the child over its last steps.
  async stroll(a, pts, speed = 3, front = false) {
    const curve = new T.CatmullRomCurve3([a.position.clone().setY(0), ...pts.map(([x, z]) => new T.Vector3(x, 0, z))], false, 'centripetal');
    const len = curve.getLength(), p = new T.Vector3(), d = new T.Vector3(), yaw0 = a.rotation.y;
    const dur = Math.max(0.5, len / speed + 0.35), r = Math.min(0.5, 0.35 / dur), g = 2 * r * (1 - r); // sets off and stops gently, an even walk between
    await this.s.anim(dur, (_, q) => {
      const e = q < r ? (q * q) / g : q > 1 - r ? 1 - ((1 - q) ** 2) / g : (q - r / 2) / (1 - r);
      curve.getPointAt(e, p); curve.getTangentAt(Math.min(0.999, e), d);
      a.position.set(p.x, this.groundY(p.x, p.z), p.z);
      const to = Math.atan2(d.x, d.z), k = Math.min(1, (q * dur) / 0.3);
      a.rotation.y = k < 1 ? yaw0 + Math.atan2(Math.sin(to - yaw0), Math.cos(to - yaw0)) * k : to;
      if (front) { const left = (1 - q) * dur; if (left < 0.5) a.rotation.y = Math.atan2(Math.sin(a.rotation.y), Math.cos(a.rotation.y)) * Ease.inOut(Math.max(0, left - 0.1) / 0.4); }
    });
    a.rotation.y = Math.atan2(Math.sin(a.rotation.y), Math.cos(a.rotation.y));
  }
  // stuck child: the friend who feels the same as Pip hops
  nudgeTarget() { return this.busy ? null : this.friends.find((f) => f.userData.feeling === this.emo) || null; }

  // ---- story context helpers (used by feelings-stories.js) ----
  // simulate a prop with physics and make it hop when tapped
  dyn(obj, opts) {
    physics.add(obj, opts);
    if (!this.dynProps.includes(obj)) this.dynProps.push(obj);
  }
  get P() { return PIP_POS; }

  // A tap that hits nothing else: loose physics props hop, then characters giggle (base class).
  // While she comforts Pip, a touch on Pip (or the friend) belongs to the comforting, not to a poke.
  pokeAt(x, y) {
    if (this.dead) return false;
    if (this.comforting && this.hitPip(x, y)) return true;
    const wp = new T.Vector3();
    let best = null, bd = Infinity;
    for (const o of this.dynProps) {
      if (!o.parent || !o.visible || !physics.has(o)) continue;
      o.getWorldPosition(wp);
      const c = project(wp);
      const r = Math.max(screenRadius(wp, 0.6), Math.min(innerWidth, innerHeight) * 0.06);
      const d = Math.hypot(c.x - x, c.y - y) / r;
      if (d < 1 && d < bd) { bd = d; best = o; }
    }
    if (best) { physics.poke(best, 0.7); sfx.pop(); return true; }
    return super.pokeAt(x, y);
  }

  // last round's story props settle away (they are not something she made); the next story's grow in the free space
  async clearProps() {
    const n = this.props.children.length;
    for (const p of [...this.props.children]) {
      physics.remove(p);
      this.fadeAway(p, 0.32).then(() => this.props.remove(p));
    }
    this.dynProps = [];
    if (n) await this.wait(0.3);
  }

  async startRound(r) {
    this.busy = true;
    const [emo, others, storyId] = this.plan[r];
    this.emo = emo;
    // the friends who were not chosen walk off at the sides (the chosen one already sits by the stage)
    for (const f of this.friends) {
      if (f.userData.tap) input.remove(f.userData.tap);
      if (!this.stayed.includes(f)) this.walkOff(f);
    }
    this.friends = [];
    this.glideCamera(...CAM_WIDE, 0.6);
    // what rolled off the stage settles away before the new friends step in (they would stand on it)
    for (const o of this.dynProps) if (o.parent && !o.userData.back && o.position.y < TOP - 0.5) { physics.remove(o); this.fadeAway(o, 0.25); }

    // The story (one quick moment, about 1.5-2 s) plays WHILE the friends step in: she can tap a friend from the
    // start of the round (rule 0). At the story's peak Pip's face changes, the feeling is named, and the prompt
    // follows. A friend found early is fine: the comforting starts at once (tale.found) and the story plays on round it.
    // (the last round's story is still being put right while the new friends step in: it finishes first)
    const tale = this.tale = { emo, found: false, named: false }, prevFix = this.fixP;
    tale.felt = new Promise((ok) => { tale.peak = ok; }); // Pip has shown the feeling
    this.fixP = null;
    tale.done = (async () => { // → the function that puts the story right
      if (prevFix) await prevFix;
      if (this.dead) return null;
      await this.clearProps();
      if (!tale.found) {
        setFace(this.pip.userData.face, 'calm');
        this.pip.userData.head.rotation.x = 0;
        this.pip.position.copy(PIP_POS);
        this.pip.rotation.set(0, 0, 0);
      }
      const fix = await STORIES[storyId](Object.assign(Object.create(this), { tale }), PIP_POS);
      tale.peak();
      if (!this.dead && !tale.found) { this.nameFeeling(); if (!this.busy) this.cue(); }
      return fix;
    })();
    // (the one she chose may still be on its way up to Pip: the new left-hand friend lets it go first)
    const upP = this.upP || Promise.resolve();
    // friends appear, each showing a feeling — different animals every round
    const feelings = shuffle([emo, ...others]);
    const kinds = [];
    for (let i = 0; i < feelings.length; i++) kinds.push(this.lv.kinds[(this.kindTurn++) % this.lv.kinds.length]);
    const two = feelings.length === 2;
    // two friends stand either side of Pip's stage; with three, the middle one stands further forward and smaller,
    // so (seen from the raised camera) its head stays below the stage top and never covers Pip
    const xs = two ? [-3.7, 3.7] : [-3.9, 0, 3.9];
    const zs = two ? [2.3, 2.3] : [2.2, 3.3, 2.2];
    const ss = two ? [1.05, 1.05] : [1.0, 0.75, 1.0];
    feelings.forEach((f, i) => {
      const a = makeAnimal(kinds[i]);
      const S = ss[i];
      a.position.set(xs[i], 0, zs[i]);
      a.rotation.y = -xs[i] * 0.04;
      if (a.userData.head) a.userData.head.scale.multiplyScalar(HEAD_S);
      setFace(a.userData.face, f);
      a.userData.feeling = f;
      a.userData.label = KIND_NAME[kinds[i]] || 'Friend';
      a.userData.baseScale = S;
      this.root.add(a);
      this.friends.push(a);
      a.userData.tap = this.fitTap(a, S);
      a.userData.tap.enabled = false; // (opens as it steps in)
      a.scale.setScalar(0.001);
      // friends step in from just beside their place, one after another, growing smoothly (no overshoot)
      const x1 = xs[i];
      const x0 = x1 + (x1 < 0 ? -1.2 : x1 > 0 ? 1.2 : 0);
      const z0 = x1 === 0 ? zs[i] + 1.0 : zs[i];
      a.position.set(x0, 0, z0);
      this.s.wait(i * 0.25).then(() => (x1 < 0 ? upP : null)).then(() => {
        if (this.dead || !this.friends.includes(a)) return;
        a.userData.tap.enabled = !tale.found && (!this.errorlessOn || f === emo);
        const mine = () => this.chosen !== a && !a.userData.off; // (tapped while it steps in: it only finishes growing)
        this.s.anim(0.6, (e) => { a.scale.setScalar(Math.max(0.001, S * e)); if (mine()) { a.position.x = x0 + (x1 - x0) * e; a.position.z = z0 + (zs[i] - z0) * e; } }, Ease.out).then(() => {
          a.scale.setScalar(S);
          if (!mine()) return;
          a.position.set(x1, 0, zs[i]);
          // a static body where the friend stands, so a ball or lid that rolls off the stage bumps them, never passes through
          if (!this.dead && this.friends.includes(a) && !a.userData.col) a.userData.col = physics.box(new T.Vector3(x1, S, zs[i]), new T.Vector3(1.1 * S, 2 * S, 0.9 * S));
        });
      });
    });
    await this.wait(0.25 * (feelings.length - 1) + 0.35);
    this.busy = false; // taps open now; the prompt comes at the story's peak
  }

  nameFeeling() { if (!this.tale.named) { this.tale.named = true; this.say(`Pip is ${SAY_FEEL[this.emo]}.`); } }

  // Tap area = the friend's visible body at its final size.
  fitTap(a, S) {
    a.scale.setScalar(S);
    a.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(a);
    const c = box.getCenter(new T.Vector3()).sub(a.position), size = box.getSize(new T.Vector3());
    a.userData.hitC = c;
    return input.addTap(a, { radius: Math.max(size.x, size.y) / 2 * 0.85, offset: c, onTap: () => this.tapFriend(a) });
  }

  promptText() { return `Find ${A(this.emo)} ${SAY_FEEL[this.emo]} friend!`; }

  // a friend who is not needed any more walks off at its side: started once only (two walks at a time tugged it back and forth)
  walkOff(o, side = o.position.x < 0 ? -1 : 1, speed = 3) {
    if (o.userData.off) return;
    o.userData.off = true;
    if (o.userData.tap) o.userData.tap.enabled = false;
    if (o.userData.col) { physics.removeStatic(o.userData.col); o.userData.col = null; }
    this.walkTo(o, new T.Vector3(side * 11, 0, o.position.z), { speed, faceCamera: false }).then(() => { if (this.dead) return; this.root.remove(o); this.friends = this.friends.filter((x) => x !== o); });
  }

  async tapFriend(a) {
    if (this.busy || !this.friends.includes(a) || !a.userData.tap.enabled) return;
    const f = a.userData.feeling;
    sfx[SOUND[f]]();
    if (f !== this.emo) {
      hop(this.s, a, 0.4);
      fx.float(a.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 3.0, 0)), FACE_ICON[f], { size: 6 });
      this.redirect(`That one is ${SAY_FEEL[f]}. Find ${A(this.emo)} ${SAY_FEEL[this.emo]} friend!`);
      return;
    }
    for (const o of this.friends) if (o.userData.tap) o.userData.tap.enabled = false;
    if (a.userData.col) { physics.removeStatic(a.userData.col); a.userData.col = null; }
    // the others wave bye and walk off at the sides (so the close-up of the comforting has nobody in front)
    for (const o of this.friends) if (o !== a) {
      setFace(o.userData.face, 'happy');
      if (Math.abs(o.position.x) < 1) this.walkOff(o, a.position.x > 0 ? -1 : 1, 4.6); // (the middle one never crosses the chosen one's way, and keeps ahead of it)
      else this.walkOff(o);
    }
    this.chosen = a;
    const tale = this.tale;
    tale.found = true;
    if (!tale.named) { setFace(this.pip.userData.face, this.emo); this.nameFeeling(); }
    // it walks to the foot of the stage and hops up beside Pip (on his left: the story props are on his right)
    const st = this.lv.stage;
    const [ox, oz] = ON_STAGE[st];
    const to = new T.Vector3(PIP_POS.x + ox, TOP, PIP_POS.z + oz);
    to.x = Math.min(to.x, PIP_POS.x - this.roomFor(a, GESTURE[this.emo], to));
    to.y = this.standY(to.x, to.z); // on the stage's real top (the stump's rings stand a little proud of TOP)
    const foot = new T.Vector3(to.x, this.groundY(to.x, FOOT_Z[st]), FOOT_Z[st]);
    let gone;
    this.upP = new Promise((ok) => { gone = ok; });
    const ahead = this.friends.find((o) => o !== a && o.position.x < -2 && a.position.x < 2); // (the one on the left leaves first)
    const go = (async () => {
      while (!this.dead && ahead?.parent && ahead.position.x > to.x - 2.6) await this.wait(0.03);
      await this.walkTo(a, foot, { speed: 4.2, faceCamera: false });
      if (this.dead) return;
      a.position.y = this.groundY(a.position.x, a.position.z);
      const from = a.position.clone(), s0 = a.scale.x, yaw = Math.atan2(Math.sin(a.rotation.y), Math.cos(a.rotation.y));
      sfx.land();
      // up first, then over (it clears the stage's front slope instead of hopping through it)
      await this.s.anim(1.0, (_, p) => {
        const up = 1 - (1 - p) ** 2, over = Ease.inOut(p); // (a gentler take-off: no jump in speed)
        a.position.set(from.x + (to.x - from.x) * over, from.y + (to.y - from.y) * up + Math.sin(p * Math.PI) * 1.2, from.z + (to.z - from.z) * over);
        a.scale.setScalar(s0 + (1.0 - s0) * p);
        a.rotation.y = yaw + (0.6 - yaw) * Ease.inOut(Math.min(1, p * 2.4)); // (turned to Pip before it is beside him)
        if (p > 0.6) gone();
      });
      a.position.copy(to);
      a.userData.baseScale = 1.0;
    })();
    this.arriveP = go;
    // the comforting starts at once (it is on Pip, who is already there): the friend joins in when it arrives
    this.success(a.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 2, 0)), '', { payoff: Promise.race([tale.felt, this.wait(0.9)]), still: 0 });
  }

  // How far to Pip's left the friend stands, measured from both bodies in the widest pose of the gesture (puffed up,
  // spinning, leaning into the hug), so nothing ever goes through a face. a.userData.hugD: where a hug just touches.
  roomFor(a, kind, at) {
    const pip = this.pip, keep = [pip, a].map((o) => [o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]), PS = pip.userData.baseScale || 1.2;
    pip.position.copy(PIP_POS); a.position.copy(at);
    const pose = (sa, sy, lean) => { pip.rotation.set(0, 0, 0.12 * lean); pip.scale.set(PS * sa, PS * sy, PS * sa); a.rotation.set(0, 0.6, -0.15 * lean); a.scale.set(sa, sy, sa); };
    let d;
    if (kind === 'tap') { pose(1, 1, 0); d = Math.max(...[-SWAY, 0, SWAY].map((y) => { a.rotation.y = 0.6 + y; return besideSpin(a, pip, at.z - PIP_POS.z, 0.45) + 0.05; })); }
    else if (kind === 'breath') { pose(1.2, 1.2, 0); d = touchDist(a, pip) + 0.08; }
    else { pose(1.07, 1 / 1.07, 1); a.userData.hugD = touchDist(a, pip) + 0.04;
      pose(1, 1, 0); // (its head turns to look at him: an ear must not reach his cheek)
      d = Math.max(a.userData.hugD, ...[-0.35, 0, 0.35].map((y) => { a.rotation.y = 0.6 + y; return touchDist(a, pip) + 0.05; }));
    }
    for (const [o, p, q, s] of keep) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); o.updateMatrixWorld(true); }
    return d;
  }

  // Pip's reaction in this game IS the comforting moment (played from afterSuccess).
  celebrate() {}

  // ---- her comforting gesture ----
  // pointer listeners of our own: press and hold needs the down and the up (input only gives taps and drags)
  listenPip() {
    const cv = document.getElementById('c');
    const down = (e) => { const c = this.comforting; if (!c || c.auto || !this.hitPip(e.clientX, e.clientY)) return; c.idle = 0; this.comfortDown(); };
    const up = () => { const c = this.comforting; if (c && c.holding) this.comfortUp(); };
    cv.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => { cv.removeEventListener('pointerdown', down); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
  }
  hitPip(x, y) {
    const near = (o, h, r) => {
      const wp = o.getWorldPosition(new T.Vector3()); wp.y += h;
      const c = project(wp);
      const rr = Math.max(screenRadius(wp, r), Math.min(innerWidth, innerHeight) * 0.1);
      return Math.hypot(c.x - x, c.y - y) < rr;
    };
    return near(this.pip, 1.3 * this.pip.scale.y, 1.3) || (this.chosen && near(this.chosen, 1.0, 1.0));
  }
  // the slow hand demo of the gesture: a long press (hug, breath) or two taps (dance) on Pip
  comfortDemo(kind) {
    const h = this.pip.userData.head.getWorldPosition(new T.Vector3());
    h.y -= 0.35;
    if (kind === 'tap') fx.ghostPath([h], { mode: 'tap' });
    else fx.ghostPath([h, h, h], { mode: 'drag', maxDur: 2.6 }); // a press held for about 1.5 s
  }
  async comfort(a) {
    const kind = GESTURE[this.emo];
    const c = (this.comforting = { kind, a, prog: 0, puff: 0, holding: false, taps: 0, anim: false, idle: 0, said: 0, auto: false, ready: false, x0: a.position.x, ar: a.rotation.z, pr: this.pip.rotation.z });
    const done = new Promise((res) => { c.res = res; });
    (this.arriveP || Promise.resolve()).then(() => { c.x0 = a.position.x; c.ar = a.rotation.z; c.ready = true; });
    this.glideCamera(...(this.lv.stage === 'stump' ? CAM_STORY_HAT : CAM_STORY), 0.9);
    this.say(GESTURE_LINE[kind]);
    if (!this.shown[kind]) { this.shown[kind] = true; this.s.wait(0.6).then(() => { if (this.comforting === c && !c.holding && !c.taps) this.comfortDemo(kind); }); }
    this.endStep = () => this.autoComfort(); this.endWaiting = true; // (autoplay: tools/autoplay.js)
    await done;
    this.endWaiting = false;
    this.comforting = null;
    fx.clearHands();
  }
  comfortDown() {
    const c = this.comforting;
    fx.clearHands();
    if (c.kind === 'tap') { this.danceStep(); return; }
    c.holding = true;
    if (c.kind === 'hug') sfx.mmm();
  }
  comfortUp() {
    const c = this.comforting;
    c.holding = false;
    if (c.kind === 'breath' && c.puff > 0.45 && !c.anim) this.breatheOut();
  }
  // happy: each tap is one hop together, Pip twirling and the friend swaying (two twirls need more room than the stump
  // has); three and the dance is done
  async danceStep() {
    const c = this.comforting, pip = this.pip, a = c.a, s = this.s;
    if (c.anim) return;
    c.anim = true;
    if (c.taps === 0) sfx.giggle();
    const r0 = pip.rotation.y, a0 = a.rotation.y, withA = c.ready; // (the friend joins in once it has arrived)
    await Promise.all([
      s.anim(0.7, (e) => { pip.rotation.y = r0 + e * Math.PI * 2; if (withA) a.rotation.y = a0 + Math.sin(e * Math.PI * 2) * SWAY; }, Ease.inOut),
      hop(s, pip, 0.45, 0.7), withA ? hop(s, a, 0.45, 0.7) : null,
    ]);
    pip.rotation.y = r0; if (withA) a.rotation.y = a0;
    c.anim = false;
    if (++c.taps >= 3 && withA) this.comfortDone(); // (the last twirl is together)
  }
  // angry: let go after a big breath in -> they breathe out (whoosh), deflate and calm down
  async breatheOut() {
    const c = this.comforting, s = this.s, pip = this.pip, a = c.a, PS = pip.userData.baseScale || 1.2;
    c.anim = true;
    sfx.whoosh();
    const p0 = c.puff;
    setFace(pip.userData.face, 'calm'); setFace(a.userData.face, 'calm');
    await s.anim(1.0, (e) => { c.puff = p0 * (1 - e); }, Ease.inOut);
    c.puff = 0;
    pip.scale.setScalar(PS); if (c.ready) a.scale.setScalar(1);
    this.comfortDone();
  }
  comfortDone() {
    const c = this.comforting;
    if (!c || c.finished) return;
    c.finished = true;
    const pip = this.pip, a = c.a;
    setFace(pip.userData.face, 'happy'); setFace(a.userData.face, 'happy');
    pip.userData.head.rotation.x = 0;
    // they let go of the hug gently
    const ax = a.position.x, pr = pip.rotation.z, ar = a.rotation.z, withA = c.ready;
    this.s.anim(0.45, (e) => { pip.rotation.z = pr + (c.pr - pr) * e; if (withA) { a.position.x = ax + (c.x0 - ax) * e; a.rotation.z = ar + (c.ar - ar) * e; } }, Ease.inOut)
      .then(() => { pip.scale.setScalar(pip.userData.baseScale || 1.2); if (withA) a.scale.setScalar(1); c.res(); });
  }
  // the gesture played by the test tools (tools/autoplay.js, through endStep); never by the game itself
  async autoComfort() {
    const c = this.comforting;
    if (!c || c.auto || c.finished) return;
    c.auto = true;
    fx.clearHands();
    if (c.kind === 'tap') { while (this.comforting === c && !c.finished && !this.dead) { if (!c.anim) this.danceStep(); await this.wait(0.1); } return; }
    c.holding = true;
    if (c.kind === 'hug') { sfx.mmm(); while (this.comforting === c && c.prog < 1 && !this.dead) await this.wait(0.05); return; }
    while (this.comforting === c && (c.puff < 0.95 || !c.ready) && !this.dead) await this.wait(0.05);
    c.holding = false;
    if (!c.anim) this.breatheOut();
  }
  // the gesture under her finger, every frame
  comfortTick(dt) {
    const c = this.comforting, pip = this.pip, a = c.a, PS = pip.userData.baseScale || 1.2;
    if (c.finished) return;
    if (!c.holding && !c.anim && !c.auto) {
      c.idle += dt;
      if (c.idle > 6) { c.idle = -2; if (!c.said++) this.say(GESTURE_LINE[c.kind], { repeat: true }); this.comfortDemo(c.kind); } // (shows how, again and again; it never does it for her)
    }
    if (c.kind === 'hug') {
      // holding: they squeeze together and Pip's face goes sad -> calm -> happy over 1.5 s of hugging
      // (the last bit of the hug is for three: her, Pip and the friend, as soon as it is there)
      if (c.holding) c.prog = Math.min(c.ready ? 1 : 0.7, c.prog + dt / 1.5);
      const k = c.holding ? 1 : 0;
      c.lean = (c.lean || 0) + (k - (c.lean || 0)) * Math.min(1, dt * 6);
      pip.rotation.z = c.pr + 0.12 * c.lean;
      const sq = 1 + 0.07 * c.lean * (0.6 + 0.4 * Math.sin(performance.now() / 160));
      pip.scale.set(PS * sq, PS / sq, PS * sq);
      if (c.ready) { // the friend joins the hug once it has arrived
        a.position.x = c.x0 + (PIP_POS.x - a.userData.hugD - c.x0) * c.lean; // leans in till they touch, never into Pip
        a.rotation.z = c.ar - 0.15 * c.lean;
        a.scale.set(sq, 1 / sq, sq);
      }
      const face = c.prog > 0.66 ? 'happy' : c.prog > 0.33 ? 'calm' : this.emo;
      if (pip.userData.face && pip.userData.face.userData.emotion !== face) { setFace(pip.userData.face, face); if (c.prog > 0.33) pip.userData.head.rotation.x = 0; }
      if (c.prog >= 1) this.comfortDone();
    } else if (c.kind === 'breath') {
      // holding: both slowly puff up (a big breath in)
      if (c.holding) c.puff = Math.min(1, c.puff + dt / 1.2);
      else if (!c.anim) c.puff = Math.max(0, c.puff - dt / 0.6);
      pip.scale.setScalar(PS * (1 + 0.2 * c.puff)); if (c.ready) a.scale.setScalar(1 + 0.2 * c.puff);
    }
  }

  // The round's ending: her comforting, then the story is put right, then the friend goes to sit beside the stage.
  async afterSuccess() {
    const a = this.chosen, tale = this.tale;
    if (!a || this.dead) return;
    await this.comfort(a);
    this.chosen = null;
    if (this.dead) return;
    // the story is put right and the friend goes to sit with the others WHILE the next round's friends step in
    this.fixP = tale.done.then((fix) => fix && !this.dead && Promise.race([Promise.resolve(fix()), this.wait(3)]));
    this.stayed.push(a);
    (this.arriveP || Promise.resolve()).then(() => this.toSlot(a));
  }

  // the friend hops down off the stage's left side and walks to its place (round the back to the right-hand ones)
  async toSlot(a) {
    const i = this.stayed.indexOf(a), st = this.lv.stage, seats = SEATS[st];
    const [sx, sz] = seats[i % seats.length], side = Math.sign(sx);
    const from = a.position.clone(), s0 = a.scale.x, S = 0.8;
    const down = new T.Vector3(DOWN[st][0], 0, DOWN[st][1]);
    down.y = this.groundY(down.x, down.z);
    sfx.land();
    // over first, then down (clear of the stage's side slope)
    await this.s.anim(1.05, (_, p) => {
      const over = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2, dn = Math.max(0, (p - 0.3) / 0.7) ** 2;
      a.position.set(from.x + (down.x - from.x) * over, from.y + (down.y - from.y) * dn + Math.sin(p * Math.PI) * 0.4, from.z + (down.z - from.z) * over);
      a.scale.setScalar(s0 + (S - s0) * p);
    });
    a.position.copy(down);
    a.userData.baseScale = S;
    if (this.dead) return;
    if (this.finaleNow) return this.toRow(a); // (the level ended meanwhile: straight into the finale row)
    const back = st === 'picnic' ? -10.6 : -7.6;
    await this.stroll(a, sx < -4 ? [[sx, sz]] : sx < 4 ? [[-6.0, -5.8], [sx - 1.4, sz + 0.3], [sx, sz]] : [[-6.4, back + 2.6], [-4.4, back + 0.4], [0, back], [Math.min(4.4, sx - 1), back + 0.4], [sx, sz]], 3.2);
    if (this.dead) return;
    if (this.finaleNow) return this.toRow(a);
    await this.s.tween(a.rotation, { y: -side * 0.4 }, 0.5, Ease.inOut);
    a.userData.seated = true;
    if (this.finaleNow) this.toRow(a);
  }
  // the finale row in front of the stage: each side comes round its own corner, the front ones first
  async toRow(a) {
    if (a.userData.inRow) return;
    a.userData.inRow = true;
    const spot = new T.Vector3(a.userData.rowX, 0, ROW_Z);
    // one after another round each corner, a little queue, never a clump: q is when the last one gets there
    const side = a.position.x < 0 ? -1 : 1, v = 4.8, now = performance.now() / 1000, q = (this.rowQ ??= { [-1]: 0, 1: 0 });
    const pts = [...(a.position.z < -7 ? [[side * 6.4, -4.8]] : []), ...(a.position.z < -2.8 ? [[side * 7.3, -0.9]] : []), [side * 6.2, 1.9]];
    if (a.userData.rowLast) {
      await this.wait(Math.max(0.01, q[side] + 0.5 - now)); // (once the others are past, straight to the near end)
      if (!this.dead) await this.stroll(a, [[spot.x - 0.9, 1.2], [spot.x, ROW_Z]], 3.8, true);
    } else {
      let d = 0, x = a.position.x, z = a.position.z;
      for (const [px, pz] of pts) { d += Math.hypot(px - x, pz - z); x = px; z = pz; }
      q[side] = Math.max(now + d / v + (side < 0 ? 0.6 : 0), q[side] + 0.8); // (the left half a moment later, so the two halves never arrive in the middle together)
      await this.wait(Math.max(0.01, q[side] - now - d / v));
      if (!this.dead) await this.stroll(a, [...pts, [spot.x + side * 1.0, ROW_Z], [spot.x, ROW_Z]], v, true);
    }
  }

  update(dt, t) {
    // wings on bees and butterflies
    for (const p of this.props.children) {
      const w = p.userData.wings;
      if (!w) continue;
      const k = Math.sin(t * (p.userData.flap || 10)) * 0.7;
      if (!w[0] || !w[1]) continue;
      if (w[0].isGroup || w[0].isBone) { w[0].rotation.z = k; w[1].rotation.z = -k; } else { w[0].rotation.x = k; w[1].rotation.x = -k; }
    }
    if (this.comforting) this.comfortTick(dt);
    // friends act out their feeling while waiting
    this.friends.forEach((a, i) => {
      const h = a.userData.head;
      if (!h || this.busy) return;
      const f = a.userData.feeling;
      if (f === 'sad') h.rotation.x = 0.25 + Math.sin(t * 1.5 + i) * 0.05;
      else if (f === 'angry') h.rotation.z = Math.sin(t * 22 + i) * 0.04;
      else if (f === 'scared') h.position.x = Math.sin(t * 40 + i) * 0.03;
      else if (f === 'happy') h.rotation.z = Math.sin(t * 4 + i) * 0.15;
    });
  }

  showHint(glow = true) {
    const a = this.friends.find((f) => f.userData.feeling === this.emo);
    if (!a) return;
    if (glow) this.addHalo(a.userData.head, 1.3);
    // point at the tummy: the face (the answer) stays visible
    const p = a.getWorldPosition(new T.Vector3()); p.y += 0.7 * a.scale.y;
    fx.ghostHand(p);
  }

  choicePoints() { return this.friends.map((a) => { const p = a.getWorldPosition(new T.Vector3()); p.y += 0.7 * a.scale.y; return p; }); }

  makeErrorless() {
    for (const a of this.friends) if (a.userData.feeling !== this.emo) {
      a.userData.tap.enabled = false;
      const k = a.userData.baseScale * 0.6;
      this.s.tween(a.scale, { x: k, y: k, z: k }, 0.4);
    }
  }

  // ---- the ending: Pip on his stage with every friend who stayed; a poke makes a friend giggle ----
  // framed so that the whole row, Pip and his story fit inside the photo's frame on every screen shape
  creationView() {
    const w = this.rowW / 2, boxes = [new T.Box3().setFromObject(this.pip), new T.Box3(new T.Vector3(-w, 0, ROW_Z - 0.5), new T.Vector3(w, 2.2, ROW_Z + 0.5))];
    const look = [0, 2.7, -0.6];
    return { pos: fitBoxes(boxes, look, [0, 0.22, 1], { near: 11 }), look };
  }
  creationObjects() { return this.stayed.slice(); }
  onAdmirePoke(obj) { setFace(obj.userData.face, 'joy'); poke(this.s, obj); this.s.wait(0.8).then(() => { if (obj.userData.face) setFace(obj.userData.face, 'happy'); }); }
  onFinale() {
    setFace(this.pip.userData.face, 'happy');
    this.finaleNow = true;
    this.admireTime = 7;
    for (const a of this.friends) if (!this.stayed.includes(a)) this.walkOff(a);
    // everyone who stayed walks into one row in front of the stage and turns to the child: each side fills its half
    // from the middle outward (the last friend hops down on the left, so it takes the left end)
    const last = this.stayed[this.stayed.length - 1];
    const right = this.stayed.filter((a, i) => SEATS[this.lv.stage][i]?.[0] > 0 && a !== last), left = this.stayed.filter((a) => !right.includes(a));
    // (in the order they will come round the corner: the nearest first)
    const far = (a) => (a === last ? 99 : a.userData.seated ? Math.hypot(Math.abs(a.position.x) - 6.4, a.position.z + 4.8) : 50);
    left.sort((a, b) => far(a) - far(b)); right.sort((a, b) => far(a) - far(b));
    if (last) last.userData.rowLast = true;
    // each has as much room as it needs (a hedgehog is wider than a bunny)
    const row = [...left.slice().reverse(), ...right], box = new T.Box3();
    const wide = row.map((a) => { const y = a.rotation.y; a.rotation.y = 0; a.updateMatrixWorld(true); box.setFromObject(a); a.rotation.y = y; return Math.min(2.2, ((box.max.x - box.min.x) * 0.8) / a.scale.x + 0.08); });
    this.rowW = wide.reduce((s, w) => s + w, 0);
    let x = -this.rowW / 2;
    row.forEach((a, i) => { a.userData.rowX = x + wide[i] / 2; x += wide[i]; });
    for (const a of this.stayed) setFace(a.userData.face, 'happy');
    for (const a of [...left, ...right]) if (a.userData.seated) this.toRow(a);
  }
}
