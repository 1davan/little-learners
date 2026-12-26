// The painted parts of the worlds: grounds, paths, hills, the sea, ponds and rugs. Each is one mesh with a small
// shader that lays the colours down like gouache: big soft washes, a few brush strokes, edges that wander.
// Colours given here are the colours you see (the ground only takes the sun's shadow from the lights, not their
// brightness, so a sunny lawn never burns out to neon and the characters stay the brightest thing in the frame).
import * as T from '../three.js';
import { toonUnique } from './toon.js';

const NOISE = `
varying vec3 vW;
float wHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y);
}
float wFbm(vec2 p) { return wNoise(p) * 0.65 + wNoise(p * 2.1 + 7.3) * 0.35; }
`;
// where the water's resting edge runs (shared by the sea and the wet sand under it)
const SHORE = `float shoreZ(float x) { return -6.15 + sin(x * 0.21 + 0.6) * 0.32 + (wNoise(vec2(x * 0.33, 4.0)) - 0.5) * 0.7; }`;

const col = (hex) => ({ value: new T.Color(hex) });
const num = (v) => ({ value: v });

// adds the world position and a colour written by GLSL `body` (sets vec3 c, may lower float a) to a material
function painted(m, key, uniforms, body, { lit = false, head = '' } = {}) {
  const prev = m.onBeforeCompile;
  const decl = Object.entries(uniforms).map(([k, u]) => `uniform ${u.value.isColor ? 'vec3' : u.value.isVector2 ? 'vec2' : u.value.isTexture ? 'sampler2D' : 'float'} ${k};`).join('\n');
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;\nvarying vec3 vWN;\nvarying vec2 vP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * normal); vP = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}varying vec3 vWN;\nvarying vec2 vP;\n${decl}\n${head}`)
      // how much of the sun is blocked here: this pixel's light against the same surface in full sun
      .replace('#include <aomap_fragment>', !lit ? '#include <aomap_fragment>' : `#include <aomap_fragment>
float shadeAmt = 0.0;
#if NUM_DIR_LIGHTS > 0 && NUM_HEMI_LIGHTS > 0
{
  vec3 e = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * 3.14159;
  float sunL = directionalLights[0].color.g * 0.98;
  float full = sunL + hemisphereLights[0].skyColor.g;
  #if NUM_DIR_LIGHTS > 1
  full += directionalLights[1].color.g * 0.8;
  #endif
  shadeAmt = clamp((full - e.g) / (0.6 * sunL), 0.0, 1.0);
}
#endif`)
      .replace('#include <opaque_fragment>', `{
  vec3 c = vec3(1.0); float a = 1.0;
  ${body}
  ${lit ? 'c *= mix(vec3(1.0), uShadow, smoothstep(0.12, 0.9, shadeAmt));' : ''}
  outgoingLight = c; diffuseColor.a = a;
}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'world-' + key;
  return m;
}
const unlit = (o = {}) => new T.MeshBasicMaterial({ color: 0xffffff, ...o });
const plane = (w, d) => { const g = new T.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); return g; };

// ---------- grounds ----------
const WASH = `
  vec2 w = vW.xz;
  float big = wFbm(w * vec2(0.075, 0.11) + 3.1);
  float mid = wNoise(w * vec2(0.38, 0.62) + big * 2.0 + 11.0);
  c = mix(uBase, uLight, smoothstep(0.47, 0.76, big));
  c = mix(c, uShade, (1.0 - smoothstep(0.24, 0.47, big)) * 0.8);
  // a few long, soft brush strokes
  float br = wNoise(w * vec2(0.8, 3.4) + mid * 2.0);
  c = mix(c, uLight, smoothstep(0.62, 0.85, br) * 0.22);
  c = mix(c, uShade, smoothstep(0.62, 0.85, 1.0 - br) * 0.18);
  c *= 0.985 + 0.03 * mid;
  // the light pools where the play is; the corners rest a little deeper
  vec2 q = (w - vec2(0.0, 0.5)) / vec2(15.0, 9.0);
  c *= mix(0.985, 1.025, exp(-dot(q, q)));
`;
const FAR = 'c = mix(c, uFar, 1.0 - smoothstep(-21.0, -7.0, vW.z));';
const GROUND = {
  grass: `${WASH} ${FAR}`,
  // wind ripples in patches, and the damp band the waves have left
  sand: `${WASH}
  float rp = sin(w.y * 5.2 + wNoise(w * vec2(0.5, 0.9)) * 7.0);
  c = mix(c, uShade, smoothstep(0.45, 1.0, rp) * 0.3 * smoothstep(0.45, 0.7, wNoise(w * 0.22 + 31.0)));
  #ifdef WET
  float wet = smoothstep(1.5, 0.3, w.y - shoreZ(w.x) + (mid - 0.5) * 0.5);
  c = mix(c, uFar, wet * 0.85);
  #else
  ${FAR}
  #endif`,
  snow: `${WASH}
  float dr = wNoise(w * vec2(0.16, 0.5) + 40.0);
  c = mix(c, uShade, smoothstep(0.55, 0.8, dr) * 0.45);
  ${FAR}`,
};
// The round floor every world stands on (top at y 0).
export function paintGround(kind, { base, light, shade, far, shadow = 0xb9b6cf, wet = false }) {
  const m = painted(toonUnique(0xffffff), 'ground-' + kind + wet,
    { uBase: col(base), uLight: col(light), uShade: col(shade), uFar: col(far), uShadow: col(shadow) },
    GROUND[kind], { lit: true, head: (wet ? '#define WET\n' : '') + SHORE });
  const f = new T.Mesh(new T.CylinderGeometry(40, 40, 1, 48), m);
  f.position.y = -0.5;
  f.receiveShadow = true;
  return f;
}
// A soft-edged patch laid on the ground: a dirt path (long) or a sandpit (round). w x d is the size of the solid part.
export function paintPatch(kind, w, d, { base, light, shade, edge, shadow = 0xb9b6cf }) {
  const round = kind === 'pit';
  const m = painted(toonUnique(0xffffff, { transparent: true, depthWrite: false }), 'patch-' + kind,
    { uBase: col(base), uLight: col(light), uShade: col(shade), uFar: col(edge), uShadow: col(shadow), uSize: { value: new T.Vector2(w / 2, d / 2) } },
    `${WASH}
  vec2 lp = (vP - 0.5) * 2.0 * (uSize + 1.0);
  float wob = (wNoise(w * 0.75 + 5.0) - 0.5) * 0.7 + (wNoise(w * 2.6) - 0.5) * 0.22;
  ${round ? 'float dEdge = (1.0 - length(lp / uSize)) * min(uSize.x, uSize.y) + wob * 0.5;'
    : `float dEdge = uSize.y - abs(lp.y) + wob;
  // two worn wheel tracks
  float rut = abs(abs(lp.y + wob * 0.3) - uSize.y * 0.42);
  c = mix(c, uShade, (1.0 - smoothstep(0.06, 0.34, rut)) * 0.55);`}
  c = mix(uFar, c, smoothstep(0.02, 0.5, dEdge));
  a = smoothstep(-0.05, 0.1, dEdge);`, { lit: true });
  const p = new T.Mesh(plane(w + 2, d + 2), m);
  p.receiveShadow = true;
  p.renderOrder = -3;
  p.userData.noPoke = true;
  return p;
}
// A floor or rug drawn from a canvas texture, in its true colours, catching the sun's shadow. scale: texture repeats per unit.
export function paintedCloth(tex, { scale = 0, shadow = 0xb7a8b8 } = {}) {
  return painted(toonUnique(0xffffff), 'cloth' + (scale > 0), { uTex: { value: tex }, uScale: num(scale), uShadow: col(shadow) },
    `${scale > 0 ? 'c = texture2D(uTex, vW.xz * uScale).rgb;' : 'c = texture2D(uTex, vP).rgb;'}
  vec2 q = (vW.xz - vec2(0.0, 0.5)) / vec2(15.0, 9.0);
  c *= mix(0.97, 1.03, exp(-dot(q, q)));`, { lit: true });
}

// ---------- hills ----------
// One rolling ridge across the whole view: hills = [[x, width, height]...], feet at z, rising over `depth` to the
// crest. fade 0..1 = how far it has sunk into the air. rows: ploughed / planted stripes following the slope.
// userData.at(x, s) → a point on it (s 0 foot .. 1 crest), for planting things on the slope.
export function paintHills({ z, depth = 9, hills, base, light, shade, haze, fade = 0, rows = 0, low = 0.5, detail = 1 }) {
  const H = (x) => { let h = low; for (const [hx, hw, hh] of hills) h += hh * Math.exp(-(((x - hx) / hw) ** 2)); return h; };
  const at = (x, s) => {
    const k = Math.min(s, 1), up = Math.sin(k * Math.PI * 0.5) ** 0.85, over = Math.max(0, s - 1);
    return [x, -0.35 + (H(x) + 0.35) * (up - over * over * 1.6), z - s * depth + Math.sin(x * 0.23 + z) * 0.8 * (1 - k)];
  };
  const NX = Math.round(150 * detail), NS = Math.round(18 * detail), X = 78, pos = [], uv = [], idx = [];
  for (let i = 0; i <= NX; i++) for (let j = 0; j <= NS; j++) {
    const s = (j / NS) * 1.5;
    pos.push(...at(-X + (2 * X * i) / NX, s)); uv.push(i / NX, s);
    if (i < NX && j < NS) { const a = i * (NS + 1) + j, b = a + NS + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = painted(unlit({ fog: false }), 'hills', { uBase: col(base), uLight: col(light), uShade: col(shade), uHaze: col(haze), uFade: num(fade), uRows: num(rows) }, `
  vec3 N = normalize(vWN);
  float big = wFbm(vW.xz * vec2(0.07, 0.12) + uFade * 20.0);
  float up = clamp(vP.y, 0.0, 1.0);
  float sun = clamp(dot(N, normalize(vec3(0.45, 0.8, 0.5))), 0.0, 1.0);
  c = mix(uShade, uBase, smoothstep(0.35, 0.82, sun + (big - 0.5) * 0.35));
  c = mix(c, uLight, smoothstep(0.74, 1.0, sun + (big - 0.5) * 0.4) * 0.85);
  if (uRows > 0.0) c = mix(c, uShade, smoothstep(0.25, 0.75, sin(vP.y * 34.0 + sin(vW.x * 0.12) * 5.0) * 0.5 + 0.5) * uRows);
  c = mix(c, uLight, smoothstep(0.9, 1.0, up) * 0.55);         // the sun catching the crest
  c = mix(c, uHaze, (1.0 - smoothstep(0.0, 0.55, up)) * 0.3 * (1.0 - uFade)); // mist gathers in the valley
  c = mix(c, uHaze, uFade);`);
  const mesh = new T.Mesh(g, m);
  mesh.userData.noPoke = true;
  mesh.userData.at = at;
  return mesh;
}

// ---------- water ----------
const LAPS = 'float swash = sin(uT * 0.62 + vW.x * 0.11) * 0.34 + sin(uT * 0.41 + vW.x * 0.27 + 1.7) * 0.14;';
// The sea, from the shoreline to the horizon (surface at y 0.1). Waves breathe up the sand and slide back; two
// scalloped foam lines ride them. glint: colour of the path of light under the sun or moon; `light` is that object
// (the path follows it, and goes out when a game hides it).
export function paintSea({ shallow, mid, deep, horizon, foam = 0xffffff, glint = null }) {
  const u = { uT: num(0), uShallow: col(shallow), uMid: col(mid), uDeep: col(deep), uHaze: col(horizon), uFoam: col(foam),
    uGlint: col(glint ?? 0xffffff), uGlintK: num(0), uSun: { value: new T.Vector2(0, -48) } };
  const m = painted(unlit({ transparent: true, depthWrite: false, fog: false }), 'sea', u, `
  ${LAPS}
  float d = shoreZ(vW.x) + swash - vW.z;                          // how far out to sea
  float scal = (wNoise(vec2(vW.x * 1.15, uT * 0.12)) - 0.5) * 0.55 + abs(sin(vW.x * 0.62 + wNoise(vec2(vW.x * 0.3, 9.0)) * 5.0)) * 0.2;
  float e = d + scal;
  c = mix(uShallow, uMid, smoothstep(0.6, 6.5, d + (wNoise(vW.xz * vec2(0.16, 0.4)) - 0.5) * 4.0));
  c = mix(c, uDeep, smoothstep(6.0, 21.0, d + (wNoise(vW.xz * vec2(0.09, 0.3) + 20.0) - 0.5) * 7.0));
  // slow swell: long strokes of lighter and darker water that drift toward the beach
  float far = smoothstep(4.0, 34.0, d);
  float sw = wNoise(vec2(vW.x * mix(0.34, 0.10, far) + sin(uT * 0.12) * 0.7, vW.z * mix(1.7, 0.55, far) - uT * 0.32));
  c = mix(c, uShallow, smoothstep(0.64, 0.8, sw) * mix(0.42, 0.16, far));
  c = mix(c, uDeep, smoothstep(0.66, 0.85, 1.0 - sw) * 0.22);
  // the path of light
  vec2 toCam = cameraPosition.xz - uSun;
  float px = uSun.x + toCam.x * (vW.z - uSun.y) / max(1.0, toCam.y);
  float wide = mix(3.1, 1.5, far);
  float path = exp(-pow((vW.x - px) / wide, 2.0)) * smoothstep(1.5, 6.0, d);
  float gl = smoothstep(0.5 - path * 0.12, 0.86, wNoise(vec2(vW.x * mix(0.9, 0.4, far), vW.z * mix(3.0, 1.1, far) - uT * 0.55)));
  c = mix(c, uGlint, clamp(path * uGlintK * (0.16 + gl * 0.7), 0.0, 1.0));
  c = mix(c, uHaze, smoothstep(15.0, 40.0, d) * 0.75);
  // foam: the leading edge, and a lacier line behind it
  float lead = smoothstep(0.0, 0.08, e) * (1.0 - smoothstep(0.3, 0.75, e + (wNoise(vec2(vW.x * 3.0, uT * 0.3)) - 0.5) * 0.3));
  float lace = (1.0 - smoothstep(0.14, 0.34, abs(e - 1.75 + swash * 0.6))) * smoothstep(0.42, 0.6, wNoise(vec2(vW.x * 0.8 + 3.0, uT * 0.1)));
  c = mix(c, uFoam, max(lead * 0.95, lace * 0.6));
  a = smoothstep(0.0, 0.07, e) * mix(0.72, 1.0, smoothstep(0.1, 1.8, e));
  a = max(a, lead);`, { head: SHORE });
  const sea = new T.Mesh(plane(130, 42), m);
  sea.position.set(0, 0.1, -25);
  sea.renderOrder = -2;
  sea.userData.noPoke = true;
  sea.userData.tick = (t, light) => {
    u.uT.value = t;
    const on = glint != null && light && light.visible;
    u.uGlintK.value = on ? 1 : 0;
    if (on) u.uSun.value.set(light.position.x, light.position.z);
  };
  return sea;
}
// A pond, puddle or sheet of ice, w x d across, lying at its own y. bank = the colour of its soft edge.
export function paintPool(w, d, { shallow, deep, bank, shine = 0xffffff, ice = false }) {
  const u = { uT: num(0), uShallow: col(shallow), uDeep: col(deep), uHaze: col(bank), uFoam: col(shine), uSize: { value: new T.Vector2(w / 2, d / 2) } };
  const m = painted(unlit({ transparent: true, depthWrite: false }), 'pool' + ice, u, `
  vec2 lp = (vP - 0.5) * 2.0;
  float ang = atan(lp.y, lp.x);
  float r = length(lp) + sin(ang * 3.0 + vW.x) * 0.035 + sin(ang * 5.0 + 1.3) * 0.02;
  float inside = (0.93 - r);
  c = mix(uShallow, uDeep, smoothstep(0.02, 0.5, inside + (lp.y) * 0.1));
  ${ice ? `
  float st = wNoise(vec2((vW.x + vW.z * 0.9) * 1.5, (vW.x - vW.z) * 0.22));
  c = mix(c, uFoam, smoothstep(0.62, 0.72, st) * 0.65);` : `
  float sw = wNoise(vec2(vW.x * 0.8 + sin(uT * 0.3) * 0.5, vW.z * 3.2 - uT * 0.35));
  c = mix(c, uFoam, smoothstep(0.66, 0.8, sw) * 0.4);
  float rg = fract(uT * 0.22);
  float rr = length(lp - vec2(0.12, 0.08));
  c = mix(c, uFoam, (1.0 - smoothstep(0.0, 0.03, abs(rr - rg * 0.6))) * (1.0 - rg) * 0.55);`}
  c = mix(uHaze, c, smoothstep(0.0, 0.07, inside));
  a = smoothstep(-0.07, -0.02, inside);`);
  const p = new T.Mesh(plane(w, d), m);
  p.renderOrder = -2;
  p.userData.noPoke = true;
  p.userData.tick = (t) => { u.uT.value = t; };
  return p;
}
