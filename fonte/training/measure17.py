"""Extract learning targets from FLEURS pt_br. Keep source audio out of the app.
Usage: python measure17.py folder-of-parquets [validation|test|train ...]
Use a different output folder from the application distribution.
"""
import numpy as np, parselmouth as pm, soundfile as sf, pyarrow.parquet as pq
from pathlib import Path
import sys,json,time,io,concurrent.futures,hashlib
def targets(row):
    x,sr=sf.read(io.BytesIO(row['audio']['bytes']),dtype='float64')
    assert sr==16000 and x.ndim==1
    step=160
    # Keep a small margin around active speech. Relative pitch and energy,
    # never absolute pitch or speaker embeddings.
    levels=np.sqrt(np.mean(np.square(x[:len(x)//step*step].reshape(-1,step)),1)+1e-12)
    top=np.percentile(levels,91)
    active=np.flatnonzero(levels>top*.09)
    if len(active)<75 or top<.00005:return
    lo=active[0];hi=active[-1]+1
    audio=x[step*lo:step*hi]
    f=pm.Sound(audio,sr).to_pitch_ac(time_step=.015,pitch_floor=71,pitch_ceiling=465,very_accurate=False)
    freq=f.selected_array['frequency']
    if (freq>0).mean()<.24:return
    base=np.median(freq[freq>0])
    db=20*np.log10(levels[lo:hi]/top)
    med=np.percentile(db,65)
    semis=12*np.log2(np.maximum(1,freq)/base)
    bins=[]
    for a,b in zip(np.array_split(semis,10),np.array_split(db,10)):
        a=a[(a>=-8)&(a<=8)]
        bins.append([round(float(np.median(a)),4) if len(a)>=3 else None, round(float(np.mean(np.clip(b-med,-18,9))),4)])
    text=row['raw_transcription'].strip()
    if sum(x[0] is None for x in bins)>2 or len(text)<10: return
    return [int(row['id']),text,round((hi-lo)*.01,2),bins]
if __name__=='__main__':
    folder=Path(sys.argv[1])
    for split in sys.argv[2:] or ['train','validation','test']:
        path=folder/(split+'.parquet')
        data=pq.ParquetFile(path)
        start=time.time()
        print(split,data.metadata.num_rows,flush=True)
        n=0
        with concurrent.futures.ProcessPoolExecutor(max_workers=5) as pool, (folder/(split+'.rows')).open('w') as fo:
            for batch in data.iter_batches(batch_size=48,columns=['id','audio','raw_transcription']):
                for row in pool.map(targets,batch.to_pylist(),chunksize=2):
                    if row:
                        fo.write(json.dumps(row,ensure_ascii=False)+'\n')
                        n+=1
        print('accepted',n,'seconds',round(time.time()-start,2),flush=True)
