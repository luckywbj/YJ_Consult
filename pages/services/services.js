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

function formatBytesLabel(bytes) {
  const b = Number(bytes) || 0;
  if (b <= 0) return '';
  if (b < 1024) return `${b}B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)}KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)}MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)}GB`;
}

function formatMediaSeconds(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function normalizeAttachmentItem(att) {
  const rawName = String((att && (att.fileName || att.title)) || '课件文档').trim();
  const m = (rawName + ' ' + String((att && att.fileUrl) || '')).toLowerCase().match(/\.([a-z0-9]+)(?:\?|#|$|\s)/);
  const ext = (att && att.fileExt ? String(att.fileExt) : (m ? m[1] : '')).toUpperCase() || 'FILE';
  const isVideo = ['MP4', 'MOV', 'M4V', 'WEBM', 'VIDEO'].includes(ext);
  const isAudio = ['MP3', 'M4A', 'WAV', 'AAC', 'AUDIO'].includes(ext);
  const isImage = ['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'IMG'].includes(ext);
  let extLabel = ext;
  let mediaType = 'doc';
  let actionLabel = '在线打开 ›';
  if (ext === 'XLSX' || ext === 'XLS') extLabel = 'EXCEL';
  else if (ext === 'DOCX' || ext === 'DOC') extLabel = 'WORD';
  else if (ext === 'PPTX' || ext === 'PPT') extLabel = 'PPT';
  else if (isVideo) {
    extLabel = '视频';
    mediaType = 'video';
    actionLabel = '播放视频 ›';
  } else if (isAudio) {
    extLabel = '音频';
    mediaType = 'audio';
    actionLabel = '收听音频 ›';
  } else if (isImage) {
    extLabel = '图片';
    mediaType = 'image';
    actionLabel = '查看图片 ›';
  }
  return {
    id: (att && att.id) || ('ATT-' + rawName),
    fileName: rawName,
    extLabel,
    mediaType,
    actionLabel,
    sizeLabel: formatBytesLabel(att && att.fileSize),
    fileId: String((att && att.fileId) || '').trim(),
    fileUrl: String((att && att.fileUrl) || '').trim(),
    summary: String((att && att.summary) || '').trim()
  };
}

function mapProductForLearnView(p, hasCourseAccess = false) {
  const priceNum = Math.max(0, Number(p.price) || 0);
  const name = String(p.name || '商业咨询产品').trim();
  const cat = String(p.category || p.tier || '课程').trim();
  const allowTrial = !!p.allowTrial;
  const trialStageId = String(p.trialStageId || '').trim();
  const trialCount = Math.max(1, Number(p.trialCount) || 1);
  const rawStages = Array.isArray(p.stages) ? p.stages : [];
  let globalNodeIdx = 0;
  const stages = rawStages.map(st => {
    const rawNodes = Array.isArray(st && st.nodes) ? st.nodes : [];
    let stageNodeIdx = 0;
    const nodes = rawNodes.map(nd => {
      const inTrialWindow = allowTrial && (
        trialStageId
          ? (st.id === trialStageId && stageNodeIdx < trialCount)
          : (globalNodeIdx < trialCount)
      );
      stageNodeIdx += 1;
      globalNodeIdx += 1;
      const canStudy = !!(hasCourseAccess || priceNum <= 0 || inTrialWindow);
      const isTrialBadge = !!(!hasCourseAccess && priceNum > 0 && inTrialWindow);
      const rawAtts = Array.isArray(nd && nd.attachments) ? nd.attachments : [];
      const attachments = rawAtts.map(normalizeAttachmentItem);
      return {
        ...nd,
        type: (nd && nd.type) || '图文SOP',
        duration: (nd && nd.duration) || '15分钟',
        content: String((nd && nd.content) || ''),
        homeworkPrompt: String((nd && nd.homeworkPrompt) || ''),
        attachmentHint: String((nd && nd.attachmentHint) || ''),
        attachments,
        attachmentCount: attachments.length,
        canStudy,
        isTrialBadge
      };
    });
    return {
      ...st,
      nodes
    };
  });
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
    allowTrial,
    trialStageId,
    trialCount,
    hasCourseAccess: !!hasCourseAccess,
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
    hasCustomSkin: false,
    skinStyle: '',
    auth: { role: 'guest' },
    learnSubTab: 'study', // 'study' | 'circle'
    priceFilter: 'all', // 'all' | 'free' | 'paid'
    studioProducts: [],
    filteredRecProducts: [],
    ownedProjects: [],
    studioCircles: [],
    studioLibraryDocs: [],
    joinedCircles: [],
    activeProduct: null,
    activeProductCircle: null,
    activeNode: null,
    activeMedia: null,
    nodeHomeworks: [],
    homeworkInput: '',
    homeworkSubmitting: false,
    hallVisible: false,
    circleCenterVisible: false,
    activeCircle: null,
    circlePostInput: '',
    circlePostSubmitting: false,
    selectedProductForOrder: null,
    postPayModal: {
      visible: false,
      orderId: '',
      productName: '',
      phone: '',
      password: '',
      qrSrc: '',
      guideText: '',
      isPaid: false
    },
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

  onUnload() {
    this.destroyAudioPlayer();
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
    const skinStyle = typeof consultStore.buildSkinCssVars === 'function' ? consultStore.buildSkinCssVars(siteConfig) : '';
    const hasCustomSkin = !!skinStyle;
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

    const ownedProjects = (auth && auth.role !== 'guest') ? consultStore.getVisibleProjects() : [];
    const isStaffViewer = !!(auth && (auth.role === 'admin' || auth.role === 'platform'));
    const hasAccessToProd = p => isStaffViewer || ownedProjects.some(proj => proj && (proj.productId === p.id || proj.type === p.name));
    const cloudProducts = consultStore.getStudioProducts();
    const studioProducts = cloudProducts.length > 0
      ? cloudProducts.map(p => mapProductForLearnView(p, hasAccessToProd(p)))
      : servicesList.map(s => mapProductForLearnView({
          id: s.id,
          name: s.name,
          price: s.price,
          category: '全案陪跑',
          summary: s.target,
          stages: []
        }, isStaffViewer));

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
    const rawLibDocs = typeof consultStore.getStudioLibraryDocs === 'function' ? consultStore.getStudioLibraryDocs() : [];
    const studioLibraryDocs = rawLibDocs.map(d => ({
      ...normalizeAttachmentItem(d),
      id: d.id,
      title: d.title || d.fileName || '未命名资料',
      category: d.category || '课件资料'
    }));

    this.setData({
      brand,
      siteConfig,
      learnConfig,
      themeClass,
      hasCustomSkin,
      skinStyle,
      auth,
      servicesList,
      typeOptions: servicesList.map(s => s.name),
      studioProducts,
      ownedProjects,
      studioCircles,
      studioLibraryDocs,
      joinedCircles
    }, () => {
      this.filterRecProducts();
      if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
        const pendingProdId = wx.getStorageSync('pending_open_product_id');
        if (pendingProdId) {
          wx.removeStorageSync('pending_open_product_id');
          const targetProd = studioProducts.find(p => p.id === pendingProdId);
          if (targetProd) {
            const linked = studioCircles.find(c => c.productId === targetProd.id) || null;
            this.setData({ activeProduct: targetProd, activeProductCircle: linked });
          }
        }
      }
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
    this.setData({ activeProduct: null, activeProductCircle: null, activeNode: null, homeworkInput: '' });
  },

  openCourseNode(e) {
    const prod = this.data.activeProduct;
    if (!prod) return;
    const ds = (e && e.currentTarget && e.currentTarget.dataset) || {};
    const stageIdx = Number(ds.sidx);
    const nodeIdx = Number(ds.nidx);
    const st = (prod.stages || [])[stageIdx];
    const nd = st && Array.isArray(st.nodes) ? st.nodes[nodeIdx] : null;
    if (!nd) return;
    if (!nd.canStudy) {
      wx.showModal({
        title: '报名解锁完整课程',
        content: `「${nd.title}」为正式学员专属内容，提交报名并与导师确认后即可解锁全部交付节点。`,
        confirmText: '立即报名',
        cancelText: '再逛逛',
        confirmColor: '#8D6238',
        success: res => {
          if (res.confirm) this.bookFromProduct();
        }
      });
      return;
    }
    this.setData({
      activeNode: {
        ...nd,
        productId: prod.id,
        productName: prod.name,
        stageTitle: st.title || `阶段 ${stageIdx + 1}`
      },
      nodeHomeworks: [],
      homeworkInput: ''
    });
    if (typeof consultStore.fetchMyNodeHomeworksAsync === 'function') {
      consultStore.fetchMyNodeHomeworksAsync({
        tenantId: consultStore.getCurrentTenantId(),
        productId: prod.id,
        nodeId: nd.id
      }).then(res => {
        if (res && res.ok && Array.isArray(res.homeworks) && this.data.activeNode && this.data.activeNode.id === nd.id) {
          this.setData({ nodeHomeworks: res.homeworks });
        }
      });
    }
  },

  closeCourseNode() {
    this.setData({ activeNode: null, nodeHomeworks: [], homeworkInput: '' });
  },

  openDocumentAttachment(item) {
    if (!item) return;
    const rawName = String(item.fileName || item.fileUrl || '').toLowerCase();
    const extMatch = rawName.match(/\.([a-z0-9]+)(?:\?|#|$)/);
    const ext = extMatch ? extMatch[1] : String(item.fileExt || '').toLowerCase();
    const isVideo = ['mp4', 'mov', 'm4v', 'webm'].includes(ext) || item.mediaType === 'video';
    const isAudio = ['mp3', 'm4a', 'wav', 'aac'].includes(ext) || item.mediaType === 'audio';
    const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext) || item.mediaType === 'image';
    const supportedDocTypes = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'pdf'];

    if (isVideo || isAudio) {
      const mediaType = isVideo ? 'video' : 'audio';
      const title = item.title || item.fileName || (isVideo ? '视频课程' : '音频课程');
      const launch = streamUrl => {
        if (!streamUrl) {
          wx.showToast({ title: '音视频地址不可用，请联系导师重新上传', icon: 'none' });
          return;
        }
        this.openMediaPlayer({
          type: mediaType,
          title,
          fileName: item.fileName || title,
          src: streamUrl,
          summary: item.summary || ''
        });
      };
      if (item.fileUrl && /^https?:\/\//i.test(item.fileUrl)) {
        launch(item.fileUrl);
        return;
      }
      if (item.fileId && item.fileId.startsWith('cloud://') && wx.cloud && typeof wx.cloud.getTempFileURL === 'function') {
        wx.showLoading({ title: '加载音视频流...' });
        wx.cloud.getTempFileURL({
          fileList: [item.fileId],
          success: res => {
            wx.hideLoading();
            const first = res && Array.isArray(res.fileList) ? res.fileList[0] : null;
            launch(first && first.tempFileURL);
          },
          fail: () => {
            wx.hideLoading();
            wx.showToast({ title: '获取音视频播放地址失败', icon: 'none' });
          }
        });
        return;
      }
      launch('');
      return;
    }

    const openLocalFile = localPath => {
      if (isImage) {
        wx.previewImage({ current: localPath, urls: [localPath] });
        return;
      }
      const openOpts = {
        filePath: localPath,
        showMenu: true,
        fail: () => {
          wx.showModal({
            title: item.title || item.fileName || '文档查看',
            content: `当前格式暂不支持小程序内直接打开，请联系顾问获取。\n\n${item.summary || ''}`,
            showCancel: false,
            confirmColor: '#8D6238'
          });
        }
      };
      if (supportedDocTypes.includes(ext)) openOpts.fileType = ext;
      if (typeof wx.openDocument === 'function') wx.openDocument(openOpts);
    };

    if (item.fileId && item.fileId.startsWith('cloud://')) {
      if (!wx.cloud || typeof wx.cloud.downloadFile !== 'function') {
        wx.showToast({ title: '当前环境不支持云文件下载', icon: 'none' });
        return;
      }
      wx.showLoading({ title: '正在加载文档...' });
      wx.cloud.downloadFile({
        fileID: item.fileId,
        success: res => {
          wx.hideLoading();
          if (res && res.tempFilePath) openLocalFile(res.tempFilePath);
          else wx.showToast({ title: '下载文档失败', icon: 'none' });
        },
        fail: () => {
          wx.hideLoading();
          wx.showToast({ title: '云存储文档加载失败', icon: 'none' });
        }
      });
      return;
    }

    if (item.fileUrl && /^https?:\/\//i.test(item.fileUrl)) {
      wx.showLoading({ title: '正在打开文档...' });
      wx.downloadFile({
        url: item.fileUrl,
        success: res => {
          wx.hideLoading();
          if (res && res.statusCode === 200 && res.tempFilePath) openLocalFile(res.tempFilePath);
          else wx.showToast({ title: '加载在线文档失败', icon: 'none' });
        },
        fail: () => {
          wx.hideLoading();
          wx.showToast({ title: '网络下载文档失败', icon: 'none' });
        }
      });
      return;
    }

    wx.showModal({
      title: item.title || item.fileName || '课件资料说明',
      content: `${item.summary || '该资料当前仅展示目录提示，导师上传真实文件后即可在此直接在线打开阅读。'}`,
      showCancel: false,
      confirmColor: '#8D6238'
    });
  },

  openNodeAttachment(e) {
    const idx = Number(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.idx);
    const list = (this.data.activeNode && this.data.activeNode.attachments) || [];
    if (list[idx]) this.openDocumentAttachment(list[idx]);
  },

  openLibraryDoc(e) {
    const id = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id;
    const hit = (this.data.studioLibraryDocs || []).find(d => d.id === id);
    if (hit) this.openDocumentAttachment(hit);
  },

  destroyAudioPlayer() {
    if (this._audioCtx) {
      try { this._audioCtx.stop(); } catch (e) {}
      try { this._audioCtx.destroy(); } catch (e) {}
      this._audioCtx = null;
    }
  },

  openMediaPlayer(media) {
    if (!media || !media.src) return;
    this.destroyAudioPlayer();
    const nextMedia = {
      type: media.type === 'video' ? 'video' : 'audio',
      title: media.title || '音视频播放',
      fileName: media.fileName || '',
      src: media.src,
      summary: media.summary || '',
      playing: true,
      currentTimeLabel: '00:00',
      durationLabel: '00:00',
      progressPct: 0
    };
    this.setData({ activeMedia: nextMedia });

    if (nextMedia.type === 'audio' && typeof wx.createInnerAudioContext === 'function') {
      const audio = wx.createInnerAudioContext();
      this._audioCtx = audio;
      audio.src = nextMedia.src;
      if (typeof audio.onPlay === 'function') {
        audio.onPlay(() => {
          if (this.data.activeMedia) this.setData({ 'activeMedia.playing': true });
        });
      }
      if (typeof audio.onPause === 'function') {
        audio.onPause(() => {
          if (this.data.activeMedia) this.setData({ 'activeMedia.playing': false });
        });
      }
      if (typeof audio.onEnded === 'function') {
        audio.onEnded(() => {
          if (this.data.activeMedia) {
            this.setData({
              'activeMedia.playing': false,
              'activeMedia.progressPct': 100
            });
          }
        });
      }
      if (typeof audio.onTimeUpdate === 'function') {
        audio.onTimeUpdate(() => {
          if (!this.data.activeMedia) return;
          const dur = Number(audio.duration) || 0;
          const cur = Number(audio.currentTime) || 0;
          const pct = dur > 0 ? Math.min(100, Math.round((cur / dur) * 100)) : 0;
          this.setData({
            'activeMedia.currentTimeLabel': formatMediaSeconds(cur),
            'activeMedia.durationLabel': formatMediaSeconds(dur),
            'activeMedia.progressPct': pct
          });
        });
      }
      if (typeof audio.onError === 'function') {
        audio.onError(() => {
          wx.showToast({ title: '音频加载失败，请检查文件格式或网络', icon: 'none' });
          if (this.data.activeMedia) this.setData({ 'activeMedia.playing': false });
        });
      }
      if (typeof audio.play === 'function') audio.play();
    }
  },

  toggleAudioPlay() {
    const m = this.data.activeMedia;
    if (!m || m.type !== 'audio' || !this._audioCtx) return;
    if (m.playing) {
      if (typeof this._audioCtx.pause === 'function') this._audioCtx.pause();
      this.setData({ 'activeMedia.playing': false });
    } else {
      if (typeof this._audioCtx.play === 'function') this._audioCtx.play();
      this.setData({ 'activeMedia.playing': true });
    }
  },

  closeMediaPlayer() {
    this.destroyAudioPlayer();
    this.setData({ activeMedia: null });
  },

  onHomeworkInput(e) {
    this.setData({ homeworkInput: e.detail.value });
  },

  submitNodeHomework() {
    const node = this.data.activeNode;
    const content = String(this.data.homeworkInput || '').trim();
    if (!node) return;
    if (!content) {
      wx.showToast({ title: '请先填写作业/打卡心得', icon: 'none' });
      return;
    }
    if (this.data.homeworkSubmitting) return;
    const auth = consultStore.getAuthSession();
    const profile = typeof consultStore.getVisitorProfile === 'function' ? consultStore.getVisitorProfile() : {};
    this.setData({ homeworkSubmitting: true });
    consultStore.submitNodeHomeworkAsync({
      tenantId: consultStore.getCurrentTenantId(),
      productId: node.productId,
      stageTitle: node.stageTitle,
      nodeId: node.id,
      nodeTitle: node.title,
      content,
      authorName: auth.clientName || auth.staffName || profile.name || '',
      authorPhone: auth.clientPhone || profile.phone || ''
    }).then(res => {
      this.setData({ homeworkSubmitting: false });
      if (res && res.ok) {
        const nextList = res.homework ? [res.homework].concat(this.data.nodeHomeworks || []) : (this.data.nodeHomeworks || []);
        this.setData({ homeworkInput: '', nodeHomeworks: nextList });
        wx.showToast({ title: '作业打卡已提交给导师', icon: 'success' });
      } else {
        wx.showToast({ title: (res && res.msg) || '提交失败，请稍后重试', icon: 'none' });
      }
    }).catch(() => {
      this.setData({ homeworkSubmitting: false });
      wx.showToast({ title: '网络异常，请稍后重试', icon: 'none' });
    });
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
    this.setData({ activeCircle: null, circlePostInput: '' });
  },

  joinCircleAction(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    const tid = consultStore.getCurrentTenantId();
    const doJoin = typeof consultStore.joinStudioCircleAsync === 'function'
      ? consultStore.joinStudioCircleAsync(id, tid)
      : Promise.resolve({ ok: true, local: consultStore.joinStudioCircle(id, tid) });
    Promise.resolve(doJoin).finally(() => {
      this.syncBrandServices();
      const updated = (this.data.studioCircles || []).find(c => c.id === id);
      if (updated && this.data.activeCircle && this.data.activeCircle.id === id) {
        this.setData({ activeCircle: updated });
      }
      wx.showToast({ title: '已加入圈子', icon: 'success' });
    });
  },

  onCirclePostInput(e) {
    this.setData({ circlePostInput: e.detail.value });
  },

  submitCirclePost() {
    const cir = this.data.activeCircle;
    const content = String(this.data.circlePostInput || '').trim();
    if (!cir) return;
    if (!content) {
      wx.showToast({ title: '请输入分享或打卡内容', icon: 'none' });
      return;
    }
    if (this.data.circlePostSubmitting) return;
    const auth = consultStore.getAuthSession();
    const profile = typeof consultStore.getVisitorProfile === 'function' ? consultStore.getVisitorProfile() : {};
    const author = auth.clientName || auth.staffName || profile.name || '学员';
    this.setData({ circlePostSubmitting: true });
    consultStore.postStudioCircleAsync(cir.id, content, author, consultStore.getCurrentTenantId())
      .then(res => {
        this.setData({ circlePostSubmitting: false });
        if (res && res.ok) {
          this.setData({ circlePostInput: '' });
          this.syncBrandServices();
          const refreshed = (this.data.studioCircles || []).find(c => c.id === cir.id);
          if (refreshed) {
            this.setData({ activeCircle: refreshed });
          }
          wx.showToast({ title: '动态已发布', icon: 'success' });
        } else {
          wx.showToast({ title: (res && res.msg) || '发布失败', icon: 'none' });
        }
      })
      .catch(() => {
        this.setData({ circlePostSubmitting: false });
        wx.showToast({ title: '发布失败，请稍后重试', icon: 'none' });
      });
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
      selectedProductForOrder: prod || null,
      activeProduct: null,
      activeProductCircle: null,
      activeNode: null,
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

    const currentService = servicesList[typeIndex] || { name: '咨询服务', price: 0, depositText: '¥0' };
    const chosenProd = this.data.selectedProductForOrder;
    const orderTypeName = (chosenProd && chosenProd.name) || typeOptions[typeIndex] || currentService.name;

    // 定金或全款模式：合规建档后引导对接导师扫码/转账核验（非直接调用微信商户直连）
    if (payMode === 'deposit' || payMode === 'full') {
      const amountText = (chosenProd && chosenProd.price !== undefined)
        ? chosenProd.priceLabel
        : (payMode === 'full' ? `¥${currentService.price.toLocaleString()}` : currentService.depositText);
      wx.showModal({
        title: '咨询立项与收款确认',
        content: `服务方案：${orderTypeName}\n立项参考金额：${amountText}\n\n提交后将立即为您建立「专属咨询交付档案」，随后展示导师联系/收款二维码以便核验开通。`,
        confirmText: '提交立项申请',
        cancelText: '暂不提交',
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
              type: orderTypeName,
              productId: (chosenProd && chosenProd.id) || '',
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
        type: orderTypeName,
        productId: (chosenProd && chosenProd.id) || '',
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
    const selectedProd = this.data.selectedProductForOrder;
    this.setData({
      formData: { name: '', phone: '', industry: '', ticketBefore: '', revenueBefore: '', problem: '' },
      selectedProductForOrder: null
    });

    if (selectedProd && selectedProd.postPayQrSrc) {
      this.setData({
        postPayModal: {
          visible: true,
          orderId: newOrder.id,
          productName: selectedProd.name || newOrder.type || '咨询服务',
          phone: newOrder.phone || '',
          password: newOrder.assignedPassword || '',
          qrSrc: selectedProd.postPayQrSrc,
          guideText: selectedProd.postPayGuideText || '长按识别二维码联系专属顾问核验并解锁交付内容',
          isPaid: !!isPaid
        }
      });
      return;
    }

    wx.showModal({
      title: isPaid ? '立项成功 · 交付空间已开启' : '预约申请已建档',
      content: isPaid
        ? `项目编号：${newOrder.id}\n登录账号：${newOrder.phone}\n初始密码：${newOrder.assignedPassword}（可在「我的-修改我的登录密码」修改）\n\n已为您生成 5 步交付空间与首次 1V1 问诊准备清单，是否立即前往查看？`
        : `项目编号：${newOrder.id}\n登录账号：${newOrder.phone}\n初始密码：${newOrder.assignedPassword}（可在「我的-修改我的登录密码」修改）\n\n您可以前往专属咨询空间查看初审进度或联系导师确认开通。`,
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

  closePostPayModal() {
    this.setData({ 'postPayModal.visible': false });
  },

  previewPostPayQr() {
    const src = this.data.postPayModal && this.data.postPayModal.qrSrc;
    if (!src) return;
    wx.previewImage({ current: src, urls: [src] });
  },

  copyPostPayCredentials() {
    const m = this.data.postPayModal || {};
    wx.setClipboardData({
      data: `项目编号：${m.orderId || ''}\n登录账号：${m.phone || ''}\n初始密码：${m.password || ''}`,
      success: () => {
        wx.showToast({ title: '账号密码已复制', icon: 'success' });
      }
    });
  },

  enterProjectFromPostPay() {
    const id = this.data.postPayModal && this.data.postPayModal.orderId;
    this.setData({ 'postPayModal.visible': false });
    if (id) {
      wx.navigateTo({ url: `/pages/project/project?id=${id}` });
    }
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
