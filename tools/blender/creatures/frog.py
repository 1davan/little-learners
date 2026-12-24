import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from clay import *

# Frog: a squat, wide-mouthed frog sitting on folded haunches. Big round eyes ride on top of a broad flat head, the
# front arms hang between the knees with three round fingertips, and the back feet are webbed. Head, body, arms and
# feet are separate shells (see clay.py): the head turns and the arms lift without dragging the body.
SKIN = 0x72d65c
DARK = 0x46a84f
BELLY = 0xeefad0
WHITE = 0xfffdf4
PAD = 0xb4e98c
BACK = 0x62c858

EX, EY, EZ, ER = 0.47, 1.92, 0.26, 0.295     # the eye domes
MOUTH_Y = 1.47                               # where the smile line (-0.3 R) lands
R = 1.12                                     # code-face radius

c = Clay('frog', base=SKIN)

# ---------- head: wide and flattened, full jowls, eyes on top ----------
SKULL = U(0.25, ell((0, 1.47, -0.02), (0.96, 0.45, 0.6)), both(ell((0.47, 1.37, 0.06), (0.47, 0.32, 0.46))))
DOME = ell((EX, EY, EZ), (ER, ER * 0.96, ER))
HEAD = U(0.09, SKULL, both(DOME))
def back(P, N):      # a deeper green cap and back: one smooth curve from the side
    return P[:, 2] + 0.22 + 0.1 * np.cos(P[:, 0] * 2.2)
spot = lambda x, y, r: disc((x, y), (r, r * 0.92), front=False)
c.part('head', HEAD, bones='head', voxel=0.04, tris=3050, paints=[(BACK, lambda P, N: np.maximum(back(P, N), P[:, 1] - 1.8))] + [
    (DARK, spot(x, y, r), 0.06) for x, y, r in ((0.0, 1.62, 0.105), (0.42, 1.5, 0.09), (-0.45, 1.55, 0.1))] + [
    (WHITE, both_p(disc((EX, EY + 0.01), (0.235, 0.232), zmin=EZ - 0.1)))])

# ---------- body: a soft pear with the thighs folded up at its sides ----------
PEAR = U(0.25, ell((0, 0.52, -0.05), (0.58, 0.43, 0.5)), ell((0, 0.96, -0.05), (0.5, 0.34, 0.42)))
THIGH = ell((0.6, 0.35, -0.08), (0.31, 0.29, 0.42), (0, 25, 0))
c.part('body', PEAR, bones='body', voxel=0.05, tris=1200, ao=[(HEAD, 0.16, 0.35)], paints=[
    (BACK, back)] + [(DARK, spot(x, y, r), 0.06) for x, y, r in ((0.27, 0.98, 0.11), (-0.3, 0.74, 0.12), (0.12, 0.52, 0.09), (-0.12, 1.08, 0.07))] + [
    (BELLY, disc((0, 0.62), (0.4, 0.43)))])
c.part('thigh', THIGH, bones='body', mirror=True, voxel=0.045, tris=480, ao=[(PEAR, 0.08, 0.15)],
       paints=[(DARK, lambda P, N: disc((0.62, 0.42), (0.1, 0.085), front=False)(P, N))])

# ---------- webbed back feet, turning at the ankle ----------
ANKLE = (0.68, 0.13, 0.22)
FOOT = Frame((0.70, 0.0, 0.40), (0, 1, 0), (0.42, 0, 1))
TOES = [(-0.21, 0.23), (0.0, 0.3), (0.21, 0.23)]
WEB = U(0.09, ell((0, 0.07, 0.04), (0.2, 0.06, 0.2)), ell((0, 0.09, -0.17), (0.13, 0.09, 0.13)),
        *[tube([(0, 0.075, -0.05), (x, 0.062, z)], [0.075, 0.05], 1) for x, z in TOES], *[ell((x, 0.068, z), (0.082, 0.062, 0.08)) for x, z in TOES])
c.part('foot', floor_flat(FOOT.f(WEB), y=0.02, k=0.09), bones='leg.R', mirror=True, voxel=0.028, tris=640, paints=[
    (PAD, FOOT.p(lambda P, N, x=x, z=z: (np.sqrt((P[:, 0] - x) ** 2 + (P[:, 2] - z - 0.01) ** 2) - 0.062)), 0.045) for x, z in TOES])

# ---------- front arms: hanging relaxed between the knees, three splayed round fingers ----------
SH, ELB, WR = (0.50, 0.98, 0.20), (0.70, 0.78, 0.33), (0.735, 0.60, 0.46)
PAW = Frame((0.745, 0.52, 0.50), (0.05, -1, 0.35), (0, 0.3, 1))
FING = [(-0.105, 0.085), (0.0, 0.13), (0.105, 0.085)]
HAND = U(0.045, ell((0, 0, 0), (0.115, 0.1, 0.085)), *[tube([(0, 0, 0), (x, y, 0.01)], [0.06, 0.042], 1) for x, y in FING],
         *[ell((x, y, 0.015), (0.062, 0.06, 0.056)) for x, y in FING])
c.part('arm', U(0.07, tube([SH, ELB, WR], [0.14, 0.12, 0.1]), PAW.f(HAND)), bones='arm.R', mirror=True, voxel=0.027, tris=700,
       paints=[(PAD, PAW.p(solid(ell((x, y + 0.008, 0.02), (0.06, 0.055, 0.075)))), 0.035) for x, y in FING])

# ---------- rig ----------
c.bone('body', (0, 0.15, 0), (0, 1.1, 0))
c.bone('head', (0, 1.1, 0), (0, 2.2, 0), parent='body')
c.arm_bone(SH, PAW.at((0, 0.02, 0)), yaw=25)
for s, n in ((-1, 'L'), (1, 'R')):
    # the foot pivots at the ankle: hop / stride flex the webbed foot, the thigh stays part of the body
    c.bone('leg.' + n, (s * ANKLE[0], ANKLE[1], ANKLE[2]), (s * 0.7, 0.05, 0.62), parent='body')

# face: the eyes land on the domes, brows just above them, cheeks and smile on the head
FY = MOUTH_Y + 0.3 * R
c.fit_face(HEAD, FY, R, lift=0.0, eyeX=EX / R, eyeY=(EY - FY) / R, eyeSize=0.165 / (0.14 * R), browY=0.19)
PALM = PAW.at((0, 0.02, 0.09))
for k, p in dict(nose=(0, 1.62), eyeL=(-EX, EY), eyeR=(EX, EY), mouth=(0, MOUTH_Y - 0.05),
                 tummy=(0, 0.62), handL=(-PALM[0],) + PALM[1:], handR=PALM,
                 footL=(-0.75, 0.08, 0.62), footR=(0.75, 0.08, 0.62), earL=(-0.9, 1.5, 0.1), earR=(0.9, 1.5, 0.1)).items():
    c.anchor(k, p, 'head' if p[1] > 1.1 else 'body')
c.build()
