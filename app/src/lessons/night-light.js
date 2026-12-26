// Goodnight animals: the light. Everything in the game is drawn with a "night" twin of its own toon material, which adds
// a torch beam (a cone from the child's eye through her finger, so the pool is always exactly under it) and a few small
// pools (one lamp per home, one for each animal she has found). It is a handful of shader lines per material and no real
// lights, so it costs a tablet almost nothing.
//   night(root)                     give everything under root its night twin (call again after adding things)
//   nightMat(mat, { snow })         one material's twin; snow: glitter where the light falls
//   makeLight(root)                 -> { torch, pools, update(dt) }
//     torch.to(x, y)                the light is at this screen point now (same frame, no easing)
//     torch.jump(x, y)              a new touch somewhere else: the light opens there, the old pool melts away
//     pool({ p, r, col, k })        a small round light; set .want (0..1) and it eases there, or .k for at once
import * as T from '../three.js';
import { camera } from '../engine/stage.js';

const POOLS = 8;
const U = {
  uTorch: { value: new T.Vector4(0, 0, 0.12, 0) },     // where on the picture (tangents of the view angles), radius, strength
  uTorchB: { value: new T.Vector4(0, 0, 0.12, 0) },    // the pool she just left, melting
  uTorchC: { value: new T.Color(1.12, 0.82, 0.47) },
  uPool: { value: Array.from({ length: POOLS }, () => new T.Vector4(0, 0, 0, 1)) },   // view space, radius
  uPoolC: { value: Array.from({ length: POOLS }, () => new T.Vector3()) },
  uNow: { value: 0 },
};
const HEAD = `
uniform vec4 uTorch, uTorchB; uniform vec3 uTorchC; uniform vec4 uPool[${POOLS}]; uniform vec3 uPoolC[${POOLS}]; uniform float uNow;
float beamAt(vec2 q, vec4 b) { float d = length(q - b.xy) / b.z; return b.w * (1.0 - smoothstep(0.55, 1.0, d)) * (1.0 - 0.22 * d * d); }
`;
// how much light falls here: the torch comes from just above her eye, the pools from where they hang
const LIGHT = `
vec3 nightL = vec3(0.0);
{
  vec3 vp = -vViewPosition, nn = normalize(normal);
  vec2 q = vp.xy / -vp.z;
  float tk = max(beamAt(q, uTorch), beamAt(q, uTorchB));
  nightL += uTorchC * tk * (0.34 + 0.66 * smoothstep(-0.1, 0.95, dot(nn, normalize(vec3(0.6, 2.6, 0.0) - vp))));
  for (int i = 0; i < ${POOLS}; i++) {
    vec3 r = uPool[i].xyz - vp;
    float a = max(0.0, 1.0 - dot(r, r) / (uPool[i].w * uPool[i].w));
    nightL += uPoolC[i] * a * a * (0.45 + 0.55 * max(0.0, dot(nn, normalize(r))));
  }
}`;
const GLITTER = `
{ // snow crystals: they only catch the light where there is some
  vec2 c = floor(vPaint.xz * 9.0), f = fract(vPaint.xz * 9.0) - 0.5;
  float h = pHash(vec3(c, 3.0)), h2 = pHash(vec3(c, 8.0));
  float on = step(0.90, h) * smoothstep(0.16, 0.0, length(f - vec2(h2 - 0.5, fract(h * 91.0) - 0.5) * 0.6));
  outgoingLight += nightL * on * (0.45 + 0.55 * sin(h2 * 60.0 + uNow * 1.3 + dot(uTorch.xy, vec2(40.0, 31.0)))) * 0.5;
}`;
const twins = new Map(), made = new WeakSet();
export function nightMat(m, { snow = false } = {}) {
  if (made.has(m)) return m;
  const key = m.uuid + snow;
  if (twins.has(key)) return twins.get(key);
  const n = m.clone(), was = n.onBeforeCompile;
  n.userData = { shared: true };
  n.onBeforeCompile = (s, r) => {
    was(s, r);
    Object.assign(s.uniforms, U);
    // (the vinyl sheen is a daylight highlight: at night it would shine out of the dark caves)
    s.fragmentShader = s.fragmentShader.replace('dot(N, H)) * 0.075', 'dot(N, H)) * 0.012').replace('#include <common>', '#include <common>' + HEAD)
      .replace('#include <opaque_fragment>', `${LIGHT}\noutgoingLight += diffuseColor.rgb * nightL;${snow ? GLITTER : ''}\n#include <opaque_fragment>`);
  };
  n.customProgramCacheKey = () => 'll-night-4' + (snow ? 's' : '');
  made.add(n); twins.set(key, n);
  return n;
}
export function night(root) {
  root.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshToonMaterial) o.material = nightMat(o.material); });
  return root;
}

// The light itself, in the air: a soft shaft from below the picture to the pool, and a bloom around it. One quad.
function shaft() {
  const m = new T.ShaderMaterial({
    uniforms: { uTorch: U.uTorch, uTorchB: U.uTorchB, uTan: { value: new T.Vector2(1, 1) }, uNow: U.uNow },
    vertexShader: 'uniform vec2 uTan; varying vec2 q; void main() { q = position.xy * uTan; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 q; uniform vec4 uTorch, uTorchB; uniform vec2 uTan;
float glow(vec4 b) {
  float d = length(q - b.xy) / b.z;
  float bloom = 0.13 * exp(-d * d * 0.9);
  vec2 o = vec2(b.x * 0.35, -uTan.y * 1.25), ax = b.xy - o; float L = length(ax); ax /= L;
  float t = dot(q - o, ax) / L, w = abs(dot(q - o, vec2(-ax.y, ax.x))) / (b.z * (0.12 + 0.80 * t));
  float cone = (1.0 - smoothstep(0.25, 1.0, w)) * smoothstep(0.0, 0.5, t) * (1.0 - smoothstep(0.75, 1.0, t)) * 0.085;
  return (bloom + cone) * b.w;
}
void main() { float a = max(glow(uTorch), glow(uTorchB)); gl_FragColor = vec4(vec3(1.0, 0.82, 0.52) * a, 1.0); }`,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const s = new T.Mesh(g, m); s.frustumCulled = false; s.renderOrder = 999;
  return s;
}

export function makeLight(root) {
  const beam = shaft(); root.add(beam);
  const list = [], v = new T.Vector3();
  const torch = {
    x: innerWidth / 2, y: innerHeight / 2, on: 0, want: 0, open: 1, size: 0.40,
    to(x, y) { this.x = x; this.y = y; },
    jump(x, y) {
      const far = Math.hypot(x - this.x, y - this.y) > this.px() * 0.5;
      if (far && this.on > 0.1) { U.uTorchB.value.copy(U.uTorch.value); this.open = 0.72; }
      this.x = x; this.y = y; this.on = Math.max(this.on, 1);
    },
    px() { return this.size * innerHeight / 2; },        // the pool's radius on screen, in pixels
  };
  for (const p of U.uPoolC.value) p.set(0, 0, 0);
  U.uTorch.value.w = U.uTorchB.value.w = 0;
  return {
    torch,
    pool({ p = new T.Vector3(), r = 1.6, col = 0xffc070, k = 0 } = {}) {
      if (list.length >= POOLS) return list[POOLS - 1];
      const o = { p, r, col: new T.Color(col), k, want: k, i: list.length, speed: 3.5 };
      list.push(o); return o;
    },
    update(dt) {
      const ty = Math.tan(T.MathUtils.degToRad(camera.fov / 2)), tx = ty * camera.aspect;
      beam.material.uniforms.uTan.value.set(tx, ty);
      U.uNow.value += dt;
      torch.on += (torch.want - torch.on) * Math.min(1, dt * 6);
      torch.open += (1 - torch.open) * Math.min(1, dt * 14);
      U.uTorch.value.set((torch.x / innerWidth * 2 - 1) * tx, (1 - torch.y / innerHeight * 2) * ty, torch.size * ty * torch.open, torch.on);
      const B = U.uTorchB.value; if (B.w > 0) { B.w = Math.max(0, B.w - dt * 4.5); }
      for (const o of list) {
        o.k += (o.want - o.k) * Math.min(1, dt * o.speed);
        v.copy(o.p).applyMatrix4(camera.matrixWorldInverse);
        U.uPool.value[o.i].set(v.x, v.y, v.z, o.r);
        U.uPoolC.value[o.i].set(o.col.r, o.col.g, o.col.b).multiplyScalar(o.k * 1.5);
      }
    },
  };
}
