# Sitting up, alarmed: the back straightens, the forelegs push the chest up, the head is held high (ears are the game's).
T=2.0
def k(b): return (0.002+0.001*math.sin(2*math.pi*3*b), 0, -5, -4, -3, 6+0.6*math.sin(2*math.pi*3*b), 6, 0, 4, 4)
BODY=[(i/8,k(i/8)) for i in range(8)]
STATIC={'hind.L':(0.083,0.0108,0.1224,5.9,3.4),'hind.R':(-0.083,0.0108,0.1224,5.9,3.4),'fore.L':(0.0432,0.0072,0.205,40,0),'fore.R':(-0.0432,0.0072,0.205,40,0)}
