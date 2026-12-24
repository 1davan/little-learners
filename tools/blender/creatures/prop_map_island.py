"""World-map island (home screen overview). A chunky round toy island of radius 1 (scale it), slightly oval; its grassy
top at y ~0.06, the waterline at y -0.55, the bottom at y -0.9. Origin = top centre.
Everything is built from clean swept surfaces (no blobs, so no remesh): smooth lines at any size.
Layers (static):
  skin  earthy cliffs with a softly waving darker band and a few pebbles round the foot
  top   the turf: a plump cushion whose edge hangs over the cliff in soft scallops, painted white with a shaded
        underside; tinted per world (meadow green, beach sand, farm green...)
  sand  a smooth beach at the waterline"""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from skit import SProp

EARTH, EARTH_D, ROCK, ROCK_L = 0xcf9862, 0xb27a48, 0xbdb4aa, 0xd9d2c8
OV = 0.86
TAU = math.tau

p = SProp('prop_map_island', base=EARTH, hard=False, target_faces=2600)


def sweep(prof, seg):
    """A closed form swept round y: prof(a) -> [(radius, y) ...] from the top axis point to the bottom axis point."""
    rows = [prof(TAU * i / seg) for i in range(seg)]
    m = len(rows[0])
    verts, faces = [(0, rows[0][0][1], 0)], []
    for i, r in enumerate(rows):
        a = TAU * i / seg
        for rad, y in r[1:-1]:
            verts.append((math.sin(a) * rad, y, math.cos(a) * rad * OV))
    verts.append((0, rows[0][-1][1], 0))
    k, last = m - 2, len(verts) - 1
    at = lambda i, j: 1 + (i % seg) * k + j
    for i in range(seg):
        faces.append((0, at(i, 0), at(i + 1, 0)))
        for j in range(k - 1):
            faces.append((at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)))
        faces.append((at(i, k - 1), last, at(i + 1, k - 1)))
    p.mesh(verts, faces)


def pebble(c, r):
    seg, rings = 14, 8
    verts, faces = [(c[0], c[1] + r[1], c[2])], []
    for j in range(1, rings):
        t = math.pi * j / rings
        for i in range(seg):
            a = TAU * i / seg
            verts.append((c[0] + math.sin(a) * math.sin(t) * r[0], c[1] + math.cos(t) * r[1], c[2] + math.cos(a) * math.sin(t) * r[2]))
    verts.append((c[0], c[1] - r[1], c[2]))
    at = lambda j, i: 1 + (j - 1) * seg + i % seg
    for i in range(seg):
        faces.append((0, at(1, i), at(1, i + 1)))
        for j in range(1, rings - 1):
            faces.append((at(j, i), at(j + 1, i), at(j + 1, i + 1), at(j, i + 1)))
        faces.append((at(rings - 1, i), len(verts) - 1, at(rings - 1, i + 1)))
    p.mesh(verts, faces)


# cliffs: a gentle bulge that breathes in and out as it goes round
def cliff(a):
    w = 0.018 * math.sin(a * 5 + 0.6) + 0.012 * math.sin(a * 8 + 2)
    return [(0, -0.04), (0.8, -0.04), (0.93, -0.06), (0.955 + w, -0.16), (0.975 + w, -0.28), (0.97 + w, -0.4), (0.95 + w, -0.5), (0.9, -0.62), (0.82, -0.76), (0.7, -0.9), (0, -0.9)]


sweep(cliff, 48)
ROCKS = []
for a, r in ((0.42, 0.1), (0.66, 0.062), (2.5, 0.09), (3.6, 0.08), (5.1, 0.066), (5.36, 0.105)):
    c = (math.sin(a) * 1.035, -0.52 + r * 0.45, math.cos(a) * 1.035 * OV)
    pebble(c, (r * 1.2, r * 0.8, r))
    ROCKS.append((c, r))
rock = lambda q: next(((c, r) for c, r in ROCKS if (q.x - c[0]) ** 2 + (q.y - c[1]) ** 2 + (q.z - c[2]) ** 2 < (r * 1.24) ** 2 and math.hypot(q.x, q.z / OV) > 0.985), None)
band = lambda q: -0.335 + 0.022 * math.sin(math.atan2(q.x, q.z / OV) * 6 + 1)
p.paint_fn(lambda q, n: q.y < band(q), EARTH_D)
p.paint_fn(lambda q, n: rock(q) is not None, ROCK)
p.paint_fn(lambda q, n: rock(q) is not None and n.y > 0.62, ROCK_L)

p.layer('top', base=0xffffff)
N = 15


def turf(a):
    s = 0.5 + 0.5 * math.cos(a * N)
    s = s * s * (3 - 2 * s)                                                # round lobes, soft notches between them
    s *= 0.72 + 0.28 * math.sin(a * 3 + 1.1)                               # some hang lower than others
    lip = -0.085 - 0.085 * s
    out = 1.012 + 0.03 * s
    return [(0, 0.075), (0.3, 0.074), (0.6, 0.068), (0.82, 0.052), (0.93, 0.03), (0.99, -0.005), (out, -0.05), (out + 0.004, (lip - 0.05) / 2),
            (out - 0.012, lip + 0.018), (out - 0.045, lip), (0.93, lip + 0.02), (0.88, -0.06), (0, -0.06)]


sweep(turf, 90)
p.paint_fn(lambda q, n: math.hypot(q.x, q.z / OV) > 0.985 and q.y < -0.052, 0xdfe6d6)

PATCH = [(-0.42, 0.42, 0.2), (-0.2, 0.5, 0.15), (0.5, 0.36, 0.17), (0.66, 0.24, 0.11), (-0.05, -0.62, 0.16), (0.12, -0.6, 0.11)]    # worn, slightly deeper patches of turf
p.paint_fn(lambda q, n: q.y > 0.0 and any(math.hypot(q.x - x, (q.z / OV - z) * 1.7) < r for x, z, r in PATCH), 0xe6ecd8)

p.layer('sand', base=0xf8e2a8)
sweep(lambda a: [(0, -0.49), (0.9, -0.49), (1.0, -0.505), (1.08 + 0.014 * math.sin(a * 4), -0.535), (1.13 + 0.02 * math.sin(a * 4), -0.565), (1.12, -0.6), (1.0, -0.62), (0, -0.62)], 48)
p.layer('skin')
p.extras['outline'] = 0.02
p.build()
