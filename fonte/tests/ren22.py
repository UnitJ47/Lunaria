import pickle,zipfile,subprocess,pathlib,tempfile
with tempfile.TemporaryDirectory() as tmp:
 for proto in [2,3,4,5]:
  root={'store.gold':15,'store.ana':{'love':12,'name':'Ana','friends':[True,3.75]},'store._secret':2,'store.large':2**38,'store.many':list(range(24000))}
  file=pathlib.Path(tmp)/'1-1-LT1.save'
  with zipfile.ZipFile(file,'w',zipfile.ZIP_DEFLATED) as z:
   z.writestr('log',pickle.dumps((root,{'rollback':True}),protocol=proto));z.writestr('extra_info','keep');z.writestr('signatures','test')
  subprocess.run(['node','-e',"""require('./renpy.js');const fs=require('fs');(async()=>{
    const path=process.argv[1],raw=fs.readFileSync(path),s=await RenSave.decode(raw);
    if(!s.signed||s.data['store._secret']!==undefined||await s.encode(s.data)!==raw)throw Error();
    Object.assign(s.data,{'store.gold':12000,'store.ana["name"]':'João','store.ana["friends"][0]':false,'store.ana["friends"][1]':4.75,'store.large':-2**40,'store.many[23999]':33});
    const out=await s.encode(s.data),r=await RenSave.decode(out);
    if(JSON.stringify(s.data)!==JSON.stringify(r.data))throw Error('diff');
    fs.writeFileSync(path+'.out',out)
  })()""".replace('-2**40','-(2**40)'),str(file)],check=True)
  with zipfile.ZipFile(str(file)+'.out') as z:
   assert z.read('extra_info')==b'keep' and not z.testzip()
   # Only load a fixture created inside this test.
   result,other=pickle.loads(z.read('log'))
   root['store.gold']=12000;root['store.ana'].update(name='João',friends=[False,4.75]);root['store.large']=-(2**40);root['store.many'][-1]=33
   assert result==root and other=={'rollback':True}
   print(proto,'OK')
