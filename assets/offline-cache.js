/* 挂上离线缓存（见 /sw.js）。只做一件事：注册 Service Worker，失败了绝不打扰游戏。
 * 注意：不能等 window.load 再注册——网络差时页面 load 常常迟迟不触发（或被 503 卡住），
 * 一旦错过就永远注册不上，等于白做。所以立刻注册，失败按 2s/4s/6s 退避重试三次。 */
(function () {
  'use strict';
  if (!('serviceWorker' in navigator)) return;
  var secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!secure) return;

  var tries = 0;
  function reg() {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(function (r) {
      /* 有新版本在等着接管时，立刻让它接管，别拖到下次 */
      if (r && r.waiting) { try { r.waiting.postMessage('skip'); } catch (e) {} }
    }).catch(function () {
      if (tries < 3) { tries++; setTimeout(reg, 2000 * tries); }
    });
  }
  reg();
})();
