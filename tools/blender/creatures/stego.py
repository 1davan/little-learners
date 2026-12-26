import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from dinokit import *

# Stego: a low head in front of a high round back, with a row of big rounded plates that climb to the hips and
# down again, and four soft spikes on the tail. The plates are turned a little forward and lean out by turns, so
# they fan out behind the head from the front and stand as one proud row from the side.
SKIN = 0x45b9a4     # teal
DEEP = 0x2f9a8b     # flank patches
PALE = 0xd3f2d8     # muzzle, tummy
PLATE = 0xffb648    # plates
PLATE_D = 0xf58a3c  # plate feet
CREAM = 0xfff0cc    # spikes, toenails
NOSTRIL = 0x2d8478

c = Dino('stego', base=SKIN)
HY, HZ = 1.06, 0.72
R = 0.55

# ---------- head ----------
SKULL = U(0.2, ell((0, HY + 0.05, HZ - 0.03), (0.48, 0.41, 0.42)), both(ell((0.23, HY - 0.12, HZ + 0.03), (0.3, 0.26, 0.31))))
SNOUT = ell((0, HY - 0.17, HZ + 0.36), (0.33, 0.215, 0.32))
HEAD = U(0.14, SKULL, SNOUT)
c.part('head', HEAD, bones='head', voxel=0.035, tris=1900, paints=[
    (PALE, solid(ell((0, HY - 0.24, HZ + 0.46), (0.42, 0.25, 0.36)))),
    (NOSTRIL, both_p(spot((0.12, HY - 0.055, HZ + 0.62), (0.034, 0.026, 0.06))), 0.02),
])

# ---------- body: arched high over the hips, with a tail that lifts at the end ----------
TAIL = [(0, 0.92, -0.95), (0.02, 0.74, -1.36), (0.12, 0.58, -1.7), (0.32, 0.58, -1.98), (0.52, 0.7, -2.12)]
TORSO = U(0.26, ell((0, 0.9, -0.5), (0.58, 0.56, 0.7)), ell((0, 0.82, 0.12), (0.45, 0.42, 0.44)))
BODY = U(0.18, TORSO, tube(TAIL, [0.36, 0.25, 0.165, 0.115, 0.08]))
KN = [0.22, 0.5, 0.76, 1.0]
bend = split((TAIL, ['tail.1', 'tail.2', 'tail.3'], KN, (0.22, 0.42)))
flank = [((s * 0.6, y, z), r) for s in (-1, 1) for y, z, r in ((0.98, -0.62, 0.17), (0.78, -0.24, 0.12), (0.74, -0.86, 0.12), (1.1, -0.2, 0.09))]
c.part('body', BODY, bones=bend, voxel=0.045, tris=1250, ao=[(HEAD, 0.25, 0.4)], paints=[(PALE, lambda P, N: P[:, 1] - 0.56 + 0.12 * np.cos(P[:, 2] * 3)), (DEEP, spots(*flank), 0.075)])

# ---------- plates ----------
cur, _ = catmull(TAIL, 100)
#        z on the back or tail, height, lean out to the side, bone. The tallest stands in the middle; the others lean out by
#        turns, less the taller they are, so from the front they open like a fan
PL = [(0.3, 0.34, 0.6, 'plateA'), (0.09, 0.5, -0.56, 'plateA'), (-0.15, 0.68, 0.36, 'plateB'), (-0.42, 0.84, 0.0, 'plateB'), (-0.69, 0.72, -0.36, 'plateC'),
      (-0.94, 0.58, 0.3, 'plateC'), (-1.15, 0.44, -0.3, 'tail.1'), (-1.34, 0.33, 0.3, 'tail.1'), (-1.52, 0.23, -0.2, 'tail.1')]
seats = {}
for i, (z, h, lean, b) in enumerate(PL):
    s = -1 if lean < 0 else 1
    p = march(BODY, (lean * 0.22, 3, z), (0, -1, 0))
    seats.setdefault(b, []).append(p)
    out = arr((lean, 1, 0.1 if z > -0.1 else -0.04 if z > -0.5 else -0.22)); out /= np.linalg.norm(out)
    w = h * 0.45
    leaf = Leaf([p - out * h * 0.18, p + out * h * 0.22, p + out * h * 0.6, p + out * h * 0.98], [w * 0.66, w * 1.0, w * 0.98, w * 0.5], [0.08, 0.075, 0.066, 0.055],
                face=(s * 0.89, 0.0, 0.45))
    edge = lambda P, N, l=leaf: (lambda q: (q[2] - 0.42 + 0.16 * (q[0] / q[4]) ** 2) * 0.5)(l.local(P))      # a deeper foot, in a soft curve
    c.part('plate%d' % i, leaf, bones=b, voxel=0.024, tris=int(150 + 260 * h), base=PLATE, paints=[(PLATE_D, edge)], ao=[(BODY, 0.1, 0.2)])

# ---------- four soft tail spikes ----------
for i, (t, s) in enumerate(((0.8, 1), (0.8, -1), (0.95, 1), (0.95, -1))):
    q = cur[int(t * 100)]; d = cur[min(100, int(t * 100) + 3)] - cur[int(t * 100) - 3]; d /= np.linalg.norm(d)
    side = np.cross(d, (0, 1, 0)); side /= np.linalg.norm(side)
    v = side * s * 0.75 + arr((0, 0.75, 0)) + d * 0.35; v /= np.linalg.norm(v)
    c.part('spike%d' % i, tube([q + v * 0.03, q + v * 0.17, q + v * 0.32], [0.075, 0.062, 0.034], 8), bones='tail.3', voxel=0.024, tris=130, base=CREAM)

# ---------- legs ----------
legs = {}
for name, x, z, top in (('legF', 0.32, 0.12, 0.6), ('legB', 0.37, -0.8, 0.72)):
    L, N = pillar(x, z, top, 0.24 if name == 'legF' else 0.28, 0.2, 0.21)
    c.part(name, L, bones=name + '.R', mirror=True, voxel=0.034, tris=440, ao=[(BODY, 0.12, 0.16)], paints=[(CREAM, solid(lambda P, N=N: N(P) - 0.004), 0.045)])
    legs[name] = (x, z, top)

# ---------- rig ----------
c.bone('body', (0, 0.3, -0.4), (0, 1.2, -0.4))
c.bone('head', (0, HY - 0.12, HZ - 0.32), (0, HY + 0.9, HZ - 0.32), parent='body')
for b in ('plateA', 'plateB', 'plateC'):
    m = np.mean(seats[b], axis=0)
    c.bone(b, (0, m[1] - 0.1, m[2]), (0, m[1] + 0.4, m[2]), parent='body')
c.chain('tail', [tuple(cur[int(k * 100)]) for k in KN], 'body')
for name, (x, z, top) in legs.items():
    for s, n in ((-1, 'L'), (1, 'R')):
        c.bone(name + '.' + n, (s * x, top, z), (s * x, 0.05, z), parent='body')

c.fit_face(HEAD, HY + 0.02, R, lift=0.012, eyeSize=1.25, eyeX=0.45, eyeY=0.19, mouthY=-0.055, browY=0.27)
for k, p in dict(nose=(0, HY - 0.05, HZ + 0.66), eyeL=(-0.26, HY + 0.13), eyeR=(0.26, HY + 0.13), mouth=(0, HY - 0.2), tummy=(0, 0.5, 0.4),
                 handL=(-0.32, 0.2, 0.36), handR=(0.32, 0.2, 0.36), footL=(-0.32, 0.1, 0.36), footR=(0.32, 0.1, 0.36), tail=(0.4, 0.62, -2.0), top=(0, HY + 0.5, HZ)).items():
    c.anchor(k, p, 'head' if p[1] > 0.85 and p[2:] != (-2.0,) else 'body')
c.build()
