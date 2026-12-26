"""Snow Island's igloo, ice and mountains (engine/scenery-snow.js, the world map). One file, one layer per piece; every
piece stands on y = 0 around its own origin and the scenery places the layers separately. Snow is never plain white: it
is painted with blue-violet in its hollows and undersides.
  skin              the igloo: a dome of rounded snow blocks (radius 2.3, 2.3 tall) with an arched porch to +z (4.0)
  joints            the blue-violet snow between its blocks, and the inside of the porch
  doorway           the light in the doorway (tinted: warm lamplight, or cool shade by day)
  lamp / lampglass  a wooden post with a hanging storm lantern and snow on its cap, 2.7 tall; the lantern's glass
  drift             a long soft snowdrift, 3.6 x 1.7, 0.72 tall
  ice               three upright chunks of ice, 1.9 tall
  slab              a flat plate of ice lying on the ground, ~1.9 x 1.4, 0.24 thick
  peak / peaksnow   a rounded mountain, 7 tall, 10 wide; the snow on its head
  flake             a chubby six-armed snowflake standing in the XY plane, 2 across (for the button)
  aurora / aurorasky / aurorahill   ribbons of northern light on a round night sky over a snowy hill (for the button)"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from landkit import Land, ripple, smooth, rounded, TAU
from mathutils import Vector

SNOW, SNOW_S, SNOW_D = 0xf4f7ff, 0xdbe2f8, 0xbfc8ee
JOINT, WOOD, WOOD_D, IRON = 0xa3afe2, 0xa8754e, 0x85583a, 0x5d5a78
p = Land('prop_snowland', base=SNOW, target_faces=3000)


# ---- igloo ----
def block(at, u0, u1, v0, v1, gap, r0, r1, nu=3):
    """One rounded block on a curved wall: at(u, v, r) -> point. gap: half the joint, in the wall's own u / v units (gu, gv)."""
    gu, gv = gap
    us = [u0 + gu] + [u0 + gu * 2.3 + (u1 - u0 - gu * 4.6) * i / nu for i in range(nu + 1)] + [u1 - gu]
    vs = [v0 + gv, v0 + gv * 2.3, (v0 + v1) / 2, v1 - gv * 2.3, v1 - gv]
    n, m = len(us), len(vs)
    verts, faces = [], []
    for i, u in enumerate(us):
        for j, v in enumerate(vs):
            rim = (i in (0, n - 1)) + (j in (0, m - 1))
            verts.append(at(u, v, r1 - (r1 - r0) * (0.0 if not rim else 0.42 if rim == 1 else 0.6)))
    k = len(verts)
    ring = [(i, 0) for i in range(n)] + [(n - 1, j) for j in range(1, m)] + [(i, m - 1) for i in range(n - 2, -1, -1)] + [(0, j) for j in range(m - 2, 0, -1)]
    for i, j in ring:
        verts.append(at(us[i], vs[j], r0))
    g = lambda i, j: i * m + j
    for i in range(n - 1):
        for j in range(m - 1):
            faces.append((g(i, j), g(i + 1, j), g(i + 1, j + 1), g(i, j + 1)))
    q = len(ring)
    for t in range(q):
        a, b = ring[t], ring[(t + 1) % q]
        faces.append((g(*a), g(*b), k + (t + 1) % q, k + t))
    faces.append(tuple(k + t for t in range(q)))
    p.mesh(verts, faces)


p.soft()
RD = 2.3
dome = lambda a, e, r: (r * math.cos(e) * math.sin(a), r * math.sin(e) * 1.02, r * math.cos(e) * math.cos(a))
ROWS = [(0.0, 0.3, 15), (0.3, 0.6, 14), (0.6, 0.88, 11), (0.88, 1.14, 8), (1.14, 1.37, 5)]
PW, PH, PZ = 0.86, 1.3, 3.55                                            # porch: half width, height (outside), front
for r, (e0, e1, n) in enumerate(ROWS):
    for i in range(n):
        a0, a1 = TAU * (i + 0.5 * (r % 2)) / n, TAU * (i + 1 + 0.5 * (r % 2)) / n
        mid = (a0 + a1) / 2
        if abs((mid + math.pi) % TAU - math.pi) < 0.32 and e1 < 0.62:
            continue                                                    # the porch opens here
        c = math.cos((e0 + e1) / 2)
        block(dome, a0, a1, e0, e1, (0.02 / c, 0.02), RD - 0.2, RD + 0.05 * math.sin(i * 2.7 + r))
p.lathe([(0, 2.1), (0.42, 2.12), (0.5, 2.2), (0.44, 2.32), (0.25, 2.4), (0, 2.42)], seg=18)      # the cap stone


def arch(s, z, r):
    """the porch's wall: s 0..1 from its left foot over the top to its right foot; r = 1 the outside"""
    a = math.pi * (1 - s)
    return (PW * r * math.cos(a) * (1.0 if math.sin(a) > 0.3 else 1.0), max(0.0, PH * r * math.sin(a) ** 0.8), z)


for k, (z0, z1) in enumerate(((1.75, 2.5), (2.5, 3.05), (3.05, PZ))):
    n = 7 if k != 1 else 6
    lip = 1.13 if k == 2 else 1.0
    for i in range(n):
        block(lambda u, v, r: arch(u, v, r), i / n, (i + 1) / n, z0, z1, (0.012, 0.025), 0.8, lip, nu=2)
low = lambda q, n: 0.16 + 0.06 * math.sin(math.atan2(q.x, q.z) * 7) + 0.03 * math.sin(q.z * 8)
p.paint_fn(lambda q, n: n.y < 0.12 and (q.y * 1.4 + 0.25 * math.sin(math.atan2(q.x, q.z) * 9)) % 1.0 < 0.3 and q.z < 2.4, SNOW_S)
p.paint_fn(lambda q, n: q.y < low(q, n), SNOW_D)

p.layer('joints', base=JOINT).soft()
p.shell(lambda a, t: ((RD - 0.13) * math.sin(t * math.pi / 2) * math.sin(a), (RD - 0.13) * math.cos(t * math.pi / 2) * 1.02 if t < 0.999 else -0.02, (RD - 0.13) * math.sin(t * math.pi / 2) * math.cos(a)) if t < 0.95 else (0, -0.02, 0), 40, 14)
NA = 18                                                                 # the porch's lining: a hollow arch
verts, faces = [], []
for z in (1.6, PZ - 0.07):
    for r in (0.93, 0.76):
        for i in range(NA + 1):
            verts.append(arch(i / NA, z, r))
w = NA + 1
for i in range(NA):
    faces += [(i, i + 1, 2 * w + i + 1, 2 * w + i), (w + i, 3 * w + i, 3 * w + i + 1, w + i + 1), (2 * w + i, 2 * w + i + 1, 3 * w + i + 1, 3 * w + i), (i, w + i, w + i + 1, i + 1)]
for i in (0, NA):
    faces.append((i, 2 * w + i, 3 * w + i, w + i))
p.mesh(verts, faces)
p.layer('doorway', base=0xffffff).soft()
verts = [(0, 0.5, 2.62)] + [tuple(Vector(arch(i / NA, 2.55, 0.79))) for i in range(NA + 1)] + [(0, 0.5, 2.4)]
p.mesh(verts, [(0, 1 + i, 2 + i) for i in range(NA)] + [(NA + 2, 2 + i, 1 + i) for i in range(NA)] + [(0, NA + 1, 1), (NA + 2, 1, NA + 1)])

# ---- lamp post ----
p.layer('lamp', base=WOOD).soft()
p.tube([(0, -0.05, 0), (0.02, 0.8, 0), (-0.01, 1.7, 0), (0, 2.55, 0)], [0.1, 0.088, 0.082, 0.075], rseg=9)
p.tube([(-0.12, 2.36, 0), (0.3, 2.42, 0), (0.62, 2.45, 0), (0.8, 2.43, 0)], [0.05, 0.05, 0.046, 0.04], rseg=8)
p.tube([(0, 1.98, 0), (0.18, 2.2, 0), (0.36, 2.4, 0)], 0.036, rseg=7)
p.tube([(0.66, 2.42, 0), (0.66, 2.2, 0)], 0.018, rseg=6)
LX, LY = 0.66, 1.72
p.lathe(rounded([(0, 0), (0.2, 0), (0.22, 0.07), (0.17, 0.1), (0, 0.1)], 0.03, n=2), pos=(LX, LY - 0.1, 0), seg=16)
p.lathe(rounded([(0, 0), (0.26, 0), (0.24, 0.07), (0.08, 0.2), (0, 0.22)], 0.03, n=2), pos=(LX, LY + 0.32, 0), seg=16)
for i in range(4):
    a = TAU * (i + 0.5) / 4
    p.tube([(LX + 0.18 * math.sin(a), LY - 0.03, 0.18 * math.cos(a)), (LX + 0.18 * math.sin(a), LY + 0.35, 0.18 * math.cos(a))], 0.016, rseg=5)
p.lathe([(0, 0), (0.27, -0.015), (0.285, 0.03), (0.22, 0.12), (0.1, 0.2), (0, 0.22)], pos=(LX, LY + 0.38, 0), seg=16)       # snow on the lantern
p.lathe([(0, 0), (0.13, -0.02), (0.15, 0.05), (0.09, 0.14), (0, 0.16)], pos=(0, 2.53, 0), seg=14)                          # on the post
p.lathe([(0, 0.2), (0.16, 0.17), (0.34, 0.07), (0.5, -0.04), (0, -0.05)], seg=20)                                          # and round its foot
isl = lambda q: math.hypot(q.x - LX, q.z) < 0.32
p.paint_fn(lambda q, n: math.hypot(q.x, q.z) < 0.12 and q.y < 2.5 and n.z > 0.2 and abs(q.x + 0.03 * math.sin(q.y * 4)) < 0.018, WOOD_D)
p.paint_fn(lambda q, n: isl(q) and q.y < LY + 0.36 or (isl(q) and q.y < LY + 0.72 and math.hypot(q.x - LX, q.z) < 0.03), IRON)
p.paint_fn(lambda q, n: (isl(q) and LY + 0.363 < q.y < LY + 0.62 and math.hypot(q.x - LX, q.z) > 0.03) or (q.y > 2.5 and abs(q.x) < 0.17), SNOW)
p.paint_fn(lambda q, n: q.y < 0.2 and math.hypot(q.x, q.z) > 0.095, SNOW)
p.layer('lampglass', base=0xffffff).soft()
p.lathe([(0, 0), (0.14, 0.0), (0.155, 0.16), (0.14, 0.33), (0, 0.33)], pos=(LX, LY - 0.005, 0), seg=16)

# ---- snowdrift ----
p.layer('drift', base=SNOW).soft()


def drift(a, t):
    s, c = math.sin(a), math.cos(a)
    if t >= 0.999:
        return (0, -0.15, 0)
    u = min(1, t / 0.9)
    r = u * (1 + ripple(a, (3, 0.06, 0.8), (5, 0.03, 2)))
    x, z = 1.8 * r * s, 0.85 * r * c
    h = 0.72 * (0.5 + 0.5 * math.cos(math.pi * u ** 1.25)) * (1 + 0.2 * math.sin(x * 1.5 + 0.8)) - 0.05 * u
    return (x + 0.18 * h, h if t <= 0.9 else -0.15, z - 0.3 * h)


p.shell(drift, seg=40, rows=12)
p.paint_fn(lambda q, n: q.y < 0.16 + 0.09 * math.sin(q.x * 2.6 + 1) and q.z > -0.4, SNOW_S)
p.paint_fn(lambda q, n: q.y < 0.05 + 0.03 * math.sin(q.x * 3.1), SNOW_D)

# ---- ice ----
ICE, ICE_L, ICE_D = 0xb5e2f6, 0xe9faff, 0x8ec8ea


def chunk(x, z, w, d, h, lean, ry, cut):
    """an upright crystal of ice with a slanting top"""
    m = 6
    R = [(math.cos(TAU * i / m + 0.3) * w * (1 + 0.12 * math.sin(i * 2.3)), math.sin(TAU * i / m + 0.3) * d) for i in range(m)]
    M = lambda px, py, pz: (x + px * math.cos(ry) + pz * math.sin(ry) + lean * py, py, z - px * math.sin(ry) + pz * math.cos(ry))
    verts = [M(a * 1.08, -0.1, b * 1.08) for a, b in R] + [M(a * 0.86, h * (1 + cut * a / w), b * 0.86) for a, b in R]
    p.mesh(verts, [tuple(range(m)), tuple(range(2 * m - 1, m - 1, -1))] + [(i, m + i, m + (i + 1) % m, (i + 1) % m) for i in range(m)], bevel=0.055)


p.layer('ice', base=ICE)
p.layers['ice']['psegs'] = 2
p.layers['ice']['edge'] = 0.45
chunk(0.0, -0.1, 0.5, 0.42, 1.75, 0.06, 0.4, 0.16)
chunk(-0.62, 0.12, 0.38, 0.34, 1.08, -0.16, 1.0, -0.2)
chunk(0.62, 0.16, 0.36, 0.32, 0.8, 0.22, 0.1, 0.22)
p.paint_fn(lambda q, n: n.y > 0.62, ICE_L)
p.paint_fn(lambda q, n: n.y < 0.55 and abs((q.x * 1.1 + q.y * 0.9) % 1.3 - 0.4) < 0.055 + 0.03 * math.sin(q.y * 5), ICE_L)
p.paint_fn(lambda q, n: q.y < 0.16 + 0.05 * math.sin(q.x * 5), ICE_D)
p.layer('slab', base=ICE)
p.layers['slab']['psegs'] = 3
p.layers['slab']['edge'] = 0.4
pts = [(0.95 * (1 + 0.13 * math.sin(i * 2.7 + 1)) * math.cos(TAU * i / 7), 0.7 * (1 + 0.1 * math.sin(i * 1.9)) * math.sin(TAU * i / 7)) for i in range(7)]
p.prism(rounded(pts, 0.14, n=3, closed=True), -0.06, 0.2, bevel=0.06, axis='y')
p.paint_fn(lambda q, n: n.y > 0.6, 0xe2f5fd)
p.paint_fn(lambda q, n: n.y > 0.6 and abs((q.x * 0.9 + q.z * 1.2) % 0.85 - 0.3) < 0.045 + 0.02 * math.sin(q.x * 6), 0xffffff)

# ---- mountain ----
PK = 7.0


def peak(a, t):
    if t >= 0.999:
        return (0, -0.4, 0)
    u = min(1, t / 0.97)
    r = 5.0 * (0.1 * math.sin(min(1, u * 5) * math.pi / 2) * (1 - u) + u ** 1.15) if u > 0 else 0
    ridge = abs(math.sin(a * 2.5 + 0.35 * math.sin(u * 5))) ** 1.4
    r *= 1 - 0.17 * ridge * smooth(0.1, 0.5, u) + ripple(a, (3, 0.05, 1))
    y = PK * (1 - (u ** 1.35 if u < 0.08 else u - 0.08 + 0.08 ** 1.35) * 1.05) if u < 1 else -0.4
    return (r * math.sin(a) + 0.35 * (1 - u), y, r * math.cos(a) * 0.8)


p.layer('peak', base=0xaab4e2).soft()
p.shell(peak, seg=60, rows=20)
p.paint_fn(lambda q, n: q.y < 0.9 + 0.3 * math.sin(math.atan2(q.x, q.z) * 5), 0xccd4f3)
p.layer('peaksnow', base=SNOW).soft()
p.coat(peak, lambda a: 0.42 + 0.085 * math.sin(a * 7 + 0.4) + 0.05 * math.sin(a * 11 + 2) + 0.03 * math.sin(a * 3), seg=84, rows=12, h=0.17, lip=0.02)
p.paint_fn(lambda q, n: n.y < 0.1, SNOW_D)

# ---- the button pictures ----
p.layer('flake', base=0xd4ecff).soft()
C = 1.05
for i in range(6):
    a = TAU * i / 6 + math.pi / 2
    P = lambda r, s=0: (r * math.cos(a) - s * math.sin(a), C + r * math.sin(a) + s * math.cos(a), 0)
    p.tube([P(0), P(0.5), P(0.9)], [0.13, 0.12, 0.12], rseg=10)
    b = P(0.92)
    p.shell(lambda an, t, b=b: (b[0] + 0.15 * math.sin(t * math.pi) * math.sin(an), b[1] + 0.15 * math.cos(t * math.pi), 0.15 * math.sin(t * math.pi) * math.cos(an)), 14, 9)
    for s in (-1, 1):
        p.tube([P(0.48), P(0.62, s * 0.13), P(0.74, s * 0.25)], [0.09, 0.088, 0.085], rseg=9)
        b = P(0.755, s * 0.265)
        p.shell(lambda an, t, b=b: (b[0] + 0.1 * math.sin(t * math.pi) * math.sin(an), b[1] + 0.1 * math.cos(t * math.pi), 0.1 * math.sin(t * math.pi) * math.cos(an)), 12, 7)
p.shell(lambda an, t: (0.25 * math.sin(t * math.pi) * math.sin(an), C + 0.25 * math.cos(t * math.pi), 0.2 * math.sin(t * math.pi) * math.cos(an)), 20, 12)
p.paint_fn(lambda q, n: math.hypot(q.x, q.y - C) < 0.17 and q.z > 0, 0xffffff)

p.layer('aurora', base=0x7af0c0).soft()
GREEN, TEAL, PINK, VIO = 0x8ff5b4, 0x63dcd2, 0xf7a4dc, 0xb596f7


def ribbon(x0, z, w, y0, h, ph, amp):
    n, m, verts, faces = 26, 5, [], []
    for d in (0.05, -0.05):
        for i in range(n + 1):
            u = i / n
            x = x0 + w * (u - 0.5)
            base = y0 + amp * math.sin(u * 6.2 + ph) + 0.16 * math.sin(u * 3 + ph)
            top = h * (0.75 + 0.25 * math.sin(u * 9 + ph * 2)) * math.sin(math.pi * (0.015 + 0.97 * u)) ** 0.6
            for j in range(m + 1):
                v = j / m
                verts.append((x + 0.16 * v, base + top * v, z + d + 0.12 * math.sin(u * 8 + ph)))
    k = (n + 1) * (m + 1)
    g = lambda i, j: i * (m + 1) + j
    for i in range(n):
        for j in range(m):
            q = (g(i, j), g(i + 1, j), g(i + 1, j + 1), g(i, j + 1))
            faces += [q, tuple(t + k for t in reversed(q))]
        for j in (0, m):
            faces.append((g(i, j), g(i, j) + k, g(i + 1, j) + k, g(i + 1, j)))
    for i in (0, n):
        for j in range(m):
            faces.append((g(i, j), g(i, j + 1), g(i, j + 1) + k, g(i, j) + k))
    p.mesh(verts, faces)
    return lambda x: (y0 + amp * math.sin(((x - x0) / w + 0.5) * 6.2 + ph) + 0.16 * math.sin(((x - x0) / w + 0.5) * 3 + ph))


f1 = ribbon(-0.04, 0.3, 1.55, 0.62, 0.62, 0.4, 0.08)
f2 = ribbon(0.06, 0.14, 1.5, 1.02, 0.66, 1.7, 0.09)
p.paint_fn(lambda q, n: q.y > f1(q.x) + 0.24, TEAL)
p.paint_fn(lambda q, n: q.y > f1(q.x) + 0.42, VIO)
p.paint_fn(lambda q, n: q.z < 0.3 + 0.12 * math.sin(((q.x + 0.04) / 1.55 + 0.5) * 8 + 0.4) - 0.09 and q.y > 0.9, PINK)
p.paint_fn(lambda q, n: q.z < 0.3 + 0.12 * math.sin(((q.x + 0.04) / 1.55 + 0.5) * 8 + 0.4) - 0.09 and q.y > f2(q.x) + 0.34, VIO)
p.layer('aurorasky', base=0x33429a).soft()
p.lathe(rounded([(0, -0.08), (1.02, -0.08), (1.02, 0.08), (0, 0.08)], 0.06, n=3), pos=(0, 1.0, 0), rot=(90, 0, 0), seg=48)
p.paint_fn(lambda q, n: any((abs(q.x - x) * 1.0) ** 0.7 + (abs(q.y - y)) ** 0.7 < r ** 0.7 for x, y, r in ((-0.6, 1.5, 0.1), (0.5, 1.66, 0.12), (0.0, 1.8, 0.08), (0.78, 1.28, 0.08), (-0.8, 1.05, 0.08))), 0xfff2b0)
p.layer('aurorahill', base=SNOW).soft()
lo = lambda x: 1.0 - math.sqrt(max(0.0, 0.93 ** 2 - x * x))
hi = lambda x: 0.4 + 0.1 * math.sin(x * 3.4 + 0.6)
xs = [-0.76 + 1.52 * i / 24 for i in range(25)]
p.prism([(x, lo(x)) for x in xs] + [(x, max(lo(x) + 0.02, hi(x))) for x in reversed(xs)], 0.0, 0.42, bevel=0.03)
p.paint_fn(lambda q, n: q.y < hi(q.x) - 0.17 + 0.04 * math.sin(q.x * 6), SNOW_S)

p.layer('skin')
p.extras['outline'] = 0.025
p.build()
