// The breathing bubble: hold it and it fills with air, let go and it sinks back. The game says whether her finger is on it;
// everything else (how full it is, its wobble, the dent under her fingertip, the ring of lights that fills up) is here.
//   b = makeBubble(); root.add(b.g); b.update(dt, t)
//   b.press(p) / b.moveTo(p) / b.release()      p = her finger in the world (on the bubble's own plane)
//   b.air 0..1, b.flow = how fast air goes in (+) or out (-) right now, -1..1
import * as T from '../three.js';
import { glow } from '../engine/scenery.js';

const REST = 0.8, FULL = 1.12, LIGHTS = 26, GULP = 0.3, LEAST = 0.1;      // (GULP: the little breath a quick tap gives; LEAST: what every press is worth, however hurried; a long hold is worth more)
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const HOME = new T.Vector3(1.95, 1.62, 1.5);

const VERT = `
uniform float uT, uWob, uDentK; uniform vec3 uDent; varying vec3 vN, vP;
void main() {
  vec3 n = normalize(position);
  float w = sin(n.x * 2.6 + uT * 2.1) * 0.5 + sin(n.y * 3.1 - uT * 1.7) * 0.35 + sin(n.z * 2.2 + n.x * 1.9 + uT * 1.3) * 0.35;
  float d = smoothstep(0.55, 1.0, dot(n, uDent));
  vec3 p = position * (1.0 + w * uWob) - uDent * d * uDentK;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * n); vP = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform float uT, uAir, uGlow; varying vec3 vN, vP;
void main() {
  vec3 N = normalize(vN), V = normalize(-vP);
  float nv = clamp(dot(N, V), 0.0, 1.0), f = pow(1.0 - nv, 2.0);
  float a = atan(N.y, N.x) + nv * 2.2 + uT * 0.35;
  vec3 pink = vec3(1.0, 0.52, 0.72), peach = vec3(1.0, 0.77, 0.52), mint = vec3(0.50, 0.90, 0.92), lilac = vec3(0.72, 0.62, 1.0);
  vec3 c = mix(mix(pink, peach, 0.5 + 0.5 * sin(a)), mix(mint, lilac, 0.5 + 0.5 * cos(a * 0.7 + 1.0)), 0.5 + 0.5 * sin(a * 1.6 + 2.0));
  c = mix(c, vec3(1.0, 0.98, 0.99), 0.22 * nv); float al = 0.72 - 0.16 * uAir + 0.28 * f;
  float edge = smoothstep(0.90, 0.985, 1.0 - nv);
  c = mix(c, vec3(0.80, 0.36, 0.55), edge * 0.7); al = max(al, edge * 0.95);
  float s1 = smoothstep(0.955, 0.975, dot(N, normalize(vec3(-0.42, 0.58, 0.70))));
  float s2 = smoothstep(0.988, 0.994, dot(N, normalize(vec3(-0.60, 0.28, 0.75))));
  float s3 = smoothstep(0.86, 0.97, dot(N, normalize(vec3(0.55, -0.62, 0.56)))) * 0.35;
  float s = max(max(s1, s2), s3);
  c = mix(c, vec3(1.0), s); al = max(al, s * 0.92);
  c += vec3(1.0, 0.85, 0.5) * uGlow * (0.10 + 0.45 * f); al = min(1.0, al + uGlow * 0.12);
  gl_FragColor = vec4(c, al);
  #include <colorspace_fragment>
}`;

export function makeBubble() {
  const g = new T.Group(); g.position.copy(HOME); g.visible = false;
  const mat = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uAir: { value: 0 }, uGlow: { value: 0 }, uWob: { value: 0.02 }, uDent: { value: new T.Vector3(0, 0, 1) }, uDentK: { value: 0 } } });
  const ball = new T.Mesh(new T.SphereGeometry(1, 48, 34), mat); ball.renderOrder = 60; ball.frustumCulled = false; g.add(ball);
  // the ring of little lights that shows how big a full breath is: they come on one after the other as it fills
  const ring = new T.InstancedMesh(new T.SphereGeometry(0.07, 10, 8), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }), LIGHTS);
  ring.renderOrder = 59; ring.frustumCulled = false; ring.position.copy(HOME);
  const halo = glow(0xffe2a0, 3.7, 0); halo.material.depthTest = false;      // (or the ground would cut it off in a line)
  halo.renderOrder = 58; halo.position.z = -0.4; g.add(halo);
  const M = new T.Matrix4(), OFF = new T.Color(0xffc4d8), ON = new T.Color(0xffb52e), C = new T.Color();
  const R = FULL + 0.12;
  const pos = new T.Vector3(), aim = new T.Vector3(), off = new T.Vector3(), dent = new T.Vector3(0, 0, 1), v = new T.Vector3();
  let held = false, own = false, here = 0, want = 0, sq = 0, sqv = 0, dentK = 0, gulp = 0, rate = 0, tDown = 0, full = 0, sway = 0, leave = null, floor = 0;
  const b = {
    g, ring, home: HOME, air: 0, flow: 0, peak: 0, held: false, brim: 0, given: 0,      // given = air let out so far (the game reads it)
    get radius() { return (REST + (FULL - REST) * Math.pow(b.air, 0.85)) * here; },
    get there() { return want > 0; },
    tease: 99,                                    // set to 0: it swells once under the hand that shows the move (nothing is breathed)
    show(on = true) { if (on && !want) { aim.copy(HOME); if (here < 0.05) g.position.set(HOME.x, HOME.y - 0.5, HOME.z); leave = null; } want = on ? 1 : 0; if (!on) { b.release(); leave = 0; } },
    // her finger comes down: on the bubble it is held exactly where she took it; anywhere else it just breathes with her
    press(p) {
      b.given = Math.max(b.given, floor); floor = b.given + LEAST; b.brim = 0;
      held = b.held = true; tDown = 0; b.tease = 99; b.peak = b.air; gulp = 0;
      own = p.distanceTo(g.position) < b.radius + 0.55;
      off.copy(g.position).sub(p); if (off.length() > b.radius) off.setLength(b.radius);
      sqv -= 2.4; b.air = Math.min(1, b.air + 0.03);
      b.moveTo(p);
    },
    moveTo(p) {
      if (!held) return;
      if (own) {
        aim.copy(p).add(off);
        // she may take it for a little walk; near the edges it grows heavy instead of leaving the screen or his face
        const lim = (q, lo, hi) => (q < lo ? lo - 0.35 * (1 - Math.exp((q - lo) / 0.6)) : q > hi ? hi + 0.35 * (1 - Math.exp((hi - q) / 0.6)) : q);
        aim.x = lim(aim.x, 1.45, 2.2); aim.y = lim(aim.y, 1.25, 2.1); aim.z = HOME.z;
        g.position.copy(aim);
      }
      dent.copy(p).sub(g.position); dent.z = Math.max(0.35, b.radius * 0.9); dent.normalize();
    },
    release() { if (!held) return; held = b.held = false; floor += Math.min(0.5, tDown * 0.12); aim.copy(HOME); sqv += 1.2; if (b.air < GULP && tDown < 0.6) gulp = GULP; b.peak = Math.max(b.peak, b.air, gulp); },
    update(dt, t) {
      const h = Math.min(dt, 1 / 30); tDown += dt;
      here += ((want ? 1 : 0) - here) * Math.min(1, dt * (want ? 9 : 5));
      g.visible = ring.visible = here > 0.02;
      const a0 = b.air;
      if (held || gulp) {
        // about three seconds to fill: quick at first so she sees it answer, slower near the top
        rate += ((1.34 - 0.92 * b.air) / 2.75 - rate) * Math.min(1, dt * 14);
        b.air = Math.min(gulp || 1, b.air + Math.max(0.1, rate) * dt);
        if (gulp && b.air >= gulp) gulp = 0;
        b.peak = Math.max(b.peak, b.air); if (held && b.air >= 1) b.brim += dt;      // (brim: how long she has held it full)
      } else if (b.air > 0) {
        const len = 0.75 + 2.1 * b.peak;            // a small breath leaves quickly, a big one takes its time
        rate += (-b.peak / len - rate) * Math.min(1, dt * 7);
        b.air = Math.max(0, b.air + Math.min(-0.03, rate) * dt);
      } else rate *= Math.max(0, 1 - dt * 8);
      const d = b.air - a0; if (d < 0) b.given -= d * (b.peak <= GULP + 0.02 ? 1.7 : 1);      // (little breaths count for more, so tapping gets there too)
      b.flow += (clamp((d / Math.max(dt, 1e-3)) * 2.4, -1, 1) - b.flow) * Math.min(1, dt * 10);
      full += ((b.air > 0.97 ? 1 : 0) - full) * Math.min(1, dt * 6);
      sqv += (-sq * 190 - sqv * 9) * h; sq += sqv * h;
      dentK += ((held && own ? 0.2 : 0) - dentK) * Math.min(1, dt * 16);
      // where it is: with her finger, else drifting home
      if (!held) { sway += dt; v.set(HOME.x + Math.sin(sway * 0.9) * 0.05, HOME.y + Math.sin(sway * 1.3) * 0.06, HOME.z); if (leave !== null) { leave += dt; v.y += leave * 1.4; } g.position.lerp(v, Math.min(1, dt * 4.5)); }
      b.tease += dt; const show = b.tease < 2.2 ? 0.3 * Math.sin(clamp((b.tease - 0.35) / 1.85) * Math.PI) * here : 0;
      const r = show + b.radius * (1 + (b.air < 0.02 && !held ? 0.035 * Math.sin(t * 2.6) : 0) + full * 0.012 * Math.sin(t * 9));
      ball.scale.set(r * (1 - sq * 0.55), r * (1 + sq), r * (1 - sq * 0.55));
      const u = mat.uniforms; u.uT.value = t; u.uAir.value = b.air; u.uGlow.value = full; u.uWob.value = 0.018 + 0.012 * Math.abs(b.flow); u.uDentK.value = dentK; u.uDent.value.copy(dent);
      halo.material.opacity = 0.5 * full * here;
      // the lights
      const lit = b.air * LIGHTS;
      for (let i = 0; i < LIGHTS; i++) {
        const a = Math.PI / 2 - (i / LIGHTS) * Math.PI * 2, k = clamp(lit - i), s = here * (0.8 + 0.75 * k + (k > 0 && k < 1 ? 0.5 : 0) + full * 0.25 * Math.sin(t * 8 + i));
        M.makeScale(s, s, s); M.setPosition(Math.cos(a) * R, Math.sin(a) * R, -0.1); ring.setMatrixAt(i, M); ring.setColorAt(i, C.copy(OFF).lerp(ON, k));
      }
      ring.position.copy(g.position); ring.instanceMatrix.needsUpdate = true; ring.instanceColor.needsUpdate = true;
    },
  };
  return b;
}
