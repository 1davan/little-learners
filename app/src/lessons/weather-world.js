// Weather maker: the little round world. Hill, house, washing, tree, flower, puddles, pond, kite, rainbow and sky, and
// how each answers the weather. The lesson writes wind / heat / rain into it; everything here follows from those.
import * as T from '../three.js';
import { scene, camera, onBeforeRender } from '../engine/stage.js';
import { makeCreature } from '../engine/creature.js';
import { setFace } from '../engine/faces.js';
import { U, cover, wmat, part, whole, hill, BEDS, SLIDE } from './weather-mat.js';
import { Rain, Snow, Trail, Gusts, Leaves, Rope } from './weather-fx.js';

// the house has a short chimney: a tall one reaches the clouds and looks like the pole they stand on
let roofG = null;
function shortChimney(h) {
  h.userData.parts.roof.traverse((o) => {
    if (!o.isMesh) return;
    if (!roofG) { roofG = o.geometry.clone(); const P = roofG.attributes.position; for (let i = 0; i < P.count; i++) if (P.getX(i) > 0.5 && P.getY(i) > 3.45) P.setY(i, P.getY(i) - 0.62); roofG.computeBoundingSphere(); }
    o.geometry = roofG;
  });
}
// the kite, hung from the middle of its sail, its tail free to swing: { g, tail }
export function makeKite() {
  const g = new T.Group(), tail = new T.Group(), body = whole('prop_word_kite', { skin: { ink: 0.02 }, spars: { ink: 0.014 } }, { thick: 0, snow: 0 }), t = whole('prop_word_kite', { tail: { ink: 0.012 }, bows: { ink: 0.014 } }, { thick: 0, snow: 0 });
  body.position.y = -2.15; tail.position.y = -0.9; t.position.y = -1.25; tail.add(t); g.add(body, tail); return { g, tail };
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new T.Vector3(x, y, z);
export const KITE_K = 0.6, KITE_UP = -0.3; // the kite she chooses: its size, and how far it leans back in her hand

// looks per level: the season of the hill (the sky belongs to the weather)
const LOOKS = [
  { grass: ['#8fce6c', '#a9de84', '#74b95c'], far: 0xa4d39a, tree: 0x6cc25a, leaves: [0x6cc25a, 0x8fd36a, 0xf2c14e], tuft: 0x7cc161 },
  { grass: ['#b5cf6a', '#cfe088', '#97b957'], far: 0xc9cf96, tree: 0xf09a3e, leaves: [0xf09a3e, 0xe36a45, 0xf6c550], tuft: 0xa2bf5a },
  { grass: ['#83cba0', '#a2dcb6', '#69b58c'], far: 0xa3d3c0, tree: 0xf59dbd, leaves: [0xf59dbd, 0xfbc4d6, 0xf07aa4], tuft: 0x6fbd92 },
];
// top, middle, bottom of the sky for each weather
const SKY = {
  fair: [0x63b9ee, 0xb9e3f8, 0xfdf4dc], rain: [0x6f8ab4, 0xa3b8d2, 0xdde6ec], snow: [0x93aedb, 0xc6d7ef, 0xf1f5fc],
  wind: [0x58bcd8, 0xb4e6e4, 0xf1f8e2], low: [0x8f9fe0, 0xffb9a0, 0xffe3ae], high: [0x3ea9f2, 0x96d8fb, 0xfff3c8],
};
const LIGHT = { // sun colour, sun strength, sky fill
  fair: [0xfff3de, 2.3, 1.35], rain: [0xe4ecfa, 1.75, 1.4], snow: [0xf4f7ff, 1.95, 1.35], wind: [0xfffaec, 2.25, 1.35], low: [0xffd0a4, 2.0, 1.25], high: [0xfff0c8, 2.65, 1.4],
};

export class World {
  constructor(lesson) {
    this.L = lesson; const root = this.root = lesson.root, look = this.look = LOOKS[lesson.level] || LOOKS[0];
    this.wind = 0; this.flut = 0; this.heat = 0; this.rain = 0; this.snowing = 0; this.mix = { rain: 0, snow: 0, wind: 0, low: 0, high: 0 };
    this.solids = [];
    cover.reset(0, 0); U.uWind.value = 0; U.uFlut.value = 0; U.uRain.value = 0;
    this.sky(); this.ground(look); this.buildings(look); this.waters(); this.flowers(); this.kites(); this.bow();
    this.rainFx = new Rain(root, (x, z) => this.top(x, z));
    this.snowFx = new Snow(root, (x, z) => this.top(x, z));
    this.trail = new Trail(root); this.gusts = new Gusts(root);
    this.leaves = new Leaves(root, look.leaves, 26);
    this.lights = scene.children.filter((o) => o.isLight);
    this.sunL = this.lights.find((o) => o.isDirectionalLight && o.castShadow) || this.lights.find((o) => o.isDirectionalLight);
    this.hemi = this.lights.find((o) => o.isHemisphereLight);
    scene.fog = new T.Fog(0xe8f2f8, 34, 95); scene.background = null; // (setSky puts both back for the next screen)
    lesson.offs.push(onBeforeRender((dt, t) => this.strings(dt, t)));
  }

  // ---------- sky ----------
  sky() {
    const c = () => ({ value: new T.Color() });
    this.skyU = { uA: c(), uB: c(), uC: c(), uSun: { value: new T.Vector3(0, 0, 0) }, uAsp: { value: 1.7 }, uT: U.uT, uDrift: { value: 0 }, uSoft: { value: 0.5 } };
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: this.skyU, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.999, 1.0); }',
      fragmentShader: `varying vec2 vP; uniform vec3 uA, uB, uC, uSun; uniform float uAsp, uT, uDrift, uSoft;
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float y = vP.y * 0.5 + 0.5;
  vec3 col = mix(uC, uB, smoothstep(0.22, 0.60, y)); col = mix(col, uA, smoothstep(0.50, 1.05, y));
  // long soft brush clouds, sliding with the wind
  vec2 q = vec2(vP.x * uAsp * 0.85 - uDrift, vP.y * 2.6);
  float cl = n2(q) * 0.6 + n2(q * 2.1 + 7.0) * 0.28 + n2(q * 4.3 + 3.0) * 0.12;
  col = mix(col, mix(uC, vec3(1.0), 0.55), smoothstep(0.50, 0.78, cl) * smoothstep(0.15, 0.45, y) * uSoft);
  // the sun warms the sky around it
  vec2 s = (vP - uSun.xy) * vec2(uAsp, 1.0); float r = length(s);
  col += vec3(1.0, 0.86, 0.55) * uSun.z * (0.13 * exp(-r * r * 1.4) + 0.05 * exp(-r * 0.9));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}` }));
    m.frustumCulled = false; m.renderOrder = -10; this.root.add(m);
    this.cA = SKYC();
  }

  // ---------- ground ----------
  ground(look) {
    const nx = 150, nz = 92, x0 = -15, x1 = 15, z0 = -13, z1 = 7.5, pos = new Float32Array((nx + 1) * (nz + 1) * 3), ix = [];
    for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k += 3) {
      const u = i / nx, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * (j / nz) ** 0.85;
      pos[k] = x; pos[k + 1] = hill(x, z); pos[k + 2] = z;
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; ix.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
    const C = look.grass.map((c) => { const k = new T.Color(c); return `vec3(${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)})`; });
    const beds = [BEDS.puddle, BEDS.puddle2, BEDS.pond].map((b) => `mud = min(mud, length((vWx.xz - vec2(${b.x.toFixed(2)}, ${b.z.toFixed(2)})) / vec2(${b.rx.toFixed(2)}, ${b.rz.toFixed(2)})));`).join('\n');
    const frag = `{
  vec2 p = vWx.xz; vec3 A = ${C[0]}, B = ${C[1]}, D = ${C[2]};
  float a = wn2(p * 0.55 + 3.0), b = wn2(p * vec2(1.7, 2.6) + a * 2.0);
  vec3 c = mix(A, B, smoothstep(0.42, 0.72, a)); c = mix(c, D, smoothstep(0.60, 0.80, b) * 0.55);
  float bl = wn2(p * vec2(17.0, 5.0)); c = mix(c, mix(D, B, step(0.5, a)), smoothstep(0.66, 0.84, bl) * 0.40);   // little brush blades
  float path = length((p - vec2(-3.6 + (p.y + 1.0) * 0.42, 0.0)) * vec2(1.0, 0.0)) + wn2(p * 2.2) * 0.22; path = smoothstep(0.62, 0.50, path) * smoothstep(-1.9, -1.4, p.y) * smoothstep(1.5, 0.4, p.y + wn2(p * 1.4) * 0.6);
  c = mix(c, vec3(0.80, 0.62, 0.40) * (0.93 + 0.12 * wn2(p * 6.0)), path * 0.85);
  float mud = 9.0; ${beds}
  mud += (wn2(p * 2.6) - 0.5) * 0.22;
  c = mix(c, vec3(0.52, 0.36, 0.22) * (0.86 + 0.24 * wn2(p * 3.4)), smoothstep(1.02, 0.86, mud));
  c = mix(c, D * 0.86, smoothstep(0.13, 0.0, abs(mud - 1.04)) * 0.55);
  diffuseColor.rgb = c; }`;
    // where the sledge runs: two soft grooves in the snow, drawn as far as it has slid
    const S = SLIDE, P = (j) => S[Math.max(0, Math.min(S.length - 1, j))], pts = [], N = 9;
    for (let n = 0; n <= N; n++) { const f = Math.min(0.9999, n / N) * (S.length - 1), i = f | 0, k = f - i, a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), q = [0, 1].map((o) => 0.5 * (2 * b[o] + (c[o] - a[o]) * k + (2 * a[o] - 5 * b[o] + 4 * c[o] - d[o]) * k * k + (3 * b[o] - a[o] - 3 * c[o] + d[o]) * k * k * k)); pts.push(new T.Vector2(q[0], q[1])); }
    this.track = { value: 0 }; this.trackA = { value: 1 };
    const after = `{ float td = 9.0; vec2 p = vWx.xz;
  for (int i = 0; i < ${N}; i++) { float u0 = float(i) / ${N}.0; if (u0 > uTrack) break; vec2 a = uTr[i], b = uTr[i + 1] - a; float u = clamp(dot(p - a, b) / dot(b, b), 0.0, min(1.0, (uTrack - u0) * ${N}.0)); td = min(td, length(p - a - b * u)); }
  float gr = smoothstep(0.085, 0.045, abs(td - 0.25)), lip = smoothstep(0.05, 0.02, abs(abs(td - 0.25) - 0.10));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.50, 0.80), gr * s * uTrackA); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.90, 0.94, 0.98), lip * s * uTrackA * 0.5); }`;
    const m = new T.Mesh(g, wmat({ vc: false, thick: 0.1, extra: { key: 'ground' + this.L.level, frag, after, head: `uniform vec2 uTr[${N + 1}]; uniform float uTrack, uTrackA;`, uniforms: { uTr: { value: pts }, uTrack: this.track, uTrackA: this.trackA } } }));
    m.receiveShadow = true; m.castShadow = false; this.root.add(m); this.groundM = m;
    // soft hills far behind, in the same grass and the same snow
    const hg = new T.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    for (const [x, y, z, sx, sy, col] of [[-14, -13, -24, 17, 14.2, look.far], [15, -13, -27, 19, 14.4, look.far], [1, -14, -34, 24, 15.6, look.far]]) {
      const h = new T.Mesh(hg, wmat({ vc: false, tint: col, thick: 0, far: true })); h.position.set(x, y, z); h.scale.set(sx, sy, 6); h.receiveShadow = false; this.root.add(h);
    }
    // grass tufts
    const bg = tuftGeo(), n = 120, im = new T.InstancedMesh(bg, wmat({ vc: true, tint: look.tuft, sway: 'plant', amp: 0.9, thick: 0.02, side: T.DoubleSide }), n), M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
    let seed = 11; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < n;) {
      const x = -8.5 + r() * 17, z = -4.5 + r() ** 0.7 * 10; let ok = true;
      for (const b of Object.values(BEDS)) if (Math.hypot((x - b.x) / b.rx, (z - b.z) / b.rz) < 1.18) ok = false;
      if (Math.abs(x + 3.4) < 0.9 && z > -2 && z < 1.2) ok = false;
      if (Math.hypot(x + 2.6, z - 1.5) < 0.5) ok = false;
      if (this.L.level === 2 && x < 0.1 && x > -5 && z > 2.8 && z < 4.3) ok = false; // (her things lie here)
      if (!ok) { if (r() < 0.02) i++; continue; }
      const s = 0.75 + r() * 0.6; im.setMatrixAt(i, M.compose(V(x, hill(x, z) - 0.02, z), q.setFromEuler(e.set(0, (r() - 0.5) * 0.9, 0)), V(s, s, s))); i++;
    }
    im.frustumCulled = false; im.castShadow = false; this.root.add(im);
  }

  // ---------- house, washing, tree ----------
  buildings(look) {
    const h = this.house = whole('prop_house', { skin: {}, roof: { thick: 0.16 }, trim: {}, glass: { thick: 0, snow: 0 }, flowers: {} }, { ink: 0.022, thick: 0.07 }); shortChimney(h);
    const hb = BEDS.house; h.scale.setScalar(0.82); h.position.set(hb.x, hb.y - 0.02, hb.z); h.rotation.y = 0.16; this.root.add(h);
    const tr = this.tree = new T.Group();
    tr.add(part('prop_scene_tree', 'prop_scene_tree', { sway: 'plant', amp: 0.012, ink: 0.025 }), part('prop_scene_tree', 'leaves', { tint: look.tree, sway: 'plant', amp: 0.02, thick: 0.15, ink: 0.03 }));
    if (this.L.level !== 2) tr.add(part('prop_scene_tree', 'apples', { sway: 'plant', amp: 0.02, thick: 0.03, ink: 0.02 }));
    tr.scale.setScalar(0.98); tr.position.set(4.85, hill(4.85, -2.3) - 0.04, -2.3); this.root.add(tr);
    // a line from the house wall to a post, with the washing on it
    const px = -0.55, pz = -1.9, post = part('prop_weather_post', 'prop_weather_post', { ink: 0.022 }); const pg = new T.Group(); pg.add(post); pg.scale.setScalar(0.86); pg.position.set(px, hill(px, pz), pz); this.root.add(pg);
    this.lineA = V(-3.22, hb.y + 1.92, -1.72); this.lineB = V(px, hill(px, pz) + 2.31 * 0.86, pz + 0.18 * 0.86);
    this.line = new Rope(this.root, 0.02, 0xfff7ea, 16); this.line.set(this.lineA, this.lineB, 0.13);
    this.washing = [['prop_weather_washing', 0.24], ['sock', 0.47], ['shorts', 0.72]].map(([layer, u]) => {
      const w = part('prop_weather_washing', layer, { sway: 'cloth', amp: 0.95, ink: 0.018, thick: 0.02, side: T.DoubleSide }), s = 1.0;
      // (the layer keeps its own origin: the point on the line it hangs from)
      const g = new T.Group(); g.add(w); g.scale.setScalar(s);
      const a = this.lineA, b = this.lineB; g.position.set(lerp(a.x, b.x, u), lerp(a.y, b.y, u) - 0.13 * 4 * u * (1 - u), lerp(a.z, b.z, u)); this.root.add(g);
      return g;
    });
    this.dry = 1;
    // what the drops land on (besides the ground)
    const hy = hb.y;
    this.solids.push((x, z) => { const u = Math.abs(x - hb.x), w = 1.5; return u < w && z > hb.z - 1.15 && z < hb.z + 1.35 ? hy + 3.02 - (u / w) * 1.35 : -9; });
    this.solids.push((x, z) => { const t = this.tree.position, d = 1 - ((x - t.x) / 1.35) ** 2 - ((z - t.z) / 1.0) ** 2; return d > 0 ? t.y + 1.9 + 1.4 * Math.sqrt(d) : -9; });
  }
  top(x, z) {
    let y = hill(x, z);
    for (const w of this.pools) if (w.level > w.floor && Math.hypot((x - w.b.x) / w.b.rx, (z - w.b.z) / w.b.rz) < 0.95) y = Math.max(y, w.b.y + w.level);
    for (const s of this.solids) y = Math.max(y, s(x, z));
    return y;
  }

  // ---------- puddles and pond: real hollows, a level that rises and falls in them ----------
  waters() {
    this.pools = [];
    for (const name of ['puddle', 'puddle2', 'pond']) {
      const b = BEDS[name], rings = 12, seg = 44, pos = [0, 0, 0], fl = [hill(b.x, b.z) - b.y], ix = [];
      for (let r = 1; r <= rings; r++) for (let s = 0; s < seg; s++) {
        const a = (s / seg) * Math.PI * 2, k = (r / rings) ** 0.9 * 1.12, x = Math.cos(a) * b.rx * k, z = Math.sin(a) * b.rz * k;
        pos.push(x, 0, z); fl.push(hill(b.x + x, b.z + z) - b.y);
        const i = 1 + (r - 1) * seg + s, j = 1 + (r - 1) * seg + ((s + 1) % seg);
        if (r === 1) ix.push(0, j, i); else ix.push(i, i - seg, j, j, i - seg, j - seg);
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aF', new T.Float32BufferAttribute(fl, 1)); g.setIndex(ix);
      const u = { uL: { value: -1 }, uRain: U.uRain, uT: U.uT, uSkyC: U.uSkyC, uCover: U.uCover, uStir: { value: 0 }, uDeep: { value: b.deep } };
      const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: T.DoubleSide,
        vertexShader: 'attribute float aF; varying float vF; varying vec3 vW; void main() { vF = aF; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying float vF; varying vec3 vW; uniform float uL, uRain, uT, uStir, uDeep; uniform vec3 uSkyC; uniform sampler2D uCover;
float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
float rings(vec2 p, float sp) { vec2 c = floor(p), f = fract(p) - 0.5; float h = h1(c), t = fract(uT * sp + h * 7.0), k = floor(uT * sp + h * 7.0); vec2 o = vec2(h1(c + k * 1.7), h1(c + k * 2.3 + 9.0)) * 0.5 - 0.25; float d = length(f - o); return smoothstep(0.05, 0.0, abs(d - t * 0.34)) * (1.0 - t) * step(h1(c + k), 0.75); }
void main() {
  float d = uL - vF; float a = smoothstep(0.0, 0.008, d); if (a <= 0.001) discard;
  float k = clamp(d / uDeep, 0.0, 1.0);
  vec3 deep = mix(vec3(0.16, 0.46, 0.72), uSkyC * vec3(0.55, 0.72, 0.86), 0.35), shal = mix(vec3(0.55, 0.80, 0.90), uSkyC, 0.45);
  vec3 c = mix(shal, deep, smoothstep(0.05, 0.75, k));
  vec2 q = vW.xz * vec2(1.0, 2.1);
  float s = n1(q * 1.5 + vec2(uT * 0.22, uT * 0.09)) - n1(q * 2.4 - vec2(uT * 0.16, 0.0));
  c = mix(c, vec3(1.0), smoothstep(0.30, 0.40, s) * 0.42);                               // slow bright licks of sky
  float rg = max(rings(q * 1.3, 1.5), rings(q * 1.7 + 4.0, 1.8)) * uRain; rg = max(rg, rings(q * 0.9 + 2.0, 1.1) * uStir);
  c = mix(c, vec3(1.0), rg * 0.75);
  c = mix(vec3(0.93, 0.98, 1.0), c, smoothstep(0.004, 0.030, d));                          // a bright rim at the shore
  float ice = smoothstep(0.35, 0.8, texture2D(uCover, vec2((vW.x + 11.0) / 22.0, 0.5)).r);
  vec3 fro = mix(vec3(0.80, 0.91, 0.98), vec3(0.97, 0.99, 1.0), smoothstep(0.42, 0.62, n1(q * 1.1)));
  c = mix(c, fro, ice);
  gl_FragColor = vec4(c, a * mix(0.93, 1.0, ice));
  #include <colorspace_fragment>
}` }));
      m.position.set(b.x, b.y - 1, b.z); m.renderOrder = 1; this.root.add(m);
      const floor = hill(b.x, b.z) - b.y;
      this.pools.push({ name, b, m, u, floor, full: 0, level: floor - 0.02, want: 0, stir: 0 });
    }
    [this.puddle, this.puddle2, this.pond] = this.pools;
  }

  // ---------- the thirsty flower ----------
  flowers() {
    const f = this.flower = makeCreature('prop_weather_flower'); f.position.set(-2.6, hill(-2.6, 1.5) - 0.02, 1.5); this.root.add(f);
    this.grow = 0; this.growV = 0; this.growAt = 0; this.sad = 0; f.userData.still = true;
    const B = f.userData.bones; f.updateMatrixWorld(true);
    this.petals = Object.keys(B).filter((n) => /^petal/.test(n)).map((n) => { const b = B[n], a = Math.PI / 2 + (+n.slice(5) / 9) * Math.PI * 2; return { b, q0: b.quaternion.clone(), ax: new T.Vector3(-Math.sin(a), Math.cos(a), 0), a }; });
    this.leafB = ['leafL', 'leafR'].map((n, i) => ({ b: B[n], q0: B[n].quaternion.clone(), s: i ? -1 : 1 }));
    for (const n of ['stem1', 'stem2', 'stem3', 'head']) B[n].userData.q1 = B[n].quaternion.clone();
    this.poseFlower(0, 0);
    this.solids.push((x, z) => (this.grow > 0.4 && Math.hypot(x - f.position.x, (z - 1.6) * 1.5) < 0.6 * this.grow ? f.position.y + 1.85 * this.grow : -9));
  }
  poseFlower(dt, t) {
    const f = this.flower, B = f.userData.bones, g = this.grow, q = this._q || (this._q = new T.Quaternion()), ax = this._ax || (this._ax = new T.Vector3(0, 0, 1));
    const w = this.flowerW = (this.flowerW || 0) + ((this.wind * 0.55 + Math.sin(t * 6) * this.flut * 0.10) - (this.flowerW || 0)) * Math.min(1, dt * 7);
    const droop = (1 - g) * 1.0 + this.sad * 0.35, breath = Math.sin(t * 1.3) * 0.02, nod = this.nodK ? Math.sin(this.nodK * Math.PI * 4) * 0.22 * (1 - this.nodK) : 0;
    const s = 0.62 + 0.40 * g; f.scale.setScalar(s * (1 + (this.pulse || 0)));
    const turn = (n, z, x = 0) => { B[n].quaternion.copy(B[n].userData.q1).premultiply(q.setFromAxisAngle(ax.set(0, 0, 1), z)); if (x) B[n].quaternion.premultiply(q.setFromAxisAngle(ax.set(1, 0, 0), x)); };
    turn('stem1', -droop * 0.16 - w * 0.25 + breath, 0); turn('stem2', -droop * 0.34 - w * 0.35); turn('stem3', -droop * 0.52 - w * 0.35, droop * 0.25);
    turn('head', droop * 0.62 + w * 0.55 + nod, droop * 0.12 - w * 0);
    const open = smooth(0.35, 0.95, g), fold = 1.18 * (1 - open);
    for (const p of this.petals) p.b.quaternion.copy(p.q0).premultiply(q.setFromAxisAngle(p.ax, -(fold + Math.sin(t * 1.7 + p.a * 2) * 0.03 + Math.max(0, w * Math.cos(p.a)) * 0.3)));
    for (const l of this.leafB) l.b.quaternion.copy(l.q0).premultiply(q.setFromAxisAngle(ax.set(0, 0, 1), l.s * (droop * 0.55 + Math.sin(t * 1.5 + l.s) * 0.03) + w * 0.2));
    const e = g > 0.8 ? 'joy' : g > 0.35 ? 'happy' : 'sad';
    const face = f.userData.face, want = this.flowerMood || e; if (this.fE !== want) { this.fE = want; setFace(face, want); }
  }

  // ---------- kite and rainbow ----------
  kites() {
    const { g: k, tail } = makeKite(); this.kite = k; this.kTail = tail; k.scale.setScalar(0.86); this.root.add(k); this.kNew = 0;
    // kFly, kTop: its own patch of sky, kept clear of the weather friends (set each round by the lesson)
    const rx = this.L.level === 2 ? 5.75 : 2.95, rz = this.L.level === 2 ? -0.5 : 0.1; this.kRest = V(rx, hill(rx, rz) + (this.L.level === 2 ? 0.52 : 0.42), rz); // (Level 3: it lies by the tree, well away from the things to choose from)
    this.kTop = 3.7; this.kX = this.kFly = 3.0; this.kUp = 0; this.kUpV = 0; this.kHold = 0; this.kP = this.kRest.clone(); this.kV = V(0, 0, 0); this.kDir = 1;
    this.string = new Rope(this.root, 0.013, 0xfffaf0, 20); this.string.m.visible = false; this.holder = null; this._h = V(0, 0, 0); this._k = V(0, 0, 0);
    this.kite.position.copy(this.kRest);
  }
  strings(dt, t) {
    this.L.P?.holdBrolly();
    const out = this.L.P?.act === 'kite' || this.kUp > 0.2; this.reel = clamp((this.reel || 0) + (out ? dt / 0.35 : -dt / 0.6), 0, 1);
    this.string.m.visible = !!this.holder && this.kite.visible && this.reel > 0;
    if (!this.string.m.visible) return;
    this.holder.updateWorldMatrix(true, false); this.holder.getWorldPosition(this._h);
    this._k.set(0, 0.12, 0.05).applyMatrix4(this.kite.matrixWorld);
    if (this.reel < 1) this._h.lerpVectors(this._k, this._h, this.reel); // the string winds in once the kite is down
    this.string.set(this._h, this._k, (0.10 + 0.55 * (1 - this.kUp)) * this.reel, Math.sin(t * 1.3) * 0.08);
  }
  bow() {
    const src = part('prop_scene_rainbow', 'prop_scene_rainbow', { ink: 0, snow: 0, thick: 0, cast: false, extra: { key: 'bow', uniforms: { uRv: (this.rv = { value: 0 }), uRa: (this.ra = { value: 1 }) }, head: 'uniform float uRv, uRa;', frag: '{ float an = atan(vPaint.y, -vPaint.x) / 3.14159; if (an > uRv + 0.02 * sin(vPaint.x * 60.0) * 0.2) discard; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.18); }' } });
    const g = this.rainbow = new T.Group(); g.add(src); g.scale.set(10.2, 7.5, 1); g.position.set(-0.3, -1.4, -9.5); g.visible = false; this.root.add(g); this.bowWant = 0;
  }
  showRainbow() { this.bowWant = 1; }

  // ---------- every frame ----------
  gust(dx) { this.wind = clamp(this.wind + dx * 0.17, -1.45, 1.45); }
  // rained(sec): that much rain reached the ground this frame at x; the hollow nearest to it gets the most
  water(amount, x) {
    for (const p of this.pools) { const near = Math.exp(-(((x - p.b.x) / 3.2) ** 2)); p.want = Math.min(1, p.want + amount * (0.55 + 0.6 * near) * (p.name === 'pond' && this.pondSlow ? 0.7 : 1)); }
    cover.dab('wet', x, amount * 1.6, 1.8);
    if (this.mean('snow') > 0.05) for (let i = 0; i < cover.snow.length; i++) cover.snow[i] = Math.max(0, cover.snow[i] - amount * 1.1);
  }
  mean(k) { return cover.mean(k); }
  // the sun is up: things dry and snow melts, faster the higher it is
  shine(h, dt) {
    dt *= this.dryK ?? 1; const k = Math.max(0, h - 0.36) / 0.64; // (resting low, it warms nothing)
    if (k <= 0) return;
    for (const p of this.pools) p.want = Math.max(p.name === 'pond' && !this.pondDries ? 0.45 : 0, p.want - dt * k * 0.32);
    const S = cover.snow, W = cover.wet; for (let i = 0; i < S.length; i++) { S[i] = Math.max(0, S[i] - dt * k * 0.36 * (0.8 + 0.4 * Math.sin(i * 1.3) ** 2)); W[i] = Math.max(0, W[i] - dt * k * 0.45); }
  }
  update(dt, t) {
    U.uT.value = t; this.wind *= Math.exp(-dt / 1.05); if (Math.abs(this.wind) < 0.004) this.wind = 0;
    const aw = Math.abs(this.wind);
    U.uWind.value += (this.wind - U.uWind.value) * Math.min(1, dt * 9);
    this.flut += (Math.min(1, aw * 1.25) - this.flut) * Math.min(1, dt * 6); U.uFlut.value = this.flut + 0.05;
    // snow evens itself out, a little at a time (a thick place slides to its neighbours)
    const S = cover.snow, W = cover.wet; for (let i = 1, p = S[0]; i < S.length - 1; i++) { const c = S[i]; S[i] = c + (p + S[i + 1] - 2 * c) * Math.min(0.24, dt * 13); p = c; W[i] = Math.max(0, W[i] - dt * 0.012); }
    S[0] = S[1]; S[S.length - 1] = S[S.length - 2];
    cover.upload(); U.uMean.value = cover.mean('snow');
    U.uRain.value += (Math.min(1, this.rain) - U.uRain.value) * Math.min(1, dt * 5);
    for (const p of this.pools) {
      p.full += (p.want - p.full) * Math.min(1, dt * 2.6);
      p.level = lerp(p.floor - 0.012, -0.03, p.full ** 0.8); p.m.position.y = p.b.y + p.level; p.m.visible = p.full > 0.005;
      p.stir *= Math.exp(-dt * 1.6); p.u.uL.value = p.level + Math.sin(t * 2.1) * 0.002; p.u.uStir.value = Math.min(1, p.stir);
    }
    // the flower
    this.growV += ((this.growAt - this.grow) * 26 - this.growV * 7.5) * dt; this.grow = clamp(this.grow + this.growV * dt, 0, 1.06);
    if (this.nodK) { this.nodK += dt / 0.8; if (this.nodK >= 1) this.nodK = 0; }
    this.pulse = (this.pulse || 0) * Math.exp(-dt * 7);
    this.poseFlower(dt, t);
    this.fly(dt, t);
    this.rainFx.update(dt, null); this.snowFx.update(dt, (x) => cover.dab('snow', x, 0.03, 0.85));
    this.trail.update(dt); this.gusts.update(dt); this.leaves.update(dt, t);
    // rainbow draws itself across, once
    this.rv.value += clamp((this.bowWant ? 1.02 : -0.02) - this.rv.value, -dt * 0.9, dt * 0.62); this.rainbow.visible = this.rv.value > 0.001;
    this.weatherSky(dt);
  }
  // the kite: lifted by the wind (kHold keeps it up while someone flies it), always at the end of its string
  fly(dt, t) {
    const want = Math.max(this.kHold, this.kLoose ? 0 : smooth(0.12, 0.6, Math.abs(this.wind)));
    this.kUpV += ((want - this.kUp) * 15 - this.kUpV * 6.4) * dt; this.kUp = clamp(this.kUp + this.kUpV * dt, 0, 1.04);
    if (Math.abs(this.wind) > 0.15) this.kDir += (Math.sign(this.wind) - this.kDir) * Math.min(1, dt * 2.2);
    const u = this.kUp, e = smooth(0, 1, u), S = this.kSky || (this.kSky = V(0, 0, 0)), b = this.kBase || this.kRest;
    if (this.kHome && this.kBase) { this.kBase.lerp(this.kRest, Math.min(1, dt * 1.5)); } // (it came from the row of things; from now on it lives by the tree)
    this.kX += (this.kFly - this.kX) * Math.min(1, dt * 1.6);
    this.kY = (this.kY ?? this.kTop) + (this.kTop - (this.kY ?? this.kTop)) * Math.min(1, dt * 1.6);
    S.set(this.kX + this.kDir * 0.24 + Math.sin(t * 0.9) * 0.18 * u, this.kY + Math.sin(t * 1.35) * 0.13 * u, -0.9);
    const p = this.kite.position; p.lerpVectors(b, S, e); p.x = lerp(b.x, S.x, Math.sin(e * Math.PI / 2)); // (out to the side first, then up: round the wind, not behind it)
    // lying back against the grass at rest, face to the wind when up
    const w = U.uWind.value; this.kite.rotation.set(lerp(-1.18, -0.10, e), 0, lerp(0.10, -this.kDir * 0.30 + Math.sin(t * 2.2) * 0.07 * (1 + this.flut) - w * 0.16, e));
    this.kTail.rotation.z += (lerp(0.06, this.kDir * 0.35 + w * 0.55 + Math.sin(t * 3.1) * 0.18, e) - this.kTail.rotation.z) * Math.min(1, dt * 5); this.kTail.rotation.x = lerp(this.L.level === 2 ? 0.10 : 0.30, 0, e);
    if (this.kNew > 0) { this.kNew = Math.max(0, this.kNew - dt / 0.45); const n = this.kNew * this.kNew * (3 - 2 * this.kNew); this.kite.scale.setScalar(lerp(0.86, KITE_K, n)); this.kite.rotation.x = lerp(this.kite.rotation.x, KITE_UP, n); this.kite.rotation.z *= 1 - n; } // straight out of her hand
  }
  weatherSky(dt) {
    const M = this.mix, h = this.heat, W = { rain: Math.min(1, this.rain * 1.3), snow: Math.min(1, this.snowing * 1.3 + this.mean('snow') * 0.35), wind: Math.min(1, Math.abs(this.wind) * 0.9), low: this.sunOut ? (1 - smooth(0.12, 0.62, h)) * (this.calm ?? 1) * (1 - 0.9 * Math.min(1, this.rain * 1.3)) * (1 - 0.7 * U.uMean.value) : 0, high: this.sunOut ? smooth(0.35, 0.95, h) : 0 };
    for (const k in M) M[k] += (W[k] - M[k]) * Math.min(1, dt * (k === 'low' || k === 'high' ? 6 : W[k] > M[k] ? 2.6 : 0.7));
    const C = this.cA, L = this.lA || (this.lA = { c: new T.Color(), s: 2.3, h: 1.35, k: new T.Color() });
    for (let i = 0; i < 3; i++) { C.now[i].copy(C.fair[i]); for (const k of ['wind', 'snow', 'rain', 'low', 'high']) C.now[i].lerp(C[k][i], M[k] * (k === 'low' ? 0.85 : k === 'high' ? 0.9 : 1)); }
    L.c.setHex(LIGHT.fair[0]); L.s = LIGHT.fair[1]; L.h = LIGHT.fair[2];
    for (const k of ['wind', 'snow', 'rain', 'low', 'high']) { L.c.lerp(L.k.setHex(LIGHT[k][0]), M[k]); L.s = lerp(L.s, LIGHT[k][1], M[k]); L.h = lerp(L.h, LIGHT[k][2], M[k]); }
    if (this.sunL) { this.sunL.color.copy(L.c); this.sunL.intensity = L.s; } if (this.hemi) this.hemi.intensity = L.h;
    const s = this.skyU; s.uA.value.copy(C.now[0]); s.uB.value.copy(C.now[1]); s.uC.value.copy(C.now[2]); U.uSkyC.value.copy(C.now[1]); scene.fog.color.copy(C.now[2]);
    s.uAsp.value = camera.aspect; s.uDrift.value += (this.wind * 0.45 + 0.012) * dt; s.uSoft.value = 0.42 + 0.3 * M.rain + 0.2 * M.snow - 0.25 * M.high;
  }
  sunAt(ndc, k) { this.skyU.uSun.value.set(ndc.x, ndc.y, k); }
}
function SKYC() { const o = { now: [new T.Color(), new T.Color(), new T.Color()] }; for (const k in SKY) o[k] = SKY[k].map((c) => new T.Color(c)); return o; }
function tuftGeo() {
  const pos = [], col = [], ix = [];
  for (let b = 0; b < 5; b++) {
    const x = (b - 2) * 0.055, a = (b - 2) * 0.26, h = [0.2, 0.28, 0.34, 0.27, 0.19][b], w = 0.03, z = (b % 2) * 0.03, o = pos.length / 3;
    for (let i = 0; i <= 3; i++) { const u = i / 3, cx = x + Math.sin(a) * h * u * (0.6 + 0.6 * u), y = Math.cos(a) * h * u, ww = w * (1 - u) ** 0.6; pos.push(cx - ww, y, z, cx + ww, y, z); const k = 0.80 + 0.32 * u; col.push(k, k, k, k, k, k); }
    for (let i = 0; i < 3; i++) { const p = o + i * 2; ix.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(ix);
  const n = new Float32Array(pos.length); for (let i = 0; i < n.length; i += 3) { n[i + 1] = 0.8; n[i + 2] = 0.6; } g.setAttribute('normal', new T.BufferAttribute(n, 3));
  return g;
}
