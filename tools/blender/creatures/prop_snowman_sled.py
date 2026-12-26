"""prop_snowman_sled: the wooden sledge that brings the snowman's things (Snow friends). It stands sideways: 3.4 long
in x, 1.0 deep in z, runners on y = 0, the top of the deck at y 0.40. Layers: 'runner' (red) and 'rope'."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from snowkit import *
clay.BOX = (arr([-2.3, -0.1, -0.8]), arr([2.5, 1.1, 0.9]))
WOOD, GRAIN, DARK = 0xe6ac68, 0xcf8f4e, 0xb87a42


def plank(c, h, r=0.03):
    c, h = arr(c), arr(h)
    def f(P):
        q = np.abs(P - c) - h + r
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
    return f


c = Snow('prop_snowman_sled', base=WOOD)
c.extras.update(outline=0.022)
c.bone('body', (0, 0, 0), (0, 0.5, 0))
for i, (z, a, b) in enumerate(((-0.335, -1.62, 1.6), (0.0, -1.7, 1.7), (0.335, -1.62, 1.6))):
    m, h = (a + b) / 2, (b - a) / 2
    grain = lambda P, N, z=z, i=i: np.min([np.abs(P[:, 2] - z - o - 0.018 * np.sin(P[:, 0] * w + i * 2 + o * 40)) - 0.007 for o, w in ((-0.07, 1.7), (0.055, 2.3))], axis=0) + 0.02 * step(0.25, 0.6, np.sin(P[:, 0] * 2.1 + i * 1.9))
    knots = lambda P, N, z=z, i=i: np.hypot((P[:, 0] - (-0.9 + i * 0.8)) * 0.7, P[:, 2] - z - 0.02) - 0.03
    c.part('slat%d' % i, plank((m, 0.355, z), (h, 0.047, 0.152)), bones='body', voxel=0.03, tris=620, paints=[(GRAIN, grain), (DARK, knots)])
for x in (-1.15, 0.0, 1.15):            # the cross bars and their legs
    legs = [plank((x, 0.21, s * 0.36), (0.055, 0.12, 0.045), 0.02) for s in (-1, 1)]
    c.part('bar', U(0.02, plank((x, 0.285, 0), (0.075, 0.035, 0.46), 0.02), *legs), bones='body', voxel=0.028, tris=420, base=DARK)
c.layer('runner', base=0xe8574f)
for s in (-1, 1):
    run = tube([(-1.75, 0.13, s * 0.37), (-1.5, 0.062, s * 0.37), (-0.5, 0.055, s * 0.37), (0.8, 0.055, s * 0.37), (1.55, 0.07, s * 0.37), (1.95, 0.24, s * 0.37), (2.02, 0.52, s * 0.37), (1.83, 0.66, s * 0.37), (1.7, 0.55, s * 0.37)],
               [0.045, 0.052, 0.054, 0.054, 0.054, 0.052, 0.05, 0.046, 0.04], 60)
    c.part('run%d' % s, run, bones='body', voxel=0.026, tris=1000)
c.layer('rope', base=0xfff0d2)
c.part('rope', U(0.01, tube([(1.98, 0.42, -0.37), (2.12, 0.3, -0.2), (2.16, 0.27, 0.0), (2.12, 0.3, 0.2), (1.98, 0.42, 0.37)], [0.026] * 5, 30), ell((1.99, 0.43, -0.37), (0.06, 0.05, 0.05)), ell((1.99, 0.43, 0.37), (0.06, 0.05, 0.05))), bones='body', voxel=0.02, tris=500)
c.build()
