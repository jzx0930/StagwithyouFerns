/* ===================================================================
   sw.js —— 離線快取(PWA):第二次打開幾乎瞬間載入,沒網路也能看已經看過的頁面
   ===================================================================
   * 頁面(index.html / 導覽):先上網拿最新的,失敗才用快取(所以更新會馬上看到)
   * 帶版本號的 js / css(?v=N)、圖示:快取優先(改版號就是新檔)
   * data.json、介紹 / 知識庫、分享頁:先上網,失敗用快取
   * Google Drive 照片不經過這裡(跨網域圖片存進快取會佔很大空間),交給瀏覽器本身的快取
   * 字型、gsap 等 CDN:先用快取、背景更新
   * 資料庫(supabase)、表單送出等一律不快取
   改快取規則時把 VERSION +1,舊快取會自動清掉。
   =================================================================== */
var VERSION = 'swf-v1';
var STATIC = VERSION + '-static', PAGES = VERSION + '-pages', CDN = VERSION + '-cdn';

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(PAGES).then(function (c) { return c.addAll(['./', './index.html']).catch(function () {}); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf(VERSION) !== 0; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function networkFirst(req, cacheName) {
  return fetch(req).then(function (res) {
    if (res && res.ok) { var copy = res.clone(); caches.open(cacheName).then(function (c) { c.put(req, copy); }); }
    return res;
  }).catch(function () {
    return caches.match(req).then(function (r) { return r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined) || Response.error(); });
  });
}
function cacheFirst(req, cacheName, limit) {
  return caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) {
      if (res && (res.ok || res.type === 'opaque')) {
        var copy = res.clone();
        caches.open(cacheName).then(function (c) { return c.put(req, copy).then(function () { if (limit) trim(c, limit); }); });
      }
      return res;
    });
  });
}
function staleWhileRevalidate(req, cacheName) {
  return caches.open(cacheName).then(function (c) {
    return c.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; }).catch(function () { return hit; });
      return hit || net;
    });
  });
}
function trim(cache, max) {
  cache.keys().then(function (keys) { if (keys.length > max) cache.delete(keys[0]).then(function () { trim(cache, max); }); });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (/supabase\.co$/.test(url.hostname) || /web3forms|googleapis\.com\/drive/.test(url.href)) return;   // 資料庫、表單、Drive API:不碰

  if (/fonts\.(googleapis|gstatic)\.com$|cdn\.jsdelivr\.net$|cdnjs\.cloudflare\.com$/.test(url.hostname)) { e.respondWith(staleWhileRevalidate(req, CDN)); return; }
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate' || /\.html$/.test(url.pathname) || /\/$/.test(url.pathname)) { e.respondWith(networkFirst(req, PAGES)); return; }
  if (/\.(js|css)$/.test(url.pathname) && url.search.indexOf('v=') >= 0) { e.respondWith(cacheFirst(req, STATIC)); return; }
  if (/\/(icon|kb-img)\//.test(url.pathname) || /\.(png|jpg|jpeg|webp|svg|webmanifest)$/.test(url.pathname)) { e.respondWith(cacheFirst(req, STATIC)); return; }
  if (/\.(json|js)$/.test(url.pathname)) { e.respondWith(networkFirst(req, PAGES)); return; }
  // 其他(例如 .glb 模型):照瀏覽器原本的快取
});
