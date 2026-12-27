"""One more egg (lessons/hatch*.js): the lighter copies of the Dino Island cast that let a whole family be on screen, and
the sleepyhead. (Build with: build.sh prop_hatch; LL_HATCH=baby,egg builds only some of them)

prop_hatch_baby    dinobaby.py with fewer triangles: the same sculpt, rig, face and shell hat (the game calls it 'dinobaby')
prop_hatch_mummy   longneck.py, likewise
prop_hatch_egg     the egg of prop_dino.py, likewise
prop_hatch_nest    the nest of prop_dino.py, likewise
prop_hatch_snooze  the hatchling fast asleep: chin on the floor, tail curled round, shell for a nightcap. One still piece,
                   about 1.15 wide and 0.95 tall. Its skin is painted like dinobaby, so the same recolouring works on it.
"""
import sys, os, runpy
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
import dinokit
from dinokit import *

only = os.environ.get('LL_HATCH')
want = lambda n: not only or n in only.split(',')
REAL = dinokit.Dino


def light(script, names, k, drop=(), env=None, lod=0.12, fine=1.0, inked=(), kl=None):
    """Run a model's own script, but with k times its triangles, under a new name. It also gets a layer 'lod': the same
    shape again in one plain piece of about lod times the triangles, which the game uses for the ink line and the
    shadow (nobody sees either up close, and between them they cost twice what the skin does). inked = the layers that
    belong to that shape too. fine: how much coarser the cuts along painted edges may be. kl: k for the layers, if not the same."""
    class Light(REAL):
        _plain = False

        def __init__(self, kind, **kw):
            super().__init__(names.get(kind, kind), **kw)

        def _lod(self, name, f, bones, kw, base):
            self._plain = True
            super().layer_part('lod', name, f, bones, base, voxel=min(0.06, kw.get('voxel', 0.035) * (1.5 if lod < k else 1)), tris=max(12, int(kw.get('tris', 2000) * (0.8 if name.startswith('leaf') else lod))), mirror=kw.get('mirror', False))
            self._plain = False

        def part(self, name, f, bones, **kw):
            if self._plain:
                return super().part(name, f, bones, **kw)
            if name.startswith(drop) if drop else False:
                return
            if not self._inlayer:
                self._lod(name, f, bones, kw, kw.get('base') if kw.get('base') is not None else self._basehex)
            q = kl if self._inlayer and kl else 0.8 if name.startswith('leaf') else k
            kw['tris'] = max(22, int(kw.get('tris', 2000) * q))
            if kw.get('keep'):
                kw['keep'] = (kw['keep'][0], int(kw['keep'][1] * k))
            kw['paints'] = [(p[0], p[1], *[e * (1.6 if self._inlayer and kl else fine) for e in p[2:]]) for p in kw.get('paints', ())]
            super().part(name, f, bones, **kw)

        _inlayer = False

        def layer_part(self, layer, name, f, bones, base, **kw):
            if layer == 'shellhat':
                kw['paints'] = kw['paints'][:1]     # (its inside is full of head: no need to paint that)
            if layer in inked:
                self._lod(name, f, bones, kw, base)
            self._inlayer = True
            super().layer_part(layer, name, f, bones, base, **kw)
            self._inlayer = False

    init = Light.__init__

    def remember(self, kind, base=0xffffff, **kw):
        self._basehex = base
        init(self, kind, base=base, **kw)
    Light.__init__ = remember
    dinokit.Dino = Light
    if env is not None:
        os.environ['LL_DINO'] = env
    try:
        runpy.run_path(os.path.join(HERE, script))
    finally:
        dinokit.Dino = REAL


if want('baby'):
    light('dinobaby.py', {'dinobaby': 'prop_hatch_baby'}, 0.3, lod=0.13, fine=1.9, inked=('shellhat',))
if want('mummy'):
    light('longneck.py', {'longneck': 'prop_hatch_mummy'}, 0.36, lod=0.13, fine=1.5)
if want('egg'):
    light('prop_dino.py', {'prop_dino_egg': 'prop_hatch_egg'}, 0.3, env='egg', lod=0.26, kl=0.45)     # (a broken shell is thin: fewer triangles and its wall gets holes)
if want('nest'):
    light('prop_dino.py', {'prop_dino_nest': 'prop_hatch_nest'}, 0.5, drop=('straw',), env='nest', lod=0.5)     # (thin twigs and leaves: the same shape exactly, only without its paint)


# ==================== the sleepyhead ====================
def snooze():
    from lib import srgb_to_lin
    SKIN, CREAM, SHELL, SPECK, INSIDE = 0x9ad75f, 0xfff3cf, 0xfff6e4, 0xe9cfa4, 0xffe2b8
    INK, CHEEK = 0x3a2838, 0xff9eb5
    def shade(h, k):
        out = 0
        for sh in (16, 8, 0):
            v = srgb_to_lin((h >> sh) & 255) * k
            v = 12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055
            out |= int(round(v * 255)) << sh
        return out
    DEEP = shade(SKIN, 0.62)
    c = Dino('prop_hatch_snooze', base=SKIN)
    c.extras['outline'] = 0.022
    HY, HZ = 0.385, 0.16
    SKULL = U(0.14, ell((0, HY + 0.02, HZ), (0.43, 0.37, 0.39)), both(ell((0.2, HY - 0.12, HZ + 0.03), (0.25, 0.22, 0.25))))
    HEAD = floor_flat(U(0.1, SKULL, ell((0, HY - 0.13, HZ + 0.33), (0.21, 0.125, 0.14))), y=0.03, k=0.08)
    nost = both_p(spot((0.075, HY - 0.065, HZ + 0.455), (0.021, 0.017, 0.04)))
    c.part('head', HEAD, bones='body', voxel=0.03, tris=380, paints=[
        (CREAM, solid(ell((0, HY - 0.2, HZ + 0.36), (0.25, 0.15, 0.22)))),
        (CHEEK, both_p(spot((0.285, HY - 0.085, HZ + 0.33), (0.062, 0.042, 0.12))), 0.03), (DEEP, nost, 0.02)])
    TAIL = [(0.1, 0.2, -0.52), (0.42, 0.11, -0.5), (0.62, 0.08, -0.2), (0.64, 0.062, 0.14), (0.52, 0.05, 0.4)]     # (flat on the ground: any higher and from the front it reads as an ear)
    BODY = floor_flat(U(0.12, ell((0.04, 0.27, -0.36), (0.38, 0.27, 0.36)), tube(TAIL, [0.17, 0.115, 0.082, 0.062, 0.042])), y=0.012, k=0.08)
    c.part('body', BODY, bones='body', voxel=0.034, tris=240, ao=[(HEAD, 0.12, 0.35)])
    c.part('paw', floor_flat(U(0.03, ell((0.25, 0.06, 0.42), (0.085, 0.06, 0.12)), ell((0.24, 0.05, 0.52), (0.07, 0.048, 0.05))), y=0.006, k=0.03), bones='body', mirror=True, voxel=0.022, tris=64)
    HC = (0, HY + 0.03, HZ - 0.015)
    B = rot((-9, 0, -11))
    ST = Frame(HC, B @ arr([0, 1, 0]), B @ arr([0, 0, 1]))
    OUT, INN = ell((0, 0.02, 0), (0.488, 0.545, 0.452)), ell((0, 0, 0), (0.44, 0.5, 0.405))
    ZZ = zigzag(11, 0.055, 0.03)
    HAT = sub(0.006, sub(0.012, OUT, INN), lambda P: P[:, 1] - 0.185 - ZZ(P))
    CAP = lambda P: np.maximum(OUT(P), ZZ(P) + 0.185 - P[:, 1])
    sp = [(math.radians(a), y, r) for a, y, r in ((20, 0.33, 0.05), (-38, 0.38, 0.042), (75, 0.36, 0.055), (175, 0.38, 0.055), (-95, 0.37, 0.05), (-12, 0.49, 0.045))]
    seat = [(arr((math.sin(a) * math.sqrt(1 - ((y - 0.02) / 0.545) ** 2) * 0.488, y, math.cos(a) * math.sqrt(1 - ((y - 0.02) / 0.545) ** 2) * 0.452)), r) for a, y, r in sp]
    c.part('hat', ST.f(HAT), bones='body', voxel=0.024, tris=300, base=SHELL, paints=[(SPECK, ST.p(spots(*seat)), 0.04)])
    # the same shape again, plain and light: for the ink line only
    for name, f, b, n in (('head', HEAD, SKIN, 170), ('body', BODY, SKIN, 110), ('hat', ST.f(CAP), SHELL, 110)):
        c.layer_part('lod', name, f, 'body', b, voxel=0.045, tris=n)
    # shut eyes and a small smile, laid on the head as dark strips
    def strip(pts, w):
        P = catmull([(x, y, 0) for x, y in pts], 10)[0]
        X = []
        for x, y, _ in P:
            from clay import ray_z
            X.append((x, y, ray_z(HEAD, x, y)))
        X = arr(X); V, F, N = [], [], []
        n = len(X)
        for i in range(n):
            nn = normals(HEAD, X[i:i + 1])[0]
            t = X[min(n - 1, i + 1)] - X[max(0, i - 1)]; t /= np.linalg.norm(t)
            s = np.cross(nn, t); u = i / (n - 1)
            half = w * (0.45 + 0.55 * min(1, 5 * min(u, 1 - u)))
            for k in (-1, 0, 1):
                V.append(X[i] + s * half * k + nn * (0.007 if k else 0.013)); N.append(nn)
            if i:
                b = (i - 1) * 3
                for k in (0, 1):
                    F += [[b + k, b + k + 3, b + k + 4], [b + k, b + k + 4, b + k + 1]]
        V, F, N = arr(V), np.array(F), arr(N)
        if (np.cross(V[F[0][1]] - V[F[0][0]], V[F[0][2]] - V[F[0][0]]) @ N[0]) < 0:
            F = F[:, ::-1]
        return V, F, N
    for s in (-1, 1):
        x0 = 0.2 * s
        c.ribbon('lash', *strip([(x0 - 0.105, HY + 0.062), (x0 - 0.05, HY + 0.02), (x0 + 0.05, HY + 0.02), (x0 + 0.105, HY + 0.062)], 0.0175), INK)
    c.ribbon('lash', *strip([(-0.05, HY - 0.125), (0, HY - 0.15), (0.05, HY - 0.125)], 0.012), INK)
    c.bone('body', (0, 0, 0), (0, 0.5, 0))
    c.build()


if want('snooze'):
    snooze()
