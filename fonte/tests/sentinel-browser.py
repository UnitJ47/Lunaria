from pathlib import Path
import re, os, zipfile
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]/'public'
html=re.sub(r'<script\b[^>]*>.*?</script>','',(root/'index.html').read_text(),flags=re.S|re.I)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 page=browser.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
 page.set_default_timeout(6000)
 errors=[];page.on('pageerror',lambda e:(errors.append(str(e)),print('PAGE ERROR',e,flush=True)))
 page.set_content(re.sub(r'<link\b[^>]*>','',html,flags=re.I))
 page.add_style_tag(content=(root/'styles.css').read_text())
 page.evaluate('if (!crypto.randomUUID) crypto.randomUUID=()=>String(Math.random())')
 page.add_script_tag(content=(root/'turbo.js').read_text())
 page.add_script_tag(content=(root/'engine.js').read_text())
 page.add_script_tag(content=(root/'sentinel.js').read_text())
 page.add_script_tag(content=r'''
 window.calls=[];window.opens=[];window.freshCount=0;window.peak=0;window.activeTranslations=0;window.maxSaved=0;const records=new Map();
 const NexoDB={jobs:async()=>[],put:async j=>{records.set(j.id,j);maxSaved=Math.max(maxSaved,records.size);return true},replace:async (id,j)=>{records.delete(id);records.set(j.id,j);return true},clear:async ids=>ids.forEach(id=>records.delete(id))};
 const NexoStudio={supports:n=>/\.pdf$/i.test(n)},NexoFormats={supports:n=>/\.(txt|json)$/i.test(n),ext:n=>n.split('.').pop()},GuardatextoImageCore={isSupportedImage:f=>false};
 const TranslatorEngine={capacity:4,cores:8,translate:async (texts,lang,tell,opts)=>{
  calls.push({texts:[...texts],fresh:!!opts.fresh,seed:[...(opts.seed||[])]});
  const result=new Map(opts.seed||[]);
  for(const t of texts)if(!result.has(t))result.set(t,t==='Welcome home'?'Bem-vindo para casa':t==='Open the door'&&opts.fresh?'Abra a porta':t==='Close the window'&&opts.fresh&&calls.filter(x=>x.fresh).length>=2?'Feche a janela':t);
  tell(result.size,texts.length,'Traduzindo');return result;
 }};
 window.Worker=class{postMessage(d){if(d.op==='release')return;setTimeout(()=>{
   const result=d.op==='open'?{texts:['Welcome home','Open the door','Close the window'],fragments:3}:{blob:new Blob(d.translations.map(x=>x[1]+'\n'))};
   this.onmessage({data:{result}});
 },2)}terminate(){}};
 ''')
 page.evaluate('(s)=>window.zipSource=s',(root/'zip-worker.js').read_text())
 page.add_script_tag(content=(root/'accents.js').read_text())
 page.add_script_tag(content=(root/'app.js').read_text())

 page.wait_for_function('!document.getElementById("add").disabled',timeout=6000)
 page.locator('#files').set_input_files([{'name':'Garden.txt','mimeType':'text/plain','buffer':b'Welcome home\nOpen the door\nClose the window'}])
 page.wait_for_function('document.querySelectorAll(".job[data-status=staged]").length===1')
 assert page.evaluate('calls.length')==0
 page.locator('#start-batch').click()
 page.wait_for_function('document.querySelector("#finished").textContent === "1"')
 assert page.evaluate('calls.length')==2
 assert page.evaluate('calls[1].texts')==['Open the door','Close the window']
 assert page.evaluate('[...records.values()][0].audit.repaired')==1
 assert page.evaluate('[...records.values()][0].audit.suspect')==1
 assert page.evaluate('async()=>await [...records.values()][0].blob.text()')=='Bem-vindo para casa\nAbra a porta\nClose the window\n'
 row=page.locator('#jobs .job')
 row.get_by_role('button',name='Detalhes',exact=True).click()
 assert row.get_by_text('Mosaico Sentinel',exact=True).is_visible()
 assert row.get_by_role('button',name='Relatório',exact=True).is_visible()
 page.once('dialog',lambda d:d.accept())
 row.get_by_role('button',name='Revisar pendências',exact=True).click()
 page.wait_for_function('document.querySelector("#finished").textContent === "1"')
 assert page.evaluate('calls.at(-1).texts')==['Close the window']
 assert page.evaluate('[...records.values()][0].audit.suspect')==0
 assert page.evaluate('async()=>await [...records.values()][0].blob.text()')=='Bem-vindo para casa\nAbra a porta\nFeche a janela\n'
 assert not errors, errors
 browser.close()
print('PASS: queue integration, selective retry, audit report, manual suspect retry and final output')
