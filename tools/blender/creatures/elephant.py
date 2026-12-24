import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from farmlib import Farm
from mathutils import Vector, Matrix

SKIN = 0xa9b3d2   # soft lavender-blue grey
LIGHT = 0xc6cde6  # trunk tip
DARK = 0x8089b0   # tail tuft, hair, trunk creases
PINK = 0xffaec8   # inner ears
CHEEK = 0xf3a5c0
NAIL = 0xfff3e0

c = Farm('elephant', base=SKIN, resolution=0.034, target_faces=6000)
c.trim(NAIL, 1700).layer('skin')      # toenails, baby hair, tail tuft
HY, HZ = 1.68, 0.26

# ---- body: a round barrel with a full rump, a dip behind the head ----
c.blob((0, 0.9, -0.46), (0.68, 0.56, 0.72))
c.blob((0, 0.8, -0.02), (0.56, 0.48, 0.42))
c.blob((0, 1.16, 0.04), (0.46, 0.34, 0.4))
# ---- head: a high round dome, full cheeks and a little lower lip under the trunk ----
c.blob((0, HY + 0.05, HZ), (0.71, 0.66, 0.6))
for s in (-1, 1):
    c.blob((s * 0.29, 1.44, 0.48), (0.28, 0.25, 0.28))
c.blob((0, 1.13, 0.51), (0.3, 0.2, 0.3))
# ---- trunk: out from between the eyes, swinging to one side and curling up, so it reads from the front and the smile shows ----
TRUNK = [(0, 1.54, 0.66), (0.02, 1.47, 0.95), (0.12, 1.34, 1.16), (0.3, 1.27, 1.29), (0.46, 1.34, 1.36), (0.52, 1.49, 1.4)]
c.sweep('trunk', TRUNK, [0.24, 0.19, 0.158, 0.135, 0.125, 0.142], front=(0, 1, 0), cap=(1, 0.35), n=24)
# ---- ears: broad fans, full at the top and drawn to a soft lobe, swept back and cupped ----
SW = math.radians(32)
for s in (-1, 1):
    out = Vector((s * math.cos(SW), 0, -math.sin(SW)))
    root = Vector((s * 0.56, 0, 0.16))
    rows = [(2.2, 0.17, 0.12), (2.08, 0.36, 0.02), (1.8, 0.47, 0), (1.46, 0.41, 0.02), (1.14, 0.22, 0.13), (0.98, 0.06, 0.22)]
    c.sweep('ear%d' % s, [root + out * (w + ins) + Vector((0, y, 0)) for y, w, ins in rows], [w for _, w, _ in rows],
            [0.05, 0.058, 0.064, 0.06, 0.052, 0.035], side=out, cup=[0.03, 0.08, 0.1, 0.09, 0.05, 0.01], n=32, per=5)
# ---- legs: soft pillars, a little wider at the foot ----
LEGS = {'legF.L': (-0.36, 0.2), 'legF.R': (0.36, 0.2), 'legB.L': (-0.39, -0.8), 'legB.R': (0.39, -0.8)}
for name, (x, z) in LEGS.items():
    c.sweep(name, [(x, 0.72, z), (x, 0.4, z), (x, 0.14, z + 0.01), (x, 0.0, z + 0.02)], [0.27, 0.235, 0.255, 0.262], cap=(1, 0), n=28)
# ---- tail ----
c.sweep('tail', [(0, 0.98, -1.08), (0.0, 0.92, -1.24), (0.04, 0.72, -1.3), (0.05, 0.56, -1.27)], [0.075, 0.055, 0.045, 0.04])

# ---- trim ----
c.layer('trim')
for name, (x, z) in LEGS.items():
    for a in (-0.74, 0, 0.74):
        c.ball(name, (x + math.sin(a) * 0.225, 0.07, z + 0.02 + math.cos(a) * 0.225), (0.06, 0.078, 0.055), rot=Matrix.Rotation(a, 3, 'Y'))
for i, (dx, lean, h) in enumerate(((-0.06, -0.13, 0.17), (0.0, 0.03, 0.24), (0.06, 0.16, 0.15))):
    c.sweep('hair%d' % i, [(dx, HY + 0.64, HZ - 0.02), (dx + lean * 0.4, HY + 0.7 + h * 0.5, HZ + 0.02), (dx + lean, HY + 0.7 + h, HZ + 0.08)], [0.06, 0.05, 0.022])
c.sweep('tailtuft', [(0.05, 0.62, -1.285), (0.055, 0.48, -1.26), (0.04, 0.32, -1.2)], [0.045, 0.09, 0.025])
c.paint_group(['hair0', 'hair1', 'hair2', 'tailtuft'], DARK)
c.layer('skin')

# ---- paint ----
def inner_ear(p, n):       # pink inside a rim of grey, on the cupped front only
    g = c.owner(p)
    if g not in ('ear1', 'ear-1'):
        return False
    s = 1 if p.x > 0 else -1
    u = (p - Vector((s * 0.56, 0, 0.16))).dot(Vector((s * math.cos(SW), 0, -math.sin(SW))))
    front = Vector((s * math.sin(SW), 0, math.cos(SW)))
    v = p.y - 1.72
    return n.dot(front) > 0.15 and ((u - 0.42) / 0.41) ** 2 + (v / (0.36 if v > 0 else 0.56)) ** 2 < 1
c.paint_fn(inner_ear, PINK)
T = [Vector(p) for p in TRUNK]
TIP = (T[-1] - T[-2]).normalized()
def crease(p, n):          # soft folds across the top of the trunk
    if c.owner(p) != 'trunk' or n.y < -0.1:
        return False
    for i, f in ((0, 0.95), (1, 0.4), (1, 0.85)):
        d = (T[i + 1] - T[i]).normalized()
        q = p - T[i].lerp(T[i + 1], f)
        if abs(q.dot(d)) < 0.011 and (q - d * q.dot(d)).dot(Vector((0.8, -0.3, 0))) < 0.1 and abs(q.x) < 0.12:
            return True
    return False
c.paint_fn(crease, DARK)
c.fine.append(((0.06, 1.46, 1.06), (0.2, 0.2, 0.2)))
END = T[-1] + TIP * 0.05                                 # a pale flared end with two nostrils
c.fine.append((tuple(END), (0.17, 0.12, 0.17)))
c.paint_fn(lambda p, n: c.owner(p) == 'trunk' and (p - T[-1]).dot(TIP) > 0.012 and (p - T[-1]).length < 0.25, LIGHT)
NOS = TIP.cross(Vector((0, 0, 1))).normalized()
for s in (-1, 1):
    q = END + NOS * (s * 0.052)
    c.dents.append((tuple(q), (0.05, 0.06, 0.05), tuple(TIP * -0.03)))
    c.paint('nostril', tuple(q), (0.032, 0.07, 0.032), DARK, only=lambda p: c.owner(p) == 'trunk')
for s in (-1, 1):
    c.decal('blush', (s * 0.46, 1.5), (0.1, 0.068, 0.14), CHEEK, z_from=0.95)
    c.fine.append(((s * 0.46, 1.5, 0.72), (0.13, 0.1, 0.16)))
c.ao = {'skin': 0.22, 'trim': 0.1}

# ---- rig ----
c.neck = (1.04, 1.3)
c.weight_smooth = 8
c.bone('body', (0, 0.3, -0.35), (0, 1.2, -0.35), group=['main'])
c.bone('head', (0, 1.12, HZ), (0, 2.2, HZ), parent='body', region=lambda p: (p.y > 1.0 and p.z > 0.2) or (p.y > 1.15 and p.z > -0.25) or p.y > 1.45,
       group=['main', 'trunk', 'ear-1', 'ear1', 'hair0', 'hair1', 'hair2'])
# one stiff spring bone per ear: the ear flaps as a whole from its root instead of folding in half
for s in (-1, 1):
    c.bone('ear.%s.1' % ('L' if s < 0 else 'R'), (s * 0.6, 1.72, 0.12), (s * 1.3, 1.6, -0.3), parent='head', group='ear%d' % s, region=lambda p, s=s: p.x * s > 0.66)
c.chain('trunk', [(0.01, 1.52, 0.8), (0.12, 1.34, 1.16), (0.38, 1.29, 1.33), (0.53, 1.54, 1.41)], 'head', group='trunk')
for name, (x, z) in LEGS.items():
    c.bone(name, (x, 0.72, z), (x, 0.05, z), parent='body', group=name)
c.chain('tail', [(0, 0.96, -1.1), (0.02, 0.8, -1.28), (0.05, 0.4, -1.24)], 'body', group=['tail', 'tailtuft'])

R, FY = 0.88, 1.74
c.face(center=(0, FY, HZ), radius=R, fit=True, eyeX=0.33 / R, eyeY=0.08, eyeSize=1.12, mouthY=-0.335, mouthFrom=1.02, browY=0.3, cheeks=0)
c.anchor('nose', (0.5, 1.5, 1.5), 'trunk.3')
for k, p in dict(eyeL=(-0.33, 1.81), eyeR=(0.33, 1.81), mouth=(0, 1.14), tummy=(0, 0.6, 0.4), handL=(-0.36, 0.3, 0.45), handR=(0.36, 0.3, 0.45),
                 footL=(-0.36, 0.12, 0.47), footR=(0.36, 0.12, 0.47), earL=(-0.95, 1.72, 0.0), earR=(0.95, 1.72, 0.0)).items():
    c.anchor(k, p, 'head' if p[1] > 1.1 else 'body')
c.build()
