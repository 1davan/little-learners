"""Everything to dress a snowman (Snow friends): prop_snowman_eye, _carrot, _button, _arm, _hat1 (top hat), _hat2
(bobble hat), _hat3 (bucket on its head), _scarf1 (two tails), _scarf2 (chunky, tied in a knot), _scarf3 (bow tie).
Each is its own model with argMode 'tint': propModel(kind, { tint }) colours the cloth, and the layer 'trim' (bands, bobble,
fringe, handle) keeps its own colours. Without a tint each comes in its own good colour.
Fitted to a snowman whose head is a ball of radius 0.5 (scale with the ball):
  hats    origin = the point on the head they sit round, 0.3 above the ball's centre; +y up out of the head
  scarves origin = the middle of the neck, where head and body meet; ring for a neck of radius 0.36 (0.4 outside the snow)
  eye, button, carrot   origin = on the snow, +z out of it;   arm   origin = on the snow, reaching out along +x and up
ONLY=eye,hat1 builds some of them."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from snowkit import *
clay.BOX = (arr([-1.3, -1.0, -1.1]), arr([1.6, 1.4, 1.3]))
ONLY = [k for k in os.environ.get('ONLY', '').split(',') if k]
WHITE = 0xffffff


def start(name, tint, outline=0.02, base=WHITE):
    c = Snow('prop_snowman_' + name, base=base)
    c.extras.update(outline=outline, argMode='tint', argDefault=tint)
    c.bone('body', (0, 0, 0), (0, 0.5, 0))
    return c


def rev(pts, k=0.03):
    """a solid of revolution about y from an outline [(r, y) ...], corners softened by k"""
    Q = [arr(p) for p in pts]
    n = len(Q)
    def f(P):
        q = np.stack([np.hypot(P[:, 0], P[:, 2]), P[:, 1]], 1)
        d = np.full(len(P), 1e9); inn = np.zeros(len(P), bool)
        for i in range(n):
            a, b = Q[i], Q[(i + 1) % n]
            e = b - a
            t = np.clip(((q - a) @ e) / (e @ e), 0, 1)
            d = np.minimum(d, np.linalg.norm(q - a - t[:, None] * e, axis=1))
            up = (a[1] <= q[:, 1]) != (b[1] <= q[:, 1])
            x = a[0] + (q[:, 1] - a[1]) / (e[1] if e[1] else 1e-9) * e[0]
            inn ^= up & (q[:, 0] < x)
        return np.where(inn, -d, d) - k
    return f


def tilt(f, deg, at=(0, 0, 0)):
    R = rot(deg)
    return lambda P: f((P - arr(at)) @ R + arr(at))


HEADBALL = ell((0, -0.3, 0), (0.5, 0.5, 0.5))


def eye():
    c = start('eye', 0x3a3346, 0.014)
    def f(P):       # a lump of coal: round, with a few soft facets
        d = ell((0, 0, 0.012), (0.068, 0.082, 0.05))(P)
        for n, h in (((0.5, 0.6, 0.62), 0.054), ((-0.7, 0.1, 0.7), 0.053), ((0.2, -0.75, 0.63), 0.055), ((0.85, -0.2, 0.5), 0.06)):
            d = np.maximum(d, (P - arr([0, 0, 0.012])) @ (arr(n) / np.linalg.norm(n)) - h)
        return d
    c.part('eye', f, bones='body', voxel=0.011, tris=360)
    c.layer('trim', base=WHITE)
    c.part('glint', ell((0.022, 0.03, 0.055), (0.017, 0.02, 0.01)), bones='body', voxel=0.006, tris=90)
    c.build()


def button():
    c = start('button', 0xe85a6b, 0.014)
    D = lambda P: np.hypot(P[:, 0], P[:, 1])
    turn = lambda f: (lambda P: f(np.stack([P[:, 0], P[:, 2], P[:, 1]], 1)))       # lathe about z
    f = turn(rev([(0, -0.03), (0.083, -0.03), (0.095, 0.02), (0.082, 0.036), (0.062, 0.024), (0, 0.022)], 0.008))
    holes = lambda P: np.min([np.hypot(P[:, 0] - x, P[:, 1] - y) - 0.0125 for x in (-0.022, 0.022) for y in (-0.022, 0.022)], axis=0)
    c.part('button', lambda P: np.maximum(f(P), -np.maximum(holes(P), 0.012 - P[:, 2])), bones='body', voxel=0.0095, tris=1300, paints=[(0x8f8796, lambda P, N: holes(P) - 0.004)])
    c.build()


def carrot():
    c = start('carrot', 0xff8a2a, 0.018)
    A, B = arr((0, 0, -0.05)), arr((0.0, -0.045, 0.5))
    body = tube([A, (0, 0.004, 0.16), (0, -0.008, 0.34), B], [0.088, 0.078, 0.047, 0.012], 24)
    at = along([A, (0, 0.004, 0.16), (0, -0.008, 0.34), B])
    def f(P):       # a few shallow rings, each only part of the way round
        t, _ = at(P)
        a = np.arctan2(P[:, 1], P[:, 0])
        g = sum(np.exp(-((t - t0) / 0.016) ** 2) * step(0.35, 0.8, np.cos((a - a0) / 1.6)) for t0, a0 in ((0.26, 0.6), (0.4, 2.2), (0.53, 0.1), (0.66, 1.7), (0.78, 0.9)))
        return body(P) + 0.0085 * g
    c.part('carrot', f, bones='body', voxel=0.0145, tris=900, paints=[
        (0xe2d2c6, lambda P, N: np.min([np.abs(at(P)[0] - t0) - 0.011 + 0.03 * step(0.8, 0.35, np.cos((np.arctan2(P[:, 1], P[:, 0]) - a0) / 1.6)) for t0, a0 in ((0.26, 0.6), (0.4, 2.2), (0.53, 0.1), (0.66, 1.7), (0.78, 0.9))], axis=0) * 0.5)])
    c.build()


def arm():
    c = start('arm', 0x8a5a43, 0.018)
    T = U(0.025, tube([(-0.12, -0.05, 0), (0.16, 0.05, 0.01), (0.4, 0.2, 0.0), (0.62, 0.29, 0.03), (0.78, 0.4, 0.03)], [0.042, 0.038, 0.034, 0.031, 0.022], 26),
          tube([(0.6, 0.28, 0.03), (0.74, 0.27, 0.05), (0.86, 0.3, 0.05)], [0.026, 0.023, 0.017], 8), tube([(0.6, 0.285, 0.03), (0.65, 0.42, 0.03), (0.645, 0.53, 0.02)], [0.026, 0.022, 0.017], 8),
          tube([(0.33, 0.15, 0.0), (0.42, 0.1, 0.03), (0.48, 0.03, 0.05)], [0.024, 0.02, 0.015], 8), ell((0.4, 0.2, 0), (0.045, 0.045, 0.042)))
    c.part('twig', T, bones='body', voxel=0.015, tris=900, paints=[(0xc9b3a6, lambda P, N: np.min([np.linalg.norm((P - arr(p)) * arr([0.5, 1, 1]), axis=1) - 0.011 for p in ((0.12, 0.05, 0.04), (0.27, 0.12, 0.035), (0.52, 0.255, 0.045))], axis=0), 0.02)])
    c.build()


def hat1():       # a top hat, a touch wider at the crown, with a band
    c = start('hat1', 0x4b4478)
    H = rev([(0.0, 0.03), (0.33, 0.03), (0.57, 0.0), (0.575, 0.025), (0.36, 0.075), (0.335, 0.14), (0.355, 0.56), (0.33, 0.585), (0, 0.575)], 0.024)
    c.part('hat', sub(0.02, H, HEADBALL), bones='body', voxel=0.021, tris=1900)
    c.layer('trim', base=0xff6b6b)
    c.part('band', rev([(0.33, 0.1), (0.372, 0.1), (0.38, 0.205), (0.34, 0.205)], 0.012), bones='body', voxel=0.017, tris=700)
    c.build()


def hat2():       # a knitted bobble hat: ribbed cuff, soft dome, fat bobble
    c = start('hat2', 0x4aa3e8)
    def knit(P):
        a = np.arctan2(P[:, 0], P[:, 2])
        d = ell((0, 0.02, 0), (0.475, 0.5, 0.475))(P)
        return np.maximum(d + 0.009 * np.cos(a * 18) * step(0.47, 0.3, P[:, 1]), 0.02 - P[:, 1])
    c.part('dome', sub(0.02, knit, HEADBALL), bones='body', voxel=0.0215, tris=1900)
    c.layer('trim', base=0xfff4e2)
    def cuff(P):
        a = np.arctan2(P[:, 0], P[:, 2])
        r = np.hypot(P[:, 0], P[:, 2])
        q = np.stack([np.abs(r - 0.475) - 0.028, np.abs(P[:, 1] - 0.075) - 0.045], 1)
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - 0.034 + 0.011 * np.cos(a * 24) ** 2
    c.part('cuff', cuff, bones='body', voxel=0.0185, tris=2000)
    def bobble(P):
        q = P - arr([0, 0.58, 0])
        a, b = np.arctan2(q[:, 0], q[:, 2]), np.arctan2(q[:, 1], np.hypot(q[:, 0], q[:, 2]))
        return np.linalg.norm(q, axis=1) - 0.15 - 0.012 * np.cos(a * 7 + b * 4) * np.cos(b * 7)
    c.part('bobble', bobble, bones='body', voxel=0.02, tris=800)
    c.build()


def hat3():       # a tin bucket on its head, tipped a little
    c = start('hat3', 0xffc94a)
    B = tilt(rev([(0.0, 0.0), (0.44, 0.0), (0.33, 0.5), (0.0, 0.5)], 0.02), (0, 0, -9))
    rim = tilt(rev([(0.42, 0.0), (0.475, 0.0), (0.475, 0.045), (0.43, 0.05)], 0.014), (0, 0, -9))
    foot = tilt(rev([(0.3, 0.48), (0.345, 0.48), (0.338, 0.53), (0.3, 0.53)], 0.012), (0, 0, -9))
    ridge = tilt(rev([(0.37, 0.25), (0.398, 0.262), (0.392, 0.3), (0.36, 0.31)], 0.01), (0, 0, -9))
    c.part('pail', sub(0.02, U(0.012, B, rim, foot, ridge), HEADBALL), bones='body', voxel=0.0205, tris=2300)
    c.layer('trim', base=0x9aa3bd)
    hp = [(0.46 * math.cos(a), 0.05 - 0.13 * math.sin(a), 0.05 + 0.43 * math.sin(a)) for a in np.linspace(0, math.pi, 21)]
    c.part('handle', tilt(U(0.01, tube(hp, [0.017] * 21, 40), *[ell((s * 0.455, 0.05, 0.05), (0.035, 0.04, 0.04)) for s in (-1, 1)]), (0, 0, -9)), bones='body', voxel=0.0145, tris=900)
    c.part('grip', tilt(tube(hp[8:13], [0.03, 0.033, 0.034, 0.033, 0.03], 10), (0, 0, -9)), bones='body', voxel=0.016, tris=300, base=0xc9804f)
    c.build()


def wrapround(r, h, t, wob=0.018, y0=0.0, n=3):
    """a band of cloth round the neck, with soft folds"""
    def f(P):
        a = np.arctan2(P[:, 0], P[:, 2])
        y = P[:, 1] - y0 - 0.02 * np.sin(a * 2 + 0.6)
        q = np.stack([np.hypot(P[:, 0], P[:, 2]) - r, y], 1)
        d = np.linalg.norm(q / arr([t, h]), axis=1)
        return (d - 1) * min(t, h) + wob * 0.55 * np.cos(y / h * math.pi * n + np.sin(a * 3) * 0.5) * step(1.2, 0.5, np.abs(y / h))
    return f


def slab(pts, w, t, face=(0, 0.15, 1)):
    """a flat strip of cloth along a curve with square ends"""
    L = Leaf(pts, w, t, face=face)
    end, d = arr(pts[-1]), arr(pts[-1]) - arr(pts[-2])
    d = d / np.linalg.norm(d)
    s0, d0 = arr(pts[0]), arr(pts[1]) - arr(pts[0])
    d0 = d0 / np.linalg.norm(d0)
    def f(P):
        x, z, u, a, ww, h = L.local(P)
        q = np.stack([np.abs(x) - ww + 0.02, np.abs(z) - h + 0.012], 1)
        return np.maximum(np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - 0.014, np.maximum((P - end) @ d, (s0 - P) @ d0))
    return f, L, end, d


def fringe(L, end, d, w, n, length, r=0.021):
    side = L.S[-1]
    return U(0.004, *[cone(end + side * (w * (2 * i / (n - 1) - 1) * 0.86) - d * 0.02, end + side * (w * (2 * i / (n - 1) - 1) * 0.94) + d * length, r, r * 0.8) for i in range(n)])


def scarf1():     # wrapped once, two tails crossing at the front, fringed; two stripes on each tail
    c = start('scarf1', 0xff5d68)
    W = wrapround(0.41, 0.115, 0.075)
    A = slab([(0.12, 0.03, 0.44), (0.16, -0.12, 0.52), (0.2, -0.32, 0.6), (0.23, -0.52, 0.645)], [0.095, 0.1, 0.105, 0.11], [0.036] * 4)
    B = slab([(0.02, 0.02, 0.44), (-0.05, -0.1, 0.51), (-0.12, -0.24, 0.575), (-0.17, -0.37, 0.61)], [0.09, 0.095, 0.1, 0.105], [0.034] * 4)
    KN = ell((0.07, 0.0, 0.475), (0.105, 0.095, 0.075), (0, 0, 14))
    c.part('scarf', W, bones='body', voxel=0.0215, tris=1700)
    c.part('tails', U(0, A[0], B[0]), bones='body', voxel=0.0175, tris=1000)
    c.part('knot', KN, bones='body', voxel=0.02, tris=300)
    c.layer('trim', base=0xfff4e2)
    c.part('fringe', U(0, fringe(A[1], A[2], A[3], 0.11, 5, 0.085), fringe(B[1], B[2], B[3], 0.105, 5, 0.085)), bones='body', voxel=0.012, tris=1100)
    st = []
    for (f, L, e, d), w in ((A, 0.11), (B, 0.105)):
        for k in (0.1, 0.175):
            st.append(lambda P, f=f, e=e, d=d, k=k: np.maximum(f(P) - 0.006, np.abs((P - e) @ d + k) - 0.02))
    c.part('stripes', U(0, *st), bones='body', voxel=0.0125, tris=900)
    c.build()


def scarf2():     # a chunky cable of wool, one long end over the shoulder side
    c = start('scarf2', 0x58b98a)
    R0, n = 0.42, 13
    def cable(P):       # two fat strands twisted round each other
        a = np.arctan2(P[:, 0], P[:, 2])
        q = np.stack([np.hypot(P[:, 0], P[:, 2]) - R0, P[:, 1] - 0.015 * np.sin(a * 2)], 1)
        d = np.full(len(P), 1e9)
        for s in (0, math.pi):
            m = np.stack([0.03 * np.cos(a * n / 2 + s), 0.058 * np.sin(a * n / 2 + s)], 1)
            d = np.minimum(d, np.linalg.norm(q - m, axis=1) - 0.066)
        return d * 0.8
    c.part('scarf', cable, bones='body', voxel=0.02, tris=2300)
    TP = [(-0.13, 0.0, 0.45), (-0.17, -0.16, 0.54), (-0.2, -0.36, 0.615), (-0.21, -0.55, 0.65)]
    at = along(TP)
    C, _ = catmull(TP, 60)
    def tail(P):
        d = np.full(len(P), 1e9)
        for s in (0, math.pi):
            k = np.linspace(0, 1, 61) * 4.2 * math.pi + s
            pts = C + np.stack([0.05 * np.sin(k), 0 * k, 0.024 * np.cos(k) + 0.02], 1)
            for i in range(0, 60, 2):
                e = pts[min(i + 2, 60)] - pts[i]
                t = np.clip(((P - pts[i]) @ e) / (e @ e), 0, 1)
                d = np.minimum(d, np.linalg.norm(P - pts[i] - t[:, None] * e, axis=1) - 0.055)
        return d
    c.part('tail', tail, bones='body', voxel=0.02, tris=1000)
    c.layer('trim', base=0xfff4e2)
    c.part('loop', ell((-0.135, -0.005, 0.47), (0.105, 0.075, 0.09), (0, 0, 8)), bones='body', voxel=0.02, tris=340)
    e = C[-1] + arr([0, -0.03, 0.02])
    c.part('pom', lambda P: np.linalg.norm(P - e, axis=1) - 0.088 - 0.007 * np.cos(np.arctan2(P[:, 0] - e[0], P[:, 2] - e[2]) * 6) * np.cos((P[:, 1] - e[1]) * 40), bones='body', voxel=0.0175, tris=520)
    c.build()


def scarf3():     # a big soft bow
    c = start('scarf3', 0xa981f0)
    c.part('band', wrapround(0.4, 0.062, 0.05, 0.0), bones='body', voxel=0.02, tris=900)
    def loop(P):
        Q = P * arr([1, 1, 1]); x = np.abs(Q[:, 0])
        Q = np.stack([x, Q[:, 1], Q[:, 2]], 1)
        d = U(0.03, ell((0.2, 0.02, 0.5), (0.155, 0.135, 0.075), (0, -14, 8)), cone((0.03, 0.0, 0.5), (0.16, 0.012, 0.5), 0.05, 0.085))(Q)
        fold = sum(np.exp(-(np.linalg.norm(Q - arr([0.03, 0, 0.57]) - np.clip(((Q - arr([0.03, 0, 0.57])) @ arr(e)) / (arr(e) @ arr(e)), 0, 1)[:, None] * arr(e), axis=1) / 0.02) ** 2) for e in ((0.17, 0.055, 0.0), (0.17, -0.045, 0.0)))
        return d + 0.013 * fold
    c.part('bow', loop, bones='body', voxel=0.0165, tris=1500)
    TL = both(slab([(0.03, -0.02, 0.485), (0.09, -0.15, 0.53), (0.15, -0.3, 0.575)], [0.05, 0.07, 0.085], [0.026] * 3)[0])
    c.part('ends', TL, bones='body', voxel=0.0165, tris=640)
    c.layer('trim', base=0xfff4e2)
    c.part('knot', ell((0, 0.0, 0.525), (0.062, 0.072, 0.06)), bones='body', voxel=0.016, tris=300)
    c.build()


for fn in (eye, button, carrot, arm, hat1, hat2, hat3, scarf1, scarf2, scarf3):
    if not ONLY or fn.__name__ in ONLY:
        fn()
