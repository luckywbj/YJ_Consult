// pc-web/js/api.js
// 臻言咨询 SaaS 平台双模适配器（CloudBase HTTP / 官方 API 代理 + 本地多租户演示模式）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./workflowTemplate'));
  } else {
    root.YZApi = factory(root.YZWorkflow);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (WF) {
  const root = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : {});
  const LS_CLOUD_URL = 'zy_saas_pc_cloud_url_v1';
  const LS_FORCE_DEMO = 'zy_saas_pc_force_demo_v1';
  const LS_SESSION = 'zy_saas_pc_session_v1';
  const LS_DEMO_DB = 'zy_saas_pc_demo_db_v1';
  const LS_PUBLIC_BASE_URL = 'zy_saas_pc_public_base_url_v1';

  function nowStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day} ${hh}:${mm}`;
  }

  function todayStr(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  }

  function storageGet(k, fallback) {
    try {
      const raw = root.localStorage ? root.localStorage.getItem(k) : null;
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function storageSet(k, v) {
    try {
      if (root.localStorage) root.localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  }

  function storageRemove(k) {
    try {
      if (root.localStorage) root.localStorage.removeItem(k);
    } catch (e) {}
  }

  function calcStatusInfo(t) {
    if (!t) return { ok: false, label: '不存在', daysLeft: 0 };
    if (t.status === 'frozen') return { ok: false, label: '已冻结', daysLeft: 0 };
    const today = new Date(todayStr(0).replace(/-/g, '/'));
    const exp = new Date(String(t.expireTime || '2027-01-01').replace(/-/g, '/'));
    const daysLeft = Math.ceil((exp - today) / 86400000);
    if (daysLeft < 0) return { ok: false, label: '已到期', daysLeft: 0 };
    return { ok: true, label: `${t.plan} · 剩余 ${daysLeft} 天`, daysLeft };
  }

  function buildSeedDemoDb() {
    const tenants = [
      {
        tenantId: 'tenant_yanjie',
        studioName: '岩姐咨询',
        mentorName: '岩姐',
        ownerPhone: '13800000001',
        password: '8888',
        presetKey: 'yanjie',
        plan: '旗舰私董交付版',
        status: 'active',
        createTime: '2026-11-01',
        expireTime: '2027-11-01',
        brandConfig: {
          navTitle: '岩姐咨询',
          brandName: '岩 姐 咨 询',
          brandSubtitle: 'YANJIE BUSINESS CONSULTING',
          mission: '让每个IP抓住属于自己的风口',
          vision: '让每一个初创企业都能享受一流的商业咨询服务',
          philosophy: '所有行业都值得用奢侈品思维重做一遍',
          mentorName: '岩姐',
          mentorBadge: '首席商业操盘顾问',
          mentorTitle: '高客单商业操盘手 · 奢侈品思维导师',
          wechat: 'yanjie_consulting',
          phone: '400-880-9966'
        },
        brochureConfig: {
          title: '岩姐咨询 · 机构简介与高客单操盘方案',
          greeting: '所有行业都值得用奢侈品思维重做一遍，欢迎对接 1V1 商业诊断。'
        }
      },
      {
        tenantId: 'tenant_finance',
        studioName: '卓远财税战略',
        mentorName: '周远山',
        ownerPhone: '13800000002',
        password: '8888',
        presetKey: 'finance',
        plan: '标准独立品牌版',
        status: 'active',
        createTime: '2026-11-05',
        expireTime: '2027-11-05',
        brandConfig: {
          navTitle: '卓远财税战略',
          brandName: '卓 远 财 税',
          brandSubtitle: 'ZHUOYUAN TAX & EQUITY ADVISORY',
          mission: '让成长型企业合法节税并具备资本融资合规底盘',
          vision: '成为中国民营企业家最信赖的财税架构军师',
          philosophy: '股权定生死，税务定利润，合规才敢做大',
          mentorName: '周远山',
          mentorBadge: '首席财税架构师',
          mentorTitle: '前四大资深合伙人 · 企业集团架构导师',
          wechat: 'zhuoyuan_tax',
          phone: '400-660-8811'
        },
        brochureConfig: {
          title: '卓远财税战略 · 股权架构与金税合规咨询方案',
          greeting: '股权定生死，税务定利润，帮企业家构建合法节税与融资底盘。'
        }
      },
      {
        tenantId: 'tenant_aesthetics',
        studioName: '东方奢美增长院',
        mentorName: '苏婉清',
        ownerPhone: '13800000003',
        password: '8888',
        presetKey: 'aesthetics',
        plan: '免费试用版',
        status: 'active',
        createTime: '2026-11-20',
        expireTime: todayStr(10),
        brandConfig: {
          navTitle: '东方奢美增长院',
          brandName: '东 方 奢 美',
          brandSubtitle: 'ORIENTAL AESTHETICS GROWTH LAB',
          mission: '帮高端美业机构跳出低价团购，单店年利润突破500万',
          vision: '重构中国奢美服务行业的尊享体验标准',
          philosophy: '美业卖的不是项目，而是女性对高光状态的向往',
          mentorName: '苏婉清',
          mentorBadge: '美业千万大单操盘手',
          mentorTitle: '资深双美私域增长导师 · 奢美沙龙体系架构师',
          wechat: 'shemei_growth',
          phone: '400-770-5520'
        },
        brochureConfig: {
          title: '东方奢美增长院 · 高客单私享品鉴会陪跑方案',
          greeting: '助美业创始人跳出低价团购内卷，跑通百万级闭门品鉴会。'
        }
      }
    ];

    const projects = [
      {
        id: 'YY2026112001',
        tenantId: 'tenant_yanjie',
        name: '李总',
        phone: '13888888899',
        industry: '高端私域美业（轻医美连锁）',
        problem: '门店依赖低价团购引流，高净值客户升单困难。',
        type: '高客单商业操盘全案',
        totalPrice: 128000,
        paidAmount: 128000,
        status: '服务进行中',
        currentStep: 4,
        stepName: '04 陪跑落地',
        consultant: '岩姐 · 岩姐咨询',
        createTime: '2026-11-10 14:30',
        updateTime: '2026-11-28 18:00',
        metrics: {
          ticketBefore: '¥1,200',
          ticketAfter: '¥29,800',
          marginBefore: '18%',
          marginAfter: '68%',
          revenueBefore: '42万/月',
          revenueAfter: '215万/月',
          conversionBefore: '4.5%',
          conversionAfter: '38.0%',
          highlightSummary: '首轮高定私享沙龙现场成交 7 单 2.98 万与 2 单 9.8 万黑卡。'
        },
        campPipeline: WF.createInitialCampPipeline({
          pipe_01: { status: 'done' }, pipe_02: { status: 'done' }, pipe_03: { status: 'done' },
          pipe_04: { status: 'done' }, pipe_05: { status: 'done' }, pipe_06: { status: 'done' },
          pipe_07: { status: 'done' }, pipe_08: { status: 'done', recordingUrl: '腾讯会议回放 #1112' },
          pipe_09: { status: 'done' }, pipe_10: { status: 'in_progress' }
        }),
        cockpitProgress: WF.createInitialCockpitProgress({
          doneIds: ['t_01_01', 't_01_02', 't_01_03', 't_01_04', 't_01_05', 't_02_01', 't_02_02', 't_02_03', 't_02_04', 't_03_01', 't_03_02', 't_03_03'],
          activeIds: ['t_04_01', 't_05_01'],
          details: {
            t_02_04: {
              status: 'done',
              updatedAt: '2026-11-12',
              rating: { professional: 5, attitude: 5, response: 5, result: 5 },
              reviewText: '定位拆解非常彻底，当天拍板执行黑卡分层。'
            }
          }
        }),
        sessions: [
          {
            sessionId: 'SES-102',
            sessionNo: 2,
            title: '奢侈品成交话术植入与首场闭门私享会发售彩排',
            date: '2026-11-18 14:00',
            mode: '腾讯会议 + 1V1演练',
            participants: '岩姐、李总',
            diagnosis: '顾问报高价时心理发虚，习惯性主动打折。',
            solution: '导入 3 阶奢侈品价值锚定话术与黑卡权益拆解。',
            consultantNote: '团队次日即开出首单 2.98 万。',
            clientRating: 5,
            clientFeedback: '新话术极其管用，顾问们不再怯场！',
            clientFeedbackTime: '2026-11-20 19:30',
            consultantReply: '',
            consultantReplyTime: '',
            actionItems: [{ id: 'ACT-201', text: '6名顾问完成谈单话术通关录音', done: true, feedback: '全员通关' }]
          }
        ],
        deliverables: [
          { delivId: 'DEL-101', stage: '03 全案输出', title: '《轻医美高客单黑卡产品全案》', fileType: 'PPT / 全案', deliverTime: '2026-11-15', status: '已确认验收', summary: '含三阶黑卡定价与沙龙发售脚本' }
        ]
      },
      {
        id: 'ZY2026111501',
        tenantId: 'tenant_finance',
        name: '刘总',
        phone: '13700000001',
        industry: '跨境电商（年营收2亿）',
        problem: '长期个人卡收款面临金税四期补税预警，融资尽调被否。',
        type: '高管股权激励与集团税务筹划全案',
        totalPrice: 168000,
        paidAmount: 168000,
        status: '服务进行中',
        currentStep: 3,
        stepName: '03 全案输出',
        consultant: '周远山 · 卓远财税战略',
        createTime: '2026-11-15 10:00',
        updateTime: '2026-11-26 16:20',
        metrics: {
          ticketBefore: '税负 31%',
          ticketAfter: '税负 11.8%',
          marginBefore: '净利 6%',
          marginAfter: '净利 17%',
          revenueBefore: '个人卡流水2亿',
          revenueAfter: '全链路阳光化',
          conversionBefore: '尽调未通过',
          conversionAfter: '已获A轮TS',
          highlightSummary: '完成双层控股合规架构搭建，预计年度合规节税 860 万元。'
        },
        campPipeline: WF.createInitialCampPipeline({
          pipe_01: { status: 'done' }, pipe_02: { status: 'done' }, pipe_03: { status: 'done' },
          pipe_04: { status: 'done' }, pipe_05: { status: 'done' }, pipe_06: { status: 'done' },
          pipe_07: { status: 'done' }, pipe_08: { status: 'in_progress' }
        }),
        cockpitProgress: WF.createInitialCockpitProgress({
          doneIds: ['t_01_01', 't_01_02', 't_01_03', 't_02_01', 't_02_02'],
          activeIds: ['t_02_03']
        }),
        sessions: [
          {
            sessionId: 'SES-F1',
            sessionNo: 1,
            title: '历史资金流穿透体检与三层股权架构推演',
            date: '2026-11-16 14:00',
            mode: '线下闭门会议',
            participants: '周远山、刘总、财务总监',
            diagnosis: '公私账户混同，家族资产与公司债务未隔离。',
            solution: '搭建香港控股 + 境内研发主体双层合规架构。',
            consultantNote: '本周内归集近三年银行流水。',
            clientRating: 0,
            clientFeedback: '',
            clientFeedbackTime: '',
            consultantReply: '',
            consultantReplyTime: '',
            actionItems: [{ id: 'ACT-F1', text: '归集近三年公私银行流水', done: false, feedback: '' }]
          }
        ],
        deliverables: []
      },
      {
        id: 'DF2026111802',
        tenantId: 'tenant_aesthetics',
        name: '周院长',
        phone: '13700000002',
        industry: '高端生活美容会所',
        problem: '依赖 99 元团购引流，月流水 18 万濒临亏损。',
        type: '名媛闭门私享品鉴会驻店操盘',
        totalPrice: 98000,
        paidAmount: 98000,
        status: '服务进行中',
        currentStep: 4,
        stepName: '04 陪跑落地',
        consultant: '苏婉清 · 东方奢美增长院',
        createTime: '2026-11-18 14:00',
        updateTime: '2026-11-27 11:00',
        metrics: {
          ticketBefore: '¥99',
          ticketAfter: '¥68,000',
          marginBefore: '12%',
          marginAfter: '75%',
          revenueBefore: '18万/月',
          revenueAfter: '186万/两天',
          conversionBefore: '2%',
          conversionAfter: '73%',
          highlightSummary: '26位老客茶会现场成交 19 单 6.8 万黑卡，两天收现 186 万元。'
        },
        campPipeline: WF.createInitialCampPipeline({
          pipe_01: { status: 'done' }, pipe_02: { status: 'done' }, pipe_03: { status: 'done' },
          pipe_04: { status: 'done' }, pipe_05: { status: 'done' }, pipe_06: { status: 'done' }
        }),
        cockpitProgress: WF.createInitialCockpitProgress({
          doneIds: ['t_01_01', 't_01_02', 't_01_03', 't_01_04', 't_01_05', 't_02_01', 't_02_02', 't_02_03'],
          activeIds: ['t_02_04']
        }),
        sessions: [],
        deliverables: []
      }
    ];

    const staffUsers = [
      { id: 'STF-YJ1', tenantId: 'tenant_yanjie', username: 'yj_lin', name: '林助教', title: '岩姐咨询 · 资深交付助教', password: '6666', status: 'active', createTime: '2026-11-02' }
    ];

    const clientPasswords = {
      '13888888899': '888899',
      '13700000001': '000001',
      '13700000002': '000002'
    };

    const visitors = [
      { tenantId: 'tenant_yanjie', openid: 'oDemo_1', shortId: '9A2F', viewerName: '张总 · 轻医美机构', viewerRole: 'guest', viewCount: 5, shareCount: 2, wechatClickCount: 1, phoneClickCount: 0, lastVisitTime: '2026-11-29 14:20' },
      { tenantId: 'tenant_finance', openid: 'oDemo_2', shortId: '4B8C', viewerName: '孙总 · 外贸创始人', viewerRole: 'guest', viewCount: 3, shareCount: 1, wechatClickCount: 1, phoneClickCount: 1, lastVisitTime: '2026-11-29 10:15' }
    ];

    return { tenants, projects, staffUsers, clientPasswords, visitors, invites: buildSeedInvites() };
  }

  function buildSeedInvites() {
    return [
      {
        code: 'INV2026DEMO',
        salesName: '林销售',
        salesPhone: '',
        brandTitle: '臻言咨询',
        productTitle: 'CEO驾驶舱',
        plan: '标准独立品牌版',
        days: 365,
        presetKey: 'yanjie',
        maxUses: 5,
        usedCount: 0,
        status: 'active',
        usedRecords: [],
        createTime: nowStr(),
        expireAt: todayStr(30),
        createdBy: 'platform'
      }
    ];
  }

  function getDemoDb() {
    let db = storageGet(LS_DEMO_DB, null);
    if (!db || !Array.isArray(db.tenants) || !Array.isArray(db.projects)) {
      db = buildSeedDemoDb();
      storageSet(LS_DEMO_DB, db);
    }
    if (!Array.isArray(db.invites)) {
      db.invites = buildSeedInvites();
      storageSet(LS_DEMO_DB, db);
    }
    return db;
  }

  function saveDemoDb(db) {
    storageSet(LS_DEMO_DB, db);
  }

  function getCloudUrl() {
    const u = storageGet(LS_CLOUD_URL, '');
    return typeof u === 'string' ? u.trim() : '';
  }

  function setCloudUrl(url) {
    const clean = String(url || '').trim();
    if (clean) storageSet(LS_CLOUD_URL, clean);
    else storageRemove(LS_CLOUD_URL);
    return clean;
  }

  function isForceDemo() {
    return storageGet(LS_FORCE_DEMO, false) === true;
  }

  function setForceDemo(flag) {
    if (flag) storageSet(LS_FORCE_DEMO, true);
    else storageRemove(LS_FORCE_DEMO);
    return !!flag;
  }

  let localProxyInfo = {
    configured: false,
    appId: '',
    cloudEnv: '',
    functionName: 'consultApi',
    endpoint: '/api/cloud',
    cloudService: '',
    saasReady: false,
    mismatchReason: '',
    securityWarnings: null,
    publicBaseUrl: ''
  };

  async function detectLocalProxy() {
    if (!root.fetch) return localProxyInfo;
    try {
      const resp = await root.fetch('/api/proxy-status', { method: 'GET' });
      if (!resp.ok) return localProxyInfo;
      const json = await resp.json();
      if (json && json.ok) {
        localProxyInfo = {
          configured: !!json.configured,
          appId: json.appId || '',
          cloudEnv: json.cloudEnv || '',
          functionName: json.functionName || 'consultApi',
          endpoint: json.endpoint || '/api/cloud',
          cloudService: '',
          saasReady: false,
          mismatchReason: '',
          securityWarnings: null,
          publicBaseUrl: json.publicBaseUrl || ''
        };
        if (localProxyInfo.configured) {
          try {
            const hResp = await root.fetch(localProxyInfo.endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'pcHealth' })
            });
            const health = await hResp.json();
            if (health && health.ok && health.service === 'consultApi-saas') {
              localProxyInfo.saasReady = true;
              localProxyInfo.cloudService = health.service;
              localProxyInfo.mismatchReason = '';
              localProxyInfo.securityWarnings = health.securityWarnings || null;
            } else if (health && health.ok) {
              localProxyInfo.saasReady = false;
              localProxyInfo.cloudService = health.service || 'consultApi';
              localProxyInfo.mismatchReason =
                '检测到当前 .env.local 代理连接的是旧版单租户云函数（' +
                (health.service || 'consultApi') +
                '，AppID ' +
                (localProxyInfo.appId || '-') +
                ' / ' +
                (localProxyInfo.cloudEnv || '-') +
                '），尚未上传部署 dev_saas 多租户版 consultApi。已自动切回【本地多租户演示模式】，可直接用下方按钮登录体验。';
            } else {
              localProxyInfo.saasReady = false;
              localProxyInfo.mismatchReason =
                '本地云开发代理健康检查未通过（' +
                ((health && health.msg) || '请检查 .env.local 与云函数部署') +
                '），已自动切回【本地多租户演示模式】。';
            }
          } catch (healthErr) {
            localProxyInfo.saasReady = false;
            localProxyInfo.mismatchReason =
              '本地云开发代理健康检查未通过（' +
              ((healthErr && healthErr.message) || '请检查 .env.local 与云函数部署') +
              '），已自动切回【本地多租户演示模式】。';
          }
        }
      }
    } catch (e) {}
    return localProxyInfo;
  }

  function getEffectiveCloudUrl() {
    if (isForceDemo()) return '';
    const manual = getCloudUrl();
    if (manual) return manual;
    if (localProxyInfo.configured && localProxyInfo.saasReady) return localProxyInfo.endpoint || '/api/cloud';
    return '';
  }

  function isUsingLocalProxy() {
    return !isForceDemo() && !getCloudUrl() && !!localProxyInfo.configured && !!localProxyInfo.saasReady;
  }

  function getProxyInfo() {
    return { ...localProxyInfo };
  }

  function getMode() {
    return getEffectiveCloudUrl() ? 'cloud' : 'demo';
  }

  function getSession() {
    return storageGet(LS_SESSION, null);
  }

  function setSession(sess) {
    if (sess) storageSet(LS_SESSION, sess);
    else storageRemove(LS_SESSION);
  }

  function logout() {
    setSession(null);
  }

  async function callCloudHttp(action, payload = {}, requireAuth = true) {
    const url = getEffectiveCloudUrl();
    if (!url) throw new Error('未配置云开发连接地址');
    const headers = { 'Content-Type': 'application/json' };
    if (requireAuth) {
      const sess = getSession();
      if (!sess || !sess.token) throw new Error('未登录或登录失效');
      headers.Authorization = `Bearer ${sess.token}`;
    }
    const resp = await root.fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, ...payload })
    });
    const text = await resp.text();
    let json = null;
    try { json = JSON.parse(text); } catch (e) {
      throw new Error(`云函数返回非 JSON (${resp.status})`);
    }
    if (resp.status === 401) {
      setSession(null);
      const err = new Error((json && json.msg) || '登录已过期，请重新登录');
      err.code = 401;
      throw err;
    }
    if (!json || !json.ok) {
      throw new Error((json && json.msg) || `请求失败 (${resp.status})`);
    }
    return json;
  }

  async function testCloudHealth(urlToTest) {
    const targetUrl = String(urlToTest || getEffectiveCloudUrl()).trim();
    if (!targetUrl) return { ok: false, msg: '请先填入 HTTP 地址或配置 .env.local 代理' };
    try {
      const resp = await root.fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'pcHealth' })
      });
      const json = await resp.json();
      if (json && json.ok) {
        if (json.service !== 'consultApi-saas') {
          return {
            ok: false,
            legacyService: true,
            msg: '该云函数仍是旧版单租户 ' + (json.service || 'consultApi') + '，请先上传部署 dev_saas 分支的 cloudfunctions/consultApi 后再连接'
          };
        }
        return { ok: true, msg: `连接成功（${json.service || 'consultApi-saas'} · ${json.time || 'OK'}）` };
      }
      return { ok: false, msg: (json && json.msg) || '云端返回异常' };
    } catch (err) {
      return { ok: false, msg: err.message || '请求失败' };
    }
  }

  async function login(loginType, username, password) {
    const cleanType = loginType === 'platform' ? 'platform' : 'studio';
    const cleanUser = String(username || '').trim();
    const cleanPass = String(password || '').trim();
    if (!cleanPass) return { ok: false, msg: '请输入登录密码' };

    if (getMode() === 'cloud') {
      try {
        const res = await callCloudHttp('pcLogin', { loginType: cleanType, username: cleanUser, password: cleanPass }, false);
        const sess = { mode: 'cloud', token: res.token, user: res.user, tenant: res.tenant || null };
        setSession(sess);
        return { ok: true, session: sess };
      } catch (err) {
        return { ok: false, msg: err.message || '云端登录失败' };
      }
    }

    const db = getDemoDb();
    if (cleanType === 'platform') {
      if (cleanUser && cleanUser.toLowerCase() !== 'platform') return { ok: false, msg: '平台超管账号应为 platform' };
      if (cleanPass !== '9999') return { ok: false, msg: '平台口令错误（演示口令：9999）' };
      const user = { userId: 'PLATFORM-ROOT', username: 'platform', name: '臻言平台总控官', title: 'SaaS 平台超级管理员', role: 'platform', tenantId: '' };
      const sess = { mode: 'demo', token: 'demo_platform', user, tenant: null };
      setSession(sess);
      return { ok: true, session: sess };
    }

    if (!cleanUser) return { ok: false, msg: '请输入导师手机号或助教账号' };
    const t = db.tenants.find(x => x.ownerPhone === cleanUser);
    if (t) {
      if (t.password !== cleanPass) return { ok: false, msg: '工作室登录密码错误（演示密码：8888）' };
      const st = calcStatusInfo(t);
      if (!st.ok) return { ok: false, msg: `工作室【${t.studioName}】${st.label}` };
      const user = { userId: `OWNER-${t.tenantId}`, username: t.ownerPhone, name: t.mentorName, title: `${t.studioName} · 主理人`, role: 'tenant_owner', tenantId: t.tenantId };
      const sess = { mode: 'demo', token: 'demo_owner_' + t.tenantId, user, tenant: t };
      setSession(sess);
      return { ok: true, session: sess };
    }

    const staff = db.staffUsers.find(s => s.username.toLowerCase() === cleanUser.toLowerCase());
    if (!staff || staff.password !== cleanPass) return { ok: false, msg: '账号或密码不正确' };
    if (staff.status !== 'active') return { ok: false, msg: '助教账号已停用' };
    const stTenant = db.tenants.find(x => x.tenantId === staff.tenantId);
    const st = calcStatusInfo(stTenant);
    if (!st.ok) return { ok: false, msg: `所属工作室${st.label}` };
    const user = { userId: staff.id, username: staff.username, name: staff.name, title: staff.title, role: 'tenant_staff', tenantId: staff.tenantId };
    const sess = { mode: 'demo', token: 'demo_staff_' + staff.id, user, tenant: stTenant };
    setSession(sess);
    return { ok: true, session: sess };
  }

  async function loadPlatformOverview() {
    if (getMode() === 'cloud') return await callCloudHttp('pcPlatformOverview', {});
    const sess = getSession();
    if (!sess || !sess.user || sess.user.role !== 'platform') throw new Error('仅平台超管可访问');
    const db = getDemoDb();
    const enriched = db.tenants.map(t => {
      const own = db.projects.filter(p => p.tenantId === t.tenantId);
      return {
        ...t,
        password: '****',
        statusInfo: calcStatusInfo(t),
        projectCount: own.length,
        paidTotal: own.reduce((s, p) => s + (Number(p.paidAmount) || 0), 0),
        pendingReplies: own.reduce((s, p) => s + (p.sessions || []).filter(x => (x.clientFeedback || x.clientRating > 0) && !x.consultantReply).length, 0)
      };
    });
    return {
      ok: true,
      user: sess.user,
      tenants: enriched,
      totalProjects: db.projects.length,
      totalPaid: db.projects.reduce((s, p) => s + (Number(p.paidAmount) || 0), 0)
    };
  }

  async function createTenant(payload) {
    if (getMode() === 'cloud') return await callCloudHttp('pcCreateTenant', payload);
    const sess = getSession();
    if (!sess || sess.user.role !== 'platform') throw new Error('无权限');
    const db = getDemoDb();
    const studioName = String(payload.studioName || '').trim();
    const mentorName = String(payload.mentorName || '').trim();
    const ownerPhone = String(payload.ownerPhone || '').trim();
    const password = String(payload.password || '8888').trim();
    if (!studioName || !mentorName || !/^1\d{10}$/.test(ownerPhone) || password.length < 4) {
      throw new Error('请填写工作室名、导师名、11位手机号及至少4位密码');
    }
    if (db.tenants.some(t => t.ownerPhone === ownerPhone)) throw new Error('该手机号已开通工作室');
    const newT = {
      tenantId: 't_' + Date.now().toString(36),
      studioName,
      mentorName,
      ownerPhone,
      password,
      presetKey: payload.presetKey || 'yanjie',
      plan: payload.plan || '标准独立品牌版',
      status: 'active',
      createTime: todayStr(0),
      expireTime: todayStr(Number(payload.days) || 365),
      brandConfig: {
        navTitle: studioName,
        brandName: studioName.split('').join(' '),
        brandSubtitle: 'PRIVATE CONSULTING STUDIO',
        mission: '帮高成长客户突破客单价瓶颈，建立可复制成交系统',
        vision: '成为细分赛道最具信任势能的咨询工作室',
        philosophy: '所有行业都值得用奢侈品思维重做一遍',
        mentorName,
        mentorBadge: '严选入驻导师',
        mentorTitle: `${mentorName} · ${studioName}主理人`,
        wechat: 'zhenyan_advisory',
        phone: ownerPhone
      },
      brochureConfig: {
        title: `${studioName} · 机构简介与高客单操盘方案`,
        greeting: `Hello，欢迎了解${studioName}，由${mentorName}团队为您提供 1V1 深度陪跑。`
      }
    };
    db.tenants.push(newT);
    saveDemoDb(db);
    return { ok: true, tenant: newT };
  }

  async function renewTenant(tenantId, days = 365, plan = '标准独立品牌版') {
    if (getMode() === 'cloud') return await callCloudHttp('pcRenewTenant', { tenantId, days, plan });
    const db = getDemoDb();
    const t = db.tenants.find(x => x.tenantId === tenantId);
    if (!t) throw new Error('工作室不存在');
    t.expireTime = todayStr(days);
    t.plan = plan;
    t.status = 'active';
    saveDemoDb(db);
    return { ok: true, tenant: t };
  }

  async function toggleFreezeTenant(tenantId) {
    if (getMode() === 'cloud') return await callCloudHttp('pcToggleFreezeTenant', { tenantId });
    const db = getDemoDb();
    const t = db.tenants.find(x => x.tenantId === tenantId);
    if (!t) throw new Error('工作室不存在');
    t.status = t.status === 'frozen' ? 'active' : 'frozen';
    saveDemoDb(db);
    return { ok: true, tenant: t };
  }

  function resolveEffectiveDemoTenantId(targetTenantId) {
    const sess = getSession();
    if (!sess || !sess.user) throw new Error('未登录');
    if (sess.user.role === 'platform') return targetTenantId;
    if (targetTenantId && targetTenantId !== sess.user.tenantId) {
      throw new Error('越权拦截：工作室账号无法访问其他导师数据');
    }
    return sess.user.tenantId;
  }

  async function loadStudioDashboard(targetTenantId) {
    if (getMode() === 'cloud') {
      return await callCloudHttp('pcStudioDashboard', { targetTenantId });
    }
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    const tenant = db.tenants.find(t => t.tenantId === tid);
    if (!tenant) throw new Error('工作室不存在');
    const projects = db.projects.filter(p => p.tenantId === tid);
    const staffUsers = db.staffUsers.filter(s => s.tenantId === tid);
    const visitors = db.visitors.filter(v => v.tenantId === tid);
    const clientPasswords = {};
    projects.forEach(p => { clientPasswords[p.phone] = db.clientPasswords[p.phone] || p.phone.slice(-6); });
    let totalViews = 0; let totalShares = 0; let totalLeads = 0;
    visitors.forEach(v => {
      totalViews += Number(v.viewCount) || 0;
      totalShares += Number(v.shareCount) || 0;
      if ((v.wechatClickCount || 0) > 0 || (v.phoneClickCount || 0) > 0) totalLeads += 1;
    });
    return {
      ok: true,
      user: getSession().user,
      tenant,
      brandConfig: tenant.brandConfig || {},
      brochureConfig: tenant.brochureConfig || null,
      projects,
      staffUsers,
      clientPasswords,
      visitorStats: { totalVisitors: visitors.length, totalViews, totalShares, totalLeads },
      visitors
    };
  }

  async function createProject(targetTenantId, payload) {
    const campPipeline = WF.createInitialCampPipeline({ pipe_01: { status: 'done' }, pipe_02: { status: 'done' }, pipe_03: { status: 'done' }, pipe_04: { status: 'in_progress' } });
    const cockpitProgress = WF.createInitialCockpitProgress({ activeIds: ['t_01_01'] });
    if (getMode() === 'cloud') {
      return await callCloudHttp('pcCreateProject', { targetTenantId, ...payload, campPipeline, cockpitProgress });
    }
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    const tenant = db.tenants.find(t => t.tenantId === tid);
    const phone = String(payload.phone || '').trim();
    const name = String(payload.name || '').trim();
    const industry = String(payload.industry || '').trim();
    if (!name || !phone || !industry) throw new Error('请填写学员姓名、手机号与行业');
    const pass = String(payload.clientPassword || '').trim() || (phone.length >= 6 ? phone.slice(-6) : '123456');
    const newProj = {
      id: 'YY' + Date.now().toString().slice(-8),
      tenantId: tid,
      name,
      phone,
      industry,
      problem: String(payload.problem || '突破客单价瓶颈').trim(),
      type: String(payload.type || 'IP实战陪跑营 · 年度全案').trim(),
      totalPrice: 128000,
      paidAmount: 128000,
      status: '服务进行中',
      currentStep: 2,
      stepName: '02 深度问诊',
      consultant: `${tenant.mentorName} · ${tenant.studioName}`,
      createTime: nowStr(),
      updateTime: nowStr(),
      metrics: {
        ticketBefore: payload.ticketBefore || '待梳理', ticketAfter: '陪跑推进中',
        marginBefore: '待调研', marginAfter: '陪跑推进中',
        revenueBefore: '待梳理', revenueAfter: '陪跑推进中',
        conversionBefore: '待调研', conversionAfter: '陪跑推进中',
        highlightSummary: `${tenant.studioName}已完成建档，开启 12 板块交付。`
      },
      campPipeline,
      cockpitProgress,
      sessions: [{
        sessionId: 'SES-' + Date.now().toString().slice(-5), sessionNo: 1,
        title: 'IP实战陪跑营入营审定与商业梳理排期', date: nowStr(), mode: '线上预沟通',
        participants: `${tenant.mentorName}、${name}`, diagnosis: String(payload.problem || '定位梳理').trim(),
        solution: '完成入学准备与商业梳理表，准备首次 1V1 问诊。', consultantNote: 'PC端已建档。',
        clientRating: 0, clientFeedback: '', clientFeedbackTime: '', consultantReply: '', consultantReplyTime: '',
        actionItems: [{ id: 'ACT-1', text: '填写《个人品牌商业梳理（学员版）》', done: false, feedback: '' }]
      }],
      deliverables: []
    };
    db.projects.unshift(newProj);
    db.clientPasswords[phone] = pass;
    saveDemoDb(db);
    return { ok: true, project: newProj, assignedPassword: pass };
  }

  async function updateProject(targetTenantId, projectId, patch) {
    if (getMode() === 'cloud') return await callCloudHttp('pcUpdateProject', { targetTenantId, projectId, patch });
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    const idx = db.projects.findIndex(p => p.id === projectId && p.tenantId === tid);
    if (idx === -1) throw new Error('项目不存在或无权修改');
    const cur = { ...db.projects[idx], ...patch, updateTime: nowStr() };
    if (patch.currentStep !== undefined) {
      const st = WF.DELIVERY_STEPS.find(s => s.step === Number(patch.currentStep));
      if (st) {
        cur.currentStep = st.step;
        cur.stepName = `${st.code} ${st.title}`;
        if (!patch.status) cur.status = st.step === 5 ? '已交付结案' : '服务进行中';
      }
    }
    db.projects[idx] = cur;
    saveDemoDb(db);
    return { ok: true, project: cur };
  }

  async function deleteProject(tenantId, projectId) {
    if (getMode() === 'cloud') {
      return await callCloudHttp('pcDeleteProject', { tenantId, targetTenantId: tenantId, projectId });
    }
    const sess = getSession();
    const user = (sess && sess.user) || {};
    if (user.role !== 'platform' && user.role !== 'tenant_owner') {
      throw new Error('仅工作室主理人或平台管理员可删除学员档案');
    }
    const db = getDemoDb();
    const idx = db.projects.findIndex(p => {
      if (p.id !== projectId) return false;
      if (user.role === 'platform') return tenantId ? p.tenantId === tenantId : true;
      return p.tenantId === user.tenantId;
    });
    if (idx === -1) throw new Error('学员档案不存在或无权删除');
    const [target] = db.projects.splice(idx, 1);
    if (target && target.phone && !db.projects.some(p => p.phone === target.phone)) {
      delete db.clientPasswords[target.phone];
    }
    saveDemoDb(db);
    return { ok: true, deletedId: projectId };
  }

  async function addSession(targetTenantId, projectId, session) {
    if (getMode() === 'cloud') return await callCloudHttp('pcAddSession', { targetTenantId, projectId, session });
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    const proj = db.projects.find(p => p.id === projectId && p.tenantId === tid);
    if (!proj) throw new Error('项目不存在');
    const rawActions = String(session.actionsText || '').split(/[\n；;]/).map(s => s.trim()).filter(Boolean);
    const ses = {
      sessionId: 'SES-' + Date.now().toString().slice(-6),
      sessionNo: (proj.sessions || []).length + 1,
      title: session.title.trim(),
      date: (session.date || '').trim() || nowStr(),
      mode: (session.mode || '').trim() || '腾讯会议 1V1',
      participants: (session.participants || '').trim() || proj.name,
      diagnosis: session.diagnosis.trim(),
      solution: session.solution.trim(),
      consultantNote: (session.consultantNote || '').trim(),
      clientRating: 0, clientFeedback: '', clientFeedbackTime: '', consultantReply: '', consultantReplyTime: '',
      actionItems: (rawActions.length ? rawActions : ['按本次方案推进落地']).map((text, i) => ({ id: 'ACT-' + i + Date.now().toString().slice(-4), text, done: false, feedback: '' }))
    };
    if (!Array.isArray(proj.sessions)) proj.sessions = [];
    proj.sessions.unshift(ses);
    proj.updateTime = nowStr();
    saveDemoDb(db);
    return { ok: true, project: proj };
  }

  async function updateSession(targetTenantId, projectId, sessionId, session) {
    if (getMode() === 'cloud') return await callCloudHttp('pcUpdateSession', { targetTenantId, projectId, sessionId, session });
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    const proj = db.projects.find(p => p.id === projectId && p.tenantId === tid);
    if (!proj) throw new Error('项目不存在');
    const ses = (proj.sessions || []).find(s => s.sessionId === sessionId);
    if (!ses) throw new Error('场次不存在');
    ['title', 'date', 'mode', 'participants', 'diagnosis', 'solution', 'consultantNote'].forEach(k => {
      if (typeof session[k] === 'string' && (k === 'consultantNote' || session[k].trim())) ses[k] = session[k].trim();
    });
    if (typeof session.actionsText === 'string') {
      const raw = session.actionsText.split(/[\n；;]/).map(s => s.trim()).filter(Boolean);
      if (raw.length) {
        ses.actionItems = raw.map((txt, i) => (ses.actionItems || []).find(a => a.text === txt) || { id: 'ACT-' + i + Date.now().toString().slice(-4), text: txt, done: false, feedback: '' });
      }
    }
    proj.updateTime = nowStr();
    saveDemoDb(db);
    return { ok: true, project: proj };
  }

  async function replySession(targetTenantId, projectId, sessionId, replyText) {
    if (getMode() === 'cloud') return await callCloudHttp('pcReplySession', { targetTenantId, projectId, sessionId, replyText });
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    const proj = db.projects.find(p => p.id === projectId && p.tenantId === tid);
    if (!proj) throw new Error('项目不存在');
    const ses = (proj.sessions || []).find(s => s.sessionId === sessionId);
    if (!ses) throw new Error('场次不存在');
    ses.consultantReply = String(replyText || '').trim();
    ses.consultantReplyTime = nowStr();
    saveDemoDb(db);
    return { ok: true, project: proj };
  }

  async function addDeliverable(targetTenantId, projectId, deliverable) {
    if (getMode() === 'cloud') return await callCloudHttp('pcAddDeliverable', { targetTenantId, projectId, deliverable });
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    const proj = db.projects.find(p => p.id === projectId && p.tenantId === tid);
    if (!proj) throw new Error('项目不存在');
    const title = String(deliverable.title || '').trim();
    if (!Array.isArray(proj.deliverables)) proj.deliverables = [];
    proj.deliverables.unshift({
      delivId: 'DEL-' + Date.now().toString().slice(-6),
      stage: deliverable.stage || proj.stepName || '03 全案输出',
      title: title.startsWith('《') ? title : `《${title}》`,
      fileType: deliverable.fileType || 'PDF',
      fileName: deliverable.fileName || '',
      fileId: deliverable.fileId || '',
      fileSize: Number(deliverable.fileSize) || 0,
      fileUrl: deliverable.fileUrl || '',
      deliverTime: nowStr(),
      status: '待客户验收',
      summary: deliverable.summary || '定制交付文档'
    });
    saveDemoDb(db);
    return { ok: true, project: proj };
  }

  async function updateDeliverable(targetTenantId, projectId, delivId, patch) {
    if (getMode() === 'cloud') return await callCloudHttp('pcUpdateDeliverable', { targetTenantId, projectId, delivId, patch });
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    const proj = db.projects.find(p => p.id === projectId && p.tenantId === tid);
    if (!proj) throw new Error('项目不存在');
    const d = (proj.deliverables || []).find(x => x.delivId === delivId);
    if (!d) throw new Error('交付物不存在');
    Object.assign(d, patch);
    saveDemoDb(db);
    return { ok: true, project: proj };
  }

  async function saveStudioBrand(targetTenantId, brandPatch, brochurePatch) {
    if (getMode() === 'cloud') return await callCloudHttp('pcSaveStudioBrand', { targetTenantId, brandPatch, brochurePatch });
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    const t = db.tenants.find(x => x.tenantId === tid);
    if (!t) throw new Error('工作室不存在');
    t.brandConfig = { ...(t.brandConfig || {}), ...(brandPatch || {}) };
    if (t.brandConfig.navTitle) t.studioName = t.brandConfig.navTitle;
    if (t.brandConfig.mentorName) t.mentorName = t.brandConfig.mentorName;
    if (brochurePatch) t.brochureConfig = { ...(t.brochureConfig || {}), ...brochurePatch };
    saveDemoDb(db);
    return { ok: true, tenant: t, brandConfig: t.brandConfig, brochureConfig: t.brochureConfig };
  }

  async function manageStudioStaff(targetTenantId, op, payload = {}) {
    if (getMode() === 'cloud') return await callCloudHttp('pcManageStudioStaff', { targetTenantId, op, ...payload });
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    if (op === 'addStaff') {
      const username = String(payload.username || '').trim();
      const name = String(payload.name || '').trim();
      const password = String(payload.password || '').trim();
      if (username.length < 3 || !name || password.length < 4) throw new Error('账号、姓名或密码格式不正确');
      if (db.staffUsers.some(s => s.username.toLowerCase() === username.toLowerCase())) throw new Error('账号已存在');
      db.staffUsers.push({ id: 'STF-' + Date.now().toString(36), tenantId: tid, username, name, title: payload.title || '交付助教', password, status: 'active', createTime: todayStr(0) });
      saveDemoDb(db);
      return { ok: true, staffUsers: db.staffUsers.filter(s => s.tenantId === tid) };
    }
    if (op === 'toggleStaff') {
      const s = db.staffUsers.find(x => x.id === payload.id && x.tenantId === tid);
      if (!s) throw new Error('助教不存在');
      s.status = s.status === 'active' ? 'disabled' : 'active';
      saveDemoDb(db);
      return { ok: true, staffUsers: db.staffUsers.filter(x => x.tenantId === tid) };
    }
    if (op === 'deleteStaff') {
      db.staffUsers = db.staffUsers.filter(x => !(x.id === payload.id && x.tenantId === tid));
      saveDemoDb(db);
      return { ok: true, staffUsers: db.staffUsers.filter(x => x.tenantId === tid) };
    }
    if (op === 'resetClientPassword') {
      const phone = String(payload.phone || '').trim();
      if (!db.projects.some(p => p.tenantId === tid && p.phone === phone)) throw new Error('该手机号不属于当前工作室客户');
      const newPass = String(payload.newPassword || '').trim() || String(Math.floor(100000 + Math.random() * 900000));
      db.clientPasswords[phone] = newPass;
      saveDemoDb(db);
      return { ok: true, phone, password: newPass };
    }
    throw new Error('不支持的操作');
  }

  async function uploadDeliverableFile(targetTenantId, projectId, fileObj) {
    if (!fileObj) throw new Error('请选择要上传的文件');
    const sess = getSession();
    if (!sess || !sess.user) throw new Error('请先登录');
    const tid = resolveEffectiveDemoTenantId(targetTenantId);

    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('读取本地文件失败'));
      reader.readAsDataURL(fileObj);
    });

    const isCloud = getMode() === 'cloud';
    const headers = { 'Content-Type': 'application/json' };
    if (isCloud && sess.token) headers.Authorization = `Bearer ${sess.token}`;

    const resp = await root.fetch('/api/upload-deliverable', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        tenantId: tid,
        projectId,
        fileName: fileObj.name || 'deliverable.pdf',
        contentType: fileObj.type || 'application/octet-stream',
        base64,
        demoMode: !isCloud
      })
    });
    const json = await resp.json().catch(() => null);
    if (!resp.ok || !json || !json.ok) {
      throw new Error((json && json.msg) || `文件上传失败 (${resp.status})`);
    }
    return json;
  }

  async function getFileTempUrl(fileId) {
    if (!fileId) throw new Error('缺少云存储 fileId');
    if (getMode() === 'cloud') {
      return await callCloudHttp('pcGetFileTempUrl', { fileId });
    }
    throw new Error('演示模式下无云存储 fileId，请直接通过 fileUrl 打开');
  }

  async function generateWxacode(targetTenantId, options = {}) {
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const page = String(options.page || 'pages/index/index').replace(/^\/+/, '');
    const envVersion = options.envVersion || 'trial';
    const width = Number(options.width) || 430;
    if (getMode() === 'cloud') {
      return await callCloudHttp('pcGenerateWxacode', {
        targetTenantId: tid,
        tenantId: tid,
        page,
        envVersion,
        width
      });
    }
    // 演示模式返回模拟矢量预览图，明确标注需连接云开发才能手机微信扫码
    const label = `${page}?scene=${tid}`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 320 320"><rect width="320" height="320" rx="24" fill="#FAF7F1" stroke="#8D6238" stroke-width="3"/><circle cx="160" cy="140" r="88" fill="#FFFFFF" stroke="#8D6238" stroke-width="6" stroke-dasharray="10 6"/><circle cx="160" cy="140" r="56" fill="#F3E9DB"/><text x="160" y="134" text-anchor="middle" font-size="16" font-weight="700" fill="#8D6238">演示占位太阳码</text><text x="160" y="156" text-anchor="middle" font-size="11" fill="#6D5E50">连接云开发后可真机扫码</text><text x="160" y="264" text-anchor="middle" font-size="12" font-weight="600" fill="#2E2722">${label}</text><text x="160" y="286" text-anchor="middle" font-size="11" fill="#7A6F64">envVersion: ${envVersion}</text></svg>`;
    return {
      ok: true,
      demo: true,
      scene: tid,
      page,
      envVersion,
      base64: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
    };
  }

  // ==================== 销售邀请码：销售发码 → 导师扫码注册 → 自动开通工作室 ====================

  function getPublicBaseUrl() {
    const saved = storageGet(LS_PUBLIC_BASE_URL, '');
    if (typeof saved === 'string' && saved.trim()) return saved.trim().replace(/\/+$/, '');
    if (localProxyInfo.publicBaseUrl) return String(localProxyInfo.publicBaseUrl).replace(/\/+$/, '');
    return root.location && root.location.origin && root.location.origin !== 'null' ? root.location.origin : '';
  }

  function setPublicBaseUrl(url) {
    const clean = String(url || '').trim().replace(/\/+$/, '');
    if (clean) storageSet(LS_PUBLIC_BASE_URL, clean);
    else storageRemove(LS_PUBLIC_BASE_URL);
    return clean;
  }

  function buildInviteUrl(code) {
    return `${getPublicBaseUrl()}/invite.html?code=${encodeURIComponent(code)}`;
  }

  function evaluateInviteLocal(inv) {
    if (!inv) return { valid: false, reason: '邀请码不存在或已失效' };
    if (inv.status !== 'active') return { valid: false, reason: '该邀请码已被停用，请联系销售人员' };
    if (inv.expireAt && String(inv.expireAt) < todayStr(0)) return { valid: false, reason: '该邀请码已过期，请联系销售人员重新获取' };
    if ((Number(inv.usedCount) || 0) >= (Number(inv.maxUses) || 1)) return { valid: false, reason: '该邀请码已被使用或达到使用上限' };
    return { valid: true, reason: '' };
  }

  function requirePlatformDemo() {
    const sess = getSession();
    if (!sess || !sess.user || sess.user.role !== 'platform') throw new Error('仅平台超级管理员可管理销售邀请码');
  }

  async function listInvites() {
    if (getMode() === 'cloud') return await callCloudHttp('pcListInvites', {});
    requirePlatformDemo();
    const db = getDemoDb();
    const invites = db.invites.slice().sort((a, b) => String(b.createTime || '').localeCompare(String(a.createTime || '')));
    return { ok: true, invites };
  }

  async function createInvite(payload) {
    if (getMode() === 'cloud') return await callCloudHttp('pcCreateInvite', payload);
    requirePlatformDemo();
    const salesName = String(payload.salesName || '').trim();
    if (!salesName) throw new Error('请填写销售人员姓名');
    const db = getDemoDb();
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let code = 'INV';
    for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
    const invite = {
      code,
      salesName,
      salesPhone: String(payload.salesPhone || '').trim(),
      brandTitle: String(payload.brandTitle || '臻言咨询').trim() || '臻言咨询',
      productTitle: String(payload.productTitle || 'CEO驾驶舱').trim() || 'CEO驾驶舱',
      plan: String(payload.plan || '标准独立品牌版').trim() || '标准独立品牌版',
      days: Math.max(1, Math.floor(Number(payload.days) || 365)),
      presetKey: String(payload.presetKey || 'yanjie').trim() || 'yanjie',
      maxUses: Math.min(500, Math.max(1, Math.floor(Number(payload.maxUses) || 1))),
      usedCount: 0,
      status: 'active',
      usedRecords: [],
      createTime: nowStr(),
      expireAt: todayStr(Math.min(365, Math.max(1, Math.floor(Number(payload.expireDays) || 30)))),
      createdBy: 'platform'
    };
    db.invites.unshift(invite);
    saveDemoDb(db);
    return { ok: true, invite };
  }

  async function toggleInviteStatus(code) {
    if (getMode() === 'cloud') return await callCloudHttp('pcToggleInviteStatus', { code });
    requirePlatformDemo();
    const db = getDemoDb();
    const inv = db.invites.find(x => x.code === code);
    if (!inv) throw new Error('邀请码不存在');
    inv.status = inv.status === 'active' ? 'disabled' : 'active';
    saveDemoDb(db);
    return { ok: true, invite: inv };
  }

  async function deleteInvite(code) {
    if (getMode() === 'cloud') return await callCloudHttp('pcDeleteInvite', { code });
    requirePlatformDemo();
    const db = getDemoDb();
    const idx = db.invites.findIndex(x => x.code === code);
    if (idx === -1) throw new Error('邀请码不存在');
    db.invites.splice(idx, 1);
    saveDemoDb(db);
    return { ok: true, deletedCode: code };
  }

  async function getPublicInviteInfo(code) {
    const cleanCode = String(code || '').trim().toUpperCase();
    if (getMode() === 'cloud') {
      return await callCloudHttp('publicGetInviteInfo', { code: cleanCode }, false);
    }
    const db = getDemoDb();
    const inv = db.invites.find(x => x.code === cleanCode) || null;
    const check = evaluateInviteLocal(inv);
    return {
      ok: true,
      valid: check.valid,
      reason: check.reason,
      invite: inv ? {
        code: inv.code, brandTitle: inv.brandTitle, productTitle: inv.productTitle, salesName: inv.salesName,
        plan: inv.plan, days: inv.days, presetKey: inv.presetKey, maxUses: inv.maxUses, usedCount: inv.usedCount,
        expireAt: inv.expireAt, status: inv.status
      } : null
    };
  }

  async function registerByInvite(payload) {
    const cleanCode = String(payload.code || '').trim().toUpperCase();
    if (getMode() === 'cloud') {
      return await callCloudHttp('publicRegisterByInvite', { ...payload, code: cleanCode }, false);
    }
    const db = getDemoDb();
    const inv = db.invites.find(x => x.code === cleanCode) || null;
    const check = evaluateInviteLocal(inv);
    if (!check.valid) throw new Error(check.reason);
    const studioName = String(payload.studioName || '').trim();
    const mentorName = String(payload.mentorName || '').trim();
    const phone = String(payload.phone || '').trim();
    const password = String(payload.password || '').trim();
    if (!studioName) throw new Error('请填写工作室 / 机构名称');
    if (!mentorName) throw new Error('请填写首席导师姓名');
    if (!/^1\d{10}$/.test(phone)) throw new Error('请填写 11 位手机号作为登录账号');
    if (password.length < 4) throw new Error('登录密码至少 4 位');
    if (db.tenants.some(t => t.ownerPhone === phone)) throw new Error('该手机号已开通工作室，请直接前往驾驶舱登录');

    const tenantId = 't_' + Date.now().toString(36);
    const newTenant = {
      tenantId,
      studioName,
      mentorName,
      ownerPhone: phone,
      password,
      presetKey: String(payload.presetKey || inv.presetKey || 'yanjie').trim() || 'yanjie',
      plan: inv.plan,
      status: 'active',
      createTime: todayStr(0),
      expireTime: todayStr(Number(inv.days) || 365),
      invitedBy: { code: inv.code, salesName: inv.salesName, salesPhone: inv.salesPhone || '' },
      brandConfig: {
        navTitle: studioName,
        brandName: studioName.length <= 8 ? studioName.split('').join(' ') : studioName,
        brandSubtitle: 'PRIVATE CONSULTING STUDIO',
        mission: '帮高成长客户突破客单价瓶颈，建立可复制成交系统',
        vision: '成为细分赛道最具信任势能的咨询工作室',
        philosophy: '所有行业都值得用奢侈品思维重做一遍',
        mentorName,
        mentorBadge: '严选入驻导师',
        mentorTitle: `${mentorName} · ${studioName}主理人`,
        wechat: String(payload.wechat || '').trim() || 'zhenyan_advisory',
        phone
      },
      brochureConfig: {
        title: `${studioName} · 机构简介与高客单操盘方案`,
        greeting: `Hello，欢迎了解${studioName}，由${mentorName}团队为您提供 1V1 深度陪跑。`
      }
    };
    db.tenants.push(newTenant);
    inv.usedCount = (Number(inv.usedCount) || 0) + 1;
    inv.usedRecords = (inv.usedRecords || []).concat([{ tenantId, studioName, mentorName, ownerPhone: phone, registerTime: nowStr() }]);
    saveDemoDb(db);
    const safeTenant = { ...newTenant };
    delete safeTenant.password;
    return { ok: true, tenant: safeTenant, studioLoginAccount: phone, portalPath: '/pages/index/index?tenantId=' + tenantId };
  }

  function resetDemoDb() {
    const fresh = buildSeedDemoDb();
    saveDemoDb(fresh);
    return fresh;
  }

  return {
    getCloudUrl, setCloudUrl, isForceDemo, setForceDemo, detectLocalProxy, getEffectiveCloudUrl, isUsingLocalProxy, getProxyInfo,
    getMode, getSession, setSession, logout, testCloudHealth, login,
    loadPlatformOverview, createTenant, renewTenant, toggleFreezeTenant,
    loadStudioDashboard, createProject, updateProject, deleteProject, addSession, updateSession, replySession,
    addDeliverable, updateDeliverable, saveStudioBrand, manageStudioStaff,
    uploadDeliverableFile, getFileTempUrl, generateWxacode, resetDemoDb,
    getPublicBaseUrl, setPublicBaseUrl, buildInviteUrl,
    listInvites, createInvite, toggleInviteStatus, deleteInvite, getPublicInviteInfo, registerByInvite
  };
});
