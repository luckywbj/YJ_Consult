// pc-web/js/lead.js
// 公开 H5 落地页：承接 问卷 / 测评 / 课程 投放短链（?t=<tenantId>&l=<code> 或 ?t=<tenantId>&id=<leadMagnetId>）
(function () {
  var API = window.YZApi;
  var app = document.getElementById('app');
  var params = new URLSearchParams(window.location.search);
  var tenantId = String(params.get('t') || params.get('tenantId') || '').trim();
  var linkCode = String(params.get('l') || params.get('code') || '').trim();
  var leadId = String(params.get('id') || params.get('leadId') || '').trim();

  var pageState = {
    targetType: '',
    tenant: null,
    link: null,
    leadMagnet: null,
    product: null,
    questions: [],
    contact: { name: '', phone: '', wechat: '' },
    submitting: false,
    submitted: false,
    result: null
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(msg) {
    var box = document.getElementById('toast');
    box.textContent = msg;
    box.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { box.classList.add('hidden'); }, 2400);
  }

  function copyText(text) {
    return new Promise(function (resolve, reject) {
      if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(resolve, fallback);
      } else {
        fallback();
      }
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        try {
          var ok = document.execCommand('copy');
          document.body.removeChild(ta);
          ok ? resolve() : reject(new Error('copy failed'));
        } catch (e) {
          document.body.removeChild(ta);
          reject(e);
        }
      }
    });
  }

  function getStudioName() {
    var t = pageState.tenant || {};
    var b = t.brandConfig || {};
    var bi = t.basicInfo || {};
    return bi.shortName || b.navTitle || t.studioName || '果石空间工作室';
  }

  function getAdvisorWechat() {
    var t = pageState.tenant || {};
    var b = t.brandConfig || {};
    var bi = t.basicInfo || {};
    return b.wechat || bi.contact || 'guoshi_space';
  }

  function renderError(msg) {
    document.title = '内容暂不可用';
    app.innerHTML =
      '<div class="card state-box">' +
      '<div class="state-icon">⚠️</div>' +
      '<div class="state-title">' + esc(msg || '该链接已失效或不存在') + '</div>' +
      '<div class="state-sub">请联系分享该链接的顾问或导师获取最新有效链接。</div>' +
      '</div>';
  }

  function renderCourse() {
    var p = pageState.product || {};
    var studioName = getStudioName();
    var wx = getAdvisorWechat();
    document.title = (p.name || '精选课程') + ' · ' + studioName;
    app.innerHTML =
      '<div class="card hero-card">' +
      '<div class="tag">' + esc(studioName) + ' · 精选课程</div>' +
      '<div class="title">' + esc(p.name || '精选课程') + '</div>' +
      (p.coverUrl ? '<img class="course-cover" src="' + esc(p.coverUrl) + '" alt="课程封面" />' : '') +
      '<div class="price-row">' +
      '<span class="price-cur">' + (Number(p.price) > 0 ? ('¥' + esc(p.price)) : '免费体验') + '</span>' +
      (Number(p.originalPrice) > Number(p.price) ? '<span class="price-orig">原价 ¥' + esc(p.originalPrice) + '</span>' : '') +
      '</div>' +
      '<div class="desc">' + esc(p.summary || '添加顾问微信了解课程详情、试听内容与报名方式。') + '</div>' +
      '<div class="contact-box">' +
      '<div style="font-size:13px;color:#665d55;">添加顾问微信咨询与预约</div>' +
      '<div class="contact-wx">微信号：' + esc(wx) + '</div>' +
      '<button type="button" class="btn btn-primary" id="btnCopyWx">复制顾问微信号</button>' +
      '</div>' +
      '</div>';
    var btn = document.getElementById('btnCopyWx');
    if (btn) {
      btn.addEventListener('click', function () {
        copyText(wx).then(function () { toast('已复制微信号：' + wx); }, function () { toast('请手动复制：' + wx); });
      });
    }
  }

  function renderSiteFallback() {
    var t = pageState.tenant || {};
    var bi = t.basicInfo || {};
    var b = t.brandConfig || {};
    var studioName = getStudioName();
    var wx = getAdvisorWechat();
    document.title = studioName;
    app.innerHTML =
      '<div class="card hero-card">' +
      '<div class="tag">专属品牌门户</div>' +
      '<div class="title">' + esc(studioName) + '</div>' +
      '<div class="desc">' + esc(bi.intro || b.mission || '欢迎访问我们的工作室，添加下方微信获取 1V1 咨询服务。') + '</div>' +
      '<div class="contact-box">' +
      '<div style="font-size:13px;color:#665d55;">添加首席顾问微信</div>' +
      '<div class="contact-wx">微信号：' + esc(wx) + '</div>' +
      '<button type="button" class="btn btn-primary" id="btnCopyWx">复制微信号</button>' +
      '</div>' +
      '</div>';
    var btn = document.getElementById('btnCopyWx');
    if (btn) {
      btn.addEventListener('click', function () {
        copyText(wx).then(function () { toast('已复制微信号：' + wx); }, function () { toast('请手动复制：' + wx); });
      });
    }
  }

  function renderResult() {
    var lm = pageState.leadMagnet || {};
    var r = pageState.result || {};
    var isEval = pageState.targetType === 'evaluation' || lm.kind === 'evaluation';
    var wx = r.mentorWechat || getAdvisorWechat();
    document.title = (isEval ? '测评报告' : '提交成功') + ' · ' + (r.studioName || getStudioName());

    app.innerHTML =
      '<div class="card hero-card">' +
      '<div class="tag">' + (isEval ? '测评诊断报告' : '提交回执') + '</div>' +
      '<div class="title">' + esc(lm.title || '感谢参与') + '</div>' +
      (isEval
        ? '<div class="score-box"><div class="score-num">' + esc(r.score != null ? r.score : 0) + '<span>分</span></div><div class="score-level">' + esc(r.level || '诊断完成') + '</div></div>'
        : '<div class="ok-banner">✅ 您的问卷信息已送达 ' + esc(r.studioName || getStudioName()) + '</div>') +
      '<div class="summary-box">' +
      '<div class="summary-label">诊断摘要与行动建议</div>' +
      '<div class="summary-body">' + esc(r.summary || '我们已收到您的填写内容，顾问将尽快为您整理针对性建议。') + (r.advice ? ('\n\n' + esc(r.advice)) : '') + '</div>' +
      '</div>' +
      '<div class="contact-box">' +
      '<div style="font-size:13.5px;font-weight:600;color:#4d453d;">添加首席顾问微信，领取完整 1V1 拆解建议</div>' +
      '<div class="contact-wx">微信号：' + esc(wx) + '</div>' +
      '<button type="button" class="btn btn-primary" id="btnCopyWx">复制微信号</button>' +
      '</div>' +
      '</div>';

    var btn = document.getElementById('btnCopyWx');
    if (btn) {
      btn.addEventListener('click', function () {
        copyText(wx).then(function () { toast('已复制微信号：' + wx); }, function () { toast('请手动复制：' + wx); });
      });
    }
  }

  function renderLeadForm() {
    var lm = pageState.leadMagnet || {};
    var isEval = pageState.targetType === 'evaluation' || lm.kind === 'evaluation';
    var studioName = getStudioName();
    var link = pageState.link;
    document.title = (lm.title || (isEval ? '商业诊断测评' : '客户调研问卷')) + ' · ' + studioName;

    var qHtml = pageState.questions.map(function (q, idx) {
      var body = '';
      if (q.type === '单选') {
        body = '<div class="opt-list">' + (q.options || []).map(function (opt) {
          var active = q.value === opt;
          return '<div class="opt-item' + (active ? ' active' : '') + '" data-qidx="' + idx + '" data-kind="single" data-val="' + esc(opt) + '">' +
            '<span class="opt-mark">' + (active ? '●' : '') + '</span>' +
            '<span class="opt-txt">' + esc(opt) + '</span>' +
            '</div>';
        }).join('') + '</div>';
      } else if (q.type === '多选') {
        var selectedArr = Array.isArray(q.value) ? q.value : [];
        body = '<div class="opt-list">' + (q.options || []).map(function (opt) {
          var active = selectedArr.indexOf(opt) >= 0;
          return '<div class="opt-item' + (active ? ' active' : '') + '" data-qidx="' + idx + '" data-kind="multi" data-val="' + esc(opt) + '">' +
            '<span class="opt-mark square">' + (active ? '✓' : '') + '</span>' +
            '<span class="opt-txt">' + esc(opt) + '</span>' +
            '</div>';
        }).join('') + '</div>';
      } else {
        body = '<textarea class="q-textarea" data-qidx="' + idx + '" placeholder="请简述您的实际情况…">' + esc(typeof q.value === 'string' ? q.value : '') + '</textarea>';
      }
      return '<div class="card">' +
        '<div class="q-head"><span class="q-num">Q' + (idx + 1) + '</span><span class="q-type">[' + esc(q.type || '填空') + ']</span><span class="q-title">' + esc(q.title || '') + '</span></div>' +
        body +
        '</div>';
    }).join('');

    app.innerHTML =
      '<div class="card hero-card">' +
      '<div class="tag">' + (isEval ? '商业诊断测评' : '客户调研问卷') + ' · ' + esc(studioName) + '</div>' +
      '<div class="title">' + esc(lm.title || '问卷调研') + '</div>' +
      (lm.description ? '<div class="desc">' + esc(lm.description) + '</div>' : '') +
      (link && link.platform ? '<div class="meta">渠道来源：' + esc(link.platform) + (link.ipName ? (' · ' + esc(link.ipName)) : '') + '</div>' : '') +
      '</div>' +
      qHtml +
      '<div class="card">' +
      '<div class="section-title">联系方式</div>' +
      '<div class="section-sub">填写后便于导师为您发送完整评估结果与专属建议</div>' +
      '<div class="field"><label>您的称呼</label><input id="fName" class="field-input" maxlength="40" placeholder="例如：张女士 / 李总" value="' + esc(pageState.contact.name) + '" /></div>' +
      '<div class="field"><label>手机号</label><input id="fPhone" class="field-input" maxlength="30" placeholder="请输入手机号（选填）" value="' + esc(pageState.contact.phone) + '" /></div>' +
      '<div class="field"><label>微信号</label><input id="fWechat" class="field-input" maxlength="50" placeholder="请输入微信号（选填）" value="' + esc(pageState.contact.wechat) + '" /></div>' +
      '</div>' +
      '<button type="button" class="btn btn-primary" id="btnSubmit"' + (pageState.submitting ? ' disabled' : '') + '>' +
      (pageState.submitting ? '提交中…' : (isEval ? '提交并生成诊断报告' : '提交问卷')) +
      '</button>';

    app.querySelectorAll('.opt-item').forEach(function (el) {
      el.addEventListener('click', function () {
        var qidx = Number(el.dataset.qidx);
        var kind = el.dataset.kind;
        var val = el.dataset.val;
        var q = pageState.questions[qidx];
        if (!q) return;
        syncInputsToState();
        if (kind === 'single') {
          q.value = val;
        } else {
          var arr = Array.isArray(q.value) ? q.value.slice() : [];
          var pos = arr.indexOf(val);
          if (pos >= 0) arr.splice(pos, 1);
          else arr.push(val);
          q.value = arr;
        }
        renderLeadForm();
      });
    });

    app.querySelectorAll('.q-textarea').forEach(function (ta) {
      ta.addEventListener('input', function () {
        var qidx = Number(ta.dataset.qidx);
        if (pageState.questions[qidx]) pageState.questions[qidx].value = ta.value;
      });
    });

    var btnSubmit = document.getElementById('btnSubmit');
    if (btnSubmit) {
      btnSubmit.addEventListener('click', handleSubmit);
    }
  }

  function syncInputsToState() {
    var fn = document.getElementById('fName');
    var fp = document.getElementById('fPhone');
    var fw = document.getElementById('fWechat');
    if (fn) pageState.contact.name = fn.value.trim();
    if (fp) pageState.contact.phone = fp.value.trim();
    if (fw) pageState.contact.wechat = fw.value.trim();
    app.querySelectorAll('.q-textarea').forEach(function (ta) {
      var qidx = Number(ta.dataset.qidx);
      if (pageState.questions[qidx]) pageState.questions[qidx].value = ta.value;
    });
  }

  async function handleSubmit() {
    if (pageState.submitting) return;
    syncInputsToState();

    for (var i = 0; i < pageState.questions.length; i++) {
      var q = pageState.questions[i];
      var empty = q.type === '多选'
        ? (!Array.isArray(q.value) || q.value.length === 0)
        : !String(q.value || '').trim();
      if (empty) {
        toast('请先完成第 ' + (i + 1) + ' 题');
        return;
      }
    }

    pageState.submitting = true;
    renderLeadForm();
    try {
      var lm = pageState.leadMagnet || {};
      var res = await API.submitPublicLeadMagnet({
        tenantId: (pageState.tenant && pageState.tenant.tenantId) || tenantId,
        leadMagnetId: lm.id || leadId,
        linkCode: (pageState.link && pageState.link.code) || linkCode,
        name: pageState.contact.name,
        phone: pageState.contact.phone,
        wechat: pageState.contact.wechat,
        answers: pageState.questions.map(function (q) {
          return {
            questionId: q.id || '',
            title: q.title || '',
            type: q.type || '填空',
            value: q.value
          };
        })
      });
      if (!res || !res.ok) {
        throw new Error((res && res.msg) || '提交失败，请稍后重试');
      }
      pageState.submitted = true;
      pageState.result = res.result || {};
      renderResult();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      toast((err && err.message) || '提交失败，请重试');
      pageState.submitting = false;
      renderLeadForm();
    }
  }

  function hydrateQuestions(lm) {
    var list = (lm && Array.isArray(lm.questions)) ? lm.questions : [];
    return list.map(function (q, idx) {
      var type = (q && q.type) || '填空';
      return {
        id: (q && q.id) || ('q_' + (idx + 1)),
        title: (q && q.title) || '',
        type: type,
        options: Array.isArray(q && q.options) ? q.options : [],
        value: type === '多选' ? [] : ''
      };
    });
  }

  async function init() {
    await API.detectLocalProxy();
    if (!linkCode && !leadId) {
      renderError('链接缺少问卷或推广码参数');
      return;
    }
    try {
      var res = linkCode
        ? await API.resolvePublicDispatchLink(linkCode, tenantId)
        : await API.getPublicLeadMagnet(leadId, tenantId, '');

      if (!res || !res.ok) {
        renderError((res && res.msg) || '该链接已停用或不存在');
        return;
      }

      pageState.tenant = res.tenant || null;
      pageState.link = res.link || null;
      pageState.leadMagnet = res.leadMagnet || null;
      pageState.product = res.product || null;
      pageState.targetType = res.targetType || (res.leadMagnet ? (res.leadMagnet.kind || 'survey') : 'site');

      if (pageState.leadMagnet) {
        pageState.questions = hydrateQuestions(pageState.leadMagnet);
        renderLeadForm();
      } else if (pageState.targetType === 'course' && pageState.product) {
        renderCourse();
      } else {
        renderSiteFallback();
      }
    } catch (err) {
      renderError((err && err.message) || '加载失败，请检查网络后重试');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
