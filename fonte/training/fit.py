from sklearn.cluster import MiniBatchKMeans
import numpy as np,json
from sklearn.metrics.pairwise import euclidean_distances
a=np.load('scan/glyphs.npz')
M=a['meta'];X=a['data']/255
Y=M[:,4]
train=(M[:,0].astype(int)%5!=2)&(M[:,5].astype(int)>=97)
chars='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ÉÃÓÀÍÇÕÚÊÁÂÔ!?'
def fit(mask):
 prot=[];cls=[]
 for letter in chars:
  k=X[mask&(Y==letter)]
  if len(k)<7:continue
  m=MiniBatchKMeans(n_clusters=min(9,max(1,len(k)//25)),random_state=7,n_init=2,batch_size=256).fit(k)
  prot.extend(m.cluster_centers_);cls.extend([letter]*len(m.cluster_centers_))
 D=euclidean_distances(X,np.array(prot),squared=True)/168
 z=np.array(cls)[D.argmin(1)];best=D.min(1)
 D[np.array(cls)[None,:]==z[:,None]]=100
 return prot,cls,z,best,D.min(1)-best
p,c,Z,d,q=fit(train)
k=(M[:,0].astype(int)%5==2)&(M[:,5].astype(int)>=97)&np.isin(Y,c)
print('Samples pseudo-labelled',len(X),k.sum(),(Z[k]==Y[k]).mean(),len(p))
p,c,Z,d,q=fit(M[:,5].astype(int)>=97)
out=[[int(i),t,int(u),int(v),str(a),str(b),round(float(r),4),round(float(s),4)] for (i,t,u,v,_,_),a,b,r,s in zip(M,Y,Z,d,q) if (a!=b and r<.050 and s>.012)]
print('suggestions',len(out),''.join(a[4]+a[5]+' ' for a in out[:50]))
json.dump(out,open('scan/suggest.json','w'))
json.dump([[letter,np.rint(v*255).astype(int).tolist()] for letter,v in zip(c,p)],open('public/glyphs14.json','w'),separators=(',',':'))
