import sys, numpy as np
sys.path.insert(0,'.')
from glb import read
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def acc(j,b,i):
    a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]
    off=bv.get('byteOffset',0)+a.get('byteOffset',0); n=NC[a['type']]; dt=np.dtype(CT[a['componentType']])
    stride=bv.get('byteStride',0) or dt.itemsize*n
    raw=np.frombuffer(b,dtype=np.uint8,count=stride*(a['count']-1)+dt.itemsize*n,offset=off)
    out=np.lib.stride_tricks.as_strided(raw[:0].view(dt) if False else np.frombuffer(b,dtype=dt,count=(stride*(a['count']-1))//dt.itemsize+n,offset=off),shape=(a['count'],n),strides=(stride,dt.itemsize))
    return np.array(out)
def components(pos,idx):
    key=np.round(pos,4); _,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.ravel()
    t=inv[idx.reshape(-1,3)]
    par=np.arange(inv.max()+1)
    def f(x):
        while par[x]!=x: par[x]=par[par[x]]; x=par[x]
        return x
    for a,b_,c in t:
        ra,rb,rc=f(a),f(b_),f(c)
        par[rb]=ra; par[f(rc)]=ra
    roots=np.array([f(x) for x in range(len(par))])
    triroot=roots[t[:,0]]
    return triroot
if __name__=='__main__':
    j,b=read('in/vaz2107.glb')
    for mi in [1,3]:
        p=j['meshes'][mi]['primitives'][0]
        pos=acc(j,b,p['attributes']['POSITION']); idx=acc(j,b,p['indices']).ravel()
        tr=components(pos,idx); tri=idx.reshape(-1,3)
        ids,cnt=np.unique(tr,return_counts=True)
        print('mesh',mi,'components',len(ids))
        rows=[]
        for r,c in zip(ids,cnt):
            v=pos[np.unique(tri[tr==r])]; mn,mx=v.min(0),v.max(0)
            rows.append((c,mn,mx))
        rows.sort(key=lambda r:-r[0])
        for c,mn,mx in rows[:40]:
            sz=mx-mn; ctr=(mn+mx)/2
            print(f'{c:6d} tris  ctr {np.round(ctr,2)}  size {np.round(sz,2)}')
