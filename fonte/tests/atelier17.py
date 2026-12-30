from playwright.sync_api import sync_playwright
import os,sys
port=sys.argv[1] if len(sys.argv)>1 else '4173'
def snap(name):
 if os.getenv('ART'):p.screenshot(path=os.environ['ART']+'/'+name+'.png')
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':1376,'height':936},device_scale_factor=.86)
 p.set_default_timeout(16000)
 errs=[];p.on('pageerror',lambda e: (errs.append(str(e)),print(str(e),e.stack[:220])))
 p.on('request',lambda r:errs.append(r.url) if r.url.startswith('http') and not r.url.startswith('http://127.0.0.1:') else None)
 p.goto('http://127.0.0.1:'+port+'/')
 p.click('#tab-reader')
 p.click('#open-voice17')
 p.wait_for_timeout(1200)
 assert p.locator('#v17-select option').count()==18
 p.select_option('#v17-select','local:Lia')
 p.click('[data-style="fala"]')
 p.fill('#v17-text','A Dra. Ana chegou às 20h30. Você viu a lua?')
 print(p.inner_text('#v17-result'))
 assert 'vinte horas e trinta minutos' in p.inner_text('#v17-result')
 p.click('#v17-listen')
 p.wait_for_function("document.querySelector('#v17-status').textContent.includes('Ouvindo')",timeout=65000)
 p.wait_for_timeout(840)
 snap('studio')
 p.click('#v17-stop')
 p.click('#v17-custom summary')
 p.fill('#v17-dict','Ana = Âna')
 p.click('#v17-apply')
 assert 'Âna' in p.inner_text('#v17-result')
 p.select_option('#v17-select','local:Leo')
 assert p.input_value('#v17-depth')=='100'
 p.select_option('#v17-select','local:Lia')
 assert p.input_value('#v17-depth')=='115'
 p.keyboard.press('Escape')
 assert not p.locator('#v17').is_visible()
 p.reload();p.click('#tab-reader');p.click('#open-voice17')
 assert p.input_value('#v17-select')=='local:Lia'
 assert p.input_value('#v17-depth')=='115'
 assert p.input_value('#v17-dict')=='Ana = Âna'
 p.click('#v17-reset')
 assert p.input_value('#v17-depth')=='100'
 for width in [1080,768,390,346]:
  p.set_viewport_size({'width':width,'height':810})
  p.wait_for_timeout(160)
  assert p.locator('#v17').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),width
 snap('small')
 p.click('#voice17-close')
 assert not errs,errs
 b.close()
 print('PASS voice rehearsal, native audio, dictionary and per-actor settings, persistence, keyboard and mobile.')
