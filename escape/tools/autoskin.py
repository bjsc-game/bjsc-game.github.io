#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把「没有骨架的模型」自动套到引擎 17 骨上。

用法：
  python3 autoskin.py my_model.glb --out escape/assets/models/m_student.js --mode student

做法：按身高归一、脚底对 y=0、水平居中，然后每个顶点按到 17 段骨的距离取最近两根做权重，
关节处自动过渡。模型不用自带骨架、不用绑定，导出后直接能被引擎蒙皮、播 walk/run 片段。
"""
import os
import sys
import json
import struct
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import glb2char
import rig2char

PARENT_OF = rig2char.PARENT_OF


def load_mesh(path):
    """读 .glb / .gltf(内嵌) / .obj 的三角网格，多个 mesh 合并。"""
    ext = os.path.splitext(path)[1].lower()
    if ext == '.obj':
        P, F = [], []
        for line in open(path, errors='ignore'):
            if line.startswith('v '):
                P.append([float(x) for x in line.split()[1:4]])
            elif line.startswith('f '):
                idx = [int(t.split('/')[0]) - 1 for t in line.split()[1:]]
                for i in range(1, len(idx) - 1):
                    F.append([idx[0], idx[i], idx[i + 1]])
        return np.array(P, np.float64), np.array(F, np.int64)

    js, bin_ = rig2char.read_glb(path)
    W = rig2char.world_mats(js)
    Ps, Fs, off = [], [], 0
    for i, nd in enumerate(js['nodes']):
        if 'mesh' not in nd:
            continue
        M = W[i]
        for pr in js['meshes'][nd['mesh']]['primitives']:
            V = rig2char.accessor(js, bin_, pr['attributes']['POSITION']).astype(np.float64)
            Vw = (np.hstack([V, np.ones((len(V), 1))]) @ M.T)[:, :3]
            idx = rig2char.accessor(js, bin_, pr['indices']).astype(np.int64).ravel().reshape(-1, 3)
            Ps.append(Vw); Fs.append(idx + off); off += len(V)
    return np.vstack(Ps), np.vstack(Fs).astype(np.int64)


def seg_dist(P, a, b):
    ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab + 1e-12), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)


def main():
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('mesh')
    ap.add_argument('--out', required=True)
    ap.add_argument('--mode', default='student')
    ap.add_argument('--rig', default=os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                                  '../assets/models/rig17.json'),
                   help='骨架 JSON（17 个枢轴点）；默认读 assets/models/rig17.json')
    ap.add_argument('--height', type=float, default=1.75)
    ap.add_argument('--face', type=float, default=180.0, help='绕 Y 转多少度让脸朝 -Z')
    ap.add_argument('--col', default='0.72,0.66,0.60')
    ap.add_argument('--anims', default='walk,run,')
    ap.add_argument('--tris', type=int, default=14000)
    ap.add_argument('--arm-drop', type=float, default=58.0,
                    help='T-pose 模型把手臂烘成下垂的角度；本来就是 A-pose 的给 0')
    a = ap.parse_args()

    P, F = load_mesh(a.mesh)
    if 'rig' in a.rig or os.path.exists(a.rig):
        B = np.array(json.load(open(a.rig)), np.float64)
    else:
        raise SystemExit('缺少骨架文件 rig17.json')

    # 归一：脚底贴 y=0，身高 1.75，水平居中
    h = float(P[:, 1].max() - P[:, 1].min())
    P = (P - P.min(0)) * (a.height / max(h, 1e-6))
    P[:, 0] -= (P[:, 0].max() + P[:, 0].min()) / 2.0
    P[:, 2] -= (P[:, 2].max() + P[:, 2].min()) / 2.0
    if a.face:
        th = np.radians(a.face)
        R = np.array([[np.cos(th), 0, np.sin(th)], [0, 1, 0], [-np.sin(th), 0, np.cos(th)]])
        P = P @ R.T
        B = B @ R.T

    # 每根骨给一段（自己的枢轴 → 子枢轴的加权中心），按最近两段做权重
    segs = []
    for b in range(17):
        kids = [k for k in range(17) if PARENT_OF[k] == b]
        if kids:
            end = np.mean([B[k] for k in kids], axis=0)
        else:
            end = B[b] + np.array([0, 0.06, 0])
        if np.linalg.norm(end - B[b]) < 1e-4:
            end = B[b] + np.array([0, 0.06, 0])
        segs.append((B[b], end))
    D = np.stack([seg_dist(P, s0, s1) for s0, s1 in segs], 1)      # (n,17)
    order = np.argsort(D, axis=1)
    d0 = D[np.arange(len(P)), order[:, 0]]
    d1 = D[np.arange(len(P)), order[:, 1]]
    w0 = 1.0 / (d0 ** 2 + 1e-4)
    w1 = 1.0 / (d1 ** 2 + 1e-4) * np.clip(1.0 - (d1 - d0) / 0.09, 0, 1)   # 只让关节附近承接第二根
    s = w0 + w1
    w0, w1 = w0 / s, w1 / s
    SK = np.zeros((len(P), 8), np.uint8)
    SK[:, 0] = order[:, 0]
    SK[:, 1] = order[:, 1]
    SK[:, 4] = np.clip(w0 * 255, 0, 255)
    SK[:, 5] = np.clip(w1 * 255, 0, 255)

    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    fn /= (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-9)
    N = np.zeros_like(P)
    for k in range(3):
        np.add.at(N, F[:, k], fn)
    N /= (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)

    # 减面：体素聚类，权重一起搬（主骨不同的顶点不并格，避免衣摆被腿拽成薄片）
    C = np.tile(np.array([float(x) for x in a.col.split(',')], np.float64), (len(P), 1))
    if len(F) > a.tris:
        UV0 = np.zeros((len(P), 2))
        cell = 0.0035 * a.height
        best = None
        for _ in range(18):
            P2, N2, C2, UV2, SK2, F2 = rig2char.cluster(P, N, C, UV0, SK, F, cell)
            best = (P2, N2, C2, SK2, F2)
            if len(F2) <= a.tris:
                break
            cell *= 1.22
        P, N, C, SK, F = best
        print('   减面到 %d 面' % len(F))

    if a.arm_drop:
        P, N, B = rig2char.apose(P, N, SK, B, a.arm_drop)
    glb2char.ARMS_BAKED = True
    glb2char.ANIM = None
    if a.anims.strip(','):
        # 片段已单独烘好放在 assets/models/clips.json，模型文件只管几何和权重
        cf = os.path.join(os.path.dirname(a.rig), 'clips.json')
        if os.path.exists(cf):
            allcl = json.load(open(cf))
            glb2char.ANIM = {k: allcl[k] for k in a.anims.split(',') if k in allcl} or None
    size = glb2char.emit(a.out, P, N, C, F, a.mode, 'autoskin %s' % os.path.basename(a.mesh),
                         UV=None, SK=SK, BONES=B)
    print('%s: %d 顶点 %d 面, %d KB' % (a.out, len(P), len(F), size // 1024))


if __name__ == '__main__':
    main()
