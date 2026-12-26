// A soft oval play mat for the meadow games: braided wool in rings round a woven middle, with a scalloped edge.
// Drawn once per look into a canvas and laid down in its true colours (it catches the sun's shadow, never glares),
// so the toys on it stay the brightest things in the picture.
//   playMat(w, d, { field, bands: [...], edge, stitch, band, spots })   lies on y 0; matTop = the height things stand at
//   spots: [[x, z, r]...] soft pressed places, e.g. one for every friend who will come and stand there
import * as T from '../three.js';
import { toon } from '../engine/toon.js';
import { paintedCloth } from '../engine/scenery-paint.js';

export const matTop = 0.07;
const hex = (c) => '#' + new T.Color(c).getHexString();
const mix = (a, b, k) => new T.Color(a).lerp(new T.Color(b), k).getHex();
const texCache = new Map();

function matTexture(w, d, { field, bands, stitch, band }) {
  const key = [w, d, field, bands, stitch, band].join('|');
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  const k = Math.min(150, 1600 / w); // pixels per unit
  c.width = Math.round(w * k); c.height = Math.round(d * k);
  const g = c.getContext('2d');
  g.translate(c.width / 2, c.height / 2);
  const oval = (inset) => { g.beginPath(); g.ellipse(0, 0, Math.max(1, (w / 2 - inset) * k), Math.max(1, (d / 2 - inset) * k), 0, 0, Math.PI * 2); };
  g.fillStyle = hex(bands[0]); g.fillRect(-c.width / 2, -c.height / 2, c.width, c.height);
  // the braided rings, from the edge inward: each is a run of slanted strands, light over dark
  bands.forEach((col, i) => {
    const r0 = i * band, rm = r0 + band / 2, a = (w / 2 - rm) * k, b = (d / 2 - rm) * k;
    oval(r0); g.fillStyle = hex(col); g.fill();
    let s = 0, px = a, py = 0;
    const step = band * 0.62 * k, N = 1600;
    let n = 0;
    for (let q = 1; q <= N; q++) {
      const t = (q / N) * Math.PI * 2, x = Math.cos(t) * a, y = Math.sin(t) * b;
      s += Math.hypot(x - px, y - py);
      if (s >= step) {
        const h = Math.atan2(y - py, x - px);
        g.save(); g.translate(x, y); g.rotate(h + (i % 2 ? 0.7 : -0.7));
        g.fillStyle = hex(n % 2 ? mix(col, 0xffffff, 0.16) : mix(col, 0x6a3a3a, 0.09));
        g.beginPath(); g.ellipse(0, 0, step * 0.66, band * k * 0.25, 0, 0, Math.PI * 2); g.fill();
        g.restore(); s = 0; n++;
      }
      px = x; py = y;
    }
    oval(r0 + band); g.strokeStyle = hex(mix(col, 0x6a3a3a, 0.22)); g.lineWidth = 0.025 * k; g.stroke();
  });
  // the woven middle: faint rows of short dashes, a touch paler toward the centre
  const R = bands.length * band;
  oval(R); g.save(); g.clip();
  g.fillStyle = hex(field); g.fillRect(-c.width / 2, -c.height / 2, c.width, c.height);
  const row = 0.17 * k, dash = 0.34 * k;
  for (let y = -c.height / 2, j = 0; y < c.height / 2; y += row, j++) for (let x = -c.width / 2 + (j % 2) * dash * 0.5; x < c.width / 2; x += dash) {
    g.fillStyle = hex(mix(field, (j % 4 < 2) === (Math.round(x / dash) % 2 === 0) ? 0xffffff : 0x8a5a3a, 0.055));
    g.beginPath(); g.roundRect(x, y, dash * 0.86, row * 0.72, row * 0.3); g.fill();
  }
  g.restore();
  // one line of running stitch where the braid meets the middle
  oval(R + 0.13); g.setLineDash([0.16 * k, 0.12 * k]); g.lineCap = 'round'; g.strokeStyle = hex(stitch); g.lineWidth = 0.045 * k; g.stroke(); g.setLineDash([]);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8; tex.userData = { shared: true };
  texCache.set(key, tex);
  return tex;
}

export function playMat(w, d, { field = 0xf1e6cf, bands = [0xd9bd8f, 0xeee0c0, 0xe0c99e], edge = 0xc09a68, stitch = 0xfffaf0, band = 0.36, spots = [] } = {}) {
  const g = new T.Group();
  // the scalloped border under it: one loop of round bumps, evenly spaced along the oval
  const per = Math.PI * (3 * (w + d) / 2 - Math.sqrt((3 * w + d) * (w + 3 * d)) / 2);
  const n = Math.round(per / 0.62), pts = [], M = 900;
  let len = 0; const L = [0], at = (q) => { const t = (q / M) * Math.PI * 2; return [Math.cos(t) * (w / 2 - 0.05), Math.sin(t) * (d / 2 - 0.05)]; };
  for (let q = 1; q <= M; q++) { const a = at(q - 1), b = at(q); len += Math.hypot(b[0] - a[0], b[1] - a[1]); L.push(len); }
  for (let q = 0; q < M; q++) {
    const [x, y] = at(q), nx = x / (w * w), ny = y / (d * d), l = Math.hypot(nx, ny), b = 0.05 + 0.15 * Math.abs(Math.sin((L[q] / len) * n * Math.PI)) ** 0.6;
    pts.push(new T.Vector2(x + (nx / l) * b, y + (ny / l) * b));
  }
  const bg = new T.ExtrudeGeometry(new T.Shape(pts), { depth: 0.035, bevelEnabled: false, curveSegments: 1 });
  bg.rotateX(-Math.PI / 2);
  const border = new T.Mesh(bg, toon(edge));
  border.position.y = 0.008; border.receiveShadow = true;
  const cg = new T.CylinderGeometry(1, 1, matTop - 0.02, 96, 1, true), top = new T.CircleGeometry(1, 96);
  const side = new T.Mesh(cg, toon(mix(bands[0], 0x6a3a3a, 0.15)));
  side.scale.set(w / 2, 1, d / 2); side.position.y = 0.01 + (matTop - 0.02) / 2;
  const cloth = new T.Mesh(top, paintedCloth(matTexture(w, d, { field, bands, stitch, band })));
  cloth.rotation.x = -Math.PI / 2; cloth.scale.set(w / 2, d / 2, 1); cloth.position.y = matTop - 0.01;
  cloth.receiveShadow = true;
  g.add(border, side, cloth);
  g.userData.spots = spots.map(([x, z, r]) => {
    const m = new T.Mesh(new T.RingGeometry(r * 0.9, r, 40), new T.MeshBasicMaterial({ color: stitch, transparent: true, opacity: 0.75, depthWrite: false }));
    const fill = new T.Mesh(new T.CircleGeometry(r * 0.9, 40), new T.MeshBasicMaterial({ color: mix(field, 0x5a2f2a, 0.35), transparent: true, opacity: 0.22, depthWrite: false }));
    m.add(fill);
    m.rotation.x = -Math.PI / 2; m.position.set(x, matTop - 0.003, z); m.scale.y = 0.72;
    m.userData.noPoke = true;
    g.add(m);
    return m;
  });
  return g;
}
