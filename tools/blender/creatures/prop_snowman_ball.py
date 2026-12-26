"""prop_snowman_ball: the snowball she rolls (Snow friends). A ball of radius 1 about the origin, patted together by
hand: soft flat pats with cool blue dents between them, so it is plain to see that it is really rolling.
argMode 'tint' (the level's snow colour). Nothing stands out past radius 1.01; the front (+z) is kept smooth, because a
snowman's face lies there."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from snowkit import *
clay.BOX = (arr([-1.2, -1.2, -1.2]), arr([1.2, 1.2, 1.2]))

rng = np.random.default_rng(11)


def around(n, z_max, turn):
    """n directions spread evenly over the ball (a spiral, a little jittered), leaving out the face"""
    i = np.arange(n * 2) + 0.5
    y = 1 - i / n
    a = i * 2.39996 + turn
    r = np.sqrt(1 - y * y)
    V = np.stack([r * np.cos(a), y, r * np.sin(a)], 1) + rng.normal(size=(n * 2, 3)) * 0.13
    V /= np.linalg.norm(V, axis=1, keepdims=True)
    return V[V[:, 2] < z_max]


D = around(9, 0.8, 0.0)
H = rng.uniform(0.945, 0.972, len(D))
DENT = around(8, 0.74, 1.3)
SZ = rng.uniform(0.12, 0.2, len(DENT))


def ball(P):
    d = np.linalg.norm(P, axis=1) - 1.0
    for n, h in zip(D, H):              # each pat: a soft flat
        e = P @ n - h
        k = 0.05
        m = np.maximum(k - np.abs(d - e), 0) / k
        d = np.maximum(d, e) + m * m * k * 0.25
    for n, s in zip(DENT, SZ):          # and a finger dent here and there
        r = np.linalg.norm(P - n * 1.0, axis=1)
        d = d + 0.035 * np.exp(-(r / s) ** 2)
    return d


def dents(P, N):
    q = P / np.maximum(np.linalg.norm(P, axis=1, keepdims=True), 1e-6)
    out = np.full(len(P), 1e9)
    for i, (n, s) in enumerate(zip(DENT, SZ)):
        a = np.cross(n, arr([0.3, 1, 0.2])); a /= np.linalg.norm(a); b = np.cross(n, a)
        u, v = (q - n) @ a, (q - n) @ b
        t = np.arctan2(v, u)
        r = s * (0.8 + 0.16 * np.cos(2 * t + i) + 0.07 * np.cos(5 * t + 2 * i))
        out = np.minimum(out, np.where(q @ n > 0.5, np.hypot(u * 0.75, v * 1.15) - r * 0.95, 1e9))
    return out


c = Snow('prop_snowman_ball', base=0xffffff)
c.extras.update(outline=0.022, argMode='tint', argDefault=0xffffff)
c.bone('body', (0, 0, 0), (0, 0.5, 0))
c.part('ball', ball, bones='body', voxel=0.045, tris=3000, paints=[(0xd3ddf6, dents)])
c.build()
