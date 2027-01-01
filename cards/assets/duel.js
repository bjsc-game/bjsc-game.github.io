/* 百卡乱斗 v32 · 对战（三英雄 / 元素骰 / 元素附着与反应）
   独立于 app.js 的对局层：外壳（首页、卡包、商城、图鉴、组卡）仍走 meta.js，
   这里只接管 __BC.startBattle，隐藏旧的炉石式战场，换成七圣召唤式对战。 */
(function(){
  'use strict';
  const B = window.__BC;
  if(!B || !B.HEROES){ return; }
  const SFX = B.SFX || null;
  const EL = B.EL_CN;                                  // fire 火焰 / water 冰霜 / mech 机械 / lightning 雷电 / nature 自然 / heaven 神圣 / dream 暗影
  const ELS = ['fire','water','mech','lightning','nature','heaven','dream'];
  const FRAME = B.FRAME_EL || {};
  const ART = '../bjsc/art/';
  const ATTACH = { fire:1, water:1, lightning:1, nature:1 };  // 四元素可附着；机械不附着也不反应；神圣与暗影不附着
  const EL_DOT = { fire:'#e2603f', water:'#3f8fd2', mech:'#8a8f98', lightning:'#a06ad6', nature:'#43a06a', heaven:'#d8a63c', dream:'#7b5c8e' };
  const SK = window.BC_SKILLS || {};                 // 每张英雄卡自己的技能（由 skills.js 生成）
  const ICO = window.BCI || function(){ return ''; }; // v78 图标库（meta.js 提供）
  const ROLL_N = 3, QUIZ_MAX = 3;	// 每回合基础骰 3 枚；答题最多再拿 3 枚万能骰

  /* 对局音效：开源 CC0 音效文件（assets/snd/*.ogg）。文件缺失时回退 app.js 的合成音，保证不出错 */
  const DSFX = (function(){
    const KNOWN = ['roll','draw','play','swing','hit','boom','skill','heal','chime','pop','sparkle','pick','turn','warn','death','win','lose'];
    const VOL = { roll:.5, draw:.45, play:.5, swing:.6, hit:.62, boom:.6, skill:.55, heal:.5, chime:.5,
                  pop:.45, sparkle:.5, pick:.4, turn:.5, warn:.5, death:.55, win:.5, lose:.45 };
    const pools = {}, idx = {};
    let on = true;
    try{ if(localStorage.getItem('bc_snd_duel') === '0') on = false; }catch(e){}
    function make(k){
      const arr = [];
      for(let i = 0; i < 2; i++){
        const a = new Audio('assets/snd/' + k + '.ogg');
        a.preload = 'auto'; a.volume = VOL[k] || .55;
        arr.push(a);
      }
      pools[k] = arr; idx[k] = 0; return arr;
    }
    function play(k){
      if(!on || !k || KNOWN.indexOf(k) < 0) return false;
      try{
        const arr = pools[k] || make(k);
        idx[k] = (idx[k] + 1) % arr.length;
        const a = arr[idx[k]];
        try{ a.currentTime = 0; }catch(e){}
        const r = a.play();
        if(r && r.catch) r.catch(function(){});
        return true;
      }catch(e){ return false; }
    }
    function warm(){ KNOWN.forEach(function(k){ try{ (pools[k] || make(k)).forEach(function(a){ a.load(); }); }catch(e){} }); }
    function toggle(){
      on = !on;
      try{ localStorage.setItem('bc_snd_duel', on ? '1' : '0'); }catch(e){}
      return on;
    }
    return { play: play, warm: warm, toggle: toggle, isOn: function(){ return on; } };
  })();
  function snd(k){ try{ if(DSFX.play(k)) return; }catch(e){} try{ if(SFX) SFX.play(k); }catch(e){} }

  /* ---------------- 元素反应 ---------------- */
  // 只有四条「可附着元素」之间两两反应（6 条），加神圣⇄暗影一条；机械不参与任何反应
  const REACT = [
    { id:'汽化', a:'fire',      b:'water',     dmg:2, tag:'dmgdown',      tip:'伤害 +2，目标下回合受到的伤害 −1' },
    { id:'爆燃', a:'fire',      b:'lightning', dmg:2, tag:'switch',       tip:'伤害 +2，强制对方换人' },
    { id:'燎原', a:'fire',      b:'nature',    dmg:1, tag:'burn',         tip:'伤害 +1，附上燃烧烈焰' },
    { id:'降阻', a:'water',     b:'lightning', dmg:1, tag:'back1',        tip:'伤害 +1，对方后台各 1 点穿透' },
    { id:'明蚀', a:'heaven',    b:'dream',     dmg:2, tag:'ignore',       tip:'伤害 +2，无视护盾' }
  ];
  const RMAP = {};
  REACT.forEach(function(r){ r.ignore = (r.tag === 'ignore'); RMAP[[r.a, r.b].sort().join('|')] = r; });

  // 元素克制：单向环 火焰→自然→冰霜→雷电→机械→火焰，神圣与暗影互克
  const COUNTER = { fire:'nature', nature:'water', water:'lightning', lightning:'mech', mech:'fire', heaven:'dream', dream:'heaven' };
  const COUNTER_DMG = 2, COUNTERED_DMG = -1;

  function reactOf(el, attached){
    if(!attached || !el || el === 'mech' || attached === 'mech') return null;
    return RMAP[[el, attached].sort().join('|')] || null;
  }

  /* ---------------- 行动牌 ---------------- */
  function heal(side, idx, n){
    const c = S.sides[side].chars[idx];
    if(!c || c.down) return 0;
    const before = c.hp;
    c.hp = Math.min(c.maxHp, c.hp + n);
    const gain = c.hp - before;
    if(gain > 0) num(side, idx, '+' + gain, 'heal');
    return gain;
  }
  function shieldUp(side, idx, n){
    const c = S.sides[side].chars[idx];
    if(!c || c.down) return;
    c.shield = Math.min(2, c.shield + n);
    renderChars();
  }
  function drawN(side, n){
    const s = S.sides[side];
    for(let i = 0; i < n; i++){
      if(!s.deck.length){ log(side === 0 ? '牌库已空，抽不到牌了' : '对手牌库已空'); break; }
      if(s.hand.length >= 10){ log('手牌已满，' + s.deck[0].name + ' 被弃掉'); s.deck.shift(); continue; }
      s.hand.push(s.deck.shift());
      if(side === 0) snd('draw');
    }
    renderAll();
  }
  function active(side){ return S.sides[side].chars[S.sides[side].active]; }
  function firstAlive(side, except){
    const cs = S.sides[side].chars;
    for(let i = 0; i < cs.length; i++){ if(!cs[i].down && i !== except) return i; }
    return -1;
  }
  function hasSupport(side, id){ return S.sides[side].support.some(function(x){ return x.id === id; }); }
  function damageBuff(side){ let b = 0; if(hasSupport(side, 's10')) b += 1; return b; }
  function guardOf(side){ return hasSupport(side, 's11') ? 1 : 0; }

  /* 效果统一入口：op 由卡牌描述 */
  const EVENTS = [
    { id:'e1', name:'元素共鸣', cost:0, type:'event', desc:'把 1 枚骰子转成出战角色的元素',
      run:function(side){ const c = active(side); const s = S.sides[side];
        const cand = s.dice.findIndex(function(d){ return d.el !== c.el; });
        if(cand < 0) return toast('骰子已经全是' + EL[c.el]);
        s.dice[cand].el = c.el; snd('sparkle'); log('元素共鸣：转出 1 枚' + EL[c.el] + '骰'); } },
    { id:'e2', name:'换手', cost:1, type:'event', desc:'抽 2 张牌', run:function(side){ drawN(side, 2); } },
    { id:'e3', name:'补给', cost:1, type:'event', desc:'出战角色回复 2 点生命',
      run:function(side){ const s = S.sides[side]; heal(side, s.active, 2); snd('heal'); } },
    { id:'e4', name:'强攻', cost:2, type:'event', desc:'本回合出战角色伤害 +2',
      run:function(side){ active(side).buff = (active(side).buff || 0) + 2; snd('skill'); } },
    { id:'e5', name:'护幕', cost:1, type:'event', desc:'出战角色获得 2 点护盾（上限 2）',
      run:function(side){ shieldUp(side, S.sides[side].active, 2); snd('chime'); } },
    { id:'e6', name:'撤退', cost:0, type:'event', desc:'不花骰子切一次出战角色',
      run:function(side){ const i = firstAlive(side, S.sides[side].active);
        if(i < 0) return toast('没有能换上的角色');
        S.sides[side].active = i; snd('pop'); log((side ? '对手' : '你') + '换上了' + S.sides[side].chars[i].name); renderAll(); } },
    { id:'e7', name:'追击', cost:2, type:'event', desc:'对对方出战角色造成 2 点无属性伤害',
      run:function(side){ hit(side, 1 - side, S.sides[1 - side].active, 2, null, { plain:true }); } },
    { id:'e8', name:'星火', cost:1, type:'event', desc:'获得 2 枚万能骰',
      run:function(side){ S.sides[side].dice.push({ el:'omni' }, { el:'omni' }); snd('sparkle'); } },
    { id:'e9', name:'霜语', cost:2, type:'event', desc:'冻结对方出战角色 1 回合',
      run:function(side){ const t = active(1 - side); if(!t || t.down) return; t.frozen = true; snd('boom');
        log('霜语：' + t.name + ' 被冻结'); renderAll(); } },
    { id:'e10', name:'圣祈', cost:1, type:'event', desc:'出战角色回复 3 点生命',
      run:function(side){ heal(side, S.sides[side].active, 3); snd('heal'); } },
    { id:'e11', name:'雷引', cost:2, type:'event', desc:'对方后台两名角色各受 1 点穿透伤害',
      run:function(side){ const s = S.sides[1 - side];
        s.chars.forEach(function(c, i){ if(i !== s.active && !c.down) hit(side, 1 - side, i, 1, 'lightning', { pierce:true }); }); } },
    { id:'e12', name:'换牌', cost:0, type:'event', desc:'弃 1 张手牌再抽 1 张',
      run:function(side){ const s = S.sides[side]; if(s.hand.length > 1){ s.hand.shift(); drawN(side, 1); } } },
    { id:'e13', name:'强袭', cost:3, type:'event', desc:'对对方出战角色造成 4 点火焰伤害',
      run:function(side){ hit(side, 1 - side, S.sides[1 - side].active, 4, 'fire'); } },
    { id:'e14', name:'静默', cost:2, type:'event', desc:'对方下回合少 1 枚骰子',
      run:function(side){ S.sides[1 - side].less = (S.sides[1 - side].less || 0) + 1; log('静默：对方下回合少 1 枚骰'); snd('warn'); } },
    { id:'e15', name:'蓄势', cost:1, type:'event', desc:'出战角色充能 +1',
      run:function(side){ const c = active(side); c.charge = Math.min(c.max, c.charge + 1); snd('chime'); renderChars(); } },
    { id:'e16', name:'共鸣阵', cost:2, type:'event', desc:'本回合我方伤害 +1',
      run:function(side){ S.sides[side].aura = (S.sides[side].aura || 0) + 1; snd('skill'); } },
    { id:'e17', name:'补给包', cost:2, type:'event', desc:'抽 2 张并回复 1 点生命',
      run:function(side){ drawN(side, 2); heal(side, S.sides[side].active, 1); snd('heal'); } },
    { id:'e18', name:'逆转', cost:3, type:'event', desc:'出战角色回复 4 点生命并抽 1 张',
      run:function(side){ heal(side, S.sides[side].active, 4); drawN(side, 1); snd('heal'); } }
  ];

  const SUPPS = [
    { id:'s1', name:'星象台', cost:1, type:'support', desc:'回合结束抽 1 张' },
    { id:'s2', name:'熔炉',   cost:1, type:'support', desc:'回合开始多拿 1 枚火焰骰', dice:'fire' },
    { id:'s3', name:'冰窖',   cost:1, type:'support', desc:'回合开始多拿 1 枚冰霜骰', dice:'water' },
    { id:'s4', name:'雷池',   cost:2, type:'support', desc:'回合开始多拿 1 枚雷电骰', dice:'lightning' },
    { id:'s5', name:'苗圃',   cost:1, type:'support', desc:'回合结束出战角色回复 1 点' },
    { id:'s6', name:'机巧坊', cost:1, type:'support', desc:'回合开始多拿 1 枚机械骰', dice:'mech' },
    { id:'s7', name:'圣坛',   cost:2, type:'support', desc:'回合开始出战角色 +1 护盾（上限 2）' },
    { id:'s8', name:'暗影井', cost:2, type:'support', desc:'回合开始多拿 1 枚暗影骰', dice:'dream' },
    { id:'s9', name:'图书馆', cost:2, type:'support', desc:'回合开始多拿 1 枚万能骰', dice:'omni' },
    { id:'s10', name:'战鼓',  cost:3, type:'support', desc:'我方造成的伤害 +1' },
    { id:'s11', name:'哨塔',  cost:2, type:'support', desc:'我方受到的伤害 -1' },
    { id:'s12', name:'秘典',  cost:3, type:'support', desc:'回合开始时抽 1 张牌' }
  ];
  const DECK_CARDS = EVENTS.concat(SUPPS).map(function(c){ return Object.assign({}, c); });

  /* ---------------- 对战状态 ---------------- */
  let S = null;
  let peekHand = -1;                                  // 手牌先看说明再打出：记录正在看的是第几张
  let HOST = null;

  function mkChar(h, side){
    const star = h.star | 0;
    return {
      hero: h, name: h.name, el: h.el, art: (h.art || (B.ART_NUM && B.ART_NUM[h.id]) || 0), star: star,
      maxHp: star >= 5 ? 18 : 16, hp: star >= 5 ? 18 : 16,
      max: star >= 5 ? 3 : 2, charge: 0,
      shield: 0, attached: null, frozen: false, burn: false, buff: 0, dmgDown: 0, down: false,
      sk: SK[h.id] || null, vuln: 0, vulnN: 0
    };
  }

  function mkSide(side, heroes){
    const deck = DECK_CARDS.map(function(c){ return Object.assign({}, c); });
    shuffle(deck);
    return { side: side, chars: heroes.map(function(h){ return mkChar(h, side); }), active: 0,
             dice: [], hand: [], deck: deck, support: [], less: 0, aura: 0, ended: false };
  }

  function shuffle(a){ for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function pickFoeHeroes(){
    const pool = shuffle(B.HEROES.slice()).filter(function(h){ return h && h.id; });
    const out = [], seen = {};
    for(let i = 0; i < pool.length && out.length < 3; i++){
      if(seen[pool[i].id]) continue;
      seen[pool[i].id] = 1; out.push(pool[i]);
    }
    return out;
  }
  function pickMyHeroes(list, heroId){
    const out = [], seen = {};
    if(list && list.length){
      for(let i = 0; i < list.length && out.length < 3; i++){
        const h = list[i];
        if(!h || !h.id || seen[h.id]) continue;
        seen[h.id] = 1; out.push(h);
      }
    }
    const pool = shuffle(B.HEROES.slice());
    for(let i = 0; i < pool.length && out.length < 3; i++){
      if(seen[pool[i].id]) continue;
      seen[pool[i].id] = 1; out.push(pool[i]);
    }
    // 队长排到第一位（出战的那张）
    if(heroId){
      const k = out.findIndex(function(h){ return h.id === heroId; });
      if(k > 0){ const lead = out.splice(k, 1)[0]; out.unshift(lead); }
    }
    return out;
  }

  /* ---------------- 骰子 ---------------- */
  function rollDice(side){
    snd('roll');
    const s = S.sides[side];
    const n = ROLL_N - (s.less || 0);
    s.less = 0;
    s.dice = [];
    for(let i = 0; i < n; i++) s.dice.push({ el: ELS[Math.floor(Math.random() * ELS.length)] });
    s.support.forEach(function(c){ if(c.dice) s.dice.push({ el: c.dice }); });
    if(s.nextDice){ for(let i = 0; i < s.nextDice; i++) s.dice.push({ el:'omni' }); log('神祠·额外获得 ' + s.nextDice + ' 枚万能骰'); s.nextDice = 0; }
    const a = s.chars[s.active];
    if(a){
      let have = s.dice.filter(function(d){ return d.el === a.el; }).length;
      let guard = 0;
      while(have < 1 && guard++ < 40){
        const i = Math.floor(Math.random() * s.dice.length);
        if(s.dice[i] && s.dice[i].el !== a.el && s.dice[i].el !== 'omni'){ s.dice[i] = { el: a.el }; have++; }
      }
    }
    // AI 不答题：每回合补 2 枚万能骰，抵平玩家答题收益，避免全对时节奏过快
    if(side === 1){ s.dice.push({ el: 'omni' }); s.dice.push({ el: 'omni' }); }
  }
  function countDie(side, el){ return S.sides[side].dice.filter(function(d){ return d.el === el; }).length; }
  function omnies(side){ return countDie(side, 'omni'); }
  function canPay(side, own, n1, nAny){
    const s = S.sides[side];
    let pool = s.dice.slice();
    let need1 = n1, needAny = nAny;
    // 先用同色
    for(let i = pool.length - 1; i >= 0 && need1 > 0; i--){ if(pool[i].el === own){ pool.splice(i, 1); need1--; } }
    for(let i = pool.length - 1; i >= 0 && need1 > 0; i--){ if(pool[i].el === 'omni'){ pool.splice(i, 1); need1--; } }
    if(need1 > 0) return false;
    // 任意：先用杂色，把万能留到最后
    for(let i = pool.length - 1; i >= 0 && needAny > 0; i--){ if(pool[i].el !== 'omni' && pool[i].el !== own){ pool.splice(i, 1); needAny--; } }
    for(let i = pool.length - 1; i >= 0 && needAny > 0; i--){ if(pool[i].el !== own || true){ pool.splice(i, 1); needAny--; } }
    return needAny <= 0;
  }
  function pay(side, own, n1, nAny){
    if(!canPay(side, own, n1, nAny)) return false;
    const s = S.sides[side];
    let need1 = n1, needAny = nAny;
    for(let i = s.dice.length - 1; i >= 0 && need1 > 0; i--){ if(s.dice[i].el === own){ s.dice.splice(i, 1); need1--; } }
    for(let i = s.dice.length - 1; i >= 0 && need1 > 0; i--){ if(s.dice[i].el === 'omni'){ s.dice.splice(i, 1); need1--; } }
    for(let i = s.dice.length - 1; i >= 0 && needAny > 0; i--){ if(s.dice[i].el !== 'omni' && s.dice[i].el !== own){ s.dice.splice(i, 1); needAny--; } }
    for(let i = s.dice.length - 1; i >= 0 && needAny > 0; i--){ s.dice.splice(i, 1); needAny--; }
    return true;
  }
  function payAny(side, n){
    const s = S.sides[side];
    if(s.dice.length < n) return false;
    // 先花杂色，万能留到最后
    for(let i = s.dice.length - 1; i >= 0 && n > 0; i--){ if(s.dice[i].el !== 'omni'){ s.dice.splice(i, 1); n--; } }
    for(let i = s.dice.length - 1; i >= 0 && n > 0; i--){ s.dice.splice(i, 1); n--; }
    return true;
  }

  /* ---------------- 伤害与反应 ---------------- */
  function hit(fromSide, toSide, idx, amount, el, opt){
    opt = opt || {};
    const s = S.sides[toSide], ch = s.chars[idx];
    if(!ch || ch.down) return 0;
    if((ch.banish || ch.halt) && !opt.chain){ log(ch.name + ' 被封印着，打不到'); return 0; }
    let hsBreak = false;
    let dmg = amount;
    if(!opt.pierce && !opt.plain) dmg += damageBuff(fromSide) + (S.sides[fromSide].aura || 0) + (S.sides[fromSide].auraP || 0)
      + (S.sides[fromSide].mark || 0) + (S.sides[toSide].hitUp || 0) + (ch.charm || 0);
    const attacker = active(fromSide);
    if(attacker && !opt.plain) dmg += (attacker.buff || 0);
    let react = null, counter = 0;
    if(el && !opt.pierce && !opt.plain){
      react = reactOf(el, ch.attached);          // 机械参与不了反应，reactOf 内部已挡掉
      if(ch.el){
        if(COUNTER[el] === ch.el) counter = COUNTER_DMG;
        else if(COUNTER[ch.el] === el) counter = COUNTERED_DMG;
      }
    }
    if(react) dmg += react.dmg;
    if(counter) dmg += counter;
    if(ch.vuln > 0 && !opt.plain){ dmg += ch.vuln; ch.vulnN -= 1; if(ch.vulnN <= 0){ ch.vuln = 0; ch.vulnN = 0; } }
    if(ch.res > 0 && !opt.plain){ dmg *= 2; ch.res -= 1; if(ch.res <= 0) ch.res = 0; log('共鸣 · ' + ch.name + ' 受到双倍伤害'); }
    if(ch.hs > 0 && !opt.plain){ dmg = Math.max(1, Math.ceil(dmg / 2)); ch.hs -= 1; if(ch.hs <= 0){ ch.hs = 0; hsBreak = true; } }
    if(!react && el && ch.dmgDown && !opt.plain) dmg -= ch.dmgDown;
    if(dmg < 1) dmg = 1;
    if(!opt.pierce && !(react && react.ignore)){
      const absorbed = Math.min(ch.shield, dmg);
      if(absorbed > 0){ ch.shield -= absorbed; dmg -= absorbed; }
    }
    if(!opt.pierce) dmg = Math.max(0, dmg - guardOf(toSide));
    // 附着 / 解除
    if(el && !opt.plain && ch.el !== 'mech'){
      if(react) ch.attached = null;
      else if(ATTACH[el] && !ch.attached) ch.attached = el;
    }
    ch.hp -= dmg;
    ch.taken = (ch.taken || 0) + dmg;
    if(S.stat){ if(toSide === 1) S.stat.dmg += dmg; else S.stat.taken += dmg; }
    if(ch.petrify && !opt.plain && dmg > 0){ ch.petrify = 0; ch.frozen = false; log(ch.name + ' 的石像被打碎'); }
    num(toSide, idx, '-' + dmg, dmg >= 4 ? 'big' : '');
    if(counter > 0) log('元素克制 · ' + EL[el] + ' 克 ' + EL[ch.el] + '（伤害 +' + COUNTER_DMG + '）');
    else if(counter < 0) log('被克制 · ' + EL[ch.el] + ' 克 ' + EL[el] + '（伤害 ' + COUNTERED_DMG + '）');
    if(react){
      if(S.stat) S.stat.react += 1;
      if(fromSide === 0){ bumpQuest('react'); if(window.__DAILY) window.__DAILY.bump('r', 1); }
      log('元素反应 · ' + react.id + '（' + react.tip + '）');
      bump('反应 ' + react.id);
      snd('boom');
      applyReact(react, fromSide, toSide, idx);
    } else if(counter > 0){
      bump('克制 ' + EL[ch.el]);
      snd('hit');
    } else {
      snd('hit');
    }
    lunge(fromSide);
    shake(toSide, idx);
    if(ch.hp <= 0) kill(toSide, idx);
    if(!ch.down && !opt.chain){
      if(el === 'fire' && ch.ember > 0){
        ch.ember += 1;
        if(ch.ember >= 3){ ch.ember = 0; log('余烬引爆 · ' + ch.name); hit(fromSide, toSide, idx, 3, 'fire', { pierce:true, chain:true }); }
      }
      if(ch.mark > 0){
        ch.mark += 1;
        if(ch.mark >= 3){ ch.mark = 0; log('星痕引爆 · ' + ch.name); hit(fromSide, toSide, idx, 4, 'lightning', { pierce:true, chain:true }); }
      }
      if(S.sides[fromSide].pi > 0){
        ch.rep = (ch.rep || 0) + 1;
        if(ch.rep > 1){
          const ex = Math.min(4, (ch.rep - 1) * S.sides[fromSide].pi);
          if(ex > 0){ log('割圆 · ' + ch.name + ' 连续受击额外 ' + ex + ' 点'); hit(fromSide, toSide, idx, ex, null, { plain:true, pierce:true, chain:true }); }
        }
      }
    }
    if(hsBreak){ log('圣盾碎裂 · 反击 3 点'); hit(toSide, fromSide, S.sides[fromSide].active, 3, null, { plain:true, pierce:true, chain:true }); }

    renderAll();
    checkOver();
    return dmg;
  }

  function applyReact(r, fromSide, toSide, idx){
    const t = S.sides[toSide].chars[idx];
    const me = S.sides[fromSide], mine = me.chars[me.active];
    const tag = r.tag || '';
    if(!tag) return;
    if(tag === 'burn' && t && !t.down){ t.burn = true; return; }
    if(tag === 'switch' && t && !t.down){ forceSwitch(toSide); return; }
    if(tag === 'back1'){
      S.sides[toSide].chars.forEach(function(c, i){ if(i !== idx && !c.down) hit(fromSide, toSide, i, 1, 'lightning', { pierce:true }); });
      return;
    }
    if(tag === 'freeze' && t && !t.down){ t.frozen = true; return; }
    if(tag === 'heal2' && mine) mine.hp = Math.min(mine.maxHp, mine.hp + 2);
    if(tag === 'heal1shield1' && mine){ mine.hp = Math.min(mine.maxHp, mine.hp + 1); shieldUp(fromSide, me.active, 1); }
    if(tag === 'shield1') shieldUp(fromSide, me.active, 1);
    if(tag === 'shield2') shieldUp(fromSide, me.active, 2);
    if(tag === 'breakshield' && t) t.shield = 0;
    if(tag === 'dmgdown' && t && !t.down) t.dmgDown = Math.max(t.dmgDown, 1);
    if(tag === 'charge0' && t && !t.down) t.charge = 0;
  }

  function kill(side, idx){
    const s = S.sides[side], c = s.chars[idx];
    if(!c || c.down) return;
    c.hp = 0; c.down = true; c.shield = 0; c.attached = null; c.frozen = false; c.burn = false;
    snd('death');
    log(c.name + ' 被击倒');
    if(idx === s.active){
      const n = firstAlive(side, idx);
      if(n >= 0){ s.active = n; log((side ? '对手' : '你') + '的' + s.chars[n].name + '上场'); }
      else { /* 全灭 */ }
    }
  }

  function forceSwitch(side){
    const s = S.sides[side], n = firstAlive(side, s.active);
    if(n >= 0 && n !== s.active){ s.active = n; log((side ? '对手' : '你') + '被迫换上' + s.chars[n].name); renderAll(); }
  }

  function checkOver(){
    if(S.over) return;
    [0, 1].forEach(function(side){
      if(S.sides[side].chars.every(function(c){ return c.down; })){
        over(side === 1);
      }
    });
  }
  function reviewHtml(){
    const st = S.stat || { dmg:0, taken:0, react:0, cards:0, skills:0 };
    const asked = st.quizA || 0, right = st.quizR || 0;
    const rate = asked ? Math.round(right / asked * 100) : 0;
    const rows = [
      ['造成伤害', st.dmg + ' 点'],
      ['承受伤害', st.taken + ' 点'],
      ['元素反应', st.react + ' 次'],
      ['打出功能牌', st.cards + ' 张'],
      ['普攻 / 技能', st.skills + ' 次'],
      ['答题正确率', asked ? right + '/' + asked + ' · ' + rate + '%' : '本局没答题']
    ];
    return '<div class="dl-review">' + rows.map(function(r){
      return '<span><i>' + r[0] + '</i><b>' + r[1] + '</b></span>';
    }).join('') + '</div>';
  }

  function over(win){
    if(S.over) return;
    S.over = true;
    snd(win ? 'win' : 'lose');
    // 交给外壳结算金币与胜场
    let reward = 0;
    try{
      const g = document.getElementById('shGold');
      const before = g ? (parseInt(g.textContent, 10) || 0) : 0;
      document.dispatchEvent(new CustomEvent('bc:end', { detail:{ res: win ? 1 : 0 } }));
      const after = g ? (parseInt(g.textContent, 10) || 0) : 0;
      reward = Math.max(0, after - before);
    }catch(e){}
    const m = document.getElementById('dlOver');
    m.className = 'dl-over show';
    m.innerHTML = '<div class="dl-over-card"><b>' + (win ? '胜利' : '落败') + '</b>' +
      '<p>' + (win ? '对面三张角色牌全部被击倒' : '你的三张角色牌都被击倒了') + '</p>' +
      (reward ? '<span class="dl-reward" data-n="' + reward + '">金币 +0</span>' : '') +
      '<span>共 ' + S.round + ' 回合</span>' +
      reviewHtml() +
      '<div class="dl-over-btns"><button id="dlAgain">再来一局</button><button id="dlQuit">回首页</button></div></div>';
    /* v77：金币从 0 滚到实得，滚满时闪一下，别只丢一行静态字 */
    if(reward){
      const rw = m.querySelector('.dl-reward');
      const t0 = performance.now(), dur = 760;
      const tick = function(now){
        const p = Math.min(1, (now - t0) / dur);
        rw.textContent = '金币 +' + Math.round(reward * (1 - Math.pow(1 - p, 3)));
        if(p < 1) requestAnimationFrame(tick);
        else { rw.textContent = '金币 +' + reward; rw.classList.add('pop'); }
      };
      requestAnimationFrame(tick);
    }
    document.getElementById('dlAgain').onclick = function(){ m.className = 'dl-over'; B.startBattle(PLAYER_LIST, false, PLAYER_HERO_ID); };
    document.getElementById('dlQuit').onclick = function(){
      m.className = 'dl-over';
      if(window.__SHELL && window.__SHELL.open) window.__SHELL.open();   // 回百卡首页，不是直接出大厅
      else location.href = '../';
    };
  }

  /* ---------------- 技能 ---------------- */
  /* ---------- v60 专属机制表：5★ 34 张各一个，4★ 人气卡 10 张 ---------- */
  function aliveIdx(side, except){
    const out = [];
    S.sides[side].chars.forEach(function(c, i){ if(!c.down && i !== except) out.push(i); });
    return out;
  }
  function pickOne(a){ return a[Math.floor(Math.random() * a.length)]; }
  const MECH = {
    /* —— 暗影 —— */
    vamp:function(x){
      const n = Math.min(x.kind === 'burst' ? 4 : 3, Math.ceil((x.dealt || 0) / 2));
      if(n > 0){ heal(x.side, x.my, n); log('吸血 · ' + x.ch.name + ' 回复 ' + n + ' 点'); }
    },
    meteor:function(x){
      if(!x.t || x.t.down) return;
      x.t.meteor = 2; x.t.meteorDmg = x.v;
      log('天罚 · ' + x.t.name + ' 头顶悬着流星，2 回合');
    },
    dreamspread:function(x){
      const asleep = x.t && (x.t.frozen || x.t.petrify || x.t.halt);
      if(!asleep){
        if(x.t && !x.t.down){ x.t.frozen = true; log('彻夜 · 目标还不困，直接把它按进梦里（定身 1 回合）'); }
        return;
      }
      S.sides[x.foeSide].chars.forEach(function(c, i){ if(!c.down && i !== x.idx) hit(x.side, x.foeSide, i, x.v, x.ch.el, { pierce:true }); });
      x.t.frozen = true;
      log('彻夜 · 睡意蔓延到后台全体，并再困住 ' + x.t.name + ' 一回合');
    },
    silence:function(x){ S.sides[x.foeSide].silence = 1; log('狂欢 · 对方下回合只能用普通攻击'); },
    devour:function(x){
      if(x.t && x.t.down){
        x.ch.maxHp += 2;
        x.ch.hp = Math.min(x.ch.maxHp, x.ch.hp + 6);
        log('吞噬 · ' + x.ch.name + ' 吞下对手，生命上限 +2 并回复生命');
      }
    },
    /* —— 火焰 —— */
    pull:function(x){
      const foe = S.sides[x.foeSide], n = firstAlive(x.foeSide, x.idx);
      if(n < 0) return;
      foe.active = n; renderAll();
      log('抛物线 · 目标被抛回后排，' + foe.chars[n].name + ' 被顶到前台');
      hit(x.side, x.foeSide, n, x.v, x.ch.el, { pierce:true });
      const nt = foe.chars[n];
      if(nt && !nt.down){ nt.vuln = Math.max(nt.vuln || 0, 1); nt.vulnN = 2; }
    },
    wine:function(x){
      const cap = x.kind === 'burst' ? 8 : 6;
      x.ch.wine = Math.min(cap, (x.ch.wine || 0) + 1);
      log('酒意 · ' + x.ch.wine + ' 层（技能伤害 +' + x.ch.wine + '）');
      if(x.ch.wine >= cap){
        x.ch.wine = 0;
        S.sides[x.foeSide].chars.forEach(function(c){ if(!c.down) hit(x.side, x.foeSide, S.sides[x.foeSide].chars.indexOf(c), x.kind === 'burst' ? 4 : 3, x.ch.el, { pierce:true }); });
        log('将进酒 · 酒意满溢，全场震荡');
      }
    },
    fear:function(x){
      const foe = S.sides[x.foeSide];
      foe.chars.forEach(function(c){ if(!c.down) c.dmgDown = Math.max(c.dmgDown, 1); });
      const n = firstAlive(x.foeSide, x.idx);
      if(n >= 0){ foe.active = n; log('惊惧 · ' + (x.t ? x.t.name : '目标') + ' 退到后排，换上 ' + foe.chars[n].name); }
      renderAll();
    },
    ember:function(x){
      const foe = S.sides[x.foeSide];
      foe.chars.forEach(function(c){ if(!c.down) c.ember = (c.ember || 0) + x.v; });
      log('余烬 · 对方全体 +' + x.v + ' 层余烬');
      foe.chars.forEach(function(c, i){
        if(!c.down && c.ember >= 3){ c.ember = 0; log('余烬引爆 · ' + c.name); hit(x.side, x.foeSide, i, 3, 'fire', { pierce:true, chain:true }); }
      });
    },
    /* —— 神圣 —— */
    banish:function(x){
      if(!x.t || x.t.down) return;
      x.t.banish = 2; x.t.banishRate = x.kind === 'burst' ? 80 : 50; x.t.frozen = true;
      log('深海封印 · ' + x.t.name + ' 被拖入深海 2 回合，不能被攻击也不能行动');
      if(x.idx === S.sides[x.foeSide].active){
        const n = firstAlive(x.foeSide, x.idx);
        if(n >= 0){ S.sides[x.foeSide].active = n; log('对方换上 ' + S.sides[x.foeSide].chars[n].name); }
      }
      renderAll();
    },
    aura:function(x){ S.sides[x.side].auraP = (S.sides[x.side].auraP || 0) + x.v; log('圣光 · 我方之后造成的伤害永久 +' + x.v); },
    massfreeze:function(x){
      S.sides[x.foeSide].chars.forEach(function(c){ if(!c.down) c.frozen = true; });
      if(x.kind === 'burst') shieldUp(x.side, x.my, 1);
      log('支点 · 对方全体下回合不能行动');
    },
    crown:function(x){ x.ch.crown = (x.ch.crown || 0) + x.v; shieldUp(x.side, x.my, x.kind === 'burst' ? 3 : 2); log('龙冕 · 自身技能伤害永久 +' + x.ch.crown); },
    holyshield:function(x){ x.ch.hs = x.v; log('炽天之盾 · 圣盾 ' + x.v + ' 层：受击伤害减半，盾碎反击'); },
    shrine:function(x){
      S.sides[x.side].nextDice = (S.sides[x.side].nextDice || 0) + x.v;
      if(x.kind === 'burst') drawN(x.side, 1);
      log('神祠 · 下回合额外 ' + x.v + ' 枚万能骰');
    },
    liberate:function(x){
      const sh = x.ch.shield || 0;
      x.ch.shield = 0;
      if(sh > 0){ hit(x.side, x.foeSide, x.idx, sh * (x.kind === 'burst' ? 3 : 2), x.ch.el, { pierce:true }); log('圣痕解放 · ' + sh + ' 点护盾全部化作伤害'); }
      else { x.ch.shield = 2; hit(x.side, x.foeSide, x.idx, x.kind === 'burst' ? 6 : 4, x.ch.el, { pierce:true }); log('圣痕解放 · 身上没盾，先凝出 2 点圣痕再爆开'); }
    },
    /* —— 雷电 —— */
    stargaze:function(x){ S.sides[x.side].mark = Math.max(S.sides[x.side].mark || 0, x.v); log('观星 · 本回合我方每次命中额外 +' + x.v); },
    replay:function(x){
      const last = S.lastMech;
      if(!last || !MECH[last.m] || last.m === 'replay'){
        S.sides[x.foeSide].chars.forEach(function(c, i){ if(!c.down && i !== x.idx) hit(x.side, x.foeSide, i, 2, x.ch.el, { pierce:true, chain:true }); });
        log('重演 · 还没有能重放的技能，先把旧影像投到后台');
        return;
      }
      const fx = Math.max(1, Math.round((last.v || 2) * x.v / 100));
      log('重演 · 上次的「' + last.n + '」再度上演');
      S.lastMech = null;
      MECH[last.m]({ side:x.side, foeSide:x.foeSide, idx:x.idx, ch:x.ch, my:x.my,
                     t:S.sides[x.foeSide].chars[x.idx], v:fx, dealt:x.dealt, kind:'skill' });
    },
    echo:function(x){
      if(!x.t || x.t.down) return;
      const cap = x.v >= 30 ? 6 : 4;
      const n = Math.min(cap, Math.floor((x.t.taken || 0) * x.v / 100));
      if(n > 0){ hit(x.side, x.foeSide, x.idx, n, x.ch.el, { pierce:true, chain:true }); log('回响 · 追加 ' + n + ' 点旧日伤害'); }
      else log('回响 · 目标还没挨够打，没有回响');
    },
    sword:function(x){
      x.ch.sword = Math.min(5, (x.ch.sword || 0) + 1);
      log('剑意 · ' + x.ch.sword + ' 层');
      if(x.t && x.t.down){ x.ch.charge = x.ch.max; if(x.kind === 'burst') drawN(x.side, 1); log('居合 · 斩杀，充能回满'); }
    },
    starmark:function(x){
      if(!x.t || x.t.down) return;
      x.t.mark = (x.t.mark || 0) + x.v;
      log('七星 · ' + x.t.name + ' 星痕 ' + x.t.mark + ' 层');
      if(x.t.mark >= 3){ x.t.mark = 0; log('星痕引爆 · ' + x.t.name); hit(x.side, x.foeSide, x.idx, x.kind === 'burst' ? 6 : 4, 'lightning', { pierce:true, chain:true }); }
    },
    /* —— 机械 —— */
    upgrade:function(x){
      S.sides[x.side].chars.forEach(function(c, i){ if(!c.down && i !== x.my) c.up = (c.up || 0) + x.v; });
      S.sides[x.side].chars.forEach(function(c){ if(!c.down) c.shield += (x.kind === 'burst' ? 2 : 1); });
      log('机变 · 后台角色各永久 +' + x.v + ' 技能伤害，全体 +' + (x.kind === 'burst' ? 2 : 1) + ' 护盾');
    },
    /* —— 自然 —— */
    array:function(x){
      S.sides[x.foeSide].chars.forEach(function(c){ c.shield = 0; });
      S.sides[x.foeSide].hitUp = Math.max(S.sides[x.foeSide].hitUp || 0, x.v);
      log('阵法 · 对方护甲清零，本回合每次受击 +' + x.v);
    },
    knockback:function(x){
      const foe = S.sides[x.foeSide], n = firstAlive(x.foeSide, x.idx);
      if(n < 0) return;
      foe.active = n; renderAll();
      hit(x.side, x.foeSide, n, x.v, x.ch.el, { pierce:true });
      const nt = foe.chars[n];
      if(x.kind === 'burst' && nt && !nt.down){ nt.frozen = true; log('狂风 · ' + nt.name + ' 被定住'); }
      log('狂风 · ' + (x.t ? x.t.name : '目标') + ' 被击退，' + nt.name + ' 顶到前台');
    },
    petal:function(x){
      const cand = aliveIdx(x.foeSide, x.idx), picks = [];
      const cnt = x.kind === 'burst' ? 3 : 2;
      for(let k = 0; k < cnt && cand.length; k++) picks.push(cand.splice(Math.floor(Math.random() * cand.length), 1)[0]);
      picks.forEach(function(i){ hit(x.side, x.foeSide, i, 2, x.ch.el, { pierce:true, chain:true }); });
      if(x.t && !x.t.down){
        x.t.petal = (x.t.petal || 0) + 1;
        if(x.t.petal >= 2){ x.t.petal = 0; x.t.frozen = true; log('花瓣 · ' + x.t.name + ' 被花瓣缠住，定身'); }
      }
      log('花瓣 · 随机 ' + picks.length + ' 名角色各受 2 点');
    },
    /* —— 冰霜 —— */
    purge:function(x){
      S.sides[x.foeSide].chars.forEach(function(c){ c.shield = 0; c.attached = null; });
      S.sides[x.side].chars.forEach(function(c){ c.dmgDown = 0; c.vuln = 0; c.vulnN = 0; c.frozen = false; c.petrify = 0; });
      if(x.kind === 'burst') heal(x.side, x.my, 2);
      log('净化 · 清空对方护盾与附着，解除我方全部减益');
    },
    zone:function(x){ S.sides[x.foeSide].zone = { n:2, dmg:x.v, from:x.side }; log('霜域 · 对方后台结霜 2 回合（每回合各 ' + x.v + ' 点）'); },
    resonance:function(x){
      if(!x.t || x.t.down) return;
      x.t.res = (x.t.res || 0) + (x.kind === 'burst' ? 2 : 1);
      log('共鸣 · ' + x.t.name + ' 接下来 ' + x.t.res + ' 次受到的伤害翻倍');
    },
    oracle:function(x){
      const n = x.v > 1 ? 2 : 1;
      S.sides[0].oracle = (S.sides[0].oracle || 0) + n;
      drawN(x.side, n);
      log('玉衡 · 接下来 ' + n + ' 次答题直接算对');
    },
    shatter:function(x){
      if(!x.t || x.t.down) return;
      if(x.t.frozen){ hit(x.side, x.foeSide, x.idx, 3, x.ch.el, { pierce:true, chain:true }); log('霜棺 · 冰棺碎裂，额外 3 点'); }
      else x.t.frozen = true;
    },
    tidal:function(x){
      const foe = S.sides[x.foeSide], n = firstAlive(x.foeSide, x.idx);
      if(n >= 0){ foe.active = n; renderAll(); log('潮涌 · ' + (x.t ? x.t.name : '目标') + ' 被冲回后排'); }
      let lost = 0;
      for(let k = 0; k < x.v && foe.hand.length; k++){ foe.hand.splice(Math.floor(Math.random() * foe.hand.length), 1); lost++; }
      if(lost) log('潮涌 · 冲走了对方 ' + lost + ' 张手牌');
    },
    sacrifice:function(x){
      if(x.ch.hp > 2) hit(x.side, x.side, x.my, 2, null, { plain:true, pierce:true, chain:true });
      const add = x.kind === 'burst' ? 3 : 2;
      S.sides[x.side].auraP = (S.sides[x.side].auraP || 0) + add;
      log('碎心 · 我方本局造成的伤害永久 +' + add);
    },
    vortex:function(x){
      if(!x.t || x.t.down) return;
      x.t.vortex = 2; x.t.vortexDmg = x.v; x.t.vortexFrom = x.side;
      log('海龙卷 · ' + x.t.name + ' 被卷住 2 回合（每回合 ' + x.v + ' 点，换不下来）');
    },
    /* —— 4★ 人气卡 —— */
    hellfire:function(x){ S.sides[x.foeSide].chars.forEach(function(c){ if(!c.down) c.hellfire = (c.hellfire || 0) + x.v; }); log('黑焰 · 对方全体 +' + x.v + ' 层'); },
    charm:function(x){
      if(!x.t || x.t.down) return;
      x.t.charm = Math.max(x.t.charm || 0, x.v);
      x.t.dmgDown = Math.max(x.t.dmgDown, x.v);
      log('狐魅 · ' + x.t.name + ' 被魅惑：我方对它伤害 +' + x.v + '，它下回合伤害 -' + x.v);
    },
    wish:function(x){ drawN(x.side, x.kind === 'burst' ? 3 : 2); heal(x.side, x.my, x.kind === 'burst' ? 4 : 3); log('灯神 · 愿望兑现'); },
    petrify:function(x){ S.sides[x.foeSide].chars.forEach(function(c){ if(!c.down){ c.petrify = 1; c.frozen = true; } }); log('石化 · 对方全体化为石像（受伤即碎）'); },
    pi:function(x){ S.sides[x.side].pi = (S.sides[x.side].pi || 0) + x.v; log('割圆 · 我方对同一目标连续命中伤害递增 ' + x.v); },
    windzone:function(x){ S.sides[x.foeSide].wind = { n:2, dmg:x.v, from:x.side }; log('风域 · 对方后台起风 2 回合'); },
    bless:function(x){
      S.sides[x.side].chars.forEach(function(c){ if(!c.down) c.shield += x.v; });
      heal(x.side, x.my, x.kind === 'burst' ? 3 : 2);
      log('虹彩 · 我方全体 +' + x.v + ' 护盾并回复');
    },
    halt:function(x){
      if(!x.t || x.t.down) return;
      x.t.halt = 2; x.t.frozen = true;
      if(x.kind === 'burst') drawN(x.side, 1);
      log('停机 · ' + x.t.name + ' 死锁 2 回合，不能行动也不能被攻击');
    },
    combo:function(x){
      const a = S.sides[x.side].acts || 0;
      log(a ? ('蓄势 · 本回合已行动 ' + a + ' 次，这一枪伤害 +' + Math.min(4, a)) : '蓄势 · 这一枪是先手，没有蓄势加成');
    },
    lightburst:function(x){
      const n = x.preCharge || 0;
      log(n ? ('光爆 · 借了 ' + n + ' 点充能，伤害额外 +' + (n * 3)) : '光爆 · 没有充能可借，只打出基础伤害');
    },
    thunder:function(x){
      if(x.t && !x.t.down) x.t.frozen = true;
      S.sides[x.foeSide].chars.forEach(function(c, i){ if(!c.down && i !== x.idx) hit(x.side, x.foeSide, i, x.v, 'lightning', { pierce:true, chain:true }); });
      log('贯枪 · 眩晕目标并溅射后台');
    }
  };

  function costOfSkill(kind, ch){
    if(kind === 'atk') return { own:ch.el, n1:1, nAny:2 };
    if(kind === 'skill') return { own:ch.el, n1:3, nAny:0 };
    return { own:ch.el, n1:3, nAny:0 };
  }
  function applySkillFx(side, foeSide, idx, fx, ch){
    const foe = S.sides[foeSide], t = foe.chars[idx], me = S.sides[side];
    (fx || []).forEach(function(it){
      const tag = it[0], v = it[1] | 0;
      if(tag === 'exec'){
        if(t && !t.down && t.hp <= v){ log(ch.name + ' 的技能直接处决了 ' + t.name); kill(foeSide, idx); }
      } else if(tag === 'freeze'){
        if(t && !t.down){ t.frozen = true; log('技能定住 · ' + t.name + ' 下回合不能行动'); }
      } else if(tag === 'aoe'){
        foe.chars.forEach(function(c, i){ if(i !== idx && !c.down) hit(side, foeSide, i, v, ch.el, { pierce:true }); });
      } else if(tag === 'burn'){
        if(t && !t.down){ t.burn = true; }
      } else if(tag === 'vuln'){
        if(t && !t.down){ t.vuln = Math.max(t.vuln || 0, v); t.vulnN = 2; log('技能破防 · ' + t.name + ' 接下来 2 次受到的伤害 +' + v); }
      } else if(tag === 'weaken'){
        if(t && !t.down){ t.dmgDown = Math.max(t.dmgDown, 1); }
      } else if(tag === 'shield'){
        shieldUp(side, me.active, v);
      } else if(tag === 'heal'){
        heal(side, me.active, v);
      } else if(tag === 'draw'){
        drawN(side, v);
      } else if(tag === 'charge'){
        ch.charge = Math.min(ch.max, ch.charge + v);
      } else if(tag === 'dice'){
        for(let i = 0; i < v; i++) me.dice.push({ el:'omni' });
        log('技能顺手多给 ' + v + ' 枚万能骰');
      } else if(tag === 'buff'){
        ch.buff = (ch.buff || 0) + v;
      }
    });
    renderAll();
  }

  function skillDmg(ch, kind, side){
    if(kind === 'atk') return 2;
    const sk = ch.sk;
    if(!sk) return kind === 'skill' ? (ch.star >= 5 ? 4 : 3) : (ch.star >= 5 ? 7 : 6);
    let d = kind === 'skill' ? sk.d : (sk.bd || sk.d + 2);
    d += (ch.up || 0) + (ch.crown || 0);
    const m = sk.m;
    if(m === 'wine') d += Math.min(6, ch.wine || 0);
    else if(m === 'sword') d += Math.min(5, ch.sword || 0);
    else if(m === 'combo' && side != null) d += Math.min(4, S.sides[side].acts || 0);
    else if(m === 'lightburst') d += (ch.charge || 0) * (kind === 'skill' ? 2 : 3);
    return d;
  }

  function canUse(side, idx, kind){
    const s = S.sides[side], ch = s.chars[idx];
    if(!ch || ch.down || S.over) return false;
    if(S.phase !== 'act' || S.turn !== side || side !== 0) return false;
    if(ch.frozen || ch.banish || ch.halt) return false;
    if(s.silence && kind !== 'atk') return false;
    if(kind === 'burst' && ch.charge < ch.max) return false;
    const c = costOfSkill(kind, ch);
    return canPay(side, c.own, c.n1, c.nAny);
  }

  function useSkill(side, kind){
    if(S.over || S.phase !== 'act' || S.turn !== side) return false;
    const s = S.sides[side], ch = s.chars[s.active];
    if(!ch || ch.down) return false;
    if(ch.frozen){ toast('霜缚中，这张角色牌这回合不能行动'); return false; }
    if(kind === 'skill' && ch.charge >= ch.max) kind = 'burst';   // 一个技能键：充能满自动打出强化版
    if(kind === 'burst' && ch.charge < ch.max){ toast('充能不足'); return false; }
    const c = costOfSkill(kind, ch);
    if(!canPay(side, c.own, c.n1, c.nAny)){ toast('骰子不够（需要 ' + c.n1 + ' 枚' + EL[c.own] + (c.nAny ? ' + ' + c.nAny + ' 枚任意' : '') + '）'); return false; }
    pay(side, c.own, c.n1, c.nAny);
    const skfx = ch.sk ? (kind === 'burst' ? (ch.sk.bfx || []) : (ch.sk.fx || [])) : null;
    const pierce = !!(skfx && skfx.some(function(f){ return f[0] === 'pierce'; }));
    const preCharge = ch.charge || 0;
    let dmg = skillDmg(ch, kind, side);
    const foeCh0 = S.sides[1 - side].chars[S.sides[1 - side].active];
    if(ch.sk && ch.sk.m === 'shatter' && foeCh0 && foeCh0.frozen) dmg = Math.round(dmg * 1.5);
    ch.charge = kind === 'atk' || kind === 'skill' ? Math.min(ch.max, ch.charge + 1) : 0;
    snd(kind === 'burst' ? 'boom' : 'swing');
    if(side === 0 && kind !== 'atk') bumpQuest('skill');
    if(side === 0 && S.stat) S.stat.skills += 1;
    log((side ? '对手' : '你') + '的' + ch.name + '用' + (kind === 'atk' ? '普通攻击' : kind === 'skill' ? ('技能「' + (ch.sk ? ch.sk.n : '技能') + '」') : ('强化「' + (ch.sk ? ch.sk.n : '技能') + '」')));
    const tIdx = S.sides[1 - side].active;
    const dealt = hit(side, 1 - side, tIdx, dmg, ch.el, { kind:kind, pierce:pierce });
    if(ch.sk && ch.sk.m) S.lastMech = { m:ch.sk.m, v:ch.sk.v || 2, n:ch.sk.n };
    if(S.over) return true;
    // v60：5★ 各带专属机制；3★/4★ 仍走通用效果
    if(!S.over && ch.sk && kind !== 'atk' && ch.sk.m && MECH[ch.sk.m]){
      MECH[ch.sk.m]({ side:side, foeSide:1 - side, idx:tIdx, ch:ch, my:s.active, preCharge:preCharge,
                      t:S.sides[1 - side].chars[tIdx], v:ch.sk.v || 0, dealt:dealt, kind:kind });
    } else if(!S.over && ch.sk && kind !== 'atk'){
      applySkillFx(side, 1 - side, tIdx, skfx, ch);
    } else if(!S.over){
      // 兜底：没有技能数据的卡沿用元素效果
      const foeSide = 1 - side, foe = S.sides[foeSide], t = foe.chars[foe.active];
      if(t && !t.down){
        if(kind === 'skill'){
          if(ch.el === 'fire' || ch.el === 'lightning') hit(side, foeSide, foe.active, 1, ch.el);
          else if(ch.el === 'water'){ t.dmgDown = 1; log('霜缚：' + t.name + ' 下回合伤害 -1'); }
          else if(ch.el === 'mech') shieldUp(side, s.active, 1);
          else if(ch.el === 'nature') heal(side, s.active, 1);
          else if(ch.el === 'heaven') shieldUp(side, s.active, 1);
          else if(ch.el === 'dream') log('暗影：无视护盾');
        } else if(kind === 'burst'){
          if(ch.el === 'fire'){ foe.chars.forEach(function(x, i){ if(i !== foe.active && !x.down) hit(side, foeSide, i, 2, 'fire', { pierce:true }); }); }
          else if(ch.el === 'water'){ t.frozen = true; log('爆发冻结：' + t.name + ' 下回合不能行动'); }
          else if(ch.el === 'lightning'){ foe.chars.forEach(function(x, i){ if(i !== foe.active && !x.down) hit(side, foeSide, i, 1, 'lightning', { pierce:true }); }); shieldUp(side, s.active, 1); }
          else if(ch.el === 'mech') shieldUp(side, s.active, 2);
          else if(ch.el === 'nature'){ s.chars.forEach(function(x, i){ if(!x.down) heal(side, i, 3); }); }
          else if(ch.el === 'heaven'){ heal(side, s.active, 4); shieldUp(side, s.active, 1); }
        }
      }
    }
    renderAll();
    afterAction(side);
    return true;
  }

  /* ---------------- 回合与行动权 ---------------- */
  function switchActive(side, idx){
    const s = S.sides[side], ch = s.chars[idx];
    if(!ch || ch.down || idx === s.active) return false;
    if(s.chars[s.active] && s.chars[s.active].vortex){ toast('被海龙卷卷住，这回合换不下来'); return false; }
    if(S.phase !== 'act' || S.turn !== side) return false;
    if(!payAny(side, 1)){ toast('切换需要 1 枚任意骰'); return false; }
    s.active = idx; snd('pop');
    log((side ? '对手' : '你') + '换上了' + ch.name);
    if(side === 0) bumpQuest('sw');
    renderAll();
    afterAction(side);
    return true;
  }

  function afterAction(side){
    S.sides[side].acts = (S.sides[side].acts || 0) + 1;
    if(S.over) return;
    if(S.phase !== 'act') return;
    switchTurn(side);
  }
  function switchTurn(side){
    if(S.over) return;
    const other = 1 - side;
    if(S.sides[other].ended){
      // 对方已宣布结束，这一侧继续行动
      S.turn = side;
      renderAll();
      if(side === 1) aiPoke();
      return;
    }
    S.turn = other;
    S.aiTries = 0;
    renderAll();
    if(S.turn === 1) aiPoke();
  }

  function endRound(side){
    if(S.over || S.phase !== 'act') return;
    S.sides[side].ended = true;
    log((side ? '对手' : '你') + '宣布结束回合');
    if(S.firstToEnd == null) S.firstToEnd = side;
    snd('turn');
    if(S.sides[1 - side].ended){ endPhase(); }
    else { S.turn = 1 - side; S.aiTries = 0; renderAll(); if(S.turn === 1) aiPoke(); }
  }

  function endPhase(){
    S.phase = 'end';
    try{ endPhaseBody(); }catch(e){ console && console.error && console.error('endPhase', e); }
    if(!S.over) startRound();
  }
  function endPhaseBody(){
    [0, 1].forEach(function(side){
      const s = S.sides[side];
      s.support.forEach(function(c){
        if(c.id === 's1') drawN(side, 1);
        if(c.id === 's5') heal(side, s.active, 1);
      });
      const c = s.chars[s.active];
      if(c && !c.down && c.burn){ hit(side === 0 ? 1 : 0, side, s.active, 1, 'fire', { pierce:true, plain:true }); c.burn = false; }
    });
    if(S.over) return;
    // v60 跨回合机制：黑焰 / 天罚 / 海龙卷 / 霜域 / 风域 / 深海封印 / 死锁
    [0, 1].forEach(function(side){
      const s = S.sides[side], opp = 1 - side;
      s.chars.forEach(function(c, i){
        if(c.down) return;
        if(c.hellfire){ const n = c.hellfire; c.hellfire = 0; log('黑焰 · ' + c.name + ' 被烧 ' + n + ' 点'); hit(opp, side, i, n, 'dream', { pierce:true, plain:true }); }
        if(c.meteor && c.meteor > 0){
          c.meteor -= 1;
          const tg = aliveIdx(opp);
          if(tg.length){ const ti = pickOne(tg); log('天罚 · 流星砸向 ' + S.sides[opp].chars[ti].name); hit(side, opp, ti, c.meteorDmg || 2, 'dream', { pierce:true }); }
          if(c.meteor <= 0) c.meteor = 0;
        }
        if(c.vortex && c.vortex > 0){
          c.vortex -= 1;
          c.frozen = true;
          log('海龙卷 · ' + c.name + ' 仍被卷在漩涡里');
          hit(c.vortexFrom, side, i, c.vortexDmg || 2, 'water', { pierce:true, plain:true });
          if(c.vortex <= 0) c.vortex = 0;
        }
        if(c.banish && c.banish > 0){
          c.banish -= 1;
          if(c.banish <= 0){
            c.banish = 0;
            const lost = Math.max(0, c.maxHp - c.hp);
            const d = Math.max(1, Math.round(lost * (c.banishRate || 50) / 100));
            log('深海封印解除 · ' + c.name + ' 归位，受 ' + d + ' 点');
            hit(opp, side, i, d, null, { plain:true, pierce:true, chain:true });
          }
        }
        if(c.halt && c.halt > 0){ c.halt -= 1; if(c.halt <= 0) c.halt = 0; }
      });
      if(s.zone && s.zone.n > 0){
        s.zone.n -= 1;
        s.chars.forEach(function(c, i){ if(!c.down && i !== s.active) hit(s.zone.from, side, i, s.zone.dmg || 1, 'water', { pierce:true }); });
        log('霜域 · 后台各受 ' + (s.zone.dmg || 1) + ' 点');
        if(s.zone.n <= 0) s.zone = null;
      }
      if(s.wind && s.wind.n > 0){
        s.wind.n -= 1;
        s.chars.forEach(function(c, i){ if(!c.down && i !== s.active){ hit(s.wind.from, side, i, s.wind.dmg || 1, 'nature', { pierce:true }); c.vuln = Math.max(c.vuln || 0, 1); c.vulnN = 2; } });
        log('风域 · 后台受风，破防 +1');
        if(s.wind.n <= 0) s.wind = null;
      }
    });
    if(S.over) return;
    drawN(0, 2); drawN(1, 2);
    [0, 1].forEach(function(side){
      const s = S.sides[side];
      s.chars.forEach(function(c){ c.frozen = false; c.dmgDown = 0; c.buff = 0; c.petrify = 0; c.charm = 0; c.rep = 0; });
      s.aura = 0; s.ended = false; s.silence = 0; s.mark = 0; s.hitUp = 0; s.acts = 0;
    });
    S.round++;
    S.firstSide = (S.firstToEnd === 0 || S.firstToEnd === 1) ? S.firstToEnd : 0;
    S.firstToEnd = null;
  }

  function startRound(){
    S.phase = 'roll';
    S.rerolled = false;
    S.selDice = [];
    QI.asked = 0; QI.right = 0; QI.qs = [];
    [0, 1].forEach(function(side){
      const s = S.sides[side];
      s.support.forEach(function(c){
        if(c.id === 's7'){ const a = s.chars[s.active]; if(!a.down) a.shield = Math.min(2, a.shield + 1); }
        if(c.id === 's12') drawN(side, 1);
      });
      rollDice(side);
    });
    S.turn = S.firstSide;
    S.aiTries = 0;
    rollQuest();
    renderAll();
    banner('第 ' + S.round + ' 回合', S.firstSide === 0 ? '你 先 手' : '对 手 先 手');
    if(S.firstSide === 1) aiReroll();
  }

  function beginAct(){
    if(S.over) return;
    S.phase = 'act';
    S.turn = S.firstSide;
    S.aiTries = 0;
    renderAll();
    if(S.turn === 1) aiPoke();
  }

  function aiReroll(){
    const s = S.sides[1], el = (s.chars[s.active] || {}).el;
    s.dice = s.dice.map(function(d){
      if(d.el === 'omni' || d.el === el) return d;
      return Math.random() < 0.75 ? { el: Math.random() < 0.55 ? el : ELS[Math.floor(Math.random() * ELS.length)] } : d;
    });
  }

  /* ---------------- AI ---------------- */
  let aiTimer = null;
  function aiPoke(){
    if(aiTimer) return;
    aiTimer = setTimeout(function(){
      aiTimer = null;
      if(S && !S.over && S.phase === 'act' && S.turn === 1) aiStep();
    }, 620 + Math.floor(Math.random() * 200));
  }
  function playableCards(side){
    const s = S.sides[side];
    return s.hand.filter(function(c){ return s.dice.length >= c.cost; });
  }
  /* 估算某个行动对「对方出战」的净伤害（含克制/反应/护盾/守护），用于 AI 判断能否一击击杀 */
  function estHit(side, kind){
    const me = S.sides[side], foe = S.sides[1 - side];
    const ch = me.chars[me.active], t = foe.chars[foe.active];
    if(!ch || !t || t.down) return 0;
    let d = skillDmg(ch, kind, side);
    if(ch.sk && ch.sk.m === 'shatter' && t.frozen) d = Math.round(d * 1.5);
    d += (ch.buff || 0) + (me.aura || 0) + (me.auraP || 0) + (me.mark || 0);
    const react = reactOf(ch.el, t.attached);
    if(react) d += react.dmg;
    if(COUNTER[ch.el] === t.el) d += COUNTER_DMG;
    else if(COUNTER[t.el] === ch.el) d -= 1;
    if(t.hs > 0) d = Math.ceil(d / 2);
    if(t.shield > 0) d = Math.max(0, d - t.shield);
    d = Math.max(0, d - guardOf(1 - side));
    return Math.round(d);
  }
  /* 后备里挑一个更扛、且元素上更占便宜的 */
  function aiBackup(){
    const me = S.sides[1], foe = S.sides[0], t = foe.chars[foe.active];
    let best = -1, score = -1e9;
    me.chars.forEach(function(c, i){
      if(c.down || i === me.active) return;
      let sc = c.hp * 1.6;
      if(t && COUNTER[c.el] === t.el) sc += 6;          // 我克他
      if(t && COUNTER[t.el] === c.el) sc -= 5;          // 他克我
      if(c.frozen) sc -= 8;
      if(sc > score){ score = sc; best = i; }
    });
    return best;
  }
  function aiStep(){
    if(!S || S.over || S.phase !== 'act' || S.turn !== 1) return;
    S.aiTries = (S.aiTries || 0) + 1;
    if(S.aiTries > 11){ S.aiTries = 0; endRound(1); return; }
    const me = S.sides[1], foe = S.sides[0];
    const ch = me.chars[me.active];
    const t = foe.chars[foe.active];
    if(!ch || ch.down){ endRound(1); return; }
    const canSkill = !ch.frozen && !me.silence && !ch.banish && !ch.halt && canPay(1, ch.el, 3, 0);
    const canBurst = canSkill && ch.charge >= ch.max;
    const canAtk = !ch.frozen && canPay(1, ch.el, 1, 2);

    /* 1) 能这一下打死对方出战，就用最省的那一手（留住万能骰和高骰） */
    if(t && !t.down){
      const opts = [];
      if(canBurst) opts.push({ kind:'burst', d:estHit(1, 'burst'), cost:5 });
      if(canSkill) opts.push({ kind:'skill', d:estHit(1, 'skill'), cost:4 });
      if(canAtk)   opts.push({ kind:'atk',   d:estHit(1, 'atk'),   cost:2 });
      const kill = opts.filter(function(o){ return o.d >= t.hp; }).sort(function(a, b){ return a.cost - b.cost; })[0];
      if(kill){ useSkill(1, kill.kind); return; }
    }

    /* 2) 自己快倒了：换一个更扛的后备（换人要 1 枚任意骰） */
    if(ch.hp <= 5 && me.dice.length >= 1 && !S.sides[1].ended){
      const b = aiBackup();
      if(b >= 0 && me.chars[b].hp >= ch.hp + 3){ switchActive(1, b); aiPoke(); return; }
    }

    /* 3) 打伤害：挑估算最高的；技能与普攻只差 1 点时优先普攻，省下骰子 */
    const opts = [];
    if(canBurst) opts.push({ kind:'burst', d:estHit(1, 'burst') });
    if(canSkill) opts.push({ kind:'skill', d:estHit(1, 'skill') });
    if(canAtk)   opts.push({ kind:'atk',   d:estHit(1, 'atk') });
    if(opts.length){
      opts.sort(function(a, b){ return b.d - a.d; });
      const top = opts[0];
      const atk = opts.filter(function(o){ return o.kind === 'atk'; })[0];
      if(atk && top.kind !== 'atk' && top.d - atk.d <= 1 && me.dice.length <= 5){ useSkill(1, 'atk'); return; }
      useSkill(1, top.kind); return;
    }

    /* 4) 先把手牌能打的支援/事件打掉（快速行动，不换手） */
    const cards = me.hand.filter(function(c){
      return me.dice.length >= c.cost && (c.type === 'event' || (c.type === 'support' && me.support.length < 4));
    }).sort(function(a, b){ return a.cost - b.cost; });
    if(cards.length){
      const c = cards[0];
      playCard(1, me.hand.indexOf(c));
      return;
    }

    /* 5) 骰子不够技能就调和凑一枚同色（弃最便宜的手牌） */
    if(!canSkill && me.hand.length > 1 && me.dice.length > 0){
      const own = me.dice.filter(function(d){ return d.el === ch.el; }).length;
      const omni = me.dice.filter(function(d){ return d.el === 'omni'; }).length;
      const other = me.dice.findIndex(function(d){ return d.el !== ch.el; });
      if(own + omni < 3 && own + omni >= 1 && other >= 0 && Math.random() < 0.7){
        let idx = 0;
        me.hand.forEach(function(c, i){ if(c.cost < me.hand[idx].cost) idx = i; });
        meldCard(1, idx);
        return;
      }
    }
    endRound(1);
  }

  /* ---------------- 出牌 ---------------- */
  function playCard(side, idx){
    if(side === 0) peekHand = -1;
    if(S.over || S.phase !== 'act' || S.turn !== side) return false;
    const s = S.sides[side], c = s.hand[idx];
    if(!c) return false;
    if(c.type === 'support' && s.support.length >= 4){ toast('支援区最多 4 张'); return false; }
    if(s.dice.length < c.cost){ toast('骰子不够'); return false; }
    if(!payAny(side, c.cost)) return false;
    s.hand.splice(idx, 1);
    snd('play');
    if(side === 0 && S.stat) S.stat.cards += 1;
    log((side ? '对手' : '你') + '打出' + c.name);
    if(side === 0) bumpQuest('play');
    if(c.type === 'support'){ s.support.push(Object.assign({}, c)); }
    else { try{ c.run(side); }catch(e){ console && console.error && console.error(e); } }
    renderAll();
    if(c.type === 'event'){
      // 事件牌是快速行动：不换手
      if(side === 1) aiPoke();
    } else {
      // 支援牌也是快速行动
      if(side === 1) aiPoke();
    }
    checkOver();
    return true;
  }

  function meldCard(side, idx){
    const s = S.sides[side];
    if(S.phase !== 'act' || S.turn !== side) return false;
    const c = s.hand[idx];
    const ch = s.chars[s.active];
    if(!c || !ch) return false;
    const cand = s.dice.findIndex(function(d){ return d.el !== ch.el; });
    if(cand < 0){ toast('没有可转换的骰子'); return false; }
    s.hand.splice(idx, 1);
    s.dice[cand].el = ch.el;
    snd('sparkle');
    log('元素调和：弃' + c.name + '，把 1 枚骰子转成' + EL[ch.el]);
    renderAll();
    if(side === 1) setTimeout(aiStep, 460);
    return true;   // 快速行动
  }

  /* ---------------- 渲染 ---------------- */
  // 立绘容错：Pages 偶发 503 时最多重试 3 次，仍失败才隐藏（名字首字当占位）
  window.__dlArt = function(img){
    if(!img) return;
    const n = (parseInt(img.dataset.t, 10) || 0) + 1;
    if(n > 3){ img.style.opacity = 0; return; }
    img.dataset.t = n;
    const base = String(img.src || '').split('?')[0];
    setTimeout(function(){ try{ img.src = base + '?r=' + Date.now(); }catch(e){} }, 300 * n);
  };

  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]; }); }

  function charHtml(side, idx){
    const s = S.sides[side], c = s.chars[idx];
    if(!c) return '';
    const on = idx === s.active;
    const cls = 'dlc el-' + c.el + (on ? ' on' : '') + (c.down ? ' down' : '') + ((side === 0 && on && S.turn === 0) ? ' actable' : '');
    const badges = [];
    if(c.shield) badges.push('<i class="bg sh">盾 ' + c.shield + '</i>');
    if(c.attached) badges.push('<i class="bg at" style="--c:' + EL_DOT[c.attached] + '">' + EL[c.attached] + '</i>');
    if(c.frozen) badges.push('<i class="bg fz">霜缚</i>');
    if(c.burn) badges.push('<i class="bg bn">燃烧</i>');
    if(c.buff) badges.push('<i class="bg bf">+ ' + c.buff + '</i>');
    if(c.dmgDown) badges.push('<i class="bg dn">- ' + c.dmgDown + '</i>');
    if(c.hs) badges.push('<i class="bg bf">圣盾 ' + c.hs + '</i>');
    if(c.res) badges.push('<i class="bg bn">共鸣</i>');
    if(c.petrify) badges.push('<i class="bg fz">石化</i>');
    if(c.banish) badges.push('<i class="bg fz">封印 ' + c.banish + '</i>');
    if(c.halt) badges.push('<i class="bg fz">死锁 ' + c.halt + '</i>');
    if(c.vortex) badges.push('<i class="bg sh">漩涡</i>');
    if(c.ember) badges.push('<i class="bg bn">余烬 ' + c.ember + '</i>');
    if(c.mark) badges.push('<i class="bg at">星痕 ' + c.mark + '</i>');
    if(c.hellfire) badges.push('<i class="bg bn">黑焰 ' + c.hellfire + '</i>');
    if(c.wine) badges.push('<i class="bg bf">酒意 ' + c.wine + '</i>');
    if(c.sword) badges.push('<i class="bg bf">剑意 ' + c.sword + '</i>');
    if(c.charm) badges.push('<i class="bg at">魅惑</i>');
    // 我方行动时，敌卡上直接标出这一下会吃到的克制 / 反应，省得玩家自己推
    if(side === 1 && !c.down && S.phase === 'act' && S.turn === 0){
      const me = S.sides[0].chars[S.sides[0].active];
      if(me && !me.down){
        if(COUNTER[me.el] === c.el) badges.push('<i class="bg ct">我克 +' + COUNTER_DMG + '</i>');
        else if(COUNTER[c.el] === me.el) badges.push('<i class="bg ck">被克 ' + COUNTERED_DMG + '</i>');
        const r = reactOf(me.el, c.attached);
        if(r) badges.push('<i class="bg rk">' + r.id + ' +' + r.dmg + '</i>');
      }
    }
    const pips = [];
    for(let i = 0; i < c.max; i++) pips.push('<i class="' + (i < c.charge ? 'on' : '') + '"></i>');
    return '<div class="' + cls + '" data-side="' + side + '" data-i="' + idx + '">' +
      '<div class="dlc-inner">' +
        '<b class="dlc-face">' + esc(String(c.name || '?').charAt(0)) + '</b>' +
        '<img class="dlc-art" src="' + ART + c.art + '.webp" alt="" onerror="window.__dlArt&&window.__dlArt(this)">' +
        (FRAME[c.el] ? '<img class="dlc-frame" src="assets/art/frame-' + FRAME[c.el] + '.webp" alt="">' : '') +
        '<span class="dlc-el" style="--c:' + EL_DOT[c.el] + '">' + EL[c.el] + '</span>' +
        '<span class="dlc-hp">' + c.hp + '</span>' +
        '<span class="dlc-star">' + c.star + '★</span>' +
        '<div class="dlc-charge">' + pips.join('') + '</div>' +
        '<div class="dlc-name">' + esc(c.name) + '</div>' +
        (c.sk ? '<div class="dlc-skill">' + esc(c.sk.n) + '</div>' : '') +
        '<div class="dlc-badges">' + badges.join('') + '</div>' +
        (c.down ? '<div class="dlc-dead">阵 亡</div>' : '') +
      '</div>' +
      (on ? '<span class="dlc-tag">出战</span>' : '') +
    '</div>';
  }

  function renderChars(){
    if(!S) return;
    $('dlFoeChars').innerHTML = S.sides[1].chars.map(function(_, i){ return charHtml(1, i); }).join('');
    $('dlMyChars').innerHTML = S.sides[0].chars.map(function(_, i){ return charHtml(0, i); }).join('');
  }


  /* ---------- v61 骰子图标（内联 SVG，保证离线与线上一致） ---------- */
  const DICE_SVG = {
    fire:'<path d="M12 2.2c3 4.7 6.2 6.5 6.2 10.3a6.2 6.2 0 1 1-12.4 0c0-2 1-3.7 2.4-5.2.1 1.9 1 2.9 2 3.4C9.9 7.8 11 5.2 12 2.2z"/>',
    water:'<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2.6v18.8M3.9 7.3l16.2 9.4M20.1 7.3L3.9 16.7"/></g>',
    nature:'<path d="M20 4C11 4 5 8 5 14.5 5 18 7.6 20.5 11 20.5c6 0 9-6.5 9-16.5z"/><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".55"><path d="M20 4C15 8 11 12.5 8 18"/></g>',
    mech:'<circle cx="12" cy="12" r="3.4" fill="none" stroke="currentColor" stroke-width="2"/><g fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M12 2.4v3.2M12 18.4v3.2M2.4 12h3.2M18.4 12h3.2M5.2 5.2l2.3 2.3M16.5 16.5l2.3 2.3M18.8 5.2l-2.3 2.3M7.5 16.5l-2.3 2.3"/></g>',
    lightning:'<path d="M13.6 2 4.4 13.4h5.5L8.9 22l9.3-11.6h-5.6z"/>',
    heaven:'<path d="M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"/>',
    dream:'<path d="M15.4 2.6A9.4 9.4 0 1 0 21.5 16 7.6 7.6 0 0 1 15.4 2.6z"/><circle cx="18.4" cy="6.2" r="1.3" opacity=".65"/>',
    omni:'<path d="M12 1.6l2.9 6.4 6.4 2.9-6.4 2.9L12 22.4l-2.9-6.6L2.7 12.9l6.4-2.9z"/><circle cx="5.4" cy="5" r="1.5" opacity=".6"/><circle cx="19" cy="19.2" r="1.9" opacity=".5"/>'
  };

  function diceHtml(side, small){
    const s = S.sides[side];
    return s.dice.map(function(d, i){
      const sel = side === 0 && S.phase === 'roll' && S.selDice.indexOf(i) >= 0;
      const el = d.el === 'omni' ? 'omni' : d.el;
      return '<div class="dd ' + (small ? 'sm ' : '') + (sel ? 'sel ' : '') + 'el-' + el + '" data-i="' + i + '" style="--c:' + (EL_DOT[el] || '#caa14a') + '" title="' + (d.el === 'omni' ? '万能骰' : EL[d.el] + '骰') + '">' +
        '<svg class="dd-ico" viewBox="0 0 24 24" aria-hidden="true">' + (DICE_SVG[el] || DICE_SVG.omni) + '</svg></div>';
    }).join('');
  }

  function handHtml(){
    const s = S.sides[0];
    return s.hand.map(function(c, i){
      const zoneFull = c.type === 'support' && s.support.length >= 4;
      const can = s.dice.length >= c.cost && !zoneFull && S.phase === 'act' && S.turn === 0;
      return '<div class="dcard ' + (can ? 'can ' : '') + (S.meld ? 'meld ' : '') + 't-' + c.type + '" data-i="' + i + '" title="' + esc(c.desc) + '">' +
        '<b class="dc-cost">' + c.cost + '</b>' +
        '<div class="dc-art"><img src="assets/cardart/' + c.id + '.webp" alt="' + esc(c.name) + '" loading="lazy" draggable="false"></div>' +
        '<div class="dc-foot">' +
          '<span class="dc-name">' + esc(c.name) + '</span>' +
          '<i class="dc-type">' + (c.type === 'event' ? '事件' : (zoneFull ? '支援·区满' : '支援')) + '</i>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  /* 手牌说明浮层：触屏没有 hover，点一下先看效果，再点「打出」 */
  function peekHtml(){
    const s = S.sides[0], c = s.hand[peekHand];
    if(!c) return '';
    const zoneFull = c.type === 'support' && s.support.length >= 4;
    const enough = s.dice.length >= c.cost;
    const myTurn = S.phase === 'act' && S.turn === 0;
    const ok = zoneFull ? false : (enough && myTurn);
    const why = !myTurn ? '现在不是你的行动回合（先「开始行动」）'
      : zoneFull ? '支援区已满（最多 4 张）'
      : !enough ? '骰子不够，这张要 ' + c.cost + ' 枚，你还有 ' + s.dice.length + ' 枚'
      : '';
    return '<div class="dc-peek on" id="dcPeek">' +
      '<div class="pk-head"><b>' + esc(c.name) + '</b><span class="pk-cost">' + c.cost + ' 骰</span></div>' +
      '<div class="pk-type">' + (c.type === 'support' ? '支援牌' : '事件牌') + ' · 快速行动（不换手）</div>' +
      '<p class="pk-desc">' + esc(c.desc) + '</p>' +
      (why ? '<div class="pk-why">' + esc(why) + '</div>' : '') +
      '<div class="pk-btns"><button class="pk-ok' + (ok ? '' : ' off') + '" data-i="' + peekHand + '">' + (ok ? '打出' : '打不出') + '</button>' +
        '<button class="pk-no">收起</button></div>' +
      '<div class="pk-tip">再点一次这张牌也能直接打出</div>' +
    '</div>';
  }

  function supHtml(side){
    return S.sides[side].support.map(function(c){ return '<span class="sup" title="' + esc(c.desc) + '"><img src="assets/cardart/' + c.id + '.webp" alt="" loading="lazy" draggable="false"><b>' + c.name + '</b></span>'; }).join('') || '<span class="sup none">空</span>';
  }

  function skillBtns(){
    const s = S.sides[0], i = s.active, ch = s.chars[i];
    if(!ch) return '';
    const cost = function(kind){
      const c = costOfSkill(kind, ch);
      return c.n1 + '同色' + (c.nAny ? ' + ' + c.nAny : '');
    };
    const full = ch.charge >= ch.max;
    const atkOk = canUse(0, i, 'atk'), skOk = canUse(0, i, 'skill');
    const canSwitch = S.phase === 'act' && S.turn === 0 && S.sides[0].dice.length >= 1;
    const elCol = EL_DOT[ch.el] || '#3f7fd0';
    /* v78：三个键换成「图标托板 + 名称/消耗 + 充能点」的实体按键，可用时按元素色点亮，不可用时压灰加锁 */
    const pips = (function(){
      let out = '';
      for(let k = 0; k < ch.max; k++){
        out += '<i class="pp' + (k < ch.charge ? ' on' : '') + '"></i>';
      }
      return '<span class="sk-pips">' + out + '</span>';
    })();
    return '<button class="sk atk' + (atkOk ? '' : ' off') + '" data-k="atk" title="普通攻击（1 同色骰）" style="--skc:#cf5a34">' +
        '<span class="sk-badge">' + ICO('sword') + '</span>' +
        '<span class="sk-txt"><b>普通攻击</b><i>' + cost('atk') + '</i></span>' +
      '</button>' +
      '<button class="sk skl' + (skOk ? '' : ' off') + (full ? ' boost' : '') + '" data-k="skill" title="' + esc(ch.sk ? ch.sk.n : '技能') + (full ? '（充能满 · 3 同色强化）' : '（3 同色骰）') + '" style="--skc:' + elCol + '">' +
        '<span class="sk-badge">' + ICO('star') + '</span>' +
        '<span class="sk-txt"><b class="sk-name">' + esc(ch.sk ? ch.sk.n : '技能') + '</b><i>' + (full ? '3 同色 · 强化' : cost('skill')) + '</i></span>' +
        pips +
      '</button>' +
      '<button class="sk sw' + (canSwitch ? '' : ' off') + '" data-k="switch" title="切换出战角色（1 任意骰）" style="--skc:#3f7fd0">' +
        '<span class="sk-badge">' + ICO('swap') + '</span>' +
        '<span class="sk-txt"><b>切换</b><i>1 任意</i></span>' +
      '</button>';
  }

  function fitHand(){
    const el = $('dlHand'); if(!el) return;
    const n = Math.max(1, S.sides[0].hand.length);
    const avail = (el.clientWidth || (window.innerWidth - 24));
    const gap = n >= 7 ? 3 : (n >= 5 ? 4 : 6);
    /* v70：留 15px 容差，320 窄屏 5 张也能一屏放下不横向滚 */
    let w = Math.floor((avail - gap * (n - 1) - 15) / n);
    w = Math.max(38, Math.min(84, w));
    el.style.setProperty('--dcw', w + 'px');
    el.style.setProperty('--gap', gap + 'px');
  }

  /* v68：按可用高度反算角色卡宽度 —— 横屏、小屏、平板都能一屏放下，不再靠写死断点 */
  function fitArena(){
    const arena = document.querySelector('.dl-arena');
    if(!arena) return;
    const cs = getComputedStyle(arena);
    const topEl = document.querySelector('.dl-top');
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const availH = window.innerHeight - (topEl ? topEl.getBoundingClientRect().height : 0) - padY;
    const h = function(sel){ const e = document.querySelector(sel); return e ? e.getBoundingClientRect().height : 0; };
    const band1 = h('.dl-side.foe .dl-band'), band2 = h('.dl-side.mine .dl-band');
    /* v78：调和/结束回合并进 .dl-foot 同一行后，工具条高度已算在 foot 里，不再重复扣 */
    const toolsEl = document.querySelector('.dl-tools');
    const toolsInFoot = !!(toolsEl && toolsEl.closest && toolsEl.closest('.dl-foot'));
    const dice = h('.dl-dicewrap'), foot = h('.dl-foot'), tools = toolsInFoot ? 0 : h('.dl-tools'), hand = h('#dlHand');
    const isGrid = cs.display === 'grid';
    /* 横屏双栏：左列只有两排角色 + 两条窄带，中间的骰子/手牌/按钮都挪到右列了，
       所以可用高度不该再扣它们，卡片能比单栏模式大一圈 */
    const fixed = isGrid
      ? Math.max(band1, band2) * 2 + 22
      : h('.dl-mid') + band1 + band2 + dice + hand + foot + tools + 36;
    const byH = ((availH - fixed) / 2) * 0.74;
    const colW = (function(){
      if(!isGrid) return arena.clientWidth - padX;
      const fc = document.querySelector('.dl-side.foe #dlFoeChars') || document.querySelector('#dlFoeChars');
      return fc ? fc.clientWidth : arena.clientWidth / 2;
    })();
    const byW = (colW - 14) / 3;
    /* v72：桌面宽屏把卡宽上限放宽一档，别让 900p 桌面也摆 130px 的小卡 */
    const big = window.innerWidth >= 1200 && window.innerHeight >= 700;
    const cap = big ? 215 : 190;
    let w = Math.round(Math.max(52, Math.min(cap, Math.min(byH, byW))));
    arena.style.setProperty('--dlc-w', w + 'px');
    /* 估算有误差时按实际溢出再收一轮，保证底部按钮不出屏 */
    for(let i = 0; i < 6; i++){
      const tl = document.querySelector('.dl-foot') || document.querySelector('.dl-tools');
      if(!tl) break;
      const over = tl.getBoundingClientRect().bottom - window.innerHeight + 2;
      if(over <= 0) break;
      /* 溢出由「我方那半区」的底边决定，缩 1px 卡宽只让底边上移 0.74px，
         所以按 over/0.74 一次收干净（v73 加了回合目标条后 2 轮不够用） */
      w = Math.max(52, Math.round(w - over / 0.74) - 1);
      arena.style.setProperty('--dlc-w', w + 'px');
    }
  }

  /* ---------------- 回合目标（v73）：每回合随机一条，达成给 1 枚万能骰 ---------------- */
  const QUEST_DEF = [
    { k:'play',  need:2, txt:'打出 2 张牌' },
    { k:'react', need:1, txt:'触发 1 次元素反应' },
    { k:'skill', need:1, txt:'打出 1 次技能' },
    { k:'sw',    need:1, txt:'换 1 次出战角色' },
    { k:'quiz',  need:1, txt:'答对 1 道题' }
  ];
  let questLast = '';
  function rollQuest(){
    if(!S) return;
    S.cnt = { play:0, react:0, skill:0, sw:0, quiz:0 };
    let pool = QUEST_DEF.filter(function(q){ return q.k !== questLast; });
    if(!pool.length) pool = QUEST_DEF.slice();
    const pick = pool[Math.floor(Math.random() * pool.length)];
    questLast = pick.k;
    S.q = { k:pick.k, need:pick.need, txt:pick.txt, done:false };
  }
  function bumpQuest(k, n){
    if(!S || !S.q || S.q.done || S.q.k !== k) return;
    S.cnt[k] = (S.cnt[k] || 0) + (n || 1);
    if(S.cnt[k] >= S.q.need){
      S.q.done = true;
      S.sides[0].dice.push({ el:'omni' });
      log('回合目标达成「' + S.q.txt + '」· 获得 1 枚万能骰');
      toast('目标达成 · +1 万能骰');
      snd('chime');
    }
    renderAll();
  }

  function renderAll(){
    if(!S) return;
    renderChars();
    $('dlFoeDice').innerHTML = diceHtml(1, true);
    $('dlDice').innerHTML = diceHtml(0, false);
    $('dlHand').innerHTML = handHtml();
    $('dlSkills').innerHTML = skillBtns();
    $('dlMySup').innerHTML = supHtml(0);
    $('dlFoeSup').innerHTML = supHtml(1);
    $('dlFoeMeta').innerHTML = '手牌 ' + S.sides[1].hand.length + ' · 牌库 ' + S.sides[1].deck.length;
    $('dlMyMeta').innerHTML = '手牌 ' + S.sides[0].hand.length + ' · 牌库 ' + S.sides[0].deck.length;
    fitHand();
    fitArena();
    const pkHost = $('dcPeekHost');
    if(pkHost){
      if(peekHand >= 0 && S.sides[0].hand[peekHand]){ pkHost.innerHTML = peekHtml(); }
      else { pkHost.innerHTML = ''; peekHand = -1; }
      const pk = $('dcPeek');
      if(pk){
        const hb = $('dlHand').getBoundingClientRect();
        const room = hb.top - 54;
        pk.style.bottom = (window.innerHeight - hb.top + 8) + 'px';
        pk.style.maxHeight = Math.max(150, room) + 'px';
        pk.style.overflowY = 'auto';
      }
    }
    $('dlRound').textContent = '第 ' + S.round + ' 回合';
    const qe = $('dlQuest');
    if(qe){
      if(S.q && !S.q.done){
        qe.className = 'dl-quest';
        qe.innerHTML = '<span class="q-ic">' + ICO('flag') + '</span><i>本回合目标</i><b>' + esc(S.q.txt) + '</b><em>' + (S.cnt[S.q.k] || 0) + '/' + S.q.need + '</em>';
      } else if(S.q && S.q.done){
        qe.className = 'dl-quest done';
        qe.innerHTML = '<span class="q-ic">' + ICO('check') + '</span><i>目标达成</i><b>+1 万能骰</b>';
      } else { qe.className = 'dl-quest'; qe.innerHTML = ''; }
    }
    $('dlCoreRound').textContent = S.round;
    $('dlCoreDeck').textContent = '牌库 ' + S.sides[0].deck.length + ' · ' + S.sides[1].deck.length;
    const phaseTxt = { roll:(S.firstSide === 0 ? '投掷阶段 · 你先手' : '投掷阶段 · 对手先手'), act:(S.turn === 0 ? '你的行动' : '对手行动'), end:'结束阶段' }[S.phase] || '';
    $('dlPhase').textContent = phaseTxt;
    $('dlPhase').className = 'dl-phase ' + (S.phase === 'act' && S.turn === 1 ? 'foe' : '');
    $('dlEnd').disabled = !(S.phase === 'act' && S.turn === 0 && !S.over);
    $('dlRoll').style.display = (S.phase === 'roll' && !S.rerolled) ? '' : 'none';
    $('dlGo').style.display = (S.phase === 'roll') ? '' : 'none';
    const qbtn = $('dlQuiz');
    if(qbtn){
      qbtn.style.display = (S.phase === 'roll') ? '' : 'none';
      qbtn.disabled = QI.asked >= QUIZ_MAX;
      qbtn.innerHTML = ICO('quiz') + '<b>答题 ' + QI.asked + '/' + QUIZ_MAX + '</b><i>' + (QI.asked >= QUIZ_MAX ? '已答完' : '+1 万能骰') + '</i>';
    }
    $('dlMeld').className = 'dl-tool' + (S.meld ? ' on' : '');
    /* v78：投掷阶段还不能攻击/用技能，三枚大键先收起来，省下高度也省得一排灰块糊在底下 */
    const footEl = document.querySelector('.dl-foot');
    if(footEl) footEl.classList.toggle('rollphase', S.phase === 'roll');
    $('dlMask').className = 'dl-mask' + (S.phase === 'act' && S.turn === 1 ? ' show' : '');
    const hint = (function(){
      if(S.over) return '';
      if(S.phase === 'roll') return S.firstSide === 0 ? '可以点骰子重投一次，再点「开始行动」' : '对手先手；你可以重投一次再开始';
      if(S.turn === 1) return '对手在想…';
      const c = S.sides[0].chars[S.sides[0].active];
      if(c && c.frozen) return '出战被冻结，换人才能继续';
      const any = ['burst','skill','atk'].some(function(k){ return canUse(0, S.sides[0].active, k); });
      if(!any) return '骰子不够，可以调和换骰或结束回合';
      return '打技能会交给对手，打牌/调和还能继续动';
    })();
    $('dlHint').innerHTML = hint ? ICO('help') + '<i>' + esc(hint) + '</i>' : '';
    /* v78：阶段切换会显示/收起按钮、收放技能键，行高变了要再量一次，否则底部按键会被顶出屏幕 */
    fitArena();
  }

  /* 动画与数字 */
  function node(side, idx){ return document.querySelector('.dlc[data-side="' + side + '"][data-i="' + idx + '"]'); }
  function num(side, idx, txt, cls){
    const n = node(side, idx); if(!n) return;
    const r = n.getBoundingClientRect();
    const d = document.createElement('div');
    d.className = 'dl-num ' + (cls || '');
    d.textContent = txt;
    d.style.left = (r.left + r.width / 2) + 'px';
    d.style.top = (r.top + r.height * 0.42) + 'px';
    document.body.appendChild(d);
    setTimeout(function(){ if(d.parentNode) d.parentNode.removeChild(d); }, 900);
  }
  function shake(side, idx){
    const n = node(side, idx); if(!n) return;
    n.classList.add('hit');
    setTimeout(function(){ n.classList.remove('hit'); }, 420);
  }
  function lunge(side){
    const s = S.sides[side];
    const n = node(side, s.active); if(!n) return;
    n.classList.add('lunge');
    setTimeout(function(){ n.classList.remove('lunge'); }, 380);
  }
  function bump(txt){
    const b = document.getElementById('dlReact');
    b.textContent = txt; b.className = 'dl-react show';
    clearTimeout(b._t); b._t = setTimeout(function(){ b.className = 'dl-react'; }, 1100);
  }
  function banner(title, sub){
    // 不再盖在战场中间：直接在顶部回合条上闪一下
    const el = document.getElementById('dlRound');
    if(!el) return;
    el.textContent = title + ' · ' + sub;
    el.classList.add('flash');
    clearTimeout(el._t);
    el._t = setTimeout(function(){
      el.classList.remove('flash');
      el.textContent = '第 ' + (S ? S.round : 1) + ' 回合';
    }, 1500);
  }
  let toastT = null;
  function toast(txt){
    const t = document.getElementById('dlToast');
    t.textContent = txt; t.className = 'dl-toast show';
    clearTimeout(toastT); toastT = setTimeout(function(){ t.className = 'dl-toast'; }, 1500);
  }
  function log(txt){
    if(!S) return;
    S.logs.push(txt);
    if(S.logs.length > 40) S.logs.shift();
    const el = document.getElementById('dlLog');
    el.innerHTML = S.logs.slice(-4).map(function(x){ return '<p>' + esc(x) + '</p>'; }).join('');
  }

  /* ---------------- 宿主 DOM ---------------- */
  function build(){
    if(HOST) return HOST;
    const d = document.createElement('div');
    d.id = 'duel';
    d.className = 'dl';
    d.innerHTML = [
      '<div class="dl-bg"><img src="assets/art/battle-bg.webp" alt=""></div>',
      '<div class="dl-veil"></div>',
      '<header class="dl-top">',
        '<button class="dl-icon" id="dlBack" title="返回大厅">' + ICO('back') + '</button>',
        '<div class="dl-title"><b>百卡乱斗</b><i id="dlRound">第 1 回合</i></div>',
        '<span class="dl-phase" id="dlPhase">投掷阶段</span>',
        '<button class="dl-icon" id="dlSfx" title="音效：开"><svg viewBox="0 0 24 24" aria-hidden="true">' +
          '<path d="M4 9.2h2.8L11 5.6v12.8L6.8 14.8H4z" fill="currentColor"/>' +
          '<path class="wv" d="M14.4 8.6c1.5 1.2 1.5 5.2 0 6.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' +
          '<path class="wv2" d="M17.2 6.5c2.6 2 2.6 9 0 11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' +
          '<path class="slash" d="M5.5 18.5L18.5 5.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg></button>',
        '<button class="dl-icon" id="dlHelp" title="规则">' + ICO('help') + '</button>',
        '<button class="dl-icon wide" id="dlRestart" title="重新开一局">' + ICO('again') + '<b>重开</b></button>',
      '</header>',
      '<div class="dl-arena">',
        '<section class="dl-side foe">',
          '<div class="dl-chars" id="dlFoeChars"></div>',
          '<div class="dl-band"><span class="dl-dice-mini" id="dlFoeDice"></span><span class="dl-meta" id="dlFoeMeta">手牌 5 · 牌库 25</span><span class="dl-sups" id="dlFoeSup"></span></div>',
        '</section>',
        '<section class="dl-mid">',
          '<div class="dl-core"><b id="dlCoreRound">1</b><i>回合</i><span class="dl-sep"></span><span id="dlCoreDeck">牌库 25 · 25</span></div>',
          '<div class="dl-quest" id="dlQuest"></div>',
          '<div class="dl-log" id="dlLog"></div>',
          '<div class="dl-react" id="dlReact">反应</div>',
        '</section>',
        '<section class="dl-side mine">',
          '<div class="dl-chars" id="dlMyChars"></div>',
          '<div class="dl-band"><span class="dl-sups" id="dlMySup"></span><span class="dl-meta" id="dlMyMeta">手牌 5 · 牌库 25</span><span class="dl-hint" id="dlHint"></span></div>',
          '<div class="dl-dicewrap"><div class="dl-dice" id="dlDice"></div>',
            '<div class="dl-rollbtns">' +
              '<button id="dlQuiz" class="dl-mini quiz">' + ICO('quiz') + '<b>答题 0/3</b></button>' +
              '<button id="dlRoll" class="dl-mini">' + ICO('again') + '<b>重投</b></button>' +
              '<button id="dlGo" class="dl-mini go">' + ICO('go') + '<b>开始行动</b></button>' +
            '</div>',
          '</div>',
          '<div class="dl-hand" id="dlHand"></div>',
          '<div class="dl-foot"><div class="dl-skills" id="dlSkills"></div>' +
            '<div class="dl-tools">' +
              '<button class="dl-tool" id="dlMeld">' + ICO('meld') + '<b>调和</b></button>' +
              '<button class="dl-end" id="dlEnd">' + ICO('flag') + '<b>结束回合</b></button>' +
            '</div></div>',
        '</section>',
        '<div class="dl-mask" id="dlMask"><span>对手行动中…</span></div>',
      '</div>',
      '<div class="dl-banner" id="dlBanner"></div>',
      '<div id="dcPeekHost"></div>',
      '<div class="dl-toast" id="dlToast"></div>',
      '<div class="dl-over" id="dlOver"></div>'
    ].join('');
    document.body.appendChild(d);
    HOST = d;
    bind();
    return d;
  }

  function bind(){
    const relayout = function(){ try{ fitHand(); fitArena(); renderAll(); }catch(e){} };
    window.addEventListener('resize', function(){ relayout(); });
    window.addEventListener('orientationchange', function(){ setTimeout(relayout, 160); });
    $('dlBack').onclick = function(){ location.href = '../'; };
    $('dlRestart').onclick = function(){ B.startBattle(PLAYER_LIST, false, PLAYER_HERO_ID); };
    $('dlHelp').onclick = showHelp;
    const sfxBtn = $('dlSfx');
    if(sfxBtn){
      sfxBtn.classList.toggle('off', !DSFX.isOn());
      sfxBtn.title = DSFX.isOn() ? '音效：开' : '音效：关';
      sfxBtn.onclick = function(){
        const on = DSFX.toggle();
        sfxBtn.classList.toggle('off', !on);
        sfxBtn.title = on ? '音效：开' : '音效：关';
        if(on) DSFX.play('pop');
      };
    }
    $('dlEnd').onclick = function(){
      if(S.over || S.phase !== 'act' || S.turn !== 0) return;
      endRound(0);
    };
    $('dlRoll').onclick = function(){
      if(S.phase !== 'roll' || S.rerolled) return;
      const s = S.sides[0];
      if(!S.selDice.length){ toast('先点要重投的骰子'); return; }
      S.selDice.sort(function(a, b){ return b - a; }).forEach(function(i){ if(s.dice[i] && s.dice[i].el !== 'omni') s.dice[i] = { el: ELS[Math.floor(Math.random() * ELS.length)] }; });
      S.selDice = [];
      S.rerolled = true;
      snd('roll');
      renderAll();
    };
    $('dlGo').onclick = function(){ if(S.phase === 'roll') beginAct(); };
    $('dlQuiz').onclick = function(){ quizOpen(); };
    $('dlMeld').onclick = function(){ S.meld = !S.meld; renderAll(); if(S.meld) toast('点一张手牌弃掉，换成 1 枚出战元素的骰子'); };
    $('dlDice').onclick = function(e){
      const t = e.target.closest('.dd'); if(!t) return;
      if(S.phase !== 'roll') return;
      const i = +t.dataset.i;
      const k = S.selDice.indexOf(i);
      if(k >= 0) S.selDice.splice(k, 1); else S.selDice.push(i);
      snd('pick');
      renderAll();
    };
    $('dlMyChars').onclick = function(e){
      const t = e.target.closest('.dlc'); if(!t) return;
      const i = +t.dataset.i;
      if(S.over) return;
      const s = S.sides[0];
      if(i === s.active || S.phase !== 'act' || S.turn !== 0){ showSkill(0, i); return; }
      switchActive(0, i);
    };
    $('dlFoeChars').onclick = function(e){
      const t = e.target.closest('.dlc'); if(!t) return;
      if(S.over) return;
      showSkill(1, +t.dataset.i);
    };
    $('dlSkills').onclick = function(e){
      const b = e.target.closest('.sk'); if(!b || b.classList.contains('off')) return;
      const k = b.dataset.k;
      if(k === 'switch'){
        const n = firstAlive(0, S.sides[0].active);
        if(n < 0) return toast('没有能换上的角色');
        switchActive(0, n);
        return;
      }
      useSkill(0, k);
    };
    $('dlHand').onclick = function(e){
      const t = e.target.closest('.dcard'); if(!t) return;
      const i = +t.dataset.i;
      if(S.meld){ S.meld = false; peekHand = -1; meldCard(0, i); return; }
      if(peekHand === i){ peekHand = -1; playCard(0, i); return; }
      peekHand = i; snd('pick'); renderAll();
    };
    $('dcPeekHost').onclick = function(e){
      if(e.target.closest('.pk-ok')){
        const b = e.target.closest('.pk-ok');
        if(b.classList.contains('off')) return;
        const i = +b.dataset.i; peekHand = -1; playCard(0, i); return;
      }
      if(e.target.closest('.pk-no')){ peekHand = -1; renderAll(); }
    };
    // 点别处收起说明
    HOST.addEventListener('click', function(e){
      if(peekHand < 0) return;
      if(e.target.closest('.dc-peek') || e.target.closest('.dcard')) return;
      peekHand = -1; renderAll();
    }, true);
  }

  function showSkill(side, idx){
    const c = S.sides[side].chars[idx];
    if(!c) return;
    const sk = c.sk;
    const m = $('dlOver');
    m.className = 'dl-over show';
    m.innerHTML = '<div class="dl-over-card skcard">' +
      '<div class="skc-head"><b class="tt">' + esc(c.name) + '</b>' +
        '<span class="skc-el el-' + c.el + '">' + EL[c.el] + '</span><span class="skc-star">' + c.star + '★</span>' +
        '<span class="skc-owner">' + (side ? '对手' : '我方') + '</span></div>' +
      '<div class="skc-name">技能 · ' + esc(sk ? sk.n : '通用') + (sk && sk.mn && sk.mn !== sk.n ? '<i class="skc-mn">' + esc(sk.mn) + '</i>' : '') + '</div>' +
      '<p class="skc-tx">' + esc(sk ? sk.t : '造成元素伤害，附带本元素效果') + '</p>' +
      '<p class="skc-boost">强化（充能 ' + c.max + ' 点满后同一个键）：' + esc(sk ? sk.bt : '伤害翻倍') + '</p>' +
      '<p class="skc-note">技能固定 3 枚同色骰；每打一次普攻或技能攒 1 点充能。</p>' +
      '<div class="dl-over-btns"><button id="dlSkClose">知道了</button></div></div>';
    $('dlSkClose').onclick = function(){ m.className = 'dl-over'; m.innerHTML = ''; };
  }

  /* ---------- 回合答题：答对 1 题换 1 枚万能骰（上限 3 枚） ---------- */
  const QI = { asked:0, right:0, qs:[] };
  const QUIZ_KEY = 'bc_quiz_scope_v1';
  function quizScope(){
    const B = window.BC_QUIZ;
    let raw = null;
    try{ raw = JSON.parse(localStorage.getItem(QUIZ_KEY) || 'null'); }catch(e){}
    const subs = (raw && raw.subs && raw.subs.length) ? raw.subs : (B ? B.subs.slice() : []);
    const grades = (raw && raw.grades && raw.grades.length) ? raw.grades : (B ? B.grades.slice() : []);
    return { subs:subs, grades:grades };
  }
  function quizPool(){
    const B = window.BC_QUIZ;
    if(!B || !B.items || !B.items.length) return [];
    const sc = quizScope();
    return B.items.filter(function(x){
      return sc.subs.indexOf(B.subs[x[0]]) >= 0 && sc.grades.indexOf(B.grades[x[1]]) >= 0;
    });
  }
  function quizOpen(){
    if(S.over || S.phase !== 'roll') return;
    if(QI.asked >= QUIZ_MAX) return toast('这一回合最多答 ' + QUIZ_MAX + ' 题');
    const pool = quizPool();
    if(!pool.length) return toast('题库没加载出来，先直接开打');
    renderQuiz(pool[Math.floor(Math.random() * pool.length)]);
  }
  function renderQuiz(q){
    const B = window.BC_QUIZ, m = $('dlOver');
    const opts = q[4].map(function(t, k){
      return '<button class="qz-opt" data-k="' + k + '">' + '<i>' + 'ABCD'[k] + '</i>' + '<span>' + t + '</span></button>';
    }).join('');
    m.className = 'dl-over show';
    m.innerHTML = '<div class="dl-over-card qz"><span class="qz-step">第 ' + (QI.asked + 1) + '/' + QUIZ_MAX + ' 题 · 答对得 1 枚万能骰</span>' +
      '<b class="qz-topic">' + B.subs[q[0]] + ' · ' + B.grades[q[1]] + '</b>' +
      '<p class="qz-txt">' + q[3] + '</p>' +
      '<div class="qz-opts">' + opts + '</div>' +
      '<div class="qz-tail"><button class="qz-skip" id="dlQuizClose">不答了，直接开打</button></div></div>';
    $('dlQuizClose').onclick = function(){ m.className = 'dl-over'; m.innerHTML = ''; renderAll(); };
    m.querySelectorAll('.qz-opt').forEach(function(btn){
      btn.onclick = function(){
        const pick = +btn.dataset.k;
        let ok = pick === q[5];
        if(!ok && S.sides[0].oracle > 0){ S.sides[0].oracle -= 1; ok = true; log('玉衡 · 预知改判为答对'); }
        if(ok){
          QI.right++; QI.asked++;
          bumpQuest('quiz');
          if(window.__DAILY) window.__DAILY.bump('q', 1);
          if(S.stat){ S.stat.quizA = (S.stat.quizA || 0) + 1; S.stat.quizR = (S.stat.quizR || 0) + 1; }
          S.sides[0].dice.push({ el: 'omni' });
          snd('chime');
        } else {
          QI.asked++; snd('warn');
          if(S.stat) S.stat.quizA = (S.stat.quizA || 0) + 1;
        }
        m.querySelectorAll('.qz-opt').forEach(function(b){
          const k = +b.dataset.k;
          if(k === pick) b.classList.add(ok ? 'right' : 'wrong');   // 只标自己选的那项，不揭答案、不给解析
          b.disabled = true;
        });
        const tip = document.createElement('div');
        tip.className = 'qz-tip ' + (ok ? 'ok' : 'no');
        tip.textContent = ok ? '答对 · +1 枚万能骰' : '答错 · 本题不给骰子';
        m.querySelector('.dl-over-card').appendChild(tip);
        renderAll();
        const nextLab = (ok ? '答对 +1 万能骰' : '答错') + ' · ' + (QI.asked < QUIZ_MAX ? '继续' : '答完了');
        const tail = m.querySelector('.qz-tail');
        tail.innerHTML = '<button class="qz-next" id="dlQuizNext">' + (QI.asked < QUIZ_MAX ? '下一题' : '收下，开打') + '</button>';
        $('dlQuizNext').onclick = function(){
          if(QI.asked >= QUIZ_MAX){ m.className = 'dl-over'; m.innerHTML = ''; renderAll(); return; }
          const pool = quizPool();
          if(!pool.length){ m.className = 'dl-over'; m.innerHTML = ''; renderAll(); return; }
          renderQuiz(pool[Math.floor(Math.random() * pool.length)]);
        };
        log(nextLab);
      };
    });
  }

  function showHelp(){
    const rows = REACT.map(function(r){ return '<tr><td>' + r.id + '</td><td>' + (r.b === 'any' ? EL[r.a] + ' + 任意附着' : EL[r.a] + ' + ' + EL[r.b]) + '</td><td>' + r.tip + '</td></tr>'; }).join('');
    const m = document.getElementById('dlOver');
    m.className = 'dl-over show';
    m.innerHTML = '<div class="dl-over-card help"><b class="tt">怎么玩</b>' +
      '<ol>' +
      '<li>双方各 3 张角色牌，只有「出战」的那张能出手，也只能被打；单张被击倒不算输，三张全倒才算输。<b>点任意一张角色牌（敌我都行）能看它的技能全文。</b></li>' +
      '<li>每回合先投 <b>3 枚</b>元素骰（至少 1 枚与出战同色），可重投一次；骰子回合结束不保留。</li>' +
      '<li>投骰阶段点「答题」：最多答 <b>3 题</b>，答对 1 题多拿 <b>1 枚万能骰</b>，答错不给。万能骰能当任何元素用，凑「3 同色」就靠它。</li>' +
      '<li>普通攻击 1 同色 + 2 任意（伤害 2）；技能 3 同色（伤害 3~5，星级越高越疼）；切换出战 1 枚任意骰。</li>' +
      '<li><b>5★ 的 34 张各带一个专属机制，没有两张是同一套打法</b>：吸血回血、流星天罚、拖进深海、海龙卷卷人、酒意层数、剑意斩杀、星痕引爆、割圆叠伤、共鸣翻倍、玉衡预知、圣盾反击、护盾化作伤害、余烬引爆、偷弃手牌……4★ 里撒旦、樱花九尾、神灯、美杜莎、祖冲之、青龙、独角兽、图灵、伊卡洛斯、雷鸣骑士也各有专属；其余 3★／4★ 是「伤害 + 本元素效果」的通用招式。普攻或技能各攒 1 点充能，满 2 点（5★ 3 点）后<b>同一个技能键自动变强化版</b>。</li>' +
      '<li>带专属机制的效果会在战报里写明（吸血、天罚、封印、断弦、停机……），卡面上也会挂状态角标（酒意、剑意、余烬、星痕、圣盾、石化、封印、漩涡）。</li>' +
      '<li>附着：火焰、冰霜、雷电、自然的攻击会给目标挂上同元素附着，换成另一种元素打上去就触发反应；机械不附着也不参与反应；神圣与暗影不附着，但打在已有附着的目标上照样触发。</li>' +
      '<li>元素克制（单向环）：火焰克自然、自然克冰霜、冰霜克雷电、雷电克机械、机械克火焰，神圣与暗影互克；克制伤害 +2，被克伤害 −1。</li>' +
      '<li>机械牌任何元素打它都是平伤，也不会被挂附着，只算克制与护盾。</li>' +
      '<li>打完技能或换人算战斗行动，轮到对手；打事件牌、支援牌、元素调和是快速行动，还能继续动。</li>' +
      '<li>先宣布结束的一方，下回合先手；每回合结束双方各抽 2 张。</li>' +
      '<li>对方 3 张角色牌全被击倒即获胜。</li>' +
      '</ol>' +
      '<table class="dl-react-tb"><tr><th>反应</th><th>元素组合</th><th>效果</th></tr>' + rows + '</table>' +
      '<p class="dl-note">雷电 + 自然、冰霜 + 自然 不反应；机械不参与任何反应。</p>' +
      '<div class="dl-over-btns"><button id="dlHelpClose">知道了</button></div></div>';
    document.getElementById('dlHelpClose').onclick = function(){ m.className = 'dl-over'; };
  }

  /* ---------------- 入口 ---------------- */
  let PLAYER_LIST = null, PLAYER_HERO_ID = null;

  function startDuel(list, tut, heroId){
    try{ DSFX.warm(); }catch(e){}
    PLAYER_LIST = list || null;
    PLAYER_HERO_ID = heroId || null;
    const app = document.getElementById('app');
    if(app) app.classList.add('dl-off');
    const shell = document.getElementById('shell');
    if(shell) shell.classList.add('hide');
    build();
    HOST.classList.add('show');
    const mine = pickMyHeroes(list, heroId);
    S = { round:0, phase:'roll', turn:0, over:false, firstSide:0, firstToEnd:null,
          stat:{ dmg:0, taken:0, react:0, cards:0, skills:0 },
          sides:[mkSide(0, mine), mkSide(1, pickFoeHeroes())], selDice:[], meld:false, logs:[] };
    document.getElementById('dlOver').className = 'dl-over';
    if(!window.__dlDog){
      window.__dlDog = setInterval(function(){
        if(!S || S.over) return;
        if(S.phase === 'act' && S.turn === 1 && !aiTimer) aiPoke();
      }, 1200);
    }
    [0, 1].forEach(function(side){ drawN(side, 5); });
    log('对局开始：你有 3 张角色牌，先把对面三张全部击倒就赢');
    S.round = 0;
    endPhaseInit();
    if(tut){ setTimeout(showHelp, 420); }
  }

  function endPhaseInit(){
    // 首回合不抽牌、不结算支援，直接进入投掷
    S.phase = 'roll';
    S.rerolled = false;
    [0, 1].forEach(function(side){ rollDice(side); });
    S.round = 1;
    S.firstSide = 0;
    S.turn = 0;
    rollQuest();
    aiReroll();
    renderAll();
    banner('第 1 回合', '你 先 手');
  }

  if(B){
    B.startBattle = startDuel;
    window.__DUEL = {
      get state(){ return S; },
      startDuel: startDuel,
      useSkill: useSkill,
      render: renderAll,
      mech: MECH,
      react: REACT,
      reactOf: reactOf,
      cards: DECK_CARDS
    };
  }
})();
