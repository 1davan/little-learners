"""Bird kit: lib.Creature + clean lofted parts (feathers, beaks, toes, claws) for Pip, the birds and the crab.

Metaballs (lib.py) are right for soft bodies, but a feather, a beak or a toe made from them melts into a potato.
Here those parts are LOFTS: a closed, smooth, tidy surface swept along a curve, its own solid, never remeshed.
Solids overlap like cards, so the game's ink outline draws a line round every feather and toe.

    b = Bird('pip', base=YEL)
    b.blob(...)                                         clay, exactly as in lib.py (layer 'skin' or b.layer(...))
    b.loft(pts, w, h, up, bone='wing.L', col=GOLD)      a part, moved rigidly by one bone (or a blend, see below)
    b.build()                                           every layer and loft is joined into ONE skinned mesh

Everything is in GAME space, like lib.py.
"""
import os, sys, math
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
import lib
from mathutils import Vector, Matrix
from lib import Creature, G, hexcol, OUT_DIR

TAU = math.pi * 2
MOUTH = 0xb5383c         # the inside of an open beak


def upper(col):
    """Loft colour for an upper beak: painted `col`, dark on the flat roof of the mouth (seen only when open)."""
    return lambda t, an, p: MOUTH if math.sin(an) < -0.3 and t > 0.05 else col


def lower(col):
    """The same for a lower beak: `col` outside, the mouth's colour on the flat top."""
    return lambda t, an, p: MOUTH if math.sin(an) > 0.3 and t > 0.05 else col


def V(*a):
    return Vector(a[0] if len(a) == 1 else a)


def lerp(a, b, t):
    return a + (b - a) * t


def spline(P, t):
    """Point at t (0..1) on a Catmull-Rom curve through P (Vectors or numbers)."""
    n = len(P) - 1
    x = max(0.0, min(1.0, t)) * n
    i = min(n - 1, int(x))
    u = x - i
    p1, p2 = P[i], P[i + 1]
    p0 = P[i - 1] if i > 0 else p1 * 2 - p2
    p3 = P[i + 2] if i + 2 <= n else p2 * 2 - p1
    return 0.5 * (p1 * 2 + (p2 - p0) * u + (p0 * 2 - p1 * 5 + p2 * 4 - p3) * u * u + (p1 * 3 - p0 - p2 * 3 + p3) * u ** 3)


class Bird(Creature):
    def __init__(self, *a, **k):
        super().__init__(*a, **k)
        self.parts = []
        self.patches = []
        self.seat_face = None     # custom fn that places the code face (default: _snap_eyes)
        self.separate = []        # clay layers that stay meshes of their own (e.g. untinted parts of a tinted creature)

    # ---------- clay with tidy topology ----------
    def wrap(self, center, seg=40, rings=22):
        """Re-surface the current clay layer (any lump you can see all of from `center`) with an even grid, so its
        silhouette is a clean curve instead of the decimated clay's facets. Fewer triangles, smoother look."""
        self.layers[self._cur]['wrap'] = (center, seg, rings)

    def _skin(self):
        L = self.layers[self._cur]
        if 'wrap' not in L:
            return super()._skin()
        keep = (lib.MAX_TRIS, L.get('target_faces'), self.target_faces)
        lib.MAX_TRIS = 10 ** 7; L['target_faces'] = self.target_faces = 10 ** 7      # full detail to project onto
        ob = super()._skin()
        lib.MAX_TRIS, L['target_faces'], self.target_faces = keep
        center, seg, rings = L['wrap']
        o = G(center)
        verts, faces = [], []
        def cast(d):
            # from outside in: the outermost skin along this direction
            far = o + d * 6
            ok, loc, nrm, idx = ob.ray_cast(far, -d)
            if not ok:
                raise RuntimeError('wrap: the clay does not surround the centre')
            return loc
        for i in range(rings + 1):
            ph = math.pi * i / rings
            if i in (0, rings):
                verts.append(cast(G((0, math.cos(ph), 0)))); continue
            for j in range(seg):
                an = TAU * j / seg
                verts.append(cast(G((math.sin(ph) * math.sin(an), math.cos(ph), math.sin(ph) * math.cos(an))).normalized()))
        at = lambda i, j: 0 if i == 0 else len(verts) - 1 if i == rings else 1 + (i - 1) * seg + j % seg
        for i in range(rings):
            for j in range(seg):
                f = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
                faces.append(tuple(dict.fromkeys(f)))
        me = bpy.data.meshes.new(ob.name)
        me.from_pydata([tuple(v) for v in verts], [], faces)
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        for _ in range(2):
            bmesh.ops.smooth_vert(bm, verts=bm.verts[:], factor=0.35, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        for f in bm.faces:
            f.smooth = True
        bm.to_mesh(me); bm.free()
        ob.data = me
        bpy.context.view_layer.update()
        return ob

    # ---------- painted patches ----------
    def patch(self, outline, col, bone, on='skin', dir=(0, 0, -1), lift=0.006, rings=2, seg=26):
        """A flat painted shape (blush, tummy, freckle) laid on the clay of layer `on`, with a perfectly smooth edge however
        coarse the clay is. outline: fn(angle) -> (x, y) around a centre outline(None); it is projected along dir, which
        looks through the x-y plane (use dir=(0, 0, 1) for the back)."""
        self.patches.append(dict(outline=outline, col=col, bone=bone, on=on, dir=dir, lift=lift, rings=rings, seg=seg))

    def spot(self, x, y, rx, ry, col, bone, on='skin', tilt=0, **k):
        ct, st = math.cos(math.radians(tilt)), math.sin(math.radians(tilt))
        def o(a):
            if a is None:
                return (x, y)
            u, v = rx * math.cos(a), ry * math.sin(a)
            return (x + u * ct - v * st, y + u * st + v * ct)
        self.patch(o, col, bone, on, **k)

    def top_spot(self, x, z, rx, rz, col, bone, on='skin', **k):
        """A spot seen from above: centre and radii in the x-z plane, laid down along -y."""
        self.patch(lambda a: (x, z) if a is None else (x + rx * math.cos(a), z + rz * math.sin(a)), col, bone, on, dir=(0, -1, 0), **k)

    def _lay(self, q):
        """Project a patch onto the clay just built (self._skin_obj)."""
        z0 = -3.0 if q['dir'][2] > 0 else 3.0
        cx, cy = q['outline'](None)
        inv = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))
        rings, seg = q['rings'], q['seg']
        pts = [(cx, cy)]
        for i in range(1, rings + 1):
            for j in range(seg):
                x, y = q['outline'](TAU * j / seg)
                pts.append((lerp(cx, x, i / rings), lerp(cy, y, i / rings)))
        verts, last = [], None
        for x, y in pts:
            top = q['dir'][1] < 0
            ok, loc, nrm, idx = self._skin_obj.ray_cast(G((x, 4, y) if top else (x, y, z0)), G(q['dir']))
            hit = inv @ (loc + nrm * q['lift']) if ok else last
            if not ok:
                print('PATCH MISSED', x, y)
            last = hit
            verts.append(hit)
        faces = [(0, 1 + j, 1 + (j + 1) % seg) for j in range(seg)]
        for i in range(rings - 1):
            a = 1 + i * seg
            faces += [(a + j, a + seg + j, a + seg + (j + 1) % seg, a + (j + 1) % seg) for j in range(seg)]
        if q['dir'][2] > 0 or q['dir'][1] < 0:
            faces = [tuple(reversed(f)) for f in faces]
        self.solid(verts, faces, q['bone'], q['col'])
        self.parts[-1]['open'] = True

    # ---------- lofted parts ----------
    def loft(self, pts, w, h, up, bone, col, h2=None, rings=12, seg=14, a=0.5, b=0.35, sharp=1.0, warp=None):
        """A closed tapering part swept along the curve pts.
        w: half width per point (across); h: half thickness on the `up` side; h2: on the other side (default h).
        up: which way the part's top face looks (fixed, made square to the curve).
        a, b: how much of each end is spent on rounding it off (0..1). sharp < 1 makes the tip pointier.
        col: colour, or fn(t, angle, p) -> colour (t is constant along a ring, so stripes across are crisp).
        bone: bone name, or fn(t) -> {bone: weight} for bendy parts.
        warp: fn(p) -> p, applied to every point last (flatten a sole, curl a beak into a smile)."""
        P = [V(p) for p in pts]
        W, H = list(map(float, w)), list(map(float, h))
        H2 = H if h2 is None else list(map(float, h2))
        N0 = V(up).normalized()
        verts, tv = [], []
        def cap(t):
            k = 1.0
            if t < a:
                k *= math.sqrt(max(0, 1 - (1 - t / a) ** 2))
            if t > 1 - b:
                k *= max(0, 1 - ((t - 1 + b) / b) ** 2) ** (0.5 * (2 - sharp) if sharp < 1 else 0.5)
            return k
        ts = [(1 - math.cos(math.pi * i / rings)) / 2 for i in range(rings + 1)]
        ts = [lerp(t, i / rings, 0.12) for i, t in enumerate(ts)]
        fr = []
        for i, t in enumerate(ts):
            p = spline(P, t)
            d = (spline(P, min(1, t + 0.02)) - spline(P, max(0, t - 0.02))).normalized()
            n = (N0 - d * N0.dot(d)).normalized()
            fr.append((p, d.cross(n), n))
        verts.append(fr[0][0]); tv.append(0.0)
        for i in range(1, rings):
            p, s, n = fr[i]; t = ts[i]; k = cap(t)
            ww, hh, hb = spline(W, t) * k, spline(H, t) * k, spline(H2, t) * k
            for j in range(seg):
                an = TAU * j / seg
                c_, s_ = math.cos(an), math.sin(an)
                verts.append(p + s * (ww * c_) + n * ((hh if s_ >= 0 else hb) * s_)); tv.append(t)
        verts.append(fr[-1][0]); tv.append(1.0)
        faces, ft = [], []
        for j in range(seg):
            j2 = (j + 1) % seg
            faces.append((0, 1 + j2, 1 + j)); ft.append((0.0, (j + 0.5) / seg * TAU))
            for i in range(rings - 2):
                q = 1 + i * seg
                faces.append((q + j, q + j2, q + seg + j2, q + seg + j)); ft.append(((ts[i + 1] + ts[i + 2]) / 2, (j + 0.5) / seg * TAU))
            q = 1 + (rings - 2) * seg
            faces.append((q + j, q + j2, len(verts) - 1)); ft.append((1.0, (j + 0.5) / seg * TAU))
        if warp:
            verts = [V(warp(v)) for v in verts]
        self.solid(verts, faces, bone, col, tv=tv, ft=ft)

    def solid(self, verts, faces, bone, col, tv=None, ft=None):
        """Any closed mesh as a part."""
        self.parts.append(dict(verts=verts, faces=faces, bone=bone, col=col, tv=tv or [0] * len(verts), ft=ft or [(0, 0)] * len(faces)))

    def ball(self, pos, size, bone, col, rings=9, seg=16, up=(0, 1, 0), dir=(0, 0, 1)):
        d = V(dir).normalized()
        self.loft([V(pos) - d * size[2], V(pos), V(pos) + d * size[2]], [size[0]] * 3, [size[1]] * 3, up, bone, col, a=0.5, b=0.5, rings=rings, seg=seg)

    def jaw(self, hinge, parent='head'):
        """The 'beak' bone: owns only the lower beak, hinged at the corners of the mouth. It points straight up like the
        head bone, so at rest its rotation is zero and in game rotation.x = +0.1 .. +0.5 opens the beak."""
        self.bone('beak', hinge, (hinge[0], hinge[1] + 0.15, hinge[2]), parent=parent, group='none')

    def toes(self, ankle, foot, bone, col, r=0.06, length=0.24, spread=36, toe_in=0, shin=0.055, back=0.0, web=None, sole=0.006):
        """A shin and a three-toed foot planted on y = 0. ankle: top of the shin, foot: where the toes meet."""
        fx, fz = foot
        flat = lambda p: (p.x, max(sole, p.y), p.z)
        self.loft([ankle, (lerp(ankle[0], fx, 0.6), lerp(ankle[1], r, 0.6), lerp(ankle[2], fz, 0.6)), (fx, r * 0.8, fz + 0.01)],
                  [shin] * 3, [shin] * 3, (0, 0, 1), bone, col, a=0.15, b=0.3, rings=7, seg=10, warp=flat)
        if web:
            # a soft fan between the toes (ducks, gulls)
            a = math.radians(toe_in)
            d = V(math.sin(a), 0, math.cos(a))
            self.loft([V(fx, r * 0.5, fz - 0.05), V(fx, r * 0.5, fz) + d * length * 0.55, V(fx, r * 0.4, fz) + d * length * 1.0],
                      [r, length * 0.62, length * 0.7], [r * 0.6] * 3, (0, 1, 0), bone, web, a=0.3, b=0.2, rings=8, seg=16, warp=flat)
        for k in (-1, 1, 0):
            a = math.radians(k * spread + toe_in)
            d = V(math.sin(a), 0, math.cos(a))
            L = length * (1.0 if k == 0 else 0.9)
            self.loft([V(fx, r * 0.75, fz) - d * (r * 0.6 + back), V(fx, r * 0.85, fz) + d * L * 0.5, V(fx, r * 0.8, fz) + d * L],
                      [r * 0.8, r * 0.86, r], [r * 0.95, r * 0.9, r * 0.98], (0, 1, 0), bone, col, a=0.3, b=0.34, rings=8, seg=12, warp=flat)

    # ---------- building ----------
    def _object(self, parts):
        inv = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))
        me = bpy.data.meshes.new('parts')
        bm = bmesh.new()
        cols, vw = [], []
        for q in parts:
            vs = [bm.verts.new(G(v)) for v in q['verts']]
            fs = [bm.faces.new([vs[i] for i in f]) for f in q['faces']]
            if not q.get('open'):
                bmesh.ops.recalc_face_normals(bm, faces=fs)
            for f, (t, an) in zip(fs, q['ft']):
                c = q['col']
                cols.append(hexcol(c(t, an, inv @ f.calc_center_median()) if callable(c) else c))
            for t in q['tv']:
                vw.append(q['bone'](t) if callable(q['bone']) else {q['bone']: 1.0})
        bm.faces.index_update()
        bm.to_mesh(me); bm.free()
        at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        for poly, c in zip(me.polygons, cols):
            poly.use_smooth = True
            for li in poly.loop_indices:
                at.data[li].color = c
        me.color_attributes.active_color = at
        ob = bpy.data.objects.new('parts', me)
        bpy.context.scene.collection.objects.link(ob)
        gr = {}
        for i, ws in enumerate(vw):
            for bn, w in ws.items():
                if w > 0.01:
                    if bn not in gr:
                        gr[bn] = ob.vertex_groups.new(name=bn)
                    gr[bn].add([i], w, 'REPLACE')
        return ob

    def _snap_eyes(self):
        """Seat the code face so both eyes lie on the skin where they really are (not where the nose is)."""
        f = self.face_info
        o = f['opts']
        R = f['radius']
        x, y = o.get('eyeX', 0.36) * R, o.get('eyeY', 0.12) * R
        hit = self.surface(f['center'][0] + x, f['center'][1] + y)
        f['center'] = (f['center'][0], f['center'][1], hit.z - math.sqrt(R * R - x * x - y * y) - o.pop('sink', 0.0))
        o['snap'] = False

    def build(self, out=None, snap_eyes=True):
        """lib's build, then every layer and every loft is joined into the one skin (one mesh, one outline)."""
        self._cur = 'skin'
        objs = []
        ao = None
        self._default_neck()
        neck = self.neck
        for name in self.layers:
            self._cur = name
            m = self._skin()
            self._skin_obj = m
            self._paint(m)
            if ao is None:
                ao = self._armature(m)
            self._weights(m, ao)
            for q in self.patches:
                if q['on'] == name:
                    self._lay(q)
            objs.append(m)
        skin = objs[0]
        # where the eyes sit is read off the clay head, before beaks and crests are in the way
        self._cur = 'skin'
        if self.parts:
            objs.append(self._object(self.parts))
        bpy.ops.object.select_all(action='DESELECT')
        apart = [o for o, n in zip(objs, self.layers) if n in self.separate]
        for o in objs:
            if o not in apart:
                o.select_set(True)
        bpy.context.view_layer.objects.active = skin
        if len(objs) - len(apart) > 1:
            bpy.ops.object.join()
        for p in skin.data.polygons:
            p.material_index = 0
        while len(skin.data.materials) > 1:
            skin.data.materials.pop(index=len(skin.data.materials) - 1)
        bpy.context.view_layer.update()
        self._skin_obj = skin
        if self.face_info and snap_eyes:
            (self.seat_face or self._snap_eyes)()
        self._empties(ao)
        ao['kind'] = self.kind
        ao['layers'] = ','.join(o.name for o in apart)
        for k, v in self.extras.items():
            ao[k] = v
        path = out or os.path.join(OUT_DIR, self.kind + '.glb')
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=False, export_extras=True, export_yup=True,
                                  export_apply=False, export_animations=False, export_skins=True, export_morph=False,
                                  export_attributes=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT')
        print('WROTE', path, 'tris', sum(len(p.vertices) - 2 for p in skin.data.polygons), 'KB', os.path.getsize(path) // 1024)
        return path
