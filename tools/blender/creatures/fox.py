import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from snowkit import *

# Red fox: russet, sharp where the cat is round. Tall wide-set ears with dark tips, white cheeks that end in points, a
# slim snout with a small dark nose, dark mittens and socks, and a huge bushy tail with a white tip that shows from the
# front. Tail: tail.1 .. tail.4 (springy).
FUR = 0xec6a35
DEEP = 0xc94f27       # back stripe of the tail
WHITE = 0xfff6ea
DARK = 0x5b3340       # ear tips, mittens, socks
INNER = 0xffc7a8
PAD = 0xd88f93
NOSE = 0x3b2a3a

c = Snow('fox', base=FUR)
c.shade = under(0.34, (0.78, 0.6, 0.72))
HY, R = 1.7, 0.62

# ---------- head: a wide wedge: broad brow, cheeks drawn out to points, a snout ----------
SKULL = U(0.2, ell((0, HY + 0.03, 0), (0.66, 0.53, 0.56)), both(ell((0.3, HY - 0.17, 0.04), (0.39, 0.3, 0.38))))
RUFF = both(tube([(0.42, HY - 0.1, 0.02), (0.68, HY - 0.17, 0.0), (0.92, HY - 0.29, -0.03)], [0.3, 0.19, 0.05], 16))
SNOUT = U(0.06, tube([(0, HY - 0.17, 0.36), (0, HY - 0.19, 0.6), (0, HY - 0.195, 0.75)], [0.235, 0.175, 0.125], 12), ell((0, HY - 0.235, 0.62), (0.175, 0.11, 0.15)))
EAR = Leaf([(0.4, HY + 0.24, -0.05), (0.53, HY + 0.57, -0.06), (0.64, HY + 0.93, -0.03)], [0.3, 0.205, 0.075], [0.13, 0.09, 0.062], face=(0.25, 0.05, 1), dish=0.055, dish_w=0.7)
HEAD = U(0.06, SKULL, SNOUT, RUFF, both(EAR))
def ear_weights(P):
    t = EAR.local(np.abs(P) * arr([1, 0, 0]) + P * arr([0, 1, 1]))[2]
    on = step(HY + 0.38, HY + 0.58, P[:, 1]) * step(0.2, 0.32, np.abs(P[:, 0]))
    k = step(0.4, 0.75, t)
    out = {'head': 1 - on}
    for s, n in ((-1, 'L'), (1, 'R')):
        m = on * (P[:, 0] * s > 0)
        out[f'ear.{n}.1'], out[f'ear.{n}.2'] = m * (1 - k), m * k
    return out
def tips(P, N):       # the dark top of each ear, front and back
    return HY + 0.75 + 0.1 * np.cos((np.abs(P[:, 0]) - 0.56) * 9) - P[:, 1]
def cheeks(P, N):     # white from the snout out along the cheeks, dipping under each eye
    x = np.abs(P[:, 0])
    line = np.interp(x, [0, 0.09, 0.2, 0.33, 0.45, 0.58, 0.75, 0.95], [-0.13, -0.12, -0.125, -0.15, -0.115, -0.03, 0.02, -0.08]) + HY
    return np.maximum(P[:, 1] - line, -0.02 - P[:, 2] - 0.12 * step(0.5, 0.8, x))
c.part('head', HEAD, bones=ear_weights, voxel=0.034, tris=2280, keep=(lambda P: P[:, 1] > HY + 0.4, 800), paints=[
    (WHITE, cheeks, 0.045), (DARK, tips, 0.045), (INNER, every(both_p(EAR.inner(0.56, 0.14, 0.7, 0.4)), off(SKULL, 0.03)), 0.04)])
c.part('nose', U(0.035, ell((0, HY - 0.14, 0.865), (0.075, 0.047, 0.05)), ell((0, HY - 0.17, 0.865), (0.036, 0.036, 0.04))), bones='head', voxel=0.018, tris=280, base=NOSE)

# ---------- body: slim, a pointed white bib ----------
BODY = U(0.28, ell((0, 0.62, 0.01), (0.445, 0.38, 0.41)), ell((0, 0.98, 0), (0.33, 0.31, 0.3)))
c.part('body', BODY, bones='body', voxel=0.044, tris=850, ao=[(HEAD, 0.16, 0.4)], paints=[(WHITE, Up(0.1, disc((0, 0.98), (0.25, 0.27)), disc((0, 0.7), (0.2, 0.27))), 0.05)])

# ---------- arms and legs, dipped in dark brown ----------
SH, ELB, WR = (0.385, 1.0, 0.04), (0.565, 0.78, 0.07), (0.665, 0.57, 0.14)
PAW = Frame((0.69, 0.51, 0.165), arr(WR) - arr(ELB), (0.1, 0.1, 1))
c.part('arm', U(0.06, tube([SH, ELB, WR], [0.13, 0.115, 0.105]), PAW.f(paw3(0.135, 0.135, 0.12, 0.057, 0.045))), bones='arm.R', mirror=True, voxel=0.03, tris=390,
       paints=[(DARK, PAW.p(lambda P, N: -0.16 - P[:, 1]))] + pads3(PAW, PAD, 0.135, 0.135, 0.029, (0.072, 0.056)))
FOOT = Frame((0.285, 0.0, 0.15), (0, 1, 0), (0.16, 0, 1))
c.part('leg', floor_flat(U(0.09, cone((0.245, 0.44, 0.02), (0.27, 0.16, 0.07), 0.17, 0.15), FOOT.f(foot3(0.17, 0.11, 0.225, 0.07)))), bones='leg.R', mirror=True,
       voxel=0.032, tris=480, ao=[(BODY, 0.1, 0.12)], paints=[(DARK, lambda P, N: P[:, 1] - 0.235)])

# ---------- the brush: thin at the root, very full, drawn out to a white point ----------
TAIL = [(0, 0.5, -0.32), (0.2, 0.42, -0.62), (0.5, 0.54, -0.82), (0.8, 0.85, -0.84), (0.95, 1.28, -0.74), (0.8, 1.72, -0.58)]
AT = along(TAIL)
def brush(P):
    t, _ = AT(P)
    return tube(TAIL, [0.085, 0.14, 0.24, 0.31, 0.24, 0.05])(P)
def tip(P, N):
    t, _ = AT(P)
    an = np.arctan2(P[:, 2] + 0.74, P[:, 0] - 0.92)
    return (0.715 + 0.035 * np.abs(((an / (2 * math.pi) * 6) % 1) * 2 - 1) - t) * 1.4
c.part('tail', brush, bones=chain_weights(TAIL, ['tail.1', 'tail.2', 'tail.3', 'tail.4']), voxel=0.038, tris=820, paints=[(WHITE, tip, 0.05)])

# ---------- rig ----------
c.bone('body', (0, 0.3, 0), (0, 1.18, 0))
c.bone('head', (0, 1.3, 0), (0, 2.3, 0), parent='body')
c.arm_bone(SH, PAW.at((0, 0.02, 0)))
for s, n in ((-1, 'L'), (1, 'R')):
    c.chain('ear.' + n, [(s * 0.41, HY + 0.3, -0.05), (s * 0.53, HY + 0.58, -0.05), (s * 0.64, HY + 0.92, -0.02)], 'head')
    c.bone('leg.' + n, (s * 0.27, 0.42, 0.04), (s * 0.29, 0.08, 0.2), parent='body')
Q = catmull(TAIL, 4)[0]
c.chain('tail', [tuple(q) for q in Q], 'body')
c.fit_face(HEAD, HY, R, lift=0.014, eyeSize=1.18, eyeX=0.4, eyeY=0.14, mouthY=-0.025)
PALM = PAW.at((0, 0, 0.12))
c.spots({'nose': (0, HY - 0.15), 'eye*': (0.4 * R, HY + 0.14 * R), 'mouth': (0, HY - 0.23), 'tummy': (0, 0.68), 'hand*': PALM, 'foot*': (0.3, 0.11),
         'ear*': (0.52, HY + 0.52), 'head': (0, HY + 0.44), 'cheek': (-0.58 * R, HY - 0.12 * R)})
c.extras['height'] = 2.45
c.build()
