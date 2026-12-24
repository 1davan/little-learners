import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from birdkit import Bird, V, upper, lower

# Pip the chick: the narrator and mascot, in every game. A big round golden head sitting on a small plump body, a
# crest of three feathers that curls forward (nobody else in the cast has it), layered feather wings, a smiling
# orange beak, a cream tummy and big three-toed feet.
# Head and body are two separate balls, so the head turns cleanly in its socket and the ink draws the chin.
# The head bone's origin is the head's centre (hats sit at head-local y 0.3-0.55, see engine/piphat.js): the top half of
# the head must stay the 0.80 x 0.72 x 0.70 egg the hats are cut for.
YEL = 0xffd23f
GOLD = 0xffb52b      # wings, tail
GOLD_D = 0xfba024    # feather tips
CREAM = 0xfff3cf
BLUSH = 0xffa184
BEAK = 0xff8c2b
BEAK_D = 0xd9601f
FOOT = 0xff9430

HY = 1.55   # head centre

c = Bird('pip', base=YEL, voxel=0.022)

# ---------- body: a plump little pear, widest low down ----------
c.blob((0, 0.64, 0), (0.6, 0.48, 0.55))
c.blob((0, 0.5, 0.03), (0.6, 0.34, 0.54))
c.blob((0, 0.98, 0), (0.42, 0.2, 0.38))
c.wrap((0, 0.62, 0), seg=40, rings=22)
# cream tummy: one clean egg shape
c.patch(lambda a: (0, 0.56) if a is None else (0.385 * math.cos(a) * (1 - 0.1 * math.sin(a)), 0.57 + 0.37 * math.sin(a)), CREAM, 'body', seg=40, rings=6)

# ---------- head: a big round ball with full cheeks ----------
c.layer('head_ball', base=YEL, voxel=0.024)
c.wrap((0, HY - 0.08, 0), seg=44, rings=24)
c.blob((0, HY, 0), (0.8, 0.72, 0.7), group='head')
c.mirror(lambda s: c.blob((s * 0.38, HY - 0.24, 0.1), (0.28, 0.24, 0.3), group='head'))
c.mirror(lambda s: c.spot(s * 0.49, HY - 0.125, 0.105, 0.075, BLUSH, 'head', on='head_ball'))
c.layer('skin')

# ---------- beak: upper and lower, the seam curled up into a smile ----------
BY = 1.46
smile = lambda p: (p.x, p.y + 2.6 * p.x * p.x * max(0, min(1, 1 - (p.y - BY) / 0.13)), p.z)   # the seam curls, the top stays round
c.loft([(0, BY + 0.005, 0.56), (0, BY + 0.0, 0.7), (0, BY - 0.03, 0.815)], [0.18, 0.145, 0.055], [0.125, 0.1, 0.045], (0, 1, 0), 'head', upper(BEAK),
       h2=[0.02, 0.02, 0.02], a=0.1, b=0.4, rings=10, seg=18, warp=smile)
c.loft([(0, BY - 0.012, 0.56), (0, BY - 0.02, 0.69), (0, BY - 0.035, 0.795)], [0.155, 0.128, 0.055], [0.02] * 3, (0, 1, 0), 'beak', lower(BEAK_D),
       h2=[0.09, 0.08, 0.04], a=0.1, b=0.4, rings=8, seg=16, warp=smile)

# ---------- crest: three feathers, the big one curling forward ----------
TOP = HY + 0.7
bend = lambda t: {'tuft.1': 1 - max(0, min(1, (t - 0.35) / 0.35)), 'tuft.2': max(0, min(1, (t - 0.35) / 0.35))}
c.loft([(0, TOP - 0.12, -0.03), (-0.045, TOP + 0.09, -0.05), (0.0, TOP + 0.27, 0.0), (0.13, TOP + 0.37, 0.1), (0.31, TOP + 0.39, 0.2)],
       [0.075, 0.105, 0.11, 0.085, 0.03], [0.07, 0.07, 0.065, 0.055, 0.03], (0, 0.25, 1), bend, YEL, a=0.12, b=0.5, rings=18, seg=14)
for s, L in ((-1, 1.0), (1, 0.8)):
    c.loft([(s * 0.03, TOP - 0.12, -0.05), (s * 0.13, TOP + 0.06 * L, -0.08), (s * 0.28 * L, TOP + 0.15 * L, -0.06)],
           [0.06, 0.085, 0.05], [0.055, 0.055, 0.035], (0, 0.3, 1), 'tuft.1', GOLD, a=0.12, b=0.42, rings=13, seg=12)

# ---------- tail: three upturned feathers ----------
for s in (-1, 1, 0):
    u = 0 if s else 0.03       # the middle feather lies on top
    c.loft([(s * 0.05, 0.56 + u, -0.36), (s * 0.15, 0.72 + u, -0.62), (s * 0.27, 0.99 - abs(s) * 0.12, -0.8)], [0.09, 0.135, 0.09], [0.055, 0.05, 0.035],
           (s * 0.45, 0.66, 0.75), 'tail.1', GOLD if s == 0 else GOLD_D, a=0.15, b=0.42, rings=12, seg=12)

# ---------- wings: a rounded shoulder over three layered flight feathers ----------
WROOT = lambda s: (s * 0.5, 0.98, 0.0)
def wing(s):
    bn = 'wing.L' if s < 0 else 'wing.R'
    n = V(s * 0.66, 0.16, 0.74).normalized()       # the face looks half forward, so a raised wing shows it
    d = V(s * 0.36, -1, -0.02).normalized()         # down the wing
    w = d.cross(n).normalized() * (1 if s > 0 else -1)   # across it
    if w.x * s < 0:
        w = -w
    O = V(s * 0.57, 0.95, 0.02)
    # flight feathers fanned across the end, each a little proud of the next so every edge gets its ink
    for k, L in ((1, 0.5), (0, 0.565), (-1, 0.52)):
        o = n * (-0.012 * k)
        e = (d + w * 0.16 * k).normalized()
        A = O + w * (0.075 * k) + o
        c.loft([A + e * 0.12, A + e * 0.32, A + e * L], [0.1, 0.118, 0.085], [0.034, 0.04, 0.03], n, bn, GOLD_D, a=0.15, b=0.42, rings=13, seg=12)
    c.loft([O - d * 0.13 - n * 0.06, O + d * 0.02 + n * 0.012, O + d * 0.2 + n * 0.022, O + d * 0.4 + n * 0.014],
           [0.12, 0.18, 0.215, 0.16], [0.08, 0.07, 0.06, 0.045], n, bn, GOLD, a=0.4, b=0.5, rings=16, seg=18)
c.mirror(wing)

# ---------- legs ----------
for s in (-1, 1):
    c.toes((s * 0.25, 0.32, 0.05), (s * 0.27, 0.13), 'leg.L' if s < 0 else 'leg.R', FOOT, r=0.075, length=0.27, spread=37, toe_in=s * 9, shin=0.062)

# ---------- rig ----------
c.neck = (9, 10)      # head and body are separate balls: no blend
c.bone('body', (0, 0.15, 0), (0, 1.1, 0))
c.group_rules['body'] = ['main']
c.bone('head', (0, HY, 0), (0, 2.3, 0), parent='body')
c.group_rules['head'] = ['head']
c.jaw((0, BY + 0.03, 0.62))
c.chain('tuft', [(0, TOP - 0.12, -0.04), (0, TOP + 0.14, -0.08), (0.02, TOP + 0.26, 0.15)], 'head', group='none')
c.bone('tail.1', (0, 0.56, -0.42), (0, 0.92, -0.78), parent='body', group='none')
for s in (-1, 1):
    L = '.L' if s < 0 else '.R'
    c.bone('wing' + L, WROOT(s), (s * 0.78, 0.42, 0.0), parent='body', group='none')
    c.bone('leg' + L, (s * 0.25, 0.32, 0.05), (s * 0.27, 0.06, 0.13), parent='body', group='none')

c.face(center=(0, HY, 0.0), radius=0.76, mouth=0, cheeks=0, faceScale=1.0, eyeSize=1.36, eyeX=0.37, eyeY=0.085)
for k, p in dict(nose=(0, BY + 0.05, 0.86), eyeL=(-0.28, 1.62), eyeR=(0.28, 1.62), mouth=(0, BY - 0.05, 0.8),
                 tummy=(0, 0.6), handL=(-0.8, 0.46, 0.04), handR=(0.8, 0.46, 0.04),
                 footL=(-0.3, 0.06, 0.38), footR=(0.3, 0.06, 0.38), earL=(-0.66, 1.66, 0.1), earR=(0.66, 1.66, 0.1)).items():
    c.anchor(k, p, 'head' if p[1] > 1.18 else 'body')
c.build()
