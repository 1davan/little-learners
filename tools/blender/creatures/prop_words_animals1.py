"""WORDS batch 1 (docs/design/VOCAB.md): the farm, pet and garden animal figurines (the rest of the batch reuses the
rigged characters and existing props). One script, several models; ONLY=prop_word_dog,... builds a subset:
    ONLY=prop_word_dog tools/blender/build.sh prop_words_animals1
Also prop_word_butterfly: the word-card butterfly, upright with its wings open to the child (prop_m_butterfly lies flat).

Built on the shared figurine kit in prop_words_animals2a.py (Fig, Frame, sit_body, quad_body, toe_lines...), so all three
animal batches are one toy box: big round head about half the height, the same large low eyes, chubby tapered legs.
Sitting: dog, mouse, squirrel, fox. Standing on four legs (body along x, head at the +x end turned to the child):
goat, donkey, deer, turtle. Birds: goose, turkey, bird.
Natural sizes are kept honest (mouse < squirrel < dog < goat < donkey); the card extras come from the finished bounds.
"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from prop_words_animals2a import *      # noqa: F401,F403  Fig, Frame, palette, body builders, FACE_*
from mathutils import Vector


# =================================================================== DOG
def dog():
    c = Fig('prop_word_dog', WOOD, 7000, voxel=0.015)
    c.target_faces = 3500
    HY = 1.5
    H = Frame((0, HY, 0.05))
    sit_body(c, HY)
    c.blob(H.p((0, 0.04, -0.02)), (0.58, 0.52, 0.52), group='head')
    c.mirror(lambda s: c.blob(H.p((s * 0.24, -0.2, 0.2)), (0.28, 0.24, 0.26), group='head'))       # cheeks
    c.mirror(lambda s: c.blob(H.p((s * 0.11, -0.2, 0.44)), (0.17, 0.14, 0.17), group='muzzle'))    # two soft muzzle pads
    c.blob(H.p((0, -0.29, 0.39)), (0.18, 0.13, 0.16), group='muzzle')
    # floppy ears: they leave the top corners of the head and hang as fat drops past the cheeks
    ears = []
    for s, n in ((-1, 'L'), (1, 'R')):
        pts = [(s * 0.4, 0.4, -0.04), (s * 0.6, 0.3, 0.0), (s * 0.7, 0.02, 0.06), (s * 0.71, -0.28, 0.1)]
        c.curve([H.p(q) for q in pts], [0.11, 0.13, 0.17, 0.17], group='ear' + n, flat=0.55, per=6)
        ears.append(('L' if s < 0 else 'R', [H.p(q) for q in (pts[0], pts[2], (s * 0.71, -0.46, 0.11))], 'ear' + n))
    c.paint_group(['earL', 'earR'], dark(BROWN, 0.18))
    # wagging tail, up beside the hip where she can see it
    tail = [(0.24, 0.3, -0.4), (0.56, 0.44, -0.44), (0.74, 0.72, -0.4), (0.76, 0.94, -0.34)]
    c.curve(tail, [0.12, 0.11, 0.1, 0.08], group='tail', per=6)
    c.paint(('patch',), H.p((0.25, 0.12, 0.4)), (0.21, 0.24, 0.3), BROWN)
    c.paint_group('muzzle', CREAM)
    c.decal('chest', (0, 0.76), (0.24, 0.32, 0.3), CREAM)
    c.paint_group(['legFL', 'legFR', 'footL', 'footR'], CREAM, only=lambda q: q.y < 0.2)
    c.paint_group('tail', CREAM, only=lambda q: q.y > 0.8)
    c.lay('nose', INK, 300, voxel=0.008)
    c.blob(H.p((0, -0.06, 0.585)), (0.115, 0.078, 0.07), group='n')
    c.lay('collar', RED, 700, voxel=0.01)
    c.ring((0, 1.03, 0.04), 0.345, 0.062, rot=(9, 0, 0), scale=(1.0, 0.98))
    c.lay('tag', YELLOW, 260, voxel=0.008)
    c.blob((0, 0.89, 0.4), (0.095, 0.095, 0.04), rot=(-12, 0, 0), group='t')
    toe_lines(c, sit_paws(), dark(CREAM, 0.35))
    c.layer('skin')
    c.rigid.update(nose='head', collar='body', tag='body')
    sit_rig(c, HY, HY + 0.6, ears=ears, tail=(tail, 'tail'))
    c.face(center=H.p((0, 0.06, 0)), radius=0.54, faceScale=FACE_S, eyeSize=EYE, fit=1, mouthY=-0.12)
    c.build()


# =================================================================== MOUSE
def mouse():
    c = Fig('prop_word_mouse', GREY, 6000, voxel=0.013, outline=0.022)
    c.target_faces = 3400
    HY = 1.06
    H = Frame((0, HY, 0.05))
    c.blob((0, 0.42, -0.04), (0.4, 0.42, 0.37))                                   # little pear body
    c.blob((0, 0.66, 0.0), (0.28, 0.26, 0.26))
    for s, n in ((-1, 'L'), (1, 'R')):
        c.blob((s * 0.24, 0.07, 0.28), (0.13, 0.07, 0.19), rot=(0, s * 12, 0), group='foot' + n)
        c.capsule((s * 0.27, 0.62, 0.16), (s * 0.12, 0.56, 0.37), 0.075, group='arm' + n)
        c.blob((s * 0.1, 0.57, 0.4), (0.075, 0.075, 0.07), group='hand' + n)
    c.blob(H.p((0, 0, 0)), (0.5, 0.43, 0.44), group='head')
    c.blob(H.p((0, -0.13, 0.3)), (0.26, 0.19, 0.24), group='head')                # a soft pointed snout
    c.blob(H.p((0, -0.13, 0.46)), (0.15, 0.12, 0.13), group='head')
    ears = []
    for s, n in ((-1, 'L'), (1, 'R')):                                            # huge round dish ears
        c.blob(H.p((s * 0.47, 0.42, -0.06)), (0.34, 0.34, 0.085), rot=(0, s * -8, 0), group='ear' + n)
        c.blob(H.p((s * 0.46, 0.41, 0.12)), (0.23, 0.23, 0.12), group='ear' + n, negative=True)
        ears.append((n, [H.p((s * 0.25, 0.2, -0.06)), H.p((s * 0.6, 0.62, -0.06))], 'ear' + n))
    for s, n in ((-1, 'L'), (1, 'R')):
        c.paint(('in', s), H.p((s * 0.47, 0.42, 0.05)), (0.235, 0.235, 0.12), ROSE, only=lambda q, n=n: c.owner(q) == 'ear' + n and H.local(q).y > 0.16)
    c.decal('tummy', (0, 0.36), (0.25, 0.3, 0.3), CREAM)
    c.paint_group(['footL', 'footR', 'handL', 'handR'], ROSE)
    c.lay('nose', PINK, 260, voxel=0.007)
    c.blob(H.p((0, -0.1, 0.59)), (0.085, 0.068, 0.06), group='n')
    c.lay('whisk', SLATE, 500, voxel=0.0055)
    for s in (-1, 1):
        for a, b in ((-0.12, -0.05), (-0.18, -0.2)):
            c.tube([H.p((s * 0.24, a, 0.4)), H.p((s * 0.42, (a + b) / 2, 0.42)), H.p((s * 0.58, b, 0.36))], [0.017, 0.016, 0.012], rseg=8)
    # one long fat pink tail in a big curl beside the body
    c.lay('tailL', ROSE, 900, voxel=0.009)
    tail = [(0.2, 0.1, -0.34), (0.52, 0.07, -0.26), (0.76, 0.12, -0.02), (0.84, 0.36, 0.08), (0.7, 0.55, 0.1), (0.55, 0.43, 0.12), (0.62, 0.31, 0.14)]
    c.curve(tail, [0.075, 0.072, 0.068, 0.062, 0.055, 0.048, 0.04], group='t', per=8)
    c.layer('skin')
    c.rigid.update(nose='head', whisk='head')
    sit_rig(c, HY, HY + 0.7, ears=ears)
    c.chain('tail', [tail[0], tail[2], tail[3], tail[4]], 'body', region=lambda q: c._cur == 'tailL')
    c.face(center=H.p((0, 0.05, 0)), radius=0.46, faceScale=FACE_S, eyeSize=EYE * 1.05, fit=1, mouthY=-0.09)
    c.build()


# =================================================================== GOAT
def goat():
    c = Fig('prop_word_goat', WHITE, 7500, voxel=0.015)
    c.target_faces = 3600
    H = Frame((0.46, 1.5, 0.2), yaw=26)
    quad_body(c, head=H.o, neck_r=0.24)
    hoof_paint(c, SLATE)
    c.blob(H.p((0, 0.03, -0.02)), (0.45, 0.42, 0.42), group='head')
    c.blob(H.p((0, -0.2, 0.26)), (0.28, 0.21, 0.24), group='snout')               # a soft square muzzle
    c.paint_group('snout', lite(ROSE, 0.62))
    ears = []
    for s, n in ((-1, 'L'), (1, 'R')):                                            # leaf ears straight out and a little down
        c.blob(H.p((s * 0.55, 0.06, -0.08)), (0.25, 0.115, 0.07), rot=H.rot((0, 0, s * -20)), group='ear' + n)
        ears.append((n, [H.p((s * 0.34, 0.12, -0.08)), H.p((s * 0.8, -0.04, -0.08))], 'ear' + n))
        c.paint(('in', s), H.p((s * 0.57, 0.055, 0.02)), (0.17, 0.065, 0.09), ROSE, rot=H.rot((0, 0, s * -20)))
    tail = [(-0.66, 1.08, 0), (-0.8, 1.22, 0), (-0.84, 1.4, 0)]
    c.curve(tail, [0.12, 0.11, 0.06], group='tail', per=5)
    for x, y, rx, ry in ((-0.4, 1.0, 0.24, 0.2), (-0.2, 0.92, 0.17, 0.15), (-0.5, 0.84, 0.15, 0.16)):
        c.decal('p1', (x, y), (rx, ry, 0.3), WOOD)
    c.decal('p2', (-0.2, 0.98), (0.3, 0.24, 0.3), WOOD, z_from=-3.0, dir=(0, 0, 1))
    c.paint(('p3',), H.p((0.3, 0.27, 0.22)), (0.24, 0.26, 0.4), WOOD, rot=H.rot())
    HORN = dark(TAN, 0.3)
    c.lay('horns', HORN, 800, voxel=0.009)                                         # curved back, ringed, fat at the root
    for s in (-1, 1):
        c.curve([H.p((s * 0.15, 0.36, 0.04)), H.p((s * 0.21, 0.6, 0.0)), H.p((s * 0.31, 0.74, -0.16)), H.p((s * 0.4, 0.7, -0.34))],
                [0.105, 0.095, 0.075, 0.04], group='h%d' % s, per=6)
    c.paint_fn(lambda q, n: (lambda l: any(abs(l.y - 0.25 * l.z - y) < 0.022 for y in (0.5, 0.62)))(H.local(q)), dark(HORN, 0.22))
    c.lay('beard', dark(CREAM, 0.1), 420, voxel=0.008)                             # the beard that makes it a goat
    c.curve([H.p((0, -0.34, 0.3)), H.p((0, -0.5, 0.34)), H.p((0, -0.7, 0.28))], [0.13, 0.105, 0.03], group='b', per=6)
    c.lay('nose', INK, 200, voxel=0.0065)
    c.mirror(lambda s: c.blob(H.p((s * 0.085, -0.13, 0.49)), (0.034, 0.027, 0.025), group='n%d' % s))
    c.layer('skin')
    c.rigid.update(horns='head', nose='head')
    quad_rig(c, H, 0.42, ears=ears, tail=(tail, 'tail'), neck=True)
    c.bone('tuft', H.p((0, -0.36, 0.3)), H.p((0, -0.72, 0.28)), parent='head', region=lambda q: c._cur == 'beard')
    c.face(center=H.p((0, 0.08, 0)), radius=0.45, faceScale=FACE_S, eyeSize=EYE, yaw=H.yaw, fit=1, mouthY=-0.15)
    c.build()


# =================================================================== DONKEY
def donkey():
    c = Fig('prop_word_donkey', GREY, 7500, voxel=0.016)
    c.target_faces = 3900
    H = Frame((0.52, 1.66, 0.2), yaw=26)
    quad_body(c, y=0.94, L=0.56, H=0.45, Z=0.42, leg_r=0.15, legx=0.37, head=H.o, neck_r=0.26)
    hoof_paint(c, SLATE, 0.16)
    c.blob(H.p((0, 0.06, -0.02)), (0.44, 0.44, 0.42), group='head')
    c.blob(H.p((0, -0.24, 0.26)), (0.33, 0.25, 0.27), group='muzzle')             # big cream muzzle
    MZ = ell((0, -0.23, 0.28), (0.4, 0.3, 0.33))
    c.paint_group('muzzle', CREAM, only=lambda q: MZ(H.local(q)))
    ears = []
    for s, n in ((-1, 'L'), (1, 'R')):                                            # ears twice as long as a horse's
        pts = [(s * 0.2, 0.36, -0.08), (s * 0.3, 0.7, -0.08), (s * 0.4, 1.0, -0.06), (s * 0.45, 1.14, -0.05)]
        c.curve([H.p(q) for q in pts], [0.12, 0.165, 0.12, 0.05], group='ear' + n, flat=0.55, per=6)
        ears.append((n, [H.p(pts[0]), H.p(pts[1]), H.p((s * 0.47, 1.2, -0.05))], 'ear' + n))
        c.paint(('in', s), H.p((s * 0.32, 0.72, 0.06)), (0.08, 0.27, 0.12), ROSE, rot=H.rot((0, 0, s * -17)))
        c.paint_group('ear' + n, SLATE, only=lambda q: H.local(q).y > 1.0)
    tail = [(-0.72, 1.12, 0), (-0.92, 0.98, 0.02), (-0.98, 0.72, 0.05), (-0.98, 0.52, 0.07)]
    c.curve(tail[:3], [0.065, 0.06, 0.055], group='tail', per=6)
    c.lay('mane', INK, 900, voxel=0.011)                                          # a stiff brush from the brow down the neck
    for k in range(8):
        t = k / 7
        q = Vector(H.p((0, 0.52, -0.02))).lerp(Vector((0.0, 1.42, 0.0)), t) + Vector((-0.09, 0.12, 0)) * math.sin(math.pi * t)
        c.blob(tuple(q), (0.1, 0.135, 0.085), rot=(0, 0, 10 + 40 * t), group='m')
    c.blob(H.p((0, 0.45, 0.2)), (0.1, 0.12, 0.08), rot=H.rot((35, 0, 0)), group='m')
    c.blob((-0.98, 0.52, 0.07), (0.11, 0.17, 0.11), group='tuft')
    c.lay('nostril', INK, 220, voxel=0.0065)
    c.mirror(lambda s: c.blob(H.p((s * 0.13, -0.15, 0.51)), (0.045, 0.036, 0.03), group='n%d' % s))
    c.layer('skin')
    c.rigid.update(nostril='head')
    quad_rig(c, H, 0.44, body_y=0.94, ears=ears, tail=(tail, ['tail', 'tuft']), neck=True)
    c.weight_rules.update({'tail.%d' % k: (lambda q: q.x < -0.66 and q.y < 1.3) for k in (1, 2, 3)})
    for k in (1, 2, 3):
        c.group_rules.pop('tail.%d' % k, None)
    c.bone('mane', (0.1, 1.4, 0), H.p((0, 0.6, -0.1)), parent='neck', region=lambda q: c._cur == 'mane' and q.x > -0.5)
    c.face(center=H.p((0, 0.1, 0)), radius=0.45, faceScale=FACE_S, eyeSize=EYE, yaw=H.yaw, fit=1, mouthY=-0.21)
    c.build()


# =================================================================== GOOSE
def goose():
    c = Fig('prop_word_goose', WHITE, 6000, voxel=0.014)
    c.target_faces = 3400
    c.blob((0, 0.8, -0.08), (0.5, 0.44, 0.6), rot=(-14, 0, 0))                    # plump body, tail tipped up
    c.blob((0, 1.0, -0.62), (0.22, 0.13, 0.22), rot=(-42, 0, 0))
    c.curve([(0, 0.94, 0.3), (0, 1.2, 0.32), (0, 1.46, 0.16), (0, 1.7, 0.16), (0, 1.88, 0.28)], [0.25, 0.175, 0.145, 0.15, 0.18], group='neckG', per=6)
    HY, HZ = 2.0, 0.3
    c.blob((0, HY, HZ), (0.38, 0.34, 0.35), group='head')
    c.lay('wings', lite(GREY, 0.5), 900, voxel=0.011)                              # folded wings with two feather steps
    for s in (-1, 1):
        for k, (y, z, w, h) in enumerate(((0.96, -0.06, 0.27, 0.36), (0.86, -0.26, 0.2, 0.34), (0.8, -0.44, 0.13, 0.28))):
            c.blob((s * (0.47 - 0.03 * k), y, z), (0.09, w, h), rot=(-24, s * 5, s * 8), group='w%d' % s)
    c.lay('bill', ORANGE, 460, voxel=0.008)
    c.blob((0, HY - 0.07, HZ + 0.32), (0.17, 0.09, 0.14), group='b')
    c.blob((0, HY - 0.09, HZ + 0.45), (0.13, 0.06, 0.12), group='b')
    c.lay('feet', ORANGE, 1100, voxel=0.01)
    for s in (-1, 1):
        g = 'f%d' % s
        c.capsule((s * 0.2, 0.46, 0.02), (s * 0.22, 0.1, 0.08), 0.078, group=g)
        for k in (-1, 0, 1):
            c.capsule((s * 0.23, 0.06, 0.1), (s * 0.23 + k * 0.15, 0.05, 0.42 - abs(k) * 0.05), 0.06, group=g)
        c.blob((s * 0.23, 0.045, 0.28), (0.17, 0.045, 0.16), group=g)
    c.layer('skin')
    c.neck = (99, 99)
    c.bone('body', (0, 0.2, 0), (0, 1.0, 0))
    c.bone('neck', (0, 1.0, 0.28), (0, HY - 0.3, HZ), parent='body', region=lambda q: q.y > 1.05 and q.z > 0.0)
    c.bone('head', (0, HY - 0.3, HZ), (0, HY + 0.5, HZ), parent='neck', region=lambda q: q.y > HY - 0.32)
    for s, n in ((-1, 'L'), (1, 'R')):
        c.bone('wing.' + n, (s * 0.42, 1.12, -0.1), (s * 0.5, 0.62, -0.2), parent='body', group='w%d' % s)
    c.rigid.update(bill='head', feet='body')
    c.face(center=(0, HY + 0.03, HZ), radius=0.38, faceScale=FACE_S, eyeSize=EYE * 1.1, mouth=0)
    c.build()


# =================================================================== TURKEY
def turkey():
    LT, DK = lite(BROWN, 0.3), dark(BROWN, 0.22)
    c = Fig('prop_word_turkey', BROWN, 7500, voxel=0.014)
    c.target_faces = 2300
    BY = 0.82
    c.blob((0, BY, 0.02), (0.5, 0.48, 0.46))                                       # round body up on two legs
    c.blob((0, BY + 0.34, 0.1), (0.3, 0.32, 0.28))
    HY, HZ = 1.52, 0.18
    c.blob((0, HY, HZ), (0.4, 0.37, 0.36), group='head')
    c.paint_group('head', LT)
    c.decal('chest', (0, BY - 0.06), (0.3, 0.32, 0.3), LT)
    # the fan: seven big separate feathers, each its own drop shape, alternating depth so every feather keeps its edge
    FC = Vector((0, 0.8, -0.34))
    def feather(i, L, W, z):
        a = math.radians(-84 + 28 * i)
        d = Vector((math.sin(a), math.cos(a), 0))
        c.curve([tuple(FC + d * 0.2 + Vector((0, 0, z))), tuple(FC + d * (0.55 * L) + Vector((0, 0, z))), tuple(FC + d * L + Vector((0, 0, z)))],
                [0.09, W * 0.8, W], group='f%d' % i, per=6, flat=0.4)
    far = lambda q: (Vector((q.x, q.y, 0)) - Vector((FC.x, FC.y, 0))).length
    for nm, idx, z in (('fan', (0, 2, 4, 6), -0.12), ('fan2', (1, 3, 5), 0.02)):
        c.lay(nm, RED, 850, voxel=0.013)
        for i in idx:
            feather(i, 0.98, 0.235, z)
        c.paint_fn(lambda q, n: far(q) > 0.66, ORANGE)
        c.paint_fn(lambda q, n: far(q) > 0.93, YELLOW)
    c.lay('wings', DK, 700, voxel=0.011)
    for s in (-1, 1):
        c.blob((s * 0.48, BY + 0.06, 0.02), (0.1, 0.26, 0.29), rot=(-22, 0, s * 12), group='w%d' % s)
        c.blob((s * 0.46, BY - 0.12, -0.18), (0.08, 0.15, 0.2), rot=(-35, 0, s * 12), group='w%d' % s)
    c.lay('beak', YELLOW, 300, voxel=0.0075)
    c.blob((0, HY - 0.06, HZ + 0.36), (0.1, 0.075, 0.1), group='b')
    c.blob((0, HY - 0.09, HZ + 0.44), (0.055, 0.05, 0.06), rot=(25, 0, 0), group='b')
    c.lay('wattle', RED, 420, voxel=0.008)                                        # over the beak and hanging down one side
    c.curve([(0.02, HY + 0.02, HZ + 0.4), (0.1, HY - 0.06, HZ + 0.42), (0.12, HY - 0.22, HZ + 0.4), (0.11, HY - 0.36, HZ + 0.36)], [0.04, 0.055, 0.07, 0.075], group='wa', per=5)
    c.lay('feet', ORANGE, 900, voxel=0.009)
    for s in (-1, 1):
        c.capsule((s * 0.2, 0.46, 0.04), (s * 0.21, 0.08, 0.07), 0.062, group='leg%d' % s)
        for k in (-1, 0, 1):
            c.capsule((s * 0.21, 0.055, 0.07), (s * 0.21 + k * 0.13, 0.05, 0.3 - abs(k) * 0.05), 0.052, group='leg%d' % s)
    c.layer('skin')
    c.neck = (99, 99)
    c.bone('body', (0, 0.15, 0), (0, 1.15, 0))
    c.bone('head', (0, 1.18, HZ), (0, HY + 0.5, HZ), parent='body', region=lambda q: q.y > 1.18 and q.z > -0.2)
    c.bone('fan', (0, 0.78, -0.36), (0, 1.6, -0.4), parent='body', region=lambda q: c._cur in ('fan', 'fan2'))
    c.bone('wattle', (0.1, HY - 0.06, HZ + 0.4), (0.11, HY - 0.42, HZ + 0.36), parent='head', region=lambda q: c._cur == 'wattle')
    for s, n in ((-1, 'L'), (1, 'R')):
        c.bone('wing.' + n, (s * 0.44, 1.05, 0), (s * 0.54, 0.6, 0), parent='body', group='w%d' % s)
    c.rigid.update(fan='fan', fan2='fan', beak='head', feet='body')
    c.face(center=(0, HY + 0.05, HZ), radius=0.4, faceScale=FACE_S, eyeSize=EYE * 1.05, mouth=0)
    c.build()


# =================================================================== BIRD
def bird():
    c = Fig('prop_word_bird', BLUE, 5000, voxel=0.013, outline=0.022)
    c.target_faces = 2600
    BY = 0.82
    c.blob((0, BY, 0), (0.44, 0.44, 0.42))                                        # one round ball of a songbird
    c.blob((0, BY + 0.3, 0.04), (0.42, 0.38, 0.38))
    HY = BY + 0.34
    tail = [(0, BY - 0.02, -0.34), (0.1, BY + 0.12, -0.6), (0.2, BY + 0.36, -0.84)]
    c.curve(tail, [0.13, 0.14, 0.09], group='tail', flat=0.6, per=6)
    c.decal('breast', (0, BY - 0.12), (0.33, 0.37, 0.4), ORANGE)
    c.paint_group('tail', dark(BLUE, 0.22))
    c.lay('crest', dark(BLUE, 0.22), 300, voxel=0.008)                            # three little feathers on top
    for k, a in enumerate((-32, 0, 32)):
        d = Vector((math.sin(math.radians(a)), math.cos(math.radians(a)), -0.25))
        q = Vector((0, HY + 0.34, 0.0))
        c.curve([tuple(q), tuple(q + d * 0.13), tuple(q + d * 0.25)], [0.055, 0.06, 0.03], group='cr', per=5)
    c.lay('wings', dark(BLUE, 0.22), 700, voxel=0.0095)
    for s in (-1, 1):
        c.blob((s * 0.47, BY + 0.08, 0.02), (0.1, 0.24, 0.24), rot=(-20, 0, s * 26), group='w%d' % s)
        c.blob((s * 0.55, BY - 0.12, -0.08), (0.07, 0.16, 0.17), rot=(-24, 0, s * 30), group='w%d' % s)
    c.lay('beak', YELLOW, 240, voxel=0.007)
    c.blob((0, HY - 0.05, 0.43), (0.105, 0.085, 0.08), group='b')
    c.blob((0, HY - 0.07, 0.52), (0.055, 0.048, 0.065), group='b')
    c.lay('feet', dark(ORANGE, 0.12), 480, voxel=0.007)
    for s in (-1, 1):
        c.capsule((s * 0.15, BY - 0.36, 0.05), (s * 0.15, 0.26, 0.05), 0.036, group='l%d' % s)
        for k in (-1, 0, 1):
            c.curve([(s * 0.15, 0.255, 0.04), (s * 0.15 + k * 0.065, 0.25, 0.14), (s * 0.15 + k * 0.07, 0.16, 0.175)], [0.034, 0.036, 0.03], group='l%d' % s, per=4)
    c.lay('twig', WOOD, 800, voxel=0.011)
    c.tube([(-0.78, 0.13, 0.03), (-0.3, 0.115, 0.05), (0.3, 0.12, 0.05), (0.76, 0.16, 0.03)], [0.095, 0.11, 0.105, 0.085], rseg=14)
    c.capsule((0.46, 0.15, 0.04), (0.64, 0.4, 0.0), 0.06, r2=0.045, group='side')
    c.paint_fn(lambda q, n: abs(n.x) > 0.75 and abs(q.x) > 0.7, TAN)
    c.lay('leaf', GREEN, 420, voxel=0.008)
    c.blob((0.78, 0.5, 0.0), (0.2, 0.1, 0.035), rot=(0, 0, 25), group='l')
    c.blob((0.56, 0.56, 0.0), (0.09, 0.17, 0.035), rot=(0, 0, 12), group='l2')
    c.layer('skin')
    c.neck = (99, 99)
    c.bone('body', (0, 0.3, 0), (0, 0.95, 0))
    c.bone('head', (0, 0.96, 0.04), (0, 1.7, 0.04), parent='body', region=lambda q: q.y > 0.94 and q.z > -0.36)
    for s, n in ((-1, 'L'), (1, 'R')):
        c.bone('wing.' + n, (s * 0.38, BY + 0.24, -0.02), (s * 0.48, BY - 0.2, -0.14), parent='body', group='w%d' % s)
    c.rigid.update(crest='head', beak='head', feet='body', twig='body', leaf='body')
    c.face(center=(0, HY + 0.03, 0.04), radius=0.42, faceScale=FACE_S, eyeSize=EYE * 1.1, mouth=0)
    c.build()


# =================================================================== SQUIRREL
def squirrel():
    c = Fig('prop_word_squirrel', dark(ORANGE, 0.1), 7500, voxel=0.014)
    c.target_faces = 4400
    FUR = dark(ORANGE, 0.1)
    HY = 1.2
    H = Frame((0, HY, 0.08))
    c.blob((0, 0.46, -0.02), (0.4, 0.45, 0.37))
    c.blob((0, 0.78, 0.04), (0.28, 0.3, 0.27))
    for s, n in ((-1, 'L'), (1, 'R')):
        c.blob((s * 0.31, 0.27, 0.04), (0.19, 0.25, 0.27), group='haunch' + n)
        c.blob((s * 0.28, 0.075, 0.28), (0.14, 0.075, 0.21), rot=(0, s * 12, 0), group='foot' + n)
    c.blob(H.p((0, 0, 0)), (0.48, 0.42, 0.42), group='head')
    c.mirror(lambda s: c.blob(H.p((s * 0.2, -0.14, 0.18)), (0.24, 0.19, 0.22), group='head'))
    c.blob(H.p((0, -0.15, 0.32)), (0.2, 0.14, 0.16), group='snout')
    c.paint_group('snout', CREAM)
    ears = []
    for s, n in ((-1, 'L'), (1, 'R')):                                            # pointed ears with a fluffy tip
        pts = [(s * 0.27, 0.28, -0.03), (s * 0.34, 0.46, -0.03), (s * 0.39, 0.62, -0.05)]
        c.curve([H.p(q) for q in pts], [0.14, 0.11, 0.035], group='ear' + n, flat=0.55, per=6)
        ears.append((n, [H.p(pts[0]), H.p((s * 0.41, 0.68, -0.05))], 'ear' + n))
        c.paint(('in', s), H.p((s * 0.32, 0.42, 0.06)), (0.06, 0.13, 0.1), lite(ROSE, 0.2), rot=(0, 0, s * -20))
    # the enormous tail: a fat plume that swings out beside the body and rolls over at the top
    tail = [(0.14, 0.26, -0.3), (0.5, 0.34, -0.42), (0.78, 0.76, -0.42), (0.72, 1.26, -0.4), (0.74, 1.66, -0.38), (1.02, 1.78, -0.34), (1.14, 1.58, -0.3)]
    rad = [0.13, 0.25, 0.33, 0.33, 0.3, 0.23, 0.14]
    c.curve(tail, rad, group='tail', per=6, flat=0.8)
    tp = polyline_param(tail)
    c.paint_group('tail', lite(ORANGE, 0.42), only=lambda q: tp(q)[1] > 0.8)
    c.decal('tummy', (0, 0.44), (0.24, 0.32, 0.3), CREAM)
    for s, n in ((-1, 'L'), (1, 'R')):
        c.capsule((s * 0.27, 0.78, 0.14), (s * 0.16, 0.62, 0.4), 0.085, r2=0.08, group='arm' + n)
    NY, NZ = 0.62, 0.44
    c.lay('nut', lite(BROWN, 0.12), 500, voxel=0.008)
    c.blob((0, NY, NZ), (0.145, 0.16, 0.135), group='nut')
    c.blob((0, NY - 0.15, NZ), (0.035, 0.05, 0.035), group='nut')
    c.lay('cap', dark(BROWN, 0.35), 460, voxel=0.008)
    c.blob((0, NY + 0.12, NZ), (0.175, 0.085, 0.165), group='cap')
    c.capsule((0, NY + 0.18, NZ), (0.03, NY + 0.27, NZ), 0.028, group='stk')
    c.lay('paws', FUR, 300, voxel=0.008)
    c.mirror(lambda s: c.blob((s * 0.135, NY - 0.02, NZ + 0.08), (0.075, 0.07, 0.075), group='p%d' % s))
    c.lay('nose', INK, 220, voxel=0.0065)
    c.blob(H.p((0, -0.07, 0.47)), (0.07, 0.05, 0.04), group='n')
    c.layer('skin')
    c.rigid.update(nut='body', cap='body', paws='body', nose='head')
    sit_rig(c, HY, HY + 0.6, ears=ears, tail=([tail[0], tail[2], tail[4], tail[6]], 'tail'))
    c.face(center=H.p((0, 0.05, 0)), radius=0.47, faceScale=FACE_S, eyeSize=EYE, fit=1, mouthY=-0.03)
    c.build()


# =================================================================== FOX
def fox():
    c = Fig('prop_word_fox', ORANGE, 7500, voxel=0.015)
    c.target_faces = 4600
    HY = 1.48
    H = Frame((0, HY, 0.05))
    sit_body(c, HY)
    c.blob(H.p((0, 0.02, -0.02)), (0.56, 0.48, 0.49), group='head')
    # cheek ruffs: the head is a wide wedge, broad at the cheeks, pointed at the nose
    c.mirror(lambda s: c.curve([H.p((s * 0.26, -0.14, 0.12)), H.p((s * 0.52, -0.18, 0.04)), H.p((s * 0.74, -0.24, 0.0))], [0.26, 0.19, 0.045], group='head', per=6))
    c.blob(H.p((0, -0.19, 0.36)), (0.24, 0.17, 0.2), group='snout')
    c.blob(H.p((0, -0.19, 0.5)), (0.15, 0.13, 0.14), group='snout')
    c.paint_fn(lambda q, n: c.owner(q) == 'head' and (lambda l: l.z > -0.1 and l.y < -0.09 - 0.1 * abs(l.x) + (0.12 if abs(l.x) > 0.3 else 0.12 * (l.x / 0.3) ** 2))(H.local(q)), WHITE)
    c.paint_group('snout', WHITE, only=lambda q: H.local(q).y < -0.09 or H.local(q).z > 0.6)
    ears = []
    for s, n in ((-1, 'L'), (1, 'R')):                                            # neat upright triangles
        pts = [(s * 0.31, 0.28, -0.04), (s * 0.39, 0.52, -0.04), (s * 0.46, 0.82, -0.05)]
        c.curve([H.p(q) for q in pts], [0.21, 0.165, 0.035], group='ear' + n, flat=0.5, per=7)
        ears.append((n, [H.p((s * 0.33, 0.32, -0.04)), H.p((s * 0.47, 0.88, -0.05))], 'ear' + n))
        c.paint(('in', s), H.p((s * 0.37, 0.5, 0.1)), (0.085, 0.19, 0.12), dark(ORANGE, 0.5), rot=(0, 0, s * -14))
        c.paint_group('ear' + n, INK, only=lambda q: H.local(q).y > 0.66)
    c.decal('chest', (0, 0.8), (0.24, 0.32, 0.3), WHITE)
    c.paint_group(['legFL', 'legFR', 'footL', 'footR'], INK, only=lambda q: q.y < 0.3)
    # fat brush of a tail, standing up beside the body with a white tip
    tail = [(0.2, 0.22, -0.34), (0.6, 0.24, -0.32), (0.9, 0.5, -0.26), (0.98, 0.86, -0.2), (0.88, 1.2, -0.16)]
    c.curve(tail, [0.12, 0.2, 0.26, 0.24, 0.05], group='tail', per=7)
    tp = polyline_param(tail)
    c.paint_group('tail', WHITE, only=lambda q: tp(q)[1] + 0.035 * math.cos(4 * math.atan2(q.z + 0.2, q.x - 0.92)) > 0.72)
    c.lay('nose', INK, 240, voxel=0.007)
    c.blob(H.p((0, -0.1, 0.635)), (0.08, 0.057, 0.05), group='n')
    c.layer('skin')
    c.rigid.update(nose='head')
    sit_rig(c, HY, HY + 0.6, ears=ears, tail=([tail[0], tail[1], tail[2], tail[4]], 'tail'))
    c.face(center=H.p((0, 0.06, 0)), radius=0.54, faceScale=FACE_S, eyeSize=EYE, fit=1, mouthY=-0.1)
    c.build()


# =================================================================== DEER
def deer():
    FAWN = mix(BROWN, WOOD, 0.45)
    c = Fig('prop_word_deer', FAWN, 7500, voxel=0.015)
    c.target_faces = 3900
    H = Frame((0.44, 1.62, 0.2), yaw=26)
    quad_body(c, y=0.92, L=0.48, H=0.37, Z=0.35, leg_r=0.118, legx=0.32, legz=0.18, head=H.o, neck_r=0.21)
    hoof_paint(c, dark(BROWN, 0.55), 0.14)
    c.blob(H.p((0, 0.03, -0.02)), (0.44, 0.41, 0.41), group='head')
    c.blob(H.p((0, -0.19, 0.26)), (0.26, 0.2, 0.23), group='snout')
    c.paint_group('snout', CREAM)
    spots(c, [(-0.6, 1.02), (-0.44, 1.14), (-0.26, 1.06), (-0.1, 1.16), (0.02, 1.02), (-0.42, 0.95)], 0.062, WHITE)
    ears = []
    for s, n in ((-1, 'L'), (1, 'R')):
        c.blob(H.p((s * 0.55, 0.17, -0.06)), (0.27, 0.14, 0.075), rot=H.rot((0, 0, s * 20)), group='ear' + n)
        ears.append((n, [H.p((s * 0.32, 0.12, -0.06)), H.p((s * 0.82, 0.28, -0.06))], 'ear' + n))
        c.paint(('in', s), H.p((s * 0.57, 0.18, 0.04)), (0.18, 0.08, 0.09), ROSE, rot=H.rot((0, 0, s * 20)))
    tail = [(-0.58, 1.1, 0), (-0.7, 1.22, 0), (-0.74, 1.38, 0)]
    c.curve(tail, [0.12, 0.12, 0.05], group='tail', per=5)
    c.paint_group('tail', WHITE)
    c.lay('antlers', lite(WOOD, 0.35), 900, voxel=0.009)                          # fat rounded antlers, two prongs each
    for s in (-1, 1):
        c.curve([H.p((s * 0.15, 0.36, -0.02)), H.p((s * 0.24, 0.58, -0.04)), H.p((s * 0.42, 0.76, -0.04)), H.p((s * 0.44, 0.94, -0.02))], [0.07, 0.066, 0.062, 0.05], group='a%d' % s, per=6)
        c.curve([H.p((s * 0.24, 0.58, -0.04)), H.p((s * 0.2, 0.72, 0.0)), H.p((s * 0.17, 0.84, 0.02))], [0.062, 0.056, 0.048], group='b%d' % s, per=5)
    c.lay('nose', INK, 260, voxel=0.007)
    c.blob(H.p((0, -0.07, 0.465)), (0.092, 0.06, 0.05), group='n')
    c.layer('skin')
    c.rigid.update(antlers='head', nose='head')
    quad_rig(c, H, 0.42, body_y=0.92, ears=ears, tail=(tail, 'tail'), neck=True, top=0.95)
    c.face(center=H.p((0, 0.07, 0)), radius=0.45, faceScale=FACE_S, eyeSize=EYE * 1.05, yaw=H.yaw, fit=1, mouthY=-0.11)
    c.build()


# =================================================================== TURTLE
def turtle():
    SKIN = mix(lite(GREEN, 0.42), YELLOW, 0.18)
    p = Fig('prop_word_turtle', SKIN, 6500, voxel=0.014, outline=0.024)
    p.target_faces = 2600
    # body under the shell: four flipper feet, a head poking out at the front (+x end), a tiny tail
    p.blob((0, 0.3, 0), (0.7, 0.2, 0.55))
    for i, (x, z) in enumerate([(0.5, 0.44), (0.5, -0.44), (-0.52, 0.42), (-0.52, -0.42)]):
        p.blob((x * 1.04, 0.115, z * 1.06), (0.24, 0.115, 0.18), rot=(0, 35 if x * z > 0 else -35, 0), group='fl%d' % i)
    HX, HY, HZ = 0.92, 0.72, 0.3                                                  # a big friendly head on a raised neck
    H = Frame((HX, HY, HZ), yaw=24)
    p.capsule((0.5, 0.34, 0.08), (HX - 0.05, HY - 0.16, HZ - 0.06), 0.2, r2=0.17, group='neckG')
    p.blob(H.p((0, 0.02, 0)), (0.38, 0.35, 0.35), group='head')
    p.mirror(lambda s: p.blob(H.p((s * 0.14, -0.1, 0.12)), (0.2, 0.17, 0.2), group='head'))
    p.blob((-0.82, 0.22, 0), (0.12, 0.07, 0.07), group='tail')
    # the shell: a dome (ellipsoid top) with soft raised plates, painted as 7 crisp LEAF hexagons on GREEN
    A, B, C, Y0 = 0.8, 0.8, 0.66, 0.28
    p.layer('shell', base=GREEN, target_faces=2000, voxel=0.011)
    def dome_pt(u, v):
        x, y, z = A * math.sin(u) * math.sin(v), Y0 + B * math.cos(u), C * math.sin(u) * math.cos(v)
        n = Vector((x / A ** 2, (y - Y0) / B ** 2, z / C ** 2)).normalized()
        return Vector((x, y, z)), n
    plates = [dome_pt(0.0, 0.0) + (0.25,)] + [dome_pt(0.98, TAU * k / 6) + (0.23,) for k in range(6)]
    frames = []
    for c, n, r in plates:
        t1 = Vector((0, 0, 1)).cross(n) if abs(n.z) < 0.9 else Vector((1, 0, 0))
        t1 = t1.normalized() if t1.length > 1e-3 else Vector((1, 0, 0))
        t2 = n.cross(t1).normalized()
        frames.append((c, n, r, t1, t2))
    prof = [(A * math.sin(math.pi / 2 * i / 16), Y0 + B * math.cos(math.pi / 2 * i / 16)) for i in range(17)]
    p.lathe(prof + [(0, Y0)], scale=(1.0, C / A), seg=56)
    # the plates: seven clean raised hexagons lying on the dome
    p.layer('plates', base=LEAF, target_faces=900)
    for c, n, r, t1, t2 in frames:
        hexa = [(r * 1.04 * (1 if k % 2 else 0.885) * math.cos(TAU * k / 12), r * 1.04 * (1 if k % 2 else 0.885) * math.sin(TAU * k / 12)) for k in range(12)]
        p.plate(hexa, c - n * 0.022, t1, t2 if t1.cross(t2).dot(n) > 0 else -t2, 0.08, puff=0.55)
    p.layer('rim', base=YELLOW, target_faces=700, voxel=0.01)
    p.ring((0, Y0 + 0.02, 0), 1.0, 0.08, scale=(A + 0.02, C + 0.02), seg=48)
    p.layer('skin')
    p.neck = (99, 99)
    p.bone('body', (0, 0.05, 0), (0, 0.6, 0))
    p.bone('head', (HX, HY - 0.36, HZ), (HX, HY + 0.45, HZ), parent='body', region=lambda q: p._cur == 'skin' and q.x > 0.55 and q.y > 0.26)
    p.bone('tail', (-0.72, 0.22, 0), (-0.94, 0.22, 0), parent='body', region=lambda q: q.x < -0.7 and p._cur == 'skin')
    p.rigid.update(shell='body', rim='body', plates='body')
    p.face(center=H.p((0, 0.05, 0)), radius=0.38, faceScale=FACE_S, eyeSize=EYE * 1.1, yaw=H.yaw, fit=1)
    p.build()


# =================================================================== BUTTERFLY (word-card variant: upright, wings open to the child)
def butterfly():
    BODY = mix(PURPLE, INK, 0.55)
    c = Fig('prop_word_butterfly', BODY, 5500, voxel=0.012, outline=0.022)
    c.target_faces = 1500
    c.capsule((0, 0.26, 0.03), (0, 0.98, 0.04), 0.105, r2=0.15, group='body')      # plump striped body, tapering down
    HY = 1.27
    c.blob((0, HY, 0.08), (0.33, 0.3, 0.3), group='head')
    c.paint_group('head', TAN)
    c.paint_group('body', YELLOW, only=lambda q: 0.3 < q.y < 0.86 and ((q.y - 0.3) % 0.19) < 0.085)
    # wings: real butterfly outlines (a big swept upper wing, a round lower one), each a flat plate with an inset panel
    UP = [(0.02, -0.12), (0.3, -0.18), (0.72, -0.06), (0.98, 0.26), (0.98, 0.58), (0.78, 0.72), (0.46, 0.58), (0.18, 0.3), (0.02, 0.1)]
    LO = [(0.02, 0.14), (0.3, 0.16), (0.66, 0.02), (0.8, -0.24), (0.66, -0.52), (0.42, -0.56), (0.2, -0.32), (0.04, -0.06)]
    def inset(poly, k):
        cx = sum(q[0] for q in poly) / len(poly); cy = sum(q[1] for q in poly) / len(poly)
        return [(cx + (x - cx) * k, cy + (y - cy) * k) for x, y in poly]
    V = math.radians(20)                                                          # the wings open toward her in a soft V
    for s, n in ((-1, 'L'), (1, 'R')):
        X = Vector((s * math.cos(V), 0, math.sin(V)))
        N = Vector((-s * math.sin(V), 0, math.cos(V)))
        for nm, poly, y0, z0, edge, col, dots in (
                ('wingD' + n, LO, 0.62, -0.1, dark(PINK, 0.3), PINK, [(0.5, -0.22, 0.12), (0.34, 0.0, 0.055)]),
                ('wingU' + n, UP, 0.92, -0.03, dark(PURPLE, 0.32), PURPLE, [(0.72, 0.38, 0.135), (0.42, 0.14, 0.085), (0.82, 0.12, 0.06)])):
            O = Vector((s * 0.06, y0, z0))
            Xp, zf = (X, 1) if s > 0 else (-X, 1)                                  # keep X x Y toward the camera
            flip = [(s * u, v) for u, v in poly]
            c.lay(nm, edge, 420)
            c.plate(flip, O, Xp, (0, 1, 0), 0.075, puff=0.1)
            c.lay('in' + nm, col, 420)
            c.plate(inset(flip, 0.82), O + N * 0.03, Xp, (0, 1, 0), 0.06, puff=0.2)
            c.lay('spots', YELLOW, 700)
            for i, (u, v, r) in enumerate(dots):
                q = O + X * u + Vector((0, v, 0)) + N * 0.07
                c.plate([(r * math.cos(TAU * k / 7), r * math.sin(TAU * k / 7)) for k in range(7)], q, Xp, (0, 1, 0), 0.04, puff=0.2, flat=True)
    c.lay('antennae', BODY, 420, voxel=0.007)
    tips = {}
    for s, n in ((-1, 'L'), (1, 'R')):
        pts = [(s * 0.11, HY + 0.24, 0.08), (s * 0.18, HY + 0.44, 0.08), (s * 0.34, HY + 0.56, 0.08)]
        c.curve(pts, [0.026, 0.024, 0.024], group='an%d' % s, per=8)
        c.blob(pts[2], (0.07, 0.07, 0.07), group='tip%d' % s)
        tips[n] = pts
    c.layer('skin')
    c.neck = (99, 99)
    c.bone('body', (0, 0.2, 0), (0, 1.0, 0))
    c.bone('head', (0, 1.0, 0.08), (0, 1.6, 0.08), parent='body', region=lambda q: c._cur == 'antennae' or (c._cur == 'skin' and q.y > 1.02))
    for s, n in ((-1, 'L'), (1, 'R')):
        c.bone('wing.' + n, (s * 0.08, 0.8, -0.04), (s * 0.85, 0.8, 0.2), parent='body',
               region=lambda q, s=s: c._cur not in ('skin', 'antennae') and q.x * s > 0)
        c.chain('antenna.' + n, tips[n], 'head', region=lambda q, s=s: c._cur == 'antennae' and q.x * s > 0)
        c.rigid.update({k + n: 'wing.' + n for k in ('wingU', 'wingD', 'inwingU', 'inwingD')})
    c.face(center=(0, HY + 0.02, 0.08), radius=0.33, faceScale=FACE_S, eyeSize=EYE * 1.1, fit=1)
    c.build()


if __name__ == '__main__':
    for fn in (dog, mouse, goat, donkey, goose, turkey, bird, squirrel, fox, deer, turtle, butterfly):
        if want('prop_word_' + fn.__name__):
            fn()
