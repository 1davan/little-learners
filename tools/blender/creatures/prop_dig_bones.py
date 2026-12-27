"""Dino dig: the bones. Every bone is sculpted over the finished dinosaur's own shapes (rex.py, trike.py, stego.py are read
and run up to their rig), a little inside its skin, so a skeleton put together from them has exactly the silhouette of the
dinosaur that wakes up from it, and the skin closes over the bones without one poking through.
All bones stand in the dinosaur's own space (feet on y = 0, facing +z), one layer each:
  trike_ / stego_ / rex_  + skull, back, tail, legF (rex: arms), legB, and for stego platesF, platesM, platesB
  *_rod     the brass rod inside the skeleton that carries the bones (hidden by the skin later)
  *_post    the pole from the rod down to the stone (sinks away when the dinosaur wakes)
  skin      an ammonite, the fossil set in the stone"""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from dinokit import *

BONE, BONE_D, HOLLOW = 0xfff0d2, 0xecd3a4, 0x8a6a50
PLATE, BRASS, BRASS_D = 0xffdda6, 0xc08a4e, 0x9a6a3c
here = os.path.dirname(os.path.abspath(__file__))


def shapes(kind):
    """the finished creature's shapes, by the names its own file gives them"""
    src = open(os.path.join(here, kind + '.py')).read().split('# ---------- rig')[0]
    ns = {'__file__': os.path.join(here, kind + '.py')}
    exec(compile(src, kind, 'exec'), ns)
    return ns


def smax(k, f, g):
    return sub(k, f, lambda P: -g(P))


def grow(f, d):
    return lambda P: f(P) - d


def shell(f, depth, half):
    """a skin `half` thick each way, lying `depth` under the surface of f"""
    return lambda P: np.abs(f(P) + depth) - half


def bands(coord, centres, half):
    cs = arr(centres)
    return lambda P: np.min(np.abs(coord(P)[:, None] - cs[None, :]), axis=1) - half


def beads(pts, ts, radii, spike=0.0, core=0.4, squash=0.72):
    """a chain of vertebrae: beads along a curve, each with a small knob on top"""
    C, _ = catmull(pts, 100)
    r = lambda t: float(soft_lerp(radii, arr([t * (len(radii) - 1)]))[0])
    fs = []
    for t in ts:
        i = int(t * 100)
        d = C[min(100, i + 2)] - C[max(0, i - 2)]; d /= np.linalg.norm(d)
        q, R = C[i], r(t)
        fr = Frame(tuple(q), tuple(d), (0, 1, 0.01) if abs(d[1]) < 0.8 else (0, 0.01, -1))
        fs.append(fr.f(ell((0, 0, 0), (R, R * squash, R))))
        if spike:
            fs.append(fr.f(ell((0, 0, R * (0.75 + spike * 0.5)), (R * 0.34, R * 0.42, R * (0.35 + spike)))))
    sub_pts = [tuple(C[int(k * 100)]) for k in np.linspace(ts[0], ts[-1], 7)]
    return U(0.035, tube(sub_pts, [max(0.03, r(k) * core) for k in np.linspace(ts[0], ts[-1], 7)]), *fs)


def leg(x, z, top, body, w=1.0, knee=0.03, reach=0.2, toes=3, spread=0.72, blade=(0.2, 0.15), bz=0.0):
    """a cartoon leg bone: hip knob, knee, ankle and three toes, with the shoulder (or hip) blade lying over the ribs"""
    r = 0.088 * w
    K = (x, top * 0.5, z + knee)
    A = (x, 0.15, z)
    f = U(0.05, tube([(x * 0.94, top, z), K], [r, r * 0.92], 6), tube([K, A], [r * 0.92, r * 0.82], 6),
          ell((x * 0.92, top + 0.02, z - 0.045), (r * 1.4, r * 1.3, r * 1.05)), ell((x * 0.92, top + 0.02, z + 0.05), (r * 1.4, r * 1.3, r * 1.05)),
          ell(K, (r * 1.32, r * 1.1, r * 1.34)), ell(A, (r * 1.35, r * 1.05, r * 1.35)))
    ts = []
    for i in range(toes):
        a = spread * (i - (toes - 1) / 2) / max(1, (toes - 1) / 2)
        d = arr((math.sin(a), 0, math.cos(a)))
        p, q = arr((x, 0.1, z)) + d * 0.09, arr((x, 0.072, z)) + d * (reach + 0.0)
        ts.append(U(0.02, tube([p, q], [r * 0.6, r * 0.62], 4), ell(q, (r * 0.76, r * 0.72, r * 0.9), (0, math.degrees(a), 0))))
    f = U(0.03, f, *ts)
    B = smax(0.035, shell(body, 0.062, 0.03), ell((x * 1.3, top + 0.16, z + bz), (0.34, blade[0], blade[1]), (14, 0, 0)))
    f = U(0.05, f, B)
    f = U(0.04, both(f), tube([(-x * 0.9, top + 0.03, z), (x * 0.9, top + 0.03, z)], [r * 0.6, r * 0.6], 4))
    return floor_flat(f, y=0.004, k=0.05)


def ribs(torso, coord, centres, half=0.036, keep=None, depth=0.115):
    f = smax(0.045, shell(torso, depth, 0.036), bands(coord, centres, half))
    return smax(0.05, f, keep) if keep else f


def skull(HEAD, eye, er, mouth, z0, nose, temple, ticks=(0.2, 0.5, 0.8), wide=0.013):
    """the head, a touch smaller, with big round eye holes, a nose hole, a hollow behind the cheek and a stitched smile"""
    base = grow(HEAD, -0.034)
    f = sub(0.05, sub(0.04, sub(0.05, base, both(ell(eye, er))), both(ell(*nose))), both(ell(*temple)))
    inside = lambda c, r, deep, more=0.02: solid(lambda P: np.maximum(both(ell(c, arr(r) + more))(P), base(P) + deep))
    def smile(P, N):
        line = np.abs(P[:, 1] - mouth(P)) - wide
        a = np.arctan2(np.abs(P[:, 0]), P[:, 2] - z0)
        d = np.min(np.abs(a[:, None] - arr(ticks)[None, :]), axis=1) * np.hypot(P[:, 0], P[:, 2] - z0)
        st = np.maximum(d - wide * 0.85, np.abs(P[:, 1] - mouth(P)) - 0.048)
        return np.maximum(np.minimum(line, st), np.maximum(z0 + 0.03 - P[:, 2], a - ticks[-1] - 0.16))
    return f, [(BONE_D, inside(temple[0], temple[1], 0.022), 0.04), (HOLLOW, inside(eye, er, 0.04), 0.035), (HOLLOW, inside(nose[0], nose[1], 0.022, 0.012), 0.03), (HOLLOW, smile, 0.024)]


def add(layer, name, f, tris, voxel=0.03, base=BONE, **k):
    c.layer_part(layer, name, f, 'body', base, voxel=voxel, tris=int(tris * 0.7), **k)


def rod(kind, line, drops, post, r=0.03):
    f = tube(line, [r] * len(line))
    for a, b in drops:
        f = U(0.02, f, tube([a, b], [r * 0.8, r * 0.8], 4))
    add(kind + '_rod', 'rod', f, 700, 0.022, BRASS)
    x, y, z = post
    p = U(0.03, tube([(x, 0.0, z), (x, y, z)], [0.042, 0.042], 4), ell((x, 0.01, z), (0.17, 0.05, 0.17)), ell((x, y, z), (0.066, 0.05, 0.066)))
    add(kind + '_post', 'post', floor_flat(p, 0.0, 0.02), 500, 0.024, BRASS, paints=[(BRASS_D, lambda P, N: P[:, 1] - 0.062)])


c = Dino('prop_dig_bones', base=BONE)
c.extras['outline'] = 0.024
c.bone('body', (0, 0, 0), (0, 1, 0))

# ==================== trike ====================
S = shapes('trike'); HY, HZ = S['HY'], S['HZ']; HEAD, BODY, TORSO, TAIL = S['HEAD'], S['BODY'], S['TORSO'], S['TAIL']
f, pt = skull(HEAD, (0.36, HY + 0.12, HZ + 0.26), (0.18, 0.17, 0.2), lambda P, HY=HY, HZ=HZ: HY - 0.25 + 0.5 * np.maximum(0, 0.5 - (P[:, 2] - HZ)) ** 1.6, HZ + 0.05,
              ((0.13, HY - 0.06, HZ + 0.72), (0.055, 0.042, 0.07)), ((0.6, HY - 0.12, HZ + 0.0), (0.11, 0.12, 0.11)))
FR = S['FR']
hole = both(ell((0.4, 0.2, 0.0), (0.18, 0.2, 0.5), (0, 0, -28)))          # the two round windows of a triceratops frill
frill = sub(0.03, sub(0.05, grow(S['FRILL'], -0.02), FR.f(hole)), grow(HEAD, -0.05))
add('trike_skull', 'head', f, 2000, 0.032, paints=pt, ao=[(S['FRILL'], 0.12, 0.2)])
add('trike_skull', 'frill', frill, 1300, 0.032, ao=[(HEAD, 0.14, 0.28)], paints=[(BONE_D, FR.p(S['panel']))])
add('trike_skull', 'horn', both(grow(S['BROWH'], -0.012)), 460, 0.028, base=PLATE)
add('trike_skull', 'nosehorn', tube([S['NB'], S['NB'] + (0, 0.1, 0.06), S['NB'] + (0, 0.155, 0.12)], [0.088, 0.068, 0.04], 12), 200, 0.024, base=PLATE)
SP = [(0, 1.16, 0.3), (0, 1.22, 0.0), (0, 1.235, -0.4), (0, 1.17, -0.8), (0, 0.98, -1.06)]
back = U(0.04, beads(SP, [0.02, 0.18, 0.34, 0.5, 0.66, 0.82, 0.98], [0.1, 0.112, 0.112, 0.105, 0.095], spike=0.25),
         ribs(TORSO, lambda P: P[:, 2] + 0.22 * (P[:, 1] - 0.8), [0.2, 0.0, -0.2, -0.4, -0.6, -0.8], keep=lambda P: 0.52 + 0.1 * np.abs(P[:, 2] + 0.3) - P[:, 1]))
add('trike_back', 'back', back, 3200, 0.026)
add('trike_tail', 'tail', beads(TAIL, [0.18, 0.33, 0.48, 0.63, 0.78, 0.93], [0.17, 0.155, 0.115, 0.07, 0.045], spike=0.2), 1100, 0.024)
add('trike_legF', 'leg', leg(0.34, 0.1, 0.62, BODY), 2400, 0.026)
add('trike_legB', 'leg', leg(0.36, -0.84, 0.66, BODY, w=1.08, knee=0.05, blade=(0.17, 0.24), bz=0.06), 2400, 0.026)
rod('trike', [(0, HY, HZ - 0.1), (0, 1.17, 0.3), (0, 1.235, -0.4), (0, 0.98, -1.06), (0.02, 0.76, -1.24)],
    [((0, 1.2, 0.1), (0, 0.65, 0.1)), ((0, 1.16, -0.84), (0, 0.69, -0.84))], (0, 1.2, -0.38))

# ==================== stego ====================
S = shapes('stego'); HY, HZ = S['HY'], S['HZ']; HEAD, BODY, TORSO, TAIL = S['HEAD'], S['BODY'], S['TORSO'], S['TAIL']
f, pt = skull(HEAD, (0.33, HY + 0.1, HZ + 0.2), (0.165, 0.155, 0.18), lambda P, HY=HY, HZ=HZ: HY - 0.215 + 0.5 * np.maximum(0, 0.42 - (P[:, 2] - HZ)) ** 1.6, HZ + 0.03,
              ((0.115, HY - 0.05, HZ + 0.6), (0.05, 0.036, 0.07)), ((0.5, HY - 0.06, HZ - 0.1), (0.1, 0.12, 0.1)))
add('stego_skull', 'head', f, 2100, 0.03, paints=pt)
SP = [(0, 1.04, 0.42), (0, 1.16, 0.16), (0, 1.31, -0.18), (0, 1.36, -0.5), (0, 1.26, -0.86), (0, 1.06, -1.12)]
add('stego_back', 'back', U(0.04, beads(SP, [0.02, 0.16, 0.3, 0.44, 0.58, 0.72, 0.86, 0.99], [0.09, 0.1, 0.108, 0.108, 0.1, 0.092], spike=0.0),
    ribs(TORSO, lambda P: P[:, 2] + 0.2 * (P[:, 1] - 0.9), [0.26, 0.06, -0.14, -0.34, -0.54, -0.74, -0.94], keep=lambda P: 0.52 + 0.12 * np.abs(P[:, 2] + 0.35) - P[:, 1])), 3400, 0.026)
q_, d_ = S['cur'], []
spk = []
for (t, s) in ((0.8, 1), (0.8, -1), (0.95, 1), (0.95, -1)):
    q = q_[int(t * 100)]; d = q_[min(100, int(t * 100) + 3)] - q_[int(t * 100) - 3]; d /= np.linalg.norm(d)
    side = np.cross(d, (0, 1, 0)); side /= np.linalg.norm(side)
    v = side * s * 0.75 + arr((0, 0.75, 0)) + d * 0.35; v /= np.linalg.norm(v)
    spk.append(tube([q + v * 0.03, q + v * 0.17, q + v * 0.31], [0.066, 0.054, 0.028], 8))
add('stego_tail', 'tail', beads(TAIL, [0.17, 0.3, 0.43, 0.56, 0.69, 0.82, 0.95], [0.18, 0.165, 0.125, 0.092, 0.066], spike=0.0), 1200, 0.024)
add('stego_tail', 'spikes', U(0, *spk), 520, 0.024, base=PLATE)
add('stego_legF', 'leg', leg(0.32, 0.12, 0.56, BODY, w=0.95, blade=(0.17, 0.12)), 2300, 0.026)
add('stego_legB', 'leg', leg(0.37, -0.8, 0.7, BODY, w=1.14, knee=0.06, blade=(0.18, 0.24), bz=0.05), 2400, 0.026)
for nm, ids in (('platesF', (0, 1)), ('platesM', (2, 3, 4)), ('platesB', (5, 6, 7, 8))):
    seats, fs = [], []
    for i in ids:
        z, h, lean, b = S['PL'][i]
        p = march(BODY, (lean * 0.22, 3, z), (0, -1, 0)); seats.append((0, p[1] - 0.05, z))
        s = -1 if lean < 0 else 1
        out = arr((lean, 1, 0.1 if z > -0.1 else -0.04 if z > -0.5 else -0.22)); out /= np.linalg.norm(out)
        w = h * 0.45 - 0.012
        lf = Leaf([p - out * h * 0.12, p + out * h * 0.22, p + out * h * 0.6, p + out * (h * 0.98 - 0.015)], [w * 0.66, w, w * 0.98, w * 0.5], [0.068, 0.062, 0.054, 0.044], face=(s * 0.89, 0.0, 0.45))
        edge = lambda P, N, l=lf: (lambda q: (q[2] - 0.36 + 0.16 * (q[0] / q[4]) ** 2) * 0.5)(l.local(P))
        add('stego_' + nm, 'p%d' % i, lf, int(120 + 260 * h), 0.024, base=PLATE, paints=[(BONE_D, edge)])
    e0, e1 = arr(seats[0]), arr(seats[-1]); d = (e1 - e0) / np.linalg.norm(e1 - e0)
    add('stego_' + nm, 'ridge', tube([tuple(e0 - d * 0.1)] + seats + [tuple(e1 + d * 0.08)], [0.05] * (len(seats) + 2)), 360, 0.024)
rod('stego', [(0, HY, HZ - 0.1), (0, 1.04, 0.42), (0, 1.31, -0.18), (0, 1.36, -0.5), (0, 1.06, -1.12), (0.02, 0.74, -1.36), (0.12, 0.58, -1.7)],
    [((0, 1.16, 0.12), (0, 0.6, 0.12)), ((0, 1.28, -0.8), (0, 0.73, -0.8))], (0, 1.32, -0.34))

# ==================== rex ====================
S = shapes('rex'); HY = S['HY']; HEAD, BODY, TORSO, TAIL = S['HEAD'], S['BODY'], S['TORSO'], S['TAIL']
f, pt = skull(HEAD, (0.38, HY + 0.17, 0.28), (0.185, 0.18, 0.21), lambda P, HY=HY: HY - 0.2 + 0.2 * np.maximum(0, 0.6 - P[:, 2]) ** 1.6, 0.0,
              ((0.155, HY + 0.05, 0.84), (0.062, 0.05, 0.075)), ((0.6, HY + 0.02, -0.06), (0.1, 0.13, 0.11)), ticks=(0.12, 0.34, 0.56, 0.8, 1.04))
add('rex_skull', 'head', f, 2700, 0.032, paints=pt)
add('rex_skull', 'crest', U(0, *[ell(p, (r * 0.62, r * 1.05, r * 1.05)) for p, r in S['hb']]), 260, 0.026, base=PLATE)
SP = [(0, 1.36, -0.12), (0, 1.14, -0.21), (0, 0.9, -0.28), (0, 0.7, -0.36)]
add('rex_back', 'back', U(0.04, beads(SP, [0.02, 0.26, 0.5, 0.74, 0.98], [0.095, 0.105, 0.108, 0.108], spike=0.12),
    ribs(TORSO, lambda P: P[:, 1] + 0.3 * P[:, 2], [1.24, 1.06, 0.88, 0.7], half=0.036, depth=0.11, keep=lambda P: np.maximum(0.07 - np.abs(P[:, 0]), P[:, 2] - 0.1)),
    smax(0.03, shell(TORSO, 0.11, 0.036), lambda P: np.max([np.abs(P[:, 0]) - 0.065, 0.12 - P[:, 2], 0.78 - P[:, 1], P[:, 1] - 1.2], axis=0))), 3000, 0.026)
add('rex_tail', 'tail', beads(TAIL, [0.2, 0.33, 0.46, 0.59, 0.72, 0.84, 0.95], [0.2, 0.185, 0.145, 0.1, 0.045], spike=0.15), 1300, 0.024)
SH, EL, WR, H = S['SH'], S['EL'], S['WR'], S['H']
arm = U(0.03, tube([SH, EL], [0.056, 0.052], 6), tube([EL, WR], [0.05, 0.048], 6), ell(SH, (0.078, 0.078, 0.078)), ell(EL, (0.072, 0.068, 0.072)), ell(H, (0.062, 0.056, 0.06)),
        tube([H, H + (-0.04, 0.008, 0.13)], [0.034, 0.028], 4), tube([H, H + (0.04, 0.008, 0.13)], [0.034, 0.028], 4))
add('rex_arms', 'arm', U(0.03, both(arm), tube([(-0.3, 1.1, 0.24), (0, 1.03, 0.27), (0.3, 1.1, 0.24)], [0.05, 0.05, 0.05], 12)), 1700, 0.02)
r = 0.095
K, A = (0.38, 0.4, 0.12), (0.36, 0.16, -0.01)
lg = [tube([(0.34, 0.66, -0.06), K], [r * 1.05, r], 6), tube([K, A], [r * 0.9, r * 0.8], 6), ell((0.33, 0.69, -0.12), (r * 1.3, r * 1.2, r)), ell((0.33, 0.69, 0.0), (r * 1.3, r * 1.2, r)),
      ell(K, (r * 1.2, r * 1.1, r * 1.2)), ell(A, (r * 1.2, r, r * 1.2))]
tt = []
for x, z in ((-0.115, 0.27), (0, 0.315), (0.115, 0.27)):
    q = S['FR'].at((x, 0.066, z)); m = S['FR'].at((x * 0.4, 0.09, 0.05))
    tt.append(U(0.02, tube([m, q], [0.05, 0.052], 4), ell(q, (0.06, 0.056, 0.07))))
hip = smax(0.035, shell(BODY, 0.07, 0.03), ell((0.44, 0.74, -0.14), (0.3, 0.2, 0.22)))
add('rex_legB', 'leg', floor_flat(U(0.04, both(U(0.05, U(0.03, U(0.05, *lg), *tt), hip)), tube([(-0.33, 0.7, -0.06), (0.33, 0.7, -0.06)], [0.055, 0.055], 4)), y=0.004, k=0.05), 2700, 0.026)
rod('rex', [(0, HY, 0.0), (0, 1.36, -0.12), (0, 0.9, -0.28), (0, 0.7, -0.36), (0.02, 0.5, -0.56), (0.14, 0.33, -0.92)],
    [((0, 1.3, -0.12), (0, 1.03, 0.26)), ((0, 0.8, -0.3), (0, 0.7, -0.07))], (0, 0.82, -0.28))

# ==================== the ammonite ====================
turns = []
for i in range(46):
    a = i * 0.36; R = 0.44 * math.exp(-a * 0.125)
    turns.append(((math.cos(a) * R, 0.0, math.sin(a) * R), 0.34 * R))
f = U(0.03, *[ell(p, (r * (1.08 if i % 2 == 0 else 0.94),) * 3) for i, (p, r) in enumerate(turns)])
c.part('ammonite', f, bones='body', voxel=0.018, tris=1500, base=0xe9c58e)
c.build()
