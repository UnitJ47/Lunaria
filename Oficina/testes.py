from oficina import *
import pickle,plistlib,bz2
def check(raw,val='72'):
 fmt,rows,_=process(raw,{})
 _,_,out=process(raw,{'0':val})
 _,new,_=process(out,{})
 assert new[0][1]==val and rows[1:]==new[1:],new
 print(fmt,'OK')
data=b'{"gold":12,"name":"Test"}'
for raw in [data,gzip.compress(data),zlib.compress(data),bz2.compress(data),b'[Player]\r\ngold=12\r\nname=Rock\r\n',plistlib.dumps({'gold':12},fmt=plistlib.FMT_BINARY)]: check(raw)
db=sqlite3.connect(':memory:');db.execute('create table player(id integer primary key,gold integer)');db.execute('insert into player values(1,20)');db.commit();check(db.serialize())
for name,body in [('save.json',data)]+[('log',pickle.dumps(({'store.gold':15,'store.trust':True},[]),protocol=v)) for v in (2,4,5)]:
 f=io.BytesIO()
 with zipfile.ZipFile(f,'w') as z:z.writestr(name,body)
 check(f.getvalue(),'12000')
payload=b'TCSO'+bytes([0,4])+bytes(4)+b'\0\1x'+bytes(4)+b'\0\4gold\0'+struct.pack('>d',1)+b'\0'
check(b'\x00\xbf'+struct.pack('>I',len(payload))+payload,'72.0')
