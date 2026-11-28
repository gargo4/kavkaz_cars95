import sys, json, io, numpy as np
sys.path.insert(0,'/home/claude/models')
from glb import read
from comps import acc
from PIL import Image
for path in sys.argv[1:]:
    j,b=read(path)
    print('='*20, path, f'{len(b)/1e6:.1f}MB')
    print('asset', json.dumps(j['asset'].get('extras',{}),ensure_ascii=False))
    print('ext', j.get('extensionsUsed'))
    tri=0
    for me in j['meshes']:
        for p in me['primitives']:
            if 'indices' in p: tri+=j['accessors'][p['indices']]['count']//3
    print('nodes',len(j['nodes']),'meshes',len(j['meshes']),'prims',sum(len(m['primitives']) for m in j['meshes']),'mats',len(j.get('materials',[])),'imgs',len(j.get('images',[])),'tris',tri)
    sizes=[]
    for im in j.get('images',[]):
        if 'bufferView' in im:
            bv=j['bufferViews'][im['bufferView']]; o=bv.get('byteOffset',0)
            sizes.append(Image.open(io.BytesIO(b[o:o+bv['byteLength']])).size[0])
    print('img sizes',sizes)
    names=[n.get('name','') for n in j['nodes']]
    print('node names:', names[:80])
    print('mats:', [m.get('name') for m in j.get('materials',[])])
