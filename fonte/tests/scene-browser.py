"""Opening scenes, motion preferences and persistence, with the local app running."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1366,'height':820})
 errors=[];p.on('pageerror',lambda x:errors.append(str(x)));p.set_default_timeout(5000)
 p.goto('http://127.0.0.1:4173')
 p.click('#open-sky');p.select_option('#sky-intro','always');p.click('#close-sky')
 for key,title,name in [('reader','Sala de leitura','moonbooks'),('save','Oficina de saves','valley'),('translate','Tradutor','observatory')]:
  p.click('#tab-'+key)
  assert p.locator('#overture').is_visible()
  assert p.inner_text('#scene-title')==title
  assert name in p.evaluate("getComputedStyle(document.getElementById('overture')).backgroundImage")
  p.wait_for_selector('#overture #sky-canvas')
  p.keyboard.press('Escape')
  p.wait_for_selector('#landscape #sky-canvas')
 p.click('#open-sky')
 p.uncheck('#sky-enabled');p.uncheck('#sky-animated');p.select_option('#sky-intro','never')
 p.reload();p.click('#tab-save')
 assert not p.locator('#overture').is_visible()
 assert not p.locator('#landscape').is_visible()
 assert not p.is_checked('#sky-animated')
 p.click('#open-sky');p.check('#sky-enabled');p.check('#sky-animated')
 p.select_option('#sky-intro','always')
 p.click('#replay-sky');p.wait_for_selector('#overture.showing')
 p.emulate_media(reduced_motion='reduce')
 p.wait_for_selector('#overture',state='hidden')
 p.click('#tab-reader')
 assert not p.locator('#overture').is_visible()
 assert not errors,errors
 print('Três introduções, fundo, preferências, repetição, Escape e movimento reduzido OK')
 b.close()
