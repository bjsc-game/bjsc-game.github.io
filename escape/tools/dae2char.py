#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Mixamo Collada (.dae) -> escape 引擎 17 骨角色。

这台云主机没有 assimp / fbx2gltf / blender（apt 与 pip 都装不上），
FBX 二进制吃不了，所以 Mixamo 只能走 Collada：DAE 是纯 XML，
顶点 / UV / 蒙皮权重 / 骨架层级 / 关节绑定位全在文本里，直接读。
"""
import sys, os, re, io, json, argparse
import numpy as np
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import glb2char
import rig2char
from glb2char import emit
from rig2char import bone_of, PARENT_OF, PIVOT, cluster, softskin, SKIN, HAIR


def L(e):
    return e.tag.split('}')[-1]


def kids(e, name):
    return [c for c in list(e) if L(c) == name]


def kid(e, name):
    l = kids(e, name)
    return l[0] if l else None


def arr(e, dtype=np.float64):
    t = (e.text or '').strip()
    return np.fromstring(t, sep=' ', dtype=dtype) if t else np.zeros(0)


def clean(n):
    n = (n or '').split(':')[-1]
    import re as _re
    n = _re.sub(r'^mixamorig\d*_?', '', n)       # mixamorig_ / mixamorig5_ / mixamorig1_ ...
    return n.replace('Bip01_', '').strip()


def sources(e):
    """id -> 二维数组（按 accessor stride 塑形）"""
    out = {}
    for s in kids(e, 'source'):
        fa = kid(s, 'float_array')
        na = kid(s, 'Name_array')
        tc = kid(s, 'technique_common')
        ac = kid(tc, 'accessor') if tc is not None else None
        stride = int(ac.get('stride', '1')) if ac is not None else 1
        cnt = int(ac.get('count')) if ac is not None else None
        if fa is not None:
            d = arr(fa)
        elif na is not None:
            d = np.array((na.text or '').split(), dtype=object)
        else:
            continue
        d = d[:len(d) - len(d) % stride].reshape(-1, stride)
        if cnt:
            d = d[:cnt]
        out[s.get('id')] = d
    return out


def fix_mat(M):
    """Collada 规范是列主序，但 Mixamo 某些导出器写成行主序（平移落在第 4 行）。
    按平移实际落在哪一行判断，别一律转置——转错方向整副骨架会在 Z 轴上躺倒。"""
    if np.abs(M[3, :3]).sum() > 1e-6 and np.abs(M[:3, 3]).sum() < 1e-8:
        return M.T
    return M


def node_matrix(n):
    M = np.eye(4)
    for c in list(n):
        t = L(c)
        if t == 'matrix':
            M = M @ fix_mat(arr(c).reshape(4, 4))
        elif t == 'translate':
            v = arr(c); T = np.eye(4); T[:3, 3] = v[:3]; M = M @ T
        elif t == 'scale':
            v = arr(c); S = np.eye(4); S[0, 0], S[1, 1], S[2, 2] = v[:3]; M = M @ S
        elif t == 'rotate':
            x, y, z, a = arr(c)[:4]
            ax = np.array([x, y, z], float)
            n_ = np.linalg.norm(ax)
            if n_ < 1e-9:
                continue
            ax /= n_
            a = np.radians(a)
            K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
            R = np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * (K @ K)
            R4 = np.eye(4); R4[:3, :3] = R
            M = M @ R4
    return M


def scene_joints(scene, root_extra=np.eye(4)):
    """sid/name -> 世界矩阵。Mixamo 的 DAE 关节 sid 带 mixamorig: 前缀。"""
    out = {}

    def walk(n, M):
        Mi = M @ node_matrix(n)
        for key in ('sid', 'name', 'id'):
            v = n.get(key)
            if v:
                out.setdefault(clean(v), Mi)
                out.setdefault(v, Mi)
        for c in kid_all(n, 'node'):
            walk(c, Mi)

    def kid_all(e, name):
        return [c for c in list(e) if L(c) == name]

    walk(scene, root_extra)
    return out


def read_geo(geo):
    """-> 位置、UV、三角面、按 material 的面分组（用于选贴图）"""
    mesh = kid(geo, 'mesh')
    src = sources(mesh)
    verts_el = kid(mesh, 'vertices')
    pos_key = None
    vmap = {}
    if verts_el is not None:
        for i in kids(verts_el, 'input'):
            s = (i.get('source') or '').lstrip('#')
            vmap[i.get('semantic')] = s
            if i.get('semantic') == 'POSITION':
                pos_key = s
    if pos_key is None:
        for k, v in src.items():
            if v.shape[1] == 3:
                pos_key = k
                break
    P = src[pos_key].astype(np.float64)
    UV = None
    for sem, key in vmap.items():
        if sem == 'TEXCOORD' and key in src:
            UV = src[key][:, :2].astype(np.float64)
    if UV is None:
        for k, v in src.items():
            if v.shape[1] == 2:
                UV = v[:, :2].astype(np.float64)
                break
    if UV is None:
        UV = np.zeros((len(P), 2))

    out = []
    for tag in ('triangles', 'polylist'):
        for pr in kids(mesh, tag):
            ins = kids(pr, 'input')
            noff = max(int(i.get('offset', '0')) for i in ins) + 1
            p = arr(kid(pr, 'p'), np.int64)
            if not len(p):
                continue
            p = p[:len(p) - len(p) % noff].reshape(-1, noff)
            iV = 0
            iT = None
            for i in ins:
                if i.get('semantic') == 'VERTEX':
                    iV = int(i.get('offset', '0'))
                if i.get('semantic') == 'TEXCOORD':
                    iT = int(i.get('offset', '0'))
            cnt_total = int(pr.get('count', '0'))
            if tag == 'triangles':
                F = p[:cnt_total * 3].reshape(-1, 3)
                vi = F[:, iV]
                ti = F[:, iT] if iT is not None else vi
                out.append((np.stack([vi, ti], 1), pr.get('material', '')))
            else:
                vc = arr(kid(pr, 'vcount'), np.int64)
                k = 0
                tris = []
                for c in vc[:cnt_total]:
                    poly = p[k:k + int(c)]
                    k += int(c)
                    for j in range(1, len(poly) - 1):
                        tri = np.stack([poly[0], poly[j], poly[j + 1]])
                        tris.append(np.stack([tri[:, iV],
                                              tri[:, iT] if iT is not None else tri[:, iV]], 1))
                if tris:
                    out.append((np.concatenate(tris, 0), pr.get('material', '')))
    return P, UV, out


def read_skin(cntrl):
    """-> joint 名数组、每顶点 (jointIdx[], w[]) 、反绑矩阵"""
    skin = kid(cntrl, 'skin')
    src = sources(skin)
    je = kid(skin, 'joints')
    jkey = wkey = ikey = None
    for i in kids(je, 'input'):
        if i.get('semantic') == 'JOINT':
            jkey = (i.get('source') or '').lstrip('#')
        if i.get('semantic') == 'INV_BIND_MATRIX':
            ikey = (i.get('source') or '').lstrip('#')
    jnames = [clean(str(x)) for x in np.asarray(src[jkey]).ravel()] if jkey in src else []
    ibm = src[ikey].astype(np.float64) if ikey in src else None
    if ibm is not None:
        ibm = ibm.reshape(-1, 4, 4)
    vw = kid(skin, 'vertex_weights')
    iJ = iW = 0
    for i in kids(vw, 'input'):
        if i.get('semantic') == 'JOINT':
            iJ = int(i.get('offset', '0'))
        if i.get('semantic') == 'WEIGHT':
            iW = int(i.get('offset', '0'))
            wkey = (i.get('source') or '').lstrip('#')
    wvals = src[wkey].ravel() if wkey in src else np.zeros(1)
    vc = arr(kid(vw, 'vcount'), np.int64)
    v = arr(kid(vw, 'v'), np.int64)
    noff = max(iJ, iW) + 1
    v = v[:len(v) - len(v) % noff].reshape(-1, noff)
    per = []
    k = 0
    for c in vc:
        c = int(c)
        seg = v[k:k + c]
        k += c
        per.append(seg)
    return jnames, per, wvals, iJ, iW


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('dae')
    ap.add_argument('--out', required=True)
    ap.add_argument('--mode', default='ghost')
    ap.add_argument('--tris', type=int, default=14000)
    ap.add_argument('--tex', default='')          # 身体贴图
    ap.add_argument('--tex-cloth', default='')    # 衣服贴图
    ap.add_argument('--tex-size', type=int, default=640)
    ap.add_argument('--softskin', dest='soft', action='store_true', default=True)
    ap.add_argument('--no-softskin', dest='soft', action='store_false')
    ap.add_argument('--lock-foot', action='store_true', help='鞋/脚掌整块硬绑到脚踝骨，避免硬底鞋被拉成尖角')
    ap.add_argument('--no-tex', action='store_true')
    ap.add_argument('--flip', type=float, default=0.0)
    ap.add_argument('--anims', default='')
    ap.add_argument('--red-skirt', action='store_true', help='把下半身布料染成暗红（长发红裙女鬼）')
    ap.add_argument('--no-in', action='store_true', help='关掉引擎的基础内收（arms:1）')
    ap.add_argument('--black-hair', action='store_true', help='头发整片染黑')
    a = ap.parse_args()

    root = ET.parse(a.dae).getroot()
    vs = [e for e in root.iter() if L(e) == 'visual_scene']
    if not vs:
        print('DAE 里没有 visual_scene'); return
    scene = vs[0]
    jW = scene_joints(scene)
    ctrls = {c.get('id'): c for e in root.iter() if L(e) == 'controller' for c in [e]}
    geos = {g.get('id'): g for e in root.iter() if L(e) == 'geometry' for g in [e]}

    # 场景里 instance_controller 引用哪个 controller、instance_geometry 引用哪个 geo
    inst = []
    def walk_inst(n):
        for c in list(n):
            t = L(c)
            if t == 'instance_controller':
                inst.append(('c', (c.get('url') or '').lstrip('#')))
            elif t == 'instance_geometry':
                inst.append(('g', (c.get('url') or '').lstrip('#')))
            walk_inst(c)
    walk_inst(scene)

    Ps, UVs, Fs, Js, Ws, gmats, gbody = [], [], [], [], [], [], []
    jpos_all = {}                      # 关节名 -> 绑定姿态世界位置（跨 geometry 去重）
    off = 0
    for kind, ref in inst:
        if kind == 'c':
            cntrl = ctrls.get(ref)
            if cntrl is None:
                continue
            geo = geos.get((kid(cntrl, 'skin').get('source') or '').lstrip('#'))
        else:
            cntrl = None
            geo = geos.get(ref)
        if geo is None:
            continue
        P, UV, groups = read_geo(geo)
        nV = len(P)
        if cntrl is not None:
            jn, per, wv, iJ, iW = read_skin(cntrl)
            # 关节名 -> 17 骨
            jbone = []
            for nm in jn:
                nm2 = clean(nm)
                b = bone_of(nm2)
                jbone.append(-1 if b is None else b)
            # 按世界矩阵算关节位置（bind 姿态），沿父链兜底
            jpos = []
            for nm in jn:
                M = jW.get(nm)
                if M is None:
                    M = jW.get(clean(nm))
                jpos.append(M[:3, 3] if M is not None else np.zeros(3))
            jpos = np.array(jpos)
            for _nm, _p in zip(jn, jpos):
                jpos_all.setdefault(_nm, _p)
            W17 = np.zeros((nV, len(PARENT_OF)))
            for vi in range(len(per)):
                if vi >= nV:
                    break
                seg = per[vi]
                for row in seg:
                    jj = int(row[iJ]); ww = float(wv[int(row[iW])])
                    b = jbone[jj] if jj < len(jbone) else -1
                    if b >= 0:
                        W17[vi, b] += ww
            s = W17.sum(1, keepdims=True)
            s[s < 1e-6] = 1
            W17 /= s
            order = np.argsort(-W17, 1)[:, :4]
            bw = np.take_along_axis(W17, order, 1)
            bw /= np.maximum(bw.sum(1, keepdims=True), 1e-6)
            SK = np.hstack([order.astype(np.uint8),
                            np.clip(bw * 255, 0, 255).astype(np.uint8)])
        else:
            SK = np.zeros((nV, 8), np.uint8)
            SK[:, 4] = 255
            jpos = np.zeros((1, 3))

        gname = geo.get('id', '')
        for tri, mat in groups:
            vi = tri[:, 0].astype(np.int64)
            ti = tri[:, 1].astype(np.int64)
            Ps.append(P[vi])
            UVs.append(UV[np.clip(ti, 0, len(UV) - 1)])
            Fs.append(np.arange(len(vi)).reshape(-1, 3) + off)
            Js.append(SK[vi])
            gmats.append((gname + '/' + mat).lower())
            gbody.append(np.array(['body' in (gname + '/' + mat).lower()] * len(vi)))
            off += len(vi)

    if not Ps:
        print('没有可用的蒙皮几何'); return
    P = np.vstack(Ps); UV = np.vstack(UVs); F = np.vstack(Fs).astype(np.int64)
    SK = np.vstack(Js)
    print('  原始 %d 顶点 / %d 面' % (len(P), len(F)))

    # 统一身高
    h = float(P[:, 1].max() - P[:, 1].min())
    k = 1.75 / h
    P = P * k
    jpos = jpos * k
    print('  身高 %.3f -> x%.4f  (%.2fm)' % (h, k, 1.75))

    # 17 骨枢轴必须取 DAE 里的真实关节位置。用顶点中位数估枢轴会把膝盖/手肘挪到
    # 肢体中段，动作一叠整条腿就绕错点旋转——之前 crawl 整个人躺平就是这么来的。
    B = np.zeros((len(PARENT_OF), 3), np.float32)
    byb = {}
    for nm, p in jpos_all.items():
        b = bone_of(nm)
        if b is None:
            continue
        byb.setdefault(b, []).append(np.asarray(p, np.float64) * k)
    for b, lst in byb.items():
        V = np.array(lst)
        if b == 1:
            B[b] = V[np.argmin(V[:, 1])]            # 腰 = 最低那根脊椎
        elif b == 2:
            B[b] = V[np.argmax(V[:, 1])]            # 胸 = 最高那根
        elif b == 4:
            B[b] = V[np.argmin(V[:, 1])]            # HeadTop_End 也映射到 4，取 Head
        elif b in (5, 6, 8, 9):
            B[b] = V[np.argmax(np.abs(V[:, 0]))]    # clavicle 与 upperarm 同名，取外端
        elif b in (7, 10):
            # 手腕：优先精确的 LeftHand / RightHand，别取到指尖（指骨比手腕更外，
            # 用指尖当枢轴会让手掌绕指根翻滚）
            hv = [np.asarray(pp, np.float64) * k for nm, pp in jpos_all.items()
                  if bone_of(nm) == b and nm.lower().replace('.', '_').rstrip('_123456789').endswith('hand')]
            B[b] = np.array(hv).mean(0) if hv else V[np.argmax(np.abs(V[:, 0]))]
        elif b in (13, 16):
            # 脚踝：优先精确的 LeftFoot / RightFoot，别取到 ToeBase
            fv = [np.asarray(pp, np.float64) * k for nm, pp in jpos_all.items()
                  if bone_of(nm) == b and 'foot' in nm.lower()]
            B[b] = np.array(fv).mean(0) if fv else V[0]
        elif b in (17, 18):
            B[b] = V[0]                              # 脚趾根 = 唯一的 ToeBase 关节
        else:
            B[b] = V[0]
    ys = P[:, 1]
    ymin, ymax = float(ys.min()), float(ys.max())
    H = ymax - ymin
    miss = [b for b in range(len(PARENT_OF)) if np.allclose(B[b], 0.0)]
    if miss:
        print('  缺骨位，按高度兜底:', miss)
    for b in miss:
        if b in (0, 1, 2):
            B[b] = np.array([0, ymin + {0: 0.53, 1: 0.58, 2: 0.66}[b] * H, 0])
        elif b == 3:
            B[b] = np.array([0, ymin + 0.86 * H, 0])
        elif b == 4:
            B[b] = np.array([0, ymin + 0.94 * H, 0])
        elif b in (5, 8):
            B[b] = np.array([(0.09 if b == 5 else -0.09), ymin + 0.80 * H, 0])
        elif b in (6, 9):
            B[b] = np.array([(0.28 if b == 6 else -0.28), ymin + 0.80 * H, 0])
        elif b in (7, 10):
            B[b] = np.array([(0.45 if b == 7 else -0.45), ymin + 0.80 * H, 0])
        elif b in (11, 12, 13, 14, 15, 16):
            side = -1 if b in (11, 12, 13) else 1
            hy = {11: 0.52, 12: 0.28, 13: 0.04, 14: 0.52, 15: 0.28, 16: 0.04}[b]
            B[b] = np.array([side * 0.09, ymin + hy * H, 0])
    print('  骨枢轴: ' + ' '.join('%d(%.2f,%.2f)' % (b, B[b][0], B[b][1]) for b in range(len(PARENT_OF))))

    # 贴图烘顶点色（引擎只吃顶点色）
    C = np.zeros((len(P), 3), np.float32) + np.array([0.5, 0.5, 0.5], np.float32)
    if not a.no_tex:
        from PIL import Image
        def load(p):
            if not p or not os.path.exists(p):
                return None
            im = Image.open(p).convert('RGB')
            if max(im.size) > a.tex_size:
                r = a.tex_size / max(im.size)
                im = im.resize((max(1, int(im.size[0] * r)), max(1, int(im.size[1] * r))))
            return np.asarray(im, np.float32) / 255.0
        tb = load(a.tex); tc = load(a.tex_cloth)
        if tc is None:
            tc = tb
        u = np.clip(UV[:, 0], 0, 0.9999); v = np.clip(UV[:, 1], 0, 0.9999)
        def sample(img):
            th, tw = img.shape[:2]
            ix = np.clip((u * tw).astype(int), 0, tw - 1)
            iy = np.clip(((1.0 - v) * th).astype(int), 0, th - 1)   # Collada 原点在左下
            return img[iy, ix]
        body = sample(tb) if tb is not None else C
        cloth = sample(tc) if tc is not None else body
        # 按 geometry/材质名分派：body 用身体贴图，top/pants 用衣服
        is_body = np.concatenate(gbody) if gbody else np.zeros(len(P), bool)
        C = np.where(is_body[:, None], body, cloth).astype(np.float32)
        if tb is not None:
            print('  贴图烘色: body %s  cloth %s' % (tb.shape, tc.shape if tc is not None else '-'))

    if a.black_hair:
        # 头发在原贴图里是暖黄（R>G>B 且差值明显），脸偏灰、血渍是强红、白衣接近中性。
        # 只按高度判断会漏掉垂到肩背的发梢，只按暖色又会吃到棕色裤子，
        # 所以三条一起卡：暖黄 + 红绿差不大（排除血）+ 身高 60% 以上。
        y = P[:, 1]
        H0 = float(y.max() - y.min())
        warm = (C[:, 0] - C[:, 2] > 0.075) & (C[:, 0] - C[:, 1] < 0.13)
        m = warm & (y > y.min() + 0.60 * H0) & (C.max(1) > 0.22)
        print('  头发候选 %d 顶点' % int(m.sum()))
        if m.sum() > 100:
            C[m] = np.array([0.028, 0.026, 0.032], np.float32)

    if a.red_skirt:
        hip_y = float(B[0][1]); foot_y = min(float(B[13][1]), float(B[16][1]))
        m = (P[:, 1] < hip_y + 0.03 * H) & (P[:, 1] > foot_y + 0.02 * H)
        cloth = m & (C[:, 2] < C[:, 0] * 0.97)      # 布料偏暖，皮肤蓝通道更高
        if cloth.sum() > 50:
            dark = np.array([0.30, 0.045, 0.062], np.float32)
            C[cloth] = C[cloth] * 0.45 + dark * 0.75
            print('  下半身染暗红: %d 顶点' % int(cloth.sum()))

    # 减面
    if len(F) > a.tris:
        cell = 0.004 * H
        best = None
        for _ in range(20):
            P2, N2, C2, UV2, SK2, F2 = cluster(P, np.zeros_like(P), C, UV, SK, F, cell)
            best = (P2, C2, SK2, F2)
            print('   cell %.4f -> %d 面' % (cell, len(F2)))
            if len(F2) <= a.tris:
                break
            cell *= 1.2
        P, C, SK, F = best
    if a.soft:
        SK = softskin(P, F.astype(np.int64), SK)
        print('  软权重已平滑')
    if a.lock_foot:
        # 鞋和脚掌整块硬绑到脚踝骨（13 左 / 16 右）：低模鞋是硬底，混权重一抬脚就被拉成尖角，
        # 无论 Mixamo 原始权重还是平滑过的权重都会撕。脚踝以上（袜子/小腿）不碰，过渡还在。
        lo = int(np.argwhere(P[:, 1] < 0.095).shape[0])
        for i in range(len(P)):
            if P[i, 1] < 0.095:
                b = 13 if P[i, 0] > 0.0 else 16
                SK[i, 0] = b; SK[i, 4] = 255
                SK[i, 1] = SK[i, 2] = SK[i, 3] = 0
                SK[i, 5] = SK[i, 6] = SK[i, 7] = 0
        print('  脚部硬绑到脚踝骨：%d 个顶点' % lo)

    # 法线
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    fn /= (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-9)
    N = np.zeros_like(P)
    for i in range(3):
        np.add.at(N, F[:, i], fn)
    N /= (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)

    glb2char.ARMS_BAKED = bool(a.no_in)
    glb2char.ANIM = None
    if a.anims:
        cf = os.path.join(os.path.dirname(os.path.abspath(a.out)), 'clips.json')
        if os.path.exists(cf):
            allc = json.load(open(cf))
            want = [x for x in a.anims.split(',') if x]
            got = {k: allc[k] for k in want if k in allc}
            if got:
                glb2char.ANIM = got
                print('  片段(clips.json): ' + ', '.join('%s:%d帧' % (k, len(v)) for k, v in got.items()))
            else:
                print('  clips.json 里没有这些片段:', want, '有的:', list(allc)[:8])
    size = emit(a.out, P, N, C, F, a.mode,
                'dae %s' % os.path.basename(a.dae), UV=None, SK=SK, BONES=B, TEX='')
    print('%s: verts %d tris %d  %.0f KB' % (a.out, len(P), len(F), size / 1024))


if __name__ == '__main__':
    main()
