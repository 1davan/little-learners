"""Sunset level hat (home menu and Pip): a big pink hibiscus, its face tilted toward the viewer: five soft ruffled petals
with a deep heart, a long yellow stamen and two leaves. Base at y 0, ~0.75 across."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from hatkit import Hat, V, TAU
from mathutils import Matrix

PINK, HEART, DEEP = 0xff86b2, 0xf4568c, 0xcf2f6c
M = Matrix.Rotation(math.radians(38), 3, 'X')     # the flower faces +y, tilted up and toward +z
C0 = V(0, 0.13, 0.02)
P = lambda x, y, z: C0 + M @ V(x, y, z)
UP = M @ V(0, 1, 0)
h = Hat('prop_icon_hat_flower', PINK)
for s in (-1, 1):
    d = V(s * 0.9, 0.12, -0.42).normalized()
    B = V(s * 0.1, 0.07, -0.06)
    h.loft([B, B + d * 0.18, B + d * 0.36], [0.05, 0.1, 0.03], [0.025, 0.03, 0.015], (0, 1, 0.3),
           lambda t, an, p: 0x3b9440 if abs(an - TAU / 4) < 0.27 else 0x57b953, a=0.3, b=0.7, sharp=0.6, rings=9, seg=12)
for i in range(5):
    a = TAU * i / 5 + 0.35
    d = V(math.sin(a), 0, math.cos(a))
    lift = 0.012 * (i % 2)                         # petals overlap like cards
    def ruffle(p, d=d, i=i):
        q = M.transposed() @ (V(p) - C0)
        side = q.x * d.z - q.z * d.x
        out = q.x * d.x + q.z * d.z
        return P(q.x, q.y + 0.03 * math.sin(side * 26 + i) * max(0, out / 0.34) ** 2 + 0.25 * side * side, q.z)
    h.loft([P(*(d * 0.02 + V(0, lift, 0))), P(*(d * 0.19 + V(0, 0.05 + lift, 0))), P(*(d * 0.36 + V(0, 0.015 + lift, 0)))], [0.06, 0.155, 0.15], [0.026, 0.026, 0.02], UP,
           lambda t, an, p: DEEP if t < 0.2 else HEART if t < 0.42 else PINK, a=0.35, b=0.35, rings=11, seg=16, warp=ruffle)
s0, s1 = P(0, 0.02, 0), P(0.05, 0.24, 0.05)
h.loft([s0, (s0 + s1) / 2, s1], [0.024] * 3, [0.024] * 3, (0, 0, 1), 0xffc42e, a=0.1, b=0.1, rings=5, seg=8)
h.ball(s1, (0.05, 0.05, 0.05), 0xffe15a, rings=7, seg=10)
h.build()
