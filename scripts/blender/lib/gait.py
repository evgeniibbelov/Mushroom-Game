"""Gait engine: body keys plus foot tracks, posed on the IK controls of `iklib`. Units: metres, game axes (x across, y up, z forward)."""
import bpy, math
from mathutils import Vector, Matrix, Euler
G=lambda x,y,z: Vector((x,-z,y))
def B2G(v): return Vector((v.x, v.z, -v.y))

def _cr(p0,p1,p2,p3,t):
    return tuple(0.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3) for a,b,c,d in zip(p0,p1,p2,p3))
def periodic(keys, u):
    """Catmull-Rom through periodic keys [(u, (values...))], u in [0,1)."""
    u%=1.0; n=len(keys); us=[k[0] for k in keys]
    i=max([j for j in range(n) if us[j]<=u], default=n-1)
    u0=us[i]; u1=us[i+1] if i+1<n else us[0]+1
    if u<u0: u+=1
    t=(u-u0)/(u1-u0)
    return _cr(keys[(i-1)%n][1],keys[i][1],keys[(i+1)%n][1],keys[(i+2)%n][1],t)
def track(keys, s):
    """Catmull-Rom through open keys [(s,(values))], s in [0,1], ends clamped."""
    n=len(keys); us=[k[0] for k in keys]
    i=max([j for j in range(n-1) if us[j]<=s], default=0)
    t=(s-us[i])/(us[i+1]-us[i])
    g=lambda j: keys[max(0,min(n-1,j))][1]
    return _cr(g(i-1),g(i),g(i+1),g(i+2),max(0,min(1,t)))
def foot(u, F, dist_per_u):
    """F: dict td, lo, z_td, stance=[(s,(a,b))], swing=[(s,(z,y,a,b))] with z absolute; returns (z,y,a,b)"""
    rel=(u-F['td'])%1.0; st=(F['lo']-F['td'])%1.0
    if rel<=st:
        s=rel/st; a,b=track(F['stance'],s)
        return F['z_td']-dist_per_u*rel, 0.0, a, b
    s=(rel-st)/(1-st); z_lo=F['z_td']-dist_per_u*st
    keys=[(0.0,(z_lo,0.0)+tuple(F['stance'][-1][1]))]+[(k[0],k[1]) for k in F['swing']]+[(1.0,(F['z_td'],0.0)+tuple(F['stance'][0][1]))]
    return track(keys,s)

class Rig:
    def __init__(self, ao):
        self.ao=ao; self.pb=ao.pose.bones
        for b in self.pb: b.rotation_mode='XYZ'
        self.flen={s:(ao.data.bones[f'foot.{s}'].length) for s in 'LR'}
        self.hlen={s:(ao.data.bones[f'hand.{s}'].length) for s in 'LR'}
        self.hindL=ao.data.bones['thigh.L'].length+ao.data.bones['shin.L'].length
        self.foreL=ao.data.bones['arm.L'].length+ao.data.bones['fore.L'].length
        self.warn=[]
        self.delta=Matrix.Identity(4); self.inv=Matrix.Identity(4)
    def body(self, dy, dz, pitch, s1, s2, neck, head, tail=0, scapL=0, scapR=0, roll=0, yaw=0, extra=None, root=None):
        """extra: {bone: degrees about x, or (x, y, z)}; root: (pitch deg, dy, dz) turns the whole animal and its ground plane
        (a climb is a gait on a wall: the foot tracks and joints below are then in the root's frame)."""
        pb=self.pb
        for b in pb:
            if not b.name.startswith(('ik_','pole_')): b.rotation_euler=Euler((0,0,0)); b.location=Vector((0,0,0))
        rest=self.ao.data.bones['root'].matrix_local
        if root:
            rp,ry,rz=root
            pb['root'].matrix=Matrix.Translation(G(0,ry,rz))@Matrix.Rotation(math.radians(rp),4,'X')@rest
        bpy.context.view_layer.update()
        self.delta=pb['root'].matrix@rest.inverted(); self.inv=self.delta.inverted()
        pb['pelvis'].rotation_euler=Euler((math.radians(pitch),math.radians(yaw),math.radians(roll)))
        bpy.context.view_layer.update()
        m=pb['pelvis'].matrix.copy(); m.translation+=self.delta.to_3x3()@G(0,dy,dz); pb['pelvis'].matrix=m
        rot={'spine1':s1,'spine2':s2,'neck':neck,'head':head,'scap.L':scapL,'scap.R':scapR}
        if 'tail' in pb: rot['tail']=tail
        rot.update(extra or {})
        for n,a in rot.items():
            a=a if isinstance(a,(tuple,list)) else (a,0,0)
            pb[n].rotation_euler=Euler(tuple(math.radians(v) for v in a))
        bpy.context.view_layer.update()
    def joint(self, name, tail=False):
        p=self.pb[name]; return B2G(self.inv@(p.tail if tail else p.head))
    def put(self, ctrl, g):
        self.pb[ctrl].matrix=self.delta@Matrix.Translation(G(*g))@self.ao.data.bones[ctrl].matrix_local.to_3x3().to_4x4()
    def hind(self, s, tip, phi, toe_phi, knee_fwd=0.12, frame=None):
        """tip: toe tip (x,y,z) game; phi: deg angle of hock->ball below forward-horizontal; toe_phi likewise for ball->toe"""
        x,y,z=tip; L=self.flen[s]; hip=self.joint(f'thigh.{s}')
        d=Vector((0,-math.sin(math.radians(phi)),math.cos(math.radians(phi))))  # (x, y, z) game, direction hock->ball
        td=Vector((0,-math.sin(math.radians(toe_phi)),math.cos(math.radians(toe_phi))))
        hock=Vector((x,y,z))-td*0.05-d*L
        hv=Vector((hock.x-hip.x,hock.y-hip.y,hock.z-hip.z)); mx=self.hindL*0.985
        if hv.length>mx:
            self.warn.append((frame,f'hind.{s}',round(hv.length-mx,3)))
            hock=hip+hv.normalized()*mx
        mn=0.22*self.hindL
        if hv.length<mn: self.warn.append((frame,f'hindshort.{s}',round(hv.length,3)))
        ball2=hock+d*L
        toe=ball2+td*0.05
        self.put(f'ik_hock.{s}',tuple(hock)); self.put(f'ik_ball.{s}',tuple(ball2)); self.put(f'ik_toe.{s}',tuple(toe))
        l=(hock-hip).normalized(); n=Vector((0,l.z,-l.y))  # (x,y,z): rotate hip->hock by 90deg toward front/below
        mid=(hip+hock)/2; self.put(f'pole_knee.{s}',tuple(mid+n*0.25))
    def fore(self, s, paw, psi, frame=None):
        """paw: ground point of fore paw tip; psi deg: angle of wrist->paw below forward horizontal"""
        x,y,z=paw; L=self.hlen[s]; sh=self.joint(f'arm.{s}')
        d=Vector((0,-math.sin(math.radians(psi)),math.cos(math.radians(psi))))
        wrist=Vector((x,y,z))-d*L
        wv=wrist-sh; mx=self.foreL*0.985
        if wv.length>mx:
            self.warn.append((frame,f'fore.{s}',round(wv.length-mx,3))); wrist=sh+wv.normalized()*mx
        paw2=wrist+d*L
        self.put(f'ik_wrist.{s}',tuple(wrist)); self.put(f'ik_paw.{s}',tuple(paw2))
        l=(wrist-sh).normalized(); n=Vector((0,-l.z,l.y))  # elbow behind/below the shoulder->wrist line
        mid=(sh+wrist)/2; self.put(f'pole_elbow.{s}',tuple(mid+n*0.25))
    def key(self, frame):
        for b in self.pb:
            b.keyframe_insert('location',frame=frame); b.keyframe_insert('rotation_euler',frame=frame)
