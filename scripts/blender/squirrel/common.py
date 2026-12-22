"""Helpers shared by the squirrel clips: the tail is shaped by the direction of each of its segments, not by joint angles."""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from joints import TAIL, BONES

# TAIL holds (z, y); the angle is measured from +z (forward) toward +y (up).
REST_TAIL = [math.degrees(math.atan2(TAIL[i + 1][1] - TAIL[i][1], TAIL[i + 1][0] - TAIL[i][0])) for i in range(len(TAIL) - 1)]
_b = {name: (h, t) for name, _, h, t, _ in BONES}
def _bone_angle(name):
    h, t = _b[name]; return math.degrees(math.atan2(t[1] - h[1], t[2] - h[2]))
REST_PELVIS = _bone_angle('pelvis')

def tail(directions, pelvis_turn, sway=None):
    """directions: wanted angle of each tail segment (deg, from forward toward up, so 180 = straight back) in the frame the pelvis
    turns in; pelvis_turn: the pelvis' own pitch (deg, nose down positive). Returns local rotations for tail0..tail7.
    sway: optional side angles per joint (deg)."""
    out = {}; offset = -pelvis_turn  # a positive pitch lowers every angle below it
    for i, want in enumerate(directions):
        local = -wrap(want - (REST_TAIL[i] + offset))
        out[f'tail{i}'] = (local, 0, sway[i] if sway else 0)
        offset += -local
    return out

def wrap(a): return (a + 180) % 360 - 180

def lerp(a, b, t): return [x + (y - x) * t for x, y in zip(a, b)]

def periodic_body(keys, u):
    """The BODY channels at u (same interpolation as the gait engine)."""
    import gait
    return gait.periodic(keys, u)
