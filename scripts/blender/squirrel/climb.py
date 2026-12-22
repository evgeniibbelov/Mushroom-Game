# Climbing a trunk: a bounding gait on the bark (the whole animal is turned nose-up, belly to the wood at z = +GAP), the hind feet
# pushing together, the forefeet reaching up one after the other, the tail laid down along the trunk.
import common
GAP=0.122
VIEW=(0,0,0.06)  # the game keeps the animal's origin this far from the bark (unscaled metres)
V=0.75; T=0.34
def ROOT(u): return (-90, -0.04, GAP)
BODY=[
 (0.00,(0.012, 0.000,44, 4, 0,-14,-4,0,-14,-14)),
 (0.25,(0.010, 0.006,38,12, 8,-12,-6,0,  6,  4)),
 (0.45,(0.014, 0.008,34,16,10,-10,-8,0, 12, 10)),
 (0.70,(0.018, 0.000,46, 2,-4,-16,-2,0,-18,-18)),
]
PITCH=lambda u: common.periodic_body(BODY,u)[2]
def EXTRA(u):
    ph=2*math.pi*u
    dirs=[186,190,192,193,194,195,196,197]
    return common.tail([a+3*math.sin(ph-0.6*i) for i,a in enumerate(dirs)],PITCH(u),[4*math.sin(ph-0.5*i)*(i+1)/8 for i in range(8)])
D=V*T
def fore(td,lo,z):
    zl=z-D*((lo-td)%1)
    return dict(td=td,lo=lo,z_td=z,stance=[(0,(35,0)),(0.6,(30,0)),(1,(65,0))],
      swing=[(0.35,(zl-0.01,0.016,120,0)),(0.7,(z-0.02,0.014,45,0))])
def hind(td,lo,z):
    zl=z-D*((lo-td)%1)
    return dict(td=td,lo=lo,z_td=z,stance=[(0,(12,4)),(0.7,(16,4)),(1,(50,10))],
      swing=[(0.3,(zl-0.03,0.02,120,140)),(0.6,(zl+0.02,0.016,50,40)),(0.88,(z+0.002,0.004,16,8))])
FEET={'fore.L':(0.02,fore(0.00,0.30,0.125)),'fore.R':(-0.02,fore(0.10,0.40,0.13)),
      'hind.L':(0.042,hind(0.45,0.80,0.10)),'hind.R':(-0.042,hind(0.46,0.81,0.098))}
