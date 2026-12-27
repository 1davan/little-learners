// Penguin shop (Snow Island). Design: docs/design/ISLANDS.md. Topics mt_RNRymbz5SO "Buying things", mt_SsS7GptD_o
// "What money is", mt_WcfaSfVT33 "One-to-one counting", mt_AzNSWFgtxC "Remembering visual forms".
// A friend comes to the shop with a picture list. She takes each thing over the scanner (beep!), it rides into the
// bag, she puts the coins in the till (clink), and hands over the bag. The friend uses the thing at once and stays.
//   Level 1: only the listed things are on the shelf; one coin.
//   Level 2: two or three things out of six; one coin for each thing.
//   Level 3: the list turns over after a look (tap it to peek); a price of 1 to 5 coins.
// How it is built:
//   - the hand (hand* below) is the game's own pointer layer: a held thing is placed under the finger in the pointer
//     event itself, with no spring in between, and things happen where she touches them: passing the light beeps,
//     reaching the slot drops the coin, reaching the friend gives the bag. Letting go early is fine too: a good lands
//     on the belt, which carries it the last bit. A tap never does the job: the thing hops where it stands, and the
//     hand shows the drag.
//   - shop-stage.js: room, furniture, list board. shop-goods.js: the goods and the rounds. shop-friends.js: customers.
import * as T from '../three.js';
import { Lesson } from '../engine/lesson.js';
import { makeAnimal, setFace } from '../engine/actors.js';
import { camera, project, screenRadius, screenToPlaneZ, setCamera } from '../engine/stage.js';
import { Ease } from '../engine/tween.js';
import { sfx } from '../engine/audio.js';
import { fx } from '../engine/fx.js';
import { cursor } from '../engine/cursor.js';
import { geo, basic } from '../engine/toon.js';
import { snd } from './shop-sound.js';
import { bake, makeGood, plan, GOODS, photoOf, biteOut } from './shop-goods.js';
import { Friend } from './shop-friends.js';
import * as S from './shop-stage.js';

const { CT, BELT_Y, BELT_Z, BAG, BAG_H, TILL, SLOT, RAIL_Y, RAIL_Z, COIN_R, LIT } = S;
const V = (x, y, z) => new T.Vector3(x, y, z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const HAND_Z = -0.03, GLASS = CT + 0.18;                // the plane a held good hangs in; how low it can go
const BAG_R = BAG.x + 0.68, TILL_L = TILL.x - 1.0;      // the bag's right side, the till's left side
const HAND_H = 0.155;                                    // the pointing hand's height, as a part of the screen's short side
const HERE = 0.42;                                       // which way a customer stands
const ENJOY = 2.4;                                       // how long a friend enjoys his thing, in seconds
const COMES = 0.16;                                      // a thing leaves the shelf when she moves, or holds on this long
const LOOK_T = 3;                                        // Level 3: how long the list shows
const COUNT = ['One!', 'Two!', 'Three!', 'Four!', 'Five!'], WORD = ['one', 'two', 'three', 'four', 'five'];
const _v = V(0, 0, 0), _w = V(0, 0, 0);

export default class ShopLesson extends Lesson {
  get totalRounds() { return 5; }

  // ================================================================ the scene
  build() {
    const lv = this.level;
    this.meadow.visible = false;
    S.light(lv);
    this.root.add((this.room = S.makeRoom(lv)));
    const F = (this.F = S.makeFurniture());
    this.root.add(F.group);
    this.board = new S.Board();
    this.root.add(this.board.group);
    // Penguin keeps the till
    const pg = (this.penguin = makeAnimal('penguin'));
    pg.position.copy(S.PENGUIN); pg.rotation.y = -0.22; pg.userData.noWalk = true; pg.scale.setScalar(1); pg.userData.baseScale = 1;
    this.root.add(pg);
    const stool = bake('prop_shopk_stool'); stool.position.set(S.PENGUIN.x, 0, S.PENGUIN.z); stool.scale.y = S.PENGUIN.y / 1.62; this.root.add(stool);
    const cap = bake('prop_shopk_cap', { ink: 0.018 });
    cap.position.set(0.02, 2.13, -0.04); cap.rotation.set(-0.1, 0, -0.07); cap.scale.setScalar(1.12);
    pg.add(cap); pg.updateMatrixWorld(true); pg.userData.head.attach(cap);
    // Pip has the best seat in the cosy corner
    this.pip.position.set(S.CORNER_X - 4.6, 0, 0.4); this.pip.rotation.y = 0.4;
    this.pip.scale.setScalar(0.72); this.pip.userData.baseScale = 0.72; this.pip.userData.noWalk = true;
    this.finaleRain = false;

    this.plan = plan(lv);
    this.friends = this.plan.map((r, i) => new Friend(this, r.who, i));
    for (const f of this.friends) f.skin();
    this.goods = []; this.coins = []; this.phase = 'open';
    this.held = null; this.trail = null;
    this.taught = new Set(); this.gapT = 0; this.gapMax = 0;
    this.crumbPool = [];
    this.views();
    setCamera(this.view.shop.pos, this.view.shop.look);
    this.camAt = 'shop';
    for (const R of this.plan) for (const id of [...R.list, ...(R.shelf || [])]) { photoOf(id); makeGood(id); }     // everything is ready before the curtain opens
    this.setOut(0);
    this.newBag();
    if (lv === 0) for (const [x, k] of [[-1.25, 1.15], [1.2, 1.15]]) { const j = bake('prop_k_jars', { ink: 0.018, scale: k }); j.position.set(x, S.SHELF_Y[1], S.SHELF_Z - 0.1); this.root.add(j); }
    const bit = makeGood('apple'); biteOut(bit); bit.position.set(-30, 0, 0); bit.traverse((o) => { o.frustumCulled = false; }); this.root.add(bit); this.wait(0.6).then(() => this.root.remove(bit));
    // the first customer is already at the counter
    const f = this.friends[0]; f.g.position.copy(S.CUSTOMER); f.g.rotation.y = HERE; f.g.visible = true; f.state = 'here';
    this.hands();
    const rs = () => { this.views(); if (this.view[this.camAt]) this.look(this.camAt, 0.01); };
    window.addEventListener('resize', rs);
    this.offs.push(() => window.removeEventListener('resize', rs));
  }

  // Camera framings, worked out from the real field of view and shape of the window; the top eighth is the caption's.
  views() {
    const tan = Math.tan((camera.fov * Math.PI) / 360), asp = camera.aspect;
    const fit = (x0, x1, y0, y1, cap = 0.125) => {
      const H = (y1 - y0) / (1 - cap), d = Math.max(H / (2 * tan), (x1 - x0) / (2 * tan * asp)), h = 2 * tan * d, cx = (x0 + x1) / 2;
      const cy = y0 - (h - H) * 0.4 + h / 2;
      return { pos: V(cx, cy + d * 0.1, d), look: V(cx, cy, 0) };
    };
    this.view = {
      shop: fit(-5.05, 4.35, -0.42, 5.75, 0.1),
      give: null,                                          // worked out for each friend, see giveView()
      corner: fit(S.CORNER_X - 5.6, S.CORNER_X + 4.85, -0.35, 3.8, 0.1),
    };
    const v = this.view.shop, half = tan * asp;
    const c = this.view.corner.pos, n = Math.hypot(1, 0.1), up = (tan - 0.1) / n, on = (1 + tan * 0.1) / n;       // the corner view's top ray
    this.room.userData.trim((z) => v.pos.x + half * (v.pos.z - z), (z) => c.y + ((c.z - z) / on) * up);
  }
  // The close-up: the friend, hat or ears and all, with the bag standing in front, whole and right down to the floor.
  // Each point must fall inside the picture's margins; the camera's distance follows from the tightest pair.
  giveView() {
    const f = this.friend, c = S.CUSTOMER, top = f.tall(this.gift) + 0.12, b = f.bagSpot(c, HERE), tan = Math.tan((camera.fov * Math.PI) / 360), tx = tan * camera.aspect;
    const P = [[c.x - 1.05, 1, c.z], [c.x + 1.15, 1, c.z], [c.x, top, c.z + 0.1], [b.x - 0.45, 0, b.z + 0.36], [b.x + 0.45, 0, b.z + 0.36], [b.x - 0.45, 0.85, b.z + 0.36]];
    const n = Math.hypot(1, 0.1), s = 0.1 / n, k = 1 / n;                                                  // looking down a little, like the other views
    const T0 = 0.8 * tan, B0 = -0.88 * tan, R0 = 0.88 * tx, L0 = -0.88 * tx;
    let yt = -1e9, yb = 1e9, xr = -1e9, xl = 1e9;
    for (const [x, y, z] of P) { const u = y * k - z * s, d = -y * s - z * k; yt = Math.max(yt, u - T0 * d); yb = Math.min(yb, u - B0 * d); xr = Math.max(xr, x - R0 * d); xl = Math.min(xl, x - L0 * d); }
    const D = Math.max((yt - yb) / (T0 - B0), (xr - xl) / (R0 - L0)), u = (yt - T0 * D + yb - B0 * D) / 2, x = (xr - R0 * D + xl - L0 * D) / 2;
    const pos = V(x, u * k + D * s, -u * s + D * k);
    return { pos, look: V(x, pos.y - (pos.z / k) * s, 0) };
  }
  look(name, dur = 0.75) { this.camAt = name; if (name === 'give') this.view.give = this.giveView(); const v = this.view[name]; return this.glideCamera(v.pos, v.look, dur); }

  // ================================================================ a round
  get R() { return this.plan[Math.min(this.cur_r, this.plan.length - 1)]; }
  // Lays out round r: its list, the goods on the shelf (the ones still there stay where they are).
  setOut(r) {
    this.cur_r = r;
    const R = this.R, lv = this.level;
    this.board.turn.rotation.x = 0; this.board.side = 'list';
    this.board.setList(R.list);
    const all = [...R.list, ...(R.shelf || [])];
    // whatever is still out (on the belt, on its way back) goes home first; only then may its place be cleared
    const keep = [];
    for (const g of this.goods) {
      if (g.state === 'gone' || g.state === 'bag' || g.state === 'bagging') continue;
      const stay = all.includes(g.userData.id);
      if (stay) { keep.push(g); this.stepUp(g); if (g.state !== 'shelf' && !(this.held && this.held.o === g)) this.goHome(g); }
      else if (g.state === 'shelf') this.leaveShelf(g);
      else { if (this.held && this.held.o === g) { this.held = null; cursor.setGrab(false); } this.goHome(g).then(() => this.leaveShelf(g)); }
    }
    this.goods = keep.slice();
    // places: one big row for Level 1, two rows of three for the others
    const big = lv === 0 ? 1.16 : 1;
    const spots = lv === 0 ? (all.length === 1 ? [[0.0, 0]] : [[-0.98, 0], [0.98, 0]]) : [[-1.52, 0], [0, 0], [1.52, 0], [-1.52, 1], [0, 1], [1.52, 1]];
    const free = spots.filter((p) => !keep.some((g) => g.spot && g.spot[0] === p[0] && g.spot[1] === p[1]));
    const need = all.filter((id) => !keep.some((g) => g.userData.id === id));
    shuffleIn(need);
    need.forEach((id, i) => {
      const p = free[i], g = makeGood(id, big), u = g.userData;
      g.spot = p;
      g.home = V(p[0], S.SHELF_Y[p[1]] + u.hh + 0.005, S.SHELF_Z);
      g.position.copy(g.home);
      g.state = 'shelf'; g.beeped = false; g.want = false; g.z = g.home.z; g.lean = 0;
      this.root.add(g);
      this.goods.push(g);
      if (r > 0) { u.turn.scale.setScalar(0.001); this.wait(0.05 + i * 0.07).then(() => this.s.anim(0.34, (_, q) => { const k = q < 0.6 ? Ease.out(q / 0.6) * 1.06 : 1.06 - 0.06 * ((q - 0.6) / 0.4); u.turn.position.y = -u.hh * (1 - k); u.turn.scale.setScalar(Math.max(0.001, k)); })); }
    });
    for (const g of this.goods) { g.want = R.list.includes(g.userData.id); g.beeped = false; }
    this.nBeep = 0; this.paid = 0; this.showT = lv === 2 ? LOOK_T + (r > 0 ? 0.6 : 0) : 0;
  }
  leaveShelf(g) { const t = g.userData.turn, k = t.scale.x, hh = g.userData.hh; g.state = 'gone'; g.backing = null; this.s.anim(0.25, (e) => { const q = Math.max(0.001, k * (1 - e)); t.position.y = -hh * (1 - q); t.scale.setScalar(q); }).then(() => this.root.remove(g)); }
  // the things she does not need step back into the shelf, small and out of play; for the next list they step up again
  stepTo(g, back) {
    if (!!g.back === back) return;
    g.back = back;
    const t = g.userData.turn, hh = g.userData.hh, k0 = t.scale.x, z0 = t.position.z, k1 = back ? 0.76 : 1, z1 = back ? -0.16 : 0, tok = (g.backing = {});
    this.s.anim(back ? 0.5 : 0.3, (e) => { if (g.backing !== tok) return; const k = k0 + (k1 - k0) * e; t.scale.setScalar(k); t.position.set(0, -hh * (1 - k), z0 + (z1 - z0) * e); }, Ease.inOut);
  }
  stepUp(g) { this.stepTo(g, false); }
  newBag(delay = 0) {
    const b = (this.bag = S.makeBag());
    b.position.copy(BAG); b.userData.home = BAG.clone(); b.userData.full = 0;
    this.root.add(b);
    if (!delay) return;
    // it is shaken open: flat first, then full height
    b.scale.set(1.12, 0.02, 0.5); b.visible = false;
    this.wait(delay).then(() => { b.visible = true; snd.rustle(0.6); return this.s.anim(0.42, (_, p) => { const k = p < 0.55 ? Ease.out(p / 0.55) * 1.05 : 1.05 - 0.05 * Ease.inOut((p - 0.55) / 0.45); b.scale.set(1.12 - 0.12 * k, Math.max(0.02, k), 0.5 + 0.5 * Math.min(1, k)); }); }).then(() => b.scale.setScalar(1));
  }

  startRound(r) {
    if (r > 0) {
      // the friend has had his moment. The camera draws back to a counter that is already filling up again, he packs his
      // things and walks off, and the next one comes in as soon as he has set out; the words come last
      this.look('shop', 0.8);
      const used = this.coins; this.coins = []; this.wait(1.2).then(() => used.forEach((c) => this.root.remove(c)));
      this.turnBoard(false);
      this.setOutKeepingTurn(r);
      this.newBag(0.3);
      this.friends[r - 1].leave(() => this.wait(0.2).then(() => this.friends[r].arrive()));
    }
    this.phase = 'shop';
    this.stuck = 0;
    console.log('ROUND READY r' + r + ' touch after ' + Math.round(performance.now() - this.cur.t0) + 'ms');
    if (r > 0) this.wait(0.5).then(() => { if (this.phase === 'shop') this.cue(); }); else this.cue();
  }

  // the next thing to do, in words and with the hand
  next() { return this.goods.find((g) => g.want && !g.beeped); }
  promptText() {
    const lv = this.level;
    if (this.phase === 'shop') {
      const id = this.R.list.find((q) => this.goods.some((g) => g.userData.id === q && !g.beeped));
      if (!id) return '';
      if (lv === 2) return this.showT > 0 ? 'Look at the list!' : this.stuck ? 'Tap the list!' : 'Now find them!';
      return (lv === 0 ? 'Beep the ' : 'Find the ') + GOODS[id].say + '!';
    }
    if (this.phase === 'pay') return lv === 0 || this.R.pay === 1 ? 'Put the coin in!' : `Put in ${WORD[this.R.pay - 1]} coins!`;
    if (this.phase === 'give') return 'Give the bag!';
    return '';
  }
  // Each new kind of action is shown by the hand once, the first time it comes up; again only when she is stuck.
  cue() {
    if (this.dead) return;
    this.prompt();
    const what = this.phase === 'shop' && this.showT > 0 ? 'list' : this.phase;      // (Level 3 looks first; the drag is shown once the list has turned)
    if (this.taught.has(what)) return;
    this.taught.add(what);
    this.wait(0.35).then(() => { if (!this.dead && !this.held) this.showHint(false); });
  }
  // where the hand points at a picture on the list: on the picture itself, high enough that the whole hand is on screen
  cardTip(t) {
    const p = (y) => this.board.group.localToWorld(V(t.group.position.x, y, 0.12)), hand = Math.min(innerWidth, innerHeight) * HAND_H, y0 = project(p(0)).y, dy = y0 - project(p(0.1)).y;
    return p(clamp(((y0 + hand + 6 - innerHeight) / dy) * 0.1, 0, 0.4));
  }
  // the thing to do, shown by the hand. o: what she just tapped, so that is what is shown
  showHint(o = null) {
    fx.clearHands();
    if (this.held) return;
    if (this.phase === 'shop') {
      if (!(o && o.userData) && this.level === 2 && (this.stuck || this.showT > 0)) {
        const l = this.board.tiles.filter((t) => !t.done), look = this.showT > 0;
        if (l.length) fx.ghostPath((look ? l : l.slice(0, 1)).map((t) => this.cardTip(t)), { mode: look ? 'scan' : 'tap' });
        return;
      }
      const g = o && o.userData && this.goods.includes(o) ? o : this.next(); if (!g) return;
      const a = g.position.clone();
      fx.ghostPath([a, V(0.35, GLASS + g.userData.hh, 0.3), V(-0.75, GLASS + g.userData.hh, 0.3)], { mode: 'drag', maxDur: 2.3 });
    } else if (this.phase === 'pay') {
      const c = this.coins.find((q) => q === o) || this.coins.find((q) => q.state === 'rail' || q.state === 'roll'); if (!c) return;
      fx.ghostPath([V(c.home.x, c.home.y, c.home.z), V(SLOT.x, SLOT.y + 0.35, SLOT.z)], { mode: 'drag', maxDur: 2.1 });
    } else if (this.phase === 'give' && this.bag) {
      fx.ghostPath([this.bag.position.clone().add(V(0, 0.65, 0.3)), this.friend.at(0.1, 1.05, 0.7)], { mode: 'drag', maxDur: 2.1 });
    }
  }
  get friend() { return this.friends[Math.min(this.cur_r, this.friends.length - 1)]; }
  nudge(step) {
    this.stuck = step;
    // what to touch gives a small shiver; the second time it also glows
    const o = this.phase === 'shop' ? (this.level === 2 ? null : this.next()) : this.phase === 'pay' ? this.coins.find((c) => c.state === 'rail') : this.phase === 'give' ? this.bag : null;
    if (this.level === 2 && this.phase === 'shop') { this.shiver(this.board.turn, 0.02); return; }
    if (!o) return;
    this.shiver(o.userData.turn || o, 0.09);
    if (step >= 2) this.glow(o, 3);
  }
  glow(o, sec) { const u = o.userData, stop = fx.halo(o, u.hh ? Math.max(u.hh, u.hw) * 1.25 : o === this.bag ? 1 : 0.5); this.stopHints.push(stop); this.wait(sec).then(stop); }
  shiver(t, amt) { if (t.userData.shiver) return; t.userData.shiver = true; const z = t.rotation.z; this.s.anim(0.6, (_, p) => { t.rotation.z = z + Math.sin(p * Math.PI * 5) * amt * (1 - p); }).then(() => { t.rotation.z = z; t.userData.shiver = false; }); }
  makeErrorless() {
    if (this.phase !== 'shop') return;
    if (this.level === 2) { this.peek(); }
    // the other things step back into the shelf; what she wants stays at the front and glows
    for (const g of this.goods) {
      if (!g.want && g.state === 'shelf') this.stepTo(g, true);
    }
    const n = this.next(); if (n) this.glow(n, 6);
  }

  // ================================================================ her hand
  hands() {
    const cv = document.getElementById('c');
    const on = { pointerdown: (e) => this.handDown(e), pointermove: (e) => this.handMove(e), pointerup: (e) => this.handUp(e), pointercancel: (e) => this.handUp(e) };
    for (const [k, f] of Object.entries(on)) cv.addEventListener(k, f, true);
    this.offs.push(() => { for (const [k, f] of Object.entries(on)) cv.removeEventListener(k, f, true); });
  }
  awake() { return !this.dead && (this.phase === 'shop' || this.phase === 'pay' || this.phase === 'give'); }
  // the nearest thing she can take hold of, measured on the screen, with a generous edge
  hit(x, y, tight = 1, back = false) {
    if (!this.awake()) return null;
    const min = Math.min(innerWidth, innerHeight);
    let best = null, bd = 1;
    const test = (o, p, r) => { const c = project(p), d = Math.hypot(c.x - x, c.y - y) / (Math.max(screenRadius(p, r) * 1.2, min * 0.075) * tight); if (d < bd) { bd = d; best = o; } };
    if (this.phase === 'shop') { for (const g of this.goods) if (g.state === 'shelf' ? !!g.back === back : !back && (g.state === 'belt' || (g.state === 'home' && !g.no))) test(g, g.position, Math.max(g.userData.hh, g.userData.hw)); }
    else if (this.phase === 'pay') { for (const c of this.coins) if (c.state === 'rail' || c.state === 'roll') test(c, c.position, COIN_R * 1.15); }
    else if (this.phase === 'give' && this.bag && this.bag.userData.free) test(this.bag, _v.copy(this.bag.position).setY(this.bag.position.y + 0.7), 0.85);
    return best;
  }
  onBoard(x, y) {
    const b = this.board.group, a = project(b.localToWorld(_v.set(-1.75, 0.64, 0.05))), c = project(b.localToWorld(_v.set(1.75, -0.64, 0.05)));
    return x > a.x && x < c.x && y > a.y - 6 && y < c.y + 12;
  }
  onFriend(x, y) { const p = this.friend.at(0, 0.95, 0.2), c = project(p); return Math.hypot(c.x - x, c.y - y) < screenRadius(p, 1.15); }
  claim(e) { e.stopImmediatePropagation(); e.preventDefault(); this.idle = 0; this.ladder = 0; this.stuck = 0; fx.clearHands(); this.clearHints(); this.demoing = false; }
  handDown(e) {
    if (this.held) { e.stopImmediatePropagation(); return; }                       // one thing at a time
    if ((e.width || 0) > 70 || (e.height || 0) > 70) return;                        // a palm
    if (this.phase === 'enjoy' && this.onFriend(e.clientX, e.clientY)) { this.claim(e); this.friend.poke(); return; }   // he does it again for her
    if (!this.awake()) return;
    const o = this.hit(e.clientX, e.clientY);
    if (o) { this.claim(e); this.take(o, e.pointerId, e.clientX, e.clientY); try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* */ } return; }
    if (this.onBoard(e.clientX, e.clientY)) { this.claim(e); this.tapBoard(e.clientX); return; }
    const no = this.phase === 'shop' && this.hit(e.clientX, e.clientY, 0.8, true); if (no) { this.claim(e); this.shiver(no.userData.turn, 0.12); sfx.tap(); return; }
    this.trail = { id: e.pointerId, y: e.clientY };                                 // she may slide onto something
  }
  handMove(e) {
    const h = this.held;
    if (h && h.id === e.pointerId) {
      e.stopImmediatePropagation(); e.preventDefault();
      if (Math.hypot(e.clientX - h.sx, e.clientY - h.sy) > Math.min(innerWidth, innerHeight) * 0.022) h.moved = true;
      h.vx = e.clientX - h.px; h.px = e.clientX; h.py = e.clientY;
      this.follow(h);
      return;
    }
    if (h) { e.stopImmediatePropagation(); return; }
    if (this.trail && this.trail.id === e.pointerId) {
      const o = this.hit(e.clientX, e.clientY, 0.62);
      if (o) { this.trail = null; this.claim(e); this.take(o, e.pointerId, e.clientX, e.clientY); this.held.moved = true; try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* */ } }
      return;
    }
    if (e.pointerType === 'mouse' && !e.buttons) { cursor.setOver(!!this.hit(e.clientX, e.clientY)); if (this.awake()) e.stopImmediatePropagation(); }
  }
  handUp(e) {
    if (this.trail && this.trail.id === e.pointerId) this.trail = null;
    const h = this.held;
    if (!h || h.id !== e.pointerId) return;
    if (e.type === 'pointerup') { h.px = e.clientX; h.py = e.clientY; if (h.moved) this.follow(h); }
    if (this.held === h) this.letGo(!h.moved && e.type === 'pointerup');
  }

  // pick up: it is in her hand in this very event
  take(o, id, x, y) {
    const c = project(o.position), kind = o === this.bag ? 'bag' : o.userData.id ? 'good' : 'coin';
    if (kind === 'bag') { const q = project(_v.copy(o.position).setY(o.position.y + 0.62)); c.x = q.x; c.y = q.y; }
    const h = (this.held = { o, id, kind, px: x, py: y, sx: x, sy: y, ox: c.x - x, oy: c.y - y, k: 0, t: 0, moved: false, vx: 0, from: o.state, start: o.position.clone(), last: o.position.clone(), beam: false, no: false });
    o.state = 'held'; o.move = null; o.no = false; o.backing = null;
    if (o.userData.turn && kind === 'good') o.userData.turn.position.set(0, 0, 0);
    if (kind === 'good') { h.lift = o.position.z < -0.5 ? 1 : 0; }
    cursor.setGrab(true);
    this.idle = 0;
    sfx.pup();
    const t = o.userData.turn || o, k0 = 1;
    this.s.anim(0.18, (_, p) => { if (o.userData.turn) t.scale.setScalar(k0 * (1 + 0.07 * Math.sin(p * Math.PI))); }).then(() => { if (o.userData.turn) t.scale.setScalar(1); });
    this.follow(h);
  }
  // Put the held thing under the finger. Runs in the pointer event, and once a frame (the camera may be gliding and the
  // thing is still coming forward off the shelf). Nothing here lags: the only easing is the first 0.15 s, in which the
  // thing slides from where she caught hold of it to sit just above her fingertip.
  follow(h) {
    const o = h.o, u = o.userData, k = h.k, up = -Math.min(innerWidth, innerHeight) * 0.022;
    const x = h.px + h.ox * (1 - k), y = h.py + h.oy * (1 - k) + up * k;
    const p = screenToPlaneZ(x, y, o.position.z);
    if (!p) return;
    h.last.copy(o.position);
    if (h.kind === 'good') {
      h.bagSide = false;
      const hw = u.hw, hh = u.hh;
      let bottom = Math.max(p.y - hh, GLASS), X = clamp(p.x, -3.0 + hw * 0.5, 4.3);
      bottom = Math.min(bottom, 5.35 - hh * 2);
      const overBag = CT + BAG_H + 0.36, overTill = CT + 1.86;
      // still between the shelves, level with the bag or the till: it stays back there until it is clear of them, so
      // it neither jumps aside nor goes through them
      h.behind = o.position.z < -0.7 && ((X - hw < BAG_R && bottom < overBag) || (X + hw > TILL_L && bottom < overTill));
      if (h.behind) { bottom = Math.max(bottom, S.SHELF_Y[0] + 0.01); X = clamp(X, -2.3 + hw, 2.3 - hw); }
      else if (X - hw < BAG_R && bottom < overBag) { if (bottom > overBag - 0.55 || h.last.y - hh >= overBag - 0.01) bottom = overBag; else { h.bagSide = p.x < BAG_R - 0.1; X = BAG_R + hw; } }
      if (!h.behind && X + hw > TILL_L && bottom < overTill) { if (bottom > overTill - 0.45 || h.last.y - hh >= overTill - 0.01) bottom = overTill; else X = TILL_L - hw; }
      o.position.x = X; o.position.y = bottom + hh;
      this.beam(h);
      // pushed against the bag's side: over the top it goes, she needn't lift it
      if (this.held === h && o.beeped && h.bagSide && o.position.z > -0.7 && h.t > 0.25) { this.held = null; this.lightK = 0.5; cursor.setGrab(false); this.intoBag(o); return; }
      if (this.held === h && o.beeped && Math.abs(X - BAG.x) < 0.62 && bottom < overBag + 0.18 && h.last.y >= o.position.y - 0.001 && h.t > 0.25) this.letGo(false);
    } else if (h.kind === 'coin') {
      o.position.x = clamp(p.x, -3.2, 4.6); o.position.y = Math.max(p.y, RAIL_Y + COIN_R);
      this.nearSlot(h);
    } else {
      // the bag comes forward over the counter's edge, then goes wherever she likes
      const top = o.position.z > 1.28 || p.x < -3.9 ? 0.02 : CT + 0.01;
      o.position.x = clamp(p.x, -5.2, -1.2); o.position.y = Math.max(p.y - 0.62, top);
      const c = project(this.friend.at(0, 0.95, 0.6)), r = screenRadius(this.friend.g.position, 1.05);
      if (h.moved && h.t > 0.12 && Math.hypot(h.px - c.x, h.py - c.y) < r) this.giveBag();
    }
  }
  // Has it passed through the light? The whole stroke since the last event counts, so a quick flick beeps too.
  beam(h) {
    const o = h.o, u = o.userData, w = 0.6 + u.hw * 0.3, top = BELT_Y + 0.62 + u.hh;
    let inside = false;
    const a = h.last, b = o.position, n = Math.max(1, Math.ceil(a.distanceTo(b) / 0.25));
    for (let i = 1; i <= n && !inside; i++) { const f = i / n, x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f; inside = Math.abs(x) < w && y < top; }
    const near = 1 - clamp(Math.hypot(b.x / 2.4, Math.max(0, b.y - top) / 2), 0, 1);
    this.lightK = 0.5 + 0.5 * near;
    // it beeps on the way in, and not again until it has clearly left the light (a slow finger creeps over the edge)
    if (inside && !h.beam) { h.beam = true; this.scan(o, h); } else if (h.beam && (Math.abs(b.x) > w + 0.1 || b.y > top + 0.1)) h.beam = false;
  }
  nearSlot(h) {
    const c = project(_v.set(SLOT.x, SLOT.y + 0.12, SLOT.z)), r = screenRadius(_v, 0.62), q = project(h.o.position), l = project(h.last);
    // closest approach of the whole stroke to the slot
    const dx = q.x - l.x, dy = q.y - l.y, L = dx * dx + dy * dy, f = L ? clamp(((c.x - l.x) * dx + (c.y - l.y) * dy) / L, 0, 1) : 1;
    if (h.moved && Math.hypot(l.x + dx * f - c.x, l.y + dy * f - c.y) < r) { this.held = null; cursor.setGrab(false); this.coinIn(h.o); }
  }

  letGo(tapped) {
    const h = this.held; if (!h) return;
    this.held = null; this.lightK = 0.5;
    cursor.setGrab(false);
    const o = h.o, u = o.userData;
    if (h.kind === 'coin') {
      if (tapped) { if (h.from === 'rail') this.hopUp(o, o.home, 'rail'); else this.dropCoin(o); this.showSoon(o); }
      else if (project(o.position).x > project(_v.set(TILL_L + 0.05, 0, RAIL_Z)).x) this.coinIn(o);
      else this.dropCoin(o);
      return;
    }
    if (h.kind === 'bag') { if (tapped) { snd.rustle(0.7); this.hopUp(o, o.userData.home, 'home'); this.friend.ask(); this.showSoon(o); } else if (o.position.distanceTo(h.start) > 0.45 && o.position.x < h.start.x - 0.25) this.giveBag(); else this.bagBack(); return; }
    const low = o.position.y - u.hh < S.SHELF_Y[0] - 0.12, far = h.start.distanceTo(o.position);
    if (o.beeped) { if (Math.abs(o.position.x - BAG.x) < 0.75 && o.position.y - u.hh > CT + BAG_H) this.intoBag(o); else this.onBelt(o); }
    else if (h.no || this.phase !== 'shop') this.goHome(o);
    else if (h.from === 'belt') this.onBelt(o);
    else if (tapped) { if (h.from === 'shelf' && h.t < COMES) this.hopUp(o, o.home, 'shelf'); else this.goHome(o); this.showSoon(o); }
    else if (low || (far > 0.9 && o.position.y < h.start.y - 0.35)) this.onBelt(o);
    else this.goHome(o);
  }

  // A tap says hello: the thing hops where it stands. The drag is hers to do, so the hand shows it on that very thing.
  hopUp(o, home, state) {
    const a = o.position.clone();
    o.state = state === 'shelf' ? 'home' : state;
    this.move(o, 0.36, (_, p) => { o.position.lerpVectors(a, home, Math.min(1, p * 2)); o.position.y += Math.sin(p * Math.PI) * 0.16; }).then((ok) => { if (!ok) return; o.position.copy(home); o.state = state; snd.set(); if (o.userData.hh) this.squash(o); });
  }
  showSoon(o) { const tok = (this.soon = {}), ph = this.phase; this.wait(0.45).then(() => { if (this.soon === tok && !this.held && this.phase === ph) this.showHint(o); }); }

  // ================================================================ goods
  // set down: straight down onto the belt (never into the bag or the till), then the belt does what belts do
  onBelt(g) {
    const u = g.userData, a = g.position.clone();
    const max = S.BELT_X[1] - Math.max(0.3, u.hw * 0.6);
    let x = clamp(a.x, g.beeped ? BAG_R + u.hw + 0.05 : 0.0, max);
    // never down onto something that is already there: beside it, or home if there is no room
    for (const o of this.goods) if (o !== g && this.onBand(o) && Math.abs(o.position.x - x) < o.userData.hw + u.hw) x = o.position.x + o.userData.hw + u.hw + 0.04;
    if (x > max + 0.01) { this.goHome(g); return; }
    const b = V(x, BELT_Y + u.hh, BELT_Z);
    const d = a.distanceTo(b), side = Math.abs(a.x - x) > 0.3;
    g.state = 'fall';
    this.move(g, clamp(0.12 + d * 0.1, 0.14, 0.42), (e, p) => { g.position.set(a.x + (b.x - a.x) * Ease.out(p), a.y + (b.y - a.y) * (side ? Ease.inOut(p) : p * p) + (side ? Math.sin(p * Math.PI) * 0.35 : 0), a.z + (b.z - a.z) * p); }).then((ok) => { if (!ok) return; snd.set(); this.squash(g); g.state = 'belt'; });
  }
  // still taking up room on the band
  onBand(o) { return (o.state === 'belt' || o.state === 'fall' || o.state === 'home') && o.position.z > -0.6 && o.position.y - o.userData.hh < BELT_Y + 0.35; }
  goHome(g) {
    const a = g.position.clone(), b = g.home;
    g.state = 'home';
    const d = a.distanceTo(b);
    return this.move(g, clamp(0.25 + d * 0.13, 0.28, 0.75), (e, p) => { g.position.x = a.x + (b.x - a.x) * Ease.inOut(Math.min(1, p / 0.75)); g.position.y = a.y + (b.y + 0.08 - a.y) * Ease.inOut(Math.min(1, p / 0.75)) - 0.08 * Ease.in(Math.max(0, (p - 0.75) / 0.25)); g.position.z = a.z + (b.z - a.z) * Ease.inOut(Math.max(0, (p - 0.5) / 0.5)); }).then((ok) => { if (!ok) return; g.position.copy(b); g.state = 'shelf'; g.no = false; });
  }
  // a tween on one thing that a new grab simply takes over
  move(o, dur, fn) { const tok = (o.move = {}); return this.s.anim(dur, (_, p) => { if (o.move === tok) fn(p, p); }).then(() => o.move === tok); }
  squash(g) { const t = g.userData.turn, hh = g.userData.hh; this.s.anim(0.26, (_, p) => { const q = Math.sin(p * Math.PI) * (1 - p) * 0.13; t.scale.set(1 + q * 0.5, 1 - q, 1 + q * 0.5); t.position.y = -hh * q; }).then(() => { t.scale.setScalar(1); t.position.y = 0; }); }

  // through the light: the right thing beeps, anything else gets a kind "not this one"
  scan(g, h = null) {
    if (this.phase !== 'shop') { if (!h && !g.beeped) this.goHome(g); return; }
    if (g.beeped) { if (performance.now() - (g.beepT || 0) > 450) { g.beepT = performance.now(); this.shine('ok', 0.3); snd.beep(g.beepI); } return; }
    if (!g.want) {
      if (h) { if (h.no) return; h.no = true; }
      g.no = true;
      this.cur.wrong++;
      this.shine('no', 0.5); snd.no();
      this.shiver(g.userData.turn, 0.16);
      this.shake(this.penguin);
      const t = this.board.tiles.find((q) => !q.done);
      if (this.level === 1 && t) this.bump(t.group);
      this.stuck = 1;
      this.prompt();
      this.stuck = 0;
      if (this.level === 2) this.peek();
      if (this.cur.wrong >= 2) this.makeErrorless();
      if (!h) { g.state = 'home'; this.wait(0.45).then(() => { if (g.state === 'home') this.goHome(g); }); }
      return;
    }
    g.beeped = true; g.beepT = performance.now(); g.beepI = this.nBeep++;
    this.shine('ok', 0.55); snd.beep(g.beepI);
    const u = g.userData; if (!h) this.squash(g); else this.s.anim(0.22, (_, p) => u.turn.scale.setScalar(1 + 0.1 * Math.sin(p * Math.PI))).then(() => u.turn.scale.setScalar(1));
    const t = this.board.tiles.find((q) => q.id === u.id && !q.done);
    if (t) this.tickOff(t);
    this.nod(this.penguin);
    this.idle = 0;
    if (this.next()) this.wait(0.5).then(() => { if (this.phase === 'shop' && this.next() && !this.held) this.prompt(); });
  }
  shine(k, sec) { const l = this.F.light; l.want.setHex(LIT[k]); l.col.setHex(LIT[k]); l.kWant = 1; l.k = 1; l.until = performance.now() + sec * 1000; }
  tickOff(t) {
    t.done = true;
    if (!t.up) this.flip(t, true);
    const k = t.tick; k.visible = true; k.scale.setScalar(0.01);
    this.s.anim(0.3, (_, p) => k.scale.setScalar(Math.max(0.01, p < 0.6 ? Ease.out(p / 0.6) * 1.15 : 1.15 - 0.15 * ((p - 0.6) / 0.4))));
    this.bump(t.group);
  }
  bump(g) { this.s.anim(0.3, (_, p) => g.scale.setScalar(1 + 0.08 * Math.sin(p * Math.PI))).then(() => g.scale.setScalar(1)); }
  flip(t, up) {
    if (t.up === up) return Promise.resolve();
    t.up = up;
    const a = t.flip.rotation.y, b = up ? 0 : Math.PI, z = t.flip.position.z;
    return this.s.anim(0.36, (e, p) => { t.flip.rotation.y = a + (b - a) * e; t.flip.position.z = z + Math.sin(p * Math.PI) * 0.42; }, Ease.inOut).then(() => { t.flip.position.z = z; });
  }
  // Level 3: the pictures turn face up again for a moment
  peek(sec = 2.4) {
    if (this.phase !== 'shop') return;
    const l = this.board.tiles.filter((t) => !t.done);
    if (this.showT <= 0) { snd.card(); l.forEach((t, i) => this.wait(i * 0.07).then(() => this.flip(t, true))); }
    this.showT = Math.max(this.showT, sec);
  }
  tapBoard(x) {
    if (this.phase === 'pay') { const c = this.coins.find((q) => q.state === 'rail'); if (c) this.shiver(c.userData.turn, 0.12); return; }
    if (this.phase !== 'shop') return;
    if (this.level === 2 && this.showT <= 0) { this.peek(); return; }
    // tapping a picture makes the picture and the real thing on the shelf answer together
    let best = null, bd = 1e9;
    for (const t of this.board.tiles) { const d = Math.abs(project(t.group.getWorldPosition(_v)).x - x); if (d < bd) { bd = d; best = t; } }
    if (!best) return;
    this.bump(best.group); sfx.tap();
    const g = this.goods.find((q) => q.userData.id === best.id && q.state === 'shelf'); if (g) this.shiver(g.userData.turn, 0.1);
  }

  intoBag(g) {
    const b = this.bag, u = g.userData, a = g.position.clone();
    g.state = 'bagging';
    const k1 = Math.min(0.92, 0.72 / (2 * u.hd), 1.08 / (2 * u.hw)), n = b.userData.full++;
    const rim = CT + BAG_H + 0.1, top = Math.max(a.y, rim + u.hh + 0.18), end = CT + 0.08 + u.hh * k1, X = BAG.x + [0, -0.1, 0.1][n % 3];
    // up beside the bag until it is clear of the rim, across, and down inside
    const up = clamp((top - a.y) * 0.24, 0.02, 0.3), D = up + 0.62, u0 = u.turn.rotation.z;
    let rus = false;
    this.move(g, D, (_, p) => {
      const t = p * D, rise = Math.min(1, t / up), q = clamp((t - up * 0.72) / 0.34, 0, 1), r = clamp((t - up - 0.24) / 0.36, 0, 1);
      g.position.x = a.x + (X - a.x) * Ease.inOut(q); g.position.z = a.z + (BAG.z - a.z) * q;
      g.position.y = r > 0 ? top + (end - top) * r * r : a.y + (top - a.y) * Math.sin((rise * Math.PI) / 2);
      g.scale.setScalar(1 + (k1 - 1) * Ease.inOut(q)); u.turn.rotation.z = u0 * (1 - rise);
      if (r > 0.45 && !rus) { rus = true; snd.rustle(1); }
    }).then((ok) => {
      if (!ok) return;
      g.visible = false; g.state = 'bag';
      this.s.anim(0.34, (_, p) => { const q = Math.sin(p * Math.PI * 1.5) * (1 - p) * 0.09; b.scale.set(1 + q, 1 - q, 1 + q); }).then(() => b.scale.setScalar(1));
      this.bagReady();
    });
    if (this.phase === 'shop' && !this.next() && !this.goods.some((q) => q.want && !['bagging', 'bag'].includes(q.state))) this.startPay();
  }

  // ================================================================ paying
  async startPay() {
    this.phase = 'pay'; this.clearHints(); fx.clearHands();
    for (const g of this.goods) if (!g.want && (g.state === 'belt' || g.state === 'fall')) this.goHome(g);      // nothing stays behind on the belt
    const R = this.R, lv = this.level;
    this.board.setPrice(R.pay, { number: lv > 0, ids: lv === 1 ? R.list : null });
    this.turnBoard(true);
    // the coins come from the friend, roll along the rail and stop by the till: exactly as many as she needs in
    // Levels 1 and 2, always five in Level 3
    const n = lv === 2 ? 5 : R.pay, f = this.friend;
    f.reach(0.8, 0.25).then(() => this.wait(0.5)).then(() => f.reach(0, 0.4));
    snd.roll(0.7);
    this.coins = [];
    for (let i = 0; i < n; i++) {
      const c = S.makeCoin(); c.state = 'roll'; c.home = V(1.86 - i * 0.72, RAIL_Y + COIN_R, RAIL_Z);
      const a = f.at(0.55, 1.05, 0.95), m = V(-1.7, c.home.y, RAIL_Z), t = c.userData.turn;
      c.position.copy(a); c.scale.setScalar(0.01); this.root.add(c); this.coins.push(c);
      const T1 = 0.34, T2 = 0.3 + (c.home.x - m.x) * 0.14;
      this.wait(0.04 + i * 0.1).then(() => { if (c.state !== 'roll') return; this.move(c, T1 + T2, (_, p) => {
        const q = p * (T1 + T2);
        c.scale.setScalar(Math.min(1, 0.01 + q / 0.14));
        if (q < T1) { const e = q / T1; c.position.lerpVectors(a, m, e); c.position.y += Math.sin(e * Math.PI) * 0.55; } else { const e = Ease.out((q - T1) / T2), x = m.x + (c.home.x - m.x) * e; t.rotation.z = -(x - c.home.x) / COIN_R; c.position.set(x, c.home.y, RAIL_Z); }
      }).then((ok) => { if (ok) { t.rotation.z = 0; c.scale.setScalar(1); c.position.copy(c.home); if (c.state === 'roll') c.state = 'rail'; } }); });
    }
    this.cue();
  }
  turnBoard(price) {
    const t = this.board.turn, a = t.rotation.x, b = price ? Math.PI : Math.PI * 2;
    this.board.side = price ? 'price' : 'list';
    snd.card();
    return this.s.anim(0.55, (e, p) => { t.rotation.x = a + (b - a) * e; t.position.z = Math.sin(p * Math.PI) * 0.62; t.position.y = Math.sin(p * Math.PI) * 0.12; }, Ease.inOut).then(() => { t.rotation.x = price ? Math.PI : 0; t.position.set(0, 0, 0); });
  }
  rollCoin(c, x, dur) { const a = c.position.clone(), t = c.userData.turn, r0 = t.rotation.z, y = RAIL_Y + COIN_R; return this.move(c, dur, (_, p) => { const e = Ease.inOut(p); c.position.set(a.x + (x - a.x) * e, a.y + (y - a.y) * Math.min(1, p * 2), a.z + (RAIL_Z - a.z) * p); t.rotation.z = r0 - (c.position.x - a.x) / COIN_R; }); }
  // let go too early: it drops onto the rail and rolls back to its place
  dropCoin(c) {
    c.state = 'rail';
    const a = c.position.clone(), h = c.home, t = c.userData.turn;
    const d = clamp((a.y - h.y) * 0.13, 0.05, 0.4), D = d + 0.3;
    this.move(c, D, (_, p) => { const q = p * D; if (q < d) { const e = q / d; c.position.y = a.y + (h.y - a.y) * e * e; c.position.z = a.z + (h.z - a.z) * e; } else { const e = Ease.inOut((q - d) / 0.3); c.position.set(a.x + (h.x - a.x) * e, h.y, h.z); t.rotation.z = -(c.position.x - h.x) / COIN_R; } }).then((ok) => { if (ok) { c.position.copy(h); t.rotation.z = 0; } });
    this.wait(d).then(() => snd.set());
  }
  coinIn(c) {
    if (c.state === 'in') return;
    c.state = 'in';
    const i = this.paid++, need = this.R.pay, a = c.position.clone(), t = c.userData.turn, r0 = t.rotation.z;
    const m = V(SLOT.x, SLOT.y + COIN_R + 0.1, SLOT.z), e1 = SLOT.y - COIN_R - 0.16;
    let rang = false;
    this.move(c, 0.4, (_, p) => {
      if (p < 0.55) { const e = Ease.out(p / 0.55); c.position.lerpVectors(a, m, e); c.position.y += Math.sin(Math.min(1, p / 0.55) * Math.PI) * 0.12; c.position.z = a.z + (m.z - a.z) * Ease.in(p / 0.55); t.rotation.z = r0 * (1 - e); } else { const e = (p - 0.55) / 0.45; c.position.set(m.x, m.y + (e1 - m.y) * e * e, m.z); if (e > 0.5 && !rang) { rang = true; snd.clink(i); } }
    }).then(() => { c.visible = false; });
    const last = this.paid >= need;
    this.wait(0.3).then(() => {
      const r = this.board.rings[i]; if (r) { const k = r.coin; k.visible = true; const s = r.group.userData.k; this.s.anim(0.3, (_, p) => k.scale.setScalar(s * Math.max(0.01, p < 0.6 ? Ease.out(p / 0.6) * 1.15 : 1.15 - 0.15 * ((p - 0.6) / 0.4)))); }
      if (need > 1) this.say(COUNT[i], { voice: false });
      this.nod(this.penguin);
      this.s.anim(0.22, (_, p) => { const q = Math.sin(p * Math.PI) * 0.03; this.F.till.scale.set(1 + q * 0.5, 1 - q, 1 + q * 0.5); }).then(() => this.F.till.scale.setScalar(1));
    });
    this.idle = 0;
    if (last) this.paidUp();
  }
  async paidUp() {
    this.phase = 'give'; this.bagReady();
    for (const c of this.coins) if (c.state !== 'in') { if (this.held && this.held.o === c) { this.held = null; cursor.setGrab(false); } c.state = 'spare'; }
    await this.wait(0.3);
    snd.drawer();
    const d = this.F.drawer, z = TILL.z, f = this.friend;
    this.s.anim(0.34, (_, p) => { d.position.z = z + 0.46 * (p < 0.7 ? Ease.out(p / 0.7) * 1.04 : 1.04 - 0.04 * ((p - 0.7) / 0.3)); });
    setFace(this.penguin.userData.face, 'joy');
    this.wait(1.6).then(() => setFace(this.penguin.userData.face, 'happy'));
    await this.wait(0.36);
    if (this.phase === 'give') this.cue();
    this.wait(0.7).then(() => this.s.anim(0.4, (e) => { d.position.z = z + 0.46 * (1 - e); }, Ease.inOut));
    // coins that were not needed roll back to the friend
    this.coins.filter((c) => c.state === 'spare').reverse().forEach((c, i) => this.wait(i * 0.17).then(() => this.rollCoin(c, -1.7, 0.45)).then(() => { const a = c.position.clone(), b = f.at(0.55, 1.0, 0.95); return this.move(c, 0.3, (_, p) => { c.position.lerpVectors(a, b, p); c.position.y += Math.sin(p * Math.PI) * 0.5; c.scale.setScalar(Math.max(0.01, 1 - Math.max(0, p - 0.7) / 0.3)); }); }).then(() => { c.visible = false; }));
  }
  bagReady() { const b = this.bag; if (b) b.userData.free = !this.goods.some((g) => g.state === 'bagging'); }

  // ================================================================ the bag
  bagBack() { const b = this.bag, a = b.position.clone(), h = b.userData.home; b.state = 'home'; this.move(b, 0.4, (_, p) => { const e = Ease.inOut(p); b.position.lerpVectors(a, h, e); b.position.y += Math.sin(p * Math.PI) * 0.25; b.position.y = Math.max(b.position.y, b.position.z < 1.3 && b.position.x > -3.7 ? CT : 0); }).then((ok) => { if (ok) snd.set(); }); }
  giveBag() {
    if (this.phase !== 'give') return;
    if (this.held) { this.held = null; cursor.setGrab(false); }
    const b = this.bag, f = this.friend, R = this.R;
    b.state = 'given'; b.move = null;
    this.phase = 'enjoy'; this.clearHints(); fx.clearHands();
    this.say('', { voice: false });                       // the words have done their job; nothing covers the friend
    const goods = R.list.map((id) => this.goods.find((g) => g.userData.id === id));
    this.gift = goods[0];                                 // what he will use, so the close-up leaves room for it
    if (this.camAt !== 'give') this.look('give', 0.6);
    this.goods = this.goods.filter((g) => !goods.includes(g));
    // His moment: he uses the thing right away, facing her, and nothing else moves. She can poke him from the start and
    // he does it again (so there is always something to touch); then the camera draws back to a counter filling up again.
    const joy = f.take(b, goods).then(() => f.settled());
    this.success(f.g.position, '', { payoff: Promise.all([joy, this.wait(ENJOY)]), still: 0 });
  }
  setOutKeepingTurn(r) { const t = this.board.turn, x = t.rotation.x, side = this.board.side; this.setOut(r); t.rotation.x = x; this.board.side = side; }

  // ================================================================ little answers
  nod(g) { const o = g.userData.pose; if (!o || g.userData.poking) return; this.s.anim(0.42, (_, p) => { o.hx = Math.sin(p * Math.PI) * 0.2; o.upR = Math.sin(p * Math.PI) * 0.35; }).then(() => { o.hx = 0; o.upR = 0; }); }
  shake(g) { const o = g.userData.pose; if (!o || g.userData.poking) return; this.s.anim(0.6, (_, p) => { o.hy = Math.sin(p * Math.PI * 4) * 0.24 * (1 - p); }).then(() => { o.hy = 0; }); }
  bite(o) { biteOut(o); }
  // a few crumbs that fall and are gone
  crumbs(at) {
    for (let i = 0; i < 5; i++) {
      const m = this.crumbPool.find((q) => !q.visible) || (() => { const q = new T.Mesh(geo.sphere(0.045, 8, 6), basic(0xf0c583)); this.root.add(q); this.crumbPool.push(q); return q; })();
      const a = at.clone().add(V((i - 2) * 0.09, 0, 0)), vx = (i - 2) * 0.35, vy = 1 + (i % 3) * 0.4;
      m.visible = true; m.scale.setScalar(0.7 + (i % 3) * 0.3);
      this.s.anim(0.55, (_, p) => { const t = p * 0.55; m.position.set(a.x + vx * t, a.y + vy * t - 6 * t * t, a.z + 0.3 * t); if (p > 0.8) m.scale.setScalar((1 - p) * 4); }).then(() => { m.visible = false; });
    }
  }

  // ================================================================ every frame
  update(dt, t) {
    this.room.userData.update(dt, t);
    const h = this.held;
    if (h) {
      this.idle = 0; h.t += dt; h.k = Ease.out(Math.min(1, h.t / 0.15));
      const zt = !h.moved && h.t < COMES ? h.start.z : h.kind === 'good' ? (h.behind ? -0.62 - Math.max(0.4, h.o.userData.hd) : HAND_Z) : h.kind === 'coin' ? RAIL_Z : 1.4, o = h.o;
      o.position.z += (zt - o.position.z) * (1 - Math.exp(-dt * (h.kind === 'bag' ? 12 : 26)));
      if (h.moved || h.k < 1 || Math.abs(zt - o.position.z) > 0.004 || this.camAt) this.follow(h);
      // a little swing from the wrist, on top of the exact position
      h.lean = (h.lean || 0) * Math.exp(-dt * 9) - (h.vx || 0) * 0.004; h.vx = 0;
      const tn = o.userData.turn; if (tn && !tn.userData.shiver && h.kind === 'good') tn.rotation.z = clamp(h.lean, -0.35, 0.35);
    }
    for (const g of this.goods) if (g !== (h && h.o) && g.userData.turn.rotation.z && !g.userData.turn.userData.shiver) g.userData.turn.rotation.z *= Math.exp(-dt * 12);
    // the belt runs while something is on it
    let run = 0;
    for (const g of this.goods) {
      if (g.state !== 'belt') continue;
      const u = g.userData;
      // it waits its turn behind whatever is in front of it
      if (this.goods.some((o) => o !== g && o !== (h && h.o) && this.onBand(o) && o.position.x < g.position.x && g.position.x - o.position.x < u.hw + o.userData.hw + 0.03)) continue;
      run = 1;
      g.position.x -= dt * 2.1;
      if (!g.beeped && g.position.x < 0.12) { this.scan(g); if (!g.beeped) continue; }
      if (g.beeped && g.position.x - u.hw < BAG_R + 0.04) this.intoBag(g);
    }
    this.beltV = (this.beltV || 0) + (run * 2.1 - (this.beltV || 0)) * Math.min(1, dt * 14);
    if (this.beltV > 0.01) this.F.belt.userData.run(-this.beltV * dt);
    // the scanner's light
    const l = this.F.light, now = performance.now();
    if (!l.until || now > l.until) { const ready = this.phase === 'shop' && (h || this.next()); l.want.setHex(h && h.kind === 'good' && !h.o.beeped ? LIT.ready : LIT.idle); l.kWant = this.phase !== 'shop' ? 0.18 : h ? this.lightK ?? 0.6 : ready ? 0.5 + 0.12 * Math.sin(t * 3) : 0.3; }
    l.col.lerp(l.want, Math.min(1, dt * 14)); l.k += (l.kWant - l.k) * Math.min(1, dt * 12);
    l.mat.color.copy(l.col); l.fan.color.copy(l.col); l.fan.opacity = l.k * 0.85; l.group.scale.y = 0.8 + l.k * 0.35;
    // Level 3: the list turns over once she has had her look
    if (this.phase === 'shop' && this.showT > 0) {
      this.showT -= dt;
      if (this.showT <= 0) { this.showT = 0; const first = !this.taught.has('shop'); this.taught.add('shop'); if (first) this.wait(0.7).then(() => { if (this.phase === 'shop' && this.showT <= 0 && !this.held && !this.nBeep) this.showHint(this.next()); }); snd.card(); this.board.tiles.filter((q) => !q.done).forEach((q, i) => this.wait(i * 0.07).then(() => { if (!q.done && this.showT <= 0) this.flip(q, false); })); this.prompt(); }
    }
    for (const f of this.friends) f.update(dt);
    this.t0 = (this.t0 || 0) + dt;
    this.unseen();
    // how long there was nothing to touch (for the test log)
    const can = this.phase === 'enjoy' || (this.awake() && (this.held || this.anyFree()));
    if (this.phase === 'open' || this.phase === 'end') this.gapT = 0;
    else if (can) { if (this.gapT > 0.25) { this.gapMax = Math.max(this.gapMax, this.gapT); console.log('GAP ' + Math.round(this.gapT * 1000) + 'ms before ' + this.phase + ' (max ' + Math.round(this.gapMax * 1000) + ')'); } this.gapT = 0; } else this.gapT += dt;
  }
  anyFree() { return this.phase === 'shop' ? this.goods.some((g) => g.want ? ['shelf', 'belt'].includes(g.state) : false) || this.goods.some((g) => g.state === 'belt') : this.phase === 'pay' ? this.coins.some((c) => c.state !== 'in') : !!(this.bag && this.bag.userData.free); }
  // friends in the cosy corner are not drawn while the camera is at the counter
  unseen() {
    const w = innerWidth;
    for (const o of [this.pip, this.penguin, ...this.friends.map((f) => f.g)]) {
      const f = this.friends.find((q) => q.g === o);
      if (f && (f.path || this.t0 < 0.5)) { o.visible = true; continue; }        // (all are drawn once behind the curtain, so nobody's first step stutters)
      if (f && (f.state === 'away' || (f.state === 'seated' && this.phase !== 'end'))) { o.visible = false; continue; }
      _w.copy(o.position); _w.y += 1; const c = project(_w), r = screenRadius(_w, 2.2);
      o.visible = c.x > -r && c.x < w + r;
    }
  }

  // ================================================================ the end
  onFinale() {
    this.phase = 'end';
    const f = this.friends[this.friends.length - 1]; f.leave();
    console.log('SHOP longest wait ' + Math.round(this.gapMax * 1000) + 'ms');
  }
  creationView() { return { ...this.view.corner, dur: 1.5 }; }
  get admireTime() { return 5.5; }                       // (the last friend walks over and unpacks in this time)
  creationObjects() { return this.friends.map((f) => f.g); }
  onAdmirePoke(o) { const f = this.friends.find((q) => q.g === o); if (f) f.again(); }

  // ================================================================ tools/autoplay.js
  // Plays with a real hand: takes hold at the thing's place on the screen, drags, lets go.
  autoStep(wrongFirst) {
    if (this.held || this.autoing || !this.awake()) return;
    if (this.phase === 'shop') {
      const bad = wrongFirst && this.goods.find((g) => !g.want && g.state === 'shelf');
      const g = bad || this.next();
      if (g && g.state === 'shelf') this.autoDrag(g, () => project(V(0, GLASS + g.userData.hh, HAND_Z)), !bad);
    } else if (this.phase === 'pay') {
      const c = this.coins.find((q) => q.state === 'rail'); if (c) this.autoDrag(c, () => project(V(SLOT.x, SLOT.y + 0.3, SLOT.z)));
    } else if (this.phase === 'give' && this.bag.userData.free) this.autoDrag(this.bag, () => project(this.friend.at(0, 0.95, 0.6)));
  }
  async autoDrag(o, to) {
    this.autoing = true;
    const a = project(o === this.bag ? V(o.position.x, o.position.y + 0.6, o.position.z) : o.position);
    this.take(o, -1, a.x, a.y);
    const h = this.held;
    await this.s.anim(0.5, (e) => { if (this.held !== h) return; const b = to(); h.moved = true; h.vx = 0; h.px = a.x + (b.x - a.x) * e; h.py = a.y + (b.y - a.y) * e; this.follow(h); }, Ease.inOut);
    if (this.held === h) this.letGo(false);
    this.autoing = false;
  }
}
function shuffleIn(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
