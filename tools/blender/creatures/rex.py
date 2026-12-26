import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from dinokit import *

# Rex: a small friendly tyrannosaur. A great big head with a wide soft snout and a crest of soft bumps, arms far too short for
# it, drumstick legs and a chunky tail that swings round to one side, so the front view shows it too.
SKIN = 0xf2845c     # warm coral
DEEP = 0xd9603f     # stripes, back bumps
CREAM = 0xffe6bd    # jaw, tummy
CLAW = 0xfff4dc
BLUSH = 0xffb08c     # cheeks (painted: the code ones would fold over the root of the snout)
NOSTRIL = 0xa84a38

c = Dino('rex', base=SKIN)
HY = 1.72
R = 0.62

# ---------- head ----------
SKULL = U(0.2, ell((0, HY + 0.08, 0.0), (0.6, 0.5, 0.56)), both(ell((0.3, HY - 0.14, 0.05), (0.36, 0.33, 0.38))))
SNOUT = U(0.14, ell((0, HY - 0.15, 0.48), (0.46, 0.28, 0.44)), ell((0, HY - 0.29, 0.45), (0.45, 0.26, 0.42)))
NOSE = both(ell((0.155, HY + 0.035, 0.78), (0.075, 0.05, 0.07)))
HEAD = U(0.09, SKULL, SNOUT, NOSE)
JAW = lambda P, N: P[:, 1] - (HY - 0.17 - 0.1 * step(0.55, 0.1, P[:, 2]) - 0.35 * np.maximum(0, 0.12 - P[:, 2]))
c.part('head', HEAD, bones='head', voxel=0.036, tris=2700, paints=[
    (CREAM, JAW),
    (BLUSH, both_p(disc((0.485, HY - 0.01), (0.078, 0.052), -8, zmin=0.0)), 0.03),
    (NOSTRIL, both_p(spot((0.152, HY + 0.045, 0.845), (0.036, 0.028, 0.05))), 0.02),
])

# ---------- body and tail: one skin ----------
TAIL = [(0, 0.72, -0.12), (0.02, 0.52, -0.55), (0.14, 0.33, -0.92), (0.4, 0.27, -1.2), (0.72, 0.4, -1.32)]
TORSO = U(0.26, ell((0, 0.72, 0), (0.47, 0.42, 0.43)), ell((0, 1.1, 0.02), (0.37, 0.36, 0.34)))
TAILF = tube(TAIL, [0.4, 0.33, 0.23, 0.15, 0.06])
BODY = U(0.16, TORSO, TAILF)
KN = [0.2, 0.46, 0.72, 1.0]
bend = split((TAIL, ['tail.1', 'tail.2', 'tail.3'], KN, (0.2, 0.42)))
cur, _ = catmull(TAIL, 100)
def saddles(P, N):       # tiger wedges: broad on the spine, running out to a point half way down each side
    t, d = along(TAIL)(P)
    c0 = cur[np.clip((t * 100).astype(int), 0, 100)]
    side = np.clip((c0[:, 1] + 0.05 - P[:, 1]) / np.maximum(TAILR(t), 0.03) + 1, 0, 9) / 1.15      # 0 on top of the tail, 1 near its middle
    w = 0.04 * (1 - side)
    out = np.full(len(P), 1.0)
    for k in (0.4, 0.53, 0.66, 0.79):
        out = np.minimum(out, np.abs(t - k) - w)
    return np.where(t > 0.3, out * 1.6, 1.0)
TAILR = lambda t: soft_lerp([0.4, 0.33, 0.23, 0.15, 0.06], t * 4)
c.part('body', BODY, bones=bend, voxel=0.045, tris=1900, ao=[(HEAD, 0.2, 0.4)], paints=[
    (DEEP, saddles, 0.05),
    (CREAM, disc((0, 0.76), (0.335, 0.42), zmin=0.1)),
])

# ---------- a row of soft bumps down the back ----------
bumps = []
hb = []
for y, z, r in ((9, 0.12, 0.075), (9, -0.12, 0.09), (9, -0.35, 0.095), (HY + 0.1, 0, 0.09)):
    p = march(HEAD, (0, 3.2, z), (0, -1, 0)) if y == 9 else march(HEAD, (0, y, -2), (0, 0, 1))
    hb.append((p, r))
c.part('crest', U(0, *[ell(p, (r * 0.7, r * 1.15, r * 1.15)) for p, r in hb]), bones='head', voxel=0.026, tris=300, base=DEEP)
for y in (1.12, 0.93):
    p = march(BODY, (0, y, -2.5), (0, 0, 1)); bumps.append((p, 0.085))
for t, r in ((0.3, 0.085), (0.45, 0.08), (0.6, 0.07), (0.74, 0.058), (0.87, 0.045)):
    q = cur[int(t * 100)]
    p = march(BODY, q + arr((0, 1.2, -0.25)), (0, -1, 0.21)); bumps.append((p, r))
c.part('bumps', U(0, *[ell(p, (r * 0.7, r * 1.15, r * 1.15)) for p, r in bumps]), bones=bend, voxel=0.026, tris=460, base=DEEP)

# ---------- arms: tiny, two fingers ----------
SH, EL, WR = (0.3, 1.1, 0.24), (0.42, 0.99, 0.33), (0.415, 0.94, 0.44)
H = arr(WR)
hand = U(0.03, ell(H + (0, 0, 0.02), (0.078, 0.072, 0.085)), ell(H + (-0.042, 0.012, 0.1), (0.04, 0.04, 0.062)), ell(H + (0.042, 0.012, 0.1), (0.04, 0.04, 0.062)))
tips = U(0, ell(H + (-0.042, 0.012, 0.158), (0.034, 0.034, 0.03)), ell(H + (0.042, 0.012, 0.158), (0.034, 0.034, 0.03)))
c.part('arm', U(0.05, tube([SH, EL, WR], [0.105, 0.085, 0.068], 14), hand, tips), bones='arm.R', mirror=True, voxel=0.022, tris=440, paints=[(CLAW, solid(lambda P: tips(P) - 0.004), 0.02)])

# ---------- legs: drumsticks on three-toed feet ----------
THIGH = ell((0.36, 0.56, 0.0), (0.225, 0.3, 0.29), (12, 0, 0))
SHIN = cone((0.37, 0.4, -0.02), (0.36, 0.13, 0.04), 0.16, 0.145)
FR = Frame((0.36, 0.0, 0.12), (0, 1, 0), (0.18, 0, 1))
FOOT = FR.f(foot3(w=0.2, h=0.115, l=0.25, toe=0.088))
CL = FR.f(U(0, *[ell((x, 0.07, z), (0.05, 0.05, 0.062)) for x, z in ((-0.115, 0.29), (0, 0.335), (0.115, 0.29))]))
c.part('leg', floor_flat(U(0.02, U(0.09, THIGH, SHIN, FOOT), CL), y=0.002, k=0.09), bones='leg.R', mirror=True, voxel=0.032, tris=700, ao=[(BODY, 0.1, 0.12)],
       paints=[(CLAW, solid(lambda P: CL(P) - 0.004), 0.045)])

# ---------- rig ----------
c.bone('body', (0, 0.3, 0), (0, 1.2, 0))
c.bone('head', (0, 1.32, -0.02), (0, 2.4, -0.02), parent='body')
c.arm_bone(SH, tuple(H + (0, 0, 0.08)), yaw=35)
pts = [tuple(cur[int(k * 100)]) for k in KN]
c.chain('tail', pts, 'body')
for s, n in ((-1, 'L'), (1, 'R')):
    c.bone('leg.' + n, (s * 0.35, 0.6, 0.0), (s * 0.36, 0.08, 0.1), parent='body')

c.fit_face(HEAD, HY + 0.05, R, lift=0.012, eyeSize=1.25, eyeX=0.44, eyeY=0.31, mouthY=-0.12, browY=0.25, cheeks=0)
for k, p in dict(nose=(0, HY + 0.02, 0.9), eyeL=(-0.27, HY + 0.24), eyeR=(0.27, HY + 0.24), mouth=(0, HY - 0.24), tummy=(0, 0.76),
                 handL=(-0.415, 0.94, 0.54), handR=(0.415, 0.94, 0.54), footL=(-0.4, 0.1), footR=(0.4, 0.1), tail=(0.45, 0.4, -1.2), top=(0, HY + 0.58, 0.0)).items():
    c.anchor(k, p, 'head' if p[1] > 1.25 else 'body')
c.build()
