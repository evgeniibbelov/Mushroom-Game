# Digging for a cached nut: crouched over the spot, the forepaws scratching back in quick turns, the tail arched over the back.
import common
T=0.6
BODY=[(i/12,(0.026,0.004,38,12,10,-18,-6,0,4,4)) for i in range(12)]
def EXTRA(u): return common.tail([150,120,95,80,95,140,175,200],40,[2*math.sin(2*math.pi*u-0.5*i) for i in range(8)])
def STATIC(u):
    def paw(phase):
        t=(u+phase)%1.0
        z=0.135-0.05*t if t<0.6 else 0.085+0.05*(t-0.6)/0.4
        y=0.002 if t<0.6 else 0.002+0.02*math.sin(math.pi*(t-0.6)/0.4)
        return z,y
    zl,yl=paw(0); zr,yr=paw(0.5)
    return {'hind.L':(0.04,0.0026,0.055,8,4),'hind.R':(-0.04,0.0026,0.055,8,4),'fore.L':(0.014,yl,zl,40,0),'fore.R':(-0.014,yr,zr,40,0)}
