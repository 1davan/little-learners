// The friends' silly walks. A walk moves its friend along the line she drew (tracks.js drives s along the path); the
// silliness is a pose on top (creature.js: userData.pose), so the feet stay on the ground and the gait goes on underneath.
//   speed   ground units a second;  size  how big this friend stands in the game
//   act(p, o, w)   p = seconds of walking, o = the pose to write, w = 0..1 how much (eases in and out)
const S = Math.sin, TAU = Math.PI * 2;
export const WHO = {
  duck: { size: 0.56, name: 'a duck', call: 'quack', speed: 3.4,
    act: (p, o, w) => { o.rz = 0.2 * S(p * 9) * w; o.up = (0.75 + 0.35 * S(p * 18)) * w; o.hy = -0.35 * S(p * 9) * w; } },
  bear: { size: 0.62, name: 'a bear', call: 'mmm', speed: 3.0, back: true,
    act: (p, o, w) => { o.up = 1.1 * w; o.fwd = 0.5 * S(p * 8) * w; o.bz = 0.16 * S(p * 8) * w; o.by = 0.05 * Math.abs(S(p * 8)) * w; } },
  rex: { size: 0.62, name: 'a T-rex', call: 'giggle', speed: 3.0,
    act: (p, o, w) => { o.y = 0.16 * Math.abs(S(p * 7)) * w; o.k = 0.07 * S(p * 14) * w; o.bx = -0.12 * w; o.hx = 0.22 * S(p * 14) * w; o.up = 0.9 * w; } },
  bunny: { size: 0.6, name: 'a bunny', call: 'squeak', speed: 3.5,
    act: (p, o, w) => { const q = (p * 1.35) % 1, a = Math.max(0, (q - 0.18) / 0.82), n = Math.floor(p * 1.35); o.y = 0.85 * 4 * a * (1 - a) * w; o.k = (q < 0.18 ? -0.16 * S((q / 0.18) * Math.PI) : 0.06) * w; o.ry = n % 2 ? TAU * a * a * (3 - 2 * a) * w : 0; o.up = 0.8 * S(a * Math.PI) * w; } },
  dinobaby: { size: 0.95, name: 'a baby dino', call: 'cheep', speed: 3.0,
    act: (p, o, w) => { o.rz = 0.26 * S(p * 7.5) * w; o.y = 0.22 * Math.abs(S(p * 7.5)) * w; o.up = 1.1 * w; o.hz = -0.2 * S(p * 7.5) * w; } },
  trike: { size: 0.58, name: 'a triceratops', call: 'trumpetHi', speed: 2.9,
    act: (p, o, w) => { const q = (p / 1.5) % 1, e = q < 0.6 ? 0 : (q - 0.6) / 0.4; o.ry = TAU * e * e * (3 - 2 * e) * w; o.y = 0.3 * S(e * Math.PI) * w; o.hx = 0.18 * S(p * 9) * w; o.frill = 0.14 * S(p * 9) * w; } },
  stego: { size: 0.62, name: 'a stegosaurus', call: 'mmm', speed: 2.8,
    act: (p, o, w) => { o.byaw = 0.3 * S(p * 9) * w; o.bz = 0.12 * S(p * 9 + 1.2) * w; o.hy = -0.4 * S(p * 9) * w; o.by = 0.05 * Math.abs(S(p * 9)) * w; } },
  longneck: { size: 0.48, name: 'a longneck', call: 'mmm', speed: 2.8,
    act: (p, o, w) => { o.neck = (0.35 + 0.4 * S(p * 6)) * w; o.hz = 0.3 * S(p * 6 + 0.8) * w; o.hy = 0.5 * S(p * 3) * w; o.y = 0.07 * Math.abs(S(p * 6)) * w; } },
};
export const KEYS = ['y', 'k', 'rx', 'ry', 'rz', 'by', 'bx', 'byaw', 'bz', 'hx', 'hy', 'hz', 'up', 'fwd', 'neck', 'frill'];
