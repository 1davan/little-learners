"""One more egg (lessons/hatch*.js): the things the family lives on. Drawn as still pieces, one per layer (scenery.js
scMesh). (Build with: build.sh prop_hatch_set)

  skin      the bank: a long low bench of warm earth and round stones, 11.6 wide, 3.4 deep, its top flat at y = 1.0
  turf      the plump grass that covers it and hangs over its edge (tinted per look): stand on y = TURF = 1.06
  sprout    the ferns at its feet (tinted)
  sign      the frame of the number card: two posts and a leafy cross-beam, 1.95 tall
  card      the card that spins in it, centred on its own pivot (put it at y 0.92); its face is at z = 0.066
  basket    a wide low basket of coiled straw, 2.9 x 2.05, straw bed at y = 0.2
  cup       a little ring of straw that holds one egg, inner radius 0.3
"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from landkit import Land, ripple, smooth, rounded, TAU

EARTH, EARTH_D, EARTH_L = 0xc48d5e, 0xa57048, 0xdba878
STONE, STONE_D = 0xb9aea6, 0x9c918d
G1, G2, G3 = 0xffffff, 0xe3e3e3, 0xbfc4bd
WOOD, WOOD_D, WOOD_L = 0xb07a4a, 0x8c5c37, 0xcf9a63
STRAW, STRAW_D, STRAW_L = 0xe6bd6c, 0xc99848, 0xf6dea2
LEAF, LEAF_D = 0x7cc04f, 0x5aa03f

p = Land('prop_hatch_set', base=EARTH, target_faces=3000)

# ---- the bank ----
A, B, H = 5.7, 1.62, 1.0


def bank(a, t, grow=0.0):
    e = 0.62
    sx = math.copysign(abs(math.sin(a)) ** e, math.sin(a))
    sz = math.copysign(abs(math.cos(a)) ** e, math.cos(a))
    wob = 1 + ripple(a, (3, 0.012, 0.4), (5, 0.012, 1.7), (9, 0.006, 0.3))
    if t < 0.4:
        r, y = t / 0.4 * 0.955, H
    elif t < 0.62:
        k = (t - 0.4) / 0.22 * math.pi / 2
        r, y = 0.955 + 0.045 * math.sin(k), H - 0.2 * (1 - math.cos(k))
    elif t < 0.97:
        k = (t - 0.62) / 0.35
        r, y = 1.0 + 0.045 * math.sin(k * math.pi * 0.6), H - 0.2 - (H - 0.2 + 0.08) * k
    else:
        r, y = 0.6 * (1 - t) / 0.03, -0.1
    # the corner is as round front to back as it is along: widen by a length, not by a share
    out = (r - 1) * B if r > 0.9 else 0
    rr = min(r, 1.0)
    return ((A * rr * sx + out * sx) * wob, y, (B * rr * sz + out * sz) * wob)


p.soft()
p.shell(bank, seg=60, rows=15)
p.paint_fn(lambda q, n: q.y < 0.62 + 0.05 * math.sin(q.x * 2.1) and q.y > 0.44 + 0.05 * math.sin(q.x * 1.7 + 1), EARTH_L)
p.paint_fn(lambda q, n: q.y < 0.2 + 0.05 * math.sin(q.x * 2.6 + 2), EARTH_D)
# round stones set into the front of it
p.layer('stones', base=STONE).soft()
for x, y, r, k in ((-4.6, 0.2, 0.3, 0), (-3.95, 0.12, 0.2, 1), (-2.2, 0.16, 0.24, 2), (2.35, 0.2, 0.31, 3), (2.95, 0.12, 0.2, 4), (4.55, 0.16, 0.27, 5), (0.35, 0.1, 0.17, 6)):
    zf = B * (1 - abs(x / A) ** (2 / 0.62)) ** (0.62 / 2) if abs(x) < A else 0
    p.shell(lambda a, t, x=x, y=y, r=r, k=k, zf=zf: (x + r * 1.15 * math.sin(math.pi * t) * math.sin(a) * (1 + 0.07 * math.sin(2 * a + k)), y + r * 0.92 * math.cos(math.pi * t), zf + 0.06 + r * 0.7 * math.sin(math.pi * t) * math.cos(a)), seg=12, rows=7)
p.paint_fn(lambda q, n: n.y < -0.1, STONE_D)
# the turf: thick, scalloped, hanging down over the edge
p.layer('turf', base=G1).soft()
p.coat(bank, lambda a: 0.7 + 0.055 * math.sin(a * 17) + 0.035 * math.sin(a * 11 + 1.3), seg=136, rows=6, h=0.08)
p.paint_fn(lambda q, n: n.y < 0.25, G2)
p.paint_fn(lambda q, n: n.y < -0.2, G3)
# ferns tucked against its feet
p.layer('sprout', base=G1).soft()
for x, z, s in ((-5.2, 1.25, 0.8), (3.75, 1.85, 0.66), (5.3, 1.15, 0.85)):
    for i in range(6):
        az = 0.35 + i * 0.5 + 0.1 * math.sin(i * 3)
        p.frond((x, 0, z), az, 0.95 * s, rise=0.55 * s, droop=0.55 * s, w=0.19 * s, lobes=5, thick=0.03)
p.paint_fn(lambda q, n: n.y < 0, G3)

# ---- the number card ----
p.layer('sign', base=WOOD).soft()
for s in (-1, 1):
    p.tube([(s * 0.86, -0.04, 0), (s * 0.83, 0.6, 0.0), (s * 0.85, 1.2, 0), (s * 0.83, 1.78, 0)], [0.1, 0.085, 0.08, 0.078], rseg=10)
p.tube([(-1.08, 1.74, 0), (-0.4, 1.79, 0), (0.4, 1.77, 0), (1.08, 1.75, 0)], [0.085, 0.1, 0.1, 0.085], rseg=10)
p.paint_fn(lambda q, n: abs(q.x) > 1.03 and q.y > 1.6, WOOD_L)
p.paint_fn(lambda q, n: 0.06 < (q.y * 2.3 + 0.12 * math.sin(math.atan2(n.x, n.z) * 2)) % 1 < 0.16 and abs(q.x) < 0.95 and q.y < 1.66, WOOD_D)
p.paint_fn(lambda q, n: q.y > 1.66 and (q.x * 2.1 + 0.4) % 1 < 0.1, WOOD_D)
p.layer('signleaf', base=LEAF).soft()
for x, az, L in ((-0.88, 2.5, 0.52), (-0.8, 0.9, 0.46), (0.86, 0.75, 0.54), (0.78, 2.2, 0.42)):
    p.frond((x, 1.83, 0.05), az, L, rise=0.18, droop=0.34, w=0.15, lobes=2, notch=0.86, fold=0.25, thick=0.035, stalk=0.02)
p.paint_fn(lambda q, n: n.y < 0, LEAF_D)
p.layer('card', base=WOOD_L)
p.box((0, 0, 0), (0.72, 0.68, 0.05), bevel=0.045)
for s in (-1, 1):
    p.cyl((s * 0.72 - (0.06 if s < 0 else 0), 0, 0), 0.035, 0.06, rot=(0, 0, -90), bevel=0.0, seg=10)
p.layer('cardface', base=0xfff6e2)
p.box((0, 0, 0), (0.645, 0.605, 0.062), bevel=0.012)

# ---- the basket: a rope of straw coiled round and up ----
SX, SZ = 1.32, 0.92
p.layer('basket', base=STRAW).soft()
rows = [(0.93, 0.09, 0.095), (0.985, 0.225, 0.095), (1.025, 0.36, 0.095), (1.055, 0.5, 0.1)]
for k, (R, y, r) in enumerate(rows):
    p.tube([(math.sin(TAU * i / 44) * (R * SX), y, math.cos(TAU * i / 44) * (R * SZ + 0.02)) for i in range(44)], r, closed=True, rseg=8)
p.paint_fn(lambda q, n: (math.atan2(q.x / SX, q.z / SZ) / TAU * 40 + q.y * 5.2) % 1 < 0.2, STRAW_D)
p.paint_fn(lambda q, n: q.y > 0.43, WOOD)
p.paint_fn(lambda q, n: q.y > 0.43 and (math.atan2(q.x / SX, q.z / SZ) / TAU * 40 + q.y * 5.2) % 1 < 0.24, WOOD_L)
p.layer('bed', base=STRAW_L).soft()
p.lathe([(0, 0.02), (0.9, 0.02), (0.9, 0.17), (0.7, 0.2), (0, 0.2)], seg=30, scale=(SX, SZ))
p.paint_fn(lambda q, n: math.sin(q.x * 13 + 6 * math.sin(q.z * 3)) * math.sin(q.z * 17 + 5 * math.sin(q.x * 2)) > 0.62, STRAW)

# ---- a straw cup for one egg ----
p.layer('cup', base=STRAW).soft()
for k, (R, y, r) in enumerate(((0.34, 0.03, 0.05), (0.37, 0.075, 0.045))):
    p.tube([(math.sin(TAU * i / 22 + k) * R * (1 + 0.03 * math.sin(i * 2.3 + k)), y + 0.012 * math.sin(i * 1.9 + k * 2), math.cos(TAU * i / 22 + k) * R) for i in range(22)], r, closed=True, rseg=6)
p.paint_fn(lambda q, n: (math.atan2(q.x, q.z) / TAU * 18 + q.y * 9) % 1 < 0.3, STRAW_L)
p.paint_fn(lambda q, n: (math.atan2(q.x, q.z) / TAU * 18 + q.y * 9) % 1 > 0.8, STRAW_D)

p.layer('skin')
p.bone('body', (0, 0, 0), (0, 1, 0))
p.build()
