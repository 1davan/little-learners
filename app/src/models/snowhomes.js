// A home for a sleepy animal, with a lamp over the door that can be lit (models: tools/blender/creatures/prop_snow_homes.py).
//   const h = snowHome('fox');            penguin, fox, bear, seal, bunny, owl
//   h.userData.inside                     Vector3 (home space): put the animal here, at 0.6 scale, facing +z
//   h.userData.lamp(k)                    0 = out .. 1 = glowing; call it from a tween to fade it up
import * as T from '../three.js';
import { propModel } from '../engine/prop-models.js';

export const SNOW_HOMES = ['penguin', 'fox', 'bear', 'seal', 'bunny', 'owl'];
const OUT = new T.Color(0x8d95c4), LIT = new T.Color(0xffd98a);
let glowTex = null;
function glow() {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,214,130,0.75)'); r.addColorStop(0.35, 'rgba(255,196,110,0.28)'); r.addColorStop(1, 'rgba(255,190,100,0)');
    x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    glowTex = new T.CanvasTexture(c); glowTex.colorSpace = T.SRGBColorSpace; glowTex.userData.shared = true;
  }
  return new T.Sprite(new T.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false }));
}
export function snowHome(who) {
  const w = propModel('prop_snow_home_' + who);
  if (!w) return null;
  const u = w.userData, m = u.model.userData, bulb = m.layers.bulb.mesh;
  u.layers = m.layers;
  u.inside = new T.Vector3(...m.anchors.inside);
  u.door = new T.Vector3(...m.anchors.door);
  bulb.material = new T.MeshBasicMaterial({ color: OUT });
  bulb.castShadow = false;
  const halo = glow();
  halo.position.set(...m.anchors.lamp); halo.position.z += 0.16;
  w.add(halo);
  u.lamp = (k = 1) => { bulb.material.color.lerpColors(OUT, LIT, k); halo.visible = k > 0.01; halo.material.opacity = k; halo.scale.setScalar(0.7 + 0.8 * k); };
  u.lamp(0);
  return w;
}
