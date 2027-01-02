/* 边境游戏站 · 离线/长效缓存 Service Worker
 *
 * 为什么需要它：GitHub Pages 给静态文件的缓存只有 10 分钟（cache-control: max-age=600），
 * 而且这个站经常被回源（x-cache: MISS）甚至偶发 503。结果是隔一会儿再打开，
 * 上百个请求、几 MB 的图和 js 又要重新拉一遍，国内网络下就是几十秒的白屏。
 *
 * 这里做的事（原则：只有第一次要等网络，之后每次打开都走缓存）：
 *   - 页面（HTML）：永远先给缓存的，同时后台拉一份新的存起来——这次秒开，下次打开就是新版；
 *   - js / css：靠 ?v= 版本号天然不可变，缓存 1 年；
 *   - 图片 / 音频：缓存 120 天，过期后先给旧的、后台更新，用户永远不用等图；
 *   - 网络报错或返回 503 时，一律退回缓存，不让页面卡在加载上。
 *
 * 改了站要让人看到新版：把 VER 里的日期加一，或在 index.html 里改 ?v=。
 * 这两条都会让 SW 重新安装，旧缓存自动清掉。
 */
<<<<<<< HEAD
var VER = '2027-01-03an';
=======
var VER = '2027-01-03an';
>>>>>>> c9278ae (runner: 全界面屏幕适配——英雄详情弹窗限高滚动+矮屏压缩（关闭/觉醒按钮不再掉出屏）、首页中矮屏(521-800高)一屏放下开始游戏、横屏窄屏改两栏、极矮屏答题卡/结算压缩；index ?v=16，SW VER 2027-01-03an)
var PREFIX = 'bjsc-';
var CACHE = PREFIX + VER;

/* 本地安装阶段一张图都不预拉：这个站经常慢到 3KB/s、偶发 503，
 * 一旦 install 里 fetch 卡住，SW 会一直停在 installing 然后被判失败（线上踩过），
 * 缓存等于白做。所以 install 直接放行，真正的缓存交给页面 active 之后的两条路：
 *   1) 页面用 postMessage 把"当前正在看的页面"报上来，立刻缓存；
 *   2) 之后每个经过 SW 的请求顺手写进缓存。 */
var BOOT = ['/', '/index.html'];

/* 各类资源的"新鲜期"（毫秒），都往长期放：宁可让用户多看一眼旧图，也不要每次重下一遍。
 * HTML 实际不看这个值——页面永远先用缓存秒开，再后台换新，所以给多长都不会让人卡在旧版。 */
var TTL_HTML = 365 * 24 * 60 * 60 * 1000;
var TTL_CODE = 365 * 24 * 60 * 60 * 1000;
var TTL_MEDIA = 120 * 24 * 60 * 60 * 1000;

self.addEventListener('install', function (e) {
  /* 不联网、不等待，安装必须秒成 */
  e.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k.indexOf(PREFIX) === 0 && k !== CACHE) return caches.delete(k);
      }));
    }).then(function () {
      /* 顺手把大厅预热点上（不等它，装完就算） */
      trim(CACHE, 1400);
      caches.open(CACHE).then(function (c) {
        BOOT.forEach(function (u) {
          fetch(u, { cache: 'reload' }).then(function (r) { if (r && r.ok) put(c, new Request(u), r.clone()); }).catch(function () {});
        });
      }).catch(function () {});
      return self.clients.claim();
    })
  );
});

function ttlOf(req, url) {
  var d = req.destination;
  if (d === 'document') return TTL_HTML;
  if (d === 'script' || d === 'style' || d === 'worker') return TTL_CODE;
  if (/\.(js|css)$/i.test(url.pathname)) return TTL_CODE;
  if (d === 'image' || d === 'audio' || d === 'video' || d === 'font') return TTL_MEDIA;
  if (/\.(webp|png|jpe?g|gif|svg|ico|mp3|ogg|wav|m4a|woff2?)$/i.test(url.pathname)) return TTL_MEDIA;
  return TTL_HTML;
}

function storedAt(res) {
  var t = res.headers.get('x-sw-time');
  return t ? +t : 0;
}

/* 把响应存起来，顺手打一个时间戳头（不改原响应的缓存头，避免污染） */
function put(cache, req, res) {
  if (!res || res.status !== 200 || res.type === 'opaque') return;
  var h = new Headers(res.headers);
  h.set('x-sw-time', String(Date.now()));
  var body = res.clone();
  cache.put(req, new Response(body.body, {
    status: res.status,
    statusText: res.statusText,
    headers: h
  })).catch(function () {});
}

/* 后台悄悄更新（失败了就算了，绝不能把旧缓存搞坏） */
function revalidate(req, cache) {
  var ask = req;
  try {
    if (req.destination === 'document' || req.mode === 'navigate') {
      ask = new Request(req.url, { cache: 'reload', credentials: 'same-origin' });
    }
  } catch (err) {}
  return fetch(ask).then(function (res) {
    if (res && res.ok) put(cache, req, res);
  }).catch(function () {});
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  /* 只管自己的站，外部（豆包 app、头像 CDN 等）放行 */
  if (url.origin !== self.location.origin) return;
  /* sw.js 自己绝不进缓存，否则以后改 SW 会被自己的缓存锁住 30 天 */
  if (url.pathname === '/sw.js') return;

  e.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(req, { ignoreSearch: false }).then(function (cached) {
        var ttl = ttlOf(req, url);
        var fresh = cached && (Date.now() - storedAt(cached) < ttl);
        /* 页面（HTML）：先问网络，1.8 秒还没回就先用缓存顶上（改了站要能立刻看到新版；
         * 纯"先给缓存"会让大厅永远停在上一版，踩过好几次） */
        var isPage = req.mode === 'navigate' || req.destination === 'document';

        if (isPage) {
          var net = fetch(new Request(req.url, { cache: 'reload', credentials: 'same-origin' }))
            .then(function (res) {
              if (res && res.ok) { put(cache, req, res.clone()); return res; }
              return cached || res;
            })
            .catch(function () { return cached; });
          var slow = new Promise(function (res) { setTimeout(function () { res(cached); }, 1800); });
          return Promise.race([net, slow]).then(function (r) { return r || net; });
        }

        if (cached && fresh) return cached;            /* 期内：直接用，零等待 */
        if (cached) { revalidate(req, cache); return cached; }    /* 过期：先给旧的，后台更新 */

        /* 没缓存：去网络拿；失败或 503 再试一次，仍失败就退到同地址的旧缓存 / 离线页 */
        return fetch(req).then(function (res) {
          if (res && res.ok) { put(cache, req, res.clone()); return res; }
          return fetch(req, { cache: 'reload' }).then(function (res2) {
            if (res2 && res2.ok) { put(cache, req, res2.clone()); return res2; }
            return cached || res2;
          }).catch(function () { return cached || res; });
        }).catch(function () {
          return cached || caches.match('/index.html').then(function (r) {
            if (r) return r;
            return new Response('网络不通，请稍后再试。', {
              status: 503,
              headers: { 'content-type': 'text/plain; charset=utf-8' }
            });
          });
        });
      });
    })
  );
});

/* 页面里可以主动说"清了重来"，或把正在看的页面报上来即时缓存 */
self.addEventListener('message', function (e) {
  var d = e.data;
  if (d === 'clear' || (d && d.type === 'clear')) {
    caches.keys().then(function (keys) {
      keys.forEach(function (k) { if (k.indexOf(PREFIX) === 0) caches.delete(k); });
    });
    return;
  }
  if (d && d.type === 'precache' && d.urls && d.urls.length) {
    /* 这个站常偶发 503，单发一次很可能白跑，所以每个地址最多试 3 次；
     * 只缓存页面自己报上来的这一页，别在大厅之外再抢带宽去拉首页 */
    var list = d.urls.filter(function (u, i, a) { return a.indexOf(u) === i; });

    function grab(c, u, n) {
      return fetch(u, { cache: 'reload' }).then(function (r) {
        if (r && r.ok) { put(c, new Request(u), r.clone()); return true; }
        throw new Error('status ' + (r && r.status));
      }).catch(function () {
        if (n >= 3) return false;
        return new Promise(function (s) { setTimeout(s, 1200 * n); }).then(function () { return grab(c, u, n + 1); });
      });
    }

    e.waitUntil(caches.open(CACHE).then(function (c) {
      return Promise.all(list.map(function (u) { return grab(c, u, 1); }));
    }));
  }
});

/* 缓存瘦身：条目太多时按入库时间砍掉最老的，避免撑爆浏览器配额 */
function trim(name, max) {
  return caches.open(name).then(function (c) {
    return c.keys().then(function (reqs) {
      if (reqs.length <= max) return;
      return Promise.all(reqs.map(function (r) {
        return c.match(r).then(function (res) { return { r: r, t: res ? storedAt(res) : 0 }; });
      })).then(function (rows) {
        rows.sort(function (a, b) { return a.t - b.t; });
        return Promise.all(rows.slice(0, rows.length - max).map(function (x) { return c.delete(x.r); }));
      });
    });
  }).catch(function () {});
}
