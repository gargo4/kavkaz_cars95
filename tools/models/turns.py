#!/usr/bin/env python3
"""Добавляет поворотники-«линзы» прямо на поверхность готовой модели.

Для каждой линзы задаются x, y (в координатах игры), сторона (front/rear) и размер.
Луч летит к машине вдоль оси Z снаружи; линза кладётся в точку первого попадания,
по нормали поверхности, на 3 мм над ней. Меши называются light_turn_* — игра мигает ими.

python3 turns.py model.glb spec.json  (spec: {"lenses":[{"x":..,"y":..,"side":"front","w":..,"h":..}, ...]})
"""
import json, struct, sys, pathlib
import numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from glb import read
from comps import acc
from scene import walk


def body_tris(j, b):
    T = []
    for ni, path, mi, W in walk(j):
        if any(p.startswith('wheel_') for p in path): continue
        for p in j['meshes'][mi]['primitives']:
            m = j['materials'][p['material']] if 'material' in p else {}
            pass   # стёкла фонарей тоже учитываем (у некоторых моделей фонари — полупрозрачный материал)
            P = acc(j, b, p['attributes']['POSITION']).astype(np.float64)
            P = (np.c_[P, np.ones(len(P))] @ W.T)[:, :3]
            F = acc(j, b, p['indices']).reshape(-1, 3)
            T.append(P[F])
    return np.concatenate(T)


def raycast(T, o, d):
    e1 = T[:, 1] - T[:, 0]; e2 = T[:, 2] - T[:, 0]
    pv = np.cross(d, e2); det = (e1 * pv).sum(1)
    ok = np.abs(det) > 1e-12; inv = np.zeros_like(det); inv[ok] = 1 / det[ok]
    tv = o - T[:, 0]; u = (tv * pv).sum(1) * inv
    qv = np.cross(tv, e1); v = (qv @ d) * inv; t = (e2 * qv).sum(1) * inv
    hit = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 0)
    if not hit.any(): return None
    i = np.where(hit)[0][np.argmin(t[hit])]
    n = np.cross(e1[i], e2[i]); n /= np.linalg.norm(n)
    if n @ d > 0: n = -n
    return o + d * t[i], n


def lens(c, n, w, h):
    up = np.array([0, 1.0, 0]) - n * n[1]; up /= np.linalg.norm(up)
    rt = np.cross(up, n)
    c = c + n * 0.003
    P = np.array([c - rt * w / 2 - up * h / 2, c + rt * w / 2 - up * h / 2, c + rt * w / 2 + up * h / 2, c - rt * w / 2 + up * h / 2], np.float32)
    N = np.tile(n.astype(np.float32), (4, 1))
    F = np.array([0, 1, 2, 0, 2, 3], np.uint16)
    if np.cross(P[1] - P[0], P[2] - P[0]) @ n < 0: F = np.array([0, 2, 1, 0, 3, 2], np.uint16)
    return P, N, F


def append(path_in, path_out, lenses):
    j, b = read(path_in); b = bytearray(b)
    mat = {'name': 'turn_lens', 'pbrMetallicRoughness': {'baseColorFactor': [0.55, 0.22, 0.02, 1], 'metallicFactor': 0, 'roughnessFactor': 0.25},
           'emissiveFactor': [1.0, 0.45, 0.0]}
    j['materials'].append(mat); mi = len(j['materials']) - 1
    root = j['scenes'][0]['nodes'][0]

    def view(data, target):
        while len(b) % 4: b.append(0)
        off = len(b); b.extend(data)
        j['bufferViews'].append({'buffer': 0, 'byteOffset': off, 'byteLength': len(data), 'target': target})
        return len(j['bufferViews']) - 1

    def accessor(arr, ct, typ, target, mm=False):
        a = {'bufferView': view(arr.tobytes(), target), 'componentType': ct, 'count': int(len(arr)), 'type': typ}
        if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        j['accessors'].append(a); return len(j['accessors']) - 1

    for k, (P, N, F) in enumerate(lenses):
        prim = {'attributes': {'POSITION': accessor(P, 5126, 'VEC3', 34962, True), 'NORMAL': accessor(N, 5126, 'VEC3', 34962)},
                'indices': accessor(F.reshape(-1, 1), 5123, 'SCALAR', 34963), 'material': mi}
        j['meshes'].append({'name': f'light_turn_lens{k}', 'primitives': [prim]})
        j['nodes'].append({'name': f'light_turn_lens{k}', 'mesh': len(j['meshes']) - 1})
        j['nodes'][root].setdefault('children', []).append(len(j['nodes']) - 1)
    while len(b) % 4: b.append(0)
    j['buffers'] = [{'byteLength': len(b)}]
    js = json.dumps(j, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    with open(path_out, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(b)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(b), 0x004E4942)); f.write(bytes(b))


def main(model, spec_path, out=None):
    S = json.load(open(spec_path))
    j, b = read(model); T = body_tris(j, b)
    res = []
    for L in S['lenses']:
        for sx in ([1, -1] if L.get('mirror', True) else [1]):
            x = L['x'] * sx; front = L['side'] == 'front'
            o = np.array([x, L['y'], 8.0 if front else -8.0]); d = np.array([0, 0, -1.0 if front else 1.0])
            hit = raycast(T, o, d)
            if hit is None: print('  промах:', L, sx); continue
            c, n = hit
            res.append(lens(c, n, L['w'], L['h']))
            print(f"  линза {'перед' if front else 'зад '} x={x:+.2f} y={L['y']:.2f} → z={c[2]:+.3f}, нормаль {np.round(n,2)}")
    append(model, out or model, res)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
