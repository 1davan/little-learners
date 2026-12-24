"""Night level hat (home menu and Pip, tintable): a sleepy nightcap with soft stripes: a cone whose long tip flops over to
the side, a fluffy white cuff and a yellow pompom at the tip (anchor 'tip' marks it for the game's glow). Base at y 0."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from hatkit import Hat, V, TAU, lerp

h = Hat('prop_icon_hat_nightcap')
N = 24
pts, L = [V(0, 0.04, 0)], 1.0
for k in range(1, N + 1):
    ang = max(0.0, (k / N - 0.3) / 0.7) ** 1.2 * math.radians(140)
    pts.append(pts[-1] + V(math.sin(ang), math.cos(ang), 0) * (L / N))
rad = lambda t: 0.37 * (1 - t) ** 1.12 + 0.045
SEG = 26
verts, faces, ft = [], [], []
for i, p in enumerate(pts):
    d = (pts[min(N, i + 1)] - pts[max(0, i - 1)]).normalized()
    s = d.cross(V(0, 0, 1)).normalized()
    for j in range(SEG):
        a = TAU * j / SEG
        verts.append(p + (s * math.cos(a) + V(0, 0, 1) * math.sin(a)) * rad(i / N))
for i in range(N):
    for j in range(SEG):
        j2 = (j + 1) % SEG
        faces.append((i * SEG + j, i * SEG + j2, (i + 1) * SEG + j2, (i + 1) * SEG + j)); ft.append((i, 0))
for i, c in ((0, pts[0]), (N, pts[-1])):
    k = len(verts); verts.append(c)
    for j in range(SEG):
        faces.append((k, i * SEG + j, i * SEG + (j + 1) % SEG)); ft.append((i, 0))
h.solid(verts, faces, 'body', lambda i, an, p: 0xffffff if (int(i) // 4) % 2 == 0 else 0xd8def6, ft=ft)
h.layer('trim')
def fluff(p, a, r):
    k = 1 + 0.02 * math.cos(9 * a) * (1 if r > 0.38 else 0)
    return V(p.x * k, p.y + 0.006 * math.cos(9 * a), p.z * k)
h.lathe([(0.385 + 0.095 * math.cos(TAU * i / 12), 0.085 + 0.1 * math.sin(TAU * i / 12)) for i in range(12)], 0xffffff, seg=54, loop=True, warp=fluff)
TIP = pts[-1] + V(0.03, -0.06, 0)
h.layer('pom')
h.ball(TIP, (0.12, 0.12, 0.12), 0xffdf6a, rings=10, seg=16)
h.anchor('tip', tuple(TIP))
h.extras['argMode'] = 'tint'
h.extras['argDefault'] = 0x6a8fff
print('TIP', tuple(TIP))
h.build()
