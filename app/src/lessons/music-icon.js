// The toy that stands for this game on the home page: a little guitar with its strings, leaning back, and a music note.
import * as T from '../three.js';
import { mesh, geo, basic } from '../engine/toon.js';
import { propModel } from '../engine/prop-models.js';
import { NUT, SADDLE, GY, GZ, gapAt } from './music-instruments.js';

export function icon(_world, _level) {
  const g = new T.Group(), p = propModel('prop_music_guitar');
  if (!p) { const m = mesh(geo.sphere(0.6, 24, 18), 0xff6f5a, { outline: 0.02 }); m.position.y = 0.6; g.add(m); return g; }
  p.userData.model.userData.wear('stand', false);
  const strings = new T.InstancedMesh(new T.BoxGeometry(SADDLE - NUT, 0.07, 0.05), basic(0xfff0cf), 6), M = new T.Matrix4();
  for (let i = 0; i < 6; i++) { const a = (i - 2.5) * gapAt(NUT), b = (i - 2.5) * gapAt(SADDLE); strings.setMatrixAt(i, M.makeRotationZ(Math.atan2(b - a, SADDLE - NUT)).setPosition((NUT + SADDLE) / 2, GY + (a + b) / 2, GZ)); }
  strings.frustumCulled = false;
  const lean = new T.Group();
  p.add(strings); p.position.set(0.1, -GY, 0); lean.add(p);
  lean.scale.setScalar(0.232); lean.rotation.z = -Math.PI / 2 - 0.22; lean.position.set(-0.08, 0.9, 0);
  g.add(lean);
  const note = new T.Group(), ink = 0x6f86ff; // two joined notes
  for (const x of [0, 0.34]) {
    const h = mesh(geo.sphere(0.13, 14, 10), ink, { outline: 0.014 }); h.scale.set(1.2, 0.85, 0.7); h.position.set(x, 0, 0);
    const s = mesh(geo.cyl(0.03, 0.03, 0.5, 8), ink, { outline: 0.01 }); s.position.set(x + 0.12, 0.26, 0);
    note.add(h, s);
  }
  const bar = mesh(geo.box(0.42, 0.11, 0.07), ink, { outline: 0.012 }); bar.position.set(0.29, 0.5, 0); note.add(bar);
  note.position.set(0.45, 1.25, 0.1); note.rotation.z = -0.1;
  g.add(note);
  return g;
}
