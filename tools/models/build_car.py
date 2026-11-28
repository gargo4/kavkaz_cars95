#!/usr/bin/env python3
"""Готовит машину из Sketchfab-GLB для игры.

  * поворачивает в оси игры: +Y вверх, +Z вперёд, +X влево, метры, начало — земля в центре колёсной базы;
  * находит колёса (по геометрии) и выносит их в узлы wheel_FL/FR/RL/RR с центром в оси колеса;
  * фары/фонари — отдельные меши light_head*/light_brake*;
  * кузов (paint_body) — текстура переводится в оттенки серого, цвет задаётся множителем → перекраска в игре;
  * PNG → JPEG, интерьер ужимается, лишние атрибуты выбрасываются.

Использование:  python3 build_car.py <spec.json>
"""
import io, json, struct, sys, pathlib
import numpy as np
from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from glb import read
from comps import acc, components


def prim_data(j, b, p):
    a = p['attributes']
    d = {'pos': acc(j, b, a['POSITION']).astype(np.float32),
         'nor': acc(j, b, a['NORMAL']).astype(np.float32) if 'NORMAL' in a else None,
         'uv': acc(j, b, a['TEXCOORD_0']).astype(np.float32) if 'TEXCOORD_0' in a else None,
         'idx': acc(j, b, p['indices']).ravel().astype(np.uint32)}
    return d


def remap(v, M):          # координаты исходника → игра
    return (v @ M.T).astype(np.float32)


def subset(d, tri_mask):
    tri = d['idx'].reshape(-1, 3)[tri_mask]
    used, inv = np.unique(tri.ravel(), return_inverse=True)
    out = {k: (None if d[k] is None else d[k][used]) for k in ('pos', 'nor', 'uv')}
    out['idx'] = inv.astype(np.uint32)
    return out


class Writer:
    def __init__(self):
        self.bin = bytearray(); self.j = {'asset': {'version': '2.0', 'generator': 'car-game build_car.py'},
                                         'buffers': [], 'bufferViews': [], 'accessors': [], 'images': [],
                                         'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}],
                                         'textures': [], 'materials': [], 'meshes': [], 'nodes': [], 'scenes': [], 'scene': 0}

    def view(self, data, target=None):
        while len(self.bin) % 4: self.bin.append(0)
        off = len(self.bin); self.bin += data
        bv = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target: bv['target'] = target
        self.j['bufferViews'].append(bv); return len(self.j['bufferViews']) - 1

    def accessor(self, arr, ctype, typ, target, minmax=False):
        bv = self.view(arr.tobytes(), target)
        a = {'bufferView': bv, 'componentType': ctype, 'count': int(arr.shape[0]), 'type': typ}
        if minmax: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        self.j['accessors'].append(a); return len(self.j['accessors']) - 1

    def image(self, img, fmt, q):
        buf = io.BytesIO()
        if fmt == 'JPEG': img.convert('RGB').save(buf, 'JPEG', quality=q, optimize=True, progressive=True); mime = 'image/jpeg'
        else: img.save(buf, 'PNG', optimize=True); mime = 'image/png'
        bv = self.view(buf.getvalue())
        self.j['images'].append({'bufferView': bv, 'mimeType': mime})
        self.j['textures'].append({'sampler': 0, 'source': len(self.j['images']) - 1})
        return len(self.j['textures']) - 1

    def mesh(self, name, d, mat):
        attrs = {'POSITION': self.accessor(d['pos'], 5126, 'VEC3', 34962, True)}
        if d['nor'] is not None: attrs['NORMAL'] = self.accessor(d['nor'], 5126, 'VEC3', 34962)
        if d['uv'] is not None: attrs['TEXCOORD_0'] = self.accessor(d['uv'], 5126, 'VEC2', 34962)
        if d.get('col') is not None: attrs['COLOR_0'] = self.accessor(np.asarray(d['col'], np.float32), 5126, 'VEC3', 34962)
        idx = d['idx'].astype(np.uint16 if d['pos'].shape[0] < 65535 else np.uint32)
        ia = self.accessor(idx.reshape(-1, 1), 5123 if idx.dtype == np.uint16 else 5125, 'SCALAR', 34963)
        self.j['meshes'].append({'name': name, 'primitives': [{'attributes': attrs, 'indices': ia, 'material': mat}]})
        return len(self.j['meshes']) - 1

    def node(self, name, mesh=None, t=None, children=None):
        n = {'name': name}
        if mesh is not None: n['mesh'] = mesh
        if t is not None: n['translation'] = [float(x) for x in t]
        if children: n['children'] = children
        self.j['nodes'].append(n); return len(self.j['nodes']) - 1

    def save(self, path):
        while len(self.bin) % 4: self.bin.append(0)
        self.j['buffers'] = [{'byteLength': len(self.bin)}]
        js = json.dumps(self.j, separators=(',', ':')).encode()
        while len(js) % 4: js += b' '
        total = 12 + 8 + len(js) + 8 + len(self.bin)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, total))
            f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
            f.write(struct.pack('<II', len(self.bin), 0x004E4942)); f.write(self.bin)


def main(spec_path):
    S = json.load(open(spec_path))
    j, b = read(S['input'])
    M = np.array(S['axes'], dtype=np.float32)      # 3x3: строки = игровые X,Y,Z через исходные оси
    W = Writer()

    # ---------- текстуры ----------
    def src_image(i):
        im = j['images'][i]; bv = j['bufferViews'][im['bufferView']]
        o = bv.get('byteOffset', 0); return Image.open(io.BytesIO(b[o:o + bv['byteLength']]))
    tex_cache = {}

    def tex(src_tex, size, kind, gray=False):
        key = (src_tex, size, kind, gray)
        if key in tex_cache: return tex_cache[key]
        img = src_image(j['textures'][src_tex]['source'])
        has_alpha = img.mode in ('RGBA', 'LA') or (img.mode == 'P' and 'transparency' in img.info)
        img = img.convert('RGBA' if has_alpha else 'RGB')
        if img.size[0] > size: img = img.resize((size, size), Image.LANCZOS)
        if gray:
            a = np.asarray(img.convert('RGB'), dtype=np.float32) / 255
            lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
            # нормируем так, чтобы "основная краска" стала ~0.85 яркости: потом цвет задаётся множителем
            ref = np.percentile(lum[lum > 0.05], 70) if (lum > 0.05).any() else 1
            g = np.clip(lum / max(ref, 1e-3) * 0.85, 0, 1)
            img = Image.fromarray((g * 255).astype(np.uint8)).convert('RGB')
        fmt = 'PNG' if has_alpha else 'JPEG'
        q = 90 if kind == 'normal' else 82
        tex_cache[key] = W.image(img, fmt, q); return tex_cache[key]

    def material(src_mat, name, size, paint=None, emissive=None):
        m = json.loads(json.dumps(j['materials'][src_mat]))
        m['name'] = name
        pbr = m.setdefault('pbrMetallicRoughness', {})
        if 'baseColorTexture' in pbr: pbr['baseColorTexture'] = {'index': tex(pbr['baseColorTexture']['index'], size, 'color', gray=paint is not None)}
        if 'metallicRoughnessTexture' in pbr: pbr['metallicRoughnessTexture'] = {'index': tex(pbr['metallicRoughnessTexture']['index'], size, 'orm')}
        if 'normalTexture' in m: m['normalTexture'] = {'index': tex(m['normalTexture']['index'], size, 'normal')}
        if 'occlusionTexture' in m: m['occlusionTexture'] = {'index': tex(m['occlusionTexture']['index'], size, 'orm')}
        if paint is not None:
            f = pbr.get('baseColorFactor', [1, 1, 1, 1]); pbr['baseColorFactor'] = list(paint) + [f[3]]
            pbr['metallicFactor'] = 0.35; pbr['roughnessFactor'] = 0.55
        if emissive: m['emissiveFactor'] = emissive
        W.j['materials'].append(m); return len(W.j['materials']) - 1

    # ---------- геометрия ----------
    wheels = S['wheels']             # [{"name":"wheel_FL","center":[x,y,z] в ИГРОВЫХ координатах}, ...]
    R = S['wheelRadius']; HW = S['wheelHalfWidth']
    body_nodes = []; wheel_parts = {w['name']: [] for w in wheels}
    stats = {}
    for part in S['parts']:
        src = j['meshes'][part['mesh']]['primitives'][0]
        d = prim_data(j, b, src)
        d['pos'] = remap(d['pos'], M)
        if d['nor'] is not None: d['nor'] = remap(d['nor'], M)
        if part.get('drop'): continue
        mat = material(src['material'], part['name'], part.get('tex', 1024), paint=part.get('paint'), emissive=part.get('emissive'))
        tri = d['idx'].reshape(-1, 3); ntri = len(tri)
        taken = np.zeros(ntri, bool)
        if part.get('wheels'):
            comp = components(d['pos'], d['idx'])
            for w in wheels:
                c = np.array(w['center'], np.float32)
                p = d['pos'] - c
                inside_v = (np.abs(p[:, 0]) < HW) & (np.hypot(p[:, 1], p[:, 2]) < R * 1.05)
                inside_t = inside_v[tri].all(1)
                # компонента целиком внутри цилиндра колеса → часть колеса
                sel = np.zeros(ntri, bool)
                for r in np.unique(comp[inside_t]):
                    m = comp == r
                    if inside_t[m].all(): sel |= m
                sel &= ~taken; taken |= sel
                if sel.any():
                    s = subset(d, sel); s['pos'] = s['pos'] - c
                    wheel_parts[w['name']].append((s, mat))
        # фары: разбить по компонентам на перед/зад
        if part.get('lights'):
            comp = components(d['pos'], d['idx'])
            for r in np.unique(comp):
                m = (comp == r) & ~taken
                if not m.any(): continue
                zc = d['pos'][np.unique(tri[m])][:, 2].mean()
                nm = ('light_head' if zc > 0 else 'light_brake') + f'_{len(body_nodes)}'
                mt = material(src['material'], nm, part.get('tex', 1024))
                body_nodes.append(W.node(nm, W.mesh(nm, subset(d, m), mt)))
                taken |= m
        # детали, которые не красятся вместе с кузовом (бамперы, ручки): компонента целиком в коробке
        if part.get('extract'):
            comp = components(d['pos'], d['idx'])
            for ex in part['extract']:
                x0, x1, y0, y1, z0, z1 = ex['box']
                p = d['pos']
                inside_v = (p[:, 0] >= x0) & (p[:, 0] <= x1) & (p[:, 1] >= y0) & (p[:, 1] <= y1) & (p[:, 2] >= z0) & (p[:, 2] <= z1)
                inside_t = inside_v[tri].all(1)
                sel = np.zeros(ntri, bool)
                for r in np.unique(comp[inside_t]):
                    m = comp == r
                    if inside_t[m].all(): sel |= m
                sel &= ~taken
                if not sel.any(): print('  ВНИМАНИЕ: пусто', ex['name']); continue
                mt = material(src['material'], ex['name'], part.get('tex', 1024), paint=ex['color'])
                pb = W.j['materials'][mt]['pbrMetallicRoughness']
                pb['metallicFactor'] = ex.get('metal', 0.9); pb['roughnessFactor'] = ex.get('rough', 0.3)
                body_nodes.append(W.node(ex['name'], W.mesh(ex['name'], subset(d, sel), mt)))
                taken |= sel
                print(f"  {ex['name']}: {int(sel.sum())} tris")
        rest = ~taken
        if rest.any():
            body_nodes.append(W.node(part['name'], W.mesh(part['name'], subset(d, rest), mat)))
        stats[part['name']] = (ntri, int(taken.sum()))

    wheel_nodes = []
    for w in wheels:
        parts = wheel_parts[w['name']]
        assert parts, f"не найдено колесо {w['name']}"
        # все детали колеса — отдельные меши-дети одного узла с центром в оси колеса
        kids = [W.node(f"{w['name']}_part{i}", W.mesh(f"{w['name']}_part{i}", s, m)) for i, (s, m) in enumerate(parts)]
        wheel_nodes.append(W.node(w['name'], t=w['center'], children=kids))
    root = W.node(S['id'], children=body_nodes + wheel_nodes)
    W.j['scenes'] = [{'nodes': [root]}]
    W.j['asset']['extras'] = j['asset'].get('extras', {})
    W.save(S['output'])
    tris = sum(a['count'] for a in W.j['accessors'] if a['type'] == 'SCALAR') // 3
    print(f"{S['output']}: {pathlib.Path(S['output']).stat().st_size/1e6:.2f} МБ, {tris} треугольников, "
          f"{len(W.j['images'])} текстур, {len(W.j['meshes'])} мешей")
    for k, (n, t) in stats.items(): print(f"  {k}: {n} tris, из них в колёса/фары {t}")
    for w in wheels: print(f"  {w['name']}: деталей {len(wheel_parts[w['name']])}")


if __name__ == '__main__':
    main(sys.argv[1])
