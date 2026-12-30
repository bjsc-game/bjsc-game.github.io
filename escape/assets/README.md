# 素材清单（来自「逃离自习室.zip」）

全部按用途归好类。凡是标「已接」的，游戏里现在就在用；标「待接」的是素材合格、代码还没接。

## anim/ — 动作库（已接，最值钱的部分）

15 段标准 UE 骨架动画，65 根骨，命名是 `root / pelvis / spine_01 / spine_02 / clavicle_l / upperarm_l / lowerarm_l / thigh_l / calf_l / foot_l`
—— 和 `male-mannequin.glb`、`female-mannequin.glb` 是同一套骨架家族（UE Mannequin），所以能直接对得上，不需要重定向。

| 文件 | 动画名 | 当前用途 |
|---|---|---|
| `idle.glb` | `Idle_Loop` | 待机 |
| `walk.glb` | `Walk_Loop` | 走路 |
| `jog.glb` | `Jog_Fwd_Loop` | 奔跑 |
| `crouch-walk.glb` | `Crouch_Fwd_Loop` | 蹲行 |
| `crouch.glb` | `Crouch_Idle_Loop` | 蹲伏待机 |
| `zombie-walk.glb` | `Zombie_Walk_Fwd_Loop` | 爬行位（暂代 crawl，真爬行还没找到） |
| `zombie-idle.glb` | `Zombie_Idle_Loop` | 鬼待机 |
| `walk-formal.glb` | `Walk_Formal_Loop` | 女教师走路（端庄步） |
| `death.glb` | `Death01` | 死亡 |
| `get-up.glb` | `LayToIdle` | 倒地起身 |
| `knockback.glb` | `Hit_Knockback` | 受击后退 |
| `pick-up.glb` | `PickUp_Table` | 捡东西（可做捡试卷/钥匙） |
| `repair.glb` | `Fixing_Kneeling` | 跪着修东西 |
| `interact.glb` | `Interact` | 交互（推门/开柜） |
| `throw.glb` | `OverhandThrow` | 抛掷 |

重新烘片段的命令（改 `clips.json` 后要 bump `index.html` 里的版本号）：

```bash
python3 escape/tools/gobanim.py --map name --rest anim0 --fps 24 \
  --glb escape/assets/anim/walk.glb --out escape/assets/models/clips.json --take walk=Walk_Loop
python3 escape/tools/patch_shoulder.py escape/assets/models/clips.json 38   # 手臂下沉，别漏
python3 escape/tools/rig2char.py <模型.glb> --out escape/assets/models/m_X.js \
  --mode student --tris 12000 --no-apose --anims idle,walk,run,crouch,crawl
```

## mat/ — PBR 材质（待接）

ambientCG 的 1k PBR，每套压到 768px、只留 `color` + `normal`（合计 0.9MB）。

| 目录 | 适合用在哪 |
|---|---|
| `PaintedPlaster016_2k` | 教室墙面（最贴合白灰教室） |
| `wood_peeling_paint_weathered_1k` | 课桌/门（掉漆木面，最贴题） |
| `wood_cabinet_worn_long_1k` | 讲台、书柜 |
| `rusty_metal_04_1k` | 储物柜、铁门、暖气片 |
| `Fingerprints004_1k` | 玻璃/镜面（指纹层，可做半透明叠加） |

引擎目前墙面/地板还是纯色 + 顶点 AO，接法是在 `engine3d.js` 里给墙、地板换成纹理采样（已有 UV 平铺）。

## sfx/ — 氛围音（待接）

| 文件 | 说明 |
|---|---|
| `amb_3am.mp3` | 4.1MB，压抑氛围长循环，适合走廊/自习室底噪 |
| `amb_cold_draft.mp3` | 2.4MB，冷风感，适合通风口/停电段落 |
| `game_over.mp3` | 27KB，失败音 |
| `win.mp3` | 22KB，通关音 |

## 没入库的三个模型（都不合格）

| 文件 | 为什么不用 |
|---|---|
| `Female_Lowpoly_Mesh.glb` | 只有 792 个三角面、20 根骨、没有贴图，动起来直接碎成片 |
| `MeshRigged.glb` | 21 根骨、2 段动画，骨架缺下半身细节，撑不起走跑 |
| `arms.glb` / `arms_rig.glb` | 只有两条手臂（带贴图、18 段动画），可以将来单独做「第一人称手」 |

原始包留在 `/home/user/shots/pack/`，还没压缩，需要哪个再取。
