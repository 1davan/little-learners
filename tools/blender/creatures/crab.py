import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from birdkit import Bird, V, TAU, lerp

# Crab: a round dome of a shell with a little smile, two eyes on stalks, big chunky pincers held out to the sides (so a
# raise swings them up beside the eyes, never over them) and six jointed legs on their toes.
# The shell is painted a light neutral: in game makeCrab(colour) multiplies it by the colour (argMode 'tint'). The
# belly and the eyeballs are meshes of their own, so the tint never reaches them.
SHELL = 0xfaf3f0
SHADE = 0xe2c6c2     # freckles, cheeks: a clear step deeper after tinting
TIP = 0xc9a9a6       # claw tips and toes
BELLY = 0xfff1e0
WHITE = 0xffffff

c = Bird('crab', base=SHELL, voxel=0.022)
c.separate = ['belly', 'eyes']

# ---- shell: a wide soft dome, fuller over the face ----
c.blob((0, 0.62, 0), (0.82, 0.42, 0.6))
c.blob((0, 0.48, 0.04), (0.78, 0.28, 0.58))
c.blob((0, 0.72, 0.14), (0.56, 0.36, 0.46))
c.wrap((0, 0.58, 0), seg=46, rings=22)
# freckles over the back, cheeks either side of the smile
for x, z, r in ((0.42, -0.12, 0.085), (0.24, -0.28, 0.06), (-0.44, -0.14, 0.075), (-0.2, -0.32, 0.09), (0.03, -0.12, 0.055)):
    c.top_spot(x, z, r, r, SHADE, 'head')
c.mirror(lambda s: c.spot(s * 0.4, 0.71, 0.075, 0.052, SHADE, 'head'))

# ---- eye stalks + eyeballs ----
EYE_X, EYE_Y, EYE_Z, EYE_R = 0.315, 1.46, 0.36, 0.24
for s in (-1, 1):
    c.loft([(s * 0.23, 0.86, 0.24), (s * 0.265, 1.06, 0.3), (s * EYE_X, EYE_Y - 0.1, EYE_Z)], [0.13, 0.082, 0.125], [0.13, 0.082, 0.125], (0, 0, 1), 'head', SHELL, a=0.1, b=0.12, rings=9, seg=14)

# ---- pincers: two arm joints, a fat palm that ends in the big finger, and the small finger that opens against it ----
def claw(s):
    bn = 'claw.L' if s < 0 else 'claw.R'
    ct, st = math.cos(-0.27), math.sin(-0.27)
    def X(x, y, z):                       # everything past the wrist leans out, so a raise brings it up beside the eyes
        if x > 1.0:
            x, y = 1.0 + (x - 1.0) * ct - (y - 0.52) * st, 0.52 + (x - 1.0) * st + (y - 0.52) * ct
        return V(s * x, y, z)
    c.loft([X(0.66, 0.5, 0.2), X(0.84, 0.47, 0.29), X(1.0, 0.52, 0.35)], [0.1, 0.105, 0.1], [0.1, 0.105, 0.1], (0, 0, 1), bn, SHELL, a=0.25, b=0.35, rings=8, seg=12)
    c.loft([X(1.0, 0.5, 0.36), X(1.15, 0.56, 0.39), X(1.4, 0.68, 0.4), X(1.55, 0.92, 0.4), X(1.47, 1.13, 0.4)], [0.1, 0.225, 0.2, 0.125, 0.04], [0.1, 0.17, 0.155, 0.105, 0.045], (0, 0, 1), bn,
           lambda t, an, p: TIP if t > 0.85 else SHELL, a=0.35, b=0.5, rings=17, seg=16)
    c.loft([X(1.15, 0.64, 0.4), X(1.19, 0.83, 0.41), X(1.25, 0.95, 0.41), X(1.35, 1.04, 0.41)], [0.105, 0.108, 0.085, 0.035], [0.095, 0.095, 0.075, 0.035], (0, 0, 1), bn,
           lambda t, an, p: TIP if t > 0.78 else SHELL, a=0.3, b=0.5, rings=12, seg=12)
c.mirror(claw)

# ---- 3 jointed walking legs a side: front pair forward, back pair back, up at the knee and down on a toe ----
def legs(s):
    for i, (hz, ang) in enumerate(((0.08, 24), (-0.14, 0), (-0.34, -24))):
        a = math.radians(ang)
        k = 1 - abs(i - 1) * 0.05
        def at(r, y):
            return V(s * (0.6 + (r * k - 0.6) * math.cos(a)), y, hz + (r * k - 0.6) * math.sin(a))
        bn = 'leg.L' if s < 0 else 'leg.R'
        up = V(math.sin(a) * s, 0, math.cos(a))
        c.loft([at(0.62, 0.34), at(0.84, 0.44), at(1.0, 0.42)], [0.09, 0.1, 0.09], [0.09, 0.1, 0.09], up, bn, SHELL, a=0.25, b=0.4, rings=7, seg=10)
        c.loft([at(0.97, 0.45), at(1.09, 0.27), at(1.12, 0.0)], [0.09, 0.08, 0.036], [0.09, 0.08, 0.036], up, bn, lambda t, an, p: TIP if t > 0.72 else SHELL, a=0.35, b=0.25, rings=9, seg=10)
c.mirror(legs)

# ---- pale underside ----
c.layer('belly', base=BELLY, target_faces=900)
c.blob((0, 0.3, 0.05), (0.72, 0.16, 0.56), group='b')
# ---- eyeballs ----
c.layer('eyes', base=WHITE, target_faces=1200)
c.mirror(lambda s: c.blob((s * EYE_X, EYE_Y, EYE_Z), (EYE_R, EYE_R * 1.04, EYE_R), group='eye' + str(s)))
c.layer('skin')

# ---- rig ----
# 'head' carries the whole shell with its rigid eye stalks, mouth and code face: when the crab looks at the child it
# turns its whole little self (a crab has no neck), so the eyes, pupils and mouth always stay welded together.
c.neck = (9, 10)
c.bone('body', (0, 0.04, 0), (0, 0.3, 0), group='none')           # only carries the gait bob and roll
c.bone('head', (0, 0.3, 0), (0, 1.2, 0), parent='body', group=['main', 'b', 'eye-1', 'eye1'])
for s, side in ((-1, 'L'), (1, 'R')):
    c.bone('claw.' + side, (s * 0.7, 0.5, 0.22), (s * 1.3, 0.62, 0.4), parent='head', group='none')
    c.bone('leg.' + side, (s * 0.6, 0.34, -0.14), (s * 1.1, 0.04, -0.14), parent='head', group='none')

# ---- code face: pupils on the eyeballs, the mouth down on the shell ----
R = 0.8
MOUTH_Y = 0.77
FY = MOUTH_Y + 0.3 * R         # the code mouth sits at -0.3R
def seat():
    """The face sphere puts the pupils just proud of the eyeballs; mouthZ then slides the mouth onto the shell."""
    ex, ey = EYE_X, EYE_Y - FY
    cz = EYE_Z + EYE_R - 0.012 - math.sqrt(R * R - ex * ex - ey * ey)
    front = max(c.surface(x, MOUTH_Y + y).z for x in (-0.16, -0.08, 0, 0.08, 0.16) for y in (-0.1, -0.04, 0.03))
    flat = cz + math.sqrt(R * R - (0.3 * R) ** 2) - 0.03 * R     # the plane the smile lies in
    c.face_info['center'] = (0, FY, cz)
    c.face_info['opts'].update(mouthZ=front + 0.004 - flat, snap=False)
c.seat_face = seat
c.face(center=(0, FY, 0), radius=R, bone='head', cheeks=0, eyeX=EYE_X / R, eyeY=(EYE_Y - FY) / R, eyeSize=0.128 / (0.14 * R), browY=0.36)
c.extras['argMode'] = 'tint'
c.extras['argDefault'] = 0xff5a4a

for k, (p, b) in dict(eyeL=((-EYE_X, EYE_Y, EYE_Z + EYE_R), 'head'), eyeR=((EYE_X, EYE_Y, EYE_Z + EYE_R), 'head'),
                      mouth=((0, MOUTH_Y - 0.05, 0.62), 'body'), tummy=((0, 0.45, 0.6), 'body'),
                      handL=((-1.3, 0.62, 0.56), 'claw.L'), handR=((1.3, 0.62, 0.56), 'claw.R'),
                      footL=((-1.05, 0.06, 0.1), 'leg.L'), footR=((1.05, 0.06, 0.1), 'leg.R')).items():
    c.anchor(k, p, b)
c.build()
