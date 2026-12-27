// Still scenery in a handful of draw calls: bakeStill(root) takes the toon-painted, lamp-lit, inked and blob-shadow
// meshes under root that never move and melts them into one mesh each, looking exactly as they did.
//   Left alone: anything under an object with userData.live = true, sprites, instanced meshes, and see-through or
//   textured materials (except the shared blob shadow).
// Colours, tints and the thickness of each ink line are written into the vertices, so different props can share one mesh.
import * as T from '../three.js';
import { toonUnique, INK } from './toon.js';

const fade = (flag) => `
#ifdef USE_FOG
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(19.0, 46.0, vFogDepth) * 0.42 * ${flag});
#endif
#include <fog_fragment>`;
let mats = null;
function materials() {
  if (mats) return mats;
  // aFar: 1 = scenery paint that pales with distance (farToon in scenery.js), 0 = ordinary toon paint
  const paint = toonUnique(0xffffff, { vertexColors: true }), prev = paint.onBeforeCompile;
  paint.onBeforeCompile = (s, r) => {
    prev.call(paint, s, r);
    s.vertexShader = 'attribute float aFar; varying float vFar;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vFar = aFar;\n#include <begin_vertex>');
    s.fragmentShader = 'varying float vFar;\n' + s.fragmentShader.replace('#include <fog_fragment>', fade('vFar'));
  };
  paint.customProgramCacheKey = () => 'still-paint';
  // aPush: which way and how far the line stands out; color: the line's own colour; aPaint: what it melts into far away
  const ink = new T.MeshBasicMaterial({ color: 0xffffff, side: T.BackSide, vertexColors: true });
  ink.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec3 aPush, aPaint; attribute float aFar; varying float vFar; varying vec3 vPt;\n' + s.vertexShader.replace('#include <begin_vertex>', `
float inkD = length((modelViewMatrix * vec4(position, 1.0)).xyz);
vec3 transformed = position + aPush * clamp(inkD / 15.0, 0.42, 1.25);
vFar = aFar; vPt = aPaint;`);
    s.fragmentShader = 'varying float vFar; varying vec3 vPt;\n' + s.fragmentShader.replace('#include <fog_fragment>', fade('vFar'))
      .replace('#include <alphamap_fragment>', '#ifdef USE_FOG\ndiffuseColor.rgb = mix(diffuseColor.rgb, vPt * 0.4, smoothstep(17.0, 32.0, vFogDepth) * 0.9 * vFar);\n#endif');
  };
  ink.customProgramCacheKey = () => 'still-ink';
  const lamp = new T.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, fog: false });
  for (const m of [paint, ink, lamp]) m.userData.shared = true;
  return (mats = { paint, ink, lamp });
}

const _m = new T.Matrix4(), _n = new T.Matrix3(), _l = new T.Matrix3(), _v = new T.Vector3();
const INK_C = new T.Color(INK), WHITE = new T.Color(1, 1, 1);
// which merged mesh a mesh belongs to, or null to leave it as it is
function kindOf(o) {
  const m = o.material;
  if (!o.isMesh || o.isInstancedMesh || Array.isArray(m) || !o.geometry.attributes.normal) return null;
  if (o.userData.outline) return m.userData.ink && !m.transparent ? 'ink' : null;
  if (m.isMeshToonMaterial) return m.transparent || m.map || m.side !== T.FrontSide || (m.emissive && m.emissive.getHex()) ? null : 'paint' + (o.castShadow ? 1 : 0);
  if (m.isMeshBasicMaterial && m.userData.shared) {
    if (m.map) return 'same' + m.uuid; // the blob shadow
    if (!m.transparent && !m.fog && m.side === T.FrontSide) return 'lamp';
  }
  return null;
}

export function bakeStill(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), groups = new Map(), taken = [];
  (function walk(o) {
    if (!o.visible || o.userData.live) return;
    const k = kindOf(o);
    if (k) { if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o); taken.push(o); }
    for (const c of o.children) walk(c);
  })(root);
  const { paint, ink, lamp } = materials(), out = [];
  for (const [kind, list] of groups) {
    let nv = 0, ni = 0;
    for (const o of list) { nv += o.geometry.attributes.position.count; ni += (o.geometry.index || o.geometry.attributes.position).count; }
    const isInk = kind === 'ink', same = kind.startsWith('same');
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), far = new Float32Array(nv);
    const push = isInk && new Float32Array(nv * 3), pt = isInk && new Float32Array(nv * 3), uv = same && new Float32Array(nv * 2);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let a = 0, b = 0;
    for (const o of list) {
      const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, m = o.material;
      _m.multiplyMatrices(inv, o.matrixWorld); _n.getNormalMatrix(_m); _l.setFromMatrix4(_m);
      const fr = m.userData.far, th = m.userData.ink || 0, IN = isInk && fr && fr.merged ? g.attributes.inkN : N;
      const tint = isInk ? (fr ? new T.Color(fr.tint) : WHITE) : m.color;
      for (let i = 0; i < P.count; i++) {
        const q = (a + i) * 3;
        _v.fromBufferAttribute(P, i).applyMatrix4(_m); pos[q] = _v.x; pos[q + 1] = _v.y; pos[q + 2] = _v.z;
        _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); nor[q] = _v.x; nor[q + 1] = _v.y; nor[q + 2] = _v.z;
        far[a + i] = fr ? 1 : 0;
        const c = C && m.vertexColors ? [C.getX(i), C.getY(i), C.getZ(i)] : [1, 1, 1], tc = [tint.r, tint.g, tint.b], kc = [INK_C.r, INK_C.g, INK_C.b];
        for (let j = 0; j < 3; j++) {
          if (!isInk) { col[q + j] = c[j] * tc[j]; continue; }
          // the same line as inkOutline() and farInk() draw: a deep shade of the paint under it
          let l = m.vertexColors ? kc[j] * 0.4 + c[j] * c[j] * 0.17 * 0.6 : kc[j];
          const p = c[j] * tc[j];
          if (fr) l = l * 0.7 + p * p * 0.17 * 0.3;
          col[q + j] = l; pt[q + j] = p;
        }
        if (isInk) { _v.fromBufferAttribute(IN, i).multiplyScalar(th).applyMatrix3(_l); push[q] = _v.x; push[q + 1] = _v.y; push[q + 2] = _v.z; }
        if (same) { uv[(a + i) * 2] = g.attributes.uv.getX(i); uv[(a + i) * 2 + 1] = g.attributes.uv.getY(i); }
      }
      const I = g.index, n = (I || P).count, flip = _m.determinant() < 0;
      for (let i = 0; i < n; i += 3) {
        const at = (k) => a + (I ? I.getX(i + k) : i + k);
        idx[b++] = at(0); idx[b++] = at(flip ? 2 : 1); idx[b++] = at(flip ? 1 : 2);
      }
      a += P.count;
    }
    const g = new T.BufferGeometry(), put = (name, arr, n = 3) => arr && g.setAttribute(name, new T.BufferAttribute(arr, n));
    put('position', pos); put('normal', nor); put('uv', uv, 2);
    if (!same) { put('color', col); put('aFar', far, 1); put('aPush', push); put('aPaint', pt); }
    g.setIndex(new T.BufferAttribute(idx, 1));
    const mesh = new T.Mesh(g, isInk ? ink : same ? list[0].material : kind === 'lamp' ? lamp : paint);
    mesh.renderOrder = list[0].renderOrder;
    mesh.castShadow = kind === 'paint1'; mesh.receiveShadow = kind.startsWith('paint');
    if (isInk) mesh.userData.outline = true;
    mesh.userData.noPoke = true;
    out.push(mesh);
  }
  // the originals go (their children that were left alone stay where they are)
  for (const o of taken) {
    if (!o.geometry.userData.shared) o.geometry.dispose();
    const keep = o.children.filter((c) => !taken.includes(c));
    if (keep.length) { const h = new T.Group(); h.position.copy(o.position); h.quaternion.copy(o.quaternion); h.scale.copy(o.scale); h.userData = o.userData; o.parent.add(h); h.add(...keep); }
    o.parent.remove(o);
  }
  root.add(...out);
  return out;
}
