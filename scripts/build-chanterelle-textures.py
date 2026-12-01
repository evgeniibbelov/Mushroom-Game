"""Unwrap chanterelle photos into lathe textures (x = angle, y = radius).

Source: Wikimedia Commons "Cantharellus cibarius 149403743.jpg" (CC0). Run with Pillow + numpy:
  python3 scripts/build-chanterelle-textures.py path/to/Cantharellus_cibarius_149403743.jpg
"""
import sys
import numpy as np
from PIL import Image

source = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)
height, width, _ = source.shape

def sample(x, y):
    x = np.clip(x, 0, width - 2); y = np.clip(y, 0, height - 2)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    return (source[y0, x0] * (1 - fx) * (1 - fy) + source[y0, x0 + 1] * fx * (1 - fy)
            + source[y0 + 1, x0] * (1 - fx) * fy + source[y0 + 1, x0 + 1] * fx * fy)

def unwrap(cx, cy, rx, ry, r0, r1, columns, rows, a0, a1):
    """Rows run from the rim (top row) to r0 (bottom row), the order a lathe texture expects.

    Only the clean angular sector a0..a1 is used and mirrored around the circle, which wraps without a seam.
    """
    t = np.linspace(0, 2, columns, endpoint=False)[None, :]
    angle = a0 + (a1 - a0) * (1 - np.abs(t - 1))
    radius = np.linspace(r1, r0, rows)[:, None]
    return sample(cx + np.cos(angle) * radius * rx, cy + np.sin(angle) * radius * ry)

# Underside: ridges (false gills) of the left cap, bottom of the image = near the stem.
gills = unwrap(270, 748, 150, 132, 0.40, 0.90, 512, 256, 0.12 * np.pi, 0.88 * np.pi)
# Stem: pale yellow fibrous column under the ridges.
rng = np.random.default_rng(3)
streaks = np.convolve(rng.random(512 + 8), np.ones(9) / 9, mode='valid')[:512]
streaks = (streaks - streaks.mean()) / (streaks.std() + 1e-6)
fade = np.linspace(0, 1, 256)[:, None, None]  # paler toward the base
stem = np.array([232, 214, 132], np.float32) * (1 + 0.07 * streaks[None, :, None]) * (1 - 0.12 * (1 - fade)) + 10 * (1 - fade)
stem = stem + rng.normal(0, 3, (256, 512, 1))
underside = np.vstack([gills, stem])
Image.fromarray(np.clip(underside, 0, 255).astype(np.uint8)).save('public/assets/chanterelle/underside.jpg', quality=88)

# Top: smooth egg-yellow surface of the right cap; bottom = centre, top = rim.
top = unwrap(678, 750, 128, 128, 0.0, 0.9, 512, 256, 0.1 * np.pi, 0.9 * np.pi)
Image.fromarray(np.clip(top, 0, 255).astype(np.uint8)).save('public/assets/chanterelle/top.jpg', quality=88)
