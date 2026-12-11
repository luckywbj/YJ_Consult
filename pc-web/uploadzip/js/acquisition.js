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

  function compressImageToLimit(img, maxChars) {
    const srcW = img.naturalWidth || img.width || 900;
    const srcH = img.naturalHeight || img.height || 900;
    const steps = [
      { maxSide: 900, qualities: [0.82, 0.72, 0.62, 0.52] },
      { maxSide: 720, qualities: [0.75, 0.62, 0.50, 0.40] },
      { maxSide: 560, qualities: [0.65, 0.50, 0.38] },
      { maxSide: 440, qualities: [0.50, 0.35] }
    ];
    const canvas = document.createElement('canvas');
    const c2d = canvas.getContext('2d');
    let lastUrl = '';
    for (let i = 0; i < steps.length; i++) {
      const { maxSide, qualities } = steps[i];
      let w = srcW;
      let h = srcH;
      if (w > maxSide || h > maxSide) {
        const ratio = Math.min(maxSide / w, maxSide / h);
        w = Math.max(1, Math.round(w * ratio));
        h = Math.max(1, Math.round(h * ratio));
      }
      canvas.width = w;
      canvas.height = h;
      c2d.fillStyle = '#ffffff';
      c2d.fillRect(0, 0, w, h);
      c2d.drawImage(img, 0, 0, w, h);
      for (let j = 0; j < qualities.length; j++) {
        lastUrl = canvas.toDataURL('image/jpeg', qualities[j]);
        if (lastUrl.length <= maxChars) return lastUrl;
      }
    }
    return lastUrl;
  }

  function pickAndUploadBrochureImage(ctx, fileName, onDone) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files && input.files[0];
      if (!file) return;
      if (ctx.showToast) ctx.showToast('正在压缩并上传图片…', 'info');
      const reader = new FileReader();
      reader.onload = ev => {
        const rawUrl = ev.target && ev.target.result;
        if (!rawUrl) return;
        const img = new Image();
        img.onload = async () => {
          const safeFileName = fileName || `brochure_${Date.now()}.jpg`;
          const doUpload = async (limitChars) => {
            const dataUrl = compressImageToLimit(img, limitChars);
            if (!ctx.API || typeof ctx.API.uploadImage !== 'function') return dataUrl;
            const res = await ctx.API.uploadImage(ctx.getActiveTenantId(), {
              base64: dataUrl,
              folder: 'brochure_assets',
              fileName: safeFileName
            });
            return (res && (res.url || res.fileId)) || dataUrl;
          };
          try {
            let finalUrl = '';
            try {
              finalUrl = await doUpload(88000);
            } catch (firstErr) {
              if (firstErr && /413/.test(String(firstErr.message || ''))) {
                finalUrl = await doUpload(55000);
              } else {
                throw firstErr;
              }
            }
            if (typeof onDone === 'function') onDone(finalUrl);
            if (ctx.showToast) ctx.showToast('图片上传成功', 'success');
          } catch (err) {
            if (ctx.showToast) ctx.showToast(`图片上传失败：${(err && err.message) || '请重试'}`, 'error');
          }
        };
        img.onerror = () => {
          if (ctx.showToast) ctx.showToast('图片读取失败，请换一张图片重试', 'error');
        };
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }

  const DEFAULT_FAQ_LIST = [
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
  ];

  function ensureSiteDraft(state) {
    if (state.acqSiteDraft) return state.acqSiteDraft;
    const t = state.studioData.tenant || {};
    const b = state.studioData.brandConfig || {};
    const br = state.studioData.brochureConfig || {};
    const s = state.studioData.siteConfig || {};
    const sm = s.homeModules || {};
    const mc = s.mineConfig || {};
    state.acqSiteDraft = {
      enabled: s.enabled !== false,
      navTitle: s.navTitle || b.navTitle || t.studioName || '',
      activeTheme: s.activeTheme || 'gold_luxury',
      shareCoverTitle: s.shareCoverTitle || `${b.navTitle || t.studioName || '工作室'} · 商业咨询主页`,
      shareCoverDesc: s.shareCoverDesc || b.philosophy || '',
      homeModules: {
        companyIntro: sm.companyIntro !== false,
        brochureBanner: sm.brochureBanner !== false,
        serviceCompare: sm.serviceCompare !== false,
        mentorCard: sm.mentorCard !== false,
        ctaBanner: sm.ctaBanner !== false
      },
      beforeItems: (Array.isArray(s.beforeItems) && s.beforeItems.length) ? s.beforeItems.slice() : ['客单低', '很辛苦', '不赚钱'],
      afterItems: (Array.isArray(s.afterItems) && s.afterItems.length) ? JSON.parse(JSON.stringify(s.afterItems)) : [
        { icon: 'car', title: '亿万营销', desc: '高客单的销售体系打造' },
        { icon: 'plane', title: '奢侈品全案', desc: '10倍利润商业模式操盘' },
        { icon: 'bell', title: '战略股东', desc: '千万级组织搭建和运作' }
      ],
      ctaBanner: {
        main: (s.ctaBanner && s.ctaBanner.main) || '打破低客单内卷，重构你的商业底盘',
        sub: (s.ctaBanner && s.ctaBanner.sub) || '仅限创始人 / 转型期企业主 / 高净值IP申请',
        btnText: (s.ctaBanner && s.ctaBanner.btnText) || '预约 1V1 深度问诊'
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
        mentorBadge: b.mentorBadge || '严选入驻导师',
        mentorTitle: b.mentorTitle || '',
        mentorMotto: b.mentorMotto || '“把每次咨询过程留档成确定性业绩战果。”',
        stat1Num: b.stat1Num || '100+',
        stat1Tag: b.stat1Tag || '深度陪跑学员',
        stat2Num: b.stat2Num || '5倍+',
        stat2Tag: b.stat2Tag || '平均客单提升',
        stat3Num: b.stat3Num || '98%',
        stat3Tag: b.stat3Tag || '交付好评率',
        wechat: b.wechat || 'guoshi_space',
        phone: b.phone || t.ownerPhone || '400-880-6699',
        mission: b.mission || '',
        vision: b.vision || '',
        philosophy: b.philosophy || ''
      },
      brochurePatch: (() => {
        const studioName = b.navTitle || t.studioName || '咨询工作室';
        const mentorName = b.mentorName || t.mentorName || '首席导师';
        const defaultSections = [
          {
            heading: '一、机构简介',
            content: `${studioName}由${mentorName}领衔主理，专注高客单商业模式设计与实战落地陪跑，帮助创始人与高净值 IP 打破低价内卷。`
          },
          {
            heading: '二、咨询核心理念',
            content: b.philosophy || '所有行业都值得用奢侈品思维重做一遍——用高价值定位、确定性交付与口碑复购构建护城河。'
          },
          {
            heading: '三、标准五步交付闭环',
            content: '1. 商业现状与卡点深度问诊\n2. 高客单产品体系与定价重构\n3. 精准获客与成交脚本打磨\n4. 阶段陪伴落地与复盘迭代\n5. 标杆案例沉淀与团队复制'
          },
          {
            heading: '四、合作与预约方式',
            content: `点击下方「预约 1V1 深度问诊」或添加微信 ${b.wechat || 'guoshi_space'}，由${mentorName}团队为您安排专属评估。`
          }
        ];
        return {
          coverImage: br.coverImage || '',
          avatar: br.avatar || '',
          title: br.title || `${studioName} · 机构简介与顾问服务方案`,
          tagline: br.tagline || b.mission || '',
          greeting: br.greeting || `Hello，欢迎了解${studioName}${b.philosophy ? `——${b.philosophy}` : ''}`,
          wechatNote: br.wechatNote || `添加时请备注【公司+行业】，由${mentorName}团队为您安排 1V1 咨询评估`,
          sections: (Array.isArray(br.sections) && br.sections.length)
            ? JSON.parse(JSON.stringify(br.sections))
            : defaultSections
        };
      })(),
      mineConfig: {
        authTitle: mc.authTitle || '当前权限：未登录访客',
        authDesc: mc.authDesc || '为保护客户商业机密，登录后方可查阅专属咨询过程与交付方案',
        clientBtnText: mc.clientBtnText || '客户账号登录',
        adminBtnText: mc.adminBtnText || '导师工作室登录',
        orderLinkText: mc.orderLinkText || '尚未立项？前往「服务」页在线下单 ›',
        showStudioStrip: mc.showStudioStrip !== false,
        showProfileCard: mc.showProfileCard !== false,
        showPlatformEntries: mc.showPlatformEntries !== false,
        showFaq: mc.showFaq !== false,
        faqList: (Array.isArray(mc.faqList) && mc.faqList.length) ? JSON.parse(JSON.stringify(mc.faqList)) : JSON.parse(JSON.stringify(DEFAULT_FAQ_LIST))
      },
      casesConfig: (() => {
        const cc = s.casesConfig || {};
        return {
          tabTitle: cc.tabTitle || '案例',
          featuredClientTitle: cc.featuredClientTitle || '优秀学员',
          successCaseTitle: cc.successCaseTitle || '成功案例',
          excellentCaseIds: Array.isArray(cc.excellentCaseIds) ? cc.excellentCaseIds.slice() : []
        };
      })(),
      learnConfig: (() => {
        const lc = s.learnConfig || {};
        const st = lc.study || {};
        const ci = lc.circle || {};
        return {
          tabTitle: lc.tabTitle || '学习',
          study: {
            moduleTitle: st.moduleTitle || '我的学习',
            recommendTitle: st.recommendTitle || '为你推荐',
            hallBtnText: st.hallBtnText || '进入产品大厅'
          },
          circle: {
            moduleTitle: ci.moduleTitle || '我的圈子',
            recommendTitle: ci.recommendTitle || '为你推荐',
            centerBtnText: ci.centerBtnText || '前往圈子中心'
          }
        };
      })(),
      skinConfig: (() => {
        const sk = (s.skinConfig && typeof s.skinConfig === 'object') ? s.skinConfig : null;
        if (sk && sk.primary) {
          return {
            customized: sk.customized !== false,
            presetKey: sk.presetKey || 'champagne_gold',
            logoUrl: sk.logoUrl || '',
            logoFileId: sk.logoFileId || '',
            primary: parseAnyColorToHex(sk.primary) || '#9A7447',
            secondary: parseAnyColorToHex(sk.secondary) || '#735735',
            neutral: parseAnyColorToHex(sk.neutral) || '#9C9C9C'
          };
        }
        return {
          customized: false,
          presetKey: 'champagne_gold',
          logoUrl: '',
          logoFileId: '',
          primary: '#9A7447',
          secondary: '#735735',
          neutral: '#9C9C9C'
        };
      })()
    };
    return state.acqSiteDraft;
  }

  const SKIN_PRESETS = [
    { key: 'champagne_gold', name: '香槟金', primary: '#9A7447', secondary: '#735735', neutral: '#9C9C9C' },
    { key: 'tech_blue', name: '科技蓝', primary: '#1145C0', secondary: '#B6CBFC', neutral: '#9C9C9C' },
    { key: 'warm_pink', name: '温馨粉', primary: '#A8575B', secondary: '#874549', neutral: '#9C9C9C' },
    { key: 'vibrant_orange', name: '活力橙', primary: '#F1791E', secondary: '#CE610D', neutral: '#9C9C9C' }
  ];

  function clampNum(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function hexToRgb(hex) {
    const clean = String(hex || '').replace('#', '').trim();
    const full = clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean;
    if (!/^[0-9a-f]{6}$/i.test(full)) return null;
    return {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16)
    };
  }

  function rgbToHex(r, g, b) {
    const h = n => clampNum(Math.round(n), 0, 255).toString(16).padStart(2, '0').toUpperCase();
    return `#${h(r)}${h(g)}${h(b)}`;
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = ((gn - bn) / d) + (gn < bn ? 6 : 0);
      else if (max === gn) h = ((bn - rn) / d) + 2;
      else h = ((rn - gn) / d) + 4;
      h /= 6;
    }
    return {
      h: Math.round(h * 360) % 360,
      s: Math.round(s * 100),
      l: Math.round(l * 100)
    };
  }

  function hslToHex(h, s, l) {
    const hn = ((Number(h) % 360) + 360) % 360;
    const sn = clampNum(Number(s), 0, 100) / 100;
    const ln = clampNum(Number(l), 0, 100) / 100;
    const c = (1 - Math.abs(2 * ln - 1)) * sn;
    const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
    const m = ln - c / 2;
    let r1 = 0, g1 = 0, b1 = 0;
    if (hn < 60) { r1 = c; g1 = x; }
    else if (hn < 120) { r1 = x; g1 = c; }
    else if (hn < 180) { g1 = c; b1 = x; }
    else if (hn < 240) { g1 = x; b1 = c; }
    else if (hn < 300) { r1 = x; b1 = c; }
    else { r1 = c; b1 = x; }
    return rgbToHex((r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255);
  }

  function rgbToHsv(r, g, b) {
    const rn = r / 255, gn = g / 255, bn = b / 255;
    const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
    const d = max - min;
    let h = 0;
    const s = max === 0 ? 0 : d / max;
    const v = max;
    if (d !== 0) {
      if (max === rn) h = ((gn - bn) / d) + (gn < bn ? 6 : 0);
      else if (max === gn) h = ((bn - rn) / d) + 2;
      else h = ((rn - gn) / d) + 4;
      h /= 6;
    }
    return { h: Math.round(h * 360) % 360, s: s * 100, v: v * 100 };
  }

  function hsvToHex(h, s, v) {
    const hn = ((Number(h) % 360) + 360) % 360;
    const sn = clampNum(Number(s), 0, 100) / 100;
    const vn = clampNum(Number(v), 0, 100) / 100;
    const c = vn * sn;
    const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
    const m = vn - c;
    let r1 = 0, g1 = 0, b1 = 0;
    if (hn < 60) { r1 = c; g1 = x; }
    else if (hn < 120) { r1 = x; g1 = c; }
    else if (hn < 180) { g1 = c; b1 = x; }
    else if (hn < 240) { g1 = x; b1 = c; }
    else if (hn < 300) { r1 = x; b1 = c; }
    else { r1 = c; b1 = x; }
    return rgbToHex((r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255);
  }

  function hexToHslText(hex) {
    const rgb = hexToRgb(hex) || { r: 154, g: 116, b: 71 };
    const { h, s, l } = rgbToHsl(rgb.r, rgb.g, rgb.b);
    return `hsl(${h}, ${s}%, ${l}%)`;
  }

  function parseAnyColorToHex(str) {
    const s = String(str || '').trim();
    if (!s) return '';
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) {
      const rgb = hexToRgb(s);
      return rgb ? rgbToHex(rgb.r, rgb.g, rgb.b) : '';
    }
    const hslM = s.match(/^hsl\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)%\s*,\s*(\d+(?:\.\d+)?)%\s*\)$/i);
    if (hslM) {
      return hslToHex(Number(hslM[1]), Number(hslM[2]), Number(hslM[3]));
    }
    const rgbM = s.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
    if (rgbM) {
      return rgbToHex(Number(rgbM[1]), Number(rgbM[2]), Number(rgbM[3]));
    }
    return '';
  }

  function mixHex(hex1, hex2, weight1) {
    const c1 = hexToRgb(hex1) || { r: 154, g: 116, b: 71 };
    const c2 = hexToRgb(hex2) || { r: 255, g: 255, b: 255 };
    const w = clampNum(Number(weight1), 0, 1);
    return rgbToHex(
      c1.r * w + c2.r * (1 - w),
      c1.g * w + c2.g * (1 - w),
      c1.b * w + c2.b * (1 - w)
    );
  }

  function computePhoneSkinStyle(skinConfig) {
    if (!skinConfig || !skinConfig.customized) return '';
    const primary = parseAnyColorToHex(skinConfig.primary) || '#9A7447';
    const secondary = parseAnyColorToHex(skinConfig.secondary) || '#735735';
    const neutral = parseAnyColorToHex(skinConfig.neutral) || '#9C9C9C';
    const pRgb = hexToRgb(primary) || { r: 154, g: 116, b: 71 };
    const pHsl = rgbToHsl(pRgb.r, pRgb.g, pRgb.b);

    const navBg = mixHex(primary, '#FFFFFF', 0.24);
    const pageBg = mixHex(primary, '#FFFFFF', 0.04);
    const softBg = mixHex(primary, '#FFFFFF', 0.12);
    const borderCol = mixHex(neutral, '#FFFFFF', 0.32);
    const darkA = hslToHex(pHsl.h, Math.min(pHsl.s, 36), 14);
    const darkB = hslToHex(pHsl.h, Math.min(pHsl.s, 40), 21);
    const darkAccent = hslToHex(pHsl.h, Math.max(Math.min(pHsl.s, 78), 40), 70);

    return [
      `--pv-navbar-bg:${navBg}`,
      `--pv-navbar-ink:#181411`,
      `--pv-bg:${pageBg}`,
      `--pv-glow:linear-gradient(180deg, ${navBg} 0%, rgba(255,255,255,0) 100%)`,
      `--pv-header-bg:rgba(255,255,255,0.92)`,
      `--pv-card:#FFFFFF`,
      `--pv-card-border:${borderCol}`,
      `--pv-ink:#241E1A`,
      `--pv-muted:${neutral}`,
      `--pv-accent:${primary}`,
      `--pv-secondary:${secondary}`,
      `--pv-neutral:${neutral}`,
      `--pv-accent-soft:${softBg}`,
      `--pv-btn-bg:linear-gradient(135deg, ${primary} 0%, ${secondary} 100%)`,
      `--pv-dark-bg:linear-gradient(135deg, ${darkA} 0%, ${darkB} 100%)`,
      `--pv-dark-ink:#FFFFFF`,
      `--pv-dark-accent:${darkAccent}`,
      `--pv-tab-bg:#FFFFFF`
    ].join(';');
  }

  function extractBrandPaletteFromImage(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const sampleSize = 64;
          const sCanvas = document.createElement('canvas');
          sCanvas.width = sampleSize;
          sCanvas.height = sampleSize;
          const sCtx = sCanvas.getContext('2d');
          sCtx.clearRect(0, 0, sampleSize, sampleSize);
          sCtx.drawImage(img, 0, 0, sampleSize, sampleSize);
          const pixels = sCtx.getImageData(0, 0, sampleSize, sampleSize).data;

          const buckets = new Map();
          const grayFallback = new Map();
          for (let i = 0; i < pixels.length; i += 4) {
            const a = pixels[i + 3];
            if (a < 128) continue;
            const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
            const hsl = rgbToHsl(r, g, b);
            const key = `${r >> 4}-${g >> 4}-${b >> 4}`;
            if (hsl.l > 92 || hsl.l < 8) {
              const gEntry = grayFallback.get(key) || { r: 0, g: 0, b: 0, count: 0 };
              gEntry.r += r; gEntry.g += g; gEntry.b += b; gEntry.count += 1;
              grayFallback.set(key, gEntry);
              continue;
            }
            const weight = 0.25 + (hsl.s / 100) * 1.9;
            const entry = buckets.get(key) || { r: 0, g: 0, b: 0, count: 0, score: 0 };
            entry.r += r; entry.g += g; entry.b += b; entry.count += 1; entry.score += weight;
            buckets.set(key, entry);
          }

          let best = null;
          buckets.forEach(entry => {
            if (!best || entry.score > best.score) best = entry;
          });
          if (!best) {
            grayFallback.forEach(entry => {
              if (!best || entry.count > best.count) best = entry;
            });
          }

          let primary = '#9A7447';
          let secondary = '#735735';
          if (best && best.count > 0) {
            const avgR = best.r / best.count;
            const avgG = best.g / best.count;
            const avgB = best.b / best.count;
            const pHsl = rgbToHsl(avgR, avgG, avgB);
            const pS = pHsl.s >= 12 ? clampNum(pHsl.s, 32, 86) : pHsl.s;
            const pL = clampNum(pHsl.l, 32, 54);
            primary = hslToHex(pHsl.h, pS, pL);
            const secL = pL >= 42 ? clampNum(pL - 10, 22, 46) : clampNum(pL + 28, 52, 85);
            secondary = hslToHex(pHsl.h, clampNum(pS, 28, 90), secL);
          }

          const outCanvas = document.createElement('canvas');
          const ratio = Math.min(220 / Math.max(img.width, 1), 220 / Math.max(img.height, 1), 1);
          outCanvas.width = Math.max(1, Math.round(img.width * ratio));
          outCanvas.height = Math.max(1, Math.round(img.height * ratio));
          const oCtx = outCanvas.getContext('2d');
          oCtx.drawImage(img, 0, 0, outCanvas.width, outCanvas.height);
          const compressedDataUrl = outCanvas.toDataURL('image/png', 0.9);

          resolve({ primary, secondary, neutral: '#9C9C9C', compressedDataUrl });
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('Logo 图片读取失败'));
      img.src = dataUrl;
    });
  }

  const HOME_SECTIONS = [
    { key: 'hero', title: '品牌抬头与位置条', sub: '工作室名 · 奢华大标题 · 英文副标', toggleKey: null },
    { key: 'companyIntro', title: '使命 / 愿景 / 理念', sub: '横向三行金条白卡', toggleKey: 'companyIntro' },
    { key: 'brochure', title: '工作室电子名片横幅', sub: '黑金宣传单入口与一键转发', toggleKey: 'brochureBanner' },
    { key: 'serviceCompare', title: '服务对比（错层卡）', sub: '服务前 3 项 vs 服务后 3 项', toggleKey: 'serviceCompare' },
    { key: 'mentorCard', title: '导师名片与战绩卡', sub: '头像 · 徽章 · 金句 · 3项战绩', toggleKey: 'mentorCard' },
    { key: 'ctaBanner', title: '底部预约深色引导卡', sub: '转化主标 · 人群副标 · 预约按钮', toggleKey: 'ctaBanner' }
  ];

  const MINE_SECTIONS = [
    { key: 'mineAuth', title: '顶部权限与登录卡', sub: '访客提示 · 双端登录按钮 · 下单引导', toggleKey: null },
    { key: 'mineProfile', title: '首席顾问 IP 名片卡', sub: '头像 · 头衔 · 理念引言 · 3项战绩', toggleKey: 'showProfileCard' },
    { key: 'mineMenu', title: '官方服务与联系菜单', sub: '电子名片 · 微信 · 专线 · 入驻入口', toggleKey: null },
    { key: 'mineFaq', title: '常见问题 FAQ 与版权', sub: '折叠问答列表 · 底部版权信息', toggleKey: 'showFaq' }
  ];

  function pvSvg(name) {
    const icons = {
      home: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>',
      cases: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5"/></svg>',
      services: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
      mine: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.6-3.8 5-5.5 8-5.5s6.4 1.7 8 5.5"/></svg>',
      car: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M5 11l1.5-4.5A2 2 0 0 1 8.4 5h7.2a2 2 0 0 1 1.9 1.5L19 11h1a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-1a1.5 1.5 0 0 1-3 0H8a1.5 1.5 0 0 1-3 0H4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h1zm2.2 0h9.6l-.9-3H8.1l-.9 3z"/></svg>',
      plane: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>',
      bell: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a2 2 0 0 1 2 2c3.3.7 5 3.4 5 7v5l2 2v1H3v-1l2-2v-5c0-3.6 1.7-6.3 5-7a2 2 0 0 1 2-2zm-2.5 18h5a2.5 2.5 0 0 1-5 0z"/></svg>',
      avatarBust: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.5" r="3.6" fill="#FFFFFF" stroke="currentColor"/><path d="M5.5 20.5c1.2-3.6 3.6-5.2 6.5-5.2s5.3 1.6 6.5 5.2" fill="currentColor"/></svg>',
      search: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
      emptyBox: '<svg width="46" height="40" viewBox="0 0 64 56" fill="none"><path d="M10 18 18 8h28l8 10v24a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V18z" fill="#F2F3F5" stroke="#DCDFE6" stroke-width="2"/><path d="M10 18h14a8 8 0 0 0 16 0h14" stroke="#DCDFE6" stroke-width="2"/><rect x="24" y="29" width="16" height="3" rx="1.5" fill="#E4E7ED"/></svg>',
      msgBubble: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
      users: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
      pinTop: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m6 11 6-6 6 6"/><path d="M5 4h14"/></svg>'
    };
    return icons[name] || '';
  }

  function renderCounterInput(id, value, maxLen, extraClass = '', dataAttr = '') {
    const val = String(value == null ? '' : value);
    return `
      <div class="input-counter-wrap">
        <input ${id ? `id="${id}"` : ''} class="form-control ${extraClass}" ${dataAttr} maxlength="${maxLen}" placeholder="请输入" value="${String(val).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}" />
        <span class="input-counter">${val.length}/${maxLen}</span>
      </div>
    `;
  }

  function renderLearnEffectHelp(modeTitle, hintText, previewHtml, switchAttr) {
    return `
      <div class="cfg-hint-box">
        <span>${hintText}</span>
        <span class="effect-help-wrap">
          <button type="button" class="effect-help-btn js-effect-help-btn" title="查看展示效果">?</button>
          <div class="effect-popover">
            <div class="effect-popover-title">${modeTitle}</div>
            ${previewHtml}
            ${switchAttr ? `<button type="button" class="btn btn-outline btn-sm js-switch-preview-mode" ${switchAttr} style="width:100%;margin-top:8px;font-size:11px;padding:4px 8px;">在中间画布查看此状态 ›</button>` : ''}
          </div>
        </span>
      </div>
    `;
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
    const selSec = HOME_SECTIONS.some(x => x.key === state.acqSiteSelectedSection) ? state.acqSiteSelectedSection : 'hero';
    const onlinePublicProducts = (state.studioData.products || []).filter(p => p.status === 'online' && p.isPublic);
    const approvedCases = (state.studioData.cases || []).filter(c => c.status === 'approved' && c.featuredOnSite);

    let bodyHtml = '';
    if (subTab === 'home') {
      if (state.acqSiteBrochurePreview) {
        const br = draft.brochurePatch || {};
        const studioName = bp.navTitle || draft.navTitle || '咨询工作室';
        const mentorName = bp.mentorName || '首席导师';
        const brSections = Array.isArray(br.sections) ? br.sections : [];
        bodyHtml = `
          <div class="mp-subpage-bar">
            <button type="button" class="mp-back-btn js-pv-brochure-back">‹ 返回首页</button>
            <strong style="font-size:13px;color:var(--pv-ink);">电子宣传单演示</strong>
            <span style="width:48px;"></span>
          </div>

          <div style="background:#FFFFFF;border-radius:12px;padding:14px 13px;margin-bottom:10px;border:1px solid #EFE7DB;">
            ${br.coverImage ? `<img src="${escapeHtml(br.coverImage)}" style="width:100%;border-radius:8px;margin-bottom:10px;display:block;border:1px solid #EFE7DB;" />` : ''}
            <div style="font-size:16px;font-weight:700;color:#221D19;line-height:1.45;margin-bottom:8px;">${escapeHtml(br.title || `${studioName} · 机构简介与顾问服务方案`)}</div>
            <div style="display:flex;align-items:center;gap:6px;font-size:10.5px;color:#9A8F84;margin-bottom:12px;">
              <span>2026</span>
              <span>·</span>
              <span style="color:#8D6238;font-weight:600;">${escapeHtml(studioName)}</span>
              <span>·</span>
              <span>1,286 人看过 · 312 人转发</span>
            </div>

            <div style="display:flex;align-items:center;gap:10px;padding:10px;background:#FAF7F2;border:1px solid #EDE3D5;border-radius:10px;margin-bottom:12px;">
              ${br.avatar
                ? `<img src="${escapeHtml(br.avatar)}" style="width:38px;height:38px;border-radius:50%;object-fit:cover;flex-shrink:0;border:1px solid #EDE3D5;" />`
                : `<div class="mp-avatar-circle" style="width:38px;height:38px;flex-shrink:0;">${pvSvg('avatarBust')}</div>`}
              <div style="flex:1;min-width:0;">
                <div style="font-size:12.5px;font-weight:700;color:#221D19;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(studioName)}</div>
                <div style="font-size:10.5px;color:#7A6F64;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(br.tagline || bp.mission || '专注高客单商业模式设计与实战陪跑')}</div>
              </div>
              <div style="display:flex;gap:5px;flex-shrink:0;">
                <button type="button" class="js-pv-brochure-phone" style="border:1px solid #D9C8B2;background:#FFF;color:#6E5233;border-radius:999px;padding:4px 8px;font-size:10px;font-weight:600;cursor:pointer;">打电话</button>
                <button type="button" class="js-pv-brochure-wechat" style="border:none;background:#8D6238;color:#FFF;border-radius:999px;padding:4px 8px;font-size:10px;font-weight:600;cursor:pointer;">联系顾问</button>
              </div>
            </div>

            ${br.greeting ? `
              <div style="display:flex;gap:8px;padding:9px 10px;background:#FBF8F3;border-radius:8px;margin-bottom:12px;">
                <span style="width:3px;border-radius:2px;background:#B78952;flex-shrink:0;"></span>
                <div style="font-size:11.5px;color:#4B423B;line-height:1.6;">${escapeHtml(br.greeting)}</div>
              </div>
            ` : ''}

            <div style="background:linear-gradient(135deg,#251F1A 0%,#3A2F25 100%);border-radius:11px;padding:12px;color:#F8EFE2;margin-bottom:14px;">
              <div style="display:flex;align-items:center;gap:9px;margin-bottom:10px;">
                ${br.avatar
                  ? `<img src="${escapeHtml(br.avatar)}" style="width:34px;height:34px;border-radius:50%;object-fit:cover;flex-shrink:0;border:1px solid rgba(223,182,118,0.45);" />`
                  : `<div style="width:34px;height:34px;border-radius:50%;background:rgba(223,182,118,0.18);border:1px solid rgba(223,182,118,0.45);display:flex;align-items:center;justify-content:center;color:#DFB676;font-weight:700;font-size:13px;flex-shrink:0;">${escapeHtml(mentorName.slice(0, 1))}</div>`}
                <div style="min-width:0;">
                  <div style="font-size:13px;font-weight:700;color:#FFF6E8;">${escapeHtml(studioName)}</div>
                  <div style="font-size:10px;color:#CBBAA6;margin-top:2px;">${escapeHtml(bp.mentorTitle || `${mentorName} · 首席商业操盘顾问`)}</div>
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding-top:9px;border-top:1px solid rgba(255,255,255,0.12);text-align:center;">
                <div><div style="font-size:11px;font-weight:700;color:#E6C287;">一导师一系统</div><div style="font-size:9.5px;color:#B9A896;margin-top:2px;">独立空间隔离</div></div>
                <div><div style="font-size:11px;font-weight:700;color:#E6C287;">5 步闭环</div><div style="font-size:9.5px;color:#B9A896;margin-top:2px;">过程留档交付</div></div>
                <div><div style="font-size:11px;font-weight:700;color:#E6C287;">100%</div><div style="font-size:9.5px;color:#B9A896;margin-top:2px;">客户隐私保护</div></div>
              </div>
            </div>

            <div style="display:flex;flex-direction:column;gap:12px;">
              ${brSections.length ? brSections.map(sec => `
                <div>
                  ${sec.heading ? `<div style="font-size:13px;font-weight:700;color:#221D19;margin-bottom:5px;display:flex;align-items:center;gap:6px;"><span style="width:3px;height:12px;border-radius:2px;background:#8D6238;display:inline-block;"></span>${escapeHtml(sec.heading)}</div>` : ''}
                  ${sec.imageTitle ? `<div style="font-size:13.5px;font-weight:700;color:#B83227;line-height:1.45;margin:4px 0 6px;">${escapeHtml(sec.imageTitle)}</div>` : ''}
                  ${sec.image ? `<img src="${escapeHtml(sec.image)}" style="width:100%;border-radius:8px;margin-bottom:7px;display:block;border:1px solid #EFE7DB;" />` : ''}
                  ${sec.content ? `<div style="font-size:11.5px;color:#4B423B;line-height:1.7;white-space:pre-line;">${escapeHtml(sec.content)}</div>` : ''}
                </div>
              `).join('') : '<div style="font-size:11.5px;color:#9A8F84;text-align:center;padding:16px 0;">暂无正文段落，可在右侧点击「+ 添加段落」</div>'}
            </div>
          </div>

          <div style="background:#FAF5EC;border:1px solid #E9DAC4;border-radius:12px;padding:12px;margin-bottom:10px;text-align:center;">
            <div style="font-size:13px;font-weight:700;color:#2B231D;">想进一步了解合作与实战案例？</div>
            <div style="font-size:10.5px;color:#7A6F64;margin:4px 0 10px;">查看同赛道标杆战果或进入服务产品方案</div>
            <div style="display:flex;gap:8px;">
              <button type="button" class="js-pv-brochure-cases" style="flex:1;padding:7px 8px;border-radius:999px;border:1px solid #C8AA82;background:#FFF;color:#7A542E;font-size:11px;font-weight:600;cursor:pointer;">看实战案例 ›</button>
              <button type="button" class="js-pv-brochure-learn" style="flex:1;padding:7px 8px;border-radius:999px;border:none;background:#8D6238;color:#FFF;font-size:11px;font-weight:600;cursor:pointer;">查看服务方案 ›</button>
            </div>
          </div>

          <div style="display:flex;gap:8px;padding:8px 10px;background:#FFFFFF;border:1px solid #EFE7DB;border-radius:12px;margin-bottom:6px;">
            <button type="button" class="js-pv-brochure-wechat" style="flex:1;padding:8px;border-radius:999px;border:1px solid #D9C8B2;background:#FAF7F2;color:#5C4630;font-size:11.5px;font-weight:600;cursor:pointer;">💬 联系顾问</button>
            <button type="button" class="js-pv-brochure-share" style="flex:1.25;padding:8px;border-radius:999px;border:none;background:linear-gradient(135deg,#2C241D,#4A3A2B);color:#F6E2C0;font-size:11.5px;font-weight:600;cursor:pointer;">↪ 点击分享给好友</button>
          </div>
        `;
      } else if (!draft.enabled) {
        bodyHtml = `
          <div class="mp-value-card" style="text-align:center;padding:42px 18px;">
            <div style="font-size:14px;font-weight:700;margin-bottom:6px;">首页展示已关闭</div>
            <div style="font-size:11.5px;color:var(--pv-muted);line-height:1.6;">可在左侧结构栏重新开启「启用首页」。</div>
          </div>
        `;
      } else {
        const heroInner = `
          <div>
            <div class="mp-studio-strip">
              <span style="font-weight:600;">📍 ${escapeHtml(draft.navTitle || '岩姐咨询')}</span>
            </div>
            <div class="mp-brand-section">
              <div class="mp-brand-title">${escapeHtml(bp.brandName || draft.navTitle || '咨询工作室')}</div>
              <div class="mp-brand-subtitle">${escapeHtml(bp.brandSubtitle || 'PRIVATE CONSULTING STUDIO')}</div>
            </div>
          </div>
        `;
        bodyHtml += wrapPreviewSection('hero', '品牌抬头', selSec === 'hero', heroInner);

        if (hm.companyIntro !== false) {
          const introInner = `
            <div class="mp-value-card">
              <div class="mp-value-item">
                <div class="mp-value-label-box"><span class="mp-gold-bar"></span><span class="mp-value-label">使命</span></div>
                <div class="mp-value-desc">${escapeHtml(bp.mission || '让高价值品牌与知识IP打造可持续增长的商业闭环')}</div>
              </div>
              <div class="mp-divider"></div>
              <div class="mp-value-item">
                <div class="mp-value-label-box"><span class="mp-gold-bar"></span><span class="mp-value-label">愿景</span></div>
                <div class="mp-value-desc">${escapeHtml(bp.vision || '让每一份专业经验都实现高溢价精准变现')}</div>
              </div>
              <div class="mp-divider"></div>
              <div class="mp-value-item">
                <div class="mp-value-label-box"><span class="mp-gold-bar"></span><span class="mp-value-label">理念</span></div>
                <div class="mp-value-desc">${escapeHtml(bp.philosophy || '所有行业都值得用奢侈品思维重做一遍')}</div>
              </div>
            </div>
          `;
          bodyHtml += wrapPreviewSection('companyIntro', '使命愿景理念', selSec === 'companyIntro', introInner);
        }

        if (hm.brochureBanner !== false) {
          const broInner = `
            <div class="mp-brochure-card">
              <div style="flex:1;min-width:0;">
                <span class="mp-be-badge">工作室电子名片</span>
                <div style="font-size:13.5px;font-weight:600;color:#FFF7EB;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">📖 ${escapeHtml(draft.brochurePatch.title || `${draft.navTitle} · 简介宣传单`)}</div>
                <div style="font-size:10.5px;color:#C7B9A8;margin-top:2px;">含顾问联系名片与一键转发好友卡片</div>
              </div>
              <div class="mp-be-btn js-pv-open-brochure" style="cursor:pointer;">查看/转发 ›</div>
            </div>
          `;
          bodyHtml += wrapPreviewSection('brochure', '电子名片横幅', selSec === 'brochure', broInner);
        }

        if (hm.serviceCompare !== false) {
          const befores = draft.beforeItems || ['客单低', '很辛苦', '不赚钱'];
          const afters = draft.afterItems || [];
          const cmpInner = `
            <div>
              <div class="mp-section-header">
                <div class="mp-section-title">服务对比</div>
                <div class="mp-section-indicator"></div>
              </div>
              <div class="mp-contrast-wrapper">
                <div class="mp-before-card">
                  <div class="mp-before-title">服务前</div>
                  <div class="mp-before-items">
                    ${befores.map(txt => `<div>${escapeHtml(txt)}</div>`).join('')}
                  </div>
                </div>
                <div class="mp-after-card">
                  <div class="mp-after-title">服务后</div>
                  ${afters.map(item => `
                    <div class="mp-feature-row">
                      <div class="mp-icon-circle">${pvSvg(item.icon || 'car')}</div>
                      <div>
                        <div class="mp-feature-title">${escapeHtml(item.title)}</div>
                        <div class="mp-feature-desc">${escapeHtml(item.desc)}</div>
                      </div>
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>
          `;
          bodyHtml += wrapPreviewSection('serviceCompare', '服务对比', selSec === 'serviceCompare', cmpInner);
        }

        if (hm.mentorCard !== false) {
          const mentorInner = `
            <div class="mp-mentor-card">
              <div style="display:flex;align-items:center;gap:12px;">
                <div class="mp-avatar-circle">${pvSvg('avatarBust')}</div>
                <div style="flex:1;min-width:0;">
                  <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
                    <span style="font-size:18px;font-weight:600;color:var(--pv-ink);">${escapeHtml(bp.mentorName || '岩姐')}</span>
                    <span class="mp-mentor-badge">${escapeHtml(bp.mentorBadge || '严选入驻导师')}</span>
                  </div>
                  <div style="font-size:11.5px;color:var(--pv-muted);font-style:italic;line-height:1.4;">${escapeHtml(bp.mentorMotto || '“把每次咨询过程留档成确定性业绩战果。”')}</div>
                </div>
              </div>
              <div class="mp-stats-row">
                <div style="text-align:center;"><div class="mp-stat-num">${escapeHtml(bp.stat1Num || '100+')}</div><div class="mp-stat-tag">${escapeHtml(bp.stat1Tag || '深度陪跑学员')}</div></div>
                <div class="mp-stat-split"></div>
                <div style="text-align:center;"><div class="mp-stat-num">${escapeHtml(bp.stat2Num || '5倍+')}</div><div class="mp-stat-tag">${escapeHtml(bp.stat2Tag || '平均客单提升')}</div></div>
                <div class="mp-stat-split"></div>
                <div style="text-align:center;"><div class="mp-stat-num">${escapeHtml(bp.stat3Num || '98%')}</div><div class="mp-stat-tag">${escapeHtml(bp.stat3Tag || '交付好评率')}</div></div>
              </div>
            </div>
          `;
          bodyHtml += wrapPreviewSection('mentorCard', '导师背书卡', selSec === 'mentorCard', mentorInner);
        }

        if (hm.ctaBanner !== false) {
          const cta = draft.ctaBanner || {};
          const ctaInner = `
            <div class="mp-cta-banner">
              <div style="font-size:16px;font-weight:500;color:#EBDCCB;letter-spacing:1px;margin-bottom:5px;">${escapeHtml(cta.main || '打破低客单内卷，重构你的商业底盘')}</div>
              <div style="font-size:11px;color:#A39689;">${escapeHtml(cta.sub || '仅限创始人 / 转型期企业主 / 高净值IP申请')}</div>
              <div class="mp-gold-btn">${escapeHtml(cta.btnText || '预约 1V1 深度问诊')}</div>
            </div>
          `;
          bodyHtml += wrapPreviewSection('ctaBanner', '底部预约卡', selSec === 'ctaBanner', ctaInner);
        }
      }
    } else if (subTab === 'cases') {
      const cc = draft.casesConfig || {};
      const allApproved = (state.studioData.cases || []).filter(c => c.status === 'approved');
      const excellentSet = new Set(cc.excellentCaseIds || []);
      const excellentCases = allApproved.filter(c => excellentSet.has(c.id));
      const siteTags = Array.isArray(state.studioData.caseTags) ? state.studioData.caseTags : [];
      const clientDetailCase = state.acqSiteCaseClientDetailId ? allApproved.find(c => c.id === state.acqSiteCaseClientDetailId) : null;

      if (state.acqSiteCaseSearchOpen) {
        const sType = state.acqSiteCaseSearchType || 'content';
        const kw = (state.acqSiteCaseSearchKw || '').trim().toLowerCase();
        const searchHits = kw ? allApproved.filter(c => {
          if (sType === 'nickname') return String(c.nickname || '').toLowerCase().includes(kw);
          return `${c.title || ''} ${c.content || ''} ${(c.tags || []).join(' ')} ${c.productName || ''}`.toLowerCase().includes(kw);
        }) : [];
        bodyHtml = `
          <div class="mp-subpage-bar">
            <button type="button" class="mp-back-btn js-pv-case-back">‹ 返回</button>
            <strong style="font-size:13.5px;color:var(--pv-ink);">案例搜索</strong>
            <span style="width:36px;"></span>
          </div>
          <div class="mp-case-search-row">
            <select id="pvCaseSearchType" class="mp-case-search-select">
              <option value="content" ${sType === 'content' ? 'selected' : ''}>按内容</option>
              <option value="nickname" ${sType === 'nickname' ? 'selected' : ''}>按昵称</option>
            </select>
            <input id="pvCaseSearchInput" class="mp-case-search-input" placeholder="请输入搜索关键词" value="${escapeHtml(state.acqSiteCaseSearchKw || '')}" />
          </div>
          ${kw ? `
            <div style="font-size:12px;font-weight:700;color:var(--pv-ink);margin:10px 0 8px;">搜索结果 (${searchHits.length})</div>
            ${searchHits.length ? searchHits.map(c => `
              <div class="mp-value-card" style="margin-bottom:8px;padding:12px;">
                <div style="font-size:13px;font-weight:700;color:var(--pv-ink);">${escapeHtml(c.title)}</div>
                <div style="font-size:11px;color:var(--pv-accent);margin:3px 0;">${escapeHtml(c.nickname)}${c.metricHighlight ? ` · ${escapeHtml(c.metricHighlight)}` : ''}</div>
                <div style="font-size:11px;color:var(--pv-muted);line-height:1.5;">${escapeHtml((c.content || '').slice(0, 68))}...</div>
              </div>
            `).join('') : '<div class="mp-empty-hint">暂无数据</div>'}
          ` : `
            <div class="mp-search-block">
              <div class="mp-search-block-title">热门标签</div>
              ${siteTags.length ? `<div class="mp-tag-pills">${siteTags.map(t => `<button type="button" class="mp-tag-pill js-pv-search-kw" data-kw="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join('')}</div>` : '<div class="mp-empty-hint">暂无数据</div>'}
            </div>
            <div class="mp-search-block">
              <div class="mp-search-block-title">产品案例</div>
              ${onlinePublicProducts.length ? `<div class="mp-tag-pills">${onlinePublicProducts.map(p => `<button type="button" class="mp-tag-pill js-pv-search-kw" data-kw="${escapeHtml(p.name)}">${escapeHtml(p.name)}</button>`).join('')}</div>` : '<div class="mp-empty-hint">暂无数据</div>'}
            </div>
          `}
        `;
      } else if (clientDetailCase) {
        const clientCases = allApproved.filter(c => c.nickname === clientDetailCase.nickname || c.id === clientDetailCase.id);
        bodyHtml = `
          <div class="mp-subpage-bar">
            <button type="button" class="mp-back-btn js-pv-client-back">‹ 返回</button>
            <strong style="font-size:13.5px;color:var(--pv-ink);">优秀学员名片</strong>
            <span style="width:36px;"></span>
          </div>
          <div class="mp-mentor-card" style="margin-bottom:10px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <div class="mp-avatar-circle" style="width:46px;height:46px;">${pvSvg('avatarBust')}</div>
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:6px;">
                  <strong style="font-size:14.5px;color:var(--pv-ink);">${escapeHtml(clientDetailCase.nickname)}</strong>
                  <span class="mp-mentor-badge">${escapeHtml(cc.featuredClientTitle || '优秀学员')}</span>
                </div>
                <div style="font-size:11px;color:var(--pv-muted);margin-top:2px;">${escapeHtml(clientDetailCase.industry || '商业实战学员')}</div>
              </div>
            </div>
            ${clientDetailCase.metricHighlight ? `<div class="mp-slogan-line" style="margin:10px 0 0;">战果亮点：${escapeHtml(clientDetailCase.metricHighlight)}</div>` : ''}
          </div>
          <div style="font-size:12.5px;font-weight:700;color:var(--pv-ink);margin:8px 0;">TA 发布的案例 (${clientCases.length})</div>
          ${clientCases.map(c => `
            <div class="mp-value-card" style="margin-bottom:8px;padding:12px;">
              <div style="font-size:13px;font-weight:700;color:var(--pv-ink);">${escapeHtml(c.title)}</div>
              <div style="font-size:11.5px;color:var(--pv-muted);margin-top:4px;line-height:1.5;">${escapeHtml((c.content || '').slice(0, 72))}...</div>
            </div>
          `).join('')}
        `;
      } else {
        const sortMode = state.acqSiteCaseSort === 'latest' ? 'latest' : 'recommend';
        const sortedCases = approvedCases.slice().sort((a, b) => {
          if (sortMode === 'latest') {
            return String(b.updateTime || b.createTime || '').localeCompare(String(a.updateTime || a.createTime || ''));
          }
          return (Number(b.likes || 0) - Number(a.likes || 0)) || String(b.updateTime || '').localeCompare(String(a.updateTime || ''));
        });

        bodyHtml = `
          <div class="mp-case-canvas">
            <button type="button" class="mp-case-search-bar js-pv-open-case-search">
              <span>${pvSvg('search')}</span>
              <span style="font-size:12px;color:#9a8f84;">搜索学员昵称 / 战果关键词</span>
            </button>

            ${excellentCases.length > 0 ? `
              <div style="margin-bottom:14px;">
                <div class="mp-case-head-row" style="margin-bottom:8px;">
                  <strong class="mp-case-sec-title">${escapeHtml(cc.featuredClientTitle || '优秀学员')}</strong>
                  <span style="font-size:11px;color:var(--pv-muted);">点击查看名片与案例</span>
                </div>
                <div class="mp-excellent-list">
                  ${excellentCases.map(c => `
                    <button type="button" class="mp-excellent-card js-pv-open-client" data-id="${escapeHtml(c.id)}">
                      <div class="mp-exc-avatar">${escapeHtml((c.nickname || '学').slice(0, 1))}</div>
                      <div class="mp-exc-name">${escapeHtml(c.nickname)}</div>
                      <div class="mp-exc-sub">${escapeHtml(c.metricHighlight || c.industry || '标杆学员')}</div>
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            <div class="mp-case-head-row">
              <strong class="mp-case-sec-title">${escapeHtml(cc.successCaseTitle || '成功案例')}</strong>
              <div class="mp-case-sort-tabs">
                <button type="button" class="mp-case-sort-tab ${sortMode === 'recommend' ? 'active' : ''} js-pv-case-sort" data-sort="recommend">推荐</button>
                <button type="button" class="mp-case-sort-tab ${sortMode === 'latest' ? 'active' : ''} js-pv-case-sort" data-sort="latest">最新</button>
              </div>
            </div>

            ${sortedCases.length ? sortedCases.map(c => `
              <div class="mp-value-card" style="margin-bottom:10px;padding:13px;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                  <div style="font-size:13.5px;font-weight:700;color:var(--pv-ink);">${escapeHtml(c.title)}</div>
                  ${c.featuredOnSite ? '<span class="mp-case-chip">精选</span>' : ''}
                </div>
                <div style="font-size:11px;color:var(--pv-accent);font-weight:600;margin:4px 0;">${escapeHtml(c.nickname)}${c.metricHighlight ? ` ｜ ${escapeHtml(c.metricHighlight)}` : ''}</div>
                <div style="font-size:11.5px;color:var(--pv-muted);line-height:1.55;">${escapeHtml((c.content || '').slice(0, 72))}...</div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:10.5px;color:var(--pv-muted);">
                  <span>${(c.tags || []).slice(0, 2).map(t => `#${escapeHtml(t)}`).join(' ')}</span>
                  <span>👍 ${Number(c.likes || 0)}</span>
                </div>
              </div>
            `).join('') : '<div class="mp-empty-hint" style="padding:26px 0;">没有更多数据了</div>'}

            <div class="mp-tech-footer">果石空间提供技术支持</div>
            <button type="button" class="mp-case-fab js-pv-case-fab" title="客户提交案例入口">+</button>
          </div>
        `;
      }
    } else if (subTab === 'learn') {
      const lc = draft.learnConfig || {};
      const stCfg = lc.study || {};
      const ciCfg = lc.circle || {};
      const learnTab = state.acqSiteLearnSubTab === 'circle' ? 'circle' : 'study';
      const activeCircles = (state.studioData.circles || []).filter(c => c.status === 'active');
      const allCircles = state.studioData.circles || [];

      if (state.acqSiteLearnSubPage === 'productDetail') {
        const prod = onlinePublicProducts.find(p => p.id === state.acqSiteLearnDetailProductId) || onlinePublicProducts[0] || (state.studioData.products || [])[0];
        const linkedCircle = prod ? allCircles.find(c => c.productId === prod.id) : null;
        bodyHtml = prod ? `
          <div class="mp-subpage-bar">
            <button type="button" class="mp-back-btn js-pv-learn-back">‹ 返回</button>
            <strong style="font-size:13.5px;color:var(--pv-ink);">产品介绍</strong>
            <span style="width:36px;"></span>
          </div>
          <div class="mp-prod-detail-cover" style="${prod.coverUrl ? `background-image:linear-gradient(180deg, rgba(18,14,10,0.38) 0%, rgba(18,14,10,0.82) 100%), url('${escapeHtml(prod.coverUrl)}');background-size:cover;background-position:center;` : ''}">
            <div class="mp-prod-cover-badge">${escapeHtml(prod.category || '高客单产品')}</div>
            <div style="font-size:16px;font-weight:700;">${escapeHtml(prod.name)}</div>
            <div style="font-size:11px;opacity:0.86;margin-top:4px;">${Number(prod.price || 0) > 0 ? `¥${Number(prod.price).toLocaleString()}` : '免费领取'}</div>
          </div>
          <div class="mp-value-card" style="padding:12px;margin-bottom:10px;">
            <div style="font-size:14px;font-weight:700;color:var(--pv-ink);">${escapeHtml(prod.name)}</div>
            <div style="font-size:11.5px;color:var(--pv-muted);margin-top:4px;line-height:1.5;">${escapeHtml(prod.summary || '体系化陪跑产品交付路径')}</div>
            <div class="mp-prod-circle-entry js-pv-jump-circle">
              <span>💬 ${linkedCircle ? `${escapeHtml(linkedCircle.name)} · ${Number(linkedCircle.postCount || 0)} 条动态` : '关联讨论圈子 · 0 条动态'}</span>
              <span style="color:var(--pv-accent);font-weight:600;">浏览圈子 ›</span>
            </div>
          </div>
          <div class="mp-value-card" style="padding:12px;margin-bottom:12px;">
            <div style="font-size:12.5px;font-weight:700;color:var(--pv-ink);margin-bottom:8px;">目录 (${(prod.stages || []).length} 阶段)</div>
            ${(prod.stages || []).length ? (prod.stages || []).map((st, idx) => `
              <div style="padding:6px 0;border-bottom:1px dashed var(--pv-card-border);font-size:11.5px;">
                <strong style="color:var(--pv-ink);">${idx + 1}. ${escapeHtml(st.title)}</strong>
                <div style="color:var(--pv-muted);margin-top:2px;">共 ${(st.nodes || []).length} 个交付节点</div>
              </div>
            `).join('') : '<div style="font-size:11.5px;color:var(--pv-muted);">可在「服务 → 产品设计器」编排阶段目录</div>'}
          </div>
          <div class="mp-prod-detail-footer">
            <button type="button" class="mp-kefu-btn js-pv-contact-teacher">💬 客服</button>
            <button type="button" class="mp-learn-cta-btn js-pv-contact-teacher" style="flex:1;margin-top:0;">请联系老师</button>
          </div>
        ` : '<div class="mp-empty-hint">暂无产品</div>';
      } else if (state.acqSiteLearnSubPage === 'productHall') {
        const pf = state.acqSiteLearnPriceFilter || 'all';
        const hallList = onlinePublicProducts.filter(p => pf === 'free' ? Number(p.price || 0) <= 0 : (pf === 'paid' ? Number(p.price || 0) > 0 : true));
        bodyHtml = `
          <div class="mp-subpage-bar">
            <button type="button" class="mp-back-btn js-pv-learn-back">‹ 返回</button>
            <strong style="font-size:13.5px;color:var(--pv-ink);">产品大厅</strong>
            <span style="width:36px;"></span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <span style="font-size:12px;color:var(--pv-muted);">公开上架产品 (${hallList.length})</span>
            <div class="mp-learn-filter-pills">
              <button type="button" class="mp-filter-pill ${pf === 'all' ? 'active' : ''} js-pv-learn-filter" data-filter="all">全部</button>
              <button type="button" class="mp-filter-pill ${pf === 'free' ? 'active' : ''} js-pv-learn-filter" data-filter="free">免费</button>
              <button type="button" class="mp-filter-pill ${pf === 'paid' ? 'active' : ''} js-pv-learn-filter" data-filter="paid">付费</button>
            </div>
          </div>
          <div class="mp-learn-prod-grid">
            ${hallList.map(p => `
              <button type="button" class="mp-learn-prod-card js-pv-open-product" data-id="${escapeHtml(p.id)}">
                ${p.coverUrl
                  ? `<img class="mp-learn-prod-img" src="${escapeHtml(p.coverUrl)}" alt="${escapeHtml(p.name)}" />`
                  : `<div class="mp-learn-prod-thumb"><span>${escapeHtml((p.category || '课').slice(0, 2))}</span></div>`}
                <div class="mp-learn-prod-name">${escapeHtml(p.name)}</div>
                <div class="mp-learn-prod-price">${Number(p.price || 0) > 0 ? `￥${Number(p.price)}` : '免费'}</div>
              </button>
            `).join('') || '<div class="mp-empty-hint" style="grid-column:1/-1;">暂无符合条件的产品</div>'}
          </div>
        `;
      } else if (state.acqSiteLearnSubPage === 'circleCenter') {
        bodyHtml = `
          <div class="mp-subpage-bar">
            <button type="button" class="mp-back-btn js-pv-learn-back">‹ 返回</button>
            <strong style="font-size:13.5px;color:var(--pv-ink);">圈子中心</strong>
            <span style="width:36px;"></span>
          </div>
          <div style="font-size:12px;color:var(--pv-muted);margin-bottom:10px;">全部运营中的圈子 (${activeCircles.length})</div>
          ${activeCircles.map(c => `
            <div class="mp-learn-circle-item" style="margin-bottom:9px;">
              <div class="mp-circle-thumb">${escapeHtml((c.name || '圈').slice(0, 1))}</div>
              <div style="flex:1;min-width:0;">
                <div style="font-size:13px;font-weight:700;color:var(--pv-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.name)}</div>
                <div class="mp-circle-stats">
                  <span>${pvSvg('msgBubble')} ${Number(c.postCount || 0)}</span>
                  <span>${pvSvg('users')} ${Number(c.memberCount || 0)}</span>
                </div>
              </div>
              <span class="mp-case-chip">进入</span>
            </div>
          `).join('') || '<div class="mp-empty-hint">暂无运营中圈子</div>'}
        `;
      } else {
        let learnInner = '';
        if (learnTab === 'study') {
          const studyMode = state.acqSiteLearnPreviewMode === 'owned' ? 'owned' : 'empty';
          const pf = state.acqSiteLearnPriceFilter || 'all';
          const filteredRecs = onlinePublicProducts.filter(p => pf === 'free' ? Number(p.price || 0) <= 0 : (pf === 'paid' ? Number(p.price || 0) > 0 : true));
          if (studyMode === 'empty') {
            learnInner = `
              <div class="mp-learn-empty">
                <div>${pvSvg('emptyBox')}</div>
                <div class="mp-learn-empty-text">您还没有领取任何产品<br/>看看下方为你推荐的内容吧~</div>
              </div>
              <div class="mp-case-head-row" style="margin-bottom:10px;">
                <strong class="mp-case-sec-title">${escapeHtml(stCfg.recommendTitle || '为你推荐')}</strong>
                <div class="mp-learn-filter-pills">
                  <button type="button" class="mp-filter-pill ${pf === 'all' ? 'active' : ''} js-pv-learn-filter" data-filter="all">全部</button>
                  <button type="button" class="mp-filter-pill ${pf === 'free' ? 'active' : ''} js-pv-learn-filter" data-filter="free">免费</button>
                  <button type="button" class="mp-filter-pill ${pf === 'paid' ? 'active' : ''} js-pv-learn-filter" data-filter="paid">付费</button>
                </div>
              </div>
              <div class="mp-learn-prod-grid">
                ${filteredRecs.map(p => `
                  <button type="button" class="mp-learn-prod-card js-pv-open-product" data-id="${escapeHtml(p.id)}">
                    ${p.coverUrl
                      ? `<img class="mp-learn-prod-img" src="${escapeHtml(p.coverUrl)}" alt="${escapeHtml(p.name)}" />`
                      : `<div class="mp-learn-prod-thumb"><span>${escapeHtml((p.category || '课').slice(0, 2))}</span></div>`}
                    <div class="mp-learn-prod-name">${escapeHtml(p.name)}</div>
                    <div class="mp-learn-prod-price">${Number(p.price || 0) > 0 ? `￥${Number(p.price)}` : '免费'}</div>
                  </button>
                `).join('') || '<div class="mp-empty-hint" style="grid-column:1/-1;">暂无上架产品</div>'}
              </div>
            `;
          } else {
            const ownedList = onlinePublicProducts.slice(0, 3);
            learnInner = `
              <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
                ${ownedList.map(p => `
                  <button type="button" class="mp-learn-owned-item js-pv-open-product" data-id="${escapeHtml(p.id)}">
                    ${p.coverUrl
                      ? `<img class="mp-owned-thumb-img" src="${escapeHtml(p.coverUrl)}" alt="${escapeHtml(p.name)}" />`
                      : `<div class="mp-owned-thumb">${escapeHtml((p.category || '课').slice(0, 1))}</div>`}
                    <div style="flex:1;min-width:0;text-align:left;">
                      <div style="font-size:13px;font-weight:700;color:var(--pv-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(p.name)}</div>
                      <div style="font-size:11px;color:var(--pv-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${escapeHtml(p.summary || '已加入我的学习空间')}</div>
                    </div>
                    <span style="color:var(--pv-muted);font-weight:700;">···</span>
                  </button>
                `).join('') || '<div class="mp-empty-hint">暂无上架产品</div>'}
              </div>
              <button type="button" class="mp-learn-cta-btn outline js-pv-open-hall">▤ ${escapeHtml(stCfg.hallBtnText || '进入产品大厅')}</button>
            `;
          }
        } else {
          const circleMode = state.acqSiteCirclePreviewMode === 'empty' ? 'empty' : 'joined';
          if (circleMode === 'joined') {
            learnInner = `
              <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
                ${activeCircles.map((c, idx) => `
                  <div class="mp-learn-circle-item js-pv-open-circle-center" style="cursor:pointer;">
                    <div class="mp-circle-thumb">${escapeHtml((c.name || '圈').slice(0, 1))}</div>
                    <div style="flex:1;min-width:0;">
                      <div style="font-size:13.5px;font-weight:700;color:var(--pv-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.name)}</div>
                      <div class="mp-circle-stats">
                        <span>${pvSvg('msgBubble')} ${Number(c.postCount || 0)}</span>
                        <span>${pvSvg('users')} ${Number(c.memberCount || 0)}</span>
                        ${idx === 0 ? `<span title="置顶">${pvSvg('pinTop')}</span>` : ''}
                      </div>
                    </div>
                  </div>
                `).join('') || '<div class="mp-empty-hint">暂无已加入圈子</div>'}
              </div>
              <button type="button" class="mp-learn-cta-btn js-pv-open-circle-center">${pvSvg('msgBubble')} ${escapeHtml(ciCfg.centerBtnText || '前往圈子中心')}</button>
            `;
          } else {
            learnInner = `
              <div class="mp-learn-empty">
                <div>${pvSvg('emptyBox')}</div>
                <div class="mp-learn-empty-text">您还没有加入任何圈子<br/>看看下方为你推荐的圈子吧~</div>
              </div>
              <div class="mp-case-head-row" style="margin-bottom:10px;">
                <strong class="mp-case-sec-title">${escapeHtml(ciCfg.recommendTitle || '为你推荐')}</strong>
              </div>
              <div style="display:flex;flex-direction:column;gap:8px;">
                ${activeCircles.map(c => `
                  <div class="mp-learn-circle-item js-pv-open-circle-center" style="cursor:pointer;">
                    <div class="mp-circle-thumb">${escapeHtml((c.name || '圈').slice(0, 1))}</div>
                    <div style="flex:1;min-width:0;">
                      <div style="font-size:13px;font-weight:700;color:var(--pv-ink);">${escapeHtml(c.name)}</div>
                      <div class="mp-circle-stats">
                        <span>${pvSvg('msgBubble')} ${Number(c.postCount || 0)}</span>
                        <span>${pvSvg('users')} ${Number(c.memberCount || 0)}</span>
                      </div>
                    </div>
                    <span class="mp-case-chip">去看看</span>
                  </div>
                `).join('') || '<div class="mp-empty-hint">暂无运营中的圈子</div>'}
              </div>
            `;
          }
        }

        bodyHtml = `
          <div>
            <div class="mp-learn-tabs">
              <button type="button" class="mp-learn-tab ${learnTab === 'study' ? 'active' : ''} js-pv-learn-tab" data-ltab="study">${escapeHtml(stCfg.moduleTitle || '我的学习')}</button>
              <button type="button" class="mp-learn-tab ${learnTab === 'circle' ? 'active' : ''} js-pv-learn-tab" data-ltab="circle">${escapeHtml(ciCfg.moduleTitle || '我的圈子')}</button>
            </div>
            ${learnInner}
            <div class="mp-tech-footer">果石空间提供技术支持</div>
          </div>
        `;
      }
    } else {
      const mc = draft.mineConfig || {};
      const selMine = MINE_SECTIONS.some(x => x.key === state.acqSiteSelectedMineSection) ? state.acqSiteSelectedMineSection : 'mineAuth';
      const mineAuthInner = `
        <div>
          <div class="mp-auth-card" style="margin-bottom:10px;">
            <div style="display:flex;align-items:center;">
              <div class="mp-auth-avatar" style="font-size:18px;">🔒</div>
              <div style="flex:1;min-width:0;">
                <div style="font-size:15px;font-weight:600;color:var(--pv-ink);margin-bottom:3px;">${escapeHtml(mc.authTitle || '当前权限：未登录访客')}</div>
                <div style="font-size:11px;color:var(--pv-muted);line-height:1.45;">${escapeHtml(mc.authDesc || '为保护客户商业机密，登录后方可查阅专属咨询过程与交付方案')}</div>
              </div>
            </div>
            <div class="mp-auth-btns">
              <div class="mp-auth-btn primary">👤 ${escapeHtml(mc.clientBtnText || '客户账号登录')}</div>
              <div class="mp-auth-btn outline">🛠️ ${escapeHtml(mc.adminBtnText || '导师工作室登录')}</div>
            </div>
            <div style="margin-top:10px;text-align:center;font-size:11.5px;color:var(--pv-accent);font-weight:500;">${escapeHtml(mc.orderLinkText || '尚未立项？前往「服务」页在线下单 ›')}</div>
          </div>
          ${mc.showStudioStrip !== false ? `
            <div class="mp-mine-strip">
              <span style="font-weight:600;">当前门户：${escapeHtml(draft.navTitle || '岩姐咨询')}</span>
              <span style="color:var(--pv-accent);font-weight:600;">返回果石广场 ›</span>
            </div>
          ` : ''}
        </div>
      `;
      bodyHtml += wrapPreviewSection('mineAuth', '权限与登录', selMine === 'mineAuth', mineAuthInner);

      if (mc.showProfileCard !== false) {
        const mineProfInner = `
          <div class="mp-mentor-card">
            <div style="display:flex;align-items:center;gap:12px;">
              <div class="mp-avatar-circle">${pvSvg('avatarBust')}</div>
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:3px;">
                  <span style="font-size:18px;font-weight:600;color:var(--pv-ink);">${escapeHtml(bp.mentorName || '岩姐')}</span>
                  <span class="mp-mentor-badge">${escapeHtml(bp.mentorBadge || '严选入驻导师')}</span>
                </div>
                <div style="font-size:11.5px;color:var(--pv-muted);">${escapeHtml(bp.mentorTitle || '首席商业操盘顾问')}</div>
              </div>
            </div>
            <div class="mp-slogan-line">“${escapeHtml(bp.philosophy || '所有行业都值得用奢侈品思维重做一遍')}”</div>
            <div class="mp-stats-row" style="margin-top:0;">
              <div style="text-align:center;"><div class="mp-stat-num">${escapeHtml(bp.stat1Num || '100+')}</div><div class="mp-stat-tag">${escapeHtml(bp.stat1Tag || '深度陪跑学员')}</div></div>
              <div class="mp-stat-split"></div>
              <div style="text-align:center;"><div class="mp-stat-num">${escapeHtml(bp.stat2Num || '5倍+')}</div><div class="mp-stat-tag">${escapeHtml(bp.stat2Tag || '平均客单提升')}</div></div>
              <div class="mp-stat-split"></div>
              <div style="text-align:center;"><div class="mp-stat-num">${escapeHtml(bp.stat3Num || '98%')}</div><div class="mp-stat-tag">${escapeHtml(bp.stat3Tag || '交付好评率')}</div></div>
            </div>
          </div>
        `;
        bodyHtml += wrapPreviewSection('mineProfile', '顾问名片', selMine === 'mineProfile', mineProfInner);
      }

      const mineMenuInner = `
        <div class="mp-menu-card">
          <div class="mp-menu-row">
            <span style="font-size:13.5px;font-weight:500;color:var(--pv-ink);">📖 电子宣传单与获客名片</span>
            <span style="font-size:12px;color:var(--pv-accent);">查看 / 一键转发 <span style="color:#C0B7AC;">›</span></span>
          </div>
          <div class="mp-menu-row">
            <span style="font-size:13.5px;font-weight:500;color:var(--pv-ink);">💬 官方微信咨询</span>
            <span style="font-size:12px;color:var(--pv-accent);">${escapeHtml(bp.wechat || 'guoshi_space')} <span style="color:#C0B7AC;">›</span></span>
          </div>
          <div class="mp-menu-row">
            <span style="font-size:13.5px;font-weight:500;color:var(--pv-ink);">📞 VIP 咨询专线</span>
            <span style="font-size:12px;color:var(--pv-accent);">${escapeHtml(bp.phone || '13800000001')} <span style="color:#C0B7AC;">›</span></span>
          </div>
          ${mc.showPlatformEntries !== false ? `
            <div class="mp-menu-row">
              <span style="font-size:13.5px;font-weight:500;color:var(--pv-ink);">✨ 入驻果石空间（开通工作室）</span>
              <span style="font-size:12px;color:var(--pv-accent);">14天免费试用 <span style="color:#C0B7AC;">›</span></span>
            </div>
            <div class="mp-menu-row">
              <span style="font-size:13.5px;font-weight:500;color:var(--pv-ink);">🏛️ 果石空间总控台（平台方专用）</span>
              <span style="font-size:12px;color:var(--pv-accent);">开号 / 续费 <span style="color:#C0B7AC;">›</span></span>
            </div>
          ` : ''}
        </div>
      `;
      bodyHtml += wrapPreviewSection('mineMenu', '服务菜单', selMine === 'mineMenu', mineMenuInner);

      const faqs = mc.faqList || [];
      const mineFaqInner = `
        <div>
          ${mc.showFaq !== false ? `
            <div class="mp-faq-card">
              <div style="font-size:14.5px;font-weight:600;color:var(--pv-ink);text-align:center;margin-bottom:10px;letter-spacing:1px;">常 见 问 题 (FAQ)</div>
              ${faqs.map((f, idx) => `
                <div class="mp-faq-item js-pv-faq-toggle" data-idx="${idx}">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                    <span style="font-size:12.5px;font-weight:500;color:var(--pv-ink);flex:1;">${escapeHtml(f.q)}</span>
                    <span style="font-size:16px;color:var(--pv-accent);font-weight:700;">${f.open ? '−' : '+'}</span>
                  </div>
                  ${f.open ? `<div class="mp-faq-a">${escapeHtml(f.a)}</div>` : ''}
                </div>
              `).join('')}
            </div>
          ` : ''}
          <div class="mp-copyright">
            <div>${escapeHtml(draft.navTitle || '岩姐咨询')} · 果石空间入驻工作室</div>
            <div style="letter-spacing:1px;margin-top:2px;">${escapeHtml(bp.brandSubtitle || 'PRIVATE CONSULTING STUDIO')} © 2026</div>
          </div>
        </div>
      `;
      bodyHtml += wrapPreviewSection('mineFaq', 'FAQ 与版权', selMine === 'mineFaq', mineFaqInner);
    }

    const ccTitle = (draft.casesConfig && draft.casesConfig.tabTitle) || '案例';
    const lcTitle = (draft.learnConfig && draft.learnConfig.tabTitle) || '学习';
    const headerTitle = subTab === 'mine'
      ? `${draft.navTitle || '岩姐咨询'} · 我的`
      : (subTab === 'cases' ? ccTitle : (subTab === 'learn' ? lcTitle : (state.acqSiteBrochurePreview ? '电子宣传单' : (draft.navTitle || '岩姐咨询'))));

    return `
      <div class="phone-shell">
        <div class="phone-viewport theme-${escapeHtml(draft.activeTheme)}" style="${escapeHtml(computePhoneSkinStyle(draft.skinConfig))}">
          <div class="pv-wx-header">
            <div class="pv-status-row">
              <span>9:58</span>
              <span style="font-size:10px;opacity:0.75;">5G · 84%</span>
            </div>
            <div class="pv-nav-row">
              <span></span>
              <div class="pv-nav-title">${escapeHtml(headerTitle)}</div>
              <div class="pv-wx-capsule"><span>•••</span><span style="opacity:0.35;">|</span><span>◉</span></div>
            </div>
          </div>
          <div class="pv-scroll-body">${bodyHtml}</div>
          <div class="pv-tabbar">
            <button type="button" class="pv-tab-btn ${subTab === 'home' ? 'active' : ''}" data-pvtab="home">${pvSvg('home')}<span>首页</span></button>
            <button type="button" class="pv-tab-btn ${subTab === 'cases' ? 'active' : ''}" data-pvtab="cases">${pvSvg('cases')}<span>${escapeHtml(ccTitle)}</span></button>
            <button type="button" class="pv-tab-btn ${subTab === 'learn' ? 'active' : ''}" data-pvtab="learn">${pvSvg('services')}<span>${escapeHtml(lcTitle)}</span></button>
            <button type="button" class="pv-tab-btn ${subTab === 'mine' ? 'active' : ''}" data-pvtab="mine">${pvSvg('mine')}<span>我的</span></button>
          </div>
        </div>
      </div>
    `;
  }

  // ==================== 1. 展示：官网装修（1:1 复刻手机端小程序 3栏工作台） ====================
  function renderSiteView(container, ctx) {
    const { state, API, escapeHtml, showToast, copyText, openModal, closeModal } = ctx;
    const draft = ensureSiteDraft(state);
    const tid = ctx.getActiveTenantId();
    const featuredCases = (state.studioData.cases || []).filter(c => c.status === 'approved');
    const selSec = HOME_SECTIONS.some(x => x.key === state.acqSiteSelectedSection) ? state.acqSiteSelectedSection : 'hero';
    const selMine = MINE_SECTIONS.some(x => x.key === state.acqSiteSelectedMineSection) ? state.acqSiteSelectedMineSection : 'mineAuth';

    // 1) 左侧结构轨 / 视觉主题（皮肤配置）
    let railHtml = '';
    if (state.acqSiteTopTab === 'skin') {
      const sk = draft.skinConfig || { presetKey: 'champagne_gold', primary: '#9A7447', secondary: '#735735', neutral: '#9C9C9C', logoUrl: '' };
      const curPrimary = parseAnyColorToHex(sk.primary) || '#9A7447';
      const curSecondary = parseAnyColorToHex(sk.secondary) || '#735735';
      const curNeutral = parseAnyColorToHex(sk.neutral) || '#9C9C9C';
      const colorRows = [
        { slot: 'primary', label: '主题色', desc: '按钮、链接、强调元素', hex: curPrimary },
        { slot: 'secondary', label: '辅助色', desc: '标签、图标、次级操作', hex: curSecondary },
        { slot: 'neutral', label: '中性色', desc: '正文、分割线、边框', hex: curNeutral }
      ];
      railHtml = `
        <div class="skin-panel-scroll">
          <div class="skin-panel-intro">
            <div class="skin-panel-title">官网配色</div>
            <div class="skin-panel-sub">选择预设方案，或自定义主题色、辅助色与中性色，右侧实时查看效果</div>
          </div>

          <div class="skin-sec-head">
            <strong>预设配色方案</strong>
            <span>点击套用</span>
          </div>
          <div class="skin-preset-list">
            ${SKIN_PRESETS.map(p => `
              <button type="button" class="skin-preset-item ${sk.presetKey === p.key ? 'current' : ''} js-pick-skin-preset" data-preset="${p.key}">
                <span class="skin-preset-name">${p.name}</span>
                <span class="skin-swatch-dots">
                  <em class="skin-swatch-dot" style="background:${p.primary};"></em>
                  <em class="skin-swatch-dot" style="background:${p.secondary};"></em>
                  <em class="skin-swatch-dot" style="background:${p.neutral};"></em>
                </span>
              </button>
            `).join('')}
          </div>

          <div class="skin-sec-head">
            <strong>适配公司 logo</strong>
            <span>自动提取品牌色</span>
          </div>
          <div class="skin-logo-card">
            <div class="skin-logo-left">
              <div class="skin-logo-box js-trigger-logo-upload" title="点击上传公司 Logo">
                ${sk.logoUrl ? `<img src="${escapeHtml(sk.logoUrl)}" alt="公司 logo" />` : '+'}
              </div>
              <div class="skin-logo-meta">
                <div class="skin-logo-title">${sk.logoUrl ? '已上传公司 logo' : '未上传公司 logo'}</div>
                <div class="skin-logo-sub">${sk.logoUrl ? '已按 logo 主色自动生成配色' : '上传后可按 logo 主色自动生成配色'}</div>
              </div>
            </div>
            <div class="skin-logo-actions">
              <button type="button" class="skin-logo-btn" id="btnUploadSkinLogo">${sk.logoUrl ? '更换' : '去上传'}</button>
              ${sk.logoUrl ? '<button type="button" class="skin-logo-clear" id="btnClearSkinLogo">清除</button>' : ''}
            </div>
            <input type="file" id="skinLogoFileInput" accept="image/*" style="display:none;" />
          </div>

          <div class="skin-sec-head">
            <strong>配色方案</strong>
            <span>支持精细调整</span>
          </div>
          <div class="skin-color-list">
            ${colorRows.map(r => `
              <div class="skin-color-row" data-slot="${r.slot}">
                <div class="skin-color-meta">
                  <div class="skin-color-label">${r.label}</div>
                  <div class="skin-color-desc">${r.desc}</div>
                </div>
                <div class="skin-color-ctrl">
                  <span class="skin-hsl-text" data-hsl-for="${r.slot}">${hexToHslText(r.hex)}</span>
                  <button type="button" class="skin-swatch-btn js-open-skin-picker" data-slot="${r.slot}" title="点击精细调节 ${r.label}">
                    <span class="skin-swatch-fill" data-swatch-for="${r.slot}" style="background:${r.hex};">⌄</span>
                  </button>
                </div>
              </div>
            `).join('')}
          </div>

          <div class="skin-sec-head">
            <strong>效果预览</strong>
            <span></span>
          </div>
          <div class="skin-preview-stage">
            <div class="skin-preview-card">
              <div class="skin-pv-title" id="skinPvTitle" style="color:${curPrimary};">品牌标题</div>
              <div class="skin-pv-body">正文示例文本，用于展示整体配色的可读性。</div>
              <div class="skin-pv-actions">
                <span class="skin-pv-btn" id="skinPvBtn" style="background:${curPrimary};">主要按钮</span>
                <span class="skin-pv-aux" id="skinPvAux" style="color:${curSecondary};">辅助信息</span>
                <span class="skin-pv-neutral" id="skinPvNeutral" style="color:${curNeutral};border-color:${curNeutral};">中性色</span>
              </div>
            </div>
          </div>
        </div>
        <div class="skin-panel-footer">
          <button type="button" class="btn-save-skin" id="btnSaveSkin">保存皮肤</button>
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
            const on = sec.toggleKey ? draft.homeModules[sec.toggleKey] !== false : true;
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
          页面样式与手机端小程序完全同步，点击左侧模块或中间画布即可在右侧修改。
        </div>
      `;
    } else if (state.acqSiteSubTab === 'mine') {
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
          严格对齐小程序「我的」：登录权限卡、顾问 IP 名片、联系菜单与常见问题 FAQ。
        </div>
      `;
    } else if (state.acqSiteSubTab === 'cases') {
      const cc = draft.casesConfig || {};
      const excCount = (cc.excellentCaseIds || []).length;
      const siteCaseCount = (state.studioData.cases || []).filter(c => c.status === 'approved' && c.featuredOnSite).length;
      railHtml = `
        <div class="site-rail-head"><span>案例频道结构</span><span style="font-size:11px;color:#8d6238;">3个模块</span></div>
        <div class="layer-list">
          <div class="layer-item active">
            <div class="layer-item-meta">
              <div class="layer-item-title">标签栏与搜索</div>
              <div class="layer-item-sub">底栏名称：${escapeHtml(cc.tabTitle || '案例')}</div>
            </div>
            <span style="font-size:11px;color:#a29688;">固定</span>
          </div>
          <div class="layer-item">
            <div class="layer-item-meta">
              <div class="layer-item-title">${escapeHtml(cc.featuredClientTitle || '优秀学员')}</div>
              <div class="layer-item-sub">已设 ${excCount} 位优秀学员</div>
            </div>
          </div>
          <div class="layer-item">
            <div class="layer-item-meta">
              <div class="layer-item-title">${escapeHtml(cc.successCaseTitle || '成功案例')}</div>
              <div class="layer-item-sub">官网展示 ${siteCaseCount} 篇案例</div>
            </div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:14px;">
          <button type="button" class="btn btn-outline btn-sm" id="btnRailCaseSearch">🔍 预览案例搜索页</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnRailJumpCases">管理案例库 ›</button>
        </div>
      `;
    } else {
      const lc = draft.learnConfig || {};
      const lTab = state.acqSiteLearnSubTab === 'circle' ? 'circle' : 'study';
      const studyMode = state.acqSiteLearnPreviewMode === 'owned' ? 'owned' : 'empty';
      const circleMode = state.acqSiteCirclePreviewMode === 'empty' ? 'empty' : 'joined';
      railHtml = `
        <div class="site-rail-head"><span>学习频道结构</span><span style="font-size:11px;color:#8d6238;">2个子页</span></div>
        <div class="layer-list">
          <div class="layer-item ${lTab === 'study' ? 'active' : ''} js-rail-learn-tab" data-ltab="study">
            <div class="layer-item-meta">
              <div class="layer-item-title">${escapeHtml((lc.study && lc.study.moduleTitle) || '我的学习')}</div>
              <div class="layer-item-sub">未购推荐 + 产品大厅入口</div>
            </div>
            <span style="font-size:11px;color:#8d6238;">子页1</span>
          </div>
          <div class="layer-item ${lTab === 'circle' ? 'active' : ''} js-rail-learn-tab" data-ltab="circle">
            <div class="layer-item-meta">
              <div class="layer-item-title">${escapeHtml((lc.circle && lc.circle.moduleTitle) || '我的圈子')}</div>
              <div class="layer-item-sub">已加圈子 + 圈子中心入口</div>
            </div>
            <span style="font-size:11px;color:#8d6238;">子页2</span>
          </div>
        </div>
        <div style="margin-top:14px;padding:10px;background:#faf7f1;border-radius:10px;border:1px solid #ece3d5;">
          <div style="font-size:11.5px;font-weight:700;color:#5c5249;margin-bottom:8px;">当前画布预览状态</div>
          ${lTab === 'study' ? `
            <div style="display:flex;flex-direction:column;gap:6px;">
              <button type="button" class="btn btn-sm ${studyMode === 'empty' ? 'btn-primary' : 'btn-outline'} js-switch-preview-mode" data-kind="study" data-mode="empty">未领取（推荐态）</button>
              <button type="button" class="btn btn-sm ${studyMode === 'owned' ? 'btn-primary' : 'btn-outline'} js-switch-preview-mode" data-kind="study" data-mode="owned">已领取（大厅态）</button>
            </div>
          ` : `
            <div style="display:flex;flex-direction:column;gap:6px;">
              <button type="button" class="btn btn-sm ${circleMode === 'joined' ? 'btn-primary' : 'btn-outline'} js-switch-preview-mode" data-kind="circle" data-mode="joined">已加入（列表态）</button>
              <button type="button" class="btn btn-sm ${circleMode === 'empty' ? 'btn-primary' : 'btn-outline'} js-switch-preview-mode" data-kind="circle" data-mode="empty">未加入（推荐态）</button>
            </div>
          `}
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px;">
          <button type="button" class="btn btn-outline btn-sm" id="btnRailJumpProducts">管理服务产品 ›</button>
          <button type="button" class="btn btn-outline btn-sm" id="btnRailJumpCircles">管理圈子运营 ›</button>
        </div>
      `;
    }

    // 2) 右侧聚焦属性检查器
    let inspHtml = '';
    if (state.acqSiteTopTab === 'skin') {
      inspHtml = '';
    } else if (state.acqSiteSubTab === 'home') {
      if (selSec === 'hero') {
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">品牌抬头与位置条</strong>
            <span class="badge badge-gold">首页首屏</span>
          </div>
          <div class="form-group"><label class="form-label">导航标题 / 工作室名称 *</label><input id="siteNavTitle" class="form-control" value="${escapeHtml(draft.navTitle)}" /></div>
          <div class="form-group"><label class="form-label">首页大标题（支持空格奢华排版，如「岩 姐 咨 询」）</label><input id="siteBigName" class="form-control" value="${escapeHtml(draft.brandPatch.brandName)}" /></div>
          <div class="form-group"><label class="form-label">英文副标 (Subtitle)</label><input id="siteSubTitle" class="form-control" value="${escapeHtml(draft.brandPatch.brandSubtitle)}" /></div>
        `;
      } else if (selSec === 'companyIntro') {
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">使命 / 愿景 / 理念</strong>
            <label class="switch-toggle"><input type="checkbox" class="js-insp-toggle" data-key="companyIntro" ${draft.homeModules.companyIntro !== false ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          <div class="form-group"><label class="form-label">使命 (Mission)</label><textarea id="siteMission" class="form-control" style="min-height:66px;">${escapeHtml(draft.brandPatch.mission)}</textarea></div>
          <div class="form-group"><label class="form-label">愿景 (Vision)</label><textarea id="siteVision" class="form-control" style="min-height:66px;">${escapeHtml(draft.brandPatch.vision)}</textarea></div>
          <div class="form-group"><label class="form-label">理念 (Philosophy)</label><textarea id="sitePhil" class="form-control" style="min-height:66px;">${escapeHtml(draft.brandPatch.philosophy)}</textarea></div>
        `;
      } else if (selSec === 'brochure') {
        const brSections = Array.isArray(draft.brochurePatch.sections) ? draft.brochurePatch.sections : [];
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">工作室电子名片与宣传单</strong>
            <label class="switch-toggle"><input type="checkbox" class="js-insp-toggle" data-key="brochureBanner" ${draft.homeModules.brochureBanner !== false ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 11px;margin-bottom:12px;background:#faf4ea;border:1px solid #e6d5bc;border-radius:10px;">
            <div style="font-size:11.5px;color:#6e5233;line-height:1.45;">
              ${state.acqSiteBrochurePreview ? '中间画布正在 1:1 演示宣传单页，修改右侧实时生效' : '切换中间手机画布，实时查看电子宣传单演示效果'}
            </div>
            <button type="button" class="btn btn-sm ${state.acqSiteBrochurePreview ? 'btn-outline' : 'btn-primary'}" id="btnToggleBrochurePreview" style="white-space:nowrap;">
              ${state.acqSiteBrochurePreview ? '‹ 切回首页画布' : '👁️ 演示宣传单页'}
            </button>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
            <div style="border:1px dashed #D8CBB8;border-radius:8px;padding:8px;background:#FBF9F5;">
              <div style="font-size:11.5px;font-weight:700;color:#5c5249;margin-bottom:6px;">顶部封面图（可选）</div>
              ${draft.brochurePatch.coverImage
                ? `<img src="${escapeHtml(draft.brochurePatch.coverImage)}" style="width:100%;height:72px;object-fit:cover;border-radius:6px;display:block;margin-bottom:6px;border:1px solid #EFE7DB;" />`
                : `<div style="height:72px;border-radius:6px;background:#F3ECE2;display:flex;align-items:center;justify-content:center;font-size:11px;color:#9A8F84;margin-bottom:6px;">未设置封面图</div>`}
              <div style="display:flex;gap:5px;">
                <button type="button" class="btn btn-outline btn-sm" id="btnUploadBrCover" style="flex:1;padding:3px 6px;font-size:11px;">${draft.brochurePatch.coverImage ? '更换封面' : '上传封面'}</button>
                ${draft.brochurePatch.coverImage ? `<button type="button" class="mini-icon-btn" id="btnClearBrCover" style="font-size:11px;">清除</button>` : ''}
              </div>
            </div>
            <div style="border:1px dashed #D8CBB8;border-radius:8px;padding:8px;background:#FBF9F5;">
              <div style="font-size:11.5px;font-weight:700;color:#5c5249;margin-bottom:6px;">名片头像 / Logo</div>
              ${draft.brochurePatch.avatar
                ? `<div style="height:72px;display:flex;align-items:center;justify-content:center;margin-bottom:6px;"><img src="${escapeHtml(draft.brochurePatch.avatar)}" style="width:64px;height:64px;object-fit:cover;border-radius:50%;border:1px solid #EFE7DB;" /></div>`
                : `<div style="height:72px;border-radius:6px;background:#F3ECE2;display:flex;align-items:center;justify-content:center;font-size:11px;color:#9A8F84;margin-bottom:6px;">默认头像</div>`}
              <div style="display:flex;gap:5px;">
                <button type="button" class="btn btn-outline btn-sm" id="btnUploadBrAvatar" style="flex:1;padding:3px 6px;font-size:11px;">${draft.brochurePatch.avatar ? '更换头像' : '上传头像'}</button>
                ${draft.brochurePatch.avatar ? `<button type="button" class="mini-icon-btn" id="btnClearBrAvatar" style="font-size:11px;">清除</button>` : ''}
              </div>
            </div>
          </div>
          <div class="form-group"><label class="form-label">电子宣传单主标题</label><input id="siteDocTitle" class="form-control" value="${escapeHtml(draft.brochurePatch.title)}" /></div>
          <div class="form-group"><label class="form-label">名片一句话简介</label><input id="siteDocTagline" class="form-control" value="${escapeHtml(draft.brochurePatch.tagline || '')}" placeholder="显示在名片头像下方" /></div>
          <div class="form-group"><label class="form-label">开篇欢迎导语</label><textarea id="siteDocGreet" class="form-control" style="min-height:66px;">${escapeHtml(draft.brochurePatch.greeting)}</textarea></div>
          <div class="form-group"><label class="form-label">加微信弹窗提示语</label><input id="siteDocWechatNote" class="form-control" value="${escapeHtml(draft.brochurePatch.wechatNote || '')}" placeholder="例如：添加时请备注【公司+行业】" /></div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin:12px 0 8px;">
            <span style="font-size:12.5px;font-weight:700;color:#5c5249;">宣传单正文段落 (${brSections.length})</span>
            <button type="button" class="btn btn-outline btn-sm" id="btnAddBrSec">+ 添加段落</button>
          </div>
          ${brSections.map((sec, idx) => `
            <div class="compare-edit-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <span style="font-size:11.5px;font-weight:700;color:#8d6238;">段落 ${idx + 1}</span>
                <button type="button" class="mini-icon-btn js-br-sec-del" data-idx="${idx}">删除</button>
              </div>
              <input class="form-control js-br-sec-heading" data-idx="${idx}" value="${escapeHtml(sec.heading || '')}" placeholder="段落小标题（可选），如：一、机构简介" style="padding:6px 8px;font-size:12.5px;font-weight:600;margin-bottom:6px;" />
              <input class="form-control js-br-sec-img-title" data-idx="${idx}" value="${escapeHtml(sec.imageTitle || '')}" placeholder="图片标题（可选，红色加粗显示在图片上方）" style="padding:6px 8px;font-size:12px;color:#B83227;font-weight:600;margin-bottom:6px;" />
              <div style="border:1px dashed #DFD3C2;border-radius:7px;padding:7px;background:#FBF9F5;margin-bottom:6px;">
                ${sec.image ? `<img src="${escapeHtml(sec.image)}" style="width:100%;max-height:130px;object-fit:contain;border-radius:6px;display:block;margin-bottom:6px;background:#FFF;border:1px solid #EFE7DB;" />` : ''}
                <div style="display:flex;gap:6px;align-items:center;">
                  <button type="button" class="btn btn-outline btn-sm js-br-sec-img-upload" data-idx="${idx}" style="padding:3px 9px;font-size:11px;">${sec.image ? '更换插图' : '+ 上传段落插图'}</button>
                  ${sec.image ? `<button type="button" class="mini-icon-btn js-br-sec-img-del" data-idx="${idx}" style="font-size:11px;">移除图片</button>` : `<span style="font-size:11px;color:#9A8F84;">支持导师海报、实战成果图等</span>`}
                </div>
              </div>
              <textarea class="form-control js-br-sec-content" data-idx="${idx}" placeholder="段落正文内容（可选）" style="min-height:76px;padding:6px 8px;font-size:12px;line-height:1.55;">${escapeHtml(sec.content || '')}</textarea>
            </div>
          `).join('')}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
            <button type="button" class="btn btn-primary btn-sm" id="btnInspWxacode">生成太阳码</button>
            <button type="button" class="btn btn-outline btn-sm" id="btnSiteCopyBrochure">复制电子名片路径</button>
          </div>
        `;
      } else if (selSec === 'serviceCompare') {
        const befores = draft.beforeItems || ['客单低', '很辛苦', '不赚钱'];
        const afters = draft.afterItems || [];
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">服务对比（错层卡）</strong>
            <label class="switch-toggle"><input type="checkbox" class="js-insp-toggle" data-key="serviceCompare" ${draft.homeModules.serviceCompare !== false ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          <div class="form-group">
            <label class="form-label">左侧「服务前」3 项短标签</label>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
              ${[0, 1, 2].map(i => `<input class="form-control js-before-item" data-idx="${i}" value="${escapeHtml(befores[i] || '')}" style="padding:7px 8px;font-size:12.5px;text-align:center;" />`).join('')}
            </div>
          </div>
          <div style="font-size:12px;font-weight:600;color:#7a6f64;margin-bottom:8px;">右侧「服务后」3 项图标与卖点</div>
          ${afters.map((it, idx) => `
            <div class="compare-edit-card">
              <div style="display:flex;gap:8px;margin-bottom:6px;">
                <select class="form-control js-after-icon" data-idx="${idx}" style="width:96px;padding:5px 8px;font-size:12px;">
                  <option value="car" ${it.icon === 'car' ? 'selected' : ''}>车辆图标</option>
                  <option value="plane" ${it.icon === 'plane' ? 'selected' : ''}>飞机图标</option>
                  <option value="bell" ${it.icon === 'bell' ? 'selected' : ''}>铃铛图标</option>
                </select>
                <input class="form-control js-after-title" data-idx="${idx}" value="${escapeHtml(it.title)}" placeholder="卖点主标题" style="flex:1;padding:5px 8px;font-size:12.5px;font-weight:700;" />
              </div>
              <input class="form-control js-after-desc" data-idx="${idx}" value="${escapeHtml(it.desc)}" placeholder="卖点说明" style="padding:6px 8px;font-size:12px;" />
            </div>
          `).join('')}
        `;
      } else if (selSec === 'mentorCard') {
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">导师名片与战绩卡</strong>
            <label class="switch-toggle"><input type="checkbox" class="js-insp-toggle" data-key="mentorCard" ${draft.homeModules.mentorCard !== false ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          <div class="two-col-grid">
            <div class="form-group"><label class="form-label">导师姓名 *</label><input id="siteMentor" class="form-control" value="${escapeHtml(draft.brandPatch.mentorName)}" /></div>
            <div class="form-group"><label class="form-label">导师认证徽章</label><input id="siteMentorBadge" class="form-control" value="${escapeHtml(draft.brandPatch.mentorBadge)}" /></div>
          </div>
          <div class="form-group"><label class="form-label">导师头衔描述</label><input id="siteMentorTitle" class="form-control" value="${escapeHtml(draft.brandPatch.mentorTitle)}" /></div>
          <div class="form-group"><label class="form-label">首页导师金句 (Motto)</label><textarea id="siteMentorMotto" class="form-control" style="min-height:58px;">${escapeHtml(draft.brandPatch.mentorMotto)}</textarea></div>
          <div style="font-size:12px;font-weight:600;color:#7a6f64;margin-bottom:8px;">3 项战绩数据（同步用于「我的」顾问卡）</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
            <input id="st1Num" class="form-control" value="${escapeHtml(draft.brandPatch.stat1Num)}" placeholder="数字1 如 100+" />
            <input id="st1Tag" class="form-control" value="${escapeHtml(draft.brandPatch.stat1Tag)}" placeholder="标签1" />
            <input id="st2Num" class="form-control" value="${escapeHtml(draft.brandPatch.stat2Num)}" placeholder="数字2 如 5倍+" />
            <input id="st2Tag" class="form-control" value="${escapeHtml(draft.brandPatch.stat2Tag)}" placeholder="标签2" />
            <input id="st3Num" class="form-control" value="${escapeHtml(draft.brandPatch.stat3Num)}" placeholder="数字3 如 98%" />
            <input id="st3Tag" class="form-control" value="${escapeHtml(draft.brandPatch.stat3Tag)}" placeholder="标签3" />
          </div>
        `;
      } else {
        const cta = draft.ctaBanner || {};
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">底部预约深色引导卡</strong>
            <label class="switch-toggle"><input type="checkbox" class="js-insp-toggle" data-key="ctaBanner" ${draft.homeModules.ctaBanner !== false ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          <div class="form-group"><label class="form-label">深色卡片主标题</label><input id="ctaMain" class="form-control" value="${escapeHtml(cta.main || '')}" /></div>
          <div class="form-group"><label class="form-label">适合人群副标题</label><input id="ctaSub" class="form-control" value="${escapeHtml(cta.sub || '')}" /></div>
          <div class="form-group"><label class="form-label">金色预约按钮文案</label><input id="ctaBtnTxt" class="form-control" value="${escapeHtml(cta.btnText || '')}" /></div>
        `;
      }
    } else if (state.acqSiteSubTab === 'cases') {
      const cc = draft.casesConfig || {};
      const excSet = new Set(cc.excellentCaseIds || []);
      inspHtml = `
        <div class="site-insp-header">
          <strong style="font-size:15px;">案例页配置</strong>
          <button type="button" class="btn btn-outline btn-sm" id="btnJumpCases">去案例库 ›</button>
        </div>

        <div class="cfg-block">
          <div class="cfg-block-title">标签栏</div>
          <div class="cfg-field-row">
            <span class="cfg-field-label">导航标题</span>
            ${renderCounterInput('caseTabTitle', cc.tabTitle || '案例', 2)}
          </div>
        </div>

        <div class="cfg-block">
          <div class="cfg-block-title">优秀客户</div>
          <div class="cfg-field-row">
            <span class="cfg-field-label">模块标题</span>
            ${renderCounterInput('caseFeaturedTitle', cc.featuredClientTitle || '优秀学员', 6)}
          </div>
          <div class="cfg-hint-box">此模块主要由企业自行决定哪些客户为优秀，设为优秀的客户将在此处展示，点击可查看该客户名片以及发布过的案例；</div>
          ${featuredCases.length ? `
            <div class="cfg-mini-list">
              <div style="font-size:11.5px;font-weight:600;color:#7a6f64;margin-bottom:6px;">设为优秀学员展示：</div>
              ${featuredCases.map(c => `
                <div class="cfg-mini-row">
                  <span class="cfg-mini-name">${escapeHtml(c.nickname)} · ${escapeHtml(c.title)}</span>
                  <label class="switch-toggle">
                    <input type="checkbox" class="js-site-case-excellent" data-id="${escapeHtml(c.id)}" ${excSet.has(c.id) ? 'checked' : ''} />
                    <span class="switch-track"></span>
                  </label>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <div class="cfg-block">
          <div class="cfg-block-title">成功案例</div>
          <div class="cfg-field-row">
            <span class="cfg-field-label">模块标题</span>
            ${renderCounterInput('caseSuccessTitle', cc.successCaseTitle || '成功案例', 6)}
          </div>
          <div class="cfg-hint-box">客户发布且企业审核通过的案例将会在此处展示。</div>
          ${featuredCases.length === 0 ? '<div style="color:#999;padding:12px;text-align:center;font-size:12px;">暂无已审核案例</div>' : `
            <div class="cfg-mini-list">
              <div style="font-size:11.5px;font-weight:600;color:#7a6f64;margin-bottom:6px;">允许在成功案例区展示：</div>
              ${featuredCases.map(c => `
                <div class="cfg-mini-row">
                  <span class="cfg-mini-name">${escapeHtml(c.title)}</span>
                  <label class="switch-toggle">
                    <input type="checkbox" class="js-site-case-feat" data-id="${escapeHtml(c.id)}" ${c.featuredOnSite ? 'checked' : ''} />
                    <span class="switch-track"></span>
                  </label>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      `;
    } else if (state.acqSiteSubTab === 'learn') {
      const lc = draft.learnConfig || {};
      const st = lc.study || {};
      const ci = lc.circle || {};
      const lTab = state.acqSiteLearnSubTab === 'circle' ? 'circle' : 'study';
      const onlineProducts = (state.studioData.products || []).filter(p => p.status === 'online' && p.isPublic);
      const activeCircles = (state.studioData.circles || []).filter(c => c.status === 'active');

      const studyModulePreview = `
        <div class="effect-wireframe">
          <div style="display:flex;justify-content:space-between;font-size:10px;border-bottom:1px solid #ece3d5;padding-bottom:4px;margin-bottom:6px;">
            <strong style="border-bottom:2px solid #8d6238;padding-bottom:2px;">我的学习</strong>
            <span style="color:#9a8f84;">我的圈子</span>
          </div>
          <div style="text-align:center;padding:8px 4px;background:#faf7f1;border-radius:6px;font-size:10px;color:#7a6f64;margin-bottom:6px;">您还没有领取任何产品</div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;margin-bottom:4px;"><strong>为你推荐</strong><span>全部 · 免费 · 付费</span></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;"><div style="height:26px;background:#e8dfd2;border-radius:4px;"></div><div style="height:26px;background:#e8dfd2;border-radius:4px;"></div></div>
        </div>
      `;
      const studyBtnPreview = `
        <div class="effect-wireframe">
          <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;"><div style="width:24px;height:24px;background:#dfd3c2;border-radius:4px;"></div><div style="flex:1;height:14px;background:#f3ede3;border-radius:3px;"></div></div>
          <div style="display:flex;gap:6px;align-items:center;margin-bottom:8px;"><div style="width:24px;height:24px;background:#dfd3c2;border-radius:4px;"></div><div style="flex:1;height:14px;background:#f3ede3;border-radius:3px;"></div></div>
          <div style="border:1px solid #d9cbb8;border-radius:999px;text-align:center;padding:3px;font-size:10px;font-weight:600;color:#5c5249;">▤ ${escapeHtml(st.hallBtnText || '进入产品大厅')}</div>
        </div>
      `;
      const circleModulePreview = `
        <div class="effect-wireframe">
          <div style="display:flex;justify-content:space-between;font-size:10px;border-bottom:1px solid #ece3d5;padding-bottom:4px;margin-bottom:6px;">
            <span style="color:#9a8f84;">我的学习</span>
            <strong style="border-bottom:2px solid #8d6238;padding-bottom:2px;">我的圈子</strong>
          </div>
          <div style="text-align:center;padding:8px 4px;background:#faf7f1;border-radius:6px;font-size:10px;color:#7a6f64;margin-bottom:6px;">您还没有加入任何圈子</div>
          <div style="font-size:10px;font-weight:700;margin-bottom:4px;">为你推荐</div>
          <div style="height:22px;background:#f3ede3;border-radius:4px;"></div>
        </div>
      `;
      const circleBtnPreview = `
        <div class="effect-wireframe">
          <div style="display:flex;gap:6px;align-items:center;margin-bottom:8px;"><div style="width:24px;height:24px;background:#dfd3c2;border-radius:4px;"></div><div style="flex:1;height:16px;background:#f3ede3;border-radius:3px;"></div></div>
          <div style="background:#8d6238;color:#fff;border-radius:999px;text-align:center;padding:4px;font-size:10px;font-weight:600;">💬 ${escapeHtml(ci.centerBtnText || '前往圈子中心')}</div>
        </div>
      `;

      inspHtml = `
        <div class="site-insp-header">
          <strong style="font-size:15px;">学习页配置</strong>
          <button type="button" class="btn btn-outline btn-sm" id="btnJumpProducts">产品与圈子 ›</button>
        </div>

        <div class="cfg-block">
          <div class="cfg-block-title">标签栏</div>
          <div class="cfg-field-row">
            <span class="cfg-field-label">导航标题</span>
            ${renderCounterInput('learnTabTitle', lc.tabTitle || '学习', 2)}
          </div>
        </div>

        <div class="sub-underline-tabs">
          <button type="button" class="sub-underline-tab ${lTab === 'study' ? 'active' : ''} js-insp-learn-tab" data-ltab="study">我的学习</button>
          <button type="button" class="sub-underline-tab ${lTab === 'circle' ? 'active' : ''} js-insp-learn-tab" data-ltab="circle">我的圈子</button>
        </div>

        ${lTab === 'study' ? `
          <div class="cfg-block">
            <div class="cfg-field-row">
              <span class="cfg-field-label">模块标题</span>
              ${renderCounterInput('learnStudyTitle', st.moduleTitle || '我的学习', 6)}
            </div>
            <div class="cfg-hint-box">此模块主要展示用户领取/购买过的产品服务</div>

            <div class="cfg-field-row" style="margin-top:12px;">
              <span class="cfg-field-label">模块标题</span>
              ${renderCounterInput('learnStudyRecTitle', st.recommendTitle || '为你推荐', 6)}
            </div>
            ${renderLearnEffectHelp('模块展示效果', '用户未购买产品时，下方推荐展示企业上架的产品', studyModulePreview, 'data-kind="study" data-mode="empty"')}

            <div class="cfg-field-row" style="margin-top:12px;">
              <span class="cfg-field-label">按钮标题</span>
              ${renderCounterInput('learnStudyHallBtn', st.hallBtnText || '进入产品大厅', 6)}
            </div>
            ${renderLearnEffectHelp('按钮展示效果', '点击将会展示企业创建的所有公开且上架的产品', studyBtnPreview, 'data-kind="study" data-mode="owned"')}
          </div>
          <div class="cfg-mini-list">
            <div style="font-size:11.5px;font-weight:600;color:#7a6f64;margin-bottom:6px;">当前公开上架产品 (${onlineProducts.length})：</div>
            ${onlineProducts.map(p => `
              <div class="cfg-mini-row">
                <span class="cfg-mini-name">${escapeHtml(p.name)}</span>
                <span style="font-size:12px;color:#8d6238;font-weight:700;">${Number(p.price || 0) > 0 ? `¥${Number(p.price)}` : '免费'}</span>
              </div>
            `).join('') || '<div style="font-size:12px;color:#999;">暂无公开上架产品</div>'}
          </div>
        ` : `
          <div class="cfg-block">
            <div class="cfg-field-row">
              <span class="cfg-field-label">模块标题</span>
              ${renderCounterInput('learnCircleTitle', ci.moduleTitle || '我的圈子', 6)}
            </div>
            <div class="cfg-hint-box">此模块主要展示用户加入过的讨论圈子</div>

            <div class="cfg-field-row" style="margin-top:12px;">
              <span class="cfg-field-label">模块标题</span>
              ${renderCounterInput('learnCircleRecTitle', ci.recommendTitle || '为你推荐', 6)}
            </div>
            ${renderLearnEffectHelp('模块展示效果', '用户未加入圈子时，下方推荐展示企业运营中的圈子', circleModulePreview, 'data-kind="circle" data-mode="empty"')}

            <div class="cfg-field-row" style="margin-top:12px;">
              <span class="cfg-field-label">按钮标题</span>
              ${renderCounterInput('learnCircleCenterBtn', ci.centerBtnText || '前往圈子中心', 6)}
            </div>
            ${renderLearnEffectHelp('按钮展示效果', '点击将会展示企业创建的所有正在运营中的圈子', circleBtnPreview, 'data-kind="circle" data-mode="joined"')}
          </div>
          <div class="cfg-mini-list">
            <div style="font-size:11.5px;font-weight:600;color:#7a6f64;margin-bottom:6px;">当前运营中圈子 (${activeCircles.length})：</div>
            ${activeCircles.map(c => `
              <div class="cfg-mini-row">
                <span class="cfg-mini-name">${escapeHtml(c.name)}</span>
                <span style="font-size:11.5px;color:#7a6f64;">${Number(c.postCount || 0)}动态 · ${Number(c.memberCount || 0)}人</span>
              </div>
            `).join('') || '<div style="font-size:12px;color:#999;">暂无运营中圈子</div>'}
          </div>
        `}
      `;
    } else {
      const mc = draft.mineConfig || {};
      if (selMine === 'mineAuth') {
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">顶部权限与登录卡</strong>
            <span class="badge badge-gold">「我的」首屏</span>
          </div>
          <div class="form-group"><label class="form-label">未登录访客标题</label><input id="mAuthTitle" class="form-control" value="${escapeHtml(mc.authTitle || '')}" /></div>
          <div class="form-group"><label class="form-label">隐私保护说明</label><textarea id="mAuthDesc" class="form-control" style="min-height:62px;">${escapeHtml(mc.authDesc || '')}</textarea></div>
          <div class="two-col-grid">
            <div class="form-group"><label class="form-label">左按钮文案</label><input id="mClientBtn" class="form-control" value="${escapeHtml(mc.clientBtnText || '')}" /></div>
            <div class="form-group"><label class="form-label">右按钮文案</label><input id="mAdminBtn" class="form-control" value="${escapeHtml(mc.adminBtnText || '')}" /></div>
          </div>
          <div class="form-group"><label class="form-label">底部下单引导文案</label><input id="mOrderLink" class="form-control" value="${escapeHtml(mc.orderLinkText || '')}" /></div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:9px 11px;background:#faf7f1;border-radius:8px;">
            <span style="font-size:12.5px;font-weight:600;">显示「当前门户」提示条</span>
            <label class="switch-toggle"><input type="checkbox" class="js-mine-toggle" data-key="showStudioStrip" ${mc.showStudioStrip !== false ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
        `;
      } else if (selMine === 'mineProfile') {
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">首席顾问 IP 名片卡</strong>
            <label class="switch-toggle"><input type="checkbox" class="js-mine-toggle" data-key="showProfileCard" ${mc.showProfileCard !== false ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          <div class="two-col-grid">
            <div class="form-group"><label class="form-label">导师姓名 *</label><input id="siteMentor" class="form-control" value="${escapeHtml(draft.brandPatch.mentorName)}" /></div>
            <div class="form-group"><label class="form-label">认证徽章</label><input id="siteMentorBadge" class="form-control" value="${escapeHtml(draft.brandPatch.mentorBadge)}" /></div>
          </div>
          <div class="form-group"><label class="form-label">导师头衔</label><input id="siteMentorTitle" class="form-control" value="${escapeHtml(draft.brandPatch.mentorTitle)}" /></div>
          <div class="form-group"><label class="form-label">引语（同步首页「理念」）</label><textarea id="sitePhil" class="form-control" style="min-height:58px;">${escapeHtml(draft.brandPatch.philosophy)}</textarea></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <input id="st1Num" class="form-control" value="${escapeHtml(draft.brandPatch.stat1Num)}" placeholder="数字1" />
            <input id="st1Tag" class="form-control" value="${escapeHtml(draft.brandPatch.stat1Tag)}" placeholder="标签1" />
            <input id="st2Num" class="form-control" value="${escapeHtml(draft.brandPatch.stat2Num)}" placeholder="数字2" />
            <input id="st2Tag" class="form-control" value="${escapeHtml(draft.brandPatch.stat2Tag)}" placeholder="标签2" />
            <input id="st3Num" class="form-control" value="${escapeHtml(draft.brandPatch.stat3Num)}" placeholder="数字3" />
            <input id="st3Tag" class="form-control" value="${escapeHtml(draft.brandPatch.stat3Tag)}" placeholder="标签3" />
          </div>
        `;
      } else if (selMine === 'mineMenu') {
        inspHtml = `
          <div class="site-insp-header"><strong style="font-size:15px;">官方服务与联系菜单</strong></div>
          <div class="form-group"><label class="form-label">官方微信咨询微信号</label><input id="siteWechat" class="form-control" value="${escapeHtml(draft.brandPatch.wechat)}" /></div>
          <div class="form-group"><label class="form-label">VIP 咨询专线号码</label><input id="sitePhone" class="form-control" value="${escapeHtml(draft.brandPatch.phone)}" /></div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:#faf7f1;border-radius:8px;margin-bottom:14px;">
            <span style="font-size:12.5px;font-weight:600;">显示果石空间入驻与总控台入口</span>
            <label class="switch-toggle"><input type="checkbox" class="js-mine-toggle" data-key="showPlatformEntries" ${mc.showPlatformEntries !== false ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="btnInspWxacode">生成太阳码</button>
            <button type="button" class="btn btn-outline btn-sm" id="btnSiteCopyHome">复制首页路径</button>
            <button type="button" class="btn btn-outline btn-sm" id="btnSiteCopyBrochure">复制名片路径</button>
          </div>
        `;
      } else {
        const faqs = mc.faqList || [];
        inspHtml = `
          <div class="site-insp-header">
            <strong style="font-size:15px;">常见问题 FAQ 与版权</strong>
            <label class="switch-toggle"><input type="checkbox" class="js-mine-toggle" data-key="showFaq" ${mc.showFaq !== false ? 'checked' : ''} /><span class="switch-track"></span></label>
          </div>
          ${faqs.map((f, idx) => `
            <div class="compare-edit-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <span style="font-size:11.5px;font-weight:700;color:#8d6238;">Q${idx + 1}</span>
                <button type="button" class="mini-icon-btn js-faq-del" data-idx="${idx}">删除</button>
              </div>
              <input class="form-control js-faq-q" data-idx="${idx}" value="${escapeHtml(f.q)}" placeholder="问题标题" style="padding:6px 8px;font-size:12.5px;font-weight:600;margin-bottom:6px;" />
              <textarea class="form-control js-faq-a" data-idx="${idx}" placeholder="回答内容" style="min-height:58px;padding:6px 8px;font-size:12px;">${escapeHtml(f.a)}</textarea>
            </div>
          `).join('')}
          <button type="button" class="btn btn-outline btn-sm" id="btnAddFaq" style="margin-bottom:14px;">+ 添加一条 FAQ</button>
          <div class="form-group" style="margin-bottom:0;"><label class="form-label">底部英文版权副标</label><input id="siteSubTitle" class="form-control" value="${escapeHtml(draft.brandPatch.brandSubtitle)}" /></div>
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
              <button type="button" class="site-page-tab ${state.acqSiteSubTab === 'cases' ? 'active' : ''}" data-sub="cases">${escapeHtml((draft.casesConfig && draft.casesConfig.tabTitle) || '案例')}</button>
              <button type="button" class="site-page-tab ${state.acqSiteSubTab === 'learn' ? 'active' : ''}" data-sub="learn">${escapeHtml((draft.learnConfig && draft.learnConfig.tabTitle) || '学习')}</button>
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

      ${state.acqSiteTopTab === 'skin' ? `
        <div class="site-studio-grid skin-mode">
          <aside class="site-skin-panel">${railHtml}</aside>
          <section class="site-stage skin-stage">
            <div id="sitePhoneCanvas">${renderPhonePreviewHtml(draft, ctx)}</div>
          </section>
        </div>
      ` : `
        <div class="site-studio-grid">
          <aside class="site-rail">${railHtml}</aside>
          <section class="site-stage">
            <div id="sitePhoneCanvas">${renderPhonePreviewHtml(draft, ctx)}</div>
          </section>
          <aside class="site-inspector">${inspHtml}</aside>
        </div>
      `}
    `;

    function closeSkinPickerPopover() {
      const old = document.getElementById('skinPickerPopover');
      if (old) {
        if (typeof old.remove === 'function') old.remove();
        else if (old.parentNode && typeof old.parentNode.removeChild === 'function') old.parentNode.removeChild(old);
      }
    }
    closeSkinPickerPopover();

    function applySkinSlotInPlace(slot, hex) {
      const cleanHex = parseAnyColorToHex(hex) || '#9A7447';
      draft.skinConfig = draft.skinConfig || { customized: true, presetKey: 'custom', logoUrl: '', logoFileId: '', primary: '#9A7447', secondary: '#735735', neutral: '#9C9C9C' };
      draft.skinConfig[slot] = cleanHex;
      draft.skinConfig.customized = true;
      draft.skinConfig.presetKey = 'custom';
      container.querySelectorAll('.js-pick-skin-preset.current').forEach(el => el.classList.remove('current'));

      const hslEl = container.querySelector(`[data-hsl-for="${slot}"]`);
      if (hslEl) hslEl.textContent = hexToHslText(cleanHex);
      const swEl = container.querySelector(`[data-swatch-for="${slot}"]`);
      if (swEl) swEl.style.background = cleanHex;

      const pvTitle = document.getElementById('skinPvTitle');
      const pvBtn = document.getElementById('skinPvBtn');
      const pvAux = document.getElementById('skinPvAux');
      const pvNeutral = document.getElementById('skinPvNeutral');
      if (slot === 'primary') {
        if (pvTitle) pvTitle.style.color = cleanHex;
        if (pvBtn) pvBtn.style.background = cleanHex;
      } else if (slot === 'secondary') {
        if (pvAux) pvAux.style.color = cleanHex;
      } else if (slot === 'neutral') {
        if (pvNeutral) {
          pvNeutral.style.color = cleanHex;
          pvNeutral.style.borderColor = cleanHex;
        }
      }
      refreshCanvasOnly();
    }

    function openSkinColorPicker(slot, anchorBtn) {
      closeSkinPickerPopover();
      const sk = draft.skinConfig || { primary: '#9A7447', secondary: '#735735', neutral: '#9C9C9C' };
      const startHex = parseAnyColorToHex(sk[slot]) || '#9A7447';
      const startRgb = hexToRgb(startHex) || { r: 154, g: 116, b: 71 };
      let hsv = rgbToHsv(startRgb.r, startRgb.g, startRgb.b);

      const pop = document.createElement('div');
      pop.id = 'skinPickerPopover';
      pop.className = 'skin-picker-popover';
      pop.innerHTML = `
        <div class="sp-main">
          <div class="sp-sv-panel" id="spSvPanel" style="background-color:${hslToHex(hsv.h, 100, 50)};">
            <div class="sp-sv-white"></div>
            <div class="sp-sv-black"></div>
            <div class="sp-sv-cursor" id="spSvCursor" style="left:${hsv.s}%;top:${100 - hsv.v}%;"></div>
          </div>
          <div class="sp-hue-slider" id="spHueSlider">
            <div class="sp-hue-thumb" id="spHueThumb" style="top:${(hsv.h / 360) * 100}%;"></div>
          </div>
        </div>
        <div class="sp-footer">
          <input class="sp-hsl-input" id="spHslInput" value="${hexToHslText(startHex)}" />
          <button type="button" class="sp-btn-clear" id="spBtnClear">清空</button>
          <button type="button" class="sp-btn-ok" id="spBtnOk">确定</button>
        </div>
      `;
      document.body.appendChild(pop);

      const rect = anchorBtn.getBoundingClientRect();
      const left = Math.min(Math.max(12, rect.right - 312), window.innerWidth - 324);
      const top = (rect.bottom + 245 < window.innerHeight) ? (rect.bottom + 6) : Math.max(12, rect.top - 238);
      pop.style.left = `${left}px`;
      pop.style.top = `${top}px`;

      const svPanel = pop.querySelector('#spSvPanel');
      const svCursor = pop.querySelector('#spSvCursor');
      const hueSlider = pop.querySelector('#spHueSlider');
      const hueThumb = pop.querySelector('#spHueThumb');
      const hslInput = pop.querySelector('#spHslInput');

      function syncFromHsv(skipInputUpdate) {
        const hex = hsvToHex(hsv.h, hsv.s, hsv.v);
        svPanel.style.backgroundColor = hslToHex(hsv.h, 100, 50);
        svCursor.style.left = `${clampNum(hsv.s, 0, 100)}%`;
        svCursor.style.top = `${clampNum(100 - hsv.v, 0, 100)}%`;
        hueThumb.style.top = `${(clampNum(hsv.h, 0, 360) / 360) * 100}%`;
        if (!skipInputUpdate && hslInput) hslInput.value = hexToHslText(hex);
        applySkinSlotInPlace(slot, hex);
      }

      function handleSvDrag(ev) {
        const r = svPanel.getBoundingClientRect();
        const x = clampNum((ev.clientX - r.left) / Math.max(r.width, 1), 0, 1);
        const y = clampNum((ev.clientY - r.top) / Math.max(r.height, 1), 0, 1);
        hsv.s = x * 100;
        hsv.v = (1 - y) * 100;
        syncFromHsv(false);
      }

      function handleHueDrag(ev) {
        const r = hueSlider.getBoundingClientRect();
        const y = clampNum((ev.clientY - r.top) / Math.max(r.height, 1), 0, 1);
        hsv.h = Math.round(y * 360) % 360;
        syncFromHsv(false);
      }

      function attachDrag(el, fn) {
        el.addEventListener('mousedown', e => {
          e.preventDefault();
          e.stopPropagation();
          fn(e);
          const onMove = me => fn(me);
          const onUp = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
          };
          document.addEventListener('mousemove', onMove);
          document.addEventListener('mouseup', onUp);
        });
      }

      attachDrag(svPanel, handleSvDrag);
      attachDrag(hueSlider, handleHueDrag);

      hslInput.addEventListener('change', () => {
        const parsed = parseAnyColorToHex(hslInput.value);
        if (parsed) {
          const rgb = hexToRgb(parsed);
          hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
          syncFromHsv(false);
        }
      });
      hslInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const parsed = parseAnyColorToHex(hslInput.value);
          if (parsed) {
            const rgb = hexToRgb(parsed);
            hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
            syncFromHsv(false);
          }
          closeSkinPickerPopover();
        }
      });
      pop.querySelector('#spBtnClear').addEventListener('click', e => {
        e.stopPropagation();
        const basePreset = SKIN_PRESETS[0];
        const resetHex = basePreset[slot] || '#9A7447';
        const rgb = hexToRgb(resetHex);
        hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
        syncFromHsv(false);
      });
      pop.querySelector('#spBtnOk').addEventListener('click', e => {
        e.stopPropagation();
        closeSkinPickerPopover();
      });

      const onOutside = ev => {
        if (!pop.contains(ev.target) && !anchorBtn.contains(ev.target)) {
          closeSkinPickerPopover();
          document.removeEventListener('mousedown', onOutside);
        }
      };
      setTimeout(() => document.addEventListener('mousedown', onOutside), 0);
    }

    function bindPhoneInteractions() {
      const canvas = document.getElementById('sitePhoneCanvas');
      if (!canvas) return;
      canvas.querySelectorAll('.js-pv-faq-toggle').forEach(el => {
        el.addEventListener('click', e => {
          e.stopPropagation();
          const f = (draft.mineConfig.faqList || [])[Number(el.dataset.idx)];
          if (f) {
            f.open = !f.open;
            refreshCanvasOnly();
          }
        });
      });
      canvas.querySelectorAll('.pv-section').forEach(secEl => {
        secEl.addEventListener('click', () => {
          if (state.acqSiteTopTab === 'skin') return;
          state.acqSiteTopTab = 'content';
          const key = secEl.dataset.sec;
          if (state.acqSiteSubTab === 'mine' || String(key).startsWith('mine')) {
            state.acqSiteSubTab = 'mine';
            state.acqSiteSelectedMineSection = key;
          } else {
            state.acqSiteSubTab = 'home';
            state.acqSiteSelectedSection = key;
            state.acqSiteBrochurePreview = (key === 'brochure');
          }
          renderSiteView(container, ctx);
        });
      });
      canvas.querySelectorAll('.pv-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          state.acqSiteSubTab = btn.dataset.pvtab;
          state.acqSiteCaseSearchOpen = false;
          state.acqSiteCaseClientDetailId = '';
          state.acqSiteLearnSubPage = '';
          state.acqSiteBrochurePreview = false;
          renderSiteView(container, ctx);
        });
      });
      // 电子宣传单画布交互
      canvas.querySelectorAll('.js-pv-open-brochure').forEach(b => b.addEventListener('click', e => {
        e.stopPropagation();
        state.acqSiteTopTab = 'content';
        state.acqSiteSubTab = 'home';
        state.acqSiteSelectedSection = 'brochure';
        state.acqSiteBrochurePreview = true;
        renderSiteView(container, ctx);
      }));
      const backBrochure = canvas.querySelector('.js-pv-brochure-back');
      if (backBrochure) backBrochure.addEventListener('click', () => {
        state.acqSiteBrochurePreview = false;
        renderSiteView(container, ctx);
      });
      canvas.querySelectorAll('.js-pv-brochure-wechat').forEach(b => b.addEventListener('click', () => {
        const wx = (draft.brandPatch && draft.brandPatch.wechat) || 'guoshi_space';
        const note = (draft.brochurePatch && draft.brochurePatch.wechatNote) || '';
        showToast(`顾问微信：${wx}${note ? `（${note}）` : ''}`);
      }));
      canvas.querySelectorAll('.js-pv-brochure-phone').forEach(b => b.addEventListener('click', () => {
        const ph = (draft.brandPatch && draft.brandPatch.phone) || '400-880-6699';
        showToast(`咨询专线：${ph}`);
      }));
      canvas.querySelectorAll('.js-pv-brochure-share').forEach(b => b.addEventListener('click', () => {
        showToast('客户在小程序内点击即可一键转发给微信好友');
      }));
      canvas.querySelectorAll('.js-pv-brochure-cases').forEach(b => b.addEventListener('click', () => {
        state.acqSiteBrochurePreview = false;
        state.acqSiteSubTab = 'cases';
        renderSiteView(container, ctx);
      }));
      canvas.querySelectorAll('.js-pv-brochure-learn').forEach(b => b.addEventListener('click', () => {
        state.acqSiteBrochurePreview = false;
        state.acqSiteSubTab = 'learn';
        renderSiteView(container, ctx);
      }));
      // 案例画布交互
      const openCaseSearch = canvas.querySelector('.js-pv-open-case-search');
      if (openCaseSearch) openCaseSearch.addEventListener('click', () => { state.acqSiteCaseSearchOpen = true; refreshCanvasOnly(); });
      const backCase = canvas.querySelector('.js-pv-case-back');
      if (backCase) backCase.addEventListener('click', () => { state.acqSiteCaseSearchOpen = false; refreshCanvasOnly(); });
      const caseTypeSel = canvas.querySelector('#pvCaseSearchType');
      if (caseTypeSel) caseTypeSel.addEventListener('change', () => { state.acqSiteCaseSearchType = caseTypeSel.value; refreshCanvasOnly(); });
      const caseKwInp = canvas.querySelector('#pvCaseSearchInput');
      if (caseKwInp) caseKwInp.addEventListener('input', () => {
        const pos = caseKwInp.selectionStart;
        state.acqSiteCaseSearchKw = caseKwInp.value;
        refreshCanvasOnly();
        const nextInp = document.getElementById('pvCaseSearchInput');
        if (nextInp) { nextInp.focus(); if (pos != null) nextInp.setSelectionRange(pos, pos); }
      });
      canvas.querySelectorAll('.js-pv-search-kw').forEach(b => b.addEventListener('click', () => {
        state.acqSiteCaseSearchType = 'content';
        state.acqSiteCaseSearchKw = b.dataset.kw || '';
        refreshCanvasOnly();
      }));
      canvas.querySelectorAll('.js-pv-open-client').forEach(b => b.addEventListener('click', () => {
        state.acqSiteCaseClientDetailId = b.dataset.id || '';
        refreshCanvasOnly();
      }));
      const backClient = canvas.querySelector('.js-pv-client-back');
      if (backClient) backClient.addEventListener('click', () => { state.acqSiteCaseClientDetailId = ''; refreshCanvasOnly(); });
      canvas.querySelectorAll('.js-pv-case-sort').forEach(b => b.addEventListener('click', () => {
        state.acqSiteCaseSort = b.dataset.sort;
        refreshCanvasOnly();
      }));
      const caseFab = canvas.querySelector('.js-pv-case-fab');
      if (caseFab) caseFab.addEventListener('click', () => showToast('客户点击「+」提交案例，提交后进入「案例库 → 待审核」'));

      // 学习画布交互
      canvas.querySelectorAll('.js-pv-learn-tab').forEach(b => b.addEventListener('click', () => {
        state.acqSiteLearnSubTab = b.dataset.ltab;
        state.acqSiteLearnSubPage = '';
        renderSiteView(container, ctx);
      }));
      canvas.querySelectorAll('.js-pv-learn-filter').forEach(b => b.addEventListener('click', () => {
        state.acqSiteLearnPriceFilter = b.dataset.filter;
        refreshCanvasOnly();
      }));
      canvas.querySelectorAll('.js-pv-open-product').forEach(b => b.addEventListener('click', () => {
        state.acqSiteLearnDetailProductId = b.dataset.id || '';
        state.acqSiteLearnSubPage = 'productDetail';
        refreshCanvasOnly();
      }));
      const backLearn = canvas.querySelector('.js-pv-learn-back');
      if (backLearn) backLearn.addEventListener('click', () => { state.acqSiteLearnSubPage = ''; refreshCanvasOnly(); });
      const jumpCircle = canvas.querySelector('.js-pv-jump-circle');
      if (jumpCircle) jumpCircle.addEventListener('click', () => {
        state.acqSiteLearnSubPage = '';
        state.acqSiteLearnSubTab = 'circle';
        renderSiteView(container, ctx);
      });
      canvas.querySelectorAll('.js-pv-contact-teacher').forEach(b => b.addEventListener('click', () => {
        showToast(`客服微信：${(draft.brandPatch && draft.brandPatch.wechat) || 'guoshi_space'}`);
      }));
      const openHall = canvas.querySelector('.js-pv-open-hall');
      if (openHall) openHall.addEventListener('click', () => { state.acqSiteLearnSubPage = 'productHall'; refreshCanvasOnly(); });
      canvas.querySelectorAll('.js-pv-open-circle-center').forEach(b => b.addEventListener('click', () => {
        state.acqSiteLearnSubPage = 'circleCenter';
        refreshCanvasOnly();
      }));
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
      state.acqSiteCaseSearchOpen = false;
      state.acqSiteCaseClientDetailId = '';
      state.acqSiteLearnSubPage = '';
      state.acqSiteBrochurePreview = false;
      renderSiteView(container, ctx);
    }));
    container.querySelectorAll('.js-insp-learn-tab, .js-rail-learn-tab').forEach(b => b.addEventListener('click', () => {
      state.acqSiteLearnSubTab = b.dataset.ltab;
      state.acqSiteLearnSubPage = '';
      renderSiteView(container, ctx);
    }));
    container.querySelectorAll('.js-switch-preview-mode').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.kind === 'study') state.acqSiteLearnPreviewMode = b.dataset.mode;
      else state.acqSiteCirclePreviewMode = b.dataset.mode;
      state.acqSiteLearnSubPage = '';
      renderSiteView(container, ctx);
    }));
    container.querySelectorAll('.js-effect-help-btn').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const wrap = b.closest('.effect-help-wrap');
      const wasOpen = wrap && wrap.classList.contains('open');
      container.querySelectorAll('.effect-help-wrap.open').forEach(x => x.classList.remove('open'));
      if (wrap && !wasOpen) wrap.classList.add('open');
    }));
    container.querySelectorAll('.js-pick-skin-preset').forEach(btn => btn.addEventListener('click', () => {
      const preset = SKIN_PRESETS.find(p => p.key === btn.dataset.preset);
      if (!preset) return;
      const prevLogoUrl = (draft.skinConfig && draft.skinConfig.logoUrl) || '';
      const prevLogoFileId = (draft.skinConfig && draft.skinConfig.logoFileId) || '';
      draft.skinConfig = {
        customized: true,
        presetKey: preset.key,
        logoUrl: prevLogoUrl,
        logoFileId: prevLogoFileId,
        primary: preset.primary,
        secondary: preset.secondary,
        neutral: preset.neutral
      };
      draft.activeTheme = 'gold_luxury';
      state.acqSiteDirty = true;
      renderSiteView(container, ctx);
    }));

    const skinLogoInput = document.getElementById('skinLogoFileInput');
    const triggerLogoUpload = () => { if (skinLogoInput) skinLogoInput.click(); };
    const uploadLogoBtn = document.getElementById('btnUploadSkinLogo');
    if (uploadLogoBtn) uploadLogoBtn.addEventListener('click', triggerLogoUpload);
    container.querySelectorAll('.js-trigger-logo-upload').forEach(el => el.addEventListener('click', triggerLogoUpload));

    if (skinLogoInput) {
      skinLogoInput.addEventListener('change', async () => {
        const file = skinLogoInput.files && skinLogoInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const rawDataUrl = String(reader.result || '');
            const palette = await extractBrandPaletteFromImage(rawDataUrl);
            let finalUrl = palette.compressedDataUrl;
            let finalFileId = '';
            try {
              const up = await API.uploadImage(tid, {
                base64: palette.compressedDataUrl,
                folder: 'brand_logos',
                fileName: file.name || `logo_${Date.now()}.png`
              });
              if (up && up.ok) {
                finalUrl = up.url || palette.compressedDataUrl;
                finalFileId = up.fileId || '';
              }
            } catch (uploadErr) {
              // Fallback to compressed dataUrl in local demo/offline
            }
            draft.skinConfig = {
              customized: true,
              presetKey: 'logo_auto',
              logoUrl: finalUrl,
              logoFileId: finalFileId,
              primary: palette.primary,
              secondary: palette.secondary,
              neutral: palette.neutral
            };
            draft.activeTheme = 'gold_luxury';
            state.acqSiteDirty = true;
            renderSiteView(container, ctx);
            showToast('已提取公司 Logo 品牌色并应用到配色方案');
          } catch (err) {
            showToast((err && err.message) || 'Logo 解析失败');
          }
        };
        reader.readAsDataURL(file);
      });
    }

    const clearLogoBtn = document.getElementById('btnClearSkinLogo');
    if (clearLogoBtn) {
      clearLogoBtn.addEventListener('click', () => {
        if (draft.skinConfig) {
          draft.skinConfig.logoUrl = '';
          draft.skinConfig.logoFileId = '';
          if (draft.skinConfig.presetKey === 'logo_auto') draft.skinConfig.presetKey = 'custom';
        }
        state.acqSiteDirty = true;
        renderSiteView(container, ctx);
      });
    }

    container.querySelectorAll('.js-open-skin-picker').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        openSkinColorPicker(btn.dataset.slot, btn);
      });
    });
    container.querySelectorAll('.js-select-layer').forEach(row => row.addEventListener('click', () => {
      state.acqSiteSelectedSection = row.dataset.sec;
      state.acqSiteBrochurePreview = (row.dataset.sec === 'brochure');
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
    bindInsp('siteMentorBadge', el => { draft.brandPatch.mentorBadge = el.value; });
    bindInsp('siteMentorTitle', el => { draft.brandPatch.mentorTitle = el.value; });
    bindInsp('siteMentorMotto', el => { draft.brandPatch.mentorMotto = el.value; });
    bindInsp('st1Num', el => { draft.brandPatch.stat1Num = el.value; });
    bindInsp('st1Tag', el => { draft.brandPatch.stat1Tag = el.value; });
    bindInsp('st2Num', el => { draft.brandPatch.stat2Num = el.value; });
    bindInsp('st2Tag', el => { draft.brandPatch.stat2Tag = el.value; });
    bindInsp('st3Num', el => { draft.brandPatch.stat3Num = el.value; });
    bindInsp('st3Tag', el => { draft.brandPatch.stat3Tag = el.value; });
    bindInsp('siteWechat', el => { draft.brandPatch.wechat = el.value; });
    bindInsp('sitePhone', el => { draft.brandPatch.phone = el.value; });
    bindInsp('siteMission', el => { draft.brandPatch.mission = el.value; });
    bindInsp('siteVision', el => { draft.brandPatch.vision = el.value; });
    bindInsp('sitePhil', el => { draft.brandPatch.philosophy = el.value; });
    bindInsp('siteDocTitle', el => { draft.brochurePatch.title = el.value; });
    bindInsp('siteDocTagline', el => { draft.brochurePatch.tagline = el.value; });
    bindInsp('siteDocGreet', el => { draft.brochurePatch.greeting = el.value; });
    bindInsp('siteDocWechatNote', el => { draft.brochurePatch.wechatNote = el.value; });
    const uploadBrCoverBtn = document.getElementById('btnUploadBrCover');
    if (uploadBrCoverBtn) uploadBrCoverBtn.addEventListener('click', () => {
      pickAndUploadBrochureImage(ctx, `brochure_cover_${Date.now()}.jpg`, url => {
        draft.brochurePatch.coverImage = url;
        state.acqSiteDirty = true;
        renderSiteView(container, ctx);
      });
    });
    const clearBrCoverBtn = document.getElementById('btnClearBrCover');
    if (clearBrCoverBtn) clearBrCoverBtn.addEventListener('click', () => {
      draft.brochurePatch.coverImage = '';
      state.acqSiteDirty = true;
      renderSiteView(container, ctx);
    });
    const uploadBrAvatarBtn = document.getElementById('btnUploadBrAvatar');
    if (uploadBrAvatarBtn) uploadBrAvatarBtn.addEventListener('click', () => {
      pickAndUploadBrochureImage(ctx, `brochure_avatar_${Date.now()}.jpg`, url => {
        draft.brochurePatch.avatar = url;
        state.acqSiteDirty = true;
        renderSiteView(container, ctx);
      });
    });
    const clearBrAvatarBtn = document.getElementById('btnClearBrAvatar');
    if (clearBrAvatarBtn) clearBrAvatarBtn.addEventListener('click', () => {
      draft.brochurePatch.avatar = '';
      state.acqSiteDirty = true;
      renderSiteView(container, ctx);
    });
    container.querySelectorAll('.js-br-sec-heading').forEach(inp => inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.idx);
      if (draft.brochurePatch.sections && draft.brochurePatch.sections[idx]) {
        draft.brochurePatch.sections[idx].heading = inp.value;
        refreshCanvasOnly();
      }
    }));
    container.querySelectorAll('.js-br-sec-img-title').forEach(inp => inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.idx);
      if (draft.brochurePatch.sections && draft.brochurePatch.sections[idx]) {
        draft.brochurePatch.sections[idx].imageTitle = inp.value;
        refreshCanvasOnly();
      }
    }));
    container.querySelectorAll('.js-br-sec-img-upload').forEach(b => b.addEventListener('click', () => {
      const idx = Number(b.dataset.idx);
      pickAndUploadBrochureImage(ctx, `brochure_sec_${idx}_${Date.now()}.jpg`, url => {
        if (draft.brochurePatch.sections && draft.brochurePatch.sections[idx]) {
          draft.brochurePatch.sections[idx].image = url;
          state.acqSiteDirty = true;
          renderSiteView(container, ctx);
        }
      });
    }));
    container.querySelectorAll('.js-br-sec-img-del').forEach(b => b.addEventListener('click', () => {
      const idx = Number(b.dataset.idx);
      if (draft.brochurePatch.sections && draft.brochurePatch.sections[idx]) {
        draft.brochurePatch.sections[idx].image = '';
        state.acqSiteDirty = true;
        renderSiteView(container, ctx);
      }
    }));
    container.querySelectorAll('.js-br-sec-content').forEach(ta => ta.addEventListener('input', () => {
      const idx = Number(ta.dataset.idx);
      if (draft.brochurePatch.sections && draft.brochurePatch.sections[idx]) {
        draft.brochurePatch.sections[idx].content = ta.value;
        refreshCanvasOnly();
      }
    }));
    container.querySelectorAll('.js-br-sec-del').forEach(b => b.addEventListener('click', () => {
      if (Array.isArray(draft.brochurePatch.sections)) {
        draft.brochurePatch.sections.splice(Number(b.dataset.idx), 1);
        state.acqSiteDirty = true;
        renderSiteView(container, ctx);
      }
    }));
    const addBrSecBtn = document.getElementById('btnAddBrSec');
    if (addBrSecBtn) addBrSecBtn.addEventListener('click', () => {
      if (!Array.isArray(draft.brochurePatch.sections)) draft.brochurePatch.sections = [];
      draft.brochurePatch.sections.push({
        heading: '',
        imageTitle: '',
        image: '',
        content: ''
      });
      state.acqSiteDirty = true;
      renderSiteView(container, ctx);
    });
    const toggleBrochurePreviewBtn = document.getElementById('btnToggleBrochurePreview');
    if (toggleBrochurePreviewBtn) toggleBrochurePreviewBtn.addEventListener('click', () => {
      state.acqSiteBrochurePreview = !state.acqSiteBrochurePreview;
      renderSiteView(container, ctx);
    });
    bindInsp('ctaMain', el => { draft.ctaBanner.main = el.value; });
    bindInsp('ctaSub', el => { draft.ctaBanner.sub = el.value; });
    bindInsp('ctaBtnTxt', el => { draft.ctaBanner.btnText = el.value; });
    bindInsp('inspShareTitle', el => { draft.shareCoverTitle = el.value; });
    bindInsp('inspShareDesc', el => { draft.shareCoverDesc = el.value; });
    bindInsp('mAuthTitle', el => { draft.mineConfig.authTitle = el.value; });
    bindInsp('mAuthDesc', el => { draft.mineConfig.authDesc = el.value; });
    bindInsp('mClientBtn', el => { draft.mineConfig.clientBtnText = el.value; });
    bindInsp('mAdminBtn', el => { draft.mineConfig.adminBtnText = el.value; });
    bindInsp('mOrderLink', el => { draft.mineConfig.orderLinkText = el.value; });

    function bindCounterInput(id, maxLen, assignFn, syncTopTabBtnSub) {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', () => {
        const v = String(el.value || '').slice(0, maxLen);
        assignFn(v);
        const cntEl = el.parentElement && el.parentElement.querySelector('.input-counter');
        if (cntEl) cntEl.textContent = `${v.length}/${maxLen}`;
        if (syncTopTabBtnSub) {
          const tabBtn = container.querySelector(`#siteSubTabs .site-page-tab[data-sub="${syncTopTabBtnSub}"]`);
          if (tabBtn) tabBtn.textContent = v || (syncTopTabBtnSub === 'cases' ? '案例' : '学习');
        }
        refreshCanvasOnly();
      });
    }
    bindCounterInput('caseTabTitle', 2, v => { draft.casesConfig.tabTitle = v; }, 'cases');
    bindCounterInput('caseFeaturedTitle', 6, v => { draft.casesConfig.featuredClientTitle = v; });
    bindCounterInput('caseSuccessTitle', 6, v => { draft.casesConfig.successCaseTitle = v; });
    bindCounterInput('learnTabTitle', 2, v => { draft.learnConfig.tabTitle = v; }, 'learn');
    bindCounterInput('learnStudyTitle', 6, v => { draft.learnConfig.study.moduleTitle = v; });
    bindCounterInput('learnStudyRecTitle', 6, v => { draft.learnConfig.study.recommendTitle = v; });
    bindCounterInput('learnStudyHallBtn', 6, v => { draft.learnConfig.study.hallBtnText = v; });
    bindCounterInput('learnCircleTitle', 6, v => { draft.learnConfig.circle.moduleTitle = v; });
    bindCounterInput('learnCircleRecTitle', 6, v => { draft.learnConfig.circle.recommendTitle = v; });
    bindCounterInput('learnCircleCenterBtn', 6, v => { draft.learnConfig.circle.centerBtnText = v; });

    container.querySelectorAll('.js-site-case-excellent').forEach(chk => chk.addEventListener('change', () => {
      const id = chk.dataset.id;
      const list = new Set(draft.casesConfig.excellentCaseIds || []);
      if (chk.checked) list.add(id); else list.delete(id);
      draft.casesConfig.excellentCaseIds = Array.from(list);
      state.acqSiteDirty = true;
      renderSiteView(container, ctx);
    }));

    const railCaseSearch = document.getElementById('btnRailCaseSearch');
    if (railCaseSearch) railCaseSearch.addEventListener('click', () => { state.acqSiteCaseSearchOpen = true; refreshCanvasOnly(); });
    const railJumpCases = document.getElementById('btnRailJumpCases');
    if (railJumpCases) railJumpCases.addEventListener('click', () => { state.view = 'acq_cases_all'; ctx.renderShell(); });
    const railJumpProd = document.getElementById('btnRailJumpProducts');
    if (railJumpProd) railJumpProd.addEventListener('click', () => { state.studioModule = 'service'; state.view = 'svc_products'; ctx.renderShell(); });
    const railJumpCir = document.getElementById('btnRailJumpCircles');
    if (railJumpCir) railJumpCir.addEventListener('click', () => { state.studioModule = 'service'; state.view = 'svc_circles'; ctx.renderShell(); });

    container.querySelectorAll('.js-before-item').forEach(inp => inp.addEventListener('input', () => {
      draft.beforeItems[Number(inp.dataset.idx)] = inp.value;
      refreshCanvasOnly();
    }));
    container.querySelectorAll('.js-after-icon').forEach(sel => sel.addEventListener('change', () => {
      draft.afterItems[Number(sel.dataset.idx)].icon = sel.value;
      refreshCanvasOnly();
    }));
    container.querySelectorAll('.js-after-title').forEach(inp => inp.addEventListener('input', () => {
      draft.afterItems[Number(inp.dataset.idx)].title = inp.value;
      refreshCanvasOnly();
    }));
    container.querySelectorAll('.js-after-desc').forEach(inp => inp.addEventListener('input', () => {
      draft.afterItems[Number(inp.dataset.idx)].desc = inp.value;
      refreshCanvasOnly();
    }));

    container.querySelectorAll('.js-faq-q').forEach(inp => inp.addEventListener('input', () => {
      draft.mineConfig.faqList[Number(inp.dataset.idx)].q = inp.value;
      refreshCanvasOnly();
    }));
    container.querySelectorAll('.js-faq-a').forEach(inp => inp.addEventListener('input', () => {
      draft.mineConfig.faqList[Number(inp.dataset.idx)].a = inp.value;
      refreshCanvasOnly();
    }));
    container.querySelectorAll('.js-faq-del').forEach(b => b.addEventListener('click', () => {
      draft.mineConfig.faqList.splice(Number(b.dataset.idx), 1);
      state.acqSiteDirty = true;
      renderSiteView(container, ctx);
    }));
    const addFaqBtn = document.getElementById('btnAddFaq');
    if (addFaqBtn) addFaqBtn.addEventListener('click', () => {
      draft.mineConfig.faqList.push({ q: '新常见问题标题？', a: '在此填写详细解答说明。', open: true });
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

    async function saveSiteAndPublish(successToastMsg) {
      try {
        const res = await API.saveSiteConfig(tid, {
          siteConfig: {
            enabled: draft.enabled,
            navTitle: draft.navTitle,
            activeTheme: draft.activeTheme,
            shareCoverTitle: draft.shareCoverTitle,
            shareCoverDesc: draft.shareCoverDesc,
            homeModules: draft.homeModules,
            beforeItems: draft.beforeItems,
            afterItems: draft.afterItems,
            ctaBanner: draft.ctaBanner,
            honors: draft.honors.map(s => String(s || '').trim()).filter(Boolean),
            compareRows: draft.compareRows,
            tabConfig: draft.tabConfig,
            mineConfig: draft.mineConfig,
            casesConfig: draft.casesConfig,
            learnConfig: draft.learnConfig,
            skinConfig: draft.skinConfig
          },
          brandPatch: {
            ...draft.brandPatch,
            navTitle: String(draft.navTitle || draft.brandPatch.navTitle || '').trim()
          },
          brochurePatch: {
            ...draft.brochurePatch,
            coverImage: String(draft.brochurePatch.coverImage || '').trim(),
            avatar: String(draft.brochurePatch.avatar || '').trim(),
            brandName: draft.brandPatch.navTitle || draft.navTitle || '',
            mentorName: draft.brandPatch.mentorName || '',
            mentorTitle: draft.brandPatch.mentorTitle || '',
            phone: draft.brandPatch.phone || '',
            wechat: draft.brandPatch.wechat || '',
            sections: (Array.isArray(draft.brochurePatch.sections) ? draft.brochurePatch.sections : [])
              .map(sec => ({
                heading: String((sec && sec.heading) || '').trim(),
                imageTitle: String((sec && sec.imageTitle) || '').trim(),
                image: String((sec && sec.image) || '').trim(),
                content: String((sec && sec.content) || '').trim()
              }))
              .filter(sec => sec.heading || sec.imageTitle || sec.image || sec.content)
          }
        });
        if (res && res.ok) {
          closeSkinPickerPopover();
          state.studioData.siteConfig = res.siteConfig;
          state.studioData.brandConfig = res.brandConfig;
          state.studioData.brochureConfig = res.brochureConfig;
          if (res.tenant) state.studioData.tenant = res.tenant;
          state.acqSiteDraft = null;
          state.acqSiteDirty = false;
          ctx.renderShell();
          showToast(
            API.getMode() === 'demo'
              ? '⚠️ 当前为本地演示模式，仅保存于本机浏览器，无法同步到手机！请切回云开发模式后再保存'
              : (successToastMsg || '官网装修与品牌配置已保存并发布')
          );
        }
      } catch (err) { showToast(err.message); }
    }

    document.getElementById('btnSaveSite').addEventListener('click', () => saveSiteAndPublish('官网装修与品牌配置已保存并发布'));
    const saveSkinBtn = document.getElementById('btnSaveSkin');
    if (saveSkinBtn) saveSkinBtn.addEventListener('click', () => saveSiteAndPublish('皮肤配色已保存并同步到小程序'));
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
                  ${(() => {
                    const subCnt = (state.studioData.leadSubmissions || []).filter(s => s.leadMagnetId === it.id).length;
                    return `<button type="button" class="btn btn-outline btn-sm js-lm-subs" data-id="${escapeHtml(it.id)}">📋 查看答卷 (${Math.max(subCnt, Number(it.submitCount || 0))})</button>`;
                  })()}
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
    container.querySelectorAll('.js-lm-subs').forEach(b => b.addEventListener('click', () => {
      const hit = allItems.find(x => x.id === b.dataset.id);
      if (hit) openLeadSubmissionsModal(hit, ctx);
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

  async function openLeadSubmissionsModal(item, ctx) {
    const { state, API, escapeHtml, openModal, closeModal } = ctx;
    const tid = ctx.getActiveTenantId();
    let list = (state.studioData.leadSubmissions || []).filter(s => s.leadMagnetId === item.id);
    try {
      const res = await API.listLeadSubmissions(tid, { leadMagnetId: item.id });
      if (res && res.ok && Array.isArray(res.submissions)) {
        list = res.submissions;
      }
    } catch (e) {}

    openModal(
      `${item.kind === 'evaluation' ? '测评' : '问卷'}答卷记录 · ${item.title} (${list.length})`,
      list.length === 0
        ? '<div style="text-align:center;color:#7a6f64;padding:28px;">暂无访客提交答卷，生成投放链接分享后客户填写即可回流到这里。</div>'
        : `<div style="max-height:430px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;">
            ${list.map(s => `
              <div style="border:1px solid #e7dfd2;border-radius:10px;padding:12px;background:#faf7f1;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                  <div style="font-size:13px;font-weight:700;color:#241e1a;">
                    ${escapeHtml(s.name || '访客')}
                    ${s.phone ? `<span style="margin-left:8px;font-weight:500;color:#5c5249;">📱 ${escapeHtml(s.phone)}</span>` : ''}
                    ${s.wechat ? `<span style="margin-left:8px;font-weight:500;color:#5c5249;">💬 ${escapeHtml(s.wechat)}</span>` : ''}
                  </div>
                  <div style="font-size:11.5px;color:#8c8278;">${escapeHtml(s.createTime || '')}</div>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">
                  ${s.kind === 'evaluation' ? `<span class="badge badge-gold">${Number(s.score || 0)} 分 · ${escapeHtml(s.level || '')}</span>` : '<span class="badge badge-done">已提交问卷</span>'}
                  ${s.channelPlatform ? `<span style="font-size:11.5px;color:#7a6f64;">来源：${escapeHtml(s.channelPlatform)}${s.linkCode ? ` (${escapeHtml(s.linkCode)})` : ''}</span>` : ''}
                </div>
                <div style="display:flex;flex-direction:column;gap:5px;background:#fff;border:1px solid #efe7db;border-radius:8px;padding:9px 10px;">
                  ${(Array.isArray(s.answers) ? s.answers : []).map((a, idx) => `
                    <div style="font-size:12px;line-height:1.55;">
                      <strong style="color:#5c5249;">Q${idx + 1}. ${escapeHtml(a.title || '')}</strong>
                      <div style="color:#241e1a;">答：${escapeHtml(Array.isArray(a.value) ? a.value.join('、') : (a.value || '（未填）'))}</div>
                    </div>
                  `).join('')}
                </div>
              </div>
            `).join('')}
          </div>`,
      '<button type="button" class="btn btn-outline" id="mCancel">关闭</button>'
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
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
        mpPath: API.buildMiniProgramDispatchPath(tid, hit.code),
        wxacodePage: 'pages/lead/lead',
        wxacodeScene: `l=${hit.code}`,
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
            mpPath: API.buildMiniProgramDispatchPath(ctx.getActiveTenantId(), res.link.code),
            wxacodePage: 'pages/lead/lead',
            wxacodeScene: `l=${res.link.code}`,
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
