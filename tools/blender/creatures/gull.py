import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from birdkit import Bird, V, TAU, upper, lower

# A friendly herring gull: sleek white head and breast in one line, a long yellow hooked bill with the red spot, soft
# grey wings with black tips crossing over a white fanned tail, and pink-orange webbed feet on real legs.
# It must read as a GULL (not a chick or a penguin): long low body tilted forward, bill first.
WHITE = 0xfdfaf5
GREY = 0xa3b2cb
GREY_L = 0xbcc8db
GREY_D = 0x8d9dba
TIP = 0x40394f
BEAK = 0xffcb2e
BEAK_D = 0xeeaa22
SPOT = 0xf4504f
FEET = 0xff9d6b
WEB = 0xf58a5a
BLUSH = 0xffc2c4

c = Bird('gull', base=WHITE, voxel=0.016)

# ---- body: full breast, back sloping down to the tail ----
c.blob((0, 0.64, 0.08), (0.42, 0.37, 0.42))
c.blob((0, 0.72, -0.28), (0.35, 0.28, 0.42), rot=(-20, 0, 0))
c.blob((0, 0.52, 0.02), (0.35, 0.22, 0.36))
# ---- neck + head, one soft line ----
HY, HZ = 1.28, 0.16
c.blob((0, 0.96, 0.1), (0.26, 0.26, 0.27))
c.blob((0, HY, HZ), (0.4, 0.36, 0.41))
c.blob((0, HY - 0.06, HZ + 0.14), (0.33, 0.27, 0.3))
c.wrap((0, 0.9, 0.0), seg=44, rings=34)
c.paint('mantle', (0, 0.9, -0.42), (0.44, 0.25, 0.46), GREY)     # joins the wings over the back in one soft saddle
c.mirror(lambda s: c.spot(s * 0.255, HY - 0.07, 0.06, 0.042, BLUSH, 'head', lift=0.005))

# ---- tail: white feathers fanned behind, under the wing tips ----
for k in (-1, 1, 0):
    a = math.radians(k * 21)
    d = V(math.sin(a), -0.06, -math.cos(a))
    R = V(k * 0.05, 0.71 + 0.012 * (1 - abs(k)), -0.46)
    c.loft([R, R + d * 0.24, R + d * 0.46], [0.08, 0.105, 0.09], [0.035, 0.03, 0.022], (0, 1, 0), 'tail.1', WHITE, a=0.15, b=0.34, rings=9, seg=12)

# ---- bill: long and deep, the upper half hooked over the lower, which carries the red spot ----
B0 = V(0, HY - 0.06, HZ + 0.34)
smile = lambda p: (p.x, p.y + 3.0 * p.x * p.x * max(0, min(1, 1 - (p.y - B0.y) / 0.1)), p.z)
c.loft([B0, B0 + V(0, -0.008, 0.2), B0 + V(0, -0.035, 0.33), B0 + V(0, -0.115, 0.4)], [0.13, 0.092, 0.068, 0.034], [0.105, 0.08, 0.072, 0.036], (0, 1, 0), 'head', upper(BEAK),
       h2=[0.02, 0.02, 0.03, 0.03], a=0.08, b=0.32, rings=14, seg=18, warp=smile)
spot = lambda t, an, p: SPOT if 0.55 < t < 0.9 and math.sin(an) < 0.1 else lower(BEAK_D)(t, an, p)
c.loft([B0 + V(0, -0.012, 0), B0 + V(0, -0.02, 0.17), B0 + V(0, -0.045, 0.32)], [0.105, 0.078, 0.045], [0.02] * 3, (0, 1, 0), 'beak', spot,
       h2=[0.085, 0.075, 0.045], a=0.08, b=0.35, rings=11, seg=16, warp=smile)

# ---- wings: grey shoulder and secondaries, long black-tipped primaries crossing over the tail ----
WROOT = lambda s: (s * 0.38, 0.98, 0.02)
WTIP = lambda s: (s * 0.22, 0.64, -0.92)
def wing(s):
    bn = 'wing.L' if s < 0 else 'wing.R'
    n = V(s * 0.96, 0.26, 0.06).normalized()
    # primaries
    for k, (y0, y1, z1, x1) in enumerate(((0.68, 0.72, -0.86, 0.2), (0.76, 0.78, -0.99, 0.13))):
        o = n * (0.012 * k)
        c.loft([V(s * 0.45, y0, -0.2) + o, V(s * 0.4, (y0 + y1) / 2 - 0.02, -0.56) + o, V(s * x1, y1, z1) + o], [0.07, 0.085, 0.045], [0.03, 0.034, 0.022], n, bn,
               lambda t, an, p: TIP if t > 0.62 else GREY_D, a=0.15, b=0.5, rings=13, seg=12)
    # secondaries: two pale-edged feathers peeking out below the shoulder
    for k, (y0, y1, z1) in enumerate(((0.66, 0.59, -0.5), (0.72, 0.655, -0.62))):
        o = n * (0.02 + 0.01 * k)
        c.loft([V(s * 0.45, y0 + 0.08, -0.06) + o, V(s * 0.47, (y0 + y1) / 2 + 0.02, -0.3) + o, V(s * 0.4, y1, z1) + o], [0.08, 0.095, 0.07], [0.026, 0.03, 0.022], n, bn,
               lambda t, an, p: GREY_L if t > 0.74 else GREY, a=0.15, b=0.42, rings=11, seg=12)
    c.loft([V(s * 0.28, 1.0, 0.15), V(s * 0.42, 0.91, 0.03), V(s * 0.485, 0.82, -0.19), V(s * 0.455, 0.765, -0.48)], [0.09, 0.17, 0.185, 0.1], [0.06, 0.06, 0.055, 0.03], n, bn, GREY,
           a=0.4, b=0.6, rings=15, seg=16)
c.mirror(wing)

# ---- legs + webbed feet ----
for s in (-1, 1):
    c.toes((s * 0.16, 0.36, 0.0), (s * 0.17, 0.08), 'leg.L' if s < 0 else 'leg.R', FEET, r=0.044, length=0.21, spread=32, toe_in=s * 10, shin=0.045, web=WEB, sole=0.004)

# ---- rig ----
# roll (degrees) that turns the lib's default local Z of the left wing bone onto A x T, where A = the folded wing
# (root -> tip) and T = (-0.65, 0.6, -0.45), the up-and-out raised direction (measured in game: Z = (0.72, 0.69, -0.12)).
# So a raise opens the wing up and out like a real bird's instead of sticking it out sideways.
WING_ROLL = 43.5
c.neck = (0.8, 1.12)       # the whole throat shares the turn, so no crease opens under the chin
c.bone('body', (0, 0.2, 0), (0, 0.95, 0), group='main')
c.bone('head', (0, 0.98, HZ), (0, 1.7, HZ), parent='body', region=lambda p: p.y > 0.8, group='main')
c.jaw((0, B0.y + 0.03, B0.z + 0.06))
for s, side in ((-1, 'L'), (1, 'R')):
    c.bone('wing.' + side, WROOT(s), WTIP(s), parent='body', roll=-WING_ROLL * s, group='none')
    c.bone('leg.' + side, (s * 0.16, 0.36, 0.0), (s * 0.17, 0.04, 0.12), parent='body', group='none')
c.bone('tail.1', (0, 0.76, -0.48), (0, 0.84, -0.92), parent='body', group='none')

c.face(center=(0, HY + 0.02, HZ), radius=0.44, mouth=0, eyeX=0.41, eyeY=0.1, eyeSize=1.36, browY=0.36, cheeks=0, sink=-0.022)
for k, p in dict(nose=(0, HY - 0.06, HZ + 0.7), eyeL=(-0.19, HY + 0.1), eyeR=(0.19, HY + 0.1), mouth=(0, HY - 0.12, HZ + 0.5),
                 tummy=(0, 0.6), handL=(-0.5, 0.72, -0.2), handR=(0.5, 0.72, -0.2),
                 footL=(-0.18, 0.05, 0.24), footR=(0.18, 0.05, 0.24)).items():
    c.anchor(k, p, 'head' if p[1] > 0.95 else 'body')
c.build()
