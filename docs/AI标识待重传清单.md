# 「边境守城」AI 标识 / 待重传素材清单

> 扫描时间：2026-12-27　扫描范围：`art/` 全部 912 张 webp、`videos/` 视频（现仅保留 8 个 UR 视频）

## 一、结论概览

| 类别 | 数量 | 现状 |
|---|---|---|
| 英雄立绘（大图） | 20 张 | **已本地裁剪去水印**：裁掉底部 10% 含字标部分后拉伸回原 960×1280，无需再重传 |
| 立绘缩略图 | 20 张 | **已本地裁剪去水印**：同比例裁底部 10% 后拉伸回 320×427，无需再重传 |
| 演示/战斗视频 | 1 个 | 演出视频已收紧为**仅 UR（限定）英雄**保留；SSR 视频已全部清理。`videos/libai.mp4`（李白）仍待重传 |
| 场景 / 横幅 / 头像 / 道具 / 家园 / 塔楼 / 契印 / 动画帧 | 0 | 逐批网格人工复核，未见 AI 文字标识 |

**待重传素材合计：1 个视频**（`videos/libai.mp4`）；40 张图片水印已在本地裁剪去除，无需再补素材。

> 改名同步：清单按最新英雄键名更新。三英雄历史改名对照为 `archimedes → gauss`（高斯）、`xuenv → katherine`（凯瑟琳）、`chuipaoren → bopu`（波普）；本清单内仅 `xuenv` 一项涉及，已标注为现用 `katherine`。素材文件名/编号以 `art/`、`videos/` 下实际路径为准。

## 二、为什么「下载无 AI 标识」后仍有水印

- 当前仓库里的水印是**生成素材时就嵌入画面右下角**的字标，属于画面内容的一部分；导出/下载环节若未真正触发去标选项，或素材在更早一批次已带标，重新下载并不会自动抹除已烧录进画面的字。
- 缩略图是立绘缩小后另存的副本，**原图上的水印会跟着保留**，所以立绘和它的缩略图要一起替换。
- 干净的替换素材准备好后，直接覆盖同名文件（保持编号不变、保持 webp/mp4 格式与竖版比例）即可，代码与资源路径无需改动。

## 三、英雄立绘（20 张，已本地裁剪去水印）

> 处理方式：裁掉底部 10%（含水印字标），剩余画面拉伸回 960×1280，LANCZOS 重采样；下表为编号与英雄对照，便于追溯。

| 编号 | 英雄键 | 中文名 | 原文件 | 尺寸 | 打包文件 |
|---|---|---|---|---|---|
| 25 | archer | 神射手 | `art/25.webp` | 960x1280 | `art_25_archer_神射手.webp` |
| 29 | detective | 侦探 | `art/29.webp` | 960x1280 | `art_29_detective_侦探.webp` |
| 30 | diangong | 电工 | `art/30.webp` | 960x1280 | `art_30_diangong_电工.webp` |
| 32 | dragon | 远古魔龙 | `art/32.webp` | 960x1280 | `art_32_dragon_远古魔龙.webp` |
| 33 | fairy | 小仙子 | `art/33.webp` | 960x1280 | `art_33_fairy_小仙子.webp` |
| 34 | falconer | 驭鹰人 | `art/34.webp` | 960x1280 | `art_34_falconer_驭鹰人.webp` |
| 36 | genie | 神灯 | `art/36.webp` | 960x1280 | `art_36_genie_神灯.webp` |
| 37 | guanxing | 占星学徒 | `art/37.webp` | 960x1280 | `art_37_guanxing_占星学徒.webp` |
| 39 | inquisitor | 审判官 | `art/39.webp` | 960x1280 | `art_39_inquisitor_审判官.webp` |
| 40 | king | 国王 | `art/40.webp` | 960x1280 | `art_40_king_国王.webp` |
| 43 | mermaid | 美人鱼 | `art/43.webp` | 960x1280 | `art_43_mermaid_美人鱼.webp` |
| 45 | missionary | 牧师 | `art/45.webp` | 960x1280 | `art_45_missionary_牧师.webp` |
| 46 | mystic | 秘术师 | `art/46.webp` | 960x1280 | `art_46_mystic_秘术师.webp` |
| 47 | navigator | 航海士 | `art/47.webp` | 960x1280 | `art_47_navigator_航海士.webp` |
| 51 | scorching | 炽热 | `art/51.webp` | 960x1280 | `art_51_scorching_炽热.webp` |
| 52 | shenghen | 圣痕骑士 | `art/52.webp` | 960x1280 | `art_52_shenghen_圣痕骑士.webp` |
| 54 | shopkeeper | 小掌柜 | `art/54.webp` | 960x1280 | `art_54_shopkeeper_小掌柜.webp` |
| 55 | suiren | 燧人 | `art/55.webp` | 960x1280 | `art_55_suiren_燧人.webp` |
| 56 | swordsman | 夜明 | `art/56.webp` | 960x1280 | `art_56_swordsman_夜明.webp` |
| 60 | katherine | 凯瑟琳（原 xuenv / 冰雪女皇） | `art/60.webp` | 960x1280 | `art_60_katherine_凯瑟琳.webp` |

## 四、立绘缩略图（20 张，已本地裁剪去水印）

> 与上表立绘一一对应，同比例裁底部 10% 后拉伸回 320×427；缩略图编号即 `art/<编号>.webp`。

| 编号 | 英雄键 | 中文名 | 原文件 | 尺寸 | 打包文件 |
|---|---|---|---|---|---|
| 490 | archer | 神射手 | `art/490.webp` | 320x427 | `thumb_490_archer.webp` |
| 505 | detective | 侦探 | `art/505.webp` | 320x427 | `thumb_505_detective.webp` |
| 506 | diangong | 电工 | `art/506.webp` | 320x427 | `thumb_506_diangong.webp` |
| 508 | dragon | 远古魔龙 | `art/508.webp` | 320x427 | `thumb_508_dragon.webp` |
| 510 | fairy | 小仙子 | `art/510.webp` | 320x427 | `thumb_510_fairy.webp` |
| 511 | falconer | 驭鹰人 | `art/511.webp` | 320x427 | `thumb_511_falconer.webp` |
| 515 | genie | 神灯 | `art/515.webp` | 320x427 | `thumb_515_genie.webp` |
| 516 | guanxing | 占星学徒 | `art/516.webp` | 320x427 | `thumb_516_guanxing.webp` |
| 522 | inquisitor | 审判官 | `art/522.webp` | 320x427 | `thumb_522_inquisitor.webp` |
| 526 | king | 国王 | `art/526.webp` | 320x427 | `thumb_526_king.webp` |
| 534 | mermaid | 美人鱼 | `art/534.webp` | 320x427 | `thumb_534_mermaid.webp` |
| 537 | missionary | 牧师 | `art/537.webp` | 320x427 | `thumb_537_missionary.webp` |
| 541 | mystic | 秘术师 | `art/541.webp` | 320x427 | `thumb_541_mystic.webp` |
| 542 | navigator | 航海士 | `art/542.webp` | 320x427 | `thumb_542_navigator.webp` |
| 554 | scorching | 炽热 | `art/554.webp` | 320x427 | `thumb_554_scorching.webp` |
| 555 | shenghen | 圣痕骑士 | `art/555.webp` | 320x427 | `thumb_555_shenghen.webp` |
| 557 | shopkeeper | 小掌柜 | `art/557.webp` | 320x427 | `thumb_557_shopkeeper.webp` |
| 562 | suiren | 燧人 | `art/562.webp` | 320x427 | `thumb_562_suiren.webp` |
| 563 | swordsman | 夜明 | `art/563.webp` | 320x427 | `thumb_563_swordsman.webp` |
| 574 | katherine | 凯瑟琳（原 xuenv） | `art/574.webp` | 320x427 | `thumb_574_katherine.webp` |

## 五、视频（仅 UR 保留，1 个待重传）

> 演出视频已收紧为仅 UR（限定）英雄保留：本体 `libai / luban / lumiere / palasha / wan / zhezhi`，皮肤 `skin_wan / skin_zhezhi`。SSR/SR/R 英雄视频已从磁盘清理，演出统一走系统播报动画。

| 编号 | 英雄键 | 中文名 | 原文件 | 尺寸 | 备注 |
|---|---|---|---|---|---|
| libai | libai | 李白 | `videos/libai.mp4` | 720x1280 | 唯一仍待补无标识新素材的视频 |

## 六、需人工复核的边缘项（未计入必传清单）

以下不是「豆包AI生成」文字水印，而是抠图 / 残留底问题，机器扫描只能给出提示，建议在游戏里点开核对：

| 编号 | 位置 / 用途 | 观察到的问题 | 建议 |
|---|---|---|---|
| 249 | 道具 `ART_ITEM` 09（啤酒杯） | 画面四周残留**品红（洋红）底色**，未抠干净 | 优先重抠或重新生成透明底素材 |
| 130 / 131 / 132 | `ART_UI` 金币 / 宝石 / 经验图标 | 主体边缘有灰白锯齿与残留边 | 放大核对边缘，必要时重抠 |
| 152 / 153 | `ART_PET` 桌宠头像（芋圆 / 瑞宝） | 圆裁边缘有白色像素阶梯 | 放大核对，必要时重裁 |

## 七、后续操作说明

1. 图片：40 张立绘 / 缩略图已本地裁掉底部水印并拉伸回原尺寸，直接刷新页面即可；若后续替换为全新无标识素材，放回 `art/`、保持编号与 webp 格式即可。
2. 视频：仅待补 `videos/libai.mp4` 的无标识新素材；替换时保持 720×1280 竖版与 mp4 格式，文件名不变。
3. 替换后刷新页面（必要时清缓存 / 提升资源版本号），确认右下角字标消失、立绘框与卡片裁切正常。
4. SSR 等非 UR 英雄视频已从磁盘清理；如后续新增 UR 英雄视频，放入 `videos/` 并按 hero id / `skin_<皮肤键>` 命名即可。

## 附：扫描方法

- 图片：按素材表分组（ART 立绘 / CD_ART 场景 / AV_ART 头像 / ART_UI 横幅 / ART_MAP 背景 / ART_CUT 抠图 / SEAL_ART 契印 / 道具 / 家园 / 塔楼 / 启动动画帧）裁右下角区域拼网格，人工逐格判读；浅白低对比水印不依赖 OCR（本机 OCR 对淡白字漏检严重）。
- 视频：每个视频抽取首帧与第 2 秒帧，裁右下角拼网格人工判读；疑似命中的再抽 2s / 5s 等多帧复核水印是否全程存在。
- 局限：字幕遮挡、画面过亮 / 过暗区域可能掩盖字标；边缘抠图瑕疵无法仅凭像素自动定性，已在上节列出供人工确认。
