import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from snowkit import *

# Owl: a big-headed ball of feathers. Two round cream eye discs in a dark rim, feathered ear tufts, a small gold beak,
# a cream chest with rows of flecks, and broad scalloped wings folded round its sides that open from the shoulder.
COAT = 0xc08a5c       # tawny
WING = 0x9a6347       # chestnut
WING_L = 0xd9a774     # pale feather edges
LINING = 0xe8c49a     # inside of the wing
CREAM = 0xfff0d8
RIM = 0x7e4d3f        # round the discs, tufts
FLECK = 0xd99b63
BEAK, BEAK_D = 0xffb93a, 0xe8932a
FEET = 0xffb347

c = Snow('owl', base=COAT)
c.shade = under(0.34, (0.72, 0.6, 0.74))
HY, R = 1.53, 0.7
EX = 0.3

# ---------- head: wide and flat-faced, a shallow dish round each eye ----------
SKULL = U(0.16, ell((0, HY + 0.02, -0.02), (0.77, 0.6, 0.6)), both(ell((0.36, HY - 0.14, 0.04), (0.42, 0.36, 0.4))))
DISHES = both(ell((EX, HY + 0.02, 0.86), (0.42, 0.42, 0.3)))
TUFT = Leaf([(0.38, HY + 0.38, 0.02), (0.56, HY + 0.62, 0.02), (0.78, HY + 0.86, -0.02)], [0.2, 0.155, 0.065], [0.12, 0.09, 0.058], face=(0.2, 0.1, 1))
HEAD0 = sub(0.1, SKULL, DISHES)
HEAD = U(0.07, HEAD0, both(TUFT))
DISCS = Up(0.05, disc((-EX, HY + 0.0), (0.325, 0.335)), disc((EX, HY + 0.0), (0.325, 0.335)))
RIMS = Up(0.05, disc((-EX, HY + 0.0), (0.385, 0.395)), disc((EX, HY + 0.0), (0.385, 0.395)))
tw = lambda P: step(HY + 0.44, HY + 0.62, P[:, 1]) * step(0.3, 0.42, np.abs(P[:, 0]))
c.part('head', HEAD, bones=lambda P: {'ear.L.1': tw(P) * (P[:, 0] < 0), 'ear.R.1': tw(P) * (P[:, 0] > 0), 'head': 1 - tw(P)}, voxel=0.038, tris=1950, paints=[
    (RIM, both_p(every(lambda P, N: 0.6 - TUFT.local(P)[2], off(SKULL, 0.05))), 0.055), (RIM, RIMS, 0.06), (CREAM, DISCS, 0.06)])

# ---------- beak: small and hooked, tucked between the discs ----------
BY, BZ = HY - 0.13, 0.5
SEAM = lambda P: BY - 0.055 + 1.2 * P[:, 0] ** 2 - 0.35 * np.maximum(P[:, 2] - BZ - 0.1, 0)
UPB = tube([(0, BY + 0.1, BZ - 0.02), (0, BY + 0.045, BZ + 0.12), (0, BY - 0.045, BZ + 0.175), (0, BY - 0.13, BZ + 0.165)], [0.09, 0.098, 0.066, 0.018], 16)
LOB = tube([(0, BY - 0.06, BZ - 0.02), (0, BY - 0.085, BZ + 0.075), (0, BY - 0.115, BZ + 0.12)], [0.088, 0.066, 0.03], 8)
up, inside = cut_below(UPB, lambda P: SEAM(P) - 0.3 * step(BZ + 0.09, BZ + 0.15, P[:, 2])), beak(UPB, LOB, SEAM)[2]
lo = cut_above(LOB, SEAM)
c.part('beakU', up, bones='head', voxel=0.02, tris=260, base=BEAK, paints=[(MOUTH, inside)])
c.part('beakL', lo, bones='beak', voxel=0.02, tris=150, base=BEAK_D, paints=[(MOUTH, inside)])

# ---------- body ----------
BODY = U(0.3, ell((0, 0.7, 0), (0.64, 0.55, 0.55)), ell((0, 1.05, 0), (0.52, 0.36, 0.44)))
CHEST = disc((0, 0.68), (0.44, 0.5))
def flecks(P, N):
    d = np.full(len(P), 9.0)
    for j, y in enumerate((0.96, 0.79, 0.62, 0.45)):
        for i in range(-2, 3):
            x = (i + (0.5 if j % 2 else 0)) * 0.165
            if abs(x) > 0.31 - 0.35 * abs(y - 0.74):
                continue
            u, v = P[:, 0] - x, P[:, 1] - y
            d = np.minimum(d, np.abs(v - 5 * u * u + 0.02) - 0.027 * np.sqrt(np.clip(1 - (u / 0.064) ** 2, 0, 1)) + 2 * np.maximum(np.abs(u) - 0.064, 0))
    return np.maximum(d, 0.05 - N[:, 2])
c.part('body', BODY, bones='body', voxel=0.042, tris=920, ao=[(HEAD, 0.16, 0.4)], paints=[(CREAM, CHEST, 0.055), (FLECK, flecks, 0.07), (FLECK, flecks, 0.04)])

# ---------- wings: a round shoulder over three broad flight feathers, each tip edged pale ----------
WN = arr([0.9, 0.2, 0.38])
SHO = Leaf([(0.47, 1.16, 0.02), (0.655, 0.98, 0.02), (0.715, 0.7, 0.0), (0.7, 0.5, -0.02)], [0.16, 0.27, 0.29, 0.19], [0.1, 0.085, 0.07, 0.05], face=tuple(WN))
F3 = [Leaf([(0.66, 0.86, 0.02 + 0.09 * k), (0.71, 0.58, 0.02 + 0.135 * k), (0.66 - 0.03 * abs(k), 0.27 + 0.05 * abs(k) + 0.03 * k, 0.0 + 0.16 * k)], [0.11, 0.135, 0.075], [0.05, 0.05, 0.032],
           face=tuple(WN)) for k in (-1, 0, 1)]
def edge(L, t0=0.86):
    def g(P, N):
        x, z, t, a, w, h = L.local(P)
        return (t0 - 0.06 * (x / np.maximum(w, 0.02)) ** 2 - t) * 0.5
    return g
def lining(L):       # the inside of the wing, seen when it opens
    def g(P, N):
        x, z, t, a, w, h = L.local(P)
        return z + 0.004
    return g
for k, L in enumerate(F3):
    c.part('fly%d' % k, L, bones='wing.R', mirror=True, voxel=0.032, tris=200, base=WING, paints=[(LINING, lining(L)), (WING_L, edge(L))])
c.part('wing', SHO, bones='wing.R', mirror=True, voxel=0.034, tris=370, base=WING, paints=[(LINING, lining(SHO))])

# ---------- feet, tail ----------
c.part('leg', bird_foot(0.24, 0.2, r=0.072, l=0.2, spread=34, toe_in=8, shin=(0.22, 0.3, 0.06)), bones='leg.R', mirror=True, voxel=0.028, tris=370, base=FEET, ao=[(BODY, 0.1, 0.14)])
T3 = [Leaf([(0.05 * k, 0.5, -0.42), (0.1 * k, 0.33, -0.62), (0.16 * k, 0.17 + 0.02 * abs(k), -0.76)], [0.08, 0.1, 0.06], [0.05, 0.045, 0.03], face=(0.3 * k, 0.7, -0.6)) for k in (-1, 0, 1)]
c.part('tail', U(0, *T3), bones='tail.1', voxel=0.032, tris=240, base=WING)

# ---------- rig ----------
c.bone('body', (0, 0.12, 0), (0, 1.1, 0))
c.bone('head', (0, 1.22, 0), (0, 2.1, 0), parent='body')
c.jaw((0, BY - 0.03, BZ))
c.bone('tail.1', (0, 0.5, -0.42), (0, 0.18, -0.76), parent='body')
for s, n in ((-1, '.L'), (1, '.R')):
    c.chain('ear' + n, [(s * 0.42, HY + 0.44, 0.0), (s * 0.76, HY + 0.84, 0.0)], 'head')
    c.bone('wing' + n, (s * 0.5, 1.14, 0), (s * 0.7, 0.28, 0), parent='body')
    c.bone('leg' + n, (s * 0.22, 0.32, 0.06), (s * 0.25, 0.06, 0.2), parent='body')
c.fit_face(HEAD0, HY, R, lift=0.012, mouth=0, cheeks=0, eyeX=EX / R, eyeY=0.02, eyeSize=1.62)
c.spots({'nose': (0, BY, BZ + 0.2), 'eye*': (EX, HY + 0.01), 'mouth': (0, BY - 0.08, BZ + 0.12), 'tummy': (0, 0.66), 'hand*': (0.72, 0.5, 0.1), 'foot*': (0.25, 0.07, 0.34),
         'ear*': (0.6, HY + 0.62), 'head': (0, HY + 0.5), 'cheek': (-0.42, HY - 0.25)})
c.extras['height'] = 2.35
c.build()
