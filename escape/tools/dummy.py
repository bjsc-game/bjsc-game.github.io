#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""白模（火柴人替身）生成器：在引擎 17 骨上现造白色人体，带蒙皮权重。

用途：建模还没到位时先把骨架 + 步态做出来；等真模型一到，只要把顶点蒙到同样的 17 骨上，
直接替换 m_student.js / m_ghost.js 即可，引擎和动画一行都不用改。
"""
import os
import json
import sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import glb2char
import rig2char
import clipbake

PARENT_OF = rig2char.PARENT_OF
# 骨名（与源码 BONE_MAP 对应，便于日后比对）
BONE_NAME = ['hips', 'spine', 'chest', 'neck', 'head',
             'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR',
             'hipL', 'knL', 'anL', 'hipR', 'knR', 'anR']


def smooth(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


class Builder:
    def __init__(self):
        self.P = []
        self.C = []
        self.F = []
        self.SK = []

    def _ring(self, c, d, r, n):
        """以 c 为心、d 为轴、半径 r 的一圈点。"""
        d = d / (np.linalg.norm(d) + 1e-9)
        up = np.array([0.0, 1.0, 0.0])
        if abs(d @ up) > 0.95:
            up = np.array([1.0, 0.0, 0.0])
        u = np.cross(d, up); u /= np.linalg.norm(u) + 1e-9
        v = np.cross(d, u)
        return [(c + (u * np.cos(a) + v * np.sin(a)) * r, (u * np.cos(a) + v * np.sin(a)))
                for a in np.linspace(0, 2 * np.pi, n, endpoint=False)]

    def tube(self, a, b, r0, r1, bA, bB, rings=7, radial=12, col=0.86, blend=0.42):
        """从关节 a 到 b 的一段锥形柱；两端权重分别归骨 A、骨 B，中间平滑过渡。"""
        base = len(self.P)
        for j in range(rings):
            t = j / (rings - 1.0)
            c = a + (b - a) * t
            r = r0 + (r1 - r0) * t
            w = smooth((t - (0.5 - blend)) / (2 * blend))       # 0→1
            for p, nrm in self._ring(c, b - a, r, radial):
                self.P.append(p); self.C.append([col, col, col])
                ws = [(bA, 1 - w), (bB, w)] if bA != bB else [(bA, 1.0)]
                ws = [(b, x) for b, x in ws if x > 0.001]
                ws.sort(key=lambda z: -z[1])
                ids = [z[0] for z in ws] + [0] * (4 - len(ws))
                ww = [z[1] for z in ws] + [0] * (4 - len(ws))
                s = sum(ww) or 1.0
                self.SK.append([ids[0], ids[1], ids[2], ids[3]] +
                               [int(round(x / s * 255)) for x in ww])
        for j in range(rings - 1):
            for k in range(radial):
                i0 = base + j * radial + k
                i1 = base + j * radial + (k + 1) % radial
                i2 = i0 + radial
                i3 = i1 + radial
                self.F.append([i0, i1, i3])
                self.F.append([i0, i3, i2])
        return base

    def ball(self, c, r, bone, n=10, m=8, col=0.86, sy=1.0):
        base = len(self.P)
        for j in range(m):
            th = np.pi * j / (m - 1.0)
            for k in range(n):
                ph = 2 * np.pi * k / n
                p = np.array([np.sin(th) * np.cos(ph), np.cos(th) * sy, np.sin(th) * np.sin(ph)]) * r
                self.P.append(c + p); self.C.append([col, col, col])
                self.SK.append([bone, 0, 0, 0, 255, 0, 0, 0])
        for j in range(m - 1):
            for k in range(n):
                i0 = base + j * n + k
                i1 = base + j * n + (k + 1) % n
                i2 = i0 + n
                i3 = i1 + n
                self.F.append([i0, i2, i3])
                self.F.append([i0, i3, i1])
        return base

    def box(self, c, size, bone, col=0.80):
        """鞋/手这类小方块：用于辨认末端，不算好看。"""
        sx, sy, sz = size
        base = len(self.P)
        for dx in (-1, 1):
            for dy in (-1, 1):
                for dz in (-1, 1):
                    self.P.append(c + np.array([dx * sx, dy * sy, dz * sz]))
                    self.C.append([col, col, col])
                    self.SK.append([bone, 0, 0, 0, 255, 0, 0, 0])
        q = [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1),
             (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)]
        for f in q:
            self.F.append([base + i for i in f])
        return base

    def finish(self):
        P = np.array(self.P, np.float64)
        C = np.array(self.C, np.float64)
        F = np.array(self.F, np.int64)
        SK = np.array(self.SK, np.uint8)
        # 法线：面法线按顶点累加后归一
        fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
        fn /= (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-9)
        N = np.zeros_like(P)
        for k in range(3):
            np.add.at(N, F[:, k], fn)
        N /= (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)
        return P, N, C, F, SK


def build(Bin, col=0.86):
    """按 17 个枢轴点搭人体。B 为 17×3 的关节世界坐标（1.75m 归一后）。"""
    B = np.array(Bin, np.float64)
    # 腰/胸的枢轴由 hips→neck 之间按比例重定，源模型那串 Spine02/Spine01/Spine 的上下关系不可靠
    B[1] = B[0] + (B[3] - B[0]) * 0.20
    B[2] = B[0] + (B[3] - B[0]) * 0.62
    b = Builder()
    hips, spine, chest, neck, head = B[0], B[1], B[2], B[3], B[4]
    shL, elL, wrL = B[5], B[6], B[7]
    shR, elR, wrR = B[8], B[9], B[10]
    hipL, knL, anL = B[11], B[12], B[13]
    hipR, knR, anR = B[14], B[15], B[16]

    # 盆底：髋枢轴到腿根之间是空的，不补一块会露出胯下的大洞
    b.tube(hips + np.array([0, -0.085, 0]), hips, 0.074, 0.086, 0, 0, col=col, rings=3)
    # 躯干：髋 → 脊 → 胸 → 颈，逐段加粗再收
    b.tube(hips, spine, 0.088, 0.092, 0, 1, col=col)
    b.tube(spine, chest, 0.092, 0.104, 1, 2, col=col)
    b.tube(chest, neck, 0.104, 0.044, 2, 3, col=col)
    b.tube(neck, head, 0.038, 0.040, 3, 4, col=col, rings=4)
    # 头：略扁的球 + 下巴
    b.ball(head + np.array([0, 0.092, 0.004]), 0.112, 4, n=16, m=12, col=col, sy=1.06)

    # 肩带
    b.tube(chest, shL, 0.072, 0.042, 2, 5, col=col, rings=4)
    b.tube(chest, shR, 0.072, 0.042, 2, 8, col=col, rings=4)
    # 手臂
    b.tube(shL, elL, 0.041, 0.030, 5, 6, col=col)
    b.tube(elL, wrL, 0.030, 0.021, 6, 7, col=col)
    b.tube(shR, elR, 0.041, 0.030, 8, 9, col=col)
    b.tube(elR, wrR, 0.030, 0.021, 9, 10, col=col)
    # 手：一块扁平掌，够辨认就行
    b.box(wrL + (wrL - elL) * 0.04, [0.017, 0.028, 0.024], 7, col=col * 0.96)
    b.box(wrR + (wrR - elR) * 0.04, [0.017, 0.028, 0.024], 10, col=col * 0.96)

    # 腿
    b.tube(hipL, knL, 0.056, 0.040, 11, 12, col=col)
    b.tube(knL, anL, 0.040, 0.026, 12, 13, col=col)
    b.tube(hipR, knR, 0.056, 0.040, 14, 15, col=col)
    b.tube(knR, anR, 0.040, 0.026, 15, 16, col=col)
    # 鞋
    for an, bone in ((anL, 13), (anR, 16)):
        b.box(an + np.array([0, -0.016, 0.034]), [0.026, 0.019, 0.058], bone, col=col * 0.78)

    # 关节球：把转折处补圆，弯关节不露洞
    for j, (p, bone) in enumerate(zip(B, range(17))):
        if j in (0, 4):
            continue
        r = 0.026 if j in (5, 8, 6, 9, 11, 14, 12, 15) else 0.021
        b.ball(p, r, bone, n=8, m=6, col=col)
    return b.finish()


def main():
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('--rig', required=True, help='借骨架用的带骨架 GLB（只取骨位与动画）')
    ap.add_argument('--anim-glb', default='', help='动画来源，默认同 --rig')
    ap.add_argument('--anims', default='walk,run')
    ap.add_argument('--out', required=True)
    ap.add_argument('--mode', default='student')
    ap.add_argument('--col', type=float, default=0.86)
    a = ap.parse_args()

    P0, N0, UV0, F0, SK0, jpos, js = rig2char.load(a.rig)
    B = np.asarray(rig2char.pivot_table(jpos, js))
    P, N, C, F, SK = build(B, a.col)
    h = float(P[:, 1].max())
    print('白模 %d 顶点 / %d 面 / 高 %.3fm' % (len(P), len(F), h))

    glb2char.ARMS_BAKED = True
    glb2char.ANIM = None
    if a.anims:
        # 优先读 assets/models/clips.json（Mesh2Motion/Quaternius 烘好的标准动作），
        # 没有再退回用 --rig 自带的动画
        cf = os.path.join(os.path.dirname(os.path.abspath(a.out)), 'clips.json')
        if os.path.exists(cf):
            allc = json.load(open(cf))
            want = [x for x in a.anims.split(',') if x]
            tracks = {k: allc[k] for k in want if k in allc}
            if tracks:
                glb2char.ANIM = tracks
                print('   片段(clips.json):', {k: len(v) for k, v in tracks.items()})
        src = a.anim_glb or a.rig
        if glb2char.ANIM:
            src = None
    if a.anims and src:
        src = a.anim_glb or a.rig
        js2, bin2 = rig2char.read_glb(src)
        names = [n.get('name', '') for n in js2['nodes']]
        depth = {}
        def walk(i, d):
            depth[i] = d
            for c in js2['nodes'][i].get('children', []):
                walk(c, d + 1)
        for r in js2['scenes'][0]['nodes']:
            walk(r, 0)
        tracks = clipbake.bake(js2, bin2, js2['skins'][0]['joints'], depth,
                               rig2char.bone_of, PARENT_OF, rig2char.PIVOT, names,
                               [x for x in a.anims.split(',') if x])
        glb2char.ANIM = tracks or None
        print('   片段:', {k: len(v) for k, v in tracks.items()})

    size = glb2char.emit(a.out, P, N, C, F, a.mode, 'white dummy on 17-bone rig', UV=None,
                         SK=SK, BONES=B)
    print('%s: %d KB' % (a.out, size // 1024))


if __name__ == '__main__':
    main()
