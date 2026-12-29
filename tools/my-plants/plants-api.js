/* اتصالات «نباتاتي» ومنطقها: PlantNet للتعرّف، وGemini للتشخيص والعناية. لا يلمس الصفحة. */
(function (root) {
  'use strict';
  var PN = 'https://my-api.plantnet.org/v2/';
  var GM = 'https://generativelanguage.googleapis.com/v1beta/models/';

  function fail(message, status) { var e = new Error(message); e.status = status; return e; }

  function explain(status, service) {
    if (status === 429) return 'انتهت الحصة المجانية مؤقتًا في ' + service + '. حاول لاحقًا.';
    if (status === 401 || status === 403) return 'رُفض المفتاح في ' + service + '. راجعه في الإعدادات، وتأكد من قيوده.';
    if (status === 413) return 'حجم الصور كبير. أرسل صورًا أقل.';
    return 'تعذّر الطلب من ' + service + ' (رمز ' + status + ').';
  }

  function send(fetchFn, url, options) {
    var f = fetchFn || root.fetch.bind(root);
    return f(url, options).catch(function () { throw fail('تعذّر الاتصال. تأكد من الإنترنت ثم أعد المحاولة.', 0); });
  }

  // طلب PlantNet بالعربية، ثم دونها إن رُفضت اللغة.
  function plantnet(path, extra, files, key, fetchFn, lang) {
    var form = new FormData();
    files.forEach(function (file, i) { form.append('images', file, 'p' + i + '.jpg'); });
    var url = PN + path + '?api-key=' + encodeURIComponent(key) + extra + (lang ? '&lang=' + lang : '');
    return send(fetchFn, url, { method: 'POST', body: form }).catch(function (e) {
      throw fail(e.message + ' وتأكد من تفعيل «expose my API key» وإضافة عنوان الموقع في «Authorized domains» لدى PlantNet.', 0);
    }).then(function (res) {
      if (res.ok) return res.json();
      if (res.status === 404) return { results: [] };
      if (res.status === 400 && lang) return plantnet(path, extra, files, key, fetchFn, '');
      throw fail(explain(res.status, 'PlantNet'), res.status);
    });
  }

  function identify(files, key, fetchFn) {
    return plantnet('identify/all', '&nb-results=4&include-related-images=true', files, key, fetchFn, 'ar').then(function (data) {
      return (data.results || []).map(function (r) {
        var s = r.species || {}, img = r.images && r.images[0] && r.images[0].url;
        return {
          score: Math.round((r.score || 0) * 100),
          scientific: s.scientificNameWithoutAuthor || '',
          name: (s.commonNames && s.commonNames[0]) || s.scientificNameWithoutAuthor || '',
          family: (s.family && s.family.scientificNameWithoutAuthor) || '',
          image: (img && (img.s || img.m)) || ''
        };
      });
    });
  }

  function diseases(files, key, fetchFn) {
    return plantnet('diseases/identify', '&nb-results=4', files, key, fetchFn, 'ar').then(function (data) {
      return (data.results || []).map(function (r) {
        return { score: Math.round((r.score || 0) * 100), code: r.name || '', label: r.description || r.name || '' };
      });
    });
  }

  function imagePart(dataUrl) {
    var m = /^data:([^;]+);base64,(.*)$/.exec(dataUrl);
    return { inline_data: { mime_type: m[1], data: m[2] } };
  }

  // يطلب من Gemini جوابًا بصيغة JSON ويعيده كائنًا.
  function gemini(o) {
    var parts = [{ text: o.prompt }].concat((o.images || []).map(imagePart));
    return send(o.fetch, GM + encodeURIComponent(o.model) + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': o.key },
      body: JSON.stringify({ contents: [{ role: 'user', parts: parts }], generationConfig: { responseMimeType: 'application/json' } })
    }).then(function (res) {
      if (res.ok) return res.json();
      if (res.status === 404) throw fail('النموذج «' + o.model + '» غير متاح. غيّر اسمه في الإعدادات.', 404);
      if (res.status === 400) throw fail('رفض Gemini الطلب. تأكد من المفتاح واسم النموذج.', 400);
      throw fail(explain(res.status, 'Gemini'), res.status);
    }).then(function (data) {
      var c = data.candidates && data.candidates[0];
      var text = ((c && c.content && c.content.parts) || []).map(function (p) { return p.thought ? '' : p.text || ''; }).join('');
      try {
        var out = JSON.parse(text.replace(/^\s*```(?:json)?|```\s*$/g, ''));
        if (out && typeof out === 'object') return out;
      } catch (e) { /* يُبلَّغ أدناه */ }
      throw fail('جاء رد Gemini غير مفهوم. أعد المحاولة.', 200);
    });
  }

  var RULES = 'أنت خبير نباتات. أجب بالعربية الفصحى، وبكائن JSON فقط. إن لم تكفِ الصور للحكم فقل ذلك ولا تخمّن.';

  function identifyPrompt() {
    return RULES + ' تعرّف على النبات في الصور. الصيغة: {"matches":[{"name":"الاسم العربي","scientific":"","family":"","score":0}]} ' +
      'وscore من 0 إلى 100، وبحد أقصى 4 احتمالات. إن لم يكن في الصور نبات فأعد قائمة فارغة.';
  }

  function carePrompt(name, scientific) {
    return RULES + ' قدّم بطاقة عناية مختصرة للنبات «' + name + '» (' + scientific + ') في مناخ الإمارات. الصيغة: ' +
      '{"arabicName":"الاسم العربي الشائع","summary":"سطر واحد","light":{"level":2,"label":"","note":""},"water":{"level":2,"label":"","note":""},' +
      '"soil":{"label":"","note":""},"temperature":{"min":15,"max":45,"note":""},"toxicity":{"level":"safe|caution|toxic","label":"","note":"خطره على الإنسان والحيوانات الأليفة"},"tips":[""]}. ' +
      'label كلمتان أو ثلاث على الأكثر، وnote من جملتين إلى ثلاث بلغة بسيطة فيها تفاصيل عملية (كم ومتى وكيف)، وlevel للضوء من 1 (ظل) إلى 3 (شمس كاملة) وللري من 1 (قليل) إلى 3 (غزير)، والحرارة بالمئوية، وتلميحات لا تزيد على 3.';
  }

  function describe(c) {
    var labels = { place: 'المكان', light: 'الضوء', water: 'الري', since: 'بداية الأعراض', spread: 'انتشارها', notes: 'الأعراض والملاحظات' };
    return Object.keys(labels).filter(function (k) { return c[k]; })
      .map(function (k) { return labels[k] + ': ' + c[k]; }).join('\n');
  }

  function diagnosePrompt(name, context) {
    return RULES + ' شخّص حالة هذا النبات' + (name ? ' («' + name + '»)' : '') + ' من الصور والمعلومات. ابدأ بالأسباب البيئية (الري والضوء) قبل الأمراض، ' +
      'وقدّم المكافحة الأقل ضررًا قبل المبيدات. اجعل needsWater صحيحًا فقط إن ظهرت علامات جفاف أو عطش، لا عند الإفراط في الري. المعلومات:\n' + (describe(context) || 'لا معلومات إضافية.') + '\nالصيغة: ' +
      '{"healthy":false,"needsWater":false,"summary":"","urgent":false,"problems":[{"name":"","likelihood":"مرجّح|محتمل|ضعيف","signs":"","treatment":[""],"prevention":""}],"questions":["سؤال يحسم التشخيص"]}';
  }

  function shareText(plant, context) {
    return 'شخّص حالة نباتي من الصور المرفقة، واسألني عما ينقصك.\n' +
      (plant && plant.name ? 'النبات: ' + plant.name + '\n' : '') + describe(context || {});
  }

  var api = { identify: identify, diseases: diseases, gemini: gemini, identifyPrompt: identifyPrompt, carePrompt: carePrompt,
    diagnosePrompt: diagnosePrompt, shareText: shareText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Plants = api;
})(this);
