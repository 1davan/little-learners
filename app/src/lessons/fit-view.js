// Framing that holds on every screen shape (4:3 tablets to wide laptops): measured from the real things, through the
// real camera, so nobody is ever cut by the edge of the screen.
import * as T from '../three.js';
import { camera, setCamera } from '../engine/stage.js';

const cam = new T.PerspectiveCamera(), v = new T.Vector3();
const V = (a) => (a.isVector3 ? a.clone() : new T.Vector3(...a));
function aim(pos, look) {
  cam.fov = camera.fov; cam.aspect = camera.aspect; cam.near = camera.near; cam.far = camera.far;
  cam.updateProjectionMatrix();
  cam.position.copy(pos); cam.lookAt(look); cam.updateMatrixWorld();
}
// where a box lies on the screen, -1..1 each way
export function span(box) {
  const s = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (let i = 0; i < 8; i++) {
    v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(cam);
    s.x0 = Math.min(s.x0, v.x); s.x1 = Math.max(s.x1, v.x); s.y0 = Math.min(s.y0, v.y); s.y1 = Math.max(s.y1, v.y);
  }
  return s;
}
// half the width the camera sees at depth z (now), for things that walk in from just outside the picture
export function halfWidthAt(z) {
  const d = camera.position.z - z;
  return Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect * d;
}

// Point the camera, with the whole of Pip in the picture. On a narrow screen he first steps in from the edge; if that
// would put him behind `beside` (the box of the nearest thing on his right), the camera steps back a little as well.
export function frameWithPip(pip, pos, look, beside = null) {
  const P = V(pos), L = V(look), x0 = pip.position.x, p = new T.Vector3();
  pip.updateMatrixWorld(true);
  const b0 = new T.Box3().setFromObject(pip), b = new T.Box3(), off = new T.Vector3();
  let dx = 0;
  for (let k = 1; k <= 1.4; k += 0.02) {
    aim(p.lerpVectors(L, P, k), L);
    for (dx = 0; dx < 4; dx += 0.04) if (span(b.copy(b0).translate(off.set(dx, 0, 0))).x0 >= -0.975) break;
    if (!beside || span(b).x1 <= span(beside).x0 + 0.02) break;
  }
  pip.position.x = x0 + dx;
  setCamera(p, L);
}

// The camera position on the line from `look` along `dir` from which every box fits inside `margin` of the screen.
export function fitBoxes(boxes, look, dir, { margin = 0.84, near = 8, far = 26 } = {}) {
  const L = V(look), D = V(dir).normalize(), p = new T.Vector3();
  for (let d = near; d <= far; d += 0.1) {
    aim(p.copy(L).addScaledVector(D, d), L);
    if (boxes.every((b) => { const s = span(b); return s.x0 >= -margin && s.x1 <= margin && s.y0 >= -margin && s.y1 <= margin; })) break;
  }
  return p;
}
