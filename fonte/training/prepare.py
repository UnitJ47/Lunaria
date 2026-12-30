import cv2 as cv, numpy as np, subprocess,json,concurrent.futures
cv.setNumThreads(1)
def page(i):
 im=cv.imread(f'scan/img/{i}.jpg');h,w=im.shape[:2]
 r=min(2.5,2800/max(w,h))
 data=cv.cvtColor(cv.resize(im,(round(w*r),round(h*r))),cv.COLOR_BGR2RGBA)
 boxes=json.loads(subprocess.check_output(['node','training/features.cjs',str(round(w*r)),str(round(h*r))],input=data.tobytes()))
 rows=json.load(open(f'scan/ocr/{i}.json'));out=[]
 for x,y,r,b,f in boxes:
  label=0
  for row in rows:
   l,t,X,Y=np.array(row['b'])/[w,h,w,h]
   area=(X-l)*(Y-t)
   inter=max(0,min(X,r)-max(l,x))*max(0,min(Y,b)-max(t,y))
   if inter>=.72*area and inter>=.07*(r-x)*(b-y):label=row['n']+1;break
  out.append([i,label]+[round(k,6) for k in f])
 return out
with concurrent.futures.ThreadPoolExecutor(3) as ex:
 a=sum(ex.map(page,range(1,52)),[]);print(len(a))
 json.dump(a,open('tests/regions14.json','w'),separators=(',',':'))
