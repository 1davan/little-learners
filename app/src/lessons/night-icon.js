// The toy that stands for this game on the home page: a fox asleep in its den, the lamp lit over the door.
import * as T from '../three.js';
import { makeAnimal } from '../engine/actors.js';
import { snowHome } from '../models/snowhomes.js';
export function icon(_world, _level) {
  const g = new T.Group(), h = snowHome('fox');
  if (!h) return g;
  h.scale.setScalar(0.55); g.add(h);
  h.userData.lamp(1);
  const f = makeAnimal('fox'), u = f.userData;
  f.scale.setScalar(0.6); u.baseScale = 0.6; u.noAir = true; u.noLook = true;
  f.position.copy(h.userData.inside); h.add(f);
  u.sleep(true, true);
  return g;
}
