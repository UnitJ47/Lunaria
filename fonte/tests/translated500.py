import os,sys,zipfile,time,json,re
from playwright.sync_api import sync_playwright
count=500
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=['--no-sandbox','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':1460,'height':920},accept_downloads=True)
 p.set_default_timeout(95000);err=[];ext=[]
 p.on('pageerror',lambda e:err.append(str(e)[:220]))
 p.on('request',lambda r:ext.append(r.url) if r.url.startswith('http') and not '127.0.0.1' in r.url else None)
 p.add_init_script("""window.planners=0;const N=window.Worker;window.Worker=class extends N{constructor(url,opts){super(url,opts);if(String(url).includes('plan-worker.js'))window.planners++}}""")
 p.goto('http://127.0.0.1:4173/')
 p.wait_for_function('!document.getElementById("add").disabled')
 p.select_option('#lang','en');p.select_option('#textmode','local')
 p.evaluate("""n=>{let x=new DataTransfer();for(let i=0;i<n+1;i++){
 const v='Please put the blue book on shelf number '+(i+1)+'.\\n';
 x.items.add(new File([v], 'Historia-'+(i+1)+'.txt',{type:'text/plain'}))}
 let f=document.querySelector('#files');f.files=x.files;f.dispatchEvent(new Event('change'));}""",count)
 p.wait_for_function('n=>document.querySelector("#count").textContent===n+" / "+n',arg=count)
 assert str(count+1) in p.inner_text('#notice')
 if count>100:
  assert p.locator('#jobs .job').count()<=50
  p.fill('#queue-search','Historia-499.txt')
  p.wait_for_function('document.querySelector("#queue-visible").textContent.startsWith("1 de")')
  assert p.locator('.job:visible').count()==1
  p.fill('#queue-search','')
  p.wait_for_timeout(250)
 p.evaluate("""()=>{window.steps=[];window.start=performance.now();let i=0;new MutationObserver(()=>{let n=Number(document.querySelector('#finished').textContent);if(n>=(i+1)*100){i++;steps.push([n,Math.round(performance.now()-start)]);}}).observe(document.querySelector('#finished'),{childList:true});document.getElementById('start-batch').click()}""")
 try:
  p.wait_for_function('n=>Number(document.querySelector("#finished").textContent)===n',arg=count)
  print(count,p.evaluate('[performance.now()-start,window.planners,steps]'),p.inner_text('#overall'),err[:2],ext[:2])
  print('engine',p.inner_text('#localcount'),p.inner_text('#onlinecount'))
  assert not err and not ext
  with p.expect_download() as d:p.click('#zip')
  with zipfile.ZipFile(d.value.path()) as z:
   assert len(z.namelist())==count and not z.testzip()
   for n in range(count):
    body=z.read('Historia-'+str(n+1)+'.txt').decode('utf-8-sig')
    assert re.findall(r'\d+',body)==[str(n+1)] and 'Please put' not in body and len(body.strip())>10, (n,body[:130])
  print('PASS all outputs, checksums, limit and structure')
 except Exception:
  print('errors',err[:3],p.inner_text('#notice')[:120],p.inner_text('#jobs')[:260]);raise
 finally:b.close()
