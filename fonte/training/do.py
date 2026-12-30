import cv2 as cv,os,sys,concurrent.futures,json,subprocess,re,hashlib
from lxml import html
import numpy as np
cv.setNumThreads(1)
os.environ['OMP_THREAD_LIMIT']='1'
def load():
 p={i:[] for i in range(1,52)}
 for line in open('training/index'):
  i,r=line.strip().split(' ',1);i=int(i)
  blocks=json.load(open(f'scan/block/{i}.json'))
  for j,Q in enumerate(r.split('|'),1):
   for b in Q.split():
    nr=b.startswith('n');t=b.lstrip('n')
    box=blocks[int(t)] if ',' not in t else [round(float(x)*3056/672) for x in t.split(',')]
    p[i].append(dict(id=b,panel=j,n=int(nr),b=box))
 return p
def compute(item):
 i,rows=item;page=cv.imread(f'scan/img/{i}.jpg',0)
 for row in rows:
  x,y,r,d=row['b']
  L=22; x=max(L+2,x);y=max(L+2,y)
  tile=page[y-L:d+L,x-L:r+L];m=(tile<139).astype('uint8')
  n,l,B,C=cv.connectedComponentsWithStats(m,8)
  a,b,w,h,s=B.T
  large=',' in row['id'] and (d-y)>43 and (d-y)<82
  f=(w<130)&(h<=(48 if large else 35))&(s>=3)&(a>=L-7)&(b>=L-6)&(a+w<=r-x+L+6)&(b+h<=d-y+L+6)
  f[0]=False
  tile=tile.copy()
  tile[~f[l]]=255
  crop=tile[L-7:7+L+d-y,L-7:7+L+r-x];x-=7;y-=7
  crop=cv.resize(crop,None,fx=2,fy=2,interpolation=cv.INTER_CUBIC)
  crop=cv.copyMakeBorder(crop,20,20,20,20,cv.BORDER_CONSTANT,value=255)
  data=subprocess.run(['tesseract','stdin','stdout','--tessdata-dir','scan/tess','-l','por','--psm','6','-c','hocr_char_boxes=1','-c','tessedit_create_hocr=1'],input=cv.imencode('.png',crop)[1].tobytes(),stdout=subprocess.PIPE,stderr=subprocess.DEVNULL).stdout
  words=[]
  for node in html.fromstring(data,parser=html.HTMLParser(encoding='utf-8')).xpath('//*[@class="ocrx_word"]'):
   chars=[]
   for c in node.xpath('./*[@class="ocrx_cinfo"]'):
    a,b,u,v,conf=map(float,re.findall(r'[\d.]+',c.get('title'))[:5])
    chars.append([c.text_content().strip(),x+round((a-20)/2),y+round((b-20)/2),x+round((u-20)/2),y+round((v-20)/2),round(conf)])
   if chars:words.append(chars)
  row['w']=words
  row['text']=' '.join(''.join(x[0] for x in word) for word in words)
 json.dump(rows,open(f'scan/ocr/{i}.json','w'))
 return len(rows)
if __name__=='__main__':
 p=load();print(sum(len(x) for x in p.values()),sum(e['n'] for x in p.values() for e in x),flush=True)
 with concurrent.futures.ThreadPoolExecutor(7) as ex:print(list(ex.map(compute,p.items())))
