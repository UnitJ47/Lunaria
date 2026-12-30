"""python train31.py livro.pdf raw31.json modelo31.js
Rótulos fracos, usando o MuPDF como referência independente da saída do PDF.js.
Requer pymupdf, scikit-learn. O JSON de páginas é temporário e privado.
"""
import sys, re, json, unicodedata
from pathlib import Path
import fitz
from sklearn.tree import DecisionTreeClassifier
from sklearn.metrics import confusion_matrix
public=Path(__file__).resolve().parents[1]/'public'
dictionary=(public/'pt-lexicon.js').read_text(encoding='utf8').split('const words=',1)[1].split(';const api=',1)[0]
lex=set(json.loads(dictionary).splitlines())
def features(c,t):
    return [int(c in "AEIOÉÓÀÁ"),ord(c), min(15,len(t)),ord(t[0]), int(t in ("o","a","é","e","que","de","do","da","os","as","um","uma","ou","ao","se","não","em","na","no","eu","ele","ela")),int(t in lex),int((c+t).lower() in lex),ord(t[1]) if len(t)>1 else 0,ord(t[2]) if len(t)>2 else 0]
def linear(s):
    words=re.split(r'\s+',unicodedata.normalize('NFC',s).strip())
    gaps=set()
    n=0
    for w in words:
        n+=len(w)
        gaps.add(n)
    return ''.join(words),gaps
def learn(src,raw,dest):
    train,test=[],[]
    rx=re.compile(r'(?<![\w.])([A-ZÀ-ÖØ-Þ]) ([a-zà-öø-ÿ]+)(?!\w)')
    pages=json.loads(Path(raw).read_text(encoding='utf8'))
    with fitz.open(src) as doc:
        count=len(doc)
        assert count==len(pages)
        for i,page in enumerate(doc):
            split=test if (i+1)%5==0 else train
            ref,spaces=linear(page.get_text(flags=fitz.TEXT_INHIBIT_SPACES|fitz.TEXT_PRESERVE_WHITESPACE))
            s=unicodedata.normalize('NFC',pages[i])
            out,gaps=linear(s)
            for m in rx.finditer(s):
                c,t=m.groups()
                gap=len(''.join(s[:m.start()].split()))+1
                if gap not in gaps:continue
                a=max(0,gap-12)
                key=out[a:gap+len(t)+10]
                loc=ref.find(key)
                if loc<0 or ref.find(key,loc+1)>=0:continue
                label=int(loc+gap-a not in spaces)
                split.append((features(c,t),label))
    x,y=zip(*train)
    model=DecisionTreeClassifier(max_depth=9,min_samples_leaf=8,random_state=31).fit(x,y)
    tree=model.tree_
    def export(i):
        if tree.children_left[i]<0:
            return round(float(tree.value[i][0][1]/sum(tree.value[i][0])),5)
        return [int(tree.feature[i]),float(tree.threshold[i]),export(tree.children_left[i]),export(tree.children_right[i])]
    a,b=zip(*test)
    pred=(model.predict_proba(a)[:,1]>=.95)
    tn,fp,fn,tp=map(int,confusion_matrix(b,pred).ravel())
    report=dict(pages=count,pagesTest=count//5,train=len(y),test=len(b),tp=tp,tn=tn,fp=fp,fn=fn)
    print(report,flush=True)
    Path(dest).write_text('globalThis.LunaModelo31='+json.dumps(dict(tree=export(0),score=report),separators=(',',':'))+';\n',encoding='utf-8')
if __name__=='__main__':learn(*sys.argv[1:])
