"""VOCAB.md batch 2a: wild animals (words 34-46). One script, several models (ONLY=prop_word_lion,... builds a subset).
All are "figurines" (VOCAB.md rule 10): the simple Prop build, body + head bones, a code face, spring bones named
ear / tail / mane / tuft so the engine animates them. Same eye size and face scale on every animal, same stub-leg
thickness, same tummy-patch treatment, so the batch reads as one toy box.
  prop_word_lion       sitting, a huge ring of 10 brown scallop tufts framing a yellow face
  prop_word_tiger      sitting, orange with bold ink stripes, white muzzle / cheeks / tummy
  prop_word_zebra      standing pony shape, white with bold ink stripes, upright striped mane
  prop_word_giraffe    standing, 3.0 tall before fit, very long neck (neck.1 / neck.2), patches, knobbed horns
  prop_word_hippo      barrel on stub legs, enormous square muzzle, purple-grey
  prop_word_kangaroo   upright on huge feet and a thick tail, a joey peeking from the pouch (joey bone)
  prop_word_koala      sitting hugging a branch, big fluffy ears, big ink nose
  prop_word_panda      sitting with a bamboo stick, white with ink ears, eye patches, arms and legs
  prop_word_penguin    upright egg, ink back, white front, orange feet and beak, flippers out (wing.L / wing.R)
  prop_word_crocodile  long and low along x, toothy smile (jaw bone), eye bumps, leaf zigzag ridge
  prop_word_snake      a fat coil of three loops, head raised (head sways), forked red tongue (tongue bone)
  prop_word_dinosaur   friendly upright T-rex: big head, tiny arms, thick tail, orange plates
  prop_word_unicorn    white pony, spiral yellow horn, pink / purple / sky mane and tail
Quadrupeds stand side-on along x (front toward +x) with the head turned to the camera; the code face is turned with
the head (face yaw), so it reads in the front view and when a game turns the model 25 degrees toward the camera.
The helpers here (Fig, palette, quadruped and sitter bodies) are shared with prop_words_animals2b.py."""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
sys.path.insert(0, os.path.join(HERE, '..', 'props'))
import bpy
from mathutils import Vector, Matrix, Euler
from kit import Prop, rounded, circle_poly, arc, TAU, G, hexcol
from words5 import refine_borders, thin_painted

# ---------------- palette (VOCAB.md section 1, rule 4) ----------------
RED, ORANGE, YELLOW, GREEN, LEAF = 0xff4f4f, 0xff9a2e, 0xffd23a, 0x4cc75a, 0x2f8a3a
BLUE, SKY, PURPLE, PINK, ROSE = 0x3f8cff, 0x8fd3ff, 0x9b6dff, 0xff7fbf, 0xff9ec4
CREAM, WHITE, BROWN, WOOD, TAN = 0xf2e8d8, 0xfffaf0, 0xb07a4a, 0xd8924f, 0xf3d9ae
GREY, SLATE, INK = 0xb9c0c9, 0x6f7a8c, 0x3a2838


def mix(a, b, t):
    ca = [(a >> s) & 255 for s in (16, 8, 0)]
    cb = [(b >> s) & 255 for s in (16, 8, 0)]
    c = [round(x + (y - x) * t) for x, y in zip(ca, cb)]
    return (c[0] << 16) | (c[1] << 8) | c[2]


def lite(c, t=0.3):
    return mix(c, WHITE, t)


def dark(c, t=0.22):
    return mix(c, INK, t)


ONLY = [s for s in os.environ.get('ONLY', '').split(',') if s]
FACE_R, FACE_S, EYE = 0.6, 1.08, 1.25        # one face size for the whole batch (rule: same eyes on every animal)
LEG_R = 0.14                                # one stub-leg thickness for every quadruped


def Ry(deg):
    return Euler((0, math.radians(deg), 0)).to_matrix()


class Frame:
    """A local frame (for heads turned toward the camera): local (x right, y up, z forward) -> game space."""
    def __init__(self, origin, yaw=0.0, pitch=0.0):
        self.o = Vector(origin)
        self.yaw = yaw
        self.M = Euler((math.radians(-pitch), math.radians(yaw), 0), 'YXZ').to_matrix() if pitch else Ry(yaw)

    def p(self, v):
        return tuple(self.o + self.M @ Vector(v))

    def d(self, v):
        return tuple(self.M @ Vector(v))

    def rot(self, r=(0, 0, 0)):
        m = self.M @ Euler([math.radians(a) for a in r], 'XYZ').to_matrix()
        return tuple(math.degrees(a) for a in m.to_euler('XYZ'))

    def local(self, q):
        return self.M.transposed() @ (Vector(q) - self.o)


def ell(center, size, rot=(0, 0, 0)):
    """ellipsoid test for paint_fn (rot in degrees, XYZ)"""
    C, S = Vector(center), Vector(size)
    M = Euler([math.radians(a) for a in rot], 'XYZ').to_matrix().transposed()
    def f(p):
        d = M @ (Vector(p) - C)
        return (d.x / S.x) ** 2 + (d.y / S.y) ** 2 + (d.z / S.z) ** 2 <= 1.0
    return f


def seg_dist(p, a, b):
    a, b, p = Vector(a), Vector(b), Vector(p)
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(1e-9, ab.dot(ab))))
    return (p - (a + ab * t)).length, t


class Fig(Prop):
    """Prop + figurine conveniences:
    rigid[layer] = bone        that layer moves rigidly with one bone (perches, branches, bases, joeys)
    face(..., yaw=deg, fit=1)  the code face turned with the head; fit=1 slides the face along its axis so the code
                               mouth lies on the muzzle (as cow.py does)
    The card extras (fit, wide) are set from the finished bounds, and the model is lifted so its lowest point is y 0."""
    def __init__(self, kind, base, tris, voxel=0.016, skin_share=0.6, outline=0.026):
        super().__init__(kind, base=base, voxel=voxel, target_faces=int(tris * skin_share))
        self.rigid = {}
        self.lazy = {}            # layer -> fn() that adds that layer's shapes once the body skin exists (to ray-cast it)
        self.tris = tris
        self.extras['outline'] = outline

    def _skin(self):
        fn = self.lazy.pop(self._cur, None)
        if fn:
            keep, self._skin_obj = getattr(self, '_skin_obj', None), self.body_skin
            fn()
            self._skin_obj = keep
        if self.layers[self._cur].get('plates'):
            return self._plates()
        qf = self.quadriflow
        self.quadriflow = qf and self._cur == 'skin'      # small detail layers: quadriflow drops thin / tiny parts
        sk = super()._skin()
        self.quadriflow = qf
        if self._cur == 'skin':
            self.body_skin = sk
        return sk

    def plate(self, poly, origin, X, Y, thick, puff=0.35, flat=False):
        """A clean puffy plate (wings, fins, leaves, petals): a 2D outline star-shaped about its middle, smoothed, with
        (flat: a light front-only dot) rounded edges and a slightly domed face, facing X x Y. Layers made of plates skip the remesh (no torn edges)."""
        self.layers[self._cur].setdefault('plates', []).append(([tuple(q) for q in poly], Vector(origin), Vector(X).normalized(), Vector(Y).normalized(), thick, puff, flat))
        return self

    def _plates(self):
        import bmesh
        bm = bmesh.new()
        for poly, O, X, Y, th, puff, flat in self.layers[self._cur]['plates']:
            N = X.cross(Y).normalized()
            m = len(poly)
            P = []                                  # closed Catmull-Rom through the outline points
            for i in range(m):
                a, b, c2, d = [Vector(poly[(i + k) % m]) for k in (-1, 0, 1, 2)]
                for k in range(3):
                    t = k / 3
                    P.append(0.5 * (2 * b + (c2 - a) * t + (2 * a - 5 * b + 4 * c2 - d) * t * t + (3 * b - a - 3 * c2 + d) * t ** 3))
            cen = sum(P, Vector((0, 0))) / len(P)
            rad = sum((q - cen).length for q in P) / len(P)
            h = th / 2
            rings = [(0.55, h * (1 + puff)), (1 - h / rad * 0.9, h), (1 - h / rad * 0.25, h * 0.7), (1.0, 0.0),
                     (1 - h / rad * 0.5, -h * 0.85)] if not flat else [(1 - h / rad * 0.7, h), (1.0, -h)]
            R = [[bm.verts.new(G(O + X * (cen.x + (q.x - cen.x) * k) + Y * (cen.y + (q.y - cen.y) * k) + N * z)) for q in P] for k, z in rings]
            n = len(P)
            for a, b in zip(R, R[1:]):
                for i in range(n):
                    j = (i + 1) % n
                    bm.faces.new((a[i], b[i], b[j], a[j]))
            for ring, z in ((R[0], h * (1 + puff * 1.3)), (R[-1], -h)):
                v = bm.verts.new(G(O + X * cen.x + Y * cen.y + N * z))
                for i in range(n):
                    bm.faces.new((v, ring[i], ring[(i + 1) % n]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new(self._cur)
        bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new(self._cur, me)
        bpy.context.scene.collection.objects.link(ob)
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.shade_smooth()
        return ob

    def on_body(self, p, d):
        """(during a lazy layer) the body surface hit by a ray toward -d through point p"""
        return self._hit(Vector(p), -Vector(d).normalized())

    def slab(self, poly, origin, X, Y, thick, r=0.05):
        """a flat rounded plate: 2D polygon [(u, v)] in the plane origin + u*X + v*Y, thick along X x Y (fins, plates)"""
        P = [Vector(q) for q in rounded(poly, r, n=3, closed=True)]
        O, X, Y = Vector(origin), Vector(X).normalized(), Vector(Y).normalized()
        N = X.cross(Y).normalized()
        cx = sum(q.x for q in P) / len(P); cy = sum(q.y for q in P) / len(P)
        m = len(P)
        verts = [tuple(O + X * cx + Y * cy + N * thick * 0.5), tuple(O + X * cx + Y * cy - N * thick * 0.5)]
        for sgn in (1, -1):
            for q in P:
                verts.append(tuple(O + X * q.x + Y * q.y + N * thick * 0.5 * sgn))
        faces = []
        for i in range(m):
            j = (i + 1) % m
            faces.append((0, 2 + i, 2 + j))
            faces.append((1, 2 + m + j, 2 + m + i))
            faces.append((2 + i, 2 + m + i, 2 + m + j, 2 + j))
        self.mesh(verts, faces)

    def lay(self, name, base, tf, voxel=0.011):
        return self.layer(name, base=base, voxel=voxel, target_faces=tf)

    def _paint(self, skin):
        refine_borders(self, skin)
        super()._paint(skin)
        if self._cur == 'skin' and self.paints:
            thin_painted(skin, 6800)

    def _weights(self, skin, ao, smooth_iters=None):
        b = self.rigid.get(self._cur)
        if not b:
            self.weight_smooth, self.region_fade = 5, 4        # the skins are finer now: soften joints over more rings
            super()._weights(skin, ao, smooth_iters)
            if self._cur == 'skin' and any(q[0] == 'head' for q in self.bones):
                self._solid_head(skin)
            return
        skin.vertex_groups.new(name=b).add(list(range(len(skin.data.vertices))), 1.0, 'REPLACE')
        mod = skin.modifiers.new('rig', 'ARMATURE')
        mod.object = ao
        skin.parent = ao

    solid = ('head', 'snout', 'muzzle', 'lip')

    def _solid_head(self, skin):
        """The head shapes (skull, muzzle) follow the head bone fully, so the code face stays on them when the head turns
        and a flopping ear or a lifted arm never drags the cheek; the weight fades out over a few rings into the neck."""
        import numpy as np
        inv = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))
        me = skin.data
        V = len(me.vertices)
        names = [g for g in self.groups if g in self.solid]
        if not names:
            return
        own = [self.owner(inv @ v.co) for v in me.vertices]
        m = np.array([1.0 if o in names else 0.0 for o in own])
        ear = np.array([str(o).startswith(('ear', 'horn', 'arm', 'leg', 'tail')) for o in own])
        ed = np.empty(len(me.edges) * 2, dtype=np.int64); me.edges.foreach_get('vertices', ed); ed = ed.reshape(-1, 2)
        soft = m.copy()
        for _ in range(7):
            g = np.zeros(V)
            np.maximum.at(g, ed[:, 0], soft[ed[:, 1]]); np.maximum.at(g, ed[:, 1], soft[ed[:, 0]])
            soft = np.maximum(soft, g * 0.8 - 0.02)
        soft[ear] = 0.0
        vg = skin.vertex_groups
        hi = vg['head'].index
        for v in me.vertices:
            k = float(soft[v.index])
            if k <= 0.02:
                continue
            ws = {g.group: g.weight * (1 - k) for g in v.groups}
            ws[hi] = ws.get(hi, 0.0) + k
            for gi, w in ws.items():
                vg[gi].add([v.index], w, 'REPLACE')

    def _hit(self, p, d):
        o = Vector(p) - Vector(d) * 3.0
        return self.surface(o.x, o.y, o.z, dir=tuple(d))

    def _empties(self, ao):
        f = self.face_info
        if f:
            o = f['opts']
            yaw = o.pop('yaw', 0.0)
            fit = o.pop('fit', 0)
            gap0 = o.pop('fitGap', 0.006)
            R, fs = f['radius'], o.get('faceScale', 1.0) or 1.0
            M = Ry(yaw)
            dz = M @ Vector((0, 0, 1))
            C = Vector(f['center'])
            if o.get('snap', True):
                h = self._hit(C + Vector((0, R * fs * 0.12, 0)), -dz)
                if h is not None:
                    C = C + dz * ((h - C).dot(dz) - R * fs * 0.97)
            ex, ey = o.get('eyeX', 0.36) * R, o.get('eyeY', 0.12) * R
            if o.pop('eyesnap', 1):
                eg = []
                for sx in (-1, 1):
                    e = C + M @ (Vector((sx * ex, ey, math.sqrt(max(0, R * R - ex * ex - ey * ey)))) * fs)
                    h = self._hit(e, -dz)
                    if h is not None:
                        eg.append((e - h).dot(dz))
                if eg:
                    C = C - dz * (sum(eg) / len(eg) + 0.004)
            if o.get('mouth', 1) != 0:
                # the code mouth onto the muzzle: measure how far it floats / sinks, then offset it (mouthZ)
                my = -0.3 * R + o.get('mouthY', 0)
                z0 = math.sqrt(R * R - my * my)
                gaps = []
                for i in range(9):
                    a = math.pi * (0.1 + 0.8 * i / 8)
                    for (rr, yy, zz) in ((0.2, my + 0.05 * R, z0 - 0.03 * R), (0.17, my - 0.12 * R, z0 - 0.01 * R)):
                        sx = rr * R * math.cos(a)
                        sy = yy + (-1 if rr == 0.2 else 1) * rr * R * math.sin(a)
                        pt = C + M @ (Vector((sx, sy, zz)) * fs)
                        h = self._hit(pt, -dz)
                        if h is not None:
                            gaps.append((pt - h).dot(dz))
                if gaps:
                    g = sum(gaps) / len(gaps)
                    if fit:
                        o['mouthZ'] = (-g + gap0) / fs + o.get('mouthZ', 0)
                    print('WROTE mouth gap %+.3f spread %.3f -> mouthZ %.3f' % (g, max(gaps) - min(gaps), o.get('mouthZ', 0)))
            for sx in (-1, 1):
                e = C + M @ (Vector((sx * ex, ey, math.sqrt(max(0, R * R - ex * ex - ey * ey)))) * fs)
                h = self._hit(e, -dz)
                print('WROTE eye %+d gap %s' % (sx, '%+.3f' % (e - h).dot(dz) if h is not None else 'MISS'))
            f['center'] = tuple(C)
            o['snap'] = False
        super()._empties(ao)
        if f and yaw:
            e = bpy.data.objects.get('face_anchor')
            t = e.matrix_world.translation.copy()
            e.matrix_world = Matrix.Translation(t) @ Matrix.Rotation(math.radians(yaw), 4, 'Z')
        # bounds -> lift to y 0, card extras
        meshes = [ob for ob in bpy.data.objects if ob.type == 'MESH']
        lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
        tris = 0
        for ob in meshes:
            for v in ob.data.vertices:
                g = Vector((v.co.x, v.co.z, -v.co.y))
                lo = Vector(map(min, lo, g)); hi = Vector(map(max, hi, g))
            tris += sum(len(p.vertices) - 2 for p in ob.data.polygons)
        ao.location.z -= lo.y
        sz = hi - lo
        self.extras['fit'] = 2.0
        if sz.x > sz.y * 1.02:
            self.extras['wide'] = 2.0
        print('WROTE %s size x %.2f y %.2f z %.2f (lifted %+.3f) tris %d / budget %d%s' % (
            self.kind, sz.x, sz.y, sz.z, -lo.y, tris, self.tris, '  OVER' if tris > self.tris * 1.2 else ''))


def want(kind):
    return not ONLY or kind in ONLY


# ---------------- shared bodies ----------------
def quad_body(c, x0=-0.16, y=0.84, L=0.52, H=0.42, Z=0.4, legx=0.34, legz=0.21, leg_r=0.14, hoof=True, hoof_h=0.15,
              head=(0.5, 1.5, 0.2), neck_r=0.27, neck=True):
    """A chubby toy quadruped along x (front toward +x): a plump barrel, four short tapered legs that spread a little,
    and a thick neck running up into the head. Legs are groups legFR/FL/BR/BL; hooves are painted (hoof_paint)."""
    c.blob((x0, y, 0), (L, H, Z))
    c.blob((x0 - L * 0.5, y + 0.03, 0), (H * 0.92, H * 1.0, Z * 0.98))        # round rump
    c.blob((x0 + L * 0.55, y + 0.05, 0.02), (H * 0.86, H * 0.98, Z * 0.95))   # deep chest
    if neck:
        c.capsule((x0 + L * 0.7, y + 0.2, 0.04), (head[0] - 0.06, head[1] - 0.22, head[2] - 0.1), neck_r * 1.12, r2=neck_r)
    tops = []
    for ix, sx in enumerate((1, -1)):
        for sz in (1, -1):
            g = 'leg%s%s' % ('FB'[ix], 'RL'[sz < 0])
            top = (x0 + sx * legx, y - H * 0.45, sz * legz * 0.9)
            bot = (x0 + sx * (legx + 0.03), leg_r, sz * (legz + 0.03))
            c.capsule(top, bot, leg_r * 1.22, r2=leg_r * 0.98, group=g)
            c.blob((bot[0] + 0.01, hoof_h * 0.55, bot[2] + 0.015), (leg_r * 1.14, hoof_h * 0.56, leg_r * 1.16), group=g)
            tops.append((top, bot))
    c._legs = tops
    return tops


LEGS = ('legFR', 'legFL', 'legBR', 'legBL')


def hoof_paint(c, col, h=0.15):
    c.paint_group(LEGS, col, only=lambda q: q.y < h)


def quad_rig(c, H, head_r, body_y=0.84, x0=-0.16, ears=(), tail=None, neck=False, top=0.75):
    """body, (neck), head straight up at the head's centre; ears and tail as spring chains. ears: [(n, [local pts], group)]"""
    hx, hy, hz = H.o
    c.neck = (99, 99)
    c.bone('body', (x0, 0.15, 0), (x0, body_y + 0.35, 0))
    par = 'body'
    if neck:
        c.bone('neck', (hx - 0.2, body_y + 0.15, 0.02), (hx - 0.05, hy - head_r * 0.6, hz * 0.7), parent='body',
               region=lambda q: q.x > hx - 0.55 and q.y > body_y + 0.12)
        par = 'neck'
    c.bone('head', (hx, hy - head_r * 0.7, hz), (hx, hy + top, hz), parent=par,
           region=lambda q: ((Vector(q) - H.o).length < head_r * 2.4 or c.owner(q).startswith('ear')) and q.y > hy - head_r * 1.0 and q.x > hx - head_r * 1.8)
    for n, pts, g in ears:
        c.chain('ear.' + n, [H.p(q) for q in pts], 'head', group=g)
    if tail:
        c.chain('tail', tail[0], 'body', group=tail[1])


def belly(c, col, y, groups=('main',)):
    """a pale underside: everything of the barrel below y (a soft line that dips between the legs), not a sticker"""
    c.paint_fn(lambda q, n: q.y < y and c.owner(q) in groups, col)


def spots(c, pts, r, col, sides=(1, -1)):
    """round painted dots: (x, y) projected onto the near side (+z) and mirrored onto the far side (each side set back
    along the surface), so a row of spots stays round"""
    for s in sides:
        for i, q in enumerate(pts):
            rr = q[2] if len(q) > 2 else r
            c.decal(('spot', s, i), (q[0], q[1]), (rr, rr, rr * 1.6), col, z_from=3.0 * s, dir=(0, 0, -s))


def toe_lines(c, paws, col, r=0.01, ln=0.075):
    """two little creases on the front of each paw: paws = [(x, y, z, half width)] with z at the paw's front"""
    c.lay('toes', col, 360, voxel=0.0055)
    for x, y, z, w in paws:
        for k in (-1, 1):
            c.tube([(x + k * w * 0.36, y - ln * 0.35, z), (x + k * w * 0.34, y + ln * 0.35, z - 0.016),
                    (x + k * w * 0.32, y + ln, z - 0.06)], r, rseg=6)
    c.rigid['toes'] = 'body'


def sit_body(c, HY, k=1.0, feet=True):
    """A sitting pet: pear body, round haunches with hind paws, straight front legs with proper paws, a soft neck."""
    c.blob((0, 0.52 * k, -0.08 * k), (0.47 * k, 0.5 * k, 0.44 * k))
    c.blob((0, 0.9 * k, 0.03 * k), (0.35 * k, 0.36 * k, 0.33 * k))
    c.blob((0, (HY + 0.9 * k) / 2, 0.02), (0.25 * k, 0.24 * k, 0.24 * k))
    for s, n in ((-1, 'L'), (1, 'R')):
        c.blob((s * 0.38 * k, 0.32 * k, -0.02 * k), (0.23 * k, 0.31 * k, 0.33 * k), rot=(0, 0, s * 8), group='haunch' + n)
        c.blob((s * 0.45 * k, 0.095 * k, 0.29 * k), (0.15 * k, 0.095 * k, 0.21 * k), rot=(0, s * 14, 0), group='foot' + n)
        c.capsule((s * 0.17 * k, 0.8 * k, 0.24 * k), (s * 0.165 * k, 0.17 * k, 0.34 * k), 0.135 * k, r2=0.118 * k, group='legF' + n)
        c.blob((s * 0.165 * k, 0.1 * k, 0.41 * k), (0.142 * k, 0.1 * k, 0.16 * k), group='legF' + n)


def sit_paws(k=1.0):
    return [(s * 0.165 * k, 0.09 * k, 0.565 * k, 0.14 * k) for s in (-1, 1)]


def sit_rig(c, HY, top, ears=(), tail=None):
    c.neck = (99, 99)
    c.bone('body', (0, 0.1, 0), (0, HY - 0.42, 0))
    c.bone('head', (0, HY - 0.42, 0.03), (0, top, 0.03), parent='body',
           region=lambda q: q.y > HY - 0.52 and c.owner(q) not in ('tail', 'tuft'))
    for n, pts, g in ears:
        c.chain('ear.' + n, pts, 'head', group=g)
    if tail:
        c.chain('tail', tail[0], 'body', group=tail[1])


def stripes_x(p, xs, w):
    """vertical bands at the given x centres, half-width w(y)"""
    return any(abs(p.x - x) < w for x in xs)


# =====================================================================================================
# LION / TIGER: one sitting big-cat body
# =====================================================================================================
def smile(c, F, W=0.24, y=-0.2, dip=0.09, r=0.022, name='mouth', col=INK, bone='head'):
    """A wide sculpted smile lying on the finished skin (ray-cast along the frame's front): for muzzles much wider than
    the code mouth. Returns the list its points are put into when the body exists (to hang teeth from)."""
    line = []
    dz = Vector(F.d((0, 0, 1)))

    def fn():
        for k in range(17):
            u = -1 + 2 * k / 16
            h = c.on_body(F.p((W * u, y - dip * (1 - u * u), 0)), dz)
            if h is not None:
                line.append(h)
        c.tube([tuple(h + dz * 0.004) for h in line], [r * (0.75 + 0.35 * math.sin(math.pi * k / (len(line) - 1))) for k in range(len(line))], rseg=8)
        for h in (line[0], line[-1]):
            c.blob(tuple(h), (r * 1.25,) * 3, group='c%d' % int(h.x * 1000))
    c.lay(name, col, 420, voxel=0.007)
    c.lazy[name] = fn
    c.rigid[name] = bone
    c.layer('skin')
    return line


def big_cat(kind, coat, tris, ez=0.02):
    """a sitting big cat: the shared pet body, a wide head with full cheeks, round ears, the tail up in an S at the side"""
    c = Fig(kind, coat, tris, voxel=0.015)
    HY = 1.5
    H = Frame((0, HY, 0.06))
    sit_body(c, HY, k=1.04)
    c.blob(H.p((0, 0.03, -0.02)), (0.59, 0.51, 0.5), group='head')
    c.mirror(lambda s: c.blob(H.p((s * 0.29, -0.17, 0.2)), (0.29, 0.23, 0.26), group='head'))   # cheeks
    c.mirror(lambda s: c.blob(H.p((s * 0.1, -0.19, 0.42)), (0.16, 0.13, 0.15), group='muzzle'))  # muzzle pads
    c.blob(H.p((0, -0.27, 0.38)), (0.15, 0.11, 0.14), group='muzzle')
    for s, n in ((-1, 'L'), (1, 'R')):
        c.blob(H.p((s * 0.42, 0.43, ez)), (0.185, 0.185, 0.11), rot=(0, 0, -s * 20), group='ear' + n)
        c.blob(H.p((s * 0.35, 0.3, ez - 0.02)), (0.13, 0.11, 0.1), group='ear' + n)
        c.paint(('in', s), H.p((s * 0.43, 0.43, ez + 0.1)), (0.11, 0.115, 0.1), ROSE, rot=(0, 0, -s * 20))
    tail = [(0.24, 0.24, -0.36), (0.62, 0.22, -0.4), (0.9, 0.44, -0.34), (0.9, 0.78, -0.28), (1.02, 1.02, -0.24)]
    c.curve(tail, [0.1, 0.095, 0.088, 0.08, 0.075], group='tail', per=7)
    return c, H, tail


def lion():
    c, H, tail = big_cat('prop_word_lion', mix(YELLOW, ORANGE, 0.22), 8000, ez=0.17)
    c.target_faces = 3600
    MANE, MANE_D = mix(BROWN, ORANGE, 0.12), dark(BROWN, 0.28)
    tip = Vector(tail[-1])
    c.blob(tuple(tip + Vector((0.02, 0.06, 0))), (0.13, 0.13, 0.12), group='tuft')
    c.blob(tuple(tip + Vector((0.06, 0.2, 0))), (0.07, 0.12, 0.07), rot=(0, 0, -20), group='tuft')
    c.paint_group('muzzle', CREAM)
    c.decal('chest', (0, 0.74), (0.25, 0.32, 0.3), lite(YELLOW, 0.55))
    c.paint_group('tuft', MANE_D)
    # the mane: two rings of fat pointed tufts that fan out round the whole face, the back ring darker and longer
    def ring(name, col, n, r0, r1, w, z, off, tf):
        c.lay(name, col, tf, voxel=0.013)
        c.blob(H.p((0, -0.02, z - 0.02)), (r0 + 0.1, r0 + 0.08, 0.2), group='disc')
        for i in range(n):
            a = TAU * (i + off) / n
            d = Vector((math.sin(a), math.cos(a) * 0.97, 0))
            pts = [Vector((0, -0.04, z)) + d * r for r in (r0 * 0.8, r0 * 1.12, r1)]
            c.curve([H.p(q) for q in pts], [w, w * 1.05, w * 0.3], group='m%d' % i, per=5)
    ring('mane2', MANE_D, 13, 0.62, 1.0, 0.2, -0.26, 0.5, 1700)
    ring('mane', MANE, 13, 0.58, 0.88, 0.17, -0.14, 0.0, 1900)
    c.lay('nose', dark(ROSE, 0.12), 300, voxel=0.008)
    c.blob(H.p((0, -0.065, 0.545)), (0.105, 0.06, 0.05), group='n')
    c.blob(H.p((0, -0.105, 0.56)), (0.05, 0.05, 0.035), group='n')
    toe_lines(c, sit_paws(1.04), dark(YELLOW, 0.4))
    c.layer('skin')
    sit_rig(c, H.o.y, 2.2, ears=[(n, [H.p((s * 0.35, 0.3, 0)), H.p((s * 0.48, 0.6, 0))], 'ear' + n) for s, n in ((-1, 'L'), (1, 'R'))],
            tail=(tail, ['tail', 'tuft']))
    c.bone('mane', H.p((0, -0.05, -0.15)), H.p((0, 0.55, -0.15)), parent='head', region=lambda q: c._cur in ('mane', 'mane2') and (Vector(q) - H.o).length > 0.7)
    c.rigid['nose'] = 'head'
    c.face(center=H.p((0, 0.06, 0)), radius=0.55, faceScale=FACE_S, eyeSize=EYE, fit=1, mouthY=-0.11)
    c.build()


def polyline_param(pts):
    """nearest-point parameter (0..1 by length) and distance to a polyline"""
    P = [Vector(q) for q in pts]
    L = [0.0]
    for a, b in zip(P, P[1:]):
        L.append(L[-1] + (b - a).length)
    tot = L[-1]
    def f(q):
        best = (1e9, 0.0)
        for i in range(len(P) - 1):
            d, t = seg_dist(q, P[i], P[i + 1])
            if d < best[0]:
                best = (d, (L[i] + t * (L[i + 1] - L[i])) / tot)
        return best
    return f


def tiger():
    c, H, tail = big_cat('prop_word_tiger', ORANGE, 8000)
    c.target_faces = 3300
    c.refine = (0.06, 1)
    c.paint_group('muzzle', WHITE)
    c.mirror(lambda s: c.decal('cheek', (s * 0.36, H.o.y - 0.26), (0.21, 0.13, 0.3), WHITE))
    c.decal('chest', (0, 0.76), (0.26, 0.36, 0.3), WHITE)
    # bold tapering stripes: bands that wrap in from the back and sides and end in points
    def wrap(p, ys, reach, w):
        a = abs(math.atan2(p.x, -(p.z + 0.04)))                 # 0 at the spine, pi at the front
        if a > reach:
            return False
        ww = w * (1 - (a / reach) ** 3)
        return any(abs(p.y - (y - 0.05 * a)) < ww for y in ys)
    c.paint_fn(lambda p, n: c.owner(p) == 'main' and p.y < 1.14 and wrap(p, (0.72, 0.9, 1.08), 2.15, 0.042), INK)
    c.paint_fn(lambda p, n: c.owner(p) in ('haunchL', 'haunchR') and abs(p.x) > 0.4 and (lambda u: any(abs(p.y - y - 0.12 * u) < 0.04 * (1 - (u / 0.3) ** 2) for y in (0.26, 0.42, 0.57)))(p.z + 0.02), INK)
    def head(p, n):
        if c.owner(p) != 'head':
            return False
        q = H.local(p)
        ax = abs(q.x)
        if q.z > -0.05 and q.y > 0.24:                          # three brow stripes, the middle one longest
            for x0, y0 in ((0.0, 0.27), (0.17, 0.33)):
                if abs(ax - x0) < 0.036 * min(1, (q.y - y0) / 0.1 + 0.2) and q.y > y0:
                    return True
        if ax > 0.4 and q.z > -0.32:                            # three on each cheek
            for y0 in (0.03, -0.11, -0.25):
                if abs(q.y - y0 - (ax - 0.4) * 0.3) < 0.034 * min(1.0, (ax - 0.4) / 0.1):
                    return True
        return False
    c.paint_fn(head, INK)
    c.paint_fn(lambda p, n: c.owner(p) in ('legFL', 'legFR') and abs(p.x) > 0.19 and any(abs(p.y - y) < 0.03 for y in (0.36, 0.52)), INK)
    c.lay('nose', dark(ROSE, 0.1), 300, voxel=0.008)
    c.blob(H.p((0, -0.065, 0.545)), (0.1, 0.06, 0.05), group='n')
    c.blob(H.p((0, -0.105, 0.56)), (0.05, 0.05, 0.035), group='n')
    c.rigid['nose'] = 'head'
    toe_lines(c, sit_paws(1.04), dark(ORANGE, 0.45))
    c.layer('skin')
    tp = polyline_param(tail)
    c.paint_fn(lambda p, n: c.owner(p) == 'tail' and (lambda d, t: t > 0.2 and (t > 0.93 or (t * 7.5) % 1 < 0.38))(*tp(p)), INK)
    sit_rig(c, H.o.y, 2.2, ears=[(n, [H.p((s * 0.35, 0.3, 0)), H.p((s * 0.48, 0.6, 0))], 'ear' + n) for s, n in ((-1, 'L'), (1, 'R'))],
            tail=(tail, 'tail'))
    c.face(center=H.p((0, 0.06, 0)), radius=0.55, faceScale=FACE_S, eyeSize=EYE, fit=1, mouthY=-0.11)
    c.build()


# =====================================================================================================
# ZEBRA / UNICORN: one standing pony on the shared chubby quadruped
# =====================================================================================================
def pony(kind, coat, tris):
    c = Fig(kind, coat, tris, voxel=0.015)
    H = Frame((0.48, 1.58, 0.2), yaw=26)
    quad_body(c, y=0.88, L=0.52, H=0.42, Z=0.4, head=H.o, neck_r=0.25)
    c.blob(H.p((0, 0.06, -0.02)), (0.43, 0.43, 0.42), group='head')
    c.blob(H.p((0, -0.22, 0.24)), (0.29, 0.23, 0.26), group='snout')
    ears = []
    for s, n in ((-1, 'L'), (1, 'R')):
        pts = [(s * 0.22, 0.36, -0.06), (s * 0.28, 0.54, -0.06), (s * 0.33, 0.76, -0.08)]
        c.curve([H.p(q) for q in pts], [0.13, 0.125, 0.035], group='ear' + n, flat=0.6, per=6)
        c.paint(('in', s), H.p((s * 0.27, 0.54, 0.06)), (0.06, 0.13, 0.09), ROSE, rot=H.rot((0, 0, s * -14)))
        ears.append((n, [H.p(pts[0]), H.p((s * 0.34, 0.8, -0.08))], 'ear' + n))
    return c, H, ears


def zebra():
    c, H, ears = pony('prop_word_zebra', WHITE, 8000)
    c.target_faces = 1900
    c.refine = (0.088, 2)
    MUZ = mix(INK, SLATE, 0.18)
    hoof_paint(c, MUZ)
    c.paint_group('snout', MUZ, only=lambda q: H.local(q).z > 0.12)
    # body: bold bands from the spine, each ending in a point above the tummy; three rings on every leg
    def body(p, n):
        if c.owner(p) != 'main':
            return False
        if p.x > 0.12 and p.y > 1.12:                            # the neck: its own bands, square to it
            t = (Vector(p) - Vector((0.2, 1.05, 0.04))).dot(Vector((0.45, 0.85, 0.2)).normalized())
            return (t / 0.23) % 1 < 0.48
        if p.x > 0.2:
            return False                                         # a plain white chest
        x = p.x + (1.1 * min(0.45, max(0.0, -0.2 - p.x)) - 0.1) * (p.y - 0.9)      # the bands lean back over the rump
        w = 0.52 * min(1.0, max(0.0, (p.y - 0.62) / 0.3)) ** 0.3       # blunt round ends: a needle tip only frays
        return abs(((x + 0.93) / 0.29) % 1 - 0.5) * 2 < w
    c.paint_fn(body, INK)
    c.paint_fn(lambda p, n: c.owner(p) in LEGS and any(abs(p.y - y) < 0.05 for y in (0.29, 0.49)), INK)
    # face: a fan of brow stripes and two on each cheek
    def head(p, n):
        if c.owner(p) != 'head':
            return False
        q = H.local(p)
        ax = abs(q.x)
        if q.z > -0.1 and q.y > 0.24 and ax < 0.24:
            return ax < 0.036 or abs(ax - 0.16) < 0.036
        return ax > 0.32 and q.z > -0.4 and any(abs(q.y - y - (ax - 0.32) * 0.3) < 0.036 for y in (0.08, -0.11))
    c.paint_fn(head, INK)
    for s, n in ((-1, 'L'), (1, 'R')):
        c.paint_group('ear' + n, INK, only=lambda q: H.local(q).y > 0.66)
    c.mirror(lambda s: c.paint(('nost', s), H.p((s * 0.11, -0.15, 0.47)), (0.036, 0.042, 0.08), SLATE, rot=H.rot()))
    # an upright brush of a mane, striped, from the brow down the neck
    c.lay('mane', WHITE, 620, voxel=0.013)
    a, b = Vector(H.p((0, 0.5, 0.02))), Vector((-0.04, 1.32, 0.0))
    crest = [a, Vector(H.p((-0.04, 0.42, -0.34))), a.lerp(b, 0.62) + Vector((-0.12, 0.05, 0)), b]
    c.curve([tuple(q + Vector((-0.02, 0.07, 0))) for q in crest], [0.12, 0.155, 0.15, 0.08], group='crest', per=8)
    mp = polyline_param(crest)
    c.paint_fn(lambda p, n: (mp(p)[1] * 5) % 1 < 0.5, INK)
    c.layer('skin')
    tail = [(-0.68, 1.1, 0), (-0.88, 0.96, 0.02), (-0.93, 0.7, 0.05), (-0.93, 0.48, 0.07)]
    c.curve(tail[:3], [0.065, 0.06, 0.055], group='tail', per=6)
    c.blob(tail[3], (0.115, 0.18, 0.11), group='tuft')
    c.paint_group('tuft', INK)
    smile(c, Frame(H.p((0, 0, 0)), yaw=H.yaw), W=0.12, y=-0.25, dip=0.06, r=0.02, col=lite(MUZ, 0.75))
    quad_rig(c, H, 0.43, body_y=0.88, ears=ears, tail=(tail, ['tail', 'tuft']), top=0.8)
    c.bone('mane', (0.0, 1.3, 0.0), H.p((0, 0.62, -0.1)), parent='head', region=lambda q: c._cur == 'mane' and q.y > 1.45)
    c.face(center=H.p((0, 0.1, 0)), radius=0.45, faceScale=FACE_S, eyeSize=EYE, mouth=0, yaw=H.yaw)
    c.build()


def unicorn():
    c, H, ears = pony('prop_word_unicorn', WHITE, 8000)
    c.target_faces = 3200
    hoof_paint(c, PINK)
    c.paint_group('snout', lite(ROSE, 0.55), only=lambda q: H.local(q).z > 0.12)
    c.mirror(lambda s: c.paint(('nost', s), H.p((s * 0.1, -0.14, 0.47)), (0.03, 0.034, 0.07), dark(ROSE, 0.15), rot=H.rot()))
    # the horn: a fat golden twist standing up out of the brow
    c.lay('horn', YELLOW, 700, voxel=0.008)
    base, tip = Vector(H.p((0, 0.42, 0.16))), Vector(H.p((0, 1.0, 0.34)))
    ax = (tip - base).normalized(); ln = (tip - base).length
    c.capsule(tuple(base), tuple(tip - ax * 0.03), 0.1, r2=0.03, group='hornc')
    side = ax.cross(Vector((1, 0, 0))).normalized(); up2 = ax.cross(side)
    pts = []
    for i in range(41):
        t = i / 40
        a, r = t * TAU * 2.6, 0.1 * (1 - t) + 0.03 * t
        pts.append(tuple(base + ax * (ln * t * 0.92) + (side * math.cos(a) + up2 * math.sin(a)) * r))
    c.tube(pts, [0.034 * (1 - 0.6 * i / 40) for i in range(41)], rseg=8)
    # rainbow mane: a swoop over the brow and three long curls falling down the near side of the neck, one per colour
    locks = [('mane', PINK, [H.p((-0.02, 0.44, 0.06)), H.p((0.17, 0.47, 0.25)), H.p((0.36, 0.3, 0.27)), H.p((0.42, 0.14, 0.2))], [0.1, 0.125, 0.095, 0.035]),
             ('mane', PINK, [H.p((-0.04, 0.46, 0.0)), H.p((-0.36, 0.42, -0.06)), H.p((-0.53, 0.08, 0.0)), H.p((-0.44, -0.26, 0.1))], [0.11, 0.17, 0.16, 0.05]),
             ('mane2', PURPLE, [H.p((-0.05, 0.42, -0.22)), H.p((-0.46, 0.26, -0.26)), H.p((-0.68, -0.16, -0.14)), H.p((-0.56, -0.54, 0.02))], [0.13, 0.17, 0.165, 0.05]),
             ('mane3', SKY, [H.p((-0.06, 0.3, -0.38)), H.p((-0.52, 0.02, -0.46)), H.p((-0.84, -0.38, -0.34)), H.p((-0.8, -0.68, -0.12))], [0.14, 0.17, 0.16, 0.045])]
    for i, (nm, col, L, R) in enumerate(locks):
        c.lay(nm, col, 760, voxel=0.011)
        c.curve(L, R, group='lock%d' % i, per=7)
    # the tail: the same three colours, a big soft plume that kicks out at the tip
    T0 = (-0.66, 1.12, 0.0)
    for nm, col, L in (('tail3', SKY, [T0, (-0.96, 1.14, -0.08), (-1.14, 0.82, -0.08), (-1.2, 0.5, -0.04)]),
                       ('tail2', PURPLE, [T0, (-0.9, 1.08, 0.02), (-1.02, 0.72, 0.04), (-1.06, 0.36, 0.08)]),
                       ('tail1', PINK, [T0, (-0.82, 0.98, 0.1), (-0.9, 0.64, 0.14), (-0.88, 0.3, 0.2)])):
        c.lay(nm, col, 560, voxel=0.011)
        c.curve(L, [0.09, 0.14, 0.135, 0.04], group=nm, per=7)
    c.layer('skin')
    quad_rig(c, H, 0.43, body_y=0.88, ears=ears, top=1.05)
    TL = lambda q: c._cur in ('tail1', 'tail2', 'tail3')
    c.chain('tail', [T0, (-0.93, 1.02, 0.02), (-1.02, 0.7, 0.04), (-1.04, 0.36, 0.08)], 'body', region=TL)
    c.bone('mane', H.p((-0.3, 0.35, -0.15)), H.p((-0.62, -0.5, -0.05)), parent='head',
           region=lambda q: c._cur in ('mane', 'mane2', 'mane3') and H.local(q).x < -0.36 and H.local(q).y < 0.3)
    c.rigid['horn'] = 'head'
    c.face(center=H.p((0, 0.1, 0)), radius=0.45, faceScale=FACE_S, eyeSize=EYE, fit=1, yaw=H.yaw, mouthY=-0.13)
    c.build()


# =====================================================================================================
# GIRAFFE: 3.0 tall before fit
# =====================================================================================================
def giraffe():
    c = Fig('prop_word_giraffe', YELLOW, 8000, voxel=0.017, outline=0.032)
    c.target_faces = 3400
    c.refine = (0.06, 1)
    PATCH = mix(ORANGE, BROWN, 0.45)
    quad_body(c, x0=-0.12, y=1.24, L=0.44, H=0.37, Z=0.35, legx=0.3, legz=0.18, leg_r=0.125, neck=False)
    NA, NM, NB = Vector((0.24, 1.5, 0.0)), Vector((0.42, 2.1, 0.03)), Vector((0.56, 2.62, 0.06))
    c.capsule(tuple(NA), tuple(NM), 0.21, r2=0.17)
    c.capsule(tuple(NM), tuple(NB), 0.17, r2=0.15)
    H = Frame((0.6, 2.72, 0.1), yaw=28)
    c.blob(H.p((0, 0.02, -0.04)), (0.4, 0.37, 0.37), group='head')
    c.blob(H.p((0, -0.14, 0.2)), (0.3, 0.24, 0.3), group='head')
    c.blob(H.p((0, -0.22, 0.34)), (0.24, 0.18, 0.21), group='snout')
    for s, n in ((-1, 'L'), (1, 'R')):
        c.blob(H.p((s * 0.4, 0.14, -0.08)), (0.17, 0.07, 0.08), rot=H.rot((0, 0, s * 18)), group='ear' + n)
        c.capsule(H.p((s * 0.14, 0.2, -0.08)), H.p((s * 0.17, 0.48, -0.1)), 0.05, group='horn' + n)
        c.blob(H.p((s * 0.17, 0.52, -0.1)), (0.085, 0.085, 0.085), group='knob' + n)
    # short mane line down the back of the neck
    c.lay('mane', mix(BROWN, ORANGE, 0.25), 900, voxel=0.01)
    c.curve([(0.42, 2.66, -0.12), (0.32, 2.3, -0.12), (0.18, 1.86, -0.12), (0.06, 1.56, -0.1)], [0.06, 0.07, 0.07, 0.05], group='mn', flat=0.6)
    c.layer('skin')
    tail = [(-0.62, 1.42, 0), (-0.72, 1.2, 0.02), (-0.76, 0.96, 0.04)]
    c.curve(tail, [0.045, 0.045, 0.045], group='tail')
    c.blob((-0.77, 0.86, 0.04), (0.07, 0.12, 0.07), group='tuft')
    # patches: rounded orange-brown shapes on a jittered hex grid, seen from the side (x, y), with yellow gaps
    rnd = random.Random(5)
    cents = []
    for iy in range(16):
        for ix in range(-6, 7):
            cents.append((ix * 0.22 + (0.11 if iy % 2 else 0) + rnd.uniform(-0.025, 0.025), 0.5 + iy * 0.19 + rnd.uniform(-0.02, 0.02),
                          rnd.uniform(0.075, 0.088), rnd.uniform(0, 3)))
    def patch(p, n):
        g = c.owner(p)
        if g != 'main' or p.y < 1.02:
            return False                     # body and neck only: the slim legs stay clean yellow
        if g == 'main' and p.y > 2.5:
            return False
        for cx, cy, r, ph in cents:
            dx, dy = p.x - cx, p.y - cy
            if abs(dx) < 0.11 and abs(dy) < 0.11:
                a = math.atan2(dy, dx)
                rr = r * (1 + 0.12 * math.sin(3 * a + ph))
                if dx * dx + dy * dy < rr * rr:
                    return True
        return False
    c.paint_fn(patch, PATCH)
    c.paint_group('snout', lite(TAN, 0.2))
    c.paint_group(['hornL', 'hornR'], YELLOW)
    c.paint_group(['knobL', 'knobR', 'tuft'], dark(BROWN, 0.1))
    hoof_paint(c, dark(BROWN, 0.1))
    c.mirror(lambda s: c.paint(('nost', s), H.p((s * 0.09, -0.15, 0.5)), (0.035, 0.045, 0.07), BROWN, rot=H.rot()))
    for s, n in ((-1, 'L'), (1, 'R')):
        c.paint_fn(lambda p, nn, n=n: c.owner(p) == 'ear' + n and (H.M.transposed() @ nn).z > 0.3, ROSE)
    # rig: body, neck.1, neck.2, head
    c.neck = (2.45, 2.6)
    c.bone('body', (-0.12, 0.4, 0), (-0.12, 1.45, 0))
    c.bone('neck.1', tuple(NA), tuple(NM), parent='body', region=lambda q: q.y > 1.48 and q.x > 0.0)
    c.bone('neck.2', tuple(NM), tuple(NB), parent='neck.1', region=lambda q: q.y > 1.95 and q.x > 0.15)
    c.bone('head', (H.o.x - 0.04, 2.5, H.o.z), (H.o.x - 0.04, 3.2, H.o.z), parent='neck.2', region=lambda q: q.y > 2.42)
    for s, n in ((-1, 'L'), (1, 'R')):
        c.bone('ear.%s.1' % n, H.p((s * 0.26, 0.12, -0.08)), H.p((s * 0.55, 0.18, -0.08)), parent='head', group='ear' + n)
    c.chain('tail', [tail[0], tail[2], (-0.77, 0.76, 0.04)], 'body', group=['tail', 'tuft'])
    c.face(center=H.p((0, 0.04, 0)), radius=0.46, faceScale=FACE_S, eyeSize=EYE, fit=1, yaw=H.yaw, mouthY=-0.09)
    c.build()


# =====================================================================================================
# HIPPO
# =====================================================================================================
def hippo():
    BODY = mix(PURPLE, GREY, 0.42)
    c = Fig('prop_word_hippo', BODY, 7000, voxel=0.016)
    c.target_faces = 4400
    H = Frame((0.5, 1.02, 0.24), yaw=24)
    quad_body(c, x0=-0.2, y=0.68, L=0.6, H=0.5, Z=0.48, legx=0.36, legz=0.25, leg_r=0.17, neck=False)
    c.capsule((0.1, 0.85, 0.04), H.p((0, 0.0, -0.2)), 0.4, r2=0.36)
    c.blob(H.p((0, 0.17, -0.04)), (0.43, 0.38, 0.4), group='head')
    # the enormous square muzzle, wider than the head
    for sx in (-1, 1):
        c.blob(H.p((sx * 0.25, -0.06, 0.32)), (0.27, 0.24, 0.28), group='muzzle')
        c.blob(H.p((sx * 0.24, -0.27, 0.27)), (0.28, 0.21, 0.27), group='muzzle')
        c.blob(H.p((sx * 0.19, 0.13, 0.46)), (0.12, 0.09, 0.1), group='nos%d' % sx)     # nostril bumps on top
    c.blob(H.p((0, -0.17, 0.32)), (0.36, 0.3, 0.27), group='muzzle')
    ears = []
    for s, n in ((-1, 'L'), (1, 'R')):
        c.blob(H.p((s * 0.32, 0.5, -0.12)), (0.12, 0.13, 0.075), rot=H.rot((0, 0, -s * 20)), group='ear' + n)
        c.paint(('in', s), H.p((s * 0.325, 0.51, -0.03)), (0.07, 0.08, 0.07), ROSE, rot=H.rot((0, 0, -s * 20)))
        ears.append((n, [H.p((s * 0.28, 0.4, -0.12)), H.p((s * 0.36, 0.64, -0.12))], 'ear' + n))
    tail = [(-0.84, 0.82, 0), (-1.0, 0.76, 0.02), (-1.04, 0.62, 0.04)]
    c.curve(tail, [0.07, 0.06, 0.055], group='tail', per=5)
    c.paint_group('muzzle', lite(mix(BODY, ROSE, 0.45), 0.25), only=lambda q: H.local(q).z > 0.14)
    c.mirror(lambda s: c.paint(('nost', s), H.p((s * 0.19, 0.16, 0.55)), (0.05, 0.04, 0.06), dark(BODY, 0.55), rot=H.rot()))
    for x in (0.19, -0.59):                                    # cream toenails on every foot
        for z in (0.28, -0.28):
            for k in (-1, 0, 1):
                c.paint('nail', (x + 0.055 * k * 1.7, 0.05, z + (0.2 if z > 0 else -0.2) - abs(k) * 0.02), (0.042, 0.05, 0.06), CREAM)
    line = smile(c, H, W=0.32, y=-0.13, dip=0.1, r=0.024)
    c.lay('teeth', WHITE, 360, voxel=0.008)
    def teeth():
        for k in (4, 12):
            c.blob(tuple(line[k] + Vector((0, -0.055, 0)) + Vector(H.d((0, 0, 0.0)))), (0.055, 0.07, 0.045), group='t%d' % k)
    c.lazy['teeth'] = teeth
    c.rigid['teeth'] = 'head'
    c.layer('skin')
    quad_rig(c, H, 0.45, body_y=0.68, x0=-0.2, ears=ears, tail=(tail, 'tail'), top=0.7)
    c.weight_rules['head'] = lambda q: (Vector(q) - H.o).length < 0.95 and q.x > 0.05 and q.y > 0.5
    c.face(center=H.p((0, 0.22, -0.02)), radius=0.44, faceScale=FACE_S, eyeSize=EYE, mouth=0, yaw=H.yaw, eyeX=0.42)
    c.build()


# =====================================================================================================
# KANGAROO
# =====================================================================================================
def kangaroo():
    BODY = mix(WOOD, TAN, 0.25)
    c = Fig('prop_word_kangaroo', BODY, 8000, voxel=0.015)
    c.target_faces = 4400
    HY = 1.72
    H = Frame((0, HY, 0.1))
    for s, n in ((-1, 'L'), (1, 'R')):                          # huge long feet, big springy thighs
        c.blob((s * 0.3, 0.09, 0.26), (0.155, 0.09, 0.4), rot=(0, s * 10, 0), group='foot' + n)
        c.blob((s * 0.33, 0.44, 0.0), (0.24, 0.34, 0.34), rot=(-18, 0, s * 8), group='thigh' + n)
    c.blob((0, 0.7, -0.04), (0.42, 0.5, 0.38))
    c.blob((0, 1.1, 0.02), (0.29, 0.34, 0.27))
    c.blob((0, 1.34, 0.05), (0.21, 0.2, 0.2))
    tail = [(0.14, 0.42, -0.28), (0.56, 0.2, -0.42), (0.94, 0.12, -0.3), (1.2, 0.2, -0.1)]
    c.curve(tail, [0.24, 0.17, 0.12, 0.075], group='tail', per=7)
    for s, n in ((-1, 'L'), (1, 'R')):
        c.capsule((s * 0.26, 1.18, 0.1), (s * 0.31, 0.98, 0.3), 0.085, r2=0.075, group='arm' + n)
        c.blob((s * 0.29, 0.95, 0.36), (0.085, 0.08, 0.085), group='arm' + n)
    c.blob(H.p((0, 0.04, -0.02)), (0.46, 0.41, 0.41), group='head')
    c.blob(H.p((0, -0.16, 0.26)), (0.25, 0.18, 0.24), group='snout')
    ears = []
    for s, n in ((-1, 'L'), (1, 'R')):
        pts = [(s * 0.22, 0.32, -0.04), (s * 0.33, 0.6, -0.04), (s * 0.42, 0.86, -0.06)]
        c.curve([H.p(q) for q in pts], [0.11, 0.14, 0.045], group='ear' + n, flat=0.55, per=7)
        c.paint(('in', s), H.p((s * 0.33, 0.6, 0.06)), (0.07, 0.2, 0.1), ROSE, rot=(0, 0, -s * 20))
        ears.append((n, [H.p(pts[0]), H.p(pts[1]), H.p((s * 0.44, 0.92, -0.06))], 'ear' + n))
    c.paint_group('snout', CREAM, only=lambda q: H.local(q).z > 0.1)
    c.decal('tummy', (0, 0.84), (0.27, 0.46, 0.4), CREAM)
    c.paint_group(['armL', 'armR'], dark(BODY, 0.3), only=lambda q: q.y < 0.99 and q.z > 0.27)
    c.paint_group(['footL', 'footR'], dark(BODY, 0.3), only=lambda q: q.z > 0.46)
    # the pouch: a proper pocket with a rolled rim, and the joey looking out over it
    c.lay('pouch', lite(CREAM, 0.25), 1000, voxel=0.011)
    c.blob((0, 0.56, 0.26), (0.3, 0.24, 0.17), group='pouch')
    c.curve([(-0.27, 0.72, 0.24), (-0.16, 0.71, 0.39), (0.0, 0.7, 0.44), (0.16, 0.71, 0.39), (0.27, 0.72, 0.24)], [0.045] * 5, group='rim', per=6)
    JY = 0.86
    J = Frame((0, JY, 0.42))
    c.lay('joey', lite(BODY, 0.22), 1100, voxel=0.009)
    c.blob(J.p((0, 0, 0)), (0.185, 0.165, 0.155), group='jh')
    c.blob(J.p((0, -0.06, 0.12)), (0.1, 0.07, 0.08), group='js')
    for s in (-1, 1):
        c.curve([J.p((s * 0.09, 0.1, 0.0)), J.p((s * 0.13, 0.21, 0.0)), J.p((s * 0.17, 0.31, 0.0))], [0.05, 0.06, 0.02], group='je%d' % s, flat=0.7, per=5)
        c.paint(('ji', s), J.p((s * 0.13, 0.21, 0.05)), (0.03, 0.075, 0.05), ROSE, rot=(0, 0, -s * 20))
        c.blob(J.p((s * 0.13, -0.13, 0.1)), (0.055, 0.045, 0.055), group='jp%d' % s)      # paws over the rim
    c.paint_group('js', CREAM)
    c.lay('joeyeyes', INK, 420, voxel=0.0055)
    for s in (-1, 1):
        c.blob(J.p((s * 0.075, 0.025, 0.145)), (0.028, 0.034, 0.02), group='e%d' % s)
    c.blob(J.p((0, -0.035, 0.2)), (0.036, 0.026, 0.02), group='n')
    c.lay('nose', INK, 260, voxel=0.007)
    c.blob(H.p((0, -0.08, 0.475)), (0.09, 0.06, 0.05), group='n')
    c.layer('skin')
    c.neck = (99, 99)
    c.bone('body', (0, 0.2, 0), (0, 1.3, 0))
    c.bone('head', (0, 1.38, 0.08), (0, 2.5, 0.08), parent='body', region=lambda q: q.y > 1.36)
    for n, pts, g in ears:
        c.chain('ear.' + n, pts, 'head', group=g)
    for s, n in ((-1, 'L'), (1, 'R')):
        c.bone('arm.' + n, (s * 0.26, 1.18, 0.1), (s * 0.3, 0.93, 0.36), parent='body', group='arm' + n)
    c.chain('tail', tail, 'body', group='tail')
    c.bone('joey', (0, 0.62, 0.42), (0, 1.1, 0.42), parent='body', region=lambda q: c._cur in ('joey', 'joeyeyes'))
    c.rigid.update(joeyeyes='joey', joey='joey', pouch='body', nose='head')
    c.face(center=H.p((0, 0.08, 0)), radius=0.46, faceScale=FACE_S, eyeSize=EYE, fit=1, mouthY=-0.11)
    c.build()


# =====================================================================================================
# KOALA / PANDA: one sitting bear figure
# =====================================================================================================
def sit_bear(kind, coat, tris, HY=1.48):
    c = Fig(kind, coat, tris, voxel=0.015)
    H = Frame((0, HY, 0.04))
    c.blob((0, 0.6, -0.04), (0.54, 0.56, 0.48))
    c.blob((0, 0.98, 0.0), (0.4, 0.3, 0.36))
    for s, n in ((-1, 'L'), (1, 'R')):
        c.capsule((s * 0.3, 0.3, 0.12), (s * 0.34, 0.2, 0.42), 0.17, group='leg' + n)
        c.blob((s * 0.35, 0.2, 0.5), (0.16, 0.17, 0.11), group='leg' + n)
    c.blob(H.p((0, 0, 0)), (0.58, 0.5, 0.5), group='head')
    c.mirror(lambda s: c.blob(H.p((s * 0.26, -0.16, 0.24)), (0.26, 0.2, 0.24), group='head'))
    return c, H


def koala():
    c, H = sit_bear('prop_word_koala', GREY, 7000)
    # big round fluffy ears, white fluff inside
    for s, n in ((-1, 'L'), (1, 'R')):
        c.blob(H.p((s * 0.56, 0.32, -0.06)), (0.3, 0.29, 0.13), rot=(0, 0, -s * 15), group='ear' + n)
        c.blob(H.p((s * 0.4, 0.22, -0.04)), (0.14, 0.12, 0.1), group='ear' + n)
    # arms hugging the branch
    BR0, BR1 = Vector((-0.5, 0.26, 0.56)), Vector((0.46, 1.2, 0.5))
    bd = (BR1 - BR0).normalized()
    for s, n, t in ((-1, 'L', 0.62), (1, 'R', 0.36)):
        hand = BR0 + bd * ((BR1 - BR0).length * t) + Vector((0, 0.0, 0.08))
        sh = Vector((s * 0.36, 1.02, 0.12))
        c.capsule(tuple(sh), tuple(hand), 0.13, r2=0.12, group='arm' + n)
        c.blob(tuple(hand + Vector((0, 0, 0.02))), (0.13, 0.12, 0.12), group='arm' + n)
    c.lay('fluff', WHITE, 900, voxel=0.01)
    rnd = random.Random(3)
    for s in (-1, 1):
        for k in range(6):
            a = TAU * k / 6 + 0.3
            c.blob(H.p((s * 0.58 + math.cos(a) * 0.13, 0.32 + math.sin(a) * 0.12, 0.04)), (0.085, 0.085, 0.07), group='f%d%d' % (s, k))
        c.blob(H.p((s * 0.58, 0.32, 0.04)), (0.12, 0.12, 0.07), group='fc%d' % s)
    # big oval ink nose
    c.lay('nose', INK, 500, voxel=0.008)
    c.blob(H.p((0, -0.05, 0.5)), (0.125, 0.165, 0.1), group='n')
    # the branch with leaves
    c.lay('branch', BROWN, 900, voxel=0.011)
    c.capsule(tuple(BR0), tuple(BR1), 0.08, group='br')
    c.capsule(tuple(BR0.lerp(BR1, 0.7)), tuple(BR0.lerp(BR1, 0.7) + Vector((0.2, 0.18, 0.04))), 0.05, group='tw')
    c.paint_fn(lambda p, n: any(abs((Vector(p) - BR0).dot(bd) - t) < 0.02 for t in (0.3, 0.55, 0.85)), dark(BROWN, 0.25))
    c.lay('leaves', GREEN, 900, voxel=0.009)
    tipA = BR1 + bd * 0.05
    tipB = BR0.lerp(BR1, 0.7) + Vector((0.2, 0.18, 0.04))
    tipC = BR0.lerp(BR1, 0.12)
    for i, (base, ang) in enumerate(((tipA, 35), (tipA, -15), (tipA, 85), (tipB, 60), (tipB, 120), (tipC, 210), (tipC, 250))):
        a = math.radians(ang)
        d = Vector((math.cos(a), math.sin(a), 0.2)).normalized()
        c.blob(tuple(base + d * 0.15), (0.16, 0.06, 0.035), rot=(0, 0, ang), group='l%d' % i)
    c.paint_fn(lambda p, n: c.owner(p) in ('l1', 'l4', 'l6'), LEAF)
    c.layer('skin')
    c.paint(('chest',), (0.0, 0.8, 0.45), (0.3, 0.34, 0.3), WHITE, only=lambda p: c.owner(p) == 'main')
    c.mirror(lambda s: c.paint(('earin', s), H.p((s * 0.58, 0.32, 0.1)), (0.22, 0.21, 0.1), lite(GREY, 0.5), only=lambda p: True))
    c.neck = (1.0, 1.12)
    c.bone('body', (0, 0.1, 0), (0, 1.0, 0))
    c.bone('head', (0, 1.06, 0.04), (0, 2.2, 0.04), parent='body', region=lambda q: q.y > 1.04 and not c.owner(q).startswith('arm'))
    for s, n in ((-1, 'L'), (1, 'R')):
        c.bone('ear.%s.1' % n, H.p((s * 0.38, 0.2, -0.05)), H.p((s * 0.75, 0.45, -0.05)), parent='head',
               region=lambda q, s=s: (c._cur in ('skin', 'fluff')) and H.local(q).x * s > 0.42 and H.local(q).y > 0.1)
    c.rigid['nose'] = 'head'
    c.rigid['branch'] = 'body'
    c.rigid['leaves'] = 'body'
    c.face(center=H.p((0, 0.06, 0)), radius=FACE_R, faceScale=FACE_S, eyeSize=EYE, fit=1, eyeX=0.42, mouthY=-0.03)
    c.build()


def panda():
    c, H = sit_bear('prop_word_panda', WHITE, 7000)
    for s, n in ((-1, 'L'), (1, 'R')):
        c.blob(H.p((s * 0.44, 0.4, -0.04)), (0.17, 0.16, 0.11), rot=(0, 0, -s * 20), group='ear' + n)
        c.blob(H.p((s * 0.36, 0.3, -0.04)), (0.12, 0.1, 0.09), group='ear' + n)
    # arms: the right paw holds the bamboo up, the left rests on the tummy
    STK0, STK1 = Vector((0.5, 0.18, 0.46)), Vector((0.62, 2.0, 0.34))
    sd = (STK1 - STK0).normalized()
    hand = STK0 + sd * 0.86 + Vector((-0.04, 0, 0.06))
    c.capsule((0.38, 1.02, 0.1), tuple(hand), 0.14, r2=0.13, group='armR')
    c.blob(tuple(hand), (0.14, 0.13, 0.13), group='armR')
    c.capsule((-0.38, 1.02, 0.1), (-0.3, 0.62, 0.42), 0.14, r2=0.13, group='armL')
    c.blob((-0.28, 0.6, 0.44), (0.14, 0.13, 0.13), group='armL')
    # bamboo: a green cane with darker node rings and two leaves at the top
    c.lay('bamboo', GREEN, 1000, voxel=0.01)
    c.capsule(tuple(STK0), tuple(STK1), 0.065, group='cane')
    L = (STK1 - STK0).length
    c.paint_fn(lambda p, n: any(abs((Vector(p) - STK0).dot(sd) - t) < 0.022 for t in (L * 0.18, L * 0.42, L * 0.66, L * 0.88)), LEAF)
    for i, (ang, z) in enumerate(((35, 0.04), (150, -0.02))):
        a = math.radians(ang)
        base = STK0 + sd * (L * 0.8)
        d = Vector((math.cos(a), math.sin(a) * 0.5, 0.1)).normalized()
        c.blob(tuple(base + d * 0.2), (0.21, 0.065, 0.03), rot=(0, 0, ang * 0.3 if ang < 90 else 180 - (180 - ang) * 0.3), group='lf%d' % i)
    c.paint_fn(lambda p, n: c.owner(p) in ('lf0', 'lf1'), LEAF)
    c.layer('skin')
    # ink: ears, arms, legs, shoulder band, eye patches; a little ink nose
    c.paint_group(['earL', 'earR', 'armL', 'armR', 'legL', 'legR'], INK)
    c.paint_fn(lambda p, n: c.owner(p) == 'main' and 0.92 < p.y < 1.18 + 0.0 and (abs(p.x) > 0.22 or p.z < 0.0) and p.y > 0.92 + 0.14 * max(0, p.z) * 0, INK)
    c.paint_fn(lambda p, n: c.owner(p) in ('legL', 'legR') and p.z > 0.58, lite(INK, 0.3))
    for s in (-1, 1):
        c.paint(('patch', s), H.p((s * 0.22, 0.04, 0.46)), (0.13, 0.17, 0.2), INK, rot=(0, 0, s * 28))
    c.paint(('nose',), H.p((0, -0.11, 0.52)), (0.08, 0.055, 0.08), INK)
    c.neck = (1.0, 1.12)
    c.bone('body', (0, 0.1, 0), (0, 1.0, 0))
    c.bone('head', (0, 1.06, 0.04), (0, 2.2, 0.04), parent='body', region=lambda q: q.y > 1.04 and c.owner(q) not in ('armL', 'armR'))
    for s, n in ((-1, 'L'), (1, 'R')):
        c.bone('ear.%s.1' % n, H.p((s * 0.36, 0.3, -0.04)), H.p((s * 0.52, 0.55, -0.04)), parent='head', group='ear' + n)
    c.bone('arm.L', (-0.38, 1.02, 0.1), (-0.28, 0.6, 0.44), parent='body', group='armL')
    c.rigid['bamboo'] = 'body'
    c.face(center=H.p((0, 0.04, 0)), radius=FACE_R, faceScale=FACE_S, eyeSize=EYE * 1.08, fit=1, mouthY=-0.02)
    c.build()


# =====================================================================================================
# PENGUIN
# =====================================================================================================
def penguin():
    NAVY = mix(INK, BLUE, 0.28)
    c = Fig('prop_word_penguin', NAVY, 6000, voxel=0.015)
    HY = 1.5
    c.blob((0, 0.96, 0), (0.62, 0.84, 0.56))
    c.blob((0, 0.64, 0.04), (0.6, 0.48, 0.54))
    c.blob((0, HY, 0.02), (0.5, 0.48, 0.48))
    # flipper wings out to the sides
    c.lay('wings', NAVY, 900, voxel=0.01)
    for s, n in ((-1, 'L'), (1, 'R')):
        c.blob((s * 0.68, 0.92, 0.02), (0.11, 0.36, 0.2), rot=(0, 0, s * 38), group='w' + n)
        c.blob((s * 0.6, 1.08, 0.0), (0.12, 0.18, 0.2), rot=(0, 0, s * 30), group='w' + n)
    c.layer('feet' if False else 'skin')
    c.lay('feet', ORANGE, 700, voxel=0.01)
    for s in (-1, 1):
        c.blob((s * 0.24, 0.06, 0.36), (0.19, 0.06, 0.22), rot=(0, s * 12, 0), group='f%d' % s)
        for k in (-1, 1):
            c.blob((s * 0.24 + k * 0.1, 0.06, 0.52), (0.08, 0.06, 0.09), group='f%d' % s)
    c.lay('beak', ORANGE, 300, voxel=0.007)
    c.blob((0, HY - 0.1, 0.5), (0.16, 0.095, 0.12), group='b')
    c.blob((0, HY - 0.12, 0.62), (0.095, 0.065, 0.1), group='b')
    c.layer('skin')
    # white front + heart-shaped face, yellow cheek patches
    c.decal('front', (0, 0.72), (0.46, 0.62, 0.4), WHITE)
    for s in (-1, 1):
        c.decal(('face', s), (s * 0.17, HY + 0.02), (0.26, 0.3, 0.4), WHITE)
    c.decal('chin', (0, HY - 0.22), (0.26, 0.2, 0.4), WHITE)
    c.mirror(lambda s: c.paint_fn(lambda p, n, s=s: ell((s * 0.47, HY - 0.16, 0.16), (0.2, 0.17, 0.11), (0, 0, s * 25))(p), YELLOW))
    c.neck = (1.08, 1.2)
    c.bone('body', (0, 0.1, 0), (0, 1.1, 0))
    c.bone('head', (0, 1.14, 0.02), (0, 2.1, 0.02), parent='body', region=lambda q: q.y > 1.08 and c._cur != 'wings')
    for s, n in ((-1, 'L'), (1, 'R')):
        c.bone('wing.' + n, (s * 0.52, 1.18, 0.0), (s * 0.86, 0.66, 0.02), parent='body', region=lambda q, n=n, s=s: c._cur == 'wings' and q.x * s > 0)
    c.rigid['beak'] = 'head'
    c.rigid['feet'] = 'body'
    c.face(center=(0, HY + 0.02, 0.02), radius=0.52, faceScale=FACE_S, eyeSize=EYE, mouth=0)
    c.build()


# =====================================================================================================
# CROCODILE (along x, front +x)
# =====================================================================================================
def face_eyes(C, R, yaw, eyeX=0.36, eyeY=0.12, fs=FACE_S):
    M = Ry(yaw)
    ex, ey = eyeX * R, eyeY * R
    z = math.sqrt(max(0, R * R - ex * ex - ey * ey))
    return [Vector(C) + M @ (Vector((sx * ex, ey, z)) * fs) for sx in (-1, 1)]


def crocodile():
    c = Fig('prop_word_crocodile', GREEN, 7500, voxel=0.015, outline=0.03)
    c.target_faces = 4000
    # body + tail curling a little toward the camera
    c.blob((-0.15, 0.4, 0), (0.62, 0.3, 0.38))
    c.blob((0.3, 0.44, 0), (0.36, 0.28, 0.32))
    tail = [(-0.6, 0.38, 0.0), (-0.98, 0.3, 0.14), (-1.18, 0.2, 0.46), (-1.08, 0.13, 0.8)]
    c.curve(tail, [0.27, 0.19, 0.13, 0.08], group='tail')
    # head: skull, long upper snout, lower jaw (its own group: the jaw bone opens it)
    c.blob((0.72, 0.5, 0), (0.3, 0.26, 0.3), group='head')
    c.blob((1.18, 0.5, 0), (0.5, 0.13, 0.25), group='head')
    c.blob((1.6, 0.52, 0), (0.12, 0.12, 0.2), group='head')
    for s in (-1, 1):
        c.blob((1.58, 0.62, s * 0.08), (0.06, 0.05, 0.05), group='head')
    c.blob((1.1, 0.29, 0), (0.48, 0.1, 0.22), rot=(0, 0, -4), group='jaw')
    c.blob((0.72, 0.32, 0), (0.24, 0.14, 0.26), group='jaw')
    # eye bumps exactly where the code eyes sit
    C, R, YAW = (0.86, 0.66, 0.0), 0.28, 42
    eyes = face_eyes(C, R, YAW, eyeX=0.42, eyeY=0.5)
    for i, e in enumerate(eyes):
        dz = Ry(YAW) @ Vector((0, 0, 1))
        c.blob(tuple(e - dz * 0.1 - Vector((0, 0.03, 0))), (0.12, 0.11, 0.12), group='eyeb%d' % i)
    # stub legs splayed out
    for x in (0.38, -0.5):
        for s in (-1, 1):
            g = 'leg%d%d' % (x > 0, s)
            c.capsule((x, 0.3, s * 0.3), (x + 0.04, 0.1, s * 0.46), 0.12, group=g)
            c.blob((x + 0.1, 0.07, s * 0.5), (0.15, 0.07, 0.11), group=g)
    # paint: yellow underside (tummy, under the jaw), leaf ridge layer, teeth, smile
    c.paint_fn(lambda p, n: (p.y < 0.24 and c.owner(p) in ('main', 'jaw')) or (c.owner(p) == 'jaw' and n.y < -0.4), YELLOW)
    c.mirror(lambda s: c.paint(('nost', s), (1.6, 0.66, s * 0.08), (0.03, 0.03, 0.03), LEAF))
    c.lay('ridge', LEAF, 1300, voxel=0.01)
    tp = [(0.62, 0.74, 0), (0.2, 0.72, 0), (-0.3, 0.7, 0), (-0.7, 0.6, 0.02), (-0.98, 0.48, 0.14), (-1.18, 0.34, 0.46), (-1.1, 0.24, 0.74)]
    P = [Vector(q) for q in tp]
    N = 14
    for i in range(N):
        t = i / (N - 1) * (len(P) - 1)
        k = min(int(t), len(P) - 2)
        q = P[k].lerp(P[k + 1], t - k)
        sc = 1 - 0.55 * i / (N - 1)
        c.blob(tuple(q), (0.07 * sc, 0.1 * sc, 0.06 * sc), rot=(0, 0, 0), group='r%d' % (i % 2))
        c.blob(tuple(q + Vector((0, 0.07 * sc, 0))), (0.04 * sc, 0.06 * sc, 0.035 * sc), group='r%d' % (i % 2))
    c.lay('teeth', WHITE, 900, voxel=0.007)
    for i in range(7):
        x = 0.82 + i * 0.12
        zz = 0.23 - 0.02 * (x - 0.82) / 0.72
        for s in (1, -1):
            c.blob((x, 0.4, s * zz), (0.04, 0.05, 0.035), group='tu%d%d' % (i, s))
            if i % 2 == 0 and i < 6:
                c.blob((x + 0.06, 0.34, s * (zz - 0.02)), (0.035, 0.04, 0.03), group='tl%d%d' % (i, s))
    c.layer('skin')
    c.neck = (0.0, 0.0)
    c.bone('body', (-0.15, 0.2, 0), (-0.15, 0.9, 0))
    c.bone('head', (0.6, 0.3, 0), (0.6, 1.0, 0), parent='body', region=lambda q: q.x > 0.5)
    c.bone('jaw', (0.6, 0.36, 0), (1.5, 0.3, 0), parent='head',
           region=lambda q: (c._cur == 'skin' and c.owner(q) == 'jaw') or (c._cur == 'teeth' and c.owner(q).startswith('tl')))
    c.chain('tail', [(-0.55, 0.38, 0.0), (-0.98, 0.3, 0.14), (-1.18, 0.2, 0.46), (-1.06, 0.12, 0.86)], 'body',
            region=lambda q: q.x < -0.5)
    c.rigid['ridge'] = 'body'
    c.face(center=C, radius=R, faceScale=FACE_S, eyeSize=EYE * 1.1 / (R / 0.42), eyeX=0.42, eyeY=0.5, mouth=0, cheeks=0, yaw=YAW,
           snap=False, eyesnap=0)
    c.build()


# =====================================================================================================
# SNAKE
# =====================================================================================================
def snake():
    c = Fig('prop_word_snake', GREEN, 5500, voxel=0.015)
    c.target_faces = 3800
    c.refine = (0.055, 1)
    TR = 0.19
    pts = []
    turns = 3.0
    n = 120
    for i in range(n + 1):
        t = i / n
        a = math.pi * 0.5 + TAU * turns * t           # start at the front (+z) and wind round, rising and narrowing
        rr = 0.72 - 0.4 * t
        y = TR * 0.95 + t * 0.84
        pts.append((rr * math.sin(a), y, rr * math.cos(a)))
    # the neck rises from the top loop at the front into an S, up to the raised head
    end = Vector(pts[-1])
    neck = [tuple(end + Vector((0.08, 0.16, 0.06))), (0.12, 1.36, 0.3), (0.02, 1.58, 0.26), (0.0, 1.72, 0.2)]
    path = pts + neck
    rad = [TR * min(1.0, 0.35 + 0.65 * (i / 18)) for i in range(len(pts))] + [TR * 0.95, TR * 0.88, TR * 0.85, TR * 0.85]
    c.tube(path, rad, rseg=14)
    HY = 1.86
    c.blob((0, HY, 0.2), (0.36, 0.3, 0.33), group='head')
    c.blob((0, HY - 0.06, 0.42), (0.27, 0.19, 0.2), group='head')
    # paint: yellow underside + diamonds along the back
    P = [Vector(q) for q in path]
    Ls = [0.0]
    for a, b in zip(P, P[1:]):
        Ls.append(Ls[-1] + (b - a).length)
    def near(q):
        best = (1e9, 0, 0.0)
        for i in range(0, len(P) - 1):
            d, t = seg_dist(q, P[i], P[i + 1])
            if d < best[0]:
                best = (d, i, t)
        d, i, t = best
        ctr = P[i].lerp(P[i + 1], t)
        tan = (P[i + 1] - P[i]).normalized()
        return ctr, tan, Ls[i] + t * (P[i + 1] - P[i]).length
    def upout(ctr, tan):
        radial = Vector((ctr.x, 0, ctr.z))
        u = radial.normalized() * 0.55 + Vector((0, 1, 0)) if radial.length > 1e-3 else Vector((0, 0, 1))
        u = (u - tan * u.dot(tan)).normalized()
        return u
    HC = Vector((0, HY, 0.24))
    is_head = lambda q: ((Vector(q) - HC) * Vector((1 / 0.42, 1 / 0.36, 1 / 0.46))).length < 1.0 and q.y > HY - 0.3
    def under(q, nn):
        if is_head(q):
            return H_local_under(q)
        ctr, tan, s = near(q)
        if s < Ls[len(pts) - 1] - 0.3:
            return False                              # only the raised neck shows its belly
        d = (Vector(q) - ctr).normalized()
        return d.dot(Vector((0, 0, 1))) > 0.45
    def H_local_under(q):
        return q.y < HY - 0.2 and q.z > 0.3
    def diamond(q, nn):
        if is_head(q):
            return False
        ctr, tan, s = near(q)
        if s < 0.35 or s > Ls[-1] - 0.25:
            return False
        d = (Vector(q) - ctr).normalized()
        u = upout(ctr, tan)
        across = math.acos(max(-1, min(1, d.dot(u))))
        ph = (s / 0.36) % 1 - 0.5
        return abs(ph) / 0.36 + across / 0.95 < 1.0
    c.paint_fn(under, YELLOW)
    c.paint_fn(diamond, YELLOW)
    # forked tongue
    c.lay('tongue', RED, 400, voxel=0.007)
    T0 = Vector((0, HY - 0.2, 0.55))
    c.tube([tuple(T0), tuple(T0 + Vector((0, -0.06, 0.16)))], 0.03, rseg=8)
    for s in (-1, 1):
        c.tube([tuple(T0 + Vector((0, -0.06, 0.16))), tuple(T0 + Vector((s * 0.07, -0.08, 0.27)))], 0.026, rseg=8)
    c.layer('skin')
    c.neck = (1.3, 1.55)
    c.bone('body', (0, 0.1, 0), (0, 1.2, 0))
    c.bone('head', (0, 1.25, 0.2), (0, 2.2, 0.2), parent='body', region=lambda q: q.y > 1.2)
    c.bone('tongue', tuple(T0 - Vector((0, 0, 0.05))), tuple(T0 + Vector((0, -0.06, 0.2))), parent='head', region=lambda q: c._cur == 'tongue')
    c.rigid['tongue'] = 'tongue'
    c.face(center=(0, HY + 0.02, 0.16), radius=0.42, faceScale=FACE_S, eyeSize=EYE, fit=1)
    c.build()


# =====================================================================================================
# DINOSAUR
# =====================================================================================================
def dinosaur():
    """A friendly T-rex seen three-quarter (the body turned toward +x, the head to the child), so its big head, tiny
    arms, thick tail and the row of plates all show in one glance."""
    c = Fig('prop_word_dinosaur', GREEN, 8000, voxel=0.015)
    c.target_faces = 4200
    B = Frame((0.16, 0, 0), yaw=60)
    H = Frame(B.p((0, 1.64, 0.2)), yaw=26)
    for s, n in ((-1, 'L'), (1, 'R')):
        c.blob(B.p((s * 0.32, 0.5, -0.04)), (0.25, 0.32, 0.32), rot=B.rot((-10, 0, 0)), group='leg' + n)
        c.capsule(B.p((s * 0.33, 0.36, 0.0)), B.p((s * 0.33, 0.14, 0.04)), 0.17, group='leg' + n)
        c.blob(B.p((s * 0.34, 0.1, 0.18)), (0.2, 0.1, 0.27), rot=B.rot(), group='leg' + n)
        for k in (-1, 0, 1):
            c.blob(B.p((s * 0.34 + k * 0.105, 0.065, 0.42 - abs(k) * 0.03)), (0.05, 0.055, 0.06), group='claw%s%d' % (n, k))
    c.blob(B.p((0, 0.78, -0.08)), (0.46, 0.5, 0.45), rot=B.rot())
    c.blob(B.p((0, 1.12, 0.04)), (0.36, 0.36, 0.34), rot=B.rot())
    tail = [B.p(q) for q in ((0, 0.62, -0.4), (0.0, 0.36, -0.86), (0.04, 0.24, -1.24), (0.16, 0.34, -1.6))]
    c.curve(tail, [0.38, 0.26, 0.17, 0.075], group='tail', per=8)
    for s, n in ((-1, 'L'), (1, 'R')):
        c.capsule(B.p((s * 0.3, 1.1, 0.24)), B.p((s * 0.33, 0.98, 0.46)), 0.08, r2=0.07, group='arm' + n)
        c.blob(B.p((s * 0.32, 0.98, 0.5)), (0.075, 0.07, 0.075), group='arm' + n)
    # a big round-cheeked head with a broad soft snout
    c.blob(H.p((0, 0.1, -0.06)), (0.5, 0.45, 0.46), group='head')
    c.blob(H.p((0, -0.13, 0.24)), (0.46, 0.27, 0.33), group='head')
    for s in (-1, 1):
        c.blob(H.p((s * 0.14, 0.02, 0.5)), (0.075, 0.05, 0.06), group='head')
    c.mirror(lambda s: c.paint(('nost', s), H.p((s * 0.14, 0.03, 0.57)), (0.03, 0.025, 0.05), LEAF, rot=H.rot()))
    # plates: rounded leaf shapes standing in one row from the brow to the tip of the tail
    c.lay('plates', ORANGE, 1500)
    R = [H.p((0, 0.52, 0.02)), H.p((0, 0.46, -0.3)), B.p((0, 1.5, -0.32)), B.p((0, 1.2, -0.44)), B.p((0, 0.94, -0.62)), B.p((0, 0.68, -0.9)), B.p((0.03, 0.44, -1.2))]
    up = [(0, 1, 0.05), (0, 0.75, -0.65), (0, 0.4, -0.9), (0, 0.35, -0.95), (0, 0.6, -0.8), (0, 0.8, -0.6), (0, 0.9, -0.4)]
    for i, (q, u) in enumerate(zip(R, up)):
        F = H if i < 2 else B
        Y = Vector(F.d(u)).normalized()
        X = Vector(F.d((1, 0, 0))).cross(Y).normalized()
        sc = (0.8, 1.0, 1.12, 1.1, 1.0, 0.82, 0.64)[i]
        leaf = [(-0.15, -0.08), (-0.19, 0.06), (-0.1, 0.2), (0.0, 0.27), (0.1, 0.2), (0.19, 0.06), (0.15, -0.08)]
        c.plate([(x * sc, y * sc) for x, y in leaf], q, X, Y, 0.12, puff=0.25)
    line = smile(c, H, W=0.3, y=-0.14, dip=0.12, r=0.024)
    c.lay('teeth', WHITE, 460, voxel=0.007)
    def teeth():
        for k in (3, 5, 11, 13):
            c.blob(tuple(line[k] + Vector((0, -0.035, 0))), (0.036, 0.048, 0.03), group='t%d' % k)
    c.lazy['teeth'] = teeth
    c.layer('skin')
    c.paint_fn(lambda p, n: c.owner(p) == 'main' and (lambda q: q.z > 0.0 and (q.x / 0.3) ** 2 + ((q.y - 0.82) / 0.52) ** 2 < 1)(B.local(p)), YELLOW)
    c.paint_fn(lambda p, n: c.owner(p) == 'head' and (lambda q: q.y < -0.29 + 0.0 * q.x and q.z > -0.1)(H.local(p)), YELLOW)
    c.paint_group(['clawL-1', 'clawL0', 'clawL1', 'clawR-1', 'clawR0', 'clawR1'], CREAM)
    for i, (y, z, r) in enumerate(((0.98, -0.2, 0.085), (0.78, -0.38, 0.1), (0.62, -0.1, 0.07), (0.5, -0.7, 0.075), (0.34, -0.98, 0.055))):
        for s in (-1, 1):                                       # a few darker spots on each flank
            q = B.p((s * 0.9, y, z)); d = B.d((-s, 0, 0))
            c.paints.append(('decal', dict(xy=(q[0], q[1]), size=Vector((r, r, r)), z_from=q[2], dir=Vector(d)), hexcol(dark(GREEN, 0.2))))
    c.neck = (99, 99)
    c.bone('body', (0.12, 0.2, 0), (0.12, 1.2, 0))
    c.bone('head', (H.o.x, 1.28, H.o.z), (H.o.x, 2.3, H.o.z), parent='body', region=lambda q: q.y > 1.26 and (Vector(q) - H.o).length < (0.62 if c._cur == 'plates' else 0.9))
    for s, n in ((-1, 'L'), (1, 'R')):
        c.bone('arm.' + n, B.p((s * 0.3, 1.1, 0.24)), B.p((s * 0.32, 0.97, 0.52)), parent='body', group='arm' + n)
    c.chain('tail', tail, 'body', region=lambda q: B.local(q).z < -0.42 and q.y < 0.95)
    c.rigid['teeth'] = 'head'
    c.face(center=H.p((0, 0.14, 0)), radius=0.5, faceScale=FACE_S, eyeSize=EYE, mouth=0, yaw=H.yaw)
    c.build()


if __name__ == '__main__':
    for fn in (lion, tiger, zebra, giraffe, hippo, kangaroo, koala, panda, penguin, crocodile, snake, dinosaur, unicorn):
        if want('prop_word_' + fn.__name__):
            fn()
