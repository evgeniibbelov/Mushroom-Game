# Feeding: the body tips forward over the forelegs and the muzzle works at the grass.
T=1.2
def k(b):
    nib=math.sin(2*math.pi*4*b)
    return (0.016, 0.015, 18, 14, 12, 36+2.5*nib, -6+3*nib, 0, 6, 6)
BODY=[(i/16,k(i/16)) for i in range(16)]
STATIC={'hind.L':(0.083,0.0108,0.1224,5.9,3.4),'hind.R':(-0.083,0.0108,0.1224,5.9,3.4),'fore.L':(0.045,0.0072,0.26,32,0),'fore.R':(-0.045,0.0072,0.25,32,0)}
