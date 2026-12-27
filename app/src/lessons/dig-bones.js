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
  { kind: 'trike', yaw: 1.42, bones: ['back', 'legB', 'legF', 'tail', 'skull'], dir: [0.5, 1],
    rounds: [[['back', 0.1, 0, 0.12]], [['legB', -1.3, 0, 1.3]], [['legF', 1.2, 0, 1.75]], [['tail', -0.9, 0, -0.1]], [['skull', 0.45, 0, 0.1]]] },
  { kind: 'stego', yaw: 1.3, bones: ['back', 'legB', 'legF', 'tail', 'spikes', 'platesM', 'platesF', 'platesB', 'platesT', 'skull'], dir: [0.35, 1],
    rounds: [[['back', -1.5, 0, 0.08], ['tail', 1.75, 0, -0.1]], [['legF', -1.6, 0, 1.4], ['legB', 1.45, 0, 1.6]], [['platesM', -1.5, 0, 0.1], ['spikes', 1.6, 0, -0.1]],
      [['platesF', -1.6, 0, 0.1], ['platesB', 1.5, 0, 0.0]], [['platesT', -1.7, 0, 0.1], ['skull', 1.45, 0, -0.12]]] },
  { kind: 'rex', yaw: 1.08, bones: ['back', 'legB', 'tail', 'arms', 'skull'], dir: [1, 0.25],
    rounds: [[['back', -1.4, 0, 0.1], ['shell', 1.6, 0, 0.3]], [['welly', -1.7, 0, -0.4], ['legB', 1.35, 0, 1.45]], [['tail', -1.4, 0, -0.1], ['ball', 1.6, 0, 0.2]], [['duck', -1.6, 0, 0.3], ['arms', 1.5, 0, 0.1]], [['skull', -1.2, 0, 0.08], ['car', 1.7, 0, -0.25]]] },
];
export const NAMES = { back: 'The back!', legB: 'The back legs!', legF: 'The front legs!', tail: 'The tail!', skull: 'The head!', arms: 'The arms!', spikes: 'Tail spikes!', platesF: 'Little plates!', platesM: 'Big plates!', platesB: 'Back plates!', platesT: 'Tail plates!' };
const ONBACK = { legB: 1, legF: 1, arms: 1 }; // a pair lies on its back, one beside the other, toes up; the rest on its side
// other things in the sand: model, size, and its own seat in the bucket's sand (x, y, z, turns), where it stays in sight
export const TOYS = {
  shell: { model: 'prop_seashell', size: 0.86, sit: [-0.36, 0.86, 0.42, -0.5, 0.25, 0.1] },
  welly: { model: 'prop_welly', size: 0.92, sit: [-0.42, 1.12, -0.28, 0, 0.5, 0.1] },
  ball: { model: 'prop_word_ball', size: 0.72, sit: [0.4, 0.92, 0.34, 0.2, 0, 0.3] },
  duck: { model: 'prop_duckie', size: 0.8, sit: [0.47, 1.1, -0.34, 0, -0.35, 0] },
  car: { model: 'prop_m_car', size: 0.86, sit: [0.02, 1.5, -0.14, -0.35, 0.3, 0] },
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
  const back = !bone || !!ONBACK[id]; // (lies on its back: flattened front to back, not side to side)
  return { id, bone, back, obj, squash, centre, size, flatAxis: back ? 'z' : 'x', wide: back ? size.x : size.z };
}
// Bone: the house finish, and a warm shade that gathers wherever the form turns away from her, so a pale bone on pale sand
// reads as a round thing with an edge, not as a patch of light.
let boneMat = null;
function bonePaint() {
  if (boneMat) return boneMat;
  const m = toonUnique(0xffffff, { vertexColors: true }), finish = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    finish(s);
    Object.assign(s.uniforms, ground);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLie;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvLie = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLie; uniform vec4 plane;')
      .replace('#include <opaque_fragment>', `{
  float turn = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
  outgoingLight *= mix(vec3(0.60, 0.42, 0.34), vec3(1.0), smoothstep(0.02, 0.74, turn));
  float up = dot(vLie, plane.xyz) + plane.w, here = step(1.2, vLie.z); // (only in the tray, not on the frame behind it)
  outgoingLight *= mix(vec3(1.0), mix(vec3(0.62, 0.46, 0.38), vec3(1.0), smoothstep(-0.24, 0.24, up)), here);
}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'll-dig-bone';
  m.userData.shared = true;
  return (boneMat = m);
}
// where the sand lies (a plane in the world, and how strongly it shades): whatever is down in it is darker toward the ground
const ground = { plane: { value: new T.Vector4(0, 1, 0, 0) } };
export function setGround(tray) {
  const n = new T.Vector3(0, 1, 0).transformDirection(tray.matrixWorld);
  ground.plane.value.set(n.x, n.y, n.z, -n.dot(tray.getWorldPosition(new T.Vector3())));
}
export function boneMesh(kind, part, ink = 0.021) {
  const g = new T.Group(), m = scMesh(KIND, `${kind}_${part}`, { ink });
  if (m) { if (part !== 'rod' && part !== 'post') m.material = bonePaint(); m.castShadow = m.receiveShadow = true; g.add(m); }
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

// A warm glow round a whole model (the bucket): set(k), 0 = none.
export function glowRound(model) {
  const glow = inkOutline(0.085, false, { key: 'll-dig-ghost' }), list = [];
  glow.color.set(0xffc93c); glow.transparent = true; glow.depthWrite = false;
  model.traverse((o) => { if (o.isMesh && !o.userData.outline) list.push(o); });
  const rims = list.map((o) => { const h = new T.Mesh(o.geometry, glow); h.renderOrder = 2.5; h.userData.outline = true; h.visible = false; o.add(h); return h; });
  return (k) => { glow.opacity = Math.min(1, k * 0.95); for (const h of rims) h.visible = k > 0.02; };
}

// The mark: the bone's own shape as pale light. A first pass lays down its depth only, so the inside never shows through.
export function ghostBone(kind, part) {
  const g = new T.Group(), src = scMesh(KIND, `${kind}_${part}_g`, { ink: 0 }); // (a light copy: it is drawn up to four times)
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
    edge: () => uni.uRev.value,
    set(k) { const c = (uni.uRev.value = lo + (hi - lo) * k); if (k > 0.45) u.skin.castShadow = true; if (face && !face.visible && c > faceAt) { face.visible = true; setFace(face, 'sleep'); } },
    // the skin is whole: back to the dinosaur's own paint and its own life
    done() { if (face && !face.visible) { face.visible = true; setFace(face, 'sleep'); } u.skin.material = own; for (const [o, m] of ink) o.material = m; mat.dispose(); line.dispose(); u.springs = springs; u.still = false; },
    face,
  };
}
