import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from clay import *

# Hedgehog: a round cream tummy-and-face wrapped in a coat of fat, soft, two-tone spikes that lean back in rows. The
# coat is its own shell, so its edge round the face is a clean inked line, and the spikes are few and big enough to
# read one by one. One ball = one bone: the whole hedgehog turns. Little arms hang at the sides and lift freely.
SPINE = 0x8f5c3c
SPINE_TIP = 0xbd8a60
CREAM = 0xffe6c8
TAN = 0xf0c49a
PINK = 0xffa9b8
NOSE = 0x4a2f3e

c = Clay('hedgehog', base=CREAM)

# ---------- cream body: a round tummy and a face that comes forward to a pointed snout ----------
HY = 0.84
FACE = U(0.2, ell((0, 0.5, 0.08), (0.56, 0.39, 0.5)), ell((0, HY - 0.05, 0.36), (0.52, 0.41, 0.43)), both(ell((0.28, 0.65, 0.4), (0.22, 0.17, 0.2))))
NZ = (0, 0.862, 0.9)
NOSEB = ell(NZ, (0.088, 0.07, 0.07))
BODY = U(0.03, U(0.09, FACE, tube([(0, 0.8, 0.66), (0, 0.835, 0.83)], [0.15, 0.085], 1)), NOSEB)
c.part('body', BODY, bones='body', voxel=0.038, tris=1900, paints=[(NOSE, solid(lambda P: NOSEB(P) - 0.004), 0.025)])

# ---------- the coat: a dome open at the front, with rows of spikes ----------
MC, MR = arr([0, 0.83, -0.14]), arr([0.76, 0.69, 0.79])
DOME = ell(tuple(MC), tuple(MR))
def surf(a, b):
    """a: angle from the front in degrees, b: angle round the front-back axis (0 = right side, 90 = top)"""
    a, b = math.radians(a), math.radians(b)
    u = arr([math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a)])
    n = u / MR
    return u * MR + MC, n / np.linalg.norm(n)
SPIKES = []
ROWS = [(44, 4, (52, 128), 0.24), (66, 7, (6, 174), 0.36), (90, 8, (-16, 196), 0.42), (113, 9, (-24, 204), 0.44), (135, 7, (-22, 202), 0.42), (157, 4, (-10, 190), 0.38)]
for a, n, (b0, b1), L in ROWS:
    for i in range(n):
        p, nn = surf(a, b0 + (b1 - b0) * i / (n - 1))
        lean = arr([0, 0.12, -1.0])
        lean = lean - nn * (lean @ nn)
        d = nn + lean * 0.95
        SPIKES.append((p - nn * 0.06, p - nn * 0.06 + d / np.linalg.norm(d) * (L + 0.06)))
CONES = [tube([a, a + (b - a) * 0.45, b], [0.2, 0.135, 0.045], 5) for a, b in SPIKES]
def spikes(P):
    d = np.full(len(P), 9.0)
    for f in CONES:
        d = np.minimum(d, f(P))
    return d
def hem(P):          # the coat stops above the feet, and is open round the face
    return 0.23 + 0.22 * np.clip(P[:, 2], -0.4, 0.5) - P[:, 1]
COAT = sub(0.05, U(0.06, DOME, spikes), lambda P: -hem(P))
A, B = arr([s[0] for s in SPIKES]), arr([s[1] for s in SPIKES])
def tips(P, N):      # the outer part of every spike, cut square across it
    best, t = np.full(len(P), 9.0), np.zeros(len(P))
    for f, a, b in zip(CONES, A, B):
        d = f(P); m = d < best
        best[m] = d[m]
        t[m] = ((P[m] - a) @ (b - a)) / ((b - a) @ (b - a))
    return np.maximum((0.68 - t) * 0.35, best - 0.03)
c.part('coat', COAT, bones='body', voxel=0.034, tris=4700, base=SPINE, paints=[(SPINE_TIP, tips)])

# ---------- round ears at the edge of the coat ----------
EAR = Frame((0.435, 1.12, 0.47), (0.4, 1, -0.1), (0.3, 0.1, 1))
c.part('ear', EAR.f(sub(0.05, ell((0, 0, 0), (0.15, 0.15, 0.075)), ell((0, 0, 0.09), (0.1, 0.1, 0.06)))), bones='body', mirror=True,
       voxel=0.026, tris=340, base=TAN, paints=[(PINK, EAR.p(disc((0, 0), (0.09, 0.09))))])

# ---------- arms and feet ----------
SH, ELB, WR = (0.44, 0.60, 0.36), (0.52, 0.47, 0.47), (0.49, 0.37, 0.58)
PAW = Frame((0.475, 0.325, 0.625), (-0.1, -1, 0.75), (0, 0.6, 1))
c.part('arm', U(0.05, tube([SH, ELB, WR], [0.105, 0.09, 0.08]), PAW.f(paw3(0.092, 0.09, 0.08, 0.042, 0.03))), bones='arm.R', mirror=True,
       voxel=0.022, tris=480, base=TAN, paints=[(PINK, PAW.p(disc((0, 0.0), (0.055, 0.046))), 0.035)])
FOOT = Frame((0.27, 0.0, 0.42), (0, 1, 0), (0.18, 0, 1))
c.part('foot', floor_flat(FOOT.f(foot3(0.135, 0.09, 0.19, 0.055, 0.04)), k=0.1), bones='leg.R', mirror=True, voxel=0.024, tris=420, base=TAN,
       paints=[(PINK, FOOT.p(disc((x, y), (0.027, 0.025))), 0.024) for x, y in ((-0.078, 0.062), (0, 0.066), (0.078, 0.062))])
c.part('bfoot', floor_flat(ell((0.42, 0.085, -0.3), (0.14, 0.09, 0.17)), k=0.06), bones='body', mirror=True, voxel=0.035, tris=160, base=TAN)

# ---------- rig ----------
c.bone('body', (0, 0.1, 0), (0, 1.2, 0))
c.arm_bone(SH, PAW.at((0, 0.02, 0)))
for s, n in ((-1, 'L'), (1, 'R')):
    c.bone('leg.' + n, (s * 0.27, 0.22, 0.42), (s * 0.27, 0.06, 0.66), parent='body')

FR = 0.56
c.fit_face(BODY, HY, FR, lift=0.01, bone='body', eyeSize=1.25)
PALM = PAW.at((0, 0, 0.08))
for k, p in dict(nose=(0, NZ[1]), eyeL=(-0.36 * FR, HY + 0.12 * FR), eyeR=(0.36 * FR, HY + 0.12 * FR),
                 mouth=(0, HY - 0.3 * FR), tummy=(0, 0.4), handL=(-PALM[0],) + PALM[1:], handR=PALM,
                 footL=(-0.27, 0.08, 0.62), footR=(0.27, 0.08, 0.62), earL=(-0.43, 1.12, 0.55), earR=(0.43, 1.12, 0.55)).items():
    c.anchor(k, p, 'body')
c.build()
