/* 挂上离线缓存（见 /sw.js）。只做一件事：注册 Service Worker，失败了绝不打扰游戏。
 * 两个坑都踩过：①不能等 window.load 再注册——网络差时 load 常被 503/超时卡住不触发；
 * ②SW 的 install 里不能预拉页面——本站偶发 503、单文件 3KB/s，会一直卡在 installing。
 * 所以这里立即注册，失败按 2s/4s/6s 退避重试；接管成功后把"当前这一页"报给 SW 即时缓存，
 * 于是下次打开同一页直接走缓存。 */
(function () {
  'use strict';
  if (!('serviceWorker' in navigator)) return;
  var secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!secure) return;

  var tries = 0;

  function warm(reg) {
    /* 这一页本身是被 SW 送来的（workerStart>0）就不用再报，否则第一次打开时
     * controller 可能已被 clients.claim() 抢占，不能用它判断 */
    try {
      var nav = performance.getEntriesByType('navigation')[0];
      if (nav && nav.workerStart > 0) return;
    } catch (e) {}
    var t = reg && (reg.active || reg.waiting);
    if (!t) return;
    try { t.postMessage({ type: 'precache', urls: [location.pathname + location.search] }); } catch (e) {}
  }

  function reg() {
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then(function (r) {
      if (r && r.waiting) { try { r.waiting.postMessage('skip'); } catch (e) {} }
      navigator.serviceWorker.ready.then(function (ready) { warm(ready); }).catch(function () {});
    }).catch(function () {
      if (tries < 3) { tries++; setTimeout(reg, 2000 * tries); }
    });
  }
  reg();
})();
