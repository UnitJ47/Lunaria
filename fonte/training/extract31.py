"""python extract31.py livro.pdf raw31.json. Requer Lunária aberta e Playwright."""
import os,sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None,args=['--disable-dev-shm-usage','--disable-gpu'])
 p=b.new_page()
 p.goto("http://127.0.0.1:4173/")
 p.evaluate("""()=>{let i=document.createElement('input');i.type='file';i.id='trainingFile';document.body.append(i)}""")
 p.set_input_files('#trainingFile',sys.argv[1])
 count=p.evaluate("""async()=>{window.doc31=await Reader15.openPDF(document.getElementById('trainingFile').files[0]);return doc31.numPages}""")
 pages=[]
 for start in range(0,count,100):
    pages.extend(p.evaluate("""async start=>{const out=[];for(let i=start;i<Math.min(doc31.numPages,start+100);i++){out.push((await doc31.inspect(i)).raw);await doc31.release(i)}return out}""",start))
 Path(sys.argv[2]).write_text(json.dumps(pages),encoding='utf8')
 b.close()
