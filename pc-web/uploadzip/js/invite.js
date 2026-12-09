// pc-web/js/invite.js
// 手机端 H5：销售邀请码 → 导师扫码注册 → 自动开通工作室 → 展示并复制 PC 驾驶舱地址
(function () {
  var API = window.YZApi;
  var params = new URLSearchParams(window.location.search);
  var code = String(params.get('code') || '').trim().toUpperCase();
  var app = document.getElementById('app');

  var PRESETS = [
    { key: 'yanjie', name: '商业咨询 / 知识 IP' },
    { key: 'finance', name: '财税 / 股权 / 法律' },
    { key: 'aesthetics', name: '美业 / 大健康' }
  ];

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
        navigator.clipboard.writeText(text).then(resolve, function () { fallback(); });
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

  function renderInvalid(reason) {
    document.title = '邀请码不可用';
    app.innerHTML =
      '<div class="invalid">' +
      '<div class="icon">⚠️</div>' +
      '<h2>邀请链接暂不可用</h2>' +
      '<p>' + esc(reason || '邀请码无效') + '</p>' +
      '<p>请联系给您发送邀请二维码的销售人员，重新获取有效邀请。</p>' +
      '</div>';
  }

  function renderForm(invite) {
    document.title = '注册 ' + invite.productTitle;
    var crest = esc(String(invite.brandTitle || '臻').charAt(0));
    app.innerHTML =
      '<div class="brand-head">' +
      '<div class="brand-crest">' + crest + '</div>' +
      '<div class="brand-title">' + esc(invite.brandTitle) + '</div>' +
      '<div class="brand-sub">邀请您加入【' + esc(invite.productTitle) + '】</div>' +
      '</div>' +
      '<div class="invite-badge">专属销售：' + esc(invite.salesName) +
      '　｜　开通套餐：' + esc(invite.plan) + ' · ' + esc(invite.days) + ' 天</div>' +
      '<form id="regForm" autocomplete="off">' +
      '<div class="field"><label>工作室 / 机构名称 *</label><input id="fStudio" type="text" maxlength="30" placeholder="如：睿智商业增长社" /></div>' +
      '<div class="field"><label>首席导师姓名 *</label><input id="fMentor" type="text" maxlength="20" placeholder="如：张老师" /></div>' +
      '<div class="field"><label>登录手机号 *</label><input id="fPhone" type="tel" inputmode="numeric" maxlength="11" placeholder="11 位手机号，用于登录 PC 交付后台" />' +
      '</div>' +
      '<div class="field"><label>设置登录密码 *</label><input id="fPass" type="password" maxlength="32" placeholder="至少 4 位" /></div>' +
      '<div class="field"><label>确认登录密码 *</label><input id="fPass2" type="password" maxlength="32" placeholder="再输入一次" /></div>' +
      '<div class="field"><label>所属行业模板</label><select id="fPreset">' +
      PRESETS.map(function (p) {
        return '<option value="' + p.key + '"' + (p.key === invite.presetKey ? ' selected' : '') + '>' + p.name + '</option>';
      }).join('') +
      '</select></div>' +
      '<div class="field"><label>官方微信号（选填）</label><input id="fWechat" type="text" maxlength="40" placeholder="展示在您的门户名片上" /></div>' +
      '<div class="err-line" id="errLine"></div>' +
      '<button type="submit" class="submit-btn" id="btnSubmit">立即注册并开通工作室</button>' +
      '</form>';

    var form = document.getElementById('regForm');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      submit(invite);
    });
  }

  function submit(invite) {
    var errLine = document.getElementById('errLine');
    var btn = document.getElementById('btnSubmit');
    var data = {
      code: invite.code,
      studioName: document.getElementById('fStudio').value.trim(),
      mentorName: document.getElementById('fMentor').value.trim(),
      phone: document.getElementById('fPhone').value.trim(),
      password: document.getElementById('fPass').value,
      presetKey: document.getElementById('fPreset').value,
      wechat: document.getElementById('fWechat').value.trim()
    };
    var pass2 = document.getElementById('fPass2').value;
    errLine.textContent = '';
    if (!data.studioName) { errLine.textContent = '请填写工作室 / 机构名称'; return; }
    if (!data.mentorName) { errLine.textContent = '请填写首席导师姓名'; return; }
    if (!/^1\d{10}$/.test(data.phone)) { errLine.textContent = '请填写 11 位手机号'; return; }
    if (data.password.length < 4) { errLine.textContent = '登录密码至少 4 位'; return; }
    if (data.password !== pass2) { errLine.textContent = '两次输入的密码不一致'; return; }

    btn.disabled = true;
    btn.textContent = '正在开通…';
    API.registerByInvite(data).then(function (res) {
      renderDone(res, data);
    }).catch(function (err) {
      btn.disabled = false;
      btn.textContent = '立即注册并开通工作室';
      errLine.textContent = (err && err.message) || '注册失败，请稍后重试';
    });
  }

  function renderDone(res, form) {
    document.title = '注册完成';
    var base = (API.getPublicBaseUrl() || window.location.origin || '').replace(/\/+$/, '');
    var loginUrl = base + '/?phone=' + encodeURIComponent(form.phone);
    var tenantId = (res.tenant && res.tenant.tenantId) || '';
    app.innerHTML =
      '<div class="done">' +
      '<div class="done-line">您已完成注册</div>' +
      '<div class="done-line">您的驾驶舱地址为:</div>' +
      '<div class="done-url">' + esc(base) + ' (用电脑打开)</div>' +
      '<button type="button" class="pill-btn" id="btnCopy">复制链接</button>' +
      '<div class="done-card">' +
      '<div><strong>登录账号：</strong>' + esc(form.phone) + '</div>' +
      '<div><strong>登录密码：</strong>您刚刚设置的密码</div>' +
      '<div><strong>工作室：</strong>' + esc(form.studioName) + (tenantId ? '（ID：' + esc(tenantId) + '）' : '') + '</div>' +
      '<div style="margin-top:6px;color:#8b919c;">请将上方链接发送到电脑（如文件传输助手）后在浏览器打开，用以上账号登录即可使用交付后台。</div>' +
      '</div>' +
      '<a class="mini-link" id="lnkOpen" href="' + esc(loginUrl) + '">在当前浏览器直接打开登录页 ›</a>' +
      '</div>';

    document.getElementById('btnCopy').addEventListener('click', function () {
      copyText(base).then(function () {
        toast('已复制驾驶舱地址，请在电脑浏览器打开');
      }).catch(function () {
        toast('复制失败，请长按上方地址手动复制');
      });
    });
  }

  function init() {
    var cloudUrl = params.get('cloudUrl');
    if (cloudUrl) API.setCloudUrl(cloudUrl);

    API.detectLocalProxy().then(function () {
      if (!code) {
        renderInvalid('缺少邀请码，请通过销售人员发送的二维码或链接打开');
        return null;
      }
      return API.getPublicInviteInfo(code).then(function (res) {
        if (!res || !res.valid) {
          renderInvalid(res && res.reason);
        } else {
          renderForm(res.invite);
        }
      });
    }).catch(function (err) {
      renderInvalid((err && err.message) || '网络异常，请稍后重试');
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
