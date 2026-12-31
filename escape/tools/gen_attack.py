#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成男主的「挥手扇打」攻击片段（动作库里没有攻击动作时用）。

17 骨、每根绕自己枢轴的世界轴欧拉（Ry·Rx·Rz）：
    [1] = 手臂前后举（+前 +? 实际正=前）
    [2] = 手臂从 T 形放下（左负右正，垂手约 ±1.40）
    [0] = 绕骨轴的前后摆 / 微动
做法：右臂从垂手抬到身前，再快速下压回位，躯干跟着扭一下，右腿前跨半步。
"""
import json, sys, math

p = sys.argv[1] if len(sys.argv) > 1 else 'escape/assets/models/clips.json'
N = int(sys.argv[2]) if len(sys.argv) > 2 else 24

def lerp(a, b, t):
    return a + (b - a) * t

def seg(i, a, b):
    """把 i 映射到 [a,b) 内的 0..1 并做 smoothstep"""
    if i < a or i >= b: return None
    t = (i - a) / float(b - a)
    return t * t * (3 - 2 * t)

KEYS = [
    # 帧, 右臂 [rx, 前举, 放下], 胸扭, 头扭, 右髋, 左髋
    (0,  [0.00, 0.00, 1.40], 0.00,  0.00,  0.00, 0.00),
    (6,  [-0.30, 0.35, 0.10], -0.12, -0.10, -0.24, 0.12),
    (10, [-0.45, 0.42, -0.72], -0.18, -0.14, -0.30, 0.18),
    (14, [0.05, 0.55, 0.80], 0.24,  0.12, -0.16, 0.08),
    (17, [0.10, 0.15, 1.28], 0.10,  0.03, -0.05, 0.02),
    (23, [0.00, 0.00, 1.40], 0.00,  0.00,  0.00, 0.00),
]

out = []
for i in range(N):
    a = KEYS[0]
    b = KEYS[-1]
    for k in range(len(KEYS) - 1):
        if KEYS[k][0] <= i <= KEYS[k + 1][0]:
            a, b = KEYS[k], KEYS[k + 1]
            break
    u = 0.0 if b[0] == a[0] else (i - a[0]) / float(b[0] - a[0])
    u = u * u * (3 - 2 * u)
    arm = [lerp(a[1][j], b[1][j], u) for j in range(3)]
    chest = lerp(a[2], b[2], u)
    head = lerp(a[3], b[3], u)
    hipR = lerp(a[4], b[4], u)
    hipL = lerp(a[5], b[5], u)

    A = [[0.0, 0.0, 0.0] for _ in range(17)]
    A[8] = [round(arm[0], 4), round(arm[1], 4), round(arm[2], 4)]      # 右肩/上臂
    A[9] = [round(-(0.18 + 0.55 * max(0.0, arm[1] - 0.6)), 4), 0.0, 0.0]  # 右肘：举起来时弯
    A[10] = [0.10, 0.0, 0.0]
    A[5] = [round(0.06 * chest, 4), 0.0, -1.40]                        # 左臂垂着，随躯干轻摆
    A[6] = [-0.16, 0.0, 0.0]
    A[7] = [0.10, 0.0, 0.0]
    A[3] = [0.0, round(chest, 4), 0.0]                                  # 胸
    A[2] = [0.0, round(chest * 0.5, 4), 0.0]                            # 腰跟着带一点
    A[4] = [0.02, round(head, 4), 0.0]                                  # 头
    A[11] = [round(hipR, 4), 0.0, 0.0]
    A[12] = [round(max(0.0, -hipR) * 0.9, 4), 0.0, 0.0]
    A[14] = [round(hipL, 4), 0.0, 0.0]
    A[15] = [round(max(0.0, hipL) * 0.8, 4), 0.0, 0.0]
    out.append(A)

c = json.load(open(p))
if 'attack' in c and 'attack_ghost' not in c:
    c['attack_ghost'] = c['attack']      # 女鬼的僵尸抓留着，重烘她时用这个键
c['attack'] = out
json.dump(c, open(p, 'w'), separators=(',', ':'))
print('attack: %d 帧（挥手扇打），写入 %s' % (N, p))
