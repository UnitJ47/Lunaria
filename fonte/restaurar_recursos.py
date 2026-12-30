"""Recover the packaged data without launching the Windows executable."""
from pathlib import Path
import os,json,hashlib,subprocess,shutil

def go():
    return os.environ.get('GO_BINARY','go')

def restore():
    root=Path(__file__).resolve().parent
    config=root/'recursos.json'
    if not config.exists():
        return
    meta=json.loads(config.read_text(encoding='utf-8'))
    dest=root/'public'
    todo=[name for name in meta['files'] if not (dest/name).exists()]
    if not todo:
        return
    exe=root.parent/meta['exe']
    h=hashlib.sha256()
    with exe.open('rb') as f:
        while chunk:=f.read(1024*1024):
            h.update(chunk)
    if h.hexdigest()!=meta['sha256']:
        raise ValueError('O programa não corresponde aos recursos deste pacote.')
    subprocess.run([go(),'run','-mod=vendor','-buildvcs=false','./cmd/unpack',str(exe),str(dest)],cwd=root,check=True)
    for name in todo:
        if not (dest/name).is_file():
            raise ValueError('Recurso ausente • '+name)

if __name__=='__main__':
    restore()
