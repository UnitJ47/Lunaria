"""python training/letters15.py <original.pdf>. Use aligned, consecutive characters only."""
import hashlib,json,sys
from pathlib import Path
from difflib import SequenceMatcher
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from sklearn.cluster import KMeans
from sklearn.metrics.pairwise import euclidean_distances
import cv2 as cv,numpy as np,pymupdf
cv.setNumThreads(1)
public=Path(__file__).resolve().parent.parent/'public'
src=Path(sys.argv[1])
digest=hashlib.sha256(src.read_bytes()).digest()
data=(public/'atlas15.bin').read_bytes()
width,height,pages=json.loads(AESGCM(digest).decrypt(data[:12],data[12:],None))
doc=pymupdf.open(src)
A=[];T=[];I=[]
for i,rows in enumerate(pages,1):
 if not rows:continue
 pg=doc[i-1]
 buf=doc.extract_image(pg.get_images()[0][0])['image']
 g=cv.imdecode(np.frombuffer(buf,np.uint8),0)
 assert g.shape==(height,width)
 for row in rows:
  boxes=[c for word in row['w'] for c in word if len(c[0])==1 and c[0].isalpha()]
  raw=''.join(c[0].upper() for c in boxes)
  text=''.join(c for c in row['s'].upper() if c.isalpha())
  for a,b,n in SequenceMatcher(None,raw,text,autojunk=False).get_matching_blocks():
   if n<3:continue
   for ch,x,y,r,v,q,*_ in boxes[a:a+n]:
    if q<75 or v-y<4 or v-y>12 or r-x<2 or r-x>13 or r-x>2*(v-y): continue
    pix=cv.resize(g[y:v,x:r],(12,14),interpolation=cv.INTER_CUBIC)
    A.append((255-pix).ravel()/255);T.append(ch.upper());I.append(i)
A=np.array(A);Y=np.array(T);I=np.array(I)
def train(mask):
 out=[]
 for label in sorted(set(Y)):
  letters=A[(Y==label)&mask]
  if len(letters)<7:continue
  clusters=KMeans(n_clusters=min(6,max(1,len(letters)//18)),random_state=42,n_init=3).fit(letters)
  for patch in clusters.cluster_centers_:out.append([str(label),np.rint(patch*255).astype(int).tolist()])
 return out
mask=I%5!=2;tmp=train(mask)
def score(model):
 labels,vec=zip(*model)
 ok=(~mask)&np.isin(Y,[a for a,_ in tmp])
 d=euclidean_distances(A[ok],np.array(vec)/255,squared=True)/168
 fitted=np.array(labels)[d.argmin(1)];print('aligned test',len(fitted),'agreement',np.mean(fitted==Y[ok]))
old=json.loads((public/'glyphs14.json').read_text())
score(old);score(old+tmp)
out=train(np.ones_like(mask))
print('Aligned symbols',len(A),'new prototypes',len(out),'alphabet',sorted(set(t[0] for t in out)))
(public/'small15.json').write_text(json.dumps(out,separators=(',',':')))
