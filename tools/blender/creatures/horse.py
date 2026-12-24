import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from farmlib import Farm
from mathutils import Vector

COAT = 0xc9844f       # warm chestnut
SNOUT = 0xf4d3b0      # peach-cream muzzle
BLAZE = 0xfff6ea
MANE, MANE_HI = 0x6f3a2c, 0x8a4a34      # chocolate locks, every other one a shade lighter
HOOF = 0x6b473c
INNER_EAR = 0xffb3a8
NOSTRIL = 0x9a5446
SOCK = 0xfff2e2
BELLY = 0xe9b181

c = Farm('horse', base=COAT, target_faces=4600)
c.trim(HOOF, 4300).layer('skin')      # mane, tail, socks, hooves and arms: each with its own crisp edge
HY = 1.9
R = 0.6

# ---------- body ----------
c.blob((0, 0.7, 0), (0.48, 0.42, 0.45))
c.blob((0, 0.58, 0.02), (0.48, 0.28, 0.44))
c.blob((0, 1.0, 0.02), (0.36, 0.28, 0.36))
c.blob((0, 1.26, -0.02), (0.31, 0.26, 0.33))                   # neck
c.blob((0, 0.13, 0.1), (0.08, 0.2, 0.3), negative=True)
# ---------- head: long and tapering, deep round jaw behind, the muzzle carried well forward ----------
c.blob((0, HY + 0.14, -0.08), (0.53, 0.52, 0.52))
c.blob((0, HY + 0.18, 0.16), (0.48, 0.33, 0.42))               # brow
c.blob((0, HY - 0.14, 0.02), (0.47, 0.36, 0.43))               # jaw
c.blob((0, HY - 0.14, 0.28), (0.3, 0.28, 0.38))                # bridge of the nose
c.blob((0, HY - 0.25, 0.46), (0.38, 0.26, 0.34), group='snout')
c.blob((0, HY - 0.33, 0.5), (0.34, 0.2, 0.3), group='snout')
# ---------- ears: tall pointed leaves, cupped to the front ----------
for s in (-1, 1):
    c.sweep('ear%d' % s, [(s * 0.25, HY + 0.52, -0.06), (s * 0.31, HY + 0.7, -0.06), (s * 0.35, HY + 0.88, -0.04), (s * 0.34, HY + 1.04, 0.0)],
            [0.11, 0.135, 0.105, 0.02], [0.075, 0.055, 0.045, 0.02], cup=[0.02, 0.06, 0.05, 0])
# ---------- arms and legs ----------
HAND = {}
for s in (-1, 1):
    HAND[s] = c.arm(s, [(0.24, 1.13, 0.0), (0.44, 1.08, 0.04), (0.63, 0.92, 0.1), (0.73, 0.73, 0.16)], [0.12, 0.14, 0.122, 0.112], 0.132, COAT, cleft=0)
    c.sweep('leg%d' % s, [(s * 0.26, 0.5, 0.02), (s * 0.3, 0.32, 0.05), (s * 0.31, 0.2, 0.06)], [0.19, 0.17, 0.14], cap=(1, 0.3))

# ---------- trim ----------
c.layer('trim')
for s in (-1, 1):
    c.hoof('hoof%d' % s, (s * 0.31, 0.2, 0.07), (s * 0.315, 0.0, 0.1), 0.165, 0.18, cleft=0, flare=1.22)
    c.sweep('sock%d' % s, [(s * 0.305, 0.33, 0.055), (s * 0.31, 0.24, 0.065), (s * 0.312, 0.15, 0.08)], [0.166, 0.19, 0.215], cap=(0.2, 0.35),
            n=40, shape=lambda th, u: 1 + 0.05 * u * math.sin(7 * th))          # feathered over the hoof
# mane: a crest of locks over the poll and down the neck, each tip flicking back...
CREST = [((0, HY + 0.56, 0.04), (0, HY + 0.8, -0.22)), ((0, HY + 0.52, -0.26), (0, HY + 0.68, -0.6)),
         ((0, HY + 0.32, -0.46), (0, HY + 0.4, -0.84)), ((0, HY + 0.05, -0.5), (0, HY + 0.05, -0.88)), ((0, HY - 0.2, -0.42), (0, HY - 0.28, -0.82))]
for i, (a, b) in enumerate(CREST):
    a, b = Vector(a), Vector(b)
    m = a.lerp(b, 0.55) + Vector((0, 0.07, 0))
    c.sweep('mane' + 'AB'[i % 2], [a, m, b], [0.15, 0.15, 0.05], [0.18, 0.17, 0.055])
# ...locks lying over one side of the neck, so she sees a mane from the front too...
for i, pts in enumerate(([(0.06, HY + 0.14, -0.5), (0.34, HY + 0.02, -0.42), (0.49, HY - 0.22, -0.26), (0.5, HY - 0.5, -0.1)],
                         [(0.06, HY - 0.06, -0.48), (0.32, HY - 0.2, -0.4), (0.43, HY - 0.44, -0.26), (0.38, HY - 0.74, -0.08)],
                         [(0.04, HY - 0.26, -0.42), (0.24, HY - 0.42, -0.4), (0.3, HY - 0.64, -0.32), (0.2, HY - 0.92, -0.3)])):
    c.sweep('side' + 'ABC'[i], pts, [0.13, 0.17, 0.15, 0.045], [0.09, 0.11, 0.1, 0.045], side=(0.5, 0.45, 0.7))
# ...and a swept forelock between the ears
c.sweep('foreA', [(0.0, HY + 0.62, 0.0), (0.06, HY + 0.66, 0.22), (0.18, HY + 0.5, 0.4), (0.27, HY + 0.32, 0.43)], [0.14, 0.13, 0.1, 0.04])
c.sweep('foreB', [(-0.02, HY + 0.62, 0.0), (-0.08, HY + 0.64, 0.2), (-0.12, HY + 0.52, 0.38), (-0.06, HY + 0.38, 0.47)], [0.13, 0.12, 0.09, 0.04])
# tail: three long locks in one S-curve
for i, (dx, dz, L) in enumerate(((0.0, 0.0, 1.0), (0.1, 0.05, 0.86), (-0.09, 0.05, 0.8))):
    c.sweep('tail' + 'ABB'[i] + str(i), [(0, 0.84, -0.38), (dx * 0.6, 0.86, -0.64 + dz), (dx, 0.62, -0.84 + dz), (dx * 1.2, 0.84 - 0.52 * L, -0.8 + dz), (dx * 1.7, 0.84 - 0.7 * L, -0.9 + dz)],
            [0.06, 0.11, 0.14, 0.11, 0.02])
c.paint_group(['maneA', 'sideA', 'sideB', 'sideC', 'foreA', 'tailA0'], MANE)
c.paint_group(['maneB', 'foreB', 'tailB1', 'tailB2'], MANE_HI)
c.paint_fn(lambda p, n: c.owner(p) in ('hoof-1', 'hoof1', 'sock-1', 'sock1'), HOOF)
c.paint_fn(lambda p, n: c.owner(p) in ('hoof-1', 'hoof1', 'sock-1', 'sock1') and
           p.y > 0.128 + 0.013 * math.sin(5 * math.atan2(p.x - math.copysign(0.31, p.x), p.z - 0.08)), SOCK)       # feathered hem
c.layer('skin')

# ---------- paint ----------
c.decal('belly', (0, 0.6), (0.27, 0.33, 0.25), BELLY)
c.paint_group('snout', SNOUT)
def blaze(p, n):       # a star under the forelock running down into the muzzle
    if p.z < 0.25 or not HY - 0.3 < p.y < HY + 0.44:
        return False
    y = (p.y - HY)
    w = 0.045 + 0.05 * math.exp(-((y - 0.28) / 0.1) ** 2) + 0.03 * max(0, -y / 0.12)
    return abs(p.x) < w and c.owner(p) == 'main'
c.paint_fn(blaze, BLAZE)
c.fine.append(((0, HY + 0.26, 0.5), (0.15, 0.17, 0.16)))
c.fine.append(((0, HY - 0.16, 0.72), (0.3, 0.13, 0.2)))
for s in (-1, 1):
    c.dents.append(((s * 0.16, HY - 0.15, 0.735), (0.075, 0.085, 0.12), (0, 0, -0.05)))
    c.decal('nostril', (s * 0.16, HY - 0.15), (0.042, 0.056, 0.1), NOSTRIL)
    c.paint('inner_ear', (s * 0.325, HY + 0.8, 0.02), (0.085, 0.2, 0.09), INNER_EAR, rot=(0, 0, s * -12), only=lambda p, s=s: c.owner(p) == 'ear%d' % s)
c.ao = {'skin': 0.2, 'trim': 0.2}

# ---------- rig ----------
c.neck = (1.32, 1.5)
c.weight_smooth = 6
c.bone('body', (0, 0.25, 0), (0, 1.3, 0), group=['main'])
c.bone('head', (0, HY - 0.5, 0), (0, HY + 0.62, 0), parent='body', region=lambda p: p.y > 1.2,
       group=['main', 'snout', 'ear-1', 'ear1', 'maneA', 'maneB', 'foreA', 'foreB', 'sideA', 'sideB', 'sideC'])
c.chain('mane', [(0, HY + 0.2, -0.56), (0, HY - 0.1, -0.74), (0, HY - 0.5, -0.66)], 'head',
        group=['maneA', 'maneB'], region=lambda p: p.z < -0.6 and p.y < HY + 0.3)
SH = (0.4, 1.1, 0.03)
for s in (-1, 1):
    side = 'L' if s < 0 else 'R'
    c.chain('ear.' + side, [(s * 0.26, HY + 0.52, -0.06), (s * 0.35, HY + 1.04, -0.02)], 'head', group='ear%d' % s)
    c.bone('arm.' + side, (s * SH[0], SH[1], SH[2]), HAND[s], parent='body', group=['arm%d' % s, 'hand%d' % s])
    c.bone('leg.' + side, (s * 0.31, 0.48, 0.04), (s * 0.315, 0.04, 0.1), parent='body', group=['leg%d' % s, 'hoof%d' % s, 'sock%d' % s])
c.chain('tail', [(0, 0.84, -0.42), (0.01, 0.8, -0.72), (0, 0.5, -0.86), (0, 0.16, -0.86)], 'body', group=['tailA0', 'tailB1', 'tailB2'])

FY = HY + 0.06
c.face(center=(0, FY, 0), radius=R, fit=True, eyeX=0.38, eyeY=0.22, eyeSize=1.22, mouthY=-0.2, cheeks=0)
EY = FY + 0.22 * R
for k, p in dict(nose=(0, HY - 0.14), eyeL=(-0.38 * R, EY), eyeR=(0.38 * R, EY), mouth=(0, HY - 0.32), tummy=(0, 0.66),
                 handL=HAND[-1], handR=HAND[1], footL=(-0.31, 0.09, 0.3), footR=(0.31, 0.09, 0.3),
                 earL=(-0.32, HY + 0.76), earR=(0.32, HY + 0.76)).items():
    c.anchor(k, p, 'head' if p[1] > 1.3 else 'body')
c.build()
