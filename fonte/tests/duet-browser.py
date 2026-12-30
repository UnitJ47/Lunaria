"""10k end-to-end GUI benchmark: real local engine, simulated free endpoint.
Fixed fixture translations go ONLY into the intercepted network requests.
Only synthetic input is used. The private application and zip contain no mock endpoints.
"""
from playwright.sync_api import sync_playwright
import json,os,random,sys,time
from pathlib import Path
names='Alice Beatriz Clara Diana Elisa Flora Gabriela Helena Iris Joana Laura Mila Nora Olivia Paula Renata Sofia Tania Valeria Yasmin Diego Eduardo Bruno Felipe Pedro Rafael Artur Caio Dario Hugo Lucas Marco Andre Leo Jonas Victor Ricardo David Samuel Theo Julio Eric Daniel Fabio Carlos Miguel Paulo Tom Raul Nicolas'.split()
places='library/biblioteca garden/jardim park/parque river/rio market/mercado shop/loja farm/fazenda bridge/ponte beach/praia hospital/hospital school/escola station/estação square/praça castle/castelo forest/floresta lake/lago hotel/hotel museum/museu village/vila tower/torre'.split()
pairs=[
 ('Find N near the P.', 'Encontre N nas proximidades D P.'),
 ('When did N leave the P?', 'Quando N saiu D P?'),
 ('N found a lost letter outside the P yesterday.', 'Ontem N encontrou uma carta perdida do lado de fora D P.'),
 ('The dog followed N all the way from the P to our house.', 'O cachorro seguiu N desde as imediações D P até a nossa casa.'),
 ('I will wait for N by the P until the sun comes up.', 'Vou esperar por N perto D P até o amanhecer.'),
 ('Have you seen N anywhere near the P this morning?', 'Você viu N por perto D P esta manhã?'),
 ('Take this map to N and ask for directions to the P before you leave.', 'Leve este mapa para N e pergunte como chegar perto D P antes de partir.'),
 ('The lights went out while N was on the way back from the P.', 'As luzes se apagaram quando N estava voltando D P.'),
 ('Please tell N that the children have already finished decorating the street in front of the P.', 'Por favor, avise N que as crianças já terminaram de decorar a rua em frente D P.'),
 ('After the rain stopped, N finally remembered where the little red bicycle had been left near the P.', 'Quando parou de chover, N finalmente lembrou onde a bicicleta vermelha tinha ficado perto D P.')]
def fixture():
 import re
 data={}
 for name in names:
  for i,v in enumerate(places):
   place,lugar=v.split('/')
   for en,pt in pairs:
    d='da' if i in [0,5,6,7,8,10,11,12,14,18,19] else 'do'
    words=dict(N=name,P=place)
    src=re.sub(r'\b[NP]\b',lambda m:words[m[0]],en)
    words=dict(N=name,P=lugar,D=d)
    tgt=re.sub(r'\b[NPD]\b',lambda m:words[m[0]],pt)
    data[src]=tgt
 assert len(data)==10000
 lines=list(data)
 random.Random(238).shuffle(lines)
 return data,lines
data,lines=fixture()
profile=sys.argv[1] if len(sys.argv)>1 else 'mixed'
assert profile in {'mixed','offline','outage','stall'}
if len(sys.argv)>2:lines=lines[:int(sys.argv[2])]
def wrap(i,t):return 'D_TEXT '+t+' '+chr(92)+'V['+str(i+1)+']'
raw='\r\n'.join(wrap(i,t) for i,t in enumerate(lines))+'\r\n'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1366,'height':850},accept_downloads=True)
 errors=[];p.on('pageerror',lambda x:errors.append(str(x)))
 p.on('console',lambda m: print(m.text,flush=True) if m.type=='log' and m.text.startswith('PROGRESS') else None)
 p.goto('http://127.0.0.1:4173')
 p.wait_for_selector('#add:enabled')
 p.select_option('#lang','en')
 p.select_option('#textmode','local' if profile=='offline' else 'turbo')
 p.evaluate(r"""([profile,data,count])=>{
   const clock=()=>performance.now(),fetchOrig=window.fetch;
   const stats=window.duet={profile,count,calls:0,blocks:[],errors:0,accepted:0,gap:0};
   let gate=0,ts=0,prev=0,last=0;
   window.fetch=async(url,opts)=>{
    if(!String(url).includes('/api/translate-stream'))return fetchOrig(url,opts);
    if(profile==='offline')throw Error('Unexpected network request');
    const body=JSON.parse(opts.body),start=Math.max(clock(),gate);
    gate=start+500;
    const i=++stats.calls;
    const slow=profile==='stall'&&i>10;
    const wait=slow?60000:Math.max(0,start-clock())+270+((i*37)%90);
    if(!stats.firstOnlineCall)stats.firstOnlineCall=clock()-ts;
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(resolve,wait);
      opts.signal.addEventListener('abort',()=>{if(slow)stats.errors++;clearTimeout(timer);reject(new DOMException('Cancelled','AbortError'));},{once:true});
    });
    if(profile==='outage'&&i>=15){stats.errors++;return new Response('',{status:429})}
    const results=body.texts.map((text,index)=>{
      if(!(text in data)){stats.errors++;return {type:'result',index,result:{error:'unknown fixture'}};}
      return {type:'result',index,result:{service:'Online simulado',text:data[text]}};
    });
    return new Response(results.map(x=>JSON.stringify(x)+'\n').join('')+'{"type":"done"}\n');
   };
   const orig=TranslatorEngine.translate;
   TranslatorEngine.translate=async(texts,lang,tell,options)=>{
     if(ts)return orig(texts,lang,tell,options);
     ts=prev=last=clock();
     stats.input=texts.length;
     const out=await orig(texts,lang,(n,total,phase,src,dst,m)=>{
       tell(n,total,phase,src,dst,m);
       if(!src)return;
       const now=clock();
       if(!stats.first)stats.first=now-ts;
       else stats.gap=Math.max(stats.gap,now-last);
       last=now;stats.accepted++;
       stats.counters=m;
       if(!stats.meter&&m.local&&m.online&&Number(document.querySelector('#segments-rate').textContent.replace(',','.'))>0&&TranslatorEngine.activity.online&&TranslatorEngine.activity.local){
        stats.meter=document.querySelector('#segments-rate').textContent;
        stats.activity=TranslatorEngine.activity;
       }
       if(!stats.firstLocal&&m.local)stats.firstLocal=now-ts;
       if(n%1000===0||n===total){
        const sec=+( (now-prev)/1000 ).toFixed(3);
        stats.blocks.push(sec);prev=now;console.log('PROGRESS '+n+' '+sec+' s '+JSON.stringify(m));
       }
     },options);
     stats.seconds=+((clock()-ts)/1000).toFixed(3);
     stats.rejected=[...out].filter(([t,v])=>MosaicoSentinel.issue(t,v,{lang:'en'},GuardatextoCore)?.kind==='invalid').slice(0,6);
     stats.inOrder=Array.from(out.keys()).every((v,i)=>v===texts[i]);
     return out;
   };
 }""",[profile,data,len(lines)])
 p.set_input_files('#files',{'name':'amostra.txt','mimeType':'text/plain','buffer':raw.encode()})
 p.wait_for_selector('#start-batch:enabled')
 start=time.monotonic();p.click('#start-batch')
 p.wait_for_selector('.job[data-status=done],.job[data-status=error]',timeout=310000)
 elapsed=time.monotonic()-start
 stats=p.evaluate('window.duet')
 stats.update(duration=round(elapsed,3),version=p.title())
 print(json.dumps(stats,ensure_ascii=False),flush=True)
 assert stats['input']==stats['accepted']==len(lines) and stats['inOrder'] and stats['counters']['cached']==0,stats
 if p.locator('.job').get_attribute('data-status')!='done':
  p.get_by_text('Detalhes',exact=True).first.click()
  print(p.locator('.job').inner_text()[:1200])
  raise AssertionError('file not exported')
 assert not stats['rejected'] and sum(stats['counters'].values())==len(lines)
 if profile=='offline':assert not stats['calls'] and stats['counters']['local']==len(lines)
 if profile in ('outage','stall') and len(lines)==10000:assert stats['errors'] and stats['counters']['local'] and stats['counters']['online']
 elif profile=='mixed':assert stats['counters']['online'] and stats['counters']['local'] and not stats['errors']
 with p.expect_download() as dl:p.locator('.job').get_by_text('Baixar',exact=True).click()
 out=Path(dl.value.path()).read_bytes().decode()
 rows=out.split('\r\n')
 assert '�' not in out
 assert len(rows)==len(lines)+1 and not rows[-1] and dl.value.suggested_filename=='amostra.txt'
 for i,row in enumerate(rows[:-1]):
  assert row.startswith('D_TEXT ') and row.endswith(' '+chr(92)+'V['+str(i+1)+']') and row.split(' ',1)[1].rsplit(' ',1)[0].strip(),(i,row)
 assert not errors,errors
 print('PASS',len(lines),'trechos, contagem, nome, ordem, comandos, variáveis, CRLF e download verificados')
 b.close()
