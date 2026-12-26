import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from snowkit import *

# Seal pup: a plump grey-blue pillow lying on its belly with its head up. Pale muzzle pads with whisker dots, pale
# belly, soft dapples down the back, two front flippers flat on the ice (arm.L / arm.R) and a fan of tail flippers.
# The back half is its own bone (rump), so it can hump along and curl up. Bones: body, rump, tail.1, head.
FUR = 0x92a9d2
PALE = 0xe9eefb
SPOT = 0x6a82b8
FLIP = 0x7f96c4
NOSE = 0x3a3350

c = Snow('seal', base=FUR)
c.shade = under(0.4)
HY, HZ, R = 1.16, 0.36, 0.6

HEAD = U(0.2, ell((0, HY + 0.02, HZ), (0.63, 0.535, 0.56)), both(ell((0.28, HY - 0.17, HZ + 0.06), (0.34, 0.28, 0.34))))
PADS = U(0.03, both(ell((0.125, HY - 0.195, HZ + 0.5), (0.175, 0.13, 0.13))), ell((0, HY - 0.29, HZ + 0.44), (0.13, 0.08, 0.1)))
SK = U(0.045, HEAD, PADS)
dots = [(NOSE, both_p(disc((x, y), (0.0135, 0.0135))), 0.014) for x, y in ((0.12, HY - 0.15), (0.185, HY - 0.185), (0.125, HY - 0.215))]
brow = [(PALE, both_p(disc((0.2, HY + 0.3), (0.055, 0.036), 15)), 0.03)]
c.part('head', SK, bones='head', voxel=0.036, tris=2700, paints=[(PALE, solid(lambda P: PADS(P) - 0.012), 0.03)] + dots + brow)
c.part('nose', U(0.04, ell((0, HY - 0.085, HZ + 0.615), (0.088, 0.05, 0.05)), ell((0, HY - 0.115, HZ + 0.62), (0.04, 0.04, 0.042))), bones='head', voxel=0.02, tris=280, base=NOSE)

# ---------- body: from a full chest back to the tail, flat where it rests ----------
SPINE = [(0, 0.55, 0.3), (0, 0.52, -0.06), (0, 0.37, -0.48), (0, 0.2, -0.86)]
BODY = floor_flat(U(0.2, tube(SPINE, [0.52, 0.61, 0.46, 0.17]), ell((0, 0.72, 0.3), (0.45, 0.42, 0.4))), k=0.3)
rear = lambda P: step(0.02, -0.62, P[:, 2])
SPOTS = arr([(0.12, 0.98, -0.2, 0.1), (-0.2, 0.93, -0.34, 0.085), (0.24, 0.72, -0.52, 0.075), (-0.05, 0.78, -0.6, 0.08), (0.46, 0.72, -0.12, 0.085),
                       (-0.46, 0.7, -0.05, 0.075), (-0.36, 0.55, -0.45, 0.07), (0.42, 0.42, -0.42, 0.06), (0.03, 0.42, -0.8, 0.05), (0.1, 1.05, 0.02, 0.06), (-0.56, 0.42, -0.12, 0.05), (0.56, 0.48, 0.05, 0.05)])
AT = settle(BODY, SPOTS[:, :3], 12)
def dapple(P, N):
    return np.min([np.linalg.norm(P - a, axis=1) - r for a, r in zip(AT, SPOTS[:, 3])], axis=0)
c.part('body', BODY, bones=lambda P: {'body': 1 - rear(P), 'rump': rear(P)}, voxel=0.048, tris=2000, ao=[(HEAD, 0.18, 0.35)], paints=[
    (SPOT, dapple, 0.04), (PALE, Up(0.1, disc((0, 0.5), (0.36, 0.42), zmin=0.2)), 0.06), (PALE, lambda P, N: P[:, 1] - 0.13 - 0.05 * step(-0.1, 0.6, P[:, 2]))])

# ---------- flippers ----------
FF = Leaf([(0.4, 0.36, 0.42), (0.57, 0.18, 0.55), (0.75, 0.08, 0.66), (0.9, 0.055, 0.73)], [0.16, 0.215, 0.215, 0.12], [0.11, 0.07, 0.048, 0.036], face=[(0.5, 0.8, 0.1), (0.4, 1, 0), (0, 1, 0), (0, 1, 0)])
toe = lambda f, dirs: f
def ff(P):
    d = FF(P)
    x, z, t, a, w, h = FF.local(P)
    g = sum(np.exp(-((x / w - u) / 0.13) ** 2) for u in (-0.36, 0.36))
    return d + 0.022 * g * step(0.62, 0.95, t)
c.part('arm', sub(0.03, ff, lambda P: P[:, 1] - 0.012), bones='arm.R', mirror=True, voxel=0.026, tris=640, base=FLIP, ao=[(BODY, 0.08, 0.2)])
def tail(P):
    fs = []
    for s in (-1, 1):
        L = TL if s > 0 else TLm
        d = L(P); x, z, t, a, w, h = L.local(P)
        fs.append(d + 0.02 * sum(np.exp(-((x / w - u) / 0.14) ** 2) for u in (-0.36, 0.36)) * step(0.6, 0.95, t))
    return np.minimum(*fs)
TP = [(0.03, 0.2, -0.82), (0.13, 0.25, -1.0), (0.27, 0.36, -1.18), (0.38, 0.47, -1.27)]
TL = Leaf(TP, [0.09, 0.115, 0.165, 0.1], [0.075, 0.055, 0.045, 0.034], face=(0, 0.75, 0.6))
TLm = Leaf([(-x, y, z) for x, y, z in TP], [0.09, 0.115, 0.165, 0.1], [0.075, 0.055, 0.045, 0.034], face=(0, 0.75, 0.6))
c.part('tail', tail, bones='tail.1', voxel=0.03, tris=640, base=FLIP)

# ---------- rig ----------
c.bone('body', (0, 0.02, 0.1), (0, 0.8, 0.1))
c.bone('rump', (0, 0.36, -0.28), (0, 0.22, -0.88), parent='body')
c.bone('tail.1', (0, 0.21, -0.84), (0, 0.44, -1.24), parent='rump')
c.bone('head', (0, 0.84, 0.3), (0, 1.6, 0.3), parent='body')
for s, n in ((-1, '.L'), (1, '.R')):
    c.bone('arm' + n, (s * 0.4, 0.36, 0.42), (s * 0.88, 0.06, 0.62), parent='body')
c.fit_face(HEAD, HY, R, lift=0.012, eyeSize=1.45, eyeX=0.4, eyeY=0.1, mouthY=-0.055)
# the mouth sits on the muzzle pads, not on the skull behind them
c.neck_y = 0.8
c.spots({'nose': (0, HY - 0.09), 'eye*': (0.4 * R, HY + 0.1 * R), 'mouth': (0, HY - 0.24), 'tummy': (0, 0.45), 'hand*': (0.86, 0.1, 0.68), 'foot*': (0.3, 0.38, -1.2),
         'ear*': (0.6, HY + 0.08, HZ), 'head': (0, HY + 0.46), 'cheek': (-0.58 * R, HY - 0.12 * R)})
c.extras['height'] = 1.75
c.build()
