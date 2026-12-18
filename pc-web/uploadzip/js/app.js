// pc-web/js/app.js
// 果石空间多导师 SaaS 平台 PC 端主控制器
(function () {
  const WF = window.YZWorkflow;
  const API = window.YZApi;
  const PRODUCTION_MODE = !!(API && typeof API.isProductionMode === 'function' && API.isProductionMode()); // 正式公网发布时在 pc-web/js/api.js 顶部设为 true
  const PORTAL_SCOPE = (API && typeof API.getPortalScope === 'function')
    ? API.getPortalScope()
    : (window.__PORTAL_MODE__ === 'platform' ? 'platform' : 'studio');

  const state = {
    loginType: PORTAL_SCOPE, // 'studio' | 'platform'（由当前入口页锁定）
    inspectTenantId: '', // 平台超管巡检某工作室时非空
    studioModule: 'service', // 'acquisition' | 'service'
    view: PORTAL_SCOPE === 'platform' ? 'platform_overview' : 'studio_dashboard',
    platformData: { user: null, tenants: [], archivedTenants: [], statusCounts: null, totalProjects: 0, totalPaid: 0 },
    platformStatusFilter: 'all', // 'all' | 'trial' | 'active' | 'expired' | 'frozen' | 'archived'
    studioData: {
      user: null, tenant: null, brandConfig: {}, brochureConfig: null, siteConfig: null, caseTags: [],
      projects: [], staffUsers: [], clientPasswords: {},
      visitorStats: { totalVisitors: 0, totalViews: 0, totalShares: 0, totalLeads: 0 }, visitors: [],
      products: [], circles: [], leadMagnets: [], dispatchLinks: [], homeworks: [], leadSubmissions: [], libraryDocs: [], cases: [], orders: []
    },
    boardStepFilter: 0,
    boardSearch: '',
    selectedProjectId: '',
    cockpitSearch: '',
    cockpitSubTab: 'pipeline',
    cockpitTaskFilter: 'all',
    expandedModules: { mod_01: true, mod_02: true, mod_03: true },
    scriptSearch: '',
    scriptStudentId: '',
    // 服务模块状态
    svcMgmtTab: 'active', // 'active' | 'completed' | 'all'
    svcMgmtProductFilter: '',
    svcMgmtSearch: '',
    svcMgmtOwner: '',
    svcMgmtStar: '',
    svcMgmtStep: 0,
    svcProductTab: 'online', // 'online' | 'offline'
    svcProductViewMode: 'card', // 'card' | 'table'
    svcProductSearch: '',
    designProductId: '',
    designDraft: null,
    designStageId: '',
    designNodeId: '',
    svcCircleTab: 'mine', // 'mine' | 'all'
    svcCircleStatus: 'active', // 'active' | 'stopped' | 'all'
    svcCircleSearch: '',
    svcOrderTab: 'all', // 'all' | 'pending' | 'partial' | 'paid' | 'refunded' | 'cancelled'
    svcOrderProduct: '',
    svcOrderChannel: '',
    svcOrderRange: 'all', // 'all' | '7d' | '30d' | 'month'
    svcOrderSearch: '',
    // 获客模块状态（无分销）
    acqSiteTopTab: 'content', // 'content' | 'skin'
    acqSiteSubTab: 'home', // 'home' | 'cases' | 'learn' | 'mine'
    acqSiteSelectedSection: 'hero', // 'hero' | 'companyIntro' | 'brochure' | 'serviceCompare' | 'mentorCard' | 'ctaBanner'
    acqSiteSelectedMineSection: 'mineAuth', // 'mineAuth' | 'mineProfile' | 'mineMenu' | 'mineFaq'
    acqSiteCaseSort: 'recommend', // 'recommend' | 'latest'
    acqSiteCaseSearchOpen: false,
    acqSiteCaseSearchType: 'content', // 'content' | 'nickname'
    acqSiteCaseSearchKw: '',
    acqSiteCaseClientDetailId: '',
    acqSiteLearnSubTab: 'study', // 'study' | 'circle'
    acqSiteLearnPreviewMode: 'empty', // 'empty' | 'owned'
    acqSiteCirclePreviewMode: 'joined', // 'joined' | 'empty'
    acqSiteLearnPriceFilter: 'all', // 'all' | 'free' | 'paid'
    acqSiteLearnSubPage: '', // '' | 'productDetail' | 'productHall' | 'circleCenter'
    acqSiteLearnDetailProductId: '',
    acqSiteDirty: false,
    acqSiteDraft: null,
    acqSurveySearch: '',
    acqSurveyStatus: '',
    acqSurveyType: '',
    acqEvalSearch: '',
    acqEvalStatus: '',
    acqCourseSearch: '',
    acqLinkSearch: '',
    acqLinkEnabled: '',
    acqLinkTargetType: '',
    acqLinkPlatform: '',
    acqLinkOwner: '',
    acqCaseSearch: '',
    acqCaseTag: '',
    acqCaseProduct: ''
  };

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    const box = document.getElementById('toastBox');
    box.textContent = msg;
    box.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => box.classList.add('hidden'), 2600);
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(successMsg || '已复制'),
        () => fallbackCopy(text, successMsg)
      );
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(successMsg || '已复制');
    } catch (e) {
      showToast('复制失败，请手动复制');
    }
    document.body.removeChild(ta);
  }

  function statusBadgeHtml(st) {
    if (st === 'done') return '<span class="badge badge-done">已完成</span>';
    if (st === 'in_progress') return '<span class="badge badge-progress">进行中</span>';
    return '<span class="badge badge-pending">待开始</span>';
  }

  function isPlatformConsoleActive() {
    const sess = API.getSession();
    return sess && sess.user && sess.user.role === 'platform' && !state.inspectTenantId;
  }

  function getActiveTenantId() {
    const sess = API.getSession();
    if (!sess || !sess.user) return '';
    return sess.user.role === 'platform' ? state.inspectTenantId : sess.user.tenantId;
  }

  function canManageCurrentStudio() {
    const sess = API.getSession();
    const user = (sess && sess.user) || {};
    return user.role === 'platform' || user.role === 'tenant_owner';
  }

  async function confirmAndDeleteProject(proj) {
    if (!proj) return;
    if (!confirm('确认永久删除学员【' + proj.name + '】（' + proj.phone + '）的全部档案、1V1咨询记录、12板块进度与交付文档吗？此操作不可撤销。')) {
      return;
    }
    try {
      await API.deleteProject(getActiveTenantId(), proj.id);
      if (state.selectedProjectId === proj.id) state.selectedProjectId = '';
      if (state.scriptStudentId === proj.id) state.scriptStudentId = '';
      await refreshCurrentPortal(true);
      showToast('已删除学员档案：' + proj.name);
    } catch (err) {
      showToast((err && err.message) || '删除失败');
    }
  }

  function ensureProjectStructure(p) {
    if (!p) return p;
    if (!Array.isArray(p.campPipeline) || p.campPipeline.length === 0) {
      p.campPipeline = WF.createInitialCampPipeline();
    }
    if (!p.cockpitProgress || typeof p.cockpitProgress !== 'object') {
      p.cockpitProgress = WF.createInitialCockpitProgress();
    }
    return p;
  }

  function getSelectedProject() {
    const list = state.studioData.projects || [];
    if (!list.length) return null;
    const hit = list.find(p => p.id === state.selectedProjectId);
    if (hit) return hit;
    state.selectedProjectId = list[0].id;
    return list[0];
  }

  function syncModeBadges() {
    const isCloud = API.getMode() === 'cloud';
    const pInfo = API.getProxyInfo ? API.getProxyInfo() : {};
    const canSwitchCloud = !isCloud && ((pInfo && pInfo.configured && pInfo.saasReady) || !!API.getCloudUrl());
    const text = isCloud
      ? (API.isUsingLocalProxy() ? '☁️ 微信云开发已互通 (官方代理)' : '☁️ 微信云开发实时互通')
      : (canSwitchCloud ? '🧪 本地演示模式（未同步手机 · 点击切云端）' : '🧪 本地多租户演示模式');
    ['loginModeBadge', 'topbarModeBadge'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = text;
      el.className = 'mode-pill ' + (isCloud ? 'cloud' : 'demo');
      if (id === 'topbarModeBadge') {
        el.style.cursor = canSwitchCloud ? 'pointer' : '';
        el.title = canSwitchCloud ? '当前处于本地演示模式，修改不会同步到手机。点击切换至微信云开发实时互通' : '';
        if (!el._demoSwitchBound) {
          el._demoSwitchBound = true;
          el.addEventListener('click', () => {
            const pNow = API.getProxyInfo ? API.getProxyInfo() : {};
            const readyNow = API.getMode() !== 'cloud' && ((pNow && pNow.configured && pNow.saasReady) || !!API.getCloudUrl());
            if (!readyNow) return;
            if (confirm('当前处于本地演示模式，修改不会同步到手机。是否立即切回微信云开发实时互通并重新登录？')) {
              API.setForceDemo(false);
              API.logout();
              enterLoginScreen();
            }
          });
        }
      }
    });
  }

  function enterLoginScreen() {
    state.inspectTenantId = '';
    document.title = PORTAL_SCOPE === 'platform' ? '果石空间 · 平台总控中心' : '导师工作室管理与交付平台';
    document.getElementById('loginView').classList.remove('hidden');
    document.getElementById('appShell').classList.add('hidden');
    // 清空上一登录态残留的壳层与主内容，避免切换账号登录时闪现旧角色页面
    const navEl = document.getElementById('sidebarNav');
    if (navEl) navEl.innerHTML = '';
    const mainEl = document.getElementById('mainAppContent');
    if (mainEl) mainEl.innerHTML = '';
    const railEl = document.getElementById('primaryRail');
    if (railEl) { railEl.innerHTML = ''; railEl.classList.add('hidden'); }
    const inspectEl = document.getElementById('inspectBanner');
    if (inspectEl) inspectEl.classList.add('hidden');
    const sidebarEl = document.querySelector('.sidebar');
    if (sidebarEl) sidebarEl.classList.remove('studio-sub-sidebar');
    const titleEl = document.getElementById('topbarTitle');
    if (titleEl) titleEl.textContent = '';
    const sbTitle = document.getElementById('sbBrandTitle');
    if (sbTitle) sbTitle.textContent = '';
    const sbSub = document.getElementById('sbBrandSub');
    if (sbSub) sbSub.textContent = '';
    const ud = document.getElementById('topbarUserDropdown');
    if (ud) ud.classList.add('hidden');
    const umWrap = document.getElementById('topbarUserMenuWrap');
    if (umWrap) umWrap.classList.remove('open');
    const qPhone = new URLSearchParams(window.location.search).get('phone');
    const userInput = document.getElementById('loginUsername');
    if (qPhone && userInput && !userInput.value) {
      const studioTab = document.querySelector('#loginRoleTabs .lr-tab[data-type="studio"]');
      if (studioTab) studioTab.click();
      userInput.value = qPhone;
    }
    if (PRODUCTION_MODE) {
      const demoRow = document.getElementById('demoFillRow');
      if (demoRow) demoRow.classList.add('hidden');
      const cloudBox = document.querySelector('.login-cloud-box');
      if (cloudBox) cloudBox.classList.add('hidden');
    }
    const urlInput = document.getElementById('loginCloudUrl');
    urlInput.value = API.getCloudUrl();
    const updateLoginHint = () => {
      syncModeBadges();
      urlInput.placeholder = API.isUsingLocalProxy()
        ? '已自动启用官方代理 (/api/cloud)，无需手动填写'
        : '留空自动使用官方代理或演示模式；填入 https://.../consultApi 可直连';
      const pInfo = API.getProxyInfo();
      const noticeEl = document.getElementById('loginCloudNotice');
      if (noticeEl) {
        if (!API.getCloudUrl() && pInfo.configured && !pInfo.saasReady && pInfo.mismatchReason) {
          noticeEl.textContent = pInfo.mismatchReason;
          noticeEl.classList.remove('hidden');
        } else {
          noticeEl.textContent = '';
          noticeEl.classList.add('hidden');
        }
      }
      const toggleBtn = document.getElementById('btnToggleDemoMode');
      if (toggleBtn) {
        if ((pInfo.configured && pInfo.saasReady) || API.getCloudUrl()) {
          toggleBtn.classList.remove('hidden');
          toggleBtn.textContent = API.isForceDemo() ? '切回微信云开发实时互通' : '暂时切到本地多租户演示模式';
        } else {
          toggleBtn.classList.add('hidden');
        }
      }
    };
    updateLoginHint();
    API.detectLocalProxy().then(updateLoginHint);
    if (PORTAL_SCOPE === 'studio' && document.getElementById('studioLoginMethodTabs')) {
      const qPhoneNow = new URLSearchParams(window.location.search).get('phone');
      const preferMethod = (API.getMode() === 'cloud' && !qPhoneNow) ? 'qr' : 'password';
      switchStudioLoginMethod(preferMethod);
    }
  }

  let qrLoginPollTimer = null;
  let qrLoginActiveTicket = '';
  let qrLoginSessionSeq = 0;

  function stopQrLoginPolling() {
    if (qrLoginPollTimer) {
      clearInterval(qrLoginPollTimer);
      qrLoginPollTimer = null;
    }
    qrLoginActiveTicket = '';
  }

  function switchStudioLoginMethod(method) {
    const qrPanel = document.getElementById('loginQrPanel');
    const passPanel = document.getElementById('loginPassPanel');
    if (!qrPanel || !passPanel) return;
    const target = method === 'password' ? 'password' : 'qr';
    document.querySelectorAll('#studioLoginMethodTabs .lr-tab').forEach(t => {
      t.classList.toggle('active', t.dataset.method === target);
    });
    qrPanel.classList.toggle('hidden', target !== 'qr');
    passPanel.classList.toggle('hidden', target !== 'password');
    if (target === 'qr') {
      startQrLoginSession();
    } else {
      stopQrLoginPolling();
    }
  }

  async function startQrLoginSession() {
    if (PORTAL_SCOPE !== 'studio') return;
    const qrImg = document.getElementById('loginQrImg');
    const qrState = document.getElementById('loginQrState');
    const qrOverlay = document.getElementById('loginQrOverlay');
    const qrOverlayText = document.getElementById('loginQrOverlayText');
    const qrHint = document.getElementById('loginQrHint');
    if (!qrImg || !qrState || !qrOverlay) return;

    stopQrLoginPolling();
    const mySeq = ++qrLoginSessionSeq;
    qrImg.classList.add('hidden');
    qrOverlay.classList.add('hidden');
    qrState.classList.remove('hidden');
    qrState.textContent = '正在生成微信登录码...';
    if (qrHint) qrHint.textContent = '请使用开通工作室的微信「扫一扫」确认登录';

    const envSelect = document.getElementById('loginQrEnvSelect');
    const envVersion = (envSelect && envSelect.value) || 'trial';
    const res = await API.createQrLogin(envVersion);
    if (mySeq !== qrLoginSessionSeq) return;

    if (!res || !res.ok || !res.qrBase64 || !res.ticket) {
      qrState.textContent = (res && res.msg) || '生成微信登录码失败，请点击下方刷新或改用账号密码登录';
      return;
    }

    qrLoginActiveTicket = res.ticket;
    qrImg.src = res.qrBase64;
    qrImg.classList.remove('hidden');
    qrState.classList.add('hidden');

    let pollingBusy = false;
    qrLoginPollTimer = setInterval(async () => {
      if (pollingBusy || !qrLoginActiveTicket || mySeq !== qrLoginSessionSeq) return;
      const loginView = document.getElementById('loginView');
      if (!loginView || loginView.classList.contains('hidden')) {
        stopQrLoginPolling();
        return;
      }
      pollingBusy = true;
      try {
        const pollRes = await API.pollQrLogin(qrLoginActiveTicket);
        if (mySeq !== qrLoginSessionSeq) return;
        if (!pollRes || !pollRes.ok) return;

        if (pollRes.status === 'scanned') {
          if (qrOverlayText) qrOverlayText.textContent = '已在微信扫码，请在手机端点击确认登录';
          qrOverlay.classList.remove('hidden');
          const refreshBtn = document.getElementById('btnQrRefresh');
          if (refreshBtn) refreshBtn.classList.add('hidden');
          if (qrHint) qrHint.textContent = '等待手机微信确认中...';
        } else if (pollRes.status === 'confirmed') {
          stopQrLoginPolling();
          if (qrOverlayText) qrOverlayText.textContent = '授权成功，正在进入导师工作台...';
          qrOverlay.classList.remove('hidden');
          const refreshBtn = document.getElementById('btnQrRefresh');
          if (refreshBtn) refreshBtn.classList.add('hidden');
          state.inspectTenantId = '';
          await enterMainApp();
        } else if (pollRes.status === 'expired' || pollRes.status === 'cancelled') {
          stopQrLoginPolling();
          if (qrOverlayText) {
            qrOverlayText.textContent = pollRes.status === 'cancelled' ? '已在手机端取消登录' : '二维码已过期';
          }
          qrOverlay.classList.remove('hidden');
          const refreshBtn = document.getElementById('btnQrRefresh');
          if (refreshBtn) refreshBtn.classList.remove('hidden');
        }
      } finally {
        pollingBusy = false;
      }
    }, 2000);
  }

  const ACQ_VIEWS = ['acq_site', 'acq_surveys', 'acq_evaluations', 'acq_courses', 'acq_links', 'radar', 'acq_cases_pending', 'acq_cases_all', 'acq_case_tags'];
  const SVC_VIEWS = ['studio_dashboard', 'svc_management', 'svc_orders', 'svc_contracts', 'cockpit', 'scripts', 'svc_products', 'svc_product_design', 'svc_library', 'svc_circles', 'board'];
  const SHARED_STUDIO_VIEWS = ['basic_info', 'accounts', 'billing', 'settings'];

  async function enterMainApp() {
    stopQrLoginPolling();
    syncModeBadges();
    const sess = API.getSession();
    if (PORTAL_SCOPE === 'platform') {
      if (!sess || !sess.user || sess.user.role !== 'platform') {
        enterLoginScreen();
        return;
      }
      if (!state.inspectTenantId) {
        state.view = 'platform_overview';
      }
    } else {
      state.inspectTenantId = '';
      if (!sess || !sess.user || sess.user.role === 'platform') {
        enterLoginScreen();
        return;
      }
      if (![...ACQ_VIEWS, ...SVC_VIEWS, ...SHARED_STUDIO_VIEWS].includes(state.view)) {
        state.studioModule = 'service';
        state.view = 'studio_dashboard';
      }
    }
    const ok = await refreshCurrentPortal(true);
    if (ok) {
      document.getElementById('loginView').classList.add('hidden');
      document.getElementById('appShell').classList.remove('hidden');
    }
  }

  async function refreshCurrentPortal(silent) {
    try {
      if (isPlatformConsoleActive()) {
        state.platformData = await API.loadPlatformOverview();
      } else {
        const res = await API.loadStudioDashboard(getActiveTenantId());
        res.projects = (res.projects || []).map(ensureProjectStructure);
        state.studioData = res;
        state.acqSiteDraft = null;
        state.acqSiteDirty = false;
        if (res.projects.length > 0 && !res.projects.some(p => p.id === state.selectedProjectId)) {
          state.selectedProjectId = res.projects[0].id;
        }
        if (res.projects.length > 0 && !res.projects.some(p => p.id === state.scriptStudentId)) {
          state.scriptStudentId = res.projects[0].id;
        }
      }
      renderShell();
      if (!silent) showToast('云端与当前视图数据已同步');
      return true;
    } catch (err) {
      if (err && err.code === 401) {
        enterLoginScreen();
        showToast(err.msg || '请重新登录');
        return false;
      }
      showToast(err.message || '加载失败');
      return false;
    }
  }

  function renderShell() {
    const sess = API.getSession();
    const user = (sess && sess.user) || {};
    const platformMode = isPlatformConsoleActive();
    const tenant = state.studioData.tenant || {};

    const userNameEl = document.getElementById('topbarUserName');
    const userAvatarEl = document.getElementById('topbarUserAvatar');
    const billingMenuEl = document.getElementById('udItemBilling');
    const siteCfg = (state.studioData && state.studioData.siteConfig) || {};
    const brandCfg = (state.studioData && state.studioData.brandConfig) || {};
    const displayUserName = user.name || (!platformMode && tenant.mentorName) || '未登录';
    const avatarUrl = !platformMode ? (siteCfg.mentorAvatar || brandCfg.avatarUrl || tenant.avatar || '') : '';
    if (userNameEl) {
      userNameEl.textContent = displayUserName;
    } else {
      const chipEl = document.getElementById('topbarUserChip');
      if (chipEl) chipEl.textContent = user.name ? `${user.name} · ${user.title || ''}` : '未登录';
    }
    if (userAvatarEl) {
      const initial = String(displayUserName).trim().slice(0, 1) || '导';
      userAvatarEl.innerHTML = avatarUrl
        ? `<img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(displayUserName)}" />`
        : escapeHtml(initial);
    }
    if (billingMenuEl) {
      billingMenuEl.classList.toggle('hidden', platformMode);
    }
    const resolvedStudioName = String(siteCfg.navTitle || brandCfg.navTitle || tenant.studioName || '导师工作室').trim();
    document.getElementById('sbBrandTitle').textContent = platformMode ? '果 石 空 间' : resolvedStudioName;
    document.getElementById('sbBrandSub').textContent = platformMode ? 'SaaS 平台总控中心' : '一导师一独立交付后台';
    document.title = platformMode ? '果石空间 · 平台总控中心' : `${resolvedStudioName} · 导师工作台`;

    const inspectBanner = document.getElementById('inspectBanner');
    if (user.role === 'platform' && state.inspectTenantId) {
      inspectBanner.classList.remove('hidden');
      document.getElementById('inspectBannerText').textContent = `当前正以【平台超管】视角巡检工作室：${resolvedStudioName || state.inspectTenantId}（主理人：${tenant.mentorName || ''}）`;
    } else {
      inspectBanner.classList.add('hidden');
    }

    const navEl = document.getElementById('sidebarNav');
    const primaryBtn = document.getElementById('btnTopbarPrimary');
    const primaryRail = document.getElementById('primaryRail');
    const sidebarEl = document.querySelector('.sidebar');

    if (platformMode) {
      if (primaryRail) primaryRail.classList.add('hidden');
      if (sidebarEl) sidebarEl.classList.remove('studio-sub-sidebar');
      const tenantsCount = (state.platformData.tenants || []).length;
      navEl.innerHTML = `
        <div class="nav-item ${state.view === 'platform_overview' ? 'active' : ''}" data-view="platform_overview">
          <span>🏛️ 入驻工作室总览</span><span class="nav-count">${tenantsCount}</span>
        </div>
        <div class="nav-item ${state.view === 'platform_monitor' ? 'active' : ''}" data-view="platform_monitor">
          <span>📊 数据监控</span>
        </div>
        <div class="nav-item ${state.view === 'platform_invites' ? 'active' : ''}" data-view="platform_invites">
          <span>🎫 销售发码入驻</span>
        </div>
        <div class="nav-item ${state.view === 'platform_templates' ? 'active' : ''}" data-view="platform_templates">
          <span>📚 标准交付母版库</span>
        </div>
        <div class="nav-item ${state.view === 'platform_contracts' ? 'active' : ''}" data-view="platform_contracts">
          <span>✍️ 平台电子合同</span>
        </div>
        <div class="nav-item ${state.view === 'settings' ? 'active' : ''}" data-view="settings">
          <span>☁️ 云开发连接设置</span>
        </div>
      `;
      primaryBtn.classList.remove('hidden');
      if (state.view === 'platform_contracts') {
        primaryBtn.textContent = '+ 发起平台合同';
        primaryBtn.onclick = () => openPlatformCreateContractModal();
      } else {
        primaryBtn.textContent = '+ 开通新工作室';
        primaryBtn.onclick = openCreateTenantModal;
      }
      const titleMap = {
        platform_overview: '果石空间 · 平台总控台大盘',
        platform_monitor: '果石空间 · 全平台数据监控中心',
        platform_invites: '销售邀请码与导师扫码入驻海报',
        platform_templates: '平台标准交付流程母版（10步运营 + 12大板块）',
        platform_contracts: '果石空间 · 平台电子合同管理',
        settings: '微信云开发连接与部署设置'
      };
      document.getElementById('topbarTitle').textContent = titleMap[state.view] || '平台总控台';
    } else {
      if (ACQ_VIEWS.includes(state.view)) state.studioModule = 'acquisition';
      else if (SVC_VIEWS.includes(state.view)) state.studioModule = 'service';
      else if (SHARED_STUDIO_VIEWS.includes(state.view)) state.studioModule = 'config';

      if (sidebarEl) sidebarEl.classList.add('studio-sub-sidebar');
      if (primaryRail) {
        const railSvg = {
          acq: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="2.5"/></svg>',
          svc: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
          cfg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.42 1.1H21a2 2 0 1 1 0 4h-.09c-.65.08-1.16.5-1.51 1.1z"/></svg>'
        };
        primaryRail.classList.remove('hidden');
        primaryRail.innerHTML = `
          <div class="pr-logo" title="果石空间"><img src="./assets/guoshi-logo.png" alt="果石空间" class="pr-logo-img" /></div>
          <div class="pr-list">
            <button type="button" class="pr-btn ${state.studioModule === 'acquisition' ? 'active' : ''}" data-module="acquisition">
              ${railSvg.acq}<span>获客</span>
            </button>
            <button type="button" class="pr-btn ${state.studioModule === 'service' ? 'active' : ''}" data-module="service">
              ${railSvg.svc}<span>服务</span>
            </button>
          </div>
          <div class="pr-footer">
            <button type="button" class="pr-btn ${state.studioModule === 'config' ? 'active' : ''}" data-module="config">
              ${railSvg.cfg}<span>配置</span>
            </button>
          </div>
        `;
        primaryRail.querySelectorAll('.pr-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const mod = btn.dataset.module;
            state.studioModule = mod;
            if (mod === 'acquisition') {
              if (!ACQ_VIEWS.includes(state.view)) state.view = 'acq_site';
            } else if (mod === 'service') {
              if (!SVC_VIEWS.includes(state.view)) state.view = 'svc_management';
            } else {
              if (!SHARED_STUDIO_VIEWS.includes(state.view)) state.view = 'basic_info';
            }
            renderShell();
          });
        });
      }

      const projects = state.studioData.projects || [];
      const activeSvcCount = projects.filter(p => (p.serviceStatus || (Number(p.currentStep) === 5 ? 'completed' : 'active')) !== 'completed').length;
      const onlineProdCount = (state.studioData.products || []).filter(p => p.status === 'online').length;
      const libraryCount = (state.studioData.libraryDocs || []).filter(d => d && d.nodeType !== 'folder').length;
      const activeCircleCount = (state.studioData.circles || []).filter(c => c.status === 'active').length;
      const pendingCaseCount = (state.studioData.cases || []).filter(c => c.status === 'pending').length;
      const pendingOrderCount = (state.studioData.orders || []).filter(o => o.status === 'pending' || o.status === 'partial').length;

      if (state.studioModule === 'acquisition') {
        navEl.innerHTML = `
          <div class="nav-group-label">展示</div>
          <div class="nav-item ${state.view === 'acq_site' ? 'active' : ''}" data-view="acq_site">
            <span>🏠 官网</span>
          </div>
          <div class="nav-group-label">引流品</div>
          <div class="nav-item ${state.view === 'acq_surveys' ? 'active' : ''}" data-view="acq_surveys">
            <span>📝 问卷</span>
          </div>
          <div class="nav-item ${state.view === 'acq_evaluations' ? 'active' : ''}" data-view="acq_evaluations">
            <span>🧪 测评</span>
          </div>
          <div class="nav-item ${state.view === 'acq_courses' ? 'active' : ''}" data-view="acq_courses">
            <span>🎓 课程</span>
          </div>
          <div class="nav-group-label">分享</div>
          <div class="nav-item ${state.view === 'acq_links' ? 'active' : ''}" data-view="acq_links">
            <span>🔗 链接管理</span>
          </div>
          <div class="nav-item ${state.view === 'radar' ? 'active' : ''}" data-view="radar">
            <span>📡 获客雷达</span>
          </div>
          <div class="nav-group-label">案例库</div>
          <div class="nav-item ${state.view === 'acq_cases_pending' ? 'active' : ''}" data-view="acq_cases_pending">
            <span>⏳ 待审核</span>${pendingCaseCount > 0 ? `<span class="nav-count">${pendingCaseCount}</span>` : ''}
          </div>
          <div class="nav-item ${state.view === 'acq_cases_all' ? 'active' : ''}" data-view="acq_cases_all">
            <span>🏆 全部案例</span>
          </div>
          <div class="nav-item ${state.view === 'acq_case_tags' ? 'active' : ''}" data-view="acq_case_tags">
            <span>🏷️ 标签设置</span>
          </div>
        `;
      } else if (state.studioModule === 'service') {
        const dashTodoCount = projects.reduce((sum, p) => sum + (p.sessions || []).filter(s => (s.clientFeedback || s.clientRating > 0) && !s.consultantReply).length, 0)
          + (state.studioData.homeworks || []).filter(h => h && (h.status === 'submitted' || h.status === 'pending')).length;
        navEl.innerHTML = `
          <div class="nav-group-label">经营概览</div>
          <div class="nav-item ${state.view === 'studio_dashboard' ? 'active' : ''}" data-view="studio_dashboard">
            <span>📊 经营看板</span>${dashTodoCount > 0 ? `<span class="nav-count">${dashTodoCount}</span>` : ''}
          </div>
          <div class="nav-group-label">业务处理</div>
          <div class="nav-item ${state.view === 'svc_management' ? 'active' : ''}" data-view="svc_management">
            <span>📋 服务管理</span><span class="nav-count">${activeSvcCount}</span>
          </div>
          <div class="nav-item ${state.view === 'svc_orders' ? 'active' : ''}" data-view="svc_orders">
            <span>🧾 订单管理</span>${pendingOrderCount > 0 ? `<span class="nav-count">${pendingOrderCount}</span>` : ''}
          </div>
          <div class="nav-item ${state.view === 'svc_contracts' ? 'active' : ''}" data-view="svc_contracts">
            <span>✍️ 电子合同</span>
          </div>
          <div class="nav-item ${state.view === 'cockpit' ? 'active' : ''}" data-view="cockpit">
            <span>🧭 学员陪跑驾驶舱</span>
          </div>
          <div class="nav-item ${state.view === 'scripts' ? 'active' : ''}" data-view="scripts">
            <span>💬 话术与 SOP 库</span>
          </div>
          <div class="nav-group-label">服务内容</div>
          <div class="nav-item ${(state.view === 'svc_products' || state.view === 'svc_product_design') ? 'active' : ''}" data-view="svc_products">
            <span>📦 产品管理</span><span class="nav-count">${onlineProdCount}</span>
          </div>
          <div class="nav-item ${state.view === 'svc_library' ? 'active' : ''}" data-view="svc_library">
            <span>📂 公共资料库</span><span class="nav-count">${libraryCount}</span>
          </div>
          <div class="nav-group-label">运营服务</div>
          <div class="nav-item ${state.view === 'svc_circles' ? 'active' : ''}" data-view="svc_circles">
            <span>🌐 圈子运营</span><span class="nav-count">${activeCircleCount}</span>
          </div>
        `;
      } else {
        navEl.innerHTML = `
          <div class="nav-group-label">工作台设置</div>
          <div class="nav-item ${state.view === 'basic_info' ? 'active' : ''}" data-view="basic_info">
            <span>🏢 基本信息</span>
          </div>
          <div class="nav-item ${state.view === 'accounts' ? 'active' : ''}" data-view="accounts">
            <span>🔐 助教与学员账号</span>
          </div>
          <div class="nav-item ${state.view === 'billing' ? 'active' : ''}" data-view="billing">
            <span>💎 服务续费</span>
          </div>
          ${user.role === 'platform' ? `
            <div class="nav-item ${state.view === 'settings' ? 'active' : ''}" data-view="settings">
              <span>☁️ 云开发连接设置</span>
            </div>
          ` : ''}
        `;
      }

      const titleMap = {
        studio_dashboard: '服务 › 经营概览 › 工作室经营看板',
        svc_management: '服务 › 业务处理 › 服务管理',
        svc_orders: '服务 › 业务处理 › 订单管理',
        svc_contracts: '服务 › 业务处理 › 电子合同',
        cockpit: '服务 › 业务处理 › 学员陪跑驾驶舱',
        scripts: '服务 › 业务处理 › 话术与 SOP 库',
        svc_products: '服务 › 服务内容 › 产品管理',
        svc_product_design: '服务 › 服务内容 › 产品设计器',
        svc_library: '服务 › 服务内容 › 公共资料库',
        svc_circles: '服务 › 运营服务 › 圈子运营',
        acq_site: '获客 › 展示 › 官网',
        acq_surveys: '获客 › 引流品 › 问卷',
        acq_evaluations: '获客 › 引流品 › 测评',
        acq_courses: '获客 › 引流品 › 课程',
        acq_links: '获客 › 分享 › 链接管理',
        radar: '获客 › 分享 › 获客雷达',
        acq_cases_pending: '获客 › 案例库 › 待审核',
        acq_cases_all: '获客 › 案例库 › 全部案例',
        acq_case_tags: '获客 › 案例库 › 标签设置',
        basic_info: '配置 › 工作台设置 › 基本信息',
        accounts: '配置 › 工作台设置 › 助教与学员账号',
        billing: '配置 › 工作台设置 › 服务续费与订单',
        settings: '配置 › 工作台设置 › 云开发连接设置'
      };
      const fullTitle = titleMap[state.view] || '工作室工作台';
      document.getElementById('topbarTitle').textContent = fullTitle;
      const currentModuleName = String(fullTitle).split('›').pop().trim() || '工作台';
      document.title = `${resolvedStudioName} · ${currentModuleName}`;

      primaryBtn.classList.add('hidden');
      primaryBtn.onclick = null;
      if (['studio_dashboard', 'svc_management', 'cockpit', 'board'].includes(state.view)) {
        primaryBtn.classList.remove('hidden');
        primaryBtn.textContent = '+ 新建学员建档';
        primaryBtn.onclick = openNewStudentModal;
      } else if (state.view === 'svc_orders' && window.YZService) {
        primaryBtn.classList.remove('hidden');
        primaryBtn.textContent = '+ 录入线下订单';
        primaryBtn.onclick = () => window.YZService.openOrderModal(null, moduleCtx());
      } else if (state.view === 'svc_products' && window.YZService) {
        primaryBtn.classList.remove('hidden');
        primaryBtn.textContent = '+ 新建产品';
        primaryBtn.onclick = () => window.YZService.openProductModal(null, moduleCtx());
      } else if (state.view === 'svc_library' && window.YZService) {
        primaryBtn.classList.remove('hidden');
        primaryBtn.textContent = '+ 上传文档到资料库';
        primaryBtn.onclick = () => window.YZService.openLibraryUploadModal(null, moduleCtx());
      } else if (state.view === 'svc_circles' && window.YZService) {
        primaryBtn.classList.remove('hidden');
        primaryBtn.textContent = '+ 新建圈子';
        primaryBtn.onclick = () => window.YZService.openCircleModal(null, moduleCtx());
      } else if (state.view === 'acq_surveys' && window.YZAcquisition) {
        primaryBtn.classList.remove('hidden');
        primaryBtn.textContent = '+ 新建问卷';
        primaryBtn.onclick = () => window.YZAcquisition.openLeadMagnetModal('survey', null, moduleCtx());
      } else if (state.view === 'acq_evaluations' && window.YZAcquisition) {
        primaryBtn.classList.remove('hidden');
        primaryBtn.textContent = '+ 新建测评';
        primaryBtn.onclick = () => window.YZAcquisition.openLeadMagnetModal('evaluation', null, moduleCtx());
      } else if (state.view === 'acq_links' && window.YZAcquisition) {
        primaryBtn.classList.remove('hidden');
        primaryBtn.textContent = '+ 新建投放链接';
        primaryBtn.onclick = () => window.YZAcquisition.openLinkModal(null, moduleCtx());
      } else if (state.view === 'acq_cases_all' && window.YZAcquisition) {
        primaryBtn.classList.remove('hidden');
        primaryBtn.textContent = '+ 新建案例';
        primaryBtn.onclick = () => window.YZAcquisition.openCaseModal(null, moduleCtx());
      }
    }

    navEl.querySelectorAll('.nav-item').forEach(el => {
      el.addEventListener('click', () => {
        state.view = el.dataset.view;
        renderShell();
      });
    });

    const container = document.getElementById('mainAppContent');
    renderStudioTrialBanner(container);
    if (state.view === 'platform_overview') renderPlatformOverview(container);
    else if (state.view === 'platform_monitor') renderPlatformMonitor(container);
    else if (state.view === 'platform_invites') renderPlatformInvites(container);
    else if (state.view === 'platform_templates') renderPlatformTemplates(container);
    else if (state.view === 'platform_contracts') renderPlatformContracts(container);
    else if (state.view === 'studio_dashboard') renderStudioDashboardView(container);
    else if (state.view === 'cockpit') renderCockpitView(container);
    else if (state.view === 'scripts') renderScriptsView(container);
    else if (state.view === 'radar') renderRadarView(container);
    else if (state.view === 'basic_info') renderBasicInfoView(container);
    else if (state.view === 'accounts') renderAccountsView(container);
    else if (state.view === 'billing') renderBillingView(container);
    else if (state.view === 'settings') {
      if (user.role === 'platform') renderSettingsView(container);
      else {
        state.view = 'accounts';
        renderAccountsView(container);
      }
    }
    else if (window.YZService && ['svc_management', 'svc_orders', 'svc_contracts', 'svc_products', 'svc_product_design', 'svc_library', 'svc_circles', 'board'].includes(state.view)) {
      window.YZService.render(state.view === 'board' ? 'svc_management' : state.view, container, moduleCtx());
    } else if (window.YZAcquisition && ACQ_VIEWS.includes(state.view)) {
      window.YZAcquisition.render(state.view, container, moduleCtx());
    } else if (state.view === 'brand' && window.YZAcquisition) {
      window.YZAcquisition.render('acq_site', container, moduleCtx());
    } else {
      renderBoardView(container);
    }
  }

  function moduleCtx() {
    return {
      state,
      API,
      WF,
      escapeHtml,
      showToast,
      copyText,
      openModal,
      closeModal,
      getActiveTenantId,
      canManageCurrentStudio,
      refreshCurrentPortal,
      renderShell,
      openNewStudentModal,
      confirmAndDeleteProject,
      openTenantQrModal,
      openPromoPosterModal,
      replaceProjectInState
    };
  }

  // ==================== 平台视角 1：总控台入驻工作室总览 ====================
  function renderPlatformOverview(container) {
    const tenants = state.platformData.tenants || [];
    const archivedTenants = state.platformData.archivedTenants || [];
    const activeCount = tenants.filter(t => t.statusInfo && t.statusInfo.ok).length;
    const totalPaid = state.platformData.totalPaid || 0;

    const counts = state.platformData.statusCounts || {
      all: tenants.length,
      trial: tenants.filter(t => t.statusInfo && t.statusInfo.stateKey === 'trial').length,
      active: tenants.filter(t => t.statusInfo && t.statusInfo.stateKey === 'active').length,
      expired: tenants.filter(t => t.statusInfo && t.statusInfo.stateKey === 'expired').length,
      frozen: tenants.filter(t => t.statusInfo && t.statusInfo.stateKey === 'frozen').length,
      archived: archivedTenants.length
    };
    const filterKey = state.platformStatusFilter || 'all';
    const isArchivedTab = filterKey === 'archived';
    const displayList = isArchivedTab
      ? archivedTenants
      : (filterKey === 'all'
        ? tenants
        : tenants.filter(t => t.statusInfo && t.statusInfo.stateKey === filterKey));

    const filterTabs = [
      { key: 'all', label: '全部在营', count: counts.all },
      { key: 'trial', label: '体验中', count: counts.trial },
      { key: 'active', label: '正常服务', count: counts.active },
      { key: 'expired', label: '已到期', count: counts.expired },
      { key: 'frozen', label: '已冻结', count: counts.frozen },
      { key: 'archived', label: '🗑️ 已停用归档（回收站）', count: counts.archived, isTrash: true }
    ];

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">入驻导师工作室总数</div>
          <div class="kpi-val">${tenants.length}</div>
          <div class="kpi-sub">正常服务中：${activeCount} 家${archivedTenants.length ? ` · 回收站 ${archivedTenants.length} 家` : ''}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">全平台在营学员总计</div>
          <div class="kpi-val">${state.platformData.totalProjects || 0}</div>
          <div class="kpi-sub">各工作室物理与逻辑双隔离</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">平台累计立项成交额</div>
          <div class="kpi-val">¥${(totalPaid / 10000).toFixed(1)}万</div>
          <div class="kpi-sub">覆盖高客单私董/陪跑全案</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">平台标准交付底座</div>
          <div class="kpi-val">10 + 42</div>
          <div class="kpi-sub">10步运营线 · 12大驾驶舱42节点</div>
        </div>
      </div>

      ${(() => {
        const orders = Array.isArray(state.platformData.upgradeOrders) ? state.platformData.upgradeOrders : [];
        const pendingOrders = orders.filter(o => o.status === 'pending');
        const recentOrders = orders.slice(0, 6);
        if (!recentOrders.length) return '';
        return `
          <div class="card" style="margin-bottom:16px;border:${pendingOrders.length ? '1.5px solid #E2B678' : '1px solid #EFE7DB'};">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
              <div>
                <h3 style="font-size:15px;display:flex;align-items:center;gap:8px;">
                  <span>💳 工作室订购 / 转正核验单</span>
                  ${pendingOrders.length
                    ? `<span class="badge badge-red">${pendingOrders.length} 笔待核验到账</span>`
                    : '<span class="badge badge-done">已全部处理</span>'}
                </h3>
                <div style="font-size:12px;color:#7a6f64;margin-top:2px;">导师扫码付款并提交核验后，请核实收款账单，点击「确认到账并转正」即可自动延期并写入续费流水。</div>
              </div>
            </div>
            <table class="data-table">
              <thead>
                <tr>
                  <th>订单编号 / 提交时间</th>
                  <th>工作室 / 导师</th>
                  <th>订购套餐与周期</th>
                  <th>应付金额 / 方式</th>
                  <th>付款备注</th>
                  <th>状态 / 操作</th>
                </tr>
              </thead>
              <tbody>
                ${recentOrders.map(o => `
                  <tr>
                    <td>
                      <div style="font-weight:700;color:#221D19;">${escapeHtml(o.orderNo || o.id)}</div>
                      <div style="font-size:11px;color:#8c8176;">${escapeHtml(o.createdAt || '')}</div>
                    </td>
                    <td>
                      <div style="font-weight:600;">${escapeHtml(o.studioName || o.tenantId)}</div>
                      <div style="font-size:11px;color:#7a6f64;">${escapeHtml(o.mentorName || '')} ${escapeHtml(o.ownerPhone || '')}</div>
                    </td>
                    <td>${escapeHtml(o.plan || '标准独立品牌版')} · ${o.days || (o.years || 1) * 365}天${o.unitLabel ? `（${escapeHtml(o.unitLabel)}）` : ''}</td>
                    <td>
                      <strong style="color:#B83227;">¥${Number(o.amount || 0).toLocaleString()}</strong>
                      <div style="font-size:11px;color:#7a6f64;">${escapeHtml(o.payChannel || '')}</div>
                    </td>
                    <td style="max-width:180px;font-size:12px;color:#5c5249;">${escapeHtml(o.payerNote || '—')}</td>
                    <td style="vertical-align:middle;">
                      ${o.status === 'pending'
                        ? `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                            <button class="btn btn-primary btn-sm js-approve-order" data-id="${escapeHtml(o.id)}" data-no="${escapeHtml(o.orderNo || '')}" data-studio="${escapeHtml(o.studioName || '')}" data-amount="${escapeHtml(String(o.amount || 0))}">✅ 确认到账并转正</button>
                            <button class="btn btn-outline btn-sm js-reject-order" data-id="${escapeHtml(o.id)}" data-no="${escapeHtml(o.orderNo || '')}">驳回</button>
                          </div>`
                        : (o.status === 'approved'
                          ? `<span class="badge badge-done">已转正</span><div style="font-size:11px;color:#7a6f64;margin-top:2px;">至 ${escapeHtml(o.newExpireTime || '-')}</div>`
                          : `<span class="badge badge-red">已驳回</span><div style="font-size:11px;color:#7a6f64;margin-top:2px;">${escapeHtml(o.reviewRemark || '')}</div>`)}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `;
      })()}

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:12px;flex-wrap:wrap;">
          <div>
            <h3 style="font-size:16px;">入驻导师工作室列表与 SaaS 治理</h3>
            <div style="font-size:12px;color:#7a6f64;">按「体验中 / 正常服务 / 已到期 / 已冻结 / 已停用归档」五态分级治理：冻结用于短期违规或欠费暂停，归档（回收站）用于合作终止留档或清理测试号。</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <button class="btn btn-outline btn-sm" id="btnOverviewBillingCfg">💳 收款码与套餐配置</button>
            <button class="btn btn-primary btn-sm" id="btnOverviewNewTenant">+ 代开新工作室</button>
          </div>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px;padding-bottom:12px;border-bottom:1px solid #EFE7DB;">
          ${filterTabs.map(tab => {
            const active = filterKey === tab.key;
            const style = active
              ? (tab.isTrash
                ? 'background:#B83227;color:#fff;border:1px solid #B83227;font-weight:700;'
                : 'background:#221D19;color:#F8E7C9;border:1px solid #221D19;font-weight:700;')
              : (tab.isTrash
                ? 'background:#FFF6F5;color:#B83227;border:1px solid #F1C9C5;'
                : 'background:#FAF7F2;color:#5C5249;border:1px solid #E7DFD2;');
            return `
              <button type="button" class="js-platform-status-tab" data-status="${tab.key}"
                style="${style}padding:5px 12px;border-radius:999px;font-size:12px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;transition:all .15s;">
                <span>${tab.label}</span>
                <span style="padding:0 6px;border-radius:999px;font-size:11px;background:${active ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.06)'};">${tab.count}</span>
              </button>
            `;
          }).join('')}
        </div>

        ${isArchivedTab ? `
          <div style="margin-bottom:12px;padding:10px 14px;border-radius:10px;background:#FFF8F0;border:1px solid #F0D9B5;font-size:12px;color:#7A5322;line-height:1.6;">
            <strong>回收站（已停用归档）说明：</strong>移入此处的工作室已立即禁止导师/助教登录、从小程序前台隐藏且不计入大盘统计，历史数据完整保留并支持一键<strong>恢复</strong>。为保障财务与交付留档安全，仅 <strong>0 学员且 0 营收的测试工作室</strong>允许「彻底清理」（释放手机号）；有业务数据的工作室默认受留档保护，不可物理删除。
          </div>
        ` : ''}

        ${displayList.length === 0 ? `
          <div style="padding:36px 16px;text-align:center;color:#8C8176;font-size:13px;">
            ${isArchivedTab ? '回收站暂无已停用归档的工作室' : '当前状态筛选下暂无工作室'}
          </div>
        ` : isArchivedTab ? `
          <table class="data-table">
            <thead>
              <tr>
                <th>工作室 / 主理导师</th>
                <th>主账号手机号</th>
                <th>原套餐与到期日</th>
                <th>历史学员 / 营收</th>
                <th>归档时间与原因</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${displayList.map(t => {
                const canPurge = (t.projectCount || 0) === 0 && (Number(t.paidTotal) || 0) === 0;
                return `
                  <tr>
                    <td>
                      <div style="font-weight:700;color:#5C5249;">${escapeHtml(t.studioName)}</div>
                      <div style="font-size:12px;color:#8C8176;">首席导师：${escapeHtml(t.mentorName)} ｜ <code>${escapeHtml(t.tenantId)}</code></div>
                    </td>
                    <td style="color:#6E6359;">${escapeHtml(t.ownerPhone)}</td>
                    <td>
                      <span class="badge" style="background:#F1ECE4;color:#6E6359;">已停用归档</span>
                      <div style="font-size:11px;color:#8C8176;margin-top:3px;">原套餐：${escapeHtml(t.plan || '-')} ｜ 到期：${escapeHtml(t.expireTime || '-')}</div>
                    </td>
                    <td>
                      <strong>${t.projectCount || 0}</strong> 位学员 ｜ ¥${Number(t.paidTotal || 0).toLocaleString()}
                    </td>
                    <td style="max-width:210px;">
                      <div style="font-size:12px;color:#3D352E;">${escapeHtml(t.archiveReason || '停用归档')}</div>
                      <div style="font-size:11px;color:#8C8176;margin-top:2px;">${escapeHtml(t.archivedAt || '')}${t.archivedBy ? ` · ${escapeHtml(t.archivedBy)}` : ''}</div>
                    </td>
                    <td style="vertical-align:middle;">
                      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                        <button class="btn btn-primary btn-sm js-restore-tenant" data-id="${escapeHtml(t.tenantId)}" data-name="${escapeHtml(t.studioName)}">♻️ 恢复</button>
                        ${canPurge
                          ? `<button class="btn btn-outline btn-sm js-purge-tenant" data-id="${escapeHtml(t.tenantId)}" style="color:#B83227;border-color:#E8B4AE;">彻底清理</button>`
                          : '<span class="badge" style="background:#F6F1EA;color:#8C8176;" title="存在学员或营收数据，受留档保护禁止物理删除">🔒 留档保护</span>'}
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        ` : `
          <table class="data-table">
            <thead>
              <tr>
                <th>工作室 / 主理导师</th>
                <th>主账号手机号</th>
                <th>套餐与到期状态</th>
                <th>学员 / 营收统计</th>
                <th>待回复评价</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${displayList.map(t => `
                <tr>
                  <td>
                    <div style="font-weight:700;color:#181411;">${escapeHtml(t.studioName)}</div>
                    ${t.invitedBy && t.invitedBy.salesName ? `<div style="margin-top:3px;"><span class="badge badge-gold" style="font-size:11px;">销售：${escapeHtml(t.invitedBy.salesName)}</span></div>` : ''}
                    <div style="font-size:12px;color:#7a6f64;">首席导师：${escapeHtml(t.mentorName)} ｜ <code>${escapeHtml(t.tenantId)}</code></div>
                  </td>
                  <td>${escapeHtml(t.ownerPhone)}</td>
                  <td>
                    <span class="badge ${t.statusInfo && t.statusInfo.ok ? (t.statusInfo.isTrial ? 'badge-gold' : 'badge-done') : 'badge-red'}">${escapeHtml((t.statusInfo && t.statusInfo.label) || t.status)}</span>
                    <div style="font-size:11px;color:#7a6f64;margin-top:3px;">${t.statusInfo && t.statusInfo.isTrial ? '体验到期' : '到期'}：${escapeHtml(t.expireTime)}</div>
                  </td>
                  <td>
                    <strong>${t.projectCount || 0}</strong> 位学员 ｜ ¥${Number(t.paidTotal || 0).toLocaleString()}
                  </td>
                  <td>
                    ${(t.pendingReplies || 0) > 0
          ? `<span class="badge badge-red">${t.pendingReplies} 条待回</span>`
          : '<span class="badge badge-done">已全部响应</span>'}
                  </td>
                  <td style="vertical-align:middle;">
                    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                      <button class="btn btn-primary btn-sm js-inspect-tenant" data-id="${escapeHtml(t.tenantId)}">巡检进入 ›</button>
                      <button class="btn btn-outline btn-sm js-tenant-qr" data-id="${escapeHtml(t.tenantId)}" data-name="${escapeHtml(t.studioName)}">📱 太阳码</button>
                      <button class="btn btn-outline btn-sm js-renew-tenant" data-id="${escapeHtml(t.tenantId)}">${t.statusInfo && t.statusInfo.isTrial ? '转正 / 续费' : '续费 / 调期'}</button>
                      <button class="btn btn-outline btn-sm js-freeze-tenant" data-id="${escapeHtml(t.tenantId)}">${t.status === 'frozen' ? '解冻' : '冻结'}</button>
                      <button class="btn btn-outline btn-sm js-copy-tenant-path" data-id="${escapeHtml(t.tenantId)}" data-name="${escapeHtml(t.studioName)}">复制路径</button>
                      <button class="btn btn-outline btn-sm js-archive-tenant" data-id="${escapeHtml(t.tenantId)}" style="color:#B83227;border-color:#E8B4AE;">归档</button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `}
      </div>
    `;

    document.getElementById('btnOverviewNewTenant').addEventListener('click', openCreateTenantModal);
    const billingCfgBtn = document.getElementById('btnOverviewBillingCfg');
    if (billingCfgBtn) billingCfgBtn.addEventListener('click', openBillingConfigModal);
    container.querySelectorAll('.js-platform-status-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        state.platformStatusFilter = btn.dataset.status || 'all';
        renderPlatformOverview(container);
      });
    });
    container.querySelectorAll('.js-approve-order').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!window.confirm(`确认已收到「${btn.dataset.studio}」订单 ${btn.dataset.no} 的款项 ¥${btn.dataset.amount}，并立即为其转正延期？`)) return;
        btn.disabled = true;
        btn.textContent = '处理中...';
        try {
          const res = await API.reviewUpgradeOrder(btn.dataset.id, 'approve', '');
          await refreshCurrentPortal(true);
          const exp = (res && res.tenant && res.tenant.expireTime) || '';
          showToast(`已核验到账并自动转正${exp ? `，到期日更新至 ${exp}` : ''}`);
        } catch (err) {
          btn.disabled = false;
          btn.textContent = '✅ 确认到账并转正';
          showToast(err.message || '核验失败');
        }
      });
    });
    container.querySelectorAll('.js-reject-order').forEach(btn => {
      btn.addEventListener('click', async () => {
        const reason = window.prompt(`驳回订单 ${btn.dataset.no}，请输入原因（如：暂未查到入账）：`, '暂未查到入账');
        if (reason === null) return;
        try {
          await API.reviewUpgradeOrder(btn.dataset.id, 'reject', reason);
          await refreshCurrentPortal(true);
          showToast('已驳回该订购单');
        } catch (err) { showToast(err.message || '操作失败'); }
      });
    });
    container.querySelectorAll('.js-inspect-tenant').forEach(btn => {
      btn.addEventListener('click', async () => {
        state.inspectTenantId = btn.dataset.id;
        state.studioModule = 'service';
        state.view = 'svc_management';
        await refreshCurrentPortal(true);
        showToast('已切入巡检工作室视角');
      });
    });
    container.querySelectorAll('.js-renew-tenant').forEach(btn => {
      btn.addEventListener('click', () => {
        const tenant = tenants.find(x => x.tenantId === btn.dataset.id);
        if (tenant) openRenewTenantModal(tenant);
      });
    });
    container.querySelectorAll('.js-freeze-tenant').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          await API.toggleFreezeTenant(btn.dataset.id);
          await refreshCurrentPortal(true);
          showToast('工作室状态已切换');
        } catch (err) { showToast(err.message); }
      });
    });
    container.querySelectorAll('.js-copy-tenant-path').forEach(btn => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.id;
        copyText(`【${btn.dataset.name}】专属小程序入口：/pages/index/index?tenantId=${tid}\n电子名片页：/pages/brochure/brochure?tenantId=${tid}`, '已复制专属小程序路径');
      });
    });
    container.querySelectorAll('.js-tenant-qr').forEach(btn => {
      btn.addEventListener('click', () => openTenantQrModal(btn.dataset.id, btn.dataset.name));
    });
    container.querySelectorAll('.js-archive-tenant').forEach(btn => {
      btn.addEventListener('click', () => {
        const tenant = tenants.find(x => x.tenantId === btn.dataset.id);
        if (tenant) openArchiveTenantModal(tenant);
      });
    });
    container.querySelectorAll('.js-restore-tenant').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!window.confirm(`确认将「${btn.dataset.name}」从回收站恢复至在营列表？恢复后导师和助教可立即重新登录。`)) return;
        try {
          await API.restoreTenant(btn.dataset.id);
          await refreshCurrentPortal(true);
          showToast(`已恢复工作室「${btn.dataset.name}」`);
        } catch (err) { showToast(err.message || '恢复失败'); }
      });
    });
    container.querySelectorAll('.js-purge-tenant').forEach(btn => {
      btn.addEventListener('click', () => {
        const tenant = archivedTenants.find(x => x.tenantId === btn.dataset.id);
        if (tenant) openPurgeTenantModal(tenant);
      });
    });
  }

  function openArchiveTenantModal(tenant) {
    const hasBiz = (tenant.projectCount || 0) > 0 || (Number(tenant.paidTotal) || 0) > 0;
    openModal(
      `停用归档（移入回收站） · ${tenant.studioName}`,
      `
        <div style="padding:10px 12px;border-radius:10px;background:#FFF8F0;border:1px solid #F0D9B5;font-size:12px;color:#7A5322;line-height:1.6;margin-bottom:14px;">
          <div><strong>工作室：</strong>${escapeHtml(tenant.studioName)}（首席导师：${escapeHtml(tenant.mentorName)} ｜ ${escapeHtml(tenant.ownerPhone)}）</div>
          <div><strong>当前数据：</strong>${tenant.projectCount || 0} 位学员 ｜ ¥${Number(tenant.paidTotal || 0).toLocaleString()} 营收</div>
          <div style="margin-top:4px;">移入回收站后，该工作室将<strong>立即禁止登录、从小程序前台隐藏且不再计入总控大盘</strong>，所有历史数据完整保留，随时可一键恢复。${hasBiz ? '（因存在业务数据，归档后受留档保护不可物理删除）' : '（0 学员测试号归档后可在回收站彻底清理并释放手机号）'}</div>
        </div>
        <div class="form-group">
          <label>归档原因（快捷选择）</label>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
            <button type="button" class="btn btn-outline btn-sm js-archive-preset" data-val="清理测试账号">清理测试账号</button>
            <button type="button" class="btn btn-outline btn-sm js-archive-preset" data-val="合作终止 / 到期未续费">合作终止 / 到期未续费</button>
            <button type="button" class="btn btn-outline btn-sm js-archive-preset" data-val="违规清退停用">违规清退停用</button>
          </div>
          <input id="arcReason" class="form-control" placeholder="选填归档说明（如：测试账号清理 / 合作终止）" value="${hasBiz ? '合作终止 / 到期未续费' : '清理测试账号'}">
        </div>
      `,
      '<button class="btn btn-outline" id="mCancel">取消</button><button class="btn btn-primary" id="mConfirmArchive" style="background:#B83227;border-color:#B83227;">确认移入回收站</button>'
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.querySelectorAll('.js-archive-preset').forEach(b => {
      b.addEventListener('click', () => {
        const inp = document.getElementById('arcReason');
        if (inp) inp.value = b.dataset.val || '';
      });
    });
    document.getElementById('mConfirmArchive').addEventListener('click', async () => {
      const btn = document.getElementById('mConfirmArchive');
      const reason = (document.getElementById('arcReason').value || '').trim();
      btn.disabled = true;
      btn.textContent = '归档中...';
      try {
        await API.archiveTenant(tenant.tenantId, reason);
        closeModal();
        await refreshCurrentPortal(true);
        showToast(`已将「${tenant.studioName}」移入回收站`);
      } catch (err) {
        btn.disabled = false;
        btn.textContent = '确认移入回收站';
        showToast(err.message || '归档失败');
      }
    });
  }

  function openPurgeTenantModal(tenant) {
    openModal(
      `彻底清理测试工作室 · ${tenant.studioName}`,
      `
        <div style="padding:10px 12px;border-radius:10px;background:#FFF2F0;border:1px solid #F1B8B2;font-size:12px;color:#9B2219;line-height:1.6;margin-bottom:14px;">
          <strong>高危操作警告：</strong>彻底清理将永久删除该测试工作室账号及名下配置、助教与访问记录，<strong>不可恢复</strong>，但会立即释放手机号 <code>${escapeHtml(tenant.ownerPhone)}</code> 以便重新开通。
        </div>
        <div class="form-group">
          <label>请输入完整工作室名称「<strong>${escapeHtml(tenant.studioName)}</strong>」以确认彻底清理</label>
          <input id="purgeConfirmName" class="form-control" placeholder="请输入：${escapeHtml(tenant.studioName)}">
        </div>
      `,
      '<button class="btn btn-outline" id="mCancel">取消</button><button class="btn btn-primary" id="mConfirmPurge" style="background:#B83227;border-color:#B83227;">永久清理并释放手机号</button>'
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mConfirmPurge').addEventListener('click', async () => {
      const inputName = (document.getElementById('purgeConfirmName').value || '').trim();
      if (inputName !== String(tenant.studioName || '').trim()) {
        showToast('输入的工作室名称不一致，请核对后再试');
        return;
      }
      const btn = document.getElementById('mConfirmPurge');
      btn.disabled = true;
      btn.textContent = '清理中...';
      try {
        await API.purgeTenant(tenant.tenantId, inputName);
        closeModal();
        await refreshCurrentPortal(true);
        showToast(`已彻底清理「${tenant.studioName}」并释放手机号`);
      } catch (err) {
        btn.disabled = false;
        btn.textContent = '永久清理并释放手机号';
        showToast(err.message || '清理失败');
      }
    });
  }

  function openTenantQrModal(tenantId, studioName) {
    openModal(
      `${studioName || tenantId} · 专属太阳码`,
      `
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <select id="ptQrPage" class="form-control" style="flex:1;">
            <option value="pages/index/index">独立门户首页 (pages/index/index)</option>
            <option value="pages/brochure/brochure">电子名片宣传单 (pages/brochure/brochure)</option>
          </select>
          <select id="ptQrEnv" class="form-control" style="flex:1;">
            <option value="trial">体验版 (trial)</option>
            <option value="release">正式版 (release)</option>
            <option value="develop">开发版 (develop)</option>
          </select>
        </div>
        <div id="ptQrBox" style="min-height:220px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#faf7f1;border:1px solid #e7dfd2;border-radius:10px;padding:16px;">
          <span style="font-size:13px;color:#8d6238;">正在生成太阳码...</span>
        </div>
        <div style="margin-top:10px;font-size:12px;color:#7a6f64;line-height:1.5;">
          提示：生成参数锁定为 <code>scene=${escapeHtml(tenantId)}</code>。若手机扫「体验版」仍进旧版页面，请先在微信开发者工具点「上传」并在公众平台设为体验版。
        </div>
      `,
      '<button class="btn btn-outline" id="mCancel">关闭</button><a class="btn btn-primary hidden" id="ptQrDownload" download="studio-wxacode.png" href="#">💾 下载太阳码</a>'
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);

    async function loadQr() {
      const page = document.getElementById('ptQrPage').value;
      const envVersion = document.getElementById('ptQrEnv').value;
      const box = document.getElementById('ptQrBox');
      const dl = document.getElementById('ptQrDownload');
      dl.classList.add('hidden');
      box.innerHTML = '<span style="font-size:13px;color:#8d6238;">正在生成太阳码...</span>';
      try {
        const res = await API.generateWxacode(tenantId, { page, envVersion, width: 430 });
        if (res && res.ok && res.base64) {
          box.innerHTML = `
            <img src="${res.base64}" style="width:190px;height:190px;border-radius:8px;border:1px solid #e7dfd2;margin-bottom:8px;" />
            <div style="font-size:12px;color:#2e2722;font-weight:600;">${escapeHtml(studioName)} · ${escapeHtml(res.page)} (${escapeHtml(res.envVersion)})</div>
            ${res.demo ? '<div style="font-size:11px;color:#b46914;margin-top:4px;">当前为演示占位码，连接云开发后生成真实微信太阳码</div>' : ''}
          `;
          dl.href = res.base64;
          dl.download = `${tenantId}-${res.page.replace(/\//g, '_')}-${res.envVersion}.${res.demo ? 'svg' : 'png'}`;
          dl.classList.remove('hidden');
        }
      } catch (err) {
        box.innerHTML = `<span style="font-size:13px;color:#a93b33;">${escapeHtml((err && err.message) || '生成失败')}</span>`;
      }
    }

    document.getElementById('ptQrPage').addEventListener('change', loadQr);
    document.getElementById('ptQrEnv').addEventListener('change', loadQr);
    loadQr();
  }

  // ==================== 平台视角：销售邀请码 → 导师扫码注册 → 自动开通工作室 ====================
  const INVITE_PLAN_OPTIONS = ['标准独立品牌版', '旗舰私董交付版', '机构合伙人版'];
  const INVITE_PRESET_OPTIONS = [
    { key: 'yanjie', name: '商业咨询 / 知识 IP' },
    { key: 'finance', name: '财税 / 股权 / 法律' },
    { key: 'aesthetics', name: '美业 / 大健康' }
  ];

  function localTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function inviteStateInfo(inv) {
    if (inv.status !== 'active') return { cls: 'badge-red', label: '已停用' };
    if (inv.expireAt && String(inv.expireAt) < localTodayStr()) return { cls: 'badge-red', label: '已过期' };
    if ((Number(inv.usedCount) || 0) >= (Number(inv.maxUses) || 1)) return { cls: 'badge-pending', label: '已用完' };
    return { cls: 'badge-done', label: '可使用' };
  }

  function formatMonitorBytes(bytes) {
    const b = Math.max(0, Number(bytes) || 0);
    if (b >= 1024 * 1024 * 1024) return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
    if (b >= 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${b} B`;
  }

  function formatMonitorMoney(val) {
    const n = Number(val) || 0;
    if (n >= 10000) return `¥${(n / 10000).toFixed(2)}万`;
    return `¥${Math.round(n).toLocaleString()}`;
  }

  async function renderPlatformMonitor(container, forceReload = false) {
    const days = [7, 30, 90].includes(Number(state.platformMonitorDays)) ? Number(state.platformMonitorDays) : 30;
    const metric = state.platformMonitorMetric || 'revenue';
    if (!state.platformMonitorData || state.platformMonitorData.days !== days || forceReload) {
      container.innerHTML = '<div class="card" style="text-align:center;color:#8d6238;padding:36px;">正在汇总全平台存储、到期预警与活跃营收监控数据...</div>';
      try {
        const res = await API.loadPlatformMonitor(days);
        if (!res || !res.ok) throw new Error((res && res.msg) || '加载数据监控失败');
        state.platformMonitorData = res;
      } catch (err) {
        container.innerHTML = `<div class="card" style="color:#a93b33;padding:24px;">加载数据监控失败：${escapeHtml((err && err.message) || '未知错误')} <button type="button" class="btn btn-outline btn-sm" id="btnRetryMonitor" style="margin-left:10px;">重试</button></div>`;
        const retryBtn = document.getElementById('btnRetryMonitor');
        if (retryBtn) retryBtn.addEventListener('click', () => renderPlatformMonitor(container, true));
        return;
      }
    }

    const data = state.platformMonitorData;
    const summary = data.summary || {};
    const expiringAlerts = Array.isArray(data.expiringAlerts) ? data.expiringAlerts : [];
    const storageRanking = Array.isArray(data.storageRanking) ? data.storageRanking : [];
    const rawTrend = Array.isArray(data.trend) ? data.trend : [];
    const activityRanking = Array.isArray(data.studioActivityRanking) ? data.studioActivityRanking : [];
    const tenants = (state.platformData && state.platformData.tenants) || [];

    // 90 天按周聚合，7/30 天按天展示
    const chartPoints = (() => {
      if (days <= 30) {
        return rawTrend.map(pt => ({
          label: String(pt.date || '').slice(5),
          fullDate: pt.date || '',
          revenue: Number(pt.revenue) || 0,
          newProjects: Number(pt.newProjects) || 0,
          visits: Number(pt.visits) || 0,
          leads: Number(pt.leads) || 0
        }));
      }
      const grouped = [];
      for (let i = 0; i < rawTrend.length; i += 7) {
        const slice = rawTrend.slice(i, i + 7);
        if (!slice.length) continue;
        const first = String(slice[0].date || '').slice(5);
        const last = String(slice[slice.length - 1].date || '').slice(5);
        grouped.push({
          label: first,
          fullDate: `${slice[0].date || ''} ~ ${slice[slice.length - 1].date || ''}`,
          revenue: slice.reduce((s, x) => s + (Number(x.revenue) || 0), 0),
          newProjects: slice.reduce((s, x) => s + (Number(x.newProjects) || 0), 0),
          visits: slice.reduce((s, x) => s + (Number(x.visits) || 0), 0),
          leads: slice.reduce((s, x) => s + (Number(x.leads) || 0), 0)
        });
      }
      return grouped;
    })();

    const metricMetaMap = {
      revenue: { label: '工作室营收趋势', unit: '元', color: '#8d6238', fmt: v => formatMonitorMoney(v), total: summary.periodRevenueTotal || 0 },
      newProjects: { label: '新增学员立项', unit: '人', color: '#2b6cb0', fmt: v => `${v} 人`, total: summary.periodNewProjectsTotal || 0 },
      visits: { label: '小程序访客流量', unit: '次', color: '#2f855a', fmt: v => `${v} 次`, total: summary.periodVisitsTotal || 0 },
      leads: { label: '引流线索提交', unit: '条', color: '#c05621', fmt: v => `${v} 条`, total: summary.periodLeadsTotal || 0 }
    };
    const activeMetric = metricMetaMap[metric] || metricMetaMap.revenue;
    const maxChartVal = Math.max(1, ...chartPoints.map(p => Number(p[metric]) || 0));

    const urgencyBadge = (u, dLeft) => {
      if (u === 'expired') return '<span class="badge badge-red">已到期</span>';
      if (u === 'critical') return `<span class="badge badge-red">紧急 · 剩 ${dLeft} 天</span>`;
      if (u === 'warning') return `<span class="badge badge-pending">高危 · 剩 ${dLeft} 天</span>`;
      return `<span class="badge badge-gold">提醒 · 剩 ${dLeft} 天</span>`;
    };

    const storageStatusBadge = (pct) => {
      if (pct >= 95) return '<span class="badge badge-red">容量告急</span>';
      if (pct >= 80) return '<span class="badge badge-pending">接近上限</span>';
      return '<span class="badge badge-done">健康</span>';
    };

    const overallStorageColor = (summary.overallStoragePercent || 0) >= 95 ? '#dc2626' : ((summary.overallStoragePercent || 0) >= 80 ? '#d97706' : '#8d6238');

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <div>
          <h3 style="font-size:16px;margin-bottom:2px;">📊 全平台数据监控中心</h3>
          <div style="font-size:12px;color:#7a6f64;">实时追踪各工作室云存储占用、套餐到期风险、周期活跃与营收表现 · 最近更新：${escapeHtml(data.generatedAt || '')}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <div style="display:inline-flex;border:1px solid #e7dfd2;border-radius:8px;overflow:hidden;background:#faf7f1;">
            ${[7, 30, 90].map(d => `
              <button type="button" class="js-mon-days" data-days="${d}" style="border:none;padding:6px 12px;font-size:12px;cursor:pointer;font-weight:600;${days === d ? 'background:#241e1a;color:#fff;' : 'background:transparent;color:#5c5147;'}">近 ${d} 天</button>
            `).join('')}
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="btnMonRefresh">↻ 刷新数据</button>
        </div>
      </div>

      <div class="kpi-grid" style="margin-bottom:16px;">
        <div class="kpi-card">
          <div class="kpi-label">全平台云存储总占用</div>
          <div class="kpi-val">${formatMonitorBytes(summary.totalUsedBytes)}</div>
          <div class="kpi-sub">总配额 ${formatMonitorBytes(summary.totalQuotaBytes)}（${summary.overallStoragePercent || 0}%）· 共 ${summary.totalFileCount || 0} 份文件${(summary.storageCriticalCount || summary.storageWarningCount) ? ` · <span style="color:#b83227;font-weight:600;">${(summary.storageCriticalCount || 0) + (summary.storageWarningCount || 0)} 家预警</span>` : ''}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">即将到期 / 已到期预警</div>
          <div class="kpi-val" style="color:${(summary.expiringTotalCount || 0) > 0 ? '#b83227' : '#2f855a'};">${summary.expiringTotalCount || 0} 家</div>
          <div class="kpi-sub">已到期 ${summary.expiredCount || 0} 家 · 7天内紧急 ${summary.urgent7dCount || 0} 家 · 待核验转正 ${summary.pendingUpgradeOrders || 0} 笔</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">近 ${days} 天工作室营收</div>
          <div class="kpi-val">${formatMonitorMoney(summary.periodRevenueTotal)}</div>
          <div class="kpi-sub">全平台累计成交 ${formatMonitorMoney(summary.totalCumulativeRevenue)} · 近 ${days} 天新增学员 ${summary.periodNewProjectsTotal || 0} 人</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">近 ${days} 天小程序活跃度</div>
          <div class="kpi-val">${summary.periodVisitsTotal || 0} <span style="font-size:13px;font-weight:500;color:#7a6f64;">次访问</span></div>
          <div class="kpi-sub">引流线索提交 ${summary.periodLeadsTotal || 0} 条 · 在营工作室 ${summary.activeTenantCount || 0} 家</div>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px;border:${expiringAlerts.length ? '1.5px solid #e7b59a' : '1px solid #efe7db'};">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h3 style="font-size:15px;display:flex;align-items:center;gap:8px;">
              <span>⏰ 即将到期预警（14 天内 & 已到期）</span>
              ${expiringAlerts.length ? `<span class="badge badge-red">${expiringAlerts.length} 家需跟进</span>` : '<span class="badge badge-done">暂无到期风险</span>'}
            </h3>
            <div style="font-size:12px;color:#7a6f64;margin-top:2px;">按紧迫程度自动排序，建议优先对体验期剩余 3 天内及已到期工作室进行续费回访。</div>
          </div>
        </div>
        ${expiringAlerts.length === 0 ? `
          <div style="text-align:center;color:#7a6f64;padding:24px;background:#faf7f1;border-radius:10px;font-size:13px;">当前所有在营工作室有效期均大于 14 天，状态健康。</div>
        ` : `
          <table class="data-table">
            <thead><tr><th>工作室 / 导师</th><th>手机号</th><th>当前套餐</th><th>到期日期</th><th>预警级别</th><th>在营学员 / 累计营收</th><th>快捷操作</th></tr></thead>
            <tbody>
              ${expiringAlerts.map(a => `
                <tr>
                  <td><strong>${escapeHtml(a.studioName)}</strong><div style="font-size:11.5px;color:#7a6f64;">${escapeHtml(a.mentorName || a.tenantId)}</div></td>
                  <td style="font-size:12.5px;">${escapeHtml(a.ownerPhone || '-')}</td>
                  <td>${escapeHtml(a.plan || (a.isTrial ? '免费体验版' : '标准版'))}</td>
                  <td style="font-size:12.5px;font-weight:600;">${escapeHtml(a.expireTime || '-')}</td>
                  <td>${urgencyBadge(a.urgency, a.daysLeft)}</td>
                  <td style="font-size:12.5px;">${a.projectCount || 0} 人 / <strong>${formatMonitorMoney(a.cumulativeRevenue)}</strong></td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="btn btn-primary btn-sm js-mon-renew" data-id="${escapeHtml(a.tenantId)}">${a.isTrial ? '转正/续费' : '续费延期'}</button>
                    <button type="button" class="btn btn-outline btn-sm js-mon-inspect" data-id="${escapeHtml(a.tenantId)}">进入工作室</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `}
      </div>

      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <h3 style="font-size:15px;">📈 工作室活跃与营收趋势（近 ${days} 天${days > 30 ? ' · 按周汇总' : ''}）</h3>
            <div style="font-size:12px;color:#7a6f64;margin-top:2px;">当前指标：<strong>${activeMetric.label}</strong> · 周期合计 <strong>${activeMetric.fmt(activeMetric.total)}</strong></div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${Object.keys(metricMetaMap).map(k => `
              <button type="button" class="btn btn-sm js-mon-metric ${metric === k ? 'btn-primary' : 'btn-outline'}" data-metric="${k}">${metricMetaMap[k].label}</button>
            `).join('')}
          </div>
        </div>
        <div style="background:#faf7f1;border:1px solid #e7dfd2;border-radius:12px;padding:16px 14px 10px;">
          <div style="display:flex;align-items:flex-end;gap:${chartPoints.length > 20 ? '4px' : '8px'};height:190px;padding-top:22px;border-bottom:1px solid #e2d8c9;">
            ${chartPoints.map((pt, idx) => {
              const val = Number(pt[metric]) || 0;
              const hPct = val > 0 ? Math.max(4, Math.round((val / maxChartVal) * 100)) : 0;
              const showLabel = chartPoints.length <= 14 || idx === 0 || idx === chartPoints.length - 1 || idx % Math.ceil(chartPoints.length / 8) === 0;
              const titleTip = `${pt.fullDate} · ${activeMetric.label}: ${activeMetric.fmt(val)}`;
              return `
                <div style="flex:1;min-width:0;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;" title="${escapeHtml(titleTip)}">
                  ${val > 0 && chartPoints.length <= 15 ? `<div style="font-size:10px;color:#5c5147;margin-bottom:3px;white-space:nowrap;">${metric === 'revenue' ? (val >= 10000 ? `${(val / 10000).toFixed(1)}w` : Math.round(val)) : val}</div>` : ''}
                  <div style="width:100%;max-width:34px;height:${hPct}%;background:${val > 0 ? activeMetric.color : '#ece4d7'};border-radius:5px 5px 0 0;min-height:${val > 0 ? '4px' : '2px'};transition:height .25s;"></div>
                </div>
              `;
            }).join('')}
          </div>
          <div style="display:flex;gap:${chartPoints.length > 20 ? '4px' : '8px'};margin-top:6px;">
            ${chartPoints.map((pt, idx) => {
              const showLabel = chartPoints.length <= 14 || idx === 0 || idx === chartPoints.length - 1 || idx % Math.ceil(chartPoints.length / 8) === 0;
              return `<div style="flex:1;min-width:0;text-align:center;font-size:10.5px;color:#8c7f72;white-space:nowrap;overflow:hidden;">${showLabel ? escapeHtml(pt.label) : ''}</div>`;
            }).join('')}
          </div>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h3 style="font-size:15px;">💾 全平台云存储用量排行</h3>
            <div style="font-size:12px;color:#7a6f64;margin-top:2px;">按真实去重文件大小降序排列（含资料库、课程附件与学员交付文档），达到 80% 标黄提醒、95% 标红告急。</div>
          </div>
          <div style="min-width:220px;font-size:12px;color:#4a3f35;">
            <div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>平台总占用</span><strong>${formatMonitorBytes(summary.totalUsedBytes)} / ${formatMonitorBytes(summary.totalQuotaBytes)}</strong></div>
            <div style="width:100%;height:7px;background:#eadfce;border-radius:999px;overflow:hidden;"><div style="width:${Math.min(100, Math.max(0, summary.overallStoragePercent || 0))}%;height:100%;background:${overallStorageColor};border-radius:999px;"></div></div>
          </div>
        </div>
        <table class="data-table">
          <thead><tr><th style="width:46px;">排名</th><th>工作室 / 导师</th><th style="min-width:220px;">存储占用与配额进度</th><th>文件明细（资料库 / 课程 / 交付）</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>
            ${storageRanking.length === 0 ? '<tr><td colspan="6" style="text-align:center;color:#999;padding:24px;">暂无在营工作室数据</td></tr>' : storageRanking.map((s, idx) => {
              const barColor = s.usagePercent >= 95 ? '#dc2626' : (s.usagePercent >= 80 ? '#d97706' : '#8d6238');
              return `
                <tr>
                  <td><strong style="color:${idx < 3 ? '#8d6238' : '#7a6f64'};">#${idx + 1}</strong></td>
                  <td><strong>${escapeHtml(s.studioName)}</strong><div style="font-size:11.5px;color:#7a6f64;">${escapeHtml(s.mentorName || s.tenantId)}</div></td>
                  <td>
                    <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
                      <strong>${formatMonitorBytes(s.usedBytes)}</strong>
                      <span style="color:#7a6f64;">/ ${formatMonitorBytes(s.quotaBytes)}（${s.usagePercent}%）</span>
                    </div>
                    <div style="width:100%;height:7px;background:#eadfce;border-radius:999px;overflow:hidden;">
                      <div style="width:${Math.min(100, Math.max(0, s.usagePercent || 0))}%;height:100%;background:${barColor};border-radius:999px;"></div>
                    </div>
                  </td>
                  <td style="font-size:12px;color:#5c5147;">共 <strong>${s.fileCount || 0}</strong> 份（${s.libraryCount || 0} / ${s.courseAttachmentCount || 0} / ${s.deliverableCount || 0}）</td>
                  <td>${storageStatusBadge(s.usagePercent || 0)}</td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="btn btn-outline btn-sm js-mon-quota" data-id="${escapeHtml(s.tenantId)}" data-name="${escapeHtml(s.studioName)}" data-gb="${Math.max(1, Math.round((s.quotaBytes || (10 * 1024 * 1024 * 1024)) / (1024 * 1024 * 1024)))}">改配额</button>
                    <button type="button" class="btn btn-outline btn-sm js-mon-inspect" data-id="${escapeHtml(s.tenantId)}">巡检资料库</button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>

      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h3 style="font-size:15px;">🏆 工作室活跃与营收排行（近 ${days} 天）</h3>
            <div style="font-size:12px;color:#7a6f64;margin-top:2px;">按周期内新增营收、小程序访客流量与累计营收综合排序，快速识别高潜力与低活跃工作室。</div>
          </div>
        </div>
        <table class="data-table">
          <thead><tr><th style="width:46px;">排名</th><th>工作室 / 导师</th><th>近 ${days} 天营收</th><th>累计营收</th><th>新增 / 总学员</th><th>访客 / 线索</th><th>待回复反馈</th><th>操作</th></tr></thead>
          <tbody>
            ${activityRanking.length === 0 ? '<tr><td colspan="8" style="text-align:center;color:#999;padding:24px;">暂无在营工作室数据</td></tr>' : activityRanking.map((r, idx) => `
              <tr>
                <td><strong style="color:${idx < 3 ? '#8d6238' : '#7a6f64'};">#${idx + 1}</strong></td>
                <td><strong>${escapeHtml(r.studioName)}</strong><div style="font-size:11.5px;color:#7a6f64;">${escapeHtml(r.mentorName || r.tenantId)}</div></td>
                <td><strong style="color:#8d6238;">${formatMonitorMoney(r.periodRevenue)}</strong></td>
                <td style="font-size:12.5px;">${formatMonitorMoney(r.cumulativeRevenue)}</td>
                <td style="font-size:12.5px;">+${r.periodNewProjects || 0} / ${r.projectCount || 0} 人</td>
                <td style="font-size:12.5px;">${r.periodVisits || 0} 访 / ${r.periodLeads || 0} 线索</td>
                <td>${(r.pendingReplies || 0) > 0 ? `<span class="badge badge-pending">${r.pendingReplies} 条待回</span>` : '<span style="color:#9a8f84;font-size:12px;">无积压</span>'}</td>
                <td><button type="button" class="btn btn-outline btn-sm js-mon-inspect" data-id="${escapeHtml(r.tenantId)}">进入巡检</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      ${(() => {
        const ops = data.opsMonitor || { periodErrorCount: 0, error5xxCount: 0, error4xxCount: 0, periodAuditCount: 0, errorByAction: [], recentErrors: [], recentAudits: [] };
        const opsTab = state.platformMonitorOpsTab || 'audit';
        const auditCat = state.platformMonitorAuditCat || 'all';
        const filteredAudits = (ops.recentAudits || []).filter(a => auditCat === 'all' || a.category === auditCat);
        const catLabel = { tenant: '租户与配额', file: '文件与资料', billing: '资费与审批' };
        return `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
              <div>
                <h3 style="font-size:15px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span>🛡️ 运行与操作监控（近 ${days} 天）</span>
                  <span class="badge ${ops.error5xxCount > 0 ? 'badge-red' : 'badge-done'}">${ops.error5xxCount > 0 ? `5xx 异常 ${ops.error5xxCount} 次` : '服务端 0 严重报错'}</span>
                  <span class="badge badge-gold">异常接口 ${ops.periodErrorCount || 0} 次 · 关键审计 ${ops.periodAuditCount || 0} 条</span>
                </h3>
                <div style="font-size:12px;color:#7a6f64;margin-top:2px;">自动记录删文件、冻结/归档租户、改存储配额、审批转正等敏感操作，以及全部非 2xx 接口报错与耗时，无需登录云开发控制台翻日志。</div>
              </div>
              <div style="display:inline-flex;border:1px solid #e7dfd2;border-radius:8px;overflow:hidden;background:#faf7f1;">
                <button type="button" class="js-mon-opstab" data-tab="audit" style="border:none;padding:6px 12px;font-size:12px;cursor:pointer;font-weight:600;${opsTab === 'audit' ? 'background:#241e1a;color:#fff;' : 'background:transparent;color:#5c5147;'}">关键操作审计日志 (${ops.periodAuditCount || 0})</button>
                <button type="button" class="js-mon-opstab" data-tab="errors" style="border:none;padding:6px 12px;font-size:12px;cursor:pointer;font-weight:600;${opsTab === 'errors' ? 'background:#241e1a;color:#fff;' : 'background:transparent;color:#5c5147;'}">异常接口统计 (${ops.periodErrorCount || 0})</button>
              </div>
            </div>

            ${opsTab === 'audit' ? `
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
                ${[
                  { k: 'all', l: '全部操作' },
                  { k: 'tenant', l: '租户与配额' },
                  { k: 'file', l: '文件与资料' },
                  { k: 'billing', l: '资费与审批' }
                ].map(c => `<button type="button" class="btn btn-sm js-mon-auditcat ${auditCat === c.k ? 'btn-primary' : 'btn-outline'}" data-cat="${c.k}">${c.l}</button>`).join('')}
              </div>
              <table class="data-table">
                <thead><tr><th>时间</th><th>分类</th><th>操作类型</th><th>操作人</th><th>所属工作室 / 目标</th><th>变更详情</th><th>结果</th></tr></thead>
                <tbody>
                  ${filteredAudits.length === 0 ? '<tr><td colspan="7" style="text-align:center;color:#999;padding:24px;">该周期内暂无关键操作审计记录（执行删文件、冻结租户、改配额、续费审批等操作后将自动记录在此）</td></tr>' : filteredAudits.map(a => `
                    <tr>
                      <td style="font-size:12px;white-space:nowrap;color:#7a6f64;">${escapeHtml(a.createTime || '')}</td>
                      <td><span class="badge badge-gold">${escapeHtml(catLabel[a.category] || '系统')}</span></td>
                      <td><strong>${escapeHtml(a.actionLabel || a.action)}</strong></td>
                      <td style="font-size:12.5px;">${escapeHtml(a.operatorName || '系统')}<div style="font-size:11px;color:#9a8f84;">${escapeHtml(a.operatorRole || '')}</div></td>
                      <td style="font-size:12.5px;">${escapeHtml(a.studioName || a.tenantId || '-')}<div style="font-size:11px;color:#7a6f64;">${escapeHtml(a.targetName || a.targetId || '')}</div></td>
                      <td style="font-size:12px;color:#4a3f35;">${escapeHtml(a.detail || '-')}</td>
                      <td>${a.ok !== false ? '<span class="badge badge-done">成功</span>' : `<span class="badge badge-red">失败 (${a.statusCode || 400})</span>`}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            ` : `
              <div style="font-size:12.5px;font-weight:700;color:#241e1a;margin-bottom:8px;">按接口聚合异常排行（5xx 共 ${ops.error5xxCount || 0} 次 · 4xx 共 ${ops.error4xxCount || 0} 次）</div>
              <table class="data-table" style="margin-bottom:16px;">
                <thead><tr><th>接口 Action</th><th>异常总次数</th><th>5xx 服务端</th><th>4xx 权限/参数</th><th>最近报错时间</th><th>最近报错信息</th></tr></thead>
                <tbody>
                  ${(ops.errorByAction || []).length === 0 ? '<tr><td colspan="6" style="text-align:center;color:#2f855a;padding:20px;">近 ${days} 天内无异常接口报错，运行状态良好。</td></tr>' : (ops.errorByAction || []).map(row => `
                    <tr>
                      <td><code>${escapeHtml(row.action)}</code></td>
                      <td><strong>${row.totalCount}</strong></td>
                      <td>${row.count5xx > 0 ? `<span class="badge badge-red">${row.count5xx}</span>` : '<span style="color:#9a8f84;">0</span>'}</td>
                      <td>${row.count4xx > 0 ? `<span class="badge badge-pending">${row.count4xx}</span>` : '<span style="color:#9a8f84;">0</span>'}</td>
                      <td style="font-size:12px;color:#7a6f64;white-space:nowrap;">${escapeHtml(row.lastTime || '')}</td>
                      <td style="font-size:12px;color:#a93b33;">${escapeHtml(row.lastMsg || '-')}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>

              <div style="font-size:12.5px;font-weight:700;color:#241e1a;margin-bottom:8px;">最近异常接口明细（最新 25 条）</div>
              <table class="data-table">
                <thead><tr><th>时间</th><th>接口 Action</th><th>状态码</th><th>耗时</th><th>操作人 / 租户</th><th>错误信息</th></tr></thead>
                <tbody>
                  ${(ops.recentErrors || []).length === 0 ? '<tr><td colspan="6" style="text-align:center;color:#999;padding:20px;">暂无异常明细</td></tr>' : (ops.recentErrors || []).map(e => `
                    <tr>
                      <td style="font-size:12px;color:#7a6f64;white-space:nowrap;">${escapeHtml(e.createTime || '')}</td>
                      <td><code>${escapeHtml(e.action || '')}</code></td>
                      <td><span class="badge ${(Number(e.statusCode) || 500) >= 500 ? 'badge-red' : 'badge-pending'}">${Number(e.statusCode) || 500}</span></td>
                      <td style="font-size:12px;color:#7a6f64;">${Number(e.durationMs) || 0} ms</td>
                      <td style="font-size:12px;">${escapeHtml(e.operatorName || '-')}${e.tenantId ? `<div style="font-size:11px;color:#9a8f84;">${escapeHtml(e.tenantId)}</div>` : ''}</td>
                      <td style="font-size:12px;color:#a93b33;">${escapeHtml(e.msg || e.code || '-')}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            `}
          </div>
        `;
      })()}
    `;

    container.querySelectorAll('.js-mon-days').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextDays = Number(btn.dataset.days) || 30;
        if (state.platformMonitorDays === nextDays && state.platformMonitorData && state.platformMonitorData.days === nextDays) return;
        state.platformMonitorDays = nextDays;
        renderPlatformMonitor(container, true);
      });
    });
    const refreshBtn = document.getElementById('btnMonRefresh');
    if (refreshBtn) refreshBtn.addEventListener('click', () => renderPlatformMonitor(container, true));
    container.querySelectorAll('.js-mon-metric').forEach(btn => {
      btn.addEventListener('click', () => {
        state.platformMonitorMetric = btn.dataset.metric || 'revenue';
        renderPlatformMonitor(container, false);
      });
    });
    container.querySelectorAll('.js-mon-opstab').forEach(btn => {
      btn.addEventListener('click', () => {
        state.platformMonitorOpsTab = btn.dataset.tab || 'audit';
        renderPlatformMonitor(container, false);
      });
    });
    container.querySelectorAll('.js-mon-auditcat').forEach(btn => {
      btn.addEventListener('click', () => {
        state.platformMonitorAuditCat = btn.dataset.cat || 'all';
        renderPlatformMonitor(container, false);
      });
    });
    container.querySelectorAll('.js-mon-quota').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetTid = btn.dataset.id;
        const studioName = btn.dataset.name || targetTid;
        const curGb = Number(btn.dataset.gb) || 10;
        openModal(
          `调整存储配额 · ${studioName}`,
          `
            <div class="form-group">
              <label class="form-label">工作室总存储配额（GB，范围 1 ~ 1024）*</label>
              <input id="monQuotaGbInp" type="number" min="1" max="1024" step="1" class="form-control" value="${curGb}" />
              <div style="font-size:11.5px;color:#7a6f64;margin-top:6px;">调整后立即生效，并自动记入「关键操作审计日志」。</div>
            </div>
          `,
          `<button type="button" class="btn btn-outline" id="mCancel">取消</button><button type="button" class="btn btn-primary" id="mSaveQuota">确认调整</button>`
        );
        document.getElementById('mCancel').addEventListener('click', closeModal);
        document.getElementById('mSaveQuota').addEventListener('click', async () => {
          const inp = document.getElementById('monQuotaGbInp');
          const nextGb = Number(inp && inp.value);
          if (!Number.isFinite(nextGb) || nextGb < 1 || nextGb > 1024) {
            showToast('请输入 1 ~ 1024 之间的整数 GB');
            return;
          }
          try {
            await API.updateTenantQuota(targetTid, nextGb);
            closeModal();
            showToast(`已将「${studioName}」配额调整为 ${nextGb} GB`);
            renderPlatformMonitor(container, true);
          } catch (err) {
            showToast((err && err.message) || '调整配额失败');
          }
        });
      });
    });
    container.querySelectorAll('.js-mon-renew').forEach(btn => {
      btn.addEventListener('click', () => {
        const tenant = tenants.find(x => x.tenantId === btn.dataset.id);
        if (tenant) openRenewTenantModal(tenant);
        else showToast('请返回总览页刷新工作室列表后重试');
      });
    });
    container.querySelectorAll('.js-mon-inspect').forEach(btn => {
      btn.addEventListener('click', async () => {
        state.inspectTenantId = btn.dataset.id;
        state.studioModule = 'service';
        state.view = 'svc_management';
        await refreshCurrentPortal(true);
        showToast('已切入巡检工作室视角');
      });
    });
  }

  function renderStudioDashboardView(container) {
    const sd = state.studioData || {};
    const tenant = sd.tenant || {};
    const projects = Array.isArray(sd.projects) ? sd.projects : [];
    const orders = Array.isArray(sd.orders) ? sd.orders : [];
    const products = Array.isArray(sd.products) ? sd.products : [];
    const homeworks = Array.isArray(sd.homeworks) ? sd.homeworks : [];
    const leadSubs = Array.isArray(sd.leadSubmissions) ? sd.leadSubmissions : [];
    const visitors = Array.isArray(sd.visitors) ? sd.visitors : [];
    const dispatchLinks = Array.isArray(sd.dispatchLinks) ? sd.dispatchLinks : [];
    const leadMagnets = Array.isArray(sd.leadMagnets) ? sd.leadMagnets : [];
    const cases = Array.isArray(sd.cases) ? sd.cases : [];
    const storageUsage = sd.storageUsage || null;

    const days = [7, 30, 90].includes(Number(state.studioDashDays)) ? Number(state.studioDashDays) : 30;
    const metric = state.studioDashMetric || 'revenue';

    const normDate = (raw) => {
      if (!raw) return '';
      const m = String(raw).trim().match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
      return m ? `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}` : '';
    };
    const todayStr = localTodayStr();
    const todayMs = new Date(todayStr.replace(/-/g, '/')).getTime();
    const diffDaysFromToday = (rawDate) => {
      const dk = normDate(rawDate);
      if (!dk) return null;
      const ms = new Date(dk.replace(/-/g, '/')).getTime();
      return Number.isNaN(ms) ? null : Math.floor((todayMs - ms) / 86400000);
    };

    const dateKeys = [];
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(todayMs - i * 86400000);
      dateKeys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    }
    const startKey = dateKeys[0] || todayStr;
    const bucketMap = new Map();
    dateKeys.forEach(k => bucketMap.set(k, { date: k, revenue: 0, newProjects: 0, leads: 0 }));

    // 1. 营收与尾款（统一口径：有订单时仅以订单管理净实收 paid - refund 为准，避免与学员项目重复累加；无订单时回退学员档案）
    const nonCancelledOrders = orders.filter(o => o && o.status !== 'cancelled');
    const hasOrderRecords = nonCancelledOrders.length > 0;

    let totalPaidRevenue = 0;
    let periodPaidRevenue = 0;
    let unpaidBalanceTotal = 0;
    const unpaidItems = [];

    if (hasOrderRecords) {
      nonCancelledOrders.forEach(o => {
        const st = o.status || 'pending';
        const total = Math.max(0, Number(o.totalAmount !== undefined ? o.totalAmount : o.amount) || 0);
        const paid = Math.max(0, Number(o.paidAmount !== undefined ? o.paidAmount : (st === 'paid' ? total : 0)) || 0);
        const ref = Math.max(0, Number(o.refundAmount) || 0);
        const netPaid = Math.max(0, paid - ref);
        totalPaidRevenue += netPaid;

        if (st !== 'refunded') {
          const dk = normDate(o.paidAt || o.createTime || o.createdAt);
          if (dk && dk >= startKey) {
            periodPaidRevenue += netPaid;
            if (bucketMap.has(dk)) bucketMap.get(dk).revenue += netPaid;
          }
        }

        if (st === 'pending' || st === 'partial') {
          const owe = Math.max(0, total - paid);
          if (owe > 0) {
            unpaidBalanceTotal += owe;
            unpaidItems.push({
              id: o.id || '',
              name: o.buyerName || o.clientName || o.studentName || '未命名学员',
              productName: o.productName || o.serviceName || '陪跑服务',
              oweAmount: owe,
              status: st,
              createTime: o.createTime || ''
            });
          }
        }
      });
    }

    let periodNewProjects = 0;
    projects.forEach(p => {
      if (!p) return;
      const total = Math.max(0, Number(p.totalAmount) || 0);
      const paid = Math.max(0, Number(p.paidAmount) || 0);
      const dk = normDate(p.createTime || p.startDate || p.createdAt);
      if (dk && dk >= startKey) {
        periodNewProjects += 1;
        if (bucketMap.has(dk)) bucketMap.get(dk).newProjects += 1;
      }
      if (!hasOrderRecords) {
        totalPaidRevenue += paid;
        if (dk && dk >= startKey) {
          periodPaidRevenue += paid;
          if (bucketMap.has(dk)) bucketMap.get(dk).revenue += paid;
        }
        if (total > paid) {
          const owe = total - paid;
          unpaidBalanceTotal += owe;
          unpaidItems.push({
            id: p.id,
            projectId: p.id,
            name: p.clientName || '学员',
            productName: p.serviceType || p.productName || '咨询陪跑',
            oweAmount: owe,
            status: 'partial',
            createTime: p.startDate || p.createTime || ''
          });
        }
      }
    });
    unpaidItems.sort((a, b) => b.oweAmount - a.oweAmount);

    // 2. 获客与线索
    let periodLeads = 0;
    leadSubs.forEach(l => {
      const dk = normDate(l && (l.createTime || l.submitTime));
      if (dk && dk >= startKey) {
        periodLeads += 1;
        if (bucketMap.has(dk)) bucketMap.get(dk).leads += 1;
      }
    });
    const totalVisitors = (sd.visitorStats && Number(sd.visitorStats.totalVisitors)) || visitors.length || 0;
    const totalViews = (sd.visitorStats && Number(sd.visitorStats.totalViews)) || 0;
    const totalLeadsCount = Math.max(leadSubs.length, (sd.visitorStats && Number(sd.visitorStats.totalLeads)) || 0);
    const leadConvRate = totalLeadsCount > 0 ? Math.min(100, Math.round((projects.length / totalLeadsCount) * 100)) : 0;

    // 3. 在营学员、待处理反馈/作业、掉队预警、即将结营续费窗口、口碑评分
    const activeProjects = projects.filter(p => (p.serviceStatus || (Number(p.currentStep) === 5 ? 'completed' : 'active')) !== 'completed');
    const pendingFeedbackItems = [];
    const ratings = [];
    const inactiveStudents = [];
    const renewalWindowStudents = [];

    projects.forEach(p => {
      const sessions = Array.isArray(p.sessions) ? p.sessions : [];
      sessions.forEach(s => {
        const r = Number(s && s.clientRating) || 0;
        if (r > 0) ratings.push(r);
        if (s && (s.clientFeedback || r > 0) && !s.consultantReply) {
          pendingFeedbackItems.push({
            kind: 'feedback',
            projectId: p.id,
            clientName: p.clientName || '学员',
            title: s.topic || '辅导反馈待回复',
            sub: s.clientFeedback ? String(s.clientFeedback).slice(0, 28) : `${r}星评价待回复`,
            time: s.date || ''
          });
        }
      });
    });

    homeworks.forEach(hw => {
      if (hw && (hw.status === 'submitted' || hw.status === 'pending')) {
        pendingFeedbackItems.push({
          kind: 'homework',
          projectId: hw.projectId || '',
          clientName: hw.studentName || hw.clientName || '学员',
          title: hw.nodeTitle || hw.title || '课后作业待批改',
          sub: '学员已提交作业，等待导师点评',
          time: hw.submitTime || hw.createTime || ''
        });
      }
    });

    activeProjects.forEach(p => {
      const sessions = Array.isArray(p.sessions) ? p.sessions : [];
      const latestSessionDate = sessions.reduce((best, s) => {
        const dk = normDate(s && (s.date || s.createTime));
        return dk && dk > best ? dk : best;
      }, '');
      const refDate = latestSessionDate || normDate(p.startDate || p.createTime);
      const silentDays = diffDaysFromToday(refDate);
      if (silentDays !== null && silentDays >= 10) {
        inactiveStudents.push({
          projectId: p.id,
          clientName: p.clientName || '学员',
          serviceType: p.serviceType || '陪跑全案',
          step: Number(p.currentStep) || 1,
          silentDays
        });
      }

      const step = Number(p.currentStep) || 1;
      const endDk = normDate(p.endDate || p.expireDate);
      const daysToEnd = endDk ? -diffDaysFromToday(endDk) : null;
      if (step >= 4 || (daysToEnd !== null && daysToEnd <= 30 && daysToEnd >= -7)) {
        renewalWindowStudents.push({
          projectId: p.id,
          clientName: p.clientName || '学员',
          serviceType: p.serviceType || '陪跑全案',
          step,
          daysToEnd,
          paidAmount: Number(p.paidAmount) || 0
        });
      }
    });
    inactiveStudents.sort((a, b) => b.silentDays - a.silentDays);
    renewalWindowStudents.sort((a, b) => (b.step - a.step) || (b.paidAmount - a.paidAmount));

    const avgRating = ratings.length ? (ratings.reduce((s, x) => s + x, 0) / ratings.length).toFixed(1) : '5.0';
    const goodRate = ratings.length ? Math.round((ratings.filter(r => r >= 4).length / ratings.length) * 100) : 100;
    const approvedCases = cases.filter(c => c && c.status === 'approved').length;

    // 4. 产品营收贡献排行
    const productStatMap = new Map();
    products.forEach(pr => {
      if (pr && pr.name) productStatMap.set(pr.name, { name: pr.name, studentCount: 0, revenue: 0 });
    });
    const addProductStat = (name, studentDelta, revDelta) => {
      const key = String(name || '定制陪跑全案').trim();
      if (!productStatMap.has(key)) productStatMap.set(key, { name: key, studentCount: 0, revenue: 0 });
      const row = productStatMap.get(key);
      row.studentCount += studentDelta;
      row.revenue += revDelta;
    };
    projects.forEach(p => {
      const pname = p.productName || p.serviceType || '定制陪跑全案';
      const rev = hasOrderRecords ? 0 : Math.max(0, Number(p.paidAmount) || 0);
      addProductStat(pname, 1, rev);
    });
    if (hasOrderRecords) {
      nonCancelledOrders.forEach(o => {
        const paid = Math.max(0, Number(o.paidAmount !== undefined ? o.paidAmount : o.amount) || 0);
        const ref = Math.max(0, Number(o.refundAmount) || 0);
        const netPaid = Math.max(0, paid - ref);
        addProductStat(o.productName || o.serviceName || '定制陪跑全案', o.projectId ? 0 : 1, netPaid);
      });
    }
    const productRanking = Array.from(productStatMap.values())
      .filter(x => x.studentCount > 0 || x.revenue > 0)
      .sort((a, b) => (b.revenue - a.revenue) || (b.studentCount - a.studentCount))
      .slice(0, 6);
    const maxProductRev = Math.max(1, ...productRanking.map(x => x.revenue));

    // 5. 渠道与引流品排行
    const channelItems = [];
    dispatchLinks.forEach(lk => {
      if (!lk) return;
      const leadsFromLink = leadSubs.filter(s => s && lk.code && String(s.linkCode || '').toUpperCase() === String(lk.code).toUpperCase()).length;
      channelItems.push({
        kind: '推广链接',
        name: lk.title || lk.channel || lk.code || '推广链接',
        views: Number(lk.clickCount || lk.visitCount) || 0,
        leads: Math.max(Number(lk.leadCount) || 0, leadsFromLink)
      });
    });
    leadMagnets.forEach(lm => {
      if (!lm) return;
      const leadsFromLm = leadSubs.filter(s => s && s.leadMagnetId === lm.id).length;
      channelItems.push({
        kind: lm.type === 'survey' ? '问卷' : (lm.type === 'evaluation' ? '测评' : '引流课'),
        name: lm.title || '引流品',
        views: Number(lm.viewCount) || 0,
        leads: Math.max(Number(lm.submitCount) || 0, leadsFromLm)
      });
    });
    channelItems.sort((a, b) => (b.leads - a.leads) || (b.views - a.views));
    const topChannels = channelItems.slice(0, 6);

    // 趋势图数据（90天按周聚合）
    const rawTrend = dateKeys.map(k => bucketMap.get(k));
    const chartPoints = (() => {
      if (days <= 30) {
        return rawTrend.map(pt => ({ label: pt.date.slice(5), fullDate: pt.date, revenue: pt.revenue, newProjects: pt.newProjects, leads: pt.leads }));
      }
      const grouped = [];
      for (let i = 0; i < rawTrend.length; i += 7) {
        const sl = rawTrend.slice(i, i + 7);
        if (!sl.length) continue;
        grouped.push({
          label: sl[0].date.slice(5),
          fullDate: `${sl[0].date} ~ ${sl[sl.length - 1].date}`,
          revenue: sl.reduce((s, x) => s + x.revenue, 0),
          newProjects: sl.reduce((s, x) => s + x.newProjects, 0),
          leads: sl.reduce((s, x) => s + x.leads, 0)
        });
      }
      return grouped;
    })();
    const metricMetaMap = {
      revenue: { label: '实收营收趋势', color: '#8d6238', fmt: v => formatMonitorMoney(v), total: periodPaidRevenue },
      newProjects: { label: '新增学员趋势', color: '#2b6cb0', fmt: v => `${v} 人`, total: periodNewProjects },
      leads: { label: '新增留资线索', color: '#2f855a', fmt: v => `${v} 条`, total: periodLeads }
    };
    const activeMetric = metricMetaMap[metric] || metricMetaMap.revenue;
    const maxChartVal = Math.max(1, ...chartPoints.map(p => Number(p[metric]) || 0));

    const storageBadgeText = storageUsage
      ? `存储 ${formatMonitorBytes(storageUsage.usedBytes)} / ${formatMonitorBytes(storageUsage.quotaBytes)}`
      : '';

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
        <div>
          <h3 style="font-size:16px;margin-bottom:2px;">📊 ${escapeHtml(tenant.studioName || '工作室')} · 经营看板</h3>
          <div style="font-size:12px;color:#7a6f64;">一屏掌握营收现金流、待收尾款、学员掉队预警、结营续费窗口与获客转化效果</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          ${storageBadgeText ? `<span style="padding:5px 10px;border-radius:8px;border:1px solid #e7dfd2;background:#faf7f1;font-size:12px;color:#4a3f35;font-weight:600;cursor:pointer;" id="btnDashStorage">${storageBadgeText}</span>` : ''}
          <div style="display:inline-flex;border:1px solid #e7dfd2;border-radius:8px;overflow:hidden;background:#faf7f1;">
            ${[7, 30, 90].map(d => `
              <button type="button" class="js-sd-days" data-days="${d}" style="border:none;padding:6px 12px;font-size:12px;cursor:pointer;font-weight:600;${days === d ? 'background:#241e1a;color:#fff;' : 'background:transparent;color:#5c5147;'}">近 ${d} 天</button>
            `).join('')}
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="btnDashRefresh">↻ 刷新</button>
        </div>
      </div>

      <div class="kpi-grid" style="margin-bottom:16px;">
        <div class="kpi-card">
          <div class="kpi-label">近 ${days} 天实收 / 累计实收净额</div>
          <div class="kpi-val">${formatMonitorMoney(periodPaidRevenue)}</div>
          <div class="kpi-sub">累计实收 ${formatMonitorMoney(totalPaidRevenue)}（${hasOrderRecords ? '订单净实收' : '按学员档案统计'}）${unpaidBalanceTotal > 0 ? ` · <span style="color:#b83227;font-weight:600;">待收尾款 ${formatMonitorMoney(unpaidBalanceTotal)}</span>` : ' · 无待收尾款'}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">获客访客 / 线索转化</div>
          <div class="kpi-val">${totalLeadsCount} <span style="font-size:13px;font-weight:500;color:#7a6f64;">条线索</span></div>
          <div class="kpi-sub">访客 ${totalVisitors} 人（${totalViews} 次浏览）· 留资成单率 ${leadConvRate}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">在营学员 / 今日待办</div>
          <div class="kpi-val">${activeProjects.length} <span style="font-size:13px;font-weight:500;color:#7a6f64;">人</span></div>
          <div class="kpi-sub">近 ${days} 天新增 ${periodNewProjects} 人 · <span style="color:${pendingFeedbackItems.length > 0 ? '#b83227' : '#2f855a'};font-weight:600;">${pendingFeedbackItems.length} 项待处理反馈/作业</span></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">学员口碑与好评率</div>
          <div class="kpi-val">${avgRating} <span style="font-size:13px;font-weight:500;color:#7a6f64;">/ 5.0</span></div>
          <div class="kpi-sub">好评率 ${goodRate}%（${ratings.length} 条评价）· 已沉淀 ${approvedCases} 篇公开案例</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin-bottom:16px;">
        <div class="card" style="margin-bottom:0;border:${unpaidItems.length ? '1.5px solid #e7c28a' : '1px solid #efe7db'};">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h3 style="font-size:14.5px;display:flex;align-items:center;gap:6px;">
              <span>💰 待收尾款清单</span>
              ${unpaidItems.length ? `<span class="badge badge-pending">${unpaidItems.length} 笔 · ${formatMonitorMoney(unpaidBalanceTotal)}</span>` : '<span class="badge badge-done">已清账</span>'}
            </h3>
            <button type="button" class="btn btn-outline btn-sm js-sd-go" data-view="svc_orders" style="padding:3px 9px;font-size:11.5px;">去订单管理 ›</button>
          </div>
          ${unpaidItems.length === 0 ? '<div style="font-size:12.5px;color:#8c7f72;padding:18px 0;text-align:center;">暂无待收尾款或分期未结订单。</div>' : `
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${unpaidItems.slice(0, 5).map(u => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;background:#faf7f1;border-radius:8px;border:1px solid #eee5d8;">
                  <div style="min-width:0;flex:1;">
                    <div style="font-size:13px;font-weight:700;color:#241e1a;">${escapeHtml(u.name)}</div>
                    <div style="font-size:11.5px;color:#7a6f64;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(u.productName)}</div>
                  </div>
                  <div style="text-align:right;flex-shrink:0;">
                    <div style="font-size:13px;font-weight:700;color:#b83227;">待收 ${formatMonitorMoney(u.oweAmount)}</div>
                    <div style="font-size:11px;color:#9a8f84;">${escapeHtml(u.createTime || '')}</div>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </div>

        <div class="card" style="margin-bottom:0;border:${pendingFeedbackItems.length ? '1.5px solid #e7b59a' : '1px solid #efe7db'};">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h3 style="font-size:14.5px;display:flex;align-items:center;gap:6px;">
              <span>🔔 待回复反馈 & 待批改作业</span>
              ${pendingFeedbackItems.length ? `<span class="badge badge-red">${pendingFeedbackItems.length} 项待办</span>` : '<span class="badge badge-done">已清零</span>'}
            </h3>
            <button type="button" class="btn btn-outline btn-sm js-sd-go" data-view="cockpit" style="padding:3px 9px;font-size:11.5px;">去驾驶舱 ›</button>
          </div>
          ${pendingFeedbackItems.length === 0 ? '<div style="font-size:12.5px;color:#8c7f72;padding:18px 0;text-align:center;">今日学员反馈和作业已全部处理完毕。</div>' : `
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${pendingFeedbackItems.slice(0, 5).map(item => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;background:#faf7f1;border-radius:8px;border:1px solid #eee5d8;">
                  <div style="min-width:0;flex:1;">
                    <div style="font-size:13px;font-weight:700;color:#241e1a;">
                      <span class="badge ${item.kind === 'homework' ? 'badge-gold' : 'badge-pending'}" style="font-size:10px;margin-right:4px;">${item.kind === 'homework' ? '作业' : '反馈'}</span>
                      ${escapeHtml(item.clientName)} · ${escapeHtml(item.title)}
                    </div>
                    <div style="font-size:11.5px;color:#7a6f64;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(item.sub)}</div>
                  </div>
                  ${item.projectId ? `<button type="button" class="btn btn-primary btn-sm js-sd-cockpit" data-pid="${escapeHtml(item.projectId)}" style="padding:3px 8px;font-size:11.5px;">去处理</button>` : ''}
                </div>
              `).join('')}
            </div>
          `}
        </div>

        <div class="card" style="margin-bottom:0;border:${inactiveStudents.length ? '1.5px solid #e7b59a' : '1px solid #efe7db'};">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h3 style="font-size:14.5px;display:flex;align-items:center;gap:6px;">
              <span>⚠️ 掉队 / 沉默学员预警（≥10天无辅导）</span>
              ${inactiveStudents.length ? `<span class="badge badge-red">${inactiveStudents.length} 人</span>` : '<span class="badge badge-done">全员跟进中</span>'}
            </h3>
            <button type="button" class="btn btn-outline btn-sm js-sd-go" data-view="svc_management" style="padding:3px 9px;font-size:11.5px;">服务管理 ›</button>
          </div>
          ${inactiveStudents.length === 0 ? '<div style="font-size:12.5px;color:#8c7f72;padding:18px 0;text-align:center;">所有在营学员近 10 天内均有辅导跟进记录。</div>' : `
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${inactiveStudents.slice(0, 5).map(st => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;background:#fff8f6;border-radius:8px;border:1px solid #f2dcd5;">
                  <div style="min-width:0;flex:1;">
                    <div style="font-size:13px;font-weight:700;color:#241e1a;">${escapeHtml(st.clientName)} <span style="font-size:11px;font-weight:500;color:#8c7f72;">· 第 ${st.step} 阶段</span></div>
                    <div style="font-size:11.5px;color:#a93b33;">已 ${st.silentDays} 天未记录辅导 · ${escapeHtml(st.serviceType)}</div>
                  </div>
                  <button type="button" class="btn btn-outline btn-sm js-sd-cockpit" data-pid="${escapeHtml(st.projectId)}" style="padding:3px 8px;font-size:11.5px;">立即跟进</button>
                </div>
              `).join('')}
            </div>
          `}
        </div>

        <div class="card" style="margin-bottom:0;border:${renewalWindowStudents.length ? '1.5px solid #cde2d3' : '1px solid #efe7db'};">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h3 style="font-size:14.5px;display:flex;align-items:center;gap:6px;">
              <span>🌟 即将结营 / 续费升单黄金窗口</span>
              ${renewalWindowStudents.length ? `<span class="badge badge-done">${renewalWindowStudents.length} 人可促续费</span>` : '<span class="badge badge-gold">暂无</span>'}
            </h3>
            <button type="button" class="btn btn-outline btn-sm js-sd-go" data-view="svc_management" style="padding:3px 9px;font-size:11.5px;">查看全部 ›</button>
          </div>
          ${renewalWindowStudents.length === 0 ? '<div style="font-size:12.5px;color:#8c7f72;padding:18px 0;text-align:center;">暂无处于第 4-5 阶段或 30 天内结营的学员。</div>' : `
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${renewalWindowStudents.slice(0, 5).map(st => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;background:#f7fbf8;border-radius:8px;border:1px solid #d9eadf;">
                  <div style="min-width:0;flex:1;">
                    <div style="font-size:13px;font-weight:700;color:#241e1a;">${escapeHtml(st.clientName)} <span class="badge badge-done" style="font-size:10px;margin-left:4px;">第 ${st.step} 阶段</span></div>
                    <div style="font-size:11.5px;color:#5c6b61;">${escapeHtml(st.serviceType)} · 已消费 ${formatMonitorMoney(st.paidAmount)}${st.daysToEnd !== null ? ` · 距结营 ${st.daysToEnd} 天` : ''}</div>
                  </div>
                  <button type="button" class="btn btn-primary btn-sm js-sd-cockpit" data-pid="${escapeHtml(st.projectId)}" style="padding:3px 8px;font-size:11.5px;">生成战报/续费</button>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      </div>

      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <h3 style="font-size:15px;">📈 工作室经营趋势（近 ${days} 天${days > 30 ? ' · 按周汇总' : ''}）</h3>
            <div style="font-size:12px;color:#7a6f64;margin-top:2px;">当前指标：<strong>${activeMetric.label}</strong> · 周期合计 <strong>${activeMetric.fmt(activeMetric.total)}</strong></div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${Object.keys(metricMetaMap).map(k => `
              <button type="button" class="btn btn-sm js-sd-metric ${metric === k ? 'btn-primary' : 'btn-outline'}" data-metric="${k}">${metricMetaMap[k].label}</button>
            `).join('')}
          </div>
        </div>
        <div style="background:#faf7f1;border:1px solid #e7dfd2;border-radius:12px;padding:16px 14px 10px;">
          <div style="display:flex;align-items:flex-end;gap:${chartPoints.length > 20 ? '4px' : '8px'};height:176px;padding-top:20px;border-bottom:1px solid #e2d8c9;">
            ${chartPoints.map(pt => {
              const val = Number(pt[metric]) || 0;
              const hPct = val > 0 ? Math.max(5, Math.round((val / maxChartVal) * 100)) : 0;
              const tip = `${pt.fullDate} · ${activeMetric.label}: ${activeMetric.fmt(val)}`;
              return `
                <div style="flex:1;min-width:0;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;" title="${escapeHtml(tip)}">
                  ${val > 0 && chartPoints.length <= 15 ? `<div style="font-size:10px;color:#5c5147;margin-bottom:3px;white-space:nowrap;">${metric === 'revenue' ? (val >= 10000 ? `${(val / 10000).toFixed(1)}w` : Math.round(val)) : val}</div>` : ''}
                  <div style="width:100%;max-width:34px;height:${hPct}%;background:${val > 0 ? activeMetric.color : '#ece4d7'};border-radius:5px 5px 0 0;min-height:${val > 0 ? '4px' : '2px'};"></div>
                </div>
              `;
            }).join('')}
          </div>
          <div style="display:flex;gap:${chartPoints.length > 20 ? '4px' : '8px'};margin-top:6px;">
            ${chartPoints.map((pt, idx) => {
              const showLabel = chartPoints.length <= 14 || idx === 0 || idx === chartPoints.length - 1 || idx % Math.ceil(chartPoints.length / 8) === 0;
              return `<div style="flex:1;min-width:0;text-align:center;font-size:10.5px;color:#8c7f72;white-space:nowrap;overflow:hidden;">${showLabel ? escapeHtml(pt.label) : ''}</div>`;
            }).join('')}
          </div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;">
        <div class="card" style="margin-bottom:0;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <h3 style="font-size:15px;">📦 产品营收与在营贡献排行</h3>
            <button type="button" class="btn btn-outline btn-sm js-sd-go" data-view="svc_products" style="padding:3px 9px;font-size:11.5px;">产品管理 ›</button>
          </div>
          ${productRanking.length === 0 ? '<div style="text-align:center;color:#999;padding:24px;font-size:12.5px;">暂无产品成交记录</div>' : `
            <div style="display:flex;flex-direction:column;gap:10px;">
              ${productRanking.map((pr, idx) => {
                const pct = Math.max(4, Math.round((pr.revenue / maxProductRev) * 100));
                return `
                  <div>
                    <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px;">
                      <span><strong style="color:#8d6238;margin-right:4px;">#${idx + 1}</strong><strong>${escapeHtml(pr.name)}</strong> <span style="color:#8c7f72;">(${pr.studentCount} 人)</span></span>
                      <strong>${formatMonitorMoney(pr.revenue)}</strong>
                    </div>
                    <div style="width:100%;height:7px;background:#eadfce;border-radius:999px;overflow:hidden;">
                      <div style="width:${pct}%;height:100%;background:#8d6238;border-radius:999px;"></div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <div class="card" style="margin-bottom:0;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <h3 style="font-size:15px;">📡 渠道与引流品获客排行</h3>
            <button type="button" class="btn btn-outline btn-sm js-sd-go" data-view="radar" style="padding:3px 9px;font-size:11.5px;">获客雷达 ›</button>
          </div>
          ${topChannels.length === 0 ? '<div style="text-align:center;color:#999;padding:24px;font-size:12.5px;">暂无推广链接或引流品数据，可前往「获客」模块创建</div>' : `
            <table class="data-table">
              <thead><tr><th>类型</th><th>渠道 / 引流品名称</th><th>浏览/点击</th><th>留资线索</th></tr></thead>
              <tbody>
                ${topChannels.map(ch => `
                  <tr>
                    <td><span class="badge badge-gold">${escapeHtml(ch.kind)}</span></td>
                    <td style="font-weight:600;">${escapeHtml(ch.name)}</td>
                    <td style="font-size:12.5px;">${ch.views}</td>
                    <td><strong style="color:#2f855a;">${ch.leads} 条</strong></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `}
        </div>
      </div>
    `;

    container.querySelectorAll('.js-sd-days').forEach(btn => {
      btn.addEventListener('click', () => {
        state.studioDashDays = Number(btn.dataset.days) || 30;
        renderStudioDashboardView(container);
      });
    });
    const refreshBtn = document.getElementById('btnDashRefresh');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        await refreshCurrentPortal(true);
        showToast('经营数据已刷新');
      });
    }
    const storageBtn = document.getElementById('btnDashStorage');
    if (storageBtn) {
      storageBtn.addEventListener('click', () => {
        state.studioModule = 'service';
        state.view = 'svc_library';
        renderShell();
      });
    }
    container.querySelectorAll('.js-sd-metric').forEach(btn => {
      btn.addEventListener('click', () => {
        state.studioDashMetric = btn.dataset.metric || 'revenue';
        renderStudioDashboardView(container);
      });
    });
    container.querySelectorAll('.js-sd-go').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetView = btn.dataset.view;
        if (!targetView) return;
        state.view = targetView;
        renderShell();
      });
    });
    container.querySelectorAll('.js-sd-cockpit').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.pid) state.selectedProjectId = btn.dataset.pid;
        state.studioModule = 'service';
        state.view = 'cockpit';
        renderShell();
      });
    });
  }

  async function renderPlatformInvites(container) {
    container.innerHTML = '<div class="card" style="text-align:center;color:#8d6238;">正在加载销售邀请码...</div>';
    let invites = [];
    try {
      const res = await API.listInvites();
      invites = res.invites || [];
    } catch (err) {
      container.innerHTML = `<div class="card" style="color:#a93b33;">${escapeHtml((err && err.message) || '加载邀请码失败')}</div>`;
      return;
    }
    state.platformInvites = invites;
    const baseUrl = API.getPublicBaseUrl();
    const isLocalBase = /^https?:\/\/(127\.0\.0\.1|localhost)/i.test(baseUrl);
    const presetName = key => (INVITE_PRESET_OPTIONS.find(p => p.key === key) || {}).name || key || '-';

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap;">
          <div style="flex:1;min-width:280px;">
            <h3 style="font-size:16px;margin-bottom:6px;">销售发码 → 导师扫码注册 → 自动开通独立工作室</h3>
            <div style="font-size:12px;color:#7a6f64;line-height:1.7;">
              ① 点「生成销售邀请码」并保存海报发给买系统的导师；② 导师微信扫码进入手机注册页，填写工作室信息；
              ③ 注册成功后自动开通独立工作室，页面直接给出 PC 交付后台地址，一键复制到电脑打开登录。
            </div>
          </div>
          <button class="btn btn-primary" id="btnNewInvite">+ 生成销售邀请码</button>
        </div>
        <div style="margin-top:14px;padding:12px;border-radius:10px;background:#faf7f1;border:1px solid #e7dfd2;">
          <div style="font-size:13px;font-weight:600;margin-bottom:6px;">邀请海报二维码与「驾驶舱地址」所用的公网域名</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input id="inviteBaseUrl" class="form-control" style="flex:1;min-width:260px;" value="${escapeHtml(baseUrl)}" placeholder="https://vip.你的域名.com" />
            <button class="btn btn-outline btn-sm" id="btnSaveBaseUrl">保存域名</button>
          </div>
          <div style="margin-top:8px;font-size:12px;line-height:1.7;color:${isLocalBase ? '#8a4f0a' : '#227447'};">
            ${isLocalBase
        ? '⚠️ 当前是本机地址：手机微信扫码无法访问。请把 pc-web 部署到已备案的 HTTPS 公网域名后，在此填入该域名（也可在 pc-web/.env.local 里设置 PUBLIC_BASE_URL）。'
        : '✅ 已使用公网域名生成注册链接，导师手机微信扫码即可打开。'}
          </div>
        </div>
      </div>

      <div class="card">
        <table class="data-table">
          <thead>
            <tr><th>邀请码</th><th>归属销售</th><th>开通内容</th><th>已入驻导师</th><th>有效期 / 状态</th><th>操作</th></tr>
          </thead>
          <tbody>
            ${invites.length === 0 ? '<tr><td colspan="6" style="text-align:center;color:#999;">暂无邀请码，点击右上角「生成销售邀请码」</td></tr>' : invites.map(inv => {
          const st = inviteStateInfo(inv);
          const used = Number(inv.usedCount) || 0;
          const max = Number(inv.maxUses) || 1;
          const records = inv.usedRecords || [];
          return `
                <tr>
                  <td><code style="font-size:13px;font-weight:700;">${escapeHtml(inv.code)}</code><div style="font-size:11px;color:#9a8f84;margin-top:3px;">${escapeHtml(inv.createTime || '')}</div></td>
                  <td><strong>${escapeHtml(inv.salesName)}</strong>${inv.salesPhone ? `<div style="font-size:12px;color:#7a6f64;">${escapeHtml(inv.salesPhone)}</div>` : ''}</td>
                  <td style="font-size:12px;line-height:1.7;">${escapeHtml(inv.plan)} · ${Number(inv.days) || 365} 天<br/>模板：${escapeHtml(presetName(inv.presetKey))}<br/><span style="color:#9a8f84;">海报：${escapeHtml(inv.brandTitle)} · ${escapeHtml(inv.productTitle)}</span></td>
                  <td style="font-size:12px;">
                    <strong>${used} / ${max}</strong>
                    ${records.length ? '<div style="margin-top:4px;color:#5c5249;line-height:1.6;">' + records.map(r => `${escapeHtml(r.studioName)}（${escapeHtml(r.ownerPhone)}）`).join('<br/>') + '</div>' : '<div style="color:#9a8f84;">暂无人注册</div>'}
                  </td>
                  <td style="font-size:12px;"><span class="badge ${st.cls}">${st.label}</span><div style="margin-top:4px;color:#7a6f64;">至 ${escapeHtml(inv.expireAt || '-')}</div></td>
                  <td style="white-space:nowrap;">
                    <button class="btn btn-primary btn-sm js-invite-poster" data-code="${escapeHtml(inv.code)}">🖼️ 邀请海报</button>
                    <button class="btn btn-outline btn-sm js-invite-copy" data-code="${escapeHtml(inv.code)}">复制链接</button>
                    <button class="btn btn-outline btn-sm js-invite-toggle" data-code="${escapeHtml(inv.code)}">${inv.status === 'active' ? '停用' : '启用'}</button>
                    <button class="btn btn-danger btn-sm js-invite-del" data-code="${escapeHtml(inv.code)}">删除</button>
                  </td>
                </tr>
              `;
        }).join('')}
          </tbody>
        </table>
      </div>
    `;

    const reload = () => renderPlatformInvites(document.getElementById('mainAppContent'));
    document.getElementById('btnNewInvite').addEventListener('click', openCreateInviteModal);
    document.getElementById('btnSaveBaseUrl').addEventListener('click', () => {
      const v = document.getElementById('inviteBaseUrl').value.trim();
      if (v && !/^https?:\/\//i.test(v)) { showToast('域名需以 http:// 或 https:// 开头'); return; }
      API.setPublicBaseUrl(v);
      showToast(v ? '已保存公网域名' : '已恢复为当前访问地址');
      reload();
    });
    container.querySelectorAll('.js-invite-poster').forEach(btn => btn.addEventListener('click', () => {
      const inv = invites.find(x => x.code === btn.dataset.code);
      if (inv) openInvitePosterModal(inv);
    }));
    container.querySelectorAll('.js-invite-copy').forEach(btn => btn.addEventListener('click', () => {
      copyText(API.buildInviteUrl(btn.dataset.code), '已复制注册链接，可直接发给导师');
    }));
    container.querySelectorAll('.js-invite-toggle').forEach(btn => btn.addEventListener('click', async () => {
      try { await API.toggleInviteStatus(btn.dataset.code); showToast('邀请码状态已更新'); reload(); } catch (err) { showToast(err.message); }
    }));
    container.querySelectorAll('.js-invite-del').forEach(btn => btn.addEventListener('click', async () => {
      if (!confirm('确认删除邀请码 ' + btn.dataset.code + '？已注册的工作室不受影响，但该码将无法再使用。')) return;
      try { await API.deleteInvite(btn.dataset.code); showToast('已删除'); reload(); } catch (err) { showToast(err.message); }
    }));
  }

  function openCreateInviteModal() {
    openModal(
      '生成销售邀请码',
      `
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">销售姓名 *</label><input id="ciSales" class="form-control" placeholder="如：林销售" /></div>
          <div class="form-group"><label class="form-label">销售手机（选填）</label><input id="ciSalesPhone" class="form-control" placeholder="便于导师联系" /></div>
          <div class="form-group"><label class="form-label">海报品牌名</label><input id="ciBrand" class="form-control" value="果石空间" /></div>
          <div class="form-group"><label class="form-label">邀请加入的产品名</label><input id="ciProduct" class="form-control" value="果石交付空间" /></div>
          <div class="form-group"><label class="form-label">开通套餐</label><select id="ciPlan" class="form-control">${INVITE_PLAN_OPTIONS.map(p => `<option value="${p}">${p}</option>`).join('')}</select></div>
          <div class="form-group"><label class="form-label">工作室有效天数</label><input id="ciDays" class="form-control" type="number" value="365" /></div>
          <div class="form-group"><label class="form-label">默认行业模板</label><select id="ciPreset" class="form-control">${INVITE_PRESET_OPTIONS.map(p => `<option value="${p.key}">${p.name}</option>`).join('')}</select></div>
          <div class="form-group"><label class="form-label">可注册次数（1=一人一码）</label><input id="ciMax" class="form-control" type="number" value="1" /></div>
          <div class="form-group"><label class="form-label">邀请码有效期（天）</label><input id="ciExpire" class="form-control" type="number" value="30" /></div>
        </div>
      `,
      '<button class="btn btn-outline" id="mCancel">取消</button><button class="btn btn-primary" id="mCreateInvite">生成并查看海报</button>'
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mCreateInvite').addEventListener('click', async () => {
      try {
        const res = await API.createInvite({
          salesName: document.getElementById('ciSales').value,
          salesPhone: document.getElementById('ciSalesPhone').value,
          brandTitle: document.getElementById('ciBrand').value,
          productTitle: document.getElementById('ciProduct').value,
          plan: document.getElementById('ciPlan').value,
          days: Number(document.getElementById('ciDays').value) || 365,
          presetKey: document.getElementById('ciPreset').value,
          maxUses: Number(document.getElementById('ciMax').value) || 1,
          expireDays: Number(document.getElementById('ciExpire').value) || 30
        });
        closeModal();
        showToast('邀请码已生成：' + res.invite.code);
        await renderPlatformInvites(document.getElementById('mainAppContent'));
        openInvitePosterModal(res.invite);
      } catch (err) { showToast(err.message); }
    });
  }

  function openInvitePosterModal(inv) {
    const url = API.buildInviteUrl(inv.code);
    openModal(
      `邀请海报 · ${inv.salesName}（${inv.code}）`,
      `
        <div style="text-align:center;">
          <canvas id="invitePosterCanvas" style="width:300px;max-width:100%;height:auto;border-radius:10px;box-shadow:0 6px 24px rgba(24,20,17,0.12);"></canvas>
          <div id="invitePosterErr" style="display:none;color:#a93b33;font-size:13px;margin-top:10px;"></div>
        </div>
        <div class="form-group" style="margin-top:14px;">
          <label class="form-label">导师注册链接（销售可直接转发）</label>
          <input id="invitePosterUrl" class="form-control" readonly value="${escapeHtml(url)}" />
        </div>
        <div style="font-size:12px;color:#7a6f64;line-height:1.7;">
          导师扫码后进入手机注册页，注册完成即自动开通独立工作室并拿到 PC 交付后台地址。
          ${/^https?:\/\/(127\.0\.0\.1|localhost)/i.test(url) ? '<br/><span style="color:#8a4f0a;">⚠️ 当前链接为本机地址，手机微信无法访问；请先在「销售发码入驻」页顶部保存公网域名。</span>' : ''}
        </div>
      `,
      `<button class="btn btn-outline" id="mCancel">关闭</button>
       <button class="btn btn-outline" id="btnPosterCopy">📋 复制注册链接</button>
       <button class="btn btn-outline" id="btnPosterOpen">🔗 新窗口体验注册</button>
       <button class="btn btn-primary" id="btnPosterDownload">💾 下载海报</button>`
    );
    const canvas = document.getElementById('invitePosterCanvas');
    try {
      window.SimpleQRCode.renderInvitePoster(canvas, {
        brandTitle: inv.brandTitle,
        productTitle: inv.productTitle,
        inviteUrl: url,
        inviteCode: inv.code,
        salesName: inv.salesName
      });
    } catch (err) {
      canvas.style.display = 'none';
      const errEl = document.getElementById('invitePosterErr');
      errEl.style.display = 'block';
      errEl.textContent = (err && err.message) || '海报生成失败';
    }
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('btnPosterCopy').addEventListener('click', () => copyText(url, '已复制注册链接，可直接发给导师'));
    document.getElementById('btnPosterOpen').addEventListener('click', () => window.open(url, '_blank'));
    document.getElementById('btnPosterDownload').addEventListener('click', () => {
      if (canvas.style.display === 'none') { showToast('海报尚未生成成功'); return; }
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `邀请海报-${inv.salesName}-${inv.code}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
  }

  // ==================== 平台视角 2：平台标准交付母版库 ====================
  let _platformContractsCache = null;
  let _platformContractFilter = { status: 'all', tenantId: '' };

  async function renderPlatformContracts(container) {
    container.innerHTML = '<div class="card" style="padding:32px;text-align:center;color:#8c8176;">正在加载平台与入驻导师的签约台账...</div>';
    let data;
    try {
      data = await API.platformContracts('list');
      _platformContractsCache = data;
    } catch (err) {
      container.innerHTML = `<div class="card" style="padding:24px;color:#b83227;">加载平台电子合同失败：${escapeHtml((err && err.message) || '请先部署新版云函数')}</div>`;
      return;
    }
    const allContracts = ((data && data.contracts) || []).filter(c => c.scope === 'platform');
    const tenants = (data && data.tenants) || [];
    const pCfg = (data && data.platformContractConfig) || { orgName: '北京果石教育科技有限公司', signProvider: 'native' };
    const orgName = pCfg.orgName || '北京果石教育科技有限公司';
    const isNativeDefault = (pCfg.signProvider || 'native') !== 'tencent';

    const filtered = allContracts.filter(c => {
      if (_platformContractFilter.status !== 'all' && c.status !== _platformContractFilter.status) return false;
      if (_platformContractFilter.tenantId && c.tenantId !== _platformContractFilter.tenantId) return false;
      return true;
    });

    const totalCount = allContracts.length;
    const signedStudioCount = new Set(allContracts.filter(c => c.status === 'signed' && c.tenantId && c.tenantId !== 'platform_hq').map(c => c.tenantId)).size;
    const pendingCount = allContracts.filter(c => c.status === 'pending').length;
    const signedCount = allContracts.filter(c => c.status === 'signed').length;

    const statusBadge = (st) => {
      if (st === 'signed') return '<span class="pill" style="background:#eef7ed;color:#2e6b29;border:1px solid #c9dec2;">✓ 已签署归档</span>';
      if (st === 'pending') return '<span class="pill" style="background:#fff6e5;color:#9a5d10;border:1px solid #eed2a0;">⏳ 待导师签署</span>';
      if (st === 'cancelled') return '<span class="pill" style="background:#f3f1ee;color:#7a7066;border:1px solid #ded7ce;">已作废</span>';
      return '<span class="pill">已结束</span>';
    };

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;padding:16px 20px;background:#f5faf4;border:1px solid #cfe2cb;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <div style="font-size:14.5px;font-weight:700;color:#255a21;">
              🏛️ 总控签约主体：<span>${escapeHtml(orgName)}</span>
              <span class="pill" style="margin-left:8px;background:#fff;color:#255a21;border:1px solid #b9d7b3;font-size:11.5px;">${isNativeDefault ? '小程序手写签 + PDF 归档（免费）' : '腾讯电子签'}</span>
            </div>
            <div style="font-size:12.5px;color:#5a6558;margin-top:4px;line-height:1.6;">
              用于平台以 <strong>${escapeHtml(orgName)}</strong> 为甲方，与入驻导师 / 工作室签署入驻与合作协议（与各工作室的学员合同完全隔离，不混显学员数据）。
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="btnPfCtCfg">⚙️ 总控模板与主体配置</button>
            <button type="button" class="btn btn-primary btn-sm" id="btnPfCtCreate">+ 发起导师签约</button>
          </div>
        </div>
      </div>

      <div class="kpi-grid" style="margin-bottom:16px;">
        <div class="kpi-card">
          <div class="kpi-label">平台合同总数</div>
          <div class="kpi-val">${totalCount}</div>
          <div class="kpi-sub">签约主体：${escapeHtml(orgName)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">已签约工作室</div>
          <div class="kpi-val" style="color:#8d6238;">${signedStudioCount}</div>
          <div class="kpi-sub">已完成平台合作签约的入驻工作室</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">待导师签署</div>
          <div class="kpi-val" style="color:#9a5d10;">${pendingCount}</div>
          <div class="kpi-sub">可发微信扫码直达手写签署页</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">已签署归档</div>
          <div class="kpi-val" style="color:#2e6b29;">${signedCount}</div>
          <div class="kpi-sub">支持一键下载标准 PDF 归档</div>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
          <h3 style="font-size:15px;font-weight:700;color:#221d19;margin:0;">入驻导师签约台账（${filtered.length}）</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <select id="pfCtTenantSel" class="form-control" style="width:auto;padding:5px 10px;font-size:12.5px;">
              <option value="">全部入驻工作室</option>
              ${tenants.map(t => `<option value="${escapeHtml(t.tenantId)}" ${_platformContractFilter.tenantId === t.tenantId ? 'selected' : ''}>${escapeHtml(t.studioName)}</option>`).join('')}
            </select>
            <select id="pfCtStatusSel" class="form-control" style="width:auto;padding:5px 10px;font-size:12.5px;">
              <option value="all" ${_platformContractFilter.status === 'all' ? 'selected' : ''}>全部状态</option>
              <option value="pending" ${_platformContractFilter.status === 'pending' ? 'selected' : ''}>待导师签署</option>
              <option value="signed" ${_platformContractFilter.status === 'signed' ? 'selected' : ''}>已签署归档</option>
              <option value="cancelled" ${_platformContractFilter.status === 'cancelled' ? 'selected' : ''}>已作废</option>
            </select>
          </div>
        </div>
        ${filtered.length === 0 ? `
          <div style="text-align:center;padding:42px 16px;color:#8c8176;font-size:13px;">
            暂无平台与入驻导师的签约记录。点击右上角「+ 发起导师签约」即可向入驻导师发起合作协议。
          </div>
        ` : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>协议名称</th>
                  <th>关联入驻工作室</th>
                  <th>签约导师</th>
                  <th>合作金额</th>
                  <th>签署方式</th>
                  <th>状态</th>
                  <th>发起 / 签署时间</th>
                  <th style="text-align:right;">操作</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map(c => {
                  const isNative = c.provider !== 'tencent' && !c.flowId;
                  return `
                  <tr>
                    <td><div style="font-weight:600;color:#221d19;">${escapeHtml(c.flowName || '平台合作协议')}</div></td>
                    <td><span style="font-size:12.5px;color:#3d352e;">${escapeHtml(c.targetStudioName || '未关联工作室')}</span></td>
                    <td>
                      <div style="font-weight:600;">${escapeHtml(c.clientName || '-')}</div>
                      <div style="font-size:11.5px;color:#8c8176;">${escapeHtml(c.clientPhone || '')}</div>
                    </td>
                    <td>${c.amount ? `¥${Number(c.amount).toLocaleString()}` : '-'}</td>
                    <td><span style="font-size:12px;color:#6e6359;">${isNative ? '小程序手写签（免费）' : '腾讯电子签'}</span></td>
                    <td>${statusBadge(c.status)}</td>
                    <td style="font-size:12px;color:#7a7066;">
                      <div>发起：${escapeHtml(c.createdAt || '-')}</div>
                      ${c.signedAt ? `<div style="color:#2e6b29;">签署：${escapeHtml(c.signedAt)}</div>` : ''}
                    </td>
                    <td style="text-align:right;white-space:nowrap;">
                      ${c.status === 'pending' ? `
                        <button type="button" class="btn btn-outline btn-sm js-pfct-signurl" data-id="${escapeHtml(c.id)}">${isNative ? '签署码' : '签署链接'}</button>
                        <button type="button" class="btn btn-outline btn-sm js-pfct-cancel" data-id="${escapeHtml(c.id)}" style="color:#b83227;">作废</button>
                      ` : ''}
                      ${c.status === 'signed' ? `
                        <button type="button" class="btn btn-primary btn-sm js-pfct-download" data-id="${escapeHtml(c.id)}">下载已签 PDF</button>
                      ` : ''}
                    </td>
                  </tr>
                `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;

    const rerender = () => renderPlatformContracts(container);
    document.getElementById('pfCtTenantSel').onchange = (e) => { _platformContractFilter.tenantId = e.target.value; rerender(); };
    document.getElementById('pfCtStatusSel').onchange = (e) => { _platformContractFilter.status = e.target.value; rerender(); };
    document.getElementById('btnPfCtCfg').onclick = () => openPlatformContractConfigModal(pCfg, rerender);
    document.getElementById('btnPfCtCreate').onclick = () => openPlatformCreateContractModal(pCfg, tenants, rerender);

    container.querySelectorAll('.js-pfct-signurl').forEach(btn => {
      btn.onclick = async () => {
        try {
          const r = await API.platformContracts('getSignUrl', { contractId: btn.dataset.id });
          const ct = r && r.contract;
          const isNative = ct && ct.provider !== 'tencent' && !ct.flowId;
          if (isNative) {
            const qrImg = (r && r.qrDataUrl) || '';
            const signPath = (ct && ct.signPath) || `/pages/contract/sign?id=${ct.id}`;
            openModal(
              `导师签署码 · ${(ct && ct.clientName) || ''}`,
              `<div style="font-size:13px;color:#3a342e;line-height:1.7;">
                <div style="margin-bottom:8px;">协议：<strong>${escapeHtml((ct && ct.flowName) || '')}</strong>（签约主体：<strong>${escapeHtml((ct && ct.orgName) || orgName)}</strong>）</div>
                ${qrImg ? `
                  <div style="text-align:center;padding:16px;background:#faf7f2;border:1px solid #eadcc8;border-radius:12px;margin-bottom:12px;">
                    <img src="${qrImg}" alt="微信签署码" style="width:200px;height:200px;display:block;margin:0 auto 8px;border-radius:8px;background:#fff;padding:6px;" />
                    <div style="font-size:12px;color:#6e6359;">右键保存发给入驻导师，微信扫码直达手写签署页</div>
                  </div>
                ` : `<div style="padding:10px 12px;background:#fff9ef;border:1px solid #eed5ab;border-radius:10px;font-size:12.5px;color:#8a5210;margin-bottom:10px;">暂未生成小程序码（${escapeHtml((r && r.qrError) || '')}）。导师可在小程序「我的 → 我的电子合同」中直接签署。</div>`}
                <div><div style="font-size:12px;color:#8c8176;margin-bottom:4px;">小程序签署页路径：</div><input class="form-control" readonly value="${escapeHtml(signPath)}" /></div>
              </div>`,
              `<button type="button" class="btn btn-outline btn-sm" id="btnPfCopyUrl">复制路径</button><button type="button" class="btn btn-primary btn-sm" id="btnPfCloseUrl">关闭</button>`
            );
            document.getElementById('btnPfCopyUrl').onclick = () => copyText(signPath, '已复制小程序签署路径');
            document.getElementById('btnPfCloseUrl').onclick = closeModal;
            return;
          }
          const url = (ct && (ct.signH5Url || ct.signPath)) || '';
          openModal(
            `签署链接 · ${(ct && ct.clientName) || ''}`,
            `<div style="font-size:13px;"><textarea class="form-control" rows="3" readonly>${escapeHtml(url)}</textarea></div>`,
            `<button type="button" class="btn btn-outline btn-sm" id="btnPfCopyUrl">复制链接</button><button type="button" class="btn btn-primary btn-sm" id="btnPfCloseUrl">关闭</button>`
          );
          document.getElementById('btnPfCopyUrl').onclick = () => copyText(url, '已复制签署链接');
          document.getElementById('btnPfCloseUrl').onclick = closeModal;
        } catch (err) {
          showToast((err && err.message) || '获取签署码失败');
        }
      };
    });

    container.querySelectorAll('.js-pfct-download').forEach(btn => {
      btn.onclick = async () => {
        try {
          const r = await API.platformContracts('download', { contractId: btn.dataset.id });
          if (r && r.downloadUrl) {
            window.open(r.downloadUrl, '_blank', 'noopener');
            showToast('已打开已签 PDF 归档文件');
          }
        } catch (err) {
          showToast((err && err.message) || '获取 PDF 失败');
        }
      };
    });

    container.querySelectorAll('.js-pfct-cancel').forEach(btn => {
      btn.onclick = async () => {
        if (!window.confirm('确认作废该待签署导师协议？')) return;
        try {
          await API.platformContracts('cancel', { contractId: btn.dataset.id });
          showToast('合同已作废');
          rerender();
        } catch (err) {
          showToast((err && err.message) || '作废失败');
        }
      };
    });
  }

  function openPlatformContractConfigModal(pCfg, onSaved) {
    const cur = pCfg || { orgName: '北京果石教育科技有限公司', signProvider: 'native', defaultAgreementText: '', templateId: '', notifySms: true };
    openModal(
      '总控平台 · 签约主体与协议模板配置',
      `
        <div class="form-group">
          <label class="form-label">总控签约主体（甲方企业全称）*</label>
          <input id="pfCfgOrg" class="form-control" value="${escapeHtml(cur.orgName || '北京果石教育科技有限公司')}" placeholder="如：北京果石教育科技有限公司" />
        </div>
        <div class="form-group">
          <label class="form-label">默认签署模式</label>
          <select id="pfCfgProv" class="form-control">
            <option value="native" ${cur.signProvider !== 'tencent' ? 'selected' : ''}>小程序手写签名 + PDF 归档（零费用，推荐）</option>
            <option value="tencent" ${cur.signProvider === 'tencent' ? 'selected' : ''}>腾讯电子签（付费第三方）</option>
          </select>
        </div>
        <div id="pfCfgNativeBox" class="${cur.signProvider === 'tencent' ? 'hidden' : ''}">
          <div class="form-group">
            <label class="form-label">总控默认合作协议正文模板</label>
            <textarea id="pfCfgAgree" class="form-control" rows="10" style="font-size:12.5px;line-height:1.65;">${escapeHtml(cur.defaultAgreementText || '')}</textarea>
            <div style="font-size:11.5px;color:#8c8176;margin-top:4px;">支持变量：<code>{{签约主体}}</code>、<code>{{合同名称}}</code>、<code>{{签约人姓名}}</code>、<code>{{学员手机号}}</code>、<code>{{合同金额}}</code>、<code>{{签署日期}}</code></div>
          </div>
        </div>
        <div id="pfCfgTxBox" class="${cur.signProvider === 'tencent' ? '' : 'hidden'}">
          <div class="form-group">
            <label class="form-label">腾讯电子签模板 ID</label>
            <input id="pfCfgTpl" class="form-control" value="${escapeHtml(cur.templateId || '')}" placeholder="输入 TemplateId" />
          </div>
        </div>
      `,
      '<button type="button" class="btn btn-outline btn-sm" id="pfCfgCancel">取消</button><button type="button" class="btn btn-primary btn-sm" id="pfCfgSave">保存配置</button>'
    );
    document.getElementById('pfCfgProv').onchange = (e) => {
      const isTx = e.target.value === 'tencent';
      document.getElementById('pfCfgNativeBox').classList.toggle('hidden', isTx);
      document.getElementById('pfCfgTxBox').classList.toggle('hidden', !isTx);
    };
    document.getElementById('pfCfgCancel').onclick = closeModal;
    document.getElementById('pfCfgSave').onclick = async () => {
      try {
        await API.platformContracts('saveConfig', {
          orgName: document.getElementById('pfCfgOrg').value.trim() || '北京果石教育科技有限公司',
          signProvider: document.getElementById('pfCfgProv').value,
          defaultAgreementText: document.getElementById('pfCfgAgree').value.trim(),
          templateId: document.getElementById('pfCfgTpl').value.trim()
        });
        closeModal();
        showToast('总控电子合同配置已保存');
        if (onSaved) onSaved();
      } catch (err) {
        showToast((err && err.message) || '保存失败');
      }
    };
  }

  function openPlatformCreateContractModal(pCfgArg, tenantsArg, onCreated) {
    const cached = _platformContractsCache || {};
    const pCfg = pCfgArg || cached.platformContractConfig || { orgName: '北京果石教育科技有限公司', signProvider: 'native', defaultAgreementText: '', templateId: '' };
    const tenants = tenantsArg || cached.tenants || (state.platformData && state.platformData.tenants) || [];
    const orgName = pCfg.orgName || '北京果石教育科技有限公司';
    const defaultProv = pCfg.signProvider || 'native';

    openModal(
      '发起平台电子合同',
      `
        <div class="form-group">
          <label class="form-label">总控签约主体（甲方）</label>
          <input id="pfCtOrg" class="form-control" value="${escapeHtml(orgName)}" readonly style="background:#faf7f2;font-weight:600;color:#2d241c;" />
        </div>
        <div class="form-group">
          <label class="form-label">关联入驻工作室（可选，自动带入主理人姓名与手机号）</label>
          <select id="pfCtTenant" class="form-control">
            <option value="">-- 手动填写签约人 --</option>
            ${tenants.map(t => `<option value="${escapeHtml(t.tenantId)}" data-name="${escapeHtml(t.ownerName || t.studioName || '')}" data-phone="${escapeHtml(t.ownerPhone || '')}">${escapeHtml(t.studioName || t.tenantId)}${t.ownerPhone ? `（${escapeHtml(t.ownerPhone)}）` : ''}</option>`).join('')}
          </select>
        </div>
        <div class="two-col-grid">
          <div class="form-group">
            <label class="form-label">合同名称 *</label>
            <input id="pfCtName" class="form-control" value="果石空间 SaaS 平台入驻合作协议" />
          </div>
          <div class="form-group">
            <label class="form-label">签署方式</label>
            <select id="pfCtProv" class="form-control">
              <option value="native" ${defaultProv !== 'tencent' ? 'selected' : ''}>小程序手写签 + PDF 归档（免费）</option>
              <option value="tencent" ${defaultProv === 'tencent' ? 'selected' : ''}>腾讯电子签（付费第三方）</option>
            </select>
          </div>
        </div>
        <div class="two-col-grid">
          <div class="form-group">
            <label class="form-label">乙方签约人姓名 *</label>
            <input id="pfCtClientName" class="form-control" placeholder="导师 / 合作方姓名" />
          </div>
          <div class="form-group">
            <label class="form-label">乙方手机号 *</label>
            <input id="pfCtClientPhone" class="form-control" placeholder="11 位手机号" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">合同金额（元，可选）</label>
          <input id="pfCtAmount" class="form-control" type="number" min="0" placeholder="如：3600" />
        </div>
        <div id="pfCtNativeWrap" class="${defaultProv === 'tencent' ? 'hidden' : ''}">
          <div class="form-group">
            <label class="form-label">协议正文（可直接微调，发起时自动替换变量）</label>
            <textarea id="pfCtAgree" class="form-control" rows="8" style="font-size:12.5px;line-height:1.65;">${escapeHtml(pCfg.defaultAgreementText || '')}</textarea>
          </div>
        </div>
        <div id="pfCtTxWrap" class="${defaultProv === 'tencent' ? '' : 'hidden'}">
          <div class="form-group">
            <label class="form-label">腾讯电子签模板 ID *</label>
            <input id="pfCtTpl" class="form-control" value="${escapeHtml(pCfg.templateId || '')}" placeholder="输入 TemplateId" />
          </div>
        </div>
      `,
      '<button type="button" class="btn btn-outline btn-sm" id="pfCtCancel">取消</button><button type="button" class="btn btn-primary btn-sm" id="pfCtSubmit">立即发起平台合同</button>'
    );

    document.getElementById('pfCtTenant').onchange = (e) => {
      const opt = e.target.options[e.target.selectedIndex];
      if (opt && opt.value) {
        if (opt.dataset.name) document.getElementById('pfCtClientName').value = opt.dataset.name;
        if (opt.dataset.phone) document.getElementById('pfCtClientPhone').value = opt.dataset.phone;
      }
    };
    document.getElementById('pfCtProv').onchange = (e) => {
      const isTx = e.target.value === 'tencent';
      document.getElementById('pfCtNativeWrap').classList.toggle('hidden', isTx);
      document.getElementById('pfCtTxWrap').classList.toggle('hidden', !isTx);
    };
    document.getElementById('pfCtCancel').onclick = closeModal;
    const subBtn = document.getElementById('pfCtSubmit');
    subBtn.onclick = async () => {
      if (subBtn.disabled) return;
      subBtn.disabled = true;
      subBtn.textContent = '正在发起...';
      try {
        await API.platformContracts('create', {
          orgName: document.getElementById('pfCtOrg').value.trim() || '北京果石教育科技有限公司',
          targetTenantId: document.getElementById('pfCtTenant').value,
          flowName: document.getElementById('pfCtName').value.trim(),
          provider: document.getElementById('pfCtProv').value,
          clientName: document.getElementById('pfCtClientName').value.trim(),
          clientPhone: document.getElementById('pfCtClientPhone').value.trim(),
          amount: Number(document.getElementById('pfCtAmount').value) || 0,
          agreementContent: document.getElementById('pfCtAgree').value.trim(),
          templateId: document.getElementById('pfCtTpl').value.trim()
        });
        closeModal();
        showToast('平台电子合同已发起！点击列表中的「签署码」即可发给对方微信扫码手写签');
        if (onCreated) onCreated();
        else renderShell();
      } catch (err) {
        showToast((err && err.message) || '发起失败');
        subBtn.disabled = false;
        subBtn.textContent = '立即发起平台合同';
      }
    };
  }

  function renderPlatformTemplates(container) {
    container.innerHTML = `
      <div class="card" style="margin-bottom:18px;">
        <h3 style="font-size:16px;margin-bottom:8px;">平台标准交付流程母版 · 线一：10 步运营录取与把关线</h3>
        <p style="font-size:12px;color:#7a6f64;margin-bottom:12px;">新导师入驻「果石空间」后即刻继承这套经过验证的陪跑营运营 SOP，系统自动将其中的 <code>{{studio}}</code> 和 <code>{{mentor}}</code> 替换为该工作室信息。</p>
        <div class="two-col-grid">
          ${WF.PIPELINE_STAGES.map(s => `
            <div class="pipe-box">
              <span class="pipe-box-lbl">STEP ${s.order} · ${escapeHtml(s.title)} (${escapeHtml(s.duration)})</span>
              <div style="font-size:12px;color:#2e2722;margin-bottom:4px;"><strong>关键动作：</strong>${escapeHtml(s.keyPoints)}</div>
              <div style="font-size:12px;color:#7a6f64;"><strong>要求产出：</strong>${escapeHtml(s.outputs)}</div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <h3 style="font-size:16px;margin-bottom:8px;">平台标准交付流程母版 · 线二：12 大驾驶舱板块 (${WF.getAllCockpitTasks().length} 个节点)</h3>
        <div class="two-col-grid">
          ${WF.COCKPIT_MODULES.map(m => `
            <div class="pipe-box">
              <span class="pipe-box-lbl">${m.moduleNo} · ${escapeHtml(m.moduleTitle)}（${m.tasks.length} 个交付节点）</span>
              <div style="font-size:12px;color:#554d46;">${m.tasks.map(t => escapeHtml(t.title)).join(' ｜ ')}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // ==================== 工作室视角 1：交付看板 ====================
  function renderBoardView(container) {
    const projects = state.studioData.projects || [];
    let sumPercent = 0;
    let pendingReplies = 0;
    projects.forEach(p => {
      const st = WF.calcProjectStats(p);
      sumPercent += st.taskPercent;
      pendingReplies += st.pendingFeedbackReplies;
    });
    const avgPercent = projects.length ? Math.round(sumPercent / projects.length) : 0;
    const leads = (state.studioData.visitorStats && state.studioData.visitorStats.totalLeads) || 0;

    const filtered = projects.filter(p => {
      if (state.boardStepFilter > 0 && Number(p.currentStep) !== state.boardStepFilter) return false;
      const kw = state.boardSearch.trim().toLowerCase();
      if (kw && !`${p.name} ${p.phone} ${p.industry} ${p.type}`.toLowerCase().includes(kw)) return false;
      return true;
    });

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">本工作室在营学员</div>
          <div class="kpi-val">${projects.length}</div>
          <div class="kpi-sub">已启用工作室隔离保护</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">驾驶舱平均交付进度</div>
          <div class="kpi-val">${avgPercent}%</div>
          <div class="kpi-sub">12 大板块 / ${WF.getAllCockpitTasks().length} 节点</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">待回复学员评价</div>
          <div class="kpi-val" style="color:${pendingReplies > 0 ? '#a93b33' : '#181411'}">${pendingReplies}</div>
          <div class="kpi-sub">实时同步学员小程序空间</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">名片高意向获客线索</div>
          <div class="kpi-val">${leads}</div>
          <div class="kpi-sub">仅统计本工作室专属名片</div>
        </div>
      </div>

      <div class="card">
        <div class="filter-bar">
          <div class="pill-tabs" id="boardStepPills">
            <button class="pill-tab ${state.boardStepFilter === 0 ? 'active' : ''}" data-step="0">全部 (${projects.length})</button>
            ${WF.DELIVERY_STEPS.map(s => {
      const cnt = projects.filter(p => Number(p.currentStep) === s.step).length;
      return `<button class="pill-tab ${state.boardStepFilter === s.step ? 'active' : ''}" data-step="${s.step}">${s.code} ${s.title} (${cnt})</button>`;
    }).join('')}
          </div>
          <input id="boardSearchInput" class="form-control" style="max-width:250px;" placeholder="搜索学员姓名/手机号/行业..." value="${escapeHtml(state.boardSearch)}" />
        </div>

        <table class="data-table">
          <thead>
            <tr>
              <th>学员 / 行业</th>
              <th>当前闭环阶段</th>
              <th>运营把关线</th>
              <th>12大驾驶舱进度</th>
              <th>战果对比</th>
              <th>评价响应</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.length === 0 ? '<tr><td colspan="7" style="text-align:center;color:#999;padding:30px;">暂无符合条件的学员档案</td></tr>' : filtered.map(p => {
      const st = WF.calcProjectStats(p);
      return `
                <tr>
                  <td>
                    <div style="font-weight:700;">${escapeHtml(p.name)} <span style="font-size:12px;color:#888;">(${escapeHtml(p.phone)})</span></div>
                    <div style="font-size:12px;color:#7a6f64;">${escapeHtml(p.industry)}</div>
                  </td>
                  <td><span class="badge badge-gold">${escapeHtml(p.stepName)}</span></td>
                  <td>
                    <div class="progress-bar-wrap"><div class="progress-bar-fill" style="width:${st.pipePercent}%"></div></div>
                    <span>${st.pipeDone}/${st.pipeTotal}</span>
                  </td>
                  <td>
                    <div class="progress-bar-wrap"><div class="progress-bar-fill" style="width:${st.taskPercent}%"></div></div>
                    <span>${st.taskDone}/${st.taskTotal} (${st.taskPercent}%)</span>
                  </td>
                  <td style="font-size:12px;">${escapeHtml((p.metrics && p.metrics.ticketBefore) || '-')} → <strong style="color:#8d6238;">${escapeHtml((p.metrics && p.metrics.ticketAfter) || '-')}</strong></td>
                  <td>${st.pendingFeedbackReplies > 0 ? `<span class="badge badge-red">${st.pendingFeedbackReplies} 待回复</span>` : '<span class="badge badge-done">已全部响应</span>'}</td>
                  <td style="white-space:nowrap;">
                    <button class="btn btn-primary btn-sm js-enter-cockpit" data-id="${escapeHtml(p.id)}">进入陪跑驾驶舱 ›</button>
                    ${canManageCurrentStudio() ? `<button class="btn btn-danger btn-sm js-del-project" data-id="${escapeHtml(p.id)}" style="margin-left:6px;">删除</button>` : ''}
                  </td>
                </tr>
              `;
    }).join('')}
          </tbody>
        </table>
      </div>
    `;

    container.querySelectorAll('#boardStepPills .pill-tab').forEach(btn => {
      btn.addEventListener('click', () => { state.boardStepFilter = Number(btn.dataset.step); renderBoardView(container); });
    });
    const searchEl = document.getElementById('boardSearchInput');
    if (searchEl) searchEl.addEventListener('input', e => { state.boardSearch = e.target.value; renderBoardView(container); });
    container.querySelectorAll('.js-enter-cockpit').forEach(btn => {
      btn.addEventListener('click', () => { state.selectedProjectId = btn.dataset.id; state.view = 'cockpit'; renderShell(); });
    });
    container.querySelectorAll('.js-del-project').forEach(btn => {
      btn.addEventListener('click', () => {
        const hit = (state.studioData.projects || []).find(p => p.id === btn.dataset.id);
        confirmAndDeleteProject(hit);
      });
    });
  }

  // ==================== 工作室视角 2：学员陪跑驾驶舱 ====================
  function renderCockpitView(container) {
    const projects = state.studioData.projects || [];
    const proj = getSelectedProject();
    if (!proj) {
      container.innerHTML = `<div class="card" style="text-align:center;padding:50px;">本工作室暂无学员档案，请点击右上角「+ 新建学员建档」开通第一位学员。</div>`;
      return;
    }

    const stats = WF.calcProjectStats(proj);

    container.innerHTML = `
      <div class="cockpit-layout">
        <aside class="student-list-panel">
          <div style="font-weight:700;font-size:14px;margin-bottom:8px;">本工作室学员 (${projects.length})</div>
          <input id="cockpitSearchInput" class="form-control" style="padding:7px 10px;font-size:13px;" placeholder="搜索姓名/手机号..." value="${escapeHtml(state.cockpitSearch)}" />
          <div id="cockpitStudentList"></div>
        </aside>

        <div>
          <div class="hero-student-card">
            <div class="hsc-top">
              <div>
                <div class="hsc-name">${escapeHtml(proj.name)} · <span style="font-size:15px;font-weight:500;color:#e2b678;">${escapeHtml(proj.industry)}</span></div>
                <div class="hsc-sub">方案：${escapeHtml(proj.type)} ｜ 手机：${escapeHtml(proj.phone)} ｜ 运营线：${stats.pipeDone}/${stats.pipeTotal} ｜ 驾驶舱：${stats.taskDone}/${stats.taskTotal} (${stats.taskPercent}%)</div>
              </div>
              <div class="hsc-actions">
                <button class="btn btn-outline btn-sm" id="btnCopyClientPass">📋 复制客户账号密码</button>
                <button class="btn btn-outline btn-sm" id="btnStageReport">🏆 阶段复盘战报</button>
                <button class="btn btn-primary btn-sm" id="btnPrintReport">🖨️ 导出 PDF 报告</button>
              </div>
            </div>

            <div class="step-track">
              ${WF.DELIVERY_STEPS.map(s => {
      const cls = Number(proj.currentStep) === s.step ? 'current' : (Number(proj.currentStep) > s.step ? 'passed' : '');
      return `<button type="button" class="step-node-btn ${cls} js-set-step" data-step="${s.step}"><div style="font-size:11px;opacity:0.8;">STEP ${s.code}</div><div style="font-size:13px;font-weight:700;">${s.title}</div></button>`;
    }).join('')}
            </div>
          </div>

          <div class="workspace-tabs" id="cockpitSubTabs">
            <button class="w-tab ${state.cockpitSubTab === 'pipeline' ? 'active' : ''}" data-tab="pipeline">1. 运营录取线 (${stats.pipeDone}/${stats.pipeTotal})</button>
            <button class="w-tab ${state.cockpitSubTab === 'cockpit' ? 'active' : ''}" data-tab="cockpit">2. 12大驾驶舱 (${stats.taskDone}/${stats.taskTotal})</button>
            <button class="w-tab ${state.cockpitSubTab === 'sessions' ? 'active' : ''}" data-tab="sessions">3. 1V1咨询与反馈 (${(proj.sessions || []).length})</button>
            <button class="w-tab ${state.cockpitSubTab === 'deliverables' ? 'active' : ''}" data-tab="deliverables">4. 交付文档与战果 (${(proj.deliverables || []).length})</button>
            <button class="w-tab ${state.cockpitSubTab === 'profile' ? 'active' : ''}" data-tab="profile">5. 档案与凭据</button>
          </div>

          <div id="cockpitSubBody"></div>
        </div>
      </div>
    `;

    function renderSideStudentList() {
      const listEl = document.getElementById('cockpitStudentList');
      if (!listEl) return;
      const kw = (state.cockpitSearch || '').trim().toLowerCase();
      const sideProjects = projects.filter(p => !kw || `${p.name} ${p.phone} ${p.industry}`.toLowerCase().includes(kw));
      if (!sideProjects.length) {
        listEl.innerHTML = `<div style="text-align:center;padding:24px 10px;color:#8c8175;font-size:13px;">未找到匹配学员</div>`;
        return;
      }
      listEl.innerHTML = sideProjects.map(p => {
        const st = WF.calcProjectStats(p);
        return `
              <div class="student-card ${p.id === proj.id ? 'active' : ''} js-select-student" data-id="${escapeHtml(p.id)}">
                <div class="sc-top">
                  <span class="sc-name">${escapeHtml(p.name)}</span>
                  <span class="badge badge-gold">${escapeHtml(p.stepName)}</span>
                </div>
                <div class="sc-meta">${escapeHtml(p.industry)}</div>
                <div style="display:flex;justify-content:space-between;font-size:12px;">
                  <span>驾驶舱 ${st.taskDone}/${st.taskTotal} (${st.taskPercent}%)</span>
                  ${st.pendingFeedbackReplies > 0 ? '<span style="color:#a93b33;font-weight:700;">● 待回复</span>' : ''}
                </div>
              </div>
            `;
      }).join('');
      listEl.querySelectorAll('.js-select-student').forEach(card => {
        card.addEventListener('click', () => { state.selectedProjectId = card.dataset.id; renderCockpitView(container); });
      });
    }
    renderSideStudentList();

    document.getElementById('cockpitSearchInput').addEventListener('input', e => {
      state.cockpitSearch = e.target.value;
      renderSideStudentList();
    });
    container.querySelectorAll('.js-set-step').forEach(btn => {
      btn.addEventListener('click', async () => {
        try {
          const res = await API.updateProject(getActiveTenantId(), proj.id, { currentStep: Number(btn.dataset.step) });
          if (res && res.ok) { replaceProjectInState(res.project); renderCockpitView(container); showToast(`已推进至 ${res.project.stepName}`); }
          else showToast((res && res.message) || '阶段更新失败，请稍后重试');
        } catch (err) {
          showToast((err && err.message) || '阶段更新失败，请稍后重试');
        }
      });
    });
    document.getElementById('btnCopyClientPass').addEventListener('click', () => {
      const studio = state.studioData.tenant || {};
      const rawPass = (state.studioData.clientPasswords || {})[proj.phone];
      const isEncrypted = API.getMode() === 'cloud'
        ? (!rawPass || String(rawPass).includes('加密'))
        : String(rawPass || '').includes('加密');
      if (isEncrypted) {
        copyText(`【${studio.studioName || '果石空间'}】专属交付空间账号\n登录手机号：${proj.phone}\n登录密码：请联系导师重置后获取\n专属小程序入口：/pages/index/index?tenantId=${studio.tenantId || ''}`, '密码已加密保护：已复制手机号与入口，如需明文密码请在「5. 档案与凭据」重置');
        return;
      }
      const pass = rawPass || proj.phone.slice(-6);
      copyText(`【${studio.studioName || '果石空间'}】专属交付空间账号\n登录手机号：${proj.phone}\n登录密码：${pass}\n专属小程序入口：/pages/index/index?tenantId=${studio.tenantId || ''}`, '账号密码与专属入口已复制');
    });
    document.getElementById('btnStageReport').addEventListener('click', () => {
      if (window.YZService && window.YZService.openStageReportModal) window.YZService.openStageReportModal(proj, moduleCtx());
    });
    document.getElementById('btnPrintReport').addEventListener('click', () => printStudentReport(proj, stats));
    container.querySelectorAll('#cockpitSubTabs .w-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        state.cockpitSubTab = tab.dataset.tab;
        renderCockpitSubBody(proj);
        container.querySelectorAll('#cockpitSubTabs .w-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === state.cockpitSubTab));
      });
    });
    renderCockpitSubBody(proj);
  }

  function replaceProjectInState(updated) {
    if (!updated || !updated.id) return;
    if (!Array.isArray(state.studioData.projects)) state.studioData.projects = [];
    const normalized = ensureProjectStructure(updated);
    const idx = state.studioData.projects.findIndex(p => p.id === updated.id);
    if (idx !== -1) state.studioData.projects[idx] = normalized;
    else state.studioData.projects.unshift(normalized);
  }

  function renderCockpitSubBody(proj) {
    const body = document.getElementById('cockpitSubBody');
    if (state.cockpitSubTab === 'pipeline') renderPipelineTab(body, proj);
    else if (state.cockpitSubTab === 'cockpit') renderCockpitTasksTab(body, proj);
    else if (state.cockpitSubTab === 'sessions') renderSessionsTab(body, proj);
    else if (state.cockpitSubTab === 'deliverables') renderDeliverablesTab(body, proj);
    else if (state.cockpitSubTab === 'profile') renderProfileTab(body, proj);
  }

  function renderPipelineTab(body, proj) {
    const studio = state.studioData.tenant || {};
    const pipeMap = {};
    (proj.campPipeline || []).forEach(item => { pipeMap[item.stageId] = item; });

    body.innerHTML = WF.PIPELINE_STAGES.map(stage => {
      const rec = pipeMap[stage.id] || { stageId: stage.id, status: 'pending', assignee: WF.renderScript(stage.ownerRole, proj, studio), recordingUrl: '', note: '' };
      const renderedScript = WF.renderScript(stage.script, proj, studio);
      return `
        <div class="pipe-item">
          <div class="pipe-head">
            <div>
              <span class="badge badge-gold">STEP ${stage.order} · ${escapeHtml(stage.phase)}</span>
              <span class="pipe-title" style="margin-left:8px;">${escapeHtml(stage.title)}</span>
              <span style="font-size:12px;color:#7a6f64;margin-left:6px;">(${escapeHtml(stage.duration)})</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              ${statusBadgeHtml(rec.status)}
              <select class="form-control js-pipe-status" data-stage="${stage.id}" style="width:auto;padding:4px 8px;font-size:12px;">
                <option value="pending" ${rec.status === 'pending' ? 'selected' : ''}>待开始</option>
                <option value="in_progress" ${rec.status === 'in_progress' ? 'selected' : ''}>进行中</option>
                <option value="done" ${rec.status === 'done' ? 'selected' : ''}>已完成</option>
              </select>
            </div>
          </div>
          <div class="pipe-grid">
            <div class="pipe-box"><span class="pipe-box-lbl">责任角色</span>${escapeHtml(WF.renderScript(stage.ownerRole, proj, studio))}</div>
            <div class="pipe-box"><span class="pipe-box-lbl">关键执行点</span>${escapeHtml(stage.keyPoints)}</div>
            <div class="pipe-box"><span class="pipe-box-lbl">要求产出物</span>${escapeHtml(stage.outputs)}</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px;">
            <input class="tr-input js-pipe-assignee" data-stage="${stage.id}" placeholder="执行人" value="${escapeHtml(rec.assignee || '')}" style="min-width:120px;" />
            <input class="tr-input js-pipe-rec" data-stage="${stage.id}" placeholder="会议回放 / 录音 / 凭证链接" value="${escapeHtml(rec.recordingUrl || '')}" />
            <input class="tr-input js-pipe-note" data-stage="${stage.id}" placeholder="导师批注备注..." value="${escapeHtml(rec.note || '')}" style="flex:1;" />
            <button class="btn btn-outline btn-sm js-save-pipe" data-stage="${stage.id}">保存</button>
          </div>
          <div class="script-preview">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
              <strong style="color:#8d6238;">💬 标准话术（已自动代入本工作室与「${escapeHtml(proj.name)}」）</strong>
              <button class="btn btn-outline btn-sm js-copy-pipe-script" data-stage="${stage.id}">一键复制话术</button>
            </div>
            <div>${escapeHtml(renderedScript)}</div>
          </div>
        </div>
      `;
    }).join('');

    async function saveStage(stageId, overrideStatus) {
      const nextPipe = WF.PIPELINE_STAGES.map(st => {
        const cur = (proj.campPipeline || []).find(x => x.stageId === st.id) || { stageId: st.id, status: 'pending' };
        if (st.id !== stageId) return cur;
        return {
          ...cur,
          status: overrideStatus || body.querySelector(`.js-pipe-status[data-stage="${stageId}"]`).value,
          assignee: body.querySelector(`.js-pipe-assignee[data-stage="${stageId}"]`).value.trim(),
          recordingUrl: body.querySelector(`.js-pipe-rec[data-stage="${stageId}"]`).value.trim(),
          note: body.querySelector(`.js-pipe-note[data-stage="${stageId}"]`).value.trim(),
          updatedAt: new Date().toISOString().slice(0, 10)
        };
      });
      try {
        const mainEl = document.getElementById('mainAppContent');
        const winY = window.scrollY;
        const mainTop = mainEl ? mainEl.scrollTop : 0;
        const res = await API.updateProject(getActiveTenantId(), proj.id, { campPipeline: nextPipe });
        if (res && res.ok) {
          replaceProjectInState(res.project);
          renderCockpitView(mainEl);
          window.scrollTo(0, winY);
          if (mainEl) mainEl.scrollTop = mainTop;
          showToast('运营线节点已保存');
        } else {
          showToast((res && res.message) || '保存失败，请稍后重试');
        }
      } catch (err) {
        showToast((err && err.message) || '保存失败，请稍后重试');
      }
    }

    body.querySelectorAll('.js-pipe-status').forEach(sel => sel.addEventListener('change', () => saveStage(sel.dataset.stage, sel.value)));
    body.querySelectorAll('.js-save-pipe').forEach(btn => btn.addEventListener('click', () => saveStage(btn.dataset.stage)));
    body.querySelectorAll('.js-copy-pipe-script').forEach(btn => {
      btn.addEventListener('click', () => {
        const st = WF.PIPELINE_STAGES.find(s => s.id === btn.dataset.stage);
        if (st) copyText(WF.renderScript(st.script, proj, studio), '已复制话术');
      });
    });
  }

  function renderCockpitTasksTab(body, proj) {
    const studio = state.studioData.tenant || {};
    const progressMap = proj.cockpitProgress || {};

    const modulesHtml = WF.COCKPIT_MODULES.map(mod => {
      const tasks = mod.tasks.filter(t => {
        const st = (progressMap[t.id] && progressMap[t.id].status) || 'pending';
        if (state.cockpitTaskFilter === 'milestone') return t.isMilestone;
        if (state.cockpitTaskFilter === 'pending') return st !== 'done';
        if (state.cockpitTaskFilter === 'done') return st === 'done';
        return true;
      });
      if (!tasks.length) return '';
      const modDone = mod.tasks.filter(t => (progressMap[t.id] && progressMap[t.id].status) === 'done').length;
      const expanded = !!state.expandedModules[mod.moduleId];
      return `
          <div class="cockpit-mod">
            <div class="cm-header js-toggle-mod" data-mod="${mod.moduleId}">
              <div>
                <div class="cm-title">${mod.moduleNo} · ${escapeHtml(mod.moduleTitle)} <span class="badge ${modDone === mod.tasks.length ? 'badge-done' : 'badge-gold'}" style="margin-left:8px;">${modDone}/${mod.tasks.length}</span></div>
                <div class="cm-sub">${escapeHtml(mod.summary)}</div>
              </div>
              <span style="font-size:13px;color:#8d6238;font-weight:600;">${expanded ? '收起 ▲' : '展开 ▼'}</span>
            </div>
            <div class="cm-body ${expanded ? '' : 'hidden'}">
              ${tasks.map(task => {
        const rec = progressMap[task.id] || { status: 'pending', attachment: '', note: '', rating: null, reviewText: '' };
        const avg = rec.rating ? ((Number(rec.rating.professional || 5) + Number(rec.rating.attitude || 5) + Number(rec.rating.response || 5) + Number(rec.rating.result || 5)) / 4).toFixed(1) : '';
        return `
                  <div class="task-row">
                    <div class="tr-top">
                      <div>
                        <div class="tr-title">${escapeHtml(task.title)} <span class="badge badge-pending" style="margin-left:6px;">${escapeHtml(task.formType)}</span></div>
                        <div class="tr-desc">${escapeHtml(WF.renderScript(task.detail, proj, studio))}</div>
                      </div>
                      <div style="display:flex;align-items:center;gap:6px;">
                        ${statusBadgeHtml(rec.status)}
                        <select class="form-control js-task-status" data-task="${task.id}" style="width:auto;padding:4px 8px;font-size:12px;">
                          <option value="pending" ${rec.status === 'pending' ? 'selected' : ''}>待开始</option>
                          <option value="in_progress" ${rec.status === 'in_progress' ? 'selected' : ''}>进行中</option>
                          <option value="done" ${rec.status === 'done' ? 'selected' : ''}>已完成</option>
                        </select>
                      </div>
                    </div>
                    <div class="tr-meta">
                      <input class="tr-input js-task-att" data-task="${task.id}" placeholder="作业/截图附件说明或链接" value="${escapeHtml(rec.attachment || '')}" />
                      <input class="tr-input js-task-note" data-task="${task.id}" placeholder="助教批注" value="${escapeHtml(rec.note || '')}" style="flex:1;" />
                      <button class="btn btn-outline btn-sm js-save-task" data-task="${task.id}">保存</button>
                      <button class="btn btn-outline btn-sm js-copy-task-script" data-task="${task.id}">💬 复制话术</button>
                      ${task.hasRating ? `<button class="btn btn-primary btn-sm js-open-rating-modal" data-task="${task.id}">★ 4维打星与复盘</button>` : ''}
                    </div>
                    ${rec.reviewText || rec.rating ? `
                      <div class="review-preview">
                        ${rec.rating ? `<div style="font-weight:700;color:#8d6238;margin-bottom:4px;">★ 综合 ${avg} 分（专业 ${rec.rating.professional || 5} / 态度 ${rec.rating.attitude || 5} / 响应 ${rec.rating.response || 5} / 结果 ${rec.rating.result || 5}）</div>` : ''}
                        ${rec.reviewText ? `<div style="white-space:pre-wrap;">${escapeHtml(rec.reviewText)}</div>` : ''}
                      </div>
                    ` : ''}
                  </div>
                `;
      }).join('')}
            </div>
          </div>
        `;
    }).join('');

    body.innerHTML = `
      <div class="card" style="margin-bottom:14px;padding:14px 16px;">
        <div class="filter-bar" style="margin-bottom:0;">
          <div class="pill-tabs" id="cockpitTaskFilters">
            <button class="pill-tab ${state.cockpitTaskFilter === 'all' ? 'active' : ''}" data-filter="all">全部 (${WF.getAllCockpitTasks().length})</button>
            <button class="pill-tab ${state.cockpitTaskFilter === 'milestone' ? 'active' : ''}" data-filter="milestone">★ 4维打星里程碑</button>
            <button class="pill-tab ${state.cockpitTaskFilter === 'pending' ? 'active' : ''}" data-filter="pending">待推进 / 进行中</button>
            <button class="pill-tab ${state.cockpitTaskFilter === 'done' ? 'active' : ''}" data-filter="done">已完成</button>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-outline btn-sm" id="btnExpandAllMods">全部展开</button>
            <button class="btn btn-outline btn-sm" id="btnCollapseAllMods">全部收起</button>
          </div>
        </div>
      </div>

      ${modulesHtml || '<div class="card" style="text-align:center;padding:36px 20px;color:#8c8175;font-size:13px;">当前筛选条件下暂无任务节点</div>'}
    `;

    body.querySelectorAll('#cockpitTaskFilters .pill-tab').forEach(btn => {
      btn.addEventListener('click', () => { state.cockpitTaskFilter = btn.dataset.filter; renderCockpitTasksTab(body, proj); });
    });
    document.getElementById('btnExpandAllMods').addEventListener('click', () => { WF.COCKPIT_MODULES.forEach(m => { state.expandedModules[m.moduleId] = true; }); renderCockpitTasksTab(body, proj); });
    document.getElementById('btnCollapseAllMods').addEventListener('click', () => { state.expandedModules = {}; renderCockpitTasksTab(body, proj); });
    body.querySelectorAll('.js-toggle-mod').forEach(hd => {
      hd.addEventListener('click', () => { state.expandedModules[hd.dataset.mod] = !state.expandedModules[hd.dataset.mod]; renderCockpitTasksTab(body, proj); });
    });

    async function saveTask(taskId, overrideStatus) {
      const next = { ...(proj.cockpitProgress || {}) };
      const prev = next[taskId] || {};
      next[taskId] = {
        ...prev,
        status: overrideStatus || body.querySelector(`.js-task-status[data-task="${taskId}"]`).value,
        attachment: body.querySelector(`.js-task-att[data-task="${taskId}"]`).value.trim(),
        note: body.querySelector(`.js-task-note[data-task="${taskId}"]`).value.trim(),
        updatedAt: new Date().toISOString().slice(0, 10)
      };
      try {
        const mainEl = document.getElementById('mainAppContent');
        const winY = window.scrollY;
        const mainTop = mainEl ? mainEl.scrollTop : 0;
        const res = await API.updateProject(getActiveTenantId(), proj.id, { cockpitProgress: next });
        if (res && res.ok) {
          replaceProjectInState(res.project);
          renderCockpitView(mainEl);
          window.scrollTo(0, winY);
          if (mainEl) mainEl.scrollTop = mainTop;
          showToast('驾驶舱进度已保存');
        } else {
          showToast((res && res.message) || '保存失败，请稍后重试');
        }
      } catch (err) {
        showToast((err && err.message) || '保存失败，请稍后重试');
      }
    }

    body.querySelectorAll('.js-task-status').forEach(sel => sel.addEventListener('change', () => saveTask(sel.dataset.task, sel.value)));
    body.querySelectorAll('.js-save-task').forEach(btn => btn.addEventListener('click', () => saveTask(btn.dataset.task)));
    body.querySelectorAll('.js-copy-task-script').forEach(btn => {
      btn.addEventListener('click', () => {
        const t = WF.getAllCockpitTasks().find(x => x.id === btn.dataset.task);
        if (t) copyText(WF.renderScript(t.script, proj, studio), '已复制话术');
      });
    });
    body.querySelectorAll('.js-open-rating-modal').forEach(btn => btn.addEventListener('click', () => openRatingReviewModal(proj, btn.dataset.task)));
  }

  function renderSessionsTab(body, proj) {
    const sessions = proj.sessions || [];
    body.innerHTML = `
      <div class="card" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;">
        <div><strong style="font-size:15px;">1V1 咨询过程与客户评价</strong><div style="font-size:12px;color:#7a6f64;">保存后实时同步到学员微信小程序专属交付空间。</div></div>
        <button class="btn btn-primary" id="btnNewSession">+ 新增 1V1 咨询纪要</button>
      </div>
      ${sessions.length === 0 ? '<div class="card" style="text-align:center;color:#999;">暂无 1V1 咨询记录</div>' : sessions.map(ses => `
        <div class="session-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <div><span class="badge badge-gold">第 ${ses.sessionNo} 次</span> <strong style="margin-left:8px;">${escapeHtml(ses.title)}</strong></div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:12px;color:#7a6f64;">${escapeHtml(ses.date)}</span>
              <button class="btn btn-outline btn-sm js-edit-session" data-ses="${escapeHtml(ses.sessionId)}">✏️ 编辑</button>
            </div>
          </div>
          <div class="two-col-grid" style="margin-bottom:10px;">
            <div class="pipe-box"><span class="pipe-box-lbl">01 · 核心痛点诊断</span>${escapeHtml(ses.diagnosis)}</div>
            <div class="pipe-box"><span class="pipe-box-lbl">02 · 破局重构解法</span>${escapeHtml(ses.solution)}</div>
          </div>
          <div style="font-size:12px;margin-bottom:8px;">
            <strong style="color:#8d6238;">课后行动清单：</strong>
            ${(ses.actionItems || []).map(a => `<div style="margin-top:4px;">${a.done ? '✅' : '⬜'} ${escapeHtml(a.text)} ${a.feedback ? `<span style="color:#227447;">(${escapeHtml(a.feedback)})</span>` : ''}</div>`).join('')}
          </div>
          ${ses.clientFeedback || ses.clientRating > 0 ? `
            <div class="feedback-highlight">
              <strong style="color:#b46914;font-size:13px;">学员评价 · ${ses.clientRating || 5}.0 ★</strong>
              <div style="font-size:13px;margin:4px 0 8px;">“${escapeHtml(ses.clientFeedback)}”</div>
              ${ses.consultantReply ? `<div style="background:#fff;padding:8px;border-left:4px solid #8d6238;font-size:12px;"><strong>导师回复：</strong>${escapeHtml(ses.consultantReply)}</div>` : `<button class="btn btn-primary btn-sm js-reply-session" data-ses="${escapeHtml(ses.sessionId)}">💬 回复评价</button>`}
            </div>
          ` : ''}
        </div>
      `).join('')}
    `;
    document.getElementById('btnNewSession').addEventListener('click', () => openSessionModal(proj, null));
    body.querySelectorAll('.js-edit-session').forEach(btn => btn.addEventListener('click', () => openSessionModal(proj, sessions.find(s => s.sessionId === btn.dataset.ses))));
    body.querySelectorAll('.js-reply-session').forEach(btn => btn.addEventListener('click', () => openReplySessionModal(proj, sessions.find(s => s.sessionId === btn.dataset.ses))));
  }

  function renderDeliverablesTab(body, proj) {
    const m = proj.metrics || {};
    const delivs = proj.deliverables || [];
    body.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <strong style="font-size:15px;">商业增长战果对比看板</strong>
          <button class="btn btn-outline btn-sm" id="btnEditMetrics">✏️ 编辑战果指标</button>
        </div>
        <div class="kpi-grid" style="margin-bottom:10px;">
          <div class="pipe-box"><span class="pipe-box-lbl">客单价跃迁</span>${escapeHtml(m.ticketBefore || '-')} → <strong>${escapeHtml(m.ticketAfter || '-')}</strong></div>
          <div class="pipe-box"><span class="pipe-box-lbl">毛利率提升</span>${escapeHtml(m.marginBefore || '-')} → <strong>${escapeHtml(m.marginAfter || '-')}</strong></div>
          <div class="pipe-box"><span class="pipe-box-lbl">营收规模</span>${escapeHtml(m.revenueBefore || '-')} → <strong>${escapeHtml(m.revenueAfter || '-')}</strong></div>
          <div class="pipe-box"><span class="pipe-box-lbl">转化率提升</span>${escapeHtml(m.conversionBefore || '-')} → <strong>${escapeHtml(m.conversionAfter || '-')}</strong></div>
        </div>
        <div class="pipe-box"><span class="pipe-box-lbl">战果复盘总结</span>${escapeHtml(m.highlightSummary || '暂无总结')}</div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <strong style="font-size:15px;">阶段交付方案库 (${delivs.length})</strong>
          <button class="btn btn-primary btn-sm" id="btnNewDeliverable">+ 发布交付文档</button>
        </div>
        <table class="data-table">
          <thead><tr><th>阶段</th><th>文档标题</th><th>附件/链接</th><th>验收状态</th><th>操作</th></tr></thead>
          <tbody>
            ${delivs.length === 0 ? '<tr><td colspan="5" style="text-align:center;color:#999;">暂未发布交付文档</td></tr>' : delivs.map(d => `
              <tr>
                <td><span class="badge badge-gold">${escapeHtml(d.stage)}</span></td>
                <td><strong>${escapeHtml(d.title)}</strong><div style="font-size:12px;color:#7a6f64;">${escapeHtml(d.summary)}</div></td>
                <td style="font-size:12px;">
                  ${escapeHtml(d.fileName || d.fileType || '-')}
                  ${d.fileSize ? `<span style="color:#9a8f84;"> (${(d.fileSize / 1024).toFixed(0)}KB)</span>` : ''}
                  ${d.fileId ? `<div><button class="btn btn-outline btn-sm js-open-deliv-file" data-fileid="${escapeHtml(d.fileId)}" data-url="${escapeHtml(d.fileUrl || '')}" style="margin-top:4px;">☁️ 打开云文件 ↗</button></div>` : (d.fileUrl ? `<div><a href="${escapeHtml(d.fileUrl)}" target="_blank">打开 ↗</a></div>` : '')}
                </td>
                <td><span class="badge ${d.status === '已确认验收' ? 'badge-done' : 'badge-progress'}">${escapeHtml(d.status)}</span></td>
                <td><button class="btn btn-outline btn-sm js-toggle-deliv" data-id="${escapeHtml(d.delivId)}">${d.status === '已确认验收' ? '设为待验收' : '标为已验收'}</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    document.getElementById('btnEditMetrics').addEventListener('click', () => openMetricsModal(proj));
    document.getElementById('btnNewDeliverable').addEventListener('click', () => openDeliverableModal(proj));
    body.querySelectorAll('.js-open-deliv-file').forEach(btn => {
      btn.addEventListener('click', async () => {
        const fid = btn.dataset.fileid;
        const fallbackUrl = btn.dataset.url;
        try {
          if (fid && API.getMode() === 'cloud') {
            btn.disabled = true;
            btn.textContent = '获取链接中...';
            const res = await API.getFileTempUrl(fid);
            if (res && res.url) {
              window.open(res.url, '_blank');
              return;
            }
          }
          if (fallbackUrl) window.open(fallbackUrl, '_blank');
          else showToast('当前为演示模式，无法直连云存储链接');
        } catch (err) {
          if (fallbackUrl) window.open(fallbackUrl, '_blank');
          else showToast((err && err.message) || '打开文件失败');
        } finally {
          btn.disabled = false;
          btn.textContent = '☁️ 打开云文件 ↗';
        }
      });
    });
    body.querySelectorAll('.js-toggle-deliv').forEach(btn => {
      btn.addEventListener('click', async () => {
        const hit = delivs.find(d => d.delivId === btn.dataset.id);
        if (!hit) return;
        try {
          const res = await API.updateDeliverable(getActiveTenantId(), proj.id, hit.delivId, { status: hit.status === '已确认验收' ? '待客户验收' : '已确认验收' });
          if (res && res.ok) { replaceProjectInState(res.project); renderDeliverablesTab(body, res.project); showToast('状态已更新'); }
          else showToast((res && res.message) || '状态更新失败，请稍后重试');
        } catch (err) {
          showToast((err && err.message) || '状态更新失败，请稍后重试');
        }
      });
    });
  }

  function renderProfileTab(body, proj) {
    const rawPass = (state.studioData.clientPasswords || {})[proj.phone];
    const isEncrypted = !rawPass || String(rawPass).includes('加密');
    const passDisplay = rawPass || (API.getMode() === 'cloud' ? '🔒 已加密保护（支持重置）' : proj.phone.slice(-6));
    body.innerHTML = `
      <div class="card">
        <h3 style="font-size:16px;margin-bottom:14px;">学员基础档案与小程序凭据</h3>
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">学员姓名</label><input id="profName" class="form-control" value="${escapeHtml(proj.name)}" /></div>
          <div class="form-group"><label class="form-label">登录手机号</label><input class="form-control" value="${escapeHtml(proj.phone)}" disabled /></div>
          <div class="form-group"><label class="form-label">所在行业</label><input id="profInd" class="form-control" value="${escapeHtml(proj.industry)}" /></div>
          <div class="form-group"><label class="form-label">签约方案</label><input id="profType" class="form-control" value="${escapeHtml(proj.type)}" /></div>
        </div>
        <div class="form-group"><label class="form-label">核心痛点</label><textarea id="profProb" class="form-control">${escapeHtml(proj.problem)}</textarea></div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:#faf7f1;border-radius:8px;margin-bottom:14px;">
          <div><strong>小程序登录密码：</strong><span style="color:#8d6238;font-weight:700;">${escapeHtml(passDisplay)}</span></div>
          <div style="display:flex;gap:8px;">
            ${!isEncrypted ? '<button class="btn btn-outline btn-sm" id="btnProfCopy">📋 复制账号密码</button>' : ''}
            <button class="btn btn-outline btn-sm" id="btnProfReset">🔑 重置密码</button>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <button class="btn btn-primary" id="btnSaveProf">保存档案修改</button>
          ${canManageCurrentStudio() ? '<button class="btn btn-danger" id="btnDeleteProf">🗑️ 删除该学员档案</button>' : ''}
        </div>
      </div>
    `;
    document.getElementById('btnSaveProf').addEventListener('click', async () => {
      try {
        const res = await API.updateProject(getActiveTenantId(), proj.id, {
          name: document.getElementById('profName').value.trim(),
          industry: document.getElementById('profInd').value.trim(),
          type: document.getElementById('profType').value.trim(),
          problem: document.getElementById('profProb').value.trim()
        });
        if (res && res.ok) { replaceProjectInState(res.project); renderCockpitView(document.getElementById('mainAppContent')); showToast('已保存'); }
        else showToast((res && res.message) || '保存失败，请稍后重试');
      } catch (err) {
        showToast((err && err.message) || '保存失败，请稍后重试');
      }
    });
    const copyProfBtn = document.getElementById('btnProfCopy');
    if (copyProfBtn) copyProfBtn.addEventListener('click', () => copyText(`账号：${proj.phone}  密码：${passDisplay}`, '已复制'));
    document.getElementById('btnProfReset').addEventListener('click', () => openResetClientPassModal(proj.phone, proj.name));
    const delProfBtn = document.getElementById('btnDeleteProf');
    if (delProfBtn) delProfBtn.addEventListener('click', () => confirmAndDeleteProject(proj));
  }

  // ==================== 工作室视角 3：品牌装修与获客入口码 ====================
  function renderBrandView(container) {
    const t = state.studioData.tenant || {};
    const b = state.studioData.brandConfig || {};
    const br = state.studioData.brochureConfig || {};
    const tid = t.tenantId || '';

    container.innerHTML = `
      <div class="card" style="margin-bottom:18px;background:linear-gradient(135deg,#1d1814,#33271e);color:#fff;">
        <h3 style="font-size:16px;color:#fff6ea;margin-bottom:8px;">本工作室专属小程序路径与电子名片分发</h3>
        <div class="two-col-grid" style="margin-bottom:14px;">
          <div style="background:rgba(255,255,255,0.08);padding:12px;border-radius:10px;">
            <div style="font-size:12px;color:#e2b678;margin-bottom:4px;">独立白牌首页路径</div>
            <div style="font-size:13px;word-break:break-all;margin-bottom:8px;"><code>/pages/index/index?tenantId=${escapeHtml(tid)}</code></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" id="btnCopyHomePath">复制首页路径</button>
              <button class="btn btn-primary btn-sm" id="btnQrHome">📱 生成首页太阳码</button>
            </div>
          </div>
          <div style="background:rgba(255,255,255,0.08);padding:12px;border-radius:10px;">
            <div style="font-size:12px;color:#e2b678;margin-bottom:4px;">获客电子名片与宣传单路径</div>
            <div style="font-size:13px;word-break:break-all;margin-bottom:8px;"><code>/pages/brochure/brochure?tenantId=${escapeHtml(tid)}</code></div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-outline btn-sm" id="btnCopyBrochurePath">复制宣传单路径</button>
              <button class="btn btn-primary btn-sm" id="btnQrBrochure">📱 生成宣传单太阳码</button>
            </div>
          </div>
        </div>
        <div style="background:rgba(255,255,255,0.06);padding:12px;border-radius:10px;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
          <div style="font-size:12px;color:#e7dac8;">
            太阳码目标版本：
            <select id="qrEnvSelect" style="margin-left:6px;padding:4px 8px;border-radius:6px;border:1px solid #8d6238;background:#241e1a;color:#fff6ea;font-size:12px;">
              <option value="trial">体验版 (trial · 推荐测试)</option>
              <option value="release">正式版 (release · 已发布可用)</option>
              <option value="develop">开发版 (develop)</option>
            </select>
            <span style="margin-left:10px;color:#b8ab9c;">scene 参数固定锁定：<code>${escapeHtml(tid)}</code></span>
          </div>
          <div id="qrPreviewBox" style="display:none;align-items:center;gap:14px;background:#fff;color:#241e1a;padding:10px 14px;border-radius:10px;">
            <img id="qrPreviewImg" src="" alt="工作室太阳码" style="width:110px;height:110px;border-radius:8px;border:1px solid #e7dfd2;" />
            <div>
              <div id="qrPreviewLabel" style="font-size:13px;font-weight:700;margin-bottom:4px;"></div>
              <div id="qrPreviewHint" style="font-size:11px;color:#7a6f64;margin-bottom:8px;"></div>
              <a id="qrDownloadLink" class="btn btn-primary btn-sm" download="studio-wxacode.png" href="#">💾 下载太阳码</a>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <h3 style="font-size:16px;margin-bottom:14px;">独立白牌门户与电子名片配置（保存后同步至您的微信小程序工作室）</h3>
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">工作室名称 / 导航简称 *</label><input id="brNav" class="form-control" value="${escapeHtml(b.navTitle || t.studioName || '')}" /></div>
          <div class="form-group"><label class="form-label">首页大标题（带空格奢华排版）</label><input id="brBig" class="form-control" value="${escapeHtml(b.brandName || '')}" /></div>
          <div class="form-group"><label class="form-label">首席导师姓名 *</label><input id="brMentor" class="form-control" value="${escapeHtml(b.mentorName || t.mentorName || '')}" /></div>
          <div class="form-group"><label class="form-label">导师头衔描述</label><input id="brTitle" class="form-control" value="${escapeHtml(b.mentorTitle || '')}" /></div>
          <div class="form-group"><label class="form-label">咨询微信</label><input id="brWechat" class="form-control" value="${escapeHtml(b.wechat || '')}" /></div>
          <div class="form-group"><label class="form-label">咨询热线</label><input id="brPhone" class="form-control" value="${escapeHtml(b.phone || '')}" /></div>
        </div>
        <div class="form-group"><label class="form-label">品牌使命 (Mission)</label><input id="brMission" class="form-control" value="${escapeHtml(b.mission || '')}" /></div>
        <div class="form-group"><label class="form-label">品牌愿景 (Vision)</label><input id="brVision" class="form-control" value="${escapeHtml(b.vision || '')}" /></div>
        <div class="form-group"><label class="form-label">核心理念 (Philosophy)</label><input id="brPhil" class="form-control" value="${escapeHtml(b.philosophy || '')}" /></div>
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">电子宣传单主标题</label><input id="brDocTitle" class="form-control" value="${escapeHtml(br.title || '')}" /></div>
          <div class="form-group"><label class="form-label">电子宣传单欢迎导语</label><input id="brDocGreet" class="form-control" value="${escapeHtml(br.greeting || '')}" /></div>
        </div>
        <button class="btn btn-primary" id="btnSaveBrand">保存品牌装修与宣传单配置</button>
      </div>
    `;

    document.getElementById('btnCopyHomePath').addEventListener('click', () => copyText(`/pages/index/index?tenantId=${tid}`, '已复制首页路径'));
    document.getElementById('btnCopyBrochurePath').addEventListener('click', () => copyText(`/pages/brochure/brochure?tenantId=${tid}`, '已复制宣传单路径'));

    async function handleGenerateQr(pagePath, label) {
      const envVersion = document.getElementById('qrEnvSelect').value || 'trial';
      const box = document.getElementById('qrPreviewBox');
      const img = document.getElementById('qrPreviewImg');
      const lbl = document.getElementById('qrPreviewLabel');
      const hint = document.getElementById('qrPreviewHint');
      const dl = document.getElementById('qrDownloadLink');
      try {
        showToast('正在生成专属太阳码...');
        const res = await API.generateWxacode(tid, { page: pagePath, envVersion, width: 430 });
        if (res && res.ok && res.base64) {
          img.src = res.base64;
          lbl.textContent = `${b.navTitle || t.studioName || tid} · ${label}`;
          hint.textContent = res.demo ? '演示占位图（配置 .env.local 密钥后生成真实微信太阳码）' : `页面：${res.page} · 版本：${res.envVersion}`;
          dl.href = res.base64;
          dl.download = `${tid}-${res.page.replace(/\//g, '_')}-${res.envVersion}.${res.demo ? 'svg' : 'png'}`;
          box.style.display = 'flex';
          showToast(res.demo ? '已生成演示占位码' : '太阳码生成成功');
        }
      } catch (err) {
        showToast((err && err.message) || '生成太阳码失败');
      }
    }
    document.getElementById('btnQrHome').addEventListener('click', () => handleGenerateQr('pages/index/index', '独立门户首页'));
    document.getElementById('btnQrBrochure').addEventListener('click', () => handleGenerateQr('pages/brochure/brochure', '电子名片宣传单'));
    document.getElementById('btnSaveBrand').addEventListener('click', async () => {
      try {
        const res = await API.saveStudioBrand(
          getActiveTenantId(),
          {
            navTitle: document.getElementById('brNav').value.trim(),
            brandName: document.getElementById('brBig').value.trim(),
            mentorName: document.getElementById('brMentor').value.trim(),
            mentorTitle: document.getElementById('brTitle').value.trim(),
            wechat: document.getElementById('brWechat').value.trim(),
            phone: document.getElementById('brPhone').value.trim(),
            mission: document.getElementById('brMission').value.trim(),
            vision: document.getElementById('brVision').value.trim(),
            philosophy: document.getElementById('brPhil').value.trim()
          },
          {
            title: document.getElementById('brDocTitle').value.trim(),
            greeting: document.getElementById('brDocGreet').value.trim()
          }
        );
        if (res.ok) { await refreshCurrentPortal(true); showToast('工作室品牌配置已保存'); }
      } catch (err) { showToast(err.message); }
    });
  }

  // ==================== 工作室视角 4：话术库 ====================
  function renderScriptsView(container) {
    const studio = state.studioData.tenant || {};
    const projects = state.studioData.projects || [];
    const targetProj = projects.find(p => p.id === state.scriptStudentId) || projects[0] || { name: '张总', industry: '高客单赛道' };
    const kw = state.scriptSearch.trim().toLowerCase();

    const items = [];
    WF.PIPELINE_STAGES.forEach(s => items.push({ source: `运营线 · ${s.order}. ${s.title}`, role: WF.renderScript(s.ownerRole, targetProj, studio), text: s.script }));
    WF.COCKPIT_MODULES.forEach(m => m.tasks.forEach(t => items.push({ source: `驾驶舱 ${m.moduleNo} ${m.moduleTitle} · ${t.title}`, role: t.formType, text: t.script })));
    items.push({ source: '通用模板 · 课后 💡 复盘格式', role: '复盘标准', text: WF.REVIEW_TEMPLATE });

    const filtered = items.filter(it => !kw || `${it.source} ${it.text}`.toLowerCase().includes(kw));

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div class="filter-bar" style="margin-bottom:0;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span style="font-size:13px;font-weight:600;">代入当前工作室学员：</span>
            <select id="scriptStudentSelect" class="form-control" style="width:auto;">
              ${projects.map(p => `<option value="${escapeHtml(p.id)}" ${p.id === targetProj.id ? 'selected' : ''}>${escapeHtml(p.name)} (${escapeHtml(p.industry)})</option>`).join('')}
            </select>
          </div>
          <input id="scriptSearchInput" class="form-control" style="max-width:280px;" placeholder="搜索关键字..." value="${escapeHtml(state.scriptSearch)}" />
        </div>
      </div>
      <div class="two-col-grid">
        ${filtered.map((it, idx) => `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <strong style="font-size:14px;">${escapeHtml(it.source)}</strong>
              <span class="badge badge-gold">${escapeHtml(it.role)}</span>
            </div>
            <div class="script-preview" style="margin-top:0;margin-bottom:10px;">${escapeHtml(WF.renderScript(it.text, targetProj, studio))}</div>
            <button class="btn btn-outline btn-sm js-copy-script" data-idx="${idx}">📋 复制本条话术</button>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('scriptStudentSelect').addEventListener('change', e => { state.scriptStudentId = e.target.value; renderScriptsView(container); });
    document.getElementById('scriptSearchInput').addEventListener('input', e => { state.scriptSearch = e.target.value; renderScriptsView(container); });
    container.querySelectorAll('.js-copy-script').forEach(btn => {
      btn.addEventListener('click', () => {
        const it = filtered[Number(btn.dataset.idx)];
        if (it) copyText(WF.renderScript(it.text, targetProj, studio), '已复制话术');
      });
    });
  }

  // ==================== 工作室视角 5：获客雷达 ====================
  function renderRadarView(container) {
    const st = state.studioData.visitorStats || {};
    const rawVisitors = Array.isArray(state.studioData.visitors) ? state.studioData.visitors : [];
    const visitors = rawVisitors.slice().sort((a, b) => (Number(b.lastVisitTs) || 0) - (Number(a.lastVisitTs) || 0));
    const filter = state.radarFilter || 'all';
    const isHotVisitor = v => !!(v.viewerPhone || v.viewerWechat || (Number(v.wechatClickCount) || 0) > 0 || (Number(v.phoneClickCount) || 0) > 0);
    const filtered = filter === 'hot' ? visitors.filter(isHotVisitor) : visitors;
    const hotCount = visitors.filter(isHotVisitor).length;
    const tenant = state.studioData.tenant || {};

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">名片追踪访客</div><div class="kpi-val">${st.totalVisitors || visitors.length}</div><div class="kpi-sub">严格按本工作室隔离</div></div>
        <div class="kpi-card"><div class="kpi-label">累计打开链接次数</div><div class="kpi-val">${st.totalViews || 0}</div><div class="kpi-sub">含重复回访深度浏览</div></div>
        <div class="kpi-card"><div class="kpi-label">累计转发分享</div><div class="kpi-val">${st.totalShares || 0}</div><div class="kpi-sub">支持微信裂变追踪</div></div>
        <div class="kpi-card"><div class="kpi-label">高意向线索数</div><div class="kpi-val" style="color:#B83227;">${hotCount}</div><div class="kpi-sub">已留资或触发加微信/拨号</div></div>
      </div>
      <div class="card" style="overflow-x:auto;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px;gap:10px;flex-wrap:wrap;">
          <div style="min-width:220px;flex:1;">
            <h3 style="font-size:15px;">本工作室电子宣传单访客列表</h3>
            <div style="font-size:12px;color:#7a6f64;margin-top:2px;">自动记录打开链接次数、看图、转发、加微信、拨号及已关联访客手机号/微信号（点击号码可一键复制）。</div>
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end;">
            <button type="button" class="btn btn-outline btn-sm js-radar-filter" data-filter="all" style="${filter === 'all' ? 'background:#221D19;color:#F8E7C9;border-color:#221D19;' : ''}">全部 (${visitors.length})</button>
            <button type="button" class="btn btn-outline btn-sm js-radar-filter" data-filter="hot" style="${filter === 'hot' ? 'background:#B83227;color:#fff;border-color:#B83227;' : ''}">🔥 高意向 (${hotCount})</button>
            <button type="button" class="btn btn-outline btn-sm" id="btnRadarQr">📱 太阳码</button>
            <button type="button" class="btn btn-primary btn-sm" id="btnRadarRefresh">🔄 刷新</button>
          </div>
        </div>
        <table class="data-table">
          <thead><tr><th>访客 / 来源</th><th>手机号 / 微信号</th><th>打开 / 分享 / 看图</th><th>高意向动作</th><th>最近访问时间</th><th>行为轨迹</th></tr></thead>
          <tbody>
            ${filtered.length === 0 ? `<tr><td colspan="6" style="text-align:center;color:#999;padding:28px 12px;">${filter === 'hot' ? '暂无已留资或触发加微信/拨号的高意向访客' : '暂无访客追踪记录，请生成「电子宣传单」太阳码分享给客户测试'}</td></tr>` : filtered.map((v, idx) => {
              const isHot = isHotVisitor(v);
              const logs = Array.isArray(v.actionLogs) ? v.actionLogs : [];
              return `
                <tr>
                  <td>
                    <div style="font-weight:700;color:#181411;">${escapeHtml(v.viewerName || ('访客 #' + (v.shortId || '0000')))}</div>
                    <div style="margin-top:3px;display:flex;gap:4px;flex-wrap:wrap;align-items:center;">
                      <span class="badge badge-gold" style="font-size:11px;">${escapeHtml(v.source || '直接打开')}</span>
                      ${isHot ? '<span class="badge badge-red" style="font-size:11px;">🔥 高意向</span>' : ''}
                    </div>
                  </td>
                  <td style="font-size:12px;">
                    ${v.viewerPhone
                      ? `<div>📞 <a href="javascript:void(0)" class="js-copy-contact" data-val="${escapeHtml(v.viewerPhone)}" data-label="手机号" style="color:#8D6238;font-weight:700;text-decoration:underline;">${escapeHtml(v.viewerPhone)}</a></div>`
                      : '<div style="color:#aaa;">手机：未留资</div>'}
                    ${v.viewerWechat
                      ? `<div style="margin-top:2px;">💬 <a href="javascript:void(0)" class="js-copy-contact" data-val="${escapeHtml(v.viewerWechat)}" data-label="微信号" style="color:#2B6B46;font-weight:700;text-decoration:underline;">${escapeHtml(v.viewerWechat)}</a></div>`
                      : '<div style="color:#aaa;margin-top:2px;">微信：未留资</div>'}
                  </td>
                  <td style="font-size:12px;">
                    打开 <strong>${v.viewCount || 0}</strong> 次 · 分享 <strong>${v.shareCount || 0}</strong> 次
                    <div style="color:#7a6f64;margin-top:2px;">看图 ${v.imagePreviewCount || 0} 次</div>
                  </td>
                  <td style="font-size:12px;">
                    微信 <strong>${v.wechatClickCount || 0}</strong> 次 / 电话 <strong>${v.phoneClickCount || 0}</strong> 次
                  </td>
                  <td style="font-size:12px;color:#7a6f64;">
                    <div>${escapeHtml(v.lastVisitTime || '-')}</div>
                    ${v.firstVisitTime ? `<div style="font-size:11px;color:#a0968c;">首次：${escapeHtml(v.firstVisitTime)}</div>` : ''}
                  </td>
                  <td style="vertical-align:middle;white-space:nowrap;">
                    <button type="button" class="btn btn-outline btn-sm js-radar-logs" data-idx="${idx}">轨迹 (${logs.length})</button>
                    ${canManageCurrentStudio() && v.openid ? `<button type="button" class="btn btn-outline btn-sm js-radar-reset" data-openid="${escapeHtml(v.openid)}" style="margin-left:4px;color:#B83227;">重置身份</button>` : ''}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    container.querySelectorAll('.js-radar-filter').forEach(btn => {
      btn.addEventListener('click', () => {
        state.radarFilter = btn.dataset.filter || 'all';
        renderRadarView(container);
      });
    });
    container.querySelectorAll('.js-copy-contact').forEach(link => {
      link.addEventListener('click', () => {
        copyText(link.dataset.val || '', `已复制访客${link.dataset.label || '联系方式'}`);
      });
    });
    container.querySelectorAll('.js-radar-logs').forEach(btn => {
      btn.addEventListener('click', () => {
        const v = filtered[Number(btn.dataset.idx)];
        if (!v) return;
        const logs = Array.isArray(v.actionLogs) ? v.actionLogs : [];
        openModal(
          `访客行为轨迹 · ${v.viewerName || ('访客 #' + (v.shortId || '0000'))}`,
          `
            <div style="padding:10px 12px;border-radius:10px;background:#FAF7F2;border:1px solid #EFE6D8;font-size:12px;color:#5C5249;margin-bottom:12px;line-height:1.7;">
              <div><strong>联系方式：</strong>手机 ${escapeHtml(v.viewerPhone || '未留资')} ｜ 微信 ${escapeHtml(v.viewerWechat || '未留资')}</div>
              <div><strong>累计行为：</strong>打开链接 ${v.viewCount || 0} 次 · 转发 ${v.shareCount || 0} 次 · 加微信 ${v.wechatClickCount || 0} 次 · 拨号 ${v.phoneClickCount || 0} 次 · 看图 ${v.imagePreviewCount || 0} 次</div>
            </div>
            <div style="max-height:360px;overflow-y:auto;">
              ${logs.length === 0 ? '<div style="text-align:center;color:#999;padding:24px 0;font-size:13px;">暂无详细时间线记录</div>' : logs.map(l => `
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:8px 0;border-bottom:1px dashed #EFE7DB;font-size:12px;">
                  <div>
                    <strong style="color:#221D19;">${escapeHtml(l.label || l.type || '互动')}</strong>
                    ${l.detail ? `<span style="color:#7a6f64;margin-left:6px;">${escapeHtml(l.detail)}</span>` : ''}
                  </div>
                  <span style="color:#8c8176;white-space:nowrap;">${escapeHtml(l.time || '')}</span>
                </div>
              `).join('')}
            </div>
          `,
          '<button class="btn btn-primary" id="mCloseLogs">关闭</button>'
        );
        document.getElementById('mCloseLogs').addEventListener('click', closeModal);
      });
    });
    container.querySelectorAll('.js-radar-reset').forEach(btn => {
      btn.addEventListener('click', async () => {
        const oid = btn.dataset.openid;
        if (!oid) return;
        if (!confirm('确认重置该访客的身份与浏览记忆吗？重置后，该微信号下次打开宣传单将重新弹出授权确认窗。')) return;
        try {
          await API.resetVisitorIdentity(getActiveTenantId(), oid);
          await refreshCurrentPortal(true);
          showToast('已重置该访客授权身份，下次打开宣传单将重新弹窗确认');
        } catch (err) {
          showToast((err && err.message) || '重置失败');
        }
      });
    });
    const refreshBtn = document.getElementById('btnRadarRefresh');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        refreshBtn.disabled = true;
        refreshBtn.textContent = '刷新中...';
        await refreshCurrentPortal(false);
      });
    }
    const qrBtn = document.getElementById('btnRadarQr');
    if (qrBtn && tenant.tenantId) {
      qrBtn.addEventListener('click', () => openTenantQrModal(tenant.tenantId, tenant.studioName || '本工作室'));
    }
  }

  // ==================== 工作室视角 6：助教与学员账号 ====================
  function renderAccountsView(container) {
    const sess = API.getSession();
    const user = (sess && sess.user) || {};
    const canManage = user.role === 'platform' || user.role === 'tenant_owner';
    const staffUsers = state.studioData.staffUsers || [];
    const projects = state.studioData.projects || [];
    const passMap = state.studioData.clientPasswords || {};

    container.innerHTML = `
      <div class="card" style="margin-bottom:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div>
            <h3 style="font-size:16px;">本工作室交付助教子账号</h3>
            <div style="font-size:12px;color:#7a6f64;">助教登录后仅限进入本工作室协作 12 板块交付与纪要整理，无法管理财务与账号。</div>
          </div>
          ${canManage ? '<button class="btn btn-primary btn-sm" id="btnAddStaff">+ 新增本工作室助教</button>' : ''}
        </div>
        <table class="data-table">
          <thead><tr><th>助教姓名 / 头衔</th><th>登录账号</th><th>状态</th><th>创建时间</th><th>操作</th></tr></thead>
          <tbody>
            ${staffUsers.length === 0 ? '<tr><td colspan="5" style="text-align:center;color:#999;">暂未添加助教子账号</td></tr>' : staffUsers.map(s => `
              <tr>
                <td><strong>${escapeHtml(s.name)}</strong> <span style="font-size:12px;color:#7a6f64;">${escapeHtml(s.title)}</span></td>
                <td>${escapeHtml(s.username)}</td>
                <td><span class="badge ${s.status === 'active' ? 'badge-done' : 'badge-red'}">${s.status === 'active' ? '正常' : '停用'}</span></td>
                <td style="font-size:12px;color:#7a6f64;">${escapeHtml(s.createTime || '-')}</td>
                <td>
                  ${canManage ? `<button class="btn btn-outline btn-sm js-toggle-staff" data-id="${escapeHtml(s.id)}">${s.status === 'active' ? '停用' : '启用'}</button> <button class="btn btn-danger btn-sm js-del-staff" data-id="${escapeHtml(s.id)}">删除</button>` : '—'}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="card">
        <h3 style="font-size:16px;margin-bottom:12px;">本工作室已立项学员密码表</h3>
        <table class="data-table">
          <thead><tr><th>学员姓名</th><th>登录手机号</th><th>小程序登录密码</th><th>当前阶段</th><th>操作</th></tr></thead>
          <tbody>
            ${projects.map(p => {
      const rawPw = passMap[p.phone];
      const isEncrypted = !rawPw || String(rawPw).includes('加密');
      const pw = rawPw || (API.getMode() === 'cloud' ? '🔒 已加密保护（支持重置）' : p.phone.slice(-6));
      return `
                <tr>
                  <td><strong>${escapeHtml(p.name)}</strong></td>
                  <td>${escapeHtml(p.phone)}</td>
                  <td style="color:#8d6238;font-weight:700;">${escapeHtml(pw)}</td>
                  <td><span class="badge badge-gold">${escapeHtml(p.stepName)}</span></td>
                  <td style="white-space:nowrap;">
                    ${!isEncrypted ? `<button class="btn btn-outline btn-sm js-copy-cpw" data-phone="${escapeHtml(p.phone)}" data-pw="${escapeHtml(pw)}">复制凭据</button>` : ''}
                    ${canManage ? `<button class="btn btn-outline btn-sm js-reset-cpw" data-phone="${escapeHtml(p.phone)}" data-name="${escapeHtml(p.name)}">重置密码</button> <button class="btn btn-danger btn-sm js-del-project" data-id="${escapeHtml(p.id)}">删除学员</button>` : ''}
                  </td>
                </tr>
              `;
    }).join('')}
          </tbody>
        </table>
      </div>
    `;

    const addBtn = document.getElementById('btnAddStaff');
    if (addBtn) addBtn.addEventListener('click', openAddStaffModal);
    container.querySelectorAll('.js-toggle-staff').forEach(btn => btn.addEventListener('click', async () => { await API.manageStudioStaff(getActiveTenantId(), 'toggleStaff', { id: btn.dataset.id }); await refreshCurrentPortal(true); showToast('状态已更新'); }));
    container.querySelectorAll('.js-del-staff').forEach(btn => btn.addEventListener('click', async () => { if (!confirm('确认删除？')) return; await API.manageStudioStaff(getActiveTenantId(), 'deleteStaff', { id: btn.dataset.id }); await refreshCurrentPortal(true); showToast('已删除'); }));
    container.querySelectorAll('.js-copy-cpw').forEach(btn => btn.addEventListener('click', () => copyText(`账号：${btn.dataset.phone} 密码：${btn.dataset.pw}`, '已复制')));
    container.querySelectorAll('.js-reset-cpw').forEach(btn => btn.addEventListener('click', () => openResetClientPassModal(btn.dataset.phone, btn.dataset.name)));
    container.querySelectorAll('.js-del-project').forEach(btn => btn.addEventListener('click', () => {
      const hit = projects.find(p => p.id === btn.dataset.id);
      confirmAndDeleteProject(hit);
    }));
  }

  // ==================== 工作室视角 7：服务续费与订购记录 ====================
  function renderBasicInfoView(container) {
    const tenant = (state.studioData && state.studioData.tenant) || {};
    if (!tenant.tenantId) {
      container.innerHTML = '<div class="card" style="text-align:center;color:#999;padding:40px;">未读取到当前工作室信息，请点击右上角「同步数据」重试。</div>';
      return;
    }
    const basic = (tenant.basicInfo && typeof tenant.basicInfo === 'object') ? tenant.basicInfo : {};
    const brand = (tenant.brandConfig && typeof tenant.brandConfig === 'object') ? tenant.brandConfig : {};
    const site = (tenant.siteConfig && typeof tenant.siteConfig === 'object') ? tenant.siteConfig : {};

    let logoUrl = String(basic.logoUrl || '').trim();
    const shortNameVal = String(basic.shortName || brand.navTitle || tenant.studioName || '').trim();
    const companyNameVal = String(basic.companyName || tenant.studioName || shortNameVal || '').trim();
    const introVal = String(basic.intro || site.homeIntro || brand.mission || '').trim();
    const addressVal = String(basic.address || '').trim();
    const legalRepVal = String(basic.legalRep || '').trim();
    const contactVal = String(basic.contact || brand.phone || brand.wechat || tenant.ownerPhone || '').trim();

    const pad2 = n => String(n).padStart(2, '0');
    const now = new Date();
    const today = new Date(`${now.getFullYear()}/${pad2(now.getMonth() + 1)}/${pad2(now.getDate())}`);
    const expRaw = String(tenant.expireTime || '').trim();
    const expDate = new Date(expRaw.replace(/-/g, '/'));
    const hasValidExp = !!expRaw && !Number.isNaN(expDate.getTime());
    const daysLeft = hasValidExp ? Math.ceil((expDate - today) / 86400000) : null;
    const expStatusHtml = hasValidExp
      ? (daysLeft < 0
        ? `<span style="display:inline-flex;align-items:center;gap:4px;color:#c2410c;font-size:13px;font-weight:600;"><span>ⓘ</span><span>已过期 ${Math.abs(daysLeft)} 天</span></span>`
        : `<span style="display:inline-flex;align-items:center;gap:4px;color:${daysLeft <= 15 ? '#c2410c' : '#6b7280'};font-size:13px;font-weight:500;"><span>ⓘ</span><span>剩余${daysLeft}天</span></span>`)
      : '<span style="color:#8c8176;font-size:13px;">未设置到期日</span>';

    container.innerHTML = `
      <div class="card" style="padding:28px 32px 34px;">
        <div style="margin-bottom:26px;">
          <h2 style="font-size:22px;font-weight:700;color:#1f1d1b;margin:0 0 8px 0;">基本信息</h2>
          <p style="font-size:13px;color:#8c8176;margin:0;line-height:1.6;">公司对外的名称、简介与联系方式，会展示在官网、案例、协议等客户能看到的地方。填得越完整，客户越信任你</p>
        </div>

        <div style="display:flex;flex-direction:column;gap:20px;max-width:960px;">
          <div style="display:flex;align-items:flex-start;gap:18px;flex-wrap:wrap;">
            <label style="width:96px;flex:0 0 96px;text-align:right;font-size:13.5px;color:#3f3a34;padding-top:8px;">公司logo</label>
            <div style="flex:1;min-width:220px;display:flex;align-items:flex-end;gap:14px;flex-wrap:wrap;">
              <div id="biLogoBox" title="点击上传或更换 Logo" style="width:112px;height:112px;border-radius:8px;background:#e5e5e5;border:1px dashed #d4cfc7;display:flex;align-items:center;justify-content:center;cursor:pointer;overflow:hidden;position:relative;user-select:none;">
                ${logoUrl
                  ? `<img id="biLogoImg" src="${escapeHtml(logoUrl)}" alt="公司logo" style="width:100%;height:100%;object-fit:cover;" />`
                  : '<span style="font-size:13px;color:#57534e;">请上传logo</span>'}
              </div>
              <input type="file" id="biLogoInput" accept="image/png,image/jpeg,image/webp,image/gif" style="display:none;" />
              <div style="display:flex;flex-direction:column;gap:6px;">
                <div style="display:flex;gap:8px;align-items:center;">
                  <button type="button" class="btn btn-outline btn-sm" id="biLogoPickBtn">${logoUrl ? '更换logo' : '上传logo'}</button>
                  <button type="button" class="btn btn-outline btn-sm" id="biLogoClearBtn" style="${logoUrl ? '' : 'display:none;'}color:#b45309;">移除</button>
                </div>
                <div style="font-size:12px;color:#8c8176;">建议正方形 PNG/JPG，清晰展示品牌形象</div>
              </div>
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;">
            <label for="biShortName" style="width:96px;flex:0 0 96px;text-align:right;font-size:13.5px;color:#3f3a34;"><span style="color:#dc2626;margin-right:3px;">*</span>公司简称</label>
            <div style="flex:1;min-width:240px;">
              <input id="biShortName" class="form-control" maxlength="60" placeholder="请输入公司或工作室简称" value="${escapeHtml(shortNameVal)}" />
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;">
            <label for="biCompanyName" style="width:96px;flex:0 0 96px;text-align:right;font-size:13.5px;color:#3f3a34;"><span style="color:#dc2626;margin-right:3px;">*</span>公司名称</label>
            <div style="flex:1;min-width:240px;">
              <input id="biCompanyName" class="form-control" maxlength="120" placeholder="请输入完整公司或机构名称" value="${escapeHtml(companyNameVal)}" />
            </div>
          </div>

          <div style="display:flex;align-items:flex-start;gap:18px;flex-wrap:wrap;">
            <label for="biIntro" style="width:96px;flex:0 0 96px;text-align:right;font-size:13.5px;color:#3f3a34;padding-top:9px;"><span style="color:#dc2626;margin-right:3px;">*</span>公司介绍</label>
            <div style="flex:1;min-width:240px;">
              <textarea id="biIntro" class="form-control" rows="7" maxlength="2000" placeholder="请输入公司或工作室的定位、主营方向与核心优势" style="min-height:168px;resize:vertical;line-height:1.65;">${escapeHtml(introVal)}</textarea>
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;">
            <label for="biAddress" style="width:96px;flex:0 0 96px;text-align:right;font-size:13.5px;color:#3f3a34;">公司地址</label>
            <div style="flex:1;min-width:240px;">
              <input id="biAddress" class="form-control" maxlength="200" placeholder="请输入" value="${escapeHtml(addressVal)}" style="max-width:340px;" />
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;">
            <label for="biLegalRep" style="width:96px;flex:0 0 96px;text-align:right;font-size:13.5px;color:#3f3a34;">法定代表人</label>
            <div style="flex:1;min-width:240px;">
              <input id="biLegalRep" class="form-control" maxlength="60" placeholder="请输入" value="${escapeHtml(legalRepVal)}" style="max-width:340px;" />
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;">
            <label for="biContact" style="width:96px;flex:0 0 96px;text-align:right;font-size:13.5px;color:#3f3a34;">联系方式</label>
            <div style="flex:1;min-width:240px;">
              <input id="biContact" class="form-control" maxlength="100" placeholder="请输入" value="${escapeHtml(contactVal)}" style="max-width:340px;" />
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;">
            <label style="width:96px;flex:0 0 96px;text-align:right;font-size:13.5px;color:#3f3a34;"><span style="color:#dc2626;margin-right:3px;">*</span>有效期至</label>
            <div style="flex:1;min-width:240px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <span style="font-size:14px;color:#1f1d1b;font-weight:600;">${escapeHtml(expRaw || '—')}</span>
              <span style="color:#57534e;font-size:14px;" title="服务有效期">🕒</span>
              ${expStatusHtml}
              <button type="button" id="biGoBillingBtn" style="background:none;border:none;color:#8d6238;font-size:12.5px;cursor:pointer;padding:2px 6px;text-decoration:underline;">去续费</button>
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:18px;margin-top:6px;">
            <div style="width:96px;flex:0 0 96px;"></div>
            <div>
              <button type="button" class="btn" id="biSaveBtn" style="background:#1f1d1b;color:#fff;border:1px solid #1f1d1b;padding:9px 26px;font-size:14px;font-weight:600;border-radius:8px;cursor:pointer;">保存</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const logoBox = document.getElementById('biLogoBox');
    const logoInput = document.getElementById('biLogoInput');
    const logoPickBtn = document.getElementById('biLogoPickBtn');
    const logoClearBtn = document.getElementById('biLogoClearBtn');

    const renderLogoPreview = () => {
      if (logoUrl) {
        logoBox.innerHTML = `<img id="biLogoImg" src="${escapeHtml(logoUrl)}" alt="公司logo" style="width:100%;height:100%;object-fit:cover;" />`;
        logoPickBtn.textContent = '更换logo';
        logoClearBtn.style.display = '';
      } else {
        logoBox.innerHTML = '<span style="font-size:13px;color:#57534e;">请上传logo</span>';
        logoPickBtn.textContent = '上传logo';
        logoClearBtn.style.display = 'none';
      }
    };

    const triggerLogoPick = () => logoInput && logoInput.click();
    logoBox.addEventListener('click', triggerLogoPick);
    logoPickBtn.addEventListener('click', triggerLogoPick);
    logoClearBtn.addEventListener('click', () => {
      logoUrl = '';
      renderLogoPreview();
    });

    logoInput.addEventListener('change', async () => {
      const file = logoInput.files && logoInput.files[0];
      logoInput.value = '';
      if (!file) return;
      if (!/^image\//i.test(file.type || '')) {
        showToast('请选择 PNG、JPG 或 WEBP 格式图片');
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        showToast('图片不能超过 10MB');
        return;
      }
      logoPickBtn.disabled = true;
      logoPickBtn.textContent = '上传中...';
      try {
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('读取图片失败'));
          reader.readAsDataURL(file);
        });
        const compressed = await new Promise(resolve => {
          const img = new Image();
          img.onload = () => {
            const maxSide = 600;
            let w = img.naturalWidth || img.width || 400;
            let h = img.naturalHeight || img.height || 400;
            if (w > maxSide || h > maxSide) {
              const scale = Math.min(maxSide / w, maxSide / h);
              w = Math.max(1, Math.round(w * scale));
              h = Math.max(1, Math.round(h * scale));
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            const isPng = /png/i.test(file.type || '');
            let out = isPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.86);
            if (out.length > 420 * 1024) out = canvas.toDataURL('image/jpeg', 0.78);
            resolve(out);
          };
          img.onerror = () => resolve(dataUrl);
          img.src = dataUrl;
        });
        const res = await API.uploadImage(getActiveTenantId(), {
          base64: compressed,
          folder: 'studio_logo',
          fileName: file.name || `logo_${Date.now()}.png`
        });
        logoUrl = (res && (res.url || res.fileId)) || compressed;
        renderLogoPreview();
        showToast('Logo 已上传，请点击下方「保存」生效');
      } catch (err) {
        showToast((err && err.message) || 'Logo 上传失败');
      } finally {
        logoPickBtn.disabled = false;
        if (logoPickBtn.textContent === '上传中...') logoPickBtn.textContent = logoUrl ? '更换logo' : '上传logo';
      }
    });

    const goBillingBtn = document.getElementById('biGoBillingBtn');
    if (goBillingBtn) {
      goBillingBtn.addEventListener('click', () => {
        state.view = 'billing';
        renderShell();
      });
    }

    const saveBtn = document.getElementById('biSaveBtn');
    saveBtn.addEventListener('click', async () => {
      const shortName = document.getElementById('biShortName').value.trim();
      const companyName = document.getElementById('biCompanyName').value.trim();
      const intro = document.getElementById('biIntro').value.trim();
      const address = document.getElementById('biAddress').value.trim();
      const legalRep = document.getElementById('biLegalRep').value.trim();
      const contact = document.getElementById('biContact').value.trim();

      if (!shortName) { showToast('请填写公司简称'); document.getElementById('biShortName').focus(); return; }
      if (!companyName) { showToast('请填写公司名称'); document.getElementById('biCompanyName').focus(); return; }
      if (!intro) { showToast('请填写公司介绍'); document.getElementById('biIntro').focus(); return; }

      saveBtn.disabled = true;
      saveBtn.textContent = '保存中...';
      try {
        const res = await API.saveStudioBasicInfo(getActiveTenantId(), {
          logoUrl,
          shortName,
          companyName,
          intro,
          address,
          legalRep,
          contact
        });
        if (res && res.ok) {
          await refreshCurrentPortal(true);
          showToast('基本信息已保存');
        } else {
          showToast((res && res.msg) || '保存失败，请重试');
        }
      } catch (err) {
        showToast((err && err.message) || '保存失败，请重试');
      } finally {
        if (document.body.contains(saveBtn)) {
          saveBtn.disabled = false;
          saveBtn.textContent = '保存';
        }
      }
    });
  }

  async function renderBillingView(container) {
    const tenant = (state.studioData && state.studioData.tenant) || {};
    if (!tenant.tenantId) {
      container.innerHTML = '<div class="card" style="text-align:center;color:#999;padding:40px;">未读取到当前工作室服务信息，请点击右上角「同步数据」重试。</div>';
      return;
    }

    container.innerHTML = '<div class="card" style="text-align:center;color:#8d6238;padding:36px;">正在加载服务续费与订购记录...</div>';

    let billing = {
      advisorWechat: 'guoshi_space',
      advisorPhone: '',
      standardPrice: 2980,
      flagshipPrice: 5980,
      plans: [],
      notice: ''
    };
    let orders = [];
    try {
      const [bRes, oRes] = await Promise.all([
        API.getBillingConfig().catch(() => null),
        API.listUpgradeOrders(tenant.tenantId).catch(() => null)
      ]);
      if (bRes && bRes.config) billing = { ...billing, ...bRes.config };
      if (oRes && Array.isArray(oRes.orders)) orders = oRes.orders;
    } catch (e) {}

    if (state.view !== 'billing') return;

    const isTrial = tenant.isTrial === true || /体验|试用/.test(String(tenant.plan || ''));
    const pad2 = n => String(n).padStart(2, '0');
    const now = new Date();
    const today = new Date(`${now.getFullYear()}/${pad2(now.getMonth() + 1)}/${pad2(now.getDate())}`);
    const expDate = new Date(String(tenant.expireTime || '').replace(/-/g, '/'));
    const daysLeft = Number.isNaN(expDate.getTime()) ? 0 : Math.ceil((expDate - today) / 86400000);
    const isExpired = daysLeft < 0;
    const isSoon = !isExpired && daysLeft <= 7;

    const inferUnit = d => {
      const n = Number(d) || 365;
      if (n === 30) return '月';
      if (n === 90) return '季';
      if (n === 180) return '半年';
      if (n === 365) return '年';
      if (n > 365 && n % 365 === 0) return `${n / 365}年`;
      return `${n}天`;
    };
    const plans = (Array.isArray(billing.plans) && billing.plans.length)
      ? billing.plans.map((p, idx) => ({
        id: p.id || `plan_${idx}`,
        name: p.name || `套餐 ${idx + 1}`,
        price: Number(p.price) || 980,
        originalPrice: Number(p.originalPrice) || 0,
        days: Math.max(1, Math.round(Number(p.days) || 365)),
        unitLabel: p.unitLabel || inferUnit(p.days),
        badge: p.badge || '',
        desc: p.desc || ''
      }))
      : [
        {
          id: 'plan_std_year',
          name: '标准独立品牌版',
          price: Number(billing.standardPrice) || 2980,
          days: 365,
          unitLabel: '年',
          badge: '推荐',
          desc: '独立品牌小程序门户 · 电子宣传单图文排版 · 专属太阳码 · 10+42 交付驾驶舱'
        },
        {
          id: 'plan_flg_year',
          name: '旗舰私董交付版',
          price: Number(billing.flagshipPrice) || 5980,
          days: 365,
          unitLabel: '年',
          badge: '',
          desc: '含标准版全部能力 · 多助教协同账号 · 私董圈子与高级获客雷达 · 1V1 上线陪跑'
        }
      ];

    const renewLogs = Array.isArray(tenant.renewLogs) ? tenant.renewLogs : [];
    const pendingCount = orders.filter(o => o.status === 'pending').length;
    const daysColor = isExpired ? '#FF8A80' : (isSoon ? '#FFD54F' : '#81C784');
    const daysLabel = isExpired ? `已到期 ${Math.abs(daysLeft)} 天` : `剩余 ${daysLeft} 天`;

    const orderStatusBadge = st => {
      if (st === 'approved') return '<span class="badge badge-done">已到账转正</span>';
      if (st === 'rejected') return '<span class="badge badge-red">已驳回</span>';
      return '<span class="badge badge-gold">待平台核验</span>';
    };

    container.innerHTML = `
      <div class="card" style="margin-bottom:18px;background:linear-gradient(135deg,#1D1814 0%,#33271E 100%);color:#FFF;border:1px solid #4A392B;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;">
          <div style="flex:1;min-width:260px;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <span style="font-size:18px;font-weight:800;color:#FFF6EA;">${escapeHtml(tenant.studioName || '当前工作室')}</span>
              <span class="badge ${isTrial ? 'badge-gold' : 'badge-done'}" style="font-size:11px;">${isTrial ? '体验试用版' : '正式服务中'}</span>
              ${isExpired ? '<span class="badge badge-red" style="font-size:11px;">已到期</span>' : (isSoon ? '<span class="badge badge-red" style="font-size:11px;">即将到期</span>' : '')}
            </div>
            <div style="display:flex;gap:24px;flex-wrap:wrap;font-size:13px;color:#E7DAC8;margin-bottom:6px;">
              <div>当前套餐：<strong style="color:#FFF;">${escapeHtml(tenant.plan || (isTrial ? '体验试用版' : '标准独立品牌版'))}</strong></div>
              <div>服务到期日：<strong style="color:#FFF;">${escapeHtml(tenant.expireTime || '-')}</strong></div>
              <div>有效期状态：<strong style="color:${daysColor};">${daysLabel}</strong></div>
            </div>
            <div style="font-size:12px;color:#C7B8A5;">
              ${isTrial
                ? '升级正式版后永久保留当前品牌装修、电子宣传单、案例库与全部学员交付档案，不中断使用。'
                : '续费将在当前到期日基础上顺延累计有效期，提前续费不浪费已购时长。'}
            </div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="btnBillingRenewNow" style="background:#C69C63;border-color:#C69C63;color:#1D1814;font-weight:800;padding:8px 18px;">
              ${isTrial ? '💎 立即订购 · 升级正式版' : '💎 立即续费 / 升级套餐'}
            </button>
            <button type="button" class="btn btn-outline btn-sm" id="btnBillingRefresh" style="color:#F5E8D7;border-color:rgba(255,255,255,0.28);background:transparent;">🔄 刷新状态</button>
          </div>
        </div>
        ${(billing.advisorWechat || billing.advisorPhone) ? `
          <div style="margin-top:14px;padding-top:12px;border-top:1px dashed rgba(255,255,255,0.16);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;font-size:12px;color:#D9C9B6;">
            <div>
              专属续费 / 对公开发票顾问：
              ${billing.advisorWechat ? `微信 <strong style="color:#FFF6EA;">${escapeHtml(billing.advisorWechat)}</strong>` : ''}
              ${billing.advisorPhone ? ` · 电话 <strong style="color:#FFF6EA;">${escapeHtml(billing.advisorPhone)}</strong>` : ''}
            </div>
            ${billing.advisorWechat ? '<button type="button" class="btn btn-outline btn-sm" id="btnCopyAdvisorWechat" style="color:#F5E8D7;border-color:rgba(255,255,255,0.25);background:transparent;">📋 复制顾问微信号</button>' : ''}
          </div>
        ` : ''}
      </div>

      <div class="card" style="margin-bottom:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h3 style="font-size:15px;">可选续费与升级套餐档位</h3>
            <div style="font-size:12px;color:#7a6f64;margin-top:2px;">支持微信扫码、支付宝扫码或对公转账，付款提交核验后由平台核实到账并自动顺延有效期。</div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px;">
          ${plans.map((p, idx) => `
            <div style="border:${idx === 0 ? '1.5px solid #C69C63' : '1px solid #EAE0D2'};background:${idx === 0 ? '#FDFBF7' : '#FFFFFF'};border-radius:10px;padding:14px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px;">
                  <strong style="font-size:14px;color:#221D19;">${escapeHtml(p.name)}</strong>
                  ${p.badge ? `<span class="badge badge-gold" style="font-size:10.5px;">${escapeHtml(p.badge)}</span>` : ''}
                </div>
                <div style="font-size:22px;font-weight:800;color:#8D6238;margin-bottom:6px;">
                  ¥${p.price.toLocaleString()}<span style="font-size:12px;font-weight:400;color:#8c8176;"> / ${escapeHtml(p.unitLabel)}（${p.days}天）</span>${p.originalPrice > p.price ? `<span style="font-size:12px;font-weight:400;color:#b0a69b;text-decoration:line-through;margin-left:6px;">原价 ¥${p.originalPrice.toLocaleString()}</span>` : ''}
                </div>
                <div style="font-size:12px;color:#6E6359;line-height:1.55;">${escapeHtml(p.desc || '包含独立品牌小程序门户、获客工具与学员交付驾驶舱完整服务。')}</div>
              </div>
              <button type="button" class="btn ${idx === 0 ? 'btn-primary' : 'btn-outline'} btn-sm js-billing-pick-plan" style="width:100%;">选择此套餐续费</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card" style="margin-bottom:18px;overflow-x:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h3 style="font-size:15px;display:flex;align-items:center;gap:8px;">
              <span>🧾 我的订购与付款核验单</span>
              ${pendingCount > 0 ? `<span class="badge badge-gold">${pendingCount} 笔待平台核验</span>` : ''}
            </h3>
            <div style="font-size:12px;color:#7a6f64;margin-top:2px;">展示本工作室提交的所有扫码付款 / 转账核验单及平台审核结果。</div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="btnBillingReloadOrders">🔄 刷新订单</button>
        </div>
        <table class="data-table">
          <thead>
            <tr>
              <th>订单编号 / 提交时间</th>
              <th>订购套餐与周期</th>
              <th>应付金额 / 方式</th>
              <th>付款备注</th>
              <th>审核状态与结果</th>
            </tr>
          </thead>
          <tbody>
            ${orders.length === 0 ? '<tr><td colspan="5" style="text-align:center;color:#999;padding:24px;">暂无订购核验记录，点击上方「立即续费 / 升级套餐」即可发起订购</td></tr>' : orders.map(o => `
              <tr>
                <td>
                  <div style="font-weight:700;color:#221D19;">${escapeHtml(o.orderNo || o.id)}</div>
                  <div style="font-size:11px;color:#8c8176;">${escapeHtml(o.createdAt || '')}</div>
                </td>
                <td>${escapeHtml(o.plan || '标准独立品牌版')} · ${o.days || (o.years || 1) * 365}天${o.unitLabel ? `（${escapeHtml(o.unitLabel)}）` : ''}</td>
                <td>
                  <strong style="color:#B83227;">¥${Number(o.amount || 0).toLocaleString()}</strong>
                  <div style="font-size:11px;color:#7a6f64;">${escapeHtml(o.payChannel || '')}</div>
                </td>
                <td style="max-width:200px;font-size:12px;color:#5c5249;">${escapeHtml(o.payerNote || '—')}</td>
                <td>
                  ${orderStatusBadge(o.status)}
                  ${o.newExpireTime ? `<div style="font-size:11px;color:#2E6B29;margin-top:3px;">已顺延至 ${escapeHtml(o.newExpireTime)}</div>` : ''}
                  ${o.reviewRemark ? `<div style="font-size:11px;color:#8c8176;margin-top:2px;">${escapeHtml(o.reviewRemark)}</div>` : ''}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="card" style="overflow-x:auto;">
        <div style="margin-bottom:12px;">
          <h3 style="font-size:15px;">📜 历史续费与有效期变更流水</h3>
          <div style="font-size:12px;color:#7a6f64;margin-top:2px;">记录每次转正、续费、延长体验或调期的完整有效期变更明细。</div>
        </div>
        <table class="data-table">
          <thead>
            <tr>
              <th>变更类型 / 时间</th>
              <th>有效期变动</th>
              <th>套餐版本</th>
              <th>实收金额 / 方式</th>
              <th>操作人 / 备注</th>
            </tr>
          </thead>
          <tbody>
            ${renewLogs.length === 0 ? '<tr><td colspan="5" style="text-align:center;color:#999;padding:24px;">暂无历史有效期变更记录</td></tr>' : renewLogs.map(l => `
              <tr>
                <td>
                  <span class="badge ${l.isTrial ? 'badge-gold' : 'badge-done'}" style="font-size:11px;">${escapeHtml(l.actionType || (l.isTrial ? '体验调整' : '续费延期'))}</span>
                  <div style="font-size:11px;color:#8c8176;margin-top:3px;">${escapeHtml(l.createdAt || '-')}</div>
                </td>
                <td style="font-size:12.5px;">
                  <strong>${escapeHtml(l.oldExpireTime || '-')}</strong> → <strong style="color:#8D6238;">${escapeHtml(l.newExpireTime || '-')}</strong>
                  <div style="font-size:11px;color:#7a6f64;">${l.mode === 'extend' && l.days ? `顺延 +${l.days} 天` : '指定到期日'}</div>
                </td>
                <td style="font-size:12.5px;">${escapeHtml(l.plan || '-')}</td>
                <td style="font-size:12.5px;">
                  ${l.amount !== null && l.amount !== undefined && l.amount !== '' ? `<strong style="color:#8D6238;">¥${Number(l.amount).toLocaleString()}</strong>` : '<span style="color:#999;">—</span>'}
                  ${l.payChannel ? `<div style="font-size:11px;color:#7a6f64;">${escapeHtml(l.payChannel)}</div>` : ''}
                </td>
                <td style="font-size:12px;color:#5c5249;">
                  <div>${escapeHtml(l.operator || '平台超管')}</div>
                  ${l.remark ? `<div style="font-size:11px;color:#8c8176;margin-top:2px;">${escapeHtml(l.remark)}</div>` : ''}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    const openRenew = () => openUpgradeOfficialModal(tenant);
    const renewBtn = document.getElementById('btnBillingRenewNow');
    if (renewBtn) renewBtn.addEventListener('click', openRenew);
    container.querySelectorAll('.js-billing-pick-plan').forEach(btn => {
      btn.addEventListener('click', openRenew);
    });
    const refreshBtn = document.getElementById('btnBillingRefresh');
    if (refreshBtn) refreshBtn.addEventListener('click', () => refreshCurrentPortal(false));
    const reloadOrdersBtn = document.getElementById('btnBillingReloadOrders');
    if (reloadOrdersBtn) reloadOrdersBtn.addEventListener('click', () => renderBillingView(container));
    const copyAdvBtn = document.getElementById('btnCopyAdvisorWechat');
    if (copyAdvBtn && billing.advisorWechat) {
      copyAdvBtn.addEventListener('click', () => copyText(billing.advisorWechat, `已复制顾问微信号：${billing.advisorWechat}`));
    }
  }

  // ==================== 共享视图：云开发连接设置 ====================
  function renderSettingsView(container) {
    const url = API.getCloudUrl();
    const proxy = API.getProxyInfo();
    const secWarn = proxy.securityWarnings;
    const hasDefaultSecrets = secWarn && (secWarn.usingDefaultSecret || secWarn.usingDefaultPasscode);
    container.innerHTML = `
      ${hasDefaultSecrets ? `
        <div class="card" style="margin-bottom:18px;background:#fdf3e3;border:1px solid #e6b87c;">
          <strong style="color:#8a4f0a;font-size:14px;">⚠️ 生产安全加固提醒</strong>
          <div style="font-size:12px;color:#5a4532;margin-top:6px;line-height:1.6;">
            检测到云函数 <code>consultApi</code> 仍在使用默认${secWarn.usingDefaultSecret ? ' <code>PC_TOKEN_SECRET</code>' : ''}${secWarn.usingDefaultPasscode ? ' <code>PLATFORM_PASSCODE</code>' : ''}。正式对外上线前，请在微信云开发控制台 → 云函数环境变量中设置强随机密钥与正式平台口令，并将 <code>pc-web/js/app.js</code> 顶部的 <code>PRODUCTION_MODE</code> 设为 <code>true</code>。
          </div>
        </div>
      ` : ''}
      <div class="card" style="margin-bottom:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h3 style="font-size:16px;">方式一：微信官方服务端 API 代理（推荐 · 体验版免费互通）</h3>
          <span class="badge ${proxy.configured ? 'badge-done' : 'badge-progress'}">${proxy.configured ? '已检测到 .env.local 密钥' : '待配置 WX_APP_SECRET'}</span>
        </div>
        <div class="pipe-grid" style="margin-bottom:12px;">
          <div class="pipe-box"><span class="pipe-box-lbl">dev_saas 小程序 AppID</span>${escapeHtml(proxy.appId || 'wx3aa3136395317b1f')}</div>
          <div class="pipe-box"><span class="pipe-box-lbl">云开发环境 ID</span>${escapeHtml(proxy.cloudEnv || 'cloud1-d7gf2c2g59cc2a156')}</div>
          <div class="pipe-box"><span class="pipe-box-lbl">代理地址</span><code>${escapeHtml(proxy.endpoint || '/api/cloud')}</code></div>
        </div>
        <button class="btn btn-primary" id="btnTestProxy">一键测试官方代理 (/api/cloud)</button>
        <span id="proxyCheckMsg" style="margin-left:10px;font-size:13px;"></span>
      </div>

      <div class="two-col-grid">
        <div class="card">
          <h3 style="font-size:16px;margin-bottom:10px;">方式二：CloudBase 公网 HTTP 地址（可选）</h3>
          <div class="form-group">
            <label class="form-label">consultApi HTTP 触发地址</label>
            <input id="setCloudUrl" class="form-control" value="${escapeHtml(url)}" placeholder="https://xxx.service.tcloudbase.com/consultApi" />
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button class="btn btn-primary" id="btnSaveHttp">测试并启用 HTTP</button>
            <button class="btn btn-outline" id="btnClearHttp">清除 HTTP 地址</button>
          </div>
          <div id="httpCheckMsg" style="margin-top:12px;font-size:13px;"></div>
        </div>

        <div class="card">
          <h3 style="font-size:16px;margin-bottom:10px;">演示模式重置与排查提示</h3>
          <p style="font-size:13px;color:#7a6f64;margin-bottom:12px;">连接 <code>dev_saas</code> 分支小程序时，请确认 <code>pc-web/.env.local</code> 中的 <code>WX_APP_ID</code>、<code>WX_APP_SECRET</code> 和 <code>WX_CLOUD_ENV</code> 对应 <code>wx3aa3136395317b1f</code> 所在的云开发环境，并在微信开发者工具上传部署 <code>cloudfunctions/consultApi</code>。</p>
          <button class="btn btn-outline btn-sm" id="btnResetDemo">重置本地多租户演示数据</button>
        </div>
      </div>
    `;

    document.getElementById('btnTestProxy').addEventListener('click', async () => {
      const box = document.getElementById('proxyCheckMsg');
      box.textContent = '测试中...';
      await API.detectLocalProxy();
      const res = await API.testCloudHealth('/api/cloud');
      box.innerHTML = res.ok ? `<span class="badge badge-done">✅ ${escapeHtml(res.msg)}</span>` : `<span class="badge badge-red">❌ ${escapeHtml(res.msg)}</span>`;
      syncModeBadges();
    });
    document.getElementById('btnSaveHttp').addEventListener('click', async () => {
      const nextUrl = document.getElementById('setCloudUrl').value.trim();
      const box = document.getElementById('httpCheckMsg');
      const res = await API.testCloudHealth(nextUrl);
      if (res.ok) { API.setCloudUrl(nextUrl); box.innerHTML = `<span class="badge badge-done">✅ ${escapeHtml(res.msg)}</span>`; syncModeBadges(); }
      else box.innerHTML = `<span class="badge badge-red">❌ ${escapeHtml(res.msg)}</span>`;
    });
    document.getElementById('btnClearHttp').addEventListener('click', () => { API.setCloudUrl(''); API.logout(); enterLoginScreen(); });
    document.getElementById('btnResetDemo').addEventListener('click', () => { API.resetDemoDb(); refreshCurrentPortal(true); showToast('本地演示数据已重置'); });
  }

  // ==================== 弹窗群 ====================
  function openModal(title, bodyHtml, footerHtml = '') {
    const mask = document.getElementById('modalContainer');
    const footerBlock = footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : '';
    mask.innerHTML = `
      <div class="modal-dialog">
        <div class="modal-header"><div class="modal-title">${escapeHtml(title)}</div><button type="button" class="modal-close" id="btnCloseModal">×</button></div>
        <div>${bodyHtml}</div>
        ${footerBlock}
      </div>
    `;
    mask.classList.remove('hidden');
    document.getElementById('btnCloseModal').addEventListener('click', closeModal);
    mask.onclick = e => { if (e.target === mask) closeModal(); };
  }
  function closeModal() { document.getElementById('modalContainer').classList.add('hidden'); }

  function openCreateTenantModal() {
    const pad2 = n => String(n).padStart(2, '0');
    const calcExpireStr = days => {
      const n = Math.max(1, Math.min(3650, Math.round(Number(days) || 14)));
      const d = new Date(Date.now() + n * 86400000);
      return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    };
    const trialPresets = [
      { days: 7, label: '7天体验' },
      { days: 14, label: '14天体验（推荐）' },
      { days: 30, label: '30天深度体验' }
    ];

    openModal(
      '平台总控台 · 代开新导师工作室',
      `
        <div style="display:flex;gap:8px;margin-bottom:12px;">
          <button type="button" class="btn btn-primary btn-sm js-ct-mode" data-mode="trial" style="flex:1;">🎁 体验期开通（默认）</button>
          <button type="button" class="btn btn-outline btn-sm js-ct-mode" data-mode="paid" style="flex:1;">💎 正式版开通</button>
        </div>

        <div id="ctTrialBar" style="padding:10px 12px;background:#FAF7F2;border:1px solid #EDE3D5;border-radius:10px;margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span style="font-size:12px;font-weight:700;color:#8D6238;">体验期时长快捷选择</span>
            <span id="ctExpirePreview" style="font-size:12px;color:#5c5249;">体验到期日：<strong style="color:#8D6238;">${calcExpireStr(14)}</strong></span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${trialPresets.map(p => `<button type="button" class="btn ${p.days === 14 ? 'btn-primary' : 'btn-outline'} btn-sm js-ct-trial-preset" data-days="${p.days}">${p.label}</button>`).join('')}
          </div>
          <div style="font-size:11px;color:#8c8176;margin-top:6px;">体验期内拥有完整工作室能力，到期后自动暂停登录，可在总控台随时点击「转正 / 续费」升级。</div>
        </div>

        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">工作室名称 *</label><input id="ctStudio" class="form-control" placeholder="如：睿智商业增长社" /></div>
          <div class="form-group"><label class="form-label">首席导师姓名 *</label><input id="ctMentor" class="form-control" placeholder="如：张老师" /></div>
          <div class="form-group"><label class="form-label">主账号手机号（11位）*</label><input id="ctPhone" class="form-control" placeholder="用于导师登录" /></div>
          <div class="form-group"><label class="form-label">初始登录密码 *</label><input id="ctPass" class="form-control" value="8888" /></div>
          <div class="form-group"><label class="form-label">开通套餐</label><input id="ctPlan" class="form-control" value="体验试用版" /></div>
          <div class="form-group"><label class="form-label" id="ctDaysLabel">体验天数</label><input id="ctDays" class="form-control" type="number" min="1" max="3650" value="14" /></div>
        </div>
      `,
      '<button class="btn btn-outline" id="mCancel">取消</button><button class="btn btn-primary" id="mCreateTenant">确认开通体验期（14天）</button>'
    );

    let isTrial = true;
    const planInput = document.getElementById('ctPlan');
    const daysInput = document.getElementById('ctDays');
    const daysLabel = document.getElementById('ctDaysLabel');
    const trialBar = document.getElementById('ctTrialBar');
    const previewEl = document.getElementById('ctExpirePreview');
    const createBtn = document.getElementById('mCreateTenant');

    const syncCreateUi = () => {
      const d = Math.max(1, Math.min(3650, Math.round(Number(daysInput.value) || (isTrial ? 14 : 365))));
      previewEl.innerHTML = `体验到期日：<strong style="color:#8D6238;">${calcExpireStr(d)}</strong>`;
      createBtn.textContent = isTrial ? `确认开通体验期（${d}天）` : `确认开通正式版（${d}天）`;
      document.querySelectorAll('.js-ct-trial-preset').forEach(b => {
        const active = Number(b.dataset.days) === d;
        b.classList.toggle('btn-primary', active);
        b.classList.toggle('btn-outline', !active);
      });
    };

    document.querySelectorAll('.js-ct-mode').forEach(btn => {
      btn.addEventListener('click', () => {
        isTrial = btn.dataset.mode === 'trial';
        document.querySelectorAll('.js-ct-mode').forEach(b => {
          b.classList.toggle('btn-primary', b.dataset.mode === (isTrial ? 'trial' : 'paid'));
          b.classList.toggle('btn-outline', b.dataset.mode !== (isTrial ? 'trial' : 'paid'));
        });
        trialBar.classList.toggle('hidden', !isTrial);
        daysLabel.textContent = isTrial ? '体验天数' : '正式有效天数';
        planInput.value = isTrial ? '体验试用版' : '标准独立品牌版';
        daysInput.value = isTrial ? '14' : '365';
        syncCreateUi();
      });
    });

    document.querySelectorAll('.js-ct-trial-preset').forEach(btn => {
      btn.addEventListener('click', () => {
        daysInput.value = String(Number(btn.dataset.days) || 14);
        syncCreateUi();
      });
    });

    daysInput.addEventListener('input', syncCreateUi);
    document.getElementById('mCancel').addEventListener('click', closeModal);
    createBtn.addEventListener('click', async () => {
      try {
        const days = Math.max(1, Math.min(3650, Math.round(Number(daysInput.value) || (isTrial ? 14 : 365))));
        await API.createTenant({
          studioName: document.getElementById('ctStudio').value,
          mentorName: document.getElementById('ctMentor').value,
          ownerPhone: document.getElementById('ctPhone').value,
          password: document.getElementById('ctPass').value,
          plan: planInput.value.trim() || (isTrial ? '体验试用版' : '标准独立品牌版'),
          isTrial,
          days
        });
        closeModal();
        await refreshCurrentPortal(true);
        showToast(isTrial ? `新工作室已开通（${days}天体验期）` : '新工作室已开通');
      } catch (err) { showToast(err.message); }
    });
  }

  function openRenewTenantModal(tenant, initOpts = {}) {
    const pad2 = n => String(n).padStart(2, '0');
    const formatYmd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const today = new Date();
    const todayYmd = formatYmd(today);
    const curExpire = String(tenant.expireTime || todayYmd);
    const isCurrentlyTrial = tenant.isTrial === true || /体验|试用/.test(String(tenant.plan || ''));
    const calcExtendedYmd = days => {
      const n = Math.max(1, Math.min(3650, Math.round(Number(days) || 0)));
      const cur = new Date(curExpire.replace(/-/g, '/'));
      const base = (!Number.isNaN(cur.getTime()) && cur > today) ? cur : today;
      return formatYmd(new Date(base.getTime() + n * 86400000));
    };
    const logs = Array.isArray(tenant.renewLogs) ? tenant.renewLogs.slice(0, 8) : [];
    const trialPresets = [
      { days: 7, label: '+7天体验' },
      { days: 14, label: '+14天体验' },
      { days: 30, label: '+30天体验' }
    ];
    const formalPresets = [
      { days: 90, label: '+90天(季)' },
      { days: 180, label: '+180天(半年)' },
      { days: 365, label: '+365天(1年)' },
      { days: 730, label: '+730天(2年)' },
      { days: 1095, label: '+1095天(3年)' },
      { days: 1825, label: '+1825天(5年)' }
    ];
    const defaultFormalPlan = (!isCurrentlyTrial && tenant.plan)
      ? tenant.plan
      : (initOpts.plan || '标准独立品牌版');

    // 体验期工作室默认先展示「延长体验期」与「转正为正式版」双选，防止手滑把延长体验做成转正
    let targetIsTrial = initOpts.forceFormal ? false : isCurrentlyTrial;
    let mode = 'extend';
    const initDays = targetIsTrial ? 14 : 365;

    openModal(
      `${isCurrentlyTrial ? '体验期管理 / 转正' : '正式版续费 / 调期'} · ${tenant.studioName || tenant.tenantId}`,
      `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 12px;background:#FAF7F2;border:1px solid #EDE3D5;border-radius:10px;margin-bottom:12px;">
          <div>
            <div style="font-size:13.5px;font-weight:700;color:#221D19;">
              ${escapeHtml(tenant.studioName || '')}
              <span class="badge ${isCurrentlyTrial ? 'badge-gold' : 'badge-done'}" style="font-size:10.5px;margin-left:6px;">${isCurrentlyTrial ? '当前：体验版' : '当前：正式版'}</span>
            </div>
            <div style="font-size:12px;color:#7a6f64;margin-top:3px;">当前套餐：${escapeHtml(tenant.plan || '-')} · 到期日：<strong style="color:#221D19;">${escapeHtml(curExpire)}</strong></div>
          </div>
          <div style="text-align:right;">
            <div id="rnPreviewTag" style="font-size:11px;color:#8D6238;">${targetIsTrial ? '延长体验后到期日' : (isCurrentlyTrial ? '转正为正式版到期日' : '续费后新到期日')}</div>
            <div id="rnPreviewDate" style="font-size:16px;font-weight:700;color:#8D6238;margin-top:2px;">${escapeHtml(calcExtendedYmd(initDays))}</div>
          </div>
        </div>

        ${isCurrentlyTrial ? `
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;">
            <button type="button" class="btn ${targetIsTrial ? 'btn-primary' : 'btn-outline'} btn-sm js-rn-target" data-trial="1" style="padding:8px 10px;">
              🎁 延长体验期（保持体验版）
            </button>
            <button type="button" class="btn ${!targetIsTrial ? 'btn-primary' : 'btn-outline'} btn-sm js-rn-target" data-trial="0" style="padding:8px 10px;">
              💎 转正为正式版
            </button>
          </div>
        ` : ''}

        <div style="display:flex;gap:8px;margin-bottom:12px;">
          <button type="button" class="btn btn-primary btn-sm js-rn-mode" data-mode="extend" style="flex:1;">按时长延长</button>
          <button type="button" class="btn btn-outline btn-sm js-rn-mode" data-mode="exact" style="flex:1;">直接指定到期日（纠错 / 改期）</button>
        </div>

        <div id="rnExtendPane" style="margin-bottom:12px;">
          <div id="rnPresetWrap" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;"></div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label" id="rnDaysLbl">${targetIsTrial ? '延长体验天数（1 - 3650 天）' : '正式版有效天数（1 - 3650 天）'}</label>
            <input id="rnDays" class="form-control" type="number" min="1" max="3650" value="${initDays}" />
          </div>
        </div>

        <div id="rnExactPane" class="hidden" style="margin-bottom:12px;">
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">指定新的到期日期（可往前调回以纠正误操作）</label>
            <input id="rnExactDate" class="form-control" type="date" value="${escapeHtml(curExpire)}" />
          </div>
        </div>

        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">目标套餐版本</label><input id="rnPlan" class="form-control" value="${escapeHtml(targetIsTrial ? '体验试用版' : defaultFormalPlan)}" /></div>
          <div class="form-group"><label class="form-label">实收金额（元，选填）</label><input id="rnAmount" class="form-control" type="number" min="0" step="0.01" placeholder="${targetIsTrial ? '延长体验可留空' : '如：2980，调期纠错可留空'}" /></div>
          <div class="form-group">
            <label class="form-label">收款方式</label>
            <select id="rnPayChannel" class="form-control">
              <option value="赠送/延长体验"${targetIsTrial ? ' selected' : ''}>赠送 / 延长体验</option>
              <option value="微信转账"${!targetIsTrial ? ' selected' : ''}>微信转账</option>
              <option value="支付宝">支付宝</option>
              <option value="对公转账">对公转账</option>
              <option value="线下/其他">线下 / 其他</option>
              <option value="调期纠错">调期纠错</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label">备注 / 转账单号</label><input id="rnRemark" class="form-control" placeholder="如：延长14天体验 / 微信尾号8821" /></div>
        </div>

        <div style="margin-top:8px;padding-top:10px;border-top:1px solid #EFE7DB;">
          <div style="font-size:12px;font-weight:700;color:#5c5249;margin-bottom:6px;">历史体验 / 续费记录（最近 ${logs.length} 条）</div>
          ${logs.length ? `
            <div style="max-height:140px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;">
              ${logs.map(l => `
                <div style="font-size:11.5px;padding:7px 9px;background:#FBF9F5;border:1px solid #EFE7DB;border-radius:7px;line-height:1.5;">
                  <div style="display:flex;justify-content:space-between;gap:8px;color:#221D19;font-weight:600;">
                    <span>
                      ${l.actionType ? `<span class="badge ${l.isTrial ? 'badge-gold' : 'badge-done'}" style="font-size:10px;padding:1px 5px;margin-right:4px;">${escapeHtml(l.actionType)}</span>` : ''}
                      ${escapeHtml(l.oldExpireTime || '-')} → ${escapeHtml(l.newExpireTime || '-')}${l.mode === 'extend' && l.days ? `（+${l.days}天）` : '（指定日期）'}
                    </span>
                    <span style="color:#8D6238;">${l.amount !== null && l.amount !== undefined && l.amount !== '' ? `¥${escapeHtml(String(l.amount))}` : '未填金额'}${l.payChannel ? ` · ${escapeHtml(l.payChannel)}` : ''}</span>
                  </div>
                  <div style="color:#8c8176;font-size:11px;margin-top:2px;">
                    ${escapeHtml(l.createdAt || '')} · ${escapeHtml(l.operator || '平台超管')}${l.plan ? ` · ${escapeHtml(l.plan)}` : ''}${l.remark ? ` · 备注：${escapeHtml(l.remark)}` : ''}
                  </div>
                </div>
              `).join('')}
            </div>
          ` : '<div style="font-size:11.5px;color:#9A8F84;padding:6px 0;">暂无历史记录（本次提交后将自动留档）</div>'}
        </div>
      `,
      '<button class="btn btn-outline" id="mCancel">取消</button><button class="btn btn-primary" id="mConfirmRenew">确认提交</button>'
    );

    const previewEl = document.getElementById('rnPreviewDate');
    const previewTagEl = document.getElementById('rnPreviewTag');
    const confirmBtn = document.getElementById('mConfirmRenew');
    const daysInput = document.getElementById('rnDays');
    const daysLbl = document.getElementById('rnDaysLbl');
    const exactInput = document.getElementById('rnExactDate');
    const extendPane = document.getElementById('rnExtendPane');
    const exactPane = document.getElementById('rnExactPane');
    const presetWrap = document.getElementById('rnPresetWrap');
    const planInput = document.getElementById('rnPlan');
    const payChannelSel = document.getElementById('rnPayChannel');

    const renderPresets = () => {
      const list = targetIsTrial ? trialPresets : formalPresets;
      const curD = Number(daysInput.value) || 0;
      presetWrap.innerHTML = list.map(p =>
        `<button type="button" class="btn ${p.days === curD ? 'btn-primary' : 'btn-outline'} btn-sm js-rn-preset" data-days="${p.days}">${p.label}</button>`
      ).join('');
      presetWrap.querySelectorAll('.js-rn-preset').forEach(btn => {
        btn.addEventListener('click', () => {
          daysInput.value = String(Number(btn.dataset.days) || (targetIsTrial ? 14 : 365));
          renderPresets();
          syncPreview();
        });
      });
    };

    const syncPreview = () => {
      const target = mode === 'exact' ? (exactInput.value || curExpire) : calcExtendedYmd(daysInput.value);
      previewEl.textContent = target;
      if (targetIsTrial) {
        previewTagEl.textContent = mode === 'exact' ? '体验期调期后到期日' : '延长体验后到期日';
        confirmBtn.textContent = mode === 'exact'
          ? `确认调整体验期至 ${target}（保持体验版）`
          : `确认延长体验期至 ${target}（保持体验版）`;
      } else if (isCurrentlyTrial) {
        previewTagEl.textContent = '转正为正式版到期日';
        confirmBtn.textContent = `确认转正为正式版至 ${target}`;
      } else {
        previewTagEl.textContent = mode === 'exact' ? '正式版调期后到期日' : '正式版续费后到期日';
        confirmBtn.textContent = mode === 'exact' ? `确认调期至 ${target}` : `确认续费至 ${target}`;
      }
    };

    renderPresets();
    syncPreview();

    document.querySelectorAll('.js-rn-target').forEach(btn => {
      btn.addEventListener('click', () => {
        targetIsTrial = btn.dataset.trial === '1';
        document.querySelectorAll('.js-rn-target').forEach(b => {
          const active = (b.dataset.trial === '1') === targetIsTrial;
          b.classList.toggle('btn-primary', active);
          b.classList.toggle('btn-outline', !active);
        });
        daysLbl.textContent = targetIsTrial ? '延长体验天数（1 - 3650 天）' : '正式版有效天数（1 - 3650 天）';
        daysInput.value = targetIsTrial ? '14' : '365';
        planInput.value = targetIsTrial ? '体验试用版' : defaultFormalPlan;
        payChannelSel.value = targetIsTrial ? '赠送/延长体验' : '微信转账';
        renderPresets();
        syncPreview();
      });
    });

    document.querySelectorAll('.js-rn-mode').forEach(btn => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        document.querySelectorAll('.js-rn-mode').forEach(b => {
          b.classList.toggle('btn-primary', b.dataset.mode === mode);
          b.classList.toggle('btn-outline', b.dataset.mode !== mode);
        });
        extendPane.classList.toggle('hidden', mode !== 'extend');
        exactPane.classList.toggle('hidden', mode !== 'exact');
        syncPreview();
      });
    });

    daysInput.addEventListener('input', () => {
      renderPresets();
      syncPreview();
    });
    exactInput.addEventListener('change', syncPreview);
    document.getElementById('mCancel').addEventListener('click', closeModal);

    confirmBtn.addEventListener('click', async () => {
      if (mode === 'extend') {
        const d = Math.round(Number(daysInput.value) || 0);
        if (d < 1 || d > 3650) { showToast('请输入 1 至 3650 之间的有效天数'); return; }
      } else if (!exactInput.value) {
        showToast('请选择新的到期日期');
        return;
      }
      confirmBtn.disabled = true;
      const oldText = confirmBtn.textContent;
      confirmBtn.textContent = '提交中...';
      try {
        const payload = {
          mode,
          isTrial: targetIsTrial,
          days: mode === 'extend' ? Math.round(Number(daysInput.value) || (targetIsTrial ? 14 : 365)) : undefined,
          expireDate: mode === 'exact' ? exactInput.value : '',
          plan: planInput.value.trim() || (targetIsTrial ? '体验试用版' : '标准独立品牌版'),
          amount: document.getElementById('rnAmount').value.trim(),
          payChannel: payChannelSel.value,
          remark: document.getElementById('rnRemark').value.trim()
        };
        const res = await API.renewTenant(tenant.tenantId, payload);
        closeModal();
        await refreshCurrentPortal(true);
        const newExp = (res && res.tenant && res.tenant.expireTime) || previewEl.textContent;
        if (targetIsTrial) {
          showToast(`已延长体验期至 ${newExp}（仍为体验版）`);
        } else if (isCurrentlyTrial) {
          showToast(`已成功转正为正式版，到期日更新至 ${newExp}`);
        } else {
          showToast(mode === 'exact' ? `已调整到期日至 ${newExp}` : `续费成功，到期日已更新至 ${newExp}`);
        }
      } catch (err) {
        confirmBtn.disabled = false;
        confirmBtn.textContent = oldText;
        showToast(err.message || '操作失败');
      }
    });
  }

  function renderStudioTrialBanner(container) {
    const existing = document.getElementById('studioTrialBanner');
    const existingChip = document.getElementById('topbarStudioExpire');
    const isPlatformOnlyView = ['platform_overview', 'platform_monitor', 'platform_invites', 'platform_templates'].includes(state.view);
    const tenant = state.studioData && state.studioData.tenant;
    if (isPlatformOnlyView || !tenant) {
      if (existing) existing.remove();
      if (existingChip) existingChip.remove();
      return;
    }
    const isTrial = tenant.isTrial === true || /体验|试用/.test(String(tenant.plan || ''));
    const pad2 = n => String(n).padStart(2, '0');
    const now = new Date();
    const today = new Date(`${now.getFullYear()}/${pad2(now.getMonth() + 1)}/${pad2(now.getDate())}`);
    const expDate = new Date(String(tenant.expireTime || '').replace(/-/g, '/'));
    const daysLeft = Number.isNaN(expDate.getTime()) ? 0 : Math.ceil((expDate - today) / 86400000);

    // 始终在导师工作台顶部状态栏同步展示当前套餐与到期日（正式版/体验版均可见）
    const anchorEl = document.getElementById('btnRefreshData') || document.getElementById('topbarUserMenuWrap') || document.getElementById('topbarUserChip');
    if (anchorEl && anchorEl.parentNode) {
      const chip = existingChip || document.createElement('button');
      chip.id = 'topbarStudioExpire';
      chip.type = 'button';
      chip.title = '点击查看套餐或立即订购 / 续费';
      chip.style.cssText = [
        'border-radius:999px',
        'padding:4px 10px',
        'font-size:11.5px',
        'font-weight:600',
        'cursor:pointer',
        'white-space:nowrap',
        isTrial
          ? 'background:#FFF5E2;border:1px solid #E5C185;color:#8D5817;'
          : (daysLeft <= 7
            ? 'background:#FFF0ED;border:1px solid #F0B4A8;color:#B83227;'
            : 'background:#F4F8F2;border:1px solid #C9DEC2;color:#2E6B29;')
      ].join(';');
      chip.textContent = isTrial
        ? `🎁 体验期 · 到期 ${tenant.expireTime || '-'}`
        : `💎 ${tenant.plan || '正式版'} · 到期 ${tenant.expireTime || '-'}`;
      chip.onclick = () => openUpgradeOfficialModal(tenant);
      if (!existingChip) anchorEl.parentNode.insertBefore(chip, anchorEl);
    }

    const isExpiringSoon = !isTrial && daysLeft <= 7;
    if (!isTrial && !isExpiringSoon) {
      if (existing) existing.remove();
      return;
    }

    const urgent = daysLeft <= 3;
    const banner = existing || document.createElement('div');
    banner.id = 'studioTrialBanner';
    banner.style.cssText = [
      'display:flex',
      'align-items:center',
      'justify-content:space-between',
      'gap:14px',
      'flex-wrap:wrap',
      'padding:11px 16px',
      'margin-bottom:14px',
      'border-radius:10px',
      urgent
        ? 'background:linear-gradient(90deg,#FFF3F0 0%,#FFE6E0 100%);border:1px solid #F3B7AA;color:#8E261B;'
        : 'background:linear-gradient(90deg,#FFF9EE 0%,#FAF0DC 100%);border:1px solid #E5CCA3;color:#5C3D18;'
    ].join(';');

    const titleText = isTrial
      ? (daysLeft < 0
        ? `体验期已到期（${escapeHtml(tenant.expireTime || '')}）`
        : `当前为体验试用期 · 剩余 ${daysLeft} 天（到期日：${escapeHtml(tenant.expireTime || '')}）`)
      : (daysLeft < 0
        ? `正式版已到期（${escapeHtml(tenant.expireTime || '')}）`
        : `正式版即将到期 · 剩余 ${daysLeft} 天（到期日：${escapeHtml(tenant.expireTime || '')}）`);

    const subText = isTrial
      ? '升级正式版后永久保留当前装修、宣传单、案例库与学员交付数据，不中断使用。'
      : '请及时续费以保障导师门户与学员服务正常访问。';

    banner.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
        <span style="font-size:18px;line-height:1;">${urgent ? '⚠️' : '🎁'}</span>
        <div style="min-width:0;">
          <div style="font-size:13.5px;font-weight:700;">${titleText}</div>
          <div style="font-size:12px;opacity:0.86;margin-top:2px;">${subText}</div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
        <button type="button" class="btn btn-primary btn-sm" id="btnStudioUpgradeNow" style="background:${urgent ? '#B83227' : '#8D6238'};border-color:${urgent ? '#B83227' : '#8D6238'};padding:6px 14px;font-weight:700;">${isTrial ? '立即订购 · 升级正式版' : '立即续费'}</button>
      </div>
    `;

    if (!existing && container && container.parentNode) {
      container.parentNode.insertBefore(banner, container);
    }
    const btn = document.getElementById('btnStudioUpgradeNow');
    if (btn) btn.onclick = () => openUpgradeOfficialModal(tenant);
  }

  function pickAndUploadBillingQr(fileName, onDone) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files && input.files[0];
      if (!file) return;
      showToast('正在压缩并上传收款码…');
      const reader = new FileReader();
      reader.onload = ev => {
        const rawUrl = ev.target && ev.target.result;
        if (!rawUrl) return;
        const img = new Image();
        img.onload = async () => {
          const compress = maxChars => {
            const srcW = img.naturalWidth || img.width || 720;
            const srcH = img.naturalHeight || img.height || 720;
            const steps = [
              { maxSide: 720, qualities: [0.84, 0.72, 0.60, 0.48] },
              { maxSide: 560, qualities: [0.75, 0.60, 0.45] },
              { maxSide: 420, qualities: [0.60, 0.42] }
            ];
            const c = document.createElement('canvas');
            const c2d = c.getContext('2d');
            let out = '';
            for (let i = 0; i < steps.length; i++) {
              const { maxSide, qualities } = steps[i];
              let w = srcW;
              let h = srcH;
              if (w > maxSide || h > maxSide) {
                const r = Math.min(maxSide / w, maxSide / h);
                w = Math.max(1, Math.round(w * r));
                h = Math.max(1, Math.round(h * r));
              }
              c.width = w;
              c.height = h;
              c2d.fillStyle = '#ffffff';
              c2d.fillRect(0, 0, w, h);
              c2d.drawImage(img, 0, 0, w, h);
              for (let j = 0; j < qualities.length; j++) {
                out = c.toDataURL('image/jpeg', qualities[j]);
                if (out.length <= maxChars) return out;
              }
            }
            return out;
          };
          const doUp = async limit => {
            const dataUrl = compress(limit);
            const res = await API.uploadImage(getActiveTenantId() || 'platform', {
              base64: dataUrl,
              folder: 'platform_billing',
              fileName: fileName || `qr_${Date.now()}.jpg`
            });
            return (res && (res.url || res.fileId)) || dataUrl;
          };
          try {
            let url = '';
            try { url = await doUp(85000); } catch (e1) {
              if (e1 && /413/.test(String(e1.message || ''))) url = await doUp(52000);
              else throw e1;
            }
            if (typeof onDone === 'function') onDone(url);
            showToast('收款码上传成功');
          } catch (err) {
            showToast(`收款码上传失败：${(err && err.message) || '请重试'}`);
          }
        };
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }

  async function openBillingConfigModal() {
    let cfg = (state.platformData && state.platformData.billingConfig) || {};
    try {
      const res = await API.getBillingConfig();
      if (res && res.config) cfg = res.config;
    } catch (e) {}
    const defaultPlans = [
      {
        id: 'plan_std_year',
        name: '标准独立品牌版',
        price: Number(cfg.standardPrice) || 2980,
        days: 365,
        unitLabel: '年',
        badge: '推荐',
        desc: '独立品牌小程序门户 · 电子宣传单图文排版 · 专属太阳码 · 10+42 交付驾驶舱'
      },
      {
        id: 'plan_flg_year',
        name: '旗舰私董交付版',
        price: Number(cfg.flagshipPrice) || 5980,
        days: 365,
        unitLabel: '年',
        badge: '',
        desc: '含标准版全部能力 · 多助教协同账号 · 私董圈子与高级获客雷达 · 1V1 上线陪跑'
      }
    ];
    const draft = {
      wechatQrUrl: cfg.wechatQrUrl || '',
      alipayQrUrl: cfg.alipayQrUrl || '',
      bankInfo: cfg.bankInfo || '',
      advisorWechat: cfg.advisorWechat || 'guoshi_space',
      advisorPhone: cfg.advisorPhone || '',
      reviewSilentMode: !!cfg.reviewSilentMode,
      showTestTools: !!cfg.showTestTools,
      plans: (Array.isArray(cfg.plans) && cfg.plans.length)
        ? cfg.plans.map(p => ({ ...p }))
        : defaultPlans,
      notice: cfg.notice || '扫码付款时请务必在转账备注中填写上方订单编号，付款后点击「我已付款，提交核验」，平台核实到账后 5 分钟内为您一键转正。'
    };

    const renderBillingModal = () => {
      openModal(
        '平台总控台 · 官方收款码与套餐档位配置',
        `
          <div style="max-height:70vh;overflow-y:auto;padding-right:4px;">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">
              <div style="border:1px dashed #D8CBB8;border-radius:10px;padding:10px;background:#FBF9F5;text-align:center;">
                <div style="font-size:12.5px;font-weight:700;color:#221D19;margin-bottom:8px;">官方微信收款码</div>
                ${draft.wechatQrUrl
                  ? `<img src="${escapeHtml(draft.wechatQrUrl)}" style="width:120px;height:120px;object-fit:contain;border-radius:8px;background:#FFF;border:1px solid #EFE7DB;display:block;margin:0 auto 8px;" />`
                  : `<div style="width:120px;height:120px;border-radius:8px;background:#F3ECE2;display:flex;align-items:center;justify-content:center;font-size:11.5px;color:#9A8F84;margin:0 auto 8px;">暂未上传微信收款码</div>`}
                <div style="display:flex;gap:6px;justify-content:center;">
                  <button type="button" class="btn btn-outline btn-sm" id="btnUpWechatQr">${draft.wechatQrUrl ? '更换二维码' : '上传微信码'}</button>
                  ${draft.wechatQrUrl ? '<button type="button" class="btn btn-outline btn-sm" id="btnClrWechatQr">清除</button>' : ''}
                </div>
              </div>
              <div style="border:1px dashed #D8CBB8;border-radius:10px;padding:10px;background:#FBF9F5;text-align:center;">
                <div style="font-size:12.5px;font-weight:700;color:#221D19;margin-bottom:8px;">官方支付宝收款码</div>
                ${draft.alipayQrUrl
                  ? `<img src="${escapeHtml(draft.alipayQrUrl)}" style="width:120px;height:120px;object-fit:contain;border-radius:8px;background:#FFF;border:1px solid #EFE7DB;display:block;margin:0 auto 8px;" />`
                  : `<div style="width:120px;height:120px;border-radius:8px;background:#F3ECE2;display:flex;align-items:center;justify-content:center;font-size:11.5px;color:#9A8F84;margin:0 auto 8px;">暂未上传支付宝收款码</div>`}
                <div style="display:flex;gap:6px;justify-content:center;">
                  <button type="button" class="btn btn-outline btn-sm" id="btnUpAlipayQr">${draft.alipayQrUrl ? '更换二维码' : '上传支付宝码'}</button>
                  ${draft.alipayQrUrl ? '<button type="button" class="btn btn-outline btn-sm" id="btnClrAlipayQr">清除</button>' : ''}
                </div>
              </div>
            </div>

            <div style="border:1px solid #EDE3D5;border-radius:10px;padding:12px;background:#FAF7F2;margin-bottom:14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                <div>
                  <div style="font-size:13px;font-weight:700;color:#221D19;">订购套餐档位配置（共 ${draft.plans.length} 档）</div>
                  <div style="font-size:11px;color:#7a6f64;">可自由修改名称、定价、天数（支持季度/半年/1年/2年/3年/5年）、角标与权益文案。</div>
                </div>
                <div style="display:flex;gap:5px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary btn-sm" id="btnApplyRecommendedPlans" style="background:#255a21;border-color:#255a21;">✨ 一键应用推荐 4 档套餐</button>
                  <button type="button" class="btn btn-outline btn-sm" id="btnAddPlanQuarter">+ 季度(90天)</button>
                  <button type="button" class="btn btn-outline btn-sm" id="btnAddPlanHalf">+ 半年(180天)</button>
                  <button type="button" class="btn btn-outline btn-sm" id="btnAddPlan2Y">+ 2年(730天)</button>
                  <button type="button" class="btn btn-outline btn-sm" id="btnAddPlan3Y">+ 3年(1095天)</button>
                  <button type="button" class="btn btn-outline btn-sm" id="btnAddPlan5Y">+ 5年(1825天)</button>
                  <button type="button" class="btn btn-outline btn-sm" id="btnAddPlanCustom">+ 自定义档位</button>
                </div>
              </div>
              <div style="display:flex;flex-direction:column;gap:8px;">
                ${draft.plans.map((p, idx) => `
                  <div style="background:#FFFFFF;border:1px solid #E8DDD0;border-radius:8px;padding:10px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                      <span style="font-size:12px;font-weight:700;color:#8D6238;">档位 ${idx + 1}</span>
                      <div style="display:flex;gap:4px;">
                        ${idx > 0 ? `<button type="button" class="mini-icon-btn js-plan-up" data-idx="${idx}" style="font-size:11px;">上移</button>` : ''}
                        ${idx < draft.plans.length - 1 ? `<button type="button" class="mini-icon-btn js-plan-down" data-idx="${idx}" style="font-size:11px;">下移</button>` : ''}
                        ${draft.plans.length > 1 ? `<button type="button" class="mini-icon-btn js-plan-del" data-idx="${idx}" style="font-size:11px;color:#B83227;">删除</button>` : ''}
                      </div>
                    </div>
                    <div style="display:grid;grid-template-columns:2fr 1fr;gap:8px;margin-bottom:6px;">
                      <input class="form-control js-plan-name" data-idx="${idx}" value="${escapeHtml(p.name || '')}" placeholder="套餐名称，如：标准2年版" style="padding:5px 8px;font-size:12.5px;font-weight:600;" />
                      <input class="form-control js-plan-badge" data-idx="${idx}" value="${escapeHtml(p.badge || '')}" placeholder="角标(可选) 如:主推" style="padding:5px 8px;font-size:12px;" />
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:8px;margin-bottom:6px;">
                      <div>
                        <div style="font-size:10.5px;color:#7a6f64;margin-bottom:2px;">售价（元）</div>
                        <input class="form-control js-plan-price" data-idx="${idx}" type="number" min="1" step="0.01" value="${escapeHtml(String(p.price || ''))}" placeholder="如：980" style="padding:5px 8px;font-size:12px;" />
                      </div>
                      <div>
                        <div style="font-size:10.5px;color:#7a6f64;margin-bottom:2px;">划线原价（选填）</div>
                        <input class="form-control js-plan-orig" data-idx="${idx}" type="number" min="0" step="0.01" value="${escapeHtml(p.originalPrice > 0 ? String(p.originalPrice) : '')}" placeholder="如：2980" style="padding:5px 8px;font-size:12px;" />
                      </div>
                      <div>
                        <div style="font-size:10.5px;color:#7a6f64;margin-bottom:2px;">有效天数</div>
                        <input class="form-control js-plan-days" data-idx="${idx}" type="number" min="1" max="3650" value="${escapeHtml(String(p.days || 365))}" placeholder="如：365" style="padding:5px 8px;font-size:12px;" />
                      </div>
                      <div>
                        <div style="font-size:10.5px;color:#7a6f64;margin-bottom:2px;">周期标签</div>
                        <input class="form-control js-plan-unit" data-idx="${idx}" value="${escapeHtml(p.unitLabel || '')}" placeholder="季 / 年 / 2年" style="padding:5px 8px;font-size:12px;" />
                      </div>
                    </div>
                    <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-bottom:6px;">
                      <span style="font-size:10.5px;color:#8c8176;">快捷时长：</span>
                      ${[
                        { d: 90, u: '季', t: '季度(90天)' },
                        { d: 180, u: '半年', t: '半年(180天)' },
                        { d: 365, u: '年', t: '1年(365天)' },
                        { d: 730, u: '2年', t: '2年(730天)' },
                        { d: 1095, u: '3年', t: '3年(1095天)' },
                        { d: 1825, u: '5年', t: '5年(1825天)' }
                      ].map(q => `<button type="button" class="mini-icon-btn js-plan-qdur" data-idx="${idx}" data-days="${q.d}" data-unit="${q.u}" style="font-size:10.5px;padding:1px 6px;${Number(p.days) === q.d ? 'background:#8D6238;color:#FFF;border-color:#8D6238;' : ''}">${q.t}</button>`).join('')}
                    </div>
                    <textarea class="form-control js-plan-desc" data-idx="${idx}" placeholder="权益文案，如：独立品牌小程序门户 · 电子宣传单 · 专属太阳码" style="min-height:48px;padding:5px 8px;font-size:11.5px;line-height:1.5;">${escapeHtml(p.desc || '')}</textarea>
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="two-col-grid">
              <div class="form-group"><label class="form-label">平台顾问微信号</label><input id="bcAdvWechat" class="form-control" value="${escapeHtml(draft.advisorWechat)}" /></div>
              <div class="form-group"><label class="form-label">平台咨询电话（选填）</label><input id="bcAdvPhone" class="form-control" value="${escapeHtml(draft.advisorPhone)}" placeholder="如：13800138000" /></div>
            </div>

            <div class="form-group">
              <label class="form-label">对公转账账户信息（选填，支持多行）</label>
              <textarea id="bcBankInfo" class="form-control" style="min-height:60px;" placeholder="户名：XX科技有限公司&#10;开户行：招商银行XX支行&#10;账号：6225 xxxx xxxx">${escapeHtml(draft.bankInfo)}</textarea>
            </div>
            <div class="form-group">
              <label class="form-label">付款说明提示语</label>
              <input id="bcNotice" class="form-control" value="${escapeHtml(draft.notice)}" />
            </div>
            <div style="border:1px solid #EDE3D5;border-radius:10px;padding:12px;background:#FAF7F2;margin-top:12px;">
              <div style="font-size:12.5px;font-weight:700;color:#221D19;margin-bottom:8px;">小程序提审与合规开关</div>
              <label class="chk-inline" style="display:flex;align-items:flex-start;gap:8px;font-size:12px;color:#4a4038;margin-bottom:8px;cursor:pointer;">
                <input type="checkbox" id="bcReviewSilent" ${draft.reviewSilentMode ? 'checked' : ''} style="margin-top:2px;" />
                <span><strong>提审静默模式</strong>：开启后，访客首次打开宣传单不主动弹窗索要手机号，避免微信提审被拒；审核通过后取消勾选即可恢复自动留资。</span>
              </label>
              <label class="chk-inline" style="display:flex;align-items:flex-start;gap:8px;font-size:12px;color:#4a4038;cursor:pointer;">
                <input type="checkbox" id="bcShowTestTools" ${draft.showTestTools ? 'checked' : ''} style="margin-top:2px;" />
                <span><strong>显示单号自测工具</strong>：控制小程序端「模拟新客弹窗」与「恢复初始演示数据」测试入口，正式对外交付建议关闭。</span>
              </label>
            </div>
          </div>
        `,
        '<button class="btn btn-outline" id="mCancel">取消</button><button class="btn btn-primary" id="mSaveBillingCfg">保存收款与套餐配置</button>'
      );

      const syncInputs = () => {
        draft.advisorWechat = document.getElementById('bcAdvWechat').value.trim() || 'guoshi_space';
        draft.advisorPhone = document.getElementById('bcAdvPhone').value.trim();
        draft.bankInfo = document.getElementById('bcBankInfo').value.trim();
        draft.notice = document.getElementById('bcNotice').value.trim();
        const revEl = document.getElementById('bcReviewSilent');
        const testEl = document.getElementById('bcShowTestTools');
        if (revEl) draft.reviewSilentMode = !!revEl.checked;
        if (testEl) draft.showTestTools = !!testEl.checked;
        document.querySelectorAll('.js-plan-name').forEach(el => {
          const i = Number(el.dataset.idx);
          if (draft.plans[i]) draft.plans[i].name = el.value.trim();
        });
        document.querySelectorAll('.js-plan-badge').forEach(el => {
          const i = Number(el.dataset.idx);
          if (draft.plans[i]) draft.plans[i].badge = el.value.trim();
        });
        document.querySelectorAll('.js-plan-price').forEach(el => {
          const i = Number(el.dataset.idx);
          if (draft.plans[i]) draft.plans[i].price = Number(el.value) || 0;
        });
        document.querySelectorAll('.js-plan-orig').forEach(el => {
          const i = Number(el.dataset.idx);
          if (draft.plans[i]) draft.plans[i].originalPrice = Number(el.value) || 0;
        });
        document.querySelectorAll('.js-plan-days').forEach(el => {
          const i = Number(el.dataset.idx);
          if (draft.plans[i]) draft.plans[i].days = Math.max(1, Math.min(3650, Math.round(Number(el.value) || 365)));
        });
        document.querySelectorAll('.js-plan-unit').forEach(el => {
          const i = Number(el.dataset.idx);
          if (draft.plans[i]) draft.plans[i].unitLabel = el.value.trim();
        });
        document.querySelectorAll('.js-plan-desc').forEach(el => {
          const i = Number(el.dataset.idx);
          if (draft.plans[i]) draft.plans[i].desc = el.value.trim();
        });
      };

      const addTier = item => {
        syncInputs();
        if (draft.plans.length >= 12) { showToast('最多配置 12 个套餐档位'); return; }
        draft.plans.push({ id: `plan_${Date.now()}_${draft.plans.length}`, ...item });
        renderBillingModal();
      };
      const applyRecBtn = document.getElementById('btnApplyRecommendedPlans');
      if (applyRecBtn) {
        applyRecBtn.addEventListener('click', () => {
          syncInputs();
          draft.plans = [
            { id: 'plan_std_year', name: '标准独立品牌版', price: 980, originalPrice: 2980, days: 365, unitLabel: '年', badge: '早鸟推荐', desc: '独立品牌小程序门户 · 电子宣传单与获客雷达 · 问卷/测评引流 · 10+42 交付驾驶舱 · 免费在线手写电子合同（PDF归档）' },
            { id: 'plan_std_2year', name: '标准 2 年版', price: 1568, originalPrice: 5960, days: 730, unitLabel: '2年', badge: '8折·省392元', desc: '含标准版全部能力 · 在线手写电子合同与 PDF 归档 · 私董圈子 · 2年(730天)稳定护航' },
            { id: 'plan_std_quarter', name: '标准季度版', price: 580, originalPrice: 980, days: 90, unitLabel: '季', badge: '轻享体验', desc: '独立品牌小程序门户 · 电子宣传单图文排版 · 在线电子合同 · 90天完整功能体验' },
            { id: 'plan_flg_year', name: '旗舰代建陪跑版', price: 2980, originalPrice: 5980, days: 365, unitLabel: '年', badge: '省心代建', desc: '含标准版全部能力 · 多助教协同账号 · 私董圈子与大额存储 · 1V1 上线代搭建（官网+宣传单+首套交付与协议模板）' }
          ];
          renderBillingModal();
          showToast('已填入推荐 4 档套餐方案，请点击底部「保存」生效');
        });
      }
      document.getElementById('btnAddPlanQuarter').addEventListener('click', () => addTier({
        name: '标准季度版',
        price: 980,
        days: 90,
        unitLabel: '季',
        badge: '轻享',
        desc: '独立品牌小程序门户 · 电子宣传单图文排版 · 专属太阳码 · 90天完整服务'
      }));
      document.getElementById('btnAddPlanHalf').addEventListener('click', () => addTier({
        name: '标准半年版',
        price: 1680,
        days: 180,
        unitLabel: '半年',
        badge: '热门',
        desc: '独立品牌小程序门户 · 电子宣传单图文排版 · 专属太阳码 · 180天完整服务'
      }));
      document.getElementById('btnAddPlan2Y').addEventListener('click', () => addTier({
        name: '标准 2 年版',
        price: 4980,
        days: 730,
        unitLabel: '2年',
        badge: '省千元',
        desc: '独立品牌小程序门户 · 电子宣传单图文排版 · 专属太阳码 · 2年(730天)稳定护航'
      }));
      document.getElementById('btnAddPlan3Y').addEventListener('click', () => addTier({
        name: '标准 3 年版',
        price: 6980,
        days: 1095,
        unitLabel: '3年',
        badge: '超值',
        desc: '独立品牌小程序门户 · 电子宣传单图文排版 · 专属太阳码 · 3年(1095天)长期合作'
      }));
      document.getElementById('btnAddPlan5Y').addEventListener('click', () => addTier({
        name: '旗舰 5 年战略版',
        price: 9980,
        days: 1825,
        unitLabel: '5年',
        badge: '战略特惠',
        desc: '全功能独立品牌门户 · 多助教协同 · 交付驾驶舱 · 5年(1825天)长效锁价'
      }));
      document.getElementById('btnAddPlanCustom').addEventListener('click', () => addTier({
        name: `新套餐档位 ${draft.plans.length + 1}`,
        price: 1980,
        days: 365,
        unitLabel: '年',
        badge: '',
        desc: '在此填写该套餐的核心权益说明'
      }));

      document.querySelectorAll('.js-plan-qdur').forEach(b => b.addEventListener('click', () => {
        syncInputs();
        const i = Number(b.dataset.idx);
        if (draft.plans[i]) {
          draft.plans[i].days = Number(b.dataset.days) || 365;
          draft.plans[i].unitLabel = b.dataset.unit || '';
          renderBillingModal();
        }
      }));

      document.querySelectorAll('.js-plan-up').forEach(b => b.addEventListener('click', () => {
        syncInputs();
        const i = Number(b.dataset.idx);
        if (i > 0) {
          const tmp = draft.plans[i - 1];
          draft.plans[i - 1] = draft.plans[i];
          draft.plans[i] = tmp;
          renderBillingModal();
        }
      }));
      document.querySelectorAll('.js-plan-down').forEach(b => b.addEventListener('click', () => {
        syncInputs();
        const i = Number(b.dataset.idx);
        if (i < draft.plans.length - 1) {
          const tmp = draft.plans[i + 1];
          draft.plans[i + 1] = draft.plans[i];
          draft.plans[i] = tmp;
          renderBillingModal();
        }
      }));
      document.querySelectorAll('.js-plan-del').forEach(b => b.addEventListener('click', () => {
        syncInputs();
        if (draft.plans.length <= 1) { showToast('至少保留 1 个套餐档位'); return; }
        draft.plans.splice(Number(b.dataset.idx), 1);
        renderBillingModal();
      }));

      document.getElementById('btnUpWechatQr').addEventListener('click', () => {
        syncInputs();
        pickAndUploadBillingQr(`wechat_pay_qr_${Date.now()}.jpg`, url => {
          draft.wechatQrUrl = url;
          renderBillingModal();
        });
      });
      const clrW = document.getElementById('btnClrWechatQr');
      if (clrW) clrW.addEventListener('click', () => { syncInputs(); draft.wechatQrUrl = ''; renderBillingModal(); });

      document.getElementById('btnUpAlipayQr').addEventListener('click', () => {
        syncInputs();
        pickAndUploadBillingQr(`alipay_pay_qr_${Date.now()}.jpg`, url => {
          draft.alipayQrUrl = url;
          renderBillingModal();
        });
      });
      const clrA = document.getElementById('btnClrAlipayQr');
      if (clrA) clrA.addEventListener('click', () => { syncInputs(); draft.alipayQrUrl = ''; renderBillingModal(); });

      document.getElementById('mCancel').addEventListener('click', closeModal);
      document.getElementById('mSaveBillingCfg').addEventListener('click', async () => {
        syncInputs();
        const validPlans = draft.plans.filter(p => p.name && Number(p.price) > 0);
        if (!validPlans.length) {
          showToast('请至少填写 1 个有效的套餐名称和大于 0 的售价');
          return;
        }
        const btn = document.getElementById('mSaveBillingCfg');
        btn.disabled = true;
        btn.textContent = '保存中...';
        try {
          await API.saveBillingConfig({
            ...draft,
            plans: validPlans,
            standardPrice: validPlans[0].price,
            flagshipPrice: (validPlans[1] && validPlans[1].price) || validPlans[0].price
          });
          closeModal();
          await refreshCurrentPortal(true);
          showToast('官方收款码与套餐档位已保存');
        } catch (err) {
          btn.disabled = false;
          btn.textContent = '保存收款与套餐配置';
          showToast(err.message || '保存失败');
        }
      });
    };

    renderBillingModal();
  }

  async function openUpgradeOfficialModal(tenant) {
    const isPlatformAdmin = state.user && state.user.role === 'platform';
    let billing = {
      wechatQrUrl: '',
      alipayQrUrl: '',
      bankInfo: '',
      advisorWechat: 'guoshi_space',
      advisorPhone: '',
      standardPrice: 2980,
      flagshipPrice: 5980,
      plans: [],
      notice: '扫码付款时请务必在转账备注中填写上方订单编号，付款后点击「我已付款，提交核验」，平台核实到账后 5 分钟内为您一键转正。'
    };
    let myOrders = [];
    try {
      const [bRes, oRes] = await Promise.all([
        API.getBillingConfig().catch(() => null),
        API.listUpgradeOrders(tenant.tenantId).catch(() => null)
      ]);
      if (bRes && bRes.config) billing = { ...billing, ...bRes.config };
      if (oRes && Array.isArray(oRes.orders)) myOrders = oRes.orders.slice(0, 5);
    } catch (e) {}

    const inferUnit = d => {
      const n = Number(d) || 365;
      if (n === 30) return '月';
      if (n === 90) return '季';
      if (n === 180) return '半年';
      if (n === 365) return '年';
      if (n > 365 && n % 365 === 0) return `${n / 365}年`;
      return `${n}天`;
    };
    const plans = (Array.isArray(billing.plans) && billing.plans.length)
      ? billing.plans.map((p, idx) => ({
        id: p.id || `plan_${idx}`,
        name: p.name || `套餐 ${idx + 1}`,
        price: Number(p.price) || 980,
        originalPrice: Number(p.originalPrice) || 0,
        days: Math.max(1, Math.round(Number(p.days) || 365)),
        unitLabel: p.unitLabel || inferUnit(p.days),
        badge: p.badge || '',
        desc: p.desc || ''
      }))
      : [
        {
          id: 'plan_std_year',
          name: '标准独立品牌版',
          price: Number(billing.standardPrice) || 2980,
          days: 365,
          unitLabel: '年',
          badge: '推荐',
          desc: '独立品牌小程序门户 · 电子宣传单图文排版 · 专属太阳码 · 10+42 交付驾驶舱'
        },
        {
          id: 'plan_flg_year',
          name: '旗舰私董交付版',
          price: Number(billing.flagshipPrice) || 5980,
          days: 365,
          unitLabel: '年',
          badge: '',
          desc: '含标准版全部能力 · 多助教协同账号 · 私董圈子与高级获客雷达 · 1V1 上线陪跑'
        }
      ];
    let selectedPlan = plans[0];
    let payChannel = billing.wechatQrUrl ? '微信扫码' : (billing.alipayQrUrl ? '支付宝扫码' : (billing.bankInfo ? '对公转账' : '微信扫码'));
    const now = new Date();
    const pad2 = n => String(n).padStart(2, '0');
    const orderNo = `ORD${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}${String(Date.now()).slice(-5)}`;
    const calcNextExpire = addDaysCount => {
      const cur = new Date(String(tenant.expireTime || '').replace(/-/g, '/'));
      const base = (!Number.isNaN(cur.getTime()) && cur > now) ? cur : now;
      const target = new Date(base.getTime() + (Number(addDaysCount) || 365) * 86400000);
      return `${target.getFullYear()}-${pad2(target.getMonth() + 1)}-${pad2(target.getDate())}`;
    };

    const renderPayBox = () => {
      const total = Math.round(selectedPlan.price * 100) / 100;
      const nextExp = calcNextExpire(selectedPlan.days);
      const qrArea = document.getElementById('upgPayContent');
      const totalEl = document.getElementById('upgTotalAmount');
      const daysEl = document.getElementById('upgSelectedDays');
      if (totalEl) totalEl.textContent = `¥${total.toLocaleString()}`;
      if (daysEl) daysEl.textContent = `转正后到期：${nextExp}（+${selectedPlan.days}天）`;
      if (!qrArea) return;

      if (payChannel === '微信扫码') {
        qrArea.innerHTML = billing.wechatQrUrl
          ? `<div style="text-align:center;">
              <img src="${escapeHtml(billing.wechatQrUrl)}" style="width:176px;height:176px;object-fit:contain;border-radius:10px;background:#FFF;border:1px solid #E5D7C4;padding:6px;display:block;margin:0 auto 6px;" />
              <div style="font-size:12px;color:#2e7d32;font-weight:700;">请使用微信扫码支付 ¥${total.toLocaleString()}</div>
            </div>`
          : `<div style="text-align:center;padding:22px 12px;color:#8c8176;font-size:12px;">平台暂未上传微信收款码，请联系顾问微信 <strong>${escapeHtml(billing.advisorWechat)}</strong> 获取收款码${isPlatformAdmin ? '（或去总控台「收款码配置」上传）' : ''}</div>`;
      } else if (payChannel === '支付宝扫码') {
        qrArea.innerHTML = billing.alipayQrUrl
          ? `<div style="text-align:center;">
              <img src="${escapeHtml(billing.alipayQrUrl)}" style="width:176px;height:176px;object-fit:contain;border-radius:10px;background:#FFF;border:1px solid #E5D7C4;padding:6px;display:block;margin:0 auto 6px;" />
              <div style="font-size:12px;color:#1677ff;font-weight:700;">请使用支付宝扫码支付 ¥${total.toLocaleString()}</div>
            </div>`
          : `<div style="text-align:center;padding:22px 12px;color:#8c8176;font-size:12px;">平台暂未上传支付宝收款码，请切换微信扫码或联系顾问微信 <strong>${escapeHtml(billing.advisorWechat)}</strong></div>`;
      } else {
        qrArea.innerHTML = billing.bankInfo
          ? `<div style="font-size:12.5px;color:#221D19;line-height:1.7;white-space:pre-line;background:#FFF;border:1px solid #E5D7C4;border-radius:8px;padding:10px 12px;">${escapeHtml(billing.bankInfo)}</div>
             <div style="margin-top:8px;text-align:right;"><button type="button" class="btn btn-outline btn-sm" id="btnCopyBankInfo">复制对公账户</button></div>`
          : `<div style="text-align:center;padding:22px 12px;color:#8c8176;font-size:12px;">暂未配置对公账户信息，请联系平台顾问微信 <strong>${escapeHtml(billing.advisorWechat)}</strong> 获取对公账号与开票资料。</div>`;
        const cBtn = document.getElementById('btnCopyBankInfo');
        if (cBtn) cBtn.onclick = () => copyText(billing.bankInfo, '已复制对公转账账户');
      }
    };

    const statusBadge = st => {
      if (st === 'approved') return '<span class="badge badge-done">已到账转正</span>';
      if (st === 'rejected') return '<span class="badge badge-red">已驳回</span>';
      return '<span class="badge badge-gold">待平台核验</span>';
    };

    openModal(
      `立即订购 · 升级正式版（${tenant.studioName || tenant.tenantId}）`,
      `
        <div style="max-height:70vh;overflow-y:auto;padding-right:4px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;background:#FAF7F2;border:1px solid #EDE3D5;border-radius:10px;margin-bottom:12px;font-size:12px;color:#5c5249;">
            <div>
              <div>工作室：<strong>${escapeHtml(tenant.studioName || '')}</strong>（当前：${escapeHtml(tenant.plan || '体验试用版')} · 到期 ${escapeHtml(tenant.expireTime || '-')}）</div>
              <div style="margin-top:3px;">本次订单编号：<strong style="color:#8D6238;">${escapeHtml(orderNo)}</strong> <button type="button" class="mini-icon-btn" id="btnCopyOrderNo" style="margin-left:4px;font-size:11px;">复制单号</button></div>
            </div>
            <div style="text-align:right;flex-shrink:0;">
              <div id="upgSelectedDays" style="font-size:11px;color:#8D6238;font-weight:600;">${escapeHtml(selectedPlan.name)} · 延长 ${selectedPlan.days} 天</div>
              <div id="upgTotalAmount" style="font-size:20px;font-weight:800;color:#B83227;">¥${selectedPlan.price.toLocaleString()}</div>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(${plans.length === 1 ? 1 : 2},1fr);gap:10px;margin-bottom:12px;">
            ${plans.map((p, i) => `
              <div class="js-upg-plan" data-id="${escapeHtml(p.id)}" style="cursor:pointer;padding:10px 12px;border-radius:10px;border:2px solid ${i === 0 ? '#8D6238' : '#E6DCCE'};background:${i === 0 ? '#FBF7F0' : '#FFFFFF'};position:relative;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <div style="font-size:13px;font-weight:700;color:#221D19;">${escapeHtml(p.name)}</div>
                  ${p.badge ? `<span class="badge badge-gold" style="font-size:10px;padding:1px 6px;">${escapeHtml(p.badge)}</span>` : ''}
                </div>
                <div style="font-size:17px;font-weight:800;color:#8D6238;margin:4px 0 2px;">¥${p.price.toLocaleString()}<span style="font-size:11px;font-weight:400;color:#8c8176;"> / ${escapeHtml(p.unitLabel)}（${p.days}天）</span>${p.originalPrice > p.price ? `<span style="font-size:11px;font-weight:400;color:#b0a69b;text-decoration:line-through;margin-left:5px;">¥${p.originalPrice.toLocaleString()}</span>` : ''}</div>
                ${p.desc ? `<div style="font-size:11px;color:#7a6f64;line-height:1.45;margin-top:3px;">${escapeHtml(p.desc)}</div>` : ''}
              </div>
            `).join('')}
          </div>

          <div style="border:1px solid #EDE3D5;border-radius:10px;padding:12px;background:#FBF9F5;margin-bottom:12px;">
            <div style="display:flex;gap:6px;margin-bottom:10px;">
              ${['微信扫码', '支付宝扫码', '对公转账'].map(ch => `
                <button type="button" class="btn ${ch === payChannel ? 'btn-primary' : 'btn-outline'} btn-sm js-upg-ch" data-ch="${ch}" style="flex:1;">${ch}</button>
              `).join('')}
            </div>
            <div id="upgPayContent"></div>
            <div style="font-size:11.5px;color:#7a6f64;line-height:1.55;margin-top:8px;padding-top:8px;border-top:1px dashed #DFD3C2;">
              ${escapeHtml(billing.notice || '')}
              ${billing.advisorWechat ? `<div style="margin-top:3px;">平台顾问微信：<strong>${escapeHtml(billing.advisorWechat)}</strong>${billing.advisorPhone ? ` · 电话：<strong>${escapeHtml(billing.advisorPhone)}</strong>` : ''}</div>` : ''}
            </div>
          </div>

          <div class="form-group" style="margin-bottom:8px;">
            <label class="form-label">付款备注 / 转账流水后四位（选填，便于平台秒核到账）</label>
            <input id="upgPayerNote" class="form-control" placeholder="例如：已微信扫码付款，微信昵称张老师 / 转账单号尾号 8821" />
          </div>

          ${myOrders.length ? `
            <div style="margin-top:8px;padding-top:8px;border-top:1px solid #EFE7DB;">
              <div style="font-size:11.5px;font-weight:700;color:#5c5249;margin-bottom:5px;">本工作室订购记录（最近 ${myOrders.length} 条）</div>
              <div style="max-height:110px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;">
                ${myOrders.map(o => `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:11.5px;padding:6px 8px;background:#FAF7F2;border-radius:6px;">
                    <div>
                      <strong>${escapeHtml(o.orderNo)}</strong> · ${escapeHtml(o.plan)}（${o.days || (o.years || 1) * 365}天 · ¥${Number(o.amount || 0).toLocaleString()}）
                      <div style="font-size:10.5px;color:#8c8176;">${escapeHtml(o.createdAt || '')}${o.newExpireTime ? ` · 已延期至 ${escapeHtml(o.newExpireTime)}` : ''}${o.reviewRemark ? ` · ${escapeHtml(o.reviewRemark)}` : ''}</div>
                    </div>
                    ${statusBadge(o.status)}
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `,
      (isPlatformAdmin
        ? '<button class="btn btn-outline" id="mCancel">关闭</button><button class="btn btn-outline" id="mPlatformDirectUpgrade">平台代办：直接转正</button><button class="btn btn-primary" id="mSubmitUpgradeOrder">✅ 我已付款，提交核验</button>'
        : '<button class="btn btn-outline" id="mCancel">稍后再说</button><button class="btn btn-primary" id="mSubmitUpgradeOrder">✅ 我已付款，提交核验</button>')
    );

    renderPayBox();

    document.getElementById('btnCopyOrderNo').addEventListener('click', () => {
      copyText(orderNo, `已复制订单号 ${orderNo}`);
    });

    document.querySelectorAll('.js-upg-plan').forEach(card => {
      card.addEventListener('click', () => {
        selectedPlan = plans.find(p => p.id === card.dataset.id) || plans[0];
        document.querySelectorAll('.js-upg-plan').forEach(c => {
          const active = c.dataset.id === selectedPlan.id;
          c.style.borderColor = active ? '#8D6238' : '#E6DCCE';
          c.style.background = active ? '#FBF7F0' : '#FFFFFF';
        });
        renderPayBox();
      });
    });

    document.querySelectorAll('.js-upg-ch').forEach(btn => {
      btn.addEventListener('click', () => {
        payChannel = btn.dataset.ch;
        document.querySelectorAll('.js-upg-ch').forEach(b => {
          const active = b.dataset.ch === payChannel;
          b.classList.toggle('btn-primary', active);
          b.classList.toggle('btn-outline', !active);
        });
        renderPayBox();
      });
    });

    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSubmitUpgradeOrder').addEventListener('click', async () => {
      const btn = document.getElementById('mSubmitUpgradeOrder');
      btn.disabled = true;
      btn.textContent = '提交中...';
      try {
        const res = await API.submitUpgradeOrder({
          tenantId: tenant.tenantId,
          orderNo,
          planId: selectedPlan.id,
          plan: selectedPlan.name,
          days: selectedPlan.days,
          unitLabel: selectedPlan.unitLabel,
          amount: selectedPlan.price,
          payChannel,
          payerNote: (document.getElementById('upgPayerNote').value || '').trim()
        });
        closeModal();
        showToast(`已提交付款核验（单号 ${(res && res.order && res.order.orderNo) || orderNo}），平台核实到账后将为您一键转正`);
      } catch (err) {
        btn.disabled = false;
        btn.textContent = '✅ 我已付款，提交核验';
        showToast(err.message || '提交失败');
      }
    });

    const directBtn = document.getElementById('mPlatformDirectUpgrade');
    if (directBtn) {
      directBtn.addEventListener('click', () => {
        openRenewTenantModal(tenant, {
          forceFormal: true,
          plan: selectedPlan.name
        });
      });
    }
  }

  function openPromoPosterModal(opts = {}) {
    const tenant = state.studioData.tenant || {};
    const tid = getActiveTenantId();
    const brandTitle = opts.brandTitle || tenant.studioName || '果石空间';
    const subtitleText = opts.subtitleText || `邀请您体验【${opts.productTitle || '精选内容'}】`;
    const url = opts.url || '';
    const mpPath = opts.mpPath || '';
    const wxacodePage = opts.wxacodePage || 'pages/lead/lead';
    const wxacodeScene = opts.wxacodeScene || '';
    const footerText = opts.footerText || '';
    openModal(
      opts.modalTitle || `推广海报 · ${opts.productTitle || brandTitle}`,
      `
        <div style="text-align:center;">
          <canvas id="promoPosterCanvas" style="width:300px;max-width:100%;height:auto;border-radius:10px;box-shadow:0 6px 24px rgba(24,20,17,0.12);"></canvas>
          <div id="promoPosterErr" style="display:none;color:#a93b33;font-size:13px;margin-top:10px;"></div>
        </div>
        <div class="form-group" style="margin-top:14px;">
          <label class="form-label">推广短链（可直接投放到视频号 / 小红书 / 抖音 / 私域社群）</label>
          <input class="form-control" readonly value="${escapeHtml(url)}" />
        </div>
        ${mpPath ? `
          <div class="form-group" style="margin-top:10px;">
            <label class="form-label">微信小程序直达路径（可配入公众号菜单 / 小程序太阳码扫码直达）</label>
            <div style="display:flex;gap:8px;align-items:center;">
              <input class="form-control" readonly value="${escapeHtml(mpPath)}" style="flex:1;" />
              <button type="button" class="btn btn-outline btn-sm" id="btnPromoCopyMpPath" style="white-space:nowrap;">复制路径</button>
            </div>
          </div>
        ` : ''}
        <div id="promoWxacodeBox" style="display:none;margin-top:10px;padding:10px;background:#faf7f1;border:1px solid #e7dfd2;border-radius:10px;text-align:center;">
          <img id="promoWxacodeImg" style="width:168px;height:168px;border-radius:8px;background:#fff;border:1px solid #eee;" alt="小程序太阳码" />
          <div style="font-size:11.5px;color:#7a6f64;margin-top:6px;">微信扫码直接打开该推广承接页（场景参数：${escapeHtml(wxacodeScene || tid)}）</div>
        </div>
      `,
      `<button class="btn btn-outline" id="mCancel">关闭</button>
       ${wxacodeScene ? '<button class="btn btn-outline" id="btnPromoWxacode">☀️ 生成小程序太阳码</button>' : ''}
       <button class="btn btn-outline" id="btnPromoCopy">📋 复制链接</button>
       <button class="btn btn-primary" id="btnPromoDownload">💾 下载推广海报</button>`
    );
    const canvas = document.getElementById('promoPosterCanvas');
    try {
      window.SimpleQRCode.renderInvitePoster(canvas, {
        brandTitle,
        productTitle: opts.productTitle || '精选课程',
        subtitleText,
        inviteUrl: url,
        footerText
      });
    } catch (err) {
      canvas.style.display = 'none';
      const errEl = document.getElementById('promoPosterErr');
      errEl.style.display = 'block';
      errEl.textContent = (err && err.message) || '海报生成失败';
    }
    document.getElementById('mCancel').addEventListener('click', closeModal);
    const mpCopyBtn = document.getElementById('btnPromoCopyMpPath');
    if (mpCopyBtn) mpCopyBtn.addEventListener('click', () => copyText(mpPath, '已复制小程序直达路径'));
    const wxaBtn = document.getElementById('btnPromoWxacode');
    if (wxaBtn) {
      wxaBtn.addEventListener('click', async () => {
        wxaBtn.disabled = true;
        wxaBtn.textContent = '生成中...';
        try {
          const res = await API.generateWxacode(tid, {
            page: wxacodePage,
            scene: wxacodeScene,
            envVersion: 'trial',
            width: 430
          });
          if (res && res.ok && res.base64) {
            const box = document.getElementById('promoWxacodeBox');
            const img = document.getElementById('promoWxacodeImg');
            if (img) img.src = res.base64;
            if (box) box.style.display = 'block';
            showToast(res.isMock ? '当前为演示模式，切回云开发模式可生成微信真机太阳码' : '已生成推广太阳码');
          } else {
            showToast((res && res.msg) || '生成太阳码失败');
          }
        } catch (err) {
          showToast((err && err.message) || '生成太阳码失败');
        } finally {
          wxaBtn.disabled = false;
          wxaBtn.textContent = '☀️ 生成小程序太阳码';
        }
      });
    }
    document.getElementById('btnPromoCopy').addEventListener('click', () => copyText(url, '已复制推广链接'));
    document.getElementById('btnPromoDownload').addEventListener('click', () => {
      if (canvas.style.display === 'none') { showToast('海报尚未生成成功'); return; }
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `推广海报-${(opts.productTitle || 'promo').replace(/[^\w\-\u4e00-\u9fa5]/g, '')}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
  }

  function openNewStudentModal() {
    const products = state.studioData.products || [];
    const tenant = state.studioData.tenant || {};
    const defaultOwner = tenant.mentorName || '主理人';
    openModal(
      '本工作室 · 新建陪跑学员档案',
      `
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">学员姓名 *</label><input id="nsName" class="form-control" placeholder="如：王总" /></div>
          <div class="form-group"><label class="form-label">绑定手机号 *</label><input id="nsPhone" class="form-control" placeholder="11位手机号" /></div>
          <div class="form-group"><label class="form-label">所在行业 *</label><input id="nsInd" class="form-control" placeholder="如：轻医美 / 财税" /></div>
          <div class="form-group"><label class="form-label">初始密码（留空默认后6位）</label><input id="nsPass" class="form-control" /></div>
          <div class="form-group"><label class="form-label">关联服务产品</label>
            <select id="nsProduct" class="form-control">
              <option value="">默认 · IP实战陪跑营</option>
              ${products.map(p => `<option value="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name)}" data-price="${Number(p.price) || 0}">${escapeHtml(p.name)} (¥${Number(p.price) || 0})</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label class="form-label">负责人 / 星级</label>
            <div style="display:flex;gap:8px;">
              <input id="nsOwner" class="form-control" value="${escapeHtml(defaultOwner)}" style="flex:1;" />
              <select id="nsStar" class="form-control" style="width:95px;">
                <option value="5" selected>5 星</option>
                <option value="4">4 星</option>
                <option value="3">3 星</option>
                <option value="2">2 星</option>
                <option value="1">1 星</option>
              </select>
            </div>
          </div>
        </div>
        <div class="form-group"><label class="form-label">核心痛点备注</label><textarea id="nsProb" class="form-control"></textarea></div>
      `,
      '<button class="btn btn-outline" id="mCancel">取消</button><button class="btn btn-primary" id="mCreateProj">确认建档</button>'
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    const createProjBtn = document.getElementById('mCreateProj');
    createProjBtn.addEventListener('click', async () => {
      if (createProjBtn.disabled) return;
      createProjBtn.disabled = true;
      createProjBtn.textContent = '建档中...';
      try {
        const prodSel = document.getElementById('nsProduct');
        const opt = prodSel.options[prodSel.selectedIndex];
        const prodId = prodSel.value;
        const prodName = prodId && opt ? opt.dataset.name : 'IP实战陪跑营 · 年度全案';
        const prodPrice = prodId && opt ? Number(opt.dataset.price) : 128000;
        const res = await API.createProject(getActiveTenantId(), {
          name: document.getElementById('nsName').value,
          phone: document.getElementById('nsPhone').value,
          industry: document.getElementById('nsInd').value,
          clientPassword: document.getElementById('nsPass').value,
          problem: document.getElementById('nsProb').value,
          productId: prodId,
          productName: prodName,
          type: prodName,
          totalPrice: prodPrice || 128000,
          ownerName: document.getElementById('nsOwner').value.trim() || defaultOwner,
          starLevel: Number(document.getElementById('nsStar').value) || 5
        });
        closeModal();
        state.selectedProjectId = res.project.id;
        state.view = 'cockpit';
        await refreshCurrentPortal(true);
        showToast(`建档成功！密码：${res.assignedPassword}`);
      } catch (err) {
        showToast(err.message || '建档失败');
        createProjBtn.disabled = false;
        createProjBtn.textContent = '确认建档';
      }
    });
  }

  function openRatingReviewModal(proj, taskId) {
    const studio = state.studioData.tenant || {};
    const task = WF.getAllCockpitTasks().find(t => t.id === taskId);
    const rec = (proj.cockpitProgress && proj.cockpitProgress[taskId]) || {};
    const rating = { professional: 5, attitude: 5, response: 5, result: 5, ...(rec.rating || {}) };
    const defaultReview = rec.reviewText || WF.renderScript(WF.REVIEW_TEMPLATE, proj, studio);

    openModal(
      `4维打星与标准化复盘 · ${(task && task.title) || ''}`,
      `
        <div style="margin-bottom:14px;">
          ${WF.RATING_DIMENSIONS.map(d => `
            <div class="star-row">
              <span style="width:90px;font-weight:600;font-size:13px;">${d.label}</span>
              <div>${[1, 2, 3, 4, 5].map(n => `<button type="button" class="star-btn ${rating[d.key] >= n ? 'on' : ''}" data-dim="${d.key}" data-val="${n}">★</button>`).join('')}</div>
              <span class="js-dscore" data-dim="${d.key}" style="font-size:13px;color:#8d6238;font-weight:700;">${rating[d.key]} 星</span>
            </div>
          `).join('')}
        </div>
        <div class="form-group"><label class="form-label">💡 复盘内容</label><textarea id="revTxt" class="form-control" style="min-height:160px;">${escapeHtml(defaultReview)}</textarea></div>
        <div class="form-group"><label class="form-label">复盘截图/文件说明</label><input id="revAtt" class="form-control" value="${escapeHtml(rec.attachment || '')}" /></div>
      `,
      '<button class="btn btn-outline" id="mCancel">取消</button><button class="btn btn-primary" id="mSaveRev">保存并标为完成</button>'
    );

    const modal = document.getElementById('modalContainer');
    modal.querySelectorAll('.star-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const dim = btn.dataset.dim; const val = Number(btn.dataset.val);
        rating[dim] = val;
        modal.querySelectorAll(`.star-btn[data-dim="${dim}"]`).forEach(sb => sb.classList.toggle('on', Number(sb.dataset.val) <= val));
        modal.querySelector(`.js-dscore[data-dim="${dim}"]`).textContent = `${val} 星`;
      });
    });
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSaveRev').addEventListener('click', async () => {
      const next = { ...(proj.cockpitProgress || {}) };
      next[taskId] = { ...(next[taskId] || {}), status: 'done', rating, reviewText: document.getElementById('revTxt').value.trim(), attachment: document.getElementById('revAtt').value.trim(), updatedAt: new Date().toISOString().slice(0, 10) };
      const res = await API.updateProject(getActiveTenantId(), proj.id, { cockpitProgress: next });
      if (res.ok) { closeModal(); replaceProjectInState(res.project); renderCockpitView(document.getElementById('mainAppContent')); showToast('评价与复盘已保存'); }
    });
  }

  function openSessionModal(proj, existing) {
    const isEdit = !!existing;
    openModal(
      isEdit ? `编辑第 ${existing.sessionNo} 次咨询纪要` : '新增 1V1 咨询纪要',
      `
        <div class="form-group"><label class="form-label">咨询主题 *</label><input id="sTitle" class="form-control" value="${escapeHtml(isEdit ? existing.title : '')}" /></div>
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">咨询日期</label><input id="sDate" class="form-control" value="${escapeHtml(isEdit ? existing.date : new Date().toISOString().slice(0, 10))}" /></div>
          <div class="form-group"><label class="form-label">形式/地点</label><input id="sMode" class="form-control" value="${escapeHtml(isEdit ? existing.mode : '腾讯会议 1V1')}" /></div>
        </div>
        <div class="form-group"><label class="form-label">核心痛点诊断 *</label><textarea id="sDiag" class="form-control">${escapeHtml(isEdit ? existing.diagnosis : '')}</textarea></div>
        <div class="form-group"><label class="form-label">破局重构解法 *</label><textarea id="sSol" class="form-control">${escapeHtml(isEdit ? existing.solution : '')}</textarea></div>
        <div class="form-group"><label class="form-label">课后行动清单（每行一条）</label><textarea id="sAct" class="form-control">${escapeHtml(isEdit ? (existing.actionItems || []).map(a => a.text).join('\n') : '')}</textarea></div>
        <div class="form-group"><label class="form-label">顾问批注</label><input id="sNote" class="form-control" value="${escapeHtml(isEdit ? existing.consultantNote : '')}" /></div>
      `,
      `<button class="btn btn-outline" id="mCancel">取消</button><button class="btn btn-primary" id="mSaveSes">${isEdit ? '保存修改' : '发布纪要'}</button>`
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSaveSes').addEventListener('click', async () => {
      try {
        const payload = {
          title: document.getElementById('sTitle').value,
          date: document.getElementById('sDate').value,
          mode: document.getElementById('sMode').value,
          diagnosis: document.getElementById('sDiag').value,
          solution: document.getElementById('sSol').value,
          actionsText: document.getElementById('sAct').value,
          consultantNote: document.getElementById('sNote').value
        };
        const res = isEdit
          ? await API.updateSession(getActiveTenantId(), proj.id, existing.sessionId, payload)
          : await API.addSession(getActiveTenantId(), proj.id, payload);
        closeModal();
        replaceProjectInState(res.project);
        renderCockpitView(document.getElementById('mainAppContent'));
        showToast(isEdit ? '已修改并同步' : '已发布并同步');
      } catch (err) { showToast(err.message); }
    });
  }

  function openReplySessionModal(proj, ses) {
    openModal(
      `回复第 ${ses.sessionNo} 次咨询评价`,
      `<div class="pipe-box" style="margin-bottom:12px;">${escapeHtml(ses.clientFeedback)}</div><div class="form-group"><label class="form-label">导师回复 *</label><textarea id="rpTxt" class="form-control"></textarea></div>`,
      '<button class="btn btn-outline" id="mCancel">取消</button><button class="btn btn-primary" id="mSendRp">发送回复</button>'
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSendRp').addEventListener('click', async () => {
      try {
        const res = await API.replySession(getActiveTenantId(), proj.id, ses.sessionId, document.getElementById('rpTxt').value);
        closeModal();
        replaceProjectInState(res.project);
        renderCockpitView(document.getElementById('mainAppContent'));
        showToast('回复已发送');
      } catch (err) { showToast(err.message); }
    });
  }

  function openDeliverableModal(proj) {
    let uploadedMeta = { fileName: '', fileId: '', fileSize: 0, fileUrl: '' };
    openModal(
      '发布交付文档（支持上传本地文件至云存储）',
      `
        <div class="form-group"><label class="form-label">文档标题 *</label><input id="dlT" class="form-control" placeholder="例如：《高客单销售话术与黑卡产品全案》" /></div>
        <div class="form-group" style="background:#faf7f1;border:1px dashed #c69c63;padding:12px;border-radius:8px;">
          <label class="form-label">上传本地附件（文档/图片 ≤50MB，音视频 MP4/MP3/M4A ≤200MB，云存储直传）</label>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <input type="file" id="dlFileInput" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.png,.jpg,.jpeg,.webp,.mp4,.mov,.mp3,.m4a,.wav" style="font-size:12px;flex:1;" />
            <span id="dlUploadStatus" style="font-size:12px;color:#8d6238;font-weight:600;"></span>
          </div>
        </div>
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">所属阶段</label><select id="dlS" class="form-control">${WF.DELIVERY_STEPS.map(s => `<option value="${s.code} ${s.title}">${s.code} ${s.title}</option>`).join('')}</select></div>
          <div class="form-group"><label class="form-label">文档类型</label><input id="dlType" class="form-control" value="PDF / 全案交付" /></div>
          <div class="form-group"><label class="form-label">附件文件名（上传后自动填入）</label><input id="dlFile" class="form-control" /></div>
          <div class="form-group"><label class="form-label">下载/外链地址（可选）</label><input id="dlUrl" class="form-control" placeholder="上传后自动生成，或填写外部链接" /></div>
        </div>
        <div class="form-group"><label class="form-label">交付摘要</label><textarea id="dlSum" class="form-control"></textarea></div>
      `,
      '<button class="btn btn-outline" id="mCancel">取消</button><button class="btn btn-primary" id="mSaveDl">确认发布</button>'
    );

    const fileInput = document.getElementById('dlFileInput');
    const statusEl = document.getElementById('dlUploadStatus');
    const saveBtn = document.getElementById('mSaveDl');
    fileInput.addEventListener('change', async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      const maxBytes = typeof API.getMaxUploadBytes === 'function' ? API.getMaxUploadBytes(f.name) : (50 * 1024 * 1024);
      if (f.size > maxBytes) {
        const mb = Math.round(maxBytes / (1024 * 1024));
        showToast(`单文件不能超过 ${mb}MB`);
        fileInput.value = '';
        return;
      }
      saveBtn.disabled = true;
      statusEl.textContent = '申请直传中...';
      try {
        const upRes = await API.uploadDeliverableFile(getActiveTenantId(), proj.id, f, (p) => {
          const pct = typeof p === 'number' ? p : Number((p && (p.pct != null ? p.pct : p.percent)) || 0);
          statusEl.textContent = pct >= 100 ? '保存链接中...' : `直传中 ${pct}%`;
        });
        uploadedMeta = {
          fileName: upRes.fileName || f.name,
          fileId: upRes.fileId || '',
          fileSize: Number(upRes.fileSize) || f.size || 0,
          fileUrl: upRes.fileUrl || ''
        };
        document.getElementById('dlFile').value = uploadedMeta.fileName;
        if (uploadedMeta.fileUrl) document.getElementById('dlUrl').value = uploadedMeta.fileUrl;
        if (!document.getElementById('dlT').value.trim()) {
          document.getElementById('dlT').value = uploadedMeta.fileName.replace(/\.[^.]+$/, '');
        }
        const ext = (uploadedMeta.fileName.split('.').pop() || '').toUpperCase();
        if (ext) document.getElementById('dlType').value = `${ext} / 全案交付文档`;
        statusEl.textContent = upRes.fileId ? '✅ 已上传微信云存储' : '✅ 已上传演示目录';
        showToast('文件上传成功');
      } catch (err) {
        statusEl.textContent = '❌ 上传失败';
        showToast((err && err.message) || '文件上传失败');
      } finally {
        saveBtn.disabled = false;
      }
    });

    document.getElementById('mCancel').addEventListener('click', closeModal);
    saveBtn.addEventListener('click', async () => {
      try {
        const title = document.getElementById('dlT').value.trim();
        if (!title) {
          showToast('请填写文档标题');
          return;
        }
        const res = await API.addDeliverable(getActiveTenantId(), proj.id, {
          title,
          stage: document.getElementById('dlS').value,
          fileType: document.getElementById('dlType').value,
          fileName: document.getElementById('dlFile').value.trim() || uploadedMeta.fileName,
          fileId: uploadedMeta.fileId,
          fileSize: uploadedMeta.fileSize,
          fileUrl: document.getElementById('dlUrl').value.trim() || uploadedMeta.fileUrl,
          summary: document.getElementById('dlSum').value
        });
        closeModal(); replaceProjectInState(res.project); renderCockpitView(document.getElementById('mainAppContent')); showToast('交付文档已发布');
      } catch (err) { showToast(err.message); }
    });
  }

  function openMetricsModal(proj) {
    const m = proj.metrics || {};
    openModal(
      '编辑商业增长战果指标',
      `
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">服务前客单价</label><input id="mTB" class="form-control" value="${escapeHtml(m.ticketBefore || '')}" /></div>
          <div class="form-group"><label class="form-label">服务后客单价</label><input id="mTA" class="form-control" value="${escapeHtml(m.ticketAfter || '')}" /></div>
          <div class="form-group"><label class="form-label">服务前毛利率</label><input id="mMB" class="form-control" value="${escapeHtml(m.marginBefore || '')}" /></div>
          <div class="form-group"><label class="form-label">服务后毛利率</label><input id="mMA" class="form-control" value="${escapeHtml(m.marginAfter || '')}" /></div>
          <div class="form-group"><label class="form-label">服务前营收</label><input id="mRB" class="form-control" value="${escapeHtml(m.revenueBefore || '')}" /></div>
          <div class="form-group"><label class="form-label">服务后营收</label><input id="mRA" class="form-control" value="${escapeHtml(m.revenueAfter || '')}" /></div>
          <div class="form-group"><label class="form-label">服务前转化率</label><input id="mCB" class="form-control" value="${escapeHtml(m.conversionBefore || '')}" /></div>
          <div class="form-group"><label class="form-label">服务后转化率</label><input id="mCA" class="form-control" value="${escapeHtml(m.conversionAfter || '')}" /></div>
        </div>
        <div class="form-group"><label class="form-label">战果总结</label><textarea id="mSum" class="form-control">${escapeHtml(m.highlightSummary || '')}</textarea></div>
      `,
      '<button class="btn btn-outline" id="mCancel">取消</button><button class="btn btn-primary" id="mSaveMet">保存战果</button>'
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSaveMet').addEventListener('click', async () => {
      const res = await API.updateProject(getActiveTenantId(), proj.id, {
        metrics: {
          ticketBefore: document.getElementById('mTB').value.trim(), ticketAfter: document.getElementById('mTA').value.trim(),
          marginBefore: document.getElementById('mMB').value.trim(), marginAfter: document.getElementById('mMA').value.trim(),
          revenueBefore: document.getElementById('mRB').value.trim(), revenueAfter: document.getElementById('mRA').value.trim(),
          conversionBefore: document.getElementById('mCB').value.trim(), conversionAfter: document.getElementById('mCA').value.trim(),
          highlightSummary: document.getElementById('mSum').value.trim()
        }
      });
      if (res.ok) { closeModal(); replaceProjectInState(res.project); renderCockpitView(document.getElementById('mainAppContent')); showToast('战果指标已更新'); }
    });
  }

  function openAddStaffModal() {
    openModal(
      '新增本工作室助教子账号',
      `
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">登录账号 *</label><input id="stUser" class="form-control" placeholder="字母数字下划线" /></div>
          <div class="form-group"><label class="form-label">助教姓名 *</label><input id="stName" class="form-control" placeholder="如：张助教" /></div>
          <div class="form-group"><label class="form-label">岗位头衔</label><input id="stTitle" class="form-control" value="资深交付助教" /></div>
          <div class="form-group"><label class="form-label">登录密码 *</label><input id="stPass" class="form-control" value="6666" /></div>
        </div>
      `,
      '<button class="btn btn-outline" id="mCancel">取消</button><button class="btn btn-primary" id="mAddSt">确认创建</button>'
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mAddSt').addEventListener('click', async () => {
      try {
        await API.manageStudioStaff(getActiveTenantId(), 'addStaff', {
          username: document.getElementById('stUser').value,
          name: document.getElementById('stName').value,
          title: document.getElementById('stTitle').value,
          password: document.getElementById('stPass').value
        });
        closeModal(); await refreshCurrentPortal(true); showToast('助教账号创建成功');
      } catch (err) { showToast(err.message); }
    });
  }

  function openResetClientPassModal(phone, name) {
    openModal(
      `重置学员密码 · ${name}`,
      `<div class="form-group"><label class="form-label">登录手机号</label><input class="form-control" value="${escapeHtml(phone)}" disabled /></div><div class="form-group"><label class="form-label">新密码（留空随机生成6位）</label><input id="rcNew" class="form-control" /></div>`,
      '<button class="btn btn-outline" id="mCancel">取消</button><button class="btn btn-primary" id="mReset">确认重置</button>'
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mReset').addEventListener('click', async () => {
      try {
        const res = await API.manageStudioStaff(getActiveTenantId(), 'resetClientPassword', { phone, newPassword: document.getElementById('rcNew').value });
        closeModal(); await refreshCurrentPortal(true); showToast(`密码已重置为：${res.password}`);
      } catch (err) { showToast(err.message); }
    });
  }

  function printStudentReport(proj, stats) {
    const studio = state.studioData.tenant || {};
    const m = proj.metrics || {};
    document.getElementById('printReportArea').innerHTML = `
      <div style="border-bottom:2px solid #8d6238;padding-bottom:12px;margin-bottom:16px;">
        <h1 style="font-size:22px;">${escapeHtml(studio.studioName || '果石空间')} · 学员阶段交付汇报</h1>
        <p style="font-size:13px;color:#666;">学员：${escapeHtml(proj.name)} ｜ 行业：${escapeHtml(proj.industry)} ｜ 日期：${new Date().toISOString().slice(0, 10)}</p>
      </div>
      <p style="font-size:13px;margin-bottom:12px;">当前闭环阶段：<strong>${escapeHtml(proj.stepName)}</strong> ｜ 运营线：${stats.pipeDone}/${stats.pipeTotal} ｜ 12板块驾驶舱：${stats.taskDone}/${stats.taskTotal} (${stats.taskPercent}%)</p>
      <p style="font-size:13px;margin-bottom:12px;">客单价对比：${escapeHtml(m.ticketBefore || '-')} → ${escapeHtml(m.ticketAfter || '-')} ｜ 营收对比：${escapeHtml(m.revenueBefore || '-')} → ${escapeHtml(m.revenueAfter || '-')}</p>
      <h2 style="font-size:15px;margin-bottom:8px;">1V1 咨询过程纪要</h2>
      ${(proj.sessions || []).map(s => `<div style="border:1px solid #ddd;padding:10px;border-radius:6px;margin-bottom:8px;font-size:12px;"><strong>第 ${s.sessionNo} 次：${escapeHtml(s.title)}</strong><br/>诊断：${escapeHtml(s.diagnosis)}<br/>解法：${escapeHtml(s.solution)}</div>`).join('')}
    `;
    window.print();
  }

  function bindEvents() {
    document.querySelectorAll('#studioLoginMethodTabs .lr-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        switchStudioLoginMethod(tab.dataset.method || 'qr');
      });
    });
    const btnQrRefresh = document.getElementById('btnQrRefresh');
    if (btnQrRefresh) btnQrRefresh.addEventListener('click', () => startQrLoginSession());
    const btnQrManualRefresh = document.getElementById('btnQrManualRefresh');
    if (btnQrManualRefresh) btnQrManualRefresh.addEventListener('click', () => startQrLoginSession());
    const qrEnvSelect = document.getElementById('loginQrEnvSelect');
    if (qrEnvSelect) {
      const savedEnv = localStorage.getItem('zy_saas_qr_env_v1');
      if (savedEnv === 'release' || savedEnv === 'trial') qrEnvSelect.value = savedEnv;
      qrEnvSelect.addEventListener('change', () => {
        localStorage.setItem('zy_saas_qr_env_v1', qrEnvSelect.value);
        startQrLoginSession();
      });
    }

    document.querySelectorAll('#loginRoleTabs .lr-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        state.loginType = tab.dataset.type;
        document.querySelectorAll('#loginRoleTabs .lr-tab').forEach(t => t.classList.toggle('active', t.dataset.type === state.loginType));
        if (state.loginType === 'platform') {
          document.getElementById('loginUserLabel').textContent = '平台管理员账号';
          document.getElementById('loginUsername').value = 'platform';
          document.getElementById('loginPassword').placeholder = '请输入平台超级口令';
        } else {
          document.getElementById('loginUserLabel').textContent = '工作室手机号或助教账号';
          if (document.getElementById('loginUsername').value === 'platform') document.getElementById('loginUsername').value = '';
          document.getElementById('loginPassword').placeholder = '请输入登录密码';
        }
      });
    });

    const btnFillYanjie = document.getElementById('btnFillYanjie');
    if (btnFillYanjie) {
      btnFillYanjie.addEventListener('click', () => {
        document.getElementById('loginUsername').value = '13800000001';
        document.getElementById('loginPassword').value = '8888';
      });
    }
    const btnFillFinance = document.getElementById('btnFillFinance');
    if (btnFillFinance) {
      btnFillFinance.addEventListener('click', () => {
        document.getElementById('loginUsername').value = '13800000002';
        document.getElementById('loginPassword').value = '8888';
      });
    }
    const btnFillPlatform = document.getElementById('btnFillPlatform');
    if (btnFillPlatform) {
      btnFillPlatform.addEventListener('click', () => {
        document.getElementById('loginUsername').value = 'platform';
        document.getElementById('loginPassword').value = '9999';
      });
    }

    const btnLoginSaveCloud = document.getElementById('btnLoginSaveCloud');
    if (btnLoginSaveCloud) {
      btnLoginSaveCloud.addEventListener('click', async () => {
        const url = document.getElementById('loginCloudUrl').value.trim();
        if (!url) { API.setCloudUrl(''); syncModeBadges(); showToast('已清除自定义地址'); return; }
        const check = await API.testCloudHealth(url);
        if (check.ok) { API.setForceDemo(false); API.setCloudUrl(url); syncModeBadges(); showToast(check.msg); }
        else showToast(check.msg);
      });
    }

    const btnToggleDemoMode = document.getElementById('btnToggleDemoMode');
    if (btnToggleDemoMode) {
      btnToggleDemoMode.addEventListener('click', () => {
        API.setForceDemo(!API.isForceDemo());
        API.logout();
        enterLoginScreen();
        showToast(API.isForceDemo() ? '已切到本地多租户演示模式' : '已切回微信云开发实时互通');
      });
    }

    const triggerLoginSubmit = async () => {
      const btn = document.getElementById('btnLoginSubmit');
      if (btn && btn.disabled) return;
      const origText = btn ? btn.textContent : '';
      if (btn) {
        btn.disabled = true;
        btn.textContent = '登录中...';
      }
      try {
        const u = document.getElementById('loginUsername').value;
        const p = document.getElementById('loginPassword').value;
        // 严格锁定当前入口允许的角色类型（导师端仅 studio，总控端仅 platform）
        const res = await API.login(PORTAL_SCOPE, u, p);
        if (!res.ok) { showToast(res.msg); return; }
        state.inspectTenantId = '';
        await enterMainApp();
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = origText || (PORTAL_SCOPE === 'platform' ? '登录平台总控台' : '登录工作室');
        }
      }
    };

    document.getElementById('btnLoginSubmit').addEventListener('click', triggerLoginSubmit);
    ['loginUsername', 'loginPassword'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') triggerLoginSubmit();
        });
      }
    });

    document.getElementById('btnExitInspect').addEventListener('click', () => {
      state.inspectTenantId = '';
      state.view = 'platform_overview';
      refreshCurrentPortal(true);
    });
    document.getElementById('btnRefreshData').addEventListener('click', async () => {
      const btn = document.getElementById('btnRefreshData');
      if (btn) btn.classList.add('spinning');
      try {
        await refreshCurrentPortal(false);
      } finally {
        if (btn) setTimeout(() => btn.classList.remove('spinning'), 320);
      }
    });

    // 顶栏用户下拉菜单：个人中心 / 服务续费 / 帮助中心 / 网络测速 / 清除缓存 / 退出登录
    const userMenuWrap = document.getElementById('topbarUserMenuWrap');
    const userChipBtn = document.getElementById('topbarUserChip');
    const userDropdown = document.getElementById('topbarUserDropdown');
    const closeUserMenu = () => {
      if (userDropdown) userDropdown.classList.add('hidden');
      if (userMenuWrap) userMenuWrap.classList.remove('open');
      if (userChipBtn) userChipBtn.setAttribute('aria-expanded', 'false');
    };
    if (userChipBtn && userDropdown) {
      userChipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = !userDropdown.classList.contains('hidden');
        if (isOpen) {
          closeUserMenu();
        } else {
          userDropdown.classList.remove('hidden');
          if (userMenuWrap) userMenuWrap.classList.add('open');
          userChipBtn.setAttribute('aria-expanded', 'true');
        }
      });
      userDropdown.addEventListener('click', (e) => {
        const item = e.target.closest('.ud-item[data-action]');
        if (!item) return;
        const action = item.dataset.action;
        closeUserMenu();
        if (action === 'profile') openPersonalCenterModal();
        else if (action === 'billing') {
          if (isPlatformConsoleActive()) {
            openBillingConfigModal();
          } else {
            state.studioModule = 'config';
            state.view = 'billing';
            renderShell();
          }
        } else if (action === 'help') openHelpCenterModal();
        else if (action === 'speedtest') openSpeedTestModal();
        else if (action === 'clear_cache') openClearCacheModal();
        else if (action === 'logout') {
          API.logout();
          enterLoginScreen();
        }
      });
      document.addEventListener('click', (e) => {
        if (userMenuWrap && !userMenuWrap.contains(e.target)) closeUserMenu();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeUserMenu();
      });
    }
  }

  function openPersonalCenterModal() {
    const sess = API.getSession() || {};
    const user = sess.user || {};
    const platformMode = isPlatformConsoleActive();
    const tenant = (state.studioData && state.studioData.tenant) || {};
    const siteCfg = (state.studioData && state.studioData.siteConfig) || {};
    const brandCfg = (state.studioData && state.studioData.brandConfig) || {};
    const avatarUrl = !platformMode ? (siteCfg.mentorAvatar || brandCfg.avatarUrl || tenant.avatar || '') : '';
    const displayName = user.name || tenant.mentorName || '未命名用户';
    const initial = String(displayName).trim().slice(0, 1) || '导';
    const roleLabel = user.title || (user.role === 'platform' ? '平台超级管理员' : (user.role === 'assistant' ? '工作室助教' : '工作室主理人'));
    const modeLabel = API.getMode() === 'cloud'
      ? (API.isUsingLocalProxy() ? '微信云开发（官方代理）' : '微信云开发（直连）')
      : '本地多租户演示模式';

    const formatBytesShort = (b) => {
      const n = Number(b) || 0;
      if (n >= 1024 * 1024 * 1024) return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
      if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
      if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`;
      return `${n} B`;
    };
    const usedBytes = (state.studioData && state.studioData.storageUsedBytes) || 0;
    const quotaBytes = Number(tenant.storageQuotaBytes) || (10 * 1024 * 1024 * 1024);

    const bodyHtml = `
      <div style="display:flex;align-items:center;gap:14px;padding:14px;border-radius:12px;background:#faf7f3;border:1px solid #ece3d7;margin-bottom:14px;">
        <div style="width:52px;height:52px;border-radius:50%;background:linear-gradient(135deg,#c79a63,#8f5f32);color:#fff;font-size:20px;font-weight:700;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;">
          ${avatarUrl ? `<img src="${escapeHtml(avatarUrl)}" style="width:100%;height:100%;object-fit:cover;" />` : escapeHtml(initial)}
        </div>
        <div style="min-width:0;flex:1;">
          <div style="font-size:16px;font-weight:700;color:#1f1a16;">${escapeHtml(displayName)}</div>
          <div style="font-size:12.5px;color:#7b7066;margin-top:2px;">${escapeHtml(roleLabel)}${user.phone || user.username ? ` · ${escapeHtml(user.phone || user.username)}` : ''}</div>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px;font-size:13px;">
        <div style="padding:10px 12px;border-radius:10px;border:1px solid #ede6dc;background:#fff;">
          <div style="font-size:11.5px;color:#8c8176;">所属工作室</div>
          <div style="font-weight:600;color:#221d19;margin-top:3px;">${escapeHtml(platformMode ? '果石空间 · 平台总控' : (siteCfg.navTitle || brandCfg.navTitle || tenant.studioName || '未设置'))}</div>
        </div>
        <div style="padding:10px 12px;border-radius:10px;border:1px solid #ede6dc;background:#fff;">
          <div style="font-size:11.5px;color:#8c8176;">当前套餐与有效期</div>
          <div style="font-weight:600;color:#221d19;margin-top:3px;">${platformMode ? '平台超管权限' : `${escapeHtml(tenant.plan || '体验版')} · 至 ${escapeHtml(tenant.expireTime || '-')}`}</div>
        </div>
        ${!platformMode ? `
        <div style="padding:10px 12px;border-radius:10px;border:1px solid #ede6dc;background:#fff;">
          <div style="font-size:11.5px;color:#8c8176;">存储空间用量</div>
          <div style="font-weight:600;color:#221d19;margin-top:3px;">${formatBytesShort(usedBytes)} / ${formatBytesShort(quotaBytes)}</div>
        </div>
        <div style="padding:10px 12px;border-radius:10px;border:1px solid #ede6dc;background:#fff;">
          <div style="font-size:11.5px;color:#8c8176;">微信扫码登录</div>
          <div style="font-weight:600;margin-top:3px;color:${tenant.hasBoundWechat ? '#2e6b29' : '#b06d1a'};">
            ${tenant.hasBoundWechat ? '已绑定微信（扫码一键登录）' : '未绑定（PC 扫码可首次绑定）'}
          </div>
        </div>` : ''}
        <div style="padding:10px 12px;border-radius:10px;border:1px solid #ede6dc;background:#fff;${!platformMode ? 'grid-column:1 / -1;' : ''}">
          <div style="font-size:11.5px;color:#8c8176;">当前运行模式</div>
          <div style="font-weight:600;color:#221d19;margin-top:3px;">${escapeHtml(modeLabel)}</div>
        </div>
      </div>
      ${!platformMode ? `
      <div style="display:flex;flex-wrap:wrap;gap:8px;">
        <button type="button" class="btn btn-outline btn-sm" id="pcJumpAccounts">前往助教与账号管理</button>
        <button type="button" class="btn btn-outline btn-sm" id="pcJumpSite">编辑官网品牌与头像</button>
        <button type="button" class="btn btn-outline btn-sm" id="pcJumpBilling">查看服务续费</button>
        ${tenant.tenantId ? `<button type="button" class="btn btn-outline btn-sm" id="pcCopyTenantId">复制工作室 ID</button>` : ''}
      </div>` : ''}
    `;

    openModal('个人中心', bodyHtml, '<button type="button" class="btn btn-primary btn-sm" id="pcCloseBtn">关闭</button>');
    const closeBtn = document.getElementById('pcCloseBtn');
    if (closeBtn) closeBtn.onclick = closeModal;
    const accBtn = document.getElementById('pcJumpAccounts');
    if (accBtn) accBtn.onclick = () => { closeModal(); state.studioModule = 'config'; state.view = 'accounts'; renderShell(); };
    const siteBtn = document.getElementById('pcJumpSite');
    if (siteBtn) siteBtn.onclick = () => { closeModal(); state.studioModule = 'acquisition'; state.view = 'acq_site'; renderShell(); };
    const billBtn = document.getElementById('pcJumpBilling');
    if (billBtn) billBtn.onclick = () => { closeModal(); state.studioModule = 'config'; state.view = 'billing'; renderShell(); };
    const copyIdBtn = document.getElementById('pcCopyTenantId');
    if (copyIdBtn && tenant.tenantId) copyIdBtn.onclick = () => copyText(tenant.tenantId, `已复制工作室 ID：${tenant.tenantId}`);
  }

  async function openHelpCenterModal() {
    const bodyHtml = `
      <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px;">
        <div style="padding:12px 14px;border-radius:10px;border:1px solid #ede6dc;background:#fff;">
          <div style="font-weight:700;font-size:13.5px;color:#1f1a16;margin-bottom:4px;">1. 新工作室快速上手 3 步</div>
          <div style="font-size:12.5px;color:#665d55;line-height:1.65;">先在「获客 › 品牌官网」配置头像与简介，再在「服务 › 课程产品」上架陪跑/课程，最后通过「获客 › 太阳码分发」分享给学员即可开始收单与交付。</div>
        </div>
        <div style="padding:12px 14px;border-radius:10px;border:1px solid #ede6dc;background:#fff;">
          <div style="font-weight:700;font-size:13.5px;color:#1f1a16;margin-bottom:4px;">2. 资料库与大文件上传</div>
          <div style="font-size:12.5px;color:#665d55;line-height:1.65;">每个工作室默认享有 10GB 独立存储空间，支持新建文件夹分类、文件改名与移动；视频类素材建议优先压制为 MP4 (H.264) 以提升学员播放流畅度。</div>
        </div>
        <div style="padding:12px 14px;border-radius:10px;border:1px solid #ede6dc;background:#fff;">
          <div style="font-weight:700;font-size:13.5px;color:#1f1a16;margin-bottom:4px;">3. 经营看板与订单实收口径</div>
          <div style="font-size:12.5px;color:#665d55;line-height:1.65;">看板累计实收与「订单管理」页保持严格一致，按订单净实收（实收 − 退款）统计，并实时预警待收尾款、掉队学员及即将结营续费窗口。</div>
        </div>
      </div>
      <div id="helpAdvisorCard" style="padding:12px 14px;border-radius:10px;background:#faf5ed;border:1px solid #e7d6be;font-size:12.5px;color:#5c4529;">
        正在加载专属平台顾问联系方式...
      </div>
    `;
    openModal('帮助中心', bodyHtml, '<button type="button" class="btn btn-primary btn-sm" id="helpCloseBtn">我知道了</button>');
    const closeBtn = document.getElementById('helpCloseBtn');
    if (closeBtn) closeBtn.onclick = closeModal;

    try {
      const bRes = await API.getBillingConfig();
      const cfg = (bRes && bRes.config) || {};
      const advEl = document.getElementById('helpAdvisorCard');
      if (!advEl) return;
      if (cfg.advisorWechat || cfg.advisorPhone) {
        advEl.innerHTML = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div>
              <div style="font-weight:700;color:#3d2a14;margin-bottom:2px;">需要人工协助或定制支持？</div>
              <div>
                ${cfg.advisorWechat ? `顾问微信：<strong>${escapeHtml(cfg.advisorWechat)}</strong>` : ''}
                ${cfg.advisorPhone ? ` · 电话：<strong>${escapeHtml(cfg.advisorPhone)}</strong>` : ''}
              </div>
            </div>
            ${cfg.advisorWechat ? '<button type="button" class="btn btn-outline btn-sm" id="helpCopyWechat">复制微信号</button>' : ''}
          </div>
        `;
        const copyBtn = document.getElementById('helpCopyWechat');
        if (copyBtn) copyBtn.onclick = () => copyText(cfg.advisorWechat, `已复制顾问微信号：${cfg.advisorWechat}`);
      } else {
        advEl.textContent = '如需进一步技术支持或扩容咨询，请联系果石空间专属服务顾问。';
      }
    } catch (_) {
      const advEl = document.getElementById('helpAdvisorCard');
      if (advEl) advEl.textContent = '如需进一步技术支持，请联系果石空间专属服务顾问。';
    }
  }

  function openSpeedTestModal() {
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const netType = conn ? `${conn.effectiveType || '未知'}${conn.downlink ? ` · 下行约 ${conn.downlink} Mbps` : ''}` : (navigator.onLine ? '在线（浏览器未暴露带宽估算）' : '离线');
    const modeDesc = API.getMode() === 'cloud'
      ? (API.isUsingLocalProxy() ? '微信云开发 · 官方代理 (/api/cloud)' : `微信云开发 · 直连 (${API.getEffectiveCloudUrl() || '默认网关'})`)
      : '本地演示模式（无需公网请求）';

    const bodyHtml = `
      <div style="padding:14px;border-radius:12px;background:#faf7f3;border:1px solid #ece3d7;margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span style="font-size:12.5px;color:#7b7066;">连接通道</span>
          <span style="font-size:12.5px;font-weight:600;color:#221d19;">${escapeHtml(modeDesc)}</span>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-size:12.5px;color:#7b7066;">本机网络状态</span>
          <span style="font-size:12.5px;font-weight:600;color:#221d19;">${escapeHtml(netType)}</span>
        </div>
      </div>
      <div id="speedTestResultBox" style="padding:18px;border-radius:12px;border:1px solid #ede6dc;background:#fff;text-align:center;">
        <div style="font-size:14px;color:#6e6359;">正在执行 3 轮云端接口往返延迟测速...</div>
      </div>
    `;
    openModal(
      '网络测速与连接诊断',
      bodyHtml,
      '<button type="button" class="btn btn-outline btn-sm" id="btnRetestSpeed">重新测速</button><button type="button" class="btn btn-primary btn-sm" id="btnCloseSpeed">关闭</button>'
    );

    const runTest = async () => {
      const box = document.getElementById('speedTestResultBox');
      const retestBtn = document.getElementById('btnRetestSpeed');
      if (!box) return;
      if (retestBtn) retestBtn.disabled = true;
      box.innerHTML = '<div style="font-size:13.5px;color:#6e6359;">测速中，请稍候（第 1 / 3 轮）...</div>';

      if (API.getMode() !== 'cloud') {
        box.innerHTML = `
          <div style="font-size:26px;font-weight:700;color:#2e6b29;margin-bottom:4px;">&lt; 5 ms</div>
          <div style="font-size:12.5px;color:#2e6b29;font-weight:600;">本地演示模式 · 响应极速</div>
          <div style="font-size:12px;color:#8c8176;margin-top:6px;">当前数据直接读写本机浏览器，未发起云端网络请求。</div>
        `;
        if (retestBtn) retestBtn.disabled = false;
        return;
      }

      const samples = [];
      let lastErr = '';
      for (let i = 0; i < 3; i++) {
        if (!document.getElementById('speedTestResultBox')) return;
        box.innerHTML = `<div style="font-size:13.5px;color:#6e6359;">测速中，请稍候（第 ${i + 1} / 3 轮）...</div>`;
        const t0 = performance.now();
        try {
          const r = await API.testCloudHealth();
          const dt = Math.round(performance.now() - t0);
          if (r && r.ok) samples.push(dt);
          else lastErr = (r && r.msg) || '接口返回异常';
        } catch (err) {
          lastErr = (err && err.message) || '网络连接超时';
        }
      }

      if (!document.getElementById('speedTestResultBox')) return;
      if (samples.length === 0) {
        box.innerHTML = `
          <div style="font-size:22px;font-weight:700;color:#b83227;margin-bottom:6px;">连接异常</div>
          <div style="font-size:12.5px;color:#8c8176;">${escapeHtml(lastErr || '无法连接云端接口，请检查网络或代理配置')}</div>
        `;
      } else {
        const avg = Math.round(samples.reduce((s, x) => s + x, 0) / samples.length);
        const min = Math.min(...samples);
        const max = Math.max(...samples);
        let badge = '极速流畅', color = '#2e6b29';
        if (avg >= 1000) { badge = '延迟较高，建议检查网络'; color = '#b83227'; }
        else if (avg >= 400) { badge = '网络一般'; color = '#b06d1a'; }
        else if (avg >= 180) { badge = '连接良好'; color = '#2e6b29'; }
        box.innerHTML = `
          <div style="font-size:30px;font-weight:700;color:${color};line-height:1.1;">${avg} <span style="font-size:14px;font-weight:500;">ms</span></div>
          <div style="font-size:13px;font-weight:600;color:${color};margin-top:6px;">${badge}</div>
          <div style="font-size:12px;color:#8c8176;margin-top:8px;">
            3 轮采样：${samples.map(v => `${v}ms`).join(' / ')}（最低 ${min}ms · 最高 ${max}ms）
          </div>
        `;
      }
      if (retestBtn) retestBtn.disabled = false;
    };

    const closeBtn = document.getElementById('btnCloseSpeed');
    if (closeBtn) closeBtn.onclick = closeModal;
    const retestBtn = document.getElementById('btnRetestSpeed');
    if (retestBtn) retestBtn.onclick = runTest;
    runTest();
  }

  function openClearCacheModal() {
    let lsBytes = 0;
    let lsCount = 0;
    try {
      lsCount = localStorage.length;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        const v = localStorage.getItem(k) || '';
        lsBytes += (k.length + v.length) * 2;
      }
    } catch (_) {}
    const kbText = lsBytes >= 1024 ? `${(lsBytes / 1024).toFixed(1)} KB` : `${lsBytes} B`;

    const bodyHtml = `
      <div style="font-size:13.5px;color:#3a342e;line-height:1.7;margin-bottom:12px;">
        当前浏览器本地缓存共 <strong>${lsCount}</strong> 项（约 <strong>${kbText}</strong>）。如遇页面数据未及时更新或显示异常，可按需清理缓存：
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;font-size:12.5px;color:#6b625a;background:#faf7f3;border:1px solid #ece3d7;border-radius:10px;padding:12px;">
        <div>• <strong>仅清页面缓存（保持登录）</strong>：保留当前登录态与云端连接配置，清理临时缓存并立即重新拉取云端最新数据。</div>
        <div>• <strong>清空全部缓存并刷新</strong>：清空所有本地存储（含本地登录态与演示数据）并重新加载页面。</div>
      </div>
    `;
    openModal(
      '清除本地缓存',
      bodyHtml,
      '<button type="button" class="btn btn-outline btn-sm" id="btnCacheCancel">取消</button>'
      + '<button type="button" class="btn btn-outline btn-sm" id="btnCacheSoft">仅清页面缓存</button>'
      + '<button type="button" class="btn btn-danger btn-sm" id="btnCacheHard">清空全部并刷新</button>'
    );

    const cancelBtn = document.getElementById('btnCacheCancel');
    if (cancelBtn) cancelBtn.onclick = closeModal;
    const softBtn = document.getElementById('btnCacheSoft');
    if (softBtn) {
      softBtn.onclick = async () => {
        try {
          sessionStorage.clear();
          const keepKeys = new Set([
            'zy_saas_pc_session_studio_v1',
            'zy_saas_pc_session_platform_v1',
            'zy_saas_pc_session_v1',
            'zy_saas_pc_cloud_url_v1',
            'zy_saas_pc_force_demo_v1',
            'zy_saas_pc_public_base_url_v1'
          ]);
          const toRemove = [];
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && !keepKeys.has(k)) toRemove.push(k);
          }
          toRemove.forEach(k => localStorage.removeItem(k));
        } catch (_) {}
        closeModal();
        showToast('已清除页面缓存，正在重新同步数据...');
        await refreshCurrentPortal(false);
      };
    }
    const hardBtn = document.getElementById('btnCacheHard');
    if (hardBtn) {
      hardBtn.onclick = () => {
        try {
          sessionStorage.clear();
          localStorage.clear();
        } catch (_) {}
        closeModal();
        showToast('已清空全部本地缓存，正在刷新页面...');
        setTimeout(() => window.location.reload(), 350);
      };
    }
  }

  async function init() {
    bindEvents();
    await API.detectLocalProxy();
    const sess = API.getSession();
    const roleOk = sess && sess.user
      ? (PORTAL_SCOPE === 'platform' ? sess.user.role === 'platform' : sess.user.role !== 'platform')
      : false;
    if (sess && sess.token && roleOk && sess.mode === API.getMode()) {
      await enterMainApp();
    } else {
      enterLoginScreen();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
