from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 p=b.new_page();p.on('pageerror',lambda e: print(str(e)[:230]));p.on('console',lambda m:print(m.text[:160]) if m.type=='error' else None)
 p.goto(os.getenv('TESTURL','http://127.0.0.1:4173/tts/tokenizer.json'))
 p.evaluate('''()=>{window.w=new Worker('/tts/speech.mjs',{type:'module'});}''')
 for name in sorted(os.listdir(os.path.join(os.path.dirname(__file__),"../public/tts"))):
  if name.endswith('.bin'):
   print(name,p.evaluate("""name=>new Promise((resolve,reject)=>{
    const time=performance.now();w.onerror=e=>resolve('worker error '+e.message);w.onmessage=({data:{wave,error}})=>{resolve(error||[wave.length,Math.max(...wave.slice(0,45000)),Math.round(performance.now()-time)])};
    w.postMessage({id:1,epoch:0,text:"Olá! Tudo bem?",voice:name,rate:1});setTimeout(()=>resolve('timeout'),60000);
   })""",name[:-4]),flush=True)
 b.close()
