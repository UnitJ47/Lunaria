"""Test multi-edit, typed forms, filters, preview, save export and workspace appearance."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json,os
def payload(name, obj):
 return {'name':name,'mimeType':'application/json','buffer':json.dumps(obj).encode()}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1366,'height':905},accept_downloads=True)
 errors=[]
 p.on('pageerror',lambda x:errors.append(str(x)));p.on('dialog',lambda d:d.accept())
 p.set_default_timeout(7000);p.goto('http://127.0.0.1:4173')
 def nav(key):p.click('[data-view='+key+']')
 def save():
  with p.expect_download() as item:p.click('#save-quick')
  return json.loads(Path(item.value.path()).read_bytes())
 def checkwall(wall,font):
  p.wait_for_function("([w,f])=>document.body.dataset.wall===w&&document.body.dataset.font===f",arg=[wall,font])
  assert p.evaluate("""async()=>{await document.fonts.ready; const s=getComputedStyle(document.querySelector('#landscape .lit')).backgroundImage;
   const im=new Image();im.src=s.slice(5,-2);await im.decode();return im.naturalWidth>0&&document.fonts.check('700 32px '+document.body.dataset.font)}""")
 checkwall('aurora','Space')
 p.click('#open-sky');p.select_option('#sky-intro','never');p.select_option('#wall-style','grove');p.select_option('#title-font','lora');p.click('#close-sky')
 p.reload();checkwall('grove','Lora')
 p.click('#tab-reader');checkwall('palace','Lora')
 assert p.evaluate("Array.from(document.querySelectorAll('.reader-open')).every(e=>e.scrollWidth<=e.clientWidth+1)")
 p.click('#tab-save');checkwall('grove','Fraunces')
 print('Persistência e isolamento dos três temas OK')
 data={'party':{'_items':{str(i):i for i in range(1,76)}},'variables':{'_data':{'@a':[None,10,12,'Ponte de vidro','Ponte de pedra',True,False],'@c':123}},'switches':{'_data':[None,True,False]}}
 p.set_input_files('#save-a',payload('test.json',data));p.wait_for_selector('#sl-overview-grid .sl-metric');nav('items')
 p.locator('.pick-row').first.check();p.click('#save-next');p.locator('.pick-row').last.check()
 p.click('#bulk-edit');p.select_option('#bulk-op','subtract');p.fill('#bulk-value','2')
 assert p.is_disabled('#bulk-apply') and 'negativa' in p.inner_text('#bulk-alert')
 p.click('#bulk-cancel');assert save()==data
 p.click('#bulk-edit');p.select_option('#bulk-op','add');p.fill('#bulk-value','5')
 assert p.locator('.preview-row').count()==2
 p.click('#bulk-apply');changed=save()
 assert changed['party']['_items']['1']==6 and changed['party']['_items']['75']==80
 p.click('#undo');assert save()==data
 p.click('#redo');assert save()==changed
 p.click('#undo');p.click('#mark-all');p.click('#bulk-edit');p.fill('#bulk-value','0')
 assert p.locator('.preview-row').count()==30 and '75' in p.inner_text('#bulk-summary')
 p.click('#preview-next');p.click('#preview-next');assert p.locator('.preview-row').count()==15
 p.click('#bulk-apply');assert save()['party']['_items']=={}
 p.click('#undo');assert save()==data
 print('Seleção entre páginas, bloqueio de lote inválido, 75 remoções, restauração, refazer e exportação OK')
 p.set_input_files('#save-db',payload('Items.json',[None,{'id':76,'name':'Jade'},{'id':77,'name':'Coral'}]))
 p.check('#include-catalog');p.fill('#save-search','jade');p.click('#mark-all')
 p.fill('#save-search','coral');p.click('#mark-all')
 assert 'fora do filtro' in p.inner_text('#bulk-info')
 p.click('#bulk-edit');p.fill('#bulk-value','4');p.click('#bulk-apply')
 added=save()['party']['_items'];assert added['76']==added['77']==4
 p.click('#undo');assert save()==data
 nav('variables')
 p.click('#type-tabs [data-kind=number]');p.fill('#var-from','2');p.fill('#var-to','2')
 assert p.locator('.pick-row').count()==1
 p.fill('#var-from','');p.fill('#var-to','');p.click('#mark-all');p.click('#bulk-edit');p.select_option('#bulk-op','add');p.fill('#bulk-value','1,5')
 p.click('#bulk-apply');assert save()['variables']['_data']['@a'][1:3]==[11.5,13.5]
 p.click('#type-tabs [data-kind=string]');p.click('#mark-all');p.click('#bulk-edit');p.fill('#bulk-find','Ponte');p.fill('#bulk-value','Torre');p.click('#bulk-apply')
 assert save()['variables']['_data']['@a'][3:5]==['Torre de vidro','Torre de pedra']
 p.click('#type-tabs [data-kind=boolean]');p.click('#mark-all');p.click('#bulk-edit');p.select_option('#bulk-op','invert');p.click('#bulk-apply')
 assert save()['variables']['_data']['@a'][5:]==[False,True]
 p.click('#type-tabs [data-kind=number]');p.locator('.n-step').nth(1).click()
 p.locator('#save-rows input[type=number]').nth(1).fill('27')
 p.click('#type-tabs [data-kind=string]');p.locator('#save-rows input[type=text]').first.fill('Bosque')
 p.click('#review-drafts');assert p.locator('.preview-row').count()==3
 p.click('#bulk-apply');v=save()['variables']['_data'];assert v['@a'][1:4]==[12.5,27,'Bosque'] and v['@c']==123
 p.click('#undo');assert save()['variables']['_data']['@a'][1:4]==[11.5,13.5,'Torre de vidro']
 print('Catálogo, filtros, faixas, decimais, texto, lógica e quantidades individuais OK')
 for w in [390,768,1024,1366]:
  p.set_viewport_size({'width':w,'height':850})
  for tab in ['variables','items','switches']:
   nav(tab);assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,tab)
 assert not errors,errors
 b.close()
