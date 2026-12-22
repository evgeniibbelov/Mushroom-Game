# Sitting up on the haunches as in the scan: breathing, the head steady, the tail's plume swaying slowly and its tip curling.
import common
T=3.0
def k(u):
    b=math.sin(2*math.pi*3*u)
    return (0.0003*b,0,0,0.6*b,0.4*b,-0.5*b,-0.5*b,0,0,0)
BODY=[(i/24,k(i/24)) for i in range(24)]
def EXTRA(u):
    ph=2*math.pi*u
    dirs=[a+3*math.sin(ph+0.5*i)*(i+1)/8+(4*math.sin(2*ph+1) if i>4 else 0) for i,a in enumerate(common.REST_TAIL)]
    sway=[3*math.sin(ph-0.6*i)*(i+1)/8 for i in range(8)]
    return common.tail(dirs,0,sway)
REST={'hind.L':(0.0403,0.0026,0.0715,7.9,3.8),'hind.R':(-0.0403,0.0026,0.0715,7.9,3.8),'fore.L':(0.0117,0.0832,0.104,-18,0),'fore.R':(-0.0117,0.0832,0.104,-18,0)}
STATIC=REST
