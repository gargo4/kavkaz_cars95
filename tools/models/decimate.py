#!/usr/bin/env python3
"""Облегчатель сеток: упрощение по квадрикам ошибки (QEM, Garland–Heckbert),
пакетный вариант на numpy — за раунд схлопывается много независимых рёбер.

  * вершины склеиваются по позиции+нормали: острые грани (разные нормали) становятся
    «швами» и защищаются как границы — кромки кузова не заплывают;
  * границы сетки штрафуются плоскостями-ограничителями;
  * схлопывание отменяется, если переворачивает соседние треугольники;
  * атрибуты (нормаль, UV) интерполируются вдоль ребра.

simplify(pos, idx, target_tris, nor=None, uv=None) -> (pos, idx, nor, uv)
"""
import numpy as np


def _weld(pos, nor, uv):
    key = [np.round(pos, 5)]
    if nor is not None: key.append(np.round(nor, 1))
    if uv is not None: key.append(np.round(uv, 3))
    K = np.concatenate(key, 1)
    _, first, inv = np.unique(K, axis=0, return_index=True, return_inverse=True)
    return first, inv.ravel()


def _face_quadrics(P, F):
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    n = np.cross(b - a, c - a); ln = np.linalg.norm(n, axis=1)
    ok = ln > 1e-14
    n[ok] /= ln[ok, None]; area = ln * 0.5
    d = -(n * a).sum(1)
    p = np.c_[n, d] * np.sqrt(area)[:, None]
    return np.einsum('fi,fj->fij', p, p), n, ok


def _accumulate(nv, F, Kf):
    Q = np.zeros((nv, 4, 4))
    for k in range(3): np.add.at(Q, F[:, k], Kf)
    return Q


def _boundary_quadrics(P, F, fn, weight=1000.0):
    e = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]
    fidx = np.r_[np.arange(len(F))] .repeat(1)
    fidx = np.r_[np.arange(len(F)), np.arange(len(F)), np.arange(len(F))]
    s = np.sort(e, 1)
    _, inv, cnt = np.unique(s, axis=0, return_inverse=True, return_counts=True)
    bmask = cnt[inv.ravel()] == 1
    if not bmask.any(): return None, None
    eb = e[bmask]; fb = fidx[bmask]
    a, b = P[eb[:, 0]], P[eb[:, 1]]
    dvec = b - a; L = np.linalg.norm(dvec, axis=1) + 1e-12
    n = np.cross(dvec / L[:, None], fn[fb]); ln = np.linalg.norm(n, axis=1) + 1e-12; n /= ln[:, None]
    d = -(n * a).sum(1)
    p = np.c_[n, d] * (np.sqrt(weight) * L)[:, None]
    Kb = np.einsum('fi,fj->fij', p, p)
    return eb, Kb


def simplify(pos, idx, target_tris, nor=None, uv=None, max_rounds=60, verbose=False, lock_boundary=False):
    pos = np.asarray(pos, np.float64); F0 = np.asarray(idx, np.int64).reshape(-1, 3)
    first, inv = _weld(pos, nor, uv)
    P = pos[first].copy(); F = inv[F0]
    N = nor[first].astype(np.float64).copy() if nor is not None else None
    U = uv[first].astype(np.float64).copy() if uv is not None else None
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    if len(F) <= target_tris: return _compact(P, F, N, U)
    locked = None
    if lock_boundary:   # швы текстуры и края не трогаем — иначе между кусками появятся щели
        e0 = np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1); ue, cnt0 = np.unique(e0, axis=0, return_counts=True)
        locked = np.zeros(len(P), bool); locked[ue[cnt0 == 1].ravel()] = True

    for rnd in range(max_rounds):
        nf = len(F)
        if nf <= target_tris: break
        Kf, fn, ok = _face_quadrics(P, F)
        Q = _accumulate(len(P), F, Kf)
        eb, Kb = _boundary_quadrics(P, F, fn)
        if eb is not None:
            np.add.at(Q, eb[:, 0], Kb); np.add.at(Q, eb[:, 1], Kb)
        # рёбра
        E = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1), axis=0)
        a, b = E[:, 0], E[:, 1]
        Qe = Q[a] + Q[b]
        cands = np.stack([P[a], P[b], (P[a] + P[b]) * 0.5], 1)                 # (E,3,3)
        h = np.concatenate([cands, np.ones(cands.shape[:2] + (1,))], 2)       # (E,3,4)
        cost3 = np.einsum('eki,eij,ekj->ek', h, Qe, h)
        if locked is not None:
            la, lb = locked[a], locked[b]
            cost3[la & lb] = np.inf                 # оба на шве — не схлопываем
            cost3[la, 0] = cost3[la, 0]; cost3[la, 1:] = np.inf          # a закреплена → можно только в точку a
            cost3[lb, 1] = cost3[lb, 1]; cost3[lb, 0] = np.inf; cost3[lb, 2] = np.inf
        best = cost3.argmin(1); cost = cost3[np.arange(len(E)), best]
        tpos = cands[np.arange(len(E)), best]
        tlerp = np.array([0.0, 1.0, 0.5])[best]
        # жадный выбор независимых рёбер
        want = max(1, (nf - target_tris) // 2)
        order = np.argsort(cost, kind='stable')
        used = np.zeros(len(P), bool); pick = []
        lim = min(len(order), want)
        for e in order:
            u, v = a[e], b[e]
            if used[u] or used[v]: continue
            used[u] = used[v] = True; pick.append(e)
            if len(pick) >= lim: break
        pick = np.array(pick, np.int64)
        if len(pick) == 0: break
        # проверка переворота треугольников
        for _ in range(3):
            mp = np.arange(len(P)); newP = P.copy()
            mp[a[pick]] = b[pick]; newP[b[pick]] = tpos[pick]
            moved = np.zeros(len(P), bool); moved[a[pick]] = moved[b[pick]] = True
            fm = moved[F].any(1)
            Fo = F[fm]; Fn = mp[Fo]
            nondeg = (Fn[:, 0] != Fn[:, 1]) & (Fn[:, 1] != Fn[:, 2]) & (Fn[:, 0] != Fn[:, 2])
            n_old = np.cross(P[Fo[:, 1]] - P[Fo[:, 0]], P[Fo[:, 2]] - P[Fo[:, 0]])
            n_new = np.cross(newP[Fn[:, 1]] - newP[Fn[:, 0]], newP[Fn[:, 2]] - newP[Fn[:, 0]])
            dot = (n_old * n_new).sum(1)
            lo = np.linalg.norm(n_old, axis=1) * np.linalg.norm(n_new, axis=1)
            bad = nondeg & (dot < 0.3 * lo)
            if not bad.any(): break
            badv = np.zeros(len(P), bool); badv[Fo[bad].ravel()] = True
            # вершина плохого треугольника → откатить её схлопывание
            owner = np.full(len(P), -1); owner[a[pick]] = np.arange(len(pick)); owner[b[pick]] = np.arange(len(pick))
            rej = np.unique(owner[badv & (owner >= 0)])
            keep = np.ones(len(pick), bool); keep[rej] = False
            pick = pick[keep]
            if len(pick) == 0: break
        if len(pick) == 0: break
        # применить
        mp = np.arange(len(P)); mp[a[pick]] = b[pick]
        t = tlerp[pick][:, None]
        if N is not None:
            nn = N[a[pick]] * (1 - t) + N[b[pick]] * t
            N[b[pick]] = nn / (np.linalg.norm(nn, axis=1, keepdims=True) + 1e-12)
        if U is not None: U[b[pick]] = U[a[pick]] * (1 - t) + U[b[pick]] * t
        P[b[pick]] = tpos[pick]
        if locked is not None: locked[b[pick]] |= locked[a[pick]]   # вершина заняла место шва — теперь тоже закреплена
        F = mp[F]
        F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
        F = np.unique(np.sort(F, 1), axis=0, return_index=True)[1].__array__() if False else F
        if verbose: print(f'  раунд {rnd}: {nf} → {len(F)} (схлопнуто {len(pick)})')
        if len(F) >= nf: break
    return _compact(P, F, N, U)


def _compact(P, F, N, U):
    used, inv = np.unique(F.ravel(), return_inverse=True)
    F2 = inv.reshape(-1, 3).astype(np.uint32)
    return (P[used].astype(np.float32), F2,
            N[used].astype(np.float32) if N is not None else None,
            U[used].astype(np.float32) if U is not None else None)


if __name__ == '__main__':
    # самотест: сфера 80k → 5k, проверка формы
    import time
    th, ph = np.meshgrid(np.linspace(0, np.pi, 201), np.linspace(0, 2 * np.pi, 201))
    V = np.c_[np.sin(th).ravel() * np.cos(ph).ravel(), np.sin(th).ravel() * np.sin(ph).ravel(), np.cos(th).ravel()]
    i = np.arange(201 * 201).reshape(201, 201)
    q = np.c_[i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel()]
    Fs = np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    t0 = time.time(); P, F, N, U = simplify(V, Fs, 5000, nor=V.copy(), verbose=True)
    r = np.linalg.norm(P, axis=1)
    print(f'сфера: {len(Fs)} → {len(F)} треугольников за {time.time()-t0:.1f}с, радиус вершин {r.min():.4f}..{r.max():.4f}')
