"""Island kit: skit.SProp plus the swept organic shapes the Dino and Snow Island scenery is made of.
Everything is a clean closed sheet or shell (no remesh), so it stays smooth at any size and light on triangles.
    p.soft()                    the current layer keeps smooth normals everywhere (leaves, boulders, snow)
    p.frond(...)                a fern or cycad frond: a folded, scalloped blade along an arching spine
    p.leaf(...)                 one big broad leaf on a stalk
    p.shell(point, seg, rows)   a closed solid from point(a, t): a = angle about y (0..TAU), t = 0 top .. 1 bottom
    p.curl(...)                 a fiddlehead (a young fern still rolled up)
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
from skit import SProp, rounded, dome_profile, TAU   # noqa: F401
from mathutils import Vector


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def ripple(a, *waves):
    """a sum of sines round the circle: waves = (count, size, phase)..."""
    return sum(s * math.sin(a * n + ph) for n, s, ph in waves)


class Land(SProp):
    def soft(self):
        self.layers[self._cur]['soft'] = True
        return self

    def _skin(self):
        skin = super()._skin()
        if self.layers[self._cur].get('soft'):
            for e in skin.data.edges:
                e.use_edge_sharp = False
        return skin

    # ---- sheets ----
    def _sheet(self, rows, thick):
        """rows of (left, mid, right) points: a thin folded blade, closed all round"""
        verts, faces = [], []
        dn = Vector((0, -thick, 0))
        for l, m, r in rows:
            verts += [tuple(l), tuple(m), tuple(r), tuple(l + dn * 0.6), tuple(m + dn), tuple(r + dn * 0.6)]
        n = len(rows)
        for k in range(n - 1):
            a, b = k * 6, k * 6 + 6
            faces += [(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2), (a + 3, a + 4, b + 4, b + 3), (a + 4, a + 5, b + 5, b + 4),
                      (a, a + 3, b + 3, b), (a + 2, b + 2, b + 5, a + 5)]
        e = (n - 1) * 6
        faces += [(0, 1, 4, 3), (1, 2, 5, 4), (e, e + 3, e + 4, e + 1), (e + 1, e + 4, e + 5, e + 2)]
        self.mesh(verts, faces)

    def frond(self, base, az, L, rise=0.6, droop=1.3, w=0.4, lobes=8, notch=0.55, fold=0.3, thick=0.05, stalk=0.08, reach=1.0, lift=0.0):
        """base: where it grows from; az: direction; L: length; rise / droop: how it arches; w: half width; lobes: leaflets
        a side; notch: how deep the gaps between them cut; lift: how upright it starts."""
        O = Vector(base)
        d, side = Vector((math.cos(az), 0, math.sin(az))), Vector((-math.sin(az), 0, math.cos(az)))

        def at(u):
            return O + d * (L * reach * (u - 0.12 * lift * math.sin(math.pi * u))) + Vector((0, rise * math.sin(math.pi * min(1, u * 0.78)) + lift * u * (1 - 0.45 * u) - droop * u * u, 0))
        rows = []
        # each leaflet: the notch, the swell, the tip (swept toward the frond's own tip)
        us = [(0.0, 0.03 / max(w, 0.01), 0.0)]
        for i in range(lobes):
            u0 = stalk + (1 - stalk) * i / lobes
            du = (1 - stalk) / lobes
            us += [(u0 + du * 0.02, notch if i else 0.2, 0.0), (u0 + du * 0.42, 1.0, 0.35), (u0 + du * 0.86, 0.86, 0.5)]
        us.append((1.0, 0.04, 0.3))
        for u, k, fwd in us:
            env = math.sin(math.pi * min(1.0, 0.16 + u * 0.84)) ** 0.75
            ww = w * k * max(env, 0.05)
            c = at(u)
            e = at(min(1.03, u + fwd * (1 - stalk) / lobes))
            down = Vector((0, -fold * ww, 0))
            rows.append((e - side * ww + down, c + Vector((0, 0.02, 0)), e + side * ww + down))
        self._sheet(rows, thick)

    def leaf(self, base, az, stalk, L, w, pitch=35, cup=0.18, droop=0.35, heart=0.35, scallop=0.05, n=12, thick=0.05, r=0.06):
        """One big broad leaf: a curved stalk of the given height, then a heart-shaped blade leaning over it."""
        O = Vector(base)
        d, side = Vector((math.cos(az), 0, math.sin(az))), Vector((-math.sin(az), 0, math.cos(az)))
        top = O + Vector((0, stalk, 0)) + d * stalk * 0.32
        path = [O, O + Vector((0, stalk * 0.5, 0)) + d * stalk * 0.07, top]
        pts = []
        for i in range(7):
            t = i / 6
            pts.append(tuple((1 - t) ** 2 * path[0] + 2 * t * (1 - t) * path[1] + t * t * path[2]))
        self.tube(pts, [r * (1.25 - 0.5 * i / 6) for i in range(7)], rseg=7)
        a = math.radians(pitch)
        verts, faces, M = [], [], 9
        for k in range(n + 1):
            u = k / n
            f = -heart * 0.0 + L * u
            c = top + d * (f * math.cos(a)) + Vector((0, f * math.sin(a) - droop * L * u * u, 0))
            prof = math.sin(math.pi * min(1.0, 0.14 + 0.86 * u ** 0.8)) ** 0.7
            ww = w * prof * (1 + scallop * math.cos(u * TAU * 3.5))
            for s in range(M):
                v = -1 + 2 * s / (M - 1)
                back = heart * L * 0.45 * (abs(v) ** 1.6) * (1 - u) ** 2          # the two round shoulders of the heart
                y = cup * ww * v * v - 0.03 * (1 if s == M // 2 else 0)
                verts.append(tuple(c + side * (ww * v) - d * back * math.cos(a) + Vector((0, y - back * math.sin(a), 0))))
        at = lambda k, s: Vector(verts[k * M + s])
        self.veins = getattr(self, 'veins', [])
        self.veins += [(at(k, M // 2), at(k + 1, M // 2), 0.045 - 0.025 * k / n) for k in range(n - 1)]
        for k in range(1, n - 2, 2):
            for q in ((4, 5, 7), (4, 3, 1)):
                pts2 = [at(k, q[0]), at(k + 1, q[1]), at(min(n, k + 2), q[2])]
                self.veins += [(pts2[0], pts2[1], 0.024), (pts2[1], pts2[2], 0.018)]
        m = len(verts)
        verts += [(x, y - thick, z) for x, y, z in verts]
        g = lambda k, s: k * M + s
        for k in range(n):
            for s in range(M - 1):
                q = (g(k, s), g(k + 1, s), g(k + 1, s + 1), g(k, s + 1))
                faces.append(q); faces.append(tuple(i + m for i in reversed(q)))
            for s in (0, M - 1):
                q = (g(k, s), g(k, s) + m, g(k + 1, s) + m, g(k + 1, s))
                faces.append(q)
        for k in (0, n):
            for s in range(M - 1):
                faces.append((g(k, s), g(k, s + 1), g(k, s + 1) + m, g(k, s) + m))
        self.mesh(verts, faces)

    def on_vein(self, q, n):
        if n.y < 0:
            return False
        for a, b, r in self.veins:
            ab = b - a
            t = max(0.0, min(1.0, (q - a).dot(ab) / max(ab.length_squared, 1e-9)))
            if (a + ab * t - q).length < r + 0.012:
                return True
        return False

    def curl(self, base, az, h, r=0.07, R=0.2, lean=0.12):
        O = Vector(base)
        d = Vector((math.cos(az), 0, math.sin(az)))
        pts, rad = [], []
        for i in range(6):
            t = i / 5
            pts.append(O + Vector((0, h * t, 0)) + d * lean * t * t); rad.append(r * (1 - 0.15 * t))
        c = pts[-1] + d * R
        for i in range(1, 15):
            t = i / 14
            a, rr = math.pi - t * TAU * 1.15, R * (1 - 0.72 * t)
            pts.append(c + d * (math.cos(a) * rr) + Vector((0, math.sin(a) * rr, 0))); rad.append(r * (0.85 - 0.25 * t))
        self.tube([tuple(q) for q in pts], rad, rseg=7)

    # ---- solids ----
    def shell(self, point, seg=28, rows=10):
        """point(a, t) -> (x, y, z); t = 0 and t = 1 are single points on the axis (or close to it)"""
        verts, faces = [tuple(point(0.0, 0.0))], []
        for j in range(1, rows):
            for i in range(seg):
                verts.append(tuple(point(TAU * i / seg, j / rows)))
        verts.append(tuple(point(0.0, 1.0)))
        at = lambda j, i: 1 + (j - 1) * seg + i % seg
        for i in range(seg):
            faces.append((0, at(1, i), at(1, i + 1)))
            for j in range(1, rows - 1):
                faces.append((at(j, i), at(j + 1, i), at(j + 1, i + 1), at(j, i + 1)))
            faces.append((at(rows - 1, i), len(verts) - 1, at(rows - 1, i + 1)))
        self.mesh(verts, faces)

    def coat(self, surf, edge, seg=48, rows=7, h=0.06, t0=0.0, lip=0.05):
        """A thick, soft coat (moss, snow, icing) lying on a surface: surf(a, t) -> point, edge(a) = the t where it stops.
        h: how thick; the rim rolls over by `lip`. The coat is lifted along +y and outward."""
        def out(q, k):
            v = Vector(q)
            o = Vector((v.x, 0, v.z))
            o = o.normalized() if o.length > 1e-4 else Vector((0, 0, 0))
            return v + Vector((0, h * k * 0.75, 0)) + o * h * k * 0.75

        def pt(a, t):
            e = edge(a)
            if t <= 0.62:                                              # the top skin
                u = t / 0.62
                return out(surf(a, t0 + (e - t0) * u), 1.0 if u < 0.9 else 0.92)
            if t <= 0.8:                                               # over the rim
                return out(surf(a, e + lip * (t - 0.62) / 0.18), 0.45)
            return out(surf(a, max(0.0, e * (1 - (t - 0.8) / 0.2))), -0.9)     # back underneath, inside the thing
        self.shell(pt, seg, rows + 5)
