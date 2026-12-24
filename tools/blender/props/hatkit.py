"""Hat kit: clean lathed and lofted hats (no voxel remesh, so brims, bands and ribs stay crisp and even).

    h = Hat('prop_pip_sunhat', CORAL)
    h.lathe(profile, col, sz=0.9)          revolve (r, y) points about y; col = colour or fn(ring index, angle, p)
    h.loft(...), h.ball(...)               parts, as in birdkit.py (leave bone out: everything rides one bone)
    h.layer('trim', WHITE)                 later parts go into a separate mesh of that name (for tinted hats, whose
                                           tint colours only the base mesh)
    h.build()
Hat space: base of the crown at y 0, front +z. Outlines are 0.02 unless set.
"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import bpy
from mathutils import Vector, Matrix
from birdkit import Bird, V, TAU, lerp, spline
from lib import OUT_DIR


def smooth_line(pts, n=6):
    """A smooth curve through 2D points, n steps per span."""
    P = [V(p[0], p[1], 0) for p in pts]
    m = (len(P) - 1) * n
    return [tuple(spline(P, i / m))[:2] for i in range(m + 1)]


class Hat(Bird):
    def __init__(self, kind, base=0xffffff):
        super().__init__(kind, base=base)
        self.names = [kind]
        self.on = kind
        self.extras['outline'] = 0.02

    def layer(self, name, base=0xffffff, **k):
        self.on = self.kind if name == 'skin' else name
        if self.on not in self.names:
            self.names.append(self.on)
        return self

    def solid(self, *a, **k):
        super().solid(*a, **k)
        self.parts[-1]['on'] = self.on

    def loft(self, pts, w, h, up, col, **k):
        super().loft(pts, w, h, up, 'body', col, **k)

    def ball(self, pos, size, col, **k):
        d = V(k.pop('dir', (0, 0, 1))).normalized()
        self.loft([V(pos) - d * size[2], V(pos), V(pos) + d * size[2]], [size[0]] * 3, [size[1]] * 3, k.pop('up', (0, 1, 0)), col, a=0.5, b=0.5, **k)

    def lathe(self, profile, col, sz=1.0, seg=48, loop=False, warp=None, angles=None):
        """loop: the profile is a closed cross-section (a brim, a band). Otherwise it is closed off on the axis.
        warp: fn(p, angle, r) -> p. angles: explicit list of angles (for thin painted seams)."""
        A = angles or [TAU * i / seg for i in range(seg)]
        seg, n = len(A), len(profile)
        verts, faces, ft = [], [], []
        for a in A:
            for r, y in profile:
                p = V(r * math.sin(a), y, r * math.cos(a) * sz)
                verts.append(V(warp(p, a, r)) if warp else p)
        for i in range(seg):
            j = (i + 1) % seg
            mid = (A[i] + (A[j] if j else A[0] + TAU)) / 2
            for k in range(n if loop else n - 1):
                k2 = (k + 1) % n
                f = tuple(dict.fromkeys((i * n + k, j * n + k, j * n + k2, i * n + k2)))
                faces.append(f); ft.append((k, mid))
        if not loop:
            for k in (0, n - 1):
                c = len(verts); verts.append(V(0, profile[k][1], 0) if not warp else V(warp(V(0, profile[k][1], 0), 0, 0)))
                for i in range(seg):
                    faces.append((c, i * n + k, ((i + 1) % seg) * n + k)); ft.append((k, A[i]))
        self.solid(verts, faces, 'body', col, ft=ft)

    def build(self, out=None):
        me = bpy.data.meshes.new('none'); me.from_pydata([(0, 0, 0)], [], [])
        self.bone('body', (0, 0, 0), (0, 0.5, 0))
        ao = self._armature(None)
        tris = 0
        for nm in self.names:
            ob = self._object([q for q in self.parts if q['on'] == nm])
            ob.name = ob.data.name = nm
            mat = bpy.data.materials.new(nm); mat.use_nodes = True
            nt = mat.node_tree; vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
            nt.links.new(vc.outputs['Color'], nt.nodes.get('Principled BSDF').inputs['Base Color'])
            ob.data.materials.append(mat)
            mod = ob.modifiers.new('rig', 'ARMATURE'); mod.object = ao; ob.parent = ao
            tris += sum(len(p.vertices) - 2 for p in ob.data.polygons)
        self._empties(ao)
        ao['kind'] = self.kind
        ao['layers'] = ','.join(self.names[1:])
        for k, v in self.extras.items():
            ao[k] = v
        path = out or os.path.join(OUT_DIR, self.kind + '.glb')
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=False, export_extras=True, export_yup=True,
                                  export_apply=False, export_animations=False, export_skins=True, export_morph=False,
                                  export_attributes=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT')
        print('WROTE', path, 'tris', tris, 'KB', os.path.getsize(path) // 1024)


def souwester(h, k, blue, blue_d, light, seam, sz, rim=None, back=0.16):
    """A sou'wester: panelled crown, button, a brim that dips and runs longer at the back. k: overall size (1 = Pip's)."""
    A = []
    for i in range(6):
        a = TAU * i / 6 + TAU / 12
        A += [a - 0.03, a + 0.03] + [a + 0.03 + (TAU / 6 - 0.06) * j / 8 for j in range(1, 8)]
    crown = [(r * k, y * k) for r, y in smooth_line([(0.815, -0.02), (0.81, 0.14), (0.72, 0.37), (0.45, 0.52), (0.1, 0.565)], 4)]
    in_seam = lambda an: abs(((an - TAU / 12) / (TAU / 6) + 0.5) % 1 - 0.5) * (TAU / 6) < 0.031
    h.lathe(crown, lambda i, an, p: seam if in_seam(an) and p.y > 0.1 * k else blue, sz=sz, angles=A)
    top = smooth_line([(0.74, 0.09), (0.9, 0.035), (1.04, -0.06), (1.17, -0.2)], 3)
    prof = [(r * k, y * k) for r, y in top + [(1.2, -0.235), (1.175, -0.255)] + [(r - 0.02, y - 0.045) for r, y in reversed(top)]]
    m = len(top)
    def droop(p, a, r):
        b = max(0, -math.cos(a)) * max(0, r / k - 0.8) / 0.4           # 1 at the back rim
        return V(p.x, p.y - 0.05 * k * b, p.z - back * k * b)
    h.lathe(prof, lambda i, an, p: (rim or light) if m - 2 <= i <= m + 1 else blue if i < m else blue_d, sz=sz, seg=52, loop=True, warp=droop)
    h.ball((0, 0.565 * k, 0), (0.085 * k, 0.045 * k, 0.085 * k), light, rings=7, seg=14, dir=(0, 0, 1))
