Page({
  data: {
    contractId: '',
    loading: true,
    errorMsg: '',
    contract: null,
    hasSignedStroke: false,
    agreed: false,
    submitting: false,
    submitStageText: '正在生成 PDF 归档...',
    openingPdf: false
  },

  _sigCanvas: null,
  _sigCtx: null,
  _sigRect: null,
  _isDrawing: false,
  _lastPt: null,

  onLoad(options) {
    let cid = '';
    if (options && options.id) {
      cid = decodeURIComponent(String(options.id)).trim();
    } else if (options && options.scene) {
      cid = decodeURIComponent(String(options.scene)).trim();
    }
    this.setData({ contractId: cid });
    this.loadContract(cid);
  },

  loadContract(cid) {
    if (!cid) {
      this.setData({ loading: false, errorMsg: '缺少协议编号，请从「我的电子合同」或导师分享的签署码进入' });
      return;
    }
    if (!wx.cloud) {
      this.setData({ loading: false, errorMsg: '当前微信版本过低，暂不支持云端签署' });
      return;
    }
    this.setData({ loading: true, errorMsg: '' });
    wx.cloud.callFunction({
      name: 'consultApi',
      data: { action: 'mpGetContractDetail', contractId: cid }
    }).then(resp => {
      const res = (resp && resp.result) || {};
      if (!res.ok || !res.contract) {
        this.setData({ loading: false, errorMsg: res.msg || '未找到对应协议记录' });
        return;
      }
      this.setData({ loading: false, contract: res.contract }, () => {
        if (res.contract.status === 'pending') {
          this.initSigCanvas();
        }
      });
    }).catch(err => {
      this.setData({ loading: false, errorMsg: (err && err.errMsg) || '加载协议失败，请稍后重试' });
    });
  },

  initSigCanvas() {
    const query = wx.createSelectorQuery().in(this);
    query.select('#sigCanvas')
      .fields({ node: true, size: true, rect: true })
      .exec(res => {
        const info = res && res[0];
        if (!info || !info.node) return;
        const canvas = info.node;
        const ctx = canvas.getContext('2d');
        const dpr = wx.getWindowInfo ? wx.getWindowInfo().pixelRatio : (wx.getSystemInfoSync().pixelRatio || 2);
        canvas.width = Math.round(info.width * dpr);
        canvas.height = Math.round(info.height * dpr);
        ctx.scale(dpr, dpr);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = '#1A1715';
        this._sigCanvas = canvas;
        this._sigCtx = ctx;
        this._sigRect = { width: info.width, height: info.height };
      });
  },

  getTouchPoint(e) {
    const touch = (e && e.touches && e.touches[0]) || (e && e.changedTouches && e.changedTouches[0]);
    if (!touch) return null;
    return { x: touch.x, y: touch.y };
  },

  onSigTouchStart(e) {
    if (!this._sigCtx) return;
    const pt = this.getTouchPoint(e);
    if (!pt) return;
    this._isDrawing = true;
    this._lastPt = pt;
    this._sigCtx.beginPath();
    this._sigCtx.moveTo(pt.x, pt.y);
    this._sigCtx.lineTo(pt.x + 0.1, pt.y + 0.1);
    this._sigCtx.stroke();
    if (!this.data.hasSignedStroke) {
      this.setData({ hasSignedStroke: true });
    }
  },

  onSigTouchMove(e) {
    if (!this._isDrawing || !this._sigCtx) return;
    const pt = this.getTouchPoint(e);
    if (!pt) return;
    const prev = this._lastPt || pt;
    this._sigCtx.beginPath();
    this._sigCtx.moveTo(prev.x, prev.y);
    this._sigCtx.lineTo(pt.x, pt.y);
    this._sigCtx.stroke();
    this._lastPt = pt;
  },

  onSigTouchEnd() {
    this._isDrawing = false;
    this._lastPt = null;
  },

  clearSignature() {
    if (this._sigCtx && this._sigRect) {
      this._sigCtx.clearRect(0, 0, this._sigRect.width, this._sigRect.height);
    }
    this.setData({ hasSignedStroke: false });
  },

  toggleAgree() {
    this.setData({ agreed: !this.data.agreed });
  },

  exportCanvasTempFile(canvas, fileType = 'png', quality = 0.92) {
    return new Promise((resolve, reject) => {
      wx.canvasToTempFilePath({
        canvas,
        fileType,
        quality,
        success: res => resolve(res.tempFilePath),
        fail: err => reject(err)
      });
    });
  },

  uploadCloudFile(cloudPath, filePath) {
    return new Promise((resolve, reject) => {
      wx.cloud.uploadFile({
        cloudPath,
        filePath,
        success: res => resolve(res.fileID),
        fail: err => reject(err)
      });
    });
  },

  loadCanvasImage(canvas, src) {
    return new Promise((resolve, reject) => {
      const img = canvas.createImage();
      img.onload = () => resolve(img);
      img.onerror = err => reject(err);
      img.src = src;
    });
  },

  wrapTextLines(ctx, text, maxWidth) {
    const paragraphs = String(text || '').replace(/\r\n/g, '\n').split('\n');
    const lines = [];
    for (const para of paragraphs) {
      if (!para.trim()) {
        lines.push('');
        continue;
      }
      let line = '';
      for (const ch of para) {
        const test = line + ch;
        if (ctx.measureText(test).width > maxWidth && line) {
          lines.push(line);
          line = ch;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
    }
    return lines;
  },

  // 使用隐藏的 A4 画布（794x1123）分页渲染合同正文与乙方手写签名，输出 JPEG 临时路径数组
  async renderContractPagesToJpegs(contract, sigTempFilePath) {
    const canvas = await new Promise((resolve, reject) => {
      wx.createSelectorQuery().in(this)
        .select('#pdfCanvas')
        .fields({ node: true })
        .exec(res => {
          if (res && res[0] && res[0].node) resolve(res[0].node);
          else reject(new Error('初始化 PDF 渲染画布失败'));
        });
    });

    const W = 794;
    const H = 1123;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const sigImg = await this.loadCanvasImage(canvas, sigTempFilePath);

    const padX = 64;
    const contentW = W - padX * 2;
    const bodyFont = '18px sans-serif';
    const lineH = 30;
    ctx.font = bodyFont;
    const allLines = this.wrapTextLines(ctx, contract.agreementContent || '', contentW);

    const nowDateStr = (() => {
      const d = new Date();
      const pad = n => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    })();

    const pagesSpec = [];
    let lineIdx = 0;
    const firstPageStartY = 236;
    const nextPageStartY = 84;
    const pageBottomY = H - 72;
    const signBlockHeight = 250;

    while (lineIdx < allLines.length || pagesSpec.length === 0) {
      const isFirst = pagesSpec.length === 0;
      const startY = isFirst ? firstPageStartY : nextPageStartY;
      const maxLinesNormal = Math.max(1, Math.floor((pageBottomY - startY) / lineH));
      const slice = allLines.slice(lineIdx, lineIdx + maxLinesNormal);
      lineIdx += slice.length;
      pagesSpec.push({ isFirst, startY, lines: slice, hasSignBlock: false });
      if (lineIdx >= allLines.length) break;
    }

    // 检查最后一页是否有足够空间放签署区，不够则自动新增一页
    const lastPage = pagesSpec[pagesSpec.length - 1];
    const lastContentEndY = lastPage.startY + lastPage.lines.length * lineH + 24;
    if (lastContentEndY + signBlockHeight <= pageBottomY) {
      lastPage.hasSignBlock = true;
      lastPage.signStartY = lastContentEndY;
    } else {
      pagesSpec.push({
        isFirst: false,
        startY: nextPageStartY,
        lines: [],
        hasSignBlock: true,
        signStartY: nextPageStartY + 12
      });
    }

    const totalPages = pagesSpec.length;
    const pageTempPaths = [];

    for (let p = 0; p < totalPages; p++) {
      const spec = pagesSpec[p];
      // 纯白底色
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, W, H);

      // 顶部装饰细线
      ctx.fillStyle = '#8D6238';
      ctx.fillRect(padX, 38, contentW, 3);

      if (spec.isFirst) {
        // 标题
        ctx.fillStyle = '#1D1814';
        ctx.font = 'bold 28px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(contract.flowName || '咨询服务协议', W / 2, 92, contentW);
        ctx.textAlign = 'left';

        // 协议基础信息框
        ctx.fillStyle = '#FAF7F2';
        ctx.fillRect(padX, 114, contentW, 96);
        ctx.strokeStyle = '#E6D9C7';
        ctx.lineWidth = 1;
        ctx.strokeRect(padX, 114, contentW, 96);

        ctx.fillStyle = '#4A4038';
        ctx.font = '15px sans-serif';
        const partyALabel = contract.scope === 'platform' ? '签约主体' : '服务方';
        const partyAName = contract.scope === 'platform' ? (contract.orgName || '北京果石教育科技有限公司') : (contract.studioName || '咨询工作室');
        ctx.fillText(`协议编号：${contract.id}`, padX + 18, 144);
        ctx.fillText(`${partyALabel}：${partyAName}`, padX + 360, 144);
        ctx.fillText(`${contract.scope === 'platform' ? '签约导师' : '签署学员'}：${contract.clientName || ''}（${contract.clientPhone || ''}）`, padX + 18, 174);
        ctx.fillText(
          `约定金额：${contract.amount > 0 ? `¥${contract.amount} 元` : '以订单约定为准'}`,
          padX + 360,
          174
        );
        ctx.fillStyle = '#7D7165';
        ctx.font = '13px sans-serif';
        ctx.fillText(`发起时间：${contract.createdAt || ''}`, padX + 18, 198);
      }

      // 协议正文
      ctx.fillStyle = '#2A241F';
      ctx.font = bodyFont;
      let y = spec.startY;
      for (const ln of spec.lines) {
        if (ln) ctx.fillText(ln, padX, y);
        y += lineH;
      }

      // 签署栏（最后一页）
      if (spec.hasSignBlock) {
        const sy = spec.signStartY;
        ctx.strokeStyle = '#D9C9B4';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padX, sy);
        ctx.lineTo(W - padX, sy);
        ctx.stroke();

        ctx.fillStyle = '#1D1814';
        ctx.font = 'bold 18px sans-serif';
        ctx.fillText('签署确认栏', padX, sy + 34);

        // 甲方区
        const partyASignName = contract.scope === 'platform' ? (contract.orgName || '北京果石教育科技有限公司') : (contract.studioName || '咨询工作室');
        ctx.font = '16px sans-serif';
        ctx.fillStyle = '#3D332B';
        ctx.fillText(`${contract.scope === 'platform' ? '甲方（签约主体）' : '甲方（服务方）'}：${partyASignName}`, padX, sy + 74);
        ctx.fillStyle = '#6E6359';
        ctx.font = '14px sans-serif';
        ctx.fillText(`发起日期：${(contract.createdAt || '').slice(0, 10) || nowDateStr.slice(0, 10)}`, padX, sy + 106);

        // 乙方区 + 手写签名图片
        const rightX = padX + 340;
        ctx.fillStyle = '#3D332B';
        ctx.font = '16px sans-serif';
        ctx.fillText(`${contract.scope === 'platform' ? '乙方（入驻导师签字）' : '乙方（学员签字）'}：${contract.clientName || ''}`, rightX, sy + 74);

        // 签名底框
        ctx.strokeStyle = '#E5DACB';
        ctx.fillStyle = '#FFFDF9';
        ctx.fillRect(rightX, sy + 88, 280, 108);
        ctx.strokeRect(rightX, sy + 88, 280, 108);

        // 等比绘制手写签名
        const ratio = Math.min(264 / (sigImg.width || 264), 96 / (sigImg.height || 96));
        const drawW = (sigImg.width || 264) * ratio;
        const drawH = (sigImg.height || 96) * ratio;
        const drawX = rightX + (280 - drawW) / 2;
        const drawY = sy + 88 + (108 - drawH) / 2;
        ctx.drawImage(sigImg, drawX, drawY, drawW, drawH);

        ctx.fillStyle = '#2E6B29';
        ctx.font = '13px sans-serif';
        ctx.fillText(`签署时间：${nowDateStr}`, rightX, sy + 218);

        ctx.fillStyle = '#8C8176';
        ctx.font = '12px sans-serif';
        ctx.fillText('说明：本协议由乙方在微信小程序内阅读并亲笔手写签名确认，系统自动生成 PDF 电子归档留存。', padX, sy + 244);
      }

      // 页脚页码
      ctx.fillStyle = '#9A8F83';
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`第 ${p + 1} 页 / 共 ${totalPages} 页`, W / 2, H - 30);
      ctx.textAlign = 'left';

      const jpgPath = await this.exportCanvasTempFile(canvas, 'jpg', 0.9);
      pageTempPaths.push(jpgPath);
    }

    return pageTempPaths;
  },

  async submitSignature() {
    if (this.data.submitting) return;
    if (!this.data.hasSignedStroke) {
      wx.showToast({ title: '请先在签名区手写您的姓名', icon: 'none' });
      return;
    }
    if (!this.data.agreed) {
      wx.showToast({ title: '请先勾选同意协议条款', icon: 'none' });
      return;
    }
    const contract = this.data.contract;
    if (!contract || !this._sigCanvas) return;

    this.setData({ submitting: true, submitStageText: '1/3 正在保存手写签名...' });
    try {
      const sigTempPath = await this.exportCanvasTempFile(this._sigCanvas, 'png', 1);
      const ts = Date.now();
      const tenantDir = contract.tenantId || 'default';
      const sigFileId = await this.uploadCloudFile(
        `contracts/${tenantDir}/${contract.id}_sig_${ts}.png`,
        sigTempPath
      );

      this.setData({ submitStageText: '2/3 正在排版渲染 PDF 页面...' });
      const pageTempPaths = await this.renderContractPagesToJpegs(contract, sigTempPath);
      const pageFileIds = [];
      for (let i = 0; i < pageTempPaths.length; i++) {
        const fid = await this.uploadCloudFile(
          `contracts/${tenantDir}/${contract.id}_p${i + 1}_${ts}.jpg`,
          pageTempPaths[i]
        );
        pageFileIds.push(fid);
      }

      this.setData({ submitStageText: '3/3 正在生成 PDF 归档...' });
      const resp = await wx.cloud.callFunction({
        name: 'consultApi',
        data: {
          action: 'mpSignNativeContract',
          contractId: contract.id,
          signatureFileId: sigFileId,
          pageFileIds,
          signerName: contract.clientName,
          signerPhone: contract.clientPhone,
          agreed: true
        }
      });
      const res = (resp && resp.result) || {};
      if (!res.ok || !res.contract) {
        throw new Error(res.msg || '提交签署失败，请重试');
      }

      this.setData({
        submitting: false,
        contract: res.contract
      });
      wx.showToast({ title: '签署成功，已生成 PDF 归档', icon: 'success' });
    } catch (err) {
      this.setData({ submitting: false });
      wx.showToast({ title: (err && err.message) || '签署失败，请稍后重试', icon: 'none' });
    }
  },

  openSignedPdf() {
    const c = this.data.contract;
    if (!c || (!c.signedPdfFileId && !c.signedPdfUrl)) {
      wx.showToast({ title: '暂无 PDF 归档文件', icon: 'none' });
      return;
    }
    this.setData({ openingPdf: true });
    const done = () => this.setData({ openingPdf: false });
    const openLocal = (filePath) => {
      wx.openDocument({
        filePath,
        fileType: 'pdf',
        showMenu: true,
        complete: done,
        fail: () => wx.showToast({ title: '打开 PDF 失败，请重试', icon: 'none' })
      });
    };

    if (c.signedPdfFileId) {
      wx.cloud.downloadFile({
        fileID: c.signedPdfFileId,
        success: res => openLocal(res.tempFilePath),
        fail: () => {
          done();
          wx.showToast({ title: '下载 PDF 归档失败', icon: 'none' });
        }
      });
    } else {
      wx.downloadFile({
        url: c.signedPdfUrl,
        success: res => openLocal(res.tempFilePath),
        fail: () => {
          done();
          wx.showToast({ title: '下载 PDF 归档失败', icon: 'none' });
        }
      });
    }
  },

  goBack() {
    if (getCurrentPages().length > 1) {
      wx.navigateBack();
    } else {
      wx.switchTab({ url: '/pages/mine/mine' });
    }
  }
});
