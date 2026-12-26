// Runs inside the game page (see main.js). render(names) -> { name: webp data URL }
const at = (p) => import('app://local/src/' + p);
const T = await at('three.js');
const { ICONS } = await at('home.js');
const { LESSON_LIST } = await at('lessons/meta.js');
const { makePip, setFace } = await at('engine/actors.js');
const S = await at('engine/scenery.js');
const D = await at('engine/scenery-dino.js'), N = await at('engine/scenery-snow.js');
const { propModel } = await at('engine/prop-models.js');
const { makeBrick } = await at('lessons/bricks-pieces.js');

const SIZE = 640;
const gl = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
gl.setPixelRatio(1); gl.setSize(SIZE, SIZE); gl.setClearColor(0, 0);
const scene = new T.Scene();
scene.add(new T.HemisphereLight(0xfff7e8, 0xc9cfa8, 1.55));
const sun = new T.DirectionalLight(0xfff1d6, 2.5); sun.position.set(5, 12, 9); scene.add(sun);
const rim = new T.DirectionalLight(0xcfe6ff, 1.3); rim.position.set(-7, 6, -9); scene.add(rim);

const prop = (kind, o) => propModel(kind, o);
const grp = (...list) => { const g = new T.Group(); g.add(...list.filter(Boolean)); return g; };
const put = (o, x, y, z, s = 1, ry = 0) => { if (!o) return o; o.position.set(x, y, z); o.scale.multiplyScalar(s); o.rotation.y += ry; return o; };

function island() {
  const isl = S.scProp('prop_map_island', { top: { tint: 0x8fdc6c }, sand: {} }, { ink: 0.02 });
  isl.scale.set(2.2, 1.7, 2.2);
  const h = S.scProp('prop_house', { trim: {}, glass: {}, roof: {}, flowers: { ink: 0.014 } }, { ink: 0.026 });
  return grp(isl, put(h, 0.55, 0.05, -0.1, 0.6), put(S.makeTree(0.52, 0x5cc45a), -1.0, 0.05, 0));
}
function pipFace() { const p = makePip(); if (p.userData.face) setFace(p.userData.face, 'happy'); return p; }

// name -> { make, pitch (camera looks down), yaw, crop: [y0, y1] share of the height to frame, die: white sticker edge }
const PICS = {};
for (const l of LESSON_LIST) PICS['toy-' + l.id] = { make: () => ICONS[l.id](l.world, 0), die: true };
Object.assign(PICS, {
  pip: { make: pipFace, pitch: 4, crop: [0.34, 1] },
  'w-map': { make: island, pitch: 24 },
  'w-meadow': { make: () => prop('prop_word_flower'), pitch: 8 },
  'w-beach': { make: () => S.makePalm(0.6, 0, 0x3fbf5a), pitch: 8 },
  'w-farm': { make: () => S.makeBarn(), pitch: 8 },
  'w-dressup': { make: () => S.scProp('prop_house', { trim: {}, glass: {}, roof: {}, flowers: { ink: 0.014 } }, { ink: 0.03 }), pitch: 8, yaw: -14 },
  'w-build': { make: () => prop('prop_word_digger'), pitch: 10 },
  'l-sun': { make: () => S.makeSun(0, 0, 0, 0xffe07a, { haloSize: 0.001 }), pitch: 0 },
  'l-sunset': { make: () => S.makeSun(0, 0, 0, 0xff9a4a, { haloSize: 0.001 }), pitch: 0 },
  'l-moon': { make: () => { const m = S.makeMoon(0, 0, 0, 1); m.children.filter((c) => c.isSprite).forEach((c) => m.remove(c)); return m; }, pitch: 0 },
  'l-tulip': { make: () => S.makeFlower(0xff6fa8), pitch: 4, crop: [0.3, 1] },
  'l-pumpkin': { make: () => S.makePumpkin(1), pitch: 14 },
  'l-snow': { make: () => S.makeSnowman(1), pitch: 6 },
  'l-sunflower': { make: () => prop('prop_icon_sunflower') || prop('prop_sunflower'), pitch: 4 },
  'l-rainbow': { make: () => prop('prop_rainbow') || prop('prop_pt_rainbow'), pitch: 4 },
  'l-teddy': { make: () => prop('prop_word_teddy'), pitch: 6 },
  'l-umbrella': { make: () => prop('prop_word_umbrella'), pitch: 4 },
  'l-truck': { make: () => prop('prop_word_truck'), pitch: 8, yaw: -20 },
  'l-brick': { make: () => { const b = makeBrick(0xff4f4f, 1.4, 1); b.rotation.x = -Math.PI / 2; return grp(b); }, pitch: 28, yaw: 25 },
  'w-dino': { make: () => prop('prop_word_dinosaur'), pitch: 8, yaw: -28 },
  'w-snow': { make: () => N.makeIgloo(1, { snow: 0xdce6ff, joint: 0xb4c0f0, lit: 0.01 }), pitch: 14, yaw: 24 },
  'l-fern': { make: () => D.makeFern(1, 0x63b552), pitch: 16 },
  'l-volcano': { make: () => { const v = D.makeVolcano({ ink: 0.09, green: 0x86c063 }); v.userData.anim(0, 40); return v; }, pitch: 8 },
  'l-firefly': { make: () => grp(S.scMesh('prop_dinoland', 'firefly', { ink: 0.03 }), S.scMesh('prop_dinoland', 'fireglow', { glow: true, ink: 0.03 })), pitch: 2 },
  'l-snowflake': { make: () => S.scMesh('prop_snowland', 'flake', { tint: 0x86c0f2, ink: 0.035 }), pitch: 0 },
  'l-aurora': { make: () => {
    const [sky, light, hill] = ['aurorasky', 'aurora', 'aurorahill'].map((n) => S.scMesh('prop_snowland', n, { ink: 0.03, glow: n !== 'aurorahill' }));
    light.position.z += 0.3; hill.position.z += 0.3; return grp(sky, light, hill); }, pitch: 0 },
  'l-torch': { make: () => prop('prop_word_torch'), pitch: 6 },
});

const cam = new T.PerspectiveCamera(12, 1, 1, 200);
const v = new T.Vector3();
// every visible vertex, as the camera sees it: the tight frame of the picture
function bounds(o) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  o.traverse((m) => {
    if (!m.isMesh || m.renderOrder === -1 || !m.geometry?.attributes?.position) return;
    for (let p = m; p; p = p.parent) if (!p.visible) return;
    const pos = m.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 1500));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i); if (m.isSkinnedMesh) m.applyBoneTransform(i, v);
      v.applyMatrix4(m.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
      b[0] = Math.min(b[0], v.x); b[1] = Math.min(b[1], v.y); b[2] = Math.max(b[2], v.x); b[3] = Math.max(b[3], v.y);
    }
  });
  return b;
}
function shoot({ make, pitch = 10, yaw = 0, crop = [0, 1], die = false }) {
  const o = make();
  o.traverse((m) => { if (m.isMesh && m.renderOrder === -1) m.visible = false; });       // blob shadows
  const holder = new T.Group(); holder.add(o); holder.rotation.y = (yaw * Math.PI) / 180;
  scene.add(holder);
  scene.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(holder), c = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3()).length();
  // scale the toy so its ink line has the same weight in every picture
  const k = 3.4 / size;
  holder.scale.setScalar(k); c.multiplyScalar(k); scene.updateMatrixWorld(true);
  const a = (pitch * Math.PI) / 180;
  cam.position.set(c.x, c.y + Math.sin(a) * 24, c.z + Math.cos(a) * 24); cam.lookAt(c); cam.updateMatrixWorld(true);
  let [x0, y0, x1, y1] = bounds(holder);
  const h = y1 - y0; y1 = y0 + h * crop[1]; y0 += h * crop[0];
  const half = Math.max(x1 - x0, y1 - y0) / 2 * (die ? 1.2 : 1.08), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const n = 1 / 24;
  cam.projectionMatrix.makePerspective((cx - half) * n, (cx + half) * n, (cy + half) * n, (cy - half) * n, 1, 200);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  gl.render(scene, cam);
  scene.remove(holder);
  const out = document.createElement('canvas'); const W = die ? 360 : 256; out.width = out.height = W;
  const g = out.getContext('2d'); g.imageSmoothingQuality = 'high';
  if (die) {
    // die-cut: the toy's own outline, grown twice (ink line, then white vinyl), under the toy
    const grow = (r, col) => {
      const t = document.createElement('canvas'); t.width = t.height = W; const q = t.getContext('2d'); q.imageSmoothingQuality = 'high';
      for (let i = 0; i < 48; i++) for (const f of [1, 0.55]) q.drawImage(gl.domElement, Math.cos((i / 48) * 6.2832) * r * f, Math.sin((i / 48) * 6.2832) * r * f, W, W);
      q.globalCompositeOperation = 'source-in'; q.fillStyle = col; q.fillRect(0, 0, W, W);
      g.drawImage(t, 0, 0);
    };
    grow(20, '#3a2838'); grow(16.5, '#ffffff');
  }
  g.drawImage(gl.domElement, 0, 0, W, W);
  return out.toDataURL('image/webp', 0.9);
}
async function render(names, have) {
  const res = {};
  const only = names.flatMap((n) => (n === 'missing' ? Object.keys(PICS).filter((k) => !have.includes(k)) : PICS[n] ? n : PICS['toy-' + n] ? 'toy-' + n : (console.error('NO PICTURE CALLED ' + n), [])));
  if (names.length && !only.length) return res;
  for (const [name, p] of Object.entries(PICS)) {
    if (only.length && !only.includes(name)) continue;
    try { res[name] = shoot(p); } catch (e) { console.error('PIC ' + name + ' ' + e.stack); }
  }
  return res;
}
