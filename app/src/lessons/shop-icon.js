// The toy that stands for this game on the home page: Penguin's little shop with a striped awning, a loaf and an apple
// on the counter and Penguin looking out from behind it. About 1.9 wide, 2 tall, standing on y = 0, facing +z.
import * as T from '../three.js';
import { makeAnimal } from '../engine/actors.js';
import { bake } from './shop-goods.js';
export function icon(_world, _level) {
  const g = new T.Group();
  g.add(bake('prop_shopk_stall', { ink: 0.02 }));
  const p = makeAnimal('penguin');
  p.scale.setScalar(0.42); p.userData.baseScale = 0.42; p.position.set(0.06, 0.42, -0.52); p.userData.noWalk = true;
  g.add(p);
  const a = bake('prop_word_apple', { ink: 0.014, scale: 0.15 }); a.position.set(-0.52, 0.775, 0.22); g.add(a);
  const b = bake('prop_word_bread', { ink: 0.014, scale: 0.3 }); b.position.set(0.5, 0.78, 0.2); b.rotation.y = -0.25; g.add(b);
  return g;
}
