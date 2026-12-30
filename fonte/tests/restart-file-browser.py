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
 window.calls=[];window.opens=[];window.freshCount=0;window.peak=0;window.activeTranslations=0;window.maxSaved=0;const records=new Map();
 const NexoDB={jobs:async()=>[],put:async j=>{records.set(j.id,j);maxSaved=Math.max(maxSaved,records.size);return true},replace:async (id,j)=>{records.delete(id);records.set(j.id,j);return true},clear:async ids=>ids.forEach(id=>records.delete(id))};
 const NexoStudio={supports:n=>/\\.pdf$/i.test(n)},NexoFormats={supports:n=>/\\.(txt|json)$/i.test(n),ext:n=>n.split('.').pop()},GuardatextoImageCore={isSupportedImage:f=>false};
 const TranslatorEngine={capacity:4,cores:8,translate:async (texts,lang,tell,opts)=>{calls.push({lang,fresh:!!opts?.fresh});if(opts?.fresh)freshCount++;activeTranslations++;peak=Math.max(peak,activeTranslations);await new Promise(r=>setTimeout(r,24));const result=new Map(texts.map(x=>[x,'Traduzido '+x]));tell(texts.length,texts.length,'Traduzindo');activeTranslations--;return result}};
 const NativeWorker=window.Worker;window.Worker=class{constructor(url){if(url==='/zip-worker.js')return new NativeWorker(URL.createObjectURL(new Blob([window.zipSource],{type:'text/javascript'})));}postMessage(d){if(d.op==='release')return;setTimeout(()=>{let result;if(d.op==='open'){opens.push({name:d.file.name,settings:d.settings});result={texts:[d.file.name],fragments:1};}else result={blob:new Blob(['Traduzido '+d.translations[0][0]])};this.onmessage({data:{result}})},2)}terminate(){}};
 ''')
 page.evaluate('(s)=>window.zipSource=s',(root/'zip-worker.js').read_text())
 page.add_script_tag(content=(root/'accents.js').read_text())
 page.add_script_tag(content=(root/'app.js').read_text())
 page.wait_for_function('!document.getElementById("add").disabled')
 files=[{'name':'A.txt','mimeType':'text/plain','buffer':b'original A'},{'name':'B.txt','mimeType':'text/plain','buffer':b'original B'}]
 page.locator('#files').set_input_files(files)
 page.wait_for_function('document.querySelectorAll(".job[data-status=staged]").length===2')
 page.wait_for_timeout(300)
 assert page.evaluate('calls.length')==0
 page.locator('#accent').select_option('keep')
 page.locator('#start-batch').click()
 page.wait_for_function('document.querySelector("#finished").textContent === "2"')
 a=page.locator('#jobs .job').filter(has_text='A.txt')
 page.once('dialog',lambda d:d.dismiss())
 a.get_by_role('button',name='Refazer do zero').click()
 assert page.locator('#finished').inner_text()=='2'
 page.once('dialog',lambda d:d.accept())
 a.get_by_role('button',name='Refazer do zero').click()
 page.wait_for_function('document.querySelectorAll(".job[data-status=staged]").length===1')
 page.wait_for_timeout(300)
 assert page.evaluate('calls.length')==2
 assert page.locator('#finished').inner_text()=='1'
 page.locator('#accent').select_option('remove')
 page.locator('#lang').select_option('ja')
 page.locator('#jobs .job').filter(has_text='A.txt').get_by_role('button',name='Iniciar tradução').click()
 page.wait_for_function('window.freshCount===1')
 page.wait_for_function('document.querySelector("#finished").textContent === "2"')
 assert page.evaluate('records.size')==2
 assert page.evaluate('[...records.values()].find(j=>j.file.name==="A.txt").fresh') is True
 assert page.evaluate('[...records.values()].find(j=>j.file.name==="B.txt").fresh===undefined')
 assert page.evaluate('window.freshCount')==1
 assert page.evaluate('opens.at(-1).settings.accent')=='remove'
 assert page.evaluate('opens.at(-1).settings.lang')=='ja'
 assert page.evaluate('opens[0].settings.accent')=='keep'
 page.once('dialog',lambda d:d.accept())
 page.locator('#jobs .job').filter(has_text='A.txt').get_by_role('button',name='Refazer do zero').click()
 page.wait_for_function('document.querySelectorAll(".job[data-status=staged]").length===1')
 page.locator('#accent').select_option('only')
 before=page.evaluate('calls.length')
 page.locator('#jobs .job').filter(has_text='A.txt').get_by_role('button',name='Iniciar tradução').click()
 page.wait_for_function('document.querySelector("#finished").textContent === "2"')
 assert page.evaluate('calls.length')==before
 assert page.evaluate('opens.at(-1).settings.mode')=='accents'
 assert page.evaluate('opens.at(-1).settings.accent')=='remove'
 assert not errors,errors
 browser.close()
print('PASS: per-file restart, confirmation cancellation, other job intact, two records, fresh option sent')
