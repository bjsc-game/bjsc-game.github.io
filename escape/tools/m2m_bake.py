#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 Mesh2Motion/Quaternius 的 meshopt 压缩动画（three.js 解码后的四元数轨道）
烘成引擎 17 骨的逐帧欧拉角。轨道由 m2m_dump.py 从浏览器导出成 m2m_raw.json。"""
import sys, os, json, argparse
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rig2char, clipbake
from clipbake import _quat, _sample

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--raw', required=True)
    ap.add_argument('--skeleton', required=True, help='同一套骨架的 glb（取 rest 与节点名）')
    ap.add_argument('--out', required=True)
    ap.add_argument('--take', action='append', default=[])
    ap.add_argument('--fps', type=int, default=24)
    ap.add_argument('--maxf', type=int, default=64)
    a = ap.parse_args()

    raw = json.load(open(a.raw))
    js, _ = rig2char.read_glb(a.skeleton)
    nodes = js['nodes']
    names = [n.get('name', '') for n in nodes]
    par = {}
    for i, nd in enumerate(nodes):
        for c in nd.get('children', []):
            par[c] = i
    depth = {}
    def _walk(i, d):
        depth[i] = d
        for c in nodes[i].get('children', []):
            _walk(c, d + 1)
    for r in js['scenes'][0]['nodes']:
        _walk(r, 0)
    Wr = [np.eye(3) for _ in nodes]
    for i in sorted(range(len(nodes)), key=lambda k: depth.get(k, 0)):
        R = _quat(*nodes[i].get('rotation', [0, 0, 0, 1]))
        p = par.get(i, -1)
        Wr[i] = (Wr[p] @ R) if p >= 0 else R

    rep = []
    for b in range(len(rig2char.PARENT_OF)):
        cand = [i for i, nm in enumerate(names) if rig2char.bone_of(nm) == b]
        if not cand:
            rep.append(None); continue
        # 腰(1) 取最浅的 source 骨当枢轴，胸(2) 取最深的：这样三段脊椎的弯折
        # 会被分到腰、胸两个枢轴上，而不是全堆在胸上把人折成"腰直立、上身仰倒"。
        rep.append(min(cand, key=lambda k: depth.get(k, 0)) if b == 1
                   else max(cand, key=lambda k: depth.get(k, 0)))

    out = {}
    if os.path.exists(a.out):
        out = json.load(open(a.out))
    takes = [t.split('=') for t in a.take]
    for key, src in takes:
        d = raw[src]
        # 用这套动画文件自己的初始节点 TRS 当 rest（skeleton.glb 的摆法与它差 90~180°）
        rst = d.get('rest') or {}
        Wr2 = [np.eye(3) for _ in nodes]
        for i in sorted(range(len(nodes)), key=lambda k: depth.get(k, 0)):
            q0 = rst.get(names[i], {}).get('q') or list(nodes[i].get('rotation', [0, 0, 0, 1]))
            R = _quat(*q0)
            p = par.get(i, -1)
            Wr2[i] = (Wr2[p] @ R) if p >= 0 else R
        WrUse = Wr2
        dur = float(d['dur'])
        tracks = d['tracks']
        frames = int(min(a.maxf, max(4, round(dur * a.fps))))
        res = []
        for fi in range(frames):
            t = dur * fi / float(frames)
            W = [np.eye(3) for _ in nodes]
            for i in sorted(range(len(nodes)), key=lambda k: depth.get(k, 0)):
                td = tracks.get(names[i]) or {}
                tr = td.get('q')
                if tr:
                    q = _sample(np.array(tr['times'], float), np.array(tr['values'], float).reshape(-1, 4), t, 4, True)
                    R = _quat(q[0], q[1], q[2], q[3])
                else:
                    R = _quat(*nodes[i].get('rotation', [0, 0, 0, 1]))
                p = par.get(i, -1)
                W[i] = (W[p] @ R) if p >= 0 else R
            A = [np.eye(3) for _ in range(len(rig2char.PARENT_OF))]
            for b in range(len(rig2char.PARENT_OF)):
                if rep[b] is None:
                    continue
                A[b] = W[rep[b]] @ WrUse[rep[b]].T
            row = []
            for b in range(len(rig2char.PARENT_OF)):
                p = rig2char.PARENT_OF[b]
                L = A[b] if p < 0 else (A[p].T @ A[b])
                rx = -np.arcsin(np.clip(L[2, 1], -1, 1))
                cx = np.cos(rx)
                if abs(cx) < 1e-5:
                    ry, rz = 0.0, np.arctan2(-L[0, 1], L[1, 1])
                else:
                    ry = np.arctan2(L[0, 2], L[2, 2])
                    rz = np.arctan2(L[1, 0], L[1, 1])
                # 源骨架的脊椎链沿 -Z 长（Unreal 命名的那套），局部坐标里的 X 轴和
                # 引擎的 Y-up 骨链镜像，所以腰/胸的俯仰要取反；髋是根骨吃世界增量，不动。
                if b in (1, 2):
                    rx = -rx
                row.append([rx, ry, rz])
            res.append(row)
        # 欧拉分解会随机挑 ±π 那一侧的等价解，逐帧线性插值就会甩腿。
        # 每根骨按上一帧把角度拉回最近的等价分支。
        prev = [[0.0, 0.0, 0.0] for _ in res[0]]
        for fi, row in enumerate(res):
            for b, v in enumerate(row):
                for k in range(3):
                    while v[k] - prev[b][k] > np.pi:
                        v[k] -= 2 * np.pi
                    while v[k] - prev[b][k] < -np.pi:
                        v[k] += 2 * np.pi
                prev[b] = list(v)
                row[b] = [round(float(x), 4) for x in row[b]]
        out[key] = res
        print('%-8s <- %-14s %5.2fs %2d 帧' % (key, d['name'], dur, frames))
    json.dump(out, open(a.out, 'w'), separators=(',', ':'))
    print('写入 %s %d KB: %s' % (a.out, os.path.getsize(a.out) // 1024, list(out.keys())))

if __name__ == '__main__':
    main()
