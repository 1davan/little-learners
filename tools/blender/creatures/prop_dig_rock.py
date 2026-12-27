"""Dino dig: the stone the skeleton stands on, and two smaller ones. Modelled round the origin with a flat top at y = 0
(so whatever stands on it stands at y = 0), going down.
  skin      the long stone: flat top 5.0 x 2.2, 1.7 deep, in three soft layers like old rock
  small     a round stone, flat top 1.5 across (for Pip and the bucket)
  moss      moss cushions on the long stone's front edge; mossS on the small one"""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from dinokit import *

STONE, STONE_L, STONE_D, STONE_B = 0xb7aca6, 0xcdc4bd, 0x978b88, 0xa89c96
MOSS, MOSS_D = 0x93c55e, 0x74a94c


def slab(c, r, rnd, wob=0.05, ph=0.0):
    """a rounded, slightly uneven slab: half sizes r, corner radius rnd"""
    c, r = arr(c), arr(r)
    def f(P):
        q = P - c
        a = np.arctan2(q[:, 2] / r[2], q[:, 0] / r[0])
        w = 1 + wob * np.sin(a * 3 + ph) + wob * 0.6 * np.sin(a * 5 + ph * 2.3)
        k = np.abs(q / np.stack([w, np.ones_like(w), w], 1)) ** 1.0
        # an oval outline in plan, a rounded box in height
        rr = np.hypot(np.maximum(k[:, 0] - (r[0] - r[2]), 0), k[:, 2]) - (r[2] - rnd)
        dy = k[:, 1] - (r[1] - rnd)
        return np.minimum(np.maximum(rr, dy), 0) + np.hypot(np.maximum(rr, 0), np.maximum(dy, 0)) - rnd
    return f


clay.BOX = (arr([-3.6, -2.4, -2.2]), arr([3.6, 0.6, 2.2]))
c = Dino('prop_dig_rock', base=STONE)
c.extras['outline'] = 0.03
c.bone('body', (0, -1, 0), (0, 0, 0))
big = U(0.05, slab((0, -0.2, 0), (2.5, 0.2, 1.12), 0.13, 0.03, 0.4), slab((0.05, -0.62, 0), (2.6, 0.28, 1.2), 0.16, 0.035, 2.0), slab((-0.03, -1.3, 0), (2.72, 0.46, 1.3), 0.2, 0.03, 3.4))
c.part('rock', big, bones='body', voxel=0.075, tris=2600, paints=[
    (STONE_L, lambda P, N: np.maximum(-0.37 - P[:, 1], -1.0)),
    (STONE_B, lambda P, N: np.abs(P[:, 1] + 0.62 + 0.05 * np.sin(P[:, 0] * 2.2)) - 0.12),
    (STONE_D, lambda P, N: P[:, 1] + 1.02 + 0.08 * np.sin(P[:, 0] * 1.7 + 1)),
])
small = U(0.05, slab((0, -0.2, 0), (0.78, 0.2, 0.76), 0.13, 0.04, 1.0), slab((0.02, -0.75, 0), (0.86, 0.42, 0.84), 0.18, 0.045, 2.6), slab((0, -1.45, 0), (0.94, 0.42, 0.9), 0.2, 0.04, 0.2))
c.layer_part('small', 'small', small, 'body', STONE, voxel=0.06, tris=1100, paints=[(STONE_L, lambda P, N: -0.37 - P[:, 1]), (STONE_D, lambda P, N: P[:, 1] + 1.0 + 0.05 * np.sin(P[:, 0] * 4))])


def cushion(rock, blobs):
    """moss that lies on the rock: a thick skin of it, inside a few round patches"""
    fs = [ell((x, y, z), (r, 0.3, r * 0.8)) for x, y, z, r in blobs]
    return lambda P: smooth_and(rock(P) - 0.055 - 0.018 * np.sin(P[:, 0] * 9) * np.sin(P[:, 2] * 8), U(0.08, *fs)(P), 0.07)


def smooth_and(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.maximum(a, b) + h * h * k * 0.25


c.layer_part('moss', 'moss', cushion(big, [(-2.1, 0, 0.7, 0.42), (-1.7, 0, 0.98, 0.3), (2.2, 0, 0.55, 0.36), (1.95, -0.02, 0.9, 0.26), (-2.35, 0, -0.1, 0.3)]), 'body', MOSS, voxel=0.045, tris=900,
             paints=[(MOSS_D, lambda P, N: P[:, 1] + 0.12)])
c.layer_part('mossS', 'mossS', cushion(small, [(0.55, 0, 0.42, 0.26), (0.7, 0, 0.1, 0.2)]), 'body', MOSS, voxel=0.04, tris=300, paints=[(MOSS_D, lambda P, N: P[:, 1] + 0.12)])
c.build()
