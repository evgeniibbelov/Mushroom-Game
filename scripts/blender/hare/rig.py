import bpy, bmesh, math
from mathutils import Vector, Matrix
S=0.36
import os
REPO=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","..",".."))
# The CC0 seated scan (see ASSET_CREDITS.md); it stays untouched and is the bind pose of the rig.
SRC=os.path.join(REPO,"public/assets/wildlife/european-brown-hare.glb")
def J(x,y,z): return Vector((x*S, -z*S, y*S))   # game coords (x, up, fwd) in source units -> blender metres

BONES = [  # name, parent, head, tail, connect
 ('root', None, (0,0,0), (0,0,-0.25), False),
 ('pelvis','root',(0,0.30,-0.50),(0,0.50,-0.28),False),
 ('spine1','pelvis',(0,0.50,-0.28),(0,0.70,-0.05),True),
 ('spine2','spine1',(0,0.70,-0.05),(0,0.88,0.17),True),
 # The game turns the head with `look` (absolute Euler angles, see animateAnimal): it points straight up in the bind pose, so its
 # axes are the world's (x across, y up, z forward) and zero means "as the clip has it". `lookbase` carries the fixed turn from the spine.
 ('lookbase','spine2',(0,0.88,0.17),(0,0.90,0.17),False),
 ('look','lookbase',(0,0.90,0.17),(0,0.92,0.17),True),
 ('neck','look',(0,0.92,0.21),(0,1.12,0.30),False),
 ('head','neck',(0,1.12,0.30),(0,1.14,0.70),True),
 ('tail','pelvis',(0,0.28,-0.62),(0,0.24,-0.76),False),
]
for s,sx in (('L',1),('R',-1)):
    BONES += [
     (f'ear.{s}','head',(sx*0.08,1.36,0.22),(sx*0.14,1.62,0.20),False),
     (f'ear2.{s}',f'ear.{s}',(sx*0.14,1.62,0.20),(sx*0.20,1.88,0.16),True),
     (f'thigh.{s}','pelvis',(sx*0.19,0.44,-0.32),(sx*0.21,0.37,-0.03),False),
     (f'shin.{s}',f'thigh.{s}',(sx*0.21,0.37,-0.03),(sx*0.22,0.08,-0.20),True),
     (f'foot.{s}',f'shin.{s}',(sx*0.22,0.08,-0.20),(sx*0.23,0.04,0.20),True),
     (f'toe.{s}',f'foot.{s}',(sx*0.23,0.04,0.20),(sx*0.23,0.03,0.34),True),
     (f'scap.{s}','spine2',(sx*0.08,0.92,0.08),(sx*0.10,0.68,0.30),False),
     (f'arm.{s}',f'scap.{s}',(sx*0.10,0.68,0.30),(sx*0.10,0.45,0.16),True),
     (f'fore.{s}',f'arm.{s}',(sx*0.10,0.45,0.16),(sx*0.11,0.08,0.47),True),
     (f'hand.{s}',f'fore.{s}',(sx*0.11,0.08,0.47),(sx*0.12,0.02,0.60),True),
    ]

def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SRC)
    o=bpy.data.objects['Mesh']; o.name='hare'
    me=o.data
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bm.to_mesh(me); bm.free()
    mz=min(v.co.z for v in me.vertices)
    for v in me.vertices: v.co=Vector((v.co.x*S, v.co.y*S, (v.co.z-mz)*S))
    me.update()
    arm=bpy.data.armatures.new('hare_rig'); ao=bpy.data.objects.new('hare_rig',arm); bpy.context.scene.collection.objects.link(ao)
    bpy.context.view_layer.objects.active=ao; ao.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name,parent,h,t,conn in BONES:
        eb=arm.edit_bones.new(name); eb.head=J(*h); eb.tail=J(*t)
        d=(eb.tail-eb.head).normalized()
        side=Vector((1,0,0))
        z=side.cross(d)
        if z.length<1e-4: z=Vector((0,0,1))
        eb.align_roll(z)
        if parent: eb.parent=arm.edit_bones[parent]; eb.use_connect=conn
        eb.use_deform = not (name in ('root','look','lookbase') or name.startswith('scap'))
    bpy.ops.object.mode_set(mode='OBJECT')
    # skin
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active=ao
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    cnt={g.name:0 for g in o.vertex_groups}
    for v in me.vertices:
        for x in v.groups:
            if x.weight>0.3: cnt[o.vertex_groups[x.group].name]+=1
    print('groups',cnt)
    unweighted=sum(1 for v in me.vertices if sum(g.weight for g in v.groups)<1e-3)
    print('unweighted verts',unweighted)
    return o,ao
