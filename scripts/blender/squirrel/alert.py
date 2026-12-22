# Alarmed: sitting up taller, forepaws pressed to the chest, and the tail jerking in sharp flicks (the squirrel's alarm signal).
import common
T=2.4
BODY=[(i/24,(0.004,0,-8,-6,-4,8,8,0,0,0)) for i in range(24)]
def EXTRA(u):
    # three flicks in the loop: a sharp jerk that ripples from the base to the tip, then a slower recovery
    f=0.0
    for c in (0.05,0.38,0.62):
        d=(u-c)%1.0
        f+=math.exp(-((d-0.03)/0.025)**2) if d<0.2 else 0
    dirs=[a-(14+6*i)*f*min(1,(i+1)/3)+(6*math.sin(2*math.pi*u*2-i) if i>5 else 0) for i,a in enumerate(common.REST_TAIL)]
    return common.tail(dirs,-8)
STATIC={'hind.L':(0.0403,0.0026,0.0715,7.9,3.8),'hind.R':(-0.0403,0.0026,0.0715,7.9,3.8),'fore.L':(0.0117,0.095,0.098,-30,0),'fore.R':(-0.0117,0.095,0.098,-30,0)}
