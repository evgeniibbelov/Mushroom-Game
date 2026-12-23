"""
Builds public/assets/wildlife/fish-carcass.glb: a dead roach (Rutilus rutilus, about 17 cm) that the crayfish find and strip
to the bones. The fish is built upright (back toward +y, head toward +z, its right flank toward +x); the game lays it on its
left side. It comes apart into pieces the game can eat away one by one:

  bones                    the skeleton: skull, vertebral column, neural and haemal spines, ribs round the body cavity,
                           the bony rays of every fin (they stay when the flesh is gone)
  flesh_u0..6, flesh_l0..6 the flesh in slices from head (0) to tail (6), right (u, up when the fish lies on its left side) and
                           left (l) half; each slice's node sits on the midline at the middle of its slice, so scaling it
                           toward its node strips the flesh off the bones. Skin outside, raw pink flesh on the cut faces.
  fins                     the fin membranes (reddish, dull), eaten with the flesh

  blender -b -P scripts/blender/crayfish/carcass.py
"""
import bpy, math, os, sys
from mathutils import Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build as cf  # noqa: E402

OUT = os.path.join(cf.REPO, 'public/assets/wildlife/fish-carcass.glb')
srgb, mix, smooth, loft, merge, make_object, TAU = cf.srgb, cf.mix, cf.smooth, cf.loft, cf.merge, cf.make_object, cf.TAU

BACK = srgb('#2c3a38')
SILVER = srgb('#8e928a')
BELLYW = srgb('#d8d6cc')
FLESH = srgb('#d6a79a')
FLESH2 = srgb('#c48c80')
BONE = srgb('#e4dccb')
FINRED = srgb('#b2563a')
EYE = srgb('#c9c7bd')

HEAD = 0.085          # z of the snout; s runs from the snout back along the body
TAILBASE = 0.142      # s where the caudal peduncle ends and the tail fin begins
PROFILE = [  # s, half height, half width, centre y
    (0.000, 0.004, 0.003, 0.000), (0.010, 0.010, 0.0065, 0.001), (0.022, 0.0155, 0.0090, 0.001), (0.038, 0.0205, 0.0105, 0.001),
    (0.055, 0.0230, 0.0112, 0.0012), (0.075, 0.0232, 0.0108, 0.0012), (0.095, 0.0195, 0.0092, 0.0008), (0.115, 0.0135, 0.0068, 0.0005),
    (0.132, 0.0088, 0.0045, 0.0003), (0.142, 0.0090, 0.0034, 0.0003),
]
CUTS = [0.0, 0.040, 0.058, 0.076, 0.094, 0.110, 0.126, 0.142]


def profile(s):
    for (s0, h0, w0, y0), (s1, h1, w1, y1) in zip(PROFILE, PROFILE[1:]):
        if s <= s1:
            t = (s - s0) / (s1 - s0)
            t = t * t * (3 - 2 * t)
            return mix(h0, h1, t), mix(w0, w1, t), mix(y0, y1, t)
    return PROFILE[-1][1:]


def zof(s):
    return HEAD - s


def skin_colour(p, up_fraction, s):
    """Dark back, silver flanks, white belly; a dull lateral line; dead and faded."""
    c = mix(BELLYW, SILVER, smooth(-0.85, -0.2, up_fraction))
    c = mix(c, BACK, smooth(0.05, 0.6, up_fraction))
    line = math.exp(-((up_fraction - 0.12) / 0.04) ** 2)
    c = mix(c, BACK, line * 0.25)
    # Scale rows: a faint diamond pattern of darker scale edges.
    k = math.sin(p[2] * 900 + p[1] * 700) * math.sin(p[2] * 900 - p[1] * 700)
    c = mix(c, c * 0.72, smooth(0.6, 0.95, abs(k)) * 0.5)
    # Decay: a few bruised, darker patches.
    n = noise.noise(Vector((p[0] * 80, p[1] * 80, p[2] * 80)))
    c = mix(c, srgb('#7d7466'), smooth(0.25, 0.6, n) * 0.35)
    return c


def flesh_colour(p):
    n = noise.noise(Vector((p[0] * 400, p[1] * 400, p[2] * 400)))
    return mix(FLESH, FLESH2, smooth(-0.3, 0.5, n))


def half_slice(index, side):
    """One slice of flesh on one side (side +1 = right, x >= 0): the skin, the cut face on the midline and both end faces."""
    s0, s1 = CUTS[index], CUTS[index + 1]
    rows, cols = 7, 14
    zmid = zof((s0 + s1) / 2)
    origin = Vector((0, profile((s0 + s1) / 2)[2], zmid))
    verts, faces, colours, uvs = [], [], [], []
    grid = []
    for r in range(rows):
        s = mix(s0, s1, r / (rows - 1))
        h, w, yc = profile(s)
        row = []
        for c in range(cols + 1):
            a = -math.pi / 2 + math.pi * c / cols  # bottom to top round the flank
            x = side * w * math.cos(a) ** 0.8 if math.cos(a) > 0 else 0.0
            y = yc + h * math.sin(a)
            p = Vector((x, y, zof(s)))
            row.append(len(verts))
            verts.append(p)
            colours.append(skin_colour(p, math.sin(a), s))
            uvs.append((c / cols, s / 0.01))
        grid.append(row)
    for r in range(rows - 1):
        for c in range(cols):
            a, b, d, e = grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]
            faces.append((a, b, d, e) if side > 0 else (a, e, d, b))
    # The cut face on the midline: from the bottom edge to the top edge of the skin, in raw flesh.
    inner = []
    for r in range(rows):
        s = mix(s0, s1, r / (rows - 1))
        h, w, yc = profile(s)
        col = []
        for k in range(cols + 1):
            y = yc - h + 2 * h * k / cols
            p = Vector((side * 0.0002, y, zof(s)))
            col.append(len(verts))
            verts.append(p)
            colours.append(flesh_colour(p))
            uvs.append((k / cols, s / 0.01))
        inner.append(col)
    for r in range(rows - 1):
        for k in range(cols):
            a, b, d, e = inner[r][k], inner[r][k + 1], inner[r + 1][k + 1], inner[r + 1][k]
            faces.append((a, e, d, b) if side > 0 else (a, b, d, e))
    # End faces: fans from the skin's edge to the midline.
    for r, outward in ((0, 1), (rows - 1, -1)):
        s = mix(s0, s1, r / (rows - 1))
        h, w, yc = profile(s)
        # The snout and the tail stump are the fish's own ends, not cuts: skin there, raw flesh only between slices.
        outer = (index == 0 and r == 0) or (index == len(CUTS) - 2 and r == rows - 1)
        paint = (lambda q: skin_colour(q, (q[1] - yc) / max(h, 1e-6), s)) if outer else flesh_colour
        ring = []
        for c in range(cols + 1):
            p = Vector(verts[grid[r][c]])
            ring.append(len(verts))
            verts.append(p)
            colours.append(paint(p))
            uvs.append((0, 0))
        centre = len(verts)
        verts.append(Vector((side * w * 0.3, yc, zof(s))))
        colours.append(paint(verts[-1]))
        uvs.append((0, 0))
        for c in range(cols):
            tri = (ring[c], ring[c + 1], centre)
            faces.append(tri if (outward * side) < 0 else (tri[0], tri[2], tri[1]))
    local = [v - origin for v in verts]
    # Face every triangle away from the slice's middle (the slice is convex enough for that to be right everywhere).
    centre = sum(verts, Vector()) / len(verts)
    fixed = []
    for f in faces:
        a, b, c = (verts[i] for i in f[:3])
        normal = (b - a).cross(c - a)
        mid = sum((verts[i] for i in f), Vector()) / len(f)
        fixed.append(f if normal.dot(mid - centre) >= 0 else tuple(reversed(f)))
    faces = fixed
    obj = make_object(f'flesh_{"u" if side > 0 else "l"}{index}', local, faces, colours, uvs)
    obj.location = cf.to_blender(origin)
    return obj


def head_slice(side):
    """The head: like a slice, but closed in a snout, with the mouth, gill cover line and a dead, clouded eye."""
    obj = half_slice(0, side)
    mesh = obj.data
    col = mesh.color_attributes['Col']
    origin = Vector((0, profile(0.02)[2], zof(0.02)))
    for i, v in enumerate(mesh.vertices):
        b = v.co
        p = Vector((b.x, b.z, -b.y)) + origin
        s = HEAD - p.z
        # The gill cover's rear edge, darker; the eye a clouded grey disc with a dull red-brown ring.
        gill = math.exp(-((s - 0.034 + 0.004 * (p.y / 0.02) ** 2) / 0.0012) ** 2)
        eye_d = math.hypot(s - 0.014, p.y - 0.004)
        c = Vector(col.data[i].color[:3])
        if abs(p.x) > 0.001:
            c = mix(c, c * 0.5, gill * 0.6)
            if eye_d < 0.0052:
                c = mix(srgb('#8a4a30'), EYE, smooth(0.0045, 0.0030, eye_d))
                v.co += Vector((side * 0.0009 * (1 - eye_d / 0.0052), 0, 0))
        col.data[i].color = (c.x, c.y, c.z, 1)
    return obj


def bones():
    parts = []
    tint = lambda t, n, p: BONE  # noqa: E731
    # Vertebral column: a string of centra from the skull to the tail.
    s0, s1, count = 0.040, TAILBASE + 0.002, 36
    for k in range(count):
        s = mix(s0, s1, k / (count - 1))
        h, w, yc = profile(s)
        r = 0.0016 * (1 - 0.35 * k / count)
        z = zof(s)
        y = yc + h * 0.12
        parts.append(loft([((0, y, z + 0.0013), r * 0.8, r * 0.8), ((0, y, z), r, r), ((0, y, z - 0.0013), r * 0.8, r * 0.8)], radial=8, tint=tint))
        # Neural spine up, slanting back.
        top = Vector((0, yc + h * 0.82, z - 0.004))
        parts.append(loft([((0, y + r, z), 0.0004, 0.0004), (tuple(top), 0.0002, 0.0002)], radial=4, tint=tint))
        if s < 0.096:
            # Ribs round the body cavity, both sides.
            for side in (-1, 1):
                pts = []
                for j in range(6):
                    a = -0.05 - j / 5 * 1.45
                    pts.append(((side * w * 0.86 * math.cos(a) ** 0.7, yc + h * 0.1 + h * 0.86 * math.sin(a), z - 0.002 * j / 5), 0.00035, 0.00035))
                parts.append(loft(pts, radial=4, tint=tint))
        else:
            # Haemal spine down.
            bot = Vector((0, yc - h * 0.82, z - 0.004))
            parts.append(loft([((0, y - r, z), 0.0004, 0.0004), (tuple(bot), 0.0002, 0.0002)], radial=4, tint=tint))
    # Tail fin rays: a forked fan.
    h, w, yc = profile(TAILBASE)
    for k in range(19):
        f = k / 18 * 2 - 1
        length = 0.030 * (0.65 + 0.35 * abs(f) ** 0.6)
        tip = Vector((0, yc + f * 0.022, zof(TAILBASE) - length))
        parts.append(loft([((0, yc + f * 0.006, zof(TAILBASE) + 0.002), 0.00035, 0.00035), (tuple(tip), 0.00012, 0.00012)], radial=4, tint=tint))
    # Dorsal and anal fin rays.
    for s_from, s_to, up, n, tall in ((0.060, 0.082, 1, 10, 0.022), (0.098, 0.114, -1, 9, 0.016), (0.040, 0.052, -1, 8, 0.016)):
        for k in range(n):
            s = mix(s_from, s_to, k / (n - 1))
            h, w, yc = profile(s)
            root = Vector((0, yc + up * h * 0.95, zof(s)))
            tip = root + Vector((0, up * tall * 0.8 * (1 - 0.65 * k / n), -0.009))
            parts.append(loft([(tuple(root - Vector((0, up * h * 0.25, 0))), 0.0003, 0.0003), (tuple(tip), 0.0001, 0.0001)], radial=4, tint=tint))
    # Skull: a bony shell inside the head, with the orbit and the gill arch.
    st = []
    for k in range(8):
        s = mix(0.003, 0.036, k / 7)
        h, w, yc = profile(s)
        st.append(((0, yc + h * 0.05, zof(s)), w * 0.8, h * 0.82))
    skull = loft(st, radial=16, tint=lambda t, n, p: mix(BONE, srgb('#b9ab92'), smooth(0.3, 0.9, abs(noise.noise(Vector(p) * 500)))))
    verts, faces, cols, uvs = skull
    for i, p in enumerate(verts):
        s = HEAD - p[2]
        if math.hypot(s - 0.014, p[1] - 0.004) < 0.0045:
            cols[i] = srgb('#3a2e26')  # the empty orbit
            verts[i] = Vector((p[0] * 0.75, p[1], p[2]))
    parts.append((verts, faces, cols, uvs))
    # Jaws: the open lower jaw.
    parts.append(loft([((0, -0.004, zof(0.004)), 0.003, 0.0012), ((0, -0.006, zof(0.016)), 0.0045, 0.0012), ((0, -0.002, zof(0.026)), 0.002, 0.001)], radial=10, tint=tint))
    make_object('bones', *merge(*parts))


def fins():
    parts = []
    redtint = lambda t, n, p: mix(FINRED, srgb('#8d7f70'), 0.35 + 0.3 * t)  # noqa: E731
    # Tail fin membrane: thin forked blade.
    h, w, yc = profile(TAILBASE)
    rows = []
    for k in range(7):
        t = k / 6
        rows.append(((0, yc, zof(TAILBASE) + 0.001 - t * 0.028), 0.0005, mix(0.006, 0.022, t)))

    def fork(t, th, x, y):
        if t > 0.6:
            y *= 1.0
        return x, y
    tail = loft(rows, radial=10, power=2.0, tint=lambda t, n, p: mix(srgb('#5f5a4c'), FINRED, 0.25))
    verts, faces, cols, uvs = tail
    for i, p in enumerate(verts):
        # The fork: pull the middle of the trailing edge back toward the peduncle.
        depth = (zof(TAILBASE) - p[2])
        mid = math.exp(-((p[1] - yc) / 0.008) ** 2)
        verts[i] = Vector((p[0], p[1], p[2] + mid * max(0, depth - 0.014) * 0.8))
    parts.append((verts, faces, cols, uvs))
    for s_from, s_to, up, tall, tint in ((0.060, 0.082, 1, 0.022, lambda t, n, p: mix(srgb('#5f5a4c'), FINRED, 0.3)), (0.098, 0.114, -1, 0.016, redtint), (0.040, 0.052, -1, 0.016, redtint)):
        st = []
        for k in range(6):
            s = mix(s_from, s_to + 0.008, k / 5)
            h, w, yc = profile(min(s, 0.14))
            height = tall * (1 - 0.7 * k / 5)
            st.append(((0, yc + up * (h * 0.9 + height * 0.45), zof(s)), 0.00045, height * 0.5))
        parts.append(loft(st, radial=8, tint=tint))
    make_object('fins', *merge(*parts))
    # Paired fins (pectoral and pelvic) lying flat on each side: eaten with that side's flesh.
    for side in (-1, 1):
        parts = []
        for s, y, length in ((0.040, -0.012, 0.022), (0.072, -0.019, 0.018)):
            h, w, yc = profile(s)
            base = Vector((side * w * 0.8, yc + y * 0.8, zof(s)))
            st = [(tuple(base), 0.0012, 0.0004), (tuple(base + Vector((side * 0.004, -0.002, -length * 0.5))), 0.004, 0.0004), (tuple(base + Vector((side * 0.006, -0.003, -length))), 0.0015, 0.0003)]
            parts.append(loft(st, radial=8, tint=redtint))
        make_object('fins_u' if side > 0 else 'fins_l', *merge(*parts))


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bones()
    head_slice(1)
    head_slice(-1)
    for i in range(1, len(CUTS) - 1):
        half_slice(i, 1)
        half_slice(i, -1)
    fins()
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_normals=True, export_texcoords=True, export_vertex_color='MATERIAL', export_materials='EXPORT', export_animations=False)
    print('WROTE', OUT, [o.name for o in bpy.data.objects], sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'))


main()
