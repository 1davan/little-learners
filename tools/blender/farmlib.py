"""
Farm cast helpers on top of lib.Creature (cow, pig, sheep, horse, elephant).

Creature sculpts with soft metaballs, which melt horns, hooves and ears into lumps. Farm adds designed parts that keep
their shape, in the same groups / layers / paint / rig system:

    c.sweep(group, pts, w, t, side)   a tube or leaf along a smooth curve: ears, horns, locks of mane, arms, trunks
    c.ball(group, pos, size)          a clean ellipsoid that creases against its neighbours (fleece puffs)
    c.loop(group, pts, w, t)          a closed band (collars)
    c.hoof(group, top, foot, w, d)    a cloven or round hoof, flat on the ground
    c.dents.append((centre, half-size, push))   press or pull the finished skin (nostrils)
    c.fine.append((centre, half-size))          finer mesh there, for small crisp paint
    c.rigid[layer] = bone             the whole layer follows one bone
    c.lazy[layer] = fn                fn() adds the layer's parts at build time, so it can ray-cast the finished body
    c.ao = {layer: strength}          soft painted shade in the creases
    c.face(..., fit=True)             eyes set into the head, mouth set on the muzzle, however far it sticks out
"""
import math
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import lib
from lib import Creature, G

lib.MAX_TRIS = 15000            # every script sets target_faces itself; this only lifts the cap on a layer (a third)
INV = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))      # blender -> game


def _cr(P, i, t):
    a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
    return 0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)


class Farm(Creature):
    def __init__(self, *a, **k):
        super().__init__(*a, **k)
        self.rigid, self.lazy, self.ao = {}, {}, {}
        self.fine, self.dents = [], []
        self.parts, self.puffs, self._trees = {}, {}, {}

    def trim(self, base, target_faces=3400, name='trim', smooth=5, soften=8):
        """the layer of small separate parts (hooves, horns, hair), each following its own bone"""
        self.layer(name, base=base, voxel=0.0095, target_faces=target_faces)
        self.layers[name].update(preserve=False, smooth=smooth, soften=soften)
        return self

    # ---------------- designed parts ----------------
    def _part(self, group, verts, faces):
        self.groups.setdefault(group, [])
        self.parts.setdefault(self._cur, []).append((group, verts, faces))

    def _rings(self, group, rings, p0=None, p1=None, closed=False):
        """rings of equal length -> a closed mesh; p0 / p1 are the pole points of the two ends"""
        n, V, F = len(rings[0]), [], []
        for r in rings:
            V += r
        m = len(rings)
        for i in range(m if closed else m - 1):
            a, b = i * n, ((i + 1) % m) * n
            F += [(a + j, a + (j + 1) % n, b + (j + 1) % n, b + j) for j in range(n)]
        if not closed:
            for p, base in ((p0, 0), (p1, (m - 1) * n)):
                V.append(p)
                F += [(base + j, base + (j + 1) % n, len(V) - 1) if base else (base + (j + 1) % n, base + j, len(V) - 1) for j in range(n)]
        self._part(group, V, F)

    def sweep(self, group, pts, w, t=None, side=(1, 0, 0), front=(0, 0, 1), cup=0.0, sq=2.0, per=6, n=20, cap=(1, 1), shape=None):
        """A shape along a smooth curve. w / t: half-width (along `side`) and half-thickness per point. cup curls the two
        edges toward `front` (ears). cap: how round each end is (1 = half ball, 0 = flat). shape(angle, u): radius factor."""
        P = [Vector(p) for p in pts]
        k = len(P)
        lst = lambda v: list(v) if isinstance(v, (list, tuple)) else [v] * k
        w = lst(w); t = w if t is None else lst(t); cup = lst(cup)
        side, front = Vector(side), Vector(front)
        C, W, H, U = [], [], [], []
        for i in range(k - 1):
            for q in range(per + (i == k - 2)):
                f = q / per
                C.append(_cr(P, i, f)); W.append(max(0.004, _cr(w, i, f))); H.append(max(0.004, _cr(t, i, f))); U.append(_cr(cup, i, f))
        m = len(C)
        def frame(i):
            T = (C[min(m - 1, i + 1)] - C[max(0, i - 1)]).normalized()
            S = side - T * side.dot(T)
            S = S.normalized() if S.length > 0.05 else T.cross(Vector((0.3, 0.2, 1))).normalized()
            return T, S, S.cross(T).normalized() * sgn
        sgn = 1            # one sign for the whole curve (a tip that folds over keeps its inner side inside)
        sgn = -1 if sum(frame(i)[2].dot(front) for i in range(m // 2 + 1)) < 0 else 1
        def ring(c, S, N, a, b, cu, u):
            out = []
            for j in range(n):
                th = 2 * math.pi * j / n
                x, y = math.cos(th), math.sin(th)
                e = 2 / sq
                r = shape(th, u) if shape else 1
                x = math.copysign(abs(x) ** e, x) * r; y = math.copysign(abs(y) ** e, y) * r
                out.append(c + S * (a * x) + N * (b * y + cu * x * x))
            return out
        rings = [ring(C[i], *frame(i)[1:], W[i], H[i], U[i], i / (m - 1)) for i in range(m)]
        caps = []
        for i, sgn, cp in ((0, -1, cap[0]), (m - 1, 1, cap[1])):
            T, S, N = frame(i)
            L = min(W[i], H[i]) * cp
            extra = [ring(C[i] + T * (sgn * L * u), S, N, W[i] * math.sqrt(1 - u * u), H[i] * math.sqrt(1 - u * u), U[i] * (1 - u * u), i / (m - 1))
                     for u in (0.35, 0.65, 0.88)] if cp > 0 else []
            caps.append((extra, C[i] + T * (sgn * L)))
        self._rings(group, caps[0][0][::-1] + rings + caps[1][0], caps[0][1], caps[1][1])

    def ball(self, group, pos, size, rot=None):
        s = Vector(size) if isinstance(size, (tuple, list)) else Vector((size,) * 3)
        M = rot or Matrix.Identity(3)
        rings = []
        for i in range(1, 12):
            a = math.pi * i / 12
            rings.append([Vector(pos) + M @ Vector((math.sin(a) * math.cos(b) * s.x, -math.cos(a) * s.y, math.sin(a) * math.sin(b) * s.z))
                          for b in (2 * math.pi * j / 18 for j in range(18))])
        self._rings(group, rings, Vector(pos) - M @ Vector((0, s.y, 0)), Vector(pos) + M @ Vector((0, s.y, 0)))

    def puff(self, group, pos, r):
        """a ball of wool; where two puffs meet, _shade paints a soft tuck"""
        self.ball(group, pos, (r, r * 0.96, r))
        self.puffs.setdefault(self._cur, []).append((pos, r))

    def loop(self, group, pts, w, t, n=14):
        """closed band; w = half-height (along y), t = half-thickness"""
        P = [Vector(p) for p in pts]
        c = sum(P, Vector()) / len(P)
        rings = []
        for i, p in enumerate(P):
            o = (p - c); o.y = 0; o.normalize()
            rings.append([p + o * (t * math.cos(a)) + Vector((0, w * math.sin(a), 0)) for a in (2 * math.pi * j / n for j in range(n))])
        self._rings(group, rings, closed=True)

    def hoof(self, group, top, foot, w, d=None, flare=1.18, cleft=0.34, cap=0.0, front=(0, 0, 1)):
        """A hoof from `top` (where the leg goes in) to `foot` (its sole). A soft cuff, a flare toward the ground and, for
        cloven feet, a cleft down the front. cap 0 = a flat sole."""
        d = d or w
        a, b = Vector(top), Vector(foot)
        at = lambda f: a.lerp(b, f)
        def shape(th, u):
            k = math.exp(-((math.atan2(math.sin(th - math.pi / 2), math.cos(th - math.pi / 2))) / 0.2) ** 2)
            return 1 - cleft * k * min(1, max(0, u * 1.6 - 0.25))
        self.sweep(group, [at(0), at(0.12), at(0.3), at(0.7), at(0.95), at(1)], [w * f for f in (0.86, 1.02, 1.0, 1.12, flare, flare * 0.97)],
                   [d * f for f in (0.86, 1.02, 1.0, 1.12, flare, flare * 0.97)], front=front, cap=(0.3, cap), n=44, per=4, shape=shape if cleft else None)

    # ---------------- build hooks ----------------
    def _metaballs(self):
        """metaballs and designed parts, as plain meshes; keeps a search tree of each group so colour and weights follow
        exactly the surface a group made"""
        L = self.layers[self._cur]
        keep = L['groups']
        L['groups'] = {g: e for g, e in keep.items() if e}
        objs = super()._metaballs() if L['groups'] else []
        L['groups'] = keep
        bpy.context.view_layer.update()
        out, src = [], []
        def add(g, me):
            ob = bpy.data.objects.new(g + '_src', me)
            bpy.context.scene.collection.objects.link(ob)
            out.append(ob)
            V, F = [v.co.copy() for v in me.vertices], [p.vertices[:] for p in me.polygons]
            src.append((g, V, F, BVHTree.FromPolygons(V, F)))
        dg = bpy.context.evaluated_depsgraph_get()
        made = [(g, bpy.data.meshes.new_from_object(ob.evaluated_get(dg))) for g, ob in zip(L['groups'] and [g for g, e in keep.items() if e], objs)]
        for ob in objs:
            bpy.data.objects.remove(ob)
        for g, me in made:
            add(g, me)
        for g, V, F in self.parts.get(self._cur, []):
            me = bpy.data.meshes.new(g)
            me.from_pydata([G(v) for v in V], [], F)
            bm = bmesh.new(); bm.from_mesh(me)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            bm.to_mesh(me); bm.free()
            add(g, me)
        ray = Vector((0.31, 0.52, 0.79)).normalized()
        def inside(tr, v):
            n, o = 0, v.copy()
            while n < 40:
                loc = tr.ray_cast(o, ray)[0]
                if loc is None:
                    break
                n += 1
                o = loc + ray * 1e-4
            return n % 2 == 1 and tr.find_nearest(v)[3] > 0.006
        # only the visible surface of a part counts: drop what is buried inside another group (a wrist inside its hoof)
        self._trees, self._own = {}, {}
        for g, V, F, _ in src:
            hid = [False] * len(V)
            for h, _, _, tr in src:
                if h == g:
                    continue
                for i, v in enumerate(V):
                    hid[i] = hid[i] or inside(tr, v)
            keepf = [f for f in F if not all(hid[i] for i in f)]
            if keepf:
                self._trees.setdefault(g, []).append(BVHTree.FromPolygons(V, keepf))
        return out

    def owner(self, p):
        key = (round(p[0], 4), round(p[1], 4), round(p[2], 4))
        if key not in self._own:
            q, best, bn = G(p), 1e9, None
            for g, ts in self._trees.items():
                for tr in ts:
                    r = tr.find_nearest(q, best)
                    if r[0] is not None and r[3] < best:
                        best, bn = r[3], g
            self._own[key] = bn
        return self._own[key]

    def owner_index(self, gp, gnames):          # (lib._weights asks this)
        return np.array([gnames.index(self.owner(p)) for p in gp], dtype=np.int64)

    def _skin(self):
        fn = self.lazy.pop(self._cur, None)
        if fn:
            keep, self._skin_obj = self._skin_obj, self.body_skin     # ray-cast the body, not the last layer
            fn()
            self._skin_obj = keep
        sk = super()._skin()
        if self._cur == 'skin':
            self.body_skin = sk
        return sk

    def hit(self, o, d):
        """(point, normal) in game space where a ray meets the finished body"""
        ok, loc, nrm, _ = self.body_skin.ray_cast(G(o), G(d).normalized())
        return (INV @ loc, INV @ nrm) if ok else (None, None)

    def _paint(self, skin):
        me = skin.data
        if self._cur == 'skin' and self.fine:
            def inside(v):
                g = INV @ v.co
                return any(((g.x - c[0]) / s[0]) ** 2 + ((g.y - c[1]) / s[1]) ** 2 + ((g.z - c[2]) / s[2]) ** 2 < 1 for c, s in self.fine)
            bm = bmesh.new()
            bm.from_mesh(me)
            for _ in range(2):
                es = [e for e in bm.edges if (inside(e.verts[0]) or inside(e.verts[1])) and e.calc_length() > 0.022]
                bmesh.ops.subdivide_edges(bm, edges=es, cuts=1, use_grid_fill=True, smooth=1.0)
                bmesh.ops.triangulate(bm, faces=bm.faces[:])
            bm.to_mesh(me)
            bm.free()
        if self._cur == 'skin' and self.face_info and self.face_info['opts'].get('fit'):
            f, o = self.face_info, self.face_info['opts']        # level the skin under each eye, so the eye lies flat on it
            R, (cx, cy, _) = f['radius'], f['center']
            er = 0.14 * R * o.get('eyeSize', 1)
            for sx in (-1, 1):
                x, y = cx + sx * o.get('eyeX', 0.36) * R, cy + o.get('eyeY', 0.12) * R
                z = self.surface(x, y).z
                for v in me.vertices:
                    g = INV @ v.co
                    q = math.hypot(g.x - x, g.y - y) / er
                    if q < 2.1 and abs(g.z - z) < 0.2:
                        k = min(1, max(0, (2.1 - q) / 1.2))
                        v.co += G((0, 0, (z - 0.004 - g.z) * 0.85 * k * k * (3 - 2 * k)))
            me.update()
        if self._cur == 'skin' and self.dents:
            for v in me.vertices:
                g = INV @ v.co
                for c, s, push in self.dents:
                    q = math.sqrt(sum(((g[i] - c[i]) / s[i]) ** 2 for i in range(3)))
                    if q < 1:
                        v.co += G(Vector(push) * (1 - q * q) ** 2)
        me.update()
        super()._paint(skin)
        self._shade(skin, self.ao.get(self._cur, 0.0))
        self._soft_normals(me, self.layers[self._cur].get('soften', 8))

    def _shade(self, skin, amt):
        """soft painted shade where the shape folds in: under a chin, inside an ear, between puffs of wool"""
        if not amt:
            return
        me = skin.data
        def tree(o):
            return BVHTree.FromPolygons([v.co[:] for v in o.data.vertices], [p.vertices[:] for p in o.data.polygons])
        trees = [tree(skin)] + ([tree(self.body_skin)] if skin is not self.body_skin else [])
        dirs, ga = [], math.pi * (3 - math.sqrt(5))
        for i in range(28):
            y = 1 - (i + 0.5) / 28
            r = math.sqrt(1 - y * y)
            dirs.append((math.cos(i * ga) * r, math.sin(i * ga) * r, y))
        occ = np.zeros(len(me.vertices))
        reach = 0.42
        for v in me.vertices:
            z = v.normal
            x = z.orthogonal().normalized(); y = z.cross(x)
            tot = 0.0
            for d in dirs:
                dv = x * d[0] + y * d[1] + z * d[2]
                near = min((r[3] for r in (tr.ray_cast(v.co + z * 0.012, dv, reach) for tr in trees) if r[0] is not None), default=reach)
                tot += (1 - near / reach) * d[2]
            occ[v.index] = tot
        occ = np.clip(occ / sum(d[2] for d in dirs) * 1.7, 0, 1)
        E = len(me.edges)
        ed = np.empty(E * 2, dtype=np.int64); me.edges.foreach_get('vertices', ed); ed = ed.reshape(E, 2)
        deg = np.maximum(np.bincount(ed.ravel(), minlength=len(occ)), 1)
        for _ in range(3):
            acc = np.bincount(ed[:, 0], occ[ed[:, 1]], len(occ)) + np.bincount(ed[:, 1], occ[ed[:, 0]], len(occ))
            occ = 0.5 * occ + 0.5 * acc / deg
        attr = me.color_attributes.active_color
        col = attr.data
        if attr.domain == 'CORNER':
            vi = np.empty(len(me.loops), dtype=np.int64); me.loops.foreach_get('vertex_index', vi)
        else:
            vi = np.arange(len(me.vertices))
        c = np.empty(len(vi) * 4); col.foreach_get('color', c); c = c.reshape(-1, 4)
        o = (occ[vi] * amt)[:, None]
        c[:, :3] *= 1 - o * np.array([0.8, 1.08, 1.0])       # warm shade: red falls least
        if self.puffs.get(self._cur):
            gp = np.array([(INV @ v.co)[:] for v in me.vertices])
            d = np.sort(np.stack([np.linalg.norm(gp - np.array(q), axis=1) - r for q, r in self.puffs[self._cur]], 1), axis=1)
            t = np.clip(1 - (d[:, 1] - d[:, 0]) / 0.085, 0, 1)
            c[:, :3] *= 1 - (t * t * (3 - 2 * t))[vi][:, None] * np.array([0.13, 0.24, 0.30])
        col.foreach_set('color', c.ravel())

    def _soft_normals(self, me, iters):
        """Diffuse the normals over the surface. The game's ink outline pushes back faces out along the normals, so where a
        crease turns the normal faster than the line is thick the hull folds inside out and shows as ink specks; softened
        normals keep it one clean shell. At the ground the normals are laid flat, so a foot's line runs to the floor."""
        V, E = len(me.vertices), len(me.edges)
        N = np.empty(V * 3); me.vertices.foreach_get('normal', N); N = N.reshape(V, 3)
        co = np.empty(V * 3); me.vertices.foreach_get('co', co); co = co.reshape(V, 3)
        ed = np.empty(E * 2, dtype=np.int64); me.edges.foreach_get('vertices', ed); ed = ed.reshape(E, 2)
        deg = np.maximum(np.bincount(ed.ravel(), minlength=V).astype(float), 1)[:, None]
        for _ in range(iters):
            acc = np.zeros_like(N)
            np.add.at(acc, ed[:, 0], N[ed[:, 1]])
            np.add.at(acc, ed[:, 1], N[ed[:, 0]])
            N = N + 0.5 * (acc / deg - N)
            N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
        low = (co[:, 2] < 0.05) & (np.hypot(N[:, 0], N[:, 1]) > 0.35)
        N[low, 2] = np.maximum(N[low, 2], 0)
        N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
        me.normals_split_custom_set_from_vertices([tuple(n) for n in N])

    def _weights(self, skin, ao, smooth_iters=None):
        b = self.rigid.get(self._cur)
        if b:
            skin.vertex_groups.new(name=b).add(list(range(len(skin.data.vertices))), 1.0, 'REPLACE')
            skin.modifiers.new('rig', 'ARMATURE').object = ao
            skin.parent = ao
            return
        super()._weights(skin, ao, smooth_iters)

    # ---------------- limbs shared by the two-legged cast ----------------
    def arm(self, s, pts, w, hoof, colour, hoof_len=0.19, cleft=0.34):
        """A relaxed arm hanging from the shoulder, ending in a hoof. It is its own piece in layer 'trim' with its shoulder
        ball sunk in the body, so raising it can't drag the flank into a web. Returns the hoof's centre."""
        P = [(s * x, y, z) for x, y, z in pts]
        self.layer('trim').sweep('arm%d' % s, P, w)
        d = (Vector(P[-1]) - Vector(P[-2])).normalized()
        a = Vector(P[-1]) - d * 0.05
        self.hoof('hand%d' % s, a, a + d * hoof_len, hoof, flare=1.12, cleft=cleft, cap=0.45)
        self.paint_fn(lambda p, n: (p - a).dot(d) < 0.016 and self.owner(p) in ('arm%d' % s, 'hand%d' % s), colour)     # clean cuff
        self.layer('skin')
        return tuple(a + d * hoof_len * 0.55)

    # ---------------- face ----------------
    def _empties(self, ao):
        f, o = self.face_info, self.face_info['opts']
        self._skin_obj = self.body_skin
        if o.pop('fit', False):
            R = f['radius']
            cx, cy, _ = f['center']
            ex, ey, er = o.get('eyeX', 0.36) * R, o.get('eyeY', 0.12) * R, 0.14 * R * o.get('eyeSize', 1)
            sink, front = o.pop('sink', 0.17), o.pop('mouthFrom', 3.0)      # mouthFrom: look for the mouth's skin behind a trunk
            hz = self.surface(ex, cy + ey).z
            cz = hz - sink * er - (math.sqrt(R * R - ex * ex - ey * ey) - er * 0.12)      # eyes set into the head
            f['center'] = (cx, cy, cz)
            o['snap'] = False
            my, mY = -0.3 * R, o.get('mouthY', 0)
            z0, gaps = math.sqrt(R * R - my * my) + 0.01 * R, []
            for i in range(9):
                a = math.pi * (0.1 + 0.8 * i / 8)
                for k, r, dy, sg, dz in (('smile', 0.2, 0.05, -1, -0.04), ('frown', 0.17, -0.12, 1, -0.02), ('joy', 0.24, 0.04, -1, 0.025)):
                    x, y = r * R * math.cos(a), cy + my + mY + dy * R + sg * r * R * math.sin(a)
                    h = self.surface(x, y, front)
                    gaps.append((k, cz + z0 + dz * R - (h.z if h else 0)))
            gaps.append(('joy', cz + z0 + 0.025 * R - self.surface(0, cy + my + mY + 0.02 * R, front).z))
            sf = [g for k, g in gaps if k != 'joy']
            d = max(-sum(sf) / len(sf) + 0.008, -min(g for k, g in gaps if k == 'joy') + 0.004)      # mouth on the muzzle
            o['mouthZ'] = d
            for k in ('smile', 'frown', 'joy'):
                gs = [g + d for kk, g in gaps if kk == k]
                print('WROTE mouth %-5s gap %+.3f .. %+.3f' % (k, min(gs), max(gs)))
            for sx in (0.75, 1.25):
                h = self.surface(ex + (sx - 1) * 4 * er * 0.9, cy + ey)
                print('WROTE eye edge x%.2f gap %+.3f' % (sx, hz - sink * er - h.z))
        super()._empties(ao)

    def build(self, out=None):
        p = super().build(out)
        tri = {o.name: sum(len(q.vertices) - 2 for q in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH' and not o.name.endswith('_src')}
        print('WROTE tris', sum(tri.values()), tri)
        return p
