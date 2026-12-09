// pages/services/services.js
const consultStore = require('../../utils/consultStore');

function stripHtmlText(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function mapProductForLearnView(p) {
  const priceNum = Math.max(0, Number(p.price) || 0);
  const name = String(p.name || '商业咨询产品').trim();
  const cat = String(p.category || p.tier || '课程').trim();
  const stages = Array.isArray(p.stages) ? p.stages : [];
  const isHttpUrl = u => typeof u === 'string' && /^https?:\/\//i.test(u.trim());
  const coverUrl = String(p.coverUrl || '').trim();
  const coverFileId = String(p.coverFileId || '').trim();
  const coverSrc = isHttpUrl(coverUrl) ? coverUrl : (coverFileId || coverUrl || '');
  const coverFallbackSrc = isHttpUrl(coverUrl) ? coverFileId : '';
  const postPayQrUrl = String(p.postPayQrUrl || '').trim();
  const postPayQrFileId = String(p.postPayQrFileId || '').trim();
  const postPayQrSrc = isHttpUrl(postPayQrUrl) ? postPayQrUrl : (postPayQrFileId || postPayQrUrl || '');
  return {
    id: p.id,
    name,
    category: cat,
    thumbChar: cat.slice(0, 2) || name.slice(0, 2),
    coverSrc,
    coverFallbackSrc,
    price: priceNum,
    isFree: priceNum <= 0,
    priceLabel: priceNum > 0 ? `￥${priceNum.toLocaleString()}` : '免费',
    summary: p.summary || p.target || '体系化陪跑与交付产品',
    catalogPublic: p.catalogPublic !== false,
    showDetailInIntro: !!p.showDetailInIntro,
    detailPlainText: stripHtmlText(p.detailContent),
    postPayQrSrc,
    postPayGuideText: p.postPayGuideText || '',
    unlockMode: p.unlockMode || 'free',
    stages,
    stageCount: stages.length
  };
}

Page({
  data: {
    brand: {},
    siteConfig: {},
    learnConfig: {
      tabTitle: '学习',
      study: { moduleTitle: '我的学习', recommendTitle: '为你推荐', hallBtnText: '进入产品大厅' },
      circle: { moduleTitle: '我的圈子', recommendTitle: '为你推荐', centerBtnText: '前往圈子中心' }
    },
    themeClass: 'theme-gold_luxury',
    auth: { role: 'guest' },
    learnSubTab: 'study', // 'study' | 'circle'
    priceFilter: 'all', // 'all' | 'free' | 'paid'
    studioProducts: [],
    filteredRecProducts: [],
    ownedProjects: [],
    studioCircles: [],
    joinedCircles: [],
    activeProduct: null,
    activeProductCircle: null,
    hallVisible: false,
    circleCenterVisible: false,
    activeCircle: null,
    showBookingForm: false,
    currentPlan: 0,
    typeIndex: 0,
    payMode: 'deposit',
    typeOptions: [],
    formData: {
      name: '',
      phone: '',
      industry: '',
      ticketBefore: '',
      revenueBefore: '',
      problem: ''
    },
    servicesList: [],
    steps: consultStore.DELIVERY_STEPS
  },

  onLoad() {
    this.syncBrandServices();
  },

  onShow() {
    this.syncBrandServices();
    const app = typeof getApp === 'function' ? getApp() : null;
    if (app && typeof app.syncCloudAndRefreshTopPage === 'function') {
      app.syncCloudAndRefreshTopPage(false);
    }
  },

  refreshFromCloud() {
    this.syncBrandServices();
  },

  onPullDownRefresh() {
    consultStore.syncFromCloud().finally(() => {
      this.syncBrandServices();
      if (typeof wx.stopPullDownRefresh === 'function') {
        wx.stopPullDownRefresh();
      }
    });
  },

  syncBrandServices() {
    const brand = consultStore.getBrandConfig();
    const siteConfig = consultStore.getSiteConfig();
    const learnConfig = (siteConfig && siteConfig.learnConfig) || this.data.learnConfig;
    const themeClass = `theme-${(siteConfig && siteConfig.activeTheme) || 'gold_luxury'}`;
    const auth = consultStore.getAuthSession();
    const servicesList = brand.services || consultStore.SERVICES_CATALOG;

    if (brand.isPlatformDefault) {
      if (brand.navTitle) {
        wx.setNavigationBarTitle({ title: `${brand.navTitle} · 服务` });
      }
    } else {
      wx.setNavigationBarTitle({ title: learnConfig.tabTitle || '学习' });
    }
    consultStore.applySiteThemeChrome(siteConfig, true);

    const cloudProducts = consultStore.getStudioProducts();
    const studioProducts = cloudProducts.length > 0
      ? cloudProducts.map(mapProductForLearnView)
      : servicesList.map(s => mapProductForLearnView({
          id: s.id,
          name: s.name,
          price: s.price,
          category: '全案陪跑',
          summary: s.target,
          stages: []
        }));

    const ownedProjects = (auth && auth.role !== 'guest') ? consultStore.getVisibleProjects() : [];
    const joinedIds = consultStore.getJoinedCircleIds();
    const rawCircles = consultStore.getStudioCircles();
    const studioCircles = rawCircles.map((c, idx) => ({
      ...c,
      thumbChar: String(c.name || '圈').slice(0, 1) || '圈',
      isTop: idx === 0,
      joined: auth.role === 'admin' || joinedIds.includes(c.id),
      posts: Array.isArray(c.posts) ? c.posts : []
    }));
    const joinedCircles = studioCircles.filter(c => c.joined);

    this.setData({
      brand,
      siteConfig,
      learnConfig,
      themeClass,
      auth,
      servicesList,
      typeOptions: servicesList.map(s => s.name),
      studioProducts,
      ownedProjects,
      studioCircles,
      joinedCircles
    }, () => {
      this.filterRecProducts();
    });
  },

  filterRecProducts() {
    const { studioProducts, priceFilter } = this.data;
    const list = studioProducts.filter(p => {
      if (priceFilter === 'free') return p.isFree;
      if (priceFilter === 'paid') return !p.isFree;
      return true;
    });
    this.setData({ filteredRecProducts: list });
  },

  onProductCoverError(e) {
    const id = e && e.currentTarget && e.currentTarget.dataset ? e.currentTarget.dataset.id : '';
    if (!id) return;
    const list = this.data.studioProducts || [];
    const target = list.find(p => p.id === id);
    if (!target) return;
    const nextCover = (target.coverFallbackSrc && target.coverSrc !== target.coverFallbackSrc)
      ? target.coverFallbackSrc
      : '';
    const updatedList = list.map(p => (
      p.id === id ? { ...p, coverSrc: nextCover, coverFallbackSrc: '' } : p
    ));
    const patch = { studioProducts: updatedList };
    if (this.data.activeProduct && this.data.activeProduct.id === id) {
      patch.activeProduct = { ...this.data.activeProduct, coverSrc: nextCover, coverFallbackSrc: '' };
    }
    this.setData(patch, () => {
      this.filterRecProducts();
    });
  },

  onShareAppMessage() {
    const brand = consultStore.getBrandConfig();
    const siteConfig = consultStore.getSiteConfig();
    const titleSuffix = brand.isPlatformDefault
      ? '核心服务矩阵'
      : ((siteConfig && siteConfig.learnConfig && siteConfig.learnConfig.tabTitle) || '学习');
    return {
      title: `${brand.navTitle} · ${titleSuffix}`,
      path: consultStore.getPortalPath()
    };
  },

  switchLearnTab(e) {
    const tab = e.currentTarget.dataset.tab === 'circle' ? 'circle' : 'study';
    this.setData({ learnSubTab: tab });
  },

  switchPriceFilter(e) {
    const filter = e.currentTarget.dataset.filter || 'all';
    this.setData({ priceFilter: filter }, () => {
      this.filterRecProducts();
    });
  },

  openProductDetail(e) {
    const id = e.currentTarget.dataset.id;
    const prod = (this.data.studioProducts || []).find(p => p.id === id);
    if (!prod) return;
    const linked = (this.data.studioCircles || []).find(c => c.productId === prod.id) || null;
    this.setData({
      activeProduct: prod,
      activeProductCircle: linked
    });
  },

  closeProductDetail() {
    this.setData({ activeProduct: null, activeProductCircle: null });
  },

  jumpToCircleFromProduct() {
    const linked = this.data.activeProductCircle;
    this.setData({
      activeProduct: null,
      activeProductCircle: null,
      hallVisible: false,
      learnSubTab: 'circle'
    });
    if (linked) {
      this.setData({ activeCircle: linked });
    }
  },

  openProductHall() {
    this.setData({ hallVisible: true });
  },

  closeProductHall() {
    this.setData({ hallVisible: false });
  },

  openCircleCenter() {
    this.setData({ circleCenterVisible: true });
  },

  closeCircleCenter() {
    this.setData({ circleCenterVisible: false });
  },

  openCircleDetail(e) {
    const id = e.currentTarget.dataset.id;
    const cir = (this.data.studioCircles || []).find(c => c.id === id);
    if (cir) {
      this.setData({ activeCircle: cir });
    }
  },

  closeCircleDetail() {
    this.setData({ activeCircle: null });
  },

  joinCircleAction(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    consultStore.joinStudioCircle(id);
    this.syncBrandServices();
    const updated = (this.data.studioCircles || []).find(c => c.id === id);
    if (updated && this.data.activeCircle && this.data.activeCircle.id === id) {
      this.setData({ activeCircle: updated });
    }
    wx.showToast({ title: '已加入圈子', icon: 'success' });
  },

  openOwnedProject(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: `/pages/project/project?id=${id}` });
  },

  toggleBookingForm() {
    const next = !this.data.showBookingForm;
    this.setData({ showBookingForm: next }, () => {
      if (next) {
        wx.pageScrollTo({ selector: '#appointment-form', duration: 250 });
      }
    });
  },

  bookFromProduct() {
    const prod = this.data.activeProduct;
    this.setData({
      activeProduct: null,
      activeProductCircle: null,
      hallVisible: false,
      showBookingForm: true
    }, () => {
      if (prod && this.data.typeOptions.includes(prod.name)) {
        const idx = this.data.typeOptions.indexOf(prod.name);
        this.setData({ typeIndex: idx, currentPlan: idx });
      }
      wx.pageScrollTo({ selector: '#appointment-form', duration: 300 });
    });
  },

  preventBubble() {},

  selectPlan(e) {
    const idx = e.currentTarget.dataset.index;
    this.setData({ currentPlan: idx, typeIndex: idx });
  },

  selectPayMode(e) {
    const mode = e.currentTarget.dataset.mode;
    this.setData({ payMode: mode });
  },

  appointSpecificPlan(e) {
    const planName = e.currentTarget.dataset.name;
    const mode = e.currentTarget.dataset.mode || 'deposit';
    const idx = this.data.typeOptions.indexOf(planName);
    if (idx !== -1) {
      this.setData({ typeIndex: idx, currentPlan: idx, payMode: mode });
    }
    wx.pageScrollTo({
      selector: '#appointment-form',
      duration: 300
    });
  },

  bindTypeChange(e) {
    const idx = Number(e.detail.value);
    this.setData({ typeIndex: idx, currentPlan: idx });
  },

  bindName(e) { this.setData({ 'formData.name': e.detail.value }); },
  bindPhone(e) { this.setData({ 'formData.phone': e.detail.value }); },
  bindIndustry(e) { this.setData({ 'formData.industry': e.detail.value }); },
  bindTicketBefore(e) { this.setData({ 'formData.ticketBefore': e.detail.value }); },
  bindRevenueBefore(e) { this.setData({ 'formData.revenueBefore': e.detail.value }); },
  bindProblem(e) { this.setData({ 'formData.problem': e.detail.value }); },

  submitForm() {
    if (!consultStore.getCurrentTenantId()) {
      wx.showModal({
        title: '请先选择咨询工作室',
        content: '当前处于平台总入口，请先在「首页」或「我的」选择您要预约的导师工作室，或从导师分享链接进入后再下单。',
        confirmText: '去选择',
        confirmColor: '#8D6238',
        success: (res) => {
          if (res.confirm) wx.switchTab({ url: '/pages/index/index' });
        }
      });
      return;
    }
    const { name, phone, industry, ticketBefore, revenueBefore, problem } = this.data.formData;
    const { typeIndex, typeOptions, servicesList, payMode } = this.data;

    if (!name.trim()) {
      wx.showToast({ title: '请填写您的称呼', icon: 'none' });
      return;
    }
    if (!phone.trim()) {
      wx.showToast({ title: '请填写联系电话或微信', icon: 'none' });
      return;
    }
    if (!industry.trim()) {
      wx.showToast({ title: '请填写所在行业', icon: 'none' });
      return;
    }

    const currentService = servicesList[typeIndex];

    // 如果是支付定金或全款模式，唤起模拟微信支付收银台确认
    if (payMode === 'deposit' || payMode === 'full') {
      const amountText = payMode === 'full' ? `¥${currentService.price.toLocaleString()}` : currentService.depositText;
      wx.showModal({
        title: '微信支付 · 咨询立项确认',
        content: `服务方案：${currentService.name}\n立项支付金额：${amountText}\n\n支付后将立即为您开通「专属咨询交付空间」，记录每次咨询过程与交付结果。`,
        confirmText: '确认支付',
        cancelText: '暂不支付',
        confirmColor: '#8D6238',
        success: (res) => {
          if (res.confirm) {
            wx.showLoading({ title: '正在立项建档...' });
            consultStore.createOrderAsync({
              name,
              phone,
              industry,
              ticketBefore,
              revenueBefore,
              problem,
              type: typeOptions[typeIndex],
              isPaid: true,
              payType: payMode
            }).then(ret => {
              wx.hideLoading();
              if (!ret || !ret.ok || !ret.project) {
                wx.showToast({ title: (ret && ret.msg) || '立项失败', icon: 'none' });
                return;
              }
              this.afterOrderCreated(ret.project, true);
            });
          }
        }
      });
    } else {
      // 免付定金初审模式
      wx.showLoading({ title: '提交申请中...' });
      consultStore.createOrderAsync({
        name,
        phone,
        industry,
        ticketBefore,
        revenueBefore,
        problem,
        type: typeOptions[typeIndex],
        isPaid: false,
        payType: 'audit'
      }).then(ret => {
        wx.hideLoading();
        if (!ret || !ret.ok || !ret.project) {
          wx.showToast({ title: (ret && ret.msg) || '提交失败', icon: 'none' });
          return;
        }
        this.afterOrderCreated(ret.project, false);
      });
    }
  },

  afterOrderCreated(newOrder, isPaid) {
    this.setData({
      formData: { name: '', phone: '', industry: '', ticketBefore: '', revenueBefore: '', problem: '' }
    });

    wx.showModal({
      title: isPaid ? '立项成功 · 交付空间已开启' : '预约申请已建档',
      content: isPaid
        ? `项目编号：${newOrder.id}\n登录账号：${newOrder.phone}\n初始密码：${newOrder.assignedPassword}（可在「我的-修改我的登录密码」修改）\n\n已为您生成 5 步交付空间与首次 1V1 问诊准备清单，是否立即前往查看？`
        : `项目编号：${newOrder.id}\n登录账号：${newOrder.phone}\n初始密码：${newOrder.assignedPassword}（可在「我的-修改我的登录密码」修改）\n\n您可以前往专属咨询空间查看初审进度或随时在线支付立项。`,
      confirmText: '进入交付空间',
      cancelText: '留在本页',
      confirmColor: '#8D6238',
      success: (res) => {
        if (res.confirm) {
          wx.navigateTo({
            url: `/pages/project/project?id=${newOrder.id}`
          });
        }
      }
    });
  },

  makePhoneCall() {
    const phone = (this.data.brand && this.data.brand.phone) ? this.data.brand.phone.replace(/-/g, '') : '4008809966';
    wx.makePhoneCall({
      phoneNumber: phone,
      fail: () => {
        wx.showToast({ title: '暂未唤起拨号', icon: 'none' });
      }
    });
  },

  copyWechat() {
    const wechat = (this.data.brand && this.data.brand.wechat) || 'yanjie_consulting';
    wx.setClipboardData({
      data: wechat,
      success: () => {
        wx.showToast({ title: '顾问微信号已复制', icon: 'success' });
      }
    });
  }
});
