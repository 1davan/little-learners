import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from dinokit import *

# Small things for the sleepy volcano game (lessons/volcano*.js). One model each:
#   prop_volcano_heart    a plump heart of smoke, 1 wide, its middle at y 0.6
#   prop_volcano_star     a plump five-pointed star, 1 wide, its middle at y 0.6
#   prop_volcano_cup      half a coconut for a cup, 0.62 tall, with a bendy straw; layer 'drink' is the juice (the game
#                         sinks it); anchor 'straw' = the end he sips from
#   prop_volcano_roll     the leaf blanket rolled up and tied with a stalk, lying along x, 1.2 wide
#   prop_volcano_think    a thought cloud, 2 wide, flat-fronted, its middle at y 1.2; layers 'dot1', 'dot2' lead down to whoever thinks
#   prop_volcano_bloom    a little flower, 0.42 tall: skin = petals (white, tinted), layers 'eye', 'stem'

WHITE = 0xffffff

ONLY = os.environ.get('ONLY', '').split(',')
def done(c, y=0.3):
    if ONLY != [''] and c.kind.split('_')[-1] not in ONLY:
        return
    c.bone('body', (0, 0, 0), (0, y, 0))
    c.build()

# ---------- heart ----------
c = Dino('prop_volcano_heart', base=WHITE)
c.extras['outline'] = 0.02
lobe = lambda s: tube([(0, 0.24, 0), (s * 0.13, 0.5, 0), (s * 0.24, 0.73, 0)], [0.09, 0.2, 0.25], 16)
c.part('heart', U(0.1, lobe(1), lobe(-1)), bones='body', voxel=0.04, tris=620)
done(c)

# ---------- star ----------
c = Dino('prop_volcano_star', base=WHITE)
c.extras['outline'] = 0.02
pt = [cone((0, 0.6, 0), (math.sin(a) * 0.4, 0.6 + math.cos(a) * 0.4, 0), 0.23, 0.085) for a in (2 * math.pi * k / 5 for k in range(5))]
STAR = U(0.1, *pt)
c.part('star', lambda P: np.maximum(STAR(P), np.abs(P[:, 2]) * 0.9 - 0.15), bones='body', voxel=0.035, tris=760)
done(c)

# ---------- coconut cup ----------
HUSK, HUSK_D, MEAT, JUICE = 0x9a6a45, 0x7c5236, 0xfff4e0, 0xff9f6e
c = Dino('prop_volcano_cup', base=HUSK)
c.extras['outline'] = 0.018
OUT, INN = ell((0, 0.4, 0), (0.46, 0.42, 0.46)), ell((0, 0.43, 0), (0.385, 0.35, 0.385))
RIMY = lambda P: P[:, 1] - 0.56
c.part('husk', floor_flat(sub(0.03, sub(0.02, OUT, INN), lambda P: -RIMY(P)), y=0.02, k=0.06), bones='body', voxel=0.028, tris=1500, paints=[
    (HUSK_D, lambda P, N: np.abs(np.sin(np.arctan2(P[:, 0], P[:, 2]) * 7 + np.sin(P[:, 1] * 9))) * 0.1 - 0.022), (MEAT, lambda P, N: np.minimum(0.525 - P[:, 1], ell((0, 0.43, 0), (0.41, 0.375, 0.41))(P)))])
STR = [(0.06, 0.16, 0.16), (0.1, 0.62, 0.1), (0.1, 0.84, 0.03), (0.07, 0.97, -0.14), (0.02, 1.0, -0.62)]
sA = along(STR)
c.part('straw', tube(STR, [0.042] * 5, 40), bones='body', voxel=0.018, tris=560, base=0xffffff, paints=[(0xff7f92, lambda P, N: np.abs((sA(P)[0] * 7) % 1 - 0.5) - 0.25)])
c.layer_part('drink', 'juice', ell((0, 0.47, 0), (0.37, 0.05, 0.37)), 'body', JUICE, voxel=0.03, tris=220)
c.anchor('straw', STR[-1], 'body')
done(c)

# ---------- the rolled leaf ----------
LEAF, LEAF_D, LEAF_L = 0x6fbf5e, 0x4f9d4e, 0x9ad878
c = Dino('prop_volcano_roll', base=LEAF)
c.extras['outline'] = 0.02
R0 = 0.27
def ROLL(P):
    a, r = np.arctan2(P[:, 1] - R0, P[:, 2]), np.hypot(P[:, 1] - R0, P[:, 2])
    turn = (a / (2 * math.pi) + 0.25) % 1
    d = r - R0 * (0.93 + 0.07 * turn)
    return np.maximum(d, np.abs(P[:, 0]) - 0.6 + 0.02 * np.cos(P[:, 2] * 30)) 
def ENDS(P):       # the swirl showing at each end
    a, r = np.arctan2(P[:, 1] - R0, P[:, 2]), np.hypot(P[:, 1] - R0, P[:, 2])
    return np.abs(((r / 0.092 - a / (2 * math.pi)) % 1) - 0.5) * 0.092 - 0.014
c.part('roll', lambda P: U(0, ROLL)(P), bones='body', voxel=0.035, tris=1000, paints=[
    (LEAF_L, lambda P, N: np.maximum(0.57 - np.abs(P[:, 0]), -0.0)), (LEAF_D, lambda P, N: np.maximum(0.57 - np.abs(P[:, 0]), ENDS(P)))])
c.part('tie', U(0.02, *[lambda P, x=x: np.hypot(np.hypot(P[:, 1] - R0, P[:, 2]) - R0 * 1.0, P[:, 0] - x) - 0.036 for x in (-0.05, 0.05)],
                ell((0, R0 * 2.02, 0.05), (0.075, 0.06, 0.06)), ell((-0.14, R0 * 2.1, 0.06), (0.12, 0.05, 0.035), (0, 0, 20)), ell((0.14, R0 * 2.1, 0.06), (0.12, 0.05, 0.035), (0, 0, -20))),
       bones='body', voxel=0.02, tris=700, base=0xf6d08a)
done(c)

# ---------- thought cloud ----------
c = Dino('prop_volcano_think', base=0xfffaf0)
c.extras['outline'] = 0.03
flat = 0.34
puffs = [((-0.62, 0.02), 0.4), ((-0.3, 0.32), 0.44), ((0.2, 0.36), 0.46), ((0.62, 0.14), 0.42), ((0.6, -0.2), 0.36), ((0.18, -0.36), 0.42), ((-0.3, -0.34), 0.4), ((-0.68, -0.2), 0.32), ((0, 0), 0.6)]
c.part('cloud', U(0.09, *[ell((x, 1.2 + y, 0), (r, r, r * flat)) for (x, y), r in puffs]), bones='body', voxel=0.05, tris=1400)
c.layer_part('dot1', 'dot1', ell((-0.78, 0.48, 0), (0.17, 0.15, 0.08)), 'body', 0xfffaf0, voxel=0.03, tris=200)
c.layer_part('dot2', 'dot2', ell((-1.02, 0.25, 0), (0.1, 0.09, 0.05)), 'body', 0xfffaf0, voxel=0.02, tris=140)
done(c)

# ---------- bloom ----------
c = Dino('prop_volcano_bloom', base=WHITE)
c.extras['outline'] = 0.012
F = Frame((0, 0.34, 0.02), (0, 0.42, 1), (0, -1, 0.42))       # the flower looks up and out at her (its y axis)
pet = [F.f(ell((math.sin(a) * 0.125, 0, math.cos(a) * 0.125), (0.088, 0.034, 0.105), (0, math.degrees(a), 0))) for a in (2 * math.pi * k / 5 for k in range(5))]
c.part('petals', U(0.012, *pet), bones='body', voxel=0.02, tris=330)
c.layer_part('eye', 'eye', F.f(ell((0, 0.03, 0), (0.068, 0.04, 0.068))), 'body', 0xffcf4a, voxel=0.016, tris=70)
c.layer_part('stem', 'stem', U(0.02, tube([(0, -0.03, 0), (0.015, 0.16, -0.02), (0, 0.33, 0.0)], [0.02, 0.018, 0.018], 8), ell((0.085, 0.09, 0.0), (0.09, 0.022, 0.045), (0, 0, 32)), ell((-0.075, 0.07, 0.02), (0.08, 0.022, 0.04), (0, 0, -34))),
             'body', 0x62a852, voxel=0.018, tris=110)
done(c)
