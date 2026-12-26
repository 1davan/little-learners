"""Penguin shop (Snow Island). One script, several models (ONLY=prop_shopk_till,... builds a subset). All in game space
(x right, y up, z toward us), static: shop-stage.js bakes each one into a single mesh.
  prop_shopk_counter  the shop counter, 8.3 long (x -3.1..5.2), worktop surface at y TOP = 1.5, z -0.93..0.87. Teal
                      panelled front with a flat middle and a little ledge (y 0.17) where the picture list stands; a
                      wooden coin rail along the front edge of the top (coins stand at z RAIL, on y TOP + 0.05).
  prop_shopk_shelf    the shelf unit behind it: two boards (tops at y S1, S2), side posts, striped awning.
  prop_shopk_belt     the belt's wooden frame with rollers at x -1.62 and 1.98 (the moving band is drawn in code).
  prop_shopk_scan     the scanner: a chunky block with a glass window at belt height; two posts behind it.
                      layer 'light' (white: tinted red or green in game): the front bar and the two lamps.
  prop_shopk_till     the till, origin at the middle of its bottom: rounded body, sloping keys, a little screen and, on
                      its left, the big gold coin slot (mouth centre at x SLOT_X, y SLOT_Y). The drawer is
  prop_shopk_drawer   its own model (same origin); it slides out along +z.
  prop_shopk_bag      a paper carrier bag, open at the top (1.3 wide, 1.3 tall), hollow, a penguin on the front.
  prop_shopk_board    the picture list's board (3.5 x 1.28), the same on both sides, origin at its centre.
  prop_shopk_tile     one picture tile (1 x 1), origin at its centre.
  prop_shopk_cap      Penguin's shopkeeper cap (origin: where it sits on the head).
  prop_shopk_stove    a round little stove with a glowing window (layer 'fire') and a pipe, 3.9 tall.
  prop_shopk_stool    the stool Penguin stands on, 1.62 tall.
  prop_shopk_stall    the toy shop for the home page, 1.9 wide, 2.05 tall."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from kit import rounded, circle_poly, star_poly, arc
from skit import SProp

ONLY = [s for s in os.environ.get('ONLY', '').split(',') if s]
TOP, RAIL = 1.5, 0.62
S1, S2 = 2.56, 4.2
TEAL, TEAL_D, TEAL_L = 0x4fb0ba, 0x2f8792, 0x86d2d6
WOOD, WOOD_D, WOOD_L = 0xe2a663, 0xbd7d42, 0xf2c48a
CREAM, CORAL, CORAL_D, GOLD, NAVY = 0xfff3dc, 0xff7465, 0xd9503f, 0xffc531, 0x33406e


def rrect(hx, hy, r, n=5, cx=0.0, cy=0.0):
    return [(cx + x, cy + y) for x, y in rounded([(-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy)], r, n=n, closed=True)]


def counter():
    p = SProp('prop_shopk_counter', base=TEAL)
    x0, x1 = -3.0, 5.1
    cx, hx = (x0 + x1) / 2, (x1 - x0) / 2
    p.box((cx, 0.73, 0), (hx, 0.63, 0.7), bevel=0.05)
    # raised panels either side of the flat middle, each with a paler field
    p.layer('panels', base=TEAL_L)
    panels = [(-2.4, 0.46), (2.42, 0.5), (3.52, 0.5), (4.58, 0.44)]
    for x, h in panels:
        p.prism(rrect(h, 0.46, 0.1, cx=x, cy=0.76), 0.69, 0.74, bevel=0.02)
    p.layer('fields', base=TEAL)
    for x, h in panels:
        p.prism(rrect(h - 0.1, 0.36, 0.06, cx=x, cy=0.76), 0.735, 0.752, bevel=0.008)
    p.layer('foot', base=TEAL_D)
    p.box((cx, 0.09, 0), (hx + 0.03, 0.09, 0.74), bevel=0.03)
    p.box((cx, 1.32, 0), (hx + 0.03, 0.05, 0.74), bevel=0.02)
    for x in (-1.84, 1.84):                       # slim pilasters frame the list's place
        p.box((x, 0.75, 0.72), (0.05, 0.55, 0.04), bevel=0.02)
    # the worktop: four long planks, softly rounded front edge
    p.layer('top', base=WOOD_L)
    zs = [(-0.93, -0.43), (-0.42, 0.0), (0.01, 0.43), (0.44, 0.87)]
    for i, (a, b) in enumerate(zs):
        p.box((cx, TOP - 0.07, (a + b) / 2), (hx + 0.1, 0.07, (b - a) / 2), bevel=0.02 if i < 3 else 0.045)
    p.paint_fn(lambda q, n: -0.42 < q.z < 0.0 or q.z > 0.435, 0xeebd80)
    p.paint_fn(lambda q, n: n.y < 0.5, 0xd99c58)
    # the ledge the list stands on
    p.layer('ledge', base=WOOD)
    p.box((0, 0.115, 0.88), (1.82, 0.045, 0.17), bevel=0.03)
    p.box((0, 0.17, 1.03), (1.82, 0.06, 0.025), bevel=0.02)
    # the coin rail: a base board, two round lips and a bead at each end
    p.layer('rail', base=WOOD)
    p.box((0.12, TOP + 0.025, RAIL), (2.12, 0.025, 0.17), bevel=0.02)
    for z in (RAIL - 0.115, RAIL + 0.115):
        p.tube([(-1.96, TOP + 0.085, z), (2.2, TOP + 0.085, z)], 0.036, rseg=10)
    p.layer('beads', base=CORAL)
    for x in (-1.98, 2.22):
        for z in (RAIL - 0.115, RAIL + 0.115):
            p.lathe([(0.075 * math.cos(a), 0.075 * math.sin(a)) for a in [math.pi * (k / 10 - 0.5) for k in range(11)]], pos=(x, TOP + 0.09, z), seg=20)
    p.extras['outline'] = 0.022
    p.build()


def awning(p, w, y, z0, z1, drop, val, n, wide, col, white, bev=0.02):
    """a striped awning: n stripes across +-w, from (y, z0) down by drop to z1, each ending in a scallop"""
    sw = 2 * w / n
    ang = math.degrees(math.atan2(drop, z1 - z0))
    L = math.hypot(drop, z1 - z0) / 2
    for k, c in ((1, white), (0, col)):
        p.layer('awn%d' % k, base=c)
        p.layers['awn%d' % k].update(segs=2, psegs=2)
        for i in range(k, n, 2):
            x = -w + sw * (i + 0.5)
            p.box((x, y - drop / 2, (z0 + z1) / 2), (sw / 2 - 0.002, 0.045, L), rot=(ang, 0, 0), bevel=bev)
            yb = y - drop
            pts = [(x - sw / 2 + 0.004, yb + 0.03)] + [(x + (sw / 2 - 0.004) * math.cos(a), yb - 0.05 - val * math.sin(a)) for a in [math.pi - math.pi * q / 8 for q in range(0, 9)]] + [(x + sw / 2 - 0.004, yb + 0.03)]
            p.prism(pts[::-1], z1 - 0.045, z1 + 0.035, bevel=bev)


def shelf():
    p = SProp('prop_shopk_shelf', base=0xcdeae6)
    W, H, ZB, ZF = 2.42, 5.7, -1.98, -0.95
    p.box((0, H / 2, ZB), (W - 0.04, H / 2 - 0.02, 0.05), bevel=0.02)
    # tongue-and-groove seams on the back
    p.layer('seams', base=0xafd8d6)
    for i in range(-3, 4):
        p.box((i * 0.68, H / 2, ZB + 0.052), (0.014, H / 2 - 0.05, 0.004), bevel=0.0)
    p.layer('wood', base=WOOD)
    for s in (-1, 1):
        p.box((s * W, H / 2, (ZB + ZF) / 2 + 0.02), (0.09, H / 2, (ZF - ZB) / 2 + 0.04), bevel=0.04)
    p.layer('boards', base=WOOD_L)
    for y in (S1, S2):
        p.box((0, y - 0.07, (ZB + ZF) / 2 + 0.02), (W - 0.08, 0.07, (ZF - ZB) / 2 + 0.03), bevel=0.035)
    p.paint_fn(lambda q, n: n.y < 0.5, 0xdb9f5c)
    p.layer('trim', base=CORAL)
    for y in (S1, S2):
        p.box((0, y - 0.07, ZF + 0.055), (W - 0.1, 0.03, 0.012), bevel=0.01)
    awning(p, W + 0.16, H + 0.42, ZB + 0.1, ZF + 0.42, 0.55, 0.2, 11, 0.4, CORAL, 0xfffaf0)
    p.layer('cap', base=WOOD)
    p.box((0, H + 0.46, ZB + 0.08), (W + 0.2, 0.08, 0.12), bevel=0.05)
    p.extras['outline'] = 0.022
    p.build()


def belt():
    p = SProp('prop_shopk_belt', base=WOOD)
    y0, y1, z, hz = TOP, TOP + 0.15, -0.15, 0.5
    for s in (-1, 1):
        p.box((0.18, TOP + 0.085, z + s * hz), (1.86, 0.085, 0.055), bevel=0.035)
    p.layer('rollers', base=0x8a93b0)
    for x in (-1.62, 1.98):
        p.cyl((x, TOP + 0.075, z - 0.44), 0.07, 0.88, rot=(90, 0, 0), bevel=0.01, seg=18)
    p.layer('bolts', base=GOLD)
    for x in (-1.5, -0.8, 0.86, 1.36, 1.86):
        p.lathe([(0, 0), (0.045, 0), (0.035, 0.03), (0, 0.035)], pos=(x, TOP + 0.09, z + hz + 0.05), rot=(90, 0, 0), seg=12)
    p.extras['outline'] = 0.018
    p.build()


def scan():
    p = SProp('prop_shopk_scan', base=0xf4f6fb)
    z = -0.15
    top = TOP + 0.16
    # the block: a rounded slab wider than the belt, with the glass let into it
    p.box((0, TOP + 0.075, z), (0.68, 0.082, 0.62), bevel=0.05)
    p.layer('glass', base=0x2c4a63)
    p.box((0, top, z), (0.5, 0.008, 0.42), bevel=0.006)
    p.layer('rim', base=0xb9c4d8)
    q = [(x, top + 0.004, z + zz) for x, zz in rrect(0.52, 0.44, 0.08)]
    p.tube(q, 0.022, closed=True, rseg=8)
    p.layer('post', base=0xf4f6fb)
    for s in (-1, 1):
        p.cyl((s * 0.74, TOP, -0.8), 0.1, 0.06, bevel=0.02, seg=18)
        p.cyl((s * 0.74, TOP, -0.8), 0.045, 0.62, bevel=0.0, seg=14)
        p.cyl((s * 0.74, TOP + 0.58, -0.8), 0.105, 0.06, bevel=0.02, seg=18)
    # the lights: a chunky bar on the front of the block, a round lamp on each post
    p.layer('light', base=0xffffff)
    p.prism(rrect(0.46, 0.036, 0.034, n=4, cy=TOP + 0.082), z + 0.6, z + 0.65, bevel=0.015)
    for s in (-1, 1):
        p.lathe([(0, 0), (0.09, 0.0), (0.125, 0.06), (0.125, 0.13), (0.085, 0.21), (0, 0.24)], pos=(s * 0.74, TOP + 0.63, -0.8), seg=22)
    p.extras['outline'] = 0.02
    p.build()


SLOT_X, SLOT_Y = -0.46, 1.2


def till():
    p = SProp('prop_shopk_till', base=CORAL)
    # body: the drawer's housing below, the sloping keyboard above
    prof = rounded([(-0.55, 0.44), (0.46, 0.44), (0.42, 0.6), (-0.06, 0.98), (-0.55, 0.98)], 0.07, n=4, closed=True)
    p.prism(prof, -0.92, 0.92, bevel=0.05, axis='x')
    for s in (-1, 1):
        p.box((s * 0.88, 0.22, -0.045), (0.06, 0.22, 0.505), bevel=0.04)
    p.box((0, 0.22, -0.5), (0.9, 0.22, 0.05), bevel=0.03)
    p.layer('base', base=CORAL_D)
    p.box((0, 0.035, -0.045), (0.95, 0.035, 0.53), bevel=0.025)
    p.layer('dark', base=0x7a2f35)                      # inside the housing
    p.box((0, 0.24, -0.42), (0.8, 0.18, 0.02), bevel=0.005)
    # keys on the slope (right two thirds)
    ang = math.degrees(math.atan2(0.38, 0.48))
    cols = [0xfff6e2, 0x86d2d6, GOLD]
    for c in range(3):
        p.layer('keys%d' % c, base=cols[c])
        for r in range(2):
            t = 0.33 + r * 0.38
            z, y = 0.42 + (-0.48) * t, 0.6 + 0.38 * t
            x = 0.12 + c * 0.27
            p.box((x, y + 0.02, z + 0.015), (0.1, 0.035, 0.085), rot=(ang, 0, 0), bevel=0.03)
    # the screen on a short neck
    p.layer('head', base=CORAL)
    p.box((0.39, 1.04, -0.36), (0.1, 0.1, 0.07), bevel=0.03)
    p.box((0.39, 1.32, -0.36), (0.46, 0.25, 0.1), bevel=0.08)
    p.layer('screen', base=0x23415c)
    p.prism(rrect(0.37, 0.17, 0.07, cx=0.39, cy=1.32), -0.27, -0.25, bevel=0.006)
    p.layer('glow', base=0xffd75a)
    p.lathe([(0, 0), (0.1, 0), (0.1, 0.012), (0, 0.012)], pos=(0.39, 1.32, -0.25), rot=(90, 0, 0), seg=24)
    p.layer('glow2', base=0xfff0b0)
    p.prism([(a * 1.0 + 0.39, b + 1.32) for a, b in star_poly(0.06)], -0.24, -0.228, bevel=0.0)
    # the coin slot: a gold trough open at the top, with a tall round plate behind it that says "coins here"
    p.layer('slot', base=GOLD)
    sx, sz = SLOT_X, -0.12
    p.box((sx, 1.05, sz + 0.15), (0.42, 0.15, 0.055), bevel=0.045)           # front lip
    p.box((sx, 1.05, sz - 0.15), (0.42, 0.15, 0.055), bevel=0.045)           # back lip
    for s in (-1, 1):
        p.box((sx + s * 0.4, 1.05, sz), (0.055, 0.15, 0.2), bevel=0.045)
    p.prism([(sx + 0.42 * math.cos(a), 1.12 + 0.62 * math.sin(a) ** 0.8) for a in [math.pi * k / 24 for k in range(25)]], sz - 0.26, sz - 0.17, bevel=0.03)
    p.layer('slotin', base=0x5b3a20)
    p.box((sx, 0.99, sz), (0.36, 0.01, 0.1), bevel=0.0)
    p.layer('mark', base=0xe89a1c)                                          # a coin drawn on the plate
    p.ring((sx, 1.42, sz - 0.168), 0.2, 0.026, rot=(90, 0, 0), seg=32, rseg=8)
    p.prism([(a + sx, b + 1.42) for a, b in star_poly(0.12)], sz - 0.172, sz - 0.15, bevel=0.006)
    p.extras['outline'] = 0.02
    p.build()


def drawer():
    p = SProp('prop_shopk_drawer', base=0xfff0d6)
    p.box((0, 0.24, 0.43), (0.8, 0.17, 0.035), bevel=0.03)
    p.layer('tray', base=0xd7a064)
    p.box((0, 0.1, 0.0), (0.76, 0.02, 0.4), bevel=0.01)
    for s in (-1, 1):
        p.box((s * 0.75, 0.18, 0.0), (0.02, 0.09, 0.4), bevel=0.01)
        p.box((s * 0.25, 0.17, 0.0), (0.015, 0.07, 0.4), bevel=0.008)
    p.box((0, 0.18, -0.39), (0.76, 0.09, 0.015), bevel=0.01)
    p.layer('knob', base=GOLD)
    p.tube(rounded([(-0.2, 0.26, 0.46), (-0.2, 0.26, 0.54), (0.2, 0.26, 0.54), (0.2, 0.26, 0.46)], 0.05), 0.03, rseg=10)
    p.layer('coins', base=GOLD)
    for i, x in enumerate((-0.5, 0.0, 0.5)):
        for k in range(4):
            p.cyl((x + 0.05 * math.sin(k * 2 + i), 0.12 + k * 0.05, 0.12 + 0.04 * math.cos(k * 3 + i)), 0.17, 0.045, bevel=0.012, seg=20)
    p.extras['outline'] = 0.018
    p.build()


def bag():
    KRAFT, KRAFT_D, KRAFT_L = 0xeec48c, 0xcf9a5c, 0xf8d9a8
    p = SProp('prop_shopk_bag', base=KRAFT)
    HX, HZ, H, t = 0.64, 0.42, 1.3, 0.022
    # walls that lean out a touch at the top; the sides fold in along a crease like a real paper bag
    def ring(y, o):
        k = 0.94 + 0.06 * y / H
        fold = 0.05 * (0.35 + 0.65 * y / H)
        hx, hz = HX * k - o, HZ * k - o
        return [(-hx, y, hz), (hx, y, hz), (hx - fold, y, 0), (hx, y, -hz), (-hx, y, -hz), (-hx + fold, y, 0)]
    ys = [0.0, 0.45, 0.9, H]
    V, F = [], []
    for o in (0.0, t):
        for y in ys:
            V += ring(max(y, 0.03) if o else y, o)
    n, m = 6, len(ys)
    for o in range(2):
        for r in range(m - 1):
            for i in range(n):
                a, b = o * m * n + r * n + i, o * m * n + r * n + (i + 1) % n
                F.append((a, b, b + n, a + n) if o == 0 else (b, a, a + n, b + n))
    for i in range(n):                                   # the rim, and the two floors
        a, b = (m - 1) * n + i, (m - 1) * n + (i + 1) % n
        F.append((a, b, b + m * n, a + m * n))
    F.append(tuple(range(n - 1, -1, -1))); F.append(tuple(m * n + i for i in range(n)))
    p.mesh(V, F, bevel=0.0)
    p.paint_fn(lambda q, n: abs(q.x) < HX * (0.94 + 0.06 * q.y / H) - 0.012 and abs(q.z) < HZ * (0.94 + 0.06 * q.y / H) - 0.012, 0xb9854c)   # inside
    p.layer('hem', base=KRAFT_L)                      # a folded-over top edge
    k = 0.997
    for s in (-1, 1):
        p.box((0, H - 0.075, s * (HZ * k)), (HX * k, 0.075, 0.018), bevel=0.012)
        for z in (-1, 1):
            p.box((s * (HX - 0.024), H - 0.075, z * HZ * 0.5), (0.016, 0.075, HZ * 0.5), rot=(0, s * z * 6.0, 0), bevel=0.01)
    p.layer('handle', base=CORAL)
    for s in (-1, 1):
        p.tube(rounded([(-0.26, H - 0.1, s * (HZ + 0.026)), (-0.26, H + 0.26, s * (HZ + 0.02)), (0.26, H + 0.26, s * (HZ + 0.02)), (0.26, H - 0.1, s * (HZ + 0.026))], 0.16, n=6), 0.032, rseg=10)
    # the shop's badge: a round snowy sticker with a penguin's face
    def disc(x, y, rx, ry, z, d, name, c):
        p.layer(name, base=c)
        p.prism([(x + rx * math.cos(a), y + ry * math.sin(a)) for a in [math.tau * i / 28 for i in range(28)]], z, z + d, bevel=0.006)
    zf = HZ * 0.965
    disc(0, 0.56, 0.36, 0.36, zf - 0.02, 0.045, 'badge', 0xffffff)
    disc(0, 0.55, 0.26, 0.27, zf + 0.01, 0.035, 'face', NAVY)
    disc(-0.085, 0.53, 0.125, 0.16, zf + 0.03, 0.03, 'maskL', 0xfffaf0)
    disc(0.085, 0.53, 0.125, 0.16, zf + 0.03, 0.03, 'maskR', 0xfffaf0)
    disc(-0.09, 0.585, 0.032, 0.042, zf + 0.05, 0.022, 'eyeL', 0x2a2440)
    disc(0.09, 0.585, 0.032, 0.042, zf + 0.05, 0.022, 'eyeR', 0x2a2440)
    p.layer('beak', base=0xff9a2e)
    p.prism([(-0.065, 0.53), (0.065, 0.53), (0, 0.45)][::-1], zf + 0.05, zf + 0.085, bevel=0.012)
    p.extras['outline'] = 0.018
    p.build()


def board():
    p = SProp('prop_shopk_board', base=0xfff6e4)
    HX, HY = 1.75, 0.63
    p.box((0, 0, 0), (HX - 0.06, HY - 0.06, 0.028), bevel=0.015)
    p.layer('frame', base=WOOD)
    for s in (-1, 1):
        p.box((0, s * (HY - 0.05), 0), (HX, 0.055, 0.055), bevel=0.035)
        p.box((s * (HX - 0.05), 0, 0), (0.055, HY, 0.055), bevel=0.035)
    p.layer('pegs', base=GOLD)
    for x in (-1, 1):
        for y in (-1, 1):
            for z in (-1, 1):
                p.lathe([(0, 0), (0.035, 0), (0.026, 0.022), (0, 0.027)], pos=(x * (HX - 0.05), y * (HY - 0.05), z * 0.053), rot=(90 * z, 0, 0), seg=12)
    p.extras['outline'] = 0.018
    p.build()


def tile():
    p = SProp('prop_shopk_tile', base=0xffffff)
    p.prism(rrect(0.47, 0.47, 0.12), -0.022, 0.022, bevel=0.014)
    p.extras['outline'] = 0.016
    p.build()


def cap():
    p = SProp('prop_shopk_cap', base=0xfffaf0)
    # a paper shop cap: a striped boat shape with a turned-up coral band
    n = 40
    def loop(rx, rz, y, dip=0.0):
        return [(rx * math.cos(a), y - dip * math.cos(a) ** 2, rz * math.sin(a)) for a in [math.tau * i / n for i in range(n)]]
    rings = [loop(0.44, 0.36, 0.0), loop(0.47, 0.375, 0.2, -0.05), loop(0.42, 0.24, 0.36, -0.06), loop(0.36, 0.1, 0.44, -0.05), loop(0.3, 0.02, 0.45, -0.04)]
    V = [v for r in rings for v in r]
    F = [(r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i) for r in range(len(rings) - 1) for i in range(n)]
    F.append(tuple(range(n))); F.append(tuple((len(rings) - 1) * n + i for i in range(n)))
    p.mesh(V, F)
    p.paint_fn(lambda q, nn: int(math.floor((q.x + 5) / 0.115)) % 2 == 0, 0xffb3a6)
    p.layer('band', base=CORAL)
    p.tube(loop(0.468, 0.385, 0.07), 0.062, closed=True, rseg=10)
    p.extras['outline'] = 0.018
    p.build()


def stove():
    IRON, IRON_L = 0x5a6fa0, 0x7d90bd
    p = SProp('prop_shopk_stove', base=IRON)
    p.lathe(rounded([(0, 0.42), (0.62, 0.42), (0.86, 0.9), (0.86, 1.35), (0.62, 1.85), (0, 1.85)], 0.2, n=6), seg=40)
    p.layer('trim', base=IRON_L)
    p.cyl((0, 0.3, 0), 0.72, 0.14, bevel=0.05, seg=36)
    p.cyl((0, 1.82, 0), 0.7, 0.12, bevel=0.05, seg=36)
    p.cyl((0, 1.9, -0.1), 0.2, 2.0, bevel=0.0, seg=22)
    for y in (2.5, 3.3):
        p.cyl((0, y, -0.1), 0.24, 0.1, bevel=0.03, seg=22)
    for x, z in ((-0.45, 0.35), (0.45, 0.35), (-0.45, -0.4), (0.45, -0.4)):
        p.cyl((x, 0, z), 0.07, 0.34, r2=0.12, bevel=0.03, seg=14)
    p.layer('door', base=0x46588a)
    p.prism(rrect(0.42, 0.34, 0.2, cy=1.12), 0.74, 0.9, bevel=0.04)
    p.layer('fire', base=0xffb347)
    p.prism(rrect(0.31, 0.23, 0.14, cy=1.12), 0.88, 0.915, bevel=0.01)
    p.layer('flame', base=0xffe27a)
    for x, h in ((-0.13, 0.2), (0.0, 0.32), (0.14, 0.22)):
        p.prism(rounded([(x - 0.075, 0.92), (x + 0.075, 0.92), (x + 0.02, 0.92 + h)], 0.05, n=4, closed=True), 0.905, 0.93, bevel=0.008)
    p.layer('knob', base=GOLD)
    p.lathe([(0, 0), (0.06, 0.0), (0.075, 0.05), (0.04, 0.09), (0, 0.1)], pos=(0.36, 0.8, 0.88), rot=(90, 0, 0), seg=14)
    p.lathe([(0, 0), (0.08, 0.0), (0.1, 0.07), (0.05, 0.13), (0, 0.14)], pos=(0.0, 1.93, 0.42), seg=16)
    p.extras['outline'] = 0.022
    p.build()


def stall():
    p = SProp('prop_shopk_stall', base=TEAL)
    p.box((0, 0.36, 0.1), (0.84, 0.33, 0.32), bevel=0.04)
    p.layer('foot', base=TEAL_D)
    p.box((0, 0.05, 0.1), (0.87, 0.05, 0.35), bevel=0.025)
    p.layer('list', base=0xfffaf0)
    p.prism(rrect(0.5, 0.2, 0.05, cy=0.36), 0.41, 0.45, bevel=0.012)
    p.layer('wood', base=WOOD_L)
    p.box((0, 0.73, 0.1), (0.93, 0.05, 0.4), bevel=0.035)
    p.layer('posts', base=WOOD)
    for s in (-1, 1):
        p.box((s * 0.84, 1.1, -0.3), (0.05, 1.1, 0.05), bevel=0.025)
        p.box((s * 0.84, 1.18, 0.36), (0.04, 0.42, 0.04), bevel=0.02)
    # a coin and an apple on the list
    p.layer('coin', base=GOLD)
    p.lathe([(0, 0), (0.125, 0), (0.125, 0.03), (0, 0.03)], pos=(0.24, 0.36, 0.445), rot=(90, 0, 0), seg=24)
    p.layer('star', base=0xfff0b0)
    p.prism([(a + 0.24, b + 0.36) for a, b in star_poly(0.075)], 0.47, 0.485, bevel=0.0)
    p.layer('app', base=0xf0413f)
    p.lathe([(0, -0.11), (0.06, -0.115), (0.125, -0.05), (0.13, 0.03), (0.08, 0.1), (0, 0.07)], pos=(-0.24, 0.35, 0.44), scale=(1, 0.35), seg=24)
    p.layer('leaf', base=0x4caf50)
    p.box((-0.19, 0.475, 0.45), (0.05, 0.022, 0.012), rot=(0, 0, 30), bevel=0.01)
    awning(p, 0.98, 1.98, -0.36, 0.55, 0.36, 0.13, 7, 0.3, CORAL, 0xfffaf0, bev=0.018)
    p.extras['outline'] = 0.02
    p.build()


def stool():
    # what Penguin stands on: a tall round step stool, 1.62 high
    p = SProp('prop_shopk_stool', base=WOOD_L)
    p.cyl((0, 1.5, 0), 0.74, 0.12, bevel=0.04, seg=32)
    p.layer('legs', base=WOOD)
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        p.tube([(math.cos(a) * 0.66, 0, math.sin(a) * 0.66), (math.cos(a) * 0.5, 1.52, math.sin(a) * 0.5)], 0.07, rseg=12)
    p.layer('ring', base=TEAL)
    p.cyl((0, 0.62, 0), 0.62, 0.07, bevel=0.03, seg=32)
    p.extras['outline'] = 0.022
    p.build()


ALL = dict(prop_shopk_stool=stool, prop_shopk_counter=counter, prop_shopk_shelf=shelf, prop_shopk_belt=belt, prop_shopk_scan=scan, prop_shopk_till=till,
           prop_shopk_drawer=drawer, prop_shopk_bag=bag, prop_shopk_board=board, prop_shopk_tile=tile, prop_shopk_cap=cap,
           prop_shopk_stove=stove, prop_shopk_stall=stall)
for k, f in ALL.items():
    if not ONLY or k in ONLY:
        f()
