// Goodnight animals: the friends. An engine animal plus what this game asks of it:
//   makeFriend(kind, light)  -> f = { g, kind, awake, state, pool, ... }
//     f.eyes(k, lid)         the two eyes shining in the dark: k 0..1 how strongly, lid 1 = wide awake, 0.55 = drooping
//     f.sleep(on, atOnce)    every kind can sleep here, the bunny too (its pose lives in bunnySleep below)
//   castUpdate(dt, t, all)   blinks in the dark, keeps each friend's little light on it
import * as T from '../three.js';
import { onBeforeRender } from '../engine/stage.js';
import { makeAnimal, setFace } from '../engine/actors.js';
import { save, turn } from '../engine/creature.js';
import { night } from './night-light.js';

export const KIND = { bear: 'polarbear' };
export const SIZE = 0.6;
export const NAME = { penguin: 'penguin', fox: 'fox', bear: 'bear', seal: 'seal', bunny: 'bunny', owl: 'owl', hedgehog: 'hedgehog' };

const eyeGeo = new T.PlaneGeometry(2, 2); eyeGeo.userData.shared = true;
// one shining eye: a warm moon with a big dark pupil and a glint, cut off by the lid; a soft glow around it
function eyeMat() {
  return new T.ShaderMaterial({
    uniforms: { k: { value: 0 }, lid: { value: 1 }, open: { value: 1 }, side: { value: 1 }, look: { value: new T.Vector2() } },
    transparent: true, depthWrite: false, fog: false,
    vertexShader: 'varying vec2 u; void main() { u = position.xy * 1.9; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 u; uniform float k, lid, open, side; uniform vec2 look;
void main() {
  vec2 p = vec2(u.x, u.y / max(0.04, open));
  float w = fwidth(length(u)) * 1.4, d = length(p) - 1.0;
  float top = p.y - mix(-1.1, 1.15, lid) + 0.22 * p.x * side + 0.18 * p.x * p.x;      // the lid droops to the outside
  float shape = max(d, top), inside = smoothstep(w, -w, shape * min(1.0, open + 0.25));
  vec3 c = mix(vec3(1.0, 0.95, 0.62), vec3(1.0, 0.80, 0.38), smoothstep(0.2, 1.0, length(p)));
  vec2 q = p - look * 0.22 - vec2(0.0, -0.08);
  c = mix(c, vec3(0.13, 0.09, 0.20), smoothstep(0.62, 0.55, length(q)));
  c = mix(c, vec3(1.0), smoothstep(0.24, 0.17, length(q - vec2(-0.2, 0.26))));
  float halo = 0.42 * exp(-max(0.0, d) * 3.2) * (1.0 - inside) * (0.35 + 0.65 * open) * smoothstep(1.9, 1.2, length(u));
  gl_FragColor = vec4(mix(vec3(1.0, 0.82, 0.45), c, inside), max(inside, halo) * k);
}`,
  });
}

export function makeFriend(kind, awake = false) {
  const g = makeAnimal(KIND[kind] || kind), u = g.userData;
  g.scale.setScalar(SIZE); u.baseScale = SIZE; u.noAir = false;
  night(g);
  const f = { g, kind, awake, state: 'away', k: 0, lid: awake ? 1 : 0.58, blink: 0, nextBlink: 1 + Math.random() * 1.5, eyeM: [], pool: null };
  const F = u.face.userData;
  F.eyes.forEach((e, i) => {
    const m = eyeMat(), p = new T.Mesh(eyeGeo, m), r = Math.max(0.21, F.eyeR * 1.75) / (u.face.scale.x || 1);
    m.uniforms.side.value = i ? 1 : -1;
    p.position.copy(e.position); p.position.z += 0.1; p.position.x *= 1.15; p.scale.setScalar(r * 1.9); p.renderOrder = 5; p.visible = false;
    u.face.add(p); f.eyeM.push(p);
  });
  f.eyeY = u.face.getWorldPosition(new T.Vector3()).sub(g.position).y;
  if (!u.sleep) bunnySleep(g);
  return f;
}

// ---- the bunny's sleep: down on its tummy like the fox, ears laid along its back ----
const RAD = Math.PI / 180, _q = new T.Quaternion(), _e = new T.Euler(), _v = new T.Vector3();
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const POSE = { body: [84, 0, 0, 0, 0.2, -0.65], head: [-74, 12, 12, 0, -0.10, 0.02], armL: [-150, 0, 26, 0, 0.08, 0.1], armR: [-150, 0, -26, 0, 0.08, 0.1], legL: [-40, 0, -50], legR: [-40, 0, 50], earL1: [-62, 0, 16], earR1: [-62, 0, -16] };
const FLOOR = [0, 0.0, 0.03, 0.06, 0.08, 0.09, 0.09, 0.09, 0.09, 0.09, 0.09];
const sleepers = new Set();
function bunnySleep(g) {
  const u = g.userData;
  u.nap2 = { at: 0 }; u.asleep = false;
  u.sleep = (on = true, now = false) => { u.asleep = on; u.napping = on; if (now) u.nap2.at = on ? 1 : 0; setFace(u.face, on ? 'sleepy' : 'happy'); sleepers.add(g); return on ? 1.5 : 1; };
}
let lastT = 0;
export function castLayer() {   // a visual layer: put on after the engine's motion, taken off by it after the render
  return onBeforeRender((dt, t) => {
    const step = Math.min(0.05, Math.max(0, t - lastT)); lastT = t;
    for (const g of sleepers) {
      const u = g.userData, n = u.nap2, b = u.bones;
      n.at = Math.max(0, Math.min(1, n.at + (u.asleep ? step / 1.5 : -step)));
      if (!n.at) { if (!u.asleep) sleepers.delete(g); continue; }
      if (u.asleep && n.at > 0.55 && u.face.userData.emotion !== 'sleep') setFace(u.face, 'sleep');
      for (const [name, [x, y, z, dx = 0, dy = 0, dz = 0]] of Object.entries(POSE)) {
        const o = b[name]; if (!o) continue;
        const r = save(o), k = name === 'body' ? ss(0, 0.78, n.at) : name === 'head' ? ss(0.2, 1, n.at) : ss(0.05, 0.8, n.at);
        _q.setFromEuler(_e.set(x * RAD, y * RAD, z * RAD, 'YXZ')).multiply(r.q);
        o.quaternion.slerp(_q, k); o.position.lerp(_v.copy(r.p).add(_v2.set(dx, dy, dz)), k);
        if (name === 'body') {
          const i = Math.min(9, (n.at * 10) | 0), breath = Math.sin(t * 1.7) * ss(0.5, 1, n.at) * 0.022 + 0.03 * Math.max(0, 1 - (performance.now() / 1000 - (u.lastTap || -9)) / 0.7);
          o.position.y += FLOOR[i] + (FLOOR[i + 1] - FLOOR[i]) * (n.at * 10 - i) + 0.4 * Math.abs(breath);
          o.scale.lerp(_v.set(1, 1, 1), k); o.scale.z *= 1 + breath;
        }
      }
    }
  });
}
const _v2 = new T.Vector3();
export function castClear() { sleepers.clear(); }

const _a = new T.Vector3();
export function castUpdate(dt, t, all) {
  for (const f of all) {
    const u = f.g.userData, dark = f.k > 0.02;
    // in the dark only the two eyes show; as the light finds it, its own eyes take over
    for (let i = 0; i < 2; i++) { f.eyeM[i].visible = dark; u.face.userData.eyes[i].visible = f.k < 0.5; }
    if (dark) {
      f.nextBlink -= dt;
      if (f.nextBlink < 0) { f.nextBlink = f.awake ? 1.6 + Math.random() * 2 : 1.7 + Math.random() * 0.9; f.blink = 1; }
      f.blink = Math.max(0, f.blink - dt / (f.awake ? 0.24 : 0.55));
      const open = 1 - Math.sin(Math.min(1, f.blink) * Math.PI) ** 0.6;
      for (const p of f.eyeM) { const m = p.material.uniforms; m.k.value = f.k; m.open.value = open; m.lid.value = f.lid + 0.05 * Math.sin(t * 1.3); m.look.value.set(Math.sin(t * 0.7 + f.eyeY) * 0.6, 0.1); }
    }
    _a.copy(f.g.position);
    if (f.pool) f.pool.p.set(_a.x, _a.y + 1.15, _a.z + 0.85);
  }
}
