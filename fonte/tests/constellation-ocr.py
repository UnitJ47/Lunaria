"""Use included WASM OCR with a procedurally typeset comic fixture, no network."""
from PIL import Image,ImageDraw,ImageFont
from playwright.sync_api import sync_playwright
import os,io,sys,json
def sample():
 im=Image.new('RGB',(1024,1120),'white');d=ImageDraw.Draw(im)
 font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',30)
 d.rectangle((20,20,1004,1100),fill='#727b87')
 for x,y,t,bg,fg in [(260,170,'BOM DIA','white','black'),(755,170,'BOA NOITE','#141928','white'),(260,450,'TENHO 12 ANOS.','white','black'),(755,450,'ATÉ LOGO','#ffe4a4','black'),(260,730,'TUDO BEM?','#151515','white'),(755,730,'OLÁ AMIGO','white','black')]:
  d.ellipse((x-205,y-75,x+205,y+75),fill=bg,outline='black',width=4);d.text((x,y),t,font=font,fill=fg,anchor='mm')
 d.text((500,953),'FORA DO BALÃO',font=font,fill='white',anchor='mm')
 d.text((500,1085),'127',font=font,fill='black',anchor='mm')
 b=io.BytesIO();im.save(b,'PNG');return b.getvalue()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1366,'height':880});p.set_default_timeout(85000)
 errors=[];workers=[]
 p.on('pageerror',lambda x:errors.append(str(x)))
 p.on('worker',lambda w:workers.append(w.url))
 p.goto('http://127.0.0.1:4173');p.click('#tab-reader')
 p.set_input_files('#comicfiles',dict(name='fixture.png',mimeType='image/png',buffer=sample()))
 p.wait_for_selector('#booktext img')
 p.evaluate("window.firstPhoto=document.querySelector('#booktext img')")
 p.wait_for_function("!document.getElementById('comic-review-open').disabled")
 p.click('#comic-review-open')
 rows=p.evaluate("""()=>Array.from(document.querySelectorAll('.vision-row'),r=>[r.querySelector('textarea').value,r.querySelector('input').checked,r.querySelector('strong').textContent,r.querySelector('details')?.textContent])""")
 print(json.dumps(rows,ensure_ascii=False))
 if '--check' in sys.argv:
  assert any(w.endswith('comic-geometry.js') for w in workers),workers
  assert p.evaluate("window.firstPhoto===document.querySelector('#booktext img')")
  ok=[r[0].upper() for r in rows if r[1]]
  assert ok==['BOM DIA','BOA NOITE','TENHO 12 ANOS.','ATÉ LOGO','TUDO BEM?','OLÁ AMIGO'],ok
  assert not any('FORA' in t or '127' in t for t in ok)
  p.locator('.vision-row textarea').first.fill('Olá, Zarina! Encontro às 18:45.')
  p.locator('.vision-row input').first.check();p.click('#comic-review-save');p.click('#comic-review-open')
  assert p.locator('.vision-row textarea').first.input_value()=='Olá, Zarina! Encontro às 18:45.'
  print('Correção manual preservada')
  p.wait_for_function("document.querySelector('#comic-review-image').naturalWidth===1024")
  p.locator('#comic-review-image').scroll_into_view_if_needed()
  box=p.locator('#comic-review-image').bounding_box()
  move=lambda x,y:p.mouse.move(box['x']+box['width']*x/1024,box['y']+box['height']*y/1120)
  move(310,905);p.mouse.down();move(695,998)
  assert p.locator('.vision-draft').is_visible()
  p.mouse.up()
  assert p.locator('.vision-row').count()==len(rows)+1
  addition=p.locator('.vision-row').last
  addition.get_by_text('Reler recorte',exact=True).click()
  p.wait_for_function('document.querySelector(".vision-row:last-child details")!==null',timeout=15000)
  assert 'FORA' in addition.locator('textarea').input_value().upper(),addition.text_content()
  assert not addition.locator('input[type=checkbox]').is_checked()
  print('Recorte relido e mantido para aprovação')
  p.click('#comic-review-close')
  assert not errors,errors
 b.close()
