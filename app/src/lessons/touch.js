// How close two characters can stand side by side: measured from their real (posed) bodies, so a hug touches and never
// goes through. a stands on b's left (along x).
import * as T from '../three.js';

const p = new T.Vector3(), STEP = 0.16;
function points(o, fn) {
  o.updateMatrixWorld(true);
  o.traverse((m) => {
    if (!m.isMesh || !m.visible || m.userData.outline || !m.geometry?.attributes?.position) return;
    const n = m.geometry.attributes.position.count, step = n > 2500 ? 2 : 1;
    for (let i = 0; i < n; i += step) { m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld); fn(p); }
  });
}
// the distance (along x) at which they just touch, as they are posed now
export function touchDist(a, b) {
  const near = new Map(), key = (y, z) => y * 4096 + z;
  points(b, (q) => {
    const y = Math.round(q.y / STEP), z = Math.round(q.z / STEP), r = b.position.x - q.x;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = key(y + i, z + j), v = near.get(k); if (v === undefined || r > v) near.set(k, r); }
  });
  let d = 0;
  points(a, (q) => { const v = near.get(key(Math.round(q.y / STEP), Math.round(q.z / STEP))); if (v !== undefined) d = Math.max(d, v + q.x - a.position.x); });
  return d;
}
// how far to b's left a has to stand (dz in front of it), as it is posed now, so that b can spin round on the spot
// (and hop `hop` high) without touching it
export function besideSpin(a, b, dz, hop = 0) {
  const reach = new Map(), up = Math.ceil(hop / STEP);
  points(b, (q) => { const y = Math.round(q.y / STEP), r = Math.hypot(q.x - b.position.x, q.z - b.position.z); for (let i = 0; i <= up; i++) if (r > (reach.get(y + i) || 0)) reach.set(y + i, r); });
  let d = 0;
  points(a, (q) => { const r = reach.get(Math.round(q.y / STEP)) || 0, z = dz + q.z - a.position.z; if (Math.abs(z) < r) d = Math.max(d, q.x - a.position.x + Math.sqrt(r * r - z * z)); });
  return d;
}
