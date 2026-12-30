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
    A[5] = [0.10 + 0.07 * math.sin(ph), -lead, -0.05]
    A[8] = [0.10 + 0.07 * math.sin(ph + 0.45), lead, 0.05]
    # 肘微屈，手掌略向内
    A[6] = [0.24 + 0.06 * math.sin(ph * 2), 0.0, 0.0]
    A[9] = [0.24 + 0.06 * math.sin(ph * 2 + 0.5), 0.0, 0.0]
    A[7] = [0.10, 0.0, 0.0]
    A[10] = [0.10, 0.0, 0.0]
    # 躯干与头：极慢的漂移，幅度小到几乎看不出
    A[1] = [0.012 * math.sin(ph * 0.7), 0.0, 0.010 * math.sin(ph * 0.5)]
    A[2] = [0.018 * math.sin(ph * 0.8 + 0.6), 0.0, 0.0]
    A[4] = [0.020 * math.sin(ph * 0.5 + 1.0), 0.0, 0.045 * math.sin(ph * 0.35)]
    out.append([[round(float(x), 4) for x in b] for b in A])

c = json.load(open(p))
c['float'] = out
json.dump(c, open(p, 'w'), separators=(',', ':'))
print('float: %d 帧，前举 %.2f rad，写入 %s' % (frames, lead, p))
