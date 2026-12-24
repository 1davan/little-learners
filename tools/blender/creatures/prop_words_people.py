"""VOCAB.md batch 5 (people): one family of soft chibi doll figurines (ONLY=prop_word_girl,... builds a subset).
Every person comes from one base body (person()): a big round head with little ears and a button nose, a soft pear body
with real shoulders, chubby arms with mitten hands, stub feet in proper shoes, the engine's code face. Clothes are their
own puffy layers over the body (a top with a rolled hem and cuffs, trousers or a skirt, shoes with soles), so every
garment has a clean inked edge; hair is a shell with a clean cut hairline plus separate locks for the fringe.
Bones: body, head, arm.L / arm.R (rotation.z raises), leg.L / leg.R, plus spring bones for bunches, ponytails and hems.
  prop_word_baby     sitting, arms up, one curl of hair, white nappy, a yellow rattle             (skin f6cfa6)
  prop_word_girl     brown bunches with red bobbles, purple dungaree dress, white top, red shoes  (d9a273)
  prop_word_boy      tufty ink-brown hair with a quiff, green/white striped top, blue shorts      (9c6b4a)
  prop_word_mummy    tall, long brown ponytail over a shoulder, orange jumper, blue trousers      (d9a273)
  prop_word_daddy    tallest, short ink hair and a beard, green checked shirt, slate trousers     (9c6b4a)
  prop_word_grandma  rounder, grey bun, round glasses, purple cardigan, rose skirt               (f6cfa6)
  prop_word_grandpa  grey side hair, big moustache, flat brown cap, red braces over a cream shirt (f6cfa6)
  prop_word_doctor   white coat over a sky top, stethoscope, white bag with a red cross, ink bob  (d9a273)
  prop_word_queen    long purple gown with ermine trim, the big gold crown, a short gold sceptre (9c6b4a)
"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from words5 import *   # noqa: F401,F403
from mathutils import Vector

ONLY = [s for s in os.environ.get('ONLY', '').split(',') if s]
LIGHT, MID, DEEP = SKIN
HAIR_BROWN, HAIR_INK, HAIR_GREY = 0x8c5a32, 0x4a3442, 0xd3d8df
SHOE_BROWN = 0x7a4e2e
SIDES = ((-1, 'L'), (1, 'R'))


def mix(a, b, t):
    c = [round(((a >> k) & 255) * (1 - t) + ((b >> k) & 255) * t) for k in (16, 8, 0)]
    return (c[0] << 16) | (c[1] << 8) | c[2]


class Person(WProp):
    def __init__(self, kind, oy=0.0, **kw):
        super().__init__(kind, oy=oy, voxel=0.016, target_faces=3000, smooth=3)
        self.quadriflow = False
        self.refine = (0.045, 1)


def person(p, H=2.3, head=(0.62, 0.55, 0.54), hip=0.42, g=1.0, skin=MID, arms='down', legs='stand', bare=False):
    """Sculpt the shared body (skin layer). Returns K: the key points every garment is built on.
    arms: 'down' (a soft A), 'hug' (open and reaching), 'up' (baby), or ((x, y, z)) for a hand that holds something."""
    p.layers['skin']['base'] = hexcol(skin)
    hx, hy, hz = head
    HC = H - hy
    SHY = HC - hy * 0.84
    K = dict(H=H, HC=HC, hx=hx, hy=hy, hz=hz, SHY=SHY, hip=hip, g=g, skin=skin, legs=legs)
    # head: a wide soft egg with full cheeks, little ears, a button nose
    p.blob((0, HC + 0.02, -0.01), (hx * 0.97, hy * 0.98, hz * 0.98), group='head')
    p.blob((0, HC - hy * 0.36, 0.05), (hx * 0.9, hy * 0.58, hz * 0.9), group='head')
    for s, n in SIDES:
        p.blob((s * hx * 0.98, HC - 0.1, -0.03), (0.085, 0.115, 0.07), group='ear' + n)
        p.paint('earin%d' % s, (s * (hx + 0.03), HC - 0.1, 0.03), (0.05, 0.065, 0.05), mix(skin, ROSE_D, 0.45))
    Rf, fcy = hx * 0.86 * 1.2, HC - hy * 0.2
    p.blob((0, fcy - 0.02, hz * 0.98), (0.058, 0.045, 0.05), group='nose')
    p.paint('nose', (0, fcy - 0.02, hz * 0.98 + 0.03), (0.062, 0.05, 0.06), mix(skin, 0xe07a68, 0.3))
    # torso: chest, tummy, hips
    K['torso'] = [((0, SHY - 0.16, -0.01), (0.27 * g, 0.2, 0.22 * g)), ((0, (hip + SHY) / 2 - 0.02, 0.02), (0.345 * g, (SHY - hip) * 0.42, 0.285 * g)),
                  ((0, hip + 0.12, 0.0), (0.36 * g, 0.2, 0.29 * g))]
    k = 1.0 if bare else 0.78                      # under clothes the body is slimmer, so skin never shows through
    for q, sz in K['torso']:
        p.blob(q, (sz[0] * k, sz[1] * (1.0 if bare else 0.9), sz[2] * k), group='body')
    p.blob((0, SHY - 0.02, 0), (0.16, 0.13, 0.15), group='body')
    # arms and mitten hands
    sx = 0.23 * g + 0.03
    for s, n in SIDES:
        a = Vector((s * sx, SHY - 0.13, 0.0))
        if arms == 'down':
            h = Vector((s * (sx + 0.33), SHY - 0.5, 0.12))
        elif arms == 'hug':
            h = Vector((s * (sx + 0.46), SHY - 0.34, 0.3))       # open for a cuddle, low enough that a wave (+1.4) clears the head
        elif arms == 'up':
            h = Vector((s * (sx + 0.52), SHY - 0.04, 0.2))
        else:
            h = Vector((s * arms[0], arms[1], arms[2]))
        d = (h - a).normalized()
        w = h - d * 0.1
        p.capsule(tuple(a), tuple(w), 0.1, r2=0.088, group='arm' + n)
        p.blob(tuple(h), (0.125, 0.13, 0.11), group='hand' + n)
        up = Vector((0, 1, 0)) if abs(d.y) < 0.6 else Vector((-s, 0, 0))
        p.capsule(tuple(h + up * 0.05 + Vector((0, 0, 0.05))), tuple(h + up * 0.14 + d * 0.02 + Vector((0, 0, 0.08))), 0.046, group='hand' + n)   # thumb
        K['sh' + n], K['hand' + n], K['wrist' + n], K['dir' + n] = a, h, w, d
    # legs and stub feet
    for s, n in SIDES:
        if legs == 'stand':
            top, ank = Vector((s * 0.165 * g, hip + 0.05, 0.0)), Vector((s * 0.18 * g, 0.17, 0.0))
            p.capsule(tuple(top), tuple(ank), 0.125, r2=0.11, group='leg' + n)
            K['foot' + n] = Vector((s * 0.19 * g, 0.1, 0.07))
            p.blob(tuple(K['foot' + n]), (0.12, 0.08, 0.17), group='foot' + n)
        else:
            top, ank = Vector((s * 0.17 * g, hip, 0.05)), Vector((s * 0.27 * g, hip - 0.03, 0.46))
            p.capsule(tuple(top), tuple(ank), 0.155, r2=0.13, group='leg' + n)
            K['foot' + n] = Vector((s * 0.29 * g, hip + 0.05, 0.57))
            p.blob(tuple(K['foot' + n]), (0.125, 0.165, 0.1), rot=(-15, 0, s * -10), group='foot' + n)
        K['legtop' + n], K['ankle' + n] = top, ank
    return K


def rig(p, K, face_scale=1.2, eye=1.12, **face):
    H, HC, SHY = K['H'], K['HC'], K['SHY']
    p.bone('body', (0, 0.1, 0), (0, SHY, 0))
    p.bone('head', (0, SHY, 0), (0, H + 0.05, 0), parent='body', region=lambda q: q.y > SHY - 0.06 and abs(q.x) < K['hx'] + 0.6)
    for s, n in SIDES:
        p.bone('arm.' + n, tuple(K['sh' + n]), tuple(K['hand' + n]), parent='body', group=['arm' + n, 'hand' + n])
        p.bone('leg.' + n, tuple(K['legtop' + n]), tuple(K['ankle' + n]), parent='body', group=['leg' + n, 'foot' + n])
    p.neck = (SHY - 0.06 - p.oy, SHY + 0.08 - p.oy)
    p.face(center=(0, HC - K['hy'] * 0.2, 0.0), radius=K['hx'] * 0.86, faceScale=face_scale, eyeSize=eye, mouthZ=0.012, **face)
    p.anchor('handL', tuple(K['handL']), 'arm.L')
    p.anchor('handR', tuple(K['handR']), 'arm.R')


def face_pts(K, fs=1.2):
    """where the code face puts things (faces.js): returns (Rf, centre y, eye x, eye y, mouth-top y)"""
    Rf = K['hx'] * 0.86 * fs
    cy = K['HC'] - K['hy'] * 0.2
    return Rf, cy, 0.36 * Rf, cy + 0.12 * Rf, cy - 0.25 * Rf


def finish(p, K, w=None, outline=0.026):
    fit_extras(p, K['H'], w or 1.2)
    p.extras['outline'] = outline
    p.layer('skin')
    p.build()


# ---------------- clothes: their own puffy layers ----------------
def cuff(p, K, n, t, r, group, w=0.045):
    """a soft band round an arm at fraction t from shoulder to wrist"""
    a, b, d = K['sh' + n], K['wrist' + n], K['dir' + n]
    q = a.lerp(b, t)
    p.blob(tuple(q), (r, w, r), rot=(math.degrees(math.asin(max(-1, min(1, d.z)))) * (-1 if d.y < 0 else 1), 0, math.degrees(math.atan2(-d.x, d.y))), group=group)


def top(p, K, colour, trim=None, sleeve=1.0, hem=None, name='top', puff=0.04, faces=1500, collar=True, cuffs=True):
    """a jumper / shirt: chest and tummy a little bigger than the body, sleeves, a rolled hem, cuffs and a neck band"""
    g, SHY, hip = K['g'], K['SHY'], K['hip']
    hem = hip + 0.17 if hem is None else hem
    trim = colour if trim is None else trim
    p.layer(name, base=colour, voxel=0.014, target_faces=faces)
    (q1, s1), (q2, s2), _ = K['torso']
    p.blob(q1, tuple(v + puff for v in s1), group='body')
    p.blob((0, (hem + SHY) / 2, 0.02), (s2[0] + puff, (SHY - hem) * 0.52, s2[2] + puff), group='body')
    R1 = 0.375 * g + puff                                        # the cloth itself: one smooth barrel from shoulders to hem
    p.lathe(rounded([(0, hem - 0.05), (R1 - 0.02, hem - 0.05), (R1, (hem + SHY) / 2 - 0.08), (0.3 * g + puff, SHY - 0.14), (0.17, SHY + 0.01), (0, SHY + 0.01)], 0.12, n=4),
            pos=(0, 0, 0.012), scale=(1, 0.83), seg=44)
    p.ring((0, hem, 0.012), R1 - 0.02, 0.048, scale=(1, 0.83), seg=40, rseg=10)
    K['front'] = lambda y: 0.012 + 0.83 * (R1 if y < (hem + SHY) / 2 - 0.08 else R1 + (0.3 * g + puff - R1) * (y - (hem + SHY) / 2 + 0.08) / max(0.01, (SHY - hem) / 2 - 0.06))
    if collar:
        p.ring((0, SHY - 0.0, 0.01), 0.185, 0.05, scale=(1, 0.95), seg=28, rseg=8)
    for s, n in SIDES:
        a, b = K['sh' + n], K['wrist' + n]
        e = a.lerp(b, sleeve)
        p.capsule(tuple(a), tuple(e), 0.135, r2=0.125, group='arm' + n)
        if cuffs:
            cuff(p, K, n, sleeve, 0.142, 'arm' + n)
    if trim != colour:
        p.paint_fn(lambda q, n: q.y < hem + 0.045 and abs(q.x) < 0.5 * g and p.owner(p.S(q)) == 'body', trim)
        if collar:
            p.paint_fn(lambda q, n: q.y > SHY - 0.045 and math.hypot(q.x, q.z) < 0.25, trim)
        if cuffs:
            for s, n in SIDES:
                a, d, L = K['sh' + n], K['dir' + n], (K['wrist' + n] - K['sh' + n]).length * sleeve
                p.paint_group('arm' + n, trim, only=lambda q, a=a, d=d, L=L: (Vector(q) - a).dot(d) > L - 0.045)
    return hem


def bottoms(p, K, colour, trim=None, leg=0.96, name='bottoms', faces=1200, flare=1.0):
    """trousers / shorts: hips and two legs down to `leg` (fraction hip to ankle) with a turned-up hem"""
    g, hip = K['g'], K['hip']
    p.layer(name, base=colour, voxel=0.014, target_faces=faces)
    q, sz = K['torso'][2]
    p.blob(q, (sz[0] + 0.03, sz[1] + 0.02, sz[2] + 0.03), group='body')
    for s, n in SIDES:
        a, b = K['legtop' + n], K['ankle' + n]
        e = a.lerp(b, leg)
        p.capsule(tuple(a), tuple(e), 0.162, r2=0.148 * flare, group='leg' + n)
        p.ring((e.x, e.y, e.z), 0.125 * flare, 0.042, seg=24, rseg=8)
        if trim is not None:
            p.paint_group('leg' + n, trim, only=lambda q, e=e: q.y < e.y + 0.035)


def shoes(p, K, colour, sole=None, sock=None, faces=700):
    """rounded shoes with a pale sole; optional socks painted on the leg skin"""
    p.layer('shoes', base=colour, voxel=0.011, target_faces=faces)
    for s, n in SIDES:
        f = K['foot' + n]
        p.blob((f.x, 0.115, f.z + 0.03), (0.152, 0.105, 0.205), group='foot' + n)
        p.blob((f.x, 0.17, f.z - 0.07), (0.135, 0.1, 0.12), group='foot' + n)
        p.blob((f.x, 0.04, f.z + 0.03), (0.158, 0.042, 0.212), group='foot' + n)
    p.paint_fn(lambda q, n: q.y < 0.062, mix(colour, WHITE, 0.75) if sole is None else sole)
    if sock is not None:
        p.layer('skin')
        for s, n in SIDES:
            p.paint_group('leg' + n, sock, only=lambda q: q.y < 0.28)


# ---------------- hair ----------------
def hair_shell(p, K, colour, name='hair', puff=0.06, low=0.0, back=0.0, opening=(0.88, 0.86), drop=0.2, faces=1300):
    """the hair cap: a shell round the head with the face cut out as one clean rounded hairline.
    opening: the face hole's half size as fractions of the head; drop: how far below the head centre it sits;
    low: how far the hair comes down at the back; back: extra volume behind."""
    HC, hx, hy, hz = K['HC'], K['hx'], K['hy'], K['hz']
    p.layer(name, base=colour, voxel=0.015, target_faces=faces)
    p.blob((0, HC + 0.05, -0.05 - back * 0.5), (hx + puff * 0.8, hy + puff * 0.65, hz + puff * 0.55 + back * 0.5), group='cap')
    if low:
        p.blob((0, HC - 0.1 - low * 0.5, -0.12 - back * 0.6), (hx + puff * 0.6, hy * 0.72 + low * 0.5, hz * 0.78 + back * 0.4), group='cap')
    p.cut_ell((0, HC - drop, hz * 0.85), (hx * opening[0], hy * opening[1], hz * 0.92))
    if not low:
        p.cut_ell((0, HC - hy * 0.95, 0.1), (hx * 1.4, hy * 0.62, hz * 1.5))
    p.rigid[name] = 'head'


def lock(p, K, pts, radii, group='k', per=7, lift=0.0):
    """one lock of hair lying on the head: pts are (angle from the front in degrees, height above the head centre as a
    fraction of the head), laid on the head's surface"""
    HC, hx, hy, hz = K['HC'], K['hx'], K['hy'], K['hz']
    P = []
    for q in pts:
        a, v = math.radians(q[0]), q[1]
        k = math.sqrt(max(0.0, 1 - min(1, v) ** 2))
        e = 1 + lift + (q[2] if len(q) > 2 else 0)
        P.append((hx * k * math.sin(a) * e, HC + 0.03 + hy * v * e, (hz * k * math.cos(a) - 0.01) * e))
    p.curve(P, radii, group=group, per=per)


# ======================================================================= GIRL
def girl():
    p = Person('prop_word_girl')
    K = person(p, H=2.3, skin=MID)
    SHY, hip = K['SHY'], K['hip']
    top(p, K, WHITE, sleeve=0.45, hem=hip + 0.3, faces=1000)
    shoes(p, K, RED, sock=WHITE)
    # dungaree dress: an A-line skirt with a fat hem, a bib with a pocket heart, two straps
    p.layer('dress', base=PURPLE, voxel=0.014, target_faces=1500)
    p.lathe(rounded([(0, 0.32), (0.55, 0.32), (0.49, hip + 0.2), (0.45, hip + 0.42), (0, hip + 0.42)], 0.07, n=3), scale=(1, 0.86), seg=44)
    p.cut_cone((0, 0.0, 0.0), (0, hip + 0.16, 0.0), 0.44, 0.34)
    p.blob((0, SHY - 0.32, 0.315), (0.23, 0.23, 0.075), rot=(-9, 0, 0), group='bib')
    for s, n in SIDES:
        p.tube([(s * 0.16, SHY - 0.18, 0.34), (s * 0.2, SHY - 0.05, 0.25), (s * 0.21, SHY + 0.0, 0.05), (s * 0.2, SHY - 0.06, -0.2), (s * 0.14, hip + 0.45, -0.36)], 0.045, rseg=8)
    p.paint_fn(lambda q, n: q.y < 0.385 and n.y < 0.6, PURPLE_L)
    p.inside(PURPLE_D)
    p.layer('bits', base=YELLOW, voxel=0.0065, target_faces=420, quadriflow=False)
    for s, n in SIDES:
        p.blob((s * 0.16, SHY - 0.18, 0.39), (0.05, 0.05, 0.03), group='b')
    p.sticker(heart_poly(0.1), (0, SHY - 0.35), onto='dress', thick=0.03, lift=0.012, step=0.02)
    # hair: a parted fringe of soft locks and two big bouncy bunches with red bobbles
    hair_shell(p, K, BROWN, low=0.12)
    HC, hx, hy = K['HC'], K['hx'], K['hy']
    for s, n in SIDES:
        b = Vector((s * (hx + 0.06), HC + 0.2, -0.04))
        p.curve([tuple(b), tuple(b + Vector((s * 0.12, 0.03, 0))), tuple(b + Vector((s * 0.31, 0.02, 0))), tuple(b + Vector((s * 0.42, -0.2, 0.02))), tuple(b + Vector((s * 0.38, -0.45, 0.05)))],
                [0.08, 0.07, 0.165, 0.17, 0.05], group='bunch' + n, per=7)
    p.layer('fringe', base=BROWN, voxel=0.012, target_faces=900)
    lock(p, K, [(6, 0.96), (-14, 0.76), (-40, 0.5), (-62, 0.24)], [0.1, 0.135, 0.115, 0.04], group='f0', lift=0.03)
    lock(p, K, [(6, 0.96), (4, 0.78), (-12, 0.58), (-24, 0.42)], [0.09, 0.12, 0.1, 0.04], group='f1', lift=0.04)
    lock(p, K, [(6, 0.96), (24, 0.78), (46, 0.5), (66, 0.24)], [0.1, 0.13, 0.11, 0.04], group='f2', lift=0.03)
    p.rigid['fringe'] = 'head'
    p.layer('bobbles', base=RED, voxel=0.008, target_faces=360)
    for s, n in SIDES:
        p.blob((s * (hx + 0.17), HC + 0.225, -0.035), (0.085, 0.17, 0.17), rot=(0, 0, s * 12), group='bb%d' % s)   # a fat red hair tie round the root
    p.rigid['bobbles'] = 'head'
    del p.rigid['hair']
    rig(p, K)
    for s, n in SIDES:
        p.bone('tuft.' + n, (s * (hx + 0.08), HC + 0.24, -0.04), (s * (hx + 0.38), HC - 0.2, 0.0), parent='head',
               region=lambda q, s=s: p._cur == 'hair' and q.x * s > hx + 0.06 and q.y > HC - 0.35)
    p.anchor('hair', (-(hx + 0.3), HC + 0.12, -0.02), 'tuft.L')   # vocab batch 6: Hair (the left bunch)
    finish(p, K, 2.0)


# ======================================================================= BOY
def boy():
    p = Person('prop_word_boy')
    K = person(p, H=2.3, skin=DEEP)
    hip, SHY = K['hip'], K['SHY']
    # vocab batch 6: a small rosy patch on each knee, so "Knee!" has something to point at
    for s, n in SIDES:
        kc = K['legtop' + n].lerp(K['ankle' + n], 0.62) + Vector((0, 0, 0.1))
        p.paint('knee' + n, tuple(kc), (0.075, 0.06, 0.09), mix(DEEP, ROSE, 0.6), only=lambda q: q.z > 0.03)
    hem = top(p, K, WHITE, sleeve=0.45, hem=hip + 0.2, faces=1600)
    p.paint_fn(lambda q, n: ((q.y - hem - 0.045) / 0.2) % 1 < 0.52 and q.y < SHY - 0.03, GREEN)
    p.paint_fn(lambda q, n: q.y < hem + 0.045 or (q.y > SHY - 0.04 and math.hypot(q.x, q.z) < 0.25), GREEN)
    bottoms(p, K, BLUE, trim=BLUE_D, leg=0.38, flare=1.08)
    shoes(p, K, YELLOW, sock=WHITE)
    hair_shell(p, K, HAIR_INK, drop=0.16, opening=(0.9, 0.84))
    # tufts: fat pointed locks swept up and forward, the front ones a quiff
    p.layer('fringe', base=HAIR_INK, voxel=0.013, target_faces=1300)
    HC, hx, hy, hz = K['HC'], K['hx'], K['hy'], K['hz']
    for k, (x, z, lx, ly, lz, r) in enumerate(((-0.34, 0.26, -0.2, 0.12, 0.16, 0.13), (-0.13, 0.36, -0.12, 0.2, 0.2, 0.15), (0.12, 0.36, 0.04, 0.26, 0.2, 0.155), (0.34, 0.26, 0.16, 0.17, 0.14, 0.13),
                                                 (-0.3, -0.08, -0.16, 0.2, -0.04, 0.14), (0.0, 0.05, 0.03, 0.28, 0.02, 0.16), (0.3, -0.08, 0.18, 0.2, -0.04, 0.14))):
        y = HC + hy * math.sqrt(max(0.05, 1 - (x / hx) ** 2 - (z / hz) ** 2)) - 0.02
        b = Vector((x, y, z))
        t = Vector((lx, ly, lz))
        p.curve([tuple(b - t * 0.35), tuple(b + t * 0.3), tuple(b + t * 1.0)], [r * 0.9, r, r * 0.22], group='t%d' % (k % 3), per=7)
    p.rigid['fringe'] = 'head'
    rig(p, K)
    p.anchor('elbowL', tuple(K['shL'].lerp(K['handL'], 0.5) + Vector((-0.09, 0, -0.02))), 'arm.L')
    p.anchor('kneeL', tuple(K['legtopL'].lerp(K['ankleL'], 0.62) + Vector((0, 0, 0.12))), 'leg.L')
    finish(p, K, 1.6)


# ======================================================================= BABY
def baby():
    p = Person('prop_word_baby', oy=0.024)
    K = person(p, H=1.66, head=(0.58, 0.52, 0.51), hip=0.2, g=1.05, skin=LIGHT, arms='up', legs='sit', bare=True)
    hip, HC, hy = K['hip'], K['HC'], K['hy']
    p.layer('skin')
    p.paint('tummybutton', (0, hip + 0.3, 0.33), (0.022, 0.026, 0.05), mix(LIGHT, ROSE_D, 0.6))
    p.layer('nappy', base=WHITE, voxel=0.013, target_faces=1000)
    p.blob((0, hip + 0.03, 0.02), (0.43, 0.2, 0.36), group='n')
    p.ring((0, hip + 0.13, 0.02), 0.375, 0.05, scale=(1, 0.84), seg=36, rseg=8)
    p.paint_fn(lambda q, n: q.y > hip + 0.115, SKY_L)
    p.layer('tabs', base=SKY, voxel=0.007, target_faces=200, quadriflow=False)
    for s, n in SIDES:
        p.sticker(rounded([(-0.07, -0.045), (0.07, -0.045), (0.07, 0.045), (-0.07, 0.045)], 0.03, n=2, closed=True), (s * 0.22, hip + 0.13), onto='nappy', thick=0.035, lift=0.014, step=0.02)
    # one soft curl of hair on top, tipping forward
    p.layer('curl', base=BROWN_L, voxel=0.009, target_faces=600)
    T = HC + hy
    p.curve([(-0.12, T - 0.08, 0.02), (-0.06, T + 0.1, 0.05), (0.1, T + 0.16, 0.08), (0.2, T + 0.06, 0.1), (0.12, T - 0.02, 0.14)], [0.09, 0.085, 0.072, 0.055, 0.03], group='c', per=8)
    # a yellow rattle in the right hand
    p.layer('rattle', base=YELLOW, voxel=0.0095, target_faces=800)
    h = K['handR']
    p.capsule(tuple(h + Vector((0.02, -0.12, 0.05))), tuple(h + Vector((0.05, 0.2, 0.05))), 0.045, group='handle')
    p.blob(tuple(h + Vector((0.06, 0.36, 0.05))), (0.175, 0.17, 0.17), group='ball')
    p.ring(tuple(h + Vector((0.04, 0.18, 0.05))), 0.06, 0.035, seg=20, rseg=8)
    p.paint_group('ball', ORANGE, only=lambda q: abs(q.y - (h.y + 0.36)) < 0.045)
    p.rigid.update(rattle='arm.R', curl='head', nappy='body')
    rig(p, K, face_scale=1.1, eye=1.2)
    finish(p, K, 1.95)


# ======================================================================= MUMMY
def mummy():
    p = Person('prop_word_mummy')
    K = person(p, H=2.6, head=(0.58, 0.52, 0.51), hip=0.62, g=0.98, skin=MID, arms='hug')
    HC, hx, hy, hz, SHY, hip = [K[k] for k in ('HC', 'hx', 'hy', 'hz', 'SHY', 'hip')]
    top(p, K, ORANGE, trim=ORANGE_D, sleeve=0.92)
    bottoms(p, K, BLUE, trim=BLUE_L)
    shoes(p, K, SHOE_BROWN)
    p.layer('bits', base=WHITE, voxel=0.0065, target_faces=260, quadriflow=False)
    p.sticker(heart_poly(0.115), (-0.02, SHY - 0.33), onto='top', thick=0.03, lift=0.012, step=0.02)
    # long hair: a full shell, a big side-swept fringe and a thick ponytail over her left shoulder
    hair_shell(p, K, BROWN, low=0.22, back=0.04, puff=0.07)
    p.layer('fringe', base=BROWN, voxel=0.012, target_faces=900)
    lock(p, K, [(32, 0.9), (4, 0.8), (-32, 0.56), (-64, 0.18)], [0.1, 0.145, 0.13, 0.045], group='f0', lift=0.035)
    lock(p, K, [(32, 0.9), (48, 0.68), (62, 0.36), (70, 0.06)], [0.095, 0.125, 0.11, 0.045], group='f1', lift=0.035)
    p.rigid['fringe'] = 'head'
    pts = [(hx * 0.6, HC - hy * 0.62, -0.18), (hx * 0.88, HC - hy * 0.88, 0.06), (hx * 0.62, SHY - 0.12, 0.33), (hx * 0.46, SHY - 0.5, 0.4)]
    p.layer('pony', base=BROWN, voxel=0.014, target_faces=800)
    p.curve(pts, [0.13, 0.12, 0.125, 0.04], group='tail', per=8)
    p.layer('band', base=YELLOW, voxel=0.009, target_faces=300)
    p.curve([(hx * 0.87, HC - hy * 0.93, 0.09), (hx * 0.82, HC - hy * 1.02, 0.16)], [0.13, 0.128], group='bd', per=3)
    p.rigid['band'] = 'head'
    rig(p, K)
    p.bone('tail.1', pts[1], pts[2], parent='head', region=lambda q: p._cur == 'pony' and q.y < HC - hy * 0.8)
    p.bone('tail.2', pts[2], pts[3], parent='tail.1', region=lambda q: p._cur == 'pony' and q.y < SHY - 0.12)
    finish(p, K, 1.6)


# ======================================================================= DADDY
def daddy():
    p = Person('prop_word_daddy')
    K = person(p, H=2.7, head=(0.58, 0.53, 0.52), hip=0.66, g=1.1, skin=DEEP, arms='hug')
    HC, hx, hy, hz, SHY, hip = [K[k] for k in ('HC', 'hx', 'hy', 'hz', 'SHY', 'hip')]
    hem = top(p, K, GREEN, sleeve=0.9, faces=1500)
    # a big friendly check: broad darker bands both ways
    band = lambda v, o: ((v + o) / 0.25) % 1 < 0.32
    p.paint_fn(lambda q, n: band(q.y, 0.0) != band(q.x, 1.0 + 0.04), GREEN_D)
    p.paint_fn(lambda q, n: band(q.y, 0.0) and band(q.x, 1.0 + 0.04), LEAF)
    p.paint_fn(lambda q, n: q.y < hem + 0.045 and abs(q.x) < 0.55, GREEN_D)
    bottoms(p, K, SLATE, trim=SLATE_D)
    shoes(p, K, SHOE_BROWN)
    # shirt collar points and a row of buttons
    p.layer('bits', base=WHITE, voxel=0.0075, target_faces=520, quadriflow=False)
    for k in range(3):
        p.blob((0, SHY - 0.2 - 0.17 * k, K['front'](SHY - 0.2 - 0.17 * k) + 0.005), (0.042, 0.042, 0.026), group='b')
    # short hair swept up at the front
    hair_shell(p, K, HAIR_INK, drop=0.15, opening=(0.9, 0.8), puff=0.05)
    p.layer('fringe', base=HAIR_INK, voxel=0.013, target_faces=900)
    lock(p, K, [(48, 0.62), (24, 0.8), (-6, 0.86), (-36, 0.72)], [0.09, 0.15, 0.16, 0.05], group='f0', lift=0.06)
    lock(p, K, [(56, 0.7), (30, 0.95), (-20, 0.99), (-60, 0.8)], [0.09, 0.14, 0.15, 0.05], group='f1', lift=0.05)
    p.rigid['fringe'] = 'head'
    # a soft full beard: the jaw a little bigger than the chin, cut away round the smile and cheeks
    p.layer('beard', base=HAIR_INK, voxel=0.013, target_faces=1000)
    p.blob((0, HC - hy * 0.46, 0.05), (hx * 1.0, hy * 0.7, hz * 1.02), group='beard')
    Rf, fcy, ex, ey, my = face_pts(K)
    p.cut_ell((0, my + 0.12, hz * 0.95), (hx * 0.76, 0.27, 0.66))
    p.cut_ell((0, HC + 0.5, 0), (1.2, 0.52, 1.2))
    p.rigid['beard'] = 'head'
    rig(p, K)
    finish(p, K, 1.7)


# ======================================================================= GRANDMA
def grandma():
    p = Person('prop_word_grandma')
    K = person(p, H=2.45, head=(0.59, 0.53, 0.52), hip=0.5, g=1.18, skin=LIGHT, arms='down')
    HC, hx, hy, hz, SHY, hip = [K[k] for k in ('HC', 'hx', 'hy', 'hz', 'SHY', 'hip')]
    top(p, K, PURPLE, trim=PURPLE_D, sleeve=0.92, hem=hip + 0.24)
    p.paint_fn(lambda q, n: n.z > 0.2 and abs(q.x) < 0.085 and q.y > hip + 0.2 and p.owner(p.S(q)) == 'body', WHITE)
    shoes(p, K, PURPLE_D)
    p.layer('skirt', base=ROSE, voxel=0.014, target_faces=1000)
    p.lathe(rounded([(0, 0.26), (0.56, 0.26), (0.47, hip + 0.3), (0.0, hip + 0.3)], 0.07, n=3), scale=(1, 0.86), seg=44)
    p.cut_cone((0, -0.1, 0.0), (0, hip + 0.1, 0.0), 0.48, 0.4)
    p.paint_fn(lambda q, n: 0.36 < q.y < 0.42, WHITE)
    p.inside(ROSE_D)
    p.layer('bits', base=YELLOW, voxel=0.0075, target_faces=520, quadriflow=False)
    for k in range(3):
        p.blob((0.135, SHY - 0.22 - 0.16 * k, K['front'](SHY - 0.22 - 0.16 * k) - 0.012), (0.045, 0.045, 0.03), group='b')
    for k in range(9):                                            # a string of pearls
        a = math.radians(-64 + 16 * k)
        p.blob((0.235 * math.sin(a), SHY + 0.02 - 0.075 * math.cos(a), 0.235 * math.cos(a) + 0.03), (0.042, 0.042, 0.042), group='pearl%d' % (k % 2))
    p.paint_group(['pearl0', 'pearl1'], WHITE)
    # grey hair: soft waves off a centre parting and a round bun
    hair_shell(p, K, HAIR_GREY, puff=0.065, low=0.04)
    p.blob((0, HC + hy + 0.15, -0.08), (0.23, 0.2, 0.22), group='bun')
    p.layer('fringe', base=HAIR_GREY, voxel=0.012, target_faces=900)
    for s in (-1, 1):
        lock(p, K, [(s * 3, 0.93), (s * 30, 0.76), (s * 56, 0.46), (s * 78, 0.1)], [0.08, 0.145, 0.13, 0.05], group='f%d' % s, lift=0.035)
    p.rigid['fringe'] = 'head'
    # round golden glasses round the eyes
    p.layer('glasses', base=0xb5702a, voxel=0.0075, target_faces=900)
    Rf, fcy, EX, ey, my = face_pts(K)
    ez = hz * math.sqrt(1 - (EX / hx) ** 2) + 0.055
    for s in (-1, 1):
        p.ring((s * EX, ey, ez), 0.155, 0.024, rot=(90, s * 14, 0), seg=32, rseg=8)
        p.tube([(s * (EX + 0.15), ey, ez - 0.05), (s * (hx + 0.015), ey - 0.01, 0.12)], 0.02, rseg=6)
    p.tube([(-EX + 0.15, ey + 0.02, ez + 0.03), (0, ey + 0.05, ez + 0.05), (EX - 0.15, ey + 0.02, ez + 0.03)], 0.022, rseg=6)
    p.rigid['glasses'] = 'head'
    rig(p, K)
    finish(p, K, 1.6)


# ======================================================================= GRANDPA
def grandpa():
    p = Person('prop_word_grandpa')
    K = person(p, H=2.55, head=(0.59, 0.53, 0.52), hip=0.6, g=1.14, skin=LIGHT, arms='down')
    HC, hx, hy, hz, SHY, hip = [K[k] for k in ('HC', 'hx', 'hy', 'hz', 'SHY', 'hip')]
    top(p, K, CREAM, trim=CREAM_D, sleeve=0.9, hem=hip + 0.24)
    bottoms(p, K, BROWN, trim=BROWN_D)
    p.ring((0, hip + 0.27, 0.0), 0.4, 0.05, scale=(1, 0.84), seg=36, rseg=8)             # a high waistband
    shoes(p, K, SHOE_BROWN)
    p.layer('hair', base=HAIR_GREY, voxel=0.012, target_faces=900)
    for s in (-1, 1):
        for y, z, r in ((0.1, -0.02, 0.12), (-0.02, -0.16, 0.15), (0.1, -0.24, 0.15)):
            p.blob((s * (hx + 0.0), HC + y, z), (r * 0.8, r, r), group='side%d' % s)
    p.blob((0, HC - 0.03, -hz + 0.03), (hx * 0.85, 0.2, 0.13), group='back')
    # a big grey moustache: two fat commas under the nose, above the smile
    p.layer('tache', base=mix(HAIR_GREY, GREY_D, 0.35), voxel=0.009, target_faces=700)
    Rf, fcy, ex, ey, mt = face_pts(K)
    y0 = fcy - 0.105
    for s in (-1, 1):
        p.curve([(s * 0.03, y0 + 0.005, hz + 0.015), (s * 0.13, y0 - 0.01, hz + 0.0), (s * 0.24, y0 - 0.045, hz - 0.045), (s * 0.33, y0 - 0.005, hz - 0.1)], [0.055, 0.072, 0.058, 0.02], group='t%d' % s, per=7)
    # the flat cap: a wide soft crown pulled down over a stubby peak
    p.layer('cap', base=BROWN, voxel=0.013, target_faces=1100)
    p.blob((0, HC + hy * 0.68, 0.02), (hx + 0.07, 0.23, hz + 0.09), rot=(8, 0, 0), group='crown')
    p.blob((0, HC + hy * 0.5, -0.03), (hx + 0.05, 0.16, hz + 0.05), group='crown')
    p.blob((0, HC + hy * 0.47, hz + 0.06), (0.4, 0.05, 0.19), rot=(14, 0, 0), group='peak')
    p.blob((0, HC + hy * 0.68 + 0.235, 0.0), (0.06, 0.035, 0.06), group='btn')
    p.paint_group(['peak', 'btn'], BROWN_D)
    p.cut_ell((0, HC - 0.06, 0), (hx + 0.02, hy * 0.8, hz + 0.01))
    # red braces clipped to the waistband
    p.layer('braces', base=RED, voxel=0.011, target_faces=900)
    F = K['front']
    for s in (-1, 1):
        pts = [(s * 0.21, y, F(y) - 0.012 - 0.1 * x2) for y, x2 in ((hip + 0.33, 0.1), (hip + 0.5, 0.1), ((hip + SHY) / 2 + 0.15, 0.1), (SHY - 0.12, 0.12))]
        p.curve(pts + [(s * 0.2, SHY + 0.015, 0.08), (s * 0.19, SHY - 0.05, -0.2)], [0.052] * 6, group='br%d' % s, per=7)
    p.layer('clips', base=YELLOW, voxel=0.0075, target_faces=260)
    for s in (-1, 1):
        p.blob((s * 0.21, hip + 0.31, F(hip + 0.33) + 0.02), (0.065, 0.055, 0.035), group='c%d' % s)
    p.rigid.update(hair='head', tache='head', cap='head')
    rig(p, K, mouthY=-0.05)
    finish(p, K, 1.6)


# ======================================================================= DOCTOR
def doctor():
    p = Person('prop_word_doctor')
    K = person(p, H=2.6, head=(0.58, 0.52, 0.51), hip=0.62, g=1.0, skin=MID, arms=(0.62, 0.98, 0.16))
    HC, hx, hy, hz, SHY, hip = [K[k] for k in ('HC', 'hx', 'hy', 'hz', 'SHY', 'hip')]
    p.layer('under', base=SKY, voxel=0.015, target_faces=500)                          # the sky top under the coat
    for q, sz in K['torso'][:2]:
        p.blob(q, tuple(v + 0.015 for v in sz), group='body')
    bottoms(p, K, SLATE, trim=SLATE_D)
    shoes(p, K, WHITE, sole=GREY)
    # the white coat: long and open at the front, sleeves with cuffs, two pockets, a turned collar
    p.layer('coat', base=WHITE, voxel=0.015, target_faces=1900)
    p.lathe(rounded([(0, 0.4), (0.5, 0.4), (0.44, hip + 0.2), (0.385, SHY - 0.2), (0.24, SHY + 0.0), (0, SHY + 0.0)], 0.08, n=3), scale=(1, 0.86), seg=44)
    for s, n in SIDES:
        p.capsule(tuple(K['sh' + n]), tuple(K['sh' + n].lerp(K['wrist' + n], 0.92)), 0.14, r2=0.13, group='arm' + n)
        cuff(p, K, n, 0.92, 0.146, 'arm' + n)
    p.cut_cone((0, 0.0, 0.0), (0, hip + 0.3, 0.0), 0.43, 0.37)
    p.cut_ell((0, hip + 0.36, 0.5), (0.155, 0.88, 0.42))
    p.inside(WHITE_D)
    p.layer('bits', base=GREY_L, voxel=0.008, target_faces=700, quadriflow=False)
    for s in (-1, 1):
        p.sticker(rounded([(-0.085, -0.075), (0.085, -0.075), (0.085, 0.075), (-0.085, 0.075)], 0.03, n=2, closed=True), (s * 0.29, hip + 0.1), onto='coat', thick=0.035, lift=0.012, step=0.03)
    # stethoscope: a fat tube round the neck, a red disc on the chest
    p.layer('steth', base=SLATE, voxel=0.0085, target_faces=800)
    U = [(-0.17, SHY - 0.46, 0.38), (-0.2, SHY - 0.26, 0.37), (-0.22, SHY - 0.05, 0.25), (-0.18, SHY + 0.05, 0.02), (0, SHY + 0.07, -0.16),
         (0.18, SHY + 0.05, 0.02), (0.22, SHY - 0.05, 0.25), (0.2, SHY - 0.24, 0.37)]
    p.curve(U, [0.036] * 8, group='u', per=9)
    p.blob((0.2, SHY - 0.28, 0.375), (0.05, 0.055, 0.045), group='tip')
    p.layer('disc', base=RED, voxel=0.008, target_faces=300)
    p.blob((-0.165, SHY - 0.5, 0.4), (0.1, 0.1, 0.045), group='d')
    p.paint('dc', (-0.165, SHY - 0.5, 0.45), (0.055, 0.055, 0.03), WHITE)
    # the doctor's bag with a red cross, in her right hand
    p.layer('bag', base=WHITE, voxel=0.011, target_faces=800)
    h = K['handR']
    bc = h + Vector((0.09, -0.4, 0.1))
    p.box(tuple(bc), (0.29, 0.21, 0.14), bevel=0.09)
    p.curve([tuple(bc + Vector(q)) for q in ((-0.11, 0.18, 0), (-0.1, 0.33, 0), (0.0, 0.38, 0), (0.1, 0.33, 0), (0.11, 0.18, 0))], [0.036] * 5, group='hd', per=6)
    p.paint_fn(lambda q, n: q.y > bc.y + 0.205, SLATE)
    p.layer('cross', base=RED, voxel=0.007, target_faces=260, quadriflow=False)
    a, b = 0.042, 0.125
    cr = [(-a, b), (a, b), (a, a), (b, a), (b, -a), (a, -a), (a, -b), (-a, -b), (-a, -a), (-b, -a), (-b, a), (-a, a)]
    p.sticker(rounded(cr, 0.014, n=2, closed=True), (bc.x, bc.y - 0.01), onto='bag', thick=0.03, lift=0.01, step=0.02)
    # an ink bob: a full shell with a straight soft fringe, curling in at the jaw
    hair_shell(p, K, HAIR_INK, low=0.16, puff=0.075, back=0.02, opening=(0.84, 0.84))
    for s in (-1, 1):
        p.curve([(s * (hx + 0.0), HC + 0.1, -0.02), (s * (hx + 0.06), HC - 0.2, 0.04), (s * (hx - 0.03), HC - 0.46, 0.14)], [0.12, 0.155, 0.07], group='bob%d' % s, per=7)
    p.layer('fringe', base=HAIR_INK, voxel=0.012, target_faces=900)
    for k, a in enumerate((-46, -16, 16, 46)):
        lock(p, K, [(a * 0.3, 0.94), (a * 0.85, 0.72), (a * 1.05, 0.44)], [0.1, 0.125, 0.07], group='f%d' % (k % 2), lift=0.035)
    p.rigid.update(bag='arm.R', cross='arm.R', fringe='head')
    rig(p, K)
    finish(p, K, 1.8)


# ======================================================================= QUEEN
def queen():
    p = Person('prop_word_queen')
    K = person(p, H=2.35, head=(0.58, 0.52, 0.51), hip=0.55, g=0.98, skin=DEEP, arms=(0.62, 0.86, 0.2))
    HC, hx, hy, hz, SHY, hip = [K[k] for k in ('HC', 'hx', 'hy', 'hz', 'SHY', 'hip')]
    top(p, K, PURPLE, trim=WHITE, sleeve=0.92, collar=False, faces=900)
    # the long bell gown with a gold sash and a thick ermine hem
    p.layer('gown', base=PURPLE, voxel=0.015, target_faces=1100)
    p.lathe(rounded([(0, 0.02), (0.76, 0.02), (0.66, 0.36), (0.44, hip + 0.18), (0.38, hip + 0.34), (0.0, hip + 0.34)], 0.1, n=4), scale=(1, 0.88), seg=48)
    p.ring((0, hip + 0.3, 0.01), 0.355, 0.055, scale=(1, 0.87), seg=36, rseg=8)
    p.paint_fn(lambda q, n: q.y > hip + 0.245, YELLOW)
    p.paint_fn(lambda q, n: q.y < hip + 0.2 and abs(q.x) < 0.09 + 0.2 * (hip + 0.2 - q.y) and q.z > 0, PURPLE_L)     # a paler front panel
    p.layer('ermine', base=WHITE, voxel=0.012, target_faces=1300)
    p.ring((0, 0.1, 0.0), 0.755, 0.1, scale=(1, 0.88), seg=48, rseg=12)
    p.ring((0, SHY - 0.03, 0.01), 0.25, 0.095, scale=(1, 0.9), seg=36, rseg=10)
    def spot(q, n):
        a = math.atan2(q.x, q.z / 0.88)
        if q.y < 0.3:
            u = a / TAU * 14 + 0.5
            return abs(u - round(u)) * 0.34 < 0.042 and abs(q.y - 0.12) < 0.05
        u = a / TAU * 9 + 0.5
        return abs(u - round(u)) * 0.2 < 0.032 and abs(q.y - SHY + 0.03) < 0.045
    p.paint_fn(spot, INK)
    hair_shell(p, K, HAIR_BROWN, low=0.2, puff=0.07, back=0.03)
    for s in (-1, 1):
        p.curve([(s * (hx + 0.0), HC + 0.1, -0.04), (s * (hx + 0.07), HC - 0.18, 0.02), (s * (hx + 0.06), HC - 0.46, 0.1), (s * (hx + 0.12), HC - 0.6, 0.12)], [0.12, 0.16, 0.14, 0.05], group='hs%d' % s, per=7)
    p.layer('fringe', base=HAIR_BROWN, voxel=0.012, target_faces=800)
    for s in (-1, 1):
        lock(p, K, [(s * 3, 0.9), (s * 28, 0.74), (s * 54, 0.48), (s * 74, 0.14)], [0.08, 0.13, 0.12, 0.05], group='f%d' % s, lift=0.03)
    # the big gold crown sitting on her hair
    p.layer('crown', base=YELLOW, voxel=0.011, target_faces=1500)
    CY, R0 = HC + hy * 0.72, 0.4
    p.lathe(rounded([(R0 - 0.07, CY), (R0 + 0.035, CY), (R0 + 0.05, CY + 0.2), (R0 - 0.04, CY + 0.2)], 0.03, n=2), seg=48, closed=True)
    tips = []
    for k in range(6):
        a = k / 6 * TAU
        for t in range(9):
            u = t / 8
            rr = R0 + 0.01 + u * 0.05
            p.blob((math.sin(a) * rr, CY + 0.16 + u * 0.32, math.cos(a) * rr), (0.17 * (1 - u) + 0.035, 0.06, 0.045), rot=(0, math.degrees(a), 0), group='pt')
        tips.append((math.sin(a) * (R0 + 0.06), CY + 0.52, math.cos(a) * (R0 + 0.06)))
    p.paint_fn(lambda q, n: q.y < CY + 0.045, YELLOW_D)
    p.layer('gems', base=RED, voxel=0.0085, target_faces=900)
    for k, q in enumerate(tips):
        p.blob(q, (0.065, 0.065, 0.065), group='pearl')
        a = k / 6 * TAU
        p.blob((math.sin(a) * (R0 + 0.045), CY + 0.115, math.cos(a) * (R0 + 0.045)), (0.06, 0.065, 0.032), rot=(0, math.degrees(a), 0), group='g%d' % (k % 2))
    p.paint_group('pearl', WHITE)
    p.paint_group('g1', BLUE)
    # a short gold sceptre in her right hand
    p.layer('sceptre', base=YELLOW, voxel=0.01, target_faces=700)
    h = K['handR']
    p.capsule(tuple(h + Vector((0.0, -0.3, 0.05))), tuple(h + Vector((0.02, 0.34, 0.05))), 0.05, group='rod')
    p.ring(tuple(h + Vector((0.02, 0.32, 0.05))), 0.07, 0.035, seg=20, rseg=8)
    p.blob(tuple(h + Vector((0.02, 0.48, 0.05))), (0.13, 0.13, 0.13), group='orb')
    p.paint_group('orb', RED)
    p.rigid.update(sceptre='arm.R', crown='head', gems='head', fringe='head', gown='body')
    rig(p, K)
    K['H'] = 2.8
    finish(p, K, 1.8)


MODELS = dict(prop_word_baby=baby, prop_word_girl=girl, prop_word_boy=boy, prop_word_mummy=mummy, prop_word_daddy=daddy,
              prop_word_grandma=grandma, prop_word_grandpa=grandpa, prop_word_doctor=doctor, prop_word_queen=queen)
# creature budget (11,000) rather than VOCAB.md's older 6,500-7,500: clean hair and hems need it
BUDGETS = {k: 9000 for k in MODELS}
run_models(MODELS, BUDGETS, ONLY)
