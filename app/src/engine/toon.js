// Cel-shaded materials, inked outlines and cached geometry.
import * as T from '../three.js';

// Tablets get a lighter finish and a smaller shadow (see stage.js); laptops get the full one.
export const TABLET = /Android|iPad/.test(navigator.userAgent);
export const INK = 0x3a2838; // warm dark plum, softer than black

// Light ramp: three tones with SOFT steps. (Four hard steps used to print the triangles of every low-poly
// model as blotchy facets; a soft step still reads as cel shading but follows the form.)
const RAMP = 128;
const rampData = new Uint8Array(RAMP);
for (let i = 0; i < RAMP; i++) {
  const x = i / (RAMP - 1);                       // 0 = facing away, 1 = facing the light (three maps n.l to 0..1)
  const st = (e0, e1) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  rampData[i] = Math.round(255 * (0.40 + 0.33 * st(0.36, 0.60) + 0.27 * st(0.62, 0.92)));
}
const grad = new T.DataTexture(rampData, RAMP, 1, T.RedFormat);
grad.minFilter = grad.magFilter = T.LinearFilter;
grad.generateMipmaps = false;
grad.needsUpdate = true;

function shared(x) { x.userData.shared = true; return x; }

// The house finish, added to every toon material: warm shadows (never grey), a soft sheen like painted vinyl,
// a gentle sky rim, and a barely-there hand-painted mottle that sticks to the object.
function finish(m) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vPaint;
float pHash(vec3 p) { p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float pNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(pHash(i), pHash(i + vec3(1,0,0)), f.x), mix(pHash(i + vec3(0,1,0)), pHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(pHash(i + vec3(0,0,1)), pHash(i + vec3(1,0,1)), f.x), mix(pHash(i + vec3(0,1,1)), pHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`)
      .replace('#include <opaque_fragment>', `{
  vec3 N = normalize(normal), V = normalize(vViewPosition);
  float nv = clamp(dot(N, V), 0.0, 1.0);
  vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float sky = clamp(dot(N, up) * 0.5 + 0.5, 0.0, 1.0);
  // warm, saturated shade instead of grey
  float lit = clamp(dot(outgoingLight, vec3(0.333)) / max(0.02, dot(diffuseColor.rgb, vec3(0.333))), 0.0, 1.0);
  float shade = 1.0 - smoothstep(0.45, 0.95, lit);
  vec3 satur = mix(vec3(dot(outgoingLight, vec3(0.299, 0.587, 0.114))), outgoingLight, 1.0 + 0.16 * shade);
  outgoingLight = max(satur, 0.0) * mix(vec3(1.0), vec3(1.03, 0.975, 0.985), shade);
  // sky rim + vinyl sheen
  float rim = pow(1.0 - nv, 3.0) * sky;
  outgoingLight += (diffuseColor.rgb * 0.55 + 0.10) * rim * 0.42;
  vec3 H = normalize(normalize((viewMatrix * vec4(0.32, 0.78, 0.54, 0.0)).xyz) + V);
  outgoingLight += vec3(1.0, 0.98, 0.94) * smoothstep(0.90, 1.0, dot(N, H)) * 0.075;
  // hand-painted mottle: large soft clouds + a fine tooth
  float mott = (pNoise(vPaint * 2.6) - 0.5) * 0.05${TABLET ? '' : ' + (pNoise(vPaint * 21.0) - 0.5) * 0.022'};
  outgoingLight *= 1.0 + mott;
}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'll-finish-1';
  m.clone = () => finish(new T.MeshToonMaterial().copy(m)); // a plain clone would lose the finish
  return m;
}

const matCache = new Map();
export function toon(color, opts = {}) {
  const key = color + '|' + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, shared(finish(new T.MeshToonMaterial({ color, gradientMap: grad, ...opts }))));
  return matCache.get(key);
}
// Un-cached toon material (for things that fade or change colour individually).
export function toonUnique(color, opts = {}) {
  return finish(new T.MeshToonMaterial({ color, gradientMap: grad, ...opts }));
}
export const inkMat = shared(new T.MeshBasicMaterial({ color: INK }));
const basicCache = new Map();
export function basic(color, opts = {}) {
  const key = color + '|' + JSON.stringify(opts);
  if (!basicCache.has(key)) basicCache.set(key, shared(new T.MeshBasicMaterial({ color, ...opts })));
  return basicCache.get(key);
}

// Ink outline. Thickness follows the camera (so a close-up isn't drawn with a marker pen and a far view isn't
// hairline), and where the mesh carries painted colours the line is a deep shade of that colour, not flat black.
// opts: { key, head, push, pass, cut } for games that trim a line: head = extra declarations (both shaders),
// push = extra GLSL factor on the thickness, pass = extra vertex code, cut = extra fragment code (e.g. a discard).
export function inkOutline(th, painted = false, { key = '', head = '', push = '1.0', pre = '', pass = '', cut = '', uniforms = null } = {}) {
  const m = new T.MeshBasicMaterial({ color: painted ? 0xffffff : INK, side: T.BackSide, vertexColors: painted });
  const ink = new T.Color(INK).toArray().map((v) => v.toFixed(4)).join(', ');
  m.onBeforeCompile = (s) => {
    if (uniforms) Object.assign(s.uniforms, uniforms);
    s.vertexShader = head + '\n' + s.vertexShader.replace('#include <begin_vertex>', `
float inkD = length((modelViewMatrix * vec4(position, 1.0)).xyz);
${pre}
vec3 transformed = position + normal * ${th.toFixed(4)} * clamp(inkD / 15.0, 0.42, 1.25) * (${push});
${pass}`);
    s.fragmentShader = (cut ? head + '\n' : '') + s.fragmentShader.replace('void main() {', 'void main() {\n' + cut);
    if (painted) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `
diffuseColor.rgb = mix(vec3(${ink}), vColor.rgb * vColor.rgb * 0.17, 0.6);`);
  };
  m.customProgramCacheKey = () => (key || (painted ? 'skin-outline' : 'ink-outline')) + th.toFixed(4);
  m.userData.ink = th;
  return m;
}
const outlineCache = new Map();
function outlineMat(th) {
  if (!outlineCache.has(th)) outlineCache.set(th, shared(inkOutline(th)));
  return outlineCache.get(th);
}
const hullMat = shared(new T.MeshBasicMaterial({ color: INK, side: T.BackSide }));

const geoCache = new Map();
function cg(key, make) {
  if (!geoCache.has(key)) geoCache.set(key, shared(make()));
  return geoCache.get(key);
}
export const geo = {
  sphere: (r = 1, w = 20, h = 14) => cg(`s${r},${w},${h}`, () => new T.SphereGeometry(r, w, h)),
  box: (x = 1, y = 1, z = 1) => cg(`b${x},${y},${z}`, () => new T.BoxGeometry(x, y, z)),
  cyl: (rt = 1, rb = 1, h = 1, seg = 20, open = false) => cg(`c${rt},${rb},${h},${seg},${open}`, () => new T.CylinderGeometry(rt, rb, h, seg, 1, open)),
  cone: (r = 1, h = 1, seg = 16) => cg(`k${r},${h},${seg}`, () => new T.ConeGeometry(r, h, seg)),
  torus: (r = 1, t = 0.2, arc = Math.PI * 2, rs = 10, ts = 28) => cg(`t${r},${t},${arc},${rs},${ts}`, () => new T.TorusGeometry(r, t, rs, ts, arc)),
  circle: (r = 1, seg = 32) => cg(`ci${r},${seg}`, () => new T.CircleGeometry(r, seg)),
  ring: (r1 = 0.8, r2 = 1, seg = 40) => cg(`r${r1},${r2},${seg}`, () => new T.RingGeometry(r1, r2, seg)),
};

/**
 * A toon mesh with an inked outline child.
 * outline: thickness for smooth geometry (normal push). hull: scale factor for hard-edged geometry.
 */
export function mesh(g, color, { outline = 0.035, hull = 0, mat = null } = {}) {
  const m = new T.Mesh(g, mat || toon(color));
  m.castShadow = m.receiveShadow = true;
  if (hull) {
    const o = new T.Mesh(g, hullMat);
    o.scale.setScalar(hull);
    o.userData.outline = true;
    m.add(o);
  } else if (outline) {
    const o = new T.Mesh(g, outlineMat(outline));
    o.userData.outline = true;
    m.add(o);
  }
  return m;
}
export function ink(g) { return new T.Mesh(g, inkMat); }

// Soft round shadow: radial alpha texture so the edge fades instead of a hard disc.
function shadowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  r.addColorStop(0, 'rgba(40,30,50,0.42)'); r.addColorStop(0.6, 'rgba(40,30,50,0.22)'); r.addColorStop(1, 'rgba(40,30,50,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}
const shadowMat = shared(new T.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, fog: false }));
export function blobShadow(r = 1) {
  const s = new T.Mesh(geo.circle(1.25, 28), shadowMat);
  s.rotation.x = -Math.PI / 2;
  s.scale.setScalar(r);
  s.position.y = 0.02;
  s.renderOrder = -1;
  return s;
}

// Dispose everything under root that is not a shared cached resource.
export function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (m.userData.shared) continue;
      // textures (canvas labels, pictures) leak GPU memory unless disposed with their material
      for (const k of ['map', 'alphaMap', 'emissiveMap', 'normalMap', 'gradientMap']) {
        const t = m[k];
        if (t && t.isTexture && !t.userData?.shared && t !== grad) t.dispose();
      }
      m.dispose();
    }
  });
}
