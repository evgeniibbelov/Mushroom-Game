"""Joint landmarks of the seated red-squirrel scan, in source units (x across, y up from the ground, z forward)."""
TAIL = [(-0.30, 0.26), (-0.47, 0.50), (-0.50, 0.82), (-0.44, 1.12), (-0.36, 1.40), (-0.45, 1.58), (-0.62, 1.52), (-0.76, 1.36), (-0.84, 1.22)]
BONES = [  # name, parent, head, tail, connect
 ('root', None, (0,0,0), (0,0,-0.25), False),
 ('pelvis','root',(0,0.24,-0.12),(0,0.46,0.06),False),
 ('spine1','pelvis',(0,0.46,0.06),(0,0.70,0.22),True),
 ('spine2','spine1',(0,0.70,0.22),(0,0.90,0.36),True),
 ('lookbase','spine2',(0,0.90,0.36),(0,0.93,0.36),False),
 ('look','lookbase',(0,0.93,0.36),(0,0.96,0.36),True),
 ('neck','look',(0,0.90,0.38),(0,1.00,0.50),False),
 ('head','neck',(0,1.00,0.50),(0,0.92,0.92),True),
 ('jaw','head',(0,0.86,0.66),(0,0.80,0.86),False),
]
for s,sx in (('L',1),('R',-1)):
    BONES += [
     (f'ear.{s}','head',(sx*0.12,1.22,0.50),(sx*0.14,1.52,0.44),False),
     (f'thigh.{s}','pelvis',(sx*0.20,0.34,0.02),(sx*0.26,0.40,0.32),False),
     (f'shin.{s}',f'thigh.{s}',(sx*0.26,0.40,0.32),(sx*0.28,0.08,0.04),True),
     (f'foot.{s}',f'shin.{s}',(sx*0.28,0.08,0.04),(sx*0.30,0.03,0.40),True),
     (f'toe.{s}',f'foot.{s}',(sx*0.30,0.03,0.40),(sx*0.31,0.02,0.55),True),
     (f'scap.{s}','spine2',(sx*0.10,0.86,0.30),(sx*0.15,0.72,0.44),False),
     (f'arm.{s}',f'scap.{s}',(sx*0.15,0.72,0.44),(sx*0.17,0.50,0.48),True),
     (f'fore.{s}',f'arm.{s}',(sx*0.17,0.50,0.48),(sx*0.12,0.60,0.68),True),
     (f'hand.{s}',f'fore.{s}',(sx*0.12,0.60,0.68),(sx*0.09,0.64,0.80),True),
    ]
for i in range(len(TAIL)-1):
    BONES.append((f'tail{i}', 'pelvis' if i == 0 else f'tail{i-1}', (0,TAIL[i][1],TAIL[i][0]), (0,TAIL[i+1][1],TAIL[i+1][0]), i > 0))
