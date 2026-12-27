"""Dino dig: the pail for everything in the sand that is not a bone. Stands on y = 0, 0.84 tall and wide
(1.9 across the rim), so that all five toys stay in sight; the front (+z) carries a painted star.
  skin      the tin pail: tapered wall, floor, rolled rim, foot ring
  star      a cream star on the front
  handle    the rope handle, lying back against the rim, in its two ears
  fill      the sand the toys sit in, heaped toward the back"""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from dinokit import *

RED, RED_D, CREAM, ROPE = 0xff7a5c, 0xe05f46, 0xfff0d0, 0xd9ac6c
SAND, SAND_D = 0xe0b478, 0xc08c54
H = 0.84
rad = lambda y: 0.7 + 0.18 * (y / H)


def wall(P):
    r = np.hypot(P[:, 0], P[:, 2])
    side = np.abs(r - rad(P[:, 1]) + 0.032) - 0.032
    return np.maximum(side, np.maximum(0.02 - P[:, 1], P[:, 1] - H))


def disc(y, r, half):
    return lambda P: np.maximum(np.hypot(P[:, 0], P[:, 2]) - r, np.abs(P[:, 1] - y) - half)


def ring(y, r, t):
    return lambda P: np.hypot(np.hypot(P[:, 0], P[:, 2]) - r, P[:, 1] - y) - t


def star(P):
    """five points, lying on the wall like a sticker"""
    x, y = P[:, 0] / 0.9, P[:, 1] - 0.42
    a = np.abs((np.arctan2(x, y) + np.pi / 5) % (2 * np.pi / 5) - np.pi / 5) / (np.pi / 5)
    flat = np.hypot(x, y) - (0.225 - 0.105 * a)
    r = np.hypot(P[:, 0], P[:, 2])
    return np.maximum(np.maximum(flat * 0.8, np.abs(r - rad(P[:, 1]) - 0.004) - 0.018), 0.1 - P[:, 2])


clay.BOX = (arr([-1.2, -0.1, -1.3]), arr([1.2, 1.3, 1.2]))
c = Dino('prop_dig_pail', base=RED)
c.extras['outline'] = 0.024
c.bone('body', (0, 0, 0), (0, 0.5, 0))
c.part('pail', U(0.02, wall, ring(H, rad(H) + 0.007, 0.05), ring(0.04, 0.705, 0.036)), bones='body', voxel=0.034, tris=2300, paints=[
    (RED_D, lambda P, N: P[:, 1] - 0.13),
    (RED_D, lambda P, N: np.maximum(np.hypot(P[:, 0], P[:, 2]) - rad(P[:, 1]) + 0.045, P[:, 1] - H + 0.05)),
    (CREAM, lambda P, N: H - 0.05 - P[:, 1]),
])
arc = [(0.95 * np.cos(t), H - 0.03 - 0.16 * np.sin(t), -0.99 * np.sin(t)) for t in np.linspace(0, np.pi, 11)]
ears = [ell((x, H - 0.04, 0), (0.07, 0.08, 0.08)) for x in (0.94, -0.94)]
c.layer_part('handle', 'handle', U(0.02, tube(arc, [0.034] * 11), *ears), 'body', ROPE, voxel=0.024, tris=620)
c.layer_part('star', 'star', star, 'body', CREAM, voxel=0.016, tris=420)
top = lambda P: 0.56 - 0.13 * P[:, 2] + 0.035 * np.sin(P[:, 0] * 5 + 1) * np.cos(P[:, 2] * 4) - 0.1 * step(0.55, 0.85, np.hypot(P[:, 0], P[:, 2]))
fill = lambda P: np.maximum(np.maximum(np.hypot(P[:, 0], P[:, 2]) - rad(P[:, 1]) + 0.035, (P[:, 1] - top(P)) * 0.9), 0.3 - P[:, 1])
c.layer_part('fill', 'fill', fill, 'body', SAND, voxel=0.05, tris=700, paints=[(SAND_D, lambda P, N: 0.76 - np.hypot(P[:, 0], P[:, 2]))])
c.build()
