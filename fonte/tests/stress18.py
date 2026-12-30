from playwright.sync_api import sync_playwright
from pathlib import Path
import os,time,random
from itertools import product
r=random.Random(985)
sentences=[' '.join([verb,'the',adj,noun,where])+'.' for verb,adj,noun,where in product(
 ['Check','Look for','Find','Open','Bring','Move','Show me','Leave','Please carry','Follow','Take','Locate','Remember','Inspect','Select','Pick up'],
 ['red','small','yellow','blue','golden','green','old','new','large','hidden','wooden','last','little','bright','dark','silver'],
 ['book','box','lamp','map','key','bag','letter','stone','painting','chest','card','ring'],
 ['at the station','near the river','by the bridge','in the village','in the garden','in the castle','near the gate'])]
r.shuffle(sentences);sentences=sentences[:10000]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=['--no-sandbox','--disable-dev-shm-usage'])
 p=b.new_page(accept_downloads=True)
 p.set_default_timeout(320000)
 p.goto('http://127.0.0.1:4173/')
 p.wait_for_function('!document.getElementById("add").disabled')
 p.select_option('#textmode','local')
 p.set_input_files('#files',{'name':'Dialogues.txt','mimeType':'text/plain','buffer':'\n'.join(sentences).encode()})
 p.wait_for_function('!document.querySelector("#start-batch").disabled')
 now=time.monotonic();p.evaluate("document.querySelector('#start-batch').click()")
 for target in [1000,2500,5000,7500,9500]:
  p.wait_for_function("""n=>parseInt(document.querySelector('#segmenttotal').textContent.split('/')[0].replace(/\\D/g,''))>=n||document.querySelector('.job[data-status=error]')""",arg=target)
  print(target,round(time.monotonic()-now,2),p.inner_text('#segmenttotal'),flush=True)
 p.wait_for_function("()=>document.querySelector('.job[data-status=done],.job[data-status=error]')")
 print('elapsed',round(time.monotonic()-now,2),p.inner_text('#jobs')[:300],flush=True)
 with p.expect_download() as d:p.get_by_text('Baixar',exact=True).first.click()
 rows=Path(d.value.path()).read_text(encoding='utf-8-sig').splitlines()
 print('lines',len(rows),'different',sum(a!=b for a,b in zip(rows,sentences)),rows[:3],flush=True)
 assert len(rows)==10000 and all(rows)
 b.close()
