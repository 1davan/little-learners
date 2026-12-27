// Dino dig (dino island). Design: docs/design/ISLANDS.md, game 1.
// Rub the sand away with a finger, find a bone, put it where it belongs; when the skeleton is whole the dinosaur wakes.
//   Level 1  one bone at a time, one place for it
//   Level 2  two bones in every dig, two places to choose from
//   Level 3  other things are buried too: bones go on the frame, the rest goes in the bucket
// The digging has its own pointer handling (the sand answers in the very event that moves the finger, any number of
// fingers, whatever the round is doing); carrying a bone uses the engine's drag. dig-sand.js is the sand, dig-bones.js the
// bones, places and skin, dig-sound.js the sounds.
import * as T from '../three.js';
import { Lesson } from '../engine/lesson.js';
import { camera, project, screenToPlaneZ, screenRadius, setCamera } from '../engine/stage.js';
import { input } from '../engine/input.js';
import { fx } from '../engine/fx.js';
import { Ease } from '../engine/tween.js';
import { hushEffects } from '../engine/audio.js';
import { setFace, blink } from '../engine/faces.js';
import { scMesh } from '../engine/scenery.js';
import { propModel } from '../engine/prop-models.js';
import { makeSand, fingerOnSand, DEPTH } from './dig-sand.js';
import { SPECIES, NAMES, TOYS, boneMesh, boneThing, toyThing, ghostBone, glowRound, setGround, makeSkin } from './dig-bones.js';
import { dsfx } from './dig-sound.js';

const TILT = 0.42, TRAY = new T.Vector3(0, 1.0, 2.75);   // the sand box, propped up toward her
const FY = 1.5, FZ = -0.45, S = 1.35;                    // the stone's top, the dinosaur's place on it, its size
const BRUSH = 0.36;                                      // her fingertip in the sand
const WAY = [14, 12, 12];                                // about how far she rubs (in tray units, 150 px each) to free one thing, per level
const canvas = document.getElementById('c');
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const _v = new T.Vector3(), _p = new T.Vector3(), _q = new T.Quaternion(), _e = new T.Euler();
const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1);
// a bone lies on its side: its nose end to the right, its back away from her, its left flank up
const LAY = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0, -1, 0), new T.Vector3(0, 0, -1), new T.Vector3(1, 0, 0)));
const LAYS = new T.Quaternion().setFromAxisAngle(X, 0.45).multiply(LAY); // the head: rolled a little, so its sleeping face shows
const LEAN = new T.Quaternion().setFromAxisAngle(X, -1.05); // other things lie on their backs
const LAYB = new T.Quaternion().setFromAxisAngle(X, -1.36); // a pair of legs: on its back, toes up, feet toward her

export default class DigLesson extends Lesson {
  get sp() { return SPECIES[this.level]; }
  get totalRounds() { return this.sp.rounds.length; }

  // ---------------------------------------------------------------- the stage
  build() {
    const sp = this.sp, root = this.root;
    this.phase = 'dig';
    this.things = []; this.ghosts = {}; this.placed = 0;
    this.total = sp.rounds.flat().length;
    this.fingers = new Map(); this.at = { x: innerWidth / 2, y: innerHeight / 2 };
    this.rubT = 0; this.rubV = 0; this.rubD = 0; this.checkT = 0; this.stroke = 0; this.strokeT = 0; this.rev = 0; this.revTo = 0;
    this.shown = {}; this.told = '';

    const tray = this.tray = new T.Group();
    tray.position.copy(TRAY); tray.rotation.x = TILT;
    tray.add(scMesh('prop_dig_tray', 'prop_dig_tray', { ink: 0.022 }), scMesh('prop_dig_tray', 'pegs', { ink: 0.014 }));
    const sand = this.sand = makeSand([{ top: 0xdfb268, deep: 0xab7a44, floor: 0x8f6238 }, { top: 0xdbb988, deep: 0xae8354, floor: 0x916844 }, { top: 0xd8ab6c, deep: 0xa2713f, floor: 0x865a38 }][this.level]);
    tray.add(sand.mesh, sand.grains);
    root.add(tray);
    tray.updateMatrixWorld(true);
    this.trayInv = tray.matrixWorld.clone().invert();
    this.trayQ = tray.quaternion.clone();
    setGround(tray);

    const rock = new T.Group();
    rock.add(scMesh('prop_dig_rock', 'prop_dig_rock', { ink: 0.026 }), scMesh('prop_dig_rock', 'moss', { ink: 0.016 }));
    rock.position.set(0, FY, FZ); rock.scale.set(1.1, 1, 1.28);
    const shell = scMesh('prop_dig_bones', 'prop_dig_bones', { ink: 0 });
    root.add(rock);
    if (shell) { shell.rotation.set(0.1, 0.4, 0); shell.position.set(-1.95, FY + 0.03, FZ + 0.72); shell.scale.setScalar(0.5); root.add(shell); }

    const frame = this.frame = new T.Group();
    frame.position.set(0, FY, FZ); frame.rotation.y = sp.yaw; frame.scale.setScalar(S);
    this.rod = boneMesh(sp.kind, 'rod', 0.012); this.post = boneMesh(sp.kind, 'post', 0.014);
    frame.add(this.rod, this.post);
    // (they open lit and fade at once, so that nothing is prepared in the middle of a rub)
    for (const b of sp.bones) { const g = ghostBone(sp.kind, b); this.ghosts[b] = { g, k: 0.5, a: 0.2 }; frame.add(g); }
    root.add(frame);
    frame.updateMatrixWorld(true);
    this.middle = new T.Box3().setFromObject(frame).getCenter(new T.Vector3());

    const seat = (x) => { const g = new T.Group(); g.add(scMesh('prop_dig_rock', 'small', { ink: 0.024 }), scMesh('prop_dig_rock', 'mossS', { ink: 0.014 })); g.position.set(x, FY - 0.12, FZ + 0.1); root.add(g); return g; };
    seat(-4.35).rotation.y = 2.2;
    this.pip.position.set(-4.35, FY - 0.12, FZ + 0.1); this.pip.rotation.y = 0.5;
    this.pip.scale.setScalar(0.72); this.pip.userData.baseScale = 0.72;
    if (this.level === 2) {
      seat(3.95).scale.set(1.12, 1, 1.12);
      const b = this.bucket = propModel('prop_dig_pail');
      const fill = b.getObjectByName('fill')?.geometry;
      b.traverse((o) => { if (o.userData.outline && o.geometry === fill) o.visible = false; }); // (the sand in it needs no ink)
      b.position.set(3.95, FY - 0.12, FZ + 0.1);
      b.rotation.y = -0.25;
      root.add(b);
      this.bucketAt = b.position.clone().add(_v.set(0, 0.85, 0));
      this.bucketGlow = glowRound(b); this.bk = 0; this.bn = 0;
    }
    this.fit();
    this.bury(0, true);
    // the sleeping dinosaur is made (and drawn once, still quite bare) while the scene opens, so waking it never stutters
    this.skin = makeSkin(sp.kind, sp.dir);
    this.skin.set(0); frame.add(this.skin.g);
    this.s.wait(0.2).then(() => { if (this.phase === 'dig') this.skin.g.visible = false; });

    const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); this.offs.push(() => el.removeEventListener(ev, fn, opt)); };
    // (window, capture: this runs before the engine moves a dragged bone, so the bone always gets this event's finger)
    on(window, 'pointermove', (e) => { if (e.isTrusted) { this.at.x = e.clientX; this.at.y = e.clientY; } }, true);
    on(window, 'pointerdown', (e) => { if (e.isTrusted) { this.at.x = e.clientX; this.at.y = e.clientY; } }, true);
    on(canvas, 'pointerdown', (e) => this.touchDown(e));
    on(canvas, 'pointermove', (e) => this.touchMove(e));
    on(canvas, 'pointerup', (e) => this.touchUp(e));
    on(canvas, 'pointercancel', (e) => this.touchUp(e));
    on(window, 'resize', () => { if (this.phase === 'dig') this.fit(); });
    dsfx.sand(0);
  }

  // The closest view that holds the whole tray, the whole dinosaur under the caption, Pip and the bucket.
  fit() {
    const dir = new T.Vector3(0, -0.262, -1).normalize(), from = new T.Vector3(0, 4.28, 8.9);
    const wide = this.level === 2 ? 5.0 : 0;
    const pts = [[-3.5, 0.17, 1.7], [3.5, 0.17, 1.7]].map((p) => this.tray.localToWorld(new T.Vector3(...p)));
    const side = [new T.Vector3(-5.0, FY + 0.6, FZ), new T.Vector3(wide || 2.2, FY + 0.6, FZ)];
    const top = new T.Box3().setFromObject(this.frame).max.y;
    const head = new T.Vector3(0, top, FZ), foot = this.tray.localToWorld(new T.Vector3(0, 0.0, 1.76));
    const ndc = new T.Vector3();
    for (let i = 0; i < 40; i++) {
      const pos = from.clone().addScaledVector(dir, -i * 0.12);
      setCamera(pos, pos.clone().addScaledVector(dir, 10));
      camera.updateProjectionMatrix();
      const ok = pts.every((p) => Math.abs(ndc.copy(p).project(camera).x) < 0.985) && side.every((p) => Math.abs(ndc.copy(p).project(camera).x) < 0.99)
        && ndc.copy(head).project(camera).y < 0.77 && ndc.copy(foot).project(camera).y > -0.985;
      if (ok) break;
    }
  }

  // ---------------------------------------------------------------- burying
  // where a thing lies: tray-space x, z, height of its middle, and its turn on the sand
  poseIn(th, y, turn = th.turn, out = th.obj) {
    out.position.set(th.x, y, th.z).applyMatrix4(this.tray.matrixWorld);
    out.quaternion.copy(this.trayQ).multiply(_q.setFromAxisAngle(Y, turn)).multiply(!th.bone ? LEAN : th.back ? LAYB : th.id === 'skull' ? LAYS : LAY);
  }
  flat(th, k) { th.squash.scale[th.flatAxis] = mix(th.s0, 1, k); }

  bury(r, now = false) {
    const sand = this.sand;
    sand.clearBuried();
    this.digR = r; this.digT = 0;
    const list = this.sp.rounds[r].map(([id, x, z, turn], i) => {
      const th = TOYS[id] ? toyThing(id) : boneThing(this.sp.kind, id);
      Object.assign(th, { x, z, turn, n: i + 1, r, state: 'buried', wrong: 0, wig: 0, k: 0, q: new T.Quaternion(), off: { x: 0, y: 0 } });
      th.S = th.bone ? S : 1;
      th.obj.scale.setScalar(th.S);
      th.reach = (Math.max(th.size.y, th.wide) * th.S) / 2;
      th.s0 = Math.min(1, (th.back && th.bone ? 0.72 : 0.6) / (th.size[th.flatAxis] * th.S));
      this.flat(th, 0);
      this.root.add(th.obj);
      // just deep enough that its highest parts stand out of the smooth sand: enough to see that something is there, and what
      this.poseIn(th, -0.25);
      sand.bury(th.obj, th.n, this.trayInv);
      th.y = -0.25 + (1.12 - sand.reach(th.n, th.id === 'skull' ? 0.34 : /plates|tail/.test(th.id) || !th.bone ? 0.28 : 0.16)) * DEPTH;
      sand.unbury(th.n);
      this.poseIn(th, th.y);
      sand.bury(th.obj, th.n, this.trayInv);
      return th;
    });
    this.things = this.things.filter((t) => t.state === 'placed' || t.state === 'flying').concat(list);
    const lie = list.map((t) => ({ n: t.n, x: t.x, z: t.z, r: t.reach, way: WAY[this.level] * (t.id === 'skull' ? 1.5 : t.bone ? 1 : 1.2) }));
    sand.rake(now ? 0 : 0.85, lie);
    sand.settle(lie, BRUSH, 0.6);
    if (!now) {
      // the old holes run full first; then the next bone pushes its tip up through the smooth sand
      for (const t of list) { t.rise = 1; this.poseIn(t, t.y - 0.55); t.obj.visible = false; }
      this.s.wait(0.4).then(() => { for (const t of list) t.obj.visible = true; return this.s.anim(0.45, (e) => { for (const t of list) if (t.state === 'buried') { t.rise = 1 - e; } }, Ease.out); });
    } else for (const t of list) t.rise = 0;
  }

  // ---------------------------------------------------------------- her fingers
  touchDown(e) {
    if (!e.isTrusted) return;
    if (input.dragging() && this.held) return;
    const f = { x: e.clientX, y: e.clientY, p: null };
    this.fingers.set(e.pointerId, f);
    this.goPending = false; // she has started: no late Go! badge
    if (this.phase !== 'dig') { this.pet(f, 0); return; }
    f.p = fingerOnSand(this.tray, f.x, f.y);
    if (f.p) this.rub(f.p, f.p, true);
  }
  touchMove(e) {
    const f = this.fingers.get(e.pointerId);
    if (!f || !e.isTrusted) return;
    this.idle = 0; this.ladder = Math.min(this.ladder, 0);
    if (this.held) { f.p = null; return; }
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    if (!list.length) list.push(e);
    for (const c of list) {
      const d = Math.hypot(c.clientX - f.x, c.clientY - f.y);
      f.x = c.clientX; f.y = c.clientY;
      if (this.phase !== 'dig') { this.pet(f, d); continue; }
      const p = fingerOnSand(this.tray, f.x, f.y);
      if (p) this.rub(f.p || p, p);
      f.p = p;
    }
  }
  touchUp(e) { if (e.isTrusted) this.fingers.delete(e.pointerId); }

  // the finger goes from a to b over the sand
  rub(a, b, pat = false) {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (!d && !pat) return;
    const moved = this.sand.dig(a.x, a.z, b.x, b.z, BRUSH, pat);
    this.rubD += d + (pat ? 0.3 : 0); this.rubAt = b;
    this.rubV = Math.min(1, this.rubV + d * 0.55 + Math.min(0.35, moved * 0.004));
    this.rubT = 0.12;
  }

  // ---------------------------------------------------------------- a bone works loose
  look() {
    // how much of it must show: 60 %, and less the longer she has been rubbing
    const need = Math.max(0.32, 0.6 - 0.04 * Math.max(0, this.digT - 5));
    for (const th of this.things) if (th.state === 'buried' && !th.rise) { th.seen = this.sand.seen(th.n) / need; if (th.seen >= 1) this.free(th); }
  }
  async free(th) {
    th.state = 'popping';
    this.sand.release(th.n);
    this.sand.burst(th.x, th.z, th.reach * 0.8);
    dsfx.free();
    const y0 = th.y, y1 = th.y + 0.1;
    let shed = 0;
    await this.s.anim(0.5, (_, p) => {
      const up = 4 * p * (1 - p);
      this.poseIn(th, mix(y0, y1, p) + up * 0.42, th.turn + Math.sin(p * Math.PI * 3) * 0.13 * (1 - p));
      if (p < 0.6 && (shed += 1) % 2) this.sand.shed(th.x, 0.1 + up * 0.3, th.z, th.reach * 1.3);
    });
    if (this.dead) return;
    th.y = y1; this.poseIn(th, th.y);
    dsfx.pat();
    th.state = 'free'; this.loose = th; th.home = th.obj.position.clone(); th.freeQ = th.obj.quaternion.clone(); th.freeT = 0;
    th.choices = this.placesFor(th);
    th.drag = input.addDrag(th.obj, {
      radius: Math.max(0.55, th.reach * 0.85), magnet: 0, sound: () => dsfx.lift(),
      zones: () => th.choices, onPick: () => this.pick(th), onMove: () => this.carry(th, 0), onDrop: (z, o) => this.drop(th, z, o),
    });
    this.idle = 0; this.ladder = 0;
    if (!this.held) this.tell();
    // her finger is still on it: the bone comes along, no need to lift and press again
    const c = project(th.obj.position), r = Math.max(screenRadius(th.obj.position, th.reach), 50);
    for (const [id, f] of this.fingers) if (!this.held && Math.hypot(f.x - c.x, f.y - c.y) < r) { this.hand(id, f); break; }
    // the first bone, and the first thing for the bucket: the hand shows where it goes
    const kind = th.bone ? 'bone' : 'toy';
    if (!this.held && !this.shown[kind]) { this.shown[kind] = true; this.playDemo(); }
    this.digT = 0;
  }
  // pass a finger that is already down to the engine's drag
  hand(id, f) {
    const ev = (type) => canvas.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: f.x, clientY: f.y, bubbles: true, cancelable: true, pointerType: 'touch', width: 1, height: 1 }));
    ev('pointercancel'); ev('pointerdown');
  }

  // ---------------------------------------------------------------- carrying
  spot(id) { // where a bone belongs, in the world
    const g = this.ghosts[id].g;
    return new T.Box3().setFromObject(g).getCenter(new T.Vector3());
  }
  placesFor(th) {
    const open = this.sp.bones.filter((b) => !this.things.some((t) => t.id === b && t.state === 'placed'));
    const zone = (id) => { const pos = id === 'bucket' ? this.bucketAt : this.spot(id); return { id, pos, right: id === (th.bone ? th.id : 'bucket'), radius: this.level === 0 ? 1.7 : id === 'bucket' ? 1.05 : 0.95 }; };
    let ids = [];
    if (th.bone) ids.push(th.id);
    if (!th.wrong && (this.level === 1 || th.r > 0)) { // (on Level 3 the first two things show just their own place)
      // a second place: the other bone of this dig, or the next one still missing
      const mates = this.things.filter((t) => t.r === th.r && t !== th && t.bone && t.state !== 'placed').map((t) => t.id);
      const other = this.level > 0 && (mates[0] || open.find((b) => b !== th.id && b !== 'skull') || open.find((b) => b !== th.id));
      if (other) ids.push(other);
      if (this.bucket) ids.push('bucket');
    } else if (!th.bone) ids = ['bucket'];
    return ids.map(zone);
  }
  pick(th) {
    th.state = 'held'; th.token = null; th.wig = 0;
    this.held = th; this.loose = th;
    this.shown[th.bone ? 'bone' : 'toy'] = true;
    for (const f of this.fingers.values()) f.p = null;
    fx.clearHands();
    th.choices = this.placesFor(th);
    const c = project(th.obj.position);
    th.off.x = c.x - this.at.x; th.off.y = c.y - this.at.y;
    th.lean = 0; th.px = this.at.x;
    this.tell(); // the words are always about the thing in her hand
  }
  // The bone rides on her finger. Low down it is over the sand; as it goes up it moves back to stand in front of the frame,
  // and turns upright, the way it will sit there.
  carry(th, dt) {
    if (th.state !== 'held') return;
    const m = Math.min(innerWidth, innerHeight), e = Math.min(1, dt * 11);
    th.k += (1 - th.k) * e;
    th.off.x += (0 - th.off.x) * e; th.off.y += (-0.045 * m - th.off.y) * e;
    let sx = this.at.x + th.off.x, sy = this.at.y + th.off.y, near = null, nq = 1.15;
    for (const z of th.choices) {
      const c = project(z.pos), r = Math.max(screenRadius(z.pos, z.radius), m * 0.16), q = Math.hypot(c.x - this.at.x, c.y - this.at.y) / r;
      if (q < nq) { nq = q; near = z; z.sx = c.x; z.sy = c.y; }
    }
    this.near = near;
    if (near) { const w = 0.34 * smooth((1.15 - nq) / 0.6); sx = mix(sx, near.sx, w); sy = mix(sy, near.sy, w); }
    const lowY = project(th.home).y, highY = project(this.middle).y;
    const f = smooth((lowY - sy) / Math.max(40, lowY - highY)), z = mix(th.home.z + 0.35, FZ + 1.45, f);
    // never past the window's edge, and never into the sand: a low finger draws it toward the front of the tray instead
    const edge = Math.min(screenRadius(th.obj.position, th.reach * 1.04 + 0.15) + 8, innerWidth * 0.3), corner = m * 0.15;
    sx = clamp(sx, edge, innerWidth - edge);
    // (and it slides under the two round buttons in the top corners, not over them)
    const under = smooth(Math.max(corner - (sx - edge), sx + edge - (innerWidth - corner)) / 70);
    sy = clamp(sy, edge + corner * 0.9 * under, innerHeight - edge);
    const over = (zz) => TRAY.y + (TRAY.z - zz) * Math.tan(TILT) + th.size.y * th.S * 0.5 * th.k + 0.06;
    let p = screenToPlaneZ(sx, sy, z);
    if (!p) return;
    if (p.y < over(z)) {
      let a = z, b = TRAY.z + 1.7;
      for (let i = 0; i < 8; i++) { const c = (a + b) / 2; if (screenToPlaneZ(sx, sy, c).y < over(c)) a = c; else b = c; }
      p = screenToPlaneZ(sx, sy, b); p.y = Math.max(p.y, over(b));
    }
    th.obj.position.copy(p);
    if (dt > 0) { const vx = (this.at.x - th.px) / Math.max(dt, 0.004) / m; th.px = this.at.x; th.lean += (clamp(-vx * 0.16, -0.3, 0.3) - th.lean) * Math.min(1, dt * 9); }
    this.pose(th);
  }
  uprightQ(th) { return th.bone ? _q.setFromAxisAngle(Y, this.sp.yaw) : _q.setFromEuler(_e.set(0.1, 0.35, 0)); }
  pose(th) {
    th.obj.quaternion.copy(th.freeQ).slerp(this.uprightQ(th), smooth(th.k));
    if (th.lean) th.obj.quaternion.premultiply(_q.setFromAxisAngle(Z, th.lean));
    this.flat(th, smooth(th.k));
  }

  drop(th, zone, { tapped = false } = {}) {
    this.held = null; this.near = null;
    if (th.state === 'placed' || th.state === 'flying') return;
    this.pose(th);
    if (tapped) { this.back(th); this.showMe(th); return; }
    if (!zone) { this.back(th); return; }
    if (zone.right) this.put(th); else this.no(th, zone);
  }
  // a tap never does the job: the thing gives a wiggle, and the hand shows how it is carried
  showMe(th) {
    this.loose = th; th.wig = 1; this.tell();
    fx.clearHands(); this.showHint(false);
  }
  // back to where it lay
  async back(th) {
    th.state = 'free';
    const tok = (th.token = {}), from = th.obj.position.clone(), k0 = th.k, far = from.distanceTo(th.home);
    await this.s.anim(far < 0.4 ? 0.2 : clamp(0.3 + far * 0.1, 0.42, 0.9), (e, p) => {
      if (th.token !== tok) return;
      th.k = k0 * (1 - e); th.lean *= 0.85;
      th.obj.position.lerpVectors(from, th.home, e); th.obj.position.y += Math.sin(p * Math.PI) * Math.min(0.5, far * 0.22);
      this.pose(th);
    }, Ease.inOut);
    if (th.token !== tok || this.dead) return;
    if (far > 0.4) dsfx.pat();
  }
  async no(th, zone) {
    th.wrong++;
    th.state = 'free';
    const tok = (th.token = {}), o = th.obj, p0 = o.position.clone();
    this.loose = th;
    this.redirect(th.wrong > 1 ? this.promptText() : 'Try another place!', {}); this.told = '';
    th.choices = this.placesFor(th);
    if (zone.id === 'bucket') this.nudgeBucket();
    // it bumps the place, shakes its head and goes back to the sand
    await this.s.anim(0.42, (_, p) => {
      if (th.token !== tok) return;
      o.position.set(p0.x + Math.sin(p * Math.PI * 5) * 0.1 * (1 - p), p0.y + Math.sin(p * Math.PI) * 0.1, p0.z);
      th.lean = Math.sin(p * Math.PI * 5) * 0.12 * (1 - p); this.pose(th);
    });
    if (th.token === tok && !this.dead) this.back(th);
  }
  sayNo() {} // (the bone does its own)
  makeErrorless() { for (const t of this.things) if (t.state === 'free') { t.wrong = Math.max(1, t.wrong); t.choices = this.placesFor(t); } }

  // ---------------------------------------------------------------- it fits
  async put(th) {
    th.state = 'flying'; th.token = null;
    if (th.drag) { input.remove(th.drag); th.drag = null; }
    const o = th.obj, from = o.position.clone(), q0 = o.quaternion.clone(), k0 = th.k, i = this.placed++;
    this.clearHints(); fx.clearHands();
    // everything in this dig is found and home: the sand fills up again while she looks at the bone
    const last = !this.things.some((t) => t.r === th.r && t !== th && t.state !== 'placed' && t.state !== 'flying');
    if (last && th.r + 1 < this.totalRounds) this.bury(th.r + 1);
    if (th.bone) {
      const to = this.frame.localToWorld(th.centre.clone()), q1 = new T.Quaternion().setFromAxisAngle(Y, this.sp.yaw), d = from.distanceTo(to);
      await this.s.anim(clamp(0.2 + d * 0.085, 0.24, 0.65), (e, p) => {
        o.position.lerpVectors(from, to, e); o.position.z += Math.sin(p * Math.PI) * 0.25;
        o.quaternion.copy(q0).slerp(q1, Math.min(1, e * 1.2));
        this.flat(th, mix(smooth(k0), 1, Math.min(1, e * 1.5)));
      }, (t) => t * t * (3 - 2 * t));
      if (this.dead) return;
      o.position.copy(to); o.quaternion.copy(q1); this.flat(th, 1);
      this.frame.attach(o);
      dsfx.click(i, this.total);
      this.jolt(0.03);
    } else {
      // over the rim, and down into its own seat in the bucket's sand, where it stays for good
      // (it rides with the bucket from here on, however that leans or gives)
      const s = TOYS[th.id].sit, to = new T.Vector3(s[0], s[1], s[2]), over = to.clone(); over.y += 0.8;
      this.bucket.attach(o);
      const f0 = o.position.clone(), r0 = o.quaternion.clone(), q1 = new T.Quaternion().setFromEuler(new T.Euler(s[3], s[4], s[5]));
      await this.s.anim(clamp(0.18 + f0.distanceTo(over) * 0.11, 0.26, 0.8), (e) => { o.position.lerpVectors(f0, over, e); o.quaternion.copy(r0).slerp(q1, e); this.flat(th, mix(smooth(k0), 1, e)); }, Ease.inOut);
      await this.s.anim(0.24, (e) => o.position.lerpVectors(over, to, e), Ease.in);
      if (this.dead) return;
      dsfx.drop(); this.nudgeBucket();
      o.traverse((m) => { m.castShadow = false; }); // (up there its shadow would only fall behind the bucket)
    }
    th.state = 'placed';
    for (const t of this.things) if (t.state === 'free') t.choices = this.placesFor(t);
    if (!last) {
      // one more thing in this dig: a look at what she did, then straight on to the other one
      if (th.bone) { this.say(NAMES[th.id], { voice: false }); await this.wait(0.8); if (this.dead) return; }
      this.told = '';
      if (this.phase === 'dig' && !this.held) { this.tell(); this.nudge(); }
      return;
    }
    while (this.busy && !this.dead) await this.wait(0.05);
    if (this.dead) return;
    this.success(o.getWorldPosition(new T.Vector3()), th.bone ? NAMES[th.id] : '', th.r + 1 < this.totalRounds ? { payoff: this.wait(0.3), still: 0.3 } : { payoff: this.wait(0.1), still: 0.1 });
  }
  // the whole frame answers a bone going in
  jolt(a) {
    const f = this.frame, tok = (this.joltTok = {});
    this.s.anim(0.42, (_, p) => { if (this.joltTok === tok) f.rotation.z = Math.sin(p * Math.PI * 4) * a * (1 - p) ** 2; }).then(() => { if (this.joltTok === tok) f.rotation.z = 0; });
  }
  nudgeBucket() { if (this.bucket) input.press(this.bucket, 110); }

  // ---------------------------------------------------------------- rounds, words, hints
  startRound() { this.told = ''; this.cue(); this.told = this.promptText(); }
  // the loose thing that matters now: the one in her hand, else the one she touched last, else the one that came up last
  freeThing() {
    if (this.held) return this.held;
    return this.loose?.state === 'free' ? this.loose : this.things.find((t) => t.state === 'free');
  }
  tell() { const t = this.promptText(); if (t !== this.told) { this.told = t; this.prompt(); } }
  promptText() {
    const t = this.freeThing();
    if (!t) return this.phase === 'dig' ? 'Rub the sand!' : 'Stroke the dinosaur!';
    return t.bone ? 'Put the bone on!' : 'Put it in the bucket!';
  }
  showHint() {
    const t = this.freeThing();
    if (t) {
      const z = t.choices.find((c) => c.right);
      fx.ghostPath([t.obj.position.clone(), z.pos.clone()], { mode: 'drag' });
      return;
    }
    const b = this.things.find((x) => x.state === 'buried');
    if (!b) return;
    // the hand rubs to and fro along what is still hidden
    const c = this.sand.hidden(b.n) || b, w = Math.min(1.1, b.reach), at = (x, z) => this.tray.localToWorld(new T.Vector3(clamp(x, -2.9, 2.9), 0, clamp(z, -1.2, 1.2)));
    fx.ghostPath([at(c.x - w, c.z + 0.25), at(c.x + w, c.z + 0.05), at(c.x - w, c.z - 0.15), at(c.x + w, c.z - 0.35)], { mode: 'drag' });
  }
  nudge() {
    const t = this.freeThing() || this.things.find((x) => x.state === 'buried');
    if (!t) return;
    t.wig = 1;
    if (t.state === 'buried') { const h = this.sand.hidden(t.n); if (h) this.sand.burst(h.x, h.z, 0.2, 6); }
  }
  mash() { input.unlock(); if (this.phase !== 'dig') input.lock(1e5); } // quick little pats are digging too

  // a touch that is not on a loose bone: a place she taps, a bone that is already up, or someone to poke
  pokeAt(x, y) {
    if (this.dead) return false;
    if (this.phase !== 'dig') return (this.awake || this.growing) && this.onDino(x, y) ? true : super.pokeAt(x, y); // (stroking is its answer)
    if (fingerOnSand(this.tray, x, y, 0.1)) return true;
    const loose = this.things.filter((t) => t.state === 'free');
    if (loose.length && !input.locked()) {
      // near one of its places: she has to bring it, a tap only shows how
      const near = loose.some((t) => t.choices.some((z) => { const c = project(z.pos); return Math.hypot(c.x - x, c.y - y) < Math.max(screenRadius(z.pos, Math.min(1, z.radius)), Math.min(innerWidth, innerHeight) * 0.09); }));
      if (near) { this.showMe(this.freeThing()); return true; }
    }
    let hit = null, hd = 1;
    for (const t of this.things) if (t.state === 'placed') {
      t.obj.getWorldPosition(_v);
      const c = project(_v), d = Math.hypot(c.x - x, c.y - y) / Math.max(24, screenRadius(_v, t.reach));
      if (d < hd) { hd = d; hit = t; }
    }
    if (hit) { if (hit.bone) hit.wig = 1; else this.nudgeBucket(); dsfx.lift(); return true; }
    return super.pokeAt(x, y);
  }

  // ---------------------------------------------------------------- every frame
  update(dt, t) {
    this.sand.tick(dt);
    if (this.phase === 'dig') {
      if (this.rubT > 0) { this.rubT -= dt; this.digT += dt; }
      this.rubV *= Math.exp(-dt * 7);
      dsfx.sand(this.rubT > 0 && !this.held ? 0.15 + this.rubV : 0);
      if ((this.checkT -= dt) <= 0) { this.checkT = 0.07; this.look(); }
    }
    if (this.held) this.carry(this.held, dt);
    for (const th of this.things) {
      if (th.state === 'buried') {
        // it rocks under her rubbing, more the looser it is
        const near = this.rubT > 0 && th.seen > 0.3 && Math.hypot(this.rubAt.x - th.x, this.rubAt.z - th.z) < th.reach + 0.3;
        th.rock = (th.rock || 0) + ((near ? th.seen : 0) - (th.rock || 0)) * Math.min(1, dt * 9);
        const w = (th.wig > 0 ? Math.sin(th.wig * 22) * 0.06 * th.wig : 0) + Math.sin(this.rubD * 5) * 0.045 * th.rock;
        if (th.rise > 0 || th.wig > 0 || th.rock > 0.01 || th.moved) { this.poseIn(th, th.y - 0.55 * (th.rise || 0) + Math.abs(w) * 0.5, th.turn + w); th.moved = th.wig > 0 || th.rise > 0 || th.rock > 0.01; if (th.rise < 0.01) th.rise = 0; }
      } else if (th.state === 'free' && !th.token) this.breatheOn(th, dt, t);
      else if (th.state === 'free') { if (th.obj.position.distanceTo(th.home) < 0.001) th.token = null; }
      else if (th.state === 'placed' && (th.wig > 0 || th.moved)) { th.obj.rotation.x = th.wig > 0 ? Math.sin(th.wig * 20) * 0.07 * th.wig : 0; th.moved = th.wig > 0; }
      if (th.wig > 0) th.wig = Math.max(0, th.wig - dt * 1.5);
    }
    this.lightPlaces(dt, t);
    if (this.phase !== 'dig') this.living(dt, t);
  }
  // a loose bone that waits for her rocks gently every couple of seconds
  breatheOn(th, dt) {
    th.freeT += dt;
    const c = th.freeT % 2.6, p = c > 1.7 ? (c - 1.7) / 0.9 : 0, w = Math.sin(p * Math.PI * 4) * 0.055 * Math.sin(p * Math.PI) + (th.wig > 0 ? Math.sin(th.wig * 22) * 0.12 * th.wig : 0);
    th.k = 0; th.lean = 0; this.flat(th, 0);
    this.poseIn(th, th.y + Math.abs(w) * 0.8, th.turn + w);
  }
  // the pale shapes and the bucket: the places for the thing she has now breathe, the one that fits
  // most clearly, and the one under her hand is brightest
  lightPlaces(dt, t) {
    const now = this.phase === 'dig' ? this.freeThing() : null, on = now ? now.choices : [];
    for (const [id, g] of Object.entries(this.ghosts)) {
      if (!g.g.visible) continue;
      const th = this.things.find((x) => x.id === id), gone = th && (th.state === 'placed' || th.state === 'flying'), at = !gone && on.find((z) => z.id === id), lit = !!at, hot = lit && this.near && this.near.id === id;
      const want = hot ? 1.15 : lit ? (0.68 + 0.3 * Math.sin(t * 3.4)) * (at.right ? 1 : 0.42) : 0;
      g.k += (want - g.k) * Math.min(1, dt * 8);
      g.a += ((gone || this.phase !== 'dig' ? 0 : 0.3) - g.a) * Math.min(1, dt * 7);
      g.g.userData.set(g.a, g.k);
      if (gone && g.a < 0.004) g.g.visible = false;
    }
    if (this.bucket) {
      // the bucket lights up the same way, and leans over to meet what she brings
      const at = on.find((z) => z.id === 'bucket'), lit = !!at, hot = lit && this.near?.id === 'bucket', b = this.bucket;
      this.bk += ((hot ? 1.15 : lit ? (0.75 + 0.3 * Math.sin(t * 3.4)) * (at.right ? 1 : 0.42) : 0) - this.bk) * Math.min(1, dt * 8);
      this.bn += ((hot ? 1 : 0) - this.bn) * Math.min(1, dt * 9);
      this.bucketGlow(this.bk);
      b.rotation.z = 0.07 * this.bn;
    }
  }

  // ---------------------------------------------------------------- the dinosaur wakes
  onFinale() {
    this.phase = 'wake'; this.told = '';
    // how far the skin has to come to cover each bone
    const d = this.sp.dir;
    for (const t of this.things) if (t.bone) t.under = t.centre.z * d[0] + t.centre.y * d[1] + (t.size.z * d[0] + t.size.y * d[1]) / 2 + 0.14;
    dsfx.sand(0);
    for (const f of this.fingers.values()) f.p = null;
    this.sand.rest();
  }
  creationView() {
    const h = (this.skin?.g.userData.height || 2.4) * S, cy = FY + h * 0.48, wide = this.level === 2 && this.bucket;
    // wide enough for Pip on his stone (and the bucket on its own)
    const need = Math.max(h * 0.5 / 0.6, (wide ? 5.3 : 4.1) / (camera.aspect * 0.97));
    const d = need / Math.tan((camera.fov * Math.PI) / 360), x = wide ? 0 : -1.0;
    return { pos: new T.Vector3(x, cy + d * 0.12, FZ + d), look: new T.Vector3(x, cy + h * 0.06, FZ), dur: 1.0 };
  }
  async showOff() {
    hushEffects(0.25, { cut: true });
    const v = this.creationView(), sk = this.skin, u = sk.g.userData, f = this.frame;
    this.glideCamera(v.pos, v.look, v.dur);
    // the skeleton gives itself a shake
    await this.wait(0.1);
    dsfx.rattle();
    for (const t of this.things) if (t.bone) t.wig = 0.7;
    await this.s.anim(0.55, (_, p) => { f.rotation.z = Math.sin(p * Math.PI * 7) * 0.045 * Math.sin(p * Math.PI); });
    f.rotation.z = 0;
    // she rubs the bones, and the skin grows from tail to nose just as far as she has rubbed
    this.growing = true; this.quietT = 9; this.awayT = 0;
    this.say('Rub the bones!');
    await new Promise((res) => { this.grown = res; });
    if (this.dead) return;
    this.growing = false; fx.clearHands();
    sk.done();
    for (const t of this.things) if (t.bone) t.obj.visible = false;
    this.rod.visible = false;
    this.s.tween(this.post.position, { y: -1.15 }, 0.5, Ease.inOut).then(() => { this.post.visible = false; });
    this.awake = true;
    this.say('Stroke the dinosaur!');
    // a yawn and a stretch, then it sees her
    const o = u.pose;
    setFace(sk.face, 'yawn');
    await this.s.anim(0.75, (_, p) => { const e = Math.sin(p * Math.PI); o.k = 0.05 * e; o.hx = -0.2 * e; });
    o.k = o.hx = 0;
    setFace(sk.face, 'happy'); blink(sk.face, 2);
    this.s.tween(f.rotation, { y: 0.5 }, 1.0, Ease.inOut);
    await this.wait(0.2);
  }
  // the hand rubs to and fro over the skeleton
  rubDemo() {
    const c = this.middle, at = (x, y) => new T.Vector3(c.x + x, c.y + y, FZ + 0.9);
    fx.ghostPath([at(-1.0, -0.1), at(0.9, 0.1), at(-0.9, 0.25), at(0.9, 0.4)], { mode: 'drag' });
  }
  async admire() {
    const g = this.skin.g, head = () => { g.userData.head.getWorldPosition(_p); return _p.clone().add(_v.set(0, 0.45, 0.4)); };
    this.s.wait(0.7).then(() => { if (!this.strokeT && !this.dead) { const h = head(); fx.ghostPath([h.clone().add(new T.Vector3(-0.6, 0.35, 0)), h.clone().add(new T.Vector3(0.6, 0.35, 0)), h.clone().add(new T.Vector3(-0.6, 0.2, 0)), h.clone().add(new T.Vector3(0.6, 0.2, 0))], { mode: 'drag' }); } });
    let q = 0;
    for (let s = 0; s < 14 && !this.dead; s += 0.25) { await this.wait(0.25); q = this.stroke > 0.05 || this.fingers.size ? 0 : q + 0.25; if (s >= 5.5 && q >= 1.5) break; }
    setFace(this.skin.face, 'joy');
    this.phase = 'photo'; dsfx.purr(0);
    await this.wait(0.3);
  }
  onDino(x, y) { const c = project(this.middle); return Math.hypot(x - c.x, y - c.y) < screenRadius(this.middle, 1.9); }
  // Her finger on the dinosaur (or on the skeleton while its skin grows): d = pixels moved.
  pet(f, d) {
    if (this.phase === 'photo') return;
    if (!this.onDino(f.x, f.y)) return;
    fx.clearHands();
    this.strokeT += d + 1; this.quietT = 0; this.awayT = 0;
    if (this.growing) this.revTo = Math.min(1, this.revTo + (d ? d / (Math.min(innerWidth, innerHeight) * 3.4) : 0.05));
    if (!this.growing && !this.awake) { // still bones: the ones under her finger clatter
      for (const t of this.things) if (t.bone && t.state === 'placed' && t.wig < 0.1) {
        t.obj.getWorldPosition(_v);
        const q = project(_v);
        if (Math.hypot(f.x - q.x, f.y - q.y) < screenRadius(_v, t.reach)) { t.wig = 0.8; dsfx.lift(); }
      }
    }
    this.stroke = Math.min(1, this.stroke + (d / Math.min(innerWidth, innerHeight)) * 2.2 + (d ? 0 : 0.35));
    this.petAt = { x: f.x, y: f.y };
  }
  living(dt, t) {
    const sk = this.skin, u = sk.g.userData;
    if (this.growing) {
      // nothing grows unless she rubs; the hand shows it again and again (only when she has long gone does it finish alone)
      if ((this.awayT += dt) > 30) this.revTo = Math.min(1, this.revTo + dt * 0.12);
      if ((this.quietT += dt) > (this.rubShown ? 4.5 : 0.3)) { this.quietT = 0; this.rubShown = true; this.rubDemo(); }
      this.rev += clamp((this.revTo - this.rev) * Math.min(1, dt * 7), 0, dt * 0.6);
      sk.set(this.rev);
      if (this.rev > 0.45 && !this.covered) { this.covered = true; for (const x of this.things) if (x.bone) x.obj.traverse((m) => { m.castShadow = false; }); } // (the skin throws the shadow now)
      if (this.revTo > 0 && !sk.g.visible) { sk.g.visible = true; if (this.level === 2) this.rod.visible = false; } // (the rex's rod is right inside its bones)
      for (const x of this.things) if (x.bone && x.obj.visible && sk.edge() > x.under) x.obj.visible = false; // (wholly inside: nobody sees it)
      if (this.rev > 0.985 && this.revTo >= 1) { sk.set(1); this.grown(); }
    }
    this.stroke = Math.max(0, this.stroke - dt * 0.55);
    if (!this.awake || this.phase === 'photo') return;
    const o = u.pose, k = this.stroke;
    dsfx.purr(k > 0.08 ? Math.min(1, k + 0.25) : 0);
    // it leans its head into her hand, eyes shut with pleasure
    u.head.getWorldPosition(_p); _p.y += 0.4;
    const h = project(_p), m = Math.min(innerWidth, innerHeight), a = this.petAt || h;
    const nx = clamp((a.x - h.x) / (m * 0.22), -1, 1), ny = clamp((a.y - h.y) / (m * 0.22), -1, 1), e = Math.min(1, dt * 6), on = smooth(k * 1.6);
    if (!u.poking) {
      o.hz += ((-0.26 * nx + Math.sin(t * 5) * 0.05) * on - o.hz) * e;
      o.hx += ((0.12 + 0.12 * ny) * on - o.hx) * e;
      o.hy += (0.18 * nx * on - o.hy) * e;
      o.bz += (-0.05 * nx * on - o.bz) * e;
      o.bk += (0.02 * on * Math.sin(t * 6) - o.bk) * e;
    }
    const want = k > 0.12 ? 'joy' : 'happy', emo = sk.face.userData.emotion;
    if (emo !== 'yawn' && emo !== want && (want === 'joy' || k < 0.02)) setFace(sk.face, want);
    if (k > 0.35 && t - (this.heartT || 0) > 1.1) { this.heartT = t; fx.float(_v.set(_p.x + 0.5 - Math.random(), _p.y + 0.75, _p.z + 0.3), '♥', { color: '#ff7a9a', size: 6 }); }
  }

  // ---------------------------------------------------------------- the automatic player
  get endWaiting() { return !!this.growing; } // (tools/autoplay.js: her part in the ending)
  endStep() { this.quietT = this.awayT = 0; this.stroke = 1; this.revTo = Math.min(1, this.revTo + 0.4); }
  autoStep(wrongFirst) {
    if (this.phase !== 'dig' || this.autoBusy || this.held) return;
    const free = this.things.find((t) => t.state === 'free' && !t.token);
    if (free && !this.busy) {
      const z = (wrongFirst && free.choices.find((c) => !c.right)) || free.choices.find((c) => c.right);
      this.drop(free, z);
      return;
    }
    const b = this.things.find((t) => t.state === 'buried' && !t.rise);
    if (!b) return;
    // one good rub, to and fro
    this.autoBusy = true;
    const c = this.sand.hidden(b.n) || b, w = b.reach;
    let last = null;
    this.s.anim(0.9, (_, p) => {
      if (b.state !== 'buried') { last = null; return; }
      const q = { x: clamp(c.x + Math.sin(p * Math.PI * 5) * w, -3, 3), z: clamp(c.z + (p - 0.5) * 1.5 * w, -1.35, 1.35) };
      this.rub(last || q, q); last = q;
    }).then(() => { this.autoBusy = false; });
  }

  dispose() { dsfx.stop(); this.sand?.dispose(); super.dispose(); }
}
