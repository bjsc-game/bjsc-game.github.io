#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""给 clips.json 里所有片段的肩骨补一个固定的「手臂下垂」旋转。

为什么需要：这套素模的骨架是 T-pose（肩->肘 沿 ±X 水平），网格却画成 A-pose
（手臂下垂 45°）。两者差 45°，动画一旦转动肩骨，手臂就被抬成「展翅」。
把 T-pose 的骨先摆回网格的 A-pose，再叠动画，手臂才落在身体两侧。

用法：patch_arms.py <clips.json> [角度(度)]
"""
import sys, json, math
import numpy as np

P = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15]


def rot_euler(rx, ry, rz):
    cx, sx = math.cos(rx), math.sin(rx)
    cy, sy = math.cos(ry), math.sin(ry)
    cz, sz = math.cos(rz), math.sin(rz)
    return np.array([
        [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx],
        [cx * sz, cx * cz, -sx],
        [-sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx]])


def euler(m):
    rx = -math.asin(max(-1.0, min(1.0, m[2, 1])))
    cx = math.cos(rx)
    if abs(cx) < 1e-5:
        return [rx, 0.0, math.atan2(-m[0, 1], m[1, 1])]
    return [rx, math.atan2(m[0, 2], m[2, 2]), math.atan2(m[1, 0], m[1, 1])]


def main():
    f = sys.argv[1]
    deg = float(sys.argv[2]) if len(sys.argv) > 2 else 45.0
    d = json.load(open(f))
    a = math.radians(deg)
    Zl = np.array([[math.cos(-a), -math.sin(-a), 0], [math.sin(-a), math.cos(-a), 0], [0, 0, 1]])
    Zr = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
    for key, frames in d.items():
        for row in frames:
            for b, Zb in ((5, Zl), (8, Zr)):
                R = rot_euler(*row[b])
                row[b] = [round(v, 4) for v in euler(Zb @ R)]
    json.dump(d, open(f, 'w'), separators=(',', ':'))
    print('patched %s  arms %.0f°' % (f, deg))


if __name__ == '__main__':
    main()
