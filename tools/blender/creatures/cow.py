import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from farmlib import Farm
from mathutils import Vector

WHITE = 0xfff6ea
PATCH = 0x5a4148      # warm black-brown
PINK = 0xffb3c1
NOSTRIL = 0xc9607c
INNER_EAR = 0xffa9bd
HOOF = 0x7a5664
HORN, HORN_TIP = 0xfff0c8, 0xe3bd8c
COLLAR = 0xef5b57
GOLD, GOLD_DK = 0xffc93a, 0xd99a1e

c = Farm('cow', base=WHITE, target_faces=4800)
c.trim(HOOF, 4000).layer('skin')      # horns, forelock, hooves, tail tuft, collar and bell: each with its own crisp edge
HY = 1.93          # head centre
R = 0.62           # face sphere

# ---------- body: a soft pear on short legs ----------
c.blob((0, 0.7, 0), (0.52, 0.42, 0.47))
c.blob((0, 0.58, 0.03), (0.52, 0.28, 0.46))
c.blob((0, 1.0, 0), (0.37, 0.28, 0.36))
c.blob((0, 1.24, 0), (0.33, 0.2, 0.32))                     # neck
c.blob((0, 0.13, 0.1), (0.08, 0.2, 0.3), negative=True)     # crotch notch
# ---------- head: a rounded skull with a broad muzzle standing proud of it ----------
c.blob((0, HY + 0.05, -0.03), (0.63, 0.55, 0.56))
c.blob((0, HY + 0.13, 0.19), (0.5, 0.34, 0.43))             # upright brow for the eyes
c.blob((0, HY - 0.24, 0.12), (0.5, 0.32, 0.42))             # jaw
c.blob((0, HY - 0.24, 0.36), (0.53, 0.27, 0.38), group='muzzle')
c.blob((0, HY - 0.31, 0.43), (0.42, 0.2, 0.33), group='muzzle')
# ---------- ears: big soft leaves held out sideways, tips drooping ----------
for s in (-1, 1):
    c.sweep('ear%d' % s, [(s * 0.48, HY + 0.24, -0.06), (s * 0.7, HY + 0.24, -0.03), (s * 0.94, HY + 0.13, 0.02), (s * 1.12, HY - 0.06, 0.06)],
            [0.08, 0.15, 0.17, 0.06], [0.07, 0.055, 0.05, 0.04], side=(0, 1, 0), cup=[0, 0.05, 0.06, 0.02])
# ---------- arms and legs ----------
HAND = {}
for s in (-1, 1):
    HAND[s] = c.arm(s, [(0.25, 1.13, 0.0), (0.45, 1.08, 0.04), (0.65, 0.93, 0.1), (0.76, 0.74, 0.16)], [0.12, 0.145, 0.13, 0.12], 0.137, WHITE)
    c.sweep('leg%d' % s, [(s * 0.27, 0.5, 0.02), (s * 0.3, 0.3, 0.05), (s * 0.31, 0.17, 0.06)], [0.2, 0.18, 0.15], cap=(1, 0.3))
# ---------- tail: a rope from the rump ----------
c.sweep('tail', [(0, 0.86, -0.4), (0.05, 0.84, -0.62), (0.12, 0.66, -0.74), (0.15, 0.46, -0.73)], [0.06, 0.048, 0.042, 0.04])

# ---------- trim ----------
c.layer('trim')
for s in (-1, 1):
    c.sweep('horn%d' % s, [(s * 0.28, HY + 0.42, -0.08), (s * 0.42, HY + 0.54, -0.07), (s * 0.5, HY + 0.68, -0.04), (s * 0.45, HY + 0.82, 0.0)],
            [0.12, 0.11, 0.088, 0.042])
    c.hoof('hoof%d' % s, (s * 0.31, 0.24, 0.06), (s * 0.315, 0.0, 0.1), 0.175, 0.19)
for g, pts, w in (('hairA', [(0.0, HY + 0.55, 0.0), (-0.06, HY + 0.64, 0.2), (-0.17, HY + 0.52, 0.4), (-0.2, HY + 0.42, 0.44)], [0.13, 0.12, 0.08, 0.03]),
                  ('hairB', [(0.03, HY + 0.55, 0.0), (0.09, HY + 0.62, 0.2), (0.12, HY + 0.5, 0.42), (0.05, HY + 0.37, 0.5)], [0.13, 0.12, 0.09, 0.03])):
    c.sweep(g, pts, w)
c.sweep('tailtuft', [(0.147, 0.5, -0.73), (0.16, 0.38, -0.72), (0.14, 0.2, -0.68)], [0.05, 0.1, 0.025])
COLLAR_Y = 1.32
def collar():
    pts = []
    for i in range(32):
        a = 2 * math.pi * i / 32
        d = (math.sin(a), 0, math.cos(a))
        h, _ = c.hit((0, COLLAR_Y, 0), d)
        r = (h - Vector((0, COLLAR_Y, 0))).length + 0.012
        pts.append((d[0] * r, COLLAR_Y, d[2] * r))
    c.loop('collar', pts, 0.062, 0.045)
    z = pts[0][2] + 0.115
    c.sweep('bell', [(0, COLLAR_Y - 0.1, z), (0, COLLAR_Y - 0.17, z), (0, COLLAR_Y - 0.25, z + 0.005), (0, COLLAR_Y - 0.29, z + 0.01)], [0.075, 0.105, 0.115, 0.16], cap=(0.9, 0.2))
    c.ball('clap', (0, COLLAR_Y - 0.315, z + 0.01), 0.045)
c.lazy['trim'] = collar
c.paint_group(['horn-1', 'horn1'], HORN)
c.paint_group(['horn-1', 'horn1'], HORN_TIP, only=lambda p: p.y > HY + 0.72)
c.paint_group(['hairA', 'hairB', 'tailtuft'], PATCH)
c.paint_group('collar', COLLAR)
c.paint_group('bell', GOLD)
c.paint_group('clap', GOLD_DK)
c.layer('skin')

# ---------- paint: big friendly patches (none may swallow an ink eye) ----------
PATCHES = [  # centre, radius, seed
    ((0.5, 0.62, 0.2), 0.24, 1.2),
    ((-0.5, 0.86, -0.12), 0.27, 2.7),
    ((0.2, 0.95, -0.42), 0.26, 4.1),
    ((-0.26, 0.45, -0.4), 0.17, 5.3),
    ((0.5, HY + 0.34, -0.1), 0.36, 1.9),       # crown and side of the head, round one ear
    ((-0.32, HY + 0.0, -0.5), 0.25, 0.4),
]
def patch(p, n):
    if c.owner(p) not in ('main', 'leg1', 'leg-1'):
        return False
    for (cx, cy, cz), r, sd in PATCHES:
        d = p - Vector((cx, cy, cz))
        if d.length < r * (1 + 0.09 * math.sin(d.y * 13 + d.x * 5 + sd) + 0.08 * math.sin(d.z * 12 - d.x * 6 + 2 * sd)):
            return True
    return False
c.paint_fn(patch, PATCH)
c.paint_group('ear1', PATCH)
for s in (-1, 1):
    c.paint('inner_ear', (s * 0.88, HY + 0.14, 0.08), (0.24, 0.1, 0.12), INNER_EAR, rot=(0, 0, s * -24),
            only=lambda p, s=s: c.owner(p) == 'ear%d' % s)
c.paint_group('muzzle', PINK)
c.fine.append(((0, HY - 0.12, 0.7), (0.32, 0.13, 0.2)))
for s in (-1, 1):
    c.dents.append(((s * 0.17, HY - 0.12, 0.735), (0.085, 0.07, 0.1), (0, 0, -0.05)))
    c.decal('nostril', (s * 0.17, HY - 0.12), (0.052, 0.04, 0.09), NOSTRIL)
c.ao = {'skin': 0.2, 'trim': 0.14}

# ---------- rig ----------
c.neck = (1.3, 1.46)
c.weight_smooth = 6
c.bone('body', (0, 0.25, 0), (0, 1.3, 0), group=['main', 'collar'])
c.bone('head', (0, HY - 0.5, 0), (0, HY + 0.6, 0), parent='body', region=lambda p: p.y > 1.2,
       group=['main', 'muzzle', 'ear-1', 'ear1', 'horn-1', 'horn1', 'hairA', 'hairB'])
SH = (0.4, 1.12, 0.03)
for s in (-1, 1):
    side = 'L' if s < 0 else 'R'
    c.chain('ear.' + side, [(s * 0.6, HY + 0.25, -0.04), (s * 0.86, HY + 0.18, 0.0), (s * 1.12, HY - 0.05, 0.06)], 'head', group='ear%d' % s)
    c.bone('arm.' + side, (s * SH[0], SH[1], SH[2]), HAND[s], parent='body', group=['arm%d' % s, 'hand%d' % s])
    c.bone('leg.' + side, (s * 0.31, 0.48, 0.04), (s * 0.315, 0.04, 0.1), parent='body', group=['leg%d' % s, 'hoof%d' % s])
c.chain('tail', [(0, 0.86, -0.42), (0.07, 0.8, -0.68), (0.15, 0.3, -0.72)], 'body', group=['tail', 'tailtuft'])
c.bone('wattle', (0, COLLAR_Y - 0.02, 0.42), (0, COLLAR_Y - 0.3, 0.46), parent='body', group=['bell', 'clap'])   # the bell swings

c.face(center=(0, HY + 0.05, 0), radius=R, fit=True, eyeX=0.39, eyeY=0.2, eyeSize=1.22, mouthY=-0.16, cheeks=0)
EY = HY + 0.05 + 0.2 * R
for k, p in dict(nose=(0, HY - 0.1), eyeL=(-0.39 * R, EY), eyeR=(0.39 * R, EY), mouth=(0, HY - 0.3), tummy=(0, 0.74),
                 handL=HAND[-1], handR=HAND[1], footL=(-0.31, 0.09, 0.32), footR=(0.31, 0.09, 0.32),
                 earL=(-0.92, HY + 0.12, 0.08), earR=(0.92, HY + 0.12, 0.08)).items():
    c.anchor(k, p, 'head' if p[1] > 1.3 else 'body')
c.build()
