"""With Mosaico on localhost, check the voice UI, persistence and real audio."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
    p=b.new_page(viewport={'width':1450,'height':960})
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') and not r.url.startswith('http://127.0.0.1:4173/') else None)
    p.goto('http://127.0.0.1:4173/')
    p.click('#tab-reader')
    assert p.locator('#voice-select option').count()==18
    assert p.locator('#voice-mood').is_enabled() and p.locator('#voice-detail').is_disabled()
    p.select_option('#voice-select','local:Lia')
    p.select_option('#voice-mood','whisper')
    p.select_option('#voice-detail','3')
    p.reload()
    p.click('#tab-reader')
    assert p.input_value('#voice-mood')=='whisper' and p.input_value('#voice-detail')=='3'
    assert p.input_value('#voice-select')=='local:Lia'
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    p.goto('http://127.0.0.1:4173/tts/tokenizer.json')
    p.evaluate("window.probe=new Worker('/tts/speech.mjs',{type:'module'})")
    for name,mood in zip('F1 F2 F3 F4 F5 M1 M2 M3 M4 M5 J1 J2'.split(),
                          'whisper plain natural natural plain sigh plain laugh breath plain breath plain'.split()):
        result=p.evaluate("""([name,mood])=>new Promise((resolve,reject)=>{
          probe.onerror=e=>reject(new Error(e.message));
          probe.onmessage=({data:d})=>{
            if(d.error) return reject(new Error(d.error));
            const x=d.wave;
            if(!x||!x.every(Number.isFinite))return reject(new Error('empty or non-finite output'));
            resolve([x.length, Math.sqrt(x.reduce((a,v)=>a+v*v,0)/x.length)]);
          };
          probe.postMessage({epoch:0,voice:'exp_'+name,id:1,text:'Vamos descobrir o que vem depois?',steps:4,rate:1,mood});
        })""",[name,mood])
        print(name,mood,result)
        assert 16000<result[0]<44100*14 and .002<result[1]<.7
    assert not errors,errors
    b.close()
    print('PASS 12 local expressive profiles, category controls, playback settings and finite audio')
