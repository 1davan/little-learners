"""Dino dig: the digging table. One layer per piece.
  skin      the sand box, seen from its own space: smooth sand at y = 0, inside 6.4 x 3.0 (x, z), floor at y -0.62. Four
            stout planks with rounded edges, grain, darker end caps, and corner blocks with a wooden peg.
  pegs      the round heads of the pegs that hold the corners"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from skit import SProp

WOOD, WOOD_D, WOOD_L, END = 0xd39a5e, 0xb07a44, 0xe4b176, 0xa06a3c
PEG, PEG_D = 0xf2d29a, 0xc79a5c
p = SProp('prop_dig_tray', base=WOOD)
L = p.layers['skin']
L['edge'] = 0.6; L['segs'] = 1
W, D, T, UP, DN = 3.2, 1.5, 0.12, 0.17, 0.62      # half inside, half wall, rim above the sand, below it
cy, hy = (UP - DN) / 2, (UP + DN) / 2
for s in (-1, 1):
    p.box((0, cy, s * (D + T)), (W + 0.02, hy, T), bevel=0.055)
    p.box((s * (W + T), cy + 0.015, 0), (T, hy + 0.015, D - 0.12), bevel=0.055)
for sx in (-1, 1):
    for sz in (-1, 1):
        p.box((sx * (W + T), cy + 0.035, sz * (D + T)), (T + 0.055, hy + 0.05, T + 0.055), bevel=0.07)
grain = lambda u, v, k: abs(((v + 0.035 * math.sin(u * 1.7 + k) + 0.016 * math.sin(u * 4.1 + k * 2)) % 0.19) - 0.095) < 0.0105
p.paint_fn(lambda q, n: abs(q.x) < W - 0.05 and abs(n.z) > 0.7 and grain(q.x, q.y, 1.0), WOOD_D)
p.paint_fn(lambda q, n: abs(q.x) < W - 0.05 and n.y > 0.7 and abs(q.z) > D and abs(abs(q.z) - D - T - 0.025 * math.sin(q.x * 1.3)) < 0.01, WOOD_D)
p.paint_fn(lambda q, n: abs(q.z) < D - 0.1 and n.y > 0.7 and abs(abs(q.x) - W - T - 0.02 * math.sin(q.z * 2.1)) < 0.01, WOOD_D)
p.paint_fn(lambda q, n: abs(q.x) > W - 0.075 and abs(q.z) > D - 0.075 + 0.0, WOOD_L)
p.paint_fn(lambda q, n: q.y < -DN + 0.07, END)

p.layer('pegs', base=PEG)
for sx in (-1, 1):
    p.cyl((sx * (W + T), 0.225, D + T), 0.075, 0.05, bevel=0.02, seg=14)
    p.cyl((sx * (W + T), 0.225, -D - T), 0.075, 0.05, bevel=0.02, seg=14)
    p.cyl((sx * (W + T), -0.2, D + 2 * T + 0.05), 0.085, 0.06, rot=(90, 0, 0), bevel=0.022, seg=14)

p.build()
