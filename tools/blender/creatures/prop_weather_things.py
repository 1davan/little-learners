"""Things on the little round hill (Weather maker): 
  prop_weather_washing  layers shirt, shorts, sock, towel: each hangs from (0, 0, 0) on its line, about 1 tall, facing +z, with pegs
  prop_weather_post     a wooden clothes post, 2.6 tall, hook for the line at anchor 'line'
  prop_weather_sledge   a wooden sledge pointing +z: seat top at y 0.4, 0.9 wide, 1.7 long, red runners that curl up in front
ONLY=washing builds some."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from snowkit import *
ONLY = [k for k in os.environ.get('ONLY', '').split(',') if k]


def poly2(pts):
    """signed distance to a polygon in (x, y)"""
    Q = [arr(p) for p in pts]; n = len(Q)
    def f(q):
        d = np.full(len(q), 1e9); inn = np.zeros(len(q), bool)
        for i in range(n):
            a, b = Q[i], Q[(i + 1) % n]; e = b - a
            t = np.clip(((q - a) @ e) / (e @ e), 0, 1)
            d = np.minimum(d, np.linalg.norm(q - a - t[:, None] * e, axis=1))
            up = (a[1] <= q[:, 1]) != (b[1] <= q[:, 1])
            x = a[0] + (q[:, 1] - a[1]) / (e[1] if e[1] else 1e-9) * e[0]
            inn ^= up & (q[:, 0] < x)
        return np.where(inn, -d, d)
    return f


def fold(P, k=0.035, f=8.0):
    return k * np.sin(P[:, 0] * f + 0.6) * step(0.0, -0.7, P[:, 1])


def cloth(pts, thick=0.045, r=0.05, k=0.035, f=8.0):
    s = poly2(pts)
    def g(P):
        d = s(P[:, :2]) + r
        z = np.abs(P[:, 2] - fold(P, k, f)) - thick + r * 0.8
        return (np.minimum(np.maximum(d, z), 0) + np.hypot(np.maximum(d, 0), np.maximum(z, 0)) - r * 0.8) * 0.92
    return g


def peg(x):
    return U(0.0, ell((x, 0.0, 0.0), (0.045, 0.13, 0.085)))


def washing():
    clay.BOX = (arr([-0.9, -1.4, -0.4]), arr([0.9, 0.4, 0.4]))
    c = Snow('prop_weather_washing', base=0xff7a6b)
    c.extras.update(outline=0.02)
    c.bone('body', (0, -1, 0), (0, 0, 0))
    WOOD = 0xe9b36d
    def pegs(xs):
        for i, x in enumerate(xs):
            c.part('peg%d' % i, peg(x), bones='body', voxel=0.024, tris=150, base=WOOD)
    bands = lambda y0, n, w, gap: (lambda P, N: np.min([np.abs(P[:, 1] - (y0 - i * gap)) - w for i in range(n)], axis=0))
    # shirt (the skin): hangs by its shoulders
    shirt = [(-0.2, 0.0), (-0.36, 0.0), (-0.66, -0.2), (-0.53, -0.45), (-0.38, -0.34), (-0.4, -1.0), (0.4, -1.0), (0.38, -0.34), (0.53, -0.45), (0.66, -0.2), (0.36, 0.0), (0.2, 0.0), (0.1, -0.11), (-0.1, -0.11)]
    c.part('shirt', cloth(shirt), bones='body', voxel=0.026, tris=1500, paints=[(0xfff3df, every(bands(-0.5, 3, 0.045, 0.19), lambda P, N: np.abs(P[:, 0]) - 0.6), 0.04)])
    pegs((-0.29, 0.29))
    c.layer('shorts', base=0x4f9be8)
    sh = [(-0.4, 0.0), (0.4, 0.0), (0.5, -0.72), (0.08, -0.74), (0.0, -0.36), (-0.08, -0.74), (-0.5, -0.72)]
    c.part('shorts', cloth(sh), bones='body', voxel=0.026, tris=1200, paints=[(0xffe07a, lambda P, N: np.minimum(np.abs(P[:, 1] + 0.05) - 0.045, np.abs(P[:, 1] + 0.64) - 0.035), 0.04)])
    pegs((-0.3, 0.3))
    c.layer('sock', base=0xffcf4a)
    so = [(-0.13, 0.0), (0.13, 0.0), (0.13, -0.5), (0.36, -0.62), (0.38, -0.8), (0.2, -0.86), (-0.1, -0.76), (-0.16, -0.6)]
    c.part('sock', cloth(so, thick=0.06, r=0.06, k=0.015), bones='body', voxel=0.024, tris=800, paints=[(0xff7fa6, lambda P, N: np.minimum(np.minimum(np.abs(P[:, 1] + 0.07) - 0.05, np.abs(P[:, 1] + 0.27) - 0.04), 0.23 - P[:, 0]), 0.035)])
    pegs((0.0,))
    c.layer('towel', base=0x8fdcc0)
    to = [(-0.42, 0.0), (0.42, 0.0), (0.42, -1.12), (-0.42, -1.12)]
    c.part('towel', cloth(to), bones='body', voxel=0.026, tris=1300, paints=[(0xffffff, lambda P, N: np.minimum(np.abs(P[:, 1] + 0.88) - 0.05, np.abs(P[:, 1] + 0.2) - 0.05), 0.04)])
    pegs((-0.32, 0.32))
    c.layer('skin')
    c.build()


def post():
    clay.BOX = (arr([-0.8, -0.4, -0.5]), arr([0.8, 3.0, 0.5]))
    c = Snow('prop_weather_post', base=0xc98d5a)
    c.extras.update(outline=0.022)
    c.bone('body', (0, 0, 0), (0, 1, 0))
    pole = tube([(0.0, -0.25, 0), (0.02, 0.8, 0), (-0.01, 1.7, 0), (0, 2.52, 0)], [0.125, 0.11, 0.1, 0.1], 30)
    knot = lambda P: np.abs(np.sin(P[:, 1] * 2.1 + np.arctan2(P[:, 0], P[:, 2]) * 0.5)) - 0.12
    c.part('pole', groove(groove(pole, (0.03, 0.4, 0.11), (0.0, 1.0, 0.11), 0.016, 0.025), (-0.05, 1.3, 0.09), (-0.03, 1.9, 0.09), 0.014, 0.022), bones='body', voxel=0.034, tris=800)
    c.part('knob', ell((0, 2.62, 0), (0.15, 0.14, 0.15)), bones='body', voxel=0.03, tris=300, base=0xff7a6b)
    c.part('hook', tube([(0, 2.3, 0.08), (0, 2.28, 0.2), (0, 2.36, 0.22)], [0.03, 0.03, 0.025], 8), bones='body', voxel=0.018, tris=160, base=0x8a93a6)
    c.anchor('line', (0, 2.31, 0.18), bone='body')
    c.build()


def sledge():
    clay.BOX = (arr([-0.8, -0.2, -1.3]), arr([0.8, 1.1, 1.5]))
    c = Snow('prop_weather_sledge', base=0xe0a468)
    c.extras.update(outline=0.022)
    c.bone('body', (0, 0, 0), (0, 0.6, 0))
    def plank(x, w=0.13):
        def f(P):
            q = np.abs(P - arr([x, 0.355, -0.02])) - arr([w, 0.045, 0.78]) + 0.035
            return np.minimum(q.max(1), 0) + np.linalg.norm(np.maximum(q, 0), axis=1) - 0.035
        return groove(f, (x + 0.02, 0.4, -0.6), (x - 0.02, 0.4, 0.5), 0.008, 0.016)
    for i, x in enumerate((-0.31, 0.0, 0.31)):
        c.part('plank%d' % i, plank(x), bones='body', voxel=0.03, tris=340, base=(0xe7ad72, 0xf0bd84, 0xe0a468)[i])
    for i, z in enumerate((-0.5, 0.42)):
        c.part('bar%d' % i, U(0.02, cone((-0.44, 0.27, z), (0.44, 0.27, z), 0.05), cone((-0.41, 0.27, z), (-0.41, 0.09, z), 0.045), cone((0.41, 0.27, z), (0.41, 0.09, z), 0.045)), bones='body', voxel=0.028, tris=420, base=0xb9774a)
    run = tube([(0.41, 0.06, -0.92), (0.41, 0.055, -0.3), (0.41, 0.055, 0.5), (0.41, 0.14, 0.98), (0.41, 0.42, 1.18), (0.41, 0.62, 1.02)], [0.05, 0.055, 0.055, 0.055, 0.052, 0.045], 40)
    c.part('runner', run, bones='body', voxel=0.028, tris=700, base=0xf0564e, mirror=False)
    c.part('runner2', mirrored(run), bones='body', voxel=0.028, tris=700, base=0xf0564e)
    c.part('front', cone((-0.41, 0.5, 1.15), (0.41, 0.5, 1.15), 0.045), bones='body', voxel=0.026, tris=220, base=0xb9774a)
    c.build()


for n, f in (('washing', washing), ('post', post), ('sledge', sledge)):
    if not ONLY or n in ONLY:
        f()
