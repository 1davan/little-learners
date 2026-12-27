// The toy that stands for Dino dig on the home page: a sand heap with a spade in it and a dinosaur skull coming out.
// About 1.8 wide, up to 2 tall, standing on y = 0, facing +z.
import * as T from '../three.js';
import { scProp, scMesh } from '../engine/scenery.js';
export function icon(_world, _level) {
  const g = new T.Group(), size = new T.Vector3(), box = new T.Box3(), mid = new T.Vector3();
  const pile = scProp('prop_sandpile', { handle: {}, blade: {} }, { ink: 0.022 });
  box.setFromObject(pile).getSize(size);
  pile.scale.setScalar(1.8 / size.x);
  g.add(pile);
  const skull = new T.Group(), m = scMesh('prop_dig_bones', 'trike_skull', { ink: 0.02 });
  box.setFromObject(m).getCenter(mid); m.position.sub(mid);
  skull.add(m); skull.scale.setScalar(0.82);
  skull.position.set(-0.12, 0.62, 0.5); skull.rotation.set(-0.08, 0.86, 0.06);
  g.add(skull);
  return g;
}
