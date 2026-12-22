# Eating a nut: sitting up, the forepaws held to the mouth turning it, the head bent over it (the game works the jaw).
import common
T=1.6
def k(u):
    n=math.sin(2*math.pi*4*u)
    return (0,0,2,2,2,2,6+1.5*n,0,-6,-6)
BODY=[(i/32,k(i/32)) for i in range(32)]
def EXTRA(u): return common.tail([a+2*math.sin(2*math.pi*u+0.5*i)*(i+1)/8 for i,a in enumerate(common.REST_TAIL)],4)
def STATIC(u):
    t=2*math.pi*2*u
    return {'hind.L':(0.0403,0.0026,0.0715,7.9,3.8),'hind.R':(-0.0403,0.0026,0.0715,7.9,3.8),
            'fore.L':(0.008,0.104+0.003*math.sin(t),0.117+0.002*math.cos(t),-55,0),'fore.R':(-0.008,0.104-0.003*math.sin(t),0.117-0.002*math.cos(t),-55,0)}
