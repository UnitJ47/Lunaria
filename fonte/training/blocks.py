import cv2 as cv,numpy as np,concurrent.futures,json
cv.setNumThreads(1)
def calc(i):
 im=cv.imread(f'scan/img/{i}.jpg');h,w=im.shape[:2];g=cv.cvtColor(im,cv.COLOR_BGR2GRAY)
 n,L,B,C=cv.connectedComponentsWithStats((g<153).astype('uint8'),8)
 x,y,a,b,s=B.T
 k=np.where((a>=3)&(b>=12)&(a<=104)&(b<=32)&(s>35)&(s<a*b*.85))[0]
 mean=cv.blur(g,(28,29))
 k=k[mean[C[k,1].astype(int),C[k,0].astype(int)]>155]
 mask=np.zeros_like(g)
 for j in k:
  x,y,a,b,s=B[j];mask[y:y+b,x:x+a]=1
 n,_,D,_=cv.connectedComponentsWithStats(cv.dilate(mask,np.ones((12,27),'uint8')),8)
 out=[]
 for x,y,a,b,s in D[1:]:
  if a<58 or s<1550 or a>1280 or b>650:continue
  out.append([int(x+5),int(y-3),int(x+a+4),int(y+b-1)])
 out.sort(key=lambda e:(e[1]//110,e[0]))
 json.dump(out,open(f'scan/block/{i}.json','w'))
 scl=h/672;vis=cv.resize(im,(round(w/scl),672),interpolation=cv.INTER_AREA)
 for j,box in enumerate(out):
  x,y,x1,y1=np.rint(np.array(box)/scl).astype(int);c=(47,255,32)
  cv.rectangle(vis,(x,y),(x1,y1),c,1)
  p=(x-4,max(10,y+6))
  cv.putText(vis,str(j),p,0,.37,(0,0,0),3,cv.LINE_AA);cv.putText(vis,str(j),p,0,.37,c,1,cv.LINE_AA)
 cv.imwrite(f'scan/groups/{i}.jpg',vis,[cv.IMWRITE_JPEG_QUALITY,88])
 return len(out)
if __name__=='__main__':
 with concurrent.futures.ThreadPoolExecutor(4) as ex:print(list(ex.map(calc,range(1,52))))
