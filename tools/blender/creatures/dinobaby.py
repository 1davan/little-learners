import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from dinokit import *

# Dino baby: just out of the egg. Nearly all head and eyes, on a bean of a body with nub arms and a stub tail; half its
# eggshell is still on its head (layer 'shellhat'). The body colour is changed in game (models/dinos.js, repaint): every
# part of the skin that is a plain darker or lighter SKIN follows the new colour, so the spots are SKIN times a number.
SKIN = 0x9ad75f     # lime
CREAM = 0xfff3cf
SHELL = 0xfff6e4
SPECK = 0xe9cfa4
INSIDE = 0xffe2b8

def shade(h, k):
    """SKIN darkened evenly in linear light (stays in proportion, so repaint finds it)"""
    from lib import srgb_to_lin
    out = 0
    for sh in (16, 8, 0):
        v = srgb_to_lin((h >> sh) & 255) * k
        v = 12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055
        out |= int(round(v * 255)) << sh
    return out
DEEP = shade(SKIN, 0.62)

c = Dino('dinobaby', base=SKIN)
c.extras['outline'] = 0.022
HY = 0.76
R = 0.46

# ---------- head ----------
SKULL = U(0.14, ell((0, HY + 0.02, 0), (0.43, 0.38, 0.39)), both(ell((0.2, HY - 0.12, 0.03), (0.25, 0.22, 0.25))))
SNOUT = ell((0, HY - 0.13, 0.33), (0.21, 0.125, 0.14))
HEAD = U(0.1, SKULL, SNOUT)
c.part('head', HEAD, bones='head', voxel=0.027, tris=2100, paints=[
    (DEEP, spots(((0.12, HY + 0.36, -0.12), 0.1), ((-0.16, HY + 0.3, -0.2), 0.085), ((0.02, HY + 0.2, -0.38), 0.09), ((0.3, HY + 0.12, -0.26), 0.07))),
    (CREAM, solid(ell((0, HY - 0.2, 0.36), (0.25, 0.15, 0.22)))),
    (DEEP, both_p(spot((0.075, HY - 0.065, 0.455), (0.021, 0.017, 0.04))), 0.014),
])

# ---------- body and tail ----------
TAIL = [(0, 0.3, -0.1), (0.02, 0.22, -0.32), (0.09, 0.19, -0.48), (0.17, 0.25, -0.58)]
BODY = U(0.1, ell((0, 0.31, 0), (0.265, 0.24, 0.24)), ell((0, 0.46, 0), (0.2, 0.17, 0.18)), tube(TAIL, [0.19, 0.14, 0.085, 0.035]))
bend = split((TAIL, ['tail.1'], [0.35, 1.0], (0.35, 0.6)))
c.part('body', BODY, bones=bend, voxel=0.03, tris=1000, ao=[(HEAD, 0.1, 0.35)], paints=[(CREAM, disc((0, 0.3), (0.185, 0.2), zmin=0.0))])
tc, _ = catmull(TAIL, 100)
nubs = [(march(BODY, (0, 0.42, -1), (0, 0, 1)), 0.045), (march(BODY, tc[50] + arr((0, 0.6, -0.1)), (0, -1, 0.15)), 0.042), (march(BODY, tc[74] + arr((0, 0.6, -0.1)), (0, -1, 0.15)), 0.033)]
c.part('bumps', U(0, *[ell(p, (r * 0.75, r * 1.2, r * 1.2)) for p, r in nubs]), bones=bend, voxel=0.017, tris=240, base=DEEP)

# ---------- nub arms, big feet ----------
SH, WR = (0.18, 0.42, 0.1), (0.285, 0.33, 0.2)
c.part('arm', U(0.03, cone(SH, WR, 0.07, 0.055), ell(arr(WR) + (-0.022, 0.0, 0.035), (0.03, 0.03, 0.036)), ell(arr(WR) + (0.024, 0.008, 0.032), (0.03, 0.03, 0.036))),
       bones='arm.R', mirror=True, voxel=0.018, tris=300)
FT = Frame((0.155, 0, 0.055), (0, 1, 0), (0.2, 0, 1))
CL = FT.f(U(0, *[ell((x, 0.04, z), (0.028, 0.028, 0.034)) for x, z in ((-0.06, 0.162), (0, 0.184), (0.06, 0.162))]))
c.part('leg', floor_flat(U(0.012, U(0.05, cone((0.14, 0.2, 0.0), (0.15, 0.09, 0.02), 0.115, 0.09), FT.f(foot3(w=0.108, h=0.064, l=0.138, toe=0.048, k=0.03))), CL), k=0.05, y=0.002),
       bones='leg.R', mirror=True, voxel=0.02, tris=460, paints=[(CREAM, solid(lambda P: CL(P) - 0.003), 0.02)])

# ---------- the shell hat: the round end of an egg, broken in a zigzag, a little askew ----------
HC = (0, HY + 0.03, -0.015)
ST = Frame(HC, rot((-7, 0, 9)) @ arr([0, 1, 0]), rot((-7, 0, 9)) @ arr([0, 0, 1]))
OUT, INN = ell((0, 0.02, 0), (0.488, 0.56, 0.452)), ell((0, 0, 0), (0.446, 0.51, 0.41))
ZZ = zigzag(11, 0.055, 0.03)
HAT = sub(0.006, sub(0.012, OUT, INN), lambda P: P[:, 1] - 0.185 - ZZ(P))
sp = [(math.radians(a), y, r) for a, y, r in ((20, 0.33, 0.05), (-38, 0.38, 0.042), (75, 0.36, 0.055), (130, 0.3, 0.05), (175, 0.38, 0.055), (-140, 0.31, 0.045), (-95, 0.37, 0.05), (-12, 0.49, 0.045), (62, 0.5, 0.04), (-60, 0.27, 0.035))]
seat = [(arr((math.sin(a) * math.sqrt(1 - ((y - 0.02) / 0.56) ** 2) * 0.488, y, math.cos(a) * math.sqrt(1 - ((y - 0.02) / 0.56) ** 2) * 0.452)), r) for a, y, r in sp]
c.layer_part('shellhat', 'hat', ST.f(HAT), 'hat', SHELL, voxel=0.017, tris=1500, paints=[
    (SPECK, ST.p(spots(*seat)), 0.035), (INSIDE, ST.p(solid(lambda P: ell((0, 0.01, 0), (0.468, 0.535, 0.43))(P))))])

# ---------- rig ----------
c.bone('body', (0, 0.1, 0), (0, 0.55, 0))
c.bone('head', (0, 0.52, 0), (0, 1.2, 0), parent='body')
c.bone('hat', HC, (0, HY + 0.5, -0.015), parent='head')      # it turns about the middle of the head, so it slides, never cuts in
c.arm_bone(SH, WR, yaw=35)
c.bone('tail.1', tuple(tc[35]), tuple(tc[100]), parent='body')
for s, n in ((-1, 'L'), (1, 'R')):
    c.bone('leg.' + n, (s * 0.14, 0.22, 0.0), (s * 0.15, 0.03, 0.05), parent='body')

c.fit_face(HEAD, HY, R, lift=0.008, eyeSize=1.75, eyeX=0.45, eyeY=0.12, mouthY=-0.012, browY=0.3)
for k, p in dict(nose=(0, HY - 0.06, 0.48), eyeL=(-0.2, HY + 0.05), eyeR=(0.2, HY + 0.05), mouth=(0, HY - 0.15), tummy=(0, 0.3), handL=(-0.29, 0.33, 0.25), handR=(0.29, 0.33, 0.25),
                 footL=(-0.17, 0.05), footR=(0.17, 0.05), tail=(0.14, 0.24, -0.55), top=(0, HY + 0.4, 0), hat=(0, HY + 0.58, 0)).items():
    c.anchor(k, p, 'head' if p[1] > 0.55 else 'body')
c.build()
