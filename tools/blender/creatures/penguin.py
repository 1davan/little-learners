import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from snowkit import *

# Penguin: a round little emperor chick grown up. Midnight-blue coat, a white heart of a face, a white front with a
# golden bib, long flippers that hang from the shoulder and turn out at the tips, a stubby tail and big orange feet.
# Head and body are separate balls, so the head turns in its socket. Flippers: wing.L / wing.R, hinged at the shoulder.
COAT = 0x41589a
COAT_D = 0x34477f     # flipper backs, tail
WHITE = 0xfffaf0
GOLD = 0xffc94a
BEAK, BEAK_D = 0xff9a35, 0xe87722
FEET = 0xff9430
PALE = 0xb9c9ee       # inside of the flipper

c = Snow('penguin', base=COAT)
c.shade = under(0.42)
HY, R = 1.58, 0.64

# ---------- head ----------
HEAD = U(0.18, ell((0, HY + 0.02, 0), (0.67, 0.585, 0.6)), both(ell((0.3, HY - 0.19, 0.06), (0.33, 0.27, 0.34))))
FACE = Up(0.09, disc((-0.235, HY + 0.05), (0.25, 0.3)), disc((0.235, HY + 0.05), (0.25, 0.3)), disc((0, HY - 0.2), (0.42, 0.24)))
c.part('head', HEAD, bones='head', voxel=0.036, tris=2500, paints=[(WHITE, FACE, 0.05)])

# ---------- beak: short, round, smiling at the corners ----------
BY, BZ = HY - 0.115, 0.56
SEAM = lambda P: BY + 1.9 * P[:, 0] ** 2 - 0.10 * np.maximum(P[:, 2] - 0.72, 0)
UPB = U(0.05, ell((0, BY + 0.005, BZ), (0.165, 0.105, 0.17)), tube([(0, BY + 0.012, BZ + 0.1), (0, BY - 0.012, BZ + 0.265)], [0.082, 0.04], 6))
LOB = U(0.05, ell((0, BY + 0.005, BZ), (0.145, 0.095, 0.155)), tube([(0, BY - 0.0, BZ + 0.1), (0, BY - 0.012, BZ + 0.235)], [0.07, 0.036], 6))
up, lo, inside = beak(UPB, LOB, SEAM)
c.part('beakU', up, bones='head', voxel=0.018, tris=420, base=BEAK, paints=[(MOUTH, inside)])
c.part('beakL', lo, bones='beak', voxel=0.018, tris=320, base=BEAK_D, paints=[(MOUTH, inside)])

# ---------- body: an egg, widest low down ----------
BODY = U(0.3, ell((0, 0.67, 0), (0.65, 0.53, 0.57)), ell((0, 1.08, 0), (0.45, 0.36, 0.41)))
c.part('body', BODY, bones='body', voxel=0.042, tris=2000, ao=[(HEAD, 0.16, 0.4)], paints=[
    (WHITE, Up(0.12, disc((0, 0.62), (0.455, 0.46)), disc((0, 1.0), (0.32, 0.34))), 0.055),
    (GOLD, every(disc((0, 1.17), (0.36, 0.2)), Up(0.12, disc((0, 0.62), (0.455, 0.46)), disc((0, 1.0), (0.32, 0.34)))), 0.045)])

# ---------- flippers ----------
FLIP = Leaf([(0.43, 1.12, 0.0), (0.635, 0.92, 0.02), (0.77, 0.65, 0.05), (0.88, 0.42, 0.09)], [0.13, 0.19, 0.165, 0.07],
            [0.085, 0.07, 0.052, 0.034], face=(0.86, 0.36, 0.4))
def inner(P, N):
    x, z, t, a, w, h = FLIP.local(P)
    return np.maximum(np.maximum(z / h * 0.05 + 0.012, np.abs(x) - w * 0.72), np.maximum(0.12 - t, t - 0.93) * 0.6)
c.part('wing', FLIP, bones='wing.R', mirror=True, voxel=0.026, tris=760, base=COAT_D, paints=[(PALE, inner)])

# ---------- feet, tail ----------
c.part('leg', bird_foot(0.255, 0.16, r=0.082, l=0.25, spread=33, toe_in=10, shin=(0.23, 0.32, 0.04)), bones='leg.R', mirror=True, voxel=0.026, tris=620,
       base=FEET, ao=[(BODY, 0.1, 0.14)])
TAIL = Leaf([(0, 0.46, -0.4), (0, 0.33, -0.58), (0, 0.17, -0.77)], [0.16, 0.13, 0.05], [0.1, 0.075, 0.035], face=(0, 0.7, -0.6))
c.part('tail', TAIL, bones='tail.1', voxel=0.032, tris=260, base=COAT_D)

# ---------- rig ----------
c.bone('body', (0, 0.12, 0), (0, 1.1, 0))
c.bone('head', (0, 1.28, 0), (0, 2.1, 0), parent='body')
c.jaw((0, BY + 0.02, BZ + 0.02))
c.bone('tail.1', (0, 0.46, -0.42), (0, 0.18, -0.76), parent='body')
for s, n in ((-1, '.L'), (1, '.R')):
    c.bone('wing' + n, (s * 0.46, 1.1, 0), (s * 0.87, 0.36, 0.06), parent='body')
    c.bone('leg' + n, (s * 0.23, 0.32, 0.04), (s * 0.26, 0.06, 0.18), parent='body')
c.fit_face(HEAD, HY, R, lift=0.012, mouth=0, eyeX=0.37, eyeY=0.1, eyeSize=1.3)
c.spots({'nose': (0, BY + 0.02, BZ + 0.3), 'eye*': (0.37 * R, HY + 0.1 * R), 'mouth': (0, BY - 0.05, BZ + 0.2), 'tummy': (0, 0.62), 'hand*': (0.84, 0.46, 0.07),
         'foot*': (0.27, 0.08, 0.34), 'ear*': (0.6, HY + 0.12, 0.05), 'head': (0, HY + 0.5), 'cheek': (-0.58 * R, HY - 0.12 * R)})
c.extras['height'] = 2.3
c.build()
