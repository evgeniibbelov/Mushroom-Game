"""IK controls for a four-legged rig (bones thigh/shin/foot/toe, scap/arm/fore/hand, .L/.R): used only while authoring, baked away."""
import bpy, math
from mathutils import Vector, Matrix, Euler
S=0.36
def G(x,y,z): return Vector((x, -z, y))  # game metres (x, up, fwd) -> blender
CTRL = []
def add_controls(ao):
    arm=ao.data
    bpy.context.view_layer.objects.active=ao
    bpy.ops.object.mode_set(mode='EDIT')
    eb=arm.edit_bones
    def ctrl(name, at, parent='root'):
        b=eb.new(name); b.head=at; b.tail=at+Vector((0,0,0.02)); b.use_deform=False; b.parent=eb[parent]; CTRL.append(name)
    for s in ('L','R'):
        ctrl(f'ik_hock.{s}', eb[f'shin.{s}'].tail.copy())
        ctrl(f'ik_ball.{s}', eb[f'foot.{s}'].tail.copy())
        ctrl(f'ik_toe.{s}', eb[f'toe.{s}'].tail.copy())
        k=eb[f'shin.{s}'].head.copy(); ctrl(f'pole_knee.{s}', k+Vector((0,-0.15,0)))
        ctrl(f'ik_wrist.{s}', eb[f'fore.{s}'].tail.copy())
        ctrl(f'ik_paw.{s}', eb[f'hand.{s}'].tail.copy())
        e=eb[f'fore.{s}'].head.copy(); ctrl(f'pole_elbow.{s}', e+Vector((0,0.15,0)))
    bpy.ops.object.mode_set(mode='POSE')
    pb=ao.pose.bones
    def ik(bone, target, pole):
        c=pb[bone].constraints.new('IK'); c.target=ao; c.subtarget=target; c.pole_target=ao; c.pole_subtarget=pole; c.chain_count=2
        return c
    def track(bone, target):
        c=pb[bone].constraints.new('DAMPED_TRACK'); c.target=ao; c.subtarget=target; c.track_axis='TRACK_Y'
    for s in ('L','R'):
        for bone,tgt,pole,mid in ((f'shin.{s}',f'ik_hock.{s}',f'pole_knee.{s}',f'shin.{s}'),(f'fore.{s}',f'ik_wrist.{s}',f'pole_elbow.{s}',f'fore.{s}')):
            c=ik(bone,tgt,pole)
            # choose pole angle that keeps the rest pose
            best=None
            rest=ao.data.bones[mid].head_local.copy()
            for a in range(-180,180,2):
                c.pole_angle=math.radians(a); bpy.context.view_layer.update()
                d=(pb[mid].head-rest).length
                if best is None or d<best[0]: best=(d,a)
            c.pole_angle=math.radians(best[1])
        track(f'foot.{s}',f'ik_ball.{s}'); track(f'toe.{s}',f'ik_toe.{s}'); track(f'hand.{s}',f'ik_paw.{s}')
    bpy.ops.object.mode_set(mode='OBJECT')
