#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 GLB 自带的动画片段烘成引擎 17 骨的逐帧欧拉角。

引擎的 bones 是 17 根、每根给「绕自己枢轴、世界轴」的欧拉角，父子链累积相乘。
所以对每根骨只要 L_b = A_parent^-1 · A_b（A 为世界旋转），再按 Ry·Rx·Rz 分解即可。
"""
import numpy as np

FPS = 30


def _quat(x, y, z, w):
    n = x * x + y * y + z * z + w * w
    if n < 1e-12:
        return np.eye(3)
    s = 2.0 / n
    return np.array([
        [1 - s * (y * y + z * z), s * (x * y - z * w), s * (x * z + y * w)],
        [s * (x * y + z * w), 1 - s * (x * x + z * z), s * (y * z - x * w)],
        [s * (x * z - y * w), s * (y * z + x * w), 1 - s * (x * x + y * y)]])


def _sample(times, values, t, n, slerp):
    """在时间 t 取插值。values 已 reshape 成 (k, n)。"""
    if t <= times[0]:
        return values[0]
    if t >= times[-1]:
        return values[-1]
    i = int(np.searchsorted(times, t)) - 1
    i = max(0, min(i, len(times) - 2))
    t0, t1 = times[i], times[i + 1]
    u = 0.0 if t1 <= t0 else (t - t0) / (t1 - t0)
    a, b = values[i], values[i + 1]
    if slerp:
        d = float(np.dot(a, b))
        if d < 0:
            b = -b
            d = -d
        if d > 0.9995:
            q = a + u * (b - a)
        else:
            th = np.arccos(np.clip(d, -1, 1))
            s = np.sin(th)
            q = (np.sin((1 - u) * th) * a + np.sin(u * th) * b) / s
        return q / (np.linalg.norm(q) + 1e-9)
    return a + u * (b - a)


def bake(js, bin_, joints, depth, bone_of, parent_of, name_of_bone, names,
         clip_names, fps=FPS, max_frames=32):
    """返回 {clip: [[ [rx,ry,rz] x17 ] x frames]}。"""
    acc = js['accessors']
    bvs = js['bufferViews']
    from glb2char import accessor

    # 静态（rest）世界旋转，用来把动画旋转换算成「相对 rest 的增量」
    par = {}
    for i, nd in enumerate(js['nodes']):
        for c2 in nd.get('children', []):
            par[c2] = i
    order = sorted(range(len(js['nodes'])), key=lambda i: depth.get(i, 0))
    Wr = [np.eye(3) for _ in js['nodes']]
    for i in order:
        q0 = js['nodes'][i].get('rotation', [0, 0, 0, 1])
        R = _quat(*q0)
        p = par.get(i, -1)
        Wr[i] = (Wr[p] @ R) if p >= 0 else R
    # 每根引擎骨的代表关节：该骨名下层级最深的那根
    rep = []
    for b in range(len(parent_of)):
        cand = [ji for ji, ni in enumerate(joints) if bone_of(names[ni]) == b]
        rep.append(max(cand, key=lambda k: depth.get(joints[k], 0)) if cand else None)

    tracks = {}
    for an in js.get('animations', []):
        if clip_names and an.get('name', '') not in clip_names:
            continue
        # 每个 node 在该片段的 TRS 通道
        ch = {}
        for c in an['channels']:
            nd = c['target']['node']
            path = c['target']['path']
            sp = an['samplers'][c['sampler']]
            t = accessor(js, bin_, sp['input']).reshape(-1)
            n = {'translation': 3, 'rotation': 4, 'scale': 3}.get(path, 0)
            if not n:
                continue
            v = accessor(js, bin_, sp['output']).reshape(-1, n)
            ch.setdefault(nd, {})[path] = (t, v)
        if not ch:
            continue
        dur = max(float(max(v[0][-1] for v in d.values())) for d in ch.values())
        frames = int(min(max_frames, max(4, round(dur * fps))))
        out = []
        for fi in range(frames):
            t = dur * fi / float(frames)
            W = [np.eye(3) for _ in js['nodes']]
            for i in order:
                nd = js['nodes'][i]
                tr = ch.get(i, {})
                if 'rotation' in tr:
                    q = _sample(tr['rotation'][0], tr['rotation'][1], t, 4, True)
                    R = _quat(q[0], q[1], q[2], q[3])
                else:
                    q0 = nd.get('rotation', [0, 0, 0, 1])
                    R = _quat(*q0)
                p = par.get(i, -1)
                W[i] = (W[p] @ R) if p >= 0 else R
            # 增量旋转：C_b = 动画世界旋转 · rest 世界旋转ᵀ
            A = [np.eye(3) for _ in range(len(parent_of))]
            for b in range(len(parent_of)):
                ji = rep[b]
                if ji is None:
                    continue
                nj = joints[ji]
                A[b] = W[nj] @ Wr[nj].T
            row = []
            for b in range(len(parent_of)):
                p = parent_of[b]
                L = A[b] if p < 0 else (A[p].T @ A[b])
                L = L / (np.linalg.det(L) ** (1.0 / 3.0) + 1e-12) if abs(np.linalg.det(L)) > 1e-6 else L
                rx = -np.arcsin(np.clip(L[2, 1], -1, 1))
                cx = np.cos(rx)
                if abs(cx) < 1e-5:
                    ry, rz = 0.0, np.arctan2(-L[0, 1], L[1, 1])
                else:
                    ry = np.arctan2(L[0, 2], L[2, 2])
                    rz = np.arctan2(L[1, 0], L[1, 1])
                row.append([round(float(rx), 4), round(float(ry), 4), round(float(rz), 4)])
            out.append(row)
        tracks[an.get('name', 'clip%d' % len(tracks))] = out
    return tracks
