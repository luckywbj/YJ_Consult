// pc-web/js/app.js
// 臻言咨询多导师 SaaS 平台 PC 端主控制器
(function () {
  const WF = window.YZWorkflow;
  const API = window.YZApi;
  const PRODUCTION_MODE = !!(API && typeof API.isProductionMode === 'function' && API.isProductionMode()); // 正式公网发布时在 pc-web/js/api.js 顶部设为 true

  const state = {
    loginType: 'studio', // 'studio' | 'platform'
    inspectTenantId: '', // 平台超管巡检某工作室时非空
    studioModule: 'service', // 'acquisition' | 'service'
    view: 'svc_management',
    platformData: { user: null, tenants: [], totalProjects: 0, totalPaid: 0 },
    studioData: {
      user: null, tenant: null, brandConfig: {}, brochureConfig: null, siteConfig: null, caseTags: [],
      projects: [], staffUsers: [], clientPasswords: {},
      visitorStats: { totalVisitors: 0, totalViews: 0, totalShares: 0, totalLeads: 0 }, visitors: [],
      products: [], circles: [], leadMagnets: [], dispatchLinks: [], cases: []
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
    document.getElementById('loginView').classList.remove('hidden');
    document.getElementById('appShell').classList.add('hidden');
    const qPhone = new URLSearchParams(window.location.search).get('phone');
    const userInput = document.getElementById('loginUsername');
    if (qPhone && userInput && !userInput.value) {
      const studioTab = document.querySelector('#loginRoleTabs .lr-tab[data-type="studio"]');
      if (studioTab) studioTab.click();
      userInput.value = qPhone;
    }
    if (PRODUCTION_MODE) {
      document.getElementById('demoFillRow').classList.add('hidden');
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
  }

  const ACQ_VIEWS = ['acq_site', 'acq_surveys', 'acq_evaluations', 'acq_courses', 'acq_links', 'radar', 'acq_cases_pending', 'acq_cases_all', 'acq_case_tags'];
  const SVC_VIEWS = ['svc_management', 'cockpit', 'scripts', 'svc_products', 'svc_product_design', 'svc_circles', 'board'];
  const SHARED_STUDIO_VIEWS = ['accounts', 'settings'];

  function enterMainApp() {
    document.getElementById('loginView').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    syncModeBadges();
    const sess = API.getSession();
    if (sess && sess.user && sess.user.role === 'platform' && !state.inspectTenantId) {
      state.view = 'platform_overview';
    } else if (![...ACQ_VIEWS, ...SVC_VIEWS, ...SHARED_STUDIO_VIEWS].includes(state.view)) {
      state.studioModule = 'service';
      state.view = 'svc_management';
    }
    refreshCurrentPortal(true);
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
    } catch (err) {
      if (err && err.code === 401) {
        enterLoginScreen();
        showToast(err.msg || '请重新登录');
        return;
      }
      showToast(err.message || '加载失败');
    }
  }

  function renderShell() {
    const sess = API.getSession();
    const user = (sess && sess.user) || {};
    const platformMode = isPlatformConsoleActive();
    const tenant = state.studioData.tenant || {};

    document.getElementById('topbarUserChip').textContent = user.name ? `${user.name} · ${user.title || ''}` : '未登录';
    document.getElementById('sbBrandTitle').textContent = platformMode ? '臻 言 平 台' : (tenant.studioName || '导师工作室');
    document.getElementById('sbBrandSub').textContent = platformMode ? 'SaaS 平台总控中心' : '一导师一独立交付后台';

    const inspectBanner = document.getElementById('inspectBanner');
    if (user.role === 'platform' && state.inspectTenantId) {
      inspectBanner.classList.remove('hidden');
      document.getElementById('inspectBannerText').textContent = `当前正以【平台超管】视角巡检工作室：${tenant.studioName || state.inspectTenantId}（主理人：${tenant.mentorName || ''}）`;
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
        <div class="nav-item ${state.view === 'platform_invites' ? 'active' : ''}" data-view="platform_invites">
          <span>🎫 销售发码入驻</span>
        </div>
        <div class="nav-item ${state.view === 'platform_templates' ? 'active' : ''}" data-view="platform_templates">
          <span>📚 标准交付母版库</span>
        </div>
        <div class="nav-item ${state.view === 'settings' ? 'active' : ''}" data-view="settings">
          <span>☁️ 云开发连接设置</span>
        </div>
      `;
      primaryBtn.classList.remove('hidden');
      primaryBtn.textContent = '+ 开通新工作室';
      primaryBtn.onclick = openCreateTenantModal;
      const titleMap = {
        platform_overview: '臻言咨询 · 平台总控台大盘',
        platform_invites: '销售邀请码与导师扫码入驻海报',
        platform_templates: '平台标准交付流程母版（10步运营 + 12大板块）',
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
          <div class="pr-logo" title="${escapeHtml(tenant.studioName || '臻言咨询')}">臻</div>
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
              if (!SHARED_STUDIO_VIEWS.includes(state.view)) state.view = 'accounts';
            }
            renderShell();
          });
        });
      }

      const projects = state.studioData.projects || [];
      const activeSvcCount = projects.filter(p => (p.serviceStatus || (Number(p.currentStep) === 5 ? 'completed' : 'active')) !== 'completed').length;
      const onlineProdCount = (state.studioData.products || []).filter(p => p.status === 'online').length;
      const activeCircleCount = (state.studioData.circles || []).filter(c => c.status === 'active').length;
      const pendingCaseCount = (state.studioData.cases || []).filter(c => c.status === 'pending').length;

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
        navEl.innerHTML = `
          <div class="nav-group-label">业务处理</div>
          <div class="nav-item ${state.view === 'svc_management' ? 'active' : ''}" data-view="svc_management">
            <span>📋 服务管理</span><span class="nav-count">${activeSvcCount}</span>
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
          <div class="nav-group-label">运营服务</div>
          <div class="nav-item ${state.view === 'svc_circles' ? 'active' : ''}" data-view="svc_circles">
            <span>🌐 圈子运营</span><span class="nav-count">${activeCircleCount}</span>
          </div>
        `;
      } else {
        navEl.innerHTML = `
          <div class="nav-group-label">工作台设置</div>
          <div class="nav-item ${state.view === 'accounts' ? 'active' : ''}" data-view="accounts">
            <span>🔐 助教与学员账号</span>
          </div>
          <div class="nav-item ${state.view === 'settings' ? 'active' : ''}" data-view="settings">
            <span>☁️ 云开发连接设置</span>
          </div>
        `;
      }

      const titleMap = {
        svc_management: '服务 › 业务处理 › 服务管理',
        cockpit: '服务 › 业务处理 › 学员陪跑驾驶舱',
        scripts: '服务 › 业务处理 › 话术与 SOP 库',
        svc_products: '服务 › 服务内容 › 产品管理',
        svc_product_design: '服务 › 服务内容 › 产品设计器',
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
        accounts: '配置 › 工作台设置 › 助教与学员账号',
        settings: '配置 › 工作台设置 › 云开发连接设置'
      };
      document.getElementById('topbarTitle').textContent = titleMap[state.view] || '工作室工作台';

      primaryBtn.classList.add('hidden');
      primaryBtn.onclick = null;
      if (['svc_management', 'cockpit', 'board'].includes(state.view)) {
        primaryBtn.classList.remove('hidden');
        primaryBtn.textContent = '+ 新建学员建档';
        primaryBtn.onclick = openNewStudentModal;
      } else if (state.view === 'svc_products' && window.YZService) {
        primaryBtn.classList.remove('hidden');
        primaryBtn.textContent = '+ 新建产品';
        primaryBtn.onclick = () => window.YZService.openProductModal(null, moduleCtx());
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
    if (state.view === 'platform_overview') renderPlatformOverview(container);
    else if (state.view === 'platform_invites') renderPlatformInvites(container);
    else if (state.view === 'platform_templates') renderPlatformTemplates(container);
    else if (state.view === 'cockpit') renderCockpitView(container);
    else if (state.view === 'scripts') renderScriptsView(container);
    else if (state.view === 'radar') renderRadarView(container);
    else if (state.view === 'accounts') renderAccountsView(container);
    else if (state.view === 'settings') renderSettingsView(container);
    else if (window.YZService && ['svc_management', 'svc_products', 'svc_product_design', 'svc_circles', 'board'].includes(state.view)) {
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
    const activeCount = tenants.filter(t => t.statusInfo && t.statusInfo.ok).length;
    const totalPaid = state.platformData.totalPaid || 0;

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">入驻导师工作室总数</div>
          <div class="kpi-val">${tenants.length}</div>
          <div class="kpi-sub">正常服务中：${activeCount} 家</div>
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

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <div>
            <h3 style="font-size:16px;">入驻导师工作室列表与 SaaS 治理</h3>
            <div style="font-size:12px;color:#7a6f64;">支持开通新工作室、一键续费、冻结/解冻，或点击「巡检进入」协助导师配置交付流程。</div>
          </div>
          <button class="btn btn-primary btn-sm" id="btnOverviewNewTenant">+ 代开新工作室</button>
        </div>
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
            ${tenants.map(t => `
              <tr>
                <td>
                  <div style="font-weight:700;color:#181411;">${escapeHtml(t.studioName)}</div>
                  ${t.invitedBy && t.invitedBy.salesName ? `<div style="margin-top:3px;"><span class="badge badge-gold" style="font-size:11px;">销售：${escapeHtml(t.invitedBy.salesName)}</span></div>` : ''}
                  <div style="font-size:12px;color:#7a6f64;">首席导师：${escapeHtml(t.mentorName)} ｜ <code>${escapeHtml(t.tenantId)}</code></div>
                </td>
                <td>${escapeHtml(t.ownerPhone)}</td>
                <td>
                  <span class="badge ${t.statusInfo && t.statusInfo.ok ? 'badge-done' : 'badge-red'}">${escapeHtml((t.statusInfo && t.statusInfo.label) || t.status)}</span>
                  <div style="font-size:11px;color:#7a6f64;margin-top:3px;">到期：${escapeHtml(t.expireTime)}</div>
                </td>
                <td>
                  <strong>${t.projectCount || 0}</strong> 位学员 ｜ ¥${Number(t.paidTotal || 0).toLocaleString()}
                </td>
                <td>
                  ${(t.pendingReplies || 0) > 0
        ? `<span class="badge badge-red">${t.pendingReplies} 条待回</span>`
        : '<span class="badge badge-done">已全部响应</span>'}
                </td>
                <td style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn btn-primary btn-sm js-inspect-tenant" data-id="${escapeHtml(t.tenantId)}">巡检进入 ›</button>
                  <button class="btn btn-outline btn-sm js-tenant-qr" data-id="${escapeHtml(t.tenantId)}" data-name="${escapeHtml(t.studioName)}">📱 太阳码</button>
                  <button class="btn btn-outline btn-sm js-renew-tenant" data-id="${escapeHtml(t.tenantId)}">续费+1年</button>
                  <button class="btn btn-outline btn-sm js-freeze-tenant" data-id="${escapeHtml(t.tenantId)}">${t.status === 'frozen' ? '解冻' : '冻结'}</button>
                  <button class="btn btn-outline btn-sm js-copy-tenant-path" data-id="${escapeHtml(t.tenantId)}" data-name="${escapeHtml(t.studioName)}">复制路径</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('btnOverviewNewTenant').addEventListener('click', openCreateTenantModal);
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
      btn.addEventListener('click', async () => {
        try {
          await API.renewTenant(btn.dataset.id, 365, '标准独立品牌版');
          await refreshCurrentPortal(true);
          showToast('已续费 +365 天');
        } catch (err) { showToast(err.message); }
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
          <div class="form-group"><label class="form-label">海报品牌名</label><input id="ciBrand" class="form-control" value="臻言咨询" /></div>
          <div class="form-group"><label class="form-label">邀请加入的产品名</label><input id="ciProduct" class="form-control" value="CEO驾驶舱" /></div>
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
  function renderPlatformTemplates(container) {
    container.innerHTML = `
      <div class="card" style="margin-bottom:18px;">
        <h3 style="font-size:16px;margin-bottom:8px;">平台标准交付流程母版 · 线一：10 步运营录取与把关线</h3>
        <p style="font-size:12px;color:#7a6f64;margin-bottom:12px;">新导师入驻「臻言咨询」后即刻继承这套经过验证的陪跑营运营 SOP，系统自动将其中的 <code>{{studio}}</code> 和 <code>{{mentor}}</code> 替换为该工作室信息。</p>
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

    const kw = state.cockpitSearch.trim().toLowerCase();
    const sideProjects = projects.filter(p => !kw || `${p.name} ${p.phone} ${p.industry}`.toLowerCase().includes(kw));
    const stats = WF.calcProjectStats(proj);

    container.innerHTML = `
      <div class="cockpit-layout">
        <aside class="student-list-panel">
          <div style="font-weight:700;font-size:14px;margin-bottom:8px;">本工作室学员 (${projects.length})</div>
          <input id="cockpitSearchInput" class="form-control" style="padding:7px 10px;font-size:13px;" placeholder="搜索姓名/手机号..." value="${escapeHtml(state.cockpitSearch)}" />
          ${sideProjects.map(p => {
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
    }).join('')}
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

    document.getElementById('cockpitSearchInput').addEventListener('input', e => { state.cockpitSearch = e.target.value; renderCockpitView(container); });
    container.querySelectorAll('.js-select-student').forEach(card => {
      card.addEventListener('click', () => { state.selectedProjectId = card.dataset.id; renderCockpitView(container); });
    });
    container.querySelectorAll('.js-set-step').forEach(btn => {
      btn.addEventListener('click', async () => {
        const res = await API.updateProject(getActiveTenantId(), proj.id, { currentStep: Number(btn.dataset.step) });
        if (res.ok) { replaceProjectInState(res.project); renderCockpitView(container); showToast(`已推进至 ${res.project.stepName}`); }
      });
    });
    document.getElementById('btnCopyClientPass').addEventListener('click', () => {
      const studio = state.studioData.tenant || {};
      const pass = (state.studioData.clientPasswords || {})[proj.phone] || proj.phone.slice(-6);
      copyText(`【${studio.studioName || '臻言咨询'}】专属交付空间账号\n登录手机号：${proj.phone}\n登录密码：${pass}\n专属小程序入口：/pages/index/index?tenantId=${studio.tenantId || ''}`, '账号密码与专属入口已复制');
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
    const idx = (state.studioData.projects || []).findIndex(p => p.id === updated.id);
    if (idx !== -1) state.studioData.projects[idx] = ensureProjectStructure(updated);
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
      const res = await API.updateProject(getActiveTenantId(), proj.id, { campPipeline: nextPipe });
      if (res.ok) { replaceProjectInState(res.project); renderCockpitView(document.getElementById('mainAppContent')); showToast('运营线节点已保存'); }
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

      ${WF.COCKPIT_MODULES.map(mod => {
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
    }).join('')}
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
      const res = await API.updateProject(getActiveTenantId(), proj.id, { cockpitProgress: next });
      if (res.ok) { replaceProjectInState(res.project); renderCockpitView(document.getElementById('mainAppContent')); showToast('驾驶舱进度已保存'); }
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
        const res = await API.updateDeliverable(getActiveTenantId(), proj.id, hit.delivId, { status: hit.status === '已确认验收' ? '待客户验收' : '已确认验收' });
        if (res.ok) { replaceProjectInState(res.project); renderDeliverablesTab(body, res.project); showToast('状态已更新'); }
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
      const res = await API.updateProject(getActiveTenantId(), proj.id, {
        name: document.getElementById('profName').value.trim(),
        industry: document.getElementById('profInd').value.trim(),
        type: document.getElementById('profType').value.trim(),
        problem: document.getElementById('profProb').value.trim()
      });
      if (res.ok) { replaceProjectInState(res.project); renderCockpitView(document.getElementById('mainAppContent')); showToast('已保存'); }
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
    const visitors = state.studioData.visitors || [];
    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">名片追踪访客</div><div class="kpi-val">${st.totalVisitors || visitors.length}</div><div class="kpi-sub">严格按本工作室隔离</div></div>
        <div class="kpi-card"><div class="kpi-label">累计阅读次数</div><div class="kpi-val">${st.totalViews || 0}</div><div class="kpi-sub">含重复回访深度浏览</div></div>
        <div class="kpi-card"><div class="kpi-label">累计转发分享</div><div class="kpi-val">${st.totalShares || 0}</div><div class="kpi-sub">支持微信裂变追踪</div></div>
        <div class="kpi-card"><div class="kpi-label">高意向线索数</div><div class="kpi-val" style="color:#8d6238;">${st.totalLeads || 0}</div><div class="kpi-sub">触发加微信或一键拨号</div></div>
      </div>
      <div class="card">
        <h3 style="font-size:15px;margin-bottom:12px;">本工作室电子宣传单访客列表</h3>
        <table class="data-table">
          <thead><tr><th>访客</th><th>角色</th><th>浏览</th><th>分享</th><th>高意向动作</th><th>最近访问时间</th></tr></thead>
          <tbody>
            ${visitors.length === 0 ? '<tr><td colspan="6" style="text-align:center;color:#999;">暂无访客追踪记录</td></tr>' : visitors.map(v => `
              <tr>
                <td><strong>${escapeHtml(v.viewerName || ('访客 #' + (v.shortId || '0000')))}</strong></td>
                <td><span class="badge badge-gold">${escapeHtml(v.viewerRole || 'guest')}</span></td>
                <td>${v.viewCount || 0}</td>
                <td>${v.shareCount || 0}</td>
                <td>微信 ${v.wechatClickCount || 0} / 电话 ${v.phoneClickCount || 0}</td>
                <td style="font-size:12px;color:#7a6f64;">${escapeHtml(v.lastVisitTime || '-')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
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
  function openModal(title, bodyHtml, footerHtml) {
    const mask = document.getElementById('modalContainer');
    mask.innerHTML = `
      <div class="modal-dialog">
        <div class="modal-header"><div class="modal-title">${escapeHtml(title)}</div><button type="button" class="modal-close" id="btnCloseModal">×</button></div>
        <div>${bodyHtml}</div>
        <div class="modal-footer">${footerHtml}</div>
      </div>
    `;
    mask.classList.remove('hidden');
    document.getElementById('btnCloseModal').addEventListener('click', closeModal);
    mask.onclick = e => { if (e.target === mask) closeModal(); };
  }
  function closeModal() { document.getElementById('modalContainer').classList.add('hidden'); }

  function openCreateTenantModal() {
    openModal(
      '平台总控台 · 代开新导师工作室',
      `
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">工作室名称 *</label><input id="ctStudio" class="form-control" placeholder="如：睿智商业增长社" /></div>
          <div class="form-group"><label class="form-label">首席导师姓名 *</label><input id="ctMentor" class="form-control" placeholder="如：张老师" /></div>
          <div class="form-group"><label class="form-label">主账号手机号（11位）*</label><input id="ctPhone" class="form-control" placeholder="用于导师登录" /></div>
          <div class="form-group"><label class="form-label">初始登录密码 *</label><input id="ctPass" class="form-control" value="8888" /></div>
          <div class="form-group"><label class="form-label">开通套餐</label><input id="ctPlan" class="form-control" value="标准独立品牌版" /></div>
          <div class="form-group"><label class="form-label">有效天数</label><input id="ctDays" class="form-control" type="number" value="365" /></div>
        </div>
      `,
      '<button class="btn btn-outline" id="mCancel">取消</button><button class="btn btn-primary" id="mCreateTenant">确认开通</button>'
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mCreateTenant').addEventListener('click', async () => {
      try {
        await API.createTenant({
          studioName: document.getElementById('ctStudio').value,
          mentorName: document.getElementById('ctMentor').value,
          ownerPhone: document.getElementById('ctPhone').value,
          password: document.getElementById('ctPass').value,
          plan: document.getElementById('ctPlan').value,
          days: Number(document.getElementById('ctDays').value) || 365
        });
        closeModal();
        await refreshCurrentPortal(true);
        showToast('新工作室已开通');
      } catch (err) { showToast(err.message); }
    });
  }

  function openPromoPosterModal(opts = {}) {
    const tenant = state.studioData.tenant || {};
    const brandTitle = opts.brandTitle || tenant.studioName || '臻言咨询';
    const subtitleText = opts.subtitleText || `邀请您体验【${opts.productTitle || '精选内容'}】`;
    const url = opts.url || '';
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
      `,
      `<button class="btn btn-outline" id="mCancel">关闭</button>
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
    document.getElementById('mCreateProj').addEventListener('click', async () => {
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
      } catch (err) { showToast(err.message); }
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
          <label class="form-label">上传本地附件（PDF / Word / PPT / Excel / 图片，15MB内）</label>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <input type="file" id="dlFileInput" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.png,.jpg,.jpeg" style="font-size:12px;flex:1;" />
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
      saveBtn.disabled = true;
      statusEl.textContent = '上传中...';
      try {
        const upRes = await API.uploadDeliverableFile(getActiveTenantId(), proj.id, f);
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
        <h1 style="font-size:22px;">${escapeHtml(studio.studioName || '臻言咨询')} · 学员阶段交付汇报</h1>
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

    document.getElementById('btnFillYanjie').addEventListener('click', () => {
      document.querySelector('#loginRoleTabs .lr-tab[data-type="studio"]').click();
      document.getElementById('loginUsername').value = '13800000001';
      document.getElementById('loginPassword').value = '8888';
    });
    document.getElementById('btnFillFinance').addEventListener('click', () => {
      document.querySelector('#loginRoleTabs .lr-tab[data-type="studio"]').click();
      document.getElementById('loginUsername').value = '13800000002';
      document.getElementById('loginPassword').value = '8888';
    });
    document.getElementById('btnFillPlatform').addEventListener('click', () => {
      document.querySelector('#loginRoleTabs .lr-tab[data-type="platform"]').click();
      document.getElementById('loginUsername').value = 'platform';
      document.getElementById('loginPassword').value = '9999';
    });

    document.getElementById('btnLoginSaveCloud').addEventListener('click', async () => {
      const url = document.getElementById('loginCloudUrl').value.trim();
      if (!url) { API.setCloudUrl(''); syncModeBadges(); showToast('已清除自定义地址'); return; }
      const check = await API.testCloudHealth(url);
      if (check.ok) { API.setForceDemo(false); API.setCloudUrl(url); syncModeBadges(); showToast(check.msg); }
      else showToast(check.msg);
    });

    document.getElementById('btnToggleDemoMode').addEventListener('click', () => {
      API.setForceDemo(!API.isForceDemo());
      API.logout();
      enterLoginScreen();
      showToast(API.isForceDemo() ? '已切到本地多租户演示模式' : '已切回微信云开发实时互通');
    });

    document.getElementById('btnLoginSubmit').addEventListener('click', async () => {
      const u = document.getElementById('loginUsername').value;
      const p = document.getElementById('loginPassword').value;
      const res = await API.login(state.loginType, u, p);
      if (!res.ok) { showToast(res.msg); return; }
      state.inspectTenantId = '';
      enterMainApp();
    });

    document.getElementById('btnExitInspect').addEventListener('click', () => {
      state.inspectTenantId = '';
      state.view = 'platform_overview';
      refreshCurrentPortal(true);
    });
    document.getElementById('btnRefreshData').addEventListener('click', () => refreshCurrentPortal(false));
    document.getElementById('btnLogout').addEventListener('click', () => { API.logout(); enterLoginScreen(); });
  }

  async function init() {
    bindEvents();
    await API.detectLocalProxy();
    const sess = API.getSession();
    if (sess && sess.token && sess.user && sess.mode === API.getMode()) {
      enterMainApp();
    } else {
      enterLoginScreen();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
