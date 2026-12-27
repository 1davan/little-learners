"""Follow the footprints (lessons/tracks.js): the leafy hiding place and the home toy's ground. One layer per piece, leaves
painted white and grey (tinted in game).
  skin       the home toy's ground: a round cake of soft mud with a rolled lip, 2 wide, top at y 0.3
  turf       the plump grass rim round that cake (tinted)
  leaf       one big curtain leaf. It grows from the origin, leans out a little (+z) and curls over inward (-z) to a tip that
             flips up again, 1.9 tall: nine in a ring of radius 0.86 close into a green bud with a tuft on top. Turned about
             its own x axis it folds down outward.
  tuft       arching leaves for the edge of the mud, about 1.6 wide and 0.8 tall (tinted)
  vein       that leaf's raised veins, both sides (tinted); same origin
  collar     a low ruff of small leaves round the foot of the bud, radius 0.8 to 1.5 (hides where the big ones grow)
  bloom      a five-petal flower, 0.5 wide, facing up (petals tinted); bloomeye: its yellow heart"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from landkit import Land, ripple, smooth, rounded, TAU
from mathutils import Vector

MUD, MUD_D, MUD_L = 0xcf9f72, 0xa97c58, 0xdeb488
G1, G2, G3 = 0xffffff, 0xe6e8e2, 0xc4cbc2

p = Land('prop_tracks', base=MUD, target_faces=3000)

# ---- the home toy's ground ----
p.soft()
prof = rounded([(0, 0), (0.98, 0.0), (1.02, 0.2), (0.93, 0.32), (0.84, 0.29), (0, 0.3)], 0.06)
p.lathe(prof, seg=40)
p.paint_fn(lambda q, n: n.y < 0.35 or q.y < 0.12, MUD_D)
p.layer('turf', base=G1).soft()


def rim(a, t):
    b = TAU * t
    R = 0.95 + 0.012 * math.sin(a * 5)
    k = 1 + 0.16 * math.sin(a * 13) + 0.1 * math.sin(a * 7 + 1)
    return ((R + 0.12 * k * math.cos(b)) * math.sin(a), 0.235 + 0.1 * k * math.sin(b), (R + 0.12 * k * math.cos(b)) * math.cos(a))


V, F, NA, NB = [], [], 64, 8
for i in range(NA):
    for j in range(NB):
        V.append(rim(TAU * i / NA, j / NB))
for i in range(NA):
    for j in range(NB):
        a, b = i * NB + j, ((i + 1) % NA) * NB + j
        c, d = ((i + 1) % NA) * NB + (j + 1) % NB, i * NB + (j + 1) % NB
        F.append((a, b, c, d))
p.mesh(V, F)
p.paint_fn(lambda q, n: n.y < 0.05, G3)


# ---- a broad curling leaf ----
def blend(keys, x):
    for (x0, y0), (x1, y1) in zip(keys, keys[1:]):
        if x <= x1:
            t = (x - x0) / (x1 - x0)
            return y0 + (y1 - y0) * t * t * (3 - 2 * t)
    return keys[-1][1]


class Curl:
    """The middle line of a leaf (its lean from upright in degrees at each u, + = inward, -z) and its width along it."""

    def __init__(self, L, w, lean, base_w, cup, lobes=0, notch=0.0, at=(0, 0, 0), az=0.0, thick=0.05):
        self.w, self.base_w, self.cup, self.lobes, self.notch, self.at, self.thick = w, base_w, cup, lobes, notch, at, thick
        self.ca, self.sa = math.cos(az), math.sin(az)
        M = self.M = 60
        self.sp, y, z = [(0.0, 0.0, math.radians(lean[0][1]))], 0.0, 0.0
        for i in range(M):
            th = math.radians(blend(lean, (i + 0.5) / M))
            y += math.cos(th) * L / M; z -= math.sin(th) * L / M
            self.sp.append((y, z, th))

    def spine(self, u):
        k = min(self.M, max(0, u * self.M)); i = min(self.M - 1, int(k)); f = k - i
        return tuple(self.sp[i][q] + (self.sp[i + 1][q] - self.sp[i][q]) * f for q in range(3))

    def width(self, u):
        body = math.sin(math.pi * min(1.0, 0.1 + 0.9 * u ** 0.86)) ** 0.7
        r = max(body * smooth(-0.25, 0.4, u), self.base_w * (1 - smooth(0.05, 0.4, u)))
        if self.lobes:                                                  # rounded lobes with a cut between them
            q = abs(math.sin(math.pi * u * self.lobes))
            r *= 1 - self.notch * (1 - q ** 0.55) * smooth(0.12, 0.3, u) * (1 - smooth(0.86, 0.97, u))
        return max(0.014, self.w * r)

    def pt(self, u, v, d):
        """u along, v across (-1..1), d out from the leaf along its own normal (its back, the outside of the bud, is +)"""
        y, z, th = self.spine(u)
        ww = self.width(u)
        inn = self.cup * ww * v * v - 0.05 * ww * math.exp(-(v / 0.22) ** 2) * -1
        oy, oz = math.sin(th), math.cos(th)
        X, Y, Z = ww * v * (1 - 0.08 * v * v), y + oy * (d - inn), z + oz * (d - inn)
        return (self.at[0] + X * self.ca + Z * self.sa, self.at[1] + Y, self.at[2] - X * self.sa + Z * self.ca)

    def blade(self, nu, nv):
        verts, faces = [], []
        us, vs = [k / nu for k in range(nu + 1)], [-1 + 2 * s / nv for s in range(nv + 1)]
        for d in (self.thick / 2, -self.thick / 2):
            for u in us:
                for v in vs:
                    verts.append(self.pt(u, v, d * (1 - 0.7 * abs(v) ** 4)))
        n, m = len(vs), len(us) * len(vs)
        g = lambda k, s: k * n + s
        for k in range(nu):
            for s in range(nv):
                q = (g(k, s), g(k + 1, s), g(k + 1, s + 1), g(k, s + 1))
                faces += [q, tuple(i + m for i in reversed(q))]
            for s in (0, nv):
                q = (g(k, s), g(k, s) + m, g(k + 1, s) + m, g(k + 1, s))
                faces.append(q if s == 0 else q[::-1])
        for k in (0, nu):
            for s in range(nv):
                q = (g(k, s), g(k, s + 1), g(k, s + 1) + m, g(k, s) + m)
                faces.append(q if k == 0 else q[::-1])
        p.mesh(verts, faces)

    def ridge(self, line, w0, w1, h, side=1):
        """a raised vein along (u, v) points on the back (side 1) or the front (-1) of the leaf"""
        verts, faces, n = [], [], len(line)
        t0 = self.thick / 2
        for i, (u, v) in enumerate(line):
            a = Vector(self.pt(u, v, side * (t0 * 0.8)))
            b = Vector(self.pt(*line[min(n - 1, i + 1)], side * (t0 * 0.8))) - Vector(self.pt(*line[max(0, i - 1)], side * (t0 * 0.8)))
            nrm = (Vector(self.pt(u, v, side * 0.1)) - Vector(self.pt(u, v, 0))).normalized()
            s = b.cross(nrm).normalized() * (w0 + (w1 - w0) * i / (n - 1))
            verts += [tuple(a - s), tuple(a + nrm * h * (1 - 0.5 * i / (n - 1))), tuple(a + s)]
        for i in range(n - 1):
            a, b = i * 3, i * 3 + 3
            faces += [(a, a + 1, b + 1, b), (a + 1, a + 2, b + 2, b + 1)]
        p.mesh(verts, [f[::-1] for f in faces])


big = dict(L=2.55, w=0.74, lean=[(0, -30), (0.3, 0), (0.68, 60), (0.84, 58), (1, -12)], base_w=0.62, cup=0.26, lobes=4.5, notch=0.2)
C = Curl(**big)
p.layer('leaf', base=G1).soft()
C.blade(18, 6)


def uv(q):
    best = min(range(61), key=lambda i: (C.spine(i / 60)[0] - q.y) ** 2 + (C.spine(i / 60)[1] - q.z) ** 2)
    return best / 60, q.x / C.width(best / 60)


def back(q, n):
    th = C.spine(uv(q)[0])[2]
    return n.y * math.sin(th) + n.z * math.cos(th) > 0


p.paint_fn(lambda q, n: back(q, n), 0xe9efe4)
p.paint_fn(lambda q, n: uv(q)[0] < 0.17, G3)
p.layer('vein', base=G1).soft()
for side in (1, -1):
    C.ridge([(i / 12 * 0.97, 0) for i in range(13)], 0.05, 0.014, 0.03, side)
    for u0, r in ((0.2, 0.74), (0.37, 0.8), (0.54, 0.78), (0.7, 0.66)):
        for s in (-1, 1):
            C.ridge([(u0, 0), (u0 + 0.06, s * r * 0.5), (u0 + 0.13, s * r)], 0.026, 0.008, 0.02, side)

# ---- the ruff ----
p.layer('collar', base=G1).soft()
for i in range(15):
    a = TAU * i / 15 + 0.07 * math.sin(i * 5)
    up = i % 2
    R = 0.94 if up else 0.86
    Curl(0.62 + 0.06 * math.sin(i * 2.3) - 0.06 * up, 0.24, [(0, 42 if up else 62), (1, 118 if up else 112)], 0.5, 0.16, at=(R * math.sin(a), 0.0, R * math.cos(a)), az=a + math.pi, thick=0.04).blade(5, 2)
p.paint_fn(lambda q, n: math.hypot(q.x, q.z) < 1.02, G3)
p.paint_fn(lambda q, n: n.y < 0, G3)

# ---- a tuft of arching leaves for the edge of the mud (light: two dozen of them stand round the sheet) ----
p.layer('tuft', base=G1).soft()
for i in range(9):
    a = TAU * i / 9 + 0.2 * math.sin(i * 7)
    inner = i % 3 == 0
    Curl(0.95 if inner else 1.15 + 0.12 * math.sin(i * 3.1), 0.17, [(0, -8 if inner else -28), (1, -48 if inner else -112)], 0.35, 0.3, at=(0.05 * math.sin(a), 0.0, 0.05 * math.cos(a)), az=a, thick=0.035).blade(5, 2)
p.paint_fn(lambda q, n: math.hypot(q.x, q.z) < 0.3, G3)
p.paint_fn(lambda q, n: n.y < 0, G3)

# ---- a flower ----
p.layer('bloom', base=0xffffff).soft()
for i in range(5):
    a = TAU * i / 5
    p.shell(lambda b, t, a=a: (lambda x, y, z: (x * math.cos(a) + z * math.sin(a), y, -x * math.sin(a) + z * math.cos(a)))(
        0.115 * math.sin(t * math.pi) * math.sin(b) * (1 + 0.25 * math.cos(b)), 0.09 + 0.035 * math.cos(t * math.pi) + 0.05 * (0.5 + 0.5 * math.cos(b)) * math.sin(t * math.pi), 0.155 + 0.13 * math.sin(t * math.pi) * math.cos(b)), 10, 6)
p.paint_fn(lambda q, n: math.hypot(q.x, q.z) < 0.13, 0xe2d2dc)
p.layer('bloomeye', base=0xffd65a).soft()
p.shell(lambda b, t: (0.075 * math.sin(t * math.pi) * math.sin(b), 0.13 + 0.055 * math.cos(t * math.pi), 0.075 * math.sin(t * math.pi) * math.cos(b)), 10, 6)

p.layer('skin')
p.extras['outline'] = 0.02
p.build()
