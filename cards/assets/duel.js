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
  const ROLL_N = 3, QUIZ_MAX = 3;	// 每回合基础骰 3 枚；答题最多再拿 3 枚万能骰

  function snd(k){ try{ if(SFX) SFX.play(k); }catch(e){} }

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
  let HOST = null;

  function mkChar(h, side){
    const star = h.star | 0;
    return {
      hero: h, name: h.name, el: h.el, art: (h.art || (B.ART_NUM && B.ART_NUM[h.id]) || 0), star: star,
      maxHp: star >= 5 ? 14 : 13, hp: star >= 5 ? 14 : 13,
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
    const s = S.sides[side];
    const n = ROLL_N - (s.less || 0);
    s.less = 0;
    s.dice = [];
    for(let i = 0; i < n; i++) s.dice.push({ el: ELS[Math.floor(Math.random() * ELS.length)] });
    s.support.forEach(function(c){ if(c.dice) s.dice.push({ el: c.dice }); });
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
    let dmg = amount;
    if(!opt.pierce && !opt.plain) dmg += damageBuff(fromSide) + (S.sides[fromSide].aura || 0);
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
    num(toSide, idx, '-' + dmg, dmg >= 4 ? 'big' : '');
    if(counter > 0) log('元素克制 · ' + EL[el] + ' 克 ' + EL[ch.el] + '（伤害 +' + COUNTER_DMG + '）');
    else if(counter < 0) log('被克制 · ' + EL[ch.el] + ' 克 ' + EL[el] + '（伤害 ' + COUNTERED_DMG + '）');
    if(react){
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
      (reward ? '<span class="dl-reward">金币 +' + reward + '</span>' : '') +
      '<span>共 ' + S.round + ' 回合</span>' +
      '<div class="dl-over-btns"><button id="dlAgain">再来一局</button><button id="dlQuit">返回大厅</button></div></div>';
    document.getElementById('dlAgain').onclick = function(){ m.className = 'dl-over'; B.startBattle(PLAYER_LIST, false, PLAYER_HERO_ID); };
    document.getElementById('dlQuit').onclick = function(){ location.href = '../'; };
  }

  /* ---------------- 技能 ---------------- */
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

  function skillDmg(ch, kind){
    if(kind === 'atk') return 2;
    if(ch.sk) return kind === 'skill' ? ch.sk.d : ch.sk.bd;
    if(kind === 'skill') return ch.star >= 5 ? 4 : 3;
    return ch.star >= 5 ? 7 : 6;
  }

  function canUse(side, idx, kind){
    const s = S.sides[side], ch = s.chars[idx];
    if(!ch || ch.down || S.over) return false;
    if(S.phase !== 'act' || S.turn !== side || side !== 0) return false;
    if(ch.frozen) return false;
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
    const dmg = skillDmg(ch, kind);
    ch.charge = kind === 'atk' || kind === 'skill' ? Math.min(ch.max, ch.charge + 1) : 0;
    snd(kind === 'burst' ? 'boom' : 'swing');
    log((side ? '对手' : '你') + '的' + ch.name + '用' + (kind === 'atk' ? '普通攻击' : kind === 'skill' ? ('技能「' + (ch.sk ? ch.sk.n : '技能') + '」') : ('强化「' + (ch.sk ? ch.sk.n : '技能') + '」')));
    hit(side, 1 - side, S.sides[1 - side].active, dmg, ch.el, { kind:kind, pierce:pierce });
    if(S.over) return true;
    // 英雄独有技能效果（每张卡的技能都不一样）
    if(!S.over && ch.sk && kind !== 'atk'){
      applySkillFx(side, 1 - side, S.sides[1 - side].active, skfx, ch);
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
    if(S.phase !== 'act' || S.turn !== side) return false;
    if(!payAny(side, 1)){ toast('切换需要 1 枚任意骰'); return false; }
    s.active = idx; snd('pop');
    log((side ? '对手' : '你') + '换上了' + ch.name);
    renderAll();
    afterAction(side);
    return true;
  }

  function afterAction(side){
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
    drawN(0, 2); drawN(1, 2);
    [0, 1].forEach(function(side){
      const s = S.sides[side];
      s.chars.forEach(function(c){ c.frozen = false; c.dmgDown = 0; c.buff = 0; });
      s.aura = 0; s.ended = false;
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
    }, 520);
  }
  function playableCards(side){
    const s = S.sides[side];
    return s.hand.filter(function(c){ return s.dice.length >= c.cost; });
  }
  function aiStep(){
    if(!S || S.over || S.phase !== 'act' || S.turn !== 1) return;
    S.aiTries = (S.aiTries || 0) + 1;
    if(S.aiTries > 8){ S.aiTries = 0; endRound(1); return; }
    const me = S.sides[1], foe = S.sides[0];
    const ch = me.chars[me.active];
    const t = foe.chars[foe.active];
    if(!ch || ch.down){ endRound(1); return; }
    const foeAttached = t && t.attached;
    const canSkill = !ch.frozen && canPay(1, ch.el, 3, 0);
    const canBurst = canSkill && ch.charge >= ch.max;
    const canAtk = !ch.frozen && canPay(1, ch.el, 1, 2);
    const reactBonus = foeAttached ? (reactOf(ch.el, foeAttached) || null) : null;
    if(canBurst){ useSkill(1, 'burst'); return; }
    if(canSkill && (reactBonus || Math.random() < 0.55)){ useSkill(1, 'skill'); return; }
    if(canAtk){ useSkill(1, 'atk'); return; }
    const cards = playableCards(1).filter(function(c){ return c.type === 'event' || (c.type === 'support' && me.support.length < 4); });
    if(cards.length && Math.random() < 0.6){
      const c = cards[Math.floor(Math.random() * cards.length)];
      playCard(1, me.hand.indexOf(c));
      return;
    }
    if(ch.hp <= 4){
      const alt = firstAlive(1, me.active);
      if(alt >= 0 && me.chars[alt].hp > ch.hp + 3 && me.dice.length >= 1){ switchActive(1, alt); aiPoke(); return; }
    }
    endRound(1);
  }

  /* ---------------- 出牌 ---------------- */
  function playCard(side, idx){
    if(S.over || S.phase !== 'act' || S.turn !== side) return false;
    const s = S.sides[side], c = s.hand[idx];
    if(!c) return false;
    if(c.type === 'support' && s.support.length >= 4){ toast('支援区最多 4 张'); return false; }
    if(s.dice.length < c.cost){ toast('骰子不够'); return false; }
    if(!payAny(side, c.cost)) return false;
    s.hand.splice(idx, 1);
    snd('play');
    log((side ? '对手' : '你') + '打出' + c.name);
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

  function diceHtml(side, small){
    const s = S.sides[side];
    return s.dice.map(function(d, i){
      const sel = side === 0 && S.phase === 'roll' && S.selDice.indexOf(i) >= 0;
      const el = d.el === 'omni' ? 'omni' : d.el;
      return '<div class="dd ' + (small ? 'sm ' : '') + (sel ? 'sel ' : '') + 'el-' + el + '" data-i="' + i + '" style="--c:' + (EL_DOT[el] || '#caa14a') + '">' +
        '<span>' + (d.el === 'omni' ? '万' : EL[d.el].slice(0, 1)) + '</span></div>';
    }).join('');
  }

  function handHtml(){
    const s = S.sides[0];
    return s.hand.map(function(c, i){
      const zoneFull = c.type === 'support' && s.support.length >= 4;
      const can = s.dice.length >= c.cost && !zoneFull && S.phase === 'act' && S.turn === 0;
      return '<div class="dcard ' + (can ? 'can ' : '') + (S.meld ? 'meld ' : '') + 't-' + c.type + '" data-i="' + i + '" title="' + esc(c.desc) + '">' +
        '<b>' + c.cost + '</b>' +
        '<span class="dc-name">' + esc(c.name) + '</span>' +
        '<i class="dc-type">' + (c.type === 'event' ? '事件' : (zoneFull ? '支援·区满' : '支援')) + '</i>' +
      '</div>';
    }).join('');
  }

  function supHtml(side){
    return S.sides[side].support.map(function(c){ return '<span class="sup" title="' + esc(c.desc) + '">' + c.name + '</span>'; }).join('') || '<span class="sup none">空</span>';
  }

  function skillBtns(){
    const s = S.sides[0], i = s.active, ch = s.chars[i];
    if(!ch) return '';
    const cost = function(kind){
      const c = costOfSkill(kind, ch);
      return c.n1 + '同色' + (c.nAny ? '+' + c.nAny : '');
    };
    const full = ch.charge >= ch.max;
    const atkOk = canUse(0, i, 'atk'), skOk = canUse(0, i, 'skill');
    const canSwitch = S.phase === 'act' && S.turn === 0 && S.sides[0].dice.length >= 1;
    return '<button class="sk ' + (atkOk ? '' : 'off') + '" data-k="atk"><b>普通攻击</b><i>' + cost('atk') + '</i></button>' +
      '<button class="sk ' + (skOk ? '' : 'off') + (full ? ' boost' : '') + '" data-k="skill">' +
        '<em>' + ch.charge + '/' + ch.max + '</em><b class="sk-name">' + esc(ch.sk ? ch.sk.n : '技能') + '</b><i>' + (full ? '3 同色 · 强化' : cost('skill')) + '</i></button>' +
      '<button class="sk sw ' + (canSwitch ? '' : 'off') + '" data-k="switch"><b>切换</b><i>1 任意</i></button>';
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
    $('dlRound').textContent = '第 ' + S.round + ' 回合';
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
      qbtn.textContent = '答题 ' + QI.asked + '/' + QUIZ_MAX + (QI.asked >= QUIZ_MAX ? ' 已答完' : ' +万能骰');
    }
    $('dlMeld').className = 'dl-tool' + (S.meld ? ' on' : '');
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
    $('dlHint').textContent = hint;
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
        '<button class="dl-icon" id="dlBack" title="返回大厅">←</button>',
        '<div class="dl-title"><b>百卡乱斗</b><i id="dlRound">第 1 回合</i></div>',
        '<span class="dl-phase" id="dlPhase">投掷阶段</span>',
        '<button class="dl-icon" id="dlHelp" title="规则">?</button>',
        '<button class="dl-icon wide" id="dlRestart">重开</button>',
      '</header>',
      '<div class="dl-arena">',
        '<section class="dl-side foe">',
          '<div class="dl-chars" id="dlFoeChars"></div>',
          '<div class="dl-band"><span class="dl-dice-mini" id="dlFoeDice"></span><span class="dl-meta" id="dlFoeMeta">手牌 5 · 牌库 25</span><span class="dl-sups" id="dlFoeSup"></span></div>',
        '</section>',
        '<section class="dl-mid">',
          '<div class="dl-core"><b id="dlCoreRound">1</b><i>回合</i><span id="dlCoreDeck">牌库 25 · 25</span></div>',
          '<div class="dl-log" id="dlLog"></div>',
          '<div class="dl-react" id="dlReact">反应</div>',
        '</section>',
        '<section class="dl-side mine">',
          '<div class="dl-chars" id="dlMyChars"></div>',
          '<div class="dl-band"><span class="dl-sups" id="dlMySup"></span><span class="dl-meta" id="dlMyMeta">手牌 5 · 牌库 25</span></div>',
          '<div class="dl-dicewrap"><div class="dl-dice" id="dlDice"></div>',
            '<div class="dl-rollbtns"><button id="dlQuiz" class="dl-mini quiz">答题 0/3</button><button id="dlRoll" class="dl-mini">重投</button><button id="dlGo" class="dl-mini go">开始行动</button></div>',
          '</div>',
          '<div class="dl-hand" id="dlHand"></div>',
          '<div class="dl-foot"><div class="dl-skills" id="dlSkills"></div></div>',
          '<div class="dl-tools"><span class="dl-hint" id="dlHint"></span>',
            '<button class="dl-tool" id="dlMeld">调和</button>',
            '<button class="dl-end" id="dlEnd">结束回合</button></div>',
        '</section>',
        '<div class="dl-mask" id="dlMask"><span>对手行动中…</span></div>',
      '</div>',
      '<div class="dl-banner" id="dlBanner"></div>',
      '<div class="dl-toast" id="dlToast"></div>',
      '<div class="dl-over" id="dlOver"></div>'
    ].join('');
    document.body.appendChild(d);
    HOST = d;
    bind();
    return d;
  }

  function bind(){
    $('dlBack').onclick = function(){ location.href = '../'; };
    $('dlRestart').onclick = function(){ B.startBattle(PLAYER_LIST, false, PLAYER_HERO_ID); };
    $('dlHelp').onclick = showHelp;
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
      snd('draw');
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
      if(S.phase !== 'act' || S.turn !== 0) return;
      const i = +t.dataset.i;
      if(S.meld){ S.meld = false; meldCard(0, i); return; }
      playCard(0, i);
    };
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
      '<div class="skc-name">技能 · ' + esc(sk ? sk.n : '通用') + '</div>' +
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
        const pick = +btn.dataset.k, ok = pick === q[5];
        if(ok){
          QI.right++; QI.asked++;
          S.sides[0].dice.push({ el: 'omni' });
          snd('chime');
        } else { QI.asked++; snd('warn'); }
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
      '<li>普通攻击 1 同色 + 2 任意（伤害 2）；技能 3 同色（伤害 3，5★ 4）；切换出战 1 枚任意骰。</li>' +
      '<li>每张英雄卡的技能都不一样（技能键上写的就是它的名字）：伤害、定身、护盾、抽牌、破防、处决……同星级也各有各的打法。普攻或技能各攒 1 点充能，满 2 点（5★ 3 点）后<b>同一个技能键自动变强化版</b>，充能清零。</li>' +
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
    aiReroll();
    renderAll();
    banner('第 1 回合', '你 先 手');
  }

  if(B){
    B.startBattle = startDuel;
    window.__DUEL = {
      get state(){ return S; },
      startDuel: startDuel,
      react: REACT,
      reactOf: reactOf,
      cards: DECK_CARDS
    };
  }
})();
