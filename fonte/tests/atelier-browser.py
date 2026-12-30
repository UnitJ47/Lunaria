"""Run with Mosaico already listening at port 4173 and CHROMIUM pointing to Chrome."""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright
def payload(name,content):
 return {'name':name,'mimeType':'application/octet-stream','buffer':content.encode() if isinstance(content,str) else content}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1366,'height':910},accept_downloads=True)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('dialog',lambda d:d.accept())
 p.set_default_timeout(6500)
 p.goto('http://127.0.0.1:4173/')
 def download(loc):
  with p.expect_download() as d:loc.click()
  return Path(d.value.path()).read_bytes()
 p.click('#tab-save');p.click('#demo');p.wait_for_selector('.party-card .portrait')
 p.click('.party-card');p.click('.portrait-select summary');p.get_by_role('button',name='Coelho',exact=True).click()
 assert '100%' in p.locator('.sl-actor-hero .portrait').get_attribute('style')
 p.get_by_label('Nome',exact=True).fill('Aurora')
 p.get_by_label('HP atual',exact=True).fill('123')
 p.click('.sl-actor-save button');assert p.inner_text('.sl-actor-hero h3')=='Aurora'
 p.click('#undo');assert p.inner_text('.sl-actor-hero h3')=='Lumi'
 assert p.get_by_label('HP atual',exact=True).input_value()=='164'
 p.click('#redo');assert p.inner_text('.sl-actor-hero h3')=='Aurora'
 p.click('[data-view=items]');p.select_option('#inv-sort','desc')
 assert 'Cristal da lua' in p.locator('#save-rows tr').first.inner_text()
 p.select_option('#catalog','2');p.fill('#save-add-count','0');p.click('#save-add')
 assert p.locator('#save-rows tr').count()==2
 p.click('#undo');assert p.locator('#save-rows tr').count()==3
 p.click('#redo');p.set_input_files('#save-b',payload('B.json','{"party":{"_gold":12}}'))
 p.wait_for_selector('#pair-view[aria-pressed=true]')
 p.click('#mine-view');assert p.locator('#save-rows tr').count()==3
 p.locator('#save-rows tr').filter(has_text='/party/_items/2').locator('button').click()
 assert p.locator('#save-rows tr').count()==2
 saved=json.loads(download(p.locator('#save-quick')))
 assert saved['actors']['_data'][1]['_hp']==123 and saved['party']['_items']['2']==8
 assert len(json.loads(download(p.locator('#save-report'))))==2
 p.click('#save-reset');assert p.inner_text('#sl-dirty')=='Sem alterações'
 p.click('#undo');assert p.locator('#save-rows tr').count()==2
 print('History, edits, comparison modes, single restore, export OK')
 for codec in ('mv','mz-utf8','zlib'):
  encoded=bytes(p.evaluate("async codec=>Array.from(await SaveCore.encode({party:{_gold:77}},codec))",codec))
  p.set_input_files('#save-a',payload('demo-'+codec+'.save',encoded));p.wait_for_function("name=>document.getElementById('save-a-name').textContent===name",arg='demo-'+codec+'.save')
  p.click('[data-view=money]');p.click('[data-gold="1000"]')
  out=download(p.locator('#save-export'))
  assert p.evaluate("async bytes=>(await SaveCore.decode(new Uint8Array(bytes))).data.party._gold",list(out))==1077
  assert download(p.locator('#save-backup'))==encoded
 print('MV/MZ/zlib export and raw backup OK')
 p.click('#tab-reader')
 book=payload('leitura.txt','O moinho da aldeia. '*520+'Um tesouro [raríssimo].')
 p.set_input_files('#readerfile',book)
 p.wait_for_function("document.getElementById('booktext').textContent.includes('moinho')")
 p.click('#folio-search');p.fill('#folio-query','[raríssimo]');p.click('#folio-form button')
 p.click('#folio-matches button');p.wait_for_selector('#booktext mark')
 assert p.inner_text('#booktext mark')=='[raríssimo]'
 page=p.input_value('#bookpage');assert int(page)>1
 p.click('#folio-journal');p.fill('#folio-input','Um segredo no fim!');p.click('#folio-save')
 assert 'Um segredo' in download(p.locator('#folio-export')).decode()
 p.click('#folio-display');p.select_option('#folio-theme','sepia')
 p.reload();p.click('#tab-reader');p.set_input_files('#readerfile',book)
 p.wait_for_function("document.getElementById('folio-journal').textContent.includes('(1)')")
 assert p.input_value('#bookpage')==page and p.get_attribute('#booktext','data-paper')=='sepia'
 p.click('#folio-journal');assert 'segredo' in p.input_value('#folio-input')
 p.click('#folio-list button:last-child');assert '(0)' in p.inner_text('#folio-journal')
 print('Search, highlighting, page memory, notes, export, style persistence OK')
 p.click('#tab-translate')
 p.click('#lex summary');p.fill('#gloss','Inventory = Mochila, extra\nDay = Dia\nNight = Noite')
 glossary=download(p.locator('#dictionary-out'))
 p.fill('#gloss','');p.set_input_files('#dict-file',payload('words.txt',glossary))
 p.wait_for_function("document.getElementById('gloss').value.includes('Mochila')")
 p.select_option('#textmode','local');p.select_option('#lang','en')
 csv='id,text,other\r\n001,Inventory,ID\r\n002,"Day\r\nNight",skip\r\n003,Inventory,=SUM(D1:D2)\r\n004,=SUM(A1:A2),end\r\n'
 p.set_input_files('#files',payload('test.csv',csv))
 p.get_by_text('Analisar',exact=True).click()
 p.wait_for_selector('#inspect-rows li')
 assert p.locator('#inspect-rows li').count()==3
 p.click('#inspect-close');p.click('#start-batch')
 p.wait_for_selector('.job[data-status=done]',timeout=15000)
 out=download(p.locator('.job').get_by_text('Baixar',exact=True))
 assert out.decode()==csv.replace('Inventory','"Mochila, extra"').replace('Day','Dia').replace('Night','Noite'),out
 print('CSV preview, glossary transfer, multiline, formula preservation OK')
 assert not errors,errors
 b.close()
