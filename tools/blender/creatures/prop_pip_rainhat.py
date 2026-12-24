"""Pip's rainy-day sou'wester (worn on Pip's head bone, see app/src/engine/piphat.js). Sky blue so it reads on a yellow
chick: a panelled crown with a button, and a brim that slopes off all round and runs longer at the back.
Opening 0.82 x 0.74 at y 0. Hat space: base of the crown at y 0, front +z."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from hatkit import Hat, souwester

h = Hat('prop_pip_rainhat', 0x4fa8ff)
souwester(h, 1.0, 0x4fa8ff, 0x3a83d8, 0xa9d8ff, 0x3a8be6, sz=0.92)
h.build()
