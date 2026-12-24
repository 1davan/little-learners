"""Rainy level hat (home menu): a shiny yellow sou'wester, the same cut as Pip's. Base at y 0, ~1.2 across the brim."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'props'))
from hatkit import Hat, souwester

h = Hat('prop_icon_hat_rain', 0xffd23f)
souwester(h, 0.5, 0xffd23f, 0xe0a51c, 0xfff0a0, 0xe8b020, sz=1.0)
h.build()
