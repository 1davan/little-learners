#!/usr/bin/env python3
"""Lighter copies of scenery models for things that stand far away or small (tablets draw them all the time).
    python3 tools/blender/lite.py [kind ...]      app/assets/models/<kind>.glb -> <kind>_lite.glb  (plain Python, no Blender)
Run it again after rebuilding one of the kinds below. engine/scenery.js draws the _lite copy inside lite(() => ...).

Quadric edge collapse onto existing vertices: every vertex that is left keeps its own place, normal and paint, so the
shading stays smooth; the borders between two paints and the edges of open sheets are held in place.
LITE: kind -> { layer: triangles to keep } ('skin' = the layer named like the kind; layers not listed are left out)."""
import sys, os, json, struct, heapq, math
HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, '..', '..', 'app', 'assets', 'models')
LITE = {
    'prop_dinoland': {'skin': 230, 'moss': 210, 'trunk': 1850, 'crown': 1900, 'fern': 620, 'cycad': 620, 'cycadleaf': 1100, 'bigleaf': 900,
                      'volcano': 1000, 'foothill': 620, 'lava': 520, 'puff': 260, 'sprig': 1400},
    'prop_snowland': {'skin': 3000, 'joints': 420, 'doorway': 40, 'lamp': 700, 'lampglass': 90, 'drift': 260, 'ice': 420, 'slab': 170, 'peak': 520, 'peaksnow': 480},
    'prop_scene_pine': {'skin': 560, 'snow': 520},
    'prop_scene_sun': {'skin': 420, 'rays': 700, 'face': 400},
    'prop_scene_moon': {'skin': 700, 'face': 400},
    'prop_scene_cloud': {'skin': 420, 'b': 420, 'c': 420},
    'prop_scene_flower': {'skin': 160, 'tulip': 160, 'prim': 160, 'daisy_p': 260, 'tulip_p': 200, 'prim_p': 220},
    'prop_scene_butterfly': {'skin': 200, 'wing': 200, 'dots': 80},
    # the landmarks on the world map
    'prop_map_island': {'skin': 700, 'top': 900, 'sand': 288},
    'prop_house': {'skin': 700, 'trim': 1700, 'glass': 360, 'roof': 560, 'flowers': 700},
    'prop_barn': {'skin': 760, 'trim': 1800, 'roof': 700, 'hay': 300},
    'prop_silo': {'skin': 520, 'metal': 1100},
    'prop_crane': {'skin': 2800, 'metal': 640, 'glass': 60, 'load': 760},
    'prop_castle': {'skin': 1900, 'door': 220, 'flag': 180, 'roof': 240, 'shells': 280},
    'prop_palm': {'skin': 480, 'nuts': 400, 'fronds': 1900},
    'prop_hayroll': {'skin': 240, 'spiral': 280, 'twine': 240},
    'prop_sunflower': {'skin': 160, 'petals': 620, 'stem': 200},
    'prop_sandpile': {'skin': 1300, 'shells': 220, 'handle': 180, 'blade': 200},
    'prop_scene_pumpkin': {'skin': 200, 'body': 500},
    'prop_scene_snowman': {'skin': 700, 'bits': 700},
    'prop_rock': {'skin': 150},
    'prop_scene_tree': {'skin': 260, 'leaves': 600, 'snow': 420, 'apples': 300},
}
WELD = 1e5


def read(path):
    b = open(path, 'rb').read()
    n = struct.unpack_from('<I', b, 12)[0]
    return json.loads(b[20:20 + n]), b[20 + n + 8:]


FMT = {5120: 'b', 5121: 'B', 5122: 'h', 5123: 'H', 5125: 'I', 5126: 'f'}
NUM = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def accessor(js, bin_, i):
    a = js['accessors'][i]
    v = js['bufferViews'][a['bufferView']]
    f, n = FMT[a['componentType']], NUM[a['type']]
    size = struct.calcsize(f) * n
    st, off = v.get('byteStride', size), v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return [struct.unpack_from('<%d%s' % (n, f), bin_, off + k * st) for k in range(a['count'])]


sub = lambda a, b: (a[0] - b[0], a[1] - b[1], a[2] - b[2])
dot = lambda a, b: a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
cross = lambda a, b: (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def unit(a):
    l = math.sqrt(dot(a, a))
    return (a[0] / l, a[1] / l, a[2] / l) if l > 1e-12 else (0, 0, 0)


def plane_q(n, d, w):
    a, b, c = n
    return [w * a * a, w * a * b, w * a * c, w * a * d, w * b * b, w * b * c, w * b * d, w * c * c, w * c * d, w * d * d]


def q_at(q, p):
    x, y, z = p
    return q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9]


def simplify(P, N, C, idx, target):
    """returns the triangles left as (vertex, vertex, vertex) of the original vertex list"""
    key, pid, pos, copies = {}, [], [], []
    for i, p in enumerate(P):
        k = tuple(round(v * WELD) for v in p)
        if k not in key:
            key[k] = len(pos); pos.append(p); copies.append([])
        pid.append(key[k]); copies[key[k]].append(i)
    tris = {}
    for t in range(0, len(idx), 3):
        c = idx[t:t + 3]
        if len({pid[v] for v in c}) == 3:
            tris[t // 3] = list(c)
    around = [set() for _ in pos]
    Q = [[0.0] * 10 for _ in pos]
    near = lambda a, b: abs(a[0] - b[0]) + abs(a[1] - b[1]) + abs(a[2] - b[2]) < 0.06
    edges = {}
    for t, c in tris.items():
        p = [pid[v] for v in c]
        n = cross(sub(pos[p[1]], pos[p[0]]), sub(pos[p[2]], pos[p[0]]))
        area = math.sqrt(dot(n, n)) / 2
        n = unit(n)
        q = plane_q(n, -dot(n, pos[p[0]]), area)
        for v in p:
            around[v].add(t)
            Q[v] = [x + y for x, y in zip(Q[v], q)]
        for i in range(3):
            a, b = p[i], p[(i + 1) % 3]
            edges.setdefault((min(a, b), max(a, b)), []).append((t, n, C[c[i]]))
    for (a, b), fs in edges.items():                                    # hold paint borders and open rims in place
        border = len(fs) != 2 or not near(fs[0][2], fs[1][2])
        if border:
            e = sub(pos[b], pos[a]); l2 = dot(e, e)
            for _, n, _c in fs:
                m = unit(cross(e, n))
                q = plane_q(m, -dot(m, pos[a]), l2 * 6.0)
                for v in (a, b):
                    Q[v] = [x + y for x, y in zip(Q[v], q)]

    def cost(a, b):
        """collapse position a onto position b; None = not allowed"""
        qa, qb = Q[a], Q[b]
        e = q_at(qa, pos[b]) + q_at(qb, pos[b])
        d = sub(pos[a], pos[b])
        e = max(e, 0) + 1e-7 * dot(d, d)
        for t in around[a]:
            c = tris[t]
            p = [pid[v] for v in c]
            if b in p:
                continue
            k = p.index(a)
            u, w = pos[p[(k + 1) % 3]], pos[p[(k + 2) % 3]]
            n0, n1 = unit(cross(sub(u, pos[a]), sub(w, pos[a]))), cross(sub(u, pos[b]), sub(w, pos[b]))
            l1 = math.sqrt(dot(n1, n1))
            if l1 < 1e-10 or dot(n0, n1) < 0.25 * l1:
                return None
            if not any(near(C[c[k]], C[v]) for v in copies[b]):
                return None
        return e

    heap, stamp = [], [0] * len(pos)

    def push(a, b):
        for x, y in ((a, b), (b, a)):
            e = cost(x, y)
            if e is not None:
                heapq.heappush(heap, (e, x, y, stamp[x], stamp[y]))
    for a, b in edges:
        push(a, b)
    ring = lambda v: {pid[u] for t in around[v] for u in tris[t]} - {v}
    while len(tris) > target and heap:
        e, a, b, sa, sb = heapq.heappop(heap)
        if stamp[a] != sa or stamp[b] != sb or not around[a]:
            continue
        if len(ring(a) & ring(b)) > 2 + (len(around[a]) > 40):          # would pinch the skin
            continue
        if cost(a, b) is None:
            continue
        for t in list(around[a]):
            c = tris[t]
            p = [pid[v] for v in c]
            if b in p:
                for v in p:
                    around[v].discard(t)
                del tris[t]
                continue
            k = p.index(a)
            old = c[k]
            c[k] = min(copies[b], key=lambda v: (not near(C[old], C[v]), -dot(N[old], N[v])))
            around[b].add(t)
        around[a] = set()
        Q[b] = [x + y for x, y in zip(Q[a], Q[b])]
        stamp[a] += 1; stamp[b] += 1
        for v in ring(b):
            push(v, b)
    return list(tris.values())


def lite(kind, layers):
    js, bin_ = read(os.path.join(MODELS, kind + '.glb'))
    out, views, accs = bytearray(), [], []

    def add(rows, comp, typ, target=None, norm=False, bounds=False):
        while len(out) % 4:
            out.append(0)
        off = len(out)
        for r in rows:
            out.extend(struct.pack('<%d%s' % (len(r), FMT[comp]), *r))
            while (len(out) - off) % 4 and typ != 'SCALAR':
                out.append(0)
        v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(out) - off}
        if target:
            v['target'] = target
        views.append(v)
        a = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(rows), 'type': typ}
        if norm:
            a['normalized'] = True
        if bounds:
            a['min'], a['max'] = [min(c) for c in zip(*rows)], [max(c) for c in zip(*rows)]
        accs.append(a)
        return len(accs) - 1

    keep, note = set(), []
    want = {(kind if k == 'skin' else k): n for k, n in layers.items()}
    for ni, node in enumerate(js['nodes']):
        if 'mesh' not in node:
            continue
        name = node['name'].split('.')[0]
        if name not in want:
            continue
        m = js['meshes'][node['mesh']]
        keep.add(ni)
        for pr in m['primitives']:
            at = pr['attributes']
            data = {k: accessor(js, bin_, i) for k, i in at.items()}
            idx = [r[0] for r in accessor(js, bin_, pr['indices'])]
            ca = js['accessors'][at['COLOR_0']]
            k = {5121: 255, 5123: 65535}.get(ca['componentType'], 1)
            col = [tuple(v / k for v in r[:3]) for r in data['COLOR_0']]
            tris = simplify(data['POSITION'], data['NORMAL'], col, idx, want[name])
            used = {}
            for c in tris:
                for v in c:
                    used.setdefault(v, len(used))
            order = sorted(used, key=used.get)
            new = {}
            for n, i in at.items():
                a = js['accessors'][i]
                new[n] = add([data[n][v] for v in order], a['componentType'], a['type'], 34962, a.get('normalized', False), n == 'POSITION')
            pr['attributes'] = new
            pr['indices'] = add([(used[v],) for c in tris for v in c], 5123, 'SCALAR', 34963)
            note.append('%s %d>%d' % (name, len(idx) // 3, len(tris)))
    missing = set(want) - {js['nodes'][i]['name'].split('.')[0] for i in keep}
    if missing:
        print('  NOT FOUND in', kind, missing)
    for s in js.get('skins', []):
        if 'inverseBindMatrices' in s:
            s['inverseBindMatrices'] = add(accessor(js, bin_, s['inverseBindMatrices']), 5126, 'MAT4')
    # drop the layers left out (their nodes stay as empty joints-free nodes, so no index changes)
    meshes = []
    for i, node in enumerate(js['nodes']):
        if 'mesh' in node:
            if i in keep:
                meshes.append(js['meshes'][node['mesh']]); node['mesh'] = len(meshes) - 1
            else:
                del node['mesh']; node.pop('skin', None)
    js['meshes'], js['accessors'], js['bufferViews'] = meshes, accs, views
    while len(out) % 4:
        out.append(0)
    js['buffers'] = [{'byteLength': len(out)}]
    j = json.dumps(js, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    path = os.path.join(MODELS, kind + '_lite.glb')
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(j) + 8 + len(out)))
        f.write(struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))
    print('LITE %s_lite %.0f KB: %s' % (kind, os.path.getsize(path) / 1024, ', '.join(note)))


if __name__ == '__main__':
    kinds = sys.argv[1:] or list(LITE)
    if len(kinds) > 1:
        from concurrent.futures import ProcessPoolExecutor
        with ProcessPoolExecutor(3) as ex:
            list(ex.map(lite, kinds, [LITE[k] for k in kinds]))
    else:
        lite(kinds[0], LITE[kinds[0]])
    names = sorted(f[:-4] for f in os.listdir(MODELS) if f.endswith('.glb'))
    json.dump(names, open(os.path.join(MODELS, 'index.json'), 'w'))
