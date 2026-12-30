#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""BVH -> 引擎 17 骨逐帧欧拉角（clips.json 同格式）。

为什么不用「世界旋转增量」那套：LAFAN1 的 BVH 骨架坐标轴和引擎完全不是一回事
（它的骨骼沿 X 铺开，膝盖弯绕的轴落到引擎里就成了 ry，腿会横着折），
直接搬世界增量会把腿和手臂全拧成反关节。

这里改成只看「骨的方向」：
  1. 每帧算出源骨架各关节的世界位置，取骨骼段方向 dir_src(t)；
  2. 用 rest 帧把 dir_src(0) 对齐到引擎该骨 rest 方向，得到每骨的固定补偿 Q；
  3. 目标方向 = Q · dir_src(t)，再求「引擎 rest 方向 -> 目标方向」的最小旋转；
  4. 沿父链解出局部角，按引擎的 ZYX 约定取欧拉。
方向对，关节就不会反折；代价是丢掉骨骼自转（扭转），对手臂和腿看不出来。
"""
import sys, os, json, math, argparse, re
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rig2char

SRC = {0: 'Hips', 1: 'Spine', 2: 'Spine2', 3: 'Neck', 4: 'Head',
       5: 'LeftArm', 6: 'LeftForeArm', 7: 'LeftHand',
       8: 'RightArm', 9: 'RightForeArm', 10: 'RightHand',
       11: 'LeftUpLeg', 12: 'LeftLeg', 13: 'LeftFoot',
       14: 'RightUpLeg', 15: 'RightLeg', 16: 'RightFoot'}
CHILD = {0: 1, 1: 2, 2: 3, 3: 4, 5: 6, 6: 7, 8: 9, 9: 10, 11: 12, 12: 13, 14: 15, 15: 16}
TERM = {4: 3, 7: 6, 10: 9, 13: 12, 16: 15}
PARENT = rig2char.PARENT_OF


def parse_bvh(path):
    lines = open(path, encoding='utf-8', errors='ignore').read().splitlines()
    hi = lines.index('MOTION')
    names, parents, offs, chans = [], [], [], []
    stack, i = [], 0
    while i < hi:
        s = lines[i].strip()
        if s.startswith('ROOT') or s.startswith('JOINT'):
            names.append(s.split()[1])
            parents.append(stack[-1] if stack else -1)
            offs.append(np.zeros(3))
            chans.append([])
            stack.append(len(names) - 1)
        elif s.startswith('End Site'):
            i += 2
        elif s.startswith('OFFSET') and stack:
            if not chans[stack[-1]] and not offs[stack[-1]].any():
                offs[stack[-1]] = np.array([float(x) for x in s.split()[1:4]])
        elif s.startswith('CHANNELS') and stack:
            p = s.split()
            chans[stack[-1]] = p[2:2 + int(p[1])]
        elif s == '}':
            if stack:
                stack.pop()
        i += 1
    body = lines[hi:]
    nf = int(body[1].split(':')[1])
    ft = float(body[2].split(':')[1])
    data = [list(map(float, ln.split())) for ln in body[3:] if len(ln.split()) >= 3][:nf]
    return names, parents, np.array(offs), chans, np.array(data), ft


def rot(axis, deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    if axis == 'X':
        return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
    if axis == 'Y':
        return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def frame_state(frames, f, chans, parents, offs):
    nj = len(parents)
    R = [np.eye(3)] * nj
    P = [np.zeros(3)] * nj
    local = [np.eye(3)] * nj
    col = 0
    for j in range(nj):
        M = np.eye(3)
        for ch in chans[j]:
            if ch.endswith('rotation'):
                M = M @ rot(ch[0], frames[f][col])
            col += 1
        local[j] = M
    for j in range(nj):
        p = parents[j]
        if p < 0:
            R[j] = local[j]
            P[j] = offs[j]
        else:
            R[j] = R[p] @ local[j]
            P[j] = P[p] + R[p] @ offs[j]
    return R, P


def min_rot(a, b):
    a = a / (np.linalg.norm(a) + 1e-9)
    b = b / (np.linalg.norm(b) + 1e-9)
    v = np.cross(a, b)
    c = float(a @ b)
    n = np.linalg.norm(v)
    if n < 1e-8:
        if c > 0:
            return np.eye(3)
        ax = np.cross(a, [1.0, 0.0, 0.0])
        if np.linalg.norm(ax) < 1e-6:
            ax = np.cross(a, [0.0, 0.0, 1.0])
        ax = ax / np.linalg.norm(ax)
        return 2 * np.outer(ax, ax) - np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def engine_rest_dirs(model_js):
    s = open(model_js).read()
    m = re.search(r'bones:\[(\s*\[[^\]]*\]\s*(?:,\s*\[[^\]]*\]\s*)*)\]', s)
    if not m:
        raise SystemExit('读不到 bones')
    B = np.array([[float(x) for x in row.split(',')] for row in re.findall(r'\[([^\[\]]+)\]', m.group(1))])
    dirs = {}
    for b in range(17):
        d = (B[CHILD[b]] - B[b]) if b in CHILD else (B[b] - B[TERM[b]])
        dirs[b] = d / (np.linalg.norm(d) + 1e-9)
    return dirs



CHAIN = {0: ['Hips'], 1: ['Spine'], 2: ['Spine1', 'Spine2'], 3: ['Neck'], 4: ['Head'],
         5: ['LeftShoulder', 'LeftArm'], 6: ['LeftForeArm'], 7: ['LeftHand'],
         8: ['RightShoulder', 'RightArm'], 9: ['RightForeArm'], 10: ['RightHand'],
         11: ['LeftUpLeg'], 12: ['LeftLeg'], 13: ['LeftFoot'],
         14: ['RightUpLeg'], 15: ['RightLeg'], 16: ['RightFoot']}


def axis_frame(names, parents, offs):
    idx = {n: i for i, n in enumerate(names)}
    pos = np.zeros((len(names), 3))
    for j in range(len(names)):
        pos[j] = (pos[parents[j]] + offs[j]) if parents[j] >= 0 else offs[j]
    up = pos[idx['Spine2']] - pos[idx['Hips']]
    up /= np.linalg.norm(up)
    left = pos[idx['LeftUpLeg']] - pos[idx['RightUpLeg']]
    left -= up * float(left @ up)
    left /= np.linalg.norm(left)
    fwd = np.cross(left, up)
    M = np.stack([left, up, fwd])
    return M

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--bvh', required=True)
    ap.add_argument('--model', required=True)
    ap.add_argument('--out', default='escape/assets/models/clips.json')
    ap.add_argument('--key', required=True)
    ap.add_argument('--start', type=int, default=0)
    ap.add_argument('--frames', type=int, default=40)
    ap.add_argument('--fps', type=int, default=24)
    ap.add_argument('--maxf', type=int, default=64)
    a = ap.parse_args()

    names, parents, offs, chans, frames, ft = parse_bvh(a.bvh)
    idx = {n: i for i, n in enumerate(names)}
    src_fps = 1.0 / ft
    M = axis_frame(names, parents, offs)
    locals_, _ = frame_state(frames, max(0, a.start), chans, parents, offs)
    R0 = {}
    for b, chain in CHAIN.items():
        R = np.eye(3)
        for nm in chain:
            R = R @ locals_[idx[nm]]
        R0[b] = M @ R @ M.T
    n_out = min(a.maxf, a.frames)
    f0 = max(0, a.start)
    _, Pr = frame_state(frames, f0, chans, parents, offs)
    edir = engine_rest_dirs(a.model)

    Q = {}
    for b, jn in SRC.items():
        j, c = idx[jn], idx[SRC[CHILD[b]] if b in CHILD else SRC[TERM[b]]]
        d = (Pr[j] - Pr[c]) if b in TERM else (Pr[c] - Pr[j])
        d = d / (np.linalg.norm(d) + 1e-9)
        Q[b] = min_rot(d, edir[b])

    res = []
    for fi in range(n_out):
        f = min(len(frames) - 1, f0 + int(round(fi * src_fps / a.fps)))
        Lc, _ = frame_state(frames, f, chans, parents, offs)
        A = [np.eye(3) for _ in range(17)]
        for b, chain in CHAIN.items():
            R = np.eye(3)
            for nm in chain:
                R = R @ Lc[idx[nm]]
            A[b] = M @ R @ M.T @ R0[b].T
            if b == 0:
                A[b] = np.eye(3)   # 根骨不吃朝向：角色朝向和位置由游戏逻辑控制

        row = []
        for b in range(17):
            p = PARENT[b]
            L = A[b] if p < 0 else (A[p].T @ A[b])
            rx = -np.arcsin(np.clip(L[2, 1], -1, 1))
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

    out = {}
    if os.path.exists(a.out):
        out = json.load(open(a.out))
    out[a.key] = res
    json.dump(out, open(a.out, 'w'), separators=(',', ':'))
    print('%s <- %-24s %2d 帧  %d KB' % (a.key, os.path.basename(a.bvh), len(res), os.path.getsize(a.out) // 1024))


if __name__ == '__main__':
    main()
