// Dino dig: the bones and the dinosaur's skin.
//   SPECIES        per level: which dinosaur, how it stands, its bones, and what is buried in each dig
//   boneThing()    one bone as a thing she can carry: its origin is its own middle
//   ghostBone()    the pale shape that marks its place on the frame
//   makeSkin()     the finished dinosaur, whose skin grows over the bones along a soft moving edge
import * as T from '../three.js';
import { scMesh } from '../engine/scenery.js';
import { makeAnimal } from '../engine/actors.js';
import { propModel } from '../engine/prop-models.js';
import { setFace } from '../engine/faces.js';
import { toonUnique, inkOutline } from '../engine/toon.js';

const KIND = 'prop_dig_bones';
// rounds: what lies in each dig, left to right as [thing, x, z, turn]; the last bone is always the head, and then it wakes
export const SPECIES = [
  { kind: 'trike', yaw: 1.2, bones: ['back', 'legB', 'legF', 'tail', 'skull'], dir: [0.5, 1],
    rounds: [[['back', 0.1, 0, 0.12]], [['legB', -1.45, 0.05, -0.2]], [['legF', 1.4, 0, 0.22]], [['tail', -0.9, 0, -0.1]], [['skull', 0.45, 0, 0.1]]] },
  { kind: 'stego', yaw: 1.24, bones: ['back', 'legB', 'legF', 'tail', 'platesM', 'platesF', 'platesB', 'skull'], dir: [0.35, 1],
    rounds: [[['back', -1.5, 0, 0.08], ['tail', 1.75, 0, -0.1]], [['legF', -1.6, 0, 0.18], ['legB', 1.5, 0, -0.16]], [['platesB', -1.6, 0, 0.0], ['platesM', 1.5, 0, 0.1]], [['platesF', -1.6, 0, 0.1], ['skull', 1.45, 0, -0.12]]] },
  { kind: 'rex', yaw: 1.08, bones: ['back', 'legB', 'tail', 'arms', 'skull'], dir: [1, 0.25],
    rounds: [[['back', -1.4, 0, 0.1], ['shell', 1.6, 0, 0.3]], [['welly', -1.7, 0, -0.4], ['legB', 1.4, 0, 0.12]], [['tail', -1.4, 0, -0.1], ['ball', 1.6, 0, 0.2]], [['duck', -1.6, 0, 0.3], ['arms', 1.5, 0, 0.1]], [['skull', -1.2, 0, 0.08], ['car', 1.7, 0, -0.25]]] },
];
export const NAMES = { back: 'The back!', legB: 'The back legs!', legF: 'The front legs!', tail: 'The tail!', skull: 'The head!', arms: 'The arms!', platesF: 'Little plates!', platesM: 'Big plates!', platesB: 'Back plates!' };
// other things in the sand: model, tint, size, how each sits in the bucket (x, y, z, turns), and where it rests, up at the
// rim, until the next thing lands on it (top)
export const TOYS = {
  shell: { model: 'prop_seashell', size: 0.78, sit: [0, 0.3, 0.05, -1.2, 0.3, 0.1], top: [0, 0.98, 0.02, -0.45, 0.2, 0.12] },
  welly: { model: 'prop_welly', size: 0.86, sit: [0.06, 0.46, -0.1, 0.1, -0.5, -0.45], top: [0.02, 1.02, -0.04, 0.1, 0.5, -0.3] },
  ball: { model: 'prop_word_ball', size: 0.66, sit: [0.21, 0.9, 0.2, 0, 0, 0] },
  duck: { model: 'prop_duckie', size: 0.74, sit: [-0.24, 0.98, 0.06, 0, 0.35, 0.08] },
  car: { model: 'prop_m_car', size: 0.78, sit: [0.1, 1.28, -0.16, 0.05, 0.5, -0.12] },
};

const box = new T.Box3(), v = new T.Vector3();
// obj (its middle at the origin) > squash (flattened while it lies in the sand) > the model
function thing(model, id, bone) {
  box.setFromObject(model);
  const centre = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3());
  model.position.sub(centre);
  const obj = new T.Group(), squash = new T.Group();
  squash.add(model); obj.add(squash);
  obj.userData.dig = id;
  return { id, bone, obj, squash, centre, size, axis: bone ? 'x' : 'y' };
}
export function boneMesh(kind, part, ink = 0.021) {
  const g = new T.Group(), m = scMesh(KIND, `${kind}_${part}`, { ink });
  if (m && part.startsWith('plates')) m.material = toonUnique(0xffbe92, { vertexColors: true }); // apricot: sand-coloured plates would be lost in the sand
  if (m) { m.castShadow = m.receiveShadow = true; g.add(m); }
  return g;
}
export function boneThing(kind, part) { return thing(boneMesh(kind, part), part, true); }
export function toyThing(id) {
  const t = TOYS[id], m = propModel(t.model, { tint: t.tint });
  if (!m) return null;
  box.setFromObject(m).getSize(v);
  m.children[0].scale.multiplyScalar(t.size / Math.max(v.x, v.y, v.z));
  const g = new T.Group(); g.add(m);
  return thing(g, id, false);
}

// The mark: the bone's own shape as pale light. A first pass lays down its depth only, so the inside never shows through.
export function ghostBone(kind, part) {
  const g = new T.Group(), src = scMesh(KIND, `${kind}_${part}`, { ink: 0 });
  if (!src) return g;
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, depthFunc: T.LessEqualDepth,
    uniforms: { k: { value: 0 }, a: { value: 0.2 }, col: { value: new T.Color(0xfffbe8) }, rimc: { value: new T.Color(0xffffff) } },
    vertexShader: 'varying vec3 n, p; void main() { vec4 q = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; p = q.xyz; gl_Position = projectionMatrix * q; }',
    fragmentShader: `uniform float k, a; uniform vec3 col, rimc; varying vec3 n, p;
void main() { float r = 1.0 - abs(dot(normalize(n), normalize(-p))); float e = smoothstep(0.35, 0.95, r);
gl_FragColor = vec4(mix(col, rimc, e), clamp(a * (0.7 + 0.4 * e) + k * (0.62 + 0.3 * e), 0.0, 0.94));
#include <colorspace_fragment>
}`,
  });
  const depth = new T.MeshBasicMaterial({ colorWrite: false });
  const place = (m, order) => { const o = new T.Mesh(src.geometry, m); o.position.copy(src.position); o.quaternion.copy(src.quaternion); o.scale.copy(src.scale); o.renderOrder = order; o.userData.outline = true; g.add(o); return o; };
  place(depth, 2); const fill = place(mat, 3);
  // a clean pale line round it, so the shape reads against grass, water or night
  const line = inkOutline(0.03, false, { key: 'll-dig-ghost' });
  line.color.set(0xffffff); line.transparent = true; line.depthWrite = false;
  place(line, 4);
  // and a warm glow round the one that is asked for
  const glow = inkOutline(0.085, false, { key: 'll-dig-ghost' });
  glow.color.set(0xffc93c); glow.transparent = true; glow.depthWrite = false;
  const halo = place(glow, 2.5);
  g.userData.set = (a, k) => { mat.uniforms.a.value = a; mat.uniforms.k.value = k; line.opacity = Math.min(1, a * 1.7 + k * 0.8); glow.opacity = Math.min(1, k * 0.95); halo.visible = fill.visible = k > 0.02; }; // (a mark nobody asks for is only its line)
  return g;
}

// The finished dinosaur. rev: 0 = only bones, 1 = the whole skin. The edge runs along `dir` (z, y weights) from tail and
// toes to the face, a little uneven, with a warm bright rim.
export function makeSkin(kind, dir) {
  const g = makeAnimal(kind), u = g.userData, P = u.skin.geometry.attributes.position;
  let lo = 1e9, hi = -1e9;
  u.skin.geometry.computeBoundingBox();
  for (let i = 0; i < P.count; i++) { const c = P.getZ(i) * dir[0] + P.getY(i) * dir[1]; lo = Math.min(lo, c); hi = Math.max(hi, c); }
  lo -= 0.12; hi += 0.12;
  const uni = { uRev: { value: lo } };
  const at = `(q.z * ${dir[0].toFixed(3)} + q.y * ${dir[1].toFixed(3)} + sin(q.x * 9.0 + q.y * 5.0) * 0.045 + sin(q.z * 13.0 - q.x * 4.0) * 0.03)`;
  const own = u.skin.material, mat = toonUnique(0xffffff, { vertexColors: true }), finish = mat.onBeforeCompile;
  mat.side = T.DoubleSide; // (through the open edge you see a warm lining, not the far side's outline)
  mat.onBeforeCompile = (s) => {
    finish(s);
    Object.assign(s.uniforms, uni);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRev;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
vec3 q = vPaint; float skinAt = ${at} - uRev; if (skinAt > 0.0) discard;`)
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(1.0, 0.95, 0.74), 0.85 * smoothstep(-0.16, 0.0, skinAt));\nif (!gl_FrontFacing) outgoingLight = vec3(1.0, 0.86, 0.66);\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'll-dig-skin' + kind;
  const ink = [];
  const line = inkOutline(0.028, true, { key: 'll-dig-ink' + kind, head: 'varying vec3 vCut; uniform float uRev;', pass: 'vCut = position;', cut: `vec3 q = vCut; if (${at} > uRev - 0.02) discard;`, uniforms: uni });
  u.skin.material = mat;
  g.traverse((o) => { if (o.isSkinnedMesh && o.userData.outline) { ink.push([o, o.material]); o.material = line; } });
  u.skin.castShadow = false;
  const face = u.face, springs = u.springs;
  u.still = true; u.springs = [];
  if (face) face.visible = false;
  g.updateMatrixWorld(true);
  const eyes = u.head.getWorldPosition(v), faceAt = (eyes.z + 0.6) * dir[0] + (eyes.y + 0.75) * dir[1];
  return {
    g, mat, line,
    set(k) { const c = (uni.uRev.value = lo + (hi - lo) * k); if (k > 0.45) u.skin.castShadow = true; if (face && !face.visible && c > faceAt) { face.visible = true; setFace(face, 'sleep'); } },
    // the skin is whole: back to the dinosaur's own paint and its own life
    done() { if (face && !face.visible) { face.visible = true; setFace(face, 'sleep'); } u.skin.material = own; for (const [o, m] of ink) o.material = m; mat.dispose(); line.dispose(); u.springs = springs; u.still = false; },
    face,
  };
}
