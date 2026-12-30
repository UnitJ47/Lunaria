"""Optional local Comic Vision service. Models download on first run; images stay local."""
import io, json, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForObjectDetection
import torch

MODEL="ogkalu/comic-text-and-bubble-detector"
processor=AutoImageProcessor.from_pretrained(MODEL, trust_remote_code=False)
model=AutoModelForObjectDetection.from_pretrained(MODEL, trust_remote_code=False).eval()
lock=threading.Lock()
def detect(raw):
    im=Image.open(io.BytesIO(raw)).convert("RGB")
    if im.width*im.height>25_000_000: raise ValueError("Imagem grande demais")
    with lock, torch.inference_mode():
        output=model(**processor(images=im,return_tensors="pt"))
        result=processor.post_process_object_detection(output,threshold=.45,target_sizes=torch.tensor([[im.height,im.width]]))[0]
    return {"width":im.width,"height":im.height,"boxes":[{"label":int(label),"score":float(score),"rect":[float(v) for v in box]} for label,score,box in zip(result["labels"],result["scores"],result["boxes"]) if int(label)==0]}
class Handler(BaseHTTPRequestHandler):
    def send_json(self,status,data):
        raw=json.dumps(data).encode()
        self.send_response(status); self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(raw)));self.end_headers();self.wfile.write(raw)
    def do_POST(self):
        if self.path!="/detect" or self.headers.get("X-Mosaico-Vision")!="local": return self.send_json(403,{"error":"Requisição inválida"})
        try:
            n=int(self.headers.get("Content-Length","0"))
            if not 0<n<=24*1024*1024: raise ValueError("Tamanho inválido")
            self.send_json(200,detect(self.rfile.read(n)))
        except Exception as e: self.send_json(500,{"error":str(e)[:300]})
if __name__=="__main__":
    print("Comic Vision pronto em 127.0.0.1:17883",flush=True)
    ThreadingHTTPServer(("127.0.0.1",17883),Handler).serve_forever()
