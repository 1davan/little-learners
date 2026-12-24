import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from clay import *

# Bunny: a snowy toy rabbit. Big round head with full cheeks, one ear up and one folded over, relaxed arms, long feet
# and a pom tail. Head, body, arms and feet are separate shells (see clay.py), so nothing webs or streaks.
# My day lies this model down under a fitted duvet (myday_bunny_lying.json): keep the head, body and feet this size.
FUR = 0xfffbf7      # warm snowy white
CREAM = 0xffe3cc    # tummy: warm enough to read against the white
MUZ = 0xffeddd      # muzzle: a breath of the same
PINK = 0xffa0bf     # inner ears, pads
NOSE = 0xff7aa8

c = Clay('bunny', base=FUR)

HY = 1.58           # head centre height
EY = HY + 0.44      # ear root height

# ---------- ears: soft blades, narrow at the root, full in the middle; the right one folds over at two thirds ----------
EARL = Leaf([(0.22, EY - 0.1, -0.05), (0.29, EY + 0.28, -0.09), (0.37, EY + 0.62, -0.09), (0.43, EY + 0.92, -0.03), (0.45, EY + 1.04, 0.01)],
            [0.10, 0.165, 0.2, 0.16, 0.11], [0.095, 0.088, 0.08, 0.072, 0.066], face=(0.28, 0, 1), dish=0.035)
EARR = Leaf([(0.22, EY - 0.1, -0.05), (0.30, EY + 0.26, -0.10), (0.40, EY + 0.56, -0.07), (0.545, EY + 0.70, 0.09), (0.70, EY + 0.53, 0.2), (0.77, EY + 0.28, 0.21)],
            [0.10, 0.165, 0.2, 0.2, 0.17, 0.09], [0.095, 0.088, 0.08, 0.074, 0.068, 0.06],
            face=[(0.2, 0, 1), (0.2, 0, 1), (0.15, -0.35, 1), (-0.45, -1, 0.35), (-0.7, -0.45, -0.75), (-0.65, -0.2, -0.85)], dish=0.035)
EL = mirrored(EARL)     # (the upright ear is on the left, x < 0)

# ---------- head ----------
SKULL = U(0.22, ell((0, HY + 0.02, 0), (0.71, 0.585, 0.58)), both(ell((0.32, HY - 0.2, 0.03), (0.405, 0.345, 0.37))))
MUZZLE = ell((0, HY - 0.185, 0.42), (0.25, 0.165, 0.2))
NOSEB = U(0.04, ell((0, HY - 0.05, 0.6), (0.082, 0.045, 0.055)), ell((0, HY - 0.08, 0.605), (0.04, 0.04, 0.048)))
HEAD = U(0.035, U(0.1, SKULL, MUZZLE, EL, EARR), NOSEB)

def ear_weights(P):
    out, tot = {}, np.zeros(len(P))
    for leaf, side, n in ((EARL, -1, 'L'), (EARR, 1, 'R')):
        t = leaf.local(P * arr([side, 1, 1]))[2]
        on = step(0.0, 0.1, P[:, 0] * side) * step(EY - 0.02, EY + 0.22, P[:, 1])
        k = step(0.38, 0.62, t)
        out[f'ear.{n}.1'], out[f'ear.{n}.2'] = on * (1 - k), on * k
        tot += on
    out['head'] = 1 - tot
    return out

inner = lambda leaf: every(leaf.inner(0.62, 0.13, 0.9, 0.5), off(SKULL, 0.045))
L_IN, R_IN = inner(EARL), inner(EARR)
c.part('head', HEAD, bones=ear_weights, voxel=0.034, tris=3950, paints=[
    (PINK, lambda P, N: L_IN(P * arr([-1, 1, 1]), N * arr([-1, 1, 1])), 0.05),
    (PINK, R_IN, 0.05),
    (MUZ, disc((0, HY - 0.19), (0.255, 0.165), zmin=0.3)),
    (NOSE, solid(lambda P: NOSEB(P) - 0.004), 0.025),
], keep=(lambda P: P[:, 1] > EY + 0.02, 2050))
# ---------- body: a small soft pear ----------
BODY = U(0.28, ell((0, 0.555, 0.0), (0.47, 0.385, 0.43)), ell((0, 0.87, 0), (0.33, 0.3, 0.3)))
c.part('body', BODY, bones='body', voxel=0.045, tris=1000, paints=[(CREAM, disc((0, 0.56), (0.3, 0.31)))], ao=[(HEAD, 0.16, 0.3)])

# ---------- arms: hanging relaxed, a small mitten paw with a pink pad ----------
# (My day dips the paws in a basin and Story puts an apple in them, both by turning these bones: an arm that hangs much
# closer to the body, or reaches further forward, lands them somewhere else)
SH, ELB, WR = (0.36, 0.92, 0.03), (0.56, 0.72, 0.035), (0.69, 0.525, 0.06)
PAW = Frame((0.725, 0.47, 0.07), arr(WR) - arr(ELB), (0.1, 0.1, 1))
c.part('arm', U(0.06, tube([SH, ELB, WR], [0.12, 0.108, 0.1]), PAW.f(paw3(0.125, 0.13, 0.115, 0.054, 0.045))), bones='arm.R', mirror=True,
       voxel=0.026, tris=560, paints=pads3(PAW, PINK, 0.125, 0.13, 0.028, (0.07, 0.055)))

# ---------- feet: long, big bunny feet with a soft haunch ----------
FOOT = Frame((0.275, 0.0, 0.17), (0, 1, 0), (0.08, 0, 1))
LEG = floor_flat(U(0.12, ell((0.255, 0.31, -0.01), (0.19, 0.2, 0.22)), FOOT.f(foot3(0.195, 0.125, 0.39, 0.078))))
c.part('leg', LEG, bones='leg.R', mirror=True, voxel=0.032, tris=640, ao=[(BODY, 0.1, 0.1)],
       paints=[(PINK, FOOT.p(disc((x, y), (0.037, 0.035))), 0.026) for x, y in ((-0.112, 0.09), (0, 0.095), (0.112, 0.09))])

# ---------- tail: a fluffy pom ----------
POM = [ell((0, 0.5, -0.6), (0.17,) * 3)] + [ell((0.13 * math.cos(a), 0.5 + 0.13 * math.sin(a), z), (0.1,) * 3)
       for z, k in ((-0.6, 0), (-0.69, 0.5)) for a in [(i + k) * math.pi / 3 for i in range(6)]] + [ell((0, 0.5, -0.74), (0.1,) * 3)]
c.part('tail', U(0.05, *POM), bones='tail.1', voxel=0.035, tris=520)

# ---------- rig ----------
c.bone('body', (0, 0.25, 0), (0, 1.05, 0))
# head bone origin sits so the share game's bow (head-local (0.32, 0.5, 0.35)) lands by the right ear root
c.bone('head', (0, 1.55, 0), (0, 2.3, 0), parent='body')
for leaf, s, n in ((EARL, -1, 'L'), (EARR, 1, 'R')):
    C = leaf.C * arr([s, 1, 1])
    k = len(C) - 1
    c.chain('ear.' + n, [(s * 0.23, EY - 0.04, -0.04), tuple(C[k // 2]), tuple(C[k])], 'head')
c.arm_bone(SH, PAW.at((0, 0.02, 0)), yaw=4)
for s, n in ((-1, 'L'), (1, 'R')):
    c.bone('leg.' + n, (s * 0.25, 0.34, 0.0), (s * 0.26, 0.06, 0.5), parent='body')
c.bone('tail.1', (0, 0.5, -0.5), (0, 0.55, -0.82), parent='body')

FR = 0.66
c.fit_face(HEAD, HY - 0.02, FR, lift=0.015, eyeSize=1.2)
PALM = PAW.at((0, 0, 0.115))
cl, cr = EARL.C[28] * arr([-1, 1, 1]), EARR.C[20]
for k, p in dict(nose=(0, HY - 0.06), eyeL=(-0.36 * FR, HY - 0.02 + 0.12 * FR), eyeR=(0.36 * FR, HY - 0.02 + 0.12 * FR),
                 mouth=(0, HY - 0.02 - 0.3 * FR), tummy=(0, 0.56), handL=(-PALM[0],) + PALM[1:], handR=PALM,
                 footL=(-0.27, 0.12), footR=(0.27, 0.12),
                 earL=(cl[0], cl[1], cl[2] + 0.08), earR=(cr[0], cr[1], cr[2] + 0.08)).items():
    c.anchor(k, tuple(float(v) for v in p), 'head' if p[1] > 1.1 else 'body')
c.extras['outline'] = 0.032     # white fur on pale backgrounds needs a slightly bolder ink line
c.build()
