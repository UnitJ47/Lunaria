"""Time the shipped local model after warmup, fixed mix of unique EN lines. No shortcuts or HTTP translation."""
import os,json,sys
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1280,'height':800})
 p.on('pageerror',lambda e:print('error',e));p.on('console',lambda m: print(m.text,flush=True) if m.type=='log' else None)
 p.goto('http://127.0.0.1:4173')
 n=int(sys.argv[1]) if len(sys.argv)>1 else 1152
 r=p.evaluate(r"""async n=>{
  const cap=TranslatorEngine.capacity,opts={offline:true,fresh:true};
  const sentences=[
   'Find page N.',
   'Go to room N.',
   'Take N apples and open the door.',
   'The girl found N small flowers by the river and gave them to her best friend.',
   'There were N books about animal friends on a distant island in the middle of the ocean. The children wanted to read them all before the festival.',
   'On the morning of the summer fair, the mayor asked our friends to collect N baskets of pears from the trees outside the village and take them to the market. They left before sunrise and followed the path beside the lake.'
  ];
  const data=Array.from({length:n},(_,i)=>sentences[i%6].replace('N',String(i+1001)));
  await TranslatorEngine.translate(Array.from({length:cap*16},(_,i)=>'Warm the oven for '+i+' minutes.'),'en',()=>{},opts);
  const start=performance.now(),sections=[];let prev=0,words=0,prevWords=0;
  const out=await TranslatorEngine.translate(data,'en',(done,total,s,src)=>{
   if(!src)return;
   words+=src.split(/\s+/).length;
   if(done%(n/4)===0){const t=(performance.now()-start)/1000;
    const row={done,seconds:+(t-prev).toFixed(3),words:words-prevWords,wpm:Math.round((words-prevWords)*60/(t-prev))};
    console.log(JSON.stringify(row)); sections.push(row);prev=t;prevWords=words;}
  },opts);
  const seconds=+( (performance.now()-start)/1000 ).toFixed(3);
  return {cap,n,seconds,words,wpm:Math.round(words*60/seconds),sections,complete:data.every(t=>!!out.get(t)),sample:out.get(data[2])};
 }""",n)
 print(json.dumps(r,ensure_ascii=False))
 assert r['complete']
 b.close()
