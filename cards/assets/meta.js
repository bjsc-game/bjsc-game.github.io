/* 百卡乱斗 · 游戏外壳（v6）
   首页 / 卡包抽卡 / 商城 / 图鉴 / 组卡 / 星尘熔铸
   存档走 localStorage: bc_meta_v1。对战规则与 AI 完全在 app.js，外壳只负责"打之前"和"打完给钱"。 */
(function(){
"use strict";

const B = window.__BC;
if(!B){ return; }

const CARDS = B.HEROES;
const HERO = {};
CARDS.forEach(function(h){ HERO[h.id] = h; });

/* v78 图标库：按键一律「图标 + 文字」，不再拿一个字当图形用。
   线性描边风（1.9 stroke、圆头），颜色吃 currentColor，尺寸跟字号。 */
const ICO_PATH = {
  back:  '<path d="M15 4.8 7.6 12 15 19.2"/><path d="M7.6 12h11"/>',
  close: '<path d="M6.6 6.6 17.4 17.4"/><path d="M17.4 6.6 6.6 17.4"/>',
  help:  '<circle cx="12" cy="12" r="8.6"/><path d="M9.5 9.4c.25-1.55 1.3-2.35 2.75-2.35 1.5 0 2.6.95 2.6 2.3 0 1.55-1.85 2-2.5 3.1-.2.35-.3.8-.3 1.35"/><circle cx="12" cy="17" r=".95" fill="currentColor" stroke="none"/>',
  again: '<path d="M19.4 12a7.4 7.4 0 1 1-2.4-5.45"/><path d="M19.6 4.4v4.6h-4.6"/>',
  sword: '<path d="M12 20.4V9.4"/><path d="M12 3.4l3.5 6h-7z"/><path d="M7.8 20.4h8.4"/>',
  star:  '<path d="M12 3.2 14.3 9.7 20.8 12 14.3 14.3 12 20.8 9.7 14.3 3.2 12 9.7 9.7z"/>',
  swap:  '<path d="M3.8 7.6h12.4"/><path d="M13.4 4.4 16.6 7.6l-3.2 3.2"/><path d="M20.2 16.4H7.8"/><path d="M10.6 13.2 7.4 16.4l3.2 3.2"/>',
  quiz:  '<rect x="3.6" y="3.6" width="16.8" height="16.8" rx="4.4"/><path d="M9.4 9.6c.2-1.3 1.15-2 2.5-2 1.35 0 2.35.8 2.35 1.95 0 1.35-1.6 1.7-2.15 2.65-.15.3-.25.7-.25 1.1"/><circle cx="12" cy="16.4" r=".9" fill="currentColor" stroke="none"/>',
  go:    '<path d="M7.4 4.8 18.2 12 7.4 19.2z" fill="currentColor" stroke="none"/>',
  meld:  '<path d="M6.4 9.3A6.1 6.1 0 0 1 18.1 8"/><path d="M18.4 3.8V8h-4.2"/><path d="M17.6 14.7A6.1 6.1 0 0 1 5.9 16"/><path d="M5.6 20.2V16h4.2"/>',
  flag:  '<path d="M5.8 3.6v16.8"/><path d="M5.8 5.2h11.6l-2.5 3.6 2.5 3.6H5.8z"/>',
  check: '<path d="M5 12.6 9.4 17 19 6.8"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.2V12l3.3 2"/>',
  scope: '<path d="M6.2 3.4h8.2L19 8v12.6H6.2z"/><path d="M14.4 3.4v4.8H19"/><path d="M9 12.6h6.2M9 16h4.2"/>',
  spark: '<path d="M12 2.6l2.3 6.5 6.5 2.3-6.5 2.3L12 20.2l-2.3-6.5L3.2 11.4l6.5-2.3z"/><circle cx="18.6" cy="5" r="1.1" fill="currentColor" stroke="none"/>',
  coin:  '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4v9.2"/><path d="M14.6 9.4h-3.2a1.75 1.75 0 0 0 0 3.5h1.4a1.75 1.75 0 0 1 0 3.5H9.4"/>',
  lock:  '<rect x="5.2" y="10.2" width="13.6" height="9.6" rx="2.6"/><path d="M8.4 10.2V7.9a3.6 3.6 0 0 1 7.2 0v2.3"/>',
  arrow: '<path d="M6 12h10.4"/><path d="M12.6 7.6 17 12l-4.4 4.4"/>',
  dice:  '<rect x="3.8" y="3.8" width="16.4" height="16.4" rx="4.2"/><circle cx="8.6" cy="8.6" r="1.15" fill="currentColor" stroke="none"/><circle cx="15.4" cy="8.6" r="1.15" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none"/><circle cx="8.6" cy="15.4" r="1.15" fill="currentColor" stroke="none"/><circle cx="15.4" cy="15.4" r="1.15" fill="currentColor" stroke="none"/>',
  deck:  '<path d="M8 3.8h8a2 2 0 0 1 2 2v10.4"/><rect x="4" y="7.4" width="9.6" height="12.8" rx="2"/><path d="M6.6 11.4h4.4M6.6 14.6h2.8"/>',
  pack:  '<rect x="6.4" y="3.4" width="11.2" height="17.2" rx="2.2"/><path d="M6.4 7.6h11.2" stroke-dasharray="1.8 1.7"/><path d="M12 11.6l1.2 2.4 2.6.4-1.9 1.9.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.9 2.6-.4z"/>',
  shop:  '<path d="M4.6 9h14.8l-1.2 9.7a2 2 0 0 1-2 1.8H7.8a2 2 0 0 1-2-1.8L4.6 9z"/><path d="M8.6 9V6.9a3.4 3.4 0 0 1 6.8 0V9"/>',
  book:  '<path d="M12 6.4C10.3 5 8.2 4.4 5.6 4.4v13.2c2.6 0 4.7.6 6.4 2 1.7-1.4 3.8-2 6.4-2V4.4c-2.6 0-4.7.6-6.4 2z"/><path d="M12 6.4v13.2"/>',
  sound: '<path d="M4 9.2h2.8L11 5.6v12.8L6.8 14.8H4z"/><path d="M14.4 8.6c1.5 1.2 1.5 5.2 0 6.4"/><path d="M17.2 6.5c2.6 2 2.6 9 0 11"/>'
};
window.BCI = function(n, extra){
  const d = ICO_PATH[n];
  if(!d) return '';
  return '<svg class="bci ' + (extra || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
};
const I = window.BCI;

/* v21 开包音效：六段成品素材（塑料撕裂 / 两半飞开气流 / R·SR·SSR·UR 四档爆光）
   走 WebAudio 解码播放，和画面同一条时间线；素材在 assets/pack/snd/。 */
const PK_SND = (function(){
  const FILE = { rip:"rip", swoosh:"swoosh", R:"burst-r", SR:"burst-sr", SSR:"burst-ssr", UR:"burst-ur" };
  const SND_V = 30;                       /* 换素材时和 index.html 的 ?v= 一起递增，绕过 CDN 缓存 */
  let ctx = null, out = null, buf = {}, loading = false, rec = null, chunks = [];
  function ac(){
    if(ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return null;
    try{ ctx = new AC(); }catch(e){ ctx = null; return null; }
    out = ctx.createGain();
    out.gain.value = .85;
    out.connect(ctx.destination);
    return ctx;
  }
  function load(){
    const c = ac(); if(!c || loading) return;
    loading = true;
    Object.keys(FILE).forEach(function(k){
      fetch("assets/pack/snd/" + FILE[k] + ".mp3?v=" + SND_V).then(function(r){
        if(!r.ok) throw new Error("404 " + FILE[k]);
        return r.arrayBuffer();
      }).then(function(ab){
        return new Promise(function(res, rej){ c.decodeAudioData(ab, res, rej); });
      }).then(function(b){ buf[k] = b; }).catch(function(){});
    });
  }
  function play(k, opt){
    try{ if(!B.SFX.isOn()) return; }catch(e){ return; }
    const c = ac(); if(!c || !buf[k]) return;
    if(c.state === "suspended"){ try{ c.resume(); }catch(e){} }
    const s = c.createBufferSource();
    s.buffer = buf[k];
    s.playbackRate.value = 1 + (Math.random() * .03 - .015);
    const g = c.createGain();
    g.gain.value = (opt && opt.gain != null) ? opt.gain : 1;
    s.connect(g); g.connect(out);
    s.start((opt && opt.at) ? c.currentTime + opt.at : 0);
  }
  /* 供线上录屏把页面真实音轨抓下来（MediaRecorder 接在同一个总线出口上） */
  function recStart(){
    const c = ac(); if(!c || rec) return false;
    const dest = c.createMediaStreamDestination();
    out.connect(dest);
    chunks = [];
    rec = new MediaRecorder(dest.stream, { mimeType:"audio/webm" });
    rec.ondataavailable = function(e){ if(e.data && e.data.size) chunks.push(e.data); };
    rec._dest = dest;
    rec.start(200);
    return true;
  }
  function recStop(){
    return new Promise(function(res){
      if(!rec){ res(""); return; }
      const r = rec; rec = null;
      r.onstop = function(){
        try{ out.disconnect(r._dest); }catch(e){}
        const fr = new FileReader();
        fr.onload = function(){ res(String(fr.result).split(",")[1] || ""); };
        fr.readAsDataURL(new Blob(chunks, { type:"audio/webm" }));
      };
      try{ r.stop(); }catch(e){ res(""); }
    });
  }
  return { load:load, play:play, recStart:recStart, recStop:recStop, ready:function(){ return Object.keys(buf).length; } };
})();

const KEY = "bc_meta_v1";
const SIZE = 30;                            // 牌组张数
const MAXCOPY = {3:2, 4:2, 5:1};            // 五星是"传说"，只能带 1 张
const PRICE = {normal:150, epic:450};       // 卡包价格（金币）
const CRAFT = {3:100, 4:400, 5:1200};       // 星尘熔铸价
const DUST  = {3:30, 4:80, 5:250};          // 重复卡自动转化
const NEWGIFT = {gold:800, dust:200, packs:{normal:1, epic:0}};
const QUIZ_KEY = "bc_quiz_scope_v1";       // 出题范围：{subs:[科目], grades:[年级]}
const EL_ORDER = ["fire","water","nature","lightning","mech","heaven","dream"];
const EL_CN = B.EL_CN;

/* ---------- 小工具 ---------- */
function $(id){ return document.getElementById(id); }
function shuffle(a){
  for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); const t=a[i]; a[i]=a[j]; a[j]=t; }
  return a;
}
function costOf(h){ return B.derive(h).cost; }
function capOf(h){ return MAXCOPY[h.star] || 2; }
function owned(id){ return S.coll[id]|0; }
function deckCount(id){ let n=0; for(let i=0;i<S.deck.length;i++) if(S.deck[i]===id) n++; return n; }
function ownedTotal(){ let n=0; for(const k in S.coll) if(S.coll[k]>0) n++; return n; }

/* ---------- 出题范围（战前答题用，app.js 每回合按这个抽题） ---------- */
function quizBank(){ return window.BC_QUIZ || null; }
function quizScope(){
  const B = quizBank();
  let raw = null;
  try{ raw = JSON.parse(localStorage.getItem(QUIZ_KEY) || "null"); }catch(e){}
  if(!B) return { subs:[], grades:[] };
  const subs = (raw && raw.subs && raw.subs.length) ? raw.subs.filter(function(x){ return B.subs.indexOf(x) >= 0; }) : B.subs.slice();
  const grades = (raw && raw.grades && raw.grades.length) ? raw.grades.filter(function(x){ return B.grades.indexOf(x) >= 0; }) : B.grades.slice();
  return { subs: subs.length ? subs : B.subs.slice(), grades: grades.length ? grades : B.grades.slice() };
}
function saveQuizScope(sc){
  try{ localStorage.setItem(QUIZ_KEY, JSON.stringify(sc)); }catch(e){}
}
function quizCount(sc){
  const B = quizBank();
  if(!B) return 0;
  return B.items.filter(function(x){
    return sc.subs.indexOf(B.subs[x[0]]) >= 0 && sc.grades.indexOf(B.grades[x[1]]) >= 0;
  }).length;
}
function scopeText(sc){
  const B = quizBank();
  if(!B) return "出题范围：题库未加载";
  const s = sc.subs.length === B.subs.length ? "全部科目" : sc.subs.join(" · ");
  const g = sc.grades.length === B.grades.length ? "全部年级" : sc.grades.map(function(x){ return x.replace("上册",""); }).join(" · ");
  return "出题范围：" + s + "｜" + g;
}
function renderScope(){
  const el = $("shScopeTxt");
  if(el) el.textContent = scopeText(quizScope());
}

/* ---------- 英雄（一人一技能，技能花行动力，每回合一次） ---------- */
const HEROES_UI = B.HERO_LIST || [];
const DEFAULT_HERO = HEROES_UI.length ? HEROES_UI[0].id : "yanxin";

function heroInfo(id){
  for(let i=0;i<HEROES_UI.length;i++) if(HEROES_UI[i].id === id) return HEROES_UI[i];
  return HEROES_UI[0] || null;
}
function myHero(){
  const id = S && S.hero ? S.hero : DEFAULT_HERO;
  const h = heroInfo(id);
  if(h && S && S.hero !== h.id){ S.hero = h.id; save(); }   // 老存档里的英雄 id 已下线就回落到池子里第一位
  return h;
}
function heroSrc(h){ return h ? "../bjsc/art/" + h.art + ".webp" : ""; }

function renderHeroChip(){
  const h = myHero();
  if(!h){ return; }
  const img = $("shHeroImg");
  if(img && img.dataset.art !== String(h.art)){
    img.dataset.art = String(h.art);
    img.src = heroSrc(h);
  }
  if($("shHeroName")) $("shHeroName").textContent = h.name;
  if($("shHeroSkill")) $("shHeroSkill").textContent = h.skill.name;
}

let heroFilter = "all";
function renderHeroPicker(){
  const cur = myHero();
  const list = HEROES_UI.filter(function(h){ return heroFilter === "all" || h.el === heroFilter; });
  const elChip = function(k, txt){
    return '<button class="hf-chip' + (heroFilter === k ? ' on' : '') + '" data-elf="' + k + '">' + txt + '</button>';
  };
  $("shSheetBody").innerHTML =
    '<p class="sh-note">队长用的就是你《边境守城》里的英雄，<b>' + HEROES_UI.length + ' 位全都能上</b>，名字、立绘、元素全照原样。队长会排在出战三张角色牌的第一位，元素决定它的骰子、技能和能打出的元素反应。</p>' +
    '<div class="hero-filter">' + elChip("all", "全部") + EL_ORDER.map(function(e){ return elChip(e, EL_CN[e]); }).join("") + '</div>' +
    '<div class="hero-grid">' + list.map(function(h){
      return '<div class="hero-card el-' + h.el + (cur && cur.id === h.id ? ' on' : '') + '" data-hero="' + h.id + '">' +
          '<div class="hc-face"><img src="' + heroSrc(h) + '" alt="" loading="lazy" onerror="(__BC&&__BC.artRetry?__BC.artRetry(this):this.remove())"><span class="hc-el">' + EL_CN[h.el] + '</span><span class="hc-star">' + (h.star || 3) + '★</span></div>' +
          '<div class="hc-body">' +
            '<div class="hc-name">' + h.name + '</div>' +
            '<div class="hc-skill"><b>' + h.skill.name + '</b><i>3 同色</i></div>' +
            '<div class="hc-tx" title="' + ((window.BC_SKILLS || {})[h.id] ? window.BC_SKILLS[h.id].t : h.skill.txt) + '">' + ((window.BC_SKILLS || {})[h.id] ? window.BC_SKILLS[h.id].t : (h.skill.short || h.skill.txt)) + '</div>' +
          '</div>' +
          (cur && cur.id === h.id ? '<span class="hc-badge">使用中</span>' : '') +
        '</div>';
    }).join("") + '</div>' +
    '<p class="sh-note">选好就开始对战。对局里每张角色牌有普通攻击和一个技能（充能满自动强化），效果跟着它的元素走。</p>';
  Array.prototype.forEach.call(document.querySelectorAll("[data-elf]"), function(el){
    el.onclick = function(){ heroFilter = el.dataset.elf; renderHeroPicker(); };
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-hero]"), function(el){
    el.onclick = function(){
      S.hero = el.dataset.hero; save();
      renderHeroChip(); renderHeroPicker(); toast("已选择 " + heroInfo(S.hero).name);
    };
  });
}

/* ---------- 存档 ---------- */
let S = null;
function save(){ try{ localStorage.setItem(KEY, JSON.stringify(S)); }catch(e){} }

/* ---------- 每日任务（v74）---------- */
const DAILY_DEF = [
  { k:"g", n:1, t:"打 1 场对局", d:"胜、负、平都算，中途退出不算" },
  { k:"q", n:8, t:"答对 8 道题", d:"对局投骰阶段答对就计入" },
  { k:"r", n:3, t:"触发 3 次元素反应", d:"两种元素叠在同一目标上" }
];
const DAILY_GOLD = 40, DAILY_ALL_GOLD = 80, DAILY_ALL_DUST = 60;
function todayStr(){
  const d = new Date(), p = function(n){ return (n < 10 ? "0" : "") + n; };
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}
/* 跨天就整条重置；不做"昨天没领的保留"，避免刷旧任务 */
function dailyState(){
  const t = todayStr();
  if(!S.day || S.day.d !== t) S.day = { d:t, g:0, q:0, r:0, dg:0, dq:0, dr:0, all:0 };
  return S.day;
}
function dailyBump(k, n){
  if(!S) return;
  const st = dailyState();
  st[k] = (st[k]|0) + (n|0);
  const def = DAILY_DEF.filter(function(x){ return x.k === k; })[0];
  const flag = "d" + k;
  if(def && !st[flag] && st[k] >= def.n){
    st[flag] = 1;
    S.gold += DAILY_GOLD;
    toast("今日任务达成 · " + def.t + "　+" + DAILY_GOLD + " 金币");
  }
  if(!st.all && st.dg && st.dq && st.dr){
    st.all = 1;
    S.gold += DAILY_ALL_GOLD; S.dust += DAILY_ALL_DUST;
    setTimeout(function(){ toast("今日任务全清 · +" + DAILY_ALL_GOLD + " 金币 +" + DAILY_ALL_DUST + " 星尘"); }, 900);
  }
  save();
  try{ refreshWallet(); renderDailyChip(); }catch(e){}
}
function dailyDone(){
  const st = dailyState();
  return (st.dg ? 1 : 0) + (st.dq ? 1 : 0) + (st.dr ? 1 : 0);
}
function renderDailyChip(){
  const el = $("shDaily");
  if(!el) return;
  const n = dailyDone();
  el.innerHTML = '<b>任务 ' + n + '/3</b>' + (n >= 3 ? '<i>已清</i>' : (n ? '<i>差 ' + (3 - n) + ' 条</i>' : '<i>全清 +' + DAILY_ALL_GOLD + '</i>'));
  el.className = "sh-daily" + (n >= 3 ? " done" : (n ? " hot" : ""));
}
window.__DAILY = { bump: dailyBump, state: dailyState, done: dailyDone };

function starter(){
  const pick = function(st, n){
    const pool = shuffle(CARDS.filter(function(h){ return h.star === st; }));
    return pool.slice(0, n).map(function(h){ return h.id; });
  };
  const ids = pick(3, 10).concat(pick(4, 5)).concat(pick(5, 1));
  const coll = {};
  ids.forEach(function(id){ coll[id] = HERO[id].star === 5 ? 1 : 2; });
  const st = { v:1, gold:NEWGIFT.gold, dust:NEWGIFT.dust, coll:coll,
               packs:{ normal:NEWGIFT.packs.normal, epic:NEWGIFT.packs.epic },
               deck:[], games:0, wins:0, tutDone:0, gift:1, hero:DEFAULT_HERO,
               presets:[[], [], []], dshop:null, day:null, recent:[], history:[] };
  const keep = S; S = st; st.deck = autoFill(); S = keep;
  return st;
}

function load(){
  let raw = null;
  try{ raw = JSON.parse(localStorage.getItem(KEY) || "null"); }catch(e){}
  if(!raw || raw.v !== 1 || !raw.coll) return starter();
  raw.gold = Math.max(0, raw.gold|0);
  raw.dust = Math.max(0, raw.dust|0);
  raw.packs = raw.packs || { normal:0, epic:0 };
  raw.presets = (raw.presets && raw.presets.length === 3) ? raw.presets : [[], [], []];
  raw.dshop = raw.dshop || null;
  raw.day = raw.day || null;
  raw.recent = Array.isArray(raw.recent) ? raw.recent.filter(function(r){ return r && HERO[r.id]; }).slice(0, 40) : [];
  raw.history = Array.isArray(raw.history) ? raw.history.slice(0, 200) : [];
  raw.deck = (raw.deck || []).filter(function(id){ return HERO[id] && (raw.coll[id]|0) > 0; });
  if(!raw.hero || !HEROES_UI.some(function(h){ return h.id === raw.hero; })) raw.hero = DEFAULT_HERO;
  if(!raw.deck.length) raw.deck = autoFillFor(raw);
  return raw;
}

/* 自动配牌：先铺 1~5 费的目标曲线，再用剩下的补满 30 */
function autoFillFor(st){
  const want = {1:7, 2:8, 3:7, 4:5, 5:3};
  const used = {}, deck = [], byCost = {};
  for(const id in st.coll){
    if((st.coll[id]|0) <= 0) continue;
    const h = HERO[id]; if(!h) continue;
    const c = costOf(h); (byCost[c] = byCost[c] || []).push(id);
  }
  for(const c in byCost) shuffle(byCost[c]);
  const canUse = function(id){ return (st.coll[id]|0) > (used[id]|0) && (used[id]|0) < capOf(HERO[id]); };
  [1,2,3,4,5].forEach(function(c){
    const list = byCost[c] || [], target = want[c];
    let added = 0;
    while(added < target){
      let hit = null;
      for(let i=0;i<list.length;i++){ if(canUse(list[i])){ hit = list[i]; break; } }
      if(!hit) break;
      deck.push(hit); used[hit] = (used[hit]|0) + 1; added++;
    }
  });
  const all = shuffle(Object.keys(st.coll).filter(function(id){ return (st.coll[id]|0) > 0 && HERO[id]; }));
  let guard = 0;
  while(deck.length < SIZE && guard++ < 200){
    let hit = null;
    for(let i=0;i<all.length;i++){ if(canUse(all[i])){ hit = all[i]; break; } }
    if(!hit) break;
    deck.push(hit); used[hit] = (used[hit]|0) + 1;
  }
  return deck;
}
function autoFill(){ return autoFillFor(S); }

/* ---------- 牌组合法性 ---------- */
function deckValid(){
  if(S.deck.length !== SIZE) return "牌组要正好 " + SIZE + " 张（现在 " + S.deck.length + " 张）";
  const cnt = {};
  for(let i=0;i<S.deck.length;i++){
    const id = S.deck[i], h = HERO[id];
    if(!h) return "牌组里有无效卡";
    if(owned(id) <= 0) return "「" + h.name + "」还没抽到";
    cnt[id] = (cnt[id]|0) + 1;
    if(cnt[id] > capOf(h)) return "「" + h.name + "」最多带 " + capOf(h) + " 张";
    if(cnt[id] > owned(id)) return "「" + h.name + "」你只有 " + owned(id) + " 张";
  }
  return "";
}
function avgCost(){
  if(!S.deck.length) return 0;
  let s = 0;
  S.deck.forEach(function(id){ s += costOf(HERO[id]); });
  return s / S.deck.length;
}
function curve(){
  const c = {1:0,2:0,3:0,4:0,5:0};
  S.deck.forEach(function(id){ const k = Math.min(5, costOf(HERO[id])); c[k] = (c[k]|0) + 1; });
  return c;
}

/* ---------- 卡面 ---------- */
function face(h, opt){
  opt = opt || {};
  const d = B.derive(h);
  const kwId = B.EL_KW[h.el];
  const kw = kwId ? B.KW[kwId] : null;
  const tag = kw ? (kw.tag ? kw.tag(h.star >= 5 ? 2 : 1) : kw.name) : "";
  const frame = B.FRAME_EL[h.el];
  const n = B.ART_NUM[h.id];
  const src = n ? "../bjsc/art/" + n + ".webp" : "";
  const pic = src ? '<img class="pic" src="' + src + '" alt="" loading="lazy" onerror="(__BC&&__BC.artRetry?__BC.artRetry(this):this.remove())">' : "";
  const bgi = src ? '<img class="pic-bg" src="' + src + '" alt="" aria-hidden="true" onerror="(__BC&&__BC.artRetry?__BC.artRetry(this):this.remove())">' : "";
  /* v73：卡面直接挂技能名，图鉴里不用点开也能看出每张卡的机制 */
  const SK = window.BC_SKILLS;
  const sk = (opt.skill && SK && SK[h.id]) ? SK[h.id] : null;
  return '<div class="minion el-' + h.el + (opt.locked ? ' sh-locked' : '') + '" style="--cw:' + (opt.cw || 96) + 'px" data-hid="' + h.id + '" title="' + B.esc((kw ? kw.name + "：" + kw.text + "｜" : "") + EL_CN[h.el] + " · " + h.star + " 星") + '">' +
      '<div class="art"><b>' + (h.name || "?").charAt(0) + '</b>' + bgi + pic + '<span class="shade"></span>' +
        (sk ? '<span class="m-skill">' + B.esc(sk.n) + '</span>' : '') + '</div>' +
      '<div class="m-name">' + h.name + '</div>' +
      '<div class="cost">' + d.cost + '</div>' +
      '<div class="tags">' + (tag ? '<span class="kw">' + tag + '</span>' : '') + '</div>' +
      '<div class="m-foot"><span>' + EL_CN[h.el] + '</span>' + (opt.stars ? '<i class="m-stars">' + '★'.repeat(h.star) + '</i>' : '') + '</div>' +
      (frame ? '<img class="frame" src="assets/art/frame-' + frame + '.webp" alt="" aria-hidden="true" onerror="(__BC&&__BC.artRetry?__BC.artRetry(this):this.remove())">' : '') +
      (opt.noStat ? '' : '<div class="atk">' + d.atk + '</div>' +
      '<div class="hp">' + d.hp + '</div>') +
      (opt.badge ? '<span class="sh-badge">' + opt.badge + '</span>' : '') +
    '</div>';
}

/* ---------- 首页 ---------- */
function renderHome(){
  $("shGold").textContent = S.gold;
  $("shDust").textContent = S.dust;
  $("shCount").textContent = CARDS.length;
  $("shCollN").textContent = ownedTotal() + "/" + CARDS.length;
  const packN = (S.packs.normal|0) + (S.packs.epic|0);
  $("shPackN").textContent = packN + " 包";
  $("shPackDot").classList.toggle("on", packN > 0);
  $("shDeckN").textContent = S.deck.length + " 张";
  const bad = deckValid();
  $("shDeckInfo").textContent = bad
    ? "牌组还没配好，点「组卡」"
    : "牌组 30 张 · 平均 " + avgCost().toFixed(1) + " 点";
  $("shPlay").classList.toggle("warn", !!bad);
  $("shProg").textContent = "胜 " + (S.wins|0) + " 场 · 对局 " + (S.games|0) + " 场 · 收藏 " + ownedTotal() + "/" + CARDS.length;
  renderScope();
  renderHeroChip();
  renderFan();
  renderDailyChip();
}

function renderFan(){
  const box = $("shFan");
  if(!box) return;
  /* v67：首页摆出来的预览卡只挑「真有立绘」的，避免正中间摆一张只有大字占位的卡 */
  const avail = function(id){ return !!(B.ART_NUM && B.ART_NUM[id]); };
  const mine = Object.keys(S.coll).filter(function(id){ return S.coll[id] > 0 && avail(id); });
  /* v68：横屏高度不足时不摆 5 张，摆 3 张免得两边被裁 */
  const n = (window.innerWidth < 560 || window.innerHeight <= 560) ? 3 : 5;
  const all = CARDS.map(function(h){ return h.id; }).filter(avail);
  const src = mine.length >= n ? mine : (all.length >= n ? all : CARDS.map(function(h){ return h.id; }));
  const pool = shuffle(src.slice());
  const picks = pool.slice(0, n);
  const mid = (picks.length - 1) / 2;
  box.innerHTML = picks.map(function(id, i){
    const d = i - mid;
    const rot = d * 5.5, ty = Math.abs(d) * 9, z = 10 - Math.round(Math.abs(d));
    /* v73：首页预览卡不挂费用/攻血圆，避免一叠彩色数字挤在一起 */
    return '<div class="fan-item" style="transform:translateY(' + ty + 'px) rotate(' + rot + 'deg);z-index:' + z + '">' + face(HERO[id], { cw: 100, noStat:true }) + '</div>';
  }).join("");
}
/* v68：横竖屏切换时首页预览卡张数要跟着重排 */
let fanTimer = 0;
window.addEventListener('resize', function(){
  clearTimeout(fanTimer);
  fanTimer = setTimeout(function(){
    try{ if(typeof renderFan === 'function' && !document.getElementById('shell').classList.contains('hide')) renderFan(); }catch(e){}
  }, 160);
});

/* ---------- 面板 ---------- */
const TITLES = { pack:"卡包", shop:"商城", coll:"图鉴", deck:"组卡", play:"玩法", quiz:"知识练习范围", hero:"选择英雄", setup:"开打前", quest:"今日任务" };
let sheetKind = null;

/* v78：面板里的按钮按文案自动补图标（一次改造覆盖所有 sheet 的按钮，不用逐个模板改） */
const BTN_ICO_RULES = [
  [/开打|开一局|进去打|开始对战/, 'go'],
  [/推荐/, 'star'],
  [/重置|再来|重来/, 'again'],
  [/再开一包/, 'pack'],
  [/存档|存$|存方案|^存/, 'check'],
  [/收下|知道了|好了|确定|回头开打/, 'check'],
  [/兑换|星尘/, 'spark'],
  [/金币/, 'coin'],
  [/清空/, 'close'],
  [/教学|怎么玩|玩法|规则/, 'help'],
  [/换|更换|换英雄/, 'swap'],
  [/清点|收藏|图鉴/, 'book'],
  [/开包|卡包/, 'pack']
];
function decorateButtons(root){
  if(!root) return;
  root.querySelectorAll('button').forEach(function(b){
    if(b.querySelector('svg')) return;
    if(b.classList.contains('sh-tab') || b.classList.contains('qz-chip') || b.classList.contains('hf-chip') || b.classList.contains('dk-slot')) return;
    const t = (b.textContent || '').replace(/\s+/g, ' ').trim();
    if(!t || t.length > 14) return;
    for(let i = 0; i < BTN_ICO_RULES.length; i++){
      if(BTN_ICO_RULES[i][0].test(t)){
        const ic = I(BTN_ICO_RULES[i][1]);
        if(ic) b.insertAdjacentHTML('afterbegin', ic);
        break;
      }
    }
  });
}

function openSheet(kind){
  sheetKind = kind;
  $("shSheetTitle").textContent = TITLES[kind] || "";
  $("shSheetBody").innerHTML = "";
  $("shSheetFoot").innerHTML = "";
  $("shSheet").classList.remove("hide");
  $("shSheetBody").scrollTop = 0;
  ({ pack:renderPack, shop:renderShop, coll:renderColl, deck:renderDeck, play:renderPlay, quiz:renderQuiz, hero:renderHeroPicker, setup:renderSetup, quest:renderQuest })[kind]();
  decorateButtons($("shSheet"));
}
function closeSheet(){ $("shSheet").classList.add("hide"); sheetKind = null; }

/* v78：面板每次重渲染（切 tab / 买卡 / 翻页）都补一次图标，图标不会掉 */
(function watchBtns(){
  if(!window.MutationObserver) return;
  const obs = new MutationObserver(function(){
    decorateButtons($("shSheet"));
    decorateButtons($("shReveal"));
  });
  ["shSheet", "shReveal"].forEach(function(id){
    const el = document.getElementById(id);
    if(el) obs.observe(el, { childList: true, subtree: true });
  });
})();

/* --- 卡包 --- */
function renderPack(){
  const n = S.packs.normal|0, e = S.packs.epic|0;
  const total = n + e;
  $("shSheetBody").innerHTML =
    '<p class="sh-note">每包 5 张，重复的卡会自动熔成星尘。目前有 <b>' + total + '</b> 包待开。</p>' +
    '<div class="pack-grid">' +
      packTile("normal", n) + packTile("epic", e) +
    '</div>' +
    (total ? '' : '<div class="sh-empty">卡包都在商城，用金币就能买。<br>打一局赚金币：胜 +90、负 +30、平 +45。</div>') +
    recentHtml();
  bindPackTiles();
}
/* v77：最近获得（从抽卡记录回看，最多 40 条） */
function recentHtml(){
  const list = (S.recent || []).slice(0, 16);
  if(!list.length) return '';
  const newT = Date.now() - 2 * 86400000;
  const cards = list.map(function(r){
    const h = HERO[r.id];
    if(!h) return '';
    const fresh = !r.dup && r.t > newT;
    return '<div class="rc-item' + (r.dup ? ' dup' : '') + '">' +
      face(h, { cw: 58, noStat:true }) +
      '<span class="rc-tag">' + (r.dup ? '熔 ' + r.dust : (fresh ? 'NEW' : '已有')) + '</span>' +
      '</div>';
  }).join("");
  return '<div class="rc-wrap"><h4 class="rc-h">最近获得 <i>' + (S.recent.length) + ' 张记录</i></h4>' +
    '<div class="rc-rail">' + cards + '</div></div>';
}
function packTile(kind, n){
  const epic = kind === "epic";
  return '<div class="pack-tile' + (epic ? ' epic' : '') + (n ? '' : ' out') + '" data-pack="' + kind + '">' +
      '<div class="pt-stack"><img class="pt-img" src="' + (epic ? "assets/pack/pack-epic.webp" : "assets/pack/pack-base.webp") + '" alt=""></div>' +
      '<div class="pt-name">' + (epic ? "精英卡包" : "基础卡包") + '</div>' +
      '<div class="pt-sub">' + (epic ? "保底 1 张 4 星以上" : "3 / 4 / 5 星随机") + '</div>' +
      '<div class="pt-n">' + n + " 包</div>" +
    '</div>';
}
function bindPackTiles(){
  Array.prototype.forEach.call(document.querySelectorAll("[data-pack]"), function(el){
    el.onclick = function(){
      const kind = el.dataset.pack;
      if((S.packs[kind]|0) <= 0){ toast("没有这个卡包了，先去商城买"); return; }
      openPackFlow(kind);
    };
  });
}

/* --- 今日任务（v74）--- */
const DQ_ICO = { g: 'sword', q: 'quiz', r: 'star' };   /* v78：任务条目前的小圆按任务类型放图标 */
function renderQuest(){
  const st = dailyState();
  const rows = DAILY_DEF.map(function(d){
    const done = !!st["d" + d.k];
    const cur = Math.min(d.n, st[d.k]|0);
    return '<div class="dq-row' + (done ? " on" : "") + '">' +
        '<span class="dq-ic">' + I(done ? "check" : (DQ_ICO[d.k] || "check")) + '</span>' +
        '<div class="dq-tx"><b>' + d.t + '</b><i>' + d.d + '</i></div>' +
        '<div class="dq-pg"><span><i style="width:' + Math.round(cur / d.n * 100) + '%"></i></span><em>' + cur + '/' + d.n + '</em></div>' +
        '<span class="dq-rw">+' + DAILY_GOLD + '</span>' +
      '</div>';
  }).join("");
  const all = !!st.all;
  $("shSheetBody").innerHTML =
    '<p class="sh-note">每天 0 点重置，完成的奖励直接进钱包，不用手动领。</p>' +
    '<div class="dq-list">' + rows + '</div>' +
    '<div class="dq-all' + (all ? " on" : "") + '">' +
      '<div class="dq-all-tx"><b>' + (all ? "今日已全清" : "三条全清") + '</b><i>额外奖励</i></div>' +
      '<span class="dq-all-rw">+' + DAILY_ALL_GOLD + ' 金币 · +' + DAILY_ALL_DUST + ' 星尘</span>' +
    '</div>' +
    '<p class="sh-note" style="margin-top:12px">任务进度只认真实对局：胜、负、平都算，中途退出不算。</p>';
  $("shSheetFoot").innerHTML = '<button class="sh-btn" id="dqClose">知道了</button>';
  $("dqClose").onclick = function(){ closeSheet(); };
}

/* --- 商城 --- */
let shopTab = "pack";
function renderShop(){
  $("shSheetBody").innerHTML =
    '<div class="sh-tabs wrap shop-tabs">' +
      '<button class="sh-tab' + (shopTab === "pack" ? " on" : "") + '" data-stab="pack">卡包</button>' +
      '<button class="sh-tab' + (shopTab === "dust" ? " on" : "") + '" data-stab="dust">星尘兑换</button>' +
    '</div>' +
    '<div id="shopPane"></div>';
  Array.prototype.forEach.call(document.querySelectorAll("[data-stab]"), function(el){
    el.onclick = function(){ shopTab = el.dataset.stab; renderShop(); };
  });
  if(shopTab === "dust") renderDustPane(); else renderPackPane();
  $("shSheetFoot").innerHTML = "";
}
function renderPackPane(){
  $("shopPane").innerHTML =
    '<p class="sh-note">金币靠打对局赚：胜 <b>+90</b>、负 <b>+30</b>、平 <b>+45</b>，每天首胜额外 <b>+60</b>。当前 <b>' + S.gold + '</b> 金币。</p>' +
    '<div class="shop-grid">' + shopTile("normal") + shopTile("epic") + '</div>' +
    '<div class="shop-foot">买到的卡包不会在这里开 —— 回首页点「卡包」再撕包装。星尘的去处是上面第二个标签页：<b>能直接换指定英雄卡、换卡包、换金币</b>。</div>';
  Array.prototype.forEach.call(document.querySelectorAll("[data-buy]"), function(el){
    el.onclick = function(){
      const kind = el.dataset.buy, p = PRICE[kind];
      if(S.gold < p){ toast("金币不够，还差 " + (p - S.gold)); return; }
      S.gold -= p;
      S.packs[kind] = (S.packs[kind]|0) + 1;
      save(); renderHome();
      renderShop();
      toast("买到" + (kind === "epic" ? "精英卡包" : "基础卡包") + "，去「卡包」里开");
    };
  });
}

/* --- 星尘兑换（v74）--- */
const DUST_PACK_PRICE = { normal:260, epic:520 };
const DUST_COIN = { cost:180, get:100, limit:2 };
const DUST_HERO_PRICE = { 3:300, 4:700, 5:1500 };
function dshopState(){
  const t = todayStr();
  if(!S.dshop || S.dshop.d !== t) S.dshop = { d:t, hero:{}, coin:0 };
  return S.dshop;
}
/* 每天轮换 3 张精选（1 张 5★ + 2 张 4★），用日期做种，同一天同一批 */
function dailyPicks(){
  const seed = parseInt(todayStr().replace(/-/g, ""), 10) || 1;
  const pick = function(arr, k, salt){
    const a = arr.slice(); let s = seed + salt; const out = [];
    while(out.length < k && a.length){
      s = (s * 1103515245 + 12345) % 2147483647;
      out.push(a.splice(s % a.length, 1)[0]);
    }
    return out;
  };
  return pick(CARDS.filter(function(h){ return (h.star|0) === 5; }), 1, 7)
    .concat(pick(CARDS.filter(function(h){ return (h.star|0) === 4; }), 2, 13));
}
function renderDustPane(){
  const ds = dshopState();
  const picks = dailyPicks();
  const heroHtml = picks.map(function(h){
    const price = DUST_HERO_PRICE[h.star] || 300;
    const own = owned(h.id), cap = capOf(h);
    const bought = ds.hero[h.id]|0;
    const full = own >= cap;
    const lack = S.dust < price;
    return '<div class="dx-hero">' +
        face(h, { cw: 84, skill:true }) +
        '<div class="dx-info">' +
          '<b>' + h.name + '</b>' +
          '<i>' + h.star + '★ · 已有 ' + own + '/' + cap + ' 张</i>' +
          '<button class="sh-btn buy' + (full || bought || lack ? " off" : "") + '" data-dhero="' + h.id + '">' +
            (full ? "已满张" : (bought ? "今日已换" : price + " 星尘")) +
          '</button>' +
        '</div>' +
      '</div>';
  }).join("");
  const coinLeft = Math.max(0, DUST_COIN.limit - (ds.coin|0));
  $("shopPane").innerHTML =
    '<p class="sh-note">当前 <b>' + S.dust + '</b> 星尘。星尘来自抽到重复卡（自动熔成星尘）和图鉴里手动熔铸。</p>' +
    '<h4 class="dx-h4">今日精选 · 每天换一批</h4>' +
    '<div class="dx-heroes">' + heroHtml + '</div>' +
    '<h4 class="dx-h4">换卡包</h4>' +
    '<div class="dx-rows">' +
      '<div class="dx-row"><div class="dx-row-tx"><b>基础卡包</b><i>5 张，3★ 居多</i></div>' +
        '<button class="sh-btn' + (S.dust < DUST_PACK_PRICE.normal ? " off" : "") + '" data-dpack="normal">' + DUST_PACK_PRICE.normal + ' 星尘</button></div>' +
      '<div class="dx-row"><div class="dx-row-tx"><b>精英卡包</b><i>首张必 4★ 以上</i></div>' +
        '<button class="sh-btn' + (S.dust < DUST_PACK_PRICE.epic ? " off" : "") + '" data-dpack="epic">' + DUST_PACK_PRICE.epic + ' 星尘</button></div>' +
    '</div>' +
    '<h4 class="dx-h4">星尘换金币</h4>' +
    '<div class="dx-rows">' +
      '<div class="dx-row"><div class="dx-row-tx"><b>' + DUST_COIN.cost + ' 星尘 → ' + DUST_COIN.get + ' 金币</b><i>每天限 ' + DUST_COIN.limit + ' 次，今天还剩 ' + coinLeft + ' 次</i></div>' +
        '<button class="sh-btn' + (coinLeft <= 0 || S.dust < DUST_COIN.cost ? " off" : "") + '" data-dcoin="1">兑换</button></div>' +
    '</div>' +
    '<div class="shop-foot">换英雄卡是唯一能<b>点名拿卡</b>的方式，卡包出什么仍是随机。</div>';

  Array.prototype.forEach.call(document.querySelectorAll("[data-dhero]"), function(el){
    el.onclick = function(){
      const h = HERO[el.dataset.dhero];
      if(!h) return;
      const ds2 = dshopState(), price = DUST_HERO_PRICE[h.star] || 300;
      if((ds2.hero[h.id]|0) > 0){ toast("这张今天已经换过了"); return; }
      if(owned(h.id) >= capOf(h)){ toast("「" + h.name + "」已经满张"); return; }
      if(S.dust < price){ toast("星尘不够，还差 " + (price - S.dust)); return; }
      S.dust -= price;
      ds2.hero[h.id] = 1;
      S.coll[h.id] = owned(h.id) + 1;
      save(); renderHome(); renderDustPane();
      toast("换到「" + h.name + "」，收藏 " + owned(h.id) + "/" + capOf(h));
    };
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-dpack]"), function(el){
    el.onclick = function(){
      const kind = el.dataset.dpack, p = DUST_PACK_PRICE[kind];
      if(S.dust < p){ toast("星尘不够，还差 " + (p - S.dust)); return; }
      S.dust -= p; S.packs[kind] = (S.packs[kind]|0) + 1;
      save(); renderHome(); renderDustPane();
      toast("换到" + (kind === "epic" ? "精英卡包" : "基础卡包") + "，去「卡包」里开");
    };
  });
  const dc = document.querySelector("[data-dcoin]");
  if(dc) dc.onclick = function(){
    const ds2 = dshopState();
    if((ds2.coin|0) >= DUST_COIN.limit){ toast("今天换满了"); return; }
    if(S.dust < DUST_COIN.cost){ toast("星尘不够，还差 " + (DUST_COIN.cost - S.dust)); return; }
    S.dust -= DUST_COIN.cost; S.gold += DUST_COIN.get;
    ds2.coin = (ds2.coin|0) + 1;
    save(); renderHome(); renderDustPane();
    toast("换到 " + DUST_COIN.get + " 金币");
  };
}
/* v66：商城改成卡包陈列。概率条数字必须与 rollPack() 同源：
   基础包每张 62/30/8；精英包首张必 4 星以上（0/72/28），其余 4 张 50/38/12。 */
function oddsOf(kind){
  if(kind === "epic") return [ (0 * 1 + 50 * 4) / 5, (72 * 1 + 38 * 4) / 5, (28 * 1 + 12 * 4) / 5 ];
  return [62, 30, 8];
}
function oddsHtml(kind){
  const o = oddsOf(kind);
  const f = function(v){ return String(Math.round(v * 10) / 10); };
  return '<div class="st-odds">' +
      '<div class="od-bar"><i class="r" style="flex:' + o[0] + '"></i><i class="sr" style="flex:' + o[1] + '"></i><i class="ssr" style="flex:' + o[2] + '"></i></div>' +
      '<div class="od-legend">' +
        '<span><b class="r"></b>3★R <em>' + f(o[0]) + '%</em></span>' +
        '<span><b class="sr"></b>4★SR <em>' + f(o[1]) + '%</em></span>' +
        '<span><b class="ssr"></b>5★SSR <em>' + f(o[2]) + '%</em></span>' +
      '</div>' +
    '</div>';
}
function shopTile(kind){
  const epic = kind === "epic", p = PRICE[kind];
  const lack = S.gold < p;
  const own = S.packs[kind]|0;
  return '<div class="shop-tile' + (epic ? ' epic' : '') + '">' +
      '<div class="st-art">' +
        (epic ? '<span class="st-badge">保底 4★</span>' : '') +
        '<img class="st-img" src="' + (epic ? "assets/pack/pack-epic.webp" : "assets/pack/pack-base.webp") + '" alt="">' +
      '</div>' +
      '<div class="st-body">' +
        '<div class="st-head"><b>' + (epic ? "精英卡包" : "基础卡包") + '</b><i>5 张</i>' +
          (own ? '<span class="st-own">已持有 ' + own + ' 包</span>' : '') + '</div>' +
        '<div class="st-sub">' + (epic ? "首张必 4 星以上，其余四张照常随机" : "3 星居多，偶尔金光") + '</div>' +
        oddsHtml(kind) +
        '<div class="st-ur">5★ 中有 <b>22%</b> 升格 UR · 8 包内必出一次 UR</div>' +
        '<div class="st-foot"><button class="sh-btn buy' + (lack ? ' off' : '') + '" data-buy="' + kind + '">' + p + ' 金币</button>' +
          '<span class="st-hint">买完去「卡包」撕</span></div>' +
      '</div>' +
    '</div>';
}

/* --- 开包演出 --- */
let revealTimer = [];
function openPackFlow(kind){
  if((S.packs[kind]|0) <= 0){ renderPack(); return; }
  S.packs[kind]--;
  const rolls = rollPack(kind);
  const results = rolls.map(giveCard);
  const tier = tierOf(results);
  S.urPity = tier === "UR" ? 0 : ((S.urPity|0) + 1);
  save(); renderHome();
  showReveal(results, kind, tier);
  if(sheetKind === "pack") renderPack();
}
function rollPack(kind){
  const out = [];
  for(let i=0;i<5;i++){
    let st;
    if(kind === "epic" && i === 0){ st = Math.random() < 0.28 ? 5 : 4; }
    else if(kind === "epic"){ const r = Math.random(); st = r < 0.50 ? 3 : (r < 0.88 ? 4 : 5); }
    else { const r = Math.random(); st = r < 0.62 ? 3 : (r < 0.92 ? 4 : 5); }
    out.push(pickHero(st));
  }
  return out;
}
function pickHero(st){
  const pool = CARDS.filter(function(h){ return h.star === st; });
  const fresh = pool.filter(function(h){ return owned(h.id) < capOf(h); });
  const src = fresh.length ? fresh : pool;
  return src[Math.floor(Math.random() * src.length)];
}
function giveCard(h){
  const own = owned(h.id), cap = capOf(h);
  let rec;
  if(own < cap){
    S.coll[h.id] = own + 1;
    rec = { h:h, dup:false };
  } else {
    const d = DUST[h.star] || 30;
    S.dust += d;
    rec = { h:h, dup:true, dust:d };
  }
  /* v77：抽到什么要留得下记录，回头能翻（含熔成星尘的重复卡） */
  S.recent = S.recent || [];
  S.recent.unshift({ id:h.id, t:Date.now(), dup:rec.dup ? 1 : 0, dust:rec.dust || 0, cap:cap });
  if(S.recent.length > 40) S.recent.length = 40;
  return rec;
}

/* 开包演出 v20：AI 绘制的星空卡包 → 点一下从撕口真正撕开（袋子抖、裂光从上往下走、两半飞开）
   → 按本包最高稀有度炸开 R 蓝 / SR 紫 / SSR 金 / UR 炫彩光环 → 5 张卡从袋口逐张飘到各自格子。
   动作用 Web Animations 算实际布局位移，手机 3+2 换行也不会飞歪；任何时刻再点一下直接到结局。 */
const BAG_ART = { normal:"assets/pack/pack-base.webp", epic:"assets/pack/pack-epic.webp" };
const TIER_ART = { R:"assets/pack/burst-r.webp", SR:"assets/pack/burst-sr.webp", SSR:"assets/pack/burst-ssr.webp", UR:"assets/pack/burst-ur.webp" };
let revealAnim = [];
/* 稀有度：3 星 R、4 星 SR、5 星 SSR；出五星时 22% 升格 UR，连续 8 包内必保底一次 UR */
function tierOf(results){
  const top = results.reduce(function(m, r){ return Math.max(m, r.h.star || 3); }, 3);
  if(top >= 5 && (Math.random() < 0.22 || (S.urPity|0) >= 8)) return "UR";
  return top >= 5 ? "SSR" : (top >= 4 ? "SR" : "R");
}
function showReveal(results, kind, tier){
  revealTimer.forEach(clearTimeout); revealTimer = [];
  revealAnim.forEach(function(a){ try{ a.cancel(); }catch(e){} }); revealAnim = [];
  const box = $("rvInner");
  const top = results.reduce(function(m, r){ return Math.max(m, r.h.star || 3); }, 3);
  const t = tier || (top >= 5 ? "SSR" : (top >= 4 ? "SR" : "R"));
  box.className = "rv-inner pk-" + (kind === "epic" ? "epic" : "base");
  box.innerHTML =
    '<div class="pk-stage" id="pkStage" data-tier="' + t + '">' +
      '<div class="pk-wrap" id="pkWrap">' +
        '<div class="pk-burst" id="pkBurst" style="background-image:url(' + TIER_ART[t] + ')"></div>' +
        '<div class="pk-bag" id="pkBag">' +
          '<div class="pk-half l"></div><div class="pk-half r"></div>' +
          '<div class="pk-tear"></div><div class="pk-flash"></div><div class="pk-shine"></div>' +
          '<div class="pk-face"><em>' + (kind === "epic" ? "精英卡包" : "基础卡包") + '</em><span>5 张</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="pk-tier">' + t + '</div>' +
      '<div class="pk-hint" id="pkHint">点一下 · 撕开包装</div>' +
    '</div>' +
    '<div class="rv-cards" id="rvCards">' + results.map(function(r, i){
      const st = r.h.star || 3;
      return '<div class="rv-slot st-' + st + '" data-i="' + i + '">' +
          '<div class="rv-card">' + face(r.h, { cw:118, stars:true }) + '</div>' +
          '<span class="pk-spark"></span>' + (st >= 5 ? '<span class="pk-burst-card"></span>' : '') +
          (r.dup ? '<span class="rv-tag dup">重复 +' + r.dust + ' 星尘</span>' : '<span class="rv-tag new">NEW</span>') +
        '</div>';
    }).join("") + '</div>' +
    '<div class="rv-foot wait" id="rvFoot">' +
      '<button class="sh-btn" id="rvAgain">再开一包</button>' +
      '<button class="sh-btn ghost" id="rvClose">收下</button>' +
    '</div>';
  $("shReveal").classList.remove("hide");

  const stage = $("pkStage"), cards = $("rvCards"), foot = $("rvFoot"), hint = $("pkHint");
  const slots = [].slice.call(cards.querySelectorAll(".rv-slot"));
  const els = slots.map(function(sl){ return sl.querySelector(".rv-card"); });
  const cr = cards.getBoundingClientRect();
  const cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
  const geo = els.map(function(el){
    const r = el.getBoundingClientRect();
    return { dx: cx - (r.left + r.width / 2), dy: cy - (r.top + r.height / 2) };
  });
  els.forEach(function(el){ el.style.opacity = "0"; });

  const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const T0 = 1650;                     /* 撕开 + 光爆之后卡片才开始飘（v57 再放慢） */
  let started = false, landed = 0, startAt = 0;
  function land(i){
    slots[i].classList.add("on");
    try{ B.SFX.play(i === 0 ? "pop" : "draw"); }catch(e){}
    if(++landed === slots.length){ setTimeout(function(){ stage.classList.add("done"); foot.classList.remove("wait"); }, 170); }
  }
  function settle(){
    revealAnim.forEach(function(a){ try{ a.cancel(); }catch(e){} }); revealAnim = [];
    els.forEach(function(el){ el.style.opacity = "1"; el.style.transform = "none"; el.style.filter = "none"; });
    slots.forEach(function(sl){ sl.classList.add("on"); });
    stage.classList.add("go", "done");
    foot.classList.remove("wait");
    started = true;
  }
  function start(){
    if(started){ if(Date.now() - startAt < 1400) return; settle(); return; }
    started = true; startAt = Date.now();
    stage.classList.add("go");
    hint.classList.add("off");
    try{ PK_SND.play("rip"); }catch(e){}
    if(calm){ setTimeout(settle, 700); return; }
    revealTimer.push(setTimeout(function(){ try{ PK_SND.play("swoosh", { gain:.85 }); }catch(e){} }, 1250));
    revealTimer.push(setTimeout(function(){ try{ PK_SND.play(t); }catch(e){} }, 1330));
    els.forEach(function(el, i){
      el.style.opacity = "1";
      const g = geo[i];
      const rot = (i % 2 ? 1 : -1) * (5 + i * 2);
      const a = el.animate([
        { transform:"translate(" + (g.dx * .93) + "px," + (g.dy * .93) + "px) scale(.22) rotate(" + rot + "deg)", opacity:0, filter:"blur(4px) brightness(1.9)" },
        { transform:"translate(" + (g.dx * .64) + "px," + (g.dy * .64) + "px) scale(.5) rotate(" + (rot * .62) + "deg)", opacity:1, offset:.34 },
        { transform:"translate(" + (g.dx * .22) + "px," + (g.dy * .22 - 34) + "px) scale(.9) rotate(" + (rot * .24) + "deg)", offset:.68 },
        { transform:"translate(" + (g.dx * -.03) + "px," + (g.dy * -.03 - 7) + "px) scale(1.05) rotate(0deg)", opacity:1, offset:.86 },
        { transform:"translate(0,0) scale(1) rotate(0deg)", opacity:1, filter:"none" }
      ], { duration:1250, delay:T0 + i * 200, easing:"cubic-bezier(.16,.9,.2,1)", fill:"backwards" });
      revealAnim.push(a);
      revealTimer.push(setTimeout(function(){ land(i); }, T0 + i * 200 + 1235));
    });
  }
  stage.onclick = start;
  $("shReveal").onclick = function(e){ if(e.target === $("shReveal")) start(); };
  /* v56：不点也自己开 —— 先给 1.5 秒看卡包，再自动撕开，避免玩家以为「没动画」 */
  revealTimer.push(setTimeout(function(){ if(!started) start(); }, 1600));

  $("rvAgain").onclick = function(){
    closeReveal();
    const left = (S.packs.normal|0) + (S.packs.epic|0);
    if(!left){ openSheet("shop"); return; }
    const next = (S.packs[kind]|0) > 0 ? kind : ((S.packs.epic|0) > 0 ? "epic" : "normal");
    openPackFlow(next);
  };
  $("rvClose").onclick = closeReveal;
}
function closeReveal(){
  revealTimer.forEach(clearTimeout); revealTimer = [];
  $("shReveal").classList.add("hide");
  renderHome();
  if(sheetKind === "pack") renderPack();
}

/* --- 图鉴 --- */
let collEl = "all";
function renderColl(){
  const ownedN = ownedTotal();
  const tabs = ['<button class="sh-tab' + (collEl === "all" ? " on" : "") + '" data-el="all">全部</button>']
    .concat(EL_ORDER.map(function(el){
      return '<button class="sh-tab' + (collEl === el ? " on" : "") + '" data-el="' + el + '">' + EL_CN[el] + '</button>';
    }))
    .concat([
      '<button class="sh-tab' + (collEl === "event" ? " on" : "") + '" data-el="event">事件牌</button>',
      '<button class="sh-tab' + (collEl === "support" ? " on" : "") + '" data-el="support">支援牌</button>'
    ]).join("");
  const list = CARDS.filter(function(h){ return collEl === "all" || h.el === collEl; })
    .slice().sort(function(a, b){
      const oa = owned(a.id) > 0 ? 1 : 0, ob = owned(b.id) > 0 ? 1 : 0;
      if(oa !== ob) return ob - oa;
      if(a.star !== b.star) return b.star - a.star;
      return costOf(a) - costOf(b);
    });
  if(collEl === "event" || collEl === "support"){
    const fns = funcList().filter(function(c){ return c.type === collEl; });
    $("shSheetBody").innerHTML =
      '<div class="sh-tabs wrap">' + tabs + '</div>' +
      '<p class="sh-note">事件牌 <b>18</b> 张、支援牌 <b>12</b> 张。开局会随机混进你的牌组，用骰子打出；都是快速行动，打出后不换手。点一张看效果。</p>' +
      '<div class="func-grid">' + fns.map(fcardHtml).join('') + '</div>';
    Array.prototype.forEach.call(document.querySelectorAll("[data-el]"), function(el){
      el.onclick = function(){ collEl = el.dataset.el; renderColl(); };
    });
    Array.prototype.forEach.call(document.querySelectorAll(".fc-item"), function(el){
      el.onclick = function(){ openFunc(el.dataset.fid); };
    });
    return;
  }
  $("shSheetBody").innerHTML =
    '<div class="sh-tabs wrap">' + tabs + '</div>' +
    '<p class="sh-note">已收集 <b>' + ownedN + '</b> / ' + CARDS.length + ' 张。灰色的还没抽到，点开可以看效果、也能用星尘熔铸。</p>' +
    '<div class="coll-grid">' + list.map(function(h){
      const n = owned(h.id);
      return '<div class="coll-item">' + face(h, { cw:86, skill:true, locked:n === 0, badge: n > 0 ? "×" + n : "" }) + '</div>';
    }).join("") + '</div>';
  Array.prototype.forEach.call(document.querySelectorAll("[data-el]"), function(el){
    el.onclick = function(){ collEl = el.dataset.el; renderColl(); };
  });
  Array.prototype.forEach.call(document.querySelectorAll(".coll-item .minion"), function(el){
    el.onclick = function(){ openDetail(el.dataset.hid); };
  });
}

/* --- 功能牌（事件 / 支援）：图鉴里可查 --- */
function funcList(){
  const d = window.__DUEL;
  return (d && d.cards) ? d.cards : [];
}
function fcardHtml(c){
  return '<div class="fc-item" data-fid="' + c.id + '">' +
    '<div class="fc t-' + c.type + '">' +
      '<b class="fc-cost">' + c.cost + '</b>' +
      '<img class="fc-art" src="assets/cardart/' + c.id + '.webp" alt="' + c.name + '" loading="lazy">' +
      '<span class="fc-name">' + c.name + '</span>' +
      '<i class="fc-type">' + (c.type === "support" ? "支援" : "事件") + '</i>' +
    '</div></div>';
}
function openFunc(id){
  const c = funcList().filter(function(x){ return x.id === id; })[0];
  if(!c) return;
  detailId = id;
  $("shDetail").innerHTML =
    '<div class="dt-wrap">' +
      '<div class="dt-card"><div class="fdt-face"><img src="assets/cardart/' + c.id + '.webp" alt="' + c.name + '">' +
        '<b class="fdt-cost">' + c.cost + ' 骰</b></div></div>' +
      '<div class="dt-info">' +
        '<h3>' + c.name + '</h3>' +
        '<p class="dt-meta">' + (c.type === "support" ? "支援牌 · 留在支援区" : "事件牌 · 快速行动") + '</p>' +
        '<div class="dt-skill"><b class="dt-sk-name">效果</b><p class="dt-sk-t">' + c.desc + '</p></div>' +
        '<p class="dt-note2">' + (c.type === "support"
          ? "打出后留在支援区（最多 4 张），持续生效；被清掉才失效。"
          : "打出后立刻结算，然后进弃牌堆；事件牌不换手，可以接着打别的。") + '</p>' +
        '<p class="dt-note2">功能牌不进卡包、不用收集：每局按牌组规模随机混入，骰子够就能打。</p>' +
      '</div>' +
      '<button class="sh-x dt-x" id="dtClose" aria-label="关闭">' + I("close") + '</button>' +
    '</div>';
  $("shDetail").classList.remove("hide");
  $("dtClose").onclick = closeDetail;
}

/* --- 单卡详情 / 星尘熔铸 --- */
let detailId = null;
function openDetail(id){
  const h = HERO[id]; if(!h) return;
  detailId = id;
  renderDetail();
  $("shDetail").classList.remove("hide");
}
function dtSkill(h){
  const sk = (window.BC_SKILLS || {})[h.id];
  if(!sk) return '';
  return '<div class="dt-skill">' +
      '<b class="dt-sk-name">' + sk.n + '</b>' + (sk.mn && sk.mn !== sk.n ? '<i class="dt-sk-tag">' + sk.mn + '</i>' : '') +
      '<p class="dt-sk-t">' + sk.t + '</p>' +
      '<p class="dt-sk-b">强化（充能满）：' + sk.bt + '</p>' +
    '</div>';
}
function renderDetail(){
  const h = HERO[detailId];
  if(!h){ closeDetail(); return; }
  const d = B.derive(h);
  const kwId = B.EL_KW[h.el], kw = kwId ? B.KW[kwId] : null;
  const own = owned(h.id), cap = capOf(h), price = CRAFT[h.star] || 100;
  const full = own >= cap, poor = S.dust < price;
  $("shDetail").innerHTML =
    '<div class="dt-wrap">' +
      '<div class="dt-card">' + face(h, { cw:172, skill:true }) + '</div>' +
      '<div class="dt-info">' +
        '<h3>' + h.name + '</h3>' +
        '<p class="dt-meta">' + EL_CN[h.el] + ' · ' + h.star + ' 星 · 出手按元素付骰</p>' +
        (dtSkill(h)) +
        '<p class="dt-own">已拥有 <b>' + own + '</b> / ' + cap + ' 张</p>' +
        '<button class="sh-btn' + (full || poor ? " off" : "") + '" id="dtCraft">' +
          (full ? "已满 " + cap + " 张" : "星尘熔铸 · " + price) +
        '</button>' +
        '<p class="dt-dust2">目前星尘 ' + S.dust + '</p>' +
      '</div>' +
      '<button class="sh-x dt-x" id="dtClose" aria-label="关闭">' + I("close") + '</button>' +
    '</div>';
  $("dtClose").onclick = closeDetail;
  $("dtCraft").onclick = function(){
    if(full){ toast("这张已经满 " + cap + " 张了"); return; }
    if(poor){ toast("星尘不够，还差 " + (price - S.dust)); return; }
    S.dust -= price; S.coll[h.id] = own + 1; save();
    renderDetail(); renderHome();
    if(sheetKind === "coll") renderColl();
    toast("熔铸成功：「" + h.name + "」+1");
  };
}
function closeDetail(){ $("shDetail").classList.add("hide"); detailId = null; }

/* --- 组卡（v74：推荐主轴 + 三套方案）--- */
let deckSlot = 0;
const RING = { fire:"nature", nature:"water", water:"lightning", lightning:"mech", mech:"fire", heaven:"dream", dream:"heaven" };
/* 推荐不是"按曲线随机铺"，而是先定一个元素主轴，把同系和能互动的卡堆厚，再补曲线 */
function recommendDeck(){
  const pool = Object.keys(S.coll).filter(function(id){ return (S.coll[id]|0) > 0 && HERO[id]; });
  if(!pool.length) return [];
  const w = {};
  pool.forEach(function(id){ const h = HERO[id]; w[h.el] = (w[h.el]|0) + (h.star||3) * Math.min(2, S.coll[id]|0); });
  const theme = Object.keys(w).sort(function(a, b){ return w[b] - w[a]; })[0];
  const ally = [theme];
  for(const e in RING){ if(RING[e] === theme && ally.indexOf(e) < 0) ally.push(e); }
  if(RING[theme] && ally.indexOf(RING[theme]) < 0) ally.push(RING[theme]);
  const score = function(id){
    const h = HERO[id];
    let sc = (h.star||3) * 10 - costOf(h) * 1.6;
    if(h.el === theme) sc += 16; else if(ally.indexOf(h.el) >= 0) sc += 7; else sc -= 5;
    const sk = window.BC_SKILLS && window.BC_SKILLS[id];
    if(sk && sk.fx) sc += 4;               // 有专属机制的优先
    return sc;
  };
  const sorted = pool.slice().sort(function(a, b){ return score(b) - score(a); });
  const cnt = {}, deck = [];
  const push = function(id){
    const maxC = Math.min(capOf(HERO[id]), S.coll[id]|0);
    if((cnt[id]|0) >= maxC || deck.length >= SIZE) return false;
    deck.push(id); cnt[id] = (cnt[id]|0) + 1; return true;
  };
  /* 首发三张元素互不相同，别被一套单色克制打穿 */
  const seen = {}, leads = [];
  for(let i = 0; i < sorted.length && leads.length < 3; i++){
    const id = sorted[i], e = HERO[id].el;
    if(seen[e]) continue;
    seen[e] = 1; leads.push(id); push(id);
  }
  /* 先铺费用曲线（同费里挑分数最高的，保留主轴倾向），再拿高分卡补满 */
  const wantCurve = { 1:7, 2:7, 3:6, 4:5, 5:3 };
  [1,2,3,4,5].forEach(function(c){
    let n = deck.filter(function(id){ return Math.min(5, costOf(HERO[id])) === c; }).length;
    for(let i = 0; i < sorted.length && n < wantCurve[c]; i++){
      if(Math.min(5, costOf(HERO[sorted[i]])) !== c) continue;
      if(push(sorted[i])) n++;
    }
  });
  /* 补满：每次都补「目前最少的那一费」，避免低费卡堆成一坨 */
  let guard = 0;
  while(deck.length < SIZE && guard++ < 400){
    const have = {};
    deck.forEach(function(id){ const c = Math.min(5, costOf(HERO[id])); have[c] = (have[c]|0) + 1; });
    let pickC = 0, low = 1e9;
    [1,2,3,4,5].forEach(function(c){
      const avail = sorted.some(function(id){
        return Math.min(5, costOf(HERO[id])) === c && (cnt[id]|0) < Math.min(capOf(HERO[id]), S.coll[id]|0);
      });
      if(!avail) return;
      if((have[c]|0) < low){ low = have[c]|0; pickC = c; }
    });
    if(!pickC) break;
    let hit = false;
    for(let i = 0; i < sorted.length; i++){
      const id = sorted[i];
      if(Math.min(5, costOf(HERO[id])) !== pickC) continue;
      if(push(id)){ hit = true; break; }
    }
    if(!hit) break;
  }
  return deck;
}
function presetLoad(i){
  const p = S.presets[i] || [];
  if(!p.length) return;
  S.deck = p.filter(function(id){ return HERO[id] && owned(id) > 0; }).slice(0, SIZE);
  save(); renderDeck(); renderHome();
  toast("已载入方案 " + 'ABC'.charAt(i));
}

/* --- 组卡 --- */
let deckEl = "all";
function renderDeck(){
  const bad = deckValid();
  const cv = curve();
  const maxC = Math.max(1, cv[1], cv[2], cv[3], cv[4], cv[5]);
  const bars = [1,2,3,4,5].map(function(c){
    return '<span class="cv-i"><i style="height:' + Math.round(cv[c] / maxC * 100) + '%"></i><b>' + c + '</b><em>' + cv[c] + '</em></span>';
  }).join("");
  const tabs = ['<button class="sh-tab' + (deckEl === "all" ? " on" : "") + '" data-del="all">全部</button>']
    .concat(EL_ORDER.map(function(el){
      return '<button class="sh-tab' + (deckEl === el ? " on" : "") + '" data-del="' + el + '">' + EL_CN[el] + '</button>';
    })).join("");
  const list = Object.keys(S.coll).filter(function(id){ return S.coll[id] > 0 && HERO[id]; })
    .filter(function(id){ return deckEl === "all" || HERO[id].el === deckEl; })
    .sort(function(a, b){ return costOf(HERO[a]) - costOf(HERO[b]) || HERO[b].star - HERO[a].star; });

  $("shSheetBody").innerHTML =
    '<div class="dk-head">' +
      '<div class="dk-num"><b>' + S.deck.length + '</b><span>/ ' + SIZE + ' 张</span></div>' +
      '<div class="dk-curve">' + bars + '</div>' +
      '<div class="dk-avg">平均<br><b>' + (avgCost() || 0).toFixed(1) + '</b> 点</div>' +
      '<button class="dk-clear" id="dkClear">' + I("close") + '<b>清空</b></button>' +
    '</div>' +
    (bad ? '<p class="sh-warn">' + bad + '</p>' : '<p class="sh-note">牌组能用，点「开始对战」就能打。</p>') +
    '<p class="dk-lead">出战就看牌组最前面 3 张：1 号首发，2/3 号替补。点后面的英雄可以「提为首发」，点 × 移出牌组。手牌是固定的 30 张事件/支援牌，不用组。</p>' +
    '<div class="dk-deck">' + (S.deck.length
      ? S.deck.map(function(id, i){
            const h = HERO[id];
            const pos = i < 3 ? (i === 0 ? '首发' : (i + 1) + '号') : '不上场';
            return '<span class="dk-chip el-' + h.el + (i < 3 ? ' lead' : ' bench') + '" data-drop="' + id + '" data-lead="' + id + '">' +
              '<i>' + costOf(h) + '</i>' + h.name +
              '<em class="chip-pos">' + pos + '</em>' +
              '<b class="chip-x" data-drop="' + id + '">×</b></span>';
          }).join("")
      : '<span class="dk-empty">牌组是空的，点下面的卡加入</span>') + '</div>' +
    '<div class="sh-tabs wrap">' + tabs + '</div>' +
    '<div class="deck-grid">' + list.map(function(id){
      const h = HERO[id], inDeck = deckCount(id);
      return '<div class="deck-item' + (inDeck ? ' picked' : '') + '">' +
        face(h, { cw:82, skill:true, badge: inDeck ? "×" + inDeck + "/" + owned(id) : "×" + owned(id) }) + '</div>';
    }).join("") + '</div>';

  $("shSheetFoot").innerHTML =
    '<button class="sh-btn ghost" id="dkRec">推荐</button>' +
    '<div class="dk-slots">' + [0,1,2].map(function(i){
      const has = (S.presets[i] || []).length;
      return '<button class="dk-slot' + (deckSlot === i ? ' on' : '') + (has ? ' has' : '') + '" data-slot="' + i + '">' +
        'ABC'.charAt(i) + '<i>' + (has ? has : '空') + '</i></button>';
    }).join("") + '</div>' +
    '<button class="sh-btn ghost" id="dkSave">存</button>' +
    '<button class="sh-btn" id="dkGo">开打</button>';

  Array.prototype.forEach.call(document.querySelectorAll("[data-del]"), function(el){
    el.onclick = function(){ deckEl = el.dataset.del; renderDeck(); };
  });
  Array.prototype.forEach.call(document.querySelectorAll(".deck-item .minion"), function(el){
    el.onclick = function(){ addToDeck(el.dataset.hid); };
  });
  Array.prototype.forEach.call(document.querySelectorAll(".chip-x"), function(el){
    el.onclick = function(ev){
      if(ev && ev.stopPropagation) ev.stopPropagation();
      dropFromDeck(el.dataset.drop);
    };
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-lead]"), function(el){
    el.onclick = function(){ leadTo(el.dataset.lead); };
  });
  $("dkRec").onclick = function(){
    const d = recommendDeck();
    if(!d.length){ toast("还没有能进牌组的卡"); return; }
    S.deck = d; save(); renderDeck(); renderHome();
    const el = HERO[d[0]] ? HERO[d[0]].el : "";
    toast("已按「" + (EL_CN[el] || "") + "」主轴配好 " + d.length + " 张");
  };
  $("dkClear").onclick = function(){ S.deck = []; save(); renderDeck(); renderHome(); };
  Array.prototype.forEach.call(document.querySelectorAll("[data-slot]"), function(el){
    el.onclick = function(){
      const i = +el.dataset.slot;
      deckSlot = i;
      if((S.presets[i] || []).length) presetLoad(i); else { toast("点「存」把当前牌组存进方案 " + 'ABC'.charAt(i)); renderDeck(); }
    };
  });
  $("dkSave").onclick = function(){
    S.presets[deckSlot] = S.deck.slice(); save(); renderDeck();
    toast("当前牌组已存进方案 " + 'ABC'.charAt(deckSlot));
  };
  $("dkGo").onclick = function(){ startBattle(); };
}

function addToDeck(id){
  const h = HERO[id]; if(!h) return;
  if(S.deck.length >= SIZE){ toast("牌组满 " + SIZE + " 张了"); return; }
  if(deckCount(id) >= capOf(h)){ toast("「" + h.name + "」最多带 " + capOf(h) + " 张"); return; }
  if(deckCount(id) >= owned(id)){ toast("「" + h.name + "」你只有 " + owned(id) + " 张"); return; }
  S.deck.push(id); save(); renderDeck(); renderHome();
}
function leadTo(id){
  const i = S.deck.indexOf(id);
  if(i < 0) return;
  if(i === 0){ toast("「" + HERO[id].name + "」已经是首发了"); return; }
  if(i > 29) return;
  S.deck.splice(i, 1);
  S.deck.unshift(id);
  save(); renderDeck(); renderHome();
  toast("「" + HERO[id].name + "」提到首发位");
}
function dropFromDeck(id){
  const i = S.deck.indexOf(id);
  if(i < 0) return;
  S.deck.splice(i, 1); save(); renderDeck(); renderHome();
}

/* --- 玩法 --- */
function renderPlay(){
  $("shSheetBody").innerHTML =
    '<p class="sh-lead"><b>三张角色牌，三张全倒才算输</b>：你和对手各出 3 张角色牌，每张 16 点生命（5★ 18 点）。只有「出战」的那张能出手，也只能被打；单张被击倒不算输，换人接着打。</p>' +
    '<p class="sh-lead"><b>唯一资源是元素骰</b>：每回合投 <b>3 枚</b>（保底至少 1 枚与出战同色），可以重投一次，回合结束不保留。投骰阶段点「答题」还能加骰：最多答 3 题，答对 1 题多拿 1 枚<b>万能骰</b>，答错不给；万能骰能当任何元素用。</p>' +
    '<p class="sh-lead"><b>三种花法</b>：普通攻击 1 枚同色 + 2 枚任意（伤害 2）；技能 3 枚同色（伤害 3~5，星级越高越疼）；切换出战 1 枚任意骰。骰子不够，可以弃一张手牌做「元素调和」，换成 1 枚出战元素的骰子。</p>' +
    '<p class="sh-lead"><b>只有一个技能键，靠充能升级</b>：普攻或技能各攒 1 点充能，满 2 点（5★ 3 点）后同一个键自动变强化版，充能清零、数值和效果一起抬一档。技能栏右上角一直显示充能进度。</p>' +
    '<p class="sh-lead"><b>英雄不再通用，每一张有自己的招式</b>：<b>5★ 的 34 张各带一个专属机制，同星级没有两张是同一套打法</b> —— 德古拉吸血、陨星天罚、达古琉璐把人拖进深海、波塞冬用海龙卷卷住不能换人、李白攒酒意、夜明攒剑意斩杀回充能、星斗挂星痕引爆、祖冲之割圆叠伤、绯弦共鸣翻倍、衡玑玉衡预知答对、米迦勒圣盾反击、圣痕骑士把护盾化作伤害、燧人埋余烬、美人鱼把对方手牌冲走……4★ 里撒旦、樱花九尾、神灯、美杜莎、祖冲之、青龙、独角兽、图灵、伊卡洛斯、雷鸣骑士也各有专属机制，其余 3★／4★ 是「伤害 + 本元素效果」的通用招式。对局里点任意一张角色牌就能看它的技能全文，卡面上会挂状态角标（酒意、剑意、余烬、星痕、圣盾、石化、封印、漩涡）。</p>' +
    '<p class="sh-lead"><b>出手是轮流来的</b>：技能、换人算「战斗行动」，做完就轮到对手；打行动牌、元素调和算「快速行动」，还能接着动。先宣布结束回合的一方下回合先手，每回合结束双方各抽 2 张。</p>' +
    '<p class="sh-lead"><b>附着与反应</b>：火焰、冰霜、雷电、自然这四种攻击会给目标挂上同元素附着，换成另一种元素打上去就触发反应；机械不附着、也不参与反应，任何元素打它都是平伤；神圣与暗影不附着，但打在已有附着的目标上照样触发反应。</p>' +
    '<div class="sh-tb react">' +
      reactTable() +
    '</div>' +
    '<p class="sh-note"><b>元素克制</b>（单向环）：火焰 → 自然 → 冰霜 → 雷电 → 机械 → 火焰，神圣 ⇄ 暗影互克。克制伤害 +2，被克伤害 −1。</p>' +
    '<p class="sh-note"><b>3★／4★ 的通用招式按元素分</b>：火焰、雷电技能追 1 点伤害，冰霜让对方下回合伤害 −1，机械与神圣各加 1 护盾，自然回 1 点生命，暗影无视护盾；强化版更狠：火焰烧后台 2 点、冰霜直接冻住、雷电穿透后台、机械 2 护盾、自然全队回 3、神圣回 4 再加盾。带专属机制的卡不吃这一套，按自己的说明结算。</p>' +
    '<div class="sh-rows">' +
      '<button class="sh-btn" id="playTut">看一遍新手教学</button>' +
      '<button class="sh-btn ghost" id="playReset">重置存档</button>' +
    '</div>';
  $("playTut").onclick = function(){
    S.tutDone = 0; save();
    hide(); B.startBattle(S.deck.map(function(id){ return HERO[id]; }), true, myHero() ? myHero().id : DEFAULT_HERO);
  };
  $("playReset").onclick = function(){
    if(!confirm("重置会清空金币、卡包和收藏，确定吗？")) return;
    try{ localStorage.removeItem(KEY); }catch(e){}
    S = starter(); save(); closeSheet(); show();
    toast("存档已重置，已重新发放新手礼包");
  };
}

/* 反应表（与 duel.js 的 REACT 保持同一口径） */
const PLAY_REACT = [
  ["汽化", "火焰 + 冰霜", "伤害 +2，目标下回合受到的伤害 −1"],
  ["爆燃", "火焰 + 雷电", "伤害 +2，强制对方换人"],
  ["燎原", "火焰 + 自然", "伤害 +1，附上燃烧烈焰"],
  ["降阻", "冰霜 + 雷电", "伤害 +1，对方后台各 1 点穿透"],
  ["明蚀", "神圣 + 暗影", "伤害 +2，无视护盾"]
];
function reactTable(){
  return '<div class="tb-row tb-head"><span class="tb-el">反应</span><span class="tb-kw">元素组合</span><span class="tb-tx">效果</span></div>' +
    PLAY_REACT.map(function(r){
      return '<div class="tb-row"><span class="tb-el">' + r[0] + '</span><span class="tb-kw">' + r[1] + '</span><span class="tb-tx">' + r[2] + '</span></div>';
    }).join("");
}

/* ---------- 对局 ---------- */
/* --- 出题范围 --- */
function renderQuiz(){
  const B = quizBank();
  if(!B){ $("shSheetBody").innerHTML = '<p class="sh-lead">题库没加载出来，刷新一下试试。</p>'; return; }
  const sc = quizScope();
  const chip = function(on, txt, kind, val){
    return '<button class="qz-chip' + (on ? ' on' : '') + '" data-k="' + kind + '" data-v="' + val + '">' + txt + '</button>';
  };
  $("shSheetBody").innerHTML =
    '<p class="sh-lead">这里是知识练习的出题范围：科目、年级各选至少一项。对战本身靠元素骰，不再答题换资源，所以这里改动不影响对局胜负。</p>' +
    '<div class="sh-sub">科目</div>' +
    '<div class="qz-chips" id="scSubs">' + B.subs.map(function(x){ return chip(sc.subs.indexOf(x) >= 0, x, "sub", x); }).join("") + '</div>' +
    '<div class="sh-sub">年级</div>' +
    '<div class="qz-chips" id="scGrades">' + B.grades.map(function(x){ return chip(sc.grades.indexOf(x) >= 0, x.replace("上册",""), "grade", x); }).join("") + '</div>' +
    '<p class="sh-hint">范围内共 <b>' + quizCount(sc) + '</b> 道题（题库总计 ' + B.items.length + ' 道，来自《边境守城》）</p>';
  $("shSheetFoot").innerHTML = '<button class="sh-btn" id="scDone">好了，回去开打</button>';
  bindScopeChips(renderQuiz);
  $("scDone").onclick = function(){ closeSheet(); };
}

/* 科目 / 年级 胶囊的统一绑定：至少留一项；改完回调重画自己那一屏 */
function bindScopeChips(rerender){
  Array.prototype.forEach.call(document.querySelectorAll("#shSheetBody .qz-chip"), function(el){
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
      saveQuizScope(isSub ? { subs:list, grades:now.grades } : { subs:now.subs, grades:list });
      rerender();
      renderScope();
    };
  });
}

/* 开打前的赛前设置：先把科目 / 年级 定下来，再进换牌 */
function renderSetup(){
  const Bk = quizBank();
  if(!Bk){
    $("shSheetBody").innerHTML = '<p class="sh-lead">对局靠投元素骰付费用，三张角色牌就看你的卡组；知识练习的题库这会儿没加载出来，不影响开打。</p>';
    $("shSheetFoot").innerHTML =
      '<button class="sh-btn" id="suGo">开打</button>' +
      '<button class="sh-btn ghost" id="suCancel">再想想</button>';
    $("suGo").onclick = function(){ closeSheet(); beginBattle(); };
    $("suCancel").onclick = function(){ closeSheet(); };
    return;
  }
  const sc = quizScope();
  const chip = function(on, txt, kind, val){
    return '<button class="qz-chip' + (on ? ' on' : '') + '" data-k="' + kind + '" data-v="' + val + '">' + txt + '</button>';
  };
  $("shSheetBody").innerHTML =
    '<p class="sh-lead">这里选的就是对局里「答题」用的题库：每回合投骰时最多答 3 题，<b>答对 1 题多拿 1 枚万能骰</b>，所以范围和你的水平越贴，起手越宽裕。</p>' +
    '<div class="sh-sub">科目</div>' +
    '<div class="qz-chips" id="suSubs">' + Bk.subs.map(function(x){ return chip(sc.subs.indexOf(x) >= 0, x, "sub", x); }).join("") + '</div>' +
    '<div class="sh-sub">年级</div>' +
    '<div class="qz-chips" id="suGrades">' + Bk.grades.map(function(x){ return chip(sc.grades.indexOf(x) >= 0, x, "grade", x); }).join("") + '</div>' +
    '<p class="sh-hint">范围内共 <b>' + quizCount(sc) + '</b> 道题（题库总计 ' + Bk.items.length + ' 道，来自《边境守城》）；科目和年级各至少留一项。</p>' +
    '<p class="sh-note">选了就按这个范围出题；对局中途不能改，想换范围回首页重新选，下一局生效。</p>';
  $("shSheetFoot").innerHTML =
    '<button class="sh-btn" id="suGo">开打</button>' +
    '<button class="sh-btn ghost" id="suCancel">再想想</button>';
  bindScopeChips(renderSetup);
  $("suGo").onclick = function(){ closeSheet(); beginBattle(); };
  $("suCancel").onclick = function(){ closeSheet(); };
}

/* 点「开始对战」：先校验牌组，再判断要不要进教学；都不是就先弹赛前设置定出题范围 */
function startBattle(){
  const bad = deckValid();
  if(bad){ toast(bad); openSheet("deck"); return; }
  const skipTut = /[?&]tut=0/.test(location.search);
  const tut = !S.tutDone && !skipTut;
  if(tut){ S.tutDone = 1; save(); beginBattle(true); return; }
  beginBattle();
}

/* 真正开打（教学局直接进，普通局从赛前设置里点「就按这个范围开打」） */
function beginBattle(forceTut){
  const list = S.deck.map(function(id){ return HERO[id]; });
  const skipTut = /[?&]tut=0/.test(location.search);
  const tut = typeof forceTut === "boolean" ? forceTut : false;
  if(tut && !skipTut){ S.tutDone = 1; save(); }
  hide();
  B.startBattle(list, tut, myHero() ? myHero().id : DEFAULT_HERO);
}

/* 打完结算：给金币，把奖励写进结算弹窗 */
document.addEventListener("bc:end", function(ev){
  if(!S) return;
  const res = ev && ev.detail ? ev.detail.res : 0;
  const base = res === 1 ? 90 : (res === -1 ? 30 : 45);
  let extra = 0, extraTxt = "";
  if(res === 1){
    const today = new Date().toISOString().slice(0, 10);
    if(S.lastWinDay !== today){
      S.lastWinDay = today; extra = 60; extraTxt = "（当日首胜 +60）";
    }
    S.wins = (S.wins|0) + 1;
  }
  S.gold += base + extra;
  S.games = (S.games|0) + 1;
  save();
  dailyBump("g", 1);
  refreshWallet();
  const actions = document.querySelector("#modalBody .end-actions");
  if(actions && !document.querySelector("#modalBody .end-reward")){
    actions.insertAdjacentHTML("beforebegin",
      '<div class="end-reward">金币 +' + (base + extra) + extraTxt + '</div>');
  }
});

function refreshWallet(){
  if(!S) return;
  $("shGold").textContent = S.gold;
  $("shDust").textContent = S.dust;
  $("shProg").textContent = "胜 " + (S.wins|0) + " 场 · 对局 " + (S.games|0) + " 场 · 收藏 " + ownedTotal() + "/" + CARDS.length;
  renderDailyChip();
}

/* ---------- 外壳显隐 ---------- */
function hide(){ $("shell").classList.add("hide"); }
function show(){
  renderHome();
  $("shell").classList.remove("hide");
}

/* ---------- 事件 ---------- */
function wire(){
  $("shPlay").onclick = startBattle;
  const scopeBtn = $("shScope");
  if(scopeBtn) scopeBtn.onclick = function(){ openSheet("quiz"); };
  const heroBtn = $("shHero");
  if(heroBtn) heroBtn.onclick = function(){ openSheet("hero"); };
  Array.prototype.forEach.call(document.querySelectorAll(".sh-entry"), function(el){
    el.onclick = function(){ openSheet(el.dataset.go); };
  });
  const how = $("shHowto");
  if(how) how.onclick = function(){ openSheet("play"); };
  const dy = $("shDaily");
  if(dy) dy.onclick = function(){ openSheet("quest"); };
  $("shSheetClose").onclick = closeSheet;
  $("shSheet").onclick = function(e){ if(e.target === $("shSheet")) closeSheet(); };
  $("shDetail").onclick = function(e){ if(e.target === $("shDetail")) closeDetail(); };
}

function toast(msg){
  if(B.toast) B.toast(msg);
}

/* ---------- 启动 ---------- */
function boot(skipTut){
  S = load(); save();
  wire();
  show();
  try{ PK_SND.load(); }catch(e){}
  if(/[?&]battle=1/.test(location.search) && !skipTut) startBattle();
}

window.__SHELL = {
  boot: boot,
  open: show,
  hide: hide,
  get S(){ return S; },
  save: save,
  deckValid: deckValid,
  autoFill: autoFill,
  openPack: openPackFlow,
  startBattle: startBattle,
  quizScope: quizScope, quizCount: quizCount, openScope: function(){ openSheet("quiz"); },
  grant: function(gold, dust, pack){
    S.gold += gold|0; S.dust += dust|0;
    if(pack) S.packs[pack] = (S.packs[pack]|0) + 1;
    save(); renderHome();
  },
  reset: function(){ try{ localStorage.removeItem(KEY); }catch(e){} S = starter(); save(); show(); },
  hero: myHero, setHero: function(id){ S.hero = id; save(); renderHome(); },
  /* 音效/演出自测：不消耗卡包、不改存档 */
  demoReveal: function(kind, tier){
    const pool = [3,4,5].map(function(st){
      const arr = CARDS.filter(function(h){ return (h.star||3) === st; });
      return arr[Math.floor(Math.random()*arr.length)];
    }).concat([5,4].map(function(st){
      const arr = CARDS.filter(function(h){ return (h.star||3) === st; });
      return arr[Math.floor(Math.random()*arr.length)];
    }));
    const res = pool.map(function(h){ return { h:h, dup:false }; });
    const pick = function(st){ const a = CARDS.filter(function(x){ return (x.star||3) === st; }); return a[Math.floor(Math.random()*a.length)]; };
    if(tier === "R"){ res.forEach(function(r){ if((r.h.star||3) !== 3) r.h = pick(3); }); }
    if(tier === "SR"){ res.forEach(function(r){ if((r.h.star||3) > 4) r.h = pick(4); }); }
    showReveal(res, kind || "normal", tier);
    return true;
  },
  sndLoad: function(){ try{ PK_SND.load(); }catch(e){} return PK_SND.ready(); },
  sndRecStart: function(){ return PK_SND.recStart(); },
  sndRecStop: function(){ return PK_SND.recStop(); }
};
})();
