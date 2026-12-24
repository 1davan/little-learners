"""VOCAB.md batch 2b: sea, bird, desert and tiny animals (words 47-60). One script, several models (ONLY=prop_word_whale,...).
Shares the figurine helpers of prop_words_animals2a.py (Fig, Frame, palette, face size), so the whole batch is one toy box.
  prop_word_whale     a big blue teardrop along x, small upturned fluke, a white three-drop spout (spout bone rises)
  prop_word_dolphin   a leaping arc out of a little white splash base: beak, curved fin, forked tail
  prop_word_shark     a friendly slate torpedo: tall back fin, crescent tail, a smile of rounded white teeth, gill lines
  prop_word_octopus   a big purple dome on eight fat curled arms (four front arms spring: tailArmA..D), rose suckers
  prop_word_seal      lying with head and chest raised, flippers, whisker pads with whisker tubes, ink nose
  prop_word_parrot    red, on a wood perch stand, wings banded yellow then blue, long tail past the perch, hooked beak
  prop_word_flamingo  pink, standing on one fat leg, S neck, bent beak with an ink tip
  prop_word_camel     tan, two big humps, long U-curved neck, droopy lip, broad feet
  prop_word_yak       stocky, a shaggy brown coat to the ground in scalloped locks, wide cream horns, forelock
  prop_word_ant       dark brown, three clear beads along x on a thin waist, six thin elbowed legs, elbowed club feelers
Word-card variants of reused models (the originals stay untouched):
  prop_word_starfish  orange baked in, upright in a little sand mound and leaning back toward the camera, bumpy, no face
  prop_word_spider    a lighter purple spider raised on eight fat arched legs, cute code face
Sea animals and the ant lie along x (front toward +x); their code face is turned toward the camera with the head."""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from prop_words_animals2a import *          # Fig, Frame, Ry, ell, seg_dist, polyline_param, quad_body, palette, FACE_*
from mathutils import Vector, Euler


# =====================================================================================================
# WHALE
# =====================================================================================================
SKY_D = 0x63b6ec


def whale():
    c = Fig('prop_word_whale', BLUE, 5500, voxel=0.017, outline=0.028)
    c.target_faces = 2800
    c.refine = (0.06, 1)
    # a big rounded teardrop, the tail stock curving up to a heart-shaped fluke
    c.blob((0.2, 0.68, 0), (0.86, 0.66, 0.64))
    c.blob((0.5, 0.62, 0), (0.6, 0.6, 0.6))
    c.curve([(-0.35, 0.6, 0), (-0.8, 0.62, 0), (-1.08, 0.82, 0), (-1.2, 1.08, 0)], [0.5, 0.33, 0.2, 0.12], group='main', per=6)
    c.lay('fluke', BLUE, 900)
    for s in (-1, 1):
        A = Vector((-0.45, 0.35, s * 0.82)).normalized()
        c.plate([(0.0, -0.13), (0.24, -0.2), (0.5, -0.12), (0.62, 0.08), (0.42, 0.12), (0.2, 0.13), (0.0, 0.12)], (-1.2, 1.1, s * -0.02), A, Vector((-0.6, 0.8, 0)), 0.13, puff=0.2)
    c.layer('skin')
    for s in (-1, 1):
        c.blob((0.36, 0.27, s * 0.62), (0.27, 0.075, 0.15), rot=(s * 25, -34 * s, -22), group='flip%d' % s)
    # pale tummy with three long grooves
    edge = lambda p: 0.4 + 0.1 * max(0.0, p.x - 0.3)
    tummy = lambda p: c.owner(p) == 'main' and p.y < edge(p) and p.x > -0.85
    c.paint_fn(lambda p, n: tummy(p), lite(SKY, 0.4))
    c.paint_fn(lambda p, n: tummy(p) and p.x < 0.72 and any(abs(p.y - y) < 0.016 for y in (0.29, 0.19)), SKY_D)
    # the spout: a fountain that rises and curls over to both sides, with drops at the tips
    c.lay('spout', lite(SKY, 0.45), 1300, voxel=0.011)
    S0 = Vector((0.3, 1.3, 0))
    for s in (-1, 1):
        c.curve([tuple(S0 + Vector(q)) for q in ((0, -0.05, 0), (s * 0.03, 0.22, 0), (s * 0.16, 0.42, 0), (s * 0.36, 0.42, 0), (s * 0.43, 0.24, 0))],
                [0.075, 0.085, 0.1, 0.1, 0.06], group='jet', per=6)
    c.blob(tuple(S0 + Vector((0, 0.62, 0))), (0.075, 0.1, 0.075), group='d0')
    for s in (-1, 1):
        c.blob(tuple(S0 + Vector((s * 0.47, 0.06, 0))), (0.06, 0.08, 0.06), group='d%d' % s)
    c.layer('skin')
    c.neck = (0, 0)
    c.bone('body', (0.0, 0.2, 0), (0.0, 1.1, 0))
    c.bone('head', (0.3, 0.3, 0), (0.3, 1.2, 0), parent='body', region=lambda q: q.x > 0.15 and c._cur == 'skin')
    c.bone('spout', tuple(S0), tuple(S0 + Vector((0, 0.6, 0))), parent='body', region=lambda q: c._cur == 'spout')
    c.chain('tail', [(-0.6, 0.62, 0), (-1.0, 0.78, 0), (-1.3, 1.1, 0)], 'body', region=lambda q: q.x < -0.5 and c._cur in ('skin', 'fluke'))
    c.rigid['spout'] = 'spout'
    c.face(center=(0.5, 0.74, 0.1), radius=0.56, faceScale=FACE_S, eyeSize=EYE, yaw=30, fit=1)
    c.build()


# =====================================================================================================
# DOLPHIN
# =====================================================================================================
def dolphin():
    BODY = mix(SKY, GREY, 0.5)
    c = Fig('prop_word_dolphin', BODY, 5500, voxel=0.014)
    c.target_faces = 3000
    c.quadriflow = False                 # quadriflow collapses the thin fins
    spine = [(-0.82, 0.32, 0), (-0.55, 0.72, 0), (-0.15, 1.06, 0), (0.3, 1.16, 0), (0.66, 1.02, 0), (0.86, 0.88, 0)]
    rad = [0.09, 0.2, 0.31, 0.33, 0.28, 0.2]
    c.curve(spine, rad, group='main', per=5)
    c.capsule((0.86, 0.88, 0), (1.18, 0.74, 0), 0.11, r2=0.075, group='beak')
    # dorsal fin, flippers, forked tail: flat rounded plates (mesh slabs)
    c.slab([(0.2, 0), (0.04, 0.16), (-0.12, 0.3), (-0.3, 0.38), (-0.24, 0.16), (-0.24, 0)], (0.02, 1.3, 0), (1, 0, 0), (0, 1, 0), 0.11, r=0.04)
    for s in (-1, 1):
        A = Vector((-0.45, -0.8, 0)).normalized()
        B = Vector((0, -0.25, s)).normalized()
        c.slab([(0.0, -0.08), (0.22, -0.04), (0.36, 0.1), (0.3, 0.24), (0.1, 0.18), (0.0, 0.08)], (0.46, 0.86, s * 0.2), A, B, 0.08, r=0.05)
    for sgn in (-1, 1):                          # forked tail: two lobes in a V at the tail tip
        c.slab([(0.0, -0.06), (0.24, -0.04), (0.32, 0.08), (0.22, 0.12), (0.0, 0.06)], (-0.84, 0.34, 0),
               Vector((-0.55, 0.62 * sgn, 0)).normalized(), Vector((0.62 * sgn, 0.55, 0)).normalized() * sgn, 0.08, r=0.04)
    # white tummy: the underside of the arc
    P = [Vector(q) for q in spine]
    def under(p, n):
        if c.owner(p) not in ('main', 'beak'):
            return False
        best = (1e9, None, None)
        for a, b in zip(P, P[1:]):
            d, t = seg_dist(p, a, b)
            if d < best[0]:
                best = (d, a.lerp(b, t), (b - a).normalized())
        ctr, tan = best[1], best[2]
        up = Vector((-tan.y, tan.x, 0))
        return (Vector(p) - ctr).normalized().dot(up) < -0.25 and abs(p.z) < 0.3
    c.paint_fn(under, WHITE)
    # splash base: a flat white puddle with a crown of fat drops round the tail
    c.lay('splash', WHITE, 1600, voxel=0.011)
    c.cyl((-0.55, 0.0, 0), 0.5, 0.08, r2=0.46, bevel=0.04, scale=(1.0, 0.8))
    for k in range(7):
        a = TAU * k / 7 + 0.3
        q = Vector((-0.55 + math.cos(a) * 0.36, 0.12, math.sin(a) * 0.28))
        c.blob(tuple(q), (0.08, 0.12, 0.08), group='sd%d' % k)
        c.blob(tuple(q + Vector((math.cos(a) * 0.08, 0.14, math.sin(a) * 0.06))), (0.055, 0.06, 0.055), group='sd%d' % k)
    c.paint_fn(lambda p, n: p.y < 0.075 and n.y > 0.4, SKY)
    c.layer('skin')
    c.neck = (0, 0)
    c.bone('body', (-0.2, 0.3, 0), (-0.2, 1.2, 0))
    c.bone('head', (0.5, 0.7, 0), (0.5, 1.5, 0), parent='body', region=lambda q: q.x > 0.4 and c._cur == 'skin')
    c.chain('tail', [(-0.45, 0.8, 0), (-0.75, 0.42, 0), (-0.95, 0.12, 0)], 'body', region=lambda q: q.x < -0.45 and c._cur == 'skin')
    c.rigid['splash'] = 'body'
    c.face(center=(0.62, 1.04, 0.06), radius=0.36, faceScale=FACE_S, eyeSize=EYE * 1.12, yaw=34, fit=1)
    c.build()


# =====================================================================================================
# SHARK
# =====================================================================================================
def shark():
    BODY = mix(SLATE, BLUE, 0.32)
    c = Fig('prop_word_shark', BODY, 5500, voxel=0.016, outline=0.028)
    c.target_faces = 3000
    # a chubby torpedo: a big round front that holds the face, a blunt nose, tapering to the tail
    c.blob((0.3, 0.66, 0), (0.7, 0.54, 0.53))
    c.blob((0.62, 0.7, 0.04), (0.46, 0.42, 0.46))
    c.curve([(-0.1, 0.64, 0), (-0.6, 0.62, 0), (-0.98, 0.68, 0), (-1.2, 0.76, 0)], [0.48, 0.32, 0.18, 0.11], per=6)
    c.lay('fins', BODY, 1500)
    c.plate([(0.4, -0.12), (0.3, 0.16), (0.1, 0.44), (-0.14, 0.62), (-0.2, 0.5), (-0.17, 0.2), (-0.26, -0.12)], (0.1, 1.14, 0), (1, 0, 0), (0, 1, 0), 0.15, puff=0.25)
    c.plate([(0.16, -0.1), (0.14, 0.12), (-0.06, 0.4), (-0.32, 0.62), (-0.38, 0.52), (-0.26, 0.24), (-0.2, 0.0), (-0.24, -0.2), (-0.34, -0.36), (-0.26, -0.42), (-0.02, -0.28)],
            (-1.2, 0.78, 0), (1, 0, 0), (0, 1, 0), 0.13, puff=0.2)
    for s in (-1, 1):
        A = Vector((-0.45, -0.32, s * 0.8)).normalized()
        c.plate([(0.0, -0.17), (0.3, -0.1), (0.52, 0.06), (0.46, 0.15), (0.24, 0.16), (0.0, 0.14)], (0.18, 0.44, s * 0.42), A, Vector((-0.8, 0.0, -s * 0.45)), 0.11, puff=0.2)
    c.layer('skin')
    YAW = 34
    Fm = Frame((0.52, 0.72, 0.06), yaw=YAW)
    c.paint_fn(lambda p, n: c.owner(p) == 'main' and p.y < 0.54 + 0.06 * max(0, p.x) - 0.05 * max(0, -p.x) and p.x > -1.05, WHITE)
    # three curved gill lines, their own thin inked strokes on the near and far side
    def gills():
        for s in (1, -1):
            for k in range(3):
                x0 = -0.08 - k * 0.13
                pts = []
                for j in range(7):
                    u = -1 + j / 3
                    h = c.on_body((x0 + 0.06 * u * u, 0.78 + 0.13 * u, 0), (0, 0, s))
                    pts.append(tuple(h + Vector((0, 0, s * 0.002))))
                c.tube(pts, 0.018, rseg=6)
    c.lay('gills', dark(BODY, 0.45), 600, voxel=0.0065)
    c.lazy['gills'] = gills
    line = smile(c, Fm, W=0.34, y=-0.1, dip=0.13, r=0.046)
    c.lay('teeth', WHITE, 620, voxel=0.007)
    dz = Vector(Fm.d((0, 0, 1)))
    def teeth():
        for k in (2, 4, 6, 8, 10, 12, 14):                       # rounded little triangles hanging from the smile
            c.curve([tuple(line[k] + Vector((0, 0.032, 0)) + dz * 0.03), tuple(line[k] + Vector((0, 0.0, 0)) + dz * 0.036), tuple(line[k] + Vector((0, -0.03, 0)) + dz * 0.03)],
                    [0.036, 0.03, 0.013], group='t%d' % k, per=4)
    c.lazy['teeth'] = teeth
    c.layer('skin')
    c.neck = (0, 0)
    c.bone('body', (0.0, 0.2, 0), (0.0, 1.1, 0))
    c.bone('head', (0.45, 0.3, 0), (0.45, 1.1, 0), parent='body', region=lambda q: q.x > 0.3 and c._cur == 'skin')
    c.chain('tail', [(-0.6, 0.62, 0), (-1.05, 0.7, 0), (-1.5, 0.85, 0)], 'body', region=lambda q: q.x < -0.5 and c._cur in ('skin', 'fins'))
    c.rigid['teeth'] = 'head'
    c.rigid['gills'] = 'body'
    c.face(center=Fm.p((0, 0.12, 0)), radius=0.5, faceScale=FACE_S, eyeSize=EYE, yaw=YAW, mouth=0)
    c.build()


# =====================================================================================================
# OCTOPUS
# =====================================================================================================
def octopus():
    c = Fig('prop_word_octopus', PURPLE, 8000, voxel=0.015)
    c.target_faces = 4400
    c.resolution = 0.012                  # fine metaball grid so the little suckers survive
    HY = 1.32
    c.blob((0, HY, -0.04), (0.66, 0.7, 0.6))
    c.blob((0, 0.82, 0.0), (0.56, 0.32, 0.52))
    arms = []
    n = 8
    for i in range(n):
        a = TAU * (i + 0.5) / n                    # i = 3, 4 straddle the front (+z)
        d = Vector((math.sin(a), 0, math.cos(a)))
        U = Vector((0, 1, 0))
        pts = [d * 0.3 + U * 0.72, d * 0.58 + U * 0.24, d * 0.84 + U * 0.13, d * 1.04 + U * 0.2, d * 1.12 + U * 0.38,
               d * 1.04 + U * 0.54, d * 0.9 + U * 0.52]
        c.curve([tuple(p) for p in pts], [0.21, 0.18, 0.15, 0.13, 0.11, 0.09, 0.075], group='arm%d' % i, per=4)
        arms.append((i, pts, d))
    # rose suckers: two rows of dots on the underside of each curled tip (it faces outward once the tip curls up);
    # ray-cast onto the finished arms so they sit half proud of the skin
    c.lay('suckers', ROSE, 1500, voxel=0.007)
    def suckers():
        for i, pts, d in arms:
            P = [Vector(p) for p in pts]
            for k, t in enumerate((2.6, 3.2, 3.8, 4.4, 4.95)):
                j = min(int(t), len(P) - 2)
                q = P[j].lerp(P[j + 1], t - j)
                tan = (P[j + 1] - P[j]).normalized()
                ad, ay = tan.dot(d), tan.y
                under = (d * ay - Vector((0, 1, 0)) * ad).normalized()
                side = tan.cross(under).normalized()
                sz = 0.078 - 0.008 * k
                for sgn in (0,):
                    o = q + under * 0.4
                    h = c.surface(o.x, o.y, o.z, dir=tuple(-under))
                    if h is not None and (h - q).length < 0.3:
                        c.blob(tuple(h - under * 0.012), (sz, sz, sz * 0.75), group='s%d%d%d' % (i, k, sgn))
    c.lazy['suckers'] = suckers
    c.layer('skin')
    c.neck = (0.62, 0.84)                          # the whole face (its mouth is low on the dome) turns with the head
    c.bone('body', (0, 0.2, 0), (0, 0.7, 0))
    c.bone('head', (0, 0.72, 0), (0, 2.1, 0), parent='body', region=lambda q: q.y > 0.6 and math.hypot(q.x, q.z) < 0.72)
    for k, i in enumerate((2, 3, 4, 5)):
        _, pts, d = arms[i]
        c.bone('tailArm' + 'ABCD'[k], tuple(pts[1]), tuple(pts[3]), parent='body',
               region=lambda q, d=d: Vector((q.x, 0, q.z)).dot(d) > 0.45 and q.y < 0.8)
    c.face(center=(0, 1.12, 0.0), radius=0.6, faceScale=FACE_S, eyeSize=EYE, fit=1)
    c.build()


# =====================================================================================================
# SEAL
# =====================================================================================================
def seal():
    c = Fig('prop_word_seal', GREY, 5500, voxel=0.016)
    c.target_faces = 3200
    # bean body lying along x (tail toward -x), chest raised at the front
    spine = [(-1.05, 0.2, -0.05), (-0.6, 0.3, -0.04), (-0.1, 0.42, 0), (0.3, 0.72, 0.02), (0.42, 1.12, 0.04)]
    c.curve(spine, [0.13, 0.32, 0.42, 0.4, 0.36], per=5)
    HY = 1.5
    H = Frame((0.42, HY, 0.1), yaw=22)
    c.blob(H.p((0, 0.02, -0.04)), (0.48, 0.44, 0.44), group='head')
    for s in (-1, 1):
        c.blob(H.p((s * 0.13, -0.17, 0.32)), (0.17, 0.135, 0.15), group='head')     # whisker pads
    # front flippers at the chest, tail flippers together
    for s in (-1, 1):
        c.blob((0.4, 0.02, s * 0.34), (0.24, 0.07, 0.13), rot=(0, s * -35, s * 12), group='ff%d' % s)
        c.blob((0.3, 0.12, s * 0.24), (0.14, 0.1, 0.12), group='ff%d' % s)
    for s in (-1, 1):
        c.blob((-1.14, 0.0, s * 0.13), (0.2, 0.065, 0.12), rot=(0, s * 30, 0), group='tf%d' % s)
        c.blob((-1.0, 0.06, s * 0.05), (0.12, 0.08, 0.1), group='tf%d' % s)
    c.paint_fn(lambda p, n: c.owner(p) == 'main' and ell(H.p((0, -0.95, 0.42)), (0.33, 0.62, 0.42), H.rot((-12, 0, 0)))(p), lite(GREY, 0.62))
    c.mirror(lambda s: c.paint(('pad', s), H.p((s * 0.13, -0.17, 0.42)), (0.16, 0.125, 0.12), lite(GREY, 0.62), rot=H.rot()))
    for s in (-1, 1):
        for k, (dx, dy) in enumerate(((0.08, -0.1), (0.17, -0.13), (0.11, -0.2))):
            c.paint(('wd', s, k), H.p((s * dx, dy, 0.45)), (0.018, 0.018, 0.08), SLATE, rot=H.rot())
    c.lay('nose', INK, 300, voxel=0.007)
    c.blob(H.p((0, -0.06, 0.455)), (0.1, 0.068, 0.06), group='n')
    c.lay('whiskers', SLATE, 500, voxel=0.006)
    for s in (-1, 1):
        for k, ang in enumerate((24, 4, -16)):
            a = math.radians(ang)
            y0 = -0.15 + 0.035 * (1 - k)
            c.tube([H.p((s * 0.24, y0, 0.36)), H.p((s * (0.24 + 0.16 * math.cos(a)), y0 + 0.13 * math.sin(a), 0.37)), H.p((s * (0.24 + 0.32 * math.cos(a)), y0 + 0.3 * math.sin(a), 0.32))], [0.017, 0.015, 0.011], rseg=8)
    c.layer('skin')
    c.neck = (1.08, 1.2)
    c.bone('body', (-0.2, 0.2, 0), (-0.2, 1.0, 0))
    c.bone('head', (0.42, 1.08, 0.1), (0.42, 2.0, 0.1), parent='body', region=lambda q: q.y > 1.05)
    c.chain('tail', [(-0.6, 0.3, 0), (-1.0, 0.2, 0), (-1.35, 0.08, 0)], 'body', region=lambda q: q.x < -0.55)
    c.rigid['nose'] = 'head'
    c.rigid['whiskers'] = 'head'
    c.face(center=H.p((0, 0.07, 0)), radius=0.49, faceScale=FACE_S, eyeSize=EYE, yaw=H.yaw, fit=1, mouthY=-0.12)
    c.build()


# =====================================================================================================
# PARROT
# =====================================================================================================
def parrot():
    c = Fig('prop_word_parrot', RED, 6500, voxel=0.015)
    c.target_faces = 2600
    PY = 0.62                                     # perch height
    BY = PY + 0.62
    HY = BY + 0.66
    c.blob((0, BY, 0), (0.4, 0.55, 0.38), rot=(-10, 0, 0))
    c.blob((0, HY, 0.06), (0.4, 0.38, 0.38))
    # folded wings banded red -> yellow -> blue (own layer, wing bones)
    c.lay('wings', RED, 1000, voxel=0.011)
    for s, n in ((-1, 'L'), (1, 'R')):
        c.blob((s * 0.4, BY + 0.06, -0.02), (0.13, 0.42, 0.3), rot=(12, s * 8, s * 8), group='w' + n)
        c.blob((s * 0.38, BY - 0.36, -0.12), (0.1, 0.2, 0.16), rot=(25, 0, s * 6), group='w' + n)
    c.paint_fn(lambda p, n: p.y < BY - 0.02, YELLOW)
    c.paint_fn(lambda p, n: p.y < BY - 0.24, BLUE)
    # long tail feathers hanging down past the perch
    c.lay('tailf', BLUE, 800, voxel=0.01)
    feather = [(0.0, -0.09), (0.26, -0.11), (0.6, -0.1), (0.82, -0.06), (0.88, 0.0), (0.82, 0.06), (0.6, 0.1), (0.26, 0.11), (0.0, 0.09)]
    for k, (x, z, ang) in enumerate(((-0.1, -0.2, -8), (0.1, -0.22, 8), (0.0, -0.27, 0))):
        a = math.radians(ang)
        down = Vector((math.sin(a), -1, -0.1)).normalized()
        c.slab(feather, (x, BY - 0.3, z), down, Vector((math.cos(a), math.sin(a), 0)), 0.07, r=0.05)
    c.paint_fn(lambda p, n: abs(p.x) < 0.07 and p.z < -0.24, RED)
    # big hooked cream beak
    c.lay('beak', CREAM, 500, voxel=0.007)
    c.curve([(0, HY + 0.02, 0.36), (0, HY + 0.02, 0.5), (0, HY - 0.1, 0.58), (0, HY - 0.24, 0.52)], [0.13, 0.11, 0.075, 0.035], group='up')
    c.blob((0, HY - 0.17, 0.4), (0.09, 0.07, 0.08), group='lo')
    c.paint_fn(lambda p, n: c.owner(p) == 'lo', dark(CREAM, 0.35))
    # feet gripping the perch
    c.lay('feet', GREY, 400, voxel=0.008)
    for s in (-1, 1):
        for k in (-1, 1):
            c.blob((s * 0.14 + k * 0.05, PY + 0.08, 0.12), (0.04, 0.07, 0.06), group='ft%d%d' % (s, k))
    # perch stand
    c.lay('perch', WOOD, 800, voxel=0.012)
    c.capsule((-0.56, PY, 0.04), (0.56, PY, 0.04), 0.075, group='bar')
    for s in (-1, 1):
        c.capsule((s * 0.56, PY, 0.04), (s * 0.56, 0.08, 0.04), 0.06, group='post%d' % s)
        c.blob((s * 0.56, 0.05, 0.04), (0.16, 0.05, 0.2), group='foot%d' % s)
    c.paint_fn(lambda p, n: c.owner(p) == 'bar' and any(abs(p.x - x) < 0.018 for x in (-0.25, 0.3)), dark(WOOD, 0.25))
    c.layer('skin')
    for s in (-1, 1):
        c.decal(('face', s), (s * 0.19, HY + 0.02), (0.18, 0.2, 0.3), WHITE)
    c.neck = (BY + 0.3, BY + 0.42)
    c.bone('body', (0, PY, 0), (0, BY + 0.35, 0))
    c.bone('head', (0, BY + 0.38, 0.04), (0, HY + 0.5, 0.04), parent='body', region=lambda q: q.y > BY + 0.3)
    for s, n in ((-1, 'L'), (1, 'R')):
        c.bone('wing.' + n, (s * 0.36, BY + 0.38, 0), (s * 0.42, BY - 0.48, -0.1), parent='body', region=lambda q, s=s: c._cur == 'wings' and q.x * s > 0)
    c.chain('tail', [(0, BY - 0.35, -0.2), (0, PY - 0.1, -0.24), (0, 0.18, -0.26)], 'body', region=lambda q: c._cur == 'tailf')
    c.bone('stand', (0, 0.0, 0.04), (0, PY, 0.04))          # the perch stand keeps its feet on the floor when the bird leans
    for nme, b in (('beak', 'head'), ('feet', 'body'), ('perch', 'stand')):
        c.rigid[nme] = b
    c.face(center=(0, HY + 0.04, 0.06), radius=0.46, faceScale=FACE_S, eyeSize=EYE, mouth=0)
    c.build()


# =====================================================================================================
# FLAMINGO
# =====================================================================================================
def flamingo():
    c = Fig('prop_word_flamingo', PINK, 6000, voxel=0.014)
    c.target_faces = 2600
    BY = 1.32
    c.blob((-0.1, BY, 0), (0.5, 0.3, 0.3), rot=(0, 0, 12))
    c.blob((-0.5, BY + 0.1, 0), (0.22, 0.18, 0.2), rot=(0, 0, 30))           # tail tuft
    neck = [(0.3, BY + 0.12, 0), (0.42, BY + 0.42, 0.0), (0.24, BY + 0.72, 0.02), (0.14, BY + 0.98, 0.04), (0.24, BY + 1.16, 0.06)]
    c.curve(neck, [0.13, 0.1, 0.09, 0.1, 0.12], group='neck')
    HP = Vector((0.3, BY + 1.22, 0.08))
    c.blob(tuple(HP), (0.2, 0.18, 0.18), group='head')
    # legs: one straight standing leg, one folded into a "4"; fat tubes
    c.lay('legs', dark(PINK, 0.12), 900, voxel=0.009)
    c.tube([(0.0, BY - 0.2, 0.0), (0.0, 0.62, 0.0), (0.0, 0.08, 0.0)], 0.07, rseg=10)
    c.blob((0.0, 0.62, 0.0), (0.085, 0.085, 0.085), group='knee')
    c.blob((0.1, 0.05, 0.02), (0.18, 0.05, 0.12), group='foot')
    c.tube([(-0.05, BY - 0.2, 0.08), (0.12, 0.74, 0.14), (-0.22, 0.86, 0.14)], 0.07, rseg=10)
    c.blob((0.12, 0.74, 0.14), (0.085, 0.085, 0.085), group='knee2')
    # bent beak: pale base, bent down, ink tip
    c.lay('beak', CREAM, 500, voxel=0.007)
    c.curve([tuple(HP + Vector((0.14, 0.0, 0.06))), tuple(HP + Vector((0.3, -0.02, 0.08))), tuple(HP + Vector((0.38, -0.16, 0.08)))],
            [0.08, 0.065, 0.04], group='bk')
    c.paint_fn(lambda p, n: p.y < HP.y - 0.06, INK)
    c.lay('wing', ROSE, 700, voxel=0.01)
    for s in (-1, 1):
        c.blob((-0.12, BY + 0.04, s * 0.26), (0.36, 0.2, 0.09), rot=(0, 0, 14), group='w%d' % s)
        c.blob((-0.42, BY + 0.12, s * 0.22), (0.16, 0.1, 0.07), rot=(0, 0, 30), group='w%d' % s)
    c.layer('skin')
    c.neck = (BY + 0.5, BY + 0.7)
    c.bone('body', (0, 0.7, 0), (0, BY + 0.3, 0))
    c.bone('neck', (0.36, BY + 0.2, 0), (0.2, BY + 0.9, 0.04), parent='body', group='neck', region=lambda q: q.y > BY + 0.25)
    c.bone('head', (0.26, BY + 0.9, 0.06), (0.26, BY + 1.6, 0.06), parent='neck', region=lambda q: q.y > BY + 0.95)
    for s, n in ((-1, 'L'), (1, 'R')):
        c.bone('wing.' + n, (-0.0, BY + 0.2, s * 0.24), (-0.5, BY + 0.0, s * 0.3), parent='body', region=lambda q, s=s: c._cur == 'wing' and q.z * s > 0)
    c.rigid['legs'] = 'body'
    c.rigid['beak'] = 'head'
    c.face(center=tuple(HP + Vector((0.0, 0.03, 0))), radius=0.3, faceScale=FACE_S, eyeSize=EYE * 1.2, yaw=30, mouth=0)
    c.build()


# =====================================================================================================
# CAMEL
# =====================================================================================================
def camel():
    BODY = mix(TAN, WOOD, 0.55)
    c = Fig('prop_word_camel', BODY, 7500, voxel=0.016)
    c.target_faces = 4400
    H = Frame((0.72, 1.82, 0.2), yaw=26)
    quad_body(c, x0=-0.26, y=1.06, L=0.5, H=0.38, Z=0.37, legx=0.34, legz=0.19, leg_r=0.125, hoof_h=0.13, neck=False)
    for x in (0.11, -0.63):                                      # broad soft feet
        for z in (0.23, -0.23):
            c.blob((x, 0.07, z), (0.185, 0.07, 0.185), group='pad%d%d' % (x > 0, z > 0))
    # two tall humps, each with a shaggy brown cap
    for i, x in enumerate((-0.58, -0.02)):
        c.curve([(x, 1.22, 0), (x, 1.48, 0), (x + 0.02, 1.68, 0)], [0.3, 0.25, 0.15], group='hump%d' % i, per=6)
    c.curve([(0.16, 1.1, 0.02), (0.5, 1.0, 0.06), (0.72, 1.18, 0.1), H.p((0, -0.2, -0.12))], [0.29, 0.23, 0.205, 0.2], group='neck', per=7)
    c.blob(H.p((0, 0.04, -0.04)), (0.38, 0.37, 0.38), group='head')
    c.blob(H.p((0, -0.17, 0.24)), (0.27, 0.19, 0.25), group='snout')
    c.blob(H.p((0, -0.32, 0.24)), (0.2, 0.09, 0.17), group='snout')                 # droopy lower lip
    c.paint_group('snout', lite(TAN, 0.35), only=lambda q: H.local(q).z > 0.08)
    ears = []
    for s, n in ((-1, 'L'), (1, 'R')):
        c.blob(H.p((s * 0.36, 0.27, -0.1)), (0.15, 0.09, 0.06), rot=H.rot((0, 0, s * 35)), group='ear' + n)
        ears.append((n, [H.p((s * 0.25, 0.2, -0.1)), H.p((s * 0.48, 0.36, -0.1))], 'ear' + n))
    tail = [(-0.74, 1.24, 0), (-0.92, 1.1, 0.02), (-0.96, 0.86, 0.04)]
    c.curve(tail, [0.06, 0.055, 0.05], group='tail', per=6)
    c.blob((-0.96, 0.74, 0.05), (0.09, 0.15, 0.09), group='tuft')
    fur = lambda p: 1.5 + 0.045 * math.cos(5 * math.atan2(p.z, (p.x + 0.58) if p.x < -0.3 else (p.x + 0.02)))
    c.paint_fn(lambda p, n: c.owner(p) in ('hump0', 'hump1') and p.y > fur(p), BROWN)
    c.paint_group('tuft', BROWN)
    c.paint_group(['pad%d%d' % (a, b) for a in (0, 1) for b in (0, 1)], dark(BODY, 0.28), only=lambda q: q.y < 0.12)
    c.mirror(lambda s: c.paint(('nost', s), H.p((s * 0.09, -0.12, 0.47)), (0.034, 0.03, 0.06), BROWN, rot=H.rot()))
    c.lay('forelock', BROWN, 500, voxel=0.01)                                       # a woolly tuft between the ears
    for k, (x, y, z, r) in enumerate(((0, 0.41, 0.06, 0.13), (-0.12, 0.38, 0.0, 0.11), (0.12, 0.38, 0.0, 0.11), (0.0, 0.36, 0.2, 0.09))):
        c.blob(H.p((x, y, z)), (r, r * 0.85, r), group='f')
    c.layer('skin')
    c.neck = (99, 99)
    c.bone('body', (-0.26, 0.4, 0), (-0.26, 1.4, 0))
    c.bone('neck', (0.45, 1.05, 0.05), (0.7, 1.55, 0.12), parent='body', group='neck', region=lambda q: q.x > 0.35)
    c.bone('head', (H.o.x, 1.56, H.o.z), (H.o.x, 2.4, H.o.z), parent='neck', region=lambda q: q.y > 1.5 and q.x > 0.32 and c.owner(q) not in ('hump0', 'hump1'))
    for n, pts, g in ears:
        c.chain('ear.' + n, pts, 'head', group=g)
    c.chain('tail', [tail[0], tail[1], (-0.96, 0.62, 0.05)], 'body', group=['tail', 'tuft'])
    c.rigid['forelock'] = 'head'
    c.face(center=H.p((0, 0.08, 0)), radius=0.42, faceScale=FACE_S, eyeSize=EYE, yaw=H.yaw, fit=1, mouthY=-0.12)
    c.build()


# =====================================================================================================
# YAK
# =====================================================================================================
def yak():
    COAT = BROWN
    c = Fig('prop_word_yak', dark(COAT, 0.1), 7500, voxel=0.017)
    c.target_faces = 2200
    c.blob((-0.18, 0.96, 0), (0.66, 0.5, 0.48))
    c.blob((0.16, 1.1, 0), (0.44, 0.44, 0.45))                                       # shoulder hump
    for x in (0.26, -0.56):                                                          # hooves peeking out under the coat
        for z in (0.24, -0.24):
            c.capsule((x, 0.4, z), (x, 0.12, z), 0.14, group='hoof%d%d' % (x > 0, z > 0))
            c.blob((x, 0.09, z + 0.01), (0.155, 0.09, 0.155), group='hoof%d%d' % (x > 0, z > 0))
    c.paint_group(['hoof%d%d' % (a, b) for a in (0, 1) for b in (0, 1)], SLATE, only=lambda q: q.y < 0.3)
    # the shaggy coat: two overlapping tiers of fat pointed locks all the way round, the lower one darker
    def tier(name, col, n, y0, y1, y2, ex, w, off, tf):
        c.lay(name, col, tf, voxel=0.015)
        for i in range(n):
            a = TAU * (i + off) / n
            dx, dz = math.cos(a), math.sin(a)
            P = lambda y, k: (-0.16 + (0.62 + ex) * k * dx, y, (0.42 + ex) * k * dz)
            c.curve([P(y0, 0.82), P(y1, 1.0), P(y2, 1.03)], [w, w * 1.05, w * 0.28], group='l%d' % (i % 2), per=6)
    tier('coat1', dark(COAT, 0.26), 12, 0.84, 0.46, 0.12, 0.05, 0.165, 0.5, 1350)
    tier('coat2', COAT, 12, 1.14, 0.8, 0.42, 0.09, 0.165, 0.0, 1350)
    c.layer('skin')
    c.paint_fn(lambda p, n: c.owner(p) == 'main' and p.y > 0.6, COAT)
    H = Frame((0.62, 1.1, 0.3), yaw=24)
    c.blob(H.p((0, 0.04, -0.06)), (0.42, 0.4, 0.4), group='head')
    c.blob(H.p((0, -0.18, 0.22)), (0.3, 0.21, 0.24), group='muzzle')
    c.paint_group('head', COAT)
    c.paint_group('muzzle', CREAM, only=lambda q: H.local(q).z > 0.06)
    c.mirror(lambda s: c.paint(('nost', s), H.p((s * 0.11, -0.12, 0.45)), (0.04, 0.034, 0.06), dark(CREAM, 0.6), rot=H.rot()))
    for s, n in ((-1, 'L'), (1, 'R')):
        c.blob(H.p((s * 0.46, 0.1, -0.1)), (0.17, 0.085, 0.07), rot=H.rot((0, 0, s * -22)), group='ear' + n)
    # wide cream horns, out and up
    c.lay('horns', lite(CREAM, 0.3), 800, voxel=0.01)
    for s in (-1, 1):
        c.curve([H.p(q) for q in ((s * 0.24, 0.3, -0.08), (s * 0.54, 0.36, -0.06), (s * 0.74, 0.58, 0.0), (s * 0.68, 0.84, 0.06))], [0.12, 0.11, 0.085, 0.035], group='h%d' % s, per=7)
        c.paint(('tip', s), H.p((s * 0.68, 0.84, 0.05)), (0.16, 0.13, 0.14), SLATE)
    # forelock: a shaggy fringe over the brow (spring)
    c.lay('forelock', dark(COAT, 0.26), 900, voxel=0.0105)
    for k, dx in enumerate((-0.22, -0.08, 0.08, 0.22)):
        c.curve([H.p((dx * 0.5, 0.42, 0.04)), H.p((dx, 0.38, 0.26)), H.p((dx * 1.25, 0.2 + 0.03 * (k % 2), 0.36))], [0.1, 0.105, 0.03], group='f%d' % (k % 2), per=6)
    c.layer('skin')
    tail = [(-0.78, 1.1, 0), (-1.0, 0.96, 0.02), (-1.06, 0.66, 0.05)]
    c.curve(tail, [0.08, 0.11, 0.05], group='tail', per=6)
    c.paint_group('tail', dark(COAT, 0.26))
    c.neck = (99, 99)
    c.bone('body', (-0.16, 0.3, 0), (-0.16, 1.4, 0))
    c.bone('head', (H.o.x, 0.7, H.o.z), (H.o.x, 1.9, H.o.z), parent='body', region=lambda q: c._cur == 'skin' and (Vector(q) - H.o).length < 0.62 and q.x > 0.2)
    c.bone('forelock', H.p((0, 0.42, 0.0)), H.p((0, 0.16, 0.38)), parent='head', region=lambda q: c._cur == 'forelock')
    c.chain('tail', tail, 'body', group='tail')
    c.rigid.update(horns='head', coat1='body', coat2='body')
    c.face(center=H.p((0, 0.05, 0)), radius=0.42, faceScale=FACE_S, eyeSize=EYE, yaw=H.yaw, fit=1, mouthY=-0.14, eyeY=0.04)
    c.build()


# =====================================================================================================
# ANT (along x)
# =====================================================================================================
def ant():
    """An unmistakable, friendly ant: three round beads along x (a big head turned to the child, a small chest, the
    largest bead behind) on a thin waist, six sturdy elbowed legs, and two long elbowed feelers with round tips."""
    BODY = 0xa8472f
    LEG = dark(BODY, 0.45)
    c = Fig('prop_word_ant', BODY, 5000, voxel=0.013, outline=0.022)
    c.target_faces = 2400
    H = Frame((0.56, 0.66, 0.1), yaw=26)
    c.blob(H.p((0, 0, 0)), (0.4, 0.37, 0.37), group='head')
    c.blob((0.08, 0.5, 0), (0.21, 0.18, 0.18), rot=(0, 0, 12), group='thorax')
    c.blob((-0.16, 0.48, 0), (0.09, 0.09, 0.09), group='waist')
    c.blob((-0.56, 0.56, 0), (0.43, 0.35, 0.35), rot=(0, 0, -10), group='gaster')
    tilt = lambda p: (p.x + 0.56) * 0.98 + (p.y - 0.56) * 0.17
    c.paint_group('gaster', dark(BODY, 0.22), only=lambda q: any(abs(tilt(q) + x) < 0.045 for x in (0.02, 0.2)))
    c.lay('legs', LEG, 1700, voxel=0.0095)
    for r, k, f in (((0.18, 0.42), (0.42, 0.6), (0.62, 0.05)), ((0.08, 0.4), (0.06, 0.66), (0.02, 0.05)), ((-0.02, 0.42), (-0.24, 0.64), (-0.5, 0.05))):
        for s_ in (-1, 1):
            c.curve([(r[0], r[1], s_ * 0.1), ((r[0] + k[0]) / 2, (r[1] + k[1]) / 2 + 0.05, s_ * 0.27), (k[0], k[1] - 0.04, s_ * 0.44), (f[0], f[1], s_ * 0.58)],
                    [0.055, 0.052, 0.055, 0.05], group='l%d%d' % (int(f[0] * 100), s_), per=8)
            c.blob((f[0] + 0.03, 0.05, s_ * 0.59), (0.085, 0.05, 0.07), group='l%d%d' % (int(f[0] * 100), s_))
    c.lay('antennae', LEG, 700, voxel=0.0085)
    tips = {}
    for s, n in ((-1, 'L'), (1, 'R')):
        pts = [H.p((s * 0.14, 0.32, 0.06)), H.p((s * 0.2, 0.58, 0.06)), H.p((s * 0.4, 0.72, 0.14))]
        c.curve(pts, [0.036, 0.034, 0.034], group='a%d' % s, per=9)
        c.blob(pts[2], (0.075, 0.075, 0.075), group='tip%d' % s)
        tips[n] = pts
    c.layer('skin')
    c.neck = (0, 0)
    c.bone('body', (-0.1, 0.1, 0), (-0.1, 0.9, 0))
    c.bone('head', (H.o.x, 0.35, H.o.z), (H.o.x, 1.2, H.o.z), parent='body', region=lambda q: c._cur == 'antennae' or (c._cur == 'skin' and c.owner(q) == 'head'))
    for s, n in ((-1, 'L'), (1, 'R')):
        c.chain('antenna.' + n, tips[n], 'head', region=lambda q, s=s: c._cur == 'antennae' and H.local(q).x * s > 0)
    c.rigid['legs'] = 'body'
    c.face(center=H.p((0, 0.03, 0)), radius=0.4, faceScale=FACE_S, eyeSize=EYE * 1.1, yaw=H.yaw, fit=1)
    c.build()


# =====================================================================================================
# WORD-CARD VARIANTS of reused models (the originals stay untouched)
# =====================================================================================================
def starfish():
    """prop_word_starfish: an orange starfish (colour baked in) standing on its two lower arms on a little drift of sand,
    leaning back; five fat tapering arms with a gentle wave, rows of cream bumps. No face. Unlike prop_word_star (smooth,
    puffy, yellow): orange, bumpy, soft bendy arms, sand."""
    c = Fig('prop_word_starfish', ORANGE, 3700, voxel=0.015, outline=0.024)
    c.target_faces = 1800
    TILT, LIFT = -15.0, 0.95
    Mx = Euler((math.radians(TILT), 0, 0)).to_matrix()
    def place(x, y, z=0.0):
        return tuple(Mx @ Vector((x, y, z)) + Vector((0, LIFT, 0)))
    arms = []
    for a in range(5):
        t = math.pi / 2 + a * TAU / 5
        d, sd = Vector((math.cos(t), math.sin(t))), Vector((-math.sin(t), math.cos(t)))
        bend = (0.12, 0.1, -0.05, 0.05, -0.1)[a]
        ax = [d * r + sd * bend * (r / 1.0) ** 2 * (1 if r > 0.4 else 0.3) for r in (0.0, 0.32, 0.64, 0.96)]
        arms.append(ax)
        for i in range(19):
            u = i / 18 * 3
            j = min(2, int(u)); q = ax[j].lerp(ax[j + 1], u - j)
            r = (0.31, 0.255, 0.2, 0.115)
            rr = r[j] + (r[j + 1] - r[j]) * (u - j)
            c.blob(place(q.x, q.y), (rr, rr, rr * 0.62), rot=(TILT, 0, 0), group='star')
    c.paint_fn(lambda p, n: n.z < -0.25, dark(ORANGE, 0.12))
    # cream bumps: one big dot in the middle, then a tapering row down each arm with little ones either side
    c.lay('bumps', lite(CREAM, 0.35), 1300, voxel=0.0085)
    def bumps():
        dz = Mx @ Vector((0, 0, 1))
        def dot(x, y, r, nm):
            h = c.on_body(place(x, y), dz)
            if h is not None:
                c.blob(tuple(h), (r, r, r * 0.6), rot=(TILT, 0, 0), group=nm)
        dot(0, 0, 0.085, 'c')
        for a, ax in enumerate(arms):
            for k, u in enumerate((0.75, 1.35, 1.9, 2.4, 2.85)):
                j = min(2, int(u)); q = ax[j].lerp(ax[j + 1], u - j)
                dot(q.x, q.y, 0.068 - 0.0085 * k, 'b%d%d' % (a, k))
                if k < 2:
                    d = (ax[j + 1] - ax[j]).normalized()
                    for sg in (-1, 1):
                        dot(q.x - d.y * sg * (0.15 - 0.035 * k) + d.x * 0.1, q.y + d.x * sg * (0.15 - 0.035 * k) + d.y * 0.1, 0.036, 's%d%d%d' % (a, k, sg))
    c.lazy['bumps'] = bumps
    c.lay('sand', TAN, 700, voxel=0.015)                                             # a low drift the two lower arms stand in
    for x, z, r, h in ((-0.6, 0.14, 0.36, 0.2), (-0.2, 0.24, 0.34, 0.13), (0.2, 0.2, 0.36, 0.15), (0.62, 0.12, 0.38, 0.22), (0.0, 0.0, 0.5, 0.12), (0.98, 0.2, 0.16, 0.09), (-0.95, 0.22, 0.15, 0.08)):
        c.blob((x, 0.05, z), (r, h, r * 0.8), group='s')
    c.layer('skin')
    c.bone('body', (0, 0.0, 0), (0, 1.9, 0))
    c.rigid['bumps'] = 'body'
    c.rigid['sand'] = 'body'
    c.build()


def spider():
    """prop_word_spider: a friendly purple spider: one big round body with a cute code face, up on eight fat legs that
    arch out in smooth curves (four each side, all clear of the face), with paler socks."""
    BODY = lite(PURPLE, 0.08)
    LEG = dark(PURPLE, 0.3)
    c = Fig('prop_word_spider', BODY, 5000, voxel=0.015, outline=0.024)
    c.target_faces = 2200
    BY = 0.8
    c.blob((0, BY, 0.04), (0.62, 0.56, 0.56), group='head')
    c.blob((0, BY + 0.1, -0.3), (0.5, 0.48, 0.44), group='abd')
    c.lay('legs', LEG, 2300, voxel=0.013)
    for s in (-1, 1):
        for i, (ang, reach, top) in enumerate(((50, 1.08, 0.98), (76, 1.22, 1.16), (103, 1.22, 1.24), (132, 1.12, 1.2))):
            a = math.radians(ang)
            d = Vector((s * math.sin(a), 0, math.cos(a)))
            P = lambda r, y: tuple(d * r + Vector((0, y, 0)))
            c.curve([P(0.42, BY - 0.06), P(0.68, top * 0.93), P(0.92, top * 0.9), P(reach - 0.03, 0.5), P(reach, 0.08)], [0.105, 0.1, 0.1, 0.095, 0.09], group='g%d%d' % (s, i), per=7)
            c.blob(tuple(Vector(P(reach + 0.03, 0.075))), (0.115, 0.075, 0.115), group='g%d%d' % (s, i))
    c.paint_fn(lambda p, n: p.y < 0.24, lite(PURPLE, 0.45))
    c.layer('skin')
    c.neck = (0, 0)
    c.bone('body', (0, 0.2, -0.1), (0, BY + 0.5, -0.1))
    c.bone('head', (0, BY - 0.3, 0.1), (0, BY + 0.6, 0.1), parent='body', region=lambda q: c._cur == 'skin' and q.z > 0.05)
    c.rigid['legs'] = 'body'
    c.face(center=(0, BY + 0.03, 0.04), radius=0.56, faceScale=FACE_S, eyeSize=EYE * 1.1, fit=1)
    c.build()


if __name__ == '__main__':
    for fn in (whale, dolphin, shark, octopus, seal, parrot, flamingo, camel, yak, ant, starfish, spider):
        if want('prop_word_' + fn.__name__):
            fn()
