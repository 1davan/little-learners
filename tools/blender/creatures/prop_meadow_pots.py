"""Colour tubes containers (TINTABLE, argMode 'tint': the game multiplies the white/grey paint by the container's colour).
  prop_m_ctube   - L1 barrel buddy: bellied stave body (radius 0.95..1.07), hoops, rolled rim (top at y 3.165), cream
                 scalloped collar and rope handles (layer 'trim'), two feet. Face goes on the front at y ~2.1 (code face).
  prop_m_cbasket - L2 woven basket: top radius 1.25, bottom 1.0, rim at y 1.55, two side handles, floor at 0.17.
Both hollow (open top, darker inside)."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from kit import Prop, rounded

# ---------- crisp hard-surface helpers ----------
# RawProp: a layer marked raw() is joined exactly as modelled (no voxel remesh), so analytic lathes, rings and stickers
# keep perfectly clean edges. pillow() builds a sticker / panel from a 2D outline: a flat top, a small rounded lip and an
# UNDERCUT side wall (it leans back under the top), so the game's inverted-hull ink draws a closed line all round it
# whenever it is seen within ~40 deg of head-on (a plain upright wall only inks the edges that face away).
import bpy, bmesh
from mathutils import Vector, Matrix


class RawProp(Prop):
    def raw(self, hard=False):
        self.layers[self._cur]['raw'] = True
        self.layers[self._cur]['hard'] = hard
        return self

    def _metaballs(self):
        objs = super()._metaballs()
        if self.layers[self._cur].get('hard'):
            for ob in objs:
                for md in getattr(ob, 'modifiers', []):
                    if md.type == 'BEVEL':
                        md.limit_method = 'ANGLE'
                        md.harden_normals = True
        return objs

    def _paint(self, skin):
        """facepaint layers: every face takes the colour at its centre, with no border cutting - for patterns that are
        laid out along the mesh's own grid lines (lathe columns / rows), so borders are exact and cost no triangles"""
        L = self.layers[self._cur]
        if not L.get('facepaint'):
            return super()._paint(skin)
        me = skin.data
        for old in list(me.color_attributes):
            me.color_attributes.remove(old)
        attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        inv = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))
        for poly in me.polygons:
            gp, gn = inv @ poly.center, inv @ poly.normal
            c = self.base
            for kind, fn, col in self.paints:
                if kind == 'fn' and fn(gp, gn):
                    c = col
            for li in poly.loop_indices:
                attr.data[li].color = c
        me.color_attributes.active_color = attr
        me.materials.append(bpy.data.materials.new(self.kind + '_skin'))

    def _skin(self):
        L = self.layers[self._cur]
        if not L.get('raw'):
            return super()._skin()
        objs = self._metaballs()
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        meshes = []
        for ob in objs:
            me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
            mo = bpy.data.objects.new(ob.name + '_mesh', me)
            bpy.context.scene.collection.objects.link(mo)
            meshes.append(mo)
        for ob in objs:
            bpy.data.objects.remove(ob)
        bpy.ops.object.select_all(action='DESELECT')
        for m in meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        if len(meshes) > 1:
            bpy.ops.object.join()
        skin = bpy.context.view_layer.objects.active
        skin.name = skin.data.name = self.kind if self._cur == 'skin' else self._cur
        if not L.get('hard'):
            bm = bmesh.new()
            bm.from_mesh(skin.data)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
            outward(bm)
            bm.to_mesh(skin.data)
            bm.free()
        for f in skin.data.polygons:
            f.use_smooth = True
        skin.data.update()
        return skin


def outward(bm):
    """make every closed island face outward (signed volume > 0); bmesh's recalc guesses wrong on thin undercut stickers"""
    bm.faces.ensure_lookup_table()
    done = [False] * len(bm.faces)
    for f0 in bm.faces:
        if done[f0.index]:
            continue
        isl, stack = [], [f0]
        done[f0.index] = True
        while stack:
            f = stack.pop()
            isl.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if not done[g.index]:
                        done[g.index] = True
                        stack.append(g)
        c = sum((v.co for f in isl for v in f.verts), Vector()) / sum(len(f.verts) for f in isl)
        vol = 0.0
        for f in isl:
            a = f.verts[0].co - c
            for i in range(1, len(f.verts) - 1):
                vol += a.dot((f.verts[i].co - c).cross(f.verts[i + 1].co - c))
        if vol < 0:
            bmesh.ops.reverse_faces(bm, faces=isl)

TAU = math.tau
ONLY = [s for s in os.environ.get('ONLY', '').split(',') if s]
WHITE, RIMG, INSIDE = 0xffffff, 0xd4d4d4, 0x6e6e6e


def ctube():
    """a barrel buddy: a softly bellied body of rounded staves held by two hoops (a deeper tone of its colour), a fat rolled
    rim over a cream scalloped collar, two little feet and a cream rope handle on each side. The game puts the face on the
    front stave at y ~2.1. Everything tintable is white/grey paint; layer 'trim' stays cream."""
    H, NST, PER = 3.06, 12, 4
    SEG = NST * PER
    CREAM, CREAM_D = 0xfff3dc, 0xe9cfa2
    p = RawProp('prop_m_ctube', base=0xf0f0f0).raw()
    p.layers['skin']['facepaint'] = True
    belly = lambda y: 0.95 + 0.115 * math.sin(math.pi * min(1.0, max(0.0, (y - 0.3) / 2.5))) ** 1.2
    HOOPS = [(0.44, 0.64), (1.30, 1.50)]
    # outside profile, bottom to top: (r, y, how deep the stave grooves are here)
    prof = [(0.0, 0.0, 0), (0.90, 0.0, 0), (0.98, 0.05, 0), (1.0, 0.16, 0), (0.965, 0.27, 1), (belly(0.40), 0.40, 1)]
    for k, (a, b) in enumerate(HOOPS):
        if k == 1:
            prof += [(belly(y), y, 1) for y in (0.68, 0.97, 1.26)]
        prof += [(belly(a) + 0.045, a, 0), (belly((a + b) / 2) + 0.075, (a + b) / 2, 0), (belly(b) + 0.045, b, 0)]
    prof += [(belly(y), y, 1) for y in (1.54, 1.93, 2.32, 2.72)] + [(0.945, 2.88, 0)]
    prof += [(0.965 + 0.125 * math.sin(math.radians(a)), 3.04 - 0.125 * math.cos(math.radians(a)), 0) for a in range(20, 261, 40)]   # the rolled rim
    prof += [(0.86, 2.0, 0), (0.0, 2.0, 0)]                 # (a raised floor: the game's own floor disc lies at 2.2)
    def stave(phi):                       # 0 in the groove, 1 across the rounded face of a stave (one stave faces front)
        u = abs(((phi / TAU * NST + 0.5) % 1.0) - 0.5) * 2
        return 1 - u ** 4
    verts, faces = [], []
    for i in range(SEG):
        phi = TAU * (i // PER + (-0.43, -0.2, 0.2, 0.43)[i % PER]) / NST     # each groove is its own narrow strip between two staves
        for r, y, g in prof:
            rr = r - 0.08 * g * (1 - stave(phi)) if r else 0
            verts.append((rr * math.sin(phi), y, rr * math.cos(phi)))
    n = len(prof)
    for i in range(SEG):
        j = (i + 1) % SEG
        for k in range(n - 1):
            q = [i * n + k, j * n + k, j * n + k + 1, i * n + k + 1]
            if prof[k][0] == 0:
                q = [i * n + k, j * n + k + 1, i * n + k + 1]
            elif prof[k + 1][0] == 0:
                q = [i * n + k, j * n + k, i * n + k + 1]
            faces.append(tuple(q))
    p.mesh(verts, faces)
    hyp = lambda q: math.hypot(q.x, q.z)
    inside = lambda q, nn: hyp(q) < 0.9 and 1.9 < q.y < 3.12
    p.paint_fn(lambda q, nn: 0.3 < q.y < 2.86 and hyp(q) > 0.9 and stave(math.atan2(q.x, q.z)) < 0.62, 0xd6d6d6)      # the grooves
    p.paint_fn(lambda q, nn: any(a - 0.05 < q.y < b + 0.05 for a, b in HOOPS) and hyp(q) > 0.9, 0xc2c2c2)                # hoops
    p.paint_fn(lambda q, nn: q.y < 0.3 and not inside(q, nn), 0xc2c2c2)
    p.paint_fn(lambda q, nn: q.y > 2.88 and not inside(q, nn), WHITE)
    p.paint_fn(inside, INSIDE)
    # two little feet
    for s in (-1, 1):
        fv, ff = [], []
        A, B = 10, 5
        for i in range(B + 1):
            t = math.pi / 2 * i / B * 1.0
            for j in range(A):
                a = TAU * j / A
                fv.append((s * 0.4 + 0.27 * math.cos(t) ** 0.8 * math.cos(a), 0.23 * math.sin(t), 0.98 + 0.33 * math.cos(t) ** 0.8 * math.sin(a)))
        for i in range(B):
            for j in range(A):
                j2 = (j + 1) % A
                ff.append((i * A + j, i * A + j2, (i + 1) * A + j2, (i + 1) * A + j))
        ff.append(tuple(range(A)))
        p.mesh(fv, ff)
    p.paint_fn(lambda q, nn: q.z > 1.02 and q.y < 0.24, 0xffffff)

    # cream trim: a scalloped collar under the rim, a rope handle on each side with its two knots
    p.layer('trim', base=CREAM).raw()
    N, sub = NST, 6
    cv, cf = [], []
    M = N * sub
    ys = []
    for i in range(M):
        phi = TAU * i / M
        u = ((phi / TAU * N + 0.5) % 1.0) * 2 - 1            # one scallop per stave
        low = 2.80 - 0.13 * math.sqrt(max(0.0, 1 - u * u))
        for y, d in ((2.925, 0.0), (2.925, 0.045), (low + 0.03, 0.055), (low, 0.03), (low + 0.005, -0.03)):
            r = belly(min(y, 2.72)) + d
            cv.append((r * math.sin(phi), y, r * math.cos(phi)))
    for i in range(M):
        j = (i + 1) % M
        for k in range(5):
            k2 = (k + 1) % 5
            cf.append((i * 5 + k, j * 5 + k, j * 5 + k2, i * 5 + k2))
    p.mesh(cv, cf)
    for s in (-1, 1):
        w = belly(2.1)
        path = [(s * (w - 0.04), 2.28, -0.02), (s * (w + 0.10), 2.33, 0.0), (s * (w + 0.22), 2.20, 0.02), (s * (w + 0.25), 1.97, 0.03), (s * (w + 0.17), 1.77, 0.02), (s * (w + 0.0), 1.74, 0.0)]
        p.tube([tuple(q) for q in rounded(path, 0.12, n=2)], 0.062, rseg=8)
    p.layer('skin')
    p.bone('body', (0, 0, 0), (0, H, 0))
    p.extras.update(argMode='tint', argDefault=0xff5a5a, outline=0.03)
    p.build()


def cbasket():
    """chunky woven basket: a smooth tapered wall whose soft rows carry a printed over-under weave (no deep grooves, so
    the ink stays on the silhouette), a twisted rope rim, a tucked-under foot and two rope side handles."""
    R, RB, H, T = 1.25, 1.0, 1.5, 0.09
    p = RawProp('prop_m_cbasket', base=WHITE).raw()
    p.layers['skin']['facepaint'] = True     # the weave follows the lathe grid exactly
    r_at = lambda y: RB + (R - RB) * y / H
    rows, y0, y1 = 6, 0.1, H - 0.1
    lam = (y1 - y0) / rows
    A = 0.022
    out_r = lambda y: r_at(y) + 0.05 + A * math.cos(TAU * (y - y0) / lam - math.pi) if y0 <= y <= y1 else r_at(y) + 0.05 - A
    prof = [(0, 0), (RB - 0.12, 0), (RB - 0.04, 0.012), (RB + 0.012, 0.05)]
    for k in range(rows):
        for t in (0.0, 0.25, 0.5, 0.75):
            y = y0 + (k + t) * lam
            prof.append((out_r(y), y))
    prof += [(out_r(y1), y1), (R + 0.02, H - 0.05), (R - 0.02, H - 0.01), (R - T - 0.05, H - 0.02), (R - T - 0.065, H - 0.06), (R - T - 0.08, H - 0.12),
             (RB - T * 0.8 - 0.04, 0.24), (RB - T * 0.8 - 0.1, 0.17), (0, 0.17)]
    SEG, ST = 72, 24
    p.lathe(prof, seg=SEG)
    # fat twisted rope rim: a torus whose grid itself spirals, so the two-tone strands follow its faces exactly
    RR, rr, TW, RS = R - T * 0.4, 0.125, 6, 8
    verts, faces = [], []
    for i in range(SEG):
        phi = TAU * i / SEG
        for j in range(RS):
            psi = TAU * j / RS + TW * phi
            rad = RR + rr * math.cos(psi)
            verts.append((rad * math.sin(phi), H + 0.01 + rr * math.sin(psi), rad * math.cos(phi)))
    for i in range(SEG):
        for j in range(RS):
            i2, j2 = (i + 1) % SEG, (j + 1) % RS
            faces.append((i * RS + j, i2 * RS + j, i2 * RS + j2, i * RS + j2))
    p.mesh(verts, faces)
    # rope side handles
    for s in (-1, 1):
        rh = r_at(H - 0.3) + 0.0
        arc = [(s * (rh - 0.06), H - 0.32, -0.34)]
        arc += [(s * (rh + 0.12 * math.sin(math.radians(a))), H - 0.32 + 0.32 * math.sin(math.radians(a)), -0.34 * math.cos(math.radians(a))) for a in range(15, 166, 15)]
        arc += [(s * (rh - 0.06), H - 0.32, 0.34)]
        p.tube(arc, 0.075, rseg=8)

    def ang(q):
        return math.atan2(q.x, q.z) % TAU
    inside = lambda q, n: q.y > 0.15 and q.y < H - 0.06 and math.hypot(q.x, q.z) < r_at(q.y) - 0.04
    # over-under weave: each row is a run of stitches, alternate stitches a shade darker, offset row to row
    def weave(q, n):
        if inside(q, n) or q.y < y0 or q.y > y1 or abs(q.x) > R + 0.1:
            return False
        k = int((q.y - y0) / lam)
        st = int(ang(q) / TAU * ST) % ST
        return (st + k) % 2 == 1
    p.paint_fn(weave, 0xdedede)
    p.paint_fn(lambda q, n: not inside(q, n) and q.y < 0.07, 0xd2d2d2)
    p.paint_fn(inside, INSIDE)
    p.paint_fn(lambda q, n: q.y < 0.2 and n.y > 0.7 and q.y > 0.12, INSIDE)
    # the rope rim and handles: twisted strands (diagonal light / dark stripes)
    def rope(q, n):
        c = Vector((math.sin(ang(q)) * (R - T * 0.4), H + 0.01, math.cos(ang(q)) * (R - T * 0.4)))
        d = q - c
        if d.length > 0.14:
            return False
        psi = math.atan2(d.y, Vector((d.x, 0, d.z)).dot(Vector((math.sin(ang(q)), 0, math.cos(ang(q))))))
        return int(((psi - TW * ang(q)) / TAU) % 1 * RS) % 2 == 0
    p.paint_fn(rope, 0xdadada)
    p.paint_fn(lambda q, n: abs(q.x) > R + 0.02 and q.y > H - 0.4, 0xe6e6e6)
    p.bone('body', (0, 0, 0), (0, H, 0))
    p.extras.update(argMode='tint', argDefault=0xff5a5a, outline=0.03)
    p.build()


MODELS = dict(prop_m_ctube=ctube, prop_m_cbasket=cbasket)
for name, fn in MODELS.items():
    if not ONLY or name in ONLY:
        fn()
