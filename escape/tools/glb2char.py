#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""glb 人形 -> 引擎顶点表（v22）。比 glb2mesh.py 多三件事：
   1) 按节点矩阵铺平场景（Grab3D 的模型都挂在带变换的节点下）；
   2) 颜色按 k-means 聚类后整体指派（不用手写 HSV 阈值猜每个模型的衣服色）；
   3) 可叠加参数化附件：--skirt 长裙壳、--longhair 长发片。
用法：
   python3 glb2char.py ../assets/models/business_woman.glb --tris 6000 --mode ghost \
       --map "0:black,1:crimson,2:skin,3:black,4:bone,5:crimson" --skirt --longhair \
       --out ../assets/models/m_ghost.js
"""
import argparse
import os
import json, base64, io, json, math, struct
import numpy as np
from PIL import Image

# ------------------------------------------------------------------ 读 glb
def load_glb(path):
    d = open(path, 'rb').read()
    magic, ver, ln = struct.unpack('<III', d[:12])
    assert magic == 0x46546C67, 'not a glb'
    off, js, bin_ = 12, None, None
    while off < len(d):
        clen, ctype = struct.unpack('<II', d[off:off + 8])
        ch = d[off + 8:off + 8 + clen]
        if ctype == 0x4E4F534A:
            js = json.loads(ch)
        elif ctype == 0x004E4942:
            bin_ = ch
        off += 8 + clen
    return js, bin_


def accessor(js, bin_, i):
    a = js['accessors'][i]
    bv = js['bufferViews'][a['bufferView']]
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    dt = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: '<u1', 5120: '<i1', 5122: '<i2'}[a['componentType']]
    sz = n * np.dtype(dt).itemsize
    start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride') or sz
    if stride != sz:
        raw = np.frombuffer(bin_, dtype=np.uint8, count=a['count'] * stride, offset=start)
        raw = np.lib.stride_tricks.as_strided(raw, (a['count'], sz), (stride, 1))
        return np.ascontiguousarray(raw).view(dt).reshape(a['count'], n).astype(np.float32)
    return np.frombuffer(bin_, dtype=dt, count=a['count'] * n, offset=start).reshape(a['count'], n).astype(np.float32)


def node_matrix(nd):
    if 'matrix' in nd:
        return np.array(nd['matrix'], np.float64).reshape(4, 4).T
    t = np.array(nd.get('translation', [0, 0, 0]), np.float64)
    x, y, z, w = nd.get('rotation', [0, 0, 0, 1])
    sc = np.array(nd.get('scale', [1, 1, 1]), np.float64)
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4)
    M[:3, :3] = R * sc[None, :]
    M[:3, 3] = t
    return M


def gather(js, bin_):
    """把场景里所有带 mesh 的节点铺平成一份顶点/三角面表。"""
    nodes = js['nodes']
    parent = {}
    for i, nd in enumerate(nodes):
        for c in nd.get('children', []):
            parent[c] = i
    Vs, Us, Fs, texs = [], [], [], []
    base = 0
    for i, nd in enumerate(nodes):
        if 'mesh' not in nd:
            continue
        M = np.eye(4)
        chain, j = [], i
        while True:
            chain.append(j)
            if j in parent:
                j = parent[j]
            else:
                break
        for k in reversed(chain):
            M = M @ node_matrix(nodes[k])
        for pr in js['meshes'][nd['mesh']]['primitives']:
            if 'POSITION' not in pr['attributes']:
                continue
            V = accessor(js, bin_, pr['attributes']['POSITION']).astype(np.float64)
            V = (np.hstack([V, np.ones((len(V), 1))]) @ M.T)[:, :3]
            idx = accessor(js, bin_, pr['indices']).astype(np.int64).ravel()
            mat = js['materials'][pr.get('material', 0)] if 'materials' in js else {}
            pbr = (mat.get('pbrMetallicRoughness') or {})
            base_rgb = np.array(pbr.get('baseColorFactor', [1, 1, 1])[:3], np.float32)
            tex = None
            UV = None
            ti = (pbr.get('baseColorTexture') or {}).get('index')
            if ti is not None:
                src = js['textures'][ti].get('source')
                if src is not None:
                    bv = js['bufferViews'][js['images'][src]['bufferView']]
                    o = bv.get('byteOffset', 0)
                    tex = np.asarray(Image.open(io.BytesIO(bin_[o:o + bv['byteLength']])).convert('RGB'), np.float32) / 255.0
            for key in ('TEXCOORD_0', 'TEXCOORD_1'):
                if key in pr['attributes']:
                    UV = accessor(js, bin_, pr['attributes'][key]).astype(np.float64)
                    break
            Vs.append(V)
            Us.append(UV if UV is not None else np.zeros((len(V), 2)))
            Fs.append(idx.reshape(-1, 3) + base)
            texs.append((tex, base_rgb, len(V)))
            base += len(V)
    V = np.vstack(Vs)
    UV = np.vstack(Us)
    F = np.vstack(Fs)
    C = np.zeros((len(V), 3), np.float32)
    o = 0
    for tex, base_rgb, nv in texs:
        if tex is not None:
            th, tw = tex.shape[:2]
            u = np.clip((UV[o:o + nv, 0] % 1.0) * (tw - 1), 0, tw - 1).astype(np.int32)
            v = np.clip((UV[o:o + nv, 1] % 1.0) * (th - 1), 0, th - 1).astype(np.int32)
            C[o:o + nv] = tex[v, u] * base_rgb[None, :]
        else:
            C[o:o + nv] = base_rgb[None, :]
        o += nv
    return V, UV, C, F


# ------------------------------------------------------------------ 头型
def headshape(V, narrow=0.085, stretch=1.045, cheek=0.055):
    """把头顶收窄拉长、下颌带尖、颧骨往里收一点——从圆脸往削瘦的女教师脸型靠。"""
    top = V[:, 1].max()
    P = V.copy()
    neck = top - 0.255
    t = np.clip((V[:, 1] - neck) / 0.075, 0, 1)          # 0 脖子 1 头
    t = t * t * (3 - 2 * t)
    cx = 0.0
    cy = top - 0.135
    P[:, 0] = V[:, 0] * (1 - narrow * t)
    P[:, 2] = V[:, 2] * (1 - 0.35 * narrow * t)
    P[:, 1] = cy + (V[:, 1] - cy) * (1 + (stretch - 1) * t)
    cheekband = (V[:, 1] > top - 0.175) & (V[:, 1] < top - 0.085) & (np.abs(V[:, 0]) > 0.02) & (V[:, 2] > 0.0)
    P[cheekband, 0] *= (1 - cheek)
    chin = (V[:, 1] < top - 0.205) & (np.abs(V[:, 0]) < 0.05)
    P[chin, 0] *= (1 - 0.10)
    P[chin, 1] -= 0.012 * np.clip((top - 0.205 - V[chin, 1]) / 0.05, 0, 1)
    return P


# ------------------------------------------------------------------ 减面
def decimate(V, C, F, cell, UV=None, H=None):
    """体素合并减面。注意不要把 UV 编进合并键：那会把相邻面拆成互不相连的碎片，
    表面上就是一条条裂纹。贴图 uv 由带 --tex 时的柱面映射统一重算，这里算的 uv 只做兜底。
    H 给定时按部位自适应：手、脸用更细的格子，别让掌指和五官先被磨平。"""
    cellA = np.full(len(V), cell, np.float64)
    if H:
        ax = np.abs(V[:, 0])
        cellA[(ax > 0.30 * H) & (V[:, 1] < 0.62 * H)] = cell * 0.34     # 手
        cellA[(ax > 0.19 * H) & (V[:, 1] >= 0.50 * H) & (V[:, 1] < 0.88 * H)] = cell * 0.22   # 小臂/上臂：细的地方体素一大就是纸片
        cellA[V[:, 1] < 0.50 * H] = cell * 0.55                         # 腿脚
        cellA[V[:, 1] > 0.795 * H] = cell * 0.55                        # 头脸保住密度，塌了脸就没了
    key = np.floor(V / cellA[:, None]).astype(np.int64)
    key -= key.min(0)
    dim = key.max(0) + 1
    flat = (key[:, 0] * dim[1] + key[:, 1]) * dim[2] + key[:, 2]
    uniq, inv = np.unique(flat, return_inverse=True)
    n = len(uniq)
    cnt = np.bincount(inv, minlength=n).astype(np.float32)
    P = np.zeros((n, 3), np.float32)
    Cc = np.zeros((n, 3), np.float32)
    for k in range(3):
        P[:, k] = np.bincount(inv, weights=V[:, k], minlength=n) / cnt
    for k in range(3):
        Cc[:, k] = np.bincount(inv, weights=C[:, k], minlength=n) / cnt
    UVc = None
    if UV is not None:
        UVc = np.zeros((n, 2), np.float32)
        for k in range(2):
            UVc[:, k] = np.bincount(inv, weights=UV[:, k], minlength=n) / cnt
    F2 = inv[F]
    ok = (F2[:, 0] != F2[:, 1]) & (F2[:, 1] != F2[:, 2]) & (F2[:, 0] != F2[:, 2])
    F2 = F2[ok]
    srt = np.sort(F2, 1)
    _, keep = np.unique(srt, axis=0, return_index=True)
    return P, Cc, F2[np.sort(keep)], UVc


# ------------------------------------------------------------------ 聚类指派
def hsv(rgb):
    mx = rgb.max(1); mn = rgb.min(1); d = mx - mn
    s = np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0)
    h = np.zeros_like(mx)
    m = d > 1e-6
    i = (mx == rgb[:, 0]) & m
    h[i] = ((rgb[i, 1] - rgb[i, 2]) / d[i]) % 6
    i = (mx == rgb[:, 1]) & m
    h[i] = ((rgb[i, 2] - rgb[i, 0]) / d[i]) + 2
    i = (mx == rgb[:, 2]) & m
    h[i] = ((rgb[i, 0] - rgb[i, 1]) / d[i]) + 4
    return h * 60.0, s, mx


def kmeans(X, k, iters=14, seed=3):
    rng = np.random.default_rng(seed)
    C = X[rng.choice(len(X), k, replace=False)]
    for _ in range(iters):
        d = ((X[:, None, :] - C[None, :, :]) ** 2).sum(2)
        lab = d.argmin(1)
        for j in range(k):
            m = lab == j
            if m.any():
                C[j] = X[m].mean(0)
    return lab, C


PALETTE = {
    'skin':   (0.62, 0.56, 0.56),
    'skin_p': (0.55, 0.52, 0.56),   # 鬼的惨白偏冷
    'crimson': (0.33, 0.035, 0.045),
    'black':  (0.055, 0.05, 0.062),
    'bone':   (0.80, 0.78, 0.74),
    'keep':   None,
    'cream':  (0.62, 0.60, 0.55),
    'skin_k': (0.72, 0.58, 0.50),
    'wood':   (0.30, 0.13, 0.07),
    'navy':   (0.075, 0.085, 0.130),
    'white':  (0.74, 0.74, 0.73),
    'grey':   (0.26, 0.26, 0.28),
}


def apply_map(C, lab, spec, clean=0.55):
    out = C.copy()
    for j, name in spec.items():
        m = lab == j
        if not m.any() or name == 'keep':
            continue
        tgt = np.array(PALETTE[name], np.float32)
        v = C[m].max(1)
        k = np.clip(v / max(1e-3, np.median(v)), 0.45, 1.45)
        out[m] = (tgt[None, :] * k[:, None]) * clean + C[m] * (1 - clean) * 0.4
    return np.clip(out, 0, 1)


# ------------------------------------------------------------------ 附件
def add_skirt(V, waist=0.98, hem=0.055, r0=0.185, r1=0.355, seg=40, rows=9, dark=0.55):
    """腰到脚踝的长裙壳：40 段、9 圈，带竖向褶皱和裙摆暗部。"""
    vs, fs, cols = [], [], []
    for j in range(rows + 1):
        t = j / rows
        y = waist + (hem - waist) * t
        r = r0 + (r1 - r0) * (t ** 0.85)
        for i in range(seg):
            a = 2 * math.pi * i / seg
            fold = 1 + 0.075 * math.cos(12 * a) * t + 0.03 * math.cos(5 * a + 1.1) * t
            x = math.sin(a) * r * fold
            z = math.cos(a) * r * fold
            z *= 0.92
            vs.append((x, y, z))
            sh = 0.62 + 0.38 * (1 - t)
            cols.append((0.315 * sh * (0.90 + 0.10 * math.cos(12 * a)), 0.032 * sh, 0.042 * sh))
    for j in range(rows):
        for i in range(seg):
            a = j * seg + i
            b = j * seg + (i + 1) % seg
            c = (j + 1) * seg + (i + 1) % seg
            d = (j + 1) * seg + i
            fs.append((a, d, c))
            fs.append((a, c, b))
    return np.array(vs, np.float32), np.array(cols, np.float32), np.array(fs, np.int64)


def add_haircap(head_top=1.70, head_r=0.125, nphi=28, nelev=10):
    """黑发帽壳：盖住模型自带的浅色头发，正面留出脸部开口。"""
    cy = head_top - 0.120
    r0 = head_r
    vs, fs, cols = [], [], []
    grid = {}
    def vid(i, j, phi, elev):
        key = (i, j)
        if key in grid:
            return grid[key]
        r = r0 * (1 + 0.22 * max(0.0, -math.sin(elev)))
        x = r * math.cos(elev) * math.sin(phi)
        z = r * math.cos(elev) * math.cos(phi) * 0.98
        y = cy + r * math.sin(elev)
        sh = 0.40 + 0.60 * max(0.0, math.sin(elev))
        vs.append((x, y, z))
        cols.append((0.028 + 0.012 * sh, 0.026 + 0.010 * sh, 0.040 + 0.020 * sh))
        grid[key] = len(vs) - 1
        return grid[key]
    for i in range(nphi):
        p0 = -math.pi + 2 * math.pi * i / nphi          # -180..180, 0 是正面
        p1 = -math.pi + 2 * math.pi * (i + 1) / nphi
        pm = (p0 + p1) / 2
        front = abs(pm) < math.radians(52)
        for j in range(nelev):
            e0 = math.radians(88 - 132 * j / nelev)
            e1 = math.radians(88 - 132 * (j + 1) / nelev)
            em = (e0 + e1) / 2
            if front and em < math.radians(25):
                continue
            a = vid(i, j, p0, e0); b = vid(i + 1, j, p1, e0)
            c = vid(i + 1, j + 1, p1, e1); d = vid(i, j + 1, p0, e1)
            fs.append((a, b, c)); fs.append((a, c, d))
    return np.array(vs, np.float32), np.array(cols, np.float32), np.array(fs, np.int64)


def add_longhair(head_y=1.66, head_z=-0.055, n=18, drop=0.62):
    """脑后长发片：n 条从头顶垂到中背的带子，逐条宽度/垂长不同。"""
    vs, fs, cols = [], [], []
    base = 0
    rng = np.random.default_rng(7)
    for s in range(n):
        ang = -0.95 + 1.90 * (s / (n - 1))          # 从左侧到右侧铺开
        top_y = head_y - 0.02 - 0.03 * abs(ang)
        x0 = math.sin(ang) * 0.085
        z0 = head_z + math.cos(ang) * 0.045 - 0.085
        w = 0.026 + 0.008 * math.cos(ang)
        L = drop * (0.82 + 0.22 * (1 - abs(ang) / 1.2)) + rng.normal(0, 0.02)
        rows = 7
        for r in range(rows + 1):
            t = r / rows
            y = top_y - L * t
            spread = 1 + 0.55 * t
            x = x0 * spread
            z = z0 - 0.075 * t - 0.02 * t * t
            for side in (-1, 1):
                vs.append((x + side * w * (1 + 0.35 * t), y, z))
                sh = 0.30 + 0.70 * (1 - t) ** 0.7
                cols.append((0.030 * sh + 0.02, 0.028 * sh, 0.036 * sh + 0.03))
        for r in range(rows):
            a = base + r * 2
            fs.append((a, a + 2, a + 3))
            fs.append((a, a + 3, a + 1))
        base += (rows + 1) * 2
    return np.array(vs, np.float32), np.array(cols, np.float32), np.array(fs, np.int64)


def _box(cx, cy, cz, sx, sy, sz, rot=0.0, pivot=None):
    """轴对齐小方块，rot 绕 z 轴转，pivot 是旋转中心（默认盒子中心）。"""
    vs, fs = [], []
    px, py, pz = pivot or (cx, cy, cz)
    ca, sa = math.cos(rot), math.sin(rot)
    for dx in (-0.5, 0.5):
        for dy in (-0.5, 0.5):
            for dz in (-0.5, 0.5):
                x = cx + dx * sx - px; y = cy + dy * sy - py; z = cz + dz * sz - pz
                xr = x * ca - y * sa; yr = x * sa + y * ca
                vs.append((px + xr, py + yr, pz + z))
    # 顶点顺序：dx,dy,dz 的 8 个组合
    F = [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1),
         (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)]
    return np.array(vs, np.float32), [tuple(f) for f in F]


def _blob(cx, cy, cz, sx, sy, sz, nu=12, nv=8, tilt=0.0):
    """椭球小片（眼睛/嘴），比顶点着色干净，边缘不糊。"""
    vs, fs = [], []
    ca, sa = math.cos(tilt), math.sin(tilt)
    vs.append((cx, cy, cz + sz))
    for j in range(1, nv):
        th = math.pi * j / nv
        for i in range(nu):
            ph = 2 * math.pi * i / nu
            x = math.sin(th) * math.cos(ph) * sx
            y = math.sin(th) * math.sin(ph) * sy
            z = math.cos(th) * sz
            xr = x * ca - y * sa
            yr = x * sa + y * ca
            vs.append((cx + xr, cy + yr, cz + z))
    vs.append((cx, cy, cz - sz))
    top = 0; bot = len(vs) - 1
    for i in range(nu):
        fs.append((top, 1 + i, 1 + (i + 1) % nu))
    for j in range(nv - 2):
        base = 1 + j * nu; nb = 1 + (j + 1) * nu
        for i in range(nu):
            a = base + i; b = base + (i + 1) % nu
            c = nb + i; d = nb + (i + 1) % nu
            fs.append((a, c, d)); fs.append((a, d, b))
    base = 1 + (nv - 2) * nu
    for i in range(nu):
        fs.append((bot, base + (i + 1) % nu, base + i))
    return np.array(vs, np.float32), fs


def add_kidface(P):
    """按颅骨比例贴五官。全部做成「贴着脸的薄片」，不再塞凸出的眼球——
    球体在白脸上一鼓就成了妖怪眼。眼窝压暗 + 小黑瞳 + 细眉 + 一条嘴，剩下靠光影。"""
    top = float(P[:, 1].max())
    head = P[P[:, 1] > top - 0.36]
    neck_band = np.arange(top - 0.30, top - 0.10, 0.006)
    nw = [(np.abs(head[np.abs(head[:, 1] - y) < 0.012, 0]).max(), y) for y in neck_band
          if (np.abs(head[:, 1] - y) < 0.012).any()]
    chin = min(nw)[1]
    hh = top - chin
    zf = lambda y: float(np.max(head[np.abs(head[:, 1] - y) < 0.015, 2]))
    ey = chin + 0.50 * hh
    mzy = chin + 0.20 * hh
    def flat(x, y, w, h, col, dep=0.0012, tilt=0.0):
        z = zf(y) - 0.0028
        v, f = _blob(x, y, z, w, h, dep, tilt=tilt)
        return (v, np.tile(np.array(col, np.float32), (len(v), 1)), f)
    parts = []
    for sx_ in (-1, 1):
        parts.append(flat(sx_ * 0.040, ey, 0.0115, 0.0082, (0.115, 0.098, 0.105), 0.0022, 0.10 * sx_))
        parts.append(flat(sx_ * 0.040, ey - 0.0005, 0.0044, 0.0040, (0.028, 0.024, 0.028), 0.0016))
        parts.append(flat(sx_ * 0.042, ey + 0.0180, 0.0110, 0.0022, (0.075, 0.058, 0.050), 0.0014, 0.10 * sx_))
    parts.append(flat(0, mzy, 0.0105, 0.0021, (0.235, 0.100, 0.100), 0.0014))
    parts.append(flat(0, mzy + 0.0055, 0.0058, 0.0016, (0.20, 0.13, 0.13), 0.0012))
    print('   五官: 下巴 %.3f 头顶 %.3f 眼 %.3f 嘴 %.3f' % (chin, top, ey, mzy))
    return parts


def add_props(P, side_scale=1.0):
    """左手一叠试卷、右手一把戒尺。位置从手部顶点量出来，道具穿过拳头才算"握住"。"""
    top = P[:, 1].max()
    hands = {}
    for sgn in (-1, 1):
        m = (P[:, 0] * sgn > 0.55 * np.abs(P[:, 0]).max()) & (P[:, 1] > top * 0.34) & (P[:, 1] < top * 0.62)
        if m.sum() < 3:
            m = (P[:, 0] * sgn > 0.5 * np.abs(P[:, 0]).max())
        hs = P[m]
        idx = np.argsort(hs[:, 1])[:max(4, int(len(hs) * 0.25))]
        hands[sgn] = hs[idx].mean(0)
    vs, fs, cols = [], [], []
    def push(v, f, c):
        base = len(vs)
        vs.extend([tuple(x) for x in v]); fs.extend([tuple(i + base for i in ff) for ff in f])
        cols.extend([c] * len(v))

    TILT = -0.10
    # ---- 右手戒尺：尺身从拳头里穿出来往下垂
    hx, hy, hz = hands[1]
    L = 0.34 * side_scale
    bv, bf = _box(hx, hy - 0.02 - L * 0.5, hz, 0.030 * side_scale, L, 0.009, rot=TILT, pivot=(hx, hy, hz))
    push(bv, bf, (0.30, 0.13, 0.07))
    bv, bf = _box(hx, hy - 0.02 - L * 0.06, hz, 0.034 * side_scale, L * 0.10, 0.011, rot=TILT, pivot=(hx, hy, hz))
    push(bv, bf, (0.44, 0.22, 0.11))                       # 尺头略宽略亮
    for k in range(6):                                      # 刻度
        t = 0.18 + 0.10 * k
        bv, bf = _box(hx, hy - 0.02 - L * t, hz, 0.020 * side_scale, 0.004, 0.012, rot=TILT, pivot=(hx, hy, hz))
        push(bv, bf, (0.62, 0.52, 0.34))

    # ---- 左手试卷：上沿卡在指缝里，整张纸贴着手往下垂
    hx, hy, hz = hands[-1]
    PW, PH = 0.195 * side_scale, 0.275 * side_scale
    rows, cols_n = 7, 5
    base = len(vs)
    for j in range(rows + 1):
        for i in range(cols_n + 1):
            u = (i / cols_n - 0.5) * PW
            v = (j / rows) * PH
            bend = 0.030 * math.sin(math.pi * (j / rows)) * (1 - abs(i / cols_n - 0.5) * 1.1)
            x = hx - 0.012 + u
            y = hy + 0.012 - v
            z = hz + 0.012 + bend
            vs.append((x, y, z))
            shade = 0.80 - 0.18 * (j / rows)
            if j >= rows - 1:
                shade *= 0.84
            cols.append((0.87 * shade, 0.85 * shade, 0.79 * shade))
    for j in range(rows):
        for i in range(cols_n):
            a = base + j * (cols_n + 1) + i
            b = a + 1; d = a + (cols_n + 1); c = d + 1
            fs.append((a, b, c)); fs.append((a, c, d))
    for k in range(5):                                      # 批改的红叉
        cx = hx - 0.012 + (0.045 if k % 2 else -0.045) - 0.004 * k
        cy = hy - 0.05 - 0.045 * k
        bv, bf = _box(cx, cy, hz + 0.012 + 0.018, 0.032, 0.011, 0.003, rot=0.55 if k % 2 else -0.55)
        push(bv, bf, (0.46, 0.05, 0.06))
    return np.array(vs, np.float32), np.array(cols, np.float32), np.array(fs, np.int64)


# ------------------------------------------------------------------ 导出
# ------------------------------------------------------------------ 骨架 + 蒙皮权重
def _segdist(p, a, b):
    a = a.reshape(3); b = b.reshape(3)
    ab = b - a
    L2 = float(ab @ ab) + 1e-9
    t = np.clip(((p - a) @ ab) / L2, 0.0, 1.0)
    return np.linalg.norm(p - (a + ab * t[:, None]), axis=1)


def make_bones(P):
    """按人体比例从网格量出 17 个骨骼枢轴：颈最窄处当头，脚最宽处定腿距。"""
    y0 = float(P[:, 1].min()); y1 = float(P[:, 1].max()); H = y1 - y0
    feet = P[P[:, 1] < y0 + 0.075 * H]
    fx = float(np.abs(feet[:, 0]).mean()) if len(feet) else 0.075 * H
    # 手：肩高附近横向量最远的点
    arm = P[(P[:, 1] > y0 + 0.45 * H) & (P[:, 1] < y0 + 0.95 * H)]
    wx = float(np.abs(arm[:, 0]).max())
    m = arm[np.abs(np.abs(arm[:, 0]) - wx) < 0.02 * H]
    wy = float(m[:, 1].mean()) if len(m) else y0 + 0.55 * H
    xs = float(np.abs(m[:, 0]).mean()) if len(m) else wx
    sh_y = y0 + 0.815 * H
    sh_x = max(0.09 * H, min(0.20 * H, xs * 0.42))
    hip_y = y0 + 0.505 * H
    B = np.zeros((17, 3), np.float32)
    B[0] = (0, hip_y, 0)
    B[1] = (0, y0 + 0.615 * H, 0)
    B[2] = (0, y0 + 0.735 * H, 0)
    B[3] = (0, y0 + 0.845 * H, 0)
    B[4] = (0, y0 + 0.915 * H, 0)
    def fit_near(target, sel, frac=0.05):
        """在 sel 顶点里找最靠近 target 的一小撮，取质心——比按比例算准得多。"""
        q = P[sel] - target
        d = np.linalg.norm(q, axis=1)
        k = max(8, int(len(d) * frac))
        return P[sel][np.argsort(d)[:k]].mean(0)

    # 手臂：A-pose 下 x 从肩到腕单调增大，用 x 分位定肩/腕，再用就近质心定肘
    for s_, base in ((1, 5), (-1, 8)):
        sel = (P[:, 0] * s_ > 0.13 * H) & (P[:, 1] > y0 + 0.30 * H) & (P[:, 1] < y0 + 0.97 * H)
        if int(sel.sum()) > 40:
            xs_ = P[sel, 0] * s_
            lo = float(np.percentile(xs_, 5)); hi = float(np.percentile(xs_, 97))
            S = P[sel][xs_ < lo + 0.015 * H].mean(0)
            W = P[sel][xs_ > hi - 0.015 * H].mean(0)
            E = fit_near((S + W) * 0.5, sel, 0.04)
            B[base] = S.astype(np.float32); B[base + 1] = E.astype(np.float32); B[base + 2] = W.astype(np.float32)
        else:
            S = np.array([s_ * sh_x, sh_y, 0], np.float32)
            W = np.array([s_ * xs, wy, 0], np.float32)
            E = (S + W) * 0.5 + np.array([s_ * 0.010 * H, -0.012 * H, 0.010 * H], np.float32)
            B[base] = S; B[base + 1] = E; B[base + 2] = W
    # 腿：髋取胯高那层的本侧质心，踝取脚踝，膝就近
    for s_, base in ((1, 11), (-1, 14)):
        sel = (P[:, 0] * s_ > 0.015 * H) & (np.abs(P[:, 0]) < 0.34 * H) & (P[:, 1] < y0 + 0.55 * H)
        if int(sel.sum()) > 40:
            band = sel & (P[:, 1] > y0 + 0.44 * H) & (P[:, 1] < y0 + 0.53 * H)
            Hh = P[band].mean(0) if band.sum() > 8 else np.array([s_ * fx * 0.86, hip_y, 0], np.float32)
            ank = sel & (P[:, 1] < y0 + 0.075 * H)
            A = P[ank].mean(0) if ank.sum() > 8 else np.array([s_ * fx, y0 + 0.045 * H, 0], np.float32)
            K = fit_near((Hh + A) * 0.5, sel, 0.05)
            B[base] = Hh.astype(np.float32); B[base + 1] = K.astype(np.float32); B[base + 2] = A.astype(np.float32)
        else:
            B[base] = (s_ * fx * 0.86, hip_y, 0)
            B[base + 1] = (s_ * fx * 1.0, y0 + 0.275 * H, 0)
            B[base + 2] = (s_ * fx * 1.0, y0 + 0.045 * H, 0)
    return B, H, y0


def segs_for(B, H):
    """每根骨一段线段（也就是它真正拽动的肉体范围）。"""
    S = [None] * 17
    S[0] = (B[0], B[1]); S[1] = (B[1], B[2]); S[2] = (B[2], B[3])
    S[3] = (B[3], B[4]); S[4] = (B[4], B[4] + np.array([0, 0.09 * H, 0], np.float32))
    for base in (5, 8):
        S[base] = (B[base], B[base + 1]); S[base + 1] = (B[base + 1], B[base + 2])
        S[base + 2] = (B[base + 2], B[base + 2] + np.array([0, -0.03 * H, 0], np.float32))
    for base in (11, 14):
        S[base] = (B[base], B[base + 1]); S[base + 1] = (B[base + 1], B[base + 2])
        S[base + 2] = (B[base + 2], B[base + 2] + np.array([0, 0.02 * H, 0.05 * H], np.float32))
    return S


LEFT = {5, 6, 7, 11, 12, 13}
RIGHT = {8, 9, 10, 14, 15, 16}
PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15]
CHILD = [None] * 17
for _i, _p in enumerate(PARENT):
    if _p >= 0 and CHILD[_p] is None:
        CHILD[_p] = _i


def _smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def bone_frames(P, B, H):
    """每根骨：段距离、投影参数、该段周围的肢体半径（蒙皮带宽按它定）。"""
    S = segs_for(B, H)
    n, nb = len(P), len(B)
    D = np.zeros((n, nb), np.float32)
    T = np.zeros((n, nb), np.float32)
    for b in range(nb):
        a = np.asarray(S[b][0], np.float64); c = np.asarray(S[b][1], np.float64)
        d = c - a
        L2 = max(float(d @ d), 1e-9)
        t = np.clip(((P - a) @ d) / L2, 0, 1)
        T[:, b] = t
        D[:, b] = np.linalg.norm(P - (a + d * t[:, None]), axis=1)
    # 左右肢体不互相拽、腿不抓腰以上、臂不抓胯以下 —— 都写进距离惩罚里
    side = np.sign(P[:, 0])
    for b in LEFT:
        D[side < 0, b] += 0.35 * H
    for b in RIGHT:
        D[side > 0, b] += 0.35 * H
    for b in (11, 12, 13, 14, 15, 16):
        D[P[:, 1] > B[0][1] + 0.10 * H, b] += 0.5 * H
    for b in (5, 6, 7, 8, 9, 10):
        D[P[:, 1] < B[0][1], b] += 0.5 * H
    return S, D, T


def refine_bones(P, B, H):
    """枢轴对齐：
    - 肩/髋(5,8,11,14)：枢轴必须落在"肢体与躯干相接的那一头"，取该段最靠根 20% 顶点的质心；
      放在肢体中段会让整条胳膊从胸口甩出去，肩部被撕开。
    - 肘/腕/膝/踝(其余)：吸附到那段肢体的真实中心线（中位投影）。"""
    S, D, T = bone_frames(P, B, H)
    main = D.argmin(1)
    B2 = B.copy()
    moved = 0
    ROOTJ = {5, 8, 11, 14}
    for b in list(range(5, 17)):
        m = main == b
        if m.sum() < 12:
            continue
        a = np.asarray(S[b][0], np.float64); c = np.asarray(S[b][1], np.float64)
        d = c - a
        L2 = max(float(d @ d), 1e-9)
        t = ((P[m] - a) @ d) / L2
        if b in ROOTJ:
            near = m.copy()
            near[m] = t < 0.20
            if near.sum() < 8:
                continue
            nP = P[near].mean(0)
        else:
            nP = a + d * min(max(float(np.median(t)), 0.30), 0.75)
        if np.linalg.norm(nP - B2[b]) > 0.004 * H:
            B2[b] = nP.astype(np.float32)
            moved += 1
    return B2, moved


def bone_dirs(B, H):
    """每根骨的朝向（枢轴指向子骨）。引擎要拿它建局部坐标系，让"弯肘"绕肘自己的轴转，
    而不是绕世界 x 轴折纸——后者会把前臂卷成扇子。"""
    S = segs_for(B, H)
    out = np.zeros((17, 3), np.float32)
    for b in range(17):
        a = np.asarray(S[b][0], np.float64); c = np.asarray(S[b][1], np.float64)
        d = c - a
        L = float(np.linalg.norm(d))
        out[b] = (d / L if L > 1e-9 else np.array([0, -1, 0])).astype(np.float32)
    return out


def limb_radius(P, S, D, H):
    """估每根骨所在那截肢体的粗细，用来定关节球大小和过渡带宽度。"""
    main = D.argmin(1)
    RAD = np.full(17, 0.035 * H, np.float32)
    for b in range(17):
        m = main == b
        if m.sum() < 6:
            continue
        r = D[m, b]
        RAD[b] = float(np.percentile(r, 55))
    RAD = np.clip(RAD, 0.018 * H, 0.075 * H)
    return RAD


def skin_weights(P, B, H):
    """分段刚体 + 关节窄带：一段骨头 100% 拽自己那段肉，只在关节两侧一条窄带里过渡。
    引擎那边的骨是层级累积的（子骨带着父骨的变换），所以这里用窄带不会把脚撕成尖楔；
    反过来，如果带太宽（半径衰减那种），前臂会被上臂一起抓，抬肘就成了纸片。"""
    S, D, T = bone_frames(P, B, H)
    RAD = limb_radius(P, S, D, H)
    main = D.argmin(1)
    n = len(P)
    W = np.zeros((n, 17), np.float32)
    for b in range(17):
        m = main == b
        if not m.any():
            continue
        a = np.asarray(S[b][0], np.float64); c = np.asarray(S[b][1], np.float64)
        L = float(np.linalg.norm(c - a)) + 1e-9
        band = np.clip(1.1 * RAD[b] / L, 0.16, 0.34)
        t = T[m, b]
        up = _smooth((t - (1.0 - band)) / max(band, 1e-6)) if CHILD[b] is not None else 0.0
        dn = _smooth((band - t) / max(band, 1e-6)) if PARENT[b] >= 0 else 0.0
        keep = np.clip(1.0 - up - dn, 0, 1)
        W[m, b] = keep
        if CHILD[b] is not None:
            W[m, CHILD[b]] += up
        if PARENT[b] >= 0:
            W[m, PARENT[b]] += dn
    # 手和脚：源模型这两处顶点极少，混权重只会被前臂/小腿扯成纸片 -> 整块钉给末端骨
    for leaf, rad in ((7, 0.062), (10, 0.062), (13, 0.050), (16, 0.050)):
        c = np.asarray(B[leaf], np.float64)
        m = np.linalg.norm(P - c, axis=1) < rad * H
        if m.any():
            W[m] = 0.0
            W[m, leaf] = 1.0
    dead = W.sum(1) < 1e-6
    if dead.any():
        W[dead, main[dead]] = 1.0
    W /= np.maximum(W.sum(1, keepdims=True), 1e-6)
    idx = np.argsort(-W, 1)[:, :4]
    w = np.take_along_axis(W, idx, 1)
    w /= np.maximum(w.sum(1, keepdims=True), 1e-6)
    return idx.astype(np.uint8), (w * 255).astype(np.uint8), RAD



def strip_shell(P, C, F, B, H, S, D, chains=((5, 6, 7), (8, 9, 10)), thr=0.011, lum=0.48, t0=0.50):
    """剔掉袖口以下那层"离手臂老远、又是白布料"的单层壳——它跟着臂骨转就成了垂在臂外的纸片。"""
    kill = np.zeros(len(P), bool)
    for chain in chains:
        pts = np.array([B[chain[0]], B[chain[1]], B[chain[2]]], np.float32)
        segl = [float(np.linalg.norm(pts[1] - pts[0])), float(np.linalg.norm(pts[2] - pts[1]))]
        best = np.full(len(P), 1e9); along = np.zeros(len(P))
        acc = 0.0
        for a in range(2):
            p0, p1 = pts[a], pts[a + 1]
            dv = p1 - p0; L = max(float(np.linalg.norm(dv)), 1e-6); u = dv / L
            t = np.clip(((P - p0) @ u) / L, 0.0, 1.0)
            d = np.linalg.norm(P - (p0[None, :] + u[None, :] * (t * L)[:, None]), axis=1)
            along = np.where(d < best, acc + t * L, along)
            best = np.minimum(best, d)
            acc += L
        lumv = C @ np.array([0.299, 0.587, 0.114], np.float32)
        m = (best > thr * H) & (best < 0.10 * H) & (along > t0 * segl[0]) & (lumv > lum)
        kill |= m
    n = int(kill.sum())
    if n == 0:
        return P, C, F
    keep = ~kill
    remap = -np.ones(len(P), np.int32); remap[keep] = np.arange(int(keep.sum()))
    F2 = F[np.all(keep[F], axis=1)]
    print('   剔除袖筒纸片 %d 顶点 / 剩 %d 面' % (n, len(F2)))
    return P[keep], C[keep], remap[F2]


def _arm_poly(P, chain, B, H):
    """臂轴折线（肩-肘-腕-腕外延），返回 along 起点累积与每点最近距离。"""
    pts = np.array([B[chain[0]], B[chain[1]], B[chain[2]]], np.float64)
    u = (pts[2] - pts[1]); u /= (np.linalg.norm(u) + 1e-9)
    pts = np.vstack([pts, pts[2] + u * 0.085 * H])
    best = np.full(len(P), 1e9); along = np.zeros(len(P)); acc = 0.0
    for a in range(3):
        p0, p1 = pts[a], pts[a + 1]
        dv = p1 - p0; L = max(float(np.linalg.norm(dv)), 1e-6); uu = dv / L
        t = np.clip(((P - p0) @ uu) / L, 0.0, 1.0)
        d = np.linalg.norm(P - (p0[None, :] + uu[None, :] * (t * L)[:, None]), axis=1)
        along = np.where(d < best, acc + t * L, along)
        best = np.minimum(best, d); acc += L
    return pts, best, along, np.linalg.norm(pts[1] - pts[0])


def strip_arm(P, C, F, B, H, chains=((5, 6, 7), (8, 9, 10)), t0=0.10, rad=0.062):
    """扔掉臂上那层单层布壳（含它的"手"），后面用实心臂顶上去——薄壳弯一次就是一叠纸。"""
    kill = np.zeros(len(P), bool)
    for chain in chains:
        pts, best, along, seg0 = _arm_poly(P, chain, B, H)
        kill |= (best < rad * H) & (along > t0 * seg0)
    n = int(kill.sum())
    if n == 0:
        return P, C, F
    keep = ~kill
    remap = -np.ones(len(P), np.int32); remap[keep] = np.arange(int(keep.sum()))
    F2 = F[np.all(keep[F], axis=1)]
    print('   剔臂壳 %d 顶点 -> 剩 %d 面' % (n, len(F2)))
    return P[keep], C[keep], remap[F2]


def add_arm_solid(P, C, B, H, nu=14, nv=22, chains=((5, 6, 7), (8, 9, 10))):
    """自造闭合手臂：肩-肘-腕-掌一条平滑管 + 两端封口，半径按"肩粗腕细"的曲线走。
    逐圈绑骨（上臂→5/8、前臂→6/9、掌→7/10），弯肘时是折管不是折纸。"""
    lum_w = np.array([0.299, 0.587, 0.114], np.float32)
    skin = C[(C @ lum_w) < 0.62]
    base_col = skin.mean(0) if len(skin) else np.array([0.62, 0.50, 0.46], np.float32)
    out = []
    for chain in chains:
        pts, _, _, seg0 = _arm_poly(P, chain, B, H)
        d0 = np.linalg.norm(pts[1] - pts[0]); d1 = np.linalg.norm(pts[2] - pts[1])
        d2 = np.linalg.norm(pts[3] - pts[2])
        cum = np.array([0.0, d0, d0 + d1, d0 + d1 + d2])
        total = cum[-1]
        # 半径曲线：肩 0.032H → 肘 0.023H → 腕 0.017H → 掌 0.021H
        knots = np.array([0.0, d0 * 0.55, d0, d0 + d1 * 0.5, d0 + d1, total])
        rads = np.array([0.033, 0.029, 0.024, 0.021, 0.019, 0.019]) * H
        verts, cols, faces, bones = [], [], [], []
        rows = []
        for k in range(nv):
            s = total * k / (nv - 1.0)
            i = 0
            while i < 2 and s > cum[i + 1]:
                i += 1
            f = (s - cum[i]) / max(cum[i + 1] - cum[i], 1e-9)
            c0 = pts[i] + (pts[i + 1] - pts[i]) * f
            dirv = (pts[i + 1] - pts[i]) / max(cum[i + 1] - cum[i], 1e-9)
            r = float(np.interp(s, knots, rads))
            up = np.array([0.0, 1.0, 0.0])
            if abs(float(dirv @ up)) > 0.94:
                up = np.array([0.0, 0.0, 1.0])
            e1 = np.cross(dirv, up); e1 /= (np.linalg.norm(e1) + 1e-9)
            e2 = np.cross(dirv, e1)
            palm = 1.0 if s < d0 + d1 else 1.55            # 掌部横向摊开成掌面
            flat = 1.0 if s < d0 + d1 else 0.62            # 掌部前后压扁，手指才有落脚的面
            bone = chain[0] if s <= d0 else (chain[1] if s <= d0 + d1 else chain[2])
            row = []
            for u in range(nu):
                a = 2 * np.pi * u / nu
                v = c0 + (e1 * np.cos(a) * palm + e2 * np.sin(a) * flat) * r
                row.append(len(verts)); verts.append(v); cols.append(base_col); bones.append(bone)
            rows.append(row)
        for k in range(nv - 1):
            a, b = rows[k], rows[k + 1]
            for u in range(nu):
                a0, a1 = a[u], a[(u + 1) % nu]
                b0, b1 = b[u], b[(u + 1) % nu]
                faces.append((a0, b1, b0)); faces.append((a0, a1, b1))
        # 手掌四指 + 拇指（全绑掌骨，纯造型，不参与变形）
        _d3 = (pts[3] - pts[2]); _d3 /= (np.linalg.norm(_d3) + 1e-9)
        _up = np.array([0.0, 1.0, 0.0])
        if abs(float(_d3 @ _up)) > 0.94:
            _up = np.array([0.0, 0.0, 1.0])
        _e1 = np.cross(_d3, _up); _e1 /= (np.linalg.norm(_e1) + 1e-9)
        _e2 = np.cross(_d3, _e1)
        _palm_c = pts[3] - _d3 * 0.008 * H
        def finger(origin, dirv, rads, nseg=3, nuF=6):
            dirv = dirv / (np.linalg.norm(dirv) + 1e-9)
            up2 = np.array([0.0, 1.0, 0.0])
            if abs(float(dirv @ up2)) > 0.94:
                up2 = np.array([0.0, 0.0, 1.0])
            f1 = np.cross(dirv, up2); f1 /= (np.linalg.norm(f1) + 1e-9)
            f2 = np.cross(dirv, f1)
            base = len(verts); prevF = None
            for k in range(nseg):
                cc0 = origin + dirv * (k * 0.0120 * H)
                rr = rads[k] * H
                rg = []
                for u in range(nuF):
                    a = 2 * np.pi * u / nuF
                    rg.append(len(verts))
                    verts.append(cc0 + (f1 * np.cos(a) + f2 * np.sin(a)) * rr)
                    cols.append(base_col); bones.append(chain[2])
                if prevF is not None:
                    for u in range(nuF):
                        a0, a1 = prevF[u], prevF[(u + 1) % nuF]
                        b0, b1 = rg[u], rg[(u + 1) % nuF]
                        faces.append((a0, b1, b0)); faces.append((a0, a1, b1))
                prevF = rg
            tip = len(verts); verts.append(origin + dirv * (nseg * 0.0120 * H)); cols.append(base_col); bones.append(chain[2])
            for u in range(nuF):
                faces.append((tip, prevF[(u + 1) % nuF], prevF[u]))
        finger(_palm_c + _e1 * (-0.022 * H) - _d3 * 0.004 * H,
               _d3 * 0.55 - _e1 * 0.82 + _e2 * 0.10, (0.0120, 0.0112, 0.0104, 0.0080), nseg=3)

        # 两端封口
        for row, cc in ((rows[0], pts[0]), (rows[-1], pts[-1])):
            cidx = len(verts); verts.append(cc); cols.append(base_col); bones.append(chain[0] if row is rows[0] else chain[2])
            for u in range(nu):
                faces.append((cidx, row[(u + 1) % nu], row[u]))
        out.append((np.array(verts, np.float32), np.array(cols, np.float32),
                    np.array(faces, np.int64), np.array(bones, np.int64)))
    return out

def add_sleeve(P, C, B, H, S, D, T, RAD, nu=12, chains=((5, 6, 7), (8, 9, 10))):
    """手臂在扫描件里是单层壳，体素减面后内外两层各成一张纸片（看着就是"两块板"）。
    沿臂骨轴补一段圆柱套管把它撑出体积：截面半径取该处手臂顶点到轴距的中位数，
    起点让开短袖袖口，末端一直包到手腕。套管顶点整颗绑给对应的骨，弯肘时不会脱开。"""
    main = D.argmin(1)
    out = []
    for chain in chains:
        m = np.isin(main, list(chain))
        if m.sum() < 60:
            continue
        pts = [np.asarray(B[chain[0]], np.float64), np.asarray(B[chain[1]], np.float64),
               np.asarray(B[chain[2]], np.float64)]
        d_end = pts[2] - pts[1]
        L = float(np.linalg.norm(d_end)) + 1e-9
        pts.append(pts[2] + d_end / L * (0.085 * H))
        seg = [float(np.linalg.norm(pts[i + 1] - pts[i])) for i in range(3)]
        cum = np.cumsum([0.0] + seg)
        Vc = P[m]
        s0 = 0.58 * seg[0]                      # 让开袖口（太靠上会从腋下罩住躯干）
        nv = 14
        verts, cols, faces, bones = [], [], [], []
        prev = None
        for k in range(nv):
            sv = s0 + (cum[3] - s0) * (k / (nv - 1.0))
            i = 0
            while i < 2 and sv > cum[i + 1]:
                i += 1
            f = (sv - cum[i]) / max(seg[i], 1e-9)
            c0 = pts[i] + (pts[i + 1] - pts[i]) * f
            dirv = (pts[i + 1] - pts[i]) / max(seg[i], 1e-9)
            rel = Vc - c0
            along = rel @ dirv
            perp = np.linalg.norm(rel - np.outer(along, dirv), axis=1)
            band = np.abs(along) < 0.03 * H
            r = float(np.percentile(perp[band], 35)) if band.sum() > 8 else float(np.percentile(perp[perp > 1e-4], 35))
            r = min(max(r, 0.015 * H), 0.026 * H)
            # 与 dir 正交的一组基
            up = np.array([0.0, 1.0, 0.0])
            if abs(float(dirv @ up)) > 0.94:
                up = np.array([0.0, 0.0, 1.0])
            e1 = np.cross(dirv, up); e1 /= np.linalg.norm(e1) + 1e-9
            e2 = np.cross(dirv, e1)
            ring = []
            for u in range(nu):
                a = 2 * np.pi * u / nu
                v = c0 + (e1 * np.cos(a) + e2 * np.sin(a)) * r
                verts.append(v)
                # 颜色：取该截面附近顶点均值，肉色不发白
                nb = np.linalg.norm(Vc - v, axis=1) < 0.09 * H
                cc = C[m][nb] if nb.sum() > 4 else C[m]
                lum = cc @ np.array([0.299, 0.587, 0.114], np.float32)
                cols.append(cc[int(np.argsort(lum)[len(lum) // 3])])   # 取偏暗那一档 = 皮肤，不是白袖子
                bone = chain[0] if i == 0 else chain[1]
                bones.append(bone)
            ring = list(range(len(verts) - nu, len(verts)))
            if prev is not None:
                for u in range(nu):
                    a0, a1 = prev[u], prev[(u + 1) % nu]
                    b0, b1 = ring[u], ring[(u + 1) % nu]
                    faces.append((a0, b0, b1))
                    faces.append((a0, b1, a1))
            prev = ring
        out.append((np.array(verts, np.float32), np.array(cols, np.float32),
                    np.array(faces, np.int64), np.array(bones, np.int64)))
    return out


def add_joints(P, C, B, H, RAD):
    """在肩/肘/髋/膝/腕/踝各塞一颗球，100% 绑给"子骨"。
    弯曲时球跟着前臂/小腿转，关节处就有体积、不会塌成纸片 —— PS2 时代游戏就是这么糊过去的。"""
    S, D, T = bone_frames(P, B, H)
    main = D.argmin(1)
    out = []
    for child in (6, 9, 12, 15, 7, 10, 13, 16):      # 只补肘膝腕踝；肩髋靠权重带，塞球会变成肉瘤
        par = PARENT[child]
        r = 0.55 * float(min(RAD[child], RAD[par])) if par >= 0 else 0.55 * float(RAD[child])
        if r < 0.010 * H:
            continue
        c = np.asarray(B[child], np.float32).copy()
        # 球心往父骨那头收一点，别从皮肤里鼓出来
        a = np.asarray(B[par], np.float32)
        dirv = c - a
        dl = float(np.linalg.norm(dirv)) + 1e-9
        if par >= 0:
            c = c - dirv / dl * 0.25 * r
        m = np.linalg.norm(P - c, axis=1) < 1.6 * r
        col = C[m].mean(0) if m.sum() > 6 else np.array([0.5, 0.47, 0.47], np.float32)
        v, f = _blob(float(c[0]), float(c[1]), float(c[2]), r, r, r, nu=16, nv=11)
        out.append((v, np.tile(col, (len(v), 1)).astype(np.float32), f, child))
    return out


# ------------------------------------------------------------------ 自带贴图：柱面 UV + 平面烘焙

def pin_far_leg(P, bi, bw, B, H, pairs=((11, 12), (12, 13), (14, 15), (15, 16)), far=0.075):
    """腿骨上却离腿轴老远的顶点，是短裤/裤脚的薄壳片，绑上去就会随腿甩成尖刺——钉回髋骨。"""
    n = 0
    mask_all = np.zeros(len(P), bool)
    for a_, b_ in pairs:
        p0 = np.asarray(B[a_], np.float64); p1 = np.asarray(B[b_], np.float64)
        dv = p1 - p0; L = max(float(np.linalg.norm(dv)), 1e-6); u = dv / L
        t = np.clip(((P - p0) @ u) / L, 0.0, 1.0)
        d = np.linalg.norm(P - (p0[None, :] + u[None, :] * (t * L)[:, None]), axis=1)
        m = (bi[:, 0] == a_) & (d > far * H)
        if m.any():
            bi[m, 0] = 0; bw[m, 0] = 255; bi[m, 1:] = 0; bw[m, 1:] = 0
            mask_all |= m
            n += int(m.sum())
    if n:
        print('   钉回髋骨 %d 顶点（腿上的薄壳片）' % n)
    return bi, bw, mask_all

def cyl_uv(P, bbox):
    """纯按位置算的柱面 UV：正前半球占左半张图，后半占右半张。
    不用法线判断朝向，保证同一位置在任何网格密度下都拿到同一 uv（否则减面后 uv 会跳）。"""
    x0, y0, z0, x1, y1, z1 = bbox
    cx = (x0 + x1) * 0.5
    cz = (z0 + z1) * 0.5
    ang = np.arctan2(P[:, 0] - cx, P[:, 2] - cz)          # 0 = 正前，±pi/2 = 侧面
    a = (ang + np.pi) / (2 * np.pi)                       # 0..1，0.25 正前 0.75 正后
    front = (a >= 0.25) & (a <= 0.75)
    tf = np.clip((a - 0.25) / 0.5, 0, 1)
    tb = (a + 0.25) % 1.0                                  # 0.75->0, 1.0/0->0.25, 0.25->0.5
    tb = np.clip(tb / 0.5, 0, 1)
    u = np.where(front, 0.015 + tf * 0.46, 0.525 + (1.0 - tb) * 0.46)
    ny = np.clip((P[:, 1] - y0) / max(y1 - y0, 1e-6), 0, 1)
    v = 0.012 + (1.0 - ny) * 0.976
    return np.stack([u, v], 1).astype(np.float32)


def fill_holes(P, C, F, maxloop=96):
    """体素减面会把退化面的位置留成一个个洞（洞里能看见背景，就是那些"裂纹"）。
    这里把只被一个面用到的开口边串成环，每个环补一顶由环均位置/颜色生成的伞面。"""
    n = len(P)
    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    k = np.sort(e, 1)
    key = k[:, 0].astype(np.int64) * n + k[:, 1]
    uk, inv, cnt = np.unique(key, return_inverse=True, return_counts=True)
    bmask = cnt[inv.ravel()] == 1
    be = e[bmask]
    if not len(be):
        return P, C, F, 0
    nxt = {}
    for a, b in be:
        nxt[int(b)] = int(a)          # 洞的走向和面的绕序相反
    seen = set(); loops = []
    for start in list(nxt.keys()):
        if start in seen:
            continue
        loop = []; cur = start
        while cur not in seen and cur in nxt:
            seen.add(cur); loop.append(cur); cur = nxt[cur]
        if len(loop) >= 3:
            loops.append(loop)
    addP, addC, addF = [], [], []
    for loop in loops:
        if len(loop) > maxloop:
            continue
        idx = np.array(loop)
        ci = n + len(addP)
        addP.append(P[idx].mean(0)); addC.append(C[idx].mean(0))
        for i in range(len(loop)):
            addF.append([ci, loop[i], loop[(i + 1) % len(loop)]])
    if not addF:
        return P, C, F, 0
    addP = np.array(addP, np.float32); addC = np.array(addC, np.float32); addF = np.array(addF, np.int64)
    P2 = np.vstack([P, addP]); F2 = np.vstack([F, addF])
    vn = np.zeros_like(P)
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    for j in range(3):
        np.add.at(vn, F[:, j], fn)
    cn = np.cross(P2[addF[:, 1]] - P2[addF[:, 0]], P2[addF[:, 2]] - P2[addF[:, 0]])
    refv = vn[addF[:, 1]] + vn[addF[:, 2]]      # 只看环上两个真实顶点，伞心没有法线
    flip = (cn * refv).sum(1) < 0
    addF[flip] = addF[flip][:, [0, 2, 1]]
    return P2, np.vstack([C, addC]), np.vstack([F, addF]), len(addF)


def _fill_holes(img, cnt, rounds=7):
    """把烘焙出来的空洞按邻域均值扩边填掉，避免采样到黑边。"""
    for _ in range(rounds):
        hole = cnt < 1e-6
        if not hole.any():
            break
        acc = np.zeros_like(img); w = np.zeros_like(cnt)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sa = np.roll(np.roll(img, dx, 0), dy, 1)
            sc = np.roll(np.roll(cnt, dx, 0), dy, 1)
            ok = sc > 1e-6
            acc += np.where(ok[..., None], sa, 0)
            w += ok
        fill = hole & (w > 0)
        img = np.where(fill[..., None], acc / np.maximum(w, 1)[..., None], img)
        cnt = np.where(fill, 1.0, cnt)
    return img


def bake_detail(Vs, Cs, lab, bbox, size=512, patch=0.5, lo=0.42, hi=1.55, tint=None):
    """把扫描件自带的明暗（褶皱、发丝、鞋面脏污）烘成一张「明度系数」贴图：
    均值 0.5，shader 里 tex*2 就回到 1.0，乘上顶点色（调色板）后细节全在。"""
    L = Cs @ np.array([0.299, 0.587, 0.114], np.float32)
    keep = (L > 0.0015)
    nlab = int(lab.max()) + 1 if tint is None else 0
    if tint is None:
        num = np.bincount(lab, weights=L, minlength=nlab)
        den = np.bincount(lab, minlength=nlab).astype(np.float32)
        mean = num / np.maximum(den, 1)
        ref = mean[lab]
        ref[ref < 0.01] = 0.35
    else:
        ref = np.full(len(L), tint, np.float32)
    f = L / ref
    f[~keep] = 1.0
    f = np.clip(f, lo, hi)
    uv = cyl_uv(Vs, bbox)
    gy = np.clip((uv[:, 1] * (size - 1)).astype(np.int32), 0, size - 1)
    gx = np.clip((uv[:, 0] * (size - 1)).astype(np.int32), 0, size - 1)
    idx = (gy * size + gx).ravel()
    val = (0.5 * f).astype(np.float32)
    tot = np.bincount(idx, weights=val, minlength=size * size)
    cnt = np.bincount(idx, minlength=size * size).astype(np.float32)
    img = (tot / np.maximum(cnt, 1)).reshape(size, size, 1)
    img = np.repeat(img, 3, 2)
    cnt = cnt.reshape(size, size)
    img = _fill_holes(img, cnt, 8)
    img[cnt < 1e-6] = 0.5
    from PIL import ImageFilter
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8), 'RGB')
    im = im.filter(ImageFilter.BoxBlur(1))
    return uv, im


def overlay_face(arr, size, style='kid'):
    """把五官直接画进烘焙贴图：顶点色只管肤色，脸靠贴图。
    cyl_uv 的口径：正前方 u≈0.245，v = 0.012+(1-ny)*0.976（头顶 v 小、脚 v 大）。
    眼在头前方约 ±42°，映射到 u 上是 ±0.105 —— 早先按 0.043 画，五官全糊在鬓角上。"""
    h, w = arr.shape[0], arr.shape[1]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = xx / (w - 1.0)
    v = yy / (h - 1.0)
    ucen = 0.245
    def ellipse(uc, vc, ru, rv, k):
        du = (u - uc) / max(ru, 1e-5)
        dv = (v - vc) / max(rv, 1e-5)
        d = np.sqrt(du * du + dv * dv)
        m = np.clip(1.0 - d, 0, 1) ** 0.45
        arr[:] = arr * (1.0 - m * (1.0 - k))[..., None]
    if style == 'kid':
        veye, vbrw, vmouth = 0.097, 0.089, 0.142
    else:
        veye, vbrw, vmouth = 0.079, 0.070, 0.124
    if style == 'kid':
        for sgn in (-1, 1):
            ellipse(ucen + sgn * 0.105, veye, 0.048, 0.0082, 0.10)
            ellipse(ucen + sgn * 0.100, veye - 0.001, 0.022, 0.0046, 0.03)
            ellipse(ucen + sgn * 0.108, vbrw, 0.048, 0.0028, 0.22)
        ellipse(ucen, vmouth, 0.032, 0.0032, 0.20)
        ellipse(ucen, vmouth - 0.020, 0.056, 0.016, 0.90)
        ellipse(ucen - 0.028, veye + 0.006, 0.020, 0.020, 0.84)
        ellipse(ucen + 0.028, veye + 0.006, 0.020, 0.020, 0.84)
    else:
        for sgn in (-1, 1):
            ellipse(ucen + sgn * 0.105, veye, 0.056, 0.0125, 0.02)
            ellipse(ucen + sgn * 0.100, veye - 0.001, 0.014, 0.0050, 0.95)
            ellipse(ucen + sgn * 0.108, vbrw, 0.050, 0.0028, 0.22)
        ellipse(ucen, vmouth, 0.048, 0.0040, 0.10)
        ellipse(ucen, vmouth - 0.008, 0.034, 0.0028, 0.08)
    return arr


def dump_tex(glb, out, size=512):
    """把模型自带的 baseColor 贴图压成一张 webp：顶点色只当色调，细节全靠它。"""
    js, bin_ = load_glb(glb)
    for pr in js['meshes'][0]['primitives']:
        mat = js['materials'][pr.get('material', 0)] if 'materials' in js else {}
        ti = ((mat.get('pbrMetallicRoughness') or {}).get('baseColorTexture') or {}).get('index')
        if ti is None:
            continue
        src = js['textures'][ti].get('source')
        if src is None:
            continue
        bv = js['bufferViews'][js['images'][src]['bufferView']]
        o = bv.get('byteOffset', 0)
        im = Image.open(io.BytesIO(bin_[o:o + bv['byteLength']])).convert('RGB')
        im = im.resize((size, size), Image.LANCZOS)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        im.save(out, 'WEBP', quality=88, method=6)
        print('   贴图 %s (%dx%d -> %d) %d KB' % (out, im.width, im.height, size, os.path.getsize(out) // 1024))
        return os.path.basename(out)
    return None


def emit(path, P, N, C, F, mode, meta, UV=None, SK=None, BONES=None, TEX='', BDIR=None):
    pos = np.ascontiguousarray(P.astype(np.float32)).tobytes()
    nrm = np.ascontiguousarray(N.astype(np.float32)).tobytes()
    col = np.ascontiguousarray((np.clip(C, 0, 1) * 255).astype(np.uint8)).tobytes()
    idx = np.ascontiguousarray(F.astype(np.uint32)).tobytes()
    b64 = lambda x: base64.b64encode(x).decode('ascii')
    extra = ''
    if UV is not None:
        extra += "uv:'%s'," % b64(np.ascontiguousarray(UV.astype(np.float32)).tobytes())
    if SK is not None:
        extra += "sk:'%s'," % b64(np.ascontiguousarray(SK).tobytes())
    if BONES is not None:
        extra += "bones:%s," % json.dumps(np.round(BONES, 5).tolist())
    if BDIR is not None:
        extra += "bdir:%s," % json.dumps(np.round(BDIR, 4).tolist())
    if TEX:
        extra += "tex:'%s'," % TEX
    if 'ANIM' in globals() and ANIM:
        extra += "anim:%s," % json.dumps(ANIM, separators=(',', ':'))
    if 'ARMS_BAKED' in globals() and ARMS_BAKED:
        extra += "arms:1,"   # 手臂已在几何里烘焙成下垂，引擎别再叠加内收
    js = ("/* 由 escape/tools/glb2char.py 生成，勿手改。%s */\n"
          "window.GLBMESH = window.GLBMESH || {};\n"
          "window.GLBMESH['%s']={id:'%s',verts:%d,tris:%d,"
          "pos:'%s',nrm:'%s',col:'%s',idx:'%s',%s};\n") % (
        meta, mode, mode, len(P), len(F), b64(pos), b64(nrm), b64(col), b64(idx), extra)
    open(path, 'w').write(js)
    return len(js)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('glb')
    ap.add_argument('--tris', type=int, default=6000)
    ap.add_argument('--mode', default='student')
    ap.add_argument('--out', required=True)
    ap.add_argument('--clusters', type=int, default=6)
    ap.add_argument('--map', default='')      # "0:black,1:crimson,..."
    ap.add_argument('--clean', type=float, default=0.55)
    ap.add_argument('--dim', type=float, default=1.0)
    ap.add_argument('--skirt', action='store_true')
    ap.add_argument('--longhair', action='store_true')
    ap.add_argument('--haircap', action='store_true')
    ap.add_argument('--eyehollow', action='store_true')
    ap.add_argument('--headshape', action='store_true')
    ap.add_argument('--props', action='store_true')
    ap.add_argument('--face', action='store_true')
    ap.add_argument('--kidface', action='store_true')
    ap.add_argument('--face-skin', action='store_true')
    ap.add_argument('--face-hh', type=float, default=0.225)
    ap.add_argument('--face-shift', type=float, default=0.0)
    ap.add_argument('--face-only-eyes', action='store_true')
    ap.add_argument('--report', action='store_true')
    ap.add_argument('--meta', default='')
    ap.add_argument('--tex', default='')
    ap.add_argument('--tex-size', type=int, default=512)
    ap.add_argument('--no-skin', action='store_true')
    ap.add_argument('--no-joint', action='store_true')
    ap.add_argument('--strip-shell', action='store_true')
    ap.add_argument('--arm-solid', action='store_true')
    ap.add_argument('--no-sleeve', action='store_true')
    args = ap.parse_args()

    js, bin_ = load_glb(args.glb)
    V, UV, C, F = gather(js, bin_)
    C0 = C.copy()
    lab = None
    print('源: verts %d  tris %d  bbox %s' % (len(V), len(F), np.round(V.max(0) - V.min(0), 3)))

    if args.headshape:
        V = headshape(V)
    if args.clusters:
        sub = C[np.random.default_rng(1).choice(len(C), min(30000, len(C)), replace=False)]
        lab_all, cent = kmeans(sub, args.clusters)
        h, s, v = hsv(C)
        d = ((C[:, None, :] - cent[None, :, :]) ** 2).sum(2)
        lab = d.argmin(1)
        if args.report:
            print('   id  占比    meanRGB          hsv(deg,s,v)   平均y')
            for j in range(args.clusters):
                m = lab == j
                if not m.any():
                    continue
                print('   %d  %5.1f%%  (%4.2f %4.2f %4.2f)  (%5.1f %4.2f %4.2f)  %5.2f' % (
                    j, 100 * m.mean(), *C[m].mean(0), h[m].mean(), s[m].mean(), v[m].mean(), V[m, 1].mean()))
        spec = {}
        if args.map:
            for part in args.map.split(','):
                k, name = part.split(':')
                spec[int(k)] = name.strip()
        if spec:
            C = apply_map(C, lab, spec, args.clean)

    if args.dim != 1.0:
        C = np.clip(C * args.dim, 0, 1)

    # 自适应格距逼近目标面数
    lo, hi, best = 0.002, 0.10, None
    for _ in range(13):
        mid = (lo + hi) / 2
        H0 = float(V[:, 1].max())
        P, Cc, F2, UVc = decimate(V, C, F, mid, UV, H0)
        if len(F2) > args.tris:
            lo = mid
        else:
            hi = mid
            best = (P, Cc, F2, UVc)
    P, Cc, F2, UVc = best
    _BFA = None
    if getattr(args, 'arm_solid', False):
        _BA, _HA, _Y0A = make_bones(P)          # 剔之前先量骨架：剔完臂顶点就没了，量出来是零点
        for _ch in ((5, 6, 7), (8, 9, 10)):
            _Lb = float(np.linalg.norm(_BA[_ch[1]] - _BA[_ch[0]])) + float(np.linalg.norm(_BA[_ch[2]] - _BA[_ch[1]]))
            print('   臂骨长 %.3fH  链%s' % (_Lb / _HA, _ch))
        _BFA = (_BA, _HA, _Y0A)
        P, Cc, F2 = strip_arm(P, Cc, F2, _BA, _HA)
    P, Cc, F2, ncap = fill_holes(P, Cc, F2)
    if getattr(args, 'strip_shell', False):        # 实验：会把袖子连同手一起削掉，默认关
        _BS, _HS, _ = make_bones(P)
        _SS, _DS, _TS = bone_frames(P, _BS, _HS)
        P, Cc, F2 = strip_shell(P, Cc, F2, _BS, _HS, _SS, _DS)
    if ncap:
        print('   补洞 %d 面（减面留下的裂纹）' % ncap)

    if args.tex:
        # 网格自带的扫描图集有几百个碎岛，减面后每个顶点落进不同岛，贴图会被撕成彩虹补丁。
        # 所以丢掉原 UV，改成按位置算的柱面 UV，贴图另外现场烘焙。
        UVc = cyl_uv(P, tuple(np.r_[V.min(0), V.max(0)]))

    if args.face_skin:
        _top = float(P[:, 1].max())
        _band = P[:, 1] > _top - 0.30
        _v = Cc @ np.array([0.299, 0.587, 0.114], np.float32)
        pale = np.array([0.55, 0.52, 0.56], np.float32)
        ink = np.array([0.055, 0.050, 0.062], np.float32)
        Cc[_band & (_v > 0.20)] = pale      # 扫描件上的腮红、口红、高光全归成苍白皮
        Cc[_band & (_v <= 0.20)] = ink      # 剩下的都是头发
        print('   脸部去妆：%d 顶点' % int(_band.sum()))

    if args.eyehollow:
        # 先量头：下巴到头顶 0.24 左右，眼睛在 0.55 高度、嘴在 0.22
        _top = float(P[:, 1].max())
        _chin = _top - 0.245
        _hh = _top - _chin
        _zf = P[:, 2] > 0.055
        _ey = _chin + 0.55 * _hh
        _my = _chin + 0.22 * _hh
        band = (np.abs(P[:, 1] - _ey) < _hh * 0.10) & (np.abs(P[:, 0]) > 0.018) & (np.abs(P[:, 0]) < 0.070) & _zf
        Cc[band] = np.array([0.026, 0.018, 0.020], np.float32)
        pup = band & (np.abs(P[:, 0]) > 0.038) & (np.abs(P[:, 0]) < 0.056) & (np.abs(P[:, 1] - _ey) < _hh * 0.055)
        Cc[pup] = np.array([0.42, 0.03, 0.04], np.float32)
        mouth = (np.abs(P[:, 1] - _my) < _hh * 0.05) & (np.abs(P[:, 0]) < 0.032) & _zf
        Cc[mouth] = np.array([0.14, 0.030, 0.040], np.float32)
        print('   眼窝 %d 红瞳 %d 嘴 %d（下巴 %.2f 眼 %.2f 嘴 %.2f）' % (
            int(band.sum()), int(pup.sum()), int(mouth.sum()), _chin, _ey, _my))

    if args.face:
        _top = float(P[:, 1].max())
        # 自动找下巴：颈部是「头顶往下 0.20~0.40」区间里横向最窄的位置
        ys = np.arange(_top - 0.40, _top - 0.18, 0.004)
        prof = np.array([np.abs(P[np.abs(P[:, 1] - y) < 0.008, 0]).max() if (np.abs(P[:, 1] - y) < 0.008).any() else 9 for y in ys])
        k = np.ones(5) / 5; prof = np.convolve(prof, k, 'same')
        _chin = float(ys[int(prof.argmin())])
        _hh = _top - _chin + float(args.face_shift)
        _hx = float(np.abs(P[(P[:, 1] > _chin + 0.45 * _hh) & (P[:, 1] < _chin + 0.75 * _hh), 0]).max()) + 1e-6
        _zf = P[:, 2] > (P[:, 2].max() * 0.25)
        # 眉毛
        _by = _chin + 0.63 * _hh
        brow = (np.abs(P[:, 1] - _by) < _hh * 0.030) & (np.abs(P[:, 0]) > _hx * 0.22) & (np.abs(P[:, 0]) < _hx * 0.50) & _zf
        if not args.face_only_eyes:
            Cc[brow] = np.array([0.10, 0.075, 0.065], np.float32)
        else:
            brow[:] = False
        # 眼白 + 深色瞳孔
        _ey = _chin + 0.54 * _hh
        eye = (np.abs(P[:, 1] - _ey) < _hh * 0.070) & (np.abs(P[:, 0]) > _hx * 0.18) & (np.abs(P[:, 0]) < _hx * 0.62) & _zf
        Cc[eye] = np.array([0.26, 0.235, 0.235], np.float32)
        pup = (np.abs(P[:, 1] - _ey) < _hh * 0.048) & (np.abs(P[:, 0]) > _hx * 0.30) & (np.abs(P[:, 0]) < _hx * 0.50) & _zf
        Cc[pup] = np.array([0.028, 0.022, 0.028], np.float32)
        # 眼窝阴影上缘（疲惫感）
        _sy = _chin + 0.66 * _hh
        sh = (np.abs(P[:, 1] - _sy) < _hh * 0.030) & (np.abs(P[:, 0]) > _hx * 0.16) & (np.abs(P[:, 0]) < _hx * 0.58) & _zf
        Cc[sh] *= 0.80
        # 鼻影
        _ny = _chin + 0.40 * _hh
        nose = (np.abs(P[:, 1] - _ny) < _hh * 0.060) & (np.abs(P[:, 0]) < _hx * 0.10) & _zf
        Cc[nose] *= 0.86
        # 嘴
        _my = _chin + 0.24 * _hh
        mouth = (np.abs(P[:, 1] - _my) < _hh * 0.030) & (np.abs(P[:, 0]) < _hx * 0.30) & _zf
        Cc[mouth] = np.array([0.30, 0.16, 0.15], np.float32)
        print('   脸: 眉 %d 眼 %d 瞳 %d 嘴 %d（下巴 %.2f 眼 %.2f 嘴 %.2f 头半宽 %.3f）' % (
            int(brow.sum()), int(eye.sum()), int(pup.sum()), int(mouth.sum()), _chin, _ey, _my, _hx))

    marks = {}
    patches = []          # 附件（五官/道具/头发）的 uv 统一钉到贴图角落那块灰
    if args.kidface:
        _bb = (V[:, 0].min(), V[:, 1].min(), V[:, 2].min(), V[:, 0].max(), V[:, 1].max(), V[:, 2].max())
        for kv, kc, kf in add_kidface(P):
            off = len(P)
            P = np.vstack([P, kv]); Cc = np.vstack([Cc, kc]); F2 = np.vstack([F2, np.array(kf) + off])
            UVc = np.vstack([UVc, cyl_uv(np.asarray(kv, np.float32), _bb)])   # 跟着脸的柱面 uv 走，别采样到贴图边角的白块
            patches.append((len(P) - len(kv), len(P)))

    if args.props:
        pv, pc, pf = add_props(P)
        off = len(P)
        P = np.vstack([P, pv]); Cc = np.vstack([Cc, pc]); F2 = np.vstack([F2, pf + off])
        UVc = np.vstack([UVc, np.zeros((len(pv), 2), np.float32)])
        patches.append((len(P) - len(pv), len(P)))
    if args.skirt or args.longhair or args.haircap:
        parts = [(P, Cc, F2)]
        if args.skirt:
            sv, sc_, sf = add_skirt(V[:, 1].max())
            parts.append((sv, sc_, sf + len(P)))
            marks['skirt'] = (len(P), len(P) + len(sv))
            P = np.vstack([P, sv]); Cc = np.vstack([Cc, sc_]); F2 = np.vstack([F2, sf + len(P) - len(sv)])
            UVc = np.vstack([UVc, np.zeros((len(sv), 2), np.float32)])
        if args.haircap:
            _top = V[:, 1].max()
            _m = (V[:, 1] > _top - 0.18) & (V[:, 1] < _top - 0.03)
            _r = float(np.abs(V[_m, 0]).max()) * 1.03
            cv, cc_, cf = add_haircap(_top, _r)
            off = len(P)
            marks['hair'] = (off, off + len(cv))
            P = np.vstack([P, cv]); Cc = np.vstack([Cc, cc_]); F2 = np.vstack([F2, cf + off])
            UVc = np.vstack([UVc, np.zeros((len(cv), 2), np.float32)])
            patches.append((len(P) - len(cv), len(P)))
        if args.longhair:
            hv, hc, hf = add_longhair(V[:, 1].max() * 0.955)
            off = len(P)
            if 'hair' in marks:
                marks['hair'] = (marks['hair'][0], off + len(hv))
            else:
                marks['hair'] = (off, off + len(hv))
            P = np.vstack([P, hv]); Cc = np.vstack([Cc, hc]); F2 = np.vstack([F2, hf + off])
            UVc = np.vstack([UVc, np.zeros((len(hv), 2), np.float32)])
            patches.append((len(P) - len(hv), len(P)))

    # 手臂补套管：单层壳补出体积
    sleeve_ranges = []
    if getattr(args, 'arm_solid', False):
        _BA2, _HA2, _ = _BFA if _BFA is not None else make_bones(P)
        _bbA = tuple(np.r_[V.min(0), V.max(0)])
        for sv_, sc_, sf_, sb_ in add_arm_solid(P, Cc, _BA2, _HA2):
            off = len(P)
            P = np.vstack([P, sv_]); Cc = np.vstack([Cc, sc_])
            F2 = np.vstack([F2, sf_ + off])
            UVc = np.vstack([UVc, cyl_uv(np.asarray(sv_, np.float32), _bbA)])
            sleeve_ranges.append((off, off + len(sv_), sb_))
        print('   实心臂 %d 段 %d 顶点' % (len(sleeve_ranges), sum(len(b) for _, _, b in sleeve_ranges)))
    elif not args.no_skin and not args.no_sleeve:
        _B0, _H0, _ = make_bones(P)
        _S0, _D0, _T0 = bone_frames(P, _B0, _H0)
        _R0 = limb_radius(P, _S0, _D0, _H0)
        _bb0 = (V[:, 0].min(), V[:, 1].min(), V[:, 2].min(), V[:, 0].max(), V[:, 1].max(), V[:, 2].max())
        for sv_, sc_, sf_, sb_ in add_sleeve(P, Cc, _B0, _H0, _S0, _D0, _T0, _R0):
            off = len(P)
            P = np.vstack([P, sv_]); Cc = np.vstack([Cc, sc_])
            F2 = np.vstack([F2, sf_ + off])
            UVc = np.vstack([UVc, cyl_uv(np.asarray(sv_, np.float32), _bb0)])
            sleeve_ranges.append((off, off + len(sv_), sb_))
        print('   手臂套管 %d 段 %d 顶点' % (len(sleeve_ranges), sum(len(b) for _, _, b in sleeve_ranges)))

    # 关节球：肩/肘/腕/髋/膝/踝各一颗，绑给子骨，弯曲时撑住关节体积
    joint_ranges = []
    if not args.no_skin and not args.no_joint:
        _B, _H, _ = make_bones(P)
        _S, _D, _T = bone_frames(P, _B, _H)
        _RAD = limb_radius(P, _S, _D, _H)
        for jv, jc, jf, jchild in add_joints(P, Cc, _B, _H, _RAD):
            off = len(P)
            P = np.vstack([P, jv]); Cc = np.vstack([Cc, jc])
            F2 = np.vstack([F2, np.array(jf, np.int64) + off])
            UVc = np.vstack([UVc, np.zeros((len(jv), 2), np.float32)])
            joint_ranges.append((off, off + len(jv), jchild))
        print('   关节球 %d 颗' % len(joint_ranges))

    # 面法线重算顶点法线
    fn = np.cross(P[F2[:, 1]] - P[F2[:, 0]], P[F2[:, 2]] - P[F2[:, 0]])
    fn /= (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-9)
    N = np.zeros_like(P)
    for k in range(3):
        np.add.at(N, F2[:, k], fn)
    N /= (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)

    # 附件（裙子/头发/道具）不挂在骨上跟着腿抖：归到固定的骨头
    SK = None; BONES = None; BDIR = None
    if UVc is None:
        UVc = np.zeros((len(P), 2), np.float32)
    if len(UVc) != len(P):
        UVc = np.vstack([UVc, np.zeros((len(P) - len(UVc), 2), np.float32)])
    UVc += 0.0
    if not args.no_skin:
        B, BH, by0 = _BFA if _BFA is not None else make_bones(P)
        B, nmoved = refine_bones(P, B, BH)
        if nmoved:
            print('   枢轴吸附 %d 根（挪到肢体中轴）' % nmoved)
        BDIR = bone_dirs(B, BH)
        bi, bw, RAD = skin_weights(P, B, BH)
        bi, bw, _mf = pin_far_leg(P, bi, bw, B, BH)
        if _mf.any():                        # 这些薄片本来是白的，染成裤子色就"隐身"了
            Cc[_mf] = np.array([0.075, 0.085, 0.130], np.float32)
        for a, b, child in joint_ranges:       # 关节球整颗钉在子骨上，不参与混合
            bi[a:b, 0] = child; bw[a:b, 0] = 255
            bi[a:b, 1:] = 0; bw[a:b, 1:] = 0
        for a0, b0, sb in sleeve_ranges:       # 套管逐顶点绑到臂骨（肩段/肘段）
            bi[a0:b0, 0] = sb; bw[a0:b0, 0] = 255
            bi[a0:b0, 1:] = 0; bw[a0:b0, 1:] = 0
        for tag, bone in (('skirt', 0), ('hair', 4)):
            if tag in marks:
                a, b = marks[tag]
                bi[a:b, 0] = bone; bw[a:b, 0] = 255
                bi[a:b, 1:] = 0; bw[a:b, 1:] = 0
        SK = np.hstack([bi, bw]).astype(np.uint8)
        BONES = B
        print('   骨架 17 根，权重覆盖 %d 顶点%s' % (len(P), ('，附件归骨 ' + ','.join(marks)) if marks else ''))
    # 附件与没有贴图的顶点：UV 钉在贴图角落的灰块上（乘 2 之后正好回到中性）
    tex = ''
    if args.tex:
        
        UVc = cyl_uv(P, tuple(np.r_[V.min(0), V.max(0)]))   # 裙摆等贴到身上的附件也走柱面，能蹭到布料褶皱
        for a, b in patches:
            UVc[a:b] = np.array([0.0058, 0.0058], np.float32)
        use_lab = lab if (lab is not None and spec) else None
        _, im = bake_detail(V, C0, use_lab if use_lab is not None else np.zeros(len(C0), np.int64),
                            tuple(np.r_[V.min(0), V.max(0)]), args.tex_size)
        arr = np.asarray(im, np.float32) / 255.0
        arr[0:3, 0:3] = 0.5                       # 角落留一块中性灰给附件用
        arr = overlay_face(arr, args.tex_size, 'ghost' if args.mode == 'ghost' else 'kid')
        im = Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8), 'RGB')
        os.makedirs(os.path.dirname(args.tex), exist_ok=True)
        im.save(args.tex, 'WEBP', quality=90, method=6)
        print('   贴图 %s (%dx%d) %d KB' % (args.tex, im.width, im.height, os.path.getsize(args.tex) // 1024))
        tex = os.path.basename(args.tex)
        patch = np.array([0.0058, 0.0058], np.float32)
        zero = (np.abs(UVc).sum(1) < 1e-6)
        UVc[zero] = patch
    size = emit(args.out, P, N, Cc, F2, args.mode, args.meta or args.mode, UVc, SK, BONES, tex, BDIR)
    print('%s: verts %d  tris %d  js %d KB' % (args.out, len(P), len(F2), size // 1024))


if __name__ == '__main__':
    main()
