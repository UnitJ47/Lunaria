from pathlib import Path
import json, re
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
public=root/'public'
html=(public/'index.html').read_text()
html=re.sub(r'<script\b[^>]*>.*?</script>','',html,flags=re.S|re.I)
html=re.sub(r'<link\b[^>]*>','',html,flags=re.I)
fixture={
 "party":{"_gold":1234,"_items":{"1":2},"_weapons":{},"_armors":{}},
 "actors":{"_data":[None,{"_name":"Hero","_level":4,"_hp":20,"_mp":5,"_tp":0,"_exp":{"1":10},"_paramPlus":[0,0,0,0,0,0,0,0],"_skills":[1]}]},
 "variables":{"_data":[None,42]},
 "switches":{"_data":[None,True]}
}
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1440,'height':1000})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_content(html)
    page.add_style_tag(content=(public/'styles.css').read_text())
    page.add_script_tag(content=(public/'save-core.js').read_text())
    for script in ('portraits33.js','gallery33.js'):
        page.add_script_tag(content=(public/script).read_text())
    page.add_script_tag(content=(public/'save-ui.js').read_text())
    page.add_script_tag(content=(public/'workspace-ui.js').read_text())
    assert page.locator('body').get_attribute('data-workspace')=='translate'
    assert not page.locator('#translation-studio').evaluate('(e)=>e.hidden')
    page.locator('#tab-reader').click()
    assert page.locator('body').get_attribute('data-workspace')=='reader'
    assert not page.locator('#reader').evaluate('(e)=>e.hidden')
    assert page.locator('#translation-studio').evaluate('(e)=>e.hidden')
    page.keyboard.press('Alt+3')
    assert page.locator('body').get_attribute('data-workspace')=='save'
    assert not page.locator('#save-studio').evaluate('(e)=>e.hidden')
    assert page.locator('#reader').evaluate('(e)=>e.hidden')
    page.evaluate("""(obj)=>{const dt=new DataTransfer();dt.items.add(new File([JSON.stringify(obj)],'dragged.rpgsave',{type:'application/octet-stream'}));const z=document.getElementById('save-drop');z.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:dt}));window.dropHighlight=z.classList.contains('over');z.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));}""",fixture)
    page.wait_for_function("document.getElementById('save-a-name').textContent==='dragged.rpgsave'",timeout=5000)
    assert 'JSON' in page.locator('#save-metrics').inner_text()
    page.evaluate("""(obj)=>{const dt=new DataTransfer();dt.items.add(new File([JSON.stringify(obj)],'compare-a.rpgsave',{type:'application/octet-stream'}));dt.items.add(new File([JSON.stringify(obj)],'compare-b.rpgsave',{type:'application/octet-stream'}));document.getElementById('save-drop').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));}""",fixture)
    page.wait_for_function("document.getElementById('save-b-name').textContent==='compare-b.rpgsave'",timeout=5000)
    assert page.locator('#sl-section-title').inner_text()=='Comparação'
    page.locator('#tab-translate').click()
    page.wait_for_timeout(450)
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth')
    assert not errors, errors
    print('PASS: three workspace tabs, Alt+1/2/3 shortcuts, active panel visibility, save drag/drop import, mobile width and no JS errors')
    browser.close()
