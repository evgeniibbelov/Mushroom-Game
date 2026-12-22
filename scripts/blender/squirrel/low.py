# Crouched with the nose to the ground, picking something up or sniffing; the tail half raised.
import common
T=1.2
def k(u):
    n=math.sin(2*math.pi*3*u)
    return (0.024,0.004,40,12,8,-12,8+3*n,0,2,2)
BODY=[(i/24,k(i/24)) for i in range(24)]
def EXTRA(u): return common.tail([155,125,100,90,110,150,180,200],42,[2*math.sin(2*math.pi*u-0.5*i) for i in range(8)])
STATIC={'hind.L':(0.04,0.0026,0.055,8,4),'hind.R':(-0.04,0.0026,0.055,8,4),'fore.L':(0.015,0.001,0.125,35,0),'fore.R':(-0.015,0.001,0.12,35,0)}
