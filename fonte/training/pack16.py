"""Pack ONNX weights for the integrated local Portuguese voices. Input is an unmodified Supertonic-3 directory."""
import sys,struct,onnx,numpy as np
from pathlib import Path
src=Path(sys.argv[1])/'onnx'
dest=Path(__file__).resolve().parents[1]/'public/tts/express'
for path in sorted(src.glob('*.onnx')):
 raw=path.read_bytes()
 graph=onnx.load_model_from_string(raw).graph
 print(path,[(m.domain,m.version) for m in onnx.load_model_from_string(raw).opset_import],flush=True)
 spans=[]
 start=0
 for tensor in graph.initializer:
  val=tensor.raw_data
  if tensor.data_type!=onnx.TensorProto.FLOAT or len(val)<1000:continue
  pos=raw.find(val[:80],start)
  if pos<0 or raw[pos:pos+len(val)]!=val:continue
  start=pos+len(val)
  f=np.frombuffer(val,dtype='<f4')
  if not np.all(np.abs(f)<65000):continue
  spans.append((pos,f.astype('<f2')))
 with (dest/(path.stem+'.ms16')).open('wb') as out:
  out.write(struct.pack('<III',0x3631534d,len(raw),len(spans)))
  for at,x in spans:out.write(struct.pack('<II',at,len(x)))
  for at,x in spans:out.write(x.tobytes())
  start=0
  for at,x in spans:
   out.write(raw[start:at]);start=at+len(x)*4
  out.write(raw[start:])
  print(len(raw),out.tell(),len(spans),flush=True)
 del graph,raw,spans
