// pages/lead/lead.js
const consultStore = require('../../utils/consultStore');

function buildQuestionsState(rawQuestions) {
  const qs = Array.isArray(rawQuestions) ? rawQuestions : [];
  return qs.map((q, idx) => ({
    id: String((q && q.id) || `Q-${idx + 1}`),
    title: String((q && q.title) || `第 ${idx + 1} 题`),
    type: String((q && q.type) || '填空'),
    options: Array.isArray(q && q.options) ? q.options.map(o => String(o || '')).filter(Boolean) : [],
    value: '',
    selectedMap: {}
  }));
}

Page({
  data: {
    loading: true,
    errorMsg: '',
    themeClass: 'theme-gold_luxury',
    hasCustomSkin: false,
    skinStyle: '',
    tenantId: '',
    studioName: '果石空间',
    linkCode: '',
    linkInfo: null,
    targetType: '', // 'survey' | 'evaluation' | 'course' | 'site'
    leadMagnet: null,
    courseProduct: null,
    questionsState: [],
    contact: {
      name: '',
      phone: '',
      wechat: ''
    },
    submitting: false,
    submitted: false,
    result: null
  },

  onLoad(options = {}) {
    const rawScene = options.scene ? decodeURIComponent(String(options.scene)) : '';
    let code = String(options.code || options.l || '').trim();
    let id = String(options.id || options.m || '').trim();
    let tenantId = String(options.tenantId || options.t || '').trim();

    if (rawScene) {
      if (rawScene.startsWith('l=')) code = rawScene.slice(2).trim();
      else if (rawScene.startsWith('m=')) id = rawScene.slice(2).trim();
      else if (/^LNK[A-Z0-9]+$/i.test(rawScene)) code = rawScene;
      else if (/^LM-[A-Z0-9-]+$/i.test(rawScene)) id = rawScene;
    }

    this.initEntry({ code, id, tenantId });
  },

  applyStudioChrome(tenantObj) {
    const tid = (tenantObj && tenantObj.tenantId) || this.data.tenantId || consultStore.getCurrentTenantId();
    if (tid) {
      consultStore.setCurrentTenant(tid);
    }
    const siteConfig = (tenantObj && tenantObj.siteConfig) || consultStore.getSiteConfig(tid);
    const themeClass = `theme-${(siteConfig && siteConfig.activeTheme) || 'gold_luxury'}`;
    const skinStyle = typeof consultStore.buildSkinCssVars === 'function' ? consultStore.buildSkinCssVars(siteConfig) : '';
    const hasCustomSkin = !!skinStyle;
    if (typeof consultStore.applySiteThemeChrome === 'function') {
      consultStore.applySiteThemeChrome(siteConfig, false);
    }
    const studioName = (tenantObj && (tenantObj.studioName || (tenantObj.brandConfig && tenantObj.brandConfig.navTitle)))
      || (siteConfig && siteConfig.navTitle)
      || '果石空间';
    return { tid, themeClass, hasCustomSkin, skinStyle, studioName };
  },

  initEntry({ code, id, tenantId }) {
    this.setData({ loading: true, errorMsg: '', linkCode: code, tenantId });
    if (code && typeof consultStore.resolveDispatchLinkAsync === 'function') {
      consultStore.resolveDispatchLinkAsync({ code }).then(res => {
        if (!res || !res.ok) {
          this.setData({
            loading: false,
            errorMsg: (res && res.msg) || '该推广链接已失效或不存在'
          });
          return;
        }
        const chrome = this.applyStudioChrome(res.tenant);
        if (res.targetType === 'site') {
          this.setData({ loading: false, targetType: 'site', tenantId: chrome.tid });
          if (typeof wx.switchTab === 'function') {
            wx.switchTab({ url: '/pages/index/index' });
          }
          return;
        }
        const vp = res.visitorProfile || {};
        if (res.targetType === 'course') {
          const prod = res.product || null;
          wx.setNavigationBarTitle({ title: (prod && prod.name) || chrome.studioName });
          this.setData({
            loading: false,
            targetType: 'course',
            linkInfo: res.link || null,
            courseProduct: prod,
            tenantId: chrome.tid,
            studioName: chrome.studioName,
            themeClass: chrome.themeClass,
            hasCustomSkin: chrome.hasCustomSkin,
            skinStyle: chrome.skinStyle
          });
          return;
        }
        const lm = res.leadMagnet || null;
        if (!lm) {
          this.setData({ loading: false, errorMsg: '关联的问卷或测评内容不存在' });
          return;
        }
        wx.setNavigationBarTitle({ title: lm.title || chrome.studioName });
        this.setData({
          loading: false,
          targetType: lm.kind || res.targetType || 'survey',
          linkInfo: res.link || null,
          leadMagnet: lm,
          questionsState: buildQuestionsState(lm.questions),
          tenantId: chrome.tid,
          studioName: chrome.studioName,
          themeClass: chrome.themeClass,
          hasCustomSkin: chrome.hasCustomSkin,
          skinStyle: chrome.skinStyle,
          contact: {
            name: vp.name || '',
            phone: vp.phone || '',
            wechat: vp.wechat || ''
          }
        });
      }).catch(() => {
        this.setData({ loading: false, errorMsg: '网络异常，请稍后重试' });
      });
      return;
    }

    if (id && typeof consultStore.fetchLeadMagnetAsync === 'function') {
      consultStore.fetchLeadMagnetAsync({ id, tenantId, linkCode: code }).then(res => {
        if (!res || !res.ok || !res.leadMagnet) {
          this.setData({ loading: false, errorMsg: (res && res.msg) || '问卷或测评不存在或已下线' });
          return;
        }
        const chrome = this.applyStudioChrome(res.tenant);
        const lm = res.leadMagnet;
        const vp = res.visitorProfile || {};
        wx.setNavigationBarTitle({ title: lm.title || chrome.studioName });
        this.setData({
          loading: false,
          targetType: lm.kind || 'survey',
          linkInfo: res.link || null,
          leadMagnet: lm,
          questionsState: buildQuestionsState(lm.questions),
          tenantId: chrome.tid || lm.tenantId,
          studioName: chrome.studioName,
          themeClass: chrome.themeClass,
          hasCustomSkin: chrome.hasCustomSkin,
          skinStyle: chrome.skinStyle,
          contact: {
            name: vp.name || '',
            phone: vp.phone || '',
            wechat: vp.wechat || ''
          }
        });
      }).catch(() => {
        this.setData({ loading: false, errorMsg: '加载失败，请稍后重试' });
      });
      return;
    }

    this.setData({ loading: false, errorMsg: '缺少推广参数，请从工作室主页或推广海报重新进入' });
  },

  onSelectSingle(e) {
    const ds = e.currentTarget.dataset;
    const qidx = Number(ds.qidx);
    const val = String(ds.val || '');
    const list = (this.data.questionsState || []).slice();
    if (!list[qidx]) return;
    list[qidx] = { ...list[qidx], value: val };
    this.setData({ questionsState: list });
  },

  onToggleMulti(e) {
    const ds = e.currentTarget.dataset;
    const qidx = Number(ds.qidx);
    const val = String(ds.val || '');
    const list = (this.data.questionsState || []).slice();
    if (!list[qidx]) return;
    const nextMap = { ...(list[qidx].selectedMap || {}) };
    if (nextMap[val]) delete nextMap[val];
    else nextMap[val] = true;
    const selectedArr = (list[qidx].options || []).filter(o => nextMap[o]);
    list[qidx] = { ...list[qidx], selectedMap: nextMap, value: selectedArr };
    this.setData({ questionsState: list });
  },

  onInputText(e) {
    const qidx = Number(e.currentTarget.dataset.qidx);
    const list = (this.data.questionsState || []).slice();
    if (!list[qidx]) return;
    list[qidx] = { ...list[qidx], value: e.detail.value };
    this.setData({ questionsState: list });
  },

  onContactInput(e) {
    const field = e.currentTarget.dataset.field;
    if (!field) return;
    this.setData({ [`contact.${field}`]: e.detail.value });
  },

  onGetPhoneNumber(e) {
    const detail = (e && e.detail) || {};
    if (detail.errMsg && !detail.errMsg.includes('ok')) {
      wx.showToast({ title: '您也可直接在下方填写手机号或微信号', icon: 'none' });
      return;
    }
    if (!detail.code || typeof consultStore.fetchPhoneByCode !== 'function') return;
    wx.showLoading({ title: '获取手机号...' });
    consultStore.fetchPhoneByCode(detail.code).then(res => {
      wx.hideLoading();
      if (res && res.ok && res.phone) {
        this.setData({ 'contact.phone': res.phone });
        wx.showToast({ title: '已自动填入手机号', icon: 'success' });
      } else {
        wx.showToast({ title: (res && res.msg) || '请手动输入手机号', icon: 'none' });
      }
    }).catch(() => {
      wx.hideLoading();
      wx.showToast({ title: '请手动输入手机号', icon: 'none' });
    });
  },

  submitLeadForm() {
    if (this.data.submitting) return;
    const lm = this.data.leadMagnet;
    if (!lm) return;
    const qs = this.data.questionsState || [];
    for (let i = 0; i < qs.length; i++) {
      const q = qs[i];
      const hasVal = Array.isArray(q.value) ? q.value.length > 0 : String(q.value || '').trim().length > 0;
      if (!hasVal) {
        wx.showToast({ title: `请先作答第 ${i + 1} 题`, icon: 'none' });
        return;
      }
    }
    const { name, phone, wechat } = this.data.contact || {};
    if (!String(phone || '').trim() && !String(wechat || '').trim()) {
      wx.showToast({ title: '请至少填写手机号或微信号以接收报告/建议', icon: 'none' });
      return;
    }

    const answers = qs.map(q => ({
      questionId: q.id,
      title: q.title,
      type: q.type,
      value: q.value
    }));
    this.setData({ submitting: true });
    consultStore.submitLeadMagnetAsync({
      tenantId: this.data.tenantId || lm.tenantId,
      leadMagnetId: lm.id,
      linkCode: this.data.linkCode,
      answers,
      name,
      phone,
      wechat
    }).then(res => {
      this.setData({ submitting: false });
      if (res && res.ok) {
        if (typeof consultStore.saveVisitorProfile === 'function') {
          consultStore.saveVisitorProfile({ name, phone, wechat });
        }
        this.setData({
          submitted: true,
          result: res.result || { score: 0, level: '已提交', summary: '感谢您的填写！' }
        });
      } else {
        wx.showToast({ title: (res && res.msg) || '提交失败，请重试', icon: 'none' });
      }
    }).catch(() => {
      this.setData({ submitting: false });
      wx.showToast({ title: '网络异常，请稍后重试', icon: 'none' });
    });
  },

  openTargetCourse() {
    const prod = this.data.courseProduct;
    if (prod && prod.id && typeof wx.setStorageSync === 'function') {
      wx.setStorageSync('pending_open_product_id', prod.id);
    }
    if (this.data.tenantId) {
      consultStore.setCurrentTenant(this.data.tenantId);
    }
    wx.switchTab({ url: '/pages/services/services' });
  },

  copyAdvisorWechat() {
    const wxId = (this.data.result && this.data.result.mentorWechat) || 'guoshi_space';
    wx.setClipboardData({
      data: wxId,
      success: () => wx.showToast({ title: '已复制顾问微信号', icon: 'success' })
    });
  },

  callAdvisorPhone() {
    const phone = (this.data.result && this.data.result.mentorPhone) || '';
    if (!phone) {
      this.copyAdvisorWechat();
      return;
    }
    wx.makePhoneCall({ phoneNumber: phone, fail: () => {} });
  },

  goToStudioHome() {
    if (this.data.tenantId) consultStore.setCurrentTenant(this.data.tenantId);
    wx.switchTab({ url: '/pages/index/index' });
  },

  goToStudioCourses() {
    if (this.data.tenantId) consultStore.setCurrentTenant(this.data.tenantId);
    wx.switchTab({ url: '/pages/services/services' });
  },

  onShareAppMessage() {
    const title = (this.data.leadMagnet && this.data.leadMagnet.title)
      || (this.data.courseProduct && this.data.courseProduct.name)
      || `${this.data.studioName} · 诊断与服务`;
    const query = this.data.linkCode
      ? `code=${encodeURIComponent(this.data.linkCode)}&tenantId=${encodeURIComponent(this.data.tenantId)}`
      : `id=${encodeURIComponent((this.data.leadMagnet && this.data.leadMagnet.id) || '')}&tenantId=${encodeURIComponent(this.data.tenantId)}`;
    return {
      title,
      path: `/pages/lead/lead?${query}`
    };
  }
});
