import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from clay import *

# Bear: a chunky jointed teddy. Big round head with a proud muzzle, a soft pear body, arms that hang relaxed from the
# shoulder, short legs on real paws. Head, body, arms and legs are separate shells (see clay.py), so nothing webs.
FUR = 0xb37a4c      # warm honey-brown
CREAM = 0xf6dcb4    # muzzle, tummy
INNER = 0xf0bfa4    # inner ear
PAD = 0xe39a8c      # rosy paw pads
NOSE = 0x4b2f3e     # dark warm cocoa-plum

c = Clay('bear', base=FUR)

HY = 1.74           # head centre height
R = 0.64            # face sphere radius

# ---------- head: round, widest at the cheeks; the muzzle stands proud ----------
SKULL = U(0.22, ell((0, HY + 0.03, 0), (0.75, 0.61, 0.63)), both(ell((0.33, HY - 0.22, 0.02), (0.41, 0.35, 0.38))))
MUZZLE = ell((0, HY - 0.17, 0.5), (0.31, 0.225, 0.25))
EAR = lambda P: U(0.05, ell((0.55, HY + 0.52, -0.05), (0.235, 0.23, 0.12), (0, 0, -25)), cone((0.42, HY + 0.34, -0.05), (0.52, HY + 0.48, -0.05), 0.13))(P)
DISH = ell((0.565, HY + 0.535, 0.105), (0.17, 0.17, 0.08), (0, 0, -25))
HEAD = U(0.07, SKULL, MUZZLE, both(sub(0.08, EAR, DISH)))
c.part('head', HEAD, bones=lambda P: {'ear.L.1': step(0.02, 0.24, P[:, 1] - HY - 0.34) * (P[:, 0] < -0.3) * step(0.3, 0.42, -P[:, 0]),
                                       'ear.R.1': step(0.02, 0.24, P[:, 1] - HY - 0.34) * (P[:, 0] > 0.3) * step(0.3, 0.42, P[:, 0]),
                                       'head': 1 - step(0.02, 0.24, P[:, 1] - HY - 0.34) * step(0.3, 0.42, np.abs(P[:, 0]))},
       voxel=0.034, tris=3900, paints=[
           (CREAM, disc((0, HY - 0.175), (0.325, 0.235), zmin=0.3)),
           (INNER, every(both_p(disc((0.565, HY + 0.53), (0.15, 0.15), -25, zmin=-0.12)), off(SKULL, 0.05))),
       ])
NOSE_F = U(0.05, ell((0, HY - 0.015, 0.725), (0.11, 0.056, 0.062)), ell((0, HY - 0.055, 0.735), (0.052, 0.05, 0.052)))
c.part('nose', NOSE_F, bones='head', voxel=0.022, tris=320, base=NOSE)

# ---------- body: a soft pear, lifted so the legs show ----------
BODY = U(0.3, ell((0, 0.64, 0.01), (0.5, 0.4, 0.45)), ell((0, 1.0, 0), (0.36, 0.32, 0.33)))
c.part('body', BODY, bones='body', voxel=0.045, tris=1300, paints=[(CREAM, disc((0, 0.69), (0.33, 0.34)))], ao=[(HEAD, 0.16, 0.45)])

# ---------- arms: hanging relaxed, a little bent, paw with three fingers and a pad ----------
SH, EL, WR = (0.42, 1.04, 0.05), (0.62, 0.80, 0.08), (0.725, 0.575, 0.16)
PAW = Frame((0.75, 0.51, 0.185), arr(WR) - arr(EL), (0.1, 0.1, 1))
c.part('arm', U(0.07, tube([SH, EL, WR], [0.15, 0.135, 0.125]), PAW.f(paw3())), bones='arm.R', mirror=True,
       voxel=0.028, tris=780, paints=pads3(PAW, PAD))

# ---------- legs: a short thick leg on a rounded paw with three toes ----------
FOOT = Frame((0.31, 0.0, 0.17), (0, 1, 0), (0.16, 0, 1))
c.part('leg', floor_flat(U(0.1, cone((0.27, 0.46, 0.02), (0.295, 0.17, 0.08), 0.2, 0.175), FOOT.f(foot3()))), bones='leg.R', mirror=True,
       voxel=0.032, tris=860, ao=[(BODY, 0.12, 0.14)],
       paints=[(PAD, FOOT.p(disc((x, y), (0.037, 0.035))), 0.026) for x, y in ((-0.112, 0.095), (0, 0.1), (0.112, 0.095))])

# ---------- round tail ----------
c.part('tail', ell((0, 0.5, -0.53), (0.165, 0.16, 0.15)), bones='tail.1', voxel=0.04, tris=300)

# ---------- rig ----------
c.bone('body', (0, 0.3, 0), (0, 1.2, 0))
c.bone('head', (0, 1.3, 0), (0, 2.4, 0), parent='body')
c.arm_bone(SH, PAW.at((0, 0.02, 0)))
for s, n in ((-1, 'L'), (1, 'R')):
    c.chain('ear.' + n, [(s * 0.48, HY + 0.38, -0.06), (s * 0.58, HY + 0.62, -0.06)], 'head')
    c.bone('leg.' + n, (s * 0.3, 0.44, 0.04), (s * 0.32, 0.08, 0.2), parent='body')
c.bone('tail.1', (0, 0.53, -0.44), (0, 0.53, -0.72), parent='body')

c.fit_face(HEAD, HY, R, lift=0.015, eyeSize=1.18)
PALM = PAW.at((0, 0, 0.13))
for k, p in dict(nose=(0, HY - 0.03), eyeL=(-0.36 * R, HY + 0.12 * R), eyeR=(0.36 * R, HY + 0.12 * R),
                 mouth=(0, HY - 0.3 * R), tummy=(0, 0.69), handL=(-PALM[0],) + PALM[1:], handR=PALM,
                 footL=(-0.33, 0.1), footR=(0.33, 0.1), earL=(-0.56, HY + 0.51), earR=(0.56, HY + 0.51)).items():
    c.anchor(k, p, 'head' if p[1] > 1.2 else 'body')
# WORDS batch 6 body-part anchors (head top, left code-face cheek, mid left arm, left leg)
c.anchor('head', (0, HY + 0.5), 'head')
c.anchor('cheek', (-0.58 * R, HY - 0.12 * R), 'head')
c.anchor('armL', (-0.6, 0.82), 'arm.L')
c.anchor('legL', (-0.29, 0.26), 'leg.L')
c.build()
