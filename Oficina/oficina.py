import io,zipfile,pickletools,struct,math,re,sqlite3,gzip,json,zlib
MAX=32*1024**2
def require(test,msg='Estrutura não suportada ou incompleta.'):
 if not test: raise ValueError(msg)
def cast(old,s):
 if type(old)==bool:
  require(s in ('true','false'),'Use true ou false.')
  return s=='true'
 v=type(old)(s)
 require(not isinstance(v,float) or math.isfinite(v))
 return v
def sql(b,changes):
 db=sqlite3.connect(':memory:')
 try:
  db.deserialize(b)
  db.execute('pragma trusted_schema=off')
  db.execute('pragma foreign_keys=on')
  db.set_progress_handler(lambda:1 if __import__('time').monotonic()>deadline else 0,10000)
  deadline=__import__('time').monotonic()+12
  require(not db.execute("select 1 from sqlite_master where type='trigger'").fetchone(),'Bancos com gatilhos exigem um editor específico.')
  quote=lambda s:'"'+s.replace('"','""')+'"'
  fields=[];updates=[]
  for _,name,kind,_,wr,_ in db.execute('pragma main.table_list'):
   if kind!='table' or wr or name.startswith('sqlite_'):continue
   t=quote(name)
   cols=[r[1] for r in db.execute('pragma table_xinfo('+t+')') if not r[5] and not r[6]]
   if not cols or any(r[1].lower()=='_rowid_' for r in db.execute('pragma table_xinfo('+t+')')):continue
   for row in db.execute('select _rowid_,'+','.join(map(quote,cols))+' from '+t+' order by _rowid_'):
    for col,v in zip(cols,row[1:]):
     if type(v) not in (str,int,float):continue
     key=str(len(fields));fields.append([f'{name} / {row[0]} / {col}',str(v)])
     if key in changes:updates.append(('update '+t+' set '+quote(col)+'=? where _rowid_=?',(cast(v,changes[key]),row[0])))
     require(len(fields)<=80000,'Mais de 80 mil campos.')
  for q,args in updates:require(db.execute(q,args).rowcount==1)
  db.commit()
  require(db.execute('pragma integrity_check').fetchone()==('ok',))
  return 'SQLite',fields,db.serialize() if changes else b
 finally:db.close()
def renpy(b,changes):
 z=zipfile.ZipFile(io.BytesIO(b))
 require(len(z.infolist())<=128 and sum(i.file_size for i in z.infolist())<=MAX)
 require(z.namelist().count('log')==1,'ZIP sem log do Ren’Py.')
 data=bytearray(z.read('log'));fields=[];key=None;patches=[];frame=None;frames={}
 for op,arg,pos in pickletools.genops(data):
  name=op.name
  if name=='FRAME':
   frame=pos;frames[pos]=arg;continue
  if frame is not None and pos>=frame+9+frames[frame]:frame=None
  if name in ['MEMOIZE','BINPUT','LONG_BINPUT','PUT']:continue
  if key and name in ('BININT','BININT1','BININT2','BINFLOAT','NEWTRUE','NEWFALSE','SHORT_BINUNICODE','BINUNICODE'):
   require(len(fields)<80000);idx=str(len(fields));v=True if name=='NEWTRUE' else False if name=='NEWFALSE' else arg
   fields.append([key+' · #'+str(len(fields)+1),json.dumps(v) if type(v)==bool else str(v)])
   if idx in changes:
    val=cast(v,changes[idx])
    if type(v)==bool:data[pos]=136 if val else 137
    elif type(v)==str:
     raw=val.encode()
     end=pos+(2 if name=='SHORT_BINUNICODE' else 5)+len(v.encode())
     patches.append((pos,end,b'X'+struct.pack('<I',len(raw))+raw,frame))
    elif name=='BINFLOAT':struct.pack_into('>d',data,pos+1,val)
    else:
     require(-2147483648<=val<=2147483647,'Use um inteiro de 32 bits.')
     patches.append((pos,pos+{'BININT':5,'BININT1':2,'BININT2':3}[name],b'J'+struct.pack('<i',val),frame))
   key=None
  else:key=arg if type(arg)==str and re.fullmatch(r'store(?:\.[\w]+)+',arg) else None
 out=io.BytesIO()
 if changes:
  for start,end,raw,f in patches:
   if f is not None:frames[f]+=len(raw)-(end-start)
  for start,size in frames.items():struct.pack_into('<Q',data,start+1,size)
  parts=[];last=0
  for start,end,raw,f in patches:
   parts.extend((data[last:start],raw));last=end
  parts.append(data[last:]);data=b''.join(parts)
  with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as dest:
   for i in z.infolist():dest.writestr(i.filename,data if i.filename=='log' else z.read(i))
 return 'Ren’Py · variáveis diretas. Jogos com assinatura podem recusar a cópia.',fields,out.getvalue() if changes else b
def flash(b,changes):
 data=bytearray(b);fields=[];pos=16
 def take(n):
  nonlocal pos
  pos+=n;require(pos<=len(data));return data[pos-n:pos]
 def string():return take(int.from_bytes(take(2),'big')).decode()
 string();require(take(4)==bytes(4),'Apenas SOL AMF0.')
 def read(path):
  tag=take(1)[0]
  if tag==3 or tag==8:
   if tag==8:take(4)
   while data[pos:pos+3]!=b'\0\0\t':read(path+'/'+string())
   take(3);return
  if tag==10:
   for i in range(int.from_bytes(take(4),'big')):read(path+'/'+str(i))
   return
  if tag in (5,6):return
  if tag==0:v=struct.unpack('>d',take(8))[0]
  elif tag==1:v=bool(take(1)[0])
  elif tag==2:v=string()
  else:raise ValueError('Tipo AMF0 não suportado.')
  require(len(fields)<80000);k=str(len(fields));fields.append([path,json.dumps(v) if tag==1 else str(v)])
  if k in changes:
   x=cast(v,changes[k])
   if tag==0:struct.pack_into('>d',data,pos-8,x)
   elif tag==1:data[pos-1]=int(x)
   else:
    raw=x.encode();require(len(raw)==len(v.encode()),'Mantenha o tamanho UTF-8.');data[pos-len(raw):pos]=raw
 while pos<len(data):read(string());require(take(1)==b'\0')
 return 'Flash SOL · AMF0',fields,bytes(data)
def process(b,c,depth=0):
 require(depth<3 and len(b)<=MAX)
 if b.startswith(b'SQLite format 3\0'):return sql(b,c)
 if b.startswith(b'PK\x03\x04'):return wrapped(b,c,depth)
 if b.startswith(b'bplist00') or b'<plist' in b[:300]:return structured(b,c,True)
 if b.lstrip().startswith((b'{',b'[')):
  try:return structured(b,c)
  except json.JSONDecodeError:
   require(re.match(rb'\s*\[[^\r\n]+\][ \t]*[\r\n]',b),'JSON inválido.')
 if b.startswith(b'BZh'):
  import bz2
  d=bz2.BZ2Decompressor();raw=d.decompress(b,max_length=MAX+1)
  require(d.eof and not d.unused_data)
  fmt,rows,out=process(raw,c,depth+1)
  return 'BZip2 / '+fmt,rows,bz2.compress(out) if c else b
 if b[6:10]==b'TCSO':return flash(b,c)
 if b.startswith(b'\x1f\x8b') or (len(b)>2 and b[0]==120 and int.from_bytes(b[:2],'big')%31==0):
  gz=b[0]==31;d=zlib.decompressobj(31 if gz else 15);raw=d.decompress(b,MAX+1)
  require(d.eof and not d.unused_data)
  fmt,rows,out=process(raw,c,depth+1)
  return ('GZip / ' if gz else 'Zlib / ')+fmt,rows,(gzip.compress if gz else zlib.compress)(out)
 txt=b.decode('utf8');require('\0' not in txt);rows=[]
 def sub(m):
  require(len(rows)<80000);k=str(len(rows));rows.append([m[1].strip(),m[2]])
  val=c.get(k,m[2]);require(val.strip() and not re.search(r'[;#\r\n\0]',val))
  return m[1]+val
 out=re.sub(r'(?m)^([ \t]*[\w. -]+[ \t]*[=:][ \t]*)([^\r\n;#]+)',sub,txt)
 return 'Texto · chave e valor',rows,out.encode()

def structured(b,c,plist=False):
 import plistlib
 def pairs(items):
  d=dict(items);require(len(d)==len(items),'JSON com chaves repetidas.');return d
 root=plistlib.loads(b) if plist else json.loads(b.decode('utf-8-sig'),object_pairs_hook=pairs)
 require(isinstance(root,(dict,list)))
 rows=[]
 def visit(obj,prefix):
  for k,v in (obj.items() if isinstance(obj,dict) else enumerate(obj)):
   if k in ('@','@a','@c','@r'):continue
   name=prefix+str(k)
   if isinstance(v,(dict,list)):visit(v,name+' / ')
   elif type(v) in (str,bool,float,int):
    require(len(rows)<80000)
    i=str(len(rows));rows.append([name,json.dumps(v) if type(v)==bool else str(v)])
    if i in c:obj[k]=cast(v,c[i])
 visit(root,'')
 if plist:return 'Apple plist',rows,plistlib.dumps(root,fmt=plistlib.FMT_BINARY if b.startswith(b'bplist') else plistlib.FMT_XML,sort_keys=False) if c else b
 return 'JSON',rows,json.dumps(root,ensure_ascii=False,allow_nan=False).encode('utf-8-sig' if b.startswith(bytes.fromhex('efbbbf')) else 'utf8') if c else b

def wrapped(b,c,depth):
 z=zipfile.ZipFile(io.BytesIO(b))
 names=z.namelist()
 require(len(names)<=128 and len(set(names))==len(names) and sum(i.file_size for i in z.infolist())<=MAX)
 if 'log' in names:return renpy(b,c)
 matches=[n for n in names if n.lower().endswith(('.json','.ini','.plist','.sqlite','.txt','.es3','.dat','.sav'))]
 require(len(matches)==1,'Use ZIP com um único arquivo de dados reconhecido.')
 name=matches[0];fmt,rows,d=process(z.read(name),c,depth+1)
 out=io.BytesIO()
 if c:
  with zipfile.ZipFile(out,'w') as w:
   w.comment=z.comment
   for i in z.infolist():w.writestr(i,d if i.filename==name else z.read(i))
 return 'ZIP / '+fmt,rows,out.getvalue() if c else b
