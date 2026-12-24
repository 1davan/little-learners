"""Autumn level hat (home menu and Pip): a wreath of glossy autumn leaves, orange, red and gold, lying one over the
next round a twig ring, with two acorns tucked in at the front right. Base at y 0, ~0.85 across; open in the middle, so a
crest or ears can stand up through it."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from hatkit import Hat, V, TAU

COLS = [(0xff9226, 0xd9680f), (0xe8553a, 0xb93823), (0xffc53d, 0xdf961a)]
h = Hat('prop_icon_hat_leaves', 0xff9226)
R = 0.36
h.lathe([(R + 0.03 * math.cos(TAU * i / 8), 0.045 + 0.03 * math.sin(TAU * i / 8)) for i in range(8)], 0x9a6238, seg=32, loop=True)
N = 14
for i in range(N):
    # leaves run round the ring one over the next, meeting at the back; outer and inner tips flick up in turn
    side = 1 if i < N / 2 else -1
    u = (i % (N // 2) + 0.35) / (N / 2)
    a = side * math.pi * u
    c, rib = COLS[(i * 2 + (1 if side > 0 else 0)) % 3]
    o = V(math.sin(a), 0, math.cos(a))
    s = V(math.cos(a), 0, -math.sin(a)) * side
    up = 0.13 if i % 2 else 0.035
    B = o * (R + 0.012) + V(0, 0.045, 0) - s * 0.05
    face = (o + V(0, 0.55, 0)).normalized()
    col = lambda t, an, p, c=c, rib=rib: rib if (abs(an - TAU / 4) < 0.27 and 0.04 < t < 0.86) else c
    h.loft([B, B + s * 0.13 + V(0, up * 0.55, 0) + o * 0.035, B + s * 0.29 + V(0, up, 0) + o * 0.02], [0.045, 0.1, 0.03], [0.02, 0.024, 0.012], face, col,
           a=0.35, b=0.75, sharp=0.6, rings=10, seg=12)
for a, y in ((0.5, 0.02), (0.82, 0.06)):
    o = V(math.sin(a), 0, math.cos(a))
    d = V(o.x * 0.35, -1, o.z * 0.35).normalized()
    C = o * (R + 0.09) + V(0, y + 0.08, 0)
    h.loft([C - d * 0.02, C + d * 0.06, C + d * 0.14], [0.07, 0.075, 0.03], [0.07, 0.075, 0.03], o, 0xcf9152, a=0.3, b=0.6, rings=8, seg=12)
    h.loft([C - d * 0.07, C - d * 0.02, C + d * 0.03], [0.07, 0.09, 0.085], [0.07, 0.09, 0.085], o, 0x7f5430, a=0.7, b=0.25, rings=7, seg=12)
h.build()
