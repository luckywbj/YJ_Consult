// pc-web/js/acquisition.js
// 「获客」一级模块（不含分销）：展示（官网）、引流品（问卷/测评/课程）、分享（链接管理）、案例库（待审核/全部案例/标签设置）
(function (root) {
  function upsertById(list, item) {
    const arr = Array.isArray(list) ? list : [];
    const idx = arr.findIndex(x => x.id === item.id);
    if (idx !== -1) arr[idx] = item;
    else arr.unshift(item);
    return arr;
  }

  function ensureSiteDraft(state) {
    if (state.acqSiteDraft) return state.acqSiteDraft;
    const t = state.studioData.tenant || {};
    const b = state.studioData.brandConfig || {};
    const br = state.studioData.brochureConfig || {};
    const s = state.studioData.siteConfig || {};
    state.acqSiteDraft = {
      enabled: s.enabled !== false,
      navTitle: s.navTitle || b.navTitle || t.studioName || '',
      activeTheme: s.activeTheme || 'gold_luxury',
      shareCoverTitle: s.shareCoverTitle || `${b.navTitle || t.studioName || '工作室'} · 商业咨询主页`,
      shareCoverDesc: s.shareCoverDesc || b.philosophy || '',
      homeModules: {
        companyIntro: s.homeModules ? s.homeModules.companyIntro !== false : true,
        featuredProducts: s.homeModules ? s.homeModules.featuredProducts !== false : true,
        brandHonors: s.homeModules ? s.homeModules.brandHonors !== false : true,
        serviceCompare: s.homeModules ? s.homeModules.serviceCompare !== false : true
      },
      honors: Array.isArray(s.honors) ? s.honors.slice() : ['高客单商业操盘认证导师机构', '年度行业实战陪跑标杆案例库'],
      compareRows: Array.isArray(s.compareRows) ? JSON.parse(JSON.stringify(s.compareRows)) : [
        { dim: '服务模式', normal: '纯录播听课，缺乏落地监督', ours: '1V1 深度问诊 + 12大板块陪跑交付' }
      ],
      tabConfig: {
        home: s.tabConfig ? s.tabConfig.home !== false : true,
        cases: s.tabConfig ? s.tabConfig.cases !== false : true,
        learn: s.tabConfig ? s.tabConfig.learn !== false : true,
        mine: s.tabConfig ? s.tabConfig.mine !== false : true
      },
      brandPatch: {
        navTitle: b.navTitle || t.studioName || '',
        brandName: b.brandName || '',
        brandSubtitle: b.brandSubtitle || 'PRIVATE CONSULTING STUDIO',
        mentorName: b.mentorName || t.mentorName || '',
        mentorTitle: b.mentorTitle || '',
        wechat: b.wechat || '',
        phone: b.phone || '',
        mission: b.mission || '',
        vision: b.vision || '',
        philosophy: b.philosophy || ''
      },
      brochurePatch: {
        title: br.title || '',
        greeting: br.greeting || ''
      },
      mineConfig: {
        welcomeTitle: (s.mineConfig && s.mineConfig.welcomeTitle) || '尊享学员中心',
        memberTag: (s.mineConfig && s.mineConfig.memberTag) || '高客单私董会员',
        memberSubtext: (s.mineConfig && s.mineConfig.memberSubtext) || '随时查看您的陪跑进度与专属资料',
        showQuickEntries: s.mineConfig ? s.mineConfig.showQuickEntries !== false : true,
        showAdvisorCard: s.mineConfig ? s.mineConfig.showAdvisorCard !== false : true,
        showToolsCard: s.mineConfig ? s.mineConfig.showToolsCard !== false : true,
        showSharePreview: s.mineConfig ? s.mineConfig.showSharePreview !== false : true,
        serviceHotlineLabel: (s.mineConfig && s.mineConfig.serviceHotlineLabel) || '工作日 09:30 - 21:00 顾问团队在线响应'
      }
    };
    return state.acqSiteDraft;
  }

  const SITE_THEMES = [
    { key: 'gold_luxury', name: '黑金私董', desc: '暖象牙底配香槟金与深棕卡，高客单咨询经典质感', swatches: ['#F8F6F2', '#211B17', '#9A6B3B'] },
    { key: 'ivory_minimal', name: '静奢画廊', desc: '纯白画廊级留白与炭黑排版，克制利落的高净值审美', swatches: ['#FFFFFF', '#171717', '#6E5840'] },
    { key: 'obsidian_pro', name: '极夜黑钻', desc: '深邃黑曜石界面配鎏金细线，私密黑卡与闭门俱乐部首选', swatches: ['#13110F', '#DFB676', '#332B23'] },
    { key: 'celadon_atelier', name: '青黛书院', desc: '清雅青瓷底配深黛绿与暖金，财税、法律与东方美学首选', swatches: ['#F3F6F4', '#142B25', '#225447'] }
  ];

  const HOME_SECTIONS = [
    { key: 'hero', title: '品牌头图与名片卡', sub: 'Logo · 大标题 · 主理人 · CTA', toggleKey: null },
    { key: 'companyIntro', title: '机构介绍', sub: '使命 · 愿景 · 核心理念', toggleKey: 'companyIntro' },
    { key: 'featuredProducts', title: '精选服务产品', sub: '同步上架且公开发售产品', toggleKey: 'featuredProducts' },
    { key: 'brandHonors', title: '品牌荣誉背书', sub: '权威资质与标杆认证', toggleKey: 'brandHonors' },
    { key: 'serviceCompare', title: '服务对比矩阵', sub: '服务前 vs 服务后跃迁对比', toggleKey: 'serviceCompare' },
    { key: 'brochure', title: '电子宣传单入口', sub: '直达电子名片与一键转发', toggleKey: null }
  ];

  const MINE_SECTIONS = [
    { key: 'mineHero', title: '会员身份头卡', sub: '身份标签 · 课程与圈子数据', toggleKey: null },
    { key: 'mineQuick', title: '快捷服务入口', sub: '交付空间 · 课程 · 圈子 · 预约', toggleKey: 'showQuickEntries' },
    { key: 'mineAdvisor', title: '专属顾问与名片', sub: '主理人介绍 · 微信与电话直连', toggleKey: 'showAdvisorCard' },
    { key: 'mineTools', title: '常用功能与转发卡', sub: '功能菜单 · 微信分享卡片预览', toggleKey: 'showToolsCard' }
  ];

  function pvSvg(name) {
    const icons = {
      home: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>',
      cases: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 14.8 8.6 21 9.5l-4.5 4.4 1.1 6.2L12 17.2 6.4 20.1l1.1-6.2L3 9.5l6.2-.9L12 3z"/></svg>',
      learn: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
      mine: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.6-3.8 5-5.5 8-5.5s6.4 1.7 8 5.5"/></svg>',
      crest: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.4 5.2L20 8l-4 4 .9 5.6L12 15l-4.9 2.6.9-5.6-4-4 5.6-.8L12 2z"/></svg>',
      laurel: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="5"/><path d="M8.5 13.5 7 21l5-2.5L17 21l-1.5-7.5"/></svg>',
      compass: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5"/></svg>',
      circle: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
      calendar: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
      chat: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
      phone: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
      share: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>',
      info: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
      switchUser: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg>'
    };
    return icons[name] || '';
  }

  function wrapPreviewSection(secKey, label, isSelected, innerHtml) {
    return `
      <div class="pv-section ${isSelected ? 'selected' : ''}" data-sec="${secKey}">
        ${isSelected ? `<span class="pv-sel-tag">${label}</span>` : ''}
        ${innerHtml}
      </div>
    `;
  }

  function renderPhonePreviewHtml(draft, ctx) {
    const { state, escapeHtml } = ctx;
    const bp = draft.brandPatch;
    const hm = draft.homeModules;
    const subTab = state.acqSiteSubTab || 'home';
    const selSec = state.acqSiteSelectedSection || 'hero';
    const onlinePublicProducts = (state.studioData.products || []).filter(p => p.status === 'online' && p.isPublic);
    const approvedCases = (state.studioData.cases || []).filter(c => c.status === 'approved' && c.featuredOnSite);
    const activeCircles = (state.studioData.circles || []).filter(c => c.status === 'active');

    let bodyHtml = '';
    if (subTab === 'home') {
      if (!draft.enabled) {
        bodyHtml = `
          <div class="pv-card" style="text-align:center;padding:42px 18px;">
            <div style="font-size:14px;font-weight:700;margin-bottom:6px;">首页展示已关闭</div>
            <div style="font-size:11.5px;color:var(--pv-muted);line-height:1.6;">可在左侧结构栏或右侧属性面板重新开启「启用首页」。</div>
          </div>
        `;
      } else {
        const heroInner = `
          <div class="pv-hero">
            <div class="pv-monogram">${pvSvg('crest')}</div>
            <div class="pv-hero-title">${escapeHtml(bp.brandName || draft.navTitle || '咨询工作室')}</div>
            <div class="pv-hero-sub">${escapeHtml(bp.brandSubtitle || 'PRIVATE CONSULTING STUDIO')}</div>
            <div class="pv-hero-mentor">主理导师 · ${escapeHtml(bp.mentorName || '首席顾问')}${bp.mentorTitle ? ` ｜ ${escapeHtml(bp.mentorTitle)}` : ''}</div>
            <div class="pv-hero-cta">预约 1V1 商业诊断</div>
          </div>
        `;
        bodyHtml += wrapPreviewSection('hero', '品牌头图', selSec === 'hero', heroInner);

        if (hm.companyIntro) {
          const introInner = `
            <div class="pv-card">
              <div class="pv-sec-heading"><span>机构介绍</span></div>
              <div class="pv-value-row">
                <div class="pv-value-lbl"><span class="pv-bar-mark"></span>使命</div>
                <div class="pv-value-txt">${escapeHtml(bp.mission || '让每个商业体构建高溢价交付闭环')}</div>
              </div>
              <div class="pv-value-row">
                <div class="pv-value-lbl"><span class="pv-bar-mark"></span>愿景</div>
                <div class="pv-value-txt">${escapeHtml(bp.vision || '成为细分行业最受信任的咨询工作室')}</div>
              </div>
              <div class="pv-value-row">
                <div class="pv-value-lbl"><span class="pv-bar-mark"></span>理念</div>
                <div class="pv-value-txt">${escapeHtml(bp.philosophy || '所有行业都值得用奢侈品思维重做一遍')}</div>
              </div>
            </div>
          `;
          bodyHtml += wrapPreviewSection('companyIntro', '机构介绍', selSec === 'companyIntro', introInner);
        }

        if (hm.featuredProducts) {
          const prodInner = `
            <div class="pv-card">
              <div class="pv-sec-heading"><span>精选产品</span><span style="font-size:11px;color:var(--pv-muted);font-weight:500;">共 ${onlinePublicProducts.length} 款</span></div>
              ${onlinePublicProducts.slice(0, 3).map(p => `
                <div class="pv-product-item">
                  <div class="pv-prod-tile">${escapeHtml((p.name || '课').slice(0, 1))}</div>
                  <div style="flex:1;min-width:0;">
                    <div style="font-size:12.5px;font-weight:700;color:var(--pv-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(p.name)}</div>
                    <div style="font-size:11px;color:var(--pv-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${escapeHtml(p.summary || p.category || '高客单标准交付服务')}</div>
                  </div>
                  <div style="text-align:right;flex-shrink:0;">
                    <div class="pv-prod-price">¥${Number(p.price || 0).toLocaleString()}</div>
                    <div style="font-size:10px;color:var(--pv-muted);margin-top:2px;">查看详情 ›</div>
                  </div>
                </div>
              `).join('') || '<div style="font-size:11.5px;color:var(--pv-muted);">暂无上架且公开发售的产品</div>'}
            </div>
          `;
          bodyHtml += wrapPreviewSection('featuredProducts', '精选产品', selSec === 'featuredProducts', prodInner);
        }

        if (hm.brandHonors) {
          const honorInner = `
            <div class="pv-card">
              <div class="pv-sec-heading"><span>品牌荣誉</span></div>
              ${(draft.honors || []).map(h => `
                <div class="pv-honor-row">
                  <span style="color:var(--pv-accent);margin-top:1px;flex-shrink:0;">${pvSvg('laurel')}</span>
                  <span>${escapeHtml(h)}</span>
                </div>
              `).join('') || '<div style="font-size:11.5px;color:var(--pv-muted);">暂未添加荣誉资质</div>'}
            </div>
          `;
          bodyHtml += wrapPreviewSection('brandHonors', '品牌荣誉', selSec === 'brandHonors', honorInner);
        }

        if (hm.serviceCompare) {
          const rows = draft.compareRows || [];
          const cmpInner = `
            <div class="pv-card">
              <div class="pv-sec-heading"><span>服务对比</span></div>
              <div class="pv-compare-wrap">
                <div class="pv-cmp-before">
                  <div style="font-weight:700;font-size:12px;margin-bottom:6px;color:var(--pv-muted);">传统做法</div>
                  ${rows.map(r => `<div style="margin-top:5px;line-height:1.4;">• ${escapeHtml(r.normal)}</div>`).join('')}
                </div>
                <div class="pv-cmp-after">
                  <div style="font-weight:700;font-size:12px;margin-bottom:6px;color:var(--pv-dark-accent);">本工作室全案交付</div>
                  ${rows.map(r => `<div style="margin-top:5px;line-height:1.4;">✦ ${escapeHtml(r.ours)}</div>`).join('')}
                </div>
              </div>
            </div>
          `;
          bodyHtml += wrapPreviewSection('serviceCompare', '服务对比', selSec === 'serviceCompare', cmpInner);
        }

        const broInner = `
          <div class="pv-brochure-banner">
            <div style="min-width:0;flex:1;">
              <div style="font-size:10px;color:var(--pv-dark-accent);letter-spacing:0.6px;">工作室电子名片</div>
              <div style="font-size:13px;font-weight:700;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(draft.brochurePatch.title || `${draft.navTitle} · 简介宣传单`)}</div>
              <div style="font-size:10.5px;opacity:0.78;margin-top:2px;">微信 ${escapeHtml(bp.wechat || '-')} ｜ ${escapeHtml(bp.phone || '-')}</div>
            </div>
            <div style="font-size:11px;padding:5px 11px;border-radius:999px;border:1px solid var(--pv-dark-accent);color:var(--pv-dark-accent);flex-shrink:0;">查看名片 ›</div>
          </div>
        `;
        bodyHtml += wrapPreviewSection('brochure', '电子宣传单', selSec === 'brochure', broInner);
      }
    } else if (subTab === 'cases') {
      bodyHtml = `
        <div style="font-size:14px;font-weight:700;margin-bottom:10px;color:var(--pv-ink);">实战战果案例 (${approvedCases.length})</div>
        ${approvedCases.map(c => `
          <div class="pv-card" style="margin-bottom:10px;">
            <div style="font-size:13px;font-weight:700;color:var(--pv-ink);">${escapeHtml(c.title)}</div>
            <div style="font-size:11px;color:var(--pv-accent);font-weight:600;margin:4px 0;">${escapeHtml(c.nickname)}${c.metricHighlight ? ` ｜ ${escapeHtml(c.metricHighlight)}` : ''}</div>
            <div style="font-size:11.5px;color:var(--pv-muted);line-height:1.55;">${escapeHtml((c.content || '').slice(0, 76))}...</div>
          </div>
        `).join('') || '<div class="pv-card" style="color:var(--pv-muted);text-align:center;padding:24px;">暂未勾选在官网展示的案例</div>'}
      `;
    } else if (subTab === 'learn') {
      bodyHtml = `
        <div style="font-size:14px;font-weight:700;margin-bottom:10px;color:var(--pv-ink);">课程中心 (${onlinePublicProducts.length})</div>
        ${onlinePublicProducts.map(p => `
          <div class="pv-card" style="margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="font-size:13px;">${escapeHtml(p.name)}</strong>
              <span class="pv-prod-price">¥${Number(p.price || 0).toLocaleString()}</span>
            </div>
            <div style="font-size:11px;color:var(--pv-muted);margin-top:4px;line-height:1.5;">${escapeHtml((p.summary || '').slice(0, 56))}</div>
          </div>
        `).join('') || '<div class="pv-card" style="color:var(--pv-muted);">暂无上架产品</div>'}
        <div style="font-size:14px;font-weight:700;margin:12px 0 8px;color:var(--pv-ink);">私域交流圈 (${activeCircles.length})</div>
        ${activeCircles.map(c => `
          <div class="pv-card" style="margin-bottom:8px;">
            <div style="font-size:13px;font-weight:700;">${escapeHtml(c.name)}</div>
            <div style="font-size:11px;color:var(--pv-muted);margin-top:3px;">${Number(c.memberCount || 0)} 位成员 · ${Number(c.postCount || (c.posts || []).length)} 条动态</div>
          </div>
        `).join('')}
      `;
    } else {
      const mc = draft.mineConfig || {};
      const selMine = state.acqSiteSelectedMineSection || 'mineHero';
      const mineHeroInner = `
        <div class="pv-mine-hero">
          <div class="pv-mine-user-row">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
              <div class="pv-mine-avatar">${pvSvg('mine')}</div>
              <div style="min-width:0;">
                <div style="display:flex;align-items:center;flex-wrap:wrap;">
                  <strong style="font-size:14.5px;color:var(--pv-dark-ink);">${escapeHtml(mc.welcomeTitle || '尊享学员中心')}</strong>
                  <span class="pv-mine-tier">${escapeHtml(mc.memberTag || '私董会员')}</span>
                </div>
                <div style="font-size:11px;opacity:0.78;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(mc.memberSubtext || '随时查看您的陪跑进度与专属资料')}</div>
              </div>
            </div>
            <span style="font-size:11px;color:var(--pv-dark-accent);flex-shrink:0;">登录 / 切换 ›</span>
          </div>
          <div class="pv-mine-stats">
            <div><div class="pv-mine-stat-num">${onlinePublicProducts.length}</div><div class="pv-mine-stat-lbl">在售课程产品</div></div>
            <div><div class="pv-mine-stat-num">12</div><div class="pv-mine-stat-lbl">陪跑交付板块</div></div>
            <div><div class="pv-mine-stat-num">${activeCircles.length}</div><div class="pv-mine-stat-lbl">私域交流圈</div></div>
          </div>
        </div>
      `;
      bodyHtml += wrapPreviewSection('mineHero', '会员头卡', selMine === 'mineHero', mineHeroInner);

      if (mc.showQuickEntries !== false) {
        const quickInner = `
          <div class="pv-card">
            <div class="pv-mine-quick-grid">
              <div class="pv-quick-item"><div class="pv-quick-icon">${pvSvg('compass')}</div><span>交付空间</span></div>
              <div class="pv-quick-item"><div class="pv-quick-icon">${pvSvg('learn')}</div><span>我的课程</span></div>
              <div class="pv-quick-item"><div class="pv-quick-icon">${pvSvg('circle')}</div><span>私域圈子</span></div>
              <div class="pv-quick-item"><div class="pv-quick-icon">${pvSvg('calendar')}</div><span>预约诊断</span></div>
            </div>
          </div>
        `;
        bodyHtml += wrapPreviewSection('mineQuick', '快捷入口', selMine === 'mineQuick', quickInner);
      }

      if (mc.showAdvisorCard !== false) {
        const advisorInner = `
          <div class="pv-card">
            <div class="pv-mine-advisor-top">
              <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
                <div class="pv-prod-tile" style="border-radius:50%;">${escapeHtml((bp.mentorName || draft.navTitle || '顾').slice(0, 1))}</div>
                <div style="min-width:0;">
                  <div style="font-size:13px;font-weight:700;color:var(--pv-ink);">${escapeHtml(bp.mentorName || '首席顾问')} <span style="font-size:10.5px;color:var(--pv-accent);font-weight:600;margin-left:4px;">主理人</span></div>
                  <div style="font-size:11px;color:var(--pv-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${escapeHtml(bp.mentorTitle || draft.navTitle || '商业咨询工作室')}</div>
                </div>
              </div>
              <span style="font-size:11px;color:var(--pv-accent);font-weight:600;flex-shrink:0;">电子名片 ›</span>
            </div>
            <div class="pv-mine-quote">${escapeHtml(draft.brochurePatch.greeting || '欢迎对接 1V1 商业诊断与深度陪跑。')}</div>
            <div class="pv-mine-contact-row">
              <div class="pv-contact-btn">${pvSvg('chat')}<span>微信：${escapeHtml(bp.wechat || '未设置')}</span></div>
              <div class="pv-contact-btn">${pvSvg('phone')}<span>致电：${escapeHtml(bp.phone || '未设置')}</span></div>
            </div>
            <div style="font-size:10.5px;color:var(--pv-muted);margin-top:8px;text-align:center;">${escapeHtml(mc.serviceHotlineLabel || '工作日 09:30 - 21:00 在线响应')}</div>
          </div>
        `;
        bodyHtml += wrapPreviewSection('mineAdvisor', '专属顾问', selMine === 'mineAdvisor', advisorInner);
      }

      if (mc.showToolsCard !== false) {
        const toolsInner = `
          <div class="pv-card">
            <div class="pv-sec-heading"><span>常用功能与转发</span></div>
            <div class="pv-mine-menu-row">
              <span style="display:inline-flex;align-items:center;gap:8px;"><span style="color:var(--pv-accent);">${pvSvg('share')}</span>推荐工作室给好友</span>
              <span style="font-size:11px;color:var(--pv-muted);">转发名片 ›</span>
            </div>
            <div class="pv-mine-menu-row">
              <span style="display:inline-flex;align-items:center;gap:8px;"><span style="color:var(--pv-accent);">${pvSvg('info')}</span>关于 ${escapeHtml(draft.navTitle || '本工作室')}</span>
              <span style="font-size:11px;color:var(--pv-muted);">机构简介 ›</span>
            </div>
            <div class="pv-mine-menu-row">
              <span style="display:inline-flex;align-items:center;gap:8px;"><span style="color:var(--pv-accent);">${pvSvg('switchUser')}</span>切换身份 / 助教工作台</span>
              <span style="font-size:11px;color:var(--pv-muted);">前往登录 ›</span>
            </div>
            ${mc.showSharePreview !== false ? `
              <div class="pv-wx-share-card">
                <div style="padding:9px 11px;">
                  <div style="font-size:10px;color:var(--pv-accent);font-weight:700;">微信转发卡片预览</div>
                  <div style="font-size:12.5px;font-weight:700;color:var(--pv-ink);margin-top:3px;">${escapeHtml(draft.shareCoverTitle)}</div>
                  <div style="font-size:11px;color:var(--pv-muted);margin-top:2px;line-height:1.45;">${escapeHtml(draft.shareCoverDesc)}</div>
                </div>
                <div style="background:var(--pv-dark-bg);color:var(--pv-dark-accent);padding:7px 11px;font-size:10.5px;display:flex;justify-content:space-between;align-items:center;">
                  <span>小程序 · ${escapeHtml(draft.navTitle || '咨询工作室')}</span>
                  <span>点击进入 ›</span>
                </div>
              </div>
            ` : ''}
          </div>
        `;
        bodyHtml += wrapPreviewSection('mineTools', '常用功能', selMine === 'mineTools', toolsInner);
      }
    }

    return `
      <div class="phone-shell">
        <div class="phone-viewport theme-${escapeHtml(draft.activeTheme)}">
          <div class="pv-wx-header">
            <div class="pv-status-row">
              <span>9:41</span>
              <span style="font-size:10px;opacity:0.75;">5G · 100%</span>
            </div>
            <div class="pv-nav-row">
              <span></span>
              <div class="pv-nav-title">${escapeHtml(draft.navTitle || '我的官网')}</div>
              <div class="pv-wx-capsule"><span>•••</span><span style="opacity:0.35;">|</span><span>◉</span></div>
            </div>
          </div>
          <div class="pv-scroll-body">${bodyHtml}</div>
          <div class="pv-tabbar">
            <button type="button" class="pv-tab-btn ${subTab === 'home' ? 'active' : ''}" data-pvtab="home">${pvSvg('home')}<span>首页</span></button>
            <button type="button" class="pv-tab-btn ${subTab === 'cases' ? 'active' : ''}" data-pvtab="cases">${pvSvg('cases')}<span>案例</span></button>
            <button type="button" class="pv-tab-btn ${subTab === 'learn' ? 'active' : ''}" data-pvtab="learn">${pvSvg('learn')}<span>学习</span></button>
            <button type="button" class="pv-tab-btn ${subTab === 'mine' ? 'active' : ''}" data-pvtab="mine">${pvSvg('mine')}<span>我的</span></button>
          </div>
        </div>
      </div>
    `;
  }

  // ==================== 1. 展示：官网装修（3栏可视化工作台） ====================
  function renderSiteView(container, ctx) {
    const { state, API, escapeHtml, showToast, copyText, openModal, closeModal } = ctx;
    const draft = ensureSiteDraft(state);
    const tid = ctx.getActiveTenantId();
    const onlinePublicCount = (state.studioData.products || []).filter(p => p.status === 'online' && p.isPublic).length;
    const featuredCases = (state.studioData.cases || []).filter(c => c.status === 'approved');
    const selSec = state.acqSiteSelectedSection || 'hero';

    // 1) 左侧结构轨 / 主题轨
    let railHtml = '';
    if (state.acqSiteTopTab === 'skin') {
      railHtml = `
        <div class="site-rail-head"><span>品牌视觉主题</span><span style="font-size:11px;color:#8d6238;">4套可选</span></div>
        <div class="theme-swatch-list">
          ${SITE_THEMES.map(th => `
            <div class="theme-swatch-card ${draft.activeTheme === th.key ? 'active' : ''} js-pick-theme" data-theme="${th.key}">
              <div class="theme-swatch-bars">${th.swatches.map(c => `<span style="background:${c};"></span>`).join('')}</div>
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong style="font-size:13px;">${th.name}</strong>
                ${draft.activeTheme === th.key ? '<span style="font-size:11px;color:#8d6238;font-weight:700;">✓ 使用中</span>' : ''}
              </div>
              <div style="font-size:11px;color:#7a6f64;margin-top:3px;line-height:1.45;">${th.desc}</div>
            </div>
          `).join('')}
        </div>
      `;
    } else if (state.acqSiteSubTab === 'home') {
      railHtml = `
        <div class="site-rail-head">
          <span>首页模块结构</span>
          <label class="switch-toggle">
            <input type="checkbox" id="siteEnabled" ${draft.enabled ? 'checked' : ''} />
            <span class="switch-track"></span>
          </label>
        </div>
        <div class="layer-list">
          ${HOME_SECTIONS.map(sec => {
            const on = sec.toggleKey ? !!draft.homeModules[sec.toggleKey] : true;
            return `
              <div class="layer-item ${selSec === sec.key ? 'active' : ''} js-select-layer" data-sec="${sec.key}">
                <div class="layer-item-meta">
                  <div class="layer-item-title">${sec.title}</div>
                  <div class="layer-item-sub">${sec.sub}</div>
                </div>
                ${sec.toggleKey ? `
                  <label class="switch-toggle" onclick="event.stopPropagation();">
                    <input type="checkbox" class="js-layer-toggle" data-key="${sec.toggleKey}" ${on ? 'checked' : ''} />
                    <span class="switch-track"></span>
                  </label>
                ` : '<span style="font-size:11px;color:#a29688;">固定</span>'}
              </div>
            `;
          }).join('')}
        </div>
        <div style="margin-top:12px;font-size:11.5px;color:#7a6f64;line-height:1.5;background:#faf7f1;padding:9px 10px;border-radius:8px;">
          点击此处模块或直接点击中间手机画面，即可在右侧编辑该板块内容。
        </div>
      `;
    } else if (state.acqSiteSubTab === 'mine') {
      const selMine = state.acqSiteSelectedMineSection || 'mineHero';
      const mc = draft.mineConfig || {};
      railHtml = `
        <div class="site-rail-head"><span>「我的」页面结构</span><span style="font-size:11px;color:#8d6238;">4个板块</span></div>
        <div class="layer-list">
          ${MINE_SECTIONS.map(sec => {
            const on = sec.toggleKey ? mc[sec.toggleKey] !== false : true;
            return `
              <div class="layer-item ${selMine === sec.key ? 'active' : ''} js-select-mine-layer" data-sec="${sec.key}">
                <div class="layer-item-meta">
                  <div class="layer-item-title">${sec.title}</div>
                  <div class="layer-item-sub">${sec.sub}</div>
                </div>
                ${sec.toggleKey ? `
                  <label class="switch-toggle" onclick="event.stopPropagation();">
                    <input type="checkbox" class="js-mine-toggle" data-key="${sec.toggleKey}" ${on ? 'checked' : ''} />
                    <span class="switch-track"></span>
                  </label>
                ` : '<span style="font-size:11px;color:#a29688;">固定</span>'}
              </div>
            `;
          }).join('')}
        </div>
        <div style="margin-top:12px;font-size:11.5px;color:#7a6f64;line-height:1.5;background:#faf7f1;padding:9px 10px;border-radius:8px;">
          点击此处模块或中间「我的」手机预览，即可在右侧定制会员卡、快捷入口、顾问名片与转发封面。
        </div>
      `;
    } else {
      const subTitles = { cases: '案例频道', learn: '学习频道' };
      railHtml = `
        <div class="site-rail-head"><span>${subTitles[state.acqSiteSubTab] || '频道说明'}</span></div>
        <div style="font-size:12px;color:#5c5249;line-height:1.65;">
          当前正在预览手机端「<strong>${subTitles[state.acqSiteSubTab] || ''}</strong>」频道，可在右侧面板直接调整展示规则或跳转对应业务库。
        </div>
      `;
    }

    // 2) 右侧聚焦属性检查器
    let inspHtml = '';
    if (state.acqSiteTopTab === 'skin') {
      const curTheme = SITE_THEMES.find(t => t.key === draft.activeTheme) || SITE_THEMES[0];
      inspHtml = `
        <div class="site-insp-header">
          <div>
            <strong style="font-size:15px;">当前主题：${curTheme.name}</strong>
            <div style="font-size:12px;color:#7a6f64;margin-top:2px;">即时作用于小程序首页、案例与名片页</div>
          </div>
        </div>
        <div style="display:flex;gap:8px;margin-bottom:14px;">
          ${curTheme.swatches.map(c => `<div style="flex:1;height:42px;border-radius:10px;background:${c};border:1px solid rgba(0,0,0,0.08);"></div>`).join('')}
        </div>
        <div style="font-size:12.5px;color:#2e2722;line-height:1.7;margin-bottom:16px;">${curTheme.desc}</div>
        <div class="form-group">
          <label class="form-label">微信转发封面主标题</label>
          <input id="inspShareTitle" class="form-control" value="${escapeHtml(draft.shareCoverTitle)}" />
        </div>
        <div class="form-group">
          <label class="form-label">微信转发推荐摘要</label>
          <textarea id="inspShareDesc" class="form-control">${escapeHtml(draft.shareCoverDesc)}</textarea>
        </div>
      `;
    } else if (state.acqSiteSubTab === 'home') {
      if (selSec === 'hero') {
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">品牌头图与名片卡</strong>
            <span class="badge badge-gold">首屏核心</span>
          </div>
          <div class="form-group"><label class="form-label">导航标题 / 工作室名称 *</label><input id="siteNavTitle" class="form-control" value="${escapeHtml(draft.navTitle)}" /></div>
          <div class="form-group"><label class="form-label">首页主标题（支持留白间距）</label><input id="siteBigName" class="form-control" value="${escapeHtml(draft.brandPatch.brandName)}" /></div>
          <div class="form-group"><label class="form-label">英文副标 (Subtitle)</label><input id="siteSubTitle" class="form-control" value="${escapeHtml(draft.brandPatch.brandSubtitle)}" /></div>
          <div class="two-col-grid">
            <div class="form-group"><label class="form-label">首席导师姓名 *</label><input id="siteMentor" class="form-control" value="${escapeHtml(draft.brandPatch.mentorName)}" /></div>
            <div class="form-group"><label class="form-label">导师头衔描述</label><input id="siteMentorTitle" class="form-control" value="${escapeHtml(draft.brandPatch.mentorTitle)}" /></div>
            <div class="form-group"><label class="form-label">咨询微信</label><input id="siteWechat" class="form-control" value="${escapeHtml(draft.brandPatch.wechat)}" /></div>
            <div class="form-group"><label class="form-label">咨询热线</label><input id="sitePhone" class="form-control" value="${escapeHtml(draft.brandPatch.phone)}" /></div>
          </div>
        `;
      } else if (selSec === 'companyIntro') {
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">机构介绍（使命 / 愿景 / 理念）</strong>
            <label class="switch-toggle"><input type="checkbox" class="js-insp-toggle" data-key="companyIntro" ${draft.homeModules.companyIntro ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          <div class="form-group"><label class="form-label">品牌使命 (Mission)</label><textarea id="siteMission" class="form-control" style="min-height:66px;">${escapeHtml(draft.brandPatch.mission)}</textarea></div>
          <div class="form-group"><label class="form-label">品牌愿景 (Vision)</label><textarea id="siteVision" class="form-control" style="min-height:66px;">${escapeHtml(draft.brandPatch.vision)}</textarea></div>
          <div class="form-group"><label class="form-label">核心理念 (Philosophy)</label><textarea id="sitePhil" class="form-control" style="min-height:66px;">${escapeHtml(draft.brandPatch.philosophy)}</textarea></div>
        `;
      } else if (selSec === 'featuredProducts') {
        const prods = (state.studioData.products || []).filter(p => p.status === 'online' && p.isPublic);
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">精选服务产品</strong>
            <label class="switch-toggle"><input type="checkbox" class="js-insp-toggle" data-key="featuredProducts" ${draft.homeModules.featuredProducts ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          <div style="font-size:12.5px;color:#5c5249;line-height:1.65;margin-bottom:14px;">
            此处自动同步「服务 → 产品管理」中状态为 <strong>已上架 + 公开发售</strong> 的产品（当前 ${onlinePublicCount} 款）。
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
            ${prods.map(p => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:9px 11px;background:#faf7f1;border-radius:8px;font-size:12.5px;">
                <strong>${escapeHtml(p.name)}</strong>
                <span style="color:#8d6238;font-weight:700;">¥${Number(p.price || 0).toLocaleString()}</span>
              </div>
            `).join('') || '<div style="color:#999;font-size:12px;">暂无公开发售的上架产品</div>'}
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="btnJumpProducts" style="width:100%;">前往「服务 → 产品管理」编辑产品 ›</button>
        `;
      } else if (selSec === 'brandHonors') {
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">品牌荣誉背书</strong>
            <label class="switch-toggle"><input type="checkbox" class="js-insp-toggle" data-key="brandHonors" ${draft.homeModules.brandHonors ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          <div id="honorsListWrap">
            ${(draft.honors || []).map((h, idx) => `
              <div style="display:flex;gap:6px;align-items:center;margin-bottom:8px;">
                <input class="form-control js-honor-row" data-idx="${idx}" value="${escapeHtml(h)}" style="padding:7px 10px;font-size:13px;" />
                <button type="button" class="mini-icon-btn js-honor-del" data-idx="${idx}" title="删除">✕</button>
              </div>
            `).join('')}
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="btnAddHonor">+ 添加一条荣誉背书</button>
        `;
      } else if (selSec === 'serviceCompare') {
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">服务对比矩阵</strong>
            <label class="switch-toggle"><input type="checkbox" class="js-insp-toggle" data-key="serviceCompare" ${draft.homeModules.serviceCompare ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          <div>
            ${(draft.compareRows || []).map((r, idx) => `
              <div class="compare-edit-card">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                  <input class="form-control js-cmp-dim" data-idx="${idx}" placeholder="对比维度" value="${escapeHtml(r.dim)}" style="font-weight:700;padding:5px 8px;font-size:12.5px;width:160px;" />
                  <button type="button" class="mini-icon-btn js-cmp-del" data-idx="${idx}">删除</button>
                </div>
                <input class="form-control js-cmp-norm" data-idx="${idx}" placeholder="传统方式痛点" value="${escapeHtml(r.normal)}" style="padding:6px 8px;font-size:12px;margin-bottom:6px;" />
                <input class="form-control js-cmp-ours" data-idx="${idx}" placeholder="本工作室交付方案" value="${escapeHtml(r.ours)}" style="padding:6px 8px;font-size:12px;" />
              </div>
            `).join('')}
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="btnAddCompare">+ 添加对比维度</button>
        `;
      } else {
        inspHtml = `
          <div class="site-insp-header"><strong style="font-size:15px;">电子宣传单与太阳码</strong></div>
          <div class="form-group"><label class="form-label">电子宣传单主标题</label><input id="siteDocTitle" class="form-control" value="${escapeHtml(draft.brochurePatch.title)}" /></div>
          <div class="form-group"><label class="form-label">欢迎导语</label><textarea id="siteDocGreet" class="form-control" style="min-height:70px;">${escapeHtml(draft.brochurePatch.greeting)}</textarea></div>
          <div style="background:#faf7f1;border:1px solid #e7dfd2;border-radius:10px;padding:12px;">
            <div style="font-size:12px;font-weight:700;margin-bottom:8px;">专属小程序入口与太阳码</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" id="btnInspWxacode">生成工作室太阳码</button>
              <button type="button" class="btn btn-outline btn-sm" id="btnSiteCopyHome">复制首页路径</button>
              <button type="button" class="btn btn-outline btn-sm" id="btnSiteCopyBrochure">复制名片路径</button>
            </div>
          </div>
        `;
      }
    } else if (state.acqSiteSubTab === 'cases') {
      inspHtml = `
        <div class="site-insp-header">
          <strong style="font-size:15px;">官网「案例」频道管理</strong>
          <button type="button" class="btn btn-outline btn-sm" id="btnJumpCases">去案例库 ›</button>
        </div>
        <div style="font-size:12px;color:#7a6f64;margin-bottom:10px;">开关已审核案例是否在官网公开展示：</div>
        ${featuredCases.length === 0 ? '<div style="color:#999;padding:18px;text-align:center;">暂无已审核案例</div>' : featuredCases.map(c => `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid #f0e8dc;">
            <div style="min-width:0;flex:1;">
              <div style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.title)}</div>
              <div style="font-size:11.5px;color:#7a6f64;">${escapeHtml(c.nickname)}</div>
            </div>
            <label class="switch-toggle">
              <input type="checkbox" class="js-site-case-feat" data-id="${escapeHtml(c.id)}" ${c.featuredOnSite ? 'checked' : ''} />
              <span class="switch-track"></span>
            </label>
          </div>
        `).join('')}
      `;
    } else if (state.acqSiteSubTab === 'learn') {
      const products = (state.studioData.products || []).filter(p => p.status === 'online');
      inspHtml = `
        <div class="site-insp-header"><strong style="font-size:15px;">官网「学习」频道同步</strong></div>
        <div style="font-size:12px;color:#7a6f64;margin-bottom:12px;">已上架的产品与活跃圈子自动同步至此频道：</div>
        ${products.map(p => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:9px 10px;background:#faf7f1;border-radius:8px;margin-bottom:8px;font-size:12.5px;">
            <strong>${escapeHtml(p.name)}</strong>
            <span style="color:#8d6238;">${(p.stages || []).length} 阶段</span>
          </div>
        `).join('') || '<div style="color:#999;">暂无上架产品</div>'}
        <button type="button" class="btn btn-outline btn-sm" id="btnJumpProducts" style="width:100%;margin-top:6px;">管理课程与产品 ›</button>
      `;
    } else {
      const selMine = state.acqSiteSelectedMineSection || 'mineHero';
      const mc = draft.mineConfig || {};
      if (selMine === 'mineHero') {
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">会员身份头卡</strong>
            <span class="badge badge-gold">个人中心首屏</span>
          </div>
          <div class="form-group"><label class="form-label">访客态默认标题</label><input id="mineWelcome" class="form-control" value="${escapeHtml(mc.welcomeTitle || '')}" placeholder="如：尊享学员中心" /></div>
          <div class="form-group"><label class="form-label">会员等级 / 身份徽标</label><input id="mineMemberTag" class="form-control" value="${escapeHtml(mc.memberTag || '')}" placeholder="如：高客单私董会员" /></div>
          <div class="form-group"><label class="form-label">身份引导副标题</label><textarea id="mineSubtext" class="form-control" style="min-height:66px;">${escapeHtml(mc.memberSubtext || '')}</textarea></div>
          <div style="font-size:12px;color:#7a6f64;background:#faf7f1;padding:10px;border-radius:8px;line-height:1.6;">
            卡片下方自动实时展示本工作室的在售课程数（${onlinePublicCount}）、12 大交付板块与活跃圈子数。
          </div>
        `;
      } else if (selMine === 'mineQuick') {
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">快捷服务入口</strong>
            <label class="switch-toggle"><input type="checkbox" class="js-mine-toggle" data-key="showQuickEntries" ${mc.showQuickEntries !== false ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          <div style="font-size:12.5px;color:#5c5249;margin-bottom:12px;line-height:1.6;">开启后，客户或学员进入「我的」可一键直达以下四个高频业务空间：</div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            <div style="padding:9px 11px;background:#faf7f1;border-radius:8px;font-size:12.5px;"><strong>1. 交付空间</strong> — 查看个人 1V1 陪跑进度与交付物</div>
            <div style="padding:9px 11px;background:#faf7f1;border-radius:8px;font-size:12.5px;"><strong>2. 我的课程</strong> — 学习已购买的课程与视频专栏</div>
            <div style="padding:9px 11px;background:#faf7f1;border-radius:8px;font-size:12.5px;"><strong>3. 私域圈子</strong> — 进入绑定产品的圈子提问打卡</div>
            <div style="padding:9px 11px;background:#faf7f1;border-radius:8px;font-size:12.5px;"><strong>4. 预约诊断</strong> — 填写联系方式发起 1V1 咨询预约</div>
          </div>
        `;
      } else if (selMine === 'mineAdvisor') {
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">专属顾问与名片直连</strong>
            <label class="switch-toggle"><input type="checkbox" class="js-mine-toggle" data-key="showAdvisorCard" ${mc.showAdvisorCard !== false ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          <div class="form-group"><label class="form-label">电子宣传单主标题</label><input id="siteDocTitle" class="form-control" value="${escapeHtml(draft.brochurePatch.title)}" /></div>
          <div class="form-group"><label class="form-label">顾问欢迎导语</label><textarea id="siteDocGreet" class="form-control" style="min-height:66px;">${escapeHtml(draft.brochurePatch.greeting)}</textarea></div>
          <div class="two-col-grid">
            <div class="form-group"><label class="form-label">咨询微信</label><input id="siteWechat" class="form-control" value="${escapeHtml(draft.brandPatch.wechat)}" /></div>
            <div class="form-group"><label class="form-label">咨询热线</label><input id="sitePhone" class="form-control" value="${escapeHtml(draft.brandPatch.phone)}" /></div>
          </div>
          <div class="form-group"><label class="form-label">服务时段提示</label><input id="mineHotline" class="form-control" value="${escapeHtml(mc.serviceHotlineLabel || '')}" /></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="btnInspWxacode">生成太阳码</button>
            <button type="button" class="btn btn-outline btn-sm" id="btnSiteCopyBrochure">复制电子名片路径</button>
          </div>
        `;
      } else {
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">常用功能与微信转发卡片</strong>
            <label class="switch-toggle"><input type="checkbox" class="js-mine-toggle" data-key="showToolsCard" ${mc.showToolsCard !== false ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:#faf7f1;border-radius:8px;margin-bottom:14px;">
            <span style="font-size:12.5px;font-weight:600;">显示微信转发卡片预览</span>
            <label class="switch-toggle"><input type="checkbox" class="js-mine-toggle" data-key="showSharePreview" ${mc.showSharePreview !== false ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          <div class="form-group"><label class="form-label">微信转发卡片主标题</label><input id="inspShareTitle" class="form-control" value="${escapeHtml(draft.shareCoverTitle)}" /></div>
          <div class="form-group"><label class="form-label">微信转发推荐摘要</label><textarea id="inspShareDesc" class="form-control" style="min-height:70px;">${escapeHtml(draft.shareCoverDesc)}</textarea></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="btnInspWxacode">生成太阳码</button>
            <button type="button" class="btn btn-outline btn-sm" id="btnSiteCopyHome">复制首页路径</button>
          </div>
        `;
      }
    }

    container.innerHTML = `
      <div class="site-studio-bar">
        <div class="site-bar-left">
          <div class="site-mode-switch" id="siteTopTabs">
            <button type="button" class="site-mode-btn ${state.acqSiteTopTab === 'content' ? 'active' : ''}" data-tab="content">内容装修</button>
            <button type="button" class="site-mode-btn ${state.acqSiteTopTab === 'skin' ? 'active' : ''}" data-tab="skin">视觉主题</button>
          </div>
          ${state.acqSiteTopTab === 'content' ? `
            <div class="site-page-tabs" id="siteSubTabs">
              <button type="button" class="site-page-tab ${state.acqSiteSubTab === 'home' ? 'active' : ''}" data-sub="home">首页</button>
              <button type="button" class="site-page-tab ${state.acqSiteSubTab === 'cases' ? 'active' : ''}" data-sub="cases">案例</button>
              <button type="button" class="site-page-tab ${state.acqSiteSubTab === 'learn' ? 'active' : ''}" data-sub="learn">学习</button>
              <button type="button" class="site-page-tab ${state.acqSiteSubTab === 'mine' ? 'active' : ''}" data-sub="mine">我的</button>
            </div>
          ` : ''}
        </div>
        <div class="site-bar-right">
          <button type="button" class="btn btn-outline btn-sm" id="btnSiteBarQr">小程序太阳码</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnShareCover">分享封面</button>
          <button type="button" class="btn btn-primary btn-sm" id="btnSaveSite">
            ${state.acqSiteDirty ? '<span class="dirty-dot" id="siteDirtyDot"></span>' : '<span class="dirty-dot hidden" id="siteDirtyDot"></span>'}保存并发布
          </button>
        </div>
      </div>

      <div class="site-studio-grid">
        <aside class="site-rail">${railHtml}</aside>
        <section class="site-stage">
          <div id="sitePhoneCanvas">${renderPhonePreviewHtml(draft, ctx)}</div>
        </section>
        <aside class="site-inspector">${inspHtml}</aside>
      </div>
    `;

    function bindPhoneInteractions() {
      const canvas = document.getElementById('sitePhoneCanvas');
      if (!canvas) return;
      canvas.querySelectorAll('.pv-section').forEach(secEl => {
        secEl.addEventListener('click', () => {
          state.acqSiteTopTab = 'content';
          const key = secEl.dataset.sec;
          if (state.acqSiteSubTab === 'mine' || String(key).startsWith('mine')) {
            state.acqSiteSubTab = 'mine';
            state.acqSiteSelectedMineSection = key;
          } else {
            state.acqSiteSubTab = 'home';
            state.acqSiteSelectedSection = key;
          }
          renderSiteView(container, ctx);
        });
      });
      canvas.querySelectorAll('.pv-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          state.acqSiteTopTab = 'content';
          state.acqSiteSubTab = btn.dataset.pvtab;
          renderSiteView(container, ctx);
        });
      });
    }

    function refreshCanvasOnly() {
      state.acqSiteDirty = true;
      const dot = document.getElementById('siteDirtyDot');
      if (dot) dot.classList.remove('hidden');
      const canvas = document.getElementById('sitePhoneCanvas');
      if (canvas) {
        canvas.innerHTML = renderPhonePreviewHtml(draft, ctx);
        bindPhoneInteractions();
      }
    }

    bindPhoneInteractions();

    container.querySelectorAll('#siteTopTabs .site-mode-btn').forEach(b => b.addEventListener('click', () => {
      state.acqSiteTopTab = b.dataset.tab;
      renderSiteView(container, ctx);
    }));
    container.querySelectorAll('#siteSubTabs .site-page-tab').forEach(b => b.addEventListener('click', () => {
      state.acqSiteSubTab = b.dataset.sub;
      renderSiteView(container, ctx);
    }));
    container.querySelectorAll('.js-pick-theme').forEach(card => card.addEventListener('click', () => {
      draft.activeTheme = card.dataset.theme;
      state.acqSiteDirty = true;
      renderSiteView(container, ctx);
    }));
    container.querySelectorAll('.js-select-layer').forEach(row => row.addEventListener('click', () => {
      state.acqSiteSelectedSection = row.dataset.sec;
      renderSiteView(container, ctx);
    }));
    container.querySelectorAll('.js-select-mine-layer').forEach(row => row.addEventListener('click', () => {
      state.acqSiteSelectedMineSection = row.dataset.sec;
      renderSiteView(container, ctx);
    }));
    container.querySelectorAll('.js-layer-toggle, .js-insp-toggle').forEach(chk => chk.addEventListener('change', () => {
      draft.homeModules[chk.dataset.key] = chk.checked;
      state.acqSiteDirty = true;
      renderSiteView(container, ctx);
    }));
    container.querySelectorAll('.js-mine-toggle').forEach(chk => chk.addEventListener('change', () => {
      draft.mineConfig[chk.dataset.key] = chk.checked;
      state.acqSiteDirty = true;
      renderSiteView(container, ctx);
    }));

    const siteEnabledEl = document.getElementById('siteEnabled');
    if (siteEnabledEl) siteEnabledEl.addEventListener('change', () => { draft.enabled = siteEnabledEl.checked; refreshCanvasOnly(); });

    const bindInsp = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', () => { fn(el); refreshCanvasOnly(); });
    };
    bindInsp('siteNavTitle', el => { draft.navTitle = el.value; draft.brandPatch.navTitle = el.value; });
    bindInsp('siteBigName', el => { draft.brandPatch.brandName = el.value; });
    bindInsp('siteSubTitle', el => { draft.brandPatch.brandSubtitle = el.value; });
    bindInsp('siteMentor', el => { draft.brandPatch.mentorName = el.value; });
    bindInsp('siteMentorTitle', el => { draft.brandPatch.mentorTitle = el.value; });
    bindInsp('siteWechat', el => { draft.brandPatch.wechat = el.value; });
    bindInsp('sitePhone', el => { draft.brandPatch.phone = el.value; });
    bindInsp('siteMission', el => { draft.brandPatch.mission = el.value; });
    bindInsp('siteVision', el => { draft.brandPatch.vision = el.value; });
    bindInsp('sitePhil', el => { draft.brandPatch.philosophy = el.value; });
    bindInsp('siteDocTitle', el => { draft.brochurePatch.title = el.value; });
    bindInsp('siteDocGreet', el => { draft.brochurePatch.greeting = el.value; });
    bindInsp('inspShareTitle', el => { draft.shareCoverTitle = el.value; });
    bindInsp('inspShareDesc', el => { draft.shareCoverDesc = el.value; });
    bindInsp('mineWelcome', el => { draft.mineConfig.welcomeTitle = el.value; });
    bindInsp('mineMemberTag', el => { draft.mineConfig.memberTag = el.value; });
    bindInsp('mineSubtext', el => { draft.mineConfig.memberSubtext = el.value; });
    bindInsp('mineHotline', el => { draft.mineConfig.serviceHotlineLabel = el.value; });

    container.querySelectorAll('.js-honor-row').forEach(inp => inp.addEventListener('input', () => {
      draft.honors[Number(inp.dataset.idx)] = inp.value;
      refreshCanvasOnly();
    }));
    container.querySelectorAll('.js-honor-del').forEach(b => b.addEventListener('click', () => {
      draft.honors.splice(Number(b.dataset.idx), 1);
      state.acqSiteDirty = true;
      renderSiteView(container, ctx);
    }));
    const addHonorBtn = document.getElementById('btnAddHonor');
    if (addHonorBtn) addHonorBtn.addEventListener('click', () => {
      draft.honors.push('新增行业标杆认证荣誉');
      state.acqSiteDirty = true;
      renderSiteView(container, ctx);
    });

    container.querySelectorAll('.js-cmp-dim').forEach(inp => inp.addEventListener('input', () => { draft.compareRows[Number(inp.dataset.idx)].dim = inp.value; refreshCanvasOnly(); }));
    container.querySelectorAll('.js-cmp-norm').forEach(inp => inp.addEventListener('input', () => { draft.compareRows[Number(inp.dataset.idx)].normal = inp.value; refreshCanvasOnly(); }));
    container.querySelectorAll('.js-cmp-ours').forEach(inp => inp.addEventListener('input', () => { draft.compareRows[Number(inp.dataset.idx)].ours = inp.value; refreshCanvasOnly(); }));
    container.querySelectorAll('.js-cmp-del').forEach(b => b.addEventListener('click', () => {
      draft.compareRows.splice(Number(b.dataset.idx), 1);
      state.acqSiteDirty = true;
      renderSiteView(container, ctx);
    }));
    const addCmpBtn = document.getElementById('btnAddCompare');
    if (addCmpBtn) addCmpBtn.addEventListener('click', () => {
      draft.compareRows.push({ dim: '新对比维度', normal: '传统做法痛点', ours: '本工作室高定交付' });
      state.acqSiteDirty = true;
      renderSiteView(container, ctx);
    });

    const jumpProd = document.getElementById('btnJumpProducts');
    if (jumpProd) jumpProd.addEventListener('click', () => { state.studioModule = 'service'; state.view = 'svc_products'; ctx.renderShell(); });
    const jumpCases = document.getElementById('btnJumpCases');
    if (jumpCases) jumpCases.addEventListener('click', () => { state.view = 'acq_cases_all'; ctx.renderShell(); });

    container.querySelectorAll('.js-site-case-feat').forEach(inp => inp.addEventListener('change', async () => {
      try {
        const res = await API.manageCase(tid, 'toggleFeatured', { id: inp.dataset.id });
        if (res && res.caseItem) upsertById(state.studioData.cases, res.caseItem);
        refreshCanvasOnly();
        showToast('官网案例展示状态已更新');
      } catch (err) { showToast(err.message); }
    }));

    const cpHome = document.getElementById('btnSiteCopyHome');
    if (cpHome) cpHome.addEventListener('click', () => copyText(`/pages/index/index?tenantId=${tid}`, '已复制门户首页路径'));
    const cpBro = document.getElementById('btnSiteCopyBrochure');
    if (cpBro) cpBro.addEventListener('click', () => copyText(`/pages/brochure/brochure?tenantId=${tid}`, '已复制电子名片路径'));
    document.getElementById('btnSiteBarQr').addEventListener('click', () => ctx.openTenantQrModal(tid, draft.navTitle));
    const inspQrBtn = document.getElementById('btnInspWxacode');
    if (inspQrBtn) inspQrBtn.addEventListener('click', () => ctx.openTenantQrModal(tid, draft.navTitle));

    document.getElementById('btnShareCover').addEventListener('click', () => {
      openModal(
        '分享封面设置',
        `
          <div class="form-group"><label class="form-label">微信转发卡片主标题</label><input id="scTitle" class="form-control" value="${escapeHtml(draft.shareCoverTitle)}" /></div>
          <div class="form-group"><label class="form-label">微信转发副标题 / 推荐语</label><textarea id="scDesc" class="form-control">${escapeHtml(draft.shareCoverDesc)}</textarea></div>
        `,
        '<button type="button" class="btn btn-outline" id="mCancel">取消</button><button type="button" class="btn btn-primary" id="mSaveSc">应用设置</button>'
      );
      document.getElementById('mCancel').addEventListener('click', closeModal);
      document.getElementById('mSaveSc').addEventListener('click', () => {
        draft.shareCoverTitle = document.getElementById('scTitle').value.trim();
        draft.shareCoverDesc = document.getElementById('scDesc').value.trim();
        closeModal();
        refreshCanvasOnly();
        showToast('已更新，点击「保存并发布」生效到云端');
      });
    });

    document.getElementById('btnSaveSite').addEventListener('click', async () => {
      try {
        const res = await API.saveSiteConfig(tid, {
          siteConfig: {
            enabled: draft.enabled,
            navTitle: draft.navTitle,
            activeTheme: draft.activeTheme,
            shareCoverTitle: draft.shareCoverTitle,
            shareCoverDesc: draft.shareCoverDesc,
            homeModules: draft.homeModules,
            honors: draft.honors.map(s => String(s || '').trim()).filter(Boolean),
            compareRows: draft.compareRows,
            tabConfig: draft.tabConfig,
            mineConfig: draft.mineConfig
          },
          brandPatch: draft.brandPatch,
          brochurePatch: draft.brochurePatch
        });
        if (res && res.ok) {
          state.studioData.siteConfig = res.siteConfig;
          state.studioData.brandConfig = res.brandConfig;
          state.studioData.brochureConfig = res.brochureConfig;
          if (res.tenant) state.studioData.tenant = res.tenant;
          state.acqSiteDraft = null;
          state.acqSiteDirty = false;
          ctx.renderShell();
          showToast('官网装修与品牌配置已保存并发布');
        }
      } catch (err) { showToast(err.message); }
    });
  }

  // ==================== 2. 引流品：问卷 & 测评 ====================
  function renderLeadMagnetView(kind, container, ctx) {
    const isEval = kind === 'evaluation';
    const { state, API, escapeHtml, showToast } = ctx;
    const allItems = (state.studioData.leadMagnets || []).filter(x => x.kind === kind);
    const searchVal = isEval ? state.acqEvalSearch : state.acqSurveySearch;
    const statusVal = isEval ? state.acqEvalStatus : state.acqSurveyStatus;
    const kw = (searchVal || '').trim().toLowerCase();

    const filtered = allItems.filter(it => {
      if (statusVal && it.status !== statusVal) return false;
      if (kw && !`${it.title} ${it.subType || ''} ${it.folder || ''}`.toLowerCase().includes(kw)) return false;
      return true;
    });

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h3 style="font-size:16px;">${isEval ? '引流品 · 测评' : '引流品 · 问卷'}</h3>
            <div style="font-size:12px;color:#7a6f64;">把${isEval ? '测评' : '问卷'}投到视频号 / 小红书 / 抖音，访客填完自动变成一条线索。</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btnNewLm">+ ${isEval ? '新建测评' : '新建问卷'}</button>
        </div>
        <div class="filter-bar" style="margin-bottom:0;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input id="lmSearch" class="form-control" style="width:210px;padding:6px 10px;font-size:13px;" placeholder="搜索${isEval ? '测评' : '问卷'}标题..." value="${escapeHtml(searchVal)}" />
            <select id="lmStatus" class="form-control" style="width:auto;padding:6px 10px;font-size:13px;">
              <option value="">发布状态：全部</option>
              <option value="published" ${statusVal === 'published' ? 'selected' : ''}>已发布</option>
              <option value="draft" ${statusVal === 'draft' ? 'selected' : ''}>草稿</option>
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="btnLmClear">清空</button>
          </div>
          <div style="font-size:12px;color:#7a6f64;">共 ${filtered.length} 个${isEval ? '测评' : '问卷'}</div>
        </div>
      </div>

      <div class="card">
        <table class="data-table">
          <thead><tr><th>${isEval ? '测评' : '问卷'}标题</th><th>类型 / 分组</th><th>题目数</th><th>提交 / 转化线索</th><th>发布状态</th><th>操作</th></tr></thead>
          <tbody>
            ${filtered.length === 0 ? `<tr><td colspan="6" style="text-align:center;color:#999;padding:34px;">暂无${isEval ? '测评' : '问卷'}，点击右上角创建</td></tr>` : filtered.map(it => `
              <tr>
                <td>
                  <strong>${escapeHtml(it.title)}</strong>
                  <div style="font-size:12px;color:#7a6f64;">${escapeHtml(it.description || '')}</div>
                </td>
                <td style="font-size:12px;"><span class="badge badge-gold">${escapeHtml(it.subType || '-')}</span><div style="color:#9a8f84;margin-top:3px;">${escapeHtml(it.folder || '默认分组')}</div></td>
                <td><strong>${(it.questions || []).length}</strong> 题</td>
                <td style="font-size:12px;">${Number(it.submitCount || 0)} 次提交 / <strong style="color:#8d6238;">${Number(it.leadCount || 0)} 线索</strong></td>
                <td>
                  <label class="switch-toggle">
                    <input type="checkbox" class="js-lm-toggle" data-id="${escapeHtml(it.id)}" ${it.status === 'published' ? 'checked' : ''} />
                    <span class="switch-track"></span>
                    <span>${it.status === 'published' ? '已发布' : '草稿'}</span>
                  </label>
                </td>
                <td style="white-space:nowrap;">
                  <button type="button" class="btn btn-primary btn-sm js-lm-dispatch" data-id="${escapeHtml(it.id)}">🔗 生成投放链接</button>
                  <button type="button" class="btn btn-outline btn-sm js-lm-edit" data-id="${escapeHtml(it.id)}">编辑题目</button>
                  ${ctx.canManageCurrentStudio() ? `<button type="button" class="btn btn-danger btn-sm js-lm-del" data-id="${escapeHtml(it.id)}">删除</button>` : ''}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('btnNewLm').addEventListener('click', () => openLeadMagnetModal(kind, null, ctx));
    document.getElementById('lmSearch').addEventListener('input', e => {
      if (isEval) state.acqEvalSearch = e.target.value; else state.acqSurveySearch = e.target.value;
      renderLeadMagnetView(kind, container, ctx);
    });
    document.getElementById('lmStatus').addEventListener('change', e => {
      if (isEval) state.acqEvalStatus = e.target.value; else state.acqSurveyStatus = e.target.value;
      renderLeadMagnetView(kind, container, ctx);
    });
    document.getElementById('btnLmClear').addEventListener('click', () => {
      if (isEval) { state.acqEvalSearch = ''; state.acqEvalStatus = ''; }
      else { state.acqSurveySearch = ''; state.acqSurveyStatus = ''; }
      renderLeadMagnetView(kind, container, ctx);
    });
    container.querySelectorAll('.js-lm-toggle').forEach(inp => inp.addEventListener('change', async () => {
      try {
        const res = await API.manageLeadMagnet(ctx.getActiveTenantId(), 'toggleStatus', { id: inp.dataset.id });
        if (res && res.item) upsertById(state.studioData.leadMagnets, res.item);
        renderLeadMagnetView(kind, container, ctx);
        showToast(res.item.status === 'published' ? '已发布' : '已转为草稿');
      } catch (err) { showToast(err.message); }
    }));
    container.querySelectorAll('.js-lm-edit').forEach(b => b.addEventListener('click', () => {
      const hit = allItems.find(x => x.id === b.dataset.id);
      if (hit) openLeadMagnetModal(kind, hit, ctx);
    }));
    container.querySelectorAll('.js-lm-dispatch').forEach(b => b.addEventListener('click', () => {
      const hit = allItems.find(x => x.id === b.dataset.id);
      if (hit) openLinkModal(null, ctx, { targetType: kind, targetId: hit.id, targetTitle: hit.title });
    }));
    container.querySelectorAll('.js-lm-del').forEach(b => b.addEventListener('click', async () => {
      const hit = allItems.find(x => x.id === b.dataset.id);
      if (!hit || !confirm(`确认删除「${hit.title}」吗？`)) return;
      try {
        await API.manageLeadMagnet(ctx.getActiveTenantId(), 'delete', { id: hit.id });
        state.studioData.leadMagnets = (state.studioData.leadMagnets || []).filter(x => x.id !== hit.id);
        renderLeadMagnetView(kind, container, ctx);
        showToast('已删除');
      } catch (err) { showToast(err.message); }
    }));
  }

  function openLeadMagnetModal(kind, existing, ctx) {
    const isEval = kind === 'evaluation';
    const isEdit = !!existing;
    const { state, API, escapeHtml, showToast, openModal, closeModal } = ctx;
    const draftQuestions = JSON.parse(JSON.stringify((existing && existing.questions) || [
      { id: 'Q-1', title: '您的行业与当前核心卡点是？', type: '填空', options: [] }
    ]));

    function paintQuestions() {
      const listEl = document.getElementById('lmQuestionList');
      if (!listEl) return;
      listEl.innerHTML = draftQuestions.map((q, idx) => `
        <div style="border:1px solid #e7dfd2;border-radius:8px;padding:10px;margin-bottom:8px;background:#faf7f1;">
          <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;">
            <span class="badge badge-gold">Q${idx + 1}</span>
            <input class="form-control js-q-title" data-idx="${idx}" value="${escapeHtml(q.title)}" placeholder="题目内容" style="flex:1;padding:6px 8px;font-size:13px;" />
            <select class="form-control js-q-type" data-idx="${idx}" style="width:95px;padding:6px 8px;font-size:12px;">
              ${['单选', '多选', '填空'].map(t => `<option value="${t}" ${q.type === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
            <button type="button" class="mini-icon-btn js-q-del" data-idx="${idx}">✕</button>
          </div>
          ${q.type !== '填空' ? `<input class="form-control js-q-opts" data-idx="${idx}" value="${escapeHtml((q.options || []).join('｜'))}" placeholder="选项用 | 或 ， 分隔，如：1万以下 | 1-5万 | 5万以上" style="padding:6px 8px;font-size:12px;" />` : ''}
        </div>
      `).join('');
      listEl.querySelectorAll('.js-q-title').forEach(inp => inp.addEventListener('input', () => { draftQuestions[Number(inp.dataset.idx)].title = inp.value; }));
      listEl.querySelectorAll('.js-q-type').forEach(sel => sel.addEventListener('change', () => { draftQuestions[Number(sel.dataset.idx)].type = sel.value; paintQuestions(); }));
      listEl.querySelectorAll('.js-q-opts').forEach(inp => inp.addEventListener('input', () => {
        draftQuestions[Number(inp.dataset.idx)].options = inp.value.split(/[|｜,，]/).map(s => s.trim()).filter(Boolean);
      }));
      listEl.querySelectorAll('.js-q-del').forEach(b => b.addEventListener('click', () => { draftQuestions.splice(Number(b.dataset.idx), 1); paintQuestions(); }));
    }

    openModal(
      isEdit ? `编辑${isEval ? '测评' : '问卷'} · ${existing.title}` : `新建${isEval ? '测评' : '问卷'}`,
      `
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">${isEval ? '测评' : '问卷'}标题 *</label><input id="lmTitle" class="form-control" value="${escapeHtml(isEdit ? existing.title : '')}" /></div>
          <div class="form-group"><label class="form-label">分类标签</label><input id="lmSubType" class="form-control" value="${escapeHtml(isEdit ? (existing.subType || '') : (isEval ? '商业诊断测评' : '线索采集问卷'))}" /></div>
          <div class="form-group"><label class="form-label">所属文件夹</label><input id="lmFolder" class="form-control" value="${escapeHtml(isEdit ? (existing.folder || '默认分组') : '公域投流')}" /></div>
          <div class="form-group"><label class="form-label">发布状态</label>
            <select id="lmSt" class="form-control">
              <option value="published" ${(!isEdit || existing.status === 'published') ? 'selected' : ''}>立即发布</option>
              <option value="draft" ${(isEdit && existing.status === 'draft') ? 'selected' : ''}>存为草稿</option>
            </select>
          </div>
        </div>
        <div class="form-group"><label class="form-label">导语说明</label><textarea id="lmDesc" class="form-control" style="min-height:60px;">${escapeHtml(isEdit ? (existing.description || '') : '')}</textarea></div>
        ${isEval ? `<div class="form-group"><label class="form-label">测评结论与分档规则</label><textarea id="lmRule" class="form-control" style="min-height:60px;">${escapeHtml(isEdit ? (existing.scoringRule || '') : '')}</textarea></div>` : ''}
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <strong style="font-size:13px;">题目列表 (${draftQuestions.length})</strong>
          <button type="button" class="btn btn-outline btn-sm" id="btnAddLmQ">+ 添加一题</button>
        </div>
        <div id="lmQuestionList" style="max-height:240px;overflow-y:auto;"></div>
      `,
      `<button type="button" class="btn btn-outline" id="mCancel">取消</button><button type="button" class="btn btn-primary" id="mSaveLm">保存</button>`
    );
    paintQuestions();
    document.getElementById('btnAddLmQ').addEventListener('click', () => {
      draftQuestions.push({ id: 'Q-' + Date.now().toString(36), title: `第 ${draftQuestions.length + 1} 题`, type: '单选', options: ['选项A', '选项B'] });
      paintQuestions();
    });
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSaveLm').addEventListener('click', async () => {
      try {
        const res = await API.manageLeadMagnet(ctx.getActiveTenantId(), 'save', {
          id: isEdit ? existing.id : '',
          kind,
          title: document.getElementById('lmTitle').value,
          subType: document.getElementById('lmSubType').value,
          folder: document.getElementById('lmFolder').value,
          status: document.getElementById('lmSt').value,
          description: document.getElementById('lmDesc').value,
          scoringRule: isEval ? document.getElementById('lmRule').value : '',
          questions: draftQuestions
        });
        if (res && res.item) upsertById(state.studioData.leadMagnets, res.item);
        closeModal();
        ctx.renderShell();
        showToast('保存成功');
      } catch (err) { showToast(err.message); }
    });
  }

  // ==================== 3. 引流品：课程 ====================
  function renderAcqCoursesView(container, ctx) {
    const { state, API, escapeHtml, showToast, openModal, closeModal } = ctx;
    const allProds = state.studioData.products || [];
    const leadCourses = allProds.filter(p => p.isLeadMagnet);
    const kw = (state.acqCourseSearch || '').trim().toLowerCase();
    const filtered = leadCourses.filter(p => !kw || `${p.name} ${p.summary || ''}`.toLowerCase().includes(kw));

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h3 style="font-size:16px;">引流品 · 课程</h3>
            <div style="font-size:12px;color:#7a6f64;">从产品库挑出用来引流获客的课程，生成专属推广链接和海报投出去。</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="btnPickFromProducts">📦 从产品库挑选</button>
            <button type="button" class="btn btn-primary btn-sm" id="btnNewLeadCourse">+ 新建引流产品</button>
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <input id="acqCourseSearch" class="form-control" style="max-width:240px;padding:6px 10px;font-size:13px;" placeholder="搜索产品名称..." value="${escapeHtml(state.acqCourseSearch)}" />
          <button type="button" class="btn btn-outline btn-sm" id="btnAcqCourseClear">清空</button>
        </div>
      </div>

      ${filtered.length === 0 ? '<div class="card" style="text-align:center;color:#999;padding:42px;">暂未挑选引流课程，点击「从产品库挑选」或「新建引流产品」</div>' : `
        <div class="product-card-grid">
          ${filtered.map(p => {
            const nodeCount = (p.stages || []).reduce((s, st) => s + (st.nodes || []).length, 0);
            return `
              <div class="product-card">
                <div>
                  <div class="pc-head">
                    <div>
                      <div class="pc-title">${escapeHtml(p.name)}</div>
                      <div class="pc-price">¥${Number(p.price || 0).toLocaleString()}</div>
                    </div>
                    <span class="badge ${p.status === 'online' ? 'badge-done' : 'badge-pending'}">${p.status === 'online' ? '已上架' : '未上架'}</span>
                  </div>
                  <div style="font-size:12px;color:#7a6f64;margin-bottom:10px;">${escapeHtml(p.summary || '引流获客入门产品')}</div>
                  <div class="pc-meta-grid">
                    <div>目录结构：<strong>${(p.stages || []).length} 阶段 / ${nodeCount} 节</strong></div>
                    <div>试看设置：<strong>${p.allowTrial ? '支持试看' : '不支持'}</strong></div>
                  </div>
                </div>
                <div class="pc-actions" style="flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary btn-sm js-course-poster" data-id="${escapeHtml(p.id)}">🖼️ 生成推广海报</button>
                  <button type="button" class="btn btn-outline btn-sm js-course-design" data-id="${escapeHtml(p.id)}">进入设计</button>
                  <button type="button" class="btn btn-outline btn-sm js-course-remove" data-id="${escapeHtml(p.id)}">移出引流</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;

    document.getElementById('acqCourseSearch').addEventListener('input', e => { state.acqCourseSearch = e.target.value; renderAcqCoursesView(container, ctx); });
    document.getElementById('btnAcqCourseClear').addEventListener('click', () => { state.acqCourseSearch = ''; renderAcqCoursesView(container, ctx); });
    document.getElementById('btnNewLeadCourse').addEventListener('click', () => {
      if (root.YZService) root.YZService.openProductModal(null, ctx, true);
    });
    document.getElementById('btnPickFromProducts').addEventListener('click', () => {
      openModal(
        '从「服务 → 产品管理」挑选引流课程',
        allProds.length === 0
          ? '<div style="color:#999;padding:20px;text-align:center;">产品库为空</div>'
          : `<div style="max-height:360px;overflow-y:auto;">${allProds.map(p => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:10px;border-bottom:1px solid #f0e8dc;">
                <div><strong>${escapeHtml(p.name)}</strong> <span style="color:#8d6238;font-size:12px;">¥${Number(p.price || 0)}</span></div>
                <label class="switch-toggle">
                  <input type="checkbox" class="js-pick-lead" data-id="${escapeHtml(p.id)}" ${p.isLeadMagnet ? 'checked' : ''} />
                  <span class="switch-track"></span>
                  <span>设为引流</span>
                </label>
              </div>
            `).join('')}</div>`,
        '<button type="button" class="btn btn-primary" id="mDonePick">完成</button>'
      );
      document.getElementById('mDonePick').addEventListener('click', () => { closeModal(); renderAcqCoursesView(container, ctx); });
      document.querySelectorAll('.js-pick-lead').forEach(inp => inp.addEventListener('change', async () => {
        try {
          const res = await API.manageProduct(ctx.getActiveTenantId(), 'toggleLeadMagnet', { id: inp.dataset.id });
          if (res && res.product) upsertById(state.studioData.products, res.product);
          showToast('已更新引流品设置');
        } catch (err) { showToast(err.message); }
      }));
    });

    container.querySelectorAll('.js-course-design').forEach(b => b.addEventListener('click', () => {
      if (root.YZService) {
        state.studioModule = 'service';
        root.YZService.enterProductDesigner(b.dataset.id, ctx);
      }
    }));
    container.querySelectorAll('.js-course-remove').forEach(b => b.addEventListener('click', async () => {
      try {
        const res = await API.manageProduct(ctx.getActiveTenantId(), 'toggleLeadMagnet', { id: b.dataset.id });
        if (res && res.product) upsertById(state.studioData.products, res.product);
        renderAcqCoursesView(container, ctx);
        showToast('已移出引流课程列表');
      } catch (err) { showToast(err.message); }
    }));
    container.querySelectorAll('.js-course-poster').forEach(b => b.addEventListener('click', async () => {
      const p = leadCourses.find(x => x.id === b.dataset.id);
      if (!p) return;
      const tid = ctx.getActiveTenantId();
      let link = (state.studioData.dispatchLinks || []).find(l => l.targetType === 'course' && l.targetId === p.id);
      if (!link) {
        const res = await API.manageDispatchLink(tid, 'save', {
          name: `引流推广-${p.name}`,
          targetType: 'course',
          targetId: p.id,
          targetTitle: p.name,
          platform: '公域通用'
        });
        if (res && res.link) {
          link = res.link;
          upsertById(state.studioData.dispatchLinks, link);
        }
      }
      const url = API.buildDispatchUrl(tid, link ? link.code : p.id);
      ctx.openPromoPosterModal({
        modalTitle: `课程推广海报 · ${p.name}`,
        productTitle: p.name,
        subtitleText: `限时体验【${p.name}】¥${Number(p.price || 0)}`,
        url,
        footerText: link ? `推广码 ${link.code} · 渠道：${link.platform}` : ''
      });
    }));
  }

  // ==================== 4. 分享：链接管理 ====================
  const PLATFORM_OPTIONS = ['视频号', '小红书', '抖音', '公众号', '朋友圈', '私域社群', '公域通用'];
  const TARGET_TYPE_LABEL = { course: '引流课程', survey: '获客问卷', evaluation: '诊断测评', site: '品牌官网' };

  function renderLinksView(container, ctx) {
    const { state, API, escapeHtml, showToast, copyText } = ctx;
    const links = state.studioData.dispatchLinks || [];
    const tid = ctx.getActiveTenantId();
    const kw = (state.acqLinkSearch || '').trim().toLowerCase();

    const filtered = links.filter(l => {
      if (state.acqLinkEnabled === 'true' && !l.enabled) return false;
      if (state.acqLinkEnabled === 'false' && l.enabled) return false;
      if (state.acqLinkTargetType && l.targetType !== state.acqLinkTargetType) return false;
      if (state.acqLinkPlatform && l.platform !== state.acqLinkPlatform) return false;
      if (kw && !`${l.name} ${l.targetTitle || ''} ${l.ipName || ''} ${l.operatorName || ''} ${l.code || ''}`.toLowerCase().includes(kw)) return false;
      return true;
    });

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h3 style="font-size:16px;">分享 · 链接管理</h3>
            <div style="font-size:12px;color:#7a6f64;">把问卷、测评、课程生成投放链接，分配运营人与流量归属，投到公域各平台收集线索。</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btnNewLink">+ 新建链接</button>
        </div>
        <div class="filter-bar" style="margin-bottom:0;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input id="lnkSearch" class="form-control" style="width:190px;padding:6px 10px;font-size:13px;" placeholder="链接名称 / IP / 运营人..." value="${escapeHtml(state.acqLinkSearch)}" />
            <select id="lnkEnabled" class="form-control" style="width:auto;padding:6px 10px;font-size:13px;">
              <option value="">状态：全部</option>
              <option value="true" ${state.acqLinkEnabled === 'true' ? 'selected' : ''}>已启用</option>
              <option value="false" ${state.acqLinkEnabled === 'false' ? 'selected' : ''}>已停用</option>
            </select>
            <select id="lnkType" class="form-control" style="width:auto;padding:6px 10px;font-size:13px;">
              <option value="">关联类型：全部</option>
              ${Object.keys(TARGET_TYPE_LABEL).map(k => `<option value="${k}" ${state.acqLinkTargetType === k ? 'selected' : ''}>${TARGET_TYPE_LABEL[k]}</option>`).join('')}
            </select>
            <select id="lnkPlat" class="form-control" style="width:auto;padding:6px 10px;font-size:13px;">
              <option value="">公域平台：全部</option>
              ${PLATFORM_OPTIONS.map(p => `<option value="${p}" ${state.acqLinkPlatform === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="btnLnkClear">清空</button>
          </div>
        </div>
      </div>

      <div class="card">
        <table class="data-table">
          <thead><tr><th>链接名称 / 短码</th><th>关联引流品</th><th>投放渠道（平台 / IP / 矩阵号 / 运营）</th><th>点击 / 线索</th><th>启用</th><th>操作</th></tr></thead>
          <tbody>
            ${filtered.length === 0 ? '<tr><td colspan="6" style="text-align:center;color:#999;padding:34px;">暂无投放链接，点击右上角「+ 新建链接」</td></tr>' : filtered.map(l => `
              <tr>
                <td>
                  <strong>${escapeHtml(l.name)}</strong>
                  <div style="font-size:11px;color:#8d6238;"><code>${escapeHtml(l.code)}</code></div>
                </td>
                <td style="font-size:12px;">
                  <span class="badge badge-gold">${TARGET_TYPE_LABEL[l.targetType] || l.targetType}</span>
                  <div style="margin-top:4px;font-weight:600;">${escapeHtml(l.targetTitle || '-')}</div>
                </td>
                <td style="font-size:12px;line-height:1.6;">
                  <div>平台：<strong>${escapeHtml(l.platform)}</strong> ${l.ipName ? `｜ IP：${escapeHtml(l.ipName)}` : ''}</div>
                  <div style="color:#7a6f64;">${l.matrixAccount ? `矩阵号：${escapeHtml(l.matrixAccount)} ｜ ` : ''}运营：${escapeHtml(l.operatorName || '-')}</div>
                </td>
                <td style="font-size:12px;">${Number(l.clickCount || 0)} 点击 / <strong style="color:#8d6238;">${Number(l.leadCount || 0)} 线索</strong></td>
                <td>
                  <label class="switch-toggle">
                    <input type="checkbox" class="js-lnk-toggle" data-id="${escapeHtml(l.id)}" ${l.enabled ? 'checked' : ''} />
                    <span class="switch-track"></span>
                  </label>
                </td>
                <td style="white-space:nowrap;">
                  <button type="button" class="btn btn-primary btn-sm js-lnk-poster" data-id="${escapeHtml(l.id)}">🖼️ 海报二维码</button>
                  <button type="button" class="btn btn-outline btn-sm js-lnk-copy" data-id="${escapeHtml(l.id)}">复制链接</button>
                  <button type="button" class="btn btn-outline btn-sm js-lnk-edit" data-id="${escapeHtml(l.id)}">编辑</button>
                  ${ctx.canManageCurrentStudio() ? `<button type="button" class="btn btn-danger btn-sm js-lnk-del" data-id="${escapeHtml(l.id)}">删除</button>` : ''}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('btnNewLink').addEventListener('click', () => openLinkModal(null, ctx));
    document.getElementById('lnkSearch').addEventListener('input', e => { state.acqLinkSearch = e.target.value; renderLinksView(container, ctx); });
    document.getElementById('lnkEnabled').addEventListener('change', e => { state.acqLinkEnabled = e.target.value; renderLinksView(container, ctx); });
    document.getElementById('lnkType').addEventListener('change', e => { state.acqLinkTargetType = e.target.value; renderLinksView(container, ctx); });
    document.getElementById('lnkPlat').addEventListener('change', e => { state.acqLinkPlatform = e.target.value; renderLinksView(container, ctx); });
    document.getElementById('btnLnkClear').addEventListener('click', () => {
      state.acqLinkSearch = ''; state.acqLinkEnabled = ''; state.acqLinkTargetType = ''; state.acqLinkPlatform = '';
      renderLinksView(container, ctx);
    });

    container.querySelectorAll('.js-lnk-toggle').forEach(inp => inp.addEventListener('change', async () => {
      try {
        const res = await API.manageDispatchLink(tid, 'toggleEnabled', { id: inp.dataset.id });
        if (res && res.link) upsertById(state.studioData.dispatchLinks, res.link);
        showToast(res.link.enabled ? '链接已启用' : '链接已停用');
      } catch (err) { showToast(err.message); }
    }));
    container.querySelectorAll('.js-lnk-copy').forEach(b => b.addEventListener('click', () => {
      const hit = links.find(x => x.id === b.dataset.id);
      if (hit) copyText(API.buildDispatchUrl(tid, hit.code), '已复制投放短链');
    }));
    container.querySelectorAll('.js-lnk-poster').forEach(b => b.addEventListener('click', () => {
      const hit = links.find(x => x.id === b.dataset.id);
      if (!hit) return;
      ctx.openPromoPosterModal({
        modalTitle: `推广海报 · ${hit.name}`,
        productTitle: hit.targetTitle || hit.name,
        subtitleText: `邀您参与【${hit.targetTitle || hit.name}】`,
        url: API.buildDispatchUrl(tid, hit.code),
        footerText: `平台：${hit.platform} · 运营：${hit.operatorName || '主理人'}`
      });
    }));
    container.querySelectorAll('.js-lnk-edit').forEach(b => b.addEventListener('click', () => {
      const hit = links.find(x => x.id === b.dataset.id);
      if (hit) openLinkModal(hit, ctx);
    }));
    container.querySelectorAll('.js-lnk-del').forEach(b => b.addEventListener('click', async () => {
      const hit = links.find(x => x.id === b.dataset.id);
      if (!hit || !confirm(`确认删除链接「${hit.name}」吗？`)) return;
      try {
        await API.manageDispatchLink(tid, 'delete', { id: hit.id });
        state.studioData.dispatchLinks = (state.studioData.dispatchLinks || []).filter(x => x.id !== hit.id);
        renderLinksView(container, ctx);
        showToast('已删除');
      } catch (err) { showToast(err.message); }
    }));
  }

  function openLinkModal(existing, ctx, prefill) {
    const isEdit = !!existing;
    const { state, API, escapeHtml, showToast, openModal, closeModal } = ctx;
    const products = state.studioData.products || [];
    const surveys = (state.studioData.leadMagnets || []).filter(x => x.kind === 'survey');
    const evals = (state.studioData.leadMagnets || []).filter(x => x.kind === 'evaluation');
    const tenant = state.studioData.tenant || {};

    const curType = (isEdit ? existing.targetType : (prefill && prefill.targetType)) || 'course';
    const curTargetId = (isEdit ? existing.targetId : (prefill && prefill.targetId)) || '';

    function targetOptions(tp) {
      if (tp === 'survey') return surveys.map(x => `<option value="${escapeHtml(x.id)}" data-title="${escapeHtml(x.title)}" ${curTargetId === x.id ? 'selected' : ''}>${escapeHtml(x.title)}</option>`).join('') || '<option value="">暂无问卷</option>';
      if (tp === 'evaluation') return evals.map(x => `<option value="${escapeHtml(x.id)}" data-title="${escapeHtml(x.title)}" ${curTargetId === x.id ? 'selected' : ''}>${escapeHtml(x.title)}</option>`).join('') || '<option value="">暂无测评</option>';
      if (tp === 'site') return `<option value="site_home" data-title="${escapeHtml(tenant.studioName || '工作室官网')}">${escapeHtml(tenant.studioName || '工作室官网首页')}</option>`;
      return products.map(x => `<option value="${escapeHtml(x.id)}" data-title="${escapeHtml(x.name)}" ${curTargetId === x.id ? 'selected' : ''}>${escapeHtml(x.name)} (¥${Number(x.price || 0)})</option>`).join('') || '<option value="">暂无课程</option>';
    }

    openModal(
      isEdit ? `编辑投放链接 · ${existing.name}` : '新建公域投放链接',
      `
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">链接名称 *</label><input id="dlName" class="form-control" value="${escapeHtml(isEdit ? existing.name : (prefill && prefill.targetTitle ? `${prefill.targetTitle}-公域投放` : ''))}" placeholder="如：视频号直播间引流链" /></div>
          <div class="form-group"><label class="form-label">投放公域平台</label>
            <select id="dlPlat" class="form-control">${PLATFORM_OPTIONS.map(p => `<option value="${p}" ${(isEdit && existing.platform === p) ? 'selected' : ''}>${p}</option>`).join('')}</select>
          </div>
          <div class="form-group"><label class="form-label">引流品类型</label>
            <select id="dlType" class="form-control">
              ${Object.keys(TARGET_TYPE_LABEL).map(k => `<option value="${k}" ${curType === k ? 'selected' : ''}>${TARGET_TYPE_LABEL[k]}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label class="form-label">选择具体推广内容</label>
            <select id="dlTarget" class="form-control">${targetOptions(curType)}</select>
          </div>
          <div class="form-group"><label class="form-label">归属 IP 名称</label><input id="dlIp" class="form-control" value="${escapeHtml(isEdit ? (existing.ipName || '') : (tenant.mentorName || ''))}" /></div>
          <div class="form-group"><label class="form-label">矩阵账号（选填）</label><input id="dlMatrix" class="form-control" value="${escapeHtml(isEdit ? (existing.matrixAccount || '') : '')}" placeholder="如：小红书主号01" /></div>
          <div class="form-group"><label class="form-label">负责运营人</label><input id="dlOper" class="form-control" value="${escapeHtml(isEdit ? (existing.operatorName || '') : (tenant.mentorName || '主理人'))}" /></div>
          <div class="form-group"><label class="form-label">状态</label>
            <select id="dlEn" class="form-control">
              <option value="true" ${(!isEdit || existing.enabled) ? 'selected' : ''}>启用</option>
              <option value="false" ${(isEdit && !existing.enabled) ? 'selected' : ''}>停用</option>
            </select>
          </div>
        </div>
      `,
      `<button type="button" class="btn btn-outline" id="mCancel">取消</button><button type="button" class="btn btn-primary" id="mSaveDlLink">${isEdit ? '保存修改' : '生成链接并查看海报'}</button>`
    );

    document.getElementById('dlType').addEventListener('change', e => {
      document.getElementById('dlTarget').innerHTML = targetOptions(e.target.value);
    });
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSaveDlLink').addEventListener('click', async () => {
      try {
        const tgtSel = document.getElementById('dlTarget');
        const tgtOpt = tgtSel.options[tgtSel.selectedIndex];
        const res = await API.manageDispatchLink(ctx.getActiveTenantId(), 'save', {
          id: isEdit ? existing.id : '',
          name: document.getElementById('dlName').value,
          platform: document.getElementById('dlPlat').value,
          targetType: document.getElementById('dlType').value,
          targetId: tgtSel.value,
          targetTitle: (tgtOpt && tgtOpt.dataset.title) || (prefill && prefill.targetTitle) || '',
          ipName: document.getElementById('dlIp').value,
          matrixAccount: document.getElementById('dlMatrix').value,
          operatorName: document.getElementById('dlOper').value,
          enabled: document.getElementById('dlEn').value === 'true'
        });
        if (res && res.link) upsertById(state.studioData.dispatchLinks, res.link);
        closeModal();
        if (state.view === 'acq_links') ctx.renderShell();
        if (!isEdit && res && res.link) {
          ctx.openPromoPosterModal({
            modalTitle: `推广海报 · ${res.link.name}`,
            productTitle: res.link.targetTitle || res.link.name,
            url: API.buildDispatchUrl(ctx.getActiveTenantId(), res.link.code),
            footerText: `平台：${res.link.platform} · 运营：${res.link.operatorName}`
          });
        } else {
          showToast('链接已保存');
        }
      } catch (err) { showToast(err.message); }
    });
  }

  // ==================== 5. 案例库：待审核 / 全部案例 / 标签设置 ====================
  function generateShortVideoScript(c) {
    return [
      `【黄金3秒钩子】还在低价内卷？看看「${c.nickname}」是怎么实现【${c.metricHighlight || '客单价翻倍'}】的！`,
      `【客户痛点】很多同赛道创始人以前也一样，忙忙碌碌却留不住高净值利润。`,
      `【破局实录】${c.content}`,
      `【引导私信 CTA】如果你想拿同款陪跑拆解方案，评论区扣【方案】或点击主页链接预约 1V1 诊断。`
    ].join('\n');
  }

  function renderCasesPendingView(container, ctx) {
    const { state, API, escapeHtml, showToast } = ctx;
    const tid = ctx.getActiveTenantId();
    const pending = (state.studioData.cases || []).filter(c => c.status === 'pending');

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <h3 style="font-size:16px;">案例库 · 待审核案例 (${pending.length})</h3>
        <div style="font-size:12px;color:#7a6f64;">学员提交或助教整理的新背书案例，审核通过后进入「全部案例」并可展示到官网。</div>
      </div>
      ${pending.length === 0 ? '<div class="card" style="text-align:center;color:#999;padding:44px;">暂无待审核案例 🎉</div>' : `
        <div class="case-card-grid">
          ${pending.map(c => `
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px;">
                <div>
                  <strong style="font-size:15px;">${escapeHtml(c.title)}</strong>
                  <div style="font-size:12px;color:#8d6238;margin-top:3px;">${escapeHtml(c.nickname)} ｜ 关联产品：${escapeHtml(c.productName || '-')}</div>
                </div>
                <span class="badge badge-progress">待审核</span>
              </div>
              ${c.metricHighlight ? `<div style="margin-bottom:8px;"><span class="badge badge-gold">🔥 ${escapeHtml(c.metricHighlight)}</span></div>` : ''}
              <div style="font-size:13px;color:#2e2722;line-height:1.65;margin-bottom:12px;">${escapeHtml(c.content)}</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-sm js-case-pass" data-id="${escapeHtml(c.id)}">✅ 审核通过</button>
                <button type="button" class="btn btn-outline btn-sm js-case-edit" data-id="${escapeHtml(c.id)}">✏️ 改稿</button>
                <button type="button" class="btn btn-outline btn-sm js-case-reject" data-id="${escapeHtml(c.id)}">❌ 驳回</button>
              </div>
            </div>
          `).join('')}
        </div>
      `}
    `;

    container.querySelectorAll('.js-case-pass').forEach(b => b.addEventListener('click', async () => {
      try {
        const res = await API.manageCase(tid, 'audit', { id: b.dataset.id, status: 'approved', featuredOnSite: true });
        if (res && res.caseItem) upsertById(state.studioData.cases, res.caseItem);
        ctx.renderShell();
        showToast('案例已审核通过并推至官网');
      } catch (err) { showToast(err.message); }
    }));
    container.querySelectorAll('.js-case-reject').forEach(b => b.addEventListener('click', async () => {
      try {
        const res = await API.manageCase(tid, 'audit', { id: b.dataset.id, status: 'rejected', featuredOnSite: false });
        if (res && res.caseItem) upsertById(state.studioData.cases, res.caseItem);
        ctx.renderShell();
        showToast('已驳回该案例');
      } catch (err) { showToast(err.message); }
    }));
    container.querySelectorAll('.js-case-edit').forEach(b => b.addEventListener('click', () => {
      const hit = pending.find(x => x.id === b.dataset.id);
      if (hit) openCaseModal(hit, ctx);
    }));
  }

  function renderCasesAllView(container, ctx) {
    const { state, API, escapeHtml, showToast, openModal, closeModal, copyText } = ctx;
    const tid = ctx.getActiveTenantId();
    const cases = (state.studioData.cases || []).filter(c => c.status !== 'rejected');
    const tags = state.studioData.caseTags || [];
    const products = state.studioData.products || [];
    const kw = (state.acqCaseSearch || '').trim().toLowerCase();

    const filtered = cases.filter(c => {
      if (state.acqCaseTag && !(c.tags || []).includes(state.acqCaseTag)) return false;
      if (state.acqCaseProduct && c.productName !== state.acqCaseProduct && c.productId !== state.acqCaseProduct) return false;
      if (kw && !`${c.nickname} ${c.title} ${c.content} ${c.metricHighlight || ''}`.toLowerCase().includes(kw)) return false;
      return true;
    });

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h3 style="font-size:16px;">案例库 · 全部案例 (${filtered.length})</h3>
            <div style="font-size:12px;color:#7a6f64;">对外展示的背书案例。支持查看预览、改稿、替换敏感词，或一键生成短视频文案去公域投放。</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="btnReplaceCopy">📝 替换文案</button>
            <button type="button" class="btn btn-primary btn-sm" id="btnNewCase">+ 新建案例</button>
          </div>
        </div>
        <div class="filter-bar" style="margin-bottom:0;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input id="caseSearch" class="form-control" style="width:200px;padding:6px 10px;font-size:13px;" placeholder="昵称 / 案例内容..." value="${escapeHtml(state.acqCaseSearch)}" />
            <select id="caseTagFilter" class="form-control" style="width:auto;padding:6px 10px;font-size:13px;">
              <option value="">标签：全部</option>
              ${tags.map(t => `<option value="${escapeHtml(t)}" ${state.acqCaseTag === t ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
            </select>
            <select id="caseProdFilter" class="form-control" style="width:auto;padding:6px 10px;font-size:13px;">
              <option value="">关联产品：全部</option>
              ${products.map(p => `<option value="${escapeHtml(p.name)}" ${state.acqCaseProduct === p.name ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="btnCaseClear">清空</button>
          </div>
        </div>
      </div>

      ${filtered.length === 0 ? '<div class="card" style="text-align:center;color:#999;padding:42px;">暂无符合条件的案例</div>' : `
        <div class="case-card-grid">
          ${filtered.map(c => `
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:8px;">
                <div>
                  <strong style="font-size:15px;">${escapeHtml(c.title)}</strong>
                  <div style="font-size:12px;color:#7a6f64;margin-top:3px;">${escapeHtml(c.nickname)} ${c.productName ? `｜ ${escapeHtml(c.productName)}` : ''}</div>
                </div>
                <span class="badge ${c.status === 'approved' ? 'badge-done' : 'badge-progress'}">${c.status === 'approved' ? '已审核' : '待审核'}</span>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
                ${c.metricHighlight ? `<span class="badge badge-gold">🔥 ${escapeHtml(c.metricHighlight)}</span>` : ''}
                ${(c.tags || []).map(t => `<span class="tag-chip"># ${escapeHtml(t)}</span>`).join('')}
              </div>
              <div style="font-size:13px;color:#2e2722;line-height:1.6;margin-bottom:12px;">${escapeHtml(c.content)}</div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:10px;border-top:1px solid #f2ece3;flex-wrap:wrap;">
                <label class="switch-toggle">
                  <input type="checkbox" class="js-case-feat" data-id="${escapeHtml(c.id)}" ${c.featuredOnSite ? 'checked' : ''} />
                  <span class="switch-track"></span>
                  <span>官网展示</span>
                </label>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-primary btn-sm js-case-video" data-id="${escapeHtml(c.id)}">🎬 短视频文案</button>
                  <button type="button" class="btn btn-outline btn-sm js-case-edit" data-id="${escapeHtml(c.id)}">改稿</button>
                  ${ctx.canManageCurrentStudio() ? `<button type="button" class="btn btn-danger btn-sm js-case-del" data-id="${escapeHtml(c.id)}">删除</button>` : ''}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      `}
    `;

    document.getElementById('btnNewCase').addEventListener('click', () => openCaseModal(null, ctx));
    document.getElementById('caseSearch').addEventListener('input', e => { state.acqCaseSearch = e.target.value; renderCasesAllView(container, ctx); });
    document.getElementById('caseTagFilter').addEventListener('change', e => { state.acqCaseTag = e.target.value; renderCasesAllView(container, ctx); });
    document.getElementById('caseProdFilter').addEventListener('change', e => { state.acqCaseProduct = e.target.value; renderCasesAllView(container, ctx); });
    document.getElementById('btnCaseClear').addEventListener('click', () => {
      state.acqCaseSearch = ''; state.acqCaseTag = ''; state.acqCaseProduct = '';
      renderCasesAllView(container, ctx);
    });

    document.getElementById('btnReplaceCopy').addEventListener('click', () => {
      openModal(
        '批量替换案例文案（隐私脱敏 / 统一口径）',
        `
          <div class="form-group"><label class="form-label">查找原词 *</label><input id="rpFind" class="form-control" placeholder="例如：绝对第一 / 某敏感词" /></div>
          <div class="form-group"><label class="form-label">替换为</label><input id="rpWith" class="form-control" placeholder="例如：行业标杆" /></div>
        `,
        '<button type="button" class="btn btn-outline" id="mCancel">取消</button><button type="button" class="btn btn-primary" id="mRunReplace">执行替换</button>'
      );
      document.getElementById('mCancel').addEventListener('click', closeModal);
      document.getElementById('mRunReplace').addEventListener('click', async () => {
        const find = document.getElementById('rpFind').value;
        const rep = document.getElementById('rpWith').value;
        if (!find) { showToast('请输入查找内容'); return; }
        let changed = 0;
        for (const c of cases) {
          if ((c.content || '').includes(find) || (c.title || '').includes(find)) {
            const nextContent = (c.content || '').split(find).join(rep);
            const nextTitle = (c.title || '').split(find).join(rep);
            const res = await API.manageCase(tid, 'save', { ...c, title: nextTitle, content: nextContent });
            if (res && res.caseItem) upsertById(state.studioData.cases, res.caseItem);
            changed++;
          }
        }
        closeModal();
        renderCasesAllView(container, ctx);
        showToast(`已完成替换，共更新 ${changed} 条案例`);
      });
    });

    container.querySelectorAll('.js-case-feat').forEach(inp => inp.addEventListener('change', async () => {
      try {
        const res = await API.manageCase(tid, 'toggleFeatured', { id: inp.dataset.id });
        if (res && res.caseItem) upsertById(state.studioData.cases, res.caseItem);
        showToast(res.caseItem.featuredOnSite ? '已设在官网展示' : '已从官网撤下');
      } catch (err) { showToast(err.message); }
    }));
    container.querySelectorAll('.js-case-edit').forEach(b => b.addEventListener('click', () => {
      const hit = cases.find(x => x.id === b.dataset.id);
      if (hit) openCaseModal(hit, ctx);
    }));
    container.querySelectorAll('.js-case-video').forEach(b => b.addEventListener('click', () => {
      const hit = cases.find(x => x.id === b.dataset.id);
      if (!hit) return;
      const script = hit.shortVideoScript || generateShortVideoScript(hit);
      openModal(
        `一键生成短视频口播文案 · ${hit.nickname}`,
        `
          <div class="form-group">
            <label class="form-label">适用于视频号 / 抖音 / 小红书口播</label>
            <textarea id="svTxt" class="form-control" style="min-height:190px;line-height:1.7;">${escapeHtml(script)}</textarea>
          </div>
        `,
        `<button type="button" class="btn btn-outline" id="mCancel">关闭</button>
         <button type="button" class="btn btn-outline" id="mCopySv">📋 复制文案</button>
         <button type="button" class="btn btn-primary" id="mSaveSv">💾 保存至案例</button>`
      );
      document.getElementById('mCancel').addEventListener('click', closeModal);
      document.getElementById('mCopySv').addEventListener('click', () => copyText(document.getElementById('svTxt').value, '已复制短视频文案'));
      document.getElementById('mSaveSv').addEventListener('click', async () => {
        try {
          const res = await API.manageCase(tid, 'save', { ...hit, shortVideoScript: document.getElementById('svTxt').value });
          if (res && res.caseItem) upsertById(state.studioData.cases, res.caseItem);
          closeModal();
          showToast('短视频文案已保存');
        } catch (err) { showToast(err.message); }
      });
    }));
    container.querySelectorAll('.js-case-del').forEach(b => b.addEventListener('click', async () => {
      const hit = cases.find(x => x.id === b.dataset.id);
      if (!hit || !confirm(`确认删除案例「${hit.title}」吗？`)) return;
      try {
        await API.manageCase(tid, 'delete', { id: hit.id });
        state.studioData.cases = (state.studioData.cases || []).filter(x => x.id !== hit.id);
        renderCasesAllView(container, ctx);
        showToast('案例已删除');
      } catch (err) { showToast(err.message); }
    }));
  }

  function openCaseModal(existing, ctx) {
    const isEdit = !!existing;
    const { state, API, escapeHtml, showToast, openModal, closeModal } = ctx;
    const products = state.studioData.products || [];
    const tags = state.studioData.caseTags || [];
    const selectedTags = new Set((existing && existing.tags) || []);

    openModal(
      isEdit ? `编辑改稿 · ${existing.nickname}` : '新建背书案例',
      `
        <div class="two-col-grid">
          <div class="form-group"><label class="form-label">客户称呼 / 机构 *</label><input id="csNick" class="form-control" value="${escapeHtml(isEdit ? existing.nickname : '')}" placeholder="如：张总 · 轻医美" /></div>
          <div class="form-group"><label class="form-label">关联产品</label>
            <select id="csProd" class="form-control">
              <option value="">不绑定产品</option>
              ${products.map(p => `<option value="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name)}" ${(isEdit && (existing.productId === p.id || existing.productName === p.name)) ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label class="form-label">案例主标题 *</label><input id="csTitle" class="form-control" value="${escapeHtml(isEdit ? existing.title : '')}" placeholder="如：从低价团购到单场成交7单黑卡" /></div>
          <div class="form-group"><label class="form-label">战果数字亮点</label><input id="csMetric" class="form-control" value="${escapeHtml(isEdit ? (existing.metricHighlight || '') : '')}" placeholder="如：客单价 ¥1,200 → ¥29,800" /></div>
        </div>
        <div class="form-group">
          <label class="form-label">标签选择</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${tags.map(t => `<label class="tag-chip" style="cursor:pointer;"><input type="checkbox" class="js-cs-tag" value="${escapeHtml(t)}" ${selectedTags.has(t) ? 'checked' : ''} /> ${escapeHtml(t)}</label>`).join('')}
          </div>
        </div>
        <div class="form-group"><label class="form-label">案例正文 *</label><textarea id="csContent" class="form-control" style="min-height:110px;">${escapeHtml(isEdit ? existing.content : '')}</textarea></div>
      `,
      `<button type="button" class="btn btn-outline" id="mCancel">取消</button><button type="button" class="btn btn-primary" id="mSaveCs">${isEdit ? '保存改稿' : '保存案例'}</button>`
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSaveCs').addEventListener('click', async () => {
      try {
        const sel = document.getElementById('csProd');
        const opt = sel.options[sel.selectedIndex];
        const chosenTags = Array.from(document.querySelectorAll('.js-cs-tag:checked')).map(c => c.value);
        const res = await API.manageCase(ctx.getActiveTenantId(), 'save', {
          id: isEdit ? existing.id : '',
          nickname: document.getElementById('csNick').value,
          productId: sel.value,
          productName: sel.value && opt ? opt.dataset.name : '',
          title: document.getElementById('csTitle').value,
          metricHighlight: document.getElementById('csMetric').value,
          tags: chosenTags,
          content: document.getElementById('csContent').value,
          status: isEdit ? existing.status : 'approved'
        });
        if (res && res.caseItem) upsertById(state.studioData.cases, res.caseItem);
        closeModal();
        ctx.renderShell();
        showToast('案例已保存');
      } catch (err) { showToast(err.message); }
    });
  }

  function renderCaseTagsView(container, ctx) {
    const { state, API, escapeHtml, showToast } = ctx;
    const tid = ctx.getActiveTenantId();
    const tags = state.studioData.caseTags || [];
    const cases = state.studioData.cases || [];

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <h3 style="font-size:16px;margin-bottom:6px;">案例库 · 标签设置</h3>
        <div style="font-size:12px;color:#7a6f64;margin-bottom:14px;">管理案例分类标签，便于在「全部案例」与官网案例频道中快速筛选。</div>
        <div style="display:flex;gap:8px;max-width:420px;">
          <input id="newTagInput" class="form-control" placeholder="输入新标签名称，如：私享沙龙" />
          <button type="button" class="btn btn-primary" id="btnAddCaseTag">+ 添加标签</button>
        </div>
      </div>
      <div class="card">
        <table class="data-table">
          <thead><tr><th>标签名称</th><th>已关联案例数</th><th>操作</th></tr></thead>
          <tbody>
            ${tags.length === 0 ? '<tr><td colspan="3" style="text-align:center;color:#999;">暂无标签</td></tr>' : tags.map(t => {
              const cnt = cases.filter(c => (c.tags || []).includes(t)).length;
              return `
                <tr>
                  <td><span class="tag-chip"># ${escapeHtml(t)}</span></td>
                  <td><strong>${cnt}</strong> 条案例</td>
                  <td><button type="button" class="btn btn-danger btn-sm js-del-tag" data-tag="${escapeHtml(t)}">删除</button></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    async function saveTags(nextTags) {
      const res = await API.manageCase(tid, 'saveTags', { tags: nextTags });
      if (res && Array.isArray(res.caseTags)) state.studioData.caseTags = res.caseTags;
      renderCaseTagsView(container, ctx);
    }

    document.getElementById('btnAddCaseTag').addEventListener('click', async () => {
      const val = document.getElementById('newTagInput').value.trim();
      if (!val) { showToast('请输入标签名'); return; }
      if (tags.includes(val)) { showToast('该标签已存在'); return; }
      try { await saveTags([...tags, val]); showToast('已添加标签'); } catch (err) { showToast(err.message); }
    });
    container.querySelectorAll('.js-del-tag').forEach(b => b.addEventListener('click', async () => {
      try { await saveTags(tags.filter(t => t !== b.dataset.tag)); showToast('已删除标签'); } catch (err) { showToast(err.message); }
    }));
  }

  function render(view, container, ctx) {
    if (view === 'acq_site') renderSiteView(container, ctx);
    else if (view === 'acq_surveys') renderLeadMagnetView('survey', container, ctx);
    else if (view === 'acq_evaluations') renderLeadMagnetView('evaluation', container, ctx);
    else if (view === 'acq_courses') renderAcqCoursesView(container, ctx);
    else if (view === 'acq_links') renderLinksView(container, ctx);
    else if (view === 'acq_cases_pending') renderCasesPendingView(container, ctx);
    else if (view === 'acq_cases_all') renderCasesAllView(container, ctx);
    else if (view === 'acq_case_tags') renderCaseTagsView(container, ctx);
  }

  root.YZAcquisition = { render, openLeadMagnetModal, openLinkModal, openCaseModal };
})(typeof window !== 'undefined' ? window : this);
