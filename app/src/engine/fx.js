// Reward effects: 3D confetti, hint halos, DOM sparkles and the "ghost hand" demo.
import * as T from '../three.js';
import { scene, onFrame, project, camera } from './stage.js';
import { glyph } from './art.js';

const MAX = 420;
// little paper pieces with rounded corners
const confGeo = (() => {
  const w = 0.11, h = 0.075, r = 0.045, p = new T.Shape();
  p.moveTo(-w + r, -h); p.lineTo(w - r, -h); p.quadraticCurveTo(w, -h, w, -h + r); p.lineTo(w, h - r); p.quadraticCurveTo(w, h, w - r, h);
  p.lineTo(-w + r, h); p.quadraticCurveTo(-w, h, -w, h - r); p.lineTo(-w, -h + r); p.quadraticCurveTo(-w, -h, -w + r, -h);
  return new T.ShapeGeometry(p, 3);
})();
const confMat = new T.MeshBasicMaterial({ side: T.DoubleSide });
const im = new T.InstancedMesh(confGeo, confMat, MAX);
im.frustumCulled = false;
im.instanceMatrix.setUsage(T.DynamicDrawUsage);
const COLS = [0xff5a5a, 0x4a90ff, 0xffd23f, 0x5fd068, 0xff8fc0, 0xa77bff, 0xff9f3f].map((c) => new T.Color(c));
const parts = [];
const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _s = new T.Vector3(), zero = new T.Matrix4().makeScale(0, 0, 0);
for (let i = 0; i < MAX; i++) {
  parts.push({ alive: false, p: new T.Vector3(), v: new T.Vector3(), r: new T.Vector3(), w: new T.Vector3(), life: 0, age: 0, k: 0.75 + (i % 5) * 0.12 });
  im.setMatrixAt(i, zero);
  im.setColorAt(i, COLS[i % COLS.length]);
}
scene.add(im);
let cursor = 0;

function spawn(p, v, life) {
  const q = parts[cursor];
  cursor = (cursor + 1) % MAX;
  q.alive = true; q.p.copy(p); q.v.copy(v); q.life = life; q.age = 0;
  q.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
  q.w.set(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5);
}

onFrame((dt) => {
  for (let i = 0; i < MAX; i++) {
    const q = parts[i];
    if (!q.alive) continue;
    q.life -= dt; q.age += dt;
    if (q.life <= 0) { q.alive = false; im.setMatrixAt(i, zero); continue; }
    q.v.y -= 7 * dt;
    q.v.multiplyScalar(1 - 1.6 * dt);
    if (q.v.y < -2.2) q.v.y = -2.2; // flutter
    q.v.x += Math.sin(q.life * 7 + i) * dt * 2;
    q.p.addScaledVector(q.v, dt);
    q.r.addScaledVector(q.w, dt);
    const sc = q.k * Math.min(1, q.life * 2, 0.2 + q.age * 6); // unfolds, then melts away
    _q.setFromEuler(_e.set(q.r.x, q.r.y, q.r.z));
    _m.compose(q.p, _q, _s.set(sc, sc, sc));
    im.setMatrixAt(i, _m);
  }
  im.instanceMatrix.needsUpdate = true;
});

// The halo: soft warm light BEHIND the thing to touch. It is drawn after the scenery but before the target, so the
// target (and its face) stays perfectly clear and only its edge glows. Someone standing (origin at the feet) gets a
// pool of light on the ground under them. An empty marker has nothing to stand in front of the light, so it gets a
// soft open ring instead. The plane is 2.8 units wide: at scale r the light peaks near radius r.
const haloGeo = new T.PlaneGeometry(2.8, 2.8);
const haloTexs = {};
function haloTex(open) {
  if (haloTexs[open]) return haloTexs[open];
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const r = Math.hypot(x - S / 2 + 0.5, y - S / 2 + 0.5) / (S / 2) * 1.4; // 1 = the asked-for radius
    const out = Math.max(0, Math.min(1, (1.34 - r) / 0.72)), fall = out * out * (3 - 2 * out);
    const warm = Math.max(0, Math.min(1, (r - 0.7) / 0.6)), i = (y * S + x) * 4; // cream at the heart, honey at the rim
    img.data[i] = 255; img.data[i + 1] = 247 - 45 * warm; img.data[i + 2] = 190 - 120 * warm;
    img.data[i + 3] = 255 * (open ? 0.85 * Math.exp(-(((r - 0.95) / 0.14) ** 2)) : fall);
  }
  g.putImageData(img, 0, 0);
  const t = haloTexs[open] = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.userData.shared = true;
  return t;
}
const HALO_AT = 0.5, TARGET_AT = 0.6; // draw order: scenery 0, light, target

const hands = new Set();
const halos = new Set(); // every live halo, so a closing game can never leave one behind
function ripple(x, y) {
  const r = document.createElement('div');
  r.className = 'tap-ripple';
  r.style.left = x + 'px'; r.style.top = y + 'px';
  document.getElementById('fx').appendChild(r);
  setTimeout(() => r.remove(), 600);
}

// The demo hand: a chunky cartoon glove in the app's ink style Its fingertip is at the top centre-left.
export const HAND_SVG = '<svg viewBox="0 0 100 124" width="100%" height="100%" aria-hidden="true">'
  + '<g stroke="#2a2440" stroke-width="5.5" stroke-linejoin="round" stroke-linecap="round">'
  + '<rect x="24" y="96" width="56" height="24" rx="9" fill="#ffd23f"/>'
  + '<path d="M38 60 V14 a10 10 0 0 1 20 0 V54 l2 -2 a9 9 0 0 1 14 3 a9 9 0 0 1 13 6 V82 a18 18 0 0 1 -18 18 H40 a18 18 0 0 1 -18 -18 V70 a9 9 0 0 1 16 -10 Z" fill="#fff"/>'
  + '</g>'
  + '<g stroke="#2a2440" stroke-width="3.5" stroke-linecap="round" fill="none" opacity=".55">'
  + '<path d="M60 56 V66"/><path d="M74 60 V68"/></g>'
  + '<ellipse cx="44" cy="20" rx="3" ry="6" fill="#fff" opacity=".9"/>'
  + '<ellipse cx="34" cy="86" rx="5" ry="3.5" fill="#ff9db0" opacity=".55"/>'
  + '</svg>';

export const fx = {
  // A floating symbol (♪, ♥, a number…) that pops up at a world position, hangs a moment, then drifts off.
  // Symbols and emoji are drawn (art.js), so they look the same on every computer; words and numbers are type.
  float(pos, text = '♪', { color = '#ff5a5a', size = 7 } = {}) {
    const c = project(pos);
    const el = document.createElement('div');
    el.className = 'float-note';
    const art = glyph(text);
    if (art) { el.classList.add('art'); el.innerHTML = art; } else el.textContent = text;
    el.style.left = c.x + 'px'; el.style.top = c.y + 'px';
    el.style.color = color; el.style.fontSize = size + 'vmin';
    el.style.setProperty('--dx', (Math.random() * 6 - 3).toFixed(1) + 'vmin');
    document.getElementById('fx').appendChild(el);
    setTimeout(() => el.remove(), 1250);
  },
  // A short, tidy pop of confetti from a world point: a compact fountain that settles within ~1.6 s.
  confetti(pos, n = 36) {
    const v = new T.Vector3();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1.8 + Math.random() * 3;
      v.set(Math.cos(a) * sp, 3.5 + Math.random() * 4, Math.sin(a) * sp * 0.4 + 1);
      spawn(pos, v, 1.0 + Math.random() * 0.7);
    }
  },
  // The finale: a light shower across the whole picture, whatever the camera is looking at (so the pieces are always
  // the same small size on screen, never a big flake in front of what she made).
  rain(n = 120) {
    const p = new T.Vector3(), v = new T.Vector3(), tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
    for (let i = 0; i < n; i++) {
      const d = 15 + Math.random() * 6, h = tan * d;
      p.set((Math.random() * 2 - 1) * h * camera.aspect, h * (1.03 + Math.random() * 1.1), -d);
      camera.localToWorld(p);
      v.set(Math.random() - 0.5, -1.6 - Math.random(), 0);
      spawn(p, v, 3.2 + Math.random() * 1.6);
    }
  },
  // Sweep every paper piece away (a screen change: the party stays in the place it belongs to).
  clearConfetti() { for (const q of parts) q.life = Math.min(q.life, 0); },

  // Soft warm light behind (or under) an object, gently breathing around its origin. Returns a stop function.
  // opts.opacity scales its strength (default 0.7: a gentle glow, not a spotlight).
  halo(obj, r = 1.2, opts = {}) {
    const strength = Math.min(1, (opts.opacity ?? 0.7) * 1.2);
    const lifted = [];
    obj.traverse((o) => { if (o.isMesh && o.renderOrder === 0 && !o.material?.transparent) { o.renderOrder = TARGET_AT; lifted.push(o); } });
    // (custom blending on a "solid" material keeps it in the same pass as the target, so draw order decides;
    // blendSrcAlpha keeps the canvas itself opaque)
    const m = new T.Mesh(haloGeo, new T.MeshBasicMaterial({ map: haloTex(!lifted.length), transparent: false, blending: T.CustomBlending, blendSrcAlpha: T.OneFactor, opacity: 0, depthWrite: false, fog: false }));
    m.renderOrder = HALO_AT;
    scene.add(m);
    let standing = false;
    if (lifted.length) {
      const box = new T.Box3().setFromObject(obj), h = box.max.y - box.min.y;
      standing = h > r * 0.8 && obj.getWorldPosition(new T.Vector3()).y - box.min.y < h * 0.12;
    }
    const wp = new T.Vector3(), was = obj.getWorldPosition(new T.Vector3()), eye = new T.Vector3();
    let age = 0, busy = 0;
    const off = onFrame((dt) => {
      age += dt;
      obj.getWorldPosition(wp);
      // once it is on the move (she has it, or it is flying off) the light has done its job: dim, so it can't wash over others
      const speed = wp.distanceTo(was) / Math.max(dt, 0.001) / r;
      busy += ((speed > 0.9 ? 1 : 0) - busy) * Math.min(1, dt * (speed > 0.9 ? 14 : 3));
      was.copy(wp);
      // nudged toward the camera (same size on screen), so the floor under the target doesn't slice through the light
      eye.copy(camera.position).sub(wp);
      const d = eye.length() || 1, fwd = Math.min(Math.max(r * 2, d * 0.35), d * 0.45);
      m.position.copy(wp).addScaledVector(eye, fwd / d);
      m.quaternion.copy(camera.quaternion);
      const come = Math.min(1, age / 0.45), e = 1 - (1 - come) ** 3, breath = Math.sin(age * 3.2 - 1.2);
      const k = r * (0.78 + 0.22 * e) * (1 + breath * 0.045) * (1 - fwd / d);
      m.scale.set(standing ? k * 1.2 : k, standing ? k * 0.5 : k, k);
      m.material.opacity = strength * e * (0.84 + breath * 0.16) * (1 - 0.92 * busy);
    });
    const stop = () => {
      if (!halos.has(stop)) return;
      halos.delete(stop); off(); scene.remove(m); m.material.dispose();
      for (const o of lifted) if (o.renderOrder === TARGET_AT) o.renderOrder = 0;
    };
    halos.add(stop);
    return stop;
  },
  clearHalos() { for (const h of [...halos]) h(); },

  sparkle(x, y) {
    const el = document.createElement('div');
    el.className = 'sparkle';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    for (let i = 0; i < 6; i++) {
      const d = document.createElement('i');
      d.style.setProperty('--a', i * 60 + 'deg');
      el.appendChild(d);
    }
    document.getElementById('fx').appendChild(el);
    setTimeout(() => el.remove(), 600);
  },

  // A friendly hand that demonstrates a tap (to = null) or a drag from one world point to another.
  ghostHand(from3, to3 = null) {
    return fx.ghostPath(to3 ? [from3, to3] : [from3], { mode: to3 ? 'drag' : 'tap' });
  },

  /**
   * Ghost-hand demo along world points. Modes:
   *  tap  – presses twice on the first point
   *  drag – presses on the first point and glides through the rest
   *  rub  – glides to the last point, then scrubs back and forth there
   *  scan – hops over each point, pressing once on each (shows "choose one" without revealing the answer)
   * Returns a stop function. The hand is DOM-only, so it never completes a task.
   */
  ghostPath(points3, { mode = 'tap', maxDur = 2.4 } = {}) {
    // Key frames hold the 3-D point (by index) and are projected to the screen EVERY frame, so a demo that
    // starts during a camera glide still lands exactly on its target. (pts = projection now, for timing only.)
    const pts = points3.map((p) => project(p));
    const F = [];
    const K = (pi, press, dur, dx = 0, dy = 0) => F.push({ pi, dx, dy, press, dur });
    const n = pts.length, a = pts[0];
    F.push({ pi: 0, dx: 30, dy: 60, press: 0, dur: 0 });
    K(0, 0, 0.35);
    if (mode === 'tap') { for (let i = 0; i < 2; i++) { K(0, 1, 0.22); K(0, 0, 0.3); } }
    else if (mode === 'drag' || mode === 'rub') {
      K(0, 1, 0.3);
      for (let j = 1; j < n; j++) K(j, 1, Math.min(1.3, Math.max(0.6, Math.hypot(pts[j].x - a.x, pts[j].y - a.y) / 350)));
      if (mode === 'rub') for (let i = 0; i < 4; i++) { K(n - 1, 1, 0.16, 45, -12); K(n - 1, 1, 0.16, -45, 12); }
      K(n - 1, 1, 0.25); K(n - 1, 0, 0.3);
    } else if (mode === 'scan') {
      for (let j = 0; j < n; j++) { K(j, 0, 0.45); K(j, 1, 0.18); K(j, 0, 0.2); }
    }
    K(n - 1, 0, 0.35);
    const at = (f) => { const q = project(points3[f.pi]); return { x: q.x + f.dx, y: q.y + f.dy }; };
    // the whole demo always fits in maxDur seconds
    const want = F.reduce((s, f) => s + f.dur, 0);
    if (want > maxDur) for (const f of F) f.dur *= maxDur / want;
    const el = document.createElement('div');
    el.className = 'ghost-hand';
    el.innerHTML = HAND_SVG;
    const fxRoot = document.getElementById('fx');
    fxRoot.appendChild(el);
    const total = F.reduce((s, f) => s + f.dur, 0);
    const t0 = performance.now();
    let lastDot = 0, stopped = false;
    const stop = () => { stopped = true; el.remove(); hands.delete(stop); };
    hands.add(stop);
    const ease = (m) => (m < 0.5 ? 2 * m * m : 1 - (-2 * m + 2) ** 2 / 2);
    const step = (now) => {
      if (stopped) return;
      const t = (now - t0) / 1000;
      let acc = 0, i = 1;
      while (i < F.length && acc + F[i].dur < t) { acc += F[i].dur; i++; }
      if (i >= F.length) { stop(); return; }
      const A = F[i - 1], B = F[i];
      const m = B.dur ? ease(Math.min(1, (t - acc) / B.dur)) : 1;
      const pa = at(A), pb = at(B);
      const x = pa.x + (pb.x - pa.x) * m, y = pa.y + (pb.y - pa.y) * m;
      const press = B.press && (A.press || m > 0.5);
      el.style.transform = `translate(${x}px, ${y}px) scale(${press ? 0.86 : 1})`;
      el.style.opacity = t < 0.2 ? t * 5 : t > total - 0.3 ? Math.max(0, (total - t) / 0.3) : 1;
      // (no dotted trail: the hand itself shows the move)
      if (press && !A.press && m > 0.5 && !el.dataset.pressed) { el.dataset.pressed = 1; ripple(x, y); }
      if (!press) delete el.dataset.pressed;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    return stop;
  },
  clearHands() { for (const s of [...hands]) s(); },
};
