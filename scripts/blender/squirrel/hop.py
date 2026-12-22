# Unhurried bounding while foraging: short, low hops with the back arching and the tail held up in a loose curve.
import common
V=0.55; T=0.36
BODY=[
 (0.00,(0.024, 0.000,42, 6, 2,-24,-16,0,-10,-10)),
 (0.20,(0.022, 0.006,36,14, 8,-20,-20,0,  6,  4)),
 (0.40,(0.026, 0.010,30,20,12,-16,-24,0, 14, 12)),
 (0.62,(0.032, 0.000,44, 4,-2,-26,-16,0,-14,-14)),
 (0.82,(0.030,-0.002,46, 2,-4,-26,-16,0,-16,-16)),
]
PITCH=lambda u: common.periodic_body(BODY,u)[2]
def EXTRA(u):
    ph=2*math.pi*u
    dirs=[150,135,128,128,140,160,180,195]
    dirs=[a+5*math.sin(ph-0.6*i) for i,a in enumerate(dirs)]
    return common.tail(dirs,PITCH(u),[3*math.sin(ph-0.5*i)*(i+1)/8 for i in range(8)])
D=V*T
def fore(td,lo,z):
    zl=z-D*((lo-td)%1)
    return dict(td=td,lo=lo,z_td=z,stance=[(0,(35,0)),(0.6,(30,0)),(1,(60,0))],
      swing=[(0.35,(zl+0.0,0.018,110,0)),(0.7,(z-0.02,0.015,45,0))])
def hind(td,lo,z):
    zl=z-D*((lo-td)%1)
    return dict(td=td,lo=lo,z_td=z,stance=[(0,(10,4)),(0.7,(14,4)),(1,(40,8))],
      swing=[(0.3,(zl-0.02,0.018,70,60)),(0.65,(z-0.03,0.014,30,22)),(0.9,(z+0.002,0.004,14,6))])
FEET={'fore.L':(0.016,fore(0.00,0.30,0.12)),'fore.R':(-0.016,fore(0.05,0.35,0.125)),
      'hind.L':(0.04,hind(0.40,0.78,0.10)),'hind.R':(-0.04,hind(0.41,0.79,0.098))}
