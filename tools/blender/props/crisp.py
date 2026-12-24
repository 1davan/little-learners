"""Crisp finish for prop scripts: smooth forms, clean paint edges and even shading from the same primitives.

    import crisp; crisp.install()        (after importing kit / skit, before building anything)

It swaps two steps of the build for this Blender process only (kit.py and lib.py are untouched for everyone else):

  skin   voxel remesh -> light relax -> kept as a dense REFERENCE; the game mesh is a collapse-decimated copy of it, so
         triangles sit where the form curves (no melted corners, no polygon silhouettes on small round parts).
  paint  the game mesh is refined only where a colour border runs, every triangle a border crosses is cut exactly along
         it (marching triangles: no saw-teeth, no missed slivers), and every vertex takes its position and shading
         normal from the reference, so thin border triangles never streak the light.

exact() layers skip the remesh. Per layer (p.layers[name][...]): 'fine' = longest edge along a colour border (default: 2.2% of the model's size).
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import kit
from lib import Creature

INV = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))   # blender -> game


class Ref:
    """A dense reference surface: nearest point + interpolated corner normal."""
    def __init__(self, me, faceted):
        me.calc_loop_triangles()
        nv, nt = len(me.vertices), len(me.loop_triangles)
        co = np.empty(nv * 3); me.vertices.foreach_get('co', co)
        tv = np.empty(nt * 3, dtype=np.int32); me.loop_triangles.foreach_get('vertices', tv)
        tl = np.empty(nt * 3, dtype=np.int32); me.loop_triangles.foreach_get('loops', tl)
        cn = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', cn)
        self.co = [Vector(c) for c in co.reshape(nv, 3)]
        self.tv = tv.reshape(nt, 3).tolist()
        self.tl = tl.reshape(nt, 3).tolist()
        self.cn = [Vector(c) for c in cn.reshape(-1, 3)]
        self.bvh = BVHTree.FromPolygons(self.co, self.tv)
        self.faceted = faceted
        vn = np.empty(nv * 3); me.vertices.foreach_get('normal', vn)
        self.vn = [Vector(c) for c in vn.reshape(nv, 3)]

    def normal_in(self, ti, p):
        a, b, c = (self.co[i] for i in self.tv[ti])
        v0, v1, v2 = b - a, c - a, p - a
        d00, d01, d11, d20, d21 = v0.dot(v0), v0.dot(v1), v1.dot(v1), v2.dot(v0), v2.dot(v1)
        den = d00 * d11 - d01 * d01
        if abs(den) < 1e-18:
            return self.cn[self.tl[ti][0]].copy()
        v = min(1.0, max(0.0, (d11 * d20 - d01 * d21) / den))
        w = min(1.0 - v, max(0.0, (d00 * d21 - d01 * d20) / den))
        l = self.tl[ti]
        n = self.cn[l[0]] * (1 - v - w) + self.cn[l[1]] * v + self.cn[l[2]] * w
        return n.normalized() if n.length > 1e-9 else self.cn[l[0]].copy()

    def at(self, p):
        loc, nrm, ti, d = self.bvh.find_nearest(p)
        return loc, self.normal_in(ti, loc)


def _join(p):
    objs = p._metaballs()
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
    skin.name = skin.data.name = p.kind if p._cur == 'skin' else p._cur
    return skin


def exact(p, name, base, flat=False):
    """a layer kept exactly as modelled (no voxel remesh): thin leaves, sheets, straight-edged slabs, tidy discs.
    flat=True: paint colours whole faces (the mesh already follows the pattern), nothing is cut"""
    p.layer(name, base=base)
    p.layers[name]['flat'] = flat
    p.layers[name]['exact'] = True
    p.layers[name]['remesh'] = True      # (skit: come here, not to its own hard-surface path)
    return p


def _floor(me):
    """nothing goes through the floor: what was modelled below y = 0 becomes a flat foot"""
    for v in me.vertices:
        if v.co.z < 0:
            v.co.z = 0.0


def _skin(self):
    skin = _join(self)
    L = self.layers[self._cur]
    if L.get('exact') and not self.groups:
        return skin
    skin.data.remesh_voxel_size = L.get('voxel') or self.voxel
    bpy.ops.object.voxel_remesh()
    relax = L.get('relax', 3)
    if relax:
        sm = skin.modifiers.new('relax', 'SMOOTH')
        sm.factor = 0.5
        sm.iterations = relax
        bpy.ops.object.modifier_apply(modifier='relax')
    if L.get('floor', True):
        _floor(skin.data)
    bpy.ops.object.shade_smooth()
    tf = L.get('target_faces') or (self.target_faces if self._cur == 'skin' else 1500)
    self._ref = Ref(skin.data, False)
    n = sum(len(f.vertices) - 2 for f in skin.data.polygons)
    if n > tf:
        d = skin.modifiers.new('dec', 'DECIMATE')
        d.ratio = tf / n
        bpy.ops.object.modifier_apply(modifier='dec')
    bpy.ops.object.shade_smooth()
    skin['crisp'] = 1
    return skin


def _colour_fn(self, skin):
    """resolve decals, then return col_at(game pos, game normal) (later paints win)"""
    self._skin_obj = skin
    resolved = []
    for kind, data, c in self.paints:
        if kind == 'decal':
            x, y = data['xy']
            hit = self.surface(x, y, data['z_from'], tuple(data['dir']))
            if hit is None:
                print('DECAL MISSED', x, y)
                continue
            resolved.append(('ell', dict(center=hit, size=data['size'], rot=Matrix.Identity(3), only=None), c))
        else:
            resolved.append((kind, data, c))
    self.paints = resolved
    base, rev = self.base, list(reversed(resolved))

    def col_at(gp, gn):
        for kind, data, c in rev:
            if kind == 'ell':
                d = data['rot'] @ (gp - data['center'])
                s = data['size']
                if (d.x / s.x) ** 2 + (d.y / s.y) ** 2 + (d.z / s.z) ** 2 <= 1.0 and (data['only'] is None or data['only'](gp)):
                    return c
            elif kind == 'group':
                if self.owner(gp) in data['groups'] and (data['only'] is None or data['only'](gp)):
                    return c
            elif data(gp, gn):
                return c
        return base
    return col_at


def _despeckle(cols, tris, rounds=3):
    ids = {}
    c = np.array([ids.setdefault(tuple(x), len(ids)) for x in cols])
    if len(ids) < 2:
        return cols
    T = np.array(tris)
    e = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1), axis=0)
    n = len(cols)
    for _ in range(rounds):
        votes = np.zeros((n, len(ids)))
        votes[np.arange(n), c] = 2.2
        np.add.at(votes, (e[:, 0], c[e[:, 1]]), 1)
        np.add.at(votes, (e[:, 1], c[e[:, 0]]), 1)
        c = votes.argmax(1)
    back = list(ids)
    return [back[i] for i in c]


def _tidy(verts, tris, tcol, deg):
    """merge the triangles the refinement no longer needs: flat neighbours of one colour, and straight border runs.
    A merge that folds the surface (its area changes) is thrown away and tried again with a stricter angle."""
    ids = {}
    mats = [ids.setdefault(tuple(c), len(ids)) for c in tcol]
    back = list(ids)

    def areas(vs, ts, ms):
        out = [0.0] * len(back)
        for t, m in zip(ts, ms):
            out[m] += (vs[t[1]] - vs[t[0]]).cross(vs[t[2]] - vs[t[0]]).length
        return out
    want = areas(verts, tris, mats)
    for ang in (deg, deg * 0.45, deg * 0.2, 0.15):
        bm = bmesh.new()
        vs = [bm.verts.new(v) for v in verts]
        for t, m in zip(tris, mats):
            try:
                f = bm.faces.new([vs[i] for i in t])
                f.material_index = m
            except ValueError:
                pass
        bm.normal_update()
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=1e-5)
        bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(ang), use_dissolve_boundaries=False, verts=bm.verts[:],
                                 edges=bm.edges[:], delimit={'MATERIAL'})
        bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method='BEAUTY', ngon_method='EAR_CLIP')
        bm.verts.index_update()
        nv = [v.co.copy() for v in bm.verts]
        nt = [tuple(v.index for v in f.verts) for f in bm.faces]
        nm = [f.material_index for f in bm.faces]
        bm.free()
        got = areas(nv, nt, nm)
        if all(abs(g - w) < 0.004 * w + 1e-5 for g, w in zip(got, want)):
            return nv, nt, [back[m] for m in nm]
    return verts, tris, tcol


def _bisect(bm, edges):
    """split each edge in the middle, keeping every face a triangle; returns the new vertices"""
    new = []
    for e in edges:
        if not e.is_valid or len(e.link_faces) > 2:
            continue
        _, v = bmesh.utils.edge_split(e, e.verts[0], 0.5)
        for f in list(v.link_faces):
            if len(f.verts) == 4:
                loop = next(l for l in f.loops if l.vert is v)
                bmesh.utils.face_split(f, v, loop.link_loop_next.link_loop_next.vert)
        new.append(v)
    return new


def _split_long(bm, faces, lmin):
    es = set()
    for f in faces:
        e = max(f.edges, key=lambda q: q.calc_length())
        if e.calc_length() > lmin:
            es.add(e)
    if not es:
        return False
    return bool(_bisect(bm, es))


def _finish_empty(self, me):
    print('  crisp: EMPTY LAYER', self.kind, self._cur)
    me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')


def _paint(self, skin):
    me = skin.data
    L = self.layers[self._cur]
    soft = 'crisp' in skin            # came from the voxel skin above: positions and normals follow the reference
    if soft:
        ref = self._ref
    else:
        if L.get('floor', True):
            _floor(me)
        # hard-surface layer kept as modelled: flat faces stay flat, bevels carry the light (weighted normals)
        for e in me.edges:
            e.use_edge_sharp = False
        for f in me.polygons:
            f.use_smooth = True
        bpy.context.view_layer.objects.active = skin
        if L.get('weighted', True):
            wn = skin.modifiers.new('wn', 'WEIGHTED_NORMAL')
            wn.mode = 'FACE_AREA_WITH_ANGLE'
            wn.weight = 60
            bpy.ops.object.modifier_apply(modifier='wn')
        me = skin.data
        ref = Ref(me, True)
    if not self.paints:
        col_at = None
    else:
        col_at = _colour_fn(self, skin)

    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    if not bm.verts:      # an empty layer: nothing to paint
        bm.free()
        return _finish_empty(self, me)
    size = max(max(v.co[k] for v in bm.verts) - min(v.co[k] for v in bm.verts) for k in range(3))
    whole = max(size, getattr(self, '_whole', 0) or 0)
    self._whole = whole
    fine = L.get('fine') or whole * 0.022

    def game(v):
        return INV @ v

    def raw_colour(co):
        if soft:
            _, n = ref.at(co)
        else:
            loc, fn, ti, d = ref.bvh.find_nearest(co)
            n = ref.normal_in(ti, co)
        return col_at(game(co), game(n))

    verts, tris, tcol = [], [], []
    if col_at is None:
        bm.verts.index_update()
        verts = [v.co.copy() for v in bm.verts]
        tris = [tuple(v.index for v in f.verts) for f in bm.faces]
        tcol = [self.base] * len(tris)
    elif L.get('flat'):          # the modelled faces already follow the pattern: one colour each, nothing is cut
        bm.verts.index_update()
        verts = [v.co.copy() for v in bm.verts]
        tris = [tuple(v.index for v in f.verts) for f in bm.faces]
        tcol = [col_at(game(f.calc_center_median()), game(f.normal)) for f in bm.faces]
    else:
        # dense colour samples: where do the borders run?
        if soft:
            sv, sn, st = ref.co, ref.vn, ref.tv
        else:
            db = bm.copy()
            for _ in range(24):
                if len(db.faces) > 130000 or not _split_long(db, list(db.faces), max(min(fine * 0.8, size / 80), size / 110)):
                    break
            db.verts.index_update()
            sv = [v.co.copy() for v in db.verts]
            st = [tuple(v.index for v in f.verts) for f in db.faces]
            sn = [None] * len(sv)
            for f in db.faces:      # normal of the face it lies in, so paint can tell a front from a side
                loc, fn, ti, d = ref.bvh.find_nearest(f.calc_center_median())
                for v in f.verts:
                    if sn[v.index] is None:
                        sn[v.index] = ref.normal_in(ti, v.co)
            db.free()
        sc = _despeckle([col_at(game(p), game(n)) for p, n in zip(sv, sn)], st)
        ring = [{c} for c in sc]
        for t in st:
            if not (sc[t[0]] == sc[t[1]] == sc[t[2]]):
                for i in t:
                    ring[i].update((sc[t[0]], sc[t[1]], sc[t[2]]))
        sbvh = ref.bvh if soft else BVHTree.FromPolygons(sv, st)

        def vcolour(co):
            # the painted colour here, unless no sample nearby agrees (a paint rule that grazes the surface is noise)
            c = raw_colour(co)
            tri = st[sbvh.find_nearest(co)[2]]
            if any(c in ring[i] for i in tri):
                return c
            near = [sc[i] for i in tri]
            return max(near, key=near.count)
        border = {}
        for t in st:
            for i in range(3):
                a, b = t[i], t[(i + 1) % 3]
                if sc[a] != sc[b]:
                    border[(min(a, b), max(a, b))] = 1
        keys = list(border)
        if len(keys) > 16000:
            keys = keys[::len(keys) // 16000 + 1]
        pts = []
        for a, b in keys:
            lo, hi = 0.0, 1.0
            if len(keys) < 9000:         # walk to the exact border (samples only know it to half their spacing)
                for _ in range(5):
                    m = (lo + hi) / 2
                    if vcolour(sv[a].lerp(sv[b], m)) == sc[a]:
                        lo = m
                    else:
                        hi = m
            pts.append((sv[a].lerp(sv[b], (lo + hi) / 2), sc[a], sc[b]))
        cache = {}

        def vc(v):
            k = v.co.to_tuple(6)
            if k not in cache:
                cache[k] = vcolour(v.co)
            return cache[k]
        cuts = {}

        def cut_co(p, q, ca):
            """where the colour changes on the edge p-q (ca = the colour at p)"""
            k = (p.to_tuple(6), q.to_tuple(6))
            if k[0] > k[1]:
                k = (k[1], k[0])
            if k not in cuts:
                lo, hi = 0.0, 1.0
                for _ in range(8):
                    m = (lo + hi) / 2
                    if vcolour(p.lerp(q, m)) == ca:
                        lo = m
                    else:
                        hi = m
                cuts[k] = p.lerp(q, (lo + hi) / 2)
            return cuts[k]
        # refine where the straight cut through a triangle would miss the painted border by more than eps
        eps = L.get('eps') or whole * 0.0055
        step, seen = max(fine * 0.45, 0.004), {}

        def hides_border(e):
            """an edge that changes colour more often than its two ends admit (a long sliver lying across a stripe)"""
            p, q = e.verts[0].co, e.verts[1].co
            ln = (q - p).length
            if ln < fine * 0.6:
                return False
            k = tuple(sorted((p.to_tuple(5), q.to_tuple(5))))
            if k not in seen:
                m = min(60, int(ln / step) + 1)
                row = [vc(e.verts[0])] + [vcolour(p.lerp(q, i / m)) for i in range(1, m)] + [vc(e.verts[1])]
                seen[k] = sum(a != b for a, b in zip(row, row[1:])) > 1
            return seen[k]
        for _ in range(70 if pts else 0):
            bm.faces.ensure_lookup_table(); bm.verts.index_update()
            bvh = BVHTree.FromBMesh(bm)
            bad, segs, why = set(), {}, {}
            for q, c0, c1 in pts:
                q, _, fi, _ = bvh.find_nearest(q)
                if fi is None or fi in bad:
                    continue
                f = bm.faces[fi]
                m = max(e.calc_length() for e in f.edges)
                if m < fine * 0.3:
                    continue
                if fi not in segs:
                    vs = list(f.verts)
                    cs = [vc(v) for v in vs]
                    segs[fi] = [cut_co(vs[i].co, vs[(i + 1) % 3].co, cs[i]) for i in range(3) if cs[i] != cs[(i + 1) % 3]]
                g = segs[fi]
                if len(g) == 2:
                    ab = g[1] - g[0]
                    s = min(1.0, max(0.0, (q - g[0]).dot(ab) / max(1e-12, ab.dot(ab))))
                    if (q - g[0] - ab * s).length > eps:
                        bad.add(fi); why['off'] = why.get('off', 0) + 1
                elif len(g) == 0 or m > fine:
                    bad.add(fi); why[len(g)] = why.get(len(g), 0) + 1
            es = {max(bm.faces[fi].edges, key=lambda q: q.calc_length()) for fi in bad} | {e for e in bm.edges if hides_border(e)}
            if not es:
                break
            new = _bisect(bm, es)
            if not new:
                break
            if soft:
                for v in new:
                    v.co = ref.at(v.co)[0]
            if len(bm.faces) > 12000:
                print('  crisp: border refinement stopped at', len(bm.faces), self._cur, 'pass', _, 'pts', len(pts), 'bad', len(bad), why); break
        # marching triangles along the borders
        bm.verts.index_update()
        verts = [v.co.copy() for v in bm.verts]
        cols = [vc(v) for v in bm.verts]
        mid = {}

        def cut(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid:
                p, q = verts[k[0]], verts[k[1]]
                co = cut_co(p, q, cols[k[0]])
                if soft:
                    co = ref.at(co)[0]
                mid[k] = len(verts); verts.append(co)
            return mid[k]

        def add(t, c):
            tris.append(t); tcol.append(c)
        for f in bm.faces:
            a, b, c = (v.index for v in f.verts)
            ca, cb, cc = cols[a], cols[b], cols[c]
            if ca == cb == cc:
                add((a, b, c), ca)
            elif ca != cb and cb != cc and ca != cc:
                ab, bc, ac = cut(a, b), cut(b, c), cut(a, c)
                add((a, ab, ac), ca); add((b, bc, ab), cb); add((c, ac, bc), cc)
                add((ab, bc, ac), vcolour((verts[ab] + verts[bc] + verts[ac]) / 3))
            else:
                if ca == cb:
                    a, b, c = c, a, b
                elif ca == cc:
                    a, b, c = b, c, a
                ab, ac = cut(a, b), cut(a, c)
                add((a, ab, ac), cols[a])
                if (verts[ab] - verts[c]).length < (verts[ac] - verts[b]).length:
                    add((ab, b, c), cols[b]); add((ab, c, ac), cols[b])
                else:
                    add((ab, b, ac), cols[b]); add((b, c, ac), cols[b])
    bm.free()
    if col_at is not None and len(tris) > 60 and not L.get('flat'):
        verts, tris, tcol = _tidy(verts, tris, tcol, L.get('tidy', 3.0 if soft else 4.0))
    out = bpy.data.meshes.new(me.name + '_c')
    out.from_pydata(verts, [], tris)
    nm = me.name
    skin.data = out
    bpy.data.meshes.remove(me)
    out.name = nm
    attr = out.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    normals = []
    vn = [ref.at(v)[1] for v in verts] if soft else None
    for pi, poly in enumerate(out.polygons):
        poly.use_smooth = True
        if not soft:
            ti = ref.bvh.find_nearest(poly.center)[2]
        for li, vi in zip(poly.loop_indices, poly.vertices):
            attr.data[li].color = tcol[pi]
            normals.append(vn[vi] if soft else ref.normal_in(ti, verts[vi]))
    out.normals_split_custom_set([tuple(n) for n in normals])
    out.color_attributes.active_color = attr
    mat = bpy.data.materials.new(self.kind + '_skin')
    mat.use_nodes = True
    nt = mat.node_tree
    vcn = nt.nodes.new('ShaderNodeVertexColor')
    vcn.layer_name = 'Col'
    nt.links.new(vcn.outputs['Color'], nt.nodes.get('Principled BSDF').inputs['Base Color'])
    out.materials.append(mat)
    self._tris = getattr(self, '_tris', {})
    self._tris[self._cur] = len(tris)
    if self._cur == list(self.layers)[-1]:
        print('WROTE tris', self.kind, sum(self._tris.values()), self._tris)


# ------------------------------------------------------------------ shapes
def leaf_shape(t):
    """half width of a pointed leaf along its length (0 at both ends, fullest just before the middle)"""
    return (t ** 0.62) * ((1 - t) ** 0.82) / 0.413


def blade(p, base, tip, width, up=(0, 1, 0), bend=0.12, fold=0.22, thick=0.022, nu=10, nv=4, shape=leaf_shape, two=None, curl=0.0, even=True):
    """A real leaf: a thin pointed sheet from base to tip, folded along its midrib and arched toward `up`. Goes into the
    current layer (make it an exact() one). two = colour of the half to the right of the midrib (a crisp two-tone leaf).
    curl > 0 lets the tip droop. even=False packs the cross-sections toward both ends (round petal tips)."""
    B, T_, U = Vector(base), Vector(tip), Vector(up).normalized()
    d = T_ - B
    ln = d.length
    d.normalize()
    side = d.cross(U).normalized()
    nrm = side.cross(d).normalized()
    verts, faces = [], []
    m = 4 * nv
    for i in range(1, nu):
        t = i / nu if even else 0.5 - 0.5 * math.cos(math.pi * i / nu)
        w = width * shape(t)
        c = B + d * (ln * t) + nrm * (ln * (bend * math.sin(math.pi * t) - curl * t * t))
        for k in range(m):               # over the top from the left edge to the right one, and back underneath
            v = -1 + k / nv if k <= 2 * nv else 3 - k / nv
            s = 1 if k <= 2 * nv else -1
            h = fold * w * abs(v) + s * thick * math.sqrt(max(0.0, 1 - v * v)) * min(1.0, 0.35 + w / max(width, 1e-6))
            verts.append(tuple(c + side * (v * w) + nrm * h))
    a = len(verts); verts.append(tuple(B))
    b = len(verts); verts.append(tuple(B + d * ln - nrm * (ln * curl)))
    for i in range(nu - 2):
        for k in range(m):
            j = (k + 1) % m
            faces.append((i * m + k, i * m + j, (i + 1) * m + j, (i + 1) * m + k))
    for k in range(m):
        j = (k + 1) % m
        faces.append((a, j, k))
        faces.append((b, (nu - 2) * m + k, (nu - 2) * m + j))
    p.mesh(verts, faces)
    if two is not None:
        reach = width * 1.4 + ln * (abs(bend) + abs(curl))

        def half(q, n):
            r = q - B
            return -0.03 < r.dot(d) < ln * 1.03 and 0.003 < r.dot(side) < width * 1.3 and abs(r.dot(nrm)) < reach
        p.paint_fn(half, two)


def tiles(p, surf, cells, h, inset=0.12, crown=0.42, round_=True):
    """Little raised pillows laid over a surface (kernels, pineapple scales, bricks, buttons): surf(u, v, d) -> point at
    height d above the surface; cells = [[(u, v), ...], ...] corner lists. Goes into the current (exact) layer."""
    verts, faces = [], []
    for c in cells:
        n = len(c)
        cu, cv = sum(x for x, _ in c) / n, sum(y for _, y in c) / n
        base = len(verts)
        rings = ((0.0, -0.02 - h * 0.2), (inset, h * 0.72), (crown, h)) if round_ else ((0.0, -0.02 - h * 0.2), (inset, h))
        for k, d in rings:
            for u, v in c:
                verts.append(tuple(surf(u + (cu - u) * k, v + (cv - v) * k, d)))
        for r in range(len(rings) - 1):
            for i in range(n):
                j = (i + 1) % n
                faces.append((base + r * n + i, base + r * n + j, base + (r + 1) * n + j, base + (r + 1) * n + i))
        faces.append(tuple(base + (len(rings) - 1) * n + i for i in range(n)))
    p.mesh(verts, faces)


def ellip(p, c, size, rot=(0, 0, 0), nu=5, nv=8):
    """a light ellipsoid (grains, seeds, small round bits) for exact layers"""
    M = kit.rot_m(rot)
    C = Vector(c)
    verts, faces = [], []
    for i in range(1, nu):
        a = math.pi * i / nu
        for j in range(nv):
            b = math.tau * j / nv
            verts.append(tuple(C + M @ Vector((size[0] * math.sin(a) * math.cos(b), size[1] * math.cos(a), size[2] * math.sin(a) * math.sin(b)))))
    t = len(verts); verts.append(tuple(C + M @ Vector((0, size[1], 0))))
    b = len(verts); verts.append(tuple(C - M @ Vector((0, size[1], 0))))
    for j in range(nv):
        k = (j + 1) % nv
        faces.append((t, k, j)); faces.append((b, (nu - 2) * nv + j, (nu - 2) * nv + k))
        for i in range(nu - 2):
            faces.append((i * nv + j, i * nv + k, (i + 1) * nv + k, (i + 1) * nv + j))
    p.mesh(verts, faces)


def poly_gap(poly):
    """signed distance to a closed 2D outline: + inside, - outside"""
    P = [(float(a[0]), float(a[1])) for a in poly]
    n = len(P)

    def f(x, y):
        best, ins = 1e9, False
        for i in range(n):
            (ax, ay), (bx, by) = P[i - 1], P[i]
            if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
                ins = not ins
            dx, dy = bx - ax, by - ay
            s = min(1.0, max(0.0, ((x - ax) * dx + (y - ay) * dy) / max(1e-12, dx * dx + dy * dy)))
            best = min(best, (x - ax - dx * s) ** 2 + (y - ay - dy * s) ** 2)
        return math.sqrt(best) * (1 if ins else -1)
    return f


def install():
    kit.Prop._skin = _skin
    Creature._paint = _paint
