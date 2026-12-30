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

## v26 关节方案（已上线）
- 蒙皮：分段刚体 + 关节窄带（band=clip(1.1RAD/L,0.16,0.34)），top4 归一；不用半径衰减，衰减会把肢体拉成纸片。
- 骨架：skinMats() 层级累积 Wb = Wp∘Lb，子骨继承父骨；PARENT_OF 定义在 rawData 之前。
- 手脚整块刚性归叶骨；refine_bones() 把肩/髋枢轴吸附到肢体中轴。

## v27 骨架拟合（已上线，学生生效）
- make_bones() 的手臂/腿不再按身高比例算：A-pose 下用该侧手臂顶点的 x 5%/97% 分位定肩与腕，肘取"离肩腕中点最近的 4% 顶点质心"；
  腿同理按胯高那层质心定髋、脚踝层定踝、离中点最近定膝。
- add_sleeve()：沿臂轴起点 0.58×上臂长处生成 12 环 × 14 截面套管补体积，半径取沿轴顶点到轴线 35 分位、clip 到 [0.015H,0.026H]，逐顶点绑 5/6 号骨。
- strip_shell()：剔"袖筒单层壳纸片"，实验失败（会连手一起削掉），已改为 --strip-shell 显式开启，默认关。
- 鬼（m_ghost.js）仍用 v26 管线生成：新拟合会把长发/长袖算歪，头脸翻成仰面面具，暂不套用。


## v29 实心手臂（已上线）
- 关键教训：**骨架必须在剔壳之前量**。剔完臂顶点，make_bones 的 x 分位数落回躯干，臂骨长度会算成 0.03H，
  造出来的"手臂"只剩袖长一截。现在 --arm-solid 走 `_BFA=(B,H,y0)` 一次量好，剔壳、造臂、蒙皮共用同一套骨。
- add_arm_solid()：沿肩-肘-腕-腕外 0.085H 的折线采 22 圈 × 14 环，半径按 0.033H→0.018H→掌 0.022H 插值，
  逐圈绑 5/6/7（或 8/9/10），两端封口；面索引原为反的（法线朝内、看着只有内壁），已改 (a0,b1,b0)/(a0,a1,b1)。
- strip_arm()：沿臂轴 |距| < 0.050H 且 along > 0.22×上臂长 的源顶点整段剔除（连同源模型的薄片手）。
- 学生生成命令改为 `--arm-solid`（去掉 --no-joint 以外的旧参数不变）；面数 27423、JS 1149KB。
- 已知短板：掌是"方块"没有手指；腋下与肩接缝有缝；裤脚/鞋仍是薄壳（腿间有尖刺）。

## v30 掌部收圆（已上线）
- 半径曲线末两段 0.018/0.022 -> 0.017/0.013，palm 1.55/0.62 -> 1.18/0.78：末端由"宽板"改成圆头。
- 待办：两腿之间的白色尖刺来自短裤/裤脚薄壳，尚未处理；无手指（掌为圆头）。

## v31 短裤薄壳处理（已上线）
- pin_far_leg()：主骨是腿骨、但离腿轴 > 0.075H 的顶点（短裤/裤脚薄壳）钉回 0 号髋骨，并染成裤子色（navy）隐身。
- 效果：站立/行走时两腿间的白尖刺基本消失；极端抬腿（11/14 骨 0.9 rad）仍能拉出细小尖刺，未彻底。

## v32 手指（已上线）
- add_arm_solid 掌端加四指 + 拇指：每指 3 圈 × 6 环、半径 0.0072/0.0064/0.0050 H，掌端 z 分叉 0.05，全部绑 7/10 号掌骨（纯造型，不参与变形）。
- 学生 verts 13033 / tris 27723 / JS 1164KB。

## v33 手改连指手套（已上线）
- 四根程序手指在 1m 处看就是"五根尖锥/叉子"，弃用；改成扁椭圆掌（末两圈半径 0.019H、palm 1.55 / flat 0.62）+ 单根圆头拇指（0.012H，nseg 3）。
- strip_arm 起点 t0 0.22 -> 0.10、rad 0.050 -> 0.062，把袖口碎面清得更干净。
- 手部口径：不追求五指，用"手套轮廓 + 拇指"表达；要分指得靠贴图凹槽，别再堆几何。
