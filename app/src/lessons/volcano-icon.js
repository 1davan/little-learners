// The toy that stands for this game on the home page: about 1.8 wide, up to 2 tall, standing on y = 0, facing +z.
// The sleepy volcano, eyes shut and smiling, with a heart of smoke over his curl.
import * as T from '../three.js';
import { mesh, geo } from '../engine/toon.js';
import { makeCreature, hasCreature } from '../engine/creature.js';
import { setFace } from '../engine/faces.js';
import { scMesh } from '../engine/scenery.js';

export function icon(_world, _level) {
  const g = new T.Group();
  if (!hasCreature('prop_volcano')) { const m = mesh(geo.sphere(0.6, 24, 18), 0xff7a4a, { outline: 0.02 }); m.position.y = 0.6; g.add(m); return g; }
  const v = makeCreature('prop_volcano'); v.scale.setScalar(0.5); g.add(v);
  if (v.userData.face) setFace(v.userData.face, 'sleep');
  const h = (x, y, s, tilt, tint) => { const m = scMesh('prop_volcano_heart', 'prop_volcano_heart', { tint, ink: 0.02 }); if (!m) return; const w = new T.Group(); m.position.y -= 0.6; w.add(m); w.position.set(x, y, 0.1); w.rotation.z = tilt; w.scale.setScalar(s); g.add(w); };
  h(0.44, 1.62, 0.36, -0.25, 0xffa9bf); h(0.7, 1.3, 0.2, 0.2, 0xffd3bd);
  return g;
}
