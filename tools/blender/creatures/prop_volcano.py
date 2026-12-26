import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from dinokit import *

# The sleepy volcano (lessons/volcano*.js): a round, chubby hill about 3 wide and 2.5 tall with a face, stubby arms, a
# mossy skirt and a curl of lava for hair. His stone is painted here in his CALM colours; the game warms every shade
# of PINK toward a grumpy red (volcano-model.js, by proportion, so bands and pebbles are PINK times a number).
#   skin: body, rim, pebbles, arms, skirt      layer 'lava': the pool, the drips over the rim and the hair curl
PINK = 0xeeaaac
MOSS, MOSS_D, MOSS_L = 0x7fbd63, 0x5f9f55, 0xa2d47c

def shade(k):
    from lib import srgb_to_lin
    out = 0
    for sh in (16, 8, 0):
        v = min(1, srgb_to_lin((PINK >> sh) & 255) * k)
        v = 12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055
        out |= int(round(v * 255)) << sh
    return out
BAND, STONE, INSIDE = shade(0.8), shade(0.66), shade(0.42)

c = Dino('prop_volcano', base=PINK)
c.extras['outline'] = 0.026

# ---------- the hill ----------
HILL = U(0.5, ell((0, 0.55, 0), (1.55, 1.02, 1.4)), ell((0, 1.32, 0), (1.3, 1.0, 1.18)), ell((0, 2.02, -0.02), (0.84, 0.52, 0.78)))
TOP = 2.47
RIM = U(0.07, *[ell((math.sin(a) * 0.5, TOP - 0.03 + 0.03 * math.sin(i * 2.4), math.cos(a) * 0.47 - 0.02), (0.2 + 0.03 * math.sin(i * 1.7), 0.15, 0.18), (0, math.degrees(a), 0))
                for i, a in enumerate(2 * math.pi * k / 9 + 0.2 for k in range(9))])
MOUTH = ell((0, TOP + 0.16, -0.02), (0.44, 0.34, 0.41))
def lean(P):      # the top third nods with the head, the foot stays put
    w = step(0.45, 1.1, P[:, 1])
    return {'head': w, 'body': 1 - w}
wave = lambda P, y, a, n, ph: P[:, 1] - y - a * np.sin(np.arctan2(P[:, 0], P[:, 2]) * n + ph)
band = lambda y, h, a, n, ph: (lambda P, N: np.abs(wave(P, y, a, n, ph)) - h * (0.75 + 0.25 * np.sin(np.arctan2(P[:, 0], P[:, 2]) * 3 + ph)))
c.part('hill', sub(0.06, HILL, MOUTH), bones=lean, voxel=0.055, tris=4600, paints=[
    (BAND, band(0.68, 0.075, 0.05, 5, 0.6)), (BAND, band(2.12, 0.05, 0.03, 4, 2.0)), (INSIDE, solid(ell((0, TOP + 0.16, -0.02), (0.46, 0.36, 0.43))))])
c.part('rim', sub(0.03, RIM, MOUTH), bones='head', voxel=0.034, tris=1100, base=BAND)
# pebbles half sunk in his sides and back
peb = []
for a, y, r in ((62, 1.62, 0.13), (78, 1.38, 0.09), (-70, 1.5, 0.11), (-58, 1.78, 0.075), (150, 1.2, 0.16), (-140, 1.6, 0.14), (105, 0.95, 0.13), (-112, 1.0, 0.15), (178, 1.85, 0.11)):
    d = arr((math.sin(math.radians(a)), 0, math.cos(math.radians(a))))
    p = march(HILL, d * 3 + arr((0, y, 0)), -d)
    peb.append(ell(p, (r, r * 0.8, r * 0.62), (0, a, 0)))
c.part('pebbles', U(0, *peb), bones=lean, voxel=0.03, tris=620, base=STONE)

# ---------- stubby arms, the paws resting on his tummy ----------
SH, HD = (1.2, 1.02, 0.55), (0.86, 0.72, 1.27)
MID = (1.3, 0.8, 0.98)
c.part('arm', U(0.07, tube([SH, MID, HD], [0.2, 0.2, 0.19]), ell(arr(HD) + (-0.05, 0.02, 0.02), (0.22, 0.19, 0.19)),
                ell(arr(HD) + (-0.2, 0.1, 0.05), (0.075, 0.075, 0.075)), ell(arr(HD) + (-0.235, -0.01, 0.055), (0.08, 0.075, 0.075)), ell(arr(HD) + (-0.2, -0.11, 0.05), (0.075, 0.07, 0.075))),
       bones='arm.R', mirror=True, voxel=0.034, tris=760)

# ---------- the mossy skirt: a ring of plump cushions round his foot ----------
cush, tops = [], []
N = 12
for i in range(N):
    a = 2 * math.pi * i / N + 0.21
    k = 0.92 + 0.3 * math.sin(i * 2.7) * math.sin(i * 1.3 + 1)
    front = 1 - 0.22 * max(0, math.cos(a)) ** 3           # lower in front, under his paws
    x, z = math.sin(a) * 1.5, math.cos(a) * 1.33
    cush.append(ell((x, 0.1, z), (0.52 * k, 0.4 * k * front, 0.42 * k), (0, math.degrees(a), 0)))
    tops.append((arr((x * 1.04, 0.1 + 0.36 * k * front, z * 1.04)), 0.2 * k))
SKIRT = U(0.13, *cush)
c.part('skirt', floor_flat(SKIRT, y=0.0, k=0.03), bones='foot', voxel=0.05, tris=1700, base=MOSS, ao=[(HILL, 0.16, 0.25)], paints=[
    (MOSS_D, lambda P, N: P[:, 1] - 0.1 - 0.035 * np.sin(np.arctan2(P[:, 0], P[:, 2]) * 19)), (MOSS_L, spots(*tops[::2]))])

# ---------- lava: a pool in the crater, drips over the rim (his fringe), a flame-shaped curl of hair ----------
RED, ORANGE, GOLD = 0xff6a3a, 0xff9340, 0xffc95a
POOL = ell((0, TOP - 0.02, -0.02), (0.47, 0.13, 0.44))
# icing: a coat over the rim whose lower edge hangs down in round drips, long and short
DRIP = [(-28, 0.36, 15), (3, 0.2, 12), (34, 0.44, 15), (72, 0.18, 12), (105, 0.36, 15), (150, 0.4, 16), (-168, 0.2, 14), (-130, 0.38, 16), (-88, 0.26, 13), (-60, 0.12, 10)]
SOLID = U(0.05, HILL, RIM)
def edge(P):
    a = np.degrees(np.arctan2(P[:, 0], P[:, 2]))
    y = np.full(len(P), TOP - 0.17)
    for a0, l, w in DRIP:
        t = np.abs((a - a0 + 180) % 360 - 180) / w
        y = np.minimum(y, TOP - 0.17 - l * np.sqrt(np.clip(1 - t ** 2, 0, 1)) + 0.03 * np.clip(1 - np.abs(t - 1.25) / 0.3, 0, 1))
    return y - P[:, 1]
def ICING(P):
    d, e = SOLID(P) - 0.05, edge(P) * 0.7
    k = 0.07
    h = np.maximum(k - np.abs(d - e), 0) / k
    return np.maximum(np.maximum(d, e) + h * h * k * 0.25, -(SOLID(P) + 0.06))
drips = [POOL, sub(0.05, ICING, ell((0, TOP + 0.18, -0.02), (0.4, 0.34, 0.37)))]
CURL = [(0.0, TOP - 0.08, -0.03), (-0.1, TOP + 0.2, -0.03), (-0.06, TOP + 0.47, 0.0), (0.14, TOP + 0.66, 0.04), (0.35, TOP + 0.62, 0.08)]
SIDE1 = [(-0.12, TOP - 0.06, -0.02), (-0.3, TOP + 0.17, 0.0), (-0.36, TOP + 0.36, 0.02), (-0.28, TOP + 0.47, 0.03)]
SIDE2 = [(0.12, TOP - 0.06, 0.0), (0.27, TOP + 0.13, 0.04), (0.42, TOP + 0.24, 0.06), (0.53, TOP + 0.21, 0.08)]
HAIR = U(0.1, tube(CURL, [0.24, 0.25, 0.2, 0.125, 0.045]), tube(SIDE1, [0.15, 0.13, 0.085, 0.03]), tube(SIDE2, [0.14, 0.115, 0.075, 0.03]))
c.layer_part('lava', 'pool', U(0.05, *drips), 'head', RED, voxel=0.032, tris=2200)
hot = lambda P, N: HAIR(P) + 0.075
c.layer_part('lava', 'hair', HAIR, chain_weights(CURL, ['tuft.1', 'tuft.2']), RED, voxel=0.03, tris=1700, paints=[
    (ORANGE, lambda P, N: TOP + 0.24 + 0.05 * np.sin(P[:, 0] * 14) - P[:, 1]),
    (GOLD, lambda P, N: TOP + 0.45 + 0.04 * np.sin(P[:, 0] * 13 + 1) - P[:, 1])])

# ---------- rig ----------
c.bone('foot', (0, 0.02, 0), (0, 0.3, 0))
c.bone('body', (0, 0.1, 0), (0, 0.85, 0))
c.bone('head', (0, 0.85, 0), (0, TOP, 0), parent='body')
c.bone('tuft.1', CURL[0], CURL[2], parent='head')
c.bone('tuft.2', CURL[2], CURL[4], parent='tuft.1')
c.arm_bone(SH, HD, yaw=35)

c.fit_face(HILL, 1.42, 1.0, lift=0.004, eyeSize=1.22, eyeX=0.42, eyeY=0.1, browY=0.27, cheekColor=0xf0788a)
for k, p in dict(mouth=(0, 1.12), crater=(0, TOP + 0.05, 0), top=(0.1, TOP + 0.7, 0), handL=(-HD[0], HD[1], HD[2] + 0.2), handR=(HD[0], HD[1], HD[2] + 0.2)).items():
    c.anchor(k, p, 'head' if p[1] > 0.85 else 'body')
c.build()
