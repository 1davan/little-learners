"""Dino Island's plants, stones and volcano (engine/scenery-dino.js, the world map). One file, one layer per piece; every
piece stands on y = 0 around its own origin and the scenery places the layers separately. Leaf layers are painted white
and grey (tinted per look).
  skin                 a round boulder, 2.2 wide, 1.35 tall
  moss                 the plump moss cushion that lies on that boulder (tinted)
  trunk / crown        tree fern: a shaggy ringed trunk with rolled-up young fronds (3.9 tall); its umbrella of fronds,
                       drawn round the origin so it can sway: put it at y 3.86
  fern                 a ground fern, 2.2 wide, 0.95 tall
  cycad / cycadleaf    a fat pineapple trunk with an orange cone; its stiff ring of leaves (tinted)
  bigleaf              three giant leaves on thick stalks, 2.3 tall
  volcano / foothill / lava   a round, chubby volcano, 6 tall, 11 wide; the green skirt round its foot; the warm icing
                       in its mouth and the drips down its side
  puff                 one soft ball of smoke, radius ~0.5
  sprig                a small ring of fern leaves that lies round a home pedestal's rim (radius ~1.4)
  firefly / fireglow   a chubby firefly for the button; its glowing tail"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from landkit import Land, ripple, smooth, rounded, TAU

STONE, STONE_D, STONE_L = 0xb9aea6, 0x9c918d, 0xd0c7bd
BARK, BARK_D, BARK_L = 0x8f6547, 0x6f4b36, 0xa97c58
SPROUT, SPROUT_D = 0xa9cf5a, 0x86b246
G1, G2, G3 = 0xffffff, 0xe3e3e3, 0xc2c6c2

p = Land('prop_dinoland', base=STONE, target_faces=3000)


# ---- boulder ----
def boulder(a, t):
    th = t * 0.72 * math.pi if t < 0.9 else math.pi * (0.648 + (t - 0.9) * 3.52)
    s, c = math.sin(th), math.cos(th)
    r = 1 + ripple(a, (2, 0.07, 0.6), (3, 0.05, 2.0)) * s
    x, z = math.copysign(abs(math.sin(a)) ** 0.9, math.sin(a)), math.copysign(abs(math.cos(a)) ** 0.9, math.cos(a))
    y = 0.62 + 0.74 * math.copysign(abs(c) ** 0.86, c) * (1 + 0.06 * math.sin(a + 1))
    return (1.1 * r * x * s ** 0.8 if s > 0 else 0, max(-0.12, y), 0.92 * r * z * s ** 0.8 if s > 0 else 0)


p.soft()
p.shell(boulder, seg=26, rows=11)
p.paint_fn(lambda q, n: q.y < 0.3 + 0.07 * math.sin(q.x * 4 + q.z * 3), STONE_D)
p.layer('moss', base=G1).soft()
p.coat(boulder, lambda a: 0.5 + 0.075 * math.sin(a * 5 + 0.5) + 0.05 * math.sin(a * 3 + 2), seg=30, rows=4, h=0.09)
p.paint_fn(lambda q, n: n.y < 0.12, G3)
p.paint_fn(lambda q, n: any(math.hypot(q.x - x, q.z - z) < r and n.y > 0.4 for x, z, r in ((0.1, 0.45, 0.2), (-0.4, 0.1, 0.14), (0.5, -0.05, 0.16))), G2)

# ---- tree fern ----
p.layer('trunk', base=BARK).soft()
H = 3.8
trunk_r = lambda y: 0.36 - 0.13 * smooth(0.2, 2.2, y) + 0.1 * smooth(2.9, H, y) + 0.2 * (1 - smooth(0, 0.5, y))
p.lathe([(0, -0.05)] + [(trunk_r(H * i / 12), H * i / 12 - 0.05 * (i == 0)) for i in range(13)] + [(0, H + 0.05)], seg=16)
SH = []                                                               # a shaggy coat: rows of long pointed scales, hanging down
for r in range(8):
    y = 0.62 + r * 0.45
    for i in range(7):
        a = TAU * (i + 0.5 * (r % 2) + 0.12 * math.sin(r * 3 + i)) / 7
        R = trunk_r(y)
        o, s = (math.sin(a), math.cos(a)), (math.cos(a), -math.sin(a))
        ln = 0.52 + 0.07 * math.sin(r * 2 + i * 1.9)
        P = lambda u, v, d: (o[0] * (R + d) + s[0] * u, y + v, o[1] * (R + d) + s[1] * u)
        w = R * 0.66
        p.mesh([P(-w, 0.05, -0.06), P(w, 0.05, -0.06), P(w * 0.8, -ln * 0.6, 0.05), P(0, -ln, 0.1), P(-w * 0.8, -ln * 0.6, 0.05), P(0, -ln * 0.35, 0.1), P(0, 0.05, 0.0)],
               [(0, 6, 5, 4), (6, 1, 2, 5), (4, 5, 3), (5, 2, 3), (0, 4, 3, 2, 1, 6)])
for i, (a, h) in enumerate(((0.9, 1.25), (2.5, 0.95), (4.0, 1.12), (5.4, 0.85))):
    p.curl((0.12 * math.cos(a), H - 0.05, 0.12 * math.sin(a)), a, h, r=0.075, R=0.2, lean=0.3)
p.paint_fn(lambda q, n: q.y < H and n.y < -0.12, BARK_D)
p.paint_fn(lambda q, n: q.y < H and (q.y - 0.62 + 0.45) % 0.45 < 0.16 and math.hypot(q.x, q.z) < trunk_r(q.y) + 0.1 and n.y > -0.05, BARK_L)
p.paint_fn(lambda q, n: q.y > H + 0.04, SPROUT)

NF = 11
p.layer('crown', base=G1).soft()
for i in range(NF):
    az = TAU * i / NF + 0.2
    up = i % 2
    p.frond((0.1 * math.cos(az), 0, 0.1 * math.sin(az)), az, 2.5 + 0.18 * math.sin(i * 2.1) - 0.3 * up, rise=0.85 + 0.35 * up, droop=1.3 + 0.12 * math.sin(i * 1.3) - 0.35 * up,
            w=0.4, lobes=12, notch=0.34, fold=0.3, thick=0.05)

# ---- ground fern ----
p.layer('fern', base=G1).soft()
for i in range(7):
    az = TAU * i / 7 + 0.35
    up = i % 2
    p.frond((0.05 * math.cos(az), 0, 0.05 * math.sin(az)), az, 1.12 - 0.3 * up, rise=0.5, droop=0.72 - 0.12 * up, lift=0.62 + 0.38 * up, w=0.28, lobes=7, notch=0.34, fold=0.28, thick=0.04)

# ---- cycad ----
p.layer('cycad', base=BARK_L).soft()
CY = 1.05


def barrel(y):
    return 0.52 + 0.14 * math.sin(math.pi * min(1, y / CY * 0.9 + 0.08))


p.lathe(rounded([(0, 0), (0.5, 0), (0.62, 0.4), (0.6, 0.75), (0.42, CY), (0, CY + 0.02)], 0.12), seg=20)
for r in range(5):                                                    # overlapping leaf bases, like a pineapple
    y = 0.1 + r * 0.2
    for i in range(10):
        a = TAU * (i + 0.5 * (r % 2)) / 10
        R = barrel(y)
        o, s = (math.sin(a), math.cos(a)), (math.cos(a), -math.sin(a))
        P = lambda u, v, d: (o[0] * (R + d) + s[0] * u, y + v, o[1] * (R + d) + s[1] * u)
        V = [P(-0.17, 0, -0.08), P(0.17, 0, -0.08), P(0, -0.1, -0.06), P(0, 0.24, -0.06), P(0, 0.06, 0.1)]
        p.mesh(V, [(0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (0, 3, 1, 2)])
p.paint_fn(lambda q, n: n.y < -0.1 or q.y < 0.07, BARK)
CONE = [(0, 0), (0.2, 0.02), (0.27, 0.2), (0.25, 0.42), (0.16, 0.62), (0, 0.7)]
for r in range(6):
    y = CY + 0.02 + r * 0.105
    R = [0.21, 0.26, 0.265, 0.23, 0.17, 0.09][r]
    p.lathe(rounded([(0, 0), (R, 0.0), (R * 1.06, 0.08), (R * 0.72, 0.15), (0, 0.16)], 0.04, n=2), pos=(0, y, 0), seg=12)
p.paint_fn(lambda q, n: q.y > CY + 0.03 and math.hypot(q.x, q.z) < 0.3, 0xf2a03c)
p.paint_fn(lambda q, n: q.y > CY + 0.03 and math.hypot(q.x, q.z) < 0.3 and n.y < 0.05, 0xd97f2a)
p.layer('cycadleaf', base=G1).soft()
for i in range(12):
    az = TAU * i / 12
    up = i % 2
    p.frond((0.3 * math.cos(az), CY - 0.05, 0.3 * math.sin(az)), az, 1.65 - 0.2 * up, rise=0.32, droop=0.85 - 0.3 * up, lift=0.5 + 0.45 * up, w=0.22, lobes=8, notch=0.42, fold=0.25, thick=0.045)

# ---- giant leaves ----
p.layer('bigleaf', base=G1).soft()
p.leaf((0.0, 0, -0.12), 1.35, 1.75, 1.45, 0.86, pitch=-28, droop=0.42, cup=-0.16)
p.leaf((-0.14, 0, 0.05), 2.65, 1.25, 1.3, 0.78, pitch=-24, droop=0.42, cup=-0.16)
p.leaf((0.16, 0, 0.08), 0.5, 1.0, 1.25, 0.76, pitch=-22, droop=0.42, cup=-0.16)
p.leaf((0.03, 0, 0.16), 1.75, 0.5, 1.0, 0.62, pitch=-12, droop=0.4, cup=-0.14)
p.paint_fn(p.on_vein, 0xd9dcd2)

# ---- volcano ----
VH, VR = 6.0, 5.4


def cone(a, t):
    """a soft hill: steep shoulders, a wide mouth; t 0 = the middle of the crater floor, 0.2 the rim, 1 under the foot"""
    if t < 0.2:
        u = t / 0.2
        r, y = 1.12 * u, VH - 0.4 + (0.4 + 0.1 * math.sin(a * 3 + 1)) * smooth(0.55, 0.95, u)
    elif t < 0.97:
        u = (t - 0.2) / 0.77
        r = 1.12 + (VR - 1.12) * (0.42 * u + 0.58 * u ** 2.3)
        y = VH * (1 - u ** 1.12) + 0.1 * math.sin(a * 3 + 1) * (1 - smooth(0, 0.15, u)) + 0.14 * math.sin(min(1, u * 8) * math.pi) - 0.1 * u
    else:
        r, y = VR * (1 - t) / 0.03, -0.1
    fl = smooth(0.22, 0.6, t)
    r *= 1 + fl * ripple(a, (7, 0.05, 0.4), (4, 0.05, 1.7), (11, 0.016, 0))
    return (r * math.sin(a), y, r * math.cos(a) * 0.92)


ROCK, ROCK_D, ROCK_L = 0xc79a86, 0xae7f72, 0xdcb59b
p.layer('volcano', base=ROCK).soft()
p.shell(cone, seg=60, rows=22)
rad = lambda q: math.hypot(q.x, q.z / 0.92)
p.paint_fn(lambda q, n: math.sin(math.atan2(q.x, q.z) * 7 + 0.4 + 0.25 * math.sin(q.y * 1.7)) < -0.45 - 0.6 * smooth(2.6, 5.4, q.y), ROCK_D)
p.paint_fn(lambda q, n: q.y > VH - 0.42 + 0.16 * math.sin(math.atan2(q.x, q.z) * 5), ROCK_L)
p.layer('foothill', base=G1).soft()


def skirt(a, t):
    e = 0.7 + 0.045 * math.sin(a * 6 + 1) + 0.03 * math.sin(a * 9)
    if t < 0.2:
        x, y, z = cone(a, e + 0.02 - 0.0 * t)
        k = t / 0.2
        return (x * k * 0.98, y - 0.12, z * k * 0.98)
    u = (t - 0.2) / 0.8
    if t >= 1:
        return (0, -0.5, 0)
    x, y, z = cone(a, min(0.965, e + (0.965 - e) * u * 1.15))
    b = 1.02 + 0.07 * abs(math.sin(a * 9 + u * 5)) ** 0.7 * math.sin(math.pi * min(1, u * 1.15))
    return (x * b, y + 0.2 * math.sin(math.pi * min(1, u * 1.1)) if u < 0.92 else -0.45, z * b)


p.shell(skirt, seg=80, rows=10)
p.layer('lava', base=0xffa640).soft()
DRIPS = [(0.2, 0.2, 0.3), (-0.52, 0.17, 0.17), (0.95, 0.17, 0.2), (2.9, 0.2, 0.26), (-1.9, 0.18, 0.2)]


def run(a):
    e = 0.225 + 0.01 * math.sin(a * 6)
    for c, w, l in DRIPS:                                              # round-ended runs, like icing on a bun
        d = abs((a - c + math.pi) % TAU - math.pi) / w
        if d < 1:
            e = max(e, 0.225 + l - 0.075 + 0.075 * (1 - d * d) ** 0.5)
        elif d < 1.7:
            e = max(e, 0.225 + 0.03 * (1.7 - d) / 0.7)
    return e


p.coat(cone, run, seg=90, rows=11, h=0.13, lip=0.012)
p.paint_fn(lambda q, n: q.y > VH - 0.3 and rad(q) < 1.0, 0xffd873)

# ---- smoke ----
p.layer('puff', base=0xffffff).soft()


def ball(c, r, seg=16, rows=9):
    p.shell(lambda a, t: (c[0] + r * math.sin(t * math.pi) * math.sin(a), c[1] + r * math.cos(t * math.pi), c[2] + r * math.sin(t * math.pi) * math.cos(a)), seg, rows)


for c, r in (((0, -0.02, 0), 0.34), ((-0.3, -0.08, 0.04), 0.22), ((0.31, -0.06, 0.02), 0.23), ((0.1, 0.22, 0.02), 0.25), ((-0.17, 0.17, -0.03), 0.21), ((0.02, -0.06, 0.24), 0.2)):
    ball(c, r, 14, 8)

# ---- pedestal trim: ferns laid round the rim ----
p.layer('sprig', base=G1).soft()
for i in range(18):
    a = TAU * i / 18
    out = i % 2
    R = 1.4 if out else 1.32
    p.frond((R * math.cos(a), 0.17, R * math.sin(a)), a + math.pi / 2 + (-0.62 if out else 0.3), 0.6, rise=0.12, droop=0.2 if out else 0.1, lift=0.02, w=0.17, lobes=5, notch=0.4, fold=0.2, thick=0.03, stalk=0.02)

# ---- firefly (facing +z, for the button) ----
p.layer('firefly', base=0x8d78bd).soft()
ball((0, 0.98, 0.0), 0.33, 48, 28)                                     # head
p.shell(lambda a, t: (0.27 * math.sin(t * math.pi) * math.sin(a), 0.55 + 0.27 * math.cos(t * math.pi), 0.24 * math.sin(t * math.pi) * math.cos(a)), 18, 10)
for s in (-1, 1):
    p.tube([(s * 0.1, 1.27, 0), (s * 0.17, 1.42, 0.02), (s * 0.29, 1.5, 0.04)], 0.028, rseg=6)
    ball((s * 0.31, 1.52, 0.04), 0.06, 10, 7)
    p.shell(lambda a, t, s=s: (s * 0.44 + (0.34 * math.sin(t * math.pi) * math.sin(a)), 0.72 + 0.17 * math.cos(t * math.pi) + s * (0.34 * math.sin(t * math.pi) * math.sin(a)) * 0.55, -0.16 + 0.05 * math.sin(t * math.pi) * math.cos(a)), 18, 10)
p.paint_fn(lambda q, n: q.z < -0.09 and abs(q.x) > 0.16, 0xe6f0ff)
p.paint_fn(lambda q, n: q.y > 1.42, 0xffd65a)
p.paint_fn(lambda q, n: q.z > 0.12 and (q.x / 0.29) ** 2 + ((q.y - 0.94) / 0.235) ** 2 < 1, 0xffe2c4)
p.paint_fn(lambda q, n: q.z > 0.2 and (abs(q.x) - 0.12) ** 2 + (q.y - 1.0) ** 2 < 0.058 ** 2, 0x3a2838)
p.paint_fn(lambda q, n: q.z > 0.2 and abs(q.x) < 0.075 and abs(q.y - 0.87 - 2.2 * q.x * q.x) < 0.014, 0x3a2838)
p.paint_fn(lambda q, n: q.z > 0.18 and ((abs(q.x) - 0.2) / 0.06) ** 2 + ((q.y - 0.89) / 0.04) ** 2 < 1, 0xff9fb4)
p.layer('fireglow', base=0xffe45c).soft()
p.shell(lambda a, t: (0.31 * math.sin(t * math.pi) * math.sin(a), 0.27 + 0.29 * math.cos(t * math.pi), 0.28 * math.sin(t * math.pi) * math.cos(a)), 22, 12)
p.paint_fn(lambda q, n: math.hypot(q.x + 0.07, q.y - 0.32) < 0.13 and q.z > 0, 0xfff7b8)

p.layer('skin')
p.extras['outline'] = 0.025
p.build()
