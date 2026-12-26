"""
Dinokit: what the Dino Island cast and props share, on top of clay.py (which is unchanged).

    c = Dino('stego', base=TEAL)
    c.part(...)                          as in Clay
    c.layer_part('shellhat', name, f, bones, ...)   the same clay parts, in a layer of their own (show / hide in game)
    c.ribbon('crack1', V, F, N, colour, bone)       a ready-made strip of mesh in a layer (cracks)
    paint: spot(...), band(...), top_spots(...)
    march(f, o, d)                       where a ray first meets a shape (to seat plates, bumps and horns on a back)
    split(P, body, chains)               weights for a body with a neck and a tail in one skin
"""
import math
import numpy as np
import bpy
import clay
from clay import *
from lib import hexcol

# the default sculpting box fits a bear; necks and tails need more
clay.BOX = (arr([-2.2, -0.25, -3.2]), arr([2.2, 3.9, 2.2]))


class Dino(Clay):
    def __init__(self, kind, base=0xffffff, **k):
        super().__init__(kind, base=base, **k)
        self.lparts, self.lribbons = {}, {}

    def layer_part(self, layer, name, f, bones, base, **k):
        if layer not in self.layers:
            self.layer(layer, base=base).layer('skin')
        keep, self.parts = self.parts, self.lparts.setdefault(layer, [])
        self.part(name, f, bones, base=base, **k)
        self.parts = keep

    def ribbon(self, layer, V, F, N, colour, bone='body'):
        if layer not in self.layers:
            self.layer(layer, base=colour).layer('skin')
        self.lribbons.setdefault(layer, []).append((arr(V), np.array(F, int), arr(N), colour, bone))

    # a layer made of clay is built by the very same steps as the skin
    def _as_skin(self, fn, *a):
        L = self._cur
        if L == 'skin' or not (L in self.lparts or L in self.lribbons):
            return fn(*a)
        keep, self.parts, self._cur = self.parts, self.lparts.get(L, []) or [None], 'skin'
        self._layer = L
        try:
            return fn(*a)
        finally:
            self.parts, self._cur, self._layer = keep, L, None

    _layer = None

    def _sculpt(self):
        L = self._layer
        if L and L in self.lribbons:
            VV, FF, CC, NN, WW, base = [], [], [], [], [], 0
            for V, F, N, col, bone in self.lribbons[L]:
                VV.append(V); FF.append(F + base); NN.append(N); CC.append(np.tile(arr(hexcol(col)[:3]), (len(F), 1)))
                WW.append((base, {bone: np.ones(len(V))})); base += len(V)
            V = np.concatenate(VV)
            self._clay = dict(V=V, F=np.concatenate(FF), C=np.concatenate(CC), N=np.concatenate(NN), ao=np.ones(len(V)), W=WW)
            print('WROTE   ribbon %s %d tris' % (L, sum(len(f) for f in FF)))
            return self._clay
        return super()._sculpt()

    def _skin(self):
        L = self._cur
        ob = self._as_skin(super()._skin)
        if L != 'skin':
            ob.name = ob.data.name = L
        return ob

    def _paint(self, skin):
        return self._as_skin(super()._paint, skin)

    def _weights(self, skin, ao, smooth_iters=None):
        return self._as_skin(super()._weights, skin, ao)

    def build(self, out=None):
        p = super().build(out)
        tri = {o.name: len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'}
        print('WROTE tris', sum(tri.values()), tri)
        return p


# ---------------- finding the surface ----------------
def march(f, o, d, far=4.0, n=1600):
    """the first point where a ray enters the shape"""
    o, d = arr(o), arr(d) / np.linalg.norm(d)
    t = np.linspace(0, far, n)
    v = f(o + t[:, None] * d)
    i = int(np.argmax(v < 0))
    if v[i] >= 0:
        raise ValueError('ray missed the shape %s %s' % (o, d))
    i = max(i, 1)
    s = t[i - 1] + (t[i] - t[i - 1]) * v[i - 1] / (v[i - 1] - v[i])
    return o + s * d


# ---------------- paint ----------------
def spot(c, r):
    """a round patch wherever the surface passes through a ball"""
    r = (r, r, r) if np.isscalar(r) else r
    return solid(ell(c, r))


def spots(*list_):
    """many patches in one coat: [(centre, r), ...]"""
    fs = [ell(c, (r, r, r) if np.isscalar(r) else r) for c, r in list_]
    return lambda P, N: np.min([f(P) for f in fs], axis=0)


def below(y, soft=None):
    return lambda P, N: P[:, 1] - y


# ---------------- weights ----------------
def split(*chains, body='body'):
    """One skin over a body and its neck / tail. chains: (pts, bones, knots, (t0, t1)): along pts, between t0 and t1 the
    body hands over to the chain; knots (0..1) are where its bones begin and end."""
    made = [(along(p), chain_weights(p, b, k), r) for p, b, k, r in chains]
    def f(P):
        out, left = {}, np.ones(len(P))
        for at, w, (t0, t1) in made:
            on = step(t0, t1, at(P)[0]) * left
            for b, v in w(P).items():
                out[b] = out.get(b, 0) + v * on
            left = left - on
        out[body] = out.get(body, 0) + left
        return out
    return f


def knots_of(pts, bone_pts, n=200):
    """where along the curve pts each bone point lies (0..1)"""
    at = along(pts, n)
    return [float(at(arr([p]))[0][0]) for p in bone_pts]


# ---------------- legs ----------------
def pillar(x, z, top, rt, rm, rf, nails=3, nr=0.062, spread=0.72, reach=1.0):
    """A soft pillar leg on a round foot with toenails -> (leg shape, nails shape). Built on the x > 0 side."""
    foot = ell((x, 0.13, z + 0.03), (rf * 1.06, 0.17, rf * 1.12 * reach))
    leg = U(0.1, tube([(x * 0.97, top, z), (x, top * 0.5, z), (x, 0.13, z + 0.01)], [rt, rm, rf], 16), foot)
    ns = []
    for i in range(nails):
        a = spread * (i - (nails - 1) / 2) / max(1, (nails - 1) / 2) if nails > 1 else 0
        ns.append(ell((x + math.sin(a) * rf * 1.03, 0.085, z + 0.03 + math.cos(a) * rf * 1.09 * reach), (nr, nr * 1.15, nr * 0.85), (0, math.degrees(a), 0)))
    N = U(0, *ns)
    return floor_flat(U(0.02, leg, N), y=0.002, k=0.08), N


def zigzag(n, amp, phase=0.0, sharp=1.0):
    """height of a broken eggshell's edge round the y axis"""
    def h(P):
        a = (np.arctan2(P[:, 0], P[:, 2]) / (2 * math.pi) + phase) * n
        t = np.abs((a % 1) - 0.5) * 2
        big = 0.75 + 0.25 * np.sin(np.floor(a) * 2.3)
        return amp * (2 * t - 1) * big
    return h
