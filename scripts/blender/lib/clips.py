"""Clip files: a Python file per clip with T (s), BODY keys and either FEET tracks (with V, m/s) or STATIC feet (a dict, or a function of u for feet that move in place);
optionally EXTRA(u) -> {bone: angles} for extra bones (a tail chain) and ROOT(u) -> (pitch, dy, dz) to turn the whole animal."""
import math, os, bpy, gait

def load(folder, name):
    cfg={'math':math}; exec(open(os.path.join(folder, f'{name}.py')).read(), cfg); return cfg

def pose_at(R, cfg, u, frame=None):
    extra=cfg['EXTRA'](u) if 'EXTRA' in cfg else None
    root=cfg['ROOT'](u) if 'ROOT' in cfg else None
    R.body(*gait.periodic(cfg['BODY'],u), extra=extra, root=root)
    if 'STATIC' in cfg:
        feet=cfg['STATIC'](u) if callable(cfg['STATIC']) else cfg['STATIC']
        for name,(x,y,z,a,b) in feet.items():
            if name.startswith('hind'): R.hind(name[-1],(x,y,z),a,b,frame=frame)
            else: R.fore(name[-1],(x,y,z),a,frame=frame)
    else:
        dpu=cfg['V']*cfg['T']
        for name,(x,F) in cfg['FEET'].items():
            z,y,a,b=gait.foot(u,F,dpu)
            if name.startswith('hind'): R.hind(name[-1],(x,y,z),a,b,frame=frame)
            else: R.fore(name[-1],(x,y,z),a,frame=frame)
    bpy.context.view_layer.update()
