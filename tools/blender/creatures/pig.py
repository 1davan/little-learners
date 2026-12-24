import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from farmlib import Farm
from mathutils import Vector

PINK = 0xffa8bf
BELLY = 0xffc6d4
SNOUT = 0xff8dab
INNER = 0xff7fa2
HOOF = 0xa85068
NOSTRIL = 0x9c3d5a
CHEEK = 0xff7f9c

c = Farm('pig', base=PINK, resolution=0.026, target_faces=5000)
c.trim(HOOF, 3600).layer('skin')       # arms, trotters and tail: each with its own crisp edge
HY = 1.62          # head centre
R = 0.66
SY = HY - 0.1      # snout centre

# ---- body: a round pear on short legs ----
c.blob((0, 0.66, 0), (0.55, 0.44, 0.51))
c.blob((0, 0.52, 0.03), (0.55, 0.3, 0.5))
c.blob((0, 0.94, 0), (0.4, 0.24, 0.4))
c.blob((0, 0.12, 0.1), (0.08, 0.18, 0.3), negative=True)
# ---- head: big, wider than tall, full round jowls ----
c.blob((0, HY + 0.02, -0.02), (0.73, 0.62, 0.62))
c.blob((0, HY - 0.23, 0.2), (0.64, 0.33, 0.47))
c.blob((0, HY + 0.14, 0.18), (0.54, 0.32, 0.45))
# ---- snout: a proud round button with a flat face and a soft rim ----
c.sweep('snout', [(0, SY + 0.01, 0.42), (0, SY, 0.68), (0, SY, 0.8), (0, SY, 0.87)], [0.2, 0.215, 0.25, 0.24], [0.15, 0.16, 0.19, 0.18], cap=(0, 0.18), n=32, front=(0, 1, 0))
# ---- ears: broad triangles, the pointed tips flopping forward ----
for s in (-1, 1):
    c.sweep('ear%d' % s, [(s * 0.4, HY + 0.4, -0.04), (s * 0.5, HY + 0.65, -0.03), (s * 0.57, HY + 0.77, 0.1), (s * 0.62, HY + 0.69, 0.29), (s * 0.66, HY + 0.47, 0.42)],
            [0.22, 0.255, 0.24, 0.16, 0.03], [0.09, 0.065, 0.055, 0.048, 0.03], side=(0.93 * s, -0.36, 0), cup=[0.02, 0.05, 0.04, 0.02, 0])
# ---- arms and legs ----
HAND = {}
for s in (-1, 1):
    HAND[s] = c.arm(s, [(0.26, 1.03, 0.06), (0.46, 0.99, 0.14), (0.67, 0.86, 0.24), (0.79, 0.7, 0.32)], [0.12, 0.145, 0.13, 0.118], 0.132, PINK)
    c.sweep('leg%d' % s, [(s * 0.27, 0.44, 0.03), (s * 0.3, 0.3, 0.05), (s * 0.31, 0.2, 0.06)], [0.19, 0.175, 0.14], cap=(1, 0.3))

# ---- trim: trotters and a real corkscrew tail ----
c.layer('trim')
for s in (-1, 1):
    c.hoof('hoof%d' % s, (s * 0.31, 0.22, 0.07), (s * 0.315, 0.0, 0.1), 0.162, 0.18)
TP = [(0, 0.72, -0.42), (0, 0.72, -0.5)]
for i in range(15):
    t = i / 14
    a = t * math.pi * 3.3
    r = 0.125 * (1 - 0.35 * t) * min(1, t * 5 + 0.25)
    TP.append((math.sin(a) * r, 0.76 + 0.08 * t - math.cos(a) * r, -0.56 - 0.34 * t))
c.sweep('tail', TP, [0.07, 0.066] + [0.062 - 0.028 * i / 14 for i in range(15)], per=3, n=14)
c.paint_group('tail', PINK)
c.layer('skin')

# ---- paint ----
c.decal('belly', (0, 0.6), (0.31, 0.33, 0.25), BELLY)
c.paint_group('snout', SNOUT)
c.fine.append(((0, SY, 0.86), (0.26, 0.2, 0.09)))
for s in (-1, 1):
    c.dents.append(((s * 0.088, SY, 0.9), (0.062, 0.088, 0.1), (0, 0, -0.06)))
    c.decal('nostril', (s * 0.088, SY), (0.043, 0.066, 0.12), NOSTRIL)
    c.paint_fn(lambda p, n, s=s: c.owner(p) == 'ear%d' % s and p.y > HY + 0.5 and p.x * s > 0.3 and n.z > 0.25 and
               abs((p - Vector((s * 0.5, HY + 0.65, 0))).dot(Vector((0.93 * s, -0.36, 0)))) < 0.17 and p.z < 0.24, INNER)
    c.decal('blush', (s * 0.45, HY - 0.16), (0.105, 0.072, 0.2), CHEEK)
c.fine.append(((0, HY - 0.16, 0.5), (0.6, 0.12, 0.3)))
c.ao = {'skin': 0.18, 'trim': 0.14}

# ---- mud: two hidden layers, 'cloth_mud' (on the body) and 'cloth_mud_head' (on the head); a game shows both with
# userData.wear('cloth_mud') + wear('cloth_mud_head'). Soft brown splats stuck flat on the skin (belly, chest, hip, back,
# one cheek, the forehead), so a muddy pig is still a pink pig. Each layer rides one bone rigidly, so splats never drift.
MUD, MUD_L = 0x9a6440, 0xb07a4e
def splat(name, o, d, size, k):
    # a splat = small balls sunk into the skin on a wobbly disc, melting into one thin shell about 0.018 proud of the
    # skin that follows its curve (like a painted-on splash), plus a few separate drops flicked round it
    h, n = c.hit(o, d)
    if h is None: return
    n = n.normalized()
    t1 = n.cross(Vector((0, 1, 0)) if abs(n.y) < 0.9 else Vector((1, 0, 0))).normalized()
    t2 = n.cross(t1).normalized()
    r, ht, step = 0.05, 0.018, 0.042
    def put(a, b, grp, rr=r, hh=ht):
        q, _n = c.hit(tuple(h + t1 * a + t2 * b + n * 0.5), tuple(-n))
        if q is not None:
            c.blob(tuple(q - n * (rr - hh)), (rr, rr, rr), group=grp)
    m = int(size / step) + 1
    for i in range(-m, m + 1):
        for j in range(-m, m + 1):
            a, b = i * step, j * step
            ang = math.atan2(b, a)
            lim = size * (1 + 0.18 * math.sin(ang * 3 + k) + 0.1 * math.sin(ang * 5 + 2 * k))
            if a * a + b * b <= lim * lim:
                put(a, b, '%s%d' % (name, k))
    for j, (a, b, f) in enumerate([(1.6, 0.4, 0.55), (-1.0, 1.45, 0.45), (0.4, -1.6, 0.4)]):
        put(a * size, b * size, '%s%dd%d' % (name, k, j), rr=0.05 * f + 0.02, hh=0.012)
def mud_body():
    for k, (o, d, sz) in enumerate([((0.12, 0.64, 3), (0, 0, -1), 0.11), ((-0.2, 0.8, 3), (0, 0, -1), 0.06),
                                    ((3, 0.66, -0.15), (-1, 0, 0), 0.08)]):
        splat('b', o, d, sz, k)
    c.paint_fn(lambda q, n: (math.sin(q.x * 23 + q.y * 7) + math.sin(q.y * 19 - q.z * 11)) > 1.3, MUD_L)
def mud_head():
    for k, (o, d, sz) in enumerate([((0.33, HY - 0.3, 3), (0, 0, -1), 0.06), ((-0.12, HY + 0.34, 3), (0, 0, -1), 0.055)]):
        splat('h', o, d, sz, k)
c.layer('cloth_mud', base=MUD, target_faces=3200, voxel=0.007)
c.lazy['cloth_mud'] = mud_body
c.rigid['cloth_mud'] = 'body'
c.layer('cloth_mud_head', base=MUD, target_faces=1600, voxel=0.007)
c.lazy['cloth_mud_head'] = mud_head
c.rigid['cloth_mud_head'] = 'head'
c.layer('skin')

# ---- rig ----
c.neck = (1.0, 1.16)
c.weight_smooth = 6
c.bone('body', (0, 0.2, 0), (0, 1.1, 0), group=['main'])
c.bone('head', (0, HY - 0.5, 0), (0, HY + 0.66, 0), parent='body', group=['main', 'snout', 'ear-1', 'ear1'], region=lambda p: p.y > 0.98)
SH = (0.4, 1.0, 0.11)
for s in (-1, 1):
    side = 'L' if s < 0 else 'R'
    c.chain('ear.' + side, [(s * 0.46, HY + 0.58, -0.04), (s * 0.6, HY + 0.78, 0.08), (s * 0.73, HY + 0.5, 0.41)], 'head', group='ear%d' % s)
    c.bone('arm.' + side, (s * SH[0], SH[1], SH[2]), HAND[s], parent='body', group=['arm%d' % s, 'hand%d' % s])
    c.bone('leg.' + side, (s * 0.31, 0.44, 0.04), (s * 0.315, 0.04, 0.1), parent='body', group=['leg%d' % s, 'hoof%d' % s])
c.chain('tail', [(0, 0.72, -0.46), (0, 0.76, -0.62), (0, 0.8, -0.76), (0, 0.84, -0.9)], 'body', group='tail')

FY = HY + 0.02
c.face(center=(0, FY, 0), radius=R, fit=True, eyeX=0.38, eyeY=0.26, eyeSize=1.2, mouthY=-0.19, cheeks=0)
EY = FY + 0.26 * R
for k, p in dict(nose=(0, SY), eyeL=(-0.38 * R, EY), eyeR=(0.38 * R, EY), mouth=(0, HY - 0.42, 0.78), tummy=(0, 0.6),
                 handL=HAND[-1], handR=HAND[1], footL=(-0.31, 0.085, 0.28), footR=(0.31, 0.085, 0.28),
                 earL=(-0.66, HY + 0.7, 0.26), earR=(0.66, HY + 0.7, 0.26)).items():
    c.anchor(k, p, 'head' if p[1] > 1.1 else 'body')
c.build()
