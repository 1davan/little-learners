// Story vignettes for the Feelings game. Each story makes Pip feel something and returns a `fix` function:
// the little "make it better" moment that plays after the child finds the matching friend
// (a new balloon, the tower built again, the spider climbing away…).
// Stories are grouped by level stage (picnic hill / toy table / tree stump) and picked per round from PLANS.
// Things that fall, tumble and bounce use real rigid-body physics (ctx.dyn → physics.add).
import * as T from '../three.js';
import { toon } from '../engine/toon.js';
import { C, makeAnimal, setFace, popIn, popOut, hop, shake, wiggle } from '../engine/actors.js';
import { makeCloud, makeFlower } from '../engine/scenery.js';
import { mesh, geo } from '../engine/toon.js';
import { physics } from '../engine/physics.js';
import { sfx } from '../engine/audio.js';
import { fx } from '../engine/fx.js';
import { Ease } from '../engine/tween.js';
import { onFrame } from '../engine/stage.js';
import { prop } from './view-tools.js';
import { halfWidthAt } from './fit-view.js';
import {
  TOP, makeBalloon, makeCone, makeScoop, makeGift, makeStar, makeCup, makeBlock, makePot, makeBall, makeCupcake,
  makeSpider, makeJack, makeAcorn, makeBee, makeButterfly, makeMole, makeRaindrop, makePetal, makePumpkinBall, flowerProp,
} from './feelings-props.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const offRight = (P, z) => P.x + halfWidthAt(z) + 0.8; // just outside the picture, whatever the screen shape
const wpos = (o) => o.getWorldPosition(new T.Vector3());

// the height of the top of a character (hat and all) straight below or above `at`
function topOf(o, at) {
  const hit = new T.Raycaster(at.clone().add(V(0, 3, 0)), V(0, -1, 0)).intersectObject(o, true).find((h) => h.object.visible && !h.object.userData.outline);
  return hit ? hit.point.y : at.y;
}

// Pip shows the feeling: face, sound, a body move and a floating symbol.
// (ctx.tale.found: she has already found the friend and is comforting him, so Pip is hers and the story leaves him alone)
export async function feel(ctx, emo) {
  if (ctx.tale.found) { ctx.tale.peak(); return; }
  const pip = ctx.pip, s = ctx.s, head = wpos(pip.userData.head).add(V(0.4, 1.0, 0.3));
  setFace(pip.userData.face, emo);
  if (emo === 'sad') {
    sfx.aww(); fx.float(head, '💧', { size: 5 });
    await s.tween(pip.userData.head.rotation, { x: 0.3 }, 0.4, Ease.inOut);
  } else if (emo === 'angry') {
    sfx.grr(); fx.float(head, '💢', { size: 5 });
    for (let k = 0; k < 2; k++) await hop(s, pip, 0.2, 0.26);
  } else if (emo === 'scared') {
    sfx.gasp(); fx.float(head, '❗', { color: '#ff5a5a', size: 6 });
    await shake(s, pip, 0.1, 0.45);
  } else {
    sfx.giggle(); fx.float(head, '♥', { color: '#ff6f9c', size: 6 });
    await hop(s, pip, 0.5, 0.45);
  }
  ctx.tale.peak();
}

// A thing that fell from the sky comes to rest: from wherever its last bounce left it, down onto the cloth, upright.
async function setDown(ctx, o) {
  physics.remove(o);
  const y0 = o.position.y, q0 = o.quaternion.clone(), qI = new T.Quaternion();
  await ctx.s.anim(0.08 + Math.sqrt(Math.max(0, y0 - TOP)) * 0.25, (e) => { o.position.y = y0 + (TOP - y0) * e; o.quaternion.slerpQuaternions(q0, qI, e); }, (t) => t * t);
}

// The knock: every piece above the bottom one tumbles forward and away from Pip, and what hit it bounces off to the right
// (left to itself the top piece came down on his face).
function topple(items, hit) {
  items.forEach(({ o }, i) => i && physics.body(o)?.setLinvel({ x: 0.7 + i * 0.35, y: 1, z: 0.9 + (i % 2) * 0.6 }, true));
  physics.body(hit)?.setLinvel({ x: 2.6, y: 1.6, z: 0.4 }, true);
}

// Put a set of tumbled physics props back where they started, one by one, with a note per piece. A piece still on the
// stage arcs back out in front of Pip (never through him); one that fell to the ground shrinks away there and grows
// again at its place (flying back it went through the friends who stand in front).
async function rebuild(ctx, items) {
  for (const it of items) {
    const { o } = it;
    physics.remove(o);
    it.fell = o.position.y < TOP - 0.1;
    if (it.fell) ctx.s.tween(o.scale, { x: 0.001, y: 0.001, z: 0.001 }, 0.2, Ease.inOut);
  }
  await ctx.wait(0.05);
  for (let i = 0; i < items.length; i++) {
    const { o, p, q, k, fell } = items[i];
    if (fell) {
      if (i === 0) await ctx.wait(0.18);
      o.position.copy(p); o.quaternion.copy(q); o.scale.setScalar(0.001);
      sfx.note(i * 2);
      await ctx.s.anim(0.3, (e) => o.scale.setScalar(k * Math.max(0.001, e)), Ease.out);
      continue;
    }
    const p0 = o.position.clone(), q0 = o.quaternion.clone();
    sfx.note(i * 2);
    await ctx.s.anim(0.42, (e, t) => {
      const up = 1 - (1 - t) ** 2; // (up first, then over)
      o.position.lerpVectors(p0, p, e);
      o.position.y = p0.y + (p.y - p0.y) * up + Math.sin(t * Math.PI) * 0.8;
      o.position.z += Math.sin(e * Math.PI) * 1.1;
      o.quaternion.slerpQuaternions(q0, q, e);
    }, Ease.inOut);
  }
  for (const { o } of items) ctx.dyn(o, { shape: 'box', bounce: 0.2 });
}

// A tower of physics boxes. Returns [{o, p, q}] (their home transforms, for rebuild()).
function tower(ctx, x, z, makers, h) {
  const items = [];
  makers.forEach((mk, i) => {
    const o = mk();
    o.position.set(x + (i % 2 ? 0.04 : -0.04), TOP + h / 2 + i * (h + 0.02), z);
    ctx.props.add(o);
    o.userData.back = true; // (it comes back: feelings.js leaves it lying)
    items.push({ o, p: o.position.clone(), q: o.quaternion.clone(), k: o.scale.x });
  });
  return items;
}

// ============ Level 1: the picnic hill ============
export const STORIES = {
  // happy: a present drops out of the sky, bounces, and the lid pops off
  giftDrop: async (ctx, P) => {
    const gift = makeGift(C.purple, C.yellow);
    gift.position.set(P.x + 1.7, P.y + 5.6, P.z + 0.6); // (just above the picture)
    ctx.props.add(gift);
    ctx.dyn(gift, { shape: 'box', spin: false, bounce: 0.35 });
    sfx.swoosh();
    physics.toss(gift, V(P.x + 1.7, TOP, P.z + 0.6), { arc: 0, time: 0.45, maxT: 0.7, spin: 0 });
    await ctx.wait(0.7);
    await setDown(ctx, gift);
    await wiggle(ctx.s, gift, 0.2, 0.3);
    const lid = gift.userData.lid;
    ctx.props.attach(lid);
    ctx.dyn(lid, { shape: 'box', bounce: 0.4 });
    physics.impulse(lid, { x: 1.6, y: 6.5, z: 0.6 }, { x: 0.2, y: 0.4, z: -2.5 });
    sfx.pop();
    const star = makeStar();
    star.position.y = 0.9;
    gift.add(star);
    ctx.s.tween(star.position, { y: 2.0 }, 0.6, Ease.out);
    await feel(ctx, 'happy');
    return () => { return ctx.s.anim(1.0, (_, p) => { star.rotation.y = p * Math.PI * 4; star.position.y = 2.0 + Math.sin(p * Math.PI) * 0.6; }); };
  },

  // sad: the ice-cream scoop rolls off the cone and splats
  iceDrop: async (ctx, P) => {
    const ice = new T.Group();
    const cone = makeCone(); const scoop = makeScoop(C.green); scoop.position.y = 1.05;
    ice.add(cone, scoop);
    ice.position.set(P.x + 1.2, P.y, P.z + 0.7);
    ctx.props.add(ice);
    await popIn(ctx.s, ice, 1, 0.3, { sound: false });
    await ctx.wait(0.1);
    await ctx.s.tween(ice.rotation, { z: -0.45 }, 0.35, Ease.inOut);
    ctx.props.attach(scoop);
    ctx.dyn(scoop, { shape: 'ball', r: 0.38, bounce: 0.2 });
    physics.impulse(scoop, { x: 2.4, y: 1.5, z: 0.3 });
    await ctx.wait(0.45);
    sfx.splash();
    await feel(ctx, 'sad');
    // fix: the cone stands up and a fresh scoop drops on with a bounce
    return async () => {
      ctx.s.tween(ice.rotation, { z: 0 }, 0.5, Ease.inOut);
      popOut(ctx.s, scoop, 0.35);
      const ns = makeScoop(C.pink); ns.position.y = 3.5;
      ice.add(ns);
      await ctx.s.tween(ns.position, { y: 1.05 }, 0.8, Ease.bounce);
      sfx.pop();
    };
  },

  // angry: a bouncing ball knocks over the tower of picnic cups
  cupTower: async (ctx, P) => {
    const x = P.x + 1.9, z = P.z + 0.6;
    const items = tower(ctx, x, z, [() => makeCup(C.blue), () => makeCup(C.yellow), () => makeCup(C.red), () => makeCup(C.green)], 0.6);
    await Promise.all(items.map(({ o }) => popIn(ctx.s, o, 1, 0.25, { sound: false }))); // the tower stands at once
    for (const { o } of items) ctx.dyn(o, { shape: 'box', bounce: 0.2 });
    await ctx.wait(0.15);
    const ball = makeBall(0.4, [C.orange, C.white]);
    ball.position.set(offRight(P, z), P.y + 2.0, z);
    ctx.props.add(ball);
    physics.toss(ball, V(x, TOP + 1.3, z), { arc: 1.0, time: 0.55, maxT: 0.8, bounce: 0.6, mass: 2 });
    await ctx.wait(0.6);
    sfx.crunch();
    topple(items, ball);
    await ctx.wait(0.25);
    await feel(ctx, 'angry');
    return () => rebuild(ctx, items);
  },

  // sad: the balloon slips away into the sky
  balloonAway: async (ctx, P) => {
    const balloon = makeBalloon(C.blue);
    ctx.props.add(balloon);
    balloon.position.set(P.x + 1.3, P.y + 2.6, P.z + 0.3);
    await popIn(ctx.s, balloon, 1, 0.3, { sound: false });
    await ctx.wait(0.15);
    sfx.whoosh();
    ctx.s.anim(3.0, (e, p) => { balloon.position.y = P.y + 2.6 + e * 11; balloon.position.x = P.x + 1.3 + Math.sin(p * 6) * 0.5 + p * 3; }, Ease.in);
    if (!ctx.tale.found) await hop(ctx.s, ctx.pip, 0.6, 0.45);
    await feel(ctx, 'sad');
    return async () => {
      const nb = makeBalloon(C.red);
      nb.position.set(P.x + 1.3, P.y + 2.6, P.z + 0.3);
      ctx.props.add(nb);
      await popIn(ctx.s, nb, 1, 0.6);
    };
  },

  // scared: a thunder cloud rolls in and the rain comes down
  thunder: async (ctx, P) => {
    // it stops right beside him, over the end of the cloth: the whole cloud shows, clear of the caption
    const cloud = makeCloud(0, 0, 0, 1);
    const grey = toon(0x8790a8);
    cloud.traverse((o) => { if (o.isMesh && !o.userData.outline) o.material = grey; });
    cloud.position.set(0, 0, 0); cloud.scale.setScalar(1);
    const wide = new T.Box3().setFromObject(cloud).getSize(new T.Vector3()).x, k = 2.9 / wide;
    cloud.scale.setScalar(k);
    const bolt = makeBolt();
    bolt.scale.multiplyScalar(0.55 / k);
    bolt.position.set(0.1 / k, -0.3 / k, 0.3 / k);
    bolt.visible = false;
    cloud.add(bolt);
    ctx.props.add(cloud);
    const at = V(P.x + 2.7, P.y + 2.5, P.z + 0.3), x0 = P.x + halfWidthAt(at.z) + 1.8;
    cloud.position.copy(at).setX(x0);
    await ctx.s.tween(cloud.position, { x: at.x }, 0.9, Ease.out);
    bolt.visible = true;
    document.body.classList.add('flash');
    sfx.thunder();
    setTimeout(() => document.body.classList.remove('flash'), 180);
    const drops = [];
    for (let i = 0; i < 9; i++) {
      const d = makeRaindrop();
      d.position.set(at.x - 0.3 + (Math.random() - 0.5) * 1.8, at.y - 0.3 + Math.random() * 0.3, P.z + 0.3 + Math.random() * 0.6);
      ctx.props.add(d);
      ctx.dyn(d, { shape: 'ball', r: 0.09, bounce: 0.15, mass: 0.3 });
      drops.push(d);
    }
    ctx.s.wait(0.4).then(() => { bolt.visible = false; });
    await ctx.wait(0.15);
    await feel(ctx, 'scared');
    // fix: the cloud turns white and floats away; the puddles dry up
    return async () => {
      cloud.traverse((o) => { if (o.isMesh && o.material === grey) o.material = toon(0xffffff); });
      for (const d of drops) popOut(ctx.s, d, 0.4);
      await ctx.s.tween(cloud.position, { x: x0 + 1, y: at.y + 0.6 }, 1.4, Ease.inOut);
    };
  },

  // happy: a birthday cupcake bounces down and its candle lights up
  cupcake: async (ctx, P) => {
    const cake = makeCupcake();
    cake.position.set(P.x + 1.6, P.y + 4.5, P.z + 0.7);
    cake.scale.setScalar(1.3);
    ctx.props.add(cake);
    ctx.dyn(cake, { shape: 'box', spin: false, bounce: 0.4 });
    sfx.swoosh();
    physics.toss(cake, V(P.x + 1.6, TOP, P.z + 0.7), { arc: 0, time: 0.45, maxT: 0.7, spin: 0 });
    await ctx.wait(0.7);
    await setDown(ctx, cake);
    cake.userData.flame.visible = true;
    sfx.pop();
    fx.float(wpos(cake).add(V(0, 2.2, 0)), '🎉', { size: 6 });
    await feel(ctx, 'happy');
    return async () => {
      sfx.whoosh();
      fx.float(wpos(cake).add(V(-0.4, 1.8, 0)), '💨', { size: 5 });
      await ctx.wait(0.5);
      cake.userData.flame.visible = false;
      await wiggle(ctx.s, cake, 0.25, 0.6);
    };
  },

  // ============ Level 2: the toy table ============
  // sad: Pip's ball rolls off the table and bounces away
  ballRoll: async (ctx, P) => {
    const ball = makeBall(0.45, [C.blue, C.yellow, C.red]);
    ball.userData.back = true;
    ball.position.set(P.x + 1.6, TOP + 0.45, P.z + 0.7);
    ctx.props.add(ball);
    await popIn(ctx.s, ball, 1, 0.3, { sound: false });
    await ctx.wait(0.1);
    ctx.dyn(ball, { shape: 'ball', r: 0.45, bounce: 0.65 });
    physics.impulse(ball, { x: 3.4, y: 1.2, z: 0.2 }, { x: 0, y: 0, z: -2 });
    if (ctx.tale.found) await ctx.wait(0.45);
    else await ctx.s.tween(ctx.pip.rotation, { y: -0.6 }, 0.45, Ease.inOut);
    await ctx.wait(0.15);
    await feel(ctx, 'sad');
    ctx.s.tween(ctx.pip.rotation, { y: 0 }, 0.6, Ease.inOut);
    // fix: the ball comes bouncing back up onto the table
    return async () => {
      await physics.toss(ball, V(P.x + 1.6, TOP + 0.5, P.z + 0.7), { arc: 2, time: 0.8, maxT: 1.1 });
    };
  },

  // angry: a ball comes flying and knocks the block tower down
  blockTower: async (ctx, P) => {
    const x = P.x + 1.9, z = P.z + 0.6;
    const cols = [C.red, C.yellow, C.blue, C.green, C.purple];
    const items = tower(ctx, x, z, cols.map((c) => () => makeBlock(c, 0.6)), 0.6);
    await Promise.all(items.map(({ o }) => popIn(ctx.s, o, 1, 0.25, { sound: false }))); // the tower stands at once
    for (const { o } of items) ctx.dyn(o, { shape: 'box', bounce: 0.15 });
    await ctx.wait(0.15);
    const ball = makeBall(0.38, [C.purple, C.white]);
    ball.position.set(offRight(P, z), P.y + 2.4, z);
    ctx.props.add(ball);
    physics.toss(ball, V(x, TOP + 1.9, z), { arc: 1.0, time: 0.55, maxT: 0.8, bounce: 0.6, mass: 2 });
    await ctx.wait(0.6);
    sfx.crunch();
    topple(items, ball);
    await ctx.wait(0.25);
    await feel(ctx, 'angry');
    return () => rebuild(ctx, items);
  },

  // scared: the jack-in-the-box springs out — BOING!
  jackBox: async (ctx, P) => {
    const jb = makeJack();
    jb.position.set(P.x + 1.6, TOP, P.z + 0.7);
    jb.rotation.y = -0.3;
    ctx.props.add(jb);
    await popIn(ctx.s, jb, 1, 0.3, { sound: false });
    const { crank, lidPivot, jack, jackFace } = jb.userData;
    const ax = jb.userData.crankAxis || 'x';
    for (let i = 0; i < 3; i++) { sfx.note(i * 2); await ctx.s.tween(crank.rotation, { [ax]: crank.rotation[ax] + Math.PI / 2 }, 0.2); }
    sfx.boing();
    lidPivot.rotation.x = -2.2;
    jack.visible = true;
    if (jackFace) setFace(jackFace, 'joy');
    ctx.s.anim(0.7, (e) => { jack.scale.set(1, Math.max(0.05, e), 1); }, Ease.elastic);
    jb.rotation.y = 0;
    ctx.dyn(jb, { shape: 'box', spin: false, bounce: 0.3, size: V(1, 1, 1) });
    physics.impulse(jb, { x: 0.3, y: 4, z: 0 });
    await feel(ctx, 'scared');
    // fix: the clown giggles, waves and tucks back in
    return async () => {
      physics.remove(jb);
      sfx.giggle();
      await wiggle(ctx.s, jack, 0.35, 0.6);
      await ctx.s.anim(0.5, (e) => jack.scale.set(1, Math.max(0.05, 1 - e), 1), Ease.inOut);
      jack.visible = false;
      sfx.tick();
      await ctx.s.tween(lidPivot.rotation, { x: 0 }, 0.35, Ease.inOut);
    };
  },

  // happy: the toy box lid flies off and bouncy balls burst out everywhere
  ballsBurst: async (ctx, P) => {
    const box = makeGift(C.green, C.red);
    box.position.set(P.x + 2.0, TOP, P.z + 0.6); // clear of Pip's wing tip
    ctx.props.add(box);
    await popIn(ctx.s, box, 1.1, 0.3, { sound: false });
    await wiggle(ctx.s, box, 0.2, 0.35);
    const lid = box.userData.lid;
    ctx.props.attach(lid);
    ctx.dyn(lid, { shape: 'box', bounce: 0.4 });
    physics.impulse(lid, { x: 1.0, y: 6, z: 0.6 }, { x: 1.5, y: 0.3, z: 1 }); // up and away from Pip
    ctx.dyn(box, { shape: 'box', spin: false, bounce: 0.1, mass: 6, size: V(1.1, 0.8, 1.1) });
    sfx.pop();
    const balls = [];
    [C.red, C.blue, C.yellow, C.pink, C.green, C.orange].forEach((col, i) => {
      const b = makeBall(0.2, [col]);
      b.position.set(P.x + 2.0 + (i % 3 - 1) * 0.25, TOP + 1.4 + (i > 2 ? 0.35 : 0), P.z + 0.6);
      ctx.props.add(b);
      ctx.dyn(b, { shape: 'ball', r: 0.2, bounce: 0.8, mass: 0.4 });
      physics.impulse(b, { x: (i - 2.5) * 0.9, y: 6 + Math.random() * 2, z: Math.random() * 1.2 });
      balls.push(b);
    });
    await ctx.wait(0.3);
    await feel(ctx, 'happy');
    // fix: all the balls do a happy bounce together
    return async () => {
      for (const b of balls) physics.poke(b, 0.7);
      await ctx.wait(0.9);
    };
  },

  // angry: a cheeky frog hops up onto the table, puts Pip's ball on its head and hops off with it
  frogTakes: async (ctx, P) => {
    const ball = makeBall(0.4, [C.orange, C.yellow]);
    ball.position.set(P.x + 1.55, TOP + 0.4, P.z + 0.8);
    ctx.props.add(ball);
    popIn(ctx.s, ball, 1, 0.25, { sound: false });
    const frog = makeAnimal('frog'), S = 0.7, z = P.z + 0.8;
    frog.scale.setScalar(S);
    frog.userData.baseScale = S;
    const out = halfWidthAt(z) + 0.9, foot = P.x + 5.0, on = P.x + 2.5; // off the picture, beside the table, on the table
    frog.position.set(out, ctx.groundY(out, z), z);
    frog.rotation.y = -Math.PI / 2;
    ctx.props.add(frog);
    sfx.ribbit();
    // one frog jump: a crouch, then through the air. way: up (up first, then over the table's edge), down (over it first)
    const jump = async (x1, y1, d, h, way = 0) => {
      const x0 = frog.position.x, y0 = frog.position.y;
      const sq = (k) => frog.scale.set(S / Math.sqrt(k), S * k, S / Math.sqrt(k));
      await ctx.s.anim(0.07, (e) => sq(1 - 0.16 * e));
      await ctx.s.anim(d, (_, p) => {
        const over = way > 0 ? p ** 1.6 : way < 0 ? 1 - (1 - p) ** 1.6 : p;
        frog.position.set(x0 + (x1 - x0) * over, y0 + (y1 - y0) * p + 4 * p * (1 - p) * h, z);
        sq(p < 0.2 ? 0.84 + p * 1.1 : 1.06 - 0.06 * p);
      });
      sq(1);
    };
    const g = (x) => ctx.groundY(x, z), mid = (out + foot) / 2;
    await jump(mid, g(mid), 0.4, 0.8);
    await jump(foot, g(foot), 0.4, 0.8);
    await jump(on, TOP, 0.55, 2.2, 1);
    // the ball goes up onto its head
    sfx.pop();
    const top = new T.Box3().setFromObject(frog, true).max.y, b0 = ball.position.clone(), b1 = V(on, top + 0.34, z); // (resting on its head)
    await ctx.s.anim(0.22, (e, p) => { ball.position.lerpVectors(b0, b1, e); ball.position.y += Math.sin(p * Math.PI) * 0.35; });
    frog.attach(ball);
    ctx.s.tween(frog.rotation, { y: Math.PI / 2 }, 0.2, Ease.inOut);
    // Pip watches it go, then gets cross
    const away = (async () => { await ctx.wait(0.15); await jump(foot, g(foot), 0.55, 2.2, -1); await jump(mid, g(mid), 0.42, 0.8); await jump(out, g(out), 0.42, 0.8); })();
    await ctx.wait(0.3);
    await feel(ctx, 'angry');
    // fix: the frog comes back and throws the ball to Pip
    return async () => {
      await away;
      frog.rotation.y = -Math.PI / 2;
      await jump(mid, g(mid), 0.4, 0.8);
      await jump(foot, g(foot), 0.4, 0.8);
      sfx.ribbit();
      await jump(P.x + 2.9, TOP, 0.55, 2.2, 1);
      ctx.props.attach(ball);
      physics.toss(ball, V(P.x + 1.55, TOP + 0.4, P.z + 0.8), { arc: 0.5, time: 0.5, maxT: 0.8, r: 0.4, shape: 'ball' });
      await hop(ctx.s, frog, 0.3, 0.4);
    };
  },

  // scared: a spider drops down on its thread
  spider: async (ctx, P) => {
    const sp = makeSpider();
    sp.position.set(P.x + 2.0, P.y + 5.5, P.z + 0.6); // clear of Pip's wing
    ctx.props.add(sp);
    await ctx.s.tween(sp.position, { y: P.y + 1.6 }, 0.8, Ease.inOut);
    wiggle(ctx.s, sp, 0.3, 0.5);
    await feel(ctx, 'scared');
    return async () => {
      await wiggle(ctx.s, sp, 0.3, 0.45);
      await ctx.s.tween(sp.position, { y: P.y + 10 }, 1.2, Ease.inOut);
    };
  },

  // ============ Level 3: the tree stump in the garden ============
  // sad: the flower droops and its petals drop off one by one
  petals: async (ctx, P) => {
    const g = new T.Group();
    const pot = makePot(0xd9774a); pot.position.y = 0.3;
    const fl = flowerProp(C.pink, 2.1); fl.position.y = 0.5;
    g.add(pot, fl);
    g.position.set(P.x + 1.6, TOP, P.z + 0.7);
    ctx.props.add(g);
    await popIn(ctx.s, g, 1, 0.3, { sound: false });
    await ctx.s.tween(fl.rotation, { z: -1.0 }, 0.6, Ease.inOut);
    const head = wpos(fl).add(V(1.2, 0.6, 0.2));
    const petals = [];
    for (let i = 0; i < 4; i++) {
      const pt = makePetal();
      pt.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      pt.position.copy(head).add(V((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.3));
      ctx.props.add(pt);
      ctx.dyn(pt, { shape: 'ball', r: 0.12, bounce: 0.15, mass: 0.2 });
      physics.impulse(pt, { x: 0.4 + Math.random(), y: 0.5, z: Math.random() * 0.5 });
      petals.push(pt);
    }
    await feel(ctx, 'sad');
    // fix: a drink of water and it stands up again, with brand new petals
    return async () => {
      sfx.pour();
      for (const p of petals) popOut(ctx.s, p, 0.4);
      await ctx.s.tween(fl.rotation, { z: 0 }, 0.8, Ease.inOut);
    };
  },

  // angry: acorns rain down — one bonks Pip right on the head!
  acorns: async (ctx, P) => {
    const nuts = [];
    const headY = topOf(ctx.pip, V(P.x, wpos(ctx.pip.userData.head).y + 0.7, P.z + 0.2)) + 0.12; // (on his head, or on his hat)
    sfx.rustle();
    for (let i = 0; i < 6; i++) {
      const a = makeAcorn();
      a.scale.setScalar(0.75); // (at 1.3 an acorn was the size of the sheep's body)
      const bonk = i === 2;
      a.position.set(bonk ? P.x : P.x - 1.6 + i * 0.7, P.y + 4.5 + i * 0.25, P.z + (bonk ? 0.2 : 0.7));
      a.userData.back = true;
      ctx.props.add(a);
      nuts.push(a);
      if (!bonk) ctx.dyn(a, { shape: 'ball', r: 0.15, bounce: 0.5, mass: 0.5 });
      else {
        ctx.s.tween(a.position, { y: headY }, 0.45, Ease.in).then(() => {
          sfx.thunk(); fx.float(V(P.x, headY + 0.6, P.z + 0.5), '💥', { size: 5 });
          if (!ctx.tale.found) ctx.s.anim(0.2, (_, p) => { const k = 1 - Math.sin(p * Math.PI) * 0.2; ctx.pip.scale.set(1.2 / Math.sqrt(k), 1.2 * k, 1.2 / Math.sqrt(k)); });
          ctx.dyn(a, { shape: 'ball', r: 0.15, bounce: 0.6, mass: 0.5 });
          physics.impulse(a, { x: 2.2, y: 3, z: 0.6 });
        });
      }
    }
    await ctx.wait(0.6);
    await feel(ctx, 'angry');
    // fix: every acorn gets tossed into the basket on the ground, one after another
    return async () => {
      const b = ctx.basketPos;
      nuts.forEach((a, i) => ctx.s.wait(i * 0.25).then(() => {
        if (!a.parent) return;
        physics.toss(a, V(b.x + (Math.random() - 0.5) * 0.3, b.y + 0.5, b.z + (Math.random() - 0.5) * 0.3), { arc: 2, time: 0.7, maxT: 1.0, shape: 'ball', r: 0.26 });
      }));
      await ctx.wait(nuts.length * 0.25 + 0.6);
    };
  },

  // scared: the ground rumbles and a mole pops out — BOO!
  mole: async (ctx, P) => {
    const m = makeMole();
    m.position.set(P.x + 1.6, TOP, P.z + 0.7);
    ctx.props.add(m);
    await popIn(ctx.s, m, 1.2, 0.3, { sound: false });
    sfx.rustle();
    await shake(ctx.s, m, 0.1, 0.45);
    const mole = m.userData.mole;
    sfx.pop();
    ctx.s.tween(mole.position, { y: 0 }, 0.5, Ease.back);
    for (let i = 0; i < 5; i++) {
      const d = mesh(geo.sphere(0.13, 8, 6), 0x7a5232, { outline: 0.01 });
      d.position.copy(wpos(m)).add(V(0, 0.4, 0));
      ctx.props.add(d);
      ctx.dyn(d, { shape: 'ball', r: 0.13, bounce: 0.3, mass: 0.3 });
      physics.impulse(d, { x: (Math.random() - 0.5) * 4, y: 4 + Math.random() * 2, z: Math.random() * 1.5 });
    }
    await feel(ctx, 'scared');
    // fix: the mole waves hello and ducks back down
    return async () => {
      sfx.squeak();
      await wiggle(ctx.s, mole, 0.3, 0.6);
      await ctx.s.tween(mole.position, { y: -0.8 }, 0.5, Ease.inOut);
    };
  },

  // happy: a butterfly flutters in and lands on Pip's head
  butterfly: async (ctx, P) => {
    const b = makeButterfly(C.purple);
    b.userData.flap = 18;
    b.position.set(P.x + 5, P.y + 3.4, P.z + 1);
    ctx.props.add(b);
    // it sits on the front of his head (or hat), at the right, and stays on when he hops
    const head = ctx.pip.userData.head, seat = V(0.5, 0.75, 0.55), to = wpos(head).add(seat);
    to.y = topOf(ctx.pip, to) + 0.16;
    seat.copy(to).sub(wpos(head));
    const from = b.position.clone(), turn = V(0, 1, 0), now = () => to.copy(seat).applyAxisAngle(turn, ctx.pip.rotation.y).add(wpos(head)); // (where the seat is, as he hops and twirls)
    let sits = false;
    ctx.offs.push(onFrame(() => { if (sits && b.parent) b.position.copy(now()); }));
    await ctx.s.anim(1.1, (e, p) => { b.position.lerpVectors(from, now(), e); b.position.y += Math.sin(p * Math.PI * 4) * 0.5 * (1 - p); }, Ease.inOut);
    sits = true;
    b.userData.flap = 3;
    await feel(ctx, 'happy');
    // fix: it flutters a happy loop around Pip, back to where it sat
    return async () => {
      b.userData.flap = 18;
      sits = false;
      await ctx.s.anim(1.6, (e) => { const a = e * Math.PI * 2; b.position.copy(now()).add(V(Math.sin(a) * 1.3, (1 - Math.cos(a)) * 0.25, (1 - Math.cos(a)) * 0.35)); }, Ease.inOut);
      sits = true;
      b.userData.flap = 3;
    };
  },

  // angry: a rolling pumpkin knocks over the stack of flower pots
  potTower: async (ctx, P) => {
    const x = P.x + 1.9, z = P.z + 0.6;
    const items = tower(ctx, x, z, [() => makePot(0xd9774a), () => makePot(0x5fb0d0), () => makePot(0xd9774a), () => makePot(0x9b7bd8)], 0.68); // 0.68: the pots are 0.67 tall (no overlap)
    await Promise.all(items.map(({ o }) => popIn(ctx.s, o, 1, 0.25, { sound: false }))); // the tower stands at once
    for (const { o } of items) ctx.dyn(o, { shape: 'box', bounce: 0.15 });
    await ctx.wait(0.15);
    const pk = makePumpkinBall();
    pk.position.set(offRight(P, z), P.y + 2.0, z);
    ctx.props.add(pk);
    physics.toss(pk, V(x, TOP + 0.9, z), { arc: 0.9, time: 0.55, maxT: 0.8, shape: 'ball', r: 0.52, bounce: 0.35, mass: 3 });
    await ctx.wait(0.6);
    sfx.crunch();
    topple(items, pk);
    await ctx.wait(0.25);
    await feel(ctx, 'angry');
    return () => rebuild(ctx, items);
  },

  // scared: a buzzy bee zooms in and loops beside Pip (on his right: the friend who comes to hug him stands on his left)
  bee: async (ctx, P) => {
    const b = makeBee();
    b.userData.flap = 40;
    ctx.props.add(b);
    const c = P.clone().add(V(2.75, 2.0, 0.6)), from = V(P.x + halfWidthAt(P.z) + 1, P.y + 3.4, P.z + 1);
    const loop = (a, k = 1) => V(c.x + Math.cos(a) * 0.75 * k, c.y + Math.sin(a) * 0.5 * k, c.z + Math.sin(a * 2) * 0.15 * k);
    b.position.copy(from);
    b.rotation.y = -1.2;
    sfx.buzz();
    await ctx.s.anim(0.8, (e) => b.position.lerpVectors(from, loop(0), e), Ease.inOut);
    let free = true;
    ctx.s.anim(1.8, (_, p) => { if (!free) return; const a = p * Math.PI * 4; b.position.copy(loop(a)); b.rotation.y = -0.5 - 0.7 * Math.sin(a); })
      .then(() => ctx.s.anim(60, (_, p) => { if (free) { b.position.copy(loop(0)); b.position.y += Math.sin(p * 200) * 0.1; } })); // (then it hovers)
    await ctx.wait(0.25);
    await feel(ctx, 'scared');
    // fix: the bee finds a flower to sit on and stays happy there
    return async () => {
      free = false;
      const fl = flowerProp(C.yellow, 1);
      fl.scale.setScalar(2.4);
      fl.position.set(P.x + 2.0, TOP, P.z + 0.8);
      ctx.props.add(fl);
      popIn(ctx.s, fl, 2.4, 0.5, { sound: false });
      const f0 = b.position.clone(), to = V(P.x + 2.5, TOP + 1.95, P.z + 1.0); // hovering beside the flower, not merged into it
      await ctx.s.anim(1.0, (e) => { b.position.lerpVectors(f0, to, e); b.rotation.y = 0; }, Ease.inOut);
      b.userData.flap = 6;
    };
  },
};

function makeBolt() {
  const pm = prop('prop_m_bolt'); // Blender lightning bolt (top at y 0, hangs down like the old one)
  if (pm) return pm;
  const s = new T.Shape();
  s.moveTo(0, 0); s.lineTo(0.5, 0); s.lineTo(0.1, -0.8); s.lineTo(0.55, -0.8); s.lineTo(-0.3, -2.1); s.lineTo(0, -1.0); s.lineTo(-0.4, -1.0); s.closePath();
  return mesh(new T.ExtrudeGeometry(s, { depth: 0.15, bevelEnabled: false }), C.yellow, { hull: 1.05 });
}
