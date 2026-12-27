// The toy that stands for Follow the footprints on the home page: a cake of soft mud with a grassy rim, three coloured
// prints leading up to a leafy bush, and a baby dinosaur peeping out of it. About 1.9 wide, standing on y = 0, facing +z.
import * as T from '../three.js';
import { scMesh, scInstances } from '../engine/scenery.js';
import { makeAnimal } from '../engine/actors.js';

const LEAF = [[0x6cbc58, 0x57aa56, 0x80c865], [0x9db24a, 0x82a64a, 0xb3bf58], [0x58ab8c, 0x4c9c86, 0x69b896]];
const VEIN = [0xb9e08a, 0xdfe08c, 0xa4dcc0];
const TURF = [0x8cc85e, 0xb4bf58, 0x5ea08c], COLS = [0xf0604e, 0xffb02e, 0x3f9be2, 0x9a6adb];
const TIP = 0.3;
export function icon(_world, level = 0) {
  const g = new T.Group(), L = LEAF[level] || LEAF[0];
  const mud = scMesh('prop_tracks', 'prop_tracks', { ink: 0.018, tint: level === 2 ? 0xb9b4dc : 0xffffff }), turf = scMesh('prop_tracks', 'turf', { tint: TURF[level] ?? TURF[0], ink: 0.016 });
  if (!mud) return g;
  // the mud is tipped toward her, so that the prints are seen; a lower round of it fills the space beneath
  const top = new T.Group(), foot = new T.Group();
  foot.add(scMesh('prop_tracks', 'prop_tracks', { ink: 0.018, tint: level === 2 ? 0xb9b4dc : 0xffffff }));
  top.rotation.x = TIP; top.position.y = Math.sin(TIP) * 0.98; top.add(mud, turf);
  foot.scale.set(0.95, 0.8, 0.9); foot.position.z = -0.04;
  g.add(foot, top);
  // the bush, open at the front (the prints lead in)
  const bush = new T.Group(), items = [80, -80, 120, -120, 160, -160].map((d, j) => {
    const a = (d * Math.PI) / 180;
    return { x: Math.sin(a) * 0.86, y: 0.02, z: Math.cos(a) * 0.86, ry: a + 0.27, rx: j < 2 ? 0.7 : 0.3, s: 1, col: L[j % 3] };
  });
  bush.add(scInstances('prop_tracks', 'leaf', items, { ink: 0.03 }), scInstances('prop_tracks', 'vein', items.map((i) => ({ ...i, col: undefined })), { tint: VEIN[level] ?? VEIN[0], ink: 0 }), scMesh('prop_tracks', 'collar', { tint: L[2], ink: 0.02 }));
  bush.position.set(0.24, 0.29, -0.22); bush.rotation.x = -TIP * 0.7; bush.scale.setScalar(0.5);
  top.add(bush);
  const baby = makeAnimal('dinobaby');
  baby.scale.setScalar(0.68); baby.userData.baseScale = 0.68; baby.position.set(0.24, 0.3, -0.2); baby.rotation.x = -TIP * 0.7;
  top.add(baby);
  [[-0.62, 0.2, 0.45], [-0.36, 0.56, 1.0], [0.1, 0.68, 1.75]].forEach(([x, z, h], i) => {
    const p = new T.Group(); p.add(scMesh('prop_tracks', 'foot_dinobaby', { tint: COLS[i], ink: 0 }));
    p.position.set(x, 0.302, z); p.rotation.y = h; p.scale.set(1.25, 1, 1.25);
    top.add(p);
  });
  return g;
}
