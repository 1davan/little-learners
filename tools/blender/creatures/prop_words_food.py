"""WORDS batch 4: meals, snacks and drinks (docs/design/WORDS.md, words 91-120). One script, 19 models
(ONLY=prop_word_toast,prop_word_jam builds a subset). Game space: x right, y up, +z faces the child, bottom at y 0.
Every model is "one serving": bowls and plates come from ONE shared profile (bowl(), plate()) in different colours so the
crockery reads as a set; spoons come from spoon(). Food is slightly glossy: at most one hard-edged highlight band.
Natural sizes keep a cup smaller than a cake; the word card scales each to its 2 x 2 x 2 box (extras fit / wide).
  prop_word_toast      upright slice, brown crust, toasted face, melting butter pat               bones: body
  prop_word_jam        red jam jar, gingham cloth lid tied with string, label + strawberry, jam spoon      body
  prop_word_honey      beehive pot, dipper above it with a fat drip, bee sticker                  body, drip
  prop_word_cereal     blue bowl, milk, 14 coloured loops, spoon on the rim                        body
  prop_word_soup       green two-handled bowl, orange soup, white swirl, 3 steam curls, spoon      body, steam.1-3
  prop_word_pasta      yellow bowl heaped with bow ties, red sauce, basil leaf                     body
  prop_word_noodles    red bowl, noodle tangle, two noodles lifted on a fork                      body, fork
  prop_word_pizza      a tilted slice: puffy crust, drippy cheese, 3 pepperoni, 2 pepper bits      body
  prop_word_sausage    two curved grilled sausages on a white plate                               body
  prop_word_chips      red cone-box with a white stripe, 9 chips                                  body
  prop_word_pancake    stack of 3 on a plate, butter, syrup drips                                 body
  prop_word_cake       birthday cake on a stand, wedge pulled out, candle                         body, flame
  prop_word_popcorn    striped tub overflowing with popcorn, two kernels mid-air                  body, pop.1, pop.2
  prop_word_chocolate  2 x 4 bar, bitten corner, purple foil with a yellow band peeled back        body
  prop_word_jelly      fluted red jelly on a plate                                                body, tail.1, tail.2 (spring)
  prop_word_juice      orange carton, sloped top, striped bendy straw, orange-slice sticker       body
  prop_word_water      tumbler two-thirds full, a drop above it                                   body, drop
  prop_word_ice        three ice cubes stacked two-and-one on a little puddle                     body
  prop_word_rice       blue-and-white bowl with a tall dome of rice, three peas                   body
Word-card variants of reused models that did not read at card size (the originals are left as they are):
  prop_word_bread      a sandwich loaf along x, scored brown top, cut crumb end                   body
  prop_word_cracker    one square cracker standing up, leaning back, 3 x 3 holes                  body
  prop_word_sandwich   a triangle-cut half standing up, filling peeking out of the cut edge       body
  prop_word_yogurt     pink pot, yogurt swirl, the foil lid peeled up behind and curling over     body
  prop_word_lolly      ice lolly with its orange baked in (prop_lolly is white until tinted)      body
"""
import sys, os, math, random
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from kit import Prop, rounded, circle_poly, star_poly, rot_m, hexcol, G
import crisp
from crisp import exact, blade, tiles, ellip, poly_gap
crisp.install()   # smooth forms, clean paint edges (props/crisp.py)
from skit import SProp
import bpy
from mathutils import Vector, Matrix, Euler

ONLY = [s for s in os.environ.get('ONLY', '').split(',') if s]
TAU = math.tau

# ---------------- the shared palette (WORDS.md section 1, rule 4) ----------------
RED, ORANGE, YELLOW, GREEN, LEAF = 0xff4f4f, 0xff9a2e, 0xffd23a, 0x4cc75a, 0x2f8a3a
BLUE, SKY, PURPLE, PINK, ROSE = 0x3f8cff, 0x8fd3ff, 0x9b6dff, 0xff7fbf, 0xff9ec4
CREAM, WHITE, BROWN, WOOD, TAN = 0xf2e8d8, 0xfffaf0, 0xb07a4a, 0xd8924f, 0xf3d9ae
GREY, SLATE, INK = 0xb9c0c9, 0x6f7a8c, 0x3a2838


def mix(a, b, t):
    ca = [(a >> s) & 255 for s in (16, 8, 0)]
    cb = [(b >> s) & 255 for s in (16, 8, 0)]
    c = [round(x + (y - x) * t) for x, y in zip(ca, cb)]
    return (c[0] << 16) | (c[1] << 8) | c[2]


def light(c, t=0.35):
    return mix(c, 0xffffff, t)


def dark(c, t=0.18):
    return mix(c, INK, t)


# ---------------- small geometry helpers ----------------
def euler_to(yax, zax=(0, 0, 1)):
    """game-space XYZ euler (degrees) that turns local +y onto yax and local +z toward zax"""
    y = Vector(yax).normalized()
    z = Vector(zax)
    z = z - y * z.dot(y)
    if z.length < 1e-6:
        z = Vector((0, 0, 1)) - y * y.z if abs(y.z) < 0.9 else Vector((1, 0, 0))
    z.normalize()
    x = y.cross(z)
    M = Matrix((x, y, z)).transposed()
    return tuple(math.degrees(a) for a in M.to_euler('XYZ'))


def offset_poly(poly, d):
    """move a closed 2D polygon inward by d"""
    n = len(poly)
    area = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))
    s = 1 if area > 0 else -1
    out = []
    for i in range(n):
        p0, p1, p2 = Vector(poly[i - 1]), Vector(poly[i]), Vector(poly[(i + 1) % n])
        e1, e2 = (p1 - p0).normalized(), (p2 - p1).normalized()
        n1, n2 = Vector((-e1.y, e1.x)) * s, Vector((-e2.y, e2.x)) * s
        nn = (n1 + n2)
        nn = nn.normalized() if nn.length > 1e-6 else n1
        m = d / max(0.35, nn.dot(n1))
        q = p1 + nn * m
        out.append((q.x, q.y))
    return out


def slab_mesh(poly, z0, z1, r, seg=3):
    """a pillowy slab: the 2D outline poly (x, y) extruded from z0 to z1, every edge rounded with radius r.
    Returns (verts, faces) in local space."""
    loops = []
    for k in range(seg + 1):                        # back cap rim -> back wall
        a = math.pi / 2 * (1 - k / seg)
        loops.append((r * (1 - math.cos(a)), z0 + r - r * math.sin(a)))
    for k in range(seg + 1):                        # front wall -> front cap rim
        a = math.pi / 2 * k / seg
        loops.append((r * (1 - math.cos(a)), z1 - r + r * math.sin(a)))
    n = len(poly)
    verts, faces = [], []
    for ins, z in loops:
        pp = offset_poly(poly, ins) if ins > 1e-6 else poly
        verts += [(x, y, z) for x, y in pp]
    L = len(loops)
    for l in range(L - 1):
        for i in range(n):
            j = (i + 1) % n
            faces.append((l * n + i, l * n + j, (l + 1) * n + j, (l + 1) * n + i))
    faces.append(tuple(range(n - 1, -1, -1)))
    faces.append(tuple((L - 1) * n + i for i in range(n)))
    return verts, faces


def xform(verts, M=None, t=(0, 0, 0)):
    M = M or Matrix.Identity(3)
    T = Vector(t)
    return [tuple(M @ Vector(v) + T) for v in verts]


def slab(p, poly, z0, z1, r, M=None, t=(0, 0, 0), seg=3):
    v, f = slab_mesh(poly, z0, z1, r, seg)
    p.mesh(xform(v, M, t), f)


def revolve(p, prof, warp=None, seg=64, pos=(0, 0, 0), scale=(1, 1)):
    """like Prop.lathe (profile (r, y) from the axis at the bottom to the axis at the top) but warp(a, r, y) -> (r, y)
    can bend each ring by its angle a (0 = +z, toward +x): flutes, wavy hems, ridges."""
    n = len(prof)
    verts, faces = [], []
    for i in range(seg):
        a = TAU * i / seg
        for r, y in prof:
            if warp:
                r, y = warp(a, r, y)
            verts.append((pos[0] + r * math.sin(a) * scale[0], pos[1] + y, pos[2] + r * math.cos(a) * scale[1]))
    for i in range(seg):
        j = (i + 1) % seg
        for k in range(n - 1):
            faces.append((i * n + k, j * n + k, j * n + k + 1, i * n + k + 1))
    for k in (0, n - 1):
        c = len(verts)
        verts.append((pos[0], pos[1] + prof[k][1], pos[2]))
        for i in range(seg):
            j = (i + 1) % seg
            faces.append((c, i * n + k, j * n + k) if k == 0 else (c, j * n + k, i * n + k))
    p.mesh(verts, faces)


def ang(q):
    """angle of a game point about the y axis (0 = +z, toward +x)"""
    return math.atan2(q.x, q.z)


def rxz(q, c=(0, 0)):
    return math.hypot(q.x - c[0], q.z - c[1])


# ---------------- shared crockery ----------------
def skin_layer(p, col, tf, voxel=0.01):
    """the crockery is the model's main skin layer"""
    p.layer('skin')
    L = p.layers['skin']
    L['base'], L['target_faces'], L['voxel'] = hexcol(col), tf, voxel


def bowl(p, R, H, col, foot=0.55, tf=900):
    """One bowl profile for the whole set: a round foot ring, a soft belly, a fat rounded lip with a lighter top band.
    Solid, with a shallow well at y = H - 0.04 for the food. It is the skin layer. Returns the rim height."""
    skin_layer(p, col, tf)
    Rf = R * foot
    pts = [(0, 0), (Rf, 0), (Rf + 0.01, 0.045)]
    for k in range(1, 9):
        t = k / 8
        pts.append((Rf + (R - Rf) * math.sin(t * math.pi / 2) ** 0.75, 0.045 + (H - 0.045) * t))
    pts += [(R + 0.012, H + 0.012), (R - 0.02, H + 0.035), (R - 0.07, H + 0.012), (R - 0.09, H - 0.03), (0, H - 0.04)]
    p.lathe(rounded(pts, 0.022, n=3), seg=56)
    p.paint_fn(lambda q, n: q.y < 0.05, dark(col, 0.14))                           # foot ring
    p.paint_fn(lambda q, n: q.y > H - 0.002 and rxz(q) > R - 0.085 and n.y > 0.3, light(col, 0.4))   # lit lip band
    return H + 0.035


def plate(p, R, col=WHITE, tf=700):
    """the shared plate: low foot, a raised rim with a lighter band, a flat well at y 0.055. The skin layer."""
    skin_layer(p, col, tf)
    pts = [(0, 0), (R * 0.55, 0), (R * 0.58, 0.03), (R * 0.82, 0.05), (R, 0.085), (R - 0.01, 0.1), (R - 0.05, 0.095),
           (R * 0.72, 0.06), (0, 0.055)]
    p.lathe(rounded(pts, 0.02, n=3), seg=56)
    p.paint_fn(lambda q, n: n.y < -0.2 or q.y < 0.03, mix(col, GREY, 0.45))        # shaded underside
    p.paint_fn(lambda q, n: q.y > 0.085 and rxz(q) > R - 0.05, mix(col, SKY, 0.55))  # a thin sky-blue rim line
    return 0.055


def spoon(p, bowl_c, end, up=(0, 1, 0), col=GREY, name='spoon', size=1.0, food=None):
    """a chunky toy spoon: bowl centred at bowl_c, handle to `end`, the bowl's open face toward `up`.
    GREY metal with one WHITE highlight band down the handle. food: colour of a blob sitting in the bowl."""
    p.layer(name, base=col, target_faces=int(500 * size), voxel=0.007)
    B, E = Vector(bowl_c), Vector(end)
    d = (E - B).normalized()
    s = size
    rot = euler_to(-d, up)                       # local y = toward the bowl tip, local z = up out of the bowl face
    p.blob(tuple(B), (0.06 * s, 0.085 * s, 0.024 * s), rot=rot, group='sb')
    neck = B + d * 0.085 * s
    path = [neck + (E - neck) * (k / 6) for k in range(7)]
    p.tube([tuple(v) for v in path], [0.018 * s, 0.019 * s, 0.022 * s, 0.026 * s, 0.03 * s, 0.032 * s, 0.03 * s], rseg=12)
    upv = Vector(up).normalized()
    side = d.cross(upv).normalized()
    p.paint_fn(lambda q, n: (q - B).dot(d) > 0.12 * s and n.dot(upv) > 0.55 and abs(n.dot(side)) < 0.5 and (q - B).dot(d) < (E - B).length - 0.06 * s, WHITE)
    if food is not None:
        p.layer(name + '_food', base=food, target_faces=120, voxel=0.006)
        p.blob(tuple(B + upv * 0.022 * s), (0.048 * s, 0.065 * s, 0.03 * s), rot=rot, group='sf')


def finish(p, w, h, bones=None, outline=0.018):
    """body bone (+ extra moving bones), card fit (WORDS.md: read inside a 2 x 2 x 2 box), thin food outline"""
    if not any(b[0] == 'body' for b in p.bones):
        p.bones.insert(0, ('body', (0, 0, 0), (0, max(0.3, h * 0.6), 0), None, 0.0))
    p.extras['outline'] = outline
    k = 1.9 / max(w, h)
    p.extras['fit'] = round(h * k, 2)
    if w > h:
        p.extras['wide'] = round(w * k, 2)
    p.build()


class FoodProp(SProp):
    """Prop with two extras for food:
    layer['hard'] = True   a layer built only from solid pieces skips the voxel remesh (flat slabs stay flat, edges crisp)
    layer['cuts'] = [(game centre, radius), ...]   round bites out of a layer (cylinders through it along z)"""
    def __init__(self, kind, **kw):
        super().__init__(kind, hard=False, **kw)

    def _metaballs(self):
        objs = super()._metaballs()
        self._cutters = []
        for c, r in self.layers[self._cur].get('cuts', []):
            bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=1.0, vertices=48, location=G(c), rotation=(math.pi / 2, 0, 0))
            cu = bpy.context.active_object
            self._cutters.append(cu)
            for ob in objs:
                if ob.type == 'MESH':
                    md = ob.modifiers.new('bite', 'BOOLEAN')
                    md.operation = 'DIFFERENCE'
                    md.object = cu
                    md.solver = 'MANIFOLD'
        return objs

    def _skin(self):
        L = self.layers[self._cur]
        if not L.get('hard'):
            L['remesh'] = True
        sk = super()._skin()
        for cu in getattr(self, '_cutters', []):
            bpy.data.objects.remove(cu)
        self._cutters = []
        return sk

    def hard(self, name=None):
        self.layers[name or self._cur]['hard'] = True


def ground_food(p, y0=0.0):
    """shift the mesh pieces and blobs built so far so the lowest point stands on y0 (paint rules in absolute y must allow it)"""
    lo = 1e9
    for L in p.layers.values():
        for pr in L.get('prims', []):
            lo = min(lo, min(v[1] for v in pr[1])) if pr[0] == 'mesh' else min(lo, pr[1][1] - pr[2][1])
    d = y0 - lo
    D = Vector((0, d, 0))
    for L in p.layers.values():
        L['prims'] = [('mesh', [(v[0], v[1] + d, v[2]) for v in pr[1]]) + tuple(pr[2:]) if pr[0] == 'mesh' else
                      ('box', (pr[1][0], pr[1][1] + d, pr[1][2])) + tuple(pr[2:]) for pr in L.get('prims', [])]
        for els in L['groups'].values():
            for e in els:
                e['pos'] = (e['pos'][0], e['pos'][1] + d, e['pos'][2])
        L['paints'] = [(k, (lambda f: (lambda q, n: f(q - D, n)))(data), c) if k == 'fn' else
                       (k, dict(data, center=data['center'] + D), c) if k == 'ell' else (k, data, c) for k, data, c in L['paints']]
    return d


def bowl_r(R, H, y, foot=0.55):
    """outer radius of the shared bowl at height y (for stickers on its wall)"""
    Rf = R * foot
    t = max(0.0, min(1.0, (y - 0.045) / (H - 0.045)))
    return Rf + (R - Rf) * math.sin(t * math.pi / 2) ** 0.75


def bread():
    CR, TOP, CRUMB = 0xd48a45, 0xa9632c, 0xfff0cf
    p = FoodProp('prop_word_bread', base=CR, target_faces=1200, voxel=0.01)
    # a farmhouse loaf lying along x: straight sides, a big puffed-up top that bulges over them, slashes where it burst,
    # and one thick slice cut from the +x end, leaning away to show the soft crumb
    def outline(d=0.0):
        side = [(-0.25, 0.0), (0.25, 0.0), (0.27, 0.27), (0.335, 0.36), (0.35, 0.47), (0.3, 0.59), (0.17, 0.665), (0.0, 0.685),
                (-0.17, 0.665), (-0.3, 0.59), (-0.35, 0.47), (-0.335, 0.36), (-0.27, 0.27)]
        return [q[:2] for q in rounded(offset_poly(side, d) if d else side, 0.07, n=4, closed=True)]
    Mx = Matrix(((0, 0, 1), (0, 1, 0), (-1, 0, 0)))
    def loaf(x0, x1, r, d=0.0, M=Mx, t=(0, 0, 0)):
        v, f = slab_mesh([(-a, y) for a, y in outline(d)], x0, x1, r, seg=3)
        p.mesh(xform(v, M, t), f)
    loaf(-0.66, 0.3, 0.1)
    p.paint_fn(lambda q, n: q.y > 0.36 + 0.025 * math.sin(q.x * 9 + q.z * 4), mix(CR, TOP, 0.6))
    for k, c in enumerate((-0.42, -0.16, 0.1)):         # the bursts: pale almond-shaped slashes across the top
        p.paint_fn(lambda q, n, c=c: q.y > 0.5 and n.y > 0.35 and abs(q.x - c + 0.35 * q.z) < 0.05 * math.sqrt(max(0.0, 1 - (q.z / 0.27) ** 2)), 0xf3cf94)
    # the slice: lying against the loaf's foot, turned to the child
    Ms = rot_m((-14, -30, 0)) @ Matrix(((1, 0, 0), (0, 1, 0), (0, 0, 1)))
    at = Vector((0.52, 0.02, 0.3))
    p.layer('slice', base=mix(CR, TOP, 0.45), target_faces=600, voxel=0.01)
    v, f = slab_mesh(outline(), -0.06, 0.06, 0.03, seg=2)
    p.mesh(xform(v, Ms, at), f)
    exact(p, 'crumb', CRUMB)
    v, f = slab_mesh(outline(0.045), 0.05, 0.068, 0.008, seg=1)
    p.mesh(xform(v, Ms, at), f)
    exact(p, 'endcut', CRUMB)
    v, f = slab_mesh([(-a, y) for a, y in outline(0.045)], 0.29, 0.308, 0.008, seg=1)
    p.mesh(xform(v, Mx), f)
    p.layer('crumb')
    for x, y, r in ((-0.12, 0.42, 0.022), (0.1, 0.5, 0.017), (0.13, 0.26, 0.02), (-0.08, 0.2, 0.016), (0.0, 0.34, 0.014), (-0.16, 0.56, 0.014)):
        c = Ms @ Vector((x, y, 0.068)) + at
        p.paint('air', tuple(c), (r, r, r), 0xf3dcae)
    p.layer('skin')
    finish(p, 1.45, 0.7)


def cracker():
    p = FoodProp('prop_word_cracker', base=0xf2c25e, target_faces=900, voxel=0.007, smooth=2)
    p.hard()
    # one square cracker standing up, leaning back a little, its face (and the 3 x 3 pricked holes) toward the child
    S, T = 0.32, 0.055
    sq = rounded([(-S, -S), (S, -S), (S, S), (-S, S)], 0.06, n=4, closed=True)
    per = [math.dist(sq[i][:2], sq[(i + 1) % len(sq)][:2]) for i in range(len(sq))]
    tot, N, pts = sum(per), 64, []
    for k in range(N):
        d, i = tot * k / N, 0
        while d > per[i]:
            d -= per[i]; i += 1
        a0, a1 = sq[i], sq[(i + 1) % len(sq)]
        x, y = a0[0] + (a1[0] - a0[0]) * d / per[i], a0[1] + (a1[1] - a0[1]) * d / per[i]
        r = math.hypot(x, y)
        w = 0.02 * (0.5 + 0.5 * math.cos(TAU * 16 * k / N))          # scalloped edge: 4 soft bumps a side
        pts.append((x + x / r * w, y + y / r * w))
    lean = rot_m((-12, 0, 0))
    t0 = Vector((0, S + 0.018, 0.0))
    v, f = slab_mesh(pts, -T, T, 0.03, seg=2)
    p.mesh(xform(v, lean, t0), f)
    Li = lean.inverted()
    p.paint_fn(lambda q, n: (Li @ n).z < 0.5, 0xd99a3c)                           # golden-brown baked edges
    # nine pricked holes, a ring of toastier colour round each, and a scatter of salt
    for ix in (-1, 0, 1):
        for iy in (-1, 0, 1):
            c = lean @ Vector((ix * 0.17, iy * 0.17, T)) + t0
            p.paint('toasty', tuple(c), (0.056, 0.056, 0.05), 0xeab04c)
            p.paint('hole', tuple(c), (0.028, 0.028, 0.05), 0xa9672a)
    exact(p, 'salt', WHITE)
    for k, (x, y) in enumerate(((-0.09, 0.1), (0.08, 0.24), (0.25, 0.07), (-0.25, -0.08), (0.09, -0.1), (-0.07, -0.25), (0.24, -0.24), (-0.23, 0.25))):
        ellip(p, tuple(lean @ Vector((x, y, T + 0.004)) + t0), (0.016, 0.013, 0.012), rot=(0, 0, k * 40), nu=3, nv=6)
    p.layer('skin')
    finish(p, 0.68, 0.68)          # measured bounds (x width, height)


def sandwich():
    p = FoodProp('prop_word_sandwich', base=CREAM, target_faces=500, voxel=0.008, smooth=3)
    # a triangle-cut half standing on one crust edge: the two bread slices face the child at a three-quarter turn and
    # the cut edge shows the filling - wavy lettuce, cheese and tomato peeking out
    yaw = rot_m((0, -38, 0))
    tri = [(-0.36, 0.0), (0.42, 0.0), (-0.36, 0.78)]
    tri = [q[:2] for q in rounded(tri, 0.07, n=3, closed=True)]
    CRUST = mix(TAN, WOOD, 0.55)
    for nm, z0, z1 in (('skin', -0.2, -0.07), ('bread2', 0.07, 0.2)):
        if nm != 'skin':
            p.layer(nm, base=CREAM, target_faces=500, voxel=0.008)
        v, f = slab_mesh(tri, z0, z1, 0.04, seg=2)
        p.mesh(xform(v, yaw), f)
        li = lambda q: yaw.inverted() @ q
        # golden crust on the two short sides; the cut edge stays soft and white
        p.paint_fn(lambda q, n, li=li: (li(q).y < 0.05 or li(q).x < -0.31) and (li(q).x * 0.7071 + li(q).y * 0.7071) < 0.27, CRUST)
    # the filling, each a layer that peeks out past the cut edge
    def filling(name, col, z0, z1, grow, wavy=0.0, tf=320):
        p.layer(name, base=col, target_faces=tf, voxel=0.006)
        pp = []
        base = [(-0.36, 0.0), (0.42, 0.0), (-0.36, 0.78)]
        dense = []
        for i in range(3):
            a, b = Vector(base[i]), Vector(base[(i + 1) % 3])
            for k in range(16):
                dense.append(a.lerp(b, k / 16))
        for d in dense:
            on_cut = abs(d.x + d.y - 0.42) < 0.02 and d.x > -0.33 and d.y > 0.03          # the cut edge: x + y = 0.42
            if on_cut:
                t = (d.y) / 0.78
                d = d + Vector((0.7071, 0.7071)) * (grow + wavy * math.sin(t * TAU * 4))
            pp.append((d.x, d.y))
        pp = [q[:2] for q in rounded(offset_poly(pp, 0.045), 0.03, n=2, closed=True)]
        v, f = slab_mesh(pp, z0, z1, min(0.018, (z1 - z0) / 2 - 0.002), seg=1)
        p.mesh(xform(v, yaw), f)
    filling('lettuce', GREEN, -0.075, -0.025, 0.1, wavy=0.022, tf=380)
    filling('cheese', YELLOW, 0.025, 0.075, 0.075)
    # two tomato slices between them, poking out of the cut edge
    p.layer('tomato', base=RED, target_faces=320, voxel=0.006)
    for t in (0.28, 0.66):
        c = Vector((0.42, 0.0)).lerp(Vector((-0.36, 0.78)), t) + Vector((0.7071, 0.7071)) * -0.03
        c = c + Vector((0.7071, 0.7071)) * 0.06
        p.cyl(tuple(yaw @ Vector((c.x, c.y, -0.03))), 0.085, 0.06, rot=(90, -38, 0), bevel=0.02, seg=24)
    p.layer('skin')
    finish(p, 0.78, 0.74)          # measured bounds (x width, height)


def yogurt():
    p = FoodProp('prop_word_yogurt', base=PINK, target_faces=700, voxel=0.009, smooth=3)
    POT = mix(PINK, WHITE, 0.25)
    p.layers['skin']['base'] = hexcol(POT)
    RIM = 0.475
    p.lathe(rounded([(0, 0), (0.21, 0), (0.27, 0.44), (0.29, 0.46), (0.27, RIM), (0.24, 0.45), (0.0, 0.45)], 0.025, n=3), seg=48)
    p.paint_fn(lambda q, n: 0.13 < q.y < 0.31 and n.y < 0.4, WHITE)                    # a white band round the middle
    p.paint_fn(lambda q, n: q.y > 0.44 and rxz(q) < 0.25 and n.y > 0.5, light(PINK, 0.6))  # the yogurt inside
    r_of = lambda y: 0.21 + 0.06 * y / 0.44
    p.layer('berry', base=RED)
    p.hard()
    p.sticker([(0.05 * math.sin(a), -0.055 * math.cos(a) * (1.25 if math.cos(a) > 0 else 0.8)) for a in [i / 18 * TAU for i in range(18)]], 0.21, r_of, thick=0.01, lift=0.004)
    p.layer('berrytop', base=GREEN)
    p.hard()
    p.sticker(star_poly(0.034, 0.45, 5, rot=-90), 0.255, r_of, thick=0.01, lift=0.009)
    # a soft swirl of yogurt showing in the front half, where the lid has been peeled away
    p.layer('swirl', base=light(PINK, 0.75), target_faces=260, voxel=0.006)
    p.blob((0.0, 0.47, 0.11), (0.12, 0.035, 0.09), group='sw')
    p.blob((0.01, 0.51, 0.11), (0.06, 0.035, 0.05), group='sw')
    p.blob((0.02, 0.545, 0.11), (0.02, 0.025, 0.02), group='sw')
    # the round foil lid, peeled from the front: a sliver at the back still lies on the rim, the rest stands up behind
    # the pot and curls over backward (silver underside and a smear of yogurt toward the child), a pull tab at the top.
    # The peel is turned a little (yaw) so it reads as a bent foil, not a flat disc.
    p.layer('lid', base=mix(GREY, WHITE, 0.55), target_faces=650, voxel=0.005)
    R, TH, V0, K = 0.29, 0.018, -0.2, 4.2
    C = Vector((0, RIM + 1 / K, V0))                          # the centre of the curl

    def bend(x, v, w):
        if v <= V0:
            return (x, RIM + 0.004 + w, v)
        th = K * (v - V0)
        z, y = V0 + math.sin(th) / K, RIM + (1 - math.cos(th)) / K
        return (x, RIM + 0.004 + y - RIM + (-math.sin(th) * 0 + math.cos(th)) * w, z - math.sin(th) * w)

    def rad(a):                                               # the lid outline (a = angle from +v), with a pull tab
        tab = 0.055 * max(0.0, 1 - abs(a) / 0.22)
        return R + tab
    NR, NA = 9, 48
    verts, faces = [], []
    for side, w in ((0, -TH / 2), (1, TH / 2)):
        verts.append(bend(0, 0, w))
        for i in range(1, NR + 1):
            for j in range(NA):
                a = TAU * j / NA - math.pi
                r = rad(a) * i / NR
                verts.append(bend(r * math.sin(a), r * math.cos(a), w))
    per = 1 + NR * NA
    for side in (0, 1):
        o = side * per
        for j in range(NA):
            j2 = (j + 1) % NA
            fc = (o, o + 1 + j, o + 1 + j2)
            faces.append(fc if side else fc[::-1])
            for i in range(NR - 1):
                a0, a1 = o + 1 + i * NA + j, o + 1 + i * NA + j2
                b0, b1 = a0 + NA, a1 + NA
                fq = (a0, b0, b1, a1)
                faces.append(fq if side else fq[::-1])
    for j in range(NA):
        j2 = (j + 1) % NA
        a0, a1 = 1 + (NR - 1) * NA + j, 1 + (NR - 1) * NA + j2
        faces.append((a0, a1, per + a1, per + a0))
    Ry = rot_m((0, 22, 0))
    verts = [tuple(Ry @ Vector(v)) for v in verts]
    C = Ry @ C
    p.mesh(verts, faces)
    # the printed top of the lid faces into the curl (pink); the silver underside faces out, with a yogurt smear
    p.paint_fn(lambda q, n: n.dot(C - q) > 0, PINK)
    p.paint_fn(lambda q, n: n.dot(C - q) > 0 and q.y < RIM + 0.03 and rxz(q) < 0.16, WHITE)
    p.paint_fn(lambda q, n: n.dot(C - q) <= 0 and math.hypot(q.x, q.y - RIM - 0.2) < 0.1, light(PINK, 0.6))
    p.layer('skin')
    finish(p, 0.56, 0.87)          # measured bounds (x width, height)


def lolly():
    p = FoodProp('prop_word_lolly', base=0xff5a69, target_faces=1300, voxel=0.01)
    # an ice lolly in three fruity bands: rounded top, two soft grooves from the mould, a bite out of one shoulder
    W, T, Y = 0.25, 0.12, 0.34
    poly = [(-W, 0.0), (W, 0.0)] + [(W * math.cos(a), 0.52 + W * 0.95 * math.sin(a)) for a in [math.pi * k / 14 for k in range(15)]]
    poly = [q[:2] for q in rounded(poly, 0.05, n=3, closed=True)]
    v, f = slab_mesh(poly, -T, T, 0.075, seg=4)
    p.mesh(xform(v, None, (0, Y, 0)), f)
    C = Vector((W, Y + 0.52 + W * 0.72, 0))
    bites = [((0, 0), 0.11), ((-0.1, 0.035), 0.055), ((-0.055, -0.085), 0.055), ((0.03, -0.115), 0.05)]
    p.layers['skin']['cuts'] = [((C.x + d[0], C.y + d[1], 0), r) for d, r in bites]
    p.paint_fn(lambda q, n: q.y < 0.84 + 0.014 * math.sin(q.x * 24), 0xffa531)
    p.paint_fn(lambda q, n: q.y < 0.6 + 0.014 * math.sin(q.x * 24 + 2), 0xffdf55)
    # the grooves read as two long soft shapes a tone lighter, following the bands
    long = lambda q, n: n.z > 0.8 and abs(abs(q.x) - 0.092) < 0.03 * math.sqrt(max(0.0, 1 - max(0.0, abs(q.y - 0.7) - 0.2) ** 2 / 0.0009))
    p.paint_fn(lambda q, n: long(q, n) and q.y > 0.84 + 0.014 * math.sin(q.x * 24), 0xff8790)
    p.paint_fn(lambda q, n: long(q, n) and 0.6 + 0.014 * math.sin(q.x * 24 + 2) < q.y <= 0.84 + 0.014 * math.sin(q.x * 24), 0xffbf6b)
    p.paint_fn(lambda q, n: long(q, n) and q.y <= 0.6 + 0.014 * math.sin(q.x * 24 + 2), 0xffec95)
    p.paint_fn(lambda q, n: abs(n.z) < 0.6 and min(math.hypot(q.x - C.x - d[0], q.y - C.y - d[1]) - r for d, r in bites) < 0.014, 0xffb3b8)
    p.layer('stick', base=0xf0cf98, target_faces=260, voxel=0.008)
    v, f = slab_mesh([q[:2] for q in rounded([(-0.06, 0.0), (0.06, 0.0), (0.06, 0.42), (-0.06, 0.42)], 0.055, n=4, closed=True)], -0.03, 0.03, 0.015, seg=2)
    p.mesh(v, f)
    p.layer('skin')
    finish(p, 0.5, 1.1)


def toast():
    p = FoodProp('prop_word_toast', base=BROWN, target_faces=900, voxel=0.009, smooth=3)
    p.hard()
    out = [(-0.33, 0.0), (0.33, 0.0), (0.35, 0.44), (0.42, 0.55), (0.44, 0.68), (0.38, 0.8), (0.22, 0.87), (0.0, 0.885),
           (-0.22, 0.87), (-0.38, 0.8), (-0.44, 0.68), (-0.42, 0.55), (-0.35, 0.44)]
    poly = [q[:2] for q in rounded(out, 0.07, n=3, closed=True)]
    slab(p, poly, -0.1, 0.1, 0.05, seg=2)
    # the toasted face: a slim crust rim left all round, the face a little proud so it gets its own ink edge
    p.layer('face', base=0xf9ba6e)
    p.hard()
    face = [q[:2] for q in rounded(offset_poly(out, 0.06), 0.05, n=3, closed=True)]   # round AFTER the inset: no folded corners
    slab(p, face, 0.07, 0.11, 0.018, seg=1)
    inner = poly_gap(face)
    p.paint_fn(lambda q, n: inner(q.x, q.y) > 0.075 + 0.015 * math.sin(7 * math.atan2(q.y - 0.45, q.x)), 0xffcf8d)   # paler middle
    # a pat of butter sliding down on its own melted pool
    p.layer('melt', base=0xffdf6b, target_faces=420, voxel=0.007)
    for x, y, r in ((0.0, 0.5, 0.17), (0.11, 0.47, 0.1), (-0.12, 0.53, 0.1), (-0.06, 0.38, 0.1), (0.07, 0.34, 0.055)):
        p.blob((x, y, 0.11), (r, r * 0.92, 0.026), group='pool')
    p.capsule((-0.075, 0.36, 0.115), (-0.08, 0.24, 0.115), 0.042, group='pool', r2=0.036)
    p.blob((-0.08, 0.225, 0.115), (0.046, 0.05, 0.034), group='pool')
    p.layer('butter', base=0xfff0a3, target_faces=300, voxel=0.007)
    p.box((0.01, 0.52, 0.155), (0.125, 0.1, 0.045), rot=(0, 0, 10), bevel=0.03)
    p.layer('skin')
    finish(p, 0.86, 0.88)          # measured bounds (x width, height)


def jam():
    p = FoodProp('prop_word_jam', base=RED, target_faces=480, voxel=0.01, smooth=3)
    Rj, FILL = 0.27, 0.38
    prof = rounded([(0, 0), (0.25, 0), (Rj, 0.04), (Rj, 0.45), (0.25, 0.5), (0.2, 0.53), (0.2, 0.585), (0, 0.585)], 0.035, n=3)
    p.lathe(prof, seg=48)
    p.paint_fn(lambda q, n: q.y > FILL, SKY)                                  # empty glass above the jam
    p.paint_fn(lambda q, n: q.y < 0.035 and n.y < 0.3, SKY)                   # the thick glass foot
    r_of = lambda y: Rj
    p.paint_fn(lambda q, n: abs(ang(q) + 0.95) < 0.09 and 0.09 < q.y < 0.33 and n.y < 0.5, light(RED, 0.35))    # light through the glass
    # the label and its strawberry
    p.layer('label', base=WHITE, target_faces=150, voxel=0.006)
    p.hard()
    p.sticker([q[:2] for q in rounded([(-0.15, -0.1), (0.15, -0.1), (0.15, 0.1), (-0.15, 0.1)], 0.04, n=3, closed=True)],
              0.19, r_of, thick=0.014, lift=0.004)
    p.layer('berry', base=RED, target_faces=150, voxel=0.005)
    p.hard()
    berry = [(0.062 * math.sin(a), -0.068 * math.cos(a) * (1.2 if math.cos(a) > 0 else 0.75)) for a in [i / 20 * TAU for i in range(20)]]
    p.sticker(berry, 0.175, r_of, thick=0.012, lift=0.014)
    p.layer('berrytop', base=GREEN, target_faces=100, voxel=0.005)
    p.hard()
    p.sticker(star_poly(0.045, 0.45, 5, rot=-90), 0.226, r_of, thick=0.012, lift=0.02)
    # the gingham cloth cover: a puffy domed top gathered at the neck, a wavy flared hem (its faces follow the checks)
    exact(p, 'cover', WHITE, flat=True)      # (never 'cloth*': the engine hides those)
    cp = [(0.0, 0.5), (0.2, 0.5), (0.3, 0.405), (0.345, 0.38), (0.352, 0.395), (0.305, 0.44), (0.262, 0.49), (0.226, 0.545),
          (0.246, 0.585), (0.252, 0.625), (0.232, 0.662), (0.17, 0.69), (0.085, 0.7), (0, 0.702)]
    SEG = 80

    def hem(a, r, y):
        w = max(0.0, min(1.0, (0.545 - y) / 0.13)) if r > 0.21 else 0.0
        return r * (1 + 0.055 * math.cos(10 * a) * w), y - 0.035 * (0.5 + 0.5 * math.cos(10 * a)) * w
    revolve(p, cp, hem, seg=SEG)
    rows = [0.0, 0.395, 0.44, 0.49, 0.545, 0.585, 0.625, 0.662]

    def ging(q):
        if q.y > 0.662:                     # the lid top: straight checks
            return math.floor(q.x / 0.085 + 0.5) % 2 + math.floor(q.z / 0.085 + 0.5) % 2
        j = sum(1 for y in rows if q.y - 0.0 > y - (0.02 if y < 0.5 else 0.0)) // 1
        return math.floor((ang(q) + TAU) / (TAU / SEG) / 2) % 2 + j % 2
    p.paint_fn(lambda q, n: ging(q) == 1, light(RED, 0.5))
    p.paint_fn(lambda q, n: ging(q) == 2, RED)
    # the string round the gather, with a little bow at the front
    p.layer('string', base=WOOD, target_faces=260, voxel=0.006)
    p.ring((0, 0.545, 0), 0.228, 0.02, seg=40)
    for s in (-1, 1):
        p.blob((s * 0.055, 0.565, 0.245), (0.055, 0.034, 0.02), rot=(0, -s * 20, s * 20), group='bow%d' % s)
        p.capsule((s * 0.012, 0.54, 0.25), (s * 0.045, 0.46, 0.315), 0.017, group='end%d' % s)
    p.blob((0, 0.553, 0.252), (0.026, 0.026, 0.02), group='knot')
    # a little spoon of jam leaning on the jar
    spoon(p, (0.33, 0.05, 0.25), (0.205, 0.29, 0.19), up=(0.1, 0.75, 0.65), food=RED, size=0.75)
    p.layer('skin')
    finish(p, 0.69, 0.67)          # measured bounds (x width, height)


def honey():
    p = FoodProp('prop_word_honey', base=YELLOW, target_faces=650, voxel=0.01, smooth=3)
    # a beehive skep: three fat stacked ridges getting smaller, a rolled opening at the top
    prof = [(0, 0), (0.3, 0), (0.335, 0.04), (0.35, 0.1), (0.33, 0.165), (0.31, 0.185), (0.325, 0.23), (0.32, 0.29),
            (0.29, 0.34), (0.27, 0.355), (0.27, 0.39), (0.245, 0.44), (0.2, 0.48), (0.19, 0.51), (0.16, 0.52), (0.14, 0.5), (0, 0.5)]
    p.lathe(rounded(prof, 0.03, n=3), seg=56)
    p.paint_fn(lambda q, n: (0.16 < q.y < 0.205 or 0.33 < q.y < 0.37) and n.y > -0.2, dark(YELLOW, 0.14))   # grooves
    p.paint_fn(lambda q, n: q.y > 0.44 and rxz(q) < 0.15 and n.y > 0.5, ORANGE)                         # honey inside
    # the bee sticker on a cream disc
    r_of = lambda y: 0.335 - 0.02 * abs(y - 0.25) / 0.1
    p.layer('disc', base=CREAM, target_faces=150, voxel=0.005)
    p.hard()
    p.sticker(circle_poly(0.1, 28), 0.26, r_of, thick=0.014, lift=0.006)
    p.layer('bee', base=YELLOW, target_faces=220, voxel=0.004)
    p.sticker([(0.062 * math.cos(a), 0.042 * math.sin(a)) for a in [i / 22 * TAU for i in range(22)]], 0.25, r_of, thick=0.012, lift=0.017)
    p.paint_fn(lambda q, n: (-0.04 < q.x < -0.018 or 0.005 < q.x < 0.027 or q.x > 0.047) and q.z > 0.3, INK)
    p.layer('wings', base=WHITE, target_faces=120, voxel=0.004)
    p.hard()
    for x in (-0.014, 0.024):
        p.sticker([(0.026 * math.cos(a), 0.034 * math.sin(a)) for a in [i / 14 * TAU for i in range(14)]], 0.302, r_of,
                  thick=0.01, ang=x / 0.34, lift=0.023)
    # the dipper: a short fat wood handle up to the right, its grooved head held just over the opening
    A = Vector((-0.02, 0.665, 0.04))            # head centre
    d = Vector((0.78, 0.6, -0.12)).normalized()
    p.layer('dipper', base=0xd8924f, target_faces=1100, voxel=0.006)
    rot = euler_to(d)
    turned = [(0, -0.12), (0.035, -0.118)]
    for k in range(5):                # the turned head: five round ribs with grooves between
        y, r = -0.098 + 0.044 * k, (0.068, 0.082, 0.086, 0.082, 0.066)[k]
        turned += [(r * 0.78, y - 0.02), (r, y - 0.012), (r, y + 0.012), (r * 0.78, y + 0.02)]
    turned += [(0.03, 0.12), (0.028, 0.2), (0.034, 0.38), (0.036, 0.44), (0.05, 0.465), (0.052, 0.49), (0.036, 0.52), (0, 0.525)]
    p.lathe(rounded(turned, 0.008, n=2), pos=tuple(A), rot=rot, seg=28)
    # honey on the underside of the head, running into one fat drip (the drip bone stretches it)
    p.layer('honeydrip', base=ORANGE, target_faces=350, voxel=0.006)
    p.blob(tuple(A + Vector((0.0, -0.05, 0.0))), (0.06, 0.03, 0.055), group='coat')
    p.capsule(tuple(A + Vector((0, -0.06, 0))), tuple(A + Vector((0, -0.1, 0))), 0.026, group='coat', r2=0.022)
    p.blob(tuple(A + Vector((0, -0.12, 0))), (0.044, 0.05, 0.044), group='coat')
    p.layer('skin')
    drip_top = A.y - 0.045
    isdrip = lambda q: drip_top > q.y > 0.5 and math.hypot(q.x - A.x, q.z - A.z) < 0.07
    p.bone('body', (0, 0, 0), (0, 0.4, 0), region=lambda q: not isdrip(q))
    p.bone('drip', (A.x, drip_top, A.z), (A.x, A.y - 0.18, A.z), parent='body', region=isdrip)
    finish(p, 0.70, 0.96)          # measured bounds (x width, height)


def cereal():
    p = FoodProp('prop_word_cereal', base=BLUE, target_faces=400, voxel=0.01, smooth=3)
    rim = bowl(p, 0.5, 0.3, BLUE, tf=600)
    # milk: a soft white pool filling the bowl to just under the lip
    p.layer('milk', base=WHITE, target_faces=300, voxel=0.01)
    p.lathe(rounded([(0, 0.2), (0.43, 0.2), (0.44, 0.31), (0.39, 0.34), (0, 0.35)], 0.03, n=3), seg=40)
    # 14 chunky loops heaped in the middle, faces tipped toward the child so they read as rings
    rnd = random.Random(7)
    cols = [0xff6b6b, 0xffce3d, 0x74cf5c, 0xffa03c, 0xb48cff]
    spots = [(-0.02, 0.5, 0.06), (-0.19, 0.44, 0.1), (0.16, 0.45, 0.08), (-0.1, 0.4, 0.25), (0.12, 0.4, 0.27),
             (-0.32, 0.38, 0.14), (0.31, 0.385, 0.13), (-0.2, 0.42, -0.12), (0.2, 0.42, -0.14), (0.0, 0.46, -0.13), (-0.02, 0.375, 0.37)]
    for k, (x, y, z) in enumerate(spots):          # each colour its own layer: every hoop gets its ink edge
        nm = 'loops%d' % (k % 5)
        if nm in p.layers:
            p.layer(nm)
        else:
            exact(p, nm, cols[k % 5])
        p.ring((x, y, z), 0.08, 0.041, rot=(rnd.uniform(30, 56), rnd.uniform(-22, 22), rnd.uniform(-16, 16)), seg=16, rseg=8)
    # spoon resting on the rim, handle out to the right
    spoon(p, (0.16, 0.37, 0.06), (0.5, 0.78, 0.1), up=(-0.4, 0.75, 0.4), size=1.1)
    p.layer('skin')
    finish(p, 1.02, 0.79)          # measured bounds (x width, height)


def soup():
    p = FoodProp('prop_word_soup', base=GREEN, target_faces=300, voxel=0.01, smooth=3)
    rim = bowl(p, 0.5, 0.3, GREEN, tf=600)
    # two ear handles, one each side
    for s in (-1, 1):
        p.ring((s * 0.49, 0.24, 0), 0.085, 0.034, rot=(90, 0, 0), a0=-0.35 + (0 if s > 0 else math.pi), a1=math.pi + 0.35 + (0 if s > 0 else math.pi), seg=24, rseg=10)
    p.layer('soup', base=0xff6a3d, target_faces=300, voxel=0.01)
    p.lathe(rounded([(0, 0.22), (0.43, 0.22), (0.44, 0.31), (0.4, 0.345), (0.22, 0.378), (0, 0.386)], 0.03, n=3), seg=40)
    # a spiral of cream, bits of carrot and pea, a basil leaf
    p.layer('swirl', base=0xffe3c4, target_faces=420, voxel=0.007)
    sw = []
    for k in range(30):
        t = k / 29
        a = t * 1.8 * TAU + 0.6
        r = 0.03 + 0.21 * t
        sw.append((r * math.sin(a) - 0.05, 0.385 - 0.035 * t * t, r * math.cos(a) * 0.9 + 0.06))
    p.tube(sw, [0.026 * math.sin(math.pi * (0.12 + 0.8 * k / 29)) + 0.006 for k in range(30)], rseg=8)
    p.layer('bits', base=0xffa93c, target_faces=420, voxel=0.008)
    for k, (x, z) in enumerate(((-0.27, 0.22), (0.05, 0.34), (0.31, 0.02), (-0.33, -0.05))):
        p.cyl((x, 0.335, z), 0.05, 0.035, rot=(12 * z, 0, -12 * x), bevel=0.012, seg=16)
    p.layer('peas', base=0x7fcf4f, target_faces=360, voxel=0.008)
    for k, (x, z) in enumerate(((-0.14, 0.34), (0.2, 0.28), (-0.36, 0.1), (0.27, 0.16))):
        p.blob((x, 0.352, z), (0.036, 0.036, 0.036), group='p%d' % k)
    exact(p, 'basil', LEAF)
    blade(p, (-0.04, 0.4, 0.1), (-0.15, 0.43, 0.24), 0.07, up=(0, 1, 0.3), bend=0.12, two=GREEN, nu=7, nv=2)
    blade(p, (-0.04, 0.4, 0.1), (0.09, 0.43, 0.22), 0.07, up=(0, 1, 0.3), bend=0.12, two=GREEN, nu=7, nv=2)
    # three fat steam curls (bones steam.1-3 sway them)
    p.layer('steam', base=WHITE, target_faces=550, voxel=0.008)
    curls = [(-0.2, -0.05, 0.78, 1), (0.02, 0.02, 0.92, -1), (0.22, -0.06, 0.76, 1)]
    for k, (x0, z0, top, s) in enumerate(curls):
        pts = [(x0 + s * 0.05 * math.sin(t * 2.6 * math.pi), 0.42 + (top - 0.42) * t, z0) for t in [i / 10 for i in range(11)]]
        p.curve(pts, [0.045 - 0.022 * (i / 10) for i in range(11)], group='st%d' % k, per=2)
    spoon(p, (0.15, 0.38, 0.12), (0.47, 0.8, 0.18), up=(-0.4, 0.75, 0.4), size=1.1)
    p.layer('skin')
    issteam = [lambda q, x0=c[0], z0=c[1]: q.y > 0.4 and abs(q.x - x0) < 0.1 and abs(q.z - z0) < 0.1 for c in curls]
    p.bone('body', (0, 0, 0), (0, 0.35, 0), region=lambda q: not any(f(q) for f in issteam))
    for k, (x0, z0, top, s) in enumerate(curls):
        p.bone('steam.%d' % (k + 1), (x0, 0.4, z0), (x0, top, z0), parent='body', region=issteam[k])
    finish(p, 1.19, 0.93)          # measured bounds (x width, height)


def pasta():
    p = FoodProp('prop_word_pasta', base=0x4f9fe8, target_faces=300, voxel=0.01)
    bowl(p, 0.55, 0.3, 0x4f9fe8, tf=620)
    # penne: fat ridged tubes with slanted, open ends, heaped over the rim
    PASTA, INNER = 0xffd977, 0xd99a3a
    p.layer('heap', base=0xf2b84f, target_faces=200, voxel=0.012)
    p.blob((0, 0.32, 0), (0.42, 0.16, 0.42), group='h')
    exact(p, 'penne', PASTA)
    p.layers['penne']['weighted'] = False
    exact(p, 'holes', INNER)
    rnd = random.Random(4)
    spots = [(-0.3, 0.42, 0.2, 60, 5), (0.02, 0.41, 0.36, -80, 0), (0.33, 0.42, 0.18, 130, 4), (-0.36, 0.42, -0.08, 100, 8), (0.37, 0.43, -0.1, 70, -6),
             (-0.17, 0.52, 0.17, 62, 14), (0.15, 0.53, 0.16, 118, 10), (0.0, 0.5, -0.14, 85, 10), (-0.22, 0.52, -0.06, 150, 12), (0.24, 0.53, -0.04, 20, 12),
             (0.0, 0.43, -0.34, 80, 5), (-0.02, 0.6, 0.05, 70, 6)]
    R0, R1, HL, NS = 0.074, 0.046, 0.15, 14
    for x, y, z, yaw, pitch in spots:
        M = rot_m((0, yaw, 0)) @ rot_m((0, 0, 0)) @ rot_m((-pitch, 0, 0))
        c = Vector((x, y, z))
        def ring(r, s, zz):
            return [tuple(M @ Vector((r * math.cos(TAU * i / NS), r * math.sin(TAU * i / NS), s * HL + zz * r * math.sin(TAU * i / NS))) + c) for i in range(NS)]
        p.layer('penne')
        vs = ring(R1, -1, 0.7) + ring(R0, -1, 0.7) + ring(R0, 1, -0.7) + ring(R1, 1, -0.7) + ring(R1 * 0.98, 0.7, -0.7) + ring(R1 * 0.98, -0.7, 0.7)
        fs = []
        for k in range(6):
            for i in range(NS):
                j, k2 = (i + 1) % NS, (k + 1) % 6
                if k == 4:
                    continue
                fs.append((k * NS + i, k * NS + j, k2 * NS + j, k2 * NS + i))
        p.mesh(vs, fs)
        p.layer('holes')
        for s in (-1, 1):
            rr = ring(R1, s * 0.86, -0.7 * s)
            p.mesh(rr + [tuple(M @ Vector((0, 0, s * HL * 0.86)) + c)], [(NS, i, (i + 1) % NS) for i in range(NS)])
    # tomato sauce spooned over the top, running down between the tubes; two basil leaves
    p.layer('sauce', base=0xf0452e, target_faces=1000, voxel=0.008)
    for x, y, z, r, h in ((0, 0.67, 0.0, 0.18, 0.07), (-0.1, 0.645, 0.06, 0.11, 0.05), (0.11, 0.645, 0.04, 0.11, 0.05), (0.02, 0.64, 0.12, 0.1, 0.05), (0.0, 0.72, 0.0, 0.11, 0.05)):
        p.blob((x, y, z), (r, h, r), group='s')
    for a, ln in ((-0.95, 0.14), (0.05, 0.25), (1.05, 0.15), (2.4, 0.14), (-2.2, 0.14)):
        d = Vector((math.sin(a), 0, math.cos(a)))
        p.capsule(tuple(Vector((0, 0.64, 0.03)) + d * 0.15), tuple(Vector((0, 0.62 - ln * 0.75, 0.03)) + d * (0.15 + ln)), 0.055, group='s', r2=0.045)
    p.layer('chunks', base=0xff7a55, target_faces=160, voxel=0.008)
    for x, y, z in ((-0.1, 0.7, 0.13), (0.13, 0.69, 0.1), (0.05, 0.67, 0.2)):
        p.blob((x, y, z), (0.036, 0.022, 0.03), group='c%d' % int(x * 100))
    exact(p, 'basil', LEAF)
    blade(p, (0.0, 0.765, 0.02), (-0.2, 0.83, 0.1), 0.085, up=(0.2, 0.7, 0.7), bend=0.12, two=GREEN, nu=8, nv=2)
    blade(p, (0.0, 0.765, 0.02), (0.18, 0.85, 0.06), 0.085, up=(-0.2, 0.7, 0.7), bend=0.12, two=GREEN, nu=8, nv=2)
    p.layer('skin')
    finish(p, 1.12, 0.86)


def noodles():
    NOOD, NOOD2 = 0xffe29a, 0xf7cf74
    p = FoodProp('prop_word_noodles', base=RED, target_faces=300, voxel=0.01)
    R, H = 0.56, 0.36
    bowl(p, R, H, RED, tf=620)
    p.paint_fn(lambda q, n: H - 0.12 < q.y < H - 0.075 and rxz(q) > 0.3, light(RED, 0.75))      # a cream stripe round the bowl
    p.layer('broth', base=0xffb765, target_faces=200, voxel=0.01)
    p.lathe(rounded([(0, H - 0.08), (R - 0.07, H - 0.08), (R - 0.06, H + 0.0), (R - 0.1, H + 0.02), (0, H + 0.03)], 0.03, n=3), seg=40)
    # long loops of fat noodles: rings that lean on each other, wound up into a soft nest
    exact(p, 'noodA', NOOD)
    exact(p, 'noodB', NOOD2)
    for k in range(11):
        a = k * 2.4
        lvl = k / 10
        rad = 0.36 - 0.17 * lvl
        cx, cz = 0.09 * (1 - lvl) * math.sin(a), 0.09 * (1 - lvl) * math.cos(a)
        y = H + 0.03 + 0.2 * lvl
        p.layer('noodA' if k % 2 else 'noodB')
        N = 30
        pts = [(cx + rad * math.sin(TAU * i / N), y + 0.028 * math.sin(TAU * i / N * 3 + k) + 0.05 * math.sin(TAU * i / N + a), cz + rad * math.cos(TAU * i / N)) for i in range(N)]
        p.tube(pts, 0.038, closed=True, rseg=7)
    # a big forkful lifted out of the bowl: noodles wound round the tines, long ends swinging back down
    F = Vector((0.03, 0.98, 0.08))
    for k, (dx, dz, w, s) in enumerate(((-0.075, 0.04, 0.03, 1), (-0.025, 0.07, 0.035, -1), (0.03, 0.065, 0.03, 1), (0.08, 0.03, 0.035, -1), (0.0, -0.03, 0.03, 1))):
        p.layer('noodA' if k % 2 else 'noodB')
        pts = [(F.x + dx * (1 + 0.6 * t) + w * math.sin(t * 7 + k) * s, F.y + 0.02 - (F.y - H - 0.1) * t, F.z + dz * (1 + t)) for t in [i / 12 for i in range(13)]]
        p.tube(pts, 0.036, rseg=7)
    for k, (dy, r, tz) in enumerate(((0.085, 0.1, 10), (0.035, 0.115, -8), (-0.02, 0.105, 7))):
        p.layer('noodA' if k % 2 == 0 else 'noodB')
        p.ring((F.x, F.y + dy, F.z), r, 0.04, rot=(6, 0, tz), seg=22, rseg=7)
    # the fork, big and simple
    p.layer('forkmetal', base=0xc3cad3, target_faces=700, voxel=0.007)
    for i in range(3):
        x = F.x - 0.062 + 0.062 * i
        p.capsule((x, F.y - 0.07, F.z), (x, F.y + 0.18, F.z), 0.02, group='t%d' % i)
    p.box((F.x, F.y + 0.19, F.z), (0.092, 0.045, 0.026), bevel=0.024)
    H1, H2 = Vector((F.x, F.y + 0.22, F.z)), Vector((F.x + 0.15, F.y + 0.52, F.z - 0.03))
    p.tube([tuple(H1.lerp(H2, t)) for t in (0, 0.25, 0.5, 0.75, 1.0)], [0.03, 0.03, 0.037, 0.044, 0.042], rseg=12)
    p.blob(tuple(H2), (0.045, 0.045, 0.045), group='hend')
    p.layer('skin')
    isfork = lambda q: q.y > 0.68 and rxz(q, (F.x, F.z)) < 0.4
    p.bone('body', (0, 0, 0), (0, 0.4, 0), region=lambda q: not isfork(q))
    p.bone('fork', (F.x, 0.7, F.z), (H2.x, H2.y, H2.z), parent='body', region=isfork)
    finish(p, 1.12, 1.54)


def pizza():
    CR, BAKE, CHEESE, SAUCE = 0xf0b765, 0xc97f35, 0xffcf45, 0xe8482f
    p = FoodProp('prop_word_pizza', base=0xf6d08c, target_faces=700, voxel=0.009)
    # one big slice standing on its point, tipped back a little: puffy baked crust along the top, stretchy cheese that
    # melts over both edges, fat pepperoni, basil
    M = rot_m((-10, 0, 0))
    off = Vector((0, 0.01, 0))
    L = lambda v: tuple(M @ Vector(v) + off)
    W, TOP = 0.5, 1.12
    edge = lambda y: W * y / TOP                     # half width at height y
    wedge = [(0.0, 0.0), (W, TOP - 0.05), (W * 0.55, TOP + 0.015), (0, TOP + 0.035), (-W * 0.55, TOP + 0.015), (-W, TOP - 0.05)]
    wedge = [q[:2] for q in rounded(wedge, 0.06, n=4, closed=True)]
    v, f = slab_mesh(wedge, -0.06, 0.03, 0.03, seg=2)
    p.mesh(xform(v, M, off), f)
    p.paint_fn(lambda q, n: n.z < -0.5, mix(CR, BAKE, 0.5))
    # crust: a fat uneven roll, browned on top, with a few baked bubbles
    p.layer('crust', base=CR, target_faces=900, voxel=0.01)
    N = 16
    arcp = [(-W - 0.035 + (2 * W + 0.07) * i / N, TOP - 0.035 + 0.08 * (1 - (2 * i / N - 1) ** 2), -0.005) for i in range(N + 1)]
    rad = [0.085 + 0.022 * math.sin(math.pi * i / N) ** 0.4 + 0.009 * math.sin(i * 2.1) for i in range(N + 1)]
    p.tube([L(q) for q in arcp], rad, rseg=14)
    for q in (arcp[0], arcp[-1]):
        p.blob(L(q), (0.075, 0.085, 0.085), group='e%d' % (q[0] > 0))
    p.paint_fn(lambda q, n: n.y > 0.35 + 0.14 * math.sin(q.x * 14), mix(CR, BAKE, 0.55))
    p.paint_fn(lambda q, n: n.y > 0.8 + 0.12 * math.sin(q.x * 17 + 1), BAKE)
    # a line of sauce, then the cheese with long smooth drips
    p.layer('sauce', base=SAUCE, target_faces=260, voxel=0.01)
    v, f = slab_mesh([q[:2] for q in rounded(offset_poly([(0.0, 0.0), (W, TOP), (-W, TOP)], 0.012), 0.05, n=3, closed=True)], 0.0, 0.05, 0.02, seg=2)
    p.mesh(xform(v, M, off), f)
    p.layer('cheese', base=CHEESE, target_faces=1000, voxel=0.009)
    ch = [q[:2] for q in rounded([(0.0, 0.05), (W * 0.9, TOP - 0.06), (-W * 0.9, TOP - 0.06)], 0.05, n=4, closed=True)]
    v, f = slab_mesh(ch, 0.02, 0.085, 0.03, seg=3)
    p.mesh(xform(v, M, off), f)
    for s, y, ln in ((-1, 0.87, 0.12), (-1, 0.62, 0.17), (1, 0.8, 0.17), (1, 0.5, 0.11)):
        x = s * (edge(y) - 0.03)
        p.capsule(L((x, y + 0.05, 0.05)), L((x + s * 0.012, y - ln, 0.05)), 0.052, group='d', r2=0.036)
        p.blob(L((x + s * 0.012, y - ln - 0.01, 0.05)), (0.042, 0.05, 0.04), group='d')
        p.blob(L((x - s * 0.03, y + 0.05, 0.045)), (0.08, 0.1, 0.04), group='d')
    p.paint_fn(lambda q, n: n.z > 0.6 and any(math.hypot(q.x - x, q.y - y) < r for x, y, r in ((-0.04, 0.92, 0.05), (0.13, 0.63, 0.04), (-0.13, 0.55, 0.035), (0.03, 0.27, 0.03))), 0xffe07f)
    # pepperoni: domed discs with a darker rim and little fat flecks
    p.layer('pepperoni', base=0xe0503f, target_faces=900, voxel=0.007)
    PEP = ((-0.2, 0.87, 0.125), (0.19, 0.82, 0.125), (-0.03, 0.55, 0.12))
    for x, y, r in PEP:
        p.lathe(rounded([(0, 0), (r, 0), (r, 0.03), (r * 0.8, 0.05), (0, 0.045)], 0.012, n=2), pos=L((x, y, 0.075)), rot=(80, 0, 0), seg=28)
    inv = M.inverted()
    def pep(q):
        l = inv @ (q - off)
        return min((math.hypot(l.x - x, l.y - y) / r, l.x - x, l.y - y) for x, y, r in PEP)
    p.paint_fn(lambda q, n: pep(q)[0] > 0.82, 0xbf3a33)
    p.paint_fn(lambda q, n: n.z > 0.5 and any(math.hypot(pep(q)[1] - a, pep(q)[2] - b) < 0.017 for a, b in ((-0.045, 0.03), (0.04, 0.045), (0.02, -0.045))), 0xf58a72)
    exact(p, 'basil', LEAF)
    for a, b in (((0.02, 0.73, 0.09), (0.15, 0.62, 0.13)), ((-0.05, 1.0, 0.09), (0.05, 0.92, 0.13))):
        blade(p, L(a), L(b), 0.055, up=(0, 0.1, 1), bend=0.15, two=GREEN, nu=7, nv=2)
    p.layer('skin')
    ground_food(p)
    finish(p, 1.2, 1.25)


def sausage():
    p = FoodProp('prop_word_sausage', base=WHITE, target_faces=200, voxel=0.01)
    well = plate(p, 0.6, tf=420)
    # two plump curved sausages with twisted ends and dark grill bars, a curl of mustard along the front one
    SAUS, BAR = 0xd0653a, 0x9c4123
    for k, (z, lift, bow, yaw, L) in enumerate(((0.14, 0.0, 0.1, 6, 0.47), (-0.16, 0.05, -0.09, -5, 0.45))):
        R = 0.128
        Ry = rot_m((0, yaw, 0))
        o = Vector((0.0, well + R - 0.01 + lift, z))
        N = 20
        pts, rad = [], []
        for i in range(N + 1):
            u = -1 + 2 * i / N
            pts.append(Ry @ Vector((L * u, 0.05 * u * u, bow * (1 - u * u))) + o)
            rad.append(R * max(0.2, (1 - abs(u) ** 5.5)) ** 0.5)
        p.layer('sausage%d' % k, base=SAUS, target_faces=700, voxel=0.009)
        p.tube([tuple(q) for q in pts], rad, rseg=20)
        for a, b in ((pts[0], pts[1]), (pts[-1], pts[-2])):       # the twisted skin at each end
            d = (a - b).normalized()
            p.capsule(tuple(a), tuple(a + d * 0.05), 0.034, r2=0.024, group='t%d' % (d.x > 0))
            p.blob(tuple(a + d * 0.075), (0.036, 0.042, 0.042), group='t%d' % (d.x > 0))
        Ri = Ry.inverted()

        def bar(q, n, o=o, Ri=Ri, bow=bow, L=L):
            l = Ri @ (q - o)
            zz = l.z - bow * (1 - (l.x / L) ** 2)
            return abs(l.x) < L * 0.72 and l.y + zz * 0.6 > -0.03 and abs(((l.x + 0.45 * zz + L) / 0.19) % 1 - 0.5) < 0.085
        p.paint_fn(bar, BAR)
        if k == 0:
            p.layer('mustard', base=0xffd23a, target_faces=500, voxel=0.007)
            zig = []
            for i in range(33):
                u = -0.74 + 1.48 * i / 32
                a = 0.75 + 0.42 * math.sin(i * math.pi / 3.2)
                c = Ry @ Vector((L * u, 0.05 * u * u, bow * (1 - u * u))) + o
                zig.append(tuple(c + Vector((0, math.sin(a), math.cos(a))) * (R + 0.006)))
            p.tube(zig, 0.024, rseg=8)
    # a sprig of parsley at the side
    exact(p, 'parsley', LEAF)
    for a in (-60, -20, 25, 70):
        r = math.radians(a)
        blade(p, (0.44, well + 0.02, 0.05), (0.44 + 0.13 * math.cos(r), well + 0.09, 0.05 + 0.13 * math.sin(r)), 0.05, up=(0, 1, 0), two=GREEN, nu=5, nv=2)
    p.layer('skin')
    finish(p, 1.2, 0.42)


def chips():
    p = FoodProp('prop_word_chips', base=RED, target_faces=700, voxel=0.009, smooth=3)
    prof = rounded([(0, 0), (0.2, 0), (0.22, 0.03), (0.3, 0.5), (0.31, 0.54), (0, 0.54)], 0.035, n=3)
    p.lathe(prof, scale=(1, 0.62), seg=48)
    p.paint_fn(lambda q, n: 0.2 < q.y < 0.3 and n.y < 0.5, WHITE)
    p.paint_fn(lambda q, n: q.y < 0.04 and n.y < 0.0, dark(RED, 0.15))
    # nine chunky chips standing at different heights, fanning out of the box
    p.layer('chips', base=YELLOW, target_faces=1100, voxel=0.007)
    rnd = random.Random(5)
    spots = [(-0.2, -0.03, 0.62, -14), (-0.1, -0.07, 0.76, -6), (0.0, -0.05, 0.82, 2), (0.1, -0.07, 0.74, 8),
             (0.2, -0.03, 0.64, 15), (-0.15, 0.08, 0.66, -10), (-0.04, 0.09, 0.7, -3), (0.07, 0.09, 0.68, 5), (0.17, 0.07, 0.6, 12)]
    for k, (x, z, top, a) in enumerate(spots):
        hh = (top - 0.3) / 2
        c = Vector((x, 0.3 + hh, z))
        p.box(tuple(c), (0.048, hh, 0.048), rot=(rnd.uniform(-8, 8), rnd.uniform(-25, 25), -a), bevel=0.03)
    p.paint_fn(lambda q, n: n.y > 0.6 and q.y > 0.56, light(YELLOW, 0.45))
    p.layer('skin')
    finish(p, 0.58, 0.81)          # measured bounds (x width, height)


def pancake():
    p = FoodProp('prop_word_pancake', base=WHITE, target_faces=200, voxel=0.01, smooth=3)
    well = plate(p, 0.45, tf=500)
    # three pillowy pancakes, each its own layer so an ink line separates them: golden sides, a browned face
    T = 0.115
    tops = []
    GOLD = 0xf6cf86
    for k, (dx, dz, r) in enumerate([(0.0, 0.0, 0.37), (0.035, -0.01, 0.355), (-0.025, 0.015, 0.36)]):
        p.layer('pancake%d' % k, base=GOLD, target_faces=340, voxel=0.008)
        y0 = well + k * (T - 0.006)
        e = T / 2
        prof = [(0, y0)] + [(r - e + e * math.cos(a), y0 + e - e * math.sin(a)) for a in [math.radians(d) for d in range(-90, 91, 20)]] + [(0, y0 + T)]
        p.lathe(prof, pos=(dx, 0, dz), seg=48)
        p.paint_fn(lambda q, n: n.y > 0.45, 0xd99648)
        p.paint_fn(lambda q, n: n.y < -0.45, 0xd99648)
        tops.append(y0 + T)
    # the syrup: one glossy pool on top that runs over the edge in long smooth tongues
    p.layer('syrup', base=0xc9701c, target_faces=1300, voxel=0.008)
    top = tops[-1]
    p.blob((-0.02, top + 0.002, 0.01), (0.3, 0.03, 0.3), group='pool')
    for (a, ln, w) in ((0.12, 0.2, 0.05), (0.62, 0.12, 0.045), (-0.42, 0.13, 0.042), (-0.95, 0.24, 0.05), (1.35, 0.2, 0.045), (2.6, 0.15, 0.045), (-2.3, 0.18, 0.045)):
        d = Vector((math.sin(a), 0, math.cos(a)))
        o = Vector((-0.025, 0, 0.015))
        for s, h in ((0.2, 0.004), (0.26, 0.004), (0.31, 0.0), (0.345, -0.018), (0.366, -0.045)):
            p.blob(tuple(o + d * s + Vector((0, top + h, 0))), (w * 1.15, 0.026, w * 1.15), rot=(0, math.degrees(a), 0), group='pool')
        p.capsule(tuple(o + d * 0.372 + Vector((0, top - 0.05, 0))), tuple(o + d * 0.385 + Vector((0, top - ln, 0))), w * 0.78, group='pool', r2=w * 0.66)
        p.blob(tuple(o + d * 0.387 + Vector((0, top - ln - 0.008, 0))), (w * 0.88, w, w * 0.8), group='pool')
    p.layer('butter', base=YELLOW, target_faces=250, voxel=0.006)
    p.box((0.0, top + 0.075, 0.02), (0.1, 0.055, 0.1), rot=(0, 25, 0), bevel=0.03)
    p.paint_fn(lambda q, n: n.y > 0.6, light(YELLOW, 0.6))
    p.layer('skin')
    finish(p, 0.85, 0.52)          # measured bounds (x width, height)


def cake():
    p = FoodProp('prop_word_cake', base=SKY, target_faces=800, voxel=0.01, smooth=3)
    # the stand: a plate on a short pedestal
    sp = rounded([(0, 0), (0.24, 0), (0.25, 0.03), (0.1, 0.07), (0.08, 0.16), (0.12, 0.2), (0.56, 0.22), (0.58, 0.26),
                  (0.55, 0.275), (0, 0.255)], 0.02, n=3)
    p.lathe(sp, seg=56)
    p.paint_fn(lambda q, n: q.y > 0.255 and rxz(q) > 0.5, WHITE)
    B = 0.255
    R, Hs = 0.44, 0.36                    # sponge radius / height (two layers + a jam line)
    ac, aw = math.radians(28), math.radians(46)
    gap0, gap1 = ac - aw / 2, ac + aw / 2
    pull = Vector((math.sin(ac), 0, math.cos(ac))) * 0.16
    sponge = rounded([(0, 0), (R, 0), (R, Hs), (0, Hs)], 0.03, n=3)
    # sponge (CREAM), the main cake and the pulled-out wedge
    p.layer('sponge', base=CREAM, target_faces=900, voxel=0.008)
    p.lathe(sponge, pos=(0, B, 0), a0=gap1, a1=gap0 + TAU, seg=48)
    p.lathe(sponge, pos=(pull.x, B + 0.005, pull.z), a0=gap0, a1=gap1, seg=10)

    def cutface(q, n):
        return abs(n.y) < 0.4 and abs(n.dot(Vector((math.sin(ang(q)), 0, math.cos(ang(q)))))) < 0.5
    p.paint_fn(lambda q, n: cutface(q, n) and B + 0.155 < q.y < B + 0.205, RED)        # jam
    p.paint_fn(lambda q, n: cutface(q, n) and (B + 0.13 < q.y <= B + 0.155 or B + 0.205 <= q.y < B + 0.23), WHITE)  # cream
    # pink icing: a cap over the top with drips down the side
    p.layer('icing', base=PINK, target_faces=1500, voxel=0.008)
    cap = rounded([(0, Hs - 0.01), (R + 0.015, Hs - 0.01), (R + 0.02, Hs + 0.035), (0, Hs + 0.045)], 0.02, n=3)
    p.lathe(cap, pos=(0, B, 0), a0=gap1 + 0.02, a1=gap0 - 0.02 + TAU, seg=48)
    p.lathe(cap, pos=(pull.x, B + 0.005, pull.z), a0=gap0 + 0.02, a1=gap1 - 0.02, seg=10)
    rnd = random.Random(2)
    drips = []
    a = gap1 + 0.2
    while a < gap0 + TAU - 0.15:
        drips.append((a, rnd.choice((0.09, 0.14, 0.18, 0.11)), (0, 0)))
        a += rnd.uniform(0.42, 0.56)
    drips.append((ac, 0.13, (pull.x, pull.z)))
    for k, (a, ln, off) in enumerate(drips):
        x, z = (R + 0.01) * math.sin(a) + off[0], (R + 0.01) * math.cos(a) + off[1]
        y0 = B + Hs + 0.02
        p.capsule((x, y0, z), (x, y0 - ln, z), 0.042, group='dr%d' % k, r2=0.036)
        p.blob((x, y0 - ln - 0.005, z), (0.044, 0.046, 0.04), group='dr%d' % k)
    exact(p, 'sprinkles', YELLOW, flat=True)       # hundreds-and-thousands over the top
    for k in range(34):
        r, a = 0.06 + 0.2 * ((k * 0.618) % 1), k * 2.4
        x, z = r * math.sin(a), r * math.cos(a)
        ellip(p, (x, B + Hs + 0.043, z), (0.011, 0.026, 0.009), rot=(90, k * 57, 0), nu=3, nv=5)
    p.paint_fn(lambda q, n: math.floor(q.x * 31 + 50) % 3 == 0, SKY)
    p.paint_fn(lambda q, n: math.floor(q.x * 31 + 50) % 3 == 1, WHITE)
    # cream dollops round the top edge
    p.layer('cream', base=WHITE, target_faces=900, voxel=0.006)
    top = B + Hs + 0.04
    dl = []
    a = gap1 + 0.25
    while a < gap0 + TAU - 0.2:
        dl.append((a, (0, 0)))
        a += 0.62
    dl.append((ac, (pull.x, pull.z)))
    for k, (a, off) in enumerate(dl):
        x, z = 0.33 * math.sin(a) + off[0], 0.33 * math.cos(a) + off[1]
        p.blob((x, top + 0.03, z), (0.06, 0.04, 0.06), group='c%d' % k)
        p.blob((x, top + 0.075, z), (0.035, 0.035, 0.035), group='c%d' % k)
        p.blob((x, top + 0.105, z), (0.013, 0.02, 0.013), group='c%d' % k)
    # the cherry (with a shine and a stalk) and the striped candle with its flame
    p.layer('cherry', base=RED, target_faces=300, voxel=0.006)
    ch = Vector((-0.13, top + 0.07, 0.08))
    p.blob(tuple(ch), (0.075, 0.07, 0.075), group='ch')
    p.paint_fn(lambda q, n: n.dot(Vector((-0.5, 0.6, 0.62)).normalized()) > 0.9, light(RED, 0.55))
    p.layer('stalk', base=LEAF, target_faces=120, voxel=0.005)
    p.tube([tuple(ch + Vector(v)) for v in ((0, 0.05, 0), (0.01, 0.1, -0.01), (0.04, 0.15, -0.02))], 0.012, rseg=8)
    exact(p, 'candle', WHITE, flat=True)
    cx, cz = 0.06, -0.06
    NS, NR = 14, 14                  # a barber-pole twist: the faces themselves spiral, two blue, two white
    ring = lambda k: [(cx + 0.042 * math.sin(TAU * (i + k * 0.5) / NS), top - 0.02 + 0.3 * k / NR, cz + 0.042 * math.cos(TAU * (i + k * 0.5) / NS)) for i in range(NS)]
    vs = [q for k in range(NR + 1) for q in ring(k)] + [(cx, top + 0.29, cz)]
    fs = [(k * NS + i, k * NS + (i + 1) % NS, (k + 1) * NS + (i + 1) % NS, (k + 1) * NS + i) for k in range(NR) for i in range(NS)]
    p.mesh(vs, fs + [(NR * NS + i, NR * NS + (i + 1) % NS, len(vs) - 1) for i in range(NS)])
    p.paint_fn(lambda q, n: n.y < 0.7 and math.floor((math.atan2(q.x - cx, q.z - cz) / TAU * NS - (q.y - top + 0.02) / 0.3 * NR * 0.5) / 3.5 + 40) % 2 == 0, BLUE)
    exact(p, 'wick', INK)
    p.tube([(cx, top + 0.27, cz), (cx, top + 0.33, cz)], 0.011, rseg=6)
    p.layer('candleflame', base=YELLOW, target_faces=240, voxel=0.005)
    fl = Vector((cx, top + 0.36, cz))
    p.blob(tuple(fl), (0.04, 0.05, 0.035), group='f')
    p.blob(tuple(fl + Vector((0, 0.05, 0))), (0.022, 0.04, 0.02), group='f')
    p.blob(tuple(fl + Vector((0, 0.09, 0))), (0.008, 0.016, 0.008), group='f')
    p.paint_fn(lambda q, n: q.y < fl.y - 0.012, ORANGE)
    p.layer('skin')
    isflame = lambda q: q.y > top + 0.32 and rxz(q, (cx, cz)) < 0.07
    p.bone('body', (0, 0, 0), (0, 0.5, 0), region=lambda q: not isflame(q))
    p.bone('flame', (cx, top + 0.31, cz), (cx, top + 0.46, cz), parent='body', region=isflame)
    finish(p, 1.07, 1.08)          # measured bounds (x width, height)


def popcorn():
    p = FoodProp('prop_word_popcorn', base=WHITE, target_faces=900, voxel=0.009, smooth=3)
    prof = rounded([(0, 0), (0.22, 0), (0.235, 0.03), (0.31, 0.5), (0.335, 0.53), (0.32, 0.56), (0.29, 0.55), (0, 0.5)], 0.025, n=3)
    p.lathe(prof, seg=48)
    p.paint_fn(lambda q, n: (math.floor((ang(q) + TAU) / (TAU / 14)) % 2 == 0) and q.y < 0.515 and n.y < 0.6, RED)
    p.paint_fn(lambda q, n: q.y < 0.03 and n.y < 0, GREY)
    # puffy popped kernels heaped over the rim: each a little cloud of round lobes, butter-gold where it burst
    PC, GOLD = 0xfff1c9, 0xf7c34e
    p.layer('corn', base=PC, target_faces=2300, voxel=0.009)
    rnd = random.Random(9)
    pts = []
    for ring, (r, y, n) in enumerate([(0.0, 0.85, 1), (0.15, 0.77, 5), (0.28, 0.63, 8)]):
        for j in range(n):
            a = j / n * TAU + ring * 0.5 + rnd.uniform(-0.1, 0.1)
            pts.append(Vector((r * math.sin(a), y + rnd.uniform(-0.015, 0.015), r * math.cos(a))))
    hearts = []

    def kernel(c, k, s=1.0):
        q = rot_m((rnd.uniform(-40, 40), rnd.uniform(0, 360), rnd.uniform(-40, 40)))
        for i, v in enumerate(((0.052, 0.03, 0.02), (-0.052, 0.03, 0.015), (0.0, 0.045, -0.05), (0.0, 0.012, 0.058), (0.0, 0.07, 0.01))):
            rr = (0.052, 0.05, 0.05, 0.047, 0.045)[i] * s
            p.blob(tuple(c + q @ Vector(v) * s), (rr, rr, rr), group='k%d' % k, stiffness=4)
        hearts.append((c + q @ Vector((0.03, -0.035, 0.04)) * s, 0.034 * s))
    for k, c in enumerate(pts):
        kernel(c, k, 1.12)
    p.blob((0, 0.58, 0), (0.27, 0.16, 0.27), group='heap')
    golden = lambda q, n: any((q - h).length < r for h, r in hearts)
    p.paint_fn(golden, GOLD)
    # two kernels popping up above (pop.1, pop.2)
    p.layer('popped', base=PC, target_faces=600, voxel=0.007)
    P1, P2 = Vector((-0.17, 1.08, 0.06)), Vector((0.15, 1.2, -0.02))
    kernel(P1, 90, 1.0)
    kernel(P2, 91, 0.95)
    p.paint_fn(golden, GOLD)
    p.layer('skin')
    ispop = lambda c: (lambda q: (q - c).length < 0.13)
    p.bone('body', (0, 0, 0), (0, 0.6, 0), region=lambda q: q.y < 0.97)
    p.bone('pop.1', tuple(P1 - Vector((0, 0.08, 0))), tuple(P1 + Vector((0, 0.08, 0))), parent='body', region=ispop(P1))
    p.bone('pop.2', tuple(P2 - Vector((0, 0.08, 0))), tuple(P2 + Vector((0, 0.08, 0))), parent='body', region=ispop(P2))
    finish(p, 0.78, 1.27)          # measured bounds (x width, height)


def chocolate():
    CH, LT, DK = 0x8a5230, 0xa66a40, 0x6b3c22
    p = FoodProp('prop_word_chocolate', base=CH, target_faces=700, voxel=0.008)
    p.hard()
    S, T = 0.21, 0.055                   # square size, slab half-thickness
    NX, NY = 3, 5
    W, Hh = S * NX, S * NY
    C = Vector((W / 2 + 0.03, Hh + 0.02, 0))          # the bite, out of the top-right corner: a mouthful with tooth scallops
    bites = [((0, 0), 0.19)] + [((0.18 * math.cos(math.radians(a)), 0.18 * math.sin(math.radians(a))), 0.075) for a in (186, 210, 234, 258)]
    cuts = [((C.x + d[0], C.y + d[1], 0), r) for d, r in bites]
    gone = lambda x, y, m=0.0: any(math.hypot(x - c[0], y - c[1]) < r + m for c, r in cuts)
    slab(p, [q[:2] for q in rounded([(-W / 2, 0), (W / 2, 0), (W / 2, Hh), (-W / 2, Hh)], 0.04, n=3, closed=True)], -T, T, 0.025, seg=2)
    p.layers['skin']['cuts'] = cuts
    p.paint_fn(lambda q, n: gone(q.x, q.y, 0.012) and n.z < 0.6, LT)
    # the squares: chunky bevelled blocks standing up from the bar
    exact(p, 'squares', LT)
    p.layers['squares']['cuts'] = cuts
    for i in range(NX):
        for j in range(2, NY):
            x0, y0 = -W / 2 + i * S + 0.016, j * S + 0.016
            x1, y1 = x0 + S - 0.032, y0 + S - 0.032
            if gone((x0 + x1) / 2, (y0 + y1) / 2):
                continue
            v = []
            for ins, z in ((0.0, T - 0.02), (0.012, T + 0.012), (0.042, T + 0.045)):
                v += [(x0 + ins, y0 + ins, z), (x1 - ins, y0 + ins, z), (x1 - ins, y1 - ins, z), (x0 + ins, y1 - ins, z)]
            f = [(3, 2, 1, 0), (8, 9, 10, 11)] + [(r * 4 + k, r * 4 + (k + 1) % 4, r * 4 + 4 + (k + 1) % 4, r * 4 + 4 + k) for r in (0, 1) for k in range(4)]
            p.mesh(v, f)
    # the wrapper: purple paper with a yellow band and star, silver foil torn in a zigzag above it
    fh, fw = S * 2.35, W / 2 + 0.028
    p.layer('foil', base=0xd7dde6, target_faces=500, voxel=0.008)
    zig = [(-fw, 0.1), (fw, 0.1)] + [(fw - 2 * fw * k / 10, fh + (0.075 if k % 2 else 0.02)) for k in range(11)]
    slab(p, [q[:2] for q in rounded(zig, 0.02, n=2, closed=True)], -T - 0.022, T + 0.06, 0.02, seg=2)
    p.layer('paper', base=PURPLE, target_faces=700, voxel=0.009)
    slab(p, [q[:2] for q in rounded([(-fw - 0.016, 0), (fw + 0.016, 0), (fw + 0.016, fh - 0.045), (-fw - 0.016, fh - 0.045)], 0.035, n=3, closed=True)], -T - 0.036, T + 0.078, 0.03, seg=3)
    p.paint_fn(lambda q, n: 0.14 < q.y < 0.33, YELLOW)
    exact(p, 'star', WHITE)
    v, f = slab_mesh([(x, y + 0.235) for x, y in star_poly(0.07, 0.5, 5)], T + 0.07, T + 0.092, 0.006, seg=1)
    p.mesh(v, f)
    p.layer('skin')
    finish(p, 0.72, 1.05)


def jelly():
    p = FoodProp('prop_word_jelly', base=WHITE, target_faces=200, voxel=0.01, smooth=3)
    well = plate(p, 0.5, tf=500)
    p.layer('jelly', base=RED, target_faces=1500, voxel=0.007)
    prof = rounded([(0, well), (0.38, well), (0.39, well + 0.13), (0.32, well + 0.2), (0.32, well + 0.33), (0.27, well + 0.39),
                    (0.265, well + 0.5), (0.2, well + 0.6), (0.08, well + 0.645), (0, well + 0.65)], 0.04, n=4)
    PH = 0.39

    def flute(a, r, y):
        return r * (1 + 0.12 * math.cos(8 * a + PH)), y
    revolve(p, prof, flute, seg=96)
    # the flute valleys a deeper red so the eight lobes read from the front; one white highlight band (see-through)
    p.paint_fn(lambda q, n: math.cos(8 * ang(q) + PH) < -0.55 and q.y > well + 0.01, dark(RED, 0.2))
    p.paint_fn(lambda q, n: -1.0 < ang(q) < -0.66 and well + 0.14 < q.y < well + 0.56 and n.z > -0.2 and math.cos(8 * ang(q) + PH) > 0.1, light(RED, 0.45))
    p.paint_fn(lambda q, n: n.y < -0.5, dark(RED, 0.25))
    p.layer('skin')
    isj = lambda q: q.y > well + 0.05 and rxz(q) < 0.43           # the jelly only: the plate rim never wobbles
    p.bone('body', (0, 0, 0), (0, well + 0.1, 0), region=lambda q: not (isj(q) and q.y > well + 0.12))
    p.bone('tail.1', (0, well + 0.1, 0), (0, well + 0.36, 0), parent='body', region=lambda q: isj(q) and q.y > well + 0.08)
    p.bone('tail.2', (0, well + 0.36, 0), (0, well + 0.66, 0), parent='tail.1', region=lambda q: isj(q) and q.y > well + 0.28)
    finish(p, 0.94, 0.70)          # measured bounds (x width, height)


def juice():
    p = FoodProp('prop_word_juice', base=ORANGE, target_faces=520, voxel=0.008, smooth=3)
    # side profile (z, y): the top slopes down toward the child; extruded along x
    side = [(-0.13, 0.0), (0.13, 0.0), (0.13, 0.5), (-0.13, 0.58)]
    side = [q[:2] for q in rounded(side, 0.06, n=3, closed=True)]
    Mx = Matrix(((0, 0, 1), (0, 1, 0), (-1, 0, 0)))   # local (a=z, b=y, c=x) -> game; local z (extrude) -> -x
    v, f = slab_mesh([(-z, y) for z, y in side], -0.19, 0.19, 0.04, seg=2)
    p.mesh(xform(v, Mx), f)
    p.paint_fn(lambda q, n: n.y > 0.7, light(ORANGE, 0.3))
    p.paint_fn(lambda q, n: q.y < 0.03, dark(ORANGE, 0.15))
    # the white front panel with an orange slice on it
    p.layer('panel', base=WHITE, target_faces=200, voxel=0.005)
    p.hard()
    pan = [q[:2] for q in rounded([(-0.14, 0.09), (0.14, 0.09), (0.14, 0.4), (-0.14, 0.4)], 0.04, n=3, closed=True)]
    slab(p, pan, 0.12, 0.142, 0.008, seg=1)
    p.layer('slice', base=0xffc27a, target_faces=220, voxel=0.004)
    sc = (0.0, 0.245)
    slab(p, [(sc[0] + x, sc[1] + y) for x, y in circle_poly(0.105, 32)], 0.13, 0.156, 0.008, seg=1)
    p.paint_fn(lambda q, n: math.hypot(q.x - sc[0], q.y - sc[1]) > 0.083, ORANGE)
    p.paint_fn(lambda q, n: math.hypot(q.x - sc[0], q.y - sc[1]) < 0.083 and (abs(math.sin(4 * math.atan2(q.y - sc[1], q.x - sc[0]))) < 0.16 or math.hypot(q.x - sc[0], q.y - sc[1]) < 0.018), WHITE)
    # the striped bendy straw
    p.layer('straw', base=WHITE, target_faces=260, voxel=0.006)
    s0 = Vector((0.08, 0.46, -0.06))
    pts = [s0 + Vector((0, 0.06 * k, 0)) for k in range(5)]
    bend = pts[-1]
    for k in range(1, 6):
        a = math.radians(14 * k)
        pts.append(bend + Vector((0.07 * (1 - math.cos(a)) * 5 / 5, 0.07 * math.sin(a), 0)) * 1.0)
    end = pts[-1]
    dvec = Vector((math.sin(math.radians(70)), math.cos(math.radians(70)), 0))
    for k in range(1, 4):
        pts.append(end + dvec * 0.055 * k)
    radii = [0.026] * 5 + [0.03, 0.025, 0.03, 0.025, 0.03] + [0.026] * 3
    p.tube([tuple(v) for v in pts], radii, rseg=12)
    p.paint_fn(lambda q, n: ((q.y * 1.0 + q.x * 0.9) % 0.07) < 0.034, RED)
    p.layer('skin')
    finish(p, 0.47, 0.84)          # measured bounds (x width, height)


def water():
    p = FoodProp('prop_word_water', base=SKY, target_faces=1000, voxel=0.008, smooth=3)
    Wl = 0.4                      # water level
    prof = rounded([(0, 0), (0.2, 0), (0.205, 0.06), (0.26, 0.6), (0.262, 0.625), (0.24, 0.63), (0.22, 0.6),
                    (0.2, Wl + 0.02), (0.19, Wl), (0, Wl)], 0.018, n=3)
    p.lathe(prof, seg=48)
    r_of = lambda y: 0.2 + 0.06 * y / 0.6
    p.paint_fn(lambda q, n: 0.06 < q.y < Wl - 0.005 and rxz(q) > r_of(q.y) - 0.02, BLUE)        # water through the glass
    p.paint_fn(lambda q, n: q.y > Wl - 0.03 and q.y < Wl + 0.01 and n.y > 0.6, light(BLUE, 0.45))  # the flat lit surface
    # glint sticker
    p.layer('glint', base=WHITE, target_faces=160, voxel=0.004)
    p.hard()
    p.sticker([q[:2] for q in rounded([(-0.02, -0.17), (0.02, -0.17), (0.02, 0.17), (-0.02, 0.17)], 0.019, n=3, closed=True)],
              0.37, r_of, thick=0.012, ang=-0.5, lift=0.004)
    p.sticker(circle_poly(0.02, 12), 0.13, r_of, thick=0.012, ang=-0.5, lift=0.004)
    # one fat drop hanging above (drop bone)
    p.layer('waterdrop', base=BLUE, target_faces=300, voxel=0.005)
    D = Vector((0.0, 0.84, 0.0))
    drop = rounded([(0, -0.075), (0.05, -0.068), (0.075, -0.035), (0.077, 0.0), (0.064, 0.045), (0.04, 0.09), (0.016, 0.13), (0, 0.15)], 0.02, n=3)
    p.lathe(drop, pos=tuple(D), seg=28)
    p.layer('dshine', base=WHITE, target_faces=60, voxel=0.004)
    p.blob(tuple(D + Vector((-0.032, 0.02, 0.058))), (0.02, 0.03, 0.012), rot=(0, -25, 15), group='s')
    p.layer('skin')
    isdrop = lambda q: q.y > 0.72
    p.bone('body', (0, 0, 0), (0, 0.5, 0), region=lambda q: not isdrop(q))
    p.bone('drop', tuple(D + Vector((0, 0.16, 0))), tuple(D - Vector((0, 0.08, 0))), parent='body', region=isdrop)
    finish(p, 0.50, 0.98)          # measured bounds (x width, height)


def ice():
    p = FoodProp('prop_word_ice', base=SKY, target_faces=900, voxel=0.008, smooth=2)
    p.hard()
    cubes = [((-0.155, 0.165, 0.0), (0, 12, 0)), ((0.16, 0.165, 0.03), (0, -10, 0)), ((0.0, 0.47, 0.01), (0, 22, -7))]
    for c, r in cubes:
        p.box(c, (0.145, 0.145, 0.145), rot=r, bevel=0.06)
    p.paint_fn(lambda q, n: 0.3 < n.y < 0.97 and q.y > 0.2, WHITE)             # lit top bevels
    p.paint_fn(lambda q, n: n.y < -0.3, mix(SKY, BLUE, 0.35))
    # a white glint stripe on the front of each cube
    for c, r in cubes:
        R = rot_m(r)
        Ri = R.inverted()
        p.paint_fn(lambda q, n, c=Vector(c), Ri=Ri: (lambda l, ln: ln.z > 0.9 and -0.1 < l.x < -0.06 and -0.02 < l.y < 0.09)(Ri @ (q - c), Ri @ n), WHITE)
    # the little melt puddle
    p.layer('puddle', base=mix(SKY, BLUE, 0.3), target_faces=300, voxel=0.006)
    p.hard()
    pp = [((0.42 + 0.05 * math.sin(3 * a) + 0.03 * math.cos(5 * a)) * math.sin(a), (0.3 + 0.04 * math.sin(2 * a + 1)) * math.cos(a)) for a in [i / 32 * TAU for i in range(32)]]
    v, f = slab_mesh([(x, -z) for x, z in pp], 0.0, 0.025, 0.01, seg=1)
    p.mesh(xform(v, Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0))), (0.0, 0.0, 0.04)), f)
    p.paint_fn(lambda q, n: n.y > 0.5 and q.x < -0.2 and q.z > 0.12, light(SKY, 0.4))
    p.layer('skin')
    finish(p, 0.88, 0.63)          # measured bounds (x width, height)


def rice():
    p = FoodProp('prop_word_rice', base=BLUE, target_faces=300, voxel=0.01)
    R, H = 0.46, 0.29
    bowl(p, R, H, BLUE, tf=620)
    # the blue-and-white pattern: a white ring of dots round the bowl
    exact(p, 'dots', WHITE)
    for k in range(12):
        p.sticker(circle_poly(0.034, 14), 0.155, lambda y: bowl_r(R, H, y), thick=0.012, ang=k * TAU / 12 + 0.12, lift=0.004)
    # a tall dome of rice: a soft mound with fat single grains lying all over it
    p.layer('rice', base=0xffefd2, target_faces=420, voxel=0.01)
    C = Vector((0, H + 0.03, 0))
    DR = Vector((0.37, 0.36, 0.37))
    p.lathe([(DR.x * math.sin(a), C.y + DR.y * -math.cos(a)) if a > 1.55 else (0, C.y - 0.01) for a in [math.pi * (0.49 + 0.51 * k / 16) for k in range(17)]], seg=40)
    exact(p, 'grains', WHITE)
    rnd = random.Random(1)
    N = 100
    for k in range(N):
        y = 0.97 - 0.93 * (k + 0.5) / N                 # evenly spread (golden angle), each lying flat on the mound
        a = k * 2.39996
        s = math.sqrt(1 - y * y)
        d = Vector((s * math.sin(a), y, s * math.cos(a)))
        c = C + Vector((d.x * DR.x, d.y * DR.y, d.z * DR.z))
        t1 = d.cross(Vector((0.3, 1, 0.2))).normalized()
        t2 = d.cross(t1).normalized()
        w = rnd.uniform(0, math.pi)
        ellip(p, tuple(c), (0.027, 0.064, 0.022), rot=euler_to(t1 * math.cos(w) + t2 * math.sin(w), d), nu=3, nv=6)
    # three fat peas on top
    p.layer('peas', base=0x74cf4a, target_faces=420, voxel=0.008)
    for k, (x, z) in enumerate(((-0.075, 0.05), (0.07, 0.065), (0.0, -0.05))):
        p.blob((x, H + 0.43, z), (0.07, 0.068, 0.07), group='p%d' % k)
    p.layer('skin')
    finish(p, 0.94, 0.82)


MODELS = dict(prop_word_toast=toast, prop_word_jam=jam, prop_word_honey=honey, prop_word_cereal=cereal, prop_word_soup=soup,
              prop_word_pasta=pasta, prop_word_noodles=noodles, prop_word_pizza=pizza, prop_word_sausage=sausage,
              prop_word_chips=chips, prop_word_pancake=pancake, prop_word_cake=cake, prop_word_popcorn=popcorn,
              prop_word_chocolate=chocolate, prop_word_jelly=jelly, prop_word_juice=juice, prop_word_water=water,
              prop_word_ice=ice, prop_word_rice=rice,
              # word-card variants of reused models that did not read at card size (the originals stay as they are)
              prop_word_bread=bread, prop_word_cracker=cracker, prop_word_sandwich=sandwich, prop_word_yogurt=yogurt,
              prop_word_lolly=lolly)
for name, fn in MODELS.items():
    if not ONLY or name in ONLY:
        fn()
