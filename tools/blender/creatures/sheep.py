import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from farmlib import Farm
from mathutils import Vector

WOOL = 0xfff8ee
FACE = 0xa58c96       # dusty mauve face: dark against the wool, light enough for the ink eyes
MUZZLE = 0xe8cfcb
LEG = 0x84697a
HOOF = 0x5d4756
EAR_IN = 0xffa3b6
CHEEK = 0xdf929e

c = Farm('sheep', base=FACE, target_faces=3200)
c.trim(HOOF, 1900).layer('skin')                       # front legs and hooves
c.trim(WOOL, 4900, 'fleece', smooth=4, soften=10).layer('skin')   # the body fleece: a cloud of puffs, one piece on the body
c.trim(WOOL, 2300, 'woolcap', smooth=8, soften=16).layer('skin')  # the woolly cap, on the head
BY = 0.92
HY, HZ = 1.8, 0.12
R = 0.58

# ---- the body under the wool, and two short legs ----
c.blob((0, BY, -0.02), (0.36, 0.36, 0.34), group='core')
for s in (-1, 1):
    c.sweep('leg%d' % s, [(s * 0.24, 0.7, 0.02), (s * 0.26, 0.4, 0.05), (s * 0.27, 0.2, 0.06)], [0.15, 0.13, 0.118], cap=(1, 0.3))
# ---- head: a long soft face, narrowing to a rounded muzzle ----
c.blob((0, HY + 0.1, HZ - 0.02), (0.52, 0.47, 0.47), group='head')
c.blob((0, HY + 0.1, HZ + 0.15), (0.45, 0.32, 0.4), group='head')                # brow
c.blob((0, HY - 0.2, HZ + 0.12), (0.4, 0.32, 0.42), group='head')                # cheeks
c.blob((0, HY - 0.22, HZ + 0.34), (0.33, 0.25, 0.32), group='muzzle')
c.blob((0, HY - 0.29, HZ + 0.36), (0.29, 0.19, 0.29), group='muzzle')
# ---- ears: long soft leaves, held out and a little down ----
for s in (-1, 1):
    c.sweep('ear%d' % s, [(s * 0.36, HY + 0.2, HZ - 0.08), (s * 0.58, HY + 0.2, HZ - 0.05), (s * 0.82, HY + 0.08, HZ), (s * 0.96, HY - 0.1, HZ + 0.04)],
            [0.08, 0.125, 0.135, 0.045], [0.07, 0.055, 0.05, 0.035], side=(0, 1, 0), cup=[0, 0.04, 0.05, 0.02])
# ---- front legs hanging out of the wool ----
HAND = {}
for s in (-1, 1):
    HAND[s] = c.arm(s, [(0.24, 1.14, 0.06), (0.46, 1.06, 0.12), (0.66, 0.89, 0.2), (0.76, 0.7, 0.26)], [0.1, 0.12, 0.112, 0.104], 0.122, LEG)

c.layer('trim')
for s in (-1, 1):
    c.hoof('hoof%d' % s, (s * 0.27, 0.22, 0.06), (s * 0.275, 0.0, 0.09), 0.135, 0.155)

# ---- fleece: rows of round puffs, staggered like roof tiles, so the edge is an even scallop from every side ----
c.layer('fleece')
def row(y, rx, rz, n, r, off, z0=-0.02):
    for i in range(n):
        a = 2 * math.pi * (i + off) / n
        c.puff('wool', (math.sin(a) * rx, y, z0 + math.cos(a) * rz), r)
c.ball('wool', (0, BY, -0.02), (0.42, 0.4, 0.4))
row(BY - 0.29, 0.25, 0.24, 5, 0.215, 0.5)
row(BY - 0.08, 0.42, 0.4, 7, 0.25, 0.0)
row(BY + 0.19, 0.4, 0.385, 7, 0.235, 0.5)
row(BY + 0.42, 0.25, 0.24, 6, 0.175, 0.0, 0.02)              # ruff under the chin
c.ball('tail', (0, BY + 0.02, -0.68), 0.15)
c.ball('tail', (0, BY + 0.12, -0.78), 0.11)
c.ao['fleece'] = 0.25

# ---- cap: a pile of puffs with a fringe, wrapping down behind the ears ----
c.layer('woolcap')
c.ball('cap', (0, HY + 0.3, HZ - 0.12), (0.42, 0.28, 0.38))
for x, y, z, r in ((0, 0.66, -0.02, 0.21), (-0.24, 0.57, 0.06, 0.19), (0.24, 0.57, 0.06, 0.19), (0, 0.53, 0.26, 0.185), (-0.2, 0.44, 0.31, 0.15), (0.2, 0.44, 0.31, 0.15),
                   (-0.4, 0.4, 0.0, 0.17), (0.4, 0.4, 0.0, 0.17), (-0.18, 0.6, -0.24, 0.19), (0.18, 0.6, -0.24, 0.19), (0, 0.42, -0.42, 0.2),
                   (-0.34, 0.34, -0.3, 0.19), (0.34, 0.34, -0.3, 0.19), (-0.22, 0.12, -0.42, 0.18), (0.22, 0.12, -0.42, 0.18), (0, -0.02, -0.44, 0.18)):
    c.puff('cap', (x, HY + y, HZ + z), r)
c.ao['woolcap'] = 0.25
c.layer('skin')

# ---- paint ----
c.paint_group(['leg-1', 'leg1'], LEG)
c.paint_group('muzzle', MUZZLE)
for s in (-1, 1):
    c.paint('inner_ear', (s * 0.74, HY + 0.1, HZ + 0.08), (0.2, 0.085, 0.12), EAR_IN, rot=(0, 0, s * -26), only=lambda p, s=s: c.owner(p) == 'ear%d' % s)
    c.decal('blush', (s * 0.37, HY - 0.06), (0.075, 0.055, 0.15), CHEEK)
c.fine.append(((0, HY - 0.1, HZ + 0.6), (0.2, 0.11, 0.2)))
c.fine += [((s * 0.37, HY - 0.06, HZ + 0.4), (0.11, 0.09, 0.2)) for s in (-1, 1)]
c.decal('nose', (0, HY - 0.08), (0.088, 0.056, 0.14), HOOF)
c.ao['skin'], c.ao['trim'] = 0.16, 0.14

# ---- rig ----
c.neck = (9.0, 9.5)          # the head is its own shape above the wool: no neck ramp needed
c.weight_smooth = 6
c.bone('body', (0, 0.25, 0), (0, 1.3, 0), group=['core', 'wool'])
c.bone('head', (0, 1.32, HZ), (0, 2.4, HZ), parent='body', group=['head', 'muzzle', 'ear-1', 'ear1', 'cap'])
c.bone('tuft.1', (0, HY + 0.44, HZ), (0, HY + 0.8, HZ), parent='head', group='cap', region=lambda p: p.y > HY + 0.62)
SH = (0.38, 1.1, 0.09)
for s in (-1, 1):
    side = 'L' if s < 0 else 'R'
    c.chain('ear.' + side, [(s * 0.44, HY + 0.21, HZ - 0.07), (s * 0.68, HY + 0.17, HZ - 0.03), (s * 0.96, HY - 0.1, HZ + 0.04)], 'head', group='ear%d' % s)
    c.bone('arm.' + side, (s * SH[0], SH[1], SH[2]), HAND[s], parent='body', group=['arm%d' % s, 'hand%d' % s])
    c.bone('leg.' + side, (s * 0.25, 0.58, 0.04), (s * 0.275, 0.04, 0.1), parent='body', group=['leg%d' % s, 'hoof%d' % s])
c.bone('tail.1', (0, BY + 0.03, -0.56), (0, BY + 0.14, -0.86), parent='body', group='tail')

FY = HY + 0.03
c.face(center=(0, FY, HZ), radius=R, fit=True, eyeX=0.4, eyeY=0.2, eyeSize=1.22, mouthY=-0.1, cheeks=0)
EY = FY + 0.2 * R
for k, p in dict(nose=(0, HY - 0.08), eyeL=(-0.4 * R, EY), eyeR=(0.4 * R, EY), mouth=(0, HY - 0.25), tummy=(0, BY - 0.05, 0.6),
                 handL=HAND[-1], handR=HAND[1], footL=(-0.27, 0.08, 0.26), footR=(0.27, 0.08, 0.26),
                 earL=(-0.76, HY + 0.1, HZ + 0.06), earR=(0.76, HY + 0.1, HZ + 0.06)).items():
    c.anchor(k, p, 'head' if p[1] > 1.4 else 'body')
c.build()
