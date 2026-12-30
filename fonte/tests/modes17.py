"""Exercise real slideshow-independent speech, audio switches and clean stop."""
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--disable-dev-shm-usage'])
 p=b.new_page(viewport={'width':1340,'height':938});p.set_default_timeout(60000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') and not r.url.startswith('http://127.0.0.1:') else None)
 p.add_init_script("""window.started=[];window.sent=[];
 const forward=Worker.prototype.postMessage;
 Worker.prototype.postMessage=function(d,...opts){if(d.voice&&d.text)sent.push([d.voice,d.text,d.rate,d.mood]);return forward.call(this,d,...opts)};
 const start=AudioBufferSourceNode.prototype.start;
 AudioBufferSourceNode.prototype.start=function(...a){
 const wave=this.buffer.getChannelData(0);
 started.push([this.buffer.sampleRate,this.buffer.duration,this.playbackRate.value,
 wave.every(Number.isFinite),Math.max(...wave.subarray(0,44000))]);return start.apply(this,a)};""")
 p.goto('http://127.0.0.1:4173/')
 p.click('#tab-reader')
 p.set_input_files('#readerfile',{'name':'Uma aventura.txt','mimeType':'text/plain','buffer':'A Dra. Ana viu a lua às 20h30.\n\nAs duas meninas voltaram para casa.'.encode()})
 p.wait_for_function("!document.getElementById('readplay').disabled")
 p.click('#readplay')
 p.wait_for_function('started.length===1')
 p.click('#readpause')
 p.click('#readplay')
 p.wait_for_function("document.getElementById('reader-status').textContent.includes('concluída')")
 print(p.evaluate('[started,sent]'))
 assert p.evaluate("sent[0][1].includes('vinte horas e trinta minutos')&&started.length===2")
 assert '20h30' in p.locator('#booktext').inner_text()
 for i,(id,mood,rate,hz) in enumerate([('br_faber','whisper',1,22050),('br_cadu','laugh',1.5,22050),('br_jeff','natural',1,24000),('pm_alex','sigh',1,24000),('exp_J1','plain',2,44100),('exp_J2','natural',.75,44100)]):
  p.select_option('#voice-select','local:'+({'exp_J1':'Lia','exp_J2':'Leo'}.get(id,id)))
  p.select_option('#voice-mood',mood)
  p.evaluate('r=>document.getElementById("readrate").value=r',rate)
  p.click('#samplevoice')
  p.wait_for_function('n=>started.length>=n',arg=i+3)
  x=p.evaluate('started.at(-1)')
  print(i,id,mood,rate,x,p.evaluate('sent.at(-1)'))
  assert x[0]==hz and x[1]>.5 and x[2]==1 and x[3] and x[4]>.001
  p.click('#readstop')
 assert not errors,errors
 b.close()
 print('PASS real book, punctuation, original content, changing voices, pause and resume, 3 sample rates')
