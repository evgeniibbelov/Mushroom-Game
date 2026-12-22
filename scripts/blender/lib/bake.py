"""Bake authored clips (see clips.py) to a GLB with a plain skeleton and one animation per clip."""
import os, bpy
import iklib, gait, clips

def bake(rig, folder, clip_list, out, driven, fps=60):
    """Pose every clip on the IK rig, bake it to plain bone keys, strip the authoring rig and export a GLB.
    driven: bone-name prefixes the game turns itself (left unkeyed)."""
    FPS, CLIPS, HERE, OUT = fps, clip_list, folder, out
    mesh, ao = rig.build()
    iklib.add_controls(ao)
    R = gait.Rig(ao)
    scene = bpy.context.scene
    scene.render.fps = FPS
    keep = [b.name for b in ao.data.bones if not b.name.startswith(('ik_', 'pole_'))]
    # Parents before children, so setting a bone's armature-space matrix sees its parent's final pose.
    order = []
    def walk(bone):
        order.append(bone.name)
        for child in bone.children:
            if child.name in keep: walk(child)
    walk(ao.data.bones['root'])

    # An entry ending in '.' covers both sides (ear. -> ear.L, ear.R).
    keyed = [name for name in order if not any(name == d or (d.endswith('.') and name.startswith(d)) for d in driven)]
    sampled = {}
    for clip, source in CLIPS:
        cfg = clips.load(HERE, source)
        frames = max(2, round(cfg['T'] * FPS))
        poses = []
        for frame in range(frames + 1):
            clips.pose_at(R, cfg, frame / frames, frame)
            poses.append({name: ao.pose.bones[name].matrix.copy() for name in order})
        sampled[clip] = poses
        stride = cfg.get('V', 0) * cfg['T']
        print(f'CLIP {clip}: {frames} frames, {frames / FPS:.3f} s, stride {stride:.3f} m')
    if R.warn: print('REACH', R.warn)

    # Strip the authoring rig: constraints and control bones go, only the skeleton the mesh is bound to remains.
    for pb in ao.pose.bones:
        for c in list(pb.constraints): pb.constraints.remove(c)
    bpy.context.view_layer.objects.active = ao
    bpy.ops.object.mode_set(mode='EDIT')
    for eb in list(ao.data.edit_bones):
        if eb.name not in keep: ao.data.edit_bones.remove(eb)
    bpy.ops.object.mode_set(mode='POSE')
    for pb in ao.pose.bones: pb.rotation_mode = 'QUATERNION'

    ao.animation_data_create()
    for clip, poses in sampled.items():
        action = bpy.data.actions.new(clip); action.use_fake_user = True
        ao.animation_data.action = action
        for frame, pose in enumerate(poses):
            for name in order:
                pb = ao.pose.bones[name]
                pb.matrix = pose[name]
                bpy.context.view_layer.update()
            for name in keyed:
                pb = ao.pose.bones[name]
                pb.keyframe_insert('location', frame=frame)
                pb.keyframe_insert('rotation_quaternion', frame=frame)
        track = ao.animation_data.nla_tracks.new(); track.name = clip
        strip = track.strips.new(clip, 0, action); strip.name = clip
        ao.animation_data.action = None
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in ao.pose.bones:
        pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0)

    # three.js strips '.' from node names (it separates track paths), so the exported bones use '_' (ear_L, thigh_R).
    for bone in ao.data.bones: bone.name = bone.name.replace('.', '_')
    bpy.ops.object.select_all(action='DESELECT')
    mesh.select_set(True); ao.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format='GLB', use_selection=True, export_yup=True,
        export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True,
        export_optimize_animation_size=True, export_def_bones=False, export_anim_single_armature=True,
        export_image_format='AUTO')
    print('WROTE', OUT, os.path.getsize(OUT))
