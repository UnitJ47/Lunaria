from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import webbrowser,json,os,base64
from oficina import process,require,MAX
os.chdir(Path(__file__).resolve().parent/'dist')
class Handler(SimpleHTTPRequestHandler):
 extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.mjs':'text/javascript','.wasm':'application/wasm'}
 def do_POST(self):
  if self.path!='/oficina' or self.headers.get('Origin')!=url or self.headers.get('Host')!=url[7:] or self.headers.get('Content-Type')!='application/json':return self.send_error(403)
  try:
   n=int(self.headers['Content-Length']);require(0<n<50*1024**2)
   req=json.loads(self.rfile.read(n));b=base64.b64decode(req['file'],validate=True);c=req['changes']
   fmt,rows,out=process(b,c)
   require(rows,'Não encontrei campos editáveis nesta variante.')
   require(all(str(int(k))==k and 0<=int(k)<len(rows) for k in c))
   if c:
    _,after,_=process(out,{})
    require(len(after)==len(rows) and all(a[0]==r[0] and (str(i) in c or a==r) for i,(a,r) in enumerate(zip(after,rows))),'A conferência falhou.')
    for k,v in c.items():
     got=after[int(k)][1]
     if got!=v:
      from decimal import Decimal
      require(Decimal(got)==Decimal(v),'O valor gravado não corresponde ao pedido.')
    result={'output':base64.b64encode(out).decode()}
   else:result={'fmt':fmt,'rows':rows}
  except Exception as e:result={'error':str(e)[:190] or 'Variante incompatível.'}
  body=json.dumps(result).encode();self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
if __name__=='__main__':
 try:server=ThreadingHTTPServer(('127.0.0.1',4291),Handler)
 except OSError:server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
 url='http://127.0.0.1:'+str(server.server_port)
 print('Abra',url,'e mantenha esta janela aberta.')
 webbrowser.open(url);server.serve_forever()
