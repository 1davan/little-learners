import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from birdkit import Bird, V, TAU, upper, lower

# Baby chick (hides in the Peekaboo pots): one fluffy lemon ball with a big face, a spray of three down feathers on
# top, stubby two-feather wings, a tiny beak and little orange feet. Paler and rounder than Pip, with no curl, so the
# two are never mistaken for each other.
# The chick is ONE ball (no neck), so there is no head bone: the face rides the body bone and the whole ball turns.
# Sculpted at the old 0.55 size (about 0.95 tall); argScale = 1/0.55 makes makeChick(s) match the old size.
S = 0.55
YEL = 0xffe05c
FLUFF = 0xffd042     # wings, down, tail
TIPS = 0xffbd33
BELLY = 0xfff8d8
BEAK = 0xff8f2f
BEAK_D = 0xe0691f
FEET = 0xff9a35
BLUSH = 0xffa88c

c = Bird('chick', base=YEL, voxel=0.0115, resolution=0.017)
v = lambda *p: tuple(x * S for x in (p[0] if len(p) == 1 else p))
def loft(pts, w, h, up, bone, col, h2=None, **k):
    c.loft([v(p) for p in pts], [x * S for x in w], [x * S for x in h], up, bone, col, h2=None if h2 is None else [x * S for x in h2], **k)

# ---------- body: a soft egg, full in the cheeks and widest low down ----------
c.blob(v(0, 0.92, 0), v(0.67, 0.62, 0.61))
c.blob(v(0, 0.62, 0.02), v(0.66, 0.42, 0.58))
c.blob(v(0, 0.92, 0.12), v(0.55, 0.46, 0.5))
c.wrap(v(0, 0.8, 0), seg=44, rings=26)
c.patch(lambda a: v(0, 0.45) if a is None else v(0.32 * math.cos(a) * (1 - 0.1 * math.sin(a)), 0.46 + 0.23 * math.sin(a)), BELLY, 'body', lift=0.004, seg=36, rings=5)
c.mirror(lambda s: c.spot(s * 0.43 * S, 0.79 * S, 0.09 * S, 0.064 * S, BLUSH, 'body', lift=0.004))

# ---------- beak ----------
BY = 0.82
smile = lambda p: (p[0], p[1] + 2.8 / S * p[0] * p[0] * max(0, min(1, 1 - (p[1] / S - BY) / 0.1)), p[2])
loft([(0, BY, 0.55), (0, BY, 0.73), (0, BY - 0.03, 0.845)], [0.15, 0.12, 0.05], [0.11, 0.09, 0.04], (0, 1, 0), 'body', upper(BEAK), h2=[0.015] * 3, a=0.1, b=0.42, rings=9, seg=16, warp=smile)
loft([(0, BY - 0.01, 0.55), (0, BY - 0.014, 0.7), (0, BY - 0.028, 0.815)], [0.13, 0.108, 0.048], [0.015] * 3, (0, 1, 0), 'beak', lower(BEAK_D), h2=[0.062, 0.05, 0.025], a=0.1, b=0.42, rings=7, seg=12, warp=smile)

# ---------- down on top: three soft wisps, fanned ----------
TOP = 1.52
bend = lambda t: {'tuft.1': 1 - max(0, min(1, (t - 0.4) / 0.4)), 'tuft.2': max(0, min(1, (t - 0.4) / 0.4))}
for s, L in ((-1, 0.8), (1, 0.8), (0, 1.0)):
    loft([(s * 0.03, TOP - 0.1, 0.0), (s * 0.1, TOP + 0.09 * L, -0.03), (s * 0.23, TOP + 0.24 * L, 0.0)], [0.045, 0.072, 0.03], [0.045, 0.05, 0.025], (0, 0.2, 1),
         bend, FLUFF if s else YEL, a=0.12, b=0.55, rings=10, seg=10)

# ---------- tail: a little three-feather nub ----------
for s in (-1, 1, 0):
    loft([(s * 0.05, 0.62, -0.46), (s * 0.13, 0.78, -0.68), (s * 0.22, 0.99 - abs(s) * 0.07, -0.83)], [0.08, 0.12, 0.08], [0.045, 0.045, 0.03], (s * 0.4, 0.66, 0.75),
         'tail.1', FLUFF if s == 0 else TIPS, a=0.15, b=0.42, rings=9, seg=10)

# ---------- wings: a stubby rounded shoulder over three feather tips ----------
WROOT = lambda s: v(s * 0.56, 0.97, 0.02)
def wing(s):
    bn = 'wing.L' if s < 0 else 'wing.R'
    n = V(s * 0.66, 0.14, 0.74).normalized()
    d = V(s * 0.42, -1, -0.02).normalized()
    w = d.cross(n).normalized()
    if w.x * s < 0:
        w = -w
    O = V(s * 0.63, 0.96, 0.05)
    for k, L in ((1, 0.5), (0, 0.565), (-1, 0.52)):
        o = n * (-0.012 * k)
        e = (d + w * 0.16 * k).normalized()
        A = O + w * (0.065 * k) + o
        loft([A + e * 0.1, A + e * 0.31, A + e * L], [0.1, 0.118, 0.086], [0.03, 0.035, 0.026], n, bn, TIPS, a=0.15, b=0.42, rings=11, seg=12)
    loft([O - d * 0.12 - n * 0.06, O + d * 0.02 + n * 0.012, O + d * 0.2 + n * 0.022, O + d * 0.4 + n * 0.014], [0.115, 0.17, 0.21, 0.15], [0.07, 0.06, 0.052, 0.04], n, bn, FLUFF,
         a=0.4, b=0.5, rings=13, seg=16)
c.mirror(wing)

# ---------- legs ----------
for s in (-1, 1):
    c.toes(v(s * 0.22, 0.4, 0.04), v(s * 0.23, 0.12), 'leg.L' if s < 0 else 'leg.R', FEET, r=0.062 * S, length=0.22 * S, spread=38, toe_in=s * 8, shin=0.05 * S, sole=0.003)

# ---------- rig ----------
c.bone('body', v(0, 0.2, 0), v(0, 0.9, 0), group='main')
c.jaw(v(0, BY + 0.03, 0.72), parent='body')       # well forward: the round body bulges out below the beak
c.chain('tuft', [v(0, 1.42, 0), v(0, 1.62, -0.02), v(0.04, 1.78, 0.02)], 'body', group='none')
c.bone('tail.1', v(0, 0.58, -0.44), v(0, 0.88, -0.73), parent='body', group='none')
for s in (-1, 1):
    L = '.L' if s < 0 else '.R'
    c.bone('wing' + L, WROOT(s), v(s * 0.86, 0.45, 0.04), parent='body', group='none')
    c.bone('leg' + L, v(s * 0.22, 0.4, 0.04), v(s * 0.23, 0.06, 0.12), parent='body', group='none')

c.face(center=v(0, 0.92, 0), radius=0.64 * S, bone='body', mouth=0, cheeks=0, faceScale=1.0, eyeSize=1.5, eyeX=0.43, eyeY=0.1)
for k, p in dict(nose=(0, BY + 0.03, 0.82), eyeL=(-0.27, 0.98), eyeR=(0.27, 0.98), mouth=(0, BY - 0.05, 0.78),
                 tummy=(0, 0.5), handL=(-0.86, 0.46, 0.06), handR=(0.86, 0.46, 0.06),
                 footL=(-0.26, 0.05, 0.34), footR=(0.26, 0.05, 0.34), earL=(-0.5, 1.06, 0.05), earR=(0.5, 1.06, 0.05)).items():
    c.anchor(k, v(p), 'body')

c.extras['argMode'] = 'scale'
c.extras['argScale'] = 1 / S
c.extras['outline'] = 0.018
c.build()
