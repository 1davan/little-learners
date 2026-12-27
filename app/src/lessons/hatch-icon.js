// The toy that stands for this game on the home page: a hatchling peeping out of its egg in a twig nest.
// About 1.8 wide, up to 2 tall, standing on y = 0, facing +z.
import * as T from '../three.js';
import { scMesh } from '../engine/scenery.js';
import { setFace } from '../engine/actors.js';
import { COLS, makeBaby } from './hatch-parts.js';
export function icon(_world, level = 0) {
  const g = new T.Group(), c = COLS[[0, 1, 2][level] || 0];
  const nest = scMesh('prop_hatch_nest', undefined, { ink: 0.018 });
  if (nest) { const n = new T.Group(); n.add(nest); n.scale.setScalar(0.62); g.add(n); }
  const shell = scMesh('prop_hatch_egg', 'shell_bottom', { ink: 0.02 });
  const S = 1.14, y = 0.08;
  if (shell) { shell.material = shell.material.clone(); shell.material.color.set(c.egg); const s = new T.Group(); s.add(shell); s.scale.setScalar(S * 1.02); s.position.y = y; g.add(s); }
  const b = makeBaby(c.baby, c.egg), u = b.userData;
  b.scale.setScalar(S * 0.77); u.baseScale = S * 0.77; b.position.y = y + 0.3;
  for (const l of ['legL', 'legR']) if (u.bones && u.bones[l]) u.bones[l].scale.setScalar(0.4);
  if (u.face) setFace(u.face, 'happy');
  g.add(b);
  return g;
}
