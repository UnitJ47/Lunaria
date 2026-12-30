"""Neural predictor of relative F0 and intensity in ten consecutive regions.
Use train, validation and test splits from google/fleurs (pt_br). No TTS
speaker training or voice matching. Call after measure17.py, from this tree.
"""
from pathlib import Path
import numpy as np,json,subprocess,sys,hashlib
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler
import warnings
from sklearn.exceptions import ConvergenceWarning
warnings.filterwarnings('ignore',category=ConvergenceWarning)
root=Path(__file__).resolve().parents[1]
folder=Path(sys.argv[1])
def load(split,seen):
 rows=[json.loads(l) for l in (folder/(split+'.rows')).read_text().splitlines()]
 rows=[r for r in rows if r[1].casefold() not in seen]
 seen.update(x[1].casefold() for x in rows)
 print(split,len(rows),len(set(x[1] for x in rows)),round(sum(r[2] for r in rows)/3600,3),'hours')
 inp=''.join(json.dumps(x[1])+'\n' for x in rows)
 raw=subprocess.check_output(['node',str(root/'public/tts/features17.mjs')],input=inp,text=True)
 X=np.asarray([json.loads(s) for s in raw.splitlines()]).reshape(-1,22)
 y=np.asarray([r[3] for r in rows],dtype=float)
 y-=np.nanmean(y,axis=1,keepdims=True)
 y=y.reshape(-1,2)
 good=np.isfinite(y).all(1)
 return X[good],y[good],len(rows)
seen=set()
x,y,n=load('train',seen)
v,t,m=load('validation',seen)
xx,yy,l=load('test',seen)
scale=StandardScaler().fit(x)
scaleY=StandardScaler().fit(y)
X=np.clip(scale.transform(x),-3,3)
Y=scaleY.transform(y)
valid=np.clip(scale.transform(v),-3,3)
best=None
for h in [(16,8),(24,12),(32,16),(24,)]:
 for seed in [117,721]:
  reg=MLPRegressor(hidden_layer_sizes=h,activation='tanh',random_state=seed,learning_rate_init=.004,batch_size=192,early_stopping=True,validation_fraction=.11,max_iter=115,n_iter_no_change=11,alpha=.75)
  reg.fit(X,Y)
  loss=np.mean((reg.predict(valid)-scaleY.transform(t))**2)
  print(h,seed,reg.n_iter_,round(loss,5),flush=True)
  if best is None or loss<best[0]:best=loss,reg
reg=best[1]
pred=scaleY.inverse_transform(reg.predict(np.clip(scale.transform(xx),-3,3)))
rmse0=np.sqrt(np.mean(yy**2,axis=0))
rmse=np.sqrt(np.mean((yy-pred)**2,axis=0))
print('test flat vs network RMSE (relative semitones, dB)',rmse0,rmse,'corr',[round(float(np.corrcoef(yy[:,k],pred[:,k])[0,1]),3) for k in range(2)])
assert (rmse<rmse0).all()
serialize=lambda arr:np.round(arr,7).tolist()
params=dict(dataset='google/fleurs pt_br CC BY 4.0',splits=[n,m,l],flat=serialize(rmse0),predicted=serialize(rmse),mu=serialize(scale.mean_),sd=serialize(scale.scale_),mean=serialize(scaleY.mean_),std=serialize(scaleY.scale_),layers=[dict(w=serialize(w.T),b=serialize(b)) for w,b in zip(reg.coefs_,reg.intercepts_)])
(root/'public/tts/intonation17.mjs').write_text('// Relative prosody only. Attribution in licenses/ORIGENS.txt\nexport default '+json.dumps(params,separators=(',',':'))+';\n')
