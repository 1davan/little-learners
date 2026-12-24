"""Pip's beach sun hat (worn on Pip's head bone, see app/src/engine/piphat.js): a coral sun hat with a wide floppy brim
that waves a little, cream piping and band, and a pink flower tucked on the right-front.
Opening 0.84 x 0.76 at y 0 (Pip's head there is 0.74 x 0.64). Hat space: base of the crown at y 0, front +z."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from hatkit import Hat, V, TAU, smooth_line
from mathutils import Matrix

CORAL, CORAL_D, CREAM, PINK, PINK_D, YEL, LEAF = 0xff7466, 0xd9574e, 0xfff3dc, 0xffa3c8, 0xf0609a, 0xffd23f, 0x5cb85a
SZ = 0.9
h = Hat('prop_pip_sunhat', CORAL)
wave = lambda p, a, r: V(p.x, p.y + 0.045 * max(0, r - 0.86) / 0.45 * math.sin(3 * a + 0.6), p.z)
h.lathe(smooth_line([(0.835, -0.02), (0.83, 0.16), (0.755, 0.37), (0.5, 0.52), (0.12, 0.56)], 3), CORAL, sz=SZ, seg=40)
top = smooth_line([(0.77, 0.075), (0.93, 0.06), (1.1, 0.02), (1.27, -0.065)], 2)
m = len(top)
prof = top + [(1.315, -0.095), (1.3, -0.125)] + [(r - 0.012, y - 0.05) for r, y in reversed(top)]
h.lathe(prof, lambda i, an, p: CREAM if m - 2 <= i <= m + 1 else CORAL if i < m else CORAL_D, sz=SZ, seg=52, loop=True, warp=wave)
h.lathe([(0.8, 0.04), (0.868, 0.05), (0.872, 0.12), (0.856, 0.19), (0.8, 0.2)], CREAM, sz=SZ, seg=40, loop=True)
# flower and two leaves on the band, facing out at 50 degrees right of front
A = math.radians(50)
OUT = V(math.sin(A), 0.3, math.cos(A) * SZ).normalized()
C0 = V(0.88 * math.sin(A), 0.17, 0.88 * math.cos(A) * SZ) + OUT * 0.05
M = V(0, 0, 1).rotation_difference(OUT).to_matrix()
P = lambda x, y, z: C0 + M @ V(x, y, z)
for a in (2.75, 0.5):
    d = V(math.cos(a), math.sin(a) * 0.6, 0)
    h.loft([P(*(d * 0.1)), P(*(d * 0.22)), P(*(d * 0.36))], [0.06, 0.09, 0.04], [0.022] * 3, OUT, LEAF, a=0.3, b=0.6, rings=7, seg=8)
for i in range(5):
    a = TAU * i / 5 + 0.31
    d = V(math.cos(a), math.sin(a), 0)
    h.loft([P(*(d * 0.02)) + OUT * 0.03, P(*(d * 0.15)) + OUT * 0.045, P(*(d * 0.27)) + OUT * 0.03], [0.06, 0.12, 0.1], [0.028] * 3, OUT,
           lambda t, an, p: PINK_D if t < 0.32 else PINK, a=0.3, b=0.45, rings=8, seg=10)
h.ball(P(0, 0, 0.075), (0.062, 0.062, 0.045), YEL, dir=OUT, up=(0, 1, 0), rings=7, seg=12)
h.build()
