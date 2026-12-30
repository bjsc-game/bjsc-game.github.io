#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成「飘」的骨架片段：双脚并拢不动，双臂前举，只有极轻的呼吸/浮动。

引擎 17 骨，角度是绕各自枢轴的世界轴欧拉（Ry·Rx·Rz）。
手臂沿 ±X 伸出，绕世界 Y 转 ~83° 就摆到身前；腿全 0 保持并拢。
"""
import json, math, sys, os

frames = int(sys.argv[1]) if len(sys.argv) > 1 else 40
p = sys.argv[2] if len(sys.argv) > 2 else 'escape/assets/models/clips.json'
lead = float(sys.argv[3]) if len(sys.argv) > 3 else 1.45   # 前举角度（弧度）

out = []
for i in range(frames):
    ph = 2 * math.pi * i / frames
    A = [[0.0, 0.0, 0.0] for _ in range(17)]
    # 双臂前举，微微交错：不是同一张图片那样僵硬地齐平
    A[5] = [0.10 + 0.20 * math.sin(ph), -lead + 0.10 * math.sin(ph * 1.3), -0.05 + 0.10 * math.sin(ph * 0.7)]
    A[8] = [0.10 + 0.20 * math.sin(ph + 0.45), lead + 0.10 * math.sin(ph * 1.3 + 0.6), 0.05 - 0.10 * math.sin(ph * 0.7 + 0.3)]
    # 肘随手臂一起抽动，幅度比上臂小一点
    A[6] = [0.24 + 0.16 * math.sin(ph * 2 + 0.2), 0.0, 0.0]
    A[9] = [0.24 + 0.16 * math.sin(ph * 2 + 0.7), 0.0, 0.0]
    A[7] = [0.10, 0.0, 0.0]
    A[10] = [0.10, 0.0, 0.0]
    # 躯干与头：极慢的漂移，幅度小到几乎看不出
    A[1] = [0.030 * math.sin(ph * 0.7), 0.0, 0.022 * math.sin(ph * 0.5)]
    A[2] = [0.045 * math.sin(ph * 0.8 + 0.6), 0.0, 0.020 * math.sin(ph * 1.1)]
    A[4] = [0.070 * math.sin(ph * 0.5 + 1.0), 0.030 * math.sin(ph * 0.9), 0.110 * math.sin(ph * 0.35)]
    # 双脚离地后自然下垂：跖屈到脚尖朝下，膝略微松开
    A[13] = [-1.15, 0.0, 0.0]
    A[16] = [-1.15, 0.0, 0.0]
    A[12] = [0.10, 0.0, 0.0]
    A[15] = [0.10, 0.0, 0.0]
    out.append([[round(float(x), 4) for x in b] for b in A])

c = json.load(open(p))
c['float'] = out
json.dump(c, open(p, 'w'), separators=(',', ':'))
print('float: %d 帧，前举 %.2f rad，写入 %s' % (frames, lead, p))
