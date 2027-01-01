/* 百卡乱斗 · 炉石式轻量回合随从对战（单机 AI）
   v2：七元素关键词实战化 · 真实立绘 · 起手换牌 · AI 解场/换血 · 力竭递增 · 平局判定
   卡牌数据来自《边境守城》英雄池派生（111 名），立绘复用 bjsc/art 同一编号。 */
(function(){
"use strict";

const HEROES = [{"id":"detective","name":"侦探","star":3,"el":"mech","atk":80,"lim":false,"skill":"洞察全局","desc":"下一题排除 1 个错误答案"},{"id":"archer","name":"神射手","star":3,"el":"nature","atk":100,"lim":false,"skill":"一箭穿云","desc":"对前 3 名敌人造成相当于攻击力 150% 的自然伤害"},{"id":"alchemist","name":"炼金师","star":3,"el":"mech","atk":100,"lim":false,"skill":"淘金热浪","desc":"15 秒内金币累积效率 +80%，期间答题正确对全场造成相当于攻击力 240% 的伤害并使 BOSS 中毒"},{"id":"missionary","name":"牧师","star":3,"el":"heaven","atk":80,"lim":false,"skill":"起死回生","desc":"若在 15 秒内战败，则立即复活并回复 3 心"},{"id":"king","name":"国王","star":4,"el":"heaven","atk":120,"lim":false,"skill":"挥金如土","desc":"城墙立即获得 1 层屏障（上限 6 层），20 秒内英雄攻击间隔 -10%，并额外造成 50 点天穹伤害"},{"id":"mermaid","name":"美人鱼","star":5,"el":"water","atk":180,"lim":false,"skill":"浪潮狂涌","desc":"卷起水流将敌人击退至起点并冻结 5 秒"},{"id":"unicorn","name":"独角兽","star":4,"el":"water","atk":150,"lim":false,"skill":"虹彩祝福","desc":"8 秒内英雄攻击间隔 -28%、威力 +18%，期间每次答对延长 1 秒（单次最多延长 6 秒）"},{"id":"dragon","name":"远古魔龙","star":5,"el":"fire","atk":200,"lim":false,"skill":"爆炎狂噬","desc":"吞掉所有小怪，对精英和 Boss 造成相当于攻击力 350% + 目标最大生命值 12%（封顶攻击力 800%）的火炎伤害"},{"id":"bomber","name":"轰炸狂","star":4,"el":"fire","atk":150,"lim":false,"skill":"狂轰乱炸","desc":"随机选取 3 名敌人，造成相当于攻击力 300% 的火炎范围伤害"},{"id":"magician","name":"魔术师","star":4,"el":"dream","atk":150,"lim":false,"skill":"惊喜魔术","desc":"抽取 1~13 的随机数，数字越大攻击段数越多，每段对随机一名敌人造成相当于攻击力 100% 的梦魇伤害，最后一击必定定身 3 秒"},{"id":"poseidon","name":"波塞冬","star":5,"el":"water","atk":200,"lim":false,"skill":"海洋主宰","desc":"卷起海龙卷，对全场敌人每秒造成相当于攻击力 120% 的水冰伤害，并持续冻结敌人 8 秒"},{"id":"mecha","name":"合金机甲","star":4,"el":"mech","atk":180,"lim":false,"skill":"全弹发射","desc":"10 秒内每秒对随机一名敌人造成相当于攻击力 130% 的机械伤害，期间全队攻击间隔 -10%"},{"id":"dracula","name":"德古拉","star":5,"el":"dream","atk":200,"lim":false,"skill":"血之拥抱","desc":"吸取目标最大生命值的 30%（单次封顶攻击力 800%），造成相当于吸取量 +100% 攻击力的范围伤害"},{"id":"fairy","name":"小仙子","star":4,"el":"nature","atk":120,"lim":false,"skill":"仙灵风","desc":"小旋风触发无需冷却，伤害提升至 60%（约 +50%），击退距离 +10%，15 秒内触发概率提升至 40%"},{"id":"windwhisperer","name":"风语者","star":5,"el":"nature","atk":200,"lim":false,"skill":"风过之处","desc":"狂风持续 8 秒，每秒对全场造成相当于攻击力 60% 的自然伤害并击退 30%，被击退至起点时额外造成相当于攻击力 100% 的自然伤害"},{"id":"cowboy","name":"西部牛仔","star":5,"el":"mech","atk":200,"lim":false,"skill":"枪决","desc":"枪决攒力 5 秒，每攒力 1 秒伤害 +20%，随后射杀生命值最高的敌人；有敌人逼近城墙时立即射击，小怪直接秒杀，Boss 受相当于攻击力 500% 的机械伤害"},{"id":"meteor","name":"陨星","star":5,"el":"dream","atk":200,"lim":false,"skill":"天空陨落","desc":"召唤 10 颗流星陆续坠落，每颗随机锁定，对大范围敌人造成相当于攻击力 300% 的梦魇伤害"},{"id":"navigator","name":"航海士","star":3,"el":"water","atk":80,"lim":false,"skill":"乘风破浪","desc":"召唤巨船撞向敌人，对首个撞击的敌人及其周围大范围敌人造成相当于攻击力 300% 的水冰伤害，命中后使其减速 30% 持续 3 秒，并将其击退至起点"},{"id":"scorching","name":"炽热","star":3,"el":"fire","atk":80,"lim":false,"skill":"萤火微光","desc":"萤火微光——我方下次造成的伤害 +100%（单次提升量封顶攻击力 800%）"},{"id":"inquisitor","name":"审判官","star":4,"el":"lightning","atk":120,"lim":false,"skill":"有罪判决","desc":"有罪判决——生命值最高的敌人被判定有罪，受到的雷电伤害 +50%，每 2 秒定住 1 秒，持续 15 秒"},{"id":"raphael","name":"拉斐尔","star":5,"el":"heaven","atk":150,"lim":false,"skill":"光辉神祠","desc":"光辉神祠——立即补 3 层屏障，10 秒内全队技能冷却速度 +25%，期间每次答对全队冷却 -0.5 秒；最前方敌人定身 5 秒，并以目标为中心展开光圈，光圈内敌人移速 -30%、天穹抗性 -10%、每秒受到相当于攻击力 40% 的伤害，持续 20 秒"},{"id":"wan","name":"妄","star":5,"el":"dream","atk":240,"lim":true,"skill":"狂欢时刻","desc":"狂欢时刻 12 秒，期间禁止释放其他英雄技能，妄每 3 秒发射彩带炮弹，对大范围敌人造成相当于攻击力 350% 的梦魇伤害，Boss 额外受到 350 点真实伤害；期间答题正确延长狂欢时刻 6 秒（单次狂欢最多延长 18 秒）；作为队长入编时自身攻击力变为全队攻击力总和的 80%，技能威力 +15%"},{"id":"genie","name":"神灯","star":4,"el":"fire","atk":150,"lim":false,"skill":"灯神祈愿","desc":"20 秒内每次答题无论对错都额外获得 50 金币，期间我方全体攻击力 +15% 持续 12 秒，释放时使最前方敌人定身 5 秒"},{"id":"zhezhi","name":"折枝","star":5,"el":"nature","atk":240,"lim":true,"skill":"山寺桃花开","desc":"山寺桃花开——全场飘落花瓣 30 秒，每秒对随机 2 名敌人造成相当于攻击力 100% 的自然伤害；连续命中同一敌人时攻击间隔 -0.1 秒（最低每 0.1 秒一次），额外造成 30 点真实伤害并使其减速 30%；每累计命中 20 次，定身最前方敌人 2 秒；作为队长入编时自身攻击力变为全队攻击力总和的 70%；技能期间英雄攻击间隔 -45%、威力 +45%"},{"id":"heiran","name":"墨染","star":4,"el":"water","atk":162,"lim":false,"skill":"墨竹点染","desc":"墨竹点染——队长位英雄的技能冷却立即 -8 秒（只对队长位生效）。该技能施放后立即进入冷却。"},{"id":"mystic","name":"秘术师","star":4,"el":"dream","atk":120,"lim":false,"skill":"星辰秘法","desc":"锁定 3 名敌人，间隔 0.35 秒，伤害提升至相当于攻击力的 15%"},{"id":"suiren","name":"燧人","star":5,"el":"fire","atk":180,"lim":false,"skill":"余烬薪传","desc":"引爆全部余烬，每层对随机敌人造成相当于攻击力 40% 的火炎伤害，并为全场敌人附加 3 层着火；随后 12 秒内敌人受到的火炎伤害 +15%"},{"id":"katherine","name":"凯瑟琳","star":5,"el":"water","atk":200,"lim":false,"skill":"霜棺","desc":"封锁随机 3 名敌人 3 秒（视为冻结），冰棺碎裂造成相当于攻击力 400% 的水冰伤害；命中已冻结目标时伤害 +50%，并对周围敌人范围伤害 75%"},{"id":"diangong","name":"电工","star":3,"el":"lightning","atk":100,"lim":false,"skill":"并联回路","desc":"消耗全部电荷，向随机敌人弹射，每节 1 次，每次造成相当于攻击力 100% 的雷电伤害；对同一目标连续命中每段 +20%（单次施放上限 +60%），最后一节附加定住 1 秒"},{"id":"zhupaoshi","name":"铸炮师","star":4,"el":"fire","atk":162,"lim":false,"skill":"弹道解算","desc":"15 秒内己方攻击附带范围伤害（对目标周围敌人造成相当于攻击力 70% 的火炎伤害），全队威力 +25%，期间每 3 秒额外发射 1 发炮弹，造成相当于攻击力 180% 的火炎伤害并使目标火炎属性抗性 -20%"},{"id":"guanxing","name":"占星学徒","star":3,"el":"dream","atk":80,"lim":false,"skill":"星轨偏移","desc":"10 秒内全队技能冷却速度 +35%，期间每次答对再使全队冷却 -0.5 秒"},{"id":"shenghen","name":"圣痕骑士","star":5,"el":"heaven","atk":200,"lim":false,"skill":"圣痕解放","desc":"消耗全部屏障（最多计 5 层），对全场敌人造成相当于攻击力 70% × 层数的天穹伤害；消耗 ≥3 层时附加 2 秒定身，并立即为城墙补 1 层屏障"},{"id":"swordsman","name":"夜明","star":5,"el":"lightning","atk":180,"lim":false,"skill":"居合斩","desc":"居合斩——消耗全部剑意，对全场敌人造成相当于攻击力 110% + 35% × 层数的雷电伤害，每击杀 1 名敌人返还 10% 冷却（最多 50%）"},{"id":"shopkeeper","name":"小掌柜","star":4,"el":"heaven","atk":150,"lim":false,"skill":"金算盘·铜钱雨","desc":"金算盘·铜钱雨——撒出全部铜钱，每枚对随机 1 名敌人造成相当于攻击力 90% 的天穹伤害；铜钱满 6 枚时，全场敌人天穹抗性 -10% 持续 10 秒，并获得 30 金币"},{"id":"falconer","name":"驭鹰人","star":4,"el":"nature","atk":150,"lim":false,"skill":"鹰击长空","desc":"鹰眼·裂空一击——放鹰扑击生命最高的敌人，造成相当于攻击力 350% 的自然伤害，目标生命每低 10% 伤害 +10%（残血斩杀），击杀返还 50% 技能冷却"},{"id":"gauss","name":"高斯","star":5,"el":"heaven","atk":240,"lim":true,"skill":"世界颠覆","desc":"世界颠覆——立起支点，将全场敌人向支点牵引并定身 3 秒，随后以支点为轴对全场敌人造成相当于攻击力 380% 的天穹伤害；每消耗 1 层支点额外追加相当于攻击力 60% 的天穹伤害（最多 360%）；技能结束时为城墙补 2 层屏障"},{"id":"fengine","name":"差分机","star":4,"el":"mech","atk":162,"lim":false,"skill":"差分驱动","desc":"差分驱动——12 秒内英雄攻击间隔 -25%、我方机械伤害 +15%，期间每 3 秒额外发射 1 发炮弹，对随机敌人造成相当于攻击力 200% 的机械伤害"},{"id":"qin","name":"琴音","star":5,"el":"lightning","atk":190,"lim":false,"skill":"旧日回响","desc":"旧日回响——回放战场记忆，对全场敌人造成相当于攻击力 300% 的雷电伤害，并追加其本波已受伤害 10% 的真实伤害（单次封顶攻击力 300%）；随后 10 秒内我方雷电伤害 +15%"},{"id":"shiyiren","name":"拾遗人","star":3,"el":"mech","atk":90,"lim":false,"skill":"旧物打捞","desc":"旧物打捞——对随机 2 名敌人各造成相当于攻击力 130% 的机械伤害，并使随机 2 名队友技能冷却 -1.2 秒"},{"id":"bell","name":"北境铃音","star":5,"el":"water","atk":200,"lim":false,"skill":"霜铃诏","desc":"指定位置生成冰霜区域 4 秒，每秒造成相当于攻击力 70% 的水冰伤害并减速 40%，消散时冻结 1.5 秒"},{"id":"ecko","name":"厄科","star":5,"el":"heaven","atk":180,"lim":false,"skill":"圣墟祈颂","desc":"圣光光环，全队增伤 20% 并治愈队友，持续 5 秒"},{"id":"bamboo","name":"青竹","star":5,"el":"nature","atk":180,"lim":false,"skill":"竹月筹策","desc":"竹纹阵法，范围内敌人护甲 -30%，全队攻速提升"},{"id":"ash","name":"灰烬","star":3,"el":"fire","atk":100,"lim":false,"skill":"薪火承续","desc":"向路径投放火种，生成烈焰区域 4 秒，每秒造成相当于攻击力 55% 的火炎伤害"},{"id":"pile","name":"筑桩师","star":3,"el":"nature","atk":80,"lim":false,"skill":"岩基构筑","desc":"为周围队友附加岩石护盾：攻击 +10%、攻速 +25%，持续 5 秒"},{"id":"ranger","name":"暗夜游侠","star":4,"el":"dream","atk":150,"lim":false,"skill":"幽影淬矢","desc":"射出淬毒弩箭，爆发暗影冲击，造成相当于攻击力 45% 的梦魇伤害并减速 28%，持续 4 秒"},{"id":"bellona","name":"贝洛娜","star":4,"el":"lightning","atk":130,"lim":false,"skill":"振鼓齐鸣","desc":"擂鼓鼓舞，范围内全队攻击 +25%、攻速 +20%，持续 5 秒"},{"id":"bulwark","name":"坚垒","star":4,"el":"nature","atk":150,"lim":false,"skill":"狮吼轰击","desc":"引导火炮轰击指定区域，大范围爆破，造成相当于攻击力 120% 的自然伤害，持续 2 秒"},{"id":"liangtian","name":"量天","star":4,"el":"mech","atk":150,"lim":false,"skill":"棱晶寒矢","desc":"发射冰棱重弩，落点炸开冰晶，造成相当于攻击力 60% 的机械伤害并减速 45%，持续 3.5 秒"},{"id":"relic","name":"遗迹巡矢","star":4,"el":"mech","atk":150,"lim":false,"skill":"巡礼破魔矢","desc":"射出光箭，落点环形波纹，造成相当于攻击力 95% 的机械伤害并减速 15%，持续 2.5 秒"},{"id":"luban","name":"鲁班","star":5,"el":"mech","atk":220,"lim":true,"skill":"百机变","desc":"临时强化一名己方作战单位，机械伤害 +40%，持续 20 秒"},{"id":"lumiere","name":"卢米埃尔","star":5,"el":"lightning","atk":220,"lim":true,"skill":"影戏重演","desc":"把记录里的技能原地重放一次，按 70% 威力结算；消耗 6 帧则 100% 威力重演并保留其控制"},{"id":"palasha","name":"帕拉莎","star":5,"el":"water","atk":210,"lim":true,"skill":"碎心","desc":"自碎 1 心（不致死），全队水冰伤害 +80%、全队威力 +50%，持续 12 秒，期间每次答对延长 1.5 秒（最多 9 秒）"},{"id":"michael","name":"米迦勒","star":5,"el":"heaven","atk":185,"lim":false,"skill":"炽天之盾","desc":"城墙获得 3 层圣盾，其间受到伤害 -40%，圣盾碎裂时对全场造成 300% 天穹伤害"},{"id":"hypatia","name":"希帕蒂娅","star":5,"el":"fire","atk":185,"lim":false,"skill":"抛物线","desc":"把前中段敌人拉向顶点并造成 260% 火炎伤害，之后 6 秒内其火炎抗性 -25%"},{"id":"nightwake","name":"夜未眠","star":5,"el":"dream","atk":175,"lim":false,"skill":"彻夜","desc":"全场敌人立即 +2 层困倦，已睡眠的敌人受到 350% 梦魇伤害并延长睡眠 2 秒"},{"id":"hengji","name":"衡玑","star":5,"el":"water","atk":170,"lim":false,"skill":"玉衡","desc":"预判下一批敌人并预先施加 30% 易伤，同时让接下来 3 题高亮正确项"},{"id":"dagululu","name":"达古琉璐","star":5,"el":"heaven","atk":180,"lim":false,"skill":"深海封印","desc":"把生命值最高的敌人拖入深海 3 秒（移出战场、不可被攻击也不攻击），返回时受到其已损失生命 40% 的天穹伤害（封顶攻击力 800%）"},{"id":"xingdou","name":"星斗","star":5,"el":"lightning","atk":175,"lim":false,"skill":"七星","desc":"标记 3 名敌人 10 秒，期间我方对其伤害 +30%，每次命中积 1 层星痕，满 10 层引爆 400% 雷电伤害"},{"id":"qingdeng","name":"青灯夫人","star":5,"el":"fire","atk":170,"lim":false,"skill":"青灯照夜","desc":"点燃全部鬼火，每盏造成 150% 火炎伤害并使其恐惧 1.5 秒（沿路径倒退）"},{"id":"feixian","name":"绯弦","star":5,"el":"water","atk":175,"lim":false,"skill":"断弦","desc":"对全场造成 220% 水冰伤害，并给命中的敌人挂共鸣——其下一次受到的伤害 +80%（只生效一次）"},{"id":"baihe","name":"白鹤","star":5,"el":"water","atk":170,"lim":false,"skill":"长唳","desc":"清除全场敌人的护盾与增益、驱散我方减益，随后 8 秒内全队闪避 +35%，闪避掉的城墙伤害转化为 1 心治疗（每场最多 3 次）"},{"id":"zuchongzhi","name":"祖冲之","star":4,"el":"nature","atk":150,"lim":false,"skill":"割圆","desc":"全场敌人被割圆 5 秒，其间每次受到自然伤害额外再受 40% 真实伤害"},{"id":"shuangsheng","name":"双声","star":4,"el":"lightning","atk":145,"lim":false,"skill":"回声","desc":"对随机 2 名敌人各造成 180% 雷电伤害，若两名目标相邻则追加 120% 范围伤害"},{"id":"jiepai","name":"节拍","star":4,"el":"lightning","atk":135,"lim":false,"skill":"踩点","desc":"4 秒内每 0.5 秒对随机敌人造成 70% 雷电伤害，期间每答对 1 题额外多打 1 拍"},{"id":"layi","name":"蜡翼","star":4,"el":"heaven","atk":150,"lim":false,"skill":"近日","desc":"8 秒内自身攻击 +120%，结束时坠落对全场造成 350% 天穹伤害并清空蜡翼"},{"id":"tiexiu","name":"铁锈少女","star":4,"el":"mech","atk":150,"lim":false,"skill":"锈雨","desc":"范围内敌人受 200% 机械伤害，护甲 -30% 持续 8 秒"},{"id":"caomengshi","name":"操梦师","star":4,"el":"dream","atk":145,"lim":false,"skill":"造梦","desc":"随机 2 名敌人陷入梦境 3 秒（无法行动也不受伤害），醒来时受到 250% 梦魇伤害"},{"id":"icarus","name":"伊卡洛斯","star":4,"el":"heaven","atk":145,"lim":false,"skill":"光爆","desc":"消耗全部光，每层对随机敌人造成 40% 天穹伤害；层数 ≥8 时额外为城墙补 1 层屏障"},{"id":"pascal","name":"帕斯卡","star":4,"el":"dream","atk":150,"lim":false,"skill":"压强","desc":"对最密集的区域施加压力，范围内敌人受 180% 梦魇伤害并被压向中心"},{"id":"turing","name":"图灵","star":4,"el":"mech","atk":145,"lim":false,"skill":"停机问题","desc":"让一个敌人逻辑死锁 2 秒（无法行动也无法被选中），并对其造成 300% 伤害"},{"id":"tuoyinjia","name":"拓印家","star":4,"el":"water","atk":140,"lim":false,"skill":"覆印","desc":"把拓片覆印给全场敌人——攻高者削攻、速高者削速、血厚者削血，缓慢 8 秒"},{"id":"yaolishi","name":"药理师","star":4,"el":"nature","atk":140,"lim":false,"skill":"猛药","desc":"全队攻击 +40% 持续 10 秒，期间自身每秒 -1% 生命（是药三分毒）"},{"id":"galileo","name":"伽利略","star":4,"el":"mech","atk":150,"lim":false,"skill":"落体","desc":"对最远的 3 名敌人造成 220% 机械伤害，距离越远伤害越高（每远 10% 距离 +8%）"},{"id":"zhushike","name":"逐时者","star":4,"el":"mech","atk":135,"lim":false,"skill":"抢时","desc":"全队当前技能冷却 -20%，并获得 3 秒时间加速（冷却速度 +100%）"},{"id":"mo","name":"默","star":4,"el":"dream","atk":135,"lim":false,"skill":"噤声","desc":"全场敌人沉默 4 秒，并造成 160% 梦魇伤害"},{"id":"muheng","name":"木蘅","star":4,"el":"nature","atk":130,"lim":false,"skill":"成材","desc":"立即获得 3 层木纹，并为城墙回复 2 心"},{"id":"bopu","name":"波普","star":3,"el":"water","atk":95,"lim":false,"skill":"泡泡罩","desc":"罩住 2 名敌人 2 秒（无法行动，可被击破），击破时对周围造成 100% 水冰伤害"},{"id":"jianyingren","name":"剪影人","star":3,"el":"dream","atk":90,"lim":false,"skill":"召影","desc":"召唤 3 个影子持续 6 秒（不吃增益、不会被攻击）"},{"id":"kezishi","name":"刻字师","star":3,"el":"nature","atk":90,"lim":false,"skill":"刻铭","desc":"刻下「守」字，城墙获得 2 层屏障"},{"id":"moyaoshi","name":"魔药师","star":3,"el":"dream","atk":95,"lim":false,"skill":"毒瓶","desc":"投掷药瓶，范围内 150% 梦魇伤害并中毒 4 秒（每秒 20%）"},{"id":"penjingshi","name":"盆景师","star":3,"el":"nature","atk":90,"lim":false,"skill":"种树","desc":"种下大树阻挡 3 秒，并对周围造成 120% 自然伤害"},{"id":"tingzhuzhe","name":"停驻者","star":3,"el":"lightning","atk":85,"lim":false,"skill":"红绿灯","desc":"红灯让全场敌人停驻 2 秒，绿灯让全队技能冷却 -15%（每次施放随机）"},{"id":"xiaocaifeng","name":"小裁缝","star":3,"el":"lightning","atk":85,"lim":false,"skill":"拆甲","desc":"裁掉目标的护甲衣，护甲 -25% 持续 6 秒"},{"id":"xiubujiang","name":"修补匠","star":3,"el":"mech","atk":85,"lim":false,"skill":"急修","desc":"立即治愈全队 25% 生命，并强化 1 名队友（每场 2 次）"},{"id":"huoqishi","name":"火漆师","star":3,"el":"fire","atk":90,"lim":false,"skill":"盖章","desc":"给一个敌人盖章，封印 2 秒，受到的伤害 +25%"},{"id":"zhongbiaojiang","name":"钟表匠","star":3,"el":"mech","atk":85,"lim":false,"skill":"上弦","desc":"全队技能冷却速度 +8%，持续 5 秒"},{"id":"lingpaoyuan","name":"领跑员","star":3,"el":"lightning","atk":90,"lim":false,"skill":"冲刺","desc":"冲刺 8 秒，英雄攻击间隔 -20%"},{"id":"zhushenjiang","name":"铸神匠","star":3,"el":"fire","atk":95,"lim":false,"skill":"熔炉爆发","desc":"熔炉爆发，对范围内敌人造成 180% 火炎伤害，并治愈一名队友至满血"},{"id":"dengyuzhe","name":"灯语者","star":3,"el":"water","atk":90,"lim":false,"skill":"掌灯","desc":"点亮全部灯，每盏造成 100% 水冰伤害，被照到的敌人暴露 4 秒（受到伤害 +15%）"},{"id":"biluzhe","name":"笔录者","star":3,"el":"nature","atk":85,"lim":false,"skill":"翻页","desc":"翻页——立即换 1 道题，并排除 1 个错误选项（每场 3 次）"},{"id":"medusa","name":"美杜莎","star":4,"el":"nature","atk":165,"lim":false,"skill":"石化凝视","desc":"石化至多 3 名敌人 3 秒（石像被打碎时爆裂，范围造成 180% 自然伤害）"},{"id":"libai","name":"李白","star":5,"el":"fire","atk":250,"lim":true,"skill":"将进酒","desc":"对全场敌人造成 220% + 每层酒意 30% 的火炎伤害（放完清空酒意），并定身 2.5 秒、挂 25% 易伤 8 秒；酒意达到 6 层时倍率 ×1.4；随后 6 秒英雄攻击间隔 -25%、威力 +25%"},{"id":"huayin","name":"偶像少女","star":4,"el":"lightning","atk":155,"lim":false,"skill":"全场应援","desc":"开唱 8 秒，每秒对随机 2 名敌人造成 110% 雷电伤害，开唱瞬间给全场挂 12% 易伤 6 秒；期间全队威力 +22%、攻击间隔 -15%，每次答对延长领域 1 秒（最多 +5 秒）"},{"id":"starknight","name":"星骑士","star":3,"el":"heaven","atk":90,"lim":false,"skill":"星辉双斩","desc":"星辉双斩——对最前排敌人造成相当于攻击力 140% 的天穹伤害并定身 1.5 秒，城墙获得 1 层屏障"},{"id":"magicalgirl","name":"魔法少女","star":3,"el":"heaven","atk":90,"lim":false,"skill":"星辉祝福","desc":"星辉祝福——对全场敌人造成相当于攻击力 120% 的天穹伤害，祝福全队 5 秒内全队威力 +12%、攻击间隔 -10%"},{"id":"satan","name":"撒旦","star":4,"el":"dream","atk":155,"lim":false,"skill":"魔王黑焰","desc":"魔王黑焰——对全场敌人造成相当于攻击力 180% 的梦魇伤害，挂 25% 易伤（8 秒），黑焰灼烧 3 秒"},{"id":"qinglong","name":"青龙","star":4,"el":"water","atk":150,"lim":false,"skill":"青龙风域","desc":"青龙风域——召唤风域持续 5 秒，每秒对随机敌人造成相当于攻击力 80% 的水冰伤害，并使其减速 25%"},{"id":"cybergirl","name":"赛博少女","star":3,"el":"lightning","atk":90,"lim":false,"skill":"赛博脉冲","desc":"赛博脉冲——发射 3 枚数据弹随机打击敌人，每枚造成相当于攻击力 120% 的雷电伤害，并使其受伤 +12%（5 秒）"},{"id":"haiwang","name":"海望","star":3,"el":"water","atk":85,"lim":false,"skill":"海之祝福","desc":"海之祝福——全队攻击 +10% 并修复 8% 生命，持续 6 秒"},{"id":"chixiao","name":"赤霄","star":4,"el":"fire","atk":150,"lim":false,"skill":"焰刃重斩","desc":"焰刃重斩——突进斩向前排敌人，造成相当于攻击力 200% 的火炎伤害，破甲使其受伤 +25%（6 秒），并定身 1.2 秒"},{"id":"alice","name":"爱丽丝","star":4,"el":"dream","atk":145,"lim":false,"skill":"时滞领域","desc":"时滞领域——使全场敌人受到相当于攻击力 150% 的梦魇伤害，减速 20%（6 秒）并定身 1 秒"},{"id":"kyogenshi","name":"狂言师","star":3,"el":"dream","atk":85,"lim":false,"skill":"咒言蛊惑","desc":"咒言蛊惑——对全场敌人造成相当于攻击力 110% 的梦魇伤害，并使其受伤 +10%（6 秒）"},{"id":"binder","name":"束缚者","star":3,"el":"fire","atk":85,"lim":false,"skill":"提线束缚","desc":"提线束缚——丝线捆向前排敌人，造成相当于攻击力 130% 的火炎伤害，定身 1.2 秒并减速 20%（5 秒）"},{"id":"ruibao","name":"瑞宝","star":3,"el":"dream","atk":80,"lim":false,"skill":"黑猫守护","desc":"黑猫守护——全队攻击 +8%，并回复 1 点心力，增益持续 6 秒"},{"id":"longjun","name":"圣龙君","star":5,"el":"heaven","atk":200,"lim":false,"skill":"圣光龙冕","desc":"圣光龙冕——金龙圣光笼罩全场，造成相当于攻击力 220% 的天穹伤害，城墙获得 2 层屏障，全队攻击 +25%，增益持续 8 秒"},{"id":"jiutail","name":"樱花九尾","star":4,"el":"fire","atk":150,"lim":false,"skill":"狐魅樱吹雪","desc":"狐魅樱吹雪——折扇散开狐火魅惑最强敌人，定身 3 秒并挂 20% 易伤（8 秒），造成相当于攻击力 120% 的火炎伤害"},{"id":"leiming","name":"雷鸣骑士","star":4,"el":"lightning","atk":155,"lim":false,"skill":"奔雷贯枪","desc":"奔雷贯枪——长枪引雷狙击最强敌人，造成相当于攻击力 180% 的雷电伤害并眩晕 2 秒，雷电溅射周围敌人"},{"id":"canglong","name":"苍龙君","star":5,"el":"lightning","atk":200,"lim":false,"skill":"苍龙观星","desc":"苍龙观星——星轨笼罩全场，造成相当于攻击力 220% 的雷电伤害，全队攻击 +25%，增益持续 8 秒"},{"id":"weixiu","name":"维修学徒","star":3,"el":"mech","atk":85,"lim":false,"skill":"巧手检修","desc":"巧手检修——立即治愈全队 20% 生命"},{"id":"cuifeng","name":"翠风游侠","star":3,"el":"nature","atk":90,"lim":false,"skill":"翠风穿林","desc":"翠风穿林——对前 3 名敌人造成相当于攻击力 130% 的自然伤害"},{"id":"zhiyu","name":"治愈师","star":3,"el":"heaven","atk":80,"lim":false,"skill":"圣光愈疗","desc":"圣光愈疗——全队攻击 +10%，回复 1 点心力，增益持续 6 秒"}];
const ART_NUM = {"detective":29,"archer":25,"alchemist":688,"missionary":45,"king":40,"mermaid":43,"unicorn":57,"dragon":32,"bomber":27,"magician":41,"poseidon":48,"mecha":42,"dracula":31,"fairy":33,"windwhisperer":59,"cowboy":28,"meteor":44,"navigator":47,"scorching":51,"inquisitor":39,"raphael":50,"wan":58,"genie":36,"zhezhi":61,"heiran":38,"mystic":46,"suiren":55,"katherine":60,"diangong":30,"zhupaoshi":62,"guanxing":37,"shenghen":52,"swordsman":56,"shopkeeper":54,"falconer":34,"gauss":26,"fengine":35,"qin":49,"shiyiren":53,"bell":63,"ecko":64,"bamboo":72,"ash":67,"pile":68,"ranger":66,"bellona":69,"bulwark":65,"liangtian":71,"relic":70,"luban":763,"lumiere":367,"palasha":368,"michael":369,"hypatia":370,"nightwake":371,"hengji":372,"dagululu":373,"xingdou":374,"qingdeng":375,"feixian":376,"baihe":377,"zuchongzhi":378,"shuangsheng":379,"jiepai":380,"layi":381,"tiexiu":382,"caomengshi":383,"icarus":384,"pascal":385,"turing":386,"tuoyinjia":387,"yaolishi":388,"galileo":389,"zhushike":390,"mo":391,"muheng":392,"bopu":393,"jianyingren":394,"kezishi":395,"moyaoshi":396,"penjingshi":397,"tingzhuzhe":398,"xiaocaifeng":399,"xiubujiang":400,"huoqishi":401,"zhongbiaojiang":402,"lingpaoyuan":403,"zhushenjiang":404,"dengyuzhe":405,"biluzhe":406,"medusa":768,"libai":770,"huayin":772,"starknight":774,"magicalgirl":775,"satan":776,"qinglong":778,"cybergirl":779,"haiwang":780,"chixiao":781,"alice":782,"kyogenshi":783,"binder":784,"ruibao":785,"longjun":798,"jiutail":799,"leiming":800,"canglong":804,"weixiu":806,"cuifeng":807,"zhiyu":808};

const EL_CN = {fire:"火焰",water:"冰霜",mech:"机械",lightning:"雷电",nature:"自然",heaven:"神圣",dream:"暗影"};
const MAX_BOARD = 7, HERO_HP = 40, HAND_MAX = 10;
/* 「行动力」是唯一资源（水晶 mana 已下线）：
   v14 起每回合开始答 5 题，**行动力 = 答对题数**（0~5，至少 1 点保底，不至于整回合空过）；
   出牌花卡面点数、攻击花 1 点，共用这一个池子；用不完不累积，下回合重新给。 */
const AP_BASE = 3, AP_CAP = 5, AP_ATTACK = 1, AP_MAX = AP_CAP;
const QUIZ_N = 5, DRAW_PER_TURN = 2, QUIZ_KEY = "bc_quiz_scope_v1";
const AI_AP = 4;                 // 对手固定 4 点：相当于 5 题答对 4 题

/* 七元素各一个关键词：本作自造的一套名号，一卡一词，卡面 tag + 悬停说明即全部规则 */
const KW = {
  charge:{name:"疾袭",text:"入场当回合就能出手"},
  taunt:{name:"护阵",text:"对手必须先解掉它，才能打到你的英雄"},
  shield:{name:"圣佑",text:"替你挡下一次伤害，然后碎掉"},
  freeze:{name:"霜缚",text:"锁住一个敌方随从，它下回合不能出手"},
  zap:{name:"雷动",text:"出场时对随机一个敌方随从造成伤害",tag:function(n){ return "雷动 " + n; }},
  fear:{name:"丧胆",text:"出场时随机一个敌方随从攻击力降低",tag:function(n){ return "丧胆 -" + n; }},
  bones:{name:"遗响",text:"阵亡时召唤一个 1/1 齿轮"}
};
const EL_KW = {fire:"charge",water:"freeze",nature:"taunt",lightning:"zap",mech:"bones",heaven:"shield",dream:"fear"};
const EL_ORDER = ["fire","water","nature","lightning","mech","heaven","dream"];

/* ---------- 七位英雄 ----------
   一人一个元素亲和 + 一个独有技能。技能与出牌抢同一条行动力（每回合限一次，费用 1~3 点），
   所以「答对得多」不只是能出更贵的牌，还能多放一次技能——行动力终于有了第二个出口。 */
/* ---------- v17：111 位英雄，一人一个独有技能 ----------
   技能名就是这位英雄在《边境守城》里的原技能名；效果照它原技能描述改写成回合制的「原子」：
   打随从（最高攻/最低攻/随机几个/全场）、直击、霜缚、削攻、圣佑、召唤、加身板、抽牌、回行动力。
   111 位英雄的原子组合互不相同；面板/英雄条/帮助里显示的文案由 fxText() 用同一份原子数据生成，
   所以界面上写的和代码里做的永远一致。费用按星级 1~3 点，每回合限用一次，和出牌共用行动力。 */
const HERO_COST = { 3: 1, 4: 2, 5: 3 };
const SKILL_FX = {
  detective:[{"k":"draw","n":1}],
  archer:[{"k":"dmg","t":"rand","n":1,"c":2}],
  alchemist:[{"k":"dmg","t":"all","n":1},{"k":"ap","n":1}],
  missionary:[{"k":"heal","n":4}],
  navigator:[{"k":"dmg","t":"all","n":1},{"k":"dmg","t":"top","n":1}],
  scorching:[{"k":"buff","t":"all","a":1,"h":1}],
  diangong:[{"k":"dmg","t":"rand","n":1,"c":2},{"k":"dmg","t":"rand","n":1,"c":1}],
  guanxing:[{"k":"draw","n":1},{"k":"ap","n":1}],
  shiyiren:[{"k":"dmg","t":"rand","n":1,"c":2},{"k":"draw","n":1}],
  ash:[{"k":"dmg","t":"all","n":1}],
  pile:[{"k":"shield"},{"k":"buff","t":"all","a":0,"h":1}],
  bopu:[{"k":"freeze","c":2},{"k":"dmg","t":"rand","n":1,"c":1}],
  jianyingren:[{"k":"summon","a":1,"h":1,"c":2}],
  kezishi:[{"k":"shield"},{"k":"shield"}],
  moyaoshi:[{"k":"dmg","t":"all","n":1},{"k":"wane","t":"top","n":1}],
  penjingshi:[{"k":"summon","a":2,"h":2,"taunt":true},{"k":"dmg","t":"all","n":1}],
  tingzhuzhe:[{"k":"freeze","c":1},{"k":"draw","n":1}],
  xiaocaifeng:[{"k":"wane","t":"top","n":2}],
  xiubujiang:[{"k":"heal","n":3},{"k":"buff","t":"left","a":1,"h":1}],
  huoqishi:[{"k":"freeze","c":1},{"k":"wane","t":"top","n":1}],
  zhongbiaojiang:[{"k":"draw","n":1},{"k":"buff","t":"all","a":0,"h":1}],
  lingpaoyuan:[{"k":"buff","t":"all","a":1,"h":0}],
  zhushenjiang:[{"k":"dmg","t":"all","n":1},{"k":"heal","n":2}],
  dengyuzhe:[{"k":"dmg","t":"all","n":1},{"k":"wane","t":"all","n":1}],
  biluzhe:[{"k":"draw","n":2}],
  starknight:[{"k":"dmg","t":"top","n":2},{"k":"shield"}],
  magicalgirl:[{"k":"dmg","t":"all","n":1},{"k":"buff","t":"all","a":1,"h":1}],
  cybergirl:[{"k":"dmg","t":"rand","n":1,"c":3},{"k":"wane","t":"rand","n":1}],
  haiwang:[{"k":"buff","t":"all","a":1,"h":1},{"k":"heal","n":2}],
  kyogenshi:[{"k":"dmg","t":"all","n":1},{"k":"wane","t":"rand","n":1}],
  binder:[{"k":"dmg","t":"top","n":1},{"k":"freeze","c":1}],
  ruibao:[{"k":"buff","t":"all","a":1,"h":1},{"k":"heal","n":1}],
  weixiu:[{"k":"heal","n":3},{"k":"buff","t":"all","a":0,"h":1}],
  cuifeng:[{"k":"dmg","t":"rand","n":1,"c":3}],
  zhiyu:[{"k":"buff","t":"all","a":1,"h":0},{"k":"heal","n":2}],
  king:[{"k":"heal","n":2},{"k":"shield"},{"k":"face","n":1}],
  unicorn:[{"k":"buff","t":"all","a":1,"h":1},{"k":"draw","n":1}],
  bomber:[{"k":"dmg","t":"rand","n":1,"c":3},{"k":"face","n":1}],
  magician:[{"k":"dmg","t":"rand","n":1,"c":2},{"k":"freeze","c":1}],
  mecha:[{"k":"dmg","t":"rand","n":2,"c":2},{"k":"buff","t":"all","a":1,"h":0}],
  fairy:[{"k":"dmg","t":"rand","n":1,"c":2},{"k":"buff","t":"all","a":1,"h":0}],
  inquisitor:[{"k":"dmg","t":"top","n":1},{"k":"freeze","c":1},{"k":"wane","t":"top","n":1}],
  genie:[{"k":"ap","n":1},{"k":"freeze","c":1},{"k":"buff","t":"all","a":1,"h":0}],
  heiran:[{"k":"draw","n":1},{"k":"buff","t":"all","a":1,"h":1}],
  mystic:[{"k":"dmg","t":"rand","n":1,"c":3},{"k":"draw","n":1}],
  zhupaoshi:[{"k":"dmg","t":"all","n":1},{"k":"buff","t":"all","a":1,"h":0},{"k":"wane","t":"rand","n":1}],
  shopkeeper:[{"k":"dmg","t":"rand","n":1,"c":3},{"k":"ap","n":1}],
  falconer:[{"k":"dmg","t":"top","n":3},{"k":"dmg","t":"low","n":1}],
  fengine:[{"k":"dmg","t":"rand","n":2,"c":1},{"k":"buff","t":"all","a":1,"h":0}],
  ranger:[{"k":"dmg","t":"top","n":1},{"k":"wane","t":"top","n":2}],
  bellona:[{"k":"buff","t":"all","a":2,"h":1}],
  bulwark:[{"k":"dmg","t":"all","n":2}],
  liangtian:[{"k":"dmg","t":"top","n":1},{"k":"freeze","c":1},{"k":"wane","t":"all","n":1}],
  relic:[{"k":"dmg","t":"rand","n":1,"c":2},{"k":"wane","t":"all","n":1}],
  zuchongzhi:[{"k":"dmg","t":"all","n":1},{"k":"wane","t":"all","n":2}],
  shuangsheng:[{"k":"dmg","t":"rand","n":2,"c":2}],
  jiepai:[{"k":"dmg","t":"rand","n":1,"c":3},{"k":"dmg","t":"rand","n":1,"c":1}],
  layi:[{"k":"buff","t":"left","a":2,"h":2},{"k":"dmg","t":"all","n":1}],
  tiexiu:[{"k":"dmg","t":"all","n":2},{"k":"wane","t":"all","n":1}],
  caomengshi:[{"k":"freeze","c":1},{"k":"dmg","t":"rand","n":2,"c":2}],
  icarus:[{"k":"dmg","t":"rand","n":1,"c":3},{"k":"shield"}],
  pascal:[{"k":"dmg","t":"all","n":2},{"k":"wane","t":"rand","n":1}],
  turing:[{"k":"dmg","t":"top","n":2},{"k":"freeze","c":1}],
  tuoyinjia:[{"k":"wane","t":"all","n":1},{"k":"dmg","t":"all","n":1},{"k":"freeze","c":1}],
  yaolishi:[{"k":"buff","t":"all","a":2,"h":1},{"k":"heal","n":1}],
  galileo:[{"k":"dmg","t":"rand","n":2,"c":2},{"k":"dmg","t":"low","n":1}],
  zhushike:[{"k":"draw","n":1},{"k":"ap","n":1},{"k":"buff","t":"all","a":1,"h":0}],
  mo:[{"k":"freeze","c":2},{"k":"dmg","t":"all","n":1}],
  muheng:[{"k":"heal","n":2},{"k":"buff","t":"left","a":1,"h":2}],
  medusa:[{"k":"freeze","c":2},{"k":"dmg","t":"all","n":2}],
  huayin:[{"k":"dmg","t":"rand","n":2,"c":2},{"k":"wane","t":"all","n":1},{"k":"buff","t":"all","a":1,"h":0}],
  chixiao:[{"k":"dmg","t":"top","n":2},{"k":"wane","t":"top","n":1}],
  alice:[{"k":"dmg","t":"all","n":1},{"k":"freeze","c":1},{"k":"wane","t":"all","n":1}],
  satan:[{"k":"dmg","t":"all","n":2},{"k":"wane","t":"all","n":1},{"k":"face","n":1}],
  qinglong:[{"k":"dmg","t":"rand","n":2,"c":2},{"k":"wane","t":"all","n":1},{"k":"dmg","t":"face","n":1}],
  jiutail:[{"k":"dmg","t":"top","n":1},{"k":"freeze","c":1},{"k":"wane","t":"top","n":2}],
  leiming:[{"k":"dmg","t":"top","n":2},{"k":"freeze","c":1},{"k":"dmg","t":"rand","n":1,"c":1}],
  mermaid:[{"k":"dmg","t":"top","n":2},{"k":"freeze","c":2}],
  dragon:[{"k":"dmg","t":"all","n":3},{"k":"dmg","t":"top","n":1}],
  poseidon:[{"k":"dmg","t":"all","n":2},{"k":"freeze","c":1},{"k":"face","n":1}],
  dracula:[{"k":"dmg","t":"top","n":3},{"k":"heal","n":3}],
  windwhisperer:[{"k":"dmg","t":"all","n":3},{"k":"wane","t":"all","n":1}],
  cowboy:[{"k":"dmg","t":"top","n":4}],
  meteor:[{"k":"dmg","t":"all","n":3},{"k":"dmg","t":"rand","n":1,"c":2}],
  raphael:[{"k":"heal","n":3},{"k":"shield"},{"k":"dmg","t":"all","n":1},{"k":"freeze","c":1}],
  wan:[{"k":"dmg","t":"all","n":2},{"k":"face","n":2}],
  zhezhi:[{"k":"dmg","t":"rand","n":2,"c":2},{"k":"dmg","t":"face","n":1},{"k":"wane","t":"all","n":1}],
  suiren:[{"k":"dmg","t":"rand","n":1,"c":3},{"k":"wane","t":"all","n":2}],
  katherine:[{"k":"dmg","t":"all","n":2},{"k":"freeze","c":2}],
  shenghen:[{"k":"dmg","t":"all","n":2},{"k":"freeze","c":1},{"k":"shield"}],
  swordsman:[{"k":"dmg","t":"all","n":3},{"k":"dmg","t":"top","n":1},{"k":"heal","n":1}],
  gauss:[{"k":"dmg","t":"all","n":3},{"k":"freeze","c":1},{"k":"shield"}],
  qin:[{"k":"dmg","t":"all","n":2},{"k":"face","n":1},{"k":"wane","t":"all","n":1}],
  bell:[{"k":"dmg","t":"all","n":1},{"k":"freeze","c":2},{"k":"wane","t":"all","n":1}],
  ecko:[{"k":"heal","n":3},{"k":"buff","t":"all","a":2,"h":1}],
  bamboo:[{"k":"wane","t":"all","n":2},{"k":"buff","t":"all","a":1,"h":1}],
  luban:[{"k":"buff","t":"left","a":2,"h":2},{"k":"summon","a":2,"h":2}],
  lumiere:[{"k":"dmg","t":"all","n":2},{"k":"draw","n":1},{"k":"freeze","c":1}],
  palasha:[{"k":"buff","t":"all","a":2,"h":2},{"k":"face","n":1}],
  michael:[{"k":"shield"},{"k":"heal","n":3},{"k":"dmg","t":"all","n":1},{"k":"face","n":1}],
  hypatia:[{"k":"dmg","t":"all","n":2},{"k":"wane","t":"all","n":2},{"k":"dmg","t":"face","n":1}],
  nightwake:[{"k":"freeze","c":2},{"k":"dmg","t":"all","n":2},{"k":"face","n":1}],
  hengji:[{"k":"draw","n":1},{"k":"ap","n":1},{"k":"wane","t":"all","n":1}],
  dagululu:[{"k":"dmg","t":"top","n":3},{"k":"freeze","c":1},{"k":"face","n":1}],
  xingdou:[{"k":"dmg","t":"rand","n":1,"c":3},{"k":"wane","t":"all","n":1},{"k":"dmg","t":"face","n":1}],
  qingdeng:[{"k":"dmg","t":"all","n":2},{"k":"face","n":1},{"k":"freeze","c":1}],
  feixian:[{"k":"dmg","t":"all","n":2},{"k":"wane","t":"all","n":2}],
  baihe:[{"k":"heal","n":3},{"k":"shield"},{"k":"draw","n":1},{"k":"wane","t":"all","n":1}],
  libai:[{"k":"dmg","t":"all","n":3},{"k":"wane","t":"all","n":1},{"k":"face","n":1}],
  longjun:[{"k":"dmg","t":"all","n":2},{"k":"shield"},{"k":"buff","t":"all","a":1,"h":1}],
  canglong:[{"k":"dmg","t":"all","n":2},{"k":"buff","t":"all","a":2,"h":1}]
}


/* 把原子翻译成中文，一句话说清这个技能到底做什么（空场会改直击，单独补一句） */
function fxText(fx){
  const parts = [];
  let hitMinion = false;
  fx.forEach(function(a){
    if(a.k === "dmg"){
      hitMinion = true;
      if(a.t === "all") parts.push("打全体敌方随从各 " + a.n + " 点");
      else if(a.t === "rand") parts.push("随机打 " + (a.c || 1) + " 个敌方随从各 " + a.n + " 点");
      else if(a.t === "low") parts.push("打攻击最低的敌方随从 " + a.n + " 点");
      else parts.push("打攻击最高的敌方随从 " + a.n + " 点");
    }else if(a.k === "face") parts.push("直击 " + a.n + " 点");
    else if(a.k === "heal") parts.push("自己回 " + a.n + " 点生命");
    else if(a.k === "shield") parts.push("给最左的随从一层圣佑");
    else if(a.k === "summon") parts.push("召唤 " + a.a + "/" + a.h + (a.taunt ? " 护阵" : "") + ((a.c || 1) > 1 ? " × " + a.c : "") + " 随从");
    else if(a.k === "buff") parts.push((a.t === "all" ? "全体友方随从" : "最左的友方随从") + " +" + a.a + "/+" + a.h);
    else if(a.k === "wane") parts.push((a.t === "all" ? "全体敌方随从" : a.t === "rand" ? "随机一个敌方随从" : "攻击最高的敌方随从") + " -" + a.n + " 攻");
    else if(a.k === "freeze") parts.push("霜缚 " + (a.c || 1) + " 个敌方随从");
    else if(a.k === "draw") parts.push("抽 " + a.n + " 张");
    else if(a.k === "ap") parts.push("立刻回 " + a.n + " 点行动力");
  });
  let out = parts.join("，") || "没有目标，只是亮个相";
  if(hitMinion) out += "（对手场上没人时改直击）";
  return out;
}

/* 面板/英雄条上的短标签（一句话塞得下） */
function fxShort(fx){
  return fx.map(function(a){
    if(a.k === "dmg") return a.t === "all" ? "全场 -" + a.n : (a.t === "rand" ? "随机 " + (a.c||1) + " 个各 -" + a.n : (a.t === "low" ? "最弱 -" + a.n : "最高攻 -" + a.n));
    if(a.k === "face") return "直击 " + a.n;
    if(a.k === "heal") return "回 " + a.n + " 血";
    if(a.k === "shield") return "圣佑";
    if(a.k === "summon") return "召 " + a.a + "/" + a.h + (a.taunt ? " 护阵" : "");
    if(a.k === "buff") return (a.t === "all" ? "全体 " : "最左 ") + "+" + a.a + "/+" + a.h;
    if(a.k === "wane") return (a.t === "all" ? "全体削 " + a.n + " 攻" : "削 " + a.n + " 攻");
    if(a.k === "freeze") return "霜缚 " + (a.c || 1);
    if(a.k === "draw") return "抽 " + a.n;
    if(a.k === "ap") return "回 " + a.n + " 点";
    return "";
  }).filter(Boolean).join(" · ");
}

const HERO_LIST = HEROES.map(function(h){
  const star = h.star | 0;
  const fx = SKILL_FX[h.id] || [{ k:"dmg", t:"top", n:1 }];
  return {
    id: h.id, name: h.name, el: h.el, art: ART_NUM[h.id] || 0,
    star: star, atk: h.atk | 0, lim: !!h.lim,
    skill: { name: h.skill || "天赋", cost: HERO_COST[star] || 2, fx: fx, txt: fxText(fx), short: fxShort(fx) }
  };
});
let PLAYER_HERO = null;
function heroById(id){
  for(let i=0;i<HERO_LIST.length;i++) if(HERO_LIST[i].id === id) return HERO_LIST[i];
  return HERO_LIST[0];
}
function skillText(hero){ return hero && hero.skill ? (hero.skill.txt || "") : ""; }
function pickFoeHero(){
  const mine = PLAYER_HERO ? PLAYER_HERO.id : null;
  const pool = HERO_LIST.filter(function(h){ return h.id !== mine; });
  return pool[Math.floor(Math.random()*pool.length)] || HERO_LIST[0];
}

let G = null;
let TUT = null;
let PLAYER_DECK = null;   // 由外壳（meta.js）注入的 30 张牌组
let uidSeq = 0;

/* ---------- 数值派生（与 v1 一致） ---------- */
function derive(h){
  let cost;
  if(h.lim) cost = 5;
  else if(h.star === 3) cost = h.atk <= 85 ? 1 : 2;
  else if(h.star === 4) cost = 3;
  else cost = 4;
  const atk  = Math.max(1, Math.min(8, Math.round(h.atk / 35)));
  const hp   = cost + 1;
  return { cost, atk, hp, maxHp: hp };
}

function shuffle(a){
  for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); const t=a[i]; a[i]=a[j]; a[j]=t; }
  return a;
}

function makeCard(h){
  const d = derive(h);
  return { uid: ++uidSeq, hid:h.id, name:h.name, el:h.el, star:h.star,
           skill:h.skill, desc:h.desc, kw:EL_KW[h.el]||null,
           side:null, cost:d.cost, atk:d.atk, hp:d.hp, maxHp:d.maxHp,
           canAttack:false, frozen:false, shield:false, taunt:!!(EL_KW[h.el]==="taunt") };
}

function makeGear(){
  return { uid: ++uidSeq, hid:"token_gear", name:"齿轮", el:"mech", star:0,
           skill:"残骸", desc:"", kw:null, token:true,
           side:null, cost:0, atk:1, hp:1, maxHp:1,
           canAttack:false, frozen:false, shield:false, taunt:false };
}

/* 雷动 / 遗响数值：五星牌的效果更重 */
function buzzNum(c){ return c.star >= 5 ? 2 : 1; }

/* ---------- 开局 ---------- */
/* 5 题 → 行动力：答对几题就是几点，0 对保底 1 点 */
function apOfQuiz(ok){
  return Math.min(AP_CAP, Math.max(1, ok|0));
}

function mkPlayer(side){
  let pool;
  if(side === 0 && PLAYER_DECK && PLAYER_DECK.length){
    pool = PLAYER_DECK.map(function(h){ return Object.assign({},h); });
  }else{
    pool = shuffle(HEROES.map(function(h){ return Object.assign({},h); })).slice(0, 30);
  }
  return { side, name: side===0 ? "你" : "对手", hp:HERO_HP, ap:0, fatigue:0,
           deck: shuffle(pool), hand:[], board:[],
           hero: side===0 ? (PLAYER_HERO || HERO_LIST[0]) : pickFoeHero(),
           skillUsed:false };
}

/* 由外壳发起对局：list 是 30 个英雄原型（可重复），tut=true 先进教学局 */
function startBattle(list, tut, heroId){
  if(heroId) PLAYER_HERO = heroById(heroId);
  PLAYER_DECK = (list && list.length) ? list.map(function(h){ return Object.assign({},h); }) : null;
  newGame(!!tut);
}

function newGame(tut){
  QUIZ.on = false; QUIZ.lock = false; QUIZ.seen = {};
  const qm = document.getElementById("quiz");
  if(qm) qm.classList.remove("show");
  G = { p:[mkPlayer(0), mkPlayer(1)], turn:0, turnCount:0, over:false,
        phase:"mulligan", selected:null, log:[], mgSel:{}, tut:!!tut };
  if(tut){ setupTutorial(); return; }
  TUT = null;
  for(let i=0;i<3;i++) drawCard(0, true);
  for(let i=0;i<4;i++) drawCard(1, true);   // 后手多一张起手牌
  log("对局开始：你先手，可换掉不顺手的起手牌");
  render();
  openMulligan();
}

function drawCard(side, silent){
  const p = G.p[side];
  if(p.deck.length === 0){
    p.fatigue += 1;
    p.hp -= p.fatigue;
    if(!silent){ log((side===0 ? "我方" : "对手") + " 牌库抽空，力竭 -" + p.fatigue + " 生命"); toast("力竭 -" + p.fatigue); }
    checkWin();
    return false;
  }
  const h = p.deck.pop();
  if(p.hand.length >= HAND_MAX){
    if(!silent){ log((side===0 ? "我方" : "对手") + " 手牌已满，" + h.name + " 被爆掉"); }
    return false;
  }
  p.hand.push(makeCard(h));
  if(side === 0 && !silent) SFX.play("draw");
  return true;
}

function startTurn(side){
  const p = G.p[side];
  p.skillUsed = false;                                       // 英雄技能每回合恢复一次
  p.board.forEach(function(m){
    m.acted = false;                                        // 新回合：行动力恢复
    if(m.frozen){ m.frozen = false; m.canAttack = false; }   // 霜缚：这一回合不能动，下回合解冻
    else { m.canAttack = true; }
  });
  for(let d = 0; d < DRAW_PER_TURN; d++) drawCard(side, false);
  /* 行动力：我方先答 5 题，答完按答对数结算（答完才进 play 相位）；对手固定 4 点 */
  if(side === 0){
    p.ap = 0;
    if(TUT && TUT.on){ p.ap = AP_CAP; }
    else { quizBegin(); }
  }else{
    p.ap = AI_AP;                        // 对手相当于 5 题答对 4 题
    log("对手行动力 " + p.ap + "/" + AP_CAP);
  }
  /* 第一次轮到自己、场上有随从时，教一次“行动力”怎么读（每局仅一次，教学局不打扰） */
  if(side === 0 && !G.actTip && !(TUT && TUT.on) && p.board.length){
    G.actTip = true;
    setTimeout(function(){
      if(G.over || G.turn !== 0) return;
      toast("行动力 " + p.ap + "/" + AP_CAP + "：出牌花卡面点数、攻击花 1 点｜场上亮绿边的随从这回合还能打 " + p.board.filter(function(m){ return m.canAttack; }).length + " 次");
    }, 1000);
  }
}

/* ---------- 出牌 / 召唤 ---------- */
function playCard(side, idx){
  const p = G.p[side];
  const c = p.hand[idx];
  if(!c || G.over || G.phase !== "play") return false;
  if(c.cost > p.ap) return false;
  if(p.board.length >= MAX_BOARD){ toast("场上最多 " + MAX_BOARD + " 个随从"); return false; }
  p.ap -= c.cost;
  p.hand.splice(idx,1);
  SFX.play("play");
  summon(side, c);
  return true;
}

function summon(side, c){
  c.side = side;
  c.canAttack = (c.kw === "charge");
  c.acted = false;
  if(c.kw === "shield") c.shield = true;
  if(c.kw === "taunt") c.taunt = true;
  G.p[side].board.push(c);
  SFX.play("summon");
  log((side===0 ? "我方" : "对手") + " 召唤 " + c.name + " " + c.atk + "/" + c.hp + (c.kw ? "（" + KW[c.kw].name + "）" : ""));
  battlecry(c, side);
}

function battlecry(c, side){
  if(G.over) return;
  const foeSide = 1 - side;
  const foe = G.p[foeSide];
  if(c.kw === "freeze"){
    const alive = foe.board.filter(function(m){ return m.hp > 0; });
    if(!alive.length) return;
    const t = alive[Math.floor(Math.random()*alive.length)];
    t.frozen = true;
    log("霜缚：" + t.name + " 下回合无法出手");
  }else if(c.kw === "zap"){
    const alive = foe.board.filter(function(m){ return m.hp > 0; });
    if(!alive.length) return;
    const t = alive[Math.floor(Math.random()*alive.length)];
    const n = buzzNum(c);
    if(t.shield){ t.shield = false; log("电击击碎 " + t.name + " 的圣佑"); }
    else { t.hp -= n; log("电击：" + t.name + " -" + n); }
    cleanup(foeSide);
  }else if(c.kw === "fear"){
    const alive = foe.board.filter(function(m){ return m.hp > 0; });
    if(!alive.length) return;
    const t = alive[Math.floor(Math.random()*alive.length)];
    const n = buzzNum(c);
    t.atk = Math.max(0, t.atk - n);
    log("削弱：" + t.name + " 攻击 -" + n);
  }
  checkWin();
}

/* ---------- 英雄技能 ---------- */
function topAtkMinion(side){
  const arr = G.p[side].board.filter(function(m){ return m.hp > 0; });
  if(!arr.length) return null;
  return arr.slice().sort(function(a,b){ return (b.atk - a.atk) || (b.hp - a.hp); })[0];
}

function damageMinion(m, n){
  if(m.shield){ m.shield = false; return { dealt:0, broke:true }; }
  m.hp -= n;
  return { dealt:n, broke:false };
}

function makeSapling(){
  return { uid: ++uidSeq, hid:"token_sapling", name:"树苗", el:"nature", star:0,
           skill:"", desc:"", kw:"taunt", token:true, artNum:0,
           side:null, cost:0, atk:2, hp:2, maxHp:2,
           canAttack:false, frozen:false, shield:false, taunt:true };
}

function flashBar(side, cls){
  const el = $(side === 0 ? "myBar" : "enemyBar");
  if(!el || !el.classList) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  setTimeout(function(){ el.classList.remove(cls); }, 620);
}

function useSkill(side){
  const p = G.p[side];
  if(!p || !p.hero || G.over) return false;
  if(G.phase !== "play" || G.turn !== side){
    if(side === 0) toast("现在还不能放技能：等你的回合、答完题进入出牌阶段");
    return false;
  }
  const h = p.hero, sk = h.skill, cost = sk.cost;
  if(p.skillUsed){
    if(side === 0){ toast("「" + sk.name + "」这回合已经用过了，下回合自动恢复"); flashChip("warn"); }
    return false;
  }
  if((p.ap|0) < cost){
    if(side === 0){ toast("行动力不够：放「" + sk.name + "」要 " + cost + " 点，现在只剩 " + (p.ap|0) + " 点"); flashChip("warn"); }
    return false;
  }
  p.ap -= cost;
  p.skillUsed = true;
  SFX.play("skill");

  const foeSide = 1 - side, foe = G.p[foeSide];
  const rgb = EL_RGB[h.el] || "210,210,210";
  const who = side === 0 ? "我方" : "对手";
  const tag = "「" + sk.name + "」";
  const hits = [];          // 对随从的伤害，最后一起结算
  let face = 0;
  const lines = [];

  const alive = function(){ return foe.board.filter(function(m){ return m.hp > 0; }); };
  const pick = function(how, cnt){
    const arr = alive();
    if(!arr.length) return [];
    if(how === "top") return arr.slice().sort(function(x,y){ return (y.atk - x.atk) || (y.hp - x.hp); }).slice(0, cnt || 1);
    if(how === "low") return arr.slice().sort(function(x,y){ return (x.atk - y.atk) || (x.hp - y.hp); }).slice(0, cnt || 1);
    const s2 = arr.slice();
    for(let i=s2.length-1;i>0;i--){ const j = Math.floor(Math.random()*(i+1)); const t = s2[i]; s2[i] = s2[j]; s2[j] = t; }
    return s2.slice(0, Math.min(cnt || 1, s2.length));
  };

  (sk.fx || []).forEach(function(a){
    if(a.k === "dmg"){
      if(a.t === "all"){
        const arr = alive();
        if(!arr.length){ face += a.n; return; }
        arr.forEach(function(m){ hits.push({ m:m, n:a.n }); });
        lines.push("全场随从各 -" + a.n);
      }else{
        const arr = pick(a.t, a.t === "rand" ? (a.c || 1) : 1);
        if(!arr.length){ face += a.n; return; }
        arr.forEach(function(m){ hits.push({ m:m, n:a.n }); });
        lines.push(arr.map(function(m){ return m.name; }).join("、") + " -" + a.n);
      }
    }else if(a.k === "face"){
      face += a.n;
    }else if(a.k === "heal"){
      const before = p.hp;
      p.hp = Math.min(HERO_HP, p.hp + a.n);
      if(p.hp > before){ SFX.play("heal"); lines.push("回复 " + (p.hp - before) + " 点生命"); }
      else lines.push("生命已满，这口治疗没吃上");
    }else if(a.k === "shield"){
      const m = p.board[0];
      if(m && !m.shield){ m.shield = true; lines.push(m.name + " 获得圣佑"); }
      else if(!m) lines.push("场上没随从，圣佑没目标");
    }else if(a.k === "summon"){
      let made = 0;
      for(let i=0;i<(a.c || 1);i++){
        if(p.board.length >= MAX_BOARD) break;
        p.board.push({ uid: ++uidSeq, hid:"token_call", name:"召物", el:h.el, star:0,
                       skill:"", desc:"", kw:null, token:true, artNum:0, side:side,
                       cost:0, atk:a.a, hp:a.h, maxHp:a.h, canAttack:false, frozen:false,
                       shield:false, taunt:!!a.taunt });
        made++;
      }
      if(made) lines.push("召唤 " + made + " 个 " + a.a + "/" + a.h + (a.taunt ? " 护阵" : ""));
      else lines.push("场上满了，召唤没地方落");
    }else if(a.k === "buff"){
      const arr = a.t === "all" ? p.board.slice() : p.board.slice(0, 1);
      if(!arr.length) lines.push("场上没随从，加成没目标");
      arr.forEach(function(m){ m.atk += a.a; m.hp += a.h; m.maxHp += a.h; });
      if(arr.length) lines.push((a.t === "all" ? "全体随从" : "最左随从") + " +" + a.a + "/+" + a.h);
    }else if(a.k === "wane"){
      const arr = a.t === "all" ? alive() : pick(a.t === "rand" ? "rand" : "top", 1);
      arr.forEach(function(m){ m.atk = Math.max(0, m.atk - a.n); });
      if(arr.length) lines.push(arr.map(function(m){ return m.name; }).join("、") + " 攻击 -" + a.n);
    }else if(a.k === "freeze"){
      const arr = pick("top", a.c || 1);
      arr.forEach(function(m){ m.frozen = true; m.canAttack = false; });
      if(arr.length) lines.push("霜缚 " + arr.map(function(m){ return m.name; }).join("、"));
    }else if(a.k === "draw"){
      for(let i=0;i<a.n;i++) drawCard(side, false);
      lines.push("抽 " + a.n + " 张");
    }else if(a.k === "ap"){
      p.ap = Math.min(AP_MAX + 2, (p.ap|0) + a.n);
      lines.push("回 " + a.n + " 点行动力");
    }
  });

  const broke = [];
  hits.forEach(function(x){ const r = damageMinion(x.m, x.n); if(r.broke) broke.push(x.m.name); });
  if(face > 0) foe.hp -= face;
  log(who + tag + "：" + (lines.length ? lines.join("，") : "没有目标"));
  if(broke.length) log(broke.join("、") + " 的圣佑碎了");
  if(face > 0) log(who + tag + " 直击：" + foe.name + " -" + face + " 生命");

  cleanup(foeSide);
  checkWin();
  if(!G.over){
    const seen = {};
    hits.forEach(function(x){
      if(seen[x.m.uid]) return;
      seen[x.m.uid] = 1;
      FX.push({ srcSide:side, srcUid:null, tgtSide:foeSide, tgtUid:x.m.uid,
                tgtRect:FX.rectOf(foeSide, x.m.uid), dmgT:x.n, dmgS:0, color:rgb });
    });
    if(face > 0){
      const barId = foeSide === 0 ? "myBar" : "enemyBar";
      const barEl = $(barId);
      FX.push({ srcSide:side, srcUid:null, tgtSide:foeSide, tgtUid:null, tgtRect:null,
                heroBar:barId, heroRect:barEl ? barEl.getBoundingClientRect() : null,
                dmgT:face, dmgS:0, color:rgb });
    }
    flashBar(side, "va-skill");
  }
  tutFire("skill");
  render();
  return true;
}

/* ---------- 攻击 ---------- */
function tauntGate(targetSide){
  return !G.p[targetSide].board.some(function(m){ return m.taunt && m.hp > 0; });
}

function canTargetMinion(targetSide, c){
  if(!c) return false;
  if(tauntGate(targetSide)) return true;
  return !!c.taunt;
}

function attack(att, targetSide, target){
  if(G.over || !att || !att.canAttack || att.frozen) return false;
  const foe = G.p[targetSide];
  if(!target && !tauntGate(targetSide)){ toast("必须先攻击护阵随从"); return false; }
  const owner = G.p[att.side];
  if(!owner || owner.ap <= 0){
    if(att.side === 0){ toast("行动力用完了：出手要 1 点，下回合答题还能拿 3~5 点"); flashChip("warn"); }
    return false;
  }
  owner.ap -= 1;
  SFX.play("swing");
  att.canAttack = false;
  att.acted = true;
  /* 演出取样：必须在状态变更前记下坐标 */
  const srcRect = FX.rectOf(att.side, att.uid);
  const tgtRect = target ? FX.rectOf(targetSide, target.uid) : null;
  /* 记下被打者的卡面快照：它随即会被 cleanup 从 DOM 里删掉，阵亡撕裂要用 */
  const tgtEl = (target && FX.node) ? FX.node(targetSide, target.uid) : null;
  let tgtHtml = null, tgtCw = "";
  if(tgtEl && tgtEl.outerHTML){
    tgtHtml = tgtEl.outerHTML;
    try{ tgtCw = getComputedStyle(tgtEl).getPropertyValue("--cw").trim(); }catch(e){}
  }
  const heroBarId = targetSide === 0 ? "myBar" : "enemyBar";
  const heroBarEl = target ? null : $(heroBarId);
  const heroRect = (heroBarEl && typeof heroBarEl.getBoundingClientRect === "function") ? heroBarEl.getBoundingClientRect() : null;
  const dmgToTarget = target ? (target.shield ? 0 : att.atk) : att.atk;
  const dmgToAtt = target ? (att.shield ? 0 : target.atk) : 0;
  if(target){
    if(target.shield){ target.shield = false; log(att.name + " 击碎 " + target.name + " 的圣佑"); }
    else { target.hp -= att.atk; }
    if(att.shield){ att.shield = false; }
    else { att.hp -= target.atk; }
    log(att.name + "(" + att.atk + ") 撞 " + target.name + "(" + target.atk + ")");
    cleanup(targetSide);
    cleanup(att.side);
    if(G.selected && G.selected.hp <= 0) G.selected = null;
    checkWin();
  }else{
    foe.hp -= att.atk;
    log(att.name + " 直击：" + foe.name + " -" + att.atk + " 生命");
    checkWin();
  }
  FX.push({
    srcSide: att.side, srcUid: att.uid, srcRect: srcRect,
    tgtSide: targetSide, tgtUid: target ? target.uid : null, tgtRect: tgtRect,
    heroBar: target ? null : heroBarId, heroRect: heroRect,
    tgtHtml: tgtHtml, tgtCw: tgtCw,
    dmgT: dmgToTarget, dmgS: dmgToAtt,
    /* 特效配色跟着“出手者的元素”走：火焰砍出来就是红的，冰霜砍出来是蓝的 */
    color: EL_RGB[att.el] || (target ? (EL_RGB[target.el] || "210,210,210") : (targetSide === 1 ? "208,80,80" : "47,127,209"))
  });
  tutFire(target ? "trade" : "face");
  return true;
}

function cleanup(side){
  const p = G.p[side];
  if(!p) return;
  const dead = p.board.filter(function(m){ return m.hp <= 0; });
  if(!dead.length) return;
  p.board = p.board.filter(function(m){ return m.hp > 0; });
  SFX.play("death");
  dead.forEach(function(m){
    log(m.name + " 阵亡");
    if(m.kw === "bones" && p.board.length < MAX_BOARD){
      const g = makeGear();
      g.side = side;
      p.board.push(g);
      log("残骸：" + m.name + " 留下一个 1/1 齿轮");
    }
  });
}

function checkWin(){
  if(G.over) return;
  const me = G.p[0].hp, ai = G.p[1].hp;
  if(me <= 0 || ai <= 0){
    G.over = true;
    G.phase = "over";
    G.selected = null;
    const res = (me <= 0 && ai <= 0) ? 0 : (ai <= 0 ? 1 : -1);   // 1 胜 / -1 负 / 0 平
    log(res === 1 ? "胜利" : res === -1 ? "失败" : "双方同时倒下，平局");
    render();
    setTimeout(function(){ showEnd(res); }, 380);
  }
}

/* ---------- 回合切换 ---------- */
let endArmAt = 0;
function resetEndBtn(){
  const b = $("btnEnd");
  if(!b) return;
  b.classList.remove("arm");
  b.textContent = "结束回合";
}
function endTurn(){
  if(G.over || G.phase !== "play") return;
  if(G.turn !== 0) return;             // 玩家只能结束自己的回合
  const apLeft = G.p[0].ap|0;
  const armed = Date.now() - endArmAt < 2400;
  /* 还剩 2 点以上行动力就走二次确认：避免手快点掉整回合（教学局不打扰） */
  if(apLeft >= 2 && !armed && !(TUT && TUT.on)){
    endArmAt = Date.now();
    const b = $("btnEnd");
    if(b){ b.classList.add("arm"); b.textContent = "确认结束"; }
    toast("还剩 " + apLeft + " 点行动力没花：再点一次就结束回合");
    SFX.play("warn");
    setTimeout(function(){ if(Date.now() - endArmAt >= 2300) resetEndBtn(); }, 2450);
    return;
  }
  endArmAt = 0;
  resetEndBtn();
  passTurn();
  tutFire("end");
}

function passTurn(){
  G.turn = 1 - G.turn;
  if(G.turn === 0) G.turnCount++;
  G.selected = null;
  aimHide();
  hideToast();
  startTurn(G.turn);
  render();
  const app = document.getElementById("app");
  if(app) app.classList.toggle("ai-turn", G.turn === 1 && !G.over);
  if(!(TUT && TUT.on)){
    if(G.turn === 1){ banner("对手回合", "", "foe"); SFX.play("turn"); }
    else { banner("你的回合", "行动力 " + (G.p[0].ap|0) + " 点", "mine"); SFX.play("turn"); }
  }
  if(G.turn === 1) setTimeout(aiPlay, 520);
}

/* ---------- AI ---------- */
function aiWantSkill(){
  const ai = G.p[1], foe = G.p[0];
  if(!ai.hero || ai.skillUsed || G.over) return false;
  const sk = ai.hero.skill, ap = ai.ap|0;
  if(ap < sk.cost) return false;
  const attackers = ai.board.filter(function(m){ return m.canAttack && !m.frozen; }).length;
  if(ap - sk.cost < (attackers ? 1 : 0)) return false;        // 至少要留 1 点给攻击
  const foeMinions = foe.board.filter(function(m){ return m.hp > 0; });
  if(sk.type === "burn")   return foeMinions.length ? foeMinions.some(function(m){ return m.hp <= 2 || m.atk >= 4; }) : foe.hp <= 16;
  if(sk.type === "freeze") return foeMinions.some(function(m){ return m.atk >= 3 && !m.frozen; });
  if(sk.type === "summon") return ai.board.length <= 2;
  if(sk.type === "chain")  return foeMinions.length >= 2 || (foeMinions.length === 1 && foeMinions[0].hp <= 2);
  if(sk.type === "heal")   return ai.hp <= 26;
  if(sk.type === "peek")   return ai.hand.length <= 6;
  if(sk.type === "buff")   return ai.board.some(function(m){ return m.canAttack || m.taunt; });
  return false;
}

function aiPlay(){
  if(G.over || G.turn !== 1) return;
  if(TUT && TUT.on){ tutAi(); return; }
  const ai = G.p[1];
  if(aiWantSkill() && useSkill(1)){ setTimeout(aiPlay, 520); return; }
  if(ai.board.length < MAX_BOARD){
    const idx = pickAICard(ai);
    if(idx >= 0){
      playCard(1, idx);
      render();
      setTimeout(aiPlay, 420);
      return;
    }
  }
  render();
  setTimeout(aiAttack, 420);
}

/* 教学局的对手：只出牌、不攻击，出完就把回合交回玩家 */
function tutAi(){
  const ai = G.p[1];
  const idx = ai.hand.findIndex(function(c){ return c.cost <= ai.ap; });
  if(idx >= 0) playCard(1, idx);
  render();
  setTimeout(function(){
    if(!TUT || !TUT.on) return;
    passTurn();
    tutFire("aiturn");
  }, 900);
}

function pickAICard(p){
  const cands = [];
  /* 留 1 点给攻击：场上有能动的随从时，出牌预算 = 行动力 - 1 */
  const reserve = p.board.filter(function(m){ return m.canAttack && !m.frozen; }).length
    ? Math.min(2, AP_ATTACK * 2) : 0;
  const budget = Math.max(0, (p.ap|0) - reserve);
  p.hand.forEach(function(c,i){
    if(c.cost <= budget) cands.push({ c:c, i:i });
  });
  if(!cands.length) return -1;
  const foeBoard = G.p[0].board;
  const foeAtk = foeBoard.reduce(function(s,m){ return s + m.atk; }, 0);
  const needWall = p.hp <= 14 || foeAtk >= p.hp * 0.55;
  cands.forEach(function(x){
    const c = x.c;
    let s = c.cost * 1.6 + c.atk * 0.55 + c.hp * 0.35;
    if(c.kw === "taunt") s += needWall ? 4.2 : 1.4;
    if(c.kw === "charge") s += 2.2;
    if(c.kw === "shield") s += 1.8;
    if(c.kw === "zap" || c.kw === "fear") s += foeBoard.length ? 1.4 : -0.6;
    if(c.kw === "freeze") s += foeBoard.length ? 1.2 : -0.6;
    if(c.kw === "bones") s += 1.0;
    x.score = s;
  });
  cands.sort(function(a,b){ return b.score - a.score || b.c.cost - a.c.cost; });
  return cands[0].i;
}

function tradeScore(a, t){
  if(t.shield) return 0;                                    // 先破圣佑不划算，交给直击
  const kills = a.atk >= t.hp;
  const survives = a.shield ? true : (a.hp > t.atk);
  if(!kills && !survives) return 0;
  let s = 0;
  if(kills) s += t.atk * 1.15 + t.cost * 0.55 + (t.taunt ? 1.5 : 0);
  if(!survives) s -= a.cost * 0.85;
  if(kills && survives) s += 1.6;
  return s;
}

function aiChooseAttack(){
  const ai = G.p[1], foe = G.p[0];
  const attackers = ai.board.filter(function(m){ return m.canAttack && !m.frozen; });
  if(!attackers.length) return null;
  const taunts = foe.board.filter(function(m){ return m.taunt && m.hp > 0; });
  const cands = [];
  if(taunts.length){
    attackers.forEach(function(a){
      taunts.forEach(function(t){
        const kill = !t.shield && a.atk >= t.hp;
        const s = (kill ? 8 : 0) + t.atk * 0.5 + t.cost * 0.5;
        cands.push({ a:a, t:t, score:s });
      });
    });
  }else{
    const total = attackers.reduce(function(s,m){ return s + m.atk; }, 0);
    if(total >= foe.hp){
      const a = attackers.slice().sort(function(x,y){ return y.atk - x.atk; })[0];
      return { a:a, t:null };
    }
    attackers.forEach(function(a){
      foe.board.forEach(function(t){
        const s = tradeScore(a, t);
        if(s > 0) cands.push({ a:a, t:t, score:s });
      });
      const faceVal = (foe.hp <= 15 ? 2.8 : 1.8) + (a.atk >= 4 ? 0.5 : 0) + (ai.hp >= 20 ? 0.3 : 0);
      cands.push({ a:a, t:null, score:faceVal });
    });
  }
  if(!cands.length){
    return { a:attackers[0], t:null };
  }
  cands.sort(function(x,y){ return y.score - x.score; });
  return cands[0];
}

function aiAttack(){
  if(G.over || G.turn !== 1) return;
  if((G.p[1].ap|0) <= 0){ setTimeout(passTurn, 320); return; }
  const pick = aiChooseAttack();
  if(!pick){ setTimeout(passTurn, 380); return; }
  attack(pick.a, 0, pick.t);
  render();
  if(G.over) return;
  setTimeout(aiAttack, 460);
}

/* ---------- 起手换牌 ---------- */
function openMulligan(){
  G.phase = "mulligan";
  G.mgSel = {};
  renderMulligan();
}

function renderMulligan(){
  const hand = G.p[0].hand;
  const selCount = Object.keys(G.mgSel).filter(function(k){ return G.mgSel[k]; }).length;
  const cards = hand.map(function(c,i){
    const picked = G.mgSel[i];
    return '<div class="mull-card' + (picked ? ' picked' : '') + '" data-mg="' + i + '">' + cardHtml(c, 0, true) + '</div>';
  }).join("");
  $("modalBody").innerHTML =
    '<h2>起手换牌</h2>' +
    '<p>点击要换掉的牌（' + selCount + ' / ' + hand.length + '），也可以全部留下</p>' +
    '<div class="mg-scope" id="mgScopeRow" title="' + quizScope().subs.join("·") + " / " + quizScope().grades.join("·") + '">' +
      '<span>出题范围</span><b>' + scopeCompact() + '</b><button class="mg-scope-btn" id="mgScope">改</button></div>' +
    '<div class="mgrid">' + cards + '</div>' +
    '<button class="btn" id="mgGo">' + (selCount ? '换掉 ' + selCount + ' 张，开始对局' : '全部留下，开始对局') + '</button>';
  $("modalMask").classList.add("show");
  Array.prototype.forEach.call(document.querySelectorAll("[data-mg]"), function(el){
    el.onclick = function(){
      const i = +el.dataset.mg;
      G.mgSel[i] = !G.mgSel[i];
      renderMulligan();
    };
  });
  const openScope = function(e){ e.stopPropagation(); openScopeModal(renderMulligan, "本局生效"); };
  $("mgScope").onclick = openScope;
  $("mgScopeRow").onclick = openScope;
  $("mgGo").onclick = finishMulligan;
}

function finishMulligan(){
  const discard = [];
  G.p[0].hand.forEach(function(c,i){ if(G.mgSel[i]) discard.push(c); });
  G.p[0].hand = G.p[0].hand.filter(function(c,i){ return !G.mgSel[i]; });
  discard.forEach(function(c){
    const h = findHero(c.hid);
    if(h) G.p[0].deck.push(h);          // 换掉的牌洗回牌库，牌库总量不变
  });
  shuffle(G.p[0].deck);
  for(let k=0;k<discard.length;k++) drawCard(0, true);   // 补抽同样张数
  // AI 静默换牌：四费以上换掉，最多换两张
  let swaps = 0;
  for(let i=G.p[1].hand.length-1;i>=0 && swaps<2;i--){
    if(G.p[1].hand[i].cost >= 4){
      const c = G.p[1].hand[i];
      G.p[1].hand.splice(i,1);
      drawCard(1, true);
      swaps++;
    }
  }
  $("modalMask").classList.remove("show");
  G.phase = "play";
  startTurn(0);
  render();
}

function findHero(hid){
  for(let i=0;i<HEROES.length;i++) if(HEROES[i].id === hid) return HEROES[i];
  return null;
}

/* ---------- 战斗演出（出手/命中/冲击波/伤害数字） ---------- */
const FX = (function(){
  let layer = null, queue = [];
  function lay(){
    layer = document.getElementById("fx");
    if(!layer){ layer = document.createElement("div"); layer.id = "fx"; document.body.appendChild(layer); }
    return layer;
  }
  function find(side, uid){
    return document.querySelector('.minion[data-side="' + side + '"][data-uid="' + uid + '"]');
  }
  function rectOf(side, uid){
    const e = find(side, uid);
    if(!e || typeof e.getBoundingClientRect !== "function") return null;
    return e.getBoundingClientRect();
  }
  function add(cls, vars, cx, cy, life){
    const d = document.createElement("div");
    d.className = cls;
    d.style.cssText = "left:" + cx + "px;top:" + cy + "px;" + (vars || "");
    lay().appendChild(d);
    setTimeout(function(){ if(d.parentNode) d.parentNode.removeChild(d); }, life || 900);
    return d;
  }
  function burst(cx, cy, rgb){
    cx = Math.max(62, Math.min(cx, window.innerWidth - 62));
    cy = Math.max(62, Math.min(cy, window.innerHeight - 62));
    add("fx-burst", "--c:" + rgb, cx, cy, 620);
    add("fx-ring", "--c:" + rgb, cx, cy, 700);
    const r1 = (-22 + Math.random() * 44).toFixed(1), r2 = (r1 - 46 + Math.random() * 20).toFixed(1);
    add("fx-slash", "--c:" + rgb + ";--rot:" + r1 + "deg", cx, cy, 640);
    add("fx-slash", "--c:" + rgb + ";--rot:" + r2 + "deg;animation-delay:.04s", cx, cy, 660);
    for(let i = 0; i < 7; i++){
      const a = Math.PI * 2 * i / 7 + Math.random() * .5, dist = 24 + Math.random() * 28;
      add("fx-spark", "--c:" + rgb + ";--dx:" + (Math.cos(a) * dist).toFixed(1) + "px;--dy:" + (Math.sin(a) * dist).toFixed(1) + "px", cx, cy, 680);
    }
  }
  /* 冲刺尾迹：从出手卡中心沿路径朝目标拖出一道元素光带 */
  function trail(cx, cy, ang, len, rgb){
    const d = add("fx-trail", "--c:" + rgb + ";--ang:" + (ang * 180 / Math.PI).toFixed(1) + "deg", cx, cy, 520);
    d.style.width = Math.round(Math.max(64, len)) + "px";
    d.style.marginTop = "-5px";
  }
  /* 阵亡碎裂：白光炸开后化作一堆元素碎屑落地 */
  function crumble(rect, rgb){
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    add("fx-burst", "--c:" + rgb, cx, cy, 640);
    add("fx-ring", "--c:" + rgb, cx, cy, 700);
    for(let i = 0; i < 14; i++){
      const a = Math.random() * Math.PI * 2, dist = 16 + Math.random() * 42;
      const side = 5 + Math.random() * 5;
      const d = add("fx-ash", "--c:" + rgb +
        ";--dx:" + (Math.cos(a) * dist).toFixed(1) + "px" +
        ";--dy:" + (Math.sin(a) * dist + 22).toFixed(1) + "px" +
        ";--rot:" + (Math.random() * 320 - 160).toFixed(0) + "deg",
        cx + (Math.random() - .5) * rect.width * .8, cy + (Math.random() - .5) * rect.height * .7, 1000);
      d.style.width = side.toFixed(1) + "px";
      d.style.height = side.toFixed(1) + "px";
    }
  }
  function dust(cx, cy){
    const d = add("fx-dust", "", cx, cy, 520);
    return d;
  }
  function dmg(text, cx, cy, small, rgb, big){
    cx = Math.max(28, Math.min(cx, window.innerWidth - 28));
    cy = Math.max(24, Math.min(cy, window.innerHeight - 24));
    const d = add("fx-dmg" + (small ? " sm" : "") + (big ? " big" : ""), "--c:" + (rgb || "208,80,80"), cx, cy, small ? 820 : 1020);
    d.textContent = text;
  }
  /* ---- 卡片替身：脱离 render 的克隆，动画不会被重绘打断 ---- */
  function styleDoll(d, rect){
    d.removeAttribute("data-uid");
    d.removeAttribute("data-side");
    d.style.position = "fixed";
    d.style.left = rect.left + "px";
    d.style.top = rect.top + "px";
    d.style.width = rect.width + "px";
    d.style.height = rect.height + "px";
    d.style.margin = "0";
    d.style.zIndex = "96";
    d.style.pointerEvents = "none";
    d.style.transformOrigin = "50% 72%";
    d.style.willChange = "transform,filter,opacity";
    d.style.boxShadow = "0 24px 42px -20px rgba(8,24,44,.8)";
    d.style.borderRadius = "14px";
    Array.prototype.forEach.call(d.querySelectorAll("img"), function(im){ im.loading = "eager"; });
    return d;
  }
  function dollFromEl(el, rect){
    const cs = getComputedStyle(el), d = el.cloneNode(true);
    ["va-lunge","va-hit","selected","targetable","ready","playable","dim","va-enter","frozen","dead"].forEach(function(c){ d.classList.remove(c); });
    ["--cw","--nm","--ft"].forEach(function(k){ const v = cs.getPropertyValue(k); if(v) d.style.setProperty(k, v.trim()); });
    return styleDoll(d, rect);
  }
  function dollFromHtml(html, rect, cw){
    if(!html || !rect) return null;
    const box = document.createElement("div");
    box.innerHTML = html;
    const d = box.firstElementChild;
    if(!d) return null;
    if(cw) d.style.setProperty("--cw", cw);
    return styleDoll(d, rect);
  }
  /* 用属性选择器藏原件：重绘出来的新节点一样被藏住 */
  function hideCard(side, uid, ms){
    const st = document.createElement("style");
    st.textContent = '.minion[data-side="' + side + '"][data-uid="' + uid + '"]{visibility:hidden !important;pointer-events:none !important}';
    document.head.appendChild(st);
    setTimeout(function(){ if(st.parentNode) st.parentNode.removeChild(st); }, ms || 900);
  }
  /* 飞起 → 拍到脸上 → 收回原位 */
  function leap(d, tx, ty){
    d.animate([
      { transform: "translate(0px,0px) scale(1) rotate(0deg)", offset: 0 },
      { transform: "translate(" + (-tx * .16).toFixed(1) + "px," + (-ty * .16).toFixed(1) + "px) scale(.93) rotate(-4deg)", offset: .15 },
      { transform: "translate(" + (tx * .42).toFixed(1) + "px," + (ty * .42 - 38).toFixed(1) + "px) scale(1.17) rotate(9deg)", offset: .44 },
      { transform: "translate(" + (tx * .86).toFixed(1) + "px," + (ty * .86 - 18).toFixed(1) + "px) scale(1.1) rotate(3deg)", offset: .7 },
      { transform: "translate(" + tx.toFixed(1) + "px," + ty.toFixed(1) + "px) scale(.9) rotate(-8deg)", offset: .82 },
      { transform: "translate(" + (tx * .92).toFixed(1) + "px," + (ty * .92 + 6).toFixed(1) + "px) scale(.96) rotate(-5deg)", offset: .89 },
      { transform: "translate(0px,0px) scale(1) rotate(0deg)", offset: 1 }
    ], { duration: 560, easing: "cubic-bezier(.3,.7,.35,1)", fill: "forwards" });
    setTimeout(function(){ if(d.parentNode) d.parentNode.removeChild(d); }, 600);
  }
  /* 屏幕震动 */
  function shake(power){
    const app = document.getElementById("app");
    if(!app || !app.classList) return;
    const big = power >= 5, cls = big ? "va-shake-big" : "va-shake";
    app.classList.remove("va-shake","va-shake-big");
    void app.offsetWidth;
    app.classList.add(cls);
    setTimeout(function(){ app.classList.remove(cls); }, big ? 470 : 330);
  }
  /* 挨打：顺着攻击方向被撞退，亮一下再回来 */
  function knock(el, hx, hy){
    const rect = el.getBoundingClientRect();
    if(!rect.width) return;
    const d = dollFromEl(el, rect);
    if(!d) return;
    d.style.zIndex = "97";
    lay().appendChild(d);
    hideCard(el.dataset.side, el.dataset.uid, 470);
    d.animate([
      { transform: "translate(0px,0px) rotate(0deg) scale(1)", filter: "brightness(1) saturate(1)", offset: 0 },
      { transform: "translate(" + (hx * 17).toFixed(1) + "px," + (hy * 17 - 5).toFixed(1) + "px) rotate(" + (hx >= 0 ? 5 : -5) + "deg) scale(1.03)", filter: "brightness(2.5) saturate(.4)", offset: .2 },
      { transform: "translate(" + (hx * 7).toFixed(1) + "px," + (hy * 7).toFixed(1) + "px) rotate(" + (hx >= 0 ? 1.6 : -1.6) + "deg) scale(1)", filter: "brightness(1.18)", offset: .55 },
      { transform: "translate(0px,0px) rotate(0deg) scale(1)", filter: "brightness(1)", offset: 1 }
    ], { duration: 400, easing: "cubic-bezier(.2,.8,.3,1)" });
    setTimeout(function(){ if(d.parentNode) d.parentNode.removeChild(d); }, 430);
  }
  /* 阵亡：先翻面变灰，再从中间撕成两半掉下去 */
  function tear(html, rect, cw, rgb){
    const base = dollFromHtml(html, rect, cw);
    if(base){
      base.style.zIndex = "97";
      lay().appendChild(base);
      base.animate([
        { transform: "perspective(700px) rotateY(0deg) scale(1)", filter: "grayscale(0) brightness(1)", offset: 0 },
        { transform: "perspective(700px) rotateY(-82deg) scale(.97)", filter: "grayscale(1) brightness(.78)", offset: .7 },
        { transform: "perspective(700px) rotateY(-90deg) scale(.95)", filter: "grayscale(1) brightness(.62)", offset: 1 }
      ], { duration: 230, easing: "ease-in", fill: "forwards" });
      setTimeout(function(){ if(base.parentNode) base.parentNode.removeChild(base); }, 275);
    }
    /* 锯齿状断口，比垂直切断更像被撕开 */
    const zig = [[51,0],[47,9],[53,18],[48,28],[54,37],[46,47],[52,57],[47,67],[53,77],[48,87],[52,95],[49,100]];
    const jag = function(mirror){
      return zig.map(function(pt){ return (mirror ? 100 - pt[0] : pt[0]) + "% " + pt[1] + "%"; }).join(",");
    };
    const cutL = "polygon(0% 0%," + jag(false) + ",0% 100%)";
    const cutR = "polygon(100% 0%," + jag(true) + ",100% 100%)";
    for(let i = 0; i < 2; i++){
      const half = dollFromHtml(html, rect, cw);
      if(!half) break;
      half.style.clipPath = i ? cutR : cutL;
      half.style.filter = "grayscale(.92) brightness(.86) drop-shadow(0 0 3px rgba(255,255,255,.8))";
      half.style.zIndex = "98";
      lay().appendChild(half);
      const sg = i ? 1 : -1;
      half.animate([
        { transform: "translate(0px,0px) rotate(0deg)", opacity: 1, offset: 0 },
        { transform: "translate(" + (sg * 12) + "px,-8px) rotate(" + (sg * 5) + "deg)", opacity: 1, offset: .25 },
        { transform: "translate(" + (sg * 34) + "px,54px) rotate(" + (sg * 16) + "deg)", opacity: .88, offset: .68 },
        { transform: "translate(" + (sg * 48) + "px,90px) rotate(" + (sg * 26) + "deg)", opacity: 0, offset: 1 }
      ], { duration: 720, delay: 170, easing: "cubic-bezier(.3,.1,.5,1)", fill: "forwards" });
      setTimeout(function(){ if(half.parentNode) half.parentNode.removeChild(half); }, 990);
    }
    const seam = add("fx-seam", "--c:" + rgb, rect.left + rect.width / 2, rect.top + rect.height / 2, 640);
    if(seam){ seam.style.height = rect.height + "px"; seam.style.marginTop = (-rect.height / 2) + "px"; }
    crumble(rect, rgb);
  }
  function play(ev){
    try{ play$(ev); }catch(err){ if(window.__BC_DEBUG) console.error('[FX]',err); }
  }
  function play$(ev){
    let tc = ev.tgtRect ? { x: ev.tgtRect.left + ev.tgtRect.width / 2, y: ev.tgtRect.top + ev.tgtRect.height / 2 }
                        : (ev.heroRect ? { x: ev.heroRect.left + ev.heroRect.width / 2, y: ev.heroRect.top + ev.heroRect.height / 2 } : null);
    /* 直击时把命中点挪到头像上，避免特效糊在英雄条中央压住伤害横幅 */
    if(ev.heroBar){
      const faceEl = $(ev.heroBar === "myBar" ? "myFace" : "enemyFace");
      if(faceEl && typeof faceEl.getBoundingClientRect === "function"){
        const fr = faceEl.getBoundingClientRect();
        if(fr.width) tc = { x: fr.left + fr.width / 2, y: fr.top + fr.height / 2 };
      }
    }
    const srcEl = ev.srcUid ? find(ev.srcSide, ev.srcUid) : null;
    let hx = 0, hy = 0, delay = 0;
    if(srcEl && ev.srcRect && tc){
      const sc = { x: ev.srcRect.left + ev.srcRect.width / 2, y: ev.srcRect.top + ev.srcRect.height / 2 };
      const dx = tc.x - sc.x, dy = tc.y - sc.y;
      const len = Math.hypot(dx, dy) || 1;
      hx = dx / len; hy = dy / len;
      /* 一路顶到目标卡的下缘：距离减去半张卡高，别在中间就停 */
      const tgtH = ev.tgtRect ? ev.tgtRect.height : (ev.heroRect ? ev.heroRect.height : 0);
      const travel = Math.max(len * .5, Math.min(len - tgtH * .5, window.innerWidth < 560 ? 76 : 172));
      const d = dollFromEl(srcEl, ev.srcRect);
      if(d){
        lay().appendChild(d);
        hideCard(ev.srcSide, ev.srcUid, 720);
        leap(d, hx * travel, hy * travel);
        delay = 430;
      }
      trail(sc.x, sc.y, Math.atan2(dy, dx), Math.min(len * .55, 118), ev.color);
    }
    if(delay) setTimeout(function(){ impact(ev, tc, hx, hy); }, delay);
    else impact(ev, tc, hx, hy);
  }
  function impact(ev, tc, hx, hy){
    /* 被撞的随从：还活着就后退晃动，已经死了就翻面撕开 */
    if(ev.tgtUid){
      const t = find(ev.tgtSide, ev.tgtUid);
      if(t && t.classList) knock(t, hx, hy);
      else if(ev.tgtHtml && ev.tgtRect) tear(ev.tgtHtml, ev.tgtRect, ev.tgtCw, ev.color);
      else if(ev.tgtRect) crumble(ev.tgtRect, ev.color);
    }
    /* 直击 */
    if(ev.heroBar && ev.heroRect){
      const hr = ev.heroRect, col = ev.color;
      const flash = add("fx-herohit", "--c:" + col, hr.left + hr.width / 2, hr.top + hr.height / 2, 620);
      flash.style.width = hr.width + "px"; flash.style.height = hr.height + "px";
      flash.style.margin = (-hr.height / 2) + "px 0 0 " + (-hr.width / 2) + "px";
    }
    if(ev.heroBar){
      const bar = $(ev.heroBar);
      if(bar && bar.classList){
        bar.classList.add("va-hit");
        setTimeout(function(){ bar.classList.remove("va-hit"); }, 520);
        if(ev.dmgT){
          const mine = ev.heroBar === "myBar";
          const br = bar.getBoundingClientRect();
          const by = window.innerWidth >= 560 ? Math.round(br.top + br.height / 2)
                   : (mine ? br.top - 24 : br.bottom + 24);
          const banner = add("fx-hero-dmg" + (mine ? " mine" : ""), "", Math.round(window.innerWidth / 2), by, 1150);
          banner.textContent = (mine ? "你" : "对手") + " -" + ev.dmgT.toFixed(0);
        }
      }
    }
    if(tc){
      if(ev.dmgT >= 5){ const fl = add("fx-flash", "", 0, 0, 200); if(fl){ fl.style.left = "0"; fl.style.top = "0"; } }
      burst(tc.x, tc.y, ev.color);
      if(!ev.heroBar && ev.dmgT){
        /* 随从掉血：数字从血球边上弹出来 */
        let nx = tc.x, ny = tc.y - 6;
        if(ev.tgtRect){ nx = ev.tgtRect.right - ev.tgtRect.width * .2; ny = ev.tgtRect.bottom - ev.tgtRect.height * .1; }
        dmg("-" + ev.dmgT.toFixed(0), nx, ny, false, ev.color, ev.dmgT >= 5);
      }
      if(ev.dmgS > 0 && ev.srcRect) dmg("-" + ev.dmgS.toFixed(0), ev.srcRect.left + ev.srcRect.width / 2, ev.srcRect.top + 10, true, ev.color);
    }
    shake(ev.dmgT || ev.dmgS || 0);
  }
  return {
    rectOf: rectOf,
    node: find,
    dust: dust,
    push: function(ev){ queue.push(ev); },
    flush: function(){
      if(!queue.length) return;
      const q = queue; queue = [];
      q.forEach(play);
    }
  };
})();

/* ---------- 渲染 ---------- */
const EL_RGB = {
  fire:"221,106,74", water:"74,143,212", nature:"87,165,103", lightning:"209,174,58",
  mech:"127,139,156", heaven:"149,139,210", dream:"171,111,178", reason:"61,116,208",
  emotion:"207,84,115", memory:"180,134,44"
};
const FRAME_EL = {
  fire:"fire", water:"water", nature:"nature", lightning:"lightning", mech:"mech",
  heaven:"heaven", dream:"dream", reason:"reason", emotion:"emotion", memory:"memory"
};

function gearPath(cx, cy, ro, ri, teeth){
  const pts = [];
  for(let i = 0; i < teeth; i++){
    const a0 = (i / teeth) * Math.PI * 2, step = Math.PI * 2 / teeth;
    pts.push([cx + Math.cos(a0) * ro, cy + Math.sin(a0) * ro]);
    pts.push([cx + Math.cos(a0 + step * .40) * ro, cy + Math.sin(a0 + step * .40) * ro]);
    pts.push([cx + Math.cos(a0 + step * .60) * ri, cy + Math.sin(a0 + step * .60) * ri]);
    pts.push([cx + Math.cos(a0 + step * .98) * ri, cy + Math.sin(a0 + step * .98) * ri]);
  }
  return "M" + pts.map(function(p){ return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" L") + " Z";
}

/* 立绘 503 重试一次：GitHub Pages 偶发 503，直接 remove 会变成字母占位 */
/* v76：Pages 的 CDN 偶发 503 会让卡面变成白板，这里重试 3 次（间隔递增），仍失败才放弃 */
function artRetry(img){
  if(!img) return;
  const n = (img.dataset && +img.dataset.r) || 0;
  if(n >= 3){ img.remove(); return; }
  try{ img.dataset.r = String(n + 1); }catch(e){}
  const base = String(img.src || "").split("?")[0];
  setTimeout(function(){ try{ img.src = base + "?r=" + Date.now(); }catch(e){} }, 300 + n * 900);
}

function artHtml(c){
  const n = ART_NUM[c.hid];
  const face = (c.name || "?").charAt(0);
  if (c.token) {
    if (c.artNum) {
      const tsrc = '../bjsc/art/' + c.artNum + '.webp';
      return '<div class="art">' +
          '<b>' + face + '</b>' +
          '<img class="pic-bg" src="' + tsrc + '" alt="" aria-hidden="true" onerror="(__BC&&__BC.artRetry?__BC.artRetry(this):this.remove())">' +
          '<img class="pic" src="' + tsrc + '" alt="" loading="lazy" onerror="(__BC&&__BC.artRetry?__BC.artRetry(this):this.remove())">' +
          '<span class="shade"></span>' +
          (c.frozen ? '<div class="frozen-tag">❄</div>' : '') +
        '</div>';
    }
    if (c.hid === "token_sapling") {
      return '<div class="art token-art">' +
          '<svg class="sprout-ico" viewBox="0 0 100 100" aria-hidden="true">' +
            '<path d="M50 78 V50"/>' +
            '<path d="M50 56 C36 56 28 46 28 34 C42 34 50 42 50 56 Z"/>' +
            '<path d="M50 50 C64 50 72 40 72 28 C58 28 50 36 50 50 Z"/>' +
            '<path d="M34 84 h32"/>' +
          '</svg>' +
          '<span class="shade"></span>' +
          (c.frozen ? '<div class="frozen-tag">❄</div>' : '') +
        '</div>';
    }
    return '<div class="art token-art">' +
        '<svg class="gear-ico" viewBox="0 0 100 100" aria-hidden="true">' +
          '<path d="' + gearPath(50,50,38,30,11) + '"/>' +
          '<circle cx="50" cy="50" r="19"/>' +
          '<circle cx="50" cy="50" r="8"/>' +
        '</svg>' +
        '<span class="shade"></span>' +
        (c.frozen ? '<div class="frozen-tag">❄</div>' : '') +
      '</div>';
  }
  const src = n ? '../bjsc/art/' + n + '.webp' : '';
  const pic = src ? '<img class="pic" src="' + src + '" alt="" loading="lazy" onerror="(__BC&&__BC.artRetry?__BC.artRetry(this):this.remove())">' : '';
  const bg  = src ? '<img class="pic-bg" src="' + src + '" alt="" aria-hidden="true">' : '';
  return '<div class="art">' +
      '<b>' + face + '</b>' + bg + pic +
      '<span class="shade"></span>' +
      (c.frozen ? '<div class="frozen-tag">❄</div>' : '') +
    '</div>';
}

function cardHtml(c, side, inModal, where){
  if(!c) return "";
  const cls = ["minion", "el-" + c.el];
  if(c.token) cls.push("token");
  const myTurn = (side === G.turn);
  const onBoard = where === "board";
  /* 场上的行动状态：可出手 / 本回合已出手 / 刚入场还没醒 */
  let badge = "";
  if(onBoard){
    if(c.frozen){}
    else if(c.canAttack){ cls.push("ready"); }
    else if(c.acted){ cls.push("spent"); badge = "已行动"; }
    else { cls.push("sleeping"); badge = "待命"; }
  }
  if(!inModal && G.selected && G.selected.uid === c.uid) cls.push("selected");
  if(!inModal && G.selected && side !== G.turn && canTargetMinion(side, c)) cls.push("targetable");
  if(c.frozen) cls.push("frozen");
  if(!inModal && side === 0 && G.phase === "play" && c.cost > (G.p[0].ap|0)) cls.push("dim");
  if(!inModal && side === 0 && G.phase === "play" && c.cost <= (G.p[0].ap|0)) cls.push("playable");
  const kw = c.kw ? KW[c.kw] : null;
  const tag = kw ? (kw.tag ? kw.tag(buzzNum(c)) : kw.name) : "";
  const meta = EL_CN[c.el] + (c.token ? " · 衍生物" : (c.star ? " · " + c.star + " 星" : ""));
  const tip = (kw ? kw.name + "：" + kw.text + "｜" : "") + meta;
  return '<div class="' + cls.join(" ") + '" data-side="' + side + '" data-uid="' + c.uid + '" title="' + esc(tip) + '">' +
    artHtml(c) +
    '<div class="m-name">' + c.name + '</div>' +
    '<div class="cost">' + c.cost + '</div>' +
    (badge ? '<div class="m-state">' + badge + '</div>' : '') +
    '<div class="tags">' +
      (tag ? '<span class="kw">' + tag + '</span>' : '') +
      (c.shield ? '<span class="shield">✦</span>' : '') +
    '</div>' +
    '<div class="m-foot"><span>' + EL_CN[c.el] + '</span></div>' +
    (FRAME_EL[c.el] ? '<img class="frame" src="assets/art/frame-' + FRAME_EL[c.el] + '.webp" alt="" aria-hidden="true" onerror="(__BC&&__BC.artRetry?__BC.artRetry(this):this.remove())">' : '') +
    '<div class="atk">' + c.atk + '</div>' +
    '<div class="hp' + (c.hp < c.maxHp ? ' hurt' : '') + '">' + Math.max(0, c.hp) + '</div>' +
  '</div>';
}

function esc(s){
  return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/\n/g," ");
}


function paintHp(numId, barId, hp){
  const v = Math.max(0, hp);
  const n = $(numId); if(n) tweenNum(n, v);
  const b = $(barId); if(b) b.style.width = Math.max(0, Math.min(100, v / HERO_HP * 100)) + "%";
}

function paintHeroFace(id, hero){
  const el = $(id);
  if(!el || !hero) return;
  if(el.dataset.art === String(hero.art)) return;
  el.dataset.art = String(hero.art);
  el.src = "../bjsc/art/" + hero.art + ".webp";
}

function paintHeroUI(me, ai){
  const h = me.hero, f = ai.hero;
  if(h){
    if($("myName")) $("myName").textContent = h.name;
    paintHeroFace("myFaceImg", h);
    const sk = h.skill;
    if($("mySkillName")) $("mySkillName").textContent = sk.name + " " + sk.cost;
    if($("mySkillIco")) $("mySkillIco").textContent = sk.name.charAt(0);
    if($("mySkillCost")) $("mySkillCost").textContent = sk.cost;
    const btn = $("mySkill");
    if(btn){
      const usable = G.phase === "play" && G.turn === 0 && !G.over && !me.skillUsed && (me.ap|0) >= sk.cost;
      btn.style.background = "linear-gradient(160deg, rgba(" + (EL_RGB[h.el]||"47,127,209") + ",.96), rgba(" + (EL_RGB[h.el]||"47,127,209") + ",.74))";
      btn.classList.toggle("ok", usable);
      btn.classList.toggle("off", !usable);
      btn.classList.toggle("used", !!me.skillUsed);
      btn.title = "英雄技能「" + sk.name + "」（" + sk.cost + " 点行动力，每回合一次）：" + skillText(h);
    }
  }
  if(f){
    if($("enemyName")) $("enemyName").textContent = f.name;
    paintHeroFace("foeFaceImg", f);
    const sk2 = f.skill;
    if($("foeSkillName")) $("foeSkillName").textContent = sk2.name + " " + sk2.cost;
    if($("foeSkillIco")) $("foeSkillIco").textContent = sk2.name.charAt(0);
    if($("foeSkillCost")) $("foeSkillCost").textContent = sk2.cost;
    const fb = $("foeSkill");
    if(fb){
      fb.style.background = "linear-gradient(160deg, rgba(" + (EL_RGB[f.el]||"191,68,68") + ",.92), rgba(" + (EL_RGB[f.el]||"191,68,68") + ",.66))";
      fb.classList.toggle("used", !!ai.skillUsed);
      fb.title = "对手英雄技能「" + sk2.name + "」（" + sk2.cost + " 点）：" + skillText(f);
    }
  }
}

function render(){
  if(!G) return;
  const me = G.p[0], ai = G.p[1];
  paintHp("myHp", "myHpBar", me.hp);
  paintHp("enemyHp", "enemyHpBar", ai.hp);
  $("enemyDeck").textContent = ai.deck.length;
  $("myDeck").textContent = me.deck.length;
  $("enemyBoard").innerHTML = ai.board.map(function(m){ return cardHtml(m, 1, false, "board"); }).join("") || '<div class="empty">空场 · 等待随从上场</div>';
  $("mineBoard").innerHTML = me.board.map(function(m){ return cardHtml(m, 0, false, "board"); }).join("") || '<div class="empty">空场 · 点击手牌召唤随从</div>';
  ["enemyBoard","mineBoard"].forEach(function(id){
    const el = $(id); if(!el || typeof el.querySelectorAll !== "function") return;
    const n = el.querySelectorAll(".minion").length;
    el.classList.toggle("dense", n >= 5);
    el.classList.toggle("tight", el.scrollHeight > el.clientHeight + 2);
  });
  $("myHand").innerHTML = me.hand.map(function(c){ return cardHtml(c, 0); }).join("") || '<div class="empty">手牌已空</div>';
  const tip = $("turnTip");
  tip.textContent = G.over ? "对局结束" : (G.phase === "mulligan" ? "起手换牌" : (G.phase === "quiz" ? "战前答题" : (G.turn === 0 ? "你的回合" : "对手回合")));
  tip.className = "turn-tip" + (G.over ? " over" : (G.phase === "mulligan" ? "" : (G.turn === 0 ? " mine" : " foe")));
  $("btnEnd").disabled = G.over || G.phase !== "play" || G.turn !== 0;
  /* 行动力：本回合场上还能出手的随从数，出手一次就减一 */
  const foeChip = $("foeChip");
  if(foeChip){
    const fap = ai.ap|0;
    $("foeActNum").textContent = fap;
    foeChip.classList.toggle("off", !(G.turn === 1 && G.phase === "play" && !G.over));
    const fp = $("foePips");
    if(fp){
      let h = "";
      for(let i=0;i<AP_MAX;i++) h += '<i class="' + (i < fap ? "on" : "") + '"></i>';
      fp.innerHTML = h;
    }
  }
  const chip = $("actChip");
  if(chip){
    const myTurnNow = !G.over && G.turn === 0 && (G.phase === "play" || G.phase === "quiz");
    const ap = me.ap|0;
    if(myTurnNow) tweenNum($("actNum"), ap); else if($("actNum")) $("actNum").textContent = "–";
    chip.classList.toggle("off", !myTurnNow);
    chip.classList.toggle("zero", myTurnNow && ap === 0);
    const lbl = $("actLbl"); if(lbl) lbl.textContent = myTurnNow ? "行动力" : "对手回合";
    const pips = $("actPips");
    if(pips){
      let h = "";
      const on = myTurnNow ? ap : 0;
      for(let i=0;i<AP_MAX;i++) h += '<i class="' + (i < on ? "on" : "") + '"></i>';
      pips.innerHTML = h;
    }
    if(lastAct !== null && ap !== lastAct && !G.over){
      chip.classList.remove("bump");
      chip.classList.remove("gain");
      void chip.offsetWidth;
      chip.classList.add(ap > lastAct ? "gain" : "bump");
      setTimeout(function(){ chip.classList.remove("bump"); chip.classList.remove("gain"); }, 520);
    }
    lastAct = ap;
  }
  /* 英雄：名字 / 头像 / 技能按钮 */
  paintHeroUI(me, ai);
  const heroOpen = G.selected && tauntGate(1);
  $("enemyBar").classList.toggle("attackable", !!heroOpen);
  renderLog();
  bindCards();
  if(typeof FX !== "undefined") FX.flush();
  if(!G.selected) aimHide();
  markEnter();
  tutPaint();
}

let lastAct = null;
let prevUids = null;
function markEnter(){
  const els = document.querySelectorAll(".board .minion, .hand .minion");
  const cur = {};
  Array.prototype.forEach.call(els, function(e){
    const k = e.dataset.side + ":" + e.dataset.uid;
    cur[k] = 1;
    if(prevUids && !prevUids[k] && e.classList){
      const isHand = !!(e.closest && e.closest(".hand"));
      e.classList.add(isHand ? "va-draw" : "va-enter");
      setTimeout(function(){ e.classList.remove(isHand ? "va-draw" : "va-enter"); }, 380);
    }
  });
  prevUids = cur;
}

function renderLog(){
  const box = $("log");
  if(!box) return;
  const lines = G.log.slice(-5).reverse();
  box.innerHTML = lines.map(function(t){ return '<div class="log-line">' + esc(t) + '</div>'; }).join("");
}

function log(t){
  if(!G) return;
  G.log.push(t);
  if(G.log.length > 60) G.log.shift();
  renderLog();
}

/* ---------- 事件绑定 ---------- */
function bindCards(){
  if(G.phase === "mulligan") return;
  Array.prototype.forEach.call(document.querySelectorAll(".board .minion"), function(el){
    el.onclick = function(){ onMinionClick(+el.dataset.side, +el.dataset.uid); };
  });
  Array.prototype.forEach.call(document.querySelectorAll("#myHand .minion"), function(el){
    el.onclick = function(){
      const idx = Array.prototype.indexOf.call($("myHand").children, el);
      onHandClick(idx);
    };
  });
  $("enemyBar").onclick = onEnemyHeroClick;
  const skBtn = $("mySkill");
  if(skBtn) skBtn.onclick = function(e){ if(e && e.stopPropagation) e.stopPropagation(); useSkill(0); };
}

function onHandClick(idx){
  if(G.over || G.phase !== "play" || G.turn !== 0) return;
  const c = G.p[0].hand[idx];
  if(!c) return;
  if(c.cost > (G.p[0].ap|0)){ toast("行动力不够：这张要 " + c.cost + " 点，现在只剩 " + (G.p[0].ap|0) + " 点（下回合答题能多拿）"); flashChip("warn"); return; }
  const handEl = $("myHand") && $("myHand").children[idx];
  let fromRect = null;
  const cardUid = c.uid, costAp = c.cost;
  if(handEl && typeof handEl.getBoundingClientRect === "function"){
    const r0 = handEl.getBoundingClientRect();
    if(r0.width) fromRect = { left:r0.left, top:r0.top, width:r0.width, height:r0.height };
  }
  if(playCard(0, idx)){
    G.selected = null;
    render();
    if(fromRect) flyCard(cardUid, fromRect);
    tutFire("play");
  }else if(costAp <= (G.p[0].ap|0)){
    render();   /* 场上已满等被拒的情况，至少让界面回到正确状态 */
  }
}

function onMinionClick(side, uid){
  if(G.over || G.phase !== "play") return;
  if(side === G.turn){
    const m = G.p[side].board.filter(function(x){ return x.uid === uid; })[0];
    if(!m) return;
    if(m.frozen){ toast(m.name + " 被霜缚，本回合无法出手"); return; }
    if((G.p[0].ap|0) <= 0){ toast("行动力用光了：出牌和攻击都花同一条点数，攻击要 1 点（下回合答题能拿 3~5 点）"); flashChip("warn"); return; }
    if(!m.canAttack){
      toast(m.acted ? (m.name + " 这回合已经出过手了｜每个随从每回合只能攻击一次，下回合恢复") : (m.name + " 刚入场，下回合才能攻击"));
      if(m.acted && $("actChip")){ $("actChip").classList.remove("warn"); void $("actChip").offsetWidth; $("actChip").classList.add("warn"); setTimeout(function(){ $("actChip").classList.remove("warn") }, 520); }
      return;
    }
    G.selected = (G.selected && G.selected.uid === uid) ? null : m;
    render();
    if(G.selected){
      SFX.play("pick");
      tutFire("mark");
      if(window.innerWidth < 900 && !selHintShown){
        selHintShown = true;
        toast("已选中 " + m.name + "：再点对面的随从或英雄就出招");
      }
    }else{
      SFX.play("unpick");
    }
    return;
  }
  if(side !== G.turn && G.selected){
    const t = G.p[side].board.filter(function(x){ return x.uid === uid; })[0];
    if(!t) return;
    if(!canTargetMinion(side, t)){ toast("必须先攻击护阵随从"); return; }
    attack(G.selected, side, t);
    G.selected = null;
    render();
  }
}

function onEnemyHeroClick(){
  if(G.over || G.phase !== "play" || G.turn !== 0 || !G.selected) return;
  if(!tauntGate(1)){ toast("必须先攻击护阵随从"); return; }
  attack(G.selected, 1, null);
  G.selected = null;
  render();
}

function showEnd(res){
  const title = res === 1 ? "胜利！" : res === -1 ? "失败" : "平局";
  const sub = res === 1 ? "你摧毁了对手的基地。" : res === -1 ? "你的基地被攻破了。" : "双方同时倒下。";
  const cls = res === 1 ? "win" : res === -1 ? "lose" : "draw";
  SFX.play(res === 1 ? "win" : res === -1 ? "lose" : "warn");
  const mark = res === 1 ? "\u2726" : res === -1 ? "\u2715" : "=";
  const myHp = Math.max(0, G.p[0].hp), foeHp = Math.max(0, G.p[1].hp);
  $("modalBody").innerHTML = '<div class="end-badge ' + cls + '">' + mark + '</div>' +
    '<h2>' + title + '</h2><p class="center">' + sub + '</p>' +
    '<div class="end-stats"><span>你 <b>' + myHp + '</b></span><i></i><span>对手 <b>' + foeHp + '</b></span><i></i><span>共 <b>' + Math.max(1, Math.round(G.turnCount / 2)) + '</b> 回合</span></div>' +
    '<div class="end-actions"><button class="btn" id="againBtn">再来一局</button>' +
    '<button class="btn ghost2" id="backBtn">回大厅</button></div>';
  $("modalMask").classList.add("show");
  $("againBtn").onclick = function(){ $("modalMask").classList.remove("show"); newGame(); };
  $("backBtn").textContent = (window.__SHELL && window.__SHELL.open) ? "回首页" : "回大厅";
  $("backBtn").onclick = function(){
    $("modalMask").classList.remove("show");
    if(window.__SHELL && window.__SHELL.open) window.__SHELL.open(); else location.href = "../";
  };
  try{ document.dispatchEvent(new CustomEvent("bc:end", { detail:{ res:res, turns:Math.max(1, Math.round(G.turnCount / 2)) } })); }catch(e){}
}

function showHelp(){
  const rows = EL_ORDER.map(function(el){
    const k = KW[EL_KW[el]];
    return '<tr><td>' + EL_CN[el] + '</td><td><b>' + k.name + '</b></td><td>' + k.text + '</td></tr>';
  }).join("");
  $("modalBody").innerHTML =
    '<h2>玩法与关键词</h2>' +
    '<div class="help-scope"><span>本局出题范围 <b>' + scopeCompact() + '</b></span><button id="helpScope">改范围</button></div>' +
    '<p><b>只有一条资源：行动力</b>（英雄条上的闪电）。双方 40 点生命，把对手打完就赢。</p>' +
    '<p>每回合开始先答 <b>5 道题</b>：<b>答对几题就是几点行动力</b>（5 题全对 = 5 点，一题没对也保底 1 点，不至于整回合空过）。答错不扣血，只是这回合少点。用不完不累积，下回合重新答 5 题。</p>' +
    '<p><b>出牌花卡面点数，攻击花 1 点</b>，两者共用这一个池子——所以答得好 = 这回合能做更多事。点数不够时手牌会变暗、随从动不了，画面会直接告诉你差多少。</p>' +
    '<p><b>英雄技能</b>：英雄条上的方形按钮就是你的英雄技能，名字和花费写在英雄名旁边。每回合限一次，花 1~3 点行动力，和出牌抢同一个池子——所以多答对一题，往往等于多放一次技能。</p>' +
    '<p><b>队长就是你《边境守城》里的英雄</b>：111 位全部可选，名字、立绘、元素、星级照旧，技能名也是各自在《边境守城》里的原技能名。<b>一人一个独有技能，没有重样</b>——照原描述改成本作的回合制打法：打随从（攻击最高的 / 攻击最低的 / 随机几个 / 全场）、直击英雄、霜缚、削攻、圣佑、召唤随从、加身板、抽牌、回行动力，组合各不相同。费用看星级：3 星 1 点、4 星 2 点、5 星 3 点，每回合限一次。首页「选择英雄」可按元素筛，悬停技能名能看完整结算。</p>' +
    '<p><b>操作手感</b>：点手牌，卡会飞进战场再落地；选中自己的随从后，鼠标会牵出一条红色虚线帮你瞄准，点对面的随从或英雄就出招。右上角的「♪」可以关掉音效（默认开，手机命中会轻震）。结束回合时如果还剩 2 点以上行动力没花，按钮会先变成「确认结束」，再点一次才真的交回回合。</p>' +
    '<p>另外每个随从每回合只能出手一次，出手后卡面变灰并标「已行动」；刚入场的随从（疾袭除外）当回合不能动，标「待命」，下回合才亮绿边。对手有护阵随从时必须先解掉。牌库抽空后力竭逐渐加重。</p>' +
    '<p>每张牌只有一个关键词，按元素固定：</p>' +
    '<table class="kwtable"><thead><tr><th>元素</th><th>关键词</th><th>效果</th></tr></thead><tbody>' + rows + '</tbody></table>' +
    '<div class="help-actions"><button class="btn" id="helpOk">知道了</button>' +
    '<button class="btn ghost2" id="tutReplay">看一遍新手教学</button></div>';
  $("modalMask").classList.add("show");
  $("helpOk").onclick = function(){ $("modalMask").classList.remove("show"); };
  $("helpScope").onclick = function(){ $("modalMask").classList.remove("show"); openScopeModal(); };
  $("tutReplay").onclick = function(){ $("modalMask").classList.remove("show"); newGame(true); };
}

let toastTimer = null;
function toast(msg){
  const t = $("toast");
  if(!t) return;
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ t.classList.remove("show"); }, 1300);
}

function hideToast(){
  const t = $("toast");
  if(!t) return;
  clearTimeout(toastTimer);
  t.classList.remove("show");
}

function $(id){ return document.getElementById(id); }

/* ---------- 新手教学：固定牌组 + 分步引导（首场自动开场） ---------- */
const TUT_KEY = "bc_tut_v1";

const TUT_STEPS = [
  {wait:"start", btn:"开始教学",
   tip:"规则只有一条资源：行动力（闪电）。每回合答题拿点，出牌和攻击都花它；40 点血打完就赢。这三回合我带你走一遍。"},
  {wait:"skill", focus:"#mySkill",
   tip:"先认识英雄技能：你操控的是「赤霄」，技能「焰刃重斩」花 2 点行动力——打攻击最高的随从 2 点并削它 1 攻；他场上没人，就直接直击 2 点。点一下英雄条上的方形按钮试试。"},
  {wait:"play", focus:"#myHand .minion:nth-child(1)",
   tip:"技能和出牌抢同一条行动力。现在点这张 1 点的「维修学徒」——出牌花卡面点数，1 点就是 1 点行动力。"},
  {wait:"end", focus:"#btnEnd",
   tip:"它刚上场，这一回合还不能攻击（登场延迟）。点右下「结束回合」，把回合交给对手。"},
  {wait:"aiturn",
   tip:"对手也放了一个 2/2 上场，但它这回合不会打你。"},
  {wait:"mark", focus:"#mineBoard .minion:nth-child(1)",
   tip:"现在你的随从可以动了，但出手还要再花 1 点行动力。点它选中（蓝色描边就是选中）。"},
  {wait:"trade", focus:"#enemyBoard .minion:nth-child(1)",
   tip:"再点对手的随从：两边按攻击力互相扣血，这叫「交换」。"},
  {wait:"play", focus:"#myHand .minion:nth-child(1)",
   tip:"这回合还剩 3 点。出这张 2 点的「坚垒」——它带「护阵」，对手必须先打它，才能打你的英雄。"},
  {wait:"end", focus:"#btnEnd",
   tip:"护阵挡在前面，你的英雄就安全。再结束一次回合。"},
  {wait:"aiturn",
   tip:"对手又补了一个随从。看它场上没有护阵——所以你可以直接直击。"},
  {wait:"play", focus:"#myHand .minion:nth-child(1)",
   tip:"出这张「炽热」：它带「疾袭」，入场当回合就能攻击，代价是血少。"},
  {wait:"mark", focus:"#mineBoard .minion:last-child",
   tip:"选中刚上场的「炽热」。"},
  {wait:"face", focus:"#enemyBar",
   tip:"这次别点随从，直接点对手头像——这叫「直击」，一下 3 点，40 点打完就赢。"},
  {wait:"done", btn:"开始正式对局",
   tip:"规则就这些：答题拿点 → 出牌 / 交换 / 直击 → 结束回合。其他牌只是身材加一个关键词，悬停卡片就能看到它的意思。"}
];

function tutStep(){ return (TUT && TUT.on) ? TUT_STEPS[TUT.step] : null; }

function tutFire(name){
  const s = tutStep();
  if(!s || s.wait !== name) return;
  tutNext();
}

function tutNext(){
  if(!TUT || !TUT.on) return;
  TUT.step++;
  if(TUT.step >= TUT_STEPS.length){ tutFinish(); return; }
  tutPaint();
}

function tutPaint(){
  const ui = $("tutUI");
  if(!ui) return;
  Array.prototype.forEach.call(document.querySelectorAll(".tut-focus"), function(e){
    if(e.classList) e.classList.remove("tut-focus");
  });
  const s = tutStep();
  if(!s){ ui.classList.remove("show"); const sh0 = $("tutShade"); if(sh0) sh0.classList.remove("show"); return; }
  ui.classList.add("show");
  const sh = $("tutShade");
  if(sh){ if(s.focus) sh.classList.add("show"); else sh.classList.remove("show"); }
  const no = $("tutStepNo"), tx = $("tutText"), btn = $("tutBtn");
  if(no) no.textContent = (TUT.step + 1) + " / " + TUT_STEPS.length;
  if(tx) tx.textContent = s.tip;
  const tipBox = ui.querySelector ? ui.querySelector(".tut-tip") : null;
  if(tipBox && tipBox.classList){
    tipBox.classList.remove("pos-top", "pos-bottom", "pos-mid");
    const f = s.focus || "";
    tipBox.classList.add(!f ? "pos-mid" : (/^#myHand|^#mineBoard|^#btnEnd/.test(f) ? "pos-top" : "pos-bottom"));
  }
  if(btn){
    btn.style.display = s.btn ? "" : "none";
    if(s.btn) btn.textContent = s.btn;
  }
  if(s.focus){
    const el = document.querySelector(s.focus);
    if(el && el.classList) el.classList.add("tut-focus");
  }
}

function tutFinish(){
  try{ localStorage.setItem(TUT_KEY, "1"); }catch(e){}
  TUT = null;
  const ui = $("tutUI");
  if(ui) ui.classList.remove("show");
  const sh = $("tutShade"); if(sh) sh.classList.remove("show");
  Array.prototype.forEach.call(document.querySelectorAll(".tut-focus"), function(e){
    if(e.classList) e.classList.remove("tut-focus");
  });
  newGame();
}

function tutWanted(){
  try{ return !localStorage.getItem(TUT_KEY); }catch(e){ return false; }
}

/* 教学三张手牌：一张素卡、一张护阵、一张疾袭；数值刻意压低，保证配合引导走得通 */
function tutCard(id, cost, atk, hp, kw){
  const h = findHero(id) || { id:"newbie", name:"新兵", el:"mech", star:3 };
  const c = makeCard(h);
  c.cost = cost; c.atk = atk; c.hp = hp; c.maxHp = hp;
  c.kw = kw || null;
  c.taunt = kw === "taunt";
  c.shield = kw === "shield";
  c.canAttack = false; c.frozen = false;
  return c;
}

/* 牌库放"英雄原形"，抽牌时仍走 makeCard，立绘与数值都能正常派生 */
function tutDeck(id, n){
  const h = findHero(id) || { id:"newbie", name:"新兵", el:"mech", star:3, atk:85 };
  const out = [];
  for(let i = 0; i < n; i++) out.push({ id:h.id, name:h.name, el:h.el, star:h.star, atk:h.atk, lim:false });
  return out;
}

function setupTutorial(){
  TUT = { on:true, step:0 };
  const me = G.p[0], ai = G.p[1];
  me.hand = [tutCard("weixiu", 1, 2, 3, "bones"), tutCard("bulwark", 2, 2, 4, "taunt"), tutCard("scorching", 2, 3, 1, "charge")];
  me.deck = tutDeck("weixiu", 6);
  ai.hand = [tutCard("bopu", 1, 2, 2, null), tutCard("bopu", 1, 2, 2, null)];
  ai.deck = tutDeck("bopu", 6);
  me.hero = heroById("chixiao");       // 教学固定「赤霄」（火·1 点），演示技能空场直击
  ai.hero = heroById("katherine");     // 对手「凯瑟琳」（水·2 点）
  me.ap = AP_CAP; ai.ap = AP_CAP;      // 教学局不答题，直接给满行动力，免得卡住引导步骤
  G.phase = "play";
  G.turn = 0;
  G.turnCount = 0;
  log("教学局开始：跟着提示点就行，也可以随时点「跳过教学」。");
  render();
}

/* ---------- 战前答题：每回合开始赚行动力 ----------
   题库来自《边境守城》（assets/quiz-bank.js → window.BC_QUIZ），出题范围在首页自选，
   存 localStorage["bc_quiz_scope_v1"] = {subs:[...], grades:[...]}。
   每回合 5 题，答对 1 题 = 1 点行动力（0 对保底 1 点，上限 5），答完才进 play 相位。 */
const QUIZ = { on:false, qs:[], i:0, ok:0, lock:false, seen:{} };

function flashChip(cls){
  if(cls === "warn") SFX.play("warn");
  const chip = $("actChip");
  if(!chip) return;
  chip.classList.remove(cls);
  void chip.offsetWidth;
  chip.classList.add(cls);
  setTimeout(function(){ chip.classList.remove(cls); }, 600);
}

function quizScope(){
  const B = window.BC_QUIZ;
  let raw = null;
  try{ raw = JSON.parse(localStorage.getItem(QUIZ_KEY) || "null"); }catch(e){}
  const subs = (raw && raw.subs && raw.subs.length) ? raw.subs : (B ? B.subs.slice() : []);
  const grades = (raw && raw.grades && raw.grades.length) ? raw.grades : (B ? B.grades.slice() : []);
  return { subs:subs, grades:grades };
}

/* ---------- v15：局内出题范围 ---------- */
const SUB_ABBR = { "语文": "语", "数学": "数", "英语": "英" };

/* 压成一行短文本：语·数·英 · 4上·5上·6上 */
function scopeCompact(sc){
  sc = sc || quizScope();
  const subs = (sc.subs || []).map(function(s){ return SUB_ABBR[s] || String(s).slice(0, 1); }).join("·");
  const gr = (sc.grades || []).map(function(g){
    const m = /([一二三四五六])年级/.exec(g);
    const d = m ? String("一二三四五六".indexOf(m[1]) + 1) : g;
    return d + (/下册/.test(String(g)) ? "下" : "上");
  }).join("·");
  return subs + " · " + gr;
}

/* 局内可改出题范围：换牌面板上给入口，帮助弹窗里也能改（改完下一回合生效） */
function openScopeModal(onDone, msg){
  let m = document.getElementById("scopeMask");
  if(!m){
    m = document.createElement("div");
    m.id = "scopeMask";
    m.className = "quiz-mask";
    document.body.appendChild(m);
  }
  function close(){
    m.classList.remove("show");
    if(typeof onDone === "function") onDone();
  }
  function paint(){
    const B = window.BC_QUIZ;
    if(!B || !B.items || !B.items.length){
      m.innerHTML = '<div class="qz-panel qz-scope">' +
        '<div class="qz-head"><span class="qz-step">出题范围</span></div>' +
        '<p class="qz-note">题库没加载出来，刷新一下再试。</p>' +
        '<button class="qz-btn" id="scOk">关掉</button></div>';
      m.classList.add("show");
      document.getElementById("scOk").onclick = close;
      return;
    }
    const sc = quizScope();
    const chip = function(on, txt, k, v){
      return '<button class="qz-chip' + (on ? " on" : "") + '" data-k="' + k + '" data-v="' + v + '">' + txt + '</button>';
    };
    m.innerHTML =
      '<div class="qz-panel qz-scope">' +
        '<div class="qz-head">' +
          '<span class="qz-step">出题范围</span>' +
          '<span class="qz-ap">⚡ 范围内 <b>' + quizPool().length + '</b><i>题</i></span>' +
        '</div>' +
        '<p class="qz-note qz-scope-note">每回合开始按这个范围出 <b>' + QUIZ_N + '</b> 道题，答对几题就拿几点行动力（全对 5 点）。开局前先选好；对局中改会从下一回合起生效。</p>' +
        '<div class="qz-scope-row"><span>科目</span>' + B.subs.map(function(x){ return chip(sc.subs.indexOf(x) >= 0, x, "sub", x); }).join("") + '</div>' +
        '<div class="qz-scope-row"><span>年级</span>' + B.grades.map(function(x){ return chip(sc.grades.indexOf(x) >= 0, String(x).replace("上册", ""), "grade", x); }).join("") + '</div>' +
        '<p class="qz-scope-hint">题库共 ' + B.items.length + ' 道，来自《边境守城》</p>' +
        '<button class="qz-btn" id="scOk">确定</button>' +
      '</div>';
    m.classList.add("show");
    Array.prototype.forEach.call(m.querySelectorAll(".qz-chip"), function(el){
      el.onclick = function(){
        const now = quizScope();
        const isSub = el.dataset.k === "sub";
        const list = isSub ? now.subs.slice() : now.grades.slice();
        const v = el.dataset.v;
        const at = list.indexOf(v);
        if(at >= 0){
          if(list.length <= 1){ toast("至少留一个" + (isSub ? "科目" : "年级")); return; }
          list.splice(at, 1);
        }else{
          list.push(v);
        }
        try{ localStorage.setItem(QUIZ_KEY, JSON.stringify(isSub ? { subs: list, grades: now.grades } : { subs: now.subs, grades: list })); }catch(e){}
        paint();
      };
    });
    document.getElementById("scOk").onclick = function(){
      close();
      toast("出题范围：" + scopeCompact() + " · " + (msg || "下一回合生效"));
    };
  }
  paint();
}

function quizPool(){
  const B = window.BC_QUIZ;
  if(!B || !B.items || !B.items.length) return [];
  const sc = quizScope();
  return B.items.filter(function(x){
    return sc.subs.indexOf(B.subs[x[0]]) >= 0 && sc.grades.indexOf(B.grades[x[1]]) >= 0;
  });
}

/* 抽 n 道没出过的；池子不够就清空记忆重来 */
function quizPick(pool, n){
  if(!pool.length) return [];
  if(pool.length <= n) return pool.slice(0, n);
  let src = pool.filter(function(q){ return !QUIZ.seen[q[3]]; });
  if(src.length < n){ QUIZ.seen = {}; src = pool; }
  const rest = src.slice(), out = [];
  for(let i=0;i<n && rest.length;i++) out.push(rest.splice(Math.floor(Math.random()*rest.length), 1)[0]);
  out.forEach(function(q){ QUIZ.seen[q[3]] = 1; });
  return out;
}

function quizHost(){
  let m = document.getElementById("quiz");
  if(!m){
    m = document.createElement("div");
    m.id = "quiz";
    m.className = "quiz-mask";
    document.body.appendChild(m);
  }
  return m;
}

/* 返回 true = 已弹出答题（相位已锁成 quiz）；false = 没有可用题库，按「答对 1 题」保底 4 点 */
function quizBegin(){
  const pool = quizPool();
  if(!pool.length){
    G.p[0].ap = 3;                     // 题库为空（几乎不会发生）：给 3 点保底，别卡住对局
    return false;
  }
  QUIZ.on = true; QUIZ.i = 0; QUIZ.ok = 0; QUIZ.lock = false; QUIZ.res = [];
  QUIZ.qs = quizPick(pool, QUIZ_N);
  G.phase = "quiz";
  G.selected = null;
  renderQuiz();
  return true;
}

function renderQuiz(){
  const B = window.BC_QUIZ, m = quizHost();
  m.classList.add("show");
  if(QUIZ.i >= QUIZ.qs.length) return renderQuizSettle();
  const q = QUIZ.qs[QUIZ.i];
  const ap = Math.min(AP_CAP, QUIZ.ok);   // 作答过程中显示"已答对几点"，保底 1 点留到结算
  let dots = "";
  for(let k = 0; k < QUIZ.qs.length; k++){
    const st = QUIZ.res[k] === true ? "ok" : (QUIZ.res[k] === false ? "no" : (k === QUIZ.i ? "now" : ""));
    dots += '<i class="' + st + '"></i>';
  }
  m.innerHTML =
    '<div class="qz-panel">' +
      '<div class="qz-head">' +
        '<span class="qz-step">回合 ' + (G.turnCount + 1) + ' · 第 ' + (QUIZ.i + 1) + '/' + QUIZ.qs.length + ' 题</span>' +
        '<span class="qz-ap">⚡ 已得行动力 <b>' + ap + '</b><i>/' + AP_CAP + '</i></span>' +
      '</div>' +
      '<div class="qz-dots">' + dots + '</div>' +
      '<div class="qz-tag">' + esc(B.subs[q[0]]) + ' · ' + esc(B.grades[q[1]]) + '<em>' + esc(q[2]) + '</em></div>' +
      '<div class="qz-q">' + esc(q[3]) + '</div>' +
      '<div class="qz-opts">' + q[4].map(function(o, k){
        return '<button class="qz-opt" data-k="' + k + '"><i>' + "ABCD".charAt(k) + '</i><span>' + esc(o) + '</span></button>';
      }).join("") + '</div>' +
      '<div class="qz-verdict" id="qzVerdict"></div>' +
      '<div class="qz-foot"><button class="qz-skip" id="qzSkip">不答了</button><span>答对 1 题 = 1 点行动力（全对 5 点，0 对保底 1 点）· 出牌攻击都花它</span></div>' +
    '</div>';
  Array.prototype.forEach.call(m.querySelectorAll(".qz-opt"), function(el){
    el.onclick = function(){ quizAnswer(+el.dataset.k); };
  });
  const skip = $("qzSkip");
  if(skip) skip.onclick = quizFinish;
}

function quizAnswer(k){
  if(QUIZ.lock) return;
  const q = QUIZ.qs[QUIZ.i];
  QUIZ.lock = true;
  const right = q[5], ok = k === right;
  if(ok) QUIZ.ok++;
  QUIZ.res[QUIZ.i] = ok;
  Array.prototype.forEach.call(document.querySelectorAll(".qz-opt"), function(el){
    const kk = +el.dataset.k;
    el.disabled = true;
    if(kk === right) el.classList.add("right");
    else if(kk === k) el.classList.add("wrong");
  });
  const v = $("qzVerdict");
  if(v){
    v.className = "qz-verdict show " + (ok ? "ok" : "no");
    v.innerHTML = '<b>' + (ok ? "答对 · 行动力 +1" : "答错 · 正确答案 " + "ABCD".charAt(right) + "（这题没有行动力）") + '</b>' +
      (q[6] ? '<em>' + esc(q[6]) + '</em>' : "");
  }
  setTimeout(function(){
    QUIZ.i++; QUIZ.lock = false;
    if(QUIZ.i >= QUIZ.qs.length) renderQuizSettle(); else renderQuiz();
  }, ok ? 620 : 1180);
}

function renderQuizSettle(){
  const m = quizHost();
  m.classList.add("show");
  const p = G.p[0];
  const total = QUIZ.qs.length || QUIZ_N;
  p.ap = apOfQuiz(QUIZ.ok);
  render();
  const full = p.ap >= AP_MAX;
  const rate = Math.round(QUIZ.ok / total * 100);
  let dots = "";
  for(let k = 0; k < total; k++) dots += '<i class="' + (QUIZ.res[k] === false ? "no" : "ok") + '"></i>';
  m.innerHTML =
    '<div class="qz-panel qz-sum">' +
      '<div class="qz-head">' +
        '<span class="qz-step">本回合答题完成</span>' +
        '<span class="qz-ap">⚡ 行动力 <b>' + p.ap + '</b><i>/' + AP_MAX + '</i></span>' +
      '</div>' +
      '<div class="qz-dots big">' + dots + '</div>' +
      '<div class="qz-score"><b>' + QUIZ.ok + '</b><i>/ ' + total + '</i><span>题答对 · 正确率 ' + rate + '%</span></div>' +
      '<div class="qz-gain">行动力 ' + p.ap + '<em>答对 ' + QUIZ.ok + ' 题 = ' + QUIZ.ok + ' 点' + (QUIZ.ok ? '' : '（0 对保底 1 点）') + (full ? " · 满格" : "") + '</em></div>' +
      '<p class="qz-note">行动力 = 这一回合答对的题数（5 题全对 = 5 点，0 对保底 1 点）。出牌花卡面点数、攻击花 1 点，共用这条点数；用不完不累积，下回合重新答 5 题。</p>' +
      '<button class="qz-btn" id="qzGo">进入回合</button>' +
    '</div>';
  const go = $("qzGo");
  if(go) go.onclick = quizFinish;
}

function quizFinish(){
  QUIZ.on = false; QUIZ.lock = false;
  const m = document.getElementById("quiz");
  if(m) m.classList.remove("show");
  if(!G || G.over) return;
  /* 跳过答题也要按已答对数结算，别让人 0 点空过 */
  G.p[0].ap = apOfQuiz(QUIZ.ok);
  G.phase = "play";
  G.selected = null;
  render();
  const app = document.getElementById("app");
  if(app) app.classList.remove("ai-turn");
  const apNow = G.p[0].ap|0;
  if(!(TUT && TUT.on)){
    banner("你的回合", "行动力 " + apNow + " 点", "mine");
    SFX.play("turn");
  }
  if(apNow >= 4 && $("actChip")){
    $("actChip").classList.remove("gain"); void $("actChip").offsetWidth; $("actChip").classList.add("gain");
  }
}

/* ---------- 启动 ---------- */
document.addEventListener("DOMContentLoaded", function(){
  $("btnRestart").onclick = function(){
    if(TUT && TUT.on){ closeModal(); tutFinish(); return; }
    if(G && !G.over && G.phase === "play" && !confirm("放弃当前对局，重新开始？")) return;
    closeModal();
    newGame();
  };
  $("btnEnd").onclick = endTurn;
  const sb = $("btnSfx");
  if(sb){
    sb.classList.toggle("off", !SFX.isOn());
    sb.title = SFX.isOn() ? "音效：开（点击关闭）" : "音效：关（点击开启）";
    sb.onclick = function(){
      const isOn = SFX.toggle();
      sb.classList.toggle("off", !isOn);
      sb.title = isOn ? "音效：开（点击关闭）" : "音效：关（点击开启）";
      toast(isOn ? "音效已开" : "音效已关");
    };
  }
  document.addEventListener("pointerdown", function(){ SFX.unlock(); }, { once:true });
  aimInit();
  document.addEventListener("click", function(e){
    if(!G || !G.selected) return;
    const t = e.target;
    if(!t || typeof t.closest !== "function") return;
    if(t.closest(".minion") || t.closest("#enemyBar") || t.closest("#mySkill")) return;
    G.selected = null;
    aimHide();
    render();
  }, true);
  $("btnHelp").onclick = showHelp;
  document.querySelector(".back").onclick = function(){
    if(window.__SHELL && window.__SHELL.open){
      if(G && !G.over && G.phase === "play" && !confirm("当前对局还没结束，回首页会放弃这一局，继续？")) return;
      closeModal();
      window.__SHELL.open();
      return;
    }
    location.href = "../";
  };
  const tb = $("tutBtn"), ts = $("tutSkip");
  if(tb) tb.onclick = function(){
    const s = tutStep();
    if(!s || !s.btn) return;
    if(s.wait === "done") tutFinish(); else tutNext();
  };
  if(ts) ts.onclick = function(){ tutFinish(); };
  const skipTut = /[?&]tut=0/.test(location.search);
  if(window.__SHELL && window.__SHELL.boot) window.__SHELL.boot(skipTut);
  else if(tutWanted() && !skipTut) newGame(true);
  else newGame();
});

function closeModal(){
  const m = $("modalMask");
  if(m) m.classList.remove("show");
}

/* 调试/自测钩子：headless 模拟用，不影响正常对局 */
/* ================= v13：手感层 =================
   音效（纯 WebAudio 合成，零素材）/ 出牌飞行 / 落地压扁 / 回合横幅 / 数字滚动 /
   瞄准线 / 结束回合二次确认。全部只加交互反馈，不改规则与数值。 */
const SFX = (function(){
  const KEY = "bc_sfx_v1";
  let on = true, ctx = null, bus = null, noiseBuf = null;
  try{ if(localStorage.getItem(KEY) === "0") on = false; }catch(e){}
  function ac(){
    if(ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return null;
    try{ ctx = new AC(); }catch(e){ ctx = null; return null; }
    bus = ctx.createGain();
    bus.gain.value = .6;
    bus.connect(ctx.destination);
    return ctx;
  }
  function unlock(){
    const c = ac();
    if(c && c.state === "suspended"){ try{ c.resume(); }catch(e){} }
  }
  function t(){ return ctx.currentTime; }
  function tone(f, dur, type, vol, to){
    if(!ac()) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(f, t());
    if(to) o.frequency.exponentialRampToValueAtTime(Math.max(24, to), t() + dur);
    g.gain.setValueAtTime(.0001, t());
    g.gain.exponentialRampToValueAtTime(vol, t() + Math.min(.016, dur * .3));
    g.gain.exponentialRampToValueAtTime(.0001, t() + dur);
    o.connect(g); g.connect(bus);
    o.start(); o.stop(t() + dur + .03);
  }
  function noise(dur, vol, freq, q){
    if(!ac()) return;
    if(!noiseBuf){
      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .7), ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for(let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass";
    bp.frequency.value = freq || 1200; bp.Q.value = q || 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(.0001, t());
    g.gain.exponentialRampToValueAtTime(vol, t() + .01);
    g.gain.exponentialRampToValueAtTime(.0001, t() + dur);
    s.connect(bp); bp.connect(g); g.connect(bus);
    s.start(); s.stop(t() + dur + .03);
  }
  let vibT = 0;
  function vib(ms){
    if(!on) return;
    const n = Date.now();
    if(n - vibT < 90) return;                 // 连击时别把手机震成按摩棒
    vibT = n;
    try{ if(navigator.vibrate) navigator.vibrate(ms); }catch(e){}
  }
  const bank = {
    pick:  function(){ tone(780, .05, "triangle", .07, 1020); },
    unpick:function(){ tone(430, .06, "triangle", .05, 330); },
    play:  function(){ tone(430, .09, "sine", .10, 250); noise(.10, .045, 1700, 1.2); },
    summon:function(){ tone(150, .16, "sine", .16, 84); noise(.13, .06, 500, .9); },
    land:  function(){ tone(230, .08, "sine", .10, 150); noise(.08, .05, 760, 1); },
    swing: function(){ noise(.13, .11, 2600, .8); tone(520, .10, "sawtooth", .035, 300); },
    hit:   function(){ noise(.16, .17, 900, .9); tone(175, .12, "square", .06, 92); vib(18); },
    face:  function(){ noise(.20, .17, 520, .8); tone(92, .26, "sine", .15, 48); vib([22, 40, 26]); },
    death: function(){ noise(.34, .13, 780, .7); tone(124, .30, "sawtooth", .06, 44); },
    heal:  function(){ tone(680, .12, "sine", .08, 780); setTimeout(function(){ tone(1010, .16, "sine", .06, 1060); }, 90); },
    skill: function(){ tone(300, .24, "triangle", .09, 940); noise(.26, .06, 1900, .6); },
    draw:  function(){ noise(.09, .035, 2200, .8); },
    tear:  function(){ noise(.26, .10, 3400, .7); tone(880, .10, "sawtooth", .03, 260); vib(12); },
    rip:   function(){ noise(.18, .13, 2400, .8); },
    pop:   function(){ tone(720, .07, "triangle", .07, 1180); },
    boom:  function(){ tone(96, .46, "sine", .20, 42); noise(.34, .10, 420, 1.1); vib(26); },
    chime: function(){ [784, 988, 1175, 1568].forEach(function(f, i){ setTimeout(function(){ tone(f, .24, "sine", .06); }, i * 62); }); },
    sparkle:function(){ [1046, 1318, 1568].forEach(function(f, i){ setTimeout(function(){ tone(f, .18, "sine", .05); }, i * 70); }); },
    turn:  function(){ tone(392, .12, "sine", .06); setTimeout(function(){ tone(587, .18, "sine", .06); }, 110); },
    warn:  function(){ tone(226, .09, "square", .05, 176); },
    win:   function(){ [523, 659, 784, 1047].forEach(function(f, i){ setTimeout(function(){ tone(f, .22, "triangle", .08); }, i * 105); }); },
    lose:  function(){ [392, 311, 233].forEach(function(f, i){ setTimeout(function(){ tone(f, .30, "sine", .08); }, i * 150); }); }
  };
  /* 录屏用：把对局音效总线接到 MediaRecorder，供线上抓真实音轨（不影响正常播放） */
  let rd = null, rchunks = [];
  function recStart(){
    const c = ac(); if(!c || rd) return false;
    const dest = c.createMediaStreamDestination();
    bus.connect(dest);
    rchunks = [];
    rd = new MediaRecorder(dest.stream, { mimeType: "audio/webm" });
    rd.ondataavailable = function(e){ if(e.data && e.data.size) rchunks.push(e.data); };
    rd._dest = dest;
    rd.start(200);
    return true;
  }
  function recStop(){
    return new Promise(function(res){
      if(!rd){ res(""); return; }
      const r = rd; rd = null;
      r.onstop = function(){
        try{ bus.disconnect(r._dest); }catch(e){}
        const fr = new FileReader();
        fr.onload = function(){ res(String(fr.result).split(",")[1] || ""); };
        fr.readAsDataURL(new Blob(rchunks, { type: "audio/webm" }));
      };
      try{ r.stop(); }catch(e){ res(""); }
    });
  }
  function play(name){ if(!on) return; try{ unlock(); (bank[name] || function(){})(); }catch(e){} }
  function toggle(){
    on = !on;
    try{ localStorage.setItem(KEY, on ? "1" : "0"); }catch(e){}
    if(on) play("pick");
    return on;
  }
  return { play: play, unlock: unlock, toggle: toggle, isOn: function(){ return on; }, vib: vib, recStart: recStart, recStop: recStop };
})();

/* 数字滚动：行动力 / 血量变动时不要“跳变” */
function tweenNum(el, to){
  if(!el) return;
  const target = Math.round(to);
  const from = parseInt(el.textContent, 10);
  if(!isFinite(from) || from === target || target < 0){ el.textContent = target; return; }
  const dur = 260, t0 = (window.performance && performance.now) ? performance.now() : Date.now();
  if(el._raf && window.cancelAnimationFrame) cancelAnimationFrame(el._raf);
  const step = function(){
    const now = (window.performance && performance.now) ? performance.now() : Date.now();
    const k = Math.min(1, (now - t0) / dur);
    el.textContent = Math.round(from + (target - from) * (1 - Math.pow(1 - k, 3)));
    if(k < 1){ el._raf = requestAnimationFrame(step); } else { el.textContent = target; el._raf = 0; }
  };
  el._raf = requestAnimationFrame(step);
}

/* 回合横幅 */
let tbTimer = null;
function banner(title, sub, cls){
  let b = document.getElementById("turnBanner");
  if(!b){ b = document.createElement("div"); b.id = "turnBanner"; document.body.appendChild(b); }
  b.innerHTML = '<b>' + title + '</b>' + (sub ? '<i>' + sub + '</i>' : '');
  b.className = "show" + (cls ? " " + cls : "");
  document.body.classList.add("tb-on");
  clearTimeout(tbTimer);
  tbTimer = setTimeout(function(){ b.className = ""; document.body.classList.remove("tb-on"); }, 1150);
}

/* 出牌飞行：手牌 clone 沿弧线飞进战场，落地压扁 + 尘土环 */
function flyCard(uid, fromRect){
  const el = document.querySelector('.minion[data-side="0"][data-uid="' + uid + '"]');
  if(!el || !fromRect || typeof el.getBoundingClientRect !== "function") return;
  const to = el.getBoundingClientRect();
  if(!to.width){ return; }
  const d = el.cloneNode(true);
  ["selected","targetable","ready","playable","dim","va-enter","va-land","va-draw","frozen","dead"].forEach(function(c){ d.classList.remove(c); });
  d.removeAttribute("data-uid");
  d.removeAttribute("data-side");
  d.style.cssText = "position:fixed;left:" + fromRect.left + "px;top:" + fromRect.top + "px;width:" + fromRect.width + "px;height:" + fromRect.height + "px;" +
    "margin:0;z-index:97;pointer-events:none;border-radius:14px;transform-origin:50% 60%;will-change:transform,opacity;" +
    "box-shadow:0 26px 40px -22px rgba(8,24,44,.85)";
  const layer = document.getElementById("fx") || document.body;
  layer.appendChild(d);
  el.style.visibility = "hidden";
  const dx = to.left - fromRect.left, dy = to.top - fromRect.top;
  const sc = Math.max(.8, Math.min(1.3, to.width / fromRect.width));
  const anim = d.animate([
    { transform: "translate(0px,0px) rotate(-5deg) scale(1)", opacity: 1, offset: 0 },
    { transform: "translate(" + (dx * .5).toFixed(1) + "px," + (dy * .5 - 54).toFixed(1) + "px) rotate(4deg) scale(" + (sc * .96).toFixed(2) + ")", opacity: 1, offset: .52 },
    { transform: "translate(" + dx.toFixed(1) + "px," + (dy - 8).toFixed(1) + "px) rotate(0deg) scale(" + (sc * 1.06).toFixed(2) + ")", opacity: 1, offset: .82 },
    { transform: "translate(" + dx.toFixed(1) + "px," + dy.toFixed(1) + "px) rotate(0deg) scale(" + sc.toFixed(2) + ")", opacity: 1, offset: 1 }
  ], { duration: 330, easing: "cubic-bezier(.22,.72,.28,1)", fill: "forwards" });
  const done = function(){
    if(d.parentNode) d.parentNode.removeChild(d);
    el.style.visibility = "";
    el.classList.add("va-land");
    setTimeout(function(){ el.classList.remove("va-land"); }, 460);
    SFX.play("land");
    FX.dust(to.left + to.width / 2, to.bottom - 6);
  };
  if(anim && anim.finished) anim.finished.then(done).catch(done); else setTimeout(done, 340);
}

/* 瞄准线：选中自己的随从后，鼠标处拖一条虚线（桌面端） */
let aimSvg = null, aimPath = null;
function aimInit(){
  if(aimSvg) return;
  const NS = "http://www.w3.org/2000/svg";
  aimSvg = document.createElementNS(NS, "svg");
  aimSvg.setAttribute("id", "aim");
  aimSvg.setAttribute("viewBox", "0 0 100 100");
  aimSvg.setAttribute("preserveAspectRatio", "none");
  aimPath = document.createElementNS(NS, "path");
  aimPath.setAttribute("vector-effect", "non-scaling-stroke");
  aimSvg.appendChild(aimPath);
  document.body.appendChild(aimSvg);
  document.addEventListener("pointermove", function(e){
    if(!G || !G.selected || !aimSvg) return;
    aimAt(e.clientX, e.clientY);
  });
}
function aimAt(x, y){
  if(!G || !G.selected || !aimSvg) return;
  const el = FX.node(0, G.selected.uid);
  if(!el || typeof el.getBoundingClientRect !== "function") return aimHide();
  const r = el.getBoundingClientRect();
  if(!r.width) return aimHide();
  const x0 = r.left + r.width / 2, y0 = r.top + r.height * .34;
  const w = window.innerWidth, h = window.innerHeight;
  const mx = (x0 + x) / 2, my = Math.min(y0, y) - Math.min(90, Math.abs(y0 - y) * .35);
  aimPath.setAttribute("d", "M" + (x0 / w * 100).toFixed(2) + " " + (y0 / h * 100).toFixed(2) +
    " Q" + (mx / w * 100).toFixed(2) + " " + (my / h * 100).toFixed(2) +
    " " + (x / w * 100).toFixed(2) + " " + (y / h * 100).toFixed(2));
  aimSvg.classList.add("show");
}
function aimHide(){ if(aimSvg) aimSvg.classList.remove("show"); }
let selHintShown = false;

window.__BC = {
  get G(){ return G; },
  newGame: newGame,
  startTurn: startTurn,
  playCard: playCard,
  attack: attack,
  endTurn: endTurn,
  passTurn: passTurn,
  aiPlay: aiPlay,
  finishMulligan: finishMulligan,
  setPhase: function(p){ G.phase = p; },
  render: render,
  tutStart: function(){ newGame(true); },
  get QUIZ(){ return QUIZ; },
  quizBegin: quizBegin, quizAnswer: quizAnswer, quizFinish: quizFinish,
  quizPool: quizPool, quizScope: quizScope, openScopeModal: openScopeModal, scopeCompact: scopeCompact, AP_BASE: AP_BASE, AP_CAP: AP_CAP,
  AP_ATTACK: AP_ATTACK, AP_MAX: AP_MAX, QUIZ_N: QUIZ_N, AI_AP: AI_AP, apOfQuiz: apOfQuiz,
  tutFire: tutFire, tutStep: tutStep, TUT_STEPS: TUT_STEPS,
  get TUT(){ return TUT; },
  startBattle: startBattle, tutWanted: tutWanted,
  KW: KW, EL_KW: EL_KW, HEROES: HEROES, ART_NUM: ART_NUM, FRAME_EL: FRAME_EL, EL_CN: EL_CN,
  HERO_LIST: HERO_LIST, SKILL_FX: SKILL_FX, artRetry: artRetry, fxText: fxText, fxShort: fxShort, skillText: skillText, heroById: heroById,
  useSkill: useSkill,
  derive: derive, buzzNum: buzzNum, esc: esc, artHtml: artHtml, findHero: findHero,
  toast: toast, cardHtml: cardHtml, SFX: SFX,
  get deck(){ return PLAYER_DECK; },
    flyCard: flyCard, banner: banner, aimHide: aimHide
};
})();
