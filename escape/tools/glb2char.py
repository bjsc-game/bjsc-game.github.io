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
import argparse, base64, io, json, math, struct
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
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    dt = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: '<u1', 5120: '<i1'}[a['componentType']]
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
def decimate(V, C, F, cell):
    key = np.floor(V / cell).astype(np.int64)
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
    F2 = inv[F]
    ok = (F2[:, 0] != F2[:, 1]) & (F2[:, 1] != F2[:, 2]) & (F2[:, 0] != F2[:, 2])
    F2 = F2[ok]
    srt = np.sort(F2, 1)
    _, keep = np.unique(srt, axis=0, return_index=True)
    return P, Cc, F2[np.sort(keep)]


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
    """按颅骨比例给小孩贴五官：眼在 0.50 头高处，用椭球几何，避免顶点色糊成片。"""
    top = float(P[:, 1].max())
    head = P[P[:, 1] > top - 0.36]
    neck_band = np.arange(top - 0.30, top - 0.10, 0.006)
    nw = [(np.abs(head[np.abs(head[:, 1] - y) < 0.012, 0]).max(), y) for y in neck_band
          if (np.abs(head[:, 1] - y) < 0.012).any()]
    chin = min(nw)[1]
    hh = top - chin
    zf = lambda y: float(np.max(head[np.abs(head[:, 1] - y) < 0.015, 2]))
    ey = chin + 0.48 * hh
    mzy = chin + 0.20 * hh
    parts = []
    for sx_ in (-1, 1):
        v, f = _blob(sx_ * 0.046, ey, zf(ey) - 0.006, 0.017, 0.011, 0.009, tilt=0.12 * sx_)
        parts.append((v, np.tile(np.array([0.055, 0.045, 0.050], np.float32), (len(v), 1)), f))
        v, f = _blob(sx_ * 0.049, ey + 0.022, zf(ey + 0.022) - 0.004, 0.020, 0.006, 0.005, tilt=0.10 * sx_)
        parts.append((v, np.tile(np.array([0.048, 0.034, 0.030], np.float32), (len(v), 1)), f))
    mz = float(np.max(head[(np.abs(head[:, 1] - mzy) < 0.012) & (np.abs(head[:, 0]) < 0.035), 2]))
    v, f = _blob(0, mzy, mz - 0.002, 0.024, 0.0045, 0.004)
    parts.append((v, np.tile(np.array([0.15, 0.065, 0.065], np.float32), (len(v), 1)), f))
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
def emit(path, P, N, C, F, mode, meta):
    pos = np.ascontiguousarray(P.astype(np.float32)).tobytes()
    nrm = np.ascontiguousarray(N.astype(np.float32)).tobytes()
    col = np.ascontiguousarray((np.clip(C, 0, 1) * 255).astype(np.uint8)).tobytes()
    idx = np.ascontiguousarray(F.astype(np.uint32)).tobytes()
    b64 = lambda x: base64.b64encode(x).decode('ascii')
    js = ("/* 由 escape/tools/glb2char.py 生成，勿手改。%s */\n"
          "window.GLBMESH = window.GLBMESH || {};\n"
          "window.GLBMESH['%s']={id:'%s',verts:%d,tris:%d,"
          "pos:'%s',nrm:'%s',col:'%s',idx:'%s'};\n") % (
        meta, mode, mode, len(P), len(F), b64(pos), b64(nrm), b64(col), b64(idx))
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
    ap.add_argument('--face-hh', type=float, default=0.225)
    ap.add_argument('--face-shift', type=float, default=0.0)
    ap.add_argument('--face-only-eyes', action='store_true')
    ap.add_argument('--report', action='store_true')
    ap.add_argument('--meta', default='')
    args = ap.parse_args()

    js, bin_ = load_glb(args.glb)
    V, UV, C, F = gather(js, bin_)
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
        P, Cc, F2 = decimate(V, C, F, mid)
        if len(F2) > args.tris:
            lo = mid
        else:
            hi = mid
            best = (P, Cc, F2)
    P, Cc, F2 = best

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

    if args.kidface:
        for kv, kc, kf in add_kidface(P):
            off = len(P)
            P = np.vstack([P, kv]); Cc = np.vstack([Cc, kc]); F2 = np.vstack([F2, np.array(kf) + off])

    if args.props:
        pv, pc, pf = add_props(P)
        off = len(P)
        P = np.vstack([P, pv]); Cc = np.vstack([Cc, pc]); F2 = np.vstack([F2, pf + off])
    if args.skirt or args.longhair or args.haircap:
        parts = [(P, Cc, F2)]
        if args.skirt:
            sv, sc_, sf = add_skirt(V[:, 1].max())
            parts.append((sv, sc_, sf + len(P)))
            P = np.vstack([P, sv]); Cc = np.vstack([Cc, sc_]); F2 = np.vstack([F2, sf + len(P) - len(sv)])
        if args.haircap:
            _top = V[:, 1].max()
            _m = (V[:, 1] > _top - 0.18) & (V[:, 1] < _top - 0.03)
            _r = float(np.abs(V[_m, 0]).max()) * 1.03
            cv, cc_, cf = add_haircap(_top, _r)
            off = len(P)
            P = np.vstack([P, cv]); Cc = np.vstack([Cc, cc_]); F2 = np.vstack([F2, cf + off])
        if args.longhair:
            hv, hc, hf = add_longhair(V[:, 1].max() * 0.955)
            off = len(P)
            P = np.vstack([P, hv]); Cc = np.vstack([Cc, hc]); F2 = np.vstack([F2, hf + off])

    # 面法线重算顶点法线
    fn = np.cross(P[F2[:, 1]] - P[F2[:, 0]], P[F2[:, 2]] - P[F2[:, 0]])
    fn /= (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-9)
    N = np.zeros_like(P)
    for k in range(3):
        np.add.at(N, F2[:, k], fn)
    N /= (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)

    size = emit(args.out, P, N, Cc, F2, args.mode, args.meta or args.mode)
    print('%s: verts %d  tris %d  js %d KB' % (args.out, len(P), len(F2), size // 1024))


if __name__ == '__main__':
    main()
