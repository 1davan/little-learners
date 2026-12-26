import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from snowkit import *

# Polar bear: tall and sloping where the brown bear is round. A small flat-topped head on a long thick neck, a long
# straight muzzle with a big black nose, little ears set low and wide, heavy shoulders, big furry paws.
# Creamy white, with blue-violet baked into everything that faces down so it reads against snow.
FUR = 0xfff9f0
MUZ = 0xffffff
INNER = 0xcdbfe6      # lilac inner ear
PAD = 0x7d7396        # slate pads
NOSE = 0x3b3350

c = Snow('polarbear', base=FUR)
low = under(1.0, (0.5, 0.55, 0.92), top=0.45, low=-0.6)
c.shade = lambda P, N: low(P, N) * (1 - 0.45 * (step(1.0, 0.1, P[:, 1]) * (P[:, 2] < 9))[:, None] * (1 - arr(VIOLET)))
HY, R = 1.93, 0.54

# ---------- head ----------
SKULL = U(0.2, ell((0, HY + 0.02, -0.04), (0.55, 0.44, 0.53)), both(ell((0.24, HY - 0.15, 0.04), (0.33, 0.27, 0.34))))
MUZZLE = U(0.1, tube([(0, HY - 0.15, 0.3), (0, HY - 0.165, 0.56), (0, HY - 0.18, 0.73)], [0.235, 0.215, 0.19], 12), ell((0, HY - 0.2, 0.7), (0.225, 0.165, 0.18)))
EAR = U(0.05, ell((0.46, HY + 0.34, -0.12), (0.165, 0.165, 0.1), (0, 0, -32)), cone((0.36, HY + 0.22, -0.12), (0.43, HY + 0.3, -0.12), 0.1))
DISH = ell((0.47, HY + 0.35, -0.01), (0.115, 0.115, 0.06), (0, 0, -32))
HEAD = U(0.09, SKULL, MUZZLE, both(sub(0.06, EAR, DISH)))
ear = lambda P: step(0.02, 0.18, P[:, 1] - HY - 0.2) * step(0.27, 0.38, np.abs(P[:, 0])) * step(0.12, 0.02, P[:, 2])
c.part('head', HEAD, bones=lambda P: {'ear.L.1': ear(P) * (P[:, 0] < 0), 'ear.R.1': ear(P) * (P[:, 0] > 0), 'head': 1 - ear(P)}, voxel=0.034, tris=3100, paints=[
    (MUZ, solid(lambda P: MUZZLE(P) - 0.012)), (INNER, every(both_p(disc((0.475, HY + 0.35), (0.1, 0.1), -32, zmin=-0.16)), off(SKULL, 0.04)), 0.03)])
c.part('nose', U(0.05, ell((0, HY - 0.075, 0.9), (0.115, 0.07, 0.065)), ell((0, HY - 0.12, 0.905), (0.055, 0.055, 0.055))), bones='head', voxel=0.022, tris=320, base=NOSE)

# ---------- body and neck: one long slope ----------
BODY = U(0.34, ell((0, 0.68, -0.01), (0.56, 0.45, 0.49)), ell((0, 1.08, 0), (0.43, 0.36, 0.38)), cone((0, 1.2, 0.0), (0, 1.7, 0.0), 0.335, 0.27))
nk = lambda P: step(1.25, 1.68, P[:, 1])
c.part('body', BODY, bones=lambda P: {'body': 1 - nk(P), 'head': nk(P)}, voxel=0.045, tris=1700, ao=[(HEAD, 0.24, 0.45)])

# ---------- arms: thick, big paws ----------
SH, EL, WR = (0.46, 1.14, 0.03), (0.68, 0.87, 0.08), (0.79, 0.62, 0.17)
PAW = Frame((0.82, 0.55, 0.2), arr(WR) - arr(EL), (0.1, 0.1, 1))
c.part('arm', U(0.08, tube([SH, EL, WR], [0.175, 0.16, 0.15]), PAW.f(paw3(0.175, 0.16, 0.14, 0.07))), bones='arm.R', mirror=True, voxel=0.032, tris=700,
       paints=pads3(PAW, PAD, 0.175, 0.16, 0.036, (0.095, 0.07)))

# ---------- legs ----------
FOOT = Frame((0.33, 0.0, 0.18), (0, 1, 0), (0.16, 0, 1))
c.part('leg', floor_flat(U(0.1, cone((0.29, 0.48, 0.02), (0.31, 0.18, 0.08), 0.225, 0.2), FOOT.f(foot3(0.22, 0.135, 0.27, 0.088)))), bones='leg.R', mirror=True,
       voxel=0.034, tris=840, ao=[(BODY, 0.12, 0.2)], paints=[(PAD, FOOT.p(disc((x, y), (0.038, 0.034))), 0.026) for x, y in ((-0.127, 0.095), (0, 0.1), (0.127, 0.095))])
c.part('tail', ell((0, 0.6, -0.52), (0.12, 0.14, 0.13)), bones='tail.1', voxel=0.036, tris=220)

# ---------- rig ----------
c.bone('body', (0, 0.3, 0), (0, 1.2, 0))
c.bone('head', (0, 1.48, 0), (0, 2.4, 0), parent='body')
c.arm_bone(SH, PAW.at((0, 0.02, 0)))
for s, n in ((-1, 'L'), (1, 'R')):
    c.chain('ear.' + n, [(s * 0.4, HY + 0.24, -0.12), (s * 0.5, HY + 0.44, -0.12)], 'head')
    c.bone('leg.' + n, (s * 0.31, 0.46, 0.04), (s * 0.34, 0.08, 0.2), parent='body')
c.bone('tail.1', (0, 0.6, -0.44), (0, 0.56, -0.7), parent='body')
c.fit_face(HEAD, HY, R, lift=0.012, eyeSize=1.36, eyeX=0.4, eyeY=0.13, mouthY=-0.055)
PALM = PAW.at((0, 0, 0.14))
c.neck_y = 1.4
c.spots({'nose': (0, HY - 0.08), 'eye*': (0.4 * R, HY + 0.13 * R), 'mouth': (0, HY - 0.23), 'tummy': (0, 0.72), 'hand*': PALM, 'foot*': (0.35, 0.1),
         'ear*': (0.47, HY + 0.35), 'head': (0, HY + 0.38), 'cheek': (-0.58 * R, HY - 0.12 * R)})
c.anchor('armL', (-0.68, 0.87), 'arm.L'); c.anchor('legL', (-0.31, 0.28), 'leg.L')
c.extras['height'] = 2.45
c.build()
