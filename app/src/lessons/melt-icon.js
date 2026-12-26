// The toy that stands for this game on the home page: about 1.8 wide, up to 2 tall, standing on y = 0, facing +z.
// A duck in a block of clear ice, a melted corner and a puddle, and the little sun that does it.
import * as T from '../three.js';
import { makeDuck } from '../engine/beach.js';
import { propModel } from '../engine/prop-models.js';
import { setFace } from '../engine/faces.js';
import { Ice } from './melt-ice.js';
import { boxOf } from './melt-tools.js';

export function icon(_world, _level) {
  const g = new T.Group(), duck = makeDuck(1), b = boxOf(duck);
  duck.scale.multiplyScalar(1.02 / (b.max.y - Math.max(0, b.min.y))); duck.position.set(-0.08, 0.03, 0.02); setFace(duck.userData.face, 'happy');
  duck.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
  const ice = new Ice({ w: 1.4, h: 1.42, d: 1.08, inner: duck, N: 16, seed: 4, bubbles: 6 });
  // the corner nearest the sun has begun to go
  const L = ice.L;
  for (let i = 0; i < L.n; i++) { const d = Math.hypot(L.Q[i * 3] - 1, L.Q[i * 3 + 1] - 0.9, (L.Q[i * 3 + 2] - 1) * 0.6); ice.ice[i * 3] = Math.max(0, Math.min(0.55, 0.9 - d * 0.85)); }
  ice.lag.fill(0); ice.dirty = true; ice.update(0.016);
  ice.group.position.set(-0.16, 0.01, 0); ice.group.rotation.y = 0.1; g.add(ice.group);
  const pg = new T.CircleGeometry(1, 40); pg.rotateX(-Math.PI / 2);
  const P = pg.attributes.position; for (let i = 1; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), k = 1 + 0.08 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); }
  for (const [s, c, y] of [[1, 0x4a9fd0, 0.006], [0.95, 0x9fe0f6, 0.01]]) { const p = new T.Mesh(pg, new T.MeshBasicMaterial({ color: c })); p.scale.set(0.98 * s, 1, 0.74 * s); p.position.set(-0.05, y, 0.12); p.userData.sh = 1; g.add(p); }
  const sun = propModel('prop_melt_sun');
  if (sun) { sun.scale.setScalar(0.44); sun.position.set(0.66, 1.42, 0.62); sun.rotation.set(0.05, -0.12, -0.1); g.add(sun); }
  return g;
}
