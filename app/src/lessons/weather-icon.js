// The toy that stands for this game on the home page: about 1.8 wide, up to 2 tall, standing on y = 0, facing +z.
// The rain cloud with the sun peeping over its shoulder, and a few fat drops falling into a puddle.
import * as T from '../three.js';
import { mesh } from '../engine/toon.js';
import { makeCreature } from '../engine/creature.js';
import { setFace } from '../engine/faces.js';
export function icon(_world, _level) {
  const g = new T.Group();
  const sun = makeCreature('prop_weather_sun'); sun.scale.setScalar(0.40); sun.position.set(0.40, 1.52, -0.24); sun.rotation.z = -0.1; g.add(sun);
  const cloud = makeCreature('prop_weather_cloud'); cloud.scale.setScalar(0.44); cloud.position.set(-0.04, 1.08, 0.12); g.add(cloud);
  if (sun.userData.face) setFace(sun.userData.face, 'happy'); if (cloud.userData.face) setFace(cloud.userData.face, 'joy');
  const pts = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; pts.push(new T.Vector2(Math.max(0, Math.sin(a) * Math.sin(a / 2)) * 0.085, 0.13 * Math.cos(a) - (i === 0 ? -0.03 : 0))); }
  const drop = new T.LatheGeometry(pts.reverse(), 14);
  for (const [x, y, z, s] of [[-0.42, 0.42, 0.16, 1.05], [-0.12, 0.60, 0.22, 0.9], [0.18, 0.36, 0.2, 1.1], [0.48, 0.54, 0.14, 0.95]]) { const d = mesh(drop, 0x6fbcf5, { outline: 0.012 }); d.position.set(x, y, z); d.scale.setScalar(s); g.add(d); }
  const pud = mesh(new T.SphereGeometry(1, 32, 12), 0x7cc8f4, { outline: 0.016 }); pud.scale.set(0.66, 0.07, 0.34); pud.position.set(0, 0.06, 0.12); g.add(pud);
  const shine = mesh(new T.SphereGeometry(1, 20, 8), 0xe6f7ff, { outline: 0 }); shine.scale.set(0.22, 0.02, 0.07); shine.position.set(-0.2, 0.125, 0.18); g.add(shine);
  return g;
}
