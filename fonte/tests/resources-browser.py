"""Test face and inventory sprite selection with small synthetic PNGs."""
from playwright.sync_api import sync_playwright
from PIL import Image
from io import BytesIO
import os,json
def file(name,data):
 return dict(name=name,buffer=data,mimeType='image/png' if name.endswith('png') else 'application/json')
def png(size):
 b=BytesIO();Image.new('RGB',size,'blue').save(b,'PNG');return b.getvalue()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1366,'height':900});p.set_default_timeout(6000)
 p.goto('http://127.0.0.1:4173/');p.click('#tab-save')
 data=dict(actors={'_data':[None,dict(_name='Lumi',_faceName='Face',_faceIndex=7,_level=2,_hp=75,_mp=30,_paramPlus=[0]*8)]},party={'_items':{'2':4}})
 p.set_input_files('#save-a',file('test.json',json.dumps(data).encode()))
 p.wait_for_selector('.party-card')
 p.click('#visual-import summary');p.set_input_files('#graphics',[file('Face.png',png((576,288))),file('IconSet.png',png((512,64)))])
 p.wait_for_selector('.party-card .portrait')
 assert '100% 100%' in p.get_attribute('.party-card .portrait','style')
 p.set_input_files('#save-db',file('Items.json',b'[null,{"id":2,"name":"Pill","iconIndex":31}]'))
 p.wait_for_function("document.querySelector('#save-db-name').textContent.includes('1 categorias')")
 p.click('[data-view=items]');assert '100% 100%' in p.get_attribute('.item-image','style')
 p.click('[data-view=actors]');p.locator('.group-picker').get_by_text('Bônus',exact=True).click()
 assert p.locator('.sl-field-group:visible').count()==1
 p.get_by_label('Ataque',exact=True).fill('42')
 p.click('#save-quick');assert p.locator('.sl-actor-save.dirty').count()==1
 p.click('.sl-actor-save button');p.click('#mine')
 assert p.locator('#save-rows tr').count()==1
 for w in [390,768,1024,1366]:
  p.set_viewport_size(dict(width=w,height=860))
  for tab in ['translate','reader','save']:
   p.click('#tab-'+tab)
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,tab)
 print('OK · imported faces, iconset, actor sections, pending edits, widths 390/768/1024/1366')
 b.close()
