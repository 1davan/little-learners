"""Pip's farm straw hat (worn on Pip's head bone, see app/src/engine/piphat.js): a woven crown with a soft dimple, a woven
brim whose rim curls up, a red band and a neat bow on the left.
Opening 0.82 x 0.75 at y 0. Hat space: base of the crown at y 0, front +z."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from hatkit import Hat, V, TAU, smooth_line

STRAW, STRAW_L, STRAW_D, EDGE, RED, RED_D = 0xf0c65e, 0xf7d677, 0xf0ae5a, 0xdba640, 0xe5533f, 0xc23f30
SZ, SEG = 0.91, 56
h = Hat('prop_pip_strawhat', STRAW)
# basket weave: a fine checker of two close straws
weave = lambda i, an: STRAW_L if (i + int(an / TAU * SEG)) % 2 else STRAW
crown = smooth_line([(0.815, -0.02), (0.805, 0.18), (0.75, 0.4), (0.6, 0.52), (0.34, 0.5), (0.08, 0.44)], 2)
h.lathe(crown, lambda i, an, p: weave(i, an), sz=SZ, seg=SEG)
curl = lambda p, a, r: V(p.x, p.y + 0.03 * max(0, r - 0.86) / 0.4 * math.cos(2 * a), p.z)     # sides up, front and back down
top = smooth_line([(0.77, 0.06), (0.92, 0.042), (1.08, 0.03), (1.21, 0.075)], 2)
m = len(top)
prof = top + [(1.25, 0.085), (1.245, 0.045)] + [(r, y - 0.05) for r, y in reversed(top)]
h.lathe(prof, lambda i, an, p: EDGE if m - 1 <= i <= m + 1 else weave(i, an) if i < m else STRAW_D, sz=SZ, seg=SEG, loop=True, warp=curl)
h.lathe([(0.78, 0.045), (0.845, 0.05), (0.85, 0.11), (0.835, 0.185), (0.78, 0.19)], RED, sz=SZ, seg=48, loop=True)
# bow on the left
a = math.radians(-62)
out = V(math.sin(a), 0.1, math.cos(a)).normalized()
side = V(math.cos(a), 0, -math.sin(a))
C = V(0.86 * math.sin(a), 0.14, 0.86 * math.cos(a) * SZ) + out * 0.03
for s in (-1, 1):
    h.loft([C + side * s * 0.02, C + side * s * 0.12 + V(0, 0.03, 0), C + side * s * 0.23 + V(0, 0.035, 0)], [0.04, 0.085, 0.09], [0.035] * 3, out, RED,
           a=0.3, b=0.4, rings=9, seg=12)
h.ball(C + out * 0.025, (0.05, 0.055, 0.035), RED_D, dir=out, rings=7, seg=12)
h.build()
