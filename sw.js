// يحفظ ملفات «عُدّتي» على الجهاز ليعمل بلا إنترنت، ويجلب أحدث نسخة عند توفر الاتصال.
// لا يحتاج تعديلًا عند إضافة أداة: يقرأ قائمة الملفات من registry.js.
importScripts('registry.js');
var CACHE = 'uddati-cache';
var CORE = ['./', './index.html', './registry.js', './manifest.webmanifest', './core/kit.css', './core/kit.js', './core/units.js',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png'];
var FILES = CORE.concat(KIT_TOOLS.reduce(function (a, t) { return a.concat(t.files.map(function (f) { return './' + f; })); }, []));

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
// الشبكة أولًا (مع مهلة قصيرة) ليظهر كل تحديث من أول فتح، والنسخة المحفوظة عند انقطاع الاتصال.
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    var fromCache = function () { return c.match(e.request, { ignoreSearch: true }); };
    var net = fetch(e.request, { cache: 'no-cache' }).then(function (res) {
      if (res && res.ok) c.put(e.request, res.clone());
      return res;
    });
    var timeout = new Promise(function (resolve) { setTimeout(resolve, 3500); });
    return Promise.race([net.catch(function () { return null; }), timeout]).then(function (res) {
      if (res) return res;
      return fromCache().then(function (hit) { return hit || net; });
    });
  }));
});
