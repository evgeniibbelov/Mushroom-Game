"""Skeleton and skin of the red squirrel: the CC0 seated scan (unchanged, see ASSET_CREDITS.md) is the bind pose."""
import bpy, bmesh, os
from mathutils import Vector
from joints import BONES

REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
SRC = os.path.join(REPO, 'public/assets/wildlife/red-squirrel.glb')
# Metres per source unit: the size the squirrel had in the game before its `squirrelScale` (which the game still applies).
S = 0.13
VIEW_TARGET, VIEW_DIST = (0, 0, 0.09), 0.95
# Bones that only carry others (or are turned by the game) and do not bend the skin themselves.
NON_DEFORM = ('root', 'look', 'lookbase')


def J(x, y, z): return Vector((x * S, -z * S, y * S))


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SRC)
    o = [m for m in bpy.data.objects if m.type == 'MESH'][0]; o.name = 'squirrel'
    me = o.data
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free()
    mz = min(v.co.z for v in me.vertices)
    for v in me.vertices: v.co = Vector((v.co.x * S, v.co.y * S, (v.co.z - mz) * S))
    me.update()
    arm = bpy.data.armatures.new('squirrel_rig'); ao = bpy.data.objects.new('squirrel_rig', arm); bpy.context.scene.collection.objects.link(ao)
    bpy.context.view_layer.objects.active = ao; ao.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name, parent, h, t, conn in BONES:
        eb = arm.edit_bones.new(name); eb.head = J(*h); eb.tail = J(*t)
        d = (eb.tail - eb.head).normalized(); z = Vector((1, 0, 0)).cross(d)
        if z.length < 1e-4: z = Vector((0, 0, 1))
        eb.align_roll(z)
        if parent: eb.parent = arm.edit_bones[parent]; eb.use_connect = conn
        eb.use_deform = not (name in NON_DEFORM or name.startswith('scap'))
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    # Softer joints: the seated haunch is a big round mass over a folded leg, and hard weight borders fold it like paper when the leg swings.
    bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
    bpy.ops.object.vertex_group_smooth(group_select_mode='BONE_DEFORM', factor=0.5, repeat=6)
    bpy.ops.object.mode_set(mode='OBJECT')
    detach_tail(o)
    cnt = {g.name: 0 for g in o.vertex_groups}
    for v in me.vertices:
        for x in v.groups:
            if x.weight > 0.3: cnt[o.vertex_groups[x.group].name] += 1
    print('groups', cnt, 'unweighted', sum(1 for v in me.vertices if sum(g.weight for g in v.groups) < 1e-3))
    return o, ao


# Above this height (source units) the tail only lies against the back; below it is the real root of the tail.
CONTACT_Y = 0.55


def detach_tail(o):
    """The seated scan's tail leans on the back and the two surfaces are fused there, so lifting the tail would pull a web of skin off
    the back. Cut the surface along that contact (not at the root), cap both holes with a low dome, and give each side only its own
    bones' weights near the cut."""
    me = o.data
    tail_groups = {g.index for g in o.vertex_groups if g.name.startswith('tail')}
    bm = bmesh.new(); bm.from_mesh(me)
    deform = bm.verts.layers.deform.verify(); uv = bm.loops.layers.uv.active
    def tail_share(v):
        d = v[deform]; total = sum(d.values()) or 1
        return sum(w for g, w in d.items() if g in tail_groups) / total
    share = {v: tail_share(v) for v in bm.verts}
    is_tail = {f: sum(share[v] for v in f.verts) / len(f.verts) > 0.5 for f in bm.faces}
    y = lambda v: v.co.z / S
    cut = [e for e in bm.edges if len(e.link_faces) == 2 and is_tail[e.link_faces[0]] != is_tail[e.link_faces[1]] and min(y(v) for v in e.verts) > CONTACT_Y]
    bmesh.ops.split_edges(bm, edges=cut)
    share = {v: tail_share(v) for v in bm.verts}
    # The two holes, each with the side it belongs to.
    holes, seen = [], set()
    for e in bm.edges:
        if not e.is_boundary or e in seen: continue
        loop, stack = [], [e]; seen.add(e)
        while stack:
            x = stack.pop(); loop.append(x)
            for v in x.verts:
                for n in v.link_edges:
                    if n.is_boundary and n not in seen: seen.add(n); stack.append(n)
        holes.append(loop)
    print('cut', len(cut), 'holes', [len(h) for h in holes])
    for loop in holes:
        rim = list({v for e in loop for v in e.verts})
        tail_side = is_tail[loop[0].link_faces[0]]
        rim_uv = {}
        for v in rim:
            for l in v.link_loops: rim_uv[v] = l[uv].uv.copy(); break
        rim_w = {v: dict(v[deform].items()) for v in rim}
        centre = sum((v.co for v in rim), Vector()) / len(rim)
        # Outward: away from the side's own surface (rim normals point out of the body already).
        out = sum((v.normal for v in rim), Vector()).normalized()
        before = set(bm.verts)
        face = bmesh.ops.holes_fill(bm, edges=loop, sides=0)['faces']
        ring = bmesh.ops.inset_region(bm, faces=face, thickness=0.012 * S / 0.13, depth=0.0)
        poked = bmesh.ops.poke(bm, faces=face)
        new = [v for v in bm.verts if v not in before]
        radius = max((v.co - centre).length for v in rim)
        for v in new:
            r = (v.co - centre).length / radius if radius else 0
            v.co += out * (1 - r * r) * radius * 0.25
            near = min(rim, key=lambda w: (w.co - v.co).length_squared)
            for g, w in rim_w[near].items(): v[deform][g] = w
            share[v] = share[near]
        for f in {f for v in new for f in v.link_faces}:
            for l in f.loops:
                near = l.vert if l.vert in rim_uv else min(rim, key=lambda w: (w.co - l.vert.co).length_squared)
                l[uv].uv = rim_uv[near]
            is_tail[f] = tail_side
    # Near the cut each side keeps only its own bones (blended in over a short height so there is no crease).
    for v in bm.verts:
        ramp = max(0.0, min(1.0, (y(v) - CONTACT_Y + 0.05) / 0.12))
        if ramp <= 0: continue
        faces = v.link_faces
        on_tail = sum(1 for f in faces if is_tail.get(f, False)) * 2 > len(faces)
        d = v[deform]
        for g in list(d.keys()):
            own = (g in tail_groups) == on_tail
            if not own: d[g] = d[g] * (1 - ramp)
        total = sum(d.values())
        if total < 1e-4:
            continue
        for g in list(d.keys()): d[g] = d[g] / total
    bm.to_mesh(me); bm.free(); me.update()
