from pathlib import Path
import re, os, zipfile
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]/'public'
html=re.sub(r'<script\b[^>]*>.*?</script>','',(root/'index.html').read_text(),flags=re.S|re.I)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 page=browser.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(re.sub(r'<link\b[^>]*>','',html,flags=re.I))
 page.add_style_tag(content=(root/'styles.css').read_text())
 page.evaluate('if (!crypto.randomUUID) crypto.randomUUID=()=>String(Math.random())')
 page.add_script_tag(content=(root/'turbo.js').read_text())
 page.add_script_tag(content='''
 window.peak=0;window.activeTranslations=0;window.maxSaved=0;const records=new Map();
 const NexoDB={jobs:async()=>[],put:async j=>{records.set(j.id,j);maxSaved=Math.max(maxSaved,records.size);return true},clear:async ids=>ids.forEach(id=>records.delete(id))};
 const NexoStudio={supports:n=>/\\.pdf$/i.test(n)},NexoFormats={supports:n=>/\\.(txt|json)$/i.test(n),ext:n=>n.split('.').pop()},GuardatextoImageCore={isSupportedImage:f=>false};
 const TranslatorEngine={capacity:4,cores:8,translate:async (texts,lang,tell)=>{activeTranslations++;peak=Math.max(peak,activeTranslations);await new Promise(r=>setTimeout(r,24));const result=new Map(texts.map(x=>[x,'Traduzido '+x]));tell(texts.length,texts.length,'Traduzindo');activeTranslations--;return result}};
 const NativeWorker=window.Worker;window.Worker=class{constructor(url){if(url==='/zip-worker.js')return new NativeWorker(URL.createObjectURL(new Blob([window.zipSource],{type:'text/javascript'})));}postMessage(d){if(d.op==='release')return;setTimeout(()=>{let result;if(d.op==='open')result={texts:[d.file.name],fragments:1};else result={blob:new Blob(['Traduzido '+d.translations[0][0]])};this.onmessage({data:{result}})},2)}terminate(){}};
 ''')
 page.evaluate('(s)=>window.zipSource=s',(root/'zip-worker.js').read_text())
 page.add_script_tag(content=(root/'app.js').read_text())
 page.wait_for_function('!document.getElementById("add").disabled')
 files=[{'name':f'Arquivo-{i:03}.{"json" if i%2 else "txt"}','mimeType':'text/plain','buffer':b'hello world'} for i in range(1,502)]
 page.locator('#files').set_input_files(files)
 page.wait_for_function('document.querySelector("#count").textContent === "501 arquivos"')
 assert 'Arquivo-501' not in page.locator('#notice').text_content()
 assert page.locator('#add').is_enabled()
 page.wait_for_timeout(200)
 assert page.evaluate('peak')==0
 page.locator('#start-batch').click()
 page.wait_for_function('document.querySelector("#finished").textContent === "501"',timeout=30000)
 assert page.locator('#overall').text_content()=='100%';assert page.evaluate('peak')==4;assert page.evaluate('maxSaved')==501
 def search(text):
  page.eval_on_selector('#queue-search',"(input,term)=>{input.value=term;input.dispatchEvent(new Event('input',{bubbles:true}))}",text)
 search('Arquivo-050');page.wait_for_function('document.querySelector("#queue-visible").textContent.startsWith("1 de ")');assert page.locator('#jobs .job:visible').count()==1
 search('zzzz');page.locator('#queue-no-match').wait_for();search('');page.wait_for_function('document.querySelector("#queue-visible").textContent.startsWith("501 de ")')
 with page.expect_download() as d:page.locator('#zip').click()
 with zipfile.ZipFile(d.value.path()) as z:assert len(z.namelist())==501;assert z.testzip() is None;assert z.read('Arquivo-050.txt')==b'Traduzido Arquivo-050.txt'
 if os.environ.get('NEXO_PREVIEW'):
  page.evaluate('window.scrollTo(0,0)');page.screenshot(path=os.environ['NEXO_PREVIEW'],full_page=False)
 page.set_viewport_size({'width':480,'height':900});assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 assert not errors,errors
 browser.close()
print('PASS: 501/501 queue, 501/501 simulated translations, max 4 text jobs, search, ZIP 501 valid entries, mobile width')
