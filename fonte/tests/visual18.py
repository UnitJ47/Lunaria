"""End-to-end Canvas fixtures. Run against a local build on 4173."""
import os,sys,zipfile,time,json,base64
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path(sys.argv[1]);out.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=['--no-sandbox','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':1480,'height':980},accept_downloads=True)
 p.set_default_timeout(95000)
 err=[]
 p.on('pageerror',lambda e:err.append(str(e)[:250]))
 p.goto('http://127.0.0.1:4173/')
 p.wait_for_function('!document.getElementById("add").disabled')
 p.select_option('#lang','en');p.select_option('#textmode','local')
 p.evaluate("""() => { window.samples18=[
 ['menu.png',1280,720,'#140f42','#18597b','#ffffff','New Game','Open the door.','Save and exit'],
 ['travel.jpeg',1920,1080,'#ffe5ad','#f7edf4','#2f254e','Welcome to the village','The train leaves at noon.','Please take your ticket.'],
 ['label.png',880,430,null,null,'#11255d','Inventory','Select an item','Return to the map'],
 ['tiny.jpg',800,480,'#fafafa','#f6f6f6','#151522','Settings','Change the language','Return to the main menu'] ];
 window.addPic=async n=>{const [name,w,h,c,d,f,...lines]=samples18[n],can=document.createElement('canvas');can.width=w;can.height=h;
 let ctx=can.getContext('2d');if(c){let g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,c);g.addColorStop(1,d);ctx.fillStyle=g;ctx.fillRect(0,0,w,h)}
 ctx.fillStyle=f;ctx.textAlign='center';const size=n===3?19:h*.093;
 lines.forEach((x,i)=>{ctx.font=(i?'normal ':'bold ')+Math.floor(i?size*.71:size)+'px Arial, sans-serif';ctx.fillText(x,w*.5,h*[.30,.51,.69][i]);});
 const type=name.endsWith('png')?'image/png':'image/jpeg',blob=await new Promise(r=>can.toBlob(r,type,.93));
 let f1=new DataTransfer();f1.items.add(new File([blob],name,{type}));let input=document.querySelector('#files');input.files=f1.files;input.dispatchEvent(new Event('change'));
 return can.toDataURL(type,.93).split(',')[1]}; }""")
 for i,name in enumerate(['menu.png','travel.jpeg','label.png','tiny.jpg']):
  (out/('source-'+name)).write_bytes(base64.b64decode(p.evaluate("i=>addPic(i)",i)))
  p.wait_for_function("()=>!document.querySelector('#start-batch').disabled")
  start=time.monotonic()
  p.evaluate("document.querySelector('#start-batch').click()")
  p.wait_for_function("i=>['done','error','wait'].includes(document.querySelectorAll('#jobs .job')[i]?.dataset.status)",arg=i)
  row=p.locator('#jobs .job').nth(i)
  print(name,round(time.monotonic()-start,3),row.locator('.sub').inner_text(),err,flush=True)
  print(p.evaluate("""async name=>{let j=(await NexoDB.jobs()).find(j=>j.file.name===name);return j?.art?.map(x=>[x.source,x.text,x.confidence])||j?.last}""",name),flush=True)
  if row.get_attribute('data-status')=='done':
   with p.expect_download() as dl:row.get_by_text("Baixar",exact=True).click()
   dl.value.save_as(out/name)
 print('errors',err)
 assert not err
 b.close()
