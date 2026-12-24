"""VOCAB.md batch 5 (clothes): word-card models, one script (ONLY=prop_word_shoe,... builds a subset).
Clothes are shown empty and puffed, as if an invisible toddler were wearing them, standing upright and facing +z.
Every garment is modelled around the SAME invisible toddler (words5.WProp, toddler space: stands on y = 0, chin ~1.62)
and carved hollow with that body, so sizes match and the neck, sleeves and hems open onto a darker inside.
  prop_word_shoe      a chunky red trainer, toe toward +x (white toe cap, sole and laces with a big bow, yellow heel tab)
  prop_word_coat      a puffy yellow hooded winter coat (blue toggles, cream fur hood rim, patch pockets)
  prop_word_jumper    a chunky green knitted jumper, arms out (white zigzag bands, ribbed cuffs/hem/collar)
  prop_word_tshirt    a sky tee in the classic T outline (yellow star sticker, white neck and sleeve trim)
  prop_word_trousers  blue denim trousers standing (orange stitching, turned-up cuffs, waistband, wood button, pockets)
  prop_word_shorts    red shorts (white side stripes, white drawstring bow)
  prop_word_dress     a pink bell dress with white polka dots, puff sleeves, white collar, purple bow (hem springs tail.1/2)
  prop_word_pyjamas   a sky pyjama suit (yellow moons and stars, white cuffs, collar and three buttons)
  prop_word_nappy     a puffy white nappy (green waistband and tabs, yellow duck sticker)
  prop_word_bib       an orange bib with a white rim, neck loop, crumb pocket and a carrot sticker
  prop_word_gloves    a pair of red mittens with white snowflakes, cream ribbed cuffs, joined by a string
  prop_word_scarf     a purple and yellow striped scarf in one loop, both ends hanging with tassels (springs)
  prop_word_zip       a strip of blue cloth with a chunky yellow zip open in a V at the top, a red pull (bone 'pull')
  prop_word_bag       a green toddler backpack (front pocket, yellow zip line, orange straps, grab loop, bear patch)
  prop_word_necklace  15 big beads in a U as if round a neck, a pink heart bead at the bottom (spring)
  prop_word_xray      an ink-blue x-ray plate on a grey stand showing a white cartoon hand skeleton, sky glow rim
Word-card variants of reused models (baked colour, the originals are untouched):
  prop_word_wellies   a pair of chunky yellow wellies seen from the side (slate treaded soles, pull tabs)
  prop_word_button    a big chunky red four-hole button standing on its edge
  prop_word_hat       a blue woolly bobble hat with a white stripe, white ribbed cuff and a big yellow bobble
"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from words5 import *   # noqa: F401,F403
from mathutils import Vector

ONLY = [s for s in os.environ.get('ONLY', '').split(',') if s]


def finish(p, h, w, outline=None, bones=True):
    if bones:
        p.bone('body', (0, p.oy, 0), (0, p.oy + h, 0))
    fit_extras(p, h, w)
    if outline:
        p.extras['outline'] = outline
    p.build()


def zrot(d):
    """game euler (deg) that turns +y to the 2D direction d=(dx, dy) in the x-y plane"""
    return (0, 0, math.degrees(math.atan2(-d[0], d[1])))


def unit(a, b):
    v = Vector(b) - Vector(a)
    return v.normalized(), v.length


# ---------------- the invisible toddler ----------------
NECK = ((0, 1.42, 0), (0, 2.3, 0), 0.17)
CHEST = ((0, 1.2, 0), (0.39, 0.34, 0.27))
TUM = ((0, 0.95, 0.02), (0.41, 0.33, 0.3))
SH = 0.33, 1.34         # shoulder joint (x, y)


def cut_torso(p, hem=None, neck=True, deep=1.22):
    """carve the neck (down to y = deep) and, if hem is given, a shallow hollow up into the hem (y = hem)"""
    if neck:
        p.cut_cap((0, deep, 0), NECK[1], NECK[2])
    if hem is not None:
        p.cut_ell((0, hem - 0.05, 0.01), (0.41, 0.3, 0.3))


def cut_arms(p, a, b, r=0.13, depth=0.3):
    """open the sleeve ends: a cutter from `depth` inside the cuff b (right arm x, y) outward along a->b"""
    for s in (-1, 1):
        A = Vector((s * a[0], a[1], 0))
        B = Vector((s * b[0], b[1], 0))
        d = (B - A).normalized()
        p.cut_cap(tuple(B - d * depth), tuple(B + d * 0.6), r)


def cut_legs(p, bottom, top=None, r=0.165, depth=0.3):
    for s in (-1, 1):
        p.cut_cap((s * 0.21, bottom + depth, 0), (s * 0.215, bottom - 0.6, 0), r)


def sleeve(p, s, a, b, r0, r1, bevel=0.06):
    a = (s * a[0], a[1], a[2] if len(a) > 2 else 0)
    b = (s * b[0], b[1], b[2] if len(b) > 2 else 0)
    d, L = unit(a, b)
    p.cyl(a, r0, L, r2=r1, rot=zrot((d.x, d.y)), bevel=bevel, seg=32)


def cuff_ring(p, s, a, b, R, r, at=1.0, scale=(1, 1)):
    a = Vector((s * a[0], a[1], 0)); b = Vector((s * b[0], b[1], 0))
    d = (b - a).normalized()
    c = a.lerp(b, at)
    p.ring(tuple(c), R, r, rot=zrot((d.x, d.y)), scale=scale, seg=36, rseg=10)


# ======================================================================= T-SHIRT
def tshirt():
    p = WProp('prop_word_tshirt', oy=0.48, base=SKY, voxel=0.013, target_faces=2300)
    prof = rounded([(0, 0.48), (0.5, 0.48), (0.53, 0.8), (0.53, 1.15), (0.49, 1.36), (0.34, 1.52), (0.22, 1.56), (0, 1.56)], 0.07, n=3)
    p.lathe(prof, scale=(1, 0.74), seg=40)
    SA, SB = (0.34, 1.38), (0.84, 1.16)
    for s in (-1, 1):
        sleeve(p, s, SA, SB, 0.24, 0.22, bevel=0.05)
    cut_torso(p, hem=0.48)
    cut_arms(p, SA, SB)
    p.paint_fn(lambda q, n: q.y < 0.57 and n.y < 0.3 and abs(q.x) < 0.6, SKY_D)    # a soft hem band
    p.inside(SKY_D)
    # white trim: neck ring and sleeve cuffs
    p.layer('trim', base=WHITE, voxel=0.011, target_faces=420)
    p.ring((0, 1.555, 0.005), 0.215, 0.05, scale=(1, 0.95), seg=32, rseg=8)
    for s in (-1, 1):
        cuff_ring(p, s, SA, SB, 0.225, 0.05, at=0.97)
    cut_torso(p)
    cut_arms(p, SA, SB)
    p.inside(WHITE_D)
    # the star
    p.layer('star', base=YELLOW, voxel=0.007, target_faces=200, quadriflow=False)
    p.sticker(star_poly(0.27, inner=0.5), (0, 1.0), thick=0.035, lift=0.01)
    p.layer('skin')
    finish(p, 1.1, 1.9)


def rib_band(p, a, b, r, n=18, amp=0.022, scale=(1, 1), seg=None, end=0.03, rings=8):
    """a knitted rib band: a short tube from a to b (radius r) with n vertical grooves, ends rounded"""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    L = (b - a).length
    up = Vector((0, 0, 1)) if abs(d.z) < 0.9 else Vector((1, 0, 0))
    e1 = d.cross(up).normalized(); e2 = d.cross(e1).normalized()
    if abs(d.y) > 0.95:     # vertical bands: keep x/z frame so `scale` means (x, z)
        e1, e2 = Vector((1, 0, 0)), Vector((0, 0, 1))
    seg = seg or n * 4
    verts, faces = [], []
    prof = []
    for k in range(rings + 1):
        t = k / rings
        y = t * L
        # rounded ends
        u = min(y, L - y)
        k_r = math.sqrt(max(0.0, 1 - max(0.0, (end - u) / end) ** 2)) if end > 0 else 1
        prof.append((y, k_r))
    for (y, kr) in prof:
        for i in range(seg):
            th = TAU * i / seg
            rr = (r + amp * (0.5 + 0.5 * math.cos(n * th))) * (0.75 + 0.25 * kr) - (1 - kr) * 0.02
            v = a + d * y + e1 * (math.cos(th) * rr * scale[0]) + e2 * (math.sin(th) * rr * scale[1])
            verts.append(tuple(v))
    R = len(prof)
    for k in range(R - 1):
        for i in range(seg):
            j = (i + 1) % seg
            faces.append((k * seg + i, k * seg + j, (k + 1) * seg + j, (k + 1) * seg + i))
    c0 = len(verts); verts.append(tuple(a))
    c1 = len(verts); verts.append(tuple(b))
    for i in range(seg):
        j = (i + 1) % seg
        faces.append((c0, j, i))
        faces.append((c1, (R - 1) * seg + i, (R - 1) * seg + j))
    p.mesh(verts, faces)


# ======================================================================= JUMPER
def jumper():
    p = WProp('prop_word_jumper', oy=0.5, base=GREEN, voxel=0.013, target_faces=2200)
    prof = rounded([(0, 0.6), (0.53, 0.6), (0.56, 0.85), (0.55, 1.15), (0.5, 1.36), (0.34, 1.52), (0.22, 1.55), (0, 1.55)], 0.07, n=3)
    p.lathe(prof, scale=(1, 0.74), seg=40)
    SA, SB = (0.34, 1.37), (1.0, 0.98)
    for s in (-1, 1):
        sleeve(p, s, SA, SB, 0.22, 0.18, bevel=0.05)
    cut_torso(p)
    cut_arms(p, SA, SB, depth=0.25)
    # two white zigzag bands across the chest (and on round the back)
    for yc in (1.2, 0.95):
        p.paint_fn(lambda q, n, yc=yc: abs(q.x) < 0.62 and abs(q.y - (yc + 0.045 * tri_wave(q.x + 0.05, 0.2))) < 0.045, WHITE)
    p.inside(GREEN_D)
    # knitted ribs: hem, cuffs, collar
    p.layer('rib', base=GREEN_D, voxel=0.008, target_faces=1000, quadriflow=False)
    rib_band(p, (0, 0.5, 0), (0, 0.66, 0), 0.535, n=44, amp=0.02, scale=(1, 0.75), end=0.04)
    rib_band(p, (0, 1.48, 0), (0, 1.6, 0), 0.24, n=22, amp=0.018, scale=(1, 0.92), end=0.03)
    for s in (-1, 1):
        A = Vector((s * SA[0], SA[1], 0)); B = Vector((s * SB[0], SB[1], 0))
        d = (B - A).normalized()
        rib_band(p, tuple(B - d * 0.13), tuple(B + d * 0.05), 0.175, n=16, amp=0.016, end=0.03)
    cut_torso(p)
    cut_arms(p, SA, SB, depth=0.25)
    p.inside(GREEN_D)
    p.layer('skin')
    finish(p, 1.12, 2.3)


# ======================================================================= COAT
def coat():
    """A puffy winter coat standing up as if worn: quilted body, fat quilted sleeves of their own, the hood up in a round
    arch of cream fur, blue toggles down the front, two patch pockets."""
    p = WProp('prop_word_coat', oy=0.285, base=YELLOW, voxel=0.014, target_faces=2000)
    R = lambda y: 0.56 - 0.17 * max(0.0, (y - 0.95) / 0.65) ** 1.7
    prof = [(0, 0.3), (0.5, 0.3)]
    for k in range(49):                                       # quilt bands: the profile bulges once per band
        y = 0.33 + 1.24 * k / 48
        prof.append((R(y) + 0.035 * abs(math.sin((y - 0.33) / 0.248 * math.pi)) ** 0.7, y))
    p.lathe(prof + [(0, 1.6)], scale=(1, 0.76), seg=48)
    p.paint_fn(lambda q, n: n.z > 0.1 and abs(q.x) < 0.05, YELLOW_D)          # the front placket
    p.cut_ell((0, 0.27, 0.0), (0.45, 0.16, 0.33))
    p.inside(YELLOW_D)
    # sleeves: their own layer, hanging out at the sides, three quilt bulges and a ribbed cuff
    SA, SB = Vector((0.4, 1.36, 0)), Vector((0.88, 0.76, 0.04))
    p.layer('sleeves', base=YELLOW, voxel=0.014, target_faces=1300)
    for s in (-1, 1):
        a, b = Vector((s * SA.x, SA.y, 0)), Vector((s * SB.x, SB.y, SB.z))
        d = (b - a).normalized()
        ang = math.degrees(math.atan2(-d.x, d.y))
        for t, r in ((0.02, 0.215), (0.34, 0.225), (0.66, 0.215), (0.93, 0.2)):
            p.blob(tuple(a.lerp(b, t)), (r, 0.16, r * 0.95), rot=(0, 0, ang), group='sl%d' % s)
        p.cut_cap(tuple(b + d * 0.02), tuple(b + d * 0.6), 0.13)
    p.inside(YELLOW_D)
    p.layer('cuffs', base=YELLOW_D, voxel=0.011, target_faces=500)
    for s in (-1, 1):
        cuff_ring(p, s, (SA.x, SA.y), (SB.x, SB.y), 0.155, 0.05, at=1.06)
    p.ring((0, 0.33, 0), 0.535, 0.05, scale=(1, 0.76), seg=48, rseg=10)
    # the hood, up: a round shell open at the front with a fat fur rim
    p.layer('hood', base=YELLOW, voxel=0.015, target_faces=1300)
    HC = 1.86
    p.blob((0, HC, -0.06), (0.47, 0.45, 0.42), group='hood')
    p.blob((0, HC - 0.3, -0.05), (0.4, 0.18, 0.33), group='hood')
    p.cut_ell((0, HC - 0.02, 0.2), (0.34, 0.35, 0.5))
    p.inside(YELLOW_D, eps=0.03)
    p.layer('fur', base=WHITE, voxel=0.014, target_faces=1100)
    for k in range(22):
        a = TAU * k / 22
        r = 0.115 if k % 2 else 0.1
        p.blob((0.375 * math.sin(a), HC - 0.02 + 0.385 * math.cos(a), 0.2 - 0.05 * math.cos(a)), (r, r, r), group='fur')
    p.layer('toggles', base=BLUE, voxel=0.009, target_faces=800)
    for k, y in enumerate((1.26, 1.01, 0.76, 0.51)):
        p.blob((0, y, 0.76 * (R(y) + 0.03) + 0.025), (0.085, 0.085, 0.05), group='t%d' % k)
    p.layer('pockets', base=YELLOW, voxel=0.009, target_faces=800, quadriflow=False)
    pk = rounded([(-0.155, -0.15), (0.155, -0.15), (0.155, 0.15), (-0.155, 0.15)], 0.07, n=3, closed=True)
    for s in (-1, 1):
        p.sticker(pk, (s * 0.31, 0.62), thick=0.06, lift=0.028, step=0.03)
    p.paint_fn(lambda q, n: q.y > 0.7, YELLOW_D)
    p.layer('skin')
    finish(p, 2.05, 1.95)


# ======================================================================= TROUSERS / SHORTS
def legs(p, bottom, waist, crotch, lx=0.25, r0=0.25, r1=0.23, seat=(0.5, 0.36)):
    """one smooth pair of legs hanging from an oval seat: (toddler space) bottom hem, crotch and waist heights"""
    sx, sz = seat
    p.lathe(rounded([(0, crotch + 0.02), (sx * 0.7, crotch + 0.02), (sx, crotch + 0.2), (sx - 0.03, waist), (0, waist)], 0.12, n=5), scale=(1, sz / sx), seg=48)
    for s in (-1, 1):
        p.cyl((s * lx, bottom, 0), r1, crotch + 0.16 - bottom, r2=r0, bevel=0.05, scale=(1, 0.98), seg=36)


def trousers():
    p = WProp('prop_word_trousers', oy=0.0, base=BLUE, voxel=0.014, target_faces=1900)
    W, C = 1.42, 0.86
    legs(p, 0.05, W, C, lx=0.265, r0=0.235, r1=0.215)
    p.cut_ell((0, W + 0.08, 0.0), (0.41, 0.24, 0.28))          # waist opening
    p.inside(BLUE_D)
    # waistband, belt loops, fly, pocket lines and orange stitching
    p.layer('band', base=BLUE_D, voxel=0.011, target_faces=900)
    p.lathe(rounded([(0.42, W - 0.07), (0.51, W - 0.07), (0.51, W + 0.08), (0.42, W + 0.08)], 0.035, n=3), scale=(1, 0.75), seg=52, closed=True)
    for s in (-1, 1):
        x = s * 0.3
        p.box((x, W + 0.0, 0.383 * math.sqrt(1 - (x / 0.52) ** 2) + 0.02), (0.04, 0.105, 0.03), bevel=0.025)
    p.layer('lines', base=ORANGE, voxel=0.0065, target_faces=1300, quadriflow=False)
    for s in (-1, 1):
        dash_line(p, arc(s * 0.5, W - 0.06, 0.27, 180 if s > 0 else 0, 272 if s > 0 else -92, n=14), w=0.03, dash=0.075, gap=0.04, thick=0.024, lift=0.008)
    dash_line(p, rounded([(0.09, W - 0.1), (0.09, W - 0.32), (0.05, W - 0.41), (0.0, W - 0.43)], 0.06, n=3), w=0.03, dash=0.075, gap=0.04, thick=0.024, lift=0.008)
    p.layer('fly', base=BLUE_D, voxel=0.0065, target_faces=300, quadriflow=False)
    dash_line(p, [(0.0, W - 0.08), (0.0, C + 0.12)], w=0.022, dash=0.12, gap=-0.02, thick=0.02, lift=0.005)
    p.layer('button', base=YELLOW, voxel=0.008, target_faces=260)
    p.blob((0, W, 0.4), (0.075, 0.075, 0.04), group='b')
    # turned-up cuffs showing the paler inside of the denim
    p.layer('cuffs', base=BLUE_L, voxel=0.012, target_faces=900)
    for s in (-1, 1):
        p.lathe(rounded([(0.18, 0.0), (0.25, 0.0), (0.255, 0.2), (0.18, 0.2)], 0.04, n=3), pos=(s * 0.265, 0, 0), seg=44, closed=True)
        p.cut_cap((s * 0.265, 0.0, 0), (s * 0.265, -0.5, 0), 0.16)
    p.inside(BLUE_D)
    p.layer('skin')
    finish(p, W + 0.08, 1.05)


def shorts():
    p = WProp('prop_word_shorts', oy=0.325, base=RED, voxel=0.013, target_faces=1700)
    W, C = 1.12, 0.7
    legs(p, 0.32, W, C, lx=0.315, r0=0.255, r1=0.295, seat=(0.53, 0.38))
    p.cut_ell((0, W + 0.08, 0.0), (0.43, 0.24, 0.3))
    for s in (-1, 1):
        p.cut_cap((s * 0.315, 0.42, 0), (s * 0.315, -0.4, 0), 0.21)
    p.paint_fn(lambda q, n: abs(q.x) > 0.42 and abs(q.z) < 0.075 and q.y < 1.05, WHITE)      # side stripes
    p.paint_fn(lambda q, n: q.y < 0.4, WHITE)                                               # white hems
    p.inside(RED_D)
    p.layer('band', base=RED_D, voxel=0.009, target_faces=1100, quadriflow=False)
    rib_band(p, (0, W - 0.08, 0), (0, W + 0.09, 0), 0.525, n=34, amp=0.016, scale=(1, 0.745), end=0.035)
    p.cut_ell((0, W + 0.08, 0.0), (0.43, 0.24, 0.3))
    p.inside(RED_D)
    bow(p, (0, W - 0.02, 0.43), WHITE, size=0.8, tails=0.22)
    p.layer('skin')
    finish(p, 0.91, 1.22)


def bow(p, at, colour, size=1.0, tails=0.2, name='bow', knot=None, faces=900):
    """a proper ribbon bow facing the camera: two fat drop-shaped loops with a dark hollow, a knot, two tails"""
    C = Vector(at)
    k = size
    p.layer(name, base=colour, voxel=0.009, target_faces=faces)
    for s in (-1, 1):
        for t in range(7):
            u = t / 6
            p.blob(tuple(C + Vector((s * (0.05 + 0.19 * u) * k, (0.03 + 0.035 * u) * k, 0.0))), (0.06 * k, (0.035 + 0.085 * math.sin(math.pi * (0.25 + 0.55 * u))) * k, 0.05 * k), rot=(0, 0, s * 12), group='loop%d' % s)
        if tails:
            p.curve([tuple(C + Vector((s * 0.02 * k, -0.02 * k, 0.01))), tuple(C + Vector((s * 0.09 * k, -tails * 0.55, 0.02))), tuple(C + Vector((s * 0.13 * k, -tails, 0.015)))], [0.036 * k, 0.045 * k, 0.05 * k], group='tl%d' % s, per=6, flat=0.8)
        p.paint('hol%d' % s, tuple(C + Vector((s * 0.17 * k, 0.055 * k, 0.05 * k))), (0.055 * k, 0.035 * k, 0.04 * k), shade(colour))
    p.blob(tuple(C + Vector((0, 0.01 * k, 0.03 * k))), (0.062 * k, 0.062 * k, 0.05 * k), group='knot')


def shade(c):
    return {WHITE: 0xcfc8bf, PURPLE: PURPLE_D}.get(c, INK)


# ======================================================================= DRESS
def dress():
    """A party dress as if worn: a fitted bodice, a big smooth bell skirt with soft folds, puff sleeves, a round white
    collar, white dots and a purple bow at the waist. The hem springs (tail.1, tail.2)."""
    p = WProp('prop_word_dress', oy=0.04, base=PINK, voxel=0.015, target_faces=2600)
    WY = 0.94
    SEG, NY = 72, 26
    verts, faces = [], []
    for k in range(NY + 1):
        t = k / NY
        y = WY + 0.04 - (WY + 0.0) * t
        r0 = 0.36 + 0.44 * math.sin(t * math.pi / 2) ** 1.15
        for i in range(SEG):
            th = TAU * i / SEG
            r = r0 * (1 + 0.05 * t ** 1.4 * math.cos(9 * th))
            verts.append((r * math.sin(th), y, r * math.cos(th) * 0.88))
    for k in range(NY):
        for i in range(SEG):
            j = (i + 1) % SEG
            faces.append((k * SEG + i, k * SEG + j, (k + 1) * SEG + j, (k + 1) * SEG + i))
    faces.append(tuple(range(SEG))); faces.append(tuple(NY * SEG + i for i in range(SEG)))
    p.mesh(verts, faces)
    p.lathe(rounded([(0, WY - 0.04), (0.37, WY - 0.04), (0.42, 1.2), (0.38, 1.4), (0.24, 1.52), (0, 1.54)], 0.08, n=4), scale=(1, 0.8), seg=44)
    p.cut_cone((0, -0.3, 0), (0, 0.62, 0), 0.78, 0.4)
    p.cut_cap((0, 1.32, 0), (0, 2.3, 0), 0.165)
    p.inside(PINK_D)
    p.layer('puffs', base=PINK, voxel=0.013, target_faces=900)
    for s in (-1, 1):
        p.blob((s * 0.46, 1.36, 0), (0.22, 0.185, 0.21), rot=(0, 0, s * 28), group='puff%d' % s)
        p.blob((s * 0.6, 1.23, 0), (0.15, 0.06, 0.15), rot=(0, 0, s * 38), group='band%d' % s)
        p.cut_cap((s * 0.6, 1.23, 0), (s * 1.0, 0.75, 0), 0.105)
    p.paint_group(['band-1', 'band1'], WHITE)
    p.inside(PINK_D)
    # white polka dots in staggered rows round the skirt, a few on the bodice
    p.layer('dots', base=WHITE, voxel=0.0065, target_faces=1700, quadriflow=False)
    for yr, n, odd in ((0.26, 16, 0), (0.48, 14, 1), (0.69, 12, 0)):
        for i in range(n):
            p.sticker(circle_poly(0.05, n=12), (0, yr), thick=0.024, lift=0.008, step=0.03, ang=360 * (i + 0.5 * odd) / n)
    for x, y in ((-0.17, 1.12), (0.17, 1.12)):
        p.sticker(circle_poly(0.045, n=12), (x, y), thick=0.024, lift=0.008, step=0.03)
    # a round Peter Pan collar: two petals meeting at the front
    p.layer('collar', base=WHITE, voxel=0.009, target_faces=700, quadriflow=False)
    for s in (-1, 1):
        for k in range(12):
            a = math.radians(8 + 150 * k / 11)
            p.blob((s * 0.205 * math.sin(a), 1.525 - 0.05 * math.cos(a), 0.2 * math.cos(a)), (0.085, 0.045, 0.085), group='c%d' % s)
    p.layer('sash', base=PURPLE, voxel=0.011, target_faces=600)
    p.ring((0, WY + 0.02, 0.0), 0.37, 0.055, scale=(1, 0.86), seg=44, rseg=10)
    bow(p, (0, WY + 0.03, 0.385), PURPLE, size=1.15, tails=0.3)
    p.layer('skin')
    p.bone('body', (0, 0.4, 0), (0, 1.5, 0))
    p.bone('tail.1', (0, WY - 0.1, 0), (0, 0.45, 0), parent='body', region=lambda q: q.y < 0.72 and p._cur in ('skin', 'dots'))
    p.bone('tail.2', (0, 0.45, 0), (0, 0.0, 0), parent='tail.1', region=lambda q: q.y < 0.4 and p._cur in ('skin', 'dots'))
    finish(p, 1.56, 1.66, bones=False)


# ======================================================================= PYJAMAS
def pyjamas():
    p = WProp('prop_word_pyjamas', oy=0.0, base=SKY, voxel=0.014, target_faces=1300)
    # trousers (skin) under a top (layer 'top')
    p.blob((0, 0.78, 0), (0.46, 0.22, 0.33), group='seat')
    for s in (-1, 1):
        p.capsule((s * 0.22, 0.72, 0.0), (s * 0.25, 0.22, 0.01), 0.21, r2=0.2, group='leg%d' % s)
        p.cyl((s * 0.25, 0.0, 0.01), 0.2, 0.25, bevel=0.05, seg=32)
    p.layer('top', base=SKY, voxel=0.014, target_faces=1300)
    p.lathe(rounded([(0, 0.6), (0.52, 0.6), (0.54, 0.85), (0.53, 1.15), (0.48, 1.36), (0.33, 1.52), (0.21, 1.55), (0, 1.55)], 0.07, n=3), scale=(1, 0.76), seg=40)
    SA, SB = (0.34, 1.37), (0.82, 0.78)
    for s in (-1, 1):
        sleeve(p, s, SA, SB, 0.21, 0.18, bevel=0.05)
    cut_torso(p)
    cut_arms(p, SA, SB, depth=0.25)
    p.paint_fn(lambda q, n: n.z > 0.2 and abs(q.x) < 0.02 and q.y < 1.45, SKY_D)
    p.inside(SKY_D)
    # yellow moons and stars
    p.layer('prints', base=YELLOW, voxel=0.007, target_faces=900, quadriflow=False)
    p.sticker(moon_poly(0.13, rot=-30), (-0.26, 1.12), onto='top', thick=0.03)
    p.sticker(star_poly(0.1, inner=0.5), (0.27, 1.2), onto='top', thick=0.03)
    p.sticker(star_poly(0.08, inner=0.5), (-0.2, 0.78), onto='top', thick=0.03)
    p.sticker(moon_poly(0.11, rot=150), (0.27, 0.8), onto='top', thick=0.03)
    p.sticker(star_poly(0.08, inner=0.5), (-0.28, 0.3), onto='skin', thick=0.03)
    p.sticker(moon_poly(0.1, rot=-30), (0.27, 0.42), onto='skin', thick=0.03)
    # white cuffs, collar and three buttons
    p.layer('cuffs', base=WHITE, voxel=0.01, target_faces=700)
    for s in (-1, 1):
        cuff_ring(p, s, SA, SB, 0.185, 0.05, at=0.98)
        p.ring((s * 0.25, 0.06, 0.01), 0.205, 0.05, seg=32, rseg=8)
    cut_arms(p, SA, SB, depth=0.25)
    p.inside(WHITE_D)
    p.layer('collar', base=WHITE, voxel=0.008, target_faces=500, quadriflow=False)
    for s in (-1, 1):
        flap = [(0, 0), (s * 0.2, 0.05), (s * 0.22, -0.02), (s * 0.08, -0.17)]
        p.sticker(rounded(flap, 0.03, n=2, closed=True), (s * 0.005, 1.5), onto='top', thick=0.04, lift=0.02, step=0.02)
    p.layer('buttons', base=WHITE, voxel=0.007, target_faces=300)
    for k, y in enumerate((1.22, 1.0, 0.78)):
        zf = 0.76 * 0.535 + 0.02
        p.blob((0, y, zf), (0.05, 0.05, 0.03), group='b%d' % k)
    p.layer('skin')
    finish(p, 1.57, 1.75)


# ======================================================================= NAPPY
def nappy():
    p = WProp('prop_word_nappy', oy=0.0, base=WHITE, voxel=0.014, target_faces=2000)
    # a plump nappy as if worn: wide padded hips, a round bottom, leg holes with a gathered edge
    p.blob((0, 0.66, 0), (0.6, 0.2, 0.45), group='n')
    p.blob((0, 0.44, 0.01), (0.56, 0.3, 0.46), group='n')
    p.blob((0, 0.2, 0.02), (0.3, 0.2, 0.38), group='n')
    p.cut_ell((0, 0.9, 0.0), (0.47, 0.24, 0.33))
    for s in (-1, 1):
        p.cut_ell((s * 0.52, 0.14, 0.02), (0.29, 0.23, 0.3), rot=(0, 0, s * 38))
    p.inside(WHITE_D)
    p.layer('band', base=GREEN, voxel=0.012, target_faces=900)
    p.lathe(rounded([(0.5, 0.66), (0.615, 0.66), (0.605, 0.84), (0.5, 0.84)], 0.045, n=3), scale=(1, 0.755), seg=52, closed=True)
    p.layer('tabs', base=GREEN_L, voxel=0.0085, target_faces=500, quadriflow=False)
    tab = rounded([(-0.13, -0.085), (0.13, -0.085), (0.13, 0.085), (-0.13, 0.085)], 0.06, n=3, closed=True)
    for s in (-1, 1):
        p.sticker(tab, (s * 0.31, 0.75), onto='band', thick=0.05, lift=0.02, step=0.025)
    # a yellow duck on the front
    p.layer('duck', base=YELLOW, voxel=0.0075, target_faces=700, quadriflow=False)
    duck = [(-0.19, 0.06), (-0.12, 0.0), (-0.02, 0.0), (0.0, 0.05), (-0.01, 0.12), (0.04, 0.19), (0.12, 0.19), (0.17, 0.12), (0.15, 0.04), (0.14, -0.05), (0.06, -0.13), (-0.08, -0.13), (-0.16, -0.07)]
    p.sticker(rounded(duck, 0.04, n=3, closed=True), (0.0, 0.38), thick=0.04, lift=0.016, step=0.025)
    p.layer('beak', base=ORANGE, voxel=0.0075, target_faces=240)
    p.blob((0.185, 0.49, 0.465), (0.06, 0.03, 0.035), group='bk')
    p.layer('eye', base=INK, voxel=0.006, target_faces=120)
    p.blob((0.095, 0.515, 0.493), (0.022, 0.024, 0.014), group='e')
    p.layer('skin')
    finish(p, 0.86, 1.24)


# ======================================================================= BIB
def bib():
    """A baby's bib in its classic outline: a round-cornered bib with a neck ring on top that snaps shut, white piping all
    round, a crumb pocket along the bottom and a big carrot in the middle."""
    p = WProp('prop_word_bib', oy=-0.05, base=ORANGE, voxel=0.013, target_faces=1700)
    NC, RO, RI, TY = 1.27, 0.4, 0.25, 1.02                       # neck ring centre, outer / inner radius; top edge
    x0 = math.sqrt(RO ** 2 - (NC - TY) ** 2)
    body = arc(0.62 - 0.3, TY - 0.3 + 0.02, 0.3, 90, 0, n=8) + arc(0.62 - 0.42, 0.42, 0.42, 0, -90, n=10) + arc(-0.2, 0.42, 0.42, -90, -180, n=10) + arc(-0.32, TY - 0.28, 0.3, 180, 90, n=8)
    a0 = math.degrees(math.atan2(TY - NC, -x0)) % 360
    out = [(x0 + 0.02, TY + 0.02)] + body + [(-x0 - 0.02, TY + 0.02)] + arc(0, NC, RO, a0, a0 - 360 + 2 * (270 - a0) + 0.0, n=36)[1:-1]
    p.prism(body, -0.07, 0.07, bevel=0.05)
    p.lathe(rounded([(RI, -0.06), (RO, -0.06), (RO, 0.06), (RI, 0.06)], 0.04, n=3), pos=(0, NC, 0), rot=(90, 0, 0), closed=True, seg=52)
    p.layer('piping', base=WHITE, voxel=0.011, target_faces=1200)
    p.tube([(x, y, 0.0) for x, y in resample(out, 0.06)], 0.05, closed=True, rseg=10)
    p.ring((0, NC, 0.0), RI, 0.042, rot=(90, 0, 0), seg=44, rseg=10)
    p.layer('snap', base=YELLOW, voxel=0.008, target_faces=240)
    p.blob((0.2, NC + 0.255, 0.07), (0.07, 0.07, 0.045), group='sn')
    # the crumb pocket: a fat scooped lip across the bottom
    p.layer('pocket', base=ORANGE_L, voxel=0.013, target_faces=900)
    p.blob((0, 0.2, 0.12), (0.57, 0.23, 0.2), group='pk')
    p.cut_ell((0, 0.46, 0.1), (0.5, 0.2, 0.17))
    p.cut_ell((0, 0.3, -0.5), (0.9, 0.7, 0.5))
    p.inside(ORANGE_D)
    # the carrot
    p.layer('badge', base=WHITE, voxel=0.011, target_faces=700)
    p.lathe(rounded([(0, -0.03), (0.3, -0.03), (0.3, 0.03), (0, 0.03)], 0.025, n=3), pos=(0, 0.72, 0.085), rot=(90, 0, 0), seg=48)
    p.layer('carrot', base=0xff7d1f, voxel=0.0075, target_faces=700)
    d = Vector((0.42, 0.9, 0)).normalized()
    cp = lambda t, o=0.0: tuple(Vector((-0.02, 0.69, 0.115)) + d * t + Vector((d.y, -d.x, 0)) * o)
    p.curve([cp(0.05), cp(-0.08), cp(-0.25)], [0.105, 0.085, 0.025], group='c', per=9, flat=0.6)
    for ang in (-32, 0, 32):
        e = Vector((d.x * math.cos(math.radians(ang)) - d.y * math.sin(math.radians(ang)), d.x * math.sin(math.radians(ang)) + d.y * math.cos(math.radians(ang)), 0))
        b = Vector(cp(0.11))
        p.curve([tuple(b), tuple(b + e * 0.08), tuple(b + e * 0.16)], [0.026, 0.05, 0.026], group='l', per=5, flat=0.6)
    p.paint_group('l', GREEN)
    p.layer('skin')
    finish(p, 1.75, 1.36)


# ======================================================================= GLOVES
def gloves():
    p = WProp('prop_word_gloves', oy=0.0, base=RED, voxel=0.014, target_faces=2200)
    X0, TL = 0.47, 7                                             # the pair leans apart a little, thumbs out
    M = lambda s, x, y, z=0.0: (s * (X0 + x * math.cos(math.radians(TL)) + y * math.sin(math.radians(TL))), y * math.cos(math.radians(TL)) - x * math.sin(math.radians(TL)), z)
    for s in (-1, 1):
        g, r = 'm%d' % s, (0, 0, -s * TL)
        p.blob(M(s, 0, 0.72), (0.31, 0.36, 0.19), rot=r, group=g)
        p.blob(M(s, -0.01, 1.0), (0.275, 0.24, 0.175), rot=r, group=g)
        p.blob(M(s, 0, 0.42), (0.27, 0.16, 0.17), rot=r, group=g)
        p.curve([M(s, 0.18, 0.52), M(s, 0.36, 0.66), M(s, 0.43, 0.86)], [0.115, 0.115, 0.105], group='t%d' % s, per=6)
    # a real six-armed snowflake on each
    p.layer('flakes', base=WHITE, voxel=0.0075, target_faces=1300, quadriflow=False)
    for s in (-1, 1):
        c = M(s, 0, 0.78)
        for k in range(3):
            p.sticker(bar_poly(0.4, 0.055, math.pi * k / 3 + math.pi / 6, n=2), (c[0], c[1]), thick=0.034, lift=0.012, step=0.025)
        for k in range(6):
            a = math.pi * k / 3 + math.pi / 6
            p.sticker(circle_poly(0.046, n=12), (c[0] + 0.2 * math.cos(a), c[1] + 0.2 * math.sin(a)), thick=0.036, lift=0.012, step=0.025)
    p.layer('cuffs', base=CREAM, voxel=0.0095, target_faces=1500, quadriflow=False)
    for s in (-1, 1):
        rib_band(p, M(s, 0, 0.02), M(s, 0, 0.33), 0.25, n=16, amp=0.022, scale=(1, 0.72), end=0.045)
    p.layer('string', base=CREAM_D, voxel=0.011, target_faces=500)
    st = [M(-1, 0.0, 0.08, 0.17), (-0.36, 0.06, 0.32), (-0.14, 0.05, 0.42), (0.14, 0.05, 0.42), (0.36, 0.06, 0.32), M(1, 0.0, 0.08, 0.17)]
    p.curve(st, [0.042] * 6, group='st', per=9)
    p.layer('skin')
    finish(p, 1.24, 1.95)


# ======================================================================= SCARF
def scarf():
    """A thick striped scarf as if tied round a neck: one fat wrap, tilted so the whole loop shows, a knot, and two flat
    ends with tassels, one long and one short, hanging clear of each other. Ends spring (tail.L.1/2, tail.R.1/2)."""
    p = WProp('prop_word_scarf', oy=0.089, base=PURPLE, voxel=0.015, target_faces=1900)
    YL, RX, RZ, TL = 1.5, 0.45, 0.36, 0.24
    loop = [Vector((RX * math.sin(TAU * k / 40), YL - TL * math.cos(TAU * k / 40), RZ * math.cos(TAU * k / 40))) for k in range(40)]
    for k, q in enumerate(loop):
        p.blob(tuple(q), (0.17, 0.165, 0.16), group='loop')
    p.paint_fn(lambda q, n: (math.atan2(q.x, q.z) / TAU * 12 + 0.25) % 2 < 1, YELLOW)
    ends = {-1: [(-0.08, 1.24, 0.4), (-0.22, 0.95, 0.5), (-0.3, 0.6, 0.49), (-0.34, 0.36, 0.47)],
            1: [(0.08, 1.24, 0.42), (0.21, 1.0, 0.5), (0.27, 0.78, 0.49), (0.3, 0.62, 0.48)]}
    def spine(pts, n=22):
        P = [Vector(q) for q in rounded(pts, 0.14, n=4)]
        cum = [0.0]
        for a, b in zip(P, P[1:]):
            cum.append(cum[-1] + (b - a).length)
        out = []
        for i in range(n + 1):
            u = cum[-1] * i / n
            k = max(j for j in range(len(P) - 1) if cum[j] <= u + 1e-9)
            out.append((P[k].lerp(P[k + 1], (u - cum[k]) / max(1e-9, cum[k + 1] - cum[k])), (P[k + 1] - P[k]).normalized(), u))
        return out
    p.layer('ends', base=PURPLE, voxel=0.013, target_faces=1500)
    for s, pts in ends.items():
        SP = spine(pts)
        for q, d, u in SP:
            p.blob(tuple(q), (0.19, 0.06, 0.075), rot=(0, 0, math.degrees(math.atan2(d.x, -d.y))), group='e%d' % s)
        def stripe(q, n, SP=SP, s=s):
            if q.x * s < 0:
                return False
            c, d, u = min(SP, key=lambda v: (v[0].x - q.x) ** 2 + (v[0].y - q.y) ** 2)
            return ((u + (Vector((q.x, q.y, 0)) - Vector((c.x, c.y, 0))).dot(Vector((d.x, d.y, 0)))) / 0.17 + 0.5) % 2 < 1
        p.paint_fn(stripe, YELLOW)
    p.layer('knot', base=PURPLE_D, voxel=0.013, target_faces=600)
    p.blob((0, YL - TL - 0.03, 0.42), (0.17, 0.165, 0.15), group='knot')
    p.layer('fringe', base=YELLOW, voxel=0.0105, target_faces=1100)
    for s, pts in ends.items():
        b = Vector(pts[-1]); d = (b - Vector(pts[-2])).normalized()
        nx = Vector((-d.y, d.x, 0))
        for k in range(4):
            q = b + nx * (-0.135 + 0.09 * k)
            p.curve([tuple(q - d * 0.02), tuple(q + d * 0.12), tuple(q + d * 0.23 + nx * 0.02 * (k - 1.5))], [0.04, 0.046, 0.04], group='f%d%d' % (s, k), per=5)
    p.layer('skin')
    hang = lambda q, s: p._cur in ('ends', 'fringe') and q.x * s > 0.0
    p.bone('body', (0, 0.089, 0), (0, YL, 0), region=lambda q: p._cur in ('skin', 'knot') or q.y > 1.1)
    for s, nm in ((-1, 'L'), (1, 'R')):
        pts = ends[s]
        mid, bot = pts[2], (pts[-1][0], pts[-1][1] - 0.22, pts[-1][2])
        p.bone('tail.%s.1' % nm, (pts[0][0], 1.2, pts[0][2]), mid, parent='body', region=lambda q, s=s: hang(q, s) and q.y < 1.18)
        p.bone('tail.%s.2' % nm, mid, bot, parent='tail.%s.1' % nm, region=lambda q, s=s, my=mid[1]: hang(q, s) and q.y < my + 0.05)
    finish(p, 1.8, 1.25, bones=False)


# ======================================================================= ZIP
def zip_():
    """Two strips of blue cloth joined by a big yellow zip: closed at the bottom, open in a V at the top, a chunky red
    slider with a long pull. Bones: pull (slides up), flap.L / flap.R (the two halves of the V)."""
    p = WProp('prop_word_zip', oy=0.0, base=BLUE, voxel=0.013, target_faces=1500)
    W, H, YV, A = 0.62, 1.9, 0.98, 15.0                          # half width, height, where the V starts, its angle
    ca, sa = math.cos(math.radians(A)), math.sin(math.radians(A))
    def fold(s, x, y):                                           # (x from the zip line, y) -> bent outward above the V
        if y <= YV:
            return (s * x, y)
        d = y - YV
        return (s * (x * ca + d * sa), YV + d * ca - x * sa)
    for s in (-1, 1):
        ys = [0.0, 0.25, 0.5, 0.75, YV - 0.02, YV + 0.1, YV + 0.3, YV + 0.55, H - 0.1]
        poly = [fold(s, 0.005, y) for y in ys] + [fold(s, W, y) for y in reversed(ys)]
        poly = rounded(poly if s > 0 else poly[::-1], 0.1, n=3, closed=True)
        p.prism(poly, -0.075, 0.075, bevel=0.05)
    tape = lambda q, w0, w1: any(w0 < (abs(q.x) if q.y <= YV else (abs(q.x) * ca - (q.y - YV) * sa)) < w1 for _ in (0,))
    p.paint_fn(lambda q, n: tape(q, -0.1, 0.2), BLUE_D)           # the darker tape each side of the teeth
    p.layer('stitch', base=WHITE, voxel=0.0065, target_faces=1000, quadriflow=False)
    for s in (-1, 1):
        dash_line(p, [fold(s, 0.5, y) for y in (0.1, 0.4, 0.7, YV, YV + 0.25, YV + 0.5, H - 0.22)], w=0.03, dash=0.09, gap=0.06, thick=0.022, lift=0.008)
    # teeth: clean chunky blocks, meshing below the slider, one row on each edge of the V above it
    p.layer('teeth', base=YELLOW, remesh=False)
    k, y = 0, 0.08
    while y < YV - 0.08:
        s = 1 if k % 2 else -1
        p.box((s * 0.035, y, 0.045), (0.105, 0.04, 0.085), bevel=0.02)
        y += 0.094; k += 1
    for s in (-1, 1):
        for j in range(8):
            x, yy = fold(s, 0.045, YV + 0.16 + j * 0.094)
            p.box((x, yy, 0.045), (0.095, 0.034, 0.085), rot=(0, 0, -s * A), bevel=0.02)
    p.layer('pull', base=RED, voxel=0.011, target_faces=1400)
    p.prism(rounded([(-0.13, YV - 0.16), (0.13, YV - 0.16), (0.21, YV + 0.16), (-0.21, YV + 0.16)], 0.07, n=3, closed=True), -0.12, 0.16, bevel=0.05)
    p.prism(rounded([(-0.075, YV - 0.02), (0.075, YV - 0.02), (0.135, YV - 0.56), (-0.135, YV - 0.56)], 0.07, n=3, closed=True), 0.15, 0.25, bevel=0.035)
    p.blob((0, YV + 0.02, 0.19), (0.1, 0.07, 0.09), group='lnk')
    p.paint_fn(lambda q, n: (q.x / 0.058) ** 2 + ((q.y - YV + 0.42) / 0.075) ** 2 < 1 and q.z > 0.2, RED_D)
    p.paint_fn(lambda q, n: q.z > 0.13 and abs(q.x) < 0.14 and abs(q.y - YV - 0.1) < 0.022, RED_L)
    p.layer('skin')
    p.bone('body', (0, 0, 0), (0, YV, 0))
    p.bone('pull', (0, YV - 0.4, 0.1), (0, YV + 0.2, 0.1), parent='body', region=lambda q: p._cur == 'pull')
    for s, nm in ((-1, 'L'), (1, 'R')):
        p.bone('flap.' + nm, (0, YV, 0), (s * 0.4, H, 0), parent='body', region=lambda q, s=s: p._cur != 'pull' and q.y > YV + 0.04 and q.x * s > -0.02)
    p.rigid['pull'] = 'pull'
    finish(p, H, 1.68, bones=False)


# ======================================================================= BAG
def bag():
    """A toddler's backpack: a plump green body with a curved zipped flap, a round front pocket with a bear face, two
    padded orange straps bowing out at the sides, a grab loop."""
    p = WProp('prop_word_bag', oy=0.02, base=GREEN, voxel=0.015, target_faces=2000)
    body = rounded([(-0.58, 0.02), (0.58, 0.02), (0.56, 1.0), (0.4, 1.46), (-0.4, 1.46), (-0.56, 1.0)], 0.3, n=6, closed=True)
    p.prism(body, -0.3, 0.26, bevel=0.17)
    p.blob((0, 0.72, 0.03), (0.54, 0.66, 0.34), group='puff')
    p.layer('zip', base=YELLOW, voxel=0.01, target_faces=900)          # a fat yellow zip arching over the front
    zp = [(-0.47, 0.72), (-0.45, 1.0), (-0.3, 1.24), (0, 1.33), (0.3, 1.24), (0.45, 1.0), (0.47, 0.72)]
    dash_line(p, rounded(zp, 0.2, n=5), w=0.06, dash=0.12, gap=-0.02, thick=0.05, lift=0.012)
    p.layer('tag', base=RED, voxel=0.009, target_faces=260)
    p.curve([(0.47, 0.76, 0.24), (0.49, 0.64, 0.28), (0.49, 0.56, 0.28)], [0.036, 0.045, 0.052], group='tg', per=5)
    p.layer('pocket', base=GREEN_L, voxel=0.013, target_faces=1100)
    p.box((0, 0.42, 0.33), (0.42, 0.3, 0.14), bevel=0.13)
    p.blob((0, 0.42, 0.36), (0.38, 0.27, 0.14), group='pt')
    # the bear on the pocket
    p.layer('bear', base=BROWN, voxel=0.0085, target_faces=900)
    for s in (-1, 1):
        p.blob((s * 0.15, 0.59, 0.49), (0.075, 0.075, 0.035), group='er%d' % s)
    p.blob((0, 0.43, 0.5), (0.21, 0.185, 0.05), group='fc')
    p.blob((0, 0.375, 0.535), (0.1, 0.075, 0.04), group='mz')
    p.paint_group('mz', TAN)
    p.mirror(lambda s: p.paint('ein%d' % s, (s * 0.15, 0.59, 0.53), (0.04, 0.04, 0.03), TAN))
    p.layer('bearface', base=INK, voxel=0.006, target_faces=360)
    for s in (-1, 1):
        p.blob((s * 0.085, 0.475, 0.545), (0.025, 0.03, 0.016), group='e%d' % s)
    p.blob((0, 0.4, 0.573), (0.036, 0.026, 0.018), group='n')
    # padded straps: flat bands that leave the top, bow out and tuck in at the bottom
    p.layer('straps', base=ORANGE, voxel=0.013, target_faces=1100)
    for s in (-1, 1):
        pts = [(s * 0.3, 1.36, -0.24), (s * 0.58, 1.26, -0.36), (s * 0.78, 0.92, -0.34), (s * 0.78, 0.5, -0.28), (s * 0.56, 0.16, -0.2)]
        p.curve(pts, [0.085, 0.095, 0.1, 0.085, 0.07], group='st%d' % s, per=9)
    p.layer('loop', base=ORANGE, voxel=0.011, target_faces=400)
    p.curve([(-0.15, 1.42, -0.08), (-0.14, 1.58, -0.08), (0, 1.66, -0.08), (0.14, 1.58, -0.08), (0.15, 1.42, -0.08)], [0.05] * 5, group='lp', per=7)
    p.layer('skin')
    finish(p, 1.7, 1.72)


# ======================================================================= NECKLACE
def necklace():
    p = WProp('prop_word_necklace', oy=0.183, base=RED, voxel=0.01, target_faces=600)
    RX, RZ, YT, D = 0.5, 0.32, 1.5, 0.95
    def cpt(a):
        c = max(0.0, math.cos(a))
        return Vector((RX * math.sin(a) * (1 + 0.15 * c), YT - D * c ** 1.6, RZ * math.cos(a)))
    # arc-length sample the loop: 16 slots, slot 0 (front bottom) is the heart
    N = 400
    pts = [cpt(TAU * i / N) for i in range(N + 1)]
    cum = [0.0]
    for i in range(N):
        cum.append(cum[-1] + (pts[i + 1] - pts[i]).length)
    Ltot = cum[-1]
    def at(s):
        s %= Ltot
        for i in range(N):
            if cum[i + 1] >= s:
                t = (s - cum[i]) / max(1e-9, cum[i + 1] - cum[i])
                return pts[i].lerp(pts[i + 1], t)
    COLS = [RED, YELLOW, BLUE, GREEN]
    names = ['skin', 'yellow', 'blue', 'green']
    gap = Ltot / 17.2
    # 15 beads spread round the loop, leaving the front bottom slot for the heart
    beads = []
    for k in range(15):
        s = gap * 1.1 + (Ltot - 2.2 * gap) * k / 14
        beads.append(at(s))
    for k, q in enumerate(beads):
        L = names[k % 4]
        if L != 'skin':
            p.layer(L, base=COLS[k % 4], voxel=0.01, target_faces=450)
        r = 0.105 if q.z > 0 else 0.095
        p.blob(tuple(q), (r, r, r), group='b%d' % k)
        p.layer('skin')
    p.layer('cord', base=CREAM, voxel=0.008, target_faces=300)
    p.tube([tuple(at(s)) for s in [gap * 0.2 * j for j in range(int(Ltot / (gap * 0.2)) + 1)]], 0.022, closed=True, rseg=6)
    # the heart bead hangs at the front bottom
    p.layer('heart', base=PINK, voxel=0.009, target_faces=500)
    hb = at(0)
    hy = hb.y - 0.2
    p.prism(heart_poly(0.2), -0.08, 0.08, bevel=0.06, at=(0, hy, hb.z))
    p.blob((0, hb.y - 0.03, hb.z), (0.05, 0.05, 0.05), group='bail')
    p.paint('hl', (-0.07, hy + 0.08, hb.z + 0.1), (0.035, 0.03, 0.06), PINK_L)
    p.layer('skin')
    lo = 0.183
    p.bone('body', (0, lo, 0), (0, YT, 0))
    p.bone('tail.1', (0, hb.y + 0.02, hb.z), (0, lo, hb.z), parent='body', region=lambda q: q.y < hb.y - 0.03 and abs(q.x) < 0.25)
    print('heart bottom', lo)
    finish(p, YT + 0.12 - lo, 1.2, bones=False)


# ======================================================================= X-RAY
def xray():
    NAVY, NAVY_D = 0x2c3a6e, 0x232e58
    p = WProp('prop_word_xray', oy=0.0, base=NAVY, voxel=0.012, target_faces=900)
    PW, PH, Y0 = 0.66, 0.82, 0.42
    plate = rounded([(-PW, Y0), (PW, Y0), (PW, Y0 + 2 * PH), (-PW, Y0 + 2 * PH)], 0.18, n=4, closed=True)
    p.prism(plate, -0.07, 0.07, bevel=0.04)
    p.layer('rim', base=SKY, voxel=0.01, target_faces=500)
    p.tube([(x, y, 0.0) for x, y in densify(plate, 0.05)], 0.055, closed=True, rseg=8)
    p.layer('stand', base=GREY, voxel=0.011, target_faces=600)
    p.box((0, 0.07, 0), (0.42, 0.07, 0.28), bevel=0.065)
    p.cyl((0, 0.1, -0.02), 0.075, 0.36, bevel=0.03)
    p.box((0, Y0 + 0.02, -0.02), (0.18, 0.06, 0.11), bevel=0.04)
    p.paint_fn(lambda q, n: q.y > 0.11 and q.y < 0.15 and n.y < 0.5, GREY_L)
    # the friendly hand skeleton, fat rounded bones in their own layer
    p.layer('bones', base=WHITE, voxel=0.0075, target_faces=1400)
    zf = 0.085
    def bone_(a, b, r, g):
        a = Vector((a[0], a[1], zf)); b = Vector((b[0], b[1], zf))
        p.capsule(tuple(a), tuple(b), r * 0.82, group=g)
        p.blob(tuple(a), (r, r, r * 0.6), group=g)
        p.blob(tuple(b), (r, r, r * 0.6), group=g)
    bone_((-0.1, 0.5), (-0.08, 0.83), 0.055, 'ulna')
    bone_((0.1, 0.5), (0.09, 0.83), 0.06, 'radius')
    for k, (x, y) in enumerate([(-0.11, 0.92), (-0.03, 0.93), (0.05, 0.93), (0.12, 0.91), (-0.07, 1.0), (0.03, 1.01), (0.11, 1.0)]):
        p.blob((x, y, zf), (0.04, 0.035, 0.03), group='carp%d' % k)
    fingers = [(-0.2, 1.72, 3, -0.17), (-0.07, 1.82, 3, -0.06), (0.06, 1.8, 3, 0.05), (0.18, 1.68, 3, 0.15)]
    bases = [(-0.12, 1.06), (-0.04, 1.08), (0.04, 1.08), (0.12, 1.06)]
    for i, ((tx, ty, n, sp), (bx, by)) in enumerate(zip(fingers, bases)):
        # metacarpal then n phalanges, little gaps between
        kx, ky = bx + sp * 0.5, by + 0.25
        bone_((bx, by + 0.02), (kx, ky), 0.035, 'mc%d' % i)
        d = Vector((tx - kx, ty - ky)); L = d.length; d.normalize()
        seg = L / n
        for j in range(n):
            a = (kx + d.x * (j * seg + 0.045), ky + d.y * (j * seg + 0.045))
            b = (kx + d.x * ((j + 1) * seg - 0.035), ky + d.y * ((j + 1) * seg - 0.035))
            bone_(a, b, 0.036 - 0.003 * j, 'ph%d%d' % (i, j))
    # thumb out to the side
    bone_((0.17, 1.0), (0.3, 1.13), 0.036, 'th0')
    bone_((0.34, 1.18), (0.42, 1.3), 0.035, 'th1')
    bone_((0.45, 1.35), (0.5, 1.44), 0.033, 'th2')
    p.layer('skin')
    finish(p, Y0 + 2 * PH + 0.05, 2 * PW + 0.1)


# ======================================================================= SHOE
def shoe():
    """One chunky trainer in profile, toe toward +x: round red upper with a padded collar, white toe cap, thick striped
    sole, fat white laces over the tongue tied in a big bow, a white star on the side, a yellow heel tab."""
    p = WProp('prop_word_shoe', oy=0.0, base=RED, voxel=0.0145, target_faces=2000)
    p.curve([(-0.44, 0.34, 0), (-0.1, 0.33, 0), (0.28, 0.29, 0), (0.6, 0.27, 0)], [0.3, 0.29, 0.27, 0.235], group='up', per=8)
    p.curve([(-0.42, 0.45, 0), (-0.38, 0.7, 0), (-0.36, 0.86, 0)], [0.32, 0.29, 0.275], group='up', per=7)
    p.curve([(-0.16, 0.7, 0), (0.08, 0.53, 0), (0.32, 0.41, 0)], [0.2, 0.19, 0.17], group='up', per=6)
    p.cut_ell((-0.37, 1.02, 0), (0.215, 0.36, 0.19), rot=(0, 0, -6))
    p.cut_cone((0, -0.5, 0), (0, 0.16, 0), 1.6, 1.6)
    p.paint_fn(lambda q, n: ((q.x - 0.74) / 0.36) ** 2 + ((q.y - 0.2) / 0.34) ** 2 < 1.0, WHITE)
    p.inside(RED_D)
    p.layer('collar', base=RED_D, voxel=0.012, target_faces=600)                 # a padded ankle collar
    p.ring((-0.365, 0.98, 0), 0.225, 0.065, rot=(0, 0, 6), scale=(1.05, 0.92), seg=40, rseg=10)
    p.layer('sole', base=WHITE, remesh=False)
    foot = []
    for k in range(48):
        a = TAU * k / 48
        c, sn = math.cos(a), math.sin(a)
        foot.append((0.05 + 0.9 * math.copysign(abs(c) ** 0.8, c), (0.385 + 0.02 * c) * math.copysign(abs(sn) ** 0.75, sn)))
    p.prism(foot, 0.0, 0.24, bevel=0.07, axis='y')
    p.paint_fn(lambda q, n: 0.09 < q.y < 0.14 and abs(n.y) < 0.7, RED)
    p.layer('star', base=WHITE, voxel=0.0085, target_faces=500, quadriflow=False)
    for a in (0, 180):
        p.sticker(star_poly(0.125, inner=0.5), ((-0.42 if a == 0 else 0.42), 0.46), thick=0.034, lift=0.012, step=0.025, ang=a)
    # laces: three fat bars across the tongue, then the bow
    p.layer('laces', base=WHITE, voxel=0.0095, target_faces=1000)
    for k, (x, y, w) in enumerate(((0.5, 0.565, 0.21), (0.31, 0.68, 0.225), (0.12, 0.805, 0.225))):
        p.curve([(x - 0.02, y - 0.15, -w), (x, y - 0.015, -w * 0.62), (x + 0.005, y + 0.012, 0), (x, y - 0.015, w * 0.62), (x - 0.02, y - 0.15, w)], [0.042] * 5, group='l%d' % k, per=6)
    p.layer('bow', base=WHITE, voxel=0.0105, target_faces=1100)
    C = Vector((0.0, 0.9, 0))
    for sg in (-1, 1):
        L = [C, C + Vector((0.06, 0.16, sg * 0.12)), C + Vector((0.12, 0.17, sg * 0.32)), C + Vector((0.12, 0.02, sg * 0.36)), C + Vector((0.05, -0.02, sg * 0.14)), C]
        p.curve([tuple(q) for q in L], [0.04, 0.046, 0.05, 0.05, 0.044, 0.04], group='lp%d' % sg, per=7)
        p.curve([tuple(C), tuple(C + Vector((0.14, -0.05, sg * 0.14))), tuple(C + Vector((0.24, -0.2, sg * 0.24)))], [0.04, 0.042, 0.048], group='tl%d' % sg, per=7)
    p.blob(tuple(C + Vector((0.02, 0.02, 0))), (0.07, 0.07, 0.075), group='knot')
    p.layer('tab', base=YELLOW, voxel=0.011, target_faces=400)
    p.curve([(-0.67, 0.62, 0), (-0.72, 0.84, 0), (-0.74, 1.04, 0), (-0.64, 1.12, 0)], [0.075, 0.065, 0.06, 0.05], group='tab', per=7)
    p.layer('skin')
    finish(p, 1.17, 1.75)


# ======================================================================= WELLIES (word-card variant of prop_wellies)
def wellies():
    """A pair of chunky yellow wellies seen from the side (toes toward +x), one a little behind the other."""
    p = WProp('prop_word_wellies', oy=0.0, base=YELLOW, voxel=0.012, target_faces=2200)
    BOOTS = ((-0.27, -0.24), (0.27, 0.24))        # (x offset, z offset): back boot left, front boot right
    for bx, bz in BOOTS:
        g = 'b%d' % (bx > 0)
        p.cyl((bx - 0.16, 0.12, bz), 0.21, 0.92, r2=0.235, bevel=0.07, scale=(1, 0.9), seg=36)   # the shaft
        p.blob((bx + 0.12, 0.22, bz), (0.36, 0.17, 0.2), group=g)                             # the foot
        p.blob((bx + 0.33, 0.2, bz), (0.17, 0.15, 0.19), group=g)                              # round toe
        p.blob((bx - 0.1, 0.33, bz), (0.24, 0.22, 0.21), group=g)                              # instep
        p.cut_cap((bx - 0.16, 0.7, bz), (bx - 0.16, 1.6, bz), 0.155)                           # the opening
    p.paint_fn(lambda q, n: q.y > 0.95 and n.y < 0.6, YELLOW_D)                                # top band
    p.paint_fn(lambda q, n: n.z > 0.55 and abs(q.y - 0.58) < 0.03 and (q.x > -0.4), YELLOW_L)   # a shine stripe
    p.inside(YELLOW_D)
    # chunky treaded soles
    p.layer('soles', base=SLATE, voxel=0.01, target_faces=600)
    for bx, bz in BOOTS:
        p.box((bx + 0.05, 0.06, bz), (0.47, 0.06, 0.21), bevel=0.05)
        p.box((bx - 0.22, 0.09, bz), (0.14, 0.09, 0.2), bevel=0.05)                            # heel
    p.paint_fn(lambda q, n: n.y < -0.5, SLATE_D)
    # pull tabs at the back of the cuffs
    p.layer('tabs', base=YELLOW_D, voxel=0.008, target_faces=300)
    for bx, bz in BOOTS:
        p.tube([(bx - 0.36, 0.92, bz), (bx - 0.45, 0.98, bz), (bx - 0.46, 1.08, bz), (bx - 0.38, 1.1, bz)], 0.04, rseg=7)
    p.layer('skin')
    finish(p, 1.12, 1.3)


# ======================================================================= BUTTON (word-card variant of prop_m_button)
def button():
    """A big chunky red sewing button standing on its edge, facing +z: a raised rim, a dished centre, four holes."""
    p = WProp('prop_word_button', oy=0.0, base=RED, target_faces=4000)
    p.layers['skin']['remesh'] = False                 # built as one clean mesh: no remesh dents on the flat dish
    R, C, RD, HR, T = 0.9, 0.9, 0.62, 0.125, 0.07      # radius, centre height, dish radius, hole radius, dish half thickness
    H4 = [(sx * 0.22, sy * 0.22) for sx in (-1, 1) for sy in (-1, 1)]
    circ = lambda cx, cy, r, n: [(cx + r * math.cos(TAU * k / n), cy + r * math.sin(TAU * k / n)) for k in range(n)]
    P = circ(0, 0, RD, 56) + circ(0, 0, RD - 0.12, 40)
    for cx, cy in H4:
        P += circ(cx, cy, HR + 0.035, 22)
    for ix in range(-3, 4):
        for iy in range(-3, 4):
            x, y = ix * 0.14, iy * 0.14
            if math.hypot(x, y) < RD - 0.2 and all(math.hypot(x - cx, y - cy) > HR + 0.1 for cx, cy in H4):
                P.append((x, y))
    out = mgeo.delaunay_2d_cdt([Vector(q) for q in P], [], [], 0, 1e-7)
    V2 = out[0]
    tri = [f for f in out[2] if all(math.hypot(sum(V2[i].x for i in f) / 3 - cx, sum(V2[i].y for i in f) / 3 - cy) > HR + 0.025 for cx, cy in H4)]
    for z, flip in ((T, False), (-T, True)):
        p.mesh([(v.x, v.y + C, z) for v in V2], [tuple(reversed(f)) if flip else tuple(f) for f in tri])
    for cx, cy in H4:                                  # the hole walls, with a soft lip front and back
        loops = [[(x, y + C, z) for x, y in circ(cx, cy, r, 22)] for r, z in ((HR + 0.035, T), (HR + 0.008, T - 0.014), (HR, T - 0.04), (HR, -T + 0.04), (HR + 0.008, -T + 0.014), (HR + 0.035, -T))]
        n = 22
        p.mesh([q for L in loops for q in L], [(a * n + k, a * n + (k + 1) % n, (a + 1) * n + (k + 1) % n, (a + 1) * n + k) for a in range(5) for k in range(n)])
    rim = rounded([(RD, T), (RD + 0.05, T + 0.02), (RD + 0.09, 0.2), (R - 0.03, 0.2), (R, 0.0), (R - 0.03, -0.2), (RD + 0.09, -0.2), (RD + 0.05, -T - 0.02), (RD, -T)], 0.08, n=4)
    n, seg = len(rim), 56
    p.mesh([(r * math.cos(TAU * k / seg), C + r * math.sin(TAU * k / seg), z) for k in range(seg) for r, z in rim],
           [(k * n + a, ((k + 1) % seg) * n + a, ((k + 1) % seg) * n + a + 1, k * n + a + 1) for k in range(seg) for a in range(n - 1)])
    p.paint_fn(lambda q, nn: math.hypot(q.x, q.y - C) < RD + 0.02 and abs(q.z) < T + 0.01, RED_D)
    p.layer('skin')
    finish(p, 2 * R + 0.06, 2 * R)


# ======================================================================= HAT (word-card variant of prop_hat)
def hat():
    """A woolly bobble hat: a knitted dome with soft vertical ribs, a white turned-up ribbed cuff and a big bobble."""
    p = WProp('prop_word_hat', oy=0.022, base=BLUE, voxel=0.012, target_faces=2000)
    H0, H1, RB = 0.3, 1.25, 0.62     # cuff top, crown top, radius at the cuff
    verts, faces = [], []
    SEG, NY = 64, 22
    for k in range(NY + 1):
        t = k / NY
        y = H0 - 0.05 + (H1 - H0 + 0.05) * t
        r0 = RB * math.sqrt(max(0.0, 1 - t ** 2.2)) * (1 + 0.04 * math.sin(t * math.pi))
        for i in range(SEG):
            th = TAU * i / SEG
            r = r0 * (1 + 0.035 * math.cos(16 * th) * (1 - t))      # knit ribs, fading toward the crown
            verts.append((r * math.sin(th), y, r * math.cos(th)))
    for k in range(NY):
        for i in range(SEG):
            j = (i + 1) % SEG
            faces.append((k * SEG + i, k * SEG + j, (k + 1) * SEG + j, (k + 1) * SEG + i))
    c0 = len(verts); verts.append((0, H0 - 0.05, 0)); c1 = len(verts); verts.append((0, H1, 0))
    for i in range(SEG):
        j = (i + 1) % SEG
        faces.append((c0, j, i)); faces.append((c1, NY * SEG + i, NY * SEG + j))
    p.mesh(verts, faces)
    p.paint_fn(lambda q, n: abs(q.y - 0.72) < 0.07 and n.y < 0.7, WHITE)        # a white knitted stripe
    # turned-up ribbed cuff
    p.layer('cuff', base=WHITE, voxel=0.008, target_faces=900, quadriflow=False)
    rib_band(p, (0, 0.0, 0), (0, 0.36, 0), RB + 0.03, n=24, amp=0.024, seg=72, end=0.05, rings=7)
    p.cut_cap((0, 0.2, 0), (0, -1.0, 0), RB - 0.08)
    p.inside(WHITE_D)
    # big fluffy bobble
    p.layer('bobble', base=YELLOW, voxel=0.01, target_faces=600)
    for k in range(9):
        a = TAU * k / 9
        p.blob((0.12 * math.sin(a), H1 + 0.2 + 0.07 * math.cos(2 * a), 0.12 * math.cos(a)), (0.17, 0.16, 0.17), group='bob')
    p.blob((0, H1 + 0.22, 0), (0.22, 0.2, 0.22), group='bob')
    p.layer('skin')
    finish(p, H1 + 0.44, 2 * RB + 0.1)


MODELS = dict(prop_word_shoe=shoe, prop_word_coat=coat, prop_word_jumper=jumper, prop_word_tshirt=tshirt,
              prop_word_trousers=trousers, prop_word_shorts=shorts, prop_word_dress=dress, prop_word_pyjamas=pyjamas,
              prop_word_nappy=nappy, prop_word_bib=bib, prop_word_gloves=gloves, prop_word_scarf=scarf,
              prop_word_zip=zip_, prop_word_bag=bag, prop_word_necklace=necklace, prop_word_xray=xray,
              prop_word_wellies=wellies, prop_word_button=button, prop_word_hat=hat)
# prop budget (4,000) with room for the busiest ones: VOCAB.md's older 1,200-3,500 left dented, faceted cloth
BUDGETS = {k: 4200 for k in MODELS}
BUDGETS.update(prop_word_coat=6000, prop_word_dress=6000, prop_word_bag=5500, prop_word_shoe=5000, prop_word_pyjamas=5000, prop_word_scarf=5000)
run_models(MODELS, BUDGETS, ONLY)
