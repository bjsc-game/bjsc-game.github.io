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
