// pages/cases/cases.js
const consultStore = require('../../utils/consultStore');

function mapCaseForStudioView(c, fromCloud = false) {
  const nickname = String(c.nickname || c.clientName || '签约客户').trim();
  const content = String(c.content || c.summary || c.detailSolution || '').trim();
  const tags = Array.isArray(c.tags) && c.tags.length
    ? c.tags
    : (c.category ? [c.category] : []);
  return {
    id: c.id,
    fromCloud,
    nickname,
    avatarChar: nickname.slice(0, 1) || '客',
    industry: c.industry || c.category || '商业实战学员',
    productId: c.productId || '',
    productName: c.productName || '',
    title: c.title || `${nickname} · 实战成果`,
    content,
    shortContent: content.length > 76 ? `${content.slice(0, 76)}...` : content,
    metricHighlight: c.metricHighlight || c.badge || c.afterVal || '',
    tags,
    tagsText: tags.slice(0, 3).map(t => `#${t}`).join(' '),
    featuredOnSite: fromCloud ? c.featuredOnSite !== false : true,
    likes: Math.max(0, Number(c.likes) || 0),
    createTime: c.createTime || '',
    updateTime: c.updateTime || '',
    rawBrandCase: fromCloud ? null : c
  };
}

Page({
  data: {
    brand: {},
    siteConfig: {},
    casesConfig: {
      tabTitle: '案例',
      featuredClientTitle: '优秀学员',
      successCaseTitle: '成功案例',
      excellentCaseIds: []
    },
    themeClass: 'theme-gold_luxury',
    hasCustomSkin: false,
    skinStyle: '',
    categories: ['全部'],
    currentCategory: '全部',
    activeCase: null,
    casesList: [],
    filteredCases: [],
    // 工作室官网模式数据
    sortMode: 'recommend', // 'recommend' | 'latest'
    allStudioCases: [],
    excellentCases: [],
    successCases: [],
    activeStudioCase: null,
    activeExcellentClient: null,
    activeClientCases: [],
    // 案例搜索浮层
    searchVisible: false,
    searchType: 'content', // 'content' | 'nickname'
    searchKeyword: '',
    hotTags: [],
    productQuickNames: [],
    searchResults: [],
    // 客户发布案例弹窗
    submitModalVisible: false,
    submitForm: {
      nickname: '',
      industry: '',
      title: '',
      metricHighlight: '',
      content: ''
    }
  },

  onLoad() {
    this.syncBrandCases();
  },

  onShow() {
    this.syncBrandCases();
    const app = typeof getApp === 'function' ? getApp() : null;
    if (app && typeof app.syncCloudAndRefreshTopPage === 'function') {
      app.syncCloudAndRefreshTopPage(false);
    }
  },

  refreshFromCloud() {
    this.syncBrandCases();
  },

  onPullDownRefresh() {
    consultStore.syncFromCloud().finally(() => {
      this.syncBrandCases();
      if (typeof wx.stopPullDownRefresh === 'function') {
        wx.stopPullDownRefresh();
      }
    });
  },

  syncBrandCases() {
    const brand = consultStore.getBrandConfig();
    const siteConfig = consultStore.getSiteConfig();
    const casesConfig = (siteConfig && siteConfig.casesConfig) || this.data.casesConfig;
    const themeClass = `theme-${(siteConfig && siteConfig.activeTheme) || 'gold_luxury'}`;
    const skinStyle = typeof consultStore.buildSkinCssVars === 'function' ? consultStore.buildSkinCssVars(siteConfig) : '';
    const hasCustomSkin = !!skinStyle;

    const casesList = brand.cases || [];
    const uniqueCats = [];
    casesList.forEach(c => {
      if (c.category && !uniqueCats.includes(c.category)) {
        uniqueCats.push(c.category);
      }
    });
    const categories = ['全部', ...uniqueCats];
    const currentCategory = categories.includes(this.data.currentCategory) ? this.data.currentCategory : '全部';

    if (brand.isPlatformDefault) {
      if (brand.navTitle) {
        wx.setNavigationBarTitle({ title: `${brand.navTitle} · 案例` });
      }
    } else {
      wx.setNavigationBarTitle({ title: casesConfig.tabTitle || '案例' });
    }
    consultStore.applySiteThemeChrome(siteConfig, true);

    const cloudStudioCases = consultStore.getStudioCases();
    const allStudioCases = cloudStudioCases.length > 0
      ? cloudStudioCases.map(c => mapCaseForStudioView(c, true))
      : casesList.map(c => mapCaseForStudioView(c, false));

    const excIds = Array.isArray(casesConfig.excellentCaseIds) ? casesConfig.excellentCaseIds : [];
    const excellentCases = allStudioCases.filter(c => excIds.includes(c.id));
    const hotTags = consultStore.getStudioCaseTags();
    const productQuickNames = consultStore.getStudioProducts().map(p => p.name).filter(Boolean);

    this.setData({
      brand,
      siteConfig,
      casesConfig,
      themeClass,
      hasCustomSkin,
      skinStyle,
      casesList,
      categories,
      currentCategory,
      allStudioCases,
      excellentCases,
      hotTags,
      productQuickNames
    }, () => {
      this.filterCases();
      this.computeSuccessCases();
      if (this.data.searchVisible) {
        this.computeSearchResults();
      }
    });
  },

  computeSuccessCases() {
    const { allStudioCases, sortMode } = this.data;
    const base = allStudioCases.filter(c => c.featuredOnSite !== false);
    const sorted = base.slice().sort((a, b) => {
      if (sortMode === 'latest') {
        return String(b.updateTime || b.createTime || '').localeCompare(String(a.updateTime || a.createTime || ''));
      }
      return (Number(b.likes || 0) - Number(a.likes || 0))
        || String(b.updateTime || b.createTime || '').localeCompare(String(a.updateTime || a.createTime || ''));
    });
    this.setData({ successCases: sorted });
  },

  computeSearchResults() {
    const kw = (this.data.searchKeyword || '').trim().toLowerCase();
    if (!kw) {
      this.setData({ searchResults: [] });
      return;
    }
    const type = this.data.searchType;
    const hits = (this.data.allStudioCases || []).filter(c => {
      if (type === 'nickname') {
        return String(c.nickname || '').toLowerCase().includes(kw);
      }
      const hay = `${c.title} ${c.content} ${c.tagsText} ${c.productName} ${c.metricHighlight}`.toLowerCase();
      return hay.includes(kw);
    });
    this.setData({ searchResults: hits });
  },

  onShareAppMessage() {
    const brand = consultStore.getBrandConfig();
    const siteConfig = consultStore.getSiteConfig();
    const tabTitle = (siteConfig && siteConfig.casesConfig && siteConfig.casesConfig.tabTitle) || '案例';
    return {
      title: `${brand.navTitle} · ${tabTitle}`,
      path: consultStore.getPortalPath()
    };
  },

  switchCategory(e) {
    const cat = e.currentTarget.dataset.cat;
    this.setData({ currentCategory: cat }, () => {
      this.filterCases();
    });
  },

  filterCases() {
    const { currentCategory, casesList } = this.data;
    if (currentCategory === '全部') {
      this.setData({ filteredCases: casesList });
    } else {
      const filtered = casesList.filter(item => item.category === currentCategory);
      this.setData({ filteredCases: filtered });
    }
  },

  switchSort(e) {
    const sortMode = e.currentTarget.dataset.sort === 'latest' ? 'latest' : 'recommend';
    this.setData({ sortMode }, () => {
      this.computeSuccessCases();
    });
  },

  openSearch() {
    this.setData({ searchVisible: true }, () => {
      this.computeSearchResults();
    });
  },

  closeSearch() {
    this.setData({ searchVisible: false });
  },

  toggleSearchType() {
    const next = this.data.searchType === 'content' ? 'nickname' : 'content';
    this.setData({ searchType: next }, () => {
      this.computeSearchResults();
    });
  },

  onSearchInput(e) {
    this.setData({ searchKeyword: e.detail.value }, () => {
      this.computeSearchResults();
    });
  },

  tapQuickKeyword(e) {
    const kw = e.currentTarget.dataset.kw || '';
    this.setData({ searchType: 'content', searchKeyword: kw }, () => {
      this.computeSearchResults();
    });
  },

  openExcellentClient(e) {
    const id = e.currentTarget.dataset.id;
    const hit = (this.data.allStudioCases || []).find(c => c.id === id);
    if (!hit) return;
    const related = (this.data.allStudioCases || []).filter(c => c.nickname === hit.nickname || c.id === hit.id);
    this.setData({
      activeExcellentClient: hit,
      activeClientCases: related
    });
  },

  closeExcellentClient() {
    this.setData({ activeExcellentClient: null, activeClientCases: [] });
  },

  openStudioCaseDetail(e) {
    const id = e.currentTarget.dataset.id;
    const hit = (this.data.allStudioCases || []).find(c => c.id === id);
    if (!hit) return;
    if (hit.rawBrandCase) {
      this.setData({ activeCase: hit.rawBrandCase });
    } else {
      this.setData({ activeStudioCase: hit });
    }
  },

  closeStudioCaseDetail() {
    this.setData({ activeStudioCase: null });
  },

  viewDetail(e) {
    const id = e.currentTarget.dataset.id;
    const target = this.data.casesList.find(c => c.id === id);
    if (target) {
      this.setData({ activeCase: target });
    }
  },

  closeDetail() {
    this.setData({ activeCase: null });
  },

  preventBubble() {},

  appointForCase() {
    this.setData({ activeCase: null, activeStudioCase: null, activeExcellentClient: null });
    wx.switchTab({ url: '/pages/services/services' });
  },

  openSubmitCaseModal() {
    const auth = consultStore.getAuthSession();
    this.setData({
      submitModalVisible: true,
      submitForm: {
        nickname: (auth && auth.clientName) || '',
        industry: '',
        title: '',
        metricHighlight: '',
        content: ''
      }
    });
  },

  closeSubmitCaseModal() {
    this.setData({ submitModalVisible: false });
  },

  onSubmitNickname(e) { this.setData({ 'submitForm.nickname': e.detail.value }); },
  onSubmitIndustry(e) { this.setData({ 'submitForm.industry': e.detail.value }); },
  onSubmitTitle(e) { this.setData({ 'submitForm.title': e.detail.value }); },
  onSubmitMetric(e) { this.setData({ 'submitForm.metricHighlight': e.detail.value }); },
  onSubmitContent(e) { this.setData({ 'submitForm.content': e.detail.value }); },

  submitUserCase() {
    const { nickname, industry, title, metricHighlight, content } = this.data.submitForm;
    if (!nickname.trim()) { wx.showToast({ title: '请填写称呼/昵称', icon: 'none' }); return; }
    if (!title.trim()) { wx.showToast({ title: '请填写案例标题', icon: 'none' }); return; }
    if (!content.trim()) { wx.showToast({ title: '请填写实战成果与过程', icon: 'none' }); return; }

    wx.showLoading({ title: '提交审核中...' });
    consultStore.submitStudioCaseAsync({
      nickname,
      industry,
      title,
      metricHighlight,
      content
    }).then(res => {
      wx.hideLoading();
      if (!res || !res.ok) {
        wx.showToast({ title: (res && res.msg) || '提交失败', icon: 'none' });
        return;
      }
      this.setData({ submitModalVisible: false });
      wx.showModal({
        title: '提交成功',
        content: '您的实战案例已提交至工作室后台「待审核」，导师审核通过后将展示在案例主页。',
        showCancel: false,
        confirmText: '知道了'
      });
    });
  }
});
