#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""带骨架 GLB（Mixamo 命名）-> escape 引擎 17 骨格式。
用模型自带骨架位置当真枢轴、自带蒙皮权重，几何/关节都是现成的。"""
import sys, os, json, struct, argparse
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import glb2char
from glb2char import accessor, node_matrix, emit, decimate
import clipbake

BONE_MAP = [
    ('Hips', 0), ('Spine', 1), ('Spine1', 2), ('Spine2', 2), ('Chest', 2), ('Neck', 3), ('Head', 4),
    ('LeftShoulder', 5), ('LeftArm', 5), ('LeftForeArm', 6), ('LeftHand', 7),
    ('RightShoulder', 8), ('RightArm', 8), ('RightForeArm', 9), ('RightHand', 10),
    ('LeftUpLeg', 11), ('LeftLeg', 12), ('LeftFoot', 13), ('LeftToeBase', 17), ('LeftToe_End', 17),
    ('RightUpLeg', 14), ('RightLeg', 15), ('RightFoot', 16), ('RightToeBase', 18), ('RightToe_End', 18),
    # Unreal / Quaternius / Mesh2Motion 命名（clavicle_l、upperarm_l、thigh_l…）
    ('Pelvis', 0), ('Spine01', 1), ('Spine02', 2), ('Spine03', 2), ('Neck01', 3), ('Head1', 4),
    ('clavicle_l', 5), ('upperarm_l', 5), ('lowerarm_l', 6), ('hand_l', 7),
    ('clavicle_r', 8), ('upperarm_r', 8), ('lowerarm_r', 9), ('hand_r', 10),
    ('thigh_l', 11), ('calf_l', 12), ('foot_l', 13), ('ball_l', 17),
    ('thigh_r', 14), ('calf_r', 15), ('foot_r', 16), ('ball_r', 18),
]
PARENT_OF = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 13, 16]
PIVOT = {0: 'Hips', 1: 'Spine', 2: 'Spine1', 3: 'Neck', 4: 'Head',
         5: 'LeftArm', 6: 'LeftForeArm', 7: 'LeftHand', 8: 'RightArm', 9: 'RightForeArm', 10: 'RightHand',
         11: 'LeftUpLeg', 12: 'LeftLeg', 13: 'LeftFoot', 14: 'RightUpLeg', 15: 'RightLeg', 16: 'RightFoot',
         17: 'LeftToeBase', 18: 'RightToeBase'}

SKIN = np.array([0.615, 0.475, 0.420], np.float32)
SHIRT = np.array([0.755, 0.755, 0.745], np.float32)
PANTS = np.array([0.075, 0.085, 0.130], np.float32)
SHOE = np.array([0.085, 0.080, 0.090], np.float32)
HAIR = np.array([0.052, 0.045, 0.058], np.float32)


def bone_of(name):
    """骨名比较统一转小写：不同导出器有 'Neck' 也有 'neck'，差一个大小写就会漏骨。"""
    n = name.split(':')[-1]
    ln = n.lower().replace('.', '_')   # 3ds Max / Blender 风格是 UpperArm.L，UE 是 upperarm_l
    for key, b in BONE_MAP:
        if ln == key.lower():
            return b
    for pre, b in (('lefthand', 7), ('righthand', 10), ('lefttoe', 13), ('righttoe', 16),
                   ('leftfoot', 13), ('rightfoot', 16), ('lefteye', 4), ('righteye', 4)):
        if ln.startswith(pre):
            return b
    if ln.startswith('neck'):
        return 3
    if ln.startswith('clavicle') or ln.startswith('upperarm'):
        return 5 if ln.endswith('_l') else 8
    if ln.startswith('lowerarm'):
        return 6 if ln.endswith('_l') else 9
    # Mixamo 命名（mixamorig:LeftArm / LeftForeArm / LeftUpLeg …）：冒号已在上面切掉
    if ln.startswith('lefthand') or ln.startswith('righthand'):
        return 7 if ln.startswith('lefthand') else 10
    if ln.startswith('leftarm') or ln.startswith('rightarm'):
        return 5 if ln.startswith('left') else 8
    if ln.startswith('leftforearm') or ln.startswith('rightforearm'):
        return 6 if ln.startswith('left') else 9
    if ln.startswith('leftshoulder') or ln.startswith('rightshoulder'):
        return 5 if ln.startswith('left') else 8
    if ln.startswith('leftupleg') or ln.startswith('rightupleg'):
        return 11 if ln.startswith('left') else 14
    if ln.startswith('leftleg') or ln.startswith('rightleg'):
        return 12 if ln.startswith('left') else 15
    if ln.startswith('leftfoot') or ln.startswith('rightfoot'):
        return 13 if ln.startswith('left') else 16
    if ln.startswith('lefttoe') or ln.startswith('righttoe'):
        return 13 if ln.startswith('left') else 16
    if ln == 'hips':
        return 0
    if ln.startswith('spine1') or ln.startswith('spine2') or ln.startswith('spine3'):
        return 2
    if ln.startswith('spine'):
        return 1
    if ln.startswith('hand'):
        return 7 if ln.endswith('_l') else 10
    if ln.startswith('thigh'):
        return 11 if ln.endswith('_l') else 14
    if ln.startswith('calf'):
        return 12 if ln.endswith('_l') else 15
    if ln.startswith('foot') or ln.startswith('ball'):
        return 13 if ln.endswith('_l') else 16
    if ln.startswith('head'):
        return 4
    if ln.startswith('chest'):
        return 2
    if ln.startswith('spine'):
        # 两种命名：Mixamo 的 Spine/Spine1/Spine2（第一根是腰），
        # Unreal 的 spine_01/spine_02/spine_03（01 是腰）。带下划线数字按 Unreal 读。
        digits = ''.join(ch for ch in ln if ch.isdigit())
        if not digits:
            return 1
        if '_' in ln:                      # spine_01 -> 腰，spine_02/03 -> 胸
            return 1 if int(digits) <= 1 else 2
        return 1 if int(digits) == 0 else 2
    if ln.startswith('hip') or ln == 'pelvis' or ln == 'root':
        return 0
    return None


def read_glb(fn):
    d = open(fn, 'rb').read()
    off = 12; js = None; bin_ = None
    while off < len(d):
        cl, ct = struct.unpack('<II', d[off:off + 8])
        chunk = d[off + 8:off + 8 + cl]; off += 8 + cl
        if ct == 0x4E4F534A:
            js = json.loads(chunk)
        elif ct == 0x004E4942:
            bin_ = chunk
    return js, bin_


def world_mats(js):
    nodes = js['nodes']; W = {}
    def walk(i, M):
        Mi = M @ node_matrix(nodes[i]); W[i] = Mi
        for c in nodes[i].get('children', []):
            walk(c, Mi)
    scene = js.get('scenes', [{}])[js.get('scene', 0)]
    for r in scene.get('nodes', []):
        walk(r, np.eye(4))
    for i in range(len(nodes)):
        W.setdefault(i, node_matrix(nodes[i]))
    return W


def load(glb):
    js, bin_ = read_glb(glb)
    W = world_mats(js); nodes = js['nodes']
    joints = js['skins'][0]['joints']
    jmap = {}
    jpos = {}
    for ji, ni in enumerate(joints):
        jmap[ji] = bone_of(nodes[ni].get('name', ''))
        jpos[ji] = (np.array([0, 0, 0, 1.0]) @ W[ni].T)[:3]
    Vs, Ns, Us, Fs, Js, Ws = [], [], [], [], [], []
    off = 0
    for i, nd in enumerate(nodes):
        if 'mesh' not in nd:
            continue
        M = W[i]; Mn = np.linalg.inv(M).T
        for pr in js['meshes'][nd['mesh']]['primitives']:
            at = pr['attributes']
            if 'JOINTS_0' not in at:
                continue
            V = accessor(js, bin_, at['POSITION']).astype(np.float64)
            Nr = accessor(js, bin_, at['NORMAL']).astype(np.float64) if 'NORMAL' in at else np.zeros_like(V)
            J = accessor(js, bin_, at['JOINTS_0']).astype(np.int64)
            Wt = accessor(js, bin_, at['WEIGHTS_0']).astype(np.float64)
            mx = float(Wt.max())
            if mx > 1.5:
                Wt = Wt / (65535.0 if mx > 255 else 255.0)
            idx = accessor(js, bin_, pr['indices']).astype(np.int64).ravel().reshape(-1, 3)
            Vs.append(V)
            Ns.append(Nr)
            Us.append(accessor(js, bin_, at['TEXCOORD_0']).astype(np.float64)
                      if 'TEXCOORD_0' in at else np.zeros((len(V), 2)))
            Fs.append(idx + off); Js.append(J); Ws.append(Wt)
            off += len(V)
    P = np.vstack(Vs); N = np.vstack(Ns); UV = np.vstack(Us); F = np.vstack(Fs).astype(np.int64)
    J = np.vstack(Js); Wt = np.vstack(Ws)
    # 统一到 1.75m 身高（Mixamo 导出的单位五花八门，别猜，直接归一）
    h = float(P[:, 1].max() - P[:, 1].min())
    k = 1.75 / h
    print('   原始身高 %.4f -> x%.3f' % (h, k))
    P = P * k
    # 蒙皮网格的顶点本来就和骨架同处一个空间（绑定空间），不能再乘节点变换，否则躺倒
    # 骨架按同一 k 缩放，保证网格和骨头严格同高
    jpos = {a: v * k for a, v in jpos.items()}
    # 归并到 17 骨
    W17 = np.zeros((len(P), 17), np.float64)
    nj = len(js['skins'][0]['joints'])
    # 手指、脚趾、下颌这类没进 17 骨的关节，沿父链找最近的已映射祖先，
    # 否则它们拿到的权重会被整段丢掉，顶点塌到髋骨上拉成一米长的白布条。
    _par = {}
    for _i, _nd in enumerate(js['nodes']):
        for _c in _nd.get('children', []):
            _par[_c] = _i
    def _up(j):
        k = j
        while k >= 0:
            if jmap.get(k) is not None:
                return jmap[k]
            k = _par.get(k, -1)
        return -1
    jointBone = np.array([_up(i) for i in range(nj)], np.int64)
    rows = np.arange(len(P))
    for c in range(J.shape[1]):
        b = jointBone[J[:, c]]                     # 按关节号查骨，不是按列号
        ok = b >= 0
        np.add.at(W17, (rows[ok], b[ok]), Wt[ok, c])
    s = W17.sum(1, keepdims=True); s[s < 1e-6] = 1
    W17 /= s
    order = np.argsort(-W17, axis=1)[:, :4]
    bw = np.take_along_axis(W17, order, axis=1)
    bw /= np.maximum(bw.sum(1, keepdims=True), 1e-6)
    SK = np.hstack([order.astype(np.uint8), np.clip(bw * 255, 0, 255).astype(np.uint8)])
    return P, N, UV, F, SK, jpos, js


def pivot_table(jpos, js):
    """取 17 骨的枢轴。先按骨名精确匹配；名字对不上（Spine02/neck 之类）就退到
    「同名骨里层级最深的那根关节」，否则枢轴会落在原点，躯干会被拉成一整块板。"""
    nodes = js['nodes']
    joints = js['skins'][0]['joints']
    par = {}
    for i, nd in enumerate(nodes):
        for c in nd.get('children', []):
            par[c] = i
    depth = {}
    def dep(i, d=0):
        if i in depth:
            return depth[i]
        depth[i] = d if i not in par else dep(par[i], d + 1)
        return depth[i]
    byname = {}
    for ji, ni in enumerate(joints):
        byname[nodes[ni].get('name', '').split(':')[-1]] = jpos[ji]
    B = np.zeros((len(PARENT_OF), 3), np.float32)
    for b, nm in PIVOT.items():
        if nm in byname:
            B[b] = byname[nm]
            continue
        cand = [(dep(ni), jpos[ji]) for ji, ni in enumerate(joints) if bone_of(nodes[ni].get('name', '')) == b]
        B[b] = max(cand, key=lambda z: z[0])[1] if cand else [0, 0, 0]
    # 脊柱：不同导出器把 Spine/Spine01/Spine02 的上下关系写得相反，直接按高度定——
    # 腰取最低那根脊椎骨，胸取最高那根，不猜名字。
    sp = [jpos[ji] for ji, ni in enumerate(joints)
          if bone_of(nodes[ni].get('name', '')) in (1, 2)]
    if len(sp) >= 2:
        sp = sorted(sp, key=lambda v: v[1])
        B[1] = sp[0]
        B[2] = sp[-1]
    return B


def flipY(P, N, B, deg):
    """绕 Y 轴整体旋转（含骨枢轴），必须在 apose 之后做，否则抬臂方向反了。"""
    a = np.radians(deg)
    R = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
    P = P @ R.T
    N = N @ R.T
    if isinstance(B, dict):
        B = {k: (np.asarray(v) @ R.T) for k, v in B.items()}
    else:
        B = np.asarray(B) @ R.T
    return P, N, B


def softskin(P, F, SKin, rounds=3, keep=4):
    """保留模型自带的骨归属（硬边只在关节处），沿拓扑把权重抹开几轮。
    直接按骨距重算会把膝盖/肘部煮成面条；平滑原始权重才是 Blender 自动权重那种过渡。"""
    import numpy as _np
    n = len(P)
    full = _np.zeros((n, len(PARENT_OF)), _np.float32)
    for k in range(4):
        bi = SKin[:, k].astype(_np.int64)
        bw = SKin[:, k + 4].astype(_np.float32) / 255.0
        ok = bi < len(PARENT_OF)
        full[_np.arange(n)[ok], bi[ok]] += bw[ok]
    sm = full.sum(1, keepdims=True)
    full[_np.arange(n)[sm[:, 0] < 1e-6], 0] = 1.0
    full /= full.sum(1, keepdims=True) + 1e-9
    nb_list = [[] for _ in range(n)]
    for a, b, c in F:
        nb_list[a].append(b); nb_list[a].append(c)
        nb_list[b].append(a); nb_list[b].append(c)
        nb_list[c].append(a); nb_list[c].append(b)
    for _ in range(rounds):
        acc = full.copy(); cnt = _np.ones(n, _np.float32)
        for v in range(n):
            li = nb_list[v]
            if li:
                acc[v] += full[li].sum(0); cnt[v] += len(li)
        full = acc / cnt[:, None]
        full /= full.sum(1, keepdims=True) + 1e-9
    idx = _np.argsort(-full, axis=1)[:, :keep]
    W4 = _np.take_along_axis(full, idx, axis=1)
    W4 /= W4.sum(1, keepdims=True) + 1e-9
    SKout = _np.zeros((n, 8), _np.uint8)
    SKout[:, :keep] = idx
    SKout[:, 4:4 + keep] = _np.clip(W4 * 255, 0, 255).astype(_np.uint8)
    return SKout

def apose(P, N, SK, B, deg=68.0):
    """T-pose 的胳膊 bake 成自然下垂，肩部按权重渐变，不会在腋下折断。"""
    th = np.deg2rad(deg)
    def rot(v, ang, piv):
        c, s_ = np.cos(ang), np.sin(ang)
        x = v[:, 0] - piv[0]; y = v[:, 1] - piv[1]
        out = v.copy()
        out[:, 0] = piv[0] + x * c - y * s_
        out[:, 1] = piv[1] + x * s_ + y * c
        return out
    for side, ang, idxs in ((1, -th, (5, 6, 7)), (-1, th, (8, 9, 10))):
        w = np.zeros(len(P))
        for k in range(4):
            for b in idxs:
                w += np.where(SK[:, k] == b, SK[:, k + 4] / 255.0, 0)
        if w.max() <= 0:
            continue
        piv = B[idxs[0]]
        for i in np.where(w > 0.01)[0]:
            a = ang * w[i]
            P[i] = rot(P[i:i + 1], a, piv)[0]
            N[i] = rot(N[i:i + 1], a, np.array([0, 0, 0]))[0]
        for b in idxs[1:]:
            B[b] = rot(B[b:b + 1], ang, piv)[0]
    return P, N, B


def recolor(P, SK, B):
    """按骨分区 + 身高分层上色：白短袖 / 深蓝短裤 / 肤色四肢 / 黑短发 / 深色球鞋。"""
    C = np.zeros((len(P), 3), np.float32)
    dom = SK[:, 0]
    y = P[:, 1]
    ymin, ymax = float(P[:, 1].min()), float(P[:, 1].max())
    H = ymax - ymin
    knee = 0.5 * (B[12][1] + B[15][1])
    ankle = 0.5 * (B[13][1] + B[16][1])
    hip = B[0][1]
    C[:] = SHIRT
    # 四肢 = 肤色
    for b in (3, 4, 5, 6, 7, 8, 9, 10):
        C[dom == b] = SKIN
    # 短袖白 T 一直盖到胯，胯以下才换短裤
    C[dom == 0] = SHIRT
    C[(dom == 0) & (y < hip - 0.02 * H)] = PANTS
    # 短裤到大腿中段，往下是皮肤
    thigh_stop = knee + 0.42 * (hip - knee)
    legish = np.isin(dom, [11, 12, 14, 15])
    C[legish & (y > thigh_stop)] = PANTS
    C[legish & (y <= thigh_stop)] = SKIN
    foot = np.isin(dom, [13, 16])
    C[foot] = SKIN
    C[foot & (y < ankle + 0.045 * H)] = SHOE
    C[(dom == 4) & (y > ymax - 0.165 * H)] = HAIR
    return C


def cluster(P, N, C, UV, SK, F, cell):
    """体素聚类减面，蒙皮权重跟着一起平均——decimate() 不会搬 sk，这里必须自己搬。"""
    key = np.floor(P / cell).astype(np.int64)
    key = key - key.min(0)
    dim = key.max(0) + 1
    flat = (key[:, 0] * dim[1] + key[:, 1]) * dim[2] + key[:, 2]
    # 主骨不同的顶点绝不并到一格，否则衣摆会被大腿拽成薄片
    flat = flat * len(PARENT_OF) + SK[:, 0].astype(np.int64)
    uniq, inv = np.unique(flat, return_inverse=True)
    n = len(uniq)
    cnt = np.bincount(inv, minlength=n).astype(np.float64)
    outP = np.zeros((n, 3)); outN = np.zeros((n, 3)); outC = np.zeros((n, 3)); outUV = np.zeros((n, 2))
    W = np.zeros((n, len(PARENT_OF)))
    for k in range(4):
        np.add.at(W, (inv, SK[:, k].astype(np.int64)), SK[:, k + 4] / 255.0)
    for arr, out in ((P, outP), (N, outN), (C, outC), (UV, outUV)):
        for d in range(out.shape[1]):
            np.add.at(out[:, d], inv, arr[:, d])
    outP /= cnt[:, None]; outN /= cnt[:, None]; outC /= cnt[:, None]; outUV /= cnt[:, None]
    order = np.argsort(-W, axis=1)[:, :4]
    bw = np.take_along_axis(W, order, axis=1)
    bw /= np.maximum(bw.sum(1, keepdims=True), 1e-6)
    SK2 = np.hstack([order.astype(np.uint8), np.clip(bw * 255, 0, 255).astype(np.uint8)])
    F2 = inv[F]
    ok = (F2[:, 0] != F2[:, 1]) & (F2[:, 1] != F2[:, 2]) & (F2[:, 0] != F2[:, 2])
    F2 = F2[ok]
    # 去掉只剩一张纸的孤立面组
    return outP, outN, outC, outUV, SK2, F2

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('glb'); ap.add_argument('--out', required=True)
    ap.add_argument('--mode', default='student')
    ap.add_argument('--tris', type=int, default=30000)
    ap.add_argument('--arm-drop', type=float, default=68.0)
    ap.add_argument('--softskin', action='store_true', default=True,
                    help='按骨距重算蒙皮权重并拓扑平滑（修掉模型自带的肩部硬边，手臂才能压下来不撕）')
    ap.add_argument('--no-softskin', dest='softskin', action='store_false')
    ap.add_argument('--no-apose', action='store_true')
    ap.add_argument('--flip', type=float, default=0.0)
    ap.add_argument('--anims', default='')   # 逗号分隔的片段名，如 walk,run
    ap.add_argument('--no-flip', action='store_true')
    a = ap.parse_args()

    P, N, UV, F, SK, jpos, js = load(a.glb)
    B = pivot_table(jpos, js)
    print('源 %d 顶点 / %d 面 / 高 %.2fm' % (len(P), len(F), P[:, 1].max() - P[:, 1].min()))
    if not a.no_apose:
        P, N, B = apose(P, N, SK, B, a.arm_drop)
    if not a.no_flip:
        P, N, B = flipY(P, N, B, a.flip)
        print('   绕 Y 转 %.0f°' % a.flip)
    C = recolor(P, SK, B)
    if len(F) > a.tris:
        H0 = float(P[:, 1].max() - P[:, 1].min())
        best = None
        cell = 0.0035 * H0
        for _ in range(18):
            P2, N2, C2, UV2, SK2, F2 = cluster(P, N, C, UV, SK, F, cell)
            print('   cell %.4f -> %d 面' % (cell, len(F2)))
            best = (P2, N2, C2, UV2, SK2, F2)
            if len(F2) <= a.tris:
                break
            cell *= 1.22
        P, N, C, UV, SK, F = best
    if getattr(a, 'softskin', False):
        SK = softskin(P, F.astype(np.int64), SK)
        print('   软权重: 已按骨距重算并平滑')
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    fn /= (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-9)
    Nn = np.zeros_like(P)
    for k in range(3):
        np.add.at(Nn, F[:, k], fn)
    Nn /= (np.linalg.norm(Nn, axis=1, keepdims=True) + 1e-9)
    glb2char.ARMS_BAKED = not a.no_apose
    glb2char.ANIM = None
    if a.anims:
        # 优先用 assets/models/clips.json（统一动作库）；没有才从模型自带动画烘
        cf = os.path.join(os.path.dirname(os.path.abspath(a.out)), 'clips.json')
        if os.path.exists(cf):
            allc = json.load(open(cf))
            want = [x for x in a.anims.split(',') if x]
            tr0 = {k: allc[k] for k in want if k in allc}
            if tr0:
                glb2char.ANIM = tr0
                print('   片段(clips.json):', {k: len(v) for k, v in tr0.items()})
        names = [n.get('name', '') for n in js['nodes']]
        depth = {}
        def _walk(i, d):
            depth[i] = d
            for c in js['nodes'][i].get('children', []):
                _walk(c, d + 1)
        for r in js['scenes'][0]['nodes']:
            _walk(r, 0)
        _js2, _bin2 = read_glb(a.glb)
        # clips.json 命中时直接用它，别再拿模型自带动画覆盖（之前这里把 ANIM 清成 None，
        # 结果线上人物一直跑程序步态，动作库根本没进去）
        if glb2char.ANIM:
            tracks = {}
        else:
            tracks = clipbake.bake(js, _bin2, _js2['skins'][0]['joints'],
                                   depth, bone_of, PARENT_OF, PIVOT, names,
                                   [x for x in a.anims.split(',') if x])
            glb2char.ANIM = tracks or None
        print('   烘焙片段:', list(tracks.keys()), ['%d帧' % len(v) for v in tracks.values()])
    # 模型自带的 UV 和贴图原来被丢掉了（只写纯色），所以人物永远是色块。
    # 引擎侧只吃顶点色，所以这里把贴图按 UV 逐顶点采样烘进 C，不做运行时贴图。
    texname = ''
    imgs = js.get('images') or []
    pick = 0
    # 材质里 baseColorTexture 指向哪张图就用哪张：Michelle 那种包里前几张是法线/粗糙，
    # 一律取 images[0] 会贴上错的图，人就成了全白。
    try:
        mi = js['meshes'][0]['primitives'][0].get('material', 0)
        ti = js['materials'][mi]['pbrMetallicRoughness']['baseColorTexture']['index']
        pick = js['textures'][ti].get('source', 0)
    except Exception:
        pick = 0
    if imgs and pick < len(imgs) and imgs[pick].get('bufferView') is not None:
        import io, numpy as _np
        from PIL import Image as _Im
        bv = js['bufferViews'][imgs[pick]['bufferView']]
        off = bv.get('byteOffset', 0)
        blob = _bin2[off:off + bv["byteLength"]]
        img = _Im.open(io.BytesIO(blob)).convert('RGB')
        tw, th = img.size
        a_img = _np.asarray(img, _np.float32) / 255.0
        u = _np.clip(UV[:, 0], 0, 0.9999); v = _np.clip(UV[:, 1], 0, 0.9999)
        # V 方向：glTF 的 UV 原点在左上，我们贴图的像素行从 0 开始也是上，
        # 但不同导出器差一次翻转。Mixamo/VRM 这类是 1-v，UE 派生的通常是 v。
        flip = os.environ.get('TEXFLIP', '0') == '1'
        ix = (u * tw).astype(int)
        iy = ((1.0 - v) * th).astype(int) if flip else (v * th).astype(int)
        iy = _np.clip(iy, 0, th - 1); ix = _np.clip(ix, 0, tw - 1)
        C = a_img[iy, ix]
        print('   贴图烘进顶点色:', tw, 'x', th)
    size = emit(a.out, P, Nn, C, F, a.mode, 'rigged %s' % os.path.basename(a.glb),
                UV=None, SK=SK, BONES=B, TEX='')
    print('%s: verts %d tris %d js %d KB' % (a.out, len(P), len(F), size // 1024))


if __name__ == '__main__':
    main()
