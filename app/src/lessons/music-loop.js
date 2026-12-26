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
export const LAP = 16;
const RUN_GAP = 0.13, RUN_MAX = 0.6; // s: notes closer than this belong to one run; a run is snapped again after RUN_MAX
const MAX_NOTES = 120;

export class Looper {
  // play(part, note, when), tick(slot, when): schedule a sound; onLooped(part): a lap has just been recorded
  constructor({ now, play, tick = () => {}, onLooped = () => {}, bpm = 84, ahead = 0.18 }) {
    Object.assign(this, { now, play, tick, onLooped, bpm, ahead });
    this.parts = [null, null, null, null]; // { notes, on, start }: start = the eighth her lap began on, so its ring turns the way she played it
    this.armed = -1;
    this.rec = null;                       // { part, start, end, notes, run... }
    this.t0 = now(); this.next = 0;        // next eighth to schedule
    this.running = true;
  }
  get eighth() { return 30 / this.bpm; }
  at(slot) { return this.t0 + slot * this.eighth; }
  pos(t = this.now()) { return (t - this.t0) / this.eighth; } // in eighths since the anchor
  get count() { let n = 0; for (const p of this.parts) if (p && p.notes.length) n++; return n; }

  // Re-start the lap at time t: slot 0 is at t. Every loop starts again from its top.
  restart(t) {
    this.t0 = t; this.next = 0;
    for (const p of this.parts) if (p) for (const n of p.notes) n.from = -Infinity;
  }
  setBpm(bpm) { const t = this.now(), p = this.pos(t); this.bpm = bpm; this.t0 = t - p * this.eighth; }

  arm(i) { if (this.rec) return false; this.armed = i; return true; }
  disarm() { this.armed = -1; }

  // She played something on instrument i at time t. Returns the recorded note (so a held key can be given its length).
  heard(i, pad, m, v, t) {
    if (this.armed === i && !this.rec) {
      this.armed = -1;
      let start;
      if (!this.parts.some((p, k) => p && k !== i && p.notes.length)) { this.t0 = t; this.next = 1; start = 0; } // hers is the first loop: the lap begins now
      else start = Math.round(this.pos(t));
      this.rec = { part: i, start, end: start + LAP, run0: -9, runLast: -9, runSlot: 0 };
      this.parts[i] = { notes: [], on: true, start: ((start % LAP) + LAP) % LAP };
    }
    const r = this.rec;
    if (!r || r.part !== i) return null;
    const list = this.parts[i].notes;
    if (list.length >= MAX_NOTES) return null;
    if (t - r.runLast > RUN_GAP || t - r.run0 > RUN_MAX) {
      const x = this.pos(t);
      let a = Math.max(r.start, Math.round(x));
      // the same thing twice in one eighth (a fast roll): use the sixteenth between
      if (list.some((n) => n.pad === pad && n.f === 0 && n.abs === a)) a = Math.max(r.start, Math.round(x * 2) / 2);
      if (list.some((n) => n.pad === pad && n.abs === a)) return null;
      r.run0 = t; r.runSlot = a;
    }
    r.runLast = t;
    const s = Math.floor(r.runSlot);
    const n = { pad, m, v, s: ((s % LAP) + LAP) % LAP, f: r.runSlot - s, d: Math.max(0, t - r.run0), h: 0, abs: r.runSlot, from: s + LAP };
    list.push(n);
    return n;
  }

  // Call often (every 25 ms or so). Schedules everything due in the next `ahead` seconds on the audio clock.
  pump() {
    if (!this.running) return;
    const t = this.now();
    if (this.rec && t >= this.at(this.rec.end)) { const i = this.rec.part; this.rec = null; this.onLooped(i); }
    while (this.at(this.next) < t + this.ahead) {
      const slot = this.next++, when = this.at(slot), late = t - when;
      if (late > 0.12) continue; // the machine stalled: skip, never play a burst of old notes
      const s = ((slot % LAP) + LAP) % LAP;
      this.tick(slot, when);
      for (let i = 0; i < 4; i++) {
        const p = this.parts[i];
        if (!p || !p.on) continue;
        for (const n of p.notes) if (n.s === s && slot >= n.from) this.play(i, n, when + n.f * this.eighth + n.d);
      }
    }
  }

  clear(i) { this.parts[i] = null; if (this.rec && this.rec.part === i) this.rec = null; }
  // ---- songs: notes only, a few hundred bytes each ----
  save(beat = 0) {
    const p = {};
    this.parts.forEach((q, i) => { if (q && q.notes.length) p[i] = q.notes.map((n) => [n.pad, n.m, Math.round(n.v * 100), n.s, n.f ? 1 : 0, Math.round(n.d * 1000), Math.round(n.h * 1000)]); });
    return Object.keys(p).length ? { v: 1, b: beat, p } : null;
  }
  load(song) {
    this.armed = -1; this.rec = null;
    this.parts = [0, 1, 2, 3].map((i) => (song.p[i] ? { on: true, start: 0, notes: song.p[i].map(([pad, m, v, s, f, d, h]) => ({ pad, m, v: v / 100, s, f: f / 2, d: d / 1000, h: h / 1000, abs: s + f / 2, from: -Infinity })) } : null));
  }
}
