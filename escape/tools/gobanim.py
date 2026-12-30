#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 gobkit / Quaternius 模型自带的动画（节点级 rotation 轨道）烘成引擎 17 骨。

这些模型带的 Idle/Walk/Run 是给这具骨架专门做的，套它们的动作才不会有
「1.8 米真人动作压到 Q 版身上」那种崩坏。关节名是随机串，用 gob2char.JM
那张拓扑表映射；rest 用动画自己的第 0 帧（同源骨架，直接取世界增量即可）。
"""
import sys, os, json, math, argparse
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rig2char
from glb2char import accessor
from gob2char import JM

Q = lambda x, y, z, w: np.array([
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--glb', required=True)
    ap.add_argument('--out', default='escape/assets/models/clips.json')
    ap.add_argument('--take', action='append', default=[], help='片段名=源动画名')
    ap.add_argument('--fps', type=int, default=24)
    ap.add_argument('--maxf', type=int, default=64)
    ap.add_argument('--transpose', action='store_true', help='局部旋转取转置（引擎是按列向量累积，方向反了就靠这个翻回来）')
    ap.add_argument('--mat', action='store_true',
                    help='每骨写 9 数旋转矩阵而不是欧拉（欧拉在 ry 接近 180 度时会崩，小腿会拧成麻花）')
    ap.add_argument('--shoulder', type=float, default=0.0,
                    help='给肩骨叠一个世界 Z 轴下沉角度（左负右正），单位度')
    ap.add_argument('--local', action='store_true',
                    help='直接搬源骨局部旋转的绝对值（源与模型同一骨架家族时最准，手臂/肘角不会翻）')
    ap.add_argument('--rest', default='anim0', choices=['anim0', 'bind'],
                    help='anim0=用动画第0帧静止；bind=用骨架bind姿态（网格T-pose动画A-pose时必须bind，否则下垂被抵掉手臂永远横')
    ap.add_argument('--map', default='topo', choices=['topo', 'name'],
                    help='topo=按 gobkit 拓扑表；name=按关节名（Unreal/Mixamo 命名那类模型）')
    a = ap.parse_args()

    js, bin_ = rig2char.read_glb(a.glb)
    nodes = js['nodes']
    par = {}
    for i, n in enumerate(nodes):
        for c in n.get('children', []):
            par[c] = i
    depth = {}
    def walk(i, d):
        depth[i] = d
        for c in nodes[i].get('children', []):
            walk(c, d + 1)
    for r in js['scenes'][0]['nodes']:
        walk(r, 0)
    static = {}
    for i, n in enumerate(nodes):
        q = n.get('rotation', [0, 0, 0, 1])
        static[i] = Q(*q)
    order = sorted(range(len(nodes)), key=lambda k: depth.get(k, 0))

    if a.map == 'name':
        nms = [n.get('name', '') for n in nodes]
        rep = {}
        for b in range(17):
            # 排除 twist/roll/finger/toe 这类辅助骨：Unreal 骨架里 lowerarm_twist_01_l
            # 比 lowerarm_l 层级更深，取"最深"就会拿到扭骨，前臂会整条翻到胸前。
            BAD = ('twist', 'roll', 'ik_', '_ik', 'helper', 'finger',
                   'thumb', 'index', 'middle', 'ring', 'pinky', 'toe')
            cand = [i for i, nm in enumerate(nms)
                    if rig2char.bone_of(nm) == b
                    and not any(k in nm.lower() for k in BAD)]
            rep[b] = (min(cand, key=lambda k: depth.get(k, 0)) if b == 1
                      else max(cand, key=lambda k: depth.get(k, 0))) if cand else None
        # 缺的骨（无手/脚骨时）沿父链取最近已映射祖先
        for b in range(17):
            if rep[b] is None:
                p2 = rig2char.PARENT_OF[b]
                while p2 >= 0 and rep.get(p2) is None:
                    p2 = rig2char.PARENT_OF[p2]
                rep[b] = rep[p2] if p2 >= 0 else 0
    else:
        rep = {b: JM[b] for b in range(17)}
    out = {}
    if os.path.exists(a.out):
        out = json.load(open(a.out))

    for key, src in (t.split('=') for t in a.take):
        anim = next(x for x in js['animations'] if x.get('name') == src)
        tracks = {}
        tmax = 0.0
        for ch in anim['channels']:
            if ch['target']['path'] != 'rotation':
                continue
            s = anim['samplers'][ch['sampler']]
            t = accessor(js, bin_, s['input']).ravel().astype(float)
            v = accessor(js, bin_, s['output']).astype(float)
            tracks[ch['target']['node']] = (t, v)
            tmax = max(tmax, float(t[-1]))
        dur = tmax
        frames = int(min(a.maxf, max(4, round(dur * a.fps))))

        def W_at(t):
            W = [np.eye(3)] * len(nodes)
            for i in order:
                if i in tracks:
                    tt, vv = tracks[i]
                    idx = np.clip(np.searchsorted(tt, t) - 1, 0, len(tt) - 2)
                    s0 = (t - tt[idx]) / max(tt[idx + 1] - tt[idx], 1e-9)
                    if vv.shape[0] != tt.shape[0] * 4:
                        vv = vv.reshape(-1, 4)
                        idx = min(idx, len(vv) - 2)
                        q0, q1 = vv[idx], vv[idx + 1]
                    else:
                        q0 = vv[idx * 4:idx * 4 + 4]
                        q1 = vv[idx * 4 + 4:idx * 4 + 8]
                    if float(q0 @ q1) < 0:
                        q1 = -q1
                    qq = q0 * (1 - s0) + q1 * s0
                    qq /= np.linalg.norm(qq) + 1e-9
                    R = Q(*qq)
                else:
                    R = static.get(i, np.eye(3))
                p = par.get(i, -1)
                W[i] = (W[p] @ R) if p >= 0 else R
            return W

        def W_bind():
            W = [np.eye(3)] * len(nodes)
            for i in order:
                R = static.get(i, np.eye(3))
                p = par.get(i, -1)
                W[i] = (W[p] @ R) if p >= 0 else R
            return W

        Wr = W_bind() if a.rest == 'bind' else W_at(0.0)
        res = []
        def q_at(i, t):
            tt, vv = tracks[i]
            idx = np.clip(np.searchsorted(tt, t) - 1, 0, len(tt) - 2)
            s0 = (t - tt[idx]) / max(tt[idx + 1] - tt[idx], 1e-9)
            if vv.shape[0] != tt.shape[0] * 4:
                vv = vv.reshape(-1, 4)
                idx = min(idx, len(vv) - 2)
                q0, q1 = vv[idx], vv[idx + 1]
            else:
                q0 = vv[idx * 4:idx * 4 + 4]
                q1 = vv[idx * 4 + 4:idx * 4 + 8]
            if float(q0 @ q1) < 0:
                q1 = -q1
            qq = q0 * (1 - s0) + q1 * s0
            return Q(*(qq / (np.linalg.norm(qq) + 1e-9)))

        for fi in range(frames):
            tcur = dur * fi / float(frames)
            W = W_at(tcur)
            A = [np.eye(3) for _ in range(17)]
            if a.local:
                for b in range(17):
                    j = rep[b]
                    A[b] = q_at(j, tcur) if j in tracks else static.get(j, np.eye(3))
            else:
                for b in range(17):
                    A[b] = W[rep[b]] @ Wr[rep[b]].T
            A[0] = np.eye(3)
            # 缺手/脚的骨跟上一节同向，免得它们自转把手臂拧成麻花
            # 手掌/脚掌骨没有对应关节时（或者映射到的关节转了手性），跟着上一节同向，
            # 免得手指和脚掌自己翻过来 —— 之前脚掌朝天、手像僵尸爪就是这里没处理。
            for b in (7, 10):
                A[b] = A[6] if b == 7 else A[9]
            for b in (13, 16):
                A[b] = A[12] if b == 13 else A[15]
            if a.shoulder:
                sr = math.radians(a.shoulder)
                Rz_l = np.array([[math.cos(sr), math.sin(sr), 0], [-math.sin(sr), math.cos(sr), 0], [0, 0, 1]])
                Rz_r = np.array([[math.cos(sr), -math.sin(sr), 0], [math.sin(sr), math.cos(sr), 0], [0, 0, 1]])
                A[5] = Rz_l @ A[5]
                A[8] = Rz_r @ A[8]
            row = []
            for b in range(17):
                p = rig2char.PARENT_OF[b]
                L = A[b] if p < 0 else (A[p].T @ A[b])
                if a.transpose:
                    L = L.T
                if a.mat:
                    row.append([round(float(x), 5) for x in L.T.ravel()])
                    continue
                rx = -math.asin(max(-1.0, min(1.0, L[2, 1])))
                cx = math.cos(rx)
                if abs(cx) < 1e-5:
                    ry, rz = 0.0, math.atan2(-L[0, 1], L[1, 1])
                else:
                    ry = math.atan2(L[0, 2], L[2, 2])
                    rz = math.atan2(L[1, 0], L[1, 1])
                row.append([rx, ry, rz])
            res.append(row)

        prev = [[0.0, 0.0, 0.0] for _ in range(17)]
        for row in res:
            for b, v in enumerate(row):
                for k in range(3):
                    while v[k] - prev[b][k] > math.pi:
                        v[k] -= 2 * math.pi
                    while v[k] - prev[b][k] < -math.pi:
                        v[k] += 2 * math.pi
                prev[b] = list(v)
                row[b] = [round(float(x), 4) for x in row[b]]
        out[key] = res
        print('%-6s <- %-8s %.2fs %d 帧' % (key, src, dur, frames))

    json.dump(out, open(a.out, 'w'), separators=(',', ':'))
    print('写入 %s %d KB %s' % (a.out, os.path.getsize(a.out) // 1024, list(out.keys())))


if __name__ == '__main__':
    main()
