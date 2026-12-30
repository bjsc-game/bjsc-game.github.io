# 边境游戏站 · bjsc-game.github.io

一个 GitHub 仓库装整个站点：**根目录 = 游戏大厅，每款游戏一个子目录**。推 `main` 后 GitHub Pages 自动发布，不需要配 workflow。

线上地址：`https://bjsc-game.github.io/`

| 游戏 | 目录 | 线上地址 | 状态 |
| --- | --- | --- | --- |
| 边境守城 | `bjsc/` | https://bjsc-game.github.io/bjsc/ | 已上线 |
| 百卡乱斗 | `cards/` | https://bjsc-game.github.io/cards/ | 已上线 |
| 逃离自习室 | `escape/` | https://bjsc-game.github.io/escape/ | 已上线 · v8（答题解密 + 六种躲藏点 + 真 3D 渲染 / 第三人称镜头 + **圆滑建模** + 鬼老师处决动画 + 真语音台词 + **阴森环境 BGM** + **手机锁横屏**） |

其余（摩天大楼、英雄集结、考场狙击、学霸格斗）只有大厅预告位，没有目录。

线索类文档：`docs/逃离自习室.md`（玩法机制、题库来源与同步方式）。

---

## 一、目录约定

```
index.html                大厅（仓库根，直接对外）
site/lobby.html           大厅正本，改大厅改这份，再同步到根
.nojekyll                 关掉 Jekyll，静态文件原样发
bjsc/   index.html assets/ art/ videos/ saves/
cards/  index.html assets/ art/
escape/ index.html assets/ art/          ← 新游戏照这个骨架
tools/  export_questions.py               ← 把守城题库导出给别的游戏用
docs/   开发文档
.github/scripts/site_guard.py           站点守卫（兜底，见第五节）
```

规则只有一条硬约束：**游戏代码不进仓库根目录**。根目录的 `index.html` 就是大厅，被顶掉整站入口就废了。

## 二、新游戏接入清单

1. **建子目录**：小写英文，和 `GAMES` 里的 `key` 同名（`escape` 对应 `escape/`）。
2. **照骨架落文件**：

   ```
   <key>/
     index.html          顶栏 + 返回大厅 + 页面结构
     assets/style.css    本作配色（别和已有作品撞色）
     assets/app.js       引擎全部逻辑，原生 JS 用 IIFE，不引外部依赖
     art/cover.jpg       封面，16:9，给大厅缩略图和分享卡用
   ```

3. **写版本指纹**：`index.html` 里挂 `assets/style.css?v=N` 和 `assets/app.js?v=N`。大厅会去读这个 `?v=` 显示角标，改了东西就 `+1`，顺带破缓存。同时保留 head 里的三行 `Cache-Control / Pragma / no-cache`。
4. **挂大厅条目**：改 `site/lobby.html`，同步到根 `index.html`，两份必须一致。
5. **本地自测**：不能用 `file://` 打开（相对路径和 `location.href="../"` 都会不对），在仓库根起一个静态服务：

   ```sh
   python3 -m http.server 8000    # 然后开 localhost:8000/、localhost:8000/<key>/
   ```

6. **提交推送**：

   ```sh
   git add <key>/ site/lobby.html index.html
   git commit -m "<key> v1：<做了什么>"
   git push origin main
   ```

   Pages 1～2 分钟自动发布。验收：打开线上 `<key>/` 能玩、`←` 能回大厅、大厅角标显示新版本号。

## 三、大厅条目怎么写

`GAMES` 数组在 `site/lobby.html`（和根 `index.html`）里，一条一个游戏。

**开发期——预告占位，不可点：**

```js
{
  key:'escape',
  soon:true,
  icon:'🏃',
  name:'逃离自习室',
  desc:'在封闭的自习室里搜集道具、躲避追捕，活到最后一人。',
  tags:['大逃杀','多人对抗']
}
```

**能玩了——转上线，可点进：**

```js
{
  key:'escape',
  href:'../escape/',
  name:'逃离自习室',
  desc:'在封闭的自习室里搜集道具、躲避追捕，活到最后一人。',
  tags:['大逃杀','多人对抗'],
  thumb:'../escape/art/cover.jpg'
}
```

字段说明：`href` 同仓库子目录写 `../<key>/`；`thumb` 是相对本站根的封面路径；`verSrc` 不填就默认读 `href + index.html` 的 `?v=`；`verFallback` 是读不到时的兜底角标。底部「N 个已上线 · M 个预告」由 `GAMES` 自动统计，不用手改。

## 四、各作之间保持一致的几条

- **返回大厅**：`location.href="../"`，顶栏 `←` 和 `Esc` 都绑上。
- **存档**：只写 `localStorage`，键名 `<key>_v1_saves`（如 `escape_v1_saves`），换存档结构才改版本后缀，避免老档把新逻辑读崩。
- **读写不致命**：`localStorage` 在隐私模式/空间满会抛错，读写都要 try/catch 静默降级，别让页面白屏。
- **手机优先**：`viewport` 带 `maximum-scale=1, user-scalable=no`，顶栏留 `env(safe-area-inset-top)`。
- **图片**：`art/` 放封面和素材，能用 webp 就用 webp；大图别塞进 `index.html`。
- **不写死绝对域名**：站内一律相对路径，换域名/本地调试都不用改。

## 五、站点守卫与它管不到的地方

`.github/scripts/site_guard.py` 是本地 pre-commit 钩子跑的兜底脚本：一旦发现根目录的 `index.html` 不是大厅（缺 `SITE:LOBBY` 标记），就把那份游戏页归位到 `bjsc/index.html`，再把大厅放回根；根目录冒出 `assets/ art/ videos/ saves/` 也一并并进 `bjsc/`。

注意它只认 `bjsc`：

- 钩子只存在于本机 `.git/hooks/`，不会推送，换机器克隆要重装；
- 它兜的是「老结构写根目录」，兜不了「新游戏建错目录名」；
- 写了 `<key>/assets/` 这类合规路径，守卫不会动，正常提交即可。

所以第 1 步的目录名和「不进根目录」这两件事，还是得自己守住。

## 六、跨会话 / 换机器怎么接这个仓库

- **能访问 GitHub**：直接 `git clone https://github.com/bjsc-game/bjsc-game.github.io.git`，在同一个仓库里建目录、提交、推送。别另开仓库，Pages 只有一个。
- **访问不了 GitHub**：在那边把 `<key>/` 做出来，导出 patch（`git format-patch -1`）或打包 zip，拿到有推送权限的环境 `git am` / 解压落地。
- **凭据**：环境变量里的 `GITHUB_TOKEN` 已失效；可用的是仓库 `remote.origin.url` 里内嵌的那枚 PAT，`git push` 走它没问题。注意同一枚令牌打 GitHub REST API（`api.github.com/user`）会返回 401，所以别用 REST 接口探活来判定「没权限」，要看 `git push --dry-run`。

## 七、文档索引

| 文件 | 内容 |
| --- | --- |
| `docs/站点结构说明.md` | 守卫脚本的原理、启用方式、服务端兜底方案 |
| `docs/遗留问题待办.md` | 跨作品遗留问题清单 |
| `docs/AI标识待重传清单.md` | 素材标注待办 |
| `docs/技能死字段候选清单.md`、`docs/技能干跑核查.csv` | 守城技能数据核查 |
| `docs/命运与NetA对照.md` | 守城内容对照表 |
