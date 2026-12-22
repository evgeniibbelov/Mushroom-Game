"""
Builds public/assets/wildlife/squirrel-rigged.glb: the seated red-squirrel scan (unchanged look) on a proper skeleton with an
eight-bone tail, and baked clips authored here (one file each):

  sit, alert, eat  - sitting up: at rest / alarmed with tail flicks / nibbling with the paws at the mouth
  low, dig         - crouched with the nose down / scratching for a cached nut, tail arched over the back
  hop, run         - unhurried foraging bounds / the full half-bound, tail streaming in a travelling wave
  climb            - bounding up a trunk, belly to the bark, tail laid down the trunk (head-first descent: the game turns it round)
  leap             - stretched out in mid-air

The tail lies against the back in the scan and the surfaces are fused there; rig.detach_tail cuts them apart so it can lift.
Clips play in place; the game scales their rate with the real speed.

  blender -b -P scripts/blender/squirrel/build.py
  blender -b -P scripts/blender/lib/preview.py -- scripts/blender/squirrel run 8   (contact sheet of one clip)
"""
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'lib'))
import rig  # noqa: E402
from bake import bake  # noqa: E402

CLIPS = [(name, name) for name in ('sit', 'alert', 'eat', 'low', 'dig', 'hop', 'run', 'climb', 'leap')]
OUT = os.path.join(rig.REPO, 'public/assets/wildlife/squirrel-rigged.glb')
# The game turns the head (`look`), the ears and the jaw itself.
bake(rig, HERE, CLIPS, OUT, driven=['look', 'ear.', 'jaw'])
