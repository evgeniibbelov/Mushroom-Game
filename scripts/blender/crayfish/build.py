"""
Builds public/assets/wildlife/crayfish.glb: the parts of a noble crayfish (Astacus astacus, the broad-clawed crayfish of clean
northern lakes), each its own mesh in its own joint frame, so the game (src/crayfish-model.ts) can assemble and animate the
animal joint by joint: walking legs in a metachronal wave, claws that open, close, rise in threat and tear food, an abdomen
that curls for the escape tail-flip, antennae that sweep and mouthparts that flutter while it eats.

Frames are written in the game's axes (x to the animal's left side... see below), converted to Blender's on creation and
back again by the glTF exporter:
  three.js (x, y, z)  ->  Blender (x, -z, y)
Every part lies along +z from its joint at the origin unless noted; right-hand parts are built (x > 0 is the outer side)
and the game mirrors them for the left.

  carapace     body frame: origin on the ground under the middle of the carapace, head toward +z
  abdomen1..6  hinge at the top front of the segment, the segment extends toward -z
  telson       hinge at its front edge, extends toward -z; uropod_in / uropod_out likewise
  ch_base, ch_merus, ch_carpus, ch_hand (palm with the fixed finger), ch_dactyl (the movable finger, hinge at origin)
  leg_upper, leg_lower, leg_lower_chela: unit length along +z (the game scales them per pair)
  ant_base (peduncle with the scale), ant_flag (unit length segment of the whip), antennule, eye, mxp

  blender -b -P scripts/blender/crayfish/build.py            (writes the GLB and preview renders)
"""
import bpy, bmesh, math, os, sys, random
from mathutils import Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(REPO, 'public/assets/wildlife/crayfish.glb')
PREVIEW = os.environ.get('CRAYFISH_PREVIEW', '')

random.seed(7)
TAU = math.pi * 2


def srgb(hexstr):
    h = hexstr.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return Vector([((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c])


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return a * (1 - t) + b * t


def smooth(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def to_blender(p):
    return Vector((p[0], -p[2], p[1]))


# --- Colours ---------------------------------------------------------------------------------------------------------
# Noble crayfish: dark olive-brown above with darker mottling, warmer reddish brown on the flanks, a pale buff-orange belly,
# orange-red joints and the underside of the claws brick red; finger tips pale orange.
DORSAL = srgb('#3f3220')
DORSAL2 = srgb('#2a241a')
FLANK = srgb('#5a4128')
WARM = srgb('#7a4a2a')
BELLY = srgb('#c09a6a')
JOINT = srgb('#b0623a')
CLAWRED = srgb('#9b3b24')
TIP = srgb('#d9925a')
BONE = srgb('#e8dcc4')


def shell_tint(p, n, region='body'):
    """Colour of the shell at a point (three.js axes) with outward normal n."""
    up = n[1]
    c = mix(BELLY, FLANK, smooth(-0.7, -0.05, up))
    c = mix(c, DORSAL, smooth(-0.05, 0.55, up))
    # Mottling: darker blotches on the back, lighter freckles of granules.
    s = 180.0
    m = noise.noise(Vector((p[0] * s, p[1] * s, p[2] * s)))
    c = mix(c, DORSAL2, smooth(0.15, 0.55, m) * smooth(-0.1, 0.4, up) * 0.8)
    f = noise.noise(Vector((p[0] * 900, p[1] * 900, p[2] * 900)))
    c = mix(c, WARM, smooth(0.35, 0.7, f) * 0.35)
    if region == 'claw':
        c = mix(c, CLAWRED, smooth(-0.15, -0.6, up) * 0.85)
    return c


def leg_tint(t, n):
    """Walking legs: brown, the joints and the underside orange-red, tips pale."""
    up = n[1]
    c = mix(mix(WARM, FLANK, 0.6), DORSAL, smooth(-0.3, 0.6, up) * 0.7)
    c = mix(c, JOINT, math.exp(-((t - 0.0) / 0.1) ** 2) * 0.55 + math.exp(-((t - 1.0) / 0.1) ** 2) * 0.3)
    return c


# --- Mesh helpers ----------------------------------------------------------------------------------------------------
MATS = {}


def material(name, kind):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = nodes['Principled BSDF']
    if kind == 'shell':
        attr = nodes.new('ShaderNodeVertexColor')
        attr.layer_name = 'Col'
        links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
        bsdf.inputs['Roughness'].default_value = 0.45
    elif kind == 'eye':
        bsdf.inputs['Base Color'].default_value = (0.01, 0.01, 0.012, 1)
        bsdf.inputs['Roughness'].default_value = 0.12
    MATS[name] = m
    return m


def make_object(name, verts, faces, colours, uvs=None, mat='shell', smooth_shade=True, subdivide=0):
    """verts in three.js axes; colours per vertex (linear)."""
    mesh = bpy.data.meshes.new(name)
    bv = [to_blender(v) for v in verts]
    mesh.from_pydata(bv, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if colours is not None:
        attr = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(colours):
            attr.data[i].color = (c[0], c[1], c[2], 1.0)
    if uvs is not None:
        uv = mesh.uv_layers.new(name='UVMap')
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                vi = mesh.loops[li].vertex_index
                uv.data[li].uv = uvs[vi]
    for poly in mesh.polygons:
        poly.use_smooth = smooth_shade
    mesh.materials.append(material(mat, 'eye' if mat == 'eye' else 'shell'))
    if subdivide:
        bpy.context.view_layer.objects.active = obj
        mod = obj.modifiers.new('sub', 'SUBSURF')
        mod.levels = subdivide
        mod.render_levels = subdivide
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.ops.object.modifier_apply(modifier='sub')
    return obj


def superellipse(theta, a, b, power, flat=0.0):
    c, s = math.cos(theta), math.sin(theta)
    x = a * math.copysign(abs(c) ** (2 / power), c)
    y = b * math.copysign(abs(s) ** (2 / power), s)
    if y < 0:
        y *= (1 - flat)
    return x, y


def loft(stations, radial=24, power=2.2, flat=0.0, cap_start=True, cap_end=True, tint=None, region='body', shape=None, seam=0.0):
    """stations: list of (centre (x,y,z), half width, half height[, power]) along a path; rings are perpendicular to the path
    with 'up' kept toward +y. Returns verts, faces, colours, uvs. shape(t, theta, x, y) may push a ring point (local x,y)."""
    verts, faces, cols, uvs = [], [], [], []
    n = len(stations)
    centres = [Vector(s[0]) for s in stations]
    rings = []
    length = [0.0]
    for i in range(1, n):
        length.append(length[-1] + (centres[i] - centres[i - 1]).length)
    total = length[-1] or 1.0
    for i, st in enumerate(stations):
        c, a, b = Vector(st[0]), st[1], st[2]
        pw = st[3] if len(st) > 3 else power
        fwd = (centres[min(i + 1, n - 1)] - centres[max(i - 1, 0)]).normalized()
        ref = Vector((0, 1, 0)) if abs(fwd.y) < 0.9 else Vector((1, 0, 0))
        up = (ref - fwd * ref.dot(fwd)).normalized()
        side = up.cross(fwd).normalized()  # +x when fwd is +z and up +y
        ring = []
        t = length[i] / total
        for j in range(radial):
            th = j / radial * TAU + seam
            x, y = superellipse(th, a, b, pw, flat)
            if shape:
                x, y = shape(t, th, x, y)
            p = c + side * x + up * y
            ring.append(len(verts))
            verts.append(p)
            normal_guess = (side * (x / max(a, 1e-6)) + up * (y / max(b, 1e-6))).normalized()
            if tint:
                cols.append(tint(t, normal_guess, p))
            else:
                cols.append(shell_tint(p, normal_guess, region))
            uvs.append((j / radial, length[i] / 0.01))
        rings.append(ring)
    for i in range(n - 1):
        for j in range(radial):
            a0, a1 = rings[i][j], rings[i][(j + 1) % radial]
            b0, b1 = rings[i + 1][j], rings[i + 1][(j + 1) % radial]
            faces.append((a0, a1, b1, b0))
    for end, cap in ((0, cap_start), (n - 1, cap_end)):
        if not cap:
            continue
        ring = rings[end]
        centre = sum((verts[k] for k in ring), Vector()) / radial
        tipdir = (centres[end] - centres[1 if end == 0 else n - 2]).normalized()
        centre = centre + tipdir * min(stations[end][1], stations[end][2]) * 0.35
        ci = len(verts)
        verts.append(centre)
        cols.append(cols[ring[0]])
        uvs.append((0.5, length[end] / 0.01))
        for j in range(radial):
            a0, a1 = ring[j], ring[(j + 1) % radial]
            faces.append((a1, a0, ci) if end == 0 else (a0, a1, ci))
    return verts, faces, cols, uvs


def merge(*parts):
    verts, faces, cols, uvs = [], [], [], []
    for v, f, c, u in parts:
        off = len(verts)
        verts += v
        cols += c
        uvs += u
        faces += [tuple(i + off for i in face) for face in f]
    return verts, faces, cols, uvs


def bumpy(part, amount, scale, mask=None):
    """Granules: push vertices along a rough normal by fine noise (where mask(p, n) > 0)."""
    verts, faces, cols, uvs = part
    out = []
    for i, p in enumerate(verts):
        q = Vector(p)
        k = noise.noise(q * scale)
        g = max(0.0, k) ** 1.5
        w = 1.0 if mask is None else mask(q)
        out.append(q + _normal_hint(q) * g * amount * w)
    return out, faces, cols, uvs


_CENTRE = [Vector((0, 0, 0))]


def _normal_hint(q):
    d = q - Vector((_CENTRE[0].x, _CENTRE[0].y, q.z))
    return d.normalized() if d.length > 1e-7 else Vector((0, 1, 0))


# --- Parts -----------------------------------------------------------------------------------------------------------

def carapace():
    # Head toward +z. (z, centre y, half width, half height, power)
    rows = [
        (-0.019, 0.0245, 0.0145, 0.0126, 2.4),
        (-0.016, 0.0245, 0.0158, 0.0137, 2.4),
        (-0.008, 0.0245, 0.0165, 0.0142, 2.4),
        (0.002, 0.0244, 0.0163, 0.0141, 2.4),
        (0.012, 0.0243, 0.0156, 0.0136, 2.3),
        (0.019, 0.0243, 0.0146, 0.0129, 2.3),
        (0.0225, 0.0244, 0.0139, 0.0124, 2.3),  # cervical groove
        (0.026, 0.0244, 0.0142, 0.0126, 2.3),
        (0.033, 0.0246, 0.0131, 0.0116, 2.2),
        (0.040, 0.0250, 0.0112, 0.0100, 2.1),
        (0.045, 0.0256, 0.0088, 0.0080, 2.0),
        (0.049, 0.0262, 0.0058, 0.0055, 2.0),
    ]
    st = [((0, y, z), a, b, pw) for z, y, a, b, pw in rows]

    def shape(t, th, x, y):
        # The branchiostegites hang lower at the sides than the sternum between the legs: a flat, slightly hollow underside.
        if y < 0:
            y *= 0.92
        # A low dorsal keel line (areola) between two shallow grooves behind the cervical groove.
        if y > 0 and t < 0.6:
            y += 0.0006 * math.exp(-((x / 0.004) ** 2)) - 0.0005 * math.exp(-(((abs(x) - 0.0055) / 0.0018) ** 2))
        return x, y
    v, f, c, u = loft(st, radial=40, power=2.3, flat=0.25, shape=shape, cap_end=True, cap_start=True)
    # The rostrum: a pointed blade with raised edges, tilted a little up.
    rost = [((0, 0.0300, 0.0435), 0.0034, 0.0020, 2.0), ((0, 0.0308, 0.050), 0.0028, 0.0017, 2.0),
            ((0, 0.0312, 0.057), 0.0019, 0.0013, 2.0), ((0, 0.0313, 0.063), 0.0009, 0.0008, 2.0), ((0, 0.0313, 0.0665), 0.0002, 0.0002, 2.0)]
    r = loft(rost, radial=12, power=2.0)
    # Small spines on the flank behind the cervical groove, and the post-orbital ridges.
    spines = []
    for side in (-1, 1):
        for k in range(3):
            z = 0.019 - k * 0.0025
            base = Vector((side * 0.0142, 0.0262 + k * 0.001, z))
            tipp = base + Vector((side * 0.0016, 0.0006, 0.0012))
            spines.append(loft([(tuple(base), 0.0007, 0.0007), (tuple(tipp), 0.0001, 0.0001)], radial=6, cap_start=False))
        ridge = [((side * 0.0058, 0.0322, 0.036), 0.0008, 0.0007), ((side * 0.0050, 0.0336, 0.0405), 0.0007, 0.0007), ((side * 0.0045, 0.0322, 0.044), 0.0003, 0.0003)]
        spines.append(loft(ridge, radial=8))
    # Sternum plates and leg sockets under the thorax.
    stern = loft([((0, 0.0118, -0.014), 0.0050, 0.0016), ((0, 0.0113, 0.004), 0.0042, 0.0016), ((0, 0.0118, 0.026), 0.0032, 0.0016)], radial=12)
    part = merge((v, f, c, u), r, stern, *spines)
    _CENTRE[0] = Vector((0, 0.0245, 0))
    part = bumpy(part, 0.00035, 2200)
    # Cervical groove and the branchiocardiac grooves drawn darker.
    verts, faces, cols, uvs = part
    for i, p in enumerate(verts):
        g = math.exp(-((p[2] - 0.0225) / 0.0012) ** 2) * smooth(0.024, 0.03, p[1])
        g += 0.6 * math.exp(-(((abs(p[0]) - 0.0058) / 0.0010) ** 2)) * smooth(0.033, 0.037, p[1]) * smooth(0.02, 0.0, p[2]) * smooth(-0.017, -0.008, p[2])
        cols[i] = mix(cols[i], DORSAL2 * 0.6, min(1, g) * 0.8)
    return make_object('carapace', verts, faces, cols, uvs)


ABD = [  # length, half width, half height (incl. pleura), centre drop below hinge
    (0.0080, 0.0128, 0.0082),
    (0.0100, 0.0138, 0.0092),
    (0.0096, 0.0134, 0.0090),
    (0.0092, 0.0126, 0.0086),
    (0.0088, 0.0114, 0.0080),
    (0.0094, 0.0098, 0.0072),
]


def abdomen_segment(i):
    L, a, b = ABD[i]
    nxt = ABD[i + 1] if i + 1 < len(ABD) else (0, a * 0.82, b * 0.8)
    # Hinge at the top front (origin); the tergite arches over, the pleura hang down at the sides.
    # Starts a little ahead of the hinge (tucked under the previous segment).
    zs = [0.0028, 0.0, -L * 0.35, -L * 0.7, -L - 0.0004]
    widths = [a * 0.93, a, a * 0.99, mix(a, nxt[1], 0.4), mix(a, nxt[1], 0.75)]
    heights = [b * 0.9, b, b * 0.99, mix(b, nxt[2], 0.4), mix(b, nxt[2], 0.75)]
    st = []
    for z, w, h in zip(zs, widths, heights):
        st.append(((0, -h * 0.92, z), w, h, 2.6))

    def shape(t, th, x, y):
        # Pleura: the sides come down in a point; the sternite underneath is flat and set in.
        if y < -0.2 * heights[1]:
            x *= 0.85 + 0.15 * smooth(-heights[1], -0.2 * heights[1], y)
        # A transverse ridge across the back near the front of each tergite.
        return x, y
    part = loft(st, radial=32, power=2.6, flat=0.55, shape=shape)
    # Swimmerets (pleopods) on segments 2-5, folded forward under the abdomen.
    extra = []
    if 1 <= i <= 4:
        for side in (-1, 1):
            base = Vector((side * a * 0.28, -b * 1.72, -L * 0.5))
            tipp = base + Vector((side * 0.0012, -0.0005, 0.0068))
            extra.append(loft([(tuple(base), 0.0008, 0.0006), (tuple((base + tipp) / 2), 0.0007, 0.0005), (tuple(tipp), 0.0002, 0.0002)], radial=6,
                              tint=lambda t, n, p: mix(BELLY, JOINT, 0.3)))
    _CENTRE[0] = Vector((0, -b * 0.92, 0))
    part = bumpy(merge(part, *extra), 0.00025, 2400)
    return make_object(f'abdomen{i + 1}', *part)


def plate(name, length, w0, w1, tail_round=True, thickness=0.0009, bow=0.0, rib=True):
    """A thin flat blade (telson, uropods) along -z from its hinge."""
    rows = 9
    st = []
    for k in range(rows):
        t = k / (rows - 1)
        w = mix(w0, w1, smooth(0, 0.6, t))
        if tail_round:
            w *= math.sqrt(max(0.02, 1 - smooth(0.7, 1.0, t) ** 2))
        st.append(((bow * math.sin(t * math.pi), 0, -length * t), max(w, 0.0004), thickness, 2.0))

    def shape(t, th, x, y):
        # A median rib along the blade, the thin edge fringed.
        if rib:
            y += math.copysign(0.0005 * math.exp(-((x / 0.0012) ** 2)), y) if y > 0 else 0
        return x, y
    part = loft(st, radial=20, power=2.0, shape=shape, tint=lambda t, n, p: mix(mix(FLANK, DORSAL, smooth(-0.2, 0.6, n[1])), WARM, t * 0.5))
    return make_object(name, *part)


def tube(name, length, r0, r1, region='leg', bend=(0.0, 0.0), flatten=1.0, radial=10, tint=None, extra=None, cap=True):
    rows = 8
    st = []
    for k in range(rows):
        t = k / (rows - 1)
        x = bend[0] * math.sin(t * math.pi)
        y = bend[1] * math.sin(t * math.pi)
        r = mix(r0, r1, t) * (1 + 0.12 * math.exp(-((t - 0.9) / 0.1) ** 2))
        st.append(((x, y, length * t), r, r * flatten))
    part = loft(st, radial=radial, power=2.0, tint=tint or (lambda t, n, p: leg_tint(t, n)), cap_start=cap)
    if extra:
        part = merge(part, *extra)
    return make_object(name, *part)


def cheliped_parts():
    # coxa + basis + ischium
    tube('ch_base', 0.0105, 0.0032, 0.0030, tint=lambda t, n, p: mix(leg_tint(t, n), BELLY, 0.2))
    # merus: compressed, with a row of small spines along its lower edge
    spines = []
    for k in range(5):
        z = 0.005 + k * 0.0035
        base = Vector((0, -0.0028, z))
        spines.append(loft([(tuple(base), 0.0005, 0.0005), (tuple(base + Vector((0, -0.0012, 0.0008))), 0.0001, 0.0001)], radial=6, cap_start=False,
                           tint=lambda t, n, p: TIP))
    merus = loft([((0, 0, 0), 0.0030, 0.0030), ((0, 0.0002, 0.006), 0.0034, 0.0038), ((0, 0.0004, 0.014), 0.0036, 0.0042), ((0, 0.0003, 0.020), 0.0034, 0.0038), ((0, 0, 0.0235), 0.0030, 0.0032)],
                 radial=16, power=2.1, region='claw')
    _CENTRE[0] = Vector((0, 0, 0))
    m = bumpy(merge(merus, *spines), 0.0002, 2600)
    make_object('ch_merus', *m)
    # carpus: short, swollen, a strong spine on its inner side
    carp = loft([((0, 0, 0), 0.0032, 0.0032), ((0, 0.0003, 0.005), 0.0045, 0.0040), ((0, 0.0003, 0.010), 0.0048, 0.0040), ((0, 0, 0.0140), 0.0040, 0.0035)],
                radial=16, power=2.1, region='claw')
    sp = loft([((-0.0040, 0.0005, 0.007), 0.0009, 0.0009), ((-0.0062, 0.0008, 0.0095), 0.0001, 0.0001)], radial=6, cap_start=False, tint=lambda t, n, p: TIP)
    sp2 = loft([((-0.0036, 0.0012, 0.0115), 0.0006, 0.0006), ((-0.0050, 0.0015, 0.0135), 0.0001, 0.0001)], radial=6, cap_start=False, tint=lambda t, n, p: TIP)
    c = bumpy(merge(carp, sp, sp2), 0.00025, 2600)
    make_object('ch_carpus', *c)

    # hand: the broad flattened palm and the fixed finger (pollex) on the outer side (+x). The dactyl hinges at its inner front corner.
    rows = []
    palm_len, finger_len = 0.026, 0.024
    for k in range(15):
        t = k / 14
        z = t * (palm_len + finger_len)
        if z <= palm_len:
            s = z / palm_len
            w = mix(0.0050, 0.0092, smooth(0, 0.45, s))  # half width
            h = mix(0.0040, 0.0050, smooth(0, 0.4, s)) * (1 - 0.15 * smooth(0.7, 1.0, s))
            cx = mix(0.0, 0.0012, s)
        else:
            s = (z - palm_len) / finger_len
            w = mix(0.0050, 0.0007, s ** 0.9)
            h = mix(0.0036, 0.0007, s ** 0.9)
            cx = mix(0.0040, 0.0040 - 0.0012 * s, s) + 0.0012 * math.sin(s * math.pi) * -0.3
        rows.append(((cx, 0, z), w, h, 2.3))
    # The palm narrows from its inner side toward the finger: shift the station widths per side.

    def shape(t, th, x, y):
        z = t * (palm_len + finger_len)
        if z > palm_len * 0.82 and x < 0:
            x *= 0.15 + 0.85 * (1 - smooth(palm_len * 0.82, palm_len * 1.02, z))
        # Tubercles on the cutting edge (inner edge of the fixed finger).
        if z > palm_len and x < 0:
            x -= 0.0004 * max(0, math.sin(z * 2600))
        return x, y
    hand = loft(rows, radial=24, power=2.3, shape=shape, region='claw')
    _CENTRE[0] = Vector((0.002, 0, 0))
    hand = bumpy(hand, 0.00035, 2300)
    verts, faces, cols, uvs = hand
    for i, p in enumerate(verts):
        if p[2] > palm_len + finger_len * 0.6:
            cols[i] = mix(cols[i], TIP, smooth(palm_len + finger_len * 0.6, palm_len + finger_len, p[2]) * 0.9)
    make_object('ch_hand', verts, faces, cols, uvs)
    # dactyl: from the hinge at the origin, curving slightly outward to meet the fixed finger's tip.
    d = []
    dl = 0.0255
    for k in range(10):
        t = k / 9
        w = mix(0.0034, 0.0007, t ** 0.9)
        h = mix(0.0034, 0.0007, t ** 0.9)
        d.append(((0.0018 * math.sin(t * math.pi * 0.9) + 0.0016 * t, 0, dl * t), w, h, 2.2))

    def dshape(t, th, x, y):
        if x > 0 and t > 0.15:
            x += 0.0004 * max(0, math.sin(t * 60))
        return x, y
    dac = loft(d, radial=16, power=2.2, shape=dshape, region='claw')
    _CENTRE[0] = Vector((0.001, 0, 0))
    dac = bumpy(dac, 0.0003, 2300)
    verts, faces, cols, uvs = dac
    for i, p in enumerate(verts):
        cols[i] = mix(cols[i], TIP, smooth(dl * 0.55, dl, p[2]) * 0.9)
    make_object('ch_dactyl', verts, faces, cols, uvs)


def legs():
    tube('leg_upper', 1.0, 0.0013, 0.0011, bend=(0, 0.02), flatten=1.2)
    tube('leg_lower', 1.0, 0.0011, 0.0004, bend=(0, 0.03), flatten=1.1)
    # The first two pairs of walking legs end in tiny pincers.
    pin = []
    for side in (-1, 1):
        pin.append(loft([((side * 0.0003, 0, 0.86), 0.0005, 0.0005), ((side * 0.0004, 0, 0.93), 0.0003, 0.0003), ((side * 0.0001, 0, 1.0), 0.0001, 0.0001)], radial=6, cap_start=False,
                        tint=lambda t, n, p: TIP))
    tube('leg_lower_chela', 0.86, 0.0011, 0.0006, bend=(0, 0.02), flatten=1.1, extra=pin)


def antennae():
    # Peduncle: three segments, with the flat scaphocerite (antennal scale) on the outer side.
    ped = loft([((0, 0, 0), 0.0016, 0.0016), ((0, 0, 0.005), 0.0015, 0.0014), ((0, 0, 0.0052), 0.0012, 0.0012), ((0, 0, 0.0095), 0.0011, 0.0011), ((0, 0, 0.0098), 0.0009, 0.0009), ((0, 0, 0.014), 0.0008, 0.0008)],
               radial=10, tint=lambda t, n, p: mix(leg_tint(t, n), JOINT, 0.2))
    scale = loft([((0.0018, 0.0006, 0.001), 0.0010, 0.0003), ((0.0024, 0.0007, 0.005), 0.0016, 0.0003), ((0.0024, 0.0008, 0.009), 0.0012, 0.0003), ((0.0020, 0.0008, 0.0125), 0.0002, 0.0002)],
                 radial=10, tint=lambda t, n, p: mix(FLANK, DORSAL, 0.4))
    make_object('ant_base', *merge(ped, scale))
    tube('ant_flag', 1.0, 1.0, 0.82, radial=6, tint=lambda t, n, p: mix(WARM, JOINT, 0.35))  # scaled in the game: radius 1 here means "the game's radius"
    # Antennules: a short stalk forking into two fine whips.
    st = loft([((0, 0, 0), 0.0008, 0.0008), ((0, 0.0004, 0.007), 0.0006, 0.0006)], radial=8, tint=lambda t, n, p: mix(WARM, JOINT, 0.3))
    w1 = loft([((0, 0.0004, 0.007), 0.0003, 0.0003), ((0.0012, 0.0016, 0.014), 0.00022, 0.00022), ((0.0026, 0.0030, 0.021), 0.0001, 0.0001)], radial=5, tint=lambda t, n, p: WARM)
    w2 = loft([((0, 0.0004, 0.007), 0.0003, 0.0003), ((-0.0010, 0.0012, 0.013), 0.0002, 0.0002), ((-0.0020, 0.0020, 0.018), 0.0001, 0.0001)], radial=5, tint=lambda t, n, p: WARM)
    make_object('antennule', *merge(st, w1, w2))


def eye_and_mouth():
    stalk = loft([((0, 0, 0), 0.0014, 0.0014), ((0, 0, 0.0028), 0.0016, 0.0016)], radial=10, tint=lambda t, n, p: FLANK)
    make_object('eye_stalk', *stalk)
    # The cornea: a black glossy cap on the stalk's tip.
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=0.0021)
    verts = [Vector((v.co.x, v.co.y, v.co.z + 0.0038)) for v in bm.verts]
    faces = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    make_object('eye_ball', verts, faces, [Vector((0.01, 0.01, 0.01))] * len(verts), None, mat='eye')
    # Third maxilliped: a hairy jointed palp.
    seg = loft([((0, 0, 0), 0.0011, 0.0008), ((0, -0.0005, 0.005), 0.0010, 0.0007), ((0, -0.0004, 0.009), 0.0006, 0.0005), ((0, 0, 0.012), 0.0002, 0.0002)], radial=8,
               tint=lambda t, n, p: mix(BELLY, JOINT, 0.35))
    hairs = []
    for k in range(10):
        z = 0.002 + k * 0.001
        base = Vector((0.0009 * (1 if k % 2 else -1), -0.0004, z))
        hairs.append(loft([(tuple(base), 0.00012, 0.00012), (tuple(base + Vector((0.0008 * (1 if k % 2 else -1), -0.0012, 0.0008))), 0.00004, 0.00004)], radial=4, cap_start=False,
                          tint=lambda t, n, p: BELLY))
    make_object('mxp', *merge(seg, *hairs))


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    carapace()
    for i in range(6):
        abdomen_segment(i)
    plate('telson', 0.0175, 0.0055, 0.0085, bow=0.0)
    plate('uropod_in', 0.0185, 0.0020, 0.0052)
    plate('uropod_out', 0.0195, 0.0024, 0.0060)
    cheliped_parts()
    legs()
    antennae()
    eye_and_mouth()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_normals=True, export_texcoords=True, export_vertex_color='MATERIAL', export_materials='EXPORT', export_animations=False)
    tris = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
    print('WROTE', OUT, 'parts', len([o for o in bpy.data.objects if o.type == 'MESH']), 'faces', tris)


if __name__ == '__main__':
    build()
