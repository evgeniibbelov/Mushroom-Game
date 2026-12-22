import sys
from PIL import Image, ImageDraw
n=int(sys.argv[1]); cols=int(sys.argv[2]); out=sys.argv[3]
ims=[Image.open(f'f{i:02d}.png') for i in range(n)]
w,h=ims[0].size; rows=(n+cols-1)//cols; S=Image.new('RGB',(w*cols,h*rows))
for k,im in enumerate(ims):
    d=ImageDraw.Draw(im); d.text((5,5),f'u={k/n:.2f}',fill='black'); S.paste(im,((k%cols)*w,(k//cols)*h))
S.save(out)
