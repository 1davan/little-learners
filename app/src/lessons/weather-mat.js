// Weather maker: what the weather does to every surface of the little hill.
//  - U: the shared uniforms (time, wind, rain, the cover map)
//  - cover: 64 columns across the hill, each with its own snow (0..1) and wet (0..1), so the snow lies where SHE shook it
//  - wmat / wink: the house toon paint (and its ink) that takes snow on whatever faces up, darkens in the wet, and
//    leans in the wind (sway: 'plant' bends more the higher it is, 'cloth' hangs from its own origin and streams out)
//  - part(): a layer of a Blender model as a plain mesh in that paint
//  - hill(): the shape of the ground, with a flat bed for the house and hollows for the puddles and the pond
import * as T from '../three.js';
import { toonUnique, inkOutline } from '../engine/toon.js';
import { scMesh } from '../engine/scenery.js';

// ---------- cover ----------
export const COLS = 64, X0 = -11, X1 = 11;
const data = new Uint8Array(COLS * 4);
const tex = new T.DataTexture(data, COLS, 1, T.RGBAFormat);
tex.minFilter = tex.magFilter = T.LinearFilter;
tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
tex.userData.shared = true;
export const cover = {
  snow: new Float32Array(COLS), wet: new Float32Array(COLS),
  reset(s = 0, w = 0) { this.snow.fill(s); this.wet.fill(w); this.upload(); },
  // a soft dab at x: k = how much, r = how wide
  dab(which, x, k, r) {
    const a = this[which], c = ((x - X0) / (X1 - X0)) * COLS - 0.5, w = (r / (X1 - X0)) * COLS;
    for (let i = Math.max(0, Math.floor(c - w * 2)); i <= Math.min(COLS - 1, Math.ceil(c + w * 2)); i++) {
      const d = (i - c) / w; a[i] = Math.min(1, a[i] + k * Math.exp(-d * d));
    }
  },
  at(which, x) { const a = this[which], f = Math.max(0, Math.min(COLS - 1.001, ((x - X0) / (X1 - X0)) * COLS - 0.5)), i = f | 0; return a[i] + (a[i + 1] - a[i]) * (f - i); },
  // how much of the hill she can see is covered
  mean(which, x0 = -6, x1 = 6) { let s = 0, n = 0; for (let x = x0; x <= x1; x += 0.5) { s += this.at(which, x); n++; } return s / n; },
  upload() { for (let i = 0; i < COLS; i++) { data[i * 4] = this.snow[i] * 255; data[i * 4 + 1] = this.wet[i] * 255; data[i * 4 + 3] = 255; } tex.needsUpdate = true; },
};
export const U = {
  uT: { value: 0 }, uWind: { value: 0 }, uFlut: { value: 0 }, uCover: { value: tex }, uRain: { value: 0 }, uMean: { value: 0 }, uSkyC: { value: new T.Color(0xbfe6f8) },
};

// ---------- paint ----------
const HEAD = `
uniform sampler2D uCover; uniform float uT, uWind, uFlut, uMean;
varying vec4 vWx;`;
const bend = {
  plant: (a) => `{ float h = max(0.0, wp.y - MM[3].y); float sw = uWind * ${a} * h * h + sin(uT * 7.0 + MM[3].x * 2.0 + h * 1.5) * uFlut * ${a} * 0.35 * h; dW.x += sw; dW.y -= sw * sw * 0.35 / max(h, 0.2); }`,
  cloth: (a) => `{ float h = max(0.0, MM[3].y - wp.y); float ang = clamp(uWind * ${a}, -1.25, 1.25); ang += sin(uT * 8.0 - h * 3.0 + MM[3].x * 4.0) * uFlut * 0.10 * h;
    dW.x += sin(ang) * h; dW.y += (1.0 - cos(ang)) * h; dW.z += sin(uT * 9.5 - h * 5.0 + wp.x * 2.6 + MM[3].x * 3.0) * uFlut * 0.13 * h; }`,
};
function vert(sway, amp, thick) {
  return `
mat4 MM = modelMatrix;
#ifdef USE_INSTANCING
MM = modelMatrix * instanceMatrix;
#endif
vec3 wp = (MM * vec4(transformed, 1.0)).xyz, dW = vec3(0.0);
vec3 wn = normalize(mat3(MM) * normal);
float cv = texture2D(uCover, vec2((wp.x + 11.0) / 22.0, 0.5)).r;
float upK = smoothstep(0.30, 0.80, wn.y);
${sway ? bend[sway](amp.toFixed(3)) : ''}
dW += vec3(0.0, 1.0, 0.0) * upK * smoothstep(0.35, 1.0, cv) * ${thick.toFixed(3)};
transformed += (transpose(mat3(MM)) * dW) / dot(MM[0].xyz, MM[0].xyz);
vWx = vec4(wp, wn.y);`;
}
const HASH = `
float wh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wn2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }`;
const SNOW = `
{
  vec2 cw = texture2D(uCover, vec2((vWx.x + 11.0) / 22.0, 0.5)).rg;
  if (FAR) cw = vec2(uMean, 0.0);
  diffuseColor.rgb *= 1.0 - 0.17 * cw.g;
  vec2 q = vWx.xz + vec2(vWx.y * 0.31, vWx.y * 0.77);
  if (FAR) q = vec2(vWx.x * 0.30, vWx.y * 0.55 + vWx.z);
  float fl = wn2(q * 2.3) * 0.62 + wn2(q * 9.0) * 0.38;
  float need = 1.0 - smoothstep(0.18, 0.62, vWx.w);              // steep places need more snow before any stays
  float s = smoothstep(0.0, 0.20, cw.r * 1.18 - need * 1.25 - fl * 0.86 * (1.0 - cw.r * 0.55));
  // snow is never flat white: blue in the hollows of its drifts, bright on their backs
  float dr = wn2(q * vec2(0.42, 0.95) + 5.0) * 0.65 + wn2(q * vec2(1.1, 2.4)) * 0.35;
  vec3 white = mix(vec3(0.46, 0.59, 0.87), vec3(0.72, 0.80, 0.93), smoothstep(0.25, 0.9, vWx.w) * (0.45 + 0.55 * smoothstep(0.34, 0.58, dr)));
  diffuseColor.rgb = mix(diffuseColor.rgb, white, s * SNOWK);
  AFTER
}`;
// opts: tint, sway ('plant' | 'cloth'), amp, thick (how deep snow lies), snow (0 = none sticks), extra: { key, head, frag }
export function wmat({ tint = 0xffffff, sway = null, amp = 0.05, thick = 0.07, snow = 1, vc = true, far = false, extra = null, side = T.FrontSide } = {}) {
  const m = toonUnique(tint, { vertexColors: vc, side });
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    prev(s);
    Object.assign(s.uniforms, U, extra?.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vert(sway, amp, thick * snow));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>' + HEAD + HASH + (extra?.head || ''))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (extra?.frag || '') + SNOW.replace('SNOWK', snow.toFixed(2)).replace('AFTER', extra?.after || '').replaceAll('FAR', String(far)));
  };
  m.customProgramCacheKey = () => `ll-weather-${far}-${sway}-${amp}-${thick}-${snow}-${extra?.key || ''}`;
  return m;
}
export function wink(th, { sway = null, amp = 0.05, thick = 0.07, snow = 1, extra = null } = {}) {
  const m = inkOutline(th, true, { key: `ll-wink-${sway}-${amp}-${thick}-${snow}-${extra?.key || ''}`, head: HEAD + (extra?.head || ''), pass: vert(sway, amp, thick * snow), cut: extra?.cut || '', uniforms: { ...U, ...(extra?.uniforms || {}) } });
  return m;
}
export function part(kind, layer = kind, opts = {}) {
  const src = scMesh(kind, layer, { ink: 0 });
  if (!src) return null;
  const m = new T.Mesh(src.geometry, wmat(opts));
  m.position.copy(src.position); m.quaternion.copy(src.quaternion); m.scale.copy(src.scale);
  m.castShadow = opts.cast !== false; m.receiveShadow = true;
  if (opts.ink !== 0) { const o = new T.Mesh(src.geometry, wink(opts.ink ?? 0.022, opts)); o.userData.outline = true; m.add(o); }
  return m;
}
export function whole(kind, layers, opts = {}) {
  const g = new T.Group();
  g.userData.parts = {};
  for (const [name, o] of Object.entries(layers)) { const m = part(kind, name === 'skin' ? kind : name, { ...opts, ...o }); if (m) { g.add(m); g.userData.parts[name] = m; } }
  return g;
}

// ---------- the shape of the hill ----------
const R = 26, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const dome = (x, z) => Math.sqrt(Math.max(1, R * R - x * x - z * z)) - R;
// { x, z, rx, rz, deep }: a level bed; deep > 0 = a hollow that holds water
export const BEDS = {
  house: { x: -4.5, z: -2.5, rx: 1.9, rz: 1.6, deep: 0 },
  puddle: { x: 0.0, z: 2.5, rx: 1.45, rz: 0.78, deep: 0.17 },
  puddle2: { x: -2.35, z: 3.75, rx: 0.95, rz: 0.46, deep: 0.12 },
  pond: { x: 4.05, z: 1.75, rx: 1.55, rz: 0.95, deep: 0.36 },
};
for (const b of Object.values(BEDS)) b.y = dome(b.x, b.z);
// (Level 3 keeps its row of things on dry grass, so the small puddle lies on the other side there)
export function layBeds(level) { const b = BEDS.puddle2; b.x = level === 2 ? 3.55 : -2.35; b.y = dome(b.x, b.z); }
export function hill(x, z) {
  let h = dome(x, z) + 0.05 * Math.sin(x * 0.9 + 1) * Math.cos(z * 0.8);
  for (const b of Object.values(BEDS)) {
    const d = Math.hypot((x - b.x) / b.rx, (z - b.z) / b.rz);
    if (d > 1.7) continue;
    h += (b.y - h) * (1 - sm(1.0, 1.7, d));
    if (b.deep) h -= b.deep * (1 - sm(0.15, 1.0, d)) - 0.035 * sm(0.8, 1.02, d) * (1 - sm(1.02, 1.35, d)); // a soft lip round the hollow
  }
  return h;
}
// the sledge run, from beside the washing post down to the bottom of the hill
export const SLIDE = [[0.12, -1.15], [0.62, 0.35], [1.6, 1.9], [2.05, 3.5]]; // her side of the sledge is always the right, on the way up too
