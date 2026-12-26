"""Dino Island hat (home menu and Pip): a wreath of fresh fern-green leaves, two greens and a lime, lying one over the
next round a twig ring, with a pink flower tucked in at the front right. Base at y 0, ~0.85 across; open in the middle,
so a crest or ears can stand up through it."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from hatkit import Hat, V, TAU

COLS = [(0x6fbf52, 0x4f9a3c), (0x4fa45c, 0x378048), (0xa8d256, 0x82ae3a)]
h = Hat('prop_icon_hat_fern', 0x6fbf52)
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
a = 0.62                                                               # the flower: five round petals and a yellow heart
o = V(math.sin(a), 0.35, math.cos(a)).normalized()
C = V(math.sin(a), 0, math.cos(a)) * (R + 0.07) + V(0, 0.12, 0)
u = V(math.cos(a), 0, -math.sin(a))
v = o.cross(u)
for k in range(5):
    t = TAU * k / 5 + 0.3
    d = u * math.cos(t) + v * math.sin(t)
    h.loft([C + d * 0.02, C + d * 0.09 + o * 0.015, C + d * 0.17 + o * 0.02], [0.03, 0.07, 0.05], [0.02, 0.026, 0.02], o, 0xff8fb6, a=0.4, b=0.5, rings=9, seg=12)
h.loft([C + o * 0.0, C + o * 0.03, C + o * 0.06], [0.05, 0.055, 0.035], [0.05, 0.055, 0.035], u, 0xffd84a, a=0.4, b=0.5, rings=8, seg=12)
h.build()
