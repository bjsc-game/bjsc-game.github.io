#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Mixamo Collada 动作（*_/matrix 通道，逐关节 4x4）-> 引擎 17 骨逐帧欧拉角。

做法和 clipbake 一致，只是数据源从 glb 换成 DAE：
  1. 逐帧取每根关节的局部矩阵（没有通道的关节用静止变换）
  2. 父链累乘得世界旋转 W(t)
  3. 以「本片段第 0 帧」为基准算世界增量 A_b = W_b(t)·W_b(0)ᵀ
     —— 基准必须是第 0 帧，不能用 bind：Mixamo 的待机/走路第 0 帧手臂已经垂下，
        用 bind 当基准就会把这段下垂抹掉，手臂永远是 T 型横举（踩过四次）。
  4. L_b = A_parentᵀ·A_b，按 Ry·Rx·Rz 分解
"""
import sys, os, json, argparse
import numpy as np
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dae2char import L, kids, kid, arr, node_matrix, clean
from rig2char import bone_of, PARENT_OF


def gsrc(root):
    m = {}
    for s in root.iter():
        if L(s) != 'source':
            continue
        fa = kid(s, 'float_array')
        if fa is None:
            continue
        d = arr(fa)
        tc = kid(s, 'technique_common')
        ac = kid(tc, 'accessor') if tc is not None else None
        stride = int(ac.get('stride', '1')) if ac is not None else 1
        cnt = int(ac.get('count')) if ac is not None else len(d) // stride
        m[s.get('id')] = d[:cnt * stride].reshape(-1, stride)
    return m


def scene_tree(scene):
    rest, par, depth = {}, {}, {}

    def walk(n, p, d):
        sid = clean(n.get('sid') or n.get('name') or n.get('id') or '')
        if sid:
            rest[sid] = node_matrix(n)
            par[sid] = p
            depth[sid] = d
        for c in list(n):
            if L(c) == 'node':
                walk(c, sid if sid else p, d + 1)
    walk(scene, None, 0)
    return rest, par, depth


def unrot(M):
    """去掉缩放/剪切，只留纯旋转（Gram-Schmidt 真正交化）。
    只按行列式缩放不够：节点矩阵带剪切时 R 非正交，欧拉分解会炸出 ry≈±3.1、
    rz≈±3.0 这种假旋转，膝盖被甩 177°，小腿连着脚整段翻过来——这正是"脚是反的"。
    正交化后膝只剩 rx（弯膝），脚跟着父骨走。"""
    R = M[:3, :3].copy()
    d = np.linalg.det(R)
    x = R[:, 0]
    nx = np.linalg.norm(x)
    if nx < 1e-9:
        return np.eye(3)
    x = x / nx
    y = R[:, 1] - x * np.dot(x, R[:, 1])
    ny = np.linalg.norm(y)
    if ny < 1e-9:
        y = np.cross(x, np.array([0.0, 0.0, 1.0]))
        ny = np.linalg.norm(y)
        if ny < 1e-9:
            y = np.cross(x, np.array([0.0, 1.0, 0.0]))
            ny = np.linalg.norm(y)
    y = y / ny
    z = np.cross(x, y)
    if d < 0:
        z = -z
    return np.column_stack([x, y, z])


def read_channels(root):
    """落一个动作里所有关节的 (times, mats[N,4,4])"""
    src = gsrc(root)
    out = {}
    for an in root.iter():
        if L(an) != 'animation':
            continue
        smp = {s.get('id'): s for s in kids(an, 'sampler')}
        for ch in kids(an, 'channel'):
            tgt = ch.get('target') or ''
            sid = clean(tgt.split('/')[0])
            s = smp.get((ch.get('source') or '').lstrip('#'))
            if s is None or not sid:
                continue
            ins = {i.get('semantic'): (i.get('source') or '').lstrip('#') for i in kids(s, 'input')}
            tin = ins.get('INPUT')
            tout = ins.get('OUTPUT')
            if tin not in src or tout not in src:
                continue
            t = src[tin].ravel()
            v = src[tout]
            if v.shape[1] != 16:
                continue
            mats = v.reshape(-1, 4, 4)
            # 主序可能被写成行主序（见 dae2char.fix_mat）
            if abs(mats[0][3, :3]).sum() > 1e-6 and abs(mats[0][:3, 3]).sum() < 1e-8:
                mats = np.transpose(mats, (0, 2, 1))
            out[sid] = (t, mats)
    return out


def bake(dae, fps=24, max_frames=48, abs_mode=False, bind_mode=False, ref=None):
    root = ET.parse(dae).getroot()
    vs = [e for e in root.iter() if L(e) == 'visual_scene']
    if not vs:
        return None
    scene = vs[0]
    rest, par, depth = scene_tree(scene)
    ch = read_channels(root)
    if not ch:
        print('  没有动画通道'); return None
    dur = max(float(v[0][-1]) for v in ch.values())
    frames = int(min(max_frames, max(6, round(dur * fps))))
    order = sorted(rest, key=lambda s: depth.get(s, 0))

    def world_at(t):
        W = {}
        for s in order:
            Mi = rest[s]
            if s in ch:
                ts, mats = ch[s]
                i = int(np.searchsorted(ts, t))
                i = max(0, min(i, len(ts) - 1))
                if i > 0 and ts[i] > t:
                    if abs(ts[i - 1] - t) < abs(ts[i] - t):
                        i -= 1
                Mi = mats[i]
            p = par.get(s)
            W[s] = (W[p] @ Mi) if (p and p in W) else Mi
        return W

    W0 = world_at(0.0)
    # 每根骨的代表关节 = 同骨名下层级最深的那根
    def jtier(s):
        """同名骨有多个候选时的优先级：精确骨名 > 末端骨（ToeBase / 指骨 / *_End）。
        以前按"层级最深"取，13/16 就抓到了 ToeBase、7/10 抓到指尖——
        脚被 toe 的旋转带得翻过来，就是这个原因。"""
        ln = s.lower()
        if 'toe' in ln or ln.endswith('_end') or 'end' in ln:
            return 1
        for w in ('thumb', 'index', 'middle', 'ring', 'pinky', 'finger'):
            if w in ln:
                return 1
        return 2

    rep, rkey = {}, {}
    for s, d in depth.items():
        b = bone_of(s)
        if b is None:
            continue
        key = (jtier(s), d)
        if b not in rep or key > rkey[b]:
            rep[b] = s
            rkey[b] = key
    # 基准姿态必须取「模型文件」的 bind，不是动画文件自己的静态值：
    # Mixamo 导出的动作 dae 里节点静态值就是某一帧姿势（腿抬着、脚歪着），
    # 拿它当 bind，每条增量旋转都带一个固定偏移，整条腿会歪十几厘米——脚看起来是反的。
    Wref = None
    if ref:
        try:
            r2 = ET.parse(ref).getroot()
            v2 = [e for e in r2.iter() if L(e) == 'visual_scene']
            if v2:
                rest2, par2, dep2 = scene_tree(v2[0])
                Wref = {}
                for s in sorted(rest2, key=lambda s: dep2.get(s, 0)):
                    pp = par2.get(s)
                    Wref[s] = (Wref[pp] @ rest2[s]) if (pp and pp in Wref) else rest2[s]
        except Exception as e:
            print('  --ref 读取失败:', e)
    A0 = {}
    if bind_mode and Wref is not None:
        for b, s in rep.items():
            A0[b] = unrot(Wref[s] if s in Wref else Wb[s])
    elif bind_mode:
        # 引擎的"零姿态"是骨架 bind（T-pose），所以基准必须取 bind 世界旋转，
        # 不能取第 0 帧：取第 0 帧会把"这一段一直保持的姿势"（比如手臂垂下）压成 0，
        # 于是角色永远横举双臂。
        Wb = {}
        for s in order:
            p = par.get(s)
            Wb[s] = (Wb[p] @ rest[s]) if (p and p in Wb) else rest[s]
        for b, s in rep.items():
            A0[b] = unrot(Wb[s])
    else:
        for b, s in rep.items():
            A0[b] = unrot(W0[s])
    out = []
    for fi in range(frames):
        t = dur * fi / float(frames)
        W = world_at(t)
        A = {}
        for b, s in rep.items():
            A[b] = unrot(W[s]) if abs_mode else (unrot(W[s]) @ A0[b].T)
        row = []
        for b in range(len(PARENT_OF)):
            if b not in A:
                row.append([0.0, 0.0, 0.0])
                continue
            p = PARENT_OF[b]
            Lb = A[b] if (p < 0 or p not in A) else (A[p].T @ A[b])
            # 引擎按 R = Ry·Rx·Rz 重建矩阵（行主序 m0..m8），这里必须同序取元素：
            # m5 = -sin(rx)，m2 = sin(ry)cos(rx)，m8 = cos(ry)cos(rx)，m3 = cos(rx)sin(rz)，m4 = cos(rx)cos(rz)
            rx = -np.arcsin(np.clip(Lb[1, 2], -1, 1))
            if abs(np.cos(rx)) < 1e-4:
                # 万向锁：rx≈±90°，ry 与 rz 共轴，把转角全给 rz
                ry = 0.0
                rz = float(np.arctan2(-Lb[0, 1], Lb[0, 0]))
            else:
                ry = float(np.arctan2(Lb[0, 2], Lb[2, 2]))
                rz = float(np.arctan2(Lb[1, 0], Lb[1, 1]))
            row.append([round(float(rx), 4), round(float(ry), 4), round(float(rz), 4)])
        out.append(row)
    return {'frames': out, 'dur': dur, 'bones': len(rep)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--map', default='')       # "文件:片段,文件:片段"
    ap.add_argument('--fps', type=int, default=24)
    ap.add_argument('--max', type=int, default=48)
    ap.add_argument('--out', default='')
    ap.add_argument('--merge', default='')
    ap.add_argument('--abs', action='store_true', help='输出绝对姿态（第0帧即真实姿势），不是相对第0帧')
    ap.add_argument('--bind', action='store_true', help='以骨架 bind(T-pose) 为基准，静态姿势（垂手）才不会被抹掉')
    ap.add_argument('--ref', default='', help='模型 dae：用它折算 bind 基准，动画文件自带的静态姿态不可信')
    a = ap.parse_args()
    tracks = {}
    for kv in [x for x in a.map.split(',') if x]:
        f, name = kv.rsplit(':', 1)
        r = bake(f, a.fps, a.max, a.abs, a.bind, a.ref)
        if r:
            tracks[name] = r['frames']
            print('  %-8s %-22s %.2fs %d 帧 %d 骨' % (name, os.path.basename(f), r['dur'], len(r['frames']), r['bones']))
    if a.merge and os.path.exists(a.merge):
        old = json.load(open(a.merge))
        old.update(tracks)
        tracks = old
        print('  合并进 %s，共 %d 段' % (a.merge, len(tracks)))
    if a.out:
        json.dump(tracks, open(a.out, 'w'), separators=(',', ':'))
        print('  -> %s  %.0f KB' % (a.out, os.path.getsize(a.out) / 1024))


if __name__ == '__main__':
    main()
