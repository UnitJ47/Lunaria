"""Fit on region proposals. Labels: 0 artwork, 1 balloon, 2 rectangular caption.
Inputs are numeric contour features, without pixels, words or source pages.
Reproduce with Python 3.12, numpy and scikit-learn 1.8.
"""
import json, numpy as np
from sklearn.ensemble import ExtraTreesClassifier
from sklearn.metrics import confusion_matrix
from pathlib import Path
root=Path(__file__).resolve().parent
a=np.array(json.loads((root/'regions14.json').read_text()))
a=np.vstack([a,np.array(json.loads((root/'small15.json').read_text()))])
X,y=a[:,2:],a[:,1].astype(int)
forest=ExtraTreesClassifier(n_estimators=48,max_depth=13,class_weight={0:1,1:3,2:4},min_samples_leaf=2,random_state=42)
test=a[:,0]%5==2
forest.fit(X[~test],y[~test])
print('held-out',sorted(set(a[test,0].astype(int).tolist())))
print('confusion',confusion_matrix(y[test],forest.predict(X[test])))
print('accuracy',forest.score(X[test],y[test]))
forest.fit(X,y)
def export(t,i=0):
 if t.feature[i]<0:
  return [round(float(v),5) for v in t.value[i][0]]
 return [int(t.feature[i]),round(float(t.threshold[i]),7),export(t,t.children_left[i]),export(t,t.children_right[i])]
trees=[export(m.tree_) for m in forest.estimators_]
(root/'../public/regions14.js').write_text('globalThis.HQForest='+json.dumps(trees,separators=(',',':'))+';\n')
