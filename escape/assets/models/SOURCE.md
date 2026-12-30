# 人物模型来源

全部来自 [Grab3D](https://grab3d.com/models/characters/)，**CC0**（可商用、可改、无需署名），下载不需要登录。
转成引擎顶点表用的是 `escape/tools/glb2char.py`，源 glb 直接放进本目录即可复现。

| 角色 | 源文件 | 地址 | 转换命令 |
|---|---|---|---|
| 女鬼老师 | `business_woman.glb`（6.2MB，1.70m，18 万面 + 4K 贴图） | `https://grab3d.com/dl/business-woman/business-woman-light.glb` | 见下 |
| 学生（小孩） | 未入仓（13.8MB 太大），用的时候再下 | `https://grab3d.com/dl/kid-in-snowsuit/kid-in-snowsuit-light.glb` | 见下 |

```bash
# 女鬼：红长裙 + 黑发帽 + 长发片 + 眼窝红瞳 + 试卷戒尺
python3 ../tools/glb2char.py business_woman.glb --tris 9800 --mode ghost \
  --clusters 8 --map "0:crimson,1:black,2:skin_p,3:skin_p,4:black,5:crimson,6:crimson,7:black" \
  --headshape --skirt --haircap --longhair --eyehollow --props --clean 0.86 \
  --out m_ghost.js

# 学生：深藏青连体棉服，小孩体型
python3 ../tools/glb2char.py kid-in-snowsuit-light.glb --tris 6200 --mode student \
  --clusters 6 --map "0:keep,1:navy,2:navy,3:navy,4:navy,5:skin_k" --clean 0.88 --dim 0.95 \
  --out m_student.js
```

引擎侧缩放：女鬼 `0.58`（≈0.99 高），学生 `0.70`（≈0.85 高），在 `engine3d.js` 的 `buildGhost` / `buildPlayer` 里。
