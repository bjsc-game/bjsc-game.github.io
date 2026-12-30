#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把模型 js 里的肩/肘枢轴摆到和网格一致的 A-pose（绕世界 Z 轴下垂 45°）。

背景：这套素模的骨架是 T-pose（肩->肘 沿 ±X 水平），网格却画成 A-pose（手臂下垂）。
两者差 45°，动画一转肩骨，手臂就被抬成展翅、蒙皮还会拉出细条。
顶点不能动（动了就是拉丝），动骨头就行：骨角度为 0 时顶点不动，
但旋转中心落回了手臂上，动画叠上去才对。

用法：bonefix.py <model.js> [角度(度)]
"""
import sys, re, math
import numpy as np


def main():
    f = sys.argv[1]
    deg = float(sys.argv[2]) if len(sys.argv) > 2 else 45.0
    s = open(f).read()
    m = re.search(r'bones:\[(\s*\[[^\]]*\]\s*(?:,\s*\[[^\]]*\]\s*)*)\]', s)
    rows = re.findall(r'\[([^\[\]]+)\]', m.group(1))
    B = np.array([[float(x) for x in r.split(',')] for r in rows])
    a = math.radians(deg)

    def rz(t):
        return np.array([[math.cos(t), -math.sin(t), 0], [math.sin(t), math.cos(t), 0], [0, 0, 1]])

    # 左臂 (6,7) 绕肩 5 向下摆 -a；右臂 (9,10) 绕肩 8 向下摆 +a
    for pivot, chain, sign in ((5, (6, 7), -1), (8, (9, 10), 1)):
        P = B[pivot].copy()
        R = rz(sign * a)
        for b in chain:
            B[b] = P + R @ (B[b] - P)
    txt = ','.join('[' + ','.join('%.6g' % v for v in row) + ']' for row in B)
    s = s[:m.start(1)] + txt + s[m.end(1):]
    open(f, 'w').write(s)
    print('%s 手臂枢轴已摆到 A-pose %.0f°' % (f, deg))


if __name__ == '__main__':
    main()
