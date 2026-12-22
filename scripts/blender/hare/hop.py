# Slow foraging gait of a hare: the forefeet are put forward one after the other, then both hind feet are swung up together,
# landing just behind the forefeet while the rump rises and falls.
V=0.5; T=0.5
BODY=[ # u: dy, dz, pitch, s1, s2, neck, head, tail, scapL, scapR
 (0.00,(0.030, 0.000,10, 6, 3,-3,-8, 0, -4,  4)),
 (0.15,(0.032, 0.005,10, 6, 3,-3,-8, 0,  6, -6)),
 (0.32,(0.030, 0.010,11, 6, 3,-3,-8, 0,  2,  6)),
 (0.50,(0.040, 0.000,17, 8, 4,-6,-10, 6,  0,  0)),
 (0.62,(0.050,-0.005,22,10, 5,-8,-11,10, -2,  2)),
 (0.75,(0.036,-0.005,15, 8, 4,-5,-9, 4, -4,  4)),
 (0.88,(0.030,-0.002,11, 6, 3,-3,-8, 0, -6,  6)),
]
D=V*T
def fore(td,lo,z):
    zl=z-D*((lo-td)%1)
    return dict(td=td,lo=lo,z_td=z,stance=[(0,(30,0)),(0.7,(28,0)),(1,(55,0))],
      swing=[(0.35,(zl+0.07,0.04,95,0)),(0.7,(z-0.05,0.04,50,0))])
def hind(td,lo,z):
    zl=z-D*((lo-td)%1)
    return dict(td=td,lo=lo,z_td=z,stance=[(0,(7,3)),(0.75,(9,3)),(1,(30,10))],
      swing=[(0.3,(zl+0.05,0.04,32,20)),(0.65,(z-0.06,0.04,16,8))])
FEET={'fore.L':(0.045,fore(0.18,0.98,0.27)),'fore.R':(-0.045,fore(0.30,0.10,0.255)),
      'hind.L':(0.08,hind(0.74,0.44,0.16)),'hind.R':(-0.08,hind(0.75,0.45,0.15))}
