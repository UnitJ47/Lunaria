import os,time,zipfile,random
from playwright.sync_api import sync_playwright
r=random.Random(122)
lines=[f"{v} the {a} {n} {loc}." for v in ['Please take','Find','Open','Close','Watch','Look for','Bring','Leave','Follow','Check'] for a in ['red','blue','old','small','last','hidden','new','wooden'] for n in ['gate','door','lamp','box','book','bag','window','map','key'] for loc in ['in the village','near the bridge','by the window','at the station']]
r.shuffle(lines)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=['--no-sandbox','--disable-dev-shm-usage'])
 for size,many in [(180,True),(360,False)]:
  p=b.new_page(accept_downloads=True)
  p.set_default_timeout(90000)
  p.goto('http://127.0.0.1:4173/')
  p.wait_for_function('!document.getElementById("add").disabled')
  p.select_option('#textmode','local')
  p.evaluate("""a=>{const dt=new DataTransfer();a.forEach((t,i)=>dt.items.add(new File([t],'Dialogue'+i+'.txt')));let f=document.querySelector('#files');f.files=dt.files;f.dispatchEvent(new Event('change'))}""",lines[:size] if many else ['\n'.join(lines[:size])])
  p.wait_for_function('!document.querySelector("#start-batch").disabled')
  now=time.monotonic()
  p.evaluate("document.querySelector('#start-batch').click()")
  p.wait_for_function('n=>+document.querySelector("#finished").textContent===n',arg=size if many else 1)
  elapsed=time.monotonic()-now
  with p.expect_download() as dl:p.click('#zip')
  with zipfile.ZipFile(dl.value.path()) as z:
   assert not z.testzip()
   data=[l for path in z.namelist() for l in z.read(path).decode('utf-8-sig').splitlines()]
   assert len(data)==size
   print('texts',size,'files',len(z.namelist()),'seconds',round(elapsed,3),'different',sum(a!=v for a,v in zip(data,lines)),flush=True)
  p.close()
 b.close()
