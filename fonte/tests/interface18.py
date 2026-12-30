from playwright.sync_api import sync_playwright
from pathlib import Path
import os,sys,zipfile
folder,images,out=map(Path,sys.argv[1:4]);out.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=['--no-sandbox','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':1440,'height':940},accept_downloads=True)
 p.set_default_timeout(19000);err=[]
 p.on('pageerror',lambda e:err.append(str(e)[:230]))
 p.goto('http://127.0.0.1:4173/')
 p.wait_for_function('!document.getElementById("add").disabled')
 p.select_option('#textmode','local')
 p.set_input_files('#folder18',str(folder.resolve()))
 p.wait_for_timeout(500);print(p.inner_text('#notice'),err)
 p.set_input_files('#files',[str(images / ('source-'+n)) for n in ['menu.png','travel.jpeg']])
 p.wait_for_timeout(400)
 p.screenshot(path=out/'home.png')
 p.click('#start-batch')
 try:p.wait_for_function('Number(document.querySelector("#finished").innerText)===8')
 except:
  print(p.inner_text('#jobs')[:2400],err);raise
 print(p.inner_text('#jobs')[:550],err,flush=True)
 with p.expect_download() as dl:p.click('#zip')
 with zipfile.ZipFile(dl.value.path()) as z:
  print(z.namelist())
  assert len(z.namelist())==8 and not z.testzip()
  for name in z.namelist():
   if '/' in name:assert b'Abra a porta.' in z.read(name), name
 p.locator('#jobs .job').filter(has_text='source-menu').get_by_text('Editar imagem').click()
 p.wait_for_function('document.querySelector("#art18").open&&!document.querySelector("#art-save").disabled')
 p.wait_for_timeout(300);p.screenshot(path=out/'edit.png')
 p.fill('#art-target','Começar uma aventura')
 p.select_option('#art-font','rounded')
 p.click('#art-preview')
 p.wait_for_function('!document.querySelector("#art-save").disabled')
 p.wait_for_timeout(200)
 p.screenshot(path=out/'editchange.png')
 p.click('#art-new')
 box=p.locator('#art-frame').bounding_box()
 p.mouse.move(box['x']+box['width']*.22,box['y']+box['height']*.8);p.mouse.down()
 p.mouse.move(box['x']+box['width']*.70,box['y']+box['height']*.91,steps=4);p.mouse.up()
 p.fill('#art-source','Inventory')
 p.click('#art-translate')
 p.wait_for_function('document.querySelector("#art-target").value==="Inventário"')
 p.click('#art-save');p.wait_for_function('!document.querySelector("#art18").open')
 p.reload();p.wait_for_function('Number(document.querySelector("#finished").innerText)===8')
 saved=p.evaluate("""async()=> (await NexoDB.jobs()).find(j=>j.file.name==='source-menu.png')?.art.map(x=>x.text)""")
 print(saved,err)
 assert saved[0]=='Começar uma aventura' and saved[-1]=='Inventário' and not err
 b.close()
