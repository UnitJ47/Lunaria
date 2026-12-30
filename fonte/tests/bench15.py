from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 t=b.new_page()
 t.on('console',lambda m:print(m.text[:260]) if m.type=='error' else None)
 t.goto('http://127.0.0.1:'+sys.argv[1]+'/tts/tokenizer.json')
 print(t.evaluate("()=>{window.w=new Worker('/tts/speech.mjs',{type:'module'});return crossOriginIsolated}"))
 for v in sys.argv[2:]:
  for i in range(6):
   print(v,t.evaluate("""voice=>new Promise(resolve=>{
     const start=performance.now();
     w.onerror=e=>resolve(e.message)
     w.onmessage=({data:d})=>resolve(d.error||[performance.now()-start,d.wave.length,Math.sqrt(d.wave.reduce((a,b)=>a+b*b,0)/d.wave.length)])
     w.postMessage({epoch:0,voice,id:1,text:'Olá! Tudo bem?',rate:1});
    })""",v))
 b.close()
