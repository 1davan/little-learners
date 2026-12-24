"""WORDS batch 3 (docs/design/VOCAB.md): the NEW fruit and vegetable word models (the rest of the batch reuses the meadow
fruit, kitchen veg and farm props). One script, several models; ONLY=prop_word_peach,... builds a subset:
    ONLY=prop_word_peach tools/blender/build.sh prop_words_fruitveg

Word-card variants of reused models (baked colours, no faces, no tint argument; originals untouched): new builds
prop_word_orange (dimples, star top), _blueberry (cluster of 3), _watermelon (slice), _tomato (leafy top), _peas (tipped pod);
rebake() copies of prop_m_pear / prop_m_plum (colour baked), prop_carrot / prop_corn / prop_m_mushroom (faceless).

  prop_word_pineapple   fat oval with raised YELLOW diamonds in ORANGE grooves, a tall fan of 9 pointed leaves (bone tuft)
  prop_word_peach       round ORANGE peach with a deep front crease, a hard-edged ROSE blush, BROWN stalk and one leaf
  prop_word_kiwi        a half kiwi standing cut-face forward (brown rim, green flesh, cream heart, 14 ink seeds) + a whole one
  prop_word_raspberry   a thimble of ~34 fat drupelets, a hollow on top holding a small green star of leaves
  prop_word_avocado     a half avocado, cut face forward: dark skin rim, pale-green then yellow flesh, a big brown stone
  prop_word_lettuce     a loose open head: 8 frilly cupped leaves round a pale heart, white ribs
  prop_word_vegetables  a shallow slatted wooden crate with a carrot, tomato, broccoli, corn cob and pepper poking out

Food style (shared with the reused meadow fruit): bottom at y 0 as if on a plate, facing +z, chunky and glossy with ONE
hard-edged white highlight, thin ink outline 0.018, static (one 'body' bone; the pineapple crown and lettuce leaves get
spring 'tuft' bones). extras fit/wide set the 2.0 word card.
"""
import sys, os, math, random
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from kit import Prop, rounded, circle_poly, star_poly
import crisp
from crisp import exact, blade, tiles, poly_gap
crisp.install()   # smooth forms, clean paint edges (props/crisp.py)
from mathutils import Vector

ONLY = [s for s in os.environ.get('ONLY', '').split(',') if s]

RED, ORANGE, YELLOW, GREEN, LEAF = 0xff4f4f, 0xff9a2e, 0xffd23a, 0x4cc75a, 0x2f8a3a
BLUE, SKY, PURPLE, PINK, ROSE = 0x3f8cff, 0x8fd3ff, 0x9b6dff, 0xff7fbf, 0xff9ec4
CREAM, WHITE, BROWN, WOOD, TAN = 0xf2e8d8, 0xfffaf0, 0xb07a4a, 0xd8924f, 0xf3d9ae
GREY, SLATE, INK = 0xb9c0c9, 0x6f7a8c, 0x3a2838


def tint(h, f):
    r, g, b = (h >> 16) & 255, (h >> 8) & 255, h & 255
    if f > 0:
        r, g, b = [int(c + (255 - c) * f) for c in (r, g, b)]
    else:
        r, g, b = [int(c * (1 + f)) for c in (r, g, b)]
    return (r << 16) | (g << 8) | b


def mix(a, b, t):
    ca = [(a >> k) & 255 for k in (16, 8, 0)]
    cb = [(b >> k) & 255 for k in (16, 8, 0)]
    r, g, bb = [int(x + (y - x) * t) for x, y in zip(ca, cb)]
    return (r << 16) | (g << 8) | bb


def frame_rot(up):
    """euler (degrees) turning local +y onto `up`"""
    from mathutils import Vector as V
    q = V((0, 1, 0)).rotation_difference(V(up))
    return tuple(math.degrees(a) for a in q.to_euler('XYZ'))


def frame_rot_z(n):
    """euler (degrees) turning local +z onto n"""
    from mathutils import Vector as V
    q = V((0, 0, 1)).rotation_difference(V(n))
    return tuple(math.degrees(a) for a in q.to_euler('XYZ'))



def ground(p, dy=None):
    """Stand a finished (not yet built) prop on y = 0: finds the lowest point of its blobs and primitives (ellipsoid
    extents with rotation) and shifts everything - shapes, paints, bones, face, anchors - up by -min (or by dy)."""
    from mathutils import Euler, Vector as V
    if dy is None:
        lo = 1e9
        for L in p.layers.values():
            for els in L['groups'].values():
                for e in els:
                    if e['negative']:
                        continue
                    M = Euler([math.radians(a) for a in e['rot']]).to_matrix()
                    ext = math.sqrt(sum((M[1][j] * e['size'][j]) ** 2 for j in range(3)))
                    lo = min(lo, e['pos'][1] - ext)
            for pr in L.get('prims', []):
                if pr[0] == 'box':
                    lo = min(lo, pr[1][1] - pr[2][1])
                else:
                    lo = min(lo, min(v[1] for v in pr[1]))
        dy = -lo
    if abs(dy) < 1e-4:
        return 0.0
    up = lambda t: (t[0], t[1] + dy, t[2])
    back = lambda q: V((q.x, q.y - dy, q.z))
    for L in p.layers.values():
        for els in L['groups'].values():
            for e in els:
                e['pos'] = up(e['pos'])
        prims = L.get('prims', [])
        for i, pr in enumerate(prims):
            if pr[0] == 'box':
                prims[i] = ('box', up(pr[1])) + tuple(pr[2:])
            else:
                prims[i] = ('mesh', [up(v) for v in pr[1]]) + tuple(pr[2:])
        new = []
        for kind, data, col in L['paints']:
            if kind == 'ell':
                d = dict(data); d['center'] = data['center'] + V((0, dy, 0))
                if data['only']:
                    o = data['only']; d['only'] = lambda q, o=o: o(back(q))
                new.append((kind, d, col))
            elif kind == 'decal':
                d = dict(data); d['xy'] = (data['xy'][0], data['xy'][1] + dy)
                new.append((kind, d, col))
            elif kind == 'group':
                d = dict(data)
                if data['only']:
                    o = data['only']; d['only'] = lambda q, o=o: o(back(q))
                new.append((kind, d, col))
            else:
                new.append((kind, lambda q, n, f=data: f(back(q), n), col))
        L['paints'] = new
    p.bones = [(nm, up(h), up(t), par, roll) for nm, h, t, par, roll in p.bones]
    for k, f in list(p.weight_rules.items()):
        p.weight_rules[k] = lambda q, f=f: f(back(q))
    if p.face_info:
        p.face_info['center'] = up(p.face_info['center'])
    for k, (pos, b) in list(p.anchors.items()):
        p.anchors[k] = ((pos[0], pos[1] + dy, pos[2]) if len(pos) == 3 else (pos[0], pos[1] + dy), b)
    if p.neck and p.neck[0] < 50:
        p.neck = (p.neck[0] + dy, p.neck[1] + dy)
    return dy

def finish(p, h, wide=False, outline=0.018, bones=None):
    p.bone('body', (0, 0, 0), (0, h, 0))
    for b in (bones or []):
        p.bone(*b[0], **b[1])
    p.extras['outline'] = outline
    p.extras['fit'] = 2.0
    if wide:
        p.extras['wide'] = 2.0
    p.build()


def prof_fn(prof):
    """radius at height y of a (r, y) profile listed bottom pole -> top pole"""
    def r_of(y):
        for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
            if min(y0, y1) <= y <= max(y0, y1) and y0 != y1:
                return r0 + (r1 - r0) * (y - y0) / (y1 - y0)
        return 0.0
    return r_of


def revmesh(p, r_of, y0, y1, ny=60, seg=56, disp=None, sx=1.0, sz=1.0, at=(0, 0, 0)):
    """a closed surface of revolution about y between the poles y0 and y1, radius r_of(y) (+ disp(a, y) outward).
    a is measured from +z toward +x."""
    ys = [y0 + (y1 - y0) * k / ny for k in range(ny + 1)]
    verts, faces = [], []
    for y in ys[1:-1]:
        for i in range(seg):
            a = math.tau * i / seg
            r = r_of(y) + (disp(a, y) if disp else 0.0)
            verts.append((at[0] + r * math.sin(a) * sx, at[1] + y, at[2] + r * math.cos(a) * sz))
    nr = ny - 1
    for k in range(nr - 1):
        for i in range(seg):
            j = (i + 1) % seg
            faces.append((k * seg + i, k * seg + j, (k + 1) * seg + j, (k + 1) * seg + i))
    b = len(verts); verts.append((at[0], at[1] + y0, at[2]))
    t = len(verts); verts.append((at[0], at[1] + y1, at[2]))
    for i in range(seg):
        j = (i + 1) % seg
        faces.append((b, j, i))
        faces.append((t, (nr - 1) * seg + i, (nr - 1) * seg + j))
    p.mesh(verts, faces)


def leaf(p, name, base, tip, width, col=GREEN, up=(0, 1, 0), thick=0.022, two=None, **kw):
    """a pointed leaf in its own thin exact layer (several leaves may share one)"""
    if name in p.layers:
        p.layer(name)
    else:
        exact(p, name, col)
    blade(p, base, tip, width, up=up, thick=thick, two=two, **kw)
    p.layer('skin')


# ---------------------------------------------------------------- word-card variants of existing models
CRE = os.path.dirname(os.path.abspath(__file__))


def rebake(script, src, dst, tints=None, face=False, extras=None, drop=()):
    """Build a word-card copy of an existing model (the original script and model are untouched): runs `script` for
    `src` with the kit's Prop / SProp swapped for a subclass that writes `dst` instead, drops the code face (objects
    have no faces), bakes tint colours into the vertex paint (tints = {layer: colour}, multiplied like the game's
    tint) and strips the tint/scale argument so the word game needs no special handling."""
    import runpy
    import kit
    from lib import hexcol
    tints = tints or {}

    class Mix:
        def __init__(self, kind, *a, **kw):
            super().__init__(dst if kind == src else kind, *a, **kw)

        def face(self, *a, **kw):
            if face:
                super().face(*a, **kw)

        def _paint(self, skin):
            super()._paint(skin)
            t = tints.get(self._cur)
            if t is None:
                return
            c = hexcol(t)
            for d in skin.data.color_attributes['Col'].data:
                r, g, b, al = d.color
                d.color = (r * c[0], g * c[1], b * c[2], al)

        def build(self, out=None):
            for k in ('argMode', 'argDefault', 'argScale'):
                self.extras.pop(k, None)
            self.extras['fit'] = 2.0
            self.extras.update(extras or {})
            for nm in drop:          # e.g. the old painted-on white highlight: the light does that job now
                self.layers.pop(nm, None)
            ground(self)
            return super().build(out)
    saved = {}
    try:
        import skit           # import before patching kit.Prop, so SProp keeps the plain Prop as its base
    except ImportError:
        skit = None
    saved['Prop'] = kit.Prop
    kit.Prop = type('WordProp', (Mix, saved['Prop']), {})
    if skit:
        saved['SProp'] = skit.SProp
        skit.SProp = type('WordSProp', (Mix, saved['SProp']), {})
    old_only = os.environ.get('ONLY', '')
    os.environ['ONLY'] = src
    try:
        runpy.run_path(os.path.join(CRE, script), run_name='__main__')
    finally:
        os.environ['ONLY'] = old_only
        kit.Prop = saved['Prop']
        if skit:
            skit.SProp = saved['SProp']


# =================================================================== PINEAPPLE
def pineapple():
    p = Prop('prop_word_pineapple', base=0xf09a26, target_faces=700, voxel=0.012)
    H, R = 1.0, 0.45
    prof = rounded([(0.0, 0.0), (0.3, 0.01), (R - 0.03, 0.18), (R, 0.46), (R - 0.05, 0.78), (0.28, 0.95), (0.0, H)], 0.1, n=5)
    r_of = prof_fn(prof)
    revmesh(p, r_of, 0.0, H, ny=50, seg=56)
    # fat raised diamonds in rows, every second row half a step round; each carries one small darker eye
    K, ROWS, Y0, Y1 = 9, 9, 0.05, H - 0.05
    dy = (Y1 - Y0) / (ROWS + 1)

    def surf(a, y, d):
        y = min(Y1 + 0.02, max(Y0 - 0.02, y))
        r = r_of(y) + d
        return (r * math.sin(a), y, r * math.cos(a))
    cells = []
    for r in range(ROWS):
        yc, half = Y0 + dy * (r + 1), math.pi / K
        for k in range(K):
            a = math.tau * (k + (0.5 if r % 2 else 0)) / K
            cells.append([(a - half * 0.93, yc), (a, yc - dy * 0.92), (a + half * 0.93, yc), (a, yc + dy * 0.92)])
    exact(p, 'scales', 0xffcf33)
    tiles(p, surf, cells, 0.035, inset=0.16, crown=0.5)
    exact(p, 'eyes', 0xe88a1c)
    p.layers['eyes']['weighted'] = False
    for c in cells:
        a, y = c[1][0], c[0][1]
        s = 0.055
        tiles(p, surf, [[(a - s * 0.9, y), (a, y - s * 0.6), (a + s * 0.9, y), (a, y + s * 0.6)]], 0.042, inset=0.3, round_=False)
    # crown: three rings of pointed leaves, the outer ones arching over
    for i in range(12):
        if i < 3:
            a, ln, tilt, w, curl = math.tau * i / 3 + 0.5, 0.74, 9, 0.085, 0.0
        elif i < 7:
            a, ln, tilt, w, curl = math.tau * i / 4 + 0.2, 0.62, 28, 0.1, 0.12
        else:
            a, ln, tilt, w, curl = math.tau * i / 5 + 0.1, 0.46, 55, 0.1, 0.16
        out = Vector((math.sin(a), 0, math.cos(a)))
        d = out * math.sin(math.radians(tilt)) + Vector((0, math.cos(math.radians(tilt)), 0))
        base = Vector((0, H - 0.05, 0)) + out * 0.07
        leaf(p, 'crown', tuple(base), tuple(base + d * ln), w, col=LEAF, up=tuple(Vector((0, 1, 0)) - out * 0.9), two=GREEN,
             bend=-0.04, curl=curl, nu=7, nv=2)
    finish(p, H + 0.7, bones=[(('tuft', (0, H - 0.05, 0), (0, H + 0.6, 0)), dict(parent='body', region=lambda q: q.y > H - 0.02))])


# =================================================================== PEACH
def round_fruit(p, H, R, dip=0.05, foot=0.025, crease=0.0, fat=0.9, ribs=None, sx=1.0):
    """a round fruit of height H and radius R with a hollow at the top; crease = depth of a groove down the front"""
    prof = []
    for i in range(41):
        t = math.pi * i / 40
        prof.append((R * math.sin(t) ** fat, H / 2 - H / 2 * math.cos(t) - dip * math.exp(-((math.pi - t) / 0.3) ** 2)
                     + foot * math.exp(-(t / 0.3) ** 2)))
    prof[0] = (0, prof[0][1]); prof[-1] = (0, prof[-1][1])
    r_of = prof_fn(prof)

    def disp(a, y):
        d = 0.0
        if crease:
            d -= crease * math.exp(-(math.atan2(math.sin(a + 0.2), math.cos(a + 0.2)) / 0.13) ** 2) * min(1, r_of(y) / 0.25)
        return d + (ribs(a, y) if ribs else 0.0)
    revmesh(p, r_of, prof[0][1], prof[-1][1], ny=64, seg=64, disp=disp, sx=sx)
    return r_of


def stalk(p, y, h=0.16, r=0.036, lean=0.05, col=BROWN):
    """a short woody stalk that flares where it leaves the fruit and at its cut end"""
    p.layer('stalk', base=col, target_faces=220, voxel=0.008)
    p.tube([(0, y - 0.07, 0), (0, y, 0), (lean * 0.35, y + h * 0.55, 0), (lean, y + h, 0)], [r * 1.5, r * 1.05, r * 0.9, r * 1.2], rseg=12)
    p.layer('skin')


def peach():
    SKIN, WARM, ROSY = 0xffb35c, 0xff9552, 0xff7a5c
    p = Prop('prop_word_peach', base=SKIN, target_faces=1300, voxel=0.01)
    H = 0.88
    round_fruit(p, H, 0.48, crease=0.1, dip=0.05, fat=0.94)
    # the blush: two warm tones laid over the sunny shoulder, their edges following the round of the cheek
    sun = Vector((0.75, 0.72, 0.42)).normalized()
    C = Vector((0, 0.42, 0))

    def lit(q):
        d = (q - C).normalized()
        return d.dot(sun) + 0.035 * math.sin(5 * math.atan2(d.x, d.z) + 3 * d.y)
    p.paint_fn(lambda q, n: lit(q) > 0.55, WARM)
    p.paint_fn(lambda q, n: lit(q) > 0.8, ROSY)
    stalk(p, H - 0.05, h=0.17, r=0.034, lean=-0.03)
    exact(p, 'leaf', LEAF)
    blade(p, (0.0, H + 0.03, 0.02), (0.44, H + 0.17, 0.12), 0.13, up=(-0.15, 0.75, 0.75), bend=0.16, two=GREEN)
    blade(p, (0.0, H + 0.02, 0.0), (-0.33, H + 0.08, 0.06), 0.1, up=(0.15, 0.75, 0.75), bend=0.18, two=GREEN)
    p.layer('skin')
    finish(p, H + 0.2)


# =================================================================== KIWI
def kiwi():
    SKIN, FLESH, PALE = 0x9a6a3c, 0x7ed04b, 0xbdea84
    p = Prop('prop_word_kiwi', base=SKIN, target_faces=900, voxel=0.01)
    R, D, CY = 0.46, 0.42, 0.46
    # the half: a half-ellipsoid whose flat cut face looks at the child (+z), dome behind
    prof = [(R * math.sin(t), -D * math.cos(t)) for t in [math.pi / 2 * i / 20 for i in range(21)]]
    p.lathe([(0.0, -D)] + prof[1:], pos=(-0.12, CY, 0.12), rot=(90, 0, 0), seg=56)
    at = lambda q: (q.x + 0.12, q.y - CY)
    face = lambda q, n: n.z > 0.6 and q.z > 0.06
    rr = lambda q: math.hypot(*at(q))
    p.paint_fn(lambda q, n: face(q, n) and rr(q) < R - 0.03, FLESH)

    def sun(q, n):
        """the pale sunburst: an oval heart with soft petals reaching out between the seeds"""
        x, y = at(q)
        a = math.atan2(y, x)
        return face(q, n) and math.hypot(x, y / 1.1) < 0.245 + 0.075 * math.cos(12 * a)
    p.paint_fn(sun, PALE)
    p.paint_fn(lambda q, n: face(q, n) and math.hypot(at(q)[0], at(q)[1] / 1.2) < 0.115, 0xfbf3cf)
    p.layer('seeds', base=INK, target_faces=600, voxel=0.006)
    for k in range(12):
        a = math.tau * (k + 0.5) / 12
        rs = 0.235
        c = (-0.12 + rs * math.cos(a), CY + rs * math.sin(a) * 1.05, 0.125)
        p.blob(c, (0.02, 0.038, 0.018), rot=(0, 0, math.degrees(a) - 90), group='s%d' % k)
    # a whole fuzzy kiwi lying behind, its little dark tip toward the side
    p.layer('whole', base=SKIN, target_faces=500, voxel=0.011)
    p.blob((0.42, 0.33, -0.36), (0.52, 0.33, 0.34), rot=(0, 25, 0), group='w')
    p.blob((0.9, 0.33, -0.58), (0.06, 0.07, 0.07), rot=(0, 25, 0), group='tip')
    p.paint_group('tip', tint(SKIN, -0.35))
    for i in range(16):      # short fuzz strokes, a tone darker
        a, u = i * 2.4, 0.08 + 0.05 * (i % 9)
        p.paint('fz%d' % i, (0.18 + u, 0.33 + 0.33 * math.sin(a), -0.24 + 0.3 * math.cos(a) - u * 0.4), (0.035, 0.012, 0.03), tint(SKIN, -0.16))
    p.layer('skin')
    finish(p, 0.92, wide=True)


# =================================================================== RASPBERRY
def raspberry():
    RB = 0xff4a6e      # pink-red
    p = Prop('prop_word_raspberry', base=RB, target_faces=2300, voxel=0.008, smooth=2)
    rows = [(0.05, 0.07, 1), (0.13, 0.17, 6), (0.26, 0.26, 9), (0.4, 0.31, 10), (0.55, 0.33, 11), (0.7, 0.32, 11), (0.84, 0.25, 9)]
    k = 0
    for ri, (y, r, n) in enumerate(rows):
        for j in range(n):
            a = math.tau * j / n + ri * 0.35
            sz = 0.092 if ri else 0.08
            p.blob((r * math.sin(a), y + 0.02, r * math.cos(a)), (sz, sz * 0.95, sz), group='d%d' % k)
            k += 1
    p.blob((0, 0.58, 0), (0.33, 0.32, 0.33), group='core')
    p.capsule((0, 0.16, 0), (0, 0.45, 0), 0.13, r2=0.27, group='core2')
    # the hollow on top: darker, with a small green star of sepals
    p.paint_fn(lambda q, n: q.y > 0.84 and math.hypot(q.x, q.z) < 0.24 and n.y > 0.5, tint(RB, -0.3))
    p.paint_fn(lambda q, n: n.y < -0.2 and q.y < 0.35 and False, RB)
    p.layer('calyx', base=GREEN, target_faces=500, voxel=0.007)
    for j in range(5):
        a = math.tau * j / 5
        p.blob((0.12 * math.sin(a), 0.93, 0.12 * math.cos(a)), (0.05, 0.025, 0.11), rot=(-12, math.degrees(a), 0), group='c%d' % j)
    p.capsule((0, 0.9, 0), (0.02, 1.04, 0), 0.035, group='st')
    p.layer('skin')
    finish(p, 1.04, outline=0.015)


# =================================================================== AVOCADO
def avocado():
    SKIN, RIM, FLESH = 0x3f7a3a, 0xa9d96a, 0xf3efa0
    p = Prop('prop_word_avocado', base=SKIN, target_faces=1100, voxel=0.01)
    prof = rounded([(0.0, 0.0), (0.22, 0.01), (0.37, 0.12), (0.385, 0.34), (0.3, 0.58), (0.19, 0.78), (0.13, 0.93), (0.0, 0.97)], 0.14, n=6)
    # the back half of a body of revolution: the wedge's flat side is the cut face looking at +z
    p.lathe(prof, seg=44, a0=math.pi / 2, a1=math.pi * 1.5, scale=(1.0, 0.8))
    gap = poly_gap([(r, y) for r, y in prof] + [(-r, y) for r, y in reversed(prof)])
    face = lambda q, n: n.z > 0.6 and q.z > -0.03
    p.paint_fn(lambda q, n: face(q, n) and gap(q.x, q.y) > 0.032, RIM)
    p.paint_fn(lambda q, n: face(q, n) and gap(q.x, q.y) > 0.085, FLESH)
    p.paint_fn(lambda q, n: face(q, n) and math.hypot(q.x, q.y - 0.34) < 0.215, tint(YELLOW, 0.25))   # the stone's bed
    p.layer('stone', base=0x9a5f35, target_faces=500, voxel=0.009)
    p.blob((0, 0.34, 0.0), (0.185, 0.195, 0.18), group='st')
    p.paint_fn(lambda q, n: n.dot(Vector((-0.45, 0.62, 0.64))) > 0.88, 0xb97a4a)     # a soft lighter cheek
    p.layer('skin')
    finish(p, 0.97)


# =================================================================== LETTUCE
def lettuce():
    p = Prop('prop_word_lettuce', base=0xd3f2a4, target_faces=500, voxel=0.012)
    p.blob((0, 0.5, 0), (0.36, 0.36, 0.36), group='heart')

    def cup(name, col, rib, phi, R, y0, th0, th1, w, flare, ruffle, tilt=0.0):
        """a cupped leaf wrapped round the head: part of a sphere (radius R, centre height y0) from polar angle th0 at the
        base to th1 at the tip, its rim turning outward and gently ruffled, a pale fat midrib that forks into veins"""
        if name in p.layers:
            p.layer(name)
        else:
            exact(p, name, col)
        NU, NV = 6, 10
        grid = {}
        for sgn in (1, -1):
            for i in range(NU + 1):
                u = i / NU
                th = math.radians(th0 + (th1 - th0) * u)
                half = w * (0.45 + 0.55 * math.sin(math.pi * min(1.0, 0.1 + u * 0.75)))
                for j in range(NV + 1):
                    v = -1 + 2 * j / NV
                    rim = max(u ** 5, abs(v) ** 5 * min(1.0, u * 2.2))
                    drop = 0.17 * v * v * u               # the tip is round, not square
                    t2 = th - drop
                    r = R * (1 + flare * rim + ruffle * rim * math.sin(v * 7.5 + phi * 3 + u * 3)) + sgn * (0.012 + 0.006 * (1 - rim))
                    a = phi + v * half / max(0.55, math.sin(t2))
                    grid[(sgn, i, j)] = Vector((r * math.sin(t2) * math.sin(a), y0 - r * math.cos(t2), r * math.sin(t2) * math.cos(a)))
        keys = {k: n for n, k in enumerate(grid)}
        fs = []
        for i in range(NU):
            for j in range(NV):
                q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
                fs.append(tuple(keys[(1, *c)] for c in q))
                fs.append(tuple(keys[(-1, *c)] for c in reversed(q)))
        edge = [(0, j) for j in range(NV)] + [(i, NV) for i in range(NU)] + [(NU, j) for j in range(NV, 0, -1)] + [(i, 0) for i in range(NU, 0, -1)]
        for a, b in zip(edge, edge[1:] + edge[:1]):
            fs.append((keys[(1, *a)], keys[(-1, *a)], keys[(-1, *b)], keys[(1, *b)]))
        p.mesh([tuple(v) for v in grid.values()], fs)
        c = NV // 2                        # the ribs run up the outside
        out = lambda i, j: tuple(grid[(1, i, j)] + (grid[(1, i, j)] - grid[(-1, i, j)]).normalized() * 0.006)
        if 'ribs' + rib[0] in p.layers:
            p.layer('ribs' + rib[0])
        else:
            exact(p, 'ribs' + rib[0], rib[1])
        p.tube([out(i, c) for i in range(NU)], [0.05, 0.044, 0.035, 0.026, 0.017, 0.008][:NU], rseg=5)
        for i in (2, 4):
            for s in (-1, 1):
                p.tube([out(i, c), out(i + 1, c + s * 2), out(min(NU, i + 2), c + s * 4)], [0.018, 0.013, 0.004], rseg=4)

    for k in range(3):
        cup('in%d' % k, (0xb8e67e, 0xc4ec8e, 0xb0e074)[k], ('A', 0xecfbd0), math.tau * k / 3 + 0.5, 0.41, 0.5, 25, 150, 0.95, 0.06, 0.02)
    for k in range(4):
        cup('mid%d' % (k % 2), (0x8fd257, 0x82c94c)[k % 2], ('B', 0xdff5b8), math.tau * k / 4 + 0.05, 0.5, 0.49, 18, 122, 0.82, 0.13, 0.05)
    for k in range(5):
        cup('out%d' % (k % 2 if k < 4 else 2), (0x5fb53a, 0x55a934, 0x68bd42)[k % 2 if k < 4 else 2], ('C', 0xcfeaa0), math.tau * k / 5 + 0.62, 0.575, 0.52, 12, 88, 0.72, 0.3, 0.07)
    p.layer('stump', base=0xeef7d8, target_faces=160, voxel=0.012)
    p.cyl((0, 0, 0), 0.16, 0.12, r2=0.2, bevel=0.03)
    p.layer('skin')
    ground(p)
    finish(p, 0.98, wide=True, bones=[(('tuft', (0, 0.1, 0), (0, 0.95, 0)), dict(parent='body', region=lambda q: q.y > 0.3))])


# =================================================================== VEGETABLES (crate)
def vegetables():
    p = Prop('prop_word_vegetables', base=WOOD, target_faces=1500, voxel=0.012, smooth=2)
    W, D, H = 0.8, 0.46, 0.5            # crate half width, half depth, height
    # slatted crate: two slats per side with a gap, corner posts, a floor
    WD = tint(WOOD, -0.18)
    for y0, y1 in ((0.04, 0.22), (0.29, 0.47)):
        cy, hh = (y0 + y1) / 2, (y1 - y0) / 2
        p.box((0, cy, D), (W, hh, 0.045), bevel=0.03)
        p.box((0, cy, -D), (W, hh, 0.045), bevel=0.03)
        p.box((W, cy, 0), (0.045, hh, D), bevel=0.03)
        p.box((-W, cy, 0), (0.045, hh, D), bevel=0.03)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.box((sx * (W - 0.02), H / 2 + 0.005, sz * (D - 0.02)), (0.07, H / 2, 0.07), bevel=0.035)
    p.box((0, 0.04, 0), (W, 0.04, D), bevel=0.02)
    # two darker grain lines on each front slat
    p.paint_fn(lambda q, n: (abs(q.x) > W - 0.09 and abs(q.z) > D - 0.09), WD)
    for sx in (-1, 1):           # nail heads and a short grain stroke on each front slat
        for yy in (0.13, 0.38):
            p.paint('nail', (sx * (W - 0.17), yy, D + 0.045), (0.022, 0.022, 0.03), WD)
            p.paint('grain', (sx * 0.24 - 0.05, yy + sx * 0.035, D + 0.045), (0.17, 0.011, 0.03), WD)
    # --- carrot (left, leaning out)
    p.layer('carrot', base=ORANGE, target_faces=500, voxel=0.01)
    cb, ct = Vector((-0.52, 0.42, 0.06)), Vector((-0.78, 1.02, 0.1))
    p.capsule(tuple(cb), tuple(ct), 0.05, r2=0.15, group='c')
    for k in range(5):
        c = cb.lerp(ct, 0.45 + 0.13 * k)
        p.paint('g%d' % k, tuple(c + Vector(((-1) ** k * 0.06, 0, 0.13))), (0.07, 0.01, 0.08), tint(ORANGE, -0.18))
    p.layer('tops', base=GREEN, target_faces=500, voxel=0.009)
    for k, (dx, dz) in enumerate(((-0.1, 0.0), (0.04, 0.05), (-0.02, -0.08))):
        p.capsule(tuple(ct + Vector((0, 0.08, 0))), tuple(ct + Vector((dx, 0.32 - abs(dx), dz))), 0.04, r2=0.03, group='t%d' % k)
    # --- broccoli (centre back)
    p.layer('broc', base=LEAF, target_faces=700, voxel=0.011)
    BC = Vector((-0.08, 0.92, -0.14))
    rnd = random.Random(3)
    for k in range(9):
        a = math.tau * k / 9
        rr = 0.17 if k else 0.0
        p.blob(tuple(BC + Vector((rr * math.sin(a), 0.03 * rnd.random(), rr * math.cos(a)))), (0.13, 0.12, 0.13), group='f%d' % k)
    p.blob(tuple(BC + Vector((0, 0.07, 0))), (0.14, 0.12, 0.14), group='f9')
    p.layer('stalk', base=tint(GREEN, 0.45), target_faces=300, voxel=0.01)
    p.capsule((-0.08, 0.35, -0.14), tuple(BC - Vector((0, 0.08, 0))), 0.09, r2=0.08, group='s')
    # --- corn (right back, leaning)
    p.layer('corn', base=0xf0a92a, target_faces=300, voxel=0.011)
    kb, kt = Vector((0.36, 0.42, -0.14)), Vector((0.52, 1.1, -0.18))
    ax = (kt - kb).normalized()
    p.capsule(tuple(kb), tuple(kt), 0.14, r2=0.11, group='k')
    exact(p, 'kernels', YELLOW)
    s1 = ax.cross(Vector((0, 0, 1))).normalized()
    s2 = s1.cross(ax).normalized()
    klen = (kt - kb).length

    def ksurf(a, t, d):
        r = (0.145 - 0.03 * t / klen) * math.sqrt(max(0.05, 1 - max(0.0, (t - klen * 0.85) / (klen * 0.4)) ** 2)) + d
        return kb + ax * t + s1 * (r * math.cos(a)) + s2 * (r * math.sin(a))
    tiles(p, ksurf, [[(math.tau * (i + (0.03 if k else 0.97)) / 9, 0.18 + 0.087 * (j + m)) for k, m in ((1, 0.04), (0, 0.04), (0, 0.96), (1, 0.96))]
                     for i in range(9) for j in range(7)], 0.024, inset=0.18, round_=False)
    p.layer('husk', base=GREEN, target_faces=500, voxel=0.009)
    for k, s in enumerate((-1, 1)):
        p.capsule(tuple(kb + Vector((s * 0.12, 0.0, 0.06))), tuple(kb + ax * 0.45 + Vector((s * 0.2, 0.0, 0.08))), 0.05, r2=0.02, group='h%d' % k)
    # --- tomato (front left)
    p.layer('tomato', base=RED, target_faces=500, voxel=0.01)
    TC = Vector((-0.22, 0.58, 0.24))
    p.blob(tuple(TC), (0.24, 0.21, 0.24), group='t')
    p.layer('calyx', base=LEAF, target_faces=300, voxel=0.007)
    for j in range(5):
        a = math.tau * j / 5
        p.blob(tuple(TC + Vector((0.08 * math.sin(a), 0.205, 0.08 * math.cos(a)))), (0.035, 0.02, 0.09), rot=(-12, math.degrees(a), 0), group='c%d' % j)
    p.capsule(tuple(TC + Vector((0, 0.2, 0))), tuple(TC + Vector((0.01, 0.29, 0))), 0.03, group='cs')
    # --- pepper (front right)
    PEP = GREEN
    p.layer('pepper', base=PEP, target_faces=600, voxel=0.01)
    PC = Vector((0.36, 0.58, 0.22))
    for j in range(3):
        a = math.tau * j / 3 + 0.4
        p.blob(tuple(PC + Vector((0.09 * math.sin(a), 0.0, 0.09 * math.cos(a)))), (0.16, 0.24, 0.16), group='lobe')
    p.blob(tuple(PC + Vector((0, -0.16, 0))), (0.13, 0.08, 0.13), group='lobe')
    p.layer('pstalk', base=LEAF, target_faces=250, voxel=0.008)
    p.blob(tuple(PC + Vector((0, 0.23, 0))), (0.09, 0.04, 0.09), group='cap')
    p.tube([tuple(PC + Vector((0, 0.23, 0))), tuple(PC + Vector((0.0, 0.36, 0))), tuple(PC + Vector((0.06, 0.42, 0)))], 0.04, rseg=8)
    p.layer('skin')
    finish(p, 1.1, wide=True, outline=0.02)


# =================================================================== WORD-CARD VARIANTS OF REUSED FOOD
def orange():
    PEEL, PITH, JUICE, SEG = 0xff9326, 0xfff0cf, 0xffa93c, 0xffbf5e
    p = Prop('prop_word_orange', base=PEEL, target_faces=900, voxel=0.01)
    # a whole orange behind, a juicy half in front with its cut face toward the child
    H = 0.98
    r_of = round_fruit(p, H, 0.52, dip=0.035, foot=0.02)
    for L in p.layers['skin']['prims']:
        L[1][:] = [(x + 0.2, y, z - 0.3) for x, y, z in L[1]]
    for k in range(44):          # a few soft dimples, a tone darker
        y = 0.1 + (H - 0.2) * (k + 0.5) / 44
        a = k * 2.39996
        if math.cos(a - 0.5) > 0.1:
            r = r_of(y)
            p.paint('d%d' % k, (0.2 + r * math.sin(a), y, -0.3 + r * math.cos(a)), (0.02, 0.02, 0.02), tint(PEEL, -0.1))
    exact(p, 'calyx', LEAF)
    sp = star_poly(0.12, inner=0.5, n=5, rot=90)
    m = len(sp)
    verts = [(0.2 + x, H - 0.05, -0.3 - y) for x, y in sp] + [(0.2 + x * 0.9, H + 0.0, -0.3 - y * 0.9) for x, y in sp]
    p.mesh(verts, [tuple(range(m)), tuple(range(2 * m - 1, m - 1, -1))] + [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)])
    p.layer('stalk', base=BROWN, target_faces=180, voxel=0.008)
    p.tube([(0.2, H - 0.04, -0.3), (0.2, H + 0.06, -0.3), (0.23, H + 0.11, -0.3)], [0.04, 0.03, 0.036], rseg=10)
    exact(p, 'leaf', LEAF)
    blade(p, (0.21, H + 0.02, -0.28), (0.66, H + 0.13, -0.1), 0.14, up=(-0.1, 0.75, 0.75), bend=0.15, two=GREEN)
    # the half
    R, CY = 0.42, 0.42
    p.layer('half', base=PEEL, target_faces=700, voxel=0.01)
    prof = [(R * math.sin(t), -0.4 * math.cos(t)) for t in [math.pi / 2 * i / 20 for i in range(21)]]
    p.lathe([(0.0, -0.4)] + prof[1:], pos=(-0.3, CY, 0.32), rot=(82, 0, 0), seg=56)
    face = lambda q, n: n.z > 0.6
    at = lambda q: (q.x + 0.3, q.y - CY)
    p.paint_fn(lambda q, n: face(q, n) and math.hypot(*at(q)) < R - 0.028, PITH)

    def segment(q, n, inset):
        x, y = at(q)
        r, a = math.hypot(x, y), math.atan2(y, x)
        u = (a / math.tau * 9) % 1.0
        edge = min(u, 1 - u) * math.tau / 9 * r            # distance to the wall between two segments
        rim = R - 0.062 - 0.03 * (abs(2 * u - 1)) ** 4     # rounded outer corners
        return face(q, n) and edge > 0.013 + inset and 0.06 + inset < r < rim - inset
    p.paint_fn(lambda q, n: segment(q, n, 0.0), JUICE)
    p.paint_fn(lambda q, n: segment(q, n, 0.032), SEG)
    p.layer('skin')
    finish(p, H + 0.15, wide=True)


def blueberry():
    BB, DUST, BD = 0x4a6fe0, 0x7f9bf0, 0x2c3a86
    p = Prop('prop_word_blueberry', base=BB, target_faces=1300, voxel=0.009)
    berries = [((-0.27, 0.25, 0.08), 20), ((0.27, 0.25, 0.06), -16), ((0.0, 0.66, -0.04), 5)]
    ups = []
    for i, (c, yaw) in enumerate(berries):
        p.blob(c, (0.275, 0.25, 0.275), group='b%d' % i)
        ups.append(Vector((math.sin(math.radians(yaw)) * 0.6, 0.8, 0.75)).normalized())
    p.paint_fn(lambda q, n: any((q - Vector(c)).normalized().dot(u) > 0.8 and (q - Vector(c)).length < 0.3 for (c, _), u in zip(berries, ups)), DUST)
    # each berry's crown, tipped toward the child: a dark well ringed by five little pointed sepals
    p.layer('well', base=BD, target_faces=300, voxel=0.008)
    for i, (c, _) in enumerate(berries):
        p.blob(tuple(Vector(c) + ups[i] * 0.25), (0.085, 0.02, 0.085), rot=frame_rot(ups[i]), group='w%d' % i)
    exact(p, 'crown', BB)
    for i, (c, _) in enumerate(berries):
        up = ups[i]
        s1 = up.cross(Vector((0, 0, 1))).normalized()
        s2 = s1.cross(up).normalized()
        for k in range(5):
            a = math.tau * k / 5 + 0.3
            d = s1 * math.cos(a) + s2 * math.sin(a)
            b = Vector(c) + up * 0.245 + d * 0.06
            blade(p, tuple(b), tuple(b + d * 0.1 + up * 0.05), 0.055, up=tuple(up), bend=-0.1, fold=0.0, thick=0.016, nu=5, nv=2,
                  shape=lambda t: (1 - t) ** 0.7 * min(1.0, 0.5 + t * 2.2))
    p.layer('skin')
    finish(p, 0.9, wide=True)


def watermelon():
    p = Prop('prop_word_watermelon', base=GREEN, target_faces=1300, voxel=0.011, smooth=2)
    R, T = 0.9, 0.17
    # a half-moon slice standing up, flat red top, rind round the bottom arc (like the picture-book slice)
    arc = [(R * math.cos(math.pi + math.pi * i / 32), R + R * math.sin(math.pi + math.pi * i / 32)) for i in range(33)]
    m = len(arc)
    verts = [(x, y, -T) for x, y in arc] + [(x, y, T) for x, y in arc]
    faces = [tuple(range(m)), tuple(range(2 * m - 1, m - 1, -1))] + [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)]
    p.mesh(verts, faces)
    C = Vector((0, R, 0))
    rr = lambda q: math.hypot(q.x, q.y - R)
    cut = lambda q, n: abs(n.z) > 0.6 or n.y > 0.7
    p.paint_fn(lambda q, n: cut(q, n) and rr(q) < R - 0.07, tint(GREEN, 0.6))
    p.paint_fn(lambda q, n: cut(q, n) and rr(q) < R - 0.14, RED)
    p.paint_fn(lambda q, n: not cut(q, n) and abs(math.sin(math.atan2(q.y - R, q.x) * 9)) < 0.3, LEAF)
    p.layer('seeds', base=INK, target_faces=500, voxel=0.006)
    k = 0
    for ring, (rs, n) in enumerate(((0.52, 7), (0.3, 4))):
        for j in range(n):
            a = math.pi + math.pi * (j + 0.5) / n
            for zs in (1, -1):
                p.blob((rs * math.cos(a), R + rs * math.sin(a), zs * (T + 0.005)), (0.028, 0.05, 0.02), rot=(0, 0, math.degrees(a) + 90), group='s%d' % k)
                k += 1
    p.layer('skin')
    finish(p, R, wide=True)


def tomato():
    p = Prop('prop_word_tomato', base=0xf9483f, target_faces=1300, voxel=0.01)
    H, R = 0.84, 0.52
    round_fruit(p, H, R, dip=0.05, foot=0.02, fat=0.88, ribs=lambda a, y: 0.02 * math.cos(5 * a + 0.4) * math.sin(math.pi * min(1, max(0, y / H))))
    # a leafy green star draped over the shoulders, and a bent fat stalk
    for k in range(6):
        a = math.tau * k / 6 + 0.3
        d = Vector((math.sin(a), 0, math.cos(a)))
        leaf(p, 'calyx', (d.x * 0.03, H - 0.02, d.z * 0.03), (d.x * 0.42, H - 0.09, d.z * 0.42), 0.085, col=LEAF, two=GREEN,
             up=(d.x * 0.2, 1, d.z * 0.2), bend=0.13, fold=0.12, nu=8, nv=2)
    p.layer('stalk', base=LEAF, target_faces=240, voxel=0.008)
    p.tube([(0, H - 0.05, 0), (0.0, H + 0.06, 0), (0.03, H + 0.13, 0), (0.09, H + 0.17, 0)], [0.07, 0.042, 0.04, 0.05], rseg=12)
    p.layer('skin')
    finish(p, H + 0.17, wide=True)


def peas():
    PEA, POD, IN = 0x9be35f, 0x4fb045, 0xc9f0a0
    p = Prop('prop_word_peas', base=PEA, target_faces=1100, voxel=0.011)
    TILT = math.radians(48)

    def tp(x, y, z):
        """tip the pod's open top toward the child"""
        return (x, y * math.cos(TILT) - z * math.sin(TILT) + 0.34, y * math.sin(TILT) + z * math.cos(TILT))
    XS = (-0.6, -0.31, 0.0, 0.31, 0.6)
    for k, x in enumerate(XS):
        r = 0.175 - 0.03 * abs(k - 2) ** 1.3 * 0.7
        p.blob(tp(x, 0.03, 0), (r, r, r), group='p%d' % k)
    for k, (x, z) in enumerate(((0.55, 0.62), (0.9, 0.46))):
        p.blob((x, 0.155, z), (0.155, 0.155, 0.155), group='l%d' % k)
    # the pod: a thick-walled boat with pointed ends, lips curling out a little
    exact(p, 'pod', POD)
    NX, NA, verts, faces = 22, 9, [], []
    for i in range(NX + 1):
        t = i / NX
        x = -1.06 + 2.12 * t
        w = max(0.012, 0.3 * (math.sin(math.pi * t) ** 0.62) * (1 + 0.035 * math.cos(math.tau * 5 * (t - 0.1))))
        lift = 0.16 * (2 * t - 1) ** 4
        ring = []
        for side in (0, 1):
            for j in range(NA):
                a = math.radians(-104 + 208 * j / (NA - 1)) * (1 if side == 0 else -1)
                r = w if side == 0 else max(0.006, w - 0.045)
                ring.append(tp(x, lift + 0.05 - r * 0.95 * math.cos(a), r * math.sin(a)))
        verts += ring
    m = 2 * NA
    for i in range(NX):
        for k in range(m):
            j = (k + 1) % m
            faces.append((i * m + k, i * m + j, (i + 1) * m + j, (i + 1) * m + k))
    faces += [tuple(range(m)), tuple(NX * m + k for k in range(m))]
    p.mesh(verts, faces)
    exact(p, 'inside', IN)          # the pale lining
    verts, faces = [], []
    for i in range(1, NX):
        t = i / NX
        x = -1.06 + 2.12 * t
        w = max(0.01, 0.3 * (math.sin(math.pi * t) ** 0.62) - 0.052)
        for j in range(NA):
            a = math.radians(-96 + 192 * j / (NA - 1))
            verts.append(tp(x, 0.16 * (2 * t - 1) ** 4 + 0.05 - w * 0.95 * math.cos(a), w * math.sin(a)))
    for i in range(NX - 2):
        for k in range(NA - 1):
            faces.append((i * NA + k, i * NA + k + 1, (i + 1) * NA + k + 1, (i + 1) * NA + k))
    p.mesh(verts, faces)
    # the stalk end: little cap leaves and a curly tendril
    p.layer('stalk', base=LEAF, target_faces=420, voxel=0.009)
    b = Vector(tp(-1.03, 0.18, 0))
    p.tube([tuple(b + Vector(v)) for v in ((0.05, -0.02, 0), (-0.06, 0.06, 0), (-0.13, 0.17, 0), (-0.09, 0.27, 0.01), (-0.01, 0.27, 0.02), (0.0, 0.2, 0.03))],
           [0.05, 0.042, 0.032, 0.028, 0.026, 0.024], rseg=10)
    for dy, dz in ((0.03, 0.09), (-0.08, 0.05), (0.09, -0.03)):
        leaf(p, 'cap', tuple(b), tuple(b + Vector((0.24, dy, dz))), 0.06, col=LEAF, up=(0, 0.6, 0.8), nu=5, nv=2)
    p.layer('skin')
    ground(p)
    finish(p, 0.75, wide=True)


def pear():
    rebake('prop_meadow_fruit.py', 'prop_m_pear', 'prop_word_pear', tints={'skin': mix(GREEN, YELLOW, 0.45)}, drop=('shine',))


def plum():
    rebake('prop_meadow_fruit.py', 'prop_m_plum', 'prop_word_plum', tints={'skin': PURPLE}, drop=('shine',))


def carrot():
    OR, OD = 0xff8a24, 0xe56d10
    p = Prop('prop_word_carrot', base=OR, target_faces=1300, voxel=0.011)
    H = 1.2
    # a fat happy carrot: broad shoulders, a gentle taper with soft growth rings, a blunt little root tip
    def r_of(y):
        t = min(1.0, max(0.0, y / H))
        return 0.345 * (0.12 + 0.88 * t ** 0.62) * math.sqrt(max(0.0, 1 - max(0.0, (t - 0.86) / 0.14) ** 2.6)) * min(1.0, (t / 0.035) ** 0.5 if t < 0.035 else 1.0)
    revmesh(p, r_of, 0.0, H, ny=70, seg=52, disp=lambda a, y: 0.007 * math.sin(y * 23) * min(1, y * 3))
    for k, (a, y, w) in enumerate(((-0.55, 1.0, 0.13), (0.5, 0.9, 0.15), (-0.2, 0.76, 0.12), (0.75, 0.64, 0.1), (-0.65, 0.56, 0.11), (0.25, 0.44, 0.1),
                                   (-0.3, 0.29, 0.07), (0.35, 0.17, 0.05), (2.5, 0.95, 0.14), (-2.6, 0.7, 0.13), (3.0, 0.5, 0.1), (2.0, 0.36, 0.09))):
        r = r_of(y)
        p.paint('ring%d' % k, (r * math.sin(a), y, r * math.cos(a)), (w, 0.014, w), OD)
    p.paint_fn(lambda q, n: q.y > H - 0.045 and math.hypot(q.x, q.z) < 0.17, OD)
    # feathery top: five arching fronds, each a stem with pairs of small rounded leaflets
    p.layer('stems', base=LEAF, target_faces=500, voxel=0.01)
    fr = []
    for k in range(5):
        a = (-1.25, -0.6, 0.0, 0.62, 1.25)[k]
        z = (0.05, -0.06, 0.07, -0.06, 0.05)[k]
        ln = (0.46, 0.6, 0.68, 0.6, 0.46)[k]
        d = Vector((math.sin(a * 0.72), math.cos(a * 0.72), z * 2.0)).normalized()
        b = Vector((0.05 * a, H - 0.05, z * 0.6))
        pts = [b, b + d * ln * 0.5 + Vector((0, 0.03, 0)), b + d * ln + Vector((a * 0.05, -abs(a) * 0.05, 0))]
        p.tube([tuple(v) for v in pts], [0.04, 0.03, 0.018], rseg=8)
        fr.append((pts, ln, k))
    for pts, ln, k in fr:
        d = (pts[2] - pts[0]).normalized()
        side = d.cross(Vector((0, 0, 1))).normalized()
        col = GREEN if k % 2 == 0 else mix(GREEN, LEAF, 0.45)
        nm = 'frond%d' % (k % 2)
        for j, t in enumerate((0.42, 0.62, 0.8)):
            c = pts[0].lerp(pts[2], t) + Vector((0, 0.02 * math.sin(math.pi * t), 0))
            s = (0.23, 0.2, 0.15)[j]
            for sg in (-1, 1):
                leaf(p, nm, tuple(c), tuple(c + (side * sg * 0.8 + d * 0.62).normalized() * s), 0.066, col=col, up=(0, 0.1, 1), bend=0.08, fold=0.1,
                     thick=0.026, nu=6, nv=2, shape=lambda t: math.sin(math.pi * t ** 0.75) ** 0.6)
        leaf(p, nm, tuple(pts[0].lerp(pts[2], 0.86)), tuple(pts[2] + d * 0.13), 0.07, col=col, up=(0, 0.1, 1), bend=0.05, fold=0.1,
             thick=0.026, nu=6, nv=2, shape=lambda t: math.sin(math.pi * t ** 0.75) ** 0.6)
    # each frond swings on its own two spring bones (tuftA.1/.2 ... tuftE.1/.2)
    def nearest(q, k):
        def gap(pts):
            a, b = pts[0], pts[2]
            u = max(0.0, min(1.0, (q - a).dot(b - a) / (b - a).length_squared))
            return (q - a - (b - a) * u).length
        return q.y > H + 0.01 and min(range(5), key=lambda i: gap(fr[i][0])) == k
    p.bone('body', (0, 0, 0), (0, H, 0))
    for pts, ln, k in fr:
        p.chain('tuft' + 'ABCDE'[k], [tuple(v) for v in pts], 'body', region=lambda q, k=k: nearest(q, k))
    p.extras.update(outline=0.018, fit=2.0)
    p.build()


def corn():
    p = Prop('prop_word_corn', base=0xf0a92a, target_faces=500, voxel=0.012)
    Y0, Y1, R = 0.3, 1.62, 0.3
    H = Y1 - Y0

    def r_of(y):
        t = min(1.0, max(0.0, (y - Y0) / H))
        return R * (1 - 0.22 * t ** 2) * math.sqrt(max(0.0, 1 - max(0.0, (t - 0.72) / 0.28) ** 2.2))
    revmesh(p, r_of, Y0 - 0.02, Y1, ny=40, seg=40)
    # fat kernels in straight rows, bigger at the bottom
    exact(p, 'kernels', 0xffd23a)
    N, rows = 13, []
    y = Y0 + 0.12
    while y < Y1 - 0.06:
        h = 0.118 * (0.45 + 0.55 * min(1.0, r_of(y + 0.05) / R))
        rows.append((y, h)); y += h

    def surf(a, yy, d):
        r = r_of(yy) + d
        return (r * math.sin(a), yy, r * math.cos(a))
    w = math.pi / N
    cells = [[(math.tau * i / N - w * 0.95, y + h * 0.03), (math.tau * i / N + w * 0.95, y + h * 0.03),
              (math.tau * i / N + w * 0.95, y + h * 0.97), (math.tau * i / N - w * 0.95, y + h * 0.97)] for y, h in rows for i in range(N)]
    tiles(p, surf, cells, 0.042, inset=0.2, round_=False)
    p.paint_fn(lambda q, n: any((q - Vector(surf(math.tau * i / N, rows[j][0] + rows[j][1] / 2, 0.03))).length < 0.062
                                for i, j in ((1, 6), (12, 4), (0, 8), (2, 3), (11, 7), (7, 5), (5, 7))), 0xffe487)
    # husk leaves peeled back round the cob, tips curling out
    for k, (a, tilt, ln, w_) in enumerate(((0.12, 27, 0.66, 0.27), (-1.25, 20, 1.12, 0.27), (1.35, 24, 1.05, 0.27), (2.6, 24, 1.0, 0.3), (-2.5, 24, 0.95, 0.3))):
        out = Vector((math.sin(a), 0, math.cos(a)))
        tl = math.radians(tilt)
        b = Vector((0, 0.12, 0)) + out * 0.13
        d = out * math.sin(tl) + Vector((0, math.cos(tl), 0))
        leaf(p, 'husk%d' % (k % 2), tuple(b), tuple(b + d * ln), w_, col=(0x6cc24a, 0x58b03f)[k % 2], up=tuple(-out), two=(0x7fd05b, 0x69bf4e)[k % 2],
             bend=-0.17, fold=0.5, curl=-0.0, thick=0.022, nu=10, nv=3, shape=lambda t: (t ** 0.45) * ((1 - t) ** 0.7) / 0.44)
    p.layer('stalk', base=0x9fd377, target_faces=260, voxel=0.012)
    p.cyl((0, 0, 0), 0.11, 0.26, r2=0.17, bevel=0.03)
    p.layer('skin')
    finish(p, Y1)


def mushroom():
    rebake('prop_meadow_garden.py', 'prop_m_mushroom', 'prop_word_mushroom', tints={'skin': RED})


MODELS = dict(prop_word_pineapple=pineapple, prop_word_peach=peach, prop_word_kiwi=kiwi, prop_word_raspberry=raspberry,
              prop_word_avocado=avocado, prop_word_lettuce=lettuce, prop_word_vegetables=vegetables,
              prop_word_orange=orange, prop_word_blueberry=blueberry, prop_word_watermelon=watermelon, prop_word_tomato=tomato,
              prop_word_peas=peas, prop_word_pear=pear, prop_word_plum=plum, prop_word_carrot=carrot, prop_word_corn=corn,
              prop_word_mushroom=mushroom)
for name, fn in MODELS.items():
    if not ONLY or name in ONLY:
        fn()
