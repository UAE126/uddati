/* واجهة «نباتاتي». المنطق والاتصالات في plants-api.js. */
(function () {
  'use strict';
  var MODEL = 'gemini-flash-latest', MAX_PHOTOS = 5, MAX_PLANTS = 60, MAX_HISTORY = 5;
  var db = Kit.store('my-plants');
  var esc = Kit.esc;
  var $ = function (id) { return document.getElementById(id); };

  // photos: [{ url, blob }] — matches: نتائج التعرّف — plantId: النبتة المفتوحة للتشخيص
  var state = { photos: [], matches: [], name: '', plantId: null, run: 0 };

  function say(m) { $('notice').textContent = m || ''; $('notice').hidden = !m; if (m) $('notice').scrollIntoView({ block: 'nearest' }); }
  function setting(k) { return db.get(k, k === 'model' ? MODEL : '') || (k === 'model' ? MODEL : ''); }
  function plants() { return db.get('plants', []); }
  function savePlants(list) {
    if (db.set('plants', list)) return true;
    say('تعذّر الحفظ: مساحة التخزين ممتلئة. احذف بعض النباتات.');
    return false;
  }
  function updatePlant(id, change) {
    return savePlants(plants().map(function (p) { return p.id === id ? Object.assign({}, p, change) : p; }));
  }

  function showTab(name) {
    ['scan', 'garden', 'settings'].forEach(function (t) { $('view-' + t).hidden = t !== name; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-tab') === name));
    });
    say('');
    if (name === 'garden') renderGarden();
  }

  /* الصور: تُعاد ترميزها بضلع أصغر 1024 على الأكثر، فتُحذف بيانات الموقع منها. */
  function resize(source, shortSide, quality) {
    var scale = Math.min(1, shortSide / Math.min(source.width, source.height));
    var c = document.createElement('canvas');
    c.width = Math.round(source.width * scale); c.height = Math.round(source.height * scale);
    c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', quality);
  }
  function loadImage(src) {
    return new Promise(function (ok, no) {
      var img = new Image();
      img.onload = function () { ok(img); };
      img.onerror = function () { no(new Error('تعذّرت قراءة الصورة. جرّب صورة أخرى.')); };
      img.src = src;
    });
  }
  function toBlob(dataUrl) {
    var bytes = atob(dataUrl.split(',')[1]), arr = new Uint8Array(bytes.length);
    for (var i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
    return new Blob([arr], { type: 'image/jpeg' });
  }
  function addFiles(files) {
    var list = Array.prototype.slice.call(files, 0, MAX_PHOTOS - state.photos.length);
    if (!list.length) { if (files.length) say('الحد 5 صور. اضغط «ابدأ من جديد» لنبتة أخرى.'); return; }
    say('');
    Promise.all(list.map(function (file) {
      var src = URL.createObjectURL(file);
      return loadImage(src).then(function (img) {
        var url = resize(img, 1024, 0.9);
        URL.revokeObjectURL(src);
        return { url: url, blob: toBlob(url) };
      });
    })).then(function (added) {
      state.photos = state.photos.concat(added).slice(0, MAX_PHOTOS);
      renderPhotos();
    }).catch(function (e) { say(e.message); });
  }
  function renderPhotos() {
    var has = state.photos.length > 0;
    $('thumbs').innerHTML = state.photos.map(function (p, i) { return '<img src="' + p.url + '" alt="صورة ' + (i + 1) + '">'; }).join('');
    $('scanActions').hidden = !has; $('clearBtn').hidden = !has; $('scanHint').hidden = has;
  }
  function reset() {
    state = { photos: [], matches: [], name: '', plantId: null, run: state.run + 1 };
    $('results').innerHTML = ''; $('diagnosis').innerHTML = ''; $('diagForm').hidden = true;
    Array.prototype.forEach.call(document.querySelectorAll('[data-ctx]'), function (el) { el.value = ''; });
    renderPhotos(); say('');
  }

  /* كل طلب خارجي يمر من هنا: يمنع التكرار، ويهمل الرد إن بدأ المستخدم من جديد. */
  var busy = false;
  function lock(on) {
    Array.prototype.forEach.call(document.querySelectorAll('#identifyBtn,#diagnoseBtn,#pestBtn,[data-care]'), function (b) { b.disabled = on; });
  }
  function task(label, work, done) {
    if (busy) return;
    busy = true; say('');
    var run = state.run;
    $('busy').textContent = label; $('busy').hidden = false; lock(true);
    function end() { busy = false; $('busy').hidden = true; lock(false); }
    work().then(function (out) { end(); if (run === state.run) done(out); })
      .catch(function (e) { end(); if (run === state.run) say(e.message || 'حدث خطأ غير متوقع.'); });
  }
  function urls() { return state.photos.map(function (p) { return p.url; }); }
  function blobs() { return state.photos.map(function (p) { return p.blob; }); }
  function needKey(k, label) {
    if (setting(k)) return true;
    showTab('settings'); say('أضف ' + label + ' أولًا.');
    return false;
  }
  function ask(prompt, images) {
    return Plants.gemini({ key: setting('secret-gemini'), model: setting('model'), prompt: prompt, images: images });
  }

  /* التعرّف */
  function identify() {
    var pn = setting('secret-plantnet'), gm = setting('secret-gemini');
    if (!pn && !gm) { needKey('secret-plantnet', 'مفتاح PlantNet أو مفتاح Gemini'); return; }
    task('جارٍ التعرّف…', function () {
      if (pn) return Plants.identify(blobs(), pn);
      return ask(Plants.identifyPrompt(), urls()).then(function (o) { return [].concat(o.matches || []); });
    }, renderMatches);
  }
  function reveal(id) { $(id).scrollIntoView({ block: 'start' }); }
  function renderMatches(matches) {
    state.matches = matches;
    if (!matches.length) { $('results').innerHTML = '<p class="panel empty">لم أتعرّف على نبات. جرّب صورة أقرب وأوضح.</p>'; reveal('results'); return; }
    $('results').innerHTML = '<h2>النتائج</h2>' + matches.map(function (m, i) {
      var img = /^https:\/\//.test(m.image || '') ? '<img src="' + esc(m.image) + '" alt="">' : '<span class="ph"></span>';
      return '<article class="card">' + img + '<div><strong>' + esc(m.name) + '</strong><small class="sci">' + esc(m.scientific) + '</small>' +
        '<small>' + esc(m.family) + '</small><span class="badge">الثقة <span class="num">' + (Number(m.score) || 0) + '%</span></span></div>' +
        '<div class="actions"><button type="button" class="btn small primary" data-save="' + i + '">احفظ في نباتاتي</button>' +
        '<button type="button" class="btn small plain" data-care="' + i + '">بطاقة العناية</button></div>' +
        '<div class="box" style="grid-column:1/-1" data-carebox="' + i + '" hidden></div></article>';
    }).join('');
    state.name = matches[0].name;
    reveal('results');
  }

  function careHtml(c) {
    var rows = [['الضوء', c.light], ['الري', c.water], ['التربة', c.soil], ['الحرارة', c.temperature], ['السمّية', c.toxicity]];
    return rows.filter(function (r) { return r[1]; }).map(function (r) { return '<p><b>' + r[0] + ':</b> ' + esc(r[1]) + '</p>'; }).join('') +
      list(c.tips);
  }
  function list(items) {
    var a = [].concat(items || []).filter(Boolean);
    return a.length ? '<ul>' + a.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '';
  }
  function care(i) {
    var m = state.matches[i];
    if (!m || !needKey('secret-gemini', 'مفتاح Gemini')) return;
    task('جارٍ إعداد بطاقة العناية…', function () { return ask(Plants.carePrompt(m.name, m.scientific)); }, function (c) {
      m.care = c;
      var box = document.querySelector('[data-carebox="' + i + '"]');
      box.innerHTML = careHtml(c); box.hidden = false; box.scrollIntoView({ block: 'nearest' });
      plants().filter(function (p) { return p.scientific === m.scientific; }).forEach(function (p) {
        updatePlant(p.id, { care: c });
      });
    });
  }

  function save(i) {
    var m = state.matches[i], all = plants();
    if (!m || !state.photos.length) return;
    if (all.length >= MAX_PLANTS) { say('وصلت إلى الحد (' + MAX_PLANTS + ' نبتة). احذف نبتة أولًا.'); return; }
    loadImage(state.photos[0].url).then(function (img) {
      var plant = { id: Date.now(), name: m.name, scientific: m.scientific, thumb: resize(img, 160, 0.7),
        care: m.care || null, needsWater: false, notes: '', history: [] };
      if (savePlants([plant].concat(plants()))) { reset(); showTab('garden'); }
    }).catch(function (e) { say(e.message); });
  }

  /* التشخيص */
  function context() {
    var c = {};
    Array.prototype.forEach.call(document.querySelectorAll('[data-ctx]'), function (el) { c[el.getAttribute('data-ctx')] = el.value.trim(); });
    return c;
  }
  function diagnose() {
    if (!state.photos.length) { say('التقط صورة للنبات أولًا.'); return; }
    if (!needKey('secret-gemini', 'مفتاح Gemini')) return;
    var plantId = state.plantId;
    task('جارٍ التشخيص…', function () { return ask(Plants.diagnosePrompt(state.name, context()), urls()); }, function (d) {
      $('diagnosis').innerHTML = diagnosisHtml(d); reveal('diagnosis');
      var p = plants().filter(function (x) { return x.id === plantId; })[0];
      if (p) updatePlant(p.id, { needsWater: d.needsWater === true, history: [{ id: Date.now(), summary: String(d.summary || '') }].concat(p.history || []).slice(0, MAX_HISTORY) });
    });
  }
  function diagnosisHtml(d) {
    var head = '<div class="box' + (d.urgent ? ' urgent' : '') + '"><h3>' + (d.urgent ? 'يحتاج إلى تدخل سريع' : d.healthy ? 'يبدو سليمًا' : 'خلاصة التشخيص') +
      '</h3>' + (d.needsWater === true ? '<span class="badge due">يحتاج إلى ري</span>' : '') + '<p>' + esc(d.summary) + '</p></div>';
    var probs = [].concat(d.problems || []).filter(Boolean).map(function (p) {
      return '<div class="box"><h3>' + esc(p.name) + ' <span class="badge">' + esc(p.likelihood) + '</span></h3>' +
        (p.signs ? '<p><b>العلامات:</b> ' + esc(p.signs) + '</p>' : '') + list(p.treatment) +
        (p.prevention ? '<p><b>الوقاية:</b> ' + esc(p.prevention) + '</p>' : '') + '</div>';
    }).join('');
    var qs = list(d.questions);
    return '<h2>التشخيص</h2>' + head + probs +
      (qs ? '<div class="box"><h3>أسئلة تحسم التشخيص</h3>' + qs + '<p class="empty">اكتب إجابتك في خانة الأعراض ثم اضغط «شخّص الآن» مجددًا.</p></div>' : '');
  }
  function pests() {
    if (!state.photos.length) { say('التقط صورة للنبات أولًا.'); return; }
    if (!needKey('secret-plantnet', 'مفتاح PlantNet')) return;
    task('جارٍ فحص الأمراض…', function () { return Plants.diseases(blobs(), setting('secret-plantnet')); }, function (items) {
      $('diagnosis').innerHTML = '<h2>مؤشر أولي من PlantNet</h2>' + (items.length ? items.map(function (x) {
        return '<div class="box"><h3>' + esc(x.label) + '</h3><p><span class="badge">الثقة <span class="num">' + x.score + '%</span></span> <span class="num">' + esc(x.code) + '</span></p></div>';
      }).join('') : '<p class="panel empty">لم تتعرّف الخدمة على مرض معروف لديها. هذا لا يعني أن النبات سليم.</p>');
      reveal('diagnosis');
    });
  }
  // المشاركة تُستدعى مباشرة من الضغطة، كما يشترط iPhone.
  function share() {
    var text = Plants.shareText({ name: state.name }, context());
    if (navigator.clipboard) navigator.clipboard.writeText(text).catch(function () {});
    var files = state.photos.map(function (p, i) { return new File([p.blob], 'plant-' + (i + 1) + '.jpg', { type: 'image/jpeg' }); });
    var data = { files: files, text: text };
    if (!files.length || !navigator.canShare || !navigator.canShare(data)) {
      say('نُسخ الوصف. افتح تطبيق Claude، وألصقه، وأرفق الصور.'); return;
    }
    navigator.share(data).catch(function (e) { if (e.name !== 'AbortError') say('تعذّرت المشاركة. الوصف منسوخ، فألصقه في Claude وأرفق الصور.'); });
  }

  /* نباتاتي */
  function renderGarden() {
    var all = plants();
    if (!all.length) { $('view-garden').innerHTML = '<p class="panel empty">لا نباتات محفوظة بعد. صوّر نبتة ثم اضغط «احفظ في نباتاتي».</p>'; return; }
    $('view-garden').innerHTML = all.map(function (p) {
      var badge = p.needsWater === true ? '<span class="badge due">يحتاج إلى ري</span>' : '';
      var img = /^data:image\//.test(p.thumb || '') ? '<img src="' + esc(p.thumb) + '" alt="">' : '<span class="ph"></span>';
      return '<article class="card" data-id="' + Number(p.id) + '">' + img + '<div><strong>' + esc(p.name) + '</strong><small class="sci">' + esc(p.scientific) + '</small>' + badge + '</div>' +
        '<div class="actions">' + (p.needsWater === true ? '<button type="button" class="btn small primary" data-act="water">تم الري</button>' : '') +
        '<button type="button" class="btn small" data-act="diagnose">شخّصه</button></div>' +
        '<details style="grid-column:1/-1"><summary>التفاصيل</summary>' +
        '<label class="field"><span>الاسم</span><input type="text" data-edit="name" value="' + esc(p.name) + '"></label>' +
        '<label class="field"><span>ملاحظاتي</span><textarea data-edit="notes">' + esc(p.notes) + '</textarea></label>' +
        (p.care ? '<div class="box">' + careHtml(p.care) + '</div>' : '') +
        ((p.history || []).length ? '<div class="box"><h3>تشخيصات سابقة</h3>' + p.history.map(function (h) {
          return '<p><span class="num">' + new Date(h.id).toLocaleDateString('en-GB') + '</span> — ' + esc(h.summary) + '</p>';
        }).join('') + '</div>' : '') +
        '<div class="actions"><button type="button" class="btn small plain" data-act="delete">احذف النبتة</button></div></details></article>';
    }).join('');
  }
  function plantAction(btn) {
    var id = Number(btn.closest('[data-id]').getAttribute('data-id')), act = btn.getAttribute('data-act');
    var p = plants().filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    if (act === 'water') { updatePlant(id, { needsWater: false }); renderGarden(); }
    if (act === 'diagnose') {
      reset(); state.plantId = id; state.name = p.name;
      showTab('scan'); $('diagForm').hidden = false;
      say('التقط صورة حديثة لـ«' + p.name + '»، ثم اضغط «شخّص الآن».');
    }
    if (act === 'delete') {
      if (btn.getAttribute('data-sure') !== '1') { btn.setAttribute('data-sure', '1'); btn.textContent = 'اضغط مرة أخرى لتأكيد الحذف'; return; }
      savePlants(plants().filter(function (x) { return x.id !== id; })); renderGarden();
    }
  }

  /* الأحداث */
  $('shootBtn').onclick = function () { $('camera').click(); };
  $('pickBtn').onclick = function () { $('gallery').click(); };
  ['camera', 'gallery'].forEach(function (id) { $(id).onchange = function () { addFiles(this.files); this.value = ''; }; });
  $('clearBtn').onclick = reset;
  $('identifyBtn').onclick = identify;
  $('diagToggle').onclick = function () { $('diagForm').hidden = false; $('diagForm').scrollIntoView({ behavior: 'smooth' }); };
  $('diagnoseBtn').onclick = diagnose;
  $('pestBtn').onclick = pests;
  $('shareBtn').onclick = share;
  $('saveKeys').onclick = function () {
    var ok = db.set('secret-plantnet', $('keyPn').value.trim()) && db.set('secret-gemini', $('keyGm').value.trim()) && db.set('model', $('model').value.trim() || MODEL);
    say(ok ? 'حُفظت الإعدادات.' : 'تعذّر الحفظ على هذا الجهاز.');
  };
  document.addEventListener('click', function (e) {
    var tab = e.target.closest('[data-tab]'), saveBtn = e.target.closest('[data-save]'), careBtn = e.target.closest('[data-care]'), act = e.target.closest('[data-act]');
    if (tab) showTab(tab.getAttribute('data-tab'));
    if (saveBtn) save(Number(saveBtn.getAttribute('data-save')));
    if (careBtn) care(Number(careBtn.getAttribute('data-care')));
    if (act) plantAction(act);
  });
  $('view-garden').addEventListener('change', function (e) {
    var key = e.target.getAttribute('data-edit');
    if (!key) return;
    var change = {};
    change[key] = e.target.value.trim();
    updatePlant(Number(e.target.closest('[data-id]').getAttribute('data-id')), change);
  });

  $('keyPn').value = setting('secret-plantnet');
  $('keyGm').value = setting('secret-gemini');
  $('model').value = setting('model');
  $('origin').textContent = location.origin;
  Kit.registerSW('../../sw.js').catch(function () {});
})();
