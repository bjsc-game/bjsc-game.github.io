#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""给"要用手"的动作（扔东西、推门）手写右臂关键帧。

Mixamo 这几段的手臂通道是坏的（卡在 T-pose），腿和躯干是真的。右臂手腕姿态
按实测的轴语义给：SHR=[前后摆, 0, 放下]，[2]=1.4 垂在身侧、0 侧平举、负值举过顶；
[0] 负=向前、正=向后。肘 ELR=[b,0,0] 是弯度。
"""
import json, argparse

SHR, SHL, ELL, ELR = 8, 5, 6, 9

THROW = [  # 帧, [前后, 0, 放下], 肘
 (0,  [0.00, 0, 1.40], 0.40),
 (6,  [-0.30, 0, 0.95], 0.70),
 (12, [0.60, 0, -0.55], 0.95),
 (18, [0.30, 0, -0.75], 1.10),
 (24, [-1.30, 0, 0.30], 0.15),
 (30, [-1.10, 0, 0.70], 0.30),
 (40, [-0.40, 0, 1.15], 0.45),
 (52, [0.00, 0, 1.40], 0.40),
]
OPEN = [
 (0,   [0.00, 0, 1.40], 0.40),
 (24,  [-1.20, 0, 1.20], 0.20),
 (40,  [-1.35, 0, 1.30], 0.10),
 (80,  [-1.20, 0, 1.30], 0.12),
 (110, [-0.50, 0, 1.38], 0.30),
 (152, [0.00, 0, 1.40], 0.40),
]

def track(keys, N):
    out = []
    for f in range(N):
        for i in range(len(keys) - 1):
            k0, k1 = keys[i], keys[i + 1]
            if k0[0] <= f <= k1[0]:
                u = (f - k0[0]) / float(k1[0] - k0[0]) if k1[0] > k0[0] else 0.0
                s = [round(k0[1][j] + (k1[1][j] - k0[1][j]) * u, 4) for j in range(3)]
                e = round(k0[2] + (k1[2] - k0[2]) * u, 4)
                out.append((s, e)); break
        else:
            out.append((list(keys[-1][1]), keys[-1][2]))
    return out

def apply(c, name, keys):
    if name not in c or not c[name]:
        print('  没有片段', name); return
    fr = c[name]; N = len(fr); tr = track(keys, N)
    for fi, f in enumerate(fr):
        (s, e) = tr[fi]
        f[SHR] = [s[0], 0.0, s[2]]
        f[SHL] = [-0.10, 0.0, -1.42]      # 左臂自然垂着，别跟着挥
        f[ELL] = [-0.40, 0.0, 0.0]
        f[ELR] = [e, 0.0, 0.0]
    print('  右手 %-6s %3d 帧' % (name, N))

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--file', default='')
    a = ap.parse_args()
    c = json.load(open(a.file))
    apply(c, 'throw', THROW)
    apply(c, 'open', OPEN)
    json.dump(c, open(a.file, 'w'), separators=(',', ':'))
    print('  ->', a.file)
