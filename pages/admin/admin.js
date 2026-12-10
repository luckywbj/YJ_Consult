// pages/admin/admin.js
const consultStore = require('../../utils/consultStore');
const wxacodeHelper = require('../../utils/wxacodeHelper');

function getTodayDateStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

Page({
  data: {
    auth: { role: 'guest' },
    passInput: '',
    guardPhone: '',
    tenant: {},
    tenantStatus: {},
    portalPath: '',
    allProjects: [],
    project: null,
    adminTab: 0,
    editingSessionId: '',
    editingSessionNo: 0,
    feedbackCount: 0,
    steps: consultStore.DELIVERY_STEPS,
    stageOptions: consultStore.DELIVERY_STEPS.map(s => `${s.code} ${s.title}`),
    planOptions: consultStore.SERVICES_CATALOG.map(s => s.name),
    sessionForm: {
      title: '',
      date: getTodayDateStr(),
      mode: '1V1 闭门私董推演',
      participants: '',
      diagnosis: '',
      solution: '',
      actionsText: '',
      consultantNote: ''
    },
    delivForm: {
      title: '',
      stageIndex: 2,
      fileType: 'PDF / 操盘全案',
      fileName: '',
      fileId: '',
      fileSize: 0,
      fileUrl: '',
      uploading: false,
      summary: ''
    },
    metricsForm: {
      ticketBefore: '',
      ticketAfter: '',
      marginBefore: '',
      marginAfter: '',
      revenueBefore: '',
      revenueAfter: '',
      conversionBefore: '',
      conversionAfter: '',
      highlightSummary: ''
    },
    newClientForm: {
      name: '',
      phone: '',
      password: '',
      industry: '',
      planIndex: 0,
      ticketBefore: '',
      revenueBefore: '',
      problem: ''
    },
    replyModal: {
      visible: false,
      sessionId: '',
      sessionNo: 1,
      sessionTitle: '',
      clientFeedback: '',
      replyText: ''
    },
    brandForm: {},
    wxacodeModal: {
      visible: false,
      loading: false,
      page: 'pages/index/index',
      envVersion: 'trial',
      imageSrc: '',
      errorMsg: '',
      scene: ''
    },
    newCaseForm: {
      category: '',
      badge: '',
      title: '',
      summary: '',
      beforeVal: '',
      afterVal: '',
      coreStrategy: '',
      clientName: ''
    },
    radarLoading: false,
    radarFilter: 'all',
    radarStats: { totalVisitors: 0, totalViews: 0, totalShares: 0, totalLeads: 0 },
    radarVisitors: [],
    radarFilteredVisitors: []
  },

  onLoad(options) {
    this.targetId = options && options.id ? options.id : '';
    if (options && options.tab !== undefined) {
      this.setData({ adminTab: Number(options.tab) });
    }
    this.loadAdminData();
  },

  onShow() {
    this.loadAdminData();
    if (this.data.adminTab === 5) {
      this.loadRadarData();
    }
    if (typeof consultStore.syncFromCloud === 'function') {
      Promise.resolve(consultStore.syncFromCloud())
        .then(() => {
          this.loadAdminData();
          if (this.data.adminTab === 5) this.loadRadarData();
        })
        .catch(() => {});
    }
  },

  loadAdminData() {
    const auth = consultStore.getAuthSession();
    const brand = consultStore.getBrandConfig();
    const tenant = consultStore.getCurrentTenant();
    // 只读取「当前工作室」的客户项目，其他导师的数据完全不可见
    const all = auth.role === 'admin' ? consultStore.getVisibleProjects() : [];
    let proj = all[0] || null;
    if (this.targetId) {
      const found = all.find(p => p.id === this.targetId);
      if (found) proj = found;
    }
    this.targetId = proj ? proj.id : '';

    const servicesList = brand.services || consultStore.SERVICES_CATALOG;
    const feedbackCount = proj && Array.isArray(proj.sessions)
      ? proj.sessions.filter(s => s.clientFeedback || s.clientRating > 0).length
      : 0;
    const update = {
      auth,
      tenant,
      tenantStatus: consultStore.getTenantStatus(tenant),
      portalPath: consultStore.getPortalPath(tenant.tenantId),
      brandForm: JSON.parse(JSON.stringify(brand)),
      planOptions: servicesList.map(s => s.name),
      allProjects: all,
      project: proj,
      feedbackCount
    };
    if (proj && !this.data.editingSessionId) {
      update['sessionForm.participants'] = `${brand.mentorName}、${proj.name}及核心高管团队`;
      if (!this.data.sessionForm.date) {
        update['sessionForm.date'] = getTodayDateStr();
      }
      update.metricsForm = { ...proj.metrics };
    } else if (proj) {
      update.metricsForm = { ...proj.metrics };
    }
    this.setData(update);
    if (brand.navTitle) {
      wx.setNavigationBarTitle({ title: `${brand.navTitle} · 工作室后台` });
    }
  },

  onGuardPhoneInput(e) {
    this.setData({ guardPhone: e.detail.value });
  },

  goRegister() {
    wx.navigateTo({ url: '/pages/register/register' });
  },

  goToPortalHome() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  copyPortalPath() {
    wx.setClipboardData({
      data: this.data.portalPath,
      success: () => {
        wx.showToast({ title: '已复制门户路径', icon: 'none' });
      }
    });
  },

  openWxacodeModal() {
    const tid = (this.data.tenant && this.data.tenant.tenantId) || '';
    this.setData({
      'wxacodeModal.visible': true,
      'wxacodeModal.scene': tid
    });
    this.loadStudioWxacode();
  },

  closeWxacodeModal() {
    this.setData({ 'wxacodeModal.visible': false });
  },

  switchWxacodePage(e) {
    const page = e.currentTarget.dataset.page;
    this.setData({ 'wxacodeModal.page': page });
    this.loadStudioWxacode();
  },

  switchWxacodeEnv(e) {
    const env = e.currentTarget.dataset.env;
    this.setData({ 'wxacodeModal.envVersion': env });
    this.loadStudioWxacode();
  },

  loadStudioWxacode() {
    const tid = (this.data.tenant && this.data.tenant.tenantId) || '';
    const { page, envVersion } = this.data.wxacodeModal;
    this.setData({
      'wxacodeModal.loading': true,
      'wxacodeModal.errorMsg': '',
      'wxacodeModal.imageSrc': ''
    });
    wxacodeHelper.fetchStudioWxacode(tid, page, envVersion).then(res => {
      if (res && res.ok && res.base64) {
        this.setData({
          'wxacodeModal.loading': false,
          'wxacodeModal.imageSrc': res.base64,
          'wxacodeModal.scene': res.scene || tid
        });
      } else {
        this.setData({
          'wxacodeModal.loading': false,
          'wxacodeModal.errorMsg': (res && res.msg) || '请先上传部署 consultApi 云函数后重试'
        });
      }
    });
  },

  saveWxacodeImage() {
    wxacodeHelper.saveBase64WxacodeToAlbum(this.data.wxacodeModal.imageSrc).then(res => {
      if (res.ok) wx.showToast({ title: '已保存到手机相册', icon: 'success' });
      else wx.showToast({ title: res.msg || '保存失败', icon: 'none' });
    });
  },

  // 导师点击「分享我的门户」：卡片带上 tenantId，客户打开即锁定为该工作室
  onShareAppMessage() {
    const brand = consultStore.getBrandConfig();
    return {
      title: `${brand.navTitle} · ${brand.philosophy}`,
      path: consultStore.getPortalPath()
    };
  },

  onGuardPassInput(e) {
    this.setData({ passInput: e.detail.value });
  },

  unlockAdmin() {
    const account = (this.data.guardPhone || '').trim() || ((this.data.tenant && this.data.tenant.ownerPhone) || '');
    wx.showLoading({ title: '正在验证...' });
    consultStore.loginAsMentorAsync(account, this.data.passInput).then(res => {
      wx.hideLoading();
      if (!res.ok) {
        wx.showToast({ title: res.msg, icon: 'none' });
        return;
      }
      this.loadAdminData();
      wx.showToast({ title: '已解锁顾问工作台', icon: 'success' });
    });
  },

  goBackClient() {
    wx.switchTab({ url: '/pages/index/index' });
  },

  selectProject(e) {
    const id = e.currentTarget.dataset.id;
    this.targetId = id;
    this.setData({ editingSessionId: '', editingSessionNo: 0 });
    this.loadAdminData();
  },

  onDeleteCurrentProject() {
    const proj = this.data.project;
    if (!proj) return;
    wx.showModal({
      title: '确认删除学员档案',
      content: `确定永久删除【${proj.name}】（${proj.phone}）的全部档案与交付记录吗？此操作不可撤销。`,
      confirmColor: '#C94038',
      confirmText: '确认删除',
      success: (res) => {
        if (!res.confirm) return;
        wx.showLoading({ title: '正在删除...' });
        consultStore.deleteProjectAsync(proj.id).then(ret => {
          wx.hideLoading();
          if (!ret || !ret.ok) {
            wx.showToast({ title: (ret && ret.msg) || '删除失败', icon: 'none' });
            return;
          }
          this.targetId = '';
          this.setData({ editingSessionId: '', editingSessionNo: 0 });
          this.loadAdminData();
          wx.showToast({ title: '已删除学员档案', icon: 'success' });
        });
      }
    });
  },

  switchAdminTab(e) {
    const tab = Number(e.currentTarget.dataset.tab);
    this.setData({ adminTab: tab });
    if (tab === 5) {
      this.loadRadarData();
    }
  },

  loadRadarData() {
    const tid = (this.data.tenant && this.data.tenant.tenantId) || '';
    if (!tid || typeof consultStore.fetchBrochureVisits !== 'function') return;
    this.setData({ radarLoading: true });
    consultStore.fetchBrochureVisits(tid)
      .then(res => {
        if (!res || !res.ok) {
          this.setData({ radarLoading: false });
          return;
        }
        const visitors = Array.isArray(res.visitors) ? res.visitors : [];
        const stats = res.stats || { totalVisitors: visitors.length, totalViews: 0, totalShares: 0, totalLeads: 0 };
        const filter = this.data.radarFilter || 'all';
        const filtered = filter === 'hot' ? visitors.filter(v => v.isHighIntent) : visitors;
        this.setData({
          radarLoading: false,
          radarStats: stats,
          radarVisitors: visitors,
          radarFilteredVisitors: filtered
        });
      })
      .catch(() => {
        this.setData({ radarLoading: false });
      });
  },

  switchRadarFilter(e) {
    const filter = e.currentTarget.dataset.filter || 'all';
    const all = this.data.radarVisitors || [];
    const filtered = filter === 'hot' ? all.filter(v => v.isHighIntent) : all;
    this.setData({
      radarFilter: filter,
      radarFilteredVisitors: filtered
    });
  },

  goToBrochurePreview() {
    const tid = (this.data.tenant && this.data.tenant.tenantId) || '';
    wx.navigateTo({
      url: `/pages/brochure/brochure${tid ? `?tenantId=${tid}` : ''}`
    });
  },

  openBrochureQrFromRadar() {
    const tid = (this.data.tenant && this.data.tenant.tenantId) || '';
    this.setData({
      'wxacodeModal.visible': true,
      'wxacodeModal.page': 'pages/brochure/brochure',
      'wxacodeModal.scene': tid
    });
    this.loadStudioWxacode();
  },

  onTapVisitorPhone(e) {
    const phone = e.currentTarget.dataset.phone || '';
    if (!phone) return;
    wx.showActionSheet({
      itemList: [`一键拨打 ${phone}`, `复制手机号 ${phone}`],
      success: res => {
        if (res.tapIndex === 0) {
          wx.makePhoneCall({ phoneNumber: phone });
        } else if (res.tapIndex === 1) {
          wx.setClipboardData({ data: phone });
        }
      }
    });
  },

  onTapVisitorWechat(e) {
    const wechat = e.currentTarget.dataset.wechat || '';
    if (!wechat) return;
    wx.setClipboardData({
      data: wechat,
      success: () => {
        wx.showToast({ title: '已复制访客微信号', icon: 'success' });
      }
    });
  },

  preventBubble() {},

  goToClientPortal() {
    if (!this.data.project) return;
    wx.navigateTo({
      url: `/pages/project/project?id=${this.data.project.id}`
    });
  },

  // 一键填入示例咨询过程纪要
  fillDemoSession() {
    const { project } = this.data;
    const nextNo = this.data.editingSessionNo || (project.sessions.length + 1);
    this.setData({
      sessionForm: {
        title: `第 ${nextNo} 次：高客单私享会收单复盘与百万级转介绍裂变机制植入`,
        date: this.data.sessionForm.date || getTodayDateStr(),
        mode: '线下闭门复盘 + 销冠团队督导',
        participants: `${(this.data.brandForm && this.data.brandForm.mentorName) || '首席导师'}、${project.name}、销售主管及核心顾问`,
        diagnosis: '首场高客单发售虽已跑通，但已成交的高净值老客缺乏“圈层身份特权感”，转介绍率尚未被充分激活。',
        solution: '设计「黑卡创始会员私享家宴」与“老带新双享尊荣礼遇”，将每一位成交客户转化为品牌野生代言人，构建零获客成本的高客单自循环系统。',
        actionsText: '为首批已成交高客单客户寄送定制烫金黑卡与主理人亲笔感谢信\n建立核心高客单客户 3V1 专属管家服务微信群\n在本周日前完成首场私享家宴的 10 位种子客户与闺蜜邀约',
        consultantNote: '本次复盘后，团队高客单交付标准已具备奢侈品级质感，重点抓好成交后72小时峰值体验。'
      }
    });
    wx.showToast({ title: '已填入示例内容', icon: 'none' });
  },

  onSesTitle(e) { this.setData({ 'sessionForm.title': e.detail.value }); },
  onSesDate(e) { this.setData({ 'sessionForm.date': e.detail.value }); },
  onSesDatePick(e) { this.setData({ 'sessionForm.date': e.detail.value }); },
  onSesMode(e) { this.setData({ 'sessionForm.mode': e.detail.value }); },
  onSesParticipants(e) { this.setData({ 'sessionForm.participants': e.detail.value }); },
  onSesDiagnosis(e) { this.setData({ 'sessionForm.diagnosis': e.detail.value }); },
  onSesSolution(e) { this.setData({ 'sessionForm.solution': e.detail.value }); },
  onSesActions(e) { this.setData({ 'sessionForm.actionsText': e.detail.value }); },
  onSesNote(e) { this.setData({ 'sessionForm.consultantNote': e.detail.value }); },

  editSessionItem(e) {
    const sesId = e.currentTarget.dataset.sesid;
    const { project } = this.data;
    if (!project || !Array.isArray(project.sessions)) return;
    const target = project.sessions.find(s => s.sessionId === sesId);
    if (!target) return;

    this.setData({
      editingSessionId: target.sessionId,
      editingSessionNo: target.sessionNo || 1,
      sessionForm: {
        title: target.title || '',
        date: target.date || getTodayDateStr(),
        mode: target.mode || '1V1 闭门私董推演',
        participants: target.participants || '',
        diagnosis: target.diagnosis || '',
        solution: target.solution || '',
        actionsText: (target.actionItems || []).map(a => a.text).join('\n'),
        consultantNote: target.consultantNote || ''
      }
    });
    wx.pageScrollTo({ scrollTop: 220, duration: 250 });
    wx.showToast({ title: `已载入第 ${target.sessionNo} 次纪要`, icon: 'none' });
  },

  cancelEditSession() {
    const { project, brandForm } = this.data;
    const mentor = (brandForm && brandForm.mentorName) || '首席导师';
    this.setData({
      editingSessionId: '',
      editingSessionNo: 0,
      sessionForm: {
        title: '',
        date: getTodayDateStr(),
        mode: '1V1 闭门私董推演',
        participants: project ? `${mentor}、${project.name}及核心高管团队` : '',
        diagnosis: '',
        solution: '',
        actionsText: '',
        consultantNote: ''
      }
    });
  },

  submitNewSession() {
    const { title, diagnosis, solution } = this.data.sessionForm;
    if (!title.trim() || !diagnosis.trim() || !solution.trim()) {
      wx.showToast({ title: '请填写主题、诊断与破局解法', icon: 'none' });
      return;
    }

    const isEditing = !!this.data.editingSessionId;
    if (isEditing) {
      consultStore.updateConsultSession(
        this.data.project.id,
        this.data.editingSessionId,
        this.data.sessionForm
      );
    } else {
      consultStore.addConsultSession(this.data.project.id, this.data.sessionForm);
    }

    this.setData({
      editingSessionId: '',
      editingSessionNo: 0,
      'sessionForm.title': '',
      'sessionForm.date': getTodayDateStr(),
      'sessionForm.diagnosis': '',
      'sessionForm.solution': '',
      'sessionForm.actionsText': '',
      'sessionForm.consultantNote': ''
    });
    this.loadAdminData();

    if (isEditing) {
      wx.showToast({ title: '咨询纪要修改已同步', icon: 'success' });
      return;
    }

    wx.showModal({
      title: '咨询过程记录已发布',
      content: '该次咨询推演与课后行动清单已实时同步至客户专属空间，是否立即前往查看？',
      confirmText: '查看客户空间',
      cancelText: '继续录入',
      confirmColor: '#8D6238',
      success: (res) => {
        if (res.confirm) {
          wx.navigateTo({
            url: `/pages/project/project?id=${this.data.project.id}&tab=0`
          });
        }
      }
    });
  },

  // 导师回复客户单场评价弹窗
  openReplyModal(e) {
    const { sesid, sesno, sestitle, feedback, reply } = e.currentTarget.dataset;
    this.setData({
      replyModal: {
        visible: true,
        sessionId: sesid,
        sessionNo: sesno || 1,
        sessionTitle: sestitle || '',
        clientFeedback: feedback || '',
        replyText: reply || ''
      }
    });
  },

  closeReplyModal() {
    this.setData({ 'replyModal.visible': false });
  },

  onReplyInput(e) {
    this.setData({ 'replyModal.replyText': e.detail.value });
  },

  submitReplyFeedback() {
    const { sessionId, replyText } = this.data.replyModal;
    if (!replyText.trim()) {
      return wx.showToast({ title: '请输入回复内容', icon: 'none' });
    }
    consultStore.replySessionFeedback(this.data.project.id, sessionId, replyText.trim());
    this.setData({ 'replyModal.visible': false });
    this.loadAdminData();
    wx.showToast({ title: '回复已发送至客户空间', icon: 'success' });
  },

  // 一键填入示例交付方案
  fillDemoDeliverable() {
    const { project } = this.data;
    this.setData({
      delivForm: {
        title: `《${project.name}团队 · 千万级高客单销冠考核与高激励分润机制全案》`,
        stageIndex: 3,
        fileType: 'PDF / 组织与薪酬制度',
        summary: '包含高客单顾问阶梯提成模型、周度私享会军令状PK机制、高净值客户365天全生命周期维护日历及转介绍奖励标准。'
      }
    });
    wx.showToast({ title: '已填入示例交付方案', icon: 'none' });
  },

  onDelivTitle(e) { this.setData({ 'delivForm.title': e.detail.value }); },
  onDelivStageChange(e) { this.setData({ 'delivForm.stageIndex': Number(e.detail.value) }); },
  onDelivType(e) { this.setData({ 'delivForm.fileType': e.detail.value }); },
  onDelivUrl(e) { this.setData({ 'delivForm.fileUrl': e.detail.value }); },
  onDelivSummary(e) { this.setData({ 'delivForm.summary': e.detail.value }); },

  clearDeliverableFile() {
    this.setData({
      'delivForm.fileName': '',
      'delivForm.fileId': '',
      'delivForm.fileSize': 0,
      'delivForm.fileUrl': ''
    });
  },

  chooseAndUploadDeliverable() {
    if (this.data.delivForm.uploading) return;
    wx.showActionSheet({
      itemList: ['从微信聊天选择文档 (PDF/Word/PPT/Excel)', '从手机相册选择图片方案'],
      success: (res) => {
        if (res.tapIndex === 0) {
          wx.chooseMessageFile({
            count: 1,
            type: 'file',
            extension: ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'txt'],
            success: (pick) => {
              const f = pick.tempFiles && pick.tempFiles[0];
              if (f) this.uploadSelectedDeliverable(f.path, f.name, f.size || 0);
            },
            fail: (err) => {
              if (err && err.errMsg && err.errMsg.includes('cancel')) return;
              wx.showToast({ title: '选择聊天文件失败', icon: 'none' });
            }
          });
        } else if (res.tapIndex === 1) {
          wx.chooseMedia({
            count: 1,
            mediaType: ['image'],
            sourceType: ['album', 'camera'],
            success: (pick) => {
              const f = pick.tempFiles && pick.tempFiles[0];
              if (f) {
                const name = `方案图_${Date.now()}.jpg`;
                this.uploadSelectedDeliverable(f.tempFilePath, name, f.size || 0);
              }
            }
          });
        }
      }
    });
  },

  uploadSelectedDeliverable(filePath, fileName, fileSize) {
    const { tenant, project } = this.data;
    this.setData({ 'delivForm.uploading': true });
    wx.showLoading({ title: '上传至云存储...' });
    consultStore
      .uploadDeliverableFileToCloud(filePath, fileName, tenant.tenantId, project && project.id)
      .then(upRes => {
        wx.hideLoading();
        this.setData({ 'delivForm.uploading': false });
        if (!upRes || !upRes.ok) {
          wx.showToast({ title: (upRes && upRes.msg) || '上传失败', icon: 'none' });
          return;
        }
        const finalName = upRes.fileName || fileName;
        const ext = (finalName.split('.').pop() || '').toUpperCase();
        const updates = {
          'delivForm.fileName': finalName,
          'delivForm.fileId': upRes.fileId || '',
          'delivForm.fileSize': Number(fileSize) || 0,
          'delivForm.fileUrl': upRes.fileUrl || ''
        };
        if (!this.data.delivForm.title.trim()) {
          updates['delivForm.title'] = finalName.replace(/\.[^.]+$/, '');
        }
        if (ext) {
          updates['delivForm.fileType'] = `${ext} / 全案交付`;
        }
        this.setData(updates);
        wx.showToast({
          title: upRes.localFallback ? '已暂存本地临时路径' : '文件已上传云存储',
          icon: 'success'
        });
      });
  },

  submitNewDeliverable() {
    const { title, stageIndex, fileType, fileName, fileId, fileSize, fileUrl, summary } = this.data.delivForm;
    if (!title.trim() || !summary.trim()) {
      wx.showToast({ title: '请填写交付方案标题与摘要', icon: 'none' });
      return;
    }

    consultStore.addDeliverable(this.data.project.id, {
      title: title.trim(),
      stage: this.data.stageOptions[stageIndex],
      fileType: fileType.trim(),
      fileName: (fileName || '').trim(),
      fileId: (fileId || '').trim(),
      fileSize: Number(fileSize) || 0,
      fileUrl: (fileUrl || '').trim(),
      summary: summary.trim()
    });

    this.setData({
      'delivForm.title': '',
      'delivForm.fileName': '',
      'delivForm.fileId': '',
      'delivForm.fileSize': 0,
      'delivForm.fileUrl': '',
      'delivForm.summary': ''
    });
    this.loadAdminData();

    wx.showModal({
      title: '交付成果已发布',
      content: '新交付方案已上传至客户交付看板，客户可在线查阅并点击确认验收。是否前往查看？',
      confirmText: '查看交付看板',
      cancelText: '留在本页',
      confirmColor: '#8D6238',
      success: (res) => {
        if (res.confirm) {
          wx.navigateTo({
            url: `/pages/project/project?id=${this.data.project.id}&tab=1`
          });
        }
      }
    });
  },

  onChangeStep(e) {
    const step = Number(e.currentTarget.dataset.step);
    consultStore.updateProjectStep(this.data.project.id, step);
    this.loadAdminData();
    wx.showToast({
      title: step === 5 ? '已推进至结案阶段' : `已推进至第 ${step} 阶段`,
      icon: 'success'
    });
  },

  onMetTicketBefore(e) { this.setData({ 'metricsForm.ticketBefore': e.detail.value }); },
  onMetTicketAfter(e) { this.setData({ 'metricsForm.ticketAfter': e.detail.value }); },
  onMetMarginBefore(e) { this.setData({ 'metricsForm.marginBefore': e.detail.value }); },
  onMetMarginAfter(e) { this.setData({ 'metricsForm.marginAfter': e.detail.value }); },
  onMetRevBefore(e) { this.setData({ 'metricsForm.revenueBefore': e.detail.value }); },
  onMetRevAfter(e) { this.setData({ 'metricsForm.revenueAfter': e.detail.value }); },
  onMetConvBefore(e) { this.setData({ 'metricsForm.conversionBefore': e.detail.value }); },
  onMetConvAfter(e) { this.setData({ 'metricsForm.conversionAfter': e.detail.value }); },
  onMetSummary(e) { this.setData({ 'metricsForm.highlightSummary': e.detail.value }); },

  saveMetricsUpdate() {
    consultStore.updateProjectMetrics(this.data.project.id, this.data.metricsForm);
    this.loadAdminData();
    wx.showToast({ title: '战果数据已更新', icon: 'success' });
  },

  // 4. 顾问为线下签约新客户建档立项
  onNewClientName(e) { this.setData({ 'newClientForm.name': e.detail.value }); },
  onNewClientPhone(e) { this.setData({ 'newClientForm.phone': e.detail.value }); },
  onNewClientPassword(e) { this.setData({ 'newClientForm.password': e.detail.value }); },
  genRandomClientPass() {
    this.setData({ 'newClientForm.password': consultStore.generateRandomPassword() });
  },
  onNewClientIndustry(e) { this.setData({ 'newClientForm.industry': e.detail.value }); },
  onNewClientPlanChange(e) { this.setData({ 'newClientForm.planIndex': Number(e.detail.value) }); },
  onNewClientTicket(e) { this.setData({ 'newClientForm.ticketBefore': e.detail.value }); },
  onNewClientRev(e) { this.setData({ 'newClientForm.revenueBefore': e.detail.value }); },
  onNewClientProblem(e) { this.setData({ 'newClientForm.problem': e.detail.value }); },

  createOfflineClientOrder() {
    const { name, phone, password, industry, planIndex, ticketBefore, revenueBefore, problem } = this.data.newClientForm;
    if (!name.trim() || !phone.trim() || !industry.trim()) {
      wx.showToast({ title: '请填写客户姓名、手机号与行业', icon: 'none' });
      return;
    }
    if (password.trim() && password.trim().length < 4) {
      wx.showToast({ title: '登录密码至少需要 4 位，或留空使用默认密码', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '正在建档...' });
    consultStore.createOrderAsync({
      name: name.trim(),
      phone: phone.trim(),
      clientPassword: password.trim(),
      industry: industry.trim(),
      ticketBefore: ticketBefore.trim(),
      revenueBefore: revenueBefore.trim(),
      problem: problem.trim(),
      type: this.data.planOptions[planIndex],
      isPaid: true,
      payType: 'full',
      fromAdmin: true
    }).then(ret => {
      wx.hideLoading();
      if (!ret || !ret.ok || !ret.project) {
        wx.showToast({ title: (ret && ret.msg) || '建档失败', icon: 'none' });
        return;
      }
      const newProj = ret.project;
      this.targetId = newProj.id;
      this.setData({
        adminTab: 0,
        newClientForm: {
          name: '',
          phone: '',
          password: '',
          industry: '',
          planIndex: 0,
          ticketBefore: '',
          revenueBefore: '',
          problem: ''
        }
      });
      this.loadAdminData();

      wx.showModal({
        title: '新客户建档成功',
        content: `已为【${newProj.name}】开通专属交付空间！\n登录手机号：${newProj.phone}\n专属登录密码：${newProj.assignedPassword}\n请将该账号密码发送给客户，客户可在「我的」页登录后修改密码。`,
        showCancel: false,
        confirmText: '开始录入咨询',
        confirmColor: '#8D6238'
      });
    });
  },

  // ==================== 5. 标品白牌化装修中心操作 ====================

  // 一键切换三大行业标品母版
  onApplyPreset(e) {
    const presetKey = e.currentTarget.dataset.preset;
    const newBrand = consultStore.applyIndustryPreset(presetKey);
    this.loadAdminData();
    wx.showModal({
      title: '行业标品母版已切换',
      content: `全站已切换为【${newBrand.navTitle}】行业母版（含首页品牌、导师名片、3大服务套餐与案例库）。是否立即前往首页预览效果？`,
      confirmText: '预览新首页',
      cancelText: '留在本页',
      confirmColor: '#8D6238',
      success: (res) => {
        if (res.confirm) {
          wx.switchTab({ url: '/pages/index/index' });
        }
      }
    });
  },

  onBrandField(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({
      [`brandForm.${field}`]: e.detail.value
    });
  },

  saveBrandInfo() {
    consultStore.saveBrandConfig(this.data.brandForm);
    this.loadAdminData();
    wx.showModal({
      title: '品牌门户配置已生效',
      content: '首页品牌标题、使命愿景、导师名片及联系方式已实时更新！是否前往首页查看？',
      confirmText: '前往首页',
      cancelText: '继续配置',
      confirmColor: '#8D6238',
      success: (res) => {
        if (res.confirm) {
          wx.switchTab({ url: '/pages/index/index' });
        }
      }
    });
  },

  onPkgField(e) {
    const { idx, field } = e.currentTarget.dataset;
    let val = e.detail.value;
    const services = this.data.brandForm.services;
    if (field === 'price') {
      const num = Number(val) || 0;
      services[idx].price = num;
      services[idx].priceText = `¥${num.toLocaleString()} / 案`;
    } else if (field === 'deposit') {
      const num = Number(val) || 0;
      services[idx].deposit = num;
      services[idx].depositText = `¥${num.toLocaleString()}`;
    } else {
      services[idx][field] = val;
    }
    this.setData({ 'brandForm.services': services });
  },

  savePackagesConfig() {
    consultStore.saveBrandConfig(this.data.brandForm);
    this.loadAdminData();
    wx.showModal({
      title: '三大服务套餐已更新',
      content: '套餐名称、全案价格与立项定金已同步至「服务」页，是否前往查看？',
      confirmText: '查看服务页',
      cancelText: '留在本页',
      confirmColor: '#8D6238',
      success: (res) => {
        if (res.confirm) {
          wx.switchTab({ url: '/pages/services/services' });
        }
      }
    });
  },

  onCaseField(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({
      [`newCaseForm.${field}`]: e.detail.value
    });
  },

  fillDemoCase() {
    const { brandForm } = this.data;
    this.setData({
      newCaseForm: {
        category: '高客单私域',
        badge: '单场发售收款 420W',
        title: '某高端抗衰与私人健康管理中心：重构百万级会员阶梯，3天闭门会收现420万',
        summary: '告别传统渠道高额返佣，由导师团队重塑自有高净值私域池与全周期健康管家交付体系。',
        beforeVal: '渠道抽成50% · 留存低',
        afterVal: '自有私域客单 6.8万 · 复购62%',
        coreStrategy: '砍掉中间渠道商，建立主理人高势能专家IP与1V1尊享私人医生年度会员制。',
        clientName: `孙总（知名健康管理机构创始人 · ${brandForm.mentorName}私董学员）`
      }
    });
    wx.showToast({ title: '已填入示例新案例', icon: 'none' });
  },

  publishNewCase() {
    const { category, badge, title, beforeVal, afterVal, coreStrategy, clientName } = this.data.newCaseForm;
    if (!title.trim() || !beforeVal.trim() || !afterVal.trim()) {
      wx.showToast({ title: '请填写案例标题与前后对比数据', icon: 'none' });
      return;
    }

    consultStore.addBrandCase({
      ...this.data.newCaseForm,
      summary: this.data.newCaseForm.summary || coreStrategy
    });

    this.setData({
      newCaseForm: {
        category: '',
        badge: '',
        title: '',
        summary: '',
        beforeVal: '',
        afterVal: '',
        coreStrategy: '',
        clientName: ''
      }
    });
    this.loadAdminData();

    wx.showModal({
      title: '新案例已发布至案例页',
      content: '该实战案例已实时上架至小程序「案例」页，是否立即前往查看？',
      confirmText: '查看案例页',
      cancelText: '继续装修',
      confirmColor: '#8D6238',
      success: (res) => {
        if (res.confirm) {
          wx.switchTab({ url: '/pages/cases/cases' });
        }
      }
    });
  },

  openUpgradeModal() {
    const t = this.data.tenant || {};
    const st = this.data.tenantStatus || {};
    const auth = this.data.auth || {};
    if (auth.byPlatform) {
      wx.showModal({
        title: '平台代管 · 转正续费',
        content: `当前工作室「${t.studioName || ''}」${st.isTrial ? `处于体验期（剩余 ${st.daysLeft || 0} 天）` : `到期日 ${t.expireTime || ''}`}，是否前往平台总控台立即办理转正/续费？`,
        confirmText: '去总控台',
        confirmColor: '#8D6238',
        success: (res) => {
          if (res.confirm) wx.navigateTo({ url: '/pages/platform/platform' });
        }
      });
      return;
    }
    const orderText = `【正式版订购申请】\n工作室：${t.studioName || ''}\n工作室ID：${t.tenantId || ''}\n当前到期：${t.expireTime || ''}\n意向套餐：标准独立品牌版（¥2,980/年）`;
    wx.showModal({
      title: '订购正式版 · 升级工作室',
      content: `${st.isTrial ? `当前体验期剩余 ${st.daysLeft || 0} 天（${t.expireTime || ''} 到期）。` : `当前到期日 ${t.expireTime || ''}。`}\n\n正式版套餐：\n• 标准独立品牌版：¥2,980/年\n• 旗舰私董交付版：¥5,980/年\n\n升级后永久保留当前装修、宣传单、案例与学员数据。点击下方按钮复制订购信息，添加平台顾问微信 zhenyan_advisory 极速开通。`,
      confirmText: '复制订购信息',
      cancelText: '稍后再说',
      confirmColor: '#8D6238',
      success: (res) => {
        if (res.confirm) {
          wx.setClipboardData({
            data: orderText,
            success: () => {
              wx.showToast({ title: '已复制，请发给顾问微信 zhenyan_advisory', icon: 'none', duration: 2800 });
            }
          });
        }
      }
    });
  }
});
