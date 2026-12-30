"""Measure structural processing only, with precomputed translations."""
import sys,tempfile,time
from pathlib import Path
sys.path.insert(0,'native');import documents as d,pymupdf as f
with tempfile.TemporaryDirectory() as t:
 p=Path(t);source=p/'original';doc=f.open()
 for i in range(2000):
  page=doc.new_page(width=400,height=250);page.insert_text((30,60),'The house is beautiful.',fontsize=14)
 doc.save(source);doc.close();start=time.monotonic();m=d.init(p,'pdf');windows=0
 while m['next']<m['total']:
  offset=m['next'];plans=d.plan_window(p,m,offset)['plans'];blocks=[{'start':q['start'],'values':{r['id']:'A casa é linda.' for r in q['rows']},'ocr':[],'warnings':[]} for q in plans];m=d.apply_window(p,m,offset,{'blocks':blocks});windows+=1
 d.finish(p,m)
 with f.open(p/'output.pdf') as doc: assert len(doc)==2000 and all('A casa é linda.' in page.get_text() for page in doc)
 print('2000/2000 pages reconstructed and verified; %.2fs; %d windows; precomputed translation only'%(time.monotonic()-start,windows))
