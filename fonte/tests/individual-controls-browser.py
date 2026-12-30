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
 const NexoDB={jobs:async()=>[],put:async j=>{records.set(j.id,j);maxSaved=Math.max(maxSaved,records.size);return true},replace:async (id,j)=>{records.delete(id);records.set(j.id,j);return true},clear:async ids=>{ids.forEach(id=>records.delete(id));return true}};
 const NexoStudio={supports:n=>/\\.pdf$/i.test(n)},NexoFormats={supports:n=>/\\.(txt|json)$/i.test(n),ext:n=>n.split('.').pop()},GuardatextoImageCore={isSupportedImage:f=>false};
 window.finishedCalls=[];window.seeds=[];const TranslatorEngine={capacity:4,cores:8,translate:async (texts,lang,tell,opts)=>{
  calls.push(texts[0]);seeds.push([...opts.seed]);const result=new Map(opts.seed);
  for(const t of texts){if(result.has(t))continue;await new Promise(r=>setTimeout(r,170));result.set(t,'Traduzido '+t);tell(result.size,texts.length,'Traduzindo');if(opts.shouldStop?.()){const e=Error('Interrompido');e.interrupted=true;e.partial=result;throw e;}}
  finishedCalls.push(texts[0]);return result}};
 const NativeWorker=window.Worker;window.Worker=class{constructor(url){if(url==='/zip-worker.js')return new NativeWorker(URL.createObjectURL(new Blob([window.zipSource],{type:'text/javascript'})));}postMessage(d){if(d.op==='release')return;setTimeout(()=>{let result;if(d.op==='open'){opens.push({name:d.file.name,settings:d.settings});result={texts:[d.file.name,...Array.from({length:5},(_,i)=>d.file.name+i)],fragments:6};}else result={blob:new Blob(['Traduzido '+d.translations[0][0]])};this.onmessage({data:{result}})},2)}terminate(){}};
 ''')
 page.evaluate('(s)=>window.zipSource=s',(root/'zip-worker.js').read_text())
 page.add_script_tag(content=(root/'accents.js').read_text())
 page.add_script_tag(content=(root/'app.js').read_text())
 page.wait_for_function('!document.getElementById("add").disabled')
 files=[{'name':x+'.txt','mimeType':'text/plain','buffer':b'original'} for x in ['A','B','C']]
 page.locator('#files').set_input_files(files)
 page.wait_for_function('document.querySelectorAll(".job[data-status=staged]").length===3')
 page.locator('#start-batch').click()
 page.wait_for_function('calls.length===3')
 a=page.locator('#jobs .job').filter(has_text='A.txt')
 c=page.locator('#jobs .job').filter(has_text='C.txt')
 a.get_by_role('button',name='Pausar',exact=True).click()
 page.once('dialog',lambda d:d.dismiss())
 c.get_by_role('button',name='Excluir',exact=True).click()
 assert c.count()==1
 page.once('dialog',lambda d:d.accept())
 c.get_by_role('button',name='Excluir',exact=True).click()
 page.wait_for_function('document.querySelectorAll(".job[data-status=paused]").length===1')
 page.wait_for_function('document.querySelectorAll(".job").length===2')
 page.wait_for_function('document.querySelector("#finished").textContent === "1"')
 assert page.evaluate('records.size')==2
 assert page.evaluate('[...records.values()].find(j=>j.file.name==="A.txt").resumeEntries.length')>0
 assert page.evaluate('finishedCalls.includes("B.txt")')
 assert not page.evaluate('finishedCalls.includes("C.txt")')
 page.locator('#files').set_input_files([{'name':'D.txt','mimeType':'text/plain','buffer':b'original'}])
 page.wait_for_function('document.querySelectorAll(".job[data-status=staged]").length===1')
 page.locator('#start-batch').click()
 page.wait_for_function('finishedCalls.includes("D.txt")')
 assert a.get_attribute('data-status')=='paused'
 a.get_by_role('button',name='Retomar tradução').click()
 page.wait_for_function('document.querySelector("#finished").textContent === "3"')
 assert page.evaluate('seeds.at(-1).length')>0
 page.once('dialog',lambda d:d.accept())
 a.get_by_role('button',name='Excluir',exact=True).click()
 page.wait_for_function('document.querySelectorAll(".job").length===2')
 assert page.evaluate('records.size')==2
 assert page.evaluate('[...records.values()].every(j=>j.status==="done")')
 assert not errors,errors
 browser.close()
print('PASS: pause active, retained checkpoint, delete active, confirm cancellation, isolated other files, no implicit resume, resume seed, delete completed')
