/* 边境游戏站 · 教师测试账号的「全解锁 + 无限资源」
 *
 * 只在账号门判定当前是老师账号时生效（window.AG_TEACHER 由 assets/account-gate.js 置位），
 * 学生账号一律不碰。做法是等游戏把状态对象建好后，把资源顶到「够用不完」的量，
 * 之后每 1.2 秒补一次，所以在游戏里怎么花都花不完。
 *
 * 用法：放在游戏自己的 js 之后、</body> 之前，一行即可：
 *   <script src="/assets/teacher-perks.js?v=1"></script>
 */
(function () {
  'use strict';
  if (!window.AG_TEACHER) return;

  var GAME = window.AG_TEACHER_GAME || (location.pathname.split('/').filter(Boolean)[0] || '');
  var BIG = 999999;
  var cardsShown = false;

  var PERKS = {
    /* 逃离自习室：粉笔、手电电量、门禁卡、钥匙、体力（喘） */
    escape: function () {
      var e = window.__esc;
      if (!e || !e.G) return false;
      var G = e.G, P = e.P;
      if (typeof G.chalk === 'number') G.chalk = Math.max(G.chalk, 99);
      G.hasCard = true;
      G.hasKey = true;
      G.winded = false;
      if (P && typeof P.bat === 'number') P.bat = 100;
      return true;
    },

    /* 百卡乱斗：金币 / 星尘 / 卡包 + 全部卡牌收藏 */
    cards: function () {
      var sh = window.__SHELL;
      if (!sh) return false;
      var S = null;
      try { S = sh.S; } catch (e) { return false; }
      if (!S) return false;
      S.gold = Math.max(S.gold | 0, BIG);
      S.dust = Math.max(S.dust | 0, BIG);
      if (S.packs) {
        S.packs.normal = Math.max(S.packs.normal | 0, 99);
        S.packs.epic = Math.max(S.packs.epic | 0, 99);
      }
      var list = (window.__BC && window.__BC.HEROES) || window.CARDS || null;
      if (list && S.coll) {
        list.forEach(function (c) {
          if (!c || !c.id) return;
          if (!S.coll[c.id]) S.coll[c.id] = 1;
        });
      }
      try { sh.save(); } catch (e) {}
      /* 首轮解锁后让界面按新数据重画一次（否则金币/图鉴数字还是旧的） */
      if (!cardsShown) {
        cardsShown = true;
        try { if (typeof sh.open === 'function') sh.open(); } catch (e) {}
      }
      return true;
    },

    /* 学跑校园：点券 + 全部英雄 + 每种道具 */
    runner: function () {
      var HS = window.HERO_STATE;
      if (!HS) return false;
      HS.ticket = Math.max(HS.ticket | 0, BIG);
      if (window.HEROES) HS.unlocked = window.HEROES.map(function (h) { return h.id; });
      if (window.PROPS) {
        HS.bag = HS.bag || {};
        window.PROPS.forEach(function (p) { HS.bag[p.id] = Math.max(HS.bag[p.id] | 0, 99); });
      }
      try { if (typeof saveHero === 'function') saveHero(); } catch (e) {}
      try { if (typeof renderHeroGrid === 'function') renderHeroGrid(); } catch (e) {}
      return true;
    },

    /* 摩天大楼：资金（有钱就能把楼层、店铺、设备全买下来） */
    skyscraper: function () {
      var S = window.SAVE;
      if (!S || typeof S !== 'object') return false;
      S.g = Math.max(S.g | 0, 99999999);
      try { localStorage.setItem('skyscraper.save', JSON.stringify(S)); } catch (e) {}
      return true;
    }
  };

  /* 有些游戏的数字是渲染时一次性写进 DOM 的，改完存档直接刷一次页面最稳 */
  var RELOAD = { runner: true, skyscraper: true };

  var fn = PERKS[GAME];
  if (!fn) return;

  var done = false, tries = 0;
  function tick() {
    var ok = false;
    try { ok = fn(); } catch (e) { ok = false; }
    if (ok) {
      if (!done) {
        done = true;
        if (RELOAD[GAME]) {
          try {
            var RK = 'agperk_re_' + GAME;
            if (!sessionStorage.getItem(RK)) { sessionStorage.setItem(RK, '1'); location.reload(); return; }
          } catch (e) {}
        }
        badge();
        /* 只在前 30 秒内重复补，之后放慢到 2 秒一次，够花就行，别一直抢 UI */
        setInterval(function () { try { fn(); } catch (e) {} }, 2000);
      }
    } else if (++tries > 200) {
      clearInterval(timer);      /* 约 20 秒还没就绪就放弃，别白耗 */
    }
  }
  var timer = setInterval(tick, 100);
  tick();

  /* 右上角一枚小标签，提醒「现在是教师版」 */
  function badge() {
    try {
      if (!document.body || document.getElementById('agPerkTip')) return;
      var d = document.createElement('div');
      d.id = 'agPerkTip';
      d.textContent = '教师测试 · 全解锁';
      d.style.cssText = 'position:fixed;right:8px;top:6px;z-index:9993;padding:3px 8px;border-radius:999px;' +
        'background:rgba(20,26,30,.72);color:#ffe9a8;font-size:10.5px;font-weight:800;letter-spacing:.3px;' +
        'font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;pointer-events:none;opacity:.9';
      document.body.appendChild(d);
      setInterval(function () {
        try { if (document.body && !document.getElementById('agPerkTip')) document.body.appendChild(d); } catch (e) {}
      }, 1000);
    } catch (e) {}
  }
})();
