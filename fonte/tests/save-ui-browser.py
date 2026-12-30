"""Browser interaction regression test, requires playwright and chromium."""
from pathlib import Path
import json, os, re
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
fixture={'party':{'_gold':500,'_items':{'1':2},'_weapons':{'2':1},'_armors':{'3':1}},'actors':{'_data':{'@c':1,'@a':[None,{'_name':'Aventureiro','_nickname':'Viajante','_profile':'Explorador','_level':4,'_hp':40,'_mp':12,'_tp':0,'_classId':1,'_exp':{'1':120},'_paramPlus':{'@a':[0,0,1,0,0,0,0,0]},'_skills':{'@a':[7]}}]}},'variables':{'_data':[None,2]},'switches':{'_data':[None,False]}}
def payload(name,obj):return {'name':name,'mimeType':'application/json','buffer':json.dumps(obj).encode()}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page=browser.new_page(viewport={'width':1440,'height':1000},accept_downloads=True)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    # Isolated DOM test: no external requests or live server needed.
    html=(root/'public/index.html').read_text()
    html=re.sub(r'<script\b[^>]*>.*?</script>', '', html, flags=re.S|re.I)
    html=re.sub(r'<link\b[^>]*>', '', html, flags=re.I)
    page.set_content(html)
    page.add_style_tag(content=(root/'public/styles.css').read_text())
    for asset in ('save-core.js','portraits33.js','gallery33.js','save-ui.js'):
        page.add_script_tag(content=(root/'public'/asset).read_text())
    page.locator('#tab-save').click()
    page.locator('#save-a').set_input_files(payload('demo.json',fixture))
    page.locator('#sl-overview-grid .sl-metric').first.wait_for()
    def nav(name): page.locator(f'#save-nav [data-view={name}]').click()
    nav('money');page.locator('#sl-gold-input').fill('800');page.locator('#sl-money-form button').click();assert page.locator('#save-gold').inner_text()=='800'
    page.locator('[data-gold="1000"]').click();assert page.locator('#save-gold').inner_text()=='1.800'
    nav('actors');page.get_by_role('textbox',name='Nome',exact=True).fill('Herói');page.get_by_role('spinbutton',name='HP atual',exact=True).fill('75');page.get_by_role('spinbutton',name='Ataque',exact=True).fill('8');page.get_by_role('button',name='Aplicar personagem').click();assert page.locator('.sl-actor-hero h3').inner_text()=='Herói'
    if os.environ.get('NEXO_SCREENSHOT'):
        page.evaluate('window.scrollTo(0,0)');page.screenshot(path=os.environ['NEXO_SCREENSHOT'],full_page=True)
    nav('items');page.locator('#save-add-id').fill('5');page.locator('#save-add-count').fill('3');page.locator('#save-add').click();assert 'Itens #5' in page.locator('#save-rows').inner_text()
    page.locator('#save-search').fill('Itens #5');assert page.locator('#save-rows tr').count()==1
    page.locator('#save-search').fill('');page.locator('#save-db').set_input_files(payload('Items.json',[None,{'id':1,'name':'Poção'},{'id':5,'name':'Mapa'}]));page.get_by_text('Mapa',exact=True).wait_for()
    nav('weapons');assert 'Armas (jogo) #2' in page.locator('#save-rows').inner_text()
    nav('armor');assert 'Equipamentos #3' in page.locator('#save-rows').inner_text()
    nav('skills');assert 'Habilidade #7' in page.locator('#save-rows').inner_text()
    nav('switches');page.locator('#save-rows select').select_option('true');page.locator('#save-rows button[type=submit]').click();assert page.locator('#save-rows select').input_value()=='true' and page.locator('#save-rows .value-chip').inner_text()=='Ligado'
    nav('variables');page.locator('#save-rows input[type=number]').fill('42');page.locator('#save-rows button[type=submit]').click()
    nav('diff');assert 'Alterados' in page.locator('#sl-diff-summary').inner_text();assert '/party/_gold' in page.locator('#save-rows').inner_text()
    with page.expect_download() as info:page.locator('#save-export').click()
    out=json.loads(Path(info.value.path()).read_text());assert out['party']['_gold']==1800 and out['party']['_items']['5']==3 and out['actors']['_data']['@a'][1]['_name']=='Herói' and out['actors']['_data']['@a'][1]['_hp']==75 and out['actors']['_data']['@a'][1]['_paramPlus']['@a'][2]==8 and out['switches']['_data'][1] is True and out['variables']['_data'][1]==42
    page.locator('#save-b').set_input_files(payload('comparison.json',fixture));page.get_by_text('comparison.json',exact=True).wait_for();assert page.locator('#sl-section-title').inner_text()=='Comparação'
    page.locator('#save-reset').click();assert page.locator('#sl-dirty').inner_text()=='Sem alterações'
    nav('advanced');page.locator('#save-search').fill('_gold');assert '/party/_gold' in page.locator('#save-rows').inner_text()
    page.locator('#tab-translate').click();assert page.locator('#save-studio').is_hidden();page.locator('#tab-save').click();assert page.locator('#save-studio').is_visible()
    page.set_viewport_size({'width':480,'height':900});nav('actors');assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not errors,errors
    browser.close()
print('PASS: overview, currency, actor, inventory, database, skills, switches, variables, comparison, export/reopen, reset, advanced, tabs, mobile width')
