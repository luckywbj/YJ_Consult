// pages/pclogin/pclogin.js
// 微信扫码授权登录 PC 导师工作台（自动匹配开通工作室时绑定的微信 openid）
Page({
  data: {
    ticket: '',
    status: 'loading', // 'loading' | 'ready' | 'success' | 'expired' | 'cancelled' | 'error'
    errorMsg: '',
    matchedTenants: [],
    selectedTenantId: '',
    showBindForm: false,
    bindPhone: '',
    bindPassword: '',
    submitting: false,
    confirmedStudioName: ''
  },

  onLoad(options) {
    let ticket = String((options && options.ticket) || '').trim();
    if (!ticket && options && options.scene) {
      const rawScene = decodeURIComponent(String(options.scene || '')).trim();
      ticket = rawScene.startsWith('ql_') ? rawScene.slice(3) : rawScene;
    }
    if (!ticket) {
      this.setData({ status: 'expired', errorMsg: '未检测到有效的登录二维码参数' });
      return;
    }
    this.setData({ ticket });
    this.inspectTicket(ticket);
  },

  async inspectTicket(ticket) {
    this.setData({ status: 'loading', errorMsg: '' });
    try {
      const resp = await wx.cloud.callFunction({
        name: 'consultApi',
        data: { action: 'mpQrLoginInspect', ticket }
      });
      const res = (resp && resp.result) || {};
      if (!res.ok) {
        this.setData({
          status: res.expired ? 'expired' : 'error',
          errorMsg: res.msg || '二维码已失效'
        });
        return;
      }
      const list = Array.isArray(res.matchedTenants) ? res.matchedTenants : [];
      this.setData({
        status: 'ready',
        matchedTenants: list,
        selectedTenantId: list.length > 0 ? list[0].tenantId : '',
        showBindForm: list.length === 0
      });
    } catch (err) {
      this.setData({
        status: 'error',
        errorMsg: (err && err.message) || '网络异常，请稍后重试'
      });
    }
  },

  selectTenant(e) {
    const id = e.currentTarget.dataset.id;
    if (id) this.setData({ selectedTenantId: id });
  },

  toggleBindForm() {
    this.setData({ showBindForm: !this.data.showBindForm });
  },

  onBindInput(e) {
    const field = e.currentTarget.dataset.field;
    if (field) this.setData({ [field]: e.detail.value });
  },

  async confirmMatchedLogin() {
    if (this.data.submitting) return;
    const tenantId = this.data.selectedTenantId;
    if (!tenantId) {
      wx.showToast({ title: '请先选择要登录的工作室', icon: 'none' });
      return;
    }
    this.setData({ submitting: true });
    try {
      const resp = await wx.cloud.callFunction({
        name: 'consultApi',
        data: {
          action: 'mpQrLoginConfirm',
          ticket: this.data.ticket,
          tenantId
        }
      });
      const res = (resp && resp.result) || {};
      if (!res.ok) {
        if (res.expired) {
          this.setData({ status: 'expired', errorMsg: res.msg || '二维码已过期' });
        } else {
          wx.showToast({ title: res.msg || '授权失败', icon: 'none', duration: 2500 });
        }
        return;
      }
      this.setData({
        status: 'success',
        confirmedStudioName: res.studioName || '导师工作室'
      });
    } catch (err) {
      wx.showToast({ title: (err && err.message) || '确认登录失败', icon: 'none' });
    } finally {
      this.setData({ submitting: false });
    }
  },

  async confirmBindLogin() {
    if (this.data.submitting) return;
    const phone = String(this.data.bindPhone || '').trim();
    const password = String(this.data.bindPassword || '').trim();
    if (!phone) {
      wx.showToast({ title: '请输入开通工作室时的手机号', icon: 'none' });
      return;
    }
    if (!password) {
      wx.showToast({ title: '请输入工作室登录密码', icon: 'none' });
      return;
    }
    this.setData({ submitting: true });
    try {
      const resp = await wx.cloud.callFunction({
        name: 'consultApi',
        data: {
          action: 'mpQrLoginConfirm',
          ticket: this.data.ticket,
          phone,
          password
        }
      });
      const res = (resp && resp.result) || {};
      if (!res.ok) {
        if (res.expired) {
          this.setData({ status: 'expired', errorMsg: res.msg || '二维码已过期' });
        } else {
          wx.showToast({ title: res.msg || '验证绑定失败', icon: 'none', duration: 2800 });
        }
        return;
      }
      this.setData({
        status: 'success',
        confirmedStudioName: res.studioName || '导师工作室'
      });
    } catch (err) {
      wx.showToast({ title: (err && err.message) || '绑定失败，请重试', icon: 'none' });
    } finally {
      this.setData({ submitting: false });
    }
  },

  async cancelLogin() {
    if (this.data.ticket) {
      await wx.cloud.callFunction({
        name: 'consultApi',
        data: { action: 'mpQrLoginCancel', ticket: this.data.ticket }
      }).catch(() => {});
    }
    this.setData({ status: 'cancelled' });
  },

  goHome() {
    wx.switchTab({ url: '/pages/index/index' });
  }
});
