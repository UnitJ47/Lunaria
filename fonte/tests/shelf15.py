"""Run on a clean shelf on port 4173, with the supplied Mônica PDF and CBZ paths."""
from playwright.sync_api import sync_playwright
import os,glob,sys,time
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 errors=[]
 def prepare():
  p=b.new_page(viewport={'width':1460,'height':956})
  p.set_default_timeout(16000)
  p.on('pageerror',lambda e:errors.append(str(e)[:240]))
  p.on('console',lambda m:print('console',m.text[:160]) if m.type=='error' else None)
  p.on('response',lambda r:print('http',r.status,r.url[:130]) if r.status>=400 else None)
  p.goto('http://127.0.0.1:4173/')
  p.click('#tab-reader')
  return p
 def show():
  print('status',p.inner_text('#shelf-status')[:150],p.inner_text('#reader-status')[:160],'errors',errors[:4])
 def go(n):
  p.evaluate("(n)=>{const e=document.getElementById('bookpage');e.value=n;e.onchange()}",n)
  p.wait_for_function("(n)=>document.getElementById('viewpage').value===String(n)&&!document.getElementById('comic-review-open').disabled",arg=n)
 try:
  p=prepare()
  print(p.locator('#voice-select optgroup').evaluate_all('els=>els.map(e=>[e.label,e.textContent])'))
  assert p.locator('#voice-select option').count()==18
  assert p.locator('#hq-cast').get_attribute('aria-pressed')=='false'
  p.locator('#hq-cast').click()
  p.select_option('#cast-mode','page')
  p.locator('#hq-cast').click()
  p.evaluate('scrollTo(0,0)')
  pdf,cbz=sys.argv[1:3] if len(sys.argv)>2 else [glob.glob('upload/monica*.pdf')[0],glob.glob('upload/*.cbz')[0]]
  p.set_input_files('#shelf-files',[pdf,cbz])
  p.wait_for_function("document.querySelectorAll('.shelf-card').length===2")
  p.set_input_files('#shelf-files',dict(name='Cartas de inverno.txt',mimeType='text/plain',buffer=('Um dia de sol.\n\n'*720).encode()))
  p.wait_for_function("document.querySelectorAll('.shelf-card').length===3")
  p.wait_for_function("Array.from(document.querySelectorAll('.shelf-cover img')).filter(i=>i.naturalWidth>50).length===2")
  p.locator('.shelf-card').filter(has_text='monica').locator('.shelf-fav').click()
  p.wait_for_selector('.shelf-fav[aria-pressed=true]')
  p.select_option('#shelf-filter','stars');assert p.locator('.shelf-card').count()==1
  p.select_option('#shelf-filter','all')
  p.wait_for_timeout(800);p.locator('.shelf15').screenshot(path='/tmp/shelf15.png')
  p.fill('#shelf-search','monica')
  p.click('.shelf-open')
  p.wait_for_selector('#booktext img')
  p.wait_for_function("document.querySelector('#comic-progress').value>=1")
  p.wait_for_selector('#comic-scan:enabled')
  print('opening',p.inner_text('#bookname'),p.inner_text('#hq-count'))
  t=time.monotonic()
  p.click('#comic-scan')
  p.wait_for_function("document.querySelector('#comic-progress').value===20")
  print('scan',p.inner_text('#hq-count'),time.monotonic()-t)
  assert '153 balões' in p.inner_text('#hq-count') and '19 caixas' in p.inner_text('#hq-count')
  go(9)
  p.click('#comic-review-open')
  assert p.locator('.vision-row').count()==17
  print('letters view',p.locator('.hq-inspect').count())
  p.locator('.vision-row textarea').first.fill('Teste de leitura em português.')
  p.click('#comic-review-save')
  p.wait_for_timeout(400)
  p.close()
  p=prepare()
  p.wait_for_function("document.querySelectorAll('.shelf-card').length===3")
  assert p.locator('.shelf-fav[aria-pressed=true]').count()==1
  p.fill('#shelf-search','monica')
  print('reopen',p.inner_text('.shelf-progress'))
  p.click('.shelf-open')
  p.wait_for_function("document.getElementById('viewpage').value==='9'&&!document.getElementById('comic-review-open').disabled")
  p.click('#comic-review-open')
  assert p.locator('.vision-row textarea').first.input_value()=='Teste de leitura em português.'
  p.click('#comic-review-close')
  p.click('#readplay')
  p.wait_for_selector('#hq-subtitle:not([hidden])',timeout=40000)
  print('caption',p.inner_text('#hq-subtitle'))
  assert 'Faber' in p.inner_text('#hq-subtitle')
  p.click('#readstop')
  p.fill('#shelf-search','inverno');p.click('.shelf-open')
  p.wait_for_function("document.getElementById('booktext').textContent.includes('Um dia')")
  p.click('#shelf-save');p.wait_for_function("document.querySelector('#shelf-status').textContent.includes('guardada')")
  p.fill('#shelf-search','');assert p.locator('.shelf-card').count()==3
  p.on('dialog',lambda d:d.accept())
  p.locator('.shelf-card').filter(has_text='inverno').locator('.shelf-remove').click()
  p.wait_for_function("document.querySelectorAll('.shelf-card').length===2")
  p.select_option('#shelf-filter','comic');assert p.locator('.shelf-card').count()==2
  p.locator('.shelf-card').filter(has_text='CBZ').locator('.shelf-open').click()
  p.wait_for_function("document.getElementById('bookname').textContent.includes('51 páginas')")
  show()
  assert not errors,errors
  print('PASS')
 except Exception:
  if 'p' in globals():show();p.screenshot(path='/tmp/shelffail.png')
  raise
 finally:b.close()
