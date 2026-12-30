import sys,tempfile,time,shutil
from pathlib import Path
sys.path.insert(0,'native');import documents as d,pymupdf as f
with tempfile.TemporaryDirectory() as t:
 p=Path(t);source=p/'original';doc=f.open()
 for i in range(2000):
  page=doc.new_page(width=400,height=250);page.insert_text((30,60),'The house is beautiful.',fontsize=14)
 doc.save(source);doc.close();start=time.monotonic();m=d.init(p,'pdf');
 while m['next']<m['total']:
  plan=d.plan(p,m,m['next']);m=d.apply(p,m,m['next'],{'values':{r['id']:'A casa é linda.' for r in plan['rows']},'ocr':[],'warnings':[]})
 d.finish(p,m)
 with f.open(p/'output.pdf') as doc: assert len(doc)==2000 and all('A casa é linda.' in page.get_text() for page in doc)
 print('2000/2000 pages translated with precomputed mapping, verified; %.2fs for document processing, warnings=%d'%(time.monotonic()-start,m['warnings']))
