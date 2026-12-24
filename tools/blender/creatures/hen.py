import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from birdkit import Bird, V, TAU, upper, lower

# Mother hen: a round head on a big plump caramel body, a speckled cream bib, a red comb and wattles,
# big folded wings with brown flight feathers, a proud five-feather fan of a tail and chunky three-toed feet.
# About 2.2 tall, comb included, so she stands well below the cow. Head and body are separate balls (see birdkit.py).
BODY = 0xf0a45c     # warm caramel
CREAM = 0xfff0d6
MARK = 0xf0c48e
WING = 0xd9843f
TIP = 0xa85a30
COMB = 0xf5434f
BEAK = 0xffc02e
BEAK_LO = 0xef9a1f
LEG = 0xffa92e
BLUSH = 0xf5795a

c = Bird('hen', base=BODY, voxel=0.022)
# ---- body: plump and low, chesty in front, rising to the tail ----
c.blob((0, 0.76, -0.04), (0.74, 0.58, 0.7))
c.blob((0, 0.82, 0.2), (0.56, 0.48, 0.46))
c.blob((0, 0.98, -0.42), (0.42, 0.38, 0.36))
c.blob((0, 1.2, 0.05), (0.42, 0.24, 0.36))
c.wrap((0, 0.78, -0.02), seg=42, rings=22)
# bib, speckled with a few soft dabs
c.patch(lambda a: (0, 0.8) if a is None else (0.4 * math.cos(a) * (1 - 0.1 * math.sin(a)), 0.79 + 0.37 * math.sin(a)), CREAM, 'body', seg=40, rings=6)
for x, y in ((-0.12, 0.98), (0.12, 0.98), (-0.23, 0.79), (0, 0.8), (0.23, 0.79), (-0.12, 0.61), (0.12, 0.61)):
    c.spot(x, y, 0.026, 0.038, MARK, 'body', lift=0.011, rings=1, seg=14)

# ---- head ----
HY, HZ = 1.6, 0.1
c.layer('head_ball', base=BODY, voxel=0.02)
c.blob((0, HY, HZ), (0.56, 0.52, 0.51), group='head')
c.mirror(lambda s: c.blob((s * 0.25, HY - 0.17, HZ + 0.12), (0.22, 0.18, 0.22), group='head'))
c.wrap((0, HY - 0.05, HZ), seg=36, rings=18)
c.mirror(lambda s: c.spot(s * 0.345, HY - 0.1, 0.075, 0.055, BLUSH, 'head', on='head_ball'))
c.layer('skin')

# ---- comb: three rounded lobes, turned a little so it reads from the front and from the side ----
TOP = HY + 0.5
YAW = math.radians(32)
along = V(math.cos(YAW), 0, -math.sin(YAW))
cb = lambda t: {'comb.1': 1 - max(0, min(1, (t - 0.4) / 0.4)), 'comb.2': max(0, min(1, (t - 0.4) / 0.4))}
for k, (off, h, r) in enumerate(((-1, 0.17, 0.1), (1, 0.17, 0.1), (0, 0.26, 0.115))):
    B = V(0, TOP - 0.1, HZ) + along * off * 0.1
    T = V(0, TOP + h, HZ) + along * off * 0.2
    c.loft([B, B.lerp(T, 0.55) + along * off * 0.02, T], [0.08, r, r * 0.98], [0.075, 0.08, 0.075], along.cross(V(0, 1, 0)), cb, COMB, a=0.15, b=0.36, rings=10, seg=12)

# ---- beak: chunky cone, seam curled up at the corners; two wattle drops below ----
BY, BZ = HY - 0.09, HZ + 0.4
smile = lambda p: (p.x, p.y + 2.6 * p.x * p.x * max(0, min(1, 1 - (p.y - BY) / 0.12)), p.z)
c.loft([(0, BY, BZ), (0, BY, BZ + 0.15), (0, BY - 0.045, BZ + 0.29)], [0.165, 0.13, 0.05], [0.135, 0.11, 0.045], (0, 1, 0), 'head', upper(BEAK),
       h2=[0.02] * 3, a=0.1, b=0.4, rings=10, seg=18, warp=smile)
c.loft([(0, BY - 0.012, BZ), (0, BY - 0.018, BZ + 0.11), (0, BY - 0.04, BZ + 0.21)], [0.12, 0.095, 0.04], [0.02] * 3, (0, 1, 0), 'beak', lower(BEAK_LO),
       h2=[0.075, 0.065, 0.03], a=0.1, b=0.4, rings=8, seg=14, warp=smile)
for s in (-1, 1):
    c.loft([(s * 0.05, BY - 0.05, BZ + 0.03), (s * 0.07, BY - 0.16, BZ + 0.075), (s * 0.075, BY - 0.26, BZ + 0.075)], [0.04, 0.066, 0.076], [0.035, 0.05, 0.055], (0, 0.2, 1),
           'wattle.1', COMB, a=0.2, b=0.4, rings=9, seg=12)

# ---- tail: a proud fan of five broad feathers ----
tb = lambda t: {'tail.1': 1 - max(0, min(1, (t - 0.45) / 0.35)), 'tail.2': max(0, min(1, (t - 0.45) / 0.35))}
for k in (-2, 2, -1, 1, 0):
    a = math.radians(k * 27)
    L = 0.86 - 0.05 * abs(k)
    lay = 0.028 * (2 - abs(k))                  # the middle feather lies in front of its neighbours
    root = V(math.sin(a) * 0.1, 1.0, -0.48 - lay)
    d = V(math.sin(a) * 0.95, math.cos(a) * 0.95 + 0.06, -0.42).normalized()
    side_n = V(math.sin(a) * 0.35, 0.42, 1)
    c.loft([root, root + d * L * 0.5 + V(0, 0, -0.05), root + d * L + V(0, 0, 0.02)], [0.07, 0.145, 0.15], [0.05, 0.045, 0.035], side_n, tb,
           lambda t, an, p, k=k: TIP if t > 0.62 else WING, a=0.15, b=0.3, rings=12, seg=12)

# ---- wings: a big folded wing, rounded shoulder over four swept-back flight feathers ----
WROOT = lambda s: (s * 0.6, 1.12, 0.02)
def wing(s):
    bn = 'wing.L' if s < 0 else 'wing.R'
    n = V(s * 0.86, 0.2, 0.46).normalized()
    d = V(s * 0.24, -0.86, -0.46).normalized()
    w = d.cross(n).normalized()
    if w.z < 0:
        w = -w                                    # w: toward the leading (front) edge
    O = V(s * 0.665, 1.08, 0.06)
    for k, L in ((1.5, 0.56), (0.5, 0.68), (-0.5, 0.74), (-1.5, 0.7)):
        o = n * (-0.014 * k + 0.004)
        e = (d + w * 0.13 * k).normalized()
        A = O + w * (0.075 * k) + o
        c.loft([A + e * 0.15, A + e * L * 0.6, A + e * L], [0.1, 0.115, 0.085], [0.036, 0.04, 0.03], n, bn, TIP, a=0.15, b=0.42, rings=11, seg=12)
    c.loft([O - d * 0.15 - n * 0.08, O + d * 0.03 + n * 0.02, O + d * 0.27 + n * 0.035, O + d * 0.52 + n * 0.02],
           [0.14, 0.23, 0.265, 0.17], [0.09, 0.08, 0.066, 0.045], n, bn, WING, a=0.4, b=0.5, rings=14, seg=18)
c.mirror(wing)

# ---- legs ----
for s in (-1, 1):
    c.toes((s * 0.27, 0.42, 0.02), (s * 0.28, 0.1), 'leg.L' if s < 0 else 'leg.R', LEG, r=0.078, length=0.29, spread=38, toe_in=s * 8, shin=0.068)

# ---- rig ----
c.neck = (9, 10)
c.bone('body', (0, 0.3, 0), (0, 1.25, 0))
c.group_rules['body'] = ['main']
c.bone('head', (0, HY, HZ), (0, HY + 0.9, HZ), parent='body', group='head')
c.jaw((0, BY + 0.03, BZ + 0.05))
c.chain('comb', [(0, TOP - 0.1, HZ), (0, TOP + 0.1, HZ), (0, TOP + 0.3, HZ)], 'head', group='none')
c.bone('wattle.1', (0, BY - 0.06, BZ + 0.04), (0, BY - 0.42, BZ + 0.06), parent='head', group='none')
c.chain('tail', [(0, 1.0, -0.5), (0, 1.38, -0.7), (0, 1.8, -0.84)], 'body', group='none')
for s in (-1, 1):
    L = '.L' if s < 0 else '.R'
    c.bone('wing' + L, WROOT(s), (s * 0.82, 0.56, -0.28), parent='body', group='none')
    c.bone('leg' + L, (s * 0.27, 0.42, 0.02), (s * 0.28, 0.04, 0.1), parent='body', group='none')

c.face(center=(0, HY + 0.02, 0.0), radius=0.54, faceScale=1.0, mouth=0, cheeks=0, eyeSize=1.36, eyeX=0.37, eyeY=0.1)
for k, p in dict(nose=(0, BY, BZ + 0.27), eyeL=(-0.2, HY + 0.06), eyeR=(0.2, HY + 0.06), mouth=(0, BY - 0.04, BZ + 0.2),
                 tummy=(0, 0.8), handL=(-0.86, 0.62, -0.25), handR=(0.86, 0.62, -0.25),
                 footL=(-0.28, 0.05, 0.36), footR=(0.28, 0.05, 0.36), earL=(-0.4, HY + 0.1, 0.3), earR=(0.4, HY + 0.1, 0.3)).items():
    c.anchor(k, p, 'head' if p[1] > 1.3 else 'body')
c.build()
