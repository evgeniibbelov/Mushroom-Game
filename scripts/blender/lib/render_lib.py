import bpy, math, mathutils
def setup_scene(res=(640,480)):
    sc=bpy.context.scene
    sc.render.engine='BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x,sc.render.resolution_y=res
    sc.render.film_transparent=False
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True
    w.node_tree.nodes['Background'].inputs[0].default_value=(0.6,0.65,0.7,1); w.node_tree.nodes['Background'].inputs[1].default_value=1.0
    sun=bpy.data.objects.new('sun',bpy.data.lights.new('sun','SUN')); sun.data.energy=3; sun.rotation_euler=(0.8,0.2,0.6); sc.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=20); g=bpy.context.object; g.name='ground'
    m=bpy.data.materials.new('g'); m.diffuse_color=(0.35,0.4,0.3,1); g.data.materials.append(m)
    cam=bpy.data.objects.new('cam',bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera=cam
    return cam
def shoot(cam, target, dist, az, el, path, lens=50):
    t=mathutils.Vector(target)
    d=mathutils.Vector((math.cos(el)*math.sin(az), -math.cos(el)*math.cos(az), math.sin(el)))*dist
    cam.location=t+d
    cam.rotation_euler=(t-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=lens
    bpy.context.scene.render.filepath=path
    bpy.ops.render.render(write_still=True)
