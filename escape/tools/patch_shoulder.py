#!/usr/bin/env python3
"""给肩骨（5=shL / 8=shR）在每个片段上叠一个固定的"垂臂"角度。

mannequin 这套模型的网格和骨架都是 T-pose，两条手臂沿 ±X 横着；直接改动画角、
改骨枢轴、改顶点都会把肩撕开。权重已经用 rig2char --softskin 抹平了，这里只补
一个世界 Z 轴的上臂下沉（左臂 -deg，右臂 +deg），让它看起来是自然垂手。
欧拉顺序是 Ry·Rx·Rz，所以先还原矩阵、左乘世界旋转、再重新分解。
"""
import json, math, sys
import numpy as np

def m(rx, ry, rz):
    cx, sx = math.cos(rx), math.sin(rx)
    cy, sy = math.cos(ry), math.sin(ry)
    cz, sz = math.cos(rz), math.sin(rz)
    Rx = np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])
    Ry = np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])
    Rz = np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
    return Ry @ Rx @ Rz

def d(R):
    ry = math.atan2(R[0,2], R[2,2])
    rx = -math.asin(max(-1.0, min(1.0, R[2,1])))
    rz = math.atan2(R[1,0], R[1,1])
    return rx, ry, rz

p = sys.argv[1] if len(sys.argv) > 1 else 'escape/assets/models/clips.json'
deg = float(sys.argv[2]) if len(sys.argv) > 2 else 38.0
elbow = float(sys.argv[3]) if len(sys.argv) > 3 else 0.0   # 肘部恒定弯曲：源动画第 0 帧肘就已经弯了，anim0 基准会把这一截丢掉
clip = json.load(open(p))
for name, frames in clip.items():
    for f in frames:
        for b, sgn in ((5, -1.0), (8, 1.0)):
            a = math.radians(deg) * sgn
            Rz = np.array([[math.cos(a), -math.sin(a), 0],[math.sin(a), math.cos(a), 0],[0,0,1]])
            e = d(Rz @ m(*f[b]))
            f[b] = [round(float(x), 6) for x in e]
        if elbow:
            for b, sgn in ((6, -1.0), (9, 1.0)):
                a = math.radians(elbow) * sgn
                Ry = np.array([[math.cos(a), 0, math.sin(a)],[0,1,0],[-math.sin(a), 0, math.cos(a)]])
                e = d(Ry @ m(*f[b]))
                f[b] = [round(float(x), 6) for x in e]
json.dump(clip, open(p, 'w'), separators=(',', ':'))
print('肩部下沉 %.0f° 已写入 %s' % (deg, p))
