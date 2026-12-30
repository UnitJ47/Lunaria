"""Local PDF.js and real shelf test. Run with a temporary MOSAICO_SHELF directory."""
import os,pymupdf
from playwright.sync_api import sync_playwright
with pymupdf.open() as doc:
 for i in [1,2]:
  page=doc.new_page(width=420,height=595)
  page.insert_text((36,94),f"O caminho das estrelas. Parte {i}.",fontsize=15)
  page.insert_text((219,568),str(i),fontsize=10)
 test=doc.tobytes()
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 p=browser.new_page(viewport={'width':1366,'height':880})
 p.set_default_timeout(15000)
 failures=[];cache=[]
 p.on('request',lambda r:cache.append(r.url) if '/api/shelf/read?' in r.url else None)
 p.on('pageerror',lambda e:failures.append(str(e)[:160]))
 p.on('response',lambda r:failures.append([r.url[:80],r.status]) if r.status>=400 else None)
 p.goto('http://127.0.0.1:4173/')
 p.click('#tab-reader')
 p.set_input_files('#readerfile',dict(name='Livro de teste.pdf',mimeType='application/pdf',buffer=test))
 p.wait_for_function("document.querySelector('#booktext img')?.naturalWidth>0&&!document.querySelector('#readplay').disabled")
 p.click('#bookfullscreen')
 p.wait_for_function("document.fullscreenElement?.id==='reader-viewer'||document.querySelector('#reader-viewer').classList.contains('immersive-fallback')")
 p.click('#viewnext')
 p.wait_for_function("document.querySelector('#booktext img')?.naturalWidth>0&&document.querySelector('#viewpage').value==='2'")
 p.evaluate("document.querySelector('#bookfullscreen').click()")
 p.click('#shelf-save')
 p.wait_for_function("document.querySelector('#shelf-status').textContent.includes('guardada')")
 p.reload();p.click('#tab-reader');p.fill('#shelf-search','Livro de teste')
 p.click('.shelf-open')
 p.wait_for_function("document.querySelector('#viewpage').value==='2'&&!document.querySelector('#readplay').disabled")
 assert cache and not failures,(cache,failures)
 print('PASS PDF.js, fullscreen, second page, shelf, reopening and text cache')
 browser.close()
