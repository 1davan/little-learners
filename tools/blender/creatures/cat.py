import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from clay import *
from mathutils import Matrix

# Cat: an orange tabby kitten. Wide head with little cheek tufts, tall pointed ears, one muzzle pad the code mouth sits
# on, tapered tabby stripes, cream mittens and socks, a long curling ringed tail and fine ink whiskers (their own thin
# layer). Head, body, arms, legs and tail are separate shells (see clay.py), so nothing webs or streaks.
FUR = 0xffa142      # orange tabby
STRIPE = 0xe06d24   # darker tabby stripes
CREAM = 0xfff1dc    # muzzle, bib, paws, tail tip
PINK = 0xffa9c6     # inner ears, pads
NOSE = 0xff7fa6     # little pink nose
WHISK = 0x3a2838    # whiskers: ink, so fill + outline read as one fine stroke


class Cat(Clay):
    """The 'whiskers' layer is a set of thin flat ribbons lying on the cheeks. Their normals point straight out of /
    into the face, so the game's ink outline (back faces pushed out along the normals) sinks into the cheek instead of
    fattening the stroke: each whisker reads as one fine ink line."""
    def _skin(self):
        if self._cur != 'whiskers':
            return super()._skin()
        import bmesh
        inv = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))
        sk = self._skin_obj
        verts, faces, norms = [], [], []
        for pts in WHISKERS:
            P, N = [], []
            n_s = 9
            for k in range(n_s):     # sample the polyline evenly and snap each sample onto the cheek
                t = k / (n_s - 1) * (len(pts) - 1)
                i = min(int(t), len(pts) - 2); f = t - i
                x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f
                y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f
                ok, loc, nrm, _ = sk.ray_cast(G((x, y, 3.0)), (G((0, 0, -1)) - G((0, 0, 0))).normalized())
                gp, gn = inv @ loc, (inv @ nrm).normalized()
                P.append(gp + gn * 0.012); N.append(gn)
            base = len(verts)
            for k in range(n_s):
                tg = (P[min(k + 1, n_s - 1)] - P[max(k - 1, 0)]).normalized()
                bn = N[k].cross(tg).normalized()
                w = 0.0105 * (1 - 0.55 * k / (n_s - 1))
                h = 0.003
                for sb, sn in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
                    verts.append(G(tuple(P[k] + bn * (w * sb) + N[k] * (h * sn))))
                    norms.append(G(tuple(N[k] * sn)) - G((0, 0, 0)))
            for k in range(n_s - 1):
                a0, a1 = base + 4 * k, base + 4 * (k + 1)
                faces += [(a0, a1, a1 + 1, a0 + 1), (a0 + 2, a1 + 2, a1 + 3, a0 + 3), (a0 + 3, a1 + 3, a1, a0), (a0 + 1, a1 + 1, a1 + 2, a0 + 2)]
            e = base + 4 * (n_s - 1)
            faces += [(base + 3, base + 2, base + 1, base), (e, e + 1, e + 2, e + 3)]
        me = bpy.data.meshes.new('whiskers')
        me.from_pydata([tuple(v) for v in verts], [], faces)
        me.update()
        # make windings face outward (front strip toward the viewer)
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new('whiskers', me)
        bpy.context.scene.collection.objects.link(ob)
        for poly in me.polygons:
            poly.use_smooth = True
        me.normals_split_custom_set_from_vertices([tuple(n) for n in norms])
        return ob


c = Cat('cat', base=FUR)

HY = 1.72           # head centre height
R = 0.64            # face sphere radius
FS = 1.1            # face scale (bigger kitten eyes)
RE = R * FS         # effective face radius

# ---------- head: wide and round, a pointed tuft of fur low on each cheek ----------
SKULL = U(0.2, ell((0, HY + 0.02, 0), (0.74, 0.565, 0.6)), both(ell((0.34, HY - 0.2, 0.03), (0.41, 0.34, 0.4))))
TUFT = both(tube([(0.6, HY - 0.14, 0.0), (0.76, HY - 0.215, 0.0), (0.865, HY - 0.215, 0.0)], [0.14, 0.085, 0.025], 14))
MUZZLE = ell((0, HY - 0.205, 0.44), (0.29, 0.165, 0.21))
EAR = Leaf([(0.40, HY + 0.27, -0.05), (0.50, HY + 0.58, -0.05), (0.59, HY + 0.89, -0.01)], [0.285, 0.17, 0.052], [0.13, 0.085, 0.045], face=(0.22, 0.05, 1), dish=0.05, dish_w=0.7)
NOSEB = U(0.04, ell((0, HY - 0.045, 0.625), (0.078, 0.042, 0.05)), ell((0, HY - 0.075, 0.63), (0.036, 0.036, 0.045)))
HEAD = U(0.035, U(0.07, SKULL, MUZZLE, TUFT, both(EAR)), NOSEB)

def ear_weights(P):
    t = EAR.local(P * np.stack([np.sign(P[:, 0]) + (P[:, 0] == 0), np.ones(len(P)), np.ones(len(P))], 1))[2]
    on = step(HY + 0.4, HY + 0.6, P[:, 1]) * step(0.22, 0.34, np.abs(P[:, 0]))
    k = step(0.4, 0.75, t)
    out = {'head': 1 - on}
    for s, n in ((-1, 'L'), (1, 'R')):
        m = on * (P[:, 0] * s > 0)
        out[f'ear.{n}.1'], out[f'ear.{n}.2'] = m * (1 - k), m * k
    return out

def crown(x0, spread, a0, a1, w):
    """a tapered stripe from the forehead back over the crown (a = degrees from the top of the head toward the face)"""
    def g(P, N):
        a = np.degrees(np.arctan2(P[:, 2], P[:, 1] - HY + 0.15))
        m = np.clip(1 - ((a - (a0 + a1) / 2) / ((a1 - a0) / 2)) ** 2, 0, 1)
        d = np.abs(np.abs(P[:, 0]) - x0 - spread * (a1 - a) / 100) - w * np.sqrt(m)
        return np.maximum(d, 0.02 - (P[:, 1] - HY))
    return g

def wrap(cy, a0, a1, w, y0=0.0, slope=0.0):
    """a tapered stripe lying round the side (a = degrees round from the front)"""
    def g(P, N):
        a = np.degrees(np.arctan2(np.abs(P[:, 0]), P[:, 2]))
        u = (a - a0) / (a1 - a0)
        m = np.clip(4 * u * (1 - u), 0, 1) if a1 < 180 else np.clip(u * 2.2, 0, 1)
        over = np.maximum(np.maximum(-u, (u - 1) if a1 < 180 else -1), 0) * math.radians(a1 - a0) * 0.5
        return np.abs(P[:, 1] - cy - slope * (u - 0.5)) - w * np.sqrt(m) + over
    return g

c.part('head', HEAD, bones=ear_weights, voxel=0.034, tris=2900, keep=(lambda P: P[:, 1] > HY + 0.42, 900), paints=[
    (STRIPE, crown(0.0, 0.0, -20, 66, 0.055), 0.075), (STRIPE, crown(0.17, 0.05, -14, 60, 0.05), 0.075),
    (STRIPE, wrap(HY + 0.1, 60, 122, 0.042, slope=0.07), 0.075), (STRIPE, wrap(HY - 0.05, 64, 126, 0.04, slope=0.02), 0.075),
    (PINK, every(both_p(EAR.inner(0.58, 0.16, 0.9, 0.35)), off(SKULL, 0.03))),
    (CREAM, Up(0.08, disc((-0.12, HY - 0.2), (0.19, 0.155), zmin=0.3), disc((0.12, HY - 0.2), (0.19, 0.155), zmin=0.3), disc((0, HY - 0.27), (0.17, 0.12), zmin=0.3))),
    (NOSE, solid(lambda P: NOSEB(P) - 0.004), 0.025),
])

# ---------- body: a small soft pear, three stripes across the back ----------
BODY = U(0.28, ell((0, 0.63, 0.01), (0.455, 0.385, 0.42)), ell((0, 0.98, 0), (0.33, 0.31, 0.3)))
c.part('body', BODY, bones='body', voxel=0.045, tris=800, ao=[(HEAD, 0.16, 0.4)], paints=[
    (STRIPE, wrap(y, a, 180.01, 0.052, slope=0.05), 0.085) for y, a in ((0.52, 92), (0.74, 84), (0.95, 92))] + [
    (CREAM, disc((0, 0.71), (0.28, 0.35)))])

# ---------- arms: hanging relaxed, cream mittens with pink pads ----------
SH, ELB, WR = (0.385, 1.01, 0.04), (0.565, 0.79, 0.07), (0.665, 0.58, 0.14)
PAW = Frame((0.69, 0.52, 0.165), arr(WR) - arr(ELB), (0.1, 0.1, 1))
c.part('arm', U(0.06, tube([SH, ELB, WR], [0.13, 0.115, 0.105]), PAW.f(paw3(0.135, 0.135, 0.12, 0.057, 0.045))), bones='arm.R', mirror=True,
       voxel=0.028, tris=480, paints=[(CREAM, PAW.p(lambda P, N: -0.075 - P[:, 1]))] + pads3(PAW, PINK, 0.135, 0.135, 0.029, (0.072, 0.056)))

# ---------- legs: short, with cream socks and three toes ----------
FOOT = Frame((0.285, 0.0, 0.15), (0, 1, 0), (0.16, 0, 1))
c.part('leg', floor_flat(U(0.09, cone((0.245, 0.44, 0.02), (0.27, 0.16, 0.07), 0.17, 0.15), FOOT.f(foot3(0.17, 0.11, 0.225, 0.07)))),
       bones='leg.R', mirror=True, voxel=0.03, tris=640, ao=[(BODY, 0.1, 0.12)],
       paints=[(CREAM, FOOT.p(lambda P, N: 0.045 - P[:, 2] + 0.6 * np.maximum(P[:, 1] - 0.1, 0)))])

# ---------- long curvy tail, ringed, with a full cream tip ----------
TAIL = [(0, 0.46, -0.36), (0.12, 0.4, -0.72), (0.32, 0.6, -0.92), (0.42, 0.96, -0.9), (0.36, 1.26, -0.78)]
AT = along(TAIL)
ring = lambda t0, t1: (lambda P, N: (np.abs(AT(P)[0] - (t0 + t1) / 2) - (t1 - t0) / 2) * 1.5)
TB = ['tail.1', 'tail.2', 'tail.3', 'tail.4']
c.part('tail', tube(TAIL, [0.115, 0.105, 0.1, 0.11, 0.105]), bones=chain_weights(TAIL, TB), voxel=0.032, tris=600,
       paints=[(STRIPE, ring(a, a + 0.075)) for a in (0.24, 0.4, 0.56, 0.72)] + [(CREAM, ring(0.87, 1.2))])

# ---------- whiskers: fine tapered strokes fanning out from the muzzle pad over the cheeks ----------
WHISKERS = []
for s in (-1, 1):
    for dy0, dy1, dy2 in ((-0.15, -0.13, -0.1), (-0.22, -0.235, -0.26)):
        WHISKERS.append([(s * 0.33, HY + dy0), (s * 0.45, HY + dy1), (s * 0.6, HY + dy2)])
c.layer('whiskers', base=WHISK, target_faces=900)
c.layer('skin')

# ---------- rig ----------
c.neck = (1.12, 1.3)
c.bone('body', (0, 0.3, 0), (0, 1.18, 0))
c.bone('head', (0, 1.3, 0), (0, 2.3, 0), parent='body')
c.arm_bone(SH, PAW.at((0, 0.02, 0)))
for s, n in ((-1, 'L'), (1, 'R')):
    c.chain('ear.' + n, [(s * 0.4, HY + 0.32, -0.04), (s * 0.5, HY + 0.58, -0.04), (s * 0.6, HY + 0.88, 0.0)], 'head')
    c.bone('leg.' + n, (s * 0.27, 0.42, 0.04), (s * 0.29, 0.08, 0.2), parent='body')
c.chain('tail', TAIL, 'body')

c.fit_face(HEAD, HY, R, scale=FS, lift=0.015, eyeSize=1.08)
PALM = PAW.at((0, 0, 0.12))
for k, p in dict(nose=(0, HY - 0.05), eyeL=(-0.36 * RE, HY + 0.12 * RE), eyeR=(0.36 * RE, HY + 0.12 * RE),
                 mouth=(0, HY - 0.3 * RE), tummy=(0, 0.72), handL=(-PALM[0],) + PALM[1:], handR=PALM,
                 footL=(-0.3, 0.11), footR=(0.3, 0.11), earL=(-0.48, HY + 0.5), earR=(0.48, HY + 0.5)).items():
    c.anchor(k, p, 'head' if p[1] > 1.2 else 'body')
c.build()
