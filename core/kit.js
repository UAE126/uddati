/* نواة «عُدّتي» المشتركة: التخزين، المظهر، النسخ الاحتياطي، العمل بلا إنترنت، أدوات مساعدة.
   كل أداة تتعامل مع البيانات عبر Kit.store() فقط؛ عند التحول إلى تطبيق أصلي يُستبدل هذا الملف وحده. */
(function () {
  'use strict';
  var PREFIX = 'kit:', APP = '_app', SECRET = /:secret-[^:]*$/, memory = {};

  function rawGet(k) { try { return localStorage.getItem(k); } catch (e) { return Object.prototype.hasOwnProperty.call(memory, k) ? memory[k] : null; } }
  function rawSet(k, v) { memory[k] = v; try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function rawKeys() {
    var out = [];
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(PREFIX) === 0) out.push(k); } }
    catch (e) { out = Object.keys(memory).filter(function (k) { return k.indexOf(PREFIX) === 0; }); }
    return out;
  }
  function parse(s, fb) { if (s == null) return fb; try { return JSON.parse(s); } catch (e) { return fb; } }

  // مخزن خاص بكل أداة: Kit.store('unit-price').get('saved', [])
  function store(ns) {
    if (!/^[a-z0-9-]+$/.test(ns)) throw new Error('معرّف الأداة يجب أن يكون بحروف إنجليزية صغيرة وأرقام وشرطات');
    var base = PREFIX + ns + ':';
    return {
      get: function (key, fb) { return parse(rawGet(base + key), fb); },
      set: function (key, val) { return rawSet(base + key, JSON.stringify(val)); },
      persistent: function () { try { localStorage.setItem(base + '__t', '1'); localStorage.removeItem(base + '__t'); return true; } catch (e) { return false; } }
    };
  }

  // دمج: قائمتان من عناصر لها id تُوحَّدان دون تكرار؛ غير ذلك تحل القيمة المستوردة محل الحالية.
  function mergeValue(curRaw, inRaw) {
    var cur = parse(curRaw, null), inc = parse(inRaw, null);
    var isIdList = function (a) { return Array.isArray(a) && a.every(function (x) { return x && typeof x === 'object' && 'id' in x; }); };
    if (isIdList(cur) && isIdList(inc)) {
      var seen = {}; cur.forEach(function (x) { seen[String(x.id)] = 1; });
      return JSON.stringify(cur.concat(inc.filter(function (x) { return !seen[String(x.id)]; })));
    }
    return inRaw;
  }

  function exportAll() {
    var data = {};
    rawKeys().forEach(function (k) { if (k.indexOf(PREFIX + APP + ':') !== 0 && !SECRET.test(k)) data[k] = rawGet(k); });
    return { app: 'uddati', format: 1, exportedAt: new Date().toISOString(), data: data };
  }

  // يقبل نسخة «عُدّتي» الكاملة، أو النسخة القديمة لأداة سعر الوحدة (قائمة مقارنات).
  function importAll(obj) {
    var data = null;
    if (Array.isArray(obj)) { data = {}; data[PREFIX + 'unit-price:saved'] = JSON.stringify(obj); }
    else if (obj && obj.app === 'uddati' && obj.data && typeof obj.data === 'object') { data = obj.data; }
    if (!data) throw new Error('ملف غير معروف');
    var n = 0;
    Object.keys(data).forEach(function (k) {
      if (k.indexOf(PREFIX) !== 0 || k.indexOf(PREFIX + APP + ':') === 0 || SECRET.test(k) || typeof data[k] !== 'string') return;
      rawSet(k, mergeValue(rawGet(k), data[k])); n++;
    });
    return n;
  }

  // حفظ ملف: نافذة المشاركة على iPhone، والتنزيل في غيره.
  function saveFile(name, text, type) {
    type = type || 'application/json';
    var blob = new Blob([text], { type: type });
    try {
      var file = new File([blob], name, { type: type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { return navigator.share({ files: [file], title: name }).then(function () { return true; }, function () { return false; }); }
    } catch (e) {}
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    return Promise.resolve(true);
  }

  // المظهر
  var THEME_KEY = PREFIX + APP + ':theme';
  function systemTheme() { return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; }
  function getTheme() { return parse(rawGet(THEME_KEY), null) || systemTheme(); }
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    Array.prototype.forEach.call(document.querySelectorAll('[data-kit-theme]'), function (b) {
      b.setAttribute('aria-label', t === 'dark' ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الداكن');
      var s = b.querySelector('span'); if (s) s.textContent = t === 'dark' ? 'فاتح' : 'داكن';
    });
  }
  function setTheme(t) { rawSet(THEME_KEY, JSON.stringify(t)); applyTheme(t); }

  // أداة البدء (زر النجمة): تُفتح مباشرة بدل صفحة الأدوات
  var HOME_KEY = PREFIX + APP + ':home';
  function getHome() { return parse(rawGet(HOME_KEY), null); }
  function setHome(id) { rawSet(HOME_KEY, JSON.stringify(id || null)); applyStar(); }
  function applyStar() {
    var home = getHome();
    Array.prototype.forEach.call(document.querySelectorAll('[data-kit-star]'), function (b) {
      var on = b.getAttribute('data-kit-star') === home;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('aria-label', on ? 'إلغاء جعلها أداة البدء' : 'اجعلها أداة البدء');
      b.title = on ? 'تُفتح هذه الأداة مباشرة عند تشغيل التطبيق' : 'اجعلها تُفتح مباشرة عند تشغيل التطبيق';
      var s = b.querySelector('span'); if (s) s.textContent = on ? 'أداة البدء' : 'تثبيت';
    });
  }
  applyTheme(getTheme()); // قبل الرسم لتجنب الوميض

  // العمل بلا إنترنت
  function registerSW(url) {
    if (!('serviceWorker' in navigator) || !(location.protocol === 'https:' || location.hostname === 'localhost')) return Promise.reject(new Error('unsupported'));
    return navigator.serviceWorker.register(url).then(function () { return navigator.serviceWorker.ready; });
  }

  // أدوات مساعدة
  function num(v) {
    var s = String(v == null ? '' : v)
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 1776); })
      .replace(/[٫,،]/g, '.').replace(/[^0-9.\-]/g, '');
    var n = parseFloat(s); return isFinite(n) ? n : NaN;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  document.addEventListener('DOMContentLoaded', function () {
    applyTheme(getTheme()); applyStar();
    document.addEventListener('click', function (e) {
      if (e.target.closest('[data-kit-theme]')) setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
      var star = e.target.closest('[data-kit-star]');
      if (star) { var id = star.getAttribute('data-kit-star'); setHome(getHome() === id ? null : id); }
    });
  });

  window.Kit = { store: store, exportAll: exportAll, importAll: importAll, saveFile: saveFile,
    setTheme: setTheme, getTheme: getTheme, getHome: getHome, setHome: setHome, registerSW: registerSW, num: num, esc: esc };
})();
