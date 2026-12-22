"""Contact sheet of a clip:  blender -b -P scripts/blender/lib/preview.py -- <species folder> <clip> <frames> [--norender] [--angle=deg]
Frames go to $RIG_PREVIEW (default: the system temp folder); join them with sheet.py."""
import bpy, sys, os, math, tempfile
LIB=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, LIB)
args=sys.argv[sys.argv.index('--')+1:]
folder=os.path.abspath(args[0]); sys.path.insert(0, folder)
import rig, iklib, render_lib, gait, clips
cfg=clips.load(folder, args[1]); n=int(args[2])
angle=next((float(a.split('=')[1]) for a in args if a.startswith('--angle=')), 90.0)
D=os.environ.get('RIG_PREVIEW', tempfile.gettempdir())
o,ao=rig.build(); iklib.add_controls(ao); R=gait.Rig(ao)
cam=render_lib.setup_scene((420,300))
if 'ROOT' in cfg and 'GAP' in cfg:  # a climb: show the bark as a wall instead of the floor
    g=bpy.data.objects['ground']; g.rotation_euler=(math.pi/2,0,0); g.location=(0,-cfg['GAP'],0)
for i in range(n):
    clips.pose_at(R,cfg,i/n,i)
    h=R.joint('thigh.L'); sh=R.joint('arm.L'); hd=R.joint('head',True)
    print('J',i,'hip',round(h.y,3),round(h.z,3),'sh',round(sh.y,3),round(sh.z,3),'nose',round(hd.y,3),round(hd.z,3))
    if '--norender' not in args:
        render_lib.shoot(cam,cfg.get('VIEW',getattr(rig,'VIEW_TARGET',(0,0,0.15))),getattr(rig,'VIEW_DIST',1.6),math.radians(angle),0.05,os.path.join(D,f'f{i:02d}.png'),lens=60)
print('WARN',R.warn)
