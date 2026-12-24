"""
Clay: a second way to sculpt a Creature's body, on top of lib.py (which is unchanged).

lib.py melts metaballs into ONE skin. That is quick, but the smoothing rounds every form off, and an arm fused to the
flank drags it into a web when it lifts. Here the body is built from PARTS - head, body, each arm, each leg, a tail -
that are separate closed shells in the same mesh, like a jointed vinyl toy. A part turns about its joint without
pulling on its neighbour, and the game's ink outline draws a clean line where one part overlaps another.

Each part is a signed distance function (negative inside) made from the shapes below, so forms stay as crisp or as soft
as the blend says. Paint is cut into the mesh along the exact edge of each colour (triangles are split on the line), and
the normals come from the distance function, so shading is smooth whatever the triangle count.

    from clay import Clay, ell, cone, tube, leaf, U, sub
    c = Clay('bear', base=FUR)
    c.part('head', U(.2, ell((0, 1.7, 0), (.7, .6, .6)), ...), bones='head', tris=4500, paints=[(CREAM, disc(...))])
    c.part('arm', ..., bones='arm.R', mirror=True)        # built on the creature's right-hand side of x > 0, copied to x < 0
    c.bone(...); c.fit_face(...); c.build()

All functions take an (N, 3) array of game-space points. Paint functions take (points, normals): negative = painted.
"""
import math, os
import numpy as np
import bpy
from lib import Creature, G, hexcol


# ---------------- maths helpers ----------------
def arr(v):
    return np.asarray(v, float)


def rot(deg):
    """rotation matrix for game-space euler degrees (x, then y, then z)"""
    a, b, g = (math.radians(d) for d in deg)
    X = arr([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    Y = arr([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
    Z = arr([[math.cos(g), -math.sin(g), 0], [math.sin(g), math.cos(g), 0], [0, 0, 1]])
    return Z @ Y @ X


def step(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def catmull(pts, n=40):
    """n + 1 points along a smooth curve through pts, with the fractional control index of each"""
    P = [arr(p) for p in pts]
    E = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]
    out, idx = [], []
    for j in range(n + 1):
        u = j / n * (len(P) - 1)
        i = min(int(u), len(P) - 2)
        t = u - i
        a, b, c, d = E[i], E[i + 1], E[i + 2], E[i + 3]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        idx.append(u)
    return arr(out), arr(idx)


def soft_lerp(vals, u):
    """smooth interpolation of per-control-point values at fractional indices u"""
    return catmull([[v] for v in vals], 200)[0][:, 0][np.clip(np.round(arr(u) / (len(vals) - 1) * 200).astype(int), 0, 200)]


# ---------------- shapes (signed distances) ----------------
def ell(c, r, deg=(0, 0, 0)):
    c, r, R = arr(c), arr(r), rot(deg)
    def f(P):
        q = (P - c) @ R
        k0 = np.linalg.norm(q / r, axis=1)
        k1 = np.linalg.norm(q / (r * r), axis=1)
        return np.where(k0 < 1e-4, -r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-9))
    return f


def tube(pts, radii, n=40):
    """a round tube through pts (smooth curve), radius given at each point"""
    C, u = catmull(pts, n)
    Rr = np.maximum(soft_lerp(radii, u), 0.004)
    A, B, ra, rb = C[:-1], C[1:], Rr[:-1], Rr[1:]
    AB = B - A
    L2 = np.maximum((AB * AB).sum(1), 1e-12)
    def f(P):
        d = np.full(len(P), 1e9)
        for i in range(len(A)):
            t = np.clip(((P - A[i]) @ AB[i]) / L2[i], 0, 1)
            d = np.minimum(d, np.linalg.norm(P - A[i] - t[:, None] * AB[i], axis=1) - (ra[i] + (rb[i] - ra[i]) * t))
        return d
    return f


def cone(a, b, ra, rb=None):
    return tube([a, b], [ra, ra if rb is None else rb], 1)


def along(pts, n=60):
    """fn(P) -> (t in 0..1 along the curve, distance to it, index of the nearest sample)"""
    C, _ = catmull(pts, n)
    def f(P):
        best = np.full(len(P), 1e9); t = np.zeros(len(P))
        for i in range(n):
            ab = C[i + 1] - C[i]
            s = np.clip(((P - C[i]) @ ab) / max(1e-12, ab @ ab), 0, 1)
            d = np.linalg.norm(P - C[i] - s[:, None] * ab, axis=1)
            m = d < best
            best[m] = d[m]; t[m] = (i + s[m]) / n
        return t, best
    return f


class Leaf:
    """A flat soft blade along a curve (an ear): width and thickness at each control point, a face direction (the side
    that looks forward) at each point or one for all. dish = how deep the front is hollowed."""
    def __init__(self, pts, width, thick, face=(0, 0, 1), dish=0.0, dish_w=0.62, n=56):
        self.C, u = catmull(pts, n)
        self.W = np.maximum(soft_lerp(width, u), 0.006)
        self.H = np.maximum(soft_lerp(thick, u), 0.006)
        F = [face] * len(pts) if not hasattr(face[0], '__len__') else face
        N = np.stack([soft_lerp([f[k] for f in F], u) for k in range(3)], 1)
        T = np.gradient(self.C, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True)
        N = N - T * (N * T).sum(1, keepdims=True)
        N /= np.linalg.norm(N, axis=1, keepdims=True)
        self.T, self.N, self.S = T, N, np.cross(T, N)
        self.dish, self.dish_w = dish, dish_w

    def local(self, P):
        """u (across / half-width), v (front / half-thickness), t (0..1 along), a (overshoot past the ends)"""
        n = len(self.C)
        best = np.full(len(P), 1e9); t = np.zeros(len(P))
        for i in range(n - 1):
            ab = self.C[i + 1] - self.C[i]
            s = np.clip(((P - self.C[i]) @ ab) / (ab @ ab), 0, 1)
            d = np.linalg.norm(P - self.C[i] - s[:, None] * ab, axis=1)
            m = d < best
            best[m] = d[m]; t[m] = i + s[m]
        i = np.minimum(t.astype(int), n - 2); s = (t - i)[:, None]
        mix = lambda A: A[i] * (1 - s) + A[i + 1] * s
        C, S, N, T = mix(self.C), mix(self.S), mix(self.N), mix(self.T)
        w = self.W[i] * (1 - s[:, 0]) + self.W[i + 1] * s[:, 0]
        h = self.H[i] * (1 - s[:, 0]) + self.H[i + 1] * s[:, 0]
        q = P - C
        return (q * S).sum(1), (q * N).sum(1), t / (n - 1), (q * T).sum(1), w, h

    def __call__(self, P):
        x, z, t, a, w, h = self.local(P)
        if self.dish:
            k = np.clip(1 - (x / (w * self.dish_w)) ** 2, 0, 1) ** 2 * step(-0.2, 0.5, z / h) * step(0.0, 0.25, t) * step(1.0, 0.8, t)
            z = z + self.dish * k
        r = np.stack([w, h, np.minimum(w, h * 1.5)], 1)
        q = np.stack([x, z, a], 1)
        k0 = np.linalg.norm(q / r, axis=1)
        k1 = np.linalg.norm(q / (r * r), axis=1)
        return np.where(k0 < 1e-4, -r.min(1), k0 * (k0 - 1) / np.maximum(k1, 1e-9))

    def inner(self, w=0.6, t0=0.08, t1=0.94, power=0.5):
        """paint: the inner-ear panel, a clean lozenge that follows the ear on its front face only"""
        def g(P, Nn):
            x, z, t, a, ww, h = self.local(P)
            m = np.clip((t - t0) / (t1 - t0), 0, 1)
            half = w * np.maximum(np.sin(math.pi * m), 0) ** power
            return np.maximum(np.abs(x) / ww - half, -z / h * 0.8 - 0.0)
        return g


def U(k, *fs):
    """smooth union: k = how wide the shapes melt together (0 = a hard crease)"""
    def f(P):
        d = fs[0](P)
        for g in fs[1:]:
            e = g(P)
            if k > 0:
                h = np.maximum(k - np.abs(d - e), 0) / k
                d = np.minimum(d, e) - h * h * k * 0.25
            else:
                d = np.minimum(d, e)
        return d
    return f


def sub(k, f, g):
    """f with g carved away, the edge softened by k"""
    def r(P):
        d, e = f(P), -g(P)
        h = np.maximum(k - np.abs(d - e), 0) / k if k > 0 else 0
        return np.maximum(d, e) + h * h * k * 0.25
    return r


def floor_flat(f, y=0.012, k=0.13):
    """a flat sole with a rounded edge, a hair above the floor so its ink line never flickers through the ground"""
    return sub(k, f, lambda P: P[:, 1] - y)


def groove(f, a, b, depth, width):
    """a soft crease along the line a-b (between toes or fingers)"""
    a, b = arr(a), arr(b)
    ab = b - a
    def r(P):
        t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
        d = np.linalg.norm(P - a - t[:, None] * ab, axis=1)
        return f(P) + depth * np.exp(-(d / width) ** 2)
    return r


class Frame:
    """A local space for a paw: y runs along `along`, z faces `front`, x points to the side. f(shape) / p(paint) move
    something modelled at the origin there; at(p) gives the game-space point of a local one."""
    def __init__(self, origin, along, front=(0, 0, 1), size=1.0):
        y = arr(along) / np.linalg.norm(along)
        z = arr(front) - y * (arr(front) @ y)
        z /= np.linalg.norm(z)
        self.o, self.B, self.s = arr(origin), np.stack([np.cross(y, z), y, z], 1), size

    def f(self, g):
        return lambda P: g(((P - self.o) @ self.B) / self.s) * self.s

    def p(self, g):
        return lambda P, N: g(((P - self.o) @ self.B) / self.s, N @ self.B) * self.s

    def at(self, p):
        return tuple(float(v) for v in self.o + self.B @ (arr(p) * self.s))


def mirrored(f):
    return lambda P: f(P * arr([-1, 1, 1]))


def both(f):
    """f on the x > 0 side and its mirror image"""
    return lambda P: np.minimum(f(P), f(P * arr([-1, 1, 1])))


# ---------------- paint shapes (negative = painted) ----------------
def disc(c, r, deg=0.0, front=True, zmin=None):
    """an ellipse seen from the front (or the back): it lands on the surface as a clean curve"""
    a = math.radians(deg)
    def g(P, N):
        x, y = P[:, 0] - c[0], P[:, 1] - c[1]
        x, y = x * math.cos(a) + y * math.sin(a), -x * math.sin(a) + y * math.cos(a)
        d = (np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2) - 1) * min(r)
        side = N[:, 2] if front else -N[:, 2]
        d = np.maximum(d, 0.05 - side)
        return d if zmin is None else np.maximum(d, zmin - P[:, 2])
    return g


def solid(f):
    """paint whatever lies inside a shape"""
    return lambda P, N: f(P)


def off(f, gap=0.03):
    """only where the surface stands clear of this shape (keeps an inner ear off the skull)"""
    return lambda P, N: gap - f(P)


def Up(k, *gs):
    """a smooth union of paints"""
    return lambda P, N: U(k, *[(lambda Q, g=g: g(Q, N)) for g in gs])(P)


def both_p(g):
    m = arr([-1, 1, 1])
    return lambda P, N: np.minimum(g(P, N), g(P * m, N * m))


def every(*gs):
    """the overlap of paints"""
    return lambda P, N: np.max([g(P, N) for g in gs], axis=0)


def stroke(pts, w, n=24):
    """a brush line seen from the front: pts (x, y), half-width at each point"""
    C, u = catmull([(p[0], p[1]) for p in pts], n)
    Wd = soft_lerp(w, u)
    def g(P, N):
        d = np.full(len(P), 1e9)
        Q = P[:, :2]
        for i in range(n):
            ab = C[i + 1] - C[i]
            t = np.clip(((Q - C[i]) @ ab) / (ab @ ab), 0, 1)
            d = np.minimum(d, np.linalg.norm(Q - C[i] - t[:, None] * ab, axis=1) - (Wd[i] + (Wd[i + 1] - Wd[i]) * t))
        return np.maximum(d, 0.05 - N[:, 2])
    return g


# ---------------- paws ----------------
def paw3(w=0.15, l=0.15, d=0.13, toe=0.062, k=0.05):
    """a mitten paw with three soft fingers, modelled at the origin of a Frame (fingers toward +y, palm toward +z)"""
    x = w * 0.52
    return U(k, ell((0, 0, 0), (w, l, d)), ell((-x, l * 0.67, 0.01), (toe, toe * 1.16, d * 0.66)),
             ell((0, l * 0.84, 0.01), (toe, toe * 1.16, d * 0.66)), ell((x, l * 0.67, 0.01), (toe, toe * 1.16, d * 0.66)))


def pads3(frame, col, w=0.15, l=0.15, bean=0.033, palm=(0.085, 0.066)):
    """a palm pad and three finger pads"""
    x = w * 0.52
    return [(col, frame.p(disc((0, -l * 0.23), palm)), 0.036)] + [
        (col, frame.p(disc((dx, dy), (bean, bean * 1.12))), 0.025) for dx, dy in ((-x, l * 0.55), (0, l * 0.72), (x, l * 0.55))]


def foot3(w=0.195, h=0.125, l=0.25, toe=0.08, k=0.05):
    """a rounded foot with three toes (toes toward +z)"""
    x = w * 0.575
    return U(k, ell((0, h * 0.88, 0.02), (w, h, l)), ell((-x, toe * 1.06, l * 0.8), (toe, toe * 1.03, toe * 1.2)),
             ell((0, toe * 1.12, l * 0.96), (toe, toe * 1.1, toe * 1.2)), ell((x, toe * 1.06, l * 0.8), (toe, toe * 1.03, toe * 1.2)))


# ---------------- meshing ----------------
def grad(f, P, e=0.004):
    g = np.empty_like(P)
    for k in range(3):
        d = np.zeros(3); d[k] = e
        g[:, k] = f(P + d) - f(P - d)
    return g / (2 * e)


def settle(f, P, times=3):
    """move points onto the surface"""
    for _ in range(times):
        g = grad(f, P)
        P = P - g * np.clip(f(P) / np.maximum((g * g).sum(1), 0.05), -0.05, 0.05)[:, None]
    return P


def normals(f, P, e=0.012):
    g = grad(f, P, e)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)


BOX = (arr([-2.2, -0.25, -1.9]), arr([2.2, 3.9, 1.9]))


def nets(f, h):
    """surface nets: one vertex per grid cell the surface crosses -> (V, quads), evenly spread and on the surface"""
    c = 0.09
    ax = [np.arange(BOX[0][k], BOX[1][k], c) for k in range(3)]
    X = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    near = X[f(X) < c * 1.2]
    lo, hi = near.min(0) - c, near.max(0) + c
    ax = [np.arange(lo[k], hi[k] + h, h) for k in range(3)]
    n = [len(a) for a in ax]
    X = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    D = f(X.reshape(-1, 3)).reshape(n)
    ins = D < 0
    corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    cut = lambda A, o: A[o[0]:n[0] - 1 + o[0], o[1]:n[1] - 1 + o[1], o[2]:n[2] - 1 + o[2]]
    cnt = sum(cut(ins, o).astype(int) for o in corners)
    act = (cnt > 0) & (cnt < 8)
    ids = np.full(act.shape, -1); ids[act] = np.arange(act.sum())
    cell = np.argwhere(act)
    acc = np.zeros((len(cell), 3)); num = np.zeros(len(cell))
    for o in corners:
        for k in range(3):
            if o[k]:
                continue
            q = list(o); q[k] = 1
            a, b = cut(D, o)[act], cut(D, q)[act]
            m = (a < 0) != (b < 0)
            t = np.where(m, a / np.where(m, a - b, 1), 0)
            p = np.tile(arr(o), (len(cell), 1)); p[:, k] = t
            acc[m] += p[m]; num[m] += 1
    V = lo + (cell + acc / num[:, None]) * h
    quads = []
    for k in range(3):
        i, j = (k + 1) % 3, (k + 2) % 3
        s0 = [slice(None)] * 3; s1 = [slice(None)] * 3
        s0[k] = slice(0, -1); s1[k] = slice(1, None)
        a, b = ins[tuple(s0)], ins[tuple(s1)]
        E = np.argwhere(a != b)
        E = E[(E[:, i] > 0) & (E[:, j] > 0) & (E[:, i] < n[i] - 1) & (E[:, j] < n[j] - 1)]
        di = np.zeros(3, int); di[i] = 1
        dj = np.zeros(3, int); dj[j] = 1
        q = np.stack([ids[tuple((E - x).T)] for x in (di + dj, dj, 0 * di, di)], 1)
        flip = ~a[tuple(E.T)]
        q[flip] = q[flip][:, ::-1]
        quads.append(q)
    Q = np.concatenate(quads)
    V = settle(f, V, 2)
    a, b, d = (V[Q[:, i]] for i in (0, 1, 3))
    if (np.cross(b - a, d - a) * grad(f, a)).sum() < 0:
        Q = Q[:, ::-1]
    ed = np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]])
    deg = np.maximum(np.bincount(ed.ravel(), minlength=len(V)), 1)[:, None]
    for _ in range(6):
        a = np.zeros_like(V)
        np.add.at(a, ed[:, 0], V[ed[:, 1]]); np.add.at(a, ed[:, 1], V[ed[:, 0]])
        V = settle(f, V + 0.6 * (a / deg - V), 1)
    return settle(f, V, 2), Q


def reduce_to(V, Q, tris, keep=None):
    """Blender's collapse decimation. keep = (fn(P) -> bool, count): a region (the ears) with its own share of the
    triangles, so thin parts keep a smooth edge while the big round skull is thinned harder."""
    me = bpy.data.meshes.new('tmp')
    me.from_pydata([tuple(v) for v in V], [], [tuple(int(i) for i in q) for q in Q])
    ob = bpy.data.objects.new('tmp', me)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.modifiers.new('t', 'TRIANGULATE').quad_method = 'SHORTEST_DIAGONAL'
    bpy.ops.object.modifier_apply(modifier='t')
    def thin(region, target):
        inside = np.ones(len(me.vertices), bool) if region is None else region(arr([v.co[:] for v in me.vertices]))
        fc = np.array([p.vertices[:] for p in me.polygons])
        have = int(inside[fc].all(1).sum())
        if have <= target:
            return
        d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = (len(fc) - have + target) / len(fc)
        if region is not None:
            g = ob.vertex_groups.new(name='k')      # (weight 0 is left alone)
            for i in np.nonzero(inside)[0]:
                g.add([int(i)], 1.0, 'REPLACE')
            for i in np.nonzero(~inside)[0]:
                g.add([int(i)], 0.0, 'REPLACE')
            d.vertex_group = 'k'; d.invert_vertex_group = False
        bpy.ops.object.modifier_apply(modifier='d')
        ob.vertex_groups.clear()
    if keep:
        thin(keep[0], keep[1])
        thin(lambda P: ~keep[0](P), tris - keep[1])
    else:
        thin(None, tris)
    V2 = arr([v.co[:] for v in me.vertices]); F2 = np.array([p.vertices[:] for p in me.polygons], int)
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return V2, F2


def split_edges(V, F, C, e, base):
    """re-triangulate after a point was put on each edge of e (the points are V[base], V[base + 1] ...)"""
    new = {(int(min(a, b)), int(max(a, b))): base + i for i, (a, b) in enumerate(e)}
    nF, nC = [], []
    for tri, col in zip(F, C):
        t = [int(i) for i in tri]
        k = [new.get((min(t[i], t[(i + 1) % 3]), max(t[i], t[(i + 1) % 3]))) for i in range(3)]
        n = sum(x is not None for x in k)
        if n == 0:
            out = [t]
        elif n == 1:
            i = next(i for i in range(3) if k[i] is not None)
            a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]
            out = [[a, k[i], c], [k[i], b, c]]
        else:
            i = next(i for i in range(3) if k[i] is None) if n == 2 else 0
            a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]
            ab, bc, ca = k[i], k[(i + 1) % 3], k[(i + 2) % 3]      # with two cuts, both edges meet at c
            if ab is None:
                q1 = np.linalg.norm(V[a] - V[bc]) < np.linalg.norm(V[b] - V[ca])
                out = [[ca, bc, c]] + ([[a, b, bc], [a, bc, ca]] if q1 else [[a, b, ca], [b, bc, ca]])
            else:
                out = [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]
        nF += out; nC += [col] * len(out)
    return np.array(nF, int), np.array(nC)


def refine(f, V, F, C, g, locked, size):
    """shorter edges along the border of a small paint shape, so a round pad stays round"""
    for k in range(2):      # (stripes, size >= 0.07: a wider first pass finds the parts that slip between vertices)
        val = g(V, normals(f, V, 0.006))
        L = lambda i, j: np.linalg.norm(V[F[:, i]] - V[F[:, j]], axis=1)
        reach = np.max([L(0, 1), L(1, 2), L(2, 0)], axis=0) * (0.45 if k == 0 and size >= 0.07 else 0.12)
        s = val[F]
        T = F[(np.abs(s).min(1) < reach) | ((s.min(1) < 0) & (s.max(1) > 0))]
        if not len(T):
            break
        e = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1), axis=0)
        e = e[np.linalg.norm(V[e[:, 0]] - V[e[:, 1]], axis=1) > size]
        if not len(e):
            break
        both_on = locked[e[:, 0]] & locked[e[:, 1]]
        n0 = len(V)
        V = np.concatenate([V, settle(f, (V[e[:, 0]] + V[e[:, 1]]) / 2, 1)])
        locked = np.concatenate([locked, both_on])
        F, C = split_edges(V, F, C, e, n0)
    return V, F, C, locked


def cut_paint(f, V, F, C, g, colour, locked):
    """Split the triangles along g = 0 and colour the inside. Vertices already close to the line slide onto it, so no
    slivers appear; vertices on an earlier colour's edge stay put (locked)."""
    P = lambda X: g(X, normals(f, X, 0.006))
    val = P(V)
    ed = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), axis=1), axis=0)
    def crossings(ed, val):
        a, b = val[ed[:, 0]], val[ed[:, 1]]
        e = ed[(a < 0) != (b < 0)]
        e = e[(np.abs(val[e[:, 0]]) > 1e-9) & (np.abs(val[e[:, 1]]) > 1e-9)]
        if not len(e):
            return e, np.zeros(0), np.zeros((0, 3))
        lo, hi = np.zeros(len(e)), np.ones(len(e))
        s0 = val[e[:, 0]] < 0
        for _ in range(12):
            m = (lo + hi) / 2
            X = V[e[:, 0]] * (1 - m)[:, None] + V[e[:, 1]] * m[:, None]
            same = (P(X) < 0) == s0
            lo = np.where(same, m, lo); hi = np.where(same, hi, m)
        m = (lo + hi) / 2
        return e, m, V[e[:, 0]] * (1 - m)[:, None] + V[e[:, 1]] * m[:, None]
    e, m, X = crossings(ed, val)
    if len(e):
        V = V.copy()
        moved = {}
        near = np.minimum(m, 1 - m)
        for q in np.argsort(near):
            if near[q] > 0.3:
                break
            v = int(e[q, 0] if m[q] < 0.5 else e[q, 1])
            if v in moved or locked[v]:
                continue
            moved[v] = X[q]
        for v, x in moved.items():
            V[v] = x; val[v] = 0.0
        e, m, X = crossings(ed, val)
    if len(e):
        V = np.concatenate([V, X]); val = np.concatenate([val, np.zeros(len(e))])
        locked = np.concatenate([locked, np.zeros(len(e), bool)])
        F, C = split_edges(V, F, C, e, len(V) - len(e))
    s = val[F]
    on = np.abs(s) < 1e-9
    tot = s.sum(1)
    flat = on.all(1)
    if flat.any():
        tot[flat] = P(V[F[flat]].mean(1))
    C = C.copy()
    C[tot < 0] = colour
    return V, F, C, locked | (np.abs(val) < 1e-9)


def ray_z(f, x, y, z0=2.2, z1=-1.2, n=700):
    """z of the front surface at (x, y), or None"""
    z = np.linspace(z0, z1, n)
    d = f(np.stack([np.full(n, x), np.full(n, y), z], 1))
    i = np.argmax(d < 0)
    if d[i] >= 0:
        return None
    return z[i - 1] + (z[i] - z[i - 1]) * d[i - 1] / (d[i - 1] - d[i])


class Clay(Creature):
    """A Creature whose 'skin' is made of clay parts. Layers (garments, whiskers) still work as in lib.py."""
    def __init__(self, kind, base=0xffffff, **k):
        super().__init__(kind, base=base, **k)
        self.parts = []
        self.swing = {}

    def part(self, name, f, bones, voxel=0.035, tris=2000, base=None, paints=(), mirror=False, ao=(), keep=None):
        """bones: a bone name (rigid), or fn(points) -> {bone: weights}. mirror: also make the x < 0 copy ('.R' bones
        become '.L'). ao: [(other shape, reach, strength)]: a soft painted shade where another part sits close."""
        self.parts.append(dict(name=name, f=f, bones=bones, voxel=voxel, tris=tris, base=base, paints=list(paints), mirror=mirror, ao=list(ao), keep=keep))

    def arm_bone(self, shoulder, hand, yaw=30):
        """arm.L / arm.R. Games lift an arm with rotation.z. Here that swing turns about an axis yawed `yaw` degrees
        outward, so a lifted paw travels out and up beside the cheek instead of into the head. The exported bone starts
        at the shoulder and points square to that axis (it need not lie along the arm)."""
        a = arr([math.sin(math.radians(yaw)), 0, math.cos(math.radians(yaw))])
        for s, n in ((-1, 'L'), (1, 'R')):
            self.bone('arm.' + n, (s * shoulder[0],) + tuple(shoulder[1:]), (s * hand[0],) + tuple(hand[1:]), parent='body')
            self.swing['arm.' + n] = a * arr([s, 1, 1])

    def _armature(self, skin):
        ao = super()._armature(skin)
        if self.swing:
            bpy.ops.object.mode_set(mode='EDIT')
            for name, h, t, *_ in self.bones:
                if name in self.swing:
                    a, d = self.swing[name], arr(t) - arr(h)
                    b = ao.data.edit_bones[name]
                    b.tail = G(arr(h) + d - a * (d @ a))
                    b.align_roll(-G(a))
            bpy.ops.object.mode_set(mode='OBJECT')
        return ao

    def fit_face(self, f, y, R, scale=1.0, lift=0.0, **opts):
        """Place the code face so the eyes sit on this head surface and the mouth lies just proud of it."""
        RE = R * scale
        ex, ey = opts.get('eyeX', 0.36), opts.get('eyeY', 0.12)
        up = lambda a, b: math.sqrt(max(1e-6, 1 - a * a - b * b))
        cz = ray_z(f, ex * RE, y + ey * RE) - RE * up(ex, ey) + lift
        my = opts.get('mouthY', 0.0)
        pts = [(a, b) for a in (-0.22, -0.11, 0, 0.11, 0.22) for b in (-0.24, -0.32, -0.42)]
        zs = [ray_z(f, a * RE, y + (b * R + my) * scale) for a, b in pts]
        need = max(z for z in zs if z is not None)
        opts.setdefault('mouthZ', (need - cz) / scale - R * (up(0, 0.3) - 0.03) + 0.004)
        chk = ray_z(f, 0.58 * RE, y - 0.12 * RE)
        print('WROTE face %s: cz %.3f mouthZ %.3f, cheek floats %.3f' % (self.kind, cz, opts['mouthZ'], cz + RE * (up(0.58, 0.12) - 0.02) - (chk or 0)))
        self.face((0, y, cz), R, faceScale=scale, snap=False, **opts)

    def _sculpt(self):
        VV, FF, CC, NN, AO, WW, base = [], [], [], [], [], [], 0
        for p in self.parts:
            f = p['f']
            V, Q = nets(f, p['voxel'])
            V, F = reduce_to(V, Q, p['tris'], p['keep'])
            V = settle(f, V, 2)
            C = np.tile(arr(hexcol(p['base'])[:3]) if p['base'] is not None else arr(self.layers['skin']['base'][:3]), (len(F), 1))
            lock = np.zeros(len(V), bool)
            for col, g, *fine in p['paints']:      # (colour, shape) or (colour, shape, edge length along its border)
                if fine:
                    V, F, C, lock = refine(f, V, F, C, g, lock, fine[0])
                V, F, C, lock = cut_paint(f, V, F, C, g, arr(hexcol(col)[:3]), lock)
            V = settle(f, V, 1)
            N = normals(f, V)
            ao = np.ones(len(V))
            for other, reach, amt in p['ao']:
                ao *= 1 - amt * (1 - step(0, reach, other(V)))
            for side in ((1, -1) if p['mirror'] else (1,)):
                m = arr([side, 1, 1])
                w = p['bones'](V) if callable(p['bones']) else {p['bones']: np.ones(len(V))}
                if side < 0:
                    w = {k.replace('.R', '.L'): v for k, v in w.items()}
                VV.append(V * m); NN.append(N * m); CC.append(C); AO.append(ao)
                FF.append((F if side > 0 else F[:, ::-1]) + base)
                WW.append((base, w)); base += len(V)
            print('WROTE   part %-8s %5d tris%s' % (p['name'], len(F), ' x2' if p['mirror'] else ''))
        self._clay = dict(V=np.concatenate(VV), F=np.concatenate(FF), C=np.concatenate(CC), N=np.concatenate(NN), ao=np.concatenate(AO), W=WW)
        return self._clay

    def _skin(self):
        if self._cur != 'skin' or not self.parts:
            return super()._skin()
        K = self._sculpt()
        me = bpy.data.meshes.new(self.kind)
        me.from_pydata([tuple(G(v)) for v in K['V']], [], [tuple(int(i) for i in t) for t in K['F']])
        me.update()
        ob = bpy.data.objects.new(self.kind, me)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.objects.active = ob
        bpy.context.view_layer.update()
        return ob

    def _paint(self, skin):
        if self._cur != 'skin' or not self.parts:
            return super()._paint(skin)
        K, me = self._clay, skin.data
        attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        col = np.ones((len(me.loops), 4))
        lv = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', lv)
        col[:, :3] = np.repeat(K['C'], 3, axis=0) * K['ao'][lv][:, None]
        attr.data.foreach_set('color', col.ravel())
        me.color_attributes.active_color = attr
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.normals_split_custom_set_from_vertices([tuple(G(n)) for n in K['N']])
        mat = bpy.data.materials.new(self.kind + '_skin')
        mat.use_nodes = True
        nt = mat.node_tree
        vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
        nt.links.new(vc.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
        me.materials.append(mat)

    def _weights(self, skin, ao, smooth_iters=None):
        if self._cur != 'skin' or not self.parts:
            return super()._weights(skin, ao, smooth_iters)
        vg = {b[0]: skin.vertex_groups.new(name=b[0]) for b in self.bones}
        for base, w in self._clay['W']:
            tot = sum(w.values())
            for name, val in w.items():
                val = val / tot
                for i in np.nonzero(val > 0.01)[0]:
                    vg[name].add([int(base + i)], float(val[i]), 'REPLACE')
        mod = skin.modifiers.new('rig', 'ARMATURE')
        mod.object = ao
        skin.parent = ao


def lower_arms(path, turn):
    """Let the arms hang `turn` radians lower than they were modelled. The mesh and its clothes stay bound in the open
    A-pose they were sculpted in (clean armpits, clean sleeves); only the skeleton's resting pose changes."""
    import json, struct
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    J, rest = json.loads(b[20:20 + n]), b[20 + n:]
    for nd in J['nodes']:
        if nd.get('name') in ('arm.L', 'arm.R'):
            x, y, z, w = nd['rotation']
            h = (-turn if nd['name'] == 'arm.L' else turn) / 2
            c, s = math.cos(h), math.sin(h)
            nd['rotation'] = [x * c + y * s, y * c - x * s, z * c + w * s, w * c - z * s]      # q * (turn about local z)
    j = json.dumps(J, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(b[:8] + struct.pack('<II', 20 + len(j) + len(rest), len(j)) + b'JSON' + j + rest)


def chain_weights(pts, bones, knots=None):
    """weights along a curve: each point of the skin follows the bone(s) nearest along it, easing from one to the next.
    knots: where the bones start and end along the curve (0..1), if they are not evenly spaced"""
    at = along(pts)
    n = len(bones)
    knots = [i / n for i in range(n + 1)] if knots is None else knots
    def f(P):
        t, _ = at(P)
        u = np.interp(t, knots, range(n + 1)) - 0.5      # the middle of bone i sits at i
        out = {}
        for i, b in enumerate(bones):
            w = np.clip(1 - np.abs(np.clip(u, 0, n - 1) - i), 0, 1)
            out[b] = w * w * (3 - 2 * w)
        return out
    return f
