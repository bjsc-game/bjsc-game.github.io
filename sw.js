/* 边境游戏站 · 离线/长效缓存 Service Worker
 *
 * 为什么需要它：GitHub Pages 给静态文件的缓存只有 10 分钟（cache-control: max-age=600），
 * 而且这个站经常被回源（x-cache: MISS）甚至偶发 503。结果是隔一会儿再打开，
 * 上百个请求、几 MB 的图和 js 又要重新拉一遍，国内网络下就是几十秒的白屏。
 *
 * 这里做的事：
 *   - 页面（HTML）：先给缓存，后台悄悄换新的（stale-while-revalidate），打开就是秒开；
 *   - js / css：带 ?v= 的地址视为不可变，长期缓存（30 天）；
 *   - 图片 / 音频：14 天内直接用缓存，过期了先用旧的再后台更新；
 *   - 网络报错或返回 503 时，一律退回缓存，不让页面卡在加载上。
 *
 * 改了站要让人看到新版：把 VER 里的日期加一，或在 index.html 里改 ?v=。
 * 这两条都会让 SW 重新安装，旧缓存自动清掉。
 */
var VER = '2027-01-01a';
var PREFIX = 'bjsc-';
var CACHE = PREFIX + VER;

var CORE = [
  '/',
  '/index.html',
  '/bjsc/',
  '/cards/',
  '/escape/',
  '/runner/',
  '/skyscraper/',
  '/assets/teacher-gate.js',
  '/assets/auto-fullscreen.js'
];

/* 各类资源的"新鲜期"（毫秒）：期内直接用缓存，不打扰网络 */
var TTL_HTML = 6 * 60 * 60 * 1000;
var TTL_CODE = 30 * 24 * 60 * 60 * 1000;
var TTL_MEDIA = 14 * 24 * 60 * 60 * 1000;

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      /* 用 no-cors/容错方式逐个加，任何一个 503 都不该让安装失败 */
      return Promise.all(CORE.map(function (u) {
        return fetch(u, { cache: 'reload' })
          .then(function (r) { if (r && r.ok) return c.put(u, r.clone()); })
          .catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k.indexOf(PREFIX) === 0 && k !== CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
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
  return fetch(req).then(function (res) {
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

  e.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(req, { ignoreSearch: false }).then(function (cached) {
        var ttl = ttlOf(req, url);
        var fresh = cached && (Date.now() - storedAt(cached) < ttl);

        if (cached && fresh) return cached;                       /* 期内：直接用，零等待 */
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

/* 页面里可以主动说"清了重来" */
self.addEventListener('message', function (e) {
  if (e.data === 'clear') {
    caches.keys().then(function (keys) {
      keys.forEach(function (k) { if (k.indexOf(PREFIX) === 0) caches.delete(k); });
    });
  }
});
