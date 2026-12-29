/* 百卡乱斗 · 炉石式轻量回合随从对战（单机 AI）
   卡牌数据来自《边境守城》英雄池派生；第一版仅随从对战，技能特效后续接入。 */
(function(){
"use strict";

/* 从守城英雄池派生的精简牌库：id/name/star/el/atk/lim/skill/desc */
const HEROES = [{"id":"detective","name":"侦探","star":3,"el":"mech","atk":80,"lim":false,"skill":"洞察全局","desc":"下一题排除 1 个错误答案"},{"id":"archer","name":"神射手","star":3,"el":"nature","atk":100,"lim":false,"skill":"一箭穿云","desc":"对前 3 名敌人造成相当于攻击力 150% 的自然伤害"},{"id":"alchemist","name":"炼金师","star":3,"el":"mech","atk":100,"lim":false,"skill":"淘金热浪","desc":"15 秒内金币累积效率 +80%，期间答题正确对全场造成相当于攻击力 240% 的伤害并使 BOSS 中毒"},{"id":"missionary","name":"牧师","star":3,"el":"heaven","atk":80,"lim":false,"skill":"起死回生","desc":"若在 15 秒内战败，则立即复活并回复 3 心"},{"id":"king","name":"国王","star":4,"el":"heaven","atk":120,"lim":false,"skill":"挥金如土","desc":"城墙立即获得 1 层屏障（上限 6 层），20 秒内英雄攻击间隔 -10%，并额外造成 50 点天穹伤害"},{"id":"mermaid","name":"美人鱼","star":5,"el":"water","atk":180,"lim":false,"skill":"浪潮狂涌","desc":"卷起水流将敌人击退至起点并冻结 5 秒"},{"id":"unicorn","name":"独角兽","star":4,"el":"water","atk":150,"lim":false,"skill":"虹彩祝福","desc":"8 秒内英雄攻击间隔 -28%、威力 +18%，期间每次答对延长 1 秒（单次最多延长 6 秒）"},{"id":"dragon","name":"远古魔龙","star":5,"el":"fire","atk":200,"lim":false,"skill":"爆炎狂噬","desc":"吞掉所有小怪，对精英和 Boss 造成相当于攻击力 350% + 目标最大生命值 12%（封顶攻击力 800%）的火炎伤害"},{"id":"bomber","name":"轰炸狂","star":4,"el":"fire","atk":150,"lim":false,"skill":"狂轰乱炸","desc":"随机选取 3 名敌人，造成相当于攻击力 300% 的火炎范围伤害"},{"id":"magician","name":"魔术师","star":4,"el":"dream","atk":150,"lim":false,"skill":"惊喜魔术","desc":"抽取 1~13 的随机数，数字越大攻击段数越多，每段对随机一名敌人造成相当于攻击力 100% 的梦魇伤害，最后一击必定定身 3 秒"},{"id":"poseidon","name":"波塞冬","star":5,"el":"water","atk":200,"lim":false,"skill":"海洋主宰","desc":"卷起海龙卷，对全场敌人每秒造成相当于攻击力 120% 的水冰伤害，并持续冻结敌人 8 秒"},{"id":"mecha","name":"合金机甲","star":4,"el":"mech","atk":180,"lim":false,"skill":"全弹发射","desc":"10 秒内每秒对随机一名敌人造成相当于攻击力 130% 的机械伤害，期间全队攻击间隔 -10%"},{"id":"dracula","name":"德古拉","star":5,"el":"dream","atk":200,"lim":false,"skill":"血之拥抱","desc":"吸取目标最大生命值的 30%（单次封顶攻击力 800%），造成相当于吸取量 +100% 攻击力的范围伤害"},{"id":"fairy","name":"小仙子","star":4,"el":"nature","atk":120,"lim":false,"skill":"仙灵风","desc":"小旋风触发无需冷却，伤害提升至 60%（约 +50%），击退距离 +10%，15 秒内触发概率提升至 40%"},{"id":"windwhisperer","name":"风语者","star":5,"el":"nature","atk":200,"lim":false,"skill":"风过之处","desc":"狂风持续 8 秒，每秒对全场造成相当于攻击力 60% 的自然伤害并击退 30%，被击退至起点时额外造成相当于攻击力 100% 的自然伤害"},{"id":"cowboy","name":"西部牛仔","star":5,"el":"mech","atk":200,"lim":false,"skill":"枪决","desc":"枪决攒力 5 秒，每攒力 1 秒伤害 +20%，随后射杀生命值最高的敌人；有敌人逼近城墙时立即射击，小怪直接秒杀，Boss 受相当于攻击力 500% 的机械伤害"},{"id":"meteor","name":"陨星","star":5,"el":"dream","atk":200,"lim":false,"skill":"天空陨落","desc":"召唤 10 颗流星陆续坠落，每颗随机锁定，对大范围敌人造成相当于攻击力 300% 的梦魇伤害"},{"id":"navigator","name":"航海士","star":3,"el":"water","atk":80,"lim":false,"skill":"乘风破浪","desc":"召唤巨船撞向敌人，对首个撞击的敌人及其周围大范围敌人造成相当于攻击力 300% 的水冰伤害，命中后使其减速 30% 持续 3 秒，并将其击退至起点"},{"id":"scorching","name":"炽热","star":3,"el":"fire","atk":80,"lim":false,"skill":"萤火微光","desc":"萤火微光——我方下次造成的伤害 +100%（单次提升量封顶攻击力 800%）"},{"id":"inquisitor","name":"审判官","star":4,"el":"lightning","atk":120,"lim":false,"skill":"有罪判决","desc":"有罪判决——生命值最高的敌人被判定有罪，受到的雷电伤害 +50%，每 2 秒定住 1 秒，持续 15 秒"},{"id":"raphael","name":"拉斐尔","star":5,"el":"heaven","atk":150,"lim":false,"skill":"光辉神祠","desc":"光辉神祠——立即补 3 层屏障，10 秒内全队技能冷却速度 +25%，期间每次答对全队冷却 -0.5 秒；最前方敌人定身 5 秒，并以目标为中心展开光圈，光圈内敌人移速 -30%、天穹抗性 -10%、每秒受到相当于攻击力 40% 的伤害，持续 20 秒"},{"id":"wan","name":"妄","star":5,"el":"dream","atk":240,"lim":true,"skill":"狂欢时刻","desc":"狂欢时刻 12 秒，期间禁止释放其他英雄技能，妄每 3 秒发射彩带炮弹，对大范围敌人造成相当于攻击力 350% 的梦魇伤害，Boss 额外受到 350 点真实伤害；期间答题正确延长狂欢时刻 6 秒（单次狂欢最多延长 18 秒）；作为队长入编时自身攻击力变为全队攻击力总和的 80%，技能威力 +15%"},{"id":"genie","name":"神灯","star":4,"el":"fire","atk":150,"lim":false,"skill":"灯神祈愿","desc":"20 秒内每次答题无论对错都额外获得 50 金币，期间我方全体攻击力 +15% 持续 12 秒，释放时使最前方敌人定身 5 秒"},{"id":"zhezhi","name":"折枝","star":5,"el":"nature","atk":240,"lim":true,"skill":"山寺桃花开","desc":"山寺桃花开——全场飘落花瓣 30 秒，每秒对随机 2 名敌人造成相当于攻击力 100% 的自然伤害；连续命中同一敌人时攻击间隔 -0.1 秒（最低每 0.1 秒一次），额外造成 30 点真实伤害并使其减速 30%；每累计命中 20 次，定身最前方敌人 2 秒；作为队长入编时自身攻击力变为全队攻击力总和的 70%；技能期间英雄攻击间隔 -45%、威力 +45%"},{"id":"heiran","name":"墨染","star":4,"el":"water","atk":162,"lim":false,"skill":"墨竹点染","desc":"墨竹点染——队长位英雄的技能冷却立即 -8 秒（只对队长位生效）。该技能施放后立即进入冷却。"},{"id":"mystic","name":"秘术师","star":4,"el":"dream","atk":120,"lim":false,"skill":"星辰秘法","desc":"锁定 3 名敌人，间隔 0.35 秒，伤害提升至相当于攻击力的 15%"},{"id":"suiren","name":"燧人","star":5,"el":"fire","atk":180,"lim":false,"skill":"余烬薪传","desc":"引爆全部余烬，每层对随机敌人造成相当于攻击力 40% 的火炎伤害，并为全场敌人附加 3 层着火；随后 12 秒内敌人受到的火炎伤害 +15%"},{"id":"katherine","name":"凯瑟琳","star":5,"el":"water","atk":200,"lim":false,"skill":"霜棺","desc":"封锁随机 3 名敌人 3 秒（视为冻结），冰棺碎裂造成相当于攻击力 400% 的水冰伤害；命中已冻结目标时伤害 +50%，并对周围敌人范围伤害 75%"},{"id":"diangong","name":"电工","star":3,"el":"lightning","atk":100,"lim":false,"skill":"并联回路","desc":"消耗全部电荷，向随机敌人弹射，每节 1 次，每次造成相当于攻击力 100% 的雷电伤害；对同一目标连续命中每段 +20%（单次施放上限 +60%），最后一节附加定住 1 秒"},{"id":"zhupaoshi","name":"铸炮师","star":4,"el":"fire","atk":162,"lim":false,"skill":"弹道解算","desc":"15 秒内己方攻击附带范围伤害（对目标周围敌人造成相当于攻击力 70% 的火炎伤害），全队威力 +25%，期间每 3 秒额外发射 1 发炮弹，造成相当于攻击力 180% 的火炎伤害并使目标火炎属性抗性 -20%"},{"id":"guanxing","name":"占星学徒","star":3,"el":"dream","atk":80,"lim":false,"skill":"星轨偏移","desc":"10 秒内全队技能冷却速度 +35%，期间每次答对再使全队冷却 -0.5 秒"},{"id":"shenghen","name":"圣痕骑士","star":5,"el":"heaven","atk":200,"lim":false,"skill":"圣痕解放","desc":"消耗全部屏障（最多计 5 层），对全场敌人造成相当于攻击力 70% × 层数的天穹伤害；消耗 ≥3 层时附加 2 秒定身，并立即为城墙补 1 层屏障"},{"id":"swordsman","name":"夜明","star":5,"el":"lightning","atk":180,"lim":false,"skill":"居合斩","desc":"居合斩——消耗全部剑意，对全场敌人造成相当于攻击力 110% + 35% × 层数的雷电伤害，每击杀 1 名敌人返还 10% 冷却（最多 50%）"},{"id":"shopkeeper","name":"小掌柜","star":4,"el":"heaven","atk":150,"lim":false,"skill":"金算盘·铜钱雨","desc":"金算盘·铜钱雨——撒出全部铜钱，每枚对随机 1 名敌人造成相当于攻击力 90% 的天穹伤害；铜钱满 6 枚时，全场敌人天穹抗性 -10% 持续 10 秒，并获得 30 金币"},{"id":"falconer","name":"驭鹰人","star":4,"el":"nature","atk":150,"lim":false,"skill":"鹰击长空","desc":"鹰眼·裂空一击——放鹰扑击生命最高的敌人，造成相当于攻击力 350% 的自然伤害，目标生命每低 10% 伤害 +10%（残血斩杀），击杀返还 50% 技能冷却"},{"id":"gauss","name":"高斯","star":5,"el":"heaven","atk":240,"lim":true,"skill":"世界颠覆","desc":"世界颠覆——立起支点，将全场敌人向支点牵引并定身 3 秒，随后以支点为轴对全场敌人造成相当于攻击力 380% 的天穹伤害；每消耗 1 层支点额外追加相当于攻击力 60% 的天穹伤害（最多 360%）；技能结束时为城墙补 2 层屏障"},{"id":"fengine","name":"差分机","star":4,"el":"mech","atk":162,"lim":false,"skill":"差分驱动","desc":"差分驱动——12 秒内英雄攻击间隔 -25%、我方机械伤害 +15%，期间每 3 秒额外发射 1 发炮弹，对随机敌人造成相当于攻击力 200% 的机械伤害"},{"id":"qin","name":"琴音","star":5,"el":"lightning","atk":190,"lim":false,"skill":"旧日回响","desc":"旧日回响——回放战场记忆，对全场敌人造成相当于攻击力 300% 的雷电伤害，并追加其本波已受伤害 10% 的真实伤害（单次封顶攻击力 300%）；随后 10 秒内我方雷电伤害 +15%"},{"id":"shiyiren","name":"拾遗人","star":3,"el":"mech","atk":90,"lim":false,"skill":"旧物打捞","desc":"旧物打捞——对随机 2 名敌人各造成相当于攻击力 130% 的机械伤害，并使随机 2 名队友技能冷却 -1.2 秒"},{"id":"bell","name":"北境铃音","star":5,"el":"water","atk":200,"lim":false,"skill":"霜铃诏","desc":"指定位置生成冰霜区域 4 秒，每秒造成相当于攻击力 70% 的水冰伤害并减速 40%，消散时冻结 1.5 秒"},{"id":"ecko","name":"厄科","star":5,"el":"heaven","atk":180,"lim":false,"skill":"圣墟祈颂","desc":"圣光光环，全队增伤 20% 并治愈队友，持续 5 秒"},{"id":"bamboo","name":"青竹","star":5,"el":"nature","atk":180,"lim":false,"skill":"竹月筹策","desc":"竹纹阵法，范围内敌人护甲 -30%，全队攻速提升"},{"id":"ash","name":"灰烬","star":3,"el":"fire","atk":100,"lim":false,"skill":"薪火承续","desc":"向路径投放火种，生成烈焰区域 4 秒，每秒造成相当于攻击力 55% 的火炎伤害"},{"id":"pile","name":"筑桩师","star":3,"el":"nature","atk":80,"lim":false,"skill":"岩基构筑","desc":"为周围队友附加岩石护盾：攻击 +10%、攻速 +25%，持续 5 秒"},{"id":"ranger","name":"暗夜游侠","star":4,"el":"dream","atk":150,"lim":false,"skill":"幽影淬矢","desc":"射出淬毒弩箭，爆发暗影冲击，造成相当于攻击力 45% 的梦魇伤害并减速 28%，持续 4 秒"},{"id":"bellona","name":"贝洛娜","star":4,"el":"lightning","atk":130,"lim":false,"skill":"振鼓齐鸣","desc":"擂鼓鼓舞，范围内全队攻击 +25%、攻速 +20%，持续 5 秒"},{"id":"bulwark","name":"坚垒","star":4,"el":"nature","atk":150,"lim":false,"skill":"狮吼轰击","desc":"引导火炮轰击指定区域，大范围爆破，造成相当于攻击力 120% 的自然伤害，持续 2 秒"},{"id":"liangtian","name":"量天","star":4,"el":"mech","atk":150,"lim":false,"skill":"棱晶寒矢","desc":"发射冰棱重弩，落点炸开冰晶，造成相当于攻击力 60% 的机械伤害并减速 45%，持续 3.5 秒"},{"id":"relic","name":"遗迹巡矢","star":4,"el":"mech","atk":150,"lim":false,"skill":"巡礼破魔矢","desc":"射出光箭，落点环形波纹，造成相当于攻击力 95% 的机械伤害并减速 15%，持续 2.5 秒"},{"id":"luban","name":"鲁班","star":5,"el":"mech","atk":220,"lim":true,"skill":"百机变","desc":"临时强化一名己方作战单位，机械伤害 +40%，持续 20 秒"},{"id":"lumiere","name":"卢米埃尔","star":5,"el":"lightning","atk":220,"lim":true,"skill":"影戏重演","desc":"把记录里的技能原地重放一次，按 70% 威力结算；消耗 6 帧则 100% 威力重演并保留其控制"},{"id":"palasha","name":"帕拉莎","star":5,"el":"water","atk":210,"lim":true,"skill":"碎心","desc":"自碎 1 心（不致死），全队水冰伤害 +80%、全队威力 +50%，持续 12 秒，期间每次答对延长 1.5 秒（最多 9 秒）"},{"id":"michael","name":"米迦勒","star":5,"el":"heaven","atk":185,"lim":false,"skill":"炽天之盾","desc":"城墙获得 3 层圣盾，其间受到伤害 -40%，圣盾碎裂时对全场造成 300% 天穹伤害"},{"id":"hypatia","name":"希帕蒂娅","star":5,"el":"fire","atk":185,"lim":false,"skill":"抛物线","desc":"把前中段敌人拉向顶点并造成 260% 火炎伤害，之后 6 秒内其火炎抗性 -25%"},{"id":"nightwake","name":"夜未眠","star":5,"el":"dream","atk":175,"lim":false,"skill":"彻夜","desc":"全场敌人立即 +2 层困倦，已睡眠的敌人受到 350% 梦魇伤害并延长睡眠 2 秒"},{"id":"hengji","name":"衡玑","star":5,"el":"water","atk":170,"lim":false,"skill":"玉衡","desc":"预判下一批敌人并预先施加 30% 易伤，同时让接下来 3 题高亮正确项"},{"id":"dagululu","name":"达古琉璐","star":5,"el":"heaven","atk":180,"lim":false,"skill":"深海封印","desc":"把生命值最高的敌人拖入深海 3 秒（移出战场、不可被攻击也不攻击），返回时受到其已损失生命 40% 的天穹伤害（封顶攻击力 800%）"},{"id":"xingdou","name":"星斗","star":5,"el":"lightning","atk":175,"lim":false,"skill":"七星","desc":"标记 3 名敌人 10 秒，期间我方对其伤害 +30%，每次命中积 1 层星痕，满 10 层引爆 400% 雷电伤害"},{"id":"qingdeng","name":"青灯夫人","star":5,"el":"fire","atk":170,"lim":false,"skill":"青灯照夜","desc":"点燃全部鬼火，每盏造成 150% 火炎伤害并使其恐惧 1.5 秒（沿路径倒退）"},{"id":"feixian","name":"绯弦","star":5,"el":"water","atk":175,"lim":false,"skill":"断弦","desc":"对全场造成 220% 水冰伤害，并给命中的敌人挂共鸣——其下一次受到的伤害 +80%（只生效一次）"},{"id":"baihe","name":"白鹤","star":5,"el":"water","atk":170,"lim":false,"skill":"长唳","desc":"清除全场敌人的护盾与增益、驱散我方减益，随后 8 秒内全队闪避 +35%，闪避掉的城墙伤害转化为 1 心治疗（每场最多 3 次）"},{"id":"zuchongzhi","name":"祖冲之","star":4,"el":"nature","atk":150,"lim":false,"skill":"割圆","desc":"全场敌人被割圆 5 秒，其间每次受到自然伤害额外再受 40% 真实伤害"},{"id":"shuangsheng","name":"双声","star":4,"el":"lightning","atk":145,"lim":false,"skill":"回声","desc":"对随机 2 名敌人各造成 180% 雷电伤害，若两名目标相邻则追加 120% 范围伤害"},{"id":"jiepai","name":"节拍","star":4,"el":"lightning","atk":135,"lim":false,"skill":"踩点","desc":"4 秒内每 0.5 秒对随机敌人造成 70% 雷电伤害，期间每答对 1 题额外多打 1 拍"},{"id":"layi","name":"蜡翼","star":4,"el":"heaven","atk":150,"lim":false,"skill":"近日","desc":"8 秒内自身攻击 +120%，结束时坠落对全场造成 350% 天穹伤害并清空蜡翼"},{"id":"tiexiu","name":"铁锈少女","star":4,"el":"mech","atk":150,"lim":false,"skill":"锈雨","desc":"范围内敌人受 200% 机械伤害，护甲 -30% 持续 8 秒"},{"id":"caomengshi","name":"操梦师","star":4,"el":"dream","atk":145,"lim":false,"skill":"造梦","desc":"随机 2 名敌人陷入梦境 3 秒（无法行动也不受伤害），醒来时受到 250% 梦魇伤害"},{"id":"icarus","name":"伊卡洛斯","star":4,"el":"heaven","atk":145,"lim":false,"skill":"光爆","desc":"消耗全部光，每层对随机敌人造成 40% 天穹伤害；层数 ≥8 时额外为城墙补 1 层屏障"},{"id":"pascal","name":"帕斯卡","star":4,"el":"dream","atk":150,"lim":false,"skill":"压强","desc":"对最密集的区域施加压力，范围内敌人受 180% 梦魇伤害并被压向中心"},{"id":"turing","name":"图灵","star":4,"el":"mech","atk":145,"lim":false,"skill":"停机问题","desc":"让一个敌人逻辑死锁 2 秒（无法行动也无法被选中），并对其造成 300% 伤害"},{"id":"tuoyinjia","name":"拓印家","star":4,"el":"water","atk":140,"lim":false,"skill":"覆印","desc":"把拓片覆印给全场敌人——攻高者削攻、速高者削速、血厚者削血，缓慢 8 秒"},{"id":"yaolishi","name":"药理师","star":4,"el":"nature","atk":140,"lim":false,"skill":"猛药","desc":"全队攻击 +40% 持续 10 秒，期间自身每秒 -1% 生命（是药三分毒）"},{"id":"galileo","name":"伽利略","star":4,"el":"mech","atk":150,"lim":false,"skill":"落体","desc":"对最远的 3 名敌人造成 220% 机械伤害，距离越远伤害越高（每远 10% 距离 +8%）"},{"id":"zhushike","name":"逐时者","star":4,"el":"mech","atk":135,"lim":false,"skill":"抢时","desc":"全队当前技能冷却 -20%，并获得 3 秒时间加速（冷却速度 +100%）"},{"id":"mo","name":"默","star":4,"el":"dream","atk":135,"lim":false,"skill":"噤声","desc":"全场敌人沉默 4 秒，并造成 160% 梦魇伤害"},{"id":"muheng","name":"木蘅","star":4,"el":"nature","atk":130,"lim":false,"skill":"成材","desc":"立即获得 3 层木纹，并为城墙回复 2 心"},{"id":"bopu","name":"波普","star":3,"el":"water","atk":95,"lim":false,"skill":"泡泡罩","desc":"罩住 2 名敌人 2 秒（无法行动，可被击破），击破时对周围造成 100% 水冰伤害"},{"id":"jianyingren","name":"剪影人","star":3,"el":"dream","atk":90,"lim":false,"skill":"召影","desc":"召唤 3 个影子持续 6 秒（不吃增益、不会被攻击）"},{"id":"kezishi","name":"刻字师","star":3,"el":"nature","atk":90,"lim":false,"skill":"刻铭","desc":"刻下「守」字，城墙获得 2 层屏障"},{"id":"moyaoshi","name":"魔药师","star":3,"el":"dream","atk":95,"lim":false,"skill":"毒瓶","desc":"投掷药瓶，范围内 150% 梦魇伤害并中毒 4 秒（每秒 20%）"},{"id":"penjingshi","name":"盆景师","star":3,"el":"nature","atk":90,"lim":false,"skill":"种树","desc":"种下大树阻挡 3 秒，并对周围造成 120% 自然伤害"},{"id":"tingzhuzhe","name":"停驻者","star":3,"el":"lightning","atk":85,"lim":false,"skill":"红绿灯","desc":"红灯让全场敌人停驻 2 秒，绿灯让全队技能冷却 -15%（每次施放随机）"},{"id":"xiaocaifeng","name":"小裁缝","star":3,"el":"lightning","atk":85,"lim":false,"skill":"拆甲","desc":"裁掉目标的护甲衣，护甲 -25% 持续 6 秒"},{"id":"xiubujiang","name":"修补匠","star":3,"el":"mech","atk":85,"lim":false,"skill":"急修","desc":"立即治愈全队 25% 生命，并强化 1 名队友（每场 2 次）"},{"id":"huoqishi","name":"火漆师","star":3,"el":"fire","atk":90,"lim":false,"skill":"盖章","desc":"给一个敌人盖章，封印 2 秒，受到的伤害 +25%"},{"id":"zhongbiaojiang","name":"钟表匠","star":3,"el":"mech","atk":85,"lim":false,"skill":"上弦","desc":"全队技能冷却速度 +8%，持续 5 秒"},{"id":"lingpaoyuan","name":"领跑员","star":3,"el":"lightning","atk":90,"lim":false,"skill":"冲刺","desc":"冲刺 8 秒，英雄攻击间隔 -20%"},{"id":"zhushenjiang","name":"铸神匠","star":3,"el":"fire","atk":95,"lim":false,"skill":"熔炉爆发","desc":"熔炉爆发，对范围内敌人造成 180% 火炎伤害，并治愈一名队友至满血"},{"id":"dengyuzhe","name":"灯语者","star":3,"el":"water","atk":90,"lim":false,"skill":"掌灯","desc":"点亮全部灯，每盏造成 100% 水冰伤害，被照到的敌人暴露 4 秒（受到伤害 +15%）"},{"id":"biluzhe","name":"笔录者","star":3,"el":"nature","atk":85,"lim":false,"skill":"翻页","desc":"翻页——立即换 1 道题，并排除 1 个错误选项（每场 3 次）"},{"id":"medusa","name":"美杜莎","star":4,"el":"nature","atk":165,"lim":false,"skill":"石化凝视","desc":"石化至多 3 名敌人 3 秒（石像被打碎时爆裂，范围造成 180% 自然伤害）"},{"id":"libai","name":"李白","star":5,"el":"fire","atk":250,"lim":true,"skill":"将进酒","desc":"对全场敌人造成 220% + 每层酒意 30% 的火炎伤害（放完清空酒意），并定身 2.5 秒、挂 25% 易伤 8 秒；酒意达到 6 层时倍率 ×1.4；随后 6 秒英雄攻击间隔 -25%、威力 +25%"},{"id":"huayin","name":"偶像少女","star":4,"el":"lightning","atk":155,"lim":false,"skill":"全场应援","desc":"开唱 8 秒，每秒对随机 2 名敌人造成 110% 雷电伤害，开唱瞬间给全场挂 12% 易伤 6 秒；期间全队威力 +22%、攻击间隔 -15%，每次答对延长领域 1 秒（最多 +5 秒）"},{"id":"starknight","name":"星骑士","star":3,"el":"heaven","atk":90,"lim":false,"skill":"星辉双斩","desc":"星辉双斩——对最前排敌人造成相当于攻击力 140% 的天穹伤害并定身 1.5 秒，城墙获得 1 层屏障"},{"id":"magicalgirl","name":"魔法少女","star":3,"el":"heaven","atk":90,"lim":false,"skill":"星辉祝福","desc":"星辉祝福——对全场敌人造成相当于攻击力 120% 的天穹伤害，祝福全队 5 秒内全队威力 +12%、攻击间隔 -10%"},{"id":"satan","name":"撒旦","star":4,"el":"dream","atk":155,"lim":false,"skill":"魔王黑焰","desc":"魔王黑焰——对全场敌人造成相当于攻击力 180% 的梦魇伤害，挂 25% 易伤（8 秒），黑焰灼烧 3 秒"},{"id":"qinglong","name":"青龙","star":4,"el":"water","atk":150,"lim":false,"skill":"青龙风域","desc":"青龙风域——召唤风域持续 5 秒，每秒对随机敌人造成相当于攻击力 80% 的水冰伤害，并使其减速 25%"},{"id":"cybergirl","name":"赛博少女","star":3,"el":"lightning","atk":90,"lim":false,"skill":"赛博脉冲","desc":"赛博脉冲——发射 3 枚数据弹随机打击敌人，每枚造成相当于攻击力 120% 的雷电伤害，并使其受伤 +12%（5 秒）"},{"id":"haiwang","name":"海望","star":3,"el":"water","atk":85,"lim":false,"skill":"海之祝福","desc":"海之祝福——全队攻击 +10% 并修复 8% 生命，持续 6 秒"},{"id":"chixiao","name":"赤霄","star":4,"el":"fire","atk":150,"lim":false,"skill":"焰刃重斩","desc":"焰刃重斩——突进斩向前排敌人，造成相当于攻击力 200% 的火炎伤害，破甲使其受伤 +25%（6 秒），并定身 1.2 秒"},{"id":"alice","name":"爱丽丝","star":4,"el":"dream","atk":145,"lim":false,"skill":"时滞领域","desc":"时滞领域——使全场敌人受到相当于攻击力 150% 的梦魇伤害，减速 20%（6 秒）并定身 1 秒"},{"id":"kyogenshi","name":"狂言师","star":3,"el":"dream","atk":85,"lim":false,"skill":"咒言蛊惑","desc":"咒言蛊惑——对全场敌人造成相当于攻击力 110% 的梦魇伤害，并使其受伤 +10%（6 秒）"},{"id":"binder","name":"束缚者","star":3,"el":"fire","atk":85,"lim":false,"skill":"提线束缚","desc":"提线束缚——丝线捆向前排敌人，造成相当于攻击力 130% 的火炎伤害，定身 1.2 秒并减速 20%（5 秒）"},{"id":"ruibao","name":"瑞宝","star":3,"el":"dream","atk":80,"lim":false,"skill":"黑猫守护","desc":"黑猫守护——全队攻击 +8%，并回复 1 点心力，增益持续 6 秒"},{"id":"longjun","name":"圣龙君","star":5,"el":"heaven","atk":200,"lim":false,"skill":"圣光龙冕","desc":"圣光龙冕——金龙圣光笼罩全场，造成相当于攻击力 220% 的天穹伤害，城墙获得 2 层屏障，全队攻击 +25%，增益持续 8 秒"},{"id":"jiutail","name":"樱花九尾","star":4,"el":"fire","atk":150,"lim":false,"skill":"狐魅樱吹雪","desc":"狐魅樱吹雪——折扇散开狐火魅惑最强敌人，定身 3 秒并挂 20% 易伤（8 秒），造成相当于攻击力 120% 的火炎伤害"},{"id":"leiming","name":"雷鸣骑士","star":4,"el":"lightning","atk":155,"lim":false,"skill":"奔雷贯枪","desc":"奔雷贯枪——长枪引雷狙击最强敌人，造成相当于攻击力 180% 的雷电伤害并眩晕 2 秒，雷电溅射周围敌人"},{"id":"canglong","name":"苍龙君","star":5,"el":"lightning","atk":200,"lim":false,"skill":"苍龙观星","desc":"苍龙观星——星轨笼罩全场，造成相当于攻击力 220% 的雷电伤害，全队攻击 +25%，增益持续 8 秒"},{"id":"weixiu","name":"维修学徒","star":3,"el":"mech","atk":85,"lim":false,"skill":"巧手检修","desc":"巧手检修——立即治愈全队 20% 生命"},{"id":"cuifeng","name":"翠风游侠","star":3,"el":"nature","atk":90,"lim":false,"skill":"翠风穿林","desc":"翠风穿林——对前 3 名敌人造成相当于攻击力 130% 的自然伤害"},{"id":"zhiyu","name":"治愈师","star":3,"el":"heaven","atk":80,"lim":false,"skill":"圣光愈疗","desc":"圣光愈疗——全队攻击 +10%，回复 1 点心力，增益持续 6 秒"}];

const EL_CN = {fire:"火",water:"水",mech:"机械",lightning:"雷",nature:"自然",heaven:"天穹",dream:"梦魇"};
const MAX_BOARD = 7;
const HERO_HP = 30;

let G = null;
let uidSeq = 0;

/* ---------- 数值派生 ---------- */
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
  for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}

function makeCard(h){
  const d = derive(h);
  return { uid: ++uidSeq, hid:h.id, name:h.name, el:h.el, skill:h.skill, desc:h.desc,
           side:null, cost:d.cost, atk:d.atk, hp:d.hp, maxHp:d.maxHp, canAttack:false };
}

/* ---------- 开局 ---------- */
function mkPlayer(side){
  return { side, name: side===0 ? "你" : "对手", hp:HERO_HP, mana:0, maxMana:0,
           deck: shuffle(HEROES.map(h=>({...h}))), hand:[], board:[] };
}

function newGame(){
  G = { p:[mkPlayer(0), mkPlayer(1)], turn:0, turnCount:0, over:false, selected:null };
  for(let i=0;i<3;i++){ drawCard(0); drawCard(1); }
  startTurn(0);
  render();
}

function drawCard(side){
  const p = G.p[side];
  if(p.deck.length === 0){
    p.hp -= 1; // 牌库抽空疲劳
    toast("牌库抽空，疲劳 -1");
    checkWin();
    return;
  }
  const h = p.deck.pop();
  p.hand.push(makeCard(h));
}

function startTurn(side){
  const p = G.p[side];
  p.maxMana = Math.min(G.turnCount + 1, 10);
  p.mana = p.maxMana;
  p.board.forEach(m=>m.canAttack = true);
  drawCard(side);
}

/* ---------- 出牌 ---------- */
function playCard(side, idx){
  const p = G.p[side];
  const c = p.hand[idx];
  if(!c || c.cost > p.mana || p.board.length >= MAX_BOARD) return false;
  p.mana -= c.cost;
  p.hand.splice(idx,1);
  c.side = side;
  c.canAttack = false;
  p.board.push(c);
  return true;
}

/* ---------- 攻击 ---------- */
function attackMinion(att, targetSide, targetMinion){
  if(!att.canAttack) return;
  att.canAttack = false;
  if(targetMinion){
    targetMinion.hp -= att.atk;
    att.hp -= targetMinion.atk;
  }else{
    G.p[targetSide].hp -= att.atk;
  }
  cleanup(att.side);
  cleanup(targetSide);
  checkWin();
}

function cleanup(side){
  const p = G.p[side];
  if(!p) return;
  p.board = p.board.filter(m=>m.hp > 0);
}

function checkWin(){
  if(G.over) return;
  const me = G.p[0].hp, ai = G.p[1].hp;
  if(me <= 0 || ai <= 0){
    G.over = true;
    const win = ai <= 0 && me > 0;
    setTimeout(()=>showEnd(win), 350);
  }
}

/* ---------- 回合 ---------- */
function endTurn(){
  if(G.over) return;
  G.turn = 1 - G.turn;
  if(G.turn === 0) G.turnCount++;
  G.selected = null;
  startTurn(G.turn);
  render();
  if(G.turn === 1) setTimeout(aiTurn, 600);
}

function aiTurn(){
  if(G.over) return;
  const ai = G.p[1];
  // 出牌：费用够就下，优先高费
  let guard = 20;
  while(guard-- > 0){
    const idx = ai.hand.findIndex(c=>c.cost <= ai.mana && ai.board.length < MAX_BOARD);
    if(idx < 0) break;
    playCard(1, idx);
  }
  // 攻击：可攻击随从全部打脸
  ai.board.slice().forEach(m=>{ if(m.canAttack && !G.over) attackMinion(m, 0, null); });
  render();
  if(!G.over) setTimeout(endTurn, 500);
}

/* ---------- 交互 ---------- */
function onHandClick(side, idx){
  if(G.over || G.turn !== side) return;
  const p = G.p[side];
  const c = p.hand[idx];
  if(!c) return;
  if(c.cost > p.mana){ toast("费用不足"); return; }
  if(playCard(side, idx)){ G.selected = null; render(); }
}

function onMinionClick(side, uid){
  if(G.over) return;
  const p = G.p[side];
  const m = p.board.find(x=>x.uid === uid);
  if(!m) return;
  if(side === G.turn){
    // 我方随从：选中准备攻击
    if(m.canAttack){ G.selected = (G.selected && G.selected.uid===uid) ? null : m; render(); }
    return;
  }
  // 敌方随从：作为被攻击目标
  if(G.selected && G.selected.side === 1 - side){
    attackMinion(G.selected, side, m);
    G.selected = null;
    render();
  }
}

function onEnemyHeroClick(){
  if(G.over || !G.selected) return;
  const attSide = G.selected.side;
  attackMinion(G.selected, 1 - attSide, null);
  G.selected = null;
  render();
}

/* ---------- 渲染 ---------- */
function elTag(el){ return EL_CN[el] || el; }

function cardHtml(c, side){
  const mine = side === G.turn;
  const ready = c.canAttack ? " ready" : "";
  const sel = G.selected && G.selected.uid === c.uid ? " selected" : "";
  const target = (G.selected && side !== G.turn) ? " targetable" : "";
  return `<div class="minion${ready}${sel}${target}" data-side="${side}" data-uid="${c.uid}">
    <div class="art el-${c.el}">${c.name.charAt(0)}</div>
    <div class="cost">${c.cost}</div>
    <div class="m-body">
      <div class="m-name">${c.name}</div>
      <div class="m-skill">${c.skill||""} · ${elTag(c.el)}</div>
    </div>
    <div class="atk">${c.atk}</div><div class="hp">${Math.max(0,c.hp)}</div>
  </div>`;
}

function render(){
  const me = G.p[0], ai = G.p[1];
  $("enemyHp").textContent = "❤ " + Math.max(0,ai.hp);
  $("myHp").textContent = "❤ " + Math.max(0,me.hp);
  $("enemyMana").textContent = `◆ ${ai.mana}/${ai.maxMana}`;
  $("myMana").textContent = `◆ ${me.mana}/${me.maxMana}`;
  $("enemyBoard").innerHTML = ai.board.map(m=>cardHtml(m,1)).join("") || `<div class="m-skill" style="color:var(--ink2)">场上暂无随从</div>`;
  $("mineBoard").innerHTML = me.board.map(m=>cardHtml(m,0)).join("") || `<div class="m-skill" style="color:var(--ink2)">场上暂无随从</div>`;
  $("myHand").innerHTML = me.hand.map((c,i)=>cardHtml(c,0)).join("") || `<div class="m-skill" style="color:var(--ink2)">手牌已空</div>`;
  $("turnTip").textContent = G.over ? "对局结束" : (G.turn===0 ? "你的回合" : "对手回合");
  $("btnEnd").disabled = G.over || G.turn !== 0;
  bindCards();
}

/* ---------- 事件绑定 ---------- */
function bindCards(){
  document.querySelectorAll(".board .minion").forEach(el=>{
    el.onclick = ()=>onMinionClick(+el.dataset.side, +el.dataset.uid);
  });
  document.querySelectorAll("#myHand .minion").forEach(el=>{
    el.onclick = ()=>{
      const idx = [...$("myHand").children].indexOf(el);
      onHandClick(0, idx);
    };
  });
  const enemyBar = $("enemyBar");
  enemyBar.onclick = onEnemyHeroClick;
  enemyBar.style.cursor = G.selected ? "crosshair" : "default";
}

function showEnd(win){
  $("modalBody").innerHTML = `<h2>${win ? "胜利！" : "失败…"}</h2>
    <p>${win ? "你摧毁了对手的基地。" : "你的基地被攻破了。"}</p>
    <button class="btn" id="againBtn">再来一局</button>`;
  $("modalMask").classList.add("show");
  $("againBtn").onclick = ()=>{ $("modalMask").classList.remove("show"); newGame(); };
}

let toastTimer = null;
function toast(msg){
  const t = $("toast");
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>t.classList.remove("show"), 1200);
}

function $(id){ return document.getElementById(id); }

/* ---------- 启动 ---------- */
document.addEventListener("DOMContentLoaded", ()=>{
  $("btnRestart").onclick = ()=>{ if(!G.over){ if(!confirm("放弃当前对局，重新开始？")) return; } newGame(); };
  $("btnEnd").onclick = endTurn;
  document.querySelector(".back").onclick = ()=>{ location.href = "../"; };
  newGame();
});
})();
