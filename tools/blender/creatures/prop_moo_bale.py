"""Square hay bale for the farm chorus's stack (Who says moo?). 1.48 wide x 1.08 tall x 0.76 deep, origin on the ground at
its middle. Calm on purpose, because animals stand in front of it: pressed flakes in two close tones, two cords sunk in
soft grooves. TINTABLE, so neighbouring bales differ a little."""
import sys, os, math
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from kit import Prop

HAY, HAY_D, TWINE = 0xecce7e, 0xe2c06c, 0xb98a54
W, H, D = 0.735, 0.54, 0.375
p = Prop('prop_moo_bale', base=HAY, target_faces=2200, voxel=0.016, smooth=2)
p.box((0, H, 0), (W, H, D), bevel=0.085)
# flakes: soft upright bands, a little wavy, in two close tones
p.paint_fn(lambda q, n: math.sin(q.x * 21.0 + math.sin(q.y * 3.1) * 0.5) > 0.35, HAY_D)
p.layer('twine', base=TWINE, target_faces=700, voxel=0.01)
R = 0.085
for x in (-0.36, 0.36):
    pts = []
    for cz, cy, a0 in ((D - R, 2 * H - R, 0), (-D + R, 2 * H - R, 90), (-D + R, R, 180), (D - R, R, 270)):
        for k in range(6):
            a = math.radians(a0 + 90 * k / 5)
            pts.append((x, cy + (R + 0.004) * math.sin(a), cz + (R + 0.004) * math.cos(a)))
    p.tube(pts, 0.02, closed=True, rseg=8)
p.layer('skin')
p.bone('body', (0, 0, 0), (0, 1.0, 0))
p.extras['argMode'] = 'tint'
p.extras['argDefault'] = 0xffffff
p.extras['outline'] = 0.018
p.build()
