// pages/project/project.js
const consultStore = require('../../utils/consultStore');

Page({
  data: {
    brand: {},
    auth: { role: 'guest' },
    allProjects: [],
    projectTitles: [],
    currentProjIndex: 0,
    project: null,
    activeTab: 0,
    steps: consultStore.DELIVERY_STEPS,
    reviewDraft: '',
    ratingLabels: ['非常不满意', '有待改善', '一般', '比较满意', '非常满意·超出预期'],
    quickFeedbackTags: [
      '诊断一针见血',
      '定价策略可落地',
      '团队当场对齐目标',
      '工具模板很实用',
      '希望增加实操演练'
    ],
    feedbackModal: {
      visible: false,
      sessionId: '',
      actionId: '',
      taskTitle: '',
      text: ''
    },
    sessionFeedbackModal: {
      visible: false,
      sessionId: '',
      sessionNo: 1,
      sessionTitle: '',
      rating: 5,
      feedback: ''
    },
    reportModal: {
      visible: false,
      theme: 'gold',
      maskName: true,
      generating: false,
      imagePath: ''
    }
  },

  onLoad(options) {
    this.targetId = options && options.id ? options.id : '';
    this.autoOpenReport = !!(options && options.openReport === '1');
    if (options && options.tab) {
      this.setData({ activeTab: Number(options.tab) });
    }
    this.loadData();
  },

  onShow() {
    this.loadData();
  },

  loadData() {
    const brand = consultStore.getBrandConfig();
    const auth = consultStore.getAuthSession();
    // 严格只读取当前登录身份有权查看的项目
    const visible = consultStore.getVisibleProjects();

    if (auth.role === 'guest' || visible.length === 0) {
      this.setData({ brand, auth, project: null, allProjects: [] });
      wx.showModal({
        title: '请先登录验证身份',
        content: '为保护客户商业咨询机密，请先使用下单手机号登录，或前往服务页下单立项。',
        confirmText: '前往登录',
        showCancel: false,
        confirmColor: '#8D6238',
        success: () => {
          wx.switchTab({ url: '/pages/mine/mine' });
        }
      });
      return;
    }

    let idx = 0;
    if (this.targetId) {
      const foundIdx = visible.findIndex(p => p.id === this.targetId);
      if (foundIdx !== -1) idx = foundIdx;
    }
    const proj = visible[idx] || null;
    this.setData({
      brand,
      auth,
      allProjects: visible,
      projectTitles: visible.map(p => `${p.name} · ${p.type} (${p.status})`),
      currentProjIndex: idx,
      project: proj,
      reviewDraft: proj ? (proj.clientReview || '') : ''
    }, () => {
      if (this.autoOpenReport && proj) {
        this.autoOpenReport = false;
        setTimeout(() => this.openStageReportModal(), 180);
      }
    });
  },

  onSwitchProject(e) {
    const idx = Number(e.detail.value);
    const proj = this.data.allProjects[idx];
    if (proj) {
      this.targetId = proj.id;
      this.loadData();
    }
  },

  switchTab(e) {
    const tab = Number(e.currentTarget.dataset.tab);
    this.setData({ activeTab: tab });
  },

  handlePayNow() {
    const { project } = this.data;
    if (!project) return;
    wx.showModal({
      title: '微信支付 · 激活专属咨询空间',
      content: `确认为【${project.type}】支付立项定金并立即启动 1V1 深度问诊排期吗？`,
      confirmText: '确认支付',
      confirmColor: '#8D6238',
      success: (res) => {
        if (res.confirm) {
          consultStore.payForProject(project.id, 'deposit');
          this.loadData();
          wx.showToast({ title: '已立项开启问诊', icon: 'success' });
        }
      }
    });
  },

  onToggleAction(e) {
    const { ses, act } = e.currentTarget.dataset;
    consultStore.toggleActionItem(this.data.project.id, ses, act);
    this.loadData();
    wx.showToast({ title: '行动进度已更新', icon: 'none' });
  },

  openFeedbackModal(e) {
    const { ses, act, old, title } = e.currentTarget.dataset;
    this.setData({
      feedbackModal: {
        visible: true,
        sessionId: ses,
        actionId: act,
        taskTitle: title,
        text: old || ''
      }
    });
  },

  closeFeedbackModal() {
    this.setData({ 'feedbackModal.visible': false });
  },

  preventBubble() {},

  onFeedbackInput(e) {
    this.setData({ 'feedbackModal.text': e.detail.value });
  },

  saveActionFeedback() {
    const { sessionId, actionId, text } = this.data.feedbackModal;
    consultStore.toggleActionItem(this.data.project.id, sessionId, actionId, text.trim());
    this.setData({ 'feedbackModal.visible': false });
    this.loadData();
    wx.showToast({ title: '落地反馈已保存', icon: 'success' });
  },

  // 单场次咨询客户评价弹窗
  openSessionFeedbackModal(e) {
    const { sesid, sesno, sestitle, rating, feedback } = e.currentTarget.dataset;
    this.setData({
      sessionFeedbackModal: {
        visible: true,
        sessionId: sesid,
        sessionNo: sesno || 1,
        sessionTitle: sestitle || '',
        rating: Number(rating) || 5,
        feedback: feedback || ''
      }
    });
  },

  closeSessionFeedbackModal() {
    this.setData({ 'sessionFeedbackModal.visible': false });
  },

  onSessionRatingSelect(e) {
    const rating = Number(e.currentTarget.dataset.rating);
    this.setData({ 'sessionFeedbackModal.rating': rating });
  },

  onSessionFeedbackInput(e) {
    this.setData({ 'sessionFeedbackModal.feedback': e.detail.value });
  },

  appendFeedbackTag(e) {
    const tag = e.currentTarget.dataset.tag;
    const cur = (this.data.sessionFeedbackModal.feedback || '').trim();
    if (cur.indexOf(tag) !== -1) return;
    const next = cur ? `${cur}；${tag}` : tag;
    this.setData({ 'sessionFeedbackModal.feedback': next });
  },

  submitSessionFeedback() {
    const { sessionId, rating, feedback } = this.data.sessionFeedbackModal;
    const content = (feedback || '').trim();
    if (!content) {
      return wx.showToast({ title: '请填写您的本场体验或建议', icon: 'none' });
    }
    consultStore.saveSessionClientFeedback(this.data.project.id, sessionId, {
      rating,
      feedback: content
    });
    this.setData({ 'sessionFeedbackModal.visible': false });
    this.loadData();
    wx.showToast({ title: '感谢您的评价，已同步顾问', icon: 'success' });
  },

  previewDeliverable(e) {
    const delivId = e.currentTarget.dataset.id;
    const item = this.data.project.deliverables.find(d => d.delivId === delivId);
    if (!item) return;

    wx.showModal({
      title: item.title,
      content: `【所属阶段】${item.stage}\n【文件类型】${item.fileType}\n【交付时间】${item.deliverTime}\n\n【核心方案内容摘要】\n${item.summary}`,
      showCancel: false,
      confirmText: '我已查阅',
      confirmColor: '#8D6238'
    });
  },

  openDeliverableFile(e) {
    const delivId = e.currentTarget.dataset.id;
    const item = this.data.project.deliverables.find(d => d.delivId === delivId);
    if (!item) return;

    const rawName = (item.fileName || item.fileUrl || '').toLowerCase();
    const extMatch = rawName.match(/\.([a-z0-9]+)(?:\?|#|$)/);
    const ext = extMatch ? extMatch[1] : '';
    const isImage = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext);
    const supportedDocTypes = ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'pdf'];

    const openLocalFile = (localPath) => {
      if (isImage) {
        wx.previewImage({ current: localPath, urls: [localPath] });
        return;
      }
      const openOpts = {
        filePath: localPath,
        showMenu: true,
        fail: () => {
          wx.showModal({
            title: item.title,
            content: `当前格式暂不支持小程序内直接打开，请点击「摘要详情」或联系顾问转发。\n\n${item.summary}`,
            showCancel: false,
            confirmColor: '#8D6238'
          });
        }
      };
      if (supportedDocTypes.includes(ext)) {
        openOpts.fileType = ext;
      }
      wx.openDocument(openOpts);
    };

    if (item.fileId && item.fileId.startsWith('cloud://')) {
      if (!wx.cloud || typeof wx.cloud.downloadFile !== 'function') {
        wx.showToast({ title: '当前环境不支持云文件下载', icon: 'none' });
        return;
      }
      wx.showLoading({ title: '正在下载交付文档...' });
      wx.cloud.downloadFile({
        fileID: item.fileId,
        success: (res) => {
          wx.hideLoading();
          if (res && res.tempFilePath) openLocalFile(res.tempFilePath);
          else wx.showToast({ title: '获取文件失败', icon: 'none' });
        },
        fail: () => {
          wx.hideLoading();
          wx.showToast({ title: '云存储文档下载失败', icon: 'none' });
        }
      });
      return;
    }

    if (item.fileUrl) {
      if (item.fileUrl.startsWith('http://') || item.fileUrl.startsWith('https://')) {
        wx.showLoading({ title: '正在加载附件...' });
        wx.downloadFile({
          url: item.fileUrl,
          success: (res) => {
            wx.hideLoading();
            if (res.statusCode === 200 && res.tempFilePath) openLocalFile(res.tempFilePath);
            else wx.showToast({ title: '下载附件失败', icon: 'none' });
          },
          fail: () => {
            wx.hideLoading();
            wx.showModal({
              title: '请用浏览器打开或查看摘要',
              content: `附件链接（可能需配置 downloadFile 合法域名）：\n${item.fileUrl}\n\n方案摘要：\n${item.summary}`,
              confirmText: '复制链接',
              confirmColor: '#8D6238',
              success: (r) => {
                if (r.confirm) wx.setClipboardData({ data: item.fileUrl });
              }
            });
          }
        });
      } else {
        openLocalFile(item.fileUrl);
      }
    }
  },

  onAcceptDeliverable(e) {
    const delivId = e.currentTarget.dataset.id;
    wx.showModal({
      title: '确认验收交付成果',
      content: '确认已审阅该阶段交付方案并签署验收吗？',
      confirmText: '确认验收',
      confirmColor: '#8D6238',
      success: (res) => {
        if (res.confirm) {
          consultStore.acceptDeliverable(this.data.project.id, delivId);
          this.loadData();
          wx.showToast({ title: '已确认验收', icon: 'success' });
        }
      }
    });
  },

  onReviewInput(e) {
    this.setData({ reviewDraft: e.detail.value });
  },

  submitReview() {
    if (!this.data.reviewDraft.trim()) {
      wx.showToast({ title: '请先输入评价内容', icon: 'none' });
      return;
    }
    consultStore.saveClientReview(this.data.project.id, this.data.reviewDraft);
    this.loadData();
    wx.showToast({ title: '验收评价已保存', icon: 'success' });
  },

  contactConsultant() {
    const wechat = (this.data.brand && this.data.brand.wechat) || 'yanjie_consulting';
    wx.setClipboardData({
      data: wechat,
      success: () => {
        wx.showToast({ title: '顾问微信已复制', icon: 'success' });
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
  },

  goToConsultantAdmin() {
    if (this.data.auth.role !== 'admin') return;
    wx.navigateTo({
      url: `/pages/admin/admin?id=${this.data.project.id}`
    });
  },

  noop() {},

  openStageReportModal() {
    if (!this.data.project) return;
    this.setData({
      'reportModal.visible': true,
      'reportModal.generating': true,
      'reportModal.imagePath': ''
    }, () => {
      this.generateStageReportPoster();
    });
  },

  closeStageReportModal() {
    this.setData({ 'reportModal.visible': false });
  },

  switchReportTheme(e) {
    const theme = e.currentTarget.dataset.theme || 'gold';
    if (theme === this.data.reportModal.theme) return;
    this.setData({ 'reportModal.theme': theme, 'reportModal.generating': true }, () => {
      this.generateStageReportPoster();
    });
  },

  toggleReportMask() {
    this.setData({
      'reportModal.maskName': !this.data.reportModal.maskName,
      'reportModal.generating': true
    }, () => {
      this.generateStageReportPoster();
    });
  },

  previewStageReportImage() {
    const p = this.data.reportModal.imagePath;
    if (p) wx.previewImage({ urls: [p], current: p });
  },

  generateStageReportPoster() {
    const proj = this.data.project;
    if (!proj) return;
    const brand = this.data.brand || {};
    const themeKey = this.data.reportModal.theme || 'gold';
    const maskName = !!this.data.reportModal.maskName;
    const THEMES = {
      gold: { bgTop: '#1E1813', bgMid: '#2A2118', bgBot: '#18130E', cardBg: 'rgba(255,250,242,0.08)', cardBorder: 'rgba(226,182,120,0.3)', innerBg: 'rgba(255,248,236,0.06)', accent: '#E2B678', accentStrong: '#F3D299', accentBg: 'rgba(226,182,120,0.18)', title: '#FFF8EE', text: '#EFE4D4', muted: '#B5A591', line: 'rgba(226,182,120,0.2)', footerBg: '#130F0B' },
      ivory: { bgTop: '#FAF6F0', bgMid: '#F5EFE5', bgBot: '#EFE6D8', cardBg: '#FFFFFF', cardBorder: '#E7DAC6', innerBg: '#FAF6F0', accent: '#9A6F38', accentStrong: '#7E5623', accentBg: '#F4E8D5', title: '#241E18', text: '#42382E', muted: '#857768', line: '#ECE2D3', footerBg: '#241E18' },
      obsidian: { bgTop: '#0F1115', bgMid: '#171A21', bgBot: '#0D0F13', cardBg: 'rgba(255,255,255,0.07)', cardBorder: 'rgba(212,175,55,0.28)', innerBg: 'rgba(255,255,255,0.05)', accent: '#D8B36A', accentStrong: '#F0D594', accentBg: 'rgba(216,179,106,0.16)', title: '#F7F8FA', text: '#D9DDE5', muted: '#8F96A3', line: 'rgba(255,255,255,0.12)', footerBg: '#090A0D' }
    };
    const t = THEMES[themeKey] || THEMES.gold;

    const query = wx.createSelectorQuery().in(this);
    query.select('#stageReportCanvas').fields({ node: true, size: true }).exec((res) => {
      const node = res && res[0] && res[0].node;
      if (!node) {
        this.setData({ 'reportModal.generating': false });
        wx.showToast({ title: '画布初始化失败，请重试', icon: 'none' });
        return;
      }
      const c = node.getContext('2d');
      const W = 750;
      const PAD = 44;
      const CARD_W = W - PAD * 2;
      const fontSans = 'sans-serif';

      const roundRect = (x, y, w, h, r) => {
        const rr = Math.min(r, w / 2, h / 2);
        c.beginPath();
        c.moveTo(x + rr, y);
        c.arcTo(x + w, y, x + w, y + h, rr);
        c.arcTo(x + w, y + h, x, y + h, rr);
        c.arcTo(x, y + h, x, y, rr);
        c.arcTo(x, y, x + w, y, rr);
        c.closePath();
      };
      const wrapLines = (txt, maxW, maxL) => {
        const chars = Array.from(String(txt || '').replace(/\r/g, ''));
        const out = [];
        let ln = '';
        for (let i = 0; i < chars.length; i++) {
          if (chars[i] === '\n') { out.push(ln); ln = ''; continue; }
          if (c.measureText(ln + chars[i]).width > maxW && ln) {
            out.push(ln);
            ln = chars[i];
            if (maxL && out.length >= maxL) { out[out.length - 1] = out[out.length - 1].slice(0, -1) + '…'; return out; }
          } else { ln += chars[i]; }
        }
        if (ln) out.push(ln);
        return out.length ? out.slice(0, maxL || 99) : [''];
      };

      const sessions = Array.isArray(proj.sessions) ? proj.sessions : [];
      const deliverables = Array.isArray(proj.deliverables) ? proj.deliverables : [];
      const m = proj.metrics || {};
      const cockpitProg = proj.cockpitProgress || {};
      const taskKeys = Object.keys(cockpitProg);
      const taskTotal = taskKeys.length || 42;
      const taskDone = taskKeys.filter(k => cockpitProg[k] && cockpitProg[k].status === 'done').length;
      const taskPct = taskKeys.length ? Math.round((taskDone / taskTotal) * 100) : Math.min(100, (Number(proj.currentStep) || 1) * 20);
      const displayName = maskName ? (String(proj.name || '学').slice(0, 1) + '总') : (proj.name || '学员');
      const studioName = brand.brandName || brand.navTitle || '臻言咨询工作室';
      const summary = m.highlightSummary || `${displayName}（${proj.industry || '商业增长'}）已完成 ${sessions.length} 次 1 对 1 深度辅导，核心定位与成交闭环持续升级。`;
      const milestones = sessions.slice(-3).reverse().map(s => ({ title: `第 ${s.sessionNo || 1} 次：${s.title || '1V1 辅导'}`, date: String(s.date || '').slice(0, 10) }));

      c.font = `24px ${fontSans}`;
      const summaryLines = wrapLines(summary, CARD_W - 64, 5);
      const headerH = 300;
      const kpiH = 158;
      const metricsH = 290;
      const milestoneH = milestones.length ? (92 + milestones.length * 70 + 12) : 0;
      const summaryH = 108 + summaryLines.length * 36;
      const footerH = 180;
      const gap = 24;
      const totalH = 40 + headerH + gap + kpiH + gap + metricsH + (milestoneH ? gap + milestoneH : 0) + gap + summaryH + 32 + footerH;

      node.width = W * 2;
      node.height = totalH * 2;
      c.scale(2, 2);

      const grad = c.createLinearGradient(0, 0, 0, totalH);
      grad.addColorStop(0, t.bgTop);
      grad.addColorStop(0.5, t.bgMid);
      grad.addColorStop(1, t.bgBot);
      c.fillStyle = grad;
      c.fillRect(0, 0, W, totalH);

      let y = 40;
      roundRect(PAD, y, CARD_W, headerH, 24);
      c.fillStyle = t.cardBg; c.fill();
      c.strokeStyle = t.cardBorder; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = t.accent; c.font = `bold 22px ${fontSans}`;
      c.fillText(`✦ ${studioName}`, PAD + 30, y + 48);
      c.fillStyle = t.title; c.font = `bold 40px ${fontSans}`;
      c.fillText('阶段陪跑复盘战报', PAD + 30, y + 110);
      c.fillStyle = t.accent; c.fillRect(PAD + 30, y + 128, 72, 4);
      roundRect(PAD + 26, y + 150, CARD_W - 52, 122, 16);
      c.fillStyle = t.innerBg; c.fill();
      c.fillStyle = t.title; c.font = `bold 30px ${fontSans}`;
      c.fillText(displayName, PAD + 48, y + 198);
      c.fillStyle = t.accentStrong; c.font = `bold 20px ${fontSans}`;
      c.textAlign = 'right';
      c.fillText(proj.stepName || proj.status || '陪跑进行中', PAD + CARD_W - 48, y + 196);
      c.textAlign = 'left';
      c.fillStyle = t.muted; c.font = `22px ${fontSans}`;
      c.fillText(wrapLines(`${proj.industry || '商业增长'} ｜ ${proj.type || '年度陪跑全案'}`, CARD_W - 96, 1)[0], PAD + 48, y + 244);
      y += headerH + gap;

      roundRect(PAD, y, CARD_W, kpiH, 22);
      c.fillStyle = t.cardBg; c.fill();
      c.strokeStyle = t.cardBorder; c.stroke();
      const kpis = [
        { l: '阶段推进度', v: `${taskPct}%`, s: `STEP 0${proj.currentStep || 1}` },
        { l: '1 对 1 辅导', v: `${sessions.length} 次`, s: '深度陪跑记录' },
        { l: '交付成果', v: `${deliverables.length} 份`, s: '专属落地文档' }
      ];
      const colW = CARD_W / 3;
      kpis.forEach((k, i) => {
        const cx = PAD + colW * i + colW / 2;
        c.textAlign = 'center';
        c.fillStyle = t.muted; c.font = `20px ${fontSans}`; c.fillText(k.l, cx, y + 46);
        c.fillStyle = t.accentStrong; c.font = `bold 38px ${fontSans}`; c.fillText(k.v, cx, y + 98);
        c.fillStyle = t.muted; c.font = `18px ${fontSans}`; c.fillText(k.s, cx, y + 132);
      });
      c.textAlign = 'left';
      y += kpiH + gap;

      roundRect(PAD, y, CARD_W, metricsH, 22);
      c.fillStyle = t.cardBg; c.fill();
      c.strokeStyle = t.cardBorder; c.stroke();
      c.fillStyle = t.accent; c.font = `bold 24px ${fontSans}`;
      c.fillText('📈 核心经营指标突破', PAD + 30, y + 46);
      const cw = (CARD_W - 78) / 2;
      const ch = 96;
      [
        { l: '核心客单价', b: m.ticketBefore, a: m.ticketAfter },
        { l: '产品毛利率', b: m.marginBefore, a: m.marginAfter },
        { l: '阶段营收', b: m.revenueBefore, a: m.revenueAfter },
        { l: '成交转化率', b: m.conversionBefore, a: m.conversionAfter }
      ].forEach((mc, i) => {
        const mx = PAD + 30 + (i % 2) * (cw + 18);
        const my = y + 66 + Math.floor(i / 2) * (ch + 16);
        roundRect(mx, my, cw, ch, 14);
        c.fillStyle = t.innerBg; c.fill();
        c.fillStyle = t.muted; c.font = `19px ${fontSans}`; c.fillText(mc.l, mx + 16, my + 28);
        c.font = `18px ${fontSans}`; c.fillText(wrapLines(`前：${mc.b || '待梳理'}`, cw - 32, 1)[0], mx + 16, my + 54);
        c.fillStyle = t.accentStrong; c.font = `bold 21px ${fontSans}`; c.fillText(wrapLines(`现：${mc.a || '推进中'}`, cw - 32, 1)[0], mx + 16, my + 82);
      });
      y += metricsH + gap;

      if (milestoneH > 0) {
        roundRect(PAD, y, CARD_W, milestoneH, 22);
        c.fillStyle = t.cardBg; c.fill();
        c.strokeStyle = t.cardBorder; c.stroke();
        c.fillStyle = t.accent; c.font = `bold 24px ${fontSans}`;
        c.fillText('🏅 近期阶段交付记录', PAD + 30, y + 46);
        milestones.forEach((ms, i) => {
          const ry = y + 74 + i * 70;
          roundRect(PAD + 30, ry, CARD_W - 60, 56, 12);
          c.fillStyle = t.innerBg; c.fill();
          c.fillStyle = t.title; c.font = `bold 20px ${fontSans}`;
          c.fillText(wrapLines(ms.title, CARD_W - 210, 1)[0], PAD + 48, ry + 35);
          c.textAlign = 'right'; c.fillStyle = t.muted; c.font = `18px ${fontSans}`;
          c.fillText(ms.date, PAD + CARD_W - 44, ry + 35);
          c.textAlign = 'left';
        });
        y += milestoneH + gap;
      }

      roundRect(PAD, y, CARD_W, summaryH, 22);
      c.fillStyle = t.cardBg; c.fill();
      c.strokeStyle = t.cardBorder; c.stroke();
      c.fillStyle = t.accent; c.font = `bold 24px ${fontSans}`;
      c.fillText('💬 阶段复盘亮点与寄语', PAD + 30, y + 46);
      c.fillStyle = t.text; c.font = `24px ${fontSans}`;
      summaryLines.forEach((ln, i) => c.fillText(ln, PAD + 32, y + 88 + i * 36));
      y += summaryH + 32;

      c.fillStyle = t.footerBg; c.fillRect(0, y, W, footerH);
      c.fillStyle = t.accent; c.fillRect(0, y, W, 3);
      c.fillStyle = '#FFF7EC'; c.font = `bold 28px ${fontSans}`; c.fillText(studioName, PAD, y + 64);
      c.fillStyle = '#E2B678'; c.font = `21px ${fontSans}`;
      c.fillText(`操盘导师：${brand.mentorName || proj.consultant || '首席顾问'}`, PAD, y + 104);
      c.fillStyle = '#A89B8B'; c.font = `20px ${fontSans}`;
      c.fillText('私信回复「陪跑」，预约 1 对 1 商业定位深度诊断', PAD, y + 142);

      wx.canvasToTempFilePath({
        canvas: node,
        fileType: 'png',
        quality: 1,
        success: (out) => {
          this.setData({ 'reportModal.generating': false, 'reportModal.imagePath': out.tempFilePath });
        },
        fail: () => {
          this.setData({ 'reportModal.generating': false });
          wx.showToast({ title: '战报导出失败，请重试', icon: 'none' });
        }
      });
    });
  },

  saveStageReportToAlbum() {
    const filePath = this.data.reportModal.imagePath;
    if (!filePath) return wx.showToast({ title: '战报尚未生成完毕', icon: 'none' });
    wx.saveImageToPhotosAlbum({
      filePath,
      success: () => {
        wx.showToast({ title: '已保存到相册，可发朋友圈', icon: 'success' });
      },
      fail: (err) => {
        if (err && err.errMsg && err.errMsg.indexOf('auth deny') !== -1) {
          wx.showModal({
            title: '需要相册写入权限',
            content: '请在设置中开启「保存到相册」权限后重试。',
            confirmText: '去设置',
            success: (r) => { if (r.confirm) wx.openSetting(); }
          });
        } else {
          wx.showToast({ title: '保存已取消', icon: 'none' });
        }
      }
    });
  }
});
