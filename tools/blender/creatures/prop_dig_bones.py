"""Dino dig: the bones. Every bone is sculpted over the finished dinosaur's own shapes (rex.py, trike.py, stego.py are read
and run up to their rig), a little inside its skin, so a skeleton put together from them has exactly the silhouette of the
dinosaur that wakes up from it, and the skin closes over the bones without one poking through.
All bones stand in the dinosaur's own space (feet on y = 0, facing +z), one layer each:
  trike_ / stego_ / rex_  + skull, back, tail, legF (rex: arms), legB, and for stego spikes, platesF, platesM, platesB, platesT
  *_g       the same bone in few triangles, for the glowing shape that marks its place
  *_rod     the brass rod inside the skeleton that carries the bones (hidden by the skin later)
  *_post    the pole from the rod down to the stone (sinks away when the dinosaur wakes)
  skin      an ammonite, the fossil set in the stone"""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from dinokit import *

BONE, BONE_D, SOCKET, LINE, BLUSH = 0xfff4de, 0xd8b488, 0xdcb890, 0x85604a, 0xffc4ae
PLATE, PLATE_D, RIM, BRASS, BRASS_D = 0xf59c7e, 0xcf6d57, 0xffdcc0, 0xc08a4e, 0x9a6a3c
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


def longbone(a, b, r, ka, kb, out=(0.72, 0, 0.72)):
    """a bone as anyone draws it: a straight shaft that thins in the middle, with two round knobs at each end"""
    a, b, o = arr(a), arr(b), arr(out)
    d = (b - a) / np.linalg.norm(b - a)
    o = o - d * (o @ d); o /= np.linalg.norm(o)
    m = (a + b) / 2
    ends = [ell(p + o * k * 0.66 * s, (k, k, k)) for p, k in ((a, ka), (b, kb)) for s in (-1, 1)]
    return U(0.022, tube([a, m, b], [r * 1.18, r * 0.9, r * 1.18], 12), *ends)


def seam(*fs):
    """paint: the dark line where one bone sits against the next"""
    def g(P, N):
        d = np.sort(np.stack([f(P) for f in fs]), axis=0)
        return d[1] - 0.017
    return g


def paddle(x, y, z, body, ry, rz, tilt=14):
    """a shoulder or hip blade: a thin plate with a clean edge, lying on the ribs"""
    return smax(0.018, shell(body, 0.05, 0.03), ell((x * 1.3, y, z), (0.34, ry, rz), (tilt, 0, 0)))


def toes3(at, dirs, r, k=0.012):
    """three toe bones, each with a round tip, clear of one another"""
    out = []
    for p, q in ((arr(at) + arr(d) * 0.34 * arr((1, 0, 1)), arr(at) + arr(d)) for d in dirs):
        out.append(U(k, tube([p, q], [r * 0.78, r * 0.72], 4), ell(q, (r * 1.1, r * 1.02, r * 1.18))))
    return out


def leg(x, z, top, body, w=1.0, knee=0.03, reach=0.29, blade=(0.17, 0.11), bz=0.0, spread=0.74):
    """a pair of legs: thigh bone, shin bone, ankle and three toes each, a blade over the ribs, and the bar that joins them"""
    K = arr((x, top * 0.5, z + knee))
    F = longbone((x * 0.96, top + 0.0, z), K + (0, 0.045 * w, 0), 0.062 * w, 0.082 * w, 0.076 * w)
    H = longbone(K - (0, 0.075 * w, 0), (x, 0.185, z), 0.054 * w, 0.068 * w, 0.062 * w)
    A = ell((x, 0.1, z + 0.015), (0.112 * w, 0.085, 0.112 * w))
    T = toes3((x, 0.07, z + 0.02), [(math.sin(a) * reach, 0, math.cos(a) * reach) for a in (-spread, 0, spread)], 0.056 * w)
    B = paddle(x, top + 0.16, z + bz, body, *blade)
    one = U(0.006, U(0.02, B, F), H, A, *T)
    f = U(0.012, both(one), tube([(-x * 0.9, top + 0.02, z), (x * 0.9, top + 0.02, z)], [0.046, 0.046], 4))
    return floor_flat(f, y=0.004, k=0.03), [(BONE_D, both_p(seam(U(0.02, B, F), H, A, *T)), 0.05)]


def ribs(torso, coord, centres, half=0.036, keep=None, depth=0.115):
    f = smax(0.045, shell(torso, depth, 0.036), bands(coord, centres, half))
    return smax(0.05, f, keep) if keep else f


def skull(HEAD, eye, er, mouth, z0, nose, cheek, wide=0.011, end=0.86):
    """the head, a touch smaller, fast asleep: shallow round eye hollows with a closed eye in each, two nose holes, a soft
    smile and rosy cheeks. (Nobody is scary here.)"""
    base = grow(HEAD, -0.034)
    n = arr((eye[0], 0, er[2] * 1.5)); n /= np.linalg.norm(n)
    c, side = arr(eye) + n * er[2] * 0.42, arr((n[2], 0, -n[0]))
    f = sub(0.03, sub(0.06, base, both(ell(c, er))), both(ell(*nose)))
    hollow = both(ell(c, arr(er) + 0.012))
    deep = lambda P, N: np.maximum(hollow(P), base(P) + 0.016)
    def shut(P):
        q = P - c
        u, v = q @ side, q[:, 1]
        k = np.clip(np.abs(u) / (er[0] * 0.6), 0, 1.6)
        d = np.abs(v + er[1] * (0.3 - 0.42 * k ** 2)) - 0.021 * (1.15 - 0.4 * k)
        return np.maximum(d, np.maximum(np.abs(u) - er[0] * 0.6, np.linalg.norm(q, axis=1) - er[2] * 1.7))
    def smile(P, N, wide=wide):
        a = np.arctan2(np.abs(P[:, 0]), P[:, 2] - z0)
        up = 0.1 * np.maximum(0, a - end * 0.62) ** 1.5
        d = np.abs(P[:, 1] - mouth(P) - up) - wide * (1.1 - 0.35 * np.clip(a / end, 0, 1))
        return np.maximum(d, np.maximum(z0 + 0.03 - P[:, 2], (a - end) * 0.3))
    inside = lambda c, r, deep, more=0.02: solid(lambda P: np.maximum(both(ell(c, arr(r) + more))(P), base(P) + deep))
    # (a wider band of plain bone first: it cuts the clay small there, or the thin smile breaks into stitches)
    first = [(BONE, lambda P, N: smile(P, N, wide + 0.022), 0.058)] if end >= 1 else []
    return f, first + [(BLUSH, solid(both(ell(*cheek))), 0.045), (SOCKET, deep, 0.045), (LINE, solid(both(shut)), 0.022), (LINE, inside(nose[0], nose[1], 0.016, 0.008), 0.024), (LINE, smile, 0.021 if end >= 1 else 0.026)]


made = {}


def add(layer, name, f, tris, voxel=0.03, base=BONE, **k):
    made.setdefault(layer, []).append(f)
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
back = U(0.02, beads(SP, [0.02, 0.18, 0.34, 0.5, 0.66, 0.82, 0.98], [0.1, 0.112, 0.112, 0.105, 0.095], spike=0.25),
         ribs(TORSO, lambda P: P[:, 2] + 0.22 * (P[:, 1] - 0.8), [0.2, 0.0, -0.2, -0.4, -0.6, -0.8], keep=lambda P: 0.52 + 0.1 * np.abs(P[:, 2] + 0.3) - P[:, 1]))
add('trike_back', 'back', back, 3200, 0.026)
add('trike_tail', 'tail', beads(TAIL, [0.18, 0.33, 0.48, 0.63, 0.78, 0.93], [0.17, 0.155, 0.115, 0.07, 0.045], spike=0.2), 1100, 0.024)
f, pt = leg(0.34, 0.1, 0.62, BODY)
add('trike_legF', 'leg', f, 2500, 0.021, paints=pt)
f, pt = leg(0.36, -0.84, 0.66, BODY, w=1.08, knee=0.05, blade=(0.14, 0.19), bz=0.05)
add('trike_legB', 'leg', f, 2500, 0.021, paints=pt)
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
    spk.append(tube([q + v * 0.03, q + v * 0.17, q + v * 0.31], [0.066, 0.052, 0.026], 8))
add('stego_tail', 'tail', beads(TAIL, [0.17, 0.3, 0.43, 0.55, 0.66, 0.76], [0.18, 0.165, 0.125, 0.095, 0.08], spike=0.0), 1200, 0.024)
ends = [q_[int(t * 100)] for t in (0.74, 0.8, 0.88, 0.95, 1.0)]
add('stego_spikes', 'spikes', U(0.012, *[lambda P, k=k: k(P) for k in spk], tube([tuple(e) for e in ends], [0.062, 0.072, 0.072, 0.066, 0.05])), 1000, 0.02, paints=[(PLATE, lambda P, N: U(0, *spk)(P) - 0.004)])
f, pt = leg(0.32, 0.12, 0.56, BODY, w=0.95, blade=(0.16, 0.1))
add('stego_legF', 'leg', f, 2500, 0.021, paints=pt)
f, pt = leg(0.37, -0.8, 0.7, BODY, w=1.14, knee=0.06, blade=(0.15, 0.19), bz=0.05)
add('stego_legB', 'leg', f, 2500, 0.021, paints=pt)
for nm, ids in (('platesF', (0, 1)), ('platesM', (2, 3, 4)), ('platesB', (5, 6)), ('platesT', (7, 8))):
    seats, fs = [], []
    for i in ids:
        z, h, lean, b = S['PL'][i]
        p = march(BODY, (lean * 0.22, 3, z), (0, -1, 0)); seats.append((0, p[1] - 0.05, z))
        s = -1 if lean < 0 else 1
        out = arr((lean, 1, 0.1 if z > -0.1 else -0.04 if z > -0.5 else -0.22)); out /= np.linalg.norm(out)
        w = h * 0.45 - 0.012
        lf = Leaf([p - out * h * 0.12, p + out * h * 0.22, p + out * h * 0.6, p + out * (h * 0.98 - 0.015)], [w * 0.6, w, w * 0.86, w * 0.3], [0.05, 0.046, 0.04, 0.034], face=(s * 0.89, 0.0, 0.45))
        def panel(P, N, l=lf):      # a coral middle in a pale rim, and one strong rib up it
            x, _, t, _, w, _ = l.local(P)
            return (np.abs(x) / w - 0.74 * np.maximum(np.sin(math.pi * np.clip((t - 0.02) / 0.88, 0, 1)), 0) ** 0.45) * w
        def rib(P, N, l=lf, h=h):
            x, _, t, _, _, _ = l.local(P)
            return np.maximum(np.abs(x) - (0.014 + 0.022 * h) * (1.12 - t), t - 0.7)
        add('stego_' + nm, 'p%d' % i, lf, int(200 + 420 * h), 0.022, base=RIM, paints=[(PLATE, panel, 0.05), (PLATE_D, rib, 0.04)])
    e0, e1 = arr(seats[0]), arr(seats[-1]); d = (e1 - e0) / np.linalg.norm(e1 - e0)
    add('stego_' + nm, 'ridge', tube([tuple(e0 - d * 0.1)] + seats + [tuple(e1 + d * 0.08)], [0.05] * (len(seats) + 2)), 360, 0.024)
rod('stego', [(0, HY, HZ - 0.1), (0, 1.04, 0.42), (0, 1.31, -0.18), (0, 1.36, -0.5), (0, 1.06, -1.12), (0.02, 0.74, -1.36), (0.12, 0.58, -1.7)],
    [((0, 1.16, 0.12), (0, 0.6, 0.12)), ((0, 1.28, -0.8), (0, 0.73, -0.8))], (0, 1.32, -0.34))

# ==================== rex ====================
S = shapes('rex'); HY = S['HY']; HEAD, BODY, TORSO, TAIL = S['HEAD'], S['BODY'], S['TORSO'], S['TAIL']
f, pt = skull(HEAD, (0.38, HY + 0.17, 0.28), (0.185, 0.18, 0.21), lambda P, HY=HY: HY - 0.2 + 0.2 * np.maximum(0, 0.6 - P[:, 2]) ** 1.6, 0.0,
              ((0.155, HY + 0.05, 0.84), (0.062, 0.05, 0.075)), ((0.6, HY + 0.02, -0.06), (0.1, 0.13, 0.11)), wide=0.013, end=1.0)
add('rex_skull', 'head', f, 1400, 0.032, paints=pt)
add('rex_skull', 'crest', U(0, *[ell(p, (r * 0.62, r * 1.05, r * 1.05)) for p, r in S['hb']]), 260, 0.026, base=PLATE)
SP = [(0, 1.36, -0.12), (0, 1.14, -0.21), (0, 0.9, -0.28), (0, 0.7, -0.36)]
breast = smax(0.03, shell(TORSO, 0.11, 0.04), lambda P: np.max([np.abs(P[:, 0]) - 0.075, 0.1 - P[:, 2], 0.72 - P[:, 1], P[:, 1] - 1.2], axis=0))
add('rex_back', 'back', U(0.02, beads(SP, [0.02, 0.26, 0.5, 0.74, 0.98], [0.095, 0.105, 0.108, 0.108], spike=0.12),
    ribs(TORSO, lambda P: P[:, 1] + 0.3 * P[:, 2], [1.24, 1.06, 0.88, 0.7], half=0.038, depth=0.11), breast), 3400, 0.026)
add('rex_tail', 'tail', beads(TAIL, [0.2, 0.33, 0.46, 0.59, 0.72, 0.84, 0.95], [0.2, 0.185, 0.145, 0.1, 0.045], spike=0.15), 1300, 0.024)
SH, EL, WR, H = S['SH'], S['EL'], S['WR'], S['H']
ARM = [longbone(SH, arr(EL) + (-0.012, 0.012, -0.012), 0.042, 0.058, 0.054, (0, 0, 1)), longbone(arr(EL) + (0.004, -0.02, 0.035), arr(WR) + (0, 0, -0.01), 0.036, 0.046, 0.042, (1, 0, 0)), ell(H + (0, 0, 0.035), (0.05, 0.044, 0.04)),
       *[U(0.01, tube([H + (s * 0.3, 0.006, 0.05), H + (s, 0.008, 0.14)], [0.028, 0.026], 4), ell(H + (s, 0.008, 0.14), (0.036, 0.034, 0.036))) for s in (-0.045, 0.045)]]
arm = U(0.006, *ARM)
add('rex_arms', 'arm', U(0.03, both(arm), tube([(-0.3, 1.1, 0.24), (0, 1.03, 0.27), (0.3, 1.1, 0.24)], [0.044, 0.044, 0.044], 12)), 1600, 0.017, paints=[(BONE_D, both_p(seam(*ARM)), 0.04)])
K, A = arr((0.38, 0.4, 0.1)), arr((0.36, 0.17, -0.01))
TH = longbone((0.34, 0.68, -0.06), K + (0, 0.04, -0.01), 0.068, 0.09, 0.084)
SHN = longbone(K + (0, -0.075, -0.02), A, 0.058, 0.074, 0.064)
ank = S['FR'].f(ell((0, 0.09, 0.02), (0.11, 0.08, 0.11)))
TT = []
for x, z in ((-0.12, 0.265), (0, 0.315), (0.12, 0.265)):
    q, m = arr(S['FR'].at((x, 0.066, z))), arr(S['FR'].at((x * 0.5, 0.075, 0.1)))
    TT.append(U(0.012, tube([m, q], [0.047, 0.044], 4), ell(q, (0.062, 0.057, 0.068))))
hip = smax(0.018, shell(BODY, 0.06, 0.03), ell((0.44, 0.76, -0.14), (0.3, 0.17, 0.19)))
TOP = U(0.02, hip, TH)
add('rex_legB', 'leg', floor_flat(U(0.012, both(U(0.006, TOP, SHN, ank, *TT)), tube([(-0.33, 0.7, -0.06), (0.33, 0.7, -0.06)], [0.05, 0.05], 4)), y=0.004, k=0.03), 2000, 0.021, paints=[(BONE_D, both_p(seam(TOP, SHN, ank, *TT)), 0.05)])
rod('rex', [(0, HY, 0.0), (0, 1.36, -0.12), (0, 0.9, -0.28), (0, 0.7, -0.36), (0.02, 0.5, -0.56), (0.14, 0.33, -0.92)],
    [((0, 1.3, -0.12), (0, 1.03, 0.26)), ((0, 0.8, -0.3), (0, 0.7, -0.07))], (0, 0.82, -0.28))

# ==================== the glowing places ====================
for layer, fs in made.items():
    if not layer.endswith(('_rod', '_post')):
        c.layer_part(layer + '_g', 'g', U(0, *fs), 'body', BONE, voxel=0.034, tris=1100 if layer.endswith('_back') else 460 if 'plates' in layer else 640)

# ==================== the ammonite ====================
turns = []
for i in range(46):
    a = i * 0.36; R = 0.44 * math.exp(-a * 0.125)
    turns.append(((math.cos(a) * R, 0.0, math.sin(a) * R), 0.34 * R))
f = U(0.03, *[ell(p, (r * (1.08 if i % 2 == 0 else 0.94),) * 3) for i, (p, r) in enumerate(turns)])
c.part('ammonite', f, bones='body', voxel=0.018, tris=600, base=0xe9c58e)
c.build()
