"""Обход glTF-сцены с мировыми матрицами: список примитивов (узел, меш, матрица)."""
import numpy as np


def node_matrix(n):
    if 'matrix' in n:
        return np.array(n['matrix'], np.float64).reshape(4, 4).T
    T = np.eye(4); R = np.eye(4); S = np.eye(4)
    if 'translation' in n: T[:3, 3] = n['translation']
    if 'rotation' in n:
        x, y, z, w = n['rotation']
        R[:3, :3] = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
    if 'scale' in n: S[0, 0], S[1, 1], S[2, 2] = n['scale']
    return T @ R @ S


def walk(j):
    """-> list of (node_index, path_names, mesh_index, world_matrix)"""
    out = []

    def rec(ni, M, path):
        n = j['nodes'][ni]
        W = M @ node_matrix(n)
        p = path + [n.get('name', f'node{ni}')]
        if 'mesh' in n: out.append((ni, p, n['mesh'], W))
        for c in n.get('children', []): rec(c, W, p)
    sc = j['scenes'][j.get('scene', 0)]
    for r in sc['nodes']: rec(r, np.eye(4), [])
    return out
