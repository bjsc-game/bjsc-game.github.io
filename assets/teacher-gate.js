/* 边境游戏站 · 老师隐藏测试入口（v1）
 *
 * 首页左下角留一块「看不见」的热区：点开要老师密码，输对了才进得去；
 * 进去之后热区原地变成一枚小小的「师」按钮，点开就是本游戏的测试开关。
 * 学生看不到按钮，也不会误触；老师换设备只要输一次密码，之后记住。
 *
 * 用法（每个游戏 index.html 里，放在游戏自己的 js 之后）：
 *   <script>
 *     window.TEACHER_GATE = {
 *       game:'cards', name:'百卡乱斗', accent:'#6f5bd0', theme:'light',
 *       home:'#shell',                                    // 首页容器；不填就固定在视口左下
 *       items:[{ label:'金币 +5000', desc:'可选说明', fn:function(){ ... }, close:true }]
 *     };
 *   </script>
 *   <script src="../assets/teacher-gate.js?v=1"></script>
 */
(function () {
  'use strict';
  var C = window.TEACHER_GATE;
  if (!C || !C.game) return;

  var PWD  = String(C.pwd || '3205862');          /* 与边境守城的老师密码一致 */
  var ACC  = C.account || '龙龙老师';
  var KEY  = 'tg_ok_' + C.game;
  var AC   = C.accent || '#5FA83A';
  var DARK = C.theme === 'dark';
  var BG   = DARK ? 'rgba(18,24,34,.98)' : '#fffdf8';
  var INK  = DARK ? '#e9eff8' : '#3b2f26';
  var SUB  = DARK ? 'rgba(212,224,238,.62)' : 'rgba(59,47,38,.56)';
  var LINE = DARK ? 'rgba(160,190,220,.24)' : 'rgba(120,100,70,.18)';
  var SOFT = DARK ? 'rgba(255,255,255,.06)' : 'rgba(59,47,38,.05)';

  var CSS = [
    /* 热区：看不见，但能点 */
    '.tg-door{position:absolute;left:2px;bottom:2px;width:52px;height:48px;padding:0;margin:0;border:0;',
    'background:transparent;opacity:0;cursor:default;z-index:80;-webkit-tap-highlight-color:transparent;',
    'touch-action:manipulation}',
    '.tg-door.tg-fixed{position:fixed;left:4px;bottom:4px}',
    /* 左下角本来就有按钮的页面：热区缩到最角落，少挡东西 */
    '.tg-door.tg-compact{left:0;bottom:0;width:38px;height:38px}',
    /* 登录过之后：一枚低调的小按钮 */
    '.tg-chip{position:absolute;left:9px;bottom:9px;z-index:80;min-width:34px;height:34px;padding:0 7px;',
    'border-radius:999px;display:flex;align-items:center;justify-content:center;gap:3px;font-size:12.5px;',
    'font-weight:900;line-height:1;color:#fff;background:' + AC + ';border:0;opacity:.62;cursor:pointer;',
    'box-shadow:0 4px 12px rgba(0,0,0,.24);-webkit-tap-highlight-color:transparent;transition:opacity .15s}',
    '.tg-chip:hover,.tg-chip:active{opacity:.95}',
    '.tg-chip.tg-fixed{position:fixed;left:8px;bottom:8px}',
    /* 弹层 */
    '.tg-mask{position:fixed;inset:0;z-index:9990;display:flex;align-items:center;justify-content:center;',
    'padding:18px;background:rgba(6,10,16,.62);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}',
    '.tg-card{width:min(352px,94vw);max-height:84vh;overflow:auto;padding:18px 16px 14px;border-radius:20px;',
    'background:' + BG + ';color:' + INK + ';border:1px solid ' + LINE + ';',
    'box-shadow:0 24px 60px rgba(0,0,0,.5);font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}',
    '.tg-h{font-size:16px;font-weight:900;margin:0 0 3px;display:flex;align-items:center;gap:6px}',
    '.tg-sub{font-size:11.5px;color:' + SUB + ';margin:0 0 12px;line-height:1.5}',
    '.tg-lab{font-size:11.5px;font-weight:800;color:' + SUB + ';margin:0 0 6px}',
    '.tg-in{width:100%;height:44px;border-radius:12px;border:1px solid ' + LINE + ';background:' + SOFT + ';',
    'color:' + INK + ';font-size:17px;letter-spacing:3px;padding:0 12px;outline:none;box-sizing:border-box}',
    '.tg-in:focus{border-color:' + AC + '}',
    '.tg-err{min-height:16px;font-size:12px;color:#e0613c;margin:6px 0 0;line-height:1.4}',
    '.tg-row{display:flex;gap:8px;margin-top:12px}',
    '.tg-btn{flex:1;height:44px;border-radius:12px;border:1px solid transparent;font-size:14.5px;font-weight:800;',
    'cursor:pointer;font-family:inherit}',
    '.tg-btn.primary{background:' + AC + ';color:#fff}',
    '.tg-btn.ghost{background:transparent;color:' + SUB + ';border-color:' + LINE + '}',
    '.tg-list{margin-top:2px}',
    '.tg-item{display:block;width:100%;text-align:left;padding:11px 12px;margin:8px 0 0;border-radius:13px;',
    'border:1px solid ' + LINE + ';background:' + SOFT + ';color:' + INK + ';font-size:13.5px;font-weight:800;',
    'font-family:inherit;cursor:pointer;line-height:1.35}',
    '.tg-item:active{transform:scale(.995)}',
    '.tg-item small{display:block;font-weight:500;font-size:11px;color:' + SUB + ';margin-top:3px}',
    '.tg-foot{display:flex;gap:8px;margin-top:14px}',
    /* 首页里那行小字提示 */
    '.tg-tip{position:absolute;left:9px;bottom:9px;z-index:79;font-size:10.5px;color:' + SUB + ';',
    'font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;pointer-events:none;opacity:.5}'
  ].join('');

  function injectCSS() {
    if (document.getElementById('tgStyle')) return;
    var s = document.createElement('style');
    s.id = 'tgStyle';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function authed() {
    try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; }
  }
  function setAuthed(v) {
    try { v ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch (e) {}
  }

  var host = null, fixedMode = false, door = null, chip = null, mounted = false;

  function mount() {
    if (mounted) return true;
    var h = C.home ? document.querySelector(C.home) : null;
    /* 首页还没渲染出来就再等等（有些页面是后注入的） */
    if (C.home && !h) return false;
    host = h || document.body;
    fixedMode = !h;

    door = document.createElement('button');
    door.type = 'button';
    door.className = 'tg-door' + (fixedMode ? ' tg-fixed' : '') + (C.compact ? ' tg-compact' : '');
    door.title = '老师入口';
    door.setAttribute('aria-label', '老师入口');
    door.addEventListener('click', function (e) {
      e.stopPropagation();
      if (authed()) openPanel(); else openLogin();
    });
    host.appendChild(door);

    mounted = true;
    if (authed()) showChip();
    return true;
  }

  function showChip() {
    if (chip) { chip.style.display = 'flex'; return; }
    chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'tg-chip' + (fixedMode ? ' tg-fixed' : '');
    chip.title = '测试入口（老师）';
    chip.innerHTML = '师';
    chip.addEventListener('click', function (e) {
      e.stopPropagation();
      openPanel();
    });
    host.appendChild(chip);
  }
  function hideChip() { if (chip) chip.style.display = 'none'; }

  function mask() {
    var m = document.createElement('div');
    m.className = 'tg-mask';
    m.addEventListener('click', function (e) { if (e.target === m) close(m); });
    return m;
  }
  function close(m) { if (m && m.parentNode) m.parentNode.removeChild(m); }

  /* ---------- 登录 ---------- */
  function clearMasks() {
    var old = document.querySelectorAll('.tg-mask');
    for (var i = 0; i < old.length; i++) close(old[i]);
  }
  function openLogin() {
    clearMasks();
    var m = mask();
    m.innerHTML =
      '<div class="tg-card">' +
        '<p class="tg-h">🔐 老师入口</p>' +
        '<p class="tg-sub">账号：<b>' + ACC + '</b> · 输入密码才能进测试</p>' +
        '<p class="tg-lab">密码</p>' +
        '<input class="tg-in" id="tgPwd" type="password" inputmode="numeric" autocomplete="off" maxlength="12" placeholder="••••••">' +
        '<p class="tg-err" id="tgErr"></p>' +
        '<div class="tg-row">' +
          '<button class="tg-btn ghost" id="tgCancel">取消</button>' +
          '<button class="tg-btn primary" id="tgGo">进入</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(m);

    var inp = m.querySelector('#tgPwd'), err = m.querySelector('#tgErr');
    function go() {
      var v = (inp.value || '').trim();
      if (!v) { err.textContent = '先输密码'; return; }
      if (v !== PWD) {
        err.textContent = '密码不对，再试一次';
        inp.value = '';
        var card = m.querySelector('.tg-card');
        card.style.transition = 'transform .08s';
        card.style.transform = 'translateX(4px)';
        setTimeout(function () { card.style.transform = ''; }, 90);
        return;
      }
      setAuthed(true);
      close(m);
      showChip();
      openPanel();
    }
    m.querySelector('#tgGo').addEventListener('click', go);
    m.querySelector('#tgCancel').addEventListener('click', function () { close(m); });
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
    setTimeout(function () { try { inp.focus(); } catch (e) {} }, 80);
  }

  /* ---------- 测试面板 ---------- */
  function openPanel() {
    var items = (C.items || []).slice();
    clearMasks();
    var m = mask();
    var html =
      '<div class="tg-card">' +
        '<p class="tg-h">🧪 测试入口</p>' +
        '<p class="tg-sub">' + (C.name || C.game) + ' · 只有老师看得见，随便点，随时能退</p>' +
        '<div class="tg-list" id="tgList"></div>' +
        '<p class="tg-err" id="tgErr"></p>' +
        '<div class="tg-foot">' +
          '<button class="tg-btn ghost" id="tgClose">关闭</button>' +
          '<button class="tg-btn ghost" id="tgQuit">退出测试</button>' +
        '</div>' +
      '</div>';
    m.innerHTML = html;
    document.body.appendChild(m);

    var list = m.querySelector('#tgList'), err = m.querySelector('#tgErr');

    items.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tg-item';
      b.innerHTML = it.label + (it.desc ? '<small>' + it.desc + '</small>' : '');
      b.addEventListener('click', function () {
        err.textContent = '';
        try {
          if (typeof it.fn === 'function') it.fn();
          if (it.close) close(m);
          else err.textContent = '已执行：' + it.label.replace(/<[^>]+>/g, '');
          err.style.color = 'rgba(120,190,120,.95)';
        } catch (e) {
          err.style.color = '#e0613c';
          err.textContent = '这一步没执行成功：' + (e && e.message ? e.message : e);
        }
        setTimeout(function () { if (!m.parentNode) return; }, 0);
      });
      list.appendChild(b);
    });

    m.querySelector('#tgClose').addEventListener('click', function () { close(m); });
    m.querySelector('#tgQuit').addEventListener('click', function () {
      setAuthed(false);
      hideChip();
      close(m);
    });
  }

  /* ---------- 启动 ---------- */
  function boot() {
    injectCSS();
    if (mount()) return;
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      if (mount() || tries > 40) clearInterval(iv);
    }, 100);
    /* 有些页面会反复重建首页，掉线了就补回去 */
    document.addEventListener('click', function () {
      if (mounted && door && !door.isConnected) {
        mounted = false; chip = null; mount(); if (authed()) showChip();
      }
    }, true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  /* 给自动化测试留的口子 */
  window.__TG = {
    openLogin: openLogin,
    openPanel: openPanel,
    authed: authed,
    setAuthed: function (v) { setAuthed(v); v ? (mount(), showChip()) : hideChip(); },
    key: KEY
  };
})();
