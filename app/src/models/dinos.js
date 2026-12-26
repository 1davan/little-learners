// The Dino Island cast and its props: Blender models (tools/blender/creatures/rex.py, trike.py, stego.py, longneck.py,
// dinobaby.py, prop_dino.py) with the few extra controls games need.
//   makeDino(kind)              rex, trike, stego, longneck (also through makeAnimal(kind))
//   makeDinoBaby(color)         a hatchling in any body colour; u.wear('shellhat', false) takes its shell off
//   makeDinoEgg(color)          u.crack(0..3) shows the cracks, u.open() swaps in the two halves: u.bones.top / .bottom
//   makeDinoNest()              u.hollow = { r, y }: the clear round space inside
//   makeDinoPrint(kind, color)  one flat footprint, toes toward +z; u.setColor(color)
import * as T from '../three.js';
import { orCreature, garmentProp, hasCreature } from '../engine/creature.js';
import { toonUnique } from '../engine/toon.js';
import { makeBear } from './bear.js';

const HEIGHT = { rex: 2.35, trike: 2.4, stego: 2.1, longneck: 3.35, dinobaby: 1.3 };
export const DINOS = ['rex', 'trike', 'stego', 'longneck'];
export function makeDino(kind) {
  const g = orCreature(kind, makeBear)();
  g.userData.height = HEIGHT[kind];
  return g;
}

// ---------- repainting ----------
// Every painted vertex that is the base colour, or an even shade of it (spots, soft shadow), takes the new colour in the
// same proportion; cream tummies, claws and the inside of a shell stay as they are. Each colour is worked out once.
const painted = new WeakMap(); // colour attribute -> Map(new colour -> attribute)
function repaintAttr(attr, base, color) {
  if (!painted.has(attr)) painted.set(attr, new Map());
  const done = painted.get(attr);
  if (!done.has(color)) {
    const b = new T.Color(base), c = new T.Color(color), out = attr.clone();
    for (let i = 0; i < attr.count; i++) {
      const r = attr.getX(i) / b.r, g = attr.getY(i) / b.g, l = attr.getZ(i) / b.b, k = (r + g + l) / 3;
      if (Math.max(r, g, l) - Math.min(r, g, l) < 0.03 + 0.03 * k) out.setXYZ(i, Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k));
    }
    done.set(color, out);
  }
  return done.get(color);
}
function repaint(g, base, color) {
  const u = g.userData;
  const meshes = [];
  g.traverse((o) => { if (o.isSkinnedMesh && o.geometry.attributes.color) meshes.push(o); });
  for (const m of meshes) {
    const was = m.geometry, now = new T.BufferGeometry();
    for (const [k, a] of Object.entries(was.attributes)) now.setAttribute(k, a);
    now.setAttribute('color', repaintAttr(was.attributes.color, base, color));
    now.setIndex(was.index);
    now.userData.shared = true; // (its buffers belong to the model)
    m.geometry = now;
  }
  u.color = color;
}

// ---------- the hatchling ----------
const BABY = 0x9ad75f;
export function makeDinoBaby(color) {
  const g = orCreature('dinobaby', makeBear)();
  g.userData.height = HEIGHT.dinobaby;
  if (typeof color === 'number' && color !== BABY && hasCreature('dinobaby')) repaint(g, BABY, color);
  return g;
}

// ---------- egg, nest, footprints ----------
const empty = () => new T.Group();
export function makeDinoEgg(color = 0xfff0d2) {
  const g = orCreature('prop_dino_egg', empty)(), u = g.userData;
  if (!u.layers) return g;
  if (color !== 0xffffff) repaint(g, 0xffffff, color);
  const whole = (on) => { u.skin.visible = on; for (const o of u.skin.parent.children) if (o.userData.outline && o.skeleton === u.skin.skeleton && !Object.values(u.layers).some((l) => l.outline === o)) o.visible = on; };
  u.crack = (n) => { whole(true); u.wear('shell_top', false); u.wear('shell_bottom', false); for (let i = 1; i <= 3; i++) u.wear('crack' + i, i <= n); };
  u.open = () => { whole(false); for (let i = 1; i <= 3; i++) u.wear('crack' + i, false); u.wear('shell_top'); u.wear('shell_bottom'); };
  u.crack(0);
  return g;
}
export function makeDinoNest() {
  const g = orCreature('prop_dino_nest', empty)();
  g.userData.hollow = { r: 0.92, y: 0.13 };
  return g;
}
export const PRINTS = ['rex', 'trike', 'stego', 'longneck', 'dinobaby', 'pip', 'bear', 'bunny', 'duck'];
export function makeDinoPrint(kind, color = 0xffffff) {
  const g = garmentProp('prop_dino_prints', 'print_' + kind);
  if (!g) return empty();
  const m = g.children[0].children.find((o) => !o.userData.outline);
  for (const o of m.parent.children) if (o.userData.outline) o.visible = false; // a mark on the ground has no ink line
  m.material = toonUnique(color, { vertexColors: true });
  m.castShadow = false;
  g.userData.setColor = (c) => m.material.color.set(c);
  g.userData.mesh = m;
  return g;
}
