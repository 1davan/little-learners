"""The building site's machines and bits (engine/scenery.js 'build' worlds). One file, one layer per piece; every piece
stands on y = 0 around its own origin, so scenery.js places the layers separately.
  skin        the sandpit's edging timber: 3.4 long (x), 0.32 tall, rounded, with grain and dark end caps
  mast / foot       tower crane: lattice mast (7.0 tall) and its concrete foot
  top / topmetal / topglass   the part that slews, origin at the mast head: jib to +x (5.4), counter-jib, cab, peak;
                    counterweights and tie bars; cab windows
  hook        trolley, cable and hook, origin at the jib's underside
  cabin / cabintrim / cabinglass   site hut 4.0 x 2.6: ribbed walls (tinted), roof, door, window frames, step, feet
  drum / mixer      cement mixer: the striped drum about its own pivot; frame, wheels, handle, engine box
  barrier     a 2.4 wide striped road barrier on two feet
  cone        a rounded traffic cone with a white collar
  pallet / bricks   a pallet, and the brick pile that sits on it (origin at the floor)
  lamp / lamphead   the tall work light's tripod and pole (6.4), and one lamp head (its face to +z)
  heap        a slumped heap of sand"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from skit import SProp, rounded

YEL, YEL_D, GREY, GREY_D, GREY_L = 0xffc21a, 0xe39a12, 0x9298a6, 0x6d7382, 0xc3c8d2
WOOD, WOOD_D, WOOD_L = 0xc98b52, 0xa86c3a, 0xdba56c
ORANGE, ORANGE_D, WHITE, DARK, GLASS = 0xff7a26, 0xe05c14, 0xfff8ee, 0x4a4658, 0xbfe6ff
p = SProp('prop_site', base=WOOD)


def layer(name, base, edge=None, segs=1, **k):
    p.layer(name, base=base, **k)
    p.layers[name]['segs'] = segs
    if edge:
        p.layers[name]['edge'] = edge


# ---- timber ----
p.layers['skin']['edge'] = 0.5
p.box((0, 0.16, 0), (1.7, 0.16, 0.2), bevel=0.07)
for x in (-1.3, 1.3):
    p.cyl((x, 0.31, 0), 0.05, 0.03, seg=10, bevel=0.01)
p.paint_fn(lambda q, n: abs(math.sin(q.x * 1.3 + 0.4) * 0.05 + 0.2 - q.y) < 0.012 and q.z > 0.1, WOOD_D)
p.paint_fn(lambda q, n: n.y > 0.7 and abs(q.z - 0.05 - 0.03 * math.sin(q.x * 2.1)) < 0.012, WOOD_D)
p.paint_fn(lambda q, n: abs(q.x) > 1.64, WOOD_D)
p.paint_fn(lambda q, n: q.y > 0.325, GREY_D)

# ---- crane ----
M, TOP = 0.34, 7.0
layer('mast', YEL)
for sx in (-1, 1):
    for sz in (-1, 1):
        p.box((sx * M, (0.5 + TOP) / 2, sz * M), (0.085, (TOP - 0.5) / 2, 0.085), bevel=0.03)
step = 0.8
n = 8
for i in range(n + 1):
    y = 0.58 + i * step
    for s in (-1, 1):
        p.box((s * M, y, 0), (0.05, 0.05, M), bevel=0.02)
        p.box((0, y, s * M), (M, 0.05, 0.05), bevel=0.02)
    if i < n:
        ang, half, k = math.degrees(math.atan2(step, 2 * M)), math.hypot(step, 2 * M) / 2, 1 if i % 2 else -1
        for s in (-1, 1):
            p.box((0, y + step / 2, s * M), (half, 0.045, 0.04), rot=(0, 0, k * ang), bevel=0.015)
            p.box((s * M, y + step / 2, 0), (0.04, 0.045, half), rot=(-k * ang, 0, 0), bevel=0.015)
layer('foot', GREY, segs=2)
p.box((0, 0.22, 0), (0.95, 0.22, 0.95), bevel=0.09)
p.box((0, 0.5, 0), (0.55, 0.1, 0.55), bevel=0.05)
p.paint_fn(lambda q, n: q.y > 0.45, GREY_D)

JX0, JX1, JY = -2.2, 5.4, 0.72
layer('top', YEL)
p.cyl((0, 0, 0), 0.52, 0.2, seg=24, bevel=0.05)
p.box((0.05, 0.62, 0), (0.4, 0.45, 0.34), bevel=0.12)
p.box((0.55, 0.5, 0.5), (0.44, 0.46, 0.38), bevel=0.14)                                   # cab
for z in (-0.17, 0.17):
    p.box(((JX1 + 0.3) / 2, JY - 0.17, z), ((JX1 - 0.3) / 2, 0.06, 0.05), bevel=0.025)   # bottom chords
p.box(((JX1 + 0.1) / 2, JY + 0.27, 0), ((JX1 - 0.5) / 2, 0.06, 0.06), bevel=0.03)        # top chord
nb = 11
for k in range(nb):
    x = 0.62 + k * (JX1 - 0.95) / (nb - 1)
    p.box((x, JY + 0.05, 0.085), (0.035, 0.25, 0.035), rot=(20, 0, 36 if k % 2 else -36), bevel=0.012)
    p.box((x, JY + 0.05, -0.085), (0.035, 0.25, 0.035), rot=(-20, 0, 36 if k % 2 else -36), bevel=0.012)
p.box((JX1 - 0.05, JY + 0.02, 0), (0.09, 0.24, 0.22), bevel=0.05)
p.box((JX0 / 2 - 0.1, JY, 0), (-JX0 / 2 + 0.1, 0.13, 0.24), bevel=0.06)
p.cyl((0, 1.0, 0), 0.3, 1.45, r2=0.08, seg=4, rot=(0, 45, 0), bevel=0.04)
p.paint_fn(lambda q, n: q.y < 0.21 and math.hypot(q.x, q.z) < 0.54, YEL_D)
layer('topmetal', GREY, segs=2)
for x in (JX0 + 0.3, JX0 + 0.72):
    p.box((x, JY - 0.42, 0), (0.18, 0.42, 0.32), bevel=0.07)
for tx in (JX1 - 0.5, JX0 + 0.1):
    p.tube([(0, 2.42, 0), (tx, JY + 0.3 if tx > 0 else JY + 0.1, 0)], 0.032, rseg=6)
p.lathe([(0, -0.12), (0.1, -0.07), (0.13, 0), (0.1, 0.07), (0, 0.12)], pos=(0, 2.48, 0), seg=14)
p.paint_fn(lambda q, n: q.y > 2.3 and abs(q.x) < 0.2, 0xff5a3a)
layer('topglass', GLASS)
p.box((0.6, 0.6, 0.875), (0.29, 0.22, 0.02), bevel=0.015)
p.box((0.985, 0.6, 0.5), (0.02, 0.22, 0.25), bevel=0.015)
p.paint_fn(lambda q, n: abs(q.x - 0.62 + (q.y - 0.6) * 0.5) < 0.05 and n.z > 0.5, 0xffffff)
layer('hook', GREY)
p.box((0, 0, 0), (0.26, 0.09, 0.24), bevel=0.04)
p.tube([(-0.05, 0, 0), (-0.05, -2.4, 0)], 0.022, rseg=6)
p.tube([(0.05, 0, 0), (0.05, -2.4, 0)], 0.022, rseg=6)
p.box((0, -2.5, 0), (0.22, 0.2, 0.16), bevel=0.08)
hk = [(0.17 * math.sin(a), -2.95 - 0.17 * (1 - math.cos(a)) + 0.02, 0) for a in [math.pi * (0.05 + 1.35 * k / 12) for k in range(13)]]
p.tube([(0, -2.66, 0), (0, -2.88, 0)] + hk, 0.055, rseg=7)
p.paint_fn(lambda q, n: -2.71 < q.y < -2.29 and (abs(q.x) > 0.09 or abs(q.z) > 0.05 or abs(q.y + 2.5) < 0.19), 0xff5a3a)

# ---- cabin (faces +z) ----
layer('cabin', WHITE, segs=2)
p.box((0, 1.5, 0), (1.95, 1.12, 1.0), bevel=0.1)
for k in range(9):                                                                     # upright ribs on the panels
    x = -1.76 + k * 0.44
    if not (-1.62 < x < -0.5):
        p.box((x, 0.78, 1.0), (0.05, 0.36, 0.035), bevel=0.025)
layer('cabintrim', WHITE, segs=2)
p.prism(rounded([(-2.2, 2.6), (2.2, 2.6), (2.2, 2.78), (0, 3.02), (-2.2, 2.78)], 0.08, n=3, closed=True), -1.22, 1.22, bevel=0.06)
p.box((-1.06, 1.42, 1.02), (0.46, 0.94, 0.05), bevel=0.04)                              # door
p.box((-1.06, 1.42, 1.07), (0.37, 0.85, 0.03), bevel=0.03)
p.lathe([(0, -0.06), (0.05, -0.035), (0.06, 0), (0.05, 0.035), (0, 0.06)], pos=(-0.8, 1.35, 1.13), seg=10)
for sx in (-1, 1):
    p.box((0.75 + sx * 0.78, 1.78, 1.03), (0.07, 0.5, 0.06), bevel=0.03)
    p.box((sx * 1.6, 0.2, 0), (0.2, 0.2, 0.85), bevel=0.05)
for y in (1.31, 2.25):
    p.box((0.75, y, 1.03 + (0.05 if y < 2 else 0)), (0.86, 0.07, 0.06 + (0.05 if y < 2 else 0)), bevel=0.03)
p.box((0.75, 1.78, 1.02), (0.04, 0.45, 0.045), bevel=0.02)
p.box((-1.06, 0.3, 1.35), (0.52, 0.07, 0.24), bevel=0.04)                               # step
p.box((-1.06, 0.12, 1.4), (0.42, 0.12, 0.2), bevel=0.04)
p.paint_fn(lambda q, n: q.y < 0.45, GREY)
p.paint_fn(lambda q, n: q.z > 1.085 and abs(q.x + 1.06) < 0.38 and q.y < 2.4 and q.y > 0.5, 0xffd65a)
p.paint_fn(lambda q, n: q.z > 1.1 and abs(q.x + 0.8) < 0.08 and abs(q.y - 1.35) < 0.08, GREY_D)
p.paint_fn(lambda q, n: q.y > 2.62, 0xf1ede6)
layer('cabinglass', GLASS)
p.box((0.75, 1.78, 1.005), (0.74, 0.45, 0.02), bevel=0.01)
p.paint_fn(lambda q, n: n.z > 0.5 and (abs(q.x - 0.4 + (q.y - 1.78) * 0.6) < 0.07 or abs(q.x - 1.2 + (q.y - 1.78) * 0.6) < 0.05), 0xffffff)

# ---- cement mixer ----
layer('drum', ORANGE, edge=0.3)
prof = rounded([(0, -0.62), (0.34, -0.62), (0.7, -0.28), (0.7, 0.2), (0.4, 0.72), (0.42, 0.86), (0.3, 0.86), (0.3, 0.5), (0, 0.5)], 0.07, n=3)
p.lathe(prof, seg=36)
p.paint_fn(lambda q, n: abs(q.y + 0.04) < 0.09 and math.hypot(q.x, q.z) > 0.5, YEL)
p.paint_fn(lambda q, n: math.hypot(q.x, q.z) < 0.315 and q.y > 0.3, DARK)
p.paint_fn(lambda q, n: q.y > 0.76 and math.hypot(q.x, q.z) > 0.31, ORANGE_D)
for k in range(3):                                                                    # ribs, so you can see it turn
    a = k * math.tau / 3
    p.box((0.7 * math.sin(a), -0.04, 0.7 * math.cos(a)), (0.05, 0.2, 0.05), rot=(0, math.degrees(a), 0), bevel=0.03)
layer('mixer', 0x5b78b8)
p.tube(rounded([(-0.75, 0.42, 0.5), (0.1, 1.28, 0.5), (0.85, 0.08, 0.5)], 0.1, n=3), 0.06, rseg=7)
p.tube(rounded([(-0.75, 0.42, -0.5), (0.1, 1.28, -0.5), (0.85, 0.08, -0.5)], 0.1, n=3), 0.06, rseg=7)
p.tube([(-0.75, 0.42, -0.5), (-0.75, 0.42, 0.5)], 0.06, rseg=7)
p.tube([(0.85, 0.08, -0.5), (0.85, 0.08, 0.5)], 0.06, rseg=7)
p.box((-0.72, 0.72, 0), (0.3, 0.26, 0.24), bevel=0.09)
for s in (-1, 1):
    p.cyl((-0.75, 0.38, s * 0.58 - 0.07), 0.38, 0.14, rot=(90, 0, 0), bevel=0.05, seg=24)
p.paint_fn(lambda q, n: abs(q.z) > 0.5 and math.hypot(q.x + 0.75, q.y - 0.38) < 0.4 and q.x < -0.3 and q.y < 0.8, DARK)
p.paint_fn(lambda q, n: abs(q.z) > 0.5 and math.hypot(q.x + 0.75, q.y - 0.38) < 0.17, GREY_L)

# ---- barrier ----
layer('barrier', WHITE, edge=0.32)
for y in (0.92, 0.5):
    p.box((0, y, 0), (1.2, 0.15, 0.05), bevel=0.04)
for x in (-0.85, 0.85):
    p.box((x, 0.6, -0.07), (0.07, 0.56, 0.05), bevel=0.03)
    p.box((x, 0.07, -0.04), (0.14, 0.07, 0.42), bevel=0.05)
p.paint_fn(lambda q, n: q.z > -0.06 and q.y > 0.3 and ((q.x + q.y * 0.8 + 6) % 0.62) < 0.31, 0xff6a45)
p.paint_fn(lambda q, n: q.y < 0.16 or (q.z < -0.055 and q.y < 1.2), GREY)

# ---- cone ----
layer('cone', ORANGE, edge=0.3)
p.box((0, 0.05, 0), (0.33, 0.05, 0.33), bevel=0.045)
p.lathe(rounded([(0, 0.06), (0.27, 0.06), (0.235, 0.16), (0.085, 0.86), (0, 0.88)], 0.05, n=4), seg=24)
p.paint_fn(lambda q, n: 0.36 < q.y < 0.58, WHITE)
p.paint_fn(lambda q, n: q.y < 0.105, ORANGE_D)

# ---- bricks on a pallet ----
layer('pallet', WOOD_L)
for z in (-0.52, 0, 0.52):
    p.box((0, 0.08, z), (1.15, 0.08, 0.09), bevel=0.03)
for k in range(6):
    p.box((-0.98 + k * 0.392, 0.2, 0), (0.17, 0.045, 0.68), bevel=0.03)
layer('bricks', 0xd8684c)
import random
rnd = random.Random(4)
tones = []
for r in range(4):
    cols = 4 if r < 3 else 2
    for c in range(cols):
        for d in range(2):
            x = (c - (cols - 1) / 2) * 0.5 + (0.0 if r % 2 else 0.03) - (0.24 if r == 3 else 0)
            z = (d - 0.5) * 0.6
            y = 0.37 + r * 0.245
            p.box((x, y, z), (0.235, 0.11, 0.285), rot=(0, rnd.uniform(-2, 2), 0), bevel=0.035)
            tones.append((x, y, z, rnd.choice([0xd8684c, 0xc9583f, 0xe27b58, 0xd8684c])))
for x, y, z, c in tones:
    p.paint_fn(lambda q, n, x=x, y=y, z=z: abs(q.x - x) < 0.246 and abs(q.y - y) < 0.121 and abs(q.z - z) < 0.298, c)

# ---- work light ----
layer('lamp', GREY)
for k in range(3):
    a = k * math.tau / 3 + math.pi
    p.tube([(0, 0.95, 0), (0.75 * math.sin(a), 0.06, 0.75 * math.cos(a))], 0.05, rseg=7)
    p.cyl((0.75 * math.sin(a), 0, 0.75 * math.cos(a)), 0.13, 0.07, seg=14, bevel=0.025)
p.cyl((0, 0.35, 0), 0.1, 2.9, seg=14, bevel=0.03)
p.cyl((0, 3.1, 0), 0.07, 3.3, seg=12, bevel=0.03)
p.cyl((0, 3.02, 0), 0.14, 0.26, seg=14, bevel=0.05)
p.box((0, 6.4, 0), (0.85, 0.06, 0.06), bevel=0.03)
p.paint_fn(lambda q, n: 3.0 < q.y < 3.3 or q.y < 0.08, YEL)
layer('lamphead', YEL)
p.lathe(rounded([(0, -0.3), (0.16, -0.3), (0.33, 0.06), (0.36, 0.18), (0.3, 0.18), (0.27, 0.1), (0, 0.1)], 0.04, n=3), rot=(90, 0, 0), seg=26)
p.tube([(-0.34, 0, 0), (-0.38, 0.2, 0), (0, 0.42, 0), (0.38, 0.2, 0), (0.34, 0, 0)], 0.035, rseg=7)
p.paint_fn(lambda q, n: q.z > 0.08 and math.hypot(q.x, q.y) < 0.285, 0xfffbe6)
p.paint_fn(lambda q, n: q.y > 0.36 or (abs(q.x) > 0.345 and q.z < 0.05 and q.z > -0.05), GREY_D)

# ---- sand heap ----
p.layer('heap', base=0xf3d79c, voxel=0.03, target_faces=900)
p.layers['heap']['quadriflow'] = True
for x, y, z, sx, sy, sz in ((0, 0, 0, 1.35, 0.52, 0.95), (-0.15, 0.32, -0.05, 0.8, 0.48, 0.65), (0.75, 0.02, 0.3, 0.6, 0.26, 0.5),
                            (-0.85, 0.02, 0.25, 0.6, 0.24, 0.5), (0.1, 0.62, -0.05, 0.42, 0.3, 0.38)):
    p.blob((x, y, z), (sx, sy, sz), group='h')
p.paint_fn(lambda q, n: q.y < 0.14 + 0.05 * math.sin(q.x * 5.0), 0xdcb878)
p.paint_fn(lambda q, n: abs(q.y - 0.46 - 0.05 * math.sin(q.x * 4 + 1)) < 0.02, 0xe6c486)
p.layer('skin')
p.extras['outline'] = 0.022
for k, L in p.layers.items():
    L.setdefault('psegs', 2)
p.build()
