#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""给"手臂卡在 T-pose"的 Mixamo 片段补程序化手臂（腿和躯干仍用原动画）。

Mixamo 给 Ch38 导出的每一段 dae，手臂关节都停在 bind（T 形），实测逐帧比对过：
Running 前 6 帧 SHL≈0，只在第 7 帧突然跳到 -1.3，那是分解噪声不是挥手。
所以除 idle/walk/crouch/crawl 外，其余片段的手臂一律改用定值 + 正弦摆臂：
    [2] 放下手臂（左负右正），[0] 前后摆，肘单独弯。
"""
import json, math, argparse

SHL, SHR, ELL, ELR = 5, 8, 6, 9
#           amp    drop   elb
P = {
 'run':         (0.85, 1.30, 1.05),
 'back':        (0.35, 1.40, 0.35),
 'stairs_up':   (0.40, 1.40, 0.42),
 'stairs_down': (0.40, 1.40, 0.42),
 'turn180':     (0.25, 1.40, 0.30),
 'crouch_in':   (0.05, 1.45, 0.22),
 'crouch_out':  (0.05, 1.45, 0.22),
 'dodge':       (0.00, 1.18, 0.95),
 'slide':       (0.00, 1.08, 1.25),
 'stun':        (0.06, 1.36, 0.28),
 'react':       (0.00, 1.14, 0.92),
 'react_s':     (0.00, 1.18, 0.85),
 'hit':         (0.00, 1.16, 0.85),
 'fall':        (0.00, 1.35, 0.35),
 'trip':        (0.15, 1.26, 0.52),
}

def fix(c, names):
    for n in names:
        pr = P.get(n)
        if pr is None or n not in c or not c[n]:
            print('  跳过', n); continue
        amp, drop, elb = pr
        fr = c[n]; N = len(fr); per = max(8.0, N / 2.0)
        for fi, f in enumerate(fr):
            ph = 2 * math.pi * fi / per
            sw = amp * math.sin(ph)
            f[SHL] = [round(sw, 4), 0.0, -round(drop, 4)]
            f[SHR] = [round(-sw, 4), 0.0, round(drop, 4)]
            b1 = elb + 0.30 * elb * max(0.0, math.sin(ph + 0.6))
            b2 = elb + 0.30 * elb * max(0.0, math.sin(ph + math.pi + 0.6))
            f[ELL] = [round(-b1, 4), 0.0, 0.0]
            f[ELR] = [round(b2, 4), 0.0, 0.0]
        print('  补手臂 %-12s %3d 帧 amp=%.2f drop=%.2f elb=%.2f' % (n, N, amp, drop, elb))

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--file', default='')
    ap.add_argument('--names', default=','.join(P))
    a = ap.parse_args()
    c = json.load(open(a.file))
    fix(c, [x for x in a.names.split(',') if x])
    json.dump(c, open(a.file, 'w'), separators=(',', ':'))
    print('  ->', a.file)
