import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from dinokit import *

# Longneck: a gentle diplodocus. A round barrel on four pillar legs, a neck that rises in one long curve to a small
# sweet head well above everyone else's, and a tail as long again that curls round to the side.
SKIN = 0x69b4ee     # sky blue
DEEP = 0x3f8fd6     # saddle spots
PALE = 0xe6f4ff     # throat, tummy, muzzle
CREAM = 0xfff0cc    # toenails
NOSTRIL = 0x3f7fc0

c = Dino('longneck', base=SKIN)
HY, HZ = 2.86, 0.5
R = 0.57

# ---------- head ----------
SKULL = U(0.18, ell((0, HY + 0.05, HZ - 0.02), (0.51, 0.43, 0.46)), both(ell((0.24, HY - 0.12, HZ + 0.04), (0.31, 0.26, 0.31))))
SNOUT = ell((0, HY - 0.15, HZ + 0.36), (0.35, 0.215, 0.3))
NOSE = both(ell((0.11, HY + 0.005, HZ + 0.5), (0.065, 0.05, 0.07)))
HEAD = U(0.12, SKULL, SNOUT, NOSE)
c.part('head', HEAD, bones='head', voxel=0.032, tris=1800, paints=[
    (PALE, solid(ell((0, HY - 0.27, HZ + 0.36), (0.44, 0.23, 0.44)))),
    (DEEP, spots(((0.05, HY + 0.46, HZ - 0.1), 0.13), ((-0.2, HY + 0.36, HZ - 0.24), 0.09), ((0.24, HY + 0.33, HZ - 0.26), 0.08))),
    (NOSTRIL, both_p(spot((0.105, HY + 0.02, HZ + 0.565), (0.03, 0.024, 0.045))), 0.018),
])

# ---------- body, neck and tail: one skin ----------
NECK = [(0, 0.98, -0.12), (0, 1.32, 0.2), (0, 1.75, 0.36), (0, 2.2, 0.35), (0, 2.62, 0.36)]
TAIL = [(0, 0.92, -1.0), (0.0, 0.72, -1.42), (0.12, 0.48, -1.8), (0.42, 0.34, -2.06), (0.8, 0.36, -2.06), (1.08, 0.52, -1.9)]
TORSO = U(0.26, ell((0, 0.96, -0.55), (0.62, 0.52, 0.74)), ell((0, 0.94, 0.0), (0.46, 0.42, 0.4)))
NECKF = tube(NECK, [0.4, 0.31, 0.235, 0.225, 0.3])
TAILF = tube(TAIL, [0.36, 0.25, 0.165, 0.11, 0.075, 0.045])
BODY = U(0.24, TORSO, NECKF, TAILF)
NK = [0.24, 0.46, 0.68, 1.0]
KN = [0.2, 0.44, 0.7, 1.0]
bend = split((NECK, ['neck.1', 'neck.2', 'neck.3'], NK, (0.2, 0.42)), (TAIL, ['tail.1', 'tail.2', 'tail.3'], KN, (0.2, 0.4)))
back = [((0.05, 1.5, -0.5), 0.17), ((0.33, 1.33, -0.24), 0.12), ((-0.32, 1.36, -0.66), 0.14), ((0.36, 1.27, -0.86), 0.13), ((-0.4, 1.24, -0.22), 0.1), ((-0.05, 1.24, -1.12), 0.12),
        ((0.02, 1.62, 0.12), 0.1), ((-0.08, 2.0, 0.17), 0.085), ((0.1, 2.3, 0.18), 0.075), ((0.08, 0.86, -1.5), 0.09), ((0.24, 0.62, -1.88), 0.075)]
c.part('body', BODY, bones=bend, voxel=0.045, tris=2400, keep=(lambda P: (P[:, 2] < -1.75) & (P[:, 0] > 0.3), 420), ao=[(HEAD, 0.2, 0.4)], paints=[(DEEP, spots(*back), 0.075)])
# the pale throat and tummy: one long bib down the front of the neck
c.parts[-1]['paints'].insert(0, (PALE, lambda P, N: (np.abs(P[:, 0]) - (0.13 + 0.16 * step(1.7, 0.95, P[:, 1]) - 0.3 * step(0.62, 0.42, P[:, 1]))) + 1.2 * np.maximum(0, 0.12 - N[:, 2]) + 3 * np.maximum(0, -P[:, 2] - 0.1), 0.085))

# ---------- legs ----------
legs = {}
for name, x, z, top in (('legF', 0.34, 0.02, 0.76), ('legB', 0.38, -0.94, 0.78)):
    L, N = pillar(x, z, top, 0.25, 0.205, 0.215)
    c.part(name, L, bones=name + '.R', mirror=True, voxel=0.034, tris=460, ao=[(BODY, 0.12, 0.16)], paints=[(CREAM, solid(lambda P, N=N: N(P) - 0.004), 0.045)])
    legs[name] = (x, z, top)

# ---------- rig: the neck bones all stand straight up, so a nod is a nod at every joint ----------
c.bone('body', (0, 0.3, -0.4), (0, 1.2, -0.4))
nc, _ = catmull(NECK, 100)
prev = 'body'
for i in range(3):
    p = nc[int(NK[i] * 100)]
    c.bone('neck.%d' % (i + 1), tuple(p), tuple(p + (0, 0.4, 0)), parent=prev)
    prev = 'neck.%d' % (i + 1)
c.bone('head', (0, HY - 0.24, HZ - 0.14), (0, HY + 0.7, HZ - 0.14), parent=prev)
tc, _ = catmull(TAIL, 100)
c.chain('tail', [tuple(tc[int(k * 100)]) for k in KN], 'body')
for name, (x, z, top) in legs.items():
    for s, n in ((-1, 'L'), (1, 'R')):
        c.bone(name + '.' + n, (s * x, top, z), (s * x, 0.05, z), parent='body')

c.fit_face(HEAD, HY + 0.02, R, lift=0.012, eyeSize=1.28, eyeX=0.45, eyeY=0.19, mouthY=-0.045, browY=0.27)
for k, p in dict(nose=(0, HY - 0.02, HZ + 0.62), eyeL=(-0.24, HY + 0.12), eyeR=(0.24, HY + 0.12), mouth=(0, HY - 0.19), tummy=(0, 0.75, 0.38),
                 handL=(-0.34, 0.2, 0.26), handR=(0.34, 0.2, 0.26), footL=(-0.34, 0.1, 0.26), footR=(0.34, 0.1, 0.26), tail=(0.9, 0.42, -2.0), top=(0, HY + 0.46, HZ)).items():
    c.anchor(k, p, 'head' if p[1] > 2.4 else 'body')
c.anchor('neck', (0, 1.75, 0.58), 'neck.2')
c.build()
