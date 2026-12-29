// يحفظ ملفات «عُدّتي» على الجهاز: تُفتح منها فورًا، وتُجلب النسخة الجديدة كاملةً عند تغيّر KIT_VERSION.
// لا يحتاج تعديلًا عند إضافة أداة: يقرأ قائمة الملفات من registry.js.
importScripts('registry.js');
var CACHE = 'uddati-' + KIT_VERSION;
var CORE = ['./', './index.html', './registry.js', './manifest.webmanifest', './core/kit.css', './core/kit.js', './core/units.js',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png'];
var FILES = CORE.concat(KIT_TOOLS.reduce(function (a, t) { return a.concat(t.files.map(function (f) { return './' + f; })); }, []))
  .filter(function (f, i, all) { return all.indexOf(f) === i; });

// تُجلب من الشبكة مباشرة؛ والرد المحوَّل يُعاد بناؤه لأن المتصفح يرفضه عند فتح الصفحات.
function store(cache, file) {
  return fetch(file, { cache: 'reload' }).then(function (res) {
    if (!res.ok) throw new Error(file + ' ' + res.status);
    if (!res.redirected) return cache.put(file, res);
    return res.blob().then(function (b) { return cache.put(file, new Response(b, { status: 200, headers: res.headers })); });
  });
}

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return Promise.all(FILES.map(function (f) { return store(c, f); })); })
    .then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('uddati-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(function (c) { return c.match(e.request, { ignoreSearch: true }); })
    .then(function (hit) { return hit || fetch(e.request); }));
});
