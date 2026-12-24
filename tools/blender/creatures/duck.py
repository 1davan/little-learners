import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from birdkit import Bird, V, TAU, upper, lower

# Duckling: a boat of a body with a tipped-up tail, a round head with a wide smiling orange bill, swept-back wings with
# layered feathers, a two-feather flick at the back of the crown and big webbed feet. The bill and the tail are what
# say "duck" in black, so both are bold.
# Built at twice the old code duck's size (old makeDuck(1) stands ~1.4 tall); argScale halves it back.
YEL = 0xffd84a
GOLD = 0xffbf30
GOLD_D = 0xf9a526
BELLY = 0xfff4c4
BILL = 0xff9130
BILL_D = 0xdb651f
FOOT = 0xff9434
WEB = 0xf58526
BLUSH = 0xffa184

c = Bird('duck', base=YEL, voxel=0.026)
c.extras['argMode'] = 'scale'
c.extras['argScale'] = 0.5
c.extras['outline'] = 0.045   # model is shown at half size or less

# ---- body: a round little boat, breast forward, tail tipped up ----
c.blob((0, 0.78, -0.12), (0.76, 0.56, 0.92))
c.blob((0, 0.8, 0.3), (0.64, 0.54, 0.56))
c.blob((0, 1.24, 0.14), (0.44, 0.3, 0.4))
c.blob((0, 0.92, -0.72), (0.44, 0.34, 0.4), rot=(-25, 0, 0))
c.wrap((0, 0.85, -0.12), seg=44, rings=26)
c.patch(lambda a: (0, 0.74) if a is None else (0.42 * math.cos(a) * (1 - 0.12 * math.sin(a)), 0.74 + 0.4 * math.sin(a)), BELLY, 'body', lift=0.008, seg=40, rings=6)

# the tail: a pointed flick, swelling out of the hull
tb = lambda t: {'body': max(0, 1 - t / 0.35), 'tail.1': max(0, 1 - abs(t - 0.4) / 0.35), 'tail.2': max(0, min(1, (t - 0.4) / 0.35))}
c.loft([(0, 0.9, -0.5), (0, 1.0, -0.92), (0, 1.24, -1.2), (0, 1.58, -1.3)], [0.4, 0.37, 0.25, 0.07], [0.27, 0.22, 0.13, 0.05], (0, 1, 0.6), tb, YEL, a=0.2, b=0.4, rings=14, seg=18)

# ---- head ----
HY, HZ = 1.9, 0.2
c.layer('head_ball', base=YEL, voxel=0.024)
c.blob((0, HY, HZ), (0.64, 0.6, 0.59), group='head')
c.mirror(lambda s: c.blob((s * 0.3, HY - 0.2, HZ + 0.12), (0.26, 0.22, 0.26), group='head'))
c.wrap((0, HY - 0.05, HZ), seg=38, rings=20)
c.mirror(lambda s: c.spot(s * 0.43, HY - 0.09, 0.08, 0.058, BLUSH, 'head', on='head_ball', lift=0.008))
c.layer('skin')

# ---- bill: a wide flat spoon that widens toward the tip and tips up; the seam curls into a smile ----
BY, BZ = HY - 0.2, HZ + 0.44
smile = lambda p: (p.x, p.y + 0.9 * p.x * p.x * max(0, min(1, 1 - (p.y - BY) / 0.2)), p.z)
c.loft([(0, BY + 0.02, BZ), (0, BY + 0.02, BZ + 0.2), (0, BY - 0.01, BZ + 0.38), (0, BY + 0.03, BZ + 0.54)], [0.24, 0.27, 0.34, 0.28], [0.18, 0.15, 0.115, 0.08], (0, 1, 0), 'head', upper(BILL),
       h2=[0.025, 0.025, 0.03, 0.03], a=0.08, b=0.36, rings=14, seg=22, warp=smile)
c.loft([(0, BY - 0.015, BZ), (0, BY - 0.02, BZ + 0.2), (0, BY - 0.03, BZ + 0.44)], [0.19, 0.22, 0.24], [0.02] * 3, (0, 1, 0), 'beak', lower(BILL_D),
       h2=[0.1, 0.095, 0.07], a=0.08, b=0.4, rings=10, seg=18, warp=smile)
# ---- crown: two feathers flicked back, like a wet duckling's ----
TOP = HY + 0.58
bend = lambda t: {'tuft.1': 1 - max(0, min(1, (t - 0.4) / 0.4)), 'tuft.2': max(0, min(1, (t - 0.4) / 0.4))}
c.loft([(0, TOP - 0.12, HZ - 0.02), (0, TOP + 0.09, HZ - 0.08), (0.07, TOP + 0.24, HZ - 0.22), (0.18, TOP + 0.29, HZ - 0.36)], [0.09, 0.115, 0.1, 0.03], [0.075, 0.075, 0.06, 0.03], (0, 1, 0.6), bend, YEL,
       a=0.12, b=0.5, rings=14, seg=12)
c.loft([(0, TOP - 0.12, HZ - 0.12), (0, TOP - 0.0, HZ - 0.24), (-0.1, TOP + 0.07, HZ - 0.42)], [0.08, 0.1, 0.035], [0.06, 0.06, 0.03], (0, 1, 0.5), 'tuft.1', GOLD,
       a=0.12, b=0.5, rings=10, seg=12)

# ---- wings: folded along the flank, tips flicking up over the tail ----
WROOT = lambda s: (s * 0.62, 1.1, 0.04)
def wing(s):
    bn = 'wing.L' if s < 0 else 'wing.R'
    n = V(s * 0.93, 0.32, 0.16).normalized()
    O = V(s * 0.7, 1.05, 0.06)
    # flight feathers: long, swept back, stacked top over bottom
    for k, (y0, y1, z1) in enumerate(((0.76, 0.86, -0.78), (0.88, 1.02, -0.93), (1.0, 1.18, -0.98))):
        o = n * (0.018 * k)
        c.loft([V(s * 0.8, y0, -0.18) + o, V(s * 0.86, (y0 + y1) / 2 - 0.05, -0.55) + o, V(s * 0.76, y1, z1) + o], [0.1, 0.13, 0.085], [0.045, 0.05, 0.035], n, bn, GOLD_D,
               a=0.15, b=0.42, rings=12, seg=12)
    c.loft([O - n * 0.12 + V(0, 0.03, 0.12), O + n * 0.035 + V(0, -0.04, 0.0), O + n * 0.06 + V(s * 0.05, -0.1, -0.26), O + n * 0.03 + V(s * 0.05, -0.07, -0.54)],
           [0.15, 0.25, 0.27, 0.17], [0.09, 0.085, 0.07, 0.045], n, bn, GOLD, a=0.4, b=0.5, rings=14, seg=18)
c.mirror(wing)

# ---- feet: webbed ----
for s in (-1, 1):
    c.toes((s * 0.32, 0.42, 0.04), (s * 0.34, 0.26), 'leg.L' if s < 0 else 'leg.R', FOOT, r=0.08, length=0.38, spread=33, toe_in=s * 12, shin=0.085, web=WEB, sole=0.008)

# ---- rig ----
c.neck = (9, 10)
c.bone('body', (0, 0.3, 0), (0, 1.45, 0), group='main')
c.bone('head', (0, 1.45, HZ), (0, 2.6, HZ), parent='body', group='head')
c.jaw((0, BY + 0.03, BZ + 0.08))
c.chain('tuft', [(0, TOP - 0.12, HZ), (0, TOP + 0.12, HZ - 0.12), (0.03, TOP + 0.27, HZ - 0.4)], 'head', group='none')
c.chain('tail', [(0, 0.9, -0.7), (0, 1.1, -1.0), (0, 1.5, -1.28)], 'body', group='none')
for s in (-1, 1):
    L = '.L' if s < 0 else '.R'
    c.bone('wing' + L, WROOT(s), (s * 0.8, 0.98, -0.8), parent='body', group='none')
    c.bone('leg' + L, (s * 0.32, 0.42, 0.04), (s * 0.34, 0.06, 0.3), parent='body', group='none')

c.face(center=(0, HY + 0.02, 0.0), radius=0.66, faceScale=1.0, mouth=0, cheeks=0, eyeSize=1.38, eyeX=0.385, eyeY=0.13)
for k, p in dict(nose=(0, BY + 0.08, BZ + 0.46), eyeL=(-0.25, HY + 0.1), eyeR=(0.25, HY + 0.1), mouth=(0, BY - 0.04, BZ + 0.42),
                 tummy=(0, 0.76), handL=(-0.88, 0.9, -0.4), handR=(0.88, 0.9, -0.4),
                 footL=(-0.36, 0.06, 0.6), footR=(0.36, 0.06, 0.6), earL=(-0.5, HY + 0.2, 0.35), earR=(0.5, HY + 0.2, 0.35)).items():
    c.anchor(k, p, 'head' if p[1] > 1.45 else 'body')
c.build()
