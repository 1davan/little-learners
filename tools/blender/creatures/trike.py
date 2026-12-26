import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from dinokit import *

# Trike: a stout little triceratops. The frill stands up behind the face like a big scalloped collar, so the head is a
# flower from the front and a shield from the side; three blunt cream horns, a barrel body, four pillar legs.
SKIN = 0x9c86e2     # soft violet
DEEP = 0x7a62c8     # back spots
PALE = 0xd9ccfa     # muzzle, frill panel
CREAM = 0xfff0cc    # horns, frill scallops, toenails
NOSTRIL = 0x6f58b4

c = Dino('trike', base=SKIN)
HY, HZ = 1.3, 0.5
R = 0.6

# ---------- head ----------
SKULL = U(0.2, ell((0, HY + 0.08, HZ - 0.04), (0.56, 0.47, 0.5)), both(ell((0.28, HY - 0.14, HZ + 0.04), (0.33, 0.29, 0.34))))
SNOUT = U(0.1, ell((0, HY - 0.2, HZ + 0.42), (0.35, 0.235, 0.32)), ell((0, HY - 0.1, HZ + 0.56), (0.21, 0.15, 0.2)))
HEAD = U(0.12, SKULL, SNOUT)
c.part('head', HEAD, bones='head', voxel=0.036, tris=1900, paints=[
    (PALE, solid(lambda P: U(0.1, ell((0, HY - 0.22, HZ + 0.5), (0.46, 0.27, 0.34)), ell((0, HY - 0.12, HZ + 0.7), (0.3, 0.17, 0.2)))(P))),
    (NOSTRIL, both_p(spot((0.14, HY - 0.075, HZ + 0.71), (0.036, 0.028, 0.06))), 0.02),
])

# ---------- frill: a dished shield with seven scallops ----------
TILT = -20
FC = (0, HY + 0.3, HZ - 0.36)
FR = Frame(FC, rot((TILT, 0, 0)) @ arr([0, 1, 0]), rot((TILT, 0, 0)) @ arr([0, 0, 1]))
SHIELD = sub(0.06, ell((0, 0, 0), (0.92, 0.76, 0.16)), ell((0, 0.02, 0.2), (0.8, 0.64, 0.17)))
RIM = []
for i in range(7):
    a = math.radians(-8 + 196 * i / 6)
    RIM.append(ell((math.cos(a) * 0.86, math.sin(a) * 0.7, 0.03), (0.15, 0.12, 0.085), (0, 0, math.degrees(a) - 90)))
SCAL = U(0, *RIM)
def panel(P, N):         # the paler inside of the shield, with a clear violet rim
    return np.maximum(np.maximum((np.sqrt((P[:, 0] / 0.68) ** 2 + ((P[:, 1] - 0.0) / 0.52) ** 2) - 1) * 0.5, 0.1 - N[:, 2]), 0.02 - P[:, 2] - 0.1)
FRILL = FR.f(U(0.03, SHIELD, SCAL))
c.part('frill', FRILL, bones='frill', voxel=0.036, tris=1500, ao=[(HEAD, 0.14, 0.3)], paints=[
    (CREAM, FR.p(solid(lambda P: np.maximum(SCAL(P) - 0.004, -SHIELD(P) + 0.0)))),
    (PALE, FR.p(panel)),
])

# ---------- three blunt horns ----------
HB = arr((0.27, HY + 0.44, HZ + 0.12))
BROWH = tube([HB, HB + (0.05, 0.2, 0.12), HB + (0.09, 0.36, 0.3)], [0.125, 0.1, 0.06], 16)
c.part('horn', BROWH, bones='horn', mirror=True, voxel=0.028, tris=300, base=CREAM)
NB = arr((0, HY + 0.0, HZ + 0.64))
c.part('nosehorn', tube([NB, NB + (0, 0.1, 0.06), NB + (0, 0.165, 0.13)], [0.1, 0.08, 0.052], 12), bones='horn', voxel=0.026, tris=280, base=CREAM)

# ---------- body and a stubby tail ----------
TAIL = [(0, 0.86, -0.9), (0.03, 0.74, -1.26), (0.14, 0.56, -1.5), (0.27, 0.5, -1.62)]
TORSO = U(0.22, ell((0, 0.82, -0.5), (0.6, 0.5, 0.68)), ell((0, 0.88, 0.06), (0.48, 0.44, 0.42)))
BODY = U(0.14, TORSO, tube(TAIL, [0.3, 0.2, 0.12, 0.055]))
bend = split((TAIL, ['tail.1', 'tail.2'], [0.28, 0.62, 1.0], (0.28, 0.5)))
back = [((0.0, 1.32, -0.62), 0.17), ((0.3, 1.2, -0.3), 0.13), ((-0.36, 1.13, -0.42), 0.12), ((0.42, 1.03, -0.78), 0.14), ((-0.3, 1.16, -0.86), 0.12), ((0.1, 1.1, -1.08), 0.11),
        ((-0.56, 0.86, -0.72), 0.1), ((0.58, 0.88, -0.42), 0.09)]
c.part('body', BODY, bones=bend, voxel=0.045, tris=1240, keep=(lambda P: P[:, 2] < -1.36, 200), ao=[(HEAD, 0.25, 0.4)], paints=[(DEEP, spots(*back), 0.075)])

# ---------- legs ----------
legs = {}
for name, x, z, top in (('legF', 0.34, 0.1, 0.66), ('legB', 0.36, -0.84, 0.68)):
    L, N = pillar(x, z, top, 0.25, 0.205, 0.215)
    c.part(name, L, bones=name + '.R', mirror=True, voxel=0.034, tris=480, ao=[(BODY, 0.12, 0.16)], paints=[(CREAM, solid(lambda P, N=N: N(P) - 0.004), 0.045)])
    legs[name] = (x, z, top)

# ---------- rig ----------
c.bone('body', (0, 0.3, -0.35), (0, 1.2, -0.35))
c.bone('head', (0, HY - 0.15, HZ - 0.3), (0, HY + 0.9, HZ - 0.3), parent='body')
c.bone('frill', FC, (0, FC[1] + 0.8, FC[2]), parent='head')
c.bone('horn', (0, HY + 0.3, HZ + 0.2), (0, HY + 0.9, HZ + 0.2), parent='head')
cur, _ = catmull(TAIL, 100)
c.chain('tail', [tuple(cur[int(k * 100)]) for k in (0.28, 0.62, 1.0)], 'body')
for name, (x, z, top) in legs.items():
    for s, n in ((-1, 'L'), (1, 'R')):
        c.bone(name + '.' + n, (s * x, top, z), (s * x, 0.05, z), parent='body')

c.fit_face(HEAD, HY + 0.02, R, lift=0.012, eyeSize=1.25, eyeX=0.49, eyeY=0.21, mouthY=-0.07, browY=0.25)
for k, p in dict(nose=(0, HY + 0.14, HZ + 0.78), eyeL=(-0.29, HY + 0.14), eyeR=(0.29, HY + 0.14), mouth=(0, HY - 0.24), tummy=(0, 0.55, 0.3),
                 handL=(-0.34, 0.2, 0.36), handR=(0.34, 0.2, 0.36), footL=(-0.34, 0.1, 0.36), footR=(0.34, 0.1, 0.36), tail=(0.2, 0.56, -1.55), top=(0, HY + 1.0, HZ - 0.5)).items():
    c.anchor(k, p, 'head' if p[1] > 1.02 else 'body')
c.build()
