// One renderer, one scene, one camera for the whole app lifetime.
import * as T from '../three.js';
import { updateTweens } from './tween.js';
import { theme } from './theme.js';
import { TABLET } from './toon.js';

const canvas = document.getElementById('c');
export const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

// One soft sun shadow: it grounds every character and toy. The first thing to go on a slow machine (autoQuality).
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;

export const scene = new T.Scene();
export const camera = new T.PerspectiveCamera(40, 1, 0.1, 300);
export const CAM_HOME = { pos: new T.Vector3(0, 3.6, 16), look: new T.Vector3(0, 2.4, 0) };
const look = CAM_HOME.look.clone();

export function setCamera(pos = CAM_HOME.pos, lookAt = CAM_HOME.look) {
  camera.position.copy(pos);
  look.copy(lookAt);
  camera.lookAt(look);
  camera.updateMatrixWorld();
}
export function getLook() { return look; }
export function lookAtNow() { camera.lookAt(look); }

// Sky gradient background, fog and light colours per world and level (see theme.js).
const skyCache = {};
export function setSky(world = 'meadow', level = 0) {
  const th = theme(world, level);
  const key = world + level;
  skyCache[key] = skyCache[key] || skyTexture(th.sky);
  scene.background = skyCache[key];
  scene.fog = new T.Fog(th.fog, 30, 75);
  // every light is set every time, so switching back to Level 1 restores the daytime look
  hemi.color.setHex(th.hemi[0]); hemi.groundColor.setHex(th.hemi[1]); hemi.intensity = th.hemi[2];
  sun.color.setHex(th.sun[0]); sun.intensity = th.sun[1];
  rim.color.setHex(th.rim[0]); rim.intensity = th.rim[1];
  document.body.dataset.theme = world + '-' + (level | 0);
}
function skyTexture([a, b, c3]) {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, a);
  grd.addColorStop(0.55, b);
  grd.addColorStop(1, c3);
  g.fillStyle = grd; g.fillRect(0, 0, 4, 256);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
// Warm sky fill, warm key light from the front-right and a cool rim light from behind-left
// (the rim gives every rounded toon shape a bright edge so it pops off the background).
const hemi = new T.HemisphereLight(0xfff7e8, 0x9fc28a, 1.45);
scene.add(hemi);
const sun = new T.DirectionalLight(0xfff1d6, 2.5);
const SUN_DIR = new T.Vector3(5, 12, 9);
sun.position.copy(SUN_DIR);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(TABLET ? 1024 : 2048);
sun.shadow.radius = TABLET ? 3 : 5;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.045;
sun.shadow.intensity = 0.62;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 60;
scene.add(sun, sun.target);
// the shadow box follows what the camera is looking at, sized to the shot (sharp close up, wide when far)
let shR = 0, shT = 0;
// Anything toon-shaded catches the shadow (floors, tables, beds), however its game built it. Checked twice a second.
function catchShadows() {
  scene.traverse((o) => {
    if (!o.isMesh || o.userData.sh || o.userData.outline) return;
    o.userData.sh = 1;
    const m = o.material;
    if (m && m.isMeshToonMaterial && !m.transparent) o.receiveShadow = true;
  });
}
function aimShadow() {
  if (!sun.castShadow) return;
  if (performance.now() - shT > 500) { shT = performance.now(); catchShadows(); }
  const d = camera.position.distanceTo(look), r = Math.min(17, Math.max(7, d * 0.85));
  sun.target.position.copy(look);
  sun.position.copy(SUN_DIR).multiplyScalar(1.9).add(look);
  if (Math.abs(r - shR) > 0.4) {
    shR = r;
    const c = sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix();
  }
}
const rim = new T.DirectionalLight(0xcfe6ff, 1.3);
rim.position.set(-7, 6, -9);
scene.add(rim);
setSky('meadow', 0);

const frameFns = new Set();
export function onFrame(fn) { frameFns.add(fn); return () => frameFns.delete(fn); }
// Presentation layer: purely visual offsets (walk cycles, look-at, impact squash) applied just before the render
// and undone right after, so game logic never sees or fights them.
// The after-render hooks run in reverse order of registration (last in, first out), so layers that snapshot and
// restore the same object (the motion layer, personal space, the grab feel in input.js) always unwind correctly.
const beforeFns = new Set();
let afterFns = [];
export function onBeforeRender(fn) { beforeFns.add(fn); return () => beforeFns.delete(fn); }
export function onAfterRender(fn) { afterFns.unshift(fn); return () => { afterFns = afterFns.filter((f) => f !== fn); }; }

// A photo of the next rendered frame (3D scene only, no DOM overlays), fitted whole inside a 4:3 card and
// scaled to w px wide, as a JPEG data URL (about 15 KB at 320 px). Resolves null if it fails or the window is
// hidden for over 1.5 s.
let snapReqs = [];
export function snapshot(w = 320, quality = 0.7) {
  return new Promise((res) => {
    const r = { w, quality, res };
    snapReqs.push(r);
    setTimeout(() => { if (snapReqs.includes(r)) { snapReqs = snapReqs.filter((x) => x !== r); res(null); } }, 1500);
  });
}
function takeSnaps() {
  const reqs = snapReqs; snapReqs = [];
  const src = renderer.domElement;
  for (const r of reqs) {
    try {
      // keep the WHOLE frame (wide creations must never be cut): fit it inside 4:3, soft paper bands fill the rest
      const c = document.createElement('canvas');
      c.width = r.w; c.height = Math.round((r.w * 3) / 4);
      const g = c.getContext('2d');
      g.fillStyle = '#fbf3df'; g.fillRect(0, 0, c.width, c.height);
      const k = Math.min(c.width / src.width, c.height / src.height);
      const dw = src.width * k, dh = src.height * k;
      g.drawImage(src, 0, 0, src.width, src.height, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
      r.res(c.toDataURL('image/jpeg', r.quality));
    } catch (e) { r.res(null); }
  }
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  // Keep at least ~16.4 world units of width visible at the stage plane, whatever the screen shape.
  const minHalfWidth = 8.4;
  const fov = Math.max(40, (2 * Math.atan(minHalfWidth / (16 * camera.aspect)) * 180) / Math.PI);
  camera.fov = fov;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
setCamera();

const clock = new T.Clock();
let running = true;
function loop() {
  requestAnimationFrame(loop);
  if (!running) return;
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  updateTweens(dt);
  for (const f of frameFns) f(dt, t);
  camera.lookAt(look);
  camera.updateMatrixWorld();
  for (const f of beforeFns) f(dt, t);
  aimShadow();
  renderer.render(scene, camera);
  if (snapReqs.length) takeSnaps(); // same task as the render, so the drawing buffer is still there
  for (const f of afterFns) f(dt, t);
  autoQuality(dt);
}
// Automatic quality: if frames are slow on this machine (modest laptops), render fewer pixels so drags stay
// glued to the finger. Steps down (never back up within a session) after ~3 s of slow frames.
const PR = [Math.min(window.devicePixelRatio || 1, 1.5), 1.0, 0.8, 0.65];
let prStep = 0, slowT = 0, frameAvg = 16;
export const quality = { level: 0 };
function autoQuality(dt) {
  frameAvg = frameAvg * 0.95 + dt * 1000 * 0.05;
  if (frameAvg > 24 && prStep < PR.length - 1) {
    slowT += dt;
    if (slowT > 3 && sun.castShadow && prStep >= 1) { sun.castShadow = false; slowT = 0; frameAvg = 16; } // drop the shadow pass before going blurry
    else if (slowT > 3) { prStep++; quality.level = prStep; renderer.setPixelRatio(PR[prStep]); resize(); slowT = 0; frameAvg = 16; }
  } else slowT = Math.max(0, slowT - dt);
}
document.addEventListener('visibilitychange', () => { running = !document.hidden; clock.getDelta(); });
canvas.addEventListener('webglcontextlost', () => setTimeout(() => location.reload(), 500));
loop();

// ---- screen <-> world helpers ----
const _v = new T.Vector3();
export function project(v3) {
  _v.copy(v3).project(camera);
  return { x: ((_v.x + 1) / 2) * window.innerWidth, y: ((1 - _v.y) / 2) * window.innerHeight };
}
export function worldPos(obj, out = new T.Vector3()) { return obj.getWorldPosition(out); }
const _right = new T.Vector3();
export function screenRadius(pos, r) {
  _right.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(r).add(pos);
  const a = project(pos), b = project(_right);
  return Math.hypot(a.x - b.x, a.y - b.y);
}
const ray = new T.Raycaster();
const plane = new T.Plane(new T.Vector3(0, 0, 1), 0);
export function screenToPlaneZ(x, y, z) {
  const ndc = new T.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  plane.constant = -z;
  const out = new T.Vector3();
  return ray.ray.intersectPlane(plane, out) ? out : null;
}
