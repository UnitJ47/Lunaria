from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from playwright.sync_api import sync_playwright
import io, time, mimetypes
root=Path(__file__).resolve().parents[1]; public=root/'public'
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',32)
def fixture():
 im=Image.new('RGB',(1000,1100),'white');d=ImageDraw.Draw(im)
 for x0,y0,x1,y1 in [(25,25,480,535),(520,25,975,535),(25,565,480,1075),(520,565,975,1075)]:d.rectangle((x0,y0,x1,y1), fill='#65758b',outline='black',width=5)
 for x,y,t in [(250,170,'OLÁ AMIGO'),(750,170,'BOM DIA'),(250,730,'ATÉ LOGO'),(750,730,'BOA NOITE')]:
  d.ellipse((x-205,y-78,x+205,y+78),fill='white',outline='black',width=4);d.text((x,y),t,font=font,fill='black',anchor='mm')
 d.text((250,400),'FORA DO BALÃO',font=font,fill='black',anchor='mm');buf=io.BytesIO();im.save(buf,'PNG');return buf.getvalue()
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage']);page=browser.new_page(viewport={'width':1440,'height':1000});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 import subprocess,csv,base64,re
 def native_ocr(encoded,lang,dense,psm=None):
  data=base64.b64decode(encoded);tsv=subprocess.check_output(['tesseract','stdin','stdout','-l',lang,'--psm',str(psm or (6 if dense else 11)),'-c','tessedit_create_tsv=1'],input=data,stderr=subprocess.DEVNULL).decode();groups={}
  for row in csv.DictReader(io.StringIO(tsv),delimiter='\t'):
   if row['level']!='5' or not row['text'].strip():continue
   k=tuple(row[v] for v in ['block_num','par_num','line_num']);x,y,w,h=(int(row[v]) for v in ['left','top','width','height']);g=groups.setdefault(k,{'words':[],'conf':[],'bbox':{'x0':x,'y0':y,'x1':x+w,'y1':y+h}});g['words'].append(row['text']);g['conf'].append(float(row['conf']));b=g['bbox'];b['x0']=min(b['x0'],x);b['y0']=min(b['y0'],y);b['x1']=max(b['x1'],x+w);b['y1']=max(b['y1'],y+h)
  return [{'text':' '.join(g['words']),'bbox':g['bbox'],'confidence':sum(g['conf'])/len(g['conf'])} for g in groups.values()]
 page.expose_function('nativeOcr',native_ocr);html=re.sub(r'<script\b[^>]*>.*?</script>','',(public/'index.html').read_text(),flags=re.S|re.I);html=re.sub(r'<link\b[^>]*>','',html,flags=re.I);page.set_content(html);page.add_style_tag(content=(public/'styles.css').read_text())
 page.evaluate("""()=>{Object.defineProperty(window,'localStorage',{value:{getItem:()=>null,setItem(){}}});window.NexoOCR={async read(blob,lang,notify,dense,raw,psm){const bytes=new Uint8Array(await blob.arrayBuffer());let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.slice(i,i+8192));return nativeOcr(btoa(s),lang,dense,psm||null)}};window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};window.spoken=[];Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[{name:'Microsoft Francisca Online (Natural)',lang:'pt-BR',localService:false}],addEventListener(){},cancel(){window.spoken=[]},speak(u){window.spoken.push(u)},pause(){},resume(){}}});}""")
 for script in ['reader-buffer.js','pt-lexicon.js','comic-speech.js','comic-reader.js','studio.js']:page.add_script_tag(content=(public/script).read_text())
 page.locator('#tab-reader').click();page.evaluate("document.querySelector('#comic-settings').open=true");page.locator('#comic-mode').select_option('rtl');page.locator('#comic-direction').select_option('reverse');page.locator('#comic-lang').select_option('por');data=fixture();start=time.monotonic();page.locator('#comicfiles').set_input_files([{'name':'001.png','mimeType':'image/png','buffer':data},{'name':'002.png','mimeType':'image/png','buffer':data}]);page.wait_for_function('document.querySelector("#booktext img")?.naturalWidth>0');assert 'arquivo: 2' in page.locator('#booktext img').get_attribute('alt');page.wait_for_function('document.querySelector("#comic-progress").value>=1');print('FIRST PAGE seconds (native OCR):',round(time.monotonic()-start,2),flush=True);page.wait_for_function('document.querySelector("#comic-progress").value>=2');print('2 pages seconds:',round(time.monotonic()-start,2),flush=True)
 page.locator('#readplay').click();page.wait_for_function('window.spoken.length>=1');spoken=page.evaluate('window.spoken.map(u=>u.text.toLocaleLowerCase("pt-BR"))');print('Speech:',spoken,flush=True);assert spoken[0]=='bom dia. olá amigo. boa noite. até logo.',spoken
 page.wait_for_function('window.spoken.length>=2');page.evaluate('()=>{const u=spoken.shift();u.onstart();u.onend()}');spoken=page.evaluate('window.spoken.map(u=>u.text.toLocaleLowerCase("pt-BR"))');assert spoken[0]=='bom dia. olá amigo. boa noite. até logo.',spoken;assert 'fora do balão' not in ' '.join(spoken);page.screenshot(path='/tmp/comic-preview.png');assert not errors,errors;print('PASS real native OCR, reverse pages, ordered speech and no outside text',flush=True)
 page.evaluate("()=>{NexoComic.read=async()=>({text:'Texto fictício.',count:1,candidates:1})}");tiny=io.BytesIO();Image.new('RGB',(20,20),'white').save(tiny,'PNG');page.locator('#comicfiles').set_input_files([{'name':f'{i:03}.png','mimeType':'image/png','buffer':tiny.getvalue()} for i in range(1,61)]);page.wait_for_function('document.querySelector("#comic-progress").max===60 && document.querySelector("#comic-progress").value>=1');page.locator('#comic-scan').click();page.wait_for_function('document.querySelector("#comic-progress").value===60');print('PASS 60-page simulated queue',flush=True)
 # PDF-mode integration: native adapter renders an original 60-page synthetic PDF.
 import pymupdf as fitz
 doc=fitz.open()
 for i in range(60):
  pg=doc.new_page(width=500,height=550);pg.insert_image(pg.rect,stream=data)
 pdf=doc.tobytes();render=doc[59].get_pixmap().tobytes('png');doc.close()
 page.evaluate('(image)=>{if(!crypto.randomUUID)crypto.randomUUID=()=>"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";window.requested=[];window.fetch=async url=>{const u=new URL(url,"http://nexo.test"),op=u.pathname.split("/").pop();if(op==="setup")return new Response(JSON.stringify({ok:true}));if(op==="upload"||op==="meta")return new Response(JSON.stringify({total:60}));if(op==="image"){requested.push(Number(u.searchParams.get("index")));return new Response(Uint8Array.from(image),{headers:{"Content-Type":"image/png"}})}throw Error(op)}}',list(render))
 page.locator('#readerfile').set_input_files({'name':'manga-teste.pdf','mimeType':'application/pdf','buffer':pdf});page.wait_for_function('document.querySelector("#bookname").textContent==="manga-teste.pdf" && document.querySelector("#booktext img")?.alt.includes("arquivo: 60")');page.wait_for_function('requested.includes(59) && requested.includes(58)');assert page.evaluate('requested[0]')==59;print('PASS reverse PDF mapping (60-page PDF, mocked HTTP and OCR)',flush=True);browser.close()
