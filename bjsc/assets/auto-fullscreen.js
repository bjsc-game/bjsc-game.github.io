/* 边境游戏站 · 进页面自动全屏（v1）
 *
 * 浏览器的规矩：不许网页自己一打开就全屏，必须等用户先点一下/按一下键。
 * 所以这里的做法是——进游戏后第一次点按（包括点「开始游戏」）立刻进全屏，
 * 之后就一直是全屏，视野不被浏览器地址栏和边框吃掉。
 *
 * - 用户自己按 ESC / 手势退出全屏后不会反复抢屏，只在右下角留一枚低调的 ⛶ 按钮，想进再点。
 * - 不支持全屏的设备（比如 iPhone 的 Safari）会在第一次点按时提示一次：加到主屏幕后从图标打开就是全屏。
 * - 想临时关掉：在页面里设 window.AUTO_FULLSCREEN = { off: true } 再加载本脚本。
 */
(function () {
  'use strict';
  if (window.AUTO_FULLSCREEN && window.AUTO_FULLSCREEN.off) return;

  var doc = document, root = doc.documentElement;
  var SUPPORTED = !!(root.requestFullscreen || root.webkitRequestFullscreen || root.mozRequestFullScreen || root.msRequestFullscreen);
  var entered = false;      /* 本页是否进过全屏 */
  var gaveUp = false;       /* 用户主动退出后不再自动进 */
  var btn = null;

  function isFs() {
    return !!(doc.fullscreenElement || doc.webkitFullscreenElement || doc.mozFullScreenElement || doc.msFullscreenElement);
  }

  function req() {
    var p = null;
    try {
      if (root.requestFullscreen) p = root.requestFullscreen({ navigationUI: 'hide' });
      else if (root.webkitRequestFullscreen) p = root.webkitRequestFullscreen();
      else if (root.mozRequestFullScreen) p = root.mozRequestFullScreen();
      else if (root.msRequestFullscreen) p = root.msRequestFullscreen();
    } catch (e) { p = null; }
    return p;
  }

  function toast(msg, ms) {
    var t = doc.getElementById('afToast');
    if (!t) {
      t = doc.createElement('div');
      t.id = 'afToast';
      t.style.cssText = 'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:9999;' +
        'max-width:min(86vw,420px);padding:10px 14px;border-radius:12px;background:rgba(12,20,30,.92);' +
        'color:#eef4fb;font-size:12.5px;line-height:1.6;text-align:center;box-shadow:0 10px 26px rgba(0,0,0,.4);' +
        'font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;opacity:0;transition:opacity .2s;pointer-events:none';
      doc.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = '1';
    clearTimeout(t._tm);
    t._tm = setTimeout(function () { t.style.opacity = '0'; }, ms || 3200);
  }

  function makeBtn() {
    if (btn || !SUPPORTED) return;
    btn = doc.createElement('button');
    btn.type = 'button';
    btn.title = '全屏 / 退出全屏';
    btn.setAttribute('aria-label', '全屏');
    btn.innerHTML = '&#9974;';
    btn.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:900;width:34px;height:34px;padding:0;' +
      'border:0;border-radius:10px;background:rgba(10,16,24,.42);color:#fff;font-size:16px;line-height:34px;' +
      'text-align:center;opacity:.42;cursor:pointer;-webkit-tap-highlight-color:transparent;' +
      'backdrop-filter:blur(3px);transition:opacity .15s';
    btn.addEventListener('mouseenter', function () { btn.style.opacity = '.9'; });
    btn.addEventListener('mouseleave', function () { btn.style.opacity = '.42'; });
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (isFs()) exit(); else { gaveUp = false; req(); }
    });
    doc.body.appendChild(btn);
    btn.style.display = isFs() ? 'none' : 'block';
  }

  function exit() {
    var p = doc.exitFullscreen ? doc.exitFullscreen() : (doc.webkitExitFullscreen ? doc.webkitExitFullscreen() : null);
    if (p && p.catch) p.catch(function () {});
  }

  function tryEnter() {
    if (isFs()) { entered = true; return; }
    var p = req();
    if (p && p.then) {
      p.then(function () { entered = true; sync(); })
       .catch(function () { /* 被浏览器拒了：等下一次点按再试 */ });
    } else if (!p) {
      /* 老浏览器/不支持：提示一次 */
      try {
        if (!localStorage.getItem('af_tip')) {
          localStorage.setItem('af_tip', '1');
          toast('这台设备不支持网页全屏。手机可在浏览器菜单里选「添加到主屏幕」，从桌面图标打开就是全屏。', 4200);
        }
      } catch (e) {}
    }
  }

  function sync() {
    var fs = isFs();
    if (fs) entered = true;
    if (btn) btn.style.display = fs ? 'none' : 'block';
  }

  /* 第一次点按 / 按键就进全屏；只接管第一次，之后不干扰游戏操作 */
  function onGesture(e) {
    if (gaveUp) return;
    if (isFs()) { detach(); return; }
    /* 全屏按钮自己处理，别抢 */
    if (e && e.target && btn && (e.target === btn || btn.contains(e.target))) return;
    tryEnter();
    /* 没成功也别急，下一次点按还会试 */
    if (isFs() || entered) detach();
  }
  var GEST = ['pointerdown', 'touchstart', 'mousedown', 'keydown'];
  function attach() { for (var i = 0; i < GEST.length; i++) doc.addEventListener(GEST[i], onGesture, true); }
  function detach() { for (var i = 0; i < GEST.length; i++) doc.removeEventListener(GEST[i], onGesture, true); }

  var EV = ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'];
  for (var k = 0; k < EV.length; k++) {
    doc.addEventListener(EV[k], function () {
      if (!isFs() && entered) gaveUp = true;   /* 用户自己退出：不再自动抢 */
      sync();
    });
  }

  function boot() {
    makeBtn();
    attach();
    /* 少数浏览器允许无手势进入（比如已装成 PWA），试一次不亏 */
    tryEnter();
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.__AF = {
    enter: function () { gaveUp = false; tryEnter(); },
    exit: exit,
    isFs: isFs,
    supported: SUPPORTED
  };
})();
