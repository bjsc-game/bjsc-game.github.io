# 人物模型来源

全部来自 [Grab3D](https://grab3d.com/models/characters/)，**CC0**（可商用、可改、无需署名），下载不需要登录。
转成引擎顶点表用的是 `escape/tools/glb2char.py`，源 glb 直接放进本目录即可复现。

| 角色 | 源文件 | 地址 | 说明 |
|---|---|---|---|
| 女鬼老师 | `business_woman.glb`（6.2MB，1.70m，18 万面 + 4K 贴图） | `https://grab3d.com/dl/business-woman/business-woman-light.glb` | 已入仓 |
| 学生（小孩） | `teen-character-light.glb`（11,782,224 字节，1.65m，37 万面） | `https://grab3d.com/dl/teen-character/teen-character-light.glb` | 未入仓（11.8MB 太大），用的时候再下 |

```bash
# 女鬼：红长裙 + 黑发帽 + 长发片 + 眼窝红瞳 + 试卷戒尺（道具穿过拳心）
python3 ../tools/glb2char.py business_woman.glb --tris 9800 --mode ghost \
  --clusters 8 --map "0:crimson,1:black,2:skin_p,3:skin_p,4:black,5:crimson,6:crimson,7:black" \
  --headshape --skirt --haircap --longhair --eyehollow --props --clean 0.86 \
  --out m_ghost.js

# 学生：白短袖 + 深藏青短裤（校服口径），五官用椭球几何贴上去
python3 ../tools/glb2char.py teen-character-light.glb --tris 9000 --mode student \
  --clusters 8 --map "0:grey,1:black,2:black,3:white,4:skin_k,5:navy,6:grey,7:navy" \
  --clean 0.88 --dim 0.95 --kidface --out m_student.js
```

引擎侧缩放：女鬼 `0.78`（≈1.33 高），学生 `0.52`（≈0.86 高），在 `engine3d.js` 的 `buildGhost` / `buildPlayer` 里。
身高差是刻意的：她得明显高过小孩一个头，压迫感来自这里。

## 踩过的坑

- Grab3D 直链会随机截断，单线程 curl 通常只拿到 1–2MB。要按 Range 分块（30 万字节/块），拿完用 GLB 头 12 字节里的总长校验：`struct.unpack('<III', d[:12])[2] == len(d)`。多线程 10 路各取一段最快。
- 顶点着色画五官在 9k 面下会糊成一片，眼睛会跑到发际线上。改用椭球几何贴在脸上（`--kidface`），位置按「颈最窄处=下巴、颅最宽处=眉线」定位才准。

## v25（贴图 + 骨架 + 姿态）

问题：v24 的人物"糊"，因为 `Mesh.prototype.model` 把外部模型顶点 UV 全钉在图集一格上，
颜色只剩逐顶点色插值。网格自带的 1024 扫描图集是几百个碎岛，减面后每个顶点落进不同岛，
硬套原 UV 会被撕成彩虹补丁（这条踩过）。解法：

1. **柱面 UV**：`cyl_uv()` 只按位置算角度和高度，正面半球占贴图左半、背面占右半。
   同一位置在任何网格密度下都拿到同一个 uv，减面不会跳。
2. **烘焙明暗**：`bake_detail()` 把扫描件自带的褶皱/发丝/鞋面脏污烘成明度系数（均值 0.5），
   shader 里 `tex*2` 回到 1.0 再乘顶点色 —— 色调仍由调色板控制，细节来自真贴图。
3. **补洞**：`fill_holes()` 把只被一个面用到的口边串成环补伞面，堵掉体素减面留下的裂纹。
4. 蒙皮仍是 CPU 侧 `skinMats()` 16 矩阵 × 4 权重；姿态 `charPose()` 五套：idle/walk/run/crouch/crawl。
5. 贴图注册：`charTex()` 必须在 `model()` 里真的调用（只记 texId 不建纹理会退回图集），
   且 webp 文件名固定，必须带 `window.CHARTEX_V` 冲缓存。

命令（v25 生效版）：
```
python3 glb2char.py ../assets/models/business_woman.glb --tris 22000 --mode ghost --clusters 8 \
  --map "0:crimson,1:black,2:skin_p,3:skin_p,4:black,5:crimson,6:crimson,7:black" \
  --headshape --skirt --haircap --longhair --eyehollow --props --face-skin --clean 0.86 \
  --tex ../assets/models/tex/ghost.webp --out ../assets/models/m_ghost.js

python3 glb2char.py /home/user/shots/cand/teen-character-light.glb --tris 18000 --mode student \
  --clusters 8 --map "0:grey,1:black,2:black,3:white,4:skin_k,5:navy,6:grey,7:navy" \
  --clean 0.88 --dim 0.95 --kidface --tex ../assets/models/tex/student.webp \
  --out ../assets/models/m_student.js
```

`--face-skin`：把女鬼扫描件上的腮红口红压成「苍白皮肤 / 黑发」两色，恐怖感靠它。
