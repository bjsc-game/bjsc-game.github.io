#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 dae 动作里"卡在 T-pose 的手臂"整段替换成垂臂 + 程序摆臂。

背景：Mixamo 给 Ch38 导出的这批 dae，手臂关节的动画矩阵≈bind（T 形横举），
腿和躯干是正常动画。直接烘，男主站着就是横举双臂（实测过）。
所以上臂/前臂不再用片段数据，改成：
    [0] 前后摆：按片段帧数做正弦（走/跑不同幅度）
    [2] 定值放下手臂（实测在真实片段里"从 T 放下来"是第 3 个分量，左负右正）
    [1] 0
引擎 clip 分支还会给 [1] 补一次内收，所以烘模型时必须带 --no-in。
"""
import json, math, argparse

SHL, SHR, ELL, ELR = 5, 8, 6, 9

AMP = {'idle': 0.05, 'walk': 0.40, 'run': 0.80, 'crouch': 0.20, 'crawl': 0.0}
DROP = {'idle': 1.40, 'walk': 1.40, 'run': 1.34, 'crouch': 1.55, 'crawl': 1.50}
ELB = {'idle': 0.16, 'walk': 0.30, 'run': 0.75, 'crouch': 0.35, 'crawl': 0.55}


def fix(clips, names):
    for n in names:
        if n not in clips or not clips[n]:
            print('  跳过', n); continue
        fr = clips[n]; N = len(fr)
        amp = AMP.get(n, 0.40); drop = DROP.get(n, 1.40); elb = ELB.get(n, 0.30)
        per = max(8.0, N / 2.0)              # 一个片段里两步
        for fi, f in enumerate(fr):
            ph = 2 * math.pi * fi / per
            sw = amp * math.sin(ph)
            f[SHL] = [round(sw, 4), 0.0, -drop]
            f[SHR] = [round(-sw, 4), 0.0, drop]
            b1 = elb + 0.30 * elb * max(0.0, math.sin(ph + 0.6))
            b2 = elb + 0.30 * elb * max(0.0, math.sin(ph + math.pi + 0.6))
            f[ELL] = [round(-b1, 4), 0.0, 0.0]
            f[ELR] = [round(b2, 4), 0.0, 0.0]
        print('  重做手臂 %-6s %3d 帧 amp=%.2f drop=%.2f' % (n, N, amp, drop))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--file', default='')
    ap.add_argument('--names', default='idle,walk,run,crouch,crawl')
    a = ap.parse_args()
    c = json.load(open(a.file))
    fix(c, [x for x in a.names.split(',') if x])
    json.dump(c, open(a.file, 'w'), separators=(',', ':'))
    print('  ->', a.file)


if __name__ == '__main__':
    main()
