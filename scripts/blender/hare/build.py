"""
Builds public/assets/wildlife/hare-rigged.glb: the seated hare scan (unchanged look) skinned to a proper skeleton, with
baked animation clips authored here:

  sit    - seated at rest, breathing
  alert  - sitting up with straight forelegs and the head high
  graze  - tipped forward over the forelegs, muzzle working at the grass
  hop    - the slow foraging gait (forefeet one after the other, then both hind feet swung up together)
  run    - the gallop (forefeet land in turn, back flexes, hind feet land ahead of them, push off, long stretched flight)

The gaits are written in clip files (gallop.py, hop.py, ...) as body keys plus foot tracks; the legs are posed by IK and
the result is baked to plain bone rotations, so the GLB has no constraints. Clips play in place: the game moves the
animal and scales the playback rate with its speed (stride lengths are printed at the end).

  blender -b -P scripts/blender/hare/build.py
  blender -b -P scripts/blender/lib/preview.py -- scripts/blender/hare gallop 12   (contact sheet of one clip)
"""
import os, sys, math

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'lib'))
import rig  # noqa: E402
from bake import bake  # noqa: E402

FPS = 60
OUT = os.path.join(rig.REPO, 'public/assets/wildlife/hare-rigged.glb')
CLIPS = [('sit', 'sit'), ('alert', 'alert'), ('graze', 'graze'), ('hop', 'hop'), ('run', 'gallop')]


def main():
    # The game turns the head (`look`) and the ears itself (animateAnimal, animateEars), so the clips leave those bones alone.
    bake(rig, HERE, CLIPS, OUT, driven=['look', 'ear.', 'ear2.'], fps=FPS)


main()
