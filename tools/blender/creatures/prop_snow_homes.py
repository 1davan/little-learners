"""Six homes for sleepy animals (Goodnight animals, Snow Island). Each is its own model: prop_snow_home_<who>, who =
penguin, fox, bear, seal, bunny, owl. All stand on y = 0 with the way in facing +z, hollow, and roomy enough that
its owner at 0.6 scale stands, turns and lies down inside without touching a wall.
  layers   skin (the home)   bed (what it lies on)   lamp (bracket and cap)   bulb (the glass, painted white: tint it)
           seal has 'water' instead of a bed
  anchors  inside (where the animal goes, on the bed), lamp (centre of the bulb), door (the ground in front)
ONLY=fox,owl builds some of them."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from snowkit import *
clay.BOX = (arr([-2.3, -0.2, -2.1]), arr([2.3, 4.6, 2.1]))

SNOW, SHADE = 0xfbfcff, (0.60, 0.67, 0.95)
IRON, GLASS = 0x4a4263, 0xffffff
ONLY = [k for k in os.environ.get('ONLY', '').split(',') if k]


def ground(f, k=0.04):
    """cut a little below the floor, so it stands IN the snow and no ink line runs along the ground"""
    return sub(k, f, lambda P: P[:, 1] + 0.05)


def tunnel(w, h, z0, z1, k=0.0):
    """an arched way through along z: w half width, h height"""
    def f(P):
        x, y = P[:, 0] / w, (P[:, 1] - (h - w)) / w
        d = np.where(y > 0, np.sqrt(x * x + y * y), np.abs(x)) - 1
        return np.maximum(d * w, np.maximum(z0 - P[:, 2], P[:, 2] - z1))
    return f


def arch(w, h, z, r, n=26, foot=0.0, wob=0.0):
    """the rim of that arch: a tube up one side, over and down the other. z: number or fn(x, y)"""
    pts = []
    for i in range(n + 1):
        u = i / n * 2 - 1
        L = (h - w - foot) / (h - w - foot + w * math.pi / 2)
        a = abs(u)
        if a > 1 - L:
            x, y = w, foot + (1 - a) / L * (h - w - foot)
        else:
            t = a / (1 - L) * math.pi / 2
            x, y = w * math.sin(t), h - w + w * math.cos(t)
        x *= 1 if u > 0 else -1
        pts.append((x, y, z(x, y) if callable(z) else z))
    rr = [r * (1 + wob * math.sin(i * 2.3) * 0.5 + wob * math.sin(i * 1.1 + 1) * 0.5) for i in range(n + 1)]
    return tube(pts, rr, n * 2)


def snowy(f, line, th=0.075, soft=0.05):
    """f with a blanket of snow that thickens it above y = line(P) -> (shape, paint)"""
    return (lambda P: f(P) - th * step(-soft, soft, P[:, 1] - line(P))), (lambda P, N: line(P) - P[:, 1])


def wavy(y, amp=0.09, n=5, ph=0.0, tilt=0.0, z0=0.0):
    """a drifting edge: higher and lower as it goes round"""
    def f(P):
        a = np.arctan2(P[:, 0], P[:, 2] - z0)
        return y + amp * np.sin(a * n + ph) + amp * 0.5 * np.sin(a * (2 * n + 1) + ph * 2) + tilt * np.cos(a)
    return f


def inside(cav, gap=0.035):
    return lambda P, N: cav(P) - gap


def lamp(c, x, y, z, reach=0.24, colour=IRON):
    """a small lantern on a bracket: (x, y, z) = where the bracket leaves the wall"""
    L = (x, y - 0.18, z + reach)
    c.layer('lamp', base=colour)
    c.part('bracket', U(0.02, tube([(x, y - 0.12, z - 0.08), (x, y + 0.02, z + 0.02), (x, y + 0.07, z + reach * 0.55), (x, y + 0.03, z + reach), (x, y - 0.02, z + reach)], [0.038, 0.038, 0.034, 0.032, 0.03], 16)),
           bones='body', voxel=0.018, tris=260)
    c.part('cap', U(0.015, cone((L[0], L[1] + 0.115, L[2]), (L[0], L[1] + 0.165, L[2]), 0.09, 0.025), ell((L[0], L[1] + 0.105, L[2]), (0.15, 0.04, 0.15)), ell((L[0], L[1] - 0.14, L[2]), (0.09, 0.032, 0.09))),
           bones='body', voxel=0.018, tris=360)
    c.layer('bulb', base=GLASS)
    c.part('glass', ell((L[0], L[1] - 0.01, L[2]), (0.12, 0.14, 0.12)), bones='body', voxel=0.02, tris=220)
    c.layer('skin')
    c.anchor('lamp', L)


def start(who, base):
    c = Snow('prop_snow_home_' + who, base=base)
    c.extras['outline'] = 0.026
    c.dark = (0.95, 1.0, 0.7)
    return c


def finish(c, bed=0.05, z=0.0, door=1.6):
    c.anchor('inside', (0, bed, z)); c.anchor('door', (0, 0, door))
    c.bone('body', (0, 0, 0), (0, 1, 0))
    c.build()


def cave_shade(cav, deep=(0.5, 0.46, 0.62), z0=0.9, z1=-0.8, up=0.35):
    """darker the further in you look; snow outside keeps its blue-violet underside"""
    u = under(0.75, SHADE, top=0.5, low=-0.5)
    def f(P, N):
        inn = step(0.09, 0.03, cav(P))
        k = inn * (step(z0, z1, P[:, 2]) * 0.8 + up * step(0.5, 1.5, P[:, 1]))
        return np.where(inn[:, None] > 0.5, 1 - np.clip(k, 0, 1)[:, None] * (1 - arr(deep)), u(P, N))
    return f


def bed(c, r, h, col, col2=None, name='bed', n=9, z=0.0):
    c.layer(name, base=col)
    def f(P):
        a = np.arctan2(P[:, 0], P[:, 2] - z)
        rr = r * (1 + 0.035 * np.sin(a * n))
        d = np.hypot(P[:, 0], P[:, 2] - z) - rr
        return np.maximum(np.maximum(d, P[:, 1] - h - 0.03 * step(-0.3, -0.06, d)), -P[:, 1] + 0.004)
    paints = []
    if col2:
        def straw(P, N):      # short strokes lying every way
            d = np.full(len(P), 9.0)
            rng = np.random.RandomState(4)
            for _ in range(26):
                q, t = rng.uniform(0, 1) ** 0.5 * r * 0.92, rng.uniform(0, 6.28)
                g = rng.uniform(0, 3.14)
                x, y = P[:, 0] - q * math.sin(t), P[:, 2] - z - q * math.cos(t)
                u, v = x * math.cos(g) + y * math.sin(g), -x * math.sin(g) + y * math.cos(g)
                d = np.minimum(d, np.hypot(np.maximum(np.abs(u) - 0.11, 0), v) - 0.02)
            return np.maximum(d, 0.4 - N[:, 1])
        paints = [(col2, straw, 0.08)]
    c.part('bed', f, bones='body', voxel=0.04, tris=420, paints=paints)
    c.layer('skin')


# ---------------- penguin: a hollow in a snowdrift, with a thick rolled lip and icicles ----------------
def penguin():
    c = start('penguin', SNOW)
    CAV = U(0.2, ell((0, 0.68, -0.1), (0.98, 1.02, 0.94)), tunnel(0.76, 1.58, 0, 3))
    OUT = U(0.35, ell((0, 0.45, -0.18), (1.4, 1.62, 1.28)), ell((-1.05, 0.1, 0.1), (0.72, 0.5, 0.8)), ell((1.1, 0.12, -0.1), (0.68, 0.66, 0.8)), ell((0.45, 1.65, -0.35), (0.6, 0.42, 0.6)))
    LIP = arch(0.86, 1.68, lambda x, y: 0.93 - 0.1 * max(0, y - 0.7), 0.165, wob=0.12)
    SH = ground(U(0.09, sub(0.08, OUT, CAV), LIP))
    c.shade = cave_shade(CAV, (0.62, 0.62, 0.86))
    c.part('hill', SH, bones='body', voxel=0.052, tris=2900, paints=[(0xa9cdf3, inside(CAV))])
    ice = []
    for x, L in ((-0.52, 0.2), (-0.34, 0.31), (-0.14, 0.17), (0.3, 0.24), (0.5, 0.33), (0.66, 0.17)):
        y = 0.82 + math.sqrt(max(0, 0.8 ** 2 - x * x))
        ice.append(cone((x, y, 0.97), (x * 1.0, y - L, 0.98), 0.052, 0.008))
    c.part('ice', U(0, *ice), bones='body', voxel=0.02, tris=520, base=0xbfe2ff)
    bed(c, 0.86, 0.035, 0xe4efff, 0xbcd6f8, z=0.0)
    lamp(c, 0, 1.98, 0.98)
    finish(c)


# ---------------- fox: a den under a bank of earth, held up by roots, with a leaf bed ----------------
def fox():
    EARTH, ROOT = 0xa5704f, 0x7b4c3c
    c = start('fox', EARTH)
    CAV = U(0.2, ell((0, 0.76, -0.14), (1.24, 1.16, 1.0)), tunnel(0.8, 1.56, 0, 3))
    HILL = U(0.3, ell((0, 0.52, -0.24), (1.62, 1.66, 1.3)), ell((-1.0, 0.25, 0.05), (0.75, 0.75, 0.8)), ell((0.95, 0.3, 0.0), (0.8, 0.95, 0.85)))
    S, snow = snowy(HILL, wavy(1.32, 0.11, 6, 0.6, -0.02), 0.08)
    SH = ground(sub(0.07, S, CAV))
    c.shade = cave_shade(CAV, (0.42, 0.4, 0.52))
    pebbles = lambda P, N: np.min([np.linalg.norm((P - arr(p)) * arr([1, 1.3, 1]), axis=1) - r for p, r in (((-1.32, 0.5, 0.62), 0.12), ((-1.05, 0.95, 0.6), 0.09), ((1.4, 0.72, 0.5), 0.12), ((1.2, 0.32, 0.75), 0.1), ((-1.6, 0.3, 0.2), 0.1), ((1.62, 0.4, -0.1), 0.1), ((1.05, 1.05, 0.68), 0.075))], axis=0)
    c.part('hill', SH, bones='body', voxel=0.054, tris=2400, paints=[(0xc28f68, pebbles, 0.06), (SNOW, snow, 0.16), (0x7a4d43, inside(CAV))])
    z = 0.82
    ROOTS = U(0.07, tube([(-0.3, 1.72, 0.55), (-0.7, 1.5, z), (-0.93, 1.0, z + 0.06), (-0.92, 0.45, z + 0.12), (-1.12, 0.03, z + 0.24)], [0.1, 0.13, 0.115, 0.1, 0.07], 26),
              tube([(-0.95, 1.7, 0.5), (-0.25, 1.64, z + 0.04), (0.42, 1.56, z + 0.04), (0.86, 1.14, z + 0.06), (0.94, 0.5, z + 0.1), (0.86, 0.02, z + 0.22)], [0.07, 0.12, 0.135, 0.125, 0.11, 0.07], 30),
              tube([(0.9, 0.8, z + 0.08), (1.12, 0.4, z + 0.12), (1.36, 0.03, z + 0.14)], [0.08, 0.075, 0.05], 12),
              tube([(-0.93, 0.95, z + 0.04), (-1.2, 0.62, z), (-1.42, 0.2, z)], [0.075, 0.06, 0.035], 12))
    c.part('roots', ground(ROOTS), bones='body', voxel=0.036, tris=1300, base=ROOT, ao=[(HILL, 0.09, 0.25)])
    bed(c, 0.9, 0.04, 0xe59a4a, 0xc9682f)
    lamp(c, 0.0, 1.98, 0.84)
    finish(c)


# ---------------- bear: a cave of big blue-grey boulders ----------------
def bear():
    ROCK = 0x9a99c0
    c = start('bear', ROCK)
    CAV = U(0.25, ell((0, 0.78, -0.12), (1.16, 1.18, 1.02)), tunnel(0.92, 1.78, 0, 3))
    R = [((-1.12, 0.55, 0.12), (0.62, 0.78, 0.8), 12), ((1.14, 0.62, 0.08), (0.64, 0.86, 0.82), -10), ((-0.62, 1.55, 0.06), (0.8, 0.66, 0.92), 24), ((0.6, 1.66, 0.0), (0.86, 0.7, 0.95), -18),
         ((0, 0.95, -0.72), (1.3, 1.2, 0.72), 0), ((-1.45, 0.2, 0.62), (0.42, 0.34, 0.4), 0), ((1.5, 0.18, 0.55), (0.36, 0.3, 0.36), 0)]
    ROCKS = U(0.05, *[ell(p, r, (0, 0, a)) for p, r, a in R])
    S, snow = snowy(ROCKS, wavy(1.72, 0.1, 5, 2.0, -0.02), 0.09)
    SH = ground(sub(0.07, S, CAV))
    c.shade = cave_shade(CAV, (0.42, 0.42, 0.62))
    crack = lambda P, N: stroke([(-1.35, 0.95), (-1.22, 0.7), (-1.3, 0.48)], [0.004, 0.022, 0.006])(P, N)
    crack2 = lambda P, N: stroke([(1.12, 1.18), (1.28, 0.98), (1.2, 0.72), (1.32, 0.52)], [0.004, 0.022, 0.02, 0.006])(P, N)
    c.part('rocks', SH, bones='body', voxel=0.054, tris=3000, paints=[(0x7574a0, crack, 0.04), (0x7574a0, crack2, 0.04), (SNOW, snow, 0.16), (0x6b678f, inside(CAV))])
    bed(c, 1.02, 0.04, 0xcfa46f, 0xa97d4c)
    lamp(c, 0.0, 2.16, 0.9)
    finish(c)


# ---------------- seal: a round hole in the ice, floating room for one, with an arch of ice behind ----------------
def seal():
    ICE = 0xd4ebff
    c = start('seal', ICE)
    def rad(P):
        a = np.arctan2(P[:, 0], P[:, 2])
        return np.hypot(P[:, 0], P[:, 2]), 1.62 + 0.07 * np.sin(a * 5 + 1) + 0.05 * np.sin(a * 9)
    def slab(P):
        r, e = rad(P)
        q = np.stack([r - e + 0.1, np.abs(P[:, 1] - 0.05) - 0.17], 1)
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - 0.08
    HOLE = lambda P: np.maximum(np.hypot(P[:, 0], P[:, 2]) - 1.09, 0.06 - P[:, 1])
    ring = lambda P: np.hypot(np.hypot(P[:, 0], P[:, 2]) - 1.24, P[:, 1] - 0.27) - (0.135 + 0.025 * np.sin(np.arctan2(P[:, 0], P[:, 2]) * 7))
    ARCH = arch(1.06, 1.86, -1.02, 0.19, foot=0.2, wob=0.25)
    SHARD = U(0.02, *[cone(a, b, r, r * 0.35) for a, b, r in (((-1.35, 0.1, -0.72), (-1.52, 0.95, -0.82), 0.2), ((-1.12, 0.1, -1.05), (-1.2, 1.25, -1.15), 0.2), ((1.3, 0.1, -0.8), (1.5, 1.12, -0.92), 0.21), ((1.05, 0.1, -1.1), (1.08, 0.8, -1.2), 0.18))])
    SH = ground(sub(0.05, U(0.06, slab, ring), HOLE))
    c.shade = under(0.7, SHADE, top=0.35, low=-0.6)
    c.part('ice', SH, bones='body', voxel=0.05, tris=2300, paints=[(SNOW, lambda P, N: np.maximum(ring(P) - 0.012, 0.16 - P[:, 1]), 0.18), (0x7fbcf0, every(lambda P, N: HOLE(P) - 0.04, lambda P, N: P[:, 1] - 0.2))])
    S, snow = snowy(ARCH, lambda P: 1.5 + 0.06 * np.sin(P[:, 0] * 7), 0.05)
    c.part('arch', ground(S), bones='body', voxel=0.042, tris=900, base=0xa9d4fa, paints=[(SNOW, snow, 0.06)])
    c.part('shards', ground(SHARD), bones='body', voxel=0.04, tris=560, base=0x9acbf8)
    c.layer('water', base=0x4f9fe0)
    c.part('water', lambda P: np.maximum(np.hypot(P[:, 0], P[:, 2]) - 1.12, np.abs(P[:, 1] - 0.085) - 0.075), bones='body', voxel=0.045, tris=420, paints=[
        (0x8fcaf5, lambda P, N: np.abs(np.hypot(P[:, 0], P[:, 2] * 1.05) - 0.93 - 0.02 * np.sin(np.arctan2(P[:, 0], P[:, 2]) * 6)) - 0.026, 0.12)])
    c.layer('skin')
    lamp(c, 0, 2.02, -0.92, reach=0.26)
    finish(c, bed=0.07, z=0.05, door=1.75)


# ---------------- bunny: a round burrow in a low hill, a wooden hoop for a door, sprouts on top ----------------
def bunny():
    WOOD, HILL_C = 0xd09a62, 0x9ccf7a
    c = start('bunny', HILL_C)
    HC, HR = 0.92, 0.93
    CAV = U(0.15, ell((0, 0.84, -0.12), (1.04, 1.2, 0.95)), lambda P: np.maximum(np.hypot(P[:, 0], P[:, 1] - HC) - HR, np.maximum(-P[:, 2], P[:, 2] - 3)), tunnel(0.64, 0.7, 0, 3))
    HILL = U(0.4, ell((0, 0.45, -0.2), (1.66, 1.76, 1.26)), ell((-1.2, 0.05, 0.1), (0.75, 0.5, 0.8)), ell((1.25, 0.1, 0.05), (0.7, 0.45, 0.8)))
    S, snow = snowy(HILL, wavy(1.15, 0.12, 7, 1.4, 0.0), 0.075)
    SH = ground(sub(0.07, S, CAV))
    c.shade = cave_shade(CAV, (0.5, 0.42, 0.5))
    c.part('hill', SH, bones='body', voxel=0.054, tris=2500, paints=[(SNOW, snow, 0.16), (0xb98262, inside(CAV))])
    hoop = [((HR + 0.06) * math.sin(a), HC + (HR + 0.06) * math.cos(a), 0.94) for a in np.linspace(-2.75, 2.75, 31)]
    HOOP = tube(hoop, [0.115] * 31, 60)
    def planks(P):       # joints between the staves
        a = np.arctan2(P[:, 0], P[:, 1] - HC)
        return HOOP(P) + 0.016 * np.exp(-(((a / 0.5) % 1 - 0.5) / 0.035) ** 2)
    c.part('hoop', ground(planks), bones='body', voxel=0.034, tris=1500, base=WOOD, ao=[(HILL, 0.05, 0.2)])
    SPR = []
    for x, z, k in ((-0.62, 0.1, 1.0), (-0.4, -0.05, 0.8), (0.72, 0.0, 0.9)):
        ys = np.linspace(2.6, 0.8, 361)
        y = float(ys[np.argmax(S(np.stack([0 * ys + x, ys, 0 * ys + z], 1)) < 0)])
        for s in (-1, 0, 1):
            SPR.append(Leaf([(x, y - 0.12, z), (x + s * 0.09 * k, y + 0.14 * k, z + 0.02), (x + s * 0.2 * k, y + (0.36 - 0.1 * abs(s)) * k, z + 0.04)], [0.03, 0.07, 0.022], [0.028, 0.03, 0.02], face=(0, 0.1, 1), n=14))
    c.part('sprouts', U(0.0, *SPR), bones='body', voxel=0.024, tris=760, base=0x55b265)
    bed(c, 0.88, 0.04, 0xf3d489, 0xd8ab55)
    lamp(c, 0.0, 2.24, 0.72, reach=0.3)
    finish(c)


# ---------------- owl: a fat old tree with a hollow at owl height ----------------
def owl():
    BARK, BARK_D, HEART = 0x8a6257, 0x6b4746, 0xb98663
    c = start('owl', BARK)
    Y0 = 0.62
    CAV = sub(0.05, U(0.1, ell((0, Y0 + 0.74, -0.08), (0.86, 1.14, 0.84)), lambda P: np.maximum(np.sqrt((P[:, 0] / 0.7) ** 2 + ((P[:, 1] - Y0 - 0.8) / 0.92) ** 2) * 0.75 - 0.75, np.maximum(-P[:, 2], P[:, 2] - 3))), lambda P: P[:, 1] - Y0)
    def trunk(P):
        a = np.arctan2(P[:, 0], P[:, 2] + 0.05)
        y = P[:, 1]
        r = np.interp(y, [0, 0.25, 0.6, 1.5, 2.4, 3.0, 3.5], [1.5, 1.27, 1.13, 1.1, 1.02, 0.94, 0.86]) + 0.05 * np.sin(a * 5 + 0.6) * step(1.0, 0.1, y) * 1.6 + 0.012 * np.sin(a * 17 + 1.4 * np.sin(y * 2.2))
        d = np.hypot(P[:, 0], P[:, 2] + 0.05) - r
        top = y - 3.2 - 0.09 * np.sin(a * 3 + 1) - 0.06 * np.sin(a * 5)
        k = 0.22
        h = np.maximum(k - np.abs(d - top), 0) / k
        return (np.maximum(d, top) + h * h * k * 0.25) * 0.9
    BR = U(0.03, tube([(0.8, 2.35, -0.1), (1.3, 2.75, -0.05), (1.62, 3.25, 0.0)], [0.26, 0.17, 0.1], 14), tube([(1.28, 2.72, -0.05), (1.62, 2.82, 0.08), (1.9, 2.98, 0.12)], [0.12, 0.09, 0.055], 10),
           tube([(-0.8, 2.6, -0.1), (-1.24, 2.92, 0.0), (-1.72, 3.02, 0.05)], [0.24, 0.15, 0.085], 14))
    T = U(0.16, trunk, BR)
    def line(P):
        a = np.arctan2(P[:, 0], P[:, 2])
        x = np.abs(P[:, 0])
        top = 2.95 + 0.1 * np.sin(a * 4) + 0.06 * np.sin(a * 7 + 1)
        return np.where(x > 1.02, np.interp(P[:, 0], [-1.8, -1.0, 1.0, 1.35, 1.7, 2.0], [3.05, 2.86, 2.62, 2.86, 3.02, 3.05]), top)
    S = lambda P: T(P) - 0.06 * step(-0.05, 0.05, P[:, 1] - line(P)) * step(1.0, 1.02, 1.03 + 0 * P[:, 0])
    LIP = tube([(0.76 * math.sin(a), Y0 + 0.8 + 0.96 * math.cos(a), 0.98 + 0.06 * abs(math.cos(a))) for a in np.linspace(-math.pi, math.pi, 33)], [0.1 + 0.018 * math.sin(i * 1.9) * (0 < i < 32) for i in range(33)], 64)
    SH = ground(sub(0.06, S, CAV))
    c.shade = cave_shade(CAV, (0.45, 0.4, 0.52))
    def grain(P, N):
        d = np.full(len(P), 9.0)
        a = np.arctan2(P[:, 0], P[:, 2] + 0.05)
        for a0, y0, y1 in ((-1.25, 0.35, 1.1), (1.2, 0.5, 1.35), (-1.0, 2.35, 2.75), (0.95, 2.2, 2.5), (1.75, 0.9, 1.9), (-1.8, 1.2, 2.2), (0.3, 2.6, 2.85), (-0.35, 0.12, 0.42), (0.55, 0.1, 0.36), (2.6, 0.7, 1.7), (-2.6, 0.5, 1.3), (3.1, 1.7, 2.6)):
            m = np.clip((P[:, 1] - y0) / (y1 - y0), 0, 1)
            d = np.minimum(d, np.hypot((a - a0 - 0.05 * np.sin(P[:, 1] * 5)) * 1.1, P[:, 1] - (y0 + m * (y1 - y0))) - 0.032 * np.sqrt(np.clip(4 * m * (1 - m), 0.05, 1)))
        return d
    c.part('trunk', SH, bones='body', voxel=0.054, tris=2900, paints=[(BARK_D, grain, 0.06), (SNOW, lambda P, N: np.maximum(line(P) - P[:, 1], 0.1 - (P[:, 1] - 2.4)), 0.16), (0x7d5047, inside(CAV))])
    c.part('lip', LIP, bones='body', voxel=0.036, tris=900, base=HEART)
    c.layer('bed', base=0xe9d3a4)
    def nest(P):
        r = np.hypot(P[:, 0], P[:, 2] + 0.06)
        return np.maximum(np.maximum(r - 0.74, P[:, 1] - Y0 - 0.05), Y0 - 0.03 - P[:, 1])
    c.part('nest', nest, bones='body', voxel=0.04, tris=320)
    c.layer('skin')
    lamp(c, 0.0, Y0 + 2.12, 0.96, reach=0.25)
    finish(c, bed=Y0 + 0.05, z=-0.04)


for name, fn in dict(penguin=penguin, fox=fox, bear=bear, seal=seal, bunny=bunny, owl=owl).items():
    if not ONLY or name in ONLY:
        fn()
