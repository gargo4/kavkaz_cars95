#!/usr/bin/env python3
"""Точки для стробоскопов в решётке: луч спереди → точка и нормаль на поверхности.
python3 strobes.py  → печатает JSON для config.js и делает out/<id>_strobes.glb для проверки рендером."""
import json, sys, pathlib
import numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from glb import read
from turns import body_tris, raycast, lens, append

SPOTS = {   # (x, y) пары в решётке; зеркалятся по X
  'vaz2107': [(0.20, 0.73), (0.20, 0.62)],
  'volga':   [(0.22, 0.71), (0.22, 0.60)],
  's63':     [(0.22, 0.63), (0.45, 0.38)],
  'camry70': [(0.20, 0.71), (0.33, 0.40)],
  'niva':    [(0.20, 0.74), (0.20, 0.64)],
  'prado':   [(0.26, 0.86), (0.33, 0.52)],
}
res = {}
for cid, spots in SPOTS.items():
    j, b = read(f'out/{cid}_t.glb' if pathlib.Path(f'out/{cid}_t.glb').exists() else f'out/{cid}.glb')
    T = body_tris(j, b); pts = []; quads = []
    for (x, y) in spots:
        for sx in (1, -1):
            # пучок лучей ±3 см: решётка сквозная, одиночный луч может пройти в щель
            zs = []
            for dx in np.linspace(-0.03, 0.03, 5):
                for dy in np.linspace(-0.02, 0.02, 5):
                    h = raycast(T, np.array([x * sx + dx, y + dy, 8.0]), np.array([0, 0, -1.0]))
                    if h is not None: zs.append(h[0][2])
            if not zs: print('промах', cid, x * sx, y); continue
            zs = np.array(zs); zf = zs.max(); zf = np.median(zs[zs > zf - 0.06])   # передняя поверхность, без провалов в щели
            c = np.array([x * sx, y, zf]); n = np.array([0, 0, 1.0])
            pts.append([round(float(v), 3) for v in list(c) + list(n)])
            quads.append(lens(c, n, 0.10, 0.035))
    res[cid] = pts
    append(f'out/{cid}_t.glb' if pathlib.Path(f'out/{cid}_t.glb').exists() else f'out/{cid}.glb', f'out/{cid}_strobes.glb', quads)
    print(cid, json.dumps(pts))
json.dump(res, open('out/strobes.json', 'w'), indent=1)
