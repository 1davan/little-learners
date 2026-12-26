"""
Snow kit: clay.py for the Snow Island creatures and props. Three additions, everything else is Clay as it was:

  * every LAYER can be made of clay parts, not only the skin (a lamp, a hat band, a scarf fringe)
  * shade: a soft baked tint, fn(points, normals) -> (N, 3) multiplier, for the blue-violet belly of a white animal
  * beaks that open: beak() gives an upper and a lower half with a dark roof and floor of the mouth

    from snowkit import *
    c = Snow('owl', base=TAWNY); c.shade = under(0.5); c.part(...); c.layer('lamp'); c.part(...); c.build()
"""
import clay
from clay import *
from clay import Clay

MOUTH = 0xa8323f
VIOLET = (0.62, 0.66, 0.94)       # what white turns to in the shade on snow


def under(amount=0.6, tint=VIOLET, top=0.25, low=-0.75):
    """shade that gathers on whatever faces down"""
    def f(P, N):
        k = amount * step(top, low, N[:, 1])
        return 1 - k[:, None] * (1 - arr(tint))
    return f


def cut_above(f, h, k=0.012):
    """keep what lies below the surface y = h(P)"""
    return sub(k, f, lambda P: h(P) - P[:, 1])


def cut_below(f, h, k=0.012):
    return sub(k, f, lambda P: P[:, 1] - h(P))


def beak(up, lo, seam):
    """two solids and the line where they meet -> (upper, lower, paint for the inside of the mouth)"""
    return cut_below(up, seam), cut_above(lo, seam), (lambda P, N: np.maximum(np.abs(P[:, 1] - seam(P)) - 0.012, 0.75 - np.abs(N[:, 1])))


def bird_foot(x, z, r=0.075, l=0.26, spread=36, toe_in=8, shin=None):
    """a three-toed foot on the floor, on the x > 0 side"""
    fs = []
    for k in (-1, 0, 1):
        a = math.radians(k * spread + toe_in)
        d = arr([math.sin(a), 0, math.cos(a)]) * l * (1 if k == 0 else 0.9)
        fs.append(tube([(x, r * 0.95, z), (x + d[0] * .55, r * 1.0, z + d[2] * .55), (x + d[0], r * 0.86, z + d[2])], [r * 0.85, r * 0.9, r * 1.06], 10))
    if shin:
        fs.append(cone(shin, (x, r, z), r * 0.95))
    return floor_flat(U(0.035, *fs), k=0.06)


def feather_paint(leaf, t0, t1=9.0, wave=0.0):
    """a band of a Leaf between t0 and t1 along it"""
    def g(P, N):
        x, z, t, a, w, h = leaf.local(P)
        e = wave * np.cos(x / np.maximum(w, 0.01) * 3.1)
        return np.maximum(t0 + e - t, t - t1) * 0.6
    return g


class Snow(Clay):
    def __init__(self, kind, base=0xffffff, **k):
        super().__init__(kind, base=base, **k)
        self.shade = None
        self.dark = (1.0, 1.08, 0.72)       # how much of the painted contact shade each channel takes (cool, never grey)
        self.by_layer, self.clays = {}, {}

    def part(self, *a, **k):
        super().part(*a, **k)
        self.by_layer.setdefault(self._cur, []).append(self.parts.pop())

    def _skin(self):
        ps = self.by_layer.get(self._cur)
        if not ps:
            return super()._skin()
        base = self.layers['skin']['base']
        self.parts, self.layers['skin']['base'] = ps, self.layers[self._cur]['base']
        K = self._sculpt()
        self.parts, self.layers['skin']['base'] = [], base
        self.clays[self._cur] = K
        nm = self.kind if self._cur == 'skin' else self._cur
        me = bpy.data.meshes.new(nm)
        me.from_pydata([tuple(G(v)) for v in K['V']], [], [tuple(int(i) for i in t) for t in K['F']])
        me.update()
        ob = bpy.data.objects.new(nm, me)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.objects.active = ob
        bpy.context.view_layer.update()
        return ob

    def _paint(self, skin):
        K = self.clays.get(self._cur)
        if K is None:
            return super()._paint(skin)
        me = skin.data
        attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        lv = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', lv)
        tint = 1 - (1 - K['ao'])[:, None] * arr(self.dark)
        if self.shade:
            tint = tint * self.shade(K['V'], K['N'])
        col = np.ones((len(me.loops), 4))
        col[:, :3] = np.repeat(K['C'], 3, axis=0) * tint[lv]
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
        K = self.clays.get(self._cur)
        if K is None:
            return super()._weights(skin, ao, smooth_iters)
        vg = {b[0]: skin.vertex_groups.new(name=b[0]) for b in self.bones}
        for base, w in K['W']:
            tot = sum(w.values())
            for name, val in w.items():
                val = val / tot
                for i in np.nonzero(val > 0.01)[0]:
                    vg[name].add([int(base + i)], float(val[i]), 'REPLACE')
        skin.modifiers.new('rig', 'ARMATURE').object = ao
        skin.parent = ao

    def jaw(self, hinge):
        """the 'beak' bone: points straight up, so rotation.x > 0 drops the lower half"""
        self.bone('beak', hinge, (hinge[0], hinge[1] + 0.15, hinge[2]), parent='head')

    def spots(self, d):
        """body-part anchors: name -> position, (x, y) lands on the front surface; 'L'/'R' pairs from one x > 0 entry"""
        for k, p in d.items():
            for s, n in (((-1, 'L'), (1, 'R')) if k.endswith('*') else ((1, ''),)):
                self.anchor(k.rstrip('*') + n, (p[0] * s,) + tuple(p[1:]), 'head' if p[1] > self.neck_y else 'body')
    neck_y = 1.25
