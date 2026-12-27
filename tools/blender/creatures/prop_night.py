"""Goodnight animals (Snow Island): the bits of the village the homes stand in.
  prop_night_pond     a frozen pond with a rim of piled snow, a lantern on a post at the back (layers: skin, lamp, bulb)
  prop_night_steps    log steps up the snow face to the ledge: foot at z = 0, top at y = 2.1, z = -1.5
  prop_night_sign_*   a little wooden door sign on a post with the owner's face: penguin fox bear seal bunny owl
All stand on y = 0, front +z. ONLY=pond,fox builds some of them."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from snowkit import *

SNOW, SHADE = 0xf4f7ff, (0.60, 0.67, 0.95)
WOOD, WOOD_D, IRON = 0xc98f5c, 0x8f5f45, 0x4a4263
ONLY = [k for k in os.environ.get('ONLY', '').split(',') if k]


def start(who, base, lo=(-2.3, -0.3, -2.3), hi=(2.3, 3.0, 2.3), ink=0.024):
    clay.BOX = (arr(lo), arr(hi))
    c = Snow('prop_night_' + who, base=base)
    c.extras['outline'] = ink
    c.dark = (0.95, 1.0, 0.7)
    return c


def finish(c):
    c.bone('body', (0, 0, 0), (0, 1, 0))
    c.build()


def ground(f, k=0.04):
    return sub(k, f, lambda P: P[:, 1] + 0.05)


def pond():
    c = start('pond', SNOW)
    c.shade = under(0.6, SHADE, top=0.6, low=-0.4)
    def polar(P):
        a = np.arctan2(P[:, 0], P[:, 2])
        return np.hypot(P[:, 0], P[:, 2]), a, 1.72 + 0.07 * np.sin(a * 3 + 0.7) + 0.045 * np.sin(a * 5 + 2)
    def rim(P):
        r, a, e = polar(P)
        h = 0.17 + 0.05 * np.sin(a * 4 + 1) + 0.035 * np.sin(a * 9) - 0.05 * step(0.5, 1.0, np.cos(a))
        return np.hypot(r - e, (P[:, 1] - 0.05) * 1.0) - h
    c.part('rim', ground(rim), bones='body', voxel=0.045, tris=1500)
    c.layer('ice', base=0x8cc7f2)
    ice = lambda P: np.maximum(polar(P)[0] - polar(P)[2], np.abs(P[:, 1] - 0.05) - 0.05)
    # the marks of skates: a few long loops, and a paler shore
    arcs = [((0.1, 0.0), 1.12, 0.3, 2.9), ((-0.1, 0.1), 0.72, 2.6, 5.4), ((0.3, -0.2), 0.95, 3.6, 5.9), ((-0.2, 0.3), 1.0, 5.6, 7.6)]
    def marks(P, N):
        d = np.full(len(P), 9.0)
        for (x, z), r, a0, a1 in arcs:
            q, a = np.hypot(P[:, 0] - x, P[:, 2] - z), np.mod(np.arctan2(P[:, 0] - x, P[:, 2] - z) - a0, 2 * math.pi) + a0
            end = np.minimum(a - a0, a1 - a)
            d = np.minimum(d, np.maximum(np.abs(q - r) - 0.022 * np.sqrt(np.clip(end * 2, 0.02, 1)), -end))
        return d
    shore = lambda P, N: polar(P)[2] - 0.36 - 0.05 * np.sin(polar(P)[1] * 7) - polar(P)[0]
    c.part('ice', ice, bones='body', voxel=0.05, tris=700, paints=[(0xb9e0fa, shore, 0.1), (0xe6f5ff, marks, 0.05)])
    # the lantern at the back
    x, z = 1.48, -1.55          # (outside the circle they skate in: nobody brushes the lamp)
    c.layer('lamp', base=WOOD)
    c.part('post', tube([(x, -0.05, z), (x + 0.02, 0.8, z), (x, 1.62, z)], [0.085, 0.07, 0.06], 8), bones='body', voxel=0.03, tris=260)
    c.part('arm', tube([(x, 1.5, z), (x, 1.66, z + 0.12), (x, 1.66, z + 0.3), (x, 1.56, z + 0.34)], [0.045, 0.045, 0.038, 0.03], 14), bones='body', voxel=0.022, tris=260, base=IRON)
    c.part('cap', U(0.015, cone((x, 1.52, z + 0.34), (x, 1.58, z + 0.34), 0.12, 0.03), ell((x, 1.5, z + 0.34), (0.18, 0.045, 0.18)), ell((x, 1.2, z + 0.34), (0.11, 0.035, 0.11))), bones='body', voxel=0.022, tris=360, base=IRON)
    c.part('hat', ell((x, 1.68, z), (0.12, 0.07, 0.12)), bones='body', voxel=0.03, tris=140, base=SNOW)
    c.layer('bulb', base=0xffffff)
    c.part('glass', ell((x, 1.35, z + 0.34), (0.145, 0.165, 0.145)), bones='body', voxel=0.024, tris=240)
    c.layer('skin')
    c.anchor('lamp', (x, 1.35, z + 0.34))
    finish(c)


def steps():
    c = start('steps', SNOW, (-1.6, -0.3, -2.4), (1.6, 2.6, 0.6))
    c.shade = under(0.6, SHADE, top=0.6, low=-0.4)
    n, H, D = 5, 1.86, 0.85
    at = [(H * (i + 0.45) / n, -D * i / (n - 1)) for i in range(n)]
    logs = [tube([(-0.80 - 0.05 * math.sin(i * 2.3), y, z), (0, y + 0.02 * math.sin(i * 1.7), z + 0.015), (0.80 + 0.05 * math.sin(i * 3.1), y, z)], [0.165, 0.172, 0.16], 6) for i, (y, z) in enumerate(at)]
    # behind every log its tread of trodden snow, packed level with the top of it and banked out at the sides
    def snow(P):
        d = np.full(len(P), 9.0)
        for i, (y, z) in enumerate(at):
            side = np.abs(P[:, 0]) - 1.0 - 0.10 * np.sin(z * 5 + 2 * np.sign(P[:, 0])) + 0.22 * (P[:, 1] - y)
            q = np.stack([side, P[:, 1] - y - 0.07, P[:, 2] - z + 0.03], 1) + 0.07
            d = np.minimum(d, np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - 0.07)
        return np.maximum(d, -2.1 - P[:, 2])
    foot = [ell((s * 1.0, 0.02, 0.05), (0.42, 0.2, 0.4)) for s in (-1, 1)]
    c.part('snow', ground(U(0.10, snow, *foot)), bones='body', voxel=0.045, tris=1700)
    end = lambda P, N: 0.8 - np.abs(N[:, 0])
    ring = lambda P, N: np.maximum(end(P, N), np.abs(np.min([np.hypot(P[:, 1] - y, P[:, 2] - z) for y, z in at], axis=0) - 0.085) - 0.02)
    c.part('logs', U(0.0, *logs), bones='body', voxel=0.036, tris=1300, base=0xa8744f, paints=[(0xe3b881, end), (0xb98459, ring)])
    finish(c)


# ---------------- door signs ----------------
CY = 1.06          # the middle of the board
F = 0.075          # its front


DISC = dict(penguin=0xcfe9ff, fox=0xffefcf, bear=0x7c9cf0, seal=0xfff0d0, bunny=0x8fcf86, owl=0xffe6ae)   # behind each face, so it reads in the dark
def sign(who, face):
    c = start('sign_' + who, WOOD, (-0.7, -0.2, -0.4), (0.7, 2.1, 0.6), 0.02)
    c.part('post', tube([(0, -0.1, -0.03), (0.015, 0.4, -0.03), (0, 0.85, -0.03)], [0.066, 0.058, 0.055], 8), bones='body', voxel=0.026, tris=110, base=WOOD_D)
    board = lambda P: np.maximum(np.hypot(P[:, 0], P[:, 1] - CY) - 0.40 - 0.012 * np.sin(np.arctan2(P[:, 0], P[:, 1] - CY) * 6), np.abs(P[:, 2]) - F)
    c.part('board', board, bones='body', voxel=0.03, tris=340, paints=[(DISC[who], lambda P, N: np.maximum(np.hypot(P[:, 0], P[:, 1] - CY) - 0.33, F * 0.5 - P[:, 2]), 0.02)])
    c.part('snow', sub(0.03, ell((0, CY - 0.02, 0), (0.45, 0.47, 0.13)), lambda P: P[:, 1] - CY - 0.30 - 0.05 * np.sin(P[:, 0] * 14 + 1)), bones='body', voxel=0.028, tris=200, base=SNOW)
    face(c)
    finish(c)


def eyes(x, y, r=0.034):
    return lambda P, N: np.minimum(np.hypot(P[:, 0] - x, P[:, 1] - y), np.hypot(P[:, 0] + x, P[:, 1] - y)) - r


INKC = 0x33253a
P2 = lambda x, y, rx, ry: (lambda P, N: (np.hypot((P[:, 0] - x) / rx, (P[:, 1] - y) / ry) - 1) * min(rx, ry))
BOTH = lambda x, y, rx, ry: (lambda P, N: (np.hypot((np.abs(P[:, 0]) - x) / rx, (P[:, 1] - y) / ry) - 1) * min(rx, ry))


def head(c, col, r=(0.235, 0.21, 0.10), y=-0.02, ears=(), paints=(), eye=(0.095, 0.03), tris=520):
    f = U(0.02, ell((0, CY + y, F), r), *ears)
    c.part('head', f, bones='body', voxel=0.02, tris=tris, base=col, paints=[*paints, (INKC, eyes(eye[0], CY + y + eye[1]), 0.02)])


def nose(c, col, y, r=(0.036, 0.028, 0.03), z=0.10):
    c.part('nose', ell((0, CY + y, F + z), r), bones='body', voxel=0.014, tris=70, base=col)


def penguin(c):
    head(c, 0x2c3f86, paints=[(0xffffff, lambda P, N: np.minimum(BOTH(0.085, CY - 0.01, 0.095, 0.105)(P, N), P2(0, CY - 0.10, 0.15, 0.10)(P, N)), 0.03)])
    nose(c, 0xffa336, -0.045, (0.055, 0.032, 0.05))


def fox(c):
    e = [Leaf([(s * 0.12, CY + 0.08, F), (s * 0.18, CY + 0.2, F), (s * 0.215, CY + 0.31, F)], [0.075, 0.062, 0.016], [0.045, 0.04, 0.02]) for s in (-1, 1)]
    head(c, 0xf2702e, ears=e, paints=[(0xfff6ea, BOTH(0.15, CY - 0.115, 0.13, 0.085), 0.03), (0x4b2a33, BOTH(0.215, CY + 0.30, 0.05, 0.055), 0.03)])
    nose(c, INKC, -0.07)


def bear(c):
    e = [ell((s * 0.165, CY + 0.15, F - 0.01), (0.075, 0.075, 0.05)) for s in (-1, 1)]
    head(c, 0xf3f5ff, ears=e, paints=[(0xb9c0de, BOTH(0.165, CY + 0.155, 0.04, 0.04), 0.03)])
    c.part('muzzle', ell((0, CY - 0.085, F + 0.075), (0.09, 0.065, 0.05)), bones='body', voxel=0.018, tris=110, base=0xffffff)
    nose(c, INKC, -0.055, (0.042, 0.03, 0.03), 0.12)


def seal(c):
    head(c, 0x8ea2cf, r=(0.245, 0.225, 0.10), paints=[(0xffffff, BOTH(0.085, CY + 0.10, 0.025, 0.02), 0.02)], eye=(0.105, 0.02))
    c.part('muzzle', U(0.02, *[ell((s * 0.045, CY - 0.09, F + 0.08), (0.062, 0.05, 0.045)) for s in (-1, 1)]), bones='body', voxel=0.016, tris=150, base=0xdbe3f7)
    nose(c, INKC, -0.05, (0.036, 0.026, 0.026), 0.115)


def bunny(c):
    e = [Leaf([(s * 0.075, CY + 0.08, F), (s * 0.095, CY + 0.26, F), (s * 0.12, CY + 0.42, F)], [0.05, 0.062, 0.03], [0.04, 0.036, 0.022]) for s in (-1, 1)]
    head(c, 0xfbf7ff, y=-0.06, ears=e, paints=[(0xff9fb8, lambda P, N: (np.hypot((np.abs(P[:, 0]) - 0.075 - 0.13 * (P[:, 1] - CY - 0.08)) / 0.026, (P[:, 1] - CY - 0.27) / 0.11) - 1) * 0.026, 0.03)])
    nose(c, 0xff8aa8, -0.09, (0.03, 0.022, 0.024))


def owl(c):
    e = [Leaf([(s * 0.13, CY + 0.07, F), (s * 0.17, CY + 0.19, F), (s * 0.2, CY + 0.28, F)], [0.065, 0.045, 0.014], [0.04, 0.034, 0.018]) for s in (-1, 1)]
    head(c, 0x8f5f43, ears=e, r=(0.24, 0.225, 0.10), paints=[(0xf8e6c2, BOTH(0.092, CY - 0.005, 0.098, 0.105), 0.03)], eye=(0.09, 0.015))
    nose(c, 0xffb43a, -0.075, (0.034, 0.05, 0.04))


JOBS = dict(pond=pond, steps=steps, **{k: (lambda f=f, k=k: sign(k, f)) for k, f in dict(penguin=penguin, fox=fox, bear=bear, seal=seal, bunny=bunny, owl=owl).items()})
for name, fn in JOBS.items():
    if not ONLY or name in ONLY:
        fn()
