# Ground run of a red squirrel: a half-bound. The forefeet land just one after the other, the back flexes, the hind feet swing past
# outside them and land together ahead, push off, and the body stretches out in a flight; the tail streams behind in a travelling wave.
import common
V=2.0; T=0.25
BODY=[ # u: dy, dz, pitch, s1, s2, neck, head, tail, scapL, scapR
 (0.00,(0.030, 0.000,48, 4, 0,-30,-22,0,-15,-15)),
 (0.15,(0.026, 0.006,42,12, 8,-26,-26,0,  6,  2)),
 (0.30,(0.030, 0.014,34,22,16,-20,-32,0, 18, 16)),
 (0.42,(0.034, 0.012,38,16,10,-24,-28,0,  6,  6)),
 (0.55,(0.042, 0.000,52, 0,-6,-34,-20,0,-22,-22)),
 (0.78,(0.044,-0.004,54,-2,-8,-34,-20,0,-26,-26)),
]
PITCH=lambda u: common.periodic_body(BODY,u)[2]
WAVE=[0,8,14,18,20,20,18,16]
def EXTRA(u):
    ph=2*math.pi*u
    dirs=[168+6*math.sin(ph-0.6*i)+ (4 if i<3 else 0) for i in range(8)]
    sway=[4*math.sin(ph*1-0.5*i)*(i+1)/8 for i in range(8)]
    return common.tail(dirs, PITCH(u), sway)
D=V*T
def fore(td,lo,z):
    zl=z-D*((lo-td)%1)
    return dict(td=td,lo=lo,z_td=z,stance=[(0,(40,0)),(0.5,(30,0)),(1,(75,0))],
      swing=[(0.25,(zl-0.03,0.02,140,0)),(0.5,(z-0.05,0.03,110,0)),(0.8,(z+0.01,0.018,45,0))])
def hind(td,lo,z):
    zl=z-D*((lo-td)%1)
    return dict(td=td,lo=lo,z_td=z,stance=[(0,(12,4)),(0.5,(18,4)),(1,(65,12))],
      swing=[(0.18,(-0.09,0.03,175,185)),(0.38,(-0.13,0.05,200,200)),(0.55,(-0.04,0.018,60,50)),(0.72,(0.03,0.014,35,30)),(0.86,(z-0.015,0.01,24,16)),(0.95,(z+0.002,0.004,16,8))])
FEET={'fore.L':(0.016,fore(0.00,0.14,0.125)),'fore.R':(-0.016,fore(0.04,0.18,0.13)),
      'hind.L':(0.04,hind(0.30,0.58,0.11)),'hind.R':(-0.04,hind(0.31,0.59,0.105))}
