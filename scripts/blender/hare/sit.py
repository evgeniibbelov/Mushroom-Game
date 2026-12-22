# Seated at rest: the scan's own pose, breathing.
T=2.4
BODY=[(i/8,(0.0004*math.sin(2*math.pi*2*i/8),0,0,0.7*math.sin(2*math.pi*2*i/8),0.5*math.sin(2*math.pi*2*i/8),-0.6*math.sin(2*math.pi*2*i/8),-0.6*math.sin(2*math.pi*2*i/8),0,0,0)) for i in range(8)]
STATIC={'hind.L':(0.083,0.0108,0.1224,5.9,3.4),'hind.R':(-0.083,0.0108,0.1224,5.9,3.4),'fore.L':(0.0432,0.0072,0.216,25,0),'fore.R':(-0.0432,0.0072,0.216,25,0)}
