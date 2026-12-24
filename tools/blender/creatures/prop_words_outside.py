"""WORDS batch 10 (docs/design/VOCAB.md): the NEW outside, nature and places word models (the rest of the batch reuses
meadow / beach / farm props). One script, several models; ONLY=prop_word_grass,... builds a subset:
    ONLY=prop_word_grass tools/blender/build.sh prop_words_outside

Word-card variants of reused models (baked colours, no faces; originals untouched): new builds prop_word_star, _cloud,
_shop, _bridge, _puddle and _mud (tipped ground tiles), _island; rebake() copies prop_word_flower (daisy, faceless),
_umbrella (red), _palm (green fronds).

  prop_word_grass         a fat tuft of 14 pointed blades (GREEN / LEAF) fanning from a little soil mound, a tiny daisy;
                          bones tuft.L / tuft.C / tuft.R spring the blades
  prop_word_stick         a fat knobbly brown stick along x, a forked side twig with one green leaf, a pale cut end (+x)
  prop_word_wateringcan   a round green can, long spout to +x with a wide yellow rose, a big loop handle; layer
                          'cloth_drops' = five sky-blue drops fanning from the rose (starts hidden; wear() it when tipped)
  prop_word_ladder        a short A-frame stepladder: red rails, five yellow rungs on the front, a small top platform
  prop_word_mountain      a big rounded peak and a smaller one, purple-grey rock, wavy white snow caps, three tiny pines
  prop_word_igloo         a white dome of ice blocks (sky-blue block lines), an arched tunnel with a dark door, a drift
  prop_word_zoo           a zoo gate: striped posts, a curved green arch sign with white Z O O, low wooden fences, a giraffe
                          peeking over one side (head bone + code face), a monkey tail hanging on the other (tail bones)

Matches the meadow / beach props: chunky, soft, crisp paint, ink outline; bottom at y 0, facing +z; extras fit/wide.
"""
import sys, os, math, random
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from kit import Prop, rounded, circle_poly, star_poly
import crisp
from crisp import exact, tiles, ellip, poly_gap, blade as leafblade
crisp.install()   # smooth forms, clean paint edges (props/crisp.py)
from mathutils import Vector, Matrix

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
    ca = [(a >> s) & 255 for s in (16, 8, 0)]
    cb = [(b >> s) & 255 for s in (16, 8, 0)]
    r, g, bb = [int(x + (y - x) * t) for x, y in zip(ca, cb)]
    return (r << 16) | (g << 8) | bb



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

def finish(p, h, wide=False, outline=0.024, bones=None, body=True):
    if body:
        p.bone('body', (0, 0, 0), (0, h, 0))
    for b in (bones or []):
        p.bone(*b[0], **b[1])
    p.extras['outline'] = outline
    p.extras['fit'] = 2.0
    if wide:
        p.extras['wide'] = 2.0
    p.build()


def frame_euler(d, up):
    """euler (degrees, XYZ) whose local z points along d and local y as close to up as possible"""
    d = Vector(d).normalized()
    side = Vector(up).cross(d)
    if side.length < 1e-4:
        side = Vector((1, 0, 0))
    side.normalize()
    nrm = d.cross(side).normalized()
    M = Matrix((side, nrm, d)).transposed()
    return tuple(math.degrees(a) for a in M.to_euler('XYZ'))


# ---------------------------------------------------------------- word-card variants of existing models
CRE = os.path.dirname(os.path.abspath(__file__))


def rebake(script, src, dst, tints=None, face=False, extras=None):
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


# =================================================================== GRASS
def grass():
    p = Prop('prop_word_grass', base=0x9a6a42, target_faces=420, voxel=0.013)
    # a little turf: soil below, a soft green cushion on top
    p.blob((0, 0.1, 0), (0.56, 0.12, 0.4))
    p.layer('turf', base=0x58b848, target_faces=420, voxel=0.013)
    p.blob((0, 0.17, 0), (0.54, 0.09, 0.38), group='t')
    for k in range(9):
        a = math.tau * k / 9
        p.blob((0.46 * math.cos(a), 0.14, 0.31 * math.sin(a)), (0.12, 0.09, 0.11), group='t')
    # long blades in three ranks, arching away from the middle: pale tips in front, deep green behind
    rnd = random.Random(5)
    taper = lambda t: (1 - t) ** 0.5 * min(1.0, 0.72 + 1.5 * t)
    for rank, (n, z, h0, col, two) in enumerate(((7, -0.16, 1.32, 0x2f8a3a, 0x3c9a45), (8, 0.0, 1.12, 0x44b04a, 0x57c257), (7, 0.16, 0.8, 0x6bcf58, 0x86dd6c))):
        for i in range(n):
            u = -1 + 2 * i / (n - 1)
            a = math.radians(u * 50 + rnd.uniform(-5, 5))
            h = h0 * (1 - 0.34 * abs(u) ** 1.4) * rnd.uniform(0.86, 1.1)
            b = Vector((u * 0.33, 0.16, z + rnd.uniform(-0.04, 0.04)))
            d = Vector((math.sin(a), math.cos(a), 0.12 * z / 0.16 + 0.05)).normalized()
            nm = 'blade%d' % (rank * 2 + i % 2)
            if nm not in p.layers:
                exact(p, nm, col)
            p.layer(nm)
            out = Vector((-math.copysign(0.55, u) if abs(u) > 0.1 else 0.1, 0.25, 0.9))
            leafblade(p, tuple(b), tuple(b + d * h), 0.1, up=tuple(out), bend=0.0, fold=0.3, thick=0.02, nu=7, nv=2, shape=taper, two=two, curl=0.24 * abs(u) + 0.05)
    # one daisy at the foot
    p.layer('petals', base=WHITE, target_faces=420, voxel=0.009)
    DC = Vector((0.27, 0.3, 0.44))
    for k in range(8):
        a = math.tau * k / 8
        p.blob(tuple(DC + Vector((0.095 * math.cos(a), 0.095 * math.sin(a), 0))), (0.062, 0.038, 0.022), rot=(0, 0, math.degrees(a)), group='pt%d' % k)
    p.layer('eye', base=YELLOW, target_faces=140, voxel=0.008)
    p.blob(tuple(DC + Vector((0, 0, 0.02))), (0.058, 0.058, 0.034), group='e')
    p.layer('skin')
    finish(p, 1.3, wide=True, outline=0.02,
           bones=[(('tuft.L', (-0.1, 0.12, 0), (-0.55, 0.75, 0)), dict(parent='body', region=lambda q: q.x < -0.12 and q.y > 0.3)),
                  (('tuft.C', (0, 0.12, 0), (0, 1.0, 0)), dict(parent='body', region=lambda q: abs(q.x) <= 0.2 and q.y > 0.45)),
                  (('tuft.R', (0.1, 0.12, 0), (0.55, 0.75, 0)), dict(parent='body', region=lambda q: q.x > 0.12 and q.y > 0.45))])


# =================================================================== STICK
def stick():
    p = Prop("prop_word_stick", base=BROWN, target_faces=800, voxel=0.012, smooth=1)
    p.quadriflow = False
    rnd = random.Random(2)
    L = 0.95
    pts = [(-L, 0.13, 0.0), (-0.5, 0.14, 0.03), (0.0, 0.135, -0.02), (0.45, 0.14, 0.02), (L, 0.13, 0.0)]
    p.tube(rounded(pts, 0.15, n=3), 0.12, rseg=16)
    # knobs and bumps
    for x, z in ((-0.62, 0.1), (-0.15, -0.11), (0.3, 0.1), (0.66, -0.1)):
        p.blob((x, 0.15, z), (0.07, 0.07, 0.06), group='k%.1f' % x)
    # the forked side twig, rising toward the back
    p.tube([(-0.05, 0.16, -0.02), (-0.3, 0.36, -0.06), (-0.52, 0.56, -0.08)], [0.085, 0.072, 0.062], rseg=12)
    p.tube([(-0.31, 0.37, -0.06), (-0.16, 0.6, -0.06)], [0.066, 0.056], rseg=12)
    # darker bark strokes, short and tapering
    for x, y, ln in ((-0.68, 0.17, 0.13), (-0.3, 0.1, 0.17), (0.12, 0.17, 0.12), (0.42, 0.1, 0.15), (0.72, 0.17, 0.1), (-0.55, 0.05, 0.1), (0.2, 0.04, 0.1)):
        p.paint('bark', (x, y, 0.12), (ln, 0.014, 0.08), tint(BROWN, -0.25))
    # the pale cut end at +x with two rings
    cut = lambda q, n: q.x > L + 0.06 and n.x > 0.6
    p.paint_fn(cut, TAN)
    p.paint_fn(lambda q, n: cut(q, n) and 0.035 < math.hypot(q.y - 0.13, q.z) < 0.055, tint(BROWN, 0.15))
    p.paint_fn(lambda q, n: cut(q, n) and 0.075 < math.hypot(q.y - 0.13, q.z) < 0.092, tint(BROWN, 0.15))
    p.layer('leaf', base=GREEN, target_faces=260, voxel=0.007)
    LB, LT = Vector((-0.12, 0.6, -0.04)), Vector((0.2, 0.86, 0.0))
    p.capsule((-0.17, 0.56, -0.06), tuple(LB.lerp(LT, 0.12)), 0.03, group='pet')
    exact(p, 'leafblade', LEAF)
    leafblade(p, tuple(LB), tuple(LT + Vector((0.07, 0.05, 0.03))), 0.12, up=(-0.2, 0.1, 1), bend=0.1, two=GREEN)
    p.layer('skin')
    finish(p, 0.9, wide=True, outline=0.02)


# =================================================================== WATERING CAN
def prof_r(prof, y):
    """outer radius of a lathe profile at height y"""
    return max([r0 + (r1 - r0) * (y - y0) / (y1 - y0) for (r0, y0), (r1, y1) in zip(prof, prof[1:]) if min(y0, y1) <= y <= max(y0, y1) and abs(y1 - y0) > 1e-6] or [0.0])


def wateringcan():
    p = Prop('prop_word_wateringcan', base=GREEN, target_faces=1300, voxel=0.013)
    R, H = 0.46, 0.66
    prof = rounded([(0.0, 0.0), (R - 0.02, 0.0), (R, 0.08), (R + 0.02, H * 0.6), (R - 0.04, H), (0.22, H + 0.12), (0.0, H + 0.14)], 0.08, n=4)
    p.lathe(prof, seg=48)
    p.cyl((0, H + 0.1, 0), 0.14, 0.07, bevel=0.03)                          # filler cap ring
    # long spout to +x, from low on the body
    p.tube([(R - 0.1, 0.18, 0), (0.75, 0.42, 0), (1.05, 0.72, 0)], [0.1, 0.075, 0.065], rseg=14)
    # big loop handle over the top and back
    p.tube(rounded([(0.22, H + 0.05, 0), (0.18, H + 0.45, 0), (-0.25, H + 0.48, 0), (-0.55, H + 0.1, 0), (-0.5, 0.3, 0)], 0.18, n=5), 0.075, rseg=12)
    p.paint_fn(lambda q, n: 0.1 < q.y < 0.16 and math.hypot(q.x, q.z) > R - 0.06, tint(GREEN, 0.55))        # a pale band
    p.layer('rose', base=YELLOW, target_faces=500, voxel=0.009)
    d = Vector((0.3, 0.3, 0)).normalized()
    RC = Vector((1.1, 0.77, 0))
    p.lathe([(0.0, -0.06), (0.06, -0.06), (0.19, 0.06), (0.19, 0.1), (0.0, 0.1)], pos=tuple(RC), rot=(0, 0, -45), seg=32)
    face_n = Vector((math.sin(math.radians(45)), math.cos(math.radians(45)), 0))
    rose_face = lambda q, n: Vector(n).dot(face_n) > 0.8 and (q - RC).dot(face_n) > 0.07
    p.paint_fn(lambda q, n: rose_face(q, n) and any((q - (RC + face_n * 0.1 + Vector(o))).length < 0.028 for o in
               [(0, 0, 0)] + [(-0.09 * math.cos(math.radians(45)) * math.cos(a), 0.09 * math.sin(math.radians(45)) * math.cos(a), 0.09 * math.sin(a)) for a in [k * math.tau / 6 for k in range(6)]]),
               tint(YELLOW, -0.3))
    p.layer('cloth_drops', base=SKY, target_faces=500, voxel=0.008)
    for k in range(5):
        a = math.radians(-50 + 25 * k)
        dirv = (face_n * 0.75 + Vector((0, -0.5, 0)) + Vector((0, 0, math.sin(a) * 0.6))).normalized()
        c = RC + face_n * 0.15 + dirv * (0.28 + 0.06 * (k % 2))
        p.blob(tuple(c), (0.055, 0.055, 0.055), group='d%d' % k)
        p.blob(tuple(c - dirv * 0.06), (0.03, 0.03, 0.03), group='d%d' % k)
    # a daisy painted on the front
    rw = lambda y: prof_r(prof, y)
    exact(p, 'daisy', WHITE)
    p.sticker([(0.135 * (0.72 + 0.28 * abs(math.cos(3 * a)) ** 0.7) * math.cos(a), 0.135 * (0.72 + 0.28 * abs(math.cos(3 * a)) ** 0.7) * math.sin(a)) for a in [math.tau * k / 48 for k in range(48)]],
              0.38, rw, thick=0.02, ang=-0.1, lift=0.006)
    exact(p, 'daisyeye', YELLOW)
    p.sticker(circle_poly(0.05, 16), 0.38, rw, thick=0.02, ang=-0.1, lift=0.016)
    p.layer('skin')
    finish(p, 1.15, wide=True, outline=0.022)


# =================================================================== LADDER
def ladder():
    p = Prop('prop_word_ladder', base=RED, target_faces=1200, voxel=0.012)
    H, HW, TW = 1.9, 0.44, 0.38       # height, half width at the foot, half width at the top
    lean = 0.42                       # front frame foot sits this far forward of the top
    def rail(x0, x1, zf, zt):
        p.capsule((x0, 0.06, zf), (x1, H - 0.08, zt), 0.075)
    for s in (-1, 1):
        rail(s * HW, s * TW, lean, 0.06)         # front rails
        rail(s * HW, s * TW, -lean, -0.06)       # back rails
        p.blob((s * HW, 0.05, lean), (0.1, 0.05, 0.1), group='foot%dF' % s)
        p.blob((s * HW, 0.05, -lean), (0.1, 0.05, 0.1), group='foot%dB' % s)
    p.layer('platform', base=GREY, target_faces=300, voxel=0.01)
    p.box((0, H - 0.02, 0.0), (TW + 0.06, 0.05, 0.2), bevel=0.04)
    p.paint_fn(lambda q, n: n.y > 0.7 and abs(q.z) < 0.05, WHITE)
    p.layer('rungs', base=YELLOW, target_faces=900, voxel=0.01)
    for k in range(5):
        t = (k + 1) / 6
        y = 0.06 + (H - 0.14) * t
        z = lean + (0.06 - lean) * t
        hw = HW + (TW - HW) * t
        p.box((0, y, z + 0.02), (hw, 0.055, 0.085), bevel=0.04)
    # a small hinge spreader bar at the back
    p.layer('skin')
    p.capsule((-HW + 0.02, 0.7, -0.29), (HW - 0.02, 0.7, -0.29), 0.05, group='bar')
    finish(p, H + 0.05, outline=0.024)


# =================================================================== MOUNTAIN
def mountain():
    ROCK, SHADE = 0x9a93c4, 0x7f78ad
    p = Prop('prop_word_mountain', base=ROCK, target_faces=1300, voxel=0.015)
    peaks = ((-0.22, -0.08, 0.98, 1.75, 0.4), (0.68, 0.08, 0.66, 1.08, 2.0))

    def shape(cx, cz, R, Hh, ph, grow=0.0, y_from=0.0):
        """a craggy cone: seven soft ridges run down from the summit and spread at the foot"""
        def r_of(y):
            t = max(0.0, min(1.0, y / Hh))
            return R * (1 - t) ** 0.92 * (1 + 0.16 * (1 - t) ** 3) + 0.035
        def ridge(a, y):
            t = y / Hh
            return R * 0.16 * (1 - t) ** 0.8 * min(1.0, t * 6 + 0.35) * (abs(math.sin(a * 3.5 + ph + 0.5 * math.sin(3 * t))) - 0.55)
        return r_of, ridge
    NA, NY = 72, 40
    for cx, cz, R, Hh, ph in peaks:
        r_of, ridge = shape(cx, cz, R, Hh, ph)
        verts, faces = [], []
        for k in range(NY + 1):
            y = Hh * k / NY
            for i in range(NA):
                a = math.tau * i / NA
                r = max(0.012, r_of(y) + ridge(a, y)) * (0.35 if k == NY else 1)
                verts.append((cx + r * math.sin(a), y, cz + r * math.cos(a) * 0.72))
        for k in range(NY):
            for i in range(NA):
                j = (i + 1) % NA
                faces.append((k * NA + i, k * NA + j, (k + 1) * NA + j, (k + 1) * NA + i))
        faces += [tuple(range(NA)), tuple(NY * NA + i for i in range(NA))]
        p.mesh(verts, faces)

    def who(q):
        return min(peaks, key=lambda k: math.hypot(q.x - k[0], (q.z - k[1]) / 0.72) / (k[2] * max(0.05, 1.02 - q.y / k[3])))
    p.paint_fn(lambda q, n: n.x < -0.35 + 0.1 * math.sin(q.y * 9), SHADE)           # the shady side of each ridge

    def snow(q, n):
        cx, cz, R, Hh, ph = who(q)
        a = math.atan2(q.x - cx, q.z - cz)
        return q.y > Hh * 0.6 + 0.085 * math.sin(a * 7 + ph) + 0.045 * math.sin(a * 3 + 1)
    p.paint_fn(snow, WHITE)
    p.paint_fn(lambda q, n: snow(q, n) and n.x < -0.35 + 0.1 * math.sin(q.y * 9), 0xd9e6f7)
    # green foothills and three little fir trees
    p.layer('foot', base=0x74c45c, target_faces=600, voxel=0.015)
    for x, z, rx, ry, rz in ((-0.7, 0.42, 0.52, 0.16, 0.34), (0.1, 0.55, 0.66, 0.13, 0.32), (0.85, 0.42, 0.45, 0.15, 0.32)):
        p.blob((x, 0.03, z), (rx, ry, rz), group='hill')
    exact(p, 'pines', 0x2f8a3a)
    exact(p, 'trunks', BROWN)
    for x, z, h in ((-0.86, 0.55, 0.46), (-0.56, 0.68, 0.36), (0.62, 0.62, 0.42)):
        p.layer('trunks')
        p.cyl((x, 0.1, z), 0.035, 0.14, bevel=0, seg=8)
        p.layer('pines')
        for k in range(3):
            y0, r = 0.2 + h * 0.27 * k, h * (0.36 - 0.08 * k)
            p.lathe([(0, y0), (r * 0.9, y0 - 0.015), (r, y0 + 0.02), (0, y0 + h * 0.46)], pos=(x, 0, z), seg=14)
    p.layer('skin')
    finish(p, 1.75, wide=True, outline=0.024)


# =================================================================== IGLOO
def igloo():
    ICE, LINE = 0xffffff, 0x9fd0ee
    p = Prop('prop_word_igloo', base=LINE, target_faces=700, voxel=0.014)
    R, HY = 0.9, 0.96
    prof = [(R * math.sin(t), HY * math.cos(t)) for t in [math.pi / 2 * i / 24 for i in range(25)]]
    p.lathe(([(0.0, HY)] + prof[1:] + [(0.0, 0.0)])[::-1], seg=48)
    # rows of thick snow blocks, each a soft pillow, staggered like bricks, and one round block at the very top
    exact(p, 'blocksA', ICE)
    exact(p, 'blocksB', 0xeaf5fd)

    def surf(a, th, d):
        th = max(0.02, min(math.pi / 2, th))
        return ((R + d) * math.sin(th) * math.sin(a), (HY + d) * math.cos(th), (R + d) * math.sin(th) * math.cos(a))
    rows = [(1.555, 1.2, 14), (1.2, 0.86, 13), (0.86, 0.54, 10), (0.54, 0.27, 6)]
    for r, (t0, t1, n) in enumerate(rows):
        for k in range(n):
            a0 = math.tau * (k + (0.5 if r % 2 else 0.0)) / n
            half = math.pi / n
            am, g, gt = a0, 0.02 / math.sin((t0 + t1) / 2), 0.018
            if r < 2 and abs(math.atan2(math.sin(am), math.cos(am))) < 0.2:
                continue                                     # the tunnel joins here
            p.layer('blocksA' if (k * 2 + r) % 3 else 'blocksB')
            cell = [(am - half + g, t0 - gt), (am, t0 - gt), (am + half - g, t0 - gt), (am + half - g, t1 + gt), (am, t1 + gt), (am - half + g, t1 + gt)]
            tiles(p, surf, [cell], 0.05, inset=0.1, crown=0.3)
    p.layer('blocksA')
    p.lathe([(0, HY - 0.03), (0.22, HY - 0.05), (0.235, HY - 0.01), (0.2, HY + 0.035), (0.1, HY + 0.055), (0, HY + 0.06)], seg=20)
    # the tunnel: an arch of wedge blocks round a dark doorway
    p.layer('tunnel', base=LINE, target_faces=420, voxel=0.013)
    TR, Z0, Z1 = 0.42, 0.5, 1.2
    arch = [(TR * math.cos(math.pi * i / 20), 0.02 + TR * 1.05 * math.sin(math.pi * i / 20)) for i in range(21)]
    slab(p, [(TR, 0.0)] + arch + [(-TR, 0.0)], Z0, Z1 - 0.03)
    asurf = lambda u, z, d: ((TR + d) * math.cos(u), 0.02 + (TR * 1.05 + d) * math.sin(u), z)
    exact(p, 'archblocks', ICE)
    for z0, z1, n, sh in ((0.86, 1.2, 7, 0.0), (0.52, 0.85, 6, 0.0)):
        for k in range(n):
            u0, u1 = math.pi * k / n + 0.03, math.pi * (k + 1) / n - 0.03
            tiles(p, asurf, [[(u0, z1 - 0.012), (u1, z1 - 0.012), (u1, z0 + 0.012), (u0, z0 + 0.012)]], 0.055, inset=0.1, round_=False)
    p.layer('archface', base=0xeaf5fd, target_faces=360, voxel=0.011)       # the front ring of the arch
    ring = [((TR + 0.045) * math.cos(math.pi * i / 20), 0.02 + (TR * 1.05 + 0.045) * math.sin(math.pi * i / 20)) for i in range(21)]
    inner = [(0.285 * math.cos(math.pi * i / 20), 0.02 + 0.32 * math.sin(math.pi * i / 20)) for i in range(21)]
    slab(p, [(TR + 0.045, 0.0)] + ring + [(-TR - 0.045, 0.0)] + [(-0.285, 0.0)] + inner[::-1] + [(0.285, 0.0)], Z1 - 0.05, Z1 + 0.03)
    p.paint_fn(lambda q, n: n.z > 0.6 and q.y > 0.03 and any(abs((q.y - 0.02) * math.cos(u) - q.x * math.sin(u)) < 0.012 and q.x * math.cos(u) + (q.y - 0.02) * math.sin(u) > 0 for u in [math.pi * k / 7 for k in range(1, 7)]), LINE)
    exact(p, 'door', 0x2e4a7a)
    dr = [(0.3 * math.cos(math.pi * i / 16), 0.0 + 0.35 * math.sin(math.pi * i / 16)) for i in range(17)]
    slab(p, dr, Z1 - 0.045, Z1 - 0.02)
    # a snowy skirt round the foot
    p.layer('snow', base=WHITE, target_faces=700, voxel=0.015)
    for k in range(16):
        a = math.tau * (k + 0.5) / 16
        if math.cos(a) > 0.86:
            continue
        s = 0.14 + 0.05 * math.sin(k * 2.7)
        p.blob((0.95 * math.sin(a), 0.03, 0.95 * math.cos(a)), (0.24, s, 0.17), rot=(0, math.degrees(a), 0), group='sk')
    for s in (-1, 1):
        p.blob((s * 0.55, 0.03, 1.02), (0.2, 0.12, 0.2), group='sk')
    p.layer('skin')
    finish(p, 1.02, wide=True, outline=0.022)


# =================================================================== ZOO
def zoo():
    p = Prop('prop_word_zoo', base=ORANGE, target_faces=1200, voxel=0.013)
    PX, PH = 0.56, 1.5
    # two fat striped posts (orange / white bands), yellow ball caps
    for s in (-1, 1):
        p.cyl((s * PX, 0, 0), 0.13, PH, bevel=0.05)
        p.blob((s * PX, PH + 0.08, 0), (0.15, 0.13, 0.15), group='cap%d' % s)
    p.paint_fn(lambda q, n: int(q.y / 0.25) % 2 == 1 and q.y < PH - 0.02, WHITE)
    p.paint_fn(lambda q, n: q.y > PH, YELLOW)

    def ys(x):
        return PH - 0.1 + 0.24 * math.cos(x / PX * math.pi / 2)
    # the curved green arch sign between the posts
    p.layer('sign', base=GREEN, target_faces=800, voxel=0.011)
    for i in range(17):
        x = -PX + 2 * PX * i / 16
        p.box((x, ys(x), 0), (0.06, 0.2, 0.07), bevel=0.035)
    # the letters Z O O in fat white tubes on the sign
    p.layer('letters', base=WHITE, target_faces=700, voxel=0.008)
    LZ = 0.1
    zx = -0.32
    zy = ys(zx) - 0.02
    zp = [(zx - 0.08, zy + 0.1, LZ), (zx + 0.08, zy + 0.1, LZ), (zx - 0.08, zy - 0.1, LZ), (zx + 0.08, zy - 0.1, LZ)]
    for k in range(3):
        p.capsule(zp[k], zp[k + 1], 0.034, group='z%d' % k)
    for ox in (0.0, 0.32):
        p.ring((ox, ys(ox) - 0.02, LZ), 0.085, 0.034, rot=(90, 0, 0), scale=(0.8, 1.2), seg=24, rseg=8)
    # low wooden fences each side
    p.layer('fence', base=WOOD, target_faces=700, voxel=0.011)
    for s in (-1, 1):
        for k in range(2):
            x = s * (PX + 0.2 + 0.26 * k)
            p.box((x, 0.3, 0.05), (0.06, 0.3, 0.045), bevel=0.035)
            p.blob((x, 0.6, 0.05), (0.065, 0.05, 0.045), group='pk%d%d' % (s, k))
        for y in (0.2, 0.44):
            p.box((s * (PX + 0.33), y, 0.11), (0.24, 0.05, 0.03), bevel=0.025)
    p.paint_fn(lambda q, n: n.z > 0.7 and q.z > 0.12 and any(abs(q.y - yy) < 0.012 for yy in (0.2, 0.44)), tint(WOOD, -0.2))
    # giraffe head and neck peeking over the left fence
    p.layer('giraffe', base=YELLOW, target_faces=900, voxel=0.011)
    gx = -(PX + 0.5)
    p.capsule((gx + 0.04, 0.2, -0.1), (gx, 1.12, -0.06), 0.12, r2=0.1, group='gneck')
    HC = Vector((gx - 0.04, 1.3, 0.02))
    p.blob(tuple(HC), (0.2, 0.18, 0.19), group='ghead')
    p.blob(tuple(HC + Vector((0.05, -0.08, 0.14))), (0.13, 0.1, 0.12), group='ghead')
    for s in (-1, 1):
        p.capsule(tuple(HC + Vector((s * 0.08, 0.12, -0.05))), tuple(HC + Vector((s * 0.1, 0.3, -0.07))), 0.03, group='horn%d' % s)
        p.blob(tuple(HC + Vector((s * 0.1, 0.31, -0.07))), (0.05, 0.05, 0.05), group='horn%d' % s)
        p.blob(tuple(HC + Vector((s * 0.23, 0.08, -0.06))), (0.1, 0.04, 0.045), rot=(0, 0, s * -25), group='gear%d' % s)
    PATCH = mix(ORANGE, BROWN, 0.5)
    for i, (dx, y, dz) in enumerate([(0.05, 0.42, 0.1), (-0.05, 0.62, 0.11), (0.06, 0.84, 0.1), (-0.04, 1.02, 0.09)]):
        p.paint('sp%d' % i, (gx + dx, y, -0.1 + dz), (0.075, 0.075, 0.09), PATCH)
    p.paint_group(['horn-1', 'horn1'], PATCH, only=lambda q: q.y > HC.y + 0.27)
    p.paint_group('ghead', tint(YELLOW, 0.45), only=lambda q: q.z > HC.z + 0.2 and q.y < HC.y - 0.04)
    # monkey tail hanging from the right end of the sign, curling at the tip
    p.layer('tail', base=BROWN, target_faces=500, voxel=0.01)
    tx = PX - 0.24
    ty = ys(tx) - 0.1
    tpts = [(tx, ty - 0.1, 0.02), (tx + 0.02, ty - 0.4, 0.04), (tx - 0.03, ty - 0.62, 0.06), (tx - 0.12, ty - 0.74, 0.07), (tx - 0.2, ty - 0.66, 0.07), (tx - 0.13, ty - 0.58, 0.07)]
    p.tube(rounded(tpts, 0.07, n=4), 0.048, rseg=10)
    p.layer('skin')
    p.bone('body', (0, 0, 0), (0, PH, 0))
    p.bone('head', tuple(HC - Vector((0, 0.18, 0))), tuple(HC + Vector((0, 0.4, 0))), parent='body', region=lambda q: (q - HC).length < 0.45 and q.y > HC.y - 0.2 and q.x < -PX - 0.05)
    p.chain('tail', [tpts[0], tpts[1], tpts[2], tpts[4]], 'body', region=lambda q: tx - 0.28 < q.x < tx + 0.1 and q.y < ty - 0.08 and q.y > 0.5 and abs(q.x) < PX - 0.1)
    p.neck = (99, 99)
    p.face(center=tuple(HC + Vector((0.0, 0.02, 0.0))), radius=0.18, faceScale=1.0, mouthZ=0.08, mouthY=-0.02)
    finish(p, PH + 0.2, wide=True, outline=0.022, body=False)


# =================================================================== WORD-CARD VARIANTS OF REUSED OUTSIDE MODELS
def slab(p, poly, z0, z1, at=(0, 0, 0)):
    """extrude a 2D outline (x, y) along z"""
    m = len(poly)
    verts = [(x + at[0], y + at[1], z0 + at[2]) for x, y in poly] + [(x + at[0], y + at[1], z1 + at[2]) for x, y in poly]
    faces = [tuple(range(m)), tuple(range(2 * m - 1, m - 1, -1))] + [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)]
    p.mesh(verts, faces)


def star():
    p = Prop('prop_word_star', base=YELLOW, target_faces=1500, voxel=0.015)
    R = 1.0
    sp = [q[:2] for q in rounded([(R * (1 if i % 2 == 0 else 0.53) * math.cos(math.radians(90 + 36 * i)), R * (1 if i % 2 == 0 else 0.53) * math.sin(math.radians(90 + 36 * i))) for i in range(10)], 0.2, n=5, closed=True)]
    cy = -min(y for _, y in sp)
    # one plump cushion: the outline shrinks toward the middle while the face swells out
    m, ks = len(sp), [1.0, 0.985, 0.94, 0.86, 0.74, 0.58, 0.4, 0.2]
    zs = [0.0] + [0.1 + 0.27 * (1 - k ** 2.4) ** 0.62 for k in ks[1:]]
    rings = [(k, -z) for k, z in zip(ks[::-1], zs[::-1])] + list(zip(ks, zs))[1:]
    verts = [(x * k, cy + y * k, z) for k, z in rings for x, y in sp]
    faces = [(r * m + i, r * m + (i + 1) % m, (r + 1) * m + (i + 1) % m, (r + 1) * m + i) for r in range(len(rings) - 1) for i in range(m)]
    faces += [tuple(range(m)), tuple((len(rings) - 1) * m + i for i in range(m))]
    p.mesh(verts, faces)
    finish(p, cy + R, wide=True, outline=0.026)


def cloud():
    p = Prop('prop_word_cloud', base=WHITE, target_faces=2000, voxel=0.018)
    # round billows piled on a flat base, big ones behind, small ones bubbling up in front
    puffs = [(-0.95, 0.46, 0.0, 0.44), (-0.45, 0.84, -0.06, 0.56), (0.25, 1.02, -0.08, 0.64), (0.86, 0.68, -0.02, 0.5), (1.24, 0.4, 0.04, 0.34),
             (-0.62, 0.42, 0.26, 0.38), (-0.02, 0.5, 0.32, 0.46), (0.58, 0.42, 0.28, 0.4), (-1.24, 0.34, 0.06, 0.28)]
    for i, (x, y, z, r) in enumerate(puffs):
        p.blob((x, y, z), (r, r, r * 0.9), group='puff%d' % i)
    p.blob((0, 0.3, 0.04), (1.32, 0.26, 0.5), group='belly')
    p.paint_fn(lambda q, n: q.y < 0.3 + 0.05 * math.sin(q.x * 6.5 + 0.5), 0xcfe6fa)              # the shady underside
    p.paint_fn(lambda q, n: q.y < 0.17 + 0.03 * math.sin(q.x * 6.5 + 0.9), 0xb3d5f4)
    p.layer('skin')
    ground(p)
    finish(p, 1.66, wide=True, outline=0.026)


def flower():
    p = Prop('prop_word_flower', base=0x9a6a42, target_faces=300, voxel=0.013)
    # a big happy daisy growing out of a little mound: long white petals in two rings round a golden button
    p.blob((0, 0.08, 0), (0.42, 0.1, 0.34))
    p.layer('turf', base=0x58b848, target_faces=420, voxel=0.013)
    p.blob((0, 0.14, 0), (0.41, 0.08, 0.33), group='t')
    for k in range(8):
        a = math.tau * k / 8
        p.blob((0.35 * math.cos(a), 0.11, 0.28 * math.sin(a)), (0.1, 0.08, 0.1), group='t')
    C = Vector((0.0, 1.42, 0.12))
    p.layer('stem', base=0x3f9d45, target_faces=260, voxel=0.011)
    p.tube(rounded([(0, 0.15, 0), (0.05, 0.6, 0.0), (0.02, 1.0, 0.0), (0, 1.36, 0.02)], 0.2, n=4), 0.055, rseg=12)
    exact(p, 'leaves', LEAF)
    for s, y, ln in ((1, 0.42, 0.52), (-1, 0.56, 0.46)):
        b = Vector((0.03, y, 0.02))
        leafblade(p, tuple(b), tuple(b + Vector((s * ln, 0.24, 0.12))), 0.14, up=(-s * 0.3, 0.6, 0.75), bend=0.16, two=GREEN, curl=0.05)
    tilt = Matrix.Rotation(math.radians(-10), 3, 'X')
    petal = lambda t: math.sin(math.pi * min(1.0, 0.09 + 0.91 * t) ** 1.25) ** 0.55
    for ring, (n, r0, ln, w, z, col, two) in enumerate(((11, 0.1, 0.5, 0.135, -0.03, 0xeef0fb, 0xeef0fb), (11, 0.1, 0.46, 0.125, 0.02, WHITE, WHITE))):
        nm = 'petals%d' % ring
        exact(p, nm, col)
        for k in range(n):
            a = math.tau * (k + 0.5 * ring) / n
            d = Vector((math.cos(a), math.sin(a), 0))
            leafblade(p, tuple(C + tilt @ (d * r0 + Vector((0, 0, z)))), tuple(C + tilt @ (d * (r0 + ln) + Vector((0, 0, z + 0.05)))), w,
                      up=tuple(tilt @ Vector((0, 0, 1))), bend=0.06, fold=0.1, thick=0.028, nu=8, nv=2, shape=petal, even=False)
    p.layer('eye', base=YELLOW, target_faces=420, voxel=0.01)
    p.blob(tuple(C + tilt @ Vector((0, 0, 0.05))), (0.21, 0.21, 0.11), rot=(-10, 0, 0), group='e')
    p.paint_fn(lambda q, n: any((q - C - tilt @ Vector((r * math.cos(k * 2.4), r * math.sin(k * 2.4), 0.13))).length < 0.055 and
                                math.hypot((q - C).x - r * math.cos(k * 2.4), (q - C).y - (tilt @ Vector((0, r * math.sin(k * 2.4), 0.13))).y) < 0.02
                                for k, r in [(k, 0.045 * math.sqrt(k + 0.5)) for k in range(12)]), 0xf0a21f)
    p.layer('skin')
    ground(p)
    finish(p, 2.0, outline=0.022)


def umbrella():
    rebake('prop_umbrella.py', 'prop_umbrella', 'prop_word_umbrella', tints={'skin': RED})


def palm():
    rebake('prop_palm.py', 'prop_palm', 'prop_word_palm', tints={'fronds': GREEN})


def shop():
    WALL, BRICK, TRIM = 0xffd9c9, 0xf5bfae, 0xfff6e8
    p = Prop('prop_word_shop', base=WALL, target_faces=700, voxel=0.015)
    W, H, D = 0.92, 1.36, 0.46
    p.box((0, H / 2, 0), (W, H / 2, D), bevel=0.05)
    # a few bricks showing through the plaster
    exact(p, 'bricks', BRICK)
    front = lambda u, v, d: (u, v, D + d)
    for x, y in ((-0.82, 0.24), (-0.8, 1.2), (0.1, 0.34), (0.12, 0.72), (0.83, 0.96), (0.82, 0.3), (0.06, 1.2), (-0.83, 0.62)):
        tiles(p, front, [[(x - 0.06, y - 0.032), (x + 0.06, y - 0.032), (x + 0.06, y + 0.032), (x - 0.06, y + 0.032)]], 0.012, round_=False)
    p.layer('base', base=0x8fa0b5, target_faces=260, voxel=0.013)
    p.box((0, 0.06, 0.03), (W + 0.05, 0.06, D + 0.05), bevel=0.03)
    p.box((0.52, 0.045, D + 0.14), (0.26, 0.045, 0.14), bevel=0.03)                    # the doorstep
    p.layer('roof', base=0x3f8cff, target_faces=420, voxel=0.013)
    p.box((0, H + 0.02, 0.0), (W + 0.08, 0.06, D + 0.08), bevel=0.045)
    p.box((0, H + 0.11, -0.02), (W - 0.04, 0.06, D - 0.04), bevel=0.04)
    # the sign: a rounded board with a cupcake, so she can see what they sell
    SZ = 0.3
    p.layer('sign', base=0xffcf3f, target_faces=420, voxel=0.013)
    brd = rounded([(-0.5, H + 0.06), (0.5, H + 0.06), (0.5, H + 0.34), (0.3, H + 0.5), (0.0, H + 0.6), (-0.3, H + 0.5), (-0.5, H + 0.34)], 0.1, n=4, closed=True)
    slab(p, [q[:2] for q in brd], SZ - 0.06, SZ + 0.05)
    gap = poly_gap([q[:2] for q in brd])
    p.paint_fn(lambda q, n: n.z > 0.5 and gap(q.x, q.y) > 0.05, TRIM)
    cy = H + 0.16
    p.layer('caseA', base=0xf08a4b, target_faces=200, voxel=0.01)
    slab(p, [(-0.1, cy), (0.1, cy), (0.14, cy + 0.14), (-0.14, cy + 0.14)], SZ + 0.03, SZ + 0.1)
    p.paint_fn(lambda q, n: abs(((q.x + 1) / 0.056) % 1 - 0.5) < 0.2, 0xffb37a)
    p.layer('swirl', base=0xff86c2, target_faces=420, voxel=0.01)
    for y, r in ((0.165, 0.165), (0.225, 0.125), (0.275, 0.08)):
        p.blob((0, cy + y, SZ + 0.08), (r, 0.042, 0.055), group='s%.2f' % y)
    p.layer('cherry', base=RED, target_faces=120, voxel=0.009)
    p.blob((0, cy + 0.335, SZ + 0.09), (0.045, 0.045, 0.04), group='c')
    # the awning: eight bright stripes, each one plank of cloth with a round scalloped end
    AW, AY, N = W + 0.05, H - 0.1, 8
    A0, A1 = Vector((0, AY, D - 0.02)), Vector((0, AY - 0.3, D + 0.4))
    run, nrm = (A1 - A0), Vector((0, 0.42, 0.3)).normalized()
    exact(p, 'stripeR', 0xf4504c)
    exact(p, 'stripeW', 0xfffaf0)
    sw = 2 * AW / N
    for k in range(N):
        p.layer('stripeR' if k % 2 == 0 else 'stripeW')
        x0 = -AW + sw * k
        path = [A0, A0 + run * 0.5 + nrm * 0.02, A1]
        verts, faces = [], []
        for c in path:
            for x in (x0, x0 + sw):
                verts += [tuple(c + Vector((x, 0, 0)) + nrm * 0.022), tuple(c + Vector((x, 0, 0)) - nrm * 0.022)]
        for r in range(2):
            a = r * 4
            faces += [(a, a + 2, a + 6, a + 4), (a + 1, a + 5, a + 7, a + 3), (a, a + 4, a + 5, a + 1), (a + 2, a + 3, a + 7, a + 6)]
        faces += [(0, 1, 3, 2), (8, 10, 11, 9)]
        p.mesh(verts, faces)
        sc = [(x0, A1.y + 0.025), (x0 + sw, A1.y + 0.025)] + [(x0 + sw / 2 + sw / 2 * math.cos(math.pi * i / 8), A1.y - 0.05 - 0.085 * math.sin(math.pi * i / 8)) for i in range(9)]
        slab(p, sc, A1.z - 0.018, A1.z + 0.022)
    # the window: a white frame, two shelves of good things
    WX, WY, WW, WH = -0.36, 0.56, 0.44, 0.29
    exact(p, 'glass', 0xbfe6fb)
    p.box((WX, WY, D + 0.005), (WW, WH, 0.012), bevel=0)
    p.layer('frame', base=TRIM, target_faces=600, voxel=0.012)
    for y in (-1, 1):
        p.box((WX, WY + y * WH, D + 0.03), (WW + 0.045, 0.036, 0.042), bevel=0.022)
    for x in (-1, 1):
        p.box((WX + x * WW, WY, D + 0.03), (0.036, WH + 0.036, 0.042), bevel=0.022)
    p.box((WX, WY - WH - 0.02, D + 0.06), (WW + 0.09, 0.034, 0.075), bevel=0.022)
    p.layer('loaf', base=0xe0a058, target_faces=300, voxel=0.011)
    for x in (-0.2, 0.0):
        p.blob((WX + x - 0.1, WY - WH + 0.1, D + 0.06), (0.1, 0.075, 0.05), group='l%.1f' % x)
    p.layer('apples', base=0xf4504c, target_faces=300, voxel=0.011)
    for x, y in ((0.1, 0.09), (0.24, 0.09), (0.17, 0.19)):
        p.blob((WX + x + 0.05, WY - WH + y, D + 0.06), (0.072, 0.066, 0.05), group='a%.2f' % x)
    # the door, with its own little window
    DX = 0.52
    p.layer('door', base=0x2f78e0, target_faces=300, voxel=0.012)
    p.box((DX, 0.47, D + 0.015), (0.22, 0.4, 0.035), bevel=0.035)
    exact(p, 'doorglass', 0xbfe6fb)
    dg = [q[:2] for q in rounded([(DX - 0.13, 0.52), (DX + 0.13, 0.52), (DX + 0.13, 0.78), (DX - 0.13, 0.78)], 0.05, n=3, closed=True)]
    slab(p, dg, D + 0.045, D + 0.06)
    p.layer('knob', base=YELLOW, target_faces=100, voxel=0.008)
    p.blob((DX - 0.15, 0.42, D + 0.07), (0.035, 0.035, 0.03), group='k')
    p.layer('skin')
    finish(p, H + 0.6, outline=0.022)


def bridge():
    STONE = GREY
    p = Prop('prop_word_bridge', base=STONE, target_faces=2000, voxel=0.012)
    # a humpback stone bridge (side view along x) over a little blue stream
    L, T, Z = 1.1, 0.24, 0.42                  # half span, deck thickness, half width
    top = [(x, 0.62 * math.cos(x / L * math.pi / 2) ** 0.8 + 0.18) for x in [-L + 2 * L * i / 24 for i in range(25)]]
    hole = [(0.48 * math.cos(math.pi * i / 20), 0.42 * math.sin(math.pi * i / 20)) for i in range(21)]
    # outline: top edge left to right, down to the right foot, under-arch right to left, left foot
    outline = [(x, y + T) for x, y in top] + [(L, 0.0)] + [(x, y) for x, y in hole] + [(-L, 0.0)]
    outline = [(x, max(0.0, y)) for x, y in outline]
    p.layers['skin']['eps'] = 0.016
    slab(p, outline, -Z, Z)
    # stone block lines on the faces
    p.paint_fn(lambda q, n: abs(n.z) > 0.7 and (abs(((q.y + 0.02) % 0.26) - 0.13) > 0.115 or abs(((q.x + (0.21 if int((q.y + 0.02) / 0.26) % 2 else 0)) % 0.42) - 0.21) > 0.195), SLATE)
    p.paint_fn(lambda q, n: n.y > 0.6, tint(STONE, 0.3))
    # wooden railings on both sides
    p.layer('rails', base=WOOD, target_faces=900, voxel=0.011)
    for s in (-1, 1):
        zz = s * (Z - 0.06)
        posts = [top[i] for i in (2, 7, 12, 17, 22)]
        for x, y in posts:
            p.capsule((x, y + T, zz), (x, y + T + 0.3, zz), 0.055, group='post%d%.2f' % (s, x))
        rail = [(x, y + T + 0.3, zz) for x, y in top[2:23]]
        p.tube(rail, 0.045, rseg=8)
    p.layer('water', base=BLUE, target_faces=400, voxel=0.012)
    p.box((0, 0.025, 0.0), (0.42, 0.025, 0.9), bevel=0.02)
    p.paint_fn(lambda q, n: n.y > 0.5 and abs(((q.z * 4) % 1) - 0.5) < 0.08 and abs(q.x) < 0.3, SKY)
    p.layer('skin')
    finish(p, 1.4, wide=True, outline=0.024)


def turf_tile(p, tilt):
    """an oval slab of ground for flat things (puddle, mud): soil below, a grass top that laps over the edge in soft
    scallops, tipped toward the child so its face reads at card height. Returns tp(x, y, z): tile space -> model space"""
    t = math.radians(tilt)
    c, s = math.cos(t), math.sin(t)
    LIFT = 0.92

    def tp(x, y, z):
        return (x, y * c - z * s + LIFT, y * s + z * c)

    def back(q):
        return Vector((q.x, (q.y - LIFT) * c + q.z * s, -(q.y - LIFT) * s + q.z * c))
    NA = 72
    rim = lambda a: 1 + 0.025 * math.sin(3 * a + 1) + 0.02 * math.sin(5 * a)
    rings = [(0.8, -0.27), (0.95, -0.22), (1.01, -0.1), (1.07, -0.03), (1.09, 0.03), (1.05, 0.085), (0.97, 0.1)]
    verts = [tp(1.12 * r * rim(a) * math.cos(a), y, 0.86 * r * rim(a) * math.sin(a)) for r, y in rings for a in [math.tau * i / NA for i in range(NA)]]
    faces = [(k * NA + i, k * NA + (i + 1) % NA, (k + 1) * NA + (i + 1) % NA, (k + 1) * NA + i) for k in range(len(rings) - 1) for i in range(NA)]
    faces += [tuple(range(NA)), tuple((len(rings) - 1) * NA + i for i in range(NA))]
    p.mesh(verts, faces)
    ang = lambda q: math.atan2(back(q).z / 0.86, back(q).x / 1.12)
    p.paint_fn(lambda q, n: back(q).y < -0.045 + 0.04 * math.sin(ang(q) * 17), 0x9a6a42)
    p.paint_fn(lambda q, n: back(q).y < -0.17 + 0.012 * math.sin(ang(q) * 9), 0x7f5433)
    return tp


def tufts(p, tp, spots):
    """little three-bladed tufts standing on a tipped tile"""
    exact(p, 'tufts', 0x2f8a3a)
    for x, z, h in spots:
        for dx, k in ((-0.07, 0.72), (0.0, 1.0), (0.07, 0.8)):
            b = Vector(tp(x + dx * 0.3, 0.08, z))
            leafblade(p, tuple(b), tuple(Vector(tp(x + dx * 1.3, 0.08, z)) + Vector((0, h * k, 0.05))), 0.035, up=(0, 0.1, 1), bend=0.02, thick=0.014, nu=5, nv=2,
                      shape=lambda t: (1 - t) ** 0.6 * min(1.0, 0.7 + 2 * t), two=0x4cb04c)


def puddle():
    p = Prop('prop_word_puddle', base=0x74cc58, target_faces=900, voxel=0.015)
    tp = turf_tile(p, 52)
    # the pool: a rounded wobbly outline with a pale wet edge; the sky and a little cloud mirrored in it
    out = lambda a, k=1.0: (k * 0.83 * math.cos(a) * (1 + 0.09 * math.sin(3 * a + 0.4)), k * 0.6 * math.sin(a) * (1 + 0.1 * math.cos(2 * a)))

    def pool(name, col, k, y0, y1):
        exact(p, name, col)
        m = 44
        P = [out(math.tau * i / m, k) for i in range(m)]
        p.mesh([tp(x, y0, z) for x, z in P] + [tp(x * 0.985, y1, z * 0.985) for x, z in P],
               [tuple(range(m)), tuple(range(2 * m - 1, m - 1, -1))] + [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)])
    pool('wet', 0xa9dcff, 1.0, 0.05, 0.118)
    pool('water', 0x3f97f5, 0.92, 0.06, 0.132)
    T = math.radians(52)
    loc = lambda q: Vector((q.x, (q.y - 0.92) * math.cos(T) + q.z * math.sin(T), -(q.y - 0.92) * math.sin(T) + q.z * math.cos(T)))
    p.paint_fn(lambda q, n: min(math.hypot((loc(q).x + 0.36 - dx) / r, (loc(q).z + 0.17 - dz) / r) for dx, dz, r in ((-0.13, 0.02, 0.085), (0.0, -0.03, 0.12), (0.14, 0.015, 0.09), (0.0, 0.05, 0.1))) < 1, 0xd8effF)
    # rings spreading from a raindrop that has just landed, and its little crown of splash
    exact(p, 'ripples', 0xc4e8ff)
    cx, cz = 0.24, 0.12
    for r in (0.17, 0.32):
        p.tube([tp(cx + r * 1.15 * math.cos(a), 0.134, cz + r * 0.95 * math.sin(a)) for a in [math.tau * i / 30 for i in range(30)]], 0.017, closed=True, rseg=6)
    p.layer('splash', base=0x6db8ff, target_faces=420, voxel=0.01)
    b = Vector(tp(cx, 0.13, cz))
    for k, (dx, dy, dz, r) in enumerate(((0.0, 0.3, 0.06, 0.06), (-0.14, 0.2, 0.05, 0.042), (0.15, 0.22, 0.05, 0.046))):
        c = b + Vector((dx, dy, dz))
        p.blob(tuple(c), (r, r * 1.12, r), group='d%d' % k)
        p.capsule(tuple(c + Vector((0, r * 0.8, 0))), tuple(c + Vector((dx * 0.08, r * 2.0, 0))), r * 0.5, r2=0.012, group='d%d' % k)
    tufts(p, tp, ((-0.95, 0.32, 0.26), (0.95, -0.3, 0.26), (-0.72, -0.62, 0.2), (0.62, 0.66, 0.18)))
    p.layer('stones', base=0xc9ced6, target_faces=300, voxel=0.012)
    for x, z, r in ((-0.6, 0.62, 0.09), (-0.46, 0.71, 0.06), (0.98, 0.12, 0.075)):
        p.blob(tp(x, 0.1, z), (r, r * 0.7, r * 0.8), group='s%.2f' % x)
    p.layer('skin')
    ground(p)
    finish(p, 1.4, wide=True, outline=0.022)


def mud():
    MUD, MUD_D, MUD_L = 0x8a5a36, 0x6d4326, 0xa87449
    p = Prop('prop_word_mud', base=0x74cc58, target_faces=900, voxel=0.015)
    tp = turf_tile(p, 50)
    # a thick gloopy splat: a fat middle, fingers squirting out, loose blobs; two wellies have squelched through it
    p.layer('mud', base=MUD, target_faces=1900, voxel=0.013)
    p.blob(tp(0, 0.1, 0), (0.66, 0.1, 0.46), rot=(50, 0, 0), group='m')
    for a, r, w in ((0.2, 0.86, 0.13), (0.85, 0.74, 0.12), (1.5, 0.66, 0.15), (2.2, 0.8, 0.12), (2.9, 0.86, 0.15), (3.6, 0.74, 0.12), (4.25, 0.72, 0.14), (4.95, 0.68, 0.12), (5.6, 0.8, 0.14)):
        for k in range(5):
            u = 0.55 + 0.45 * k / 4
            ww = w * (0.8 if k in (2, 3) else 1.05)
            p.blob(tp(r * u * math.cos(a), 0.1, 0.72 * r * u * math.sin(a)), (ww, 0.075, ww), rot=(50, 0, 0), group='m')
    for i, (x, z, r) in enumerate(((0.93, 0.36, 0.07), (-0.98, -0.12, 0.08), (0.52, -0.68, 0.07), (-0.5, 0.68, 0.06))):
        p.blob(tp(x, 0.1, z), (r, r * 0.6, r), rot=(50, 0, 0), group='dr%d' % i)
    T = math.radians(50)
    loc = lambda q: Vector((q.x, (q.y - 0.92) * math.cos(T) + q.z * math.sin(T), -(q.y - 0.92) * math.sin(T) + q.z * math.cos(T)))

    def print_(q, n):
        l = loc(q)
        if l.y < 0.1:
            return False
        for x, z, a in ((-0.24, 0.03, 0.22), (0.2, -0.1, 0.1)):
            u, v = (l.x - x) * math.cos(a) + (l.z - z) * math.sin(a), -(l.x - x) * math.sin(a) + (l.z - z) * math.cos(a)
            sole = (u / 0.115) ** 2 + ((v + 0.09) / 0.17) ** 2 < 1
            heel = (u / 0.095) ** 2 + ((v - 0.2) / 0.09) ** 2 < 1
            if (sole or heel) and abs(((v + 1) / 0.062) % 1 - 0.5) < 0.33:
                return True
        return False
    p.paint_fn(print_, MUD_D)
    p.layer('bubbles', base=MUD_L, target_faces=420, voxel=0.01)
    for i, (x, z, r) in enumerate(((0.52, 0.08, 0.1), (0.42, 0.25, 0.065), (-0.56, -0.14, 0.085))):
        p.blob(tp(x, 0.17, z), (r, r * 0.85, r), rot=(50, 0, 0), group='b%d' % i)
    tufts(p, tp, ((-0.95, 0.34, 0.26), (0.92, -0.38, 0.26), (-0.72, -0.64, 0.2), (0.6, 0.68, 0.18)))
    p.layer('skin')
    ground(p)
    finish(p, 1.4, wide=True, outline=0.022)


def island():
    p = Prop('prop_word_island', base=BLUE, target_faces=800, voxel=0.014)
    # blue water disc
    p.cyl((0, 0, 0), 1.05, 0.16, bevel=0.06, scale=(1.0, 0.8), seg=64)
    for r, a0, a1 in ((0.86, 0.3, 1.0), (0.9, 1.7, 2.3), (0.84, 3.4, 4.1), (0.9, 5.0, 5.7)):      # curled wave strokes on the water
        p.paint_fn(lambda q, n, r=r, a0=a0, a1=a1: n.y > 0.6 and a0 < math.atan2(q.z / 0.8, q.x) % math.tau < a1 and
                   abs(math.hypot(q.x, q.z / 0.8) - r - 0.02 * math.sin(14 * math.atan2(q.z, q.x))) < 0.016, 0x9fd6ff)
    p.layer('foam', base=WHITE, target_faces=500, voxel=0.01)
    p.ring((0, 0.16, 0), 0.66, 0.045, scale=(1.0, 0.8), seg=48, rseg=8)
    p.layer('sand', base=tint(YELLOW, 0.35), target_faces=600, voxel=0.013)
    p.blob((0, 0.2, 0), (0.62, 0.22, 0.48), group='s')
    p.blob((0.2, 0.3, -0.05), (0.38, 0.2, 0.3), group='s')
    # palm: a curved ringed trunk, six arching fronds, three coconuts
    p.layer('trunk', base=WOOD, target_faces=500, voxel=0.011)
    tr = [(0.1, 0.35, -0.05), (0.16, 0.75, -0.05), (0.08, 1.15, -0.05), (-0.08, 1.48, -0.04)]
    trp = rounded(tr, 0.2, n=4)
    p.tube(trp, [0.115 - 0.045 * i / (len(trp) - 1) for i in range(len(trp))], rseg=12)
    p.paint_fn(lambda q, n: abs(((q.y - 0.35) % 0.16) - 0.08) > 0.065, tint(WOOD, -0.2))
    TOP = Vector((-0.08, 1.5, -0.04))
    exact(p, 'fronds', 0x3aa345)
    comb = lambda t: (t ** 0.5) * ((1 - t) ** 0.55) / 0.62 * (0.86 + 0.14 * math.cos(t * math.tau * 6))        # a feathered edge
    for k in range(8):
        a = math.tau * k / 8 + 0.2
        d = Vector((math.cos(a), 0, math.sin(a) * 0.85))
        ln = (0.78, 0.7)[k % 2]
        leafblade(p, tuple(TOP), tuple(TOP + d * ln + Vector((0, 0.26 if k % 2 else 0.14, 0))), 0.14, up=(0, 1, 0), bend=0.1, fold=-0.45, thick=0.016,
                  nu=14, nv=2, shape=comb, two=GREEN, curl=0.38)
    p.layer('nuts', base=BROWN, target_faces=300, voxel=0.009)
    for k in range(3):
        a = math.tau * k / 3 + 0.5
        p.blob(tuple(TOP + Vector((0.09 * math.cos(a), -0.08, 0.09 * math.sin(a)))), (0.075, 0.075, 0.075), group='n%d' % k)
    p.layer('skin')
    ground(p)
    finish(p, 1.75, wide=True, outline=0.022)


MODELS = dict(prop_word_grass=grass, prop_word_stick=stick, prop_word_wateringcan=wateringcan, prop_word_ladder=ladder,
              prop_word_mountain=mountain, prop_word_igloo=igloo, prop_word_zoo=zoo,
              prop_word_star=star, prop_word_cloud=cloud, prop_word_flower=flower, prop_word_umbrella=umbrella,
              prop_word_palm=palm, prop_word_shop=shop, prop_word_bridge=bridge, prop_word_puddle=puddle, prop_word_mud=mud,
              prop_word_island=island)
for name, fn in MODELS.items():
    if not ONLY or name in ONLY:
        fn()
