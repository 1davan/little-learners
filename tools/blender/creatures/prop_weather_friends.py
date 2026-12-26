"""The four weather friends and the thirsty flower (Weather maker, Snow Island), one clay family:
  prop_weather_cloud   the rain cloud: wide, soft blue belly, flat underneath (rain leaves there)
  prop_weather_snow    the snow cloud: rounder, white, in a knitted bobble hat (layer 'hat')
  prop_weather_wind    a puff of wind: round cheeks, and a curl of air (bone 'swirl': turn about y to stream either way)
  prop_weather_sun     a warm ball; layer 'rays' (turn it about z)
  prop_weather_flower  stands on y = 0; bones stem1..3, head (petals and face), petal0..8 (hinge at the disc), leafL/R
All but the flower are centred on the origin, facing +z, about 3.6 / 3.0 / 3.4 / 3.4 wide. ONLY=cloud,sun builds some."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from snowkit import *
clay.BOX = (arr([-2.7, -1.9, -1.3]), arr([2.7, 2.1, 1.3]))
ONLY = [k for k in os.environ.get('ONLY', '').split(',') if k]


def start(name, base, outline=0.03):
    c = Snow('prop_weather_' + name, base=base)
    c.extras.update(outline=outline)
    c.bone('body', (0, -0.6, 0), (0, 0.6, 0))
    return c


def flat_below(f, y, k=0.3):
    return sub(k, f, lambda P: P[:, 1] - y)


def cloud():
    c = start('cloud', 0xf3f8ff)
    F = U(0.15, ell((0.02, 0.06, 0), (1.12, 0.86, 0.78)), ell((-1.04, -0.16, 0.02), (0.74, 0.60, 0.60)), ell((1.10, -0.14, 0.02), (0.76, 0.64, 0.60)),
          ell((-0.66, 0.52, -0.12), (0.56, 0.54, 0.50)), ell((0.60, 0.60, -0.12), (0.62, 0.58, 0.52)), ell((-0.02, 0.78, -0.18), (0.52, 0.46, 0.46)),
          ell((-1.66, -0.36, 0), (0.40, 0.36, 0.40)), ell((1.72, -0.35, 0), (0.40, 0.36, 0.40)))
    F = flat_below(F, -0.66, 0.30)
    c.shade = under(0.95, tint=(0.40, 0.60, 0.93), top=0.22, low=-0.62)
    c.part('puff', F, bones='body', voxel=0.045, tris=5000)
    c.fit_face(F, -0.04, 0.8, lift=0.012, eyeX=0.4, eyeY=0.1, eyeSize=1.12, bone='body')
    c.anchor('hat', (0, 1.0, 0), bone='body')
    c.build()


def snow():
    c = start('snow', 0xffffff)
    F = U(0.15, ell((0, 0.08, 0), (1.0, 0.94, 0.78)), ell((-0.94, -0.2, 0), (0.66, 0.6, 0.58)), ell((0.94, -0.2, 0), (0.66, 0.6, 0.58)),
          ell((-0.78, 0.38, -0.12), (0.5, 0.48, 0.46)), ell((0.78, 0.38, -0.12), (0.5, 0.48, 0.46)), ell((0.0, -0.36, 0.0), (0.8, 0.5, 0.6)))
    F = flat_below(F, -0.74, 0.3)
    c.shade = under(0.8, tint=(0.66, 0.66, 0.96), top=0.1, low=-0.7)
    c.part('puff', F, bones='body', voxel=0.048, tris=4200)
    c.fit_face(F, -0.1, 0.76, lift=0.012, eyeX=0.4, eyeY=0.08, eyeSize=1.12, bone='body')
    # the hat: a ribbed cuff, a soft knitted dome with two stripes, a fat bobble, a little to one side
    c.layer('hat', base=0x4a90e2)
    HY = 0.70
    T = rot((0, 0, -9))
    loc = lambda P: (P - arr([0.06, HY, -0.02])) @ T
    def dome(P):
        q = loc(P); a = np.arctan2(q[:, 0], q[:, 2])
        d = ell((0, 0.02, 0), (0.70, 0.78, 0.60))(q)
        return np.maximum(d + 0.012 * np.cos(a * 20) * step(0.72, 0.4, q[:, 1]), 0.02 - q[:, 1]) * 0.9
    band = lambda y0, y1: (lambda P, N: np.maximum(y0 - loc(P)[:, 1], loc(P)[:, 1] - y1))
    c.part('dome', dome, bones='body', voxel=0.034, tris=1900, paints=[(0xffffff, band(0.30, 0.42), 0.05), (0xff7a86, band(0.52, 0.62), 0.05)])
    def cuff(P):
        q = loc(P); a = np.arctan2(q[:, 0], q[:, 2])
        r = np.hypot(q[:, 0] / 0.70, q[:, 2] / 0.60)
        d = np.hypot((r - 1) * 0.65, np.maximum(np.abs(q[:, 1] - 0.03) - 0.075, 0)) - 0.095
        return (d + 0.013 * np.cos(a * 26)) * 0.85
    c.part('cuff', cuff, bones='body', voxel=0.032, tris=1700, base=0xf4f8ff)
    pom = arr([0.06, HY, -0.02]) + T @ arr([0, 0.86, 0])
    def bob(P):
        q = P - pom
        n = np.linalg.norm(q, axis=1) + 1e-6
        d = q / n[:, None]
        return (n - 0.2 - 0.016 * (np.sin(d[:, 0] * 15) * np.sin(d[:, 1] * 15) * np.sin(d[:, 2] * 15 + 1))) * 0.85
    c.part('bobble', bob, bones='body', voxel=0.028, tris=700, base=0xffffff)
    c.layer('skin')
    c.build()


def wind():
    c = start('wind', 0xe4fbf6)
    TEAL, DEEP = 0x9fe0dc, 0x6cc9cc
    c.bone('swirl', (0, -0.1, -0.05), (0, 0.6, -0.05), parent='body')
    HEAD = U(0.2, ell((0, 0, 0), (0.98, 0.86, 0.72)), ell((-0.56, -0.26, 0.16), (0.46, 0.42, 0.44)), ell((0.56, -0.26, 0.16), (0.46, 0.42, 0.44)))
    c.shade = under(0.55, tint=(0.45, 0.80, 0.86), top=0.1, low=-0.8)
    c.part('head', HEAD, bones='body', voxel=0.044, tris=2600, paints=[(0xffb9c0, both_p(disc((0.66, -0.26), (0.0, 0.0))))][:0])
    # the curl of air: leaves the back of the head, sweeps out and rolls up on itself
    tail = [(-0.45, -0.5, -0.32), (0.45, -0.66, -0.34), (1.25, -0.6, -0.3), (1.92, -0.2, -0.26), (1.86, 0.42, -0.24), (1.36, 0.5, -0.22), (1.16, 0.12, -0.2), (1.44, -0.02, -0.2)]
    c.part('tail', tube(tail, [0.3, 0.34, 0.3, 0.26, 0.21, 0.16, 0.12, 0.07], 60), bones='swirl', voxel=0.036, tris=1700, base=TEAL)
    quiff = [(-0.5, 0.52, -0.25), (0.05, 0.86, -0.26), (0.68, 1.02, -0.26), (1.08, 0.8, -0.25), (0.98, 0.5, -0.25), (0.74, 0.6, -0.25)]
    c.part('quiff', tube(quiff, [0.24, 0.3, 0.24, 0.18, 0.13, 0.07], 48), bones='swirl', voxel=0.034, tris=1300, base=DEEP)
    c.fit_face(HEAD, 0.04, 0.72, lift=0.012, eyeX=0.38, eyeY=0.12, eyeSize=1.15, bone='body')
    c.build()


def sun():
    c = start('sun', 0xffd23c)
    F = ell((0, 0, 0), (1.12, 1.1, 0.8))
    c.shade = under(0.8, tint=(1.0, 0.76, 0.42), top=0.15, low=-0.75)
    c.part('ball', F, bones='body', voxel=0.05, tris=2400)
    c.fit_face(F, 0.0, 0.86, lift=0.012, eyeX=0.37, eyeY=0.1, eyeSize=1.12, cheekColor=0xff8f5a, bone='body')
    c.layer('rays', base=0xffa92e)
    c.bone('spin', (0, 0, -0.1), (0, 0.6, -0.1), parent='body')
    for k in range(12):
        a = k / 12 * math.tau
        long = k % 2 == 0
        d = arr([math.cos(a), math.sin(a), 0])
        r0, r1 = 1.02, 1.74 if long else 1.52
        w = 0.215 if long else 0.17
        pts = [tuple(d * (r0 + (r1 - r0) * t) + arr([0, 0, -0.1])) for t in (0, 0.33, 0.7, 1)]
        ray = tube(pts, [w * 0.92, w, w * 0.72, w * 0.3], 10)
        c.part('ray%d' % k, ray, bones='spin', voxel=0.036, tris=200, base=0xffa92e if long else 0xffc13a)
    c.layer('skin')
    c.build()


def flower():
    clay.BOX = (arr([-1.2, -0.2, -0.9]), arr([1.2, 2.9, 1.2]))
    c = Snow('prop_weather_flower', base=0xff86a8)
    c.extras.update(outline=0.022)
    GREEN, LEAF = 0x58b44e, 0x6cc75c
    H = 1.5
    c.bone('body', (0, 0, 0), (0, 0.3, 0))
    c.bone('stem1', (0, 0.0, 0), (0, 0.5, 0), parent='body')
    c.bone('stem2', (0, 0.5, 0), (0, 1.0, 0), parent='stem1')
    c.bone('stem3', (0, 1.0, 0), (0, H, 0), parent='stem2')
    c.bone('head', (0, H, 0.02), (0, H + 0.6, 0.02), parent='stem3')
    def sw(P):
        y = P[:, 1]
        a = step(0.36, 0.64, y); b = step(0.86, 1.14, y)
        return {'stem1': (1 - a), 'stem2': a * (1 - b), 'stem3': b}
    c.part('stem', tube([(0, -0.08, 0), (0, 0.5, 0), (0, 1.0, 0), (0, H + 0.02, 0)], [0.085, 0.07, 0.066, 0.07], 30), bones=sw, voxel=0.026, tris=700, base=GREEN)
    for s, n in ((-1, 'L'), (1, 'R')):
        y0 = 0.16 if s < 0 else 0.3
        c.bone('leaf' + n, (0, y0, 0), (s * 0.4, y0 + 0.2, 0.04), parent='stem1')
        L = Leaf([(s * 0.02, y0, 0.0), (s * 0.24, y0 + 0.17, 0.04), (s * 0.5, y0 + 0.24, 0.07), (s * 0.74, y0 + 0.16, 0.1)], [0.05, 0.15, 0.14, 0.03], [0.04, 0.045, 0.04, 0.02], face=(0, 0.7, 0.7), dish=0.02)
        c.part('leaf' + n, L, bones='leaf' + n, voxel=0.024, tris=420, base=LEAF)
    # the disc: a soft golden button with the face
    CY, CZ = H + 0.02, 0.14
    D = ell((0, CY, CZ), (0.43, 0.43, 0.2))
    c.part('disc', D, bones='head', voxel=0.028, tris=900, base=0xffcf4a)
    c.part('cup', U(0.04, ell((0, CY - 0.02, -0.06), (0.22, 0.24, 0.14))), bones='head', voxel=0.03, tris=300, base=GREEN)
    for k in range(9):
        a = math.pi / 2 + k / 9 * math.tau
        d, t = arr([math.cos(a), math.sin(a), 0]), arr([-math.sin(a), math.cos(a), 0])
        o = arr([0, CY, 0.04])
        z = arr([0, 0, 0.05 if k % 2 else -0.0])
        c.bone('petal%d' % k, tuple(o + d * 0.3), tuple(o + d * 0.8), parent='head')
        P = Leaf([tuple(o + d * r + z + arr([0, 0, h])) for r, h in ((0.24, 0.0), (0.45, 0.03), (0.68, 0.05), (0.88, 0.02))], [0.1, 0.185, 0.215, 0.1], [0.05, 0.06, 0.055, 0.035], face=(0, 0, 1), dish=0.02)
        c.part('petal%d' % k, P, bones='petal%d' % k, voxel=0.028, tris=360, base=0xff86a8 if k % 2 else 0xff9bb8)
    c.fit_face(D, CY, 0.4, lift=0.008, eyeX=0.4, eyeY=0.08, eyeSize=1.2, cheekColor=0xff9a6a)
    c.build()


for n, f in (('cloud', cloud), ('snow', snow), ('wind', wind), ('sun', sun), ('flower', flower)):
    if not ONLY or n in ONLY:
        f()
