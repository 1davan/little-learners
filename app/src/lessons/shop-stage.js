// Penguin shop: the room and its furniture. Models come from tools/blender/creatures/prop_shopkit.py.
// Seen from the front: the customer stands at the left end of the counter; bag, belt, scanner and till run left to
// right along its top; the goods stand on shelves right behind it; the picture list stands against its front; Penguin
// is behind the till. Far to the left is the cosy corner where happy customers go (the finale is there).
//   L1 sunny snow outside, L2 a pink sunset, L3 night with northern lights and lamplight indoors.
import * as T from '../three.js';
import { toon, basic, geo } from '../engine/toon.js';
import { scMesh, scProp } from '../engine/scenery.js';
import { scene } from '../engine/stage.js';
import { bake, photoOf } from './shop-goods.js';

export const CT = 1.5;                       // the worktop
export const BELT_Y = CT + 0.155;            // the band's surface
export const BELT_Z = -0.15;                 // its middle; a held good hangs over it
export const BELT_X = [-1.62, 1.98];
export const SHELF_Y = [2.56, 4.2], SHELF_Z = -1.4;
export const BAG = new T.Vector3(-2.36, CT, -0.15), BAG_H = 1.3;
export const TILL = new T.Vector3(3.2, CT, -0.1);
export const SLOT = new T.Vector3(TILL.x - 0.46, CT + 1.2, TILL.z - 0.12);   // the coin slot's mouth
export const RAIL_Y = CT + 0.05, RAIL_Z = 0.62, COIN_R = 0.33;
export const BOARD = new T.Vector3(0, 0.8, 0.95);
export const CUSTOMER = new T.Vector3(-4.12, 0, 0.2);
export const PENGUIN = new T.Vector3(3.5, 2.12, -1.78);
export const WALL_Z = -3.6;
export const CORNER_X = -15;                 // the cosy corner's middle: far enough that nobody there, nor the rug, shows at the counter
// where happy customers settle, in the order they come (farthest first, so nobody has to squeeze past)
export const SEATS = [[-2.7, -1.9], [0.4, -2.0], [3.95, -1.9], [-1.0, 0.5], [1.6, 0.5]].map(([x, z]) => [CORNER_X + x, z]);

const LOOKS = [
  { wall: ['#fff1da', '#ffe7c6'], dot: '#ffffff', sky: ['#6db9ee', '#dff1ff'], hill: ['#ffffff', '#dfeaff', '#c3d6f8'], pine: '#4f9a7c', sun: '#fff0a8', floor: ['#dca468', '#d2975a', '#e3ae74', '#c98c50'],
    hemi: [0xfff8ee, 0xe2c4a4, 1.42], key: [0xfff2dc, 2.2], rim: [0xd6e8fb, 1.0] },
  { wall: ['#ffeadb', '#ffdcc6'], dot: '#fff8f0', sky: ['#8f8fe0', '#ffc2b4'], hill: ['#fff0f2', '#f3cfe0', '#cbb2e4'], pine: '#5a7f92', sun: '#ffd59a', floor: ['#d99f68', '#cd9259', '#e2aa73', '#c4864f'],
    hemi: [0xfff1e4, 0xe0b8a0, 1.42], key: [0xffe4c4, 2.2], rim: [0xffc8d8, 1.1] },
  { wall: ['#f6e2cf', '#efd4bb'], dot: '#fff2de', sky: ['#17265e', '#3e5aa6'], hill: ['#c9d6ff', '#94a9e6', '#6579c2'], pine: '#2f5470', moon: '#fff6d0', aurora: true, floor: ['#cf9663', '#c28853', '#d8a16d', '#b97d49'],
    hemi: [0xfff0dc, 0xcfa888, 1.42], key: [0xffe6c4, 2.15], rim: [0xb4c6ff, 1.2] },
];

function canvas(w, h, draw, rep = null) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
const flat = (map, o = {}) => new T.MeshBasicMaterial({ map, fog: false, ...o });

// wallpaper: broad soft stripes with little six-armed snowflakes between them
function wallpaper(L) {
  return canvas(256, 256, (g) => {
    g.fillStyle = L.wall[0]; g.fillRect(0, 0, 256, 256);
    g.fillStyle = L.wall[1]; for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 32, 256);
    g.strokeStyle = L.dot; g.lineWidth = 3.4; g.lineCap = 'round';
    for (const [x, y] of [[48, 40], [112, 168], [176, 40], [240, 168]]) for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3; g.beginPath(); g.moveTo(x - Math.cos(a) * 9, y - Math.sin(a) * 9); g.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); g.stroke();
    }
  }, [12, 3]);
}
function boards(L) {
  // floorboards: long planks with staggered ends, a touch of grain, darker joints
  return canvas(512, 256, (g) => {
    let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let j = 0; j < 4; j++) {
      const cut = [0.62, 0.2, 0.84, 0.42][j] * 512;
      for (const [a, b, c] of [[0, cut, (j * 2) % 4], [cut, 512, (j * 2 + 1 + (j >> 1)) % 4]]) {
        g.fillStyle = L.floor[c]; g.fillRect(a, j * 64, b - a, 64);
        g.strokeStyle = 'rgba(120,70,30,0.10)'; g.lineWidth = 2;
        for (let k = 0; k < 4; k++) { const y = j * 64 + 10 + r() * 46, x = a + r() * (b - a) * 0.5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 50, y + r() * 6 - 3, x + 90 + r() * 60, y); g.stroke(); }
        g.fillStyle = 'rgba(96,54,24,0.42)'; g.fillRect(b - 2.5, j * 64, 2.5, 64);
      }
      g.fillStyle = 'rgba(96,54,24,0.42)'; g.fillRect(0, j * 64 + 61.5, 512, 2.5);
    }
  }, [6, 3]);
}
function outside(L) {
  return canvas(512, 420, (g, w, h) => {
    const k = g.createLinearGradient(0, 0, 0, h * 0.75); k.addColorStop(0, L.sky[0]); k.addColorStop(1, L.sky[1]);
    g.fillStyle = k; g.fillRect(0, 0, w, h);
    if (L.aurora) {
      for (const [y, c, a] of [[70, '120,255,200', 0.5], [110, '150,200,255', 0.4], [48, '200,150,255', 0.35]]) {
        for (let x = 0; x < w; x += 3) {
          const y0 = y + Math.sin(x * 0.013 + y) * 26 + Math.sin(x * 0.031) * 8, q = g.createLinearGradient(0, y0, 0, y0 + 90);
          q.addColorStop(0, `rgba(${c},0)`); q.addColorStop(0.22, `rgba(${c},${a * (0.7 + 0.3 * Math.sin(x * 0.08))})`); q.addColorStop(1, `rgba(${c},0)`);
          g.fillStyle = q; g.fillRect(x, y0, 3, 90);
        }
      }
      g.fillStyle = '#fff'; for (let i = 0; i < 26; i++) { g.globalAlpha = 0.5 + (i % 3) * 0.2; g.beginPath(); g.arc((i * 197) % w, (i * 83) % 190, 1.4 + (i % 3) * 0.6, 0, 7); g.fill(); } g.globalAlpha = 1;
    }
    g.fillStyle = L.sun || L.moon; g.beginPath(); g.arc(390, L.sun ? (L.sun === '#ffd59a' ? 190 : 88) : 84, L.sun ? 36 : 28, 0, 7); g.fill();
    const hill = (c, x, y, rx, ry) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
    hill(L.hill[2], 120, 420, 260, 170); hill(L.hill[1], 420, 440, 280, 180);
    const pine = (x, y, s) => { g.fillStyle = L.pine; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x, y - s * (1.0 - i * 0.24)); g.lineTo(x + s * (0.2 + i * 0.1), y - s * (0.52 - i * 0.26)); g.lineTo(x - s * (0.2 + i * 0.1), y - s * (0.52 - i * 0.26)); g.fill(); }
      g.fillStyle = L.hill[0]; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.09, y - s * 0.78); g.lineTo(x - s * 0.09, y - s * 0.78); g.fill(); };
    pine(70, 330, 120); pine(150, 345, 84); pine(330, 330, 96);
    hill(L.hill[0], 230, 470, 330, 140);
  });
}

function windowAt(g, L, x, y, k, drops) {
  const w = new T.Group(); w.position.set(x, y, WALL_Z); w.scale.setScalar(k); g.add(w);
  const view = new T.Mesh(new T.PlaneGeometry(3.1, 2.44), flat(g.userData.view || (g.userData.view = outside(L))));
  view.position.z = 0.02; w.add(view);
  const fr = scMesh('prop_window', 'prop_window', { ink: 0.022 });
  if (fr) w.add(fr);
  // snow lies on the sill outside and falls past the glass
  for (const [sx, sy, r, q] of [[-0.95, -1.13, 0.5, 0.17], [-0.2, -1.17, 0.55, 0.12], [0.75, -1.14, 0.62, 0.16]]) {
    const s = new T.Mesh(geo.circle(1, 28), basic(new T.Color(L.hill[0]).getHex(), { fog: false })); s.scale.set(r, q, 1); s.position.set(sx, sy, 0.034); w.add(s);
  }
  const n = 22, im = new T.InstancedMesh(geo.circle(0.035, 10), basic(0xffffff, { fog: false }), n);
  im.position.z = 0.045; im.frustumCulled = false; w.add(im);
  const fl = Array.from({ length: n }, (_, i) => ({ x: ((i * 0.618) % 1) * 2.7 - 1.35, y: ((i * 0.377) % 1) * 2.3, v: 0.22 + (i % 5) * 0.045, ph: i * 1.7, s: 0.7 + (i % 4) * 0.22 }));
  drops.push({ im, fl });
  for (const s of [-1, 1]) {
    const cur = scProp('prop_curtain', { prop_curtain: { tint: 0xff8f7f }, tie: { tint: 0xffc531, ink: 0.014 } }, { ink: 0.018 });
    if (!cur) continue;
    cur.scale.set(-s * 0.95, 3.05, 1); cur.position.set(s * 1.86, -1.62, 0.3); w.add(cur);
  }
  const rod = new T.Mesh(geo.cyl(0.05, 0.05, 4.7, 12), toon(0xbd7d42)); rod.rotation.z = Math.PI / 2; rod.position.set(0, 1.46, 0.32); w.add(rod);
  return w;
}

export function makeRoom(level) {
  const L = LOOKS[level] || LOOKS[0], g = new T.Group(), drops = [];
  const W = 44, X = -6;
  const up = new T.Mesh(new T.PlaneGeometry(W, 9), flat(wallpaper(L))); up.position.set(X, 2.2 + 4.5, WALL_Z - 0.02); g.add(up);
  // wood panelling to chest height: boards with seams, a rail on top, a skirting below
  const seam = canvas(64, 64, (c) => { c.fillStyle = '#e3ad72'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#eebd84'; c.fillRect(6, 0, 48, 64); c.fillStyle = '#b77d45'; c.fillRect(0, 0, 3, 64); }, [W / 0.62, 1]);
  const low = new T.Mesh(new T.PlaneGeometry(W, 2.2), flat(seam)); low.position.set(X, 1.1, WALL_Z); g.add(low);
  for (const [y, h, d, c] of [[2.22, 0.15, 0.14, 0xd7995a], [0.17, 0.34, 0.12, 0xc98a4c]]) { const r = new T.Mesh(geo.box(W, h, d), toon(c)); r.position.set(X, y, WALL_Z + d / 2); r.receiveShadow = true; g.add(r); }
  const floor = new T.Mesh(new T.PlaneGeometry(W, 16), new T.MeshToonMaterial({ map: boards(L), gradientMap: toon(0xffffff).gradientMap }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(X, 0, WALL_Z + 8); floor.receiveShadow = true; g.add(floor);

  windowAt(g, L, -4.75, 4.35, 1.0, drops);
  // ---- the cosy corner ----
  windowAt(g, L, CORNER_X, 4.35, 1.12, drops);
  const rug = scProp('prop_m_rug', {}, { ink: 0.02 });
  const stove = bake('prop_shopk_stove', { ink: 0.022, scale: 1.1, apart: ['fire', 'flame'] });
  stove.position.set(CORNER_X - 4.5, 0, -2.5); stove.rotation.y = 0.3; g.add(stove);
  for (const k of ['fire', 'flame']) { const m = stove.userData.parts[k]; if (m) { m.material = basic(0xffffff, { vertexColors: true, fog: false }); m.castShadow = false; } }
  const warm = glowDisc(0xffb35a, 3.4, 0.5); warm.position.set(CORNER_X - 4.1, 1.2, -1.35); g.add(warm);
  // bunting over the corner, and a lamp that hangs over the till
  const lamps = [];
  for (const [x, y, z] of [[5.35, 5.35, -2.3], [CORNER_X + 3.35, 5.6, -2.2]]) {
    const l = new T.Group(); l.position.set(x, y, z);
    const cord = new T.Mesh(geo.cyl(0.025, 0.025, 3.4, 8), toon(0x7a5a48)); cord.position.y = 1.95; l.add(cord);
    const sh = new T.Mesh(LAMP(), toon(0xff7465, { side: T.DoubleSide })); sh.castShadow = false; l.add(sh);
    const b = new T.Mesh(geo.sphere(0.17, 16, 12), basic(0xfff2c0, { fog: false })); b.position.y = -0.06; l.add(b);
    const h = glowDisc(0xffd890, 2.6, level === 2 ? 0.55 : 0.32); h.position.set(0, -0.15, 0.25); l.add(h);
    g.add(l); lamps.push(l);
  }
  // the wall by the till: a little shelf of jars
  const sh = scProp('prop_shelf', { toys: false }, { ink: 0.02 });
  const jars = bake('prop_k_jars', { ink: 0.018, scale: 0.95 });
  const nook = new T.Group(); g.add(nook);
  if (sh) { sh.position.set(0, 3.55, WALL_Z + 0.25); jars.position.set(-0.3, 3.61, WALL_Z + 0.32); nook.add(sh, jars); }
  // the lamp and the jars are there only when they fit whole beside Penguin; right(z) is the picture's right edge at depth z.
  // The corner's lamp hangs low enough to be seen whole: top(z) is that picture's upper edge
  g.userData.trim = (right, top) => {
    lamps[1].position.y = Math.min(5.6, top(-2.2) - 0.75);
    const w = 1.45, x = Math.min(7.3, right(WALL_Z + 0.3) - w - 0.25);
    nook.position.x = x; nook.visible = x - w > 5.35;
    lamps[0].visible = right(-2.3) > 5.35 + 0.56 + 0.3;
  };
  if (rug) { rug.scale.set(0.7, 0.5, 0.35); rug.position.set(CORNER_X + 0.3, 0.0, -0.7); g.add(rug); }

  const m4 = new T.Matrix4();
  g.userData.update = (dt, t) => {
    for (const d of drops) {
      for (let i = 0; i < d.fl.length; i++) {
        const f = d.fl[i];
        f.y -= f.v * dt; if (f.y < 0) f.y += 2.36;
        m4.makeScale(f.s, f.s, 1).setPosition(f.x + Math.sin(t * 0.7 + f.ph) * 0.1, f.y - 1.18, 0);
        d.im.setMatrixAt(i, m4);
      }
      d.im.instanceMatrix.needsUpdate = true;
    }
    const f = stove.userData.parts.flame;
    if (f) { f.scale.y = 1.1 * (1 + Math.sin(t * 9) * 0.012 + Math.sin(t * 5.3) * 0.014); warm.material.opacity = 0.5 * (0.92 + 0.08 * Math.sin(t * 4.1)); }
  };
  return g;
}
let lampGeo = null;
function LAMP() {
  if (!lampGeo) { lampGeo = new T.LatheGeometry([[0.06, 0.42], [0.14, 0.4], [0.2, 0.24], [0.52, -0.06], [0.56, -0.13], [0.53, -0.14]].map(([x, y]) => new T.Vector2(x, y)), 28); lampGeo.userData.shared = true; }
  return lampGeo;
}
let glowT = null;
export function glowDisc(col, size, opacity) {
  if (!glowT) {
    glowT = canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.42)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    glowT.userData.shared = true;
  }
  const m = new T.Mesh(geo.circle(0.5, 32), new T.MeshBasicMaterial({ map: glowT, color: col, transparent: true, opacity, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
  m.scale.setScalar(size); m.renderOrder = 3;
  return m;
}
// Indoor light for this look (every light is set again by the next setSky()).
export function light(level) {
  const L = LOOKS[level] || LOOKS[0];
  for (const l of scene.children) {
    if (l.isHemisphereLight) { l.color.setHex(L.hemi[0]); l.groundColor.setHex(L.hemi[1]); l.intensity = L.hemi[2]; }
    else if (l.isDirectionalLight) { const k = l.castShadow || l.position.z > 0 ? L.key : L.rim; l.color.setHex(k[0]); l.intensity = k[1]; }
  }
  scene.background = new T.Color(L.wall[0]); scene.fog = new T.Fog(L.wall[0], 200, 400);   // (the inks read the depth; nothing is ever hazy in here)
}

// ---------- counter, shelf, belt, scanner, till, bag ----------
export const LIT = { idle: 0x9fd8ff, ready: 0xffe27a, ok: 0x5fe07a, no: 0xffa04a };
export function makeFurniture() {
  const g = new T.Group(), F = { group: g };
  const put = (k, o = {}, p = null) => { const m = bake('prop_shopk_' + k, { ink: 0.022, ...o }); if (p) m.position.copy(p); g.add(m); return (F[k] = m); };
  put('counter'); put('shelf').userData.main.castShadow = false;   // (its awning would put the goods in the dark)
  put('belt', { ink: 0.018 }); put('scan', { ink: 0.018, apart: ['light'] });
  put('till', { ink: 0.02 }, TILL); put('drawer', { ink: 0.018 }, TILL);
  // the moving band, two pieces either side of the glass: ribbed rubber whose ribs run with the goods
  const tex = canvas(64, 16, (c) => { c.fillStyle = '#5a6488'; c.fillRect(0, 0, 64, 16); c.fillStyle = '#6b769c'; c.fillRect(0, 0, 44, 16); c.fillStyle = '#4a5376'; c.fillRect(54, 0, 6, 16); });
  tex.wrapS = T.RepeatWrapping;
  const band = new T.MeshToonMaterial({ map: tex, gradientMap: toon(0xffffff).gradientMap });
  for (const [a, b] of [[BELT_X[0], -0.66], [0.66, BELT_X[1]]]) {
    const q = new T.PlaneGeometry(b - a, 0.89), uv = q.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (a + uv.getX(i) * (b - a)) / 0.3);
    const m = new T.Mesh(q, band); m.rotation.x = -Math.PI / 2; m.position.set((a + b) / 2, BELT_Y - 0.005, BELT_Z); m.receiveShadow = true; g.add(m);
  }
  F.belt.userData.run = (dx) => { tex.offset.x -= dx / 0.3; tex.offset.x %= 1; };
  // the lights, and the soft fan of light over the glass that says "here"
  const lm = new T.MeshBasicMaterial({ color: LIT.idle, fog: false });
  const lp = F.scan.userData.parts.light; if (lp) { lp.material = lm; lp.castShadow = false; }
  const ft = canvas(64, 64, (c) => { const k = c.createLinearGradient(0, 64, 0, 0); k.addColorStop(0, 'rgba(255,255,255,0.95)'); k.addColorStop(0.3, 'rgba(255,255,255,0.5)'); k.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = k; c.fillRect(0, 0, 64, 64); });
  const fan = new T.Group(); fan.position.set(0, CT + 0.172, BELT_Z);
  const fm = new T.MeshBasicMaterial({ map: ft, color: LIT.idle, transparent: true, opacity: 0.6, depthWrite: false, fog: false, side: T.DoubleSide, blending: T.AdditiveBlending });
  const sh = (w0, w1, h, z) => { const q = new T.PlaneGeometry(1, h), p = q.attributes.position; for (let i = 0; i < 4; i++) { p.setX(i, Math.sign(p.getX(i)) * (p.getY(i) > 0 ? w1 : w0)); p.setY(i, p.getY(i) + h / 2); } const m = new T.Mesh(q, fm); m.position.z = z; m.renderOrder = 2; fan.add(m); };
  sh(0.46, 0.66, 0.92, -0.32); sh(0.46, 0.66, 0.92, 0.1); sh(0.46, 0.66, 0.92, 0.36);
  g.add(fan);
  F.light = { mat: lm, fan: fm, group: fan, col: new T.Color(LIT.idle), want: new T.Color(LIT.idle), k: 0.55, kWant: 0.55 };
  return F;
}
export function makeBag() { const b = bake('prop_shopk_bag', { ink: 0.018 }); return b; }
export function makeCoin() {
  const inner = bake('prop_sinkcoin', { ink: 0.02, scale: COIN_R / 0.5 }), g = new T.Group(); g.add(inner); g.userData.turn = inner; return g;
}

// ---------- the board: the picture list on one side, the price on the other ----------
const tickM = {};
function tick() {
  const g = bake('prop_ck_tick', { ink: 0.022, scale: 1.5 }); return g;
}
const DIG = {};
function digit(n) {
  if (!DIG[n]) {
    DIG[n] = canvas(256, 256, (g) => {
      const f = getComputedStyle(document.body).fontFamily || 'sans-serif';
      g.font = `800 236px ${f}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const m = g.measureText(String(n)), dy = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      g.fillStyle = '#ff7465'; g.fillText(String(n), 128, 128 + dy);
    });
    DIG[n].userData.shared = true;
  }
  return DIG[n];
}
function backTex() {
  if (!tickM.back) {
    tickM.back = canvas(256, 256, (g) => {
      g.fillStyle = '#4fb0ba'; g.beginPath(); g.roundRect(6, 6, 244, 244, 60); g.fill();
      g.strokeStyle = '#bfe9ea'; g.lineWidth = 15; g.lineCap = 'round';
      for (let k = 0; k < 3; k++) { const a = (k * Math.PI) / 3 + Math.PI / 6; for (const s of [-1, 1]) { const c = Math.cos(a) * s, d = Math.sin(a) * s; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + c * 78, 128 + d * 78); g.stroke();
        for (const q of [-0.8, 0.8]) { const b = Math.atan2(d, c) + q; g.beginPath(); g.moveTo(128 + c * 44, 128 + d * 44); g.lineTo(128 + c * 44 + Math.cos(b) * 26, 128 + d * 44 + Math.sin(b) * 26); g.stroke(); } } }
    });
    tickM.back.userData.shared = true;
  }
  return tickM.back;
}
const pic = (map, s) => { const m = new T.Mesh(new T.PlaneGeometry(s, s), new T.MeshBasicMaterial({ map, transparent: true, fog: false })); m.renderOrder = 1; return m; };
export class Board {
  constructor() {
    this.group = new T.Group(); this.group.position.copy(BOARD);
    this.turn = new T.Group(); this.group.add(this.turn);
    this.turn.add(bake('prop_shopk_board', { ink: 0.018 }));
    this.front = new T.Group(); this.back = new T.Group(); this.back.rotation.x = Math.PI;
    this.turn.add(this.front, this.back);
    this.tiles = []; this.rings = []; this.side = 'list';
  }
  clear(g) { for (const o of [...g.children]) { g.remove(o); o.traverse((m) => { if (m.isMesh && m.geometry.type === 'PlaneGeometry') { m.geometry.dispose(); if (!m.material.userData.shared) m.material.dispose(); } }); } }
  // the pictures; they lie face down until she has looked (Level 3), or face up all the time
  setList(ids) {
    this.clear(this.front); this.tiles = [];
    const n = ids.length, dx = 1.1;
    ids.forEach((id, i) => {
      const t = new T.Group(), flip = new T.Group(); t.add(flip);
      t.position.set((i - (n - 1) / 2) * dx, 0, 0.062);
      flip.add(bake('prop_shopk_tile', { ink: 0.016 }));
      const p = pic(photoOf(id), 0.88); p.position.z = 0.04; flip.add(p);
      const b = pic(backTex(), 0.86); b.position.z = -0.04; b.rotation.y = Math.PI; flip.add(b);
      const k = tick(); k.position.set(0.3, -0.3, 0.09); k.visible = false; t.add(k);
      this.front.add(t);
      this.tiles.push({ id, group: t, flip, tick: k, done: false, up: true });
    });
  }
  // the price: a big number (Levels 2 and 3) and one empty place for each coin
  setPrice(n, { number = true, ids = null } = {}) {
    this.clear(this.back); this.rings = [];
    const r = n > 4 ? 0.235 : 0.27, gap = n > 4 ? 0.49 : 0.6, w = (n - 1) * gap, x0 = number ? 0.42 : 0;
    if (number) { const d = pic(digit(n), 1.0); d.position.set(n > 4 ? -1.27 : -1.18, 0.0, 0.05); this.back.add(d); }
    for (let i = 0; i < n; i++) {
      const g = new T.Group(); g.position.set(x0 + i * gap - w / 2, 0, 0.034);
      const h = new T.Mesh(geo.circle(r, 32), basic(0xeedcb8, { fog: false })); h.position.z = 0.004; g.add(h);
      const e = new T.Mesh(geo.ring(r - 0.028, r, 36), basic(0xd0a868, { fog: false })); e.position.z = 0.008; g.add(e);
      if (ids && ids[i]) { const p = pic(photoOf(ids[i]), 0.42); p.material.opacity = 0.55; p.position.z = 0.012; g.add(p); }
      const c = makeCoin(); g.userData.k = (r - 0.015) / COIN_R; c.scale.setScalar(g.userData.k); c.position.z = 0.03; c.visible = false; g.add(c);
      this.back.add(g); this.rings.push({ group: g, coin: c });
    }
  }
}
