from PIL import Image
import glob,zipfile
z=zipfile.ZipFile(glob.glob("upload/*cbz")[0])
for i,f in enumerate(sorted(k for k in z.namelist() if k.endswith('jpg')),1):
 b=z.read(f);open(f'scan/img/{i}.jpg','wb').write(b)
 im=Image.open(f'scan/img/{i}.jpg');print(i,im.size)
 im.thumbnail((1150,830));im.save(f'scan/thumb/{i}.jpg',quality=88)
