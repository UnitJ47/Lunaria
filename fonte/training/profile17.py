"""Mix Portuguese Kokoro style matrices, originally released under Apache-2.0."""
from pathlib import Path
import numpy as np
root=Path(__file__).resolve().parents[1]/'public'/'tts'
a,b,c=[np.fromfile(root/(k+'.bin'),'<f4') for k in ('pm_alex','pm_santa','pf_dora')]
assert a.size==b.size==c.size==510*256
(a*.46+b*.39+c*.15).astype('<f4').tofile(root/'pm_jeff.bin')
