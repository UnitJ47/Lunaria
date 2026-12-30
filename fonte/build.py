"""Build a portable, self-contained Windows x64 application using vendored Go packages."""
import os,subprocess,sys,shutil,hashlib
from pathlib import Path
from restaurar_recursos import restore,go
root=Path(__file__).resolve().parent
restore()
def run(cmd,windows=False):
    env=dict(os.environ)
    if windows:env.update(GOOS='windows',GOARCH='amd64',CGO_ENABLED='0',GOAMD64='v1')
    subprocess.run([go(),*cmd],check=True,cwd=root,env=env)
archive=root/'bundle.pack'
if '--reuse' not in sys.argv or not archive.is_file():
    run(['run','-mod=vendor','-buildvcs=false','-tags=noasm','./cmd/pack','public',archive.name])
if '--assets' in sys.argv:
    sys.exit(0)
stub=root/'cmd/upgrade/stub/windows.bin'
tmp=root/'Lunaria_33_Windows_x64.tmp'
program=tmp.with_suffix('.exe')
args=['build','-mod=vendor','-buildvcs=false','-trimpath']
try:
    run([*args,'-ldflags=-s -w','-o',str(stub),'.'],True)
    h=hashlib.sha256()
    with tmp.open('wb') as out:
        for path in [stub,archive]:
            with path.open('rb') as f:
                while chunk:=f.read(1024*1024):
                    h.update(chunk)
                    out.write(chunk)
    tmp.replace(program)
    print(program,program.stat().st_size,h.hexdigest(),flush=True)
    if '--update' in sys.argv:
        import json
        (stub.parent/'delta').mkdir(exist_ok=False)
        delta=stub.parent/'delta'
        names=[]
        for f in sorted((root/'public').rglob('*')):
            if f.is_file():
                names.append(f.relative_to(root/'public').as_posix())
        (stub.parent/'files.txt').write_bytes(('\n'.join(names)+'\n').encode())
        for n in json.loads((root/'delta.json').read_text('utf-8')):
            src=root/'public'/n
            assert src.resolve().is_relative_to((root/'public').resolve()) and n in names
            (delta/n).parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(src,delta/n)
        run([*args,'-tags=noasm','-ldflags=-s -w -X main.targetHash='+h.hexdigest(),'-o','Atualizar_Mosaico_18.exe','./cmd/upgrade'],True)
finally:
    if 'delta' in globals() and (stub.parent/'files.txt').is_file() and '--update' in sys.argv:
        if '--keep-stub' not in sys.argv:
            shutil.rmtree(delta)
            (stub.parent/'files.txt').unlink()
    if '--keep-stub' not in sys.argv:stub.unlink(missing_ok=True)
    tmp.unlink(missing_ok=True)
