// Music corner (Dino Island). Four real instruments; she plays them with all her fingers, loops what she plays to a soft
// beat, and keeps her songs as records. Design: docs/design/ISLANDS.md section 2.
//
//   music-synth.js        the sounds          music-instruments.js  touch and motion of each instrument
//   music-sound.js        the mixer           music-stage.js        bandstand, loop button, records, layout
//   music-loop.js         the looper (audio clock)    music-paths.js    who goes where when instruments change places
//
// There are no rounds here: nothing times out, and it ends only with the star or the home button. This game listens to
// the screen itself (any number of fingers); the engine's one-finger input has no targets in this game.
import * as T from '../three.js';
import { Lesson } from '../engine/lesson.js';
import { sharedCtx, cleanOut, setAmbience } from '../engine/audio.js';
import { makeAnimal, setFace } from '../engine/actors.js';
import { makeCreature, hasCreature } from '../engine/creature.js';
import { propModel } from '../engine/prop-models.js';
import { project } from '../engine/stage.js';
import { fx } from '../engine/fx.js';
import { voiceBusy } from '../engine/speech.js';
import { store } from '../engine/store.js';
import { Band, loadSounds, fit, MIX, GUITAR, PIANO, DRUMS, XYLO } from './music-sound.js';
import { Looper, LAP, BEAT } from './music-loop.js';
import { Guitar, Piano, Drums, Xylo } from './music-instruments.js';
import { makeStage, place, aimCamera, LoopButton, makeRecord, rackSpot, solidBox, RACK_BOX, STAR_BOX, STAR_BODY } from './music-stage.js';
import { planning, along, shift, still, ease, STEP_Y } from './music-paths.js';

const NAMES = ['guitar', 'piano', 'drums', 'xylophone'];
const PLAY = ['Play the guitar!', 'Play the piano!', 'Bang the drums!', 'Play the xylophone!'];
const ADD = ['Now add the guitar!', 'Now add the piano!', 'Now add the drums!', 'Now add the xylophone!'];
// who sits with each instrument: the dinosaurs when they are there, a friend who suits it when they are not
const FRIENDS = [['cat'], ['longneck', 'bear'], ['rex', 'frog'], ['bunny']];
const BEATS = [{ bpm: 84, who: 'pip' }, { bpm: 106, who: 'duck' }, { bpm: 64, who: 'hedgehog' }]; // walking, dancing, sleepy
const L1_FREE = 60; // seconds of simply playing before Level 1 gets its loop button
const MAX_FINGERS = 10;
const _v = new T.Vector3(), _w = new T.Vector3();
const _o = { x: 0, y: 0, z: 0, s: 1 };

export default class MusicLesson extends Lesson {
  get totalRounds() { return 1; }

  // ---------------------------------------------------------------- setting up
  build() {
    setAmbience(null); // no background music or birds here: the only music is hers
    this.meadow.visible = false; // the bandstand fills the view
    this.ctx = sharedCtx();
    this.band = new Band(this.ctx, cleanOut());
    loadSounds(this.ctx.sampleRate, GUITAR);
    this.beat = 0;
    this.loop = new Looper({
      now: () => this.ctx.currentTime, bpm: BEATS[0].bpm,
      play: (i, n, when) => this.loopNote(i, n, when), tick: (s, when) => this.beatTick(s, when),
      drop: (i, from, quiet) => this.takeBack(i, from, quiet), onLooped: (i) => this.looped(i),
    });
    this.root.add(makeStage(this.level));

    const sing = (i) => (pad, m, v, delay, held) => this.sing(i, pad, m, v, delay || 0, held);
    this.inst = [new Guitar(sing(GUITAR)), new Piano(sing(PIANO)), new Drums(sing(DRUMS)), new Xylo(sing(XYLO))];
    this.friends = FRIENDS.map((list) => {
      const k = list.find(hasCreature), f = k ? makeCreature(k) : makeAnimal(list[list.length - 1]);
      f.userData.arm = 0; f.userData.side = 1; f.userData.solid = solidBox(f);
      return f;
    });
    this.front = GUITAR;
    this.slot = [-1, 0, 1, 2]; // where each instrument stands: -1 in front, 0..2 along the back
    for (let i = 0; i < 4; i++) this.root.add(this.inst[i].g, this.friends[i]);

    this.button = new LoopButton(); this.root.add(this.button.g);
    this.btnOn = this.level > 0; this.btnK = this.btnOn ? 1 : 0; this.button.g.visible = this.btnOn;
    this.star = propModel('prop_music_star'); this.star.visible = false; this.starK = 0; this.starOn = false; this.root.add(this.star);
    this.rack = propModel('prop_music_rack'); this.root.add(this.rack);
    this.records = [{ firstTry: true, wrong: 0, hints: 0, ms: 0 }]; // (there is nothing to get wrong: the parent page counts the visit)
    this.discs = [];
    this.fillRack();
    this.beatPals = [];
    if (this.level === 2) {
      this.beatPals = BEATS.map((b, i) => (i === 0 ? this.pip : hasCreature(b.who) ? makeCreature(b.who) : makeAnimal('bunny')));
      for (const p of this.beatPals) if (p !== this.pip) this.root.add(p);
      if (this.beatPals[2].userData.face) setFace(this.beatPals[2].userData.face, 'sleepy');
    }

    this.fingers = Array.from({ length: MAX_FINGERS }, () => ({ id: -1, mode: '', x: 0, y: 0, t: 0, pad: -1, u: 0, last: -1, gate: 0, far: false, downT: 0, note: null }));
    this.queue = [];  // loop notes on their way: shown when they are heard
    this.recent = []; // what is sounding, so no two notes rub
    for (let i = 0; i < 96; i++) this.recent.push({ m: 0, t: -9, who: null, loop: false, i: 0 });
    this.recentI = 0;
    this.lat = [];    // touch-to-sound, ms (measured, read by the tests)
    this.phase = 'play'; this.quiet = 0; this.played = 0; this.hintAt = 2.1; this.seen = [false, false, false, false];
    this.dirty = false; this.beatVol = 1; this.now = 0;
    this.moves = [];
    this.layout(true);
    this.listen();
  }
  startRound() { this.goPending = false; } // open from the first moment: no "Go!", she can already play
  checkGo() {}
  promptText() { return PLAY[this.front]; }
  mash() {}                                 // drumming is not mashing
  pokeAt() { return true; }                 // every touch is handled below
  tick(dt, t) { this.idle = 0; super.tick(dt, t); } // no inactivity ladder and no going home by itself

  // Everything's place, from the real camera and the real sizes. Run again whenever the screen changes.
  layout(jump = false) {
    aimCamera();
    const slim = innerWidth / innerHeight < 1.5; // a squarer tablet: the shelf and the button give the instrument more room
    const l3 = this.level === 2, cx = l3 ? [0.314, 0.54, 0.766] : [0.275, 0.515, 0.752], rowW = l3 ? 0.154 : 0.168;
    this.spots = this.inst.map((q) => ({
      front: place(q.box, slim ? { cx: 0.498, w: 0.67, h: 0.52, bottom: 0.968 } : { cx: 0.49, w: 0.605, h: 0.52, bottom: 0.968 }),
      row: cx.map((c) => place(q.box, { cx: c - 0.026, w: rowW, h: 0.245, y: STEP_Y, z: -4.75 })),
    }));
    this.btnSpot = place(this.button.box, slim ? { cx: 0.916, w: 0.15, h: 0.33 } : { cx: 0.895, w: 0.17, h: 0.33 });
    this.rackSpot = place(RACK_BOX, slim ? { cx: 0.083, w: 0.148, h: 0.56, bottom: 0.972 } : { cx: 0.1, w: 0.176, h: 0.56, bottom: 0.972 });
    this.rack.position.copy(this.rackSpot.pos); this.rack.scale.setScalar(this.rackSpot.s);
    this.starSpot = place(STAR_BOX, { cx: 0.918, w: 0.088, h: 0.17, y: 6.2, z: -3 });
    { // the star hangs just under the corner button
      const want = 0.255; let a = 0, b = 12; for (let i = 0; i < 20; i++) { const y = (a + b) / 2; if (project(_v.set(this.starSpot.pos.x, y, -3)).y / innerHeight > want) a = y; else b = y; }
      this.starSpot.pos.y = a;
      const p0 = project(_v.set(this.starSpot.pos.x, a, -3)), p1 = project(_w.set(this.starSpot.pos.x, a + 2, -3));
      this.starSpot.up = Math.atan2(p1.x - p0.x, p0.y - p1.y); // so its cords look straight up and down
    }
    // friends: beside their instrument along the back; by the loop button when their instrument is in front
    this.pals = this.friends.map((f) => {
      f.scale.setScalar(1); f.userData.baseScale = 1;
      const z = f.userData.big || (f.userData.big = new T.Box3().setFromObject(f).getSize(new T.Vector3())), h = z.y || 2.4, hw = Math.max(0.36 * h, z.x * 0.42);
      const box = [-hw, hw, 0, h, -0.3 * h, 0.3 * h];
      return {
        front: place(box, { cx: 0.9, w: 0.12, h: 0.215, bottom: 0.655 }),
        row: cx.map((c) => place(box, { cx: c + rowW / 2 + 0.006, w: l3 ? 0.07 : 0.082, h: 0.175, y: STEP_Y, z: -3.35 })),
      };
    });
    const pipBox = [-0.95, 0.95, 0, 2.3, -0.6, 0.6];
    if (l3) this.beatPals.forEach((p, i) => { const q = place(pipBox, { cx: 0.048 + i * 0.066, w: 0.06, h: 0.125, y: STEP_Y, z: -3.4 }); p.position.copy(q.pos); p.scale.setScalar(q.s); p.userData.baseScale = q.s; p.rotation.y = 0; });
    else { const q = place(pipBox, { cx: 0.085, w: 0.1, h: 0.19, y: STEP_Y, z: -3.6 }); this.pip.position.copy(q.pos); this.pip.scale.setScalar(q.s); this.pip.userData.baseScale = q.s; this.pip.rotation.y = 0.25; }
    this.soon = {};
    // what stands in the way when instruments and friends change places
    const at = (box, q) => still({ box, x: q.pos.x, y: q.pos.y, z: q.pos.z, s: q.s });
    this.stands = [at(this.button.box, this.btnSpot), at(RACK_BOX, this.rackSpot), at(STAR_BODY, this.starSpot),
      ...(l3 ? this.beatPals : [this.pip]).map((p) => still({ box: (p.userData.solid = p.userData.solid || solidBox(p)), x: p.position.x, y: p.position.y, z: p.position.z, s: p.scale.x * 1.05 }))];
    this.discs.forEach((d, k) => this.seatRecord(d, k));
    this.size = innerWidth * 10000 + innerHeight;
    if (jump) for (let i = 0; i < 4; i++) { this.stand(this.inst[i].g, this.spotOf(i)); this.stand(this.friends[i], this.palSpot(i)); }
    else this.moves = [...this.inst.map((q, i) => ({ i, o: q.g, to: this.spotOf(i) })), ...this.friends.map((f, i) => ({ i, o: f, to: this.palSpot(i) }))].map((m) => ({ ...m, t: 0, way: shift(this.body(m), this.goal(m.to), 0.3) }));
    this.root.updateMatrixWorld(true);
  }
  spotOf(i) { const s = this.spots[i]; return this.slot[i] < 0 ? s.front : s.row[this.slot[i]]; }
  palSpot(i) { const s = this.pals[i]; return this.slot[i] < 0 ? s.front : s.row[this.slot[i]]; }
  stand(o, q) { o.position.copy(q.pos); o.scale.setScalar(q.s); o.userData.baseScale = q.s; }

  // ---------------------------------------------------------------- swapping instruments
  focus(i) {
    if (i === this.front || this.phase === 'gone') return;
    const was = this.front;
    for (const p of this.fingers) if (p.id >= 0 && p.mode === 'play') { this.inst[was].up(p); p.mode = 'idle'; }
    this.changePlaces(i, was);
    this.slot[was] = this.slot[i]; this.slot[i] = -1; this.front = i;
    if (this.loop.armed === was) this.loop.armed = i; // the waiting button waits for whichever instrument is in front
    this.loop.finish(); // what she recorded so far is that part; the button is free for this instrument at once
    this.quiet = 0; this.hintAt = this.seen[i] ? 9 : 1.1;
    fx.clearHands();
  }
  // The two instruments change places, and so do their friends. Every way is worked out at once (music-paths.js) so that
  // nobody passes through anybody; anyone still walking from the last time gets a new way too.
  changePlaces(i, was) {
    const p = this.moves.length || !this.soon[i] ? this.think(i, was) : this.soon[i];
    const late = performance.now() + 45; // (half way through another change there was no time to think ahead: the best found in a moment)
    while (!p.done && !(p.movers.ready && performance.now() > late)) p.done = p.next().done;
    this.moves = p.movers.map((q) => { q.way.off0 += q.o.position.y - q.body.y; return { i: q.i, o: q.o, t: 0, way: q.way }; }); // (it may be in the middle of a small hop)
    this.soon = {};
  }
  think(i, was) {
    const on = (o) => o === this.inst[i].g || o === this.inst[was].g || o === this.friends[i] || o === this.friends[was] || this.moves.some((m) => m.o === o);
    const movers = [], stands = this.stands.slice(), order = [i, was, ...[0, 1, 2, 3].filter((k) => k !== i && k !== was)];
    const slot = (k) => (k === i ? -1 : k === was ? this.slot[i] : this.slot[k]); // where each one will be
    for (const walks of [false, true]) for (const k of order) {
      const q = { i: k, o: walks ? this.friends[k] : this.inst[k].g, walks, come: !walks && k === i };
      q.body = this.body(q);
      if (!on(q.o)) { stands.push(still(q.body)); continue; }
      const s = (walks ? this.pals : this.spots)[k]; q.to = this.goal(slot(k) < 0 ? s.front : s.row[slot(k)]); movers.push(q);
    }
    return Object.assign(planning(movers, stands), { movers, done: false });
  }
  // While everyone stands still, the three ways the next tap could go are worked out, a few milliseconds a frame.
  thinkAhead() {
    for (let i = 0; i < 4; i++) {
      if (i === this.front || (this.soon[i] && this.soon[i].done)) continue;
      const p = this.soon[i] = this.soon[i] || this.think(i, this.front); p.done = p.next().done; return;
    }
  }
  body({ i, o }) { const p = o.position; return { box: o === this.friends[i] ? o.userData.solid : this.inst[i].box, x: p.x, y: p.y, z: p.z, s: o.scale.x }; }
  goal(q) { return { x: q.pos.x, y: q.pos.y, z: q.pos.z, s: q.s }; }
  stepMoves(dt) {
    let n = 0;
    for (const m of this.moves) {
      m.t += dt; const there = along(m.way, m.t, _o);
      m.o.position.set(_o.x, _o.y, _o.z); m.o.scale.setScalar(_o.s); m.o.userData.baseScale = _o.s;
      if (!there) this.moves[n++] = m;
    }
    this.moves.length = n;
  }

  // ---------------------------------------------------------------- fingers
  listen() {
    const c = document.getElementById('c');
    const on = (t, ev, fn) => { t.addEventListener(ev, fn); this.offs.push(() => t.removeEventListener(ev, fn)); };
    on(c, 'pointerdown', (e) => this.onDown(e));
    const mv = (e) => this.onMove(e);
    on(c, 'pointermove', mv);
    if ('onpointerrawupdate' in window) on(c, 'pointerrawupdate', mv); // as soon as the finger moves, not once a frame
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) on(c, ev, (e) => this.onUp(e));
    // out of sight = silent, at once; the song picks up from its top when she is back
    on(document, 'visibilitychange', () => (document.hidden ? this.sleep() : this.awake()));
    on(window, 'blur', () => this.sleep()); on(window, 'focus', () => this.awake()); on(window, 'pagehide', () => { this.sleep(); if (this.phase === 'play') this.keep(); });
    const id = setInterval(() => this.loop.pump(), 25);
    this.offs.push(() => clearInterval(id));
  }
  sleep() {
    if (this.asleep || this.dead) return;
    this.asleep = true; this.loop.finish(); this.loop.running = false; this.queue.length = 0;
    for (const p of this.fingers) if (p.id >= 0) this.letGo(p);
    this.band.silence();
  }
  awake() {
    if (!this.asleep || this.dead || document.hidden) return;
    this.asleep = false;
    this.band.open(); this.loop.restart(this.ctx.currentTime + 0.12); this.loop.running = this.phase !== 'gone';
  }
  finger(id) { for (const p of this.fingers) if (p.id === id) return p; return null; }
  onDown(e) {
    if (this.dead) return;
    this.awake();
    const p = this.finger(e.pointerId) || this.finger(-1); if (!p) return;
    const x = e.clientX, y = e.clientY;
    p.id = e.pointerId; p.x = x; p.y = y; p.t = this.ctx.currentTime; p.pad = -1; p.last = -1; p.mode = 'idle'; p.note = null;
    try { document.getElementById('c').setPointerCapture(e.pointerId); } catch (err) { /* a finger that is already gone */ }
    this.quiet = 0; fx.clearHands();
    const q = this.inst[this.front];
    this.t0 = e.timeStamp;
    if (q.inside(x, y)) { p.mode = 'play'; this.who = p; q.down(p); this.touched(); return; }
    const palm = e.width > 90 || e.height > 90; // a resting hand can play, but never presses buttons
    if (!palm && this.press(x, y)) return;
    if (this.near(x, y)) { p.mode = 'play'; this.who = p; q.down(p); this.touched(); }
    else p.mode = 'wait'; // it may still slide onto the instrument
  }
  onMove(e) {
    const p = this.finger(e.pointerId); if (!p || p.mode === 'idle') return;
    if (e.clientX === p.x && e.clientY === p.y) return;
    const q = this.inst[this.front], t = this.ctx.currentTime, ms = e.timeStamp - (p.ms || 0);
    if (p.mode === 'wait') { // came in from the side: strings are strummed from where the finger was
      if (q.at) { const h = q.at(p.x, p.y); if (h) p.u = h.u; }
      if (q.inside(e.clientX, e.clientY)) { p.mode = 'play'; this.touched(); }
    }
    p.x = e.clientX; p.y = e.clientY; p.t = t; p.ms = e.timeStamp;
    if (p.mode !== 'play') return;
    this.who = p; this.t0 = e.timeStamp;
    q.move(p, Math.min(0.05, Math.max(0.001, ms / 1000)));
  }
  onUp(e) { const p = this.finger(e.pointerId); if (p) this.letGo(p); }
  letGo(p) { if (p.mode === 'play') this.inst[this.front].up(p); p.id = -1; p.mode = ''; }
  touched() { this.seen[this.front] = true; this.hintAt = 9; if (!this.played) this.played = 0.001; }
  near(x, y) { const b = this.spots[this.front].front.b, u = x / innerWidth, v = y / innerHeight; return u > b.x0 && u < b.x1 && v > b.y0 - 0.01 && v < b.y1 + 0.03; }

  // ---------------------------------------------------------------- everything else that can be tapped
  press(x, y) {
    const u = x / innerWidth, v = y / innerHeight, m = Math.min(innerWidth, innerHeight), inBox = (b, px) => x > b.x0 * innerWidth - px && x < b.x1 * innerWidth + px && y > b.y0 * innerHeight - px && y < b.y1 * innerHeight + px;
    if (this.btnOn && this.phase === 'play' && inBox(this.btnSpot.b, m * 0.01)) { this.tapLoop(); return true; }
    if (this.starOn && this.phase === 'play') { const s = project(_v.copy(this.star.position)); if (Math.hypot(s.x - x, s.y - y) < m * 0.095) { this.tapStar(); return true; } }
    if (this.phase === 'play') for (const d of this.discs) { const s = project(d.getWorldPosition(_v)); if (Math.hypot(s.x - x, s.y - y) < Math.max(this.discPx, m * 0.045)) { this.tapRecord(d); return true; } }
    let best = -1, bd = 1;
    this.beatPals.forEach((p, i) => { const s = project(_v.copy(p.position).setY(p.position.y + p.scale.y * 1.1)), d = Math.hypot((s.x - x) / (innerWidth * 0.035), (s.y - y) / (innerHeight * 0.09)); if (d < bd) { bd = d; best = i; } });
    if (best >= 0) { this.setBeat(best); return true; }
    for (let i = 0; i < 4; i++) { // a friend: a shade smaller than it looks, so the instrument beside it wins ties
      const b = this.palSpot(i).b;
      if (u > b.x0 + 0.012 && u < b.x1 && v > b.y0 && v < b.y1 + 0.01) { this.tapFriend(i); return true; }
    }
    for (let i = 0; i < 4; i++) if (i !== this.front && inBox(this.spotOf(i).b, m * 0.015)) { this.focus(i); return true; }
    return false;
  }

  // ---------------------------------------------------------------- playing
  get outLat() { const c = this.ctx; return Math.min(0.25, c.outputLatency || c.baseLatency || 0); }
  sing(i, pad, m, v, delay, held) {
    const now = this.ctx.currentTime, t = now + delay, who = this.who;
    if (i === PIANO || i === XYLO) m = fit(m, this.sounding(t, who, i));
    const voice = this.band.play(i, pad, m, v, delay ? t : 0);
    if (this.t0) { this.lat.push(performance.now() - this.t0); if (this.lat.length > 400) this.lat.shift(); this.t0 = 0; }
    this.inst[i].strike(pad, v, this.now + delay);
    if (i !== DRUMS) this.remember(m, t, who, false, i);
    const r = this.loop.heard(i, pad, m, v, t - this.outLat);
    this.cheerOn(i, pad);
    if (!held) return null;
    return () => { this.band.release(voice, this.ctx.currentTime); if (r) r.h = Math.min(4, this.ctx.currentTime - t); };
  }
  remember(m, t, who, loop, i) { const r = this.recent[this.recentI = (this.recentI + 1) % this.recent.length]; r.m = m; r.t = t; r.who = who; r.loop = loop; r.i = i; r.n = who ? who.n : 0; }
  // what she would hear rubbing against a new note: other fingers just now or still holding, and the loops' latest notes
  sounding(t, who, i) {
    const out = [];
    for (const r of this.recent) {
      const age = t - r.t;
      if (r.loop ? age > -0.05 && age < 0.3 : r.who !== who && r.i === i && (age < 0.12 || (i === PIANO && r.who && r.who.id >= 0 && r.who.pad >= 0 && r.who.n === r.n && age < 4))) out.push(r.m);
    }
    return out;
  }
  loopNote(i, n, when) {
    this.band.play(i, n.pad, n.m, n.v, when, { loop: true, hold: n.h });
    if (i !== DRUMS) this.remember(n.m, when, null, true, i);
    this.queue.push({ when, i, n });
  }
  // loop notes that were handed out but not heard yet are not coming after all (hushed, replaced, or a new tempo)
  takeBack(i, from, quiet) {
    this.band.drop(i, from, quiet);
    for (let k = this.queue.length - 1; k >= 0; k--) if (this.queue[k].i === i && this.queue[k].when > from) this.queue.splice(k, 1);
    for (const r of this.recent) if (r.loop && r.i === i && r.t > from) r.t = -9;
  }
  beatTick(slot, when) {
    if (!this.btnOn || this.beatVol < 0.05) return;
    const v = this.beatVol, b = (((slot / 2) % 8) + 8) % 8, on = slot % 2 === 0;
    if (this.beat === 1) { if (on) this.band.tick(b % 2 ? 'tokHi' : 'tok', 0.8 * v, when); else this.band.tick('brush', 0.9 * v, when); } else if (this.beat === 2) { if (on) this.band.tick(b % 2 ? 'brush' : 'tok', (b % 2 ? 1 : 0.6) * v, when); } else if (on) this.band.tick(b === 0 || b === 4 ? 'tokHi' : 'tok', 0.72 * v, when);
  }

  // ---------------------------------------------------------------- the loop button
  tapLoop() {
    this.button.press();
    this.usedBtn = true;
    if (this.loop.rec || this.loop.armed >= 0) return; // already listening to her: another tap changes nothing
    this.loop.arm(this.front); this.armedFor = 0;
    this.say('Now play!');
    this.hintAt = 2.2;
  }
  looped(i) {
    this.dirty = true;
    const n = this.loop.count;
    if (n >= 2) this.showStar();
    this.nextAdd = this.now + 3.2; this.adds = 0;
    if (this.friends[i].userData.face) setFace(this.friends[i].userData.face, 'joy');
  }
  // the loop's friend: tap to hush its part, tap again to bring it back
  tapFriend(i) {
    const p = this.loop.parts[i], f = this.friends[i];
    f.userData.nudge = 1;
    if (!p || !p.notes.length || (this.loop.rec && this.loop.rec.part === i && this.loop.rec.kept)) return;
    this.loop.setOn(i, !p.on);
    if (f.userData.face) setFace(f.userData.face, p.on ? 'joy' : 'sleep');
  }
  setBeat(k) {
    this.beatPals.forEach((p, i) => { if (i === k) p.userData.nudge = 1; });
    if (k === this.beat) return;
    this.beat = k; this.loop.setBpm(BEATS[k].bpm);
  }

  // ---------------------------------------------------------------- songs
  fillRack() {
    for (const d of this.discs) this.root.remove(d);
    this.discs = store.songs(this.meta.id).reverse().map((s) => { const d = makeRecord(s); this.root.add(d); return d; });
  }
  seatRecord(d, k) { rackSpot(k, _v).multiplyScalar(this.rackSpot.s).add(this.rackSpot.pos); d.position.copy(_v); d.scale.setScalar(this.rackSpot.s); const a = project(_v), b = project(_w.copy(_v).setX(_v.x + 0.52 * this.rackSpot.s)); this.discPx = Math.abs(b.x - a.x); }
  // Keep the song as it is now. Returns its record, sitting at the front of the shelf.
  keep() {
    this.loop.finish();
    const song = this.loop.save(this.beat); if (!song || !this.dirty) return null;
    const all = store.songs(this.meta.id);
    if (all.length >= 6) { // the shelf is full: a little one-loop song makes room before a bigger one does, and never pushes a bigger one off
      const small = (q) => Object.keys(q.p).length < 2, k = all.findIndex(small);
      if (k < 0 && small(song)) return null;
      if (k > 0) all.forEach((q, j) => { if (j !== k) store.addSong(this.meta.id, q); });
    }
    song.id = all.length ? all[all.length - 1].id + 1 : 1;
    store.addSong(this.meta.id, song); this.dirty = false;
    return song;
  }
  tapRecord(d) {
    if (this.playing === d) { // tap it again: it stops
      this.playing = null; if (this.keep()) { this.fillRack(); this.discs.forEach((q, k) => this.seatRecord(q, k)); } // (with whatever she added to it)
      this.clearSong(); if (!this.beatPals.length) this.setBeat(0); this.hideStar(); return;
    }
    const mine = this.keep(); // never lose what she was making
    this.clearSong();
    this.loop.load(d.userData.song); this.dirty = false;
    this.setBeat(d.userData.song.b || 0);
    this.loop.restart(this.ctx.currentTime + 0.14);
    if (mine) { const song = d.userData.song; this.fillRack(); this.discs.forEach((q, k) => this.seatRecord(q, k)); d = this.discs.find((q) => q.userData.song.id === song.id) || null; }
    this.playing = d;
    if (this.loop.count < 2) this.hideStar();
    if (!this.btnOn) this.giveButton(false);
    if (this.loop.count >= 2) this.showStar();
    this.nextAdd = 0;
  }
  clearSong() {
    this.loop.load({ p: {} });
    for (const f of this.friends) if (f.userData.face) setFace(f.userData.face, 'happy');
  }

  // ---------------------------------------------------------------- showing how (hands only ever show)
  giveButton(demo = true) {
    if (this.btnOn) return;
    this.btnOn = true; this.button.g.visible = true;
    this.loop.restart(this.ctx.currentTime + 0.3);
    if (demo) { this.say('Tap the red button!'); this.s.wait(0.8).then(() => { if (!this.usedBtn) this.showButton(); }); }
  }
  showButton() { this.button.g.localToWorld(_v.set(0, 1.5, 0.6)); fx.ghostPath([_v.clone()], { mode: 'tap' }); }
  showHint() {
    const q = this.inst[this.front], at = (x, y, z) => q.g.localToWorld(new T.Vector3(x, y, z));
    if (this.front === GUITAR) { const [a, b] = q.hand(); fx.ghostPath([a, b, a.clone()], { mode: 'drag', maxDur: 3 }); }
    else if (this.front === PIANO) fx.ghostPath([at(-1.9, 1.75, 1.0), at(1.9, 1.75, 1.0)], { mode: 'drag', maxDur: 2.6 });
    else if (this.front === DRUMS) fx.ghostPath([at(0, 1.36, 0.8), at(-2.42, 1.62, 0.95), at(0, 3.32, 0.25)], { mode: 'scan', maxDur: 2.8 });
    else fx.ghostPath([at(-2.8, 1.6, 0.6), at(2.8, 1.6, 0.6)], { mode: 'drag', maxDur: 2.6 });
  }
  guide(dt) {
    if (this.phase !== 'play') return;
    let down = false; for (const p of this.fingers) if (p.id >= 0) down = true;
    if (!down) this.quiet += dt;
    if (this.played) this.played += dt;
    if (!this.btnOn && this.played > L1_FREE && !down) this.giveButton();
    // waiting for a first note that doesn't come: after a while the button rests
    if (this.loop.armed >= 0) { this.armedFor += dt; if (this.armedFor > 14) this.loop.disarm(); }
    if (this.quiet > this.hintAt) {
      const song = this.loop.count > 0;
      if (!this.seen[this.front] || this.loop.armed >= 0) { if (!this.seen[this.front]) this.say(PLAY[this.front]); this.showHint(); this.hintAt = this.quiet + 8; }
      else if (this.btnOn && !song) { this.say('Tap the red button!', { voice: !this.toldBtn }); this.toldBtn = true; this.showButton(); this.hintAt = this.quiet + 18; }
      else if (song) this.hintAt = this.quiet + 20; // she is listening to her song: leave her be
      else { this.showHint(); this.hintAt = this.quiet + 14; }
    }
    if (this.loop.count && !this.starOn && !this.loop.rec) { this.alone = (this.alone || 0) + dt; if (this.alone > 25) this.showStar(); } else this.alone = 0;
    // one easy idea after each new loop, that she can ignore
    if (this.nextAdd && this.now > this.nextAdd && !this.loop.rec && this.loop.armed < 0) {
      const next = [GUITAR, DRUMS, PIANO, XYLO].find((i) => !this.loop.parts[i]);
      this.nextAdd = 0;
      if (next === undefined) this.say('Tap the star!');
      else if (next === this.front) { this.showButton(); } else { this.say(ADD[next]); this.beckon = { i: next, t: 0 }; }
    }
  }
  showStar() { if (!this.starOn) { this.starOn = true; this.star.visible = true; } }
  hideStar() { this.starOn = false; } // (it goes back up on its cords)

  // ---------------------------------------------------------------- every frame
  cheerOn(i, pad) { const u = this.friends[i].userData; u.arm = 1; u.side = pad % 2 ? 1 : -1; }
  update(dt, t) {
    this.now = t;
    if (innerWidth * 10000 + innerHeight !== this.size) this.layout();
    this.loop.pump();
    const heard = this.ctx.currentTime - this.outLat;
    for (let k = this.queue.length - 1; k >= 0; k--) {
      const e = this.queue[k]; if (e.when > heard) continue;
      this.queue[k] = this.queue[this.queue.length - 1]; this.queue.pop();
      if (heard - e.when > 0.3) continue;
      const q = this.inst[e.i];
      if (e.i === GUITAR) q.strike(e.n.pad, e.n.v, t, 0.72); else if (e.i === PIANO) q.strike(e.n.pad, e.n.v, t, e.n.h || 0.16); else q.strike(e.n.pad, e.n.v, t);
      this.cheerOn(e.i, e.n.pad);
    }
    if (this.moves.length) this.stepMoves(dt); else this.thinkAhead();
    for (const q of this.inst) q.update(dt, t);
    this.guide(dt);

    // the song makes a little room when someone is speaking; the soft beat rests when nobody is playing
    const quietMix = voiceBusy() ? 0.55 : 1;
    if (quietMix !== this.wasMix) { this.wasMix = quietMix; this.band.fade(this.band.mix, MIX * quietMix, 0.12); }
    const wantBeat = !this.loop.running ? 0 : this.phase !== 'play' ? 0.5 : this.loop.count === 0 && this.quiet > 22 ? 0 : this.loop.count > 1 ? 0.6 : 1;
    if (wantBeat && this.beatVol < 0.05) { this.beatVol = wantBeat * 0.6; this.loop.again(BEAT); } // she is back: so is the beat, at once
    this.beatVol += (wantBeat - this.beatVol) * Math.min(1, dt * 2);

    // the loop button
    if (this.btnOn) {
      this.btnK = Math.min(1, this.btnK + dt / 0.7);
      const q = this.btnSpot, away = (1 - ease(this.btnK)) * 6;
      this.button.g.position.set(q.pos.x + away, q.pos.y, q.pos.z); this.button.g.scale.setScalar(q.s);
      const r = this.loop.rec, part = this.loop.parts[this.front], mine = r && r.part === this.front;
      this.button.set(mine ? 'rec' : this.loop.armed === this.front ? 'armed' : part && part.notes.length ? 'loop' : 'off', this.front);
      const pos = this.loop.pos(heard);
      const lap = mine ? Math.max(0, Math.min(7.999, (pos - r.start) / 2)) : ((((pos - (part ? part.start || 0 : 0)) / 2) % 8) + 8) % 8;
      this.button.update(dt, t, lap, this.loop.running && (!part || part.on));
    }
    // the star comes down on its cords and settles
    if (this.star.visible) {
      this.starK += ((this.starOn ? 1 : 0) - this.starK) * Math.min(1, dt * 3.2); if (!this.starOn && this.starK < 0.02) this.star.visible = false;
      const q = this.starSpot, full = this.loop.count > 3 ? 1 : 0, pulse = 1 + (full ? 0.07 * Math.sin(t * 4) : 0.02 * Math.sin(t * 2));
      this.star.position.set(q.pos.x, q.pos.y + (1 - this.starK) * 5, q.pos.z); this.star.scale.setScalar(q.s * pulse);
      this.star.rotation.z = q.up + Math.sin(t * 1.3) * 0.03; this.star.rotation.y = Math.sin(t * 0.9) * 0.22;
    }
    if (this.beckon) { // the instrument that could come next gives a small hop
      const b = this.beckon, g = this.inst[b.i].g; b.t += dt;
      let off = this.slot[b.i] < 0; for (const m of this.moves) if (m.o === g) off = true; // (it is on its way somewhere: that comes first)
      if (off || b.t > 1.6) { if (!off) g.position.y = STEP_Y; this.beckon = null; } else g.position.y = STEP_Y + Math.abs(Math.sin(b.t * Math.PI / 0.8)) * 0.32 * (1 - b.t / 2);
    }
    for (const d of this.discs) if ((d === this.playing && this.loop.running) || d.userData.fly) d.rotation.z -= dt * 2.6; else d.rotation.z += (Math.round(d.rotation.z / (Math.PI * 2)) * Math.PI * 2 - d.rotation.z) * Math.min(1, dt * 5);
    this.dance(dt, heard);
  }
  // Friends move with the music, and stop when it stops: arms on the notes they play, a sway on the beat. A hushed one naps.
  dance(dt, heard) {
    const beat = this.loop.pos(heard) / 2, up = Math.abs(Math.sin(beat * Math.PI)), sway = Math.sin(beat * Math.PI);
    for (let i = 0; i < 4; i++) {
      const u = this.friends[i].userData, o = u.pose, p = this.loop.parts[i], on = this.loop.running && p && p.on && p.notes.length ? 1 : 0; if (!o) continue;
      u.arm = Math.max(0, u.arm - dt * 5); u.nudge = Math.max(0, (u.nudge || 0) - dt * 2.6);
      u.go = (u.go || 0) + (on - (u.go || 0)) * Math.min(1, dt * 5);
      const n = Math.sin(u.nudge * Math.PI);
      o.fwd = 0.55 * Math.max(u.go * 0.5, u.arm); o[u.side > 0 ? 'upR' : 'upL'] = 0.75 * u.arm * u.arm; o[u.side > 0 ? 'upL' : 'upR'] = 0;
      o.by = 0.07 * up * u.go; o.bz = 0.06 * sway * u.go; o.hz = 0.1 * sway * u.go + 0.16 * n; o.hx = p && !p.on ? 0.22 : 0.06 * up * u.go; o.k = 0.07 * n;
    }
    this.beatPals.forEach((p, i) => {
      const o = p.userData.pose, on = i === this.beat && this.loop.running ? 1 : 0; if (!o) return;
      p.userData.nudge = Math.max(0, (p.userData.nudge || 0) - dt * 2.6);
      const go = (p.userData.go = (p.userData.go || 0) + (on - (p.userData.go || 0)) * Math.min(1, dt * 5));
      o.y = go * (i === 1 ? 0.34 : i === 0 ? 0.12 : 0) * up; o.bz = go * sway * (i === 2 ? 0.12 : 0.06); o.up = i === 1 ? go * 0.7 * up : 0; o.k = 0.1 * Math.sin(p.userData.nudge * Math.PI);
    });
    if (this.level < 2 && this.pip.userData.pose && this.btnOn) { const o = this.pip.userData.pose; o.by = 0.05 * up * this.beatVol; o.upR = (0.35 + 0.4 * up) * this.beatVol; o.hz = 0.06 * sway * this.beatVol; } // Pip conducts
  }

  // ---------------------------------------------------------------- the star: everyone plays her song
  tapStar() { if (this.phase !== 'play') return; this.phase = 'show'; this.finale(); }
  onFinale() {
    fx.clearHands();
    this.loop.disarm(); this.loop.finish();
    this.loop.parts.forEach((p, i) => { if (p) { p.on = true; if (this.friends[i].userData.face) setFace(this.friends[i].userData.face, 'joy'); } });
    this.loop.restart(this.ctx.currentTime + 0.35);
    const song = this.keep();
    if (song) { // her new record spins out of the star and onto the shelf
      const old = this.discs, d = makeRecord(song), kept = store.songs(this.meta.id), gone = old.findIndex((q) => !kept.some((k) => k.id === q.userData.song.id));
      this.root.add(d); d.userData.fly = true;
      if (gone >= 0) this.root.remove(old.splice(gone, 1)[0]);
      this.discs = [d, ...old];
      const s = this.rackSpot.s, from = this.star.position.clone(), to = rackSpot(0, new T.Vector3()).multiplyScalar(s).add(this.rackSpot.pos);
      from.z = to.z + 0.8;
      const was = old.map((q) => q.position.clone());
      this.s.anim(1.5, (e, p) => {
        d.position.lerpVectors(from, to, e); d.position.y += Math.sin(p * Math.PI) * 1.4; d.scale.setScalar(s * (1 + Math.sin(p * Math.PI) * 0.9));
        old.forEach((q, k) => { q.position.lerpVectors(was[k], rackSpot(k + 1, _v).multiplyScalar(s).add(this.rackSpot.pos), e); });
      }, ease).then(() => { d.userData.fly = false; this.playing = d; });
    }
  }
  creationView() { return null; }             // everything is already on screen: her band
  creationObjects() { return []; }            // (the instruments themselves stay playable)
  async showOff() {}
  get admireTime() { return (LAP * this.loop.eighth) * 2 + 0.4; } // twice through
  async takePhoto() {
    // The song ends here: no more notes, the last ones ring out, and everyone comes to rest for the picture.
    this.phase = 'gone'; this.loop.running = false;
    for (let i = BEAT; i < 4; i++) this.takeBack(i, this.ctx.currentTime);
    for (let i = 0; i < 4; i++) this.band.fade(this.band.loop[i], 0, 0.35);
    this.band.fade(this.band.beat, 0, 0.35);
    return super.takePhoto();
  }

  dispose() {
    if (this.phase === 'play') this.keep(); // she went home in the middle of a song, even a one-loop song: it is on the shelf next time
    this.loop.running = false;
    this.band.dispose();
    super.dispose();
  }

  // ---------------------------------------------------------------- autoplay (tools/autoplay.js, once a second)
  // Plays a few notes on every instrument with real pointer events, loops each one, then taps the star.
  autoStep() {
    if (this.phase !== 'play') return;
    const c = document.getElementById('c'), q = this.inst[this.front], a = (this.auto = this.auto || { k: 0, order: [GUITAR, DRUMS, PIANO, XYLO], i: 0 });
    const fire = (type, pt, id = 91) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: pt.x, clientY: pt.y, bubbles: true, pointerType: 'touch', width: 20, height: 20 }));
    const at = (x, y, z) => project(q.g.localToWorld(new T.Vector3(x, y, z)));
    const drag = (p0, p1, n = 8) => { fire('pointerdown', p0); for (let i = 1; i <= n; i++) this.s.wait(i * 0.03).then(() => fire('pointermove', { x: p0.x + ((p1.x - p0.x) * i) / n, y: p0.y + ((p1.y - p0.y) * i) / n })); this.s.wait(n * 0.03 + 0.05).then(() => fire('pointerup', p1)); };
    const tap = (pt, id) => { fire('pointerdown', pt, id); this.s.wait(0.12).then(() => fire('pointerup', pt, id)); };
    const notes = (n) => {
      if (this.front === GUITAR) { if (n % 3 === 2) tap(project(q.spot(n % 9 === 2 ? 1 : 0))); else { const [a, b] = q.hand(); drag(project(a), project(b)); } }
      else if (this.front === PIANO) { if (n % 3 === 2) drag(at(-2.6, 1.7, 1.05), at(2.4, 1.7, 1.05), 10); else { tap(at(-1.14, 1.6, 1.2), 91); tap(at(0.38, 1.6, 1.2), 92); } }
      else if (this.front === DRUMS) { tap(at(0, 1.36, 0.78), 91); this.s.wait(0.36).then(() => tap(n % 2 ? at(-2.42, 1.62, 0.95) : at(-2.36, 3.62, 0.1), 92)); }
      else if (n % 2) tap(at(-2.8 + (n % 7) * 0.8, 1.5, 0.6)); else drag(at(-2.8, 1.5, 0.6), at(2.8, 1.5, 0.6), 10);
    };
    const mid = (b) => ({ x: ((b.x0 + b.x1) / 2) * innerWidth, y: ((b.y0 + b.y1) / 2) * innerHeight });
    if (a.i >= 4) { if (this.starOn && ++a.k > 5) tap(project(this.star.position)); return; }
    if (this.front !== a.order[a.i]) { if (!this.moves.length) tap(mid(this.spotOf(a.order[a.i]).b)); return; }
    const k = a.k++;
    if (k < 2) notes(k);
    else if (k === 2) { this.giveButton(); }
    else if (k === 3) tap(mid(this.btnSpot.b));
    else if (k < 8) notes(k);
    else if (!this.loop.rec && this.loop.parts[this.front]) { a.i++; a.k = 0; }
  }
}
