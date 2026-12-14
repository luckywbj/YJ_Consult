// pc-web/js/api.js
// 果石空间 SaaS 平台双模适配器（CloudBase HTTP / 官方 API 代理 + 本地多租户演示模式）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./workflowTemplate'));
  } else {
    root.YZApi = factory(root.YZWorkflow);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (WF) {
  const root = typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : {});
  // 微信云开发（CloudBase 静态网站托管）上线配置：
  // 1. 填入云开发控制台 HTTP 访问服务绑定的 consultApi 地址（本地开发保持为空）
  // 2. 正式公网发布时将 PRODUCTION_MODE 改为 true（隐藏登录页演示按钮）
  const DEFAULT_CLOUD_HTTP_URL = 'https://cloud1-d7gf2c2g59cc2a156-1542619108.ap-shanghai.app.tcloudbase.com/consultApi';
  const PRODUCTION_MODE = true;


  const LS_CLOUD_URL = 'zy_saas_pc_cloud_url_v1';
  const LS_FORCE_DEMO = 'zy_saas_pc_force_demo_v1';
  const LS_SESSION_LEGACY = 'zy_saas_pc_session_v1';
  const LS_SESSION_STUDIO = 'zy_saas_pc_session_studio_v1';
  const LS_SESSION_PLATFORM = 'zy_saas_pc_session_platform_v1';
  const LS_DEMO_DB = 'zy_saas_pc_demo_db_v1';
  const LS_PUBLIC_BASE_URL = 'zy_saas_pc_public_base_url_v1';

  function getPortalScope() {
    if (root && root.__PORTAL_MODE__ === 'platform') return 'platform';
    if (root && root.location && /\/admin\.html(?:$|[?#])/i.test(String(root.location.pathname || ''))) return 'platform';
    return 'studio';
  }

  function getSessionKey() {
    return getPortalScope() === 'platform' ? LS_SESSION_PLATFORM : LS_SESSION_STUDIO;
  }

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
    if (!t) return { ok: false, stateKey: 'missing', label: '不存在', daysLeft: 0, isTrial: false, isArchived: false, isFrozen: false };
    const isTrial = t.isTrial === true || /体验|试用/.test(String(t.plan || ''));
    if (t.status === 'archived' || t.status === 'deleted') {
      return { ok: false, stateKey: 'archived', label: '已停用归档', daysLeft: 0, isTrial, isArchived: true, isFrozen: false };
    }
    if (t.status === 'frozen') {
      return { ok: false, stateKey: 'frozen', label: '已冻结', daysLeft: 0, isTrial, isArchived: false, isFrozen: true };
    }
    const today = new Date(todayStr(0).replace(/-/g, '/'));
    const exp = new Date(String(t.expireTime || '2027-01-01').replace(/-/g, '/'));
    const daysLeft = Math.ceil((exp - today) / 86400000);
    if (daysLeft < 0) {
      return { ok: false, stateKey: 'expired', label: isTrial ? '体验已到期' : '已到期', daysLeft: 0, isTrial, isArchived: false, isFrozen: false };
    }
    const label = isTrial
      ? `体验中 · 剩余 ${daysLeft} 天`
      : `${t.plan || '标准版'} · 剩余 ${daysLeft} 天`;
    return { ok: true, stateKey: isTrial ? 'trial' : 'active', label, daysLeft, isTrial, isArchived: false, isFrozen: false };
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
        productId: 'PROD-YJ-02',
        productName: '高客单商业操盘全案',
        ownerName: '岩姐',
        starLevel: 5,
        serviceStatus: 'active',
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
        id: 'YY2026110802',
        tenantId: 'tenant_yanjie',
        name: '周总',
        phone: '13888880012',
        industry: '新锐设计师女装品牌',
        problem: '希望将 999 元爆品往 2.98 万私董年度陪跑升级。',
        type: '引流课',
        productId: 'PROD-YJ-01',
        productName: '引流课',
        ownerName: '林助教',
        starLevel: 4,
        serviceStatus: 'completed',
        totalPrice: 9.9,
        paidAmount: 9.9,
        status: '已交付结案',
        currentStep: 5,
        stepName: '05 复盘迭代',
        consultant: '林助教 · 岩姐咨询',
        createTime: '2026-11-08 10:00',
        updateTime: '2026-11-24 19:00',
        metrics: {
          ticketBefore: '¥399',
          ticketAfter: '¥9,800',
          marginBefore: '32%',
          marginAfter: '65%',
          revenueBefore: '18万/月',
          revenueAfter: '76万/月',
          conversionBefore: '6%',
          conversionAfter: '29%',
          highlightSummary: '完成引流课学习与 1 次定位诊断后直接升单私教陪跑。'
        },
        campPipeline: WF.createInitialCampPipeline({
          pipe_01: { status: 'done' }, pipe_02: { status: 'done' }, pipe_03: { status: 'done' },
          pipe_04: { status: 'done' }, pipe_05: { status: 'done' }, pipe_06: { status: 'done' },
          pipe_07: { status: 'done' }, pipe_08: { status: 'done' }, pipe_09: { status: 'done' }, pipe_10: { status: 'done' }
        }),
        cockpitProgress: WF.createInitialCockpitProgress({
          doneIds: ['t_01_01', 't_01_02', 't_01_03', 't_01_04', 't_01_05']
        }),
        sessions: [],
        deliverables: []
      },
      {
        id: 'ZY2026111501',
        tenantId: 'tenant_finance',
        name: '刘总',
        phone: '13700000001',
        industry: '跨境电商（年营收2亿）',
        problem: '长期个人卡收款面临金税四期补税预警，融资尽调被否。',
        type: '高管股权激励与集团税务筹划全案',
        productId: 'PROD-FN-01',
        productName: '高管股权激励与集团税务筹划全案',
        ownerName: '周远山',
        starLevel: 5,
        serviceStatus: 'active',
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
        productId: 'PROD-AE-01',
        productName: '名媛闭门私享品鉴会驻店操盘',
        ownerName: '苏婉清',
        starLevel: 5,
        serviceStatus: 'active',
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
      '13888880012': '880012',
      '13700000001': '000001',
      '13700000002': '000002'
    };

    const visitors = [
      { tenantId: 'tenant_yanjie', openid: 'oDemo_1', shortId: '9A2F', viewerName: '张总 · 轻医美机构', viewerRole: 'guest', viewCount: 5, shareCount: 2, wechatClickCount: 1, phoneClickCount: 0, lastVisitTime: '2026-11-29 14:20' },
      { tenantId: 'tenant_finance', openid: 'oDemo_2', shortId: '4B8C', viewerName: '孙总 · 外贸创始人', viewerRole: 'guest', viewCount: 3, shareCount: 1, wechatClickCount: 1, phoneClickCount: 1, lastVisitTime: '2026-11-29 10:15' }
    ];

    tenants.forEach(t => {
      t.siteConfig = buildDefaultSiteConfig(t);
      t.caseTags = DEFAULT_CASE_TAGS.slice();
    });

    return {
      tenants,
      projects,
      staffUsers,
      clientPasswords,
      visitors,
      invites: buildSeedInvites(),
      products: buildSeedProducts(),
      circles: buildSeedCircles(),
      leadMagnets: buildSeedLeadMagnets(),
      dispatchLinks: buildSeedDispatchLinks(),
      homeworks: buildSeedHomeworks(),
      leadSubmissions: buildSeedLeadSubmissions(),
      libraryDocs: buildSeedLibraryDocs(),
      cases: buildSeedCases(),
      orders: buildSeedOrders()
    };
  }

  const DEFAULT_CASE_TAGS = ['高客单转型', 'IP变现', '黑卡发售', '团队复制', '私域成交'];

  function buildDefaultSiteConfig(tenant) {
    const b = (tenant && tenant.brandConfig) || {};
    const title = b.navTitle || (tenant && tenant.studioName) || '咨询工作室';
    return {
      enabled: true,
      navTitle: title,
      activeTheme: 'gold_luxury',
      shareCoverTitle: `${title} · 商业咨询与交付主页`,
      shareCoverDesc: b.philosophy || '所有行业都值得用奢侈品思维重做一遍',
      homeModules: {
        companyIntro: true,
        brochureBanner: true,
        serviceCompare: true,
        mentorCard: true,
        ctaBanner: true,
        featuredProducts: true,
        brandHonors: true
      },
      beforeItems: ['客单低', '很辛苦', '不赚钱'],
      afterItems: [
        { icon: 'car', title: '亿万营销', desc: '高客单的销售体系打造' },
        { icon: 'plane', title: '奢侈品全案', desc: '10倍利润商业模式操盘' },
        { icon: 'bell', title: '战略股东', desc: '千万级组织搭建和运作' }
      ],
      ctaBanner: {
        main: '打破低客单内卷，重构你的商业底盘',
        sub: '仅限创始人 / 转型期企业主 / 高净值IP申请',
        btnText: '预约 1V1 深度问诊'
      },
      mineConfig: {
        authTitle: '当前权限：未登录访客',
        authDesc: '为保护客户商业机密，登录后方可查阅专属咨询过程与交付方案',
        clientBtnText: '客户账号登录',
        adminBtnText: '导师工作室登录',
        orderLinkText: '尚未立项？前往「服务」页在线下单 ›',
        showStudioStrip: true,
        showProfileCard: true,
        showPlatformEntries: true,
        showFaq: true,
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
      honors: [
        '高客单商业操盘认证导师机构',
        '年度行业实战陪跑标杆案例库',
        '12大驾驶舱标准化交付体系认证'
      ],
      compareRows: [
        { dim: '服务模式', normal: '纯录播听课，缺乏落地监督', ours: '1V1 深度问诊 + 12大板块陪跑交付' },
        { dim: '成果留档', normal: '聊天记录零散，无法复盘', ours: '专属交付驾驶舱 + 战果指标量化对比' },
        { dim: '客单提升', normal: '依赖低价内卷获客', ours: '高定产品重构 + 私享发售脚本落地' }
      ],
      casesConfig: {
        tabTitle: '案例',
        featuredClientTitle: '优秀学员',
        successCaseTitle: '成功案例',
        excellentCaseIds: []
      },
      learnConfig: {
        tabTitle: '学习',
        study: {
          moduleTitle: '我的学习',
          recommendTitle: '为你推荐',
          hallBtnText: '进入产品大厅'
        },
        circle: {
          moduleTitle: '我的圈子',
          recommendTitle: '为你推荐',
          centerBtnText: '前往圈子中心'
        }
      },
      tabConfig: { home: true, cases: true, learn: true, mine: true }
    };
  }

  function buildSeedProducts() {
    return [
      {
        id: 'PROD-YJ-01',
        tenantId: 'tenant_yanjie',
        name: '引流课',
        price: 9.9,
        originalPrice: 199,
        category: '引流课',
        isPublic: true,
        allowTrial: false,
        status: 'online',
        isLeadMagnet: true,
        summary: '3节破冰认知课，帮助实体/IP创始人跳出低价内卷，梳理高客单产品雏形。',
        unlockMode: 'free',
        stages: [
          {
            id: 'STG-YJ-1',
            title: '阶段一：认知破局与高客单定位',
            nodes: [
              { id: 'NOD-YJ-1', title: '1.1 为什么所有行业都值得用奢侈品思维重做', type: '视频课', duration: '25分钟', content: '拆解低价内卷困局，对比奢品服务溢价逻辑。', homeworkPrompt: '列出当前机构最核心的 3 类高净值客户画像。', attachmentHint: '高客单溢价自检表.pdf' },
              { id: 'NOD-YJ-2', title: '1.2 设计你的第一款 2.98 万高定核心产品', type: '图文SOP', duration: '35分钟', content: '按交付结果与稀缺权益重构产品矩阵，拉出入门-主力-黑卡三阶定价。', homeworkPrompt: '输出 1 页三阶报价单草稿。', attachmentHint: '三阶黑卡定价模板.xlsx' }
            ]
          },
          {
            id: 'STG-YJ-2',
            title: '阶段二：私域首单成交演练',
            nodes: [
              { id: 'NOD-YJ-3', title: '2.1 1V1 诊断发问与不打折成交脚本', type: '作业打卡', duration: '40分钟', content: '掌握 5 个深度探需问题，避免顾问盲目报价与主动降价。', homeworkPrompt: '录制一段 3 分钟产品价值锚定语音。', attachmentHint: '' }
            ]
          }
        ],
        createTime: '2026-11-05 10:00',
        updateTime: '2026-11-28 16:00'
      },
      {
        id: 'PROD-YJ-02',
        tenantId: 'tenant_yanjie',
        name: '高客单商业操盘全案',
        price: 128000,
        originalPrice: 168000,
        category: '陪跑全案',
        isPublic: true,
        allowTrial: true,
        status: 'online',
        isLeadMagnet: false,
        summary: '岩姐亲自领衔 12 大板块 42 节点深度陪跑，从产品重构、剧本沙盘到私享会发售驻场落地。',
        unlockMode: 'pass',
        stages: [
          {
            id: 'STG-YJ-201',
            title: '阶段一：商业顶层设计与产品阶梯',
            nodes: [
              { id: 'NOD-YJ-201', title: '01 资质初筛与业务底盘穿透审计', type: '1V1辅导', duration: '90分钟', content: '穿透核算现有客单、毛利、复购与转化漏斗，锁定利润增长卡点。', homeworkPrompt: '提交近 6 个月营收结构明细。', attachmentHint: '商业体检表.xlsx' },
              { id: 'NOD-YJ-202', title: '02 奢侈品级高客单黑卡产品包定案', type: '资料交付', duration: '120分钟', content: '交付完整黑卡权益表、稀缺准入门槛与年度服务节奏。', homeworkPrompt: '内部管理层对齐权益清单。', attachmentHint: '黑卡权益全案.pptx' }
            ]
          },
          {
            id: 'STG-YJ-202',
            title: '阶段二：闭门私享会与团队成交固化',
            nodes: [
              { id: 'NOD-YJ-203', title: '03 首场闭门私享沙龙发售彩排', type: '1V1辅导', duration: '120分钟', content: '现场剧本逐字逐句演练，把控开场破冰、痛点共振、成交逼单三个高潮。', homeworkPrompt: '完成 20 位高意向老客邀约清单。', attachmentHint: '沙龙发售逐字稿.docx' }
            ]
          }
        ],
        createTime: '2026-11-01 09:00',
        updateTime: '2026-11-29 12:00'
      },
      {
        id: 'PROD-YJ-03',
        tenantId: 'tenant_yanjie',
        name: '私享闭门沙龙复盘包',
        price: 1980,
        originalPrice: 3980,
        category: '咨询诊断',
        isPublic: false,
        allowTrial: false,
        status: 'offline',
        isLeadMagnet: false,
        summary: '内部老学员定向复购专题包，含 4 场真实百万沙龙复盘视频与逐字稿。',
        unlockMode: 'manual',
        stages: [
          {
            id: 'STG-YJ-301',
            title: '专题复盘实录',
            nodes: [
              { id: 'NOD-YJ-301', title: '单场 186 万品鉴会复盘逐字稿', type: '图文SOP', duration: '45分钟', content: '完整还原沙龙现场座次、讲师控场节奏与收款流程。', homeworkPrompt: '', attachmentHint: '' }
            ]
          }
        ],
        createTime: '2026-11-12 11:00',
        updateTime: '2026-11-20 15:00'
      },
      {
        id: 'PROD-FN-01',
        tenantId: 'tenant_finance',
        name: '高管股权激励与集团税务筹划全案',
        price: 168000,
        originalPrice: 198000,
        category: '陪跑全案',
        isPublic: true,
        allowTrial: false,
        status: 'online',
        isLeadMagnet: false,
        summary: '双层控股架构搭建、金税四期合规改造与股权激励落地全案。',
        unlockMode: 'manual',
        stages: [],
        createTime: '2026-11-05 10:00',
        updateTime: '2026-11-25 10:00'
      },
      {
        id: 'PROD-AE-01',
        tenantId: 'tenant_aesthetics',
        name: '名媛闭门私享品鉴会驻店操盘',
        price: 98000,
        originalPrice: 128000,
        category: '陪跑全案',
        isPublic: true,
        allowTrial: false,
        status: 'online',
        isLeadMagnet: false,
        summary: '高端生美/双美会所老客升单品鉴会驻店全流程陪跑。',
        unlockMode: 'free',
        stages: [],
        createTime: '2026-11-20 10:00',
        updateTime: '2026-11-27 10:00'
      }
    ];
  }

  function buildSeedCircles() {
    return [
      {
        id: 'CIR-YJ-01',
        tenantId: 'tenant_yanjie',
        name: '引流课',
        status: 'active',
        joinMode: 'product',
        productId: 'PROD-YJ-01',
        productName: '引流课',
        ownerName: '岩姐',
        isPublic: true,
        memberCount: 12,
        description: '《引流课》专属学习交流圈，购买后自动进圈打卡作业与提问。',
        posts: [
          { id: 'PST-101', author: '岩姐', content: '欢迎加入引流课实战圈！听完第一节课的老板，记得在下方提交你的高客单三阶产品思路，我来亲自点评。', pinned: true, createTime: '2026-11-26 09:30' },
          { id: 'PST-102', author: '周总 · 女装', content: '刚把 999 体验包重构成了 2.98 万私橱年卡，已经预约了两位老客周末试穿。', pinned: false, createTime: '2026-11-28 20:15' }
        ],
        postCount: 2,
        createTime: '2026-11-06 10:00',
        updateTime: '2026-11-28 20:15'
      },
      {
        id: 'CIR-YJ-02',
        tenantId: 'tenant_yanjie',
        name: '岩姐高客单私董圈',
        status: 'active',
        joinMode: 'product',
        productId: 'PROD-YJ-02',
        productName: '高客单商业操盘全案',
        ownerName: '岩姐',
        isPublic: false,
        memberCount: 28,
        description: '仅限全案陪跑签约创始人入驻，每周同步高客单发售战报与跨行业资源链接。',
        posts: [
          { id: 'PST-201', author: '岩姐', content: '本周五晚 20:00 闭门沙龙复盘会，李总分享如何一场茶会收现 7 单 2.98 万黑卡。', pinned: true, createTime: '2026-11-29 14:00' }
        ],
        postCount: 1,
        createTime: '2026-11-02 10:00',
        updateTime: '2026-11-29 14:00'
      },
      {
        id: 'CIR-FN-01',
        tenantId: 'tenant_finance',
        name: '卓远财税合规私董汇',
        status: 'active',
        joinMode: 'product',
        productId: 'PROD-FN-01',
        productName: '高管股权激励与集团税务筹划全案',
        ownerName: '周远山',
        isPublic: false,
        memberCount: 9,
        description: '签约企业家财税合规问答与政策速递圈。',
        posts: [],
        postCount: 0,
        createTime: '2026-11-10 10:00',
        updateTime: '2026-11-25 10:00'
      }
    ];
  }

  function buildSeedLibraryDocs() {
    return [
      {
        id: 'LIB-SEED-01',
        tenantId: 'tenant_yanjie',
        title: '高客单三阶黑卡报价模板',
        category: '表格工具',
        fileName: '高客单三阶黑卡报价模板.xlsx',
        fileExt: 'xlsx',
        fileSize: 48200,
        fileId: '',
        fileUrl: '',
        isPublic: true,
        summary: '可直接套用的入门-主力-黑卡三阶产品价格与权益拆解表。',
        uploadBy: '岩姐',
        createTime: '2026-12-08 10:00',
        updateTime: '2026-12-08 10:00'
      },
      {
        id: 'LIB-SEED-02',
        tenantId: 'tenant_yanjie',
        title: '奢侈品思维高客单成交SOP手册',
        category: '全案模板',
        fileName: '奢侈品思维高客单成交SOP手册.pdf',
        fileExt: 'pdf',
        fileSize: 312400,
        fileId: '',
        fileUrl: '',
        isPublic: true,
        summary: '含 1V1 深度探需 5 问、不打折价值锚定话术及沙龙逼单流程。',
        uploadBy: '岩姐',
        createTime: '2026-12-09 15:20',
        updateTime: '2026-12-09 15:20'
      }
    ];
  }

  function buildSeedHomeworks() {
    return [
      {
        id: 'HWK-SEED-01',
        tenantId: 'tenant_yanjie',
        productId: 'PROD-YJ-01',
        productName: '引流课',
        stageTitle: '阶段一：商业重构底层认知',
        nodeId: 'NOD-YJ-1',
        nodeTitle: '1.1 为什么所有行业都值得用奢侈品思维重做',
        authorName: '王总',
        authorPhone: '13911112222',
        content: '我们是本地高端皮肤管理中心，目前梳理出三类高净值客群：产后宝妈、企业高管太太、高频医美转化客。',
        status: 'submitted',
        reviewComment: '',
        reviewRating: 0,
        reviewedBy: '',
        reviewTime: '',
        createTime: '2026-12-10 14:20'
      },
      {
        id: 'HWK-SEED-02',
        tenantId: 'tenant_yanjie',
        productId: 'PROD-YJ-02',
        productName: '高客单商业操盘全案',
        stageTitle: '阶段一：商业顶层设计与产品阶梯',
        nodeId: 'NOD-YJ-201',
        nodeTitle: '01 资质初筛与业务底盘穿透审计',
        authorName: '李总',
        authorPhone: '13888888899',
        content: '近6个月总营收248万，其中老客复购占62%，但高客单黑卡占比仅11%。',
        status: 'reviewed',
        reviewComment: '复购底盘很稳！下一步把 9.8 万黑卡从年度护理升级成“形象+全年皮肤私董管家”，主推给前 20% 储值老客。',
        reviewRating: 5,
        reviewedBy: '岩姐',
        reviewTime: '2026-12-09 18:10',
        createTime: '2026-12-09 11:30'
      }
    ];
  }

  function buildSeedLeadSubmissions() {
    return [
      {
        id: 'SUB-SEED-01',
        tenantId: 'tenant_yanjie',
        leadMagnetId: 'LM-YJ-E1',
        leadMagnetTitle: '你的私域客单价溢价潜力测评',
        kind: 'evaluation',
        linkCode: 'LNK9B34',
        linkName: '小红书-客单溢价测评投放',
        channelPlatform: '小红书',
        channelOperator: '岩姐本尊',
        name: '陈女士',
        phone: '13900001234',
        wechat: 'chen_vip88',
        answers: [
          { questionId: 'Q-E1', title: '老客户年度复购占比是否超过 35%？', type: '单选', value: '35%-50%' },
          { questionId: 'Q-E2', title: '团队是否有明确的 3 阶以上产品价目表？', type: '单选', value: '只有1-2个主力品' },
          { questionId: 'Q-E3', title: '创始人是否能稳定输出行业观点或私域内容？', type: '单选', value: '每周稳定输出' }
        ],
        score: 76,
        level: '转型跃迁关键期',
        summary: '您已跑通初步获客与基础服务验证，当前最关键的破局点是重构高定产品矩阵与可复制交付 SOP。',
        advice: '专属评分基准：80-100分：极高溢价潜力；60-79分：具备升单基础。',
        createTime: '2026-12-10 16:45'
      }
    ];
  }

  function buildSeedLeadMagnets() {
    return [
      {
        id: 'LM-YJ-S1',
        tenantId: 'tenant_yanjie',
        kind: 'survey',
        title: '高客单IP商业瓶颈摸底问卷',
        subType: '线索采集问卷',
        folder: '公域投流问卷',
        status: 'published',
        description: '用于视频号/小红书私信引导客户填表，自动收集行业、月营收与核心卡点。',
        questions: [
          { id: 'Q-S1', title: '您目前所在的行业与主营业务是？', type: '填空', options: [] },
          { id: 'Q-S2', title: '当前主力产品的客单价区间？', type: '单选', options: ['1000元以下', '1000-5000元', '5000-29800元', '3万元以上'] },
          { id: 'Q-S3', title: '目前最迫切想解决的增长卡点？', type: '多选', options: ['低价团购不赚钱', '顾问不敢报高价', '老客升单率低', '缺少个人IP信任背书'] }
        ],
        scoringRule: '',
        submitCount: 86,
        leadCount: 34,
        createTime: '2026-11-10 09:00',
        updateTime: '2026-11-28 11:00'
      },
      {
        id: 'LM-YJ-E1',
        tenantId: 'tenant_yanjie',
        kind: 'evaluation',
        title: '你的私域客单价溢价潜力测评',
        subType: '商业诊断测评',
        folder: '高转化测评',
        status: 'published',
        description: '4道题快速测出机构从“卖项目”升级为“卖高定黑卡”的溢价空间。',
        questions: [
          { id: 'Q-E1', title: '老客户年度复购占比是否超过 35%？', type: '单选', options: ['超过50%', '35%-50%', '15%-35%', '15%以下'] },
          { id: 'Q-E2', title: '团队是否有明确的 3 阶以上产品价目表？', type: '单选', options: ['已有成熟阶梯报价', '只有1-2个主力品', '完全按项目零散报价'] },
          { id: 'Q-E3', title: '创始人是否能稳定输出行业观点或私域内容？', type: '单选', options: ['每周稳定输出', '偶尔发朋友圈', '几乎不露面'] }
        ],
        scoringRule: '80-100分：极高溢价潜力，适合直接设计 6.8万+ 黑卡产品；60-79分：具备升单基础，需先补齐产品阶梯与谈单脚本；60分以下：建议先从引流课重构前端入口。',
        submitCount: 142,
        leadCount: 59,
        createTime: '2026-11-14 14:00',
        updateTime: '2026-11-29 09:20'
      }
    ];
  }

  function buildSeedDispatchLinks() {
    return [
      {
        id: 'DL-YJ-01',
        tenantId: 'tenant_yanjie',
        code: 'LNK8A21',
        name: '视频号直播间-引流课转化链',
        targetType: 'course',
        targetId: 'PROD-YJ-01',
        targetTitle: '引流课',
        platform: '视频号',
        ipName: '岩姐本尊',
        matrixAccount: '岩姐商业操盘主号',
        operatorName: '林助教',
        enabled: true,
        clickCount: 318,
        leadCount: 47,
        createTime: '2026-11-18 12:00',
        updateTime: '2026-11-29 15:00'
      },
      {
        id: 'DL-YJ-02',
        tenantId: 'tenant_yanjie',
        code: 'LNK9B34',
        name: '小红书置顶笔记-溢价测评',
        targetType: 'evaluation',
        targetId: 'LM-YJ-E1',
        targetTitle: '你的私域客单价溢价潜力测评',
        platform: '小红书',
        ipName: '岩姐说奢品商业',
        matrixAccount: '小红书官方号02',
        operatorName: '林助教',
        enabled: true,
        clickCount: 204,
        leadCount: 59,
        createTime: '2026-11-21 16:00',
        updateTime: '2026-11-29 10:30'
      }
    ];
  }

  function buildSeedOrders() {
    return [
      {
        id: 'ORD-DEMO-01', orderNo: 'ZYO20261118001', tenantId: 't_ruizhi', projectId: 'YY2026001',
        buyerName: '林志远', buyerPhone: '13800138001', buyerIndustry: '高端家装设计',
        productId: 'PROD-RZ-01', productName: '高客单商业操盘全案（年度陪跑）',
        totalAmount: 128000, paidAmount: 128000, refundAmount: 0, status: 'paid',
        payChannel: '对公转账', source: 'offline', ownerName: '张老师',
        remark: '全款一次性到账，已开具电子收据', createTime: '2026-11-18 14:20', updateTime: '2026-11-18 14:20',
        payLogs: [{ amount: 128000, channel: '对公转账', time: '2026-11-18 14:20', operator: '张老师', note: '线下录单全款收齐' }]
      },
      {
        id: 'ORD-DEMO-02', orderNo: 'ZYO20261202002', tenantId: 't_ruizhi', projectId: 'YY2026001',
        buyerName: '林志远', buyerPhone: '13800138001', buyerIndustry: '高端家装设计',
        productId: 'PROD-RZ-02', productName: '私董会年度复训加餐包',
        totalAmount: 19800, paidAmount: 19800, refundAmount: 0, status: 'paid',
        payChannel: '微信支付', source: 'miniprogram', ownerName: '张老师',
        remark: '老学员复购第二单', createTime: '2026-12-02 10:05', updateTime: '2026-12-02 10:05',
        payLogs: [{ amount: 19800, channel: '微信支付', time: '2026-12-02 10:05', operator: '学员小程序下单', note: '下单支付' }]
      },
      {
        id: 'ORD-DEMO-03', orderNo: 'ZYO20261205003', tenantId: 't_ruizhi', projectId: 'YY2026002',
        buyerName: '陈美琪', buyerPhone: '13900139002', buyerIndustry: '医美轻奢机构',
        productId: 'PROD-RZ-01', productName: '高客单商业操盘全案（年度陪跑）',
        totalAmount: 98000, paidAmount: 30000, refundAmount: 0, status: 'partial',
        payChannel: '微信转账', source: 'offline', ownerName: '林助教',
        remark: '首期定金 3 万已付，余款 6.8 万约定下周打款', createTime: '2026-12-05 16:40', updateTime: '2026-12-05 16:40',
        payLogs: [{ amount: 30000, channel: '微信转账', time: '2026-12-05 16:40', operator: '林助教', note: '线下录单首笔定金' }]
      },
      {
        id: 'ORD-DEMO-04', orderNo: 'ZYO20261209004', tenantId: 't_ruizhi', projectId: '',
        buyerName: '周明轩', buyerPhone: '13700137008', buyerIndustry: '企业财税咨询',
        productId: 'PROD-RZ-02', productName: '1对1商业定位深度诊断（90分钟）',
        totalAmount: 6800, paidAmount: 0, refundAmount: 0, status: 'pending',
        payChannel: '微信转账', source: 'offline', ownerName: '张老师',
        remark: '学员已发转账截图，待财务核验到账后开通档案', createTime: '2026-12-09 09:30', updateTime: '2026-12-09 09:30',
        payLogs: []
      }
    ];
  }

  function buildSeedCases() {
    return [
      {
        id: 'CASE-YJ-01',
        tenantId: 'tenant_yanjie',
        nickname: '李总 · 轻医美连锁',
        industry: '高端私域美业',
        productId: 'PROD-YJ-02',
        productName: '高客单商业操盘全案',
        title: '从 ¥1,200 团购到单场沙龙成交 7 单 2.98 万黑卡',
        content: '原本门店极度依赖低价团购引流，到店升单率不到 5%。经岩姐团队重构三阶黑卡权益体系并导入奢品成交剧本后，首场闭门私享茶会现场成交 7 单 2.98 万、2 单 9.8 万黑卡，月营收从 42 万跃升至 215 万。',
        metricHighlight: '客单价 ¥1,200 → ¥29,800',
        tags: ['高客单转型', '黑卡发售'],
        status: 'approved',
        featuredOnSite: true,
        shortVideoScript: '【黄金3秒】还在卖几百块的引流卡？我带一家轻医美机构用1场茶会直接卖出7张2.98万黑卡！\n【痛点】之前全靠低价团购，客户来了只薅羊毛不升单。\n【解法】第一步砍掉无效低价SKU，第二步把老客拉进闭门私享会，第三步导入不打折的价值锚定话术。\n【结果】单月营收从42万做到215万。\n【引导】想拿同款三阶黑卡设计模板，评论区扣【黑卡】。',
        createTime: '2026-11-22 15:00',
        updateTime: '2026-11-28 18:00'
      },
      {
        id: 'CASE-YJ-02',
        tenantId: 'tenant_yanjie',
        nickname: '陈女士 · 高定服装工作室',
        industry: '设计师女装',
        productId: 'PROD-YJ-01',
        productName: '引流课',
        title: '学完引流课重构私橱年卡，7 天回款 8.6 万',
        content: '之前按单件卖成衣利润薄、库存重，学完引流课里的三阶定价方法后，推出限量 20 席的季度私橱定制会员，一周回款 8.6 万元。',
        metricHighlight: '7天回款 8.6 万',
        tags: ['IP变现', '私域成交'],
        status: 'pending',
        featuredOnSite: false,
        shortVideoScript: '',
        createTime: '2026-11-29 11:20',
        updateTime: '2026-11-29 11:20'
      }
    ];
  }

  function buildSeedInvites() {
    return [
      {
        code: 'INV2026DEMO',
        salesName: '林销售',
        salesPhone: '',
        brandTitle: '果石空间',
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
    let dirty = false;
    if (!db || !Array.isArray(db.tenants) || !Array.isArray(db.projects)) {
      db = buildSeedDemoDb();
      storageSet(LS_DEMO_DB, db);
      return db;
    }
    if (!Array.isArray(db.invites)) { db.invites = buildSeedInvites(); dirty = true; }
    if (!Array.isArray(db.products)) { db.products = buildSeedProducts(); dirty = true; }
    if (!Array.isArray(db.circles)) { db.circles = buildSeedCircles(); dirty = true; }
    if (!Array.isArray(db.leadMagnets)) { db.leadMagnets = buildSeedLeadMagnets(); dirty = true; }
    if (!Array.isArray(db.dispatchLinks)) { db.dispatchLinks = buildSeedDispatchLinks(); dirty = true; }
    if (!Array.isArray(db.homeworks)) { db.homeworks = buildSeedHomeworks(); dirty = true; }
    if (!Array.isArray(db.leadSubmissions)) { db.leadSubmissions = buildSeedLeadSubmissions(); dirty = true; }
    if (!Array.isArray(db.libraryDocs)) { db.libraryDocs = buildSeedLibraryDocs(); dirty = true; }
    if (!Array.isArray(db.cases)) { db.cases = buildSeedCases(); dirty = true; }
    if (!Array.isArray(db.orders)) { db.orders = buildSeedOrders(); dirty = true; }
    (db.tenants || []).forEach(t => {
      if (!t.siteConfig) { t.siteConfig = buildDefaultSiteConfig(t); dirty = true; }
      if (!Array.isArray(t.caseTags)) { t.caseTags = DEFAULT_CASE_TAGS.slice(); dirty = true; }
    });
    (db.projects || []).forEach(p => {
      if (!p.serviceStatus) {
        p.serviceStatus = Number(p.currentStep) === 5 || p.status === '已交付结案' ? 'completed' : 'active';
        dirty = true;
      }
      if (!p.productName) { p.productName = p.type || '高客单商业操盘全案'; dirty = true; }
      if (!p.ownerName) { p.ownerName = String(p.consultant || '').split('·')[0].trim() || '主理人'; dirty = true; }
      if (!p.starLevel) { p.starLevel = 5; dirty = true; }
    });
    if (dirty) storageSet(LS_DEMO_DB, db);
    return db;
  }

  function saveDemoDb(db) {
    storageSet(LS_DEMO_DB, db);
  }

  function getCloudUrl() {
    const u = storageGet(LS_CLOUD_URL, '');
    const saved = typeof u === 'string' ? u.trim() : '';
    return saved || DEFAULT_CLOUD_HTTP_URL;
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
    const scope = getPortalScope();
    const scoped = storageGet(getSessionKey(), null);
    if (scoped && scoped.token && scoped.user) return scoped;
    // 兼容平滑迁移：若旧单键存在且角色与当前入口一致，自动迁移到独立会话键
    const legacy = storageGet(LS_SESSION_LEGACY, null);
    if (legacy && legacy.token && legacy.user) {
      const isPlatformSess = legacy.user.role === 'platform';
      if ((scope === 'platform' && isPlatformSess) || (scope === 'studio' && !isPlatformSess)) {
        storageSet(getSessionKey(), legacy);
        return legacy;
      }
    }
    return null;
  }

  function setSession(sess) {
    const key = getSessionKey();
    if (sess) {
      storageSet(key, sess);
    } else {
      storageRemove(key);
      // 退出登录时仅清理同角色的旧会话键，避免误清另一端登录态
      const legacy = storageGet(LS_SESSION_LEGACY, null);
      if (legacy && legacy.user) {
        const scope = getPortalScope();
        const isPlatformSess = legacy.user.role === 'platform';
        if ((scope === 'platform' && isPlatformSess) || (scope === 'studio' && !isPlatformSess)) {
          storageRemove(LS_SESSION_LEGACY);
        }
      }
    }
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
      const err = new Error((json && json.msg) || `请求失败 (${resp.status})`);
      if (json && json.code) err.code = json.code;
      err.statusCode = resp.status;
      err.data = json;
      throw err;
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
      if (cleanPass !== '9999') return { ok: false, msg: '平台口令错误' };
      const user = { userId: 'PLATFORM-ROOT', username: 'platform', name: '果石空间总控官', title: 'SaaS 平台超级管理员', role: 'platform', tenantId: '' };
      const sess = { mode: 'demo', token: 'demo_platform', user, tenant: null };
      setSession(sess);
      return { ok: true, session: sess };
    }

    if (!cleanUser) return { ok: false, msg: '请输入导师手机号或助教账号' };
    const t = db.tenants.find(x => x.ownerPhone === cleanUser);
    if (t) {
      if (t.password !== cleanPass) return { ok: false, msg: '工作室登录密码错误' };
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
    const enrichedAll = db.tenants.map(t => {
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
    const tenants = enrichedAll.filter(t => !(t.statusInfo && t.statusInfo.isArchived));
    const archivedTenants = enrichedAll
      .filter(t => t.statusInfo && t.statusInfo.isArchived)
      .sort((a, b) => String(b.archivedAt || '').localeCompare(String(a.archivedAt || '')));
    const activeIds = new Set(tenants.map(t => t.tenantId));
    const activeProjects = db.projects.filter(p => activeIds.has(p.tenantId));
    const statusCounts = {
      all: tenants.length,
      trial: tenants.filter(t => t.statusInfo && t.statusInfo.stateKey === 'trial').length,
      active: tenants.filter(t => t.statusInfo && t.statusInfo.stateKey === 'active').length,
      expired: tenants.filter(t => t.statusInfo && t.statusInfo.stateKey === 'expired').length,
      frozen: tenants.filter(t => t.statusInfo && t.statusInfo.stateKey === 'frozen').length,
      archived: archivedTenants.length
    };
    return {
      ok: true,
      user: sess.user,
      tenants,
      archivedTenants,
      statusCounts,
      totalProjects: activeProjects.length,
      totalPaid: activeProjects.reduce((s, p) => s + (Number(p.paidAmount) || 0), 0),
      billingConfig: { ...DEFAULT_DEMO_BILLING, ...(db.billingConfig || {}) },
      upgradeOrders: Array.isArray(db.upgradeOrders) ? db.upgradeOrders : []
    };
  }

  async function loadPlatformMonitor(days = 30) {
    const validDays = [7, 30, 90].includes(Number(days)) ? Number(days) : 30;
    if (getMode() === 'cloud') {
      return await callCloudHttp('pcPlatformMonitor', { days: validDays });
    }
    const sess = getSession();
    if (!sess || !sess.user || sess.user.role !== 'platform') throw new Error('仅平台超管可访问');
    const db = getDemoDb();
    const normDate = (raw) => {
      if (!raw) return '';
      const m = String(raw).trim().match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
      return m ? `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}` : '';
    };
    const activeTenants = (db.tenants || []).filter(t => {
      const st = calcStatusInfo(t);
      return !(st && st.isArchived);
    });
    const activeIds = new Set(activeTenants.map(t => t.tenantId));
    const dateKeys = [];
    for (let i = validDays - 1; i >= 0; i -= 1) dateKeys.push(todayStr(-i));
    const startKey = dateKeys[0] || todayStr(0);
    const bucketMap = new Map();
    dateKeys.forEach(k => bucketMap.set(k, { date: k, revenue: 0, newProjects: 0, visits: 0, leads: 0, newTenants: 0 }));

    const allProjects = (db.projects || []).filter(p => p && activeIds.has(p.tenantId));
    const allOrders = (db.orders || []).filter(o => o && activeIds.has(o.tenantId));
    const allVisits = (db.visits || []).filter(v => v && activeIds.has(v.tenantId));
    const allLeads = (db.leadSubmissions || []).filter(l => l && activeIds.has(l.tenantId));
    const tenantsWithOrders = new Set(
      allOrders.filter(o => o && o.status !== 'cancelled').map(o => o.tenantId)
    );

    activeTenants.forEach(t => {
      const dk = normDate(t.createTime || t.createdAt);
      if (dk && bucketMap.has(dk)) bucketMap.get(dk).newTenants += 1;
    });
    allProjects.forEach(p => {
      const dk = normDate(p.createTime || p.startDate);
      if (dk && bucketMap.has(dk)) {
        bucketMap.get(dk).newProjects += 1;
        if (!tenantsWithOrders.has(p.tenantId)) bucketMap.get(dk).revenue += Math.max(0, Number(p.paidAmount) || 0);
      }
    });
    allOrders.forEach(o => {
      if (o.status === 'cancelled' || o.status === 'refunded') return;
      const paid = Math.max(0, Number(o.paidAmount !== undefined ? o.paidAmount : o.amount) || 0);
      const ref = Math.max(0, Number(o.refundAmount) || 0);
      const dk = normDate(o.paidAt || o.createTime);
      if (dk && bucketMap.has(dk)) bucketMap.get(dk).revenue += Math.max(0, paid - ref);
    });
    allVisits.forEach(v => {
      const dk = normDate(v.visitTime || v.createTime || v.time);
      if (dk && bucketMap.has(dk)) bucketMap.get(dk).visits += 1;
    });
    allLeads.forEach(l => {
      const dk = normDate(l.createTime || l.submitTime);
      if (dk && bucketMap.has(dk)) bucketMap.get(dk).leads += 1;
    });

    const storageRanking = [];
    const expiringAlerts = [];
    const studioActivityRanking = [];
    let totalUsedBytes = 0;
    let totalQuotaBytes = 0;
    let totalFileCount = 0;
    let storageWarningCount = 0;
    let storageCriticalCount = 0;
    let totalCumulativeRevenue = 0;
    let periodRevenueTotal = 0;
    let periodNewProjectsTotal = 0;
    let periodVisitsTotal = 0;
    let periodLeadsTotal = 0;

    activeTenants.forEach(t => {
      const tid = t.tenantId;
      const st = calcStatusInfo(t);
      const storage = computeDemoStorageUsage(db, tid);
      totalUsedBytes += storage.usedBytes;
      totalQuotaBytes += storage.quotaBytes;
      totalFileCount += storage.fileCount;
      if (storage.usagePercent >= 95) storageCriticalCount += 1;
      else if (storage.usagePercent >= 80) storageWarningCount += 1;

      storageRanking.push({
        tenantId: tid,
        studioName: t.studioName || tid,
        mentorName: t.mentorName || '',
        plan: t.plan || '',
        stateKey: st.stateKey,
        ...storage
      });

      const tProjects = allProjects.filter(p => p.tenantId === tid);
      const tOrders = allOrders.filter(o => o.tenantId === tid);
      const tVisits = allVisits.filter(v => v.tenantId === tid);
      const tLeads = allLeads.filter(l => l.tenantId === tid);

      const hasOrders = tenantsWithOrders.has(tid);
      let cumulativeRevenue = 0;
      let periodRevenue = 0;
      let periodNewProjects = 0;
      tProjects.forEach(p => {
        const amt = Math.max(0, Number(p.paidAmount) || 0);
        if (!hasOrders) cumulativeRevenue += amt;
        const dk = normDate(p.createTime || p.startDate);
        if (dk && dk >= startKey) {
          periodNewProjects += 1;
          if (!hasOrders) periodRevenue += amt;
        }
      });
      if (hasOrders) {
        tOrders.forEach(o => {
          if (!o || o.status === 'cancelled') return;
          const paid = Math.max(0, Number(o.paidAmount !== undefined ? o.paidAmount : o.amount) || 0);
          const ref = Math.max(0, Number(o.refundAmount) || 0);
          const netPaid = Math.max(0, paid - ref);
          cumulativeRevenue += netPaid;
          if (o.status !== 'refunded') {
            const dk = normDate(o.paidAt || o.createTime);
            if (dk && dk >= startKey) periodRevenue += netPaid;
          }
        });
      }
      const periodVisits = tVisits.filter(v => { const dk = normDate(v.visitTime || v.createTime || v.time); return dk && dk >= startKey; }).length;
      const periodLeads = tLeads.filter(l => { const dk = normDate(l.createTime || l.submitTime); return dk && dk >= startKey; }).length;
      const pendingReplies = tProjects.reduce((s, p) => s + (p.sessions || []).filter(x => (x.clientFeedback || x.clientRating > 0) && !x.consultantReply).length, 0);

      totalCumulativeRevenue += cumulativeRevenue;
      periodRevenueTotal += periodRevenue;
      periodNewProjectsTotal += periodNewProjects;
      periodVisitsTotal += periodVisits;
      periodLeadsTotal += periodLeads;

      studioActivityRanking.push({
        tenantId: tid,
        studioName: t.studioName || tid,
        mentorName: t.mentorName || '',
        ownerPhone: t.ownerPhone || '',
        plan: t.plan || '',
        stateKey: st.stateKey,
        daysLeft: st.daysLeft,
        projectCount: tProjects.length,
        periodNewProjects,
        periodRevenue,
        cumulativeRevenue,
        periodVisits,
        periodLeads,
        pendingReplies,
        usedBytes: storage.usedBytes,
        usagePercent: storage.usagePercent
      });

      if (st.stateKey === 'expired' || ((st.stateKey === 'trial' || st.stateKey === 'active') && st.daysLeft <= 14)) {
        let urgency = 'notice';
        let urgencyOrder = 3;
        if (st.stateKey === 'expired') { urgency = 'expired'; urgencyOrder = 0; }
        else if (st.daysLeft <= 3) { urgency = 'critical'; urgencyOrder = 1; }
        else if (st.daysLeft <= 7) { urgency = 'warning'; urgencyOrder = 2; }
        expiringAlerts.push({
          tenantId: tid,
          studioName: t.studioName || tid,
          mentorName: t.mentorName || '',
          ownerPhone: t.ownerPhone || '',
          plan: t.plan || '',
          expireTime: t.expireTime || '',
          daysLeft: st.stateKey === 'expired' ? -1 : st.daysLeft,
          stateKey: st.stateKey,
          isTrial: !!st.isTrial,
          urgency,
          urgencyOrder,
          projectCount: tProjects.length,
          cumulativeRevenue
        });
      }
    });

    storageRanking.sort((a, b) => (b.usedBytes - a.usedBytes) || (b.fileCount - a.fileCount));
    expiringAlerts.sort((a, b) => (a.urgencyOrder - b.urgencyOrder) || (a.daysLeft - b.daysLeft));
    studioActivityRanking.sort((a, b) => (b.periodRevenue - a.periodRevenue) || (b.periodVisits - a.periodVisits) || (b.cumulativeRevenue - a.cumulativeRevenue));

    const periodErrors = (Array.isArray(db.apiErrors) ? db.apiErrors : [])
      .filter(e => { const dk = normDate(e && e.createTime); return dk && dk >= startKey; })
      .sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0));
    const errMap = new Map();
    let error5xxCount = 0;
    let error4xxCount = 0;
    periodErrors.forEach(e => {
      const sc = Number(e.statusCode) || 500;
      if (sc >= 500) error5xxCount += 1;
      else error4xxCount += 1;
      const act = String(e.action || 'unknown');
      if (!errMap.has(act)) errMap.set(act, { action: act, totalCount: 0, count5xx: 0, count4xx: 0, lastTime: e.createTime || '', lastMsg: e.msg || '', lastStatusCode: sc });
      const row = errMap.get(act);
      row.totalCount += 1;
      if (sc >= 500) row.count5xx += 1;
      else row.count4xx += 1;
    });
    const periodAudits = (Array.isArray(db.auditLogs) ? db.auditLogs : [])
      .filter(a => { const dk = normDate(a && a.createTime); return dk && dk >= startKey; })
      .sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0));

    return {
      ok: true,
      days: validDays,
      generatedAt: nowStr(),
      summary: {
        activeTenantCount: activeTenants.length,
        totalUsedBytes,
        totalQuotaBytes,
        overallStoragePercent: totalQuotaBytes > 0 ? Math.min(100, Math.round((totalUsedBytes / totalQuotaBytes) * 1000) / 10) : 0,
        totalFileCount,
        storageWarningCount,
        storageCriticalCount,
        expiringTotalCount: expiringAlerts.length,
        expiredCount: expiringAlerts.filter(a => a.urgency === 'expired').length,
        urgent7dCount: expiringAlerts.filter(a => a.urgency === 'critical' || a.urgency === 'warning').length,
        periodRevenueTotal,
        totalCumulativeRevenue,
        periodNewProjectsTotal,
        periodVisitsTotal,
        periodLeadsTotal,
        pendingUpgradeOrders: (db.upgradeOrders || []).filter(o => o && o.status === 'pending').length,
        periodErrorCount: periodErrors.length,
        error5xxCount,
        error4xxCount,
        periodAuditCount: periodAudits.length
      },
      expiringAlerts,
      storageRanking,
      trend: dateKeys.map(k => bucketMap.get(k)),
      studioActivityRanking,
      opsMonitor: {
        periodErrorCount: periodErrors.length,
        error5xxCount,
        error4xxCount,
        periodAuditCount: periodAudits.length,
        errorByAction: Array.from(errMap.values()).sort((a, b) => (b.count5xx - a.count5xx) || (b.totalCount - a.totalCount)).slice(0, 12),
        recentErrors: periodErrors.slice(0, 25),
        recentAudits: periodAudits.slice(0, 40)
      }
    };
  }

  async function updateTenantQuota(tenantId, quotaGb) {
    if (getMode() === 'cloud') {
      return await callCloudHttp('pcUpdateTenantQuota', { tenantId, quotaGb: Number(quotaGb) });
    }
    const sess = getSession();
    if (!sess || !sess.user || sess.user.role !== 'platform') throw new Error('仅平台超管可调整存储配额');
    const gb = Number(quotaGb);
    if (!Number.isFinite(gb) || gb < 1 || gb > 1024) throw new Error('存储配额需在 1GB ~ 1024GB 之间');
    const db = getDemoDb();
    const t = (db.tenants || []).find(x => x.tenantId === tenantId);
    if (!t) throw new Error('工作室不存在');
    const oldQuotaBytes = Number(t.storageQuotaBytes) > 0 ? Number(t.storageQuotaBytes) : DEFAULT_DEMO_STORAGE_QUOTA;
    const newQuotaBytes = Math.round(gb * 1024 * 1024 * 1024);
    t.storageQuotaBytes = newQuotaBytes;
    if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
    db.auditLogs.unshift({
      id: 'AUD-' + Date.now().toString(36),
      action: 'pcUpdateTenantQuota',
      actionLabel: '调整存储配额',
      category: 'tenant',
      tenantId: t.tenantId,
      studioName: t.studioName || t.tenantId,
      operatorRole: 'platform',
      operatorName: (sess.user && sess.user.name) || '平台超管',
      operatorUser: (sess.user && sess.user.username) || 'admin',
      targetId: t.tenantId,
      targetName: t.studioName || t.tenantId,
      detail: `${(oldQuotaBytes / (1024 * 1024 * 1024)).toFixed(1)} GB → ${gb} GB`,
      ok: true,
      statusCode: 200,
      createTime: nowStr(),
      ts: Date.now()
    });
    saveDemoDb(db);
    return { ok: true, tenant: t, oldQuotaBytes, newQuotaBytes };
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
    const isTrial = payload.isTrial === true || (payload.isTrial !== false && /体验|试用/.test(String(payload.plan || '')));
    const days = Math.max(1, Math.min(3650, Math.round(Number(payload.days) || (isTrial ? 14 : 365))));
    const newT = {
      tenantId: 't_' + Date.now().toString(36),
      studioName,
      mentorName,
      ownerPhone,
      password,
      presetKey: payload.presetKey || 'yanjie',
      plan: payload.plan || (isTrial ? '体验试用版' : '标准独立品牌版'),
      isTrial,
      trialDays: isTrial ? days : 0,
      status: 'active',
      createTime: todayStr(0),
      expireTime: todayStr(days),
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
        wechat: 'guoshi_space',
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

  async function renewTenant(tenantId, optsOrDays = 365, planArg = '标准独立品牌版') {
    const opts = (optsOrDays && typeof optsOrDays === 'object')
      ? optsOrDays
      : { mode: 'extend', days: Number(optsOrDays) || 365, plan: planArg };
    const payload = {
      tenantId,
      mode: opts.mode || (opts.expireDate ? 'exact' : 'extend'),
      days: opts.days,
      expireDate: opts.expireDate || '',
      plan: opts.plan || '',
      isTrial: opts.isTrial,
      amount: opts.amount,
      payChannel: opts.payChannel || '',
      remark: opts.remark || ''
    };
    if (getMode() === 'cloud') return await callCloudHttp('pcRenewTenant', payload);
    const db = getDemoDb();
    const t = db.tenants.find(x => x.tenantId === tenantId);
    if (!t) throw new Error('工作室不存在');
    const wasTrial = t.isTrial === true || /体验|试用/.test(String(t.plan || ''));
    const oldExpireTime = t.expireTime || todayStr(0);
    let newExpireTime = oldExpireTime;
    if (payload.mode === 'exact' && payload.expireDate) {
      newExpireTime = payload.expireDate;
    } else {
      const days = Math.max(1, Number(payload.days) || 365);
      const now = new Date();
      const cur = new Date(String(oldExpireTime).replace(/-/g, '/'));
      const base = (!Number.isNaN(cur.getTime()) && cur > now) ? cur : now;
      const target = new Date(base.getTime() + days * 86400000);
      const pad = n => String(n).padStart(2, '0');
      newExpireTime = `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`;
    }
    t.expireTime = newExpireTime;
    if (payload.isTrial === true) {
      t.isTrial = true;
      t.plan = payload.plan || '体验试用版';
    } else if (payload.isTrial === false) {
      t.isTrial = false;
      t.plan = (payload.plan && !/体验|试用/.test(payload.plan)) ? payload.plan : '标准独立品牌版';
    } else {
      if (payload.plan) t.plan = payload.plan;
      if (!/体验|试用/.test(String(t.plan || '')) && payload.mode === 'extend') t.isTrial = false;
    }
    t.status = 'active';
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const actionType = t.isTrial
      ? (payload.mode === 'exact' ? '体验调期' : '延长体验')
      : (wasTrial ? '体验转正' : (payload.mode === 'exact' ? '正式调期' : '正式续费'));
    const logEntry = {
      id: `ren_${Date.now()}`,
      createdAt: `${todayStr(0)} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
      operator: '平台超管',
      actionType,
      isTrial: t.isTrial === true,
      mode: payload.mode,
      days: payload.mode === 'exact' ? null : (Number(payload.days) || 365),
      oldExpireTime,
      newExpireTime,
      plan: t.plan || '',
      amount: (payload.amount === '' || payload.amount == null) ? null : Number(payload.amount),
      payChannel: payload.payChannel,
      remark: payload.remark
    };
    t.renewLogs = [logEntry, ...(Array.isArray(t.renewLogs) ? t.renewLogs : [])].slice(0, 50);
    saveDemoDb(db);
    return { ok: true, tenant: t, renewLog: logEntry };
  }

  async function toggleFreezeTenant(tenantId) {
    if (getMode() === 'cloud') return await callCloudHttp('pcToggleFreezeTenant', { tenantId });
    const db = getDemoDb();
    const t = db.tenants.find(x => x.tenantId === tenantId);
    if (!t) throw new Error('工作室不存在');
    if (t.status === 'archived' || t.status === 'deleted') throw new Error('该工作室已在回收站中，请先恢复');
    t.status = t.status === 'frozen' ? 'active' : 'frozen';
    saveDemoDb(db);
    return { ok: true, tenant: t };
  }

  async function archiveTenant(tenantId, reason = '') {
    if (getMode() === 'cloud') return await callCloudHttp('pcArchiveTenant', { tenantId, reason });
    const db = getDemoDb();
    const t = db.tenants.find(x => x.tenantId === tenantId);
    if (!t) throw new Error('工作室不存在');
    t.previousStatus = t.status === 'frozen' ? 'frozen' : 'active';
    t.status = 'archived';
    t.archivedAt = nowStr();
    t.archivedBy = '平台超管';
    t.archiveReason = String(reason || '').trim() || '合作终止 / 停用归档';
    saveDemoDb(db);
    return { ok: true, tenant: t };
  }

  async function restoreTenant(tenantId) {
    if (getMode() === 'cloud') return await callCloudHttp('pcRestoreTenant', { tenantId });
    const db = getDemoDb();
    const t = db.tenants.find(x => x.tenantId === tenantId);
    if (!t) throw new Error('工作室不存在');
    t.status = t.previousStatus === 'frozen' ? 'frozen' : 'active';
    delete t.previousStatus;
    delete t.archivedAt;
    delete t.archivedBy;
    delete t.archiveReason;
    t.restoredAt = nowStr();
    saveDemoDb(db);
    return { ok: true, tenant: t };
  }

  async function purgeTenant(tenantId, confirmStudioName = '') {
    if (getMode() === 'cloud') return await callCloudHttp('pcPurgeTenant', { tenantId, confirmStudioName });
    const db = getDemoDb();
    const idx = db.tenants.findIndex(x => x.tenantId === tenantId);
    if (idx === -1) throw new Error('工作室不存在');
    const t = db.tenants[idx];
    if (t.status !== 'archived' && t.status !== 'deleted') throw new Error('仅允许清理已停用归档的工作室');
    if (String(confirmStudioName || '').trim() !== String(t.studioName || '').trim()) {
      throw new Error('工作室名称校验不一致，已取消清理');
    }
    const own = db.projects.filter(p => p.tenantId === tenantId);
    const ownOrders = (db.orders || []).filter(o => o.tenantId === tenantId);
    const paidTotal = own.reduce((s, p) => s + (Number(p.paidAmount) || 0), 0);
    const orderPaidTotal = ownOrders.reduce((s, o) => s + (Number(o.paidAmount) || 0), 0);
    if (own.length > 0 || paidTotal > 0 || ownOrders.length > 0 || orderPaidTotal > 0) {
      throw new Error(`该工作室存在 ${own.length} 位学员 / ${ownOrders.length} 笔订单 / ¥${Math.max(paidTotal, orderPaidTotal)} 业务数据，受留档保护禁止物理删除`);
    }
    db.tenants.splice(idx, 1);
    db.staffUsers = (db.staffUsers || []).filter(x => x.tenantId !== tenantId);
    db.orders = (db.orders || []).filter(x => x.tenantId !== tenantId);
    db.visitors = (db.visitors || []).filter(x => x.tenantId !== tenantId);
    db.products = (db.products || []).filter(x => x.tenantId !== tenantId);
    db.circles = (db.circles || []).filter(x => x.tenantId !== tenantId);
    db.leadMagnets = (db.leadMagnets || []).filter(x => x.tenantId !== tenantId);
    db.dispatchLinks = (db.dispatchLinks || []).filter(x => x.tenantId !== tenantId);
    db.homeworks = (db.homeworks || []).filter(x => x.tenantId !== tenantId);
    db.leadSubmissions = (db.leadSubmissions || []).filter(x => x.tenantId !== tenantId);
    db.libraryDocs = (db.libraryDocs || []).filter(x => x.tenantId !== tenantId);
    db.cases = (db.cases || []).filter(x => x.tenantId !== tenantId);
    db.upgradeOrders = (db.upgradeOrders || []).filter(x => x.tenantId !== tenantId);
    saveDemoDb(db);
    return { ok: true, purgedTenantId: tenantId };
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
    const products = (db.products || []).filter(x => x.tenantId === tid);
    const circles = (db.circles || []).filter(x => x.tenantId === tid);
    const leadMagnets = (db.leadMagnets || []).filter(x => x.tenantId === tid);
    const dispatchLinks = (db.dispatchLinks || []).filter(x => x.tenantId === tid);
    const homeworks = (db.homeworks || []).filter(x => x.tenantId === tid).slice().sort((a, b) => String(b.createTime || '').localeCompare(String(a.createTime || '')));
    const leadSubmissions = (db.leadSubmissions || []).filter(x => x.tenantId === tid).slice().sort((a, b) => String(b.createTime || '').localeCompare(String(a.createTime || '')));
    const libraryDocs = (db.libraryDocs || []).filter(x => x.tenantId === tid).slice().sort((a, b) => String(b.updateTime || b.createTime || '').localeCompare(String(a.updateTime || a.createTime || '')));
    const cases = (db.cases || []).filter(x => x.tenantId === tid);
    const orders = (db.orders || []).filter(x => x.tenantId === tid).slice().sort((a, b) => String(b.createTime || '').localeCompare(String(a.createTime || '')));
    const defaultSite = buildDefaultSiteConfig(tenant);
    const siteConfig = tenant.siteConfig ? {
      ...defaultSite,
      ...tenant.siteConfig,
      homeModules: { ...defaultSite.homeModules, ...(tenant.siteConfig.homeModules || {}) },
      tabConfig: { ...defaultSite.tabConfig, ...(tenant.siteConfig.tabConfig || {}) }
    } : defaultSite;
    return {
      ok: true,
      user: getSession().user,
      tenant,
      brandConfig: tenant.brandConfig || {},
      brochureConfig: tenant.brochureConfig || null,
      siteConfig,
      caseTags: Array.isArray(tenant.caseTags) && tenant.caseTags.length ? tenant.caseTags : DEFAULT_CASE_TAGS.slice(),
      projects,
      staffUsers,
      clientPasswords,
      visitorStats: { totalVisitors: visitors.length, totalViews, totalShares, totalLeads },
      visitors,
      products,
      circles,
      leadMagnets,
      dispatchLinks,
      homeworks,
      leadSubmissions,
      libraryDocs,
      cases,
      orders,
      storageUsage: computeDemoStorageUsage(db, tid)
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
      type: String(payload.productName || payload.type || 'IP实战陪跑营 · 年度全案').trim(),
      productId: String(payload.productId || '').trim(),
      productName: String(payload.productName || payload.type || '高客单商业操盘全案').trim(),
      ownerName: String(payload.ownerName || tenant.mentorName || '主理人').trim(),
      starLevel: Math.min(5, Math.max(1, Number(payload.starLevel) || 5)),
      serviceStatus: 'active',
      totalPrice: Number(payload.totalPrice) || 128000,
      paidAmount: payload.paidAmount !== undefined ? Math.max(0, Number(payload.paidAmount) || 0) : (Number(payload.totalPrice) || 128000),
      payMode: String(payload.payMode || '').trim() || `已付全款 ¥${(payload.paidAmount !== undefined ? Math.max(0, Number(payload.paidAmount) || 0) : (Number(payload.totalPrice) || 128000)).toLocaleString()}`,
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
        if (patch.serviceStatus === undefined) cur.serviceStatus = st.step === 5 ? 'completed' : 'active';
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

  async function saveStudioBrand(targetTenantId, brandPatch, brochurePatch, basicInfoPatch) {
    if (getMode() === 'cloud') return await callCloudHttp('pcSaveStudioBrand', { targetTenantId, brandPatch, brochurePatch, basicInfoPatch });
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    const t = db.tenants.find(x => x.tenantId === tid);
    if (!t) throw new Error('工作室不存在');
    t.brandConfig = { ...(t.brandConfig || {}), ...(brandPatch || {}) };
    if (t.brandConfig.navTitle) t.studioName = t.brandConfig.navTitle;
    if (t.brandConfig.mentorName) t.mentorName = t.brandConfig.mentorName;
    if (brochurePatch) t.brochureConfig = { ...(t.brochureConfig || {}), ...brochurePatch };
    if (basicInfoPatch && typeof basicInfoPatch === 'object') {
      t.basicInfo = { ...(t.basicInfo || {}), ...basicInfoPatch, updatedAt: new Date().toISOString() };
      if (t.basicInfo.shortName) {
        t.studioName = t.basicInfo.shortName;
        t.brandConfig = { ...(t.brandConfig || {}), navTitle: t.basicInfo.shortName };
        if (t.siteConfig && typeof t.siteConfig === 'object') {
          t.siteConfig = { ...t.siteConfig, navTitle: t.basicInfo.shortName };
        }
      }
    }
    saveDemoDb(db);
    return { ok: true, tenant: t, brandConfig: t.brandConfig, brochureConfig: t.brochureConfig, basicInfo: t.basicInfo || null };
  }

  async function saveStudioBasicInfo(targetTenantId, basicInfo) {
    return await saveStudioBrand(targetTenantId, null, null, basicInfo);
  }

  function makeDemoShortId(prefix) {
    return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  }

  function makeDemoAlnum(prefix, len = 5) {
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let out = prefix;
    for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function canDeleteDemoResource() {
    const sess = getSession();
    const role = sess && sess.user && sess.user.role;
    return role === 'platform' || role === 'tenant_owner';
  }

  async function saveSiteConfig(targetTenantId, payload = {}) {
    if (getMode() === 'cloud') return await callCloudHttp('pcSaveSiteConfig', { targetTenantId, ...payload });
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    const t = db.tenants.find(x => x.tenantId === tid);
    if (!t) throw new Error('工作室不存在');
    if (payload.brandPatch && typeof payload.brandPatch === 'object') {
      t.brandConfig = { ...(t.brandConfig || {}), ...payload.brandPatch };
      if (t.brandConfig.navTitle) t.studioName = t.brandConfig.navTitle;
      if (t.brandConfig.mentorName) t.mentorName = t.brandConfig.mentorName;
    }
    if (payload.siteConfig && payload.siteConfig.navTitle) {
      t.studioName = String(payload.siteConfig.navTitle).trim();
      t.brandConfig = { ...(t.brandConfig || {}), navTitle: t.studioName };
    }
    if (payload.brochurePatch && typeof payload.brochurePatch === 'object') {
      t.brochureConfig = { ...(t.brochureConfig || {}), ...payload.brochurePatch };
    }
    const defSite = buildDefaultSiteConfig(t);
    const prevSite = t.siteConfig || defSite;
    const inc = payload.siteConfig || {};
    const prevCases = prevSite.casesConfig || {};
    const incCases = inc.casesConfig || {};
    const mergedCases = { ...defSite.casesConfig, ...prevCases, ...incCases };
    mergedCases.tabTitle = String(mergedCases.tabTitle || '案例').trim().slice(0, 2) || '案例';
    mergedCases.featuredClientTitle = String(mergedCases.featuredClientTitle || '优秀学员').trim().slice(0, 6) || '优秀学员';
    mergedCases.successCaseTitle = String(mergedCases.successCaseTitle || '成功案例').trim().slice(0, 6) || '成功案例';
    mergedCases.excellentCaseIds = Array.from(new Set((Array.isArray(mergedCases.excellentCaseIds) ? mergedCases.excellentCaseIds : []).map(id => String(id || '').trim()).filter(Boolean)));

    const prevLearn = prevSite.learnConfig || {};
    const incLearn = inc.learnConfig || {};
    const study = { ...defSite.learnConfig.study, ...(prevLearn.study || {}), ...(incLearn.study || {}) };
    const circle = { ...defSite.learnConfig.circle, ...(prevLearn.circle || {}), ...(incLearn.circle || {}) };
    const mergedLearn = {
      tabTitle: String(incLearn.tabTitle !== undefined ? incLearn.tabTitle : (prevLearn.tabTitle || defSite.learnConfig.tabTitle)).trim().slice(0, 2) || '学习',
      study: {
        moduleTitle: String(study.moduleTitle || '我的学习').trim().slice(0, 6) || '我的学习',
        recommendTitle: String(study.recommendTitle || '为你推荐').trim().slice(0, 6) || '为你推荐',
        hallBtnText: String(study.hallBtnText || '进入产品大厅').trim().slice(0, 6) || '进入产品大厅'
      },
      circle: {
        moduleTitle: String(circle.moduleTitle || '我的圈子').trim().slice(0, 6) || '我的圈子',
        recommendTitle: String(circle.recommendTitle || '为你推荐').trim().slice(0, 6) || '为你推荐',
        centerBtnText: String(circle.centerBtnText || '前往圈子中心').trim().slice(0, 6) || '前往圈子中心'
      }
    };

    const incSkin = (inc.skinConfig && typeof inc.skinConfig === 'object')
      ? {
          customized: inc.skinConfig.customized !== false,
          presetKey: String(inc.skinConfig.presetKey || 'custom').trim(),
          logoUrl: String(inc.skinConfig.logoUrl || '').trim(),
          logoFileId: String(inc.skinConfig.logoFileId || '').trim(),
          primary: String(inc.skinConfig.primary || '#9A7447').trim().toUpperCase(),
          secondary: String(inc.skinConfig.secondary || '#735735').trim().toUpperCase(),
          neutral: String(inc.skinConfig.neutral || '#9C9C9C').trim().toUpperCase()
        }
      : ((prevSite.skinConfig && typeof prevSite.skinConfig === 'object' && prevSite.skinConfig.customized) ? prevSite.skinConfig : null);

    t.siteConfig = {
      ...defSite,
      ...prevSite,
      ...inc,
      homeModules: { ...defSite.homeModules, ...(prevSite.homeModules || {}), ...(inc.homeModules || {}) },
      ctaBanner: { ...defSite.ctaBanner, ...(prevSite.ctaBanner || {}), ...(inc.ctaBanner || {}) },
      mineConfig: { ...defSite.mineConfig, ...(prevSite.mineConfig || {}), ...(inc.mineConfig || {}) },
      casesConfig: mergedCases,
      learnConfig: mergedLearn,
      tabConfig: { ...defSite.tabConfig, ...(prevSite.tabConfig || {}), ...(inc.tabConfig || {}) },
      skinConfig: incSkin
    };
    if (Array.isArray(payload.caseTags)) {
      t.caseTags = Array.from(new Set(payload.caseTags.map(s => String(s || '').trim()).filter(Boolean)));
    }
    saveDemoDb(db);
    return { ok: true, tenant: t, siteConfig: t.siteConfig, brandConfig: t.brandConfig, brochureConfig: t.brochureConfig, caseTags: t.caseTags };
  }

  async function manageProduct(targetTenantId, op, payload = {}) {
    if (getMode() === 'cloud') return await callCloudHttp('pcManageProduct', { targetTenantId, op, ...payload });
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    if (op === 'delete') {
      if (!canDeleteDemoResource()) throw new Error('仅工作室主理人或平台超管可删除产品');
      const idx = db.products.findIndex(x => x.id === payload.id && x.tenantId === tid);
      if (idx === -1) throw new Error('产品不存在或无权删除');
      db.products.splice(idx, 1);
      saveDemoDb(db);
      return { ok: true, deletedId: payload.id };
    }
    if (op === 'toggleStatus' || op === 'toggleLeadMagnet') {
      const p = db.products.find(x => x.id === payload.id && x.tenantId === tid);
      if (!p) throw new Error('产品不存在');
      if (op === 'toggleStatus') p.status = p.status === 'online' ? 'offline' : 'online';
      else p.isLeadMagnet = !p.isLeadMagnet;
      p.updateTime = nowStr();
      saveDemoDb(db);
      return { ok: true, product: p };
    }
    if (op === 'saveDesign') {
      const p = db.products.find(x => x.id === payload.id && x.tenantId === tid);
      if (!p) throw new Error('产品不存在');
      p.unlockMode = ['free', 'pass', 'manual'].includes(payload.unlockMode) ? payload.unlockMode : (p.unlockMode || 'free');
      p.stages = Array.isArray(payload.stages) ? payload.stages.map((st, sIdx) => ({
        id: String((st && st.id) || makeDemoShortId('STG')),
        title: String((st && st.title) || `阶段 ${sIdx + 1}`).trim(),
        nodes: (Array.isArray(st && st.nodes) ? st.nodes : []).map((nd, nIdx) => ({
          id: String((nd && nd.id) || makeDemoShortId('NOD')),
          title: String((nd && nd.title) || `目标 ${nIdx + 1}`).trim(),
          type: String((nd && nd.type) || '图文SOP').trim(),
          duration: String((nd && nd.duration) || '30分钟').trim(),
          content: String((nd && nd.content) || ''),
          homeworkPrompt: String((nd && nd.homeworkPrompt) || ''),
          attachmentHint: String((nd && nd.attachmentHint) || '')
        }))
      })) : [];
      p.updateTime = nowStr();
      saveDemoDb(db);
      return { ok: true, product: p };
    }
    const name = String(payload.name || '').trim().slice(0, 20);
    if (!name) throw new Error('请填写产品名称');
    const existing = payload.id ? db.products.find(x => x.id === payload.id && x.tenantId === tid) : null;
    if (payload.id && !existing) throw new Error('产品不存在或无权修改');
    const normalizeTiers = arr => (Array.isArray(arr) ? arr : []).map(it => {
      const chargeType = it && it.chargeType === 'paid' ? 'paid' : 'free';
      const validityType = it && it.validityType === 'custom' ? 'custom' : 'long';
      return {
        id: String((it && it.id) || makeDemoShortId('PRC')),
        chargeType,
        price: chargeType === 'paid' ? Math.max(0, Number(it.price) || 0) : 0,
        validityType,
        validityDays: validityType === 'custom' ? Math.max(1, Math.floor(Number(it.validityDays) || 1)) : 0,
        agreement: String((it && it.agreement) || '').trim()
      };
    });
    const firstPrices = Array.isArray(payload.firstPrices) ? normalizeTiers(payload.firstPrices) : ((existing && existing.firstPrices) || []);
    const renewPrices = Array.isArray(payload.renewPrices) ? normalizeTiers(payload.renewPrices) : ((existing && existing.renewPrices) || []);
    const derivedPrice = firstPrices.length > 0
      ? (firstPrices[0].chargeType === 'paid' ? firstPrices[0].price : 0)
      : Math.max(0, Number(payload.price !== undefined ? payload.price : (existing ? existing.price : 0)) || 0);

    const doc = {
      ...(existing || {}),
      id: existing ? existing.id : makeDemoShortId('PROD'),
      tenantId: tid,
      name,
      price: derivedPrice,
      originalPrice: Math.max(0, Number(payload.originalPrice !== undefined ? payload.originalPrice : (existing ? existing.originalPrice : 0)) || 0),
      category: String(payload.category || (existing && existing.category) || '陪跑全案').trim(),
      isPublic: payload.isPublic !== undefined ? !!payload.isPublic : (existing ? !!existing.isPublic : true),
      allowTrial: payload.allowTrial !== undefined ? !!payload.allowTrial : (existing ? !!existing.allowTrial : false),
      status: ['online', 'offline'].includes(payload.status) ? payload.status : ((existing && existing.status) || 'online'),
      isLeadMagnet: payload.isLeadMagnet !== undefined ? !!payload.isLeadMagnet : (existing ? !!existing.isLeadMagnet : false),
      summary: String(payload.summary !== undefined ? payload.summary : ((existing && existing.summary) || '')).trim().slice(0, 250),
      unlockMode: ['free', 'pass', 'manual'].includes(payload.unlockMode) ? payload.unlockMode : ((existing && existing.unlockMode) || 'free'),
      stages: Array.isArray(payload.stages) ? payload.stages : ((existing && existing.stages) || []),
      coverUrl: String(payload.coverUrl !== undefined ? payload.coverUrl : ((existing && existing.coverUrl) || '')).trim(),
      coverFileId: String(payload.coverFileId !== undefined ? payload.coverFileId : ((existing && existing.coverFileId) || '')).trim(),
      catalogPublic: payload.catalogPublic !== undefined ? !!payload.catalogPublic : (existing ? existing.catalogPublic !== false : false),
      forbidExpiredWatch: payload.forbidExpiredWatch !== undefined ? !!payload.forbidExpiredWatch : (existing ? !!existing.forbidExpiredWatch : false),
      firstPrices,
      renewPrices,
      showDetailInIntro: payload.showDetailInIntro !== undefined ? !!payload.showDetailInIntro : (existing ? !!existing.showDetailInIntro : false),
      detailContent: String(payload.detailContent !== undefined ? payload.detailContent : ((existing && existing.detailContent) || '')),
      ownerName: String(payload.ownerName !== undefined ? payload.ownerName : ((existing && existing.ownerName) || '')).trim(),
      trialStageId: String(payload.trialStageId !== undefined ? payload.trialStageId : ((existing && existing.trialStageId) || '')).trim(),
      trialCount: Math.min(1000, Math.max(1, Math.floor(Number(payload.trialCount !== undefined ? payload.trialCount : (existing ? existing.trialCount : 1)) || 1))),
      postPayQrUrl: String(payload.postPayQrUrl !== undefined ? payload.postPayQrUrl : ((existing && existing.postPayQrUrl) || '')).trim(),
      postPayQrFileId: String(payload.postPayQrFileId !== undefined ? payload.postPayQrFileId : ((existing && existing.postPayQrFileId) || '')).trim(),
      postPayGuideText: String(payload.postPayGuideText !== undefined ? payload.postPayGuideText : ((existing && existing.postPayGuideText) || '')).trim().slice(0, 20),
      sharePosterUrl: String(payload.sharePosterUrl !== undefined ? payload.sharePosterUrl : ((existing && existing.sharePosterUrl) || '')).trim(),
      sharePosterFileId: String(payload.sharePosterFileId !== undefined ? payload.sharePosterFileId : ((existing && existing.sharePosterFileId) || '')).trim(),
      createTime: (existing && existing.createTime) || nowStr(),
      updateTime: nowStr()
    };
    if (existing) Object.assign(existing, doc);
    else db.products.unshift(doc);
    saveDemoDb(db);
    return { ok: true, product: existing || doc };
  }

  async function manageCircle(targetTenantId, op, payload = {}) {
    if (getMode() === 'cloud') return await callCloudHttp('pcManageCircle', { targetTenantId, op, ...payload });
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    if (op === 'delete') {
      if (!canDeleteDemoResource()) throw new Error('仅工作室主理人或平台超管可删除圈子');
      const idx = db.circles.findIndex(x => x.id === payload.id && x.tenantId === tid);
      if (idx === -1) throw new Error('圈子不存在');
      db.circles.splice(idx, 1);
      saveDemoDb(db);
      return { ok: true, deletedId: payload.id };
    }
    if (op === 'toggleStatus' || op === 'addPost' || op === 'deletePost') {
      const c = db.circles.find(x => x.id === payload.id && x.tenantId === tid);
      if (!c) throw new Error('圈子不存在');
      if (op === 'toggleStatus') {
        c.status = c.status === 'active' ? 'stopped' : 'active';
      } else if (op === 'addPost') {
        const content = String(payload.content || '').trim();
        if (!content) throw new Error('请填写动态内容');
        if (!Array.isArray(c.posts)) c.posts = [];
        c.posts.unshift({
          id: makeDemoShortId('PST'),
          author: String(payload.author || (getSession() && getSession().user && getSession().user.name) || '主理人').trim(),
          content,
          pinned: !!payload.pinned,
          createTime: nowStr()
        });
        c.postCount = c.posts.length;
      } else if (op === 'deletePost') {
        c.posts = (c.posts || []).filter(p => p.id !== payload.postId);
        c.postCount = c.posts.length;
      }
      c.updateTime = nowStr();
      saveDemoDb(db);
      return { ok: true, circle: c };
    }
    const name = String(payload.name || '').trim();
    if (!name) throw new Error('请填写圈子名称');
    const existing = payload.id ? db.circles.find(x => x.id === payload.id && x.tenantId === tid) : null;
    if (payload.id && !existing) throw new Error('圈子不存在');
    const posts = Array.isArray(payload.posts) ? payload.posts : ((existing && existing.posts) || []);
    const doc = {
      ...(existing || {}),
      id: existing ? existing.id : makeDemoShortId('CIR'),
      tenantId: tid,
      name,
      status: ['active', 'stopped'].includes(payload.status) ? payload.status : ((existing && existing.status) || 'active'),
      joinMode: ['product', 'invite', 'public'].includes(payload.joinMode) ? payload.joinMode : ((existing && existing.joinMode) || 'product'),
      productId: String(payload.productId !== undefined ? payload.productId : ((existing && existing.productId) || '')).trim(),
      productName: String(payload.productName !== undefined ? payload.productName : ((existing && existing.productName) || '')).trim(),
      ownerName: String(payload.ownerName !== undefined ? payload.ownerName : ((existing && existing.ownerName) || '主理人')).trim(),
      isPublic: payload.isPublic !== undefined ? !!payload.isPublic : (existing ? !!existing.isPublic : true),
      memberCount: Math.max(0, Number(payload.memberCount !== undefined ? payload.memberCount : (existing ? existing.memberCount : 1)) || 0),
      posts,
      postCount: posts.length,
      description: String(payload.description !== undefined ? payload.description : ((existing && existing.description) || '')).trim(),
      createTime: (existing && existing.createTime) || nowStr(),
      updateTime: nowStr()
    };
    if (existing) Object.assign(existing, doc);
    else db.circles.unshift(doc);
    saveDemoDb(db);
    return { ok: true, circle: existing || doc };
  }

  async function manageLeadMagnet(targetTenantId, op, payload = {}) {
    if (getMode() === 'cloud') return await callCloudHttp('pcManageLeadMagnet', { targetTenantId, op, ...payload });
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    if (op === 'delete') {
      if (!canDeleteDemoResource()) throw new Error('仅工作室主理人或平台超管可删除');
      const idx = db.leadMagnets.findIndex(x => x.id === payload.id && x.tenantId === tid);
      if (idx === -1) throw new Error('记录不存在');
      db.leadMagnets.splice(idx, 1);
      saveDemoDb(db);
      return { ok: true, deletedId: payload.id };
    }
    if (op === 'toggleStatus') {
      const it = db.leadMagnets.find(x => x.id === payload.id && x.tenantId === tid);
      if (!it) throw new Error('记录不存在');
      it.status = it.status === 'published' ? 'draft' : 'published';
      it.updateTime = nowStr();
      saveDemoDb(db);
      return { ok: true, item: it };
    }
    const title = String(payload.title || '').trim();
    if (!title) throw new Error('请填写标题');
    const existing = payload.id ? db.leadMagnets.find(x => x.id === payload.id && x.tenantId === tid) : null;
    if (payload.id && !existing) throw new Error('记录不存在');
    const kind = payload.kind === 'evaluation' || (existing && existing.kind === 'evaluation') ? 'evaluation' : 'survey';
    const doc = {
      ...(existing || {}),
      id: existing ? existing.id : makeDemoShortId('LM'),
      tenantId: tid,
      kind,
      title,
      subType: String(payload.subType !== undefined ? payload.subType : ((existing && existing.subType) || (kind === 'survey' ? '线索采集问卷' : '诊断测评'))).trim(),
      folder: String(payload.folder !== undefined ? payload.folder : ((existing && existing.folder) || '默认分组')).trim(),
      status: ['published', 'draft'].includes(payload.status) ? payload.status : ((existing && existing.status) || 'published'),
      description: String(payload.description !== undefined ? payload.description : ((existing && existing.description) || '')).trim(),
      questions: Array.isArray(payload.questions) ? payload.questions : ((existing && existing.questions) || []),
      scoringRule: String(payload.scoringRule !== undefined ? payload.scoringRule : ((existing && existing.scoringRule) || '')).trim(),
      submitCount: Math.max(0, Number(payload.submitCount !== undefined ? payload.submitCount : (existing ? existing.submitCount : 0)) || 0),
      leadCount: Math.max(0, Number(payload.leadCount !== undefined ? payload.leadCount : (existing ? existing.leadCount : 0)) || 0),
      createTime: (existing && existing.createTime) || nowStr(),
      updateTime: nowStr()
    };
    if (existing) Object.assign(existing, doc);
    else db.leadMagnets.unshift(doc);
    saveDemoDb(db);
    return { ok: true, item: existing || doc };
  }

  async function manageDispatchLink(targetTenantId, op, payload = {}) {
    if (getMode() === 'cloud') return await callCloudHttp('pcManageDispatchLink', { targetTenantId, op, ...payload });
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    if (op === 'delete') {
      if (!canDeleteDemoResource()) throw new Error('仅工作室主理人或平台超管可删除链接');
      const idx = db.dispatchLinks.findIndex(x => x.id === payload.id && x.tenantId === tid);
      if (idx === -1) throw new Error('链接不存在');
      db.dispatchLinks.splice(idx, 1);
      saveDemoDb(db);
      return { ok: true, deletedId: payload.id };
    }
    if (op === 'toggleEnabled') {
      const l = db.dispatchLinks.find(x => x.id === payload.id && x.tenantId === tid);
      if (!l) throw new Error('链接不存在');
      l.enabled = !l.enabled;
      l.updateTime = nowStr();
      saveDemoDb(db);
      return { ok: true, link: l };
    }
    const name = String(payload.name || '').trim();
    if (!name) throw new Error('请填写链接名称');
    const existing = payload.id ? db.dispatchLinks.find(x => x.id === payload.id && x.tenantId === tid) : null;
    if (payload.id && !existing) throw new Error('链接不存在');
    const doc = {
      ...(existing || {}),
      id: existing ? existing.id : makeDemoShortId('DL'),
      tenantId: tid,
      code: String(payload.code || (existing && existing.code) || makeDemoAlnum('LNK', 5)).trim(),
      name,
      targetType: ['survey', 'evaluation', 'course', 'site'].includes(payload.targetType) ? payload.targetType : ((existing && existing.targetType) || 'course'),
      targetId: String(payload.targetId !== undefined ? payload.targetId : ((existing && existing.targetId) || '')).trim(),
      targetTitle: String(payload.targetTitle !== undefined ? payload.targetTitle : ((existing && existing.targetTitle) || '')).trim(),
      platform: String(payload.platform !== undefined ? payload.platform : ((existing && existing.platform) || '视频号')).trim(),
      ipName: String(payload.ipName !== undefined ? payload.ipName : ((existing && existing.ipName) || '')).trim(),
      matrixAccount: String(payload.matrixAccount !== undefined ? payload.matrixAccount : ((existing && existing.matrixAccount) || '')).trim(),
      operatorName: String(payload.operatorName !== undefined ? payload.operatorName : ((existing && existing.operatorName) || '主理人')).trim(),
      enabled: payload.enabled !== undefined ? !!payload.enabled : (existing ? !!existing.enabled : true),
      clickCount: Math.max(0, Number(payload.clickCount !== undefined ? payload.clickCount : (existing ? existing.clickCount : 0)) || 0),
      leadCount: Math.max(0, Number(payload.leadCount !== undefined ? payload.leadCount : (existing ? existing.leadCount : 0)) || 0),
      createTime: (existing && existing.createTime) || nowStr(),
      updateTime: nowStr()
    };
    if (existing) Object.assign(existing, doc);
    else db.dispatchLinks.unshift(doc);
    saveDemoDb(db);
    return { ok: true, link: existing || doc };
  }

  async function manageCase(targetTenantId, op, payload = {}) {
    if (getMode() === 'cloud') return await callCloudHttp('pcManageCase', { targetTenantId, op, ...payload });
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    if (op === 'saveTags') {
      const t = db.tenants.find(x => x.tenantId === tid);
      if (!t) throw new Error('工作室不存在');
      const cleanTags = Array.from(new Set((Array.isArray(payload.tags) ? payload.tags : []).map(s => String(s || '').trim()).filter(Boolean)));
      t.caseTags = cleanTags;
      saveDemoDb(db);
      return { ok: true, caseTags: cleanTags };
    }
    if (op === 'delete') {
      if (!canDeleteDemoResource()) throw new Error('仅工作室主理人或平台超管可删除案例');
      const idx = db.cases.findIndex(x => x.id === payload.id && x.tenantId === tid);
      if (idx === -1) throw new Error('案例不存在');
      db.cases.splice(idx, 1);
      saveDemoDb(db);
      return { ok: true, deletedId: payload.id };
    }
    if (op === 'audit' || op === 'toggleFeatured') {
      const c = db.cases.find(x => x.id === payload.id && x.tenantId === tid);
      if (!c) throw new Error('案例不存在');
      if (op === 'audit') {
        c.status = ['approved', 'rejected', 'pending'].includes(payload.status) ? payload.status : 'approved';
        if (payload.featuredOnSite !== undefined) c.featuredOnSite = !!payload.featuredOnSite;
        else if (c.status === 'approved') c.featuredOnSite = true;
      } else {
        c.featuredOnSite = !c.featuredOnSite;
      }
      c.updateTime = nowStr();
      saveDemoDb(db);
      return { ok: true, caseItem: c };
    }
    const existing = payload.id ? db.cases.find(x => x.id === payload.id && x.tenantId === tid) : null;
    if (payload.id && !existing) throw new Error('案例不存在');
    const nickname = String(payload.nickname !== undefined ? payload.nickname : ((existing && existing.nickname) || '')).trim();
    const content = String(payload.content !== undefined ? payload.content : ((existing && existing.content) || '')).trim();
    if (!nickname || !content) throw new Error('请填写客户昵称与案例内容');
    const doc = {
      ...(existing || {}),
      id: existing ? existing.id : makeDemoShortId('CASE'),
      tenantId: tid,
      nickname,
      industry: String(payload.industry !== undefined ? payload.industry : ((existing && existing.industry) || '')).trim(),
      productId: String(payload.productId !== undefined ? payload.productId : ((existing && existing.productId) || '')).trim(),
      productName: String(payload.productName !== undefined ? payload.productName : ((existing && existing.productName) || '')).trim(),
      title: String(payload.title !== undefined ? payload.title : ((existing && existing.title) || `${nickname} · 实战成果`)).trim(),
      content,
      metricHighlight: String(payload.metricHighlight !== undefined ? payload.metricHighlight : ((existing && existing.metricHighlight) || '')).trim(),
      tags: Array.isArray(payload.tags) ? payload.tags.map(s => String(s || '').trim()).filter(Boolean) : ((existing && existing.tags) || []),
      status: ['pending', 'approved', 'rejected'].includes(payload.status) ? payload.status : ((existing && existing.status) || 'approved'),
      featuredOnSite: payload.featuredOnSite !== undefined ? !!payload.featuredOnSite : (existing ? !!existing.featuredOnSite : true),
      shortVideoScript: String(payload.shortVideoScript !== undefined ? payload.shortVideoScript : ((existing && existing.shortVideoScript) || '')),
      createTime: (existing && existing.createTime) || nowStr(),
      updateTime: nowStr()
    };
    if (existing) Object.assign(existing, doc);
    else db.cases.unshift(doc);
    saveDemoDb(db);
    return { ok: true, caseItem: existing || doc };
  }

  async function manageOrder(targetTenantId, op, payload = {}) {
    if (getMode() === 'cloud') {
      return await callCloudHttp('pcManageOrder', { targetTenantId, op, ...payload });
    }
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    db.orders = db.orders || [];
    const sess = getSession();
    const operatorName = (sess && sess.user && (sess.user.name || sess.user.username)) || '主理人';
    const tNow = nowStr();

    if (op === 'create') {
      const buyerName = String(payload.buyerName || '').trim();
      const buyerPhone = String(payload.buyerPhone || '').trim();
      const productName = String(payload.productName || '').trim();
      if (!buyerName || !buyerPhone || !productName) throw new Error('请填写客户姓名、手机号与购买产品');
      const totalAmount = Math.max(0, Number(payload.totalAmount) || 0);
      let paidAmount = payload.paidAmount !== undefined ? Math.max(0, Number(payload.paidAmount) || 0) : totalAmount;
      let status = String(payload.status || '').trim();
      if (status === 'pending') paidAmount = 0;
      else if (!['paid', 'partial', 'pending'].includes(status)) status = (totalAmount === 0 || paidAmount >= totalAmount) ? 'paid' : (paidAmount > 0 ? 'partial' : 'pending');
      else if (status === 'paid' && paidAmount < totalAmount) paidAmount = totalAmount;
      const payChannel = String(payload.payChannel || '微信转账').trim();
      const buyerIndustry = String(payload.buyerIndustry || '待补充').trim();
      const ownerName = String(payload.ownerName || operatorName).trim();
      const remark = String(payload.remark || '').trim();
      let projectId = String(payload.projectId || '').trim();
      let createdProject = null;
      let assignedPassword = '';
      if (payload.autoCreateProject && !projectId) {
        const pRes = await createProject(tid, {
          name: buyerName, phone: buyerPhone, industry: buyerIndustry,
          productId: String(payload.productId || '').trim(), productName,
          totalPrice: totalAmount, paidAmount, ownerName,
          clientPassword: String(payload.clientPassword || '').trim(),
          problem: remark || `购买产品：${productName}`
        });
        if (pRes && pRes.project) {
          createdProject = pRes.project;
          projectId = pRes.project.id;
          assignedPassword = pRes.assignedPassword || '';
        }
      }
      const order = {
        id: 'ORD-' + Date.now().toString(36).toUpperCase(),
        orderNo: 'ZYO' + Date.now().toString().slice(-10) + Math.floor(Math.random() * 90 + 10),
        tenantId: tid, projectId, buyerName, buyerPhone, buyerIndustry,
        productId: String(payload.productId || '').trim(), productName,
        totalAmount, paidAmount, refundAmount: 0, status, payChannel,
        source: String(payload.source || 'offline').trim(), ownerName, remark,
        payLogs: paidAmount > 0 ? [{ amount: paidAmount, channel: payChannel, time: tNow, operator: operatorName, note: status === 'paid' ? '线下录单全款收齐' : '线下录单首笔定金' }] : [],
        createTime: tNow, updateTime: tNow
      };
      const freshDb = getDemoDb();
      freshDb.orders = freshDb.orders || [];
      freshDb.orders.unshift(order);
      saveDemoDb(freshDb);
      return { ok: true, order, project: createdProject, assignedPassword };
    }

    const idx = db.orders.findIndex(x => x.id === payload.id && x.tenantId === tid);
    if (idx === -1) throw new Error('订单不存在或无权操作');
    const order = db.orders[idx];

    if (op === 'delete') {
      const role = sess && sess.user && sess.user.role;
      if (role !== 'platform' && role !== 'tenant_owner') throw new Error('仅工作室主理人或平台超管可删除订单');
      db.orders.splice(idx, 1);
      saveDemoDb(db);
      return { ok: true, deletedId: payload.id };
    }
    if (op === 'confirmPay') {
      if (order.status === 'cancelled' || order.status === 'refunded') throw new Error('已作废或已退款订单不可继续收款');
      const totalAmount = Math.max(0, Number(order.totalAmount) || 0);
      const curPaid = Math.max(0, Number(order.paidAmount) || 0);
      const addAmount = payload.amount !== undefined ? Math.max(0, Number(payload.amount) || 0) : Math.max(0, totalAmount - curPaid);
      if (addAmount <= 0 && totalAmount > 0) throw new Error('本次实收金额须大于 0');
      const payChannel = String(payload.payChannel || order.payChannel || '微信转账').trim();
      const nextPaid = curPaid + addAmount;
      order.paidAmount = nextPaid;
      order.payChannel = payChannel;
      order.status = (totalAmount === 0 || nextPaid >= totalAmount) ? 'paid' : 'partial';
      order.payLogs = Array.isArray(order.payLogs) ? order.payLogs : [];
      order.payLogs.push({ amount: addAmount, channel: payChannel, time: tNow, operator: operatorName, note: String(payload.note || (curPaid > 0 ? '补录尾款' : '确认到账')).trim() });
      order.updateTime = tNow;
      let createdProject = null;
      let assignedPassword = '';
      if (payload.autoCreateProject && !order.projectId) {
        saveDemoDb(db);
        const pRes = await createProject(tid, {
          name: order.buyerName, phone: order.buyerPhone, industry: order.buyerIndustry || '待补充',
          productId: order.productId || '', productName: order.productName,
          totalPrice: totalAmount, paidAmount: nextPaid, ownerName: order.ownerName || operatorName,
          clientPassword: String(payload.clientPassword || '').trim(),
          problem: order.remark || `购买产品：${order.productName}`
        });
        const freshDb = getDemoDb();
        const o2 = (freshDb.orders || []).find(x => x.id === order.id);
        if (pRes && pRes.project && o2) {
          createdProject = pRes.project;
          assignedPassword = pRes.assignedPassword || '';
          o2.projectId = pRes.project.id;
          order.projectId = pRes.project.id;
          saveDemoDb(freshDb);
        }
        return { ok: true, order, project: createdProject, assignedPassword };
      }
      if (order.projectId) {
        const linked = (db.projects || []).find(p => p.id === order.projectId && p.tenantId === tid);
        if (linked) {
          linked.paidAmount = nextPaid;
          linked.payMode = order.status === 'paid' ? `已付全款 ¥${nextPaid.toLocaleString()}` : `已付 ¥${nextPaid.toLocaleString()} / 总额 ¥${totalAmount.toLocaleString()}`;
          linked.updateTime = tNow;
        }
      }
      saveDemoDb(db);
      return { ok: true, order };
    }
    if (op === 'refund') {
      if (order.status === 'cancelled') throw new Error('已作废订单不可退款');
      const refundAmount = payload.refundAmount !== undefined ? Math.max(0, Number(payload.refundAmount) || 0) : Math.max(0, Number(order.paidAmount) || 0);
      if (refundAmount <= 0) throw new Error('请填写大于 0 的退款金额');
      const refundReason = String(payload.refundReason || '协商退款').trim();
      order.refundAmount = refundAmount;
      order.refundReason = refundReason;
      order.refundTime = tNow;
      order.status = 'refunded';
      order.payLogs = Array.isArray(order.payLogs) ? order.payLogs : [];
      order.payLogs.push({ amount: -refundAmount, channel: order.payChannel || '原路退回', time: tNow, operator: operatorName, note: `退款：${refundReason}` });
      order.updateTime = tNow;
      saveDemoDb(db);
      return { ok: true, order };
    }
    if (op === 'cancel') {
      if (order.status === 'refunded') throw new Error('已退款订单无需再作废');
      order.status = 'cancelled';
      order.cancelReason = String(payload.cancelReason || '人工取消/作废').trim();
      order.cancelTime = tNow;
      order.updateTime = tNow;
      saveDemoDb(db);
      return { ok: true, order };
    }
    if (op === 'linkProject') {
      if (payload.createProject) {
        const pRes = await createProject(tid, {
          name: order.buyerName, phone: order.buyerPhone, industry: order.buyerIndustry || '待补充',
          productId: order.productId || '', productName: order.productName,
          totalPrice: Math.max(0, Number(order.totalAmount) || 0),
          paidAmount: Math.max(0, Number(order.paidAmount) || 0),
          ownerName: order.ownerName || operatorName,
          clientPassword: String(payload.clientPassword || '').trim(),
          problem: order.remark || `购买产品：${order.productName}`
        });
        const freshDb = getDemoDb();
        const o2 = (freshDb.orders || []).find(x => x.id === order.id);
        if (pRes && pRes.project && o2) {
          o2.projectId = pRes.project.id;
          o2.updateTime = tNow;
          saveDemoDb(freshDb);
          return { ok: true, order: o2, project: pRes.project, assignedPassword: pRes.assignedPassword || '' };
        }
        throw new Error('开通学员档案失败');
      }
      order.projectId = String(payload.projectId || '').trim();
      order.updateTime = tNow;
      saveDemoDb(db);
      return { ok: true, order };
    }
    if (op === 'updateNote') {
      if (payload.remark !== undefined) order.remark = String(payload.remark || '').trim();
      if (payload.ownerName !== undefined) order.ownerName = String(payload.ownerName || '').trim();
      if (payload.payChannel !== undefined) order.payChannel = String(payload.payChannel || '').trim();
      if (payload.buyerIndustry !== undefined) order.buyerIndustry = String(payload.buyerIndustry || '').trim();
      order.updateTime = tNow;
      saveDemoDb(db);
      return { ok: true, order };
    }
    throw new Error(`不支持的订单操作: ${op}`);
  }

  function buildDispatchUrl(tenantId, code) {
    const base = getPublicBaseUrl() || 'https://vip.example.com';
    return `${base}/?t=${encodeURIComponent(String(tenantId || ''))}&l=${encodeURIComponent(String(code || ''))}`;
  }

  function buildMiniProgramDispatchPath(tenantId, code) {
    return `/pages/lead/lead?code=${encodeURIComponent(String(code || ''))}&tenantId=${encodeURIComponent(String(tenantId || ''))}`;
  }

  function buildLeadMagnetMpPath(tenantId, id) {
    return `/pages/lead/lead?id=${encodeURIComponent(String(id || ''))}&tenantId=${encodeURIComponent(String(tenantId || ''))}`;
  }

  async function reviewHomework(targetTenantId, op = 'review', payload = {}) {
    if (getMode() === 'cloud') {
      return await callCloudHttp('pcReviewHomework', { targetTenantId, op, ...payload });
    }
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    const list = Array.isArray(db.homeworks) ? db.homeworks : (db.homeworks = []);
    const idx = list.findIndex(x => x.id === payload.id && x.tenantId === tid);
    if (idx < 0) throw new Error('作业记录不存在');
    if (op === 'delete') {
      if (!canDeleteDemoResource()) throw new Error('仅工作室主理人或平台超管可删除作业记录');
      list.splice(idx, 1);
      saveDemoDb(db);
      return { ok: true, deletedId: payload.id };
    }
    const cur = list[idx];
    const sess = getSession();
    const updated = {
      ...cur,
      status: ['reviewed', 'returned', 'submitted'].includes(payload.status) ? payload.status : 'reviewed',
      reviewComment: String(payload.reviewComment !== undefined ? payload.reviewComment : (cur.reviewComment || '')).trim(),
      reviewRating: Number.isFinite(Number(payload.reviewRating)) ? Math.max(0, Math.min(5, Math.round(Number(payload.reviewRating)))) : (Number(cur.reviewRating) || 0),
      reviewedBy: (sess && sess.user && sess.user.name) || '导师',
      reviewTime: nowStr()
    };
    list[idx] = updated;
    saveDemoDb(db);
    return { ok: true, homework: updated };
  }

  async function listLeadSubmissions(targetTenantId, filter = {}) {
    if (getMode() === 'cloud') {
      return await callCloudHttp('pcListLeadSubmissions', { targetTenantId, ...filter });
    }
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    const list = (db.leadSubmissions || []).filter(s => {
      if (!s || s.tenantId !== tid) return false;
      if (filter.leadMagnetId && s.leadMagnetId !== filter.leadMagnetId) return false;
      if (filter.linkCode && String(s.linkCode || '').toUpperCase() !== String(filter.linkCode).toUpperCase()) return false;
      return true;
    }).slice().sort((a, b) => String(b.createTime || '').localeCompare(String(a.createTime || '')));
    return { ok: true, submissions: list };
  }

  async function manageLibrary(targetTenantId, op = 'save', payload = {}) {
    if (getMode() === 'cloud') {
      return await callCloudHttp('pcManageLibrary', { targetTenantId, op, ...payload });
    }
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    const list = Array.isArray(db.libraryDocs) ? db.libraryDocs : (db.libraryDocs = []);
    const sess = getSession();
    const ensureValidFolder = (rawFid) => {
      const fid = String(rawFid || '').trim();
      if (!fid) return '';
      const hit = list.find(x => x && x.id === fid && x.tenantId === tid && x.nodeType === 'folder');
      if (!hit) throw new Error('目标文件夹不存在');
      return fid;
    };
    if (op === 'createFolder') {
      const title = String(payload.title || '').trim().slice(0, 60);
      if (!title) throw new Error('请填写文件夹名称');
      const parentId = ensureValidFolder(payload.parentId);
      if (list.some(x => x && x.tenantId === tid && x.nodeType === 'folder' && String(x.parentId || '') === parentId && String(x.title || '').trim() === title)) {
        throw new Error('当前目录下已存在同名文件夹');
      }
      const doc = {
        id: 'FLD-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4),
        tenantId: tid,
        nodeType: 'folder',
        title,
        parentId,
        folderId: '',
        isPublic: false,
        fileName: '',
        fileExt: '',
        fileSize: 0,
        fileId: '',
        fileUrl: '',
        category: '',
        summary: '',
        uploadBy: (sess && sess.user && sess.user.name) || '导师',
        createTime: nowStr(),
        updateTime: nowStr()
      };
      list.unshift(doc);
      saveDemoDb(db);
      return { ok: true, doc };
    }
    if (op === 'rename') {
      const it = list.find(x => x.id === payload.id && x.tenantId === tid);
      if (!it) throw new Error('目标不存在');
      const title = String(payload.title || '').trim().slice(0, 120);
      if (!title) throw new Error('名称不能为空');
      if (it.nodeType === 'folder') {
        const pid = String(it.parentId || '');
        if (list.some(x => x && x.id !== it.id && x.tenantId === tid && x.nodeType === 'folder' && String(x.parentId || '') === pid && String(x.title || '').trim() === title)) {
          throw new Error('当前目录下已存在同名文件夹');
        }
        it.title = title.slice(0, 60);
      } else {
        const ext = it.fileExt || ((it.fileName || '').match(/\.([a-z0-9]+)$/i) || [])[1] || '';
        it.title = title;
        it.fileName = ext && !title.toLowerCase().endsWith('.' + ext.toLowerCase()) ? `${title}.${ext}` : title;
      }
      it.updateTime = nowStr();
      saveDemoDb(db);
      return { ok: true, doc: it };
    }
    if (op === 'move') {
      const it = list.find(x => x.id === payload.id && x.tenantId === tid);
      if (!it) throw new Error('目标不存在');
      const targetFolderId = ensureValidFolder(payload.targetFolderId);
      if (it.nodeType === 'folder') {
        if (targetFolderId === it.id) throw new Error('不能将文件夹移动到自身目录下');
        let cur = targetFolderId;
        let guard = 0;
        while (cur && guard < 30) {
          if (cur === it.id) throw new Error('不能将文件夹移动到其子文件夹下');
          const f = list.find(x => x && x.tenantId === tid && x.nodeType === 'folder' && x.id === cur);
          cur = f ? String(f.parentId || '') : '';
          guard += 1;
        }
        if (list.some(x => x && x.id !== it.id && x.tenantId === tid && x.nodeType === 'folder' && String(x.parentId || '') === targetFolderId && String(x.title || '').trim() === String(it.title || '').trim())) {
          throw new Error('目标目录下已存在同名文件夹');
        }
        it.parentId = targetFolderId;
      } else {
        it.folderId = targetFolderId;
      }
      it.updateTime = nowStr();
      saveDemoDb(db);
      return { ok: true, doc: it };
    }
    if (op === 'delete') {
      if (!canDeleteDemoResource()) throw new Error('仅工作室主理人或平台超管可删除资料');
      const idx = list.findIndex(x => x.id === payload.id && x.tenantId === tid);
      if (idx < 0) throw new Error('资料不存在');
      const target = list[idx];
      if (target && target.nodeType === 'folder') {
        const fallbackFolderId = String(target.parentId || '');
        const movedChildIds = [];
        list.forEach(ch => {
          if (!ch || ch.tenantId !== tid || ch.id === target.id) return;
          if (ch.nodeType === 'folder' && String(ch.parentId || '') === target.id) {
            ch.parentId = fallbackFolderId;
            ch.updateTime = nowStr();
            movedChildIds.push(ch.id);
          } else if (ch.nodeType !== 'folder' && String(ch.folderId || '') === target.id) {
            ch.folderId = fallbackFolderId;
            ch.updateTime = nowStr();
            movedChildIds.push(ch.id);
          }
        });
        list.splice(idx, 1);
        saveDemoDb(db);
        return { ok: true, deletedId: payload.id, deletedFolder: true, fallbackFolderId, movedChildIds };
      }
      list.splice(idx, 1);
      saveDemoDb(db);
      return { ok: true, deletedId: payload.id, storageUsage: computeDemoStorageUsage(db, tid) };
    }
    if (op === 'togglePublic') {
      const it = list.find(x => x.id === payload.id && x.tenantId === tid);
      if (!it) throw new Error('资料不存在');
      if (it.nodeType === 'folder') throw new Error('文件夹不支持单独设为公开');
      it.isPublic = !it.isPublic;
      it.updateTime = nowStr();
      saveDemoDb(db);
      return { ok: true, doc: it };
    }
    const id = payload.id || ('LIB-' + Date.now().toString(36));
    const idx = list.findIndex(x => x.id === id && x.tenantId === tid);
    const existing = idx >= 0 ? list[idx] : null;
    const folderId = ensureValidFolder(payload.folderId !== undefined ? payload.folderId : ((existing && existing.folderId) || ''));
    const fileName = String(payload.fileName !== undefined ? payload.fileName : ((existing && existing.fileName) || '')).trim();
    const title = String(payload.title !== undefined ? payload.title : ((existing && existing.title) || fileName.replace(/\.[^.]+$/, ''))).trim();
    if (!title) throw new Error('请填写资料标题');
    const extMatch = (fileName || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    const doc = {
      ...(existing || {}),
      id,
      tenantId: tid,
      nodeType: 'file',
      folderId,
      title,
      category: String(payload.category !== undefined ? payload.category : ((existing && existing.category) || '课件资料')).trim(),
      fileName: fileName || title,
      fileExt: (extMatch && extMatch[1]) || (existing && existing.fileExt) || '',
      fileSize: Math.max(0, Number(payload.fileSize !== undefined ? payload.fileSize : (existing ? existing.fileSize : 0)) || 0),
      fileId: String(payload.fileId !== undefined ? payload.fileId : ((existing && existing.fileId) || '')).trim(),
      fileUrl: String(payload.fileUrl !== undefined ? payload.fileUrl : ((existing && existing.fileUrl) || '')).trim(),
      isPublic: payload.isPublic !== undefined ? !!payload.isPublic : (existing ? !!existing.isPublic : true),
      summary: String(payload.summary !== undefined ? payload.summary : ((existing && existing.summary) || '')).trim(),
      uploadBy: (existing && existing.uploadBy) || (sess && sess.user && sess.user.name) || '导师',
      createTime: (existing && existing.createTime) || nowStr(),
      updateTime: nowStr()
    };
    if (idx >= 0) list[idx] = doc;
    else list.unshift(doc);
    saveDemoDb(db);
    return { ok: true, doc, storageUsage: computeDemoStorageUsage(db, tid) };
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

  function arrayBufferToBase64(buf) {
    const bytes = new Uint8Array(buf);
    const sliceLen = 0x8000;
    const chunks = [];
    for (let i = 0; i < bytes.length; i += sliceLen) {
      chunks.push(String.fromCharCode.apply(null, bytes.subarray(i, i + sliceLen)));
    }
    return root.btoa(chunks.join(''));
  }

  function readFileAsArrayBuffer(fileObj) {
    if (fileObj && typeof fileObj.arrayBuffer === 'function') {
      return fileObj.arrayBuffer();
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('读取本地文件失败'));
      reader.readAsArrayBuffer(fileObj);
    });
  }

  const DEFAULT_DEMO_STORAGE_QUOTA = 10 * 1024 * 1024 * 1024;
  const MAX_DOC_UPLOAD_BYTES = 50 * 1024 * 1024;
  const MAX_MEDIA_UPLOAD_BYTES = 200 * 1024 * 1024;
  const MAX_FALLBACK_CHUNK_BYTES = 15 * 1024 * 1024;
  const MEDIA_EXT_RE = /\.(mp4|mov|m4v|webm|mp3|m4a|wav|aac)(\?|#|$)/i;

  function isMediaFileName(name) {
    return MEDIA_EXT_RE.test(String(name || '').trim());
  }

  function getMaxUploadBytes(fileName) {
    return isMediaFileName(fileName) ? MAX_MEDIA_UPLOAD_BYTES : MAX_DOC_UPLOAD_BYTES;
  }

  function computeDemoStorageUsage(db, tid) {
    const seen = new Set();
    let usedBytes = 0;
    let fileCount = 0;
    let libraryCount = 0;
    let courseAttachmentCount = 0;
    let deliverableCount = 0;
    const track = (fileId, fileSize, key, kind) => {
      const sz = Math.max(0, Number(fileSize) || 0);
      const fid = String(fileId || '').trim();
      if (!fid && sz <= 0) return;
      const dedup = fid ? `fid:${fid}` : `raw:${key}`;
      if (seen.has(dedup)) return;
      seen.add(dedup);
      usedBytes += sz;
      fileCount += 1;
      if (kind === 'library') libraryCount += 1;
      else if (kind === 'course') courseAttachmentCount += 1;
      else if (kind === 'deliverable') deliverableCount += 1;
    };
    (Array.isArray(db && db.libraryDocs) ? db.libraryDocs : []).forEach((d, idx) => {
      if (d && d.tenantId === tid && d.nodeType !== 'folder') track(d.fileId, d.fileSize, `lib_${d.id || idx}`, 'library');
    });
    (Array.isArray(db && db.products) ? db.products : []).forEach((p, pidx) => {
      if (!p || p.tenantId !== tid || !Array.isArray(p.stages)) return;
      p.stages.forEach((st, sidx) => {
        ((st && st.nodes) || []).forEach((nd, nidx) => {
          ((nd && nd.attachments) || []).forEach((att, aidx) => {
            if (att) track(att.fileId, att.fileSize, `att_${p.id || pidx}_${sidx}_${nidx}_${aidx}`, 'course');
          });
        });
      });
    });
    (Array.isArray(db && db.projects) ? db.projects : []).forEach((proj, jidx) => {
      if (!proj || proj.tenantId !== tid || !Array.isArray(proj.deliverables)) return;
      proj.deliverables.forEach((dl, didx) => {
        if (dl) track(dl.fileId, dl.fileSize, `dl_${proj.id || jidx}_${didx}`, 'deliverable');
      });
    });
    const tenant = (Array.isArray(db && db.tenants) ? db.tenants : []).find(t => t && t.tenantId === tid);
    const quotaBytes = Number(tenant && tenant.storageQuotaBytes) > 0 ? Number(tenant.storageQuotaBytes) : DEFAULT_DEMO_STORAGE_QUOTA;
    return {
      usedBytes,
      quotaBytes,
      remainingBytes: Math.max(0, quotaBytes - usedBytes),
      usagePercent: quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 1000) / 10) : 0,
      fileCount,
      libraryCount,
      courseAttachmentCount,
      deliverableCount
    };
  }

  function uploadFileToCosDirect(sign, fileObj, onProgress) {
    const FormDataCtor = root.FormData;
    if (typeof FormDataCtor !== 'function') {
      const err = new Error('当前环境不支持 FormData 直传');
      err.isNetworkOrCorsError = true;
      return Promise.reject(err);
    }
    const formData = new FormDataCtor();
    formData.append('key', sign.cloudPath);
    if (sign.authorization) formData.append('Signature', sign.authorization);
    if (sign.token) formData.append('x-cos-security-token', sign.token);
    if (sign.cosFileId) formData.append('x-cos-meta-fileid', sign.cosFileId);
    // COS 表单 POST 规定 file 必须是最后一个字段
    formData.append('file', fileObj);

    if (typeof root.XMLHttpRequest === 'function') {
      return new Promise((resolve, reject) => {
        const xhr = new root.XMLHttpRequest();
        xhr.open('POST', sign.url, true);
        if (xhr.upload && typeof onProgress === 'function') {
          xhr.upload.onprogress = evt => {
            if (evt && evt.lengthComputable && evt.total > 0) {
              const pct = Math.min(95, Math.max(1, Math.round((evt.loaded / evt.total) * 95)));
              onProgress(pct);
            }
          };
        }
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve({ ok: true, status: xhr.status });
            return;
          }
          const err = new Error(`云存储 COS 直传返回异常 (${xhr.status})`);
          err.status = xhr.status;
          err.isCosError = true;
          reject(err);
        };
        xhr.onerror = () => {
          const err = new Error('直传云存储网络或跨域(CORS)被拦截');
          err.isNetworkOrCorsError = true;
          reject(err);
        };
        xhr.ontimeout = () => {
          const err = new Error('直传云存储超时，请检查网络后重试');
          err.isNetworkOrCorsError = true;
          reject(err);
        };
        xhr.send(formData);
      });
    }

    return root.fetch(sign.url, { method: 'POST', body: formData }).then(resp => {
      if (!resp.ok) {
        const err = new Error(`云存储 COS 直传返回异常 (${resp.status})`);
        err.status = resp.status;
        err.isCosError = true;
        throw err;
      }
      return { ok: true, status: resp.status };
    });
  }

  async function uploadDeliverableFile(targetTenantId, projectId, fileObj, onProgress) {
    if (!fileObj) throw new Error('请选择要上传的文件');
    const sess = getSession();
    if (!sess || !sess.user) throw new Error('请先登录');
    const tid = resolveEffectiveDemoTenantId(targetTenantId);

    const isCloud = getMode() === 'cloud';
    const isDirectCloudHttp = isCloud && !isUsingLocalProxy();
    const isMedia = isMediaFileName(fileObj.name);
    const maxBytes = getMaxUploadBytes(fileObj.name);
    if (fileObj.size > maxBytes) {
      throw new Error(isMedia ? '音视频单文件不能超过 200MB' : '文档与图片单文件不能超过 50MB');
    }

    if (isCloud) {
      let signRes = null;
      let directErr = null;
      try {
        signRes = await callCloudHttp('pcGetUploadSign', {
          targetTenantId: tid,
          projectId,
          fileName: fileObj.name || 'deliverable.pdf',
          fileSize: Number(fileObj.size) || 0,
          contentType: fileObj.type || 'application/octet-stream'
        });
      } catch (err) {
        if (err && (err.code === 'STORAGE_QUOTA_EXCEEDED' || err.code === 'FILE_TOO_LARGE' || /存储空间不足|不能超过/.test(err.message || ''))) {
          throw err;
        }
        directErr = err;
      }

      if (signRes && signRes.ok && signRes.url && signRes.fileId) {
        try {
          if (typeof onProgress === 'function') onProgress(2);
          await uploadFileToCosDirect(signRes, fileObj, onProgress);
          const tmpRes = await callCloudHttp('pcGetFileTempUrl', { fileId: signRes.fileId }).catch(() => null);
          if (typeof onProgress === 'function') onProgress(100);
          return {
            ok: true,
            mode: 'cloud',
            direct: true,
            fileId: signRes.fileId,
            fileName: signRes.fileName || fileObj.name || 'deliverable.pdf',
            fileSize: Number(fileObj.size) || 0,
            fileUrl: (tmpRes && tmpRes.url) || '',
            storageUsage: signRes.storageUsage || null
          };
        } catch (err) {
          directErr = err;
        }
      }

      // 超过 15MB 无法走网关分片降级，明确给出云存储 CORS / 配置指引
      if (fileObj.size > MAX_FALLBACK_CHUNK_BYTES) {
        if (directErr && (directErr.isNetworkOrCorsError || directErr.isCosError)) {
          const origin = (root.location && root.location.origin && root.location.origin !== 'null') ? root.location.origin : '当前域名';
          throw new Error(`大文件直传被云存储拦截：请在微信云开发控制台「云存储 → 安全配置 → 跨域访问(CORS)」中将 ${origin} 加入白名单（允许 POST/PUT/GET）后重试`);
        }
        throw directErr || new Error('大文件直传失败，请检查云函数 WX_APPID/WX_APPSECRET 与云存储 CORS 配置');
      }
    }

    if (isDirectCloudHttp) {
      const CHUNK_RAW_BYTES = 280 * 1024; // 280KB -> ~373KB base64, safely below CloudBase HTTP 1MB cap
      if (fileObj.size <= CHUNK_RAW_BYTES) {
        if (typeof onProgress === 'function') onProgress(30);
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('读取本地文件失败'));
          reader.readAsDataURL(fileObj);
        });
        const res = await callCloudHttp('pcUploadDeliverable', {
          targetTenantId: tid,
          projectId,
          fileName: fileObj.name || 'deliverable.pdf',
          contentType: fileObj.type || 'application/octet-stream',
          base64
        });
        if (typeof onProgress === 'function') onProgress(100);
        return res;
      }

      const arrBuf = await readFileAsArrayBuffer(fileObj);
      const totalBytes = arrBuf.byteLength;
      const totalChunks = Math.ceil(totalBytes / CHUNK_RAW_BYTES);
      const uploadId = 'UP' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const chunkFileIds = new Array(totalChunks);
      let completedChunks = 0;
      let nextIdx = 0;

      const worker = async () => {
        while (nextIdx < totalChunks) {
          const idx = nextIdx++;
          const start = idx * CHUNK_RAW_BYTES;
          const end = Math.min(totalBytes, start + CHUNK_RAW_BYTES);
          const chunkB64 = arrayBufferToBase64(arrBuf.slice(start, end));
          const partRes = await callCloudHttp('pcUploadDeliverableChunk', {
            targetTenantId: tid,
            uploadId,
            chunkIndex: idx,
            totalChunks,
            base64: chunkB64
          });
          if (!partRes || !partRes.ok || !partRes.chunkFileId) {
            throw new Error((partRes && partRes.msg) || `第 ${idx + 1}/${totalChunks} 分片上传失败`);
          }
          chunkFileIds[idx] = partRes.chunkFileId;
          completedChunks += 1;
          if (typeof onProgress === 'function') {
            onProgress(Math.min(92, Math.round((completedChunks / totalChunks) * 90)));
          }
        }
      };

      const concurrency = Math.min(2, totalChunks);
      await Promise.all(Array.from({ length: concurrency }, () => worker()));

      if (typeof onProgress === 'function') onProgress(95);
      const finalRes = await callCloudHttp('pcFinishDeliverableChunkUpload', {
        targetTenantId: tid,
        projectId,
        uploadId,
        fileName: fileObj.name || 'deliverable.pdf',
        contentType: fileObj.type || 'application/octet-stream',
        totalChunks,
        chunkFileIds
      });
      if (typeof onProgress === 'function') onProgress(100);
      return finalRes;
    }

    const base64 = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('读取本地文件失败'));
      reader.readAsDataURL(fileObj);
    });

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
    if (typeof onProgress === 'function') onProgress(100);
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
        scene: options.scene ? String(options.scene).trim().slice(0, 32) : '',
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
      brandTitle: String(payload.brandTitle || '果石空间').trim() || '果石空间',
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
        wechat: String(payload.wechat || '').trim() || 'guoshi_space',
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

  async function uploadImage(targetTenantId, { base64, folder = 'product_assets', fileName = 'cover.jpg' } = {}) {
    if (getMode() === 'cloud') {
      return await callCloudHttp('pcUploadImage', { targetTenantId, base64, folder, fileName });
    }
    return { ok: true, fileId: '', url: String(base64 || ''), demoMode: true };
  }

  const DEFAULT_DEMO_BILLING = {
    wechatQrUrl: '',
    alipayQrUrl: '',
    bankInfo: '',
    advisorWechat: 'guoshi_space',
    advisorPhone: '',
    standardPrice: 2980,
    flagshipPrice: 5980,
    reviewSilentMode: false,
    showTestTools: false,
    plans: [
      {
        id: 'plan_std_year',
        name: '标准独立品牌版',
        price: 2980,
        days: 365,
        unitLabel: '年',
        badge: '推荐',
        desc: '独立品牌小程序门户 · 电子宣传单图文排版 · 专属太阳码 · 10+42 交付驾驶舱'
      },
      {
        id: 'plan_flg_year',
        name: '旗舰私董交付版',
        price: 5980,
        days: 365,
        unitLabel: '年',
        badge: '',
        desc: '含标准版全部能力 · 多助教协同账号 · 私董圈子与高级获客雷达 · 1V1 上线陪跑'
      }
    ],
    notice: '扫码付款时请务必在转账备注中填写上方订单编号，付款后点击「我已付款，提交核验」，平台核实到账后 5 分钟内为您一键转正。'
  };

  async function getBillingConfig() {
    if (getMode() === 'cloud') return await callCloudHttp('pcGetBillingConfig', {});
    const db = getDemoDb();
    const merged = { ...DEFAULT_DEMO_BILLING, ...(db.billingConfig || {}) };
    if (!Array.isArray(merged.plans) || !merged.plans.length) {
      merged.plans = DEFAULT_DEMO_BILLING.plans.map(p => ({ ...p }));
    }
    return { ok: true, config: merged };
  }

  async function saveBillingConfig(cfg) {
    if (getMode() === 'cloud') return await callCloudHttp('pcSaveBillingConfig', cfg || {});
    const db = getDemoDb();
    db.billingConfig = { ...DEFAULT_DEMO_BILLING, ...(db.billingConfig || {}), ...(cfg || {}) };
    saveDemoDb(db);
    return { ok: true, config: db.billingConfig };
  }

  async function submitUpgradeOrder(payload) {
    if (getMode() === 'cloud') return await callCloudHttp('pcSubmitUpgradeOrder', payload || {});
    const db = getDemoDb();
    const t = db.tenants.find(x => x.tenantId === payload.tenantId);
    if (!t) throw new Error('工作室不存在');
    const now = new Date();
    const pad2 = n => String(n).padStart(2, '0');
    const days = Math.max(1, Math.round(Number(payload.days) || (Number(payload.years) || 1) * 365));
    const order = {
      id: `uo_${Date.now()}`,
      orderNo: payload.orderNo || `ORD${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}${String(Date.now()).slice(-5)}`,
      tenantId: t.tenantId,
      studioName: t.studioName,
      mentorName: t.mentorName,
      ownerPhone: t.ownerPhone,
      planId: payload.planId || '',
      plan: payload.plan || '标准独立品牌版',
      unitLabel: payload.unitLabel || `${days}天`,
      years: Math.max(1, Math.round((days / 365) * 10) / 10),
      days,
      amount: Number(payload.amount) || 2980,
      payChannel: payload.payChannel || '微信扫码',
      payerNote: payload.payerNote || '',
      status: 'pending',
      createdAt: `${todayStr(0)} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`,
      createdTs: Date.now()
    };
    if (!Array.isArray(db.upgradeOrders)) db.upgradeOrders = [];
    db.upgradeOrders.unshift(order);
    saveDemoDb(db);
    return { ok: true, order };
  }

  async function listUpgradeOrders(tenantId = '') {
    if (getMode() === 'cloud') return await callCloudHttp('pcListUpgradeOrders', { tenantId });
    const db = getDemoDb();
    const list = Array.isArray(db.upgradeOrders) ? db.upgradeOrders : [];
    const filtered = tenantId ? list.filter(o => o.tenantId === tenantId) : list;
    return { ok: true, orders: filtered };
  }

  async function reviewUpgradeOrder(orderId, decision = 'approve', remark = '') {
    if (getMode() === 'cloud') return await callCloudHttp('pcReviewUpgradeOrder', { orderId, decision, remark });
    const db = getDemoDb();
    const list = Array.isArray(db.upgradeOrders) ? db.upgradeOrders : [];
    const order = list.find(o => o.id === orderId);
    if (!order) throw new Error('订购单不存在');
    const now = new Date();
    const pad2 = n => String(n).padStart(2, '0');
    const stamp = `${todayStr(0)} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    if (decision === 'reject') {
      order.status = 'rejected';
      order.reviewedAt = stamp;
      order.reviewRemark = remark || '未核实到账';
      saveDemoDb(db);
      return { ok: true, order };
    }
    const r = await renewTenant(order.tenantId, {
      mode: 'extend',
      days: order.days || 365,
      plan: order.plan,
      amount: order.amount,
      payChannel: order.payChannel,
      remark: `订购单 ${order.orderNo} 核验到账转正${remark ? `（${remark}）` : ''}`
    });
    const db2 = getDemoDb();
    const o2 = (db2.upgradeOrders || []).find(o => o.id === orderId);
    if (o2) {
      o2.status = 'approved';
      o2.reviewedAt = stamp;
      o2.reviewRemark = remark;
      o2.newExpireTime = (r.tenant && r.tenant.expireTime) || '';
      saveDemoDb(db2);
    }
    return { ok: true, order: o2 || order, tenant: r.tenant };
  }

  async function resetVisitorIdentity(targetTenantId, openid) {
    if (getMode() === 'cloud') {
      return await callCloudHttp('pcResetVisitorIdentity', { targetTenantId, openid });
    }
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    if (Array.isArray(db.visitors)) {
      db.visitors = db.visitors.filter(v => !(v && v.tenantId === tid && v.openid === openid));
      saveDemoDb(db);
    }
    return { ok: true, resetOpenId: openid };
  }

  async function createQrLogin(envVersion = 'trial') {
    if (getMode() !== 'cloud') {
      return { ok: false, demo: true, msg: '本地演示模式不支持真实微信扫码，请切换「账号密码登录」或连接微信云开发' };
    }
    try {
      return await callCloudHttp('pcQrLoginCreate', { envVersion }, false);
    } catch (err) {
      return { ok: false, msg: (err && err.message) || '生成微信登录码失败' };
    }
  }

  async function pollQrLogin(ticket) {
    if (getMode() !== 'cloud') return { ok: true, status: 'expired' };
    try {
      const res = await callCloudHttp('pcQrLoginPoll', { ticket }, false);
      if (res && res.ok && res.status === 'confirmed' && res.token && res.user) {
        const sess = { mode: 'cloud', token: res.token, user: res.user, tenant: res.tenant || null };
        setSession(sess);
        return { ok: true, status: 'confirmed', session: sess };
      }
      return res;
    } catch (err) {
      return { ok: false, msg: (err && err.message) || '查询扫码状态失败' };
    }
  }

  async function manageContract(targetTenantId, op = 'list', payload = {}) {
    if (getMode() === 'cloud') {
      return await callCloudHttp('pcManageContract', { targetTenantId, op, ...payload });
    }
    const tid = resolveEffectiveDemoTenantId(targetTenantId);
    const db = getDemoDb();
    if (!Array.isArray(db.contracts)) db.contracts = [];
    const t = db.tenants.find(x => x.tenantId === tid);
    const studioEsignConfig = (t && t.esignConfig) || { templateId: '', orgName: (t && t.studioName) || '果石空间工作室', notifySms: true, defaultPdfFileId: '', defaultPdfName: '' };
    if (op === 'list' || op === 'config') {
      return {
        ok: true,
        contracts: db.contracts.filter(c => c.tenantId === tid),
        esignReady: false,
        esignEnv: 'test',
        missingKeys: ['ESS_SECRET_ID', 'ESS_SECRET_KEY', 'ESS_OPERATOR_USER_ID'],
        mpAppId: 'wx371151823f6f3edf',
        studioEsignConfig
      };
    }
    if (op === 'saveConfig') {
      if (t) {
        t.esignConfig = { ...studioEsignConfig, ...payload, updatedAt: nowStr() };
        saveDemoDb(db);
      }
      return { ok: true, studioEsignConfig: (t && t.esignConfig) || studioEsignConfig };
    }
    throw new Error('本地演示模式无法调用腾讯电子签接口，请连接微信云开发并配置 ESS_* 环境变量');
  }

  async function platformContracts(op = 'list', payload = {}) {
    if (getMode() === 'cloud') {
      return await callCloudHttp('pcPlatformContracts', { op, ...payload });
    }
    const db = getDemoDb();
    if (!Array.isArray(db.contracts)) db.contracts = [];
    const defaultCfg = { orgName: '北京果石教育科技有限公司', signProvider: 'native', defaultAgreementText: '', templateId: '', notifySms: true };
    if (op === 'list' || op === 'config') {
      return { ok: true, contracts: db.contracts, tenants: db.tenants || [], platformContractConfig: db.platformContractConfig || defaultCfg, esignReady: false, esignEnv: 'test', missingKeys: [] };
    }
    if (op === 'saveConfig') {
      db.platformContractConfig = { ...(db.platformContractConfig || defaultCfg), ...payload, updatedAt: nowStr() };
      saveDemoDb(db);
      return { ok: true, platformContractConfig: db.platformContractConfig };
    }
    throw new Error('请连接微信云开发后发起或管理平台电子合同');
  }

  function resetDemoDb() {
    const fresh = buildSeedDemoDb();
    saveDemoDb(fresh);
    return fresh;
  }

  return {
    isProductionMode: () => PRODUCTION_MODE,
    getPortalScope,
    getCloudUrl, setCloudUrl, isForceDemo, setForceDemo, detectLocalProxy, getEffectiveCloudUrl, isUsingLocalProxy, getProxyInfo,
    getMode, getSession, setSession, logout, testCloudHealth, login, createQrLogin, pollQrLogin,
    loadPlatformOverview, loadPlatformMonitor, updateTenantQuota, createTenant, renewTenant, toggleFreezeTenant, archiveTenant, restoreTenant, purgeTenant,
    getBillingConfig, saveBillingConfig, submitUpgradeOrder, listUpgradeOrders, reviewUpgradeOrder,
    loadStudioDashboard, createProject, updateProject, deleteProject, addSession, updateSession, replySession,
    addDeliverable, updateDeliverable, saveStudioBrand, saveStudioBasicInfo, manageStudioStaff,
    uploadDeliverableFile, getFileTempUrl, isMediaFileName, getMaxUploadBytes, uploadImage, generateWxacode, resetVisitorIdentity, resetDemoDb,
    getPublicBaseUrl, setPublicBaseUrl, buildInviteUrl, buildDispatchUrl,
    buildMiniProgramDispatchPath, buildLeadMagnetMpPath,
    reviewHomework, listLeadSubmissions, manageLibrary, manageContract, platformContracts,
    listInvites, createInvite, toggleInviteStatus, deleteInvite, getPublicInviteInfo, registerByInvite,
    saveSiteConfig, manageProduct, manageOrder, manageCircle, manageLeadMagnet, manageDispatchLink, manageCase
  };
});
