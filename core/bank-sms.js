/* تحليل رسائل البنوك النصية إلى عمليات مالية.
   المدخل: نص حر (ملف الاختصار، أو رسائل ملصوقة). المخرج: قائمة عمليات موحّدة.
   صيغ الملف من الاختصار: «@@ <التاريخ> ## <نص الرسالة>» لكل رسالة، ويقبل النص الخام أيضًا.
   لإضافة بنك: أضف عنصرًا إلى PATTERNS دون تعديل غيره. */
(function () {
  'use strict';

  var PATTERNS = [
    { // أديب — شراء بالبطاقة
      bank: 'ADIB', kind: 'card',
      re: /Trx\.?\s*of\s*([A-Z]{3})\s*([\d,]+(?:\.\d+)?)\s*on\s+your\s+card\s+ending\s*\*?(\d{3,4})\s*at\s*([\s\S]+?)\s+is\s+(Approved|Declined|Rejected)[\s\S]*?Trx\s*Date:\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s+(\d{1,2}):(\d{2})/gi,
      map: function (m) {
        return { currency: m[1].toUpperCase(), amount: num(m[2]), card: m[3], merchant: cleanMerchant(m[4]),
          status: /approved/i.test(m[5]) ? 'ok' : 'declined', date: ymd(m[8], m[7], m[6], m[9], m[10]) };
      }
    },
    { // أديب — خصم من الحساب
      bank: 'ADIB', kind: 'debit',
      re: /([A-Z]{3})\s*([\d,]+(?:\.\d+)?)\s*was\s+debited\s+from\s+your\s+account\s*\*?(\d{3,4})(?:\.?\s*Your\s+available\s+account\s+balance\s+is\s*[A-Z]{3}\s*[\d,]+(?:\.\d+)?)?/gi,
      map: function (m) { return { currency: m[1].toUpperCase(), amount: num(m[2]), card: m[3], merchant: 'خصم من الحساب', status: 'ok' }; }
    },
    { // أديب — إيداع في الحساب
      bank: 'ADIB', kind: 'credit',
      re: /([A-Z]{3})\s*([\d,]+(?:\.\d+)?)\s*was\s+credited\s+to\s+your\s+account\s*\*?(\d{3,4})(?:\.?\s*Your\s+available\s+account\s+balance\s+is\s*[A-Z]{3}\s*[\d,]+(?:\.\d+)?)?/gi,
      map: function (m) { return { currency: m[1].toUpperCase(), amount: num(m[2]), card: m[3], merchant: 'إيداع في الحساب', status: 'ok' }; }
    }
  ];

  function num(s) { return parseFloat(String(s).replace(/,/g, '')); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(y, mo, d, h, mi) {
    y = Number(y); if (y < 100) y += 2000;
    return y + '-' + pad(mo) + '-' + pad(d) + 'T' + pad(h || 0) + ':' + pad(mi || 0);
  }
  function cleanMerchant(s) {
    return String(s).replace(/\s+/g, ' ').replace(/,\s*(UAE|AE|ARE|United Arab Emirates)\s*$/i, '').trim();
  }
  function localISO(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }

  // تاريخ الاختصار «Current Date» بأي صيغة إنجليزية شائعة
  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  function parseStamp(s) {
    s = String(s || '').replace(/ | /g, ' ').replace(/\sat\s/i, ' ').trim();
    if (!s) return null;
    var m, h = 0, mi = 0, t = /(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i.exec(s);
    if (t) { h = Number(t[1]); mi = Number(t[2]); if (t[3]) { if (/pm/i.test(t[3]) && h < 12) h += 12; if (/am/i.test(t[3]) && h === 12) h = 0; } }
    if ((m = /(\d{4})-(\d{2})-(\d{2})/.exec(s))) return ymd(m[1], m[2], m[3], h, mi);
    if ((m = /([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(s)) && MONTHS[m[1].toLowerCase()]) return ymd(m[3], MONTHS[m[1].toLowerCase()], m[2], h, mi);
    if ((m = /(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})/.exec(s)) && MONTHS[m[2].toLowerCase()]) return ymd(m[3], MONTHS[m[2].toLowerCase()], m[1], h, mi);
    if ((m = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(s))) return ymd(m[3], m[2], m[1], h, mi); // يوم/شهر/سنة كما في الإمارات
    return null;
  }

  // بصمة ثابتة للرسالة لمنع التكرار عند استيراد الملف نفسه مرارًا
  function hash(s) {
    var h1 = 0x811c9dc5, h2 = 5381;
    for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = (Math.imul(h2, 33) + c) | 0; }
    return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
  }

  function chunks(text) {
    text = String(text || '').replace(/\r/g, '');
    if (text.indexOf('@@') < 0) return [{ stamp: null, body: text }];
    return text.split('@@').slice(1).map(function (part) {
      var i = part.indexOf('##');
      return i < 0 ? { stamp: null, body: part } : { stamp: part.slice(0, i), body: part.slice(i + 2) };
    });
  }

  /* يعيد { items: [...], skipped: n } — كل عنصر:
     { key, bank, kind: card|debit|credit, currency, amount, card, merchant, status, date, raw } */
  function parse(text, fallbackDate) {
    var out = [], skipped = 0, now = localISO(fallbackDate || new Date());
    chunks(text).forEach(function (ch) {
      var body = ch.body, found = false;
      // في الصيغة المعلَّمة (@@) كل جزء رسالة واحدة، فتُتجاهل رسائل رمز التحقق كاملة؛ أما النص الخام فتكفي الأنماط لتجاهلها
      if (ch.stamp !== null && /\bOTP\b|one[\s-]?time\s+pass|verification code|رمز التحقق/i.test(body) && !/Trx\.?\s*of/i.test(body)) { if (body.trim()) skipped++; return; }
      var stamp = parseStamp(ch.stamp);
      PATTERNS.forEach(function (p) {
        p.re.lastIndex = 0; var m;
        while ((m = p.re.exec(body))) {
          var it = p.map(m);
          if (!(it.amount > 0)) continue;
          it.bank = p.bank; it.kind = p.kind;
          it.date = it.date || stamp || now;
          it.raw = m[0].replace(/\s+/g, ' ').trim();
          it.key = hash(p.kind + '|' + it.raw); // الرصيد داخل النص يجعل البصمة فريدة
          out.push(it); found = true;
        }
      });
      if (!found && body.trim()) skipped++;
    });
    return { items: out, skipped: skipped };
  }

  window.BankSMS = { parse: parse, parseStamp: parseStamp, PATTERNS: PATTERNS };
})();
