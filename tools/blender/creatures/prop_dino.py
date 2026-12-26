"""Dino Island props: prop_dino_egg, prop_dino_nest, prop_dino_prints. (Build with: build.sh prop_dino)

egg     1.0 tall, on y = 0. The shell is plain white with evenly darker speckles, so it can be tinted (models/dinos.js,
        makeDinoEgg). Hidden layers: crack1..3 (each longer than the last; show them one on top of the other) and
        shell_top / shell_bottom, the same egg broken along the line of crack3, on bones 'top' and 'bottom'.
nest    a ring of woven twigs and tucked-in leaves round a clear hollow, 2.9 across.
prints  flat footprints, toes toward +z, centred on the origin, one hidden layer each: print_<kind>.
"""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import random
from dinokit import *

COCOA = 0x5b3a3e


# ==================== egg ====================
def egg():
    c = Dino('prop_dino_egg', base=0xffffff)
    c.extras['outline'] = 0.025
    H, W = 1.0, 0.395
    def prof(y):                                  # radius at height y: full below, drawn in above
        v = np.clip(y / H, 0, 1)
        return W * np.sqrt(np.clip(1 - (2 * v - 1) ** 2, 0, 1)) * (1.09 - 0.36 * (v - 0.2) * (v > 0.2) - 0.05 * (v < 0.2) * (0.2 - v) * 5)
    pv = np.linspace(0, 1, 160) ** 1.0
    ang = np.linspace(0, math.pi, 160)
    ys = 0.5 * H * (1 - np.cos(ang)); rs = prof(ys); rs[0] = rs[-1] = 0
    def shell(grow=0.0):                           # true distance to the profile, so walls have an even thickness
        A = np.stack([rs[:-1], ys[:-1]], 1); B = np.stack([rs[1:], ys[1:]], 1); AB = B - A; L2 = (AB * AB).sum(1)
        def f(P):
            q = np.stack([np.hypot(P[:, 0], P[:, 2]), P[:, 1]], 1)
            d = np.full(len(q), 1e9)
            for i in range(0, len(A)):
                t = np.clip(((q - A[i]) @ AB[i]) / L2[i], 0, 1)
                d = np.minimum(d, np.linalg.norm(q - A[i] - t[:, None] * AB[i], axis=1))
            ins = (q[:, 1] > 0) & (q[:, 1] < H) & (q[:, 0] < prof(q[:, 1]))
            return np.where(ins, -d, d) - grow
        return f
    EGG = shell()
    at = lambda a, y: arr((math.sin(a) * float(prof(arr([y]))[0]), y, math.cos(a) * float(prof(arr([y]))[0])))
    rnd = random.Random(5)
    sp = []
    for a, y, r in ((0.35, 0.72, 0.075), (-0.5, 0.86, 0.05), (-0.62, 0.36, 0.085), (0.55, 0.3, 0.055), (0.05, 0.16, 0.05), (1.25, 0.56, 0.08), (-1.4, 0.66, 0.07), (1.9, 0.26, 0.07),
                    (2.2, 0.78, 0.065), (2.95, 0.5, 0.085), (-2.3, 0.4, 0.075), (-2.1, 0.8, 0.05), (-2.9, 0.18, 0.055), (-1.5, 0.2, 0.05), (0.0, 0.46, 0.035), (0.95, 0.88, 0.04), (3.0, 0.9, 0.05)):
        sp.append((at(a, y), (r, r * 1.12, r)))
    SPECK = 0xd2d2d2
    c.part('egg', EGG, bones='body', voxel=0.034, tris=1300, paints=[(SPECK, spots(*sp), 0.05)])
    # ---- the line it breaks along ----
    LINE, N = 0.56, 11
    zz = zigzag(N, 0.052, 0.045)
    height = lambda a: LINE + float(zz(arr([[math.sin(a), 0, math.cos(a)]]))[0])
    def strip(pts, w):                             # a tapering dark ribbon lying just on the shell; pts = (angle, y)
        P = []
        for (a0, y0), (a1, y1) in zip(pts, pts[1:]):
            for k in range(4):
                P.append((a0 + (a1 - a0) * k / 4, y0 + (y1 - y0) * k / 4))
        P.append(pts[-1])
        n = len(P); V, F, NN = [], [], []
        X = arr([at(a, y) for a, y in P])
        for i in range(n):
            nn = normals(EGG, X[i:i + 1])[0]
            t = X[min(n - 1, i + 1)] - X[max(0, i - 1)]; t /= np.linalg.norm(t)
            s = np.cross(nn, t); u = i / (n - 1)
            half = w * (0.25 + 0.75 * min(1, 5 * min(u, 1 - u)))
            for k in (-1, 0, 1):
                q = settle(EGG, X[i:i + 1] + s * half * k, 3)[0]
                V.append(q + normals(EGG, arr([q]))[0] * (0.006 if k else 0.009)); NN.append(nn)
            if i:
                b = (i - 1) * 3
                for k in (0, 1):
                    F += [[b + k, b + k + 3, b + k + 4], [b + k, b + k + 4, b + k + 1]]
        V, F, NN = arr(V), np.array(F), arr(NN)
        if (np.cross(V[F[0][1]] - V[F[0][0]], V[F[0][2]] - V[F[0][0]]) @ NN[0]) < 0:
            F = F[:, ::-1]
        return V, F, NN
    step_ = 2 * math.pi / N / 2
    tip = lambda i: ((i / 2 - 0.045 * N) * 2 * math.pi / N, None)
    ring = [(a, height(a)) for a in [tip(i)[0] for i in range(-N, N + 1)]]      # every corner of the zigzag, all the way round
    mid = min(range(len(ring)), key=lambda i: abs(ring[i][0]))
    branch = lambda i, up: [ring[mid + i], (ring[mid + i][0] + 0.09 * up, ring[mid + i][1] + 0.085 * abs(up)), (ring[mid + i][0] - 0.03, ring[mid + i][1] + 0.16 * abs(up))]
    down = lambda i, k: [ring[mid + i], (ring[mid + i][0] + 0.1 * k, ring[mid + i][1] - 0.08), (ring[mid + i][0] - 0.02 * k, ring[mid + i][1] - 0.15)]
    c.ribbon('crack1', *strip(ring[mid - 1:mid + 3], 0.013), COCOA)
    c.ribbon('crack2', *strip(ring[mid - 4:mid], 0.015), COCOA)
    c.ribbon('crack2', *strip(ring[mid + 2:mid + 5], 0.015), COCOA)
    c.ribbon('crack2', *strip(branch(0, 1), 0.011), COCOA)
    c.ribbon('crack3', *strip(ring[mid + 4:] , 0.016), COCOA)
    c.ribbon('crack3', *strip(ring[:mid - 3], 0.016), COCOA)
    c.ribbon('crack3', *strip(down(1, 1), 0.012), COCOA)
    c.ribbon('crack3', *strip(down(-3, -1), 0.012), COCOA)
    c.ribbon('crack3', *strip(branch(3, 1), 0.011), COCOA)
    # ---- the two halves ----
    IN = shell(-0.036); wall = sub(0.01, EGG, IN)
    edge = lambda P: P[:, 1] - LINE - zz(P)
    inside = solid(shell(-0.018))
    for name, side, bone in (('shell_top', -1, 'top'), ('shell_bottom', 1, 'bottom')):
        c.layer_part(name, name, sub(0.008, wall, lambda P, s=side: -s * edge(P)), bone, 0xffffff, voxel=0.018, tris=1000, paints=[(SPECK, spots(*sp), 0.055), (0xffe6bd, inside)])
    c.bone('body', (0, 0.1, 0), (0, 0.8, 0))
    c.bone('top', (0, LINE, 0), (0, LINE + 0.4, 0), parent='body')
    c.bone('bottom', (0, 0, 0), (0, 0.4, 0), parent='body')
    c.anchor('top', (0, H, 0), 'body')
    c.build()


# ==================== nest ====================
def nest():
    TW = [0x9a6a43, 0xb58453, 0x7d5238, 0xc79a63]
    LEAF = [0x74b54a, 0x5a9c45, 0x9cc95a]
    c = Dino('prop_dino_nest', base=TW[0])
    c.extras['outline'] = 0.02
    RR = 1.17                                       # the ring's centre line; clear inside to 0.92
    def bowl(P):
        r = np.hypot(P[:, 0], P[:, 2])
        a = np.arctan2(P[:, 0], P[:, 2])
        rim = np.sqrt(((r - RR) / 1.0) ** 2 + ((P[:, 1] - 0.18) / 1.0) ** 2) - 0.2 - 0.012 * np.sin(a * 9)
        floor = np.maximum(r - RR, np.abs(P[:, 1] - 0.06) - 0.05)
        k = 0.12; h = np.maximum(k - np.abs(rim - floor), 0) / k
        return np.minimum(rim, floor) - h * h * k * 0.25
    BOWL = floor_flat(bowl, y=0.008, k=0.05)
    straw = lambda P, N: np.maximum(np.hypot(P[:, 0], P[:, 2]) - 0.96, 0.4 - N[:, 1])
    c.part('bowl', BOWL, bones='body', voxel=0.05, tris=900, base=0x6f4833, paints=[(0xe8c988, straw, 0.12)])
    rnd = random.Random(4)
    for i in range(12):                             # loose straws on the bed
        a, r, t = 2 * math.pi * i / 12 + rnd.uniform(-0.2, 0.2), rnd.uniform(0.3, 0.72), rnd.uniform(0, math.pi)
        p = arr((math.sin(a) * r, 0.112, math.cos(a) * r)); d = arr((math.sin(t), 0, math.cos(t))) * rnd.uniform(0.1, 0.17)
        c.part('straw%d' % i, tube([p - d, p + (0.02, 0.006, -0.02), p + d], [0.014, 0.018, 0.012], 6), bones='body', voxel=0.016, tris=36, base=(0xf6deA2, 0xd9b36a)[i % 2])
    rnd = random.Random(11)
    # twigs: each lies along the ring, climbing over its neighbours, ends poking out a little
    k = 0
    for lay, (rad, y, n, r0) in enumerate(((1.36, 0.11, 8, 0.05), (1.0, 0.24, 7, 0.036), (1.34, 0.26, 9, 0.045), (1.17, 0.375, 9, 0.045), (1.27, 0.35, 7, 0.036), (1.07, 0.34, 6, 0.033))):
        for i in range(n):
            a0 = 2 * math.pi * (i + rnd.uniform(-0.12, 0.12)) / n + lay * 0.5
            L = 2 * math.pi / n * rnd.uniform(0.62, 0.8)
            tilt = rnd.choice((-1, 1)) * rnd.uniform(0.05, 0.1)
            pts = []
            for j in range(5):
                u = j / 4 - 0.5
                rr = rad + (0.1 if lay != 1 and lay != 5 else -0.0) * (2 * u) ** 4 * (1 if rnd.random() < 0.8 else 0.4) + 0.01 * rnd.uniform(-1, 1)
                pts.append((math.sin(a0 + u * 2 * L) * rr, max(r0 + 0.01, y + tilt * 2 * u + 0.012 * rnd.uniform(-1, 1)), math.cos(a0 + u * 2 * L) * rr))
            r = r0 * rnd.uniform(0.85, 1.1)
            c.part('twig%d' % k, tube(pts, [r * 0.8, r, r * 1.08, r, r * 0.7], 12), bones='body', voxel=0.034 if r0 > 0.04 else 0.028, tris=52, base=TW[(k * 3 + lay) % 4], paints=[
                (0xe2bd84, lambda P, N, e0=arr(pts[0]), e1=arr(pts[-1]), r=r: np.minimum(np.linalg.norm(P - e0, axis=1), np.linalg.norm(P - e1, axis=1)) - r * 0.95)])
            k += 1
    # leaves tucked between them, tips outward
    for i in range(11):
        a = 2 * math.pi * (i + rnd.uniform(-0.2, 0.2)) / 11 + 0.15
        big = rnd.uniform(0.85, 1.15)
        R = lambda r, y, s=0.0: (math.sin(a) * r + math.cos(a) * s, y, math.cos(a) * r - math.sin(a) * s)
        sw = rnd.choice((-1, 1)) * rnd.uniform(0.06, 0.14)
        pts = [R(1.2, 0.4), R(1.2 + 0.13 * big, 0.45, sw * 0.4), R(1.2 + 0.28 * big, 0.4, sw), R(1.2 + 0.4 * big, 0.29, sw * 1.5)]
        lf = Leaf(pts, [0.035, 0.105 * big, 0.1 * big, 0.018], [0.022, 0.026, 0.024, 0.018], face=(0, 1, 0))
        col = LEAF[i % 3]
        c.part('leaf%d' % i, lf, bones='body', voxel=0.026, tris=84, base=col)
    c.bone('body', (0, 0.05, 0), (0, 0.4, 0))
    c.anchor('hollow', (0, 0.12, 0), 'body')
    c.build()


# ==================== footprints ====================
def loops(f, h=0.012, ext=0.75):
    """the outlines of a flat shape f(P) < 0 (x, z), as smooth closed rings of evenly spaced points"""
    n = int(2 * ext / h) + 1
    ax = np.linspace(-ext, ext, n)
    X, Z = np.meshgrid(ax, ax, indexing='ij')
    D = f(np.stack([X.ravel(), 0 * X.ravel(), Z.ravel()], 1)).reshape(n, n)
    cut = lambda i, j, k: (i, j, k)                # an edge of the grid: from (i, j), along x (k = 0) or z (k = 1)
    def pt(e):
        i, j, k = e
        a, b = D[i, j], D[i + (k == 0), j + (k == 1)]
        t = a / (a - b)
        return arr([ax[i] + (t * h if k == 0 else 0), ax[j] + (t * h if k == 1 else 0)])
    nxt = {}
    for i in range(n - 1):
        for j in range(n - 1):
            c = [D[i, j] < 0, D[i + 1, j] < 0, D[i + 1, j + 1] < 0, D[i, j + 1] < 0]
            if all(c) or not any(c):
                continue
            e = [cut(i, j, 0), cut(i + 1, j, 1), cut(i, j + 1, 0), cut(i, j, 1)]      # the cell's four sides, in order
            ins = [k for k in range(4) if c[k] and not c[(k + 1) % 4]]; outs = [k for k in range(4) if not c[k] and c[(k + 1) % 4]]
            for p, q in zip(ins, outs if len(ins) == 1 else outs[::-1]):
                nxt[e[p]] = e[q]                    # walk with the inside on one hand
    out = []
    while nxt:
        s = next(iter(nxt)); ring = []; e = s
        while e in nxt:
            ring.append(pt(e)); e = nxt.pop(e)
        R = arr(ring)
        if len(R) < 8:
            continue
        L = np.r_[0, np.cumsum(np.linalg.norm(np.roll(R, -1, 0) - R, axis=1))]
        m = max(18, int(L[-1] / 0.028)); u = np.linspace(0, L[-1], m, endpoint=False); C = np.vstack([R, R[:1]])
        out.append(np.stack([np.interp(u, L, C[:, 0]), np.interp(u, L, C[:, 1])], 1))
    return out


def cushion(f):
    """a flat shape as a low soft cushion: a darker sloping rim and a pale top -> [(V, F, N, colour)]"""
    from mathutils.geometry import tessellate_polygon
    from mathutils import Vector
    g2 = lambda Q: f(np.stack([Q[:, 0], 0 * Q[:, 0], Q[:, 1]], 1))
    def grad2(Q, e=0.006):
        g = np.stack([g2(Q + (e, 0)) - g2(Q - (e, 0)), g2(Q + (0, e)) - g2(Q - (0, e))], 1)
        return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
    res = []
    for R in loops(f):
        G2 = grad2(R)
        for _ in range(2):                          # (even directions at the narrow tips)
            G2 = (np.roll(G2, 1, 0) + 2 * G2 + np.roll(G2, -1, 0)); G2 /= np.linalg.norm(G2, axis=1, keepdims=True)
        size = np.ptp(R, axis=0).min()
        w = min(0.05, size * 0.2)
        rows = [(0.0, 0.0, 0.25), (w * 0.35, 0.02, 0.6), (w * 0.75, 0.03, 0.95), (w, 0.031, 1.0)]
        V, N, F, m = [], [], [], len(R)
        for d, y, up in rows:
            q = R - G2 * d
            V.append(np.stack([q[:, 0], np.full(m, y), q[:, 1]], 1))
            nn = np.stack([G2[:, 0] * (1 - up), np.full(m, up), G2[:, 1] * (1 - up)], 1); N.append(nn / np.linalg.norm(nn, axis=1, keepdims=True))
        for r in range(len(rows) - 1):
            for i in range(m):
                a, b = r * m + i, r * m + (i + 1) % m
                F += [[a, b, b + m], [a, b + m, a + m]]
        top = V[-1]
        T = np.array(tessellate_polygon([[Vector((p[0], p[2], 0)) for p in top]]), int)
        up = lambda V, F: np.array([t if np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]])[1] > 0 else t[::-1] for t in F])
        VV = np.concatenate(V)
        res.append((VV, up(VV, np.array(F)), np.concatenate(N), 0xcfcfcf))
        res.append((top.copy(), up(top, T), np.tile(arr([0, 1, 0]), (m, 1)), 0xffffff))
    return res


def prints():
    c = Dino('prop_dino_prints', base=0xffffff)
    c.extras['outline'] = 0.0
    e2 = lambda x, z, rx, rz, deg=0: (lambda P: _ell2(P, x, z, rx, rz, deg))
    def _ell2(P, x, z, rx, rz, deg):
        a = math.radians(deg); X, Z = P[:, 0] - x, P[:, 2] - z
        u, v = X * math.cos(a) - Z * math.sin(a), X * math.sin(a) + Z * math.cos(a)
        k0 = np.hypot(u / rx, v / rz); k1 = np.hypot(u / rx ** 2, v / rz ** 2)
        return np.where(k0 < 1e-4, -min(rx, rz), k0 * (k0 - 1) / np.maximum(k1, 1e-9))
    def line2(pts, w):                              # a stroke through (x, z) points, half-width at each
        t = tube([(x, 0, z) for x, z in pts], w, 14)
        return lambda P: t(P * arr([1, 0, 1]))
    pair = lambda f: both(f)
    def toe(x0, z0, x1, z1, w0, w1, claw=0):        # a thick toe that narrows, with an optional claw point ahead of it
        f = line2([(x0, z0), ((x0 + x1) / 2, (z0 + z1) / 2), (x1, z1)], [w0, (w0 + w1) / 2 * 1.08, w1])
        if not claw:
            return f
        d = arr([x1 - x0, z1 - z0]); d /= np.linalg.norm(d)
        a, b = arr([x1, z1]) + d * (w1 + 0.035), arr([x1, z1]) + d * (w1 + 0.035 + claw)
        return U(0, f, line2([tuple(a), tuple(b)], [w1 * 0.62, 0.012]))
    K = 0.05
    shapes = {
        # three great toes in a fan, a claw on each
        'rex': U(K, e2(0, -0.2, 0.17, 0.17), toe(0, -0.12, 0, 0.27, 0.13, 0.085, 0.09), pair(toe(0.08, -0.14, 0.26, 0.14, 0.12, 0.075, 0.085))),
        # a round pad with three round toes standing off it
        'trike': U(0, e2(0, -0.09, 0.27, 0.235), e2(0, 0.265, 0.095, 0.085), pair(e2(0.225, 0.2, 0.085, 0.08, -35))),
        # a long egg-shaped sole, two blunt hooves
        'stego': U(0, e2(0, -0.11, 0.185, 0.27), pair(e2(0.115, 0.26, 0.095, 0.105, 12))),
        # a huge round disc with five little nails round the front
        'longneck': U(0, e2(0, -0.05, 0.37, 0.36), *[e2(math.sin(a) * 0.46, -0.06 + math.cos(a) * 0.45, 0.07, 0.048, math.degrees(a)) for a in (-0.94, -0.47, 0, 0.47, 0.94)]),
        # rex's print, small, round and clawless
        'dinobaby': U(0.04, e2(0, -0.08, 0.12, 0.105), toe(0, -0.04, 0, 0.14, 0.066, 0.06), pair(toe(0.05, -0.05, 0.145, 0.085, 0.062, 0.055))),
        # a little bird: three thin toes and one behind
        'pip': U(0.02, toe(0, -0.03, 0, 0.27, 0.042, 0.03), pair(toe(0, -0.03, 0.19, 0.17, 0.042, 0.03)), toe(0, -0.03, 0, -0.21, 0.042, 0.03), e2(0, -0.03, 0.06, 0.06)),
        # a broad kidney pad under five toes
        'bear': U(0, sub(0.06, U(0.12, e2(0, -0.12, 0.25, 0.15), pair(e2(0.12, -0.14, 0.14, 0.14))), e2(0, -0.34, 0.12, 0.1)), e2(0, 0.17, 0.066, 0.078), pair(e2(0.155, 0.135, 0.062, 0.074, 14)), pair(e2(0.315, 0.045, 0.054, 0.064, 34))),
        # a long hind foot with four small toes
        'bunny': U(0, U(0.1, e2(0, -0.17, 0.115, 0.18), e2(0, 0.0, 0.13, 0.13)), pair(e2(0.052, 0.225, 0.045, 0.066, 4)), pair(e2(0.142, 0.15, 0.041, 0.06, 18))),
        # a web: a scalloped fan
        'duck': None,
    }
    tri = line2([(0, -0.24), (0, 0.26)], [0.05, 0.05])
    def web(P):
        x, z = np.abs(P[:, 0]), P[:, 2] + 0.25
        a = np.arctan2(x, z); r = np.hypot(x, z)
        edge = 0.47 + 0.05 * np.cos(a * 2 * math.pi / 0.56)         # toes at 0 and at 0.56 rad, dipping between
        return np.maximum((r - edge) * 0.9, r * np.sin(a - 0.6))
    shapes['duck'] = U(0.03, web, pair(line2([(0, -0.25), (0.24, 0.12)], [0.045, 0.045])), tri)
    for kind, s2 in shapes.items():
        for V, F, N, col in cushion(s2):
            c.ribbon('print_' + kind, V, F, N, col)
    c.part('none', ell((0, -0.3, 0), (0.02, 0.02, 0.02)), bones='body', voxel=0.01, tris=20)   # (a model needs a skin; this one is under the ground)
    c.bone('body', (0, 0, 0), (0, 0.4, 0))
    c.build()


only = os.environ.get('LL_DINO')
for f in (egg, nest, prints):
    if not only or f.__name__ in only:
        f()
