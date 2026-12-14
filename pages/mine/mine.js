// pages/mine/mine.js
const consultStore = require('../../utils/consultStore');

Page({
  data: {
    brand: {},
    siteConfig: {},
    mineConfig: {},
    themeClass: 'theme-gold_luxury',
    hasCustomSkin: false,
    skinStyle: '',
    auth: { role: 'guest' },
    showTestTools: false,
    visitorProfile: { name: '', phone: '', wechat: '' },
    appointments: [],
    myContracts: [],
    demoClients: [],
    tenantsList: [],
    trialDays: consultStore.TRIAL_DAYS,
    loginModal: {
      visible: false,
      mode: 'client', // 'client' | 'admin'
      phone: '',
      code: '',
      mentorPhone: '',
      adminPass: ''
    },
    changePassModal: {
      visible: false,
      oldPass: '',
      newPass: '',
      confirmPass: ''
    },
    faqList: [
      {
        q: '我的商业咨询记录和交付方案会被其他人看到吗？',
        a: '绝对不会！系统实行「工作室隔离 + 一客一档」双重加密隔离。未登录访客无法查看任何项目；您使用下单手机号登录后，仅能查阅您本人名下的咨询过程与交付方案，其他客户与其他工作室均无法访问。',
        open: true
      },
      {
        q: '导师入驻需要自己注册微信小程序和买服务器吗？',
        a: '完全不需要！导师只需在小程序内开通一个工作室账号（10秒即开），即可拥有独立品牌门户、套餐定价、案例库与交付后台，并支持生成专属分享链接发送给自己的客户。',
        open: false
      },
      {
        q: '下单立项后如何查看每次咨询过程与交付结果？',
        a: '您在线下单后系统会自动绑定您的手机号并开通「专属咨询交付空间」，点击上方订单即可查看 5 步里程碑进度、每次咨询的痛点诊断与破局方案、课后行动打卡清单以及阶段交付文档。',
        open: false
      }
    ]
  },

  onShow() {
    this.refreshState();
    const pendingLoginMode = wx.getStorageSync('pending_login_modal');
    if (pendingLoginMode) {
      wx.removeStorageSync('pending_login_modal');
      this.openLoginModal({ currentTarget: { dataset: { mode: pendingLoginMode } } });
    }
    const app = typeof getApp === 'function' ? getApp() : null;
    if (app && typeof app.syncCloudAndRefreshTopPage === 'function') {
      app.syncCloudAndRefreshTopPage(false);
    }
  },

  refreshFromCloud() {
    this.refreshState();
  },

  onPullDownRefresh() {
    consultStore.syncFromCloud().finally(() => {
      this.refreshState();
      if (typeof wx.stopPullDownRefresh === 'function') {
        wx.stopPullDownRefresh();
      }
    });
  },

  refreshState() {
    const brand = consultStore.getBrandConfig();
    const siteConfig = consultStore.getSiteConfig();
    const mineConfig = (siteConfig && siteConfig.mineConfig) || {};
    const auth = consultStore.getAuthSession();
    const settings = typeof consultStore.getPlatformSettings === 'function'
      ? consultStore.getPlatformSettings()
      : { showTestTools: false };
    const visitorProfile = typeof consultStore.getVisitorProfile === 'function'
      ? consultStore.getVisitorProfile()
      : { name: '', phone: '', wechat: '' };
    const visibleList = consultStore.getVisibleProjects();
    const demoClients = consultStore.getDemoClientHints();
    const tenantsList = consultStore.getTenants();
    const navTitle = (!brand.isPlatformDefault && siteConfig && siteConfig.navTitle)
      ? siteConfig.navTitle
      : (brand && brand.navTitle);
    if (navTitle) {
      wx.setNavigationBarTitle({ title: `${navTitle} · 我的` });
    }
    consultStore.applySiteThemeChrome(siteConfig, true);

    const prevOpenMap = {};
    (this.data.faqList || []).forEach(it => {
      if (it && it.q) prevOpenMap[it.q] = !!it.open;
    });
    const sourceFaq = Array.isArray(mineConfig.faqList) && mineConfig.faqList.length
      ? mineConfig.faqList
      : this.data.faqList;
    const mergedFaq = sourceFaq.map(it => ({
      q: it.q,
      a: it.a,
      open: Object.prototype.hasOwnProperty.call(prevOpenMap, it.q) ? prevOpenMap[it.q] : !!it.open
    }));

    const skinStyle = typeof consultStore.buildSkinCssVars === 'function' ? consultStore.buildSkinCssVars(siteConfig) : '';
    const hasCustomSkin = !!skinStyle;
    this.setData({
      brand,
      siteConfig,
      mineConfig,
      themeClass: `theme-${(siteConfig && siteConfig.activeTheme) || 'gold_luxury'}`,
      hasCustomSkin,
      skinStyle,
      auth,
      showTestTools: !!settings.showTestTools,
      visitorProfile,
      appointments: visibleList,
      demoClients,
      tenantsList,
      faqList: mergedFaq
    });
    this.loadMyContracts(auth);
  },

  loadMyContracts(auth) {
    if (!auth || auth.role === 'guest' || !wx.cloud) {
      this.setData({ myContracts: [] });
      return;
    }
    wx.cloud.callFunction({
      name: 'consultApi',
      data: {
        action: 'mpListMyContracts',
        tenantId: auth.tenantId || '',
        phone: auth.clientPhone || ''
      }
    }).then(resp => {
      const res = (resp && resp.result) || {};
      if (res.ok && Array.isArray(res.contracts)) {
        this.setData({ myContracts: res.contracts });
      }
    }).catch(() => {});
  },

  openNativeContract(e) {
    const id = String((e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id) || '').trim();
    if (!id) return;
    wx.navigateTo({
      url: `/pages/contract/sign?id=${encodeURIComponent(id)}`
    });
  },

  openTencentEsign(e) {
    const appId = String((e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.appid) || 'wxa023b292fd19d41d');
    const path = String((e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.path) || '');
    if (!path) {
      wx.showToast({ title: '暂未获取到签署路径，请联系导师刷新', icon: 'none' });
      return;
    }
    wx.navigateToMiniProgram({
      appId,
      path,
      envVersion: 'release',
      fail: (err) => {
        if (err && err.errMsg && err.errMsg.includes('cancel')) return;
        wx.showToast({ title: '跳转腾讯电子签失败，请稍后重试', icon: 'none' });
      }
    });
  },

  goToHome() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  exitStudioToPlatform() {
    consultStore.logoutAsync({ exitStudio: true }).then(() => {
      this.refreshState();
      wx.showToast({ title: '已回到平台通用入口', icon: 'none' });
    });
  },

  resetVisitorIdentity() {
    wx.showModal({
      title: '清除访客授权记忆',
      content: '清除后下次打开任意电子宣传单将重新弹出首次授权确认窗，方便使用同一个微信号自测或重新更换手机号。',
      confirmText: '确认清除',
      confirmColor: '#8D6238',
      success: res => {
        if (!res.confirm) return;
        const doReset = typeof consultStore.resetMyVisitorIdentityAsync === 'function'
          ? consultStore.resetMyVisitorIdentityAsync({ alsoLogout: false })
          : Promise.resolve({ ok: true });
        Promise.resolve(doReset).finally(() => {
          this.refreshState();
          wx.showToast({ title: '已清除访客授权记忆，重新打开宣传单即可体验首次弹窗', icon: 'none' });
        });
      }
    });
  },

  onShareAppMessage() {
    const brand = consultStore.getBrandConfig();
    const siteConfig = consultStore.getSiteConfig();
    const title = (!brand.isPlatformDefault && siteConfig && siteConfig.shareCoverTitle)
      ? siteConfig.shareCoverTitle
      : `${brand.navTitle} · ${brand.philosophy}`;
    return {
      title,
      path: consultStore.getPortalPath()
    };
  },

  openLoginModal(e) {
    const mode = (e && e.currentTarget && e.currentTarget.dataset.mode) || 'client';
    this.setData({
      loginModal: {
        visible: true,
        mode,
        phone: '',
        code: '',
        mentorPhone: '',
        adminPass: ''
      }
    });
  },

  closeLoginModal() {
    this.setData({ 'loginModal.visible': false });
  },

  preventBubble() {},

  switchLoginMode(e) {
    const mode = e.currentTarget.dataset.mode;
    this.setData({
      'loginModal.mode': mode
    });
  },

  onLoginPhoneInput(e) {
    this.setData({ 'loginModal.phone': e.detail.value });
  },

  onLoginCodeInput(e) {
    this.setData({ 'loginModal.code': e.detail.value });
  },

  onMentorPhoneInput(e) {
    this.setData({ 'loginModal.mentorPhone': e.detail.value });
  },

  onAdminPassInput(e) {
    this.setData({ 'loginModal.adminPass': e.detail.value });
  },

  quickFillClient(e) {
    const phone = e.currentTarget.dataset.phone;
    const currentPass = consultStore.getClientPassword(phone);
    this.setData({
      'loginModal.phone': phone,
      'loginModal.code': currentPass
    });
  },

  openChangePassModal() {
    if (this.data.auth.role !== 'client') return;
    this.setData({
      changePassModal: {
        visible: true,
        oldPass: '',
        newPass: '',
        confirmPass: ''
      }
    });
  },

  closeChangePassModal() {
    this.setData({ 'changePassModal.visible': false });
  },

  onOldPassInput(e) { this.setData({ 'changePassModal.oldPass': e.detail.value }); },
  onNewPassInput(e) { this.setData({ 'changePassModal.newPass': e.detail.value }); },
  onConfirmPassInput(e) { this.setData({ 'changePassModal.confirmPass': e.detail.value }); },

  submitChangePassword() {
    const { oldPass, newPass, confirmPass } = this.data.changePassModal;
    if (!oldPass.trim() || !newPass.trim()) {
      wx.showToast({ title: '请填写原密码与新密码', icon: 'none' });
      return;
    }
    if (newPass.trim() !== confirmPass.trim()) {
      wx.showToast({ title: '两次输入的新密码不一致', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '正在修改...' });
    consultStore
      .changeClientPasswordAsync(this.data.auth.clientPhone, oldPass.trim(), newPass.trim())
      .then(res => {
        wx.hideLoading();
        if (!res.ok) {
          wx.showToast({ title: res.msg, icon: 'none' });
          return;
        }
        this.setData({ 'changePassModal.visible': false });
        wx.showToast({ title: '登录密码修改成功', icon: 'success' });
      });
  },

  quickFillMentor(e) {
    const phone = e.currentTarget.dataset.phone;
    this.setData({
      'loginModal.mentorPhone': phone,
      'loginModal.adminPass': '8888'
    });
  },

  submitClientLogin() {
    const { phone, code } = this.data.loginModal;
    wx.showLoading({ title: '验证身份中...' });
    consultStore.loginAsClientAsync(phone, code).then(res => {
      wx.hideLoading();
      if (!res.ok) {
        wx.showToast({ title: res.msg, icon: 'none', duration: 2500 });
        return;
      }
      this.setData({ 'loginModal.visible': false });
      this.refreshState();
      wx.showToast({
        title: res.autoRoutedStudio ? `已自动进入「${res.autoRoutedStudio}」空间` : `欢迎您，${res.session.clientName}`,
        icon: 'success'
      });
    });
  },

  submitAdminLogin() {
    const { mentorPhone, adminPass } = this.data.loginModal;
    wx.showLoading({ title: '验证工作室中...' });
    consultStore.loginAsMentorAsync(mentorPhone, adminPass).then(res => {
      wx.hideLoading();
      if (!res.ok) {
        wx.showToast({ title: res.msg, icon: 'none', duration: 2500 });
        return;
      }
      this.setData({ 'loginModal.visible': false });
      this.refreshState();
      wx.showToast({
        title: `已进入「${(res.tenant && res.tenant.studioName) || '工作室'}」`,
        icon: 'success'
      });
    });
  },

  handleLogout() {
    wx.showModal({
      title: '退出当前身份',
      content: '退出后将回到未登录访客视角，所有私密咨询项目将被隐藏保护。确定退出吗？',
      confirmColor: '#8D6238',
      success: (res) => {
        if (res.confirm) {
          consultStore.logoutAsync().then(() => {
            this.refreshState();
            wx.showToast({ title: '已退出登录', icon: 'none' });
          });
        }
      }
    });
  },

  goToServices() {
    wx.switchTab({ url: '/pages/services/services' });
  },

  goToRegister() {
    this.setData({ 'loginModal.visible': false });
    wx.navigateTo({ url: '/pages/register/register' });
  },

  goToPlatform() {
    wx.navigateTo({ url: '/pages/platform/platform' });
  },

  openBrochure() {
    wx.navigateTo({ url: '/pages/brochure/brochure' });
  },

  openProjectSpace(e) {
    const { id, tab } = e.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/project/project?id=${id}&tab=${tab || 0}`
    });
  },

  openAdminWorkspace() {
    wx.navigateTo({
      url: '/pages/admin/admin?tab=0'
    });
  },

  openBrandConfig() {
    wx.navigateTo({
      url: '/pages/admin/admin?tab=4'
    });
  },

  resetDemo() {
    wx.showModal({
      title: '重置当前工作室数据',
      content: '仅恢复当前工作室的初始演示项目与品牌配置，不影响其他导师工作室。确定吗？',
      confirmColor: '#8D6238',
      success: (res) => {
        if (res.confirm) {
          consultStore.resetDemoData();
          this.refreshState();
          wx.showToast({ title: '已恢复演示数据', icon: 'success' });
        }
      }
    });
  },

  toggleFaq(e) {
    const idx = e.currentTarget.dataset.index;
    const list = this.data.faqList;
    list[idx].open = !list[idx].open;
    this.setData({ faqList: list });
  },

  copyWechat() {
    const wechat = (this.data.brand && this.data.brand.wechat) || 'yanjie_consulting';
    wx.setClipboardData({
      data: wechat,
      success: () => {
        wx.showToast({ title: '顾问微信号已复制', icon: 'success' });
      }
    });
  },

  callHotline() {
    const phone = (this.data.brand && this.data.brand.phone) ? this.data.brand.phone.replace(/-/g, '') : '4008809966';
    wx.makePhoneCall({
      phoneNumber: phone,
      fail: () => {
        wx.showToast({ title: '暂未唤起拨号', icon: 'none' });
      }
    });
  }
});
