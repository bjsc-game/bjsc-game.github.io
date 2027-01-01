/* 边境游戏站 · 通用账号登录门（v1）
 *
 * 每个游戏各自一套账号：在这个游戏注册的账号，只属于这个游戏；
 * 登录后的存档按账号隔离（不同账号各存一份，互不覆盖），本机换人玩不会串档。
 * 用法：在每个游戏的 index.html 里，放在所有游戏脚本之前（head 里越前越好）：
 *   <script src="/assets/account-gate.js?v=1"
 *           data-game="escape" data-name="逃离自习室"
 *           data-accent="#8fbf6a" data-theme="dark" data-chip="br"></script>
 *
 * data-chip：登录后那枚小按钮的位置 br 右下 / bl 左下 / off 不显示。
 * 管理员密码默认与边境守城老师密码一致，可用 data-admin 覆盖。
 */
(function () {
  'use strict';

  var RAW;
  try { RAW = window.localStorage; } catch (e) { return; }   /* 隐私模式禁用了存储：不拦人，直接放行 */

  var S = document.currentScript || (function () { var a = document.getElementsByTagName('script'); return a[a.length - 1]; })();
  var D = S && S.dataset ? S.dataset : {};
  var GAME = D.game || (location.pathname.split('/').filter(Boolean)[0] || 'root');
  var NAME = D.name || '这个游戏';
  var ACCENT = D.accent || '#5FA83A';
  var DARK = D.theme === 'dark';
  var CHIP = D.chip || 'br';
  var ADMIN = String(D.admin || '3205862');

  /* 老师测试入口：一个预留的独立账号，不与任何学生账号共用存档 */
  var T_ID = 'teacher', T_NAME = '龙龙老师', T_PWD = String(D.tpwd || ADMIN);

  var K_ACC = 'AG_A::' + GAME;
  var K_SES = 'AG_S::' + GAME;
  var PFX = 'AGx::' + GAME + '::';          /* 账号数据的命名空间前缀 */
  var TMP = 'AGtmp::' + GAME + '::';        /* 未登录时页面写盘先落这里，别污染真存档 */

  /* ---------- 账号存储 ---------- */
  function accs() {
    try { var a = JSON.parse(RAW.getItem(K_ACC) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function saveAccs(a) { try { RAW.setItem(K_ACC, JSON.stringify(a)); } catch (e) {} }
  function hash(t) { var h = 5381; t = String(t); for (var i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return 'p' + h.toString(36); }
  function pwdOk(v) { return /^[0-9]{4,8}$/.test(String(v || '')); }
  function byName(n) { n = String(n || '').trim(); var l = accs(); for (var i = 0; i < l.length; i++) if (l[i].name === n) return l[i]; return null; }
  function byId(id) { var l = accs(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function sid() { return RAW.getItem(K_SES) || ''; }
  function cur() {
    var id = sid();
    if (!id) return null;
    if (id === T_ID) return { id: T_ID, name: T_NAME, teacher: true };
    return byId(id);
  }
  function newId() { return 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  /* ---------- 存储隔离：把 localStorage 换成"带账号前缀"的视图 ---------- */
  var shimOn = false, shimPfx = '';
  function keysOf(pfx) {
    var out = [];
    for (var i = 0; i < RAW.length; i++) {
      var k = RAW.key(i);
      if (k && k.indexOf(pfx) === 0) out.push(k.slice(pfx.length));
    }
    return out;
  }
  function installShim(pfx) {
    if (shimOn) return;
    shimPfx = pfx;
    var api = {
      getItem: function (k) { return RAW.getItem(pfx + String(k)); },
      setItem: function (k, v) { RAW.setItem(pfx + String(k), String(v)); },
      removeItem: function (k) { RAW.removeItem(pfx + String(k)); },
      clear: function () { keysOf(pfx).forEach(function (k) { RAW.removeItem(pfx + k); }); },
      key: function (i) { return keysOf(pfx)[i] || null; }
    };
    Object.defineProperty(api, 'length', { get: function () { return keysOf(pfx).length; } });
    try {
      Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return api; } });
      shimOn = true;
    } catch (e) { /* 个别浏览器不让改写：照常能玩，只是不隔离 */ }
  }

  /* 这几款游戏此前没有账号体系、也就没有"已注册的老玩家"（只有《边境守城》有），
   * 所以不做老存档迁移：每个账号一律从零开始，本机以前那份没分账号的进度不再启用。
   * 那些旧键原样留在本机不动，既不读也不往任何账号里塞。 */

  /* ---------- 已登录：装隔离视图直接放行；未登录：写盘先入临时空间、再盖登录门 ---------- */
  var me = cur();
  /* 老师账号 = 全解锁 + 无限资源（assets/teacher-perks.js 读这个标记） */
  try { window.AG_TEACHER = !!(me && me.teacher); window.AG_TEACHER_GAME = GAME; } catch (e) {}
  if (me) {
    installShim(PFX + me.id + '::');
  } else {
    installShim(TMP + 'guest::');
  }

  var CSS = [
    '.ag-root{position:fixed;inset:0;z-index:99990;display:flex;align-items:center;justify-content:center;padding:18px;',
    'background:radial-gradient(120% 90% at 50% 0%,' + (DARK ? 'rgba(30,44,38,.97),rgba(8,12,14,.985)' : 'rgba(250,248,242,.985),rgba(238,236,228,.99)') + ');',
    '-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);',
    'font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;-webkit-tap-highlight-color:transparent}',
    '.ag-card{width:min(360px,94vw);max-height:88vh;overflow:auto;padding:22px 18px 16px;border-radius:22px;box-sizing:border-box;',
    'background:' + (DARK ? 'rgba(20,26,30,.96)' : '#fffdfa') + ';color:' + (DARK ? '#e9f0ee' : '#3a322c') + ';',
    'border:1px solid ' + (DARK ? 'rgba(150,190,170,.22)' : 'rgba(120,100,70,.16)') + ';',
    'box-shadow:0 26px 64px rgba(0,0,0,.42)}',
    '.ag-badge{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 9px;border-radius:999px;font-size:11px;',
    'font-weight:900;letter-spacing:.4px;color:#fff;background:' + ACCENT + ';opacity:.92}',
    '.ag-title{font-size:19px;font-weight:900;margin:12px 0 4px;letter-spacing:.3px}',
    '.ag-sub{font-size:12px;line-height:1.65;color:' + (DARK ? 'rgba(210,228,220,.62)' : 'rgba(58,50,44,.58)') + ';margin:0 0 16px}',
    '.ag-lab{display:block;font-size:11.5px;font-weight:800;margin:12px 0 6px;color:' + (DARK ? 'rgba(210,228,220,.62)' : 'rgba(58,50,44,.58)') + '}',
    '.ag-in{width:100%;height:46px;box-sizing:border-box;border-radius:13px;padding:0 13px;font-size:16px;outline:none;',
    'border:1px solid ' + (DARK ? 'rgba(150,190,170,.26)' : 'rgba(120,100,70,.2)') + ';',
    'background:' + (DARK ? 'rgba(255,255,255,.05)' : 'rgba(120,100,70,.045)') + ';color:inherit;',
    'transition:border-color .15s}',
    '.ag-in:focus{border-color:' + ACCENT + '}',
    '.ag-pwd{letter-spacing:4px;font-size:18px}',
    '.ag-btn{width:100%;height:48px;margin-top:16px;border:0;border-radius:14px;font-size:16px;font-weight:900;color:#fff;',
    'background:' + ACCENT + ';cursor:pointer;box-shadow:0 8px 20px ' + ACCENT + '44;transition:transform .12s,filter .12s}',
    '.ag-btn:active{transform:translateY(1px);filter:brightness(.96)}',
    '.ag-btn.ghost{height:44px;font-size:14px;font-weight:800;background:transparent;color:inherit;box-shadow:none;',
    'border:1px solid ' + (DARK ? 'rgba(150,190,170,.28)' : 'rgba(120,100,70,.22)') + ';margin-top:10px}',
    '.ag-err{min-height:17px;margin:9px 0 0;font-size:12px;line-height:1.4;color:#e0613c}',
    '.ag-tip{margin:14px 0 0;font-size:11px;line-height:1.7;text-align:center;color:' + (DARK ? 'rgba(210,228,220,.5)' : 'rgba(58,50,44,.46)') + '}',
    '.ag-link{color:' + (DARK ? '#9ad0a8' : '#3f7a2c') + ';text-decoration:underline;cursor:pointer}',
    '.ag-row{display:flex;gap:10px;margin-top:12px}',
    '.ag-chip{position:fixed;z-index:9990;width:30px;height:30px;padding:0;border:0;border-radius:999px;display:flex;',
    'align-items:center;justify-content:center;font-size:13px;font-weight:900;color:#fff;background:' + ACCENT + ';',
    'opacity:.42;cursor:pointer;box-shadow:0 5px 14px rgba(0,0,0,.26);transition:opacity .15s;-webkit-tap-highlight-color:transparent}',
    '.ag-chip:hover,.ag-chip:active{opacity:.95}',
    '.ag-chip.br{right:8px;bottom:8px}.ag-chip.bl{left:8px;bottom:8px}',
    '.ag-who{font-size:13px;line-height:1.8;margin:2px 0 0}',
    '.ag-who b{font-size:15px}',
    '.ag-tip-sep{opacity:.45;margin:0 6px}',
    /* 手机横屏这种矮屏：整张卡压缩，保证登录按钮一定在屏内 */
    '@media (max-height:560px){.ag-root{padding:10px}.ag-card{padding:14px 14px 10px;border-radius:18px}',
    '.ag-title{font-size:16px;margin:8px 0 2px}.ag-sub{font-size:11px;line-height:1.5;margin:0 0 8px}',
    '.ag-lab{margin:8px 0 4px;font-size:11px}.ag-in{height:38px;border-radius:11px;font-size:15px}',
    '.ag-pwd{font-size:16px;letter-spacing:3px}.ag-btn{height:42px;margin-top:10px;font-size:15px}',
    '.ag-btn.ghost{height:38px;font-size:13px;margin-top:7px}.ag-err{min-height:14px;margin-top:6px}',
    '.ag-tip{margin-top:8px;font-size:10.5px}}',
    '@media (max-height:400px){.ag-sub{display:none}.ag-card{max-height:96vh}.ag-tip{display:none}}'
  ].join('');

  function style() {
    var s = document.createElement('style');
    s.id = 'ag-style'; s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var root = null, mode = 'login';

  function view() {
    if (mode === 'reg') {
      return '<span class="ag-badge">' + esc(NAME) + '</span>' +
        '<div class="ag-title">注册新账号</div>' +
        '<p class="ag-sub">账号名就是登录名，起一个自己记得住的。这个账号只属于《' + esc(NAME) + '》，别的游戏要另外注册。</p>' +
        '<label class="ag-lab" for="agName">账号名</label>' +
        '<input id="agName" class="ag-in" type="text" maxlength="12" autocomplete="off" autocapitalize="off" placeholder="比如 龙龙">' +
        '<label class="ag-lab" for="agPwd">密码（4~8 位数字）</label>' +
        '<input id="agPwd" class="ag-in ag-pwd" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password" placeholder="数字密码">' +
        '<label class="ag-lab" for="agPwd2">再输一次密码</label>' +
        '<input id="agPwd2" class="ag-in ag-pwd" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password" placeholder="数字密码">' +
        '<p class="ag-err" id="agErr"></p>' +
        '<button class="ag-btn" id="agDo">注册并进入</button>' +
        '<button class="ag-btn ghost" id="agBack">返回登录</button>' +
        '<p class="ag-tip">密码丢了不要紧，可以用管理员密码重置</p>';
    }
    if (mode === 'teacher') {
      return '<span class="ag-badge">' + esc(NAME) + '</span>' +
        '<div class="ag-title">老师测试入口</div>' +
        '<p class="ag-sub">输入老师密码，进的是单独的测试账号（' + esc(T_NAME) + '），存档独立、和学生的进度完全分开。</p>' +
        '<label class="ag-lab" for="agAdmin">老师密码</label>' +
        '<input id="agAdmin" class="ag-in ag-pwd" type="password" inputmode="numeric" maxlength="12" autocomplete="off" placeholder="老师密码">' +
        '<p class="ag-err" id="agErr"></p>' +
        '<button class="ag-btn" id="agDo">进入老师测试账号</button>' +
        '<button class="ag-btn ghost" id="agBack">返回登录</button>';
    }
    if (mode === 'reset') {
      return '<span class="ag-badge">' + esc(NAME) + '</span>' +
        '<div class="ag-title">重置密码</div>' +
        '<p class="ag-sub">输入账号名和你记得的管理员密码，再设一个新密码。</p>' +
        '<label class="ag-lab" for="agName">账号名</label>' +
        '<input id="agName" class="ag-in" type="text" maxlength="12" autocomplete="off" placeholder="账号名">' +
        '<label class="ag-lab" for="agAdmin">管理员密码</label>' +
        '<input id="agAdmin" class="ag-in ag-pwd" type="password" inputmode="numeric" maxlength="12" autocomplete="off" placeholder="问老师要">' +
        '<label class="ag-lab" for="agPwd">新密码（4~8 位数字）</label>' +
        '<input id="agPwd" class="ag-in ag-pwd" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password" placeholder="新密码">' +
        '<p class="ag-err" id="agErr"></p>' +
        '<button class="ag-btn" id="agDo">设好新密码</button>' +
        '<button class="ag-btn ghost" id="agBack">返回登录</button>';
    }
    return '<span class="ag-badge">' + esc(NAME) + '</span>' +
      '<div class="ag-title">登录你的账号</div>' +
      '<p class="ag-sub">先登录才能玩。每款游戏各一套账号，进度跟着账号走、互相看不到；新账号从零开始。</p>' +
      '<label class="ag-lab" for="agName">账号名</label>' +
      '<input id="agName" class="ag-in" type="text" maxlength="12" autocomplete="off" autocapitalize="off" placeholder="你的账号名">' +
      '<label class="ag-lab" for="agPwd">密码</label>' +
      '<input id="agPwd" class="ag-in ag-pwd" type="password" inputmode="numeric" maxlength="8" autocomplete="current-password" placeholder="数字密码">' +
      '<p class="ag-err" id="agErr"></p>' +
      '<button class="ag-btn" id="agDo">登录开始玩</button>' +
      '<button class="ag-btn ghost" id="agReg">注册新账号</button>' +
      '<p class="ag-tip"><span class="ag-link" id="agForgot">忘记密码？用管理员密码重置</span>' +
      '<span class="ag-tip-sep">·</span><span class="ag-link" id="agTeacher">老师入口</span></p>';
  }

  function render() {
    style();
    if (!root) {
      root = document.createElement('div');
      root.className = 'ag-root';
      (document.body || document.documentElement).appendChild(root);
    }
    root.innerHTML = '<div class="ag-card">' + view() + '</div>';
    bind();
    setTimeout(function () { var n = document.getElementById('agName'); if (n) { try { n.focus(); } catch (e) {} } }, 60);
  }

  function err(t) { var e = document.getElementById('agErr'); if (e) e.textContent = t || ''; }
  function val(id) { var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; }

  function enter(acc) {
    try {
      RAW.setItem(K_SES, acc.id);   /* 新账号一律空档，不继承本机旧进度 */
    } catch (e) {}
    location.reload();
  }

  function bind() {
    var doBtn = document.getElementById('agDo');
    if (doBtn) doBtn.onclick = submit;
    var back = document.getElementById('agBack');
    if (back) back.onclick = function () { mode = 'login'; render(); };
    var reg = document.getElementById('agReg');
    if (reg) reg.onclick = function () { mode = 'reg'; render(); };
    var fg = document.getElementById('agForgot');
    if (fg) fg.onclick = function () { mode = 'reset'; render(); };
    var tc = document.getElementById('agTeacher');
    if (tc) tc.onclick = function () { mode = 'teacher'; render(); };
    var pass = [document.getElementById('agName'), document.getElementById('agPwd'), document.getElementById('agPwd2'), document.getElementById('agAdmin')];
    pass.forEach(function (el) {
      if (!el) return;
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); submit(); }
      });
    });
  }

  function submit() {
    var name = val('agName'), pwd = val('agPwd');
    if (mode === 'teacher') {
      if (String(val('agAdmin')) !== T_PWD) { err('老师密码不对'); return; }
      try {
        RAW.setItem(K_SES, T_ID);
        RAW.setItem('AG_T::' + GAME, '1');
      } catch (e) {}
      location.reload();
      return;
    }
    if (mode === 'reg') {
      var p2 = val('agPwd2');
      if (name.length < 1) { err('先起一个账号名'); return; }
      if (!pwdOk(pwd)) { err('密码要 4~8 位数字'); return; }
      if (pwd !== p2) { err('两次密码不一样'); return; }
      if (name === T_NAME) { err('这个名字是老师测试号专用的，换一个'); return; }
      if (byName(name)) { err('这个账号名已经有人用了，换一个'); return; }
      var acc = { id: newId(), name: name, pwd: hash(pwd), at: Date.now() };
      var list = accs(); list.push(acc); saveAccs(list);
      enter(acc);
      return;
    }
    if (mode === 'reset') {
      var adm = val('agAdmin'), a = byName(name);
      if (!a) { err('没有这个账号，名字要一模一样'); return; }
      if (adm !== ADMIN) { err('管理员密码不对'); return; }
      if (!pwdOk(pwd)) { err('新密码要 4~8 位数字'); return; }
      a.pwd = hash(pwd); saveAccs(accs().map(function (x) { return x.id === a.id ? a : x; }));
      err('');
      mode = 'login';
      render();
      var e2 = document.getElementById('agErr'); if (e2) e2.style.color = '#3f7a2c';
      if (e2) e2.textContent = '密码已重置，用新密码登录';
      return;
    }
    if (name === T_NAME) { err('老师测试账号请从下面的「老师入口」进'); return; }
    var hit = byName(name);
    if (!hit) { err('没有这个账号，先注册一个'); return; }
    if (!pwdOk(pwd) && !pwd) { err('请输入密码'); return; }
    if (hash(pwd) !== hit.pwd) { err('账号或密码不对，再试一次'); return; }
    enter(hit);
  }

  /* ---------- 登录后的账号小按钮 / 面板 ---------- */
  function logout() {
    try { RAW.removeItem(K_SES); RAW.removeItem('AG_T::' + GAME); } catch (e) {}
    location.reload();
  }

  function panel() {
    style();
    var a = cur() || { name: '未登录' };
    var wrap = document.createElement('div');
    wrap.className = 'ag-root';
    wrap.innerHTML = '<div class="ag-card">' +
      '<span class="ag-badge">' + esc(NAME) + '</span>' +
      '<div class="ag-title">当前账号</div>' +
      '<p class="ag-who">《' + esc(NAME) + '》<br><b>' + esc(a.name) + (a.teacher ? ' · 教师测试' : '') + '</b></p>' +
      (a.teacher
        ? '<p class="ag-sub" style="margin-top:10px">这是老师的独立测试账号，存档单独一份，学生账号看不到它、它也拿不到学生的进度。</p>'
        : '<p class="ag-sub" style="margin-top:10px">这个账号的进度只有你能看到；换账号就会读到那个人自己的存档。</p>') +
      '<button class="ag-btn ghost" id="agSwap">' + (a.teacher ? '换学生账号' : '切换账号') + '</button>' +
      '<button class="ag-btn ghost" id="agOut">退出登录</button>' +
      '<button class="ag-btn" id="agClose">继续玩</button>' +
      '</div>';
    document.body.appendChild(wrap);
    wrap.querySelector('#agSwap').onclick = logout;
    wrap.querySelector('#agOut').onclick = logout;
    wrap.querySelector('#agClose').onclick = function () { wrap.remove(); };
  }

  var chipEl = null;
  function chip() {
    if (CHIP === 'off' || !cur()) return;
    style();
    var b = document.createElement('button');
    b.className = 'ag-chip ' + (CHIP === 'bl' ? 'bl' : 'br');
    b.type = 'button';
    b.title = '账号：' + cur().name;
    b.textContent = cur().teacher ? '师' : '👤';
    b.onclick = panel;
    chipEl = b;
    document.body.appendChild(b);
  }

  /* 登录门挡在最上面时，别让按键漏到游戏里 */
  ['keydown', 'keyup', 'keypress'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      if (!root) return;
      var t = e.target;
      if (t && t.closest && t.closest('.ag-root')) return;
      e.stopPropagation();
      if (ev === 'keydown') e.preventDefault();
    }, true);
  });

  function bootChip() { chip(); }

  window.__AG = me
    ? { game: GAME, account: { id: me.id, name: me.name }, teacher: !!me.teacher, logout: logout, panel: panel }
    : { game: GAME, account: null, teacher: false, logout: logout, panel: panel };

  /* 有的游戏启动时会清空/重写 body，把门或头像一起抹掉——掉了就自己挂回去 */
  function reattach() {
    if (!document.body) return;
    if (root && root.parentNode !== document.body) document.body.appendChild(root);
    if (chipEl && chipEl.parentNode !== document.body) document.body.appendChild(chipEl);
  }
  var guarded = false;
  function guard() {
    if (guarded) return; guarded = true;
    try { new MutationObserver(reattach).observe(document.body, { childList: true }); } catch (e) {}
    setInterval(reattach, 1000);
  }
  function start() {
    if (me) { if (!chipEl) bootChip(); } else if (!root) { render(); }
    reattach();
    if (document.body) guard();
  }

  if (!me) render();            /* 立刻挂门，不等游戏脚本，避免先闪一下游戏画面 */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
