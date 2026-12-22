# Mid-leap: stretched out, forelegs reaching for the landing, hind legs trailing, the tail streaming out behind as a rudder.
import common
T=0.5
BODY=[(i/4,(0.05,0,50,-6,-8,-34,-16,0,-30,-30)) for i in range(4)]
def EXTRA(u): return common.tail([175,178,180,182,184,186,188,190],50,[3*math.sin(2*math.pi*u-0.6*i) for i in range(8)])
STATIC={'hind.L':(0.04,0.03,-0.13,200,200),'hind.R':(-0.04,0.032,-0.125,200,200),'fore.L':(0.016,0.022,0.175,60,0),'fore.R':(-0.016,0.024,0.17,60,0)}
