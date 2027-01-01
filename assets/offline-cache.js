/* 挂上离线缓存（See /sw.js）。只做一件事：注册 Service Worker，失败了绝不打扰游戏。 */
(function () {
  'use strict';
  if (!('serviceWorker' in navigator)) return;
  var secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!secure) return;

  function reg() {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(function (r) {
      /* 有新版本在等着接管时，立刻让它接管，别拖到下次 */
      if (r && r.waiting) { try { r.waiting.postMessage('skip'); } catch (e) {} }
    }).catch(function () {});
  }
  if (document.readyState === 'complete') reg();
  else window.addEventListener('load', reg, { once: true });
})();
