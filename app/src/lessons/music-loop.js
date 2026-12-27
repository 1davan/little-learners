// Music corner: the looper. Pure logic, no sound and no screen, so it can be tested on its own.
//
// Time is the audio clock (seconds). The song is one lap of 8 beats = 16 eighths, and lap position is always worked out
// from one anchor (t0 + slot * eighth), never added up, so four loops stay locked together however long they run.
//
// What she plays is kept as notes: { pad, m, v, s, f, d, h }
//   pad  which string / key / bar / drum moves    m  the sound (midi number or name)    v  strength 0..1
//   s    eighth in the lap (0..15)                f  0 or 0.5: an off-grid sixteenth    d  seconds after the grid
//   h    seconds held (piano)
// Snapping is gentle: a tap goes to the nearest eighth, but a quick run (a strum, a slide along the bars) keeps its own
// spacing and only its first note is snapped.
//
// What sounds is always exactly what is in `parts` (and on). Notes are handed out well ahead of time, so a slow moment in
// the game never makes a hole in her song; when something changes, drop() takes back the ones not heard yet and the next
// pump() hands them out again. There is no separate mute that could be left on by mistake.
export const LAP = 16;
const RUN_GAP = 0.13, RUN_MAX = 0.6; // s: notes closer than this belong to one run; a run is snapped again after RUN_MAX
const MAX_NOTES = 120;
// A good loop is never lost to a stray touch. It steps aside for a new take once she has touched 3 times over 2 beats, and
// comes back at the end of the lap unless the new take filled half of it.
const REAL_RUNS = 3, REAL_SPAN = 4, FULL = LAP / 2;
const LATE = 0.05;                   // s: after a freeze, notes older than this are skipped, never played in a burst
export const BEAT = -1;              // drop(BEAT): the soft beat

export class Looper {
  // play(part, note, when), tick(slot, when): schedule a sound.  drop(part, from, quiet): take back that part's notes from
  // that time on (quiet: also let what is ringing now fade).  onLooped(part): a lap has just been recorded
  constructor({ now, play, tick = () => {}, drop = () => {}, onLooped = () => {}, bpm = 84, ahead = 0.8 }) {
    Object.assign(this, { now, play, tick, drop, onLooped, bpm, ahead });
    this.parts = [null, null, null, null]; // { notes, on, start, upTo }: start = the eighth her lap began on, so its ring turns the way she played it; upTo = handed out up to this time
    this.armed = -1;
    this.rec = null;                       // the take: { part, start, end, notes, kept, old, runs, run... }. kept = it is the part now; old = the loop it took the place of
    this.t0 = now(); this.next = 0;        // next eighth of the soft beat to hand out
    this.running = true;
    this.due = [];
  }
  get eighth() { return 30 / this.bpm; }
  at(slot) { return this.t0 + slot * this.eighth; }
  pos(t = this.now()) { return (t - this.t0) / this.eighth; } // in eighths since the anchor
  get count() { let n = 0; for (const p of this.parts) if (p && p.notes.length) n++; return n; }

  // Hand out part i (or the beat) afresh from now.
  again(i, quiet = false) {
    const t = this.now();
    this.drop(i, t, quiet);
    if (i === BEAT) this.next = Math.max(Math.ceil(this.pos(t)), this.first || 0); else if (this.parts[i]) this.parts[i].upTo = t;
  }
  all(quiet) { for (let i = BEAT; i < 4; i++) this.again(i, quiet); }
  // Re-start the lap at time t: slot 0 is at t. Every loop starts again from its top.
  restart(t) {
    this.finish();
    this.t0 = t; this.first = 0;
    for (const p of this.parts) if (p) for (const n of p.notes) n.from = 0;
    this.all(true);
  }
  setBpm(bpm) { const t = this.now(), p = this.pos(t); this.bpm = bpm; this.t0 = t - p * this.eighth; this.all(false); }
  setOn(i, on) { const p = this.parts[i]; if (!p || p.on === on) return; p.on = on; this.again(i, true); }

  arm(i) { if (this.rec) return false; this.armed = i; return true; }
  disarm() { this.armed = -1; }

  // She played something on instrument i at time t. Returns the recorded note (so a held key can be given its length).
  heard(i, pad, m, v, t) {
    if (this.armed === i && !this.rec) {
      this.armed = -1;
      let start;
      if (!this.parts.some((p) => p && p.notes.length)) { this.t0 = t; this.first = 1; start = 0; this.again(BEAT); } // hers is the first loop: the lap begins now
      else start = Math.round(this.pos(t));
      this.rec = { part: i, start, end: start + LAP, notes: [], kept: false, old: null, runs: 0, run0: -9, runLast: -9, runSlot: 0 };
    }
    const r = this.rec;
    if (!r || r.part !== i) return null;
    const list = r.notes;
    if (list.length >= MAX_NOTES || t > this.at(r.end)) return null;
    if (t - r.runLast > RUN_GAP || t - r.run0 > RUN_MAX) {
      const x = this.pos(t);
      let a = Math.max(r.start, Math.round(x));
      // the same thing twice in one eighth (a fast roll): use the sixteenth between
      if (list.some((n) => n.pad === pad && n.f === 0 && n.abs === a)) a = Math.max(r.start, Math.round(x * 2) / 2);
      if (list.some((n) => n.pad === pad && n.abs === a)) return null;
      r.run0 = t; r.runSlot = a; r.runs++;
    }
    r.runLast = t;
    const s = Math.floor(r.runSlot);
    const n = { pad, m, v, s: ((s % LAP) + LAP) % LAP, f: r.runSlot - s, d: Math.max(0, t - r.run0), h: 0, abs: r.runSlot, from: s + LAP };
    list.push(n);
    if (!r.kept && (!this.parts[i] || (r.runs >= REAL_RUNS && r.runSlot - r.start >= REAL_SPAN))) this.keep();
    return n;
  }
  // The take becomes the part. Until then the old loop goes on, so a stray touch never costs her a good one.
  keep() {
    const r = this.rec;
    r.kept = true; r.old = this.parts[r.part];
    this.drop(r.part, this.now(), true);
    this.parts[r.part] = { notes: r.notes, on: true, start: ((r.start % LAP) + LAP) % LAP, upTo: this.now() };
  }
  // The take is over, at the end of its lap or because she went to another instrument.
  finish() {
    const r = this.rec; if (!r) return;
    this.rec = null;
    if (!r.kept) return;
    if (r.old && r.runSlot - r.start < FULL) { this.parts[r.part] = r.old; this.again(r.part, true); } else this.onLooped(r.part);
  }

  // Call often (every 25 ms or so). Hands out everything due in the next `ahead` seconds on the audio clock.
  pump() {
    if (!this.running) return;
    const t = this.now(), to = t + this.ahead, lap = LAP * this.eighth;
    if (this.rec && t >= this.at(this.rec.end)) this.finish();
    for (; this.at(this.next) < to; this.next++) if (this.at(this.next) > t - LATE) this.tick(this.next, this.at(this.next));
    for (let i = 0; i < 4; i++) {
      const p = this.parts[i];
      if (!p || !p.on) continue;
      const from = Math.max(p.upTo, t - LATE), due = this.due;
      let n = 0;
      for (const q of p.notes) {
        const t1 = this.at(q.s + q.f) + q.d;
        for (let k = Math.floor((from - t1) / lap); ; k++) {
          const when = t1 + k * lap;
          if (when > to) break;
          if (when <= from || q.s + k * LAP < q.from) continue;
          let j = n++; const e = due[j] || (due[j] = { q: null, when: 0 }); // in the order they sound
          for (; j > 0 && due[j - 1].when > when; j--) due[j] = due[j - 1];
          due[j] = e; e.q = q; e.when = when;
        }
      }
      p.upTo = to;
      for (let j = 0; j < n; j++) this.play(i, due[j].q, due[j].when);
    }
  }

  // ---- songs: notes only, a few hundred bytes each ----
  save(beat = 0) {
    const p = {};
    this.parts.forEach((q, i) => { if (q && q.notes.length) p[i] = q.notes.map((n) => [n.pad, n.m, Math.round(n.v * 100), n.s, n.f ? 1 : 0, Math.round(n.d * 1000), Math.round(n.h * 1000)]); });
    return Object.keys(p).length ? { v: 1, b: beat, p } : null;
  }
  load(song) {
    this.armed = -1; this.rec = null;
    for (let i = 0; i < 4; i++) this.drop(i, this.now(), true);
    this.parts = [0, 1, 2, 3].map((i) => (song.p[i] ? { on: true, start: 0, upTo: this.now(), notes: song.p[i].map(([pad, m, v, s, f, d, h]) => ({ pad, m, v: v / 100, s, f: f / 2, d: d / 1000, h: h / 1000, abs: s + f / 2, from: 0 })) } : null));
  }
}
