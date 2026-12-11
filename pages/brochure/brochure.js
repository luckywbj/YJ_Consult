// pages/brochure/brochure.js
const consultStore = require('../../utils/consultStore');

Page({
  data: {
    auth: { role: 'guest' },
    brochure: null,
    isPreview: false,
    showTestTools: false,
    editModalVisible: false,
    wechatModalVisible: false,
    leadModalVisible: false,
    leadPendingAction: '',
    leadPhoneLoading: false,
    leadForm: {
      name: '',
      phone: '',
      wechat: ''
    },
    editForm: {
      title: '',
      greeting: '',
      brandName: '',
      tagline: '',
      phone: '',
      wechat: '',
      aboutContent: ''
    }
  },

  onLoad(options) {
    const rawScene = (options && options.scene) ? decodeURIComponent(options.scene) : '';
    const incomingTid = (options && options.tenantId) || (rawScene && rawScene !== 'platform' ? rawScene : '');
    const isPreview = !!(options && (options.preview === '1' || options.preview === 'true'));
    if (incomingTid && !isPreview) {
      consultStore.setCurrentTenant(incomingTid);
    }
    this.previewMode = isPreview;
    this.targetTenantId = incomingTid || consultStore.getCurrentTenantId();
    const visitSource = rawScene
      ? '太阳码扫码'
      : ((options && (options.from || options.share === '1')) ? '转发链接打开' : '直接打开');
    this.visitSource = visitSource;
    if (typeof wx.showShareMenu === 'function') {
      wx.showShareMenu({
        withShareTicket: true,
        menus: ['shareAppMessage', 'shareTimeline']
      });
    }
    const updated = consultStore.getBrochureConfig(this.targetTenantId);
    updated.views = (Number(updated.views) || 0) + 1;
    this.syncState(updated);

    this._leadDismissed = false;
    this._cloudTrackRes = null;

    const trackPromise = typeof consultStore.trackBrochureToCloud === 'function'
      ? consultStore.trackBrochureToCloud('view', this.targetTenantId, {
        source: visitSource,
        detail: `通过${visitSource}浏览电子宣传单`,
        skipLocalProfile: true
      })
      : Promise.resolve(null);

    let settled = false;
    const handleTrackDone = res => {
      if (settled) return;
      settled = true;
      this._cloudTrackRes = res || null;
      this.maybeShowLeadPrompt();
    };
    const fallbackTimer = setTimeout(() => handleTrackDone(null), 1500);
    Promise.resolve(trackPromise)
      .then(res => {
        clearTimeout(fallbackTimer);
        setTimeout(() => handleTrackDone(res), 250);
      })
      .catch(() => {
        clearTimeout(fallbackTimer);
        handleTrackDone(null);
      });
  },

  onShow() {
    if (!this.previewMode) {
      this.targetTenantId = consultStore.getCurrentTenantId() || this.targetTenantId;
    }
    this.syncState(consultStore.getBrochureConfig(this.targetTenantId));
    if (this._cloudTrackRes && !this.data.leadModalVisible && !this._leadDismissed) {
      this.maybeShowLeadPrompt();
    }
  },

  maybeShowLeadPrompt() {
    if (this._leadDismissed || this.data.leadModalVisible) return;
    const settings = typeof consultStore.getPlatformSettings === 'function'
      ? consultStore.getPlatformSettings()
      : { reviewSilentMode: false };
    if (settings.reviewSilentMode) {
      return; // 提审静默模式下，首次进页不主动弹窗索要手机号
    }
    if (this._cloudTrackRes && this._cloudTrackRes.ok && this._cloudTrackRes.hasIdentity) {
      return;
    }
    if (!this.hasVisitorContact()) {
      this.openLeadPrompt('first_visit');
    }
  },

  syncState(brochure) {
    const auth = consultStore.getAuthSession();
    const settings = typeof consultStore.getPlatformSettings === 'function'
      ? consultStore.getPlatformSettings()
      : { showTestTools: false };
    if (brochure && brochure.brandName) {
      wx.setNavigationBarTitle({ title: `${brochure.brandName} · 简介名片` });
    }
    this.setData({
      auth,
      brochure,
      isPreview: !!this.previewMode,
      showTestTools: !!settings.showTestTools
    });
  },

  hasVisitorContact() {
    const auth = consultStore.getAuthSession();
    const profile = typeof consultStore.getVisitorProfile === 'function'
      ? consultStore.getVisitorProfile()
      : { name: '', phone: '', wechat: '' };
    const isOwnStudioAdmin = auth.role === 'admin' && auth.tenantId && auth.tenantId === this.targetTenantId;
    return !!(auth.clientPhone || profile.phone || profile.wechat || isOwnStudioAdmin || auth.role === 'platform');
  },

  openLeadPrompt(action) {
    const auth = consultStore.getAuthSession();
    const profile = typeof consultStore.getVisitorProfile === 'function'
      ? consultStore.getVisitorProfile()
      : { name: '', phone: '', wechat: '' };
    this.setData({
      leadModalVisible: true,
      leadPendingAction: action || 'first_visit',
      leadForm: {
        name: profile.name || auth.clientName || '',
        phone: profile.phone || auth.clientPhone || '',
        wechat: profile.wechat || ''
      }
    });
  },

  closeLeadModal() {
    this._leadDismissed = true;
    this.setData({ leadModalVisible: false, leadPendingAction: '' });
  },

  onLeadNameInput(e) { this.setData({ 'leadForm.name': e.detail.value }); },
  onLeadPhoneInput(e) { this.setData({ 'leadForm.phone': e.detail.value }); },
  onLeadWechatInput(e) { this.setData({ 'leadForm.wechat': e.detail.value }); },

  onGetWxPhoneNumber(e) {
    const detail = (e && e.detail) || {};
    if (!detail.code) {
      if (detail.errMsg && detail.errMsg.indexOf('deny') === -1) {
        wx.showToast({ title: '请手动输入手机号', icon: 'none' });
      }
      return;
    }
    if (typeof consultStore.fetchPhoneByCode !== 'function') return;
    const { name, wechat } = this.data.leadForm || {};
    const pendingAction = this.data.leadPendingAction;
    this.setData({ leadPhoneLoading: true });
    consultStore.fetchPhoneByCode(detail.code, this.targetTenantId, {
      viewerName: String(name || '').trim(),
      viewerWechat: String(wechat || '').trim()
    })
      .then(res => {
        this.setData({ leadPhoneLoading: false });
        if (res && res.ok && res.phone) {
          this._cloudTrackRes = { ok: true, hasIdentity: true };
          this._leadDismissed = true;
          this.setData({
            'leadForm.phone': res.phone,
            leadModalVisible: false,
            leadPendingAction: ''
          });
          wx.showToast({ title: '已确认，后续访问免重复授权', icon: 'success' });
          if (pendingAction === 'phone' || pendingAction === 'wechat') {
            this.executePendingContactAction(pendingAction);
          }
        } else {
          wx.showToast({ title: (res && res.msg) || '请手动输入手机号', icon: 'none' });
        }
      })
      .catch(() => {
        this.setData({ leadPhoneLoading: false });
        wx.showToast({ title: '获取失败，请手动输入', icon: 'none' });
      });
  },

  executePendingContactAction(action) {
    if (action === 'phone') {
      if (typeof consultStore.recordBrochurePhone === 'function') {
        consultStore.recordBrochurePhone(this.targetTenantId, { detail: '点击一键拨号联系导师' });
      }
      const phone = (this.data.brochure && this.data.brochure.phone) || '400-880-6699';
      wx.makePhoneCall({
        phoneNumber: phone,
        fail: () => {
          wx.showToast({ title: '暂未唤起拨号', icon: 'none' });
        }
      });
      return;
    }
    if (action === 'wechat') {
      if (typeof consultStore.recordBrochureWechat === 'function') {
        consultStore.recordBrochureWechat(this.targetTenantId, { detail: '打开导师微信联系卡' });
      }
      this.setData({ wechatModalVisible: true });
    }
  },

  submitLeadAndContinue() {
    const { name, phone, wechat } = this.data.leadForm || {};
    const cleanPhone = String(phone || '').trim();
    const cleanWechat = String(wechat || '').trim();
    if (!cleanPhone && !cleanWechat) {
      wx.showToast({ title: '请至少填写手机号或微信号', icon: 'none' });
      return;
    }
    if (cleanPhone && !/^1\d{10}$/.test(cleanPhone)) {
      wx.showToast({ title: '请填写正确的11位手机号', icon: 'none' });
      return;
    }
    const action = this.data.leadPendingAction;
    if (typeof consultStore.recordBrochureLead === 'function') {
      const leadDetail = action === 'first_visit'
        ? '首次打开宣传单留资'
        : (action === 'phone' ? '拨号前留下联系方式' : '加微信前留下联系方式');
      consultStore.recordBrochureLead(
        this.targetTenantId,
        { name, phone: cleanPhone, wechat: cleanWechat },
        leadDetail
      );
    }
    this._cloudTrackRes = { ok: true, hasIdentity: true };
    this._leadDismissed = true;
    this.setData({ leadModalVisible: false, leadPendingAction: '' });
    if (action === 'phone' || action === 'wechat') {
      this.executePendingContactAction(action);
    } else {
      wx.showToast({ title: '已记住您，下次访问免再确认', icon: 'success' });
    }
  },

  skipLeadAndContinue() {
    const action = this.data.leadPendingAction;
    this._leadDismissed = true;
    this.setData({ leadModalVisible: false, leadPendingAction: '' });
    if (action === 'phone' || action === 'wechat') {
      this.executePendingContactAction(action);
    }
  },

  callCardPhone() {
    this.executePendingContactAction('phone');
  },

  openWechatModal() {
    this.executePendingContactAction('wechat');
  },

  closeWechatModal() {
    this.setData({ wechatModalVisible: false });
  },

  preventBubble() {},

  copyWechatId() {
    if (typeof consultStore.recordBrochureWechat === 'function') {
      consultStore.recordBrochureWechat(this.targetTenantId, { detail: '一键复制了导师微信号' });
    }
    const wechat = (this.data.brochure && this.data.brochure.wechat) || 'guoshi_space';
    wx.setClipboardData({
      data: wechat,
      success: () => {
        wx.showToast({ title: '微信号已复制，可去微信添加', icon: 'success' });
      }
    });
  },

  previewBrochureImage(e) {
    const url = e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.url;
    if (!url) return;
    if (typeof consultStore.recordBrochureImage === 'function') {
      consultStore.recordBrochureImage(this.targetTenantId, '放大查看电子宣传单配图');
    }
    const br = this.data.brochure || {};
    const urls = [
      br.coverImage,
      ...(Array.isArray(br.sections) ? br.sections.map(s => s && s.image) : [])
    ].filter(Boolean);
    wx.previewImage({
      current: url,
      urls: urls.length ? urls : [url]
    });
  },

  simulateFirstVisitTest() {
    wx.showModal({
      title: '模拟新访客体验',
      content: '将清除当前微信号的云端/本地访客记录并切回未登录访客态，立即触发「首次打开宣传单」授权弹窗（仅影响您本人微信，方便单微信号自测）。',
      confirmText: '立即模拟',
      confirmColor: '#8D6238',
      success: res => {
        if (!res.confirm) return;
        const doReset = typeof consultStore.resetMyVisitorIdentityAsync === 'function'
          ? consultStore.resetMyVisitorIdentityAsync({ alsoLogout: true })
          : Promise.resolve({ ok: true });
        Promise.resolve(doReset).finally(() => {
          this._leadDismissed = false;
          this._cloudTrackRes = { ok: true, hasIdentity: false };
          this.setData({ auth: consultStore.getAuthSession() });
          this.openLeadPrompt('first_visit');
        });
      }
    });
  },

  openEditModal() {
    const { brochure } = this.data;
    if (!brochure) return;
    const firstSec = (brochure.sections && brochure.sections[0]) || {};
    this.setData({
      editModalVisible: true,
      editForm: {
        title: brochure.title || '',
        greeting: brochure.greeting || '',
        brandName: brochure.brandName || '',
        tagline: brochure.tagline || '',
        phone: brochure.phone || '',
        wechat: brochure.wechat || '',
        aboutContent: firstSec.content || ''
      }
    });
  },

  closeEditModal() {
    this.setData({ editModalVisible: false });
  },

  onEditTitle(e) { this.setData({ 'editForm.title': e.detail.value }); },
  onEditGreeting(e) { this.setData({ 'editForm.greeting': e.detail.value }); },
  onEditBrandName(e) { this.setData({ 'editForm.brandName': e.detail.value }); },
  onEditTagline(e) { this.setData({ 'editForm.tagline': e.detail.value }); },
  onEditPhone(e) { this.setData({ 'editForm.phone': e.detail.value }); },
  onEditWechat(e) { this.setData({ 'editForm.wechat': e.detail.value }); },
  onEditAbout(e) { this.setData({ 'editForm.aboutContent': e.detail.value }); },

  saveBrochureEdit() {
    const { title, greeting, brandName, tagline, phone, wechat, aboutContent } = this.data.editForm;
    if (!title.trim() || !brandName.trim()) {
      wx.showToast({ title: '标题和名片名称不能为空', icon: 'none' });
      return;
    }

    const { brochure } = this.data;
    const nextSections = (brochure.sections || []).map((s, i) => {
      if (i !== 0) return s;
      return {
        ...s,
        content: aboutContent.trim() || s.content
      };
    });

    const updated = consultStore.saveBrochureConfig({
      title: title.trim(),
      greeting: greeting.trim() || brochure.greeting,
      brandName: brandName.trim(),
      tagline: tagline.trim() || brochure.tagline,
      phone: phone.trim() || brochure.phone,
      wechat: wechat.trim() || brochure.wechat,
      sections: nextSections
    }, this.targetTenantId);

    this.setData({ editModalVisible: false });
    this.syncState(updated);
    wx.showToast({ title: '工作室宣传单已更新', icon: 'success' });
  },

  goToRegister() {
    wx.navigateTo({ url: '/pages/register/register' });
  },

  enterThisStudio() {
    if (!this.targetTenantId) return;
    consultStore.setCurrentTenant(this.targetTenantId);
    const name = (this.data.brochure && this.data.brochure.brandName) || '导师工作室';
    wx.showToast({ title: `已进入「${name}」专属工作室`, icon: 'none' });
    setTimeout(() => {
      wx.switchTab({ url: '/pages/index/index' });
    }, 300);
  },

  goToServices() {
    wx.switchTab({ url: '/pages/services/services' });
  },

  goToCases() {
    wx.switchTab({ url: '/pages/cases/cases' });
  },

  onShareAppMessage() {
    const updated = consultStore.recordBrochureShare(this.targetTenantId);
    this.syncState(updated);
    const tid = this.targetTenantId || '';
    const path = tid
      ? `/pages/brochure/brochure?tenantId=${encodeURIComponent(tid)}&share=1`
      : '/pages/brochure/brochure?share=1';
    return {
      title: updated.title,
      path,
      imageUrl: updated.coverImage || updated.avatar || '/images/guoshi-space-transparent-144x144.png'
    };
  },

  onShareTimeline() {
    const updated = consultStore.recordBrochureShare(this.targetTenantId);
    this.syncState(updated);
    const tid = this.targetTenantId || '';
    return {
      title: updated.title,
      query: tid ? `tenantId=${encodeURIComponent(tid)}&share=1` : 'share=1',
      imageUrl: updated.coverImage || updated.avatar || '/images/guoshi-space-transparent-144x144.png'
    };
  }
});
