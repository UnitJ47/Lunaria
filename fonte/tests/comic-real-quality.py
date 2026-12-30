"""Real-file OCR regression: counts only, no distributed transcripts."""
import base64,csv,io,json,subprocess,sys,time,os
from pathlib import Path
import fitz
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]; public=root/'public'
os.environ['OMP_THREAD_LIMIT']='1'
def native_ocr(encoded,lang,dense,psm=None):
 tsv=subprocess.check_output(['tesseract','stdin','stdout','-l',lang,'--psm',str(psm) if psm else ('6' if dense else '11'),'tsv'],input=base64.b64decode(encoded),stderr=subprocess.DEVNULL,timeout=30).decode();groups={}
 for row in csv.DictReader(io.StringIO(tsv),delimiter='\t'):
  if row['level']!='5' or not row['text'].strip():continue
  k=tuple(row[v] for v in ['block_num','par_num','line_num']);x,y,w,h=(int(row[v]) for v in ['left','top','width','height']);g=groups.setdefault(k,{'words':[],'conf':[],'bbox':{'x0':x,'y0':y,'x1':x+w,'y1':y+h}});g['words'].append(row['text']);g['conf'].append(float(row['conf']));b=g['bbox'];b['x0']=min(b['x0'],x);b['y0']=min(b['y0'],y);b['x1']=max(b['x1'],x+w);b['y1']=max(b['y1'],y+h)
 return [{'text':' '.join(g['words']),'bbox':g['bbox'],'confidence':sum(g['conf'])/len(g['conf'])} for g in groups.values()]
with fitz.open(sys.argv[1]) as doc, sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage']);page=browser.new_page();page.expose_function('nativeOcr',native_ocr);page.set_content('<html></html>')
 for script in ['pt-lexicon.js','comic-speech.js','comic-reader.js']:page.add_script_tag(content=(public/script).read_text())
 indices=[int(x)-1 for x in sys.argv[2:]] or list(range(len(doc)))
 for i in indices:
  p=doc[i];scale=min(3,2400/max(p.rect.width,p.rect.height));pix=p.get_pixmap(matrix=fitz.Matrix(scale,scale),alpha=False);img=base64.b64encode(pix.tobytes('png')).decode();t=time.monotonic()
  r=page.evaluate('''async(encoded)=>{const image=new Blob([Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))],{type:'image/png'});const ocr=async(blob,lang,notify,vertical,dense,psm)=>{const bytes=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.slice(i,i+8192));return nativeOcr(btoa(s),lang,dense,psm||null)};const r=await NexoComic.read(image,{rtl:false,lang:'por',fallback:false},ocr);const clean=NexoComicSpeech.cleanPage(r.text);return {candidates:r.candidates,recognized:r.count,spoken:clean.text?clean.text.split('\\n\\n').length:0,discarded:clean.discarded,repaired:clean.repaired,skipped:clean.skipped}}''',img)
  print(json.dumps({'page':i+1,'seconds':round(time.monotonic()-t,2),**r}),flush=True)
 browser.close()
