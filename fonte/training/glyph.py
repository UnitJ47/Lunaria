import cv2 as cv,numpy as np,json
cv.setNumThreads(1)
data=[];meta=[]
for i in range(5,49):
 g=cv.imread(f'scan/img/{i}.jpg',0)
 for r in json.load(open(f'scan/ocr/{i}.json')):
  for wi,word in enumerate(r['w']):
   for ci,(t,x,y,r1,b,c) in enumerate(word):
    w=r1-x;h=b-y
    if h<10 or h>35 or w<2 or w>40:continue
    thumb=cv.resize(255-g[y:b,x:r1],(12,14),interpolation=cv.INTER_AREA)
    data.append(thumb.flatten());meta.append([i,r['id'],wi,ci,t.upper(),c])
np.savez_compressed('scan/glyphs.npz',data=np.array(data),meta=meta)
