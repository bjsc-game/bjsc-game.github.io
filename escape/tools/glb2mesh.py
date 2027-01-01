#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 glTF (.glb) 人形转成引擎能直接画的顶点表。

管线：解析 GLB → 手臂放下（T-pose 变 A-pose）→ 网格聚类减面 → 逐顶点从原贴图采样
      → 调色（学生 / 女鬼两套）→ 输出 base64 的 Float32/Uint8 数组 JS 文件。

用法：
  python3 glb2mesh.py michelle.glb --tris 6000 --mode student --out ../assets/models/michelle_student.js
"""
import argparse, base64, io, json, math, struct, sys
import numpy as np
from PIL import Image


# ---------------------------------------------------------------- glb 解析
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
    ncomp = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    dt = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: '<u1', 5120: '<i1'}[a['componentType']]
    isz = np.dtype(dt).itemsize
    sz = ncomp * isz
    start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride') or sz
    if stride != sz:
        raw = np.frombuffer(bin_, dtype=np.uint8, count=a['count'] * stride, offset=start)
        raw = np.lib.stride_tricks.as_strided(raw, (a['count'], sz), (stride, 1))
        return np.ascontiguousarray(raw).view(dt).reshape(a['count'], ncomp)
    return np.frombuffer(bin_, dtype=dt, count=a['count'] * ncomp, offset=start).reshape(a['count'], ncomp)


def base_color_texture(js, bin_, prim):
    mat = js['materials'][prim['material']]
    ti = mat['pbrMetallicRoughness']['baseColorTexture']['index']
    src = js['textures'][ti]['source']
    bv = js['bufferViews'][js['images'][src]['bufferView']]
    s = bv.get('byteOffset', 0)
    img = Image.open(io.BytesIO(bin_[s:s + bv['byteLength']])).convert('RGB')
    return img


# ---------------------------------------------------------------- 手臂放下
def arms_down(V, pivot_x=0.115, pivot_y=None, ang_deg=62.0):
    """把 T-pose 的手臂绕肩关节往下放，肩根 6cm 内做混合，避免腋下折断。"""
    P = V.copy()
    if pivot_y is None:
        pivot_y = V[:, 1].max() * 0.755
    a = math.radians(ang_deg)
    ca, sa = math.cos(a), math.sin(a)
    w = np.clip((np.abs(V[:, 0]) - pivot_x) / 0.06, 0, 1)      # 0=躯干 1=整条手臂
    # 只动肩以上的部分：T-pose 的手臂整条都在肩高附近，髋和腿在下面，误伤会把裤子甩飞
    w = w * np.clip((V[:, 1] - (pivot_y - 0.245)) / 0.10, 0, 1)
    for i in np.nonzero(w > 0)[0]:
        sgn = 1.0 if V[i, 0] > 0 else -1.0
        # +x 侧绕 Z 转 -a，-x 侧转 +a
        th = -a * sgn
        x0 = V[i, 0] - sgn * pivot_x
        y0 = V[i, 1] - pivot_y
        xr = x0 * math.cos(th) - y0 * math.sin(th)
        yr = x0 * math.sin(th) + y0 * math.cos(th)
        xx = sgn * pivot_x + xr
        yy = pivot_y + yr
        k = w[i]
        P[i, 0] = V[i, 0] * (1 - k) + xx * k
        P[i, 1] = V[i, 1] * (1 - k) + yy * k
    return P


# ---------------------------------------------------------------- 聚类减面
def cluster_decimate(V, N, I, cell):
    """按空间网格聚类顶点：同格合并，位置/法线/UV 取均值，退化面丢弃。"""
    key = np.floor(V / cell).astype(np.int64)
    key = key - key.min(0)
    dim = key.max(0) + 1
    flat = (key[:, 0] * dim[1] + key[:, 1]) * dim[2] + key[:, 2]
    uniq, inv = np.unique(flat, return_inverse=True)
    n = len(uniq)
    cnt = np.bincount(inv, minlength=n).astype(np.float32)
    P = np.zeros((n, 3), np.float32)
    for k in range(3):
        P[:, k] = np.bincount(inv, weights=V[:, k], minlength=n) / cnt
    Nn = np.zeros((n, 3), np.float32)
    for k in range(3):
        Nn[:, k] = np.bincount(inv, weights=N[:, k], minlength=n) / cnt
    U = np.zeros((n, 2), np.float32)
    for k in range(2):
        U[:, k] = np.bincount(inv, weights=I[:, k], minlength=n) / cnt
    T = inv[F]                                              # F 是三角面索引，见下
    return P, Nn, U


def decimate(V, N, UV, F, cell):
    key = np.floor(V / cell).astype(np.int64)
    key = key - key.min(0)
    dim = key.max(0) + 1
    flat = (key[:, 0] * dim[1] + key[:, 1]) * dim[2] + key[:, 2]
    uniq, inv = np.unique(flat, return_inverse=True)
    n = len(uniq)
    cnt = np.bincount(inv, minlength=n).astype(np.float32)
    def avg(arr):
        out = np.zeros((n, arr.shape[1]), np.float32)
        for k in range(arr.shape[1]):
            out[:, k] = np.bincount(inv, weights=arr[:, k], minlength=n) / cnt
        return out
    P, Nn, U = avg(V), avg(N), avg(UV)
    F2 = inv[F]
    ok = (F2[:, 0] != F2[:, 1]) & (F2[:, 1] != F2[:, 2]) & (F2[:, 0] != F2[:, 2])
    F2 = F2[ok]
    # 去重（同三个顶点、任意顺序）
    srt = np.sort(F2, 1)
    _, keep = np.unique(srt, axis=0, return_index=True)
    F2 = F2[np.sort(keep)]
    return P, Nn, U, F2


# ---------------------------------------------------------------- 调色
def recolor(tex, mode):
    """按 HSV 分区改色，保留明度起伏（褶皱还在）。"""
    a = np.asarray(tex.convert('RGB')).astype(np.float32) / 255.0
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx = a.max(2); mn = a.min(2); d = mx - mn
    v = mx
    s = np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0)
    h = np.zeros_like(mx)
    m = d > 1e-6
    idx = (mx == r) & m
    h[idx] = ((g[idx] - b[idx]) / d[idx]) % 6
    idx = (mx == g) & m
    h[idx] = ((b[idx] - r[idx]) / d[idx]) + 2
    idx = (mx == b) & m
    h[idx] = ((r[idx] - g[idx]) / d[idx]) + 4
    h = h * 60.0

    out = a.copy()
    if mode == 'student':
        cloth = np.array([0.82, 0.84, 0.88], np.float32)     # 白衬衫
        pants = np.array([0.16, 0.19, 0.30], np.float32)     # 深蓝
        skin = np.array([0.74, 0.64, 0.60], np.float32)
    else:
        cloth = np.array([0.50, 0.08, 0.09], np.float32)     # 红上衣
        pants = np.array([0.30, 0.05, 0.06], np.float32)     # 深红裙
        skin = np.array([0.54, 0.50, 0.53], np.float32)      # 惨白

    ys = (h > 40) & (h < 100) & (s > 0.35)                   # 黄色裤子
    gr = (s < 0.20) & (v >= 0.45)                            # 灰色上衣（亮的一档）
    bn = (h > 8) & (h <= 40) & (s > 0.20) & (v > 0.16)       # 棕色皮肤
    cy = ((h > 155) & (h < 210) & (s > 0.25))                # 青色装饰条

    def paint(mask, target, ref):
        if not mask.any():
            return
        k = (v[mask] / max(1e-3, np.median(v[mask])))        # 明度相对值
        k = np.clip(k, 0.35, 1.55)
        for c in range(3):
            out[..., c][mask] = np.clip(target[c] * k, 0, 1)

    paint(ys, pants, 0.6)
    paint(gr, cloth, 0.5)
    paint(bn, skin, 0.35)
    paint(cy, pants, 0.6)                                    # 青色条跟着裤子走，别留荧光
    # 剩下偏中性又偏暗的，是头发和鞋：压成近黑，只留一点蓝
    hair = (s < 0.34) & (v < 0.45) & (~ys) & (~gr) & (~bn)
    hv = np.stack([v * 0.34, v * 0.33, v * 0.42], -1)
    out[hair] = hv[hair]
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))


# ---------------------------------------------------------------- 采样 / 导出
def sample_colors(tex, UV):
    tw, th = tex.size
    px = np.asarray(tex).astype(np.float32) / 255.0
    u = np.clip((UV[:, 0] % 1.0) * (tw - 1), 0, tw - 1).astype(np.int32)
    v = np.clip((UV[:, 1] % 1.0) * (th - 1), 0, th - 1).astype(np.int32)
    return px[v, u]


def emit(path, P, N, C, F, meta):
    pos = np.ascontiguousarray(P.astype(np.float32)).tobytes()
    nrm = np.ascontiguousarray(N.astype(np.float32)).tobytes()
    col = np.ascontiguousarray((np.clip(C, 0, 1) * 255).astype(np.uint8)).tobytes()
    idx = np.ascontiguousarray(F.astype(np.uint32)).tobytes()
    b64 = lambda x: base64.b64encode(x).decode('ascii')
    js = ("/* 由 escape/tools/glb2mesh.py 生成，勿手改。%s */\n"
          "window.GLBMESH = window.GLBMESH || {};\n"
          "window.GLBMESH['%s']={id:'%s',verts:%d,tris:%d,"
          "pos:'%s',nrm:'%s',col:'%s',idx:'%s'};\n") % (
        meta, meta, meta, len(P), len(F), b64(pos), b64(nrm), b64(col), b64(idx))
    open(path, 'w').write(js)
    return len(js)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('glb')
    ap.add_argument('--tris', type=int, default=6000)
    ap.add_argument('--mode', default='student', choices=['student', 'ghost'])
    ap.add_argument('--out', required=True)
    ap.add_argument('--arm-ang', type=float, default=62.0)
    ap.add_argument('--texout', default='')
    args = ap.parse_args()

    js, bin_ = load_glb(args.glb)
    prim = js['meshes'][0]['primitives'][0]
    V = accessor(js, bin_, prim['attributes']['POSITION']).astype(np.float32)
    UV = accessor(js, bin_, prim['attributes']['TEXCOORD_0']).astype(np.float32)
    F = accessor(js, bin_, prim['indices']).reshape(-1, 3).astype(np.int64)
    if 'NORMAL' in prim['attributes']:
        N = accessor(js, bin_, prim['attributes']['NORMAL']).astype(np.float32)
    else:
        N = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
        N = np.zeros_like(V)

    tex = base_color_texture(js, bin_, prim)
    tex = recolor(tex, args.mode)
    if args.texout:
        tex.save(args.texout, quality=92)

    V = arms_down(V, ang_deg=args.arm_ang)

    # 自适应找格距，逼近目标面数
    lo, hi = 0.002, 0.08
    best = None
    for _ in range(12):
        mid = (lo + hi) / 2
        P, Nn, U, F2 = decimate(V, N, UV, F, mid)
        if len(F2) > args.tris:
            lo = mid
        else:
            hi = mid
            best = (P, Nn, U, F2)
    P, Nn, U, F2 = best
    # 面法线朝向重算，避免聚类平均出来的法线发虚
    fn = np.cross(P[F2[:, 1]] - P[F2[:, 0]], P[F2[:, 2]] - P[F2[:, 0]])
    ln = np.linalg.norm(fn, axis=1, keepdims=True) + 1e-9
    fn /= ln
    Nn = np.zeros_like(P)
    for k in range(3):
        np.add.at(Nn, F2[:, 0], fn)
        np.add.at(Nn, F2[:, 1], fn)
        np.add.at(Nn, F2[:, 2], fn)
    Nn /= (np.linalg.norm(Nn, axis=1, keepdims=True) + 1e-9)
    C = sample_colors(tex, U)
    size = emit(args.out, P, Nn, C, F2, args.mode)
    print('%s: verts %d  tris %d  js %d KB' % (args.out, len(P), len(F2), size // 1024))


if __name__ == '__main__':
    main()
