/* رسم «بطاقة العناية»: مربعات مصوّرة تُفتح بالضغط، ومقياس للضوء والري، وشريط للحرارة. */
(function (root) {
  'use strict';
  var TEMP_MAX = 55;
  var ICONS = {
    light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    water: '<path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z"/>',
    soil: '<path d="M3 17h18M5 21h14"/><path d="M12 17v-6"/><path d="M12 12c0-3-2-5-6-5 0 3 2 5 6 5zM12 11c0-3 2-5 6-5 0 3-2 5-6 5z"/>',
    temp: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/>',
    safe: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    risk: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>'
  };
  var TOXIC = { safe: 'آمن عمومًا', caution: 'بحذر', toxic: 'سامّ' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function icon(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
  }
  function meter(level) {
    var n = Math.min(3, Math.max(0, Math.round(Number(level)) || 0));
    if (!n) return '';
    return '<span class="meter" role="img" aria-label="' + n + ' من 3">' + [1, 2, 3].map(function (i) { return '<i' + (i <= n ? ' class="on"' : '') + '></i>'; }).join('') + '</span>';
  }
  function tile(kind, title, value, extra, note) {
    if (!value && !note) return '';
    return '<details class="tile-care ' + kind + '"><summary><span class="ico">' + icon(kind === 'toxic' || kind === 'caution' ? 'risk' : kind) + '</span>' +
      '<span class="ttl">' + title + '</span><strong>' + esc(value) + '</strong>' + extra + '</summary>' +
      (note ? '<p>' + esc(note) + '</p>' : '') + '</details>';
  }
  function range(min, max) {
    var a = Number(min), b = Number(max);
    if (min === '' || min == null || max == null || !isFinite(a) || !isFinite(b) || b <= a) return null;
    var start = Math.max(0, Math.min(TEMP_MAX, a)), end = Math.max(0, Math.min(TEMP_MAX, b));
    return {
      text: 'من ' + a + ' إلى ' + b + '°',
      bar: '<span class="range" aria-hidden="true"><i style="inset-inline-start:' + Math.round(start / TEMP_MAX * 100) + '%;width:' + Math.round((end - start) / TEMP_MAX * 100) + '%"></i></span>'
    };
  }
  // البطاقات المحفوظة قبل هذا الإصدار نصّها جمل؛ تُعرض كاملة داخل المربع.
  function part(v) { return v && typeof v === 'object' ? v : { note: v || '', label: v ? 'اضغط للتفاصيل' : '' }; }

  function html(care) {
    var c = care || {}, light = part(c.light), water = part(c.water), soil = part(c.soil), temp = part(c.temperature), tox = part(c.toxicity);
    var r = range(temp.min, temp.max);
    var level = TOXIC[tox.level] ? tox.level : '';
    var tiles = tile('light', 'الضوء', light.label, meter(light.level), light.note) +
      tile('water', 'الري', water.label, meter(water.level), water.note) +
      tile('soil', 'التربة', soil.label, '', soil.note) +
      tile('temp', 'الحرارة', r ? r.text : temp.label, r ? r.bar : '', temp.note) +
      tile(level || 'safe', 'السمّية', level ? TOXIC[level] : tox.label, '', tox.note);
    var tips = [].concat(c.tips || []).filter(Boolean);
    return '<div class="care">' + (c.summary ? '<p class="care-sum">' + esc(c.summary) + '</p>' : '') +
      (tiles ? '<div class="care-grid">' + tiles + '</div><p class="care-hint">اضغط أي مربع لمعرفة المزيد.</p>' : '') +
      (tips.length ? '<ol class="care-tips">' + tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ol>' : '') + '</div>';
  }

  // يُستعمل الاسم العربي حين لا يعيد التعرّف إلا الاسم العلمي.
  function arabicName(match, care) {
    var name = String((care && care.arabicName) || '').trim();
    return /[\u0600-\u06FF]/.test(name) && !/[\u0600-\u06FF]/.test(match.name || '') ? name : match.name;
  }

  var api = { html: html, arabicName: arabicName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CareCard = api;
})(this);
