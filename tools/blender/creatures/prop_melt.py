"""Everything Ice rescue needs that did not exist yet. Each is its own model:
  prop_melt_sun       the warm little sun: a round face (code face) and a ring of petals (layer 'rays', bone 'rays')
  prop_melt_mitten    one fat red mitten with a snowflake; origin at the middle of the cuff's opening's foot, hand up
  prop_melt_cocoa     a mug of cocoa with marshmallows
  prop_melt_snowball  three hand-packed snowballs in a pile
  prop_melt_jug       a juice jug, argMode 'tint' (the pot); layers trim, juice, and one fruit each: berry, lemon, blueberry;
                      anchor 'spout'. It pours toward -x.
  prop_melt_lolly     an ice lolly the way it sits in a mould: tip down, stick up. argMode 'tint'; layer 'stick'.
                      origin = the middle of its flat end (where the stick goes in); body y -1..0, stick 0..0.42
  prop_melt_rack      the wooden rack three moulds hang in (holes at x -1, 0, 1; the top of the board at y 1.36)
  prop_melt_gate      an archway of snow bricks (opening 3 wide, 2.75 high, 0.9 deep)
  prop_melt_wall      a length of low snow wall, 2.6 long
  prop_melt_stand     a little heap of snow with a flat top at y 0.42, to stand things on
ONLY=sun,jug builds some of them."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from snowkit import *
clay.BOX = (arr([-3.4, -1.4, -1.5]), arr([3.4, 4.0, 1.5]))
ONLY = [k for k in os.environ.get('ONLY', '').split(',') if k]
SNOW, SHADE = 0xfbfcff, (0.60, 0.67, 0.95)


def start(name, base, outline=0.02, tint=None):
    c = Snow('prop_melt_' + name, base=base)
    c.extras['outline'] = outline
    c.dark = (0.95, 1.0, 0.8)
    if tint is not None:
        c.extras.update(argMode='tint', argDefault=tint)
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


def box(c, h, r=0.06, deg=(0, 0, 0)):
    """a rounded box: centre, half sizes"""
    c, h, R = arr(c), arr(h) - r, rot(deg)
    def f(P):
        q = np.abs((P - c) @ R) - h
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
    return f


def move(f, at, deg=(0, 0, 0), s=1.0):
    R = rot(deg)
    return lambda P: f(((P - arr(at)) @ R) / s) * s


def flake(at, r, w, deg=(0, 0, 0)):
    """a six-armed snowflake lying in the xy plane"""
    arms = []
    for i in range(6):
        a = i * math.pi / 3 + math.pi / 6
        d, n = arr([math.cos(a), math.sin(a), 0]), arr([-math.sin(a), math.cos(a), 0])
        arms.append(cone((0, 0, 0), d * r, w, w * 0.9))
        for s in (-1, 1):
            arms.append(cone(d * r * 0.58, d * r * 0.86 + n * s * r * 0.24, w * 0.8, w * 0.7))
    return move(U(0.0, *arms), at, deg)


def sun():
    c = start('sun', 0xffcf45, 0.02)
    BALL = ell((0, 0, 0), (0.5, 0.49, 0.36))
    c.part('ball', BALL, bones='body', voxel=0.03, tris=1700, paints=[(0xffdf74, disc((-0.09, 0.12), (0.29, 0.25)), 0.05)])
    c.layer('rays', base=0xff9a30)
    rays = []
    for i in range(12):
        a, L = i * math.pi / 6, 0.8 if i % 2 == 0 else 0.7
        d = arr([math.sin(a), math.cos(a), 0])
        w = 0.092 if i % 2 == 0 else 0.076
        rays.append(U(0.05, cone(d * 0.42 + arr([0, 0, -0.05]), d * (L - 0.16) + arr([0, 0, -0.05]), w * 1.15, w), cone(d * (L - 0.16) + arr([0, 0, -0.05]), d * L + arr([0, 0, -0.05]), w, w * 0.45)))
    c.part('rays', U(0.02, *rays), bones='rays', voxel=0.026, tris=2300, paints=[(0xffb640, lambda P, N: np.hypot(P[:, 0], P[:, 1]) - 0.585)])
    c.layer('skin')
    c.bone('rays', (0, 0, 0), (0, 0.5, 0), parent='body')
    c.bone('head', (0, 0, 0), (0, 0.4, 0), parent='body')
    c.fit_face(BALL, 0.0, 0.42, lift=0.01, eyeX=0.36, eyeY=0.08, eyeSize=1.28, cheekColor=0xff7f5c)
    c.build()


def mitten():
    c = start('mitten', 0xe9495a, 0.022)
    HAND = U(0.12, ell((0, 0.74, 0), (0.42, 0.52, 0.2)), ell((0, 0.44, 0), (0.35, 0.3, 0.185)))
    THUMB = Leaf([(-0.26, 0.42, 0.02), (-0.47, 0.6, 0.04), (-0.53, 0.8, 0.05)], [0.15, 0.155, 0.115], [0.14, 0.14, 0.11], face=(0, 0, 1))
    c.part('hand', U(0.07, HAND, THUMB), bones='body', voxel=0.03, tris=1900)
    c.layer('cuff', base=0xfff1dc)
    def cuff(P):
        q = P * arr([1, 1, 1.7]); a = np.arctan2(q[:, 0], q[:, 2]); r = np.hypot(q[:, 0], q[:, 2])
        d = np.stack([np.abs(r - 0.29) - 0.05, np.abs(P[:, 1] - 0.15) - 0.09], 1)
        return (np.linalg.norm(np.maximum(d, 0), axis=1) + np.minimum(d.max(1), 0) - 0.07 + 0.02 * np.cos(a * 9) ** 2) * 0.75
    c.part('cuff', cuff, bones='body', voxel=0.024, tris=1500)
    c.layer('flake', base=0xffffff)
    z = ray_z(HAND, 0, 0.78)
    c.part('flake', flake((0.0, 0.78, z - 0.004), 0.23, 0.028), bones='body', voxel=0.0125, tris=1100)
    c.build()


def cocoa():
    c = start('cocoa', 0xe85a5f, 0.02)
    POT = rev([(0, 0.05), (0.34, 0.05), (0.43, 0.13), (0.46, 0.4), (0.46, 0.8), (0.40, 0.8), (0.39, 0.62), (0, 0.6)], 0.035)
    HAN = tube([(0.42, 0.66, 0), (0.66, 0.68, 0), (0.75, 0.46, 0), (0.62, 0.27, 0), (0.42, 0.26, 0)], [0.075] * 5, 30)
    Z = lambda x, y: ray_z(POT, x, y)
    hz = Z(0, 0.44)
    heart = U(0.03, *[cone((s * 0.075, 0.49, hz), (0, 0.33, hz + 0.005), 0.088, 0.03) for s in (-1, 1)])
    c.part('mug', U(0.03, POT, HAN), bones='body', voxel=0.028, tris=2100, paints=[(0xfff1dc, lambda P, N: 0.735 - P[:, 1]), (0xfff1dc, lambda P, N: heart(P * arr([1, 1, 0]) + arr([0, 0, hz])) - 0.0 + np.where(N[:, 2] > 0.2, 0, 9), 0.03)])
    c.layer('drink', base=0x8a4f34)
    c.part('cocoa', ell((0, 0.7, 0), (0.4, 0.035, 0.4)), bones='body', voxel=0.03, tris=260, paints=[(0xb9784f, lambda P, N: np.abs(np.hypot(P[:, 0], P[:, 2]) - 0.27) - 0.02)])
    c.layer('mallow', base=0xfffaf2)
    m = lambda x, y, z, dg: move(rev([(0, -0.07), (0.075, -0.07), (0.075, 0.07), (0, 0.07)], 0.036), (x, y, z), dg)
    c.part('mallows', U(0, m(-0.17, 0.78, 0.13, (20, 0, 12)), m(0.14, 0.785, 0.17, (0, 0, -24)), m(0.02, 0.8, -0.12, (70, 20, 0))), bones='body', voxel=0.02, tris=900)
    c.build()


def crumble(P, f=9.0, ph=0.0):
    """-1..1: a crumbly, irregular bumpiness (sines in many directions), for packed snow"""
    v = np.zeros(len(P))
    for i in range(9):
        a, b = i * 2.399 + ph, math.asin(1 - 2 * (i + 0.5) / 9)
        n = arr([math.cos(b) * math.cos(a), math.sin(b), math.cos(b) * math.sin(a)])
        v += np.sin(P @ n * f * (0.75 + 0.11 * i) + i * 1.7 + ph)
    return v / 3.2


def snowball():
    c = start('snowball', 0xf4f9ff, 0.022)
    c.shade = under(1.0, (0.46, 0.62, 0.98), top=0.75, low=-0.7)
    AT = (((-0.38, 0.35, 0.05), 0.38), ((0.38, 0.34, 0.0), 0.365), ((0.02, 0.86, 0.02), 0.345))
    dents = [[arr(d) / np.linalg.norm(d) for d in ds] for ds in (          # where two small hands pressed it (each seen from the front)
        ((-0.5, 0.35, 0.8), (0.35, -0.25, 0.9), (-0.9, -0.2, 0.3), (0.1, 0.95, 0.3)),
        ((0.45, 0.3, 0.85), (-0.3, -0.35, 0.9), (0.95, -0.1, 0.2), (0.1, 0.9, 0.45)),
        ((-0.4, 0.05, 0.9), (0.5, 0.5, 0.7), (0.85, -0.3, 0.4), (-0.6, 0.75, 0.2)))]
    def pits(P, i):
        at, r = AT[i]; q = (P - arr(at)) / r
        return sum(np.exp(-(np.linalg.norm(q - n, axis=1) / 0.36) ** 2) for n in dents[i])
    def lump(i):
        at, r = AT[i]
        def f(P):
            q = P - arr(at)
            return (np.linalg.norm(q, axis=1) - r + 0.075 * r * pits(P, i) - 0.011 * crumble(P, 11, i * 1.3) - 0.011 * crumble(P, 30, i * 2.1)) * 0.85
        return f
    for i in range(3):
        c.part('ball%d' % i, floor_flat(lump(i), k=0.08), bones='body', voxel=0.023, tris=1250,
               ao=[(ell(AT[j][0], (AT[j][1],) * 3), 0.2, 0.5) for j in range(3) if j != i])
    # what fell off while she was rolling them
    for k, (x, z, r) in enumerate(((-0.72, 0.36, 0.085), (0.12, 0.44, 0.1), (0.7, 0.36, 0.07), (-0.2, 0.52, 0.055))):
        c.part('crumb%d' % k, floor_flat(lambda P, x=x, z=z, r=r: np.linalg.norm((P - arr([x, r * 0.75, z])) * arr([1, 1.15, 1]), axis=1) - r - 0.013 * crumble(P, 22, x * 5), k=0.03), bones='body', voxel=0.022, tris=120)
    c.build()


def jug():
    c = start('jug', 0xffffff, 0.02, tint=0xff5d68)
    POT = rev([(0, 0.04), (0.3, 0.04), (0.42, 0.14), (0.47, 0.36), (0.42, 0.62), (0.33, 0.8), (0.33, 0.95), (0.275, 0.95), (0.275, 0.8), (0.34, 0.6), (0.34, 0.3), (0, 0.24)], 0.034)
    LIP = tube([(-0.2, 0.84, 0), (-0.36, 0.93, 0), (-0.52, 1.03, 0)], [0.14, 0.115, 0.075], 16)
    CUT = tube([(-0.05, 0.98, 0), (-0.36, 1.01, 0), (-0.62, 1.1, 0)], [0.15, 0.085, 0.055], 16)
    BODY = sub(0.03, U(0.09, POT, LIP), CUT)
    c.part('pot', BODY, bones='body', voxel=0.027, tris=2300)
    c.layer('trim', base=0xfff4e2)
    c.part('handle', tube([(0.3, 0.86, 0), (0.55, 0.9, 0), (0.71, 0.7, 0), (0.64, 0.42, 0), (0.42, 0.32, 0)], [0.066, 0.066, 0.068, 0.062, 0.058], 30), bones='body', voxel=0.024, tris=700)
    z = ray_z(BODY, 0, 0.42)
    c.part('label', lambda P: np.maximum(ell((0, 0.42, z - 0.13), (0.25, 0.235, 0.2))(P), BODY(P) - 0.018), bones='body', voxel=0.018, tris=700)
    c.layer('juice', base=0xffffff)
    c.part('juice', ell((0, 0.81, 0), (0.285, 0.03, 0.285)), bones='body', voxel=0.026, tris=200)
    zz = z + 0.02
    c.layer('berry', base=0xff4a5a)
    c.part('b', U(0.06, ell((0, 0.44, zz), (0.125, 0.09, 0.05)), ell((0, 0.35, zz), (0.07, 0.085, 0.045))), bones='body', voxel=0.015, tris=420,
           paints=[(0xffe08a, lambda P, N: np.min([np.hypot(P[:, 0] - x, (P[:, 1] - y) * 0.75) - 0.0115 for x, y in ((-0.06, 0.44), (0.0, 0.42), (0.06, 0.44), (-0.03, 0.37), (0.035, 0.365), (0.0, 0.32))], axis=0), 0.012)])
    c.part('bl', U(0.0, *[ell((x, 0.52, zz + 0.02), (0.055, 0.026, 0.03), (0, 0, d)) for x, d in ((-0.05, 24), (0.05, -24), (0, 90))]), bones='body', voxel=0.013, tris=300, base=0x58b85c)
    c.layer('lemon', base=0xffd23a)
    LEM = move(U(0.05, ell((0, 0, 0), (0.135, 0.098, 0.05)), ell((-0.14, 0, 0), (0.034, 0.03, 0.03)), ell((0.145, 0, 0), (0.026, 0.024, 0.026))), (0, 0.4, zz), (0, 0, 24))
    c.part('o', LEM, bones='body', voxel=0.0145, tris=460, paints=[(0xfff0a0, lambda P, N: np.hypot((P[:, 0] + 0.045) * 0.7, P[:, 1] - 0.425) - 0.026, 0.015)])
    c.part('ol', ell((0.075, 0.545, zz + 0.01), (0.075, 0.034, 0.03), (0, 0, 30)), bones='body', voxel=0.013, tris=160, base=0x58b85c)
    c.layer('blueberry', base=0x4d7be6)
    BB = ((-0.075, 0.44), (0.078, 0.43), (0.0, 0.335))
    crown = lambda P, N: np.min([np.hypot(P[:, 0] - x + 0.012, P[:, 1] - y - 0.018) - 0.024 for x, y in BB], axis=0)
    c.part('g', U(0.0, *[ell((x, y, zz + 0.008 * i), (0.083, 0.08, 0.052)) for i, (x, y) in enumerate(BB)]), bones='body', voxel=0.0135, tris=700, paints=[(0x2c4aa8, crown, 0.012)])
    c.part('gl', U(0.0, ell((-0.04, 0.545, zz + 0.01), (0.07, 0.03, 0.03), (0, 0, -24)), ell((0.06, 0.55, zz + 0.012), (0.06, 0.028, 0.03), (0, 0, 28))), bones='body', voxel=0.013, tris=220, base=0x58b85c)
    c.layer('skin')
    c.anchor('spout', (-0.6, 1.06, 0))
    c.build()


def lolly():
    c = start('lolly', 0xffffff, 0.018, tint=0xff5d68)
    def body(P):
        # a rounded slab: square at the top (where the stick goes in), round at the tip, two shallow flutes
        w = 0.31 - 0.02 * step(-0.2, -1.0, P[:, 1])
        r = w * 0.98
        qy = np.where(P[:, 1] < -1.0 + r, P[:, 1] + 1.0 - r, 0.0)
        side = np.hypot(P[:, 0], qy) - w
        q = np.stack([side + 0.075, np.abs(P[:, 2]) - 0.16 + 0.075, P[:, 1] + 0.075 + 0.0], 1)
        d = np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - 0.075
        fl = sum(np.exp(-((P[:, 0] - x) / 0.045) ** 2) for x in (-0.11, 0.11)) * step(-0.12, -0.24, P[:, 1]) * step(-0.86, -0.72, P[:, 1])
        return d + 0.022 * fl
    c.part('ice', body, bones='body', voxel=0.028, tris=1500)
    c.layer('stick', base=0xe8bd84)
    c.part('stick', box((0, 0.17, 0), (0.085, 0.25, 0.034), 0.032), bones='body', voxel=0.018, tris=360)
    c.build()


def rack():
    c = start('rack', 0xc98a55, 0.022)
    H = 1.3
    hole = lambda P: np.min([np.maximum(np.abs(P[:, 0] - x) - 0.36, np.abs(P[:, 2]) - 0.21) for x in (-1, 0, 1)], axis=0)
    c.part('board', sub(0.03, box((0, H, 0), (1.62, 0.075, 0.44), 0.05), hole), bones='body', voxel=0.034, tris=1900, paints=[
        (0xe3ab74, lambda P, N: H + 0.045 - P[:, 1])])
    for s in (-1, 1):
        c.part('leg%d' % s, U(0.03, box((s * 1.5, 0.66, 0), (0.085, 0.62, 0.36), 0.05), box((s * 1.5, 0.08, 0), (0.12, 0.08, 0.52), 0.05)), bones='body', voxel=0.034, tris=700, ao=[(box((0, H, 0), (1.62, 0.075, 0.44)), 0.14, 0.4)])
    # a dark plank back, so clear moulds and whatever is in them stand out against it
    def back(P):
        gap = np.abs(P[:, 1] / 0.29 - np.round(P[:, 1] / 0.29)) * 0.29
        return box((0, 0.725, -0.34), (1.46, 0.565, 0.05), 0.03)(P) + 0.026 * np.exp(-(gap / 0.03) ** 2)
    c.part('back', back, bones='body', voxel=0.045, tris=800, base=0x7d5138, paints=[(0x8c5d40, lambda P, N: np.sin(P[:, 0] * 2.2 + np.floor(P[:, 1] / 0.29 + 0.5) * 2.4) * 0.1 + 0.02, 0.05)], ao=[(box((0, H, 0), (1.62, 0.075, 0.44)), 0.3, 0.45)])
    c.part('rail', box((0, 0.13, -0.24), (1.45, 0.07, 0.06), 0.04), bones='body', voxel=0.028, tris=300, base=0xb87846)
    c.build()


def bricks(f, W=0.62, Hb=0.44, depth=0.03, soft=0.035):
    """cut brick joints into a wall that faces +z"""
    def g(P):
        row = np.floor(P[:, 1] / Hb)
        u = P[:, 0] / W + 0.5 * (row % 2)
        dx = np.abs(u - np.round(u)) * W
        dy = np.abs(P[:, 1] / Hb - np.round(P[:, 1] / Hb)) * Hb
        return f(P) + depth * np.exp(-(np.minimum(dx, dy) / soft) ** 2)
    return g


def gate():
    c = start('gate', 0xeaf2fd, 0.026)
    c.shade = under(0.8, SHADE, top=0.4, low=-0.6)
    W, H = 1.5, 2.75
    def opening(P):
        r = 1.5; y0 = H - r * 0.82
        x, y = P[:, 0] / W, (P[:, 1] - y0) / (r * 0.82)
        return (np.where(y > 0, np.sqrt(x * x + np.maximum(y, 0) ** 2), np.abs(x)) - 1) * W * 0.85
    # stones round the arch, then two square posts
    def arch(P):
        d = opening(P)
        q = np.stack([np.abs(d - 0.27) - 0.27 + 0.09, np.abs(P[:, 2]) - 0.5 + 0.09], 1)
        s = np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - 0.09
        a = np.arctan2(P[:, 1] - 1.2, P[:, 0])
        k = a / math.pi * 13
        j = np.abs(k - np.round(k)) / 13 * math.pi * 1.7
        yk = np.abs(P[:, 1] / 0.44 - np.round(P[:, 1] / 0.44)) * 0.44
        j = np.where(P[:, 1] > 1.4, j, yk)
        return np.maximum(s + 0.034 * np.exp(-(j / 0.036) ** 2), -P[:, 1] - 0.05)
    c.part('arch', arch, bones='body', voxel=0.05, tris=4200, paints=[(0xc6dcf6, lambda P, N: opening(P) - 0.05)])
    c.layer('snow', base=SNOW)
    def cap(P):      # snow lying along the top of the arch, thick in the middle
        d = opening(P) - 0.54
        t = 0.17 + 0.05 * np.sin(P[:, 0] * 3.1 + 0.6)
        q = np.stack([d / t, P[:, 2] / 0.6], 1)
        e = (np.linalg.norm(np.stack([np.abs(q[:, 0]), np.maximum(np.abs(q[:, 1]) - 0.55, 0) * 2], 1), axis=1) - 1) * 0.15
        return np.maximum(e, (2.15 - 0.2 * np.sin(P[:, 0] * 2 + 1)) - P[:, 1])
    c.part('cap', cap, bones='body', voxel=0.05, tris=1500)
    for s, r in ((-1, 0.62), (1, 0.7)):
        c.part('drift%d' % s, lambda P, s=s, r=r: np.maximum(U(0.2, ell((s * 1.95, 0, 0.35), (r, 0.42, 0.62)), ell((s * 2.35, 0, 0.1), (r * 0.8, 0.62, 0.6)))(P), -P[:, 1] - 0.05), bones='body', voxel=0.055, tris=600)
    c.build()


def wall():
    c = start('wall', 0xeaf2fd, 0.026)
    c.shade = under(0.8, SHADE, top=0.4, low=-0.6)
    c.part('wall', lambda P: np.maximum(bricks(box((0, 0.6, 0), (1.32, 0.72, 0.36), 0.1), W=0.66, Hb=0.42, depth=0.032, soft=0.036)(P), -P[:, 1] - 0.05), bones='body', voxel=0.05, tris=1700)
    c.layer('snow', base=SNOW)
    def cap(P):
        t = 0.13 + 0.05 * np.sin(P[:, 0] * 2.7 + 0.8) + 0.03 * np.sin(P[:, 0] * 6.1)
        return U(0.02, lambda Q: (np.linalg.norm(np.stack([np.maximum(np.abs(Q[:, 0]) - 1.22, 0) / 0.14, (Q[:, 1] - 1.3) / np.maximum(t, 0.05), np.maximum(np.abs(Q[:, 2]) - 0.26, 0) / 0.16], 1), axis=1) - 1) * 0.12)(P)
    c.part('cap', cap, bones='body', voxel=0.045, tris=900)
    c.build()


def stand():
    c = start('stand', 0xf6faff, 0.022)
    c.shade = under(0.9, SHADE, top=0.6, low=-0.4)
    # shovelled snow: overlapping scoops with a hollow patted into the top, crumbs round the foot
    SC = (((0.0, 0.04, 0.0), (0.74, 0.5, 0.62)), ((-0.5, 0.0, 0.16), (0.42, 0.33, 0.4)), ((0.5, 0.0, 0.12), (0.44, 0.36, 0.42)), ((0.14, 0.0, 0.42), (0.46, 0.27, 0.32)), ((-0.24, 0.02, -0.32), (0.5, 0.38, 0.36)))
    def f(P):
        d = U(0.09, *[ell(a, b) for a, b in SC])(P) - 0.02 * crumble(P, 8, 0.4) - 0.011 * crumble(P, 24, 1.9)
        d = sub(0.1, lambda Q: d, lambda Q: 0.42 + 0.012 * crumble(Q, 14, 3.0) - Q[:, 1])(P)
        return np.maximum(d, -P[:, 1] - 0.05) * 0.85
    c.part('heap', f, bones='body', voxel=0.032, tris=1800)
    for k, (x, z, r) in enumerate(((-0.86, 0.42, 0.085), (0.62, 0.62, 0.075), (0.93, 0.36, 0.055), (-0.5, 0.66, 0.05))):
        c.part('crumb%d' % k, floor_flat(lambda P, x=x, z=z, r=r: np.linalg.norm((P - arr([x, r * 0.75, z])) * arr([1, 1.15, 1]), axis=1) - r - 0.012 * crumble(P, 22, x * 5), k=0.03), bones='body', voxel=0.022, tris=110)
    c.build()


for fn in (sun, mitten, cocoa, snowball, jug, lolly, rack, gate, wall, stand):
    if not ONLY or fn.__name__ in ONLY:
        fn()
