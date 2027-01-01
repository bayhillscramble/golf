O=$1; mkdir -p $O; rm -f $O/*.png
node test.js | head -1 & for p in p q m t a; do (timeout 100 node shot.js $O $p 2>&1 | sed "s/^/$p: /" | head -40) & done; wait
cd $O; python3 -c "
from PIL import Image;import glob
f=sorted(glob.glob('*.png'))
for k in range(0,len(f),5):
  im=[Image.open(x) for x in f[k:k+5]];W=Image.new('RGB',(sum(i.width+12 for i in im),max(i.height for i in im)),'blue');x=0
  for i in im: W.paste(i,(x,0));x+=i.width+12
  W.save(f'../v{k//5}.png');print(f[k:k+5])"
