from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from playwright.sync_api import sync_playwright
import io, subprocess, tempfile, time, os, base64
import pymupdf as f
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',32)
def fixture(open_balloon=False):
 im=Image.new('RGB',(1000,1100),'white');d=ImageDraw.Draw(im)
 if open_balloon:
  d.text((500,300),'TEXTO DE RECUPERAÇÃO',font=font,fill='black',anchor='mm')
  d.text((500,35),'EDITORA EXEMPLO',font=font,fill='black',anchor='mm')
  d.text((500,1055),'COPYRIGHT 2024',font=font,fill='black',anchor='mm')
  d.text((930,1055),'12',font=font,fill='black',anchor='mm')
 else:
  for x0,y0,x1,y1 in [(25,25,480,535),(520,25,975,535),(25,565,480,1075),(520,565,975,1075)]:d.rectangle((x0,y0,x1,y1), fill='#65758b',outline='black',width=5)
  for x,y,t in [(250,170,'OLÁ AMIGO'),(750,170,'BOM DIA'),(250,730,'ATÉ LOGO'),(750,730,'BOA NOITE')]:
   d.ellipse((x-205,y-78,x+205,y+78),fill='white',outline='black',width=4);
   if t=='BOM DIA':
    d.text((x,y-20),'B O M',font=font,fill='black',anchor='mm');d.text((x,y+20),'D I A',font=font,fill='black',anchor='mm')
   else:d.text((x,y),t,font=font,fill='black',anchor='mm')
  d.text((250,400),'FORA DO BALÃO',font=font,fill='black',anchor='mm')
 buf=io.BytesIO();im.save(buf,'PNG');return buf.getvalue()
with tempfile.TemporaryDirectory() as tmp:
 d=Path(tmp);doc=f.open()
 for data in [fixture(),fixture(True)]:
  pg=doc.new_page(width=500,height=550);pg.insert_image(pg.rect,stream=data)
 pdf=doc.tobytes();doc.close();(d/'original').write_bytes(pdf)
 root=Path(__file__).resolve().parents[1];public=root/'public'
 import re,csv,json
 adapter=root/'native/documents.py'
 meta=json.loads(subprocess.check_output(['python',str(adapter),'init',str(d),'pdf']))
 def native_image(index):
  subprocess.check_call(['python',str(adapter),'image',str(d),str(index)],stdout=subprocess.DEVNULL)
  return base64.b64encode((d/f'page-{index}.png').read_bytes()).decode()
 def native_ocr(encoded,lang,dense,psm=None):
  tsv=subprocess.check_output(['tesseract','stdin','stdout','-l',lang,'--psm',str(psm) if psm else ('5' if lang=='jpn_vert' else '6' if dense else '11'),'tsv'],input=base64.b64decode(encoded),stderr=subprocess.DEVNULL).decode();groups={}
  for row in csv.DictReader(io.StringIO(tsv),delimiter='\t'):
   if row['level']!='5' or not row['text'].strip():continue
   k=tuple(row[v] for v in ['block_num','par_num','line_num']);x,y,w,h=(int(row[v]) for v in ['left','top','width','height']);g=groups.setdefault(k,{'words':[],'conf':[],'bbox':{'x0':x,'y0':y,'x1':x+w,'y1':y+h}});g['words'].append(row['text']);g['conf'].append(float(row['conf']));b=g['bbox'];b['x0']=min(b['x0'],x);b['y0']=min(b['y0'],y);b['x1']=max(b['x1'],x+w);b['y1']=max(b['y1'],y+h)
  return [{'text':' '.join(g['words']),'bbox':g['bbox'],'confidence':sum(g['conf'])/len(g['conf'])} for g in groups.values()]
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage']);page=browser.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.expose_function('nativeOcr',native_ocr);page.expose_function('nativeImage',native_image)
  html=re.sub(r'<script\b[^>]*>.*?</script>','',(public/'index.html').read_text(),flags=re.S|re.I);html=re.sub(r'<link\b[^>]*>','',html,flags=re.I);page.set_content(html);page.add_style_tag(content=(public/'styles.css').read_text())
  page.evaluate("""(meta)=>{Object.defineProperty(window,'localStorage',{value:{getItem:()=>null,setItem(){}}});if(!crypto.randomUUID)crypto.randomUUID=()=> 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';window.NexoOCR={async read(blob,lang,notify,dense,raw,psm){const bytes=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.slice(i,i+8192));return nativeOcr(btoa(s),lang,dense,psm||null)}};window.fetch=async(url,opts)=>{const u=new URL(url,'http://nexo.test'),op=u.pathname.split('/').pop();if(op==='setup'||op==='delete')return new Response(JSON.stringify({ok:true}));if(op==='upload'){window.uploadedSize=opts.body.size;return new Response(JSON.stringify(meta));}if(op==='meta')return new Response(JSON.stringify(meta));if(op==='image')return new Response(Uint8Array.from(atob(await nativeImage(Number(u.searchParams.get('index')))),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/png'}});throw Error(op)};window.spoken=[];window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{name:'Microsoft Francisca Online (Natural)',lang:'pt-BR',localService:false}],addEventListener(){},cancel(){window.spoken=[]},speak(u){window.spoken.push(u)},pause(){},resume(){}}});}""",meta)
  for script in ['reader-buffer.js','pt-lexicon.js','comic-speech.js','comic-reader.js','studio.js']:page.add_script_tag(content=(public/script).read_text())
  page.locator('#tab-reader').click();page.locator('#comic-mode').select_option('rtl');page.locator('#comic-lang').select_option('por')
  t=time.monotonic();res=page.evaluate("""encoded=>{const dt=new DataTransfer();const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));dt.items.add(new File([bytes],'HQ-teste.pdf',{type:'application/pdf'}));const el=document.querySelector('#booktext');const over=new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:dt});el.dispatchEvent(over);const ok=over.defaultPrevented&&document.querySelector('#reader-drop').classList.contains('over');el.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));return ok;}""",base64.b64encode(pdf).decode());assert res
  page.wait_for_function('document.querySelector("#booktext img")?.naturalWidth>0');page.wait_for_function('document.querySelector("#comic-progress").value>=1');assert page.evaluate('uploadedSize')==len(pdf);print('FIRST PAGE',round(time.monotonic()-t,2),page.locator('#reader-status').inner_text(),flush=True)
  page.locator('#readplay').click();page.wait_for_function('window.spoken.length>=1');spoken=page.evaluate('spoken.map(u=>u.text)');print('SPEECH',spoken,flush=True);assert spoken[0]=='bom dia. olá amigo. boa noite. até logo.',spoken
  page.wait_for_function('document.querySelector("#comic-progress").value===2');page.locator('#viewnext').click();page.wait_for_function('document.querySelector("#page-view-note").textContent.includes("página silenciosa")');assert page.locator('#comic-fallback').count()==0;assert not page.evaluate('spoken.some(u=>/recuperação|editora|copyright/i.test(u.text))');print('STRICT: no narration of page furniture',flush=True)
  assert not errors,errors;browser.close();print('PASS real PDF raster, native OCR, isolated browser drag/drop, RTL, strict region filter, simulated voice and HTTP bridge',flush=True)
