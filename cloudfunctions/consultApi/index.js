// cloudfunctions/consultApi/index.js
// 果石空间 · 多导师 SaaS 平台云开发核心接口
// 支持：小程序 wx.cloud.callFunction 内调 / CloudBase HTTP 触发器 / 微信官方 API 代理
const crypto = require('crypto');
const cloud = require('wx-server-sdk');

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
});

const db = cloud.database();
const _ = db.command;

const COL_TENANTS = 'zy_tenants';
const COL_STAFF = 'zy_staff_users';
const COL_PROJECTS = 'zy_projects';
const COL_CLIENT_PASS = 'zy_client_passwords';
const COL_VISITS = 'zy_brochure_visits';
const COL_VISITORS = 'zy_visitors';
const COL_MP_SESSIONS = 'zy_mp_sessions';
const COL_INVITES = 'zy_invites';
const COL_PRODUCTS = 'zy_products';
const COL_CIRCLES = 'zy_circles';
const COL_LEAD_MAGNETS = 'zy_lead_magnets';
const COL_DISPATCH_LINKS = 'zy_dispatch_links';
const COL_CASES = 'zy_cases';
const COL_BILLING_CFG = 'zy_platform_config';
const COL_UPGRADE_ORDERS = 'zy_upgrade_orders';
const COL_ORDERS = 'zy_orders';
const COL_HOMEWORKS = 'zy_homeworks';
const COL_LEAD_SUBMISSIONS = 'zy_lead_submissions';
const COL_LIBRARY = 'zy_studio_library';
const COL_AUDIT_LOGS = 'zy_audit_logs';
const COL_API_ERRORS = 'zy_api_errors';
const COL_PC_QR_LOGINS = 'zy_pc_qr_logins';
const COL_CONTRACTS = 'zy_contracts';
const INVITE_CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const DEFAULT_CASE_TAGS = ['高客单转型', 'IP变现', '黑卡发售', '团队复制', '私域成交'];

const PC_TOKEN_SECRET = process.env.PC_TOKEN_SECRET || 'zhenyan_saas_pc_secret_2026';
const PLATFORM_PASSCODE = process.env.PLATFORM_PASSCODE || '9999';
const USING_DEFAULT_SECRET = !process.env.PC_TOKEN_SECRET;
const USING_DEFAULT_PASSCODE = !process.env.PLATFORM_PASSCODE;
const PC_TOKEN_TTL_MS = 7 * 24 * 3600 * 1000;
const DB_BATCH_SIZE = 100;

function safeEqualString(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPassword(plain) {
  const pwd = String(plain || '').trim();
  if (!pwd) return '';
  if (pwd.startsWith('scrypt$')) return pwd;
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pwd, salt, 32).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(plain, stored) {
  const pwd = String(plain || '').trim();
  const target = String(stored || '').trim();
  if (!pwd || !target) return { ok: false, needsUpgrade: false };
  if (target.startsWith('scrypt$')) {
    const parts = target.split('$');
    if (parts.length !== 3) return { ok: false, needsUpgrade: false };
    const [, salt, expectedHex] = parts;
    const derived = crypto.scryptSync(pwd, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return { ok: false, needsUpgrade: false };
    return { ok: crypto.timingSafeEqual(derived, expected), needsUpgrade: false };
  }
  const ok = safeEqualString(pwd, target);
  return { ok, needsUpgrade: ok };
}

const CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
};

const DELIVERY_STEPS = [
  { step: 1, code: '01', title: '资质初筛' },
  { step: 2, code: '02', title: '深度问诊' },
  { step: 3, code: '03', title: '全案输出' },
  { step: 4, code: '04', title: '陪跑落地' },
  { step: 5, code: '05', title: '复盘迭代' }
];

function formatNow() {
  const now = new Date(Date.now() + 8 * 3600 * 1000);
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const hh = String(now.getUTCHours()).padStart(2, '0');
  const mm = String(now.getUTCMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

function formatDate(date) {
  const now = new Date(date.getTime() + 8 * 3600 * 1000);
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(base, days) {
  const d = new Date(base.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

function wrapResponse(isHttp, payload, statusCode = 200) {
  if (!isHttp) return payload;
  return {
    isBase64Encoded: false,
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(payload)
  };
}

function getHeaderInsensitive(headers, name) {
  if (!headers || typeof headers !== 'object') return '';
  const target = name.toLowerCase();
  const key = Object.keys(headers).find(k => k.toLowerCase() === target);
  return key ? String(headers[key] || '') : '';
}

function parseIncomingEvent(rawEvent) {
  const evt = rawEvent || {};
  const isHttp = !!(
    evt.httpMethod ||
    (evt.requestContext && evt.requestContext.http)
  );
  const method = (
    evt.httpMethod ||
    (evt.requestContext && evt.requestContext.http && evt.requestContext.http.method) ||
    'POST'
  ).toUpperCase();

  let payload = {};
  if (isHttp) {
    if (evt.queryStringParameters && typeof evt.queryStringParameters === 'object') {
      payload = { ...evt.queryStringParameters };
    }
    if (evt.body) {
      let rawBody = evt.body;
      if (typeof rawBody === 'string') {
        if (evt.isBase64Encoded) {
          rawBody = Buffer.from(rawBody, 'base64').toString('utf8');
        }
        try {
          const parsed = JSON.parse(rawBody);
          if (parsed && typeof parsed === 'object') {
            payload = { ...payload, ...parsed };
          }
        } catch (e) {}
      } else if (typeof rawBody === 'object') {
        payload = { ...payload, ...rawBody };
      }
    }
    const authHeader = getHeaderInsensitive(evt.headers, 'authorization');
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      payload._token = authHeader.slice(7).trim();
    } else if (payload.token) {
      payload._token = String(payload.token).trim();
    }
  } else {
    payload = { ...evt };
    if (payload.token) {
      payload._token = String(payload.token).trim();
    }
  }

  return { isHttp, method, payload };
}

async function ensureCollection(name) {
  try {
    await db.createCollection(name);
  } catch (err) {
    // 集合已存在时忽略错误
  }
}

async function listAllDocs(colName) {
  await ensureCollection(colName);
  const all = [];
  let offset = 0;
  while (true) {
    const res = await db.collection(colName).skip(offset).limit(DB_BATCH_SIZE).get();
    const batch = (res && res.data) || [];
    all.push(...batch);
    if (batch.length < DB_BATCH_SIZE) break;
    offset += batch.length;
  }
  return all;
}

async function listWhereDocs(colName, whereObj) {
  await ensureCollection(colName);
  const all = [];
  let offset = 0;
  while (true) {
    const res = await db.collection(colName).where(whereObj).skip(offset).limit(DB_BATCH_SIZE).get();
    const batch = (res && res.data) || [];
    all.push(...batch);
    if (batch.length < DB_BATCH_SIZE) break;
    offset += batch.length;
  }
  return all;
}

async function getDoc(colName, id) {
  if (!id) return null;
  await ensureCollection(colName);
  try {
    const res = await db.collection(colName).doc(String(id)).get();
    return (res && res.data) || null;
  } catch (err) {
    return null;
  }
}

async function setDoc(colName, id, data) {
  await ensureCollection(colName);
  const clean = { ...data };
  delete clean._id;
  await db.collection(colName).doc(String(id)).set({ data: clean });
  return { _id: String(id), ...clean };
}

async function deleteDoc(colName, id) {
  if (!id) return false;
  await ensureCollection(colName);
  try {
    await db.collection(colName).doc(String(id)).remove();
    return true;
  } catch (err) {
    return false;
  }
}

async function deleteDocsByTenant(colName, tenantId) {
  if (!tenantId) return 0;
  const docs = await listWhereDocs(colName, { tenantId }).catch(() => []);
  let count = 0;
  for (const d of docs) {
    const docId = d._id || d.id;
    if (docId) {
      const ok = await deleteDoc(colName, docId);
      if (ok) count += 1;
    }
  }
  return count;
}

function isTenantArchived(tenant) {
  return !!(tenant && (tenant.status === 'archived' || tenant.status === 'deleted'));
}

function getTenantStatusInfo(tenant) {
  if (!tenant) return { ok: false, stateKey: 'missing', label: '工作室不存在', daysLeft: 0, isTrial: false, isArchived: false, isFrozen: false };
  const isTrial = tenant.isTrial === true || /体验|试用/.test(String(tenant.plan || ''));
  if (isTenantArchived(tenant)) {
    return { ok: false, stateKey: 'archived', label: '已停用归档', daysLeft: 0, isTrial, isArchived: true, isFrozen: false };
  }
  if (tenant.status === 'frozen') {
    return { ok: false, stateKey: 'frozen', label: '已冻结', daysLeft: 0, isTrial, isArchived: false, isFrozen: true };
  }
  const today = new Date(formatDate(new Date()).replace(/-/g, '/'));
  const expire = new Date(String(tenant.expireTime || '2026-12-31').replace(/-/g, '/'));
  const daysLeft = Math.ceil((expire - today) / 86400000);
  if (daysLeft < 0) {
    return { ok: false, stateKey: 'expired', label: isTrial ? '体验已到期' : '已到期', daysLeft: 0, isTrial, isArchived: false, isFrozen: false };
  }
  const label = isTrial
    ? `体验中 · 剩余 ${daysLeft} 天`
    : `${tenant.plan || '标准版'} · 剩余 ${daysLeft} 天`;
  return { ok: true, stateKey: isTrial ? 'trial' : 'active', label, daysLeft, isTrial, isArchived: false, isFrozen: false };
}

function defaultPasswordFromPhone(phone) {
  const clean = String(phone || '').replace(/\s+/g, '');
  return clean.length >= 6 ? clean.slice(-6) : '123456';
}

function spacedTitle(name) {
  const s = String(name || '').trim();
  return s.length > 0 && s.length <= 8 ? s.split('').join(' ') : s;
}

function buildDefaultBrandForTenant(tenant) {
  const name = (tenant && tenant.studioName) || '果石空间入驻工作室';
  const mentor = (tenant && tenant.mentorName) || '首席导师';
  return {
    presetKey: (tenant && tenant.presetKey) || 'yanjie',
    navTitle: name,
    brandName: spacedTitle(name),
    brandSubtitle: 'PRIVATE CONSULTING STUDIO',
    mission: '让高价值品牌与知识IP打造可持续增长的商业闭环',
    vision: '让每一份专业经验都实现高溢价精准变现',
    philosophy: '所有行业都值得用奢侈品思维重做一遍',
    mentorName: mentor,
    mentorBadge: '严选入驻导师',
    mentorTitle: `${mentor} · 商业顾问工作室主理人`,
    mentorMotto: '“把每次咨询过程留档成确定性业绩战果。”',
    stat1Num: '100+',
    stat1Tag: '深度陪跑学员',
    stat2Num: '5倍+',
    stat2Tag: '平均客单提升',
    stat3Num: '98%',
    stat3Tag: '交付好评率',
    wechat: (tenant && tenant.wechat) || 'guoshi_space',
    phone: (tenant && tenant.ownerPhone) || '400-880-6699'
  };
}

function normalizeHexColor(val, fallback = '') {
  const s = String(val || '').trim();
  if (!s) return fallback;
  const m6 = s.match(/^#?([0-9a-f]{6})$/i);
  if (m6) return '#' + m6[1].toUpperCase();
  const m3 = s.match(/^#?([0-9a-f]{3})$/i);
  if (m3) {
    return '#' + m3[1].split('').map(ch => ch + ch).join('').toUpperCase();
  }
  const hslM = s.match(/^hsl\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)%\s*,\s*(\d+(?:\.\d+)?)%\s*\)$/i);
  if (hslM) {
    const h = ((Number(hslM[1]) % 360) + 360) % 360;
    const sat = Math.max(0, Math.min(100, Number(hslM[2]))) / 100;
    const lig = Math.max(0, Math.min(100, Number(hslM[3]))) / 100;
    const c = (1 - Math.abs(2 * lig - 1)) * sat;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = lig - c / 2;
    let r1 = 0, g1 = 0, b1 = 0;
    if (h < 60) { r1 = c; g1 = x; }
    else if (h < 120) { r1 = x; g1 = c; }
    else if (h < 180) { g1 = c; b1 = x; }
    else if (h < 240) { g1 = x; b1 = c; }
    else if (h < 300) { r1 = x; b1 = c; }
    else { r1 = c; b1 = x; }
    const toHex = n => Math.round((n + m) * 255).toString(16).padStart(2, '0').toUpperCase();
    return `#${toHex(r1)}${toHex(g1)}${toHex(b1)}`;
  }
  return fallback;
}

const VALID_SKIN_PRESETS = ['champagne_gold', 'tech_blue', 'warm_pink', 'vibrant_orange', 'logo_auto', 'custom'];

function sanitizeSkinConfig(raw, prev) {
  if (!raw || typeof raw !== 'object') {
    return (prev && typeof prev === 'object' && prev.customized) ? prev : null;
  }
  const base = (prev && typeof prev === 'object') ? prev : {};
  const logoFileId = String(raw.logoFileId !== undefined ? raw.logoFileId : (base.logoFileId || '')).trim();
  let logoUrl = String(raw.logoUrl !== undefined ? raw.logoUrl : (base.logoUrl || '')).trim();
  if (logoFileId && logoUrl.startsWith('data:image/') && logoUrl.length > 120000) {
    logoUrl = '';
  }
  const primary = normalizeHexColor(raw.primary, normalizeHexColor(base.primary, '#9A7447'));
  const secondary = normalizeHexColor(raw.secondary, normalizeHexColor(base.secondary, '#735735'));
  const neutral = normalizeHexColor(raw.neutral, normalizeHexColor(base.neutral, '#9C9C9C'));
  const rawKey = String(raw.presetKey || base.presetKey || 'custom').trim();
  const presetKey = VALID_SKIN_PRESETS.includes(rawKey) ? rawKey : 'custom';
  return {
    customized: raw.customized !== false,
    presetKey,
    logoUrl,
    logoFileId,
    primary,
    secondary,
    neutral
  };
}

async function hydrateSiteSkinLogoUrl(siteConfig) {
  if (!siteConfig || !siteConfig.skinConfig || !siteConfig.skinConfig.logoFileId) return siteConfig;
  const fid = String(siteConfig.skinConfig.logoFileId || '').trim();
  if (!fid.startsWith('cloud://') || typeof cloud.getTempFileURL !== 'function') return siteConfig;
  try {
    const res = await cloud.getTempFileURL({ fileList: [fid] });
    const item = (res && Array.isArray(res.fileList) && res.fileList[0]) || null;
    if (item && item.tempFileURL) {
      return {
        ...siteConfig,
        skinConfig: {
          ...siteConfig.skinConfig,
          logoUrl: item.tempFileURL
        }
      };
    }
  } catch (e) {}
  return siteConfig;
}

function buildDefaultSiteConfig(tenant) {
  const brand = (tenant && tenant.brandConfig) || buildDefaultBrandForTenant(tenant);
  return {
    enabled: true,
    navTitle: brand.navTitle || (tenant && tenant.studioName) || '咨询工作室',
    activeTheme: 'gold_luxury',
    shareCoverTitle: `${brand.navTitle || '工作室'} · 商业咨询与交付主页`,
    shareCoverDesc: brand.philosophy || '用奢侈品思维重做高客单咨询交付',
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

function stripIdList(arr) {
  return (Array.isArray(arr) ? arr : [])
    .map(doc => {
      const copy = { ...doc };
      delete copy._id;
      return copy;
    })
    .sort((a, b) => String(b.updateTime || b.createTime || '').localeCompare(String(a.updateTime || a.createTime || '')));
}

function sanitizeTenantForPlatform(t) {
  if (!t) return null;
  const copy = { ...t };
  const syncedName = String(
    (copy.siteConfig && copy.siteConfig.navTitle) ||
    (copy.brandConfig && copy.brandConfig.navTitle) ||
    copy.studioName || ''
  ).trim();
  if (syncedName) copy.studioName = syncedName;
  copy.hasBoundWechat = !!copy.ownerOpenId;
  delete copy.ownerOpenId;
  delete copy.password;
  delete copy._id;
  return copy;
}

function sanitizePublicTenant(t) {
  if (!t) return null;
  return {
    tenantId: t.tenantId,
    studioName: t.studioName,
    mentorName: t.mentorName,
    presetKey: t.presetKey,
    plan: t.plan,
    isTrial: t.isTrial === true,
    status: t.status,
    createTime: t.createTime,
    expireTime: t.expireTime,
    brandConfig: t.brandConfig || null,
    brochureConfig: t.brochureConfig || null,
    siteConfig: t.siteConfig || null,
    basicInfo: t.basicInfo || null,
    caseTags: Array.isArray(t.caseTags) && t.caseTags.length ? t.caseTags : DEFAULT_CASE_TAGS.slice()
  };
}

function sanitizePublicCase(c) {
  if (!c || c.status !== 'approved') return null;
  return {
    id: c.id,
    tenantId: c.tenantId,
    status: 'approved',
    nickname: c.nickname || '',
    industry: c.industry || '',
    productId: c.productId || '',
    productName: c.productName || '',
    title: c.title || '',
    content: c.content || '',
    metricHighlight: c.metricHighlight || '',
    tags: Array.isArray(c.tags) ? c.tags : [],
    featuredOnSite: !!c.featuredOnSite,
    likes: Math.max(0, Number(c.likes) || 0),
    createTime: c.createTime || '',
    updateTime: c.updateTime || ''
  };
}

function sanitizePublicProduct(p) {
  if (!p || p.status !== 'online' || p.isPublic === false) return null;
  const coverFileId = String(p.coverFileId || '').trim();
  const rawCoverUrl = String(p.coverUrl || '').trim();
  const coverUrl = (coverFileId && rawCoverUrl.startsWith('data:'))
    ? ''
    : ((rawCoverUrl.startsWith('data:') && rawCoverUrl.length > 150000) ? '' : rawCoverUrl);

  const postPayQrFileId = String(p.postPayQrFileId || '').trim();
  const rawQrUrl = String(p.postPayQrUrl || '').trim();
  const postPayQrUrl = (postPayQrFileId && rawQrUrl.startsWith('data:'))
    ? ''
    : ((rawQrUrl.startsWith('data:') && rawQrUrl.length > 150000) ? '' : rawQrUrl);

  const rawDetail = String(p.detailContent || '').replace(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+/gi, '');
  const detailContent = rawDetail.slice(0, 8000);

  return {
    id: p.id,
    tenantId: p.tenantId,
    name: p.name || '',
    price: Math.max(0, Number(p.price) || 0),
    originalPrice: Math.max(0, Number(p.originalPrice) || 0),
    category: p.category || '',
    isPublic: p.isPublic !== false,
    allowTrial: !!p.allowTrial,
    status: p.status,
    isLeadMagnet: !!p.isLeadMagnet,
    summary: p.summary || '',
    unlockMode: p.unlockMode || 'free',
    stages: Array.isArray(p.stages) ? p.stages : [],
    coverUrl,
    coverFileId,
    catalogPublic: p.catalogPublic !== false,
    forbidExpiredWatch: !!p.forbidExpiredWatch,
    firstPrices: Array.isArray(p.firstPrices) ? p.firstPrices : [],
    renewPrices: Array.isArray(p.renewPrices) ? p.renewPrices : [],
    showDetailInIntro: !!p.showDetailInIntro,
    detailContent,
    trialStageId: p.trialStageId || '',
    trialCount: Math.max(1, Number(p.trialCount) || 1),
    postPayQrUrl,
    postPayQrFileId,
    postPayGuideText: p.postPayGuideText || '',
    updateTime: p.updateTime || ''
  };
}

function sanitizePublicCircle(ci) {
  if (!ci || ci.status !== 'active') return null;
  return {
    id: ci.id,
    tenantId: ci.tenantId,
    name: ci.name || '',
    productId: ci.productId || '',
    productName: ci.productName || '',
    description: ci.description || '',
    memberCount: Math.max(0, Number(ci.memberCount) || 0),
    postCount: Math.max(0, Number(ci.postCount) || 0),
    status: ci.status,
    posts: Array.isArray(ci.posts) ? ci.posts.slice(0, 12) : [],
    updateTime: ci.updateTime || ''
  };
}

const DEFAULT_STORAGE_QUOTA_BYTES = 10 * 1024 * 1024 * 1024;
const MAX_DOC_UPLOAD_BYTES = 50 * 1024 * 1024;
const MAX_MEDIA_UPLOAD_BYTES = 200 * 1024 * 1024;
const MEDIA_FILE_EXTS = new Set(['mp4', 'mov', 'm4v', 'webm', 'mp3', 'm4a', 'wav', 'aac']);

function extractFileExt(fileName) {
  const s = String(fileName || '').trim().toLowerCase();
  const m = s.match(/\.([a-z0-9]+)(?:\?|#|$)/);
  return m ? m[1] : '';
}

function isMediaFileExt(extOrName) {
  const clean = String(extOrName || '').trim().toLowerCase();
  const ext = clean.includes('.') ? extractFileExt(clean) : clean;
  return MEDIA_FILE_EXTS.has(ext);
}

function getMaxUploadBytesForFile(fileName) {
  return isMediaFileExt(fileName) ? MAX_MEDIA_UPLOAD_BYTES : MAX_DOC_UPLOAD_BYTES;
}

function formatBytesReadable(bytes) {
  const b = Math.max(0, Number(bytes) || 0);
  if (b >= 1024 * 1024 * 1024) return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  if (b >= 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${b} B`;
}

function getCloudEnvId() {
  const wxContext = cloud.getWXContext ? cloud.getWXContext() : {};
  const ctxEnv = wxContext && wxContext.ENV && wxContext.ENV !== 'local' ? String(wxContext.ENV).trim() : '';
  return String(process.env.TCB_ENV || process.env.WX_ENV || ctxEnv || 'cloud1-d7gf2c2g59cc2a156').trim();
}

function summarizeTenantStorage(tenant, libraryDocs, products, projects) {
  const seenKeys = new Set();
  let usedBytes = 0;
  let fileCount = 0;
  let libraryCount = 0;
  let courseAttachmentCount = 0;
  let deliverableCount = 0;

  const trackItem = (fileId, fileSize, fallbackKey, kind) => {
    const size = Math.max(0, Number(fileSize) || 0);
    const fid = String(fileId || '').trim();
    if (!fid && size <= 0) return;
    const dedupKey = fid ? `fid:${fid}` : `raw:${fallbackKey}`;
    if (seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);
    usedBytes += size;
    fileCount += 1;
    if (kind === 'library') libraryCount += 1;
    else if (kind === 'course') courseAttachmentCount += 1;
    else if (kind === 'deliverable') deliverableCount += 1;
  };

  (Array.isArray(libraryDocs) ? libraryDocs : []).forEach((d, idx) => {
    if (!d || d.nodeType === 'folder') return;
    trackItem(d.fileId, d.fileSize, `lib_${d.id || idx}`, 'library');
  });

  (Array.isArray(products) ? products : []).forEach((p, pidx) => {
    if (!p || !Array.isArray(p.stages)) return;
    p.stages.forEach((st, sidx) => {
      if (!st || !Array.isArray(st.nodes)) return;
      st.nodes.forEach((nd, nidx) => {
        if (!nd || !Array.isArray(nd.attachments)) return;
        nd.attachments.forEach((att, aidx) => {
          if (!att) return;
          trackItem(att.fileId, att.fileSize, `att_${p.id || pidx}_${sidx}_${nidx}_${aidx}`, 'course');
        });
      });
    });
  });

  (Array.isArray(projects) ? projects : []).forEach((proj, jidx) => {
    if (!proj || !Array.isArray(proj.deliverables)) return;
    proj.deliverables.forEach((dl, didx) => {
      if (!dl) return;
      trackItem(dl.fileId, dl.fileSize, `dl_${proj.id || jidx}_${didx}`, 'deliverable');
    });
  });

  const quotaBytes = Number(tenant && tenant.storageQuotaBytes) > 0
    ? Number(tenant.storageQuotaBytes)
    : DEFAULT_STORAGE_QUOTA_BYTES;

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

async function computeTenantStorageUsage(tenantId, cachedTenant = null) {
  const [tenant, libraryDocs, products, projects] = await Promise.all([
    cachedTenant ? Promise.resolve(cachedTenant) : getDoc(COL_TENANTS, tenantId).catch(() => null),
    listWhereDocs(COL_LIBRARY, { tenantId }).catch(() => []),
    listWhereDocs(COL_PRODUCTS, { tenantId }).catch(() => []),
    listWhereDocs(COL_PROJECTS, { tenantId }).catch(() => [])
  ]);
  return summarizeTenantStorage(tenant, libraryDocs, products, projects);
}

async function isFileIdReferencedByTenant(tenantId, fileId, excludeLibId = '') {
  if (!fileId) return false;
  const [libraryDocs, products, projects] = await Promise.all([
    listWhereDocs(COL_LIBRARY, { tenantId }).catch(() => []),
    listWhereDocs(COL_PRODUCTS, { tenantId }).catch(() => []),
    listWhereDocs(COL_PROJECTS, { tenantId }).catch(() => [])
  ]);
  if (libraryDocs.some(d => d && d.id !== excludeLibId && d.fileId === fileId)) return true;
  for (const p of products) {
    for (const st of ((p && p.stages) || [])) {
      for (const nd of ((st && st.nodes) || [])) {
        for (const att of ((nd && nd.attachments) || [])) {
          if (att && att.fileId === fileId) return true;
        }
      }
    }
  }
  for (const proj of projects) {
    for (const dl of ((proj && proj.deliverables) || [])) {
      if (dl && dl.fileId === fileId) return true;
    }
  }
  return false;
}

function sanitizePublicLibraryDoc(doc) {
  if (!doc || doc.nodeType === 'folder' || doc.isPublic !== true) return null;
  return {
    id: doc.id,
    tenantId: doc.tenantId,
    title: doc.title || doc.fileName || '未命名资料',
    category: doc.category || '课件资料',
    fileName: doc.fileName || '',
    fileExt: doc.fileExt || extractFileExt(doc.fileName || doc.fileUrl),
    fileSize: Math.max(0, Number(doc.fileSize) || 0),
    fileId: String(doc.fileId || '').trim(),
    fileUrl: String(doc.fileUrl || '').trim(),
    summary: String(doc.summary || '').trim(),
    uploadBy: String(doc.uploadBy || '').trim(),
    isPublic: true,
    createTime: doc.createTime || '',
    updateTime: doc.updateTime || ''
  };
}

async function hydrateLibraryDocUrls(docs) {
  const list = Array.isArray(docs) ? docs : [];
  const fileIds = [];
  list.forEach(d => {
    if (d && typeof d.fileId === 'string' && d.fileId.startsWith('cloud://') && !fileIds.includes(d.fileId)) {
      fileIds.push(d.fileId);
    }
  });
  if (fileIds.length === 0 || typeof cloud.getTempFileURL !== 'function') return list;
  try {
    const urlMap = {};
    for (let i = 0; i < fileIds.length; i += 50) {
      const res = await cloud.getTempFileURL({ fileList: fileIds.slice(i, i + 50) });
      ((res && res.fileList) || []).forEach(it => {
        if (it && it.fileID && it.tempFileURL) urlMap[it.fileID] = it.tempFileURL;
      });
    }
    return list.map(d => (d && d.fileId && urlMap[d.fileId]) ? { ...d, fileUrl: urlMap[d.fileId] } : d);
  } catch (e) {
    return list;
  }
}

function sanitizeStaff(s) {
  if (!s) return null;
  const copy = { ...s };
  delete copy.password;
  delete copy._id;
  return copy;
}

function signPcToken(claims) {
  const payload = {
    ...claims,
    exp: Date.now() + PC_TOKEN_TTL_MS
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', PC_TOKEN_SECRET).update(encoded).digest('hex');
  return `${encoded}.${sig}`;
}

async function verifyPcToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { ok: false, statusCode: 401, msg: '未登录或登录凭证缺失，请先登录' };
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return { ok: false, statusCode: 401, msg: '登录凭证格式无效' };
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', PC_TOKEN_SECRET).update(encoded).digest('hex');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { ok: false, statusCode: 401, msg: '登录凭证签名校验失败' };
  }

  let claims = null;
  try {
    claims = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch (e) {
    return { ok: false, statusCode: 401, msg: '登录凭证解析失败' };
  }
  if (!claims || !claims.exp || claims.exp < Date.now()) {
    return { ok: false, statusCode: 401, msg: '登录已过期，请重新登录' };
  }

  if (claims.role === 'platform') {
    return { ok: true, auth: claims, tenant: null };
  }

  if (!claims.tenantId) {
    return { ok: false, statusCode: 401, msg: 'Token 缺少所属工作室标识' };
  }

  const tenant = await getDoc(COL_TENANTS, claims.tenantId);
  const st = getTenantStatusInfo(tenant);
  if (!st.ok) {
    return { ok: false, statusCode: 403, msg: `工作室【${(tenant && tenant.studioName) || claims.tenantId}】${st.label}，请联系平台管理员` };
  }

  if (claims.role === 'tenant_staff') {
    const staff = await getDoc(COL_STAFF, claims.userId);
    if (!staff || staff.tenantId !== claims.tenantId || staff.status !== 'active') {
      return { ok: false, statusCode: 401, msg: '助教账号已停用或无权访问该工作室' };
    }
  }

  return { ok: true, auth: claims, tenant };
}

function resolveTargetTenantId(auth, payload) {
  if (auth.role === 'platform') {
    return String(payload.targetTenantId || payload.tenantId || '').trim();
  }
  // 工作室账号强制锁定在 Token 中的 tenantId，彻底杜绝跨租户越权
  return auth.tenantId;
}

function checkTenantMutationAllowed(auth, requestedTenantId) {
  if (auth.role === 'platform') return true;
  if (!requestedTenantId) return true;
  return requestedTenantId === auth.tenantId;
}

// ==================== 默认种子（若云端为空，供 PC 端首次建库用） ====================

function getSeedTenants() {
  return [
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
      expireTime: '2027-11-01'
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
      expireTime: '2027-11-05'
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
      expireTime: formatDate(addDays(new Date(), 7))
    }
  ];
}

// ==================== 小程序端会话管理与权限校验 ====================

const GUEST_MP_AUTH = {
  role: 'guest',
  tenantId: '',
  clientPhone: '',
  clientName: '',
  staffName: '',
  isStaff: false,
  byPlatform: false
};

async function getMpAuth(openid) {
  if (!openid) return { ...GUEST_MP_AUTH };
  const doc = await getDoc(COL_MP_SESSIONS, openid);
  if (!doc || !doc.role) return { ...GUEST_MP_AUTH };
  return {
    role: doc.role,
    tenantId: doc.tenantId || '',
    clientPhone: doc.clientPhone || '',
    clientName: doc.clientName || '',
    staffName: doc.staffName || '',
    staffId: doc.staffId || '',
    isStaff: !!doc.isStaff,
    byPlatform: !!doc.byPlatform
  };
}

async function saveMpSession(openid, session) {
  if (!openid) return;
  await setDoc(COL_MP_SESSIONS, openid, {
    openid,
    role: session.role || 'guest',
    tenantId: session.tenantId || '',
    clientPhone: session.clientPhone || '',
    clientName: session.clientName || '',
    staffName: session.staffName || '',
    staffId: session.staffId || '',
    isStaff: !!session.isStaff,
    byPlatform: !!session.byPlatform,
    updatedAt: formatNow()
  });
}

async function clearMpSession(openid) {
  if (!openid) return;
  try {
    await ensureCollection(COL_MP_SESSIONS);
    await db.collection(COL_MP_SESSIONS).doc(String(openid)).remove();
  } catch (e) {}
}

function cleanDocId(doc) {
  const copy = { ...doc };
  delete copy._id;
  return copy;
}

// ==================== 小程序专享内调接口（严格禁止 HTTP 公网裸调） ====================

async function handleMpSyncAll(payload, openid) {
  const defaults = (payload && payload.defaults) || {};
  let tenants = await listAllDocs(COL_TENANTS);
  const isInitialBootstrap = tenants.length === 0;
  if (isInitialBootstrap && Array.isArray(defaults.tenants)) {
    const brandMap = defaults.brandMap || {};
    const brochureMap = defaults.brochureMap || {};
    for (const t of defaults.tenants) {
      const mergedTenant = {
        ...t,
        password: hashPassword(t.password || '8888'),
        brandConfig: t.brandConfig || brandMap[t.tenantId] || buildDefaultBrandForTenant(t),
        brochureConfig: t.brochureConfig || brochureMap[t.tenantId] || null
      };
      await setDoc(COL_TENANTS, t.tenantId, mergedTenant);
    }
    tenants = await listAllDocs(COL_TENANTS);
  }

  let projects = await listAllDocs(COL_PROJECTS);
  if (isInitialBootstrap && projects.length === 0 && Array.isArray(defaults.projects)) {
    for (const p of defaults.projects) {
      if (p && p.id && p.tenantId) {
        await setDoc(COL_PROJECTS, p.id, p);
      }
    }
    projects = await listAllDocs(COL_PROJECTS);
  }

  let passDocs = await listAllDocs(COL_CLIENT_PASS);
  if (isInitialBootstrap && passDocs.length === 0 && defaults.clientPasswords && typeof defaults.clientPasswords === 'object') {
    for (const [phone, password] of Object.entries(defaults.clientPasswords)) {
      if (phone && password) {
        await setDoc(COL_CLIENT_PASS, phone, { phone, password: hashPassword(password) });
      }
    }
  }

  const mpAuth = await getMpAuth(openid);
  const visibleTenants = tenants.filter(t => !isTenantArchived(t));
  const rawSafeTenants = visibleTenants.map(t => (mpAuth.role === 'platform' ? sanitizeTenantForPlatform(t) : sanitizePublicTenant(t)));
  const safeTenants = await Promise.all(rawSafeTenants.map(async t => {
    if (t && t.siteConfig && t.siteConfig.skinConfig && t.siteConfig.skinConfig.logoFileId) {
      const hydratedSite = await hydrateSiteSkinLogoUrl(t.siteConfig);
      return { ...t, siteConfig: hydratedSite };
    }
    return t;
  }));

  let scopedProjects = [];
  if (mpAuth.role === 'platform') {
    scopedProjects = projects.map(cleanDocId);
  } else if (mpAuth.role === 'admin' && mpAuth.tenantId) {
    scopedProjects = projects.filter(p => p.tenantId === mpAuth.tenantId).map(cleanDocId);
  } else if (mpAuth.role === 'client' && mpAuth.tenantId && mpAuth.clientPhone) {
    scopedProjects = projects.filter(p => p.tenantId === mpAuth.tenantId && p.phone === mpAuth.clientPhone).map(cleanDocId);
  }

  const [allCases, allProducts, allCircles, allLibraryDocs, billingCfg] = await Promise.all([
    listAllDocs(COL_CASES).catch(() => []),
    listAllDocs(COL_PRODUCTS).catch(() => []),
    listAllDocs(COL_CIRCLES).catch(() => []),
    listAllDocs(COL_LIBRARY).catch(() => []),
    getPlatformBillingConfig().catch(() => DEFAULT_PLATFORM_BILLING)
  ]);

  const publicProducts = await hydrateProductImageUrls(
    allProducts.map(sanitizePublicProduct).filter(Boolean)
  );
  const publicCircles = allCircles.map(sanitizePublicCircle).filter(Boolean);
  const publicLibraryDocs = await hydrateLibraryDocUrls(
    allLibraryDocs.map(sanitizePublicLibraryDoc).filter(Boolean)
  );
  const joinedCircleIds = openid
    ? allCircles
      .filter(c => c && c.status === 'active' && Array.isArray(c.memberOpenIds) && c.memberOpenIds.includes(openid))
      .map(c => c.id)
    : [];

  return {
    ok: true,
    openid,
    session: mpAuth,
    data: {
      tenants: safeTenants,
      projects: scopedProjects,
      cases: allCases.map(sanitizePublicCase).filter(Boolean),
      products: publicProducts,
      circles: publicCircles,
      libraryDocs: publicLibraryDocs,
      joinedCircleIds,
      platformSettings: {
        reviewSilentMode: !!billingCfg.reviewSilentMode,
        showTestTools: !!billingCfg.showTestTools,
        advisorWechat: billingCfg.advisorWechat || 'guoshi_space',
        advisorPhone: billingCfg.advisorPhone || ''
      }
    }
  };
}

async function handleMpSubmitCase(payload, openid) {
  const tenantId = String((payload && payload.tenantId) || '').trim();
  const nickname = String((payload && payload.nickname) || '').trim();
  const title = String((payload && payload.title) || '').trim();
  const content = String((payload && payload.content) || '').trim();
  if (!tenantId) return { ok: false, msg: '缺少所属工作室标识' };
  if (!nickname) return { ok: false, msg: '请填写您的昵称/称呼' };
  if (!title) return { ok: false, msg: '请填写案例标题' };
  if (!content) return { ok: false, msg: '请填写实战成果与蜕变过程' };

  const tenant = await getDoc(COL_TENANTS, tenantId);
  if (!tenant) return { ok: false, msg: '目标工作室不存在' };

  const nowStr = formatNow();
  const id = makeShortId('CASE');
  const doc = {
    id,
    tenantId,
    nickname,
    industry: String((payload && payload.industry) || '').trim(),
    productId: String((payload && payload.productId) || '').trim(),
    productName: String((payload && payload.productName) || '').trim(),
    title,
    content,
    metricHighlight: String((payload && payload.metricHighlight) || '').trim(),
    tags: Array.isArray(payload && payload.tags) ? payload.tags.map(t => String(t || '').trim()).filter(Boolean) : [],
    status: 'pending',
    featuredOnSite: false,
    likes: 0,
    submittedByOpenid: openid || '',
    createTime: nowStr,
    updateTime: nowStr
  };
  await setDoc(COL_CASES, id, doc);
  return { ok: true, caseItem: doc };
}

async function handleMpJoinCircle(payload, openid) {
  const tenantId = String((payload && payload.tenantId) || '').trim();
  const circleId = String((payload && payload.circleId) || '').trim();
  if (!tenantId || !circleId) {
    return { ok: false, msg: '缺少工作室或圈子标识' };
  }
  const circle = await getDoc(COL_CIRCLES, circleId);
  if (!circle || circle.status !== 'active') {
    return { ok: false, msg: '圈子不存在或已暂停' };
  }
  if (circle.tenantId !== tenantId) {
    return { ok: false, msg: '越权拦截：圈子不属于当前工作室' };
  }
  const uid = String(openid || '').trim();
  const members = Array.isArray(circle.memberOpenIds) ? circle.memberOpenIds.slice() : [];
  let added = false;
  if (uid && !members.includes(uid)) {
    members.push(uid);
    added = true;
  }
  if (added) {
    circle.memberOpenIds = members;
    circle.memberCount = Math.max(members.length, (Number(circle.memberCount) || 0) + 1);
    circle.updateTime = formatNow();
    await setDoc(COL_CIRCLES, circleId, circle);
  }
  return { ok: true, circle: sanitizePublicCircle(circle), joined: true };
}

async function handleMpPostCircle(payload, openid) {
  const tenantId = String((payload && payload.tenantId) || '').trim();
  const circleId = String((payload && payload.circleId) || '').trim();
  const content = String((payload && payload.content) || '').trim().slice(0, 500);
  if (!tenantId || !circleId) {
    return { ok: false, msg: '缺少工作室或圈子标识' };
  }
  if (!content) {
    return { ok: false, msg: '请输入要发布的动态内容' };
  }
  const circle = await getDoc(COL_CIRCLES, circleId);
  if (!circle || circle.status !== 'active') {
    return { ok: false, msg: '圈子不存在或已暂停' };
  }
  if (circle.tenantId !== tenantId) {
    return { ok: false, msg: '越权拦截：圈子不属于当前工作室' };
  }
  const uid = String(openid || '').trim();
  const [mpAuth, visitor] = await Promise.all([
    uid ? getMpAuth(uid).catch(() => null) : Promise.resolve(null),
    uid ? getVisitorIdentity(uid).catch(() => null) : Promise.resolve(null)
  ]);
  const fallbackAuthor = (mpAuth && (mpAuth.clientName || mpAuth.staffName))
    || (visitor && visitor.name)
    || '学员';
  const author = String((payload && payload.author) || fallbackAuthor).trim().slice(0, 24) || '学员';
  const post = {
    id: makeShortId('PST'),
    author,
    openid: uid,
    content,
    pinned: false,
    createTime: formatNow()
  };
  const prevPosts = Array.isArray(circle.posts) ? circle.posts.slice() : [];
  const nextPosts = [post, ...prevPosts].slice(0, 100);
  const members = Array.isArray(circle.memberOpenIds) ? circle.memberOpenIds.slice() : [];
  if (uid && !members.includes(uid)) {
    members.push(uid);
    circle.memberOpenIds = members;
    circle.memberCount = Math.max(members.length, (Number(circle.memberCount) || 0) + 1);
  }
  circle.posts = nextPosts;
  circle.postCount = nextPosts.length;
  circle.updateTime = formatNow();
  await setDoc(COL_CIRCLES, circleId, circle);
  return { ok: true, circle: sanitizePublicCircle(circle), post };
}

async function handleMpSubmitNodeHomework(payload, openid) {
  const tenantId = String((payload && payload.tenantId) || '').trim();
  const productId = String((payload && payload.productId) || '').trim();
  const nodeId = String((payload && payload.nodeId) || '').trim();
  const content = String((payload && payload.content) || '').trim().slice(0, 1000);
  if (!tenantId || !productId || !nodeId) {
    return { ok: false, msg: '缺少课程或节点标识' };
  }
  if (!content) {
    return { ok: false, msg: '请填写作业打卡内容' };
  }
  const prod = await getDoc(COL_PRODUCTS, productId);
  if (!prod || prod.tenantId !== tenantId) {
    return { ok: false, msg: '课程不存在或不属于当前工作室' };
  }
  const uid = String(openid || '').trim();
  const [mpAuth, visitor] = await Promise.all([
    uid ? getMpAuth(uid).catch(() => null) : Promise.resolve(null),
    uid ? getVisitorIdentity(uid).catch(() => null) : Promise.resolve(null)
  ]);
  const authorName = String(
    (payload && payload.authorName)
    || (mpAuth && (mpAuth.clientName || mpAuth.staffName))
    || (visitor && visitor.name)
    || '学员'
  ).trim().slice(0, 40);
  const authorPhone = String(
    (payload && payload.authorPhone)
    || (mpAuth && mpAuth.clientPhone)
    || (visitor && visitor.phone)
    || ''
  ).trim().slice(0, 30);
  const id = makeShortId('HWK');
  const homework = {
    id,
    tenantId,
    productId,
    productName: prod.name || '',
    stageTitle: String((payload && payload.stageTitle) || '').trim().slice(0, 80),
    nodeId,
    nodeTitle: String((payload && payload.nodeTitle) || '').trim().slice(0, 80),
    openid: uid,
    authorName,
    authorPhone,
    content,
    status: 'submitted',
    createTime: formatNow()
  };
  await setDoc(COL_HOMEWORKS, id, homework);
  return { ok: true, homework };
}

async function handleMpListMyHomeworks(payload, openid) {
  const tenantId = String((payload && payload.tenantId) || '').trim();
  const productId = String((payload && payload.productId) || '').trim();
  const nodeId = String((payload && payload.nodeId) || '').trim();
  if (!tenantId) {
    return { ok: false, msg: '缺少工作室标识' };
  }
  const uid = String(openid || '').trim();
  const mpAuth = uid ? await getMpAuth(uid).catch(() => null) : null;
  const all = await listWhereDocs(COL_HOMEWORKS, { tenantId }).catch(() => []);
  const scoped = all.filter(h => {
    if (!h) return false;
    if (productId && h.productId !== productId) return false;
    if (nodeId && h.nodeId !== nodeId) return false;
    if (mpAuth && mpAuth.role === 'platform') return true;
    if (mpAuth && mpAuth.role === 'admin' && mpAuth.tenantId === tenantId) return true;
    if (uid && h.openid && h.openid === uid) return true;
    if (mpAuth && mpAuth.role === 'client' && mpAuth.clientPhone && h.authorPhone === mpAuth.clientPhone) return true;
    return false;
  });
  const cleanList = scoped.map(h => {
    const copy = { ...h };
    delete copy._id;
    delete copy.openid;
    return copy;
  }).sort((a, b) => String(b.createTime || '').localeCompare(String(a.createTime || '')));
  return { ok: true, homeworks: cleanList };
}

function evaluateLeadSubmission(leadMagnet, answers) {
  const isEval = !!(leadMagnet && leadMagnet.kind === 'evaluation');
  if (!isEval) {
    return {
      score: 0,
      level: '已提交',
      summary: '感谢您的真实反馈，顾问团队将在 24 小时内为您提供 1V1 定制建议。',
      advice: ''
    };
  }
  const qs = Array.isArray(leadMagnet.questions) ? leadMagnet.questions : [];
  const ansList = Array.isArray(answers) ? answers : [];
  let totalRatio = 0;
  let counted = 0;
  qs.forEach((q, idx) => {
    const qId = String((q && q.id) || `Q-${idx + 1}`);
    const match = ansList.find(a => a && (a.questionId === qId || a.title === q.title)) || ansList[idx];
    const val = match ? match.value : '';
    const qType = (q && q.type) || '填空';
    const opts = Array.isArray(q && q.options) ? q.options : [];
    let r = 0.45;
    if (qType === '单选' && opts.length > 0) {
      const selIdx = opts.findIndex(o => String(o) === String(val));
      r = selIdx >= 0 ? (selIdx + 1) / opts.length : 0.6;
    } else if (qType === '多选' && opts.length > 0) {
      const arr = Array.isArray(val) ? val : (String(val || '').split(/[|｜,，]/).filter(Boolean));
      r = arr.length > 0 ? Math.max(0.35, Math.min(1, arr.length / opts.length)) : 0.25;
    } else {
      r = String(val || '').trim() ? 0.85 : 0.35;
    }
    totalRatio += r;
    counted += 1;
  });
  const score = counted > 0 ? Math.round((totalRatio / counted) * 100) : 78;
  let level = '商业底盘夯实期';
  let summary = '您当前处于产品与客群定位夯实阶段，建议先明确核心高净值客群画像并梳理标准化引流入口。';
  if (score >= 80) {
    level = '高潜力增长型';
    summary = '您的商业底盘与变现基础已具备高爆发势能，重点应聚焦高客单私域成交脚本与交付体系放大客单价。';
  } else if (score >= 55) {
    level = '转型跃迁关键期';
    summary = '您已跑通初步获客与基础服务验证，当前最关键的破局点是重构高定产品矩阵与可复制交付 SOP。';
  }
  const ruleText = String((leadMagnet && leadMagnet.scoringRule) || '').trim();
  const advice = ruleText ? `专属评分基准：${ruleText}` : '建议添加下方首席顾问微信，领取针对您本次测评结果的《1V1 诊断拆解建议》。';
  return { score, level, summary, advice };
}

async function resolvePublicTenantSummary(tenantId) {
  const tenant = await getDoc(COL_TENANTS, tenantId);
  if (!tenant || isTenantArchived(tenant)) return null;
  const pub = sanitizePublicTenant(tenant);
  if (pub && pub.siteConfig && pub.siteConfig.skinConfig && pub.siteConfig.skinConfig.logoFileId) {
    pub.siteConfig = await hydrateSiteSkinLogoUrl(pub.siteConfig);
  }
  return { raw: tenant, pub };
}

async function handleMpResolveDispatchLink(payload, openid) {
  const code = String((payload && payload.code) || '').trim();
  const linkId = String((payload && payload.linkId) || '').trim();
  if (!code && !linkId) {
    return { ok: false, msg: '缺少渠道投放码或链接标识' };
  }
  let link = null;
  if (linkId) {
    link = await getDoc(COL_DISPATCH_LINKS, linkId);
  } else {
    const matches = await listWhereDocs(COL_DISPATCH_LINKS, { code }).catch(() => []);
    if (matches.length > 0) {
      link = matches[0];
    } else {
      const all = await listAllDocs(COL_DISPATCH_LINKS).catch(() => []);
      link = all.find(l => l && String(l.code || '').trim().toUpperCase() === code.toUpperCase()) || null;
    }
  }
  if (!link || !link.enabled) {
    return { ok: false, msg: '该推广链接已停用或不存在' };
  }

  link.clickCount = (Number(link.clickCount) || 0) + 1;
  link.lastClickTime = formatNow();
  await setDoc(COL_DISPATCH_LINKS, link.id || link._id, link);
  const cleanLink = cleanDocId(link);

  const tenantPack = await resolvePublicTenantSummary(link.tenantId);
  if (!tenantPack) {
    return { ok: false, msg: '所属工作室不存在或已归档' };
  }

  let leadMagnet = null;
  let product = null;
  if (link.targetType === 'survey' || link.targetType === 'evaluation') {
    const lm = link.targetId ? await getDoc(COL_LEAD_MAGNETS, link.targetId) : null;
    if (!lm || lm.tenantId !== link.tenantId) {
      return { ok: false, msg: '关联的问卷或测评不存在' };
    }
    if (lm.status !== 'published') {
      return { ok: false, msg: '该问卷或测评暂未发布' };
    }
    leadMagnet = cleanDocId(lm);
  } else if (link.targetType === 'course') {
    const prod = link.targetId ? await getDoc(COL_PRODUCTS, link.targetId) : null;
    const sanitized = prod && prod.tenantId === link.tenantId ? sanitizePublicProduct(prod) : null;
    if (sanitized) {
      const hydrated = await hydrateProductImageUrls([sanitized]);
      product = hydrated[0] || sanitized;
    }
  }

  const visitorProfile = openid ? await getVisitorIdentity(openid).catch(() => null) : null;
  return {
    ok: true,
    link: cleanLink,
    tenant: tenantPack.pub,
    targetType: link.targetType || 'site',
    leadMagnet,
    product,
    visitorProfile
  };
}

async function handleMpGetLeadMagnet(payload, openid) {
  const id = String((payload && payload.id) || '').trim();
  const tenantId = String((payload && payload.tenantId) || '').trim();
  const linkCode = String((payload && payload.linkCode) || '').trim();
  if (!id) {
    return { ok: false, msg: '缺少问卷或测评标识' };
  }
  const lm = await getDoc(COL_LEAD_MAGNETS, id);
  if (!lm || (tenantId && lm.tenantId !== tenantId)) {
    return { ok: false, msg: '该问卷或测评不存在' };
  }
  if (lm.status !== 'published') {
    return { ok: false, msg: '该问卷或测评已下线或尚未发布' };
  }
  let cleanLink = null;
  if (linkCode) {
    const all = await listWhereDocs(COL_DISPATCH_LINKS, { tenantId: lm.tenantId }).catch(() => []);
    const matched = all.find(l => l && l.enabled && String(l.code || '').trim().toUpperCase() === linkCode.toUpperCase());
    if (matched) {
      if (!payload.skipClick) {
        matched.clickCount = (Number(matched.clickCount) || 0) + 1;
        matched.lastClickTime = formatNow();
        await setDoc(COL_DISPATCH_LINKS, matched.id || matched._id, matched);
      }
      cleanLink = cleanDocId(matched);
    }
  }
  const tenantPack = await resolvePublicTenantSummary(lm.tenantId);
  const visitorProfile = openid ? await getVisitorIdentity(openid).catch(() => null) : null;
  return {
    ok: true,
    leadMagnet: cleanDocId(lm),
    tenant: tenantPack ? tenantPack.pub : null,
    link: cleanLink,
    visitorProfile
  };
}

async function handleMpSubmitLeadMagnet(payload, openid) {
  const leadMagnetId = String((payload && payload.leadMagnetId) || '').trim();
  const linkCode = String((payload && payload.linkCode) || '').trim();
  if (!leadMagnetId) {
    return { ok: false, msg: '缺少问卷或测评标识' };
  }
  const lm = await getDoc(COL_LEAD_MAGNETS, leadMagnetId);
  if (!lm || lm.status !== 'published') {
    return { ok: false, msg: '该问卷或测评不存在或已停止收集' };
  }
  const reqTenantId = String((payload && payload.tenantId) || '').trim();
  if (reqTenantId && reqTenantId !== lm.tenantId) {
    return { ok: false, msg: '所属工作室不匹配' };
  }
  const tenantId = lm.tenantId;
  const answers = (Array.isArray(payload && payload.answers) ? payload.answers : []).map(a => ({
    questionId: String((a && a.questionId) || '').trim().slice(0, 60),
    title: String((a && a.title) || '').trim().slice(0, 200),
    type: String((a && a.type) || '填空').trim().slice(0, 20),
    value: Array.isArray(a && a.value)
      ? a.value.map(v => String(v || '').trim()).filter(Boolean)
      : String((a && a.value) || '').trim().slice(0, 1000)
  }));
  const name = String((payload && payload.name) || '').trim().slice(0, 40);
  const phone = String((payload && payload.phone) || '').trim().slice(0, 30);
  const wechat = String((payload && payload.wechat) || '').trim().slice(0, 50);

  let matchedLink = null;
  if (linkCode) {
    const links = await listWhereDocs(COL_DISPATCH_LINKS, { tenantId }).catch(() => []);
    matchedLink = links.find(l => l && String(l.code || '').trim().toUpperCase() === linkCode.toUpperCase()) || null;
  }

  const evalResult = evaluateLeadSubmission(lm, answers);
  const id = makeShortId('SUB');
  const nowStr = formatNow();
  const submission = {
    id,
    tenantId,
    leadMagnetId: lm.id || leadMagnetId,
    leadMagnetTitle: lm.title || '',
    kind: lm.kind || 'survey',
    linkCode: matchedLink ? matchedLink.code : linkCode,
    linkName: matchedLink ? (matchedLink.name || '') : '',
    channelPlatform: matchedLink ? (matchedLink.platform || '') : '',
    channelOperator: matchedLink ? (matchedLink.operatorName || '') : '',
    openid: String(openid || '').trim(),
    name: name || '访客',
    phone,
    wechat,
    answers,
    score: evalResult.score,
    level: evalResult.level,
    summary: evalResult.summary,
    advice: evalResult.advice,
    createTime: nowStr
  };
  await setDoc(COL_LEAD_SUBMISSIONS, id, submission);

  const hasContact = !!(phone || wechat);
  lm.submitCount = (Number(lm.submitCount) || 0) + 1;
  if (hasContact) {
    lm.leadCount = (Number(lm.leadCount) || 0) + 1;
  }
  lm.updateTime = nowStr;
  await setDoc(COL_LEAD_MAGNETS, lm.id || leadMagnetId, lm);

  if (matchedLink && hasContact) {
    matchedLink.leadCount = (Number(matchedLink.leadCount) || 0) + 1;
    matchedLink.updateTime = nowStr;
    await setDoc(COL_DISPATCH_LINKS, matchedLink.id || matchedLink._id, matchedLink);
  }

  if (openid && (name || phone || wechat)) {
    await handleMpTrackBrochure({
      tenantId,
      eventType: 'lead_submit',
      viewerName: name,
      viewerPhone: phone,
      viewerWechat: wechat,
      source: (matchedLink && matchedLink.platform) || '引流问卷/测评',
      detail: `完成${lm.kind === 'evaluation' ? '测评' : '问卷'}《${lm.title}》${lm.kind === 'evaluation' ? `（${evalResult.score}分 · ${evalResult.level}）` : ''}`,
      authSource: 'lead_magnet'
    }, openid).catch(() => {});
  }

  const tenant = await getDoc(COL_TENANTS, tenantId);
  const brand = (tenant && tenant.brandConfig) || buildDefaultBrandForTenant(tenant || {});
  const cleanSub = { ...submission };
  delete cleanSub.openid;
  return {
    ok: true,
    submission: cleanSub,
    result: {
      ...evalResult,
      scoringRule: lm.scoringRule || '',
      studioName: (brand && brand.navTitle) || (tenant && tenant.studioName) || '果石空间工作室',
      mentorWechat: (brand && brand.wechat) || 'guoshi_space',
      mentorPhone: (brand && brand.phone) || ''
    }
  };
}

async function handleMpLogin(payload, openid) {
  if (!openid) {
    return { ok: false, msg: '未获取到微信用户身份，请确认已配置云开发环境' };
  }
  const loginType = String((payload && payload.loginType) || 'client').trim();
  const password = String((payload && payload.password) || '').trim();

  if (loginType === 'platform') {
    if (!safeEqualString(password, PLATFORM_PASSCODE)) {
      return { ok: false, msg: '平台管理口令不正确' };
    }
    const session = {
      role: 'platform',
      tenantId: '',
      clientPhone: '',
      clientName: '',
      staffName: '平台超级管理员',
      isStaff: false,
      byPlatform: false
    };
    await saveMpSession(openid, session);
    const [tenants, projects] = await Promise.all([
      ensureSeedTenantsIfEmpty(),
      listAllDocs(COL_PROJECTS)
    ]);
    return {
      ok: true,
      session,
      tenants: tenants.map(sanitizeTenantForPlatform),
      projects: projects.map(cleanDocId)
    };
  }

  if (loginType === 'mentor') {
    const account = String((payload && (payload.phone || payload.username)) || '').trim();
    if (!account) return { ok: false, msg: '请输入工作室登录手机号或助教账号' };
    if (!password) return { ok: false, msg: '请输入登录密码' };

    const tenants = await ensureSeedTenantsIfEmpty();
    const matchedTenant = tenants.find(t => t.ownerPhone === account);
    if (matchedTenant) {
      const pv = verifyPassword(password, matchedTenant.password);
      if (!pv.ok) {
        return { ok: false, msg: '工作室登录密码不正确' };
      }
      let needSaveTenant = false;
      if (pv.needsUpgrade) {
        matchedTenant.password = hashPassword(password);
        needSaveTenant = true;
      }
      if (!matchedTenant.ownerOpenId && openid) {
        matchedTenant.ownerOpenId = openid;
        needSaveTenant = true;
      }
      if (needSaveTenant) {
        await setDoc(COL_TENANTS, matchedTenant.tenantId, matchedTenant);
      }
      const st = getTenantStatusInfo(matchedTenant);
      if (!st.ok) {
        return { ok: false, msg: `该工作室${st.label}，请联系平台续费后再登录` };
      }
      const session = {
        role: 'admin',
        tenantId: matchedTenant.tenantId,
        clientPhone: '',
        clientName: '',
        staffName: `${matchedTenant.mentorName} · ${matchedTenant.studioName}`,
        isStaff: false,
        byPlatform: false
      };
      await saveMpSession(openid, session);
      const projects = (await listWhereDocs(COL_PROJECTS, { tenantId: matchedTenant.tenantId })).map(cleanDocId);
      return {
        ok: true,
        session,
        tenant: sanitizePublicTenant(matchedTenant),
        projects
      };
    }

    // 支持助教子账号在小程序登录工作室工作台
    const staffList = await listWhereDocs(COL_STAFF, { username: account });
    const staff = staffList.find(s => String(s.username || '').toLowerCase() === account.toLowerCase());
    if (!staff) {
      return { ok: false, msg: '该账号尚未开通工作室或不存在' };
    }
    const sv = verifyPassword(password, staff.password);
    if (!sv.ok) {
      return { ok: false, msg: '助教登录密码不正确' };
    }
    if (sv.needsUpgrade) {
      staff.password = hashPassword(password);
      await setDoc(COL_STAFF, staff.id, staff);
    }
    if (staff.status !== 'active') {
      return { ok: false, msg: '该助教账号已被停用' };
    }
    const staffTenant = tenants.find(t => t.tenantId === staff.tenantId);
    const st = getTenantStatusInfo(staffTenant);
    if (!st.ok) {
      return { ok: false, msg: `所属工作室${st.label}，无法登录` };
    }
    const session = {
      role: 'admin',
      tenantId: staff.tenantId,
      clientPhone: '',
      clientName: '',
      staffId: staff.id,
      staffName: `${staff.name}（助教） · ${staffTenant.studioName}`,
      isStaff: true,
      byPlatform: false
    };
    await saveMpSession(openid, session);
    const projects = (await listWhereDocs(COL_PROJECTS, { tenantId: staff.tenantId })).map(cleanDocId);
    return {
      ok: true,
      session,
      tenant: sanitizePublicTenant(staffTenant),
      projects
    };
  }

  // 客户登录
  const phone = String((payload && payload.phone) || '').trim();
  const currentTid = String((payload && payload.tenantId) || '').trim();
  if (!phone) return { ok: false, msg: '请输入您下单时预留的手机号' };
  if (!password) return { ok: false, msg: '请输入专属登录密码' };

  const allProjects = await listWhereDocs(COL_PROJECTS, { phone });
  const scoped = currentTid
    ? allProjects.filter(p => p.tenantId === currentTid)
    : allProjects.filter(p => p.tenantId);

  if (scoped.length === 0) {
    return { ok: false, msg: '未查询到该手机号名下的咨询项目，请先在线下单或联系顾问建档' };
  }

  const passDoc = await getDoc(COL_CLIENT_PASS, phone);
  const storedPass = (passDoc && passDoc.password) || defaultPasswordFromPhone(phone);
  const cv = verifyPassword(password, storedPass);
  if (!cv.ok) {
    return { ok: false, msg: '登录密码不正确，请核对后重试或联系导师重置' };
  }
  if (!passDoc || cv.needsUpgrade) {
    await setDoc(COL_CLIENT_PASS, phone, { phone, password: hashPassword(password) });
  }

  const targetTid = currentTid || scoped[0].tenantId;
  const studio = await getDoc(COL_TENANTS, targetTid);
  if (!studio) {
    return { ok: false, msg: '所属导师工作室不存在，请联系平台客服' };
  }
  const tenantMatches = scoped.filter(p => p.tenantId === targetTid).map(cleanDocId);
  const session = {
    role: 'client',
    tenantId: targetTid,
    clientPhone: phone,
    clientName: tenantMatches[0].name,
    staffName: '',
    isStaff: false,
    byPlatform: false
  };
  await saveMpSession(openid, session);
  return {
    ok: true,
    session,
    count: tenantMatches.length,
    autoRoutedStudio: currentTid ? '' : studio.studioName,
    projects: tenantMatches
  };
}

async function handleMpLogout(openid) {
  await clearMpSession(openid);
  return { ok: true, session: { ...GUEST_MP_AUTH } };
}

async function handleMpRegisterTenant(payload, openid) {
  const mpAuth = await getMpAuth(openid);
  const byPlatform = !!(payload && payload.byPlatform);
  if (byPlatform && mpAuth.role !== 'platform') {
    return { ok: false, msg: '越权拦截：仅平台超级管理员可代开正式工作室' };
  }

  const studioName = String((payload && payload.studioName) || '').trim();
  const mentorName = String((payload && payload.mentorName) || '').trim();
  const ownerPhone = String((payload && (payload.ownerPhone || payload.phone)) || '').trim();
  const password = String((payload && payload.password) || '').trim();

  if (!studioName) return { ok: false, msg: '请填写工作室 / 品牌名称' };
  if (!mentorName) return { ok: false, msg: '请填写首席导师姓名' };
  if (!/^1\d{10}$/.test(ownerPhone)) return { ok: false, msg: '请填写 11 位手机号作为登录账号' };
  if (password.length < 4) return { ok: false, msg: '登录密码至少 4 位' };

  const tenants = await ensureSeedTenantsIfEmpty();
  if (tenants.some(t => t.ownerPhone === ownerPhone)) {
    return { ok: false, msg: '该手机号已开通过工作室，请直接登录' };
  }

  const now = new Date();
  const tenantId = 't_' + Date.now().toString(36);
  const presetKey = String((payload && payload.presetKey) || 'yanjie').trim();
  const plan = byPlatform ? String((payload && payload.plan) || '标准独立品牌版').trim() : '免费试用版';
  const days = byPlatform ? (Number(payload && payload.days) || 365) : 14;

  const newTenant = {
    tenantId,
    studioName,
    mentorName,
    ownerPhone,
    ownerOpenId: (!byPlatform && openid) ? openid : '',
    password: hashPassword(password),
    presetKey,
    plan,
    status: 'active',
    createTime: formatDate(now),
    expireTime: formatDate(addDays(now, days))
  };
  const brand = buildDefaultBrandForTenant(newTenant);
  brand.wechat = String((payload && payload.wechat) || '').trim() || brand.wechat;
  brand.phone = ownerPhone;
  newTenant.brandConfig = brand;

  await setDoc(COL_TENANTS, tenantId, newTenant);

  let session = mpAuth;
  if (!byPlatform && openid) {
    session = {
      role: 'admin',
      tenantId,
      clientPhone: '',
      clientName: '',
      staffName: `${mentorName} · ${studioName}`,
      isStaff: false,
      byPlatform: false
    };
    await saveMpSession(openid, session);
  }

  return {
    ok: true,
    tenant: byPlatform ? sanitizeTenantForPlatform(newTenant) : sanitizePublicTenant(newTenant),
    session
  };
}

async function handleMpCreateOrder(payload, openid) {
  const project = payload && payload.project;
  if (!project || !project.id || !project.tenantId || !project.phone) {
    return { ok: false, msg: '订单数据缺少必要字段' };
  }
  const mpAuth = await getMpAuth(openid);
  const fromAdmin = !!(payload && payload.fromAdmin);
  if (fromAdmin && mpAuth.role !== 'platform' && !(mpAuth.role === 'admin' && mpAuth.tenantId === project.tenantId)) {
    return { ok: false, msg: '越权拦截：无权替该工作室建档' };
  }

  const tenant = await getDoc(COL_TENANTS, project.tenantId);
  if (!tenant) {
    return { ok: false, msg: '目标工作室不存在' };
  }

  const cleanProj = { ...project };
  delete cleanProj._id;
  delete cleanProj.assignedPassword;
  await setDoc(COL_PROJECTS, cleanProj.id, cleanProj);

  const nowOrderStr = formatNow();
  const orderTotal = Math.max(0, Number(cleanProj.totalPrice) || 0);
  const orderPaid = Math.max(0, Number(cleanProj.paidAmount !== undefined ? cleanProj.paidAmount : orderTotal) || 0);
  const orderStatus = (orderTotal === 0 || orderPaid >= orderTotal) ? 'paid' : (orderPaid > 0 ? 'partial' : 'pending');
  const orderId = makeShortId('ORD');
  const orderNo = 'ZYO' + Date.now().toString().slice(-10) + Math.floor(Math.random() * 90 + 10);
  const orderDoc = {
    id: orderId,
    orderNo,
    tenantId: cleanProj.tenantId,
    projectId: cleanProj.id,
    buyerName: String(cleanProj.name || '').trim(),
    buyerPhone: String(cleanProj.phone || '').trim(),
    buyerIndustry: String(cleanProj.industry || '').trim(),
    productId: String(cleanProj.productId || '').trim(),
    productName: String(cleanProj.productName || cleanProj.type || '咨询陪跑产品').trim(),
    totalAmount: orderTotal,
    paidAmount: orderPaid,
    refundAmount: 0,
    status: orderStatus,
    payChannel: String((payload && payload.payChannel) || '微信支付').trim(),
    source: fromAdmin ? 'miniprogram_admin' : 'miniprogram',
    ownerName: String(cleanProj.ownerName || (tenant.brandConfig && tenant.brandConfig.mentorName) || tenant.mentorName || '').trim(),
    remark: String((payload && payload.remark) || cleanProj.payMode || '').trim(),
    payLogs: orderPaid > 0 ? [{ amount: orderPaid, channel: String((payload && payload.payChannel) || '微信支付').trim(), time: nowOrderStr, operator: fromAdmin ? '小程序导师端' : '学员小程序下单', note: '下单支付' }] : [],
    createTime: cleanProj.createTime || nowOrderStr,
    updateTime: nowOrderStr
  };
  await setDoc(COL_ORDERS, orderId, orderDoc);

  const cleanPhone = String(project.phone).trim();
  const customPass = String((payload && payload.clientPassword) || '').trim();
  const existingPass = await getDoc(COL_CLIENT_PASS, cleanPhone);
  let assignedPassword = '';
  if (customPass.length >= 4) {
    assignedPassword = customPass;
    await setDoc(COL_CLIENT_PASS, cleanPhone, { phone: cleanPhone, password: hashPassword(customPass) });
  } else if (!existingPass || !existingPass.password) {
    assignedPassword = defaultPasswordFromPhone(cleanPhone);
    await setDoc(COL_CLIENT_PASS, cleanPhone, { phone: cleanPhone, password: hashPassword(assignedPassword) });
  } else {
    assignedPassword = existingPass.password.startsWith('scrypt$') ? '已设加密密码（可由导师重置）' : existingPass.password;
  }

  let nextSession = mpAuth;
  if (!fromAdmin && mpAuth.role !== 'admin' && mpAuth.role !== 'platform' && openid) {
    nextSession = {
      role: 'client',
      tenantId: cleanProj.tenantId,
      clientPhone: cleanPhone,
      clientName: cleanProj.name,
      staffName: '',
      isStaff: false,
      byPlatform: false
    };
    await saveMpSession(openid, nextSession);
  }

  return {
    ok: true,
    project: cleanProj,
    order: orderDoc,
    assignedPassword,
    session: nextSession
  };
}

async function handleMpPlatformAction(payload, openid) {
  const mpAuth = await getMpAuth(openid);
  if (mpAuth.role !== 'platform') {
    return { ok: false, msg: '越权拦截：仅平台超级管理员可执行此操作' };
  }
  const op = String((payload && payload.op) || '').trim();
  const tenantId = String((payload && payload.tenantId) || '').trim();

  if (op === 'renew') {
    const res = await handlePcRenewTenant({ tenantId, days: payload.days, plan: payload.plan }, { role: 'platform' });
    return res;
  }
  if (op === 'toggleFreeze') {
    const res = await handlePcToggleFreezeTenant({ tenantId }, { role: 'platform' });
    return res;
  }
  if (op === 'enterTenant') {
    const tenant = await getDoc(COL_TENANTS, tenantId);
    if (!tenant) return { ok: false, msg: '工作室不存在' };
    const session = {
      role: 'admin',
      tenantId,
      clientPhone: '',
      clientName: '',
      staffName: `平台代管 · ${tenant.studioName}`,
      isStaff: false,
      byPlatform: true
    };
    await saveMpSession(openid, session);
    const projects = (await listWhereDocs(COL_PROJECTS, { tenantId })).map(cleanDocId);
    return { ok: true, session, tenant: sanitizeTenantForPlatform(tenant), projects };
  }
  return { ok: false, msg: `未知平台操作: ${op}` };
}

async function handleMpSaveTenant(payload, openid) {
  const mpAuth = await getMpAuth(openid);
  const tenant = payload && payload.tenant;
  if (!tenant || !tenant.tenantId) {
    return { ok: false, msg: '缺少 tenant.tenantId' };
  }
  if (mpAuth.role !== 'platform' && !(mpAuth.role === 'admin' && !mpAuth.isStaff && mpAuth.tenantId === tenant.tenantId)) {
    return { ok: false, msg: '越权拦截：无权修改该工作室配置' };
  }

  const existing = await getDoc(COL_TENANTS, tenant.tenantId);
  if (!existing) {
    return { ok: false, msg: '工作室不存在' };
  }

  const merged = { ...existing };
  if (tenant.studioName) merged.studioName = tenant.studioName;
  if (tenant.mentorName) merged.mentorName = tenant.mentorName;
  if (tenant.presetKey) merged.presetKey = tenant.presetKey;
  if (mpAuth.role === 'platform') {
    if (tenant.plan) merged.plan = tenant.plan;
    if (tenant.status) merged.status = tenant.status;
    if (tenant.expireTime) merged.expireTime = tenant.expireTime;
  }
  if (payload.brandConfig) merged.brandConfig = payload.brandConfig;
  if (payload.brochureConfig) merged.brochureConfig = payload.brochureConfig;
  await setDoc(COL_TENANTS, tenant.tenantId, merged);
  return { ok: true, tenantId: tenant.tenantId };
}

async function handleMpSaveProject(payload, openid) {
  const mpAuth = await getMpAuth(openid);
  const project = payload && payload.project;
  if (!project || !project.id || !project.tenantId) {
    return { ok: false, msg: 'project 缺少 id 或 tenantId' };
  }

  const existing = await getDoc(COL_PROJECTS, project.id);
  const targetTid = existing ? existing.tenantId : project.tenantId;

  if (mpAuth.role === 'platform' || (mpAuth.role === 'admin' && mpAuth.tenantId === targetTid)) {
    const safeProject = { ...project, tenantId: targetTid };
    delete safeProject._id;
    await setDoc(COL_PROJECTS, project.id, safeProject);
    return { ok: true, projectId: project.id };
  }

  if (mpAuth.role === 'client' && existing && existing.tenantId === mpAuth.tenantId && existing.phone === mpAuth.clientPhone) {
    // 客户仅能更新自身行动项打卡/评价/交付确认，不可篡改价格、阶段与归属工作室
    const updated = {
      ...existing,
      sessions: Array.isArray(project.sessions) ? project.sessions : existing.sessions,
      deliverables: Array.isArray(project.deliverables) ? project.deliverables : existing.deliverables,
      clientReview: project.clientReview !== undefined ? project.clientReview : existing.clientReview,
      updateTime: formatNow()
    };
    delete updated._id;
    await setDoc(COL_PROJECTS, project.id, updated);
    return { ok: true, projectId: project.id };
  }

  return { ok: false, msg: '越权拦截：无权保存该学员项目' };
}

async function handleMpDeleteProject(payload, openid) {
  const mpAuth = await getMpAuth(openid);
  const projectId = String((payload && payload.projectId) || '').trim();
  const tenantId = String((payload && payload.tenantId) || '').trim();
  if (!projectId || !tenantId) {
    return { ok: false, msg: '缺少 projectId 或 tenantId' };
  }
  if (mpAuth.role !== 'platform' && !(mpAuth.role === 'admin' && !mpAuth.isStaff && mpAuth.tenantId === tenantId)) {
    return { ok: false, msg: '越权拦截：仅工作室主理人或平台管理员可删除学员档案' };
  }
  const proj = await getDoc(COL_PROJECTS, projectId);
  if (!proj) {
    return { ok: false, msg: '学员档案不存在' };
  }
  if (proj.tenantId !== tenantId) {
    return { ok: false, msg: '越权拦截：禁止跨工作室删除学员档案' };
  }
  await db.collection(COL_PROJECTS).doc(projectId).remove();
  if (proj.phone) {
    const samePhoneProjects = await listWhereDocs(COL_PROJECTS, { phone: proj.phone });
    if (samePhoneProjects.length === 0) {
      try {
        await db.collection(COL_CLIENT_PASS).doc(String(proj.phone)).remove();
      } catch (e) {}
    }
  }
  return { ok: true, deletedId: projectId };
}

async function handleMpSaveClientPassword(payload, openid) {
  const mpAuth = await getMpAuth(openid);
  const phone = String((payload && payload.phone) || '').trim();
  const newPassword = String((payload && (payload.newPassword || payload.password)) || '').trim();
  const oldPassword = String((payload && payload.oldPassword) || '').trim();

  if (!phone || newPassword.length < 4) {
    return { ok: false, msg: '手机号不能为空且新密码不少于 4 位' };
  }

  if (mpAuth.role === 'client') {
    if (mpAuth.clientPhone !== phone) {
      return { ok: false, msg: '越权拦截：仅可修改本人登录密码' };
    }
    const passDoc = await getDoc(COL_CLIENT_PASS, phone);
    const stored = (passDoc && passDoc.password) || defaultPasswordFromPhone(phone);
    const pv = verifyPassword(oldPassword, stored);
    if (!pv.ok) {
      return { ok: false, msg: '原登录密码不正确' };
    }
    await setDoc(COL_CLIENT_PASS, phone, { phone, password: hashPassword(newPassword) });
    return { ok: true };
  }

  if (mpAuth.role === 'platform') {
    await setDoc(COL_CLIENT_PASS, phone, { phone, password: hashPassword(newPassword) });
    return { ok: true };
  }

  if (mpAuth.role === 'admin' && !mpAuth.isStaff && mpAuth.tenantId) {
    const ownProjects = await listWhereDocs(COL_PROJECTS, { tenantId: mpAuth.tenantId, phone });
    if (ownProjects.length === 0) {
      return { ok: false, msg: '越权拦截：该手机号不属于当前工作室客户' };
    }
    await setDoc(COL_CLIENT_PASS, phone, { phone, password: hashPassword(newPassword) });
    return { ok: true };
  }

  return { ok: false, msg: '越权拦截：无权修改该客户密码' };
}

const BROCHURE_EVENT_LABELS = {
  view: '打开宣传单链接',
  share: '转发分享链接',
  wechat: '点击加微信',
  phone: '点击拨打电话',
  image: '放大查看图片',
  lead: '留下联系方式',
  lead_submit: '引流答卷留资'
};

async function getVisitorIdentity(openid) {
  const uid = String(openid || '').trim();
  if (!uid || uid.startsWith('anon_')) return null;
  const existing = await getDoc(COL_VISITORS, uid);
  if (existing) {
    return (existing.phone || existing.wechat) ? cleanDocId(existing) : null;
  }
  const visits = await listWhereDocs(COL_VISITS, { openid: uid }).catch(() => []);
  const matched = visits
    .filter(v => v && (v.viewerPhone || v.viewerWechat))
    .sort((a, b) => (Number(b.lastVisitTs) || 0) - (Number(a.lastVisitTs) || 0))[0];
  if (!matched) return null;
  const rawName = String(matched.viewerName || '').trim();
  const cleanName = rawName.startsWith('微信访客 #') ? '' : rawName;
  const nowStr = formatNow();
  const migrated = {
    openid: uid,
    name: cleanName,
    phone: String(matched.viewerPhone || '').trim(),
    wechat: String(matched.viewerWechat || '').trim(),
    lastTenantId: String(matched.tenantId || '').trim(),
    authSource: 'migrated_visit',
    firstAuthTime: matched.firstVisitTime || nowStr,
    lastAuthTime: nowStr
  };
  await setDoc(COL_VISITORS, uid, migrated);
  return cleanDocId(migrated);
}

async function upsertVisitorIdentity(openid, patch = {}) {
  const uid = String(openid || '').trim();
  if (!uid || uid.startsWith('anon_')) return null;
  const prev = await getDoc(COL_VISITORS, uid);
  const nowStr = formatNow();
  const nextName = String(patch.name || '').trim().slice(0, 40);
  const nextPhone = String(patch.phone || '').trim().slice(0, 30);
  const nextWechat = String(patch.wechat || '').trim().slice(0, 50);
  const prevName = (prev && prev.name) || '';
  const doc = {
    openid: uid,
    name: nextName || prevName,
    phone: nextPhone || ((prev && prev.phone) || ''),
    wechat: nextWechat || ((prev && prev.wechat) || ''),
    lastTenantId: String(patch.lastTenantId || (prev && prev.lastTenantId) || '').trim(),
    authSource: String(patch.authSource || (prev && prev.authSource) || 'manual_lead').trim(),
    firstAuthTime: (prev && prev.firstAuthTime) || nowStr,
    lastAuthTime: nowStr
  };
  await setDoc(COL_VISITORS, uid, doc);
  return cleanDocId(doc);
}

async function handleMpTrackBrochure(payload, openid) {
  const tenantId = String((payload && payload.tenantId) || 'platform').trim() || 'platform';
  const eventType = String((payload && payload.eventType) || 'view').trim();
  const viewerName = String((payload && payload.viewerName) || '').trim().slice(0, 40);
  const viewerPhone = String((payload && payload.viewerPhone) || '').trim().slice(0, 30);
  const viewerWechat = String((payload && payload.viewerWechat) || '').trim().slice(0, 50);
  const viewerRole = String((payload && payload.viewerRole) || 'guest').trim();
  const source = String((payload && payload.source) || '').trim().slice(0, 40);
  const detail = String((payload && payload.detail) || '').trim().slice(0, 120);
  const nowStr = formatNow();
  const nowTs = Date.now();
  const uid = openid || 'anon_' + nowTs.toString(36);
  const docId = `${tenantId}_${uid}`;

  const [existing, globalIdentity, mpAuth] = await Promise.all([
    getDoc(COL_VISITS, docId),
    getVisitorIdentity(openid),
    openid ? getMpAuth(openid).catch(() => null) : Promise.resolve(null)
  ]);

  const effectiveName = viewerName || (globalIdentity && globalIdentity.name) || (mpAuth && mpAuth.clientName) || '';
  const effectivePhone = viewerPhone || (globalIdentity && globalIdentity.phone) || (mpAuth && mpAuth.clientPhone) || '';
  const effectiveWechat = viewerWechat || (globalIdentity && globalIdentity.wechat) || '';

  if (viewerPhone || viewerWechat) {
    await upsertVisitorIdentity(openid, {
      name: effectiveName,
      phone: effectivePhone,
      wechat: effectiveWechat,
      lastTenantId: tenantId,
      authSource: (payload && payload.authSource) || 'manual_lead'
    });
  }

  const logEntry = {
    time: nowStr,
    ts: nowTs,
    type: eventType,
    label: BROCHURE_EVENT_LABELS[eventType] || '访问互动',
    detail: detail || (source && eventType === 'view' ? `来源：${source}` : '')
  };

  if (!existing) {
    const shortId = uid.slice(-4).toUpperCase();
    await setDoc(COL_VISITS, docId, {
      tenantId,
      openid: uid,
      shortId,
      viewerName: effectiveName || `微信访客 #${shortId}`,
      viewerPhone: effectivePhone,
      viewerWechat: effectiveWechat,
      viewerRole,
      source: source || '直接打开',
      viewCount: eventType === 'view' ? 1 : 0,
      shareCount: eventType === 'share' ? 1 : 0,
      wechatClickCount: eventType === 'wechat' ? 1 : 0,
      phoneClickCount: eventType === 'phone' ? 1 : 0,
      imagePreviewCount: eventType === 'image' ? 1 : 0,
      firstVisitTime: nowStr,
      lastVisitTime: nowStr,
      lastVisitTs: nowTs,
      actionLogs: [logEntry]
    });
  } else {
    const prevLogs = Array.isArray(existing.actionLogs) ? existing.actionLogs : [];
    const nextLogs = [logEntry, ...prevLogs].slice(0, 30);
    const updateData = {
      lastVisitTime: nowStr,
      lastVisitTs: nowTs,
      actionLogs: nextLogs
    };
    if (effectiveName && (!existing.viewerName || String(existing.viewerName).startsWith('微信访客 #') || viewerName)) {
      updateData.viewerName = effectiveName;
    }
    if (effectivePhone && (!existing.viewerPhone || viewerPhone)) {
      updateData.viewerPhone = effectivePhone;
    }
    if (effectiveWechat && (!existing.viewerWechat || viewerWechat)) {
      updateData.viewerWechat = effectiveWechat;
    }
    if (viewerRole && viewerRole !== 'guest') updateData.viewerRole = viewerRole;
    if (source && (!existing.source || existing.source === '直接打开')) updateData.source = source;
    if (eventType === 'view') updateData.viewCount = _.inc(1);
    if (eventType === 'share') updateData.shareCount = _.inc(1);
    if (eventType === 'wechat') updateData.wechatClickCount = _.inc(1);
    if (eventType === 'phone') updateData.phoneClickCount = _.inc(1);
    if (eventType === 'image') updateData.imagePreviewCount = _.inc(1);
    await db.collection(COL_VISITS).doc(docId).update({ data: updateData });
  }

  const finalPhone = effectivePhone || (existing && existing.viewerPhone) || '';
  const finalWechat = effectiveWechat || (existing && existing.viewerWechat) || '';
  const finalName = effectiveName
    || (existing && existing.viewerName && !String(existing.viewerName).startsWith('微信访客 #') ? existing.viewerName : '')
    || '';
  const hasIdentity = !!(finalPhone || finalWechat);

  return {
    ok: true,
    hasIdentity,
    profile: {
      name: finalName,
      phone: finalPhone,
      wechat: finalWechat
    }
  };
}

async function handleMpGetBrochureVisits(payload, openid) {
  const mpAuth = await getMpAuth(openid);
  if (!mpAuth || (mpAuth.role !== 'admin' && mpAuth.role !== 'platform')) {
    return { ok: false, msg: '仅工作室导师或平台管理员可查看获客雷达' };
  }
  const targetTenantId = mpAuth.role === 'platform'
    ? String((payload && payload.tenantId) || mpAuth.tenantId || '').trim()
    : String(mpAuth.tenantId || '').trim();
  if (!targetTenantId) {
    return { ok: false, msg: '缺少所属工作室标识' };
  }
  const rows = await listWhereDocs(COL_VISITS, { tenantId: targetTenantId }).catch(() => []);
  const visitors = rows
    .map(v => {
      const copy = cleanDocId(v);
      copy.isHighIntent = !!(
        copy.viewerPhone ||
        copy.viewerWechat ||
        (Number(copy.wechatClickCount) || 0) > 0 ||
        (Number(copy.phoneClickCount) || 0) > 0
      );
      copy.actionLogs = Array.isArray(copy.actionLogs) ? copy.actionLogs.slice(0, 30) : [];
      return copy;
    })
    .sort((a, b) => (Number(b.lastVisitTs) || 0) - (Number(a.lastVisitTs) || 0))
    .slice(0, 100);

  let totalViews = 0;
  let totalShares = 0;
  let totalLeads = 0;
  visitors.forEach(v => {
    totalViews += Number(v.viewCount) || 0;
    totalShares += Number(v.shareCount) || 0;
    if (v.isHighIntent) totalLeads += 1;
  });

  return {
    ok: true,
    stats: {
      totalVisitors: visitors.length,
      totalViews,
      totalShares,
      totalLeads
    },
    visitors
  };
}

async function handleMpGetPhoneNumber(payload, openid) {
  const code = String((payload && payload.code) || '').trim();
  if (!code) {
    return { ok: false, msg: '缺少微信手机号授权凭证 code' };
  }
  try {
    const res = await cloud.openapi.phonenumber.getPhoneNumber({ code });
    const info = (res && res.phoneInfo) || {};
    const phone = String(info.purePhoneNumber || info.phoneNumber || '').trim();
    if (!phone) {
      return { ok: false, msg: '未能解析到微信手机号，请手动填写' };
    }
    const tenantId = String((payload && payload.tenantId) || '').trim();
    const viewerName = String((payload && payload.viewerName) || '').trim().slice(0, 40);
    const viewerWechat = String((payload && payload.viewerWechat) || '').trim().slice(0, 50);
    const savedIdentity = await upsertVisitorIdentity(openid, {
      phone,
      name: viewerName,
      wechat: viewerWechat,
      lastTenantId: tenantId || 'platform',
      authSource: 'wx_phone'
    });
    const finalName = (savedIdentity && savedIdentity.name) || viewerName;
    const finalWechat = (savedIdentity && savedIdentity.wechat) || viewerWechat;
    if (tenantId) {
      await handleMpTrackBrochure({
        tenantId,
        eventType: 'lead',
        viewerName: finalName,
        viewerPhone: phone,
        viewerWechat: finalWechat,
        authSource: 'wx_phone',
        detail: '微信一键授权手机号'
      }, openid);
    }
    return {
      ok: true,
      phone,
      hasIdentity: true,
      profile: {
        name: finalName,
        phone,
        wechat: finalWechat
      }
    };
  } catch (err) {
    return {
      ok: false,
      msg: (err && (err.errMsg || err.message)) || '微信一键获取手机号失败，请手动输入'
    };
  }
}

async function handleMpResetMyVisitorIdentity(payload, openid) {
  const uid = String(openid || '').trim();
  if (!uid || uid.startsWith('anon_')) {
    return { ok: false, msg: '未获取到微信身份标识 openid' };
  }
  await deleteDoc(COL_VISITORS, uid);
  const visits = await listWhereDocs(COL_VISITS, { openid: uid }).catch(() => []);
  let clearedVisits = 0;
  for (const v of visits) {
    const docId = (v && v._id) || (v && v.tenantId ? `${v.tenantId}_${uid}` : '');
    if (docId && await deleteDoc(COL_VISITS, docId)) {
      clearedVisits += 1;
    }
  }
  if (payload && payload.alsoLogout) {
    await deleteDoc(COL_MP_SESSIONS, uid);
  }
  return { ok: true, clearedVisits };
}

async function handlePcResetVisitorIdentity(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  if (!canDeleteTenantResource(auth)) {
    return { ok: false, statusCode: 403, msg: '仅工作室主理人或平台超管可重置访客身份' };
  }
  const targetOpenId = String((payload && payload.openid) || '').trim();
  if (!targetOpenId) {
    return { ok: false, statusCode: 400, msg: '缺少访客 openid' };
  }
  await deleteDoc(COL_VISITS, `${gate.tenantId}_${targetOpenId}`);
  const remaining = await listWhereDocs(COL_VISITS, { openid: targetOpenId }).catch(() => []);
  for (const v of remaining) {
    if (auth.role === 'platform' || v.tenantId === gate.tenantId) {
      const docId = (v && v._id) || (v && v.tenantId ? `${v.tenantId}_${targetOpenId}` : '');
      if (docId) await deleteDoc(COL_VISITS, docId);
    }
  }
  await setDoc(COL_VISITORS, targetOpenId, {
    openid: targetOpenId,
    name: '',
    phone: '',
    wechat: '',
    lastTenantId: gate.tenantId,
    authSource: 'pc_reset',
    resetAt: formatNow()
  });
  return { ok: true, resetOpenId: targetOpenId };
}

// ==================== PC 端登录与平台治理 / 工作室交付接口 ====================

async function ensureSeedTenantsIfEmpty() {
  let tenants = await listAllDocs(COL_TENANTS);
  if (tenants.length === 0) {
    for (const t of getSeedTenants()) {
      await setDoc(COL_TENANTS, t.tenantId, {
        ...t,
        password: hashPassword(t.password || '8888'),
        brandConfig: buildDefaultBrandForTenant(t)
      });
    }
    tenants = await listAllDocs(COL_TENANTS);
  }
  return tenants;
}

async function handlePcLogin(payload) {
  const loginType = String(payload.loginType || 'studio').trim();
  const username = String(payload.username || '').trim();
  const password = String(payload.password || '').trim();

  if (!password) {
    return { ok: false, statusCode: 400, msg: '请输入登录密码' };
  }

  if (loginType === 'platform') {
    if (username && username.toLowerCase() !== 'platform') {
      return { ok: false, statusCode: 401, msg: '平台管理员账号应为 platform' };
    }
    if (!safeEqualString(password, PLATFORM_PASSCODE)) {
      return { ok: false, statusCode: 401, msg: '平台超级口令不正确' };
    }
    const user = {
      userId: 'PLATFORM-ROOT',
      username: 'platform',
      name: '果石空间总控官',
      title: 'SaaS 平台超级管理员',
      role: 'platform',
      tenantId: ''
    };
    return {
      ok: true,
      token: signPcToken(user),
      user,
      tenant: null
    };
  }

  if (!username) {
    return { ok: false, statusCode: 400, msg: '请输入导师手机号或助教账号' };
  }

  const tenants = await ensureSeedTenantsIfEmpty();
  // 1. 先按导师主账号（ownerPhone + password）匹配
  const matchedTenant = tenants.find(t => t.ownerPhone === username);
  if (matchedTenant) {
    const pv = verifyPassword(password, matchedTenant.password);
    if (!pv.ok) {
      return { ok: false, statusCode: 401, msg: '工作室登录密码不正确' };
    }
    if (pv.needsUpgrade) {
      matchedTenant.password = hashPassword(password);
      await setDoc(COL_TENANTS, matchedTenant.tenantId, matchedTenant);
    }
    const st = getTenantStatusInfo(matchedTenant);
    if (!st.ok) {
      return { ok: false, statusCode: 403, msg: `工作室【${matchedTenant.studioName}】${st.label}，请联系平台续费` };
    }
    const user = {
      userId: `OWNER-${matchedTenant.tenantId}`,
      username: matchedTenant.ownerPhone,
      name: matchedTenant.mentorName,
      title: `${matchedTenant.studioName} · 首席主理人`,
      role: 'tenant_owner',
      tenantId: matchedTenant.tenantId
    };
    return {
      ok: true,
      token: signPcToken(user),
      user,
      tenant: sanitizeTenantForPlatform(matchedTenant)
    };
  }

  // 2. 再按工作室助教子账号匹配
  const staffList = await listWhereDocs(COL_STAFF, { username });
  const staff = staffList.find(s => String(s.username || '').toLowerCase() === username.toLowerCase());
  if (!staff) {
    return { ok: false, statusCode: 401, msg: '未找到该工作室账号或密码不正确' };
  }
  const sv = verifyPassword(password, staff.password);
  if (!sv.ok) {
    return { ok: false, statusCode: 401, msg: '未找到该工作室账号或密码不正确' };
  }
  if (sv.needsUpgrade) {
    staff.password = hashPassword(password);
    await setDoc(COL_STAFF, staff.id, staff);
  }
  if (staff.status !== 'active') {
    return { ok: false, statusCode: 403, msg: '该助教账号已被停用' };
  }
  const staffTenant = tenants.find(t => t.tenantId === staff.tenantId);
  const st = getTenantStatusInfo(staffTenant);
  if (!st.ok) {
    return { ok: false, statusCode: 403, msg: `所属工作室${st.label}，无法登录` };
  }
  const user = {
    userId: staff.id,
    username: staff.username,
    name: staff.name,
    title: staff.title || `${staffTenant.studioName} · 交付助教`,
    role: 'tenant_staff',
    tenantId: staff.tenantId
  };
  return {
    ok: true,
    token: signPcToken(user),
    user,
    tenant: sanitizeTenantForPlatform(staffTenant)
  };
}

async function handlePcPlatformOverview(auth) {
  if (auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台超级管理员可访问总控台大盘' };
  }
  const [allTenants, projects, billingConfig, upgradeOrdersRaw] = await Promise.all([
    ensureSeedTenantsIfEmpty(),
    listAllDocs(COL_PROJECTS),
    getPlatformBillingConfig().catch(() => ({ ...DEFAULT_PLATFORM_BILLING })),
    listAllDocs(COL_UPGRADE_ORDERS).catch(() => [])
  ]);
  const upgradeOrders = (Array.isArray(upgradeOrdersRaw) ? upgradeOrdersRaw : [])
    .sort((a, b) => (Number(b.createdTs) || 0) - (Number(a.createdTs) || 0))
    .slice(0, 50);

  const enrichTenant = t => {
    const own = projects.filter(p => p.tenantId === t.tenantId);
    const statusInfo = getTenantStatusInfo(t);
    return {
      ...sanitizeTenantForPlatform(t),
      statusInfo,
      projectCount: own.length,
      paidTotal: own.reduce((sum, p) => sum + (Number(p.paidAmount) || 0), 0),
      pendingReplies: own.reduce(
        (sum, p) => sum + (p.sessions || []).filter(s => (s.clientFeedback || s.clientRating > 0) && !s.consultantReply).length,
        0
      )
    };
  };

  const enrichedAll = allTenants.map(enrichTenant);
  const tenants = enrichedAll.filter(t => !(t.statusInfo && t.statusInfo.isArchived));
  const archivedTenants = enrichedAll
    .filter(t => t.statusInfo && t.statusInfo.isArchived)
    .sort((a, b) => String(b.archivedAt || b.deletedAt || '').localeCompare(String(a.archivedAt || a.deletedAt || '')));

  const activeTenantIds = new Set(tenants.map(t => t.tenantId));
  const activeProjects = projects.filter(p => activeTenantIds.has(p.tenantId));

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
    user: auth,
    tenants,
    archivedTenants,
    statusCounts,
    totalProjects: activeProjects.length,
    totalPaid: activeProjects.reduce((s, p) => s + (Number(p.paidAmount) || 0), 0),
    billingConfig,
    upgradeOrders
  };
}

function normalizeDateKey(raw) {
  if (!raw) return '';
  const s = String(raw).trim();
  const m = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
  }
  const ts = Number(raw);
  if (ts > 1000000000000) {
    return formatDate(new Date(ts));
  }
  return '';
}

async function handlePcPlatformMonitor(payload, auth) {
  if (auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台超级管理员可查看全平台数据监控' };
  }
  const rawDays = Number(payload && payload.days) || 30;
  const days = [7, 30, 90].includes(rawDays) ? rawDays : 30;

  const [allTenants, projects, orders, products, libraryDocs, visits, leadSubmissions, upgradeOrders, auditLogsRaw, apiErrorsRaw] = await Promise.all([
    ensureSeedTenantsIfEmpty(),
    listAllDocs(COL_PROJECTS).catch(() => []),
    listAllDocs(COL_ORDERS).catch(() => []),
    listAllDocs(COL_PRODUCTS).catch(() => []),
    listAllDocs(COL_LIBRARY).catch(() => []),
    listAllDocs(COL_VISITS).catch(() => []),
    listAllDocs(COL_LEAD_SUBMISSIONS).catch(() => []),
    listAllDocs(COL_UPGRADE_ORDERS).catch(() => []),
    listAllDocs(COL_AUDIT_LOGS).catch(() => []),
    listAllDocs(COL_API_ERRORS).catch(() => [])
  ]);

  const activeTenants = allTenants.filter(t => {
    const st = getTenantStatusInfo(t);
    return !(st && st.isArchived);
  });
  const activeTenantIds = new Set(activeTenants.map(t => t.tenantId));

  // 生成日期序列（近 N 天）
  const todayStr = formatDate(new Date());
  const todayDate = new Date(todayStr.replace(/-/g, '/'));
  const dateKeys = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(todayDate.getTime() - i * 86400000);
    dateKeys.push(formatDate(d));
  }
  const startDateKey = dateKeys[0] || todayStr;
  const bucketMap = new Map();
  dateKeys.forEach(k => {
    bucketMap.set(k, {
      date: k,
      revenue: 0,
      newProjects: 0,
      visits: 0,
      leads: 0,
      newTenants: 0
    });
  });

  // 按租户分组便于汇总存储和活跃指标
  const projectsByTenant = new Map();
  const ordersByTenant = new Map();
  const productsByTenant = new Map();
  const libraryByTenant = new Map();
  const visitsByTenant = new Map();
  const leadsByTenant = new Map();

  const pushMap = (map, tid, item) => {
    if (!tid || !activeTenantIds.has(tid)) return;
    if (!map.has(tid)) map.set(tid, []);
    map.get(tid).push(item);
  };

  projects.forEach(p => p && pushMap(projectsByTenant, p.tenantId, p));
  orders.forEach(o => o && pushMap(ordersByTenant, o.tenantId, o));
  products.forEach(p => p && pushMap(productsByTenant, p.tenantId, p));
  libraryDocs.forEach(d => d && pushMap(libraryByTenant, d.tenantId, d));
  visits.forEach(v => v && pushMap(visitsByTenant, v.tenantId, v));
  leadSubmissions.forEach(l => l && pushMap(leadsByTenant, l.tenantId, l));

  // 统一财务口径：工作室只要存在非取消订单，即以订单净实收 (paid - refund) 为唯一营收来源；否则回退至学员档案立项实收
  const tenantsWithOrders = new Set();
  orders.forEach(o => {
    if (o && o.tenantId && activeTenantIds.has(o.tenantId) && o.status !== 'cancelled') {
      tenantsWithOrders.add(o.tenantId);
    }
  });

  // 统计趋势（近 N 天）
  activeTenants.forEach(t => {
    const dk = normalizeDateKey(t.createTime || t.createdAt);
    if (dk && bucketMap.has(dk)) bucketMap.get(dk).newTenants += 1;
  });

  projects.forEach(p => {
    if (!p || !activeTenantIds.has(p.tenantId)) return;
    const dk = normalizeDateKey(p.createTime || p.startDate || p.createdAt);
    if (dk && bucketMap.has(dk)) {
      bucketMap.get(dk).newProjects += 1;
      if (!tenantsWithOrders.has(p.tenantId)) {
        bucketMap.get(dk).revenue += Math.max(0, Number(p.paidAmount) || 0);
      }
    }
  });

  orders.forEach(o => {
    if (!o || !activeTenantIds.has(o.tenantId)) return;
    if (o.status === 'cancelled' || o.status === 'refunded') return;
    const paid = Math.max(0, Number(o.paidAmount !== undefined ? o.paidAmount : o.amount) || 0);
    const ref = Math.max(0, Number(o.refundAmount) || 0);
    const netPaid = Math.max(0, paid - ref);
    const dk = normalizeDateKey(o.paidAt || o.createTime || o.createdAt);
    if (dk && bucketMap.has(dk)) {
      bucketMap.get(dk).revenue += netPaid;
    }
  });

  visits.forEach(v => {
    if (!v || !activeTenantIds.has(v.tenantId)) return;
    const dk = normalizeDateKey(v.visitTime || v.createTime || v.time);
    if (dk && bucketMap.has(dk)) bucketMap.get(dk).visits += 1;
  });

  leadSubmissions.forEach(l => {
    if (!l || !activeTenantIds.has(l.tenantId)) return;
    const dk = normalizeDateKey(l.createTime || l.submitTime);
    if (dk && bucketMap.has(dk)) bucketMap.get(dk).leads += 1;
  });

  // 逐租户汇总：存储排行 + 到期预警 + 活跃营收排行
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
    const statusInfo = getTenantStatusInfo(t);
    const tProjects = projectsByTenant.get(tid) || [];
    const tOrders = ordersByTenant.get(tid) || [];
    const tProducts = productsByTenant.get(tid) || [];
    const tLibrary = libraryByTenant.get(tid) || [];
    const tVisits = visitsByTenant.get(tid) || [];
    const tLeads = leadsByTenant.get(tid) || [];

    const storage = summarizeTenantStorage(t, tLibrary, tProducts, tProjects);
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
      stateKey: statusInfo.stateKey,
      ...storage
    });

    // 营收与活跃统计（与订单管理页一致：有订单仅按订单净实收，无订单回退学员立项实收）
    const hasOrders = tenantsWithOrders.has(tid);
    let cumulativeRevenue = 0;
    let periodRevenue = 0;
    let periodNewProjects = 0;
    tProjects.forEach(p => {
      const amt = Math.max(0, Number(p.paidAmount) || 0);
      if (!hasOrders) cumulativeRevenue += amt;
      const dk = normalizeDateKey(p.createTime || p.startDate || p.createdAt);
      if (dk && dk >= startDateKey) {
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
          const dk = normalizeDateKey(o.paidAt || o.createTime || o.createdAt);
          if (dk && dk >= startDateKey) periodRevenue += netPaid;
        }
      });
    }
    const periodVisits = tVisits.filter(v => {
      const dk = normalizeDateKey(v.visitTime || v.createTime || v.time);
      return dk && dk >= startDateKey;
    }).length;
    const periodLeads = tLeads.filter(l => {
      const dk = normalizeDateKey(l.createTime || l.submitTime);
      return dk && dk >= startDateKey;
    }).length;
    const pendingReplies = tProjects.reduce(
      (sum, p) => sum + (p.sessions || []).filter(s => (s.clientFeedback || s.clientRating > 0) && !s.consultantReply).length,
      0
    );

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
      stateKey: statusInfo.stateKey,
      daysLeft: statusInfo.daysLeft,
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

    // 到期预警：已到期 或 未冻结且 14 天内到期
    if (statusInfo.stateKey === 'expired' || ((statusInfo.stateKey === 'trial' || statusInfo.stateKey === 'active') && statusInfo.daysLeft <= 14)) {
      let urgency = 'notice';
      let urgencyOrder = 3;
      if (statusInfo.stateKey === 'expired') { urgency = 'expired'; urgencyOrder = 0; }
      else if (statusInfo.daysLeft <= 3) { urgency = 'critical'; urgencyOrder = 1; }
      else if (statusInfo.daysLeft <= 7) { urgency = 'warning'; urgencyOrder = 2; }
      expiringAlerts.push({
        tenantId: tid,
        studioName: t.studioName || tid,
        mentorName: t.mentorName || '',
        ownerPhone: t.ownerPhone || '',
        plan: t.plan || '',
        expireTime: t.expireTime || '',
        daysLeft: statusInfo.stateKey === 'expired' ? -1 : statusInfo.daysLeft,
        stateKey: statusInfo.stateKey,
        isTrial: !!statusInfo.isTrial,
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

  const trend = dateKeys.map(k => bucketMap.get(k));
  const pendingUpgradeOrders = (Array.isArray(upgradeOrders) ? upgradeOrders : []).filter(o => o && o.status === 'pending').length;

  const periodErrors = (Array.isArray(apiErrorsRaw) ? apiErrorsRaw : [])
    .filter(e => {
      const dk = normalizeDateKey(e && (e.createTime || e.ts));
      return dk && dk >= startDateKey;
    })
    .sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0));

  const errorActionMap = new Map();
  let error5xxCount = 0;
  let error4xxCount = 0;
  periodErrors.forEach(e => {
    const sc = Number(e.statusCode) || 500;
    if (sc >= 500) error5xxCount += 1;
    else error4xxCount += 1;
    const act = String(e.action || 'unknown');
    if (!errorActionMap.has(act)) {
      errorActionMap.set(act, {
        action: act,
        totalCount: 0,
        count5xx: 0,
        count4xx: 0,
        lastTime: e.createTime || '',
        lastMsg: e.msg || '',
        lastStatusCode: sc
      });
    }
    const row = errorActionMap.get(act);
    row.totalCount += 1;
    if (sc >= 500) row.count5xx += 1;
    else row.count4xx += 1;
  });

  const errorByAction = Array.from(errorActionMap.values())
    .sort((a, b) => (b.count5xx - a.count5xx) || (b.totalCount - a.totalCount))
    .slice(0, 12);

  const periodAudits = (Array.isArray(auditLogsRaw) ? auditLogsRaw : [])
    .filter(a => {
      const dk = normalizeDateKey(a && (a.createTime || a.ts));
      return dk && dk >= startDateKey;
    })
    .sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0));

  return {
    ok: true,
    days,
    generatedAt: formatNow(),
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
      pendingUpgradeOrders,
      periodErrorCount: periodErrors.length,
      error5xxCount,
      error4xxCount,
      periodAuditCount: periodAudits.length
    },
    expiringAlerts,
    storageRanking,
    trend,
    studioActivityRanking,
    opsMonitor: {
      periodErrorCount: periodErrors.length,
      error5xxCount,
      error4xxCount,
      periodAuditCount: periodAudits.length,
      errorByAction,
      recentErrors: periodErrors.slice(0, 25).map(cleanDocId),
      recentAudits: periodAudits.slice(0, 40).map(cleanDocId)
    }
  };
}

async function recordApiError({ action, tenantId, operatorName, operatorRole, statusCode, code, msg, durationMs }) {
  const id = makeShortId('ERR');
  const nowTs = Date.now();
  const doc = {
    id,
    action: String(action || 'unknown').slice(0, 60),
    tenantId: String(tenantId || '').slice(0, 60),
    operatorName: String(operatorName || '').slice(0, 40),
    operatorRole: String(operatorRole || '').slice(0, 24),
    statusCode: Number(statusCode) || 500,
    code: String(code || '').slice(0, 48),
    msg: String(msg || '').slice(0, 240),
    durationMs: Math.max(0, Number(durationMs) || 0),
    createTime: formatNow(),
    ts: nowTs
  };
  await setDoc(COL_API_ERRORS, id, doc);
}

async function recordAuditLog({ action, actionLabel, category, tenantId, studioName, auth, targetId, targetName, detail, ok, statusCode }) {
  const id = makeShortId('AUD');
  const nowTs = Date.now();
  const doc = {
    id,
    action: String(action || '').slice(0, 60),
    actionLabel: String(actionLabel || action || '').slice(0, 60),
    category: String(category || 'tenant').slice(0, 24),
    tenantId: String(tenantId || '').slice(0, 60),
    studioName: String(studioName || '').slice(0, 80),
    operatorRole: String((auth && auth.role) || '').slice(0, 24),
    operatorName: String((auth && (auth.name || auth.username)) || '系统').slice(0, 40),
    operatorUser: String((auth && auth.username) || '').slice(0, 40),
    targetId: String(targetId || '').slice(0, 80),
    targetName: String(targetName || '').slice(0, 120),
    detail: String(detail || '').slice(0, 300),
    ok: ok !== false,
    statusCode: Number(statusCode) || 200,
    createTime: formatNow(),
    ts: nowTs
  };
  await setDoc(COL_AUDIT_LOGS, id, doc);
}

async function maybeRecordAuditLog(action, payload, auth, res) {
  const p = payload || {};
  const ok = !!(res && res.ok);
  const statusCode = (res && res.statusCode) || (ok ? 200 : 400);
  const tenantId = String(p.targetTenantId || p.tenantId || (res && res.tenant && res.tenant.tenantId) || (auth && auth.tenantId) || '');
  const studioName = String((res && res.tenant && res.tenant.studioName) || p.studioName || '');

  if (action === 'pcCreateTenant') {
    await recordAuditLog({ action, actionLabel: '开通新工作室', category: 'tenant', tenantId, studioName, auth, targetId: tenantId, targetName: studioName || p.mentorName || '', detail: `套餐：${p.plan || '标准版'}，导师：${p.mentorName || ''}`, ok, statusCode });
  } else if (action === 'pcRenewTenant') {
    await recordAuditLog({ action, actionLabel: '续费 / 调整有效期', category: 'billing', tenantId, studioName, auth, targetId: tenantId, targetName: studioName || tenantId, detail: `套餐：${p.plan || '续费'}，到期至 ${(res && res.tenant && res.tenant.expireTime) || p.expireTime || ''}`, ok, statusCode });
  } else if (action === 'pcToggleFreezeTenant') {
    const nextStatus = (res && res.tenant && res.tenant.status) || '';
    await recordAuditLog({ action, actionLabel: nextStatus === 'frozen' ? '冻结工作室' : '解冻工作室', category: 'tenant', tenantId, studioName, auth, targetId: tenantId, targetName: studioName || tenantId, detail: `状态变更为：${nextStatus || '已切换'}`, ok, statusCode });
  } else if (action === 'pcArchiveTenant') {
    await recordAuditLog({ action, actionLabel: '停用归档工作室', category: 'tenant', tenantId, studioName, auth, targetId: tenantId, targetName: studioName || tenantId, detail: '移入回收站归档', ok, statusCode });
  } else if (action === 'pcRestoreTenant') {
    await recordAuditLog({ action, actionLabel: '恢复归档工作室', category: 'tenant', tenantId, studioName, auth, targetId: tenantId, targetName: studioName || tenantId, detail: '从回收站恢复运营', ok, statusCode });
  } else if (action === 'pcPurgeTenant') {
    await recordAuditLog({ action, actionLabel: '永久删除工作室', category: 'tenant', tenantId, studioName, auth, targetId: tenantId, targetName: studioName || tenantId, detail: '物理清空该工作室全部业务数据', ok, statusCode });
  } else if (action === 'pcUpdateTenantQuota') {
    const oldGb = res && res.oldQuotaBytes ? formatBytesReadable(res.oldQuotaBytes) : '';
    const newGb = res && res.newQuotaBytes ? formatBytesReadable(res.newQuotaBytes) : `${p.quotaGb || ''} GB`;
    await recordAuditLog({ action, actionLabel: '调整存储配额', category: 'tenant', tenantId, studioName, auth, targetId: tenantId, targetName: studioName || tenantId, detail: oldGb ? `${oldGb} → ${newGb}` : `调整为 ${newGb}`, ok, statusCode });
  } else if (action === 'pcSaveBillingConfig') {
    await recordAuditLog({ action, actionLabel: '修改平台资费配置', category: 'billing', tenantId: 'platform', studioName: '平台总控', auth, targetId: 'billing_config', targetName: '平台收款与套餐配置', detail: '更新平台报价/收款码配置', ok, statusCode });
  } else if (action === 'pcReviewUpgradeOrder') {
    await recordAuditLog({ action, actionLabel: p.decision === 'approve' ? '确认到账并转正' : '驳回订购核验单', category: 'billing', tenantId, studioName, auth, targetId: p.orderId || '', targetName: p.orderId || '', detail: `审核动作：${p.decision || ''}${p.remark ? `（${p.remark}）` : ''}`, ok, statusCode });
  } else if (action === 'pcManageLibrary' && ['delete', 'move', 'rename'].includes(String(p.op || ''))) {
    const opLabelMap = { delete: res && res.deletedFolder ? '删除资料库文件夹' : '删除资料库文件', move: '移动资料库文件/文件夹', rename: '重命名资料库文件/文件夹' };
    await recordAuditLog({ action, actionLabel: opLabelMap[p.op] || '资料库变更', category: 'file', tenantId, studioName, auth, targetId: p.id || '', targetName: (res && res.doc && res.doc.title) || p.title || p.id || '', detail: p.op === 'move' ? `目标目录：${p.targetFolderId || '根目录'}` : (p.op === 'rename' ? `新名称：${p.title || ''}` : '删除操作'), ok, statusCode });
  } else if (action === 'pcDeleteProject') {
    await recordAuditLog({ action, actionLabel: '删除学员项目', category: 'file', tenantId, studioName, auth, targetId: p.projectId || '', targetName: p.projectId || '', detail: '删除客户陪跑项目档案', ok, statusCode });
  } else if (action === 'pcManageStudioStaff' && ['deleteStaff', 'toggleStaff', 'addStaff'].includes(String(p.op || ''))) {
    const staffLabel = p.op === 'deleteStaff' ? '删除助教账号' : (p.op === 'toggleStaff' ? '切换助教状态' : '新增助教账号');
    await recordAuditLog({ action, actionLabel: staffLabel, category: 'tenant', tenantId, studioName, auth, targetId: p.staffId || p.username || '', targetName: p.name || p.username || p.staffId || '', detail: `操作：${p.op}`, ok, statusCode });
  }
}

async function handlePcUpdateTenantQuota(payload, auth) {
  if (auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台超级管理员可调整工作室存储配额' };
  }
  const tenantId = String((payload && (payload.tenantId || payload.targetTenantId)) || '').trim();
  const quotaGb = Number(payload && payload.quotaGb);
  if (!tenantId) return { ok: false, statusCode: 400, msg: '缺少工作室 ID' };
  if (!Number.isFinite(quotaGb) || quotaGb < 1 || quotaGb > 1024) {
    return { ok: false, statusCode: 400, msg: '存储配额需在 1GB ~ 1024GB 之间' };
  }
  const existing = await getDoc(COL_TENANTS, tenantId);
  if (!existing) return { ok: false, statusCode: 404, msg: '工作室不存在' };
  const oldQuotaBytes = Number(existing.storageQuotaBytes) > 0 ? Number(existing.storageQuotaBytes) : DEFAULT_STORAGE_QUOTA_BYTES;
  const newQuotaBytes = Math.round(quotaGb * 1024 * 1024 * 1024);
  const updated = {
    ...cleanDocId(existing),
    storageQuotaBytes: newQuotaBytes,
    updateTime: formatNow()
  };
  await setDoc(COL_TENANTS, tenantId, updated);
  return {
    ok: true,
    tenant: sanitizeTenantForPlatform(updated),
    oldQuotaBytes,
    newQuotaBytes
  };
}

async function handlePcCreateTenant(payload, auth) {
  if (auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台超级管理员可代开新工作室' };
  }
  const studioName = String(payload.studioName || '').trim();
  const mentorName = String(payload.mentorName || '').trim();
  const ownerPhone = String(payload.ownerPhone || payload.phone || '').trim();
  const password = String(payload.password || '8888').trim();
  const presetKey = String(payload.presetKey || 'yanjie').trim();
  const isTrial = payload.isTrial === true || (payload.isTrial !== false && /体验|试用/.test(String(payload.plan || '')));
  const defaultPlan = isTrial ? '体验试用版' : '标准独立品牌版';
  const plan = String(payload.plan || defaultPlan).trim();
  const rawDays = Number(payload.days);
  const days = Math.max(1, Math.min(3650, Math.round(rawDays || (isTrial ? 14 : 365))));

  if (!studioName || !mentorName || !/^1\d{10}$/.test(ownerPhone) || password.length < 4) {
    return { ok: false, statusCode: 400, msg: '请填写工作室名、导师姓名、11位手机号及至少4位密码' };
  }

  const tenants = await ensureSeedTenantsIfEmpty();
  const conflict = tenants.find(t => t.ownerPhone === ownerPhone);
  if (conflict) {
    if (isTenantArchived(conflict)) {
      return { ok: false, statusCode: 409, msg: `该手机号对应工作室【${conflict.studioName}】在回收站（已停用归档）中，请先恢复或彻底清理后再开通` };
    }
    return { ok: false, statusCode: 409, msg: '该手机号已注册过工作室' };
  }

  const now = new Date();
  const tenantId = 't_' + Date.now().toString(36);
  const newTenant = {
    tenantId,
    studioName,
    mentorName,
    ownerPhone,
    password: hashPassword(password),
    presetKey,
    plan,
    isTrial,
    trialDays: isTrial ? days : 0,
    status: 'active',
    createTime: formatDate(now),
    expireTime: formatDate(addDays(now, days))
  };
  newTenant.brandConfig = buildDefaultBrandForTenant(newTenant);
  await setDoc(COL_TENANTS, tenantId, newTenant);

  return {
    ok: true,
    tenant: {
      ...sanitizeTenantForPlatform(newTenant),
      statusInfo: getTenantStatusInfo(newTenant),
      projectCount: 0,
      paidTotal: 0
    }
  };
}

async function handlePcRenewTenant(payload, auth) {
  if (auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台超级管理员可执行续费操作' };
  }
  const tenantId = String(payload.tenantId || '').trim();
  const tenant = await getDoc(COL_TENANTS, tenantId);
  if (!tenant) return { ok: false, statusCode: 404, msg: '工作室不存在' };

  const today = new Date();
  const todayStr = formatDate(today);
  const oldExpireTime = String(tenant.expireTime || todayStr);
  const mode = String(payload.mode || (payload.expireDate ? 'exact' : 'extend')).trim();
  let newExpireTime = oldExpireTime;
  let daysUsed = null;

  if (mode === 'exact') {
    const rawDate = String(payload.expireDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      return { ok: false, statusCode: 400, msg: '请选择有效的到期日期（YYYY-MM-DD）' };
    }
    const parsed = new Date(rawDate.replace(/-/g, '/'));
    if (Number.isNaN(parsed.getTime())) {
      return { ok: false, statusCode: 400, msg: '到期日期格式无效' };
    }
    newExpireTime = rawDate;
  } else {
    const days = Math.round(Number(payload.days) || 0);
    if (!Number.isFinite(days) || days < 1 || days > 3650) {
      return { ok: false, statusCode: 400, msg: '续费天数需在 1 至 3650 天之间' };
    }
    daysUsed = days;
    const curExp = new Date(oldExpireTime.replace(/-/g, '/'));
    const base = (!Number.isNaN(curExp.getTime()) && curExp > today) ? curExp : today;
    newExpireTime = formatDate(addDays(base, days));
  }

  const wasTrial = tenant.isTrial === true || /体验|试用/.test(String(tenant.plan || ''));
  tenant.expireTime = newExpireTime;
  if (payload.isTrial === true) {
    tenant.isTrial = true;
    tenant.plan = String(payload.plan || '体验试用版').trim() || '体验试用版';
  } else if (payload.isTrial === false) {
    tenant.isTrial = false;
    const nextPlan = String(payload.plan || '').trim();
    tenant.plan = (nextPlan && !/体验|试用/.test(nextPlan)) ? nextPlan : '标准独立品牌版';
  } else {
    if (payload.plan) tenant.plan = String(payload.plan).trim();
    const stillTrialPlan = /体验|试用/.test(String(tenant.plan || ''));
    if (wasTrial && !stillTrialPlan && (mode === 'extend' || payload.convertFromTrial)) {
      tenant.isTrial = false;
    }
  }
  if (tenant.status !== 'frozen' || mode !== 'exact') {
    tenant.status = 'active';
  }

  const amountRaw = payload.amount;
  const amountNum = (amountRaw === '' || amountRaw === null || amountRaw === undefined)
    ? null
    : Number(amountRaw);
  const safeAmount = (amountNum !== null && Number.isFinite(amountNum) && amountNum >= 0)
    ? Math.round(amountNum * 100) / 100
    : null;
  const payChannel = String(payload.payChannel || '').trim().slice(0, 40);
  const remark = String(payload.remark || '').trim().slice(0, 200);
  const pad2 = n => String(n).padStart(2, '0');
  const nowStamp = `${todayStr} ${pad2(today.getHours())}:${pad2(today.getMinutes())}`;
  const actionType = tenant.isTrial
    ? (mode === 'exact' ? '体验调期' : '延长体验')
    : (wasTrial ? '体验转正' : (mode === 'exact' ? '正式调期' : '正式续费'));

  const logEntry = {
    id: `ren_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: nowStamp,
    operator: auth.name || auth.phone || '平台超管',
    actionType,
    isTrial: tenant.isTrial === true,
    mode: mode === 'exact' ? 'exact' : 'extend',
    days: daysUsed,
    oldExpireTime,
    newExpireTime,
    plan: tenant.plan || '',
    amount: safeAmount,
    payChannel,
    remark
  };
  const prevLogs = Array.isArray(tenant.renewLogs) ? tenant.renewLogs : [];
  tenant.renewLogs = [logEntry, ...prevLogs].slice(0, 50);

  await setDoc(COL_TENANTS, tenantId, tenant);
  return { ok: true, tenant: sanitizeTenantForPlatform(tenant), renewLog: logEntry };
}

async function handlePcToggleFreezeTenant(payload, auth) {
  if (auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台超级管理员可执行冻结/解冻操作' };
  }
  const tenantId = String(payload.tenantId || '').trim();
  const tenant = await getDoc(COL_TENANTS, tenantId);
  if (!tenant) return { ok: false, statusCode: 404, msg: '工作室不存在' };
  if (isTenantArchived(tenant)) {
    return { ok: false, statusCode: 400, msg: '该工作室已在回收站（已停用归档），请先恢复后再操作' };
  }
  tenant.status = tenant.status === 'frozen' ? 'active' : 'frozen';
  await setDoc(COL_TENANTS, tenantId, tenant);
  return { ok: true, tenant: sanitizeTenantForPlatform(tenant) };
}

async function handlePcArchiveTenant(payload, auth) {
  if (auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台超级管理员可停用归档工作室' };
  }
  const tenantId = String(payload.tenantId || '').trim();
  const reason = String(payload.reason || '').trim().slice(0, 120);
  const tenant = await getDoc(COL_TENANTS, tenantId);
  if (!tenant) return { ok: false, statusCode: 404, msg: '工作室不存在' };
  if (isTenantArchived(tenant)) {
    return { ok: false, statusCode: 400, msg: '该工作室已在回收站中' };
  }
  tenant.previousStatus = tenant.status === 'frozen' ? 'frozen' : 'active';
  tenant.status = 'archived';
  tenant.archivedAt = formatNow();
  tenant.archivedBy = auth.name || auth.username || '平台超管';
  tenant.archiveReason = reason || '合作终止 / 停用归档';
  await setDoc(COL_TENANTS, tenantId, tenant);
  return { ok: true, tenant: sanitizeTenantForPlatform(tenant) };
}

async function handlePcRestoreTenant(payload, auth) {
  if (auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台超级管理员可恢复已归档工作室' };
  }
  const tenantId = String(payload.tenantId || '').trim();
  const tenant = await getDoc(COL_TENANTS, tenantId);
  if (!tenant) return { ok: false, statusCode: 404, msg: '工作室不存在' };
  if (!isTenantArchived(tenant)) {
    return { ok: false, statusCode: 400, msg: '该工作室未在回收站中' };
  }
  tenant.status = tenant.previousStatus === 'frozen' ? 'frozen' : 'active';
  delete tenant.previousStatus;
  delete tenant.archivedAt;
  delete tenant.archivedBy;
  delete tenant.archiveReason;
  delete tenant.deletedAt;
  tenant.restoredAt = formatNow();
  await setDoc(COL_TENANTS, tenantId, tenant);
  return { ok: true, tenant: sanitizeTenantForPlatform(tenant) };
}

async function handlePcPurgeTenant(payload, auth) {
  if (auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台超级管理员可彻底清理工作室' };
  }
  const tenantId = String(payload.tenantId || '').trim();
  const confirmName = String(payload.confirmStudioName || '').trim();
  const tenant = await getDoc(COL_TENANTS, tenantId);
  if (!tenant) return { ok: false, statusCode: 404, msg: '工作室不存在' };
  if (!isTenantArchived(tenant)) {
    return { ok: false, statusCode: 400, msg: '仅允许清理已移入回收站（已停用归档）的工作室' };
  }
  if (!confirmName || confirmName !== String(tenant.studioName || '').trim()) {
    return { ok: false, statusCode: 400, msg: '工作室名称校验不一致，已取消清理' };
  }
  const [projects, orders] = await Promise.all([
    listWhereDocs(COL_PROJECTS, { tenantId }).catch(() => []),
    listWhereDocs(COL_ORDERS, { tenantId }).catch(() => [])
  ]);
  const paidTotal = projects.reduce((sum, p) => sum + (Number(p.paidAmount) || 0), 0);
  const orderPaidTotal = orders.reduce((sum, o) => sum + (Number(o.paidAmount) || 0), 0);
  if (projects.length > 0 || paidTotal > 0 || orders.length > 0 || orderPaidTotal > 0) {
    return {
      ok: false,
      statusCode: 400,
      msg: `该工作室名下存在 ${projects.length} 位学员 / ${orders.length} 笔订单 / ¥${Math.max(paidTotal, orderPaidTotal)} 业务数据，受财务与交付留档保护禁止物理删除，请保留在回收站中`
    };
  }
  await Promise.all([
    deleteDocsByTenant(COL_STAFF, tenantId),
    deleteDocsByTenant(COL_PROJECTS, tenantId),
    deleteDocsByTenant(COL_ORDERS, tenantId),
    deleteDocsByTenant(COL_VISITS, tenantId),
    deleteDocsByTenant(COL_PRODUCTS, tenantId),
    deleteDocsByTenant(COL_CIRCLES, tenantId),
    deleteDocsByTenant(COL_LEAD_MAGNETS, tenantId),
    deleteDocsByTenant(COL_DISPATCH_LINKS, tenantId),
    deleteDocsByTenant(COL_CASES, tenantId),
    deleteDocsByTenant(COL_UPGRADE_ORDERS, tenantId),
    deleteDocsByTenant(COL_HOMEWORKS, tenantId),
    deleteDocsByTenant(COL_LEAD_SUBMISSIONS, tenantId),
    deleteDocsByTenant(COL_LIBRARY, tenantId)
  ]);
  await deleteDoc(COL_TENANTS, tenantId);
  return { ok: true, purgedTenantId: tenantId };
}

const DEFAULT_BILLING_PLANS = [
  {
    id: 'plan_std_year',
    name: '标准独立品牌版',
    price: 980,
    originalPrice: 2980,
    days: 365,
    unitLabel: '年',
    badge: '早鸟推荐',
    desc: '独立品牌小程序门户 · 电子宣传单与获客雷达 · 问卷/测评引流 · 10+42 交付驾驶舱 · 免费在线手写电子合同（PDF归档）'
  },
  {
    id: 'plan_std_2year',
    name: '标准 2 年版',
    price: 1568,
    originalPrice: 5960,
    days: 730,
    unitLabel: '2年',
    badge: '8折·省392元',
    desc: '含标准版全部能力 · 在线手写电子合同与 PDF 归档 · 私董圈子 · 2年(730天)稳定护航'
  },
  {
    id: 'plan_std_quarter',
    name: '标准季度版',
    price: 580,
    originalPrice: 980,
    days: 90,
    unitLabel: '季',
    badge: '轻享体验',
    desc: '独立品牌小程序门户 · 电子宣传单图文排版 · 在线电子合同 · 90天完整功能体验'
  },
  {
    id: 'plan_flg_year',
    name: '旗舰代建陪跑版',
    price: 2980,
    originalPrice: 5980,
    days: 365,
    unitLabel: '年',
    badge: '省心代建',
    desc: '含标准版全部能力 · 多助教协同账号 · 私董圈子与大额存储 · 1V1 上线代搭建（官网+宣传单+首套交付与协议模板）'
  }
];

const DEFAULT_PLATFORM_BILLING = {
  wechatQrUrl: '',
  alipayQrUrl: '',
  bankInfo: '',
  advisorWechat: 'guoshi_space',
  advisorPhone: '',
  standardPrice: 2980,
  flagshipPrice: 5980,
  plans: DEFAULT_BILLING_PLANS,
  reviewSilentMode: false,
  showTestTools: false,
  notice: '扫码付款时请务必在转账备注中填写上方订单编号，付款后点击「我已付款，提交核验」，平台核实到账后 5 分钟内为您一键转正。'
};

function inferUnitLabel(days) {
  const d = Number(days) || 365;
  if (d === 30) return '月';
  if (d === 90) return '季';
  if (d === 180) return '半年';
  if (d === 365) return '年';
  if (d > 365 && d % 365 === 0) return `${d / 365}年`;
  return `${d}天`;
}

function sanitizeBillingPlans(rawPlans, fallbackStdPrice, fallbackFlgPrice) {
  if (!Array.isArray(rawPlans) || !rawPlans.length) {
    return DEFAULT_BILLING_PLANS.map((p, idx) => ({
      ...p,
      price: idx === 0 && fallbackStdPrice > 0 ? fallbackStdPrice
        : (idx === 1 && fallbackFlgPrice > 0 ? fallbackFlgPrice : p.price)
    }));
  }
  const cleaned = rawPlans.slice(0, 12).map((p, idx) => {
    const name = String((p && p.name) || '').trim().slice(0, 40);
    const priceNum = Number(p && p.price);
    const origNum = Number(p && p.originalPrice);
    const finalPrice = (Number.isFinite(priceNum) && priceNum > 0) ? Math.round(priceNum * 100) / 100 : 0;
    const finalOrig = (Number.isFinite(origNum) && origNum > finalPrice) ? Math.round(origNum * 100) / 100 : 0;
    const daysNum = Math.round(Number(p && p.days) || 365);
    const days = Math.max(1, Math.min(3650, Number.isFinite(daysNum) ? daysNum : 365));
    const unitLabel = String((p && p.unitLabel) || '').trim().slice(0, 16) || inferUnitLabel(days);
    const badge = String((p && p.badge) || '').trim().slice(0, 16);
    const desc = String((p && p.desc) || '').trim().slice(0, 240);
    return {
      id: String((p && p.id) || `plan_${Date.now()}_${idx}`).trim().slice(0, 40),
      name,
      price: finalPrice,
      originalPrice: finalOrig,
      days,
      unitLabel,
      badge,
      desc
    };
  }).filter(p => p.name && p.price > 0);
  return cleaned.length ? cleaned : DEFAULT_BILLING_PLANS.map(p => ({ ...p }));
}

async function getPlatformBillingConfig() {
  const doc = await getDoc(COL_BILLING_CFG, 'billing');
  if (!doc) {
    return {
      ...DEFAULT_PLATFORM_BILLING,
      plans: DEFAULT_BILLING_PLANS.map(p => ({ ...p }))
    };
  }
  const merged = { ...DEFAULT_PLATFORM_BILLING, ...doc };
  delete merged._id;
  merged.plans = sanitizeBillingPlans(doc.plans, Number(merged.standardPrice), Number(merged.flagshipPrice));
  return merged;
}

async function handlePcGetBillingConfig(auth) {
  if (!auth) return { ok: false, statusCode: 401, msg: '未登录' };
  const config = await getPlatformBillingConfig();
  return { ok: true, config };
}

async function handlePcSaveBillingConfig(payload, auth) {
  if (auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台超级管理员可修改官方收款配置' };
  }
  const cur = await getPlatformBillingConfig();
  const plans = payload.plans !== undefined
    ? sanitizeBillingPlans(payload.plans, cur.standardPrice, cur.flagshipPrice)
    : cur.plans;
  const stdPrice = Number(payload.standardPrice) || (plans[0] && plans[0].price) || cur.standardPrice;
  const flgPrice = Number(payload.flagshipPrice) || (plans[1] && plans[1].price) || cur.flagshipPrice;
  const next = {
    wechatQrUrl: String(payload.wechatQrUrl !== undefined ? payload.wechatQrUrl : cur.wechatQrUrl).trim(),
    alipayQrUrl: String(payload.alipayQrUrl !== undefined ? payload.alipayQrUrl : cur.alipayQrUrl).trim(),
    bankInfo: String(payload.bankInfo !== undefined ? payload.bankInfo : cur.bankInfo).trim().slice(0, 500),
    advisorWechat: String(payload.advisorWechat !== undefined ? payload.advisorWechat : cur.advisorWechat).trim().slice(0, 60) || 'guoshi_space',
    advisorPhone: String(payload.advisorPhone !== undefined ? payload.advisorPhone : cur.advisorPhone).trim().slice(0, 40),
    standardPrice: (Number.isFinite(stdPrice) && stdPrice > 0) ? Math.round(stdPrice * 100) / 100 : cur.standardPrice,
    flagshipPrice: (Number.isFinite(flgPrice) && flgPrice > 0) ? Math.round(flgPrice * 100) / 100 : cur.flagshipPrice,
    plans,
    reviewSilentMode: payload.reviewSilentMode !== undefined ? !!payload.reviewSilentMode : !!cur.reviewSilentMode,
    showTestTools: payload.showTestTools !== undefined ? !!payload.showTestTools : !!cur.showTestTools,
    notice: String(payload.notice !== undefined ? payload.notice : cur.notice).trim().slice(0, 300),
    updatedAt: formatDate(new Date())
  };
  await setDoc(COL_BILLING_CFG, 'billing', next);
  return { ok: true, config: next };
}

async function handlePcSubmitUpgradeOrder(payload, auth) {
  const tenantId = String(payload.tenantId || auth.tenantId || '').trim();
  if (!tenantId || !checkTenantMutationAllowed(auth, tenantId)) {
    return { ok: false, statusCode: 403, msg: '无权为该工作室提交订购单' };
  }
  const tenant = await getDoc(COL_TENANTS, tenantId);
  if (!tenant) return { ok: false, statusCode: 404, msg: '工作室不存在' };

  const cfg = await getPlatformBillingConfig();
  const matchedPlan = (Array.isArray(cfg.plans) ? cfg.plans : []).find(
    p => (payload.planId && p.id === payload.planId) || (payload.plan && p.name === payload.plan)
  );
  const plan = String(payload.plan || (matchedPlan && matchedPlan.name) || '标准独立品牌版').trim().slice(0, 40);
  const rawDays = Number(payload.days);
  const days = (Number.isFinite(rawDays) && rawDays >= 1 && rawDays <= 3650)
    ? Math.round(rawDays)
    : (matchedPlan ? matchedPlan.days : Math.max(1, Math.min(5, Math.round(Number(payload.years) || 1))) * 365);
  const unitLabel = String(payload.unitLabel || (matchedPlan && matchedPlan.unitLabel) || inferUnitLabel(days)).trim().slice(0, 16);
  const years = Math.max(1, Math.round((days / 365) * 10) / 10);
  const rawAmount = Number(payload.amount);
  const fallbackPrice = matchedPlan ? matchedPlan.price : (/旗舰/.test(plan) ? (Number(cfg.flagshipPrice) || 5980) : (Number(cfg.standardPrice) || 2980));
  const amount = (Number.isFinite(rawAmount) && rawAmount > 0) ? Math.round(rawAmount * 100) / 100 : Math.round(fallbackPrice * 100) / 100;
  const payChannel = String(payload.payChannel || '微信扫码').trim().slice(0, 30);
  const payerNote = String(payload.payerNote || '').trim().slice(0, 200);
  const now = new Date();
  const pad2 = n => String(n).padStart(2, '0');
  const orderNo = String(payload.orderNo || '').trim().slice(0, 40)
    || `ORD${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}${String(Date.now()).slice(-5)}`;
  const id = `uo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const createdAt = `${formatDate(now)} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;

  const order = {
    id,
    orderNo,
    tenantId,
    studioName: tenant.studioName || '',
    mentorName: tenant.mentorName || '',
    ownerPhone: tenant.ownerPhone || '',
    planId: (matchedPlan && matchedPlan.id) || String(payload.planId || ''),
    plan,
    unitLabel,
    years,
    days,
    amount,
    payChannel,
    payerNote,
    status: 'pending',
    createdAt,
    createdTs: Date.now(),
    submittedBy: auth.name || auth.phone || tenant.mentorName || '工作室主理人',
    reviewedAt: '',
    reviewedBy: '',
    reviewRemark: '',
    newExpireTime: ''
  };
  await setDoc(COL_UPGRADE_ORDERS, id, order);
  return { ok: true, order };
}

async function handlePcListUpgradeOrders(payload, auth) {
  if (!auth) return { ok: false, statusCode: 401, msg: '未登录' };
  const all = await listAllDocs(COL_UPGRADE_ORDERS);
  const targetTid = auth.role === 'platform'
    ? String((payload && payload.tenantId) || '').trim()
    : String(auth.tenantId || '').trim();
  const filtered = targetTid ? all.filter(o => o.tenantId === targetTid) : all;
  filtered.sort((a, b) => (Number(b.createdTs) || 0) - (Number(a.createdTs) || 0));
  return { ok: true, orders: filtered.slice(0, 100) };
}

async function handlePcReviewUpgradeOrder(payload, auth) {
  if (auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台超级管理员可审核订购单' };
  }
  const orderId = String(payload.orderId || '').trim();
  const decision = String(payload.decision || 'approve').trim();
  const reviewRemark = String(payload.remark || '').trim().slice(0, 200);
  const order = await getDoc(COL_UPGRADE_ORDERS, orderId);
  if (!order) return { ok: false, statusCode: 404, msg: '订购单不存在' };
  if (order.status !== 'pending') {
    return { ok: false, statusCode: 400, msg: '该订购单已处理，无需重复操作' };
  }

  const now = new Date();
  const pad2 = n => String(n).padStart(2, '0');
  const stamp = `${formatDate(now)} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;

  if (decision === 'reject') {
    order.status = 'rejected';
    order.reviewedAt = stamp;
    order.reviewedBy = auth.name || auth.phone || '平台超管';
    order.reviewRemark = reviewRemark || '未核实到账';
    await setDoc(COL_UPGRADE_ORDERS, orderId, order);
    return { ok: true, order };
  }

  const renewRes = await handlePcRenewTenant({
    tenantId: order.tenantId,
    mode: 'extend',
    days: Number(order.days) || 365,
    plan: order.plan || '标准独立品牌版',
    amount: order.amount,
    payChannel: order.payChannel || '微信扫码',
    remark: `订购单 ${order.orderNo} 核验到账转正${reviewRemark ? `（${reviewRemark}）` : ''}`,
    convertFromTrial: true
  }, auth);
  if (!renewRes || !renewRes.ok) return renewRes || { ok: false, statusCode: 500, msg: '自动转正失败' };

  order.status = 'approved';
  order.reviewedAt = stamp;
  order.reviewedBy = auth.name || auth.phone || '平台超管';
  order.reviewRemark = reviewRemark;
  order.newExpireTime = (renewRes.tenant && renewRes.tenant.expireTime) || '';
  await setDoc(COL_UPGRADE_ORDERS, orderId, order);
  return { ok: true, order, tenant: renewRes.tenant };
}

async function handlePcStudioDashboard(payload, auth) {
  if (!checkTenantMutationAllowed(auth, payload.targetTenantId)) {
    return { ok: false, statusCode: 403, msg: '越权拦截：工作室账号无权访问其他导师工作室' };
  }
  const tenantId = resolveTargetTenantId(auth, payload);
  if (!tenantId) {
    return { ok: false, statusCode: 400, msg: '请指定要访问的工作室 tenantId' };
  }

  const [tenant, projects, orders, staffList, passDocs, visits, products, circles, leadMagnets, dispatchLinks, cases, homeworks, leadSubmissions, libraryDocs] = await Promise.all([
    getDoc(COL_TENANTS, tenantId),
    listWhereDocs(COL_PROJECTS, { tenantId }),
    listWhereDocs(COL_ORDERS, { tenantId }).catch(() => []),
    listWhereDocs(COL_STAFF, { tenantId }),
    listAllDocs(COL_CLIENT_PASS),
    listWhereDocs(COL_VISITS, { tenantId }),
    listWhereDocs(COL_PRODUCTS, { tenantId }),
    listWhereDocs(COL_CIRCLES, { tenantId }),
    listWhereDocs(COL_LEAD_MAGNETS, { tenantId }),
    listWhereDocs(COL_DISPATCH_LINKS, { tenantId }),
    listWhereDocs(COL_CASES, { tenantId }),
    listWhereDocs(COL_HOMEWORKS, { tenantId }).catch(() => []),
    listWhereDocs(COL_LEAD_SUBMISSIONS, { tenantId }).catch(() => []),
    listWhereDocs(COL_LIBRARY, { tenantId }).catch(() => [])
  ]);

  if (!tenant) {
    return { ok: false, statusCode: 404, msg: '目标工作室不存在' };
  }

  const clientPasswords = {};
  const ownPhones = new Set(projects.map(p => p.phone));
  passDocs.forEach(d => {
    const phone = d.phone || d._id;
    if (phone && ownPhones.has(phone) && d.password) {
      clientPasswords[phone] = '🔒 已加密保护（支持重置）';
    }
  });

  let totalViews = 0;
  let totalShares = 0;
  let totalLeads = 0;
  visits.forEach(v => {
    totalViews += Number(v.viewCount) || 0;
    totalShares += Number(v.shareCount) || 0;
    if (v.viewerPhone || v.viewerWechat || (Number(v.wechatClickCount) || 0) > 0 || (Number(v.phoneClickCount) || 0) > 0) totalLeads += 1;
  });

  const cleanProjects = projects.map(p => {
    const copy = { ...p };
    delete copy._id;
    return copy;
  });

  const defaultSite = buildDefaultSiteConfig(tenant);
  const rawSiteConfig = tenant.siteConfig ? {
    ...defaultSite,
    ...tenant.siteConfig,
    homeModules: { ...defaultSite.homeModules, ...(tenant.siteConfig.homeModules || {}) },
    tabConfig: { ...defaultSite.tabConfig, ...(tenant.siteConfig.tabConfig || {}) }
  } : defaultSite;
  const siteConfig = await hydrateSiteSkinLogoUrl(rawSiteConfig);

  const hydratedProducts = await hydrateProductImageUrls(stripIdList(products));
  const hydratedLibraryDocs = await hydrateLibraryDocUrls(stripIdList(libraryDocs));
  const storageUsage = summarizeTenantStorage(tenant, hydratedLibraryDocs, hydratedProducts, cleanProjects);
  return {
    ok: true,
    user: auth,
    tenant: sanitizeTenantForPlatform(tenant),
    brandConfig: tenant.brandConfig || buildDefaultBrandForTenant(tenant),
    brochureConfig: tenant.brochureConfig || null,
    siteConfig,
    storageUsage,
    caseTags: Array.isArray(tenant.caseTags) && tenant.caseTags.length ? tenant.caseTags : DEFAULT_CASE_TAGS.slice(),
    projects: cleanProjects,
    staffUsers: staffList.map(sanitizeStaff),
    clientPasswords,
    visitorStats: {
      totalVisitors: visits.length,
      totalViews,
      totalShares,
      totalLeads
    },
    visitors: visits.slice().sort((a, b) => (Number(b.lastVisitTs) || 0) - (Number(a.lastVisitTs) || 0)),
    products: hydratedProducts,
    circles: stripIdList(circles),
    leadMagnets: stripIdList(leadMagnets),
    dispatchLinks: stripIdList(dispatchLinks),
    cases: stripIdList(cases),
    orders: stripIdList(orders).sort((a, b) => String(b.createTime || '').localeCompare(String(a.createTime || ''))),
    homeworks: stripIdList(homeworks).map(h => { const c = { ...h }; delete c.openid; return c; }),
    leadSubmissions: stripIdList(leadSubmissions).map(s => { const c = { ...s }; delete c.openid; return c; }),
    libraryDocs: hydratedLibraryDocs
  };
}

async function hydrateProductImageUrls(products) {
  const list = Array.isArray(products) ? products : [];
  const fileIds = [];
  list.forEach(p => {
    ['coverFileId', 'postPayQrFileId', 'sharePosterFileId'].forEach(k => {
      if (p && typeof p[k] === 'string' && p[k].startsWith('cloud://') && !fileIds.includes(p[k])) {
        fileIds.push(p[k]);
      }
    });
    if (p && Array.isArray(p.stages)) {
      p.stages.forEach(st => {
        if (st && Array.isArray(st.nodes)) {
          st.nodes.forEach(nd => {
            if (nd && Array.isArray(nd.attachments)) {
              nd.attachments.forEach(att => {
                if (att && typeof att.fileId === 'string' && att.fileId.startsWith('cloud://') && !fileIds.includes(att.fileId)) {
                  fileIds.push(att.fileId);
                }
              });
            }
          });
        }
      });
    }
  });
  if (fileIds.length === 0 || typeof cloud.getTempFileURL !== 'function') return list;
  try {
    const urlMap = {};
    for (let i = 0; i < fileIds.length; i += 50) {
      const res = await cloud.getTempFileURL({ fileList: fileIds.slice(i, i + 50) });
      ((res && res.fileList) || []).forEach(it => {
        if (it && it.fileID && it.tempFileURL) urlMap[it.fileID] = it.tempFileURL;
      });
    }
    return list.map(p => {
      const next = { ...p };
      if (p.coverFileId && urlMap[p.coverFileId]) next.coverUrl = urlMap[p.coverFileId];
      if (p.postPayQrFileId && urlMap[p.postPayQrFileId]) next.postPayQrUrl = urlMap[p.postPayQrFileId];
      if (p.sharePosterFileId && urlMap[p.sharePosterFileId]) next.sharePosterUrl = urlMap[p.sharePosterFileId];
      if (Array.isArray(p.stages)) {
        next.stages = p.stages.map(st => {
          if (!st || !Array.isArray(st.nodes)) return st;
          return {
            ...st,
            nodes: st.nodes.map(nd => {
              if (!nd || !Array.isArray(nd.attachments)) return nd;
              return {
                ...nd,
                attachments: nd.attachments.map(att => (
                  att && att.fileId && urlMap[att.fileId]
                    ? { ...att, fileUrl: urlMap[att.fileId] }
                    : att
                ))
              };
            })
          };
        });
      }
      return next;
    });
  } catch (e) {
    return list;
  }
}

async function handlePcCreateProject(payload, auth) {
  if (!checkTenantMutationAllowed(auth, payload.targetTenantId)) {
    return { ok: false, statusCode: 403, msg: '越权拦截：禁止跨工作室建档' };
  }
  const tenantId = resolveTargetTenantId(auth, payload);
  if (!tenantId) return { ok: false, statusCode: 400, msg: '缺少工作室 tenantId' };
  const tenant = await getDoc(COL_TENANTS, tenantId);
  if (!tenant) return { ok: false, statusCode: 404, msg: '工作室不存在' };

  const name = String(payload.name || '').trim();
  const phone = String(payload.phone || '').trim();
  const industry = String(payload.industry || '').trim();
  if (!name || !phone || !industry) {
    return { ok: false, statusCode: 400, msg: '请填写客户姓名、手机号与所属行业' };
  }

  const nowStr = formatNow();
  const totalPrice = Number(payload.totalPrice) || 128000;
  const stepNum = Number(payload.currentStep) || 2;
  const stepObj = DELIVERY_STEPS.find(s => s.step === stepNum) || DELIVERY_STEPS[1];
  const mentorName = (tenant.brandConfig && tenant.brandConfig.mentorName) || tenant.mentorName || auth.name;
  const projId = 'YY' + Date.now().toString().slice(-8);

  const newProj = {
    id: projId,
    tenantId,
    name,
    phone,
    industry,
    problem: String(payload.problem || '期待突破低客单瓶颈，搭建个人品牌与爆品发售闭环').trim(),
    type: String(payload.productName || payload.type || 'IP实战陪跑营 · 年度顾问全案').trim(),
    productId: String(payload.productId || '').trim(),
    productName: String(payload.productName || payload.type || '高客单商业操盘全案').trim(),
    ownerName: String(payload.ownerName || mentorName).trim(),
    starLevel: Math.min(5, Math.max(1, Number(payload.starLevel) || 5)),
    serviceStatus: stepObj.step === 5 ? 'completed' : 'active',
    planId: 's2',
    totalPrice,
    paidAmount: payload.paidAmount !== undefined ? Math.max(0, Number(payload.paidAmount) || 0) : totalPrice,
    payMode: String(payload.payMode || '').trim() || `已付全款 ¥${(payload.paidAmount !== undefined ? Math.max(0, Number(payload.paidAmount) || 0) : totalPrice).toLocaleString()}`, 
    status: stepObj.step === 5 ? '已交付结案' : '服务进行中',
    currentStep: stepObj.step,
    stepName: `${stepObj.code} ${stepObj.title}`,
    consultant: `${mentorName} · ${tenant.studioName}`,
    createTime: nowStr,
    updateTime: nowStr,
    metrics: payload.metrics || {
      ticketBefore: String(payload.ticketBefore || '待首次梳理'),
      ticketAfter: '陪跑推进中',
      marginBefore: '待调研',
      marginAfter: '陪跑推进中',
      revenueBefore: String(payload.revenueBefore || '待首次梳理'),
      revenueAfter: '陪跑推进中',
      conversionBefore: '待调研',
      conversionAfter: '陪跑推进中',
      highlightSummary: `${tenant.studioName}已在 PC 交付台为【${name}】完成建档并启动 12 板块陪跑流程。`
    },
    campPipeline: Array.isArray(payload.campPipeline) ? payload.campPipeline : [],
    cockpitProgress: (payload.cockpitProgress && typeof payload.cockpitProgress === 'object') ? payload.cockpitProgress : {},
    sessions: [
      {
        sessionId: 'SES-' + Date.now().toString().slice(-5),
        sessionNo: 1,
        title: 'IP实战陪跑营入营审定与商业梳理排期',
        date: nowStr,
        mode: '线上预沟通 + 1V1 闭门问诊',
        participants: `${mentorName}、${name}`,
        diagnosis: `学员核心诉求：${String(payload.problem || '梳理高价值定位并打造爆品体系').trim()}`,
        solution: '首先完成【入学准备】及《个人品牌商业梳理》表，随后安排 1V1 定位梳理会议。',
        consultantNote: '已在 PC 端交付台同步建档，请引导学员在小程序查看进度。',
        clientRating: 0,
        clientFeedback: '',
        clientFeedbackTime: '',
        consultantReply: '',
        consultantReplyTime: '',
        actionItems: [
          { id: 'ACT-' + Date.now().toString().slice(-4) + '1', text: '完善学籍档案并完成学员群自我介绍', done: false, feedback: '' },
          { id: 'ACT-' + Date.now().toString().slice(-4) + '2', text: '填写上传《个人品牌商业梳理（学员版）》表格', done: false, feedback: '' }
        ]
      }
    ],
    deliverables: [
      {
        delivId: 'DEL-' + Date.now().toString().slice(-5),
        stage: '01 资质初筛',
        title: `《${industry} · ${tenant.studioName}入营与 12 板块陪跑说明书》`,
        fileType: 'PDF / 立项清单',
        deliverTime: nowStr,
        status: '待客户验收',
        summary: '包含入营准备指南、商业梳理采集模板与双线陪跑节奏计划。'
      }
    ],
    clientReview: ''
  };

  await setDoc(COL_PROJECTS, projId, newProj);

  const customPass = String(payload.clientPassword || '').trim();
  const existingPass = await getDoc(COL_CLIENT_PASS, phone);
  let assignedPassword = '';
  if (customPass.length >= 4) {
    assignedPassword = customPass;
    await setDoc(COL_CLIENT_PASS, phone, { phone, password: hashPassword(customPass) });
  } else if (!existingPass || !existingPass.password) {
    assignedPassword = defaultPasswordFromPhone(phone);
    await setDoc(COL_CLIENT_PASS, phone, { phone, password: hashPassword(assignedPassword) });
  } else {
    assignedPassword = existingPass.password.startsWith('scrypt$') ? '已设加密密码（如需更换请点击重置密码）' : existingPass.password;
  }

  return { ok: true, project: newProj, assignedPassword };
}

async function getAuthorizedProject(projectId, auth, payload) {
  if (!checkTenantMutationAllowed(auth, payload && payload.targetTenantId)) {
    return { ok: false, statusCode: 403, msg: '越权拦截：禁止操作其他工作室档案' };
  }
  const proj = await getDoc(COL_PROJECTS, projectId);
  if (!proj) {
    return { ok: false, statusCode: 404, msg: '未找到指定学员项目' };
  }
  if (auth.role !== 'platform' && proj.tenantId !== auth.tenantId) {
    return { ok: false, statusCode: 403, msg: '越权拦截：该项目不属于您当前工作室' };
  }
  return { ok: true, proj };
}

async function handlePcUpdateProject(payload, auth) {
  const projectId = String(payload.projectId || '').trim();
  const check = await getAuthorizedProject(projectId, auth, payload);
  if (!check.ok) return check;

  const patch = (payload.patch && typeof payload.patch === 'object') ? payload.patch : payload;
  const current = { ...check.proj };
  delete current._id;

  const allowedFields = [
    'name', 'phone', 'industry', 'problem', 'type', 'status',
    'currentStep', 'stepName', 'totalPrice', 'paidAmount', 'payMode',
    'metrics', 'campPipeline', 'cockpitProgress', 'clientReview',
    'deliverables', 'sessions',
    'productId', 'productName', 'ownerName', 'starLevel', 'serviceStatus'
  ];
  allowedFields.forEach(k => {
    if (patch[k] !== undefined) current[k] = patch[k];
  });

  if (patch.currentStep !== undefined) {
    const stepObj = DELIVERY_STEPS.find(s => s.step === Number(patch.currentStep));
    if (stepObj) {
      current.currentStep = stepObj.step;
      current.stepName = `${stepObj.code} ${stepObj.title}`;
      if (!patch.status) {
        current.status = stepObj.step === 5 ? '已交付结案' : '服务进行中';
      }
      if (patch.serviceStatus === undefined) {
        current.serviceStatus = stepObj.step === 5 ? 'completed' : 'active';
      }
    }
  }
  current.updateTime = formatNow();
  await setDoc(COL_PROJECTS, projectId, current);
  return { ok: true, project: current };
}

async function handlePcDeleteProject(payload, auth) {
  if (auth.role !== 'platform' && auth.role !== 'tenant_owner') {
    return { ok: false, statusCode: 403, msg: '仅工作室主理人或平台管理员可删除学员档案' };
  }
  const projectId = String((payload && payload.projectId) || '').trim();
  if (!projectId) {
    return { ok: false, statusCode: 400, msg: '缺少学员档案 projectId' };
  }
  const check = await getAuthorizedProject(projectId, auth, payload);
  if (!check.ok) return check;

  const proj = check.proj;
  await db.collection(COL_PROJECTS).doc(projectId).remove();

  if (proj.phone) {
    const samePhoneProjects = await listWhereDocs(COL_PROJECTS, { phone: proj.phone });
    if (samePhoneProjects.length === 0) {
      try {
        await db.collection(COL_CLIENT_PASS).doc(String(proj.phone)).remove();
      } catch (e) {}
    }
  }
  return { ok: true, deletedId: projectId, tenantId: proj.tenantId };
}

async function handlePcAddSession(payload, auth) {
  const projectId = String(payload.projectId || '').trim();
  const check = await getAuthorizedProject(projectId, auth, payload);
  if (!check.ok) return check;

  const sesData = payload.session || payload;
  if (!sesData.title || !sesData.diagnosis || !sesData.solution) {
    return { ok: false, statusCode: 400, msg: '请填写咨询主题、痛点诊断与破局解法' };
  }

  const proj = { ...check.proj };
  delete proj._id;
  if (!Array.isArray(proj.sessions)) proj.sessions = [];
  const nextNo = proj.sessions.length + 1;
  const nowStr = formatNow();
  const rawActions = String(sesData.actionsText || '').split(/[\n；;]/).map(s => s.trim()).filter(Boolean);
  const actionItems = (rawActions.length ? rawActions : ['按本次推演完成首轮团队对齐落地']).map((text, i) => ({
    id: 'ACT-' + Date.now().toString().slice(-5) + i,
    text,
    done: false,
    feedback: ''
  }));

  proj.sessions.unshift({
    sessionId: 'SES-' + Date.now().toString().slice(-6),
    sessionNo: nextNo,
    title: String(sesData.title).trim(),
    date: String(sesData.date || '').trim() || nowStr,
    mode: String(sesData.mode || '腾讯会议 1V1 深度梳理').trim(),
    participants: String(sesData.participants || `${auth.name}、${proj.name}`).trim(),
    diagnosis: String(sesData.diagnosis).trim(),
    solution: String(sesData.solution).trim(),
    consultantNote: String(sesData.consultantNote || '请按课后行动清单推进落地。').trim(),
    clientRating: 0,
    clientFeedback: '',
    clientFeedbackTime: '',
    consultantReply: '',
    consultantReplyTime: '',
    actionItems
  });
  proj.updateTime = nowStr;
  await setDoc(COL_PROJECTS, projectId, proj);
  return { ok: true, project: proj };
}

async function handlePcUpdateSession(payload, auth) {
  const projectId = String(payload.projectId || '').trim();
  const sessionId = String(payload.sessionId || '').trim();
  const check = await getAuthorizedProject(projectId, auth, payload);
  if (!check.ok) return check;

  const proj = { ...check.proj };
  delete proj._id;
  const ses = (proj.sessions || []).find(s => s.sessionId === sessionId);
  if (!ses) return { ok: false, statusCode: 404, msg: '未找到指定咨询场次' };

  const sesData = payload.session || payload;
  ['title', 'date', 'mode', 'participants', 'diagnosis', 'solution', 'consultantNote'].forEach(k => {
    if (typeof sesData[k] === 'string' && (k === 'consultantNote' || sesData[k].trim())) {
      ses[k] = sesData[k].trim();
    }
  });
  if (typeof sesData.actionsText === 'string') {
    const rawActions = sesData.actionsText.split(/[\n；;]/).map(s => s.trim()).filter(Boolean);
    if (rawActions.length > 0) {
      const existing = ses.actionItems || [];
      ses.actionItems = rawActions.map((txt, i) => {
        const hit = existing.find(a => a.text === txt);
        return hit || { id: 'ACT-' + Date.now().toString().slice(-5) + i, text: txt, done: false, feedback: '' };
      });
    }
  }
  proj.updateTime = formatNow();
  await setDoc(COL_PROJECTS, projectId, proj);
  return { ok: true, project: proj };
}

async function handlePcReplySession(payload, auth) {
  const projectId = String(payload.projectId || '').trim();
  const sessionId = String(payload.sessionId || '').trim();
  const replyText = String(payload.replyText || '').trim();
  if (!replyText) return { ok: false, statusCode: 400, msg: '请输入回复内容' };
  const check = await getAuthorizedProject(projectId, auth, payload);
  if (!check.ok) return check;

  const proj = { ...check.proj };
  delete proj._id;
  const ses = (proj.sessions || []).find(s => s.sessionId === sessionId);
  if (!ses) return { ok: false, statusCode: 404, msg: '未找到指定咨询场次' };

  const nowStr = formatNow();
  ses.consultantReply = replyText;
  ses.consultantReplyTime = nowStr;
  proj.updateTime = nowStr;
  await setDoc(COL_PROJECTS, projectId, proj);
  return { ok: true, project: proj };
}

async function handlePcAddDeliverable(payload, auth) {
  const projectId = String(payload.projectId || '').trim();
  const check = await getAuthorizedProject(projectId, auth, payload);
  if (!check.ok) return check;

  const deliv = payload.deliverable || payload;
  if (!deliv.title) return { ok: false, statusCode: 400, msg: '请填写交付文档标题' };

  const proj = { ...check.proj };
  delete proj._id;
  if (!Array.isArray(proj.deliverables)) proj.deliverables = [];
  const rawTitle = String(deliv.title).trim();
  const nowStr = formatNow();
  proj.deliverables.unshift({
    delivId: 'DEL-' + Date.now().toString().slice(-6),
    stage: String(deliv.stage || proj.stepName || '03 全案输出').trim(),
    title: rawTitle.startsWith('《') ? rawTitle : `《${rawTitle}》`,
    fileType: String(deliv.fileType || 'PDF / 全案交付文档').trim(),
    fileName: String(deliv.fileName || '').trim(),
    fileId: String(deliv.fileId || '').trim(),
    fileSize: Number(deliv.fileSize) || 0,
    fileUrl: String(deliv.fileUrl || '').trim(),
    deliverTime: nowStr,
    status: String(deliv.status || '待客户验收').trim(),
    summary: String(deliv.summary || '定制化高客单商业操盘交付成果').trim()
  });
  proj.updateTime = nowStr;
  await setDoc(COL_PROJECTS, projectId, proj);
  return { ok: true, project: proj };
}

async function handlePcUpdateDeliverable(payload, auth) {
  const projectId = String(payload.projectId || '').trim();
  const delivId = String(payload.delivId || '').trim();
  const check = await getAuthorizedProject(projectId, auth, payload);
  if (!check.ok) return check;

  const proj = { ...check.proj };
  delete proj._id;
  const target = (proj.deliverables || []).find(d => d.delivId === delivId);
  if (!target) return { ok: false, statusCode: 404, msg: '交付文档不存在' };

  const patch = payload.patch || payload;
  ['stage', 'title', 'fileType', 'fileName', 'fileId', 'fileSize', 'fileUrl', 'status', 'summary'].forEach(k => {
    if (patch[k] !== undefined) target[k] = patch[k];
  });
  proj.updateTime = formatNow();
  await setDoc(COL_PROJECTS, projectId, proj);
  return { ok: true, project: proj };
}

async function handlePcSaveStudioBrand(payload, auth) {
  if (!checkTenantMutationAllowed(auth, payload.targetTenantId)) {
    return { ok: false, statusCode: 403, msg: '越权拦截：禁止修改其他工作室品牌配置' };
  }
  const tenantId = resolveTargetTenantId(auth, payload);
  const tenant = await getDoc(COL_TENANTS, tenantId);
  if (!tenant) return { ok: false, statusCode: 404, msg: '工作室不存在' };

  const curBrand = tenant.brandConfig || buildDefaultBrandForTenant(tenant);
  const nextBrand = {
    ...curBrand,
    ...(payload.brandPatch || {})
  };
  if (nextBrand.navTitle) tenant.studioName = nextBrand.navTitle;
  if (nextBrand.mentorName) tenant.mentorName = nextBrand.mentorName;
  tenant.brandConfig = nextBrand;

  if (payload.brochurePatch) {
    tenant.brochureConfig = {
      ...(tenant.brochureConfig || {}),
      ...payload.brochurePatch
    };
  }

  if (payload.basicInfoPatch && typeof payload.basicInfoPatch === 'object') {
    const bp = payload.basicInfoPatch;
    const prevBasic = (tenant.basicInfo && typeof tenant.basicInfo === 'object') ? tenant.basicInfo : {};
    const nextBasic = {
      ...prevBasic,
      logoUrl: bp.logoUrl !== undefined ? String(bp.logoUrl || '').trim().slice(0, 1200) : String(prevBasic.logoUrl || ''),
      shortName: bp.shortName !== undefined ? String(bp.shortName || '').trim().slice(0, 60) : String(prevBasic.shortName || ''),
      companyName: bp.companyName !== undefined ? String(bp.companyName || '').trim().slice(0, 120) : String(prevBasic.companyName || ''),
      intro: bp.intro !== undefined ? String(bp.intro || '').trim().slice(0, 2000) : String(prevBasic.intro || ''),
      address: bp.address !== undefined ? String(bp.address || '').trim().slice(0, 200) : String(prevBasic.address || ''),
      legalRep: bp.legalRep !== undefined ? String(bp.legalRep || '').trim().slice(0, 60) : String(prevBasic.legalRep || ''),
      contact: bp.contact !== undefined ? String(bp.contact || '').trim().slice(0, 100) : String(prevBasic.contact || ''),
      updatedAt: new Date().toISOString()
    };
    tenant.basicInfo = nextBasic;
    if (nextBasic.shortName) {
      tenant.studioName = nextBasic.shortName;
      tenant.brandConfig = { ...tenant.brandConfig, navTitle: nextBasic.shortName };
      if (tenant.siteConfig && typeof tenant.siteConfig === 'object') {
        tenant.siteConfig = { ...tenant.siteConfig, navTitle: nextBasic.shortName };
      }
    }
  }

  await setDoc(COL_TENANTS, tenantId, tenant);
  return {
    ok: true,
    tenant: sanitizeTenantForPlatform(tenant),
    brandConfig: tenant.brandConfig,
    brochureConfig: tenant.brochureConfig || null,
    basicInfo: tenant.basicInfo || null
  };
}

function makeShortId(prefix) {
  return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
}

function makeShortAlnum(prefix, len = 6) {
  let out = prefix;
  for (let i = 0; i < len; i++) {
    out += INVITE_CODE_CHARS[Math.floor(Math.random() * INVITE_CODE_CHARS.length)];
  }
  return out;
}

function authorizeTenantAction(payload, auth) {
  if (!checkTenantMutationAllowed(auth, payload && payload.targetTenantId)) {
    return { ok: false, statusCode: 403, msg: '越权拦截：禁止操作其他工作室数据' };
  }
  const tenantId = resolveTargetTenantId(auth, payload);
  if (!tenantId) {
    return { ok: false, statusCode: 400, msg: '缺少工作室 tenantId' };
  }
  return { ok: true, tenantId };
}

function canDeleteTenantResource(auth) {
  return auth && (auth.role === 'platform' || auth.role === 'tenant_owner');
}

async function handlePcSaveSiteConfig(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;
  const tenant = await getDoc(COL_TENANTS, tenantId);
  if (!tenant) return { ok: false, statusCode: 404, msg: '工作室不存在' };

  if (payload.brandPatch && typeof payload.brandPatch === 'object') {
    const curBrand = tenant.brandConfig || buildDefaultBrandForTenant(tenant);
    tenant.brandConfig = { ...curBrand, ...payload.brandPatch };
    if (tenant.brandConfig.navTitle) tenant.studioName = tenant.brandConfig.navTitle;
    if (tenant.brandConfig.mentorName) tenant.mentorName = tenant.brandConfig.mentorName;
  }
  if (payload.brochurePatch && typeof payload.brochurePatch === 'object') {
    tenant.brochureConfig = { ...(tenant.brochureConfig || {}), ...payload.brochurePatch };
  }
  const defaultSite = buildDefaultSiteConfig(tenant);
  const incomingSite = (payload.siteConfig && typeof payload.siteConfig === 'object') ? payload.siteConfig : {};
  const prevSite = tenant.siteConfig || defaultSite;
  const mergedSite = {
    ...defaultSite,
    ...prevSite,
    ...incomingSite,
    homeModules: {
      ...defaultSite.homeModules,
      ...(prevSite.homeModules || {}),
      ...(incomingSite.homeModules || {})
    },
    ctaBanner: {
      ...defaultSite.ctaBanner,
      ...(prevSite.ctaBanner || {}),
      ...(incomingSite.ctaBanner || {})
    },
    mineConfig: {
      ...defaultSite.mineConfig,
      ...(prevSite.mineConfig || {}),
      ...(incomingSite.mineConfig || {})
    },
    casesConfig: (() => {
      const prevCases = prevSite.casesConfig || {};
      const incCases = incomingSite.casesConfig || {};
      const mergedCases = { ...defaultSite.casesConfig, ...prevCases, ...incCases };
      mergedCases.tabTitle = String(mergedCases.tabTitle || '案例').trim().slice(0, 2) || '案例';
      mergedCases.featuredClientTitle = String(mergedCases.featuredClientTitle || '优秀学员').trim().slice(0, 6) || '优秀学员';
      mergedCases.successCaseTitle = String(mergedCases.successCaseTitle || '成功案例').trim().slice(0, 6) || '成功案例';
      mergedCases.excellentCaseIds = Array.from(new Set((Array.isArray(mergedCases.excellentCaseIds) ? mergedCases.excellentCaseIds : []).map(id => String(id || '').trim()).filter(Boolean)));
      return mergedCases;
    })(),
    learnConfig: (() => {
      const prevLearn = prevSite.learnConfig || {};
      const incLearn = incomingSite.learnConfig || {};
      const study = { ...defaultSite.learnConfig.study, ...(prevLearn.study || {}), ...(incLearn.study || {}) };
      const circle = { ...defaultSite.learnConfig.circle, ...(prevLearn.circle || {}), ...(incLearn.circle || {}) };
      return {
        tabTitle: String(incLearn.tabTitle !== undefined ? incLearn.tabTitle : (prevLearn.tabTitle || defaultSite.learnConfig.tabTitle)).trim().slice(0, 2) || '学习',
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
    })(),
    tabConfig: {
      ...defaultSite.tabConfig,
      ...(prevSite.tabConfig || {}),
      ...(incomingSite.tabConfig || {})
    },
    skinConfig: sanitizeSkinConfig(incomingSite.skinConfig, prevSite.skinConfig)
  };
  if (Array.isArray(incomingSite.beforeItems)) {
    const cleanedBefore = incomingSite.beforeItems.map(s => String(s || '').trim()).filter(Boolean);
    mergedSite.beforeItems = cleanedBefore.length ? cleanedBefore : defaultSite.beforeItems;
  }
  if (Array.isArray(incomingSite.afterItems)) {
    const cleanedAfter = incomingSite.afterItems.map(it => ({
      icon: ['car', 'plane', 'bell'].includes(it && it.icon) ? it.icon : 'car',
      title: String((it && it.title) || '').trim(),
      desc: String((it && it.desc) || '').trim()
    })).filter(it => it.title || it.desc);
    mergedSite.afterItems = cleanedAfter.length ? cleanedAfter : defaultSite.afterItems;
  }
  tenant.siteConfig = mergedSite;
  const canonicalStudioName = String(
    (incomingSite && incomingSite.navTitle) ||
    (payload.brandPatch && payload.brandPatch.navTitle) ||
    (mergedSite && mergedSite.navTitle) ||
    (tenant.brandConfig && tenant.brandConfig.navTitle) ||
    tenant.studioName || ''
  ).trim();
  if (canonicalStudioName) {
    tenant.studioName = canonicalStudioName;
    if (!tenant.brandConfig) tenant.brandConfig = buildDefaultBrandForTenant(tenant);
    tenant.brandConfig.navTitle = canonicalStudioName;
    tenant.siteConfig.navTitle = canonicalStudioName;
  }
  if (Array.isArray(payload.caseTags)) {
    tenant.caseTags = Array.from(new Set(payload.caseTags.map(s => String(s || '').trim()).filter(Boolean)));
  }

  await setDoc(COL_TENANTS, tenantId, tenant);
  return {
    ok: true,
    tenant: sanitizeTenantForPlatform(tenant),
    siteConfig: tenant.siteConfig,
    brandConfig: tenant.brandConfig || buildDefaultBrandForTenant(tenant),
    brochureConfig: tenant.brochureConfig || null,
    caseTags: Array.isArray(tenant.caseTags) && tenant.caseTags.length ? tenant.caseTags : DEFAULT_CASE_TAGS.slice()
  };
}

async function handlePcManageProduct(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;
  const op = String(payload.op || 'save').trim();

  if (op === 'delete') {
    if (!canDeleteTenantResource(auth)) {
      return { ok: false, statusCode: 403, msg: '仅工作室主理人或平台超管可删除产品' };
    }
    const id = String(payload.id || '').trim();
    const existing = await getDoc(COL_PRODUCTS, id);
    if (!existing) return { ok: false, statusCode: 404, msg: '产品不存在' };
    if (existing.tenantId !== tenantId) return { ok: false, statusCode: 403, msg: '越权拦截：禁止删除其他工作室产品' };
    await ensureCollection(COL_PRODUCTS);
    await db.collection(COL_PRODUCTS).doc(id).remove();
    return { ok: true, deletedId: id };
  }

  if (op === 'toggleStatus' || op === 'toggleLeadMagnet') {
    const id = String(payload.id || '').trim();
    const existing = await getDoc(COL_PRODUCTS, id);
    if (!existing) return { ok: false, statusCode: 404, msg: '产品不存在' };
    if (existing.tenantId !== tenantId) return { ok: false, statusCode: 403, msg: '越权拦截：禁止修改其他工作室产品' };
    if (op === 'toggleStatus') {
      existing.status = existing.status === 'online' ? 'offline' : 'online';
    } else {
      existing.isLeadMagnet = !existing.isLeadMagnet;
    }
    existing.updateTime = formatNow();
    await setDoc(COL_PRODUCTS, id, existing);
    const clean = { ...existing };
    delete clean._id;
    return { ok: true, product: clean };
  }

  if (op === 'saveDesign') {
    const id = String(payload.id || '').trim();
    const existing = await getDoc(COL_PRODUCTS, id);
    if (!existing) return { ok: false, statusCode: 404, msg: '产品不存在' };
    if (existing.tenantId !== tenantId) return { ok: false, statusCode: 403, msg: '越权拦截：禁止设计其他工作室产品' };
    const unlockMode = ['free', 'pass', 'manual'].includes(payload.unlockMode) ? payload.unlockMode : (existing.unlockMode || 'free');
    const rawStages = Array.isArray(payload.stages) ? payload.stages : [];
    const stages = rawStages.map((st, sIdx) => ({
      id: String((st && st.id) || makeShortId('STG')),
      title: String((st && st.title) || `阶段 ${sIdx + 1}`).trim(),
      nodes: (Array.isArray(st && st.nodes) ? st.nodes : []).map((nd, nIdx) => ({
        id: String((nd && nd.id) || makeShortId('NOD')),
        title: String((nd && nd.title) || `目标 ${nIdx + 1}`).trim(),
        type: String((nd && nd.type) || '图文SOP').trim(),
        duration: String((nd && nd.duration) || '30分钟').trim(),
        content: String((nd && nd.content) || ''),
        homeworkPrompt: String((nd && nd.homeworkPrompt) || ''),
        attachmentHint: String((nd && nd.attachmentHint) || '')
      }))
    }));
    existing.unlockMode = unlockMode;
    existing.stages = stages;
    existing.updateTime = formatNow();
    await setDoc(COL_PRODUCTS, id, existing);
    const clean = { ...existing };
    delete clean._id;
    return { ok: true, product: clean };
  }

  // op === 'save'
  const id = String(payload.id || '').trim() || makeShortId('PROD');
  const existing = payload.id ? await getDoc(COL_PRODUCTS, id) : null;
  if (existing && existing.tenantId !== tenantId) {
    return { ok: false, statusCode: 403, msg: '越权拦截：禁止修改其他工作室产品' };
  }
  const name = String(payload.name || '').trim().slice(0, 20);
  if (!name) return { ok: false, statusCode: 400, msg: '请填写产品名称' };
  const normalizePriceTiers = arr => (Array.isArray(arr) ? arr : []).map(it => {
    const chargeType = it && it.chargeType === 'paid' ? 'paid' : 'free';
    const validityType = it && it.validityType === 'custom' ? 'custom' : 'long';
    return {
      id: String((it && it.id) || makeShortId('PRC')),
      chargeType,
      price: chargeType === 'paid' ? Math.max(0, Number(it.price) || 0) : 0,
      validityType,
      validityDays: validityType === 'custom' ? Math.max(1, Math.floor(Number(it.validityDays) || 1)) : 0,
      agreement: String((it && it.agreement) || '').trim()
    };
  });
  const hasFirstPrices = Array.isArray(payload.firstPrices);
  const firstPrices = hasFirstPrices
    ? normalizePriceTiers(payload.firstPrices)
    : (existing && Array.isArray(existing.firstPrices) ? existing.firstPrices : []);
  const hasRenewPrices = Array.isArray(payload.renewPrices);
  const renewPrices = hasRenewPrices
    ? normalizePriceTiers(payload.renewPrices)
    : (existing && Array.isArray(existing.renewPrices) ? existing.renewPrices : []);

  const derivedPrice = firstPrices.length > 0
    ? (firstPrices[0].chargeType === 'paid' ? firstPrices[0].price : 0)
    : Math.max(0, Number(payload.price !== undefined ? payload.price : (existing ? existing.price : 0)) || 0);

  const nowStr = formatNow();
  const doc = {
    ...(existing || {}),
    id,
    tenantId,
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
    ownerName: String(payload.ownerName !== undefined ? payload.ownerName : ((existing && existing.ownerName) || auth.name || '')).trim(),
    trialStageId: String(payload.trialStageId !== undefined ? payload.trialStageId : ((existing && existing.trialStageId) || '')).trim(),
    trialCount: Math.min(1000, Math.max(1, Math.floor(Number(payload.trialCount !== undefined ? payload.trialCount : (existing ? existing.trialCount : 1)) || 1))),
    postPayQrUrl: String(payload.postPayQrUrl !== undefined ? payload.postPayQrUrl : ((existing && existing.postPayQrUrl) || '')).trim(),
    postPayQrFileId: String(payload.postPayQrFileId !== undefined ? payload.postPayQrFileId : ((existing && existing.postPayQrFileId) || '')).trim(),
    postPayGuideText: String(payload.postPayGuideText !== undefined ? payload.postPayGuideText : ((existing && existing.postPayGuideText) || '')).trim().slice(0, 20),
    sharePosterUrl: String(payload.sharePosterUrl !== undefined ? payload.sharePosterUrl : ((existing && existing.sharePosterUrl) || '')).trim(),
    sharePosterFileId: String(payload.sharePosterFileId !== undefined ? payload.sharePosterFileId : ((existing && existing.sharePosterFileId) || '')).trim(),
    createTime: (existing && existing.createTime) || nowStr,
    updateTime: nowStr
  };
  delete doc._id;
  await setDoc(COL_PRODUCTS, id, doc);
  return { ok: true, product: doc };
}

async function handlePcManageOrder(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;
  const op = String((payload && payload.op) || 'create').trim();
  const nowStr = formatNow();
  const operatorName = String((auth && (auth.name || auth.username)) || '主理人');

  if (op === 'create') {
    const buyerName = String(payload.buyerName || '').trim();
    const buyerPhone = String(payload.buyerPhone || '').trim();
    const productName = String(payload.productName || '').trim();
    if (!buyerName || !buyerPhone || !productName) {
      return { ok: false, statusCode: 400, msg: '请填写客户姓名、手机号与购买产品' };
    }
    const totalAmount = Math.max(0, Number(payload.totalAmount) || 0);
    let paidAmount = payload.paidAmount !== undefined ? Math.max(0, Number(payload.paidAmount) || 0) : totalAmount;
    let status = String(payload.status || '').trim();
    if (status === 'pending') {
      paidAmount = 0;
    } else if (!['paid', 'partial', 'pending'].includes(status)) {
      status = (totalAmount === 0 || paidAmount >= totalAmount) ? 'paid' : (paidAmount > 0 ? 'partial' : 'pending');
    } else if (status === 'paid' && paidAmount < totalAmount) {
      paidAmount = totalAmount;
    }
    const payChannel = String(payload.payChannel || '微信转账').trim();
    const buyerIndustry = String(payload.buyerIndustry || '待补充').trim();
    const ownerName = String(payload.ownerName || operatorName).trim();
    const remark = String(payload.remark || '').trim();
    const orderId = makeShortId('ORD');
    const orderNo = 'ZYO' + Date.now().toString().slice(-10) + Math.floor(Math.random() * 90 + 10);
    let projectId = String(payload.projectId || '').trim();
    let createdProject = null;
    let assignedPassword = '';

    if (payload.autoCreateProject && !projectId) {
      const projRes = await handlePcCreateProject({
        targetTenantId: tenantId,
        name: buyerName,
        phone: buyerPhone,
        industry: buyerIndustry,
        productId: String(payload.productId || '').trim(),
        productName,
        totalPrice: totalAmount,
        paidAmount,
        payMode: status === 'paid' ? `已付全款 ¥${paidAmount.toLocaleString()}` : (paidAmount > 0 ? `已付定金 ¥${paidAmount.toLocaleString()} / 总额 ¥${totalAmount.toLocaleString()}` : `待核验到账 ¥${totalAmount.toLocaleString()}`),
        ownerName,
        clientPassword: String(payload.clientPassword || '').trim(),
        problem: remark || `购买产品：${productName}`
      }, auth);
      if (projRes && projRes.ok && projRes.project) {
        createdProject = projRes.project;
        projectId = projRes.project.id;
        assignedPassword = projRes.assignedPassword || '';
      }
    }

    const orderDoc = {
      id: orderId,
      orderNo,
      tenantId,
      projectId,
      buyerName,
      buyerPhone,
      buyerIndustry,
      productId: String(payload.productId || '').trim(),
      productName,
      totalAmount,
      paidAmount,
      refundAmount: 0,
      status,
      payChannel,
      source: String(payload.source || 'offline').trim(),
      ownerName,
      remark,
      payLogs: paidAmount > 0 ? [{ amount: paidAmount, channel: payChannel, time: nowStr, operator: operatorName, note: status === 'paid' ? '线下录单全款收齐' : '线下录单首笔定金' }] : [],
      createTime: nowStr,
      updateTime: nowStr
    };
    await setDoc(COL_ORDERS, orderId, orderDoc);
    return { ok: true, order: orderDoc, project: createdProject, assignedPassword };
  }

  const id = String((payload && payload.id) || '').trim();
  if (!id) return { ok: false, statusCode: 400, msg: '缺少订单 ID' };
  const existing = await getDoc(COL_ORDERS, id);
  if (!existing || existing.tenantId !== tenantId) {
    return { ok: false, statusCode: 404, msg: '订单不存在或无权操作' };
  }
  const order = { ...existing };
  delete order._id;

  if (op === 'delete') {
    if (!canDeleteTenantResource(auth)) {
      return { ok: false, statusCode: 403, msg: '仅工作室主理人或平台超管可删除订单' };
    }
    await deleteDoc(COL_ORDERS, id);
    return { ok: true, deletedId: id };
  }

  if (op === 'confirmPay') {
    if (order.status === 'cancelled' || order.status === 'refunded') {
      return { ok: false, statusCode: 400, msg: '已作废或已退款订单不可继续收款' };
    }
    const totalAmount = Math.max(0, Number(order.totalAmount) || 0);
    const curPaid = Math.max(0, Number(order.paidAmount) || 0);
    const remain = Math.max(0, totalAmount - curPaid);
    const addAmount = payload.amount !== undefined ? Math.max(0, Number(payload.amount) || 0) : remain;
    if (addAmount <= 0 && totalAmount > 0) {
      return { ok: false, statusCode: 400, msg: '本次实收金额须大于 0' };
    }
    const payChannel = String(payload.payChannel || order.payChannel || '微信转账').trim();
    const note = String(payload.note || (curPaid > 0 ? '补录尾款' : '确认到账')).trim();
    const nextPaid = curPaid + addAmount;
    order.paidAmount = nextPaid;
    order.payChannel = payChannel;
    order.status = (totalAmount === 0 || nextPaid >= totalAmount) ? 'paid' : 'partial';
    order.payLogs = Array.isArray(order.payLogs) ? order.payLogs.slice() : [];
    order.payLogs.push({ amount: addAmount, channel: payChannel, time: nowStr, operator: operatorName, note });
    order.updateTime = nowStr;

    let createdProject = null;
    let assignedPassword = '';
    if (payload.autoCreateProject && !order.projectId) {
      const projRes = await handlePcCreateProject({
        targetTenantId: tenantId,
        name: order.buyerName,
        phone: order.buyerPhone,
        industry: order.buyerIndustry || '待补充',
        productId: order.productId || '',
        productName: order.productName,
        totalPrice: totalAmount,
        paidAmount: nextPaid,
        payMode: order.status === 'paid' ? `已付全款 ¥${nextPaid.toLocaleString()}` : `已付 ¥${nextPaid.toLocaleString()} / 总额 ¥${totalAmount.toLocaleString()}`,
        ownerName: order.ownerName || operatorName,
        clientPassword: String(payload.clientPassword || '').trim(),
        problem: order.remark || `购买产品：${order.productName}`
      }, auth);
      if (projRes && projRes.ok && projRes.project) {
        createdProject = projRes.project;
        order.projectId = projRes.project.id;
        assignedPassword = projRes.assignedPassword || '';
      }
    } else if (order.projectId) {
      const linkedProj = await getDoc(COL_PROJECTS, order.projectId).catch(() => null);
      if (linkedProj && linkedProj.tenantId === tenantId) {
        const cleanLinked = { ...linkedProj };
        delete cleanLinked._id;
        cleanLinked.paidAmount = nextPaid;
        cleanLinked.payMode = order.status === 'paid' ? `已付全款 ¥${nextPaid.toLocaleString()}` : `已付 ¥${nextPaid.toLocaleString()} / 总额 ¥${totalAmount.toLocaleString()}`;
        cleanLinked.updateTime = nowStr;
        await setDoc(COL_PROJECTS, cleanLinked.id, cleanLinked);
      }
    }
    await setDoc(COL_ORDERS, id, order);
    return { ok: true, order, project: createdProject, assignedPassword };
  }

  if (op === 'refund') {
    if (order.status === 'cancelled') {
      return { ok: false, statusCode: 400, msg: '已作废订单不可退款' };
    }
    const curPaid = Math.max(0, Number(order.paidAmount) || 0);
    const refundAmount = payload.refundAmount !== undefined ? Math.max(0, Number(payload.refundAmount) || 0) : curPaid;
    if (refundAmount <= 0) {
      return { ok: false, statusCode: 400, msg: '请填写大于 0 的退款金额' };
    }
    const refundReason = String(payload.refundReason || '协商退款').trim();
    order.refundAmount = refundAmount;
    order.refundReason = refundReason;
    order.refundTime = nowStr;
    order.status = 'refunded';
    order.payLogs = Array.isArray(order.payLogs) ? order.payLogs.slice() : [];
    order.payLogs.push({ amount: -refundAmount, channel: order.payChannel || '原路退回', time: nowStr, operator: operatorName, note: `退款：${refundReason}` });
    order.updateTime = nowStr;
    await setDoc(COL_ORDERS, id, order);
    return { ok: true, order };
  }

  if (op === 'cancel') {
    if (order.status === 'refunded') {
      return { ok: false, statusCode: 400, msg: '已退款订单无需再作废' };
    }
    const cancelReason = String(payload.cancelReason || '人工取消/作废').trim();
    order.status = 'cancelled';
    order.cancelReason = cancelReason;
    order.cancelTime = nowStr;
    order.updateTime = nowStr;
    await setDoc(COL_ORDERS, id, order);
    return { ok: true, order };
  }

  if (op === 'linkProject') {
    if (payload.createProject) {
      const projRes = await handlePcCreateProject({
        targetTenantId: tenantId,
        name: order.buyerName,
        phone: order.buyerPhone,
        industry: order.buyerIndustry || '待补充',
        productId: order.productId || '',
        productName: order.productName,
        totalPrice: Math.max(0, Number(order.totalAmount) || 0),
        paidAmount: Math.max(0, Number(order.paidAmount) || 0),
        payMode: order.status === 'paid' ? `已付全款 ¥${(Number(order.paidAmount) || 0).toLocaleString()}` : `已付 ¥${(Number(order.paidAmount) || 0).toLocaleString()}`,
        ownerName: order.ownerName || operatorName,
        clientPassword: String(payload.clientPassword || '').trim(),
        problem: order.remark || `购买产品：${order.productName}`
      }, auth);
      if (!projRes || !projRes.ok || !projRes.project) {
        return { ok: false, statusCode: 400, msg: (projRes && projRes.msg) || '开通学员档案失败' };
      }
      order.projectId = projRes.project.id;
      order.updateTime = nowStr;
      await setDoc(COL_ORDERS, id, order);
      return { ok: true, order, project: projRes.project, assignedPassword: projRes.assignedPassword || '' };
    }
    const targetProjId = String(payload.projectId || '').trim();
    if (targetProjId) {
      const proj = await getDoc(COL_PROJECTS, targetProjId);
      if (!proj || proj.tenantId !== tenantId) {
        return { ok: false, statusCode: 404, msg: '目标学员档案不存在' };
      }
    }
    order.projectId = targetProjId;
    order.updateTime = nowStr;
    await setDoc(COL_ORDERS, id, order);
    return { ok: true, order };
  }

  if (op === 'updateNote') {
    if (payload.remark !== undefined) order.remark = String(payload.remark || '').trim();
    if (payload.ownerName !== undefined) order.ownerName = String(payload.ownerName || '').trim();
    if (payload.payChannel !== undefined) order.payChannel = String(payload.payChannel || '').trim();
    if (payload.buyerIndustry !== undefined) order.buyerIndustry = String(payload.buyerIndustry || '').trim();
    order.updateTime = nowStr;
    await setDoc(COL_ORDERS, id, order);
    return { ok: true, order };
  }

  return { ok: false, statusCode: 400, msg: `不支持的订单操作: ${op}` };
}

async function handlePcUploadImage(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;
  const dataUrl = String((payload && payload.base64) || '').trim();
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|gif|bmp|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    return { ok: false, statusCode: 400, msg: '图片格式必须为 png / bmp / jpeg / jpg / gif' };
  }
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length > 2 * 1024 * 1024) {
    return { ok: false, statusCode: 400, msg: '单张图片压缩后不能超过 2MB' };
  }
  const folder = String((payload && payload.folder) || 'product_assets').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeName = String((payload && payload.fileName) || `img.${ext}`).replace(/[^\w.-]/g, '_');
  if (typeof cloud.uploadFile !== 'function') {
    return { ok: true, fileId: '', url: dataUrl, fallback: true };
  }
  try {
    const cloudPath = `studio_assets/${tenantId}/${folder}/${Date.now()}_${safeName}`;
    const upRes = await cloud.uploadFile({ cloudPath, fileContent: buf });
    const fileId = (upRes && upRes.fileID) || '';
    let url = dataUrl;
    if (fileId && typeof cloud.getTempFileURL === 'function') {
      try {
        const tmp = await cloud.getTempFileURL({ fileList: [fileId] });
        const item = tmp && Array.isArray(tmp.fileList) ? tmp.fileList[0] : null;
        if (item && item.tempFileURL) url = item.tempFileURL;
      } catch (e) {}
    }
    return { ok: true, fileId, url };
  } catch (err) {
    return { ok: true, fileId: '', url: dataUrl, fallback: true };
  }
}

async function handlePcManageCircle(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;
  const op = String(payload.op || 'save').trim();

  if (op === 'delete') {
    if (!canDeleteTenantResource(auth)) {
      return { ok: false, statusCode: 403, msg: '仅工作室主理人或平台超管可删除圈子' };
    }
    const id = String(payload.id || '').trim();
    const existing = await getDoc(COL_CIRCLES, id);
    if (!existing) return { ok: false, statusCode: 404, msg: '圈子不存在' };
    if (existing.tenantId !== tenantId) return { ok: false, statusCode: 403, msg: '越权拦截：禁止删除其他工作室圈子' };
    await ensureCollection(COL_CIRCLES);
    await db.collection(COL_CIRCLES).doc(id).remove();
    return { ok: true, deletedId: id };
  }

  if (op === 'toggleStatus' || op === 'addPost' || op === 'deletePost') {
    const id = String(payload.id || '').trim();
    const existing = await getDoc(COL_CIRCLES, id);
    if (!existing) return { ok: false, statusCode: 404, msg: '圈子不存在' };
    if (existing.tenantId !== tenantId) return { ok: false, statusCode: 403, msg: '越权拦截：禁止操作其他工作室圈子' };
    if (op === 'toggleStatus') {
      existing.status = existing.status === 'active' ? 'stopped' : 'active';
    } else if (op === 'addPost') {
      const content = String(payload.content || '').trim();
      if (!content) return { ok: false, statusCode: 400, msg: '请填写动态内容' };
      const posts = Array.isArray(existing.posts) ? existing.posts.slice() : [];
      posts.unshift({
        id: makeShortId('PST'),
        author: String(payload.author || auth.name || '主理人').trim(),
        content,
        pinned: !!payload.pinned,
        createTime: formatNow()
      });
      existing.posts = posts;
      existing.postCount = posts.length;
    } else if (op === 'deletePost') {
      const postId = String(payload.postId || '').trim();
      const posts = (Array.isArray(existing.posts) ? existing.posts : []).filter(p => p.id !== postId);
      existing.posts = posts;
      existing.postCount = posts.length;
    }
    existing.updateTime = formatNow();
    await setDoc(COL_CIRCLES, id, existing);
    const clean = { ...existing };
    delete clean._id;
    return { ok: true, circle: clean };
  }

  const id = String(payload.id || '').trim() || makeShortId('CIR');
  const existing = payload.id ? await getDoc(COL_CIRCLES, id) : null;
  if (existing && existing.tenantId !== tenantId) {
    return { ok: false, statusCode: 403, msg: '越权拦截：禁止修改其他工作室圈子' };
  }
  const name = String(payload.name || '').trim();
  if (!name) return { ok: false, statusCode: 400, msg: '请填写圈子名称' };
  const nowStr = formatNow();
  const posts = Array.isArray(payload.posts) ? payload.posts : ((existing && existing.posts) || []);
  const doc = {
    ...(existing || {}),
    id,
    tenantId,
    name,
    status: ['active', 'stopped'].includes(payload.status) ? payload.status : ((existing && existing.status) || 'active'),
    joinMode: ['product', 'invite', 'public'].includes(payload.joinMode) ? payload.joinMode : ((existing && existing.joinMode) || 'product'),
    productId: String(payload.productId !== undefined ? payload.productId : ((existing && existing.productId) || '')).trim(),
    productName: String(payload.productName !== undefined ? payload.productName : ((existing && existing.productName) || '')).trim(),
    ownerName: String(payload.ownerName !== undefined ? payload.ownerName : ((existing && existing.ownerName) || auth.name || '主理人')).trim(),
    isPublic: payload.isPublic !== undefined ? !!payload.isPublic : (existing ? !!existing.isPublic : true),
    memberCount: Math.max(0, Number(payload.memberCount !== undefined ? payload.memberCount : (existing ? existing.memberCount : 1)) || 0),
    posts,
    postCount: posts.length,
    description: String(payload.description !== undefined ? payload.description : ((existing && existing.description) || '')).trim(),
    createTime: (existing && existing.createTime) || nowStr,
    updateTime: nowStr
  };
  delete doc._id;
  await setDoc(COL_CIRCLES, id, doc);
  return { ok: true, circle: doc };
}

async function handlePcManageLeadMagnet(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;
  const op = String(payload.op || 'save').trim();

  if (op === 'delete') {
    if (!canDeleteTenantResource(auth)) {
      return { ok: false, statusCode: 403, msg: '仅工作室主理人或平台超管可删除问卷/测评' };
    }
    const id = String(payload.id || '').trim();
    const existing = await getDoc(COL_LEAD_MAGNETS, id);
    if (!existing) return { ok: false, statusCode: 404, msg: '记录不存在' };
    if (existing.tenantId !== tenantId) return { ok: false, statusCode: 403, msg: '越权拦截：禁止删除其他工作室数据' };
    await ensureCollection(COL_LEAD_MAGNETS);
    await db.collection(COL_LEAD_MAGNETS).doc(id).remove();
    return { ok: true, deletedId: id };
  }

  if (op === 'toggleStatus') {
    const id = String(payload.id || '').trim();
    const existing = await getDoc(COL_LEAD_MAGNETS, id);
    if (!existing) return { ok: false, statusCode: 404, msg: '记录不存在' };
    if (existing.tenantId !== tenantId) return { ok: false, statusCode: 403, msg: '越权拦截：禁止操作其他工作室数据' };
    existing.status = existing.status === 'published' ? 'draft' : 'published';
    existing.updateTime = formatNow();
    await setDoc(COL_LEAD_MAGNETS, id, existing);
    const clean = { ...existing };
    delete clean._id;
    return { ok: true, item: clean };
  }

  const id = String(payload.id || '').trim() || makeShortId('LM');
  const existing = payload.id ? await getDoc(COL_LEAD_MAGNETS, id) : null;
  if (existing && existing.tenantId !== tenantId) {
    return { ok: false, statusCode: 403, msg: '越权拦截：禁止修改其他工作室数据' };
  }
  const title = String(payload.title || '').trim();
  if (!title) return { ok: false, statusCode: 400, msg: '请填写标题' };
  const kind = payload.kind === 'evaluation' || (existing && existing.kind === 'evaluation') ? 'evaluation' : 'survey';
  const nowStr = formatNow();
  const doc = {
    ...(existing || {}),
    id,
    tenantId,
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
    createTime: (existing && existing.createTime) || nowStr,
    updateTime: nowStr
  };
  delete doc._id;
  await setDoc(COL_LEAD_MAGNETS, id, doc);
  return { ok: true, item: doc };
}

async function handlePcManageDispatchLink(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;
  const op = String(payload.op || 'save').trim();

  if (op === 'delete') {
    if (!canDeleteTenantResource(auth)) {
      return { ok: false, statusCode: 403, msg: '仅工作室主理人或平台超管可删除投放链接' };
    }
    const id = String(payload.id || '').trim();
    const existing = await getDoc(COL_DISPATCH_LINKS, id);
    if (!existing) return { ok: false, statusCode: 404, msg: '投放链接不存在' };
    if (existing.tenantId !== tenantId) return { ok: false, statusCode: 403, msg: '越权拦截：禁止删除其他工作室链接' };
    await ensureCollection(COL_DISPATCH_LINKS);
    await db.collection(COL_DISPATCH_LINKS).doc(id).remove();
    return { ok: true, deletedId: id };
  }

  if (op === 'toggleEnabled') {
    const id = String(payload.id || '').trim();
    const existing = await getDoc(COL_DISPATCH_LINKS, id);
    if (!existing) return { ok: false, statusCode: 404, msg: '投放链接不存在' };
    if (existing.tenantId !== tenantId) return { ok: false, statusCode: 403, msg: '越权拦截：禁止操作其他工作室链接' };
    existing.enabled = !existing.enabled;
    existing.updateTime = formatNow();
    await setDoc(COL_DISPATCH_LINKS, id, existing);
    const clean = { ...existing };
    delete clean._id;
    return { ok: true, link: clean };
  }

  const id = String(payload.id || '').trim() || makeShortId('DL');
  const existing = payload.id ? await getDoc(COL_DISPATCH_LINKS, id) : null;
  if (existing && existing.tenantId !== tenantId) {
    return { ok: false, statusCode: 403, msg: '越权拦截：禁止修改其他工作室链接' };
  }
  const name = String(payload.name || '').trim();
  if (!name) return { ok: false, statusCode: 400, msg: '请填写链接名称' };
  const targetType = ['survey', 'evaluation', 'course', 'site'].includes(payload.targetType)
    ? payload.targetType
    : ((existing && existing.targetType) || 'course');
  const nowStr = formatNow();
  const doc = {
    ...(existing || {}),
    id,
    tenantId,
    code: String(payload.code || (existing && existing.code) || makeShortAlnum('LNK', 5)).trim(),
    name,
    targetType,
    targetId: String(payload.targetId !== undefined ? payload.targetId : ((existing && existing.targetId) || '')).trim(),
    targetTitle: String(payload.targetTitle !== undefined ? payload.targetTitle : ((existing && existing.targetTitle) || '')).trim(),
    platform: String(payload.platform !== undefined ? payload.platform : ((existing && existing.platform) || '视频号')).trim(),
    ipName: String(payload.ipName !== undefined ? payload.ipName : ((existing && existing.ipName) || '')).trim(),
    matrixAccount: String(payload.matrixAccount !== undefined ? payload.matrixAccount : ((existing && existing.matrixAccount) || '')).trim(),
    operatorName: String(payload.operatorName !== undefined ? payload.operatorName : ((existing && existing.operatorName) || auth.name || '')).trim(),
    enabled: payload.enabled !== undefined ? !!payload.enabled : (existing ? !!existing.enabled : true),
    clickCount: Math.max(0, Number(payload.clickCount !== undefined ? payload.clickCount : (existing ? existing.clickCount : 0)) || 0),
    leadCount: Math.max(0, Number(payload.leadCount !== undefined ? payload.leadCount : (existing ? existing.leadCount : 0)) || 0),
    createTime: (existing && existing.createTime) || nowStr,
    updateTime: nowStr
  };
  delete doc._id;
  await setDoc(COL_DISPATCH_LINKS, id, doc);
  return { ok: true, link: doc };
}

async function handlePcReviewHomework(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;
  const op = String((payload && payload.op) || 'review').trim();
  const id = String((payload && payload.id) || '').trim();
  if (!id) return { ok: false, statusCode: 400, msg: '缺少作业记录 ID' };

  const existing = await getDoc(COL_HOMEWORKS, id);
  if (!existing) return { ok: false, statusCode: 404, msg: '作业记录不存在' };
  if (existing.tenantId !== tenantId) {
    return { ok: false, statusCode: 403, msg: '越权拦截：禁止操作其他工作室学员作业' };
  }

  if (op === 'delete') {
    if (!canDeleteTenantResource(auth)) {
      return { ok: false, statusCode: 403, msg: '仅工作室主理人或平台超管可删除作业记录' };
    }
    await ensureCollection(COL_HOMEWORKS);
    await db.collection(COL_HOMEWORKS).doc(id).remove();
    return { ok: true, deletedId: id };
  }

  const nextStatus = ['reviewed', 'returned', 'submitted'].includes(payload.status) ? payload.status : 'reviewed';
  const reviewComment = String(payload.reviewComment !== undefined ? payload.reviewComment : (existing.reviewComment || '')).trim().slice(0, 1000);
  const rawRating = Number(payload.reviewRating);
  const reviewRating = Number.isFinite(rawRating) ? Math.max(0, Math.min(5, Math.round(rawRating))) : (Number(existing.reviewRating) || 0);
  const updated = {
    ...existing,
    status: nextStatus,
    reviewComment,
    reviewRating,
    reviewedBy: String(auth.name || auth.username || '导师').trim().slice(0, 40),
    reviewTime: formatNow()
  };
  delete updated._id;
  await setDoc(COL_HOMEWORKS, id, updated);
  const clean = { ...updated };
  delete clean.openid;
  return { ok: true, homework: clean };
}

async function handlePcListLeadSubmissions(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;
  const leadMagnetId = String((payload && payload.leadMagnetId) || '').trim();
  const linkCode = String((payload && payload.linkCode) || '').trim().toUpperCase();
  const list = await listWhereDocs(COL_LEAD_SUBMISSIONS, { tenantId }).catch(() => []);
  const filtered = list.filter(s => {
    if (!s) return false;
    if (leadMagnetId && s.leadMagnetId !== leadMagnetId) return false;
    if (linkCode && String(s.linkCode || '').trim().toUpperCase() !== linkCode) return false;
    return true;
  }).map(s => {
    const copy = { ...s };
    delete copy._id;
    delete copy.openid;
    return copy;
  }).sort((a, b) => String(b.createTime || '').localeCompare(String(a.createTime || '')));
  return { ok: true, submissions: filtered };
}

async function handlePcManageCase(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;
  const op = String(payload.op || 'save').trim();

  if (op === 'saveTags') {
    const tenant = await getDoc(COL_TENANTS, tenantId);
    if (!tenant) return { ok: false, statusCode: 404, msg: '工作室不存在' };
    const cleanTags = Array.from(new Set(
      (Array.isArray(payload.tags) ? payload.tags : []).map(t => String(t || '').trim()).filter(Boolean)
    ));
    tenant.caseTags = cleanTags;
    await setDoc(COL_TENANTS, tenantId, tenant);
    return { ok: true, caseTags: cleanTags };
  }

  if (op === 'delete') {
    if (!canDeleteTenantResource(auth)) {
      return { ok: false, statusCode: 403, msg: '仅工作室主理人或平台超管可删除案例' };
    }
    const id = String(payload.id || '').trim();
    const existing = await getDoc(COL_CASES, id);
    if (!existing) return { ok: false, statusCode: 404, msg: '案例不存在' };
    if (existing.tenantId !== tenantId) return { ok: false, statusCode: 403, msg: '越权拦截：禁止删除其他工作室案例' };
    await ensureCollection(COL_CASES);
    await db.collection(COL_CASES).doc(id).remove();
    return { ok: true, deletedId: id };
  }

  if (op === 'audit' || op === 'toggleFeatured') {
    const id = String(payload.id || '').trim();
    const existing = await getDoc(COL_CASES, id);
    if (!existing) return { ok: false, statusCode: 404, msg: '案例不存在' };
    if (existing.tenantId !== tenantId) return { ok: false, statusCode: 403, msg: '越权拦截：禁止操作其他工作室案例' };
    if (op === 'audit') {
      existing.status = ['approved', 'rejected', 'pending'].includes(payload.status) ? payload.status : 'approved';
      if (payload.featuredOnSite !== undefined) existing.featuredOnSite = !!payload.featuredOnSite;
      else if (existing.status === 'approved') existing.featuredOnSite = true;
    } else {
      existing.featuredOnSite = !existing.featuredOnSite;
    }
    existing.updateTime = formatNow();
    await setDoc(COL_CASES, id, existing);
    const clean = { ...existing };
    delete clean._id;
    return { ok: true, caseItem: clean };
  }

  const id = String(payload.id || '').trim() || makeShortId('CASE');
  const existing = payload.id ? await getDoc(COL_CASES, id) : null;
  if (existing && existing.tenantId !== tenantId) {
    return { ok: false, statusCode: 403, msg: '越权拦截：禁止修改其他工作室案例' };
  }
  const nickname = String(payload.nickname || (existing && existing.nickname) || '').trim();
  const content = String(payload.content || (existing && existing.content) || '').trim();
  if (!nickname || !content) {
    return { ok: false, statusCode: 400, msg: '请填写客户昵称/称呼与案例内容' };
  }
  const nowStr = formatNow();
  const doc = {
    ...(existing || {}),
    id,
    tenantId,
    nickname,
    industry: String(payload.industry !== undefined ? payload.industry : ((existing && existing.industry) || '')).trim(),
    productId: String(payload.productId !== undefined ? payload.productId : ((existing && existing.productId) || '')).trim(),
    productName: String(payload.productName !== undefined ? payload.productName : ((existing && existing.productName) || '')).trim(),
    title: String(payload.title !== undefined ? payload.title : ((existing && existing.title) || `${nickname} · 实战成果`)).trim(),
    content,
    metricHighlight: String(payload.metricHighlight !== undefined ? payload.metricHighlight : ((existing && existing.metricHighlight) || '')).trim(),
    tags: Array.isArray(payload.tags) ? payload.tags.map(t => String(t || '').trim()).filter(Boolean) : ((existing && existing.tags) || []),
    status: ['pending', 'approved', 'rejected'].includes(payload.status) ? payload.status : ((existing && existing.status) || 'approved'),
    featuredOnSite: payload.featuredOnSite !== undefined ? !!payload.featuredOnSite : (existing ? !!existing.featuredOnSite : true),
    shortVideoScript: String(payload.shortVideoScript !== undefined ? payload.shortVideoScript : ((existing && existing.shortVideoScript) || '')),
    createTime: (existing && existing.createTime) || nowStr,
    updateTime: nowStr
  };
  delete doc._id;
  await setDoc(COL_CASES, id, doc);
  return { ok: true, caseItem: doc };
}

async function handlePcManageLibrary(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;
  const op = String((payload && payload.op) || 'save').trim();

  const normalizeFolderId = async (rawFolderId) => {
    const fid = String(rawFolderId || '').trim();
    if (!fid) return { ok: true, folderId: '' };
    const folderDoc = await getDoc(COL_LIBRARY, fid);
    if (!folderDoc || folderDoc.tenantId !== tenantId || folderDoc.nodeType !== 'folder') {
      return { ok: false, statusCode: 400, msg: '目标文件夹不存在或无权访问' };
    }
    return { ok: true, folderId: fid, folderDoc };
  };

  if (op === 'createFolder') {
    const title = String((payload && payload.title) || '').trim().slice(0, 60);
    if (!title) return { ok: false, statusCode: 400, msg: '请填写文件夹名称' };
    const parentCheck = await normalizeFolderId(payload && payload.parentId);
    if (!parentCheck.ok) return parentCheck;
    const parentId = parentCheck.folderId;
    const allDocs = await listWhereDocs(COL_LIBRARY, { tenantId }).catch(() => []);
    const dup = allDocs.some(d => d && d.nodeType === 'folder' && String(d.parentId || '') === parentId && String(d.title || '').trim() === title);
    if (dup) return { ok: false, statusCode: 400, msg: '当前目录下已存在同名文件夹' };
    const id = makeShortId('FLD');
    const nowStr = formatNow();
    const folderDoc = {
      id,
      tenantId,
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
      uploadBy: String(auth.name || auth.username || '导师').trim().slice(0, 40),
      createTime: nowStr,
      updateTime: nowStr
    };
    await setDoc(COL_LIBRARY, id, folderDoc);
    return { ok: true, doc: folderDoc };
  }

  if (op === 'rename') {
    const id = String((payload && payload.id) || '').trim();
    const title = String((payload && payload.title) || '').trim().slice(0, 120);
    if (!id) return { ok: false, statusCode: 400, msg: '缺少目标 ID' };
    if (!title) return { ok: false, statusCode: 400, msg: '名称不能为空' };
    const existing = await getDoc(COL_LIBRARY, id);
    if (!existing) return { ok: false, statusCode: 404, msg: '目标不存在' };
    if (existing.tenantId !== tenantId) return { ok: false, statusCode: 403, msg: '越权拦截：禁止修改其他工作室资料' };
    if (existing.nodeType === 'folder') {
      const allDocs = await listWhereDocs(COL_LIBRARY, { tenantId }).catch(() => []);
      const parentId = String(existing.parentId || '');
      const dup = allDocs.some(d => d && d.id !== id && d.nodeType === 'folder' && String(d.parentId || '') === parentId && String(d.title || '').trim() === title);
      if (dup) return { ok: false, statusCode: 400, msg: '当前目录下已存在同名文件夹' };
      existing.title = title.slice(0, 60);
    } else {
      const oldExt = existing.fileExt || extractFileExt(existing.fileName || existing.fileUrl);
      existing.title = title;
      if (oldExt) {
        const hasSameExt = title.toLowerCase().endsWith(`.${oldExt.toLowerCase()}`);
        existing.fileName = (hasSameExt ? title : `${title}.${oldExt}`).slice(0, 140);
      } else {
        existing.fileName = title.slice(0, 140);
      }
    }
    existing.updateTime = formatNow();
    delete existing._id;
    await setDoc(COL_LIBRARY, id, existing);
    const hydrated = await hydrateLibraryDocUrls([cleanDocId(existing)]);
    return { ok: true, doc: hydrated[0] };
  }

  if (op === 'move') {
    const id = String((payload && payload.id) || '').trim();
    if (!id) return { ok: false, statusCode: 400, msg: '缺少移动目标 ID' };
    const existing = await getDoc(COL_LIBRARY, id);
    if (!existing) return { ok: false, statusCode: 404, msg: '目标不存在' };
    if (existing.tenantId !== tenantId) return { ok: false, statusCode: 403, msg: '越权拦截：禁止移动其他工作室资料' };
    const targetCheck = await normalizeFolderId(payload && payload.targetFolderId);
    if (!targetCheck.ok) return targetCheck;
    const targetFolderId = targetCheck.folderId;

    if (existing.nodeType === 'folder') {
      if (targetFolderId === id) {
        return { ok: false, statusCode: 400, msg: '不能将文件夹移动到自身目录下' };
      }
      const allDocs = await listWhereDocs(COL_LIBRARY, { tenantId }).catch(() => []);
      const folderMap = new Map();
      allDocs.forEach(d => { if (d && d.nodeType === 'folder') folderMap.set(d.id, d); });
      let cursor = targetFolderId;
      let guard = 0;
      while (cursor && guard < 30) {
        if (cursor === id) return { ok: false, statusCode: 400, msg: '不能将文件夹移动到其子文件夹下' };
        const f = folderMap.get(cursor);
        cursor = f ? String(f.parentId || '') : '';
        guard += 1;
      }
      const dup = allDocs.some(d => d && d.id !== id && d.nodeType === 'folder' && String(d.parentId || '') === targetFolderId && String(d.title || '').trim() === String(existing.title || '').trim());
      if (dup) return { ok: false, statusCode: 400, msg: '目标目录下已存在同名文件夹' };
      existing.parentId = targetFolderId;
    } else {
      existing.folderId = targetFolderId;
    }
    existing.updateTime = formatNow();
    delete existing._id;
    await setDoc(COL_LIBRARY, id, existing);
    const hydrated = await hydrateLibraryDocUrls([cleanDocId(existing)]);
    return { ok: true, doc: hydrated[0] };
  }

  if (op === 'delete') {
    if (!canDeleteTenantResource(auth)) {
      return { ok: false, statusCode: 403, msg: '仅工作室主理人或平台超管可删除资料' };
    }
    const id = String(payload.id || '').trim();
    const existing = await getDoc(COL_LIBRARY, id);
    if (!existing) return { ok: false, statusCode: 404, msg: '资料不存在' };
    if (existing.tenantId !== tenantId) return { ok: false, statusCode: 403, msg: '越权拦截：禁止删除其他工作室资料' };
    await ensureCollection(COL_LIBRARY);
    if (existing.nodeType === 'folder') {
      const fallbackFolderId = String(existing.parentId || '');
      const allDocs = await listWhereDocs(COL_LIBRARY, { tenantId }).catch(() => []);
      const nowStr = formatNow();
      const movedChildIds = [];
      for (const child of allDocs) {
        if (!child || child.id === id) continue;
        if (child.nodeType === 'folder' && String(child.parentId || '') === id) {
          const updated = { ...cleanDocId(child), parentId: fallbackFolderId, updateTime: nowStr };
          await setDoc(COL_LIBRARY, child.id, updated);
          movedChildIds.push(child.id);
        } else if (child.nodeType !== 'folder' && String(child.folderId || '') === id) {
          const updated = { ...cleanDocId(child), folderId: fallbackFolderId, updateTime: nowStr };
          await setDoc(COL_LIBRARY, child.id, updated);
          movedChildIds.push(child.id);
        }
      }
      await db.collection(COL_LIBRARY).doc(id).remove();
      return { ok: true, deletedId: id, deletedFolder: true, fallbackFolderId, movedChildIds };
    }
    await db.collection(COL_LIBRARY).doc(id).remove();
    const fid = String(existing.fileId || '').trim();
    if (fid && fid.startsWith('cloud://') && fid.includes(`/deliverables/${tenantId}/`) && typeof cloud.deleteFile === 'function') {
      const stillUsed = await isFileIdReferencedByTenant(tenantId, fid, id).catch(() => true);
      if (!stillUsed) {
        await cloud.deleteFile({ fileList: [fid] }).catch(() => {});
      }
    }
    const storageUsage = await computeTenantStorageUsage(tenantId).catch(() => null);
    return { ok: true, deletedId: id, storageUsage };
  }

  if (op === 'togglePublic') {
    const id = String(payload.id || '').trim();
    const existing = await getDoc(COL_LIBRARY, id);
    if (!existing) return { ok: false, statusCode: 404, msg: '资料不存在' };
    if (existing.tenantId !== tenantId) return { ok: false, statusCode: 403, msg: '越权拦截：禁止操作其他工作室资料' };
    if (existing.nodeType === 'folder') return { ok: false, statusCode: 400, msg: '文件夹不支持单独设为公开' };
    existing.isPublic = !existing.isPublic;
    existing.updateTime = formatNow();
    delete existing._id;
    await setDoc(COL_LIBRARY, id, existing);
    const hydrated = await hydrateLibraryDocUrls([cleanDocId(existing)]);
    return { ok: true, doc: hydrated[0] };
  }

  const id = String(payload.id || '').trim() || makeShortId('LIB');
  const existing = payload.id ? await getDoc(COL_LIBRARY, id) : null;
  if (existing && existing.tenantId !== tenantId) {
    return { ok: false, statusCode: 403, msg: '越权拦截：禁止修改其他工作室资料' };
  }
  const rawFolderId = payload.folderId !== undefined ? payload.folderId : ((existing && existing.folderId) || '');
  const folderCheck = await normalizeFolderId(rawFolderId);
  if (!folderCheck.ok) return folderCheck;
  const fileName = String(payload.fileName !== undefined ? payload.fileName : ((existing && existing.fileName) || '')).trim();
  const title = String(payload.title !== undefined ? payload.title : ((existing && existing.title) || fileName.replace(/\.[^.]+$/, ''))).trim();
  if (!title) {
    return { ok: false, statusCode: 400, msg: '请填写资料标题或上传文档' };
  }
  const fileId = String(payload.fileId !== undefined ? payload.fileId : ((existing && existing.fileId) || '')).trim();
  const fileUrl = String(payload.fileUrl !== undefined ? payload.fileUrl : ((existing && existing.fileUrl) || '')).trim();
  if (!fileId && !fileUrl) {
    return { ok: false, statusCode: 400, msg: '请先上传文档文件' };
  }
  const nowStr = formatNow();
  const doc = {
    ...(existing || {}),
    id,
    tenantId,
    nodeType: 'file',
    folderId: folderCheck.folderId,
    title: title.slice(0, 120),
    category: String(payload.category !== undefined ? payload.category : ((existing && existing.category) || '课件资料')).trim().slice(0, 40),
    fileName: (fileName || title).slice(0, 140),
    fileExt: extractFileExt(fileName || fileUrl || ((existing && existing.fileExt) || '')),
    fileSize: Math.max(0, Number(payload.fileSize !== undefined ? payload.fileSize : (existing ? existing.fileSize : 0)) || 0),
    fileId,
    fileUrl,
    isPublic: payload.isPublic !== undefined ? !!payload.isPublic : (existing ? !!existing.isPublic : true),
    summary: String(payload.summary !== undefined ? payload.summary : ((existing && existing.summary) || '')).trim().slice(0, 400),
    uploadBy: String((existing && existing.uploadBy) || auth.name || auth.username || '导师').trim().slice(0, 40),
    createTime: (existing && existing.createTime) || nowStr,
    updateTime: nowStr
  };
  delete doc._id;
  await setDoc(COL_LIBRARY, id, doc);
  const hydrated = await hydrateLibraryDocUrls([doc]);
  const storageUsage = await computeTenantStorageUsage(tenantId).catch(() => null);
  return { ok: true, doc: hydrated[0], storageUsage };
}

async function handlePcManageStudioStaff(payload, auth) {
  if (auth.role !== 'platform' && auth.role !== 'tenant_owner') {
    return { ok: false, statusCode: 403, msg: '仅工作室主理人或平台超管可管理助教账号与客户密码' };
  }
  if (!checkTenantMutationAllowed(auth, payload.targetTenantId)) {
    return { ok: false, statusCode: 403, msg: '越权拦截：禁止跨工作室管理账号' };
  }
  const tenantId = resolveTargetTenantId(auth, payload);
  const op = String(payload.op || '').trim();

  if (op === 'addStaff') {
    const username = String(payload.username || '').trim();
    const name = String(payload.name || '').trim();
    const title = String(payload.title || '交付助教').trim();
    const password = String(payload.password || '').trim();
    if (username.length < 3 || !/^[a-zA-Z0-9_-]+$/.test(username)) {
      return { ok: false, statusCode: 400, msg: '账号至少 3 位，仅支持字母/数字/下划线/短横线' };
    }
    if (!name || password.length < 4) {
      return { ok: false, statusCode: 400, msg: '请填写助教姓名与至少4位密码' };
    }
    const existing = await listWhereDocs(COL_STAFF, { username });
    if (existing.length > 0) {
      return { ok: false, statusCode: 409, msg: `账号 ${username} 已被占用` };
    }
    const staffId = 'STF-' + Date.now().toString(36);
    await setDoc(COL_STAFF, staffId, {
      id: staffId,
      tenantId,
      username,
      name,
      title,
      password: hashPassword(password),
      status: 'active',
      createTime: formatNow()
    });
    const list = await listWhereDocs(COL_STAFF, { tenantId });
    return { ok: true, staffUsers: list.map(sanitizeStaff) };
  }

  if (op === 'toggleStaff') {
    const id = String(payload.id || '').trim();
    const doc = await getDoc(COL_STAFF, id);
    if (!doc || doc.tenantId !== tenantId) return { ok: false, statusCode: 404, msg: '助教账号不存在' };
    doc.status = doc.status === 'active' ? 'disabled' : 'active';
    await setDoc(COL_STAFF, id, doc);
    const list = await listWhereDocs(COL_STAFF, { tenantId });
    return { ok: true, staffUsers: list.map(sanitizeStaff) };
  }

  if (op === 'deleteStaff') {
    const id = String(payload.id || '').trim();
    const doc = await getDoc(COL_STAFF, id);
    if (!doc || doc.tenantId !== tenantId) return { ok: false, statusCode: 404, msg: '助教账号不存在' };
    await db.collection(COL_STAFF).doc(id).remove();
    const list = await listWhereDocs(COL_STAFF, { tenantId });
    return { ok: true, staffUsers: list.map(sanitizeStaff) };
  }

  if (op === 'resetClientPassword') {
    const phone = String(payload.phone || '').trim();
    const tenantProjects = await listWhereDocs(COL_PROJECTS, { tenantId });
    if (!tenantProjects.some(p => p.phone === phone)) {
      return { ok: false, statusCode: 403, msg: '越权拦截：该手机号不属于当前工作室客户' };
    }
    const newPass = String(payload.newPassword || '').trim() || String(Math.floor(100000 + Math.random() * 900000));
    if (newPass.length < 4) return { ok: false, statusCode: 400, msg: '新密码不能少于 4 位' };
    await setDoc(COL_CLIENT_PASS, phone, { phone, password: hashPassword(newPass) });
    return { ok: true, phone, password: newPass };
  }

  return { ok: false, statusCode: 400, msg: `不支持的账号操作: ${op}` };
}

// ==================== 销售邀请码：销售发码 → 导师扫码注册 → 自动开通工作室 ====================

function generateInviteCode() {
  const bytes = crypto.randomBytes(8);
  let out = 'INV';
  for (let i = 0; i < 8; i++) {
    out += INVITE_CODE_CHARS[bytes[i] % INVITE_CODE_CHARS.length];
  }
  return out;
}

function evaluateInvite(inv) {
  if (!inv) return { valid: false, reason: '邀请码不存在或已失效' };
  if (inv.status !== 'active') return { valid: false, reason: '该邀请码已被停用，请联系销售人员' };
  const today = formatDate(new Date());
  if (inv.expireAt && String(inv.expireAt) < today) {
    return { valid: false, reason: '该邀请码已过期，请联系销售人员重新获取' };
  }
  if ((Number(inv.usedCount) || 0) >= (Number(inv.maxUses) || 1)) {
    return { valid: false, reason: '该邀请码已被使用或达到使用上限' };
  }
  return { valid: true, reason: '' };
}

function cleanInviteDoc(inv) {
  if (!inv) return null;
  const copy = { ...inv };
  delete copy._id;
  return copy;
}

async function handlePcListInvites(auth) {
  if (auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台超级管理员可管理销售邀请码' };
  }
  const list = await listAllDocs(COL_INVITES);
  const invites = list.map(cleanInviteDoc).sort((a, b) => String(b.createTime || '').localeCompare(String(a.createTime || '')));
  return { ok: true, invites };
}

async function handlePcCreateInvite(payload, auth) {
  if (auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台超级管理员可生成销售邀请码' };
  }
  const salesName = String(payload.salesName || '').trim();
  if (!salesName) {
    return { ok: false, statusCode: 400, msg: '请填写销售人员姓名' };
  }
  const maxUses = Math.min(500, Math.max(1, Math.floor(Number(payload.maxUses) || 1)));
  const expireDays = Math.min(365, Math.max(1, Math.floor(Number(payload.expireDays) || 30)));
  const days = Math.max(1, Math.floor(Number(payload.days) || 365));

  let code = generateInviteCode();
  for (let i = 0; i < 5; i++) {
    const exist = await getDoc(COL_INVITES, code);
    if (!exist) break;
    code = generateInviteCode();
  }

  const invite = {
    code,
    salesName,
    salesPhone: String(payload.salesPhone || '').trim(),
    brandTitle: String(payload.brandTitle || '果石空间').trim() || '果石空间',
    productTitle: String(payload.productTitle || 'CEO驾驶舱').trim() || 'CEO驾驶舱',
    plan: String(payload.plan || '标准独立品牌版').trim() || '标准独立品牌版',
    days,
    presetKey: String(payload.presetKey || 'yanjie').trim() || 'yanjie',
    maxUses,
    usedCount: 0,
    status: 'active',
    usedRecords: [],
    createTime: formatNow(),
    expireAt: formatDate(addDays(new Date(), expireDays)),
    createdBy: auth.username || 'platform'
  };
  await setDoc(COL_INVITES, code, invite);
  return { ok: true, invite };
}

async function handlePcToggleInviteStatus(payload, auth) {
  if (auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台超级管理员可操作邀请码' };
  }
  const code = String(payload.code || '').trim().toUpperCase();
  const inv = await getDoc(COL_INVITES, code);
  if (!inv) return { ok: false, statusCode: 404, msg: '邀请码不存在' };
  inv.status = inv.status === 'active' ? 'disabled' : 'active';
  await setDoc(COL_INVITES, code, inv);
  return { ok: true, invite: cleanInviteDoc(inv) };
}

async function handlePcDeleteInvite(payload, auth) {
  if (auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台超级管理员可删除邀请码' };
  }
  const code = String(payload.code || '').trim().toUpperCase();
  const inv = await getDoc(COL_INVITES, code);
  if (!inv) return { ok: false, statusCode: 404, msg: '邀请码不存在' };
  await db.collection(COL_INVITES).doc(code).remove();
  return { ok: true, deletedCode: code };
}

async function handlePublicGetInviteInfo(payload) {
  const code = String((payload && payload.code) || '').trim().toUpperCase();
  const inv = code ? await getDoc(COL_INVITES, code) : null;
  const check = evaluateInvite(inv);
  return {
    ok: true,
    valid: check.valid,
    reason: check.reason,
    invite: inv ? {
      code: inv.code,
      brandTitle: inv.brandTitle,
      productTitle: inv.productTitle,
      salesName: inv.salesName,
      plan: inv.plan,
      days: inv.days,
      presetKey: inv.presetKey,
      maxUses: inv.maxUses,
      usedCount: inv.usedCount,
      expireAt: inv.expireAt,
      status: inv.status
    } : null
  };
}

async function handlePublicRegisterByInvite(payload) {
  const code = String((payload && payload.code) || '').trim().toUpperCase();
  const inv = code ? await getDoc(COL_INVITES, code) : null;
  const check = evaluateInvite(inv);
  if (!check.valid) {
    return { ok: false, statusCode: 400, msg: check.reason };
  }

  const studioName = String(payload.studioName || '').trim();
  const mentorName = String(payload.mentorName || '').trim();
  const phone = String(payload.phone || '').trim();
  const password = String(payload.password || '').trim();
  if (!studioName) return { ok: false, statusCode: 400, msg: '请填写工作室 / 机构名称' };
  if (!mentorName) return { ok: false, statusCode: 400, msg: '请填写首席导师姓名' };
  if (!/^1\d{10}$/.test(phone)) return { ok: false, statusCode: 400, msg: '请填写 11 位手机号作为登录账号' };
  if (password.length < 4) return { ok: false, statusCode: 400, msg: '登录密码至少 4 位' };

  const tenants = await ensureSeedTenantsIfEmpty();
  if (tenants.some(t => t.ownerPhone === phone)) {
    return { ok: false, statusCode: 409, msg: '该手机号已开通工作室，请直接前往驾驶舱登录' };
  }

  const now = new Date();
  const tenantId = 't_' + Date.now().toString(36);
  const newTenant = {
    tenantId,
    studioName,
    mentorName,
    ownerPhone: phone,
    password: hashPassword(password),
    presetKey: String(payload.presetKey || inv.presetKey || 'yanjie').trim() || 'yanjie',
    plan: inv.plan,
    status: 'active',
    createTime: formatDate(now),
    expireTime: formatDate(addDays(now, Number(inv.days) || 365)),
    invitedBy: { code: inv.code, salesName: inv.salesName, salesPhone: inv.salesPhone || '' }
  };
  const brand = buildDefaultBrandForTenant(newTenant);
  brand.wechat = String(payload.wechat || '').trim() || brand.wechat;
  brand.phone = phone;
  newTenant.brandConfig = brand;
  await setDoc(COL_TENANTS, tenantId, newTenant);

  const records = Array.isArray(inv.usedRecords) ? inv.usedRecords.slice() : [];
  records.push({ tenantId, studioName, mentorName, ownerPhone: phone, registerTime: formatNow() });
  inv.usedCount = (Number(inv.usedCount) || 0) + 1;
  inv.usedRecords = records;
  await setDoc(COL_INVITES, code, inv);

  return {
    ok: true,
    tenant: sanitizeTenantForPlatform(newTenant),
    studioLoginAccount: phone,
    portalPath: '/pages/index/index?tenantId=' + tenantId
  };
}

// ==================== 专属太阳码生成 & 云存储临时链接 ====================

const https = require('https');
let cachedWxToken = { token: '', expireAt: 0 };

function httpsPostBuffer(hostname, reqPath, bodyObj) {
  return new Promise((resolve, reject) => {
    const payload = Buffer.from(JSON.stringify(bodyObj || {}), 'utf8');
    const req = https.request({
      hostname,
      path: reqPath,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': payload.length
      },
      timeout: 12000
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode || 200,
          contentType: String((res.headers && res.headers['content-type']) || ''),
          buffer: Buffer.concat(chunks)
        });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('请求微信接口超时'));
    });
    req.write(payload);
    req.end();
  });
}

async function getWxStableAccessToken() {
  const now = Date.now();
  if (cachedWxToken.token && cachedWxToken.expireAt > now + 120 * 1000) {
    return cachedWxToken.token;
  }
  const wxContext = cloud.getWXContext ? cloud.getWXContext() : {};
  const appid = String(process.env.WX_APPID || (wxContext && wxContext.APPID) || 'wx3aa3136395317b1f').trim();
  const secret = String(process.env.WX_APPSECRET || '').trim();
  if (!appid || !secret) {
    const err = new Error('PC端通过HTTP网关生成太阳码需在云函数 consultApi 的环境变量中配置 WX_APPID 和 WX_APPSECRET');
    err.errCode = 'MISSING_WX_SECRET';
    throw err;
  }
  const res = await httpsPostBuffer('api.weixin.qq.com', '/cgi-bin/stable_token', {
    grant_type: 'client_credential',
    appid,
    secret,
    force_refresh: false
  });
  let data = {};
  try {
    data = JSON.parse(res.buffer.toString('utf8'));
  } catch (e) {}
  if (!data || !data.access_token) {
    const err = new Error(data.errmsg || '获取微信 access_token 失败');
    err.errCode = data.errcode || 'TOKEN_ERR';
    throw err;
  }
  cachedWxToken = {
    token: data.access_token,
    expireAt: now + Math.max(300, Number(data.expires_in) || 7200) * 1000
  };
  return cachedWxToken.token;
}

async function fetchWxacodeViaWeixinApi({ scene, page, envVersion, width }) {
  const accessToken = await getWxStableAccessToken();
  const res = await httpsPostBuffer(
    'api.weixin.qq.com',
    `/wxa/getwxacodeunlimit?access_token=${encodeURIComponent(accessToken)}`,
    {
      scene,
      page,
      check_path: false,
      env_version: envVersion,
      width
    }
  );
  if (res.contentType.includes('application/json') || (res.buffer && res.buffer[0] === 0x7b)) {
    let errJson = {};
    try {
      errJson = JSON.parse(res.buffer.toString('utf8'));
    } catch (e) {}
    if (errJson.errcode === 40001 || errJson.errcode === 42001) {
      cachedWxToken = { token: '', expireAt: 0 };
    }
    const err = new Error(errJson.errmsg || '微信接口返回错误');
    err.errCode = errJson.errcode || 'WX_API_ERR';
    throw err;
  }
  return {
    buffer: res.buffer,
    contentType: res.contentType || 'image/png'
  };
}

function formatWxacodeError(err, envVersion) {
  const code = err && (err.errCode || err.errcode);
  const msg = (err && (err.errMsg || err.errmsg || err.message)) || '生成太阳码失败';
  if (code === 'MISSING_WX_SECRET') {
    return msg;
  }
  if (code === 41030 || msg.includes('41030') || msg.includes('invalid page')) {
    return `当前「${envVersion}」版本尚未发布该页面，请切换「体验版(trial)」或「开发版(develop)」后重试`;
  }
  if (code === -604101 || msg.includes('-604101') || msg.includes('permission')) {
    return '云函数缺少 wxacode.getUnlimited 权限，请在开发者工具右键 cloudfunctions/consultApi 重新「上传并部署」以生效 config.json';
  }
  if (code === -501001 || msg.includes('INVALID_WX_ACCESS_TOKEN') || msg.includes('invalid wx openapi access_token')) {
    return 'PC端经由HTTP网关调用时无法直接使用云开发内置token，请在云函数 consultApi 环境变量中配置 WX_APPID 与 WX_APPSECRET 后重试';
  }
  return `生成太阳码失败 (${code || 'ERR'}): ${msg}`;
}

async function generateWxacodeBuffer({ tenantId, page, envVersion, width, scene }) {
  const cleanTid = String(tenantId || '').trim();
  const customScene = String(scene || '').trim().slice(0, 32);
  if (!cleanTid && !customScene) {
    return { ok: false, statusCode: 400, msg: '缺少工作室 tenantId' };
  }
  const finalScene = customScene || cleanTid.slice(0, 32);
  const cleanPage = String(page || 'pages/index/index').replace(/^\/+/, '').split('?')[0];
  const validEnv = ['release', 'trial', 'develop'].includes(envVersion) ? envVersion : 'trial';
  const cleanWidth = Math.min(1280, Math.max(280, Number(width) || 430));

  try {
    let result = null;
    try {
      result = await cloud.openapi.wxacode.getUnlimited({
        scene: finalScene,
        page: cleanPage,
        checkPath: false,
        envVersion: validEnv,
        width: cleanWidth
      });
    } catch (openErr) {
      const errCode = openErr && (openErr.errCode || openErr.errcode);
      const errMsg = String((openErr && (openErr.errMsg || openErr.message)) || '');
      const isTokenErr = errCode === -501001 || errMsg.includes('INVALID_WX_ACCESS_TOKEN') || errMsg.includes('access_token');
      if (isTokenErr) {
        result = await fetchWxacodeViaWeixinApi({
          scene: finalScene,
          page: cleanPage,
          envVersion: validEnv,
          width: cleanWidth
        });
      } else {
        throw openErr;
      }
    }
    if (!result || !result.buffer) {
      return { ok: false, statusCode: 500, msg: (result && result.errMsg) || '微信未返回小程序码图片流' };
    }
    const buf = Buffer.isBuffer(result.buffer) ? result.buffer : Buffer.from(result.buffer);
    let fileId = '';
    try {
      const safeScene = finalScene.replace(/[^a-zA-Z0-9_-]/g, '_');
      const cloudPath = `wxacodes/${safeScene}_${cleanPage.replace(/\//g, '_')}_${validEnv}.png`;
      const upRes = await cloud.uploadFile({ cloudPath, fileContent: buf });
      if (upRes && upRes.fileID) fileId = upRes.fileID;
    } catch (uploadErr) {
      // 上传缓存失败不影响直接返回 base64
    }
    return {
      ok: true,
      scene: finalScene,
      page: cleanPage,
      envVersion: validEnv,
      contentType: result.contentType || 'image/png',
      fileId,
      base64: `data:image/png;base64,${buf.toString('base64')}`
    };
  } catch (err) {
    return { ok: false, statusCode: 400, msg: formatWxacodeError(err, validEnv) };
  }
}

async function handleMpGenerateWxacode(payload) {
  return await generateWxacodeBuffer({
    tenantId: payload && payload.tenantId,
    scene: payload && payload.scene,
    page: payload && payload.page,
    envVersion: payload && payload.envVersion,
    width: payload && payload.width
  });
}

async function handlePcGenerateWxacode(payload, auth) {
  if (!checkTenantMutationAllowed(auth, payload && payload.targetTenantId)) {
    return { ok: false, statusCode: 403, msg: '越权拦截：禁止生成其他工作室太阳码' };
  }
  const tenantId = resolveTargetTenantId(auth, payload) || String((payload && payload.tenantId) || '').trim();
  return await generateWxacodeBuffer({
    tenantId,
    scene: payload && payload.scene,
    page: payload && payload.page,
    envVersion: payload && payload.envVersion,
    width: payload && payload.width
  });
}

async function handlePcGetFileTempUrl(payload, auth) {
  const fileId = String((payload && payload.fileId) || '').trim();
  if (!fileId || !fileId.startsWith('cloud://')) {
    return { ok: false, statusCode: 400, msg: '无效的云存储 fileId' };
  }
  if (auth.role !== 'platform') {
    const marker = `/deliverables/${auth.tenantId}/`;
    if (fileId.includes('/deliverables/') && !fileId.includes(marker)) {
      return { ok: false, statusCode: 403, msg: '越权拦截：无权读取其他工作室交付文档' };
    }
  }
  const res = await cloud.getTempFileURL({ fileList: [fileId] });
  const item = res && Array.isArray(res.fileList) ? res.fileList[0] : null;
  if (!item || !item.tempFileURL) {
    return { ok: false, statusCode: 404, msg: (item && item.errMsg) || '获取文件下载链接失败' };
  }
  return { ok: true, fileId, url: item.tempFileURL };
}

async function requestTcbUploadSign(cloudPath) {
  const envId = getCloudEnvId();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const accessToken = await getWxStableAccessToken();
    const res = await httpsPostBuffer(
      'api.weixin.qq.com',
      `/tcb/uploadfile?access_token=${encodeURIComponent(accessToken)}`,
      { env: envId, path: cloudPath }
    );
    let data = {};
    try {
      data = JSON.parse(res.buffer.toString('utf8'));
    } catch (e) {}
    if ((data.errcode === 40001 || data.errcode === 42001) && attempt === 0) {
      cachedWxToken = { token: '', expireAt: 0 };
      continue;
    }
    if (Number(data.errcode) !== 0 || !data.url || !data.file_id) {
      const err = new Error(data.errmsg || '获取微信云存储直传签名失败');
      err.errCode = data.errcode || 'TCB_UPLOAD_SIGN_ERR';
      throw err;
    }
    return {
      url: data.url,
      token: data.token || '',
      authorization: data.authorization || '',
      fileId: data.file_id,
      cosFileId: data.cos_file_id || '',
      cloudPath
    };
  }
  const err = new Error('获取微信云存储直传签名失败');
  err.errCode = 'TCB_UPLOAD_SIGN_ERR';
  throw err;
}

async function handlePcGetUploadSign(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;

  const rawName = String((payload && payload.fileName) || 'deliverable.pdf').trim();
  const safeName = rawName.replace(/[\\/:*?"<>|\r\n\s]+/g, '_').replace(/^\.+/, '') || 'deliverable.pdf';
  const fileSize = Math.max(0, Number(payload && payload.fileSize) || 0);
  const maxBytes = getMaxUploadBytesForFile(safeName);
  const isMedia = isMediaFileExt(safeName);

  if (fileSize > maxBytes) {
    return {
      ok: false,
      statusCode: 400,
      code: 'FILE_TOO_LARGE',
      maxBytes,
      msg: isMedia
        ? `音视频单文件不能超过 ${Math.round(maxBytes / (1024 * 1024))}MB`
        : `文档与图片单文件不能超过 ${Math.round(maxBytes / (1024 * 1024))}MB`
    };
  }

  const storageUsage = await computeTenantStorageUsage(tenantId);
  if (fileSize > 0 && storageUsage.usedBytes + fileSize > storageUsage.quotaBytes) {
    return {
      ok: false,
      statusCode: 413,
      code: 'STORAGE_QUOTA_EXCEEDED',
      storageUsage,
      msg: `工作室存储空间不足（已用 ${formatBytesReadable(storageUsage.usedBytes)} / 配额 ${formatBytesReadable(storageUsage.quotaBytes)}），请清理旧文件或联系平台扩容`
    };
  }

  const safeTid = String(tenantId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const safePid = String((payload && payload.projectId) || 'general').replace(/[^a-zA-Z0-9_-]/g, '_');
  const randHex = crypto.randomBytes(3).toString('hex');
  const cloudPath = `deliverables/${safeTid}/${safePid}/${Date.now()}_${randHex}_${safeName}`;

  try {
    const signData = await requestTcbUploadSign(cloudPath);
    return {
      ok: true,
      ...signData,
      fileName: safeName,
      fileSize,
      maxBytes,
      storageUsage
    };
  } catch (err) {
    if (err && err.errCode === 'MISSING_WX_SECRET') {
      return {
        ok: false,
        statusCode: 503,
        code: 'MISSING_WX_SECRET',
        msg: '云函数尚未配置 WX_APPID / WX_APPSECRET 环境变量，暂无法签发 COS 直传凭证'
      };
    }
    return {
      ok: false,
      statusCode: 502,
      code: String((err && err.errCode) || 'SIGN_ERR'),
      msg: (err && err.message) || '签发云存储直传凭证失败'
    };
  }
}

async function handlePcUploadDeliverable(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;

  const rawBase64 = String((payload && payload.base64) || '').trim();
  const pureBase64 = rawBase64.includes(',') ? rawBase64.split(',').pop() : rawBase64;
  if (!pureBase64) {
    return { ok: false, statusCode: 400, msg: '文件内容为空' };
  }

  const fileBuffer = Buffer.from(pureBase64, 'base64');
  if (!fileBuffer || fileBuffer.length === 0) {
    return { ok: false, statusCode: 400, msg: '文件解码失败或内容为空' };
  }
  if (fileBuffer.length > 4.5 * 1024 * 1024) {
    return { ok: false, statusCode: 400, msg: '单文件大小不能超过 4.5MB（云函数 HTTP 网关限制）' };
  }

  const storageUsage = await computeTenantStorageUsage(tenantId);
  if (storageUsage.usedBytes + fileBuffer.length > storageUsage.quotaBytes) {
    return {
      ok: false,
      statusCode: 413,
      code: 'STORAGE_QUOTA_EXCEEDED',
      storageUsage,
      msg: `工作室存储空间不足（已用 ${formatBytesReadable(storageUsage.usedBytes)} / 配额 ${formatBytesReadable(storageUsage.quotaBytes)}），请清理旧文件或联系平台扩容`
    };
  }

  const safeTid = String(tenantId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const safePid = String((payload && payload.projectId) || 'general').replace(/[^a-zA-Z0-9_-]/g, '_');
  const rawName = String((payload && payload.fileName) || 'deliverable.pdf').trim();
  const safeName = rawName.replace(/[\\/:*?"<>|\r\n]+/g, '_').replace(/^\.+/, '') || 'deliverable.pdf';
  const cloudPath = `deliverables/${safeTid}/${safePid}/${Date.now()}_${safeName}`;

  const upRes = await cloud.uploadFile({
    cloudPath,
    fileContent: fileBuffer
  });
  const fileId = (upRes && upRes.fileID) || '';
  if (!fileId) {
    return { ok: false, statusCode: 500, msg: '上传至微信云存储失败' };
  }

  let fileUrl = '';
  if (typeof cloud.getTempFileURL === 'function') {
    try {
      const tmp = await cloud.getTempFileURL({ fileList: [fileId] });
      const item = tmp && Array.isArray(tmp.fileList) ? tmp.fileList[0] : null;
      if (item && item.tempFileURL) fileUrl = item.tempFileURL;
    } catch (e) {}
  }

  return {
    ok: true,
    mode: 'cloud',
    fileId,
    fileName: safeName,
    fileSize: fileBuffer.length,
    fileUrl
  };
}

async function handlePcUploadDeliverableChunk(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;

  const uploadId = String((payload && payload.uploadId) || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  const chunkIndex = Number(payload && payload.chunkIndex);
  const totalChunks = Number(payload && payload.totalChunks);
  if (!uploadId) {
    return { ok: false, statusCode: 400, msg: '缺少分片 uploadId' };
  }
  if (!Number.isInteger(chunkIndex) || !Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > 60 || chunkIndex < 0 || chunkIndex >= totalChunks) {
    return { ok: false, statusCode: 400, msg: '无效的分片索引参数' };
  }

  const rawBase64 = String((payload && payload.base64) || '').trim();
  const pureBase64 = rawBase64.includes(',') ? rawBase64.split(',').pop() : rawBase64;
  if (!pureBase64) {
    return { ok: false, statusCode: 400, msg: '分片内容为空' };
  }
  const chunkBuffer = Buffer.from(pureBase64, 'base64');
  if (!chunkBuffer || chunkBuffer.length === 0 || chunkBuffer.length > 512 * 1024) {
    return { ok: false, statusCode: 400, msg: '单分片体积超出允许范围（最大 512KB）' };
  }

  const safeTid = String(tenantId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const partStr = String(chunkIndex).padStart(4, '0');
  const cloudPath = `upload_chunks/${safeTid}/${uploadId}/part_${partStr}.bin`;
  const upRes = await cloud.uploadFile({ cloudPath, fileContent: chunkBuffer });
  const chunkFileId = (upRes && upRes.fileID) || '';
  if (!chunkFileId) {
    return { ok: false, statusCode: 500, msg: '分片上传微信云存储失败' };
  }
  return {
    ok: true,
    chunkIndex,
    chunkFileId,
    chunkSize: chunkBuffer.length
  };
}

async function handlePcFinishDeliverableChunkUpload(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;
  const safeTid = String(tenantId).replace(/[^a-zA-Z0-9_-]/g, '_');

  const chunkFileIds = Array.isArray(payload && payload.chunkFileIds)
    ? payload.chunkFileIds.map(x => String(x || '').trim()).filter(Boolean)
    : [];
  if (chunkFileIds.length === 0 || chunkFileIds.length > 60) {
    return { ok: false, statusCode: 400, msg: '无效的分片文件列表' };
  }
  const tenantChunkMarker = `upload_chunks/${safeTid}/`;
  for (const cid of chunkFileIds) {
    if (!cid.includes(tenantChunkMarker)) {
      return { ok: false, statusCode: 403, msg: '越权拦截：分片归属校验失败' };
    }
  }
  if (typeof cloud.downloadFile !== 'function') {
    return { ok: false, statusCode: 500, msg: '当前运行环境不支持云端分片合并' };
  }

  const chunkBuffers = new Array(chunkFileIds.length);
  for (let i = 0; i < chunkFileIds.length; i += 5) {
    const batch = chunkFileIds.slice(i, i + 5);
    await Promise.all(batch.map(async (fid, offset) => {
      const dl = await cloud.downloadFile({ fileID: fid });
      const buf = (dl && (dl.fileContent || dl.buffer)) || null;
      if (!buf || !Buffer.isBuffer(buf)) {
        throw new Error(`读取分片失败 (${i + offset + 1})`);
      }
      chunkBuffers[i + offset] = buf;
    }));
  }

  const finalBuffer = Buffer.concat(chunkBuffers);
  if (!finalBuffer.length) {
    return { ok: false, statusCode: 400, msg: '合并后文件内容为空' };
  }
  if (finalBuffer.length > 15 * 1024 * 1024) {
    return { ok: false, statusCode: 400, msg: '单文件大小不能超过 15MB' };
  }

  const storageUsage = await computeTenantStorageUsage(tenantId);
  if (storageUsage.usedBytes + finalBuffer.length > storageUsage.quotaBytes) {
    return {
      ok: false,
      statusCode: 413,
      code: 'STORAGE_QUOTA_EXCEEDED',
      storageUsage,
      msg: `工作室存储空间不足（已用 ${formatBytesReadable(storageUsage.usedBytes)} / 配额 ${formatBytesReadable(storageUsage.quotaBytes)}），请清理旧文件或联系平台扩容`
    };
  }

  const safePid = String((payload && payload.projectId) || 'general').replace(/[^a-zA-Z0-9_-]/g, '_');
  const rawName = String((payload && payload.fileName) || 'deliverable.pdf').trim();
  const safeName = rawName.replace(/[\\/:*?"<>|\r\n]+/g, '_').replace(/^\.+/, '') || 'deliverable.pdf';
  const cloudPath = `deliverables/${safeTid}/${safePid}/${Date.now()}_${safeName}`;

  const upRes = await cloud.uploadFile({
    cloudPath,
    fileContent: finalBuffer
  });
  const fileId = (upRes && upRes.fileID) || '';
  if (!fileId) {
    return { ok: false, statusCode: 500, msg: '保存合并文档到云存储失败' };
  }

  let fileUrl = '';
  if (typeof cloud.getTempFileURL === 'function') {
    try {
      const tmp = await cloud.getTempFileURL({ fileList: [fileId] });
      const item = tmp && Array.isArray(tmp.fileList) ? tmp.fileList[0] : null;
      if (item && item.tempFileURL) fileUrl = item.tempFileURL;
    } catch (e) {}
  }

  if (typeof cloud.deleteFile === 'function') {
    try {
      for (let i = 0; i < chunkFileIds.length; i += 50) {
        await cloud.deleteFile({ fileList: chunkFileIds.slice(i, i + 50) });
      }
    } catch (e) {}
  }

  return {
    ok: true,
    mode: 'cloud',
    fileId,
    fileName: safeName,
    fileSize: finalBuffer.length,
    fileUrl
  };
}

// ============================================================
// 导师 PC 端微信扫码登录（小程序太阳码授权 + 开通微信打通）
// ============================================================
const QR_LOGIN_TTL_MS = 3 * 60 * 1000;

async function handlePcQrLoginCreate(payload) {
  const envVersion = ['release', 'trial', 'develop'].includes(payload && payload.envVersion)
    ? payload.envVersion
    : 'trial';
  const ticket = 'q' + crypto.randomBytes(6).toString('hex'); // 13 chars, scene='ql_'+ticket (16 chars <= 32)
  const now = Date.now();
  const qrRes = await generateWxacodeBuffer({
    scene: `ql_${ticket}`,
    page: 'pages/pclogin/pclogin',
    envVersion,
    width: 320
  });
  if (!qrRes || !qrRes.ok || !qrRes.base64) {
    return {
      ok: false,
      statusCode: (qrRes && qrRes.statusCode) || 400,
      msg: (qrRes && qrRes.msg) || '生成微信登录小程序码失败'
    };
  }
  await setDoc(COL_PC_QR_LOGINS, ticket, {
    ticket,
    status: 'pending',
    envVersion: qrRes.envVersion || envVersion,
    createdAt: now,
    expiresAt: now + QR_LOGIN_TTL_MS,
    scannedByOpenId: '',
    tenantId: '',
    studioName: '',
    token: '',
    user: null,
    tenant: null
  });
  return {
    ok: true,
    ticket,
    qrBase64: qrRes.base64,
    expiresInSec: Math.floor(QR_LOGIN_TTL_MS / 1000),
    envVersion: qrRes.envVersion || envVersion
  };
}

async function handlePcQrLoginPoll(payload) {
  const ticket = String((payload && payload.ticket) || '').trim();
  if (!ticket) return { ok: false, statusCode: 400, msg: '缺少扫码票据 ticket' };
  const doc = await getDoc(COL_PC_QR_LOGINS, ticket);
  if (!doc) return { ok: true, status: 'expired' };

  if (doc.status === 'confirmed' && doc.token && doc.user) {
    // 一次性票据：被 PC 取走后立即置为 consumed，防止重放
    await setDoc(COL_PC_QR_LOGINS, ticket, {
      ...cleanDocId(doc),
      status: 'consumed',
      token: '',
      consumedAt: Date.now()
    }).catch(() => {});
    return {
      ok: true,
      status: 'confirmed',
      token: doc.token,
      user: doc.user,
      tenant: doc.tenant || null
    };
  }
  if (doc.status === 'consumed') {
    return { ok: true, status: 'expired' };
  }
  if (doc.status === 'cancelled') {
    return { ok: true, status: 'cancelled' };
  }
  if (Date.now() > Number(doc.expiresAt || 0)) {
    return { ok: true, status: 'expired' };
  }
  return {
    ok: true,
    status: doc.status || 'pending',
    studioName: doc.studioName || ''
  };
}

async function handleMpQrLoginInspect(payload, openid) {
  if (!openid) return { ok: false, msg: '未获取到微信身份，请稍后重试' };
  const ticket = String((payload && payload.ticket) || '').trim();
  if (!ticket) return { ok: false, msg: '无效的登录二维码参数' };

  const doc = await getDoc(COL_PC_QR_LOGINS, ticket);
  if (!doc || doc.status === 'consumed' || doc.status === 'confirmed' || doc.status === 'cancelled' || Date.now() > Number(doc.expiresAt || 0)) {
    return { ok: false, expired: true, msg: '二维码已过期或已失效，请在电脑端刷新二维码后重新扫码' };
  }

  if (doc.status === 'pending') {
    await setDoc(COL_PC_QR_LOGINS, ticket, {
      ...cleanDocId(doc),
      status: 'scanned',
      scannedByOpenId: openid,
      scannedAt: Date.now()
    }).catch(() => {});
  }

  const [tenants, mpAuth] = await Promise.all([
    ensureSeedTenantsIfEmpty(),
    getMpAuth(openid)
  ]);

  const matchedMap = new Map();
  // 1. 优先匹配开通/绑定时记录的 ownerOpenId
  tenants.forEach(t => {
    if (!t || t.status === 'archived') return;
    if (t.ownerOpenId && t.ownerOpenId === openid) {
      matchedMap.set(t.tenantId, t);
    }
  });
  // 2. 兼容老工作室：若当前微信在小程序中已登录某工作室主理人，同样自动识别
  if (mpAuth && mpAuth.role === 'admin' && !mpAuth.isStaff && mpAuth.tenantId) {
    const sessTenant = tenants.find(t => t && t.tenantId === mpAuth.tenantId && t.status !== 'archived');
    if (sessTenant && (!sessTenant.ownerOpenId || sessTenant.ownerOpenId === openid)) {
      matchedMap.set(sessTenant.tenantId, sessTenant);
    }
  }

  const matchedTenants = Array.from(matchedMap.values()).map(t => {
    const st = getTenantStatusInfo(t);
    return {
      tenantId: t.tenantId,
      studioName: t.studioName,
      mentorName: t.mentorName,
      ownerPhone: t.ownerPhone,
      wechat: (t.brandConfig && t.brandConfig.wechat) || '',
      plan: t.plan || '免费试用版',
      expireTime: t.expireTime || '',
      statusOk: st.ok,
      statusLabel: st.label
    };
  });

  return {
    ok: true,
    ticket,
    matchedTenants
  };
}

async function handleMpQrLoginConfirm(payload, openid) {
  if (!openid) return { ok: false, msg: '未获取到微信身份，请稍后重试' };
  const ticket = String((payload && payload.ticket) || '').trim();
  if (!ticket) return { ok: false, msg: '缺少扫码票据' };

  const doc = await getDoc(COL_PC_QR_LOGINS, ticket);
  if (!doc || doc.status === 'consumed' || doc.status === 'confirmed' || doc.status === 'cancelled' || Date.now() > Number(doc.expiresAt || 0)) {
    return { ok: false, expired: true, msg: '二维码已过期，请在电脑端刷新二维码后重试' };
  }

  const tenants = await ensureSeedTenantsIfEmpty();
  let targetTenant = null;
  const reqTenantId = String((payload && payload.tenantId) || '').trim();
  const bindPhone = String((payload && payload.phone) || '').trim();
  const bindPassword = String((payload && payload.password) || '').trim();

  if (reqTenantId) {
    // 模式 1：已绑定微信直接一键确认
    const mpAuth = await getMpAuth(openid);
    const candidate = tenants.find(t => t && t.tenantId === reqTenantId && t.status !== 'archived');
    if (!candidate) return { ok: false, msg: '未找到对应的工作室' };
    const isOwnerBound = candidate.ownerOpenId && candidate.ownerOpenId === openid;
    const isMpSessionOwner = !candidate.ownerOpenId && mpAuth && mpAuth.role === 'admin' && !mpAuth.isStaff && mpAuth.tenantId === candidate.tenantId;
    if (!isOwnerBound && !isMpSessionOwner) {
      return { ok: false, msg: '当前微信未绑定该工作室，请使用开通工作室时的微信扫码' };
    }
    targetTenant = candidate;
    if (!targetTenant.ownerOpenId) {
      targetTenant.ownerOpenId = openid;
      await setDoc(COL_TENANTS, targetTenant.tenantId, targetTenant);
    }
  } else if (bindPhone && bindPassword) {
    // 模式 2：老工作室 / H5 开通工作室首次扫码绑定微信并登录
    const candidate = tenants.find(t => t && t.ownerPhone === bindPhone && t.status !== 'archived');
    if (!candidate) return { ok: false, msg: '未找到该手机号对应的工作室' };
    const pv = verifyPassword(bindPassword, candidate.password);
    if (!pv.ok) return { ok: false, msg: '工作室登录密码不正确' };
    if (candidate.ownerOpenId && candidate.ownerOpenId !== openid) {
      return { ok: false, msg: '该工作室已绑定其他微信号，请使用原绑定微信扫码登录' };
    }
    if (pv.needsUpgrade) {
      candidate.password = hashPassword(bindPassword);
    }
    candidate.ownerOpenId = openid;
    await setDoc(COL_TENANTS, candidate.tenantId, candidate);
    targetTenant = candidate;
  } else {
    return { ok: false, msg: '请选择工作室或输入开通手机号与密码完成首次绑定' };
  }

  const st = getTenantStatusInfo(targetTenant);
  if (!st.ok) {
    return { ok: false, msg: `工作室【${targetTenant.studioName}】${st.label}，请联系平台续费` };
  }

  // 同步打通小程序端主理人登录态
  await saveMpSession(openid, {
    role: 'admin',
    tenantId: targetTenant.tenantId,
    clientPhone: '',
    clientName: '',
    staffName: `${targetTenant.mentorName} · ${targetTenant.studioName}`,
    isStaff: false,
    byPlatform: false
  }).catch(() => {});

  const user = {
    userId: `OWNER-${targetTenant.tenantId}`,
    username: targetTenant.ownerPhone,
    name: targetTenant.mentorName,
    title: `${targetTenant.studioName} · 首席主理人`,
    role: 'tenant_owner',
    tenantId: targetTenant.tenantId
  };
  const token = signPcToken(user);
  const safeTenant = sanitizeTenantForPlatform(targetTenant);

  await setDoc(COL_PC_QR_LOGINS, ticket, {
    ...cleanDocId(doc),
    status: 'confirmed',
    scannedByOpenId: openid,
    tenantId: targetTenant.tenantId,
    studioName: targetTenant.studioName,
    token,
    user,
    tenant: safeTenant,
    confirmedAt: Date.now()
  });

  return {
    ok: true,
    tenantId: targetTenant.tenantId,
    studioName: targetTenant.studioName,
    mentorName: targetTenant.mentorName
  };
}

async function handleMpQrLoginCancel(payload, openid) {
  const ticket = String((payload && payload.ticket) || '').trim();
  if (!ticket) return { ok: true };
  const doc = await getDoc(COL_PC_QR_LOGINS, ticket);
  if (doc && (doc.status === 'pending' || doc.status === 'scanned')) {
    await setDoc(COL_PC_QR_LOGINS, ticket, {
      ...cleanDocId(doc),
      status: 'cancelled',
      cancelledByOpenId: openid || '',
      cancelledAt: Date.now()
    }).catch(() => {});
  }
  return { ok: true };
}

// ============================================================
// 腾讯电子签（Tencent E-Sign）官方 API 对接（零依赖 TC3-HMAC-SHA256）
// 环境变量配置：
//   ESS_SECRET_ID        - 腾讯云 API SecretId
//   ESS_SECRET_KEY       - 腾讯云 API SecretKey
//   ESS_OPERATOR_USER_ID - 腾讯电子签控制台操作人 UserId
//   ESS_ENV              - 'prod'（默认正式版）或 'test'（联调测试版）
//   ESS_DEFAULT_TEMPLATE_ID - 可选，平台默认合同模板 ID
//   ESS_ORG_NAME         - 可选，甲方企业全称（默认：北京果石教育科技有限公司）
//   ESS_CALLBACK_TOKEN   - 可选，Webhook 回调校验 Token
// ============================================================
function getEssRuntimeConfig() {
  const secretId = String(process.env.ESS_SECRET_ID || '').trim();
  const secretKey = String(process.env.ESS_SECRET_KEY || '').trim();
  const operatorUserId = String(process.env.ESS_OPERATOR_USER_ID || '').trim();
  const env = String(process.env.ESS_ENV || 'prod').trim().toLowerCase() === 'test' ? 'test' : 'prod';
  const defaultTemplateId = String(process.env.ESS_DEFAULT_TEMPLATE_ID || '').trim();
  const defaultOrgName = String(process.env.ESS_ORG_NAME || '北京果石教育科技有限公司').trim();
  const callbackToken = String(process.env.ESS_CALLBACK_TOKEN || '').trim();
  const host = env === 'test' ? 'ess.test.ess.tencent.cn' : 'ess.tencentcloudapi.com';
  const fileHost = env === 'test' ? 'file.test.ess.tencent.cn' : 'file.ess.tencent.cn';
  const mpAppId = env === 'test' ? 'wx371151823f6f3edf' : 'wxa023b292fd19d41d';
  const ready = !!(secretId && secretKey && operatorUserId);
  const missingKeys = [];
  if (!secretId) missingKeys.push('ESS_SECRET_ID');
  if (!secretKey) missingKeys.push('ESS_SECRET_KEY');
  if (!operatorUserId) missingKeys.push('ESS_OPERATOR_USER_ID');
  return {
    secretId,
    secretKey,
    operatorUserId,
    env,
    host,
    fileHost,
    mpAppId,
    defaultTemplateId,
    defaultOrgName,
    callbackToken,
    ready,
    missingKeys
  };
}

function sha256Hex(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function hmacSha256(key, msg, encoding) {
  return crypto.createHmac('sha256', key).update(msg, 'utf8').digest(encoding);
}

function callTencentEssApi(action, payloadObj = {}, options = {}) {
  const cfg = getEssRuntimeConfig();
  if (!cfg.ready) {
    return Promise.reject(new Error(`尚未配置腾讯电子签环境变量：${cfg.missingKeys.join('、')}`));
  }
  const host = options.useFileHost ? cfg.fileHost : cfg.host;
  const service = 'ess';
  const version = '2020-11-11';
  const region = options.region || 'ap-guangzhou';
  const timestamp = Math.floor(Date.now() / 1000);
  const dateStr = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const bodyStr = JSON.stringify(payloadObj || {});

  const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${host}\nx-tc-action:${action.toLowerCase()}\n`;
  const signedHeaders = 'content-type;host;x-tc-action';
  const canonicalRequest = [
    'POST',
    '/',
    '',
    canonicalHeaders,
    signedHeaders,
    sha256Hex(bodyStr)
  ].join('\n');

  const credentialScope = `${dateStr}/${service}/tc3_request`;
  const stringToSign = [
    'TC3-HMAC-SHA256',
    String(timestamp),
    credentialScope,
    sha256Hex(canonicalRequest)
  ].join('\n');

  const secretDate = hmacSha256(`TC3${cfg.secretKey}`, dateStr);
  const secretService = hmacSha256(secretDate, service);
  const secretSigning = hmacSha256(secretService, 'tc3_request');
  const signature = hmacSha256(secretSigning, stringToSign, 'hex');
  const authorization = `TC3-HMAC-SHA256 Credential=${cfg.secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const https = require('https');
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: host,
      port: 443,
      path: '/',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Host': host,
        'X-TC-Action': action,
        'X-TC-Version': version,
        'X-TC-Timestamp': String(timestamp),
        'X-TC-Region': region,
        'Authorization': authorization,
        'Content-Length': Buffer.byteLength(bodyStr)
      },
      timeout: 25000
    }, (res) => {
      let raw = '';
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(raw || '{}');
          const resp = parsed.Response || {};
          if (resp.Error) {
            const err = new Error(`[腾讯电子签 ${resp.Error.Code}] ${resp.Error.Message}`);
            err.essCode = resp.Error.Code;
            return reject(err);
          }
          resolve(resp);
        } catch (e) {
          reject(new Error(`解析腾讯电子签响应失败 (HTTP ${res.statusCode}): ${raw.slice(0, 180)}`));
        }
      });
    });
    req.on('timeout', () => {
      req.destroy(new Error('调用腾讯电子签接口超时'));
    });
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
}

function mapEssFlowStatus(flowStatus) {
  const s = String(flowStatus || '').toUpperCase();
  if (s === 'ALL' || s === '4') return 'signed';
  if (s === 'REJECT' || s === '5') return 'rejected';
  if (s === 'DEADLINE' || s === '6') return 'expired';
  if (s === 'CANCEL' || s === '7') return 'cancelled';
  if (s === 'PART' || s === '2' || s === 'INIT' || s === '1') return 'pending';
  return 'pending';
}

async function fetchEssSignUrls(flowId, clientName, clientPhone) {
  const cfg = getEssRuntimeConfig();
  let mpPath = '';
  let h5Url = '';
  try {
    const mpRes = await callTencentEssApi('CreateSchemeUrl', {
      Operator: { UserId: cfg.operatorUserId },
      FlowId: flowId,
      PathType: 1,
      EndPoint: 'APP',
      Name: clientName,
      Mobile: clientPhone
    });
    mpPath = String((mpRes && mpRes.SchemeUrl) || '').trim();
  } catch (_) {}
  try {
    const webRes = await callTencentEssApi('CreateSchemeUrl', {
      Operator: { UserId: cfg.operatorUserId },
      FlowId: flowId,
      PathType: 1,
      EndPoint: 'HTTP',
      Name: clientName,
      Mobile: clientPhone
    });
    h5Url = String((webRes && webRes.SchemeUrl) || '').trim();
  } catch (_) {}
  return { mpPath, h5Url, mpAppId: cfg.mpAppId };
}

const DEFAULT_NATIVE_AGREEMENT_TEXT = [
  '甲方（服务提供方）：{{工作室名称}}',
  '乙方（咨询学员）：{{学员姓名}}（联系电话：{{学员手机号}}）',
  '',
  '鉴于乙方自愿委托甲方提供专业咨询与陪跑辅导服务，甲乙双方本着平等自愿、诚实信用的原则，经友好协商，达成如下协议：',
  '',
  '一、服务内容与方式',
  '1. 甲方为乙方提供「{{合同名称}}」所对应的咨询规划、阶段陪跑、专属资料交付及在线答疑等服务，具体阶段节点与交付物以小程序项目进度为准。',
  '2. 双方主要通过线上沟通、小程序专属空间及预约会谈等方式推进服务。',
  '',
  '二、服务费用与支付',
  '1. 本协议约定服务费用总额为：人民币 {{合同金额}}。',
  '2. 乙方应按双方约定完成费用支付，甲方在确认收款后按计划启动服务并建立专属服务档案。',
  '',
  '三、双方权利与义务',
  '1. 甲方应秉持专业、审慎、尽责的原则按期提供咨询辅导，并对乙方提交的个人资料与商业信息严格保密。',
  '2. 乙方应如实提供咨询所需的背景资料并积极配合阶段执行；未经甲方书面同意，不得将甲方提供的内部教材、方案文档转售或公开传播。',
  '',
  '四、协议变更、解除与争议解决',
  '1. 本协议为双方线上签署的电子咨询协议，自乙方在微信小程序完成手写签名并确认提交之日起生效。',
  '2. 咨询服务属于智力与时间投入类定制服务，如需调整服务周期或内容，双方应友好协商并留存书面/线上确认记录。',
  '3. 因本协议引起的任何争议，双方应先友好协商解决；协商不成的，任何一方可依法向有管辖权的人民法院提起诉讼。'
].join('\n');

function renderNativeAgreementText(templateText, vars = {}) {
  const base = String(templateText || '').trim() || DEFAULT_NATIVE_AGREEMENT_TEXT;
  const amountNum = Number(vars.amount || 0);
  const amountLabel = amountNum > 0 ? `¥${amountNum.toLocaleString('zh-CN')} 元` : '以实际订单约定为准';
  return base
    .replace(/\{\{\s*工作室名称\s*\}\}/g, String(vars.studioName || '咨询工作室'))
    .replace(/\{\{\s*合同名称\s*\}\}/g, String(vars.flowName || '咨询服务协议'))
    .replace(/\{\{\s*学员姓名\s*\}\}/g, String(vars.clientName || ''))
    .replace(/\{\{\s*学员手机号\s*\}\}/g, String(vars.clientPhone || ''))
    .replace(/\{\{\s*合同金额\s*\}\}/g, amountLabel)
    .replace(/\{\{\s*签署日期\s*\}\}/g, String(vars.date || formatNow().slice(0, 10)));
}

function parseJpegSize(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) {
    return { width: 794, height: 1123 };
  }
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    offset += 2;
    if (marker === 0xd8 || marker === 0x01) continue;
    if (marker === 0xd9 || marker === 0xda) break;
    if (offset + 2 > buf.length) break;
    const len = buf.readUInt16BE(offset);
    if (len < 2 || offset + len > buf.length) break;
    // SOF0 / SOF1 / SOF2
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      if (width > 0 && height > 0) return { width, height };
      break;
    }
    offset += len;
  }
  return { width: 794, height: 1123 };
}

// 零依赖标准 PDF 1.4 生成器：将 1~N 张高清 A4 JPEG 页面直嵌为可下载/打印的原生 PDF
function buildPdfFromJpegs(jpegBuffers) {
  const pages = (Array.isArray(jpegBuffers) ? jpegBuffers : []).filter(b => Buffer.isBuffer(b) && b.length > 0);
  if (pages.length === 0) throw new Error('缺少合同页面图像数据');

  const chunks = [];
  let cursor = 0;
  const pushBuf = (b) => {
    const buf = Buffer.isBuffer(b) ? b : Buffer.from(String(b), 'latin1');
    chunks.push(buf);
    cursor += buf.length;
  };

  // PDF Header + binary comment
  pushBuf('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  const offsets = [0]; // 1-indexed objects
  const totalObjects = 2 + pages.length * 3; // 1:Catalog, 2:Pages, per-page: Page, Content, Image

  const pageObjIds = [];
  for (let i = 0; i < pages.length; i++) {
    pageObjIds.push(3 + i * 3);
  }

  // Object 1: Catalog
  offsets.push(cursor);
  pushBuf('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Object 2: Pages
  offsets.push(cursor);
  pushBuf(`2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`);

  const A4_W = 595.28;
  for (let i = 0; i < pages.length; i++) {
    const jpg = pages[i];
    const { width, height } = parseJpegSize(jpg);
    const pageW = A4_W;
    const pageH = Math.max(200, Math.round((A4_W * height / width) * 100) / 100);
    const pageObjId = 3 + i * 3;
    const contentObjId = pageObjId + 1;
    const imgObjId = pageObjId + 2;
    const imgName = `Im${i + 1}`;

    // Page object
    offsets.push(cursor);
    pushBuf(
      `${pageObjId} 0 obj\n` +
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
      `/Resources << /XObject << /${imgName} ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\n` +
      `endobj\n`
    );

    // Content stream
    const streamStr = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/${imgName} Do\nQ\n`;
    offsets.push(cursor);
    pushBuf(
      `${contentObjId} 0 obj\n<< /Length ${Buffer.byteLength(streamStr, 'latin1')} >>\nstream\n${streamStr}endstream\nendobj\n`
    );

    // Image XObject
    offsets.push(cursor);
    pushBuf(
      `${imgObjId} 0 obj\n` +
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`
    );
    pushBuf(jpg);
    pushBuf('\nendstream\nendobj\n');
  }

  const xrefOffset = cursor;
  pushBuf(`xref\n0 ${totalObjects + 1}\n`);
  pushBuf('0000000000 65535 f \n');
  for (let i = 1; i <= totalObjects; i++) {
    pushBuf(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushBuf(`trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  return Buffer.concat(chunks);
}

async function generateNativeContractQrDataUrl(contractId) {
  try {
    const cleanScene = String(contractId || '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 32);
    if (!cleanScene) return { qrDataUrl: '', qrError: '无效合同编号' };
    const result = await cloud.openapi.wxacode.getUnlimited({
      scene: cleanScene,
      page: 'pages/contract/sign',
      checkPath: false,
      width: 320,
      isHyaline: false
    });
    const buf = result && result.buffer;
    if (buf && Buffer.isBuffer(buf) && buf.length > 100) {
      return { qrDataUrl: `data:image/png;base64,${buf.toString('base64')}`, qrError: '' };
    }
    return { qrDataUrl: '', qrError: '微信未返回有效小程序码' };
  } catch (err) {
    return { qrDataUrl: '', qrError: (err && err.message) || '当前环境暂不支持生成签署码' };
  }
}

async function getTempUrlSafe(fileId) {
  if (!fileId || !String(fileId).startsWith('cloud://')) return '';
  try {
    const res = await cloud.getTempFileURL({ fileList: [fileId] });
    const first = res && Array.isArray(res.fileList) ? res.fileList[0] : null;
    return String((first && first.tempFileURL) || '').trim();
  } catch (_) {
    return '';
  }
}

async function handlePcManageContract(payload, auth) {
  const gate = authorizeTenantAction(payload, auth);
  if (!gate.ok) return gate;
  const tenantId = gate.tenantId;
  const tenant = await getDoc(COL_TENANTS, tenantId);
  if (!tenant) return { ok: false, statusCode: 404, msg: '工作室不存在' };

  const cfg = getEssRuntimeConfig();
  const op = String((payload && payload.op) || 'list').trim();
  const studioName = String(
    (tenant.siteConfig && tenant.siteConfig.navTitle) ||
    (tenant.brandConfig && tenant.brandConfig.navTitle) ||
    tenant.studioName ||
    '咨询工作室'
  ).trim();
  const studioEsignConfig = {
    signProvider: (tenant.esignConfig && tenant.esignConfig.signProvider) || 'native',
    defaultAgreementText: (tenant.esignConfig && tenant.esignConfig.defaultAgreementText) || DEFAULT_NATIVE_AGREEMENT_TEXT,
    templateId: (tenant.esignConfig && tenant.esignConfig.templateId) || cfg.defaultTemplateId || '',
    orgName: (tenant.esignConfig && tenant.esignConfig.orgName) || cfg.defaultOrgName || '',
    notifySms: tenant.esignConfig ? tenant.esignConfig.notifySms !== false : true,
    defaultPdfFileId: (tenant.esignConfig && tenant.esignConfig.defaultPdfFileId) || '',
    defaultPdfName: (tenant.esignConfig && tenant.esignConfig.defaultPdfName) || ''
  };

  if (op === 'list' || op === 'config') {
    const list = (await listWhereDocs(COL_CONTRACTS, { tenantId }))
      .map(cleanDocId)
      .filter(c => c.scope !== 'platform')
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return {
      ok: true,
      contracts: list,
      esignReady: cfg.ready,
      esignEnv: cfg.env,
      missingKeys: cfg.missingKeys,
      mpAppId: cfg.mpAppId,
      studioName,
      defaultAgreementTemplate: DEFAULT_NATIVE_AGREEMENT_TEXT,
      studioEsignConfig
    };
  }

  if (op === 'saveConfig') {
    const nextProvider = String((payload && payload.signProvider) || studioEsignConfig.signProvider || 'native').trim();
    const nextCfg = {
      signProvider: nextProvider === 'tencent' ? 'tencent' : 'native',
      defaultAgreementText: String((payload && payload.defaultAgreementText) || '').trim().slice(0, 12000) || DEFAULT_NATIVE_AGREEMENT_TEXT,
      templateId: String((payload && payload.templateId) || '').trim().slice(0, 80),
      orgName: String((payload && payload.orgName) || '').trim().slice(0, 80),
      notifySms: payload && payload.notifySms !== false,
      defaultPdfFileId: String((payload && payload.defaultPdfFileId) || '').trim().slice(0, 260),
      defaultPdfName: String((payload && payload.defaultPdfName) || '').trim().slice(0, 120),
      updatedAt: formatNow()
    };
    tenant.esignConfig = nextCfg;
    await setDoc(COL_TENANTS, tenantId, tenant);
    return { ok: true, studioEsignConfig: nextCfg };
  }

  if (op === 'create') {
    const flowName = String((payload && payload.flowName) || '').trim().slice(0, 80);
    const clientName = String((payload && payload.clientName) || '').trim().slice(0, 40);
    const clientPhone = String((payload && payload.clientPhone) || '').trim();
    const projectId = String((payload && payload.projectId) || '').trim();
    const orderId = String((payload && payload.orderId) || '').trim();
    const amount = Math.max(0, Number((payload && payload.amount) || 0) || 0);
    const provider = String((payload && payload.provider) || studioEsignConfig.signProvider || 'native').trim() === 'tencent'
      ? 'tencent'
      : 'native';

    if (!flowName) return { ok: false, statusCode: 400, msg: '请填写合同名称' };
    if (!clientName) return { ok: false, statusCode: 400, msg: '请填写签署学员姓名' };
    if (!/^1\d{10}$/.test(clientPhone)) return { ok: false, statusCode: 400, msg: '请填写 11 位学员手机号' };

    // 方案 1：零成本内置在线签署（小程序手写签名 + 自动生成 PDF 归档）
    if (provider === 'native') {
      const id = 'ct_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
      const rawContent = String((payload && payload.agreementContent) || '').trim();
      const agreementContent = renderNativeAgreementText(
        rawContent || studioEsignConfig.defaultAgreementText,
        { studioName, flowName, clientName, clientPhone, amount }
      ).slice(0, 15000);
      const record = {
        id,
        tenantId,
        scope: 'studio',
        studioName,
        projectId,
        orderId,
        provider: 'native',
        flowId: '',
        flowName,
        createMode: 'native_sign',
        agreementContent,
        clientName,
        clientPhone,
        amount,
        status: 'pending',
        signPath: `/pages/contract/sign?id=${id}`,
        signatureFileId: '',
        signedPdfFileId: '',
        signedPdfUrl: '',
        evidenceHash: '',
        createdBy: auth.name || auth.username || '主理人',
        createdAt: formatNow(),
        updatedAt: formatNow()
      };
      await setDoc(COL_CONTRACTS, id, record);
      return { ok: true, contract: record };
    }

    // 方案 2（可选升级）：腾讯电子签 API
    const createMode = String((payload && payload.createMode) || 'template').trim(); // 'template' | 'pdf'
    const templateId = String((payload && payload.templateId) || studioEsignConfig.templateId || '').trim();
    const pdfFileId = String((payload && payload.pdfFileId) || studioEsignConfig.defaultPdfFileId || '').trim();
    const pdfFileName = String((payload && payload.pdfFileName) || studioEsignConfig.defaultPdfName || '服务协议.pdf').trim();
    const orgName = String((payload && payload.orgName) || studioEsignConfig.orgName || cfg.defaultOrgName).trim();
    const notifySms = payload && payload.notifySms !== undefined ? !!payload.notifySms : studioEsignConfig.notifySms;

    if (!cfg.ready) {
      return {
        ok: false,
        statusCode: 400,
        code: 'ESS_NOT_CONFIGURED',
        msg: `尚未配置腾讯电子签云函数环境变量（缺少：${cfg.missingKeys.join('、')}），请先配置或改用「零成本小程序手写签」`
      };
    }

    let flowId = '';
    if (createMode === 'pdf') {
      if (!pdfFileId) return { ok: false, statusCode: 400, msg: '请先上传 PDF 合同原文件' };
      const dl = await cloud.downloadFile({ fileID: pdfFileId });
      const pdfBuf = dl && dl.fileContent;
      if (!pdfBuf || !Buffer.isBuffer(pdfBuf)) {
        return { ok: false, statusCode: 400, msg: '读取云存储 PDF 合同文件失败，请重新上传' };
      }
      const uploadRes = await callTencentEssApi('UploadFiles', {
        BusinessType: 'DOCUMENT',
        Caller: { OperatorId: cfg.operatorUserId },
        FileInfos: [{
          FileName: pdfFileName.endsWith('.pdf') ? pdfFileName : `${pdfFileName}.pdf`,
          FileBody: pdfBuf.toString('base64')
        }]
      }, { useFileHost: true });
      const essFileId = uploadRes && Array.isArray(uploadRes.FileIds) ? uploadRes.FileIds[0] : '';
      if (!essFileId) return { ok: false, statusCode: 500, msg: '腾讯电子签上传 PDF 未返回 FileId' };

      const flowRes = await callTencentEssApi('CreateFlowByFiles', {
        Operator: { UserId: cfg.operatorUserId },
        FlowName: flowName,
        FileIds: [essFileId],
        Unordered: true,
        Approvers: [
          {
            ApproverType: 1,
            ApproverName: clientName,
            ApproverMobile: clientPhone,
            NotifyType: notifySms ? 'SMS' : 'NONE',
            SignComponents: [{
              ComponentType: 'SIGN_SIGNATURE',
              FileIndex: 0,
              ComponentPage: 1,
              ComponentPosX: 120,
              ComponentPosY: 660,
              ComponentWidth: 120,
              ComponentHeight: 45
            }]
          }
        ]
      });
      flowId = String((flowRes && flowRes.FlowId) || '').trim();
    } else {
      if (!templateId) {
        return { ok: false, statusCode: 400, msg: '请先填写腾讯电子签模板 ID，或切换为「上传 PDF 发起」' };
      }
      const flowRes = await callTencentEssApi('CreateFlow', {
        Operator: { UserId: cfg.operatorUserId },
        FlowName: flowName,
        Unordered: true,
        Approvers: [
          {
            ApproverType: 1,
            ApproverName: clientName,
            ApproverMobile: clientPhone,
            NotifyType: notifySms ? 'SMS' : 'NONE'
          }
        ]
      });
      flowId = String((flowRes && flowRes.FlowId) || '').trim();
      if (!flowId) return { ok: false, statusCode: 500, msg: '腾讯电子签创建签署流程未返回 FlowId' };

      await callTencentEssApi('CreateDocument', {
        Operator: { UserId: cfg.operatorUserId },
        FlowId: flowId,
        TemplateId: templateId,
        FileNames: [flowName]
      });
      await callTencentEssApi('StartFlow', {
        Operator: { UserId: cfg.operatorUserId },
        FlowId: flowId
      });
    }

    if (!flowId) return { ok: false, statusCode: 500, msg: '腾讯电子签未返回合同 FlowId' };

    const urls = await fetchEssSignUrls(flowId, clientName, clientPhone);
    const id = 'ct_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    const record = {
      id,
      tenantId,
      studioName,
      projectId,
      orderId,
      provider: 'tencent',
      flowId,
      flowName,
      createMode,
      templateId: createMode === 'template' ? templateId : '',
      pdfFileId: createMode === 'pdf' ? pdfFileId : '',
      pdfFileName: createMode === 'pdf' ? pdfFileName : '',
      orgName,
      clientName,
      clientPhone,
      amount,
      notifySms,
      status: 'pending',
      essStatus: 'INIT',
      esignEnv: cfg.env,
      mpAppId: urls.mpAppId,
      signPath: urls.mpPath,
      signH5Url: urls.h5Url,
      signedPdfUrl: '',
      createdBy: auth.name || auth.username || '主理人',
      createdAt: formatNow(),
      updatedAt: formatNow()
    };
    await setDoc(COL_CONTRACTS, id, record);
    return { ok: true, contract: record };
  }

  if (op === 'sync') {
    const contractId = String((payload && payload.contractId) || '').trim();
    const all = (await listWhereDocs(COL_CONTRACTS, { tenantId })).map(cleanDocId);
    const targets = contractId
      ? all.filter(c => c.id === contractId && c.flowId && c.provider !== 'native')
      : all.filter(c => c.flowId && c.provider !== 'native' && c.status === 'pending').slice(0, 20);
    if (targets.length === 0) {
      all.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      return { ok: true, syncedCount: 0, contracts: all };
    }
    if (!cfg.ready) return { ok: false, statusCode: 400, msg: `尚未配置腾讯电子签环境变量（缺少：${cfg.missingKeys.join('、')}）` };

    const flowIds = targets.map(c => c.flowId);
    const briefRes = await callTencentEssApi('DescribeFlowBriefs', {
      Operator: { UserId: cfg.operatorUserId },
      FlowIds: flowIds
    });
    const briefs = (briefRes && Array.isArray(briefRes.FlowBriefs)) ? briefRes.FlowBriefs : [];
    const briefMap = new Map(briefs.map(b => [b.FlowId, b]));
    let syncedCount = 0;

    for (const c of targets) {
      const b = briefMap.get(c.flowId);
      if (!b) continue;
      const mapped = mapEssFlowStatus(b.FlowStatus);
      const next = {
        ...c,
        status: mapped,
        essStatus: String(b.FlowStatus || c.essStatus || ''),
        statusMessage: String(b.FlowMessage || ''),
        updatedAt: formatNow()
      };
      if (mapped === 'signed' && !next.signedAt) next.signedAt = formatNow();
      await setDoc(COL_CONTRACTS, c.id, next);
      syncedCount += 1;
    }

    const refreshed = (await listWhereDocs(COL_CONTRACTS, { tenantId }))
      .map(cleanDocId)
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return { ok: true, syncedCount, contracts: refreshed };
  }

  if (op === 'getSignUrl') {
    const contractId = String((payload && payload.contractId) || '').trim();
    const doc = await getDoc(COL_CONTRACTS, contractId);
    if (!doc || doc.tenantId !== tenantId) return { ok: false, statusCode: 404, msg: '合同记录不存在' };
    const clean = cleanDocId(doc);
    if (clean.provider === 'native' || !clean.flowId) {
      const qr = await generateNativeContractQrDataUrl(clean.id);
      return {
        ok: true,
        contract: {
          ...clean,
          signPath: clean.signPath || `/pages/contract/sign?id=${clean.id}`
        },
        qrDataUrl: qr.qrDataUrl,
        qrError: qr.qrError
      };
    }
    if (!cfg.ready) return { ok: true, contract: clean };
    const urls = await fetchEssSignUrls(clean.flowId, clean.clientName, clean.clientPhone);
    const next = {
      ...clean,
      mpAppId: urls.mpAppId,
      signPath: urls.mpPath || clean.signPath || '',
      signH5Url: urls.h5Url || clean.signH5Url || '',
      updatedAt: formatNow()
    };
    await setDoc(COL_CONTRACTS, contractId, next);
    return { ok: true, contract: next };
  }

  if (op === 'download') {
    const contractId = String((payload && payload.contractId) || '').trim();
    const doc = await getDoc(COL_CONTRACTS, contractId);
    if (!doc || doc.tenantId !== tenantId) return { ok: false, statusCode: 404, msg: '合同记录不存在' };
    const clean = cleanDocId(doc);

    if (clean.provider === 'native' || (!clean.flowId && clean.signedPdfFileId)) {
      if (!clean.signedPdfFileId) {
        return { ok: false, statusCode: 400, msg: '该协议尚未完成签署归档，暂无法下载 PDF' };
      }
      const downloadUrl = await getTempUrlSafe(clean.signedPdfFileId);
      const signatureUrl = await getTempUrlSafe(clean.signatureFileId);
      if (!downloadUrl) return { ok: false, statusCode: 500, msg: '获取云存储 PDF 下载链接失败，请稍后重试' };
      return { ok: true, downloadUrl, signatureUrl, contract: clean };
    }

    if (!cfg.ready) return { ok: false, statusCode: 400, msg: `尚未配置腾讯电子签环境变量（缺少：${cfg.missingKeys.join('、')}）` };
    if (!clean.flowId) return { ok: false, statusCode: 400, msg: '该合同缺少腾讯电子签 FlowId' };

    const urlRes = await callTencentEssApi('DescribeFileUrls', {
      Operator: { UserId: cfg.operatorUserId },
      BusinessType: 'FLOW',
      BusinessIds: [clean.flowId]
    });
    const first = urlRes && Array.isArray(urlRes.FileUrls) ? urlRes.FileUrls[0] : null;
    const downloadUrl = String((first && first.Url) || '').trim();
    if (!downloadUrl) return { ok: false, statusCode: 400, msg: '暂未获取到合同下载链接，请确认合同已完成签署' };

    const next = { ...clean, signedPdfUrl: downloadUrl, updatedAt: formatNow() };
    await setDoc(COL_CONTRACTS, contractId, next);
    return { ok: true, downloadUrl, contract: next };
  }

  if (op === 'cancel') {
    const contractId = String((payload && payload.contractId) || '').trim();
    const reason = String((payload && payload.reason) || '工作室主动撤销合同').trim().slice(0, 80);
    const doc = await getDoc(COL_CONTRACTS, contractId);
    if (!doc || doc.tenantId !== tenantId) return { ok: false, statusCode: 404, msg: '合同记录不存在' };
    if (doc.provider !== 'native' && cfg.ready && doc.flowId && doc.status === 'pending') {
      await callTencentEssApi('CancelFlow', {
        Operator: { UserId: cfg.operatorUserId },
        FlowId: doc.flowId,
        CancelMessage: reason
      }).catch(() => {});
    }
    const next = { ...cleanDocId(doc), status: 'cancelled', essStatus: 'CANCEL', cancelReason: reason, updatedAt: formatNow() };
    await setDoc(COL_CONTRACTS, contractId, next);
    return { ok: true, contract: next };
  }

  return { ok: false, statusCode: 400, msg: `不支持的合同操作: ${op}` };
}

async function handleEssWebhookCallback(payload) {
  const cfg = getEssRuntimeConfig();
  if (cfg.callbackToken) {
    const incomingToken = String((payload && (payload.token || payload.CallbackToken)) || '').trim();
    if (incomingToken && !safeEqualString(incomingToken, cfg.callbackToken)) {
      return { ok: false, msg: '回调校验失败' };
    }
  }
  const msgData = (payload && payload.MsgData) || payload || {};
  const flowId = String(msgData.FlowId || '').trim();
  const flowStatus = String(msgData.FlowStatus || '').trim();
  if (!flowId) return { ok: true, ignored: true };

  const matched = await listWhereDocs(COL_CONTRACTS, { flowId });
  for (const raw of matched) {
    const c = cleanDocId(raw);
    const mapped = mapEssFlowStatus(flowStatus);
    const next = {
      ...c,
      status: mapped,
      essStatus: flowStatus || c.essStatus || '',
      updatedAt: formatNow()
    };
    if (mapped === 'signed' && !next.signedAt) next.signedAt = formatNow();
    await setDoc(COL_CONTRACTS, c.id, next);
  }
  return { ok: true, updated: matched.length };
}

async function handleMpListMyContracts(payload, openid) {
  const mpAuth = await getMpAuth(openid);
  const role = (mpAuth && mpAuth.role) || 'guest';
  const tenantId = String((payload && payload.tenantId) || (mpAuth && mpAuth.tenantId) || '').trim();
  const phone = String((payload && payload.phone) || (mpAuth && mpAuth.clientPhone) || '').trim();
  if (!tenantId && !phone) return { ok: true, contracts: [] };

  let list = [];
  if (role === 'owner' || role === 'admin' || role === 'mentor' || role === 'platform') {
    // 导师/主理人角色：只查看平台总控发给本工作室/本人的合作协议（scope === 'platform'），与学员合同严格隔离
    const allPlatform = (await listWhereDocs(COL_CONTRACTS, { scope: 'platform' })).map(cleanDocId);
    list = allPlatform.filter(c => (tenantId && c.tenantId === tenantId) || (phone && c.clientPhone === phone));
  } else {
    // 学员角色：只查看所属工作室发给自己的咨询服务协议（scope !== 'platform'），不显示平台合同
    const filter = tenantId ? { tenantId } : { clientPhone: phone };
    list = (await listWhereDocs(COL_CONTRACTS, filter))
      .map(cleanDocId)
      .filter(c => c.scope !== 'platform');
    list = phone ? list.filter(c => c.clientPhone === phone) : [];
  }
  const cfg = getEssRuntimeConfig();
  list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return {
    ok: true,
    contracts: list.map(c => ({
      id: c.id,
      scope: c.scope || 'studio',
      provider: c.provider || (c.flowId ? 'tencent' : 'native'),
      flowName: c.flowName,
      clientName: c.clientName,
      amount: c.amount || 0,
      status: c.status || 'pending',
      mpAppId: c.mpAppId || cfg.mpAppId,
      signPath: c.signPath || (c.provider === 'native' ? `/pages/contract/sign?id=${c.id}` : ''),
      signH5Url: c.signH5Url || '',
      signedPdfFileId: c.signedPdfFileId || '',
      evidenceHash: c.evidenceHash || '',
      createdAt: c.createdAt || '',
      signedAt: c.signedAt || ''
    }))
  };
}

async function handleMpGetContractDetail(payload, openid) {
  const contractId = String((payload && (payload.contractId || payload.id)) || '').trim();
  if (!contractId) return { ok: false, msg: '缺少协议编号' };
  const raw = await getDoc(COL_CONTRACTS, contractId);
  if (!raw) return { ok: false, msg: '协议记录不存在或已被删除' };
  const c = cleanDocId(raw);
  const signedPdfUrl = c.signedPdfFileId ? await getTempUrlSafe(c.signedPdfFileId) : (c.signedPdfUrl || '');
  const signatureUrl = c.signatureFileId ? await getTempUrlSafe(c.signatureFileId) : '';
  return {
    ok: true,
    contract: {
      id: c.id,
      tenantId: c.tenantId,
      studioName: c.studioName || '咨询工作室',
      provider: c.provider || (c.flowId ? 'tencent' : 'native'),
      flowName: c.flowName || '咨询服务协议',
      agreementContent: c.agreementContent || DEFAULT_NATIVE_AGREEMENT_TEXT,
      clientName: c.clientName || '',
      clientPhone: c.clientPhone || '',
      amount: c.amount || 0,
      scope: c.scope || 'studio',
      orgName: c.scope === 'platform' ? (c.orgName || '北京果石教育科技有限公司') : '',
      status: c.status || 'pending',
      createdAt: c.createdAt || '',
      signedAt: c.signedAt || '',
      signedPdfFileId: c.signedPdfFileId || '',
      signedPdfUrl,
      signatureFileId: c.signatureFileId || '',
      signatureUrl,
      evidenceHash: c.evidenceHash || ''
    }
  };
}

const DEFAULT_PLATFORM_ORG_NAME = '北京果石教育科技有限公司';
const DEFAULT_PLATFORM_AGREEMENT_TEXT = [
  '甲方（平台签约主体）：{{签约主体}}',
  '乙方（入驻合作方/签约人）：{{学员姓名}}（联系电话：{{学员手机号}}）',
  '',
  '甲乙双方本着平等互利、诚实信用的原则，就乙方入驻「果石空间」SaaS 咨询服务平台开展合作事宜，达成如下协议：',
  '',
  '一、合作内容与平台服务',
  '1. 甲方为乙方提供「{{合同名称}}」对应的果石空间 SaaS 工作台、专属小程序展示主页、获客工具、学员交付管理及在线协议归档等技术支持服务。',
  '2. 乙方可依托平台独立开展合法合规的专业咨询、辅导与知识服务业务，并对自身对外发布的宣传内容与服务质量承担主体责任。',
  '',
  '二、服务费用与结算',
  '1. 本协议约定平台服务/合作费用为：人民币 {{合同金额}}。',
  '2. 乙方按约定完成支付后，甲方为其开通或续期对应档位的平台服务权益。',
  '',
  '三、知识产权与保密义务',
  '1. 甲方拥有果石空间平台软件系统及商标的完整知识产权；乙方保留其自有课程、案例与咨询资料的知识产权。',
  '2. 双方应对合作过程中获知的商业机密、客户数据及费率方案严格保密。',
  '',
  '四、协议生效与争议解决',
  '1. 本协议自乙方在微信小程序完成手写签名并确认提交之日起生效，双方均认可自动生成的 PDF 电子归档文本的效力。',
  '2. 因本协议引起的任何争议，双方应先友好协商解决；协商不成的，可依法向甲方所在地有管辖权的人民法院提起诉讼。'
].join('\n');

function renderPlatformAgreementText(templateText, vars = {}) {
  const base = String(templateText || '').trim() || DEFAULT_PLATFORM_AGREEMENT_TEXT;
  const orgName = String(vars.orgName || DEFAULT_PLATFORM_ORG_NAME).trim() || DEFAULT_PLATFORM_ORG_NAME;
  const amountNum = Number(vars.amount || 0);
  const amountLabel = amountNum > 0 ? `¥${amountNum.toLocaleString('zh-CN')} 元` : '以实际开通方案约定为准';
  return base
    .replace(/\{\{\s*签约主体\s*\}\}/g, orgName)
    .replace(/\{\{\s*工作室名称\s*\}\}/g, orgName)
    .replace(/\{\{\s*合同名称\s*\}\}/g, String(vars.flowName || '果石空间平台合作协议'))
    .replace(/\{\{\s*学员姓名\s*\}\}/g, String(vars.clientName || ''))
    .replace(/\{\{\s*签约人姓名\s*\}\}/g, String(vars.clientName || ''))
    .replace(/\{\{\s*学员手机号\s*\}\}/g, String(vars.clientPhone || ''))
    .replace(/\{\{\s*合同金额\s*\}\}/g, amountLabel)
    .replace(/\{\{\s*签署日期\s*\}\}/g, String(vars.date || formatNow().slice(0, 10)));
}

async function getPlatformContractConfig() {
  const doc = await getDoc(COL_BILLING_CFG, 'platform_contracts_cfg');
  const cfg = getEssRuntimeConfig();
  return {
    orgName: (doc && doc.orgName) || DEFAULT_PLATFORM_ORG_NAME,
    signProvider: (doc && doc.signProvider) || 'native',
    defaultAgreementText: (doc && doc.defaultAgreementText) || DEFAULT_PLATFORM_AGREEMENT_TEXT,
    templateId: (doc && doc.templateId) || cfg.defaultTemplateId || '',
    notifySms: doc ? doc.notifySms !== false : true,
    updatedAt: (doc && doc.updatedAt) || ''
  };
}

async function handlePcPlatformContracts(payload, auth) {
  if (!auth || auth.role !== 'platform') {
    return { ok: false, statusCode: 403, msg: '仅平台总控管理员可访问平台电子合同' };
  }
  const op = String((payload && payload.op) || 'list').trim();
  const cfg = getEssRuntimeConfig();
  const platformCfg = await getPlatformContractConfig();

  if (op === 'list' || op === 'config') {
    const [platformContractsRaw, allTenantsRaw] = await Promise.all([
      listWhereDocs(COL_CONTRACTS, { scope: 'platform' }),
      listAllDocs(COL_TENANTS)
    ]);
    const tenantMap = new Map();
    for (const rawT of allTenantsRaw) {
      const t = cleanDocId(rawT);
      const tid = t.tenantId || t.id;
      const sName = String((t.siteConfig && t.siteConfig.navTitle) || (t.brandConfig && t.brandConfig.navTitle) || t.studioName || tid).trim();
      tenantMap.set(tid, { tenantId: tid, studioName: sName, ownerName: t.ownerName || '', ownerPhone: t.ownerPhone || '' });
    }
    const list = platformContractsRaw
      .map(cleanDocId)
      .filter(c => c.scope === 'platform')
      .map(c => {
        const tInfo = tenantMap.get(c.tenantId);
        return {
          ...c,
          scope: 'platform',
          targetStudioName: (tInfo && tInfo.studioName) || (c.tenantId && c.tenantId !== 'platform_hq' ? c.tenantId : '未关联工作室')
        };
      })
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return {
      ok: true,
      contracts: list,
      tenants: Array.from(tenantMap.values()),
      platformContractConfig: platformCfg,
      esignReady: cfg.ready,
      esignEnv: cfg.env,
      missingKeys: cfg.missingKeys
    };
  }

  if (op === 'saveConfig') {
    const nextCfg = {
      orgName: String((payload && payload.orgName) || DEFAULT_PLATFORM_ORG_NAME).trim().slice(0, 80) || DEFAULT_PLATFORM_ORG_NAME,
      signProvider: String((payload && payload.signProvider) || 'native').trim() === 'tencent' ? 'tencent' : 'native',
      defaultAgreementText: String((payload && payload.defaultAgreementText) || '').trim().slice(0, 12000) || DEFAULT_PLATFORM_AGREEMENT_TEXT,
      templateId: String((payload && payload.templateId) || '').trim().slice(0, 80),
      notifySms: payload && payload.notifySms !== false,
      updatedAt: formatNow()
    };
    await setDoc(COL_BILLING_CFG, 'platform_contracts_cfg', nextCfg);
    return { ok: true, platformContractConfig: nextCfg };
  }

  if (op === 'create') {
    const flowName = String((payload && payload.flowName) || '').trim().slice(0, 80);
    const clientName = String((payload && payload.clientName) || '').trim().slice(0, 40);
    const clientPhone = String((payload && payload.clientPhone) || '').trim();
    const targetTenantId = String((payload && payload.targetTenantId) || '').trim();
    const amount = Math.max(0, Number((payload && payload.amount) || 0) || 0);
    const orgName = String((payload && payload.orgName) || platformCfg.orgName || DEFAULT_PLATFORM_ORG_NAME).trim() || DEFAULT_PLATFORM_ORG_NAME;
    const provider = String((payload && payload.provider) || platformCfg.signProvider || 'native').trim() === 'tencent' ? 'tencent' : 'native';

    if (!flowName) return { ok: false, statusCode: 400, msg: '请填写合同名称' };
    if (!clientName) return { ok: false, statusCode: 400, msg: '请填写签约人姓名' };
    if (!/^1\d{10}$/.test(clientPhone)) return { ok: false, statusCode: 400, msg: '请填写 11 位签约人手机号' };

    if (provider === 'native') {
      const id = 'ctp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
      const rawContent = String((payload && payload.agreementContent) || '').trim();
      const agreementContent = renderPlatformAgreementText(
        rawContent || platformCfg.defaultAgreementText,
        { orgName, flowName, clientName, clientPhone, amount }
      ).slice(0, 15000);
      const record = {
        id,
        tenantId: targetTenantId || 'platform_hq',
        scope: 'platform',
        orgName,
        studioName: orgName,
        provider: 'native',
        flowId: '',
        flowName,
        createMode: 'native_sign',
        agreementContent,
        clientName,
        clientPhone,
        amount,
        status: 'pending',
        signPath: `/pages/contract/sign?id=${id}`,
        signatureFileId: '',
        signedPdfFileId: '',
        signedPdfUrl: '',
        evidenceHash: '',
        createdBy: auth.name || auth.username || '总控管理员',
        createdAt: formatNow(),
        updatedAt: formatNow()
      };
      await setDoc(COL_CONTRACTS, id, record);
      return { ok: true, contract: record };
    }

    // 腾讯电子签模式
    if (!cfg.ready) {
      return { ok: false, statusCode: 400, msg: `尚未配置腾讯电子签环境变量（缺少：${cfg.missingKeys.join('、')}），请改用小程序手写签或先配置密钥` };
    }
    const templateId = String((payload && payload.templateId) || platformCfg.templateId || '').trim();
    if (!templateId) return { ok: false, statusCode: 400, msg: '请先填写腾讯电子签模板 ID' };
    const notifySms = payload && payload.notifySms !== undefined ? !!payload.notifySms : platformCfg.notifySms;
    const flowRes = await callTencentEssApi('CreateFlow', {
      Operator: { UserId: cfg.operatorUserId },
      FlowName: flowName,
      Unordered: true,
      Approvers: [{ ApproverType: 1, ApproverName: clientName, ApproverMobile: clientPhone, NotifyType: notifySms ? 'SMS' : 'NONE' }]
    });
    const flowId = String((flowRes && flowRes.FlowId) || '').trim();
    if (!flowId) return { ok: false, statusCode: 500, msg: '腾讯电子签创建流程未返回 FlowId' };
    await callTencentEssApi('CreateDocument', { Operator: { UserId: cfg.operatorUserId }, FlowId: flowId, TemplateId: templateId, FileNames: [flowName] });
    await callTencentEssApi('StartFlow', { Operator: { UserId: cfg.operatorUserId }, FlowId: flowId });
    const urls = await fetchEssSignUrls(flowId, clientName, clientPhone);
    const id = 'ctp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    const record = {
      id,
      tenantId: targetTenantId || 'platform_hq',
      scope: 'platform',
      orgName,
      studioName: orgName,
      provider: 'tencent',
      flowId,
      flowName,
      createMode: 'template',
      templateId,
      clientName,
      clientPhone,
      amount,
      notifySms,
      status: 'pending',
      essStatus: 'INIT',
      esignEnv: cfg.env,
      mpAppId: urls.mpAppId,
      signPath: urls.mpPath,
      signH5Url: urls.h5Url,
      signedPdfUrl: '',
      createdBy: auth.name || auth.username || '总控管理员',
      createdAt: formatNow(),
      updatedAt: formatNow()
    };
    await setDoc(COL_CONTRACTS, id, record);
    return { ok: true, contract: record };
  }

  if (op === 'getSignUrl') {
    const contractId = String((payload && payload.contractId) || '').trim();
    const doc = await getDoc(COL_CONTRACTS, contractId);
    if (!doc) return { ok: false, statusCode: 404, msg: '合同记录不存在' };
    const clean = cleanDocId(doc);
    if (clean.provider === 'native' || !clean.flowId) {
      const qr = await generateNativeContractQrDataUrl(clean.id);
      return { ok: true, contract: { ...clean, signPath: clean.signPath || `/pages/contract/sign?id=${clean.id}` }, qrDataUrl: qr.qrDataUrl, qrError: qr.qrError };
    }
    if (!cfg.ready) return { ok: true, contract: clean };
    const urls = await fetchEssSignUrls(clean.flowId, clean.clientName, clean.clientPhone);
    const next = { ...clean, mpAppId: urls.mpAppId, signPath: urls.mpPath || clean.signPath || '', signH5Url: urls.h5Url || clean.signH5Url || '', updatedAt: formatNow() };
    await setDoc(COL_CONTRACTS, contractId, next);
    return { ok: true, contract: next };
  }

  if (op === 'download') {
    const contractId = String((payload && payload.contractId) || '').trim();
    const doc = await getDoc(COL_CONTRACTS, contractId);
    if (!doc) return { ok: false, statusCode: 404, msg: '合同记录不存在' };
    const clean = cleanDocId(doc);
    if (clean.provider === 'native' || (!clean.flowId && clean.signedPdfFileId)) {
      if (!clean.signedPdfFileId) return { ok: false, statusCode: 400, msg: '该合同尚未完成签署归档' };
      const downloadUrl = await getTempUrlSafe(clean.signedPdfFileId);
      const signatureUrl = await getTempUrlSafe(clean.signatureFileId);
      if (!downloadUrl) return { ok: false, statusCode: 500, msg: '获取 PDF 下载链接失败' };
      return { ok: true, downloadUrl, signatureUrl, contract: clean };
    }
    if (!cfg.ready || !clean.flowId) return { ok: false, statusCode: 400, msg: '无法下载该合同 PDF' };
    const urlRes = await callTencentEssApi('DescribeFileUrls', { Operator: { UserId: cfg.operatorUserId }, BusinessType: 'FLOW', BusinessIds: [clean.flowId] });
    const first = urlRes && Array.isArray(urlRes.FileUrls) ? urlRes.FileUrls[0] : null;
    const downloadUrl = String((first && first.Url) || '').trim();
    if (!downloadUrl) return { ok: false, statusCode: 400, msg: '暂未获取到合同下载链接' };
    return { ok: true, downloadUrl, contract: clean };
  }

  if (op === 'cancel') {
    const contractId = String((payload && payload.contractId) || '').trim();
    const reason = String((payload && payload.reason) || '平台总控主动撤销合同').trim().slice(0, 80);
    const doc = await getDoc(COL_CONTRACTS, contractId);
    if (!doc) return { ok: false, statusCode: 404, msg: '合同记录不存在' };
    if (doc.provider !== 'native' && cfg.ready && doc.flowId && doc.status === 'pending') {
      await callTencentEssApi('CancelFlow', { Operator: { UserId: cfg.operatorUserId }, FlowId: doc.flowId, CancelMessage: reason }).catch(() => {});
    }
    const next = { ...cleanDocId(doc), status: 'cancelled', essStatus: 'CANCEL', cancelReason: reason, updatedAt: formatNow() };
    await setDoc(COL_CONTRACTS, contractId, next);
    return { ok: true, contract: next };
  }

  return { ok: false, statusCode: 400, msg: `不支持的平台合同操作: ${op}` };
}

async function handleMpSignNativeContract(payload, openid) {
  const contractId = String((payload && (payload.contractId || payload.id)) || '').trim();
  const signatureFileId = String((payload && payload.signatureFileId) || '').trim();
  const pageFileIds = Array.isArray(payload && payload.pageFileIds)
    ? payload.pageFileIds.map(s => String(s || '').trim()).filter(Boolean).slice(0, 12)
    : [];
  const agreed = !!(payload && payload.agreed);

  if (!contractId) return { ok: false, msg: '缺少协议编号' };
  if (!agreed) return { ok: false, msg: '请先勾选同意协议条款' };
  if (!signatureFileId) return { ok: false, msg: '请先完成手写签名' };
  if (pageFileIds.length === 0) return { ok: false, msg: '缺少合同渲染页面，请重试' };

  const raw = await getDoc(COL_CONTRACTS, contractId);
  if (!raw) return { ok: false, msg: '协议记录不存在' };
  const c = cleanDocId(raw);
  if (c.status === 'signed') return { ok: false, msg: '该协议已完成签署，请勿重复提交' };
  if (c.status === 'cancelled') return { ok: false, msg: '该协议已被导师作废，无法签署' };

  const jpegBuffers = [];
  for (const fid of pageFileIds) {
    const dl = await cloud.downloadFile({ fileID: fid });
    if (dl && Buffer.isBuffer(dl.fileContent) && dl.fileContent.length > 0) {
      jpegBuffers.push(dl.fileContent);
    }
  }
  if (jpegBuffers.length === 0) {
    return { ok: false, msg: '读取协议页面图像失败，请重试' };
  }

  const pdfBuffer = buildPdfFromJpegs(jpegBuffers);
  const evidenceHash = crypto.createHash('sha256').update(pdfBuffer).digest('hex');
  const cloudPath = `contracts/${c.tenantId || 'default'}/${c.id}_signed.pdf`;
  const upRes = await cloud.uploadFile({
    cloudPath,
    fileContent: pdfBuffer
  });
  const signedPdfFileId = String((upRes && upRes.fileID) || '').trim();
  if (!signedPdfFileId) return { ok: false, msg: '保存 PDF 归档文件失败，请稍后重试' };

  const signedAt = formatNow();
  const next = {
    ...c,
    provider: 'native',
    status: 'signed',
    signatureFileId,
    signedPdfFileId,
    evidenceHash,
    signerOpenId: openid || '',
    signerName: String((payload && payload.signerName) || c.clientName || '').trim().slice(0, 40),
    signerPhone: String((payload && payload.signerPhone) || c.clientPhone || '').trim().slice(0, 20),
    signedAt,
    updatedAt: signedAt
  };
  await setDoc(COL_CONTRACTS, c.id, next);

  const signedPdfUrl = await getTempUrlSafe(signedPdfFileId);
  const signatureUrl = await getTempUrlSafe(signatureFileId);

  return {
    ok: true,
    contract: {
      ...next,
      signedPdfUrl,
      signatureUrl
    }
  };
}

exports.main = async (event, context) => {
  const { isHttp, method, payload } = parseIncomingEvent(event);

  if (isHttp && method === 'OPTIONS') {
    return {
      isBase64Encoded: false,
      statusCode: 204,
      headers: CORS_HEADERS,
      body: ''
    };
  }

  const wxContext = cloud.getWXContext();
  const openid = (wxContext && wxContext.OPENID) || '';
  const action = payload && payload.action;

  try {
    // 小程序内部调用（严禁通过公网 HTTP 裸调）
    if (action && action.startsWith('mp')) {
      if (isHttp) {
        return wrapResponse(isHttp, { ok: false, msg: '拒绝访问：小程序内部接口禁止公网 HTTP 直接调用' }, 403);
      }
      if (action === 'mpSyncAll') return await handleMpSyncAll(payload, openid);
      if (action === 'mpLogin') return await handleMpLogin(payload, openid);
      if (action === 'mpLogout') return await handleMpLogout(openid);
      if (action === 'mpRegisterTenant') return await handleMpRegisterTenant(payload, openid);
      if (action === 'mpCreateOrder') return await handleMpCreateOrder(payload, openid);
      if (action === 'mpPlatformAction') return await handleMpPlatformAction(payload, openid);
      if (action === 'mpSaveTenant') return await handleMpSaveTenant(payload, openid);
      if (action === 'mpSaveProject') return await handleMpSaveProject(payload, openid);
      if (action === 'mpDeleteProject') return await handleMpDeleteProject(payload, openid);
      if (action === 'mpSaveClientPassword') return await handleMpSaveClientPassword(payload, openid);
      if (action === 'mpTrackBrochure') return await handleMpTrackBrochure(payload, openid);
      if (action === 'mpGetBrochureVisits') return await handleMpGetBrochureVisits(payload, openid);
      if (action === 'mpGetPhoneNumber') return await handleMpGetPhoneNumber(payload, openid);
      if (action === 'mpResetMyVisitorIdentity') return await handleMpResetMyVisitorIdentity(payload, openid);
      if (action === 'mpGenerateWxacode') return await handleMpGenerateWxacode(payload);
      if (action === 'mpSubmitCase') return await handleMpSubmitCase(payload, openid);
      if (action === 'mpJoinCircle') return await handleMpJoinCircle(payload, openid);
      if (action === 'mpPostCircle') return await handleMpPostCircle(payload, openid);
      if (action === 'mpSubmitNodeHomework') return await handleMpSubmitNodeHomework(payload, openid);
      if (action === 'mpListMyHomeworks') return await handleMpListMyHomeworks(payload, openid);
      if (action === 'mpResolveDispatchLink') return await handleMpResolveDispatchLink(payload, openid);
      if (action === 'mpGetLeadMagnet') return await handleMpGetLeadMagnet(payload, openid);
      if (action === 'mpSubmitLeadMagnet') return await handleMpSubmitLeadMagnet(payload, openid);
      if (action === 'mpQrLoginInspect') return await handleMpQrLoginInspect(payload, openid);
      if (action === 'mpQrLoginConfirm') return await handleMpQrLoginConfirm(payload, openid);
      if (action === 'mpQrLoginCancel') return await handleMpQrLoginCancel(payload, openid);
      if (action === 'mpListMyContracts') return await handleMpListMyContracts(payload, openid);
      if (action === 'mpGetContractDetail') return await handleMpGetContractDetail(payload, openid);
      if (action === 'mpSignNativeContract') return await handleMpSignNativeContract(payload, openid);
      return { ok: false, msg: `未知 mp action: ${action}` };
    }

    // 腾讯电子签 Webhook 回调（支持 ?action=essCallback 或原生 MsgData 推送）
    if (action === 'essCallback' || (isHttp && !action && payload && (payload.MsgType || payload.MsgData))) {
      const res = await handleEssWebhookCallback(payload);
      return wrapResponse(isHttp, res, 200);
    }

    // PC 端公开接口
    if (action === 'pcHealth') {
      return wrapResponse(isHttp, {
        ok: true,
        service: 'consultApi-saas',
        time: formatNow(),
        securityWarnings: {
          usingDefaultSecret: USING_DEFAULT_SECRET,
          usingDefaultPasscode: USING_DEFAULT_PASSCODE
        }
      });
    }
    if (action === 'pcQrLoginCreate') {
      const res = await handlePcQrLoginCreate(payload);
      return wrapResponse(isHttp, res, res.statusCode || 200);
    }
    if (action === 'pcQrLoginPoll') {
      const res = await handlePcQrLoginPoll(payload);
      return wrapResponse(isHttp, res, res.statusCode || 200);
    }
    if (action === 'pcLogin') {
      const loginStart = Date.now();
      const res = await handlePcLogin(payload);
      if (!res || !res.ok) {
        await recordApiError({
          action: 'pcLogin',
          tenantId: '',
          operatorName: String((payload && payload.username) || ''),
          operatorRole: 'guest',
          statusCode: (res && res.statusCode) || 401,
          code: (res && res.code) || 'LOGIN_FAILED',
          msg: (res && res.msg) || '登录失败',
          durationMs: Date.now() - loginStart
        }).catch(() => {});
      }
      return wrapResponse(isHttp, res, res.statusCode || 200);
    }

    // 销售邀请码：H5 注册页公开接口（无需登录）
    if (action === 'publicGetInviteInfo') {
      const res = await handlePublicGetInviteInfo(payload);
      return wrapResponse(isHttp, res, res.statusCode || 200);
    }
    if (action === 'publicRegisterByInvite') {
      const res = await handlePublicRegisterByInvite(payload);
      return wrapResponse(isHttp, res, res.statusCode || 200);
    }

    // PC 端受保护接口
    if (action && action.startsWith('pc')) {
      const reqStart = Date.now();
      const verified = await verifyPcToken(payload._token);
      if (!verified.ok) {
        await recordApiError({
          action,
          tenantId: String((payload && (payload.targetTenantId || payload.tenantId)) || ''),
          operatorName: '未认证请求',
          operatorRole: 'anonymous',
          statusCode: verified.statusCode || 401,
          code: 'UNAUTHORIZED',
          msg: verified.msg || 'Token 校验失败',
          durationMs: Date.now() - reqStart
        }).catch(() => {});
        return wrapResponse(isHttp, { ok: false, msg: verified.msg }, verified.statusCode || 401);
      }
      const auth = verified.auth;
      let res = null;
      try {
        if (action === 'pcVerifyToken') res = { ok: true, auth };
        else if (action === 'pcPlatformOverview') res = await handlePcPlatformOverview(auth);
        else if (action === 'pcPlatformMonitor') res = await handlePcPlatformMonitor(payload, auth);
        else if (action === 'pcUpdateTenantQuota') res = await handlePcUpdateTenantQuota(payload, auth);
        else if (action === 'pcCreateTenant') res = await handlePcCreateTenant(payload, auth);
        else if (action === 'pcRenewTenant') res = await handlePcRenewTenant(payload, auth);
        else if (action === 'pcToggleFreezeTenant') res = await handlePcToggleFreezeTenant(payload, auth);
        else if (action === 'pcArchiveTenant') res = await handlePcArchiveTenant(payload, auth);
        else if (action === 'pcRestoreTenant') res = await handlePcRestoreTenant(payload, auth);
        else if (action === 'pcPurgeTenant') res = await handlePcPurgeTenant(payload, auth);
        else if (action === 'pcGetBillingConfig') res = await handlePcGetBillingConfig(auth);
        else if (action === 'pcSaveBillingConfig') res = await handlePcSaveBillingConfig(payload, auth);
        else if (action === 'pcSubmitUpgradeOrder') res = await handlePcSubmitUpgradeOrder(payload, auth);
        else if (action === 'pcListUpgradeOrders') res = await handlePcListUpgradeOrders(payload, auth);
        else if (action === 'pcReviewUpgradeOrder') res = await handlePcReviewUpgradeOrder(payload, auth);
        else if (action === 'pcStudioDashboard') res = await handlePcStudioDashboard(payload, auth);
        else if (action === 'pcCreateProject') res = await handlePcCreateProject(payload, auth);
        else if (action === 'pcUpdateProject') res = await handlePcUpdateProject(payload, auth);
        else if (action === 'pcDeleteProject') res = await handlePcDeleteProject(payload, auth);
        else if (action === 'pcAddSession') res = await handlePcAddSession(payload, auth);
        else if (action === 'pcUpdateSession') res = await handlePcUpdateSession(payload, auth);
        else if (action === 'pcReplySession') res = await handlePcReplySession(payload, auth);
        else if (action === 'pcAddDeliverable') res = await handlePcAddDeliverable(payload, auth);
        else if (action === 'pcUpdateDeliverable') res = await handlePcUpdateDeliverable(payload, auth);
        else if (action === 'pcSaveStudioBrand') res = await handlePcSaveStudioBrand(payload, auth);
        else if (action === 'pcSaveSiteConfig') res = await handlePcSaveSiteConfig(payload, auth);
        else if (action === 'pcManageProduct') res = await handlePcManageProduct(payload, auth);
        else if (action === 'pcManageOrder') res = await handlePcManageOrder(payload, auth);
        else if (action === 'pcManageCircle') res = await handlePcManageCircle(payload, auth);
        else if (action === 'pcManageLeadMagnet') res = await handlePcManageLeadMagnet(payload, auth);
        else if (action === 'pcManageDispatchLink') res = await handlePcManageDispatchLink(payload, auth);
        else if (action === 'pcManageCase') res = await handlePcManageCase(payload, auth);
        else if (action === 'pcManageStudioStaff') res = await handlePcManageStudioStaff(payload, auth);
        else if (action === 'pcGetFileTempUrl') res = await handlePcGetFileTempUrl(payload, auth);
        else if (action === 'pcGetUploadSign') res = await handlePcGetUploadSign(payload, auth);
        else if (action === 'pcUploadDeliverable') res = await handlePcUploadDeliverable(payload, auth);
        else if (action === 'pcUploadDeliverableChunk') res = await handlePcUploadDeliverableChunk(payload, auth);
        else if (action === 'pcFinishDeliverableChunkUpload') res = await handlePcFinishDeliverableChunkUpload(payload, auth);
        else if (action === 'pcUploadImage') res = await handlePcUploadImage(payload, auth);
        else if (action === 'pcGenerateWxacode') res = await handlePcGenerateWxacode(payload, auth);
        else if (action === 'pcListInvites') res = await handlePcListInvites(auth);
        else if (action === 'pcCreateInvite') res = await handlePcCreateInvite(payload, auth);
        else if (action === 'pcToggleInviteStatus') res = await handlePcToggleInviteStatus(payload, auth);
        else if (action === 'pcDeleteInvite') res = await handlePcDeleteInvite(payload, auth);
        else if (action === 'pcResetVisitorIdentity') res = await handlePcResetVisitorIdentity(payload, auth);
        else if (action === 'pcReviewHomework') res = await handlePcReviewHomework(payload, auth);
        else if (action === 'pcListLeadSubmissions') res = await handlePcListLeadSubmissions(payload, auth);
        else if (action === 'pcManageLibrary') res = await handlePcManageLibrary(payload, auth);
        else if (action === 'pcManageContract') res = await handlePcManageContract(payload, auth);
        else if (action === 'pcPlatformContracts') res = await handlePcPlatformContracts(payload, auth);
        else res = { ok: false, statusCode: 400, msg: `未知 PC action: ${action}` };
      } catch (innerErr) {
        await recordApiError({
          action,
          tenantId: String((payload && (payload.targetTenantId || payload.tenantId)) || (auth && auth.tenantId) || ''),
          operatorName: String((auth && (auth.name || auth.username)) || ''),
          operatorRole: String((auth && auth.role) || ''),
          statusCode: 500,
          code: String((innerErr && (innerErr.errCode || innerErr.code)) || 'UNHANDLED_EXCEPTION'),
          msg: (innerErr && innerErr.message) || '云函数执行异常',
          durationMs: Date.now() - reqStart
        }).catch(() => {});
        throw innerErr;
      }

      const durationMs = Date.now() - reqStart;
      if (!res || res.ok === false || (res.statusCode && res.statusCode >= 400)) {
        await recordApiError({
          action,
          tenantId: String((payload && (payload.targetTenantId || payload.tenantId)) || (auth && auth.tenantId) || ''),
          operatorName: String((auth && (auth.name || auth.username)) || ''),
          operatorRole: String((auth && auth.role) || ''),
          statusCode: (res && res.statusCode) || 400,
          code: String((res && res.code) || 'API_ERROR'),
          msg: (res && res.msg) || '接口返回失败',
          durationMs
        }).catch(() => {});
      }
      await maybeRecordAuditLog(action, payload, auth, res).catch(() => {});

      return wrapResponse(isHttp, res, res.statusCode || 200);
    }

    return wrapResponse(isHttp, { ok: false, msg: `未知 action: ${action}` }, 400);
  } catch (err) {
    console.error('consultApi saas error:', err);
    return wrapResponse(isHttp, { ok: false, msg: err.message || '云函数执行失败' }, 500);
  }
};
