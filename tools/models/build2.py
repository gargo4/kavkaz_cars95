#!/usr/bin/env python3
"""Готовит машину из GLB, где колёса — отдельные узлы (Волга, S63 и т.п.).

spec.json:
  id, input, output, credit
  rotY180     : true, если перед машины смотрит в -Z
  wheelMatch  : regex по имени узла (любой уровень пути) — это колесо
  paint       : [имена материалов краски] → один меш paint_body (перекрашивается)
  lightsSplit : [материалы фар], делятся по Z: перед → light_head, зад → light_brake
  lightsHead / lightsBrake / lightsTurn : явные материалы
  glass       : [материалы стёкол] → полупрозрачные
  chrome      : [материалы-хром] → металл
  drop        : [материалы, которые выкинуть]
  tex         : макс. размер текстур (по умолчанию 512)
"""
import io, json, re, sys, pathlib
import numpy as np
from PIL import Image
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from glb import read
from comps import acc
from scene import walk
from build_car import Writer
from decimate import simplify
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components


def main(spec_path):
    S = json.load(open(spec_path))
    j, b = read(S['input'])
    W = Writer()
    texmax = S.get('tex', 512)
    rot = np.diag([-1, 1, -1, 1]) if S.get('rotY180') else np.eye(4)
    if S.get('axes'): rot = np.eye(4); rot[:3, :3] = np.array(S['axes'], np.float64)   # строки = игровые X(влево),Y(вверх),Z(вперёд)
    rot = rot @ np.diag([S.get('scale', 1)] * 3 + [1])
    wre = re.compile(S.get('wheelMatch', '^$^'))
    dmat = re.compile(S['dropMatch']) if S.get('dropMatch') else None
    dnode = re.compile(S['dropNodes']) if S.get('dropNodes') else None
    mats_src = j.get('materials', [])
    mname = lambda i: mats_src[i].get('name', f'm{i}') if i is not None else 'none'

    # ---------- собрать все примитивы в мировых координатах игры ----------
    prims = []
    for ni, path, mi, Wm in walk(j):
        Mw = rot @ Wm
        wheel_key = next((p for p in path if wre.search(p)), None)
        if dnode and any(dnode.search(x) for x in path): continue
        for p in j['meshes'][mi]['primitives']:
            if p.get('mode', 4) != 4: continue
            mat = p.get('material'); nm = mname(mat)
            if S.get('glassNodes') and re.search(S['glassNodes'][0], '/'.join(path)):   # узлы-стёкла с «чужим» материалом
                mat = [m.get('name') for m in mats_src].index(S['glassNodes'][1]); nm = mname(mat)
            if nm in S.get('drop', []) or (dmat and dmat.search(nm)): continue
            pos = acc(j, b, p['attributes']['POSITION']).astype(np.float64)
            pos = (np.c_[pos, np.ones(len(pos))] @ Mw.T)[:, :3]
            nor = acc(j, b, p['attributes']['NORMAL']).astype(np.float64) if 'NORMAL' in p['attributes'] else None
            if nor is not None:
                N3 = np.linalg.inv(Mw[:3, :3]).T
                nor = nor @ N3.T; nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-12
            uv = acc(j, b, p['attributes']['TEXCOORD_0']).astype(np.float32) if 'TEXCOORD_0' in p['attributes'] else None
            idx = acc(j, b, p['indices']).ravel().astype(np.uint32) if 'indices' in p else np.arange(len(pos), dtype=np.uint32)
            if np.linalg.det(Mw[:3, :3]) < 0: idx = idx.reshape(-1, 3)[:, ::-1].ravel()   # зеркальная матрица → разворот треугольников
            prims.append(dict(pos=pos, nor=nor, uv=uv, idx=idx, mat=mat, mname=nm, wheel=wheel_key, path='/'.join(path)))

    # ---------- колёса по геометрии: компоненты целиком внутри цилиндра колеса ----------
    if S.get('wheelCenters'):
        R = S['wheelRadius'] * 1.06; HW = S['wheelHalfWidth']
        WC = [np.array(c, np.float64) for c in S['wheelCenters']]
        newp = []
        for p in prims:
            if p['wheel']: newp.append(p); continue
            P = p['pos']; F = p['idx'].reshape(-1, 3)
            inside = np.zeros((len(WC), len(P)), bool)
            for k, c in enumerate(WC):
                d = P - c; inside[k] = (np.abs(d[:, 0]) < HW) & (np.hypot(d[:, 1], d[:, 2]) < R)
            if not inside.any(): newp.append(p); continue
            key = np.round(P, 5); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
            Fw = inv[F]; n = inv.max() + 1
            g = coo_matrix((np.ones(len(Fw) * 2), (np.r_[Fw[:, 0], Fw[:, 1]], np.r_[Fw[:, 1], Fw[:, 2]])), shape=(n, n))
            _, lab = connected_components(g, directed=False)
            flab = lab[Fw[:, 0]]
            taken = np.zeros(len(F), bool)
            for k in range(len(WC)):
                tin = inside[k][F].all(1)
                comp_all = np.bincount(flab, minlength=lab.max() + 1)
                comp_in = np.bincount(flab[tin], minlength=lab.max() + 1)
                full = (comp_all == comp_in) & (comp_in > 0)
                sel = full[flab] & ~taken
                if sel.any():
                    q = dict(p); q['idx'] = F[sel].ravel(); q['wheel'] = f'geomwheel{k}'; newp.append(q); taken |= sel
            if (~taken).any():
                q = dict(p); q['idx'] = F[~taken].ravel(); newp.append(q)
        prims = newp

    # ---------- колёса: центр, радиус, назначение FL/FR/RL/RR ----------
    wheel_keys = sorted({p['wheel'] for p in prims if p['wheel']})
    assert len(wheel_keys) == 4, f'нашлось колёс: {wheel_keys}'
    centers = {}
    for k in wheel_keys:
        P = np.vstack([p['pos'][np.unique(p['idx'])] for p in prims if p['wheel'] == k])
        mn, mx = P.min(0), P.max(0); centers[k] = (mn + mx) / 2
    if S.get('wheelCenters'):   # центры колёс из спецификации — надёжнее, чем по габаритам деталей
        for k in wheel_keys: centers[k] = np.array(S['wheelCenters'][int(k.replace('geomwheel', ''))], np.float64)
    radius = float(np.mean([(np.vstack([p['pos'][np.unique(p['idx'])] for p in prims if p['wheel'] == k])[:, 1].max() - centers[k][1]) for k in wheel_keys]))
    ground = min(np.vstack([p['pos'][np.unique(p['idx'])] for p in prims if p['wheel'] == k])[:, 1].min() for k in wheel_keys)
    C = np.array(list(centers.values()))
    shift = np.array([-(C[:, 0].max() + C[:, 0].min()) / 2, -ground, -(C[:, 2].max() + C[:, 2].min()) / 2 + S.get('zBias', 0)])
    if not S.get('center', bool(S.get('wheelCenters'))): shift[0] = shift[2] = 0
    for p in prims: p['pos'] = p['pos'] + shift
    for k in wheel_keys: centers[k] = centers[k] + shift
    names = {}
    mc = np.mean(list(centers.values()), 0)
    for k, c in centers.items():
        names[k] = 'wheel_' + ('F' if c[2] > mc[2] else 'R') + ('L' if c[0] > mc[0] else 'R')
    assert len(set(names.values())) == 4, names

    # ---------- материалы ----------
    def src_image(ti):
        im = j['images'][j['textures'][ti]['source']]; bv = j['bufferViews'][im['bufferView']]
        o = bv.get('byteOffset', 0); return Image.open(io.BytesIO(b[o:o + bv['byteLength']]))
    tcache = {}

    def tex(ti, gray=False, kind='color'):
        key = (ti, gray, kind)
        if key in tcache: return tcache[key]
        img = src_image(ti)
        alpha = img.mode in ('RGBA', 'LA') or (img.mode == 'P' and 'transparency' in img.info)
        img = img.convert('RGBA' if alpha else 'RGB')
        if img.size[0] > texmax: img = img.resize((texmax, int(texmax * img.size[1] / img.size[0])), Image.LANCZOS)
        if gray:
            a = np.asarray(img.convert('RGB'), np.float32) / 255
            lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
            ref = np.percentile(lum[lum > 0.05], 70) if (lum > 0.05).any() else 1
            img = Image.fromarray((np.clip(lum / max(ref, 1e-3) * 0.85, 0, 1) * 255).astype(np.uint8)).convert('RGB')
        tcache[key] = W.image(img, 'PNG' if alpha else 'JPEG', 90 if kind == 'normal' else 82)
        return tcache[key]

    mcache = {}

    def material(mi, role):
        key = (mi, role)
        if key in mcache: return mcache[key]
        src = json.loads(json.dumps(mats_src[mi])) if mi is not None else {'name': 'default'}
        nm = src.get('name', '')
        ext = src.pop('extensions', {})
        pb = src.setdefault('pbrMetallicRoughness', {})
        paint = role == 'paint'
        # текстуры с KHR_texture_transform (тайлинг бликов и т.п.) без расширения выглядят неверно — убираем
        for holder, slot in ((pb, 'baseColorTexture'), (pb, 'metallicRoughnessTexture'), (src, 'normalTexture'), (src, 'occlusionTexture'), (src, 'emissiveTexture')):
            if slot in holder and 'extensions' in holder[slot]: holder.pop(slot)
        for slot in ('baseColorTexture', 'metallicRoughnessTexture'):
            if slot in pb: pb[slot] = {'index': tex(pb[slot]['index'], gray=paint and slot == 'baseColorTexture', kind='color' if slot == 'baseColorTexture' else 'orm')}
        for slot, kind in (('normalTexture', 'normal'), ('occlusionTexture', 'orm'), ('emissiveTexture', 'color')):
            if slot in src: src[slot] = {'index': tex(src[slot]['index'], kind=kind)}
        low = nm.lower()
        if paint:
            pb['baseColorFactor'] = list(S.get('paintDefault', [0.85, 0.85, 0.85])) + [1]
            pb['metallicFactor'] = 0.35; pb['roughnessFactor'] = 0.4
        elif nm in S.get('chrome', []) or 'chrom' in low:
            pb['metallicFactor'] = 1.0; pb['roughnessFactor'] = min(pb.get('roughnessFactor', 0.15), 0.25)
        elif 'metallicRoughnessTexture' not in pb and 'metallicFactor' not in pb:
            pb['metallicFactor'] = 0.0; pb.setdefault('roughnessFactor', 0.6)   # glTF по умолчанию металл=1 — для пластика это неверно
        if nm in S.get('glass', []) or 'KHR_materials_transmission' in ext:
            src['alphaMode'] = 'BLEND'; f = pb.get('baseColorFactor', [1, 1, 1, 1])
            pb['baseColorFactor'] = [min(f[0], 0.15), min(f[1], 0.17), min(f[2], 0.2), S.get('glassAlpha', 0.45)]
            pb['metallicFactor'] = 0.2; pb['roughnessFactor'] = 0.05
            if role.startswith('light'):   # стекло фары/фонаря — почти прозрачное, чтобы были видны лампы под ним
                pb['baseColorFactor'] = [1, 1, 1, 0.15]; pb.pop('baseColorTexture', None)
        if role in ('light_head', 'light_brake', 'light_turn'):
            src.pop('emissiveFactor', None)
        src['name'] = f'{nm}_{role}'
        W.j['materials'].append(src); mcache[key] = len(W.j['materials']) - 1
        return mcache[key]

    # ---------- раскладка по ролям ----------
    tnode = re.compile(S['turnNodes']) if S.get('turnNodes') else None
    def role_of(p):
        nm = p['mname']
        if tnode and tnode.search(p.get('path', '')): return 'light_turn'
        if nm in S.get('paint', []): return 'paint'
        if nm in S.get('lightsHead', []): return 'light_head'
        if nm in S.get('lightsBrake', []): return 'light_brake'
        if nm in S.get('lightsTurn', []): return 'light_turn'
        if nm in S.get('lightsSplit', []): return 'split'
        return 'body'

    groups = {}   # (wheelname|None, role, mat) -> list of geometry pieces

    def add(key, pos, nor, uv, idx):
        groups.setdefault(key, []).append((pos, nor, uv, idx))

    for p in prims:
        if p['wheel']:
            c = centers[p['wheel']]
            add((names[p['wheel']], 'wheel', p['mat']), p['pos'] - c, p['nor'], p['uv'], p['idx']); continue
        r = role_of(p)
        TL = S.get('texLights')
        if TL and p['mname'] == TL['mat'] and p['uv'] is not None:
            # фары/фонари нарисованы на общей текстуре: делим треугольники по цвету текстуры и положению
            pb = mats_src[p['mat']].get('pbrMetallicRoughness', {})
            img = np.asarray(src_image(pb['baseColorTexture']['index']).convert('RGB'), np.float32) / 255
            Hh, Ww = img.shape[:2]
            tri = p['idx'].reshape(-1, 3); uvc = p['uv'][tri].mean(1); zc = p['pos'][tri].mean(1)[:, 2]
            px = np.clip((uvc[:, 0] % 1) * Ww, 0, Ww - 1).astype(int); py = np.clip((uvc[:, 1] % 1) * Hh, 0, Hh - 1).astype(int)
            col = img[py, px]; lum = col @ np.array([0.2126, 0.7152, 0.0722])
            red = (col[:, 0] > TL.get('redMin', 0.3)) & (col[:, 0] > 1.6 * col[:, 1]) & (col[:, 0] > 1.6 * col[:, 2])
            head = (zc > TL['front']) & (lum > TL.get('headLum', 0.5))
            brake = (zc < TL['rear']) & red
            for rr, m in (('light_head', head), ('light_brake', brake & ~head), ('body', ~head & ~brake)):
                if m.any(): add((None, rr, p['mat']), p['pos'], p['nor'], p['uv'], tri[m].ravel())
            continue
        if r == 'split':
            tri = p['idx'].reshape(-1, 3); zc = p['pos'][tri].mean(1)[:, 2]
            for rr, m in (('light_head', zc > 0), ('light_brake', zc <= 0)):
                if m.any(): add((None, rr, p['mat']), p['pos'], p['nor'], p['uv'], tri[m].ravel())
        else:
            add((None, r, p['mat']), p['pos'], p['nor'], p['uv'], p['idx'])

    def merge(pieces):
        P, N, U, I = [], [], [], []; off = 0
        has_n = all(x[1] is not None for x in pieces); has_u = all(x[2] is not None for x in pieces)
        for pos, nor, uv, idx in pieces:
            used, inv = np.unique(idx, return_inverse=True)
            P.append(pos[used]); I.append(inv + off); off += len(used)
            if has_n: N.append(nor[used])
            if has_u: U.append(uv[used])
        return {'pos': np.vstack(P).astype(np.float32), 'nor': np.vstack(N).astype(np.float32) if has_n else None,
                'uv': np.vstack(U).astype(np.float32) if has_u else None, 'idx': np.concatenate(I).astype(np.uint32)}

    body_nodes = []; wheel_children = {v: [] for v in names.values()}
    cnt = {}
    target = S.get('targetTris'); wheel_t = S.get('wheelTris', 2500)
    # бюджет кузова делится пропорционально числу треугольников × вес (краска важнее, внутренние панели — нет)
    wts = S.get('weights', {})
    def wgt(role, mat):
        nm = mname(mat)
        if nm in wts: return wts[nm]
        return S.get('paintWeight', 4) if role == 'paint' else 1
    tot_body = sum(sum(len(x[3]) // 3 for x in pc) * wgt(r, m) for (wn, r, m), pc in groups.items() if not wn)
    for (wname, role, mat), pieces in groups.items():
        d = merge(pieces)
        if target:
            n = len(d['idx']) // 3
            if wname:
                wsum = sum(sum(len(x[3]) // 3 for x in pc) for (wn, r, m), pc in groups.items() if wn == wname)
                tgt = max(40, int(wheel_t * n / max(wsum, 1)))
            else:
                tgt = max(60, int((target - 4 * wheel_t) * n * wgt(role, mat) / max(tot_body, 1)))
                tgt = min(tgt, n)
            if mname(mat) in S.get('keep', []): tgt = n   # мелкие важные детали (стёкла) не упрощаем
            if n > tgt * 1.05:
                P2, F2, N2, U2 = simplify(d['pos'], d['idx'], tgt, nor=d['nor'], uv=d['uv'])
                d = {'pos': P2, 'idx': F2.ravel(), 'nor': N2, 'uv': U2}
        mid = material(mat, 'paint' if role == 'paint' else role)
        if wname:
            nn = f'{wname}_p{len(wheel_children[wname])}'
            wheel_children[wname].append(W.node(nn, W.mesh(nn, d, mid)))
        else:
            base = {'paint': 'paint_body', 'body': 'body'}.get(role, role)
            cnt[base] = cnt.get(base, 0) + 1
            nn = base if (base == 'paint_body' and cnt[base] == 1) else f'{base}_{cnt[base]}'
            body_nodes.append(W.node(nn, W.mesh(nn, d, mid)))
    wheel_nodes = [W.node(v, t=centers[k], children=wheel_children[v]) for k, v in names.items()]
    root = W.node(S['id'], children=body_nodes + wheel_nodes)
    W.j['scenes'] = [{'nodes': [root]}]
    W.j['asset']['extras'] = j['asset'].get('extras', {})
    W.save(S['output'])

    allp = np.vstack([p['pos'] for p in prims])
    c = {v: centers[k] for k, v in names.items()}
    tris = sum(a['count'] for a in W.j['accessors'] if a['type'] == 'SCALAR') // 3
    print(f"{S['output']}: {pathlib.Path(S['output']).stat().st_size/1e6:.2f} МБ, {tris} треуг., текстур {len(W.j['images'])}, мешей {len(W.j['meshes'])}")
    print(f"  длина {allp[:,2].max()-allp[:,2].min():.2f}  ширина {allp[:,0].max()-allp[:,0].min():.2f}  высота {allp[:,1].max():.2f}")
    print(f"  колёса: перед z={c['wheel_FL'][2]:.3f}, зад z={c['wheel_RL'][2]:.3f}, колея {c['wheel_FL'][0]-c['wheel_FR'][0]:.3f}, радиус {radius:.3f}, центр y={c['wheel_FL'][1]:.3f}")
    print('  config: a=%.3f, b=%.3f, track=%.3f, wheelR=%.3f, length=%.2f, width=%.2f, height=%.2f' % (
        c['wheel_FL'][2], -c['wheel_RL'][2], c['wheel_FL'][0] - c['wheel_FR'][0], c['wheel_FL'][1],
        allp[:, 2].max() - allp[:, 2].min(), allp[:, 0].max() - allp[:, 0].min(), allp[:, 1].max()))


if __name__ == '__main__':
    main(sys.argv[1])
