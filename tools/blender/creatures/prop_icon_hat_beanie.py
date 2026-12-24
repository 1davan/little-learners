"""Winter level hat (home menu and Pip, tintable): a knitted bobble beanie: soft vertical ribs, a chunky white ribbed cuff
and a fluffy pompom. Base at y 0, ~0.95 across, top ~0.72. Only the ribbed dome takes the tint."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from hatkit import Hat, V, TAU, smooth_line

h = Hat('prop_icon_hat_beanie')
RIBS = 14
def rib(p, a, r):
    k = 1 + 0.045 * abs(math.cos(a * RIBS / 2)) * min(1, r / 0.2)
    return V(p.x * k, p.y, p.z * k)
SEG = RIBS * 4
h.lathe(smooth_line([(0.395, 0.02), (0.4, 0.17), (0.345, 0.36), (0.2, 0.49), (0.04, 0.53)], 3),
        lambda i, an, p: 0xdfe3f2 if abs(math.cos(an * RIBS / 2)) < 0.5 else 0xffffff, seg=SEG, warp=rib)
h.layer('trim')
CR = 22
def cuff(p, a, r):
    k = 1 + 0.028 * abs(math.cos(a * CR / 2)) * (1 if r > 0.4 else 0)
    return V(p.x * k, p.y, p.z * k)
ring = [(0.41 + 0.085 * math.cos(TAU * i / 10), 0.09 + 0.1 * math.sin(TAU * i / 10)) for i in range(10)]
h.lathe(ring, lambda i, an, p: 0xe3e9f5 if abs(math.cos(an * CR / 2)) < 0.4 else 0xffffff, seg=CR * 4, loop=True, warp=cuff)
def tuft(p):
    d = V(p) - V(0, 0.61, 0)
    a, b = math.atan2(d.x, d.z), math.asin(max(-1, min(1, d.y / max(1e-6, d.length))))
    return V(0, 0.61, 0) + d * (1 + 0.07 * math.cos(5 * a + 2 * b) * math.cos(b) + 0.05 * math.sin(6 * b))
h.loft([(0, 0.47, 0), (0, 0.61, 0), (0, 0.75, 0)], [0.142] * 3, [0.142] * 3, (0, 0, 1), 0xffffff, a=0.5, b=0.5, rings=14, seg=22, warp=tuft)
h.extras['argMode'] = 'tint'
h.extras['argDefault'] = 0x6a8fff
h.build()
