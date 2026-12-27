// Follow the footprints: lighter copies of the models. Many friends and bushes share this game's picture and each one is
// small in it, so they are drawn with fewer triangles (docs/design/ISLANDS.md rule 10: the tablet).
//   lighten(object, most)     every mesh under it, and its ink, gets at most about `most` triangles, as soon as they are
//                             worked out (in a worker, so that nothing waits for it; until then it is drawn in full)
//   lightGeo(geometry, most)  the same for one small geometry, at once
// The vertices stay as they are (so painted colours, bones and springs work as before); only the list of triangles is
// shorter. Each model is worked out once and kept.
import * as T from '../three.js';
import { shorter } from './tracks-lod-core.js';

const lists = new WeakMap(), made = new WeakMap(); // index -> { most: shorter index }, geometry -> { most: geometry }
const heavy = (geo, most) => !geo.userData.light && geo.index && geo.index.count / 3 > most * 1.1;
const listOf = (geo) => { let l = lists.get(geo.index); if (!l) lists.set(geo.index, l = {}); return l; };
const plain = (a) => { if (!a) return null; const o = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { o[i * 3] = a.getX(i); o[i * 3 + 1] = a.getY(i); o[i * 3 + 2] = a.getZ(i); } return o; };
function numbers(geo) {
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  const A = geo.attributes;
  return { P: plain(A.position), N: plain(A.normal), C: plain(A.color), ix: Uint32Array.from(geo.index.array), radius: geo.boundingSphere.radius };
}
function withList(geo, most, list) {
  let kept = made.get(geo); if (!kept) made.set(geo, kept = {});
  if (kept[most]) return kept[most];
  const g = new T.BufferGeometry();
  for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
  g.setIndex(list);
  g.boundingSphere = geo.boundingSphere; g.boundingBox = geo.boundingBox;
  g.userData = { ...geo.userData, shared: true, light: true };
  return (kept[most] = g);
}
const keep = (l, most, ix) => (l[most] = new T.BufferAttribute(ix, 1));
export function lightGeo(geo, most) {
  if (!heavy(geo, most)) return geo;
  const l = listOf(geo);
  if (!l[most]) keep(l, most, shorter(numbers(geo), most));
  return withList(geo, most, l[most]);
}

let worker = null, asked = 0;
const waiting = new Map(); // question number -> { l, most, meshes: [[mesh, geometry]] }
export function lighten(obj, most) {
  obj.traverse((o) => {
    const geo = o.geometry;
    if (!o.isMesh || o.isInstancedMesh || !geo || !heavy(geo, most)) return;
    const l = listOf(geo);
    if (l[most]) { o.geometry = withList(geo, most, l[most]); return; }
    for (const w of waiting.values()) if (w.l === l && w.most === most) { w.meshes.push([o, geo]); return; }
    try {
      if (!worker) {
        worker = new Worker(new URL('./tracks-lod-worker.js', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }) => {
          const w = waiting.get(data.id); if (!w) return;
          waiting.delete(data.id);
          keep(w.l, w.most, data.ix);
          for (const [m, g] of w.meshes) if (m.geometry === g) m.geometry = withList(g, w.most, w.l[w.most]);
          if (!waiting.size) { worker.terminate(); worker = null; }
        };
        worker.onerror = () => { waiting.clear(); worker = null; }; // (then the full models stay)
      }
      const id = ++asked;
      waiting.set(id, { l, most, meshes: [[o, geo]] });
      worker.postMessage({ id, most, geo: numbers(geo) });
    } catch (e) { console.warn('tracks: models stay in full', e); }
  });
  return obj;
}
