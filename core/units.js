/* وحدات القياس المشتركة: التعريفات، حساب سعر الوحدة، وتحليل «السطر الواحد».
   تستخدمها كل أداة تتعامل مع الأسعار والكميات. لا تعتمد على أي ملف آخر. */
(function () {
  'use strict';

  var KINDS = {
    weight: { label: 'الوزن', base: 'كغ', small: 'غ', qty: 'وزن العبوة', color: '#0B7A75',
      units: [{ id: 'g', label: 'غ', f: 0.001 }, { id: 'kg', label: 'كغ', f: 1 }] },
    volume: { label: 'الحجم', base: 'لتر', small: 'مل', qty: 'حجم العبوة', color: '#1D5FD1',
      units: [{ id: 'ml', label: 'مل', f: 0.001 }, { id: 'l', label: 'لتر', f: 1 }] },
    count: { label: 'العدد', base: 'حبة', small: null, qty: 'عدد الحبات في العبوة', color: '#7A3EC8',
      units: [{ id: 'pc', label: 'حبة', f: 1 }] }
  };

  // كلمات الوحدات كما تُكتب عادة (الأطول أولًا لتجنب المطابقة الجزئية)
  var WORDS = [
    ['كيلوغرام', 'kg'], ['كيلوجرام', 'kg'], ['كيلو', 'kg'], ['كجم', 'kg'], ['كغم', 'kg'], ['كغ', 'kg'], ['kg', 'kg'], ['كج', 'kg'],
    ['غرامات', 'g'], ['غرام', 'g'], ['جرام', 'g'], ['جم', 'g'], ['غم', 'g'], ['غ', 'g'], ['gm', 'g'], ['gr', 'g'], ['g', 'g'],
    ['ملليلتر', 'ml'], ['ميليلتر', 'ml'], ['مليلتر', 'ml'], ['ملل', 'ml'], ['مل', 'ml'], ['ml', 'ml'],
    ['لترات', 'l'], ['لتر', 'l'], ['ltr', 'l'], ['ل', 'l'], ['l', 'l'],
    ['حبات', 'pc'], ['حبة', 'pc'], ['حبه', 'pc'], ['قطع', 'pc'], ['قطعة', 'pc'], ['قطعه', 'pc'], ['pcs', 'pc'], ['pc', 'pc']
  ];
  var CURRENCY = '(?:درهم|دراهم|د\\.?\\s?إ|aed|dhs|dh)';
  var NOT_LETTER = '(?![\\u0600-\\u06FFa-z])';
  var NUM = '(\\d+(?:\\.\\d+)?)';
  var TIMES = '\\s*[×xX*✕]\\s*';
  var UNIT_RE = '(' + WORDS.map(function (w) { return w[0].replace('.', '\\.'); }).join('|') + ')' + NOT_LETTER;

  function kindOf(unitId) {
    for (var k in KINDS) if (KINDS[k].units.some(function (u) { return u.id === unitId; })) return k;
    return null;
  }
  function unitInfo(unitId) {
    var k = kindOf(unitId); if (!k) return null;
    return KINDS[k].units.filter(function (u) { return u.id === unitId; })[0];
  }
  function unitIdOf(word) {
    word = word.toLowerCase();
    for (var i = 0; i < WORDS.length; i++) if (WORDS[i][0] === word) return WORDS[i][1];
    return null;
  }

  function normalize(s) {
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 1776); })
      .replace(/(\d)[٫,](\d)/g, '$1.$2')
      .replace(/[،؛]/g, ' ')
      .toLowerCase();
  }

  /* يحلل سطرًا مثل: «6×330 مل 9»، «1.5 لتر 15 درهم»، «كيلو 12.5»، «12 حبة 7»، «330مل × 6 بـ 9»
     يعيد { price, packs, qty, unit, kind, ok } — الحقول غير المعروفة تبقى null. */
  function parse(line) {
    var s = ' ' + normalize(line) + ' ';
    var out = { price: null, packs: null, qty: null, unit: null, kind: null, ok: false };
    var m;

    // السعر بعملة صريحة
    m = new RegExp(NUM + '\\s*' + CURRENCY).exec(s) || new RegExp(CURRENCY + '\\s*' + NUM).exec(s);
    if (m) { out.price = parseFloat(m[1]); s = s.replace(m[0], ' '); }

    // عدد العبوات × الكمية والوحدة: «6×330 مل» أو «330 مل × 6»
    m = new RegExp(NUM + TIMES + NUM + '\\s*' + UNIT_RE).exec(s);
    if (m) { out.packs = parseFloat(m[1]); out.qty = parseFloat(m[2]); out.unit = unitIdOf(m[3]); s = s.replace(m[0], ' '); }
    else {
      m = new RegExp(NUM + '\\s*' + UNIT_RE + TIMES + NUM).exec(s);
      if (m) { out.qty = parseFloat(m[1]); out.unit = unitIdOf(m[2]); out.packs = parseFloat(m[3]); s = s.replace(m[0], ' '); }
      else {
        m = new RegExp(NUM + '\\s*' + UNIT_RE).exec(s);
        if (m) { out.qty = parseFloat(m[1]); out.unit = unitIdOf(m[2]); s = s.replace(m[0], ' '); }
        else {
          // وحدة بلا رقم: «كيلو 12.5» أو «لتر 4» تعني 1
          m = new RegExp('(?:^|[^\\u0600-\\u06FFa-z0-9.])' + UNIT_RE).exec(s);
          if (m) { out.qty = 1; out.unit = unitIdOf(m[1]); s = s.replace(m[1], ' '); }
        }
      }
    }

    // السعر: آخر رقم متبقٍ إن لم يُذكر بعملة
    if (out.price === null) {
      var rest = s.match(/\d+(?:\.\d+)?/g);
      if (rest && rest.length) out.price = parseFloat(rest[rest.length - 1]);
    }
    if (out.packs === null) out.packs = 1;
    out.kind = out.unit ? kindOf(out.unit) : null;
    out.ok = out.price > 0 && out.qty > 0 && !!out.unit;
    return out;
  }

  // سعر الوحدة الأساسية (كغ / لتر / حبة)
  function calc(r) {
    var u = unitInfo(r.unit); if (!u) return { ok: false, total: NaN, up: NaN };
    var price = num(r.price), qty = num(r.qty), packs = (r.packs === '' || r.packs == null) ? 1 : num(r.packs);
    var total = packs * qty * u.f, ok = price > 0 && total > 0;
    return { ok: ok, total: total, up: ok ? price / total : NaN };
  }
  function num(v) { if (typeof v === 'number') return v; var n = parseFloat(normalize(v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : NaN; }
  function fmt(n) { if (!isFinite(n)) return '—'; return n.toFixed(n < 0.1 ? 4 : (n < 1 ? 3 : 2)); }
  function trim(n) { return String(Math.round(n * 1000) / 1000); }

  // وصف مختصر للعرض: «6 × 330 مل»
  function describe(r) {
    var u = unitInfo(r.unit); if (!u) return '';
    var packs = num(r.packs);
    return (packs > 1 ? trim(packs) + ' × ' : '') + trim(num(r.qty)) + ' ' + u.label;
  }

  window.Units = { KINDS: KINDS, parse: parse, calc: calc, fmt: fmt, trim: trim, describe: describe, kindOf: kindOf, unitInfo: unitInfo };
})();
