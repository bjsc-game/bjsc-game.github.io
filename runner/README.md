# 学跑校园（runner）

跑酷 + 限时答题。大厅入口：`https://bjsc-game.github.io/` → 学跑校园；直链 `https://bjsc-game.github.io/runner/`。

## 跑法（当前仅开放横版）

> 竖版（port，朝前纵深伪 3D）**已暂停**：入口、首页文案、开局模式都已下线，`startGame()` 强制 `S.mode='land'`。竖版的渲染、车道、换道控制代码仍保留在文件中（休眠），以后升 3D 时可直接接回，无需重写。

| 模式 | 视角 | 操作 | 判定 |
| --- | --- | --- | --- |
| 横屏（land） | **左侧视，左→右**：小人固定在屏幕 30% 处朝右，障碍从右侧迎面来 | ↑/空格 跳、↓ 滑铲 | 小狗跳过、跨栏滑过去，没有左右道 |

- `render()` → `land` 走 `drawWorldSide()`；`port` 分支休眠（`drawWorld()`）。
- `drawObj()` 首行分派到 `drawObjSide()`。
- `step()` 里横向判定窗口分两套：拾取物（金币/圆环）更宽容——land `0.80–1.10`、port `0.76–1.10`；障碍更贴合脚下——land `0.90–1.06`、port `0.82–1.02`。车道同道阈值 `Math.abs(o.lane - S.laneFx) < 0.50`；横屏 `sameLane` 恒为 true。
- 侧视坐标：`sideX(z) = GEO.sideX + (1 - z) * W * 0.80`。

## 玩法

- 三颗心。撞障碍 / 答错 / 超时都摔一跤，掉一颗心，速度砍到 0.62 倍；心用完结算。
- **金色圆环**：同车道（横屏就是同一条跑道）跳进去才触发，画面进入 0.16 倍慢动作，10 秒限时四选一。
  - 答对：2.8 秒冲刺，速度 ×1.75、无敌、速度线。
  - 答错 / 超时：摔一跤减速。
- 起跳初速 `S.jumpV = 3.05`，最高点约 0.54；圆环门槛 0.34、书堆 0.34——圆环只需进入圆环高度即可触发，不必跳到顶点。
- **横屏专属**：离地后可再按一次触发二段跳（初速 2.85，`S.jumps` 计次数，落地复位）；下落阶段从上方踩到低位障碍（小狗 low）顶部会反弹向上（初速 2.7），不摔跤。
- **跳跃手感**：土狼时间 `coyote 0.10s`、跳跃预输入缓冲 `jumpBuf 0.12s`、松开跳跃键截断上升速度（短按小跳/长按大跳）；落地挤压回弹、起跳拉长。
- **反馈**：落地尘土、金币闪光粒子、受击屏震 `shake`、受击无敌帧 `inv 1.2s`（期间闪烁隐身、不再掉心）、冲刺速度线。

## 题库

从「边境守城」`bjsc/assets/app.js` 的 `var QUESTIONS = [...]` 整段搬来，**478 题**（数学 268 / 语文 120 / 英语 90），字段原样保留：`科目 / 版本 / 年级 / 单元 / 题干 / 选项A-D / 答案 / 解析 / 难度`。

内联在 `index.html` 的 `var QB = [...]`（约 158 KB 紧凑 JSON，`</` 已转义为 `<\/`）。首页「题库」四个 chip 按科目过滤，实测题池 268 / 120 / 90。

> 改题库：不要整文件重写 `index.html`，用脚本只替换 `var QB = [...]` 那一段，避免丢代码。

## 文件

```
runner/
  index.html            单文件游戏（HTML + CSS + JS + 内联题库），约 215 KB
  art/cover.webp        大厅卡片背景 1280×720
  art/title.webp        大厅卡片标题 1398×605 RGBA（透明）
  art/land_preview.webp 首页横屏卡预览（实机截屏 760×292）
  art/port_preview.webp 竖版卡预览（已停用，保留备用）
  art/coin.webp         AI 金币精灵（透明底，512）
  art/dog.webp          AI 低位障碍：坐姿小狗（透明底，483×512）
  art/hurdle.webp       AI 高位障碍：跨栏（透明底，640）
  art/bg.webp           AI 背景全景：天空 + 远山 + 教学楼 + 草地（1600×900）
  art/track.webp        AI 红色塑胶跑道纹理（1600×260，横向平铺滚动）
  art/player_run.webp   AI 主角奔跑备用精灵（透明底，512）
  art/player_jump.webp  AI 主角腾空备用精灵（透明底，512）
  art/player_run_0..3.webp  奔跑循环 4 帧序列（透明底，512）
  art/player_jump_0/1.webp   腾空：起跳收腿 / 空中下落（透明底，512）
  art/player_slide_0.webp    滑铲压低姿态（透明底，512）
```

精灵由 `IMG` 预加载；主角奔跑按距离循环切 4 帧，腾空按上升/下落选帧，滑铲用专用滑铲帧；未加载完成时回退到备用精灵或程序化小人，不会白屏。障碍语义：低位小狗需跳过，高位跨栏需滑铲钻过。

仓库约定：图片放 `art/`、封面 1280×720 RGB webp、标题 ~1400×605 RGBA webp。

## 大厅接入

`GAMES` 数组条目在 **`site/lobby.html`**（大厅正本），根目录 `index.html` 由它同步：

```js
{
  key:'runner', href:'../runner/', name:'学跑校园',
  desc:'横屏左→右侧视、竖屏朝前纵深，两种跑法自己挑……',
  tags:['跑酷','限时答题','横竖双模式'],
  cover:'../runner/art/cover.webp', title:'../runner/art/title.webp'
}
```

改完必须：

```bash
cp site/lobby.html index.html
python3 .github/scripts/site_guard.py
```

## 本地怎么跑

```bash
cd bjsc-game.github.io
python3 -m http.server 8899      # 仓库根起服务
# 打开 http://127.0.0.1:8899/runner/
```

无头验证（playwright 自带 chromium 没装，必须指定路径）：

```python
launch(executable_path='/usr/local/bin/chromium', args=['--no-sandbox'])
```

常用断言：点 `.mode[data-mode="land"]` 后 1.5 秒 `Math.floor(S.dist)` 应该在 10 上下、`S.speed` 15 左右、无 console error；强制 `S.objs=[{type:'ring',lane:1,z:0.9,hit:false}]; S.jump=0.45;` 后 `!!S.quiz` 应为 true。

## 待办（按性价比排）

1. ~~横屏加长按二段跳 + 踩障碍反弹，起跳手感立刻上一档。~~（已完成：二段跳 2.85、踩书堆反弹 2.7）
2. 连击：连续答对累积倍率、答错清零，答题从打断变成主动追。
3. 道具：磁铁吸星星、护盾抵一次撞、时停延长答题。
4. ~~场景美术：跑道红色塑胶纹理、草地条纹、教学楼压顶/侧影、太阳光晕、云朵底影、远景广告牌；金币径向柔光、横屏双层远山视差。~~（已完成）
6. ~~判定点优化：拾取/障碍两套 z 窗口、车道阈值 0.50、圆环门槛放宽。~~（已完成）
7. ~~精灵化：AI 绘制金币/小狗/跨栏透明底 webp 并接入；人物 Q 版五官（双眼高光/眉毛/腮红/刘海/开口嘴）、外套拉链口袋、袖口书包细节。~~（已完成）
5. 结算分享图（米数 + 答对率出图）。
