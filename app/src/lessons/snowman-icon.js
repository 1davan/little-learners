// The toy that stands for this game on the home page: a dressed, smiling snowman and the next snowball beside him.
import * as T from '../three.js';
import { setFace } from '../engine/faces.js';
import { Snowman, makeBall, makePart } from './snowman-body.js';

export function icon(_world, _level) {
  const g = new T.Group();
  const m = new Snowman({ k: 0.5, x: -0.16, z: -0.08 });
  for (let i = 0; i < 3; i++) m.setBall(i, makeBall(0));
  for (const [key, look, tint] of [['nose'], ['armL'], ['armR'], ['scarf', 1], ['hat', 2]]) m.fit(key, makePart(key, { look, tint }));
  m.makeFace(); m.face.visible = true; setFace(m.face, 'happy');
  g.add(m.g);
  const b = makeBall(0); b.scale.setScalar(0.26); b.position.set(0.72, 0.25, 0.5); b.rotation.set(0.4, 0.9, 0.2);
  g.add(b);
  g.userData.face = m.face;
  return g;
}
