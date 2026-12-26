// The toy that stands for this game on the home page: about 1.8 wide, up to 2 tall, standing on y = 0, facing +z.
import * as T from '../three.js';
import { mesh, geo } from '../engine/toon.js';
export function icon(_world, _level) {
  const g = new T.Group();
  const m = mesh(geo.sphere(0.6, 24, 18), 0xff7a4a, { outline: 0.02 }); m.position.y = 0.6; g.add(m);
  return g;
}
