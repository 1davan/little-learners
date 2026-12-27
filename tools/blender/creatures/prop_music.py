"""The Music corner's instruments and furniture (app/src/lessons/music-stage.js). Game space: x right, y up, z toward the
camera, standing on y = 0, centred on x = 0. ONLY=prop_music_piano tools/blender/build.sh prop_music builds a subset.

  prop_music_guitar   an acoustic guitar on a low cradle, neck to the left, strings side by side facing the camera. The
                      strings themselves are drawn by the game (they wobble). Bones pad1..3: the coloured chord spots set
                      into the fingerboard (push back in z). Numbers the game shares: see G_* below.
  prop_music_piano    a little lacquered upright with a sloping keyboard. Bones w1..w8 (white) and b1..b5 (black), hinged
                      at the back of each key: rotation.x > 0 presses.
  prop_music_drums    a six-piece kit, two rows of three. Bones kick, snare, tomH, tomL: the middle of each skin (move
                      along the bone's own y to dent). hat and cymbal: tip them about their stand.
  prop_music_xylo     eight rainbow bars, long to short, on a sloping wooden frame. Bones k1..k8.
  prop_music_mallet   origin = middle of the ball, handle along +y.
  prop_music_loop     the loop button on its turned wooden stand. Bone cap. Layers dot (record) and arrow (looping),
                      white so the game can colour them. The eight lamps are drawn by the game.
  prop_music_record   a record, facing +z, radius 0.5. (Its picture label is drawn by the game.)
  prop_music_rack     the record shelf: 2 across, 3 up, spots 1.12 apart.
  prop_music_star     a puffy gold star on two cords, origin = middle of the star.
  prop_music_stage    bandstand floor and the step at the back; layer curtain (white: tinted) and trim.
"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from kit import rounded, TAU, star_poly, circle_poly, rot_m
from skit import SProp, dome_profile
from lib import hexcol, G
import bpy, bmesh
from mathutils import Vector, Matrix

ONLY = [k for k in os.environ.get('ONLY', '').split(',') if k]
want = lambda n: not ONLY or n in ONLY
INV = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))

CREAM, IVORY = 0xfff3dc, 0xfffaf0
WOOD, WOOD_D, WOOD_L = 0xc98a50, 0x9c6238, 0xe2ab6c
GOLD, GOLD_D = 0xf0b838, 0xcf9426
STEEL = 0xd8dee8


class Tagged(list):
    """every primitive remembers the colour and bone that were current when it was made"""
    def __init__(self, owner):
        super().__init__()
        self.owner, self.tags = owner, []

    def append(self, x):
        self.tags.append((self.owner.col, self.owner.bone_now, self.owner.flat))
        self.owner.segs.setdefault(self.owner._cur, []).append(self.owner.bevel_segs)
        super().append(x)


class MProp(SProp):
    """Clean hard-surface prop: each primitive has one solid colour and one bone (or a weight function), so nothing
    bleeds: a key moves as a key. Flat faces stay flat, bevels and round things stay smooth."""
    def __init__(self, kind, outline=0.022):
        super().__init__(kind, base=0xffffff)
        self.col, self.bone_now, self.flat, self.bevel_segs, self.segs = 0xffffff, 'body', True, 1, {}
        self.extras['outline'] = outline
        self.bone('body', (0, 0, 0), (0, 1, 0))

    box_segments = 2

    def _prims(self):
        L = self.layers[self._cur]
        if 'prims' not in L:
            L['prims'] = Tagged(self)
            L['psegs'] = 2
        return L['prims']

    def _metaballs(self):
        objs = super()._metaballs()
        for ob, n in zip(objs, self.segs[self._cur]):
            for m in ob.modifiers:
                m.segments = n
        return objs

    def use(self, col=None, bone=None, flat=True, segs=1):
        """colour and bone for what follows. bone: a name, or fn(game point) -> {bone: weight}. segs: how round its bevels
        are: 1 for nearly everything (the shading is smoothed across them), 2 for the big edges she sees close up"""
        if col is not None:
            self.col = col
        if bone is not None:
            self.bone_now = bone
        self.flat, self.bevel_segs = flat, segs
        return self

    def disc(self, pos, r, h, rot=(0, 0, 0), bevel=0.02, seg=32, rings=1):
        """a round slab standing on pos; rings > 1 gives the top inner circles, so it can dent"""
        b = min(bevel, h * 0.9)
        prof = [(r, 0), (r, h - b), (r - b, h)] if b else [(r, 0), (r, h)]
        for i in range(rings - 1, -1, -1):
            prof.append((r * 0.9 * i / rings, h))
        self.lathe(prof, pos=pos, rot=rot, seg=seg)

    def _skin(self):
        tags = self.layers[self._cur]['prims'].tags
        objs = self._metaballs()
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        out = []
        for ob, (col, bone, flat) in zip(objs, tags):
            me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
            bm = bmesh.new(); bm.from_mesh(me)
            bm.transform(ob.matrix_world)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            big = lambda f: f.calc_area() > 0.004 and f.calc_area() / (f.calc_perimeter() ** 2 + 1e-9) > 0.02
            main = {f: flat and big(f) for f in bm.faces}
            for e in bm.edges:
                if len(e.link_faces) == 2:
                    a, b = e.link_faces
                    an = a.normal.angle(b.normal, 0)
                    if an > math.radians(48) or ((main[a] or main[b]) and an > math.radians(24)):
                        e.smooth = False
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
            bm.to_mesh(me); bm.free()
            for f in me.polygons:
                f.use_smooth = True
            at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
            c = hexcol(col)
            for d in at.data:
                d.color = c
            mo = bpy.data.objects.new('part', me)
            bpy.context.scene.collection.objects.link(mo)
            vg = {}
            for v in me.vertices:
                w = bone(INV @ v.co) if callable(bone) else {bone: 1.0}
                for k, x in w.items():
                    if x > 0.002:
                        if k not in vg:
                            vg[k] = mo.vertex_groups.new(name=k)
                        vg[k].add([v.index], x, 'REPLACE')
            out.append(mo)
        for ob in objs:
            bpy.data.objects.remove(ob)
        bpy.ops.object.select_all(action='DESELECT')
        for m in out:
            m.select_set(True)
        bpy.context.view_layer.objects.active = out[0]
        if len(out) > 1:
            bpy.ops.object.join()
        skin = bpy.context.view_layer.objects.active
        skin.name = skin.data.name = self.kind if self._cur == 'skin' else self._cur
        print('PART', self._cur, 'tris', len(skin.data.polygons))
        return skin

    def _paint(self, skin):
        me = skin.data
        me.color_attributes.active_color = me.color_attributes['Col']
        mat = bpy.data.materials.new(self.kind + '_mat')
        me.materials.clear()
        me.materials.append(mat)

    def _weights(self, skin, ao, smooth_iters=None):
        m = skin.modifiers.new('rig', 'ARMATURE')
        m.object = ao
        skin.parent = ao


def tilt(deg):
    """a slope facing the camera: (x, along up the slope, out of the slope) -> game space, about the origin"""
    a = math.radians(deg)
    return lambda x, u, d: (x, u * math.sin(a) + d * math.cos(a), -u * math.cos(a) + d * math.sin(a))


# ---------------------------------------------------------------- guitar
# A child's guitar: a short wide neck and strings far enough apart for a small finger to pick out one.
G_NUT, G_SADDLE = -2.5, 2.35           # where the strings start and end (x)
G_Y, G_Z = 2.2, 0.46                   # their middle height and depth
G_GAP = (0.432, 0.505)                   # from one string to the next, at the nut and at the saddle
G_PADS = (-2.05, -1.19, -0.33)         # chord spots
HOLE = 1.1
gap_at = lambda x: G_GAP[0] + (x - G_NUT) / (G_SADDLE - G_NUT) * (G_GAP[1] - G_GAP[0])


def outline_guitar(grow=0.0):
    """the body, seen from the front: small shoulders, a waist, a wide round bottom (to the right)"""
    P = [(-0.45, 0.0), (-0.38, 0.86), (-0.08, 1.42), (0.42, 1.64), (0.95, 1.52), (1.4, 1.53), (1.85, 1.76), (2.38, 1.96), (2.92, 1.82), (3.26, 1.2), (3.36, 0.0)]
    pts = P + [(x, -y) for x, y in P[-2:0:-1]]
    n, out = len(pts), []
    for i in range(n):
        p0, p1, p2, p3 = (Vector(pts[(i + k) % n]) for k in (-1, 0, 1, 2))
        for s in range(3):
            t = s / 3
            out.append(0.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    if grow:
        m = len(out)
        g = []
        for i in range(m):
            d = (out[(i + 1) % m] - out[i - 1]).normalized()
            g.append(out[i] + Vector((-d.y, d.x)) * grow)
        out = g
    return [(v.x, v.y) for v in out][::-1]


def guitar():
    p = MProp('prop_music_guitar')
    at = (0, G_Y, 0)
    p.use(0x8e4f2a, segs=2).prism(outline_guitar(), -0.36, 0.22, bevel=0.09, at=at)  # sides and back
    p.use(CREAM).prism(outline_guitar(0.012), 0.17, 0.25, bevel=0.02, at=at)         # the pale binding round the top
    p.use(0xd98436).prism(outline_guitar(-0.06), 0.24, 0.275, bevel=0, at=at)     # the top: burnt edge...
    p.use(0xf2ae52).prism(outline_guitar(-0.25), 0.26, 0.284, bevel=0, at=at)     # ...glowing middle
    # sound hole and rosette
    q = lambda x, y, z: (x, G_Y + y, z)
    face = (90, 0, 0)
    for c, r, h in ((0x7a3f22, 1.0, 0.062), (0xffe2a6, 0.945, 0.07), (0x3aa79a, 0.9, 0.076), (0xffe2a6, 0.83, 0.082), (0x3b1f22, 0.79, 0.086)):
        p.use(c).disc(q(HOLE, 0, 0.24), r, h, rot=face, bevel=0, seg=40)
    # bridge, saddle and pins
    p.use(0x5d3324, segs=2).box(q(2.47, 0, 0.32), (0.19, 1.45, 0.07), bevel=0.05)
    p.use(IVORY).box(q(G_SADDLE, 0, 0.39), (0.04, 1.35, 0.05), bevel=0.02)
    for i in range(6):
        p.use(IVORY, flat=False).lathe(dome_profile(0.06, 0.06, n=2), pos=q(2.55, (i - 2.5) * G_GAP[1], 0.385), rot=face, seg=8)
    # neck and fingerboard, widening toward the body like the strings do
    half = lambda x: gap_at(x) * 2.5 + 0.17
    x0, x1 = G_NUT - 0.05, 0.2
    p.use(0xb06a38).prism([(x0, -half(x0) + 0.05), (0.1, -half(0.1) + 0.05), (0.1, half(0.1) - 0.05), (x0, half(x0) - 0.05)], 0.02, 0.3, bevel=0.06, at=at)
    p.use(0x54303a).prism([(x0, -half(x0)), (x1, -half(x1)), (x1, half(x1)), (x0, half(x0))], 0.27, 0.365, bevel=0.03, at=at)
    for x in (-1.62, -0.76, 0.1):                                                        # frets, between the chord spots
        p.use(STEEL).box(q(x, 0, 0.372), (0.024, half(x) - 0.03, 0.022), bevel=0.012)
    p.use(IVORY).box(q(G_NUT, 0, 0.39), (0.05, half(G_NUT), 0.06), bevel=0.025)
    for i, (x, c) in enumerate(zip(G_PADS, (0xff6b5e, 0xffc93c, 0x4aa8ff))):
        p.use(0x3d2029, 'body').disc(q(x, 0, 0.33), 0.41, 0.045, rot=face, bevel=0.012, seg=32)
        p.use(c, f'pad{i + 1}').disc(q(x, 0, 0.32), 0.36, 0.085, rot=face, bevel=0.03, seg=32)
        p.bone(f'pad{i + 1}', q(x, 0, 0.3), q(x, 0.3, 0.3))
    # headstock with six gold tuners
    head = rounded([(-2.5, -1.08), (-2.78, -1.16), (-3.42, -1.24), (-3.56, -0.64), (-3.44, 0), (-3.56, 0.64), (-3.42, 1.24), (-2.78, 1.16), (-2.5, 1.08)], 0.16, n=3)
    p.use(0x8e4f2a, 'body', segs=2).prism(head, 0.04, 0.24, bevel=0.05, at=at)
    p.use(0xd98436).prism([(x * 0.9 - 0.31, y * 0.86) for x, y in head], 0.2, 0.262, bevel=0.015, at=at)
    for s in (-1, 1):
        for x in (-2.84, -3.08, -3.32):
            p.use(GOLD, flat=False).lathe([(0.085, 0), (0.07, 0.13), (0.045, 0.16), (0, 0.17)], pos=q(x, s * (0.52 + (x + 3.08) * 0.9 * -1), 0.22), rot=face, seg=10)
            p.use(GOLD_D).tube([q(x, s * 1.1, 0.12), q(x, s * 1.3, 0.12)], 0.035, rseg=6)
            p.use(IVORY, flat=False).blobby(q(x, s * 1.4, 0.12), (0.1, 0.13, 0.07))
    p.layer('stand')
    # a low cradle: a rail and two padded rests, so it stands on the floor and all the height is guitar
    p.use(WOOD_D).box((0.1, 0.07, 0), (2.6, 0.07, 0.42), bevel=0.05)
    for x, top in ((-1.75, G_Y - half(-1.75) + 0.05), (2.4, 0.3)):
        if top > 0.5:
            p.use(WOOD).box((x, top / 2, -0.1), (0.2, top / 2, 0.22), bevel=0.06)
        p.use(0xd8483e).box((x, top - 0.05, -0.06), (0.34, 0.08, 0.33), bevel=0.06)
    p.layer('skin')
    p.build()


def blobby(self, pos, size):
    """a smooth egg"""
    n = 4
    prof = [(size[0] * math.sin(math.pi * i / n), -size[1] * math.cos(math.pi * i / n)) for i in range(n + 1)]
    prof[0], prof[-1] = (0, -size[1]), (0, size[1])
    self.lathe(prof, pos=pos, seg=8, scale=(1, size[2] / size[0]))
MProp.blobby = blobby


# ---------------------------------------------------------------- piano
KEY_W, KEY_L, P_SLOPE = 0.76, 2.25, 36
P_Y, P_ZB = 1.06, 1.72                 # the front edge of the keys: height, depth


def piano():
    p = MProp('prop_music_piano')
    LAC, LAC_D, LAC_L = 0x3f4a8c, 0x2f3769, 0x5866b4
    T = tilt(P_SLOPE)
    S = lambda x, u, d: tuple(a + b for a, b in zip(T(x, u, d), (0, P_Y, P_ZB)))   # on the key slope: u up it, d out
    R = (P_SLOPE, 0, 0)                     # a box lying flat turned up onto the slope
    W = KEY_W * 8
    HW = W / 2 + 0.3
    zb = S(0, KEY_L, 0)[2]; yb = S(0, KEY_L, 0)[1]
    # cheeks: side panels whose top edge follows the slope, then rises into the cabinet
    side = rounded([(P_ZB + 0.2, 0.42), (P_ZB + 0.22, P_Y + 0.12), (P_ZB + 0.08, P_Y + 0.26), (zb + 0.12, yb + 0.3), (zb - 0.1, 3.7), (zb - 0.95, 3.7), (zb - 0.95, 0.42)], 0.16, n=3)
    for s in (-1, 1):
        x0 = s * (W / 2 + 0.04)
        x1 = s * (W / 2 + 0.32)
        p.use(LAC, segs=2).prism(side, min(x0, x1), max(x0, x1), bevel=0.05, axis='x')
        for z in (P_ZB - 0.12, zb - 0.6):                                             # turned feet, on the floor
            p.use(GOLD, flat=False).lathe(rounded([(0.14, 0), (0.2, 0.1), (0.1, 0.24), (0.15, 0.44)], 0.05, n=2), pos=(s * (W / 2 + 0.18), 0, z), seg=12)
    # the cabinet behind the keys, with a panel, a curved top and a music rest
    p.use(LAC_D).box((0, 1.95, zb - 0.52), (W / 2 + 0.06, 1.55, 0.4), bevel=0.04)
    top = [(-HW - 0.12, 3.62)] + [(-HW - 0.12 + (2 * HW + 0.24) * i / 14, 3.78 + 0.34 * math.sin(math.pi * i / 14)) for i in range(15)] + [(HW + 0.12, 3.62)]
    p.use(LAC_L, segs=2).prism(top[::-1], zb - 1.06, zb + 0.04, bevel=0.06)
    p.use(LAC).box((0, 3.0, zb - 0.1), (W / 2 - 0.1, 0.52, 0.05), bevel=0.04)
    p.use(GOLD).box((0, 2.5, zb - 0.05), (W / 2 - 0.02, 0.035, 0.05), bevel=0.02)
    p.use(LAC_L).box((0, 2.56, zb + 0.06), (1.3, 0.05, 0.14), bevel=0.03)
    p.use(IVORY).box((-0.46, 3.02, zb + 0.0), (0.45, 0.44, 0.02), rot=(-8, 0, 2), bevel=0.012)
    p.use(IVORY).box((0.46, 3.02, zb + 0.0), (0.45, 0.44, 0.02), rot=(-8, 0, -2), bevel=0.012)
    for x, y, c in ((-0.66, 3.14, 0xff6b5e), (-0.42, 3.0, 0xffc93c), (-0.2, 3.18, 0x4aa8ff), (0.24, 2.98, 0x57c785), (0.5, 3.16, 0xff6b5e), (0.72, 3.04, 0x4aa8ff)):
        p.use(c).disc((x, y, zb + 0.02 + (y - 3.02) * -0.14), 0.085, 0.025, rot=(82, 0, 0), bevel=0.01, seg=12)
        p.use(0x4a3a4e).box((x + 0.07, y + 0.13, zb + 0.028 - 0.018), (0.012, 0.13, 0.01), rot=(-8, 0, 0), bevel=0)
    # the key bed under the keys, the front rail, and a strip of red felt where they meet the cabinet
    p.use(LAC_D).box(S(0, KEY_L / 2, -0.34), (W / 2 + 0.05, 0.17, KEY_L / 2 + 0.1), rot=R, bevel=0.04)
    p.use(LAC).box((0, 0.78, P_ZB + 0.1), (W / 2 + 0.06, 0.24, 0.12), bevel=0.05)
    p.use(LAC_D).box((0, 0.72, P_ZB - 0.45), (W / 2 + 0.06, 0.2, 0.5), bevel=0.03)
    p.use(0xe0483e).box(S(0, KEY_L - 0.02, 0.1), (W / 2, 0.07, 0.05), rot=R, bevel=0.03)
    # keys
    hinge = lambda x: S(x, KEY_L, 0)
    for i in range(8):
        x = (i - 3.5) * KEY_W
        nm = f'w{i + 1}'
        p.bone(nm, hinge(x), tuple(a + b for a, b in zip(hinge(x), (0, 0.4, 0))))
        p.use(IVORY, nm, segs=2).box(S(x, KEY_L / 2 - 0.02, -0.02), (KEY_W / 2 - 0.016, 0.13, KEY_L / 2 - 0.03), rot=R, bevel=0.055)
    for k, i in enumerate((0, 1, 3, 4, 5)):
        x = (i - 3) * KEY_W
        nm = f'b{k + 1}'
        p.bone(nm, hinge(x), tuple(a + b for a, b in zip(hinge(x), (0, 0.4, 0))))
        p.use(0x35304a, nm, segs=2).box(S(x, KEY_L - 0.68, 0.15), (0.215, 0.15, 0.62), rot=R, bevel=0.06)
        p.use(0x57507a, nm).box(S(x, KEY_L - 0.7, 0.3), (0.14, 0.012, 0.5), rot=R, bevel=0.01)
    p.build()


# ---------------------------------------------------------------- drums
# name: (x, y, z of the middle of the skin, radius, how far the skin leans to the camera (90 = faces it), shell depth)
KIT = dict(kick=(0, 1.36, 0.75, 1.2, 90, 1.15), snare=(-2.42, 1.62, 0.95, 1.02, 52, 0.5), tomL=(2.42, 1.62, 0.95, 1.08, 52, 1.0),
           tomH=(0, 3.32, 0.25, 0.92, 56, 0.62), hat=(-2.36, 3.62, 0.1, 0.98, 48, 0), cymbal=(2.42, 3.72, 0.0, 1.16, 48, 0))


def drums():
    p = MProp('prop_music_drums')
    RED, RED_D = 0xe5493f, 0xb9322f
    for name in ('kick', 'snare', 'tomH', 'tomL'):
        x, y, z, r, lean, dep = KIT[name]
        M = rot_m((lean, 0, 0))
        at = lambda d, a=0, rr=0: tuple(Vector((x, y, z)) + M @ Vector((rr * math.sin(a), d, rr * math.cos(a))))   # d: out along the skin's axis
        R = (lean, 0, 0)
        up = tuple(M @ Vector((0, 1, 0)))
        shell = {'snare': 0xf4f0e6}.get(name, RED)
        p.use(shell, 'body').lathe([(r * 0.97, 0), (r * 0.97, dep), (r * 0.93, dep), (r * 0.9, dep - 0.34)], pos=at(-dep - 0.02), rot=R, seg=28)  # hollow on top: room for the skin to dent
        band = {'snare': 0x4aa8ff}.get(name, 0xffd9a0)
        p.use(band).lathe([(r * 0.94, 0), (r * 0.985, 0.0), (r * 0.985, 0.1)], pos=at(-dep / 2 - 0.07), rot=R, seg=28, closed=True)
        hoop = WOOD_L if name == 'kick' else GOLD
        p.use(hoop, flat=False).lathe([(r * 0.93, 0), (r * 1.06, 0), (r * 1.06, 0.09), (r * 1.0, 0.13)], pos=at(-0.1), rot=R, seg=36, closed=True)
        if name != 'kick':                                                             # (behind the bass drum it never shows)
            p.use(hoop, flat=False).lathe([(r * 0.93, 0), (r * 1.06, 0.02), (r * 1.06, 0.13)], pos=at(-dep - 0.02), rot=R, seg=28, closed=True)
        for k in range(8):                                                             # lugs
            a = TAU * (k + 0.5) / 8
            p.use(GOLD_D, flat=False).tube([at(-0.06, a, r * 1.03), at(-min(dep, 0.62) + 0.1, a, r * 1.03)], 0.034, rseg=5)
        # the skin: dents in the middle, still at the rim
        c = Vector((x, y, z))
        def w(q, c=c, r=r, name=name):
            d = (Vector(q) - c).length / (r * 0.86)
            k = max(0.0, 1 - d * d) ** 1.5
            return {name: k, 'body': 1 - k}
        p.bone(name, (x, y, z), tuple(c + Vector(up) * 0.4))
        p.use(0xfff6e4, w).disc(at(-0.06), r * 0.95, 0.07, rot=R, bevel=0.02, seg=32, rings=3)
        if name == 'kick':                                                             # a big friendly star on the bass drum
            star = [(a * 1.0, b * 1.0) for a, b in star_poly(0.62, inner=0.56)]
            p.use(0xffc93c, w).prism(star, z + 0.012, z + 0.024, bevel=0.0, at=(x, y, 0))
        else:
            p.use({'snare': 0xd9ecff, 'tomH': 0xffe0c2, 'tomL': 0xffe0c2}[name], w).disc(at(0.004), r * 0.42, 0.012, rot=R, bevel=0, seg=24)
    p.use(GOLD, 'body')
    # legs and stands: everything reaches the floor
    leg = lambda a, b, r=0.055, c=STEEL: p.use(c, 'body', flat=False).tube([a, b], r, rseg=6)
    foot = lambda x, z: p.use(0x4a4058, 'body', flat=False).blobby((x, 0.07, z), (0.1, 0.075, 0.1))
    for s in (-1, 1):
        leg((s * 0.95, 0.95, 0.2), (s * 1.3, 0.05, 0.62)); foot(s * 1.3, 0.62)
    p.use(0x4a4058, 'body').box((0, 0.1, 0.1), (0.62, 0.1, 0.42), bevel=0.05)
    leg((0, 2.3, -0.35), (0, 3.05, -0.15), 0.08)
    for x, y, z, _, _, dep in (KIT['snare'], KIT['tomL']):
        top = (x, y - 0.55 - dep * 0.32, z - 0.55 - dep * 0.2)
        leg((x, y - 0.3, z - 0.3), top, 0.08)
        for a in (0.4, 2.5, 4.6):
            e = (x + 0.72 * math.sin(a), 0.05, top[2] + 0.62 * math.cos(a))
            leg(top, e); foot(e[0], e[2])
    for name in ('hat', 'cymbal'):
        x, y, z, r, lean, _ = KIT[name]
        M = rot_m((lean, 0, 0))
        c = Vector((x, y, z))
        ax = M @ Vector((0, 1, 0))
        k = c - ax * 0.32
        s = -1 if x < 0 else 1
        bx = x + s * 0.55
        leg(tuple(k), (bx, 1.5, -0.75), 0.05); leg((bx, 1.5, -0.75), (bx, 0.62, -0.75), 0.07)
        for a in (0.2, 2.3, 4.4):
            e = (bx + 0.55 * math.sin(a), 0.05, -0.75 + 0.5 * math.cos(a))
            leg((bx, 0.68, -0.75), e, 0.045); foot(e[0], e[2])
        p.bone(name, tuple(c), tuple(c + ax * 0.4))
        prof = [(0, 0.2), (0.1, 0.19), (0.17, 0.13), (0.24, 0.075), (r * 0.6, 0.035), (r, -0.03), (r, -0.055), (0, 0.03)]
        if name == 'hat':
            p.use(0xd8a02c, 'body', flat=False).lathe([(a, -b - 0.12) for a, b in prof], pos=tuple(c), rot=(lean, 0, 0), seg=28)
        p.use(0xf5c542, name, flat=False).lathe(prof, pos=tuple(c), rot=(lean, 0, 0), seg=36)
        for rr in (0.46, 0.76):                                                 # turned rings that catch the light
            h = 0.075 + (0.035 - 0.075) * (rr * r - 0.24) / (r * 0.36) if rr < 0.6 else 0.035 - 0.065 * (rr - 0.6) / 0.4
            p.use(0xdfa62f, name, flat=False).ring(tuple(c + ax * (h + 0.0)), r * rr, 0.013, rot=(lean, 0, 0), seg=24, rseg=3)
        p.use(0x6a5a80, 'body', flat=False).blobby(tuple(c + ax * 0.24), (0.075, 0.075, 0.075))
    p.build()


# ---------------------------------------------------------------- xylophone
X_SLOPE, X_STEP, X_W = 38, 0.8, 0.35
X_Y, X_Z = 1.5, 0.55                   # middle of the bars
RAINBOW = (0xf4524d, 0xff9330, 0xffd035, 0x64c85a, 0x2fbfae, 0x3f9cf0, 0x7a6ae6, 0xe667ab)
bar_len = lambda i: 2.75 - i * 0.165


def xylo():
    p = MProp('prop_music_xylo')
    T = tilt(X_SLOPE)
    S = lambda x, u, d: tuple(a + b for a, b in zip(T(x, u, d), (0, X_Y, X_Z)))
    R = (X_SLOPE, 0, 0)
    # two rails under the bars' still points (they lean in as the bars get shorter), end pieces and legs
    for s in (-1, 1):
        a, b = S(-3.3, s * (bar_len(-0.6) * 0.29), -0.24), S(3.3, s * (bar_len(7.6) * 0.29), -0.24)
        p.use(WOOD).tube([a, b], 0.13, rseg=10)
        p.use(0xd8483e, flat=False).tube([tuple(Vector(a).lerp(Vector(b), 0.02) + Vector(T(0, 0, 0.12))), tuple(Vector(a).lerp(Vector(b), 0.98) + Vector(T(0, 0, 0.12)))], 0.05, rseg=8)
    for x, L in ((-3.34, bar_len(-0.6)), (3.34, bar_len(7.6))):
        p.use(WOOD_D).box(S(x, 0, -0.24), (0.14, 0.2, L * 0.4), rot=R, bevel=0.07)
        for u, z in ((-L * 0.3, 0.12), (L * 0.3, -0.12)):
            t = S(x, u, -0.3)
            p.use(WOOD, flat=False).tube([t, (x + (0.12 if x > 0 else -0.12), 0.06, t[2] + z)], [0.1, 0.13], rseg=10)
    for i in range(8):
        x, L = (i - 3.5) * X_STEP, bar_len(i)
        nm = f'k{i + 1}'
        c = S(x, 0, 0)
        p.bone(nm, c, (c[0], c[1] + 0.3, c[2]))
        p.use(RAINBOW[i], nm, segs=2).box(c, (X_W, 0.085, L / 2), rot=R, bevel=0.05)
        for s in (-1, 1):                                                              # brass pins at the still points
            p.use(GOLD, nm, flat=False).lathe(dome_profile(0.07, 0.05, n=2), pos=S(x, s * L * 0.29, 0.075), rot=R, seg=10)
    p.build()


def mallet():
    p = MProp('prop_music_mallet', outline=0.016)
    p.use(WOOD_L, flat=False).tube([(0, 0.1, 0), (0, 1.9, 0)], [0.045, 0.055], rseg=10)
    p.use(0xd8483e, flat=False).tube([(0, 1.5, 0), (0, 1.86, 0)], 0.068, rseg=10)
    p.use(0xe5493f, flat=False).lathe([(0.17 * math.sin(math.pi * i / 7), -0.17 * math.cos(math.pi * i / 7)) if 0 < i < 7 else (0, 0.17 if i else -0.17) for i in range(8)], seg=14)
    p.use(IVORY, flat=False).ring((0, 0.0, 0), 0.165, 0.022, seg=24, rseg=6)
    p.build()


# ---------------------------------------------------------------- the loop button
L_LEAN, L_Y, L_Z = 64, 1.5, 0.35


def loop():
    p = MProp('prop_music_loop')
    R = (L_LEAN, 0, 0)
    M = rot_m(R)
    at = lambda d, a=0, r=0: tuple(Vector((0, L_Y, L_Z)) + M @ Vector((r * math.sin(a), d, r * math.cos(a))))
    # turned stand
    p.use(WOOD, flat=False).lathe(rounded([(0, 0), (0.72, 0), (0.74, 0.12), (0.4, 0.26), (0.2, 0.42), (0.17, 0.8), (0.26, 0.95), (0.2, 1.1), (0, 1.14)], 0.07, n=2)[1:], pos=(0, 0, 0), seg=24)
    p.use(GOLD, flat=False).ring((0, 0.42, 0), 0.215, 0.045, seg=20, rseg=5)
    # dish: a wooden round with a cream face and a dark ring where the eight lamps sit
    p.use(WOOD_D).disc(at(-0.3), 1.2, 0.24, rot=R, bevel=0.06, seg=48)
    p.use(0x4b3a5c).disc(at(-0.09), 1.13, 0.05, rot=R, bevel=0.02, seg=48)
    p.use(GOLD, flat=False).ring(at(-0.03), 0.72, 0.04, rot=R, seg=40, rseg=5)
    p.bone('cap', at(0), tuple(Vector(at(0)) + M @ Vector((0, 0.4, 0))))
    p.use(CREAM, 'cap', flat=False).lathe([(0.66, 0), (0.66, 0.15), (0.634, 0.214), (0.57, 0.24), (0, 0.24)], pos=at(-0.06), rot=R, seg=40)
    p.layer('dot')
    p.use(0xffffff, 'cap', flat=False).lathe([(0.36, 0), (0.355, 0.05), (0.31, 0.09), (0.17, 0.12), (0, 0.13)], pos=at(0.17), rot=R, seg=32)
    p.layer('arrow')                                                                    # going round and round
    N, th = 22, 0.085
    path = [at(0.21, math.radians(40 + 262 * i / N), 0.33) for i in range(N + 1)]
    p.use(0xffffff, 'cap', flat=False).tube(path, th, rseg=7)
    a1 = math.radians(40)
    tip = [(0.33 + 0.2, a1 + 0.0), (0.33 - 0.2, a1 + 0.0), (0.33, a1 - 0.92)]
    V = [at(d, a, r) for d in (0.15, 0.27) for r, a in tip]
    p.mesh(V, [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], bevel=0.03)
    p.layer('skin')
    p.build()


def record():
    p = MProp('prop_music_record', outline=0.014)
    F = (90, 0, 0)
    p.use(0x3a3350, flat=False).lathe([(0.48, -0.03), (0.5, -0.012), (0.5, 0.012), (0.48, 0.03), (0, 0.03)], rot=F, seg=36)
    for r in (0.46, 0.41):
        p.use(0x5b5278, flat=False).ring((0, 0, 0.031), r, 0.006, rot=F, seg=36, rseg=3)
    p.use(CREAM).disc((0, 0, 0.0), 0.36, 0.04, rot=F, bevel=0.01, seg=28)
    p.build()


def rack():
    p = MProp('prop_music_rack')
    W, H, S = 2.5, 3.6, 1.12
    p.use(WOOD).box((0, 0.42 + H / 2, 0), (W / 2, H / 2, 0.09), bevel=0.08)
    p.use(WOOD_L).box((0, 0.42 + H / 2, 0.06), (W / 2 - 0.1, H / 2 - 0.1, 0.05), bevel=0.05)
    for s in (-1, 1):
        p.use(WOOD_D).box((s * (W / 2 - 0.22), 0.3, 0), (0.12, 0.3, 0.1), bevel=0.04)
        p.use(WOOD_D).box((s * (W / 2 - 0.22), 0.07, 0.02), (0.16, 0.07, 0.42), bevel=0.05)
    for j in range(3):
        y = 0.42 + H / 2 + (1 - j) * S
        for i in (-0.5, 0.5):
            p.use(0xc58a4e).disc((i * S, y, 0.09), 0.52, 0.026, rot=(90, 0, 0), bevel=0.008, seg=32)   # a round seat for each record
            p.use(GOLD, flat=False).lathe(dome_profile(0.06, 0.07, n=2), pos=(i * S, y, 0.11), rot=(90, 0, 0), seg=10)
    p.build()


def star():
    p = MProp('prop_music_star')
    p.use(0xffc72e).prism(star_poly(0.78, inner=0.58, soft=3), -0.16, 0.16, bevel=0.13)
    p.use(0xffe07a).prism(star_poly(0.46, inner=0.6, soft=3), 0.13, 0.185, bevel=0.03)
    for s in (-1, 1):
        p.use(0xb98a4a, flat=False).tube([(s * 0.12, 0.6, 0), (s * 0.12, 4.2, 0)], 0.022, rseg=6)
    p.build()


RUG_Z = 3.6
STEP = 2.2                             # top of the step at the back


def stage():
    p = MProp('prop_music_stage', outline=0.02)
    D0, D1 = 0xe9c48f, 0xe2b880
    n, x0, w = 32, -19.2, 1.2
    for i in range(n):                                                                  # deck boards, running away from her
        p.use(D0 if i % 2 else D1).box((x0 + w * (i + 0.5), -0.1, 1.5), (w / 2 - 0.012, 0.1, 9), bevel=0.02)
    # a soft rug under the instrument in front
    for k, (c, a) in enumerate(((0xf6ead2, 1.0), (0xe9806a, 0.955), (0xf6ead2, 0.9), (0x8fd0bd, 0.865), (0x7cc3af, 0.5))):
        y = 0.022 + 0.006 * k
        V = [(math.cos(i / 64 * TAU) * 6.3 * a, y, RUG_Z + math.sin(i / 64 * TAU) * (2.75 - 6.3 * (1 - a))) for i in range(64)]
        if k == 0:                                                                      # its edge meets the floor
            n0 = len(V); V += [(x * 1.004, 0.0, RUG_Z + (z - RUG_Z) * 1.01) for x, _, z in V]
            F = [tuple(reversed(range(n0)))] + [(i, (i + 1) % n0, n0 + (i + 1) % n0, n0 + i) for i in range(n0)]
        else:
            F = [tuple(reversed(range(64)))]
        p.use(c).mesh(V, F)
    # the step at the back, where the resting instruments stand
    p.use(0xb9763f).box((0, STEP / 2, -5.2), (19.2, STEP / 2, 2.4), bevel=0.05)
    for x in range(-18, 19, 3):                                                         # panels along its face
        p.use(0xc98a50).box((x, STEP / 2 - 0.06, -2.8), (1.3, STEP / 2 - 0.3, 0.03), bevel=0.02)
    for i in range(n):
        p.use(0xe0aa70 if i % 2 else 0xd69c62).box((x0 + w * (i + 0.5), STEP - 0.05, -5.15), (w / 2 - 0.012, 0.05, 2.55), bevel=0.02)
    p.use(GOLD).box((0, STEP - 0.16, -2.72), (19.2, 0.035, 0.05), bevel=0.02)
    p.layer('curtain')                                                                  # soft folds, white: tinted by the game
    cols, rows, W, H = 184, 3, 38.4, 13.0
    V, F = [], []
    for j in range(rows + 1):
        for i in range(cols + 1):
            u = i / cols
            f = math.sin(u * TAU * 23) * 0.24 + math.sin(u * TAU * 9.1 + 1) * 0.12
            V.append(((u - 0.5) * W, STEP - 0.2 + H * j / rows, -7.7 + f * (1.0 - 0.25 * j / rows)))
    for j in range(rows):
        for i in range(cols):
            a = j * (cols + 1) + i
            F.append((a, a + 1, a + cols + 2, a + cols + 1))
    p.use(0xffffff, flat=False).mesh(V, F)
    p.layer('skin')
    p.build()


for nm, fn in (('guitar', guitar), ('piano', piano), ('drums', drums), ('xylo', xylo), ('mallet', mallet), ('loop', loop), ('record', record), ('rack', rack), ('star', star), ('stage', stage)):
    if want('prop_music_' + nm):
        fn()
