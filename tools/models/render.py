#!/usr/bin/env python3
"""Простой софт-рендер готового GLB (узлы только со сдвигом) для проверки на глаз.
python3 render.py model.glb out.png [--wheels] [--tint r,g,b]"""
import io, sys, math, numpy as np, pathlib
from PIL import Image
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from glb import read
from comps import acc


def load(path, tint=None):
    j, b = read(path)
    imgs = []
    for im in j['images']:
        bv = j['bufferViews'][im['bufferView']]; o = bv.get('byteOffset', 0)
        imgs.append(np.asarray(Image.open(io.BytesIO(b[o:o + bv['byteLength']])).convert('RGBA'), np.float32) / 255)
    tris = []

    def walk(ni, off, wheel):
        n = j['nodes'][ni]; t = np.array(n.get('translation', [0, 0, 0]), np.float32) + off
        w = wheel or n.get('name', '').startswith('wheel_')
        if 'mesh' in n:
            p = j['meshes'][n['mesh']]['primitives'][0]
            pos = acc(j, b, p['attributes']['POSITION']) + t
            uv = acc(j, b, p['attributes']['TEXCOORD_0']) if 'TEXCOORD_0' in p['attributes'] else np.zeros((len(pos), 2), np.float32)
            idx = acc(j, b, p['indices']).ravel()
            m = j['materials'][p['material']]; pbr = m.get('pbrMetallicRoughness', {})
            f = np.array(pbr.get('baseColorFactor', [1, 1, 1, 1]), np.float32)
            if tint is not None and n.get('name') == 'paint_body': f[:3] = tint
            tex = imgs[j['textures'][pbr['baseColorTexture']['index']]['source']] if 'baseColorTexture' in pbr else None
            col = acc(j, b, p['attributes']['COLOR_0'])[:, :3] if 'COLOR_0' in p['attributes'] else None
            tris.append((pos, uv if col is None else col, idx.reshape(-1, 3), f, tex if col is None else 'vcol', w, n.get('name', ''), m.get('alphaMode') == 'BLEND'))
        for c in n.get('children', []): walk(c, t, w)
    for r in j['scenes'][0]['nodes']: walk(r, np.zeros(3, np.float32), False)
    return tris


def render(tris, eye, target, W=640, H=360, fov=32, hi_wheels=False, turns_on=False):
    eye = np.array(eye, np.float32); target = np.array(target, np.float32)
    f = target - eye; f /= np.linalg.norm(f)
    r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f)
    fl = 0.5 * H / math.tan(math.radians(fov) / 2)
    col = np.full((H, W, 3), [0.86, 0.88, 0.9], np.float32); zb = np.full((H, W), np.inf, np.float32)
    light = np.array([0.4, 0.8, 0.45]); light /= np.linalg.norm(light)
    order = sorted(tris, key=lambda t: t[7])          # прозрачные последними
    for pos, uv, tri, fac, tex, isw, name, blend in order:
        P = pos - eye
        x = P @ r; y = P @ u; z = P @ f
        sx = W / 2 + fl * x / z; sy = H / 2 - fl * y / z
        for a, b_, c in tri:
            if z[a] < 0.1 or z[b_] < 0.1 or z[c] < 0.1: continue
            xs = np.array([sx[a], sx[b_], sx[c]]); ys = np.array([sy[a], sy[b_], sy[c]])
            x0, x1 = int(max(0, xs.min())), int(min(W - 1, xs.max())) + 1
            y0, y1 = int(max(0, ys.min())), int(min(H - 1, ys.max())) + 1
            if x0 >= x1 or y0 >= y1: continue
            den = (ys[1] - ys[2]) * (xs[0] - xs[2]) + (xs[2] - xs[1]) * (ys[0] - ys[2])
            if abs(den) < 1e-9: continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
            l0 = ((ys[1] - ys[2]) * (gx - xs[2]) + (xs[2] - xs[1]) * (gy - ys[2])) / den
            l1 = ((ys[2] - ys[0]) * (gx - xs[2]) + (xs[0] - xs[2]) * (gy - ys[2])) / den
            l2 = 1 - l0 - l1
            m = (l0 >= 0) & (l1 >= 0) & (l2 >= 0)
            if not m.any(): continue
            iz = l0 / z[a] + l1 / z[b_] + l2 / z[c]; zz = 1 / iz
            zw = zb[y0:y1, x0:x1]; m &= zz < zw
            if not m.any(): continue
            n = np.cross(pos[b_] - pos[a], pos[c] - pos[a]); nl = np.linalg.norm(n)
            shade = 0.45 + 0.55 * abs(n @ light) / nl if nl > 0 else 0.8
            if isinstance(tex, str):
                rgb = np.broadcast_to((uv[a] + uv[b_] + uv[c]) / 3 * fac[:3], gx.shape + (3,)); alpha = np.full(gx.shape, fac[3])
            elif tex is not None:
                U = (l0 * uv[a, 0] / z[a] + l1 * uv[b_, 0] / z[b_] + l2 * uv[c, 0] / z[c]) * zz
                V = (l0 * uv[a, 1] / z[a] + l1 * uv[b_, 1] / z[b_] + l2 * uv[c, 1] / z[c]) * zz
                th, tw = tex.shape[:2]
                tc = tex[(np.mod(V, 1) * th).astype(int) % th, (np.mod(U, 1) * tw).astype(int) % tw]
                rgb = tc[..., :3] * fac[:3]; alpha = tc[..., 3] * fac[3]
            else:
                rgb = np.broadcast_to(fac[:3], gx.shape + (3,)); alpha = np.full(gx.shape, fac[3])
            if hi_wheels and isw: rgb = rgb * 0.4 + np.array([0.1, 0.9, 0.2]) * 0.6
            if turns_on and name.startswith('light_turn'): rgb = np.broadcast_to(np.array([1.0, 0.55, 0.05]), rgb.shape); shade = 1.0
            rgb = rgb * shade
            sub = col[y0:y1, x0:x1]
            if blend:
                al = np.clip(alpha, 0, 1)[..., None]
                sub[m] = (sub * (1 - al) + rgb * al)[m]
            else:
                sub[m] = rgb[m]; zw[m] = zz[m]
    return (np.clip(col, 0, 1) ** (1 / 1.0) * 255).astype(np.uint8)


if __name__ == '__main__':
    path, out = sys.argv[1], sys.argv[2]
    hw = '--wheels' in sys.argv
    tint = None
    if '--tint' in sys.argv: tint = np.array([float(x) for x in sys.argv[sys.argv.index('--tint') + 1].split(',')], np.float32)
    T = load(path, tint)
    views = [((7.5, 1.6, 0.0), (0, 0.65, 0)),            # левый бок
             ((4.5, 2.2, 5.2), (0, 0.6, 0)),             # спереди-слева 3/4
             ((-4.5, 2.4, -5.0), (0, 0.6, 0)),           # сзади-справа 3/4
             ((0.01, 9, 0.0), (0, 0, 0))]                # сверху
    ims = [render(T, e, t, hi_wheels=hw) for e, t in views]
    top = np.concatenate(ims[:2], 1); bot = np.concatenate(ims[2:], 1)
    Image.fromarray(np.concatenate([top, bot], 0)).save(out)
    print('saved', out)
