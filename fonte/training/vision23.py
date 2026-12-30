from pathlib import Path
import subprocess,json,random,colorsys
from PIL import Image,ImageFont,ImageDraw
import numpy as np
from sklearn.neural_network import MLPClassifier
from sklearn.tree import DecisionTreeClassifier
from sklearn.metrics import accuracy_score
from multiprocessing import Pool
root=Path(__file__).resolve().parents[1]
fonts={}
for line in sorted(subprocess.check_output(['fc-list',':lang=en','-f','%{family[0]}|%{file}\\n']).decode().splitlines()):
 name,p=line.split('|')
 if '/lyx/' not in p and 'Math' not in name and p.endswith(('.ttf','.otf')):fonts.setdefault(name,[]).append(p)
latin=[ps[i] for i in range(12) for name,ps in fonts.items() if i<len(ps)][:100]
assert len(set(latin))==100
cjk=sorted(map(str,Path('/usr/share/fonts/opentype/noto').glob('*CJK*.ttc')))
groups=['ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789','あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんアイウエオカキクケコサシスセソタチツテトナニヌネノ','你好世界我的是不了有在这中大人来上国个到说们为子和你地出道也时年得就那要下以生会自着去之过家学对可她里后小么心多天而能好都然没日月火水山海爱朋友游戏开始结束保存读取设置']
groups=list(map(lambda t:''.join(dict.fromkeys(t)),groups))
colors=[tuple(round(v*255) for v in colorsys.hsv_to_rgb(i/50,.72,.48 if i%2 else .98)) for i in range(50)]
def sample(job):
 g,k,rep,p=job;r=random.Random(g*100000+k*200+rep);out=[]
 for j in range(100):
  size=10+j;fg=colors[(j+7*k+rep)%50];bg=(255,255,255) if sum(fg)<390 else (12,12,12)
  f=ImageFont.truetype(p,size,index=2 if g==2 else 0,layout_engine=ImageFont.Layout.BASIC)
  t=''.join(r.choices(groups[g],k=6));l,u,x,y=f.getbbox(t)
  img=Image.new('RGB',(x-l+12,y-u+12),bg);ImageDraw.Draw(img).text((6-l,6-u),t,font=f,fill=fg)
  arr=np.array(img.convert('L'),dtype=np.int16)
  a=np.abs(arr-arr[0,0]);a=a>max(1,a.max()*.45)
  def runs(v):
   d=np.diff(np.pad(v.astype(np.int8),((0,0),(1,1))),axis=1);on=np.where(d==1)[1];off=np.where(d==-1)[1]
   return np.sort(off-on)
  def q(a):return [int(a[min(len(a)-1,int(z*len(a)))]) if len(a) else 0 for z in [.25,.5,.8,.95]]
  feat=q(runs(a))+q(runs(a.T))+q(runs(a.any(axis=1)[None,:]))
  ch=t[0];l,u,x,y=f.getbbox(ch)
  img=Image.new('RGB',(x-l+10,y-u+10),bg);ImageDraw.Draw(img).text((5-l,5-u),ch,font=f,fill=fg)
  b=np.array(img.convert('L'),dtype=np.float32);b=np.abs(b-b[0,0]);b/=max(b.max(),1)
  yy,xx=np.where(b>.25)
  if not len(xx):continue
  b=b[yy.min():yy.max()+1,xx.min():xx.max()+1];h,w=b.shape
  v=b[np.minimum(h-1,((np.arange(16)+.5)*h/16).astype(int))[:,None],np.minimum(w-1,((np.arange(16)+.5)*w/16).astype(int))]
  out.append((np.r_[v.flatten(),min(2,w/h)],ch,g,feat,int(y-u>=36),j,(j+7*k+rep)%50))
 return out
if __name__=='__main__':
 jobs=[(0,k,0,p) for k,p in enumerate(latin)]+[(g,k,r,p) for g in [1,2] for k,p in enumerate(cjk) for r in range(12)]
 with Pool(5) as pool: batches=pool.map(sample,jobs)
 for job,batch in zip(jobs,batches):
  if not batch:print('empty',job,flush=True)
 assert all(batches);rows=sum(batches,[])
 X,y,G,F,T,S,C=map(np.array,zip(*rows));print('render',len(X),len(set(S)),len(set(C)),flush=True)
 test=np.random.default_rng(23).permutation(len(X));test,train=test[:3000],test[3000:]
 model=MLPClassifier(hidden_layer_sizes=(96,),max_iter=75,random_state=23,batch_size=192).fit(X[train].astype('float32'),y[train])
 tree=DecisionTreeClassifier(max_depth=6,min_samples_leaf=60,random_state=23).fit(F[train],T[train])
 print('per font',min(map(len,batches)),flush=True)
 t=tree.tree_
 def export(i):
  if t.feature[i]<0:return round(t.value[i,0,1],5)
  return [int(t.feature[i]),float(t.threshold[i]),export(t.children_left[i]),export(t.children_right[i])]
 result={'glyphs':list(model.classes_),'weights':[np.round(a.astype(float),5).tolist() for a in model.coefs_],'bias':[np.round(a.astype(float),5).tolist() for a in model.intercepts_],'tree':export(0)}
 (root/'public/vision23.json').write_text(json.dumps(result,separators=(',',':'),ensure_ascii=False))
 report={'fonts':latin,'CJK':cjk,'colors':colors,'sizes':[10,109],'train':len(train),'test':len(test),'accuracy':{groups[g][:4]:model.score(X[test[G[test]==g]],y[test[G[test]==g]]) for g in range(3)},'scale':tree.score(F[test],T[test]),'classes':len(model.classes_)}
 (root/'training/results23.json').write_text(json.dumps(report,indent=2,ensure_ascii=False));print(report['accuracy'],report['scale'],report['classes'])

 script=root/'public/vision23.js'
 script.write_text(script.read_text().split('\nVision23.tree=')[0]+'\nVision23.tree='+json.dumps(result['tree'],separators=(',',':'))+';\n')
