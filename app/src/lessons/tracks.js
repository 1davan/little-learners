// Follow the footprints (docs/design/ISLANDS.md, Dino Island 4). Topics mt_6msyXavNJf (making and controlling marks),
// mt_u0TeRwRII_ (dinosaur sizes), mt_XirhnAB6Ye (asking questions).
// A row of footprints crosses soft mud. She draws along it with her finger: her line runs exactly under it, each print
// fills with colour and sings, and Pip trots behind. At the end she pulls the big leaves aside and finds who it was
// (or, from Level 2, picks whose feet made the big last print). The friend does its own silly walk back along her line.
//   Level 1: straight, down, hill, dip, two slopes. Level 2: wave, zigzag, half circle, humps, an S; whose feet? (of 2)
//   Level 3: loops and spirals; whose feet? (of 3)
// The six strokes lie side by side on one sheet of mud, so the end is a picture of all her lines (tracks-paths.js).
//
// The drawing (trace): the line's head may move to any place within `reach` ahead of it that her finger comes within
// TOL of. Every pointer sample counts and long jumps are walked in small steps, so slow, fast, lifted and wobbly fingers
// and taps on the next print all work, nothing is ever lost, and the answer is drawn in the same frame.
import * as T from '../three.js';
import { Lesson } from '../engine/lesson.js';
import { scene, camera, setCamera, project, screenRadius } from '../engine/stage.js';
import { input } from '../engine/input.js';
import { sfx } from '../engine/audio.js';
import { fx, HAND_SVG } from '../engine/fx.js';
import { Ease } from '../engine/tween.js';
import { makeAnimal, setFace, poke } from '../engine/actors.js';
import { makeDuck } from '../engine/beach.js';
import { talk } from '../engine/faces.js';
import { basic } from '../engine/toon.js';
import { scInstances } from '../engine/scenery.js';
import { LEVELS, Path, cellAt, SHEET, CELL } from './tracks-paths.js';
import { makeSheet, Prints, PRINT_SIZE, Ribbon, MudMarks, HALF } from './tracks-ground.js';
import { Bush } from './tracks-bush.js';
import { WHO, KEYS } from './tracks-walks.js';
import { tsfx } from './tracks-sound.js';
import { lighten, lightGeo } from './tracks-lod.js';
import { route } from './tracks-route.js';

const TOL = 1.25, REACH = 2.3;      // how far off the line still counts, how far ahead she may touch
const PIP = 0.5, BEHIND = 1.35;     // Pip's size, and how far behind the head of the line Pip trots
const GAP = 0.94, BIG = 1.3;         // from print to print; from the end of the line to the middle of the big print
const OUT = 0.25;                   // how far before the end of the line a friend from the bush lands
const FINE = 2900;                  // triangles a friend (and as many again for its ink) is drawn with
const LEAVES = 0.85, OPEN = 2.95, NEAR = 1.05; // what Pip walks round: an open bush (its middle this far forward, its reach), a friend
const COLORS = [
  [0xf0604e, 0xffb02e, 0x4fb457, 0x3f9be2, 0x9a6adb, 0xf27bb0],
  [0xe9524a, 0x3c97d6, 0x54ab4a, 0xffc12e, 0x8f63d0, 0xef7fae],
  [0xff7a68, 0xffc64a, 0x7fd676, 0x5fc4f2, 0xb491f2, 0xff9cc6],
];
const LOOKS = [
  { mud: 0xdcb083, light: 0xebc79c, shade: 0xc99b70, wet: 0xb98a62, stone: 0xe9dcc8, shadow: 0xb9a3bd, print: 0x9a6c4c, printLit: 0xc98f5e, lip: 0xf0d2ab, groove: 0xb98a62, pale: 0.26,
    leaves: [0x62b85a, 0x7ccb62, 0x4fa55a], vein: 0xb5dd86, collar: 0x86c663, bloom: [0xff9db4, 0xfff2df, 0xffc46b], fern: 0x6cb557, stone2: 0xffffff, moss: 0x93c55e },
  { mud: 0xdfae72, light: 0xf2ca88, shade: 0xc8935f, wet: 0xb57f54, stone: 0xf3dfbd, shadow: 0xb99bae, print: 0x94603f, printLit: 0xc98a52, lip: 0xf7d7a0, groove: 0xb57f54, pale: 0.26,
    leaves: [0x8cb24e, 0xabc258, 0x739f50], vein: 0xdfe08c, collar: 0xb3bf58, bloom: [0xf08a5a, 0xffe6ae, 0xf3a2b4], fern: 0x9cb84e, stone2: 0xfff0dc, moss: 0xb4bf58 },
  { mud: 0x8d8bb0, light: 0xa19fc2, shade: 0x7a7aa3, wet: 0x686a95, stone: 0xb8b9d8, shadow: 0x9ba0cc, print: 0x54527f, printLit: 0x8482bd, lip: 0xb3b1d3, groove: 0x6d6e99, pale: 0.3,
    leaves: [0x4f9f8c, 0x68b496, 0x438c86], vein: 0x9ad6bd, collar: 0x62a894, bloom: [0xd6a6e6, 0xe6e6fb, 0x9fc4f5], fern: 0x529c86, stone2: 0xa9b4d8, moss: 0x5ea08c },
];
const V = (x, y, z) => new T.Vector3(x, y, z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const _a = V(0, 0, 0), _b = V(0, 0, 0), _ray = new T.Ray(), _ground = new T.Plane(V(0, 1, 0), 0), _hit = V(0, 0, 0);
const _cam = new T.PerspectiveCamera();
const _m4 = new T.Matrix4(), _frustum = new T.Frustum(), _ball = new T.Sphere();
const angle = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

export default class TracksLesson extends Lesson {
  get totalRounds() { return 6; }

  // ================================================================ the place
  build() {
    this.look = LOOKS[this.level];
    this.seen = {};                 // actions whose demo she has had
    this.ptr = null; this.fingers = new Map();
    this.waveT = 0; this.time = 0; this.free = 0;
    this.root.add(makeSheet(this.look));
    this.marks = new MudMarks(this.look);
    this.root.add(this.marks.group);
    this.addPlants();
    this.cells = LEVELS[this.level].map((d, i) => this.makeCell(d, i));
    this.offs.push(() => { for (const c of this.cells) { c.prints.dispose(); c.ribbon.dispose(); } });
    // the light on the next print: a soft ring that opens on the ground
    this.ring = new T.Mesh(new T.RingGeometry(0.52, 0.64, 40), basicFade(0xffffff));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.075; this.ring.visible = false;
    this.ring.userData.noPoke = true;
    this.root.add(this.ring);
    // Pip waits beside the first print
    const pip = this.pip;
    pip.scale.setScalar(PIP); pip.userData.baseScale = PIP;
    lighten(pip, FINE);
    for (const c of this.cells) c.wait = this.waitSpot(c);
    this.cell = this.cells[0];
    this.pipS = 0; this.pipV = 0; this.pipOn = false; this.way = [];
    pip.position.copy(this.cell.wait); pip.rotation.y = this.waitYaw();
    this.enter(0, true);

    const cv = document.getElementById('c');
    const down = (e) => this.onDown(e), move = (e) => this.onMove(e), up = (e) => this.onUp(e);
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    this.offs.push(() => { cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); });
    this.offs.push(input.onMiss((x, y) => this.takes(x, y))); // (first in line: a touch on her work never pokes what is behind it)
    const onResize = () => { if (!this.dead) this.show(this.viewName, 0.3); };
    window.addEventListener('resize', onResize);
    this.offs.push(() => window.removeEventListener('resize', onResize), () => this.dropHand());
  }
  makeCell(d, i) {
    const o = cellAt(i), L = this.look, color = COLORS[this.level][i], path = new Path(d.pts, o);
    // footprints: left, right, left... a little to each side, toes the way it went
    // (where the line crosses itself or runs back beside itself, a print that would lie on an earlier one is left out)
    const items = [], n = Math.max(3, Math.round((path.L - 0.7) / GAP)), size = PRINT_SIZE[d.who] * (this.level === 2 ? 0.86 : 0.94);
    for (let k = 0; k <= n; k++) {
      const s = 0.35 + ((path.L - 0.7) * k) / n, side = k % 2 ? 1 : -1;
      path.at(s, _a);
      const h = path.heading(s), nx = -Math.cos(h), nz = Math.sin(h);
      const it = { s, x: _a.x + nx * 0.15 * side, z: _a.z + nz * 0.15 * side, ry: h - side * 0.1, size };
      if (k === n || !items.some((q) => s - q.s > GAP * 1.5 && Math.hypot(q.x - it.x, q.z - it.z) < 0.78)) items.push(it);
    }
    const prints = new Prints(d.who, items, L, color), ribbon = new Ribbon(path, color, L);
    const line = new T.Group(); line.add(ribbon.mesh, prints.group); this.root.add(line);
    const c = { i, d, o, path, prints, ribbon, line, color, head: 0, drawn: 0, who: d.who, cast: [] };
    c.box = new T.Box3();
    for (let s = 0; s <= path.L; s += 0.5) c.box.expandByPoint(path.at(s, _b));
    c.box.expandByScalar(0.6);
    path.at(path.L, _a);
    if (d.bush) {
      const l = Math.hypot(d.bush[0], d.bush[1]), dx = d.bush[0] / l, dz = -d.bush[1] / l;
      c.bush = new Bush(_a.x + dx * 1.95, _a.z + dz * 1.95, L, i, -Math.sign(dx));
      this.root.add(c.bush.group);
      c.friend = this.makeFriend(d.who);
      c.friend.g.visible = false;
      // Pip stands to the side, clear of the leaves that fold down, and watches
      c.stand = V(c.bush.pos.x - Math.sign(dx) * 2.7, 0, c.bush.pos.z + 2.5);
    } else {
      // the last footprint is a big one, and its owner waits behind it with the others, each beside its own small print
      const kinds = [...d.among]; kinds.splice(d.at, 0, d.who);
      const cx = _a.x + (kinds.length === 3 ? 2.2 : 2.5), gap = kinds.length === 3 ? 2.15 : 2.5;
      c.spot = path.at(path.L + BIG, V(0, 0, 0));
      const row = c.spot.z - 2.45; // close behind it, clear of its toes
      c.big = new Prints(d.who, [{ s: 0, x: c.spot.x, z: c.spot.z, ry: path.heading(path.L), size: PRINT_SIZE[d.who] * 1.75 }], L, color);
      this.root.add(c.big.group);
      c.cast = kinds.map((k, j) => {
        const f = this.makeFriend(k), x = cx + (j - (kinds.length - 1) / 2) * gap;
        f.g.position.set(x, 0, row - 0.75); f.g.rotation.y = (cx - x) * 0.05;
        f.sample = new Prints(k, [{ s: 0, x, z: row + 0.62, ry: 0, size: PRINT_SIZE[k] * 1.12 }], L, color);
        this.root.add(f.sample.group);
        f.right = k === d.who;
        return f;
      });
      c.friend = c.cast.find((f) => f.right);
      c.stand = V(_a.x - 1.3, 0, _a.z + 1.5); // on the near side of her line, clear of every foot she may tap
    }
    return c;
  }
  makeFriend(kind) {
    const w = WHO[kind], g = kind === 'duck' ? makeDuck() : makeAnimal(kind);
    g.scale.setScalar(w.size); g.userData.baseScale = w.size;
    g.userData.height ??= 2.3;
    lighten(g, FINE);
    this.root.add(g);
    return { kind, g, w, h: g.userData.height * w.size, walk: null };
  }
  addPlants() {
    const L = this.look, x0 = SHEET.x - SHEET.w / 2, z0 = SHEET.z - SHEET.d / 2, fern = [], rock = [];
    // round the sheet, and where four strokes meet: never on a path
    const at = [[-1.0, 1.2, 0], [-1.1, 7.6, 1], [-0.9, 13.0, 0], [-0.4, 19.7, 1], [9.0, 20.6, 0], [16.4, 20.5, 1], [22.0, 20.7, 0], [29.5, 20.4, 0], [37.4, 19.2, 1], [38.4, 12.2, 0], [38.2, 6.0, 1], [37.8, -0.4, 0], [28.0, -0.9, 1], [20.4, -1.1, 0], [12.6, -0.9, 1], [5.0, -1.0, 0]];
    at.forEach(([x, z, big], i) => {
      fern.push({ x: x0 + x, y: 0, z: z0 + z, s: big ? 0.95 : 0.75, ry: i * 1.7 });
      if (i % 2) { rock.push({ x: x0 + x + 1.15, y: -0.03, z: z0 + z + 0.35, s: 0.34 + 0.12 * (i % 3), ry: i * 2.1 }); fern.push({ x: x0 + x - 0.95, y: 0, z: z0 + z + 0.5, s: 0.55, ry: i }); }
    });
    // (in eight parts: only what is in the picture is drawn)
    this.tufts = [];
    for (let q = 0; q < 8; q++) {
      const mine = (it) => Math.min(3, Math.floor(((it.x - x0 + 1.5) / (SHEET.w + 3)) * 4)) + 4 * (it.z > SHEET.z) === q, f = fern.filter(mine), r = rock.filter(mine), t = scInstances('prop_tracks', 'tuft', f, { tint: L.fern, ink: 0.016 });
      this.tufts.push(t);
      for (const g of [t, scInstances('prop_dinoland', 'prop_dinoland', r, { tint: L.stone2, ink: 0.018 }), scInstances('prop_dinoland', 'moss', r, { tint: L.moss, ink: 0 })]) if (g) { g.traverse((o) => { if (o.isMesh) o.geometry = lightGeo(o.geometry, 240); }); g.userData.noPoke = true; this.root.add(g); }
    }
  }
  // Where Pip waits for her to begin: close to the first print, but clear of every print, bush and friend, and never
  // between her eyes and a print (Pip hides about 1.5 of the ground behind it).
  waitSpot(c) {
    const S = c.path.at(0.35, V(0, 0, 0)), h = c.path.heading(0.35), prints = c.big ? [...c.prints.items, ...c.big.items, ...c.cast.map((f) => f.sample.items[0])] : c.prints.items;
    let best = null, bd = 1e9;
    for (let r = 1.15; r <= 4.6; r += 0.23) for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2, x = S.x + Math.sin(a) * r, z = S.z + Math.cos(a) * r;
      if (!this.onSheet(x, z)) continue;
      if (prints.some((q, i) => Math.abs(q.x - x) < 0.92 && q.z - z < 0.72 && q.z - z > (i ? -1.9 : -2.4))) continue;
      if (this.cells.some((q) => q.bush && Math.hypot(q.bush.pos.x - x, q.bush.pos.z + LEAVES - z) < OPEN + 0.05)) continue;
      if (c.cast.some((f) => Math.abs(f.g.position.x - x) < 1.3 && Math.abs(f.g.position.z - z) < 1.9)) continue;
      // best: near, behind the way the prints go, and not further out than her line is anyway
      const out = Math.max(0, c.box.min.x - x) + Math.max(0, x - c.box.max.x) + 1.6 * (Math.max(0, c.box.min.z + 1 - z) + Math.max(0, z - c.box.max.z));
      if (c.d.round && Math.hypot(c.o.x + c.d.round[0] - x, c.o.z - c.d.round[1] - z) < c.d.round[2]) continue;
      const d = r + 0.5 * (1 + Math.cos(a - h)) + 0.45 * out;
      if (d < bd) { bd = d; best = V(x, 0, z); }
    }
    return best || c.path.at(-0.95, V(0, 0, 0));
  }
  waitYaw() { const w = this.cell.wait; this.cell.path.at(0.35, _b); return clamp(Math.atan2(_b.x - w.x, _b.z - w.z + 1.2), -0.95, 0.95); }
  // ================================================================ looking at it
  // The camera that holds all of `pts` in the clear part of the window, looking down at the given pitch.
  fit(pts, pitch, { top = 0.15, bottom = 0.05, side = 0.045 } = {}) {
    const p = (pitch * Math.PI) / 180, tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2)), asp = camera.aspect;
    const f = V(0, -Math.sin(p), -Math.cos(p)), u = V(0, Math.cos(p), -Math.sin(p)), look = V(0, 0, 0);
    for (const q of pts) look.addScaledVector(q, 1 / pts.length);
    let d = 12;
    for (let n = 0; n < 40; n++) {
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const q of pts) {
        _a.copy(q).sub(look);
        const z = d + _a.dot(f), x = _a.x / (z * tan * asp), y = _a.dot(u) / (z * tan);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      const W = 2 - 4 * side, H = 2 - 2 * top - 2 * bottom;
      look.x += ((x0 + x1) / 2) * d * tan * asp * 0.8;
      look.addScaledVector(u, ((y0 + y1) / 2 - (bottom - top)) * d * tan * 0.8);
      d *= 1 + (Math.max((x1 - x0) / W, (y1 - y0) / H) - 1) * 0.8;
    }
    const down = -look.y / f.y; // on to the ground, along the same line
    look.addScaledVector(f, down);
    return { pos: look.clone().addScaledVector(f, -(d + down)), look };
  }
  view(name, c = this.cell, phase = this.phase) {
    const P = [], add = (x, y, z) => P.push(V(x, y, z));
    if (name === 'walk') {
      // the friend on the line she has just drawn, and the next line, ready for her finger: all of it where the picture
      // stays close enough, else its beginning (the camera goes on with her when she draws)
      const n = this.cells[c.i + 1], q = c.path, h = c.friend.h + 0.25;
      for (let s = 0; s <= q.L; s += 0.7) { q.at(s, _b); add(_b.x - 0.45, 0, _b.z + 0.5); add(_b.x + 0.45, h, _b.z); }
      add(n.wait.x - 0.55, 0, n.wait.z + 0.3); add(n.wait.x + 0.55, this.level === 2 ? 2 : 1.5, n.wait.z);
      for (const w of route(c.stand, n.wait, this.inTheWay())) add(w.x, 0, w.z + 0.35); // (Pip's way there)
      add(c.stand.x, 0, c.stand.z + 0.35);
      // of the ways to look at it, the one where the friend is biggest and nobody is cut by the edge
      const start = P.length, m = q.at(q.L * 0.5, V(0, 0, 0)), who = [...n.cast.map((f) => [f.g.position, 0.8, f.h]), ...this.cells.slice(0, c.i).map((k) => [k.friend.g.position, 0.7, k.friend.h])];
      let v = null, best = -9, lean = 52;
      for (const pitch of [52, 40]) for (const part of [2, 1, 0.6, 0.35, 3 / n.path.L]) {
        P.length = start;
        for (let s = 0; s <= n.path.L * Math.min(1, part); s += 0.7) { n.path.at(s, _b); add(_b.x, 0, _b.z + 0.55); add(_b.x, 0, _b.z - 0.55); }
        if (part === 2) { if (n.bush) { add(n.bush.pos.x - 1.6, 0, n.bush.pos.z + 1.5); add(n.bush.pos.x + 1.6, 1.95, n.bush.pos.z); } for (const f of n.cast) { add(f.g.position.x - 0.95, 0, f.g.position.z); add(f.g.position.x + 0.95, f.h + 0.1, f.g.position.z); } }
        const u = this.fit(P, pitch, { top: 0.13 });
        let good = 20 / u.pos.distanceTo(m) + (part >= 1 ? 0.03 : 0);
        for (const [p, w, h2] of who) if (this.cutIn(u, p, w, h2)) good -= 0.08;
        if (good > best) { best = good; v = u; lean = pitch; P.kept = P.slice(); }
      }
      // an earlier friend still cut in half: take a small step back for it, if that is enough
      const cut = who.slice(n.cast.length).filter(([p, w, h2]) => this.cutIn(v, p, w, h2));
      if (cut.length) {
        const u = this.fit([...P.kept, ...cut.flatMap(([p, w, h2]) => [V(p.x - w, 0, p.z + 0.4), V(p.x + w, h2, p.z)])], lean, { top: 0.13 });
        if (u.pos.distanceTo(m) < v.pos.distanceTo(m) * 1.15 && !cut.some(([p, w, h2]) => this.cutIn(u, p, w, h2))) v = u;
      }
      return v;
    }
    if (name === 'trace') {
      const p = c.path;
      for (let s = 0; s <= p.L; s += 0.7) { p.at(s, _b); add(_b.x, 0, _b.z + 0.55); add(_b.x, 0, _b.z - 0.55); }
      add(c.wait.x - 0.55, 0, c.wait.z + 0.3); add(c.wait.x + 0.55, this.level === 2 ? 2 : 1.5, c.wait.z);
      if (c.bush) { const b = c.bush.pos; const w = phase === 'show' ? 2.9 : 1.45; add(b.x - w, 0, b.z); add(b.x + w, 0, b.z); add(b.x, 0, b.z + w * 1.05); add(b.x, 1.95, b.z); }
      else { for (const f of c.cast) { const q = f.g.position; add(q.x - 0.95, 0, q.z); add(q.x + 0.95, f.h + 0.1, q.z); } add(c.spot.x + 0.9, 0, c.spot.z + 1.0); if (phase === 'show') add(c.stand.x, 0, c.stand.z + 0.35); }
      // as close as the window allows; where there is height to spare, clear of the Go! badge
      const a = this.fit(P, 50, { top: 0.13 }), b = this.fit(P, 50, { top: 0.245 });
      return b.pos.distanceTo(b.look) < a.pos.distanceTo(a.look) * 1.05 ? b : a;
    }
    if (name === 'bush') {
      const b = c.bush.pos, q = c.stand;
      add(b.x - 1.7, 0, b.z); add(b.x + 1.7, 0, b.z); add(b.x, 0, b.z + 2.6); add(b.x, 2.25, b.z);
      add(q.x + Math.sign(q.x - b.x) * 0.55, 0, q.z + 0.3); add(q.x, 1.5, q.z);
      return this.fit(P, 33, { top: 0.13 });
    }
    if (name === 'match') {
      for (const f of c.cast) { const q = f.g.position; add(q.x - 1.0, 0, q.z); add(q.x + 1.0, f.h + 0.1, q.z); }
      add(c.spot.x - 0.9, 0, c.spot.z + 0.95); add(c.spot.x + 0.9, 0, c.spot.z + 0.95); add(c.stand.x - 0.55, 0, c.stand.z + 0.3); add(c.stand.x, 1.5, c.stand.z);
      return this.fit(P, 44, { top: 0.13, side: 0.03 });
    }
    // everything she drew
    const w = SHEET.w / 2 - 0.3, h = SHEET.d / 2 - 0.4;
    for (const x of [-w, w]) for (const z of [-h, h]) add(SHEET.x + x, 0, SHEET.z + z);
    return this.fit(P, 58, { top: 0.1, bottom: 0.03, side: 0.02 });
  }
  // is a thing at p (this wide either side, this tall) cut by the edge of view v, or under a corner button or the caption?
  cutIn(v, p, w, h) {
    _cam.fov = camera.fov; _cam.aspect = camera.aspect; _cam.near = 0.1; _cam.far = 300; _cam.updateProjectionMatrix();
    _cam.position.copy(v.pos); _cam.lookAt(v.look); _cam.updateMatrixWorld();
    let x0 = 9e9, x1 = -9e9, y0 = 9e9, y1 = -9e9;
    for (const x of [-w, w]) for (const y of [0, h]) for (const z of [-w * 0.6, w * 0.6]) {
      _a.set(p.x + x, y, p.z + z).project(_cam);
      const X = ((_a.x + 1) / 2) * innerWidth, Y = ((1 - _a.y) / 2) * innerHeight;
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    }
    const W = innerWidth, H = innerHeight, m = Math.min(W, H);
    if (x1 < 0 || x0 > W || y1 < 0 || y0 > H) return false;
    return x0 < 4 || x1 > W - 4 || y0 < 4 || y1 > H - 4 || (y0 < m * 0.15 && (x0 < m * 0.15 || x1 > W - m * 0.11)) || (y0 < m * 0.09 && x1 > W * 0.32 && x0 < W * 0.68);
  }
  show(name, dur = 0.95) {
    this.viewName = name; if (name !== 'walk') this.hold = null;
    const v = this.view(name, name === 'walk' ? this.hold.c : this.cell);
    if (!dur) { this.camGlide = (this.camGlide || 0) + 1; setCamera(v.pos, v.look); return Promise.resolve(); }
    return this.glideCamera(v.pos, v.look, dur);
  }

  // ================================================================ the rounds
  promptText() {
    if (this.phase === 'bush') return 'Pull the leaves!';
    if (this.phase === 'match') return 'Whose feet? Tap one!';
    return this.cell.d.say;
  }
  startRound(r) { if (r !== this.cell.i) this.enter(r); this.teach(); }
  // lay out stroke r (its prints, bush and friends are there already): she can draw at once, the camera is on its way
  enter(r, first = false) {
    this.cell = this.cells[r];
    this.phase = 'trace'; this.reach = REACH; this.lost = 0;
    this.pipOn = false; this.pipGoal = this.cell.wait;
    if (first) {
      // one look at the island, then down to the footprints
      const v = this.view('trace');
      setCamera(V(v.look.x, 4.2, v.look.z + 10.5), V(v.look.x, 2.4, v.look.z - 4));
      this.show('trace', 1.05);
    } else if (!this.hold) this.show('trace', 1.0);
    this.goSide = this.goPlace();
    for (const q of this.cells) q.prints.far(Math.abs(q.i - r) > 1);
    if (window.__tk) window.__tk.log.push(['round', r, performance.now()]);
  }
  // the Go! badge goes where it covers least of what she needs: left, right, or below in the middle (style.css: #go-badge)
  goPlace() {
    const c = this.cell, v = this.view(this.hold ? 'walk' : 'trace', this.hold ? this.hold.c : c), W = innerWidth, H = innerHeight, m = Math.min(W, H) / 100, w = 27 * m, h = 11 * m;
    const spots = { left: [3 * m, 17 * m], right: [W - 3 * m - w, 17 * m], bottom: [(W - w) / 2, H - 3 * m - h] }, n = { left: 0, right: 0.1, bottom: 0.5 };
    _cam.fov = camera.fov; _cam.aspect = camera.aspect; _cam.updateProjectionMatrix(); _cam.position.copy(v.pos); _cam.lookAt(v.look); _cam.updateMatrixWorld();
    const at = (x, y, z, r, weight) => {
      _a.set(x, y, z).project(_cam); const X = ((_a.x + 1) / 2) * W, Y = ((1 - _a.y) / 2) * H; _b.set(x + r, y, z).project(_cam); const R = Math.abs(((_b.x + 1) / 2) * W - X);
      for (const k in spots) { const [a, b] = spots[k]; if (X + R > a && X - R < a + w && Y + R > b && Y - R < b + h) n[k] += weight; }
    };
    for (const q of this.cells) {
      const mine = q === c ? 1 : q.friend.walk ? 0.5 : 0.2;
      for (const it of q.prints.items) at(it.x, 0, it.z, 0.45, mine);
      if (q.bush) { at(q.bush.pos.x, 0.5, q.bush.pos.z, 1.5, 3 * mine); at(q.bush.pos.x, 1.6, q.bush.pos.z, 1.1, 2 * mine); }
      for (const f of q.cast) if (!f.gone) { at(f.g.position.x, f.h * 0.6, f.g.position.z, 0.8, 3 * mine); at(f.sample.items[0].x, 0, f.sample.items[0].z, 0.5, 3 * mine); }
      if (q.friend.walk) at(q.friend.g.position.x, 0.8, q.friend.g.position.z, 1.6, 1);
    }
    at(c.wait.x, 0.7, c.wait.z, 0.7, 3);
    return Object.keys(n).sort((a, b) => n[a] - n[b])[0];
  }
  // While a friend walks back along her line the picture holds both of them. It moves on when the walk is nearly over,
  // or as soon as she has begun the next line and lifts her finger, or draws toward the edge.
  tickHold(dt) {
    const o = this.hold, c = this.cell;
    if (!o || c === o.c) return;
    o.t += dt;
    const w = o.c.friend.walk, near = !w || (w.dir < 0 && w.s < 1.2);
    let go = false;
    if (this.working()) {
      const p = project(c.path.at(Math.min(c.path.L, c.head + 1.8), _b)), W = innerWidth, H = innerHeight;
      go = p.x < W * 0.07 || p.x > W * 0.93 || p.y > H * 0.93 || p.y < H * 0.15;
    } else go = near || o.t > 7 || c.head > 0.6;
    if (go && this.phase === 'trace') this.show('trace', 1.1);
  }
  working() { return !!this.ptr && this.time - this.ptr.work < 0.5; }
  // say what to do; the first time for each action, show it on the real thing
  teach() {
    this.prompt();
    const k = this.phase;
    if (this.seen[k]) return;
    this.seen[k] = true;
    this.s.wait(0.5).then(() => { if (this.phase === k && !this.ptr && !this.dead && !this.touched) this.playDemo(); this.touched = false; });
  }
  get demoDur() { return 2.6; }
  showHint() {
    const c = this.cell;
    if (this.phase === 'trace') {
      const pts = [];
      for (let i = 0; i <= 9; i++) pts.push(c.path.at(Math.min(c.path.L, c.head + 0.2 + i * 0.42), V(0, 0, 0)));
      this.demoHand(pts);
    } else if (this.phase === 'bush') {
      const l = c.bush.leaves.find((q) => q.mine && q.open < q.max * 0.6);
      if (l) this.demoHand([0, 0.25, 0.5, 0.75, 1].map((k) => c.bush.grip(l, l.open + (l.max - l.open) * k, V(0, 0, 0))));
    } else if (this.phase === 'match') {
      if (this.errorlessOn) fx.ghostHand(c.friend.g.position.clone().setY(c.friend.h * 0.5));
      else fx.ghostPath(c.cast.map((f) => f.g.position.clone().setY(f.h * 0.5)), { mode: 'scan' });
    }
  }
  // the demo hand presses the first point and runs smoothly through the rest; her own touch sends it away at once
  demoHand(pts) {
    this.hand?.remove();
    const el = this.hand = document.createElement('div'), on = document.getElementById('fx');
    el.className = 'ghost-hand'; el.innerHTML = HAND_SVG; on.appendChild(el);
    const line = new T.CatmullRomCurve3(pts, false, 'centripetal'), v = V(0, 0, 0);
    this.s.anim(2.5, (_, p) => {
      if (this.hand !== el) return;
      const k = Ease.inOut(clamp((p - 0.18) / 0.66, 0, 1)), q = project(line.getPoint(k, v)), press = p > 0.14 && p < 0.88;
      const far = p < 0.14 ? 1 - p / 0.14 : p > 0.88 ? (p - 0.88) / 0.12 : 0;
      el.style.transform = `translate(${q.x + 26 * far}px, ${q.y + 50 * far}px) scale(${press ? 0.88 : 1})`;
      el.style.opacity = Math.min(1, p * 9, (1 - p) * 9);
    }).then(() => { el.remove(); if (this.hand === el) this.hand = null; });
  }
  dropHand() { this.hand?.remove(); this.hand = null; }
  nudge() {
    if (this.phase === 'bush') this.cell.bush.rustle(1);
    else if (this.phase === 'match') this.cell.big.bounce(0);
    if (this.phase === 'trace') this.ringT = 0;
  }
  makeErrorless() {
    if (this.phase === 'match') this.cell.friend.sample.fill(0, 0.4);
    this.reach = REACH * 1.6;
  }
  mash() { /* quick little taps along the prints are play, not trouble */ }

  // ================================================================ her finger
  ground(x, y, out) {
    _a.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(camera);
    _ray.origin.copy(camera.position); _ray.direction.copy(_a).sub(camera.position).normalize();
    return _ray.intersectPlane(_ground, out);
  }
  // is this touch for the game itself (not a poke)?
  takes(x, y) {
    if (this.phase === 'bush') return !!this.cell.bush.leafAt(x, y, this.px() * 1.25);
    if (this.phase === 'match') return !!this.castAt(x, y);
    if (this.phase !== 'trace' || !this.ground(x, y, _hit)) return false;
    const c = this.cell;
    c.path.near(_hit.x, _hit.z, c.head - 0.6, c.head + this.reach, c.head);
    return c.path.far < TOL;
  }
  px() { return Math.max(1, screenRadius(this.phase === 'bush' ? _b.copy(this.cell.bush.pos).setY(1) : this.cell.o, 1)); }
  // Several fingers may be down (the edge of her other hand, a grown-up's). The one that is on her line or a leaf leads,
  // and any other takes over as soon as it touches the line and the leader is doing nothing.
  onDown(e) {
    if (this.dead || (e.width || 0) > 70 || (e.height || 0) > 70) return;
    const p = { id: e.pointerId, x: e.clientX, y: e.clientY, travel: 0, on: false, gx: 0, gz: 0, has: false, leaf: null, hold: null, work: -9 };
    this.fingers.set(p.id, p);
    this.idle = 0; this.touched = true; this.dropHand();
    if (this.lead(p, e.clientX, e.clientY)) this.finger(e.clientX, e.clientY, true);
  }
  lead(p, x, y) {
    if (this.ptr === p) return true;
    if (this.ptr && (this.ptr.id === -1 || this.working() || !this.takes(x, y))) return false;
    if (this.ptr) { this.marks.lift(); if (this.ptr.leaf) { this.cell.bush.let_go(this.ptr.leaf); this.ptr.leaf = null; } }
    this.ptr = p; p.x = x; p.y = y; p.has = false;
    return true;
  }
  onMove(e) {
    const p = this.fingers.get(e.pointerId);
    if (!p || this.dead) return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 0.5 || !this.lead(p, e.clientX, e.clientY)) return;
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    if (list && list.length > 1) for (const q of list) this.finger(q.clientX, q.clientY, false);
    else this.finger(e.clientX, e.clientY, false);
    this.idle = 0; this.ladder = 0;
  }
  onUp(e) {
    const p = e ? this.fingers.get(e.pointerId) : this.ptr;
    if (!p) return;
    this.fingers.delete(p.id);
    if (p !== this.ptr) return;
    this.ptr = null;
    this.marks.lift();
    if (p.leaf) { const tap = p.hold.travel < this.px() * 0.12; if (tap) tsfx.leaf(0.4); this.cell.bush.let_go(p.leaf, tap ? p.leaf.max * 0.6 : 0); }
  }
  finger(x, y, down) {
    const p = this.ptr;
    p.travel += Math.hypot(x - p.x, y - p.y);
    if (this.phase === 'bush' && this.pull(x, y, down)) { p.x = x; p.y = y; p.has = false; return; }
    if (down && this.phase === 'match') { const f = this.castAt(x, y); if (f) { p.x = x; p.y = y; this.pick(f); return; } }
    p.x = x; p.y = y;
    if (!this.ground(x, y, _hit)) return;
    const gx = _hit.x, gz = _hit.z;
    let on = false;
    if (this.phase === 'trace') {
      // a fast finger is walked along in small steps, so it never jumps a bend
      const n = p.has ? Math.min(80, Math.ceil(Math.hypot(gx - p.gx, gz - p.gz) / 0.14)) : 1, x0 = p.has ? p.gx : gx, z0 = p.has ? p.gz : gz;
      for (let i = 1; i <= n; i++) on = this.trace(x0 + ((gx - x0) * i) / n, z0 + ((gz - z0) * i) / n) || on;
      if (on) p.work = this.time;
      if (down && !on) this.astray();
    }
    p.gx = gx; p.gz = gz; p.has = true;
    if (on) { this.marks.lift(); return; }
    // anywhere else: her own prints, already coloured, bounce and sing again; bare mud takes the mark of her finger
    if (this.tickle(gx, gz, p) || (this.cell.bush && this.phase !== 'trace' && Math.hypot(gx - this.cell.bush.pos.x, gz - this.cell.bush.pos.z) < 2.9)) return;
    if (this.onSheet(gx, gz) && this.marks.press(gx, gz) && down) tsfx.pat();
  }
  onSheet(x, z) { return Math.abs(x - SHEET.x) < SHEET.w / 2 - 0.4 && Math.abs(z - SHEET.z) < SHEET.d / 2 - 0.5; }
  // the heart of it: her finger is at (x, z) on the ground. True if it is on the stroke.
  trace(x, z) {
    const c = this.cell, s = c.path.near(x, z, c.head - 1.2, c.head + this.reach, c.head);
    if (c.path.far > TOL) return false;
    if (s > c.head + 0.01) {
      if (s - c.head > 0.8) c.jump = true; // (she put her finger down further on: the line runs there)
      c.ribbon.drawTo(s, x, z);
      c.head = s;
      this.lost = 0; this.reach = Math.max(REACH, this.errorlessOn ? REACH * 1.6 : 0);
      if (window.__tk) window.__tk.log.push(['head', s, performance.now()]);
      if (c.head > c.path.L - 0.5) this.arrive();
    } else if (s > c.head - 0.04 && c.head > 0.1) c.ribbon.drawTo(c.head, x, z); // sideways: the tip stays with her
    return true;
  }
  // she touched somewhere else: the print to go on from shows itself (and after a few tries it comes to meet her)
  astray() {
    this.ringT = 0;
    if (++this.lost >= 3) this.reach = Math.min(5, this.reach + 0.8);
  }
  tickle(x, z, p) {
    for (const c of this.cells) {
      if (!c.head) continue;
      for (const [set, r] of c.big ? [[c.prints, 0.5], [c.big, 0.9]] : [[c.prints, 0.5]]) {
        for (let i = 0; i < set.items.length; i++) {
          const it = set.items[i];
          if (!it.on || Math.hypot(it.x - x, it.z - z) > r) continue;
          if (p.last !== it) { p.last = it; set.bounce(i); sfx.step(i, set.items.length, { vol: 0.09, soft: true }); }
          return true;
        }
      }
    }
    p.last = null;
    return false;
  }
  // the end of the line
  arrive() {
    const c = this.cell;
    c.head = c.path.L; c.done = true;
    this.ring.visible = false;
    this.pipTo(c.stand);
    if (c.bush) {
      const f = c.friend, g = f.g;
      g.position.copy(c.bush.pos); g.position.y = -f.h * 0.72; g.rotation.y = 0;
      f.out = true; g.visible = true;
      setFace(g.userData.face, 'happy');
      c.bush.rustle(1); tsfx.leaf(0.7);
      this.phase = 'bush';
      this.show('bush', 0.9);
    } else {
      c.big.fill(0); tsfx.stamp();
      this.phase = 'match';
      this.show('match', 0.9);
    }
    this.touched = false; this.idle = 0; this.ladder = 0;
    this.errorlessOn = false; // (help she needed with the line does not use up the help with the choice)
    if (window.__tk) window.__tk.log.push([this.phase, c.i, performance.now()]);
    this.teach();
  }

  // ---------------------------------------------------------------- the leaves
  pull(x, y, down) {
    const p = this.ptr, b = this.cell.bush, px = this.px();
    if (!p.leaf) {
      const l = b.leafAt(x, y, px * 1.25);
      if (!l) return false;
      const q = project(b.grip(l, l.open, _b));
      p.leaf = l; p.work = this.time; l.held = true; l.sv = 0;
      p.hold = { x, y, dx: x - q.x, dy: y - q.y, open0: l.open, travel: 0 };
      l.sway += down ? 0.06 * (x < q.x ? -1 : 1) : 0;
      tsfx.leaf(down ? 0.25 : 0.6);
      return true;
    }
    const h = p.hold;
    h.travel += Math.hypot(x - h.x, y - h.y);
    const was = p.leaf.open;
    b.follow(p.leaf, h, x, y, px);
    if (was < 0.5 && p.leaf.open >= 0.5) tsfx.leaf(1);
    h.x = x; h.y = y; p.work = this.time;
    // this one is down: let it lie, and take the next with the same sweep
    if (p.leaf.open > p.leaf.max * 0.86) { b.let_go(p.leaf); p.leaf = null; this.checkLeaves(); }
    return true;
  }
  checkLeaves() { if (this.phase === 'bush' && !this.busy && this.cell.bush.parted >= 3) this.reveal(); }
  // out it comes, onto the end of her line, and away along it with its own silly walk
  reveal() {
    const c = this.cell, f = c.friend, g = f.g;
    this.phase = 'show';
    c.bush.burst();
    if (window.__tk) window.__tk.log.push(['found', c.i, performance.now()]);
    c.path.at(c.path.L - OUT, _b);
    // by the front, over the leaves she has pulled down, and round to her line
    this.comeOut(f, _b.clone(), 0.78, 1.15, V(c.bush.pos.x + Math.sign(_b.x - c.bush.pos.x) * 0.3, 0, c.bush.pos.z + 2.4));
  }
  // friend f jumps to `to` and sets off along the line; the next stroke opens while it is still walking
  comeOut(f, to, dur, high, via = null) {
    const c = this.cell, g = f.g, from = g.position.clone(), yaw0 = g.rotation.y, yaw1 = yaw0 + angle(c.path.heading(c.path.L) + Math.PI - yaw0) * 0.35;
    setFace(g.userData.face, 'joy');
    f.busy = true;
    g.userData.noWalk = true;
    this.s.wait(0.12).then(() => { sfx[f.w.call] ? sfx[f.w.call]() : sfx.hello(); talk(g.userData.face, 0.5); });
    const go = this.s.anim(dur, (_, p) => {
      const q = Math.max(0, (p - 0.1) / 0.9), e = q * q * (3 - 2 * q);
      const a = via ? (1 - e) * (1 - e) : 1 - e, b = via ? 2 * e * (1 - e) : 0, d = via ? e * e : e;
      g.position.x = from.x * a + to.x * d + (via ? via.x * b : 0); g.position.z = from.z * a + to.z * d + (via ? via.z * b : 0);
      g.position.y = from.y * (1 - q) + high * 4 * q * (1 - q) * (1 - 0.15 * q);
      g.rotation.y = yaw0 + (yaw1 - yaw0) * e;
    }).then(() => { g.position.y = 0; g.userData.noWalk = false; f.busy = false; tsfx.stamp(); this.walkBack(c, f, c.bush ? 0 : BIG); });
    // The next line opens while the friend walks: both are in the picture (tickHold). After the last line there is
    // nothing to open, so the walk itself holds the picture a while; she can poke, and play on her prints.
    const next = this.cells[c.i + 1];
    if (next) { this.hold = { c, t: 0 }; this.show('walk', 1.1); } else this.show('trace', 1.0);
    this.payoffP = go.then(() => this.wait(next ? 0.3 : 1.7));
    this.success(null, `It was ${f.w.name}!`, { still: 0, watch: false });
    this.pipJoy(1.6);
  }
  walkBack(c, f, beyond) {
    f.walk = { c, s: c.path.L + (beyond || -OUT), dir: -1, t: 0, last: -1, end: this.parkAt(c, f), v: 0 };
  }

  // Where the walk ends: by the first print, unless a later picture would cut the friend in half there or put it under a
  // button; then a little sooner.
  parkAt(c, f) {
    const views = [];
    for (const q of this.cells.slice(c.i + 1)) {
      if (q.i < 5) views.push(this.view('walk', q));
      views.push(this.view('trace', q, 'trace'), this.view(q.bush ? 'bush' : 'match', q, q.bush ? 'bush' : 'match'));
    }
    let best = -0.75, bd = 1e9;
    for (let s = -0.75; s < c.path.L * 0.35; s += 0.5) {
      const p = c.path.at(s, V(0, 0, 0));
      let d = 0.2 * (s + 0.75);
      for (const v of views) if (this.cutIn(v, p, 0.75, f.h)) d++;
      if (d < bd) { bd = d; best = s; }
      if (d < 0.02) break;
    }
    return best;
  }

  // ---------------------------------------------------------------- whose feet?
  castAt(x, y) {
    let best = null, bd = 1;
    for (const f of this.cell.cast) {
      const g = f.g.position, body = project(_b.set(g.x, f.h * 0.5, g.z)), r = Math.max(screenRadius(_b, 1.15), Math.min(innerWidth, innerHeight) * 0.1);
      let d = Math.hypot(body.x - x, body.y - y) / r;
      const it = f.sample.items[0], q = project(_b.set(it.x, 0, it.z));
      d = Math.min(d, Math.hypot(q.x - x, q.y - y) / (r * 0.75));
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  }
  pick(f) {
    if (this.busy || f.busy || this.phase !== 'match') return;
    const c = this.cell;
    if (!f.right) {
      // it shakes its head a little and looks down at its own foot, a bit shy: not mine
      f.sample.bounce(0);
      this.redirect('Look at the feet!', { obj: f.g });
      this.notMine(f);
      return;
    }
    this.phase = 'show';
    f.sample.fill(0);
    if (window.__tk) window.__tk.log.push(['found', c.i, performance.now()]);
    this.comeOut(f, c.spot.clone(), 0.85, 0.9, V(f.g.position.x, 0, c.spot.z - 0.2)); // forward first, then across: past its neighbours
    this.s.wait(0.85).then(() => c.big.bounce(0));
  }

  notMine(f) {
    const u = f.g.userData, o = u.pose;
    setFace(u.face, 'shy');
    this.s.anim(1.15, (_, p) => { if (o && !u.poking && !f.busy) o.hx = 0.4 * Math.sin(Math.PI * Math.min(1, p * 1.25)) ** 0.7; })
      .then(() => { if (o && !u.poking && !f.busy) o.hx = 0; if (u.face.userData.emotion === 'shy') setFace(u.face, 'happy'); });
  }

  // ================================================================ every frame
  update(dt, t) {
    this.time += dt;
    this.tickHold(dt);
    const c = this.cell, resting = !this.working(); // (a hand that only lies there does not count)
    // her line reaches her finger in the same frame; only a tap further on lets it run there, quickly
    for (const q of this.cells) {
      if (q.drawn < q.head) {
        q.drawn = q.jump ? Math.min(q.head, q.drawn + dt * (12 + 5 * (q.head - q.drawn))) : q.head;
        if (q.drawn >= q.head) q.jump = false;
        q.ribbon.head(Math.min(q.path.L, q.drawn + HALF)); // (its round end is centred under her finger)
        const list = q.prints.items;
        for (let i = 0; i < list.length; i++) if (!list[i].on && list[i].s < q.drawn + 0.22) { q.prints.fill(i); sfx.step(i, list.length, { vol: 0.13, soft: true }); }
      }
    }
    // the way ahead: a light runs along the prints still to come, and a ring opens on the next one
    this.waveT = resting ? (this.waveT + dt) % 2.6 : 0;
    const wave = this.phase === 'trace' && resting ? c.head + this.waveT * 5 : null;
    for (const q of this.cells) {
      q.prints.update(dt, q === c ? wave : null);
      if (q.big) { q.big.update(dt, null); for (const f of q.cast) f.sample.update(dt, null); }
      if (q.bush && (q === c || q.i === c.i - 1 || this.over)) q.bush.update(dt, t);
      if (q.shine !== undefined) { q.shine += dt * 9; q.ribbon.u.uShine.value = q.shine; if (q.shine > q.path.L + 2) q.shine = undefined; }
    }
    this.cull();
    this.tickRing(dt, resting);
    this.marks.update(dt);
    if (this.phase === 'bush') {
      const f = c.friend, want = f.h * (-0.72 + 0.42 * c.bush.peek);
      f.g.position.y += (want - f.g.position.y) * Math.min(1, dt * 7);
      if (!this.ptr) this.checkLeaves();
      if (this.time > (this.nextRustle || 0)) { this.nextRustle = this.time + 2.6; c.bush.rustle(0.55); }
    }
    this.movePip(dt);
    for (const q of this.cells) for (const f of q.cast.length ? q.cast : [q.friend]) if (f.walk) this.moveFriend(f, dt);
  }
  // What is out of the picture costs nothing. Friends whose turn is over and who did not make a line slip away
  // while nobody is looking.
  cull() {
    _m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _frustum.setFromProjectionMatrix(_m4);
    for (const c of this.cells) {
      const near = c.line.visible = _frustum.intersectsBox(c.box);
      if (c.bush) {
        _ball.center.copy(c.bush.pos).setY(0.8); _ball.radius = 2.7;
        c.bush.group.visible = _frustum.intersectsSphere(_ball);
        c.friend.g.visible = !!c.friend.out && (!!c.friend.walk || this.seesFriend(c.friend));
      } else {
        _ball.center.copy(c.spot); _ball.radius = 1.1; c.big.group.visible = _frustum.intersectsSphere(_ball);
        const past = c.done && c !== this.cell;
        for (const f of c.cast) {
          const seen = this.seesFriend(f);
          if (past && !seen) f.gone = true;
          f.g.visible = !!f.walk || (seen && !(f.gone && !f.right));
          _ball.center.set(f.sample.items[0].x, 0, f.sample.items[0].z); _ball.radius = 0.8;
          f.sample.group.visible = !f.gone && _frustum.intersectsSphere(_ball);
        }
      }
    }
  }
  seesFriend(f) { _ball.center.copy(f.g.position); _ball.center.y += f.h * 0.5; _ball.radius = f.h * 0.5 + 0.7; return _frustum.intersectsSphere(_ball); }
  tickRing(dt, resting) {
    const c = this.cell, r = this.ring, on = this.phase === 'trace' && resting;
    this.ringT = ((this.ringT ?? 0) + dt) % 1.5;
    const it = on ? c.prints.items.find((q) => !q.on) : null;
    r.visible = !!it;
    if (!it) return;
    const p = this.ringT / 1.5;
    r.position.x = it.x; r.position.z = it.z;
    r.scale.setScalar(0.85 + 0.55 * Ease.out(p));
    r.material.opacity = 0.95 * Math.min(1, p * 6) * (1 - p) ** 0.8;
  }

  // ---------------------------------------------------------------- Pip
  // Pip stands and watches (pipGoal), or, once she draws, joins her line and trots along it behind her finger (pipOn).
  pipTo(pos) { this.pipOn = false; this.pipGoal = pos.clone(); }
  movePip(dt) {
    const pip = this.pip, c = this.cell, tracing = this.phase === 'trace', goalS = c.drawn - BEHIND, join = tracing && goalS > 0.35;
    if (this.pipOn && tracing) {
      const want = clamp((goalS - this.pipS) * 3.6, 0, 6.2);
      this.pipV += clamp(want - this.pipV, -30 * dt, 22 * dt);
      if (this.pipV > 0.02) {
        this.pipS += this.pipV * dt;
        c.path.at(this.pipS, _b); pip.position.x = _b.x; pip.position.z = _b.z;
        this.turn(pip, c.path.heading(this.pipS + 0.2), dt, 11);
      } else this.turn(pip, angle(c.path.heading(this.pipS)) * 0.45, dt, 4); // (always a little toward her)
      return;
    }
    if (join) c.path.at(goalS, _b); else if (this.pipGoal) _b.copy(this.pipGoal); else return;
    const d = Math.hypot(_b.x - pip.position.x, _b.z - pip.position.z);
    if (d < (join ? 0.2 : 0.1)) {
      if (join) { this.pipOn = true; this.pipS = goalS; } else { this.pipV = 0; this.turn(pip, tracing ? this.waitYaw() : this.watchYaw(), dt, 5); }
      return;
    }
    // the way there, round every bush and friend; worked out again when the goal or the friends have moved on
    this.wayT = (this.wayT ?? 0) - dt;
    if (this.wayT <= 0 || !this.wayTo || this.wayTo.distanceTo(_b) > 0.6) {
      this.wayT = 0.4; this.wayTo = (this.wayTo || V(0, 0, 0)).copy(_b);
      this.way = route(pip.position, _b, this.inTheWay());
    }
    while (this.way.length > 1 && Math.hypot(this.way[0].x - pip.position.x, this.way[0].z - pip.position.z) < 0.2) this.way.shift();
    const q = this.way.length > 1 ? this.way[0] : _b, dx = q.x - pip.position.x, dz = q.z - pip.position.z, l = Math.hypot(dx, dz) || 1;
    const want = Math.min(tracing ? 6.5 : 5, d * 5);
    this.pipV += clamp(want - this.pipV, -40 * dt, 24 * dt);
    let vx = dx / l, vz = dz / l;
    // a friend on its walk is stepped round as it comes
    for (const k of this.cells) { const f = k.friend; if (f.walk && f.g.visible) { const r = this.goRound(f.g.position.x, f.g.position.z, this.over ? 1.6 : 1.15, vx, vz, _b); vx = r[0]; vz = r[1]; } }
    const step = Math.min(l, this.pipV * dt);
    pip.position.x += vx * step; pip.position.z += vz * step;
    this.turn(pip, Math.atan2(vx, vz), dt, 12);
  }
  inTheWay() {
    const list = [], big = this.over ? 0.4 : 0, r = this.phase !== 'end' && this.cells[this.cell.i + (this.phase === 'show' ? 1 : 0)];
    if (r && r.d.round && !r.head) list.push({ x: r.o.x + r.d.round[0], z: r.o.z - r.d.round[1], r: r.d.round[2] }); // (never over the prints she is to find)
    for (const c of this.cells) {
      if (c.bush) list.push({ x: c.bush.pos.x, z: c.bush.pos.z + LEAVES, r: OPEN + big });
      for (const f of c.cast.length ? c.cast : [c.friend]) if (!f.walk && !f.gone && (c.cast.length || f.out) && f.g.position.y > -0.1) list.push({ x: f.g.position.x, z: f.g.position.z, r: NEAR + big });
    }
    return list;
  }
  // steer (vx, vz) round a circle; returns the direction to take
  goRound(cx, cz, r, vx, vz, goal) {
    const p = this.pip.position, ox = p.x - cx, oz = p.z - cz, d = Math.hypot(ox, oz) || 1, out = this._out || (this._out = [0, 0]);
    out[0] = vx; out[1] = vz;
    if (d > r + 0.35 || Math.hypot(goal.x - cx, goal.z - cz) < r * 0.8) return out;
    const nx = ox / d, nz = oz / d, into = vx * nx + vz * nz;
    if (into >= 0) return out;
    let tx = vx - nx * into, tz = vz - nz * into; const l = Math.hypot(tx, tz);
    if (l < 0.05) { tx = -nz; tz = nx; } else { tx /= l; tz /= l; }
    const push = clamp((r - d) * 3, 0, 1);
    out[0] = tx + nx * push; out[1] = tz + nz * push;
    const m = Math.hypot(out[0], out[1]); out[0] /= m; out[1] /= m;
    return out;
  }
  watchYaw() {
    const c = this.cell, q = c.bush ? c.bush.pos : c.spot, p = this.pip.position;
    if (this.over) return Math.atan2(camera.position.x - p.x, camera.position.z - p.z); // (at the end Pip smiles at her)
    return clamp(Math.atan2(q.x - p.x, q.z - p.z + 3), -0.9, 0.9);
  }
  turn(g, want, dt, k) { g.rotation.y += angle(want - g.rotation.y) * Math.min(1, dt * k); }

  // ---------------------------------------------------------------- a friend on her line
  moveFriend(f, dt) {
    const w = f.walk, g = f.g, u = g.userData, { path, ribbon, prints } = w.c;
    w.t += dt;
    const left = w.dir < 0 ? w.s - w.end : w.end - w.s;
    const want = Math.min(f.w.speed * (w.slow || 1), Math.max(0.25, left * 3.4));
    w.v += clamp(want - w.v, -14 * dt, 8 * dt);
    if (left > 0.03 && !w.hold) w.s += w.dir * Math.min(left, w.v * dt);
    path.at(w.s, _b);
    const h = path.heading(w.s), o = w.s < 0 || w.s > path.L ? 0 : ribbon.offsetAt(w.s);
    g.position.x += (_b.x - Math.cos(h) * o - g.position.x) * Math.min(1, dt * 14);
    g.position.z += (_b.z + Math.sin(h) * o - g.position.z) * Math.min(1, dt * 14);
    const done = left <= 0.03, face = f.w.back ? h : h + (w.dir < 0 ? Math.PI : 0);
    this.turn(g, done ? 0.15 : face, dt, done ? 5 : 9);
    w.amt = clamp((w.amt || 0) + (done ? -4 : 4) * dt, 0, 1);
    if (!u.poking && u.pose) f.w.act(w.t, u.pose, w.amt);
    // every print it steps on answers
    for (let i = 0; i < prints.items.length; i++) if (i !== w.last && Math.abs(prints.items[i].s - w.s) < 0.12) { w.last = i; prints.bounce(i); }
    if (done && w.amt === 0) {
      if (w.again) { w.dir = -w.dir; w.end = w.dir > 0 ? path.L - 1.1 : -0.75; w.last = -1; return; }
      if (u.pose && !u.poking) for (const k of KEYS) u.pose[k] = 0;
      f.walk = null; f.at = w.s;
      setFace(u.face, 'happy');
    }
  }

  // ================================================================ the picture of all her lines
  creationView() { return { ...this.view('all'), dur: 1.4 }; }
  creationObjects() { return this.cells.map((c) => c.line); }
  onFinale() {
    this.phase = 'end'; this.over = true; this.viewName = 'all';
    this.admireTime = 6;
    // everyone takes one more turn along the line she drew for them
    for (const c of this.cells) {
      const f = c.friend;
      f.g.traverse((o) => { if (o.isMesh) { o.castShadow = false; if (o.userData.outline || o.material.side === T.BackSide) o.visible = false; } }); // (six at once, and small: the tablet's budget)
      c.bush?.light(); c.prints.far(true); c.prints.lip.visible = false;
      this.s.wait(0.5 + c.i * 0.25).then(() => {
        if (f.walk) { f.walk.again = true; return; }
        f.walk = { c, s: f.at ?? -0.75, dir: 1, t: 0, last: -1, end: c.path.L - 1.1, v: 0, again: true, slow: 0.8 };
      });
    }
    this.pipTo(this.lastSpot());
    this.finaleRain = false;
    for (const t of this.tufts) if (t?.userData.ink) t.userData.ink.visible = false;
    // up there her lines are drawn bolder, everyone is a little bigger, and no mist lies over them
    const size = (g, k) => { g.scale.setScalar(k); g.userData.baseScale = k; };
    const fog = scene.fog, near = fog.near, far = fog.far;
    this.s.anim(1.4, (e) => { fog.near = near + 60 * e; fog.far = far + 90 * e; for (const c of this.cells) { c.ribbon.bold(e); c.prints.bold(e); size(c.friend.g, c.friend.w.size * (1 + 0.55 * e)); } size(this.pip, PIP * (1 + 0.8 * e)); });
    this.offs.push(() => { if (scene.fog === fog) { fog.near = near; fog.far = far; } });
  }
  pipWatch(pos) { if (this.over) this.pipJoy(1.2); else super.pipWatch(pos); } // (then Pip is on its way to its place)
  // Pip's place in the last picture: the nearest one by the front edge that is clear of every line, bush and friend
  lastSpot() {
    const p = this.pip.position, z = SHEET.z + SHEET.d / 2 - 0.95, prints = this.cells.flatMap((c) => [...c.prints.items, ...(c.big ? c.big.items : [])]);
    let best = V(SHEET.x - CELL[0] / 2, 0, z), bd = 1e9;
    for (let x = SHEET.x - SHEET.w / 2 + 2.6; x < SHEET.x + SHEET.w / 2 - 2.5; x += 0.4) {
      let d = Math.abs(x - p.x);
      for (const q of prints) if (Math.abs(q.x - x) < 1.45 && q.z > z - 2.6) d += 6;
      for (const c of this.cells) if (c.bush && Math.hypot(c.bush.pos.x - x, c.bush.pos.z + LEAVES - z) < OPEN + 0.5) d += 20;
      if (d < bd) { bd = d; best = V(x, 0, z); }
    }
    return best;
  }
  // poke a line: a light runs along it, its prints hop one after another, and its friend jumps
  onAdmirePoke(obj, i) {
    const c = this.cells[i];
    if (!c) return;
    c.shine = 0;
    sfx.step(i, 6, { soft: true });
    c.prints.items.forEach((it, k) => this.s.wait(k * 0.045).then(() => c.prints.bounce(k)));
    poke(this.s, c.friend.g);
  }

  // ================================================================ playing by itself (tools/autoplay.js, once a second)
  autoStep(wrongFirst) {
    if (this.auto || this.ptr) return;
    const c = this.cell;
    const drag = async (from, to, dur) => {
      this.auto = true;
      this.ptr = { id: -1, x: 0, y: 0, travel: 0, has: false, leaf: null, work: -9 };
      const at = (k) => (typeof from === 'function' ? from(k) : from.clone().lerp(to, k));
      let q = project(at(0)); this.finger(q.x, q.y, true);
      await this.s.anim(dur, (_, k) => { if (!this.ptr) return; const p = project(at(k)); this.finger(p.x, p.y, false); });
      this.onUp(null); this.auto = false;
    };
    if (this.phase === 'trace') {
      const s0 = c.head, s1 = Math.min(c.path.L, s0 + 3.1), ph = c.i * 1.7;
      drag((k) => { const s = s0 + (s1 - s0) * k; c.path.at(s, _b); const h = c.path.heading(s), o = 0.22 * Math.sin(s * 1.9 + ph) + 0.08 * Math.sin(s * 5.1); return V(_b.x - Math.cos(h) * o, 0, _b.z + Math.sin(h) * o); }, null, 0.85);
    } else if (this.phase === 'bush') {
      const l = c.bush.leaves.find((q) => q.mine && q.want < q.max * 0.6);
      if (l) drag((k) => c.bush.grip(l, l.max * k, V(0, 0, 0)), null, 0.7);
    } else if (this.phase === 'match') {
      const bad = c.cast.find((f) => !f.right);
      if (wrongFirst || (!this.triedWrong && c.i < 3)) { this.triedWrong = true; this.pick(bad); } else this.pick(c.friend);
    }
  }
}

function basicFade(color) { const m = basic(color, { fog: false }).clone(); m.transparent = true; m.depthWrite = false; m.opacity = 0; m.userData = {}; return m; }
