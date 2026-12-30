from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
import tempfile,io,zipfile,re
root=Path(__file__).resolve().parents[1];public=root/'public'
with tempfile.TemporaryDirectory() as d:
 path=Path(d)/'synthetic.cbz'
 with zipfile.ZipFile(path,'w',compression=zipfile.ZIP_DEFLATED) as z:
  for name,size in [('page10.png',(100,60)),('page2.png',(20,60)),('page1.png',(10,60))]:
   buf=io.BytesIO();Image.new('RGB',size,'white').save(buf,'PNG');z.writestr('book/'+name,buf.getvalue())
  z.writestr('ComicInfo.xml','<ComicInfo/>')
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage']);page=browser.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  html=re.sub(r'<script\b[^>]*>.*?</script>','',(public/'index.html').read_text(),flags=re.S|re.I);html=re.sub(r'<link\b[^>]*>','',html,flags=re.I);page.set_content(html)
  page.evaluate("""()=>{Object.defineProperty(window,'localStorage',{value:{getItem:()=>null,setItem(){}}});window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[],addEventListener(){},cancel(){},pause(){},resume(){}}});}""")
  for name in ['reader-buffer.js','pt-lexicon.js','comic-speech.js','comic-reader.js','cbz-reader.js','studio.js']:page.add_script_tag(content=(public/name).read_text())
  page.evaluate("NexoComic.read=async()=>({text:'Texto fictício.',count:1,candidates:1,uncertain:0})")
  page.locator('#tab-reader').click();page.locator('#comicpdf').set_input_files(str(path));page.wait_for_function('document.querySelector("#booktext img")?.naturalWidth===10');page.wait_for_function('document.querySelector("#comic-progress").value>=1');assert page.locator('#viewtotal').inner_text()=='de 3';page.locator('#viewnext').click();page.wait_for_function('document.querySelector("#booktext img")?.naturalWidth===20');page.locator('#comic-direction').select_option('reverse');page.wait_for_function('document.querySelector("#booktext img")?.naturalWidth===100');page.locator('#comic-scan').click();page.wait_for_function('document.querySelector("#comic-progress").value===3');assert not errors,errors;browser.close();print('PASS CBZ import, natural order, reverse order, 3-page queue and original images (OCR simulated)')
