"""Integration test with all app styles, real fullscreen API and blocked API."""
import io,os
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

def sample(index,w,h):
    data=io.BytesIO()
    page=Image.new('RGB',(w,h),'#faf1dd')
    pen=ImageDraw.Draw(page)
    pen.rectangle((0,0,w-1,h-1),outline='#4789a7',width=6)
    pen.ellipse((w*.38,h*.38,w*.62,h*.62),fill='#d6915c')
    page.save(data,format='PNG')
    return dict(name=f'{index}.png',mimeType='image/png',buffer=data.getvalue())
def check_page(p,w):
    p.wait_for_function("w=>document.querySelector('#booktext img')?.naturalWidth===w",arg=w)
    dims=p.evaluate("""()=>{
        const img=document.querySelector('#booktext img'),view=img.parentElement;
        const rect=e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height]};
        return {native:document.fullscreenElement?.id??false,target:[0,0,innerWidth,innerHeight],view:rect(view),img:rect(img),fit:getComputedStyle(img).objectFit};
    }""")
    print(dims)
    assert dims['view']==dims['img']==dims['target'] and dims['fit']=='contain',dims
    return dims['native']
def shot(p,label):
    if os.environ.get('CHECK_SHOTS'):
        p.screenshot(path=label+'.png')
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
    p=b.new_page(viewport={'width':1280,'height':720})
    errors=[]
    p.on('pageerror',lambda x:errors.append(str(x)))
    p.set_default_timeout(8000)
    p.goto('http://127.0.0.1:4173')
    p.click('#tab-reader')
    p.evaluate("""()=>{NexoComic.read=async()=>({text:'',count:0,candidates:0,review:[],uncertain:0, engine:'fixture'});}""")
    p.set_input_files('#comicfiles',[sample(1,300,480),sample(2,240,120)])
    p.wait_for_selector('#booktext img')
    p.wait_for_selector('#viewnext:enabled')
    p.click('#bookzoomin')
    p.click('#bookfullscreen')
    p.wait_for_selector('#reader-viewer.in-cinema')
    assert check_page(p,300)=='reader-viewer'
    shot(p,'cinema1')
    p.wait_for_selector('#reader-viewer.sleep')
    p.wait_for_function("getComputedStyle(document.querySelector('.viewer-pagination')).opacity==='0'")
    shot(p,'cinema2')
    p.mouse.move(100,245)
    p.wait_for_selector('#reader-viewer:not(.sleep)')
    p.keyboard.press('ArrowRight')
    check_page(p,240)
    p.keyboard.press('=')
    p.wait_for_selector('#booktext.zoom-custom')
    p.keyboard.press('0')
    check_page(p,240)
    p.keyboard.press('PageUp')
    check_page(p,300)
    p.keyboard.press('f')
    p.wait_for_selector('#reader-viewer:not(.in-cinema)')
    assert p.evaluate('!document.fullscreenElement')
    p.evaluate("""()=>{window.scrollTo(0,400); document.getElementById('reader-viewer').requestFullscreen=()=>Promise.reject(Error('blocked'));}""")
    p.click('#bookfullscreen')
    p.wait_for_selector('#reader-viewer.immersive-fallback')
    assert not check_page(p,300)
    p.set_viewport_size({'width':390,'height':844})
    check_page(p,300)
    p.keyboard.press('PageDown')
    check_page(p,240)
    shot(p,'cinema3')
    p.keyboard.press('Escape')
    p.wait_for_selector('#reader-viewer:not(.in-cinema)')
    assert not errors,errors
    print('Tela cheia nativa, ajuste, navegação, controles, saída e modo alternativo OK')
    b.close()
